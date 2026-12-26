use crate::base::*;
use crate::blocks::Props;
use crate::nbt::unpack;
use std::collections::{BTreeSet, HashMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, PartialEq)]
pub enum Node {
    Byte(i8),
    Raw(u8, Vec<u8>),
    Array(u8, Vec<u8>),
    Text(Vec<u8>),
    List(u8, Vec<Node>),
    Map(Vec<(Vec<u8>, Node)>),
}

impl Node {
    fn kind(&self) -> u8 {
        match self {
            Node::Byte(_) => 1,
            Node::Raw(k, _) | Node::Array(k, _) => *k,
            Node::Text(_) => 8,
            Node::List(..) => 9,
            Node::Map(_) => 10,
        }
    }
    fn get(&self, name: &str) -> Option<&Node> {
        match self {
            Node::Map(list) => list.iter().find(|(k, _)| k == name.as_bytes()).map(|(_, v)| v),
            _ => None,
        }
    }
    fn get_mut(&mut self, name: &str) -> Option<&mut Node> {
        match self {
            Node::Map(list) => list.iter_mut().find(|(k, _)| k == name.as_bytes()).map(|(_, v)| v),
            _ => None,
        }
    }
    fn put(&mut self, name: &str, value: Node) {
        if let Some(was) = self.get_mut(name) {
            *was = value;
        } else if let Node::Map(list) = self {
            list.push((name.as_bytes().to_vec(), value));
        }
    }
    fn drop_key(&mut self, name: &str) {
        if let Node::Map(list) = self {
            list.retain(|(k, _)| k != name.as_bytes());
        }
    }
    fn int(&self) -> Option<i64> {
        match self {
            Node::Byte(n) => Some(*n as i64),
            Node::Raw(2, b) => Some(i16::from_be_bytes(b[..].try_into().ok()?) as i64),
            Node::Raw(3, b) => Some(i32::from_be_bytes(b[..].try_into().ok()?) as i64),
            Node::Raw(4, b) => Some(i64::from_be_bytes(b[..].try_into().ok()?)),
            _ => None,
        }
    }
    fn text(&self) -> Option<String> {
        match self {
            Node::Text(b) => Some(String::from_utf8_lossy(b).into_owned()),
            other => other.int().map(|n| n.to_string()),
        }
    }
    fn array(&self) -> Option<&Vec<u8>> {
        match self {
            Node::Array(_, b) => Some(b),
            _ => None,
        }
    }
    fn array_mut(&mut self) -> Option<&mut Vec<u8>> {
        match self {
            Node::Array(_, b) => Some(b),
            _ => None,
        }
    }
    fn list(&self) -> &[Node] {
        match self {
            Node::List(_, v) => v,
            _ => &[],
        }
    }
}

fn word(text: &str) -> Node {
    Node::Text(text.as_bytes().to_vec())
}

struct Reader<'a> {
    data: &'a [u8],
    at: usize,
}

impl Reader<'_> {
    fn take(&mut self, size: usize) -> Option<Vec<u8>> {
        let end = self.at.checked_add(size)?;
        let out = self.data.get(self.at..end)?.to_vec();
        self.at = end;
        Some(out)
    }
    fn byte(&mut self) -> Option<u8> {
        self.take(1).map(|b| b[0])
    }
    fn name(&mut self) -> Option<Vec<u8>> {
        let size = self.take(2)?;
        self.take(u16::from_be_bytes([size[0], size[1]]) as usize)
    }
    fn count(&mut self) -> Option<i32> {
        self.take(4).map(|b| i32::from_be_bytes(b[..].try_into().unwrap()))
    }
    fn value(&mut self, kind: u8, depth: u32) -> Option<Node> {
        if depth > 64 {
            return None;
        }
        Some(match kind {
            1 => Node::Byte(self.byte()? as i8),
            2 => Node::Raw(2, self.take(2)?),
            3 | 5 => Node::Raw(kind, self.take(4)?),
            4 | 6 => Node::Raw(kind, self.take(8)?),
            7 | 11 | 12 => {
                let count = usize::try_from(self.count()?).ok()?;
                let each = match kind {
                    7 => 1,
                    11 => 4,
                    _ => 8,
                };
                Node::Array(kind, self.take(count.checked_mul(each)?)?)
            }
            8 => Node::Text(self.name()?),
            9 => {
                let inner = self.byte()?;
                let count = self.count()?;
                let mut out = Vec::new();
                for _ in 0..count.max(0) {
                    out.push(self.value(inner, depth + 1)?);
                }
                Node::List(inner, out)
            }
            10 => {
                let mut out = Vec::new();
                loop {
                    let inner = self.byte()?;
                    if inner == 0 {
                        break;
                    }
                    let name = self.name()?;
                    out.push((name, self.value(inner, depth + 1)?));
                }
                Node::Map(out)
            }
            _ => return None,
        })
    }
}

pub struct Tree {
    name: Vec<u8>,
    root: Node,
}

pub fn parse(data: &[u8]) -> Option<Tree> {
    let mut r = Reader { data, at: 0 };
    if r.byte()? != 10 {
        return None;
    }
    Some(Tree { name: r.name()?, root: r.value(10, 0)? })
}

fn write_name(out: &mut Vec<u8>, name: &[u8]) {
    out.extend((name.len() as u16).to_be_bytes());
    out.extend(name);
}

fn write_node(out: &mut Vec<u8>, node: &Node) {
    match node {
        Node::Byte(n) => out.push(*n as u8),
        Node::Raw(_, b) => out.extend(b),
        Node::Array(kind, b) => {
            let each = match kind {
                7 => 1,
                11 => 4,
                _ => 8,
            };
            out.extend(((b.len() / each) as i32).to_be_bytes());
            out.extend(b);
        }
        Node::Text(b) => write_name(out, b),
        Node::List(kind, list) => {
            out.push(*kind);
            out.extend((list.len() as i32).to_be_bytes());
            list.iter().for_each(|x| write_node(out, x));
        }
        Node::Map(list) => {
            for (name, value) in list {
                out.push(value.kind());
                write_name(out, name);
                write_node(out, value);
            }
            out.push(0);
        }
    }
}

pub fn write(tree: &Tree) -> Vec<u8> {
    let mut out = vec![10];
    write_name(&mut out, &tree.name);
    write_node(&mut out, &tree.root);
    out
}

#[derive(Clone)]
pub struct Edit {
    pub x: i32,
    pub y: i32,
    pub z: i32,
    pub name: String,
    pub props: Props,
    pub number: Option<(u16, u8)>,
}

type Entry = (String, Props);

fn key_of((name, props): &Entry) -> String {
    let mut list: Vec<String> = props.iter().map(|(k, v)| format!("{k}={v}")).collect();
    list.sort();
    format!("{name}|{}", list.join(","))
}

fn read_entry(node: &Node) -> Entry {
    if let Node::Text(_) = node {
        return (node.text().unwrap_or_default(), Vec::new());
    }
    if let Some(bare) = node.get("") {
        return (bare.text().unwrap_or_default(), Vec::new());
    }
    let name = node.get("Name").or_else(|| node.get("id")).and_then(Node::text).unwrap_or_else(|| "minecraft:air".into());
    let props = match node.get("Properties").or_else(|| node.get("properties")) {
        Some(Node::Map(list)) => list.iter().map(|(k, v)| (String::from_utf8_lossy(k).into_owned(), v.text().unwrap_or_default())).collect(),
        _ => Vec::new(),
    };
    (name, props)
}

fn bits_for(count: usize) -> usize {
    ((usize::BITS - count.saturating_sub(1).leading_zeros()) as usize).max(4)
}

fn pack(cells: &[u16], bits: usize, spans: bool) -> Vec<u8> {
    let each = 64 / bits;
    let mut words = vec![0u64; if spans { (4096 * bits).div_ceil(64) } else { 4096usize.div_ceil(each) }];
    for (i, v) in cells.iter().enumerate() {
        let bit = if spans { i * bits } else { i / each * 64 + i % each * bits };
        let (at, shift) = (bit / 64, bit % 64);
        words[at] |= (*v as u64) << shift;
        if spans && shift + bits > 64 {
            words[at + 1] |= *v as u64 >> (64 - shift);
        }
    }
    words.iter().flat_map(|w| w.to_be_bytes()).collect()
}

const NUMBERS: i64 = 1451;
const TALL: i64 = 2844;

struct Change {
    at: usize,
    entry: Entry,
    number: Option<(u16, u8)>,
}

fn half(data: &mut [u8], i: usize, v: u8) {
    data[i >> 1] = if i & 1 == 1 { data[i >> 1] & 15 | v << 4 } else { data[i >> 1] & 240 | v };
}

fn edit_numbers(section: &mut Node, changes: &[Change]) -> usize {
    let sound = section.get("Blocks").and_then(Node::array).map(|b| b.len()) == Some(4096) && section.get("Data").and_then(Node::array).map(|b| b.len()) == Some(2048);
    if !sound {
        return 0;
    }
    let mut done = 0;
    for change in changes {
        let Some((id, meta)) = change.number else { continue };
        section.get_mut("Blocks").unwrap().array_mut().unwrap()[change.at] = id as u8;
        half(section.get_mut("Data").unwrap().array_mut().unwrap(), change.at, meta & 15);
        if let Some(more) = section.get_mut("Add").and_then(Node::array_mut).filter(|b| b.len() == 2048) {
            half(more, change.at, (id >> 8) as u8);
        }
        done += 1;
    }
    done
}

fn empty_section(y: i32, numbers: bool) -> Node {
    let bytes = |size: usize, fill: u8| Node::Array(7, vec![fill; size]);
    let mut out = Node::Map(vec![(b"Y".to_vec(), Node::Byte(y as i8))]);
    if numbers {
        out.put("Blocks", bytes(4096, 0));
        out.put("Data", bytes(2048, 0));
    } else {
        out.put("Palette", Node::List(10, vec![Node::Map(vec![(b"Name".to_vec(), word("minecraft:air"))])]));
        out.put("BlockStates", Node::Array(12, vec![0; 2048]));
    }
    out.put("BlockLight", bytes(2048, 0));
    out.put("SkyLight", bytes(2048, 255));
    out
}

const CLEAR: &[u8] = &[
    0, 6, 20, 27, 28, 31, 32, 37, 38, 39, 40, 50, 51, 55, 59, 63, 65, 66, 68, 69, 70, 72, 75, 76, 77, 83, 90, 93, 94, 95, 96, 101, 102, 104, 105, 106, 111, 115, 131, 132, 141, 142, 143, 147, 148, 149, 150, 157, 160, 171, 175,
];

fn heights(level: &mut Node, sections: &str, list: &[Edit]) {
    if level.get("HeightMap").and_then(Node::array).map(|b| b.len()) != Some(1024) {
        return;
    }
    let mut top: Vec<(i64, Vec<u8>)> = level.get(sections).map(|s| s.list().iter().filter_map(|s| Some((s.get("Y")?.int()?, s.get("Blocks")?.array()?.clone()))).filter(|s| s.1.len() == 4096).collect()).unwrap_or_default();
    top.sort_by_key(|s| std::cmp::Reverse(s.0));
    let columns: BTreeSet<usize> = list.iter().map(|e| ((e.z & 15) << 4 | (e.x & 15)) as usize).collect();
    let found: Vec<(usize, i32)> = columns
        .into_iter()
        .map(|column| {
            let high = top.iter().find_map(|(y, blocks)| (0..16usize).rev().find(|n| !CLEAR.contains(&blocks[n << 8 | column])).map(|n| *y as i32 * 16 + n as i32 + 1)).unwrap_or(0);
            (column, high)
        })
        .collect();
    let map = level.get_mut("HeightMap").unwrap().array_mut().unwrap();
    for (column, high) in found {
        map[column * 4..column * 4 + 4].copy_from_slice(&high.to_be_bytes());
    }
}

fn props_node(props: &Props) -> Node {
    Node::Map(props.iter().map(|(k, v)| (k.as_bytes().to_vec(), word(v))).collect())
}

fn edit_section(section: &mut Node, changes: &[Change], version: i64) -> bool {
    if version < TALL && section.get("Palette").is_none() {
        let fresh = empty_section(0, false);
        for name in ["Palette", "BlockStates"] {
            section.put(name, fresh.get(name).unwrap().clone());
        }
    }
    let modern = section.get("block_states").is_some();
    let (palette, data) = if modern { ("palette", "data") } else { ("Palette", "BlockStates") };
    let holder = if modern { section.get_mut("block_states").unwrap() } else { section };
    let Some(Node::List(kind, list)) = holder.get(palette).cloned() else { return false };
    let short = kind == 8 || list.iter().any(|e| e.get("").is_some() || e.get("id").is_some());
    let mut entries: Vec<Entry> = list.iter().map(read_entry).collect();
    let spans = version < 2529;
    let bits = bits_for(entries.len());
    let mut cells = vec![0u16; 4096];
    if let Some(old) = holder.get(data).and_then(Node::array).filter(|_| entries.len() > 1) {
        let each = 64 / bits;
        for (i, cell) in cells.iter_mut().enumerate() {
            let at = if spans { i * bits } else { i / each * 64 + i % each * bits };
            *cell = crate::nbt::packed(old, at, bits).min(entries.len() - 1) as u16;
        }
    }
    let mut index: HashMap<String, u16> = entries.iter().enumerate().map(|(i, e)| (key_of(e), i as u16)).collect();
    for change in changes {
        let at = *index.entry(key_of(&change.entry)).or_insert_with(|| {
            entries.push(change.entry.clone());
            (entries.len() - 1) as u16
        });
        cells[change.at] = at;
    }
    let used: Vec<u16> = cells.iter().copied().collect::<BTreeSet<_>>().into_iter().collect();
    let remap: HashMap<u16, u16> = used.iter().enumerate().map(|(i, old)| (*old, i as u16)).collect();
    let kept: Vec<&Entry> = used.iter().map(|i| &entries[*i as usize]).collect();
    cells.iter_mut().for_each(|c| *c = remap[c]);
    let node = if short {
        let plain = kept.iter().all(|e| e.1.is_empty());
        let nodes = kept
            .iter()
            .map(|(name, props)| {
                if !props.is_empty() {
                    Node::Map(vec![(b"id".to_vec(), word(name)), (b"properties".to_vec(), props_node(props))])
                } else if plain {
                    word(name)
                } else {
                    Node::Map(vec![(Vec::new(), word(name))])
                }
            })
            .collect();
        Node::List(if plain { 8 } else { 10 }, nodes)
    } else {
        let nodes = kept
            .iter()
            .map(|(name, props)| {
                let mut out = vec![(b"Name".to_vec(), word(name))];
                if !props.is_empty() {
                    out.push((b"Properties".to_vec(), props_node(props)));
                }
                Node::Map(out)
            })
            .collect();
        Node::List(10, nodes)
    };
    let count = kept.len();
    holder.put(palette, node);
    if count > 1 {
        holder.put(data, Node::Array(12, pack(&cells, bits_for(count), spans)));
    } else if modern {
        holder.drop_key(data);
    } else {
        holder.put(data, Node::Array(12, pack(&cells, 4, spans)));
    }
    true
}

fn edit_chunk(tree: &mut Tree, list: &[Edit]) -> (usize, usize) {
    let version = tree.root.get("DataVersion").and_then(Node::int).unwrap_or(0);
    let level = if tree.root.get("Level").is_some() { tree.root.get_mut("Level").unwrap() } else { &mut tree.root };
    let Some(name) = ["sections", "Sections"].into_iter().find(|n| level.get(n).is_some()) else { return (0, list.len()) };
    let numbers = version < NUMBERS || level.get(name).unwrap().list().iter().any(|s| s.get("Blocks").is_some());
    let mut by_section: Vec<(i32, Vec<Change>)> = Vec::new();
    for e in list {
        let y = e.y >> 4;
        let change = Change { at: ((e.y & 15) << 8 | (e.z & 15) << 4 | (e.x & 15)) as usize, entry: (e.name.clone(), e.props.clone()), number: e.number };
        match by_section.iter_mut().find(|s| s.0 == y) {
            Some(s) => s.1.push(change),
            None => by_section.push((y, vec![change])),
        }
    }
    let (mut done, mut skipped) = (0, 0);
    for (y, changes) in by_section {
        let Some(Node::List(kind, sections)) = level.get_mut(name) else { break };
        let mut at = sections.iter().position(|s| s.get("Y").and_then(Node::int) == Some(y as i64));
        if version < TALL {
            if !(0..=15).contains(&y) {
                at = None;
            } else if at.is_none() {
                *kind = 10;
                sections.push(empty_section(y, numbers));
                at = Some(sections.len() - 1);
            }
        }
        let count = match at {
            None => 0,
            Some(at) if numbers => edit_numbers(&mut sections[at], &changes),
            Some(at) => {
                if edit_section(&mut sections[at], &changes, version) {
                    changes.len()
                } else {
                    0
                }
            }
        };
        done += count;
        skipped += changes.len() - count;
    }
    if done == 0 {
        return (0, skipped);
    }
    if numbers {
        heights(level, name, list);
        level.put("LightPopulated", Node::Byte(0));
    } else {
        level.put("isLightOn", Node::Byte(0));
        level.drop_key("Heightmaps");
    }
    let gone: HashSet<(i64, i64, i64)> = list.iter().map(|e| (e.x as i64, e.y as i64, e.z as i64)).collect();
    for name in ["block_entities", "TileEntities"] {
        if let Some(Node::List(_, all)) = level.get_mut(name) {
            all.retain(|b| {
                let n = |k: &str| b.get(k).and_then(Node::int).unwrap_or(i64::MIN);
                !gone.contains(&(n("x"), n("y"), n("z")))
            });
        }
    }
    (done, skipped)
}

pub fn apply_edits(region: &Path, edits: &[Edit], backup: &Path) -> Res<(usize, usize)> {
    let mut files: Vec<(PathBuf, Vec<((i32, i32), Vec<Edit>)>)> = Vec::new();
    for e in edits {
        let (cx, cz) = (e.x >> 4, e.z >> 4);
        let file = region.join(format!("r.{}.{}.mca", cx >> 5, cz >> 5));
        let at = files.iter().position(|f| f.0 == file).unwrap_or_else(|| {
            files.push((file, Vec::new()));
            files.len() - 1
        });
        let chunks = &mut files[at].1;
        match chunks.iter_mut().find(|c| c.0 == (cx, cz)) {
            Some(chunk) => chunk.1.push(e.clone()),
            None => chunks.push(((cx, cz), vec![e.clone()])),
        }
    }
    let (mut done, mut skipped) = (0, 0);
    for (file, chunks) in files {
        if !file.exists() {
            skipped += chunks.iter().map(|c| c.1.len()).sum::<usize>();
            continue;
        }
        fs::create_dir_all(backup)?;
        let copy = backup.join(file_name(&file));
        if !copy.exists() {
            fs::copy(&file, &copy)?;
        }
        let mut data = fs::read(&file)?;
        for ((cx, cz), list) in chunks {
            let slot = (((cz & 31) * 32 + (cx & 31)) * 4) as usize;
            if data.len() < 8192 {
                skipped += list.len();
                continue;
            }
            let start = u32::from_be_bytes([0, data[slot], data[slot + 1], data[slot + 2]]) as usize * 4096;
            let count = data[slot + 3] as usize;
            if start == 0 || count == 0 || start + 5 > data.len() {
                skipped += list.len();
                continue;
            }
            let size = u32::from_be_bytes(data[start..start + 4].try_into().unwrap()) as usize;
            let way = data[start + 4];
            let end = (start + 4 + size).min(data.len());
            if !(1..=3).contains(&way) || end < start + 5 {
                skipped += list.len();
                continue;
            }
            let mut tree = unpack(way, &data[start + 5..end]).and_then(|raw| parse(&raw)).ok_or_else(|| Fail::new("NBT"))?;
            let (good, bad) = edit_chunk(&mut tree, &list);
            if good == 0 {
                skipped += bad;
                continue;
            }
            let mut packer = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::default());
            packer.write_all(&write(&tree))?;
            let body = packer.finish()?;
            let need = (body.len() + 5).div_ceil(4096);
            if need > 255 {
                skipped += list.len();
                continue;
            }
            done += good;
            skipped += bad;
            let mut block = vec![0u8; need * 4096];
            block[..4].copy_from_slice(&((body.len() + 1) as u32).to_be_bytes());
            block[4] = 2;
            block[5..5 + body.len()].copy_from_slice(&body);
            let mut at = start;
            if need > count {
                at = data.len().div_ceil(4096) * 4096;
                data.resize(at + need * 4096, 0);
            } else {
                let end = (start + count * 4096).min(data.len());
                data[start..end].fill(0);
                if data.len() < start + block.len() {
                    data.resize(start + block.len(), 0);
                }
            }
            data[at..at + block.len()].copy_from_slice(&block);
            data[slot..slot + 3].copy_from_slice(&((at / 4096) as u32).to_be_bytes()[1..]);
            data[slot + 3] = need as u8;
            data[4096 + slot..4100 + slot].copy_from_slice(&((now() / 1000) as u32).to_be_bytes());
        }
        let temp = with_tail(&file, ".osy-tmp");
        fs::write(&temp, &data)?;
        fs::rename(&temp, &file)?;
    }
    Ok((done, skipped))
}

pub fn rename_level(file: &Path, title: &str) -> Res<()> {
    const STRANGE: &str = "Файл мира устроен непривычно, поэтому название не изменено.";
    let shut = fs::read(file)?;
    let gz = shut.starts_with(&[0x1f, 0x8b]);
    let raw = if gz { unpack(1, &shut).ok_or_else(|| Fail::new(STRANGE))? } else { shut };
    let mut tree = parse(&raw).ok_or_else(|| Fail::new(STRANGE))?;
    if tree.root.get("Data").is_none() || write(&tree) != raw {
        return fail(STRANGE);
    }
    tree.root.get_mut("Data").unwrap().put("LevelName", word(title));
    let mut next = write(&tree);
    if gz {
        let mut packer = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        packer.write_all(&next)?;
        next = packer.finish()?;
    }
    let temp = with_tail(file, ".osy-tmp");
    fs::write(&temp, next)?;
    fs::rename(&temp, file)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(version: i32, palette: &[&str]) -> Tree {
        let states = Node::Map(vec![(b"palette".to_vec(), Node::List(10, palette.iter().map(|n| Node::Map(vec![(b"Name".to_vec(), word(n))])).collect()))]);
        let section = Node::Map(vec![(b"Y".to_vec(), Node::Byte(4)), (b"block_states".to_vec(), states)]);
        Tree { name: Vec::new(), root: Node::Map(vec![(b"DataVersion".to_vec(), Node::Raw(3, version.to_be_bytes().to_vec())), (b"sections".to_vec(), Node::List(10, vec![section])), (b"Heightmaps".to_vec(), Node::Map(vec![]))]) }
    }

    #[test]
    fn keeps_every_byte() {
        let tree = sample(3955, &["minecraft:stone"]);
        let bytes = write(&tree);
        assert_eq!(write(&parse(&bytes).unwrap()), bytes);
    }

    #[test]
    fn edits_a_region() {
        let root = std::env::temp_dir().join(format!("osy-edit-{}", random_hex(4)));
        fs::create_dir_all(&root).unwrap();
        let mut packer = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::default());
        packer.write_all(&write(&sample(3955, &["minecraft:stone"]))).unwrap();
        let body = packer.finish().unwrap();
        let mut data = vec![0u8; 12288];
        data[2] = 2;
        data[3] = 1;
        data[8192..8196].copy_from_slice(&((body.len() + 1) as u32).to_be_bytes());
        data[8196] = 2;
        data[8197..8197 + body.len()].copy_from_slice(&body);
        let file = root.join("r.0.0.mca");
        fs::write(&file, data).unwrap();
        let edit = |x, name: &str, props: Props| Edit { x, y: 65, z: 2, name: name.into(), props, number: None };
        let done = apply_edits(&root, &[edit(1, "minecraft:oak_log", vec![("axis".into(), "y".into())]), edit(2, "minecraft:air", vec![])], &root.join("copy")).unwrap();
        assert_eq!(done, (2, 0));
        let chunk = crate::nbt::read_chunk(&root, 0, 0).unwrap();
        let states = chunk.get("sections").at(0).get("block_states");
        assert_eq!(states.get("palette").list().len(), 3);
        let data = states.get("data").raw().unwrap();
        let at = |x: usize| crate::nbt::packed(data, (1 << 8 | 2 << 4 | x) / 16 * 64 + (1 << 8 | 2 << 4 | x) % 16 * 4, 4);
        assert_eq!(states.get("palette").at(at(1)).get("Properties").get("axis").text(), "y");
        assert_eq!(states.get("palette").at(at(2)).get("Name").text(), "minecraft:air");
        assert_eq!(states.get("palette").at(at(3)).get("Name").text(), "minecraft:stone");
        assert!(chunk.get("Heightmaps").is_none());
        assert!(root.join("copy").join("r.0.0.mca").exists());
        fs::remove_dir_all(root).unwrap();
    }
}
