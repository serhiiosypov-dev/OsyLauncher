use crate::base::*;
use crate::files::*;
use crate::discord;
use crate::loaders;
use crate::memory::MORE;
use crate::rx;
use crate::window::ask_open;
use crate::yard;
use base64::{engine::general_purpose::STANDARD, Engine};
use chrono::{Datelike, Days, NaiveTime, TimeZone};
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use std::time::Duration;

pub fn is_mc(name: &str) -> bool {
    rx!(r"^[A-Za-z0-9](?:[A-Za-z0-9._ -]{0,38}[A-Za-z0-9])?$").is_match(name) && name.bytes().any(|b| b.is_ascii_digit())
}

pub const BIOMES: [&str; 9] = ["plains", "taiga", "cherry", "desert", "badlands", "snow", "ocean", "nether", "end"];
pub const TYPES: [&str; 4] = ["release", "snapshot", "old_beta", "old_alpha"];

pub fn kind_of(value: &str) -> String {
    if TYPES.contains(&value) { value } else { "release" }.into()
}

fn build_name(value: &str) -> Res<String> {
    let name = value.trim();
    if name.is_empty() || name.chars().count() > 80 || name.chars().any(|c| c.is_control()) {
        return fail("Введите название сборки длиной до 80 символов");
    }
    Ok(name.into())
}

fn day_key(at: i64) -> String {
    local(at).format("%Y-%m-%d").to_string()
}

pub fn add_play_time(mut from: i64, to: i64) {
    let mut log = with(|c| c.get("playLog")).as_object().cloned().unwrap_or_default();
    while from < to {
        let day = local(from).date_naive().checked_add_days(Days::new(1)).unwrap_or_default();
        let next = chrono::Local.from_local_datetime(&day.and_time(NaiveTime::MIN)).earliest().map(|d| d.timestamp_millis()).unwrap_or(from + 86_400_000).max(from + 1);
        let end = to.min(next);
        let key = day_key(from);
        let was = log.get(&key).and_then(Value::as_i64).unwrap_or(0);
        log.insert(key, json!(was + ((end - from) as f64 / 1000.0).round() as i64));
        from = end;
    }
    let mut keys: Vec<String> = log.keys().cloned().collect();
    keys.sort();
    let keep: Map<String, Value> = keys.iter().skip(keys.len().saturating_sub(370)).map(|k| (k.clone(), log[k].clone())).collect();
    edit(|c| c.set("playLog", Value::Object(keep)));
}

pub fn cover_path(p: &Profile) -> Option<PathBuf> {
    if p.cover.is_empty() {
        return None;
    }
    let cover = ROOT.join(&p.cover);
    inside(&cover, &ROOT.join("profile-covers")).then_some(cover)
}

pub fn file_url(file: &Path) -> String {
    let rel = file.strip_prefix(&*ROOT).unwrap_or(file).to_string_lossy().replace('\\', "/");
    format!("http://osyfile.localhost/{}", rel.split('/').map(crate::net::enc).collect::<Vec<_>>().join("/"))
}

fn cover_url(p: &Profile) -> String {
    cover_path(p).filter(|c| c.exists()).map(|c| file_url(&c)).unwrap_or_default()
}

pub static AVATAR: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("avatar.png"));
pub static SKINDIR: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("skins"));
pub static BANNER: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("profile-banner.jpg"));
pub static LOOKS: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("looks"));
pub static WORN: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("player-skins"));

pub fn data_url(file: &Path, kind: &str) -> String {
    fs::read(file).map(|b| format!("data:image/{kind};base64,{}", STANDARD.encode(b))).unwrap_or_default()
}

pub fn look_key() -> String {
    account().map(|a| a.key()).unwrap_or_else(|| "none".into())
}

fn worn_file(kind: &str, key: &str) -> PathBuf {
    WORN.join(format!("{}-{kind}.png", &sha1_hex(key.as_bytes())[..16]))
}

pub fn skin_of_key(key: &str) -> PathBuf {
    worn_file("skin", key)
}

pub fn skin_file() -> PathBuf {
    worn_file("skin", &look_key())
}

pub fn cape_file() -> PathBuf {
    worn_file("cape", &look_key())
}

pub fn skin_variant() -> &'static str {
    let key = look_key();
    if with(|c| c.get("skinVariants")).s(&key) == "slim" {
        "slim"
    } else {
        "classic"
    }
}

pub fn set_variant(key: &str, variant: &str) {
    edit(|c| {
        let mut all = c.get("skinVariants").as_object().cloned().unwrap_or_default();
        all.insert(key.into(), json!(if variant == "slim" { "slim" } else { "classic" }));
        c.set("skinVariants", Value::Object(all));
    });
}

fn share_skin(skin: &Path, cape: &Path, variant: &str, to: &str) {
    let target = worn_file("skin", to);
    if !skin.exists() || target.exists() {
        return;
    }
    let _ = fs::create_dir_all(&*WORN);
    let _ = fs::copy(skin, &target);
    if cape.exists() {
        let _ = fs::copy(cape, worn_file("cape", to));
    }
    set_variant(to, variant);
}

pub fn keep_skin(key: &str) {
    let variant = with(|c| c.get("skinVariants")).s("none");
    share_skin(&worn_file("skin", "none"), &worn_file("cape", "none"), &variant, key);
}

pub fn start() {
    if with(|c| c.get("skinVariants")).is_null() {
        let variant = with(|c| c.get("skinVariant"));
        edit(|c| c.set("skinVariants", json!({})));
        let mut keys: Vec<String> = with(|c| c.accounts.iter().map(Account::key).collect());
        keys.push("none".into());
        for key in keys {
            share_skin(&ROOT.join("player-skin.png"), &ROOT.join("player-cape.png"), variant.as_str().unwrap_or("classic"), &key);
        }
        edit(|c| c.set("skinVariant", Value::Null));
        save();
    }
    if with(|c| c.get("settingsV")).as_i64().unwrap_or(0) < 2 {
        for p in profiles().into_iter().filter(|p| !p.settings.is_empty()) {
            let mut own = p.settings.clone();
            if text_of(own.get("jvmArgs").unwrap_or(&Value::Null)).is_empty() {
                own.shift_remove("jvmArgs");
            }
            if own.get("ram").and_then(Value::as_i64) == Some(settings().ram) {
                own.shift_remove("ram");
            }
            let own = own_settings(&Value::Object(own));
            edit_prof(&p.id, |p| p.settings = own);
        }
        edit(|c| c.set("settingsV", json!(2)));
        save();
    }
}

fn look_of(key: &str) -> Option<(String, String)> {
    let look = with(|c| c.get("looks"))[key].clone();
    let file = look.s("file");
    if !rx!(r"^[0-9a-f]{16}\.png$").is_match(&file) {
        return None;
    }
    let skin = data_url(&LOOKS.join(file), "png");
    (!skin.is_empty()).then(|| (skin, if look.s("variant") == "slim" { "slim".into() } else { "classic".into() }))
}

pub fn state() -> Value {
    let list: Vec<Value> = profiles()
        .iter()
        .map(|p| {
            let mut out = p.write();
            out["coverUrl"] = json!(cover_url(p));
            out["loaderNow"] = json!(loaders::loader_now(p));
            out
        })
        .collect();
    let config = with(|c| c.clone());
    let me = config.account.as_ref().map(Account::key);
    let accounts: Vec<Value> = config
        .accounts
        .iter()
        .map(|a| {
            let key = a.key();
            let active = me.as_deref() == Some(&key);
            let skin = if active { String::new() } else { look_of(&key).map(|l| l.0).unwrap_or_else(|| data_url(&skin_of_key(&key), "png")) };
            json!({ "key": key, "type": a.kind, "name": a.name, "active": active, "skin": skin })
        })
        .collect();
    json!({
        "profiles": list, "s": config.s.write(), "root": show_path(&ROOT), "lastProfileId": if config.last_profile.is_empty() { Value::Null } else { json!(config.last_profile) },
        "gamePresence": LIVE.presence.lock().clone(), "games": LIVE.game_ids(), "cards": config.extra.get("cards").cloned().unwrap_or(json!([])),
        "onboardingComplete": config.onboarded, "tokenProtection": true, "version": VERSION,
        "account": config.account.as_ref().map(|a| json!({ "type": a.kind, "name": a.name, "uuid": a.uuid })),
        "accounts": accounts, "totalRam": total_ram(), "avatar": data_url(&AVATAR, "png"),
        "skin": data_url(&skin_file(), "png"), "skinVariant": skin_variant(), "skinInGame": config.extra.get("skinInGame") != Some(&json!(false)),
        "look": look_of(&look_key()).map(|(skin, variant)| json!({ "skin": skin, "variant": variant })),
        "banner": data_url(&BANNER, "jpeg"), "playLog": config.extra.get("playLog").cloned().unwrap_or(json!({})),
        "discord": discord::ready(), "servers": config.extra.get("servers").filter(|s| s.is_array()).cloned().unwrap_or(json!([])),
    })
}

pub async fn add(input: &Value) -> Res<Value> {
    let name = build_name(&input.s("name"))?;
    let mc = input.s("mc").trim().to_string();
    let loader = if input.has("loader") { input.s("loader") } else { "vanilla".into() };
    if !is_mc(&mc) {
        return fail("Некорректная версия Minecraft");
    }
    if !LOADERS.contains(&loader.as_str()) {
        return fail("Некорректный загрузчик модов");
    }
    loaders::refuse(&mc, &loader)?;
    if tokio::time::timeout(Duration::from_secs(7), loaders::fits(&mc, &loader)).await == Ok(Some(false)) {
        return Err(loaders::absent(&mc, &loader));
    }
    let p = Profile { id: stamp36(), name, mc, kind: kind_of(&input.s("type")), loader, ..Default::default() };
    fs::create_dir_all(p.dir().join("mods"))?;
    edit(|c| c.profiles.push(p));
    save();
    Ok(state())
}

pub async fn loaders_for(mc: &str) -> Value {
    if !is_mc(mc) {
        return json!({});
    }
    let (a, b, c, d) = tokio::join!(loaders::fits(mc, "fabric"), loaders::fits(mc, "forge"), loaders::fits(mc, "neoforge"), loaders::fits(mc, "quilt"));
    json!({ "fabric": a, "forge": b, "neoforge": c, "quilt": d })
}

pub fn rename(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("id"))?;
    let name = build_name(&arg.s("name"))?;
    edit_prof(&p.id, |p| p.name = name);
    save();
    Ok(state())
}

pub async fn duplicate(id: String) -> Res<Value> {
    with_files("Копирую сборку…", "", async {
        let p = need(&id)?;
        let mut copy = p.clone();
        copy.id = format!("d{}{}", stamp36(), random_hex(3));
        copy.name = format!("{} ({})", cut(&p.name, 72), say("копия", "копія", "copy"));
        copy.last_played.clear();
        copy.play_seconds = 0;
        copy.launches = 0;
        copy.friend.clear();
        copy.friend_id.clear();
        copy.friend_build.clear();
        copy.synced_at = 0;
        copy.shared = false;
        copy.cover.clear();
        let to = copy.dir();
        fs::create_dir_all(to.parent().unwrap())?;
        let work = async {
            need_room(&p.dir()).await?;
            if p.dir().exists() {
                copy_tree(&p.dir(), &to).await?;
            } else {
                fs::create_dir_all(to.join("mods"))?;
            }
            if let Some(cover) = cover_path(&p).filter(|c| c.exists()) {
                let name = format!("{}.{}", copy.id, cover.extension().map(|e| e.to_string_lossy().into_owned()).unwrap_or_default());
                fs::copy(&cover, ROOT.join("profile-covers").join(&name))?;
                return Ok::<String, Fail>(format!("profile-covers\\{name}"));
            }
            Ok(String::new())
        };
        match work.await {
            Ok(cover) => copy.cover = cover,
            Err(error) => {
                remove(&to);
                return Err(error);
            }
        }
        let land = yard::copy(&yard::file(&p.id), &yard::file(&copy.id));
        let fresh = copy.id.clone();
        edit(|c| {
            let at = c.profiles.iter().position(|x| x.id == p.id).map(|i| i + 1).unwrap_or(c.profiles.len());
            c.profiles.insert(at, copy);
        });
        save();
        Ok(json!({ "state": state(), "profileId": fresh, "yard": land }))
    })
    .await
}

pub fn reorder(arg: &Value) -> Res<Value> {
    let (id, step) = (arg.s("id"), arg.i("direction"));
    let moved = edit(|c| {
        let from = c.profiles.iter().position(|p| p.id == id)?;
        if step != 1 && step != -1 {
            return None;
        }
        let to = (from as i64 + step).clamp(0, c.profiles.len() as i64 - 1) as usize;
        let item = c.profiles.remove(from);
        c.profiles.insert(to, item);
        Some(from != to)
    });
    match moved {
        None => return fail("Не удалось изменить порядок сборок"),
        Some(true) => save(),
        _ => {}
    }
    Ok(state())
}

pub const PICTURES: [&str; 4] = ["png", "jpg", "jpeg", "webp"];

pub fn pictures() -> &'static str {
    say("Изображения", "Зображення", "Images")
}

pub fn ext_of(file: &Path) -> String {
    file.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}

pub fn put_cover(p: &Profile, from: &Path) -> Res<()> {
    let folder = ROOT.join("profile-covers");
    fs::create_dir_all(&folder)?;
    let name = format!("{}-{}.{}", p.id, stamp36(), ext_of(from));
    let temp = folder.join(format!("{name}.tmp"));
    fs::copy(from, &temp)?;
    fs::rename(&temp, folder.join(&name))?;
    if let Some(old) = cover_path(p) {
        remove(&old);
    }
    edit_prof(&p.id, |p| p.cover = format!("profile-covers\\{name}"));
    save();
    Ok(())
}

pub async fn cover_set(id: &str) -> Res<Value> {
    let p = need(id)?;
    let title = say("Обложка сборки", "Обкладинка збірки", "Profile cover");
    let Some(file) = ask_open(title, pictures(), &PICTURES).await else { return Ok(Value::Null) };
    if !PICTURES.contains(&ext_of(&file).as_str()) {
        return fail("Формат обложки не поддерживается");
    }
    if fs::metadata(&file)?.len() > 8 * 1024 * 1024 {
        return fail("Обложка должна быть меньше 8 МБ");
    }
    put_cover(&p, &file)?;
    Ok(state())
}

pub fn cover_clear(id: &str) -> Res<Value> {
    let p = need(id)?;
    if let Some(cover) = cover_path(&p) {
        remove(&cover);
    }
    edit_prof(id, |p| p.cover.clear());
    save();
    Ok(state())
}

pub fn own_settings(values: &Value) -> Map<String, Value> {
    let shared = settings().write();
    let (all_auto, auto) = (shared.b("autoRam"), values.b("autoRam"));
    let mut out = Map::new();
    if auto && !all_auto {
        out.insert("autoRam".into(), json!(true));
    } else if !auto && values.has("ram") && (all_auto || values["ram"] != shared["ram"]) {
        out.insert("ram".into(), values["ram"].clone());
    }
    out.extend(["width", "height", "fullscreen", "jvmArgs"].iter().filter(|k| values.has(k) && values[**k] != shared[**k]).map(|k| (k.to_string(), values[*k].clone())));
    out
}

pub fn set_biome(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("id"))?;
    let biome = arg.s("biome");
    if !BIOMES.contains(&biome.as_str()) {
        return fail("Неизвестный пейзаж");
    }
    edit_prof(&p.id, |p| {
        p.biome = biome;
        p.world_off = true;
    });
    save();
    Ok(state())
}

pub fn set_settings(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("id"))?;
    let s = &arg["settings"];
    if !s.is_object() {
        return fail("Сборка не найдена");
    }
    let whole = |key: &str| s.n(key).fract() == 0.0;
    let (ram, width, height) = (s.i("ram"), s.i("width"), s.i("height"));
    if !whole("ram") || !(1..=64).contains(&ram) {
        return fail("Память должна быть от 1 до 64 ГБ");
    }
    if !whole("width") || !whole("height") || !(640..=7680).contains(&width) || !(360..=4320).contains(&height) {
        return fail("Некорректный размер окна");
    }
    let auto = s.b("autoRam");
    let own = own_settings(&json!({ "autoRam": auto, "ram": ram, "width": width, "height": height, "fullscreen": s.b("fullscreen"), "jvmArgs": cut(s.s("jvmArgs").trim(), 500) }));
    edit_prof(&p.id, |p| {
        p.settings = own;
        if !auto {
            p.extra.shift_remove(MORE);
        }
    });
    save();
    Ok(state())
}

pub fn set_world(arg: &Value) -> Res<Value> {
    let p = need(&arg.s("id"))?;
    let on = arg.b("on");
    edit_prof(&p.id, |p| p.world_off = !on);
    save();
    Ok(state())
}

pub fn is_winter() -> bool {
    matches!(chrono::Local::now().month(), 12 | 1 | 2)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_of_versions() {
        for good in ["1.21.1", "24w14a", "1.14.2 Pre-Release 4", "b1.7.3", "26.1"] {
            assert!(is_mc(good), "{good}");
        }
        for bad in ["", "abc", "../1.2", "1.2/3", " 1.2"] {
            assert!(!is_mc(bad), "{bad}");
        }
    }
}
