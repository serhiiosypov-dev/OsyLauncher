use crate::base::*;
use aes_gcm::aead::{Aead, KeyInit};
use base64::{engine::general_purpose::STANDARD, Engine};
use windows::core::PCWSTR;
use windows::Win32::Foundation::{LocalFree, HLOCAL};
use windows::Win32::Security::Cryptography::{CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB};

fn blob(data: &[u8]) -> CRYPT_INTEGER_BLOB {
    CRYPT_INTEGER_BLOB { cbData: data.len() as u32, pbData: data.as_ptr() as *mut u8 }
}

fn take(out: CRYPT_INTEGER_BLOB) -> Vec<u8> {
    unsafe {
        let data = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData as *mut _)));
        data
    }
}

pub fn lock(data: &[u8]) -> Res<Vec<u8>> {
    let mut out = CRYPT_INTEGER_BLOB::default();
    unsafe { CryptProtectData(&blob(data), PCWSTR::null(), None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out)? };
    Ok(take(out))
}

fn unlock_raw(data: &[u8]) -> Res<Vec<u8>> {
    let mut out = CRYPT_INTEGER_BLOB::default();
    unsafe { CryptUnprotectData(&blob(data), None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut out)? };
    Ok(take(out))
}

fn old_key() -> Res<Vec<u8>> {
    let state = read_json(&USER.join("Local State")).ok_or_else(|| Fail::new("Системное шифрование недоступно"))?;
    let key = STANDARD.decode(state["os_crypt"].s("encrypted_key")).map_err(|e| Fail::new(e.to_string()))?;
    unlock_raw(key.strip_prefix(b"DPAPI").unwrap_or(&key))
}

pub fn unlock(data: &[u8]) -> Res<Vec<u8>> {
    let Some(rest) = data.strip_prefix(b"v10").filter(|r| r.len() > 28) else { return unlock_raw(data) };
    let key = old_key()?;
    let cipher = aes_gcm::Aes256Gcm::new_from_slice(&key).map_err(|e| Fail::new(e.to_string()))?;
    cipher.decrypt(aes_gcm::Nonce::from_slice(&rest[..12]), &rest[12..]).map_err(|e| Fail::new(e.to_string()))
}

pub fn lock_text(text: &str) -> Res<String> {
    Ok(STANDARD.encode(lock(text.as_bytes())?))
}

pub fn unlock_text(text: &str) -> Res<String> {
    let data = STANDARD.decode(text).map_err(|e| Fail::new(e.to_string()))?;
    String::from_utf8(unlock(&data)?).map_err(|e| Fail::new(e.to_string()))
}

#[cfg(test)]
mod tests {
    #[test]
    fn keeps_a_secret() {
        let shut = super::lock_text("ключ").unwrap();
        assert!(!shut.contains("ключ"));
        assert_eq!(super::unlock_text(&shut).unwrap(), "ключ");
    }
}
