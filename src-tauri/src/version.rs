use crate::base::*;
use crate::content::{ask_modrinth, compatible, main_file, newest, read_manifest, record_of, write_manifest, Manifest};
use crate::files::link_or_copy;
use crate::java::version_info;
use crate::loaders::{loaders_for, pick, refuse};
use crate::mend::swap;
use crate::mods::{bare, inspect_all, is_off, mod_files, projects_of, sum_of};
use crate::net::*;
use crate::profiles::{is_mc, kind_of, state};
use crate::saves::{create_backup, trim_backups};
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;

struct Target {
    mc: String,
    loader: String,
    kind: String,
}

struct Mod {
    file: String,
    full: PathBuf,
    name: String,
    on: bool,
    record: Value,
    sum: String,
    next: Option<Value>,
}

async fn versions_for(to: &Target, project: &str) -> Res<Vec<Value>> {
    match compatible(&to.mc, &to.loader, project).await {
        Err(error) if error.status == 404 => Ok(Vec::new()),
        other => other,
    }
}

async fn target(arg: &Value) -> Res<(Profile, Target)> {
    let p = need(&arg.s("id"))?;
    let (mc, loader) = (arg.s("mc"), arg.s("loader"));
    if !p.friend.is_empty() {
        return fail("Сборку друга меняет только сам друг");
    }
    if !is_mc(&mc) {
        return fail("Некорректная версия Minecraft");
    }
    if !LOADERS.contains(&loader.as_str()) {
        return fail("Некорректный загрузчик модов");
    }
    if mc == p.mc && loader == p.loader {
        return fail("Эта версия уже стоит");
    }
    refuse(&mc, &loader)?;
    let info = version_info(&mc).await?.ok_or_else(|| Fail::new(format!("Версия Minecraft {mc} не найдена")))?;
    if loader != "vanilla" {
        pick(&mc, &loader, "", false).await?;
    }
    Ok((p, Target { mc, loader, kind: kind_of(&info.s("type")) }))
}

async fn plan_of(p: &Profile, to: &Target) -> Res<(Vec<Mod>, Vec<Value>)> {
    let book = read_manifest(p);
    let files = mod_files(p).await.into_iter().filter(|f| !f.file.contains('/')).collect();
    let mut mods: Vec<Mod> = Vec::new();
    for (f, info) in inspect_all(&p.loader, files).await {
        let record = book.get(&f.file).cloned().unwrap_or(json!({}));
        mods.push(Mod {
            name: if info.known && !info.name.is_empty() { info.name } else { bare(&f.file).to_string() },
            on: !f.disabled || record.b("parked"),
            sum: sum_of(&f).await?,
            record,
            file: f.file,
            full: f.full,
            next: None,
        });
    }
    let mut added: Vec<Value> = Vec::new();
    if to.loader == "vanilla" || mods.is_empty() {
        return Ok((mods, added));
    }
    let loaders = loaders_for(&to.loader, &to.mc);
    let ask = async |sums: Vec<String>, calm: bool| -> Res<Value> {
        if sums.is_empty() {
            return Ok(json!({}));
        }
        let mut body = json!({ "hashes": sums, "algorithm": "sha1", "loaders": loaders, "game_versions": [to.mc] });
        if calm {
            body["version_types"] = json!(["release"]);
        }
        ask_modrinth("version_files/update", body).await
    };
    for part in mods.chunks_mut(200) {
        let calm = ask(part.iter().map(|m| m.sum.clone()).collect(), true).await?;
        let rest: Vec<String> = part.iter().filter(|m| !calm[&m.sum].is_object()).map(|m| m.sum.clone()).collect();
        let any = ask(rest, false).await?;
        for m in part.iter_mut() {
            m.next = [&calm, &any].iter().map(|x| &x[&m.sum]).find(|x| x.is_object()).cloned();
        }
        let lost: Vec<String> = part.iter().filter(|m| m.next.is_none() && !m.record.s("project").is_empty()).map(|m| m.sum.clone()).collect();
        if lost.is_empty() {
            continue;
        }
        let known = ask_modrinth("version_files", json!({ "hashes": lost, "algorithm": "sha1" })).await?;
        for m in part.iter_mut().filter(|m| lost.contains(&m.sum) && !known[&m.sum].is_object()) {
            m.next = newest(&versions_for(to, &m.record.s("project")).await?).cloned();
        }
    }
    let mut seen = HashSet::new();
    for turn in [true, false] {
        for m in mods.iter_mut().filter(|m| m.on == turn) {
            let Some(id) = m.next.as_ref().map(|v| v.s("project_id")) else { continue };
            if !seen.insert(id) {
                m.next = None;
                m.on = false;
            }
        }
    }
    let mut queue: Vec<Value> = mods.iter().filter(|m| m.on).filter_map(|m| m.next.clone()).collect();
    let mut have: HashSet<String> = queue.iter().map(|v| v.s("project_id")).collect();
    let mut at = 0;
    while at < queue.len() && added.len() < 80 {
        let deps = queue[at].list("dependencies");
        at += 1;
        for dep in deps.iter().filter(|d| d["dependency_type"] == "required" && d.has("project_id")) {
            let id = dep.s("project_id");
            if !have.insert(id.clone()) {
                continue;
            }
            if let Some(own) = mods.iter_mut().find(|m| m.next.as_ref().map(|v| v["project_id"] == id.as_str()).unwrap_or(false)) {
                own.on = true;
                queue.extend(own.next.clone());
                continue;
            }
            if let Some(next) = newest(&versions_for(to, &id).await?).cloned() {
                added.push(next.clone());
                queue.push(next);
            }
        }
    }
    Ok((mods, added))
}

fn turns_off(m: &Mod) -> bool {
    m.on && m.next.is_none() && !is_off(&m.file)
}

pub async fn plan(arg: &Value) -> Res<Value> {
    let (p, to) = target(arg).await?;
    let (mods, added) = plan_of(&p, &to).await?;
    let ids: Vec<String> = added.iter().map(|v| v.s("project_id")).collect();
    let titles = projects_of(&ids).await.1;
    let mut off: Vec<String> = mods.iter().filter(|m| turns_off(m)).map(|m| m.name.clone()).collect();
    off.sort_by_key(|n| n.to_lowercase());
    let added: Vec<String> = added
        .iter()
        .map(|v| [titles.get(&v.s("project_id")).map(|t| t.s("title")).unwrap_or_default(), v.s("name"), v.s("project_id")].into_iter().find(|x| !x.is_empty()).unwrap_or_default())
        .collect();
    Ok(json!({ "ready": mods.iter().filter(|m| m.on && m.next.is_some()).count(), "off": off, "added": added }))
}

struct Work {
    version: Value,
    on: bool,
    name: String,
    file: Value,
}

pub async fn change(arg: &Value) -> Res<Value> {
    with_files("Меняю версию сборки…", "", async {
        mods_ready(&arg.s("id")).await?;
        let (p, to) = target(arg).await?;
        let (mut mods, added) = plan_of(&p, &to).await?;
        let home = p.dir();
        let folder = home.join("mods");
        let tag = random_hex(5);
        let mut list: Vec<Work> = Vec::new();
        let work_of = |version: Value, on: bool| {
            let file = main_file(&version);
            Work { name: base_name(&file.s("filename")), version, on, file }
        };
        let good = |w: &Work| w.file.has("url") && w.name.to_lowercase().ends_with(".jar");
        for m in mods.iter_mut() {
            let Some(next) = m.next.clone() else { continue };
            let work = work_of(next, m.on);
            if good(&work) {
                list.push(work);
            } else {
                m.next = None;
            }
        }
        list.extend(added.into_iter().map(|v| work_of(v, true)).filter(good));
        let (tally, failed, shelf): (Tally, Mutex<Option<Fail>>, Mutex<Vec<(usize, PathBuf)>>) = (Tally::new(), Mutex::new(None), Mutex::new(Vec::new()));
        let total = list.len();
        each(list.iter().collect(), 6, |i, work: &Work| {
            let (tally, failed, shelf) = (&tally, &failed, &shelf);
            async move {
                if failed.lock().is_some() {
                    return;
                }
                match fetch_checked(&work.file.s("url"), &work.file["hashes"].s("sha1"), None, &work.name, None).await {
                    Ok(got) => {
                        shelf.lock().push((i, got));
                        let done = tally.next();
                        progress(done * 100 / total.max(1) as i64, &format!("Скачиваю моды: {done} из {total}"));
                    }
                    Err(error) => {
                        failed.lock().get_or_insert(error);
                    }
                }
            }
        })
        .await;
        if let Some(error) = failed.into_inner() {
            return Err(error);
        }
        let shelf = shelf.into_inner();
        progress(-1, "Создаю резервную копию…");
        if home.exists() {
            create_backup(&p, true).await?;
        }
        progress(-1, "Меняю версию сборки…");
        let stage = home.join(format!(".osy-installing-{tag}"));
        let previous = home.join(format!(".osy-previous-{tag}"));
        fs::create_dir_all(&stage)?;
        let work = async {
            let (mut manifest, mut taken) = (Manifest::new(), HashSet::new());
            for (i, got) in &shelf {
                let work = &list[*i];
                if !taken.insert(work.name.to_lowercase()) {
                    continue;
                }
                let name = if work.on { work.name.clone() } else { format!("{}.disabled", work.name) };
                fs::copy(got, stage.join(&name))?;
                manifest.insert(name, record_of(&work.version, &to.mc, &to.loader));
            }
            for m in &mods {
                if m.next.is_some() || !taken.insert(bare(&m.file).to_lowercase()) {
                    continue;
                }
                let name = format!("{}.disabled", bare(&m.file));
                link_or_copy(&m.full, &stage.join(&name))?;
                if m.on || !m.record.s("project").is_empty() {
                    let mut record = m.record.clone();
                    if m.on {
                        record["parked"] = json!(true);
                    }
                    manifest.insert(name, record);
                }
            }
            let ours: HashSet<&String> = mods.iter().map(|m| &m.file).collect();
            for name in names(&folder) {
                if !ours.contains(&name) && !name.starts_with(".osy-") && !stage.join(&name).exists() {
                    link_or_copy(&folder.join(&name), &stage.join(&name))?;
                }
            }
            swap(&stage, &folder, &previous, || {
                write_manifest(&p, &manifest)?;
                edit_prof(&p.id, |x| {
                    if x.name == format!("Minecraft {}", x.mc) {
                        x.name = format!("Minecraft {}", to.mc);
                    }
                    x.mc = to.mc.clone();
                    x.loader = to.loader.clone();
                    x.kind = to.kind.clone();
                    x.forget_loader();
                    x.pack.clear();
                });
                save();
                Ok(())
            })
            .await
        };
        if let Err(error) = work.await {
            remove(&stage);
            return Err(error);
        }
        remove(&home.join(".osy-mod-history"));
        shelf.iter().for_each(|(_, f)| remove(f));
        trim_backups(&p, "").await;
        Ok(json!({ "state": state(), "on": list.iter().filter(|w| w.on).count(), "off": mods.iter().filter(|m| turns_off(m)).count() }))
    })
    .await
}
