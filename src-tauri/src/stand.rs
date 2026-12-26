use crate::base::*;
use crate::*;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::sync::LazyLock;

pub static SWAPS: LazyLock<Mutex<HashMap<String, Value>>> = LazyLock::new(Default::default);
static HELD: LazyLock<Mutex<HashMap<String, tokio::sync::oneshot::Sender<()>>>> = LazyLock::new(Default::default);

fn pairs(value: &Value) -> Vec<(i64, i64)> {
    value.as_array().map(|all| all.iter().filter_map(|x| Some((x.get(0)?.as_i64()?, x.get(1)?.as_i64()?))).collect()).unwrap_or_default()
}

fn window_now() -> Value {
    let Some(win) = window::main_window() else { return Value::Null };
    let k = win.scale_factor().unwrap_or(1.0);
    let round = |n: f64| (n / k).round() as i64;
    let (at, size) = (win.outer_position().unwrap_or_default(), win.inner_size().unwrap_or_default());
    json!({
        "visible": win.is_visible().unwrap_or(false), "full": win.is_fullscreen().unwrap_or(false), "max": win.is_maximized().unwrap_or(false), "min": win.is_minimized().unwrap_or(false),
        "x": round(at.x as f64), "y": round(at.y as f64), "width": round(size.width as f64), "height": round(size.height as f64), "zoom": *window::ZOOM.lock()
    })
}

fn look() -> Value {
    let games: Vec<Value> = LIVE
        .games
        .lock()
        .iter()
        .map(|(id, run)| {
            let clock = run.clock.lock();
            json!({
                "id": id, "pid": run.pid.load(Ordering::SeqCst), "from": run.from.load(Ordering::SeqCst), "log": show_path(&run.log),
                "stopped": run.stopped.load(Ordering::SeqCst), "parts": clock.parts, "open": clock.open, "seen": clock.seen
            })
        })
        .collect();
    json!({
        "config": with(|c| c.write()),
        "window": window_now(),
        "root": show_path(&ROOT),
        "notice": &*LIVE.notice.lock(),
        "live": {
            "games": games,
            "lastLaunchId": &*LIVE.last_launch.lock(),
            "currentSessionStartedAt": LIVE.session_at.load(Ordering::SeqCst),
            "activeGamePresence": &*LIVE.presence.lock(),
            "launchInProgress": LIVE.launching.load(Ordering::SeqCst),
            "filesBusy": LIVE.files_busy.load(Ordering::SeqCst),
            "packBusy": LIVE.pack_busy.load(Ordering::SeqCst),
            "transfersPaused": LIVE.paused.load(Ordering::SeqCst),
            "lanId": &*LIVE.lan_id.lock(),
        }
    })
}

fn set(arg: &Value) {
    if arg["config"].is_object() {
        edit(|c| *c = Config::read(&arg["config"]));
        save();
    }
    for game in arg.list("games") {
        let found = LIVE.games.lock().iter().find(|(id, _)| game["id"] == id.as_str()).map(|x| x.1.clone());
        if let Some(run) = found {
            run.from.store(game.i("from"), Ordering::SeqCst);
            *run.clock.lock() = Beat { parts: pairs(&game["parts"]), open: game.i("open"), seen: game.i("seen") };
        }
    }
    let Some(live) = arg["live"].as_object() else { return };
    for (key, value) in live {
        let on = value.as_bool().unwrap_or(false);
        match key.as_str() {
            "lastLaunchId" => *LIVE.last_launch.lock() = text_of(value),
            "currentSessionStartedAt" => {
                LIVE.session_at.store(value.as_i64().unwrap_or(0), Ordering::SeqCst);
                LIVE.runs.lock().clear();
            }
            "launchInProgress" => LIVE.launching.store(on, Ordering::SeqCst),
            "filesBusy" => LIVE.files_busy.store(on, Ordering::SeqCst),
            "packBusy" => LIVE.pack_busy.store(on, Ordering::SeqCst),
            "transfersPaused" => net::pause(on),
            _ => {}
        }
    }
}

fn beat(run: &Value, at: i64) -> Value {
    let one = Run {
        id: String::new(),
        pid: AtomicI64::new(0),
        from: AtomicI64::new(run.i("from")),
        log: PathBuf::new(),
        stopped: AtomicBool::new(false),
        closing: AtomicBool::new(false),
        closed: AtomicBool::new(false),
        clock: Mutex::new(Beat { parts: pairs(&run["parts"]), open: run.i("open"), seen: run.i("seen") }),
    };
    launch::beat(&one, at);
    let clock = one.clock.lock();
    json!({ "from": run["from"], "parts": clock.parts, "open": clock.open, "seen": clock.seen })
}

async fn adopt() -> Value {
    let was = LIVE.games.lock().len();
    for note in launch::read_running() {
        let _ = tokio::time::timeout(std::time::Duration::from_millis(400), async { tauri::async_runtime::spawn(launch::adopt(note)).await }).await;
    }
    json!(LIVE.games.lock().len() > was)
}

async fn act(name: &str, args: &[Value]) -> Res<Value> {
    let none = Value::Null;
    let arg = |i: usize| args.get(i).unwrap_or(&none);
    let text = |i: usize| text_of(arg(i));
    let file = |i: usize| PathBuf::from(text(i));
    let int = |i: usize| arg(i).as_i64().unwrap_or(0);
    let done = Ok(Value::Null);
    match name {
        "swap" => {
            if arg(1).is_null() {
                SWAPS.lock().remove(&text(0));
            } else {
                SWAPS.lock().insert(text(0), arg(1).clone());
            }
            done
        }
        "bin.sweep" => {
            bin::sweep().await;
            done
        }
        "bin.recover" => {
            bin::recover();
            done
        }
        "mend.recover" => {
            mend::recover();
            done
        }
        "mend.tidy" => {
            mend::sweep(mend::leftovers());
            done
        }
        "mend.swap" => mend::swap(&file(0), &file(1), &file(2), || if arg(3) == &json!(true) { fail("нет места") } else { Ok(()) }).await.map(|_| Value::Null),
        "net.download" => {
            let label = arg(2).as_str().map(String::from);
            net::download(&text(0), &file(1), label.as_deref(), None, if int(4) > 0 { int(4) as u32 } else { 4 }).await.map(|f| json!(show_path(&f)))
        }
        "net.getJson" => net::get_json(&text(0)).await,
        "net.sweepMods" => {
            net::sweep_mods(&file(0));
            done
        }
        "net.hold" => {
            if arg(1) == &json!(true) {
                let (tell, hear) = tokio::sync::oneshot::channel();
                HELD.lock().insert(text(0), tell);
                let id = text(0);
                tauri::async_runtime::spawn(async move {
                    let _ = net::with_mods(&id, async {
                        let _ = hear.await;
                        Ok(())
                    })
                    .await;
                });
                sleep(30).await;
            } else {
                HELD.lock().remove(&text(0));
                sleep(30).await;
            }
            done
        }
        "net.pausedJob" => {
            net::cancellable("launch", "", async {
                net::while_paused().await;
                fail("другое")
            })
            .await
        }
        "autocopy.copyWorlds" => Ok(json!(autocopy::copy_now(text(0), int(1), int(2)).await)),
        "autocopy.stop" => {
            autocopy::stop().await;
            done
        }
        "launch.adoptGame" => Ok(adopt().await),
        "launch.beat" => Ok(beat(arg(0), int(1))),
        "launch.keepTime" => {
            launch::keep_time();
            done
        }
        "clock.hosts" => Ok(json!(news::CLOCKS)),
        "clock.middle" => Ok(json!(news::middle(arg(0).as_array().map(|x| x.iter().filter_map(Value::as_i64).collect()).unwrap_or_default()))),
        "java.javaMajor" => Ok(json!(java::java_major(&text(0)).await)),
        "java.versionInfo" => Ok(java::version_info(&text(0)).await.ok().flatten().unwrap_or(Value::Null)),
        "java.javaNeededFor" => Ok(json!(java::java_needed_for(&text(0)).await)),
        "world.watchLanWorld" => {
            world::watch(&text(0));
            done
        }
        "world.stopLanWatch" => {
            world::stop_watch(&text(0));
            done
        }
        "loaders.compareVersions" => Ok(json!(loaders::compare(&text(0), &text(1)) as i32)),
        "loaders.loaderVersionOf" => Ok(json!(loaders::loader_version_of(&text(0), &text(1), &text(2)))),
        "loaders.needsJavaFix" => Ok(json!(loaders::needs_java_fix(&text(0), &text(1)))),
        "loaders.installLoader" => loaders::install(&text(0), &text(1), false).await.map(|id| json!(id)),
        "loaders.loaderNow" => Ok(json!(need(&text(0)).map(|p| loaders::loader_now(&p))?)),
        "loaders.mavenPath" => Ok(json!(loaders::maven_path(&text(0)))),
        "loaders.loadersFor" => Ok(json!(loaders::loaders_for(&text(0), &text(1)))),
        "loaders.loaderFits" => Ok(json!(loaders::fits(&text(0), &text(1)).await)),
        "modinfo.atLeast" => Ok(json!(modinfo::at_least(arg(0)))),
        "servers.parseServerAddress" => servers::parse_address(&text(0)).map(|(host, port, shown)| json!({ "host": host, "port": port, "shown": shown })),
        "saves.createProfileBackup" => saves::create_backup(&need(&text(0))?, arg(1) == &json!(true)).await.map(|id| json!(id)),
        "saves.trimOwnBackups" => {
            saves::trim_backups(&need(&text(0))?, "").await;
            done
        }
        "leave.leave" => {
            leave::leave().await;
            done
        }
        "leave.calm" => leave::calm().map(|_| Value::Null),
        "gamewindow.look" => Ok(json!(system::has_window(int(0)))),
        "gamewindow.askToClose" => Ok(json!(system::ask_to_close(int(0)))),
        "gpu.cards" => Ok(json!(gpu::cards())),
        "gpu.strong" => {
            gpu::strong(&text(0)).await;
            done
        }
        "firstrun.firstOptions" => firstrun::first_options(&file(0), &file(1), &text(2)).map(|x| json!(x)),
        "firstrun.langFor" => Ok(json!(firstrun::lang_for(&text(0), &text(1)))),
        "achievements.trimCache" => {
            achievements::trim_cache();
            done
        }
        "achievements.catalog" => Ok((*achievements::catalog(&need(&text(0))?).await).clone()),
        "crash.explain" => {
            let mods: Vec<crash::Mod> = arg(1).as_array().map(|x| x.iter().map(|m| crash::Mod { file: m.s("file"), id: m.s("id"), name: m.s("name"), gives: m.strings("gives"), needs: m.strings("needs"), at: m.i("at") }).collect()).unwrap_or_default();
            let found = crash::explain(&text(0), &text(2), "", &mods);
            Ok(json!({ "category": found.category, "diagnosis": found.diagnosis, "part": found.part }))
        }
        "world.nameAt" => Ok(json!(landscape::name_at(&file(0), int(1) as i32, int(2) as i32, int(3) as i32))),
        "world.last" => Ok(landscape::last_world(&file(0)).map(|w| json!([w.name, w.player.map(|p| file_name(&p).replace(".dat", ""))])).unwrap_or(Value::Null)),
        "world.apply" => {
            let edits: Vec<worldedit::Edit> = arg(1)
                .as_array()
                .map(|all| all.iter().map(|e| worldedit::Edit { x: e.i("x") as i32, y: e.i("y") as i32, z: e.i("z") as i32, name: e.s("name"), props: Vec::new(), number: e["number"].as_array().map(|n| (n[0].as_u64().unwrap_or(0) as u16, n[1].as_u64().unwrap_or(0) as u8)) }).collect())
                .unwrap_or_default();
            worldedit::apply_edits(&file(0), &edits, std::path::Path::new("")).map(|x| json!([x.0, x.1]))
        }
        "pack.read" => pack::read_index(arg(0)).map(|p| json!({ "name": p.name, "mc": p.mc, "loader": p.loader, "loaderVersion": p.loader_version, "files": p.files.iter().map(|f| f.optional).collect::<Vec<_>>() })),
        "servers.protocolOf" => Ok(json!(servers::protocol_of(&text(0)))),
        "modpacks.installPackFile" => modpacks::install_file(file(0)).await,
        "account.plain" => Ok(json!(account::plain(&text(0)).text)),
        "account.lock" => Ok(json!(vault::lock_text(&text(0)).unwrap_or_default())),
        "yard.copyYard" => Ok(json!(yard::copy(&file(0), &file(1)))),
        "unused.findUnused" => Ok(json!(storage::find_unused().items.iter().map(|x| show_path(&x.file)).collect::<Vec<_>>())),
        "core.startLog" => start_log(&text(0), &LOGFILE).map(|_| json!(show_path(&LOGFILE))),
        "season.wear" => Ok(json!(season::wear(arg(0) == &json!(true)))),
        "season.icons" => Ok(json!([show_path(&season::icon_file(false)), show_path(&season::icon_file(true))])),
        "season.dress" => {
            let (link, winter, exe) = (file(0), arg(1) == &json!(true), std::env::current_exe()?);
            blocking(move || {
                let _ = unsafe { windows::Win32::System::Com::CoInitializeEx(None, windows::Win32::System::Com::COINIT_APARTMENTTHREADED) };
                Ok(json!(season::dress(&link, winter, &exe).unwrap_or(false)))
            })
            .await
        }
        "window.place" => {
            let win = window::main_window().ok_or_else(|| Fail::new("нет окна"))?;
            if arg(0).has("width") {
                win.set_size(tauri::LogicalSize::new(arg(0).i("width") as f64, arg(0).i("height") as f64))?;
            }
            if arg(0).has("x") {
                win.set_position(tauri::LogicalPosition::new(arg(0).i("x") as f64, arg(0).i("y") as f64))?;
            }
            done
        }
        "window.act" => {
            let win = window::main_window().ok_or_else(|| Fail::new("нет окна"))?;
            match text(0).as_str() {
                "hide" => window::hide(),
                "show" => window::show(),
                "unminimize" => win.unminimize()?,
                _ => return fail("Нет такого действия"),
            }
            done
        }
        _ => fail(format!("Нет такой проверки: {name}")),
    }
}

pub async fn run(what: &str, arg: &Value) -> Res<Value> {
    match what {
        "look" => Ok(look()),
        "set" => {
            set(arg);
            Ok(Value::Null)
        }
        "do" => {
            let list = arg.as_array().cloned().unwrap_or_default();
            act(&list.first().map(text_of).unwrap_or_default(), list.get(1..).unwrap_or(&[])).await
        }
        _ => fail("Нет такой проверки"),
    }
}
