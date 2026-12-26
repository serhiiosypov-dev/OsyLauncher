use crate::archive::Zip;
use crate::base::*;
use crate::rx;
use serde_json::{json, Map, Value};
use std::path::Path;

const MAX_TEXT: u64 = 1 << 20;
const MAX_ICON: u64 = 3 << 20;

#[derive(Clone, Default, Debug)]
pub struct Info {
    pub known: bool,
    pub broken: bool,
    pub library: bool,
    pub exact: bool,
    pub id: String,
    pub name: String,
    pub version: String,
    pub desc: String,
    pub url: String,
    pub loader_need: String,
    pub authors: Vec<String>,
    pub loaders: Vec<String>,
    pub needs: Vec<String>,
    pub gives: Vec<String>,
    pub raw_icon: Option<Vec<u8>>,
    pub icon: String,
}

impl Info {
    pub fn show(&self) -> Value {
        json!({
            "known": self.known, "broken": self.broken, "library": self.library, "exact": self.exact, "id": self.id, "name": self.name,
            "version": self.version, "desc": self.desc, "authors": self.authors, "loaders": self.loaders, "url": self.url, "icon": self.icon,
            "loaderNeed": self.loader_need
        })
    }
}

fn least(text: &str) -> String {
    rx!(r"(?:>=?|~|\^|=|[\[(]|^)\s*v?(\d+(?:\.\d+)*)").captures(text.trim()).map(|m| m[1].to_string()).unwrap_or_default()
}

pub fn at_least(range: &Value) -> String {
    match range {
        Value::Array(list) => {
            let mut all: Vec<String> = list.iter().map(|x| least(&text_of(x))).collect();
            if all.is_empty() || all.iter().any(String::is_empty) {
                return String::new();
            }
            all.sort_by(|a, b| numeric_order(a, b));
            all.remove(0)
        }
        Value::Object(_) => String::new(),
        other => least(&text_of(other)),
    }
}

pub fn loose_json(text: &str) -> Option<Value> {
    let text = text.trim_start_matches('\u{feff}');
    if let Ok(value) = serde_json::from_str(text) {
        return Some(value);
    }
    let (mut out, mut inside) = (String::with_capacity(text.len()), false);
    let mut chars = text.chars();
    while let Some(c) = chars.next() {
        if inside && c == '\\' {
            out.push(c);
            if let Some(next) = chars.next() {
                out.push(next);
            }
            continue;
        }
        if c == '"' {
            inside = !inside;
        }
        if inside && c < ' ' {
            match c {
                '\n' => out.push_str("\\n"),
                '\t' => out.push_str("\\t"),
                _ => {}
            }
        } else {
            out.push(c);
        }
    }
    serde_json::from_str(&rx!(r",(\s*[}\]])").replace_all(&out, "$1")).ok()
}

struct Toml {
    text: Vec<char>,
    at: usize,
}

impl Toml {
    fn line(&self) -> usize {
        self.text[self.at..].iter().position(|c| *c == '\n').map(|n| self.at + n).unwrap_or(self.text.len())
    }
    fn is(&self, at: usize, what: &str) -> bool {
        what.chars().enumerate().all(|(i, c)| self.text.get(at + i) == Some(&c))
    }
    fn unescape(body: &str) -> String {
        let body = rx!(r"\\\n\s*").replace_all(body, "");
        let mut out = String::new();
        let mut chars = body.chars().peekable();
        while let Some(c) = chars.next() {
            if c != '\\' {
                out.push(c);
                continue;
            }
            match chars.next() {
                Some('n') => out.push('\n'),
                Some('t') => out.push('\t'),
                Some('r') | Some('b') | Some('f') | None => {}
                Some('u') => {
                    let code: String = chars.clone().take(4).collect();
                    match u32::from_str_radix(&code, 16).ok().filter(|_| code.len() == 4) {
                        Some(n) => {
                            out.push(char::from_u32(n).unwrap_or(' '));
                            chars.nth(3);
                        }
                        None => out.push('u'),
                    }
                }
                Some(other) => out.push(other),
            }
        }
        out
    }
    fn quoted(&mut self) -> String {
        for quote in ["\"\"\"", "'''"] {
            if self.is(self.at, quote) {
                let from = self.at + 3;
                let end = (from..self.text.len()).find(|i| self.is(*i, quote));
                let mut body: String = self.text[from..end.unwrap_or(self.text.len())].iter().collect();
                if let Some(rest) = body.strip_prefix('\n') {
                    body = rest.to_string();
                }
                match end {
                    None => self.at = self.text.len(),
                    Some(end) => {
                        let mark = quote.chars().next().unwrap();
                        let mut extra = 0;
                        while extra < 2 && self.text.get(end + 3 + extra) == Some(&mark) {
                            body.push(mark);
                            extra += 1;
                        }
                        self.at = end + 3 + extra;
                    }
                }
                return if quote.starts_with('"') { Self::unescape(&body) } else { body };
            }
        }
        let quote = self.text[self.at];
        let mut k = self.at + 1;
        while k < self.text.len() && self.text[k] != quote && self.text[k] != '\n' {
            k += if quote == '"' && self.text[k] == '\\' { 2 } else { 1 };
        }
        let end = k.min(self.text.len());
        let body: String = self.text[(self.at + 1).min(end)..end].iter().collect();
        self.at = k + 1;
        if quote == '"' {
            Self::unescape(&body)
        } else {
            body
        }
    }
}

pub fn toml(text: &str) -> Value {
    let text = text.trim_start_matches('\u{feff}').replace("\r\n", "\n").replace('\r', "\n");
    let mut t = Toml { text: text.chars().collect(), at: 0 };
    let mut root = Map::new();
    let mut place: Option<(String, bool)> = None;
    fn put(root: &mut Map<String, Value>, place: &Option<(String, bool)>, key: String, value: Value) {
        match place {
            None => {
                root.insert(key, value);
            }
            Some((name, true)) => {
                if let Some(last) = root.get_mut(name).and_then(|x| x.as_array_mut()).and_then(|x| x.last_mut()) {
                    last[key] = value;
                }
            }
            Some((name, false)) => root[name][key] = value,
        }
    }
    while t.at < t.text.len() {
        let c = t.text[t.at];
        if c.is_whitespace() {
            t.at += 1;
            continue;
        }
        if c == '#' {
            t.at = t.line();
            continue;
        }
        if c == '[' {
            let end = t.line();
            let row: String = t.text[t.at..end].iter().collect();
            t.at = end;
            let Some(m) = rx!(r"^\[(\[)?\s*([^\]]+?)\s*\]").captures(&row) else { continue };
            let name = m[2].replace(['"', '\''], "");
            if m.get(1).is_some() {
                if !root.get(&name).map(Value::is_array).unwrap_or(false) {
                    root.insert(name.clone(), json!([]));
                }
                root[&name].as_array_mut().unwrap().push(json!({}));
                place = Some((name, true));
            } else {
                root.insert(name.clone(), json!({}));
                place = Some((name, false));
            }
            continue;
        }
        let end = t.line();
        let Some(eq) = t.text[t.at..end].iter().position(|c| *c == '=').map(|n| t.at + n) else {
            t.at = end;
            continue;
        };
        let key: String = t.text[t.at..eq].iter().collect();
        let key = key.trim().trim_matches(['"', '\'']).to_string();
        t.at = eq + 1;
        while matches!(t.text.get(t.at), Some(' ') | Some('\t')) {
            t.at += 1;
        }
        let value = match t.text.get(t.at) {
            Some('"') | Some('\'') => json!(t.quoted()),
            Some(&open) if open == '[' || open == '{' => {
                let shut = if open == '[' { ']' } else { '}' };
                let (mut list, mut deep) = (Vec::new(), 0);
                while t.at < t.text.len() {
                    let c = t.text[t.at];
                    if c == '"' || c == '\'' {
                        list.push(json!(t.quoted()));
                        continue;
                    }
                    if c == '#' {
                        t.at = t.line();
                        continue;
                    }
                    if c == open {
                        deep += 1;
                    } else if c == shut {
                        deep -= 1;
                        if deep == 0 {
                            t.at += 1;
                            break;
                        }
                    }
                    t.at += 1;
                }
                if open == '[' {
                    Value::Array(list)
                } else {
                    json!({})
                }
            }
            _ => {
                let end = t.line();
                let row: String = t.text[t.at..end].iter().collect();
                t.at = end;
                json!(rx!(r"\s+#.*$").replace(&row, "").trim())
            }
        };
        put(&mut root, &place, key, value);
    }
    Value::Object(root)
}

pub fn manifest_of(text: &str) -> Value {
    let mut out = Map::new();
    let text = text.replace("\r\n", "\n").replace('\r', "\n").replace("\n ", "");
    for row in text.split('\n') {
        if let Some(m) = rx!(r"^([\w-]+):\s*(.*)$").captures(row) {
            if !out.contains_key(&m[1]) {
                out.insert(m[1].to_string(), json!(m[2].trim()));
            }
        }
    }
    Value::Object(out)
}

pub fn clean(value: &Value, max: usize) -> String {
    clean_text(&text_of(value), max)
}

pub fn clean_text(text: &str, max: usize) -> String {
    let text = rx!(r"§.").replace_all(text, "");
    let text = rx!("[\u{0}-\u{9}\u{b}-\u{1f}\u{7f}\u{202a}-\u{202e}\u{2066}-\u{2069}]").replace_all(&text, " ");
    cut(rx!(r" +").replace_all(&text, " ").trim(), max)
}

fn link(value: &Value) -> String {
    match url::Url::parse(text_of(value).trim()) {
        Ok(u) if matches!(u.scheme(), "http" | "https") && u.username().is_empty() && u.password().is_none() => cut(u.as_str(), 400),
        _ => String::new(),
    }
}

fn first_link(contact: &Value) -> String {
    ["homepage", "sources", "issues"].iter().map(|k| link(&contact[*k])).find(|x| !x.is_empty()).unwrap_or_default()
}

fn people(value: &Value) -> Vec<String> {
    let list: Vec<Value> = match value {
        Value::Array(list) => list.clone(),
        Value::String(s) => rx!(r"\s*,\s*|\s+and\s+").split(s).map(|x| json!(x)).collect(),
        _ => vec![],
    };
    list.iter().map(|x| clean(if x.is_object() { &x["name"] } else { x }, 60)).filter(|x| !x.is_empty()).take(12).collect()
}

fn widest(icon: &Value) -> String {
    match icon {
        Value::String(s) => s.clone(),
        Value::Object(all) => {
            let mut sizes: Vec<(f64, &String)> = all.keys().filter_map(|k| k.parse().ok().map(|n| (n, k))).collect();
            sizes.sort_by(|a, b| a.0.total_cmp(&b.0));
            sizes.iter().find(|(n, _)| *n >= 64.0).or(sizes.last()).map(|(_, k)| text_of(&all[*k])).unwrap_or_default()
        }
        _ => String::new(),
    }
}

#[derive(Default)]
struct Raw {
    id: Value,
    name: Value,
    version: Value,
    desc: Value,
    authors: Vec<String>,
    url: String,
    icon: String,
    needs: Vec<Value>,
    gives: Vec<Value>,
    loader_need: String,
}

fn or(a: &Value, b: &Value) -> Value {
    if text_of(a).is_empty() {
        b.clone()
    } else {
        a.clone()
    }
}

fn read_fabric(text: &str) -> Option<Raw> {
    let m = loose_json(text)?;
    let needs = &m["depends"];
    Some(Raw {
        id: m["id"].clone(),
        name: m["name"].clone(),
        version: m["version"].clone(),
        desc: m["description"].clone(),
        authors: people(&m["authors"]),
        url: first_link(&m["contact"]),
        icon: widest(&m["icon"]),
        needs: needs.as_object().map(|x| x.keys().map(|k| json!(k)).collect()).unwrap_or_default(),
        gives: m.list("provides"),
        loader_need: at_least(if needs.has("fabricloader") { &needs["fabricloader"] } else { &needs["fabric-loader"] }),
    })
}

fn read_quilt(text: &str) -> Option<Raw> {
    let q = loose_json(text)?["quilt_loader"].clone();
    let m = &q["metadata"];
    let id = |d: &Value| if d.is_string() { d.clone() } else { d["id"].clone() };
    let depends = q.list("depends");
    Some(Raw {
        id: q["id"].clone(),
        name: m["name"].clone(),
        version: q["version"].clone(),
        desc: m["description"].clone(),
        authors: people(&Value::Array(m["contributors"].as_object().map(|x| x.keys().map(|k| json!(k)).collect()).unwrap_or_default())),
        url: first_link(&m["contact"]),
        icon: widest(&m["icon"]),
        needs: depends.iter().map(id).collect(),
        gives: q.list("provides").iter().map(id).collect(),
        loader_need: depends.iter().find(|d| d["id"] == "quilt_loader").map(|d| at_least(&d["versions"])).unwrap_or_default(),
    })
}

fn read_forge(text: &str) -> Option<Raw> {
    let t = toml(text);
    let mods = t.list("mods");
    let m = mods.first()?;
    let deps = t.list(&format!("dependencies.{}", m.s("modId")));
    let kind = |d: &Value| if d.has("type") { d.s("type") } else { "required".into() };
    let need = deps.iter().find(|d| matches!(d.s("modId").as_str(), "forge" | "neoforge") && d.s("mandatory") != "false" && kind(d) == "required");
    let authors = [&m["authors"], &t["authors"], &m["credits"]].into_iter().find(|x| !x.is_null() && **x != "").cloned().unwrap_or_default();
    Some(Raw {
        id: m["modId"].clone(),
        name: m["displayName"].clone(),
        version: m["version"].clone(),
        desc: m["description"].clone(),
        authors: people(&authors),
        url: [link(&m["displayURL"]), link(&t["displayURL"]), link(&t["issueTrackerURL"])].into_iter().find(|x| !x.is_empty()).unwrap_or_default(),
        icon: text_of(&or(&m["logoFile"], &t["logoFile"])),
        needs: deps.iter().filter(|d| d.s("mandatory") == "true" || d.s("type") == "required").map(|d| d["modId"].clone()).collect(),
        gives: mods.iter().skip(1).map(|x| x["modId"].clone()).collect(),
        loader_need: need.map(|d| at_least(&d["versionRange"])).unwrap_or_default(),
    })
}

fn read_old(text: &str) -> Option<Raw> {
    let raw = loose_json(text)?;
    let list = if raw.is_array() { raw } else if raw.has("modList") { raw["modList"].clone() } else { raw["modlist"].clone() };
    let m = list.get(0)?;
    let authors = ["authorList", "authors", "author"].iter().map(|k| &m[*k]).find(|x| !x.is_null()).cloned().unwrap_or_default();
    Some(Raw {
        id: m["modid"].clone(),
        name: m["name"].clone(),
        version: m["version"].clone(),
        desc: m["description"].clone(),
        authors: people(&authors),
        url: link(&m["url"]),
        icon: m.s("logoFile"),
        ..Default::default()
    })
}

fn read_lite(text: &str) -> Option<Raw> {
    let m = loose_json(text)?;
    Some(Raw { id: m["name"].clone(), name: or(&m["displayName"], &m["name"]), version: m["version"].clone(), desc: m["description"].clone(), authors: people(&m["author"]), url: link(&m["url"]), ..Default::default() })
}

type Reader = fn(&str) -> Option<Raw>;
const KINDS: [(&str, &str, &str, Reader); 6] = [
    ("fabric", "fabric.mod.json", "fabric", read_fabric),
    ("quilt", "quilt.mod.json", "quilt", read_quilt),
    ("neoforge", "META-INF/neoforge.mods.toml", "neoforge", read_forge),
    ("forge", "META-INF/mods.toml", "forge", read_forge),
    ("old", "mcmod.info", "forge", read_old),
    ("lite", "litemod.json", "liteloader", read_lite),
];

pub fn read_jar(file: &Path, loader: &str) -> Info {
    let Ok(mut zip) = Zip::open(file) else { return Info { broken: true, ..Default::default() } };
    let manifest = manifest_of(&zip.text("META-INF/MANIFEST.MF"));
    let first: &[&str] = match loader {
        "quilt" => &["quilt", "fabric"],
        "neoforge" => &["neoforge", "forge"],
        "forge" => &["forge", "old"],
        "fabric" => &["fabric", "quilt"],
        _ => &[],
    };
    let mut kinds: Vec<_> = KINDS.iter().filter(|k| zip.has(k.1)).collect();
    kinds.sort_by_key(|k| first.iter().position(|x| *x == k.0).unwrap_or(9));
    let mut found = None;
    for kind in &kinds {
        let raw = (kind.3)(&zip.text(kind.1)).filter(|r| !text_of(&r.id).is_empty() || !text_of(&r.name).is_empty());
        if let Some(raw) = raw {
            found = Some((raw, kind.2, !matches!(kind.0, "old" | "lite")));
            break;
        }
    }
    let mut loaders: Vec<String> = Vec::new();
    for kind in &kinds {
        if !loaders.iter().any(|l| l == kind.2) {
            loaders.push(kind.2.into());
        }
    }
    let jar_version = or(&manifest["Implementation-Version"], &manifest["Specification-Version"]);
    let Some((raw, spoke, exact)) = found else {
        return Info {
            library: rx!(r"(?i)^(GAME)?LIBRARY$|^LANGPROVIDER$").is_match(&manifest.s("FMLModType")),
            loaders,
            name: clean(&or(&manifest["Implementation-Title"], &manifest["Specification-Title"]), 80),
            version: clean(&jar_version, 60),
            ..Default::default()
        };
    };
    let icon = raw.icon.replace('\\', "/");
    let icon = icon.strip_prefix("./").or_else(|| icon.strip_prefix('/')).unwrap_or(&icon).to_string();
    let raw_icon = if rx!(r"(?i)\.(png|jpe?g)$").is_match(&icon) { zip.read(&icon, MAX_ICON) } else { None };
    let ids = |list: &[Value]| -> Vec<String> {
        list.iter()
            .map(|x| clean(x, 80))
            .filter(|x| !x.is_empty() && !matches!(x.as_str(), "minecraft" | "java" | "fabricloader" | "fabric-loader" | "quilt_loader" | "forge" | "neoforge"))
            .take(80)
            .collect()
    };
    let version = text_of(&raw.version);
    let version = if version.contains("${") || version.starts_with('@') || version.contains('%') { jar_version } else { raw.version.clone() };
    Info {
        known: true,
        id: clean(&raw.id, 80),
        name: clean(&or(&raw.name, &raw.id), 80),
        version: clean(&version, 60),
        desc: clean(&raw.desc, 2000),
        authors: raw.authors,
        loaders,
        url: raw.url,
        raw_icon,
        needs: ids(&raw.needs),
        gives: ids(&raw.gives),
        loader_need: if spoke == loader { raw.loader_need } else { String::new() },
        exact: exact && (spoke == loader || loader == "quilt" && spoke == "fabric" || loader == "neoforge" && spoke == "forge"),
        ..Default::default()
    }
}

fn flat(text: &Value) -> String {
    match text {
        Value::String(s) => s.clone(),
        Value::Array(list) => list.iter().map(flat).collect(),
        Value::Object(_) => {
            let own = ["text", "fallback", "translate"].iter().map(|k| &text[*k]).find(|x| !x.is_null() && **x != "").map(flat).unwrap_or_default();
            own + &flat(&text["extra"])
        }
        _ => String::new(),
    }
}

pub fn read_pack(file: &Path, folder: bool) -> Info {
    let (meta, icon) = if folder {
        let read = |name: &str, limit: u64| std::fs::metadata(file.join(name)).ok().filter(|m| m.len() <= limit).and_then(|_| std::fs::read(file.join(name)).ok());
        (read("pack.mcmeta", MAX_TEXT), read("pack.png", MAX_ICON))
    } else {
        let Ok(mut zip) = Zip::open(file) else { return Info { broken: true, ..Default::default() } };
        (zip.read("pack.mcmeta", MAX_TEXT), zip.read("pack.png", MAX_ICON))
    };
    let desc = meta.and_then(|b| loose_json(&String::from_utf8_lossy(&b))).map(|m| clean_text(&flat(&m["pack"]["description"]), 600)).unwrap_or_default();
    Info { known: !desc.is_empty() || icon.is_some(), desc, raw_icon: icon, ..Default::default() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_toml_like_the_game() {
        let t = toml("modLoader=\"javafml\"\nlicense='MIT' # ok\n[[mods]]\nmodId=\"create\"\nversion=\"${file.jarVersion}\"\ndescription='''\nFirst\nSecond'''\nauthors=\"A, B and C\"\n[[dependencies.create]]\nmodId=\"forge\"\nmandatory=true\nversionRange=\"[47.1.3,)\"\n[[mods]]\nmodId=\"second\"\n");
        assert_eq!(t["mods"][0]["modId"], "create");
        assert_eq!(t["mods"][0]["description"], "First\nSecond");
        assert_eq!(t["mods"][1]["modId"], "second");
        assert_eq!(t["dependencies.create"][0]["mandatory"], "true");
        let raw = read_forge("[[mods]]\nmodId=\"a\"\n[[dependencies.a]]\nmodId=\"forge\"\nmandatory=true\nversionRange=\"[47.1.3,)\"").unwrap();
        assert_eq!(raw.loader_need, "47.1.3");
    }

    #[test]
    fn forgives_broken_json() {
        let v = loose_json("{\"a\": \"one\ntwo\", \"b\": [1,2,],}").unwrap();
        assert_eq!(v["a"], "one\ntwo");
        assert_eq!(v["b"][1], 2);
    }

    #[test]
    fn lowest_bound() {
        assert_eq!(at_least(&json!(">=0.16.0")), "0.16.0");
        assert_eq!(at_least(&json!("~0.15")), "0.15");
        assert_eq!(at_least(&json!("[47.2,)")), "47.2");
        assert_eq!(at_least(&json!([">=0.15.10", ">=0.9"])), "0.9");
        assert_eq!(at_least(&json!("*")), "");
    }
}
