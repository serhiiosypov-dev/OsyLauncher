use crate::base::*;
use crate::content::{has_shaders, main_file, read_manifest, runs_shaders, write_manifest};
use crate::crash::{self, explain};
use crate::java;
use crate::launch::last_server;
use crate::loaders::{self, compare, loader_name, loader_now, loader_of, loaders_for};
use crate::memory;
use crate::minecraft::{self, offline_auth, Plan};
use crate::mods::{self, bare, identify, ids_here, inspect_all, mod_files, projects_of, reconcile, Found, ModFile};
use crate::modinfo::Info;
use crate::net::*;
use crate::profiles::state;
use crate::rx;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::cmp::Ordering;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::LazyLock;

fn issue(level: &str, key: &str, values: Value) -> Value {
    json!({ "level": level, "key": key, "values": values })
}

fn friend_diff(book: &serde_json::Map<String, Value>, pack: &Value) -> (usize, usize) {
    let now: HashSet<String> = pack.strings("versions").into_iter().filter(|id| rx!(r"^[A-Za-z0-9_-]{1,64}$").is_match(id)).collect();
    let have: HashSet<String> = book.values().map(|m| m.s("versionId")).filter(|v| !v.is_empty()).collect();
    (book.values().filter(|m| !m.s("versionId").is_empty() && !now.contains(&m.s("versionId"))).count(), now.difference(&have).count())
}

pub async fn check(arg: &Value) -> Res<Value> {
    cancellable("check", "", check_profile(arg)).await
}

struct Missing {
    file: String,
    dep: Value,
    key: &'static str,
    sure: bool,
}

async fn check_profile(arg: &Value) -> Res<Value> {
    let (id, pack, force) = if arg.is_string() { (text_of(arg), Value::Null, false) } else { (arg.s("id"), arg["pack"].clone(), arg.b("force")) };
    let p = need(&id)?;
    if mods_ready(&id).await? {
        progress_off();
    }
    let mut issues: Vec<Value> = Vec::new();
    let (mut outdated, mut old_loader) = (false, false);
    if !p.dir().exists() {
        issues.push(issue("error", "Файлы профиля не найдены. Создайте сборку заново или импортируйте резервную копию.", Value::Null));
    }
    reconcile(&p);
    let book = read_manifest(&p);
    let all = inspect_all(&p.loader, mod_files(&p).await).await;
    let active: Vec<&(ModFile, Info)> = all.iter().filter(|(f, _)| !f.disabled).collect();
    let record = |f: &ModFile| book.get(&f.file).cloned().unwrap_or_default();
    if !p.friend.is_empty() {
        if pack.is_object() {
            let (gone, added) = friend_diff(&book, &pack);
            let moved = |key: &str, have: &str| !pack.s(key).is_empty() && pack.s(key) != have;
            outdated = gone > 0 || added > 0 || moved("mc", &p.mc) || moved("loader", &p.loader);
            if outdated {
                issues.push(issue("warning", "Друг изменил свою сборку. Убрано модов: {{gone}}, добавлено: {{added}}. Обновите её, чтобы зайти к нему в мир.", json!({ "gone": gone, "added": added })));
            }
        } else {
            let mut about = issue("info", "Друг сейчас не ответил. Состав его сборки известен на {{date}} и мог измениться.", json!({ "at": p.synced_at }));
            about["note"] = json!("friend");
            issues.push(about);
        }
    }
    let wanted = active.iter().any(|(f, _)| !record(f).list("dependencies").is_empty());
    let who = if wanted { identify(&p, force, "mod").await? } else { Found { ok: true, ..Default::default() } };
    let project = |f: &ModFile| who.files.get(&f.file).map(|w| w.project.clone()).filter(|x| !x.is_empty()).unwrap_or_else(|| record(f).s("project"));
    let on: HashSet<String> = active.iter().map(|(f, _)| project(f)).filter(|x| !x.is_empty()).collect();
    let off: HashSet<String> = all.iter().filter(|(f, _)| f.disabled).map(|(f, _)| project(f)).filter(|x| !x.is_empty() && !on.contains(x)).collect();
    let unsure = !who.ok && active.iter().any(|(f, _)| !who.files.contains_key(&f.file));
    let fits = loaders_for(&p.loader, &p.mc);
    let mut missing: Vec<Missing> = Vec::new();
    for (f, _) in &active {
        let m = record(f);
        if !m.is_object() {
            continue;
        }
        let (mc, loader) = (m.s("mc"), m.s("loader"));
        if !mc.is_empty() && mc != p.mc {
            issues.push(issue("warning", "Мод {{name}} отмечен для Minecraft {{version}}, профиль использует {{profileVersion}}.", json!({ "name": f.file, "version": mc, "profileVersion": p.mc })));
        }
        if !loader.is_empty() && !fits.contains(&loader) {
            issues.push(issue("warning", "Мод {{name}} отмечен для загрузчика {{loader}}, профиль использует {{profileLoader}}.", json!({ "name": f.file, "loader": loader, "profileLoader": p.loader })));
        }
        for dep in m.list("dependencies") {
            let id = dep.s("project");
            if id.is_empty() {
                continue;
            }
            if dep["type"] == "required" && !on.contains(&id) {
                let shut = off.contains(&id);
                missing.push(Missing { file: f.file.clone(), dep, key: if shut { "Мод {{dependency}} выключен, а он нужен для {{name}}." } else { "Для мода {{name}} не установлен обязательный мод {{dependency}}." }, sure: shut || !unsure });
            } else if dep["type"] == "incompatible" && on.contains(&id) {
                missing.push(Missing { file: f.file.clone(), dep, key: "Мод {{name}} конфликтует с {{dependency}}.", sure: true });
            }
        }
    }
    let running: Vec<(ModFile, Info)> = active.iter().map(|x| (*x).clone()).collect();
    if missing.iter().any(|m| m.dep["type"] == "required") {
        let here = ids_here(&running);
        let api = here.contains("fabric-api") || here.contains("quilted_fabric_api");
        let enough = |i: &Info| i.exact && i.needs.iter().all(|id| here.contains(&id.to_lowercase()) || api && (id == "fabric" || id.starts_with("fabric-")));
        missing.retain(|m| m.dep["type"] != "required" || !running.iter().any(|(f, i)| f.file == m.file && enough(i)));
    }
    if !missing.is_empty() {
        let ids: Vec<String> = missing.iter().map(|m| m.dep.s("project")).collect();
        let projects = projects_of(&ids).await.1;
        for m in missing.iter().filter(|m| m.sure) {
            let card = projects.get(&m.dep.s("project")).cloned().unwrap_or_default();
            let kinds: Vec<String> = card.strings("loaders").into_iter().filter(|l| LOADERS[1..].contains(&l.as_str())).collect();
            if m.dep["type"] == "required" && !kinds.is_empty() && !kinds.iter().any(|l| fits.contains(l)) {
                continue;
            }
            let name = [card.s("title"), m.dep.s("title"), m.dep.s("project")].into_iter().find(|x| !x.is_empty()).unwrap_or_default();
            issues.push(issue("warning", m.key, json!({ "name": m.file, "dependency": name })));
        }
        if missing.iter().any(|m| !m.sure) {
            issues.push(issue("info", "Modrinth не ответил: зависимости модов, добавленных вручную, сейчас не сверить.", Value::Null));
        }
    }
    if p.vanilla() && !active.is_empty() {
        issues.push(issue("warning", "В Vanilla-профиле найдены JAR-файлы. Моды не загрузятся без Fabric, Forge, NeoForge или Quilt.", Value::Null));
    }
    for (f, _) in running.iter().filter(|(_, i)| i.broken) {
        issues.push(issue("warning", "Файл мода {{name}} повреждён: его не удаётся открыть.", json!({ "name": bare(&f.file) })));
    }
    let mut same: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for (f, i) in running.iter().filter(|(_, i)| !i.id.is_empty()) {
        same.entry(i.id.clone()).or_default().push(f.file.clone());
    }
    let have = loader_now(&p);
    if !have.is_empty() {
        for (f, i) in &running {
            if i.loader_need.is_empty() || compare(&i.loader_need, &have) != Ordering::Greater {
                continue;
            }
            if p.loader_version.is_empty() && matches!(p.loader.as_str(), "fabric" | "quilt") {
                if p.loader_at > 0 {
                    edit_prof(&p.id, |p| p.loader_at = 0);
                    save();
                }
                break;
            }
            old_loader = true;
            issues.push(issue("warning", "Моду {{name}} нужен {{loader}} {{need}} или новее, а в сборке {{now}}. Обновите загрузчик.", json!({ "name": bare(&f.file), "loader": loader_name(&p.loader), "need": i.loader_need, "now": have })));
        }
    }
    if has_shaders(&p) && !running.iter().any(|(f, i)| runs_shaders(i, &f.file)) {
        issues.push(issue("info", "В сборке есть шейдеры, но нет мода Iris или Oculus: без него они не работают.", Value::Null));
    }
    for files in same.values().filter(|x| x.len() > 1) {
        issues.push(issue("warning", "Один мод лежит в папке дважды: {{files}}. Удалите лишний файл.", json!({ "files": files.join(", ") })));
    }
    let major = java::java_needed_for(&p.mc).await;
    if java::local_java(major).await.is_empty() {
        issues.push(issue("info", "При первом запуске лаунчер подготовит Java {{version}} в своей папке.", json!({ "version": major })));
    }
    if !p.vanilla() && loader_of(&p).is_empty() {
        issues.push(issue("info", "Загрузчик {{loader}} будет подготовлен при первом запуске.", json!({ "loader": p.loader })));
    }
    issues.sort_by_key(|i| match i.s("level").as_str() {
        "error" => 0,
        "warning" => 1,
        _ => 2,
    });
    let warned = issues.iter().any(|i| i["level"] != "info");
    Ok(json!({ "profile": p.name, "issues": issues, "outdated": outdated, "oldLoader": old_loader, "mods": { "on": active.len(), "off": all.len() - active.len() }, "hasWarnings": warned }))
}

fn crash_report(p: &Profile, since: i64) -> String {
    let mut found: Vec<(i64, PathBuf)> = Vec::new();
    for (folder, fits) in [(p.dir().join("crash-reports"), rx!(r"(?i)\.txt$")), (p.dir(), rx!(r"(?i)^hs_err_pid\d+\.log$"))] {
        for name in names(&folder).into_iter().filter(|n| fits.is_match(n)) {
            let at = mtime(&folder.join(&name));
            if at >= since - 1000 {
                found.push((at, folder.join(name)));
            }
        }
    }
    found.sort_by_key(|x| x.0);
    match found.last() {
        Some((_, file)) if since > 0 => read_text(file).map(|t| cut(&t, 400_000)).unwrap_or_default(),
        _ => String::new(),
    }
}

#[derive(Clone)]
enum Cure {
    Mods(Vec<String>),
    Memory(i64, i64),
}

static CURES: LazyLock<Mutex<HashMap<String, Cure>>> = LazyLock::new(Default::default);

async fn cure_for(p: &Profile, verdict: &crash::Verdict, mods: &[crash::Mod]) -> Value {
    CURES.lock().remove(&p.id);
    let (cure, shown) = if verdict.category == "memory" {
        let words = p.settings.get("jvmArgs").map(text_of).unwrap_or_else(|| settings().jvm_args);
        let Some((from, to)) = memory::next_step(p).await.filter(|_| !words.contains("-Xmx")) else { return Value::Null };
        (Cure::Memory(from, to), json!({ "kind": "memory", "from": from, "to": to }))
    } else {
        let off = crash::turn_off(&verdict.blame, mods);
        if off.is_empty() {
            return Value::Null;
        }
        let names: Vec<&String> = off.iter().map(|m| if m.name.is_empty() { &m.file } else { &m.name }).collect();
        (Cure::Mods(off.iter().map(|m| m.file.clone()).collect()), json!({ "kind": "mods", "names": names }))
    };
    CURES.lock().insert(p.id.clone(), cure);
    shown
}

pub async fn fix(id: &str) -> Res<Value> {
    let p = need(id)?;
    if LIVE.playing(id) {
        return fail("Сначала закройте Minecraft");
    }
    let Some(cure) = CURES.lock().remove(id) else { return fail("Сборка изменилась. Запустите игру ещё раз.") };
    match &cure {
        Cure::Mods(files) => {
            if let Err(error) = mods::turn_off(&p, files) {
                CURES.lock().insert(id.into(), cure);
                return Err(error);
            }
        }
        Cure::Memory(from, to) => memory::raise(&p, to - from, *to),
    }
    Ok(json!({ "state": state(), "server": last_server(id) }))
}

pub async fn analyze(arg: &Value) -> Res<Value> {
    let (id, hint, code) = (arg.s("id"), arg.s("hint"), arg.i("code"));
    let (file, at) = LIVE.runs.lock().get(&id).cloned().unwrap_or_else(|| (LOGFILE.clone(), LIVE.session_at.load(std::sync::atomic::Ordering::SeqCst)));
    let log = log_tail(&file, 1024 * 1024);
    let ending = |log: &str| {
        let lines: Vec<&str> = log.lines().filter(|l| !l.is_empty()).collect();
        lines[lines.len().saturating_sub(45)..].join("\n")
    };
    if arg.b("failed") && !hint.is_empty() {
        return Ok(json!({ "code": code, "hint": hint, "category": "launch", "diagnosis": cut(&hint, 600), "excerpt": ending(&log) }));
    }
    let whose = if id.is_empty() { LIVE.last_launch.lock().clone() } else { id };
    let (mut report, mut mods) = (String::new(), Vec::new());
    if let Some(p) = prof(&whose) {
        report = crash_report(&p, at);
        let files = mod_files(&p).await.into_iter().filter(|f| !f.disabled).collect();
        mods = inspect_all(&p.loader, files).await.into_iter().map(|(f, i)| crash::Mod { file: f.file, id: i.id, name: i.name, gives: i.gives, needs: i.needs, at: f.at }).collect();
    }
    let verdict = explain(&log, &report, &hint, &mods);
    let cure = match prof(&whose) {
        Some(p) => cure_for(&p, &verdict, &mods).await,
        None => Value::Null,
    };
    let diagnosis = if !verdict.diagnosis.is_empty() {
        verdict.diagnosis
    } else if !hint.is_empty() {
        format!("Не удалось запустить игру: {}", cut(&hint, 240))
    } else if !log.is_empty() {
        "По последнему логу нет однозначной причины. Посмотрите последние строки и отправьте их тому, кто помогает с проблемой.".into()
    } else {
        "Лог игры пока пуст. Попробуйте запустить игру ещё раз и откройте диагностику после сбоя.".into()
    };
    let excerpt = if report.is_empty() { ending(&log) } else { verdict.part.iter().take(45).cloned().collect::<Vec<_>>().join("\n") };
    Ok(json!({ "code": code, "hint": hint, "category": verdict.category, "diagnosis": diagnosis, "excerpt": excerpt, "fix": cure }))
}

pub async fn loader_update(id: &str) -> Res<Value> {
    with_files("", "", async {
        let p = prof(id).filter(|p| !p.vanilla()).ok_or_else(|| Fail::new("Сборка не найдена"))?;
        let was = loader_now(&p);
        progress(-1, "Ищу новую версию загрузчика…");
        let work = async {
            let java = if matches!(p.loader.as_str(), "fabric" | "quilt") { String::new() } else { java::java_for(&p.mc).await? };
            loaders::install(id, &java, true).await
        };
        let done = work.await;
        progress_off();
        transfer_off();
        done?;
        let now = loader_now(&need(id)?);
        Ok(json!({ "state": state(), "changed": now != was, "version": now }))
    })
    .await
}

pub async fn repair(id: &str) -> Res<Value> {
    with_files("", "", repair_profile(id)).await
}

async fn repair_profile(id: &str) -> Res<Value> {
    let p = need(id)?;
    progress(-1, &format!("Проверяю сборку {}…", p.name));
    let java = java::java_for(&p.mc).await?;
    let custom = if p.vanilla() { String::new() } else { loaders::install(id, &java, false).await? };
    let info = java::version_info(&p.mc).await?.ok_or_else(|| Fail::new(format!("Версия Minecraft {} не найдена", p.mc)))?;
    let version = get_json(&info.s("url")).await?;
    let folder = if custom.is_empty() { p.mc.clone() } else { custom.clone() };
    let place = VDIR.join(&folder);
    fs::create_dir_all(&place)?;
    write_json(&place.join(format!("{}.json", p.mc)), &version)?;
    let jar = place.join(format!("{folder}.jar"));
    let sum = version["downloads"]["client"].s("sha1");
    if jar.exists() && !sum.is_empty() && hash_file(&jar, "sha1").await? != sum {
        remove(&jar);
    }
    remove(&ROOT.join("natives").join(&p.mc));
    let common = settings();
    let plan = Plan {
        mc: p.mc.clone(),
        kind: p.kind.clone(),
        custom,
        version,
        home: p.dir(),
        auth: offline_auth("OsyRepair"),
        ram: common.ram,
        size: Some((common.width, common.height)),
        join: vec![],
        jvm: vec![],
        deep: true,
    };
    let show = |kind: &str, task: usize, total: usize| progress((task * 100 / total.max(1)) as i64, &format!("Проверка игры: {kind}"));
    minecraft::prepare(&plan, &show).await?;
    transfer_off();
    let mods_dir = p.dir().join("mods");
    reconcile(&p);
    let mut tracked = read_manifest(&p);
    let records: Vec<(String, Value)> = tracked.iter().filter(|(n, r)| !r.s("versionId").is_empty() && !n.to_lowercase().ends_with(".disabled")).map(|(n, r)| (n.clone(), r.clone())).collect();
    let (mut fixed, mut silent, mut lost, mut failed) = (0, 0, Vec::new(), Vec::new());
    let total = records.len();
    for (i, (name, record)) in records.into_iter().enumerate() {
        if silent >= 3 {
            failed.push(name);
            continue;
        }
        let work = async {
            let v = get_json(&format!("https://api.modrinth.com/v2/version/{}", enc(&record.s("versionId")))).await?;
            let file = v.list("files").into_iter().find(|f| f["filename"] == name.as_str()).unwrap_or_else(|| main_file(&v));
            let (url, sum, fresh) = (file.s("url"), file["hashes"].s("sha1"), base_name(&file.s("filename")));
            if url.is_empty() || sum.is_empty() || !fresh.to_lowercase().ends_with(".jar") {
                return Ok(None);
            }
            let (old, next) = (mods_dir.join(base_name(&name)), mods_dir.join(&fresh));
            progress(((i + 1) * 100 / total) as i64, &format!("Проверяю мод {}/{total}: {fresh}", i + 1));
            let mut changed = false;
            if !old.exists() || hash_file(&old, "sha1").await? != sum {
                let temp = mods_dir.join(format!(".osy-repair-{}.jar", random_hex(6)));
                fs::copy(fetch_checked(&url, &sum, Some(&fresh), &fresh, None).await?, &temp)?;
                let previous = with_tail(&next, ".osy-old");
                remove(&previous);
                if next.exists() {
                    fs::rename(&next, &previous)?;
                }
                if let Err(error) = fs::rename(&temp, &next) {
                    if !next.exists() && previous.exists() {
                        fs::rename(&previous, &next)?;
                    }
                    return Err(Fail::from(error));
                }
                remove(&previous);
                if old != next {
                    remove(&old);
                }
                changed = true;
            }
            Ok(Some((changed, fresh, v.s("version_number"))))
        };
        match work.await {
            Ok(Some((changed, fresh, number))) => {
                fixed += changed as i64;
                if fresh != name {
                    tracked.shift_remove(&name);
                    let mut record = record.clone();
                    if !number.is_empty() {
                        record["version"] = json!(number);
                    }
                    tracked.insert(fresh, record);
                }
                silent = 0;
            }
            Ok(None) => {}
            Err(error) if error.status == 404 => {
                lost.push(name);
                silent = 0;
            }
            Err(_) => {
                failed.push(name);
                silent += 1;
            }
        }
    }
    fs::create_dir_all(&mods_dir)?;
    write_manifest(&p, &tracked)?;
    progress_off();
    let strangers = names(&mods_dir).into_iter().filter(|f| f.to_lowercase().ends_with(".jar") && !tracked.contains_key(f)).count();
    Ok(json!({ "repairedMods": fixed, "lostMods": lost, "failedMods": failed, "trackedMods": total, "untrackedMods": strangers }))
}
