use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

use reqwest::Client;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use md5::Md5;
use serde_json::{json, Map, Value};
use sha1::{Digest, Sha1};
use sha2::Sha256;
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
use crate::secure_store;
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};
use tokio::{io::{AsyncReadExt, AsyncWriteExt}, net::TcpListener, time::timeout};
use std::time::Duration;
#[cfg(windows)]
use std::os::windows::process::CommandExt;

pub struct BackendState {
    pub root: PathBuf,
    config_path: PathBuf,
    config: Mutex<Value>,
}

impl BackendState {
    pub fn new(app: &AppHandle) -> Result<Self, String> {
        let root = launcher_root(app)?;
        fs::create_dir_all(&root).map_err(|e| format!("Не удалось создать папку лаунчера: {e}"))?;
        let config_path = root.join("config.json");
        let mut config = default_config(&root);

        if config_path.is_file() {
            if let Ok(contents) = fs::read_to_string(&config_path) {
                if let Ok(saved) = serde_json::from_str::<Value>(&contents) {
                    merge_config(&mut config, saved);
                }
            }
        } else if let Some(legacy) = legacy_config_path(&root, app) {
            if legacy.is_file() {
                if let Ok(contents) = fs::read_to_string(&legacy) {
                    if let Ok(saved) = serde_json::from_str::<Value>(&contents) {
                        merge_config(&mut config, saved);
                    }
                }
            }
        }
        normalize_config(&mut config, &root);
        if !secure_store::exists(&root, MICROSOFT_REFRESH_KEY) {
            let mut migrated = false;
            if let Some(encoded) = config.get("account").and_then(|account| account.get("refreshEncrypted")).and_then(Value::as_str) {
                if let Ok(bytes) = STANDARD.decode(encoded) {
                    migrated = secure_store::import_legacy_dpapi(&root, MICROSOFT_REFRESH_KEY, &bytes).is_ok();
                }
            }
            if !migrated {
                if let Some(refresh) = config.get("account").and_then(|account| account.get("refresh")).and_then(Value::as_str) {
                    let _ = secure_store::set(&root, MICROSOFT_REFRESH_KEY, refresh);
                }
            }
        }
        if let Some(account) = config["account"].as_object_mut() {
            account.remove("refreshEncrypted");
            account.remove("refresh");
        }
        let state = Self { root, config_path, config: Mutex::new(config) };
        state.save()?;
        Ok(state)
    }

    fn config(&self) -> Result<Value, String> {
        self.config.lock().map(|v| v.clone()).map_err(|_| "Хранилище настроек заблокировано".into())
    }

    fn save(&self) -> Result<(), String> {
        let contents = {
            let cfg = self.config.lock().map_err(|_| "Хранилище настроек заблокировано")?;
            serde_json::to_vec_pretty(&*cfg).map_err(|e| e.to_string())?
        };
        let temp = self.config_path.with_extension("json.tmp");
        fs::write(&temp, contents).map_err(|e| format!("Не удалось сохранить настройки: {e}"))?;
        fs::rename(&temp, &self.config_path).map_err(|e| format!("Не удалось обновить настройки: {e}"))
    }

    fn update(&self, f: impl FnOnce(&mut Value) -> Result<Value, String>) -> Result<Value, String> {
        let result = {
            let mut cfg = self.config.lock().map_err(|_| "Хранилище настроек заблокировано")?;
            let result = f(&mut cfg)?;
            let contents = serde_json::to_vec_pretty(&*cfg).map_err(|e| e.to_string())?;
            fs::write(self.config_path.with_extension("json.tmp"), contents)
                .map_err(|e| format!("Не удалось сохранить настройки: {e}"))?;
            fs::rename(self.config_path.with_extension("json.tmp"), &self.config_path)
                .map_err(|e| format!("Не удалось обновить настройки: {e}"))?;
            result
        };
        Ok(result)
    }

    pub fn public_state(&self) -> Result<Value, String> {
        let cfg = self.config()?;
        let profiles: Vec<Value> = cfg["profiles"].as_array().into_iter().flatten().filter(|profile|profile["ephemeral"]!=true).map(|profile| {
            let mut item=profile.clone();
            if let Some(relative)=profile["cover"].as_str(){
                let path=self.root.join(relative);
                if path.starts_with(self.root.join("profile-covers")) {
                    if let Ok(bytes)=fs::read(&path){
                        let mime=match path.extension().and_then(|v|v.to_str()).unwrap_or(""){"png"=>"image/png","webp"=>"image/webp",_=>"image/jpeg"};
                        item["coverUrl"]=json!(format!("data:{mime};base64,{}",STANDARD.encode(bytes)));
                    }
                }
            }
            item
        }).collect();
        let avatar=cfg["avatar"].as_str().and_then(|relative|{let path=self.root.join(relative);if !path.starts_with(self.root.join("avatars")){return None;}let bytes=fs::read(&path).ok()?;let mime=match path.extension().and_then(|v|v.to_str())?{"png"=>"image/png","jpg"|"jpeg"=>"image/jpeg","webp"=>"image/webp","bmp"=>"image/bmp",_=>return None};Some(format!("data:{mime};base64,{}",STANDARD.encode(bytes)))}).unwrap_or_default();
        Ok(json!({
            "profiles": profiles, "s": cfg["s"], "root": self.root,
            "java": cfg["java"], "lastProfileId": cfg["lastProfileId"],
            "gamePresence": cfg["gamePresence"], "onboardingComplete": cfg["onboardingComplete"],
            "tokenProtection": cfg["account"]["type"] == "ms" && cfg!(windows) && secure_store::exists(&self.root, MICROSOFT_REFRESH_KEY),
            "account": cfg["account"].as_object().map(|a| json!({"type":a.get("type"),"name":a.get("name")})),
            "avatar": avatar
        }))
    }
}

fn launcher_root(_app: &AppHandle) -> Result<PathBuf, String> {
    #[cfg(windows)]
    {
        if let Some(appdata) = std::env::var_os("APPDATA") {
            let appdata = PathBuf::from(appdata);
            if appdata.to_string_lossy().is_ascii() {
                return Ok(appdata.join(".osylauncher"));
            }
        }
        let common = std::env::var_os("ProgramData").map(PathBuf::from).unwrap_or_else(|| PathBuf::from(r"C:\Users\Public"));
        Ok(common.join(".osylauncher"))
    }
    #[cfg(not(windows))]
    {
        _app.path().app_data_dir().map_err(|e| e.to_string())
    }
}

fn legacy_config_path(root: &Path, app: &AppHandle) -> Option<PathBuf> {
    #[cfg(windows)]
    {
        let appdata = std::env::var_os("APPDATA").map(PathBuf::from)?.join(".osylauncher");
        if appdata != root { return Some(appdata.join("config.json")); }
    }
    let _ = (root, app);
    None
}

fn default_config(root: &Path) -> Value {
    json!({
        "profiles": [], "s": {
            "ram": 4, "javaPath":"", "jvmArgs":"", "width":854, "height":480,
            "fullscreen":false, "tray":true, "hideOnLaunch":true, "autostart":false,
            "chatPort":25599, "autoPortMapping":false, "socialUsername":"",
            "turnCredentialUrl":"", "turnDisabled":false
        },
        "root":root, "java":0, "lastProfileId":null, "onboardingComplete":false,
        "gamePresence":{"playing":false}, "account":null, "avatar":"", "locale":"ru",
        "loaders":{}, "actionHistory":[], "friends":[], "chats":{}
    })
}

fn merge_config(target: &mut Value, saved: Value) {
    if let (Some(dst), Some(src)) = (target.as_object_mut(), saved.as_object()) {
        for (key, value) in src { dst.insert(key.clone(), value.clone()); }
    }
}

fn normalize_config(cfg: &mut Value, root: &Path) {
    if !cfg["profiles"].is_array() { cfg["profiles"] = json!([]); }
    if !cfg["s"].is_object() { cfg["s"] = default_config(root)["s"].clone(); }
    if !cfg["actionHistory"].is_array() { cfg["actionHistory"] = json!([]); }
    cfg["root"] = json!(root);
    cfg["java"] = json!(0);
    if cfg.get("gamePresence").is_none() { cfg["gamePresence"] = json!({"playing":false}); }
}

fn profile_index(cfg: &Value, id: &str) -> Result<usize, String> {
    cfg["profiles"].as_array().and_then(|items| items.iter().position(|p| p["id"].as_str() == Some(id)))
        .ok_or_else(|| "Сборка не найдена".into())
}

fn profile_dir(root: &Path, id: &str) -> Result<PathBuf, String> {
    if id.is_empty() || id.len() > 80 || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') {
        return Err("Некорректный ID сборки".into());
    }
    Ok(root.join("instances").join(id))
}

fn record(cfg: &mut Value, action: &str, detail: &str) {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
    let item = json!({"id":format!("{now}"),"action":action,"detail":detail.chars().take(160).collect::<String>(),"at":chrono_now()});
    let history = cfg["actionHistory"].as_array_mut().expect("normalized history");
    history.insert(0, item);
    history.truncate(120);
}

fn chrono_now() -> String {
    // RFC3339 UTC without another runtime dependency.
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
    let datetime = time::OffsetDateTime::from_unix_timestamp(secs as i64).unwrap_or(time::OffsetDateTime::UNIX_EPOCH);
    datetime.format(&time::format_description::well_known::Rfc3339).unwrap_or_default()
}

const MICROSOFT_CLIENT_ID: &str = "00000000402b5328";
const MICROSOFT_REFRESH_KEY: &str = "osy-microsoft";

#[derive(Clone)]
struct MicrosoftMinecraftAuth {
    username: String,
    uuid: String,
    access_token: String,
    xuid: String,
    refresh_token: String,
}

async fn read_auth_json(response: reqwest::Response, service: &str) -> Result<Value, String> {
    let status = response.status();
    let text = response.text().await.map_err(|error| format!("{service}: {error}"))?;
    if !status.is_success() {
        let details = serde_json::from_str::<Value>(&text).ok()
            .and_then(|value| value.get("error_description").or_else(|| value.get("error")).and_then(Value::as_str).map(str::to_owned))
            .unwrap_or_else(|| format!("HTTP {status}"));
        return Err(format!("{service}: {details}"));
    }
    serde_json::from_str(&text).map_err(|error| format!("{service} вернул некорректный ответ: {error}"))
}

async fn microsoft_finish_login(client: &Client, microsoft_token: &str, refresh_token: &str) -> Result<MicrosoftMinecraftAuth, String> {
    let xbl_response = client.post("https://user.auth.xboxlive.com/user/authenticate")
        .json(&json!({"Properties":{"AuthMethod":"RPS","SiteName":"user.auth.xboxlive.com","RpsTicket":format!("d={microsoft_token}")},"RelyingParty":"http://auth.xboxlive.com","TokenType":"JWT"}))
        .send().await.map_err(|error| format!("Не удалось войти в Xbox Live: {error}"))?;
    let xbl = read_auth_json(xbl_response, "Xbox Live").await?;
    let xbl_token = xbl["Token"].as_str().ok_or("Xbox Live не выдал токен")?;
    let xsts_response = client.post("https://xsts.auth.xboxlive.com/xsts/authorize")
        .json(&json!({"Properties":{"SandboxId":"RETAIL","UserTokens":[xbl_token]},"RelyingParty":"rp://api.minecraftservices.com/","TokenType":"JWT"}))
        .send().await.map_err(|error| format!("Не удалось подтвердить Xbox-аккаунт: {error}"))?;
    let xsts = read_auth_json(xsts_response, "Xbox XSTS").await?;
    let xsts_token = xsts["Token"].as_str().ok_or("Xbox не выдал XSTS-токен")?;
    let user_hash = xsts["DisplayClaims"]["xui"][0]["uhs"].as_str().ok_or("Xbox не подтвердил пользователя")?;
    let xuid = xsts["DisplayClaims"]["xui"][0]["xid"].as_str().unwrap_or("").to_owned();
    let minecraft_response = client.post("https://api.minecraftservices.com/authentication/login_with_xbox")
        .json(&json!({"identityToken":format!("XBL3.0 x={user_hash};{xsts_token}")}))
        .send().await.map_err(|error| format!("Не удалось войти в Minecraft Services: {error}"))?;
    let minecraft = read_auth_json(minecraft_response, "Minecraft Services").await?;
    let access_token = minecraft["access_token"].as_str().ok_or("Minecraft Services не выдал игровой токен")?.to_owned();
    let profile_response = client.get("https://api.minecraftservices.com/minecraft/profile").bearer_auth(&access_token)
        .send().await.map_err(|error| format!("Не удалось проверить профиль Minecraft: {error}"))?;
    if profile_response.status() == reqwest::StatusCode::NOT_FOUND {
        return Err("У этого Microsoft-аккаунта нет профиля Minecraft Java Edition".into());
    }
    let profile = read_auth_json(profile_response, "Профиль Minecraft").await?;
    let username = profile["name"].as_str().ok_or("В профиле Minecraft отсутствует имя")?.to_owned();
    let raw_uuid = profile["id"].as_str().ok_or("В профиле Minecraft отсутствует UUID")?;
    if raw_uuid.len() != 32 || !raw_uuid.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("Minecraft Services вернул некорректный UUID".into());
    }
    let uuid = format!("{}-{}-{}-{}-{}", &raw_uuid[..8], &raw_uuid[8..12], &raw_uuid[12..16], &raw_uuid[16..20], &raw_uuid[20..]);
    Ok(MicrosoftMinecraftAuth { username, uuid, access_token, xuid, refresh_token: refresh_token.to_owned() })
}

async fn microsoft_refresh(client: &Client, refresh_token: &str) -> Result<MicrosoftMinecraftAuth, String> {
    let response = client.post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[("client_id", MICROSOFT_CLIENT_ID), ("grant_type", "refresh_token"), ("refresh_token", refresh_token), ("scope", "XboxLive.signin offline_access")])
        .send().await.map_err(|error| format!("Не удалось обновить вход Microsoft: {error}"))?;
    let tokens = read_auth_json(response, "Вход Microsoft").await?;
    let access = tokens["access_token"].as_str().ok_or("Microsoft не выдал access token")?;
    let rotated = tokens["refresh_token"].as_str().unwrap_or(refresh_token);
    microsoft_finish_login(client, access, rotated).await
}

fn random_urlsafe(size: usize) -> Result<String, String> {
    let mut bytes = vec![0u8; size];
    getrandom::fill(&mut bytes).map_err(|error| format!("Не удалось создать безопасный OAuth state: {error}"))?;
    Ok(base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes))
}

async fn microsoft_interactive_login(app: &AppHandle, client: &Client) -> Result<MicrosoftMinecraftAuth, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.map_err(|error| format!("Не удалось открыть локальный порт входа Microsoft: {error}"))?;
    let port = listener.local_addr().map_err(|error| error.to_string())?.port();
    let redirect = format!("http://localhost:{port}/callback");
    let state = random_urlsafe(32)?;
    let verifier = random_urlsafe(48)?;
    let challenge = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let mut authorize = reqwest::Url::parse("https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize").map_err(|error| error.to_string())?;
    authorize.query_pairs_mut()
        .append_pair("client_id", MICROSOFT_CLIENT_ID)
        .append_pair("response_type", "code")
        .append_pair("response_mode", "query")
        .append_pair("redirect_uri", &redirect)
        .append_pair("scope", "XboxLive.signin offline_access")
        .append_pair("prompt", "select_account")
        .append_pair("state", &state)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256");
    app.opener().open_url(authorize.as_str(), None::<&str>).map_err(|error| format!("Не удалось открыть вход Microsoft: {error}"))?;

    let callback = async {
        let (mut socket, _) = listener.accept().await.map_err(|error| error.to_string())?;
        let mut request = vec![0u8; 8192];
        let mut size = 0;
        loop {
            if size == request.len() { return Err("Ответ Microsoft превышает допустимый размер".into()); }
            let count = timeout(Duration::from_secs(60), socket.read(&mut request[size..])).await
                .map_err(|_| "Microsoft не вернул страницу входа вовремя".to_owned())?
                .map_err(|error| error.to_string())?;
            if count == 0 { return Err("Браузер закрыл соединение до завершения входа".into()); }
            size += count;
            if request[..size].windows(4).any(|bytes| bytes == b"\r\n\r\n") { break; }
        }
        let first_line = String::from_utf8_lossy(&request[..size]).lines().next().unwrap_or("").to_owned();
        let target = first_line.split_whitespace().nth(1).ok_or("Некорректный ответ Microsoft")?;
        let callback_url = reqwest::Url::parse(&format!("http://localhost{target}")).map_err(|_| "Некорректный ответ Microsoft")?;
        let params: std::collections::HashMap<String, String> = callback_url.query_pairs().map(|(key,value)|(key.into_owned(),value.into_owned())).collect();
        let html = "<!doctype html><meta charset=utf-8><title>OsyLauncher</title><p>Вход завершён. Можно закрыть эту вкладку и вернуться в OsyLauncher.</p>";
        let response = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{}", html.len(), html);
        let _ = socket.write_all(response.as_bytes()).await;
        if params.get("state") != Some(&state) { return Err("Microsoft вернул неверное состояние OAuth-запроса".into()); }
        if let Some(error) = params.get("error") { return Err(format!("Вход Microsoft отменён или отклонён: {}", params.get("error_description").unwrap_or(error))); }
        params.get("code").cloned().ok_or("Microsoft не вернул код авторизации".into())
    };
    let code = timeout(Duration::from_secs(300), callback).await
        .map_err(|_| "Вход Microsoft не завершён за 5 минут".to_owned())??;
    let response = client.post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[("client_id", MICROSOFT_CLIENT_ID), ("grant_type", "authorization_code"), ("code", &code), ("redirect_uri", &redirect), ("code_verifier", &verifier), ("scope", "XboxLive.signin offline_access")])
        .send().await.map_err(|error| format!("Не удалось завершить вход Microsoft: {error}"))?;
    let tokens = read_auth_json(response, "Вход Microsoft").await?;
    let access = tokens["access_token"].as_str().ok_or("Microsoft не выдал access token")?;
    let refresh = tokens["refresh_token"].as_str().ok_or("Microsoft не выдал refresh token")?;
    microsoft_finish_login(client, access, refresh).await
}

fn save_microsoft_account(state: &BackendState, auth: &MicrosoftMinecraftAuth) -> Result<Value, String> {
    secure_store::set(&state.root, MICROSOFT_REFRESH_KEY, &auth.refresh_token)?;
    state.update(|config| {
        config["account"] = json!({"type":"ms","name":auth.username,"uuid":auth.uuid});
        record(config, "Выполнен вход Microsoft", &auth.username);
        Ok(config.clone())
    })?;
    state.public_state()
}

async fn login_microsoft(app: &AppHandle, state: &BackendState) -> Result<Value, String> {
    let client = Client::builder().user_agent("OsyLauncher/1.8.21").build().map_err(|error| error.to_string())?;
    if let Some(refresh) = secure_store::get(&state.root, MICROSOFT_REFRESH_KEY)? {
        if let Ok(auth) = microsoft_refresh(&client, &refresh).await {
            return save_microsoft_account(state, &auth);
        }
    }
    let auth = microsoft_interactive_login(app, &client).await?;
    save_microsoft_account(state, &auth)
}

async fn active_microsoft_auth(state: &BackendState) -> Result<MicrosoftMinecraftAuth, String> {
    let refresh = secure_store::get(&state.root, MICROSOFT_REFRESH_KEY)?
        .ok_or("Войдите в Microsoft-аккаунт перед запуском игры")?;
    let client = Client::builder().user_agent("OsyLauncher/1.8.21").build().map_err(|error| error.to_string())?;
    let auth = microsoft_refresh(&client, &refresh).await.map_err(|error| format!("Не удалось обновить вход Microsoft: {error}. Войдите в аккаунт ещё раз."))?;
    secure_store::set(&state.root, MICROSOFT_REFRESH_KEY, &auth.refresh_token)?;
    Ok(auth)
}

pub async fn dispatch(app: &AppHandle, state: &BackendState, channel: &str, arg: Option<Value>) -> Result<Value, String> {
    let arg = arg.unwrap_or(Value::Null);
    let cfg = state.config()?;
    let client = Client::builder().user_agent("OsyLauncher/1.8.21").build().map_err(|e| e.to_string())?;
    match channel {
        "state" => state.public_state(),
        "versions" => {
            let manifest: Value = client.get("https://launchermeta.mojang.com/mc/game/version_manifest_v2.json").send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?.json().await.map_err(|e| e.to_string())?;
            Ok(Value::Array(manifest["versions"].as_array().into_iter().flatten().map(|v| json!({"id":v["id"],"type":v["type"],"releaseTime":v["releaseTime"]})).collect()))
        }
        "activity:list" => Ok(json!(cfg["actionHistory"].as_array().cloned().unwrap_or_default().into_iter().take(80).collect::<Vec<_>>())),
        "crash:analyze" => {
            let code = arg["code"].as_i64().map(|value| value.to_string()).or_else(|| arg["code"].as_str().map(str::to_owned)).unwrap_or_default();
            let hint = arg["hint"].as_str().unwrap_or("");
            let diagnosis = if hint.to_ascii_lowercase().contains("outofmemory") || hint.to_ascii_lowercase().contains("memory") {
                "Игра завершилась из-за нехватки памяти. Увеличьте выделенную RAM или закройте другие приложения."
            } else if code == "0" {
                "Игра завершилась без ошибки. Если окно появилось неожиданно, проверьте последний журнал Minecraft."
            } else if code == "-1073741819" || code == "3221225477" {
                "Игра завершилась с ошибкой нативного компонента. Проверьте драйвер видеокарты, Java и моды."
            } else {
                "Minecraft завершился с ошибкой. Последний журнал ниже поможет определить несовместимый мод, Java или графический драйвер."
            };
            let mut excerpt = String::new();
            if let Some(profile_id) = cfg["lastProfileId"].as_str() {
                if let Ok(dir) = profile_dir(&state.root, profile_id) {
                    if let Ok(entries) = fs::read_dir(dir.join("logs")) {
                        let latest = entries.flatten().map(|entry| entry.path())
                            .filter(|path| path.is_file() && path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("log")))
                            .filter_map(|path| fs::metadata(&path).ok().and_then(|meta| meta.modified().ok().map(|modified| (modified, path))))
                            .max_by_key(|(modified, _)| *modified).map(|(_, path)| path);
                        if let Some(path) = latest {
                            if let Ok(bytes) = fs::read(path) {
                                let text = String::from_utf8_lossy(&bytes);
                                excerpt = text.chars().rev().take(12000).collect::<String>().chars().rev().collect();
                            }
                        }
                    }
                }
            }
            if excerpt.is_empty() && !hint.is_empty() { excerpt = hint.chars().take(12000).collect(); }
            Ok(json!({"diagnosis":diagnosis,"excerpt":excerpt,"code":code}))
        },
        "onboarding:complete" => state.update(|c| { c["onboardingComplete"]=json!(true); Ok(json!(true)) }),
        "locale:set" => state.update(|c| { let locale=arg.as_str().unwrap_or("ru"); let locale=if ["ru","en","es","de","fr","pl"].contains(&locale) {locale} else {"ru"}; c["locale"]=json!(locale); Ok(json!(locale)) }),
        "config:set" => state.update(|c| {
            let patch=arg.as_object().ok_or("Некорректные параметры")?;
            for (key,value) in patch {
                match key.as_str() {
                    "ram" => { let v=value.as_i64().or_else(||value.as_str().and_then(|s|s.parse().ok())).ok_or("Некорректная память")?; if !(1..=64).contains(&v) { return Err("Память должна быть от 1 до 64 ГБ".into()); } c["s"][key]=json!(v); },
                    "width" | "height" | "chatPort" => { let v=value.as_i64().or_else(||value.as_str().and_then(|s|s.parse().ok())).ok_or("Некорректное число")?; let valid=match key.as_str(){"width"=>(640..=7680).contains(&v),"height"=>(360..=4320).contains(&v),_=>(1024..=65535).contains(&v)}; if !valid{return Err("Значение параметра вне допустимого диапазона".into());} c["s"][key]=json!(v); },
                    "fullscreen"|"tray"|"hideOnLaunch"|"autostart"|"autoPortMapping"|"turnDisabled" => c["s"][key]=json!(value.as_bool().unwrap_or(false)),
                    "javaPath"|"jvmArgs"|"socialUsername"|"turnCredentialUrl" => { let text=value.as_str().unwrap_or("").trim(); if key=="socialUsername" && text.chars().count()>24{return Err("Имя в друзьях должно быть не длиннее 24 символов".into());} c["s"][key]=json!(text.chars().take(if key=="socialUsername" {24} else {500}).collect::<String>()); },
                    _ => {}
                }
            }
            Ok(c.clone())
        }).and_then(|_| state.public_state()),
        "profile:add" => state.update(|c| {
            let name=arg["name"].as_str().unwrap_or("").trim(); let mc=arg["mc"].as_str().unwrap_or("").trim(); let loader=arg["loader"].as_str().unwrap_or("vanilla");
            if name.is_empty() || name.chars().count()>80 || name.chars().any(char::is_control) {return Err("Введите название сборки длиной до 80 символов".into());}
            if mc.is_empty() || mc.len()>30 || !mc.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'.'||b==b'_'||b==b'-') || !mc.bytes().any(|b|b.is_ascii_digit()){return Err("Некорректная версия Minecraft".into());}
            if !["vanilla","fabric","quilt","forge","neoforge"].contains(&loader){return Err("Некорректный загрузчик модов".into());}
            let id=format!("{:x}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis());
            let profile=json!({"id":id,"name":name,"mc":mc,"type":arg["type"].as_str().unwrap_or("release"),"loader":loader});
            fs::create_dir_all(profile_dir(&state.root,&id)?.join("mods")).map_err(|e|e.to_string())?;
            c["profiles"].as_array_mut().ok_or("Некорректный список сборок")?.push(profile);
            record(c,"Создан профиль",name); Ok(c.clone())
        }).and_then(|_| state.public_state()),
        "profile:rename" => state.update(|c| {
            let id=arg["id"].as_str().unwrap_or("");let name=arg["name"].as_str().unwrap_or("").trim(); if name.is_empty()||name.chars().count()>48||name.chars().any(|v|v.is_control()||"\\/:".contains(v)){return Err("Введите название длиной до 48 символов".into());}
            let i=profile_index(c,id)?; c["profiles"][i]["name"]=json!(name); record(c,"Профиль переименован",name); Ok(c.clone())
        }).and_then(|_|state.public_state()),
        "profile:duplicate" => {
            let id=arg.as_str().unwrap_or("");let original_index=profile_index(&cfg,id)?;let original=cfg["profiles"][original_index].clone();
            let new_id=format!("d{:x}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis());
            let mut duplicate=original.clone();duplicate["id"]=json!(new_id);duplicate["name"]=json!(format!("{} (копия)",original["name"].as_str().unwrap_or("Сборка")));duplicate["lastPlayed"]=Value::Null;duplicate.as_object_mut().map(|v|{v.remove("cover");v.remove("coverUrl");});
            let source=profile_dir(&state.root,id)?;let target=profile_dir(&state.root,&new_id)?;
            if source.exists(){copy_tree(&source,&target)?;}else{fs::create_dir_all(&target).map_err(|e|e.to_string())?;}
            state.update(|c|{c["profiles"].as_array_mut().ok_or("Некорректный список сборок")?.push(duplicate);record(c,"Профиль скопирован",original["name"].as_str().unwrap_or(""));Ok(c.clone())})?;
            Ok(json!({"state":state.public_state()?,"profileId":new_id}))
        },
        "profile:cover:set" => {
            let id=arg["id"].as_str().or(arg.as_str()).unwrap_or("");profile_index(&cfg,id)?;let url=arg["data"].as_str().ok_or("Изображение обложки не выбрано")?;
            let (mime,payload)=url.split_once(",").ok_or("Некорректное изображение")?;let bytes=STANDARD.decode(payload).map_err(|_|"Некорректное изображение")?;if bytes.len()>8*1024*1024{return Err("Размер обложки не должен превышать 8 МиБ".into());}
            let ext=if mime.contains("png") {"png"} else if mime.contains("webp") {"webp"} else if mime.contains("jpeg") {"jpg"} else {return Err("Поддерживаются PNG, JPG и WebP".into())};
            let covers=state.root.join("profile-covers");fs::create_dir_all(&covers).map_err(|e|e.to_string())?;let file=covers.join(format!("{id}.{ext}"));fs::write(&file,bytes).map_err(|e|e.to_string())?;
            state.update(|c|{let idx=profile_index(c,id)?;c["profiles"][idx]["cover"]=json!(file.strip_prefix(&state.root).unwrap_or(&file).to_string_lossy());Ok(c.clone())})?;Ok(state.public_state()?)
        },
        "profile:cover:clear" => state.update(|c| {let id=arg.as_str().unwrap_or("");let i=profile_index(c,id)?;if let Some(rel)=c["profiles"][i]["cover"].as_str(){let path=state.root.join(rel);if path.starts_with(state.root.join("profile-covers")){let _=fs::remove_file(path);}}c["profiles"][i].as_object_mut().map(|p|{p.remove("cover");p.remove("coverUrl");});Ok(c.clone())}).and_then(|_|state.public_state()),
        "profile:del" => {
            let id=arg.as_str().or(arg["id"].as_str()).unwrap_or("").to_string(); let delete_files=arg["deleteFiles"].as_bool().unwrap_or(false);
            if delete_files { let dir=profile_dir(&state.root,&id)?; if dir.exists(){fs::remove_dir_all(&dir).map_err(|e|e.to_string())?;} }
            state.update(|c| {let i=profile_index(c,&id)?;let name=c["profiles"][i]["name"].as_str().unwrap_or("").to_string();c["profiles"].as_array_mut().unwrap().remove(i);if c["lastProfileId"].as_str()==Some(&id){c["lastProfileId"]=Value::Null;}record(c,"Удалён профиль",&name);Ok(c.clone())}).and_then(|_|state.public_state())
        },
        "profile:path" => {let id=arg.as_str().unwrap_or("");profile_index(&cfg,id)?;Ok(json!(profile_dir(&state.root,id)?.to_string_lossy()))},
        "profile:open"|"folder:open"|"log:open"|"mods:folder" => {
            let path=match channel {"folder:open"=>state.root.clone(),"log:open"=>state.root.join("logs"),"mods:folder"=>{let id=arg["pid"].as_str().or(arg.as_str()).unwrap_or("");profile_index(&cfg,id)?;profile_dir(&state.root,id)?.join("mods")},_=>{let id=arg.as_str().unwrap_or("");profile_index(&cfg,id)?;profile_dir(&state.root,id)?}};
            fs::create_dir_all(&path).map_err(|e|e.to_string())?; app.opener().open_path(path.to_string_lossy(),None::<&str>).map_err(|e|e.to_string())?;Ok(json!(true))
        },
        "profile:delete-files" => {let id=arg.as_str().unwrap_or("");profile_index(&cfg,id)?;let dir=profile_dir(&state.root,id)?;if dir.exists(){fs::remove_dir_all(dir).map_err(|e|e.to_string())?;}Ok(json!(true))},
        "profile:check" => {
            let profile=profile_for(&cfg,&arg)?;let dir=profile_dir(&state.root,profile["id"].as_str().unwrap_or(""))?;
            let mut issues=Vec::new();
            if !dir.join(".osy-installed.json").is_file() { issues.push(json!({"level":"warning","key":"game-files-missing"})); }
            if cfg["account"].is_null() { issues.push(json!({"level":"warning","key":"account-not-signed-in"})); }
            if cfg["s"]["javaPath"].as_str().unwrap_or("").is_empty() { issues.push(json!({"level":"warning","key":"java-not-selected"})); }
            Ok(json!({"issues":issues,"hasWarnings":!issues.is_empty()}))
        },
        "profile:repair" => {
            let profile=profile_for(&cfg,&arg)?;let mods=profile_dir(&state.root,profile["id"].as_str().unwrap_or(""))?.join("mods");
            fs::create_dir_all(&mods).map_err(|e|e.to_string())?;
            let manifest_path=mods.join(".osy-mods.json");let mut manifest=read_manifest(&manifest_path);let before=manifest.len();
            manifest.retain(|file,_| mods.join(file).is_file() && Path::new(file).file_name().and_then(|x|x.to_str())==Some(file));
            fs::write(&manifest_path,serde_json::to_vec_pretty(&manifest).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;
            let actual=fs::read_dir(&mods).map_err(|e|e.to_string())?.flatten().filter(|e|e.path().extension().is_some_and(|x|x.eq_ignore_ascii_case("jar"))).count();
            Ok(json!({"repairedMods":before-manifest.len(),"untrackedMods":actual.saturating_sub(manifest.len())}))
        },
        "profile:export" => export_profile(state,&cfg,&arg),
        "profile:import" => import_profile(state,&cfg,&arg),
        "profile:settings:set" => state.update(|c| {let id=arg["id"].as_str().unwrap_or("");let i=profile_index(c,id)?;c["profiles"][i]["settings"]=arg["settings"].clone();Ok(c.clone())}).and_then(|_|state.public_state()),
        "profile:reorder" => state.update(|c| {let id=arg["id"].as_str().unwrap_or("");let i=profile_index(c,id)?;let delta=arg["direction"].as_i64().unwrap_or(0).signum();let items=c["profiles"].as_array_mut().unwrap();let dest=(i as i64+delta).clamp(0,items.len().saturating_sub(1) as i64) as usize;let item=items.remove(i);items.insert(dest,item);Ok(c.clone())}).and_then(|_|state.public_state()),
        "login:offline" => {let name=arg.as_str().unwrap_or("").trim();if name.len()<3||name.len()>16||!name.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'_'){return Err("Ник должен содержать 3–16 символов: латиница, цифры или _".into());}secure_store::remove(&state.root,MICROSOFT_REFRESH_KEY)?;state.update(|c|{c["account"]=json!({"type":"offline","name":name,"uuid":offline_uuid(name)});Ok(c.clone())}).and_then(|_|state.public_state())},
        "login:ms" => login_microsoft(app,state).await,
        "logout" => {secure_store::remove(&state.root,MICROSOFT_REFRESH_KEY)?;state.update(|c| {c["account"]=Value::Null;Ok(c.clone())}).and_then(|_|state.public_state())},
        "avatar:set" => {
            let data=arg["data"].as_str().ok_or("Изображение аватара не выбрано")?;let (mime,payload)=data.split_once(',').ok_or("Некорректное изображение")?;
            let ext=match mime{"data:image/png;base64"=>"png","data:image/jpeg;base64"=>"jpg","data:image/webp;base64"=>"webp","data:image/bmp;base64"=>"bmp",_=>return Err("Аватар должен быть PNG, JPG, WebP или BMP".into())};
            let bytes=STANDARD.decode(payload).map_err(|_|"Некорректные данные изображения")?;if bytes.is_empty()||bytes.len()>4*1024*1024{return Err("Размер аватара должен быть не больше 4 МиБ".into());}
            let dir=state.root.join("avatars");fs::create_dir_all(&dir).map_err(|e|e.to_string())?;let path=dir.join(format!("avatar.{ext}"));fs::write(&path,bytes).map_err(|e|e.to_string())?;
            state.update(|c|{c["avatar"]=json!(path.strip_prefix(&state.root).unwrap_or(&path).to_string_lossy());record(c,"Изменена аватарка","");Ok(Value::Null)})?;state.public_state()
        },
        "avatar:clear" => {
            if let Some(relative)=cfg["avatar"].as_str(){let path=state.root.join(relative);if path.starts_with(state.root.join("avatars")){let _=fs::remove_file(path);}}
            state.update(|c|{c["avatar"]=json!("");Ok(Value::Null)})?;state.public_state()
        },
        "skin:upload" => {
            if cfg["account"]["type"] != "ms" { return Err("Загрузка скина доступна только после входа через Microsoft".into()); }
            let variant=arg["variant"].as_str().unwrap_or("");
            if !["classic","slim"].contains(&variant) { return Err("Некорректный тип модели скина".into()); }
            let data=arg["dataUrl"].as_str().ok_or("Не выбрано изображение скина")?;
            let payload=data.strip_prefix("data:image/png;base64,").ok_or("Скин должен быть изображением PNG")?;
            let bytes=STANDARD.decode(payload).map_err(|_|"Некорректные данные изображения скина")?;
            if bytes.is_empty()||bytes.len()>4*1024*1024||!bytes.starts_with(b"\x89PNG\r\n\x1a\n") { return Err("Скин должен быть PNG не больше 4 МиБ".into()); }
            let auth=active_microsoft_auth(state).await?;
            let file=reqwest::multipart::Part::bytes(bytes).file_name("skin.png").mime_str("image/png").map_err(|e|e.to_string())?;
            let form=reqwest::multipart::Form::new().text("variant",variant.to_owned()).part("file",file);
            let response=client.post("https://api.minecraftservices.com/minecraft/profile/skins").bearer_auth(auth.access_token).multipart(form).send().await.map_err(|e|format!("Не удалось загрузить скин: {e}"))?;
            if response.status().is_success(){Ok(json!(true))}else{let status=response.status();let details=response.text().await.unwrap_or_default();Err(format!("Minecraft Services отклонил скин (HTTP {status}): {}",details.chars().take(300).collect::<String>()))}
        },
        "mods:search" => modrinth_search(&client,&arg).await,
        "mods:featured" => mods_featured(&client,&arg).await,
        "mods:list" => mods_list(&state.root,&cfg,&arg),
        "mods:install" => mod_install(&client,&state.root,&cfg,&arg).await,
        "mods:toggle" => mods_toggle(&state.root,&cfg,&arg),
        "mods:remove" => mods_remove(&state.root,&cfg,&arg),
        "mods:updates" => mods_updates(&client,&state.root,&cfg,&arg).await,
        "mods:update" => mods_change_version(&client,&state.root,&cfg,&arg).await,
        "mods:history" => mods_history(&client,&cfg,&arg).await,
        "mods:rollback" => mods_rollback(&client,&state.root,&cfg,&arg).await,
        "backup:create" => { let id=arg.as_str().or(arg["id"].as_str()).unwrap_or("");profile_index(&cfg,id)?; Ok(json!({"id":make_snapshot(state,id)?})) },
        "backup:list" => { let profile=profile_for(&cfg,&arg)?; Ok(json!(snapshots_list(state,profile))) },
        "backup:delete" => {
            let id=arg["id"].as_str().unwrap_or("");profile_index(&cfg,id)?;let backup=arg["backupId"].as_str().ok_or("Не выбрана резервная копия")?;
            if backup.is_empty()||!backup.bytes().all(|b|b.is_ascii_hexdigit()){return Err("Некорректный ID резервной копии".into());}
            fs::remove_file(state.root.join("backups").join(id).join(format!("{backup}.zip"))).map_err(|e|format!("Не удалось удалить копию: {e}"))?;Ok(json!(true))
        },
        "backup:restore" => {
            let id=arg["id"].as_str().unwrap_or("");profile_index(&cfg,id)?;let backup=arg["backupId"].as_str().ok_or("Не выбрана резервная копия")?;
            if backup.is_empty()||!backup.bytes().all(|b|b.is_ascii_hexdigit()){return Err("Некорректный ID резервной копии".into());}
            make_snapshot(state,id)?;let source=state.root.join("backups").join(id).join(format!("{backup}.zip"));
            let staging=state.root.join("tmp").join(format!("restore-{id}-{:x}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis()));
            let restored=restore_archive_directory(&source,&staging,"instance")?;let destination=profile_dir(&state.root,id)?;let old=destination.with_extension("restore-old");
            if old.exists(){fs::remove_dir_all(&old).map_err(|e|e.to_string())?;}if destination.exists(){fs::rename(&destination,&old).map_err(|e|e.to_string())?;}
            if let Err(error)=fs::rename(&restored,&destination){if old.exists(){let _=fs::rename(&old,&destination);}let _=fs::remove_dir_all(&staging);return Err(format!("Не удалось восстановить копию: {error}"));}
            if old.exists(){let _=fs::remove_dir_all(old);}let _=fs::remove_dir_all(staging);Ok(json!(true))
        },
        "worlds:list" => {
            let id=arg.as_str().or(arg["id"].as_str()).unwrap_or("");profile_index(&cfg,id)?;let saves=profile_dir(&state.root,id)?.join("saves");
            fs::create_dir_all(&saves).map_err(|e|e.to_string())?;let mut worlds=Vec::new();
            for entry in fs::read_dir(&saves).map_err(|e|e.to_string())?.flatten(){let path=entry.path();if !path.is_dir(){continue;}let name=entry.file_name().to_string_lossy().into_owned();if safe_world_name(&name).is_err(){continue;}
                let modified=entry.metadata().ok().and_then(|m|m.modified().ok()).and_then(|t|t.duration_since(UNIX_EPOCH).ok()).map(|d|time::OffsetDateTime::from_unix_timestamp(d.as_secs() as i64).ok()).flatten().and_then(|t|t.format(&time::format_description::well_known::Rfc3339).ok()).unwrap_or_default();
                worlds.push(json!({"name":name,"modifiedAt":modified,"backups":world_backups(state,id,&name)}));
            }
            worlds.sort_by(|a,b|a["name"].as_str().cmp(&b["name"].as_str()));Ok(json!(worlds))
        },
        "worlds:open" => {
            let id=arg.as_str().or(arg["id"].as_str()).unwrap_or("");profile_index(&cfg,id)?;let path=profile_dir(&state.root,id)?.join("saves");fs::create_dir_all(&path).map_err(|e|e.to_string())?;
            app.opener().open_path(path.to_string_lossy(),None::<&str>).map_err(|e|e.to_string())?;Ok(json!(true))
        },
        "worlds:backup" => {
            let id=arg["id"].as_str().unwrap_or("");profile_index(&cfg,id)?;let saves=profile_dir(&state.root,id)?.join("saves");Ok(json!({"id":backup_world(state,id,&saves,arg["world"].as_str().ok_or("Не выбран мир")?)?}))
        },
        "worlds:restore" => {
            let id=arg["id"].as_str().unwrap_or("");profile_index(&cfg,id)?;let world=safe_world_name(arg["world"].as_str().ok_or("Не выбран мир")?)?;let backup=arg["backupId"].as_str().ok_or("Не выбрана копия мира")?;
            if backup.is_empty()||!backup.bytes().all(|b|b.is_ascii_hexdigit()){return Err("Некорректный ID копии мира".into());}
            let saves=profile_dir(&state.root,id)?.join("saves");let _=backup_world(state,id,&saves,world)?;
            let source=state.root.join("world-backups").join(id).join(world).join(format!("{backup}.zip"));let staging=state.root.join("tmp").join(format!("world-{id}-{:x}",SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis()));
            let restored=restore_archive_directory(&source,&staging,world)?;let destination=saves.join(world);let old=staging.join("previous-world");
            if destination.exists(){fs::rename(&destination,&old).map_err(|e|e.to_string())?;}
            if let Err(error)=fs::rename(&restored,&destination){if old.exists(){let _=fs::rename(&old,&destination);}let _=fs::remove_dir_all(staging);return Err(format!("Не удалось восстановить мир: {error}"));}
            let _=fs::remove_dir_all(staging);Ok(json!(true))
        },
        "world:metadata" => {
            let id=arg["pid"].as_str().unwrap_or("");let profile=profile_for(&cfg,&json!(id))?;
            if !["vanilla","fabric","quilt","forge","neoforge"].contains(&profile["loader"].as_str().unwrap_or("")){return Err("Загрузчик профиля не поддерживается для публикации".into());}
            let manifest=read_manifest(&mods_manifest(&state.root,profile));let versions:Vec<String>=manifest.values().filter_map(|item|item["versionId"].as_str().map(str::to_owned)).take(1000).collect();
            let mods_dir=profile_dir(&state.root,id)?.join("mods");let jar_count=fs::read_dir(&mods_dir).ok().into_iter().flatten().flatten().filter(|e|e.path().extension().is_some_and(|ext|ext.eq_ignore_ascii_case("jar"))).count();let omitted=jar_count.saturating_sub(versions.len());
            Ok(json!({"hostName":cfg["account"]["name"].as_str().unwrap_or("Player"),"name":profile["name"],"mc":profile["mc"],"type":profile["type"],"loader":profile["loader"],"versions":versions,"port":null,"omittedMods":omitted}))
        },
        "storage:overview" => storage_overview(&state.root,&cfg),
        "storage:clean" => storage_clean(&state.root),
        "open" => {let url=arg.as_str().unwrap_or("");let parsed=reqwest::Url::parse(url).map_err(|_|"Некорректная ссылка")?;if !["http","https"].contains(&parsed.scheme())||!parsed.username().is_empty()||parsed.password().is_some(){return Err("Недопустимая внешняя ссылка".into());}app.opener().open_url(parsed.as_str(),None::<&str>).map_err(|e|e.to_string())?;Ok(Value::Null)},
        "social:session:get"=>{let key=arg.as_str().unwrap_or("");let store=app.path().app_data_dir().map_err(|e|e.to_string())?.join("supabase-auth.json");Ok(secure_store::migrate_store_file(&state.root,&store,key)?.map(Value::String).unwrap_or(Value::Null))},
        "social:session:set"=>{let key=arg["key"].as_str().ok_or("Не указан ключ сессии Supabase")?;let value=arg["value"].as_str().ok_or("Не указано значение сессии Supabase")?;secure_store::set(&state.root,key,value)?;Ok(json!(true))},
        "social:session:remove"=>{secure_store::remove(&state.root,arg.as_str().unwrap_or(""))?;Ok(json!(true))},
        _=>Err(format!("Функция «{channel}» ещё не перенесена в Rust")),
    }
}

fn os_rule_matches(rule: &Value) -> bool {
    if let Some(os) = rule.get("os") {
        if os["name"].as_str().is_some_and(|name| name != "windows") { return false; }
        if os["arch"].as_str().is_some_and(|arch| !arch.contains("64") && std::mem::size_of::<usize>() == 8) { return false; }
    }
    true
}

fn rule_permits(value: &Value) -> bool {
    let Some(rules) = value["rules"].as_array() else { return true; };
    let mut allowed = false;
    for rule in rules {
        if os_rule_matches(rule) { allowed = rule["action"].as_str() == Some("allow"); }
    }
    allowed
}

fn append_version_arguments(value: &Value, output: &mut Vec<String>) {
    if let Some(items) = value.as_array() {
        for item in items { append_version_arguments(item, output); }
    } else if let Some(text) = value.as_str() {
        output.push(text.to_owned());
    } else if value.is_object() && rule_permits(value) {
        match &value["value"] {
            Value::String(text) => output.push(text.clone()),
            Value::Array(items) => output.extend(items.iter().filter_map(Value::as_str).map(str::to_owned)),
            _ => {}
        }
    }
}

fn parse_legacy_arguments(value: &str) -> Vec<String> {
    let mut args = Vec::new(); let mut current = String::new(); let mut quote = None; let mut escaped = false;
    for ch in value.chars() {
        if escaped { current.push(ch); escaped = false; continue; }
        if ch == '\\' { escaped = true; continue; }
        if let Some(q) = quote { if ch == q { quote = None; } else { current.push(ch); } continue; }
        if ch == '"' || ch == '\'' { quote = Some(ch); continue; }
        if ch.is_whitespace() { if !current.is_empty() { args.push(std::mem::take(&mut current)); } }
        else { current.push(ch); }
    }
    if escaped { current.push('\\'); }
    if !current.is_empty() { args.push(current); }
    args
}

fn safe_relative_artifact(value: &str) -> bool {
    !value.is_empty() && Path::new(value).components().all(|c| matches!(c, std::path::Component::Normal(_)))
}

fn java_major(java:&str)->Option<u32>{
    let mut command=Command::new(java);command.arg("-version");
    #[cfg(windows)] command.creation_flags(0x08000000);
    let output=command.output().ok()?;let text=format!("{}{}",String::from_utf8_lossy(&output.stderr),String::from_utf8_lossy(&output.stdout));
    let marker=text.find("version ")?;let quoted=&text[marker+8..];let value=quoted.trim_start_matches('"');let value=value.split(['"',' ','+']).next()?;
    if let Some(rest)=value.strip_prefix("1."){rest.split('.').next()?.parse().ok()}else{value.split('.').next()?.parse().ok()}
}

fn find_runtime_executable(root:&Path,major:u32)->Option<PathBuf>{
    let base=root.join("runtimes").join(format!("temurin-{major}"));
    fn walk(path:&Path,depth:u8)->Option<PathBuf>{
        if depth>5{return None;}let entries=fs::read_dir(path).ok()?;
        for entry in entries.flatten(){let child=entry.path();let kind=entry.file_type().ok()?;if kind.is_symlink(){continue;}
            if kind.is_file()&&child.file_name().is_some_and(|n|n.eq_ignore_ascii_case("javaw.exe")){return Some(child);}
            if kind.is_dir(){if let Some(found)=walk(&child,depth+1){return Some(found);}}
        }None
    }
    walk(&base,0)
}

fn resolve_java(root:&Path,configured:&str,required:u32)->Option<String>{
    if !configured.trim().is_empty(){return (java_major(configured).is_some_and(|major|major>=required)).then(||configured.to_owned());}
    if let Some(runtime)=find_runtime_executable(root,required){if java_major(runtime.to_string_lossy().as_ref()).is_some_and(|major|major>=required){return Some(runtime.to_string_lossy().into_owned());}}
    if let Some(home)=std::env::var_os("JAVA_HOME"){
        let home=PathBuf::from(home);for binary in ["javaw.exe","java.exe"]{let candidate=home.join("bin").join(binary);if candidate.is_file()&&java_major(candidate.to_string_lossy().as_ref()).is_some_and(|major|major>=required){return Some(candidate.to_string_lossy().into_owned());}}
    }
    java_major("java").is_some_and(|major|major>=required).then(||"java".into())
}

fn add_mojang_download(files: &mut Vec<Value>, relative: String, url: &str, sha1: Option<&str>, label: String) -> Result<(), String> {
    let parsed = reqwest::Url::parse(url).map_err(|_| "Некорректная ссылка на файл Minecraft")?;
    if parsed.scheme() != "https" || !parsed.host_str().is_some_and(|host| host.ends_with(".mojang.com") || host == "mojang.com" || host.ends_with(".minecraft.net") || host == "minecraft.net" || host.ends_with(".minecraftservices.com") || host == "minecraftservices.com" || matches!(host,"maven.fabricmc.net"|"maven.quiltmc.org"|"maven.quiltmc.net"|"maven.minecraftforge.net"|"maven.neoforged.net")) {
        return Err("Ссылка на игровой файл не принадлежит серверам Minecraft".into());
    }
    if let Some(existing)=files.iter().find(|item|item["relativePath"].as_str()==Some(relative.as_str())) {
        if sha1.is_some_and(|expected|existing["sha1"].as_str().is_some_and(|saved|!saved.eq_ignore_ascii_case(expected))) { return Err("У файлов Minecraft конфликтуют контрольные суммы".into()); }
        return Ok(());
    }
    let mut spec = json!({"url":parsed.as_str(),"relativePath":relative,"label":label});
    if let Some(sum)=sha1 { spec["sha1"] = json!(sum); }
    else if matches!(parsed.host_str(),Some("maven.fabricmc.net"|"maven.quiltmc.org"|"maven.quiltmc.net"|"maven.minecraftforge.net"|"maven.neoforged.net")){spec["allowUnverified"]=json!(true);}
    files.push(spec); Ok(())
}

async fn loader_installer(client: &Client, loader: &str, mc: &str) -> Result<(String, String, String), String> {
    let (metadata_url, artifact, prefix, json_metadata) = match loader {
        "forge" => ("https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml", "forge", format!("{mc}-"), false),
        "neoforge" if mc == "1.20.1" => ("https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/forge", "forge", format!("{mc}-"), true),
        "neoforge" => {
            let parts: Vec<_> = mc.split('.').collect();
            if parts.len() < 2 || parts[0] != "1" { return Err(format!("Для Minecraft {mc} не удалось определить ветку NeoForge")); }
            let minor = parts.get(1).ok_or("Некорректная версия Minecraft")?;
            let patch = parts.get(2).copied().unwrap_or("0");
            let line = if *minor == "21" && patch == "0" { "21.0".to_owned() } else { format!("{minor}.{patch}") };
            ("https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge", "neoforge", format!("{line}."), true)
        }
        _ => return Err("Неизвестный загрузчик Forge".into()),
    };
    let response=client.get(metadata_url).send().await.map_err(|error| format!("Не удалось получить список версий {loader}: {error}"))?
        .error_for_status().map_err(|error| format!("Не удалось получить список версий {loader}: {error}"))?;
    let available: Vec<String> = if json_metadata {
        let data:Value=response.json().await.map_err(|error|format!("Некорректный список версий {loader}: {error}"))?;
        data["versions"].as_array().ok_or_else(||format!("В списке версий {loader} нет массива версий"))?.iter().filter_map(Value::as_str).map(str::to_owned).collect()
    } else {
        let xml=response.text().await.map_err(|error|error.to_string())?;
        if xml.len() > 2_000_000 { return Err("Список версий загрузчика слишком велик".into()); }
        xml.split("<version>").skip(1).filter_map(|part|part.split_once("</version>").map(|(value,_)|value.trim().to_owned())).collect()
    };
    let selected = available.into_iter()
        .filter(|version| version.starts_with(&prefix) && version.len() <= 80 && version.bytes().all(|byte| byte.is_ascii_alphanumeric() || b".-_+".contains(&byte)))
        .filter(|version| { let lower=version.to_ascii_lowercase(); !lower.contains("beta") && !lower.contains("alpha") && !lower.contains("rc") })
        .last().ok_or_else(|| format!("На официальном сервере не найдена стабильная версия {loader} для Minecraft {mc}"))?;
    let base = if loader == "forge" { "https://maven.minecraftforge.net/net/minecraftforge/forge" }
        else if mc == "1.20.1" { "https://maven.neoforged.net/releases/net/neoforged/forge" }
        else { "https://maven.neoforged.net/releases/net/neoforged/neoforge" };
    let jar = format!("{artifact}-{selected}-installer.jar");
    let url = format!("{base}/{selected}/{jar}");
    let checksum_url = format!("{url}.sha256");
    let checksum_body = client.get(checksum_url).send().await.map_err(|error| format!("Не удалось получить SHA-256 установщика {loader}: {error}"))?
        .error_for_status().map_err(|_| format!("Официальный сервер не предоставил SHA-256 установщика {loader}"))?.text().await.map_err(|error| error.to_string())?;
    let checksum = checksum_body.split_whitespace().next().unwrap_or("").trim();
    if checksum.len() != 64 || !checksum.bytes().all(|byte| byte.is_ascii_hexdigit()) { return Err(format!("Некорректная SHA-256 сумма установщика {loader}")); }
    Ok((selected, url, checksum.to_ascii_lowercase()))
}

fn merge_loader_metadata(base: &mut Value, patch: &Value) -> Result<(), String> {
    if let Some(libraries) = patch["libraries"].as_array() {
        let target = base["libraries"].as_array_mut().ok_or("В версии Minecraft отсутствует список библиотек")?;
        target.extend(libraries.iter().cloned());
    }
    if let Some(main) = patch["mainClass"].as_str() { base["mainClass"] = json!(main); }
    for kind in ["jvm", "game"] {
        if let Some(extra) = patch["arguments"][kind].as_array() {
            if !base["arguments"].is_object() { base["arguments"] = json!({"jvm":[],"game":[]}); }
            if !base["arguments"][kind].is_array() { base["arguments"][kind] = json!([]); }
            base["arguments"][kind].as_array_mut().unwrap().extend(extra.iter().cloned());
        }
    }
    if let Some(legacy) = patch["minecraftArguments"].as_str() { base["minecraftArguments"] = json!(legacy); }
    if let Some(id) = patch["id"].as_str() { base["id"] = json!(id); }
    Ok(())
}

pub async fn prepare_profile_launch(state: &BackendState, id: &str) -> Result<Value, String> {
    let cfg = state.config()?; let profile_index = profile_index(&cfg,id)?; let profile = cfg["profiles"][profile_index].clone();
    let version_id = profile["mc"].as_str().ok_or("У сборки не указана версия Minecraft")?;
    let loader = profile["loader"].as_str().unwrap_or("vanilla");
    if !["vanilla","fabric","quilt","forge","neoforge"].contains(&loader) { return Err(format!("Неизвестный загрузчик {loader}")); }
    let account = cfg["account"].as_object().ok_or("Сначала войдите в офлайн-профиль или Microsoft-аккаунт")?;
    let (username, uuid, access_token, user_type, xuid) = match account.get("type").and_then(Value::as_str) {
        Some("offline") => (
            account.get("name").and_then(Value::as_str).ok_or("В профиле входа нет имени игрока")?.to_owned(),
            account.get("uuid").and_then(Value::as_str).ok_or("В профиле входа нет UUID игрока")?.to_owned(),
            "0".to_owned(), "legacy".to_owned(), String::new(),
        ),
        Some("ms") => {
            let auth = active_microsoft_auth(state).await?;
            (auth.username, auth.uuid, auth.access_token, "msa".to_owned(), auth.xuid)
        },
        _ => return Err("Тип аккаунта не поддерживается. Войдите ещё раз.".into()),
    };
    let client = Client::builder().user_agent("OsyLauncher/1.8.21").build().map_err(|e|e.to_string())?;
    let manifest: Value = client.get("https://launchermeta.mojang.com/mc/game/version_manifest_v2.json").send().await.map_err(|e|format!("Не удалось получить список версий: {e}"))?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
    let version_url = manifest["versions"].as_array().and_then(|items|items.iter().find(|item|item["id"].as_str()==Some(version_id))).and_then(|item|item["url"].as_str()).ok_or_else(||format!("Версия Minecraft {version_id} не найдена в официальном манифесте"))?;
    let mut version: Value = client.get(version_url).send().await.map_err(|e|format!("Не удалось получить метаданные {version_id}: {e}"))?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
    if loader == "forge" || loader == "neoforge" {
        let profile_root = profile_dir(&state.root, id)?;
        let marker_path = profile_root.join(".osy-loader.json");
        let marker = fs::read(&marker_path).ok().and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok());
        let installed_id = marker.as_ref().filter(|saved| saved["loader"].as_str()==Some(loader) && saved["mc"].as_str()==Some(version_id))
            .and_then(|saved| saved["versionId"].as_str()).filter(|saved| !saved.is_empty() && saved.len() <= 100 && saved.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"._-".contains(&byte)));
        if let Some(loader_id) = installed_id {
            let metadata_path = state.root.join("versions").join(loader_id).join(format!("{loader_id}.json"));
            let patch: Value = serde_json::from_slice(&fs::read(&metadata_path).map_err(|error| format!("Не найдены установленные файлы {loader}: {error}"))?)
                .map_err(|error| format!("Метаданные {loader} повреждены: {error}"))?;
            if patch["inheritsFrom"].as_str() != Some(version_id) { return Err(format!("Метаданные {loader} не соответствуют Minecraft {version_id}")); }
            merge_loader_metadata(&mut version, &patch)?;
        } else {
            let (loader_version, installer_url, checksum) = loader_installer(&client, loader, version_id).await?;
            let required_java = version["javaVersion"]["majorVersion"].as_u64().unwrap_or(8).clamp(8, 99) as u32;
            let configured_java = cfg["s"]["javaPath"].as_str().unwrap_or("");
            let mut installer_files = Vec::<Value>::new();
            let (java, runtime_major) = if !configured_java.is_empty() {
                (resolve_java(&state.root, configured_java, required_java).ok_or_else(|| format!("Выбранная Java должна быть не ниже версии {required_java}"))?, None)
            } else if let Some(java) = resolve_java(&state.root, "", required_java) { (java, None) }
            else {
                let architecture = match std::env::consts::ARCH { "x86_64" => "x64", "aarch64" => "aarch64", _ => return Err("Автозагрузка Java поддерживает Windows x64 и ARM64".into()) };
                let metadata_url = format!("https://api.adoptium.net/v3/assets/latest/{required_java}/hotspot?architecture={architecture}&image_type=jre&os=windows&vendor=eclipse");
                let assets: Value = client.get(metadata_url).send().await.map_err(|error| format!("Не удалось найти Java {required_java}: {error}"))?.error_for_status().map_err(|error| error.to_string())?.json().await.map_err(|error| error.to_string())?;
                let package = assets.as_array().and_then(|all| all.first()).and_then(|item| item.get("binary")).and_then(|item| item.get("package")).ok_or("Для установщика загрузчика не найдена Java")?;
                let link = package["link"].as_str().ok_or("У Java отсутствует ссылка загрузки")?;
                let sha256 = package["checksum"].as_str().filter(|sum| sum.len()==64 && sum.bytes().all(|byte| byte.is_ascii_hexdigit())).ok_or("У архива Java отсутствует SHA-256")?;
                let parsed = reqwest::Url::parse(link).map_err(|error| error.to_string())?;
                if parsed.scheme() != "https" { return Err("Ссылка на Java не защищена HTTPS".into()); }
                installer_files.push(json!({"url":link,"relativePath":format!("runtimes/temurin-{required_java}.zip"),"sha256":sha256,"label":format!("Java {required_java} (Temurin)")}));
                ("__OSY_RUNTIME__".into(), Some(required_java))
            };
            let installer_path = format!("loader-installers/{loader}-{version_id}-{loader_version}-installer.jar");
            installer_files.insert(0, json!({"url":installer_url,"relativePath":installer_path.clone(),"sha256":checksum,"label":format!("Установщик {loader} {loader_version}")}));
            return Ok(json!({"files":installer_files,"loaderInstall":{"loader":loader,"mc":version_id,"version":loader_version,"installerPath":installer_path},"runtimeMajor":runtime_major,"gameDir":profile_root,"profileId":id,"request":{"javaPath":java}}));
        }
    }
    if loader == "fabric" || loader == "quilt" {
        let (meta_base,api_version)=if loader=="fabric" {("https://meta.fabricmc.net","v2")} else {("https://meta.quiltmc.org","v3")};
        let versions_url=format!("{meta_base}/{api_version}/versions/loader/{version_id}");
        let loader_versions:Value=client.get(versions_url).send().await.map_err(|e|format!("Не удалось получить версии {loader}: {e}"))?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
        let selected=loader_versions.as_array().and_then(|all|if loader=="fabric" {all.iter().find(|v|v["loader"]["stable"].as_bool()==Some(true)).or_else(||all.first())} else {all.first()}).ok_or_else(||format!("Для Minecraft {version_id} нет совместимой версии {loader}"))?;
        let loader_version=selected["loader"]["version"].as_str().ok_or("В ответе загрузчика нет номера версии")?;
        let profile_url=format!("{meta_base}/{api_version}/versions/loader/{version_id}/{loader_version}/profile/json");
        let loader_profile:Value=client.get(profile_url).send().await.map_err(|e|format!("Не удалось получить профиль {loader}: {e}"))?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
        if let Some(extra)=loader_profile["libraries"].as_array(){version["libraries"].as_array_mut().ok_or("В версии Minecraft отсутствует список библиотек")?.extend(extra.iter().cloned());}
        if let Some(main)=loader_profile["mainClass"].as_str(){version["mainClass"]=json!(main);}
        for kind in ["jvm","game"] {
            if let Some(extra)=loader_profile["arguments"][kind].as_array(){
                if !version["arguments"].is_object(){version["arguments"]=json!({"jvm":[],"game":[]});}
                if !version["arguments"][kind].is_array(){version["arguments"][kind]=json!([]);}
                version["arguments"][kind].as_array_mut().unwrap().extend(extra.iter().cloned());
            }
        }
    }
    let game_dir = profile_dir(&state.root,id)?; fs::create_dir_all(&game_dir).map_err(|e|e.to_string())?;
    let mut files = Vec::<Value>::new(); let mut native_jars = Vec::<String>::new(); let mut classpath = Vec::<String>::new();
    let version_root = format!("instances/{id}/versions/{version_id}");
    let client_download = version["downloads"]["client"].as_object().ok_or("В метаданных версии отсутствует клиент Minecraft")?;
    let client_path = format!("{version_root}/{version_id}.jar");
    add_mojang_download(&mut files,client_path.clone(),client_download["url"].as_str().ok_or("Не найдена ссылка на клиент Minecraft")?,client_download["sha1"].as_str(),format!("Minecraft {version_id}"))?;

    if let Some(libraries)=version["libraries"].as_array() {
        for library in libraries {
            if !rule_permits(library) { continue; }
            if let Some(artifact)=library.get("downloads").and_then(|d|d.get("artifact")) {
                if let (Some(path),Some(url))=(artifact["path"].as_str(),artifact["url"].as_str()) {
                    if safe_relative_artifact(path) {
                        add_mojang_download(&mut files,format!("libraries/{path}"),url,artifact["sha1"].as_str(),Path::new(path).file_name().and_then(|n|n.to_str()).unwrap_or("Библиотека").to_owned())?;
                        classpath.push(state.root.join("libraries").join(path).to_string_lossy().into_owned());
                    }
                }
            } else if let Some(maven_name)=library["name"].as_str() {
                let coordinates:Vec<_>=maven_name.split(':').collect();
                if coordinates.len()>=3 {
                    let group=coordinates[0].replace('.',"/");let artifact=coordinates[1];let version=coordinates[2];
                    let classifier=coordinates.get(3).map(|v|format!("-{v}")).unwrap_or_default();
                    let path=format!("{group}/{artifact}/{version}/{artifact}-{version}{classifier}.jar");
                    if safe_relative_artifact(&path) {
                        let base=library["url"].as_str().unwrap_or("https://libraries.minecraft.net/");
                        let url=format!("{}{path}",base.trim_end_matches('/').to_owned()+"/");
                        add_mojang_download(&mut files,format!("libraries/{path}"),&url,library["sha1"].as_str(),Path::new(&path).file_name().and_then(|n|n.to_str()).unwrap_or("Библиотека").to_owned())?;
                        classpath.push(state.root.join("libraries").join(path).to_string_lossy().into_owned());
                    }
                }
            }
            #[cfg(windows)]
            if let Some(classifiers)=library.get("downloads").and_then(|d|d.get("classifiers")).and_then(Value::as_object) {
                let native_key=library["natives"]["windows"].as_str().map(|s|s.replace("${arch}",if std::mem::size_of::<usize>()==8{"64"}else{"32"}));
                if let Some(native)=native_key.and_then(|key|classifiers.get(&key)) {
                    if let (Some(path),Some(url))=(native["path"].as_str(),native["url"].as_str()) {
                        if safe_relative_artifact(path) {
                            let relative=format!("libraries/{path}");
                            add_mojang_download(&mut files,relative.clone(),url,native["sha1"].as_str(),"Нативная библиотека".into())?;
                            native_jars.push(state.root.join(relative).to_string_lossy().into_owned());
                        }
                    }
                }
            }
        }
    }
    classpath.push(state.root.join(&client_path).to_string_lossy().into_owned());
    let assets_root = state.root.join("assets"); let asset_index = version["assetIndex"].as_object().ok_or("В метаданных версии отсутствует индекс ресурсов")?;
    let asset_id = asset_index["id"].as_str().ok_or("Некорректный индекс ресурсов")?;
    if asset_id.is_empty()||asset_id.len()>80||!asset_id.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'.'||b==b'_'||b==b'-'){return Err("Некорректный идентификатор ресурсов Minecraft".into());}
    let asset_index_rel=format!("assets/indexes/{asset_id}.json");
    let asset_index_data:Value=client.get(asset_index["url"].as_str().ok_or("Не найдена ссылка на индекс ресурсов")?).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
    add_mojang_download(&mut files,asset_index_rel.clone(),asset_index["url"].as_str().unwrap(),asset_index["sha1"].as_str(),format!("Ресурсы {asset_id}"))?;
    if let Some(objects)=asset_index_data["objects"].as_object() {
        for (name,object) in objects {
            let hash=object["hash"].as_str().filter(|h|h.len()==40&&h.bytes().all(|b|b.is_ascii_hexdigit())).ok_or("Индекс ресурсов содержит неверную контрольную сумму")?;
            let relative=format!("assets/objects/{}/{hash}",&hash[..2]);
            add_mojang_download(&mut files,relative,&format!("https://resources.download.minecraft.net/{}/{hash}",&hash[..2]),Some(hash),name.clone())?;
        }
    }

    let mut vars=std::collections::HashMap::<String,String>::new();
    vars.insert("auth_player_name".into(),username.clone());vars.insert("auth_uuid".into(),uuid.clone());vars.insert("auth_access_token".into(),access_token.clone());
    let launch_version_id=version["id"].as_str().unwrap_or(version_id).to_owned();
    vars.insert("user_type".into(),user_type.clone());vars.insert("version_name".into(),launch_version_id.clone());vars.insert("game_directory".into(),game_dir.to_string_lossy().into_owned());
    vars.insert("assets_root".into(),assets_root.to_string_lossy().into_owned());vars.insert("assets_index_name".into(),asset_id.into());vars.insert("version_type".into(),"release".into());
    vars.insert("natives_directory".into(),game_dir.join("natives").to_string_lossy().into_owned());vars.insert("library_directory".into(),state.root.join("libraries").to_string_lossy().into_owned());
    vars.insert("classpath_separator".into(),if cfg!(windows){";".into()}else{": " .trim().into()});vars.insert("classpath".into(),std::env::join_paths(classpath.iter().map(PathBuf::from)).map_err(|e|e.to_string())?.to_string_lossy().into_owned());
    vars.insert("launcher_name".into(),"OsyLauncher".into());vars.insert("launcher_version".into(),"1.8.21".into());vars.insert("clientid".into(),String::new());vars.insert("auth_xuid".into(),xuid);
    if let Some(logging)=version.get("logging").and_then(|v|v.get("client")) {
        let file=&logging["file"];
        if let (Some(id),Some(url))=(file["id"].as_str(),file["url"].as_str()) {
            let rel=format!("assets/log_configs/{id}");
            add_mojang_download(&mut files,rel.clone(),url,file["sha1"].as_str(),format!("Логи {id}"))?;
            vars.insert("path".into(),state.root.join(rel).to_string_lossy().into_owned());
        }
    }
    let interpolate=|arg:&str| { let mut out=arg.to_string();for (key,value) in &vars {out=out.replace(&format!("${{{key}}}"),value);}out };
    let mut jvm_args=Vec::<String>::new();
    if version["arguments"]["jvm"].is_array() { append_version_arguments(&version["arguments"]["jvm"],&mut jvm_args); }
    let mut filtered_jvm=Vec::new();let mut skip_classpath=false;
    for arg in jvm_args { if skip_classpath {skip_classpath=false;continue;} if matches!(arg.as_str(),"-cp"|"-classpath"|"--class-path"){skip_classpath=true;continue;} if arg=="${classpath}"{continue;} filtered_jvm.push(arg); }
    let mut jvm_args=filtered_jvm;
    jvm_args.retain(|arg| !arg.starts_with("-Xmx") && !arg.starts_with("-Xms"));
    if !jvm_args.iter().any(|arg|arg.starts_with("-Djava.library.path=")){jvm_args.push(format!("-Djava.library.path={}",game_dir.join("natives").to_string_lossy()));}
    let profile_settings=&profile["settings"];let ram=profile_settings["ram"].as_u64().or(cfg["s"]["ram"].as_u64()).unwrap_or(4).clamp(1,64);
    jvm_args.push(format!("-Xms512M"));jvm_args.push(format!("-Xmx{ram}G"));
    for custom in profile_settings["jvmArgs"].as_str().or(cfg["s"]["jvmArgs"].as_str()).unwrap_or("").split_whitespace(){jvm_args.push(custom.to_owned());}
    jvm_args=jvm_args.iter().map(|x|interpolate(x)).collect();
    let mut game_args=Vec::<String>::new();
    if version["arguments"]["game"].is_array() { append_version_arguments(&version["arguments"]["game"],&mut game_args);game_args=game_args.iter().map(|x|interpolate(x)).collect(); }
    else if let Some(legacy)=version["minecraftArguments"].as_str(){game_args=parse_legacy_arguments(legacy).iter().map(|x|interpolate(x)).collect();}
    else { game_args.extend(["--username".into(),username.clone(),"--version".into(),launch_version_id.clone(),"--gameDir".into(),game_dir.to_string_lossy().into_owned(),"--assetsDir".into(),assets_root.to_string_lossy().into_owned(),"--assetIndex".into(),asset_id.into(),"--uuid".into(),uuid.clone(),"--accessToken".into(),access_token.clone(),"--userType".into(),if user_type=="msa"{"msa".into()}else{"legacy".into()}]); }
    let settings=&profile["settings"];if settings["fullscreen"].as_bool().or(cfg["s"]["fullscreen"].as_bool()).unwrap_or(false){game_args.push("--fullscreen".into());}
    let width=settings["width"].as_u64().or(cfg["s"]["width"].as_u64()).unwrap_or(854);let height=settings["height"].as_u64().or(cfg["s"]["height"].as_u64()).unwrap_or(480);
    if !game_args.iter().any(|x|x=="--width"){game_args.extend(["--width".into(),width.to_string(),"--height".into(),height.to_string()]);}
    let required_java=version["javaVersion"]["majorVersion"].as_u64().unwrap_or(8).clamp(8,99) as u32;
    let configured_java=cfg["s"]["javaPath"].as_str().unwrap_or("");
    let (java,runtime_major)=if !configured_java.is_empty(){
        let resolved=resolve_java(&state.root,configured_java,required_java).ok_or_else(||format!("Выбранная Java не запускается или ниже требуемой версии Java {required_java}"))?;(resolved,None)
    }else if let Some(resolved)=resolve_java(&state.root,"",required_java){(resolved,None)}else{
        let architecture=match std::env::consts::ARCH{"x86_64"=>"x64","aarch64"=>"aarch64",_=>return Err("Автозагрузка Java поддерживает Windows x64 и ARM64".into())};
        let metadata_url=format!("https://api.adoptium.net/v3/assets/latest/{required_java}/hotspot?architecture={architecture}&image_type=jre&os=windows&vendor=eclipse");
        let assets:Value=client.get(metadata_url).send().await.map_err(|e|format!("Не удалось найти Java {required_java}: {e}"))?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
        let package=assets.as_array().and_then(|a|a.first()).and_then(|a|a.get("binary")).and_then(|b|b.get("package")).ok_or_else(||format!("Для Java {required_java} нет доступного Temurin JRE"))?;
        let link=package["link"].as_str().ok_or("У Temurin JRE отсутствует ссылка загрузки")?;let checksum=package["checksum"].as_str().filter(|s|s.len()==64).ok_or("У Temurin JRE отсутствует SHA-256")?;
        let rel=format!("runtimes/temurin-{required_java}.zip");let mut spec=json!({"url":link,"relativePath":rel,"sha256":checksum,"label":format!("Java {required_java} (Temurin)")});
        // The package link comes from Adoptium's HTTPS asset metadata and is pinned by SHA-256.
        let url=reqwest::Url::parse(link).map_err(|e|e.to_string())?;if url.scheme()!="https"{return Err("Adoptium вернул небезопасную ссылку на Java".into());}
        files.push(spec.take());("__OSY_RUNTIME__".into(),Some(required_java))
    };
    let main=version["mainClass"].as_str().ok_or("В метаданных версии отсутствует главный класс")?;
    let request=json!({"javaPath":java,"gameDir":game_dir,"jvmArgs":jvm_args,"classpath":classpath,"mainClass":main,"gameArgs":game_args,"username":username,"uuid":uuid,"accessToken":access_token});
    Ok(json!({"files":files,"request":request,"nativeJars":native_jars,"gameDir":game_dir,"profileId":id,"runtimeMajor":runtime_major}))
}

pub async fn prepare_friend_world(state:&BackendState,pack:&Value)->Result<Value,String>{
    let mc=pack["mc"].as_str().unwrap_or("");let loader=pack["loader"].as_str().unwrap_or("");let name=pack["name"].as_str().unwrap_or("Сборка друга");
    if mc.is_empty()||mc.len()>32||!mc.bytes().all(|b|b.is_ascii_alphanumeric()||matches!(b,b'.'|b'_'|b'-'))||!mc.bytes().any(|b|b.is_ascii_digit()){return Err("Приглашение содержит некорректную версию Minecraft".into());}
    if !["vanilla","fabric","quilt","forge","neoforge"].contains(&loader){return Err(format!("Сборка друга использует неизвестный загрузчик {loader}"));}
    let remote_versions=pack["versions"].as_array().ok_or("В приглашении нет списка модов")?;
    if remote_versions.len()>1000{return Err("В приглашении слишком много модов".into());}
    let now=SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();let id=format!("f{now:x}");
    let profile=json!({"id":id,"name":format!("{} · друг",name.chars().take(48).collect::<String>()),"mc":mc,"type":pack["type"].as_str().unwrap_or("release"),"loader":loader,"ephemeral":true});
    let mods=profile_dir(&state.root,&id)?.join("mods");fs::create_dir_all(&mods).map_err(|e|e.to_string())?;
    state.update(|cfg|{cfg["profiles"].as_array_mut().ok_or("Список сборок повреждён")?.push(profile.clone());Ok(Value::Null)})?;
    let result=async {
        let client=Client::builder().user_agent("OsyLauncher/1.8.21").build().map_err(|e|e.to_string())?;
        for entry in remote_versions {
            let version_id=entry.as_str().ok_or("Некорректный ID версии мода в приглашении")?;
            if version_id.is_empty()||version_id.len()>128||!version_id.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'_'||b==b'-'){return Err("Некорректный ID версии мода в приглашении".into());}
            let metadata:Value=client.get(format!("https://api.modrinth.com/v2/version/{version_id}")).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|_|format!("Версия мода {version_id} не найдена на Modrinth"))?.json().await.map_err(|e|e.to_string())?;
            if !metadata["game_versions"].as_array().is_some_and(|v|v.iter().any(|x|x==mc))||!metadata["loaders"].as_array().is_some_and(|v|v.iter().any(|x|x==loader)){return Err(format!("Мод {version_id} несовместим с Minecraft {mc} / {loader}"));}
            let project=metadata["project_id"].as_str().ok_or("У версии мода отсутствует ID проекта")?;
            let _=install_mod_version(&client,&state.root,&profile,project,version_id).await?;
        }
        let plan=prepare_profile_launch(state,&id).await?;
        Ok::<Value,String>(json!({"profileId":id,"profileName":profile["name"],"plan":plan}))
    }.await;
    if result.is_err(){let _=state.update(|cfg|{if let Some(profiles)=cfg["profiles"].as_array_mut(){profiles.retain(|p|p["id"].as_str()!=Some(&id));}Ok(Value::Null)});let _=fs::remove_dir_all(profile_dir(&state.root,&id)?);}
    result
}

pub fn mark_profile_launched(state:&BackendState,id:&str)->Result<(),String>{
    state.update(|cfg|{let i=profile_index(cfg,id)?;let now=chrono_now();let name=cfg["profiles"][i]["name"].as_str().unwrap_or("").to_owned();cfg["profiles"][i]["lastPlayed"]=json!(now);cfg["lastProfileId"]=json!(id);record(cfg,"Запущена сборка",&name);Ok(Value::Null)})?;
    let dir=profile_dir(&state.root,id)?;
    fs::write(dir.join(".osy-installed.json"),serde_json::to_vec_pretty(&json!({"installedAt":chrono_now()})).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;
    Ok(())
}

fn offline_uuid(name: &str) -> String {
    let mut hash=Md5::new(); hash.update(format!("OfflinePlayer:{name}")); let bytes=hash.finalize();
    let mut id=bytes[..16].to_vec();id[6]=(id[6]&0x0f)|0x30;id[8]=(id[8]&0x3f)|0x80;
    format!("{}-{}-{}-{}-{}",hex(&id[0..4]),hex(&id[4..6]),hex(&id[6..8]),hex(&id[8..10]),hex(&id[10..16]))
}
fn copy_tree(source:&Path,target:&Path)->Result<(),String>{fs::create_dir_all(target).map_err(|e|e.to_string())?;for ent in fs::read_dir(source).map_err(|e|e.to_string())?.flatten(){let dest=target.join(ent.file_name());let meta=ent.metadata().map_err(|e|e.to_string())?;if meta.is_dir(){copy_tree(&ent.path(),&dest)?}else{fs::copy(ent.path(),dest).map_err(|e|e.to_string())?;}}Ok(())}
fn hex(bytes:&[u8])->String{bytes.iter().map(|b|format!("{b:02x}")).collect()}

fn zip_tree_into<W: std::io::Write + std::io::Seek>(
    writer: &mut ZipWriter<W>, source: &Path, prefix: &str,
) -> Result<(), String> {
    let entries = fs::read_dir(source).map_err(|e| format!("Не удалось прочитать {}: {e}", source.display()))?;
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        let kind = entry.file_type().map_err(|e| e.to_string())?;
        if kind.is_symlink() { continue; }
        let name = entry.file_name().to_string_lossy().replace('\\', "/");
        let child = if prefix.is_empty() { name } else { format!("{prefix}/{name}") };
        if kind.is_dir() {
            writer.add_directory(format!("{child}/"), SimpleFileOptions::default())
                .map_err(|e| format!("Не удалось добавить каталог в архив: {e}"))?;
            zip_tree_into(writer, &path, &child)?;
        } else if kind.is_file() {
            writer.start_file(&child, SimpleFileOptions::default().compression_method(CompressionMethod::Deflated))
                .map_err(|e| format!("Не удалось добавить файл в архив: {e}"))?;
            let mut file = fs::File::open(&path).map_err(|e| e.to_string())?;
            std::io::copy(&mut file, writer).map_err(|e| format!("Не удалось записать файл в архив: {e}"))?;
        }
    }
    Ok(())
}

fn zip_tree(source: &Path, destination: &Path, prefix: &str) -> Result<(), String> {
    if !source.is_dir() { return Err(format!("Папка не найдена: {}", source.display())); }
    if let Some(parent) = destination.parent() { fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
    let file = fs::File::create(destination).map_err(|e| format!("Не удалось создать архив: {e}"))?;
    let mut writer = ZipWriter::new(file);
    zip_tree_into(&mut writer, source, prefix)?;
    writer.finish().map_err(|e| format!("Не удалось завершить архив: {e}"))?;
    Ok(())
}

fn unzip_tree(archive_path: &Path, destination: &Path) -> Result<(), String> {
    fs::create_dir_all(destination).map_err(|e| e.to_string())?;
    let file = fs::File::open(archive_path).map_err(|e| format!("Не удалось открыть архив: {e}"))?;
    let mut archive = ZipArchive::new(file).map_err(|e| format!("Архив повреждён: {e}"))?;
    let total = (0..archive.len()).try_fold(0u64, |sum, index| {
        let entry = archive.by_index(index).map_err(|e| e.to_string())?;
        sum.checked_add(entry.size()).ok_or_else(|| "Слишком большой архив".to_string())
    })?;
    if total > 16 * 1024 * 1024 * 1024 { return Err("Размер распакованных данных превышает 16 ГиБ".into()); }
    archive.extract(destination).map_err(|e| format!("Не удалось безопасно распаковать архив: {e}"))
}

fn make_snapshot(state: &BackendState, id: &str) -> Result<String, String> {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
    let backup_id = format!("{now:x}");
    let source = profile_dir(&state.root, id)?;
    let dest = state.root.join("backups").join(id).join(format!("{backup_id}.zip"));
    zip_tree(&source, &dest, "instance")?;
    Ok(backup_id)
}

fn snapshots_list(state: &BackendState, profile: &Value) -> Vec<Value> {
    let id = profile["id"].as_str().unwrap_or("");
    let directory = state.root.join("backups").join(id);
    let mut files: Vec<_> = fs::read_dir(directory).ok().into_iter().flatten().flatten()
        .filter(|entry| entry.path().extension().is_some_and(|ext| ext == "zip"))
        .collect();
    files.sort_by_key(|entry| std::cmp::Reverse(entry.metadata().and_then(|m| m.modified()).ok()));
    files.into_iter().filter_map(|entry| {
        let path = entry.path();
        let id = path.file_stem()?.to_str()?;
        let millis = u128::from_str_radix(id, 16).ok()?;
        let secs = (millis / 1000).min(i64::MAX as u128) as i64;
        let created_at = time::OffsetDateTime::from_unix_timestamp(secs).ok()?
            .format(&time::format_description::well_known::Rfc3339).ok()?;
        Some(json!({"id":id,"createdAt":created_at,"mc":profile["mc"],"loader":profile["loader"]}))
    }).collect()
}

fn safe_world_name(value: &str) -> Result<&str, String> {
    if value.is_empty() || value.len() > 128 || value == "." || value == ".."
        || value.chars().any(|ch| matches!(ch, '/' | '\\' | ':') || ch.is_control()) {
        return Err("Некорректное имя мира".into());
    }
    Ok(value)
}

fn world_backups(state: &BackendState, profile_id: &str, world: &str) -> Vec<Value> {
    let directory = state.root.join("world-backups").join(profile_id).join(world);
    let mut entries: Vec<_> = fs::read_dir(directory).ok().into_iter().flatten().flatten()
        .filter(|entry| entry.path().extension().is_some_and(|ext| ext == "zip"))
        .collect();
    entries.sort_by_key(|entry| std::cmp::Reverse(entry.metadata().and_then(|m| m.modified()).ok()));
    entries.into_iter().filter_map(|entry| {
        let path = entry.path(); let id = path.file_stem()?.to_str()?;
        let millis = u128::from_str_radix(id, 16).ok()?;
        let secs = (millis / 1000).min(i64::MAX as u128) as i64;
        let created = time::OffsetDateTime::from_unix_timestamp(secs).ok()?.format(&time::format_description::well_known::Rfc3339).ok()?;
        Some(json!({"id":id,"createdAt":created}))
    }).collect()
}

fn backup_world(state: &BackendState, profile_id: &str, saves: &Path, world: &str) -> Result<String, String> {
    safe_world_name(world)?;
    let source = saves.join(world);
    if !source.is_dir() { return Err("Сохранение мира не найдено".into()); }
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
    let id = format!("{now:x}");
    let target = state.root.join("world-backups").join(profile_id).join(world).join(format!("{id}.zip"));
    zip_tree(&source, &target, world)?;
    Ok(id)
}

fn restore_archive_directory(archive_path: &Path, staging_parent: &Path, expected_root: &str) -> Result<PathBuf, String> {
    if staging_parent.exists() { fs::remove_dir_all(staging_parent).map_err(|e| e.to_string())?; }
    fs::create_dir_all(staging_parent).map_err(|e| e.to_string())?;
    unzip_tree(archive_path, staging_parent)?;
    let extracted = staging_parent.join(expected_root);
    if !extracted.is_dir() { return Err("В архиве отсутствует ожидаемая папка".into()); }
    Ok(extracted)
}

fn export_profile(state: &BackendState, cfg: &Value, arg: &Value) -> Result<Value, String> {
    let id = arg["id"].as_str().unwrap_or("");
    let profile = profile_for(cfg, &json!(id))?;
    let output = PathBuf::from(arg["path"].as_str().ok_or("Не выбран файл для экспорта")?);
    if output.extension().and_then(|v| v.to_str()).is_none_or(|ext| !ext.eq_ignore_ascii_case("zip")) {
        return Err("Архив профиля должен иметь расширение .zip".into());
    }
    if let Some(parent) = output.parent() { fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
    let file = fs::File::create(&output).map_err(|e| format!("Не удалось создать архив: {e}"))?;
    let mut writer = ZipWriter::new(file);
    writer.start_file("profile.json", SimpleFileOptions::default().compression_method(CompressionMethod::Deflated))
        .map_err(|e| e.to_string())?;
    std::io::Write::write_all(&mut writer, &serde_json::to_vec_pretty(profile).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    zip_tree_into(&mut writer, &profile_dir(&state.root, id)?, "instance")?;
    writer.finish().map_err(|e| format!("Не удалось завершить архив: {e}"))?;
    Ok(json!({"file":output.to_string_lossy()}))
}

fn import_profile(state: &BackendState, cfg: &Value, arg: &Value) -> Result<Value, String> {
    let input = PathBuf::from(arg["path"].as_str().ok_or("Не выбран архив профиля")?);
    let staging = state.root.join("tmp").join(format!("import-{:x}", SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis()));
    unzip_tree(&input, &staging)?;
    let metadata = staging.join("profile.json");
    let result = (|| {
        let mut profile: Value = serde_json::from_slice(&fs::read(&metadata).map_err(|e| e.to_string())?)
            .map_err(|e| format!("В архиве нет корректного профиля: {e}"))?;
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
        let id = format!("i{now:x}");
        let name = profile["name"].as_str().unwrap_or("Импортированная сборка").to_string();
        profile["id"] = json!(id);
        profile["name"] = json!(format!("{name} (импорт)"));
        profile["lastPlayed"] = Value::Null;
        let source = staging.join("instance");
        if !source.is_dir() { return Err("В архиве отсутствуют файлы сборки".into()); }
        let target = profile_dir(&state.root, &id)?;
        if target.exists() { return Err("Папка импортируемой сборки уже существует".into()); }
        if let Some(parent) = target.parent() { fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
        if fs::rename(&source, &target).is_err() { copy_tree(&source, &target)?; }
        state.update(|c| {
            if c["profiles"].as_array().is_none() { c["profiles"] = json!([]); }
            c["profiles"].as_array_mut().unwrap().push(profile.clone());
            record(c, "Импортирована сборка", &name);
            Ok(Value::Null)
        })?;
        Ok(json!({"profile":profile}))
    })();
    let _ = fs::remove_dir_all(staging);
    let _ = cfg;
    result
}

async fn modrinth_search(client:&Client,arg:&Value)->Result<Value,String>{
    let mc=arg["mc"].as_str().unwrap_or("");let loader=arg["loader"].as_str().unwrap_or("");let cat=arg["cat"].as_str().unwrap_or("");
    let mut facets=vec![vec!["project_type:mod".to_string()]];if !mc.is_empty(){facets.push(vec![format!("versions:{mc}")]);}if !loader.is_empty()&&loader!="vanilla"{facets.push(vec![format!("categories:{loader}")]);}if !cat.is_empty(){facets.push(vec![format!("categories:{cat}")]);}
    let url=reqwest::Url::parse_with_params("https://api.modrinth.com/v2/search",&[("limit","20"),("query",arg["q"].as_str().unwrap_or("")),("facets",&serde_json::to_string(&facets).unwrap_or_default())]).map_err(|e|e.to_string())?;
    let result:Value=client.get(url).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
    Ok(json!(result["hits"].as_array().cloned().unwrap_or_default().iter().map(|h|json!({"id":h["project_id"],"title":h["title"],"desc":h["description"],"icon":h["icon_url"],"downloads":h["downloads"]})).collect::<Vec<_>>()))
}
async fn mods_featured(client:&Client,arg:&Value)->Result<Value,String>{let url="https://api.modrinth.com/v2/user/NEXISGONE/projects";let projects:Value=client.get(url).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;let mc=arg["mc"].as_str().unwrap_or("");let loader=arg["loader"].as_str().unwrap_or("");Ok(json!(projects.as_array().into_iter().flatten().filter(|p|p["project_type"]=="mod").map(|p|json!({"id":p["id"],"title":p["title"],"desc":p["description"],"icon":p["icon_url"],"author":"NEXISGONE","compatible":p["game_versions"].as_array().is_some_and(|v|v.iter().any(|x|x==mc))&&p["loaders"].as_array().is_some_and(|v|v.iter().any(|x|x==loader))})).collect::<Vec<_>>()))}

fn profile_for<'a>(cfg:&'a Value,arg:&Value)->Result<&'a Value,String>{let id=arg.as_str().or(arg["pid"].as_str()).or(arg["id"].as_str()).unwrap_or("");let i=profile_index(cfg,id)?;Ok(&cfg["profiles"][i])}
fn mods_manifest(root:&Path,p:&Value)->PathBuf{root.join("instances").join(p["id"].as_str().unwrap_or("")).join("mods").join(".osy-mods.json")}
fn read_manifest(path:&Path)->Map<String,Value>{fs::read(path).ok().and_then(|v|serde_json::from_slice(&v).ok()).and_then(|v:Value|v.as_object().cloned()).unwrap_or_default()}
fn mods_list(root:&Path,cfg:&Value,arg:&Value)->Result<Value,String>{let p=profile_for(cfg,arg)?;let dir=profile_dir(root,p["id"].as_str().unwrap_or(""))?.join("mods");let manifest=read_manifest(&mods_manifest(root,p));let mut out=Vec::new();if dir.is_dir(){for ent in fs::read_dir(dir).map_err(|e|e.to_string())?.flatten(){let path=ent.path();if !path.is_file(){continue;}let file=ent.file_name().to_string_lossy().into_owned();if !file.to_lowercase().ends_with(".jar"){continue;}let meta=ent.metadata().map_err(|e|e.to_string())?;let disabled=file.to_lowercase().ends_with(".jar.disabled");let active=file.strip_suffix(".disabled").unwrap_or(&file);let tracked=manifest.get(&file).or_else(||manifest.get(active));out.push(json!({"file":file,"size":meta.len(),"disabled":disabled,"project":tracked.and_then(|x|x["project"].as_str()),"versionId":tracked.and_then(|x|x["versionId"].as_str()),"version":tracked.and_then(|x|x["version"].as_str())}));}}Ok(json!(out))}

async fn mod_install(client:&Client,root:&Path,cfg:&Value,arg:&Value)->Result<Value,String>{
    let p=profile_for(cfg,arg)?;let project=arg["project"].as_str().ok_or("Не указан проект мода")?;let mc=p["mc"].as_str().unwrap_or("");let loader=p["loader"].as_str().unwrap_or("vanilla");
    let url=format!("https://api.modrinth.com/v2/project/{project}/version?game_versions=%5B%22{mc}%22%5D&loaders=%5B%22{loader}%22%5D");let versions:Value=client.get(url).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
    let version=versions.as_array().and_then(|v|v.first()).ok_or("Для этой сборки совместимая версия мода не найдена")?;let file=version["files"].as_array().and_then(|v|v.iter().find(|f|f["primary"].as_bool()==Some(true)).or(v.first())).ok_or("У версии мода нет файла")?;
    let name=Path::new(file["filename"].as_str().unwrap_or("mod.jar")).file_name().and_then(|x|x.to_str()).filter(|n|n.to_lowercase().ends_with(".jar")).ok_or("Некорректное имя файла мода")?;
    let dir=profile_dir(root,p["id"].as_str().unwrap_or(""))?.join("mods");fs::create_dir_all(&dir).map_err(|e|e.to_string())?;let dest=dir.join(name);
    let bytes=client.get(file["url"].as_str().ok_or("Некорректный URL мода")?).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.bytes().await.map_err(|e|e.to_string())?;
    if let Some(expected)=file["hashes"]["sha1"].as_str(){let actual=hex(&Sha1::digest(&bytes));if !actual.eq_ignore_ascii_case(expected){return Err("Проверка SHA-1 мода не пройдена".into());}}
    fs::write(&dest,&bytes).map_err(|e|e.to_string())?;let manifest_path=mods_manifest(root,p);let mut manifest=read_manifest(&manifest_path);manifest.insert(name.to_string(),json!({"project":project,"versionId":version["id"],"version":version["version_number"],"mc":mc,"loader":loader}));fs::write(manifest_path,serde_json::to_vec_pretty(&manifest).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;Ok(json!(name))
}

fn valid_project_id(project: &str) -> bool {
    !project.is_empty() && project.len() <= 128 && project.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
}

async fn fetch_mod_versions(client: &Client, project: &str, mc: &str, loader: &str) -> Result<Value,String> {
    if !valid_project_id(project) { return Err("Некорректный ID проекта Modrinth".into()); }
    let params = [
        ("game_versions", serde_json::to_string(&[mc]).map_err(|e|e.to_string())?),
        ("loaders", serde_json::to_string(&[loader]).map_err(|e|e.to_string())?),
    ];
    let url = reqwest::Url::parse_with_params(&format!("https://api.modrinth.com/v2/project/{project}/version"), &params).map_err(|e|e.to_string())?;
    client.get(url).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())
}

async fn mods_updates(client:&Client,root:&Path,cfg:&Value,arg:&Value)->Result<Value,String>{
    let profile=profile_for(cfg,&arg)?;let manifest=read_manifest(&mods_manifest(root,profile));let mc=profile["mc"].as_str().unwrap_or("");let loader=profile["loader"].as_str().unwrap_or("vanilla");let mut updates=Vec::new();
    for (file,tracked) in manifest {
        let Some(project)=tracked["project"].as_str() else {continue};
        let current=tracked["versionId"].as_str().unwrap_or("");
        let versions=fetch_mod_versions(client,project,mc,loader).await?;
        if let Some(latest)=versions.as_array().and_then(|items|items.first()).filter(|v|v["id"].as_str().is_some_and(|id|id!=current)) {
            updates.push(json!({"file":file,"project":project,"versionId":latest["id"],"version":latest["version_number"]}));
        }
    }
    Ok(json!(updates))
}

async fn install_mod_version(client:&Client,root:&Path,profile:&Value,project:&str,version_id:&str)->Result<String,String>{
    if !valid_project_id(project)||version_id.is_empty()||version_id.len()>128||!version_id.bytes().all(|c|c.is_ascii_alphanumeric()||c==b'_'||c==b'-'){return Err("Некорректная версия мода".into());}
    let version:Value=client.get(format!("https://api.modrinth.com/v2/version/{version_id}")).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.json().await.map_err(|e|e.to_string())?;
    if version["project_id"].as_str()!=Some(project){return Err("Версия не относится к этому проекту мода".into());}
    let mc=profile["mc"].as_str().unwrap_or("");let loader=profile["loader"].as_str().unwrap_or("vanilla");
    if !version["game_versions"].as_array().is_some_and(|v|v.iter().any(|x|x==mc)) || !version["loaders"].as_array().is_some_and(|v|v.iter().any(|x|x==loader)) { return Err("Эта версия мода несовместима с выбранной сборкой".into()); }
    let file=version["files"].as_array().and_then(|v|v.iter().find(|f|f["primary"].as_bool()==Some(true)).or(v.first())).ok_or("У версии мода нет файла")?;
    let name=Path::new(file["filename"].as_str().unwrap_or("mod.jar")).file_name().and_then(|x|x.to_str()).filter(|n|n.to_lowercase().ends_with(".jar")).ok_or("Некорректное имя файла мода")?;
    let url=file["url"].as_str().ok_or("Некорректный URL файла мода")?;
    let bytes=client.get(url).send().await.map_err(|e|e.to_string())?.error_for_status().map_err(|e|e.to_string())?.bytes().await.map_err(|e|e.to_string())?;
    if let Some(expected)=file["hashes"]["sha1"].as_str(){if !hex(&Sha1::digest(&bytes)).eq_ignore_ascii_case(expected){return Err("Проверка SHA-1 мода не пройдена".into());}}
    let id=profile["id"].as_str().unwrap_or("");let dir=profile_dir(root,id)?.join("mods");fs::create_dir_all(&dir).map_err(|e|e.to_string())?;
    let dest=dir.join(name);let temp=dir.join(format!("{name}.osy-part"));fs::write(&temp,&bytes).map_err(|e|e.to_string())?;
    if dest.exists(){fs::remove_file(&dest).map_err(|e|e.to_string())?;}fs::rename(&temp,&dest).map_err(|e|e.to_string())?;
    let path=mods_manifest(root,profile);let mut manifest=read_manifest(&path);
    let obsolete:Vec<String>=manifest.iter().filter(|(_,v)|v["project"].as_str()==Some(project)).map(|(k,_)|k.clone()).collect();
    for previous in obsolete {if previous!=name {let old=dir.join(&previous);if old.exists(){let _=fs::remove_file(old);}manifest.remove(&previous);}}
    manifest.insert(name.into(),json!({"project":project,"versionId":version_id,"version":version["version_number"],"mc":mc,"loader":loader}));
    fs::write(path,serde_json::to_vec_pretty(&manifest).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;
    Ok(name.to_string())
}

async fn mods_change_version(client:&Client,root:&Path,cfg:&Value,arg:&Value)->Result<Value,String>{
    let profile=profile_for(cfg,&arg)?;let project=arg["project"].as_str().ok_or("Не указан проект мода")?;let version=arg["versionId"].as_str().ok_or("Не выбрана версия мода")?;
    Ok(json!(install_mod_version(client,root,profile,project,version).await?))
}

async fn mods_history(client:&Client,cfg:&Value,arg:&Value)->Result<Value,String>{
    let profile=profile_for(cfg,&arg)?;let project=arg["project"].as_str().ok_or("Не указан проект мода")?;let mc=profile["mc"].as_str().unwrap_or("");let loader=profile["loader"].as_str().unwrap_or("vanilla");
    let versions=fetch_mod_versions(client,project,mc,loader).await?;
    Ok(json!(versions.as_array().into_iter().flatten().take(30).map(|v|json!({"id":v["id"],"version":v["version_number"],"updatedAt":v["date_published"]})).collect::<Vec<_>>()))
}

async fn mods_rollback(client:&Client,root:&Path,cfg:&Value,arg:&Value)->Result<Value,String>{
    let profile=profile_for(cfg,&arg)?;let history_id=arg["historyId"].as_str().ok_or("Не выбрана версия")?;let project=arg["project"].as_str().ok_or("Не указан проект мода")?;
    Ok(json!(install_mod_version(client,root,profile,project,history_id).await?))
}

fn mods_toggle(root:&Path,cfg:&Value,arg:&Value)->Result<Value,String>{let p=profile_for(cfg,arg)?;let file=arg["file"].as_str().or(arg["file"].as_str()).ok_or("Не указан файл мода")?;if Path::new(file).file_name().and_then(|v|v.to_str())!=Some(file)||!file.to_lowercase().contains(".jar"){return Err("Недопустимое имя файла мода".into());}let dir=profile_dir(root,p["id"].as_str().unwrap_or(""))?.join("mods");let from=dir.join(file);if !from.is_file(){return Err("Файл мода не найден".into());}let to=if file.to_lowercase().ends_with(".disabled"){dir.join(file.trim_end_matches(".disabled"))}else{dir.join(format!("{file}.disabled"))};fs::rename(from,&to).map_err(|e|e.to_string())?;Ok(json!(true))}
fn mods_remove(root:&Path,cfg:&Value,arg:&Value)->Result<Value,String>{let p=profile_for(cfg,arg)?;let file=arg["file"].as_str().ok_or("Не указан файл мода")?;if Path::new(file).file_name().and_then(|v|v.to_str())!=Some(file){return Err("Недопустимое имя файла мода".into());}let dir=profile_dir(root,p["id"].as_str().unwrap_or(""))?.join("mods");fs::remove_file(dir.join(file)).map_err(|e|e.to_string())?;let path=mods_manifest(root,p);let mut manifest=read_manifest(&path);manifest.remove(file);fs::write(path,serde_json::to_vec_pretty(&manifest).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;Ok(json!(true))}

fn storage_overview(root:&Path,cfg:&Value)->Result<Value,String>{
    fn walk(path:&Path)->(u64,u64){let mut bytes=0;let mut files=0;if let Ok(entries)=fs::read_dir(path){for entry in entries.flatten(){let child=entry.path();if entry.file_type().is_ok_and(|kind|kind.is_symlink()){continue;}if child.is_dir(){let (b,f)=walk(&child);bytes+=b;files+=f;}else if let Ok(meta)=entry.metadata(){bytes+=meta.len();files+=1;}}}(bytes,files)}
    let (total_bytes,total_files)=walk(root);let mut groups=Map::new();
    for (key,paths) in [
        ("profiles",vec![root.join("instances")]),
        ("game",vec![root.join("assets"),root.join("libraries")]),
        ("java",vec![root.join("runtimes")]),
        ("backups",vec![root.join("backups"),root.join("world-backups")]),
        ("temporary",vec![root.join("tmp")]),
        ("logs",vec![root.join("logs")]),
        ("other",vec![root.join("profile-covers"),root.join("avatars")]),
    ]{let (bytes,files)=paths.iter().map(|p|walk(p)).fold((0u64,0u64),|(b,f),(x,y)|(b+x,f+y));groups.insert(key.into(),json!({"bytes":bytes,"files":files}));}
    let profile_sizes:Vec<Value>=cfg["profiles"].as_array().into_iter().flatten().filter(|p|p["ephemeral"]!=true).map(|p|{let (bytes,_)=walk(&root.join("instances").join(p["id"].as_str().unwrap_or("")));json!({"name":p["name"],"bytes":bytes})}).collect();
    Ok(json!({"total":{"bytes":total_bytes,"files":total_files},"freeBytes":null,"groups":groups,"profileSizes":profile_sizes}))
}
fn storage_clean(root:&Path)->Result<Value,String>{let mut removed_files=0u64;let mut removed_bytes=0u64;fn walk(p:&Path,n:&mut u64,b:&mut u64){if let Ok(entries)=fs::read_dir(p){for ent in entries.flatten(){let path=ent.path();if path.is_dir(){walk(&path,n,b)}else if path.extension().and_then(|v|v.to_str())==Some("osy-part"){if let Ok(meta)=ent.metadata(){*b+=meta.len();}if fs::remove_file(path).is_ok(){*n+=1;}}}}}walk(root,&mut removed_files,&mut removed_bytes);Ok(json!({"removedFiles":removed_files,"removedBytes":removed_bytes}))}
