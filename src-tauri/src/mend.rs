use crate::base::*;
use crate::files::carry;
use crate::rx;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;
use std::time::Duration;

static BOOK: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("moving.json"));
static HOMES: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("instances"));
static ONE: Mutex<()> = Mutex::new(());

fn read_book() -> Vec<Value> {
    read_json(&BOOK).and_then(|v| v.as_array().cloned()).unwrap_or_default()
}

fn write_book(list: Vec<Value>) -> Res<()> {
    if list.is_empty() {
        erase(&BOOK)?;
        return Ok(());
    }
    put_file(&BOOK, Value::Array(list).to_string().as_bytes())
}

fn change(work: impl FnOnce(&mut Vec<Value>)) -> Res<()> {
    let _one = ONE.lock();
    let mut list = read_book();
    work(&mut list);
    write_book(list)
}

pub async fn swap(staged: &Path, dest: &Path, previous: &Path, commit: impl FnOnce() -> Res<()>) -> Res<()> {
    let id = random_hex(6);
    let drop_note = || change(|list| list.retain(|x| x["id"] != id.as_str()));
    change(|list| list.push(json!({ "id": id, "staged": show_path(staged), "dest": show_path(dest), "previous": show_path(previous), "moved": false })))?;
    let had = match carry(dest, previous).await {
        Ok(had) => had,
        Err(error) => {
            let _ = drop_note();
            return Err(error);
        }
    };
    change(|list| {
        if let Some(x) = list.iter_mut().find(|x| x["id"] == id.as_str()) {
            x["moved"] = json!(true);
        }
    })?;
    let done = match carry(staged, dest).await {
        Ok(_) => commit(),
        Err(error) => Err(error),
    };
    if let Err(error) = done {
        let back = async {
            if had {
                erase_later(dest.to_path_buf()).await?;
                carry(previous, dest).await?;
            }
            Ok::<(), Fail>(())
        };
        if back.await.is_ok() {
            let _ = drop_note();
        }
        return Err(error);
    }
    let mut old = previous.to_path_buf();
    if had {
        let away = with_tail(previous, "-old");
        if fs::rename(previous, &away).is_ok() {
            old = away;
        }
    }
    drop_note()?;
    if had {
        let _ = erase_later(old).await;
    }
    Ok(())
}

pub fn recover() {
    let mut left = Vec::new();
    for note in read_book() {
        let place = |key: &str| PathBuf::from(note.s(key));
        let (staged, dest, previous) = (place("staged"), place("dest"), place("previous"));
        if !inside(&dest, &HOMES) || !inside(&previous, &HOMES) {
            continue;
        }
        let work = || -> std::io::Result<()> {
            if previous.exists() && (note.b("moved") || !dest.exists()) {
                erase(&dest)?;
                if let Some(folder) = dest.parent() {
                    fs::create_dir_all(folder)?;
                }
                fs::rename(&previous, &dest)?;
            }
            if inside(&staged, &ROOT) {
                erase(&staged)?;
            }
            Ok(())
        };
        if work().is_err() {
            left.push(note);
        }
    }
    let _ = write_book(left);
    for name in folders(&HOMES) {
        let Some(id) = rx!(r"^\.previous-(.+)-\d{13}$").captures(&name).map(|m| m[1].to_string()) else { continue };
        if !HOMES.join(&id).exists() && prof(&id).is_some() {
            let _ = fs::rename(HOMES.join(&name), HOMES.join(&id));
        }
    }
}

fn torn(copy: &Path) -> bool {
    !copy.join("info.json").exists() || !copy.join("data").exists()
}

pub fn leftovers() -> Vec<PathBuf> {
    let mut out = Vec::new();
    let busy: Vec<PathBuf> = read_book().iter().flat_map(|n| [n.s("staged"), n.s("dest"), n.s("previous")]).map(PathBuf::from).collect();
    let backups = ROOT.join("backups");
    for id in folders(&backups) {
        for name in folders(&backups.join(&id)) {
            let copy = backups.join(&id).join(&name);
            if rx!(r"^\d{4}-\d\d-\d\dT[\d-]+Z-[0-9a-f]{6}$").is_match(&name) && torn(&copy) {
                out.push(copy);
            }
        }
    }
    let worlds = ROOT.join("world-backups");
    for id in folders(&worlds) {
        for world in folders(&worlds.join(&id)) {
            for name in folders(&worlds.join(&id).join(&world)) {
                let copy = worlds.join(&id).join(&world).join(&name);
                if rx!(r"^\d{13}-[0-9a-f]{6}$").is_match(&name) && torn(&copy) {
                    out.push(copy);
                }
            }
        }
    }
    for name in folders(&HOMES) {
        let old = rx!(r"^\.previous-(.+)-\d{13}(?:-old)?$").captures(&name).map(|m| m[1].to_string());
        if rx!(r"^\.restore-.+-\d{13}$").is_match(&name) || old.map(|id| HOMES.join(id).exists()).unwrap_or(false) {
            out.push(HOMES.join(&name));
        } else if !name.starts_with('.') {
            let home = HOMES.join(&name);
            out.extend(folders(&home).into_iter().filter(|n| rx!(r"^\.osy-(?:installing|previous)-[0-9a-f]+(?:-old)?$").is_match(n)).map(|n| home.join(n)));
            let saves = home.join("saves");
            out.extend(folders(&saves).into_iter().filter(|n| rx!(r"^\.osy-(?:restore-[0-9a-f]+|previous-[0-9a-f]+-old)$").is_match(n)).map(|n| saves.join(n)));
        }
    }
    out.retain(|f| !busy.contains(f));
    out
}

pub fn sweep(list: Vec<PathBuf>) {
    for file in list {
        remove(&file);
        if show_path(&file).contains("world-backups") {
            if let Some(folder) = file.parent() {
                let _ = fs::remove_dir(folder);
            }
        }
    }
}

pub fn start() {
    recover();
    remove(&ROOT.join("imports"));
    let list = leftovers();
    if list.is_empty() {
        return;
    }
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(15));
        sweep(list);
    });
}
