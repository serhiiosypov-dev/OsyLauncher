pub mod p2p;
pub mod backend;
pub mod secure_store;

use std::{
    collections::HashMap,
    ffi::OsString,
    fs,
    io,
    path::{Component, Path, PathBuf},
    process::Command,
    sync::Mutex,
    thread,
    time::Instant,
};
use std::sync::atomic::{AtomicBool, Ordering};

use futures_util::{stream, StreamExt};
use reqwest::{header, Client, StatusCode};
use serde::Deserialize;
use serde_json::{json, Value};
use sha1::Sha1;
use sha2::{Digest, Sha256, Sha512};
use tauri::{AppHandle, Emitter, Manager, State};
use zip::ZipArchive;
#[cfg(windows)]
use std::os::windows::process::CommandExt;

static DOWNLOAD_PAUSED: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DownloadSpec {
    url: String,
    /// Relative to the app's private data directory.
    relative_path: String,
    #[serde(default)]
    sha1: Option<String>,
    #[serde(default)]
    sha256: Option<String>,
    #[serde(default)]
    sha512: Option<String>,
    #[serde(default)]
    label: Option<String>,
    #[serde(default)]
    allow_unverified: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LaunchRequest {
    java_path: String,
    game_dir: String,
    jvm_args: Vec<String>,
    classpath: Vec<String>,
    main_class: String,
    game_args: Vec<String>,
    username: String,
    uuid: String,
    access_token: String,
}

#[derive(Default)]
struct PendingLaunches(Mutex<HashMap<String, PendingLaunch>>);

struct PendingLaunch {
    request: LaunchRequest,
    profile_id: String,
    minecraft_version: String,
    created_at: Instant,
}

fn emit_transfer(app: &AppHandle, payload: Value) {
    let _ = app.emit("transfer", payload);
}

fn destination_path(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let relative_path = Path::new(relative);
    if relative_path.as_os_str().is_empty()
        || relative_path.components().any(|part| !matches!(part, Component::Normal(_)))
    {
        return Err("Путь загрузки должен быть относительным и не содержать '..'".into());
    }
    let path = root.join(relative_path);
    let parent = path.parent().ok_or("Некорректный путь загрузки")?;
    fs::create_dir_all(parent).map_err(|error| format!("Не удалось создать каталог: {error}"))?;
    let root = fs::canonicalize(root).map_err(|error| format!("Не удалось проверить каталог загрузок: {error}"))?;
    let parent = fs::canonicalize(parent).map_err(|error| format!("Не удалось проверить путь: {error}"))?;
    if !parent.starts_with(&root) {
        return Err("Путь загрузки выходит за каталог приложения".into());
    }
    // Do not write through a pre-existing symlink anywhere below the download root.
    let mut cursor = root.clone();
    for component in Path::new(relative).parent().unwrap_or_else(|| Path::new("")).components() {
        if let Component::Normal(part) = component {
            cursor.push(part);
            if fs::symlink_metadata(&cursor).is_ok_and(|meta| meta.file_type().is_symlink()) {
                return Err("Путь загрузки содержит символическую ссылку".into());
            }
        }
    }
    Ok(parent.join(path.file_name().ok_or("Некорректное имя файла")?))
}

fn partial_path(dest: &Path) -> PathBuf {
    let mut name: OsString = dest.as_os_str().to_owned();
    name.push(".osy-part");
    PathBuf::from(name)
}

fn hash_file(path: &Path, algorithm: &str) -> Result<String, String> {
    use io::Read;
    let mut file = fs::File::open(path).map_err(|error| format!("Не удалось прочитать файл: {error}"))?;
    let mut hasher: Box<dyn DigestWriter> = match algorithm {
        "sha1" => Box::new(Sha1::new()),
        "sha256" => Box::new(Sha256::new()),
        "sha512" => Box::new(Sha512::new()),
        _ => return Err("Неподдерживаемый алгоритм контрольной суммы".into()),
    };
    let mut buffer = [0u8; 64 * 1024];
    loop {
        let count = file.read(&mut buffer).map_err(|error| format!("Ошибка чтения при проверке контрольной суммы: {error}"))?;
        if count == 0 { break; }
        hasher.update_bytes(&buffer[..count]);
    }
    Ok(hasher.finish_hex())
}

trait DigestWriter {
    fn update_bytes(&mut self, bytes: &[u8]);
    fn finish_hex(self: Box<Self>) -> String;
}

macro_rules! impl_digest_writer {
    ($digest:ty) => {
        impl DigestWriter for $digest {
            fn update_bytes(&mut self, bytes: &[u8]) { Digest::update(self, bytes); }
            fn finish_hex(self: Box<Self>) -> String {
                (*self).finalize().iter().map(|byte| format!("{byte:02x}")).collect()
            }
        }
    };
}
impl_digest_writer!(Sha1);
impl_digest_writer!(Sha256);
impl_digest_writer!(Sha512);

fn expected_checksums(spec: &DownloadSpec) -> Vec<(&'static str, &str)> {
    let mut checksums = Vec::new();
    if let Some(value) = &spec.sha1 { checksums.push(("sha1", value.as_str())); }
    if let Some(value) = &spec.sha256 { checksums.push(("sha256", value.as_str())); }
    if let Some(value) = &spec.sha512 { checksums.push(("sha512", value.as_str())); }
    checksums
}

fn verify_file(path: &Path, spec: &DownloadSpec) -> Result<bool, String> {
    let checksums = expected_checksums(spec);
    for (algorithm, expected) in checksums {
        let expected_length = match algorithm { "sha1" => 40, "sha256" => 64, _ => 128 };
        if expected.len() != expected_length || !expected.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err(format!("Некорректная контрольная сумма {algorithm} для {}", spec.relative_path));
        }
        if !hash_file(path, algorithm)?.eq_ignore_ascii_case(expected) { return Ok(false); }
    }
    Ok(true)
}

async fn download_one(app: AppHandle, client: Client, root: PathBuf, spec: DownloadSpec) -> Result<String, String> {
    let parsed = reqwest::Url::parse(&spec.url).map_err(|error| format!("Некорректный URL загрузки: {error}"))?;
    if !matches!(parsed.scheme(), "https" | "http") {
        return Err("Разрешены только HTTP- и HTTPS-загрузки".into());
    }
    let trusted_maven = parsed.scheme() == "https" && matches!(parsed.host_str(), Some("maven.fabricmc.net"|"maven.quiltmc.org"|"maven.quiltmc.net"|"maven.minecraftforge.net"|"maven.neoforged.net"));
    if expected_checksums(&spec).is_empty() && !(spec.allow_unverified && trusted_maven) {
        return Err("Для загрузки укажите контрольную сумму SHA-1, SHA-256 или SHA-512".into());
    }
    let dest = destination_path(&root, &spec.relative_path)?;
    let partial = partial_path(&dest);
    if fs::symlink_metadata(&partial).is_ok_and(|meta| meta.file_type().is_symlink()) {
        return Err("Временный файл загрузки не должен быть символической ссылкой".into());
    }
    let label = spec.label.clone().unwrap_or_else(|| spec.relative_path.clone());

    if dest.is_file() {
        if verify_file(&dest, &spec)? {
            let size = fs::metadata(&dest).map(|meta| meta.len()).unwrap_or(0);
            emit_transfer(&app, json!({"label":label,"received":size,"total":size,"done":true,"controllable":false}));
            return Ok(dest.to_string_lossy().into_owned());
        }
        let _ = fs::remove_file(&dest);
    }

    for attempt in 1..=3 {
        let offset = fs::metadata(&partial).map(|meta| meta.len()).unwrap_or(0);
        let mut request = client.get(parsed.clone());
        if offset > 0 { request = request.header(header::RANGE, format!("bytes={offset}-")); }
        let response = request.send().await.map_err(|error| format!("Не удалось скачать {label}: {error}"))?;
        let append = offset > 0 && response.status() == StatusCode::PARTIAL_CONTENT;
        if offset > 0 && !append {
            let _ = fs::remove_file(&partial);
            continue;
        }
        if !response.status().is_success() {
            return Err(format!("Сервер вернул HTTP {} при загрузке {label}", response.status()));
        }
        let total = response.content_length().map(|length| length + if append { offset } else { 0 });
        let mut received = if append { offset } else { 0 };
        let start = Instant::now();
        let mut last_event = Instant::now();
        let mut file = tokio::fs::OpenOptions::new().create(true).write(true).append(append).truncate(!append)
            .open(&partial).await.map_err(|error| format!("Не удалось создать файл загрузки: {error}"))?;
        let mut body = response.bytes_stream();
        let mut stream_error = None;
        loop {
            if DOWNLOAD_PAUSED.load(Ordering::Acquire) {
                use tokio::io::AsyncWriteExt;
                file.flush().await.map_err(|error| format!("Не удалось сохранить {label}: {error}"))?;
                emit_transfer(&app, json!({"label":label,"received":received,"total":total,"paused":true,"controllable":true}));
                while DOWNLOAD_PAUSED.load(Ordering::Acquire) {
                    tokio::time::sleep(std::time::Duration::from_millis(150)).await;
                }
                emit_transfer(&app, json!({"label":label,"received":received,"total":total,"paused":false,"controllable":true}));
            }
            let Some(item) = body.next().await else { break; };
            match item {
                Ok(bytes) => {
                    use tokio::io::AsyncWriteExt;
                    file.write_all(&bytes).await.map_err(|error| format!("Ошибка записи {label}: {error}"))?;
                    received += bytes.len() as u64;
                    if last_event.elapsed().as_millis() >= 150 || total == Some(received) {
                        let seconds = start.elapsed().as_secs_f64().max(0.1);
                        let speed = (received.saturating_sub(if append { offset } else { 0 }) as f64 / seconds) as u64;
                        emit_transfer(&app, json!({
                            "label": label, "received": received, "total": total,
                            "speed": speed, "eta": total.filter(|_| speed > 0).map(|size| size.saturating_sub(received) / speed),
                            "paused": false, "controllable": true
                        }));
                        last_event = Instant::now();
                    }
                }
                Err(error) => { stream_error = Some(error.to_string()); break; }
            }
        }
        use tokio::io::AsyncWriteExt;
        file.flush().await.map_err(|error| format!("Не удалось сохранить {label}: {error}"))?;
        drop(file);
        if let Some(error) = stream_error {
            if attempt == 3 { return Err(format!("Загрузка {label} прервана: {error}")); }
            continue;
        }
        if !verify_file(&partial, &spec)? {
            let _ = fs::remove_file(&partial);
            emit_transfer(&app, json!({"label":label,"failed":true,"received":received,"controllable":false}));
            return Err(format!("Контрольная сумма не совпала для загруженного файла {label}"));
        }
        if dest.exists() { fs::remove_file(&dest).map_err(|error| format!("Не удалось заменить файл: {error}"))?; }
        fs::rename(&partial, &dest).map_err(|error| format!("Не удалось переместить загруженный файл: {error}"))?;
        emit_transfer(&app, json!({"label":label,"received":received,"total":total,"done":true,"controllable":false}));
        return Ok(dest.to_string_lossy().into_owned());
    }
    Err(format!("Не удалось возобновить загрузку {label}"))
}

#[tauri::command(rename_all = "camelCase")]
async fn download_files(
    app: AppHandle,
    backend: State<'_, backend::BackendState>,
    files: Vec<DownloadSpec>,
    max_concurrent: Option<usize>,
) -> Result<Vec<String>, String> {
    DOWNLOAD_PAUSED.store(false, Ordering::Release);
    download_files_impl(app, backend.root.clone(), files, max_concurrent).await
}

#[tauri::command]
fn pause_downloads(app: AppHandle) -> bool {
    DOWNLOAD_PAUSED.store(true, Ordering::Release);
    let _ = app.emit("downloads:paused", true);
    true
}

#[tauri::command]
fn resume_downloads(app: AppHandle) -> bool {
    DOWNLOAD_PAUSED.store(false, Ordering::Release);
    let _ = app.emit("downloads:paused", false);
    true
}

async fn download_files_impl(app: AppHandle, root: PathBuf, files: Vec<DownloadSpec>, max_concurrent: Option<usize>) -> Result<Vec<String>, String> {
    if files.is_empty() { return Ok(Vec::new()); }
    fs::create_dir_all(&root).map_err(|error| format!("Не удалось создать каталог загрузок: {error}"))?;
    let client = Client::builder().user_agent("OsyLauncher/1.8.21").build().map_err(|error| error.to_string())?;
    let concurrency = max_concurrent.unwrap_or(4).clamp(1, 16);
    let results: Vec<(usize, Result<String, String>)> = stream::iter(files.into_iter().enumerate().map(|(index, spec)| {
        let app = app.clone(); let client = client.clone(); let root = root.clone();
        async move {
            let label = spec.label.clone().unwrap_or_else(|| spec.relative_path.clone());
            let result = download_one(app.clone(), client, root, spec).await;
            if result.is_err() {
                emit_transfer(&app, json!({"label":label,"failed":true,"controllable":false}));
            }
            (index, result)
        }
    })).buffer_unordered(concurrency).collect().await;
    let mut results = results;
    results.sort_by_key(|(index, _)| *index);
    let mut paths = Vec::with_capacity(results.len());
    let mut first_error = None;
    for (_, result) in results {
        match result { Ok(path) => paths.push(path), Err(error) => if first_error.is_none() { first_error = Some(error); } }
    }
    if let Some(error) = first_error { Err(error) } else { Ok(paths) }
}

pub async fn download_prepared_files(app: AppHandle, root: PathBuf, files: Value) -> Result<(), String> {
    let specs: Vec<DownloadSpec> = serde_json::from_value(files).map_err(|e| format!("Некорректный список файлов Minecraft: {e}"))?;
    download_files_impl(app, root, specs, Some(8)).await.map(|_| ())
}

fn substitute_arg(value: &str, request: &LaunchRequest) -> String {
    value
        .replace("${auth_player_name}", &request.username)
        .replace("${auth_uuid}", &request.uuid)
        .replace("${auth_access_token}", &request.access_token)
}

#[tauri::command(rename_all = "camelCase")]
fn launch_minecraft(app: AppHandle, request: LaunchRequest) -> Result<u32, String> {
    if request.java_path.trim().is_empty() { return Err("Не указан путь к Java".into()); }
    if request.access_token.is_empty() { return Err("Не передан токен игрока".into()); }
    if request.username.trim().is_empty() || request.uuid.trim().is_empty() { return Err("Не указаны имя или UUID игрока".into()); }
    if request.main_class.is_empty() || request.main_class.chars().any(char::is_whitespace) { return Err("Некорректный главный класс Minecraft".into()); }
    if request.classpath.is_empty() { return Err("Classpath пуст: сначала подготовьте клиент и библиотеки Minecraft".into()); }
    let game_dir = PathBuf::from(&request.game_dir);
    if !game_dir.is_dir() { return Err(format!("Папка игры не найдена: {}", request.game_dir)); }
    let classpath: Vec<PathBuf> = request.classpath.iter().map(PathBuf::from).collect();
    for entry in &classpath {
        if !entry.is_file() { return Err(format!("Файл classpath не найден: {}", entry.display())); }
    }
    let classpath = std::env::join_paths(classpath).map_err(|error| format!("Некорректный classpath: {error}"))?;
    let java = PathBuf::from(&request.java_path);
    if java.is_absolute() && !java.is_file() { return Err(format!("Java не найдена: {}", java.display())); }

    let mut command = Command::new(java);
    command.current_dir(&game_dir).args(&request.jvm_args).arg("-cp").arg(classpath).arg(&request.main_class);
    command.args(request.game_args.iter().map(|value| substitute_arg(value, &request)));
    #[cfg(windows)]
    command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    let mut child = command.spawn().map_err(|error| format!("Не удалось запустить Java: {error}"))?;
    let pid = child.id();
    let _ = app.emit("game:presence", json!({"playing":true}));
    let app_for_exit = app.clone();
    thread::spawn(move || {
        let status = child.wait();
        let (code, signal, hint) = match status {
            Ok(status) => (status.code(), Value::Null, String::new()),
            Err(error) => (None, Value::Null, error.to_string()),
        };
        let _ = app_for_exit.emit("closed", json!({"code":code,"signal":signal,"hint":hint}));
        let _ = app_for_exit.emit("game:presence", json!({"playing":false}));
    });
    Ok(pid)
}

async fn install_loader_if_needed(app: AppHandle, backend: &backend::BackendState, profile_id: &str, mut plan: Value) -> Result<Value, String> {
    if let Some(install)=plan.get("loaderInstall") {
        download_prepared_files(app.clone(),backend.root.clone(),plan["files"].clone()).await?;
        let mut request_data=plan["request"].clone();
        prepare_runtime(&backend.root,&plan,&mut request_data)?;
        let mut java=PathBuf::from(request_data["javaPath"].as_str().ok_or("Не найдена Java для установщика загрузчика")?);
        if java.file_name().is_some_and(|name|name.eq_ignore_ascii_case("javaw.exe")) {
            let console_java=java.with_file_name("java.exe");
            if console_java.is_file(){java=console_java;}
        }
        let installer=backend.root.join(install["installerPath"].as_str().ok_or("Не задан путь к установщику загрузчика")?);
        if !installer.is_file(){return Err("Установщик загрузчика не скачан".into());}
        let loader=install["loader"].as_str().ok_or("Не указан загрузчик")?;
        let mc=install["mc"].as_str().ok_or("Не указана версия Minecraft загрузчика")?;
        let version=install["version"].as_str().ok_or("Не указана версия установщика")?;
        let staging=backend.root.join("loader-staging").join(format!("{loader}-{mc}-{version}"));
        if staging.exists(){fs::remove_dir_all(&staging).map_err(|error|format!("Не удалось очистить временную установку загрузчика: {error}"))?;}
        fs::create_dir_all(&staging).map_err(|error|error.to_string())?;
        emit_transfer(&app,json!({"label":format!("Установка {loader} {version}"),"received":0,"total":null,"controllable":false,"installing":true}));
        // Forge's supported client installer requires a launcher_profiles.json in its target directory.
        fs::write(staging.join("launcher_profiles.json"),b"{}").map_err(|error|format!("Не удалось подготовить временный профиль установщика: {error}"))?;
        let mut command=Command::new(java);
        command.current_dir(&backend.root).arg("-Djava.awt.headless=true").arg("-jar").arg(&installer).arg("--installClient").arg(&staging);
        #[cfg(windows)] command.creation_flags(0x08000000);
        let output=match command.output(){Ok(output)=>output,Err(error)=>{let _=fs::remove_dir_all(&staging);return Err(format!("Не удалось запустить установщик загрузчика: {error}"));}};
        if !output.status.success(){
            let stdout=String::from_utf8_lossy(&output.stdout);let stderr=String::from_utf8_lossy(&output.stderr);
            let details=format!("{stdout}\n{stderr}");let excerpt=details.chars().rev().take(3000).collect::<String>().chars().rev().collect::<String>();
            let _=fs::remove_dir_all(&staging);
            return Err(format!("Установщик {} завершился с кодом {:?}: {}",install["loader"].as_str().unwrap_or("загрузчика"),output.status.code(),excerpt.trim()));
        }
        let versions=staging.join("versions");
        let mut installed=None;
        let entries=match fs::read_dir(&versions){Ok(entries)=>entries,Err(error)=>{let _=fs::remove_dir_all(&staging);return Err(format!("Установщик не создал каталог версий: {error}"));}};
        for entry in entries.flatten(){
            let dir=entry.path();if !dir.is_dir(){continue;}
            let Some(version_id)=dir.file_name().and_then(|name|name.to_str()) else{continue};
            let metadata=dir.join(format!("{version_id}.json"));let Ok(bytes)=fs::read(&metadata) else{continue;};
            let Ok(value)=serde_json::from_slice::<Value>(&bytes) else{continue;};
            if value["inheritsFrom"].as_str()==Some(mc)&&value["mainClass"].as_str().is_some()&&value["libraries"].as_array().is_some(){
                let id=value["id"].as_str().unwrap_or(version_id);
                if id.to_ascii_lowercase().contains(loader){installed=Some(id.to_owned());}
            }
        }
        let version_id=match installed{Some(id)=>id,None=>{let _=fs::remove_dir_all(&staging);return Err(format!("Установщик завершился без ошибки, но версия {} для Minecraft {} не найдена",loader,mc));}};
        let source_version=staging.join("versions").join(&version_id);
        let target_version=backend.root.join("versions").join(&version_id);
        copy_install_tree(&source_version,&target_version)?;
        copy_install_tree(&staging.join("libraries"),&backend.root.join("libraries"))?;
        let _=fs::remove_dir_all(&staging);
        let game_dir=PathBuf::from(plan["gameDir"].as_str().ok_or("Не определена папка профиля")?);
        fs::write(game_dir.join(".osy-loader.json"),serde_json::to_vec_pretty(&json!({"loader":loader,"mc":mc,"versionId":version_id,"installedAt":std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs()})).map_err(|error|error.to_string())?).map_err(|error|format!("Не удалось записать состояние загрузчика: {error}"))?;
        plan=backend::prepare_profile_launch(backend,profile_id).await?;
    }
    Ok(plan)
}

fn copy_install_tree(source:&Path,target:&Path)->Result<(),String>{
    if !source.is_dir(){return Ok(());}
    fs::create_dir_all(target).map_err(|error|format!("Не удалось создать {}: {error}",target.display()))?;
    for entry in fs::read_dir(source).map_err(|error|format!("Не удалось прочитать {}: {error}",source.display()))?{
        let entry=entry.map_err(|error|error.to_string())?;let kind=entry.file_type().map_err(|error|error.to_string())?;
        if kind.is_symlink(){continue;}
        let from=entry.path();let to=target.join(entry.file_name());
        if kind.is_dir(){copy_install_tree(&from,&to)?;}else if kind.is_file(){
            if let Some(parent)=to.parent(){fs::create_dir_all(parent).map_err(|error|error.to_string())?;}
            fs::copy(&from,&to).map_err(|error|format!("Не удалось сохранить файл загрузчика {}: {error}",to.display()))?;
        }
    }
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
async fn launch_profile(app: AppHandle, backend: State<'_, backend::BackendState>, id: String) -> Result<u32, String> {
    let plan=backend::prepare_profile_launch(&backend,&id).await?;
    let plan=install_loader_if_needed(app.clone(),&backend,&id,plan).await?;
    download_prepared_files(app.clone(),backend.root.clone(),plan["files"].clone()).await?;
    extract_natives(&plan)?;
    let mut request_data=plan["request"].clone();prepare_runtime(&backend.root,&plan,&mut request_data)?;
    let request:LaunchRequest=serde_json::from_value(request_data).map_err(|e|format!("Не удалось подготовить параметры Minecraft: {e}"))?;
    let pid=launch_minecraft(app.clone(),request)?;
    let _=backend::mark_profile_launched(&backend,&id);
    let _=app.emit("profile:played",json!({"id":id}));
    Ok(pid)
}

fn extract_natives(plan:&Value)->Result<(),String>{
    let game_dir=PathBuf::from(plan["gameDir"].as_str().ok_or("Не определена папка профиля")?);let native_dir=game_dir.join("natives");
    if native_dir.exists(){fs::remove_dir_all(&native_dir).map_err(|e|format!("Не удалось очистить нативные библиотеки: {e}"))?;}
    fs::create_dir_all(&native_dir).map_err(|e|e.to_string())?;
    for jar in plan["nativeJars"].as_array().into_iter().flatten().filter_map(Value::as_str){
        let file=fs::File::open(jar).map_err(|e|format!("Не найдена нативная библиотека: {e}"))?;
        let mut archive=ZipArchive::new(file).map_err(|e|format!("Повреждена нативная библиотека: {e}"))?;
        archive.extract(&native_dir).map_err(|e|format!("Не удалось распаковать нативную библиотеку: {e}"))?;
    }
    Ok(())
}

fn find_runtime_java(path:&Path,depth:u8)->Option<PathBuf>{
    if depth>6{return None;}for entry in fs::read_dir(path).ok()?.flatten(){let child=entry.path();let kind=entry.file_type().ok()?;if kind.is_symlink(){continue;}
        if kind.is_file()&&child.file_name().is_some_and(|name|name.eq_ignore_ascii_case("javaw.exe")){return Some(child);}
        if kind.is_dir(){if let Some(found)=find_runtime_java(&child,depth+1){return Some(found);}}
    }None
}

fn prepare_runtime(root:&Path,plan:&Value,request:&mut Value)->Result<(),String>{
    let Some(major)=plan["runtimeMajor"].as_u64() else{return Ok(())};
    let major=major as u32;let install=root.join("runtimes").join(format!("temurin-{major}"));
    if find_runtime_java(&install,0).is_none(){
        let archive_path=root.join("runtimes").join(format!("temurin-{major}.zip"));
        if !archive_path.is_file(){return Err(format!("Не найден архив Temurin Java {major}"));}
        let staging=root.join("runtimes").join(format!("temurin-{major}.extracting"));
        if staging.exists(){fs::remove_dir_all(&staging).map_err(|e|e.to_string())?;}
        fs::create_dir_all(&staging).map_err(|e|e.to_string())?;
        let file=fs::File::open(&archive_path).map_err(|e|e.to_string())?;let mut archive=ZipArchive::new(file).map_err(|e|format!("Архив Temurin повреждён: {e}"))?;
        archive.extract(&staging).map_err(|e|format!("Не удалось распаковать Java {major}: {e}"))?;
        if install.exists(){fs::remove_dir_all(&install).map_err(|e|e.to_string())?;}
        fs::rename(&staging,&install).map_err(|e|format!("Не удалось установить Java {major}: {e}"))?;
        let _=fs::remove_file(archive_path);
    }
    let java=find_runtime_java(&install,0).ok_or_else(||format!("Не удалось найти javaw.exe в Temurin Java {major}"))?;
    request["javaPath"]=json!(java.to_string_lossy());Ok(())
}

#[tauri::command(rename_all = "camelCase")]
async fn sync_friend_world(app:AppHandle,backend:State<'_,backend::BackendState>,pending:State<'_,PendingLaunches>,pack:Value)->Result<Value,String>{
    let result=backend::prepare_friend_world(&backend,&pack).await?;
    let profile_id=result["profileId"].as_str().ok_or("Не указан ID сборки друга")?.to_owned();
    let plan=install_loader_if_needed(app.clone(),&backend,&profile_id,result["plan"].clone()).await?;
    download_prepared_files(app.clone(),backend.root.clone(),plan["files"].clone()).await?;extract_natives(&plan)?;
    let mut request_data=plan["request"].clone();prepare_runtime(&backend.root,&plan,&mut request_data)?;
    let request:LaunchRequest=serde_json::from_value(request_data).map_err(|e|format!("Не удалось подготовить параметры Minecraft: {e}"))?;
    let mut random=[0u8;32];getrandom::fill(&mut random).map_err(|e|format!("Не удалось создать ключ запуска: {e}"))?;
    let pending_id=random.iter().map(|byte|format!("{byte:02x}")).collect::<String>();
    let minecraft_version=pack["mc"].as_str().unwrap_or("").to_owned();
    if minecraft_version.is_empty(){return Err("В сборке друга не указана версия Minecraft".into());}
    let mut pending_map=pending.0.lock().map_err(|_|"Хранилище запуска заблокировано")?;
    pending_map.retain(|_,entry|entry.created_at.elapsed()<std::time::Duration::from_secs(600));
    pending_map.insert(pending_id.clone(),PendingLaunch{request,profile_id,minecraft_version:minecraft_version.clone(),created_at:Instant::now()});
    Ok(json!({"profileId":result["profileId"],"profileName":result["profileName"],"launchSpec":{"pendingId":pending_id,"minecraftVersion":minecraft_version}}))
}

#[tauri::command(rename_all = "camelCase")]
fn launch_friend_world(app:AppHandle,backend:State<'_,backend::BackendState>,pending:State<'_,PendingLaunches>,pending_id:String,local_port:u16,minecraft_version:String)->Result<u32,String>{
    if local_port==0{return Err("P2P-туннель не вернул корректный локальный порт".into());}
    let (mut launch,profile_id)= {
        let mut requests=pending.0.lock().map_err(|_|"Хранилище запуска заблокировано")?;
        let request=requests.remove(&pending_id).ok_or("Параметры подключения истекли. Подключитесь к другу снова.")?;
        if request.created_at.elapsed()>std::time::Duration::from_secs(600){return Err("Параметры подключения истекли. Подключитесь к другу снова.".into());}
        if request.minecraft_version!=minecraft_version{return Err("Версия Minecraft не совпадает с подготовленной сборкой".into());}
        (request.request,request.profile_id)
    };
    let mut cleaned=Vec::new();
    let mut skip=0;
    for argument in launch.game_args.drain(..){
        if skip>0{skip-=1;continue;}
        if matches!(argument.as_str(),"--server"|"--port"|"--quickPlayMultiplayer") {skip=1;continue;}
        cleaned.push(argument);
    }
    let parts:Vec<_>=minecraft_version.split('.').collect();
    let minor=parts.get(1).and_then(|part|part.parse::<u32>().ok()).ok_or("Некорректная версия Minecraft")?;
    let major=parts.first().and_then(|part|part.parse::<u32>().ok()).ok_or("Некорректная версия Minecraft")?;
    let uses_quick_play=major>1||(major==1&&minor>=20);
    if uses_quick_play {cleaned.extend(["--quickPlayMultiplayer".into(),format!("127.0.0.1:{local_port}")]);}
    else {cleaned.extend(["--server".into(),"127.0.0.1".into(),"--port".into(),local_port.to_string()]);}
    launch.game_args=cleaned;
    let pid=launch_minecraft(app.clone(),launch)?;
    let _=backend::mark_profile_launched(&backend,&profile_id);
    let _=app.emit("profile:played",json!({"id":profile_id}));
    Ok(pid)
}

#[tauri::command]
async fn api(app: AppHandle, backend: State<'_, backend::BackendState>, channel: String, arg: Option<Value>) -> Result<Value, String> {
    backend::dispatch(&app, &backend, &channel, arg).await
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            app.manage(backend::BackendState::new(app.handle()).map_err(std::io::Error::other)?);
            app.manage(p2p::P2pState::default());
            app.manage(PendingLaunches::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            api,
            download_files,
            pause_downloads,
            resume_downloads,
            launch_minecraft,
            launch_profile,
            sync_friend_world,
            launch_friend_world,
            p2p::start_host_tunnel,
            p2p::connect_to_friend,
            p2p::stop_p2p_tunnel,
            p2p::p2p_status,
            p2p::ping_friend
        ])
        .run(tauri::generate_context!())
        .expect("error while running OsyLauncher Tauri");
}
