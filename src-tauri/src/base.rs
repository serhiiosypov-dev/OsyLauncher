use chrono::{Local, SecondsFormat, TimeZone, Utc};
use parking_lot::{Mutex, ReentrantMutex};
use regex::Regex;
use serde_json::{json, Map, Value};
use sha1::{Digest, Sha1};
use std::cell::RefCell;
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};
use std::sync::{Arc, LazyLock, OnceLock};
use std::time::Duration;
use tauri::AppHandle;

pub type Res<T> = Result<T, Fail>;

#[derive(Debug, Clone, Default)]
pub struct Fail {
    pub text: String,
    pub status: u16,
    pub why: String,
    pub host: String,
    pub code: String,
    pub cancelled: bool,
    pub offline: bool,
    pub absent: bool,
}

impl Fail {
    pub fn new(text: impl Into<String>) -> Fail {
        Fail { text: text.into(), ..Default::default() }
    }
    pub fn cancelled(text: &str) -> Fail {
        Fail { text: text.into(), cancelled: true, ..Default::default() }
    }
    pub fn held(&self) -> bool {
        matches!(self.code.as_str(), "EBUSY" | "EPERM" | "EACCES")
    }
}

impl std::fmt::Display for Fail {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.text)
    }
}

impl From<&str> for Fail {
    fn from(text: &str) -> Fail {
        Fail::new(text)
    }
}

impl From<String> for Fail {
    fn from(text: String) -> Fail {
        Fail::new(text)
    }
}

pub fn io_code(error: &std::io::Error) -> &'static str {
    match error.raw_os_error() {
        Some(2) | Some(3) => "ENOENT",
        Some(5) | Some(19) => "EPERM",
        Some(32) | Some(33) | Some(1224) => "EBUSY",
        Some(17) => "EXDEV",
        Some(145) => "ENOTEMPTY",
        Some(112) | Some(39) => "ENOSPC",
        Some(80) | Some(183) => "EEXIST",
        _ => match error.kind() {
            std::io::ErrorKind::NotFound => "ENOENT",
            std::io::ErrorKind::PermissionDenied => "EACCES",
            std::io::ErrorKind::AlreadyExists => "EEXIST",
            std::io::ErrorKind::TimedOut => "ETIMEDOUT",
            _ => "EIO",
        },
    }
}

impl From<std::io::Error> for Fail {
    fn from(error: std::io::Error) -> Fail {
        Fail { code: io_code(&error).into(), text: error.to_string(), ..Default::default() }
    }
}

impl From<serde_json::Error> for Fail {
    fn from(error: serde_json::Error) -> Fail {
        Fail::new(error.to_string())
    }
}

impl From<image::ImageError> for Fail {
    fn from(error: image::ImageError) -> Fail {
        Fail::new(error.to_string())
    }
}

impl From<tauri::Error> for Fail {
    fn from(error: tauri::Error) -> Fail {
        Fail::new(error.to_string())
    }
}

impl From<windows::core::Error> for Fail {
    fn from(error: windows::core::Error) -> Fail {
        Fail::new(error.message())
    }
}

pub fn fail<T>(text: impl Into<String>) -> Res<T> {
    Err(Fail::new(text))
}

pub trait Look {
    fn s(&self, key: &str) -> String;
    fn n(&self, key: &str) -> f64;
    fn i(&self, key: &str) -> i64;
    fn b(&self, key: &str) -> bool;
    fn has(&self, key: &str) -> bool;
    fn list(&self, key: &str) -> Vec<Value>;
    fn strings(&self, key: &str) -> Vec<String>;
}

impl Look for Value {
    fn s(&self, key: &str) -> String {
        text_of(&self[key])
    }
    fn n(&self, key: &str) -> f64 {
        match &self[key] {
            Value::Number(n) => n.as_f64().unwrap_or(0.0),
            Value::String(s) => s.trim().parse().unwrap_or(0.0),
            _ => 0.0,
        }
    }
    fn i(&self, key: &str) -> i64 {
        self.n(key) as i64
    }
    fn b(&self, key: &str) -> bool {
        self[key] == Value::Bool(true)
    }
    fn has(&self, key: &str) -> bool {
        !self[key].is_null()
    }
    fn list(&self, key: &str) -> Vec<Value> {
        self[key].as_array().cloned().unwrap_or_default()
    }
    fn strings(&self, key: &str) -> Vec<String> {
        self[key].as_array().map(|all| all.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default()
    }
}

pub fn text_of(value: &Value) -> String {
    match value {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => String::new(),
    }
}

pub fn re(pattern: &str) -> Regex {
    Regex::new(pattern).unwrap()
}

#[macro_export]
macro_rules! rx {
    ($pattern:expr) => {{
        static RE: std::sync::LazyLock<regex::Regex> = std::sync::LazyLock::new(|| regex::Regex::new($pattern).unwrap());
        &*RE
    }};
}

pub fn now() -> i64 {
    Utc::now().timestamp_millis()
}

pub fn iso(at: i64) -> String {
    Utc.timestamp_millis_opt(at).single().unwrap_or_else(Utc::now).to_rfc3339_opts(SecondsFormat::Millis, true)
}

pub fn iso_now() -> String {
    iso(now())
}

pub fn parse_time(text: &str) -> Option<i64> {
    if let Ok(at) = chrono::DateTime::parse_from_rfc3339(text) {
        return Some(at.timestamp_millis());
    }
    if let Ok(at) = chrono::DateTime::parse_from_rfc2822(text) {
        return Some(at.timestamp_millis());
    }
    chrono::NaiveDate::parse_from_str(text, "%Y-%m-%d").ok().and_then(|d| d.and_hms_opt(0, 0, 0)).map(|d| d.and_utc().timestamp_millis())
}

pub fn local(at: i64) -> chrono::DateTime<Local> {
    Local.timestamp_millis_opt(at).single().unwrap_or_else(Local::now)
}

pub fn base36(mut n: u64) -> String {
    let mut out = Vec::new();
    loop {
        out.push(b"0123456789abcdefghijklmnopqrstuvwxyz"[(n % 36) as usize]);
        n /= 36;
        if n == 0 {
            break;
        }
    }
    out.reverse();
    String::from_utf8(out).unwrap()
}

pub fn stamp36() -> String {
    base36(now() as u64)
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn unhex(text: &str) -> Vec<u8> {
    (0..text.len() / 2).filter_map(|i| u8::from_str_radix(text.get(i * 2..i * 2 + 2)?, 16).ok()).collect()
}

pub fn random(count: usize) -> Vec<u8> {
    let mut out = vec![0u8; count];
    let _ = getrandom::fill(&mut out);
    out
}

pub fn random_hex(count: usize) -> String {
    hex(&random(count))
}

pub fn sha1_hex(data: &[u8]) -> String {
    hex(&Sha1::digest(data))
}

pub fn cut(text: &str, max: usize) -> String {
    text.chars().take(max).collect()
}

pub fn mtime(path: &Path) -> i64 {
    fs::metadata(path).ok().map(|m| mtime_of(&m)).unwrap_or(0)
}

pub fn mtime_of(meta: &fs::Metadata) -> i64 {
    meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0)
}

pub fn names(folder: &Path) -> Vec<String> {
    fs::read_dir(folder).map(|all| all.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default()
}

pub fn folders(folder: &Path) -> Vec<String> {
    fs::read_dir(folder)
        .map(|all| all.flatten().filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false)).map(|e| e.file_name().to_string_lossy().into_owned()).collect())
        .unwrap_or_default()
}

pub fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}

pub fn read_text(path: &Path) -> Option<String> {
    fs::read(path).ok().map(|b| String::from_utf8_lossy(&b).into_owned())
}

pub fn write_json(path: &Path, value: &Value) -> Res<()> {
    fs::write(path, serde_json::to_string_pretty(value)?)?;
    Ok(())
}

pub fn put_file(path: &Path, data: &[u8]) -> Res<()> {
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }
    let temp = with_tail(path, ".tmp");
    fs::write(&temp, data)?;
    fs::rename(&temp, path)?;
    Ok(())
}

pub fn with_tail(path: &Path, tail: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(tail);
    PathBuf::from(name)
}

pub fn remove(path: &Path) {
    let _ = erase(path);
}

pub fn erase(path: &Path) -> std::io::Result<()> {
    for left in (0..6).rev() {
        let done = match fs::symlink_metadata(path) {
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(error) => Err(error),
            Ok(meta) if meta.is_dir() && !meta.file_type().is_symlink() => fs::remove_dir_all(path),
            Ok(meta) if meta.is_dir() || meta.file_type().is_symlink() && path.is_dir() => fs::remove_dir(path),
            Ok(meta) => {
                if meta.permissions().readonly() {
                    let mut open = meta.permissions();
                    #[allow(clippy::permissions_set_readonly_false)]
                    open.set_readonly(false);
                    let _ = fs::set_permissions(path, open);
                }
                fs::remove_file(path)
            }
        };
        match done {
            Ok(()) => return Ok(()),
            Err(error) if left == 0 => return Err(error),
            Err(_) => std::thread::sleep(Duration::from_millis(100)),
        }
    }
    Ok(())
}

pub async fn erase_later(path: PathBuf) -> Res<()> {
    blocking(move || erase(&path).map_err(Fail::from)).await
}

pub async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Res<T> + Send + 'static) -> Res<T> {
    match tokio::task::spawn_blocking(work).await {
        Ok(result) => result,
        Err(error) => fail(error.to_string()),
    }
}

pub async fn sleep(ms: u64) {
    tokio::time::sleep(Duration::from_millis(ms)).await
}

pub fn base_name(path: &str) -> String {
    path.rsplit(['/', '\\']).next().unwrap_or("").to_string()
}

pub fn file_name(path: &Path) -> String {
    path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
}

pub fn show_path(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

pub fn inside(path: &Path, root: &Path) -> bool {
    let clean = |p: &Path| {
        let mut out = PathBuf::new();
        for part in p.components() {
            match part {
                std::path::Component::ParentDir => {
                    out.pop();
                }
                std::path::Component::CurDir => {}
                other => out.push(other),
            }
        }
        PathBuf::from(out.to_string_lossy().to_lowercase())
    };
    let (path, root) = (clean(path), clean(root));
    path != root && path.starts_with(&root)
}

pub static APP: OnceLock<AppHandle> = OnceLock::new();

pub fn app() -> AppHandle {
    APP.get().cloned().expect("app")
}

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
pub const QUIT: &str = "--osy-quit";
pub const QUIET: &str = "--osy-hidden";

pub static APPDATA: LazyLock<PathBuf> = LazyLock::new(|| PathBuf::from(std::env::var("APPDATA").unwrap_or_else(|_| "C:\\Users\\Public".into())));
pub static USER: LazyLock<PathBuf> = LazyLock::new(|| APPDATA.join("osylauncher"));
static BASE: LazyLock<PathBuf> = LazyLock::new(|| {
    if APPDATA.to_string_lossy().is_ascii() {
        APPDATA.clone()
    } else {
        PathBuf::from(std::env::var("ProgramData").unwrap_or_else(|_| "C:\\Users\\Public".into()))
    }
});
pub static ROOT: LazyLock<PathBuf> = LazyLock::new(|| {
    let root = data_folder(BASE.join(".osylauncher"), *BASE != *APPDATA);
    let _ = fs::create_dir_all(&root);
    root
});
pub static LOGFILE: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("logs").join("latest.log"));
pub static VDIR: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("versions"));
pub static LIBS: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("libraries"));
static CFG_FILE: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("config.json"));
static CFG_COPY: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("config.backup.json"));

pub fn trial_note(name: &str, text: &str) -> bool {
    use std::io::Write;
    let Some(file) = trial(name) else { return false };
    if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(file) {
        let _ = writeln!(file, "{}", text.replace('\n', " "));
    }
    true
}

pub fn swapped(name: &str) -> Option<Value> {
    #[cfg(debug_assertions)]
    return crate::stand::SWAPS.lock().get(name).cloned();
    #[cfg(not(debug_assertions))]
    {
        let _ = name;
        None
    }
}

pub fn trial(name: &str) -> Option<String> {
    if cfg!(debug_assertions) {
        std::env::var(name).ok()
    } else {
        None
    }
}

pub fn user_name() -> String {
    std::env::var("USERNAME").unwrap_or_default()
}

fn data_folder(shared: PathBuf, common: bool) -> PathBuf {
    if !common {
        return shared;
    }
    let own = with_tail(&shared, &format!("-{}", &sha1_hex(user_name().to_lowercase().as_bytes())[..8]));
    if !own.join("config.json").exists() {
        if !foreign(&shared.join("config.json")) {
            return shared;
        }
        *LIVE.notice.lock() = "На этом компьютере лаунчером пользуется ещё один человек. Теперь у вас своя папка: сборки, вход и настройки отдельные.".into();
    }
    let _ = fs::create_dir_all(&*USER);
    let _ = fs::write(USER.join("data.ini"), format!("[data]\r\nfolder={}\r\n", own.display()));
    own
}

fn foreign(file: &Path) -> bool {
    let refused = |work: &dyn Fn() -> std::io::Result<()>| work().err().map(|e| matches!(io_code(&e), "EPERM" | "EACCES")).unwrap_or(false);
    let mut left = 15;
    loop {
        if !refused(&|| fs::OpenOptions::new().read(true).write(true).open(file).map(|_| ())) {
            return false;
        }
        if !refused(&|| fs::rename(file, file)) {
            return false;
        }
        if let Ok(meta) = fs::metadata(file) {
            let mut open = meta.permissions();
            #[allow(clippy::permissions_set_readonly_false)]
            open.set_readonly(false);
            let _ = fs::set_permissions(file, open);
        }
        if left == 0 {
            return true;
        }
        left -= 1;
        std::thread::sleep(Duration::from_millis(100));
    }
}

pub struct Run {
    pub id: String,
    pub pid: AtomicI64,
    pub from: AtomicI64,
    pub log: PathBuf,
    pub stopped: AtomicBool,
    pub closing: AtomicBool,
    pub closed: AtomicBool,
    pub clock: Mutex<Beat>,
}

#[derive(Default, Clone)]
pub struct Beat {
    pub parts: Vec<(i64, i64)>,
    pub open: i64,
    pub seen: i64,
}

#[derive(Default)]
pub struct Live {
    pub notice: Mutex<String>,
    pub launching: AtomicBool,
    pub files_busy: AtomicBool,
    pub pack_busy: AtomicBool,
    pub paused: AtomicBool,
    pub quitting: AtomicBool,
    pub session_at: AtomicI64,
    pub games: Mutex<Vec<(String, Arc<Run>)>>,
    pub runs: Mutex<HashMap<String, (PathBuf, i64)>>,
    pub lan_id: Mutex<String>,
    pub log_file: Mutex<Option<PathBuf>>,
    pub last_launch: Mutex<String>,
    pub presence: Mutex<Value>,
}

impl Live {
    pub fn playing(&self, id: &str) -> bool {
        self.games.lock().iter().any(|(x, _)| x == id)
    }
    pub fn any_game(&self) -> bool {
        !self.games.lock().is_empty()
    }
    pub fn game_ids(&self) -> Vec<String> {
        self.games.lock().iter().map(|(x, _)| x.clone()).collect()
    }
}

pub static LIVE: LazyLock<Live> = LazyLock::new(|| Live { presence: Mutex::new(json!({ "playing": false })), ..Default::default() });

pub const LOADERS: [&str; 5] = ["vanilla", "fabric", "quilt", "forge", "neoforge"];

#[derive(Clone, Debug, Default)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub mc: String,
    pub kind: String,
    pub loader: String,
    pub loader_version: String,
    pub loader_id: String,
    pub loader_at: i64,
    pub launches: i64,
    pub last_played: String,
    pub play_seconds: i64,
    pub biome: String,
    pub world_off: bool,
    pub cover: String,
    pub settings: Map<String, Value>,
    pub friend: String,
    pub friend_id: String,
    pub friend_build: String,
    pub synced_at: i64,
    pub shared: bool,
    pub pack: String,
    pub extra: Map<String, Value>,
}

const PROFILE_KEYS: [&str; 21] = [
    "id", "name", "mc", "type", "loader", "loaderVersion", "loaderId", "loaderAt", "launches", "lastPlayed", "playSeconds", "biome", "worldOff", "cover", "settings", "friend", "friendId",
    "friendBuild", "syncedAt", "shared", "pack",
];

impl Profile {
    pub fn read(v: &Value) -> Option<Profile> {
        let id = v.s("id");
        if !is_id(&id) || !v["name"].is_string() || !v["mc"].is_string() || !LOADERS.contains(&v["loader"].as_str()?) {
            return None;
        }
        let kind = v.s("type");
        Some(Profile {
            id,
            name: v.s("name"),
            mc: v.s("mc"),
            kind: if kind.is_empty() { "release".into() } else { kind },
            loader: v.s("loader"),
            loader_version: v.s("loaderVersion"),
            loader_id: v.s("loaderId"),
            loader_at: v.i("loaderAt"),
            launches: v.i("launches"),
            last_played: v.s("lastPlayed"),
            play_seconds: v.i("playSeconds"),
            biome: v.s("biome"),
            world_off: v.b("worldOff"),
            cover: v.s("cover"),
            settings: v["settings"].as_object().cloned().unwrap_or_default(),
            friend: v.s("friend"),
            friend_id: v.s("friendId"),
            friend_build: v.s("friendBuild"),
            synced_at: v.i("syncedAt"),
            shared: v.b("shared"),
            pack: v.s("pack"),
            extra: v.as_object()?.iter().filter(|(k, _)| !PROFILE_KEYS.contains(&k.as_str())).map(|(k, x)| (k.clone(), x.clone())).collect(),
        })
    }
    pub fn write(&self) -> Value {
        let mut out = Map::new();
        let mut text = |key: &str, value: &str| {
            if !value.is_empty() {
                out.insert(key.into(), json!(value));
            }
        };
        text("id", &self.id);
        text("name", &self.name);
        text("mc", &self.mc);
        text("type", &self.kind);
        text("loader", &self.loader);
        text("loaderVersion", &self.loader_version);
        text("loaderId", &self.loader_id);
        text("lastPlayed", &self.last_played);
        text("biome", &self.biome);
        text("cover", &self.cover);
        text("friend", &self.friend);
        text("friendId", &self.friend_id);
        text("friendBuild", &self.friend_build);
        text("pack", &self.pack);
        for (key, value) in [("loaderAt", self.loader_at), ("launches", self.launches), ("playSeconds", self.play_seconds), ("syncedAt", self.synced_at)] {
            if value != 0 {
                out.insert(key.into(), json!(value));
            }
        }
        for (key, value) in [("worldOff", self.world_off), ("shared", self.shared)] {
            if value {
                out.insert(key.into(), json!(true));
            }
        }
        if !self.settings.is_empty() {
            out.insert("settings".into(), Value::Object(self.settings.clone()));
        }
        for (key, value) in &self.extra {
            out.insert(key.clone(), value.clone());
        }
        Value::Object(out)
    }
    pub fn dir(&self) -> PathBuf {
        ROOT.join("instances").join(&self.id)
    }
    pub fn vanilla(&self) -> bool {
        self.loader == "vanilla"
    }
    pub fn forget_loader(&mut self) {
        self.loader_id.clear();
        self.loader_version.clear();
        self.loader_at = 0;
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Account {
    pub kind: String,
    pub name: String,
    pub uuid: String,
    pub refresh: String,
}

impl Account {
    pub fn read(v: &Value) -> Option<Account> {
        let kind = v.s("type");
        if !matches!(kind.as_str(), "ms" | "offline") || !v["name"].is_string() || v.s("name").is_empty() {
            return None;
        }
        Some(Account { kind, name: v.s("name"), uuid: v.s("uuid"), refresh: v.s("refreshEncrypted") })
    }
    pub fn write(&self) -> Value {
        let mut out = json!({ "type": self.kind, "name": self.name });
        if !self.uuid.is_empty() {
            out["uuid"] = json!(self.uuid);
        }
        if !self.refresh.is_empty() {
            out["refreshEncrypted"] = json!(self.refresh);
        }
        out
    }
    pub fn key(&self) -> String {
        if self.ms() {
            format!("ms:{}", self.uuid)
        } else {
            format!("offline:{}", self.name.to_lowercase())
        }
    }
    pub fn ms(&self) -> bool {
        self.kind == "ms"
    }
}

const USUAL_RAM: i64 = 4;

#[derive(Clone, Debug)]
pub struct Settings {
    pub ram: i64,
    pub auto_ram: bool,
    pub java_path: String,
    pub jvm_args: String,
    pub width: i64,
    pub height: i64,
    pub fullscreen: bool,
    pub tray: bool,
    pub hide_on_launch: bool,
    pub autostart: bool,
    pub save_memory: bool,
    pub world_copies: bool,
    pub strong_gpu: bool,
    pub one_controls: bool,
    pub discord: bool,
    pub social_username: String,
}

impl Settings {
    fn read(v: &Value) -> Settings {
        let whole = |key: &str, low: i64, high: i64, usual: i64| {
            let n = v.n(key);
            if n.fract() == 0.0 && n >= low as f64 && n <= high as f64 {
                n as i64
            } else {
                usual
            }
        };
        let flag = |key: &str, usual: bool| v[key].as_bool().unwrap_or(usual);
        let java = v.s("javaPath");
        let ram = whole("ram", 1, 64, USUAL_RAM);
        Settings {
            ram,
            auto_ram: flag("autoRam", ram == USUAL_RAM),
            java_path: if valid_java(&java) { java } else { String::new() },
            jvm_args: v.s("jvmArgs"),
            width: whole("width", 640, 7680, 854),
            height: whole("height", 360, 4320, 480),
            fullscreen: flag("fullscreen", false),
            tray: flag("tray", true),
            hide_on_launch: flag("hideOnLaunch", true),
            autostart: flag("autostart", false),
            save_memory: flag("saveMemory", false),
            world_copies: flag("worldCopies", true),
            strong_gpu: flag("strongGpu", true),
            one_controls: flag("oneControls", !v.is_object()),
            discord: flag("discord", true),
            social_username: cut(v.s("socialUsername").trim(), 24),
        }
    }
    pub fn write(&self) -> Value {
        json!({
            "ram": self.ram, "autoRam": self.auto_ram, "javaPath": self.java_path, "jvmArgs": self.jvm_args, "width": self.width, "height": self.height,
            "fullscreen": self.fullscreen, "tray": self.tray, "hideOnLaunch": self.hide_on_launch, "autostart": self.autostart,
            "saveMemory": self.save_memory, "worldCopies": self.world_copies, "strongGpu": self.strong_gpu, "oneControls": self.one_controls, "discord": self.discord, "socialUsername": self.social_username
        })
    }
}

#[derive(Clone, Debug)]
pub struct Config {
    pub account: Option<Account>,
    pub accounts: Vec<Account>,
    pub profiles: Vec<Profile>,
    pub loaders: Map<String, Value>,
    pub locale: String,
    pub last_profile: String,
    pub onboarded: bool,
    pub s: Settings,
    pub extra: Map<String, Value>,
}

const CONFIG_KEYS: [&str; 11] = ["account", "accounts", "profiles", "loaders", "locale", "lastProfileId", "onboardingComplete", "s", "peerToken", "inviteTokens", "actionHistory"];

impl Config {
    pub fn read(v: &Value) -> Config {
        let account = Account::read(&v["account"]);
        let locale = v.s("locale");
        let mut out = Config {
            accounts: v.list("accounts").iter().filter_map(Account::read).collect(),
            account: None,
            profiles: v.list("profiles").iter().filter_map(Profile::read).collect(),
            loaders: v["loaders"].as_object().cloned().unwrap_or_default(),
            locale: if locale.is_empty() { "ru".into() } else { locale },
            last_profile: v.s("lastProfileId"),
            onboarded: v["onboardingComplete"].as_bool().unwrap_or(false),
            s: Settings::read(&v["s"]),
            extra: v.as_object().map(|all| all.iter().filter(|(k, _)| !CONFIG_KEYS.contains(&k.as_str())).map(|(k, x)| (k.clone(), x.clone())).collect()).unwrap_or_default(),
        };
        if let Some(account) = account {
            out.use_account(account);
        }
        out
    }
    pub fn write(&self) -> Value {
        let mut out = Map::new();
        out.insert("account".into(), self.account.as_ref().map(Account::write).unwrap_or(Value::Null));
        out.insert("profiles".into(), Value::Array(self.profiles.iter().map(Profile::write).collect()));
        out.insert("loaders".into(), Value::Object(self.loaders.clone()));
        out.insert("locale".into(), json!(self.locale));
        out.insert("lastProfileId".into(), if self.last_profile.is_empty() { Value::Null } else { json!(self.last_profile) });
        out.insert("onboardingComplete".into(), json!(self.onboarded));
        out.insert("s".into(), self.s.write());
        out.insert("accounts".into(), Value::Array(self.accounts.iter().map(Account::write).collect()));
        for (key, value) in &self.extra {
            out.insert(key.clone(), value.clone());
        }
        Value::Object(out)
    }
    pub fn use_account(&mut self, account: Account) {
        match self.accounts.iter_mut().find(|a| a.key() == account.key()) {
            Some(was) => *was = account.clone(),
            None => self.accounts.push(account.clone()),
        }
        self.account = Some(account);
    }
    pub fn get(&self, key: &str) -> Value {
        self.extra.get(key).cloned().unwrap_or(Value::Null)
    }
    pub fn set(&mut self, key: &str, value: Value) {
        if value.is_null() {
            self.extra.shift_remove(key);
        } else {
            self.extra.insert(key.into(), value);
        }
    }
    pub fn loader(&self, key: &str) -> String {
        self.loaders.get(key).map(text_of).unwrap_or_default()
    }
}

pub fn is_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 80 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

pub fn valid_java(value: &str) -> bool {
    let file = Path::new(value.trim());
    let name = file_name(file).to_lowercase();
    file.is_absolute() && (name == "java.exe" || name == "javaw.exe") && file.is_file()
}

fn patiently<T>(mut tries: u32, pause: u64, work: impl Fn() -> std::io::Result<T>) -> std::io::Result<T> {
    loop {
        match work() {
            Ok(value) => return Ok(value),
            Err(error) => {
                tries -= 1;
                if tries == 0 || !matches!(io_code(&error), "EPERM" | "EACCES" | "EBUSY") {
                    return Err(error);
                }
                std::thread::sleep(Duration::from_millis(pause));
            }
        }
    }
}

fn read_config(file: &Path) -> Option<Value> {
    let bytes = patiently(20, 100, || fs::read(file)).ok()?;
    let value: Value = serde_json::from_slice(&bytes).ok()?;
    value.is_object().then_some(value)
}

static COPIED_AT: AtomicI64 = AtomicI64::new(0);

fn keep_copy() {
    let temp = with_tail(&CFG_COPY, ".tmp");
    if fs::copy(&*CFG_FILE, &temp).is_ok() && fs::rename(&temp, &*CFG_COPY).is_ok() {
        COPIED_AT.store(now(), Ordering::Relaxed);
    }
}

static CONFIG: LazyLock<ReentrantMutex<RefCell<Config>>> = LazyLock::new(|| {
    let mut value = json!({});
    if CFG_FILE.exists() {
        if let Some(read) = read_config(&CFG_FILE) {
            value = read;
            keep_copy();
        } else {
            let _ = fs::copy(&*CFG_FILE, with_tail(&CFG_FILE, &format!(".broken-{}", now())));
            if let Some(read) = read_config(&CFG_COPY) {
                value = read;
                *LIVE.notice.lock() = "Файл настроек лаунчера был повреждён. Сборки, вход и настройки восстановлены из последней копии.".into();
            } else {
                *LIVE.notice.lock() = "Файл настроек лаунчера был повреждён, а копии нет. Сами сборки целы: они лежат в папке лаунчера, в папке instances.".into();
            }
        }
    }
    ReentrantMutex::new(RefCell::new(Config::read(&value)))
});

pub fn with<T>(work: impl FnOnce(&Config) -> T) -> T {
    let guard = CONFIG.lock();
    let config = guard.borrow();
    work(&config)
}

pub fn edit<T>(work: impl FnOnce(&mut Config) -> T) -> T {
    let guard = CONFIG.lock();
    let mut config = guard.borrow_mut();
    work(&mut config)
}

pub fn settings() -> Settings {
    with(|c| c.s.clone())
}

pub fn locale() -> String {
    with(|c| c.locale.clone())
}

pub fn account() -> Option<Account> {
    with(|c| c.account.clone())
}

pub fn prof(id: &str) -> Option<Profile> {
    with(|c| c.profiles.iter().find(|p| p.id == id).cloned())
}

pub fn need(id: &str) -> Res<Profile> {
    prof(id).ok_or_else(|| Fail::new("Сборка не найдена"))
}

pub fn profiles() -> Vec<Profile> {
    with(|c| c.profiles.clone())
}

pub fn edit_prof(id: &str, work: impl FnOnce(&mut Profile)) {
    edit(|c| {
        if let Some(p) = c.profiles.iter_mut().find(|p| p.id == id) {
            work(p)
        }
    })
}

pub fn say<'a>(ru: &'a str, uk: &'a str, en: &'a str) -> &'a str {
    match locale().as_str() {
        "en" => en,
        "uk" => uk,
        _ => ru,
    }
}

fn write_config() -> std::io::Result<()> {
    let text = serde_json::to_string_pretty(&with(|c| c.write())).unwrap_or_default();
    let temp = with_tail(&CFG_FILE, &format!(".{}.tmp", std::process::id()));
    let done = (|| {
        let mut file = fs::File::create(&temp)?;
        file.write_all(text.as_bytes())?;
        file.sync_all()?;
        drop(file);
        patiently(4, 20, || fs::rename(&temp, &*CFG_FILE))
    })();
    if done.is_err() {
        let _ = fs::remove_file(&temp);
    }
    done
}

static STUCK_AT: AtomicI64 = AtomicI64::new(0);
static SAVE_LATER: AtomicBool = AtomicBool::new(false);
static COPY_AFTER: AtomicBool = AtomicBool::new(false);
static SAVING: Mutex<()> = Mutex::new(());

pub fn save() {
    save_with(false)
}

pub fn save_with(fresh: bool) {
    if fresh {
        COPY_AFTER.store(true, Ordering::Relaxed);
    }
    let _one = SAVING.lock();
    match write_config() {
        Ok(()) => {
            STUCK_AT.store(0, Ordering::Relaxed);
            SAVE_LATER.store(false, Ordering::Relaxed);
            if COPY_AFTER.swap(false, Ordering::Relaxed) || now() - COPIED_AT.load(Ordering::Relaxed) > 3_600_000 {
                keep_copy();
            }
        }
        Err(error) => {
            let since = STUCK_AT.load(Ordering::Relaxed);
            if since == 0 {
                STUCK_AT.store(now(), Ordering::Relaxed);
            } else if since > 0 && now() - since > 8000 {
                STUCK_AT.store(-1, Ordering::Relaxed);
                notice(if io_code(&error) == "ENOSPC" {
                    "Настройки не записываются: на диске закончилось место."
                } else {
                    "Настройки не записываются на диск: файл config.json держит другая программа, например антивирус. Лаунчер повторит сам."
                });
            }
            if !SAVE_LATER.swap(true, Ordering::Relaxed) {
                std::thread::spawn(|| {
                    std::thread::sleep(Duration::from_millis(700));
                    if SAVE_LATER.swap(false, Ordering::Relaxed) {
                        save();
                    }
                });
            }
        }
    }
}

pub fn save_last() {
    for _ in 0..15 {
        if !SAVE_LATER.load(Ordering::Relaxed) || write_config().is_ok() {
            return;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

pub fn begin() {
    save();
    if *BASE != *APPDATA && with(|c| c.get("folderRights")) != json!(show_path(&ROOT)) && !user_name().is_empty() {
        std::thread::spawn(|| {
            let domain = std::env::var("USERDOMAIN").map(|d| d + "\\").unwrap_or_default();
            let done = quiet(&system32("icacls.exe")).arg(&*ROOT).arg("/grant").arg(format!("{domain}{}:(OI)(CI)F", user_name())).args(["/C", "/Q"]).output();
            if done.map(|o| matches!(o.status.code(), Some(0) | Some(5))).unwrap_or(false) {
                edit(|c| c.set("folderRights", json!(show_path(&ROOT))));
                save();
            }
        });
    }
}

pub fn system32(name: &str) -> PathBuf {
    PathBuf::from(std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into())).join("System32").join(name)
}

pub fn quiet(program: &Path) -> std::process::Command {
    use std::os::windows::process::CommandExt;
    let mut command = std::process::Command::new(program);
    command.creation_flags(0x0800_0000);
    command
}

type Ear = tauri::ipc::Channel<Value>;
type ByteEar = tauri::ipc::Channel<tauri::ipc::InvokeResponseBody>;
static EARS: Mutex<Option<(Ear, ByteEar)>> = Mutex::new(None);

pub fn hear(ear: Ear, bytes: ByteEar) {
    *EARS.lock() = Some((ear, bytes));
}

pub fn deaf() {
    *EARS.lock() = None;
}

pub fn send(channel: &str, data: Value) {
    let ear = EARS.lock().as_ref().map(|(e, _)| e.clone());
    if let Some(ear) = ear {
        let _ = ear.send(json!([channel, data]));
    }
}

pub fn send_bytes(kind: u8, id: &str, data: &[u8]) {
    let ear = EARS.lock().as_ref().map(|(_, b)| b.clone());
    if let Some(ear) = ear {
        let mut out = Vec::with_capacity(2 + id.len() + data.len());
        out.push(kind);
        out.push(id.len() as u8);
        out.extend_from_slice(id.as_bytes());
        out.extend_from_slice(data);
        let _ = ear.send(tauri::ipc::InvokeResponseBody::Raw(out));
    }
}

pub fn notice(text: &str) {
    send("notice", json!(text));
}

pub fn progress(pct: i64, text: &str) {
    send("progress", json!({ "pct": pct, "text": text }));
}

pub fn progress_off() {
    send("progress", Value::Null);
}

pub fn transfer_off() {
    send("transfer", json!({ "done": true }));
}

pub const FILES_BUSY: &str = "Подождите: лаунчер ещё занят файлами сборок";

pub fn game_idle(text: &str) -> Res<()> {
    if LIVE.launching.load(Ordering::SeqCst) {
        return fail("Подождите, пока игра запустится");
    }
    if LIVE.any_game() {
        return fail(if text.is_empty() { "Сначала закройте Minecraft" } else { text });
    }
    Ok(())
}

struct Busy(bool);

impl Drop for Busy {
    fn drop(&mut self) {
        LIVE.files_busy.store(false, Ordering::SeqCst);
        if self.0 {
            progress_off();
        }
    }
}

pub async fn with_files<T>(label: &str, text: &str, work: impl std::future::Future<Output = Res<T>>) -> Res<T> {
    game_idle(text)?;
    if LIVE.files_busy.swap(true, Ordering::SeqCst) {
        return fail(FILES_BUSY);
    }
    let _busy = Busy(!label.is_empty());
    if !label.is_empty() {
        progress(-1, label);
    }
    crate::autocopy::stop().await;
    work.await
}

fn clean(text: &str) -> String {
    let text = rx!(r"(--accessToken|--session)\s+\S+").replace_all(text, "$1 ***");
    rx!(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+").replace_all(&text, "***").into_owned()
}

pub fn log_to(file: &Path, text: &str) {
    if let Ok(mut out) = fs::OpenOptions::new().append(true).create(true).open(file) {
        let text = clean(text);
        let text = text.strip_suffix('\n').map(|t| t.strip_suffix('\r').unwrap_or(t)).unwrap_or(&text);
        let _ = out.write_all(format!("{text}\n").as_bytes());
    }
}

pub fn log(text: &str) {
    let file = LIVE.log_file.lock().clone().unwrap_or_else(|| LOGFILE.clone());
    log_to(&file, text);
}

pub fn note(text: &str) {
    if LIVE.launching.load(Ordering::SeqCst) {
        log(&format!("[{}] {text}", Local::now().format("%H:%M:%S")));
    }
}

const KEEP_LOGS: usize = 5;

pub fn start_log(first: &str, file: &Path) -> Res<()> {
    let folder = file.parent().unwrap();
    fs::create_dir_all(folder)?;
    *LIVE.log_file.lock() = Some(file.to_path_buf());
    let tail = rx!(r"latest-(\d)\.log$").captures(&file_name(file)).map(|m| format!("_{}", &m[1])).unwrap_or_default();
    if let Ok(was) = fs::metadata(file) {
        if was.len() > 0 {
            let at = local(mtime_of(&was)).format("%Y-%m-%d_%H-%M-%S");
            let _ = fs::rename(file, folder.join(format!("игра_{at}{tail}.log")));
        }
        let mut old: Vec<String> = names(folder).into_iter().filter(|n| rx!(r"^игра_[\d_-]+\.log$").is_match(n)).collect();
        old.sort();
        old.reverse();
        for name in old.into_iter().skip(KEEP_LOGS) {
            let _ = fs::remove_file(folder.join(name));
        }
    }
    fs::write(file, format!("{first}\nOsyLauncher {VERSION}, Windows {}, память {} ГБ\nПапка: {}\n\n", windows_version(), total_ram(), ROOT.display()))?;
    Ok(())
}

pub fn windows_version() -> String {
    winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
        .open_subkey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion")
        .map(|key| {
            let build: String = key.get_value("CurrentBuildNumber").unwrap_or_default();
            format!("10.0.{build}")
        })
        .unwrap_or_default()
}

pub fn memory_bytes() -> u64 {
    if let Some(gb) = swapped("ram").and_then(|v| v.as_u64()) {
        return gb << 30;
    }
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status = MEMORYSTATUSEX { dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    unsafe {
        let _ = GlobalMemoryStatusEx(&mut status);
    }
    status.ullTotalPhys
}

pub fn total_ram() -> i64 {
    (memory_bytes() as f64 / 1_073_741_824.0).round() as i64
}

pub fn crash_note(text: &str) {
    let _ = fs::create_dir_all(&*USER);
    if let Ok(mut out) = fs::OpenOptions::new().append(true).create(true).open(USER.join("crash.log")) {
        let _ = out.write_all(format!("{} {text}\n", iso_now()).as_bytes());
    }
}

pub fn numeric_order(a: &str, b: &str) -> std::cmp::Ordering {
    let split = |s: &str| {
        let mut out: Vec<(bool, String)> = Vec::new();
        for c in s.to_lowercase().chars() {
            let digit = c.is_ascii_digit();
            match out.last_mut() {
                Some((d, part)) if *d == digit => part.push(c),
                _ => out.push((digit, c.to_string())),
            }
        }
        out
    };
    let (x, y) = (split(a), split(b));
    for (p, q) in x.iter().zip(&y) {
        let order = if p.0 && q.0 { p.1.parse::<u64>().unwrap_or(0).cmp(&q.1.parse::<u64>().unwrap_or(0)) } else { p.1.cmp(&q.1) };
        if order != std::cmp::Ordering::Equal {
            return order;
        }
    }
    x.len().cmp(&y.len())
}
