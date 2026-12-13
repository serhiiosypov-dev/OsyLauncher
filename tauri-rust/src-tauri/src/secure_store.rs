//! Small encrypted store for Supabase auth sessions. On Windows, DPAPI binds
//! each value to the current user and this device. Other platforms fail closed.

use std::{fs, path::PathBuf};

use sha2::{Digest, Sha256};

fn session_path(root: &std::path::Path, key: &str) -> Result<PathBuf, String> {
    let social_key = key.strip_prefix("osy-social-");
    let valid = key == "osy-microsoft" || social_key.is_some_and(|suffix|
        suffix.len() == 24 && suffix.bytes().all(|byte| byte.is_ascii_hexdigit()));
    if !valid {
        return Err("Недопустимый ключ сессии Supabase".into());
    }
    let hash = Sha256::digest(key.as_bytes());
    let name = hash.iter().map(|byte| format!("{byte:02x}")).collect::<String>();
    Ok(root.join("social-sessions").join(format!("{name}.bin")))
}

#[cfg(windows)]
fn transform(input: &[u8], entropy: Option<&[u8]>, encrypt: bool) -> Result<Vec<u8>, String> {
    use std::ptr;
    use windows_sys::Win32::{
        Foundation::LocalFree,
        Security::Cryptography::{
            CryptProtectData, CryptUnprotectData, CRYPT_INTEGER_BLOB,
            CRYPTPROTECT_UI_FORBIDDEN,
        },
    };

    if input.is_empty() || input.len() > 100_000 {
        return Err("Недопустимый размер сессии Supabase".into());
    }
    let mut source = CRYPT_INTEGER_BLOB { cbData: input.len() as u32, pbData: input.as_ptr() as *mut u8 };
    let mut extra = entropy.map(|bytes| CRYPT_INTEGER_BLOB { cbData: bytes.len() as u32, pbData: bytes.as_ptr() as *mut u8 });
    let extra_ptr = extra.as_mut().map_or(ptr::null_mut(), |blob| blob as *mut _);
    let mut output = CRYPT_INTEGER_BLOB { cbData: 0, pbData: ptr::null_mut() };
    let success = unsafe {
        if encrypt {
            CryptProtectData(&mut source, windows_sys::core::w!("OsyLauncher Supabase session"), extra_ptr, ptr::null_mut(), ptr::null(), CRYPTPROTECT_UI_FORBIDDEN, &mut output)
        } else {
            CryptUnprotectData(&mut source, ptr::null_mut(), extra_ptr, ptr::null_mut(), ptr::null(), CRYPTPROTECT_UI_FORBIDDEN, &mut output)
        }
    };
    if success == 0 || output.pbData.is_null() {
        return Err("Windows не смог расшифровать сессию Supabase. Подключитесь к серверу друзей ещё раз.".into());
    }
    let result = unsafe { std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec() };
    unsafe { LocalFree(output.pbData.cast()); }
    Ok(result)
}

#[cfg(not(windows))]
fn transform(_input: &[u8], _entropy: Option<&[u8]>, _encrypt: bool) -> Result<Vec<u8>, String> {
    Err("Защищённое хранение Supabase пока доступно только в сборке Windows".into())
}

pub fn get(root: &std::path::Path, key: &str) -> Result<Option<String>, String> {
    let path = session_path(root, key)?;
    if !path.is_file() { return Ok(None); }
    let encrypted = fs::read(&path).map_err(|error| format!("Не удалось прочитать защищённую сессию: {error}"))?;
    let clear = match transform(&encrypted, Some(key.as_bytes()), false) {
        Ok(clear) => clear,
        Err(_) => {
            // Electron's safeStorage DPAPI payload did not use per-session entropy.
            // Upgrade it in place the first time the Tauri build reads it.
            let clear = transform(&encrypted, None, false)?;
            let protected = transform(&clear, Some(key.as_bytes()), true)?;
            fs::write(&path, protected).map_err(|error| format!("Не удалось обновить защиту сессии: {error}"))?;
            clear
        }
    };
    String::from_utf8(clear).map(Some).map_err(|_| "Сохранённая сессия Supabase повреждена".into())
}

pub fn set(root: &std::path::Path, key: &str, value: &str) -> Result<(), String> {
    if value.len() > 100_000 { return Err("Размер сессии Supabase превышает 100 КБ".into()); }
    let path = session_path(root, key)?;
    let parent = path.parent().ok_or("Некорректное хранилище сессий")?;
    fs::create_dir_all(parent).map_err(|error| format!("Не удалось создать хранилище сессий: {error}"))?;
    let encrypted = transform(value.as_bytes(), Some(key.as_bytes()), true)?;
    let temp = path.with_extension("bin.tmp");
    fs::write(&temp, encrypted).map_err(|error| format!("Не удалось сохранить защищённую сессию: {error}"))?;
    fs::rename(temp, path).map_err(|error| format!("Не удалось обновить защищённую сессию: {error}"))
}

pub fn remove(root: &std::path::Path, key: &str) -> Result<(), String> {
    let path = session_path(root, key)?;
    if path.exists() { fs::remove_file(path).map_err(|error| format!("Не удалось удалить сессию Supabase: {error}"))?; }
    Ok(())
}

pub fn exists(root: &std::path::Path, key: &str) -> bool {
    session_path(root, key).is_ok_and(|path| path.is_file())
}

pub fn import_legacy_dpapi(root: &std::path::Path, key: &str, encrypted: &[u8]) -> Result<String, String> {
    let clear = transform(encrypted, None, false)?;
    let value = String::from_utf8(clear).map_err(|_| "Старый токен Microsoft повреждён".to_owned())?;
    set(root, key, &value)?;
    Ok(value)
}

/// Migrate the earlier Tauri Store JSON file without retaining the plaintext
/// token there. Other entries are preserved for forward compatibility.
pub fn migrate_store_file(root: &std::path::Path, store: &std::path::Path, key: &str) -> Result<Option<String>, String> {
    if let Some(saved) = get(root, key)? { return Ok(Some(saved)); }
    if !store.is_file() { return Ok(None); }
    let contents = fs::read(store).map_err(|error| format!("Не удалось прочитать старое хранилище сессии: {error}"))?;
    let mut data: serde_json::Value = serde_json::from_slice(&contents).map_err(|error| format!("Старое хранилище сессии повреждено: {error}"))?;
    let Some(saved) = data.get(key).and_then(serde_json::Value::as_str).map(str::to_owned) else { return Ok(None); };
    set(root, key, &saved)?;
    if let Some(object) = data.as_object_mut() { object.remove(key); }
    if data.as_object().is_some_and(serde_json::Map::is_empty) {
        fs::remove_file(store).map_err(|error| format!("Не удалось удалить старый файл сессии: {error}"))?;
    } else {
        let temp = store.with_extension("json.tmp");
        fs::write(&temp, serde_json::to_vec(&data).map_err(|error| error.to_string())?)
            .map_err(|error| format!("Не удалось обновить старое хранилище сессии: {error}"))?;
        fs::rename(temp, store).map_err(|error| format!("Не удалось обновить старое хранилище сессии: {error}"))?;
    }
    Ok(Some(saved))
}
