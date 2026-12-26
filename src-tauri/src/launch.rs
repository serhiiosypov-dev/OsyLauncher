use crate::base::*;
use crate::minecraft::{self, Plan};
use crate::net::*;
use crate::servers::{format_address, parse_address};
use crate::system;
use crate::{account, achievements, autocopy, controls, discord, firstrun, gpu, java, loaders, memory, profiles, rx, skins, window, world};
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::sync::{Arc, LazyLock};
use std::time::Duration;
use tokio::io::{AsyncRead, AsyncReadExt};

const MOST: usize = 3;
const ASLEEP: i64 = 3 * 60_000;
const PATIENCE: u64 = 60;

fn launch_jvm(p: &Profile, version: &Value, custom: &str, configured: &str) -> Res<Vec<String>> {
    let natives = ROOT.join("natives").join(format!("{}-java", p.mc));
    let values = HashMap::from([
        ("natives_directory", show_path(&natives)),
        ("library_directory", show_path(&LIBS)),
        ("classpath_separator", ";".to_string()),
        ("version_name", if custom.is_empty() { p.mc.clone() } else { custom.into() }),
        ("launcher_name", "OsyLauncher".into()),
        ("launcher_version", VERSION.into()),
    ]);
    let loader = if custom.is_empty() { Value::Null } else { read_json(&VDIR.join(custom).join(format!("{custom}.json"))).unwrap_or_default() };
    let own = java::jvm_args_for(&p.mc, configured);
    let shadow = own.iter().any(|a| a.starts_with("-XX:StackShadowPages"));
    let mut args: Vec<String> = minecraft::version_jvm_args(version, &values)
        .into_iter()
        .chain(minecraft::version_jvm_args(&loader, &values))
        .filter(|a| !a.contains("${") && !(shadow && a.starts_with("-XX:StackShadowPages")))
        .collect();
    let mark = show_path(&natives);
    for arg in &args {
        if let Some(m) = rx!(r"^-D[\w.]+=(.+)$").captures(arg).filter(|m| m[1].starts_with(&mark)) {
            std::fs::create_dir_all(&m[1])?;
        }
    }
    let sockets = ROOT.join("tmp").join("java");
    std::fs::create_dir_all(&sockets)?;
    args.push(format!("-Djdk.net.unixdomain.tmpdir={}", sockets.display()));
    args.extend(own);
    Ok(args)
}

pub fn join_args(mc: &str, address: &str) -> Res<Vec<String>> {
    if address.is_empty() {
        return Ok(Vec::new());
    }
    let (host, port, _) = parse_address(address)?;
    let quick = if let Some(m) = rx!(r"^(\d\d)w(\d\d)").captures(mc) {
        format!("{}{}", &m[1], &m[2]).parse::<i64>().unwrap_or(0) >= 2314
    } else if let Some(m) = rx!(r"^(\d+)\.(\d+)").captures(mc) {
        let (major, minor) = (m[1].parse::<i64>().unwrap_or(0), m[2].parse::<i64>().unwrap_or(0));
        major > 1 || major == 1 && minor >= 20
    } else {
        false
    };
    Ok(if quick { vec!["--quickPlayMultiplayer".into(), format_address(&host, port)] } else { vec!["--server".into(), host, "--port".into(), port.to_string()] })
}

fn offline_args(p: &Profile, ms: bool) -> Vec<String> {
    if ms || !rx!(r"^1\.16\.[45]$").is_match(&p.mc) {
        return Vec::new();
    }
    [("auth", "https://authserver.mojang.com"), ("account", "https://api.mojang.com"), ("session", "https://sessionserver.mojang.com"), ("services", "https://offline.invalid")]
        .iter()
        .map(|(name, url)| format!("-Dminecraft.api.{name}.host={url}"))
        .collect()
}

static SERVERS: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(Default::default);

pub fn last_server(id: &str) -> String {
    SERVERS.lock().get(id).cloned().unwrap_or_default()
}

pub fn show_games() {
    let lan = LIVE.lan_id.lock().clone();
    let games = LIVE.games.lock().clone();
    let on: Vec<(Profile, i64)> = games.iter().filter(|(_, g)| g.from.load(Ordering::SeqCst) > 0).filter_map(|(id, g)| prof(id).map(|p| (p, g.from.load(Ordering::SeqCst)))).collect();
    let shown = on.iter().find(|(p, _)| p.id == lan).or(on.last());
    let presence = match shown {
        Some((p, from)) => json!({ "playing": true, "id": p.id, "profile": p.name, "game": p.mc, "since": from }),
        None => json!({ "playing": false }),
    };
    *LIVE.presence.lock() = presence.clone();
    let mut out = presence;
    out["games"] = json!(LIVE.game_ids());
    send("game:presence", out);
    discord::tell();
}

pub fn beat(run: &Run, at: i64) {
    let from = run.from.load(Ordering::SeqCst);
    if from == 0 {
        return;
    }
    let mut clock = run.clock.lock();
    if clock.open == 0 {
        clock.open = from;
    }
    if clock.seen == 0 {
        clock.seen = from;
    }
    if at - clock.seen > ASLEEP || at < clock.seen {
        let part = (clock.open, clock.seen);
        clock.parts.push(part);
        clock.open = at;
    }
    clock.seen = at;
}

fn count_time(id: &str, parts: &[(i64, i64)]) {
    let mut total = 0;
    for (from, to) in parts.iter().filter(|(a, b)| b > a) {
        profiles::add_play_time(*from, *to);
        total += to - from;
    }
    edit_prof(id, |p| p.play_seconds += (total as f64 / 1000.0).round() as i64);
    save();
}

fn told_played(id: &str) {
    if let Some(p) = prof(id) {
        send("profile:played", json!({ "id": p.id, "lastPlayed": p.last_played, "launches": p.launches, "playSeconds": p.play_seconds }));
    }
}

fn game_ended(run: &Arc<Run>, code: i64, hint: &str) {
    let id = &run.id;
    controls::learn(id);
    achievements::on_close(id);
    world::stop_watch(id);
    LIVE.games.lock().retain(|(x, _)| x != id);
    let from = run.from.load(Ordering::SeqCst);
    if from > 0 {
        beat(run, now());
        let clock = run.clock.lock().clone();
        let mut parts = clock.parts;
        parts.push((clock.open, clock.seen));
        count_time(id, &parts);
        told_played(id);
        autocopy::copy_worlds(id, from, 4000);
    }
    show_games();
    if !LIVE.launching.load(Ordering::SeqCst) {
        progress_off();
        transfer_off();
    }
    if !LIVE.any_game() {
        window::show();
    }
    send("closed", json!({ "id": id, "code": code, "signal": null, "hint": hint, "stopped": run.stopped.load(Ordering::SeqCst) }));
}

static RUNNING: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("running.json"));
static RUNNING_LOCK: Mutex<()> = Mutex::new(());

pub fn read_running() -> Vec<Value> {
    match read_json(&RUNNING) {
        Some(Value::Array(list)) => list.into_iter().filter(Value::is_object).collect(),
        Some(one) if one.is_object() => vec![one],
        _ => Vec::new(),
    }
}

fn change_running(work: impl FnOnce(&mut Vec<Value>)) {
    let _one = RUNNING_LOCK.lock();
    let mut list = read_running();
    work(&mut list);
    if list.is_empty() {
        remove(&RUNNING);
    } else {
        let _ = std::fs::write(&*RUNNING, Value::Array(list).to_string());
    }
}

fn forget(id: &str) {
    change_running(|list| list.retain(|x| x["id"] != id));
}

fn remember(id: &str, pid: i64, log: &Path) {
    change_running(|list| {
        list.retain(|x| x["id"] != id);
        list.push(json!({ "pid": pid, "id": id, "at": now(), "log": file_name(log) }));
    });
}

fn parts_of(was: &Value) -> Vec<(i64, i64)> {
    was.list("parts").iter().filter_map(|x| Some((x.get(0)?.as_i64()?, x.get(1)?.as_i64()?))).collect()
}

fn settle(p: &Profile, was: &Value) {
    controls::learn(&p.id);
    let home = p.dir();
    let mut signs = vec![mtime(&home.join("logs").join("latest.log"))];
    signs.extend(names(&home.join("saves")).iter().map(|n| mtime(&home.join("saves").join(n).join("level.dat"))));
    let at = if was.i("open") > 0 { was.i("open") } else { was.i("at") };
    let end = now().min(was.i("seen").max(signs.into_iter().max().unwrap_or(0)));
    if end <= at {
        return;
    }
    let mut parts = parts_of(was);
    parts.push((at, end));
    count_time(&p.id, &parts);
    autocopy::copy_worlds(&p.id, was.i("at"), 15000);
}

pub async fn adopt(was: Value) {
    let (id, pid, at) = (was.s("id"), was.i("pid"), was.i("at"));
    let known = prof(&id);
    if known.is_none() || LIVE.playing(&id) || pid <= 0 || at == 0 || !system::alive(pid) {
        if !LIVE.playing(&id) {
            forget(&id);
            if let Some(p) = known.filter(|_| at > 0) {
                settle(&p, &was);
            }
        }
        return;
    }
    let p = known.unwrap();
    if (system::started_at(pid) - at).abs() > 20000 {
        forget(&id);
        settle(&p, &was);
        return;
    }
    let name = was.s("log");
    let log = if rx!(r"^latest(?:-\d)?\.log$").is_match(&name) { LOGFILE.with_file_name(name) } else { LOGFILE.clone() };
    let run = Arc::new(Run {
        id: id.clone(),
        pid: AtomicI64::new(pid),
        from: AtomicI64::new(at),
        log: log.clone(),
        stopped: AtomicBool::new(false),
        closing: AtomicBool::new(false),
        closed: AtomicBool::new(false),
        clock: Mutex::new(Beat { parts: parts_of(&was), open: if was.i("open") > 0 { was.i("open") } else { at }, seen: now() }),
    });
    LIVE.games.lock().push((id.clone(), run.clone()));
    LIVE.runs.lock().insert(id.clone(), (log, at));
    LIVE.session_at.store(at, Ordering::SeqCst);
    *LIVE.last_launch.lock() = id.clone();
    show_games();
    world::watch(&id);
    while system::alive(pid) {
        sleep(2000).await;
    }
    forget(&id);
    game_ended(&run, 0, "");
}

pub fn start() {
    for was in read_running() {
        tauri::async_runtime::spawn(adopt(was));
    }
    tauri::async_runtime::spawn(async {
        loop {
            sleep(30_000).await;
            for (_, run) in LIVE.games.lock().clone() {
                beat(&run, now());
            }
        }
    });
}

pub fn keep_time() {
    let games = LIVE.games.lock().clone();
    if games.is_empty() {
        return;
    }
    change_running(|list| {
        for x in list.iter_mut() {
            let Some((_, run)) = games.iter().find(|(id, _)| x["id"] == id.as_str()) else { continue };
            if run.from.load(Ordering::SeqCst) == 0 {
                continue;
            }
            beat(run, now());
            let clock = run.clock.lock();
            x["parts"] = json!(clock.parts);
            x["open"] = json!(clock.open);
            x["seen"] = json!(clock.seen);
        }
    });
}

struct Lines {
    rest: Vec<u8>,
}

impl Lines {
    fn take(&mut self, chunk: &[u8]) -> Option<String> {
        self.rest.extend_from_slice(chunk);
        let end = self.rest.iter().rposition(|b| *b == b'\n').map(|n| n + 1).or((self.rest.len() > 65536).then_some(self.rest.len()))?;
        let whole: Vec<u8> = self.rest.drain(..end).collect();
        Some(String::from_utf8_lossy(&whole).into_owned())
    }
}

async fn listen(mut pipe: impl AsyncRead + Unpin, run: Arc<Run>) {
    let (mut chunk, mut lines) = (vec![0u8; 32768], Lines { rest: Vec::new() });
    loop {
        let size = pipe.read(&mut chunk).await.unwrap_or(0);
        if size == 0 {
            break;
        }
        first_words(&run);
        if let Some(text) = lines.take(&chunk[..size]) {
            log_to(&run.log, &text);
            achievements::on_line(&run.id, &text);
        }
    }
    if !lines.rest.is_empty() {
        log_to(&run.log, &String::from_utf8_lossy(&lines.rest));
    }
}

fn first_words(run: &Arc<Run>) {
    if run.closed.load(Ordering::SeqCst) || run.from.compare_exchange(0, now(), Ordering::SeqCst, Ordering::SeqCst).is_err() {
        return;
    }
    let id = &run.id;
    edit_prof(id, |p| {
        p.launches += 1;
        p.last_played = iso_now();
    });
    edit(|c| c.last_profile = id.clone());
    save();
    told_played(id);
    world::watch(id);
    show_games();
    send("log", json!(if settings().hide_on_launch { "Minecraft загружается. Лаунчер спрячется, когда откроется окно игры" } else { "Игра запущена" }));
    progress_off();
    transfer_off();
}

async fn hide_when_shown(run: Arc<Run>) {
    let pid = run.pid.load(Ordering::SeqCst);
    let limit = now() + 10 * 60_000;
    while now() < limit {
        if run.closed.load(Ordering::SeqCst) {
            return;
        }
        if system::has_window(pid) {
            break;
        }
        sleep(500).await;
    }
    if settings().hide_on_launch && !run.stopped.load(Ordering::SeqCst) && !run.closed.load(Ordering::SeqCst) {
        window::hide();
    }
}

struct Launching;

impl Drop for Launching {
    fn drop(&mut self) {
        LIVE.launching.store(false, Ordering::SeqCst);
    }
}

async fn launch_game(arg: &Value) -> Res<()> {
    let id = if arg.is_string() { text_of(arg) } else { arg.s("id") };
    if LIVE.playing(&id) {
        return fail("Эта сборка уже запущена");
    }
    if LIVE.games.lock().len() >= MOST {
        return fail("Больше трёх игр сразу лаунчер не запускает");
    }
    if LIVE.files_busy.load(Ordering::SeqCst) {
        return fail(FILES_BUSY);
    }
    if LIVE.launching.swap(true, Ordering::SeqCst) {
        return fail("Запуск Minecraft уже выполняется");
    }
    let _launching = Launching;
    let done = launch_inner(arg, &id).await;
    if let Err(error) = &done {
        note(&if cancelled_now() { "Запуск отменён игроком".to_string() } else { format!("ОШИБКА: {}", error.text) });
    }
    done
}

async fn launch_inner(arg: &Value, id: &str) -> Res<()> {
    autocopy::stop().await;
    let address = if arg.is_string() { String::new() } else { arg.s("server") };
    let me = account().ok_or_else(|| Fail::new("Сначала войдите в аккаунт (Настройки)"))?;
    let lan_join = !address.is_empty() && arg.b("lan") && !me.ms();
    let mut p = need(id)?;
    mods_ready(id).await?;
    let taken: Vec<PathBuf> = LIVE.games.lock().iter().map(|(_, g)| g.log.clone()).collect();
    let file = ["latest.log", "latest-2.log", "latest-3.log"].iter().map(|n| LOGFILE.with_file_name(n)).find(|f| !taken.contains(f)).unwrap_or_else(|| LOGFILE.clone());
    let at = now();
    LIVE.session_at.store(at, Ordering::SeqCst);
    *LIVE.last_launch.lock() = id.into();
    LIVE.runs.lock().insert(id.into(), (file.clone(), at));
    SERVERS.lock().insert(id.into(), if arg.b("lan") { String::new() } else { address.clone() });
    start_log(&format!("MC {}, загрузчик {}", p.mc, p.loader), &file)?;
    progress(-1, "Подготовка…");
    let common = settings();
    let own = Value::Object(p.settings.clone());
    let stand_in = trial("OSY_GAME");
    let java = java::java_for(&p.mc).await?;
    let (have, wanted) = (java::java_major(&java).await, java::java_needed_for(&p.mc).await);
    note(&format!("Java {have}, нужна {wanted}: {java}"));
    let mut custom = String::new();
    if !p.vanilla() {
        custom = loaders::install(id, &java, false).await?;
        p = need(id)?;
        loaders::java_fix(&p).await?;
    }
    let version = minecraft::version_json_for(&p.mc, &custom).await?;
    let folder = if custom.is_empty() { p.mc.clone() } else { custom.clone() };
    let jar = VDIR.join(&folder).join(format!("{folder}.jar"));
    let size = version["downloads"]["client"].i("size") as u64;
    if size > 0 && std::fs::metadata(&jar).map(|m| m.len() != size).unwrap_or(false) {
        remove(&jar);
    }
    check_cancel()?;
    let auth = account::authorize().await?;
    gpu::strong(&java).await;
    let mut jvm = skins::agent_args(&p);
    if lan_join {
        jvm.push("-Dosy.lan=true".into());
    }
    jvm.extend(offline_args(&p, me.ms()));
    let words = if own.has("jvmArgs") { own.s("jvmArgs") } else { common.jvm_args.clone() };
    jvm.extend(launch_jvm(&p, &version, &custom, &words)?);
    let whole = |key: &str, usual: i64| if own.i(key) > 0 { own.i(key) } else { usual };
    let room = memory::plan(&p).await?;
    note(&format!("Память: {} ГБ, {}. Модов: {}, ресурспаки: {} МБ", room.ram, if room.auto { "подобрана лаунчером" } else { "задана вручную" }, room.mods, room.packs >> 20));
    let full = own["fullscreen"].as_bool().unwrap_or(common.fullscreen);
    let plan = Plan {
        mc: p.mc.clone(),
        kind: p.kind.clone(),
        custom,
        version: version.clone(),
        home: p.dir(),
        auth,
        ram: room.ram,
        size: if full { None } else { Some((whole("width", common.width), whole("height", common.height))) },
        join: join_args(&p.mc, &address)?,
        jvm,
        deep: false,
    };
    let show = |kind: &str, task: usize, total: usize| {
        let name = match kind {
            "assets" => "ресурсы",
            "natives" => "нативные файлы",
            _ => "библиотеки",
        };
        progress((task * 100 / total.max(1)) as i64, &format!("Загрузка: {name}"));
    };
    let args = minecraft::prepare(&plan, &show).await?;
    mods_ready(id).await?;
    check_cancel()?;
    let (home, release) = (plan.home.clone(), version.s("releaseTime"));
    if let Err(error) = blocking(move || firstrun::first_options(&home, &jar, &release)).await {
        note(&format!("Настройки игры не начаты: {}", error.text));
    }
    let whose = p.clone();
    if let Err(error) = blocking(move || controls::apply(&whose)).await {
        note(&format!("Общее управление не записано: {}", error.text));
    }
    log_to(&file, &format!("[OSY]: Launching with arguments {}", args.join(" ")));
    let mut command = tokio::process::Command::new(stand_in.as_deref().unwrap_or(&java));
    if stand_in.is_some() {
        trial_note("OSY_PLAN", &json!({
            "version": { "number": plan.mc, "type": plan.kind, "custom": plan.custom },
            "memory": { "max": format!("{}G", plan.ram) },
            "window": plan.size.map(|(w, h)| json!({ "width": w, "height": h })).unwrap_or(json!({ "fullscreen": true })),
            "quickPlay": plan.join.first().map(|x| x.starts_with("--quickPlay")).unwrap_or(false), "customLaunchArgs": Some(&plan.join).filter(|x| !x.is_empty()), "customArgs": plan.jvm, "home": show_path(&plan.home),
            "authorization": { "name": plan.auth.name, "uuid": plan.auth.uuid, "access_token": plan.auth.token }
        }).to_string());
        let long = swapped("game").map(|v| text_of(&v)).unwrap_or_else(|| "120".into());
        command.args(["-n", &long, "127.0.0.1"]);
    }
    command.args(&args).current_dir(&plan.home).stdin(std::process::Stdio::null()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).creation_flags(0x0800_0000 | 0x0000_0200);
    let mut child = command.spawn().map_err(|error| {
        log_to(&file, &format!("Windows не запустила Java: {error}"));
        Fail::new(format!("Не удалось запустить игру: {error}"))
    })?;
    let pid = child.id().map(|n| n as i64).unwrap_or(0);
    let run = Arc::new(Run {
        id: id.into(),
        pid: AtomicI64::new(pid),
        from: AtomicI64::new(0),
        log: file.clone(),
        stopped: AtomicBool::new(false),
        closing: AtomicBool::new(false),
        closed: AtomicBool::new(false),
        clock: Mutex::new(Beat::default()),
    });
    LIVE.games.lock().push((id.into(), run.clone()));
    remember(id, pid, &file);
    show_games();
    let (out, err) = (child.stdout.take().unwrap(), child.stderr.take().unwrap());
    let ears = (tauri::async_runtime::spawn(listen(out, run.clone())), tauri::async_runtime::spawn(listen(err, run.clone())));
    if common.hide_on_launch {
        tauri::async_runtime::spawn(hide_when_shown(run.clone()));
    }
    let (watched, mc) = (run.clone(), p.mc.clone());
    tauri::async_runtime::spawn(async move {
        let status = child.wait().await;
        let _ = tokio::time::timeout(Duration::from_secs(3), async {
            let _ = ears.0.await;
            let _ = ears.1.await;
        })
        .await;
        let code = status.ok().and_then(|s| s.code()).unwrap_or(1) as i64;
        watched.closed.store(true, Ordering::SeqCst);
        forget(&watched.id);
        let hint = if code != 0 && wanted == 8 && have > 8 { format!("Для {mc} нужна Java 8, а установлена {have}.") } else { String::new() };
        if !hint.is_empty() {
            log_to(&watched.log, &format!("ПОДСКАЗКА: {hint}"));
        }
        game_ended(&watched, code, &hint);
    });
    if cancelled_now() {
        run.stopped.store(true, Ordering::SeqCst);
        system::kill(pid);
        return Err(Fail::cancelled("Запуск отменён"));
    }
    Ok(())
}

pub async fn launch(arg: &Value) -> Res<Value> {
    match cancellable("launch", "", launch_game(arg)).await {
        Ok(()) => Ok(Value::Null),
        Err(error) => {
            progress_off();
            transfer_off();
            Err(error)
        }
    }
}

fn force(run: &Run) {
    system::kill(run.pid.load(Ordering::SeqCst));
}

fn stop_run(run: Arc<Run>) -> bool {
    run.stopped.store(true, Ordering::SeqCst);
    let pid = run.pid.load(Ordering::SeqCst);
    if run.closing.swap(true, Ordering::SeqCst) || pid <= 0 || !system::ask_to_close(pid) {
        force(&run);
        return false;
    }
    tauri::async_runtime::spawn(async move {
        sleep(PATIENCE * 1000).await;
        if !run.closed.load(Ordering::SeqCst) && LIVE.playing(&run.id) {
            force(&run);
        }
    });
    true
}

pub fn stop(id: &str) -> Value {
    let list: Vec<Arc<Run>> = LIVE.games.lock().iter().filter(|(x, _)| id.is_empty() || x == id).map(|(_, r)| r.clone()).collect();
    if list.is_empty() {
        return json!(false);
    }
    let asked: Vec<bool> = list.into_iter().map(stop_run).collect();
    if asked.contains(&true) {
        json!("closing")
    } else {
        json!(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn joins_by_version() {
        assert_eq!(join_args("1.21.1", "127.0.0.1:5000").unwrap(), vec!["--quickPlayMultiplayer", "127.0.0.1:5000"]);
        assert_eq!(join_args("23w14a", "127.0.0.1:5000").unwrap()[0], "--quickPlayMultiplayer");
        assert_eq!(join_args("1.16.5", "127.0.0.1:5000").unwrap(), vec!["--server", "127.0.0.1", "--port", "5000"]);
        assert!(join_args("1.8.9", "").unwrap().is_empty());
    }

    #[test]
    fn sleep_is_not_play() {
        let run = Run { id: "a".into(), pid: AtomicI64::new(0), from: AtomicI64::new(1000), log: PathBuf::new(), stopped: AtomicBool::new(false), closing: AtomicBool::new(false), closed: AtomicBool::new(false), clock: Mutex::new(Beat::default()) };
        beat(&run, 31_000);
        beat(&run, 61_000);
        beat(&run, 61_000 + ASLEEP + 1);
        let clock = run.clock.lock().clone();
        assert_eq!(clock.parts, vec![(1000, 61_000)]);
        assert_eq!(clock.open, 61_000 + ASLEEP + 1);
    }
}
