use crate::base::*;
use crate::minecraft::Auth;
use crate::net::*;
use crate::profiles::{keep_skin, state};
use crate::vault;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use parking_lot::Mutex;
use reqwest::Method;
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use tauri::{WebviewUrl, WebviewWindowBuilder};
use tokio::sync::oneshot;

const CLIENT: &str = "00000000402b5328";
const BACK: &str = "https://login.live.com/oauth20_desktop.srf";

enum Refusal {
    Silent,
    Said(String),
}

type Step<T> = Result<T, Refusal>;

fn silent() -> Fail {
    Fail { offline: true, ..Fail::new("Microsoft не отвечает. Проверьте интернет и повторите.") }
}

pub fn plain(code: &str) -> Fail {
    note(&format!("Вход Microsoft: {}", if code.is_empty() { "неизвестная ошибка" } else { code }));
    Fail::new(match code {
        "closed" => "Вход отменён: окно Microsoft закрыто.",
        "userNotFound" => "У этого аккаунта Microsoft нет профиля Xbox. Создайте его на xbox.com и войдите снова.",
        "bannedCountry" => "Xbox Live не работает в стране этого аккаунта, поэтому войти не получится.",
        "child" => "Это детский аккаунт. Взрослый должен добавить его в семейную группу Microsoft.",
        "profile" => "На этом аккаунте нет Minecraft: Java Edition. Войдите под другим или играйте под ником.",
        _ => "Microsoft не пустила в аккаунт. Повторите вход чуть позже.",
    })
}

fn explain(refusal: Refusal) -> Fail {
    match refusal {
        Refusal::Silent => silent(),
        Refusal::Said(code) => plain(&code),
    }
}

async fn ask(method: Method, url: &str, name: &str, body: Option<&Value>, token: &str) -> Step<Value> {
    let response = web(method, url, |r| {
        let r = r.header("Accept", "application/json");
        let r = if token.is_empty() { r } else { r.header("Authorization", format!("Bearer {token}")) };
        match body {
            Some(body) => r.json(body),
            None => r.header("Content-Type", "application/json"),
        }
    })
    .await
    .map_err(|_| Refusal::Silent)?;
    let status = response.status().as_u16();
    let good = response.status().is_success();
    let data = body_of(response).await.map_err(|_| Refusal::Silent)?;
    let value: Value = serde_json::from_slice(&data).unwrap_or_default();
    if value.has("XErr") {
        return Err(Refusal::Said(
            match value.i("XErr") {
                2148916233 => "userNotFound",
                2148916235 => "bannedCountry",
                2148916236..=2148916238 => "child",
                _ => "xsts",
            }
            .into(),
        ));
    }
    if !good && !(name == "profile" && status == 404) {
        return Err(if status >= 500 { Refusal::Silent } else { Refusal::Said(name.into()) });
    }
    Ok(value)
}

async fn microsoft(form: &str) -> Step<Value> {
    let response = web(Method::POST, "https://login.live.com/oauth20_token.srf", |r| r.header("Content-Type", "application/x-www-form-urlencoded").body(form.to_string())).await.map_err(|_| Refusal::Silent)?;
    let (status, good) = (response.status().as_u16(), response.status().is_success());
    let data = body_of(response).await.map_err(|_| Refusal::Silent)?;
    if !good {
        return Err(if status >= 500 { Refusal::Silent } else { Refusal::Said("microsoft".into()) });
    }
    serde_json::from_slice(&data).map_err(|_| Refusal::Silent)
}

pub struct Entry {
    pub token: String,
    pub name: String,
    pub uuid: String,
    pub xuid: String,
}

async fn minecraft(token: &Value) -> Step<Entry> {
    let xbox = ask(
        Method::POST,
        "https://user.auth.xboxlive.com/user/authenticate",
        "xboxLive",
        Some(&json!({ "Properties": { "AuthMethod": "RPS", "SiteName": "user.auth.xboxlive.com", "RpsTicket": format!("d={}", token.s("access_token")) }, "RelyingParty": "http://auth.xboxlive.com", "TokenType": "JWT" })),
        "",
    )
    .await?;
    let xsts = ask(
        Method::POST,
        "https://xsts.auth.xboxlive.com/xsts/authorize",
        "xsts",
        Some(&json!({ "Properties": { "SandboxId": "RETAIL", "UserTokens": [xbox["Token"]] }, "RelyingParty": "rp://api.minecraftservices.com/", "TokenType": "JWT" })),
        "",
    )
    .await?;
    let identity = format!("XBL3.0 x={};{}", xsts["DisplayClaims"]["xui"][0].s("uhs"), xsts.s("Token"));
    let login = ask(Method::POST, "https://api.minecraftservices.com/authentication/login_with_xbox", "login", Some(&json!({ "identityToken": identity })), "").await?;
    let access = login.s("access_token");
    let profile = ask(Method::GET, "https://api.minecraftservices.com/minecraft/profile", "profile", None, &access).await?;
    if !profile.has("id") || !profile.has("name") {
        return Err(Refusal::Said("profile".into()));
    }
    let xuid = access.split('.').nth(1).and_then(|part| URL_SAFE_NO_PAD.decode(part.trim_end_matches('=')).ok()).and_then(|b| serde_json::from_slice::<Value>(&b).ok()).map(|v| v.s("xuid")).unwrap_or_default();
    Ok(Entry { token: access, name: profile.s("name"), uuid: profile.s("id"), xuid })
}

async fn window() -> Res<String> {
    if trial_note("OSY_ASKED", "вход Microsoft") {
        return Err(plain("closed"));
    }
    let url = format!("https://login.live.com/oauth20_authorize.srf?client_id={CLIENT}&response_type=code&redirect_uri={}&scope=XboxLive.signin%20offline_access&prompt=select_account&mkt=en-US", enc(BACK));
    let (tell, hear) = oneshot::channel::<Option<String>>();
    let tell = Arc::new(Mutex::new(Some(tell)));
    let (found, gone) = (tell.clone(), tell);
    let page = url::Url::parse(&url).map_err(|e| Fail::new(e.to_string()))?;
    let view = WebviewWindowBuilder::new(&app(), format!("login{}", now()), WebviewUrl::External(page))
        .title("Microsoft")
        .inner_size(500.0, 650.0)
        .resizable(false)
        .center()
        .data_directory(crate::window::view_folder())
        .additional_browser_args(&crate::window::browser_args())
        .on_navigation(move |url| {
            if url.as_str().starts_with(BACK) {
                if let Some(tell) = found.lock().take() {
                    let _ = tell.send(url.query_pairs().find(|(k, _)| k == "code").map(|(_, v)| v.into_owned()));
                }
                return false;
            }
            true
        })
        .build()?;
    view.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::Destroyed) {
            if let Some(tell) = gone.lock().take() {
                let _ = tell.send(None);
            }
        }
    });
    let code = hear.await.unwrap_or(None);
    let _ = view.destroy();
    code.ok_or_else(|| plain("closed"))
}

pub async fn enter(fresh: bool) -> Res<Entry> {
    let mut token = None;
    if let Some(me) = account().filter(|a| !fresh && !a.refresh.is_empty()) {
        if let Ok(refresh) = vault::unlock_text(&me.refresh) {
            match microsoft(&format!("client_id={CLIENT}&refresh_token={}&grant_type=refresh_token", enc(&refresh))).await {
                Ok(found) => token = Some(found),
                Err(Refusal::Silent) => return Err(silent()),
                Err(_) => {}
            }
        }
    }
    let token = match token {
        Some(token) => token,
        None => {
            let code = window().await?;
            microsoft(&format!("client_id={CLIENT}&code={}&grant_type=authorization_code&redirect_uri={}", enc(&code), enc(BACK))).await.map_err(explain)?
        }
    };
    let entry = minecraft(&token).await.map_err(explain)?;
    let mine = Account { kind: "ms".into(), name: entry.name.clone(), uuid: entry.uuid.clone(), refresh: vault::lock_text(&token.s("refresh_token")).unwrap_or_default() };
    if account().is_none() {
        keep_skin(&mine.key());
    }
    edit(|c| c.use_account(mine));
    save();
    Ok(entry)
}

pub async fn authorize() -> Res<Auth> {
    let me = account().ok_or_else(|| Fail::new("Сначала войдите в аккаунт (Настройки)"))?;
    if !me.ms() {
        return Ok(crate::minecraft::offline_auth(&me.name));
    }
    match enter(false).await {
        Ok(e) => Ok(Auth { token: e.token, client: random_hex(16), uuid: e.uuid, name: e.name, xuid: e.xuid, kind: "msa".into() }),
        Err(error) if error.offline && !me.uuid.is_empty() => {
            note("Microsoft не отвечает: запуск без входа");
            notice("Microsoft не отвечает, поэтому игра запустится без входа. Свои миры откроются, а на серверы не пустит.");
            Ok(Auth { token: "0".into(), client: random_hex(16), uuid: me.uuid, name: me.name, xuid: String::new(), kind: "msa".into() })
        }
        Err(error) => Err(error),
    }
}

fn idle() -> Res<()> {
    if LIVE.launching.load(Ordering::SeqCst) {
        return fail("Подождите, пока игра запустится");
    }
    Ok(())
}

pub fn offline(name: &str) -> Res<Value> {
    idle()?;
    let name = name.trim();
    if !(3..=16).contains(&name.len()) || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_') {
        return fail("Ник должен содержать 3–16 символов: латиница, цифры или _");
    }
    let mine = Account { kind: "offline".into(), name: name.into(), ..Default::default() };
    if account().is_none() {
        keep_skin(&mine.key());
    }
    edit(|c| c.use_account(mine));
    save();
    Ok(state())
}

pub async fn microsoft_login() -> Res<Value> {
    idle()?;
    enter(true).await?;
    Ok(state())
}

pub fn choose(key: &str) -> Res<Value> {
    idle()?;
    let found = with(|c| c.accounts.iter().find(|a| a.key() == key).cloned()).ok_or_else(|| Fail::new("Аккаунт не найден"))?;
    edit(|c| c.use_account(found));
    save();
    Ok(state())
}

pub fn logout(key: &str) -> Res<Value> {
    idle()?;
    edit(|c| {
        let gone = if key.is_empty() { c.account.as_ref().map(Account::key).unwrap_or_default() } else { key.to_string() };
        c.accounts.retain(|a| a.key() != gone);
        if c.account.as_ref().map(|a| a.key() == gone).unwrap_or(false) {
            c.account = c.accounts.first().cloned();
        }
    });
    save_with(true);
    Ok(state())
}
