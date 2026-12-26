use crate::base::*;
use crate::net::*;
use crate::rx;
use reqwest::Method;
use serde_json::{json, Value};
use std::time::Duration;

const NEWS: &str = "https://raw.githubusercontent.com/serhiiosypov-dev/OsyLauncher/main/news.json";
const BUNDLED: &str = include_str!("../../news.json");

fn trio(value: &Value, max: usize) -> [String; 3] {
    let pick = |v: &Value| v.as_str().map(|s| cut(s.trim(), max)).unwrap_or_default();
    if value.is_string() {
        let one = pick(value);
        return [one.clone(), one.clone(), one];
    }
    let (ru, uk, en) = (pick(&value["ru"]), pick(&value["uk"]), pick(&value["en"]));
    let or = |list: [&String; 3]| list.into_iter().find(|x| !x.is_empty()).cloned().unwrap_or_default();
    [or([&ru, &en, &en]), or([&uk, &ru, &en]), or([&en, &ru, &ru])]
}

fn show(t: [String; 3]) -> Value {
    json!({ "ru": t[0], "uk": t[1], "en": t[2] })
}

fn whole(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.into();
    }
    let head = cut(text, max);
    match [". ", "! ", "? "].iter().filter_map(|x| head.rfind(x)).max().filter(|at| *at > head.len() / 2) {
        Some(at) => head[..=at].to_string(),
        None => format!("{}…", rx!(r"\s+\S*$").replace(&head, "")),
    }
}

fn safe(value: &str) -> String {
    match url::Url::parse(value) {
        Ok(u) if u.scheme() == "https" && matches!(u.host_str(), Some("t.me" | "github.com")) && u.username().is_empty() && u.password().is_none() => u.to_string(),
        _ => String::new(),
    }
}

fn clean(data: &Value) -> Vec<Value> {
    let list = data.as_array().cloned().unwrap_or_else(|| data.list("news"));
    list.iter()
        .filter(|n| rx!(r"^[A-Za-z0-9_.-]{1,80}$").is_match(&n.s("id")))
        .take(30)
        .map(|n| {
            let date = n.s("date");
            json!({ "id": n["id"], "date": if rx!(r"^\d{4}-\d{2}-\d{2}$").is_match(&date) { date } else { String::new() }, "title": show(trio(&n["title"], 140)), "text": show(trio(&n["text"], 8000).map(|t| whole(&t, 2000))), "url": safe(&n.s("url")) })
        })
        .filter(|n| !n["title"].s("ru").is_empty())
        .collect()
}

pub async fn list() -> Value {
    let work = async {
        let response = web(Method::GET, NEWS, |r| r.header("User-Agent", "OsyLauncher").header("Cache-Control", "no-cache")).await?;
        if !response.status().is_success() {
            return fail(response.status().as_u16().to_string());
        }
        Ok(clean(&serde_json::from_slice(&body_of(response).await?)?))
    };
    if let Ok(Ok(list)) = tokio::time::timeout(Duration::from_secs(8), work).await {
        if !list.is_empty() {
            return json!({ "list": list, "live": true });
        }
    }
    json!({ "list": clean(&serde_json::from_str(BUNDLED).unwrap_or_default()), "live": false })
}

pub const CLOCKS: [&str; 4] = ["nos.lol", "relay.primal.net", "nostr.mom", "offchain.pub"];

async fn lag(host: &str) -> Option<i64> {
    let from = now();
    let place = format!("https://{host}/");
    let asking = web(Method::HEAD, &place, |r| r);
    let response = tokio::time::timeout(Duration::from_secs(8), asking).await.ok()?.ok()?;
    let to = now();
    let at = parse_time(response.headers().get("date")?.to_str().ok()?)?;
    (to - from <= 6000).then_some(at + 500 - (from + to) / 2)
}

pub fn middle(mut list: Vec<i64>) -> i64 {
    list.sort();
    let half = list.len() / 2;
    if list.len() % 2 == 1 || list[half].abs() < list[half - 1].abs() {
        list[half]
    } else {
        list[half - 1]
    }
}

pub async fn clock() -> Value {
    let found: Vec<i64> = futures_util::future::join_all(CLOCKS.iter().map(|h| lag(h))).await.into_iter().flatten().collect();
    json!(if found.is_empty() { 0 } else { now() + middle(found) })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_news_are_sound() {
        let list = clean(&serde_json::from_str(BUNDLED).unwrap());
        assert!(list.len() > 3);
        assert!(list.iter().all(|n| !n["title"].s("en").is_empty()));
    }

    #[test]
    fn only_own_links() {
        assert_eq!(safe("https://evil.example/a"), "");
        assert_eq!(safe("https://t.me/osylauncher"), "https://t.me/osylauncher");
    }

    #[test]
    fn middle_clock() {
        assert_eq!(middle(vec![5, 1000, 7]), 7);
        assert_eq!(middle(vec![100, 5]), 5);
    }
}
