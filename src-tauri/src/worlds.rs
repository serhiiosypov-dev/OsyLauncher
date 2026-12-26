use crate::archive::{self, Zip};
use crate::base::*;
use crate::files::*;
use crate::rx;
use crate::saves::world_backup_root;
use crate::window::ask_open;
use crate::worldedit::rename_level;
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};

const OPEN: &str = "Закройте Minecraft: мир может быть открыт";

fn world_of(arg: &Value) -> Res<(Profile, String, PathBuf)> {
    let name = arg.s("world");
    let fits = !name.is_empty() && name != "." && name != ".." && base_name(&name) == name && !name.starts_with(".osy-");
    let p = prof(&arg.s("id")).filter(|_| fits).ok_or_else(|| Fail::new("Мир не найден"))?;
    let root = p.dir().join("saves").join(&name);
    if !root.exists() {
        return fail("Мир не найден");
    }
    Ok((p, name, root))
}

fn free_name(saves: &Path, wanted: &str) -> String {
    let plain = rx!(r#"[<>:"/\\|?*\x00-\x1f]"#).replace_all(wanted, "_");
    let plain = cut(plain.trim_end_matches(['.', ' ']).trim(), 80);
    let plain = if plain.is_empty() { "World".to_string() } else { plain };
    (1..).map(|n| if n == 1 { plain.clone() } else { format!("{plain} ({n})") }).find(|n| !saves.join(n).exists()).unwrap()
}

pub async fn sizes(id: &str) -> Res<Value> {
    let saves = need(id)?.dir().join("saves");
    let mut out = Map::new();
    for name in folders(&saves).into_iter().filter(|n| !n.starts_with(".osy-")) {
        let size = measure(&saves.join(&name)).await;
        out.insert(name, json!(size.bytes));
    }
    Ok(Value::Object(out))
}

pub async fn drop_world(arg: &Value) -> Res<Value> {
    let (p, name, root) = world_of(arg)?;
    with_files("Удаляю мир…", OPEN, async {
        let copy = world_backup_root(&p.id, &name).join(format!("{}-{}", now(), random_hex(3)));
        fs::create_dir_all(&copy)?;
        fs::write(copy.join("info.json"), json!({ "name": name, "createdAt": iso_now(), "deleted": true }).to_string())?;
        if let Err(error) = carry(&root, &copy.join("data")).await {
            if measure(&root).await.bytes >= measure(&copy.join("data")).await.bytes {
                remove(&copy);
            }
            return Err(error);
        }
        Ok(json!(true))
    })
    .await
}

pub async fn rename(arg: &Value) -> Res<Value> {
    let (_, _, root) = world_of(arg)?;
    let title: String = arg.s("title").chars().filter(|c| !c.is_control() && *c != '§' && (*c as u32) < 0x10000).collect();
    let title = title.trim().to_string();
    if title.is_empty() || title.chars().count() > 60 {
        return fail("Название мира: от 1 до 60 знаков");
    }
    with_files("", OPEN, async {
        rename_level(&root.join("level.dat"), &title)?;
        Ok(json!(true))
    })
    .await
}

pub async fn copy(arg: &Value) -> Res<Value> {
    let (p, name, root) = world_of(arg)?;
    let target = prof(&arg.s("to")).filter(|t| t.id != p.id).ok_or_else(|| Fail::new("Сборка не найдена"))?;
    with_files("Копирую мир…", OPEN, async {
        let saves = target.dir().join("saves");
        fs::create_dir_all(&saves)?;
        need_room_in(&root, &saves, 1.0).await?;
        let staged = saves.join(format!(".osy-restore-{}", random_hex(5)));
        let work = async {
            copy_tree(&root, &staged).await?;
            let free = free_name(&saves, &name);
            carry(&staged, &saves.join(&free)).await?;
            Ok(json!({ "world": free, "name": target.name }))
        };
        let done = work.await;
        if done.is_err() {
            remove(&staged);
        }
        done
    })
    .await
}

fn worlds_inside(names: &[String]) -> Vec<String> {
    let mut levels: Vec<&String> = names.iter().filter(|n| *n == "level.dat" || n.ends_with("/level.dat")).collect();
    levels.sort_by(|a, b| a.split('/').count().cmp(&b.split('/').count()).then(a.cmp(b)));
    let mut found: Vec<String> = Vec::new();
    for level in levels {
        let at = level.rsplit_once('/').map(|x| x.0).unwrap_or(".").to_string();
        if !found.iter().any(|x| x == "." || at.starts_with(&format!("{x}/"))) {
            found.push(at);
        }
    }
    found
}

pub async fn import(id: &str) -> Res<Value> {
    let p = need(id)?;
    let title = say("Архив с миром", "Архів зі світом", "World archive");
    let Some(zip) = ask_open(title, title, &["zip"]).await else { return Ok(Value::Null) };
    let from = zip.clone();
    let found = worlds_inside(&blocking(move || Ok(Zip::open(&from).map(|z| z.names).unwrap_or_default())).await?);
    if found.is_empty() {
        return fail("В этом архиве нет мира Minecraft.");
    }
    with_files("Добавляю мир…", "", async {
        let (from, first) = (zip.clone(), if found[0] == "." { "level.dat".to_string() } else { format!("{}/level.dat", found[0]) });
        let (_, size) = blocking(move || archive::inspect(&from, &first)).await?;
        let saves = p.dir().join("saves");
        fs::create_dir_all(&saves)?;
        need_room_in(&zip, &ROOT, (size as f64 / fs::metadata(&zip)?.len().max(1) as f64).max(1.0)).await?;
        let place = ROOT.join("imports").join(random_hex(8));
        let work = async {
            let (from, to) = (zip.clone(), place.clone());
            blocking(move || archive::unpack(&from, &to)).await?;
            let mut added = Vec::new();
            for inner in &found {
                let (world, name) = if inner == "." { (place.clone(), zip.file_stem().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()) } else { (local_path(&place, inner), base_name(inner)) };
                let name = free_name(&saves, &name);
                carry(&world, &saves.join(&name)).await?;
                added.push(name);
            }
            Ok(json!({ "world": added[0], "worlds": added }))
        };
        let done = work.await;
        remove(&place);
        done
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_worlds_in_an_archive() {
        let list = |x: &[&str]| x.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(worlds_inside(&list(&["A/level.dat", "A/backup/level.dat", "B/level.dat"])), list(&["A", "B"]));
        assert_eq!(worlds_inside(&list(&["level.dat", "x/level.dat"])), list(&["."]));
    }
}
