use crate::archive::{self, Zip};
use crate::base::*;
use crate::files::*;
use crate::loaders::loader_now;
use crate::mend::swap;
use crate::modpacks;
use crate::nbt::read_nbt_file;
use crate::net::{enc, move_file};
use crate::profiles::*;
use crate::rx;
use crate::system;
use crate::window::{ask_open, ask_save};
use crate::yard;
use base64::{engine::general_purpose::STANDARD, Engine};
use parking_lot::Mutex;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

fn shots_dir(p: &Profile) -> PathBuf {
    p.dir().join("screenshots")
}

fn is_shot(name: &str) -> bool {
    rx!(r"(?i)\.(png|jpe?g)$").is_match(name)
}

fn shot_path(arg: &Value) -> Res<(Profile, PathBuf)> {
    let p = need(&arg.s("id"))?;
    let name = base_name(&arg.s("file"));
    let target = shots_dir(&p).join(&name);
    if !is_shot(&name) || !target.exists() {
        return fail("Скриншот не найден");
    }
    Ok((p, target))
}

pub fn shots(id: &str) -> Res<Value> {
    let folder = shots_dir(&need(id)?);
    let mut all: Vec<(i64, Value)> = names(&folder).into_iter().filter(|n| is_shot(n)).map(|n| (mtime(&folder.join(&n)), n)).map(|(at, n)| (at, json!({ "url": file_url(&folder.join(&n)), "file": n, "at": at }))).collect();
    all.sort_by_key(|x| std::cmp::Reverse(x.0));
    Ok(Value::Array(all.into_iter().map(|x| x.1).collect()))
}

static THUMBS: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(Default::default);
static PAINTERS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(4);

pub async fn shot_thumb(arg: &Value) -> Res<Value> {
    let (_, target) = shot_path(arg)?;
    let key = format!("{}|{}", target.display(), mtime(&target));
    if let Some(url) = THUMBS.lock().get(&key) {
        return Ok(json!(url));
    }
    let _turn = PAINTERS.acquire().await;
    let url = blocking(move || {
        let Ok(picture) = image::ImageReader::open(&target)?.with_guessed_format()?.decode() else { return Ok(String::new()) };
        let small = if picture.width() > 380 { picture.thumbnail(380, 760) } else { picture };
        Ok(format!("data:image/jpeg;base64,{}", STANDARD.encode(crate::skins::jpeg(&small, 82)?)))
    })
    .await?;
    let mut thumbs = THUMBS.lock();
    if thumbs.len() > 600 {
        thumbs.clear();
    }
    thumbs.insert(key, url.clone());
    Ok(json!(url))
}

pub fn shot_open(arg: &Value) -> Res<Value> {
    system::open_path(&shot_path(arg)?.1)?;
    Ok(json!(true))
}

pub async fn shot_delete(arg: &Value) -> Res<Value> {
    system::trash(&shot_path(arg)?.1).await?;
    Ok(json!(true))
}

pub fn shot_folder(id: &str) -> Res<Value> {
    let folder = shots_dir(&need(id)?);
    fs::create_dir_all(&folder)?;
    system::open_path(&folder)?;
    Ok(json!(true))
}

pub fn shot_cover(arg: &Value) -> Res<Value> {
    let (p, target) = shot_path(arg)?;
    put_cover(&p, &target)?;
    Ok(state())
}

fn world_folder(world: &str) -> String {
    let name = enc(world);
    if name.len() > 200 {
        format!("w-{}", sha1_hex(world.as_bytes()))
    } else {
        name
    }
}

pub fn world_backup_root(id: &str, world: &str) -> PathBuf {
    ROOT.join("world-backups").join(id).join(world_folder(world))
}

const KEEP_AUTO: usize = 5;

#[derive(Clone)]
pub struct Copy {
    pub id: String,
    pub world: String,
    pub created: String,
    pub automatic: bool,
    pub after: bool,
    pub deleted: bool,
}

impl Copy {
    fn show(&self) -> Value {
        json!({ "id": self.id, "world": self.world, "createdAt": self.created, "automatic": self.automatic, "after": self.after, "deleted": self.deleted })
    }
}

pub fn world_backups(folder: &Path) -> Vec<Copy> {
    let mut out: Vec<Copy> = folders(folder)
        .into_iter()
        .filter_map(|id| {
            let info = read_json(&folder.join(&id).join("info.json"))?;
            folder.join(&id).join("data").exists().then(|| Copy { id, world: info.s("name"), created: info.s("createdAt"), automatic: info.b("automatic"), after: info.b("after"), deleted: info.b("deleted") })
        })
        .collect();
    out.sort_by(|a, b| b.created.cmp(&a.created));
    out
}

fn about_world(root: &Path) -> (String, String) {
    let Ok(level) = read_nbt_file(&root.join("level.dat")) else { return Default::default() };
    let data = level.get("Data");
    let title = data.get("LevelName").text();
    (cut(rx!(r"§.").replace_all(&title, "").trim(), 80), cut(&data.get("Version").get("Name").text(), 40))
}

pub async fn worlds(id: &str) -> Res<Value> {
    let p = need(id)?;
    blocking(move || {
        let (saves, own) = (p.dir().join("saves"), ROOT.join("world-backups").join(&p.id));
        let show = |all: &[Copy]| all.iter().map(Copy::show).collect::<Vec<_>>();
        let mut list = Vec::new();
        let mut known = HashSet::new();
        for name in folders(&saves).into_iter().filter(|n| !n.starts_with(".osy-")) {
            let root = saves.join(&name);
            let level = root.join("level.dat");
            let (title, mc) = about_world(&root);
            let at = if level.exists() { mtime(&level) } else { mtime(&root) };
            known.insert(world_folder(&name).to_lowercase());
            list.push(json!({ "title": title, "mc": mc, "modifiedAt": iso(at), "backups": show(&world_backups(&world_backup_root(&p.id, &name))), "name": name }));
        }
        for folder in names(&own) {
            if known.contains(&folder.to_lowercase()) {
                continue;
            }
            let backups = world_backups(&own.join(&folder));
            let Some(first) = backups.first() else { continue };
            if !first.world.is_empty() && world_folder(&first.world) == folder {
                let (title, mc) = about_world(&own.join(&folder).join(&first.id).join("data"));
                list.push(json!({ "name": first.world, "title": title, "mc": mc, "modifiedAt": first.created, "backups": show(&backups), "gone": true }));
            }
        }
        Ok(Value::Array(list))
    })
    .await
}

pub async fn copy_world(p: &Profile, name: &str, about: Value, halt: Option<Halt>) -> Res<String> {
    let root = world_backup_root(&p.id, name);
    let id = format!("{}-{}", now(), random_hex(3));
    let target = root.join(&id);
    fs::create_dir_all(&target)?;
    let from = p.dir().join("saves").join(name);
    let done = match &halt {
        Some(halt) => copy_tree_until(&from, &target.join("data"), halt.clone()).await,
        None => copy_tree(&from, &target.join("data")).await,
    };
    if let Err(error) = done {
        remove(&target);
        return Err(error);
    }
    if halt.map(|h| h()).unwrap_or(false) {
        remove(&target);
        let _ = fs::remove_dir(&root);
        return Ok(String::new());
    }
    let mut info = json!({ "name": name, "createdAt": iso_now() });
    for (key, value) in about.as_object().into_iter().flatten() {
        info[key] = value.clone();
    }
    fs::write(target.join("info.json"), info.to_string())?;
    Ok(id)
}

fn world_name(world: &str) -> bool {
    !world.is_empty() && world != "." && world != ".." && base_name(world) == world
}

pub async fn world_backup(arg: &Value) -> Res<Value> {
    let name = arg.s("world");
    let p = prof(&arg.s("id")).filter(|p| world_name(&name) && p.dir().join("saves").join(&name).exists()).ok_or_else(|| Fail::new("Мир не найден"))?;
    with_files("Создаю резервную копию…", "Закройте Minecraft перед копированием мира", async {
        need_room(&p.dir().join("saves").join(&name)).await?;
        Ok(json!({ "id": copy_world(&p, &name, json!({}), None).await? }))
    })
    .await
}

fn copy_id(id: &str) -> bool {
    rx!(r"^[A-Za-z0-9_-]{1,100}$").is_match(id)
}

pub async fn world_backup_delete(arg: &Value) -> Res<Value> {
    let (name, id) = (arg.s("world"), arg.s("backupId"));
    let p = prof(&arg.s("id")).filter(|_| !name.is_empty() && copy_id(&id)).ok_or_else(|| Fail::new("Некорректный мир или копия"))?;
    let root = world_backup_root(&p.id, &name);
    let target = root.join(&id);
    if !target.join("info.json").exists() {
        return fail("Копия мира не найдена");
    }
    with_files("", "", erase_later(target)).await?;
    let _ = fs::remove_dir(root);
    Ok(json!(true))
}

pub async fn world_restore(arg: &Value) -> Res<Value> {
    let (name, id) = (arg.s("world"), arg.s("backupId"));
    let p = prof(&arg.s("id")).filter(|_| world_name(&name) && copy_id(&id)).ok_or_else(|| Fail::new("Некорректный мир или копия"))?;
    with_files("Восстанавливаю из копии…", "Закройте Minecraft перед восстановлением мира", async {
        let source = world_backup_root(&p.id, &name).join(&id).join("data");
        if !source.exists() {
            return fail("Копия мира не найдена");
        }
        let saves = p.dir().join("saves");
        let dest = saves.join(&name);
        need_room(&source).await?;
        need_room(&dest).await?;
        fs::create_dir_all(&saves)?;
        let staged = saves.join(format!(".osy-restore-{}", random_hex(5)));
        let previous = saves.join(format!(".osy-previous-{}", random_hex(5)));
        let work = async {
            copy_tree(&source, &staged).await?;
            if dest.exists() {
                copy_world(&p, &name, json!({ "automatic": true }), None).await?;
            }
            swap(&staged, &dest, &previous, || Ok(())).await
        };
        if let Err(error) = work.await {
            remove(&staged);
            return Err(error);
        }
        let root = world_backup_root(&p.id, &name);
        for old in world_backups(&root).into_iter().filter(|b| b.automatic && !b.after).skip(KEEP_AUTO) {
            let _ = erase_later(root.join(old.id)).await;
        }
        Ok(json!({ "restored": id }))
    })
    .await
}

pub fn worlds_open(id: &str) -> Res<Value> {
    let saves = need(id)?.dir().join("saves");
    fs::create_dir_all(&saves)?;
    system::open_path(&saves)?;
    Ok(json!(""))
}

fn backup_root(id: &str) -> PathBuf {
    ROOT.join("backups").join(id)
}

fn backup_stamp() -> String {
    format!("{}-{}", iso_now().replace([':', '.'], "-"), random_hex(3))
}

fn about_copy(p: &Profile, automatic: bool) -> Value {
    let mut out = json!({ "name": p.name, "mc": p.mc, "type": p.kind, "loader": p.loader, "createdAt": iso_now() });
    if !p.loader_version.is_empty() {
        out["loaderVersion"] = json!(p.loader_version);
    }
    if automatic {
        out["automatic"] = json!(true);
    }
    out
}

pub async fn create_backup(p: &Profile, automatic: bool) -> Res<String> {
    let source = p.dir();
    if !source.exists() {
        return fail("Папка сборки не найдена");
    }
    need_room(&source).await?;
    let id = backup_stamp();
    let folder = backup_root(&p.id).join(&id);
    fs::create_dir_all(&folder)?;
    let work = async {
        copy_tree(&source, &folder.join("data")).await?;
        yard::copy(&yard::file(&p.id), &folder.join("yard.json"));
        write_json(&folder.join("info.json"), &about_copy(p, automatic))
    };
    if let Err(error) = work.await {
        remove(&folder);
        return Err(error);
    }
    Ok(id)
}

pub async fn backup_create(id: &str) -> Res<Value> {
    let p = need(id)?;
    let made = with_files("Создаю резервную копию…", "Сначала закройте Minecraft, чтобы копия мира была целой", create_backup(&p, false)).await?;
    Ok(json!({ "id": made, "name": p.name }))
}

fn safe_meta(value: &Value) -> Res<Profile> {
    let x = &value["profile"];
    if value["format"] != "osy-profile" || value["schema"] != 1 || !x.is_object() {
        return fail("Архив не является профилем OsyLauncher");
    }
    let (name, mc) = (cut(x.s("name").trim(), 80), x.s("mc"));
    let loader = if x.has("loader") { x.s("loader") } else { "vanilla".into() };
    if name.is_empty() || !is_mc(&mc) || !LOADERS.contains(&loader.as_str()) {
        return fail("В архиве некорректные сведения о сборке");
    }
    let mut p = Profile { name, mc, kind: kind_of(&x.s("type")), loader, ..Default::default() };
    if !p.vanilla() && rx!(r"^[A-Za-z0-9.+_-]{1,60}$").is_match(&x.s("loaderVersion")) {
        p.loader_version = x.s("loaderVersion");
    }
    if BIOMES.contains(&x.s("biome").as_str()) {
        p.biome = x.s("biome");
        p.world_off = x.b("worldOff");
    }
    if is_id(&x.s("pack")) {
        p.pack = x.s("pack");
    }
    p.settings = own_settings(&safe_settings(&x["settings"]));
    Ok(p)
}

fn safe_settings(s: &Value) -> Value {
    let mut out = Map::new();
    for (key, low, high) in [("ram", 1, 64), ("width", 640, 7680), ("height", 360, 4320)] {
        if s[key].as_i64().map(|n| (low..=high).contains(&n)).unwrap_or(false) {
            out.insert(key.into(), s[key].clone());
        }
    }
    for key in ["fullscreen", "autoRam"] {
        if s[key].is_boolean() {
            out.insert(key.into(), s[key].clone());
        }
    }
    let args: Vec<String> = s
        .s("jvmArgs")
        .split_whitespace()
        .filter(|a| rx!(r"(?i)^(?:-X(?:mn|ss)\d+[kmg]?|-XX:[+-][A-Za-z0-9_]+|-XX:[A-Za-z0-9_]+=[A-Za-z0-9_.%]+|-D[A-Za-z0-9_.]+=[A-Za-z0-9_.,+-]*)$").is_match(a) && !a.to_lowercase().starts_with("-xx:on"))
        .map(String::from)
        .collect();
    if !args.is_empty() {
        out.insert("jvmArgs".into(), json!(cut(&args.join(" "), 500)));
    }
    Value::Object(out)
}

fn skipped(rel: &str, want: &Value) -> bool {
    let low = rel.to_lowercase();
    let under = |list: &[&str]| list.iter().any(|x| low.starts_with(x));
    if low.ends_with(".osy-part") || low.ends_with(".tmp") || low.ends_with(".osy-old") || low.starts_with(".osy-mod-history/") {
        return true;
    }
    if !want.b("worlds") && under(&["saves/", "world-backups/", "backups/"]) || !want.b("shots") && under(&["screenshots/"]) {
        return true;
    }
    !want.b("logs") && (under(&["logs/", "crash-reports/", "debug/", "hs_err_pid"]) || !low.contains('/') && low.ends_with(".log"))
}

fn pack_zip(p: &Profile, want: &Value, dest: &Path) -> Res<()> {
    let zipped = |e: zip::result::ZipError| Fail::new(e.to_string());
    let mut zip = zip::ZipWriter::new(std::io::BufWriter::new(fs::File::create(dest)?));
    let usual = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated).compression_level(Some(6));
    let about = p.write();
    let version = if p.loader_version.is_empty() { loader_now(p) } else { p.loader_version.clone() };
    let mut meta = json!({ "name": p.name, "mc": p.mc, "type": p.kind, "loader": p.loader });
    if !version.is_empty() {
        meta["loaderVersion"] = json!(version);
    }
    for key in ["settings", "biome", "worldOff", "pack"] {
        if about.has(key) {
            meta[key] = about[key].clone();
        }
    }
    zip.start_file("osy-profile.json", usual).map_err(zipped)?;
    zip.write_all(serde_json::to_string_pretty(&json!({ "format": "osy-profile", "schema": 1, "profile": meta, "exportedAt": iso_now() }))?.as_bytes())?;
    if want.b("worlds") {
        if let Ok(land) = fs::read(yard::file(&p.id)) {
            zip.start_file("osy-yard.json", usual).map_err(zipped)?;
            zip.write_all(&land)?;
        }
    }
    let source = p.dir();
    let mut told = 0;
    for (n, rel) in walk(&source).into_iter().filter(|r| !skipped(r, want)).enumerate() {
        let file = local_path(&source, &rel);
        let Ok(meta) = fs::metadata(&file) else { continue };
        let Ok(mut input) = fs::File::open(&file) else { continue };
        zip.start_file(format!("instance/{rel}"), usual.large_file(meta.len() > 0xf000_0000)).map_err(zipped)?;
        std::io::copy(&mut input, &mut zip)?;
        if now() - told > 200 {
            told = now();
            progress(-1, &format!("Добавляю файлы в архив: {}", n + 1));
        }
    }
    zip.finish().map_err(zipped)?.flush()?;
    Ok(())
}

pub async fn export(arg: &Value) -> Res<Value> {
    let (id, want) = if arg.is_string() { (text_of(arg), json!({ "worlds": true, "shots": true, "logs": true })) } else { (arg.s("id"), arg.clone()) };
    let p = need(&id)?;
    let busy = "Сначала закройте Minecraft, чтобы архив был целым";
    game_idle(busy)?;
    let source = p.dir();
    if !source.exists() {
        return fail("Папка сборки не найдена");
    }
    let label = say("Профиль OsyLauncher", "Профіль OsyLauncher", "OsyLauncher profile");
    let name = rx!(r#"[\\/:*?"<>|]"#).replace_all(&p.name, "_").into_owned();
    let Some(file) = ask_save(label, &format!("{name}.osyprofile.zip"), "OsyLauncher profile", &["zip"]).await else { return Ok(Value::Null) };
    with_files("", busy, async {
        need_room_in(&source, file.parent().unwrap_or(&file), 1.0).await?;
        progress(-1, "Создаю архив сборки…");
        let temp = with_tail(&file, ".tmp");
        let to = temp.clone();
        let done = blocking(move || pack_zip(&p, &want, &to)).await.and_then(|_| {
            erase(&file)?;
            fs::rename(&temp, &file)?;
            Ok(())
        });
        progress_off();
        if let Err(error) = done {
            remove(&temp);
            return Err(error);
        }
        Ok(json!({ "file": file_name(&file) }))
    })
    .await
}

enum Kind {
    Osy,
    Modrinth,
    Prism(String),
    Curse,
    World,
    Strange,
}

fn kind_of_archive(file: &Path) -> Kind {
    let Ok(zip) = Zip::open(file) else { return Kind::Strange };
    let near = |name: &str| zip.names.iter().find(|n| *n == name || n.split('/').count() == 2 && n.ends_with(&format!("/{name}"))).cloned();
    if zip.has("osy-profile.json") {
        Kind::Osy
    } else if zip.has("modrinth.index.json") {
        Kind::Modrinth
    } else if let Some(found) = near("mmc-pack.json") {
        Kind::Prism(found)
    } else if zip.has("manifest.json") && zip.names.iter().any(|n| n.starts_with("overrides/") || n == "modlist.html") {
        Kind::Curse
    } else if zip.names.iter().any(|n| n == "level.dat" || n.ends_with("/level.dat")) {
        Kind::World
    } else {
        Kind::Strange
    }
}

const UNFIT: &str = "Этот архив не подходит. Открываются сборки OsyLauncher, Modrinth, Prism Launcher и MultiMC.";

fn prism_meta(root: &Path) -> Value {
    let parts = read_json(&root.join("mmc-pack.json")).unwrap_or_default().list("components");
    let mc = parts.iter().find(|c| c["uid"] == "net.minecraft").map(|c| c.s("version")).unwrap_or_default();
    let loader = parts.iter().find_map(|c| {
        let name = match c.s("uid").as_str() {
            "net.fabricmc.fabric-loader" => "fabric",
            "org.quiltmc.quilt-loader" => "quilt",
            "net.minecraftforge" => "forge",
            "net.neoforged" => "neoforge",
            _ => return None,
        };
        Some((name, c["version"].clone()))
    });
    let text = read_text(&root.join("instance.cfg")).unwrap_or_default();
    let value = |key: &str| text.lines().find_map(|l| l.strip_prefix(&format!("{key}="))).map(|v| v.trim().trim_matches('"').to_string()).unwrap_or_default();
    let ram = (value("MaxMemAlloc").parse::<f64>().unwrap_or(0.0) / 1024.0).round() as i64;
    let name = value("name");
    let mut out = json!({ "name": if name.is_empty() { format!("Minecraft {mc}") } else { name }, "mc": mc, "type": if rx!(r"^\d+(\.\d+)+$").is_match(&mc) { "release" } else { "snapshot" }, "loader": "vanilla" });
    if let Some((name, version)) = loader {
        out["loader"] = json!(name);
        out["loaderVersion"] = version;
    }
    if value("OverrideMemory") == "true" && ram >= 1 {
        out["settings"] = json!({ "ram": ram.min(64) });
    }
    json!({ "format": "osy-profile", "schema": 1, "profile": out })
}

pub async fn import(arg: &Value) -> Res<Value> {
    game_idle("")?;
    let given = text_of(arg);
    let zip = if given.is_empty() {
        match ask_open(say("Профиль OsyLauncher", "Профіль OsyLauncher", "OsyLauncher profile"), "OsyLauncher profile", &["zip", "mrpack"]).await {
            Some(file) => file,
            None => return Ok(Value::Null),
        }
    } else {
        let file = PathBuf::from(&given);
        if !file.is_absolute() || !matches!(ext_of(&file).as_str(), "zip" | "mrpack") || !file.exists() {
            return fail(UNFIT);
        }
        file
    };
    if fs::metadata(&zip)?.len() > 8 * 1024 * 1024 * 1024 {
        return fail("Архив больше 8 ГБ");
    }
    if ext_of(&zip) == "mrpack" {
        return modpacks::install_file(zip).await;
    }
    let from = zip.clone();
    let (needed, prism) = match blocking(move || Ok(kind_of_archive(&from))).await? {
        Kind::Modrinth => return modpacks::install_file(zip).await,
        Kind::Osy => ("osy-profile.json".to_string(), false),
        Kind::Prism(name) => (name, true),
        Kind::Curse => return fail("Это сборка CurseForge. Её моды лаунчер скачать не может. Поищите такую же среди готовых сборок Modrinth."),
        Kind::World => return fail("Это мир, а не сборка. Откройте «Миры» нужной сборки и нажмите «Добавить из архива»."),
        Kind::Strange => return fail(UNFIT),
    };
    let (from, name) = (zip.clone(), needed.clone());
    blocking(move || archive::inspect(&from, &name)).await?;
    let root = ROOT.join("imports").join(random_hex(8));
    fs::create_dir_all(&root)?;
    progress(-1, "Импортирую сборку…");
    let work = async {
        let (from, to) = (zip.clone(), root.clone());
        blocking(move || archive::unpack(&from, &to)).await?;
        let home = needed.rsplit_once('/').map(|(folder, _)| local_path(&root, folder)).unwrap_or_else(|| root.clone());
        let mut p = safe_meta(&if prism { prism_meta(&home) } else { read_json(&root.join("osy-profile.json")).unwrap_or_default() })?;
        let instance = if prism { [".minecraft", "minecraft"].iter().map(|n| home.join(n)).find(|f| f.exists()).unwrap_or_default() } else { root.join("instance") };
        if !prism && !instance.exists() {
            fs::create_dir_all(instance.join("mods"))?;
        }
        if !instance.is_dir() {
            return fail("В архиве нет файлов сборки");
        }
        p.id = format!("i{}{}", stamp36(), random_hex(3));
        fs::create_dir_all(p.dir().parent().unwrap())?;
        move_file(&instance, &p.dir()).await?;
        let land = yard::copy(&root.join("osy-yard.json"), &yard::file(&p.id));
        let shown = p.write();
        edit(|c| c.profiles.push(p));
        save();
        Ok(json!({ "profile": shown, "folder": file_name(&zip), "yard": land }))
    };
    let done = work.await;
    progress_off();
    remove(&root);
    done
}

#[derive(Clone)]
struct Backup {
    id: String,
    created: String,
    automatic: bool,
    info: Value,
}

fn backups_of(p: &Profile) -> Vec<Backup> {
    let root = backup_root(&p.id);
    let mut out: Vec<Backup> = folders(&root)
        .into_iter()
        .filter_map(|id| {
            let info = read_json(&root.join(&id).join("info.json"))?;
            root.join(&id).join("data").exists().then(|| Backup { id, created: info.s("createdAt"), automatic: info.b("automatic"), info })
        })
        .collect();
    out.sort_by(|a, b| b.created.cmp(&a.created));
    out
}

pub fn backup_list(id: &str) -> Res<Value> {
    let p = need(id)?;
    let or = |text: String, usual: &str| if text.is_empty() { usual.to_string() } else { text };
    Ok(Value::Array(
        backups_of(&p)
            .iter()
            .map(|b| json!({ "id": b.id, "createdAt": b.created, "name": or(b.info.s("name"), &p.name), "mc": or(b.info.s("mc"), &p.mc), "loader": or(b.info.s("loader"), &p.loader), "automatic": b.automatic, "deleted": b.info.b("deleted") }))
            .collect(),
    ))
}

pub async fn backup_sizes(id: &str) -> Res<Value> {
    let p = need(id)?;
    let mut out = Map::new();
    for copy in backups_of(&p) {
        let size = measure(&backup_root(&p.id).join(&copy.id)).await;
        out.insert(copy.id, json!(size.bytes));
    }
    Ok(Value::Object(out))
}

const KEEP_OWN: usize = 2;

fn worlds_in(root: &Path) -> Vec<String> {
    folders(root).into_iter().filter(|n| !n.starts_with(".osy-")).map(|n| n.to_lowercase()).collect()
}

pub async fn trim_backups(p: &Profile, stay: &str) {
    let list = backups_of(p);
    let mut safe: HashSet<String> = worlds_in(&p.dir().join("saves")).into_iter().collect();
    let extra: HashSet<String> = list.iter().filter(|b| b.automatic).skip(KEEP_OWN).map(|b| b.id.clone()).collect();
    for copy in list {
        let folder = backup_root(&p.id).join(&copy.id);
        let worlds = worlds_in(&folder.join("data").join("saves"));
        if extra.contains(&copy.id) && copy.id != stay && worlds.iter().all(|n| safe.contains(n)) {
            let _ = erase_later(folder).await;
        } else {
            safe.extend(worlds);
        }
    }
}

async fn move_files(p: Profile, folder: PathBuf) -> Res<()> {
    if measure(&folder).await.files == 0 {
        return erase_later(folder).await;
    }
    let copy = backup_root(&p.id).join(backup_stamp());
    fs::create_dir_all(&copy)?;
    let mut about = about_copy(&p, false);
    about["deleted"] = json!(true);
    write_json(&copy.join("info.json"), &about)?;
    if let Err(error) = carry(&folder, &copy.join("data")).await {
        if measure(&folder).await.bytes >= measure(&copy.join("data")).await.bytes {
            remove(&copy);
        }
        return Err(error);
    }
    trim_backups(&p, "").await;
    Ok(())
}

pub async fn delete_files(id: &str) -> Res<Value> {
    let p = need(id)?;
    let folder = p.dir();
    if !inside(&folder, &ROOT.join("instances")) {
        return fail("Недопустимый путь сборки");
    }
    with_files("Удаляю файлы сборки…", "", move_files(p, folder)).await?;
    Ok(json!(true))
}

pub async fn backup_restore(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("id"))?;
    let id = arg.s("backupId");
    if !is_id(&id) {
        return fail("Некорректная резервная копия");
    }
    let folder = backup_root(&p.id).join(&id);
    let source = folder.join("data");
    if !source.exists() {
        return fail("Резервная копия не найдена");
    }
    with_files("Восстанавливаю из копии…", "", async {
        need_room(&source).await?;
        if p.dir().exists() {
            create_backup(&p, true).await?;
        }
        let homes = ROOT.join("instances");
        fs::create_dir_all(&homes)?;
        let restored = homes.join(format!(".restore-{}-{}", p.id, now()));
        let previous = homes.join(format!(".previous-{}-{}", p.id, now()));
        let was = read_json(&folder.join("info.json")).unwrap_or_default();
        let (mc, loader) = (was.s("mc"), was.s("loader"));
        let moved = p.friend.is_empty() && is_mc(&mc) && LOADERS.contains(&loader.as_str()) && (mc != p.mc || loader != p.loader);
        let back = || {
            if moved {
                edit_prof(&p.id, |x| {
                    if x.name == format!("Minecraft {}", x.mc) {
                        x.name = format!("Minecraft {mc}");
                    }
                    x.forget_loader();
                    x.mc = mc.clone();
                    x.loader = loader.clone();
                    x.kind = kind_of(&was.s("type"));
                    x.loader_version = was.s("loaderVersion");
                });
                save();
            }
            Ok(())
        };
        let work = async {
            copy_tree(&source, &restored).await?;
            swap(&restored, &p.dir(), &previous, back).await
        };
        if let Err(error) = work.await {
            remove(&restored);
            return Err(error);
        }
        let land = yard::copy(&folder.join("yard.json"), &yard::file(&p.id));
        trim_backups(&p, &id).await;
        Ok(json!({ "restored": id, "yard": land, "moved": moved }))
    })
    .await
}

pub async fn backup_delete(arg: &Value) -> Res<Value> {
    let id = arg.s("backupId");
    let p = prof(&arg.s("id")).filter(|_| is_id(&id)).ok_or_else(|| Fail::new("Некорректная резервная копия"))?;
    let target = backup_root(&p.id).join(&id);
    if !target.join("info.json").exists() {
        return fail("Резервная копия не найдена");
    }
    with_files("", "", erase_later(target)).await?;
    Ok(Value::Null)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strange_java_words_are_dropped() {
        let s = safe_settings(&json!({ "ram": 999, "width": 900, "jvmArgs": "-Xss2m -javaagent:evil.jar -XX:OnOutOfMemoryError=calc -XX:+UseZGC -Da.b=1" }));
        assert_eq!(s["jvmArgs"], "-Xss2m -XX:+UseZGC -Da.b=1");
        assert!(s["ram"].is_null());
        assert_eq!(s["width"], 900);
    }

    #[test]
    fn export_leaves_out() {
        let want = json!({ "worlds": false, "shots": true, "logs": false });
        assert!(skipped("saves/New World/level.dat", &want));
        assert!(!skipped("screenshots/a.png", &want));
        assert!(skipped("logs/latest.log", &want));
        assert!(skipped(".osy-mod-history/a.jar", &want));
        assert!(!skipped("mods/a.jar", &want));
    }
}
