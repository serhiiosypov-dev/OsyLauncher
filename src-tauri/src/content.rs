use crate::base::*;
use crate::loaders::loaders_for;
use crate::modinfo::{read_jar, Info};
use crate::mods::{self, bare, identify, inspect, inspect_all, is_off, mod_files, projects_of, sum_of, Found, Who};
use crate::net::*;
use crate::rx;
use crate::system;
use crate::window::ask_open_many;
use crate::words::{has_cyrillic, to_english};
use futures_util::future::BoxFuture;
use futures_util::FutureExt;
use parking_lot::Mutex;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

pub type Manifest = Map<String, Value>;
const API: &str = "https://api.modrinth.com/v2";

pub fn stable(v: &Value) -> bool {
    let kind = v.s("version_type");
    kind.is_empty() || kind == "release"
}

pub fn newest(list: &[Value]) -> Option<&Value> {
    list.iter().find(|v| stable(v)).or(list.first())
}

fn published(v: &Value) -> i64 {
    parse_time(&v.s("date_published")).unwrap_or(0)
}

pub fn main_file(v: &Value) -> Value {
    let files = v.list("files");
    files.iter().find(|f| f.b("primary")).or(files.first()).cloned().unwrap_or_default()
}

pub fn target(pid: &str, kind: &str) -> Res<(Profile, PathBuf, &'static str)> {
    let p = need(pid)?;
    let (folder, ext) = match kind {
        "mod" => ("mods", "jar"),
        "resourcepack" => ("resourcepacks", "zip"),
        "shader" => ("shaderpacks", "zip"),
        _ => return fail("Неизвестный тип содержимого"),
    };
    if kind == "mod" && p.vanilla() {
        return fail("Для модов выберите сборку с загрузчиком");
    }
    let root = p.dir().join(folder);
    Ok((p, root, ext))
}

fn fits_ext(name: &str, ext: &str) -> bool {
    name.to_lowercase().ends_with(&format!(".{ext}"))
}

pub async fn search(arg: &Value) -> Res<Value> {
    let (mc, loader, cat, query) = (arg.s("mc"), arg.s("loader"), arg.s("cat"), arg.s("q"));
    let kind = if arg.has("type") { arg.s("type") } else { "mod".into() };
    if !matches!(kind.as_str(), "mod" | "resourcepack" | "shader" | "modpack") {
        return fail("Неизвестный тип содержимого");
    }
    let mut facets = vec![json!([format!("project_type:{kind}")])];
    if !mc.is_empty() {
        facets.push(json!([format!("versions:{mc}")]));
    }
    if kind == "mod" && !loader.is_empty() && loader != "vanilla" {
        facets.push(json!(loaders_for(&loader, &mc).iter().map(|l| format!("categories:{l}")).collect::<Vec<_>>()));
    }
    if !cat.is_empty() {
        facets.push(json!([format!("categories:{cat}")]));
    }
    let sort = arg.s("sort");
    let index = if ["relevance", "downloads", "follows", "updated", "newest"].contains(&sort.as_str()) { sort } else { "relevance".into() };
    let asked = to_english(&query);
    let text = if asked.is_empty() { &query } else { &asked };
    let r = get_json(&format!("{API}/search?limit=20&offset={}&index={index}&query={}&facets={}", arg.i("offset").max(0), enc(text), enc(&Value::Array(facets).to_string()))).await?;
    let hits: Vec<Value> = r.list("hits").iter().map(|h| json!({ "id": h["project_id"], "slug": h["slug"], "title": h["title"], "desc": h["description"], "icon": h["icon_url"], "downloads": h["downloads"] })).collect();
    Ok(json!({ "asked": asked, "foreign": has_cyrillic(&query), "total": r["total_hits"], "hits": hits }))
}

async fn versions(url: &str) -> Res<Vec<Value>> {
    Ok(get_json(url).await?.as_array().cloned().unwrap_or_default())
}

async fn pack_versions_for(p: &Profile, project: &str) -> Res<Vec<Value>> {
    versions(&format!("{API}/project/{}/version?game_versions={}", enc(project), enc(&json!([p.mc]).to_string()))).await
}

pub async fn compatible(mc: &str, loader: &str, project: &str) -> Res<Vec<Value>> {
    versions(&format!("{API}/project/{}/version?game_versions={}&loaders={}", enc(project), enc(&json!([mc]).to_string()), enc(&json!(loaders_for(loader, mc)).to_string()))).await
}

fn rename_pack(p: &Profile, kind: &str, was: &str, new: &str) {
    if was == new || LIVE.playing(&p.id) {
        return;
    }
    let change = |name: &str, work: &dyn Fn(&str) -> String| {
        let file = p.dir().join(name);
        if let Some(text) = read_text(&file) {
            let next = work(&text);
            if next != text {
                let _ = fs::write(file, next);
            }
        }
    };
    if kind == "resourcepack" {
        change("options.txt", &|text| {
            rx!(r"(?m)^((?:incompatibleR|r)esourcePacks:)(\[.*\])[ \t\r]*$")
                .replace_all(text, |m: &regex::Captures| match serde_json::from_str::<Vec<String>>(&m[2]) {
                    Ok(list) => format!("{}{}", &m[1], json!(list.into_iter().map(|x| if x == was { new.to_string() } else if x == format!("file/{was}") { format!("file/{new}") } else { x }).collect::<Vec<_>>())),
                    Err(_) => m[0].to_string(),
                })
                .into_owned()
        });
        return;
    }
    for name in ["config\\iris.properties", "config\\oculus.properties", "optionsshaders.txt"] {
        change(name, &|text| text.split('\n').map(|line| if line.trim_end_matches('\r') == format!("shaderPack={was}") { line.replacen(was, new, 1) } else { line.to_string() }).collect::<Vec<_>>().join("\n"));
    }
    let folder = p.dir().join("shaderpacks");
    let (from, to) = (folder.join(format!("{was}.txt")), folder.join(format!("{new}.txt")));
    if from.exists() && !to.exists() {
        let _ = fs::copy(from, to);
    }
}

pub async fn install(arg: &Value) -> Res<Value> {
    let (kind, old, wanted) = (arg.s("type"), arg.s("replace"), arg.s("versionId"));
    if kind == "mod" {
        return fail("Неизвестный тип содержимого");
    }
    let (p, root, ext) = target(&arg.s("pid"), &kind)?;
    if !old.is_empty() && (old != base_name(&old) || !fits_ext(&old, ext)) {
        return fail("Файл не найден");
    }
    let list = pack_versions_for(&p, &arg.s("project")).await?;
    let version = if wanted.is_empty() { newest(&list) } else { list.iter().find(|v| v["id"] == wanted.as_str()) };
    let file = version.map(main_file).filter(|f| f.has("url")).ok_or_else(|| Fail::new("Нет версии для этой сборки"))?;
    let name = base_name(&file.s("filename"));
    if !fits_ext(&name, ext) {
        return fail("Modrinth вернул файл неподходящего формата");
    }
    fs::create_dir_all(&root)?;
    let temp = root.join(format!(".osy-download-{}.tmp", random_hex(6)));
    let work = async {
        let got = fetch_checked(&file.s("url"), &file["hashes"].s("sha1"), Some(&name), &name, None).await?;
        fs::copy(got, &temp)?;
        let stale = if !old.is_empty() && old != name { vec![old.clone()] } else { vec![] };
        let aside = replace_files(&root, &temp, &name, &stale, "Файл занят другой программой. Закройте Minecraft и повторите.").await?;
        drop_files(&aside);
        if !old.is_empty() {
            rename_pack(&p, &kind, &old, &name);
        }
        Ok(())
    };
    let done = work.await;
    remove(&temp);
    done.map(|_| json!(name))
}

pub fn enable(arg: &Value) -> Res<Value> {
    let (p, root, ext) = target(&arg.s("pid"), "resourcepack")?;
    let (name, check) = (arg.s("file"), arg.b("check"));
    if name != base_name(&name) || !fits_ext(&name, ext) || !root.join(&name).exists() {
        return fail("Файл не найден");
    }
    let options = p.dir().join("options.txt");
    let parts: Vec<i64> = p.mc.split('.').map(|n| n.parse().unwrap_or(-1)).collect();
    let entry = if parts.first() == Some(&1) && parts.get(1).copied().unwrap_or(0) < 13 { name.clone() } else { format!("file/{name}") };
    let text = read_text(&options).unwrap_or_default();
    let row = rx!(r"(?m)^resourcePacks:(\[.*\])[ \t\r]*$").captures(&text);
    let list = row.as_ref().and_then(|m| serde_json::from_str::<Vec<String>>(&m[1]).ok());
    let (Some(row), Some(mut list)) = (row, list) else { return Ok(json!("no")) };
    if parts.first().copied().unwrap_or(-1) < 0 {
        return Ok(json!("no"));
    }
    if list.contains(&entry) {
        return Ok(json!("on"));
    }
    if LIVE.playing(&p.id) {
        return if check { Ok(json!("no")) } else { fail("Сначала закройте Minecraft") };
    }
    if check {
        return Ok(json!("can"));
    }
    list.push(entry);
    let next = text.replacen(row[0].trim_end(), &format!("resourcePacks:{}", json!(list)), 1);
    put_file(&options, next.as_bytes())?;
    Ok(json!("on"))
}

const SILENT_SITE: &str = "Modrinth не ответил. Проверьте интернет и повторите поиск.";

pub async fn updates(arg: &Value) -> Res<Value> {
    let kind = arg.s("type");
    let (p, _, _) = target(&arg.s("pid"), &kind)?;
    let who = identify(&p, false, &kind).await?;
    let (out, failed) = (Mutex::new(Vec::new()), Mutex::new(None::<Fail>));
    each(who.files.iter().collect::<Vec<_>>(), 4, |_, (file, m): (&String, &Who)| {
        let (out, failed, p) = (&out, &failed, &p);
        async move {
            match pack_versions_for(p, &m.project).await {
                Ok(list) => {
                    let current = list.iter().find(|v| v["id"] == m.version_id.as_str());
                    let latest = if current.map(|c| !stable(c)).unwrap_or(false) { list.first() } else { newest(&list) };
                    if let Some(latest) = latest.filter(|l| l["id"] != m.version_id.as_str() && current.map(|c| published(l) > published(c)).unwrap_or(true)) {
                        out.lock().push(json!({ "file": file, "project": m.project, "versionId": latest["id"], "version": latest["version_number"] }));
                    }
                }
                Err(error) if error.status == 404 => {}
                Err(error) => {
                    failed.lock().get_or_insert(error);
                }
            }
        }
    })
    .await;
    let (mut out, failed) = (out.into_inner(), failed.into_inner());
    if out.is_empty() && (failed.is_some() || !who.ok && who.files.is_empty()) {
        return Err(failed.unwrap_or_else(|| Fail::new(SILENT_SITE)));
    }
    out.sort_by(|a, b| numeric_order(&a.s("file"), &b.s("file")));
    Ok(Value::Array(out))
}

pub async fn mod_versions(arg: &Value) -> Res<Value> {
    let (kind, project) = (arg.s("type"), arg.s("project"));
    if !rx!(r"^[A-Za-z0-9_-]{1,80}$").is_match(&project) {
        return fail("Неизвестный проект");
    }
    let list = if kind == "modpack" {
        crate::modpacks::pack_versions(&project).await?
    } else {
        let (p, _, _) = target(&arg.s("pid"), &kind)?;
        if kind == "mod" {
            compatible(&p.mc, &p.loader, &project).await?
        } else {
            pack_versions_for(&p, &project).await?
        }
    };
    Ok(Value::Array(
        list.iter()
            .take(80)
            .map(|v| json!({ "id": v["id"], "number": v.s("version_number"), "type": if v.has("version_type") { v.s("version_type") } else { "release".into() }, "date": v["date_published"], "mc": if kind == "modpack" { v.strings("game_versions").pop().unwrap_or_default() } else { String::new() } }))
            .collect(),
    ))
}

pub fn runs_shaders(info: &Info, file: &str) -> bool {
    const MODS: [&str; 6] = ["iris", "oculus", "optifine", "optifabric", "angelica", "shadersmod"];
    std::iter::once(&info.id).chain(&info.gives).any(|id| MODS.contains(&id.to_lowercase().as_str())) || rx!(r"(?i)optifine|oculus|shadersmod|(^|[^a-z])iris([^a-z]|$)").is_match(file)
}

pub fn has_shaders(p: &Profile) -> bool {
    fs::read_dir(p.dir().join("shaderpacks")).into_iter().flatten().flatten().any(|e| {
        let name = e.file_name().to_string_lossy().to_lowercase();
        !name.starts_with('.') && (e.path().is_dir() || name.ends_with(".zip"))
    })
}

pub async fn shader_helper(pid: &str) -> Res<Value> {
    let p = need(pid)?;
    let none = json!({ "project": "", "title": "" });
    if p.vanilla() {
        return Ok(none);
    }
    let active = mod_files(&p).await.into_iter().filter(|f| !f.disabled).collect();
    if inspect_all(&p.loader, active).await.iter().any(|(f, i)| runs_shaders(i, &f.file)) {
        return Ok(Value::Null);
    }
    for (project, title) in [("iris", "Iris"), ("oculus", "Oculus")] {
        if !compatible(&p.mc, &p.loader, project).await.unwrap_or_default().is_empty() {
            return Ok(json!({ "project": project, "title": title }));
        }
    }
    Ok(none)
}

pub async fn add(arg: &Value) -> Res<Value> {
    let pid = arg.s("pid");
    let (_, root, ext) = target(&pid, &arg.s("type"))?;
    let sources: Vec<PathBuf> = if arg["files"].is_array() {
        arg.strings("files").into_iter().map(PathBuf::from).collect()
    } else {
        match ask_open_many(&ext.to_uppercase(), &[ext]).await {
            Some(files) => files,
            None => return Ok(Value::Null),
        }
    };
    fs::create_dir_all(&root)?;
    with_mods(&pid, async {
        blocking(move || {
            let (mut added, mut skipped) = (0, 0);
            for source in sources.iter().take(200) {
                let name = file_name(source);
                let to = root.join(&name);
                if fits_ext(&name, ext) && source.is_file() && !to.exists() && fs::copy(source, &to).is_ok() {
                    added += 1;
                } else {
                    skipped += 1;
                }
            }
            Ok(json!({ "added": added, "skipped": skipped }))
        })
        .await
    })
    .await
}

pub async fn delete(arg: &Value) -> Res<Value> {
    let kind = arg.s("type");
    let (_, root, ext) = target(&arg.s("pid"), &kind)?;
    let name = arg.s("file");
    let full = root.join(&name);
    if kind == "mod" || name.is_empty() || name != base_name(&name) || name.chars().all(|c| c == '.') || !full.exists() || (!full.is_dir() && !fits_ext(&name, ext)) {
        return fail("Файл не найден");
    }
    system::trash(&full).await?;
    Ok(json!(true))
}

pub fn open_folder(arg: &Value) -> Res<Value> {
    let (pid, kind) = (arg.s("pid"), arg.s("type"));
    let root = if kind == "mod" { need(&pid)?.dir().join("mods") } else { target(&pid, &kind)?.1 };
    fs::create_dir_all(&root)?;
    system::open_path(&root)?;
    Ok(json!(true))
}

pub async fn featured(arg: &Value) -> Res<Value> {
    let (mc, loader) = (arg.s("mc"), arg.s("loader"));
    let loaders = loaders_for(&loader, &mc);
    let list = versions(&format!("{API}/user/NEXISGONE/projects")).await?;
    Ok(Value::Array(
        list.iter()
            .filter(|p| p["project_type"] == "mod")
            .map(|p| json!({ "id": p["id"], "title": p["title"], "desc": p.s("description"), "icon": p.s("icon_url"), "author": "NEXISGONE", "compatible": p.strings("game_versions").contains(&mc) && p.strings("loaders").iter().any(|l| loaders.contains(l)) }))
            .collect(),
    ))
}

const KEEP_VERSIONS: usize = 3;
const KEEP_BYTES: u64 = 1024 * 1024 * 1024;

fn history_folder(p: &Profile) -> PathBuf {
    p.dir().join(".osy-mod-history")
}

fn read_history(p: &Profile) -> Vec<Value> {
    read_json(&history_folder(p).join("history.json")).and_then(|v| v.as_array().cloned()).unwrap_or_default()
}

fn write_history(p: &Profile, history: Vec<Value>, manifest: &Manifest) -> Res<()> {
    let folder = history_folder(p);
    let mine: HashSet<String> = manifest.values().map(|r| r.s("project")).collect();
    let mut here: HashSet<String> = manifest.values().map(|r| format!("{} {}", r.s("project"), r.s("versionId"))).collect();
    let (mut count, mut stay, mut total): (HashMap<String, usize>, Vec<Value>, u64) = (HashMap::new(), Vec::new(), 0);
    for entry in history {
        let file = folder.join(base_name(&entry.s("backupFile")));
        let project = entry.s("project");
        let same = format!("{project} {}", entry.s("versionId"));
        if !entry.s("versionId").is_empty() && here.contains(&same) {
            remove(&file);
            continue;
        }
        here.insert(same);
        let n = count.entry(project.clone()).or_default();
        *n += 1;
        let Ok(meta) = fs::metadata(&file) else { continue };
        if *n <= KEEP_VERSIONS && (total + meta.len() <= KEEP_BYTES || *n == 1 && mine.contains(&project)) {
            total += meta.len();
            stay.push(entry);
        } else {
            remove(&file);
        }
    }
    fs::create_dir_all(&folder)?;
    write_json(&folder.join("history.json"), &Value::Array(stay))
}

pub fn read_manifest(p: &Profile) -> Manifest {
    read_json(&p.dir().join("mods").join(".osy-mods.json")).and_then(|v| v.as_object().cloned()).unwrap_or_default()
}

pub fn write_manifest(p: &Profile, manifest: &Manifest) -> Res<()> {
    put_file(&p.dir().join("mods").join(".osy-mods.json"), serde_json::to_string_pretty(manifest)?.as_bytes())
}

pub fn record_of(v: &Value, mc: &str, loader: &str) -> Value {
    let deps: Vec<Value> = v.list("dependencies").iter().filter(|d| d.has("project_id") && matches!(d.s("dependency_type").as_str(), "required" | "incompatible")).map(|d| json!({ "project": d["project_id"], "type": d["dependency_type"] })).collect();
    json!({ "project": v["project_id"], "versionId": v["id"], "version": v["version_number"], "published": v["date_published"], "mc": mc, "loader": loader, "dependencies": deps })
}

struct Dependencies {
    visiting: HashSet<String>,
    known: HashMap<String, Who>,
    keep_off: bool,
}

async fn install_version(p: &Profile, project: &str, version: &Value, keep_off: bool) -> Res<Value> {
    let known = identify(p, false, "mod").await.unwrap_or(Found::default()).files;
    let mut state = Dependencies { visiting: HashSet::new(), known, keep_off };
    put_mod(p, project, version, &mut state, false).await.map(|name| json!(name))
}

async fn title_of(project: &str) -> String {
    let id = project.to_string();
    projects_of(std::slice::from_ref(&id)).await.1.get(project).map(|x| x.s("title")).filter(|t| !t.is_empty()).unwrap_or(id)
}

async fn shift(from: &Path, to: &Path, text: &str) -> Res<()> {
    for left in (0..=6).rev() {
        match fs::rename(from, to).map_err(Fail::from) {
            Ok(()) => return Ok(()),
            Err(error) if !error.held() => return Err(error),
            Err(_) if left == 0 => return fail(text),
            Err(_) => sleep(200).await,
        }
    }
    unreachable!()
}

async fn replace_files(root: &Path, temp: &Path, name: &str, old: &[String], text: &str) -> Res<HashMap<String, PathBuf>> {
    let mut aside: HashMap<String, PathBuf> = HashMap::new();
    let work = async {
        let mut all = vec![name.to_string()];
        all.extend(old.iter().filter(|o| *o != name).cloned());
        for one in all {
            let file = root.join(&one);
            if !file.exists() || aside.contains_key(&one) {
                continue;
            }
            let to = with_tail(&file, ".osy-old");
            shift(&file, &to, text).await?;
            aside.insert(one, to);
        }
        shift(temp, &root.join(name), text).await
    };
    match work.await {
        Ok(()) => Ok(aside),
        Err(error) => {
            for (one, file) in &aside {
                let _ = fs::rename(file, root.join(one));
            }
            Err(error)
        }
    }
}

fn drop_files(aside: &HashMap<String, PathBuf>) {
    aside.values().for_each(|f| remove(f));
}

const MOD_HELD: &str = "Файл мода занят. Закройте Minecraft и повторите.";

fn put_mod<'a>(p: &'a Profile, project: &'a str, version: &'a Value, state: &'a mut Dependencies, needed: bool) -> BoxFuture<'a, Res<Option<String>>> {
    async move {
        if !state.visiting.insert(project.into()) {
            return Ok(None);
        }
        let folder = p.dir().join("mods");
        let here = |file: &str| folder.join(base_name(file)).exists();
        let before = read_manifest(p);
        let mut installed: HashMap<String, String> = before.iter().filter(|(f, r)| !r.s("project").is_empty() && here(f)).map(|(_, r)| (r.s("project"), r.s("versionId"))).collect();
        let by_hand: HashSet<String> = state.known.iter().filter(|(f, w)| !w.project.is_empty() && !installed.contains_key(&w.project) && here(f)).map(|(_, w)| w.project.clone()).collect();
        let copies: Vec<&String> = before.iter().filter(|(f, r)| r["project"] == project && here(f)).map(|(f, _)| f).collect();
        let off = state.keep_off && !needed && !copies.is_empty() && copies.iter().all(|f| is_off(f));
        let fits = loaders_for(&p.loader, &p.mc);
        let shared = version.strings("loaders").iter().any(|l| !fits.contains(l) && !(l == "quilt" && p.loader == "fabric"));
        for dep in version.list("dependencies") {
            if dep["dependency_type"] != "required" || off {
                continue;
            }
            let mut wanted: Option<Value> = None;
            if dep.has("version_id") {
                let v = get_json(&format!("{API}/version/{}", enc(&dep.s("version_id")))).await?;
                if !v.strings("game_versions").contains(&p.mc) || !v.strings("loaders").iter().any(|l| fits.contains(l)) {
                    if shared {
                        continue;
                    }
                    let id = if dep.has("project_id") { dep.s("project_id") } else { v.s("project_id") };
                    return fail(format!("Обязательная зависимость {} не подходит для Minecraft {} и {}", title_of(&id).await, p.mc, p.loader));
                }
                wanted = Some(v);
            }
            let id = if dep.has("project_id") { dep.s("project_id") } else { wanted.as_ref().map(|v| v.s("project_id")).unwrap_or_default() };
            if id.is_empty() {
                return fail("Modrinth вернул обязательную зависимость без идентификатора проекта");
            }
            if by_hand.contains(&id) {
                continue;
            }
            if let Some(have) = installed.get(&id) {
                if !dep.has("version_id") || dep["version_id"] == have.as_str() {
                    continue;
                }
            }
            if wanted.is_none() {
                wanted = newest(&compatible(&p.mc, &p.loader, &id).await?).cloned();
            }
            let Some(wanted) = wanted else {
                if shared {
                    continue;
                }
                return fail(format!("Не удалось найти обязательную зависимость мода: {}", title_of(&id).await));
            };
            progress(-1, &format!("Устанавливаю обязательную зависимость {}…", title_of(&id).await));
            put_mod(p, &id, &wanted, state, true).await?;
            installed.insert(id, wanted.s("id"));
        }
        state.visiting.remove(project);
        let file = main_file(version);
        if !file.has("url") || !file.has("filename") {
            return fail("У версии мода нет файла для установки");
        }
        let name = base_name(&file.s("filename"));
        if !fits_ext(&name, "jar") {
            return fail("Modrinth вернул файл не в формате JAR");
        }
        fs::create_dir_all(&folder)?;
        sweep_mods(&folder);
        let place = if off { format!("{name}.disabled") } else { name.clone() };
        let temp = folder.join(format!(".osy-download-{}.tmp", random_hex(6)));
        let work = async {
            let got = fetch_checked(&file.s("url"), &file["hashes"].s("sha1"), Some(&name), &name, None).await?;
            fs::copy(got, &temp)?;
            let (jar, loader) = (temp.clone(), p.loader.clone());
            let fresh = blocking(move || Ok(read_jar(&jar, &loader))).await?;
            let mut twins: Vec<(String, Value)> = Vec::new();
            if !fresh.id.is_empty() {
                let book = read_manifest(p);
                for f in mod_files(p).await {
                    if f.file == place || book.contains_key(&f.file) {
                        continue;
                    }
                    let info = inspect(&p.loader, &f, "mod").await;
                    let who = state.known.get(&f.file);
                    let same = info.id == fresh.id || who.map(|w| w.project == project).unwrap_or(false);
                    if needed && (same || info.gives.contains(&fresh.id) || fresh.gives.contains(&info.id)) {
                        return Ok(None);
                    }
                    if same {
                        twins.push((f.file.clone(), json!({ "version": who.map(|w| w.version.clone()).filter(|v| !v.is_empty()).unwrap_or(info.version), "versionId": who.map(|w| w.version_id.clone()).unwrap_or_default() })));
                    }
                }
            }
            let mut manifest = read_manifest(p);
            let previous = manifest.iter().find(|(f, r)| r["project"] == project && !r.s("versionId").is_empty() && here(f)).map(|(f, r)| (base_name(f), r.clone()));
            let stale: Vec<String> = manifest.iter().filter(|(f, r)| r["project"] == project && **f != place).map(|(f, _)| f.clone()).collect();
            let old: Vec<String> = stale.iter().map(|f| base_name(f)).chain(twins.iter().map(|t| t.0.clone())).collect();
            let aside = replace_files(&folder, &temp, &place, &old, MOD_HELD).await?;
            let mut history = read_history(p);
            let mut kept = false;
            let mut leaving: Vec<(String, Value)> = previous.into_iter().filter(|(_, r)| r["versionId"] != version["id"]).collect();
            leaving.extend(twins);
            for (was, record) in leaving {
                let Some(from) = aside.get(&was) else { continue };
                let id = format!("{}-{}", now(), random_hex(3));
                let backup = format!("{id}.jar");
                fs::create_dir_all(history_folder(p))?;
                fs::copy(from, history_folder(p).join(&backup))?;
                kept = true;
                let number = record.s("version");
                history.insert(0, json!({ "id": id, "project": project, "file": was, "backupFile": backup, "version": if number.is_empty() { "unknown".into() } else { number }, "versionId": record.s("versionId"), "published": record.s("published"), "updatedAt": iso_now() }));
            }
            for file in &stale {
                manifest.shift_remove(file);
            }
            let mut record = record_of(version, &p.mc, &p.loader);
            record["project"] = json!(project);
            manifest.insert(place.clone(), record);
            write_manifest(p, &manifest)?;
            if kept {
                write_history(p, history, &manifest)?;
            }
            drop_files(&aside);
            Ok(Some(name.clone()))
        };
        let done = work.await;
        remove(&temp);
        done
    }
    .boxed()
}

fn hold_back(p: &Profile, project: &str, list: &[Value], version: &Value) -> Res<()> {
    let Some(top) = newest(list).filter(|t| t["id"] != version["id"]) else { return Ok(()) };
    let mut manifest = read_manifest(p);
    for record in manifest.values_mut().filter(|r| r["project"] == project) {
        record["skip"] = top["id"].clone();
    }
    write_manifest(p, &manifest)
}

pub async fn mod_install(arg: &Value) -> Res<Value> {
    let (pid, project, wanted) = (arg.s("pid"), arg.s("project"), arg.s("versionId"));
    let p = prof(&pid).filter(|p| !p.vanilla()).ok_or_else(|| Fail::new("Для модов выберите сборку с загрузчиком"))?;
    let done = with_mods(&pid, async {
        let list = compatible(&p.mc, &p.loader, &project).await?;
        let version = if wanted.is_empty() { newest(&list) } else { list.iter().find(|v| v["id"] == wanted.as_str()) }.ok_or_else(|| Fail::new("Нет подходящей версии мода для этой сборки"))?;
        let file = install_version(&p, &project, version, false).await?;
        if !wanted.is_empty() {
            hold_back(&p, &project, &list, version)?;
        }
        Ok(file)
    })
    .await;
    progress_off();
    done
}

pub async fn ask_modrinth(what: &str, body: Value) -> Res<Value> {
    match post_json(&format!("{API}/{what}"), &body, 30).await {
        Ok(found) if found.is_object() => Ok(found),
        Ok(_) => Ok(json!({})),
        Err(error) if error.status > 0 => fail(format!("Сайт api.modrinth.com не ответил. Сайт ответил кодом {}.", error.status)),
        Err(error) => Err(error),
    }
}

struct Tracked {
    file: String,
    record: Value,
    sum: String,
}

pub async fn mod_updates(pid: &str) -> Res<Value> {
    let Some(p) = prof(pid).filter(|p| !p.vanilla()) else { return Ok(json!([])) };
    let files: HashMap<String, mods::ModFile> = mod_files(&p).await.into_iter().map(|f| (f.file.clone(), f)).collect();
    let book = read_manifest(&p);
    let mut wanted: Vec<(String, Value)> = book.iter().filter(|(f, r)| files.contains_key(*f) && !r.s("project").is_empty() && !r.s("versionId").is_empty()).map(|(f, r)| (f.clone(), r.clone())).collect();
    for (file, w) in identify(&p, false, "mod").await.unwrap_or_default().files {
        if book.get(&file).map(|r| r.s("project").is_empty()).unwrap_or(true) && !file.contains('/') && files.contains_key(&file) && !w.project.is_empty() && !w.version_id.is_empty() {
            wanted.push((file, json!({ "project": w.project, "versionId": w.version_id, "version": w.version })));
        }
    }
    let list: Mutex<Vec<Tracked>> = Mutex::new(Vec::new());
    each(wanted, 4, |_, (file, record)| {
        let (list, files) = (&list, &files);
        async move {
            if let Ok(sum) = sum_of(&files[&file]).await {
                list.lock().push(Tracked { file, record, sum });
            }
        }
    })
    .await;
    let list = list.into_inner();
    let loaders = loaders_for(&p.loader, &p.mc);
    let out: Mutex<Vec<Value>> = Mutex::new(Vec::new());
    let offer = |m: &Tracked, latest: &Value| {
        if latest["id"] != m.record["skip"] {
            out.lock().push(json!({ "file": m.file, "project": m.record["project"], "versionId": latest["id"], "version": latest["version_number"] }));
        }
    };
    let mut alone: Vec<&Tracked> = Vec::new();
    for part in list.chunks(200) {
        let sums: Vec<&String> = part.iter().map(|m| &m.sum).collect();
        let have = ask_modrinth("version_files", json!({ "hashes": sums, "algorithm": "sha1" })).await?;
        for calm in [true, false] {
            let group: Vec<&Tracked> = part.iter().filter(|m| stable(&have[&m.sum]) == calm).collect();
            if group.is_empty() {
                continue;
            }
            let mut body = json!({ "hashes": group.iter().map(|m| &m.sum).collect::<Vec<_>>(), "algorithm": "sha1", "loaders": loaders, "game_versions": [p.mc] });
            if calm {
                body["version_types"] = json!(["release"]);
            }
            let next = ask_modrinth("version_files/update", body).await?;
            for m in group {
                let (latest, current) = (&next[&m.sum], &have[&m.sum]);
                if !latest.is_object() || !current.is_object() {
                    alone.push(m);
                } else if latest["id"] != current["id"] && published(latest) > published(current) {
                    offer(m, latest);
                }
            }
        }
    }
    let failed: Mutex<Option<Fail>> = Mutex::new(None);
    let lonely = alone.len();
    each(alone, 6, |_, m| {
        let (p, failed, offer) = (&p, &failed, &offer);
        async move {
            match compatible(&p.mc, &p.loader, &m.record.s("project")).await {
                Ok(list) if !list.is_empty() => {
                    let at = list.iter().position(|v| v["id"] == m.record["versionId"]);
                    let latest = match at {
                        Some(at) if !stable(&list[at]) => &list[0],
                        _ => newest(&list).unwrap(),
                    };
                    let fresher = match at {
                        Some(at) => list.iter().position(|v| v["id"] == latest["id"]).unwrap_or(0) < at,
                        None => parse_time(&m.record.s("published")).map(|was| was < published(latest)).unwrap_or(true),
                    };
                    if fresher {
                        offer(m, latest);
                    }
                }
                Ok(_) => {}
                Err(error) if error.status == 404 => {}
                Err(error) => {
                    failed.lock().get_or_insert(error);
                }
            }
        }
    })
    .await;
    let mut out = out.into_inner();
    if let Some(error) = failed.into_inner().filter(|_| out.is_empty() && lonely == list.len()) {
        return Err(error);
    }
    out.sort_by(|a, b| numeric_order(&a.s("file"), &b.s("file")));
    Ok(Value::Array(out))
}

pub async fn mod_update(arg: &Value) -> Res<Value> {
    let (pid, project) = (arg.s("pid"), arg.s("project"));
    with_mods(&pid, async {
        let p = prof(&pid).filter(|p| !p.vanilla()).ok_or_else(|| Fail::new("Для обновления выберите сборку с загрузчиком"))?;
        if !read_manifest(&p).values().any(|r| r["project"] == project.as_str()) && !identify(&p, false, "mod").await?.files.values().any(|w| w.project == project) {
            return fail("Этот мод не отслеживается лаунчером");
        }
        let list = compatible(&p.mc, &p.loader, &project).await?;
        let version = list.iter().find(|v| v["id"] == arg["versionId"]).ok_or_else(|| Fail::new("Обновление больше не подходит этой сборке"))?;
        let file = install_version(&p, &project, version, true).await?;
        if arg.b("chosen") {
            hold_back(&p, &project, &list, version)?;
        }
        Ok(file)
    })
    .await
}

pub fn mod_history(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("pid"))?;
    Ok(Value::Array(read_history(&p).into_iter().filter(|x| x["project"] == arg["project"]).collect()))
}

pub async fn rollback(arg: &Value) -> Res<Value> {
    let (pid, wanted) = (arg.s("pid"), arg.s("historyId"));
    with_mods(&pid, async {
        let p = prof(&pid).filter(|_| is_id(&wanted)).ok_or_else(|| Fail::new("Некорректная версия мода"))?;
        let folder = history_folder(&p);
        let mut history = read_history(&p);
        let entry = history.iter().find(|x| x["id"] == wanted.as_str()).cloned().filter(|e| rx!(r"(?i)^[\w.-]+\.jar$").is_match(&e.s("backupFile"))).ok_or_else(|| Fail::new("Версия для отката не найдена"))?;
        let (source, mods_dir, project) = (folder.join(entry.s("backupFile")), p.dir().join("mods"), entry.s("project"));
        if !source.exists() {
            return fail("Файл прежней версии не найден");
        }
        fs::create_dir_all(&mods_dir)?;
        let manifest = read_manifest(&p);
        let active = manifest.iter().find(|(f, r)| r["project"] == project.as_str() && mods_dir.join(base_name(f)).exists()).map(|(f, r)| (f.clone(), r.clone()));
        let left = active.as_ref().map(|(_, r)| r.s("versionId")).filter(|v| !v.is_empty() && *v != entry.s("versionId")).unwrap_or_default();
        let mut spare = None;
        if let Some((file, record)) = active.as_ref().filter(|_| !left.is_empty()) {
            let id = format!("{}-{}", now(), random_hex(3));
            let backup = format!("{id}.jar");
            fs::copy(mods_dir.join(base_name(file)), folder.join(&backup))?;
            spare = Some(folder.join(&backup));
            let number = record.s("version");
            history.insert(0, json!({ "id": id, "project": project, "file": file, "backupFile": backup, "version": if number.is_empty() { "unknown".into() } else { number }, "versionId": left, "published": record.s("published"), "updatedAt": iso_now() }));
        }
        let was = base_name(&entry.s("file"));
        let plain = bare(&was).to_string();
        let name = if active.as_ref().map(|(f, _)| is_off(f)).unwrap_or(false) { format!("{plain}.disabled") } else { plain };
        let temp = mods_dir.join(format!(".osy-download-{}.tmp", random_hex(6)));
        let work = async {
            fs::copy(&source, &temp)?;
            let old: Vec<String> = manifest.iter().filter(|(_, r)| r["project"] == project.as_str()).map(|(f, _)| base_name(f)).collect();
            let aside = replace_files(&mods_dir, &temp, &name, &old, MOD_HELD).await?;
            let mut next: Manifest = manifest.iter().filter(|(_, r)| r["project"] != project.as_str()).map(|(f, r)| (f.clone(), r.clone())).collect();
            let time = |v: &Value| parse_time(&v.s("published")).unwrap_or(0);
            let skip = match &active {
                Some((_, record)) if !left.is_empty() && !(time(&entry) > time(record) && time(record) > 0) => left.clone(),
                Some((_, record)) if record["skip"] != entry["versionId"] => record.s("skip"),
                _ => String::new(),
            };
            let mut record = json!({ "project": project, "versionId": entry["versionId"], "version": entry["version"], "published": entry["published"] });
            if !skip.is_empty() {
                record["skip"] = json!(skip);
            }
            next.insert(name.clone(), record);
            write_manifest(&p, &next)?;
            write_history(&p, history, &next)?;
            drop_files(&aside);
            Ok(())
        };
        let done = work.await;
        if done.is_err() {
            if let Some(spare) = spare {
                remove(&spare);
            }
        }
        remove(&temp);
        done.map(|_| json!(name))
    })
    .await
}
