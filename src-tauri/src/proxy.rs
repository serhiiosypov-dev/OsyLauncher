use parking_lot::Mutex;
use std::collections::HashMap;
use std::sync::LazyLock;
use std::time::{Duration, Instant};
use windows::core::{HSTRING, PCWSTR, PWSTR};
use windows::Win32::Foundation::{GlobalFree, HGLOBAL};
use windows::Win32::Networking::WinHttp::*;

type Known = HashMap<String, (Instant, Option<String>)>;
static KNOWN: LazyLock<Mutex<Known>> = LazyLock::new(Default::default);

fn take(text: PWSTR) -> String {
    if text.is_null() {
        return String::new();
    }
    unsafe {
        let out = text.to_string().unwrap_or_default();
        let _ = GlobalFree(Some(HGLOBAL(text.0 as *mut _)));
        out
    }
}

fn pick(list: &str, scheme: &str) -> Option<String> {
    let mut plain = None;
    let mut socks = None;
    for part in list.split([';', ' ']).map(str::trim).filter(|p| !p.is_empty()) {
        match part.split_once('=') {
            Some((kind, place)) if kind.eq_ignore_ascii_case(scheme) => return Some(dress(place, "http")),
            Some((kind, place)) if kind.eq_ignore_ascii_case("socks") => socks = Some(dress(place, "socks5h")),
            Some(_) => {}
            None => {
                plain.get_or_insert(dress(part, "http"));
            }
        }
    }
    plain.or(socks)
}

fn dress(place: &str, usual: &str) -> String {
    if place.contains("://") {
        place.replacen("socks://", "socks5h://", 1)
    } else {
        format!("{usual}://{place}")
    }
}

fn skipped(rules: &str, host: &str) -> bool {
    rules.split([';', ' ']).map(|r| r.trim().to_lowercase()).filter(|r| !r.is_empty()).any(|rule| {
        if rule == "<local>" {
            return !host.contains('.');
        }
        let rule = rule.split("://").last().unwrap_or("").split(':').next().unwrap_or("").to_string();
        let mut rest = host;
        let parts: Vec<&str> = rule.split('*').collect();
        for (i, part) in parts.iter().enumerate() {
            match rest.find(part) {
                Some(0) => rest = &rest[part.len()..],
                Some(at) if i > 0 => rest = &rest[at + part.len()..],
                _ => return false,
            }
        }
        rest.is_empty() || rule.ends_with('*')
    })
}

fn script(place: &str, url: &str, scheme: &str) -> Option<String> {
    unsafe {
        let session = WinHttpOpen(PCWSTR::null(), WINHTTP_ACCESS_TYPE_NO_PROXY, PCWSTR::null(), PCWSTR::null(), 0);
        if session.is_null() {
            return None;
        }
        let _ = WinHttpSetTimeouts(session, 5000, 5000, 5000, 5000);
        let place = HSTRING::from(place);
        let mut options = WINHTTP_AUTOPROXY_OPTIONS { dwFlags: WINHTTP_AUTOPROXY_CONFIG_URL, lpszAutoConfigUrl: PCWSTR(place.as_ptr()), fAutoLogonIfChallenged: true.into(), ..Default::default() };
        let mut found = WINHTTP_PROXY_INFO::default();
        let done = WinHttpGetProxyForUrl(session, &HSTRING::from(url), &mut options, &mut found).is_ok();
        let _ = WinHttpCloseHandle(session);
        if !done {
            return None;
        }
        let list = take(found.lpszProxy);
        take(found.lpszProxyBypass);
        if found.dwAccessType == WINHTTP_ACCESS_TYPE_NAMED_PROXY {
            pick(&list, scheme)
        } else {
            None
        }
    }
}

fn ask(url: &str) -> Option<String> {
    let parsed = url::Url::parse(url).ok()?;
    let host = parsed.host_str()?.to_lowercase();
    let mut set = WINHTTP_CURRENT_USER_IE_PROXY_CONFIG::default();
    unsafe { WinHttpGetIEProxyConfigForCurrentUser(&mut set).ok()? };
    let (list, rules, auto) = (take(set.lpszProxy), take(set.lpszProxyBypass), take(set.lpszAutoConfigUrl));
    if !auto.is_empty() {
        if let Some(found) = script(&auto, url, parsed.scheme()) {
            return Some(found);
        }
    }
    if list.is_empty() || skipped(&rules, &host) {
        return None;
    }
    pick(&list, parsed.scheme())
}

pub fn for_url(url: &str) -> Option<String> {
    let key = crate::net::host_of(url);
    if let Some((at, found)) = KNOWN.lock().get(&key) {
        if at.elapsed() < Duration::from_secs(20) {
            return found.clone();
        }
    }
    let found = ask(url);
    KNOWN.lock().insert(key, (Instant::now(), found.clone()));
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_by_scheme() {
        assert_eq!(pick("127.0.0.1:8080", "https").as_deref(), Some("http://127.0.0.1:8080"));
        assert_eq!(pick("http=a:1;https=b:2", "https").as_deref(), Some("http://b:2"));
        assert_eq!(pick("socks=127.0.0.1:1080", "https").as_deref(), Some("socks5h://127.0.0.1:1080"));
        assert_eq!(pick("http=a:1", "https"), None);
    }

    #[test]
    fn skips_local() {
        assert!(skipped("<local>;*.example.com", "printer"));
        assert!(skipped("<local>;*.example.com", "a.example.com"));
        assert!(!skipped("<local>;*.example.com", "example.org"));
        assert!(skipped("192.168.*", "192.168.0.4"));
        assert!(!skipped("192.168.*", "10.0.0.1"));
    }
}
