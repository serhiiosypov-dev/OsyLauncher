use crate::archive;
use crate::base::*;
use crate::content::{ask_modrinth, newest, read_manifest, record_of, stable, write_manifest, Manifest};
use crate::files::*;
use crate::loaders::compare;
use crate::mend::swap;
use crate::mods::{bare, identify, inspect, inspect_all, is_off, mod_files, projects_of, ModFile};
use crate::net::*;
use crate::pack::{read_index, Pack, PackFile};
use crate::profiles::state;
use crate::rx;
use crate::saves::{create_backup, trim_backups};
use crate::window;
use futures_util::future::BoxFuture;
use futures_util::FutureExt;
use parking_lot::Mutex;
use serde_json::{json, Map, Value};
use std::cmp::Ordering as Order;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use tokio::sync::oneshot;

const RECORD: &str = ".osy-pack.json";
const CANCELLED: &str = "Установка отменена";
const NO_FILE: &str = "У этой сборки нет файла для установки";

fn pack_record(p: &Profile) -> Option<Value> {
    read_json(&p.dir().join(RECORD)).filter(|r| r["files"].is_object())
}

async fn abortable(work: impl std::future::Future<Output = Res<Value>>) -> Res<Value> {
    send("job", json!({ "name": "pack", "on": true }));
    let done = cancellable("pack", CANCELLED, work).await;
    send("job", json!({ "name": "pack", "on": false }));
    transfer_off();
    done
}

async fn fetch_file(file: &PackFile, dest: &Path, watch: Watch) -> Res<PathBuf> {
    let name = file_name(dest);
    fs::create_dir_all(dest.parent().unwrap())?;
    let mut attempt = 1;
    loop {
        let got = fetch_checked(&file.url, &file.sha1, None, &name, Some(watch.clone())).await?;
        if hash_file(&got, file.kind).await? == file.sum {
            link_or_copy(&got, dest)?;
            return Ok(got);
        }
        remove(&got);
        if attempt >= 2 {
            return fail(format!("Контрольная сумма файла не совпала: {name}"));
        }
        attempt += 1;
    }
}

async fn known_mods(pack: &Pack) -> Manifest {
    let mods: Vec<&PackFile> = pack.files.iter().filter(|f| rx!(r"(?i)^mods/[^/]+\.jar$").is_match(&f.path) && !f.sha1.is_empty()).collect();
    let sums: Vec<&String> = mods.iter().map(|f| &f.sha1).collect();
    let found = post_json("https://api.modrinth.com/v2/version_files", &json!({ "hashes": sums, "algorithm": "sha1" }), 30).await.unwrap_or_default();
    mods.iter().filter(|f| found[&f.sha1].is_object()).map(|f| (base_name(&f.path), record_of(&found[&f.sha1], &pack.mc, &pack.loader))).collect()
}

type Answer = oneshot::Sender<Option<Vec<String>>>;
static ANSWER: Mutex<Option<Answer>> = Mutex::new(None);

pub fn answer_extra(paths: &Value) {
    if let Some(tell) = ANSWER.lock().take() {
        let _ = tell.send(paths.as_array().map(|x| x.iter().map(text_of).collect()));
    }
}

pub fn page_gone() {
    answer_extra(&Value::Null);
}

async fn choose_extra(pack: &mut Pack, was: &[String]) -> Res<Vec<String>> {
    let extra: Vec<PackFile> = pack.files.iter().filter(|f| f.optional).cloned().collect();
    if extra.is_empty() {
        return Ok(Vec::new());
    }
    let sums: Vec<&String> = extra.iter().map(|f| &f.sha1).filter(|s| !s.is_empty()).collect();
    let who = ask_modrinth("version_files", json!({ "hashes": sums, "algorithm": "sha1" })).await.unwrap_or_default();
    check_cancel()?;
    let ids: Vec<String> = who.as_object().into_iter().flatten().map(|(_, v)| v.s("project_id")).collect();
    let about = projects_of(&ids).await.1;
    let id_of = |f: &PackFile| {
        let id = who[&f.sha1].s("project_id");
        if id.is_empty() {
            base_name(&f.path)
        } else {
            id
        }
    };
    let list: Vec<Value> = extra
        .iter()
        .map(|f| {
            let card = about.get(&who[&f.sha1].s("project_id"));
            let title = card.map(|c| c.s("title")).filter(|t| !t.is_empty()).unwrap_or_else(|| base_name(&f.path));
            json!({ "path": f.path, "name": title, "desc": card.map(|c| c.s("desc")).unwrap_or_default(), "size": f.size, "on": !was.contains(&id_of(f)) })
        })
        .collect();
    let (tell, hear) = oneshot::channel();
    *ANSWER.lock() = Some(tell);
    window::show_if_hidden();
    progress_off();
    send("pack:extra", json!({ "name": pack.name, "list": list }));
    let token = job();
    let picked = tokio::select! {
        _ = token.cancelled() => Err(Fail::cancelled(CANCELLED)),
        picked = hear => Ok(picked.unwrap_or(None)),
    };
    *ANSWER.lock() = None;
    send("pack:extra", Value::Null);
    let Some(picked) = picked? else { return Ok(Vec::new()) };
    let no: Vec<&PackFile> = extra.iter().filter(|f| !picked.contains(&f.path)).collect();
    pack.files.retain(|f| !no.iter().any(|n| n.path == f.path));
    Ok(no.into_iter().map(id_of).collect())
}

struct Origin {
    project: String,
    version_id: String,
    version: String,
    skipped: Vec<String>,
}

struct Ready {
    pack: Pack,
    instance: PathBuf,
    manifest: Manifest,
}

struct PackBusy;

impl Drop for PackBusy {
    fn drop(&mut self) {
        LIVE.pack_busy.store(false, Ordering::SeqCst);
        progress_off();
    }
}

type Source = BoxFuture<'static, Res<PathBuf>>;

async fn prepare(get: impl FnOnce(PathBuf) -> Source, label: &str, origin: Origin, work: impl AsyncFnOnce(Ready) -> Res<Value>) -> Res<Value> {
    if LIVE.pack_busy.swap(true, Ordering::SeqCst) {
        return fail("Одна сборка уже устанавливается");
    }
    let _busy = PackBusy;
    let folder = ROOT.join("imports").join(random_hex(8));
    let instance = folder.join("instance");
    let done = async {
        fs::create_dir_all(instance.join("mods"))?;
        progress(-1, label);
        let zip = get(folder.clone()).await?;
        let unpacked = folder.join("pack");
        let (from, to) = (zip.clone(), unpacked.clone());
        blocking(move || {
            archive::inspect(&from, "modrinth.index.json")?;
            archive::unpack(&from, &to)
        })
        .await?;
        let mut pack = read_index(&read_json(&unpacked.join("modrinth.index.json")).unwrap_or_default())?;
        let skipped = choose_extra(&mut pack, &origin.skipped).await?;
        progress(-1, label);
        let total = pack.files.iter().map(|f| f.size).sum::<u64>().max(1);
        let sums = Arc::new(Sums::new());
        let (failed, shelf): (Mutex<Option<Fail>>, Mutex<Vec<PathBuf>>) = (Mutex::new(None), Mutex::new(Vec::new()));
        each(pack.files.clone(), 6, |_, file| {
            let (failed, shelf, instance, label, sums) = (&failed, &shelf, &instance, label.to_string(), sums.clone());
            async move {
                if failed.lock().is_some() || cancelled_now() {
                    return;
                }
                let show = {
                    let (path, sums) = (file.path.clone(), sums.clone());
                    move |size: u64| progress((sums.put(&path, size) * 100 / total).min(99) as i64, &label)
                };
                let show = Arc::new(show);
                let meter = show.clone();
                match fetch_file(&file, &local_path(instance, &file.path), Arc::new(move |s: Stats| meter(s.received))).await {
                    Ok(got) => {
                        shelf.lock().push(got);
                        show(file.size);
                    }
                    Err(error) => {
                        failed.lock().get_or_insert(error);
                    }
                }
            }
        })
        .await;
        check_cancel()?;
        if let Some(error) = failed.into_inner() {
            return Err(error);
        }
        for part in ["overrides", "client-overrides"] {
            let from = unpacked.join(part);
            if from.exists() {
                for rel in walk(&from) {
                    let dest = local_path(&instance, &rel);
                    fs::create_dir_all(dest.parent().unwrap())?;
                    remove(&dest);
                    fs::copy(local_path(&from, &rel), dest)?;
                }
            }
        }
        let home = instance.clone();
        let files: Map<String, Value> = blocking(move || Ok(walk(&home).into_iter().filter_map(|rel| hash_now(&local_path(&home, &rel), "sha1").ok().map(|s| (rel, json!(s)))).collect())).await?;
        let mut record = json!({ "project": origin.project, "versionId": origin.version_id, "version": if origin.version.is_empty() { pack.version.clone() } else { origin.version.clone() }, "files": files });
        if !skipped.is_empty() {
            record["skipped"] = json!(skipped);
        }
        fs::write(instance.join(RECORD), record.to_string())?;
        let manifest = known_mods(&pack).await;
        check_cancel()?;
        let result = work(Ready { pack, instance: instance.clone(), manifest }).await?;
        shelf.lock().iter().for_each(|f| remove(f));
        Ok(result)
    }
    .await;
    let _ = erase_later(folder).await;
    done
}

async fn install(get: impl FnOnce(PathBuf) -> Source, origin: Origin, title: String) -> Res<Profile> {
    let project = origin.project.clone();
    let made: Mutex<Option<Profile>> = Mutex::new(None);
    prepare(get, "Устанавливаю сборку…", origin, async |ready: Ready| {
        let pack = &ready.pack;
        let mut p = Profile {
            id: format!("m{}{}", stamp36(), random_hex(3)),
            name: if title.is_empty() { pack.name.clone() } else { title.clone() },
            mc: pack.mc.clone(),
            kind: "release".into(),
            loader: pack.loader.clone(),
            loader_version: pack.loader_version.clone(),
            pack: project.clone(),
            ..Default::default()
        };
        let mods = pack.files.iter().filter(|f| f.path.to_lowercase().starts_with("mods/")).count();
        let wish = if mods >= 200 { 8 } else if mods >= 100 { 6 } else { 0 };
        let ram = wish.min((memory_bytes() as f64 / 1_073_741_824.0 / 2.0 + 0.1).floor() as i64);
        if !settings().auto_ram && ram > settings().ram {
            p.settings.insert("ram".into(), json!(ram));
        }
        let place = p.dir();
        fs::create_dir_all(place.parent().unwrap())?;
        let work = async {
            move_file(&ready.instance, &place).await?;
            if !ready.manifest.is_empty() {
                write_manifest(&p, &ready.manifest)?;
            }
            Ok::<(), Fail>(())
        };
        if let Err(error) = work.await {
            remove(&place);
            return Err(error);
        }
        edit(|c| c.profiles.push(p.clone()));
        save();
        *made.lock() = Some(p);
        Ok(Value::Null)
    })
    .await?;
    made.into_inner().ok_or_else(|| Fail::new(NO_FILE))
}

fn is_project(id: &str) -> bool {
    is_id(id)
}

fn is_pack_file(f: &Value) -> bool {
    f.s("filename").to_lowercase().ends_with(".mrpack")
}

pub async fn pack_versions(project: &str) -> Res<Vec<Value>> {
    let list = get_json(&format!("https://api.modrinth.com/v2/project/{}/version", enc(project))).await?;
    Ok(list.as_array().cloned().unwrap_or_default().into_iter().filter(|v| v.list("files").iter().any(is_pack_file)).collect())
}

fn fetcher(version: Value) -> impl FnOnce(PathBuf) -> Source {
    move |folder| {
        let token = job();
        async move {
            let files = version.list("files");
            let file = files.iter().find(|f| f.b("primary") && is_pack_file(f)).or_else(|| files.iter().find(|f| is_pack_file(f))).cloned().unwrap_or_default();
            if host_of(&file.s("url")) != "cdn.modrinth.com" {
                return fail(NO_FILE);
            }
            let target = folder.join("pack.mrpack");
            scoped(token, grab(&file.s("url"), &target, "Сборка")).await?;
            let sum = file["hashes"].s("sha1");
            if !sum.is_empty() && hash_file(&target, "sha1").await? != sum {
                return fail("Контрольная сумма файла не совпала");
            }
            Ok(target)
        }
        .boxed()
    }
}

pub async fn install_project(arg: &Value) -> Res<Value> {
    abortable(async {
        let (project, wanted) = if arg.is_string() { (text_of(arg), String::new()) } else { (arg.s("project"), arg.s("versionId")) };
        if !is_project(&project) {
            return fail("Сборка не найдена");
        }
        let title = get_json(&format!("https://api.modrinth.com/v2/project/{}", enc(&project))).await?.s("title");
        let title: String = title.chars().filter(|c| !c.is_control() && *c != '\\' && *c != '/').collect();
        let list = pack_versions(&project).await?;
        let version = if wanted.is_empty() { newest(&list) } else { list.iter().find(|v| v["id"] == wanted.as_str()) }.cloned().ok_or_else(|| Fail::new(NO_FILE))?;
        let origin = Origin { project, version_id: version.s("id"), version: version.s("version_number"), skipped: vec![] };
        let p = install(fetcher(version), origin, cut(title.trim(), 48)).await?;
        Ok(json!({ "state": state(), "profileId": p.id, "name": p.name }))
    })
    .await
}

pub async fn install_file(file: PathBuf) -> Res<Value> {
    abortable(async {
        let origin = Origin { project: String::new(), version_id: String::new(), version: String::new(), skipped: vec![] };
        let p = install(move |_| async move { Ok(file) }.boxed(), origin, String::new()).await?;
        Ok(json!({ "profile": p.write() }))
    })
    .await
}

fn published(v: &Value) -> i64 {
    parse_time(&v.s("date_published")).unwrap_or(0)
}

fn fresher(v: &Value, was: &str, list: &[Value]) -> bool {
    was.is_empty() || v["id"] != was && list.iter().find(|x| x["id"] == was).map(|old| published(v) > published(old)).unwrap_or(true)
}

fn is_release(mc: &str) -> bool {
    rx!(r"^\d+(?:\.\d+)+$").is_match(mc)
}

fn games_of(v: &Value) -> Vec<String> {
    v.strings("game_versions")
}

fn pack_loader(v: &Value) -> String {
    v.strings("loaders").into_iter().find(|l| LOADERS[1..].contains(&l.as_str())).unwrap_or_default()
}

fn same_kind(p: &Profile, v: &Value) -> bool {
    pack_loader(v).is_empty() || v.strings("loaders").contains(&p.loader)
}

fn top_game(v: &Value) -> String {
    let games = games_of(v);
    games.iter().filter(|mc| is_release(mc)).max_by(|a, b| compare(a, b)).or(games.last()).cloned().unwrap_or_default()
}

fn ahead(p: &Profile, list: &[Value], was: &str) -> Vec<Value> {
    let suited: Vec<Value> = list.iter().filter(|v| games_of(v).contains(&p.mc) && same_kind(p, v)).cloned().collect();
    let near = newest(&suited).cloned();
    let calm = list.iter().any(stable);
    let above: Vec<&Value> = if !is_release(&p.mc) {
        Vec::new()
    } else {
        list.iter()
            .filter(|v| !calm || stable(v))
            .filter(|v| {
                let games = games_of(v);
                fresher(v, was, list) && !games.is_empty() && games.iter().all(|mc| is_release(mc) && compare(mc, &p.mc) == Order::Greater)
            })
            .collect()
    };
    let kin: Vec<&Value> = above.iter().filter(|v| same_kind(p, v)).copied().collect();
    let pool = if kin.is_empty() { above } else { kin };
    let top = pool.iter().map(|v| top_game(v)).max_by(|a, b| compare(a, b)).unwrap_or_default();
    let far = pool.iter().find(|v| top_game(v) == top).map(|v| (*v).clone());
    let mut out = Vec::new();
    if let Some(v) = near.filter(|v| fresher(v, was, list)) {
        out.push(json!({ "versionId": v["id"], "version": v.s("version_number"), "mc": p.mc, "loader": p.loader, "same": true }));
    }
    if let Some(v) = far {
        let loader = pack_loader(&v);
        out.push(json!({ "versionId": v["id"], "version": v.s("version_number"), "mc": top_game(&v), "loader": if loader.is_empty() { p.loader.clone() } else { loader }, "same": false }));
    }
    out
}

fn with_pack(id: &str) -> Res<Profile> {
    prof(id).filter(|p| is_project(&p.pack)).ok_or_else(|| Fail::new("Сборка не найдена"))
}

pub async fn check(id: &str) -> Res<Value> {
    let p = with_pack(id)?;
    let list = pack_versions(&p.pack).await?;
    if list.is_empty() {
        return fail(NO_FILE);
    }
    let was = pack_record(&p).unwrap_or_default();
    let options = ahead(&p, &list, &was.s("versionId"));
    Ok(json!({ "now": was.s("version"), "newer": !options.is_empty(), "options": options }))
}

pub fn now_version(id: &str) -> Value {
    json!(prof(id).filter(|p| !p.pack.is_empty()).and_then(|p| pack_record(&p)).map(|r| r.s("version")).unwrap_or_default())
}

fn is_mine(rel: &str) -> bool {
    rx!(r"(?i)^(?:saves|screenshots|crash-reports|logs|backups)/|^(?:options(?:of|shaders)?\.txt|servers\.dat(?:_old)?|usercache\.json|hs_err_pid.*)$").is_match(rel)
}

struct Was {
    id: String,
    project: String,
    off: bool,
}

pub async fn update(arg: &Value) -> Res<Value> {
    let label = "Обновляю готовую сборку…";
    with_files(label, "", abortable(async {
        let p = with_pack(&arg.s("id"))?;
        let list = pack_versions(&p.pack).await?;
        let record = pack_record(&p).unwrap_or_default();
        let mut wanted = arg.s("versionId");
        if wanted.is_empty() {
            wanted = ahead(&p, &list, &record.s("versionId")).first().map(|o| o.s("versionId")).unwrap_or_default();
        }
        let suited: Vec<Value> = list.iter().filter(|v| games_of(v).contains(&p.mc) && same_kind(&p, v)).cloned().collect();
        let version = if wanted.is_empty() { newest(&suited).cloned() } else { list.iter().find(|v| v["id"] == wanted.as_str()).cloned() }.ok_or_else(|| Fail::new(NO_FILE))?;
        let number = version.s("version_number");
        let origin = Origin { project: p.pack.clone(), version_id: version.s("id"), version: number.clone(), skipped: record.strings("skipped") };
        prepare(fetcher(version), label, origin, async |ready: Ready| renew(&p, &record, &number, ready).await).await
    }))
    .await
}

async fn renew(p: &Profile, record: &Value, number: &str, ready: Ready) -> Res<Value> {
    let Ready { pack, instance, manifest } = ready;
    let home = p.dir();
    let was = record["files"].as_object().cloned().unwrap_or_default();
    let old_book = read_manifest(p);
    let mut book = manifest.clone();
    let next: HashSet<String> = walk(&instance).into_iter().collect();
    let fresh = read_json(&instance.join(RECORD)).unwrap_or_default()["files"].clone();
    let who = identify(p, false, "mod").await.unwrap_or_default().files;
    let new_projects: HashMap<String, String> = manifest.iter().map(|(file, r)| (r.s("project"), file.clone())).collect();
    let mut new_ids: HashMap<String, String> = HashMap::new();
    for rel in next.iter().filter(|r| rx!(r"(?i)^mods/[^/]+\.jar$").is_match(r)) {
        let full = local_path(&instance, rel);
        let meta = fs::metadata(&full)?;
        let info = inspect(&pack.loader, &ModFile { file: rel.clone(), full, disabled: false, folder: false, size: meta.len(), at: mtime_of(&meta) }, "mod").await;
        if !info.id.is_empty() {
            new_ids.insert(info.id, base_name(rel));
        }
    }
    let mut old_mods: HashMap<String, Was> = HashMap::new();
    for (f, info) in inspect_all(&p.loader, mod_files(p).await).await {
        let mut project = old_book.get(&f.file).map(|r| r.s("project")).unwrap_or_default();
        if project.is_empty() {
            project = who.get(&f.file).map(|w| w.project.clone()).unwrap_or_default();
        }
        old_mods.insert(format!("mods/{}", f.file), Was { id: info.id, project, off: f.disabled });
    }
    if home.exists() {
        create_backup(p, true).await?;
    }
    progress(-1, "Обновляю готовую сборку…");
    let mut kept = 0;
    for rel in walk(&home) {
        let name = base_name(&rel);
        if rel == RECORD || rel.starts_with(".osy-mod-history/") || name.starts_with(".osy-") {
            continue;
        }
        let dest = local_path(&instance, &rel);
        let from = local_path(&home, &rel);
        let old = old_mods.get(&rel);
        if !is_mine(&rel) {
            if let Some(old) = old {
                let twin = new_projects
                    .get(&old.project)
                    .filter(|_| !old.project.is_empty())
                    .or_else(|| new_ids.get(&old.id).filter(|_| !old.id.is_empty()))
                    .cloned()
                    .or_else(|| next.contains(bare(&rel)).then(|| base_name(bare(&rel))));
                if let Some(twin) = twin {
                    let file = instance.join("mods").join(&twin);
                    if old.off && file.exists() && !is_off(&twin) {
                        let off = format!("{twin}.disabled");
                        fs::rename(&file, instance.join("mods").join(&off))?;
                        if let Some(record) = book.shift_remove(&twin) {
                            book.insert(off, record);
                        }
                    }
                    continue;
                }
                if was.contains_key(bare(&rel)) {
                    continue;
                }
            } else if let Some(sum) = was.get(&rel) {
                if fresh[&rel] != *sum || hash_file(&from, "sha1").await? == text_of(sum) {
                    continue;
                }
            } else if next.contains(&rel) {
                continue;
            }
        }
        fs::create_dir_all(dest.parent().unwrap())?;
        remove(&dest);
        link_or_copy(&from, &dest)?;
        if old.is_some() {
            kept += 1;
            if let Some(record) = old_book.get(&rel[5..]) {
                book.insert(rel[5..].to_string(), record.clone());
            }
        }
    }
    for rel in links_in(&home) {
        let (from, dest) = (local_path(&home, &rel), local_path(&instance, &rel));
        let Ok(meta) = fs::metadata(&from) else { continue };
        if dest.exists() {
            if !is_mine(&format!("{rel}/")) {
                continue;
            }
            remove(&dest);
        }
        fs::create_dir_all(dest.parent().unwrap())?;
        if meta.is_dir() {
            let real = fs::canonicalize(&from)?;
            let real = show_path(&real);
            junction(Path::new(real.strip_prefix(r"\\?\").unwrap_or(&real)), &dest)?;
        } else {
            fs::copy(&from, &dest)?;
        }
    }
    check_cancel()?;
    let previous = ROOT.join("instances").join(format!(".previous-{}-{}", p.id, now()));
    swap(&instance, &home, &previous, || {
        write_manifest(p, &book)?;
        edit_prof(&p.id, |x| {
            x.forget_loader();
            x.mc = pack.mc.clone();
            x.kind = "release".into();
            x.loader = pack.loader.clone();
            x.loader_version = pack.loader_version.clone();
        });
        save();
        Ok(())
    })
    .await?;
    trim_backups(p, "").await;
    Ok(json!({ "state": state(), "version": number, "kept": kept }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn version(id: &str, day: &str, mc: &[&str], loader: &str) -> Value {
        json!({ "id": id, "version_number": id, "version_type": "release", "date_published": format!("{day}T00:00:00Z"), "game_versions": mc, "loaders": [loader] })
    }

    #[test]
    fn never_offers_an_older_game() {
        let p = Profile { mc: "1.21.1".into(), loader: "fabric".into(), ..Default::default() };
        let list = vec![version("d", "2026-05-04", &["1.20.1"], "fabric"), version("c", "2026-05-03", &["1.21.4"], "fabric"), version("b", "2026-05-02", &["1.21.1"], "fabric"), version("a", "2026-05-01", &["1.21.1"], "fabric")];
        let options = ahead(&p, &list, "a");
        assert_eq!(options.iter().map(|o| o.s("versionId")).collect::<Vec<_>>(), vec!["b", "c"]);
        assert!(ahead(&p, &list[2..], "b").is_empty());
    }
}
