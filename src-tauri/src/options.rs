use crate::base::*;
use crate::discord;
use crate::gpu;
use crate::java::MANIFEST_URL;
use crate::net::get_json;
use crate::profiles::{ext_of, file_url, pictures, state, PICTURES};
use crate::rx;
use crate::system::{open_path, registry, show_in_folder};
use crate::update::installed;
use crate::vault;
use crate::window::{ask_open, ask_save, refresh_tray};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::PathBuf;

fn session_file(key: &str) -> Res<PathBuf> {
    if !rx!(r"^osy-social-[a-f0-9]{24}$").is_match(key) {
        return fail("Недопустимый ключ сессии");
    }
    Ok(ROOT.join("social-sessions").join(format!("{}.bin", hex(&Sha256::digest(key.as_bytes())))))
}

pub fn session_get(key: &str) -> Res<Value> {
    let file = session_file(key)?;
    let Ok(data) = fs::read(&file) else { return Ok(Value::Null) };
    match vault::unlock(&data).ok().and_then(|b| String::from_utf8(b).ok()) {
        Some(text) => {
            if data.starts_with(b"v10") {
                let _ = vault::lock(text.as_bytes()).and_then(|shut| put_file(&file, &shut));
            }
            Ok(json!(text))
        }
        None => {
            fs::rename(&file, with_tail(&file, &format!(".broken-{}", now())))?;
            Ok(Value::Null)
        }
    }
}

pub fn session_set(arg: &Value) -> Res<Value> {
    let Some(value) = arg["value"].as_str().filter(|v| v.len() <= 100_000) else { return fail("Недопустимый размер сессии") };
    let file = session_file(&arg.s("key"))?;
    put_file(&file, &vault::lock(value.as_bytes())?)?;
    Ok(json!(true))
}

fn friends_title() -> &'static str {
    say("Друзья OsyLauncher", "Друзі OsyLauncher", "OsyLauncher friends")
}

pub async fn friends_save(text: &str) -> Res<Value> {
    if text.len() > 40_000_000 || !text.contains("\"osy-friends\"") {
        return fail("Недопустимый размер сессии");
    }
    match ask_save(friends_title(), "friends.osyfriends", friends_title(), &["osyfriends"]).await {
        Some(file) => {
            fs::write(&file, text)?;
            Ok(json!(file_name(&file)))
        }
        None => Ok(json!("")),
    }
}

pub async fn friends_open() -> Res<Value> {
    let Some(file) = ask_open(friends_title(), friends_title(), &["osyfriends"]).await else { return Ok(json!("")) };
    if fs::metadata(&file)?.len() > 40_000_000 {
        return fail("Это не файл с друзьями OsyLauncher.");
    }
    Ok(json!(read_text(&file).unwrap_or_default()))
}

pub async fn versions() -> Res<Value> {
    let file = ROOT.join("cache").join("versions.json");
    match get_json(MANIFEST_URL).await {
        Ok(all) => {
            let list = Value::Array(all.list("versions").iter().map(|v| json!({ "id": v["id"], "type": v["type"], "releaseTime": v["releaseTime"] })).collect());
            let _ = put_file(&file, list.to_string().as_bytes());
            Ok(list)
        }
        Err(error) => read_json(&file).filter(|l| l.as_array().map(|x| !x.is_empty()).unwrap_or(false)).ok_or(error),
    }
}

pub fn log_open(id: &str) -> Res<Value> {
    let own = LIVE.runs.lock().get(id).map(|r| r.0.clone()).filter(|f| f.exists());
    let file = own.unwrap_or_else(|| LOGFILE.clone());
    if !file.exists() {
        fs::create_dir_all(file.parent().unwrap())?;
        fs::write(&file, "Игру ещё не запускали: записей пока нет.\n")?;
    }
    if open_path(&file).is_err() && std::process::Command::new("notepad.exe").arg(&file).spawn().is_err() {
        show_in_folder(&file);
    }
    Ok(json!(true))
}

pub fn log_folder() -> Res<Value> {
    let folder = LOGFILE.parent().unwrap();
    fs::create_dir_all(folder)?;
    open_path(folder)?;
    Ok(json!(true))
}

const RUN: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const APPROVED: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";
const NAME: &str = "com.osy.launcher";

fn autostart(on: bool) {
    if !installed() {
        return;
    }
    let (Ok(run), Ok(exe)) = (registry(RUN), std::env::current_exe()) else { return };
    let _ = run.delete_value("electron.app.OsyLauncher");
    if on {
        let _ = run.set_value(NAME, &format!("\"{}\" {QUIET}", exe.display()));
        if let Ok(approved) = registry(APPROVED) {
            let _ = approved.delete_value(NAME);
        }
    } else {
        let _ = run.delete_value(NAME);
    }
}

pub fn set(patch: &Value) -> Res<Value> {
    if !patch.is_object() {
        return fail("Некорректные параметры");
    }
    let bad = |key: &str, low: i64, high: i64| patch.has(key) && (patch.n(key).fract() != 0.0 || !(low..=high).contains(&patch.i(key)));
    if bad("ram", 1, 64) {
        return fail("Память должна быть от 1 до 64 ГБ");
    }
    if bad("width", 640, 7680) {
        return fail("Ширина окна должна быть от 640 до 7680");
    }
    if bad("height", 360, 4320) {
        return fail("Высота окна должна быть от 360 до 4320");
    }
    if patch.s("socialUsername").trim().chars().count() > 24 {
        return fail("Имя в друзьях должно быть не длиннее 24 символов");
    }
    let java = patch.s("javaPath").trim().to_string();
    if !java.is_empty() && !valid_java(&java) {
        return fail("Выберите существующий файл java.exe или javaw.exe");
    }
    edit(|c| {
        let s = &mut c.s;
        for (key, slot) in [("ram", &mut s.ram), ("width", &mut s.width), ("height", &mut s.height)] {
            if patch.has(key) {
                *slot = patch.i(key);
            }
        }
        for (key, slot) in [
            ("fullscreen", &mut s.fullscreen),
            ("tray", &mut s.tray),
            ("hideOnLaunch", &mut s.hide_on_launch),
            ("autostart", &mut s.autostart),
            ("saveMemory", &mut s.save_memory),
            ("worldCopies", &mut s.world_copies),
            ("strongGpu", &mut s.strong_gpu),
            ("autoRam", &mut s.auto_ram),
            ("oneControls", &mut s.one_controls),
            ("discord", &mut s.discord),
        ] {
            if patch.has(key) {
                *slot = patch.b(key);
            }
        }
        for (key, slot, most) in [("javaPath", &mut s.java_path, 500), ("jvmArgs", &mut s.jvm_args, 500), ("socialUsername", &mut s.social_username, 24)] {
            if patch.get(key).is_some() {
                *slot = cut(patch.s(key).trim(), most);
            }
        }
    });
    save();
    if patch.has("autostart") {
        autostart(patch.b("autostart"));
    }
    if patch["strongGpu"] == false {
        gpu::release();
    }
    if patch.has("discord") {
        discord::tell();
    }
    Ok(state())
}

pub async fn wallpaper() -> Res<Value> {
    let Some(file) = ask_open("", pictures(), &PICTURES).await else { return Ok(Value::Null) };
    let ext = ext_of(&file);
    if !PICTURES.contains(&ext.as_str()) {
        return fail("Формат обоев не поддерживается");
    }
    for old in names(&ROOT).into_iter().filter(|n| n.starts_with("theme-wallpaper.") && !n.ends_with(&ext)) {
        remove(&ROOT.join(old));
    }
    let target = ROOT.join(format!("theme-wallpaper.{ext}"));
    fs::copy(&file, &target)?;
    Ok(json!({ "url": format!("{}?{}", file_url(&target), now()), "name": file_name(&file) }))
}

const LANGUAGE: &str = "Software\\OsyLauncher";

pub fn set_locale(value: &str) -> Value {
    let locale = if matches!(value, "en" | "uk") { value } else { "ru" };
    edit(|c| c.locale = locale.into());
    save();
    if installed() {
        if let Ok(key) = registry(LANGUAGE) {
            let id: u32 = match locale {
                "en" => 1033,
                "uk" => 1058,
                _ => 1049,
            };
            let _ = key.set_value("Language", &id);
        }
    }
    refresh_tray();
    json!(locale)
}

pub fn installer_language() -> &'static str {
    if !installed() {
        return "";
    }
    match registry(LANGUAGE).and_then(|k| k.get_value::<u32, _>("Language")) {
        Ok(1049) => "ru",
        Ok(1058) => "uk",
        Ok(1033) => "en",
        _ => "",
    }
}
