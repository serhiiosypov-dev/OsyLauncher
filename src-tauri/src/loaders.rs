use crate::archive::Zip;
use crate::base::*;
use crate::minecraft::version_json_for;
use crate::net::*;
use crate::rx;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::cmp::Ordering;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

const DAY: i64 = 86_400_000;

pub fn loader_name(loader: &str) -> &'static str {
    match loader {
        "fabric" => "Fabric",
        "quilt" => "Quilt",
        "forge" => "Forge",
        "neoforge" => "NeoForge",
        _ => "Vanilla",
    }
}

fn light(loader: &str) -> bool {
    loader == "fabric" || loader == "quilt"
}

pub fn loader_key(mc: &str, loader: &str, wanted: &str) -> String {
    if wanted.is_empty() {
        format!("{loader}-{mc}")
    } else {
        format!("{loader}-{mc}-{wanted}")
    }
}

fn described(id: &str, mc: &str) -> Option<Value> {
    read_json(&VDIR.join(id).join(format!("{id}.json"))).filter(|j| j.has("id") && (!j.has("inheritsFrom") || j["inheritsFrom"] == mc))
}

fn ready(id: &str, mc: &str) -> bool {
    if id.is_empty() {
        return false;
    }
    let Some(json) = described(id, mc) else { return false };
    let mut own = vec![json.s("osyFile")];
    own.extend(json.strings("osyFiles"));
    own.extend(json.list("libraries").iter().map(|l| &l["downloads"]["artifact"]).filter(|a| a.is_object() && a.s("url").is_empty()).map(|a| a.s("path")));
    own.iter().all(|f| f.is_empty() || LIBS.join(f.replace('/', "\\")).exists())
}

pub fn loader_of(p: &Profile) -> String {
    if p.vanilla() {
        return String::new();
    }
    if !p.loader_version.is_empty() {
        return with(|c| c.loader(&loader_key(&p.mc, &p.loader, &p.loader_version)));
    }
    if !p.loader_id.is_empty() {
        return p.loader_id.clone();
    }
    if p.launches > 0 {
        return with(|c| c.loader(&loader_key(&p.mc, &p.loader, "")));
    }
    String::new()
}

pub fn loader_version_of(mc: &str, loader: &str, id: &str) -> String {
    let own = regex::escape(mc);
    let pattern = if light(loader) {
        format!("(?i)^{loader}-loader-(.+)-{own}$")
    } else if loader == "neoforge" {
        r"(?i)^(?:neoforge|1\.20\.1-forge)-([\w.+-]+)$".into()
    } else {
        format!(r"(?i)^{own}-forge-?(?:{own}-)?(\d[\d.]*)")
    };
    re(&pattern).captures(id).map(|m| m[1].to_string()).unwrap_or_default()
}

pub fn loader_now(p: &Profile) -> String {
    if p.vanilla() {
        return String::new();
    }
    let found = loader_version_of(&p.mc, &p.loader, &loader_of(p));
    if found.is_empty() {
        p.loader_version.clone()
    } else {
        found
    }
}

pub fn compare(a: &str, b: &str) -> Ordering {
    let parts = |v: &str| -> Vec<i64> {
        v.split(['-', '+']).next().unwrap_or("").split('.').map(|n| n.chars().take_while(|c| c.is_ascii_digit()).collect::<String>().parse().unwrap_or(0)).collect()
    };
    let (x, y) = (parts(a), parts(b));
    for i in 0..x.len().max(y.len()) {
        let order = x.get(i).unwrap_or(&0).cmp(y.get(i).unwrap_or(&0));
        if order != Ordering::Equal {
            return order;
        }
    }
    Ordering::Equal
}

pub fn loaders_for(loader: &str, mc: &str) -> Vec<String> {
    match loader {
        "quilt" => vec!["quilt".into(), "fabric".into()],
        "neoforge" if mc == "1.20.1" => vec!["neoforge".into(), "forge".into()],
        other => vec![other.into()],
    }
}

pub fn refuse(mc: &str, loader: &str) -> Res<()> {
    if loader == "forge" && rx!(r"^1\.[0-5](\.|$)").is_match(mc) {
        return fail(format!("Forge для Minecraft {mc} больше не скачать: нужные файлы убрали с его сайта. Выберите 1.6 или новее."));
    }
    Ok(())
}

fn meta_base(loader: &str) -> &'static str {
    if loader == "fabric" {
        "https://meta.fabricmc.net/v2"
    } else {
        "https://meta.quiltmc.org/v3"
    }
}

fn meta_of(mc: &str, loader: &str) -> String {
    format!("{}/versions/loader/{}", meta_base(loader), enc(mc))
}

pub fn absent(mc: &str, loader: &str) -> Fail {
    let name = loader_name(loader);
    Fail::new(if light(loader) { format!("{name} пока не поддерживает Minecraft {mc}. Выберите другой загрузчик или версию.") } else { format!("{name} для {mc} не найден") })
}

const PROMOS: &str = "https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json";

fn neo_list(mc: &str) -> String {
    format!("https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/{}", if mc == "1.20.1" { "forge" } else { "neoforge" })
}

fn neo_for(mc: &str, all: &Value) -> Vec<String> {
    let old = mc == "1.20.1";
    let parts: Vec<&str> = mc.split('.').collect();
    let part = |i: usize| parts.get(i).copied().unwrap_or(if i == 2 { "0" } else { "" });
    let prefix = if old {
        "1.20.1-".to_string()
    } else if part(0).parse::<i64>().unwrap_or(0) >= 25 {
        format!("{}.{}.{}.", part(0), part(1), part(2))
    } else {
        format!("{}.{}.", part(1), part(2))
    };
    let mut out: Vec<String> = all.strings("versions").into_iter().filter(|v| v.starts_with(&prefix)).map(|v| if old { v[prefix.len()..].to_string() } else { v }).collect();
    out.sort_by(|a, b| compare(a, b));
    out
}

static LISTS: LazyLock<Mutex<HashMap<String, (i64, Value)>>> = LazyLock::new(Default::default);

async fn listed(url: &str, sound: impl Fn(&Value) -> bool) -> Res<Value> {
    if let Some((at, value)) = LISTS.lock().get(url) {
        if now() - at < 1_800_000 {
            return Ok(value.clone());
        }
    }
    let value = match get_json(url).await {
        Err(error) if url.contains("/versions/loader/") && (error.status == 400 || error.status == 404) => json!([]),
        other => other?,
    };
    if !sound(&value) {
        return fail("Список загрузчиков не прочитался");
    }
    LISTS.lock().insert(url.into(), (now(), value.clone()));
    Ok(value)
}

pub async fn fits(mc: &str, loader: &str) -> Option<bool> {
    if loader == "vanilla" {
        return Some(true);
    }
    if refuse(mc, loader).is_err() {
        return Some(false);
    }
    let work = async {
        if loader == "forge" {
            let promos = listed(PROMOS, |v| v["promos"].is_object()).await?["promos"].clone();
            return Ok(promos.has(&format!("{mc}-latest")) || promos.has(&format!("{mc}-recommended")));
        }
        if loader == "neoforge" {
            return Ok(!neo_for(mc, &listed(&neo_list(mc), |v| v["versions"].is_array()).await?).is_empty());
        }
        let games = listed(&format!("{}/versions/game", meta_base(loader)), Value::is_array).await?;
        if games.as_array().map(|all| all.iter().any(|x| x["version"] == mc)).unwrap_or(false) {
            return Ok(true);
        }
        Ok::<bool, Fail>(listed(&meta_of(mc, loader), |_| true).await?.as_array().map(|x| !x.is_empty()).unwrap_or(false))
    };
    work.await.ok()
}

pub async fn pick(mc: &str, loader: &str, wanted: &str, latest: bool) -> Res<String> {
    if light(loader) {
        let list = match get_json(&meta_of(mc, loader)).await {
            Err(error) if error.status == 400 || error.status == 404 => json!([]),
            other => other?,
        };
        let list: Vec<Value> = list.as_array().cloned().unwrap_or_default().into_iter().map(|x| x["loader"].clone()).collect();
        let found = list.iter().find(|l| l["version"] == wanted).or_else(|| list.iter().find(|l| l.b("stable"))).or_else(|| list.iter().find(|l| !l.s("version").contains('-'))).or(list.first());
        return found.map(|l| l.s("version")).ok_or_else(|| absent(mc, loader));
    }
    refuse(mc, loader)?;
    if !wanted.is_empty() {
        return Ok(wanted.into());
    }
    if loader == "forge" {
        let promos = get_json(PROMOS).await?["promos"].clone();
        let kinds = if latest { ["latest", "recommended"] } else { ["recommended", "latest"] };
        return kinds.iter().map(|k| promos.s(&format!("{mc}-{k}"))).find(|v| !v.is_empty()).ok_or_else(|| absent(mc, loader));
    }
    let all = neo_for(mc, &get_json(&neo_list(mc)).await?);
    all.iter().rfind(|v| !v.contains("beta")).or(all.last()).cloned().ok_or_else(|| absent(mc, loader))
}

async fn put_light(mc: &str, loader: &str, version: &str) -> Res<String> {
    let id = format!("{loader}-loader-{version}-{mc}");
    let json = get_json(&format!("{}/{version}/profile/json", meta_of(mc, loader))).await?;
    std::fs::create_dir_all(VDIR.join(&id))?;
    write_json(&VDIR.join(&id).join(format!("{id}.json")), &json)?;
    Ok(id)
}

async fn installer_url(mc: &str, loader: &str, version: &str) -> String {
    if loader == "neoforge" {
        return if mc == "1.20.1" {
            format!("https://maven.neoforged.net/releases/net/neoforged/forge/{mc}-{version}/forge-{mc}-{version}-installer.jar")
        } else {
            format!("https://maven.neoforged.net/releases/net/neoforged/neoforge/{version}/neoforge-{version}-installer.jar")
        };
    }
    let mut full = format!("{mc}-{version}");
    if mc.split('.').nth(1).and_then(|n| n.parse::<i64>().ok()).unwrap_or(99) < 12 {
        let names = get_json("https://files.minecraftforge.net/net/minecraftforge/forge/maven-metadata.json").await.map(|x| x.strings(mc)).unwrap_or_default();
        let tail = format!("{full}-");
        full = names.iter().find(|n| **n == full).or_else(|| names.iter().find(|n| n.starts_with(&tail))).cloned().unwrap_or(full);
    }
    format!("https://maven.minecraftforge.net/net/minecraftforge/forge/{full}/forge-{full}-installer.jar")
}

pub fn maven_path(name: &str) -> String {
    let (coords, kind) = name.split_once('@').unwrap_or((name, "jar"));
    let parts: Vec<&str> = coords.split(':').collect();
    let part = |i: usize| parts.get(i).copied().unwrap_or("");
    let tail = if part(3).is_empty() { String::new() } else { format!("-{}", part(3)) };
    format!("{}/{}/{}/{}-{}{tail}.{kind}", part(0).replace('.', "/"), part(1), part(2), part(1), part(2))
}

fn for_windows(rules: &Value) -> bool {
    match rules.as_array() {
        None => true,
        Some(rules) => rules.iter().fold(false, |allowed, rule| if !rule.has("os") || rule["os"]["name"] == "windows" { rule["action"] == "allow" } else { allowed }),
    }
}

const TORN: &str = "Установщик Forge повреждён. Повторите запуск.";

async fn unpack_old(mc: &str, profile: &Value, jar: &Path) -> Res<String> {
    let (install, about) = (&profile["install"], &profile["versionInfo"]);
    let id = if about.s("id").is_empty() { install.s("target") } else { about.s("id") };
    let own = maven_path(&install.s("path"));
    if !rx!(r"^[\w.+-]{1,120}$").is_match(&id) || own.split('/').any(|p| p == "..") {
        return fail(TORN);
    }
    let (from, name) = (jar.to_path_buf(), install.s("filePath"));
    let body = blocking(move || Zip::open(&from)?.read(&name, 96 << 20).ok_or_else(|| Fail::new(TORN))).await?;
    put_file(&LIBS.join(own.replace('/', "\\")), &body)?;
    let wanted: Vec<Value> = about.list("libraries").into_iter().filter(|l| l["name"] != install["path"] && !l.has("natives") && l["clientreq"] != false && for_windows(&l["rules"])).collect();
    let (total, tally) = (wanted.len(), Tally::new());
    let ready: Mutex<Vec<(usize, Value)>> = Mutex::new(Vec::new());
    let failed: Mutex<Option<Fail>> = Mutex::new(None);
    each(wanted, 6, |i, lib| {
        let (ready, failed, tally) = (&ready, &failed, &tally);
        async move {
            if failed.lock().is_some() {
                return;
            }
            let (name, file) = (lib.s("name"), maven_path(&lib.s("name")));
            let mut sites = vec!["https://maven.minecraftforge.net/", "https://libraries.minecraft.net/", "https://repo1.maven.org/maven2/"];
            if lib.s("url").is_empty() {
                sites.insert(0, "https://libraries.minecraft.net/");
            }
            let place = LIBS.join(file.replace('/', "\\"));
            let mut from = sites[0];
            if !place.exists() {
                for (n, site) in sites.iter().enumerate() {
                    match download(&format!("{site}{file}"), &place, None, None, 4).await {
                        Ok(_) => {
                            from = site;
                            break;
                        }
                        Err(error) if error.status == 404 && n + 1 < sites.len() => {}
                        Err(error) => {
                            failed.lock().get_or_insert(error);
                            return;
                        }
                    }
                }
            }
            ready.lock().push((i, json!({ "name": name, "downloads": { "artifact": { "path": file, "url": format!("{from}{file}") } } })));
            progress(tally.next() * 100 / total.max(1) as i64, "Установка forge");
        }
    })
    .await;
    if let Some(error) = failed.into_inner() {
        return Err(error);
    }
    let mut ready = ready.into_inner();
    ready.sort_by_key(|x| x.0);
    let mut libraries = vec![json!({ "name": install["path"], "downloads": { "artifact": { "path": own, "url": "" } } })];
    libraries.extend(ready.into_iter().map(|x| x.1));
    let mut json = about.clone();
    json["id"] = json!(id);
    json["inheritsFrom"] = json!(mc);
    json["osyFile"] = json!(own);
    json["libraries"] = Value::Array(libraries);
    put_file(&VDIR.join(&id).join(format!("{id}.json")), serde_json::to_string_pretty(&json)?.as_bytes())?;
    Ok(id)
}

struct Item {
    file: PathBuf,
    url: String,
    sha1: String,
    size: u64,
}

async fn fetch_ahead(mc: &str, loader: &str, libraries: &[Value]) -> Res<()> {
    let mut wanted: Vec<Item> = Vec::new();
    let mut add = |file: PathBuf, item: &Value| {
        if !wanted.iter().any(|w| w.file == file) {
            wanted.push(Item { file, url: item.s("url"), sha1: item.s("sha1"), size: item.i("size").max(0) as u64 });
        }
    };
    let client = version_json_for(mc, "").await?["downloads"]["client"].clone();
    if client.has("url") {
        add(VDIR.join(mc).join(format!("{mc}.jar")), &client);
    }
    for lib in libraries {
        let item = &lib["downloads"]["artifact"];
        let file = LIBS.join(item.s("path").replace('/', "\\"));
        if !item.s("url").is_empty() && !item.s("path").is_empty() && inside(&file, &LIBS) {
            add(file, item);
        }
    }
    wanted.sort_by_key(|w| std::cmp::Reverse(w.size));
    let total = wanted.iter().map(|w| w.size).sum::<u64>().max(1);
    let (sums, shown) = (Sums::new(), Mutex::new(-1i64));
    let failed: Mutex<Option<Fail>> = Mutex::new(None);
    let show = |key: &str, size: u64| {
        let pct = (sums.put(key, size) * 100 / total).min(99) as i64;
        let mut shown = shown.lock();
        if pct > *shown {
            *shown = pct;
            progress(pct, &format!("Установка {loader}"));
        }
    };
    each(wanted, 6, |_, item| {
        let (show, failed) = (&show, &failed);
        async move {
            if failed.lock().is_some() || cancelled_now() {
                return;
            }
            let key = show_path(&item.file);
            let sound = || async { item.sha1.is_empty() || hash_file(&item.file, "sha1").await.map(|s| s == item.sha1).unwrap_or(false) };
            let work = async {
                if !item.file.exists() || !sound().await {
                    let meter = |s: Stats| show(&key, s.received);
                    download(&item.url, &item.file, None, Some(&meter), 4).await?;
                    if !sound().await {
                        remove(&item.file);
                        return fail(format!("Контрольная сумма файла не совпала: {}", file_name(&item.file)));
                    }
                }
                show(&key, item.size);
                Ok(())
            };
            if let Err(error) = work.await {
                if error.status != 404 {
                    failed.lock().get_or_insert(error);
                }
            }
        }
    })
    .await;
    check_cancel()?;
    match failed.into_inner() {
        Some(error) => Err(error),
        None => Ok(()),
    }
}

async fn tunnel(mut socket: TcpStream) -> std::io::Result<()> {
    let mut head = Vec::new();
    let mut chunk = [0u8; 2048];
    let end = loop {
        let size = socket.read(&mut chunk).await?;
        if size == 0 || head.len() > 16384 {
            return Ok(());
        }
        head.extend_from_slice(&chunk[..size]);
        if let Some(at) = head.windows(4).position(|w| w == b"\r\n\r\n") {
            break at + 4;
        }
    };
    let first = String::from_utf8_lossy(&head).lines().next().unwrap_or("").to_string();
    let place = rx!(r"^CONNECT ([\w.-]+):443 ").captures(&first).map(|m| m[1].to_string());
    let sites = rx!(r"(?i)(^|\.)(mojang\.com|minecraft\.net|minecraftforge\.net|neoforged\.net|creeperhost\.net)$");
    let Some(host) = place.filter(|h| sites.is_match(h)) else {
        return socket.write_all(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
    };
    let mut site = TcpStream::connect((host.as_str(), 443)).await?;
    socket.write_all(b"HTTP/1.1 200 OK\r\n\r\n").await?;
    if head.len() > end {
        site.write_all(&head[end..]).await?;
    }
    tokio::io::copy_bidirectional(&mut socket, &mut site).await.map(|_| ())
}

async fn install_once(loader: &str, jar: &Path, java: &str, extra: &[String]) -> Res<()> {
    let mut command = tokio::process::Command::new(java);
    command.args(extra).arg("-jar").arg(jar).arg("--installClient").arg(&*ROOT).current_dir(jar.parent().unwrap()).creation_flags(0x0800_0000).kill_on_drop(true);
    let token = job();
    let done = tokio::select! {
        _ = token.cancelled() => return Err(Fail::cancelled("Запуск отменён")),
        done = tokio::time::timeout(Duration::from_secs(15 * 60), command.output()) => done,
    };
    let (text, code) = match done {
        Ok(Ok(out)) if out.status.success() => return Ok(()),
        Ok(Ok(out)) => (format!("{}\n{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr)), out.status.code().unwrap_or(-1).to_string()),
        Ok(Err(error)) => (error.to_string(), io_code(&error).into()),
        Err(_) => (String::new(), "слишком долго".into()),
    };
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    note(&format!("Установщик {loader} остановился ({code}):\n{}", lines[lines.len().saturating_sub(40)..].join("\n")));
    let said = lines.iter().rfind(|l| rx!(r"(?i)exception|error|fail|unable").is_match(l) && !rx!(r"^\s+at |There was an error during installation").is_match(l));
    let reason = said.or(lines.last()).copied().unwrap_or(&code);
    let silent = rx!(r"(?i)ConnectException|SocketException|SocketTimeout|UnknownHost|NoRouteToHost|SSL\w*Exception|Failed to (?:establish|download)").is_match(&lines.join("\n"));
    Err(Fail { offline: silent, ..Fail::new(format!("Установщик {loader} не справился: {}", cut(reason.trim(), 200))) })
}

async fn run_installer(loader: &str, jar: &Path, java: &str) -> Res<()> {
    if install_once(loader, jar, java, &[]).await.is_ok() {
        return Ok(());
    }
    check_cancel()?;
    match install_once(loader, jar, java, &["-Djava.net.useSystemProxies=true".into(), "-Djavax.net.ssl.trustStoreType=WINDOWS-ROOT".into()]).await {
        Ok(()) => return Ok(()),
        Err(error) => {
            check_cancel()?;
            if !error.offline {
                return Err(error);
            }
        }
    }
    let server = TcpListener::bind(("127.0.0.1", 0)).await?;
    let port = server.local_addr()?.port();
    let doors = tokio_util::sync::CancellationToken::new();
    let _shut = doors.clone().drop_guard();
    let gate = doors.clone();
    tokio::spawn(async move {
        loop {
            let socket = tokio::select! { _ = gate.cancelled() => return, got = server.accept() => got };
            if let Ok((socket, _)) = socket {
                let gate = gate.clone();
                tokio::spawn(async move { tokio::select! { _ = gate.cancelled() => {}, _ = tunnel(socket) => {} } });
            }
        }
    });
    let extra: Vec<String> = ["http", "https"].iter().flat_map(|k| [format!("-D{k}.proxyHost=127.0.0.1"), format!("-D{k}.proxyPort={port}")]).collect();
    install_once(loader, jar, java, &extra).await
}

async fn put_forge(mc: &str, loader: &str, version: &str, java: &str) -> Res<String> {
    let url = installer_url(mc, loader, version).await;
    let jar = ROOT.join("installers").join(base_name(&url));
    if !jar.exists() {
        send("log", json!(format!("Скачиваю установщик {loader}…")));
        grab(&url, &jar, &file_name(&jar)).await.map_err(|e| if e.status == 404 { Fail::new(format!("{} для {mc} не найден", loader_name(loader))) } else { e })?;
    }
    let profiles = ROOT.join("launcher_profiles.json");
    if !profiles.exists() {
        std::fs::write(&profiles, "{\"profiles\":{}}")?;
    }
    send("log", json!(format!("Устанавливаю {loader}…")));
    progress(-1, &format!("Установка {loader}"));
    let mut missed: Option<Fail> = None;
    let work = async {
        let from = jar.clone();
        let (profile, about) = blocking(move || {
            let mut zip = Zip::open(&from).map_err(|_| Fail::new(TORN))?;
            let profile: Value = zip.read("install_profile.json", 16 << 20).and_then(|b| serde_json::from_slice(&b).ok()).ok_or_else(|| Fail::new(TORN))?;
            let name = if profile.has("json") { profile.s("json") } else { "version.json".into() };
            let about: Value = zip.read(name.trim_start_matches('/'), 16 << 20).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
            Ok((profile, about))
        })
        .await?;
        if profile.has("versionInfo") {
            return unpack_old(mc, &profile, &jar).await.map(Some);
        }
        let libraries: Vec<Value> = about.list("libraries").into_iter().chain(profile.list("libraries")).collect();
        if let Err(error) = fetch_ahead(mc, loader, &libraries).await {
            check_cancel()?;
            note(&format!("Файлы для установщика {loader} скачаны не все: {}", error.text));
            missed = Some(error);
        }
        progress(-1, &format!("Установка {loader}"));
        run_installer(loader, &jar, java).await?;
        let id = profile.s("version");
        if let Some(mut json) = described(&id, mc).filter(|_| !id.is_empty()) {
            let made: Vec<String> = profile["data"]
                .as_object()
                .into_iter()
                .flatten()
                .filter_map(|(_, x)| rx!(r"^\[([^\]]+)\]$").captures(&x.s("client")).map(|m| maven_path(&m[1])))
                .filter(|f| f.ends_with(".jar") && LIBS.join(f.replace('/', "\\")).exists())
                .collect();
            if !made.is_empty() {
                json["osyFiles"] = json!(made);
                write_json(&VDIR.join(&id).join(format!("{id}.json")), &json)?;
            }
            if ready(&id, mc) {
                return Ok(Some(id));
            }
        }
        Ok(None)
    };
    match work.await {
        Ok(Some(id)) => return Ok(id),
        Ok(None) => {}
        Err(error) => {
            check_cancel()?;
            remove(&jar);
            return Err(if error.offline { missed.unwrap_or(error) } else { error });
        }
    }
    let mut found: Vec<String> = folders(&VDIR)
        .into_iter()
        .filter(|d| {
            let Some(json) = read_json(&VDIR.join(d).join(format!("{d}.json"))) else { return false };
            let neo = format!("{d}{}", json["libraries"]).to_lowercase().contains("neoforge");
            json["inheritsFrom"] == mc && if loader == "neoforge" { neo } else { d.to_lowercase().contains("forge") && !neo }
        })
        .collect();
    found.sort_by_key(|d| (!d.ends_with(version), std::cmp::Reverse(mtime(&VDIR.join(d)))));
    found.into_iter().next().ok_or_else(|| Fail::new("Не удалось определить установленную версию"))
}

async fn put(mc: &str, loader: &str, version: &str, java: &str) -> Res<String> {
    let exact = loader_key(mc, loader, version);
    let mut known = vec![with(|c| c.loader(&exact))];
    let near = loader_key(mc, loader, "");
    with(|c| known.extend(c.loaders.iter().filter(|(k, id)| k.starts_with(&near) && loader_version_of(mc, loader, &text_of(id)) == version).map(|(_, id)| text_of(id))));
    let id = match known.into_iter().find(|id| !id.is_empty() && id != mc && ready(id, mc)) {
        Some(id) => id,
        None if light(loader) => put_light(mc, loader, version).await?,
        None => put_forge(mc, loader, version, java).await?,
    };
    edit(|c| c.loaders.insert(exact, json!(id)));
    Ok(id)
}

pub async fn install(id: &str, java: &str, update: bool) -> Res<String> {
    let p = need(id)?;
    let (mc, loader) = (p.mc.clone(), p.loader.clone());
    let key = loader_key(&mc, &loader, &p.loader_version);
    let of = loader_of(&p);
    let have = if ready(&of, &mc) { of.clone() } else { String::new() };
    let keep = |found: String| {
        if p.loader_version.is_empty() && p.loader_id != found {
            edit_prof(id, |p| p.loader_id = found.clone());
            save();
        }
        found
    };
    let may_refresh = p.loader_version.is_empty() && light(&loader) && now() - p.loader_at >= DAY;
    if !have.is_empty() && !update && !may_refresh {
        return Ok(keep(have));
    }
    let work = async {
        let same = if !light(&loader) && !of.is_empty() && described(&of, &mc).is_some() { loader_version_of(&mc, &loader, &of) } else { String::new() };
        let wanted = if update { "" } else if p.loader_version.is_empty() { &same } else { &p.loader_version };
        let asking = pick(&mc, &loader, wanted, update);
        let version = if !have.is_empty() && !update { tokio::time::timeout(Duration::from_secs(6), asking).await.unwrap_or_else(|_| fail("нет ответа"))? } else { asking.await? };
        if !have.is_empty() && compare(&version, &loader_version_of(&mc, &loader, &have)) != Ordering::Greater {
            edit_prof(id, |p| p.loader_at = now());
            save();
            return Ok(keep(have.clone()));
        }
        let found = put(&mc, &loader, &version, java).await?;
        if !(update && !p.loader_version.is_empty()) {
            edit(|c| c.loaders.insert(key.clone(), json!(found)));
        }
        edit_prof(id, |p| {
            if update && !p.loader_version.is_empty() {
                p.loader_version = version.clone();
            }
            if p.loader_version.is_empty() {
                p.loader_id = found.clone();
            }
            p.loader_at = now();
        });
        save();
        Ok(found)
    };
    match work.await {
        Ok(found) => Ok(found),
        Err(error) => {
            check_cancel()?;
            let mut spare = have.clone();
            if spare.is_empty() && p.loader_version.is_empty() {
                let known = with(|c| c.loader(&key));
                if ready(&known, &mc) {
                    spare = known;
                }
            }
            if update || spare.is_empty() || spare == mc {
                return Err(error);
            }
            if !have.is_empty() {
                edit_prof(id, |p| p.loader_at = now() - DAY + 3_600_000);
                save();
            }
            note(&format!("Загрузчик оставлен прежний ({spare}): {}", error.text));
            Ok(spare)
        }
    }
}

pub fn needs_java_fix(mc: &str, version: &str) -> bool {
    let between = |from: &str, to: &str| compare(version, from) != Ordering::Less && compare(version, to) == Ordering::Less;
    rx!(r"^1\.[67](\.|$)").is_match(mc) && (between("9.11.1", "9.11.1.1345") || between("10", "10.13.1"))
}

pub async fn java_fix(p: &Profile) -> Res<()> {
    if p.loader != "forge" || !needs_java_fix(&p.mc, &loader_now(p)) {
        return Ok(());
    }
    let mods = p.dir().join("mods");
    std::fs::create_dir_all(&mods)?;
    if names(&mods).iter().any(|n| rx!(r"(?i)^legacyjavafixer.*\.jar$").is_match(n)) {
        return Ok(());
    }
    let name = "legacyjavafixer-1.0.jar";
    let got = fetch_checked("https://maven.minecraftforge.net/net/minecraftforge/lex/legacyjavafixer/1.0/legacyjavafixer-1.0.jar", "a11b502bef19f49bfc199722b94da5f3d7b470a8", Some(name), name, None).await?;
    std::fs::copy(got, mods.join(name))?;
    Ok(())
}

pub fn start() {
    let mut changed = false;
    for p in profiles() {
        if p.launches > 0 && !p.vanilla() && p.loader_id.is_empty() && p.loader_version.is_empty() {
            let id = loader_of(&p);
            if ready(&id, &p.mc) {
                edit_prof(&p.id, |p| p.loader_id = id);
                changed = true;
            }
        }
    }
    if changed {
        save();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_from_names() {
        assert_eq!(loader_version_of("1.21.1", "fabric", "fabric-loader-0.17.3-1.21.1"), "0.17.3");
        assert_eq!(loader_version_of("1.20.1", "forge", "1.20.1-forge-47.4.0"), "47.4.0");
        assert_eq!(loader_version_of("1.8.9", "forge", "1.8.9-forge1.8.9-11.15.1.2318-1.8.9"), "11.15.1.2318");
        assert_eq!(loader_version_of("1.21.1", "neoforge", "neoforge-21.1.77"), "21.1.77");
    }

    #[test]
    fn compares_by_parts() {
        assert_eq!(compare("0.9", "0.15"), Ordering::Less);
        assert_eq!(compare("1.20", "1.20.0"), Ordering::Equal);
        assert_eq!(compare("47.4.0-beta", "47.3.9"), Ordering::Greater);
    }

    #[test]
    fn maven_names() {
        assert_eq!(maven_path("net.minecraftforge:forge:1.20.1-47.2.0:client"), "net/minecraftforge/forge/1.20.1-47.2.0/forge-1.20.1-47.2.0-client.jar");
        assert_eq!(maven_path("a.b:c:1@zip"), "a/b/c/1/c-1.zip");
    }

    #[test]
    fn neo_numbers() {
        let all = json!({ "versions": ["21.1.5", "21.1.10", "21.0.1", "26.1.0.3", "26.1.0.12-beta"] });
        assert_eq!(neo_for("1.21.1", &all), vec!["21.1.5", "21.1.10"]);
        assert_eq!(neo_for("26.1", &all), vec!["26.1.0.3", "26.1.0.12-beta"]);
    }

    #[test]
    fn old_forge_needs_a_fix() {
        assert!(needs_java_fix("1.7.2", "10.12.2.1161"));
        assert!(needs_java_fix("1.6.4", "9.11.1.965"));
        assert!(!needs_java_fix("1.6.4", "9.11.1.1345"));
        assert!(!needs_java_fix("1.7.10", "10.13.4.1614"));
    }
}
