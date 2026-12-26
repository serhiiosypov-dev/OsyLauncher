use crate::base::*;
use crate::net::*;
use crate::profiles::*;
use crate::rx;
use crate::system;
use crate::window::{ask_open, ask_save};
use base64::{engine::general_purpose::STANDARD, Engine};
use image::imageops::FilterType;
use parking_lot::Mutex;
use reqwest::Method;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::sync::LazyLock;

fn skin_bytes(url: &str) -> Res<Vec<u8>> {
    let Some(body) = url.trim().strip_prefix("data:image/png;base64,") else { return fail("Скин должен быть в формате PNG") };
    let data = STANDARD.decode(body).map_err(|_| Fail::new("Скин должен быть в формате PNG"))?;
    if data.is_empty() {
        return fail("Файл скина пустой");
    }
    if data.len() > 4 * 1024 * 1024 {
        return fail("Файл скина должен быть меньше 4 МБ");
    }
    if !data.starts_with(&[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) {
        return fail("Файл скина не является корректным PNG");
    }
    Ok(data)
}

fn png_size(data: &[u8]) -> (u32, u32) {
    let n = |at: usize| data.get(at..at + 4).map(|b| u32::from_be_bytes(b.try_into().unwrap())).unwrap_or(0);
    (n(16), n(20))
}

fn wearable_skin(url: &str) -> Res<Vec<u8>> {
    let data = skin_bytes(url)?;
    if png_size(&data) != (64, 64) {
        return fail("Нужен скин 64×64 пикселя");
    }
    Ok(data)
}

fn wearable_cape(url: &str) -> Res<Option<Vec<u8>>> {
    if url.is_empty() {
        return Ok(None);
    }
    let data = skin_bytes(url)?;
    if png_size(&data) != (64, 32) {
        return fail("Нужен плащ 64×32 пикселя");
    }
    Ok(Some(data))
}

pub async fn open() -> Res<Value> {
    let Some(file) = ask_open("", "PNG", &["png"]).await else { return Ok(Value::Null) };
    if fs::metadata(&file)?.len() > 4 * 1024 * 1024 {
        return fail("Файл скина должен быть меньше 4 МБ");
    }
    Ok(json!(data_url(&file, "png")))
}

pub async fn save_as(url: &str) -> Res<Value> {
    let data = skin_bytes(url)?;
    if let Some(file) = ask_save("", "skin.png", "PNG", &["png"]).await {
        fs::write(file, data)?;
    }
    Ok(Value::Null)
}

pub async fn upload(arg: &Value) -> Res<Value> {
    if !account().map(|a| a.ms()).unwrap_or(false) {
        return fail("Загрузка скина доступна только после входа через Microsoft");
    }
    let variant = arg.s("variant");
    if variant != "classic" && variant != "slim" {
        return fail("Некорректный тип модели скина");
    }
    let data = skin_bytes(&arg.s("dataUrl"))?;
    let me = crate::account::enter(false).await?;
    let response = web(Method::POST, "https://api.minecraftservices.com/minecraft/profile/skins", |r| {
        let part = reqwest::multipart::Part::bytes(data.clone()).file_name("skin.png").mime_str("image/png").unwrap();
        r.header("Authorization", format!("Bearer {}", me.token)).multipart(reqwest::multipart::Form::new().text("variant", variant.clone()).part("file", part))
    })
    .await?;
    if !response.status().is_success() {
        return fail(format!("Mojang вернул {}", response.status().as_u16()));
    }
    Ok(Value::Null)
}

const UNREAD: &str = "Не удалось прочитать картинку";

pub async fn avatar_pick() -> Res<Value> {
    if let Some(file) = ask_open("", "Image", &["png", "jpg", "jpeg", "webp", "gif", "bmp"]).await {
        blocking(move || {
            let picture = image::ImageReader::open(&file)?.with_guessed_format()?.decode().map_err(|_| Fail::new(UNREAD))?;
            let side = picture.width().min(picture.height());
            let square = picture.crop_imm((picture.width() - side) / 2, (picture.height() - side) / 2, side, side).resize_exact(96, 96, FilterType::Lanczos3);
            square.to_rgba8().save_with_format(&*AVATAR, image::ImageFormat::Png)?;
            Ok(())
        })
        .await?;
    }
    Ok(state())
}

pub fn avatar_clear() -> Value {
    remove(&AVATAR);
    state()
}

pub async fn banner_pick() -> Res<Value> {
    let Some(file) = ask_open("", "Image", &["png", "jpg", "jpeg", "webp", "bmp"]).await else { return Ok(Value::Null) };
    blocking(move || {
        let mut picture = image::ImageReader::open(&file)?.with_guessed_format()?.decode().map_err(|_| Fail::new(UNREAD))?;
        if picture.width() > 1400 {
            picture = picture.resize(1400, u32::MAX, FilterType::Triangle);
        }
        fs::write(&*BANNER, jpeg(&picture, 84)?)?;
        Ok(())
    })
    .await?;
    Ok(state())
}

pub fn jpeg(picture: &image::DynamicImage, quality: u8) -> Res<Vec<u8>> {
    let mut out = Vec::new();
    picture.to_rgb8().write_with_encoder(image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, quality))?;
    Ok(out)
}

fn put_on(skin: &[u8], cape: Option<&[u8]>, variant: &str) -> Res<()> {
    fs::create_dir_all(&*WORN)?;
    fs::write(skin_file(), skin)?;
    match cape {
        Some(cape) => fs::write(cape_file(), cape)?,
        None => remove(&cape_file()),
    }
    set_variant(&look_key(), variant);
    Ok(())
}

fn slim(variant: &str) -> &'static str {
    if variant == "slim" {
        "slim"
    } else {
        "classic"
    }
}

fn shelf_name(skin: &[u8], variant: &str) -> String {
    format!("{}-{variant}.png", &sha1_hex(skin)[..16])
}

pub fn wear(arg: &Value) -> Res<Value> {
    let (skin, cape) = (wearable_skin(&arg.s("dataUrl"))?, wearable_cape(&arg.s("cape"))?);
    put_on(&skin, cape.as_deref(), &arg.s("variant"))?;
    fs::create_dir_all(&*SKINDIR)?;
    fs::write(SKINDIR.join(shelf_name(&skin, skin_variant())), &skin)?;
    save();
    write_game_skins()?;
    Ok(state())
}

pub fn take_off() -> Res<Value> {
    remove(&skin_file());
    remove(&cape_file());
    write_game_skins()?;
    Ok(state())
}

pub fn in_game(on: bool) -> Res<Value> {
    edit(|c| c.set("skinInGame", json!(on)));
    save();
    write_game_skins()?;
    Ok(state())
}

fn set_look(look: Option<Value>) -> Value {
    let mut looks = with(|c| c.get("looks")).as_object().cloned().unwrap_or_default();
    match look {
        Some(look) => {
            looks.insert(look_key(), look);
        }
        None => {
            looks.shift_remove(&look_key());
        }
    }
    let used: HashSet<String> = looks.values().map(|x| x.s("file")).collect();
    edit(|c| c.set("looks", Value::Object(looks)));
    save();
    for name in names(&LOOKS) {
        if !used.contains(&name) {
            remove(&LOOKS.join(name));
        }
    }
    state()
}

fn put_look(skin: &[u8], variant: &str) -> Res<Value> {
    let file = format!("{}.png", &sha1_hex(skin)[..16]);
    fs::create_dir_all(&*LOOKS)?;
    fs::write(LOOKS.join(&file), skin)?;
    Ok(set_look(Some(json!({ "file": file, "variant": slim(variant) }))))
}

pub fn look_set(arg: &Value) -> Res<Value> {
    put_look(&wearable_skin(&arg.s("dataUrl"))?, &arg.s("variant"))
}

pub fn look_clear() -> Value {
    set_look(None)
}

fn on_shelf(name: &str) -> bool {
    rx!(r"^[0-9a-f]{16}-(classic|slim)\.png$").is_match(name)
}

pub fn put(arg: &Value) -> Res<Value> {
    let (skin, cape) = (wearable_skin(&arg.s("dataUrl"))?, wearable_cape(&arg.s("cape"))?);
    let variant = slim(&arg.s("variant"));
    let name = shelf_name(&skin, variant);
    let mut fresh = false;
    if arg.b("keep") {
        fs::create_dir_all(&*SKINDIR)?;
        let file = SKINDIR.join(&name);
        fresh = !file.exists();
        if fresh {
            fs::write(file, &skin)?;
        }
        let old = arg.s("replace");
        if !old.is_empty() && old != name && on_shelf(&old) {
            remove(&SKINDIR.join(old));
        }
    }
    let state = if arg.s("where") == "launcher" {
        put_look(&skin, variant)?
    } else {
        put_on(&skin, cape.as_deref(), variant)?;
        let state = set_look(None);
        write_game_skins()?;
        state
    };
    Ok(json!({ "state": state, "file": name, "fresh": fresh }))
}

pub fn list() -> Value {
    let mut all: Vec<(i64, Value)> = names(&SKINDIR)
        .into_iter()
        .filter(|n| on_shelf(n))
        .map(|n| {
            let file = SKINDIR.join(&n);
            let at = mtime(&file);
            (at, json!({ "file": n, "variant": if n.contains("-slim") { "slim" } else { "classic" }, "url": data_url(&file, "png"), "at": at }))
        })
        .collect();
    all.sort_by_key(|x| std::cmp::Reverse(x.0));
    Value::Array(all.into_iter().map(|x| x.1).collect())
}

pub async fn delete(name: &str) -> Res<Value> {
    if !on_shelf(name) {
        return fail("Скин не найден");
    }
    let file = SKINDIR.join(name);
    if file.exists() && system::trash(&file).await.is_err() {
        remove(&file);
    }
    Ok(json!(true))
}

pub async fn fetch() -> Res<Value> {
    let me = account().filter(|a| a.ms() && is_sum(&a.uuid, 32)).ok_or_else(|| Fail::new("Войдите через Microsoft, чтобы взять скин аккаунта"))?;
    let profile = get_json(&format!("https://sessionserver.mojang.com/session/minecraft/profile/{}", me.uuid)).await?;
    let packed = profile.list("properties").iter().find(|x| x["name"] == "textures").map(|x| x.s("value")).unwrap_or_default();
    let skin = STANDARD.decode(packed).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).unwrap_or_default()["textures"]["SKIN"].clone();
    let url = skin.s("url").replacen("http:", "https:", 1);
    if host_of(&url) != "textures.minecraft.net" {
        return fail("У аккаунта нет своего скина");
    }
    let data = fetch_ok(&url).await?;
    Ok(json!({ "dataUrl": format!("data:image/png;base64,{}", STANDARD.encode(data)), "variant": if skin["metadata"]["model"] == "slim" { "slim" } else { "classic" } }))
}

static GAMESKINS: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("game-skins"));

#[derive(Clone)]
struct Worn {
    own: bool,
    name: String,
    slim: bool,
    skin: Vec<u8>,
    cape: Option<Vec<u8>>,
}

static FRIENDS: Mutex<Vec<Worn>> = Mutex::new(Vec::new());

fn write_game_skins() -> Res<()> {
    fs::create_dir_all(&*GAMESKINS)?;
    let me = account();
    let shown = with(|c| c.get("skinInGame")) != json!(false);
    let mut players = Vec::new();
    if let Some(me) = me.as_ref().filter(|_| shown) {
        if let Ok(skin) = fs::read(skin_file()) {
            players.push(Worn { own: true, name: me.name.clone(), slim: skin_variant() == "slim", skin, cape: fs::read(cape_file()).ok() });
        }
    }
    players.extend(FRIENDS.lock().iter().cloned());
    let mine = me.map(|a| a.name.to_lowercase()).unwrap_or_default();
    let (mut seen, mut keep, mut lines) = (HashSet::new(), HashSet::new(), Vec::new());
    for p in players {
        let key = p.name.to_lowercase();
        if seen.contains(&key) || (key == mine && !p.own) {
            continue;
        }
        seen.insert(key);
        let mut put = |data: &[u8]| -> Res<String> {
            let hash = sha1_hex(data);
            let file = GAMESKINS.join(format!("{hash}.png"));
            keep.insert(format!("{hash}.png"));
            if !file.exists() {
                fs::write(file, data)?;
            }
            Ok(hash)
        };
        let mut line = format!("{}\t{}\t{}", p.name, if p.slim { "slim" } else { "classic" }, put(&p.skin)?);
        if let Some(cape) = &p.cape {
            line.push('\t');
            line.push_str(&put(cape)?);
        }
        lines.push(line);
    }
    let list = GAMESKINS.join("players.txt");
    let text = lines.join("\n") + "\n";
    if read_text(&list).as_deref() != Some(&text) {
        put_file(&list, text.as_bytes())?;
    }
    if !LIVE.any_game() {
        for name in names(&GAMESKINS) {
            if name.ends_with(".png") && !keep.contains(&name) {
                remove(&GAMESKINS.join(name));
            }
        }
    }
    Ok(())
}

pub fn friends(list: &Value) -> Res<Value> {
    let found: Vec<Worn> = list
        .as_array()
        .into_iter()
        .flatten()
        .take(200)
        .filter_map(|f| {
            let name = f.s("name");
            if !rx!(r"^[A-Za-z0-9_]{1,16}$").is_match(&name) {
                return None;
            }
            Some(Worn { own: false, name, slim: f.b("slim"), skin: wearable_skin(&f.s("skin")).ok()?, cape: wearable_cape(&f.s("cape")).ok().flatten() })
        })
        .collect();
    *FRIENDS.lock() = found;
    write_game_skins()?;
    Ok(json!(true))
}

static AGENT: &[u8] = include_bytes!("../../build/osy-skins.jar");

pub fn agent_args(p: &Profile) -> Vec<String> {
    let work = || -> Res<Vec<String>> {
        write_game_skins()?;
        drop_old_pack(p);
        let folder = ROOT.join("game-skins-agent");
        let target = folder.join(format!("osy-skins-{}.jar", &sha1_hex(AGENT)[..10]));
        fs::create_dir_all(&folder)?;
        if !target.exists() {
            fs::write(&target, AGENT)?;
        }
        Ok(vec![format!("-javaagent:{}={}", target.display(), GAMESKINS.display())])
    };
    work().unwrap_or_default()
}

fn drop_old_pack(p: &Profile) {
    let name = "OsyLauncher skin";
    let pack = p.dir().join("resourcepacks").join(name);
    if !pack.exists() {
        return;
    }
    remove(&pack);
    let options = p.dir().join("options.txt");
    let Some(text) = read_text(&options) else { return };
    let next = rx!(r"(?m)^((?:incompatibleR|r)esourcePacks):(.*)$").replace_all(&text, |m: &regex::Captures| match serde_json::from_str::<Vec<String>>(m[2].trim()) {
        Ok(list) => format!("{}:{}", &m[1], json!(list.into_iter().filter(|x| *x != format!("file/{name}")).collect::<Vec<_>>())),
        Err(_) => m[0].to_string(),
    });
    if next != text {
        let _ = fs::write(options, next.as_bytes());
    }
}
