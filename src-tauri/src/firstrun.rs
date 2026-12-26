use crate::archive::Zip;
use crate::base::*;
use crate::net::hash_now;
use serde_json::Value;
use std::path::{Path, PathBuf};

fn at(day: &str) -> i64 {
    parse_time(day).unwrap_or(0)
}

pub fn lang_for(release: &str, locale: &str) -> String {
    let code = match locale {
        "uk" => "uk_ua",
        "en" => "en_us",
        _ => "ru_ru",
    };
    let Some(born) = parse_time(release).filter(|t| *t >= at("2012-01-01")) else { return String::new() };
    if born >= at("2016-08-01") {
        return code.into();
    }
    let (lang, land) = code.split_once('_').unwrap();
    format!("{lang}_{}", land.to_uppercase())
}

pub fn put(text: &str, set: &[(&str, String)]) -> String {
    let mut lines: Vec<String> = text.split('\n').map(|l| l.strip_suffix('\r').unwrap_or(l).to_string()).collect();
    if lines.last().map(String::is_empty).unwrap_or(false) {
        lines.pop();
    }
    for (key, value) in set {
        let row = format!("{key}:{value}");
        match lines.iter_mut().find(|l| l.starts_with(&format!("{key}:"))) {
            Some(line) => *line = row,
            None => lines.push(row),
        }
    }
    lines.join("\n") + "\n"
}

fn number_of(jar: &Path) -> i64 {
    Zip::open(jar).ok().and_then(|mut zip| zip.read("version.json", 1 << 20)).and_then(|b| serde_json::from_slice::<Value>(&b).ok()).map(|v| v.i("world_version")).unwrap_or(0).max(0)
}

fn pack_defaults(home: &Path) -> String {
    let inner = |folder: &Path| -> Vec<PathBuf> { folders(folder).into_iter().map(|n| folder.join(n)).collect() };
    let known = |p: &PathBuf| {
        let name = file_name(p).to_lowercase();
        name.contains("yosbr") || name.contains("default")
    };
    let places: Vec<PathBuf> = inner(home).into_iter().filter(known).chain(inner(&home.join("config")).into_iter().filter(known)).collect();
    for place in places {
        for folder in std::iter::once(place.clone()).chain(inner(&place)) {
            if let Some(text) = read_text(&folder.join("options.txt")) {
                return text;
            }
        }
    }
    String::new()
}

fn untouched(home: &Path, file: &Path) -> bool {
    let was = read_json(&home.join(".osy-pack.json")).map(|v| v["files"].s("options.txt")).unwrap_or_default();
    !was.is_empty() && hash_now(file, "sha1").map(|s| s == was).unwrap_or(false)
}

pub fn first_options(home: &Path, jar: &Path, release: &str) -> Res<bool> {
    let file = home.join("options.txt");
    let have = read_text(&file);
    if have.is_some() && !untouched(home, &file) {
        return Ok(false);
    }
    let lang = lang_for(release, &locale());
    let base = have.unwrap_or_else(|| pack_defaults(home));
    let number = if base.is_empty() { number_of(jar) } else { 0 };
    let modern = number > 0 || !base.is_empty() || parse_time(release).unwrap_or(0) >= at("2022-12-01");
    let mut set = Vec::new();
    if number > 0 {
        set.push(("version", number.to_string()));
    }
    if modern {
        set.push(("onboardAccessibility", "false".into()));
    }
    if !lang.is_empty() {
        set.push(("lang", lang));
    }
    let text = put(&base, &set);
    if text.trim().is_empty() {
        return Ok(false);
    }
    put_file(&file, text.as_bytes())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn languages_by_age() {
        assert_eq!(lang_for("2024-08-08T12:00:00+00:00", "ru"), "ru_ru");
        assert_eq!(lang_for("2014-05-14T17:29:23+00:00", "uk"), "uk_UA");
        assert_eq!(lang_for("2011-01-01T00:00:00+00:00", "ru"), "");
    }

    #[test]
    fn keeps_other_lines() {
        assert_eq!(put("a:1\r\nlang:en_us\r\n", &[("lang", "ru_ru".into()), ("b", "2".into())]), "a:1\nlang:ru_ru\nb:2\n");
        assert_eq!(put("", &[("lang", "ru_ru".into())]), "lang:ru_ru\n");
    }
}
