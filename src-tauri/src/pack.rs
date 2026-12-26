use crate::archive::bad_part;
use crate::base::*;
use crate::net::is_sum;
use crate::profiles::is_mc;
use crate::rx;
use serde_json::Value;

#[derive(Clone, Debug)]
pub struct PackFile {
    pub path: String,
    pub url: String,
    pub kind: &'static str,
    pub sum: String,
    pub sha1: String,
    pub size: u64,
    pub optional: bool,
}

#[derive(Clone, Debug)]
pub struct Pack {
    pub name: String,
    pub mc: String,
    pub loader: String,
    pub loader_version: String,
    pub version: String,
    pub files: Vec<PackFile>,
}

pub fn safe_path(value: &str) -> Res<String> {
    let name = value.replace('\\', "/");
    let bad = name.is_empty()
        || name.starts_with('/')
        || name.chars().count() > 400
        || name.split('/').any(|p| p.is_empty() || p == "." || p == ".." || bad_part(p) || p.chars().any(|c| c < ' ') || p.ends_with(['.', ' ']));
    if bad {
        return fail("Архив содержит небезопасный путь");
    }
    Ok(name)
}

fn safe_link(url: &str) -> bool {
    url::Url::parse(url).map(|u| u.scheme() == "https" && matches!(u.host_str(), Some("cdn.modrinth.com" | "github.com" | "raw.githubusercontent.com" | "gitlab.com"))).unwrap_or(false)
}

pub fn read_index(index: &Value) -> Res<Pack> {
    const WRONG: &str = "В архиве некорректные сведения о сборке";
    if index["formatVersion"] != 1 || index["game"] != "minecraft" || !index["files"].is_array() {
        return fail("Это не сборка Modrinth");
    }
    let needs = &index["dependencies"];
    let mc = needs.s("minecraft");
    if !is_mc(&mc) {
        return fail(WRONG);
    }
    let found = [("fabric-loader", "fabric"), ("quilt-loader", "quilt"), ("forge", "forge"), ("neoforge", "neoforge")].into_iter().find(|(key, _)| !needs.s(key).is_empty());
    let (loader, version) = found.map(|(key, name)| (name.to_string(), needs.s(key))).unwrap_or(("vanilla".into(), String::new()));
    if !version.is_empty() && !rx!(r"^[A-Za-z0-9.+_-]{1,60}$").is_match(&version) {
        return fail(WRONG);
    }
    let list = index.list("files");
    if list.len() > 5000 {
        return fail("Архив слишком большой или содержит слишком много файлов");
    }
    let mut files = Vec::new();
    for f in list.iter().filter(|f| f["env"]["client"] != "unsupported") {
        let link = f.strings("downloads").into_iter().find(|u| safe_link(u));
        let (long, short) = (f["hashes"].s("sha512").to_lowercase(), f["hashes"].s("sha1").to_lowercase());
        let check = if is_sum(&long, 128) {
            Some(("sha512", long))
        } else if is_sum(&short, 40) {
            Some(("sha1", short.clone()))
        } else {
            None
        };
        let (Some(url), Some((kind, sum))) = (link, check) else { return fail("Сборка просит скачать файл из непроверенного места") };
        files.push(PackFile { path: safe_path(&f.s("path"))?, url, kind, sum, sha1: short, size: f.i("fileSize").max(0) as u64, optional: f["env"]["client"] == "optional" });
    }
    let name: String = index.s("name").chars().filter(|c| !c.is_control()).collect();
    let name = cut(name.trim(), 48);
    Ok(Pack { name: if name.is_empty() { "Сборка Modrinth".into() } else { name }, mc, loader, loader_version: version, version: cut(&index.s("versionId"), 60), files })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn paths_stay_inside() {
        assert_eq!(safe_path("config\\a.json").unwrap(), "config/a.json");
        for bad in ["../a", "/a", "a//b", "con/a", "a/nul.txt", "a:b", "a. /b", ""] {
            assert!(safe_path(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn reads_an_index() {
        let sum = "a".repeat(40);
        let mut index = json!({ "formatVersion": 1, "game": "minecraft", "name": "Проба", "dependencies": { "minecraft": "1.21.1", "fabric-loader": "0.17.3" }, "files": [
            { "path": "mods/a.jar", "hashes": { "sha1": sum }, "downloads": ["https://cdn.modrinth.com/a.jar"], "fileSize": 5, "env": { "client": "optional" } },
            { "path": "mods/server.jar", "hashes": { "sha1": sum }, "downloads": ["https://cdn.modrinth.com/b.jar"], "env": { "client": "unsupported" } }
        ] });
        let pack = read_index(&index).unwrap();
        assert_eq!((pack.loader.as_str(), pack.loader_version.as_str(), pack.files.len()), ("fabric", "0.17.3", 1));
        assert!(pack.files[0].optional);
        index["files"][0]["downloads"] = json!(["https://evil.example/a.jar"]);
        assert!(read_index(&index).is_err());
    }
}
