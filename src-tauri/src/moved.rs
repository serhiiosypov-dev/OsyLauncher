use crate::base::*;
use crate::land;
use crate::profiles::file_url;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::Path;

const PREFIX: &[u8] = b"_file://\0";

fn read_old(folder: &Path) -> Option<Map<String, Value>> {
    let copy = std::env::temp_dir().join(format!("osylauncher-move-{}", random_hex(6)));
    fs::create_dir_all(&copy).ok()?;
    for name in names(folder).into_iter().filter(|n| n != "LOCK") {
        let _ = fs::copy(folder.join(&name), copy.join(&name));
    }
    let done = std::panic::catch_unwind(|| read_store(&copy)).ok().flatten();
    remove(&copy);
    done
}

fn text(data: &[u8]) -> Option<String> {
    let (kind, body) = data.split_first()?;
    match kind {
        0 => String::from_utf16(&body.chunks_exact(2).map(|b| u16::from_le_bytes([b[0], b[1]])).collect::<Vec<_>>()).ok(),
        1 => Some(body.iter().map(|b| *b as char).collect()),
        _ => None,
    }
}

fn read_store(folder: &Path) -> Option<Map<String, Value>> {
    use rusty_leveldb::{LdbIterator, Options, DB};
    let options = Options { create_if_missing: false, ..Default::default() };
    let mut store = DB::open(folder, options).ok()?;
    let mut walk = store.new_iter().ok()?;
    let mut out = Map::new();
    while let Some((key, value)) = walk.next() {
        let Some(name) = key.strip_prefix(PREFIX).and_then(text) else { continue };
        if let Some(value) = text(&value) {
            out.insert(name, json!(value));
        }
    }
    Some(out)
}

fn renew(store: &mut Map<String, Value>) {
    let key = "osy-theme-v5";
    let Some(mut theme) = store.get(key).and_then(|t| serde_json::from_str::<Value>(t.as_str()?).ok()) else { return };
    if !theme.s("wallpaper").starts_with("file:") {
        return;
    }
    let file = names(&ROOT).into_iter().filter(|n| n.starts_with("theme-wallpaper.")).max_by_key(|n| mtime(&ROOT.join(n)));
    theme["wallpaper"] = json!(file.map(|n| file_url(&ROOT.join(n))).unwrap_or_default());
    store.insert(key.into(), json!(theme.to_string()));
}

pub fn script() -> Option<String> {
    if with(|c| c.get("movedIn")) == json!(true) {
        return None;
    }
    let folder = USER.join("Local Storage").join("leveldb");
    if !folder.exists() {
        return None;
    }
    let mut store = read_old(&folder)?;
    renew(&mut store);
    let lands: Vec<String> = store.keys().filter(|k| land::is_land(k)).cloned().collect();
    for key in lands {
        if let Some(text) = store.shift_remove(&key) {
            let _ = land::write(&key, text.as_str());
        }
    }
    Some(format!("window.osyMoving=true;(()=>{{if(location.hostname!=='tauri.localhost'||localStorage.getItem('osy-moved'))return;const all={};for(const[k,v]of Object.entries(all))try{{localStorage.setItem(k,v)}}catch{{}}localStorage.setItem('osy-moved','1')}})()", Value::Object(store)))
}

pub fn done() {
    if with(|c| c.get("movedIn")) == json!(true) {
        return;
    }
    edit(|c| c.set("movedIn", json!(true)));
    save();
    std::thread::spawn(|| {
        for name in ["Cache", "Code Cache", "GPUCache", "DawnGraphiteCache", "DawnWebGPUCache", "GrShaderCache", "GraphiteDawnCache", "ShaderCache", "GPUPersistentCache", "blob_storage", "Shared Dictionary", "Extension State"] {
            remove(&USER.join(name));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn two_kinds_of_text() {
        assert_eq!(text(&[1, b'a', 0xe9]).unwrap(), "aé");
        let mut wide = vec![0];
        wide.extend("Ося".encode_utf16().flat_map(|c| c.to_le_bytes()));
        assert_eq!(text(&wide).unwrap(), "Ося");
    }
}
