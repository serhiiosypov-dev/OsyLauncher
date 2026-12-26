use crate::base::*;
use crate::files::{carry, measure};
use crate::profiles::{cover_path, state};
use crate::yard;
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::sync::LazyLock;

static BIN: LazyLock<PathBuf> = LazyLock::new(|| ROOT.join("deleted"));
const DAY: i64 = 86_400_000;
const KEEP: i64 = 14 * DAY;

fn parts_of(id: &str) -> Vec<(PathBuf, &'static str)> {
    vec![(ROOT.join("instances").join(id), "instance"), (ROOT.join("backups").join(id), "backups"), (ROOT.join("world-backups").join(id), "world-backups"), (yard::file(id), "yard.json")]
}

fn info_of(id: &str) -> Option<(Profile, Value)> {
    let info = read_json(&BIN.join(id).join("info.json"))?;
    let p = Profile::read(&info["profile"]).filter(|p| p.id == id)?;
    Some((p, info))
}

fn ids() -> Vec<String> {
    names(&BIN).into_iter().filter(|n| is_id(n)).collect()
}

async fn carry_all(pairs: Vec<(PathBuf, PathBuf)>) -> Res<()> {
    let mut done: Vec<(PathBuf, PathBuf)> = Vec::new();
    for (from, to) in pairs {
        match carry(&from, &to).await {
            Ok(true) => done.push((from, to)),
            Ok(false) => {}
            Err(error) => {
                for (from, to) in done.into_iter().rev() {
                    let _ = carry(&to, &from).await;
                }
                return Err(error);
            }
        }
    }
    Ok(())
}

async fn put_away(p: &Profile) -> Res<()> {
    let home = BIN.join(&p.id);
    erase_later(home.clone()).await?;
    fs::create_dir_all(&home)?;
    let index = with(|c| c.profiles.iter().position(|x| x.id == p.id)).unwrap_or(0);
    fs::write(home.join("info.json"), json!({ "profile": p.write(), "at": now(), "index": index }).to_string())?;
    let done = carry_all(parts_of(&p.id).into_iter().map(|(from, name)| (from, home.join(name))).collect()).await;
    if done.is_err() {
        remove(&home);
    }
    done
}

async fn bring_back(id: &str) -> Res<()> {
    let (p, info) = Some(id).filter(|id| is_id(id)).and_then(info_of).ok_or_else(|| Fail::new("Удалённая сборка не найдена"))?;
    if prof(id).is_some() {
        return fail("Такая сборка уже есть в списке");
    }
    carry_all(parts_of(id).into_iter().map(|(to, name)| (BIN.join(id).join(name), to)).collect()).await?;
    edit(|c| {
        let at = (info.i("index").max(0) as usize).min(c.profiles.len());
        c.profiles.insert(at, p);
    });
    save();
    let _ = erase_later(BIN.join(id)).await;
    Ok(())
}

async fn drop_for_good(id: &str) -> Res<()> {
    let cover = info_of(id).and_then(|(p, _)| cover_path(&p));
    erase_later(BIN.join(id)).await?;
    if let Some(cover) = cover {
        remove(&cover);
    }
    Ok(())
}

fn forget(id: &str) {
    edit(|c| {
        c.profiles.retain(|x| x.id != id);
        if c.last_profile == id {
            c.last_profile.clear();
        }
    });
    yard::drop_world(id);
    save();
}

async fn put_away_and_forget(p: Profile) -> Res<()> {
    put_away(&p).await?;
    forget(&p.id);
    Ok(())
}

pub async fn delete(arg: &Value) -> Res<Value> {
    let id = if arg.is_string() { text_of(arg) } else { arg.s("id") };
    let p = need(&id)?;
    if !inside(&p.dir(), &ROOT.join("instances")) || !is_id(&id) {
        return fail("Недопустимый путь сборки");
    }
    if arg.b("deleteFiles") {
        with_files("Удаляю файлы сборки…", "", put_away_and_forget(p)).await?;
    } else {
        if let Some(cover) = cover_path(&p) {
            remove(&cover);
        }
        for name in ["backups", "world-backups"] {
            erase_later(ROOT.join(name).join(&id)).await?;
        }
        forget(&id);
    }
    Ok(state())
}

pub async fn list() -> Value {
    let mut out: Vec<(i64, Value)> = Vec::new();
    for id in ids() {
        let Some((p, info)) = info_of(&id).filter(|_| prof(&id).is_none()) else { continue };
        let at = info.i("at");
        let days = ((KEEP - (now() - at)) as f64 / DAY as f64).ceil().max(1.0) as i64;
        out.push((at, json!({ "id": id, "name": p.name, "mc": p.mc, "loader": p.loader, "at": at, "days": days, "bytes": measure(&BIN.join(&id)).await.bytes })));
    }
    out.sort_by_key(|x| std::cmp::Reverse(x.0));
    Value::Array(out.into_iter().map(|x| x.1).collect())
}

pub async fn restore(id: &str) -> Res<Value> {
    with_files("Возвращаю сборку…", "", async {
        bring_back(id).await?;
        Ok(json!({ "state": state(), "yard": yard::file(id).exists() }))
    })
    .await
}

pub async fn erase_one(id: &str) -> Res<Value> {
    with_files("", "", async {
        if !is_id(id) || info_of(id).is_none() {
            return fail("Удалённая сборка не найдена");
        }
        drop_for_good(id).await?;
        Ok(json!(true))
    })
    .await
}

pub fn recover() {
    for id in ids().into_iter().filter(|id| prof(id).is_some()) {
        let mut whole = true;
        for (to, name) in parts_of(&id) {
            let from = BIN.join(&id).join(name);
            if from.exists() && !to.exists() {
                if let Some(folder) = to.parent() {
                    let _ = fs::create_dir_all(folder);
                }
                whole &= fs::rename(&from, &to).is_ok();
            }
        }
        if whole {
            remove(&BIN.join(&id));
        }
    }
}

pub async fn sweep() {
    for id in ids() {
        if info_of(&id).map(|(_, info)| prof(&id).is_none() && now() - info.i("at") > KEEP).unwrap_or(false) {
            let _ = drop_for_good(&id).await;
        }
    }
}

pub fn start() {
    recover();
    tauri::async_runtime::spawn(async {
        sleep(20_000).await;
        loop {
            sweep().await;
            sleep(DAY as u64).await;
        }
    });
}
