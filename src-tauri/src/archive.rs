use crate::base::*;
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufReader, Read};
use std::path::{Path, PathBuf};
use zip::ZipArchive;

const MOST: usize = 120_000;

pub struct Zip {
    inner: ZipArchive<BufReader<File>>,
    map: HashMap<String, usize>,
    pub names: Vec<String>,
}

impl Zip {
    pub fn open(file: &Path) -> Res<Zip> {
        let mut inner = ZipArchive::new(BufReader::new(File::open(file)?)).map_err(|e| Fail::new(e.to_string()))?;
        if inner.len() > MOST {
            return fail("too many entries");
        }
        let (mut map, mut names) = (HashMap::new(), Vec::new());
        for i in 0..inner.len() {
            let Ok(entry) = inner.by_index_raw(i) else { continue };
            let name = String::from_utf8_lossy(entry.name_raw()).replace('\\', "/");
            let name = name.strip_prefix("./").or_else(|| name.strip_prefix('/')).unwrap_or(&name).to_string();
            if map.insert(name.clone(), i).is_none() {
                names.push(name);
            }
        }
        Ok(Zip { inner, map, names })
    }
    pub fn has(&self, name: &str) -> bool {
        self.map.contains_key(name)
    }
    pub fn read(&mut self, name: &str, limit: u64) -> Option<Vec<u8>> {
        let at = *self.map.get(name)?;
        let entry = self.inner.by_index(at).ok()?;
        if entry.size() > limit {
            return None;
        }
        let mut out = Vec::with_capacity(entry.size() as usize);
        entry.take(limit + 1).read_to_end(&mut out).ok()?;
        (out.len() as u64 <= limit).then_some(out)
    }
    pub fn text(&mut self, name: &str) -> String {
        self.read(name, 1 << 20).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default()
    }
}

pub fn bad_part(part: &str) -> bool {
    let low = part.to_lowercase();
    let stem = low.split('.').next().unwrap_or("");
    let device = matches!(stem, "con" | "prn" | "aux" | "nul") || (stem.len() == 4 && (stem.starts_with("com") || stem.starts_with("lpt")) && matches!(stem.as_bytes()[3], b'1'..=b'9'));
    device || part.chars().any(|c| matches!(c, ':' | '<' | '>' | '|' | '"' | '?' | '*' | '\0'))
}

pub fn inspect(file: &Path, needed: &str) -> Res<(usize, u64)> {
    let mut zip = ZipArchive::new(BufReader::new(File::open(file)?)).map_err(|e| Fail::new(e.to_string()))?;
    let (mut entries, mut size, mut found) = (0, 0u64, false);
    for i in 0..zip.len() {
        let entry = zip.by_index_raw(i).map_err(|e| Fail::new(e.to_string()))?;
        let name = entry.name().replace('\\', "/");
        let link = entry.unix_mode().map(|m| m & 0xf000 == 0xa000).unwrap_or(false);
        let drive = name.as_bytes().get(1) == Some(&b':') && name.as_bytes()[0].is_ascii_alphabetic();
        if name.is_empty() || name.starts_with('/') || drive || name.split('/').any(|p| p == ".." || bad_part(p)) || link {
            return fail("Архив содержит небезопасный путь");
        }
        entries += 1;
        size += entry.size();
        if entries > 100_000 || size > 20 * 1024 * 1024 * 1024 {
            return fail("Архив слишком большой или содержит слишком много файлов");
        }
        found |= name == needed;
    }
    if found {
        Ok((entries, size))
    } else {
        fail("В архиве нет описания профиля")
    }
}

pub fn unpack(file: &Path, dest: &Path) -> Res<()> {
    unpack_with(file, dest, |_| true)
}

pub fn unpack_with(file: &Path, dest: &Path, fits: impl Fn(&str) -> bool) -> Res<()> {
    let mut zip = ZipArchive::new(BufReader::new(File::open(file)?)).map_err(|e| Fail::new(e.to_string()))?;
    std::fs::create_dir_all(dest)?;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(|e| Fail::new(e.to_string()))?;
        let name = entry.name().replace('\\', "/");
        if !fits(&name) {
            continue;
        }
        let parts: Vec<&str> = name.split('/').filter(|p| !p.is_empty() && *p != ".").collect();
        if parts.is_empty() {
            continue;
        }
        if parts.iter().any(|p| *p == ".." || bad_part(p)) {
            return fail("Архив содержит небезопасный путь");
        }
        let path: PathBuf = parts.iter().fold(dest.to_path_buf(), |at, p| at.join(p));
        if name.ends_with('/') {
            std::fs::create_dir_all(&path)?;
            continue;
        }
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder)?;
        }
        let mut out = File::create(&path)?;
        std::io::copy(&mut entry, &mut out)?;
    }
    Ok(())
}
