use crate::base::*;
use crate::rx;
use crate::system;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::Duration;

const KEY: &str = "Software\\Microsoft\\DirectX\\UserGpuPreferences";
const STRONG: &str = "GpuPreference=2;";

pub fn cards() -> Vec<String> {
    let list = system::cards();
    let was = with(|c| c.get("cards")).as_array().map(|x| x.iter().map(text_of).collect::<Vec<_>>()).unwrap_or_default();
    if list.is_empty() {
        return was;
    }
    if list != was {
        edit(|c| c.set("cards", json!(list)));
        save();
    }
    list
}

async fn real_java(java: &str) -> Option<PathBuf> {
    if Path::new(java).is_absolute() {
        return Some(PathBuf::from(java));
    }
    let mut command = tokio::process::Command::new(java);
    command.args(["-XshowSettings:properties", "-version"]).creation_flags(0x0800_0000).kill_on_drop(true);
    let out = tokio::time::timeout(Duration::from_secs(15), command.output()).await.ok()?.ok()?;
    let text = String::from_utf8_lossy(&out.stderr).into_owned();
    let file = PathBuf::from(rx!(r"java\.home\s*=\s*(.+)").captures(&text)?[1].trim()).join("bin").join("java.exe");
    file.exists().then_some(file)
}

fn mine() -> Vec<String> {
    with(|c| c.get("gpuPaths")).as_array().map(|x| x.iter().map(text_of).collect()).unwrap_or_default()
}

pub async fn strong(java: &str) {
    if !settings().strong_gpu || cards().len() < 2 {
        return;
    }
    let Some(file) = real_java(java).await.map(|f| show_path(&f)) else { return };
    let Ok(key) = system::registry(KEY) else { return };
    if key.get_value::<String, _>(&file).map(|v| v.contains("GpuPreference=")).unwrap_or(false) {
        return;
    }
    let done = key.set_value(&file, &STRONG).is_ok();
    if done {
        let mut list = mine();
        if !list.contains(&file) {
            list.push(file);
            let from = list.len().saturating_sub(40);
            edit(|c| c.set("gpuPaths", json!(list[from..])));
            save();
        }
    }
    note(&format!("Мощная видеокарта для игры: {}", if done { "включена" } else { "Windows не дала включить" }));
}

pub fn release() {
    let list = mine();
    if list.is_empty() {
        return;
    }
    if let Ok(key) = system::registry(KEY) {
        for file in &list {
            if key.get_value::<String, _>(file).map(|v| v.contains(STRONG)).unwrap_or(false) {
                let _ = key.delete_value(file);
            }
        }
    }
    edit(|c| c.set("gpuPaths", Value::Null));
    save();
}

pub fn start() {
    std::thread::spawn(|| {
        std::thread::sleep(Duration::from_secs(3));
        cards();
    });
}
