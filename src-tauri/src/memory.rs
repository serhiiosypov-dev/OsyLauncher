use crate::base::*;
use crate::files::measure_now;
use crate::mods::mod_files_now;
use crate::rx;
use serde_json::{json, Value};

const MB: u64 = 1024 * 1024;
const MOST: i64 = 16;
pub const MORE: &str = "ramMore";
const STEP: i64 = 2;

pub struct Plan {
    pub auto: bool,
    pub ram: i64,
    pub best: i64,
    pub mods: usize,
    pub packs: u64,
    pub more: i64,
}

fn age(mc: &str) -> i64 {
    if let Some(m) = rx!(r"^(\d\d)w\d\d").captures(mc) {
        return match m[1].parse::<i64>().unwrap_or(0) {
            26.. => 26,
            24..=25 => 21,
            year => (year - 3).min(20),
        };
    }
    let Some(m) = rx!(r"^(\d+)\.(\d+)").captures(mc) else { return 0 };
    match (m[1].parse::<i64>().unwrap_or(0), m[2].parse::<i64>().unwrap_or(0)) {
        (1, minor) => minor,
        (major, _) => major,
    }
}

fn wish(mc: &str, mods: usize, mods_mb: u64, packs_mb: u64) -> i64 {
    let age = age(mc);
    let bare = match age {
        26.. => 3500,
        17..=25 => 3000,
        13..=16 => 2000,
        8..=12 => 1500,
        _ => 1000,
    };
    let (each, weight) = if age >= 13 { (18, 4) } else { (14, 3) };
    let all = bare + mods as i64 * each + mods_mb as i64 * weight + (packs_mb as i64 * 5).min(3000);
    (all + 1023) / 1024
}

pub fn most(total: i64) -> i64 {
    if total <= 8 { total / 2 } else { total - 6 }.clamp(1, MOST)
}

fn worn_packs(p: &Profile) -> u64 {
    let text = read_text(&p.dir().join("options.txt")).unwrap_or_default();
    let row = rx!(r"(?m)^resourcePacks:(\[.*\])[ \t\r]*$").captures(&text).map(|m| m[1].to_string()).unwrap_or_default();
    let root = p.dir().join("resourcepacks");
    let list = serde_json::from_str::<Vec<String>>(&row).unwrap_or_default();
    list.iter().map(|x| x.strip_prefix("file/").unwrap_or(x)).filter(|x| !x.is_empty() && base_name(x) == **x).map(|x| measure_now(&root.join(x)).bytes).sum()
}

pub fn by_itself(p: &Profile) -> bool {
    p.settings.get("autoRam").and_then(Value::as_bool).unwrap_or(p.settings.get("ram").is_none() && settings().auto_ram)
}

pub fn plan_now(p: &Profile) -> Plan {
    let on: Vec<u64> = if p.vanilla() { Vec::new() } else { mod_files_now(p).iter().filter(|f| !f.disabled).map(|f| f.size).collect() };
    let packs = worn_packs(p);
    let more = p.extra.get(MORE).and_then(Value::as_i64).unwrap_or(0).max(0);
    let best = (wish(&p.mc, on.len(), on.iter().sum::<u64>() / MB, packs / MB) + more).min(most(total_ram()));
    let auto = by_itself(p);
    let own = p.settings.get("ram").and_then(Value::as_i64).filter(|n| *n > 0).unwrap_or(settings().ram);
    Plan { auto, ram: if auto { best } else { own.min(total_ram() - 1).max(1) }, best, mods: on.len(), packs, more }
}

pub async fn plan(p: &Profile) -> Res<Plan> {
    let p = p.clone();
    blocking(move || Ok(plan_now(&p))).await
}

pub async fn show(id: &str) -> Res<Value> {
    let x = plan(&need(id)?).await?;
    Ok(json!({ "auto": x.auto, "ram": x.ram, "best": x.best, "mods": x.mods, "packs": x.packs, "more": x.more }))
}

pub async fn next_step(p: &Profile) -> Option<(i64, i64)> {
    let now = plan(p).await.ok()?.ram;
    let next = (now + STEP).min(most(total_ram()));
    (next > now).then_some((now, next))
}

pub fn raise(p: &Profile, by: i64, to: i64) {
    let auto = by_itself(p);
    edit_prof(&p.id, |p| {
        if auto {
            let more = p.extra.get(MORE).and_then(Value::as_i64).unwrap_or(0).max(0);
            p.extra.insert(MORE.into(), json!(more + by));
        } else {
            p.settings.insert("ram".into(), json!(to));
        }
    });
    save();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grows_with_the_build() {
        assert_eq!(wish("b1.7.3", 0, 0, 0), 1);
        assert_eq!(wish("1.8.9", 0, 0, 0), 2);
        assert_eq!(wish("1.16.5", 0, 0, 0), 2);
        assert_eq!(wish("1.21.1", 0, 0, 0), 3);
        assert_eq!(wish("26.1", 0, 0, 0), 4);
        assert_eq!(wish("1.21.1", 100, 120, 0), 6);
        assert_eq!(wish("1.21.1", 200, 250, 0), 8);
        assert_eq!(wish("1.12.2", 200, 250, 0), 5);
        assert_eq!(wish("1.21.1", 0, 0, 300), 5);
        assert_eq!(wish("1.21.1", 0, 0, 5000), wish("1.21.1", 0, 0, 900));
    }

    #[test]
    fn leaves_room_for_windows() {
        assert_eq!([2, 4, 8, 12, 16, 32, 64].map(most), [1, 2, 4, 6, 10, 16, 16]);
    }

    #[test]
    fn knows_the_age() {
        assert_eq!(["1.7.10", "1.21.11", "26.4.1", "26w10a", "25w14a", "20w45a", "19w02a", "b1.7.3", "a1.2.6", "1.14.2 Pre-Release 4"].map(age), [7, 21, 26, 26, 21, 17, 16, 0, 0, 14]);
    }
}
