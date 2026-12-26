use crate::base::*;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock};
use std::time::Duration;
use tokio::io::{split, AsyncReadExt, AsyncWriteExt, ReadHalf, WriteHalf};
use tokio::net::windows::named_pipe::{ClientOptions, NamedPipeClient};
use tokio::sync::{Mutex, Notify};

const APP: &str = "";
const PIPE: &str = r"\\.\pipe\discord-ipc-";
const AGAIN: u64 = 15;

const HELLO: u32 = 0;
const FRAME: u32 = 1;
const BYE: u32 = 2;
const PING: u32 = 3;
const PONG: u32 = 4;

type Mouth = Arc<Mutex<WriteHalf<NamedPipeClient>>>;

struct Line {
    mouth: Mouth,
    lost: Arc<AtomicBool>,
}

enum Met {
    Ready(Line),
    Absent,
    Refused,
}

static BELL: LazyLock<Notify> = LazyLock::new(Notify::new);
static AWAKE: AtomicBool = AtomicBool::new(false);

fn place() -> (String, String) {
    match trial("OSY_DISCORD") {
        Some(name) => (name, "1".into()),
        None => (PIPE.into(), APP.into()),
    }
}

pub fn ready() -> bool {
    !place().1.is_empty()
}

pub fn tell() {
    if !ready() {
        return;
    }
    BELL.notify_one();
    if !AWAKE.swap(true, Ordering::SeqCst) {
        tauri::async_runtime::spawn(work());
    }
}

fn wanted() -> Value {
    let game = LIVE.presence.lock().clone();
    let Some(p) = prof(&game.s("id")).filter(|_| settings().discord && game.b("playing")) else { return Value::Null };
    let loader = crate::loaders::loader_name(&p.loader);
    let kind = if p.vanilla() { format!("Minecraft {}", p.mc) } else { format!("Minecraft {}, {loader}", p.mc) };
    let build = format!("{} «{}»", say("Сборка", "Збірка", "Build"), cut(&p.name, 80));
    json!({ "details": kind, "state": build, "timestamps": { "start": game.i("since") / 1000 }, "instance": false })
}

async fn put(mouth: &Mouth, kind: u32, body: &[u8]) -> std::io::Result<()> {
    let mut out = Vec::with_capacity(body.len() + 8);
    out.extend_from_slice(&kind.to_le_bytes());
    out.extend_from_slice(&(body.len() as u32).to_le_bytes());
    out.extend_from_slice(body);
    let mut mouth = mouth.lock().await;
    mouth.write_all(&out).await?;
    mouth.flush().await
}

async fn take(ear: &mut ReadHalf<NamedPipeClient>) -> std::io::Result<(u32, Vec<u8>)> {
    let (kind, size) = (ear.read_u32_le().await?, ear.read_u32_le().await?);
    if size > 1 << 20 {
        return Err(std::io::ErrorKind::InvalidData.into());
    }
    let mut body = vec![0u8; size as usize];
    ear.read_exact(&mut body).await?;
    Ok((kind, body))
}

async fn meet() -> Met {
    let (name, app) = place();
    for n in 0..10 {
        let Ok(pipe) = ClientOptions::new().open(format!("{name}{n}")) else { continue };
        let (mut ear, mouth) = split(pipe);
        let mouth = Arc::new(Mutex::new(mouth));
        let hello = json!({ "v": 1, "client_id": app }).to_string();
        if put(&mouth, HELLO, hello.as_bytes()).await.is_err() {
            continue;
        }
        match tokio::time::timeout(Duration::from_secs(5), take(&mut ear)).await {
            Ok(Ok((FRAME, _))) => {}
            Ok(Ok((BYE, _))) => return Met::Refused,
            _ => continue,
        }
        let lost = Arc::new(AtomicBool::new(false));
        tauri::async_runtime::spawn(hear(ear, mouth.clone(), lost.clone()));
        return Met::Ready(Line { mouth, lost });
    }
    Met::Absent
}

async fn hear(mut ear: ReadHalf<NamedPipeClient>, mouth: Mouth, lost: Arc<AtomicBool>) {
    while let Ok((kind, body)) = take(&mut ear).await {
        if kind == BYE || kind == PING && put(&mouth, PONG, &body).await.is_err() {
            break;
        }
    }
    lost.store(true, Ordering::SeqCst);
    BELL.notify_one();
}

async fn show(line: &Line, what: &Value) -> std::io::Result<()> {
    let body = json!({ "cmd": "SET_ACTIVITY", "args": { "pid": std::process::id(), "activity": what }, "nonce": random_hex(8) });
    put(&line.mouth, FRAME, body.to_string().as_bytes()).await
}

async fn work() {
    let (mut line, mut shown): (Option<Line>, Value) = (None, Value::Null);
    loop {
        if line.as_ref().is_some_and(|l| l.lost.load(Ordering::SeqCst)) {
            line = None;
        }
        let want = wanted();
        if want.is_null() && line.is_none() {
            BELL.notified().await;
            continue;
        }
        if line.is_none() {
            shown = Value::Null;
            match meet().await {
                Met::Ready(fresh) => line = Some(fresh),
                Met::Absent => {}
                Met::Refused => {
                    AWAKE.store(false, Ordering::SeqCst);
                    return;
                }
            }
        }
        let Some(open) = &line else {
            let _ = tokio::time::timeout(Duration::from_secs(AGAIN), BELL.notified()).await;
            continue;
        };
        if want != shown {
            if show(open, &want).await.is_err() {
                line = None;
                sleep(1000).await;
                continue;
            }
            shown = want;
        }
        BELL.notified().await;
    }
}
