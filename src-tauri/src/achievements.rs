use crate::base::*;
use crate::blocks::{split_id, Art, Jar, Picture, Pixels};
use crate::minecraft::{dashed, offline_uuid};
use crate::nbt::read_nbt_file;
use crate::rx;
use crate::view::game_jars;
use base64::{engine::general_purpose::STANDARD, Engine};
use parking_lot::Mutex;
use regex::Regex;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::sync::{Arc, LazyLock};

type Lang = HashMap<String, String>;

static CACHE: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("cache").join("achievements"));
static JOURNAL: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("achievements-live.json"));

fn wanted() -> &'static Regex {
    rx!(r"^(?:data|assets)/([\w.-]+)/(?:advancements?/.+\.json|lang/\w+\.(?:json|lang)|textures/(?:item|items|block|blocks)/.+\.png|models/.+\.json|blockstates/.+\.json|textures/entity/banner/\w+\.png)$")
}

fn lang_of(locale: &str) -> &'static str {
    match locale {
        "ru" => "ru_ru",
        "uk" => "uk_ua",
        _ => "en_us",
    }
}

fn mod_jars(p: &Profile) -> Vec<String> {
    let mut all: Vec<String> = names(&p.dir().join("mods")).into_iter().filter(|n| n.ends_with(".jar")).collect();
    all.sort();
    all
}

fn stamp_of(p: &Profile) -> String {
    let size = |f: &Path| std::fs::metadata(f).map(|m| m.len()).unwrap_or(0);
    let mut parts = vec![json!("знамёна"), json!(lang_of(&locale())), json!(game_lang(p))];
    for file in game_jars(p) {
        parts.push(json!([show_path(&file), size(&file)]));
    }
    for name in mod_jars(p) {
        parts.push(json!([name, size(&p.dir().join("mods").join(&name))]));
    }
    sha1_hex(Value::Array(parts).to_string().as_bytes())[..20].to_string()
}

fn game_lang(p: &Profile) -> String {
    read_text(&p.dir().join("options.txt")).and_then(|t| rx!(r"(?m)^lang:(\w+)").captures(&t).map(|m| m[1].to_lowercase())).unwrap_or_else(|| "en_us".into())
}

fn parse_lang(data: &[u8], legacy: bool) -> Lang {
    let text = String::from_utf8_lossy(data);
    let text = text.trim_start_matches('\u{feff}');
    if !legacy {
        return serde_json::from_str::<Value>(text).ok().and_then(|v| v.as_object().map(|m| m.iter().filter(|(_, x)| x.is_string()).map(|(k, x)| (k.clone(), text_of(x))).collect())).unwrap_or_default();
    }
    text.lines().filter(|l| !l.starts_with('#')).filter_map(|l| l.split_once('=')).filter(|(k, _)| !k.is_empty()).map(|(k, v)| (k.to_string(), v.to_string())).collect()
}

fn asset_lang(p: &Profile, code: &str) -> Lang {
    let mut found: Vec<String> = Vec::new();
    for jar in game_jars(p) {
        let folder = jar.parent().unwrap();
        found.push(file_name(folder));
        for name in names(folder).into_iter().filter(|n| n.ends_with(".json")) {
            let id = read_json(&folder.join(name)).map(|v| v["assetIndex"].s("id")).unwrap_or_default();
            if !id.is_empty() {
                found.push(id);
            }
        }
    }
    for name in found {
        let Some(index) = read_json(&ROOT.join("assets").join("indexes").join(format!("{name}.json"))) else { continue };
        for (ext, legacy) in [("json", false), ("lang", true)] {
            let hash = index["objects"][format!("minecraft/lang/{code}.{ext}")].s("hash");
            if crate::net::is_sum(&hash, 40) {
                if let Ok(data) = std::fs::read(ROOT.join("assets").join("objects").join(&hash[..2]).join(&hash)) {
                    return parse_lang(&data, legacy);
                }
            }
        }
    }
    Lang::new()
}

type Places = Vec<(Rc<Jar>, String, bool)>;

struct Index {
    lang: HashMap<String, Places>,
    advancements: Vec<(String, Places)>,
}

fn index_of(jars: &[Rc<Jar>]) -> Index {
    let mut lang: HashMap<String, Places> = HashMap::new();
    let (mut order, mut advancements): (Vec<String>, HashMap<String, Places>) = (Vec::new(), HashMap::new());
    for jar in jars {
        let mut keys: Vec<&String> = jar.keys().collect();
        keys.sort();
        for key in keys {
            if let Some(m) = rx!(r"^assets/[\w.-]+/lang/(\w+)\.(json|lang)$").captures(key) {
                lang.entry(m[1].to_lowercase()).or_default().push((jar.clone(), key.clone(), &m[2] == "lang"));
            } else if let Some(m) = rx!(r"^(?:data|assets)/([\w.-]+)/advancements?/(.+)\.json$").captures(key) {
                if m[2].starts_with("recipes/") {
                    continue;
                }
                let id = format!("{}:{}", &m[1], &m[2]);
                if !advancements.contains_key(&id) {
                    order.push(id.clone());
                }
                advancements.entry(id).or_default().push((jar.clone(), key.clone(), false));
            }
        }
    }
    let advancements = order.into_iter().map(|id| (id.clone(), advancements.remove(&id).unwrap())).collect();
    Index { lang, advancements }
}

fn langs(p: &Profile, index: &Index, code: &str) -> Lang {
    let mut out = Lang::new();
    let from = |c: &str, out: &mut Lang| {
        for (jar, key, legacy) in index.lang.get(c).into_iter().flatten().rev() {
            if let Some(data) = jar.read(key) {
                out.extend(parse_lang(&data, *legacy));
            }
        }
    };
    from("en_us", &mut out);
    if code != "en_us" {
        out.extend(asset_lang(p, code));
        from(code, &mut out);
    }
    out
}

fn words(value: &Value, lang: &Lang, depth: u32) -> String {
    if depth > 6 {
        return String::new();
    }
    match value {
        Value::Null => String::new(),
        Value::Array(list) => list.iter().map(|v| words(v, lang, depth + 1)).collect(),
        Value::Object(_) => {
            let mut out = String::new();
            let key = value.s("translate");
            if !key.is_empty() {
                let args: Vec<String> = value.list("with").iter().map(|v| words(v, lang, depth + 1)).collect();
                let mut next = 0;
                let text = lang.get(&key).cloned().or_else(|| value["fallback"].as_str().map(String::from)).unwrap_or(key);
                out = rx!(r"%(?:(\d+)\$)?s")
                    .replace_all(&text, |m: &regex::Captures| {
                        let at = match m.get(1) {
                            Some(n) => n.as_str().parse::<usize>().unwrap_or(1).saturating_sub(1),
                            None => {
                                next += 1;
                                next - 1
                            }
                        };
                        args.get(at).cloned().unwrap_or_default()
                    })
                    .into_owned();
            } else if value.has("text") {
                out = text_of(&value["text"]);
            }
            out + &value.list("extra").iter().map(|v| words(v, lang, depth + 1)).collect::<String>()
        }
        Value::Bool(b) => b.to_string(),
        other => text_of(other),
    }
}

fn encode(pixels: &Pixels) -> String {
    let mut out = std::io::Cursor::new(Vec::new());
    let done = image::RgbaImage::from_raw(16, 16, pixels.to_vec()).map(|i| i.write_to(&mut out, image::ImageFormat::Png).is_ok()).unwrap_or(false);
    if done {
        format!("data:image/png;base64,{}", STANDARD.encode(out.into_inner()))
    } else {
        String::new()
    }
}

fn square(img: &Picture) -> Pixels {
    let side = img.width.min(img.height);
    let mut out: Pixels = [0; 1024];
    for y in 0..16 {
        for x in 0..16 {
            let s = (y * side / 16 * img.width + x * side / 16) * 4;
            out[(y * 16 + x) * 4..(y * 16 + x) * 4 + 4].copy_from_slice(&img.data[s..s + 4]);
        }
    }
    out
}

fn dye(name: &str) -> u32 {
    match name {
        "orange" => 0xf9801d,
        "magenta" => 0xc74ebd,
        "light_blue" => 0x3ab3da,
        "yellow" => 0xfed83d,
        "lime" => 0x80c71f,
        "pink" => 0xf38baa,
        "gray" => 0x474f52,
        "light_gray" => 0x9d9d97,
        "cyan" => 0x169c9c,
        "purple" => 0x8932b8,
        "blue" => 0x3c44aa,
        "brown" => 0x835432,
        "green" => 0x5e7c16,
        "red" => 0xb02e26,
        "black" => 0x1d1d21,
        _ => 0xf9fffe,
    }
}

const OMINOUS: [(&str, &str); 8] = [("cyan", "rhombus"), ("light_gray", "stripe_bottom"), ("gray", "stripe_center"), ("light_gray", "border"), ("black", "stripe_middle"), ("light_gray", "half_horizontal"), ("light_gray", "circle"), ("black", "border")];

fn banner(art: &Art, base: &str, icon: &Value) -> Option<Pixels> {
    let mut marks: Vec<(String, String)> = vec![(base.into(), "base".into())];
    match icon["components"]["minecraft:banner_patterns"].as_array() {
        Some(list) => marks.extend(list.iter().map(|x| (x.s("color"), split_id(&x.s("pattern")).1.to_string()))),
        None if format!("{}{}", icon["nbt"], icon["tag"]).contains("Patterns") => marks.extend(OMINOUS.iter().map(|(a, b)| (a.to_string(), b.to_string()))),
        None => {}
    }
    let layers: Vec<(u32, Rc<Picture>)> = marks.iter().filter_map(|(color, name)| art.image(&format!("minecraft:entity/banner/{name}")).map(|i| (dye(color), i))).collect();
    if layers.is_empty() {
        return None;
    }
    let mut out: Pixels = [0; 1024];
    for y in 0..16 {
        for x in 0..8 {
            let mut sum = [0f64; 3];
            for j in 0..5 {
                for i in 0..5 {
                    let mut at_point = [0f64; 3];
                    for (color, img) in &layers {
                        let k = img.width as f64 / 64.0;
                        let row = ((1.0 + (y as f64 + (j as f64 + 0.5) / 5.0) * 2.5) * k) as usize;
                        let column = ((1.0 + (x as f64 + (i as f64 + 0.5) / 5.0) * 2.5) * k) as usize;
                        let at = (row * img.width + column) * 4;
                        let Some(d) = img.data.get(at..at + 4) else { continue };
                        let a = d[3] as f64 / 255.0;
                        for c in 0..3 {
                            at_point[c] = at_point[c] * (1.0 - a) + d[c] as f64 * ((color >> (16 - c * 8)) & 255) as f64 / 255.0 * a;
                        }
                    }
                    (0..3).for_each(|c| sum[c] += at_point[c]);
                }
            }
            let at = (y * 16 + x + 4) * 4;
            (0..3).for_each(|c| out[at + c] = (sum[c] / 25.0).round() as u8);
            out[at + 3] = 255;
        }
    }
    Some(out)
}

fn icon_of(art: &Art, made: &mut HashMap<String, String>, about: &Value) -> String {
    let id = [about.s("id"), about.s("item")].into_iter().find(|x| !x.is_empty()).unwrap_or_default().to_lowercase();
    if !rx!(r"^[\w.-]+(:[\w./-]+)?$").is_match(&id) {
        return String::new();
    }
    if let Some(cloth) = rx!(r"^(?:minecraft:)?(\w+)_banner$").captures(&id) {
        if let Some(pixels) = banner(art, &cloth[1], about) {
            return encode(&pixels);
        }
    }
    if let Some(url) = made.get(&id) {
        return url.clone();
    }
    let (space, name) = split_id(&id);
    let mut img = art.image(&format!("{space}:item/{name}")).or_else(|| art.image(&format!("{space}:items/{name}")));
    let mut at = format!("{space}:item/{name}");
    for _ in 0..5 {
        if img.is_some() || at.is_empty() {
            break;
        }
        let (mspace, mname) = split_id(&at);
        let Some(model) = art.read(&format!("assets/{mspace}/models/{mname}.json")).and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { break };
        let layer = model["textures"].s("layer0");
        if !layer.is_empty() {
            img = art.image(&layer);
        }
        let parent = model.s("parent");
        at = if parent.contains("builtin") || parent.contains("block/") { String::new() } else { parent };
    }
    let pixels = match img {
        Some(img) => Some(square(&img)),
        None => Some(art.render(&format!("{space}:{name}"), &Vec::new(), 0)).filter(|p| p.chunks(4).any(|x| x[3] > 0)),
    };
    let url = pixels.map(|p| encode(&p)).unwrap_or_default();
    made.insert(id, url.clone());
    url
}

static CATALOGS: LazyLock<Mutex<HashMap<String, Arc<Value>>>> = LazyLock::new(Default::default);
static BUILDING: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

pub async fn catalog(p: &Profile) -> Arc<Value> {
    let me = p.clone();
    let stamp = blocking(move || Ok(stamp_of(&me))).await.unwrap_or_default();
    let known = |id: &str| CATALOGS.lock().get(id).filter(|c| c["stamp"] == stamp.as_str()).cloned();
    if let Some(found) = known(&p.id) {
        return found;
    }
    let _one = BUILDING.lock().await;
    if let Some(found) = known(&p.id) {
        return found;
    }
    let (me, mark) = (p.clone(), stamp.clone());
    let made = blocking(move || {
        let file = CACHE.join(format!("{mark}.json"));
        if let Some(cached) = read_json(&file).filter(|c| c["stamp"] == mark.as_str()) {
            if let Ok(f) = std::fs::OpenOptions::new().append(true).open(&file) {
                let _ = f.set_modified(std::time::SystemTime::now());
            }
            return Ok(cached);
        }
        Ok(std::panic::catch_unwind(|| build(&me, &mark, &file)).unwrap_or_else(|_| json!({ "stamp": mark, "items": [], "tabs": [], "phrases": [] })))
    })
    .await
    .unwrap_or_else(|_| json!({ "stamp": stamp, "items": [], "tabs": [], "phrases": [] }));
    let made = Arc::new(made);
    CATALOGS.lock().insert(p.id.clone(), made.clone());
    made
}

pub fn trim_cache() {
    let mut files: Vec<(i64, PathBuf)> = names(&CACHE).into_iter().filter(|n| rx!(r"^[0-9a-f]{20}\.json$").is_match(n)).map(|n| CACHE.join(n)).map(|f| (mtime(&f), f)).collect();
    files.sort_by_key(|x| std::cmp::Reverse(x.0));
    for (_, file) in files.into_iter().skip(8.max(with(|c| c.profiles.len()) * 2)) {
        remove(&file);
    }
}

fn build(p: &Profile, stamp: &str, file: &Path) -> Value {
    let mut jars: Vec<Rc<Jar>> = game_jars(p).iter().filter_map(|f| Jar::open(f, wanted())).map(Rc::new).collect();
    let mods = p.dir().join("mods");
    jars.extend(mod_jars(p).iter().take(500).filter_map(|n| Jar::open(&mods.join(n), wanted())).filter(|j| !j.spaces.is_empty()).map(Rc::new));
    let index = index_of(&jars);
    let (code, game) = (lang_of(&locale()), game_lang(p));
    let shown = langs(p, &index, code);
    let english = if code == "en_us" { shown.clone() } else { langs(p, &index, "en_us") };
    let chat = if game == code { shown.clone() } else if game == "en_us" { english.clone() } else { langs(p, &index, &game) };
    let art = Art::new(jars, "");
    let mut made = HashMap::new();
    let mut raw: Vec<(String, Value)> = Vec::new();
    for (id, places) in &index.advancements {
        if let Some(value) = places.iter().find_map(|(jar, key, _)| serde_json::from_slice::<Value>(&jar.read(key)?).ok().filter(|v| v["display"].is_object())) {
            raw.push((id.clone(), value));
        }
    }
    let parents: HashMap<&str, String> = raw.iter().map(|(id, v)| (id.as_str(), v.s("parent"))).collect();
    let mut items: Vec<Value> = Vec::new();
    for (id, value) in &raw {
        let d = &value["display"];
        let title = words(&d["title"], &shown, 0).trim().to_string();
        if title.is_empty() {
            continue;
        }
        let mut root = id.clone();
        for _ in 0..40 {
            match parents.get(root.as_str()).filter(|up| parents.contains_key(up.as_str())) {
                Some(up) => root = up.clone(),
                None => break,
            }
        }
        let frame = d.s("frame");
        items.push(json!({
            "id": id, "title": cut(&title, 80), "desc": cut(words(&d["description"], &shown, 0).trim(), 200),
            "en": cut(words(&d["title"], &english, 0).trim(), 80), "chat": cut(words(&d["title"], &chat, 0).trim(), 80),
            "icon": icon_of(&art, &mut made, &d["icon"]), "frame": if matches!(frame.as_str(), "goal" | "challenge") { frame } else { "task".into() },
            "hidden": d.b("hidden"), "parent": value.s("parent"), "root": root
        }));
    }
    let mut roots: Vec<String> = Vec::new();
    for item in &items {
        if !roots.contains(&item.s("root")) {
            roots.push(item.s("root"));
        }
    }
    let tabs: Vec<Value> = roots
        .iter()
        .map(|root| {
            let own = items.iter().find(|i| i["id"] == root.as_str());
            json!({ "id": root, "title": own.map(|i| i.s("title")).unwrap_or_else(|| split_id(root).0.to_string()), "icon": own.map(|i| i.s("icon")).unwrap_or_default() })
        })
        .collect();
    let mut phrases: Vec<String> = Vec::new();
    for lang in [&english, &chat] {
        for kind in ["task", "challenge", "goal"] {
            if let Some(text) = lang.get(&format!("chat.type.advancement.{kind}")).filter(|t| !phrases.contains(t)) {
                phrases.push(text.clone());
            }
        }
    }
    let out = json!({ "stamp": stamp, "items": items, "tabs": tabs, "phrases": phrases });
    if !items.is_empty() && put_file(file, out.to_string().as_bytes()).is_ok() {
        trim_cache();
    }
    out
}

fn my_ids() -> HashSet<String> {
    let mut out = HashSet::new();
    for a in with(|c| c.accounts.clone()) {
        if a.ms() && !a.uuid.is_empty() {
            out.insert(dashed(&a.uuid));
        }
        out.insert(offline_uuid(&a.name));
    }
    out
}

fn own_file(world: &Path, kind: &str) -> Option<PathBuf> {
    let folder = [world.join("players").join(kind), world.join(kind)].into_iter().find(|f| f.exists())?;
    let files: Vec<String> = names(&folder).into_iter().filter(|f| rx!(r"(?i)^[0-9a-f-]{36}\.json$").is_match(f)).collect();
    let mut ids = my_ids();
    if let Some(owner) = read_nbt_file(&world.join("level.dat")).ok().and_then(|l| l.get("Data").get("singleplayer_uuid").raw().map(hex)) {
        ids.insert(dashed(&owner));
    }
    files.iter().find(|f| ids.contains(&f[..36].to_lowercase())).or_else(|| files.first().filter(|_| files.len() == 1)).map(|f| folder.join(f))
}

fn when(text: &str) -> i64 {
    rx!(r"^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)$").captures(text).and_then(|m| parse_time(&format!("{}T{}{}:{}", &m[1], &m[2], &m[3], &m[4]))).unwrap_or(0)
}

fn done_in(world: &Path) -> Map<String, Value> {
    let data = own_file(world, "advancements").and_then(|f| read_json(&f)).unwrap_or_default();
    data.as_object()
        .into_iter()
        .flatten()
        .filter(|(id, v)| v.b("done") && !id.contains(":recipes/"))
        .map(|(id, v)| (id.clone(), json!(v["criteria"].as_object().into_iter().flatten().map(|(_, t)| when(&text_of(t))).max().unwrap_or(0))))
        .collect()
}

#[derive(Default, Clone, Copy)]
struct Stats([f64; 8]);

const STATS: [&str; 8] = ["blocks", "kills", "meters", "diamonds", "deaths", "fish", "jumps", "ticks"];

impl Stats {
    fn add(&mut self, other: Stats) {
        (0..8).for_each(|i| self.0[i] += other.0[i]);
    }
    fn show(&self) -> Value {
        Value::Object(STATS.iter().zip(self.0).map(|(k, n)| (k.to_string(), if n.fract() == 0.0 { json!(n as i64) } else { json!(n) })).collect())
    }
}

fn stats_in(world: &Path) -> Stats {
    let Some(data) = own_file(world, "stats").and_then(|f| read_json(&f)) else { return Stats::default() };
    let sum = |from: &Value, keys: &[&str]| keys.iter().map(|k| from.n(k).max(0.0)).sum::<f64>();
    if data["stats"].is_object() {
        let (c, mined) = (&data["stats"]["minecraft:custom"], &data["stats"]["minecraft:mined"]);
        let blocks = mined.as_object().into_iter().flatten().map(|(_, v)| v.as_f64().unwrap_or(0.0).max(0.0)).sum();
        let way = sum(c, &["minecraft:walk_one_cm", "minecraft:sprint_one_cm", "minecraft:crouch_one_cm", "minecraft:swim_one_cm", "minecraft:walk_under_water_one_cm", "minecraft:walk_on_water_one_cm"]);
        let ticks = if c.has("minecraft:play_time") { c.n("minecraft:play_time") } else { c.n("minecraft:play_one_minute") };
        return Stats([blocks, sum(c, &["minecraft:mob_kills"]), way / 100.0, sum(mined, &["minecraft:diamond_ore", "minecraft:deepslate_diamond_ore"]), sum(c, &["minecraft:deaths"]), sum(c, &["minecraft:fish_caught"]), sum(c, &["minecraft:jump"]), ticks.max(0.0)]);
    }
    let (mut blocks, mut diamonds) = (0.0, 0.0);
    for (k, v) in data.as_object().into_iter().flatten().filter(|(k, _)| k.starts_with("stat.mineBlock.")) {
        let n = v.as_f64().unwrap_or(0.0).max(0.0);
        blocks += n;
        if k.ends_with("diamond_ore") {
            diamonds += n;
        }
    }
    let way = sum(&data, &["stat.walkOneCm", "stat.sprintOneCm", "stat.crouchOneCm", "stat.swimOneCm"]);
    Stats([blocks, sum(&data, &["stat.mobKills"]), way / 100.0, diamonds, sum(&data, &["stat.deaths"]), sum(&data, &["stat.fishCaught"]), sum(&data, &["stat.jump"]), sum(&data, &["stat.playOneMinute"])])
}

fn worlds(p: &Profile) -> Vec<(String, PathBuf)> {
    let saves = p.dir().join("saves");
    folders(&saves).into_iter().filter(|n| !n.starts_with(".osy-") && saves.join(n).join("level.dat").exists()).map(|n| (n.clone(), saves.join(n))).collect()
}

fn journal() -> Value {
    read_json(&JOURNAL).unwrap_or_else(|| json!({}))
}

fn remember(profile: &str, id: &str, at: i64) {
    let mut all = journal();
    if !all[profile].is_object() {
        all[profile] = json!({});
    }
    if all[profile].has(id) {
        return;
    }
    all[profile][id] = json!(at);
    let _ = std::fs::write(&*JOURNAL, all.to_string());
}

struct Details {
    items: Vec<Value>,
    tabs: Value,
    worlds: Vec<Value>,
    done: Map<String, Value>,
    stats: Stats,
}

async fn details(p: &Profile) -> Details {
    let cat = catalog(p).await;
    let me = p.clone();
    let (worlds, done, stats) = blocking(move || {
        let (mut all, mut list, mut total): (Map<String, Value>, Vec<Value>, Stats) = (Map::new(), Vec::new(), Stats::default());
        for (name, root) in worlds(&me) {
            let done = done_in(&root);
            for (id, at) in &done {
                let at = at.as_i64().unwrap_or(0);
                if all.get(id).map(|was| at > 0 && at < was.i("at")).unwrap_or(true) {
                    all.insert(id.clone(), json!({ "at": at, "world": name }));
                }
            }
            list.push(json!({ "name": name, "done": done }));
            total.add(stats_in(&root));
        }
        for (id, at) in journal()[&me.id].as_object().into_iter().flatten() {
            all.entry(id.clone()).or_insert_with(|| json!({ "at": at, "world": "" }));
        }
        Ok((list, all, total))
    })
    .await
    .unwrap_or_default();
    let items = cat
        .list("items")
        .into_iter()
        .map(|mut i| {
            if let Some(map) = i.as_object_mut() {
                map.shift_remove("en");
                map.shift_remove("chat");
            }
            i
        })
        .collect();
    Details { items, tabs: cat["tabs"].clone(), worlds, done, stats }
}

pub async fn list(id: &str) -> Res<Value> {
    let d = details(&need(id)?).await;
    Ok(json!({ "supported": !d.items.is_empty(), "items": d.items, "tabs": d.tabs, "worlds": d.worlds, "done": d.done, "stats": d.stats.show() }))
}

pub async fn summary() -> Value {
    let (mut recent, mut per, mut total, mut done, mut of): (Vec<Value>, Map<String, Value>, Stats, usize, usize) = (Vec::new(), Map::new(), Stats::default(), 0, 0);
    for p in profiles() {
        let played = journal().has(&p.id) || worlds(&p).iter().any(|(_, root)| own_file(root, "advancements").is_some());
        if !played {
            continue;
        }
        let d = details(&p).await;
        let by_id: HashMap<String, &Value> = d.items.iter().map(|i| (i.s("id"), i)).collect();
        let got: Vec<(&String, &Value)> = d.done.iter().filter(|(id, _)| by_id.contains_key(*id)).collect();
        let open = d.items.iter().filter(|i| !i.b("hidden")).count();
        per.insert(p.id.clone(), json!({ "done": got.len(), "of": open }));
        done += got.len();
        of += open;
        total.add(d.stats);
        for (id, v) in got {
            let i = by_id[id];
            recent.push(json!({ "profileId": p.id, "id": id, "title": i["title"], "desc": i["desc"], "icon": i["icon"], "frame": i["frame"], "at": v["at"] }));
        }
    }
    recent.sort_by_key(|x| std::cmp::Reverse(x.i("at")));
    recent.truncate(60);
    json!({ "done": done, "of": of, "per": per, "stats": total.show(), "recent": recent })
}

struct Rule {
    re: Regex,
    order: Vec<usize>,
}

struct Ready {
    rules: Vec<Rule>,
    by_title: HashMap<String, Value>,
}

#[derive(Default)]
struct Session {
    seen: HashSet<String>,
    ready: Option<Ready>,
    queue: Vec<String>,
}

static SESSIONS: LazyLock<Mutex<HashMap<String, Session>>> = LazyLock::new(Default::default);

fn matcher(phrases: &[String]) -> Vec<Rule> {
    phrases
        .iter()
        .filter_map(|phrase| {
            let (mut order, mut next, mut body, mut at) = (Vec::new(), 0, String::new(), 0);
            for m in rx!(r"%(?:(\d+)\$)?s").captures_iter(phrase) {
                let whole = m.get(0).unwrap();
                body.push_str(&regex::escape(&phrase[at..whole.start()]));
                body.push_str("(.+?)");
                order.push(match m.get(1) {
                    Some(n) => n.as_str().parse::<usize>().unwrap_or(1).saturating_sub(1),
                    None => {
                        next += 1;
                        next - 1
                    }
                });
                at = whole.end();
            }
            body.push_str(&regex::escape(&phrase[at..]));
            Regex::new(&format!(r"{body}\s*$")).ok().map(|re| Rule { re, order })
        })
        .collect()
}

pub fn on_line(id: &str, text: &str) {
    let mut sessions = SESSIONS.lock();
    if !sessions.contains_key(id) {
        sessions.insert(id.into(), Session::default());
        let id = id.to_string();
        tauri::async_runtime::spawn(async move {
            sleep(1500).await;
            let Some(p) = prof(&id) else { return };
            let cat = catalog(&p).await;
            let mut by_title = HashMap::new();
            for i in cat.list("items") {
                for key in ["title", "en", "chat"] {
                    if !i.s(key).is_empty() {
                        by_title.insert(i.s(key).to_lowercase(), i.clone());
                    }
                }
            }
            let ready = Ready { rules: matcher(&cat.strings("phrases")), by_title };
            let mut sessions = SESSIONS.lock();
            let Some(session) = sessions.get_mut(&id) else { return };
            session.ready = Some(ready);
            for line in std::mem::take(&mut session.queue) {
                read_line(&id, session, &line);
            }
        });
    }
    if let Some(session) = sessions.get_mut(id) {
        read_line(id, session, text);
    }
}

fn read_line(id: &str, session: &mut Session, text: &str) {
    let Some(ready) = &session.ready else {
        if session.queue.len() < 200 && text.contains('[') {
            session.queue.push(text.into());
        }
        return;
    };
    let me = account().map(|a| a.name).unwrap_or_default();
    if me.is_empty() {
        return;
    }
    for raw in text.lines().filter(|l| l.contains('[') && l.contains(&me)) {
        for rule in &ready.rules {
            let Some(m) = rule.re.captures(raw) else { continue };
            let part = |i: usize| rule.order.iter().position(|o| *o == i).and_then(|k| m.get(k + 1)).map(|x| x.as_str().trim().to_string()).unwrap_or_default();
            let (who, title) = (part(0), part(1));
            let title = rx!(r#"^[«"]?\[?(.*?)\]?[»"]?$"#).captures(&title).map(|m| m[1].to_string()).unwrap_or(title);
            if !(who == me || [' ', '>', ']'].iter().any(|c| who.ends_with(&format!("{c}{me}")))) {
                continue;
            }
            let item = ready.by_title.get(&title.to_lowercase());
            let key = item.map(|i| i.s("id")).unwrap_or_else(|| title.to_lowercase());
            if title.is_empty() || !session.seen.insert(key) {
                break;
            }
            let at = now();
            if let Some(item) = item {
                remember(id, &item.s("id"), at);
            }
            let get = |key: &str| item.map(|i| i.s(key)).unwrap_or_default();
            send(
                "ach:got",
                json!({ "profileId": id, "profile": prof(id).map(|p| p.name).unwrap_or_default(), "id": get("id"), "title": item.map(|i| i.s("title")).unwrap_or(title), "desc": get("desc"), "icon": get("icon"), "frame": item.map(|i| i.s("frame")).unwrap_or_else(|| "task".into()), "at": at }),
            );
            break;
        }
    }
}

pub fn on_close(id: &str) {
    SESSIONS.lock().remove(id);
    let id = id.to_string();
    tauri::async_runtime::spawn(async move {
        sleep(2500).await;
        send("ach:changed", json!({ "id": id }));
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_chat_line() {
        let rules = matcher(&["%s has made the advancement %s".into(), "%2$s: %1$s".into()]);
        let m = rules[0].re.captures("[12:00:00] [Server thread/INFO]: Osy has made the advancement [Stone Age]").unwrap();
        assert_eq!(&m[2], "[Stone Age]");
        assert_eq!(rules[1].order, vec![1, 0]);
    }

    #[test]
    fn fills_words() {
        let lang = Lang::from([("a".to_string(), "Убить %s, потом %2$s".to_string())]);
        assert_eq!(words(&json!({ "translate": "a", "with": ["зомби", { "text": "паука" }] }), &lang, 0), "Убить зомби, потом паука");
    }

    #[test]
    fn time_of_an_advancement() {
        assert_eq!(when("2026-01-02 03:04:05 +0200"), parse_time("2026-01-02T01:04:05Z").unwrap());
        assert_eq!(when("чушь"), 0);
    }
}
