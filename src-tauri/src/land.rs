use crate::base::*;
use crate::rx;
use parking_lot::Mutex;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::LazyLock;

static FOLDER: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("land"));
static LAST: LazyLock<Mutex<HashMap<String, i64>>> = LazyLock::new(Default::default);

pub fn is_land(key: &str) -> bool {
    rx!(r"^osy\.(?:land|guest)\.[A-Za-z0-9_.-]{1,180}$").is_match(key)
}

pub fn write(key: &str, value: Option<&str>) -> Res<()> {
    let file = FOLDER.join(key);
    match value {
        Some(text) => put_file(&file, text.as_bytes()),
        None => {
            erase(&file)?;
            Ok(())
        }
    }
}

pub fn put(arg: &Value) -> Res<Value> {
    let (key, turn) = (arg.s("key"), arg.i("turn"));
    if !is_land(&key) {
        return fail("Недопустимый участок мира");
    }
    let mut last = LAST.lock();
    if last.get(&key).copied().unwrap_or(0) > turn {
        return Ok(json!(true));
    }
    last.insert(key.clone(), turn);
    write(&key, arg["value"].as_str())?;
    Ok(json!(true))
}

pub fn all() -> Value {
    let mut out = Map::new();
    for key in names(&FOLDER).into_iter().filter(|n| is_land(n) && !n.ends_with(".tmp")) {
        if let Some(text) = read_text(&FOLDER.join(&key)) {
            out.insert(key, json!(text));
        }
    }
    Value::Object(out)
}

pub fn forget_turns() {
    LAST.lock().clear();
}

#[cfg(test)]
mod tests {
    use super::is_land;

    #[test]
    fn only_land() {
        assert!(is_land("osy.land.a1.over-12"));
        assert!(is_land("osy.guest.ffff.slice"));
        assert!(!is_land("osy.land.../x"));
        assert!(!is_land("osy-prefs"));
    }
}
