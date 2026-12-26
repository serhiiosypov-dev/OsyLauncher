use crate::base::*;
use crate::leave::{calm, leave, may_leave, quit};
use crate::system::{open_url, safe_url};
use crate::{instance, modpacks, moved, options, season, world};
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, Ordering};
use std::sync::LazyLock;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::window::Color;
use tauri::{DragDropEvent, LogicalSize, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tokio::sync::oneshot;
use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2ProcessFailedEventArgs, COREWEBVIEW2_PROCESS_FAILED_KIND, COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED};
use webview2_com::ProcessFailedEventHandler;

pub fn main_window() -> Option<WebviewWindow> {
    APP.get()?.get_webview_window("main")
}

pub fn view_folder() -> PathBuf {
    USER.join("view")
}

pub fn browser_args() -> String {
    let mut out = String::from(
        "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,IntensiveWakeUpThrottling,CalculateNativeWinOcclusion,WebRtcHideLocalIpsWithMdns,msEdgeSidebarV2,Translate --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --disable-pinch --overscroll-history-navigation=0",
    );
    if settings().save_memory {
        out.push_str(" --disable-gpu");
    }
    out
}

static SEEN: AtomicI64 = AtomicI64::new(-1);

fn tell_seen(force: bool) {
    let Some(win) = main_window() else { return };
    let seen = win.is_visible().unwrap_or(true) && !win.is_minimized().unwrap_or(false);
    if SEEN.swap(seen as i64, Ordering::SeqCst) != seen as i64 || force {
        send("window:seen", json!(seen));
    }
}

pub fn show() {
    if let Some(win) = main_window() {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        tell_seen(false);
    }
}

pub fn hide() {
    if let Some(win) = main_window() {
        let _ = win.hide();
        tell_seen(false);
    }
}

pub fn show_if_hidden() {
    if main_window().map(|w| !w.is_visible().unwrap_or(true)).unwrap_or(false) {
        show();
    }
}

pub fn dress() {
    if let Some(win) = main_window() {
        let _ = win.set_icon(season::window_icon());
    }
    if let Some(tray) = app().tray_by_id("osy") {
        let _ = tray.set_icon(Some(season::tray_icon()));
    }
}

fn tray_menu() -> tauri::Result<Menu<tauri::Wry>> {
    let app = app();
    Menu::with_items(
        &app,
        &[&MenuItem::with_id(&app, "open", say("Открыть", "Відкрити", "Open"), true, None::<&str>)?, &PredefinedMenuItem::separator(&app)?, &MenuItem::with_id(&app, "quit", say("Выйти", "Вийти", "Quit"), true, None::<&str>)?],
    )
}

pub fn refresh_tray() {
    if let (Some(tray), Ok(menu)) = (app().tray_by_id("osy"), tray_menu()) {
        let _ = tray.set_menu(Some(menu));
    }
}

fn make_tray() -> tauri::Result<()> {
    TrayIconBuilder::with_id("osy")
        .icon(season::tray_icon())
        .tooltip("OsyLauncher")
        .menu(&tray_menu()?)
        .show_menu_on_left_click(false)
        .on_menu_event(|_, event| match event.id().as_ref() {
            "open" => show(),
            "quit" => {
                tauri::async_runtime::spawn(leave());
            }
            _ => {}
        })
        .on_tray_icon_event(|_, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show();
            }
        })
        .build(&app())?;
    Ok(())
}

const LEAST: (f64, f64) = (820.0, 560.0);

struct Spot {
    place: Option<(PhysicalPosition<i32>, PhysicalSize<u32>)>,
    max: bool,
}

fn last_place() -> Spot {
    let w = with(|c| c.get("window"));
    let max = w.b("max");
    let none = Spot { place: None, max };
    if !["x", "y", "width", "height"].iter().all(|k| w[*k].is_number()) || w.n("width") < LEAST.0 || w.n("height") < LEAST.1 {
        return none;
    }
    for screen in app().available_monitors().unwrap_or_default() {
        let k = screen.scale_factor();
        let area = screen.work_area();
        let (left, top) = (area.position.x as f64, area.position.y as f64);
        let (right, bottom) = (left + area.size.width as f64, top + area.size.height as f64);
        let (x, y) = (w.n("x") * k, w.n("y") * k);
        let (width, height) = ((w.n("width") * k).min(right - left), (w.n("height") * k).min(bottom - top));
        if (x + width).min(right) - x.max(left) >= 200.0 && y >= top - 10.0 && y <= bottom - 60.0 {
            return Spot { place: Some((PhysicalPosition::new(x.round() as i32, y.round() as i32), PhysicalSize::new(width.round() as u32, height.round() as u32))), max };
        }
    }
    none
}

static MOVED: AtomicU64 = AtomicU64::new(0);

fn remember_place() {
    let mine = MOVED.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn(async move {
        sleep(700).await;
        if MOVED.load(Ordering::SeqCst) != mine {
            return;
        }
        let Some(win) = main_window() else { return };
        if win.is_fullscreen().unwrap_or(true) || win.is_minimized().unwrap_or(true) || !win.is_visible().unwrap_or(false) {
            return;
        }
        let was = with(|c| c.get("window"));
        let max = win.is_maximized().unwrap_or(false);
        let mut next = if was.is_object() { was.clone() } else { json!({}) };
        if !max {
            let (Ok(at), Ok(size), Ok(k)) = (win.outer_position(), win.inner_size(), win.scale_factor()) else { return };
            let round = |n: f64| (n / k).round() as i64;
            next = json!({ "x": round(at.x as f64), "y": round(at.y as f64), "width": round(size.width as f64), "height": round(size.height as f64) });
        }
        next["max"] = json!(max);
        if next != was {
            edit(|c| c.set("window", next));
            save();
        }
    });
}

static FALLS: Mutex<Vec<i64>> = Mutex::new(Vec::new());

fn relaunch() {
    let args: Vec<String> = std::env::args().skip(1).filter(|a| a != QUIET && a != instance::WAIT).collect();
    if trial_note("OSY_LEFT", &format!("снова {}", args.join(" "))) {
        return quit();
    }
    if let Ok(exe) = std::env::current_exe() {
        let _ = std::process::Command::new(exe).args(args).arg(instance::WAIT).spawn();
    }
    quit();
}

async fn fallen(kind: COREWEBVIEW2_PROCESS_FAILED_KIND) {
    if LIVE.quitting.load(Ordering::SeqCst) {
        return;
    }
    crash_note(&format!("окно: {}", kind.0));
    let often = {
        let mut falls = FALLS.lock();
        let at = now();
        falls.push(at);
        falls.retain(|t| at - t < 60_000);
        let often = falls.len() > 3;
        if often {
            falls.clear();
        }
        often
    };
    if often {
        let text = say(
            "Окно лаунчера падает снова и снова. Обычно помогает обновление драйвера видеокарты.",
            "Вікно лаунчера падає знову й знову. Зазвичай допомагає оновлення драйвера відеокарти.",
            "The launcher window keeps crashing. Updating the graphics driver usually helps.",
        );
        if !ask_box("OsyLauncher", text, say("Попробовать ещё", "Спробувати ще", "Try again"), say("Выйти", "Вийти", "Quit")).await {
            return quit();
        }
    }
    if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED {
        return relaunch();
    }
    if let Some(win) = main_window() {
        let _ = win.set_fullscreen(false);
        *LIVE.notice.lock() = "Окно лаунчера сбилось и открылось заново.".into();
        sleep(200).await;
        let _ = win.reload();
    }
}

fn tune(win: &WebviewWindow) {
    let _ = win.with_webview(|view| unsafe {
        let Ok(core) = view.controller().CoreWebView2() else { return };
        let mut token = 0;
        let _ = core.add_ProcessFailed(
            &ProcessFailedEventHandler::create(Box::new(|_, args: Option<ICoreWebView2ProcessFailedEventArgs>| {
                let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
                if let Some(args) = args {
                    args.ProcessFailedKind(&mut kind)?;
                }
                if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED || kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED {
                    tauri::async_runtime::spawn(fallen(kind));
                }
                Ok(())
            })),
            &mut token,
        );
    });
}

static SHOWN: AtomicBool = AtomicBool::new(false);

fn loaded(win: &WebviewWindow, quiet: bool, max: bool) {
    if !SHOWN.swap(true, Ordering::SeqCst) && !quiet {
        if max {
            let _ = win.maximize();
        }
        let _ = win.show();
        let _ = win.set_focus();
    }
    let _ = win.eval("window.osyStartSplash?.()");
    tauri::async_runtime::spawn(async {
        if page_number("localStorage.getItem('osy-moved')||!window.osyMoving?1:0", Duration::from_secs(20)).await == 1 {
            moved::done();
        }
    });
    tell_seen(true);
    world::remind();
    let text = std::mem::take(&mut *LIVE.notice.lock());
    if !text.is_empty() {
        tauri::async_runtime::spawn(async move {
            sleep(3200).await;
            notice(&text);
        });
    }
}

fn is_own(url: &url::Url) -> bool {
    url.host_str() == Some("tauri.localhost") || url.scheme() == "tauri" || url.as_str() == "about:blank"
}

pub fn open(args: &[String]) -> tauri::Result<()> {
    let lang = options::installer_language();
    let mut query: Vec<String> = Vec::new();
    if !lang.is_empty() {
        query.push(format!("lang={lang}"));
    }
    if season::worn() {
        query.push("season=winter".into());
    }
    let page = if query.is_empty() { "index.html".into() } else { format!("index.html?{}", query.join("&")) };
    let spot = last_place();
    let quiet = settings().tray && args.iter().any(|a| a == QUIET);
    let max = spot.max;
    let app = app();
    let mut make = WebviewWindowBuilder::new(&app, "main", WebviewUrl::App(page.into()))
        .title("OsyLauncher")
        .inner_size(1120.0, 720.0)
        .min_inner_size(LEAST.0, LEAST.1)
        .center()
        .decorations(false)
        .shadow(true)
        .visible(false)
        .background_color(Color(43, 45, 49, 255))
        .icon(season::window_icon())?
        .data_directory(view_folder())
        .additional_browser_args(&browser_args())
        .browser_accelerator_keys(false)
        .general_autofill_enabled(false)
        .zoom_hotkeys_enabled(false)
        .on_navigation(|url| {
            if is_own(url) {
                return true;
            }
            if safe_url(url.as_str()) {
                let _ = open_url(url.as_str());
            }
            false
        })
        .on_new_window(|url, _| {
            if safe_url(url.as_str()) {
                let _ = open_url(url.as_str());
            }
            NewWindowResponse::Deny
        })
        .on_page_load(move |win, load| match load.event() {
            PageLoadEvent::Started => {
                deaf();
                modpacks::page_gone();
            }
            PageLoadEvent::Finished => loaded(&win, quiet, max),
        });
    if let Some(script) = moved::script() {
        make = make.initialization_script(script);
    }
    let win = make.build()?;
    if let Some((at, size)) = spot.place {
        let _ = win.set_size(size);
        let _ = win.set_position(at);
    }
    tune(&win);
    win.on_window_event(|event| match event {
        WindowEvent::CloseRequested { api, .. } => {
            if LIVE.quitting.load(Ordering::SeqCst) {
                return;
            }
            api.prevent_close();
            if settings().tray {
                hide();
            } else {
                tauri::async_runtime::spawn(leave());
            }
        }
        WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
            tell_seen(false);
            remember_place();
        }
        WindowEvent::Focused(_) => tell_seen(false),
        WindowEvent::DragDrop(drag) => {
            let show = |kind: &str, paths: &[PathBuf]| send("drag", json!({ "kind": kind, "paths": paths.iter().map(|p| show_path(p)).collect::<Vec<_>>() }));
            match drag {
                DragDropEvent::Enter { paths, .. } => show("dragenter", paths),
                DragDropEvent::Drop { paths, .. } => show("drop", paths),
                DragDropEvent::Leave => show("dragleave", &[]),
                _ => {}
            }
        }
        _ => {}
    });
    make_tray()?;
    Ok(())
}

pub static ZOOM: Mutex<f64> = Mutex::new(1.0);

fn zoom(factor: f64) -> Res<Value> {
    if !(0.5..=2.0).contains(&factor) {
        return Ok(json!(1));
    }
    let win = main_window().ok_or_else(|| Fail::new("Окно закрыто"))?;
    let size: LogicalSize<f64> = win.inner_size()?.to_logical(win.scale_factor()?);
    let room = ((size.width / LEAST.0).min(size.height / LEAST.1) * 100.0).floor() / 100.0;
    let next = factor.min(1.0).max(factor.min(room));
    let mut have = ZOOM.lock();
    if (*have - next).abs() > 0.004 {
        win.set_zoom(next)?;
        *have = next;
    }
    Ok(json!(next))
}

pub async fn command(what: &str, arg: &Value) -> Res<Value> {
    let win = main_window().ok_or_else(|| Fail::new("Окно закрыто"))?;
    match what {
        "minimize" => win.minimize()?,
        "maximize" => win.maximize()?,
        "restore" => win.unmaximize()?,
        "isMaximized" => return Ok(json!(win.is_maximized()?)),
        "close" => win.close()?,
        "show" => show(),
        "zoom" => return zoom(arg.as_f64().unwrap_or(0.0)),
        "full" => {
            let on = arg == &json!(true);
            if win.is_fullscreen()? != on {
                win.set_fullscreen(on)?;
            }
        }
        "reload" => {
            *ZOOM.lock() = 1.0;
            tauri::async_runtime::spawn(async move {
                sleep(50).await;
                let _ = win.reload();
            });
        }
        "relaunch" => {
            calm()?;
            if !may_leave().await {
                return Ok(json!(false));
            }
            relaunch();
        }
        _ => return fail("Неизвестная команда окна"),
    }
    Ok(json!(true))
}

static ASKED: LazyLock<Mutex<HashMap<u64, oneshot::Sender<f64>>>> = LazyLock::new(Default::default);
static ASK_SEQ: AtomicU64 = AtomicU64::new(0);

pub fn answer(id: u64, value: f64) {
    if let Some(tell) = ASKED.lock().remove(&id) {
        let _ = tell.send(value);
    }
}

pub async fn page_number(script: &str, wait: Duration) -> i64 {
    let Some(win) = main_window() else { return 0 };
    let id = ASK_SEQ.fetch_add(1, Ordering::SeqCst);
    let (tell, hear) = oneshot::channel();
    ASKED.lock().insert(id, tell);
    let _ = win.eval(format!("window.__TAURI_INTERNALS__.invoke('reply',{{id:{id},value:Number({script})||0}})"));
    let out = tokio::time::timeout(wait, hear).await.ok().and_then(|x| x.ok()).unwrap_or(0.0);
    ASKED.lock().remove(&id);
    out as i64
}

fn dialog(title: &str, kind: &str, exts: &[&str]) -> rfd::AsyncFileDialog {
    let mut out = rfd::AsyncFileDialog::new();
    if !exts.is_empty() {
        out = out.add_filter(kind, exts);
    }
    if !title.is_empty() {
        out = out.set_title(title);
    }
    if let Some(win) = main_window() {
        out = out.set_parent(&win);
    }
    out
}

fn given() -> Option<PathBuf> {
    trial("OSY_PICK").map(PathBuf::from)
}

pub async fn ask_open(title: &str, kind: &str, exts: &[&str]) -> Option<PathBuf> {
    if let Some(list) = given() {
        return read_text(&list).map(|t| PathBuf::from(t.trim())).filter(|p| !p.as_os_str().is_empty());
    }
    dialog(title, kind, exts).pick_file().await.map(|f| f.path().to_path_buf())
}

pub async fn ask_open_many(kind: &str, exts: &[&str]) -> Option<Vec<PathBuf>> {
    if let Some(list) = given() {
        return read_text(&list).map(|t| t.lines().map(PathBuf::from).collect());
    }
    dialog("", kind, exts).pick_files().await.map(|all| all.iter().map(|f| f.path().to_path_buf()).collect())
}

pub async fn ask_folder(title: &str, from: &str) -> Option<PathBuf> {
    if let Some(list) = given() {
        return read_text(&list).map(|t| PathBuf::from(t.trim()));
    }
    let mut from = PathBuf::from(from);
    while !from.exists() && from.pop() {}
    dialog(title, "", &[]).set_directory(from).pick_folder().await.map(|f| f.path().to_path_buf())
}

pub async fn ask_save(title: &str, name: &str, kind: &str, exts: &[&str]) -> Option<PathBuf> {
    if let Some(list) = given() {
        return read_text(&list).map(|t| PathBuf::from(t.trim())).filter(|p| !p.as_os_str().is_empty());
    }
    dialog(title, kind, exts).set_file_name(name).save_file().await.map(|f| f.path().to_path_buf())
}

pub async fn ask_box(title: &str, text: &str, yes: &str, no: &str) -> bool {
    if trial_note("OSY_ASKED", &format!("{title} | {text} | {yes} | {no}")) {
        return given().and_then(|f| read_text(&f)).map(|t| t.trim() == "yes").unwrap_or(false);
    }
    let mut out = rfd::AsyncMessageDialog::new().set_level(rfd::MessageLevel::Warning).set_title("OsyLauncher").set_description(if title == "OsyLauncher" { text.to_string() } else { format!("{title}\n\n{text}") }).set_buttons(rfd::MessageButtons::OkCancelCustom(yes.into(), no.into()));
    if let Some(win) = main_window().filter(|w| w.is_visible().unwrap_or(false)) {
        out = out.set_parent(&win);
    }
    match out.show().await {
        rfd::MessageDialogResult::Ok | rfd::MessageDialogResult::Yes => true,
        rfd::MessageDialogResult::Custom(said) => said == yes,
        _ => false,
    }
}
