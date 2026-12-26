use crate::base::*;
use crate::content::{self, read_manifest, write_manifest, Manifest};
use crate::modinfo::{read_jar, read_pack, Info};
use crate::net::*;
use crate::rx;
use crate::system;
use base64::{engine::general_purpose::STANDARD, Engine};
use parking_lot::Mutex;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::LazyLock;

const DAY: i64 = 86_400_000;

#[derive(Clone, Debug)]
pub struct ModFile {
    pub file: String,
    pub full: PathBuf,
    pub disabled: bool,
    pub folder: bool,
    pub size: u64,
    pub at: i64,
}

pub fn is_jar(name: &str) -> bool {
    let low = name.to_lowercase();
    low.ends_with(".jar") || low.ends_with(".jar.disabled")
}

pub fn is_off(name: &str) -> bool {
    name.to_lowercase().ends_with(".disabled")
}

pub fn bare(name: &str) -> &str {
    if is_off(name) {
        &name[..name.len() - 9]
    } else {
        name
    }
}

pub fn mods_dir(p: &Profile) -> PathBuf {
    p.dir().join("mods")
}

pub fn mod_files_now(p: &Profile) -> Vec<ModFile> {
    let mut out = Vec::new();
    let mut look = |folder: PathBuf, prefix: String| {
        let mut deeper = false;
        for entry in fs::read_dir(&folder).into_iter().flatten().flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with(".osy-") {
                continue;
            }
            let Ok(meta) = entry.metadata() else { continue };
            if meta.is_dir() {
                deeper |= prefix.is_empty() && p.loader == "forge" && name == p.mc;
            } else if is_jar(&name) {
                out.push(ModFile { file: format!("{prefix}{name}"), full: entry.path(), disabled: is_off(&name), folder: false, size: meta.len(), at: mtime_of(&meta) });
            }
        }
        deeper
    };
    if look(mods_dir(p), String::new()) {
        look(mods_dir(p).join(&p.mc), format!("{}/", p.mc));
    }
    out.sort_by(|a, b| numeric_order(&a.file, &b.file));
    out
}

pub async fn mod_files(p: &Profile) -> Vec<ModFile> {
    let p = p.clone();
    blocking(move || Ok(mod_files_now(&p))).await.unwrap_or_default()
}

fn pack_files_now(p: &Profile, kind: &str) -> Res<Vec<ModFile>> {
    let (_, root, _) = content::target(&p.id, kind)?;
    let mark = if kind == "shader" { "shaders" } else { "pack.mcmeta" };
    let mut out = Vec::new();
    for entry in fs::read_dir(root).into_iter().flatten().flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let Ok(meta) = entry.metadata() else { continue };
        let folder = meta.is_dir();
        if name.starts_with('.') || (!folder && !name.to_lowercase().ends_with(".zip")) || (folder && !entry.path().join(mark).exists()) {
            continue;
        }
        out.push(ModFile { file: name, full: entry.path(), disabled: false, folder, size: if folder { 0 } else { meta.len() }, at: mtime_of(&meta) });
    }
    out.sort_by(|a, b| numeric_order(&a.file, &b.file));
    Ok(out)
}

pub async fn files_of(p: &Profile, kind: &str) -> Res<Vec<ModFile>> {
    if kind == "mod" {
        return Ok(mod_files(p).await);
    }
    let (p, kind) = (p.clone(), kind.to_string());
    blocking(move || pack_files_now(&p, &kind)).await
}

fn mod_path(p: &Profile, file: &str) -> Res<PathBuf> {
    let parts: Vec<&str> = file.split('/').collect();
    let name = parts[parts.len() - 1];
    if parts.len() > 2 || (parts.len() == 2 && parts[0] != p.mc) || !is_jar(name) || base_name(name) != name || name.starts_with(".osy-") {
        return fail("Файл мода не найден");
    }
    Ok(parts.iter().fold(mods_dir(p), |at, x| at.join(x)))
}

pub fn reconcile(p: &Profile) {
    let book = read_manifest(p);
    if book.is_empty() {
        return;
    }
    let Ok(list) = fs::read_dir(mods_dir(p)) else { return };
    let real: HashMap<String, String> = list.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).map(|n| (n.to_lowercase(), n)).collect();
    let mut next = Map::new();
    let mut gone = false;
    for (key, record) in &book {
        let name = base_name(key);
        let low = bare(&name).to_lowercase();
        match real.get(&name.to_lowercase()).or_else(|| real.get(&low)).or_else(|| real.get(&format!("{low}.disabled"))) {
            Some(here) => {
                next.insert(here.clone(), record.clone());
            }
            None => gone = true,
        }
    }
    if gone || next.keys().any(|k| !book.contains_key(k)) {
        let _ = write_manifest(p, &next);
    }
}

fn stamp(f: &ModFile) -> String {
    format!("{}|{}|{}", f.full.display(), f.size, f.at)
}

fn shrink(data: Option<Vec<u8>>) -> String {
    let work = || -> Option<String> {
        let picture = image::load_from_memory(&data?).ok()?;
        let top = picture.width().max(picture.height());
        let picture = if top > 96 {
            let size = |n: u32| ((n * 96) as f64 / top as f64).round().max(1.0) as u32;
            picture.resize_exact(size(picture.width()), size(picture.height()), image::imageops::FilterType::Triangle)
        } else {
            picture
        };
        let mut out = std::io::Cursor::new(Vec::new());
        picture.to_rgba8().write_to(&mut out, image::ImageFormat::Png).ok()?;
        Some(format!("data:image/png;base64,{}", STANDARD.encode(out.into_inner())))
    };
    work().unwrap_or_default()
}

static KNOWN: LazyLock<Mutex<HashMap<String, Info>>> = LazyLock::new(Default::default);

pub async fn inspect(loader: &str, f: &ModFile, kind: &str) -> Info {
    let key = format!("{}|{kind}|{loader}", stamp(f));
    if let Some(info) = KNOWN.lock().get(&key) {
        return info.clone();
    }
    let (file, loader, folder, is_mod) = (f.full.clone(), loader.to_string(), f.folder, kind == "mod");
    let info = blocking(move || {
        let mut info = if is_mod { read_jar(&file, &loader) } else { read_pack(&file, folder) };
        info.icon = shrink(info.raw_icon.take());
        Ok(info)
    })
    .await
    .unwrap_or_default();
    let mut known = KNOWN.lock();
    if known.len() > 1200 {
        known.clear();
    }
    known.insert(key, info.clone());
    info
}

async fn gather<T: Send>(files: Vec<ModFile>, width: usize, work: impl AsyncFn(ModFile) -> T) -> Vec<T> {
    let out: Mutex<Vec<(usize, T)>> = Mutex::new(Vec::new());
    each(files, width, |i, f| {
        let (out, work) = (&out, &work);
        async move {
            let value = work(f).await;
            out.lock().push((i, value));
        }
    })
    .await;
    let mut out = out.into_inner();
    out.sort_by_key(|x| x.0);
    out.into_iter().map(|x| x.1).collect()
}

pub async fn inspect_all(loader: &str, files: Vec<ModFile>) -> Vec<(ModFile, Info)> {
    gather(files, 8, async |f| {
        let info = inspect(loader, &f, "mod").await;
        (f, info)
    })
    .await
}

pub async fn list(pid: &str) -> Res<Value> {
    let p = need(pid)?;
    reconcile(&p);
    let book = read_manifest(&p);
    let all = inspect_all(&p.loader, mod_files(&p).await).await;
    Ok(Value::Array(
        all.iter()
            .map(|(f, info)| {
                let record = if f.file.contains('/') { &Value::Null } else { book.get(&f.file).unwrap_or(&Value::Null) };
                let (project, version_id) = (record.s("project"), record.s("versionId"));
                json!({ "tracked": !project.is_empty() && !version_id.is_empty(), "project": project, "versionId": version_id, "file": f.file, "disabled": f.disabled, "size": f.size, "version": if info.version.is_empty() { record.s("version") } else { info.version.clone() }, "info": info.show() })
            })
            .collect(),
    ))
}

pub async fn content_list(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("pid"))?;
    let kind = arg.s("type");
    let out = gather(files_of(&p, &kind).await?, 8, async |f| {
        let info = inspect(&p.loader, &f, &kind).await;
        json!({ "file": f.file, "folder": f.folder, "size": f.size, "disabled": false, "project": "", "version": "", "info": info.show() })
    })
    .await;
    Ok(Value::Array(out))
}

static BOOK_FILE: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("cache").join("modrinth-mods.json"));

struct Book {
    files: Map<String, Value>,
    projects: Map<String, Value>,
}

static BOOK: LazyLock<Mutex<Book>> = LazyLock::new(|| {
    let all = read_json(&BOOK_FILE).unwrap_or_default();
    let part = |key: &str| all[key].as_object().cloned().unwrap_or_default();
    Mutex::new(Book { files: part("files"), projects: part("projects") })
});

fn close_book() {
    let mut book = BOOK.lock();
    let trim = |part: &mut Map<String, Value>, most: usize| {
        if part.len() > most {
            let mut all: Vec<(String, Value)> = std::mem::take(part).into_iter().collect();
            all.sort_by_key(|(_, x)| std::cmp::Reverse(x.i("at")));
            *part = all.into_iter().take(most).collect();
        }
    };
    trim(&mut book.files, 4000);
    trim(&mut book.projects, 2000);
    let _ = put_file(&BOOK_FILE, json!({ "files": book.files, "projects": book.projects }).to_string().as_bytes());
}

static SUMS: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(Default::default);

pub async fn sum_of(f: &ModFile) -> Res<String> {
    let key = stamp(f);
    if let Some(sum) = SUMS.lock().get(&key) {
        return Ok(sum.clone());
    }
    let sum = hash_file(&f.full, "sha1").await?;
    let mut sums = SUMS.lock();
    if sums.len() > 3000 {
        sums.clear();
    }
    sums.insert(key, sum.clone());
    Ok(sum)
}

#[derive(Clone, Default, Debug)]
pub struct Who {
    pub project: String,
    pub version_id: String,
    pub version: String,
}

#[derive(Default)]
pub struct Found {
    pub ok: bool,
    pub files: HashMap<String, Who>,
}

pub async fn identify(p: &Profile, force: bool, kind: &str) -> Res<Found> {
    let files: Vec<ModFile> = files_of(p, kind).await?.into_iter().filter(|f| !f.folder).collect();
    let manifest = if kind == "mod" { read_manifest(p) } else { Manifest::new() };
    let mut out: HashMap<String, Who> = HashMap::new();
    let mut ask: HashMap<String, Vec<String>> = HashMap::new();
    let mut unknown = Vec::new();
    for f in files {
        let record = manifest.get(&f.file).unwrap_or(&Value::Null);
        if !record.s("project").is_empty() {
            out.insert(f.file, Who { project: record.s("project"), version_id: record.s("versionId"), version: record.s("version") });
        } else {
            unknown.push(f);
        }
    }
    let sums = gather(unknown, 4, async |f| (sum_of(&f).await, f.file)).await;
    for (sum, file) in sums {
        let Ok(sum) = sum else { continue };
        let was = BOOK.lock().files.get(&sum).cloned().unwrap_or_default();
        if !was.s("project").is_empty() {
            out.insert(file, Who { project: was.s("project"), version_id: was.s("versionId"), version: was.s("version") });
        } else if was.is_null() || force || now() - was.i("at") > 7 * DAY {
            ask.entry(sum).or_default().push(file);
        }
    }
    let list: Vec<String> = ask.keys().cloned().collect();
    let (mut ok, mut changed) = (true, false);
    for part in list.chunks(200) {
        let Ok(found) = post_json("https://api.modrinth.com/v2/version_files", &json!({ "hashes": part, "algorithm": "sha1" }), 15).await else {
            ok = false;
            break;
        };
        changed = true;
        for sum in part {
            let v = &found[sum];
            let record = if v.is_object() { json!({ "project": v["project_id"], "versionId": v["id"], "version": v["version_number"], "at": now() }) } else { json!({ "at": now() }) };
            if v.is_object() {
                for file in &ask[sum] {
                    out.insert(file.clone(), Who { project: record.s("project"), version_id: record.s("versionId"), version: record.s("version") });
                }
            }
            BOOK.lock().files.insert(sum.clone(), record);
        }
    }
    if changed {
        close_book();
    }
    Ok(Found { ok, files: out })
}

pub fn cdn(url: &str) -> String {
    if url.starts_with("https://cdn.modrinth.com/") {
        url.into()
    } else {
        String::new()
    }
}

fn page_url(x: &Value) -> String {
    let kind = if x.has("project_type") { x.s("project_type") } else { "mod".into() };
    format!("https://modrinth.com/{kind}/{}", if x.has("slug") { x.s("slug") } else { x.s("id") })
}

pub async fn projects_of(ids: &[String]) -> (bool, HashMap<String, Value>) {
    let mut all: Vec<String> = Vec::new();
    for id in ids {
        if rx!(r"^[A-Za-z0-9_-]{1,64}$").is_match(id) && !all.contains(id) {
            all.push(id.clone());
        }
    }
    let need: Vec<String> = {
        let book = BOOK.lock();
        all.iter().filter(|id| book.projects.get(*id).map(|x| !x.has("loaders") || now() - x.i("at") > 14 * DAY).unwrap_or(true)).cloned().collect()
    };
    let mut ok = true;
    for part in need.chunks(100) {
        match get_json(&format!("https://api.modrinth.com/v2/projects?ids={}", enc(&json!(part).to_string()))).await {
            Ok(found) => {
                let mut book = BOOK.lock();
                for x in found.as_array().into_iter().flatten() {
                    let id = x.s("id");
                    let author = book.projects.get(&id).map(|w| w.s("author")).unwrap_or_default();
                    let loaders: Vec<String> = x.strings("loaders").into_iter().take(12).collect();
                    book.projects.insert(id, json!({ "title": cut(&x.s("title"), 80), "desc": cut(&x.s("description"), 600), "icon": cdn(&x.s("icon_url")), "url": page_url(x), "author": author, "loaders": loaders, "at": now() }));
                }
            }
            Err(_) => {
                ok = false;
                break;
            }
        }
    }
    if !need.is_empty() && ok {
        close_book();
    }
    let book = BOOK.lock();
    (ok, all.into_iter().filter_map(|id| book.projects.get(&id).cloned().map(|x| (id, x))).collect())
}

fn merge(base: Value, over: Option<&Value>) -> Value {
    let mut out = base;
    for (key, value) in over.and_then(|x| x.as_object()).into_iter().flatten() {
        out[key] = value.clone();
    }
    out
}

pub async fn online(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("pid"))?;
    let kind = if arg.has("type") { arg.s("type") } else { "mod".into() };
    let who = identify(&p, arg.b("force"), &kind).await?;
    let ids: Vec<String> = who.files.values().map(|x| x.project.clone()).collect();
    let (ok, projects) = projects_of(&ids).await;
    let files: Map<String, Value> = who.files.iter().map(|(file, x)| (file.clone(), merge(json!({ "project": x.project, "version": x.version }), projects.get(&x.project)))).collect();
    Ok(json!({ "ok": who.ok && ok, "files": files }))
}

fn leader(team: &Value) -> String {
    let list = team.as_array().cloned().unwrap_or_default();
    let lead = list.iter().find(|m| m.b("is_owner") || m.s("role").to_lowercase().contains("owner")).or(list.first());
    lead.map(|m| cut(&m["user"].s("username"), 60)).unwrap_or_default()
}

pub async fn details(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("pid"))?;
    let file = arg.s("file");
    mod_path(&p, &file)?;
    let f = mod_files(&p).await.into_iter().find(|x| x.file == file).ok_or_else(|| Fail::new("Файл мода не найден"))?;
    let info = inspect(&p.loader, &f, "mod").await;
    let mut out = json!({ "file": file, "disabled": f.disabled, "size": f.size, "info": info.show(), "online": null });
    let Some(who) = identify(&p, false, "mod").await?.files.get(&file).cloned() else { return Ok(out) };
    let Some(mut card) = projects_of(std::slice::from_ref(&who.project)).await.1.remove(&who.project) else { return Ok(out) };
    if info.authors.is_empty() && card.s("author").is_empty() {
        if let Ok(team) = get_json(&format!("https://api.modrinth.com/v2/project/{}/members", enc(&who.project))).await {
            let author = leader(&team);
            if !author.is_empty() {
                card["author"] = json!(author);
                BOOK.lock().projects.insert(who.project.clone(), card.clone());
                close_book();
            }
        }
    }
    out["online"] = merge(json!({ "project": who.project, "version": who.version }), Some(&card));
    Ok(out)
}

static PAGES: LazyLock<Mutex<HashMap<String, (i64, Value)>>> = LazyLock::new(Default::default);

pub async fn project_info(id: &str) -> Res<Value> {
    if !rx!(r"^[A-Za-z0-9_-]{1,64}$").is_match(id) {
        return fail("Неизвестный проект");
    }
    if let Some((at, page)) = PAGES.lock().get(id) {
        if now() - at < 600_000 {
            return Ok(page.clone());
        }
    }
    let root = format!("https://api.modrinth.com/v2/project/{}", enc(id));
    let team_url = format!("{root}/members");
    let (x, team) = tokio::join!(get_json(&root), get_json(&team_url));
    let x = x?;
    let mut gallery = x.list("gallery");
    gallery.sort_by_key(|g| !g.b("featured"));
    let gallery: Vec<Value> = gallery.iter().map(|g| json!({ "url": cdn(&g.s("url")), "title": cut(&g.s("title"), 80) })).filter(|g| !g.s("url").is_empty()).take(8).collect();
    let versions = x.strings("game_versions");
    let license = if x["license"].s("name").is_empty() { x["license"].s("id") } else { x["license"].s("name") };
    let page = json!({
        "id": x["id"], "type": if x.has("project_type") { x.s("project_type") } else { "mod".into() }, "title": cut(&x.s("title"), 80), "desc": cut(&x.s("description"), 600), "body": cut(&x.s("body"), 30000),
        "icon": cdn(&x.s("icon_url")), "url": page_url(&x), "author": team.map(|t| leader(&t)).unwrap_or_default(), "downloads": x.i("downloads"), "follows": x.i("followers"),
        "loaders": x.strings("loaders").into_iter().take(12).collect::<Vec<_>>(), "versions": versions[versions.len().saturating_sub(80)..], "updated": x.s("updated"), "license": cut(&license, 60), "gallery": gallery
    });
    let mut pages = PAGES.lock();
    if pages.len() > 60 {
        pages.clear();
    }
    pages.insert(id.into(), (now(), page.clone()));
    Ok(page)
}

pub fn print_of(files: &[ModFile]) -> String {
    files.iter().map(|f| format!("{}|{}|{}", f.file, f.size, f.at)).collect::<Vec<_>>().join("\n")
}

static TURN: AtomicU64 = AtomicU64::new(0);

pub async fn watch(arg: &Value) -> Res<Value> {
    let (pid, kind) = if arg.is_object() { (arg.s("pid"), if arg.has("type") { arg.s("type") } else { "mod".into() }) } else { (text_of(arg), "mod".into()) };
    let mine = TURN.fetch_add(1, Ordering::SeqCst) + 1;
    let Some(p) = prof(&pid) else { return Ok(json!(false)) };
    let mut last = print_of(&files_of(&p, &kind).await?);
    tauri::async_runtime::spawn(async move {
        loop {
            sleep(2000).await;
            if TURN.load(Ordering::SeqCst) != mine || prof(&pid).is_none() {
                return;
            }
            let at = print_of(&files_of(&p, &kind).await.unwrap_or_default());
            if TURN.load(Ordering::SeqCst) == mine && at != last {
                last = at;
                send("mods:changed", json!({ "pid": pid, "type": kind }));
            }
        }
    });
    Ok(json!(true))
}

const HELD: &str = "Файл мода занят. Закройте Minecraft и повторите.";

fn held(error: Fail) -> Fail {
    if error.held() {
        Fail::new(HELD)
    } else {
        error
    }
}

pub fn turn_off(p: &Profile, files: &[String]) -> Res<()> {
    let mut done: Vec<(PathBuf, PathBuf)> = Vec::new();
    for file in files {
        let from = mod_path(p, file)?;
        if is_off(file) || !from.exists() {
            continue;
        }
        let to = with_tail(&from, ".disabled");
        let moved = if to.exists() { fail("Такой мод уже есть в папке") } else { fs::rename(&from, &to).map_err(|e| held(e.into())) };
        if let Err(error) = moved {
            for (was, now) in done {
                let _ = fs::rename(now, was);
            }
            return Err(error);
        }
        done.push((from, to));
    }
    reconcile(p);
    Ok(())
}

pub fn toggle(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("pid"))?;
    let file = arg.s("file");
    let from = mod_path(&p, &file)?;
    if !from.exists() {
        return fail("Файл мода не найден");
    }
    let name = file_name(&from);
    let to = if is_off(&name) { bare(&name).to_string() } else { format!("{name}.disabled") };
    let target = from.with_file_name(&to);
    if target.exists() {
        return fail("Такой мод уже есть в папке");
    }
    fs::rename(&from, &target).map_err(|e| held(e.into()))?;
    reconcile(&p);
    Ok(json!(format!("{}{to}", file.rfind('/').map(|n| &file[..=n]).unwrap_or(""))))
}

pub async fn delete(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("pid"))?;
    let full = mod_path(&p, &arg.s("file"))?;
    if full.exists() {
        fs::rename(&full, &full).map_err(|e| held(e.into()))?;
        if system::trash(&full).await.is_err() {
            erase(&full).map_err(|e| held(e.into()))?;
        }
    }
    reconcile(&p);
    Ok(json!(true))
}

pub fn ids_here(all: &[(ModFile, Info)]) -> HashSet<String> {
    all.iter().flat_map(|(_, i)| std::iter::once(&i.id).chain(&i.gives)).map(|x| x.to_lowercase()).collect()
}
