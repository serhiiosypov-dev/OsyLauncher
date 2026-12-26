use crate::base::*;
use crate::files::*;
use crate::java::java_known;
use crate::loaders::{loader_key, loader_now, loader_of, maven_path};
use crate::rx;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

pub struct Junk {
    pub file: PathBuf,
    size: Size,
}

pub struct Unused {
    pub items: Vec<Junk>,
    extra: Vec<String>,
    versions: Vec<String>,
    java: Vec<i64>,
}

impl Unused {
    fn total(&self) -> Size {
        let mut out = Size::default();
        self.items.iter().for_each(|x| out += x.size);
        out
    }
}

fn files_in(folder: &Path) -> Vec<String> {
    fs::read_dir(folder).map(|all| all.flatten().filter(|e| e.file_type().map(|t| t.is_file()).unwrap_or(false)).map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default()
}

fn libraries_of(name: &str) -> Option<HashSet<String>> {
    let folder = VDIR.join(name);
    let mut out = HashSet::new();
    let mut add = |file: String| {
        let file = file.replace('\\', "/").to_lowercase();
        if !file.is_empty() && !file.split('/').any(|p| p == "..") {
            out.insert(file);
        }
    };
    for file in files_in(&folder).into_iter().filter(|f| f.to_lowercase().ends_with(".json")) {
        let json = read_json(&folder.join(file))?;
        for lib in json.list("libraries") {
            add(lib["downloads"]["artifact"].s("path"));
            for (_, item) in lib["downloads"]["classifiers"].as_object().into_iter().flatten() {
                add(item.s("path"));
            }
            if lib.s("name").split(':').count() >= 3 {
                add(maven_path(&lib.s("name")));
            }
        }
        add(json.s("osyFile"));
        json.strings("osyFiles").into_iter().for_each(&mut add);
    }
    Some(out)
}

fn game_of(name: &str) -> String {
    rx!(r"^(\d+\.\d+(?:\.\d+)?)(?:$|-)").captures(name).or_else(|| rx!(r"^(?:fabric|quilt)-loader-[^-]+-(\d+\.\d+(?:\.\d+)?)$").captures(name)).map(|m| m[1].to_string()).unwrap_or_default()
}

pub fn find_unused() -> Unused {
    let (libs, assets) = (LIBS.clone(), ROOT.join("assets"));
    let (mut mcs, mut keep, mut items) = (HashSet::new(), HashSet::new(), Vec::new());
    let list = profiles();
    for p in &list {
        mcs.insert(p.mc.to_lowercase());
        keep.insert(p.mc.to_lowercase());
        if !p.vanilla() {
            let mut ids = vec![loader_of(p), p.loader_id.clone(), with(|c| c.loader(&loader_key(&p.mc, &p.loader, "")))];
            if !p.loader_version.is_empty() {
                ids.push(with(|c| c.loader(&loader_key(&p.mc, &p.loader, &p.loader_version))));
            }
            keep.extend(ids.into_iter().filter(|x| !x.is_empty()).map(|x| x.to_lowercase()));
        }
    }
    let single = |file: PathBuf| fs::metadata(&file).ok().filter(|m| m.is_file()).map(|m| Junk { file, size: Size { bytes: m.len(), files: 1 } });
    let (stay, extra): (Vec<String>, Vec<String>) = folders(&VDIR).into_iter().partition(|n| keep.contains(&n.to_lowercase()));
    for name in &extra {
        items.push(Junk { size: measure_now(&VDIR.join(name)), file: VDIR.join(name) });
    }
    let mine: Option<Vec<HashSet<String>>> = stay.iter().map(|n| libraries_of(n)).collect();
    if let Some(mine) = mine {
        let needed: HashSet<String> = mine.into_iter().flatten().collect();
        let gone: HashSet<String> = extra.iter().filter_map(|n| libraries_of(n)).flatten().filter(|f| !needed.contains(f)).collect();
        items.extend(gone.iter().filter_map(|f| single(local_path(&libs, f))));
    }
    let (mut used, mut sure) = (HashSet::new(), true);
    for file in files_in(&assets.join("indexes")).into_iter().filter(|f| f.to_lowercase().ends_with(".json")) {
        let full = assets.join("indexes").join(&file);
        if !keep.contains(&file[..file.len() - 5].to_lowercase()) {
            items.extend(single(full));
            continue;
        }
        match read_json(&full).and_then(|v| v["objects"].as_object().cloned()) {
            Some(all) => used.extend(all.values().map(|x| x.s("hash").to_lowercase())),
            None => sure = false,
        }
    }
    if sure {
        for part in folders(&assets.join("objects")).into_iter().filter(|p| crate::net::is_sum(p, 2)) {
            let folder = assets.join("objects").join(part);
            for hash in files_in(&folder).into_iter().filter(|h| crate::net::is_sum(h, 40) && !used.contains(&h.to_lowercase())) {
                items.extend(single(folder.join(hash)));
            }
        }
    }
    for name in folders(&ROOT.join("natives")) {
        let low = name.to_lowercase();
        if !mcs.contains(&low) && !mcs.contains(low.trim_end_matches("-java")) {
            let file = ROOT.join("natives").join(name);
            items.push(Junk { size: measure_now(&file), file });
        }
    }
    let forges: Vec<String> = list.iter().filter(|p| matches!(p.loader.as_str(), "forge" | "neoforge")).map(loader_now).collect();
    if !forges.iter().any(String::is_empty) {
        for name in files_in(&ROOT.join("installers")) {
            if name.to_lowercase().ends_with(".jar") && !forges.iter().any(|v| name.contains(v)) {
                items.extend(single(ROOT.join("installers").join(name)));
            }
        }
    }
    let majors: HashSet<i64> = list.iter().map(|p| java_known(&p.mc)).collect();
    let mut java = Vec::new();
    if !majors.contains(&0) {
        let own = settings().java_path.to_lowercase();
        for name in folders(&ROOT.join("runtimes")) {
            let Some(major) = rx!(r"^(?:mojang|temurin)-(\d+)$").captures(&name).and_then(|m| m[1].parse::<i64>().ok()) else { continue };
            let full = ROOT.join("runtimes").join(&name);
            if majors.contains(&major) || own.starts_with(&format!("{}\\", show_path(&full).to_lowercase())) {
                continue;
            }
            java.push(major);
            items.push(Junk { size: measure_now(&full), file: full });
        }
    }
    java.sort();
    java.dedup();
    let mut versions: Vec<String> = extra.iter().map(|n| game_of(n)).filter(|mc| !mc.is_empty() && !mcs.contains(&mc.to_lowercase())).collect();
    versions.sort_by(|a, b| numeric_order(a, b));
    versions.dedup();
    Unused { items, extra, versions, java }
}

const GROUPS: [(&str, &[&str]); 6] = [
    ("game", &["assets", "libraries", "versions", "installers"]),
    ("java", &["runtimes"]),
    ("backups", &["backups", "world-backups", "yard-worlds"]),
    ("deleted", &["deleted"]),
    ("temporary", &["imports", "tmp"]),
    ("logs", &["logs"]),
];

pub async fn overview() -> Res<Value> {
    blocking(|| {
        let show = |s: Size| json!({ "bytes": s.bytes, "files": s.files });
        let mut total = Size::default();
        let mut groups = json!({});
        let (mut mine, mut each) = (Size::default(), Vec::new());
        for p in profiles() {
            let size = measure_now(&p.dir());
            mine += size;
            each.push(json!({ "id": p.id, "name": p.name, "bytes": size.bytes, "files": size.files }));
        }
        groups["profiles"] = show(mine);
        total += mine;
        let mut known = vec!["instances"];
        for (name, parts) in GROUPS {
            let mut size = Size::default();
            parts.iter().for_each(|p| size += measure_now(&ROOT.join(p)));
            known.extend(parts);
            groups[name] = show(size);
            total += size;
        }
        let mut other = Size::default();
        for name in names(&ROOT).into_iter().filter(|n| !known.contains(&n.as_str())) {
            other += measure_now(&ROOT.join(name));
        }
        groups["other"] = show(other);
        total += other;
        let unused = find_unused();
        let junk = unused.total();
        Ok(json!({ "total": show(total), "freeBytes": free_bytes(&ROOT), "groups": groups, "profileSizes": each, "unused": { "bytes": junk.bytes, "files": junk.files, "versions": unused.versions, "java": unused.java } }))
    })
    .await
}

fn clean_tree(root: &Path, cutoff: i64, gone: &mut Size) {
    for entry in fs::read_dir(root).into_iter().flatten().flatten() {
        let (Ok(kind), Ok(meta)) = (entry.file_type(), entry.metadata()) else { continue };
        if kind.is_symlink() || mtime_of(&meta) > cutoff {
            continue;
        }
        let (file, name) = (entry.path(), entry.file_name().to_string_lossy().into_owned());
        if kind.is_dir() {
            if rx!(r"(?i)^\.osy-(?:installing|restore|previous)-[a-f0-9]+$").is_match(&name) {
                let size = measure_now(&file);
                if erase(&file).is_ok() {
                    *gone += size;
                }
            } else {
                clean_tree(&file, cutoff, gone);
            }
        } else if rx!(r"(?i)(?:^|\.)osy-part$|(?:^|\.)osy-old$|^\.osy-(?:download|friend|repair)-[a-f0-9]+\.(?:jar|tmp)$|^\.osy-mods\.json\.tmp$|\.rollback$").is_match(&name) && erase(&file).is_ok() {
            *gone += Size { bytes: meta.len(), files: 1 };
        }
    }
}

pub async fn clean() -> Res<Value> {
    game_idle("")?;
    blocking(|| {
        let cutoff = now() - 3 * 86_400_000;
        let mut gone = Size::default();
        for name in ["instances", "runtimes", "tmp", "assets", "libraries", "versions", "installers"] {
            clean_tree(&ROOT.join(name), cutoff, &mut gone);
        }
        for name in folders(&ROOT.join("imports")) {
            let file = ROOT.join("imports").join(name);
            if mtime(&file) <= cutoff {
                let size = measure_now(&file);
                if erase(&file).is_ok() {
                    gone += size;
                }
            }
        }
        Ok(json!({ "removedFiles": gone.files, "removedBytes": gone.bytes }))
    })
    .await
}

pub async fn drop_unused() -> Res<Value> {
    with_files("Освобождаю место…", "", async {
        blocking(|| {
            let unused = find_unused();
            let mut gone = Size::default();
            for junk in unused.items.iter().filter(|j| inside(&j.file, &ROOT)) {
                if erase(&junk.file).is_err() {
                    continue;
                }
                gone += junk.size;
                if junk.file.starts_with(&*LIBS) {
                    let mut up = junk.file.parent();
                    while let Some(folder) = up.filter(|f| *f != LIBS.as_path()) {
                        if fs::remove_dir(folder).is_err() {
                            break;
                        }
                        up = folder.parent();
                    }
                }
            }
            let extra: HashSet<String> = unused.extra.iter().map(|x| x.to_lowercase()).collect();
            edit(|c| c.loaders.retain(|_, id| !extra.contains(&text_of(id).to_lowercase())));
            save();
            Ok(json!({ "removedBytes": gone.bytes, "removedFiles": gone.files }))
        })
        .await
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn game_from_folder() {
        assert_eq!(game_of("1.12.2"), "1.12.2");
        assert_eq!(game_of("fabric-loader-0.14.0-1.16.5"), "1.16.5");
        assert_eq!(game_of("1.20.1-forge-47.2.0"), "1.20.1");
        assert_eq!(game_of("neoforge-21.1.77"), "");
    }
}
