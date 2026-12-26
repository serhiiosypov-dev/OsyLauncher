use crate::base::*;
use crate::content::{read_manifest, record_of, write_manifest, Manifest};
use crate::mods::{bare, mod_files, print_of};
use crate::net::*;
use crate::profiles::{is_mc, kind_of};
use crate::rx;
use parking_lot::Mutex;
use reqwest::Method;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::net::{IpAddr, SocketAddr};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU16, AtomicU64, Ordering};
use std::sync::{Arc, LazyLock};
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpSocket, TcpStream};
use tokio::sync::{mpsc, watch as watching};
use tokio_util::sync::CancellationToken;

async fn sync_pack(inv: &Value, arg: &Value) -> Res<Profile> {
    let name = inv.s("name");
    progress(-1, &format!("Проверяю сборку {name}…"));
    let key = format!("{}:{name}", inv.s("n"));
    let wanted = arg.s("profileId");
    let list = profiles();
    let found = list.iter().find(|p| !p.friend.is_empty() && p.id == wanted).or_else(|| list.iter().find(|p| p.friend == key)).map(|p| p.id.clone());
    if found.as_ref().map(|id| LIVE.playing(id)).unwrap_or(false) {
        return fail("Сначала закройте Minecraft");
    }
    let id = found.unwrap_or_else(|| {
        let id = format!("f{}", stamp36());
        edit(|c| c.profiles.push(Profile { id: id.clone(), name: format!("{name} ({})", inv.s("n")), friend: key, ..Default::default() }));
        id
    });
    let (friend, build) = (arg.s("friendId"), arg["pack"].s("build"));
    edit_prof(&id, |p| {
        if p.mc != inv.s("mc") || p.loader != inv.s("l") {
            p.forget_loader();
        }
        p.mc = inv.s("mc");
        p.kind = inv.s("t");
        p.loader = inv.s("l");
        if is_sum(&friend, 64) {
            p.friend_id = friend;
        }
        if is_id(&build) {
            p.friend_build = build;
        }
    });
    save();
    with_mods(&id, sync_mods(&id, inv)).await?;
    need(&id)
}

async fn sync_mods(id: &str, inv: &Value) -> Res<()> {
    let p = need(id)?;
    let folder = p.dir().join("mods");
    fs::create_dir_all(&folder)?;
    sweep_mods(&folder);
    let previous = read_manifest(&p);
    let ids = inv.strings("v");
    let versions = if ids.is_empty() { Vec::new() } else { get_json(&format!("https://api.modrinth.com/v2/versions?ids={}", enc(&json!(ids).to_string()))).await?.as_array().cloned().unwrap_or_default() };
    let (mut want, mut book) = (HashSet::new(), Manifest::new());
    let total = versions.len();
    for (i, v) in versions.iter().enumerate() {
        let file = crate::content::main_file(v);
        let (name, sum) = (base_name(&file.s("filename")), file["hashes"].s("sha1"));
        if !name.to_lowercase().ends_with(".jar") || !file.has("url") || sum.is_empty() {
            continue;
        }
        let dest = folder.join(&name);
        want.insert(name.clone());
        progress(((i + 1) * 100 / total) as i64, &format!("Сборка друга · мод {}/{total}: {name}", i + 1));
        if !dest.exists() || hash_file(&dest, "sha1").await? != sum {
            let temp = folder.join(format!(".osy-friend-{}.jar", random_hex(6)));
            fs::copy(fetch_checked(&file.s("url"), &sum, Some(&name), &name, None).await?, &temp)?;
            remove(&dest);
            fs::rename(&temp, &dest)?;
        }
        book.insert(name, record_of(v, &p.mc, &p.loader));
    }
    for old in previous.keys().map(|k| base_name(k)) {
        let active = bare(&old).to_string();
        if active.to_lowercase().ends_with(".jar") && (!want.contains(&active) || old != active) {
            remove(&folder.join(old));
        }
    }
    write_manifest(&p, &book)?;
    edit_prof(id, |p| p.synced_at = now());
    save();
    Ok(())
}

fn port_line(line: &str) -> Option<u32> {
    rx!(r"(?i)Published LAN server on port\s+(\d{4,5})|Started serving on\s+(?:[^\s:]+:)?(\d{4,5})|\bStarted on (\d{4,5})\s*$|(?:integrated|local)[\w\s]{0,24}server on port\s+(\d{4,5})|hosted on port\s+(\d{4,5})|serving on port\s+(\d{4,5})")
        .captures(line)
        .map(|m| (1..=6).find_map(|i| m.get(i)).and_then(|x| x.as_str().parse().ok()).unwrap_or(0))
}

fn relay_line(line: &str) -> bool {
    rx!(r"(?i)e4all: starting a relay session for the current world|Domain assigned:\s*(?:[a-z0-9-]+\.)+e4mc\.link").is_match(line)
}

fn stop_line(line: &str) -> bool {
    rx!(r"(?i)Unpublishing integrated server|This world is no longer open to multiplayer|Stopping (?:singleplayer )?server|e4all: server#.* is stopping|Local game no longer publicly hosted|stopped serving").is_match(line)
}

fn by_people(line: &str) -> bool {
    if let Some(chat) = rx!(r"\[CHAT\]\s*(.*)$").captures(line) {
        return !rx!(r"(?i)^(?:§.)*(?:local game|локальн|this world|lan\b)").is_match(&chat[1]);
    }
    let said = rx!(r"^\s*(?:\[[^\]]*\]\s*)+(?::|\([^)]*\))\s+(.*)$").captures(line).map(|m| m[1].to_string()).unwrap_or_else(|| line.to_string());
    rx!(r"(?i)^(?:\[Not Secure\]\s*)?(?:<[^<>]+>|\*\s|\[[^\]]+\]\s+stopping\b)").is_match(said.trim())
}

struct Book {
    since: i64,
    at: u64,
    lines: Vec<String>,
}

static BOOKS: LazyLock<Mutex<HashMap<PathBuf, Book>>> = LazyLock::new(Default::default);

fn world_lines(file: &Path, size: u64, since: i64) -> std::io::Result<Vec<String>> {
    use std::io::{Read, Seek, SeekFrom};
    let mut books = BOOKS.lock();
    let book = books.entry(file.to_path_buf()).or_insert(Book { since, at: 0, lines: Vec::new() });
    if book.since != since || size < book.at {
        *book = Book { since, at: 0, lines: Vec::new() };
    }
    if book.at >= size {
        return Ok(book.lines.clone());
    }
    let mut input = fs::File::open(file)?;
    input.seek(SeekFrom::Start(book.at))?;
    let mut chunk = vec![0u8; 1 << 20];
    let mut rest: Vec<u8> = Vec::new();
    loop {
        let got = input.read(&mut chunk)?;
        if got == 0 {
            break;
        }
        rest.extend_from_slice(&chunk[..got]);
        let Some(end) = rest.iter().rposition(|b| *b == b'\n') else { continue };
        for line in String::from_utf8_lossy(&rest[..end]).lines() {
            if (port_line(line).is_some() || relay_line(line) || stop_line(line)) && !by_people(line) {
                book.lines.push(line.to_string());
            }
        }
        book.at += end as u64 + 1;
        rest.drain(..=end);
    }
    let extra = book.lines.len().saturating_sub(400);
    book.lines.drain(..extra);
    Ok(book.lines.clone())
}

#[derive(Clone, Default, PartialEq, Debug)]
struct Endpoint {
    relay: String,
    port: u32,
}

impl Endpoint {
    fn open(&self) -> bool {
        self.port > 0 || !self.relay.is_empty()
    }
}

fn find_endpoint(lines: &[String], tail: &str, own_port: u32) -> Endpoint {
    let port_at = lines.iter().rposition(|l| port_line(l).is_some());
    let relay_at = lines.iter().rposition(|l| relay_line(l));
    let stop_at = lines.iter().rposition(|l| stop_line(l));
    let last = port_at.max(relay_at);
    if stop_at.is_some() && stop_at > last {
        return Endpoint::default();
    }
    let first = [port_at, relay_at].into_iter().flatten().min().unwrap_or(0);
    let relay = lines[first..].iter().rev().find_map(|l| rx!(r"(?i)Domain assigned:\s*((?:[a-z0-9-]+\.)+e4mc\.link(?::\d{1,5})?)").captures(l).map(|m| m[1].to_string())).unwrap_or_default();
    let fits = |port: u32| (1024..=65535).contains(&port);
    let mut port = 0;
    if let Some(at) = port_at {
        port = port_line(&lines[at]).filter(|p| fits(*p)).unwrap_or(0);
    } else if stop_at.is_none() {
        for line in tail.lines().rev().take(40) {
            if !rx!(r"(?i)LAN|local game|локальн").is_match(line) || rx!(r"--(?:server|port)\b").is_match(line) || by_people(line) {
                continue;
            }
            let found = rx!(r"(?i)(?:port(?: number)?(?: is)?|порт\w*(?:\s+\w+)?)[^\d]{0,24}[\[(]?([1-9]\d{3,4})").captures(line).and_then(|m| m[1].parse().ok()).unwrap_or(0);
            if fits(found) && found != own_port {
                port = found;
                break;
            }
        }
    }
    Endpoint { relay, port }
}

fn read_endpoint(p: &Profile) -> Endpoint {
    let (own, since) = LIVE.runs.lock().get(&p.id).cloned().unwrap_or_else(|| (LOGFILE.clone(), LIVE.session_at.load(Ordering::SeqCst)));
    let (mut lines, mut tail, mut newest) = (Vec::new(), String::new(), -1);
    for file in [own.clone(), p.dir().join("logs").join("latest.log")] {
        let Ok(meta) = fs::metadata(&file) else { continue };
        let at = mtime_of(&meta);
        if at < newest || (since > 0 && at < since - 5000) || (file == own && !log_head(&file).contains(&format!("MC {},", p.mc))) {
            continue;
        }
        if let Ok(found) = world_lines(&file, meta.len(), since) {
            lines = found;
            tail = log_tail(&file, 65536);
            newest = at;
        }
    }
    if tail.is_empty() {
        return Endpoint::default();
    }
    find_endpoint(&lines, &tail, GUEST_PORT.load(Ordering::SeqCst) as u32)
}

struct Watched {
    stop: CancellationToken,
    open: bool,
}

static WATCHED: Mutex<Vec<(String, Watched)>> = Mutex::new(Vec::new());

fn lan_opened(id: &str) {
    *LIVE.lan_id.lock() = id.into();
    crate::launch::show_games();
    send("world:lan", json!({ "pid": id, "open": true }));
}

fn lan_closed(id: &str) {
    LIVE.lan_id.lock().clear();
    send("world:lan", json!({ "pid": id, "open": false }));
    let next = WATCHED.lock().iter().find(|(other, w)| other != id && w.open).map(|x| x.0.clone());
    if let Some(next) = next {
        lan_opened(&next);
    }
}

pub fn remind() {
    if !LIVE.any_game() {
        return;
    }
    crate::launch::show_games();
    let id = LIVE.lan_id.lock().clone();
    if !id.is_empty() {
        send("world:lan", json!({ "pid": id, "open": true, "again": true }));
    }
}

pub fn stop_watch(id: &str) {
    let mine = {
        let mut all = WATCHED.lock();
        all.iter().position(|(x, _)| x == id).map(|at| all.remove(at))
    };
    if let Some((_, watched)) = mine {
        watched.stop.cancel();
        if *LIVE.lan_id.lock() == id {
            lan_closed(id);
        }
    }
}

pub fn watch(id: &str) {
    stop_watch(id);
    let stop = CancellationToken::new();
    WATCHED.lock().push((id.into(), Watched { stop: stop.clone(), open: false }));
    let id = id.to_string();
    tauri::async_runtime::spawn(async move {
        let (mut last, mut mods) = (Endpoint::default(), None::<String>);
        loop {
            tokio::select! { _ = stop.cancelled() => return, _ = sleep(3000) => {} }
            let Some(p) = prof(&id) else { return };
            let print = print_of(&mod_files(&p).await);
            let lan = LIVE.lan_id.lock().clone();
            if mods.as_ref().map(|m| *m != print).unwrap_or(false) && (lan.is_empty() || lan == id) {
                send("world:mods", json!({ "pid": id }));
            }
            mods = Some(print);
            let me = p.clone();
            let found = blocking(move || Ok(read_endpoint(&me))).await.unwrap_or_default();
            if found == last || stop.is_cancelled() {
                continue;
            }
            let open = found.open();
            last = found;
            if let Some((_, w)) = WATCHED.lock().iter_mut().find(|(x, _)| *x == id) {
                w.open = open;
            }
            let lan = LIVE.lan_id.lock().clone();
            if open && (lan.is_empty() || lan == id) {
                lan_opened(&id);
            } else if !open && lan == id {
                lan_closed(&id);
            }
        }
    });
}

static LAN_PORTS: LazyLock<Mutex<HashSet<u16>>> = LazyLock::new(Default::default);

pub async fn metadata(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("pid"))?;
    let deadline = now() + 2000;
    let mut found = read_endpoint(&p);
    while !found.open() && now() < deadline {
        sleep(500).await;
        found = read_endpoint(&p);
    }
    if !found.open() {
        return fail("Не нашёл открытый мир в логе Minecraft. Откройте мир для сети и повторите нажатие.");
    }
    let mut pack = pack_of(&p).await?;
    if found.port > 0 {
        LAN_PORTS.lock().insert(found.port as u16);
    }
    if !p.shared {
        edit_prof(&p.id, |p| p.shared = true);
        save();
    }
    pack["port"] = json!(found.port);
    pack["e4mcAddress"] = json!(found.relay);
    Ok(pack)
}

async fn pack_of(p: &Profile) -> Res<Value> {
    let jars: Vec<_> = mod_files(p).await.into_iter().filter(|f| !f.disabled).collect();
    let mut sums: Vec<String> = Vec::new();
    for f in &jars {
        let sum = crate::mods::sum_of(f).await?;
        if !sums.contains(&sum) {
            sums.push(sum);
        }
    }
    let mut versions: Vec<String> = Vec::new();
    for part in sums.chunks(200) {
        let found = post_json("https://api.modrinth.com/v2/version_files", &json!({ "hashes": part, "algorithm": "sha1" }), 30).await.map_err(|e| Fail::new(if e.status > 0 { format!("Modrinth не ответил ({})", e.status) } else { e.text }))?;
        versions.extend(part.iter().map(|s| found[s].s("id")).filter(|x| !x.is_empty()));
    }
    versions.truncate(1000);
    let host = account().map(|a| a.name).unwrap_or_else(|| "Player".into());
    Ok(json!({ "hostName": host, "name": p.name, "build": p.id, "mc": p.mc, "type": p.kind, "loader": p.loader, "omittedMods": jars.len().saturating_sub(versions.len()), "versions": versions, "made": now() }))
}

pub async fn pack(arg: &Value) -> Res<Value> {
    let (build, name) = (arg.s("build"), arg.s("name"));
    let mine: Vec<Profile> = profiles().into_iter().filter(|p| p.shared && p.friend.is_empty()).collect();
    match mine.iter().find(|p| p.id == build).or_else(|| mine.iter().find(|p| p.name == name)) {
        Some(p) => pack_of(p).await,
        None => Ok(Value::Null),
    }
}

pub async fn sync(arg: &Value) -> Res<Value> {
    let pack = &arg["pack"];
    if !pack["versions"].is_array() {
        return fail("Данные сборки друга повреждены");
    }
    let or = |key: &str, usual: &str, most: usize| cut(&if pack.s(key).is_empty() { usual.to_string() } else { pack.s(key) }, most);
    let ids: Vec<String> = pack.strings("versions").into_iter().filter(|id| rx!(r"^[A-Za-z0-9_-]{1,64}$").is_match(id)).take(1000).collect();
    let inv = json!({ "n": or("hostName", "Player", 32), "name": or("name", "Сборка друга", 48), "mc": pack.s("mc"), "t": kind_of(&pack.s("type")), "l": pack.s("loader"), "v": ids });
    if !is_mc(&inv.s("mc")) || !LOADERS.contains(&inv.s("l").as_str()) {
        return fail("Версия Minecraft или загрузчика друга не поддерживается");
    }
    progress(-1, &format!("Подготавливаю сборку {}…", inv.s("name")));
    let done = cancellable("sync", "", sync_pack(&inv, arg)).await;
    progress_off();
    let p = done?;
    let known = read_manifest(&p);
    let own = mod_files(&p).await.iter().filter(|f| !f.disabled && !known.contains_key(&f.file)).count();
    Ok(json!({ "profileId": p.id, "name": p.name, "own": own }))
}

const TURN_KEY: &str = include_str!(concat!(env!("OUT_DIR"), "/turn.txt"));
static TURN: Mutex<Option<(i64, Value)>> = Mutex::new(None);

pub async fn ice_servers() -> Res<Value> {
    if let Some((at, servers)) = TURN.lock().as_ref() {
        if now() - at < 600_000 {
            return Ok(servers.clone());
        }
    }
    if TURN_KEY.is_empty() {
        return Ok(json!([]));
    }
    let silent = || Fail::new("Реле для мира друга не ответило.");
    let url = format!("https://osylauncher.metered.live/api/v1/turn/credentials?apiKey={TURN_KEY}");
    let work = async {
        let response = web(Method::GET, &url, |r| r.header("Accept", "application/json")).await.map_err(|_| silent())?;
        if !response.status().is_success() {
            return fail(format!("Реле для мира друга отклонило запрос ({}).", response.status().as_u16()));
        }
        serde_json::from_slice::<Value>(&body_of(response).await?).map_err(|_| Fail::new("Реле для мира друга вернуло некорректный ответ."))
    };
    let servers = tokio::time::timeout(Duration::from_secs(12), work).await.map_err(|_| silent())??;
    if !servers.as_array().map(|x| x.iter().any(|s| s.has("urls") && s.has("username") && s.has("credential"))).unwrap_or(false) {
        return fail("Реле для мира друга недоступно.");
    }
    *TURN.lock() = Some((now(), servers.clone()));
    Ok(servers)
}

struct Stream {
    write: mpsc::UnboundedSender<Option<Vec<u8>>>,
    paused: watching::Sender<bool>,
    stop: CancellationToken,
}

const MOST: usize = 24;
static STREAMS: LazyLock<Mutex<HashMap<String, Arc<Stream>>>> = LazyLock::new(Default::default);
static HOST_PORT: AtomicU16 = AtomicU16::new(0);
static GUEST_PORT: AtomicU16 = AtomicU16::new(0);
static SEQ: AtomicU64 = AtomicU64::new(0);
static DOOR: Mutex<Option<CancellationToken>> = Mutex::new(None);

pub fn host(port: i64) -> Res<Value> {
    if !(1..=65535).contains(&port) || !LAN_PORTS.lock().contains(&(port as u16)) {
        return fail("Сначала откройте мир для сети, чтобы лаунчер определил его LAN-порт");
    }
    HOST_PORT.store(port as u16, Ordering::SeqCst);
    Ok(json!(true))
}

fn track(id: &str, socket: TcpStream, asleep: bool) {
    let _ = socket.set_nodelay(true);
    let (write, mut hear) = mpsc::unbounded_channel::<Option<Vec<u8>>>();
    let (paused, mut gate) = watching::channel(asleep);
    let stream = Arc::new(Stream { write, paused, stop: CancellationToken::new() });
    STREAMS.lock().insert(id.into(), stream.clone());
    let (mut input, mut output) = socket.into_split();
    let stop = stream.stop.clone();
    let writer = tauri::async_runtime::spawn({
        let stop = stop.clone();
        async move {
            loop {
                let next = tokio::select! { _ = stop.cancelled() => return, next = hear.recv() => next };
                match next {
                    Some(Some(data)) => {
                        if output.write_all(&data).await.is_err() {
                            break;
                        }
                    }
                    _ => {
                        let _ = output.shutdown().await;
                        break;
                    }
                }
            }
            stop.cancel();
        }
    });
    let id = id.to_string();
    tauri::async_runtime::spawn(async move {
        let mut chunk = vec![0u8; 16384];
        loop {
            while *gate.borrow_and_update() {
                tokio::select! { _ = stop.cancelled() => break, done = gate.changed() => if done.is_err() { break } }
                if stop.is_cancelled() {
                    break;
                }
            }
            let got = tokio::select! { _ = stop.cancelled() => break, got = input.read(&mut chunk) => got.unwrap_or(0) };
            if got == 0 {
                break;
            }
            send_bytes(0, &id, &chunk[..got]);
        }
        stop.cancel();
        let _ = writer.await;
        {
            let mut all = STREAMS.lock();
            if all.get(&id).map(|s| Arc::ptr_eq(s, &stream)).unwrap_or(false) {
                all.remove(&id);
            }
        }
        send_bytes(1, &id, &[]);
    });
}

fn is_local(address: IpAddr) -> bool {
    let address = address.to_canonical();
    address.is_loopback() || std::net::UdpSocket::bind(SocketAddr::new(address, 0)).is_ok()
}

async fn beacon(port: u16, motd: String, stop: CancellationToken) {
    let motd: String = motd.chars().map(|c| if matches!(c, '[' | ']' | '§') || c.is_control() { ' ' } else { c }).take(60).collect();
    let text = format!("[MOTD]{}[/MOTD][AD]{port}[/AD]", if motd.trim().is_empty() { "OsyLauncher".into() } else { motd });
    let Ok(socket) = tokio::net::UdpSocket::bind(("0.0.0.0", 0)).await else { return };
    let _ = socket.set_multicast_ttl_v4(0);
    let _ = socket.set_multicast_loop_v4(true);
    loop {
        tokio::select! { _ = stop.cancelled() => return, _ = sleep(1500) => {} }
        let _ = socket.send_to(text.as_bytes(), ("224.0.2.60", 4445)).await;
    }
}

pub async fn close_rtc() {
    if let Some(door) = DOOR.lock().take() {
        door.cancel();
    }
    for (_, stream) in STREAMS.lock().drain() {
        stream.stop.cancel();
    }
    HOST_PORT.store(0, Ordering::SeqCst);
    GUEST_PORT.store(0, Ordering::SeqCst);
}

pub async fn client_listen(arg: &Value) -> Res<Value> {
    close_rtc().await;
    let server = TcpListener::bind(("0.0.0.0", 0)).await?;
    let port = server.local_addr()?.port();
    GUEST_PORT.store(port, Ordering::SeqCst);
    let stop = CancellationToken::new();
    *DOOR.lock() = Some(stop.clone());
    tauri::async_runtime::spawn(beacon(port, arg.s("motd"), stop.clone()));
    tauri::async_runtime::spawn(async move {
        loop {
            let got = tokio::select! { _ = stop.cancelled() => return, got = server.accept() => got };
            let Ok((socket, from)) = got else {
                sleep(50).await;
                continue;
            };
            if !is_local(from.ip()) || STREAMS.lock().len() >= MOST {
                continue;
            }
            let id = format!("c{}", SEQ.fetch_add(1, Ordering::SeqCst) + 1);
            track(&id, socket, true);
            send_bytes(2, &id, &[]);
        }
    });
    Ok(json!({ "port": port }))
}

pub async fn tcp_open(id: &str) -> Res<Value> {
    let port = HOST_PORT.load(Ordering::SeqCst);
    if port == 0 || !rx!(r"^h\d{1,12}$").is_match(id) {
        return fail("Хост не подготовил LAN-порт Minecraft");
    }
    if STREAMS.lock().len() >= MOST {
        return fail("Слишком много одновременных игровых подключений");
    }
    let socket = TcpSocket::new_v4()?.connect(SocketAddr::from(([127, 0, 0, 1], port))).await?;
    track(id, socket, false);
    Ok(json!(true))
}

pub fn tcp_write(id: &str, data: Vec<u8>) -> bool {
    STREAMS.lock().get(id).map(|s| s.write.send(Some(data)).is_ok()).unwrap_or(false)
}

pub fn tcp_flow(arg: &Value) -> Value {
    if let Some(stream) = STREAMS.lock().get(&arg.s("id")) {
        let _ = stream.paused.send(arg.b("paused"));
    }
    json!(true)
}

pub fn tcp_destroy(id: &str) -> Value {
    if let Some(stream) = STREAMS.lock().get(id) {
        let _ = stream.write.send(None);
    }
    json!(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lines(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).filter(|l| (port_line(l).is_some() || relay_line(l) || stop_line(l)) && !by_people(l)).collect()
    }

    #[test]
    fn finds_the_open_world() {
        let log = lines(&["[Render thread/INFO]: Started serving on 52013", "[Render thread/INFO]: [CHAT] Local game hosted on port 52013"]);
        assert_eq!(find_endpoint(&log, "x", 0).port, 52013);
        let log = lines(&["[Server thread/INFO]: Started on 52014"]);
        assert_eq!(find_endpoint(&log, "x", 0).port, 52014);
        let log = lines(&["[x/INFO]: Started serving on 52013", "[Server thread/INFO]: Stopping singleplayer server as player logged out"]);
        assert!(!find_endpoint(&log, "x", 0).open());
    }

    #[test]
    fn people_are_not_news() {
        assert!(by_people("[12:00:00] [Server thread/INFO]: <Петя> Stopping server"));
        assert!(by_people("[12:00:00] [Render thread/INFO]: [CHAT] <Петя> hosted on port 25565"));
        assert!(!by_people("[12:00:00] [Render thread/INFO]: [CHAT] Local game hosted on port 25565"));
        assert!(!by_people("[12:00:00] [Server thread/INFO]: Stopping server"));
    }

    #[test]
    fn launch_words_are_not_a_world() {
        let tail = "[OSY]: Launching with arguments --server 127.0.0.1 --port 50123 lan";
        assert_eq!(find_endpoint(&[], tail, 0).port, 0);
    }

    #[test]
    fn relay_address() {
        let log = lines(&["e4all: starting a relay session for the current world", "Domain assigned: brave-cat.eu.e4mc.link"]);
        assert_eq!(find_endpoint(&log, "x", 0).relay, "brave-cat.eu.e4mc.link");
    }
}
