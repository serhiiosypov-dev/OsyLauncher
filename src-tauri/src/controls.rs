use crate::base::*;
use crate::profiles::state;
use parking_lot::Mutex;
use serde_json::{json, Map, Value};
use std::path::PathBuf;
use std::sync::LazyLock;

const KEYS: &[(i64, &str)] = &[
    (0, "unknown"), (1, "escape"), (2, "1"), (3, "2"), (4, "3"), (5, "4"), (6, "5"), (7, "6"), (8, "7"), (9, "8"), (10, "9"), (11, "0"), (12, "minus"), (13, "equal"), (14, "backspace"), (15, "tab"),
    (16, "q"), (17, "w"), (18, "e"), (19, "r"), (20, "t"), (21, "y"), (22, "u"), (23, "i"), (24, "o"), (25, "p"), (26, "left.bracket"), (27, "right.bracket"), (28, "enter"), (29, "left.control"),
    (30, "a"), (31, "s"), (32, "d"), (33, "f"), (34, "g"), (35, "h"), (36, "j"), (37, "k"), (38, "l"), (39, "semicolon"), (40, "apostrophe"), (41, "grave.accent"), (42, "left.shift"), (43, "backslash"),
    (44, "z"), (45, "x"), (46, "c"), (47, "v"), (48, "b"), (49, "n"), (50, "m"), (51, "comma"), (52, "period"), (53, "slash"), (54, "right.shift"), (55, "keypad.multiply"), (56, "left.alt"), (57, "space"),
    (58, "caps.lock"), (59, "f1"), (60, "f2"), (61, "f3"), (62, "f4"), (63, "f5"), (64, "f6"), (65, "f7"), (66, "f8"), (67, "f9"), (68, "f10"), (69, "num.lock"), (70, "scroll.lock"), (71, "keypad.7"),
    (72, "keypad.8"), (73, "keypad.9"), (74, "keypad.subtract"), (75, "keypad.4"), (76, "keypad.5"), (77, "keypad.6"), (78, "keypad.add"), (79, "keypad.1"), (80, "keypad.2"), (81, "keypad.3"),
    (82, "keypad.0"), (83, "keypad.decimal"), (87, "f11"), (88, "f12"), (100, "f13"), (101, "f14"), (102, "f15"), (103, "f16"), (104, "f17"), (105, "f18"), (113, "f19"), (141, "keypad.equal"),
    (156, "keypad.enter"), (157, "right.control"), (181, "keypad.divide"), (183, "print.screen"), (184, "right.alt"), (197, "pause"), (199, "home"), (200, "up"), (201, "page.up"), (203, "left"),
    (205, "right"), (207, "end"), (208, "down"), (209, "page.down"), (210, "insert"), (211, "delete"), (219, "left.win"), (220, "right.win"), (221, "menu"),
];

const MOUSE: &[(i64, &str)] = &[(-100, "left"), (-99, "right"), (-98, "middle"), (-97, "4"), (-96, "5"), (-95, "6"), (-94, "7"), (-93, "8")];

const HABITS: [&str; 12] = [
    "mouseSensitivity", "invertYMouse", "invertXMouse", "mouseWheelSensitivity", "discrete_mouse_scroll", "rawMouseInput", "toggleCrouch", "toggleSprint", "toggleAttack", "toggleUse", "sprintWindow", "autoJump",
];

const SWAP_OLD: &str = "key_key.swapHands";
const SWAP: &str = "key_key.swapOffhand";
const NAMES_SINCE: i64 = 1519;

type Keys = Map<String, Value>;

fn name_of(code: i64) -> Option<String> {
    let find = |list: &[(i64, &str)], kind: &str| list.iter().find(|x| x.0 == code).map(|x| format!("key.{kind}.{}", x.1));
    find(KEYS, "keyboard").or_else(|| find(MOUSE, "mouse"))
}

fn code_of(name: &str) -> Option<i64> {
    let find = |list: &[(i64, &str)], kind: &str| list.iter().find(|x| name.strip_prefix(kind) == Some(x.1)).map(|x| x.0);
    find(KEYS, "key.keyboard.").or_else(|| find(MOUSE, "key.mouse."))
}

fn split(value: &str) -> (&str, &str) {
    value.split_once(':').unwrap_or((value, ""))
}

fn rows(text: &str) -> impl Iterator<Item = (&str, &str)> {
    text.lines().filter_map(|l| l.split_once(':')).map(|(k, v)| (k, v.trim_end()))
}

fn plain(value: &str) -> Option<String> {
    let (key, extra) = split(value);
    let name = match key.parse::<i64>() {
        Ok(code) => name_of(code)?,
        Err(_) => code_of(key).map(|_| key.to_string())?,
    };
    Some(if extra.is_empty() || extra == "NONE" { name } else { format!("{name}:{extra}") })
}

fn sound(key: &str, value: &str) -> bool {
    match key {
        "mouseSensitivity" | "mouseWheelSensitivity" => value.parse::<f64>().map(f64::is_finite).unwrap_or(false),
        "sprintWindow" => value.parse::<i64>().is_ok(),
        _ => value == "true" || value == "false",
    }
}

fn taken(text: &str) -> Keys {
    let mut out = Keys::new();
    for (key, value) in rows(text) {
        if key.starts_with("key_") {
            if let Some(value) = plain(value) {
                out.insert(if key == SWAP_OLD { SWAP } else { key }.into(), json!(value));
            }
        } else if HABITS.contains(&key) && sound(key, value) {
            out.insert(key.into(), json!(value));
        }
    }
    out
}

fn by_names(text: &str) -> bool {
    let keys: Vec<&str> = rows(text).filter(|(k, _)| k.starts_with("key_")).map(|x| x.1).collect();
    if let Some(value) = keys.first() {
        return split(value).0.parse::<i64>().is_err();
    }
    rows(text).find(|(k, _)| *k == "version").and_then(|x| x.1.parse::<i64>().ok()).unwrap_or(0) >= NAMES_SINCE
}

fn fill(text: &str, keys: &Keys, forge: bool) -> String {
    let names = by_names(text);
    let mut set: Vec<(&str, String)> = Vec::new();
    for (key, value) in keys {
        let value = text_of(value);
        if !key.starts_with("key_") {
            set.push((key, value));
            continue;
        }
        let (name, extra) = split(&value);
        if !extra.is_empty() && !forge {
            continue;
        }
        let Some(code) = code_of(name) else { continue };
        let written = if names { value.clone() } else { format!("{code}{}{extra}", if extra.is_empty() { "" } else { ":" }) };
        if key == SWAP {
            set.push((SWAP_OLD, written.clone()));
        }
        set.push((key, written));
    }
    if set.is_empty() { text.into() } else { crate::firstrun::put(text, &set) }
}

static FILE: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("controls.json"));
static BOOK: Mutex<()> = Mutex::new(());

struct Book {
    keys: Keys,
    was: Map<String, Value>,
}

fn open() -> Book {
    let all = read_json(&FILE).unwrap_or_default();
    let part = |key: &str| all[key].as_object().cloned().unwrap_or_default();
    Book { keys: part("keys"), was: part("was") }
}

fn close(book: &Book) -> Res<()> {
    put_file(&FILE, json!({ "keys": book.keys, "was": book.was }).to_string().as_bytes())
}

fn options(p: &Profile) -> PathBuf {
    p.dir().join("options.txt")
}

pub fn apply(p: &Profile) -> Res<()> {
    if !settings().one_controls {
        return Ok(());
    }
    let _one = BOOK.lock();
    let mut book = open();
    let text = read_text(&options(p)).unwrap_or_default();
    let next = fill(&text, &book.keys, matches!(p.loader.as_str(), "forge" | "neoforge"));
    if next != text {
        put_file(&options(p), next.as_bytes())?;
    }
    book.was.insert(p.id.clone(), Value::Object(taken(&next)));
    close(&book)
}

fn merge(keys: &mut Keys, was: &Keys, now: Keys) {
    for (key, value) in now {
        match was.get(&key) {
            Some(old) if *old == value => {}
            Some(_) => {
                keys.insert(key, value);
            }
            None => {
                keys.entry(key).or_insert(value);
            }
        }
    }
}

pub fn learn(id: &str) {
    if !settings().one_controls {
        return;
    }
    let Some(p) = prof(id) else { return };
    let _one = BOOK.lock();
    let mut book = open();
    let Some(Value::Object(was)) = book.was.shift_remove(id) else { return };
    merge(&mut book.keys, &was, taken(&read_text(&options(&p)).unwrap_or_default()));
    let _ = close(&book);
}

pub async fn sources() -> Res<Value> {
    blocking(|| {
        let mut list: Vec<Profile> = profiles().into_iter().filter(|p| taken(&read_text(&options(p)).unwrap_or_default()).keys().any(|k| k.starts_with("key_"))).collect();
        list.sort_by(|a, b| b.last_played.cmp(&a.last_played));
        Ok(json!(list.into_iter().map(|p| p.id).collect::<Vec<_>>()))
    })
    .await
}

pub fn share(from: &str) -> Res<Value> {
    let keys = if from.is_empty() { Keys::new() } else { taken(&read_text(&options(&need(from)?)).unwrap_or_default()) };
    {
        let _one = BOOK.lock();
        close(&Book { keys, was: Map::new() })?;
    }
    edit(|c| c.s.one_controls = true);
    save();
    Ok(state())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn keys(list: &[(&str, &str)]) -> Keys {
        list.iter().map(|(k, v)| (k.to_string(), json!(v))).collect()
    }

    #[test]
    fn reads_both_kinds() {
        let old = taken("version:1343\r\nkey_key.forward:17\r\nkey_key.attack:-100\r\nkey_key.swapHands:33\r\nkey_key.odd:9999\r\nmouseSensitivity:0.7\r\nfov:0.5\r\nkey_mod.x:45:CONTROL\r\n");
        let new = taken("version:4671\nkey_key.forward:key.keyboard.w\nkey_key.attack:key.mouse.left\nkey_key.swapOffhand:key.keyboard.f\nkey_key.odd:scancode.300\nmouseSensitivity:0.7\nfov:0.5\nkey_mod.x:key.keyboard.x:CONTROL\n");
        assert_eq!(old, new);
        assert_eq!(old.len(), 5);
    }

    #[test]
    fn writes_what_the_game_reads() {
        let all = keys(&[("key_key.forward", "key.keyboard.up"), ("key_key.swapOffhand", "key.mouse.4"), ("key_mod.x", "key.keyboard.x:CONTROL"), ("autoJump", "false")]);
        assert_eq!(fill("version:4671\nlang:ru_ru\nkey_key.forward:key.keyboard.w\n", &all, false), "version:4671\nlang:ru_ru\nkey_key.forward:key.keyboard.up\nkey_key.swapHands:key.mouse.4\nkey_key.swapOffhand:key.mouse.4\nautoJump:false\n");
        assert_eq!(fill("key_key.forward:17\nfov:0.0\n", &all, true), "key_key.forward:200\nfov:0.0\nkey_key.swapHands:-97\nkey_key.swapOffhand:-97\nkey_mod.x:45:CONTROL\nautoJump:false\n");
        assert_eq!(fill("lang:ru_ru\n", &keys(&[("key_key.jump", "key.keyboard.space")]), false), "lang:ru_ru\nkey_key.jump:57\n");
        assert_eq!(fill("version:3000\n", &keys(&[("key_key.jump", "key.keyboard.space")]), false), "version:3000\nkey_key.jump:key.keyboard.space\n");
        assert_eq!(fill("a:1", &Keys::new(), false), "a:1");
    }

    #[test]
    fn remembers_only_changes() {
        let mut all = keys(&[("a", "1"), ("b", "new"), ("c", "1")]);
        merge(&mut all, &keys(&[("a", "1"), ("b", "old"), ("c", "1")]), keys(&[("a", "2"), ("b", "old"), ("d", "4")]));
        assert_eq!(all, keys(&[("a", "2"), ("b", "new"), ("c", "1"), ("d", "4")]));
    }

    #[test]
    fn every_key_has_a_way_back() {
        for (code, _) in KEYS.iter().chain(MOUSE) {
            assert_eq!(code_of(&name_of(*code).unwrap()), Some(*code));
        }
    }
}
