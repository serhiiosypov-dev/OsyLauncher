use crate::base::*;
use crate::rx;
use regex::Regex;
use serde_json::Value;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::rc::Rc;

pub type Pixels = [u8; 1024];
pub type Props = Vec<(String, String)>;

pub fn block_files() -> &'static Regex {
    rx!(r"^assets/([\w.-]+)/(blockstates|models|textures/blocks?)/.+\.(json|png)$")
}

pub struct Jar {
    file: PathBuf,
    files: HashMap<String, (u16, u32, u32)>,
    pub spaces: HashSet<String>,
}

fn u16_at(data: &[u8], at: usize) -> usize {
    data.get(at..at + 2).map(|b| u16::from_le_bytes([b[0], b[1]]) as usize).unwrap_or(0)
}

fn u32_at(data: &[u8], at: usize) -> u32 {
    data.get(at..at + 4).map(|b| u32::from_le_bytes(b.try_into().unwrap())).unwrap_or(0)
}

impl Jar {
    pub fn open(file: &Path, only: &Regex) -> Option<Jar> {
        let mut input = File::open(file).ok()?;
        let size = input.metadata().ok()?.len();
        let tail_size = size.min(66000);
        input.seek(SeekFrom::Start(size - tail_size)).ok()?;
        let mut tail = Vec::new();
        input.read_to_end(&mut tail).ok()?;
        let end = tail.windows(4).rposition(|w| w == b"PK\x05\x06")?;
        let (length, start) = (u32_at(&tail, end + 12) as u64, u32_at(&tail, end + 16) as u64);
        if length > size {
            return None;
        }
        input.seek(SeekFrom::Start(start)).ok()?;
        let mut list = Vec::new();
        input.take(length).read_to_end(&mut list).ok()?;
        let (mut files, mut spaces, mut at) = (HashMap::new(), HashSet::new(), 0);
        while at + 46 <= list.len() && u32_at(&list, at) == 0x0201_4b50 {
            let name = u16_at(&list, at + 28);
            let key = String::from_utf8_lossy(list.get(at + 46..at + 46 + name)?).into_owned();
            if let Some(m) = only.captures(&key) {
                spaces.insert(m.get(1).map(|x| x.as_str().to_string()).unwrap_or_default());
                files.insert(key, (u16_at(&list, at + 10) as u16, u32_at(&list, at + 20), u32_at(&list, at + 42)));
            }
            at += 46 + name + u16_at(&list, at + 30) + u16_at(&list, at + 32);
        }
        Some(Jar { file: file.to_path_buf(), files, spaces })
    }
    pub fn has(&self, key: &str) -> bool {
        self.files.contains_key(key)
    }
    pub fn keys(&self) -> impl Iterator<Item = &String> {
        self.files.keys()
    }
    pub fn read(&self, key: &str) -> Option<Vec<u8>> {
        let (way, bytes, at) = *self.files.get(key)?;
        if bytes > 4_000_000 {
            return None;
        }
        let mut input = File::open(&self.file).ok()?;
        let mut head = [0u8; 30];
        input.seek(SeekFrom::Start(at as u64)).ok()?;
        input.read_exact(&mut head).ok()?;
        input.seek(SeekFrom::Start(at as u64 + 30 + u16_at(&head, 26) as u64 + u16_at(&head, 28) as u64)).ok()?;
        let mut body = vec![0u8; bytes as usize];
        input.read_exact(&mut body).ok()?;
        if way == 0 {
            return Some(body);
        }
        let mut out = Vec::new();
        flate2::read::DeflateDecoder::new(&body[..]).take(16_000_000).read_to_end(&mut out).ok()?;
        Some(out)
    }
}

pub struct Picture {
    pub width: usize,
    pub height: usize,
    pub data: Vec<u8>,
}

pub fn decode(data: &[u8]) -> Option<Picture> {
    let image = image::load_from_memory_with_format(data, image::ImageFormat::Png).ok()?.to_rgba8();
    let (width, height) = (image.width() as usize, image.height() as usize);
    (width > 0 && height > 0).then(|| Picture { width, height, data: image.into_raw() })
}

type Tint = [u8; 3];

fn rgb(hex: u32) -> Tint {
    [(hex >> 16) as u8, (hex >> 8) as u8, hex as u8]
}

fn tints(biome: &str) -> (u32, u32) {
    let list: [(&Regex, u32, u32); 13] = [
        (rx!("pale_garden"), 0x778272, 0x878d76),
        (rx!("badlands|mesa"), 0x90814d, 0x9e814d),
        (rx!("swamp"), 0x6a7039, 0x6a7039),
        (rx!("savanna|desert"), 0xbfb755, 0xaea42a),
        (rx!("jungle"), 0x59c93c, 0x30bb0b),
        (rx!("snow|frozen|ice|grove|peaks"), 0x80b497, 0x60a17b),
        (rx!("taiga"), 0x86b783, 0x68a464),
        (rx!("dark_forest"), 0x507a32, 0x59ae30),
        (rx!("birch"), 0x88bb67, 0x6ba941),
        (rx!("cherry"), 0xb6db61, 0xb6db61),
        (rx!("meadow"), 0x83bb6d, 0x63a948),
        (rx!("ocean|river|beach"), 0x8eb971, 0x71a74d),
        (rx!("forest"), 0x79c05a, 0x59ae30),
    ];
    list.iter().find(|(r, _, _)| r.is_match(biome)).map(|(_, a, b)| (*a, *b)).unwrap_or((0x91bd59, 0x77ab2f))
}

fn old_name(name: &str) -> Option<&'static str> {
    Some(match name {
        "grass_block" => "grass",
        "short_grass" => "tall_grass",
        "dirt_path" => "grass_path",
        "cobweb" => "web",
        "bricks" => "brick_block",
        "stone_bricks" => "stonebrick",
        "terracotta" => "hardened_clay",
        _ => return None,
    })
}

pub fn split_id(id: &str) -> (&str, &str) {
    id.split_once(':').unwrap_or(("minecraft", id))
}

const USUAL: [&str; 13] = ["y", "north", "bottom", "lower", "straight", "false", "none", "0", "foot", "wall", "normal", "single", "floor"];

fn put(out: &mut Pixels, i: usize, r: f64, g: f64, b: f64, a: f64) {
    if a < 8.0 {
        return;
    }
    let t = a / 255.0;
    let under = out[i + 3] as f64 / 255.0;
    let whole = t + under * (1.0 - t);
    for (k, c) in [r, g, b].into_iter().enumerate() {
        out[i + k] = ((c * t + out[i + k] as f64 * under * (1.0 - t)) / whole).round() as u8;
    }
    out[i + 3] = (whole * 255.0).round() as u8;
}

const PLAIN: Tint = [255, 255, 255];

#[allow(clippy::too_many_arguments)]
fn blit(out: &mut Pixels, img: &Picture, uv: [f64; 4], x0: f64, y0: f64, x1: f64, y1: f64, tint: Option<Tint>, roll: bool) {
    let side = img.width.min(img.height);
    let k = side as f64 / 16.0;
    let tint = tint.unwrap_or(PLAIN);
    let left = x0.round().max(0.0);
    let top = y0.round().max(0.0);
    let right = (left + 1.0).max(x1.round()).min(16.0);
    let bottom = (top + 1.0).max(y1.round()).min(16.0);
    let pick = |v: f64| (v * k).floor().clamp(0.0, side as f64 - 1.0) as usize;
    let span = |a: f64, b: f64| if b - a == 0.0 { 1.0 } else { b - a };
    for y in top as usize..bottom as usize {
        for x in left as usize..right as usize {
            let mut u = (x as f64 + 0.5 - x0) / span(x0, x1);
            let mut v = (y as f64 + 0.5 - y0) / span(y0, y1);
            if roll {
                (u, v) = (v, 1.0 - u);
            }
            let s = (pick(uv[1] + (uv[3] - uv[1]) * v) * img.width + pick(uv[0] + (uv[2] - uv[0]) * u)) * 4;
            let d = &img.data[s..s + 4];
            let c = |n: usize| d[n] as f64 * tint[n] as f64 / 255.0;
            put(out, (y * 16 + x) * 4, c(0), c(1), c(2), d[3] as f64);
        }
    }
}

fn stripe(out: &mut Pixels, img: &Picture, x0: f64, y: usize, x1: f64, tint: Option<Tint>) {
    let side = img.width.min(img.height);
    let tint = tint.unwrap_or(PLAIN);
    for x in x0.round().max(0.0) as usize..(x1.round().max(0.0) as usize).min(16) {
        let column = x * side / 16;
        for row in 0..side {
            let s = (row * img.width + column) * 4;
            let d = &img.data[s..s + 4];
            if d[3] < 128 {
                continue;
            }
            for k in 0..2 {
                if y + k < 16 {
                    let c = |n: usize| d[n] as f64 * tint[n] as f64 / 255.0;
                    put(out, ((y + k) * 16 + x) * 4, c(0), c(1), c(2), 255.0);
                }
            }
            break;
        }
    }
}

struct Model {
    textures: HashMap<String, String>,
    elements: Vec<Value>,
}

type Cache<T> = RefCell<HashMap<String, Option<Rc<T>>>>;

pub struct Art {
    pub jars: RefCell<Vec<Rc<Jar>>>,
    images: Cache<Picture>,
    parts: Cache<Value>,
    states: Cache<Value>,
    models: Cache<Model>,
    grass: u32,
    leaf: u32,
}

fn cached<T>(cache: &Cache<T>, key: &str, make: impl FnOnce() -> Option<T>) -> Option<Rc<T>> {
    if let Some(found) = cache.borrow().get(key) {
        return found.clone();
    }
    let made = make().map(Rc::new);
    cache.borrow_mut().insert(key.into(), made.clone());
    made
}

fn dir_of(side: &str) -> Option<[f64; 3]> {
    Some(match side {
        "north" => [0.0, 0.0, -1.0],
        "south" => [0.0, 0.0, 1.0],
        "west" => [-1.0, 0.0, 0.0],
        "east" => [1.0, 0.0, 0.0],
        "up" => [0.0, 1.0, 0.0],
        "down" => [0.0, -1.0, 0.0],
        _ => return None,
    })
}

fn prop<'a>(props: &'a Props, key: &str) -> Option<&'a str> {
    props.iter().find(|(k, _)| k == key).map(|(_, v)| v.as_str())
}

fn word(value: &Value) -> String {
    match value {
        Value::Bool(b) => b.to_string(),
        other => text_of(other),
    }
}

fn when(w: &Value, props: &Props) -> bool {
    let Some(map) = w.as_object() else { return true };
    if let Some(list) = map.get("OR").and_then(Value::as_array) {
        return list.iter().any(|x| when(x, props));
    }
    if let Some(list) = map.get("AND").and_then(Value::as_array) {
        return list.iter().all(|x| when(x, props));
    }
    map.iter().all(|(k, v)| {
        word(v).split('|').any(|x| match prop(props, k) {
            None => USUAL.contains(&x) || x == "1",
            Some(have) => x == have,
        })
    })
}

fn best<'a>(keys: &[&'a String], props: &Props) -> Option<&'a String> {
    let pairs = |key: &str| -> Vec<(String, String)> { key.split(',').map(|x| x.split_once('=').unwrap_or((x, ""))).map(|(a, b)| (a.to_string(), b.to_string())).collect() };
    let (mut pick, mut top) = (None, -1i64);
    for key in keys {
        if key.is_empty() || *key == "normal" || pairs(key).iter().all(|(k, v)| prop(props, k) == Some(v)) {
            return Some(key);
        }
        let mut score = 1i64;
        for (k, v) in pairs(key) {
            match prop(props, &k) {
                None => score += USUAL.contains(&v.as_str()) as i64,
                Some(have) if have != v => score = -1000,
                _ => {}
            }
        }
        if score > top {
            top = score;
            pick = Some(*key);
        }
    }
    pick.or(keys.first().copied())
}

fn one(v: &Value) -> Value {
    v.as_array().map(|x| x.first().cloned().unwrap_or_default()).unwrap_or_else(|| v.clone())
}

fn triple(v: &Value) -> Option<[f64; 3]> {
    let list = v.as_array()?;
    Some([list.first()?.as_f64()?, list.get(1)?.as_f64()?, list.get(2)?.as_f64()?])
}

struct Face {
    z: f64,
    img: Option<Rc<Picture>>,
    uv: [f64; 4],
    x0: f64,
    x1: f64,
    y0: f64,
    y1: f64,
    tint: bool,
    roll: bool,
}

impl Art {
    pub fn new(jars: Vec<Rc<Jar>>, biome: &str) -> Art {
        let (grass, leaf) = tints(biome);
        Art { jars: RefCell::new(jars), images: Default::default(), parts: Default::default(), states: Default::default(), models: Default::default(), grass, leaf }
    }
    pub fn read(&self, key: &str) -> Option<Vec<u8>> {
        self.jars.borrow().iter().find(|j| j.has(key))?.read(key)
    }
    fn json(&self, key: &str) -> Option<Value> {
        serde_json::from_slice(&self.read(key)?).ok()
    }
    pub fn image(&self, id: &str) -> Option<Rc<Picture>> {
        cached(&self.images, id, || {
            let (space, name) = split_id(id);
            decode(&self.read(&format!("assets/{space}/textures/{name}.png"))?)
        })
    }
    fn part(&self, id: &str) -> Option<Rc<Value>> {
        cached(&self.parts, id, || {
            let (space, name) = split_id(id);
            self.json(&format!("assets/{space}/models/{name}.json")).or_else(|| if name.starts_with("block/") { None } else { self.json(&format!("assets/{space}/models/block/{name}.json")) })
        })
    }
    fn state(&self, id: &str) -> Option<Rc<Value>> {
        cached(&self.states, id, || {
            let (space, name) = split_id(id);
            self.json(&format!("assets/{space}/blockstates/{name}.json")).or_else(|| self.json(&format!("assets/{space}/blockstates/{}.json", old_name(name)?)))
        })
    }
    fn model(&self, id: &str) -> Rc<Model> {
        cached(&self.models, id, || {
            let mut out = Model { textures: HashMap::new(), elements: Vec::new() };
            let (mut at, mut found) = (id.to_string(), false);
            for _ in 0..12 {
                if at.is_empty() {
                    break;
                }
                let Some(m) = self.part(&at) else { break };
                for (k, v) in m["textures"].as_object().into_iter().flatten() {
                    let v = if v.is_string() { text_of(v) } else { v.s("sprite") };
                    out.textures.entry(k.clone()).or_insert(v);
                }
                if !found && m["elements"].is_array() {
                    found = true;
                    out.elements = m.list("elements");
                }
                at = m.s("parent");
            }
            Some(out)
        })
        .unwrap()
    }
    fn texture(&self, textures: &HashMap<String, String>, name: &str) -> Option<Rc<Picture>> {
        let mut at = name.to_string();
        for _ in 0..8 {
            match at.strip_prefix('#') {
                None => return self.image(&at),
                Some(key) => at = textures.get(key)?.clone(),
            }
        }
        None
    }
    fn parts_of(&self, id: &str, props: &Props) -> Vec<Value> {
        let Some(s) = self.state(id) else { return Vec::new() };
        if let Some(variants) = s["variants"].as_object() {
            let keys: Vec<&String> = variants.keys().collect();
            return best(&keys, props).map(|k| vec![one(&variants[k])]).unwrap_or_default();
        }
        s.list("multipart").iter().filter(|x| when(&x["when"], props)).map(|x| one(&x["apply"])).collect()
    }
    fn tint_of(&self, name: &str) -> Tint {
        rgb(if name.contains("spruce_leaves") {
            0x619961
        } else if name.contains("birch_leaves") {
            0x80a755
        } else if name.contains("water") || name.contains("bubble") {
            0x3f76e4
        } else if name.contains("redstone") {
            0xd02010
        } else if name.contains("lily_pad") {
            0x208030
        } else if name.contains("leaf_litter") {
            0xa0724a
        } else if name.contains("leaves") || name.contains("vine") {
            self.leaf
        } else {
            self.grass
        })
    }

    pub fn render(&self, id: &str, props: &Props, turn: usize) -> Pixels {
        let mut out: Pixels = [0; 1024];
        let (_, name) = split_id(id);
        const FULL: [f64; 4] = [0.0, 0.0, 16.0, 16.0];
        if rx!(r"^(.*air|barrier|light|structure_void|moving_piston|end_portal|end_gateway|nether_portal|.*banner)$").is_match(name) {
            return out;
        }
        let list = self.parts_of(id, props);
        let (mut faces, mut flat): (Vec<Face>, Vec<(Option<Rc<Picture>>, f64, f64, f64, bool)>) = (Vec::new(), Vec::new());
        let mut particle: Option<Rc<Picture>> = None;
        let mut shapes = 0;
        for v in &list {
            let m = self.model(&v.s("model"));
            if particle.is_none() {
                particle = self.texture(&m.textures, "#particle");
            }
            let rx = (v.i("x") / 90).rem_euclid(4);
            let ry = (v.i("y") / 90 + turn as i64).rem_euclid(4);
            let spin = |p: [f64; 3], c: f64| {
                let [mut x, mut y, mut z] = p;
                for _ in 0..rx {
                    (y, z) = (z, c - y);
                }
                for _ in 0..ry {
                    (x, z) = (c - z, x);
                }
                [x, y, z]
            };
            for e in &m.elements {
                shapes += 1;
                let (Some(f), Some(t)) = (triple(&e["from"]), triple(&e["to"])) else { continue };
                let (a, b) = (spin(f, 16.0), spin(t, 16.0));
                let low = |i: usize| a[i].min(b[i]);
                let high = |i: usize| a[i].max(b[i]);
                for (side, face) in e["faces"].as_object().into_iter().flatten() {
                    let Some(seen) = dir_of(side).map(|d| spin(d, 0.0)) else { continue };
                    let tint = face["tintindex"].as_i64().map(|n| n >= 0).unwrap_or(false);
                    if seen[1] == 1.0 && high(1) < 4.0 {
                        flat.push((self.texture(&m.textures, &face.s("texture")), low(0), high(0), high(1), tint));
                    }
                    if seen[2] != 1.0 {
                        continue;
                    }
                    let given: Vec<f64> = face["uv"].as_array().map(|x| x.iter().filter_map(Value::as_f64).collect()).unwrap_or_default();
                    let uv = match (given.len(), side.as_str()) {
                        (4, _) => [given[0], given[1], given[2], given[3]],
                        (_, "up" | "down") => [f[0], f[2], t[0], t[2]],
                        (_, "east" | "west") => [f[2], 16.0 - t[1], t[2], 16.0 - f[1]],
                        _ => [f[0], 16.0 - t[1], t[0], 16.0 - f[1]],
                    };
                    faces.push(Face { z: high(2), img: self.texture(&m.textures, &face.s("texture")), uv, x0: low(0), x1: high(0), y0: 16.0 - high(1), y1: 16.0 - low(1), tint, roll: rx & 1 == 1 && (side == "east" || side == "west") });
                }
            }
        }
        faces.sort_by(|a, b| a.z.total_cmp(&b.z));
        let color = |tint: bool| tint.then(|| self.tint_of(name));
        for f in &faces {
            if let Some(img) = &f.img {
                blit(&mut out, img, f.uv, f.x0, f.y0, f.x1, f.y1, color(f.tint), f.roll);
            }
        }
        if faces.is_empty() {
            for (img, x0, x1, top, tint) in &flat {
                if let Some(img) = img {
                    stripe(&mut out, img, *x0, (15.0 - top.round()).max(0.0) as usize, *x1, color(*tint));
                }
            }
        }
        if name.contains("leaves") {
            let (mut n, mut sum) = (0u32, [0u32; 3]);
            for p in out.chunks(4).filter(|p| p[3] > 200) {
                n += 1;
                (0..3).for_each(|k| sum[k] += p[k] as u32);
            }
            if n > 0 {
                let dark: Vec<u8> = sum.iter().map(|v| (*v as f64 / n as f64 * 0.55) as u8).collect();
                for p in out.chunks_mut(4).filter(|p| p[3] <= 200) {
                    p.copy_from_slice(&[dark[0], dark[1], dark[2], 255]);
                }
            }
        }
        if let Some(img) = particle.as_ref().filter(|_| shapes == 0 && !matches!(name, "water" | "lava" | "bubble_column")) {
            let chest = name.contains("chest");
            let [x0, y0, x1, y1]: [usize; 4] = if chest || name.contains("barrel") {
                [1, 2, 15, 16]
            } else if name.contains("sign") {
                [1, 2, 15, 10]
            } else if name.contains("skull") || name.contains("head") {
                [4, 8, 12, 16]
            } else if name.ends_with("_bed") {
                [0, 7, 16, 16]
            } else if name.ends_with("pot") {
                [2, 1, 14, 16]
            } else {
                [0, 0, 16, 16]
            };
            blit(&mut out, img, FULL, x0 as f64, y0 as f64, x1 as f64, y1 as f64, None, false);
            if chest {
                for y in y0..y1 {
                    for x in x0..x1 {
                        let i = (y * 16 + x) * 4;
                        if (x == 7 || x == 8) && y > 4 && y < 9 {
                            out[i..i + 3].copy_from_slice(&[196, 196, 190]);
                        } else if x == x0 || x == x1 - 1 || y == y0 || y == y1 - 1 || y == 6 {
                            (0..3).for_each(|k| out[i + k] = (out[i + k] as f64 * 0.42) as u8);
                        }
                    }
                }
            }
        }
        let wet = matches!(name, "water" | "bubble_column" | "kelp" | "kelp_plant" | "seagrass" | "tall_seagrass") || prop(props, "waterlogged") == Some("true");
        let lava = name == "lava";
        if wet || lava {
            let still = if lava { "lava_still" } else { "water_still" };
            match self.image(&format!("block/{still}")).or_else(|| self.image(&format!("blocks/{still}"))) {
                Some(img) => {
                    let gray = (img.data[0] as i32 - img.data[2] as i32).abs() < 24;
                    blit(&mut out, &img, FULL, 0.0, 0.0, 16.0, 16.0, (wet && gray).then(|| self.tint_of("water")), false);
                }
                None => {
                    let [r, g, b, a] = if lava { [216.0, 96.0, 24.0, 255.0] } else { [63.0, 100.0, 200.0, 170.0] };
                    (0..1024).step_by(4).for_each(|i| put(&mut out, i, r, g, b, a));
                }
            }
        }
        if out.chunks(4).any(|p| p[3] > 0) {
            return out;
        }
        if let Some(img) = particle.filter(|_| shapes == 0) {
            blit(&mut out, &img, FULL, 0.0, 0.0, 16.0, 16.0, None, false);
        } else if list.is_empty() && self.state(id).is_none() {
            let mut h = 7u32;
            for c in id.encode_utf16() {
                h = (h ^ c as u32).wrapping_mul(16_777_619);
            }
            for i in 0..256u32 {
                let s = 1.0 - ((i + 1).wrapping_mul(2_654_435_761) >> 28) as f64 / 15.0 * 0.18;
                put(&mut out, i as usize * 4, (90 + h % 70) as f64 * s, (80 + (h >> 8) % 70) as f64 * s, (70 + (h >> 16) % 70) as f64 * s, 255.0);
            }
        }
        out
    }
}
