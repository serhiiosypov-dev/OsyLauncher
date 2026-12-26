use crate::base::*;
use crate::leave::{calm, may_leave, quit};
use crate::net::*;
use crate::rx;
use reqwest::Method;
use serde_json::{json, Value};
use std::os::windows::process::CommandExt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

const REPO: &str = "serhiiosypov-dev/OsyLauncher";

fn newer(a: &str, b: &str) -> bool {
    let parts = |v: &str| -> Vec<u64> { v.trim_start_matches('v').split('.').map(|n| n.parse().unwrap_or(0)).chain([0, 0, 0]).take(3).collect() };
    parts(a) > parts(b)
}

struct Release {
    version: String,
    url: String,
    name: String,
    size: i64,
    sha: String,
    page: String,
}

async fn latest() -> Res<Option<Release>> {
    let work = async {
        let response = web(Method::GET, &format!("https://api.github.com/repos/{REPO}/releases/latest"), |r| r.header("User-Agent", "OsyLauncher").header("Accept", "application/vnd.github+json")).await?;
        if !response.status().is_success() {
            return fail(format!("GitHub {}", response.status().as_u16()));
        }
        Ok(serde_json::from_slice::<Value>(&body_of(response).await?)?)
    };
    let rel = tokio::time::timeout(Duration::from_secs(30), work).await.unwrap_or_else(|_| fail("GitHub не ответил"))?;
    let version = rel.s("tag_name").trim_start_matches('v').to_string();
    if rel.b("draft") || rel.b("prerelease") || !rx!(r"^\d+\.\d+\.\d+$").is_match(&version) {
        return Ok(None);
    }
    let asset = rel.list("assets").into_iter().find(|a| rx!(r"^OsyLauncher-Setup-(\d+\.\d+\.\d+)\.exe$").captures(&a.s("name")).map(|m| m[1] == version).unwrap_or(false)).unwrap_or_default();
    let url = asset.s("browser_download_url");
    let own = url.starts_with(&format!("https://github.com/{REPO}/releases/download/"));
    let sha = rx!(r"(?i)^sha256:([0-9a-f]{64})$").captures(&asset.s("digest")).map(|m| m[1].to_lowercase());
    let sha = sha.or_else(|| rx!(r"(?i)SHA-256:\s*`?([0-9a-f]{64})`?").captures(&rel.s("body")).map(|m| m[1].to_lowercase())).unwrap_or_default();
    Ok(Some(Release { page: format!("https://github.com/{REPO}/releases/tag/v{version}"), version, url: if own { url } else { String::new() }, name: asset.s("name"), size: asset.i("size"), sha }))
}

fn fits(rel: &Release) -> bool {
    newer(&rel.version, VERSION) && !rel.url.is_empty() && !rel.sha.is_empty()
}

pub async fn check() -> Value {
    match latest().await {
        Ok(Some(rel)) => json!({ "current": VERSION, "available": fits(&rel), "version": rel.version, "size": if fits(&rel) { rel.size } else { 0 }, "page": rel.page }),
        Ok(None) => json!({ "current": VERSION, "available": false, "version": "", "size": 0, "page": "" }),
        Err(error) => json!({ "current": VERSION, "available": false, "error": error.text }),
    }
}

pub fn installed() -> bool {
    crate::setup::is_installed()
}

static BUSY: AtomicBool = AtomicBool::new(false);

struct Working;

impl Drop for Working {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::SeqCst);
    }
}

pub async fn install() -> Res<Value> {
    if BUSY.load(Ordering::SeqCst) {
        return fail("Обновление уже скачивается");
    }
    calm()?;
    if !installed() {
        return fail("Обновление работает только в установленном лаунчере");
    }
    BUSY.store(true, Ordering::SeqCst);
    let _working = Working;
    let later = json!({ "ok": false, "later": true });
    if !may_leave().await {
        return Ok(later);
    }
    let rel = latest().await?.filter(fits).ok_or_else(|| Fail::new("Новая версия не найдена"))?;
    let folder = std::env::temp_dir().join("OsyLauncher-update");
    let file = folder.join(&rel.name);
    if hash_file(&file, "sha256").await.map(|s| s != rel.sha).unwrap_or(true) {
        remove(&folder);
        grab(&rel.url, &file, &format!("OsyLauncher {}", rel.version)).await?;
    }
    if hash_file(&file, "sha256").await? != rel.sha {
        remove(&file);
        return fail("Файл обновления повреждён: контрольная сумма не совпала. Попробуйте ещё раз.");
    }
    calm()?;
    if !may_leave().await {
        return Ok(later);
    }
    std::process::Command::new(&file)
        .args(["/S", "--updated", "--force-run"])
        .creation_flags(0x0000_0208)
        .spawn()
        .map_err(|_| Fail::new("Windows не дала запустить установщик. Проверьте, не заблокировал ли его антивирус."))?;
    tauri::async_runtime::spawn(async {
        sleep(400).await;
        quit();
    });
    Ok(json!({ "ok": true, "version": rel.version }))
}

#[cfg(test)]
mod tests {
    use super::newer;

    #[test]
    fn compares_releases() {
        assert!(newer("4.0.1", "4.0.0"));
        assert!(newer("v10.0.0", "9.9.9"));
        assert!(!newer("4.0.0", "4.0.0"));
        assert!(!newer("3.9.9", "4.0.0"));
    }
}
