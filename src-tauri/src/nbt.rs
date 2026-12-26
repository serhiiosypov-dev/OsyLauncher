use crate::base::*;
use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

#[derive(Clone, Debug)]
pub enum Nbt {
    None,
    Whole(i64),
    Real(f64),
    Raw(Vec<u8>),
    Text(String),
    List(Vec<Nbt>),
    Map(HashMap<String, Nbt>),
}

static NOTHING: Nbt = Nbt::None;

impl Nbt {
    pub fn get(&self, key: &str) -> &Nbt {
        match self {
            Nbt::Map(map) => map.get(key).unwrap_or(&NOTHING),
            _ => &NOTHING,
        }
    }
    pub fn at(&self, i: usize) -> &Nbt {
        match self {
            Nbt::List(list) => list.get(i).unwrap_or(&NOTHING),
            _ => &NOTHING,
        }
    }
    pub fn text(&self) -> String {
        match self {
            Nbt::Text(s) => s.clone(),
            Nbt::Whole(n) => n.to_string(),
            Nbt::Real(n) => n.to_string(),
            _ => String::new(),
        }
    }
    pub fn num(&self) -> Option<f64> {
        match self {
            Nbt::Whole(n) => Some(*n as f64),
            Nbt::Real(n) => Some(*n),
            _ => None,
        }
    }
    pub fn int(&self) -> Option<i64> {
        self.num().map(|n| n as i64)
    }
    pub fn raw(&self) -> Option<&[u8]> {
        match self {
            Nbt::Raw(b) => Some(b),
            _ => None,
        }
    }
    pub fn list(&self) -> &[Nbt] {
        match self {
            Nbt::List(list) => list,
            _ => &[],
        }
    }
    pub fn is_none(&self) -> bool {
        matches!(self, Nbt::None)
    }
    pub fn or<'a>(&'a self, other: &'a Nbt) -> &'a Nbt {
        if self.is_none() {
            other
        } else {
            self
        }
    }
}

struct Reader<'a> {
    data: &'a [u8],
    at: usize,
}

impl Reader<'_> {
    fn take(&mut self, size: usize) -> Option<&[u8]> {
        let end = self.at.checked_add(size)?;
        let out = self.data.get(self.at..end)?;
        self.at = end;
        Some(out)
    }
    fn whole(&mut self, size: usize) -> Option<i64> {
        let bytes = self.take(size)?;
        let mut out = (bytes[0] as i8) as i64;
        for b in &bytes[1..] {
            out = (out << 8) | *b as i64;
        }
        Some(out)
    }
    fn name(&mut self) -> Option<String> {
        let size = self.whole(2)? as u16 as usize;
        Some(String::from_utf8_lossy(self.take(size)?).into_owned())
    }
    fn value(&mut self, kind: u8, depth: u32) -> Option<Nbt> {
        if depth > 64 {
            return None;
        }
        Some(match kind {
            1 => Nbt::Whole(self.whole(1)?),
            2 => Nbt::Whole(self.whole(2)?),
            3 => Nbt::Whole(self.whole(4)?),
            4 => Nbt::Whole(self.whole(8)?),
            5 => Nbt::Real(f32::from_bits(self.whole(4)? as u32) as f64),
            6 => Nbt::Real(f64::from_bits(self.whole(8)? as u64)),
            7 | 11 | 12 => {
                let count = usize::try_from(self.whole(4)?).ok()?;
                let each = match kind {
                    7 => 1,
                    11 => 4,
                    _ => 8,
                };
                Nbt::Raw(self.take(count.checked_mul(each)?)?.to_vec())
            }
            8 => Nbt::Text(self.name()?),
            9 => {
                let inner = self.take(1)?[0];
                let count = self.whole(4)?;
                let mut out = Vec::new();
                if inner != 0 {
                    for _ in 0..count.max(0) {
                        out.push(self.value(inner, depth + 1)?);
                    }
                }
                Nbt::List(out)
            }
            10 => {
                let mut out = HashMap::new();
                loop {
                    let inner = self.take(1)?[0];
                    if inner == 0 {
                        break;
                    }
                    let name = self.name()?;
                    let value = self.value(inner, depth + 1)?;
                    out.insert(name, value);
                }
                Nbt::Map(out)
            }
            _ => return None,
        })
    }
}

pub fn read_nbt(data: &[u8]) -> Option<Nbt> {
    let mut r = Reader { data, at: 0 };
    if r.take(1)?[0] != 10 {
        return None;
    }
    r.name()?;
    r.value(10, 0)
}

const LIMIT: u64 = 64_000_000;

fn drain(input: impl Read) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    input.take(LIMIT + 1).read_to_end(&mut out).ok()?;
    (out.len() as u64 <= LIMIT).then_some(out)
}

pub fn unpack(way: u8, data: &[u8]) -> Option<Vec<u8>> {
    match way {
        1 => drain(flate2::read::MultiGzDecoder::new(data)),
        2 => drain(flate2::read::ZlibDecoder::new(data)),
        3 => Some(data.to_vec()),
        _ => None,
    }
}

pub fn read_nbt_file(file: &Path) -> Res<Nbt> {
    let raw = std::fs::read(file)?;
    let data = if raw.starts_with(&[0x1f, 0x8b]) { unpack(1, &raw).ok_or_else(|| Fail::new("NBT"))? } else { raw };
    read_nbt(&data).ok_or_else(|| Fail::new("NBT"))
}

pub fn read_chunk(folder: &Path, cx: i32, cz: i32) -> Option<Nbt> {
    let mut file = File::open(folder.join(format!("r.{}.{}.mca", cx >> 5, cz >> 5))).ok()?;
    let mut head = [0u8; 4];
    file.seek(SeekFrom::Start((((cz & 31) * 32 + (cx & 31)) * 4) as u64)).ok()?;
    file.read_exact(&mut head).ok()?;
    let start = u32::from_be_bytes([0, head[0], head[1], head[2]]) as u64 * 4096;
    let span = head[3] as usize * 4096;
    if start == 0 || span == 0 {
        return None;
    }
    file.seek(SeekFrom::Start(start)).ok()?;
    let mut body = Vec::with_capacity(span);
    file.take(span as u64).read_to_end(&mut body).ok()?;
    if body.len() < 5 {
        return None;
    }
    let size = u32::from_be_bytes(body[..4].try_into().ok()?) as usize;
    let way = body[4];
    let data = if way & 128 != 0 { std::fs::read(folder.join(format!("c.{cx}.{cz}.mcc"))).ok()? } else { body.get(5..(4 + size).min(body.len()))?.to_vec() };
    read_nbt(&unpack(way & 127, &data)?)
}

pub fn packed(data: &[u8], bit: usize, bits: usize) -> usize {
    let word = |n: usize| -> u32 {
        let at = (n >> 1) * 8 + if n & 1 == 1 { 0 } else { 4 };
        data.get(at..at + 4).map(|b| u32::from_be_bytes(b.try_into().unwrap())).unwrap_or(0)
    };
    let (first, shift) = (bit / 32, bit % 32);
    let whole = word(first) as u64 | (word(first + 1) as u64) << 32;
    ((whole >> shift) & ((1u64 << bits) - 1)) as usize
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_values() {
        let mut data = vec![10, 0, 0];
        data.extend([3, 0, 1, b'a', 0xff, 0xff, 0xff, 0xfe]);
        data.extend([8, 0, 1, b'b', 0, 2, b'h', b'i']);
        data.extend([9, 0, 1, b'c', 1, 0, 0, 0, 2, 5, 6, 0]);
        let v = read_nbt(&data).unwrap();
        assert_eq!(v.get("a").int(), Some(-2));
        assert_eq!(v.get("b").text(), "hi");
        assert_eq!(v.get("c").at(1).int(), Some(6));
        assert!(read_nbt(&data[..9]).is_none());
    }

    #[test]
    fn unpacks_bits() {
        let long: u64 = 0b0011_0010_0001;
        let data = long.to_be_bytes();
        assert_eq!((packed(&data, 0, 4), packed(&data, 4, 4), packed(&data, 8, 4)), (1, 2, 3));
        let wide = [(5u64 << 62).to_be_bytes(), (5u64 >> 2).to_be_bytes()].concat();
        assert_eq!(packed(&wide, 62, 5), 5);
    }
}
