use crate::base::*;
use crate::blocks::{block_files, Art, Jar, Props};
use crate::nbt::{packed, read_chunk, read_nbt_file, Nbt};
use crate::rx;
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::sync::LazyLock;

pub const COLS: usize = 97;
pub const ROWS: usize = 64;
const MID: i32 = 48;
const FEET: i32 = 40;
const DEPTH: i32 = 28;
const LAYERS: usize = 3;

pub struct World {
    pub name: String,
    root: PathBuf,
    pub player: Option<PathBuf>,
    pub stamp: String,
}

pub fn last_world(instance: &Path) -> Option<World> {
    let saves = instance.join("saves");
    let (at, name) = names(&saves).into_iter().map(|n| (mtime(&saves.join(&n).join("level.dat")), n)).filter(|x| x.0 > 0).max_by_key(|x| x.0)?;
    let root = saves.join(&name);
    let owner = read_nbt_file(&root.join("level.dat")).ok().and_then(|l| l.get("Data").get("singleplayer_uuid").raw().map(hex)).unwrap_or_default();
    let mine = |file: &Path| !owner.is_empty() && file.file_stem().map(|s| s.to_string_lossy().replace('-', "") == owner).unwrap_or(false);
    let player = ["players\\data", "playerdata"].iter().find_map(|folder| {
        let folder = root.join(folder);
        names(&folder).into_iter().filter(|f| f.ends_with(".dat")).map(|f| folder.join(f)).max_by_key(|f| (mine(f), mtime(f)))
    });
    let stamp = format!("{name}|{at}|{}", player.as_ref().map(|p| mtime(p)).unwrap_or(0));
    Some(World { name, root, player, stamp })
}

#[cfg(debug_assertions)]
pub fn name_at(region: &Path, x: i32, y: i32, z: i32) -> String {
    let mut reader = Reader::new(region.to_path_buf());
    let id = reader.block(x, y, z).max(0) as usize;
    reader.kinds[id].bare.clone()
}

struct Spot {
    pos: [f64; 3],
    yaw: f64,
    dim: String,
    region: PathBuf,
    hour: Option<f64>,
}

fn where_is(world: &World) -> Option<Spot> {
    let file = read_nbt_file(&world.root.join("level.dat")).ok()?;
    let level = file.get("Data");
    let own;
    let me = if level.get("Player").is_none() {
        own = read_nbt_file(world.player.as_ref()?).ok()?;
        &own
    } else {
        level.get("Player")
    };
    let pos = me.get("Pos");
    let pos = [pos.at(0).num()?, pos.at(1).num()?, pos.at(2).num()?];
    let raw = me.get("Dimension").text();
    let dim = match raw.as_str() {
        "" | "0" => "overworld",
        "-1" => "the_nether",
        "1" => "the_end",
        other => other,
    };
    let (space, name) = crate::blocks::split_id(dim);
    if !rx!(r"^[A-Za-z0-9_.-]+$").is_match(space) || !rx!(r"^[A-Za-z0-9_./-]+$").is_match(name) || name.contains("..") {
        return None;
    }
    let old = match name {
        "the_nether" => Some("DIM-1\\region"),
        "the_end" => Some("DIM1\\region"),
        "overworld" => Some("region"),
        _ => None,
    };
    let places = [Some(world.root.join("dimensions").join(space).join(name.replace('/', "\\")).join("region")), old.map(|x| world.root.join(x))];
    let region = places.into_iter().flatten().find(|f| !names(f).is_empty())?;
    let ticks = level.get("DayTime").num().or_else(|| read_nbt_file(&world.root.join("data\\minecraft\\world_clocks.dat")).ok().and_then(|c| c.get("data").get("minecraft:overworld").get("total_ticks").num()));
    Some(Spot { pos, yaw: me.get("Rotation").at(0).num().unwrap_or(0.0), dim: name.to_string(), region, hour: ticks.map(|t| (t / 1000.0 + 6.0) % 24.0) })
}

static LEGACY: LazyLock<HashMap<u16, &'static str>> = LazyLock::new(|| {
    "1 stone,2 grass_block,3 dirt,4 cobblestone,5 oak_planks,6 oak_sapling,7 bedrock,8 water,9 water,10 lava,11 lava,12 sand,13 gravel,14 gold_ore,15 iron_ore,16 coal_ore,17 oak_log,18 oak_leaves,19 sponge,20 glass,21 lapis_ore,22 lapis_block,23 dispenser,24 sandstone,25 noteblock,26 bed,27 golden_rail,28 detector_rail,30 web,31 tall_grass,32 dead_bush,35 white_wool,37 dandelion,38 poppy,39 brown_mushroom,40 red_mushroom,41 gold_block,42 iron_block,43 stone_double_slab,44 stone_slab,45 brick_block,46 tnt,47 bookshelf,48 mossy_cobblestone,49 obsidian,50 torch,53 oak_stairs,54 chest,56 diamond_ore,57 diamond_block,58 crafting_table,59 wheat,60 farmland,61 furnace,62 lit_furnace,63 standing_sign,64 wooden_door,65 ladder,66 rail,67 stone_stairs,68 wall_sign,73 redstone_ore,78 snow_layer,79 ice,80 snow_block,81 cactus,82 clay,83 reeds,84 jukebox,85 fence,86 pumpkin,87 netherrack,88 soul_sand,89 glowstone,91 lit_pumpkin,95 white_stained_glass,97 stone_monster_egg,98 stonebrick,99 brown_mushroom_block,100 red_mushroom_block,101 iron_bars,102 glass_pane,103 melon_block,106 vine,107 fence_gate,108 brick_stairs,109 stone_brick_stairs,110 mycelium,111 waterlily,112 nether_brick,113 nether_brick_fence,114 nether_brick_stairs,121 end_stone,125 oak_double_slab,126 oak_slab,128 sandstone_stairs,129 emerald_ore,133 emerald_block,134 spruce_stairs,135 birch_stairs,136 jungle_stairs,139 cobblestone_wall,145 anvil,152 redstone_block,153 quartz_ore,155 quartz_block,159 white_stained_hardened_clay,160 white_stained_glass_pane,161 acacia_leaves,162 acacia_log,163 acacia_stairs,164 dark_oak_stairs,168 prismarine,169 sea_lantern,170 hay_block,172 hardened_clay,173 coal_block,174 packed_ice,175 double_fern,179 red_sandstone,198 end_rod,199 chorus_plant,201 purpur_block,206 end_bricks,208 grass_path,213 magma,251 white_concrete"
        .split(',')
        .filter_map(|x| x.split_once(' '))
        .map(|(n, name)| (n.parse().unwrap(), name))
        .collect()
});
const COLORS: [&str; 16] = ["white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray", "silver", "cyan", "purple", "blue", "brown", "green", "red", "black"];
const WOODS: [&str; 6] = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak"];

fn legacy_name(id: u16, meta: u8) -> String {
    if id == 0 {
        return "air".into();
    }
    let name = LEGACY.get(&id).copied().unwrap_or("stone");
    let meta = meta as usize;
    match id {
        5 | 125 | 126 => name.replacen("oak", WOODS.get(meta & 7).unwrap_or(&"oak"), 1),
        17 | 18 => name.replacen("oak", WOODS[meta & 3], 1),
        161 | 162 => name.replacen("acacia", WOODS[4 + (meta & 1)], 1),
        35 | 95 | 159 | 160 | 251 => name.replacen("white", COLORS[meta & 15], 1),
        1 => ["stone", "granite", "smooth_granite", "diorite", "smooth_diorite", "andesite", "smooth_andesite"].get(meta).unwrap_or(&"stone").to_string(),
        _ => name.into(),
    }
}

fn soft(name: &str) -> bool {
    rx!(r"(^|_)(air|water|lava|grass|fern|flower|sapling|tulip|dandelion|poppy|orchid|allium|bluet|daisy|cornflower|lily_pad|waterlily|rose|peony|lilac|bush|wheat|carrots|potatoes|beetroots|vines?|torch|rail|carpet|sign|banner|button|lever|pressure_plate|wire|repeater|comparator|kelp|seagrass|coral|coral_fan|fire|ladder|cobweb|web|litter|petals|roots|sprouts|dripleaf|cane|reeds|door|gate|snow|snow_layer|lichen|vein|column|pickle|fungus|skull|head|candle|lantern|chain|portal|eyeblossom|propagule|bed|bars|plant|blossom|moss)$|(red|brown)_mushroom$|(pumpkin|melon)_stem$|^(light|cocoa|scaffolding|cactus_flower)$").is_match(name)
}

struct Kind {
    name: String,
    bare: String,
    props: Props,
    number: Option<(u16, u8)>,
    air: bool,
    solid: bool,
    kind: u8,
}

struct Section {
    y: i32,
    data: Nbt,
    cells: Option<Vec<u16>>,
}

struct Chunk {
    sections: Vec<Section>,
    spans: bool,
}

struct Reader {
    region: PathBuf,
    chunks: HashMap<(i32, i32), Option<Chunk>>,
    ids: HashMap<String, u16>,
    kinds: Vec<Kind>,
}

fn half(a: Option<&[u8]>, i: usize) -> u8 {
    a.and_then(|a| a.get(i >> 1)).map(|b| (b >> ((i & 1) * 4)) & 15).unwrap_or(0)
}

fn cell_at(x: i32, y: i32, z: i32) -> usize {
    (((y & 15) << 8) | ((z & 15) << 4) | (x & 15)) as usize
}

impl Reader {
    fn new(region: PathBuf) -> Reader {
        let mut out = Reader { region, chunks: HashMap::new(), ids: HashMap::new(), kinds: Vec::new() };
        out.intern("minecraft:air", Vec::new(), None);
        out
    }
    fn add(&mut self, name: &str, props: Props, number: Option<(u16, u8)>) -> u16 {
        let bare = rx!(r"^[\w.-]+:").replace(name, "").into_owned();
        let air = matches!(bare.as_str(), "air" | "cave_air" | "void_air");
        let kind = if rx!(r"leaves$|wart_block$|shroomlight").is_match(&bare) {
            3
        } else if rx!(r"(_log|_wood|_stem|_hyphae)$").is_match(&bare) {
            2
        } else {
            1
        };
        self.kinds.push(Kind { name: name.into(), solid: !air && !soft(&bare), bare, props, number, air, kind });
        (self.kinds.len() - 1) as u16
    }
    fn intern(&mut self, name: &str, props: Props, number: Option<(u16, u8)>) -> u16 {
        let mut key = name.to_string();
        if !props.is_empty() {
            let mut sorted: Vec<String> = props.iter().map(|(k, v)| format!("{k}={v}")).collect();
            sorted.sort();
            key = format!("{name}|{}", sorted.join(","));
        }
        if let Some(id) = self.ids.get(&key) {
            return *id;
        }
        let id = self.add(name, props, number);
        self.ids.insert(key, id);
        id
    }
    fn decode(&mut self, section: &Nbt, spans: bool) -> Vec<u16> {
        if let Some(blocks) = section.get("Blocks").raw() {
            let (add, data) = (section.get("Add").raw(), section.get("Data").raw());
            return (0..4096)
                .map(|i| {
                    let id = blocks.get(i).copied().unwrap_or(0) as u16 | (half(add, i) as u16) << 8;
                    if id == 0 {
                        return 0;
                    }
                    let meta = half(data, i);
                    let number = if LEGACY.contains_key(&id) { (id, meta) } else { (1, 0) };
                    self.intern(&format!("minecraft:{}", legacy_name(id, meta)), Vec::new(), Some(number))
                })
                .collect();
        }
        let states = section.get("block_states");
        let palette: Vec<u16> = states
            .get("palette")
            .or(section.get("Palette"))
            .list()
            .iter()
            .map(|e| {
                let x = e.get("").or(e);
                if let Nbt::Text(name) = x {
                    return self.intern(name, Vec::new(), None);
                }
                let name = x.get("Name").or(x.get("id")).text();
                let mut props: Props = match x.get("Properties").or(x.get("properties")) {
                    Nbt::Map(map) => map.iter().map(|(k, v)| (k.clone(), v.text())).collect(),
                    _ => Vec::new(),
                };
                props.sort();
                self.intern(if name.is_empty() { "minecraft:air" } else { &name }, props, None)
            })
            .collect();
        let data = states.get("data").or(section.get("BlockStates")).raw();
        let Some(data) = data.filter(|_| palette.len() > 1) else { return vec![palette.first().copied().unwrap_or(0); 4096] };
        let bits = (usize::BITS - (palette.len() - 1).leading_zeros()).max(4) as usize;
        let each = 64 / bits;
        (0..4096).map(|i| palette.get(packed(data, if spans { i * bits } else { i / each * 64 + i % each * bits }, bits)).copied().unwrap_or(0)).collect()
    }
    fn load(&mut self, cx: i32, cz: i32) {
        if self.chunks.contains_key(&(cx, cz)) {
            return;
        }
        let chunk = read_chunk(&self.region, cx, cz).and_then(|raw| {
            let list = raw.get("sections").or(raw.get("Level").get("Sections")).list();
            let sections: Vec<Section> = list.iter().filter_map(|s| Some(Section { y: s.get("Y").int()? as i32, data: s.clone(), cells: None })).collect();
            (!sections.is_empty()).then(|| Chunk { sections, spans: raw.get("DataVersion").int().unwrap_or(0) < 2529 })
        });
        self.chunks.insert((cx, cz), chunk);
    }
    fn block(&mut self, x: i32, y: i32, z: i32) -> i32 {
        let at = (x >> 4, z >> 4);
        self.load(at.0, at.1);
        let Some(chunk) = self.chunks.get(&at).and_then(|c| c.as_ref()) else { return -1 };
        let spans = chunk.spans;
        let Some(i) = chunk.sections.iter().position(|s| s.y == y >> 4) else { return 0 };
        if let Some(cells) = &chunk.sections[i].cells {
            return cells[cell_at(x, y, z)] as i32;
        }
        let data = chunk.sections[i].data.clone();
        let cells = self.decode(&data, spans);
        let out = cells[cell_at(x, y, z)] as i32;
        if let Some(Some(chunk)) = self.chunks.get_mut(&at) {
            chunk.sections[i].cells = Some(cells);
        }
        out
    }
    fn section(&mut self, x: i32, y: i32, z: i32) -> Option<&Nbt> {
        self.load(x >> 4, z >> 4);
        self.chunks.get(&(x >> 4, z >> 4))?.as_ref()?.sections.iter().find(|s| s.y == y >> 4).map(|s| &s.data)
    }
    fn light(&mut self, x: i32, y: i32, z: i32, sunny: bool) -> u8 {
        let i = cell_at(x, y, z);
        let section = self.section(x, y, z);
        let read = |key: &str| section.and_then(|s| s.get(key).raw()).filter(|a| a.len() == 2048).map(|a| half(Some(a), i));
        let sky = read("SkyLight").unwrap_or(if sunny { 15 } else { 0 });
        sky << 4 | read("BlockLight").unwrap_or(0)
    }
    fn biome(&mut self, x: i32, y: i32, z: i32) -> String {
        self.section(x, y, z).map(|s| s.get("biomes").get("palette").at(0).clone()).map(|b| b.get("").or(&b).text()).unwrap_or_default()
    }
    fn solid(&self, id: i32) -> bool {
        id >= 0 && self.kinds[id as usize].solid
    }
}

const AHEAD: [[i32; 2]; 4] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const RIGHT: [[i32; 2]; 4] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

#[derive(Clone, Copy)]
pub struct Place {
    pub x: i32,
    pub y: i32,
    pub z: i32,
    pub side: usize,
}

impl Place {
    fn spot(&self, c: i32, r: i32, d: i32) -> (i32, i32, i32) {
        let (right, ahead) = (RIGHT[self.side], AHEAD[self.side]);
        (self.x + right[0] * (c - MID) + ahead[0] * d, self.y + FEET - 1 - r, self.z + right[1] * (c - MID) + ahead[1] * d)
    }
    pub fn at(&self, c: i32, r: i32) -> (i32, i32, i32) {
        self.spot(c, r, 0)
    }
}

pub type Named = (String, Props, Option<(u16, u8)>);

pub struct View {
    pub stamp: String,
    pub world: String,
    pub region: PathBuf,
    pub place: Place,
    pub names: Vec<Named>,
    pub show: Value,
}

pub enum Look3 {
    Same,
    Fresh(Box<View>),
}

struct Tiles {
    art: Art,
    turn: usize,
    pixels: Vec<u8>,
    whole: Vec<bool>,
    names: Vec<Named>,
    of: HashMap<i32, u16>,
    known: HashSet<String>,
    mods: PathBuf,
    mods_read: bool,
}

impl Tiles {
    fn need(&mut self, space: &str) {
        if self.known.contains(space) || self.mods_read {
            return;
        }
        self.mods_read = true;
        for name in names(&self.mods).into_iter().filter(|n| n.ends_with(".jar")).take(500) {
            if let Some(jar) = Jar::open(&self.mods.join(name), block_files()).filter(|j| !j.spaces.is_empty()) {
                self.art.jars.borrow_mut().push(Rc::new(jar));
            }
        }
    }
    fn tile(&mut self, w: &Reader, id: i32) -> u16 {
        if id < 0 || w.kinds[id as usize].air {
            return 0;
        }
        if let Some(tile) = self.of.get(&id) {
            return *tile;
        }
        let kind = &w.kinds[id as usize];
        self.need(crate::blocks::split_id(&kind.name).0);
        let pixels = self.art.render(&kind.name, &kind.props, self.turn);
        let mut tile = 0;
        if pixels.chunks(4).any(|p| p[3] > 0) {
            self.whole.push(pixels.chunks(4).all(|p| p[3] == 255));
            self.pixels.extend_from_slice(&pixels);
            self.names.push((kind.name.clone(), kind.props.clone(), kind.number));
            tile = self.names.len() as u16;
        }
        self.of.insert(id, tile);
        tile
    }
    fn is_whole(&self, tile: u16) -> bool {
        tile > 0 && self.whole[tile as usize - 1]
    }
}

pub fn build(instance: &Path, jars: &[PathBuf], stamp: &str) -> Option<Look3> {
    let world = last_world(instance)?;
    if stamp == world.stamp {
        return Some(Look3::Same);
    }
    let me = where_is(&world)?;
    let mut w = Reader::new(me.region.clone());
    let [px, py0, pz] = me.pos.map(|v| (v + 0.01).floor() as i32);
    if w.block(px, py0, pz) < 0 {
        return None;
    }
    let mut hard = |y: i32| {
        let id = w.block(px, y, pz);
        w.solid(id)
    };
    let mut py = py0;
    while py > py0 - 14 && !hard(py - 1) {
        py -= 1;
    }
    if !hard(py - 1) {
        py = py0;
    }
    if hard(py) && !hard(py + 1) {
        py += 1;
    }
    let faced = (((me.yaw / 90.0).round() as i64 + 2).rem_euclid(4)) as usize;
    let mut room = |side: usize| {
        let place = Place { x: px, y: py, z: pz, side };
        let (mut seen, mut next) = (HashSet::new(), vec![(MID, FEET - 1)]);
        while let Some((c, r)) = next.pop() {
            if seen.len() >= 70 {
                break;
            }
            if seen.contains(&(c, r)) || (c - MID).abs() > 14 || (r - FEET).abs() > 9 {
                continue;
            }
            let (x, y, z) = place.at(c, r);
            let id = w.block(x, y, z);
            if w.solid(id) {
                continue;
            }
            seen.insert((c, r));
            next.extend([(c + 1, r), (c - 1, r), (c, r + 1), (c, r - 1)]);
        }
        seen.len() as f64
    };
    let side = if room((faced + 1) % 4) > room(faced) * 1.6 { (faced + 1) % 4 } else { faced };
    let place = Place { x: px, y: py, z: pz, side };
    let turn = [0, 3, 2, 1][side];

    let size = COLS * ROWS;
    let (mut front, mut open, mut sunny) = (vec![0i32; size], vec![false; size], vec![false; size]);
    for c in 0..COLS {
        let mut roof = false;
        for up in 1..48 {
            let (x, y, z) = place.at(c as i32, -up);
            let id = w.block(x, y, z);
            if w.solid(id) {
                roof = true;
                break;
            }
        }
        for r in 0..ROWS {
            let (x, y, z) = place.at(c as i32, r as i32);
            let i = r * COLS + c;
            front[i] = w.block(x, y, z);
            roof |= w.solid(front[i]);
            sunny[i] = !roof;
        }
    }
    let nether = me.dim == "the_nether";
    let end = me.dim == "the_end";
    let mut queue = vec![((FEET - 1) * COLS as i32 + MID) as usize];
    if !nether {
        queue.extend((0..size).filter(|i| sunny[*i]));
    }
    while let Some(i) = queue.pop() {
        if open[i] || w.solid(front[i]) {
            continue;
        }
        open[i] = true;
        let c = i % COLS;
        if c > 0 {
            queue.push(i - 1);
        }
        if c < COLS - 1 {
            queue.push(i + 1);
        }
        if i >= COLS {
            queue.push(i - COLS);
        }
        if i < size - COLS {
            queue.push(i + COLS);
        }
    }
    let near = |i: usize| {
        let (c, r) = (i % COLS, i / COLS);
        (r.saturating_sub(1)..=(r + 1).min(ROWS - 1)).any(|y| (c.saturating_sub(1)..=(c + 1).min(COLS - 1)).any(|x| open[y * COLS + x]))
    };

    let opened: Vec<Rc<Jar>> = jars.iter().filter_map(|f| Jar::open(f, block_files())).map(Rc::new).collect();
    let known = opened.iter().flat_map(|j| j.spaces.iter().cloned()).collect();
    let biome = w.biome(px, py, pz);
    let mut tiles = Tiles { art: Art::new(opened, &biome), turn, pixels: Vec::new(), whole: Vec::new(), names: Vec::new(), of: HashMap::new(), known, mods: instance.join("mods"), mods_read: false };
    let mut fillers: HashMap<&'static str, i32> = HashMap::new();
    let secret = rx!(r"_ore$|ancient_debris|spawner|chest|vault|raw_.*_block");
    let (mut out_front, mut out_back) = (vec![0u16; size], vec![0u16; size * LAYERS]);
    let (mut out_solid, mut depth, mut back_light, mut front_light, mut sky) = (vec![0u8; size], vec![0u8; size * LAYERS], vec![0u8; size * LAYERS], vec![0u8; size], vec![0u8; size]);
    for c in 0..COLS {
        for r in 0..ROWS {
            let i = r * COLS + c;
            let (cc, rr) = (c as i32, r as i32);
            let mut id = front[i];
            if id >= 0 && !near(i) && (!w.solid(id) || secret.is_match(&w.kinds[id as usize].bare)) {
                let y = place.at(cc, rr).1;
                let name = if nether {
                    "minecraft:netherrack"
                } else if end {
                    "minecraft:end_stone"
                } else if y < 0 {
                    "minecraft:deepslate"
                } else {
                    "minecraft:stone"
                };
                id = *fillers.entry(name).or_insert_with(|| w.add(name, Vec::new(), None) as i32);
            }
            out_front[i] = tiles.tile(&w, id);
            if w.solid(id) {
                out_solid[i] = w.kinds[id as usize].kind;
            }
            if open[i] {
                let (x, y, z) = place.at(cc, rr);
                front_light[i] = w.light(x, y, z, sunny[i]);
            }
            let (mut n, mut stopped, mut last, mut bright) = (0, false, front_light[i], sunny[i]);
            for d in 1..=DEPTH {
                let (x, y, z) = place.spot(cc, rr, d);
                let deep = w.block(x, y, z);
                if deep < 0 {
                    break;
                }
                let t = tiles.tile(&w, deep);
                let whole = tiles.is_whole(t);
                if t > 0 && n < LAYERS && (n < LAYERS - 1 || whole) {
                    let at = i * LAYERS + n;
                    out_back[at] = t;
                    depth[at] = d as u8;
                    back_light[at] = last;
                    n += 1;
                }
                if whole {
                    stopped = true;
                    break;
                }
                last = w.light(x, y, z, bright);
                bright = last >> 4 > 7;
            }
            sky[i] = (nether || end || !stopped && last >> 4 > 3) as u8;
        }
    }
    for i in (0..size).filter(|i| open[*i]) {
        let (c, r) = ((i % COLS) as f64, (i / COLS) as f64);
        let glow = (11.0 - (c - MID as f64).hypot(r - FEET as f64 + 1.0)).round().max(0.0) as u8;
        front_light[i] = front_light[i] & 240 | (front_light[i] & 15).max(glow);
    }
    let mut lit = open.clone();
    for step in 0..10 {
        let mut more = lit.clone();
        let loss = if step > 0 { 2 } else { 1 };
        for i in (0..size).filter(|i| !lit[*i]) {
            let c = i % COLS;
            let (mut a, mut b) = (0u8, 0u8);
            let mut around = |j: usize| {
                if lit[j] {
                    a = a.max(front_light[j] >> 4);
                    b = b.max(front_light[j] & 15);
                }
            };
            if c > 0 {
                around(i - 1);
            }
            if c < COLS - 1 {
                around(i + 1);
            }
            if i >= COLS {
                around(i - COLS);
            }
            if i + COLS < size {
                around(i + COLS);
            }
            if a > 0 || b > 0 {
                front_light[i] = a.saturating_sub(loss) << 4 | b.saturating_sub(loss);
                more[i] = true;
            }
        }
        lit = more;
    }
    let bytes = |x: &[u8]| json!({ "$u8": STANDARD.encode(x) });
    let words = |x: &[u16]| json!({ "$u16": STANDARD.encode(x.iter().flat_map(|n| n.to_le_bytes()).collect::<Vec<u8>>()) });
    let listed: Vec<Value> = tiles
        .names
        .iter()
        .map(|(name, props, number)| {
            let props: Map<String, Value> = props.iter().map(|(k, v)| (k.clone(), json!(v))).collect();
            match number {
                Some((id, meta)) => json!([name, props, [id, meta]]),
                None => json!([name, props]),
            }
        })
        .collect();
    let show = json!({
        "stamp": world.stamp, "world": world.name, "dim": me.dim, "hour": me.hour, "cols": COLS, "rows": ROWS, "mid": MID, "feet": FEET, "layers": LAYERS, "deep": DEPTH,
        "tiles": bytes(&tiles.pixels), "names": listed, "place": { "px": px, "py": py, "pz": pz, "side": side },
        "front": words(&out_front), "solid": bytes(&out_solid), "back": words(&out_back), "depth": bytes(&depth), "backLight": bytes(&back_light), "frontLight": bytes(&front_light), "sky": bytes(&sky)
    });
    Some(Look3::Fresh(Box::new(View { stamp: world.stamp, world: world.name, region: me.region, place, names: tiles.names, show })))
}
