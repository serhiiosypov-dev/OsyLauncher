use crate::autocopy;
use crate::base::*;
use crate::landscape::{build, last_world, Look3, Named, Place, COLS, ROWS};
use crate::loaders::loader_of;
use crate::rx;
use crate::worldedit::{apply_edits, Edit};
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::LazyLock;

struct Shown {
    stamp: String,
    place: Place,
    names: Vec<Named>,
    region: PathBuf,
    world: String,
}

static SHOWN: LazyLock<Mutex<HashMap<String, Shown>>> = LazyLock::new(Default::default);

pub fn game_jars(p: &Profile) -> Vec<PathBuf> {
    let mut all = vec![p.mc.clone(), loader_of(p)];
    all.extend(names(&VDIR).into_iter().filter(|n| n.ends_with(&format!("-{}", p.mc)) || n.starts_with(&format!("{}-", p.mc))));
    let mut out: Vec<PathBuf> = Vec::new();
    for name in all.into_iter().filter(|n| !n.is_empty()) {
        let file = VDIR.join(&name).join(format!("{name}.jar"));
        if out.len() < 2 && !out.contains(&file) && std::fs::metadata(&file).map(|m| m.len() > 1_000_000).unwrap_or(false) {
            out.push(file);
        }
    }
    out
}

static ONE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

pub async fn view(arg: &Value) -> Value {
    let Some(p) = prof(&arg.s("id")).filter(|p| p.cover.is_empty() && !p.world_off) else { return Value::Null };
    let stamp = arg.s("stamp");
    let _one = ONE.lock().await;
    let (id, home, jars) = (p.id.clone(), p.dir(), game_jars(&p));
    let done = blocking(move || Ok(std::panic::catch_unwind(|| build(&home, &jars, &stamp)).unwrap_or(None))).await;
    match done {
        Ok(Some(Look3::Same)) => json!({ "same": true }),
        Ok(Some(Look3::Fresh(view))) => {
            let view = *view;
            SHOWN.lock().insert(id, Shown { stamp: view.stamp, place: view.place, names: view.names, region: view.region, world: view.world });
            view.show
        }
        _ => Value::Null,
    }
}

pub async fn edit_world(arg: &Value) -> Value {
    let (id, stamp) = (arg.s("id"), arg.s("stamp"));
    let stale = json!({ "result": "stale" });
    let (Some(p), Some(cells)) = (prof(&id), arg["cells"].as_array()) else { return stale };
    let work = {
        let shown = SHOWN.lock();
        let Some(seen) = shown.get(&id).filter(|s| s.stamp == stamp) else { return stale };
        if LIVE.launching.load(Ordering::SeqCst) || LIVE.playing(&id) {
            return json!({ "result": "busy" });
        }
        autocopy::halt();
        if last_world(&p.dir()).map(|w| w.stamp != stamp).unwrap_or(true) {
            return stale;
        }
        let edits: Vec<Edit> = cells
            .iter()
            .take(20000)
            .filter_map(|cell| {
                let n = |i: usize| cell.get(i).and_then(Value::as_i64);
                let (c, r, tile) = (n(0)?, n(1)?, n(2)?);
                if c < 0 || r < 0 || c >= COLS as i64 || r >= ROWS as i64 || tile < 0 || tile > seen.names.len() as i64 {
                    return None;
                }
                let (x, y, z) = seen.place.at(c as i32, r as i32);
                let (name, props, number) = if tile > 0 { seen.names[tile as usize - 1].clone() } else { ("minecraft:air".into(), Vec::new(), Some((0, 0))) };
                Some(Edit { x, y, z, name, props, number })
            })
            .collect();
        (seen.region.clone(), edits, seen.world.clone())
    };
    let (region, edits, world) = work;
    let backups = p.dir().join("world-backups").join(rx!(r#"[<>:"/\\|?*]"#).replace_all(&world, "_").into_owned());
    let folder = backups.join(local(now()).format("%Y-%m-%d_%H-%M").to_string());
    let place = backups.clone();
    let done = blocking(move || {
        let done = apply_edits(&region, &edits, &folder)?;
        let mut all = names(&place);
        all.sort();
        for old in all.iter().take(all.len().saturating_sub(10)) {
            remove(&place.join(old));
        }
        Ok(done)
    })
    .await;
    match done {
        Ok((done, skipped)) => json!({ "result": "ok", "done": done, "skipped": skipped, "backups": show_path(&backups) }),
        Err(error) => json!({ "result": "error", "message": error.text }),
    }
}
