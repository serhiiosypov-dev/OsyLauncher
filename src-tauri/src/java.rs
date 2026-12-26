use crate::base::*;
use crate::net::*;
use crate::rx;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use std::time::Duration;

static KNOWN: LazyLock<Mutex<HashMap<String, i64>>> = LazyLock::new(Default::default);
static NEEDS: LazyLock<Mutex<HashMap<String, i64>>> = LazyLock::new(Default::default);
static RUNTIMES: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("runtimes"));

pub fn start() {
    for key in ["_JAVA_OPTIONS", "JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS"] {
        std::env::remove_var(key);
    }
}

pub async fn java_major(java: &str) -> i64 {
    if let Some(major) = KNOWN.lock().get(java) {
        return *major;
    }
    let mut command = tokio::process::Command::new(java);
    command.arg("-version").creation_flags(0x0800_0000).kill_on_drop(true);
    let out = tokio::time::timeout(Duration::from_secs(60), command.output()).await;
    let (text, error) = match out {
        Ok(Ok(out)) => (String::from_utf8_lossy(&out.stderr).into_owned(), String::new()),
        Ok(Err(error)) => (String::new(), io_code(&error).to_string()),
        Err(_) => (String::new(), "нет ответа".into()),
    };
    let found = rx!(r#"version "(\d+)(?:\.(\d+))?"#).captures(&text).map(|m| (m[1].parse::<i64>().unwrap_or(0), m.get(2).and_then(|x| x.as_str().parse::<i64>().ok()).unwrap_or(0)));
    let wide = rx!(r"(?i)64-Bit|amd64|aarch64").is_match(&text);
    let Some((a, b)) = found.filter(|_| wide) else {
        if java != "java" || found.is_some() {
            let why = if found.is_some() { "32-битная" } else if error.is_empty() { "нет ответа" } else { &error };
            note(&format!("Java не подошла: {java} — {why} {}", cut(text.trim(), 200)));
        }
        return 0;
    };
    let major = if a == 1 { b } else { a };
    KNOWN.lock().insert(java.into(), major);
    major
}

pub fn java_needed(mc: &str) -> i64 {
    let Some(m) = rx!(r"^(\d+)\.(\d+)(?:\.(\d+))?").captures(mc) else { return 21 };
    let n = |i: usize| m.get(i).and_then(|x| x.as_str().parse::<i64>().ok()).unwrap_or(0);
    let (major, minor, patch) = (n(1), n(2), n(3));
    if major >= 26 {
        return 25;
    }
    if major != 1 || minor > 20 || (minor == 20 && patch >= 5) {
        return 21;
    }
    if minor >= 17 {
        17
    } else {
        8
    }
}

static MANIFEST: tokio::sync::Mutex<Option<(i64, Value)>> = tokio::sync::Mutex::const_new(None);
pub const MANIFEST_URL: &str = "https://launchermeta.mojang.com/mc/game/version_manifest_v2.json";

async fn manifest(fresh: bool) -> Res<Value> {
    let asked = now();
    let mut have = MANIFEST.lock().await;
    if let Some((at, list)) = &*have {
        if (!fresh && now() - at < 1_800_000) || *at >= asked {
            return Ok(list.clone());
        }
    }
    match get_json(MANIFEST_URL).await {
        Ok(list) => {
            *have = Some((now(), list.clone()));
            Ok(list)
        }
        Err(error) => match &*have {
            Some((_, list)) => Ok(list.clone()),
            None => Err(error),
        },
    }
}

pub async fn version_info(mc: &str) -> Res<Option<Value>> {
    let find = |list: Value| list.list("versions").into_iter().find(|v| v["id"] == mc);
    if let Some(found) = find(manifest(false).await?) {
        return Ok(Some(found));
    }
    Ok(find(manifest(true).await?))
}

fn saved_version(mc: &str) -> Option<Value> {
    let mut folders = vec![mc.to_string()];
    with(|c| {
        for (key, id) in &c.loaders {
            if key.contains(&format!("-{mc}")) {
                folders.push(text_of(id));
            }
        }
    });
    folders.iter().filter_map(|folder| read_json(&VDIR.join(folder).join(format!("{mc}.json")))).find(|v| v["id"] == mc)
}

fn plain_release(mc: &str) -> bool {
    rx!(r"^1\.\d+(?:\.\d+)?$").is_match(mc)
}

pub fn java_known(mc: &str) -> i64 {
    if plain_release(mc) {
        java_needed(mc)
    } else {
        saved_version(mc).map(|v| v["javaVersion"].i("majorVersion")).unwrap_or(0)
    }
}

pub async fn java_needed_for(mc: &str) -> i64 {
    let mc = mc.trim();
    if plain_release(mc) {
        return java_needed(mc);
    }
    if let Some(major) = NEEDS.lock().get(mc) {
        return *major;
    }
    let details = match saved_version(mc) {
        Some(found) => found,
        None => {
            let Ok(Some(info)) = version_info(mc).await else { return java_needed(mc) };
            match get_json(&info.s("url")).await {
                Ok(found) => found,
                Err(_) => return java_needed(mc),
            }
        }
    };
    let major = details["javaVersion"].i("majorVersion");
    let major = if major > 0 { major } else { 21 };
    NEEDS.lock().insert(mc.into(), major);
    major
}

pub fn jvm_args_for(mc: &str, configured: &str) -> Vec<String> {
    let mut args: Vec<String> = configured.split_whitespace().map(String::from).collect();
    let Some(m) = rx!(r"^(\d+)\.(\d+)(?:\.|[-+]|$)").captures(mc) else { return args };
    let (major, minor) = (m[1].parse::<i64>().unwrap_or(0), m[2].parse::<i64>().unwrap_or(0));
    if (major > 26 || major == 26 && minor >= 3) && !args.iter().any(|a| a.starts_with("-XX:StackShadowPages=")) {
        args.push("-XX:StackShadowPages=32".into());
    }
    args
}

fn find_java(folder: &Path) -> Option<PathBuf> {
    let mut inner = Vec::new();
    for entry in std::fs::read_dir(folder).ok()?.flatten() {
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_file() && entry.file_name().to_string_lossy().eq_ignore_ascii_case("java.exe") {
            return Some(entry.path());
        }
        if kind.is_dir() {
            inner.push(entry.path());
        }
    }
    inner.iter().find_map(|f| find_java(f))
}

async fn ready_java(major: i64) -> String {
    for name in [format!("mojang-{major}"), format!("temurin-{major}")] {
        if let Some(file) = find_java(&RUNTIMES.join(name)) {
            let file = show_path(&file);
            if java_major(&file).await == major {
                return file;
            }
        }
    }
    String::new()
}

async fn settle(major: i64, temp: &Path, place: &Path) -> Res<String> {
    let Some(fresh) = find_java(temp) else { return fail(format!("Архив Java {major} не прошёл проверку")) };
    let fresh = show_path(&fresh);
    if java_major(&fresh).await != major {
        return fail(format!("Java {major} скачалась, но не запускается. Проверьте, не блокирует ли её антивирус."));
    }
    KNOWN.lock().remove(&fresh);
    move_file(temp, place).await?;
    Ok(find_java(place).map(|f| show_path(&f)).unwrap_or_default())
}

const MOJANG: &str = "https://piston-meta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";

struct Piece {
    file: PathBuf,
    url: String,
    sha1: String,
    size: u64,
}

async fn good(piece: &Piece) -> bool {
    std::fs::metadata(&piece.file).map(|m| m.len() == piece.size).unwrap_or(false) && hash_file(&piece.file, "sha1").await.map(|s| s == piece.sha1).unwrap_or(false)
}

async fn mojang_java(major: i64) -> Res<String> {
    let all = get_json(MOJANG).await?["windows-x64"].clone();
    let major_of = |name: &str| rx!(r"^(?:1\.)?(\d+)").captures(name).and_then(|m| m[1].parse::<i64>().ok()).unwrap_or(0);
    let pick = all
        .as_object()
        .and_then(|all| all.iter().filter(|(name, list)| rx!(r"^(java-runtime|jre)-").is_match(name) && major_of(&list[0]["version"].s("name")) == major).map(|(_, list)| list[0].clone()).next_back());
    let Some(pick) = pick else { return Err(Fail { absent: true, ..Fail::new(format!("Не удалось найти встроенную Java {major}")) }) };
    let files = get_json(&pick["manifest"].s("url")).await?["files"].clone();
    let temp = RUNTIMES.join(format!("mojang-{major}.installing"));
    let mut queue = Vec::new();
    for (name, item) in files.as_object().into_iter().flatten() {
        let file = temp.join(name.replace('/', "\\"));
        if !inside(&file, &temp) {
            continue;
        }
        let raw = &item["downloads"]["raw"];
        if item["type"] == "directory" {
            std::fs::create_dir_all(&file)?;
        } else if item["type"] == "file" && raw.has("url") {
            queue.push(Piece { file, url: raw.s("url"), sha1: raw.s("sha1"), size: raw.i("size") as u64 });
        }
    }
    let total: u64 = queue.iter().map(|p| p.size).sum::<u64>().max(1);
    queue.sort_by_key(|p| std::cmp::Reverse(p.size));
    let (label, started, sums) = (format!("Java {major}"), now(), Sums::new());
    let state = Mutex::new((0i64, 0u64));
    let failed: Mutex<Option<Fail>> = Mutex::new(None);
    let show = |key: &str, size: u64| {
        let received = sums.put(key, size);
        let mut state = state.lock();
        if now() - state.0 < 200 {
            return;
        }
        state.0 = now();
        let speed = (received.saturating_sub(state.1) as f64 / ((now() - started) as f64 / 1000.0).max(0.1)).round() as u64;
        progress((received * 100 / total).min(99) as i64, &format!("Скачиваю Java {major}…"));
        send("transfer", json!({ "label": label, "received": received, "total": total, "speed": speed, "eta": if speed > 0 { json!(total.saturating_sub(received).div_ceil(speed)) } else { Value::Null }, "controllable": true }));
    };
    each(queue, 8, |_, piece| {
        let (show, failed, state) = (&show, &failed, &state);
        async move {
            if failed.lock().is_some() {
                return;
            }
            let key = show_path(&piece.file);
            let work = async {
                if good(&piece).await {
                    state.lock().1 += piece.size;
                } else {
                    for attempt in 1.. {
                        let meter = |s: Stats| show(&key, s.received);
                        download(&piece.url, &piece.file, None, Some(&meter), 4).await?;
                        if good(&piece).await {
                            break;
                        }
                        remove(&piece.file);
                        if attempt >= 3 {
                            return fail(format!("Архив Java {major} не прошёл проверку"));
                        }
                    }
                }
                show(&key, piece.size);
                Ok(())
            };
            if let Err(error) = work.await {
                failed.lock().get_or_insert(error);
            }
        }
    })
    .await;
    if let Some(error) = failed.into_inner() {
        return Err(if error.host.is_empty() { error } else { Fail { text: format!("Не удалось скачать: Java {major} ({}). {}", error.host, error.why), ..error } });
    }
    settle(major, &temp, &RUNTIMES.join(format!("mojang-{major}"))).await
}

async fn temurin_java(major: i64) -> Res<String> {
    let assets = get_json(&format!("https://api.adoptium.net/v3/assets/latest/{major}/hotspot?architecture=x64&image_type=jre&os=windows&vendor=eclipse")).await?;
    let pack = &assets[0]["binary"]["package"];
    let (link, sum) = (pack.s("link"), pack.s("checksum").to_lowercase());
    if link.is_empty() || sum.len() < 12 {
        return Err(Fail { absent: true, ..Fail::new(format!("Не удалось найти встроенную Java {major}")) });
    }
    let zip = RUNTIMES.join(format!("temurin-{major}-{}.zip", &sum[..12]));
    let temp = RUNTIMES.join(format!("temurin-{major}.installing"));
    remove(&temp);
    let work = async {
        let meter = |s: Stats| {
            if s.total > 0 {
                progress((s.received * 100 / s.total).min(99) as i64, &format!("Скачиваю Java {major}…"));
            }
        };
        download(&link, &zip, Some(&format!("Java {major}")), Some(&meter), 4).await?;
        if hash_file(&zip, "sha256").await? != sum {
            return fail("Контрольная сумма Java не совпала; файл удалён");
        }
        progress(-1, &format!("Распаковываю Java {major}…"));
        let (from, to) = (zip.clone(), temp.clone());
        blocking(move || crate::archive::unpack(&from, &to)).await?;
        settle(major, &temp, &RUNTIMES.join(format!("temurin-{major}"))).await
    };
    let done = work.await;
    remove(&zip);
    remove(&temp);
    done
}

async fn bundled_java(major: i64) -> Res<String> {
    let ready = ready_java(major).await;
    if !ready.is_empty() {
        return Ok(ready);
    }
    progress(-1, &format!("Подготавливаю Java {major} внутри лаунчера…"));
    std::fs::create_dir_all(&*RUNTIMES)?;
    let mut errors: Vec<Fail> = Vec::new();
    for mojang in if major == 8 { [false, true] } else { [true, false] } {
        let done = if mojang { mojang_java(major).await } else { temurin_java(major).await };
        match done {
            Ok(file) if !file.is_empty() => return Ok(file),
            Ok(_) => {}
            Err(error) => {
                check_cancel()?;
                note(&format!("Java {major} ({}): {}", if mojang { "Mojang" } else { "Adoptium" }, error.text));
                errors.push(error);
            }
        }
    }
    let best = errors.iter().position(|e| !e.absent).unwrap_or(0);
    Err(if errors.is_empty() { Fail::new(format!("Не удалось подготовить Java {major}")) } else { errors.swap_remove(best) })
}

pub async fn local_java(required: i64) -> String {
    let own = rx!(r"(?i)javaw\.exe$").replace(&settings().java_path, "java.exe").into_owned();
    if valid_java(&own) && java_major(&own).await == required {
        return own;
    }
    if java_major("java").await == required {
        return "java".into();
    }
    ready_java(required).await
}

pub async fn java_for(mc: &str) -> Res<String> {
    if trial("OSY_GAME").is_some() {
        return Ok("java".into());
    }
    let required = java_needed_for(mc).await;
    let have = local_java(required).await;
    if have.is_empty() {
        bundled_java(required).await
    } else {
        Ok(have)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_which_java() {
        for (mc, major) in [("1.7.10", 8), ("1.16.5", 8), ("1.17", 17), ("1.20.4", 17), ("1.20.5", 21), ("1.21.1", 21), ("26.1", 25), ("24w14a", 21)] {
            assert_eq!(java_needed(mc), major, "{mc}");
        }
        assert_eq!(jvm_args_for("26.3", "-Xss1M"), vec!["-Xss1M", "-XX:StackShadowPages=32"]);
        assert_eq!(jvm_args_for("1.20.1", ""), Vec::<String>::new());
    }
}
