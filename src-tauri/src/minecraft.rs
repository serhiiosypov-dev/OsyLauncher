use crate::base::*;
use crate::java::version_info;
use crate::net::*;
use crate::rx;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

#[derive(Clone, Default)]
pub struct Auth {
    pub token: String,
    pub client: String,
    pub uuid: String,
    pub name: String,
    pub xuid: String,
    pub kind: String,
}

pub fn offline_uuid(name: &str) -> String {
    use md5::Digest;
    let mut hash = md5::Md5::new();
    hash.update(unhex("6ba7b8109dad11d180b400c04fd430c8"));
    hash.update(name.as_bytes());
    let mut out = hash.finalize().to_vec();
    out[6] = (out[6] & 0x0f) | 0x30;
    out[8] = (out[8] & 0x3f) | 0x80;
    dashed(&hex(&out))
}

pub fn dashed(text: &str) -> String {
    let text = text.to_lowercase().replace('-', "");
    if text.len() != 32 {
        return text;
    }
    format!("{}-{}-{}-{}-{}", &text[..8], &text[8..12], &text[12..16], &text[16..20], &text[20..])
}

pub fn offline_auth(name: &str) -> Auth {
    let uuid = offline_uuid(name);
    Auth { token: uuid.clone(), client: uuid.clone(), uuid, name: name.into(), xuid: String::new(), kind: "mojang".into() }
}

pub struct Plan {
    pub mc: String,
    pub kind: String,
    pub custom: String,
    pub version: Value,
    pub home: PathBuf,
    pub auth: Auth,
    pub ram: i64,
    pub size: Option<(i64, i64)>,
    pub join: Vec<String>,
    pub jvm: Vec<String>,
    pub deep: bool,
}

type Show<'a> = &'a (dyn Fn(&str, usize, usize) + Send + Sync);

struct Lost {
    files: Vec<PathBuf>,
    why: Option<Fail>,
}

impl Lost {
    fn check(&self, under: Option<&Path>) -> Res<()> {
        let count = self.files.iter().filter(|f| !f.exists() && under.map(|u| f.starts_with(u)).unwrap_or(true)).count();
        if count > 0 {
            return Err(missing(count, self.why.as_ref()));
        }
        Ok(())
    }
}

fn missing(count: usize, error: Option<&Fail>) -> Fail {
    let host = error.map(|e| e.host.clone()).filter(|h| !h.is_empty()).unwrap_or_else(|| "resources.download.minecraft.net".into());
    let why = error.map(why_failed).unwrap_or_else(|| "Соединение оборвалось. Его могут закрывать антивирус, брандмауэр или провайдер.".into());
    Fail { text: format!("Не скачались файлы игры: {count} ({host}). {why}"), host, why, ..Default::default() }
}

fn skip(lib: &Value) -> bool {
    let rules = lib.list("rules");
    match rules.len() {
        0 => false,
        1 => rules[0]["action"] == "allow" && rules[0].has("os") && rules[0]["os"]["name"] != "windows",
        _ => !(rules[0]["action"] == "allow" && rules[1]["action"] == "disallow" && rules[1]["os"]["name"] == "osx"),
    }
}

async fn take(url: &str, file: &Path, lost: &Mutex<Lost>) {
    if let Err(error) = download(url, file, Some(&file_name(file)), None, 5).await {
        log(&format!("Файл не скачан: {} — {}", file.display(), error.text));
        if error.status != 404 {
            let mut lost = lost.lock();
            lost.files.push(file.to_path_buf());
            lost.why.get_or_insert(error);
        }
    }
}

async fn libraries(list: &[Value], event: &str, show: Show<'_>, lost: &Mutex<Lost>) -> Vec<PathBuf> {
    let mut jobs: Vec<(PathBuf, String, String)> = Vec::new();
    let mut paths = Vec::new();
    for lib in list.iter().filter(|l| !skip(l)) {
        let name = lib.s("name");
        let parts: Vec<&str> = name.split(':').collect();
        let item = &lib["downloads"]["artifact"];
        let path = item.s("path");
        let maven = if parts.len() >= 3 { crate::loaders::maven_path(&name) } else { String::new() };
        let place = if path.is_empty() { maven.clone() } else { path };
        if place.is_empty() || place.split('/').any(|p| p == "..") {
            continue;
        }
        let file = LIBS.join(place.replace('/', "\\"));
        let base = lib.s("url");
        let url = if base.is_empty() { item.s("url") } else { format!("{base}{}/{}", maven.rsplit_once('/').map(|x| x.0).unwrap_or(""), file_name(&file)) };
        let sum = if item.s("url").starts_with("https://libraries.minecraft.net/") { item.s("sha1") } else { String::new() };
        if !paths.contains(&file) {
            paths.push(file.clone());
            jobs.push((file, url, sum));
        }
    }
    let (total, tally) = (jobs.len(), Tally::new());
    each(jobs, 8, |_, (file, url, sum)| {
        let tally = &tally;
        async move {
            if !sum.is_empty() && file.exists() && hash_file(&file, "sha1").await.map(|s| s != sum).unwrap_or(false) {
                remove(&file);
            }
            if !file.exists() && !url.is_empty() && !cancelled_now() {
                take(&url, &file, lost).await;
            }
            show(event, tally.next() as usize, total);
        }
    })
    .await;
    paths
}

fn carries_natives(id: &str) -> bool {
    !rx!(r"^1\.(19|[2-9]\d)(\D|$)").is_match(id)
}

fn native_files(version: &Value) -> Vec<Value> {
    let mut once = HashSet::new();
    version
        .list("libraries")
        .iter()
        .filter(|lib| !skip(lib))
        .map(|lib| lib["downloads"]["classifiers"]["natives-windows"].clone())
        .filter(|item| item.has("path") && once.insert(item.s("path")))
        .collect()
}

async fn natives(plan: &Plan, show: Show<'_>, lost: &Mutex<Lost>) -> Res<PathBuf> {
    let id = plan.version.s("id");
    if !carries_natives(&id) {
        return Ok(plan.home.clone());
    }
    let folder = ROOT.join("natives").join(&id);
    let inside = names(&folder);
    if inside.iter().any(|n| rx!(r"(?i)\.(jar|osy-part)$").is_match(n)) {
        remove(&folder);
    } else if !inside.is_empty() {
        return Ok(folder);
    }
    std::fs::create_dir_all(&folder)?;
    let list = native_files(&plan.version);
    let (total, tally) = (list.len(), Tally::new());
    show("natives", 0, total);
    let failed: Mutex<Option<Fail>> = Mutex::new(None);
    each(list, 8, |_, item| {
        let (folder, failed, tally) = (&folder, &failed, &tally);
        async move {
            let file = folder.join(base_name(&item.s("path")));
            for _ in 0..2 {
                if cancelled_now() {
                    return;
                }
                take(&item.s("url"), &file, lost).await;
                if hash_file(&file, "sha1").await.map(|s| s == item.s("sha1")).unwrap_or(false) {
                    break;
                }
            }
            if file.exists() {
                let (from, to) = (file.clone(), folder.clone());
                if let Err(error) = blocking(move || crate::archive::unpack(&from, &to)).await {
                    failed.lock().get_or_insert(error);
                }
                remove(&file);
            }
            show("natives", tally.next() as usize, total);
        }
    })
    .await;
    let done = check_cancel().and_then(|_| lost.lock().check(Some(&folder))).and_then(|_| match failed.into_inner() {
        Some(error) => Err(error),
        None => Ok(()),
    });
    if let Err(error) = done {
        remove(&folder);
        return Err(error);
    }
    Ok(folder)
}

async fn assets(plan: &Plan, index_name: &str, show: Show<'_>) -> Res<()> {
    let info = &plan.version["assetIndex"];
    let root = ROOT.join("assets");
    let index = root.join("indexes").join(format!("{index_name}.json"));
    let sum = info.s("sha1");
    let valid = if sum.is_empty() { index.exists() } else { hash_file(&index, "sha1").await.map(|s| s == sum).unwrap_or(false) };
    if !valid {
        remove(&index);
        download(&info.s("url"), &index, Some("Список ресурсов"), None, 5).await?;
    }
    let list = read_json(&index).ok_or_else(|| Fail::new("Список ресурсов"))?;
    let mut unique: HashMap<String, u64> = HashMap::new();
    for item in list["objects"].as_object().into_iter().flatten().map(|(_, x)| x) {
        unique.insert(item.s("hash"), item.i("size") as u64);
    }
    let deep = plan.deep;
    let objects = root.join("objects");
    let wanted: Vec<(String, PathBuf)> = blocking({
        let objects = objects.clone();
        move || {
            Ok(unique
                .into_iter()
                .filter(|(hash, _)| is_sum(hash, 40))
                .map(|(hash, size)| (objects.join(&hash[..2]).join(&hash), hash, size))
                .filter(|(file, hash, size)| !(std::fs::metadata(file).map(|m| m.len() == *size).unwrap_or(false) && (!deep || hash_now(file, "sha1").map(|s| s == *hash).unwrap_or(false))))
                .map(|(file, hash, _)| (hash, file))
                .collect())
        }
    })
    .await?;
    if wanted.is_empty() {
        return Ok(());
    }
    let total = wanted.len();
    let (done, streak) = (AtomicUsize::new(0), AtomicUsize::new(0));
    let last: Mutex<Option<Fail>> = Mutex::new(None);
    each(wanted, 16, |_, (hash, file)| {
        let (done, streak, last) = (&done, &streak, &last);
        async move {
            let stuck = || streak.load(Ordering::SeqCst) >= 24;
            let mut ok = false;
            for attempt in 0..5u64 {
                if stuck() || cancelled_now() {
                    return;
                }
                while_paused().await;
                if attempt > 0 {
                    sleep(attempt * 800).await;
                }
                match asset(&hash, &file).await {
                    Ok(()) => {
                        ok = true;
                        break;
                    }
                    Err(error) => *last.lock() = Some(error),
                }
            }
            if ok {
                streak.store(0, Ordering::SeqCst);
                done.fetch_add(1, Ordering::SeqCst);
            } else {
                streak.fetch_add(1, Ordering::SeqCst);
            }
            show("assets", done.load(Ordering::SeqCst), total);
        }
    })
    .await;
    check_cancel()?;
    let done = done.into_inner();
    if done < total {
        return Err(missing(total - done, last.into_inner().as_ref()));
    }
    Ok(())
}

async fn asset(hash: &str, file: &Path) -> Res<()> {
    let work = async {
        let response = web(reqwest::Method::GET, &format!("https://resources.download.minecraft.net/{}/{hash}", &hash[..2]), |r| r.header("Accept-Encoding", "identity")).await?;
        let status = response.status().as_u16();
        if !response.status().is_success() {
            return Err(Fail { status, text: format!("HTTP {status}"), ..Default::default() });
        }
        body_of(response).await
    };
    let body = tokio::time::timeout(Duration::from_secs(90), work).await.unwrap_or_else(|_| Err(Fail { code: "ETIMEDOUT".into(), ..Default::default() }))?;
    if sha1_hex(&body) != hash {
        return Err(Fail { why: "Файлы приходят повреждёнными. Их может подменять антивирус, прокси или провайдер.".into(), ..Fail::new("файл повреждён при передаче") });
    }
    std::fs::create_dir_all(file.parent().unwrap())?;
    let part = with_tail(file, ".osy-part");
    std::fs::write(&part, body)?;
    std::fs::rename(&part, file)?;
    Ok(())
}

fn old_assets(index_name: &str) -> Res<()> {
    let root = ROOT.join("assets");
    let list = read_json(&root.join("indexes").join(format!("{index_name}.json"))).unwrap_or_default();
    for (name, item) in list["objects"].as_object().into_iter().flatten() {
        let hash = item.s("hash");
        let to = ROOT.join("resources").join(name.replace('/', "\\"));
        if to.exists() || !is_sum(&hash, 40) || name.split('/').any(|p| p == "..") {
            continue;
        }
        std::fs::create_dir_all(to.parent().unwrap())?;
        std::fs::copy(root.join("objects").join(&hash[..2]).join(&hash), &to)?;
    }
    Ok(())
}

pub async fn prepare(plan: &Plan, show: Show<'_>) -> Res<Vec<String>> {
    let lost = Mutex::new(Lost { files: Vec::new(), why: None });
    std::fs::create_dir_all(&plan.home)?;
    if trial("OSY_GAME").is_some() {
        return Ok(Vec::new());
    }
    let folder = if plan.custom.is_empty() { &plan.mc } else { &plan.custom };
    let native = natives(plan, show, &lost).await?;
    check_cancel()?;
    let jar = VDIR.join(folder).join(format!("{folder}.jar"));
    if !jar.exists() {
        take(&plan.version["downloads"]["client"].s("url"), &jar, &lost).await;
    }
    let extra = if plan.custom.is_empty() { None } else { Some(read_json(&VDIR.join(folder).join(format!("{folder}.json"))).ok_or_else(|| Fail::new("Не удалось определить установленную версию"))?) };

    let mut jvm: Vec<String> = vec![
        "-XX:-UseAdaptiveSizePolicy".into(),
        "-XX:-OmitStackTraceInFastThrow".into(),
        "-Dfml.ignorePatchDiscrepancies=true".into(),
        "-Dfml.ignoreInvalidMinecraftCertificates=true".into(),
        format!("-Djava.library.path={}", native.display()),
        format!("-Xmx{}G", plan.ram),
        "-Xms1G".into(),
        "-XX:HeapDumpPath=MojangTricksIntelDriversForPerformance_javaw.exe_minecraft.exe.heapdump".into(),
    ];
    jvm.extend(plan.jvm.iter().cloned());
    let id = plan.version.s("id");
    if let Some(m) = rx!(r"^1\.(\d+)(?:\.(\d+))?").captures(&id) {
        let minor: i64 = m[1].parse().unwrap_or(0);
        if minor == 17 || minor == 18 && m.get(2).is_none() {
            jvm.push("-Dlog4j2.formatMsgNoLookups=true".into());
        }
        let set = match minor {
            12..=16 => Some(("02937d122c86ce73319ef9975b58896fc1b491d1", "log4j2_112-116.xml")),
            7..=11 => Some(("dd2b723346a8dcd48e7f4d245f6bf09e98db9696", "log4j2_17-111.xml")),
            _ => None,
        };
        if let Some((sum, name)) = set.filter(|_| !jvm.iter().any(|a| a.contains("Dlog4j.configurationFile"))) {
            let file = plan.home.join(name);
            if !file.exists() {
                take(&format!("https://launcher.mojang.com/v1/objects/{sum}/{name}"), &file, &lost).await;
            }
            jvm.push(format!("-Dlog4j.configurationFile={name}"));
        }
    }

    let own = extra.as_ref().map(|e| e.list("libraries")).unwrap_or_default();
    let mut paths = if own.is_empty() { Vec::new() } else { libraries(&own, "classes-custom", show, &lost).await };
    check_cancel()?;
    let kind = |lib: &Value| lib.s("name").split(':').nth(1).unwrap_or("").to_string();
    let replaced: HashSet<String> = own.iter().map(kind).collect();
    let usual: Vec<Value> = plan.version.list("libraries").into_iter().filter(|lib| lib["downloads"].has("artifact") && !replaced.contains(&kind(lib))).collect();
    for file in libraries(&usual, "classes", show, &lost).await {
        if !paths.contains(&file) {
            paths.push(file);
        }
    }
    check_cancel()?;
    lost.lock().check(None)?;
    assets(plan, folder, show).await?;
    let legacy = matches!(plan.version["assets"].as_str(), Some("legacy") | Some("pre-1.6"));
    if legacy {
        let name = folder.clone();
        blocking(move || old_assets(&name)).await?;
    }

    let look = |key: &str| extra.as_ref().map(|e| &e[key]).filter(|x| !x.is_null()).unwrap_or(&plan.version[key]).clone();
    let split = |v: &Value| -> Vec<Value> { text_of(v).split(' ').map(|x| json!(x)).collect() };
    let old_words = look("minecraftArguments");
    let mut words = if text_of(&old_words).is_empty() { look("arguments").list("game") } else { split(&old_words) };
    if words.len() < if legacy { 5 } else { 11 } {
        words.extend(if plan.version.has("minecraftArguments") { split(&plan.version["minecraftArguments"]) } else { plan.version["arguments"].list("game") });
    }
    let store = if legacy { ROOT.join("resources") } else { ROOT.join("assets") };
    let auth = &plan.auth;
    let field = |word: &str| -> Option<String> {
        Some(match word {
            "${auth_access_token}" | "${auth_session}" => auth.token.clone(),
            "${auth_player_name}" => auth.name.clone(),
            "${auth_uuid}" => auth.uuid.clone(),
            "${auth_xuid}" => if auth.xuid.is_empty() { auth.token.clone() } else { auth.xuid.clone() },
            "${user_properties}" => "{}".into(),
            "${user_type}" => auth.kind.clone(),
            "${version_name}" => plan.mc.clone(),
            "${assets_index_name}" => folder.clone(),
            "${game_directory}" => show_path(&plan.home),
            "${assets_root}" | "${game_assets}" => show_path(&store),
            "${version_type}" => plan.kind.clone(),
            "${clientid}" => if auth.client.is_empty() { auth.token.clone() } else { auth.client.clone() },
            "${resolution_width}" => plan.size.map(|s| s.0).unwrap_or(856).to_string(),
            "${resolution_height}" => plan.size.map(|s| s.1).unwrap_or(482).to_string(),
            _ => return None,
        })
    };
    let mut game: Vec<String> = Vec::new();
    for word in &words {
        match word {
            Value::String(word) => game.push(field(word).unwrap_or_else(|| word.clone())),
            Value::Object(_) if !word.has("rules") => match &word["value"] {
                Value::Array(list) => game.extend(list.iter().map(text_of).map(|x| field(&x).unwrap_or(x))),
                other => game.push(text_of(other)),
            },
            _ => {}
        }
    }
    game.extend(plan.join.iter().filter(|_| plan.join.first().map(|x| x == "--server").unwrap_or(false)).cloned());
    match plan.size {
        Some((w, h)) => game.extend(["--width".into(), w.to_string(), "--height".into(), h.to_string()]),
        None => game.push("--fullscreen".into()),
    }
    if plan.join.first().map(|x| x != "--server").unwrap_or(false) {
        game.extend(plan.join.iter().cloned());
    }

    let mut path: Vec<String> = paths.iter().map(|p| show_path(p)).collect();
    path.push(show_path(&jar));
    let mut args = jvm;
    args.push("-cp".into());
    args.push(path.join(";"));
    args.push(text_of(&look("mainClass")));
    args.extend(game);
    Ok(args)
}

pub async fn version_json_for(mc: &str, custom: &str) -> Res<Value> {
    let file = VDIR.join(if custom.is_empty() { mc } else { custom }).join(format!("{mc}.json"));
    if let Some(saved) = read_json(&file).filter(|v| v.has("id") && v.has("assetIndex")) {
        return Ok(saved);
    }
    let Some(info) = version_info(mc).await? else { return fail(format!("Версия Minecraft {mc} не найдена")) };
    let json = get_json(&info.s("url")).await?;
    std::fs::create_dir_all(file.parent().unwrap())?;
    write_json(&file, &json)?;
    Ok(json)
}

pub fn version_jvm_args(json: &Value, values: &HashMap<&str, String>) -> Vec<String> {
    let mut out = Vec::new();
    for item in json["arguments"].list("jvm") {
        if !item.is_string() {
            let mut fits = false;
            for rule in item.list("rules") {
                let os = &rule["os"];
                let matches = (!os.has("name") || os["name"] == "windows") && (!os.has("arch") || os["arch"] == "x64") && !os.has("version") && !rule.has("features");
                if matches {
                    fits = rule["action"] == "allow";
                }
            }
            if !fits {
                continue;
            }
        }
        let words = match &item {
            Value::String(s) => vec![s.clone()],
            other => match &other["value"] {
                Value::Array(list) => list.iter().map(text_of).collect(),
                one => vec![text_of(one)],
            },
        };
        for word in words {
            if word == "-cp" || word == "${classpath}" || rx!(r"^-D(java\.library\.path|minecraft\.launcher)|HeapDumpPath").is_match(&word) {
                continue;
            }
            out.push(
                rx!(r"\$\{(\w+)\}")
                    .replace_all(&word, |m: &regex::Captures| values.get(&m[1]).cloned().unwrap_or_else(|| m[0].to_string()))
                    .into_owned(),
            );
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_uuid_as_before() {
        assert_eq!(offline_uuid("Tester"), {
            use md5::Digest;
            let mut h = md5::Md5::new();
            h.update(unhex("6ba7b8109dad11d180b400c04fd430c8"));
            h.update(b"Tester");
            let mut b = h.finalize().to_vec();
            b[6] = b[6] & 15 | 48;
            b[8] = b[8] & 63 | 128;
            dashed(&hex(&b))
        });
        assert_eq!(&offline_uuid("Osy")[14..15], "3");
    }

    #[test]
    fn natives_once() {
        let lib = |path: &str, os: &str| json!({ "downloads": { "classifiers": { os: { "path": path } } } });
        let off = json!({ "rules": [{ "action": "allow", "os": { "name": "osx" } }], "downloads": { "classifiers": { "natives-windows": { "path": "a/old.jar" } } } });
        let version = json!({ "libraries": [lib("a/x.jar", "natives-windows"), lib("a/x.jar", "natives-windows"), off, lib("a/y.jar", "natives-windows"), lib("a/z.jar", "natives-osx"), { "name": "обычная" }] });
        assert_eq!(native_files(&version).len(), 2);
        assert!(carries_natives("c0.30_01c") && carries_natives("1.5.2") && !carries_natives("1.20.1"));
    }

    #[test]
    fn library_rules() {
        assert!(!skip(&json!({ "name": "a:b:1" })));
        assert!(skip(&json!({ "rules": [{ "action": "allow", "os": { "name": "osx" } }] })));
        assert!(!skip(&json!({ "rules": [{ "action": "allow", "os": { "name": "windows" } }] })));
        assert!(!skip(&json!({ "rules": [{ "action": "allow" }, { "action": "disallow", "os": { "name": "osx" } }] })));
    }

    #[test]
    fn jvm_words() {
        let json = json!({ "arguments": { "jvm": [
            { "rules": [{ "action": "allow", "os": { "name": "osx" } }], "value": ["-XstartOnFirstThread"] },
            { "rules": [{ "action": "allow", "os": { "name": "windows" } }], "value": "-Dw=1" },
            "-Djava.library.path=${natives_directory}", "-cp", "${classpath}", "-DlibraryDirectory=${library_directory}"
        ] } });
        let values = HashMap::from([("library_directory", "L".to_string())]);
        assert_eq!(version_jvm_args(&json, &values), vec!["-Dw=1", "-DlibraryDirectory=L"]);
    }
}
