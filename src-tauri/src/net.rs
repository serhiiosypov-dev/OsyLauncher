use crate::base::*;
use crate::rx;
use futures_util::future::{BoxFuture, FutureExt, Shared};
use futures_util::StreamExt;
use parking_lot::Mutex;
use reqwest::{Client, Method, RequestBuilder, Response};
use serde_json::{json, Value};
use sha2::Digest;
use std::collections::HashMap;
use std::future::Future;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Arc, LazyLock};
use std::time::Duration;
use tokio::io::AsyncWriteExt;
use tokio::sync::Notify;
use tokio_util::sync::CancellationToken;

tokio::task_local! {
    static JOB: CancellationToken;
}

static JOBS: LazyLock<Mutex<HashMap<String, (i64, CancellationToken)>>> = LazyLock::new(Default::default);
static JOB_SEQ: AtomicI64 = AtomicI64::new(0);

pub fn job() -> CancellationToken {
    JOB.try_with(|t| t.clone()).unwrap_or_default()
}

pub fn cancelled_now() -> bool {
    JOB.try_with(|t| t.is_cancelled()).unwrap_or(false)
}

pub fn check_cancel() -> Res<()> {
    if cancelled_now() {
        Err(Fail::cancelled("Запуск отменён"))
    } else {
        Ok(())
    }
}

pub async fn cancellable<T>(name: &str, text: &str, work: impl Future<Output = Res<T>>) -> Res<T> {
    let token = CancellationToken::new();
    let mine = JOB_SEQ.fetch_add(1, Ordering::SeqCst);
    JOBS.lock().insert(name.into(), (mine, token.clone()));
    let done = JOB.scope(token.clone(), work).await;
    if JOBS.lock().get(name).map(|(id, _)| *id == mine).unwrap_or(false) {
        JOBS.lock().remove(name);
    }
    match done {
        Err(_) if token.is_cancelled() => Err(Fail::cancelled(if text.is_empty() { "Запуск отменён" } else { text })),
        other => other,
    }
}

pub async fn scoped<T>(token: CancellationToken, work: impl Future<Output = T>) -> T {
    JOB.scope(token, work).await
}

pub fn cancel_job(name: &str) -> bool {
    let token = JOBS.lock().get(name).cloned();
    match token {
        Some((_, token)) => {
            token.cancel();
            RESUME.notify_waiters();
            true
        }
        None => false,
    }
}

static MOD_JOBS: LazyLock<Mutex<HashMap<String, usize>>> = LazyLock::new(Default::default);
static MODS_QUIET: LazyLock<Mutex<HashMap<String, i64>>> = LazyLock::new(Default::default);

pub fn mods_busy() -> bool {
    !MOD_JOBS.lock().is_empty()
}

struct ModJob(String);

impl Drop for ModJob {
    fn drop(&mut self) {
        let mut jobs = MOD_JOBS.lock();
        if let Some(left) = jobs.get_mut(&self.0) {
            *left -= 1;
            if *left == 0 {
                jobs.remove(&self.0);
            }
        }
        MODS_QUIET.lock().insert(self.0.clone(), now());
    }
}

pub async fn with_mods<T>(id: &str, work: impl Future<Output = Res<T>>) -> Res<T> {
    *MOD_JOBS.lock().entry(id.into()).or_default() += 1;
    let _job = ModJob(id.into());
    work.await
}

pub async fn mods_ready(id: &str) -> Res<bool> {
    let mut told = 0;
    loop {
        check_cancel()?;
        let busy = MOD_JOBS.lock().contains_key(id);
        let quiet = MODS_QUIET.lock().get(id).copied().unwrap_or(0);
        if !busy && now() - quiet > 600 {
            return Ok(told > 0);
        }
        if busy && now() - told > 900 {
            told = now();
            progress(-1, "Жду, пока встанут моды…");
        }
        sleep(100).await;
    }
}

static RESUME: LazyLock<Notify> = LazyLock::new(Notify::new);
static PAUSE: LazyLock<Mutex<CancellationToken>> = LazyLock::new(Default::default);

fn paused() -> bool {
    LIVE.paused.load(Ordering::SeqCst)
}

pub async fn while_paused() {
    while paused() && !cancelled_now() {
        let wait = RESUME.notified();
        let _ = tokio::time::timeout(Duration::from_millis(500), wait).await;
    }
}

pub fn pause(on: bool) {
    LIVE.paused.store(on, Ordering::SeqCst);
    if on {
        PAUSE.lock().cancel();
    } else {
        *PAUSE.lock() = CancellationToken::new();
        RESUME.notify_waiters();
    }
    send("downloads:paused", json!(on));
}

fn build(proxied: bool) -> Client {
    let mut make = Client::builder().connect_timeout(Duration::from_secs(15)).pool_idle_timeout(Duration::from_secs(60)).tcp_keepalive(Duration::from_secs(30));
    make = if proxied { make.proxy(reqwest::Proxy::custom(|url| crate::proxy::for_url(url.as_str()))) } else { make.no_proxy() };
    make.build().unwrap_or_default()
}

static VIA_WINDOWS: LazyLock<Client> = LazyLock::new(|| build(true));
static VIA_DIRECT: LazyLock<Client> = LazyLock::new(|| build(false));

fn mirrors(host: &str) -> &'static [&'static str] {
    match host {
        "meta.fabricmc.net" => &["meta2.fabricmc.net", "meta3.fabricmc.net"],
        "maven.fabricmc.net" => &["maven2.fabricmc.net", "maven3.fabricmc.net"],
        "launchermeta.mojang.com" => &["piston-meta.mojang.com"],
        "piston-meta.mojang.com" => &["launchermeta.mojang.com"],
        "launcher.mojang.com" => &["piston-data.mojang.com"],
        "piston-data.mojang.com" => &["launcher.mojang.com"],
        _ => &[],
    }
}

const HEAD_WAIT: u64 = 15000;
static WORKED: LazyLock<Mutex<HashMap<String, usize>>> = LazyLock::new(Default::default);

pub fn host_of(url: &str) -> String {
    url::Url::parse(url).ok().and_then(|u| u.host_str().map(|h| match u.port() {
        Some(port) => format!("{h}:{port}"),
        None => h.to_string(),
    })).unwrap_or_default()
}

async fn stand_in(method: &Method, place: &str, direct: bool, dress: &impl Fn(RequestBuilder) -> RequestBuilder) -> Option<reqwest::Result<Response>> {
    let stand = trial("OSY_NET")?;
    let answer = dress(VIA_DIRECT.request(method.clone(), stand)).header("osy-url", place).header("osy-direct", if direct { "1" } else { "" }).send().await;
    Some(answer).filter(|a| !a.as_ref().is_ok_and(|r| r.headers().contains_key("osy-pass")))
}

pub async fn web(method: Method, url: &str, dress: impl Fn(RequestBuilder) -> RequestBuilder) -> Res<Response> {
    let host = host_of(url);
    let mut hosts = vec![host.as_str()];
    hosts.extend(mirrors(&host));
    let mut routes: Vec<usize> = (0..hosts.len() * 2).collect();
    if let Some(best) = WORKED.lock().get(&host).copied() {
        routes.retain(|x| *x != best);
        routes.insert(0, best);
    }
    let mut refused = None;
    let mut failed: Option<Fail> = None;
    let token = job();
    for route in routes {
        check_cancel()?;
        let (at, direct) = (hosts[route / 2], route % 2 == 1);
        let client = if direct { &*VIA_DIRECT } else { &*VIA_WINDOWS };
        let place = if at == host { url.to_string() } else { url.replacen(&host, at, 1) };
        let asking = async {
            match stand_in(&method, &place, direct, &dress).await {
                Some(answer) => answer,
                None => dress(client.request(method.clone(), &place)).send().await,
            }
        };
        let answer = tokio::select! {
            _ = token.cancelled() => return Err(Fail::cancelled("Запуск отменён")),
            answer = tokio::time::timeout(Duration::from_millis(HEAD_WAIT), asking) => answer,
        };
        let error = match answer {
            Ok(Ok(response)) => {
                let status = response.status().as_u16();
                if matches!(status, 403 | 407 | 451) || status >= 500 {
                    refused.get_or_insert(response);
                    continue;
                }
                WORKED.lock().insert(host.clone(), route);
                return Ok(response);
            }
            Ok(Err(error)) => net_fail(&error),
            Err(_) => Fail { text: "Нет ответа".into(), code: "ETIMEDOUT".into(), ..Default::default() },
        };
        note(&format!("Сеть: {at}{} — {}", if direct { " (запасной путь)" } else { "" }, if error.code == "ETIMEDOUT" { "нет ответа" } else { &error.code }));
        failed.get_or_insert(error);
    }
    match refused {
        Some(response) => Ok(response),
        None => Err(failed.unwrap_or_else(|| Fail::new("Нет ответа"))),
    }
}

fn connected() -> bool {
    let mut kind = windows::Win32::Networking::WinInet::INTERNET_CONNECTION::default();
    unsafe { windows::Win32::Networking::WinInet::InternetGetConnectedState(&mut kind, None) }.is_ok()
}

pub fn net_fail(error: &reqwest::Error) -> Fail {
    let mut deep: &dyn std::error::Error = error;
    let mut words = error.to_string();
    let mut io = None;
    while let Some(next) = deep.source() {
        deep = next;
        words.push_str(" / ");
        words.push_str(&deep.to_string());
        if let Some(e) = deep.downcast_ref::<std::io::Error>() {
            io = e.raw_os_error().or(io);
        }
    }
    let low = words.to_lowercase();
    let code = if error.is_timeout() || low.contains("timed out") || io == Some(10060) {
        "ETIMEDOUT"
    } else if low.contains("proxy") || low.contains("tunnel") || low.contains("socks") {
        "ERR_PROXY"
    } else if !connected() {
        "ENETUNREACH"
    } else if low.contains("dns error") || low.contains("no such host") || matches!(io, Some(11001..=11004)) {
        "ENOTFOUND"
    } else if low.contains("certificate") || low.contains("ssl") || low.contains("tls") || low.contains("schannel") || low.contains("security package") || low.contains("sec_e") {
        "ERR_CERT"
    } else if matches!(io, Some(10050) | Some(10051) | Some(10065)) {
        "ENETUNREACH"
    } else {
        "ECONNRESET"
    };
    Fail { text: words, code: code.into(), ..Default::default() }
}

pub fn why_failed(error: &Fail) -> String {
    if !error.why.is_empty() {
        return error.why.clone();
    }
    if error.status > 0 {
        return format!("Сайт ответил кодом {}.", error.status);
    }
    match error.code.as_str() {
        "ENOSPC" => "На диске закончилось место.",
        "EPERM" | "EACCES" | "EBUSY" | "EROFS" => "Windows не дала записать файл. Проверьте, не держит ли его антивирус.",
        "ENETUNREACH" => "Нет связи с интернетом. Проверьте подключение и повторите.",
        "ERR_PROXY" => "Не отвечает прокси из настроек Windows. Проверьте его или отключите.",
        "ENOTFOUND" => "Адрес сайта не найден. Проверьте интернет. Если он работает, сайт может закрывать провайдер: попробуйте другой DNS или VPN.",
        "ERR_CERT" => "Защищённое соединение не установилось. Обычно мешает антивирус, VPN или прокси, реже неверная дата на компьютере.",
        "ETIMEDOUT" => "Сайт слишком долго не отвечает. Повторите позже, включите или выключите VPN.",
        _ => "Соединение оборвалось. Его могут закрывать антивирус, брандмауэр или провайдер.",
    }
    .into()
}

const AGENT: &str = "OsyLauncher/1.0";

pub async fn body_of(response: Response) -> Res<Vec<u8>> {
    let token = job();
    tokio::select! {
        _ = token.cancelled() => Err(Fail::cancelled("Запуск отменён")),
        body = response.bytes() => body.map(|b| b.to_vec()).map_err(|e| net_fail(&e)),
    }
}

async fn fetch_once(url: &str, waits: &mut u32) -> Res<Vec<u8>> {
    loop {
        let work = async {
            let response = web(Method::GET, url, |r| r.header("User-Agent", AGENT)).await?;
            let status = response.status().as_u16();
            if status == 429 {
                let wait = |name: &str| response.headers().get(name).and_then(|v| v.to_str().ok()).and_then(|v| v.parse::<u64>().ok()).filter(|n| *n > 0);
                return Ok((status, wait("x-ratelimit-reset").or_else(|| wait("retry-after")).unwrap_or(5), Vec::new()));
            }
            if !response.status().is_success() {
                return Err(Fail { text: format!("{status} {url}"), status, ..Default::default() });
            }
            Ok((status, 0, body_of(response).await?))
        };
        let (status, pause, body) = tokio::time::timeout(Duration::from_secs(45), work).await.unwrap_or_else(|_| Err(Fail { text: "Нет ответа".into(), code: "ETIMEDOUT".into(), ..Default::default() }))?;
        if status == 429 {
            if *waits >= 3 {
                return Err(Fail { text: format!("429 {url}"), status, ..Default::default() });
            }
            *waits += 1;
            sleep(pause.clamp(1, 65) * 1000).await;
            continue;
        }
        return Ok(body);
    }
}

pub async fn fetch_ok(url: &str) -> Res<Vec<u8>> {
    let mut waits = 0;
    for attempt in 1.. {
        match fetch_once(url, &mut waits).await {
            Ok(body) => return Ok(body),
            Err(error) => {
                check_cancel()?;
                if attempt < 2 && !(400..500).contains(&error.status) {
                    sleep(700).await;
                    continue;
                }
                let why = why_failed(&error);
                note(&format!("Не получен ответ {url}: {}", if error.status > 0 { error.status.to_string() } else { error.code.clone() }));
                let host = host_of(url);
                return Err(Fail { text: format!("Сайт {host} не ответил. {why}"), status: error.status, why, host, ..Default::default() });
            }
        }
    }
    unreachable!()
}

pub async fn get_json(url: &str) -> Res<Value> {
    let body = fetch_ok(url).await?;
    serde_json::from_slice(&body).map_err(|_| {
        let text = String::from_utf8_lossy(&body);
        note(&format!("Не данные, а чужая страница: {url} — {}", rx!(r"\s+").replace_all(&cut(&text, 120), " ")));
        let why = "Вместо данных пришла чужая страница. Её мог подставить провайдер, антивирус или прокси.";
        let host = host_of(url);
        Fail { text: format!("Сайт {host} не ответил. {why}"), why: why.into(), host, ..Default::default() }
    })
}

pub async fn post_json(url: &str, body: &Value, seconds: u64) -> Res<Value> {
    let work = async {
        let response = web(Method::POST, url, |r| r.header("User-Agent", AGENT).json(body)).await?;
        let status = response.status().as_u16();
        if !response.status().is_success() {
            return Err(Fail { status, text: status.to_string(), ..Default::default() });
        }
        Ok(serde_json::from_slice(&body_of(response).await?)?)
    };
    tokio::time::timeout(Duration::from_secs(seconds), work).await.unwrap_or_else(|_| Err(Fail { text: "Нет ответа".into(), code: "ETIMEDOUT".into(), ..Default::default() }))
}

pub fn enc(text: &str) -> String {
    const KEEP: &percent_encoding::AsciiSet = &percent_encoding::NON_ALPHANUMERIC.remove(b'-').remove(b'_').remove(b'.').remove(b'!').remove(b'~').remove(b'*').remove(b'\'').remove(b'(').remove(b')');
    percent_encoding::utf8_percent_encode(text, KEEP).to_string()
}

pub async fn move_file(from: &Path, to: &Path) -> Res<PathBuf> {
    for left in (0..=40).rev() {
        let (a, b) = (from.to_path_buf(), to.to_path_buf());
        let done = blocking(move || {
            erase(&b)?;
            std::fs::rename(&a, &b)?;
            Ok(())
        })
        .await;
        match done {
            Ok(()) => return Ok(to.to_path_buf()),
            Err(error) if left > 0 && (error.held() || error.code == "ENOTEMPTY") => sleep(250).await,
            Err(error) => return Err(error),
        }
    }
    unreachable!()
}

#[derive(Clone, Copy, Default)]
pub struct Stats {
    pub received: u64,
    pub total: u64,
}

pub type Meter<'a> = &'a (dyn Fn(Stats) + Send + Sync);

fn size_of(path: &Path) -> u64 {
    std::fs::metadata(path).map(|m| m.len()).unwrap_or(0)
}

pub async fn download(url: &str, dest: &Path, label: Option<&str>, meter: Option<Meter<'_>>, attempts: u32) -> Res<PathBuf> {
    let show = |mut data: Value| {
        if let Some(label) = label {
            data["label"] = json!(label);
            send("transfer", data);
        }
    };
    let partial = with_tail(dest, ".osy-part");
    let mut failures = 0;
    loop {
        if paused() {
            show(json!({ "received": size_of(&partial), "paused": true, "controllable": true }));
            while_paused().await;
        }
        check_cancel()?;
        let stop = PAUSE.lock().clone();
        let mut offset = 0;
        let mut received = 0;
        let work = async {
            if let Some(folder) = dest.parent() {
                std::fs::create_dir_all(folder)?;
            }
            offset = size_of(&partial);
            received = offset;
            let started = now();
            let response = web(Method::GET, url, |r| {
                let r = r.header("User-Agent", AGENT).header("Accept-Encoding", "identity");
                if offset > 0 {
                    r.header("Range", format!("bytes={offset}-"))
                } else {
                    r
                }
            })
            .await?;
            let status = response.status().as_u16();
            if offset > 0 && status != 206 {
                let _ = std::fs::remove_file(&partial);
                return Ok(false);
            }
            if !response.status().is_success() {
                return Err(Fail { text: format!("{status} {url}"), status, ..Default::default() });
            }
            let total = offset + response.content_length().unwrap_or(0);
            let mut file = tokio::fs::OpenOptions::new().create(true).append(true).open(&partial).await?;
            let mut stream = response.bytes_stream();
            let token = job();
            let mut last = 0;
            loop {
                let chunk = tokio::select! {
                    _ = token.cancelled() => return Err(Fail::cancelled("Запуск отменён")),
                    chunk = tokio::time::timeout(Duration::from_secs(45), stream.next()) => chunk,
                };
                let chunk = match chunk {
                    Err(_) => return Err(Fail { text: "Нет ответа".into(), code: "ETIMEDOUT".into(), ..Default::default() }),
                    Ok(None) => break,
                    Ok(Some(Err(error))) => {
                        let _ = file.flush().await;
                        return Err(net_fail(&error));
                    }
                    Ok(Some(Ok(chunk))) => chunk,
                };
                file.write_all(&chunk).await?;
                received += chunk.len() as u64;
                let at = now();
                if at - last >= 180 || (total > 0 && received == total) {
                    let seconds = ((at - started) as f64 / 1000.0).max(0.1);
                    let speed = ((received - offset) as f64 / seconds).round() as u64;
                    let eta = if total > 0 && speed > 0 { json!(total.saturating_sub(received).div_ceil(speed)) } else { Value::Null };
                    show(json!({ "received": received, "total": total, "speed": speed, "eta": eta, "paused": false, "controllable": true }));
                    if let Some(meter) = meter {
                        meter(Stats { received, total });
                    }
                    last = at;
                }
            }
            file.flush().await?;
            drop(file);
            if received < total {
                return Err(Fail { text: "Файл пришёл не целиком".into(), code: "ECONNRESET".into(), ..Default::default() });
            }
            move_file(&partial, dest).await?;
            show(json!({ "done": true }));
            Ok(true)
        };
        let done = tokio::select! {
            _ = stop.cancelled() => Err(Fail::new("Пауза")),
            done = work => done,
        };
        let error = match done {
            Ok(true) => return Ok(dest.to_path_buf()),
            Ok(false) => continue,
            Err(error) => error,
        };
        check_cancel()?;
        if paused() || stop.is_cancelled() {
            show(json!({ "paused": true, "received": received, "controllable": true }));
            while_paused().await;
            continue;
        }
        if received.saturating_sub(offset) > 262_144 {
            failures = 0;
        }
        failures += 1;
        note(&format!("Загрузка сорвалась ({failures}): {url} — {}, получено {received}", if error.status > 0 { error.status.to_string() } else { error.code.clone() }));
        if error.status == 404 || failures >= attempts {
            show(json!({ "failed": true, "received": received, "resumable": partial.exists(), "controllable": true }));
            let (why, host) = (why_failed(&error), host_of(url));
            let title = label.filter(|l| !l.is_empty()).map(String::from).unwrap_or_else(|| file_name(dest));
            return Err(Fail { text: format!("Не удалось скачать: {title} ({host}). {why}"), status: error.status, why, host, ..Default::default() });
        }
        sleep(failures as u64 * 700).await;
    }
}

pub async fn grab(url: &str, dest: &Path, label: &str) -> Res<PathBuf> {
    download(url, dest, Some(label), None, 4).await
}

static SHELF: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("tmp").join("downloads"));

type Fetching = Shared<BoxFuture<'static, Res<PathBuf>>>;
static FETCHING: LazyLock<Mutex<HashMap<String, Fetching>>> = LazyLock::new(Default::default);

pub type Watch = Arc<dyn Fn(Stats) + Send + Sync>;

pub fn is_sum(text: &str, size: usize) -> bool {
    text.len() == size && text.bytes().all(|b| b.is_ascii_hexdigit())
}

pub fn fetch_checked<'a>(url: &'a str, sum: &'a str, label: Option<&'a str>, title: &'a str, watch: Option<Watch>) -> BoxFuture<'a, Res<PathBuf>> {
    async move {
        let name = if is_sum(sum, 40) { sum.to_lowercase() } else { String::new() };
        let title = if title.is_empty() { label.unwrap_or("") } else { title }.to_string();
        if !name.is_empty() {
            let running = FETCHING.lock().get(&name).cloned();
            if let Some(running) = running {
                match running.await {
                    Err(error) if error.cancelled && !cancelled_now() => return fetch_checked(url, sum, label, &title, watch).await,
                    other => return other,
                }
            }
        }
        let file = SHELF.join(if name.is_empty() { random_hex(20) } else { name.clone() });
        let (url, label, key, token) = (url.to_string(), label.map(String::from), name.clone(), job());
        let work = async move {
            let mut attempt = 1;
            loop {
                if !file.exists() {
                    let meter = |s: Stats| {
                        if let Some(watch) = &watch {
                            watch(s)
                        }
                    };
                    if let Err(mut error) = download(&url, &file, label.as_deref(), Some(&meter), 4).await {
                        if label.is_none() {
                            error.text = error.text.replace(&file_name(&file), &title);
                        }
                        return Err(error);
                    }
                }
                if key.is_empty() || hash_file(&file, "sha1").await? == key {
                    return Ok(file);
                }
                remove(&file);
                if attempt >= 2 {
                    return fail(format!("Контрольная сумма файла не совпала: {title}"));
                }
                attempt += 1;
            }
        };
        let shared = JOB.scope(token, work).boxed().shared();
        if !name.is_empty() {
            FETCHING.lock().insert(name.clone(), shared.clone());
        }
        let done = shared.await;
        if !name.is_empty() {
            FETCHING.lock().remove(&name);
        }
        done
    }
    .boxed()
}

pub fn sweep(folder: &Path, fits: impl Fn(&str) -> bool, age: i64) {
    for name in names(folder) {
        let file = folder.join(&name);
        if fits(&name) && now() - mtime(&file) > age {
            remove(&file);
        }
    }
}

pub fn begin() {
    std::thread::spawn(|| sweep(&SHELF, |_| true, 24 * 3_600_000));
}

pub fn sweep_mods(folder: &Path) {
    sweep(folder, |name| rx!(r"^\.osy-(?:download|friend|repair)-[a-f0-9]+\.(?:tmp|jar)(?:\.osy-part)?$").is_match(name), 3_600_000);
}

pub fn hash_now(file: &Path, kind: &str) -> std::io::Result<String> {
    let mut input = std::fs::File::open(file)?;
    let mut buffer = vec![0u8; 1 << 18];
    macro_rules! run {
        ($hash:expr) => {{
            let mut hash = $hash;
            loop {
                let size = input.read(&mut buffer)?;
                if size == 0 {
                    break hex(&hash.finalize());
                }
                hash.update(&buffer[..size]);
            }
        }};
    }
    Ok(match kind {
        "sha1" => run!(sha1::Sha1::new()),
        "sha512" => run!(sha2::Sha512::new()),
        _ => run!(sha2::Sha256::new()),
    })
}

pub async fn hash_file(file: &Path, kind: &'static str) -> Res<String> {
    let file = file.to_path_buf();
    blocking(move || hash_now(&file, kind).map_err(Fail::from)).await
}

pub fn log_tail(file: &Path, most: u64) -> String {
    use std::io::{Seek, SeekFrom};
    let read = || -> std::io::Result<String> {
        let mut input = std::fs::File::open(file)?;
        let size = input.metadata()?.len();
        if size > most {
            input.seek(SeekFrom::Start(size - most))?;
        }
        let mut out = Vec::new();
        input.take(most).read_to_end(&mut out)?;
        Ok(String::from_utf8_lossy(&out).into_owned())
    };
    read().unwrap_or_default()
}

pub fn log_head(file: &Path) -> String {
    let mut out = Vec::new();
    if let Ok(input) = std::fs::File::open(file) {
        let _ = input.take(4096).read_to_end(&mut out);
    }
    String::from_utf8_lossy(&out).into_owned()
}

pub async fn each<T, F, Fut>(list: Vec<T>, width: usize, work: F)
where
    F: Fn(usize, T) -> Fut,
    Fut: Future<Output = ()>,
{
    futures_util::stream::iter(list.into_iter().enumerate()).map(|(i, x)| work(i, x)).buffer_unordered(width).collect::<Vec<()>>().await;
}

pub struct Tally {
    done: AtomicI64,
}

impl Tally {
    pub fn new() -> Tally {
        Tally { done: AtomicI64::new(0) }
    }
    pub fn next(&self) -> i64 {
        self.done.fetch_add(1, Ordering::SeqCst) + 1
    }
}

pub struct Sums {
    got: Mutex<HashMap<String, u64>>,
}

impl Sums {
    pub fn new() -> Sums {
        Sums { got: Mutex::new(HashMap::new()) }
    }
    pub fn put(&self, key: &str, size: u64) -> u64 {
        let mut got = self.got.lock();
        got.insert(key.into(), size);
        got.values().sum()
    }
}
