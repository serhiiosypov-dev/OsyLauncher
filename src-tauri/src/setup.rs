use crate::base::*;
use crate::files::measure_now;
use crate::system::{self, open_path, open_url, registry};
use crate::toast;
use crate::window::ask_folder;
use serde_json::{json, Value};
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::OnceLock;
use std::time::Duration;
use tauri::{WebviewUrl, WebviewWindowBuilder};

const EXE: &str = "OsyLauncher.exe";
const GUID: &str = "041c0f61-b8cc-57c4-8ff2-677951596127";
const UNINSTALL: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall";
const RUN: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const APPROVED: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";
const LANGUAGE: &str = "Software\\OsyLauncher";
const REMOVE: &str = "--osy-remove";
const FROM: &str = "--osy-from=";
const WINDOWLESS: &str = "/S";

static FILES: [(&str, &[u8]); 5] = [
    ("icon.ico", include_bytes!("../../build/icon.ico")),
    ("icon-winter.ico", include_bytes!("../../build/icon-winter.ico")),
    ("LICENSE", include_bytes!("../../LICENSE")),
    ("THIRD-PARTY.txt", include_bytes!("../../THIRD-PARTY.txt")),
    ("PRIVACY.md", include_bytes!("../../PRIVACY.md")),
];

const ELECTRON: [&str; 25] = [
    "locales",
    "resources",
    "chrome_100_percent.pak",
    "chrome_200_percent.pak",
    "d3dcompiler_47.dll",
    "dxcompiler.dll",
    "dxil.dll",
    "electron_wer.dll",
    "ffmpeg.dll",
    "icudtl.dat",
    "libEGL.dll",
    "libGLESv2.dll",
    "LICENSE.electron.txt",
    "LICENSES.chromium.html",
    "resources.pak",
    "snapshot_blob.bin",
    "v8_context_snapshot.bin",
    "vk_swiftshader.dll",
    "vk_swiftshader_icd.json",
    "vulkan-1.dll",
    "version",
    "uninstallerIcon.ico",
    "Uninstall OsyLauncher.exe",
    "swiftshader",
    "natives_blob.bin",
];

#[derive(Clone, Debug, PartialEq)]
enum Mode {
    Install,
    Remove(PathBuf),
}

static MODE: OnceLock<Mode> = OnceLock::new();

fn mode_of(exe: &Path, args: &[String]) -> Option<Mode> {
    if let Some(from) = args.iter().find_map(|a| a.strip_prefix(FROM)) {
        return Some(Mode::Remove(PathBuf::from(from)));
    }
    if args.iter().any(|a| a == REMOVE) {
        return Some(Mode::Remove(exe.parent()?.to_path_buf()));
    }
    let name = file_name(exe).to_lowercase();
    (name.starts_with("osylauncher-setup") && !args.iter().any(|a| a == QUIT)).then_some(Mode::Install)
}

fn usual_dir() -> PathBuf {
    PathBuf::from(std::env::var("LOCALAPPDATA").unwrap_or_else(|_| show_path(&APPDATA))).join("Programs").join("OsyLauncher")
}

fn quoted(text: &str) -> String {
    text.strip_prefix('"').and_then(|t| t.split('"').next()).unwrap_or(text).to_string()
}

fn have_dir() -> Option<PathBuf> {
    let key = registry(&format!("{UNINSTALL}\\{GUID}")).ok()?;
    let place = key.get_value::<String, _>("InstallLocation").ok().filter(|p| !p.is_empty()).map(PathBuf::from);
    let place = place.or_else(|| key.get_value::<String, _>("UninstallString").ok().and_then(|t| PathBuf::from(quoted(&t)).parent().map(Path::to_path_buf)));
    place.filter(|p| p.join(EXE).exists())
}

fn first_language() -> &'static str {
    let id = registry(LANGUAGE).and_then(|k| k.get_value::<u32, _>("Language")).unwrap_or(0);
    match id {
        1049 => return "ru",
        1058 => return "uk",
        1033 => return "en",
        _ => {}
    }
    match unsafe { windows::Win32::Globalization::GetUserDefaultUILanguage() } & 0x3ff {
        25 => "ru",
        34 => "uk",
        _ => "en",
    }
}

fn wait_free(dir: &Path, updated: bool) -> Res<()> {
    let exe = dir.join(EXE);
    let free = || system::running_from(dir).is_empty();
    let wait = |steps: u32| (0..steps).any(|_| {
        let ok = free();
        if !ok {
            std::thread::sleep(Duration::from_millis(300));
        }
        ok
    });
    if updated && wait(20) || free() {
        return Ok(());
    }
    if exe.exists() {
        if let Ok(mut child) = quiet(&exe).arg(QUIT).spawn() {
            for _ in 0..25 {
                if child.try_wait().map(|x| x.is_some()).unwrap_or(true) {
                    break;
                }
                std::thread::sleep(Duration::from_millis(300));
            }
            let _ = child.kill();
        }
    }
    if wait(20) {
        return Ok(());
    }
    system::running_from(dir).into_iter().for_each(|pid| system::kill(pid as i64));
    if wait(20) {
        return Ok(());
    }
    fail(say_in(first_language(), "Лаунчер не закрылся. Закройте его и повторите.", "Лаунчер не закрився. Закрийте його й повторіть.", "The launcher is still running. Close it and try again."))
}

fn say_in<'a>(lang: &str, ru: &'a str, uk: &'a str, en: &'a str) -> &'a str {
    match lang {
        "en" => en,
        "uk" => uk,
        _ => ru,
    }
}

fn desktop_link() -> PathBuf {
    trial("OSY_DESKTOP").map(PathBuf::from).or_else(|| crate::season::desktop().ok()).unwrap_or_default().join("OsyLauncher.lnk")
}

fn menu_link() -> PathBuf {
    APPDATA.join("Microsoft\\Windows\\Start Menu\\Programs\\OsyLauncher.lnk")
}

fn drop_files(dir: &Path, all: bool) -> Res<()> {
    for name in ELECTRON {
        erase(&dir.join(name))?;
    }
    if all {
        for (name, _) in FILES {
            erase(&dir.join(name))?;
        }
        erase(&dir.join(EXE))?;
        let _ = fs::remove_dir(dir);
    }
    Ok(())
}

fn put(dir: &Path, desktop: bool, lang: Option<&str>, updated: bool) -> Res<()> {
    let was = have_dir();
    if let Some(old) = &was {
        wait_free(old, updated)?;
    }
    wait_free(dir, updated)?;
    fs::create_dir_all(dir)?;
    let own = std::env::current_exe()?;
    let (temp, exe) = (dir.join("OsyLauncher.new"), dir.join(EXE));
    fs::copy(&own, &temp)?;
    erase(&exe)?;
    fs::rename(&temp, &exe)?;
    for (name, data) in FILES {
        fs::write(dir.join(name), data)?;
    }
    drop_files(dir, false)?;
    if let Some(old) = was.as_ref().filter(|old| !show_path(old).eq_ignore_ascii_case(&show_path(dir))) {
        let _ = drop_files(old, true);
    }
    system::shortcut(&menu_link(), &exe, dir)?;
    let link = desktop_link();
    if desktop {
        system::shortcut(&link, &exe, dir)?;
    } else if !updated {
        let _ = fs::remove_file(&link);
    }
    let key = registry(&format!("{UNINSTALL}\\{GUID}"))?;
    let place = show_path(&exe);
    for (name, value) in [
        ("DisplayName", format!("OsyLauncher {VERSION}")),
        ("DisplayVersion", VERSION.to_string()),
        ("DisplayIcon", format!("{place},0")),
        ("Publisher", "Osy".to_string()),
        ("InstallLocation", show_path(dir)),
        ("UninstallString", format!("\"{place}\" {REMOVE}")),
        ("QuietUninstallString", format!("\"{place}\" {REMOVE} {WINDOWLESS}")),
    ] {
        key.set_value(name, &value)?;
    }
    key.set_value("NoModify", &1u32)?;
    key.set_value("NoRepair", &1u32)?;
    key.set_value("EstimatedSize", &((measure_now(dir).bytes / 1024) as u32))?;
    if let Ok(old) = registry(&format!("Software\\{GUID}")) {
        let _ = old.set_value("InstallLocation", &show_path(dir));
    }
    if let Some(lang) = lang {
        let id: u32 = match lang {
            "en" => 1033,
            "uk" => 1058,
            _ => 1049,
        };
        registry(LANGUAGE)?.set_value("Language", &id)?;
    }
    system::refresh_icons();
    Ok(())
}

fn take_away(dir: &Path, wipe: bool) -> Res<()> {
    for path in [RUN, APPROVED] {
        if let Ok(key) = registry(path) {
            let _ = key.delete_value("com.osy.launcher");
            let _ = key.delete_value("electron.app.OsyLauncher");
        }
    }
    wait_free(dir, false)?;
    drop_files(dir, true)?;
    let _ = fs::remove_file(menu_link());
    let _ = fs::remove_file(desktop_link());
    for path in [format!("{UNINSTALL}\\{GUID}"), format!("Software\\{GUID}"), format!("Software\\Classes\\AppUserModelId\\{}", toast::ID)] {
        system::forget_key(&path);
    }
    remove(&std::env::temp_dir().join("OsyLauncher-update"));
    if wipe {
        let root = ROOT.clone();
        erase(&root).map_err(|_| Fail::new(say_in(first_language(), "Часть файлов занята. Закройте Minecraft и повторите.", "Частину файлів зайнято. Закрийте Minecraft і повторіть.", "Some files are in use. Close Minecraft and try again.")))?;
        remove(&USER);
        system::forget_key(LANGUAGE);
    }
    system::refresh_icons();
    Ok(())
}

fn step_aside(dir: &Path, args: &[String]) -> Res<()> {
    let folder = std::env::temp_dir().join("OsyLauncher-remove");
    fs::create_dir_all(&folder)?;
    let copy = folder.join(format!("remove-{}.exe", random_hex(4)));
    fs::copy(std::env::current_exe()?, &copy)?;
    let mut command = Command::new(&copy);
    command.arg(format!("{FROM}{}", dir.display())).current_dir(&folder);
    if args.iter().any(|a| a == WINDOWLESS) {
        command.arg(WINDOWLESS);
    }
    command.spawn()?;
    Ok(())
}

fn view_folder() -> PathBuf {
    std::env::temp_dir().join(format!("OsyLauncher-view-{}", std::process::id()))
}

fn vanish() {
    let mut gone = Vec::new();
    if view_folder().exists() {
        gone.push(view_folder());
    }
    if let Some(folder) = std::env::current_exe().ok().and_then(|e| e.parent().map(Path::to_path_buf)).filter(|f| file_name(f) == "OsyLauncher-remove") {
        gone.push(folder);
    }
    if gone.is_empty() {
        return;
    }
    let words: Vec<String> = gone.iter().map(|f| format!("if exist \"{0}\" rd /s /q \"{0}\"", f.display())).collect();
    let _ = quiet(&system32("cmd.exe")).raw_arg(format!("/d /c for /l %i in (1,1,15) do (ping -n 3 127.0.0.1 >nul & {})", words.join(" & "))).current_dir(std::env::temp_dir()).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
}

fn play(dir: &Path) {
    let _ = Command::new(dir.join(EXE)).current_dir(dir).spawn();
}

fn into_own_folder(dir: PathBuf) -> PathBuf {
    if file_name(&dir).eq_ignore_ascii_case("OsyLauncher") {
        dir
    } else {
        dir.join("OsyLauncher")
    }
}

pub async fn route(what: &str, arg: &Value) -> Res<Value> {
    let Some(mode) = MODE.get().cloned() else { return fail("Запрещённый IPC-канал") };
    match what {
        "info" => {
            let dir = match &mode {
                Mode::Remove(dir) => dir.clone(),
                Mode::Install => have_dir().unwrap_or_else(usual_dir),
            };
            Ok(json!({ "remove": mode != Mode::Install, "lang": first_language(), "version": VERSION, "update": dir.join(EXE).exists(), "dir": show_path(&dir) }))
        }
        "pick" => {
            let Some(dir) = ask_folder(&arg.s("title"), &arg.s("dir")).await else { return Ok(Value::Null) };
            let dir = into_own_folder(dir);
            Ok(json!({ "dir": show_path(&dir), "update": dir.join(EXE).exists() }))
        }
        "install" if mode == Mode::Install => {
            let (dir, desktop, lang) = (PathBuf::from(arg.s("dir")), arg.b("desktop"), arg.s("lang"));
            if !dir.is_absolute() {
                return fail("Папка для лаунчера не выбрана");
            }
            let place = dir.clone();
            blocking(move || put(&place, desktop, Some(&lang), false)).await?;
            *CHOSEN.lock() = Some(dir);
            Ok(json!(true))
        }
        "remove" => {
            let Mode::Remove(dir) = mode else { return fail("Запрещённый IPC-канал") };
            let wipe = arg.b("wipe");
            blocking(move || take_away(&dir, wipe)).await?;
            Ok(json!(true))
        }
        "terms" => {
            let (name, data): (&str, &[u8]) = match text_of(arg).as_str() {
                "uk" => ("license_uk.txt", include_bytes!("../../build/terms/license_uk.txt")),
                "en" => ("license_en.txt", include_bytes!("../../build/terms/license_en.txt")),
                _ => ("license_ru.txt", include_bytes!("../../build/terms/license_ru.txt")),
            };
            let file = std::env::temp_dir().join(format!("OsyLauncher-{name}"));
            fs::write(&file, data)?;
            open_path(&file)?;
            Ok(json!(true))
        }
        "news" => open_url("https://t.me/osylauncher").map(|_| json!(true)),
        "close" => {
            if arg.b("run") {
                if let Some(dir) = CHOSEN.lock().clone() {
                    play(&dir);
                }
            }
            app().exit(0);
            Ok(json!(true))
        }
        _ => fail("Запрещённый IPC-канал"),
    }
}

static CHOSEN: parking_lot::Mutex<Option<PathBuf>> = parking_lot::Mutex::new(None);

fn windowless(mode: &Mode, args: &[String]) -> Res<()> {
    match mode {
        Mode::Install => {
            let dir = have_dir().unwrap_or_else(usual_dir);
            let fresh = !dir.join(EXE).exists();
            put(&dir, fresh, None, args.iter().any(|a| a == "--updated"))?;
            if args.iter().any(|a| a == "--force-run") {
                play(&dir);
            }
            Ok(())
        }
        Mode::Remove(dir) => take_away(dir, false),
    }
}

fn show(mode: Mode) {
    let _ = MODE.set(mode);
    let done = tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![crate::calls::call])
        .setup(move |app| {
            let _ = APP.set(app.handle().clone());
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("setup.html".into()))
                .title("OsyLauncher")
                .inner_size(720.0, 480.0)
                .resizable(false)
                .maximizable(false)
                .center()
                .theme(Some(tauri::Theme::Dark))
                .background_color(tauri::window::Color(43, 45, 49, 255))
                .data_directory(view_folder())
                .browser_accelerator_keys(false)
                .general_autofill_enabled(false)
                .zoom_hotkeys_enabled(false)
                .build()?;
            Ok(())
        })
        .build(crate::context());
    if let Ok(app) = done {
        app.run_return(|_, _| {});
    }
}

pub fn run(args: &[String]) -> bool {
    let Ok(exe) = std::env::current_exe() else { return false };
    let Some(mode) = mode_of(&exe, args) else { return false };
    if let Mode::Remove(dir) = &mode {
        if exe.parent() == Some(dir) {
            let _ = step_aside(dir, args);
            return true;
        }
    }
    if args.iter().any(|a| a.eq_ignore_ascii_case(WINDOWLESS)) {
        if let Err(error) = windowless(&mode, args) {
            crash_note(&format!("установка: {}", error.text));
        }
    } else if crate::runtime::ready() {
        show(mode);
    }
    vanish();
    true
}

pub fn is_installed() -> bool {
    std::env::current_exe().map(|exe| file_name(&exe).eq_ignore_ascii_case(EXE) && exe.with_file_name("icon-winter.ico").exists() && exe.with_file_name("PRIVACY.md").exists()).unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_its_role() {
        let list = |x: &[&str]| x.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(mode_of(Path::new("C:\\a\\OsyLauncher-Setup-4.0.0 (1).exe"), &[]), Some(Mode::Install));
        assert_eq!(mode_of(Path::new("C:\\a\\OsyLauncher.exe"), &[]), None);
        assert_eq!(mode_of(Path::new("C:\\a\\OsyLauncher.exe"), &list(&[REMOVE])), Some(Mode::Remove("C:\\a".into())));
        assert_eq!(mode_of(Path::new("C:\\t\\remove-1.exe"), &list(&["--osy-from=C:\\a b"])), Some(Mode::Remove("C:\\a b".into())));
        assert_eq!(into_own_folder("D:\\Games".into()), PathBuf::from("D:\\Games\\OsyLauncher"));
        assert_eq!(into_own_folder("D:\\OsyLauncher".into()), PathBuf::from("D:\\OsyLauncher"));
        assert_eq!(quoted("\"C:\\a b\\Uninstall.exe\" /currentuser"), "C:\\a b\\Uninstall.exe");
    }
}
