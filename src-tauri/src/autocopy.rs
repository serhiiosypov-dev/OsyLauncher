use crate::base::*;
use crate::files::{free_bytes, measure, Halt};
use crate::saves::{copy_world, world_backup_root, world_backups};
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::sync::Notify;

const HOUR: i64 = 3_600_000;
const GB: u64 = 1_073_741_824;
const KEEP: usize = 3;

struct Job {
    halt: AtomicBool,
    done: AtomicBool,
    bell: Notify,
}

static JOB: Mutex<Option<Arc<Job>>> = Mutex::new(None);

async fn finished(job: &Job) {
    while !job.done.load(Ordering::SeqCst) {
        let _ = tokio::time::timeout(std::time::Duration::from_millis(200), job.bell.notified()).await;
    }
}

pub async fn stop() {
    let job = JOB.lock().clone();
    if let Some(job) = job {
        job.halt.store(true, Ordering::SeqCst);
        finished(&job).await;
    }
}

pub fn halt() {
    if let Some(job) = JOB.lock().as_ref() {
        job.halt.store(true, Ordering::SeqCst);
    }
}

fn warn() {
    if now() - with(|c| c.get("noRoomSaid")).as_i64().unwrap_or(0) < 7 * 24 * HOUR {
        return;
    }
    edit(|c| c.set("noRoomSaid", json!(now())));
    save();
    notice("После игры скопированы не все миры: на диске мало места. Освободите место, и копии пойдут снова.");
}

async fn work(id: &str, since: i64, job: &Arc<Job>, rest: i64) -> i64 {
    let halted = {
        let (job, id) = (job.clone(), id.to_string());
        move || job.halt.load(Ordering::SeqCst) || LIVE.playing(&id)
    };
    let mut left = rest;
    while left > 0 {
        if job.halt.load(Ordering::SeqCst) {
            return 0;
        }
        sleep(100).await;
        left -= 100;
    }
    let Some(p) = prof(id) else { return 0 };
    let saves = p.dir().join("saves");
    let (mut made, mut tight) = (0, false);
    for name in folders(&saves).into_iter().filter(|n| !n.starts_with(".osy-")) {
        if halted() {
            return made;
        }
        let world = saves.join(&name);
        let at = mtime(&world.join("level.dat"));
        if at == 0 || at < since - 5000 {
            continue;
        }
        let root = world_backup_root(id, &name);
        if world_backups(&root).first().and_then(|b| parse_time(&b.created)).map(|t| now() - t < 20 * HOUR).unwrap_or(false) {
            continue;
        }
        let size = measure(&world).await.bytes;
        if free_bytes(&saves).map(|free| free < size + 5 * GB).unwrap_or(false) {
            tight = true;
            continue;
        }
        let stop: Halt = Arc::new(halted.clone());
        match copy_world(&p, &name, json!({ "automatic": true, "after": true }), Some(stop)).await {
            Ok(id) if id.is_empty() => return made,
            Ok(_) => made += 1,
            Err(_) => continue,
        }
        for old in world_backups(&root).into_iter().filter(|b| b.after).skip(if size > 2 * GB { 1 } else { KEEP }) {
            let _ = erase_later(root.join(old.id)).await;
        }
    }
    if tight {
        warn();
    } else if made > 0 && !with(|c| c.get("noRoomSaid")).is_null() {
        edit(|c| c.set("noRoomSaid", Value::Null));
        save();
    }
    made
}

pub async fn copy_now(id: String, since: i64, rest: i64) -> i64 {
    let job = Arc::new(Job { halt: AtomicBool::new(false), done: AtomicBool::new(false), bell: Notify::new() });
    loop {
        let was = {
            let mut now = JOB.lock();
            match now.clone() {
                Some(was) => was,
                None => {
                    if since == 0 || !settings().world_copies || LIVE.files_busy.load(Ordering::SeqCst) {
                        return 0;
                    }
                    *now = Some(job.clone());
                    break;
                }
            }
        };
        finished(&was).await;
        if was.halt.load(Ordering::SeqCst) {
            return 0;
        }
    }
    let made = work(&id, since, &job, rest).await;
    *JOB.lock() = None;
    job.done.store(true, Ordering::SeqCst);
    job.bell.notify_waiters();
    made
}

pub fn copy_worlds(id: &str, since: i64, rest: i64) {
    tauri::async_runtime::spawn(copy_now(id.to_string(), since, rest));
}
