use crate::base::*;
use crate::rx;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

static FOLDER: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("yard-worlds"));
const MOST: u64 = 80 * 1024 * 1024;

pub fn file(id: &str) -> PathBuf {
    FOLDER.join(format!("{id}.json"))
}

fn checked(value: &Value) -> Option<Value> {
    if value["v"] != 1 || !value["land"].is_object() {
        return None;
    }
    let land: Map<String, Value> = value["land"].as_object()?.iter().filter(|(k, x)| rx!(r"^(?:\.(?:over|nether|end)-?\d{1,8})?$").is_match(k) && x.is_string()).map(|(k, x)| (k.clone(), x.clone())).collect();
    let head = land.get("").map(text_of).unwrap_or_default();
    if head.is_empty() {
        if !land.is_empty() {
            return None;
        }
    } else if !serde_json::from_str::<Value>(&head).ok()?["seed"].is_number() {
        return None;
    }
    let slice = value["slice"].as_str().unwrap_or("");
    (!head.is_empty() || !slice.is_empty()).then(|| json!({ "v": 1, "land": land, "slice": slice }))
}

pub fn read(file: &Path) -> Option<Value> {
    if fs::metadata(file).ok()?.len() > MOST {
        return None;
    }
    checked(&read_json(file)?)
}

fn write(file: &Path, world: &Value) -> bool {
    let text = world.to_string();
    if text.len() as u64 > MOST {
        return false;
    }
    fs::read(file).map(|was| was == text.as_bytes()).unwrap_or(false) || put_file(file, text.as_bytes()).is_ok()
}

pub fn copy(from: &Path, to: &Path) -> bool {
    read(from).map(|world| write(to, &world)).unwrap_or(false)
}

pub fn drop_world(id: &str) {
    if is_id(id) {
        remove(&file(id));
    }
}

pub fn keep(arg: &Value) -> bool {
    let id = arg.s("id");
    if !is_id(&id) || (id != "osy" && prof(&id).is_none()) {
        return false;
    }
    checked(&arg["world"]).map(|world| write(&file(&id), &world)).unwrap_or(false)
}

pub fn load(id: &str) -> Value {
    if is_id(id) {
        read(&file(id)).unwrap_or(Value::Null)
    } else {
        Value::Null
    }
}

pub fn list() -> Vec<String> {
    names(&FOLDER).into_iter().filter(|n| rx!(r"^[\w-]{1,80}\.json$").is_match(n)).map(|n| n[..n.len() - 5].to_string()).collect()
}
