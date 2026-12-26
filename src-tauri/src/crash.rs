use crate::base::{cut, re};
use crate::rx;
use regex::Regex;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

#[derive(Clone, Default, Debug)]
pub struct Mod {
    pub file: String,
    pub id: String,
    pub name: String,
    pub gives: Vec<String>,
    pub needs: Vec<String>,
    pub at: i64,
}

#[derive(Default, Debug)]
pub struct Verdict {
    pub category: String,
    pub diagnosis: String,
    pub part: Vec<String>,
    pub blame: Vec<String>,
}

const HEAP: &str = "В аргументах Java неверно задана память. Уберите оттуда -Xmx и -Xms: для памяти есть отдельная настройка.";
const COLLECTORS: &str = "В аргументах Java выбраны сразу два сборщика мусора. Оставьте один или очистите поле.";
const ROOM: &str = "Windows не хватило памяти для игры. Закройте лишние программы или выделите сборке меньше памяти.";
const DISK: &str = "На диске закончилось место. Освободите его и запустите игру ещё раз.";
const LOCKED: &str = "Этот мир уже открыт в другой игре. Закройте её и зайдите снова.";
const WORLD: &str = "Похоже, повреждён файл мира. Верните мир из копии: кнопка «Миры», затем «Восстановить».";
const FILES: &str = "Файлы самой игры повреждены или пропали. В меню «Ещё» нажмите «Починить файлы».";
const VIRUS: &str = "Антивирус убрал файл игры. Добавьте папку лаунчера в его исключения, а потом в меню «Ещё» нажмите «Починить файлы».";
const SHADER: &str = "Сбой в шейдере. Выключите его или обновите вместе с модом Iris или Oculus.";
const ASSETS: &str = "Не все файлы игры скачались. Проверьте интернет и нажмите «Играть» ещё раз: лаунчер докачает недостающее.";
const JAVA: &str = "Какому-то моду нужна другая версия Java. Лаунчер сам берёт ту, что подходит Minecraft, поэтому обновите последний добавленный мод или выключите его.";
const MEMORY: &str = "Игра упёрлась в лимит памяти. Уменьшите число тяжёлых модов или выделите профилю больше оперативной памяти, оставив память Windows.";
const LOADER: &str = "Моду нужен загрузчик новее. Откройте «Параметры сборки» и нажмите «Обновить загрузчик».";
const MODS: &str = "Похоже на конфликт модов или несовместимую зависимость. Проверьте последние установленные и обновлённые моды; откатите их через историю версий.";
const GRAPHICS: &str = "Ошибка графики. Обновите драйвер видеокарты. Если видеокарт две, включите «Мощная видеокарта» в игровых параметрах.";
const NETWORK: &str = "Сбой сети при загрузке или подключении. Проверьте соединение и повторите запуск; незавершённые загрузки можно продолжить.";
const DEPENDENCY: &str = "Не найдена библиотека или обнаружена несовместимая версия мода. Проверьте зависимости модов и восстановите файлы профиля.";

type Rules = LazyLock<Vec<(Regex, &'static str, &'static str)>>;

fn rules(list: &[(&str, &'static str, &'static str)]) -> Vec<(Regex, &'static str, &'static str)> {
    list.iter().map(|(p, c, t)| (re(p), *c, *t)).collect()
}

static SURE: Rules = LazyLock::new(|| {
    rules(&[
        (r"(?i)NoSuchFileException[^\n]*assets[\\/]objects|Не скачались файлы игры", "network", ASSETS),
        (r"(?i)UnsupportedClassVersionError|compiled by a more recent version of the Java|requires? (?:at least )?Java (?:version )?\d+|requires [^\n]*\(java\)", "java", JAVA),
        (r"(?im)^# (?:There is insufficient memory for the Java Runtime|Native memory allocation \([A-Za-z0-9_]+\) failed)|OutOfMemoryError: unable to create (?:new )?native thread|paging file is too small|файл подкачки слишком мал", "room", ROOM),
        (r"(?i)OutOfMemoryError|Java heap space", "memory", MEMORY),
        (r"(?im)^Error: (?:Unable to initialize main class|Could not find or load main class (?:net\.|cpw\.|org\.|io\.)|Invalid or corrupt jarfile)", "files", FILES),
        (r"(?i)requires [^\n]*\((?:fabricloader|quilt_loader)\)[^\n]*wrong version|Mod ID: '(?:neo)?forge', Requested by", "loader", LOADER),
        (r"(?i)ModResolutionException|Incompatible mods|Some of your mods are incompatible|Missing or unsupported mandatory dependencies|DuplicateModsFound", "mods", MODS),
        (r"(?im)does not appear to support OpenGL|Pixel format not accelerated|Failed to create (?:the |a )?(?:GLFW |OpenGL |GL )?(?:context|window)|^#\s+C\s+\[(?:nvoglv|atio|ig[A-Za-z0-9_]*icd|amdvlk)", "graphics", GRAPHICS),
    ])
});

static PLAIN: Rules = LazyLock::new(|| {
    rules(&[
        (r"(?i)not enough space on the disk|No space left on device|Недостаточно места на диске", "disk", DISK),
        (r"(?i)contains a virus|содержит вирус", "virus", VIRUS),
        (r"(?i)DirectoryLock\$LockException|session\.lock[^\n]*already locked", "world", LOCKED),
        (r"(?i)Loading NBT data|ReportedNbtException|Failed to (?:load|read)[^\n]*level\.dat|Exception reading[^\n]*level\.dat|Not in GZIP format", "world", WORLD),
        (r"(?i)ShaderCompileException|Shader compilation failed|\b(?:composite|gbuffers|deferred|shadow|final)[A-Za-z0-9_]*\.[fv]sh\b", "shader", SHADER),
    ])
});

static VM: Rules = LazyLock::new(|| {
    rules(&[
        (r"(?im)^Could not reserve enough space", "room", ROOM),
        (r"(?im)^Invalid (?:maximum|initial) heap size|^Initial heap size set to a larger|^Too small (?:maximum|initial) heap|exceeds the maximum representable size", "arguments", HEAP),
        (r"(?im)^Multiple garbage collectors selected|^Conflicting collector combinations", "arguments", COLLECTORS),
    ])
});

static MAYBE: Rules = LazyLock::new(|| {
    rules(&[
        (r"(?i)MixinApplyError|Mixin apply[^\n]*failed|Invalid(?:Mixin|Injection)Exception|MixinTransformerError|depends on", "mods", MODS),
        (r"GLFW error|\bOpenGL\b", "graphics", GRAPHICS),
        (r"(?i)Connection timed out|UnknownHostException|Connection refused|ECONNRESET|Failed to download", "network", NETWORK),
        (r"(?i)NoClassDefFoundError|ClassNotFoundException|NoSuchMethodError|NoSuchFieldError", "dependency", DEPENDENCY),
    ])
});

fn noise(line: &str) -> bool {
    rx!(r"^\[[A-Z]+\]: Launching with arguments|Ignoring duplicate module|enable-native-access|java\.lang\.System::load|^\s*in module org\.lwjgl").is_match(line)
}

fn opens(line: &str) -> bool {
    rx!(r#"(?i)---- Minecraft Crash Report ----|(?:Reported|Unreported) exception thrown|Exception in thread "(?:main|Render thread|Client thread|Server thread)"|A fatal error has been detected by the Java Runtime|Failed to start Minecraft|Could not execute entrypoint|Minecraft has crashed|Exception caught from launcher|Encountered an unexpected exception"#).is_match(line)
}

fn frame(line: &str) -> bool {
    rx!(r"^\s*(?:at\s|\.{3} \d+ |Caused by:|Suppressed:)").is_match(line)
}

pub fn crash_part(lines: &[String]) -> Vec<String> {
    let slice = |from: usize, to: usize| lines[from..to.min(lines.len())].to_vec();
    if let Some(report) = lines.iter().rposition(|l| l.contains("---- Minecraft Crash Report ----")) {
        let end = lines.iter().enumerate().position(|(i, l)| i > report && l.starts_with("-- System Details --")).unwrap_or(report + 200);
        return slice(report, end);
    }
    if let Some(mut start) = lines.iter().rposition(|l| opens(l)) {
        while let Some(more) = lines[..start].iter().rposition(|l| opens(l)).filter(|m| start - m < 150) {
            start = more;
        }
        return slice(start, start + 200);
    }
    let Some(end) = lines.iter().rposition(|l| frame(l)) else { return Vec::new() };
    let after = lines[end + 1..].iter().filter(|l| rx!(r"^\[[^\]]*\] ?\[[^\]]*/(?:INFO|WARN|ERROR|DEBUG)\]").is_match(l)).count();
    if lines.len() - end > 60 || after > 2 {
        return Vec::new();
    }
    let mut start = end;
    while start > 0 && frame(&lines[start]) {
        start -= 1;
    }
    slice(start, end + 1)
}

fn bad_argument(text: &str) -> String {
    let main_class = rx!(r"(?im)^Error: Could not find or load main class (\S+)").captures(text).map(|m| m[1].to_string()).filter(|k| !["net.", "cpw.", "org.", "io."].iter().any(|x| k.starts_with(x)));
    let key = [r"(?im)^Unrecognized (?:VM )?option:? '?([^'\s]+)", r"(?im)^Error: VM option '([^']+)' is (?:experimental|diagnostic|develop)", r"(?im)^Improperly specified VM option '([^'=]+)"]
        .iter()
        .find_map(|p| re(p).captures(text).map(|m| m[1].to_string()))
        .or(main_class);
    match key {
        Some(key) if !key.is_ascii() || key.contains('\u{fffd}') => "В аргументах Java есть лишние слова. Уберите их в параметрах сборки или в настройках.".into(),
        Some(key) => format!("Java не понимает аргумент «{}». Исправьте или уберите его из аргументов Java в параметрах сборки или в настройках.", cut(&key, 80)),
        None => String::new(),
    }
}

struct Clash {
    text: String,
    ids: Vec<String>,
}

fn clash(text: &str, mods: &[Mod]) -> Option<Clash> {
    let mut known: HashMap<String, String> = HashMap::new();
    for m in mods {
        for id in std::iter::once(&m.id).chain(&m.gives).filter(|x| !x.is_empty()) {
            known.insert(id.to_lowercase(), if m.name.is_empty() { m.id.clone() } else { m.name.clone() });
        }
    }
    let quoted: HashMap<String, String> = rx!(r"'([^'\n]{1,60})' \(([\w-]{1,64})\)").captures_iter(text).map(|m| (m[2].to_lowercase(), m[1].to_string())).collect();
    let name = |id: &str| -> String {
        let low = id.to_lowercase();
        known.get(&low).or(quoted.get(&low)).cloned().unwrap_or_else(|| {
            match low.as_str() {
                "fabric-api" | "fabric" => "Fabric API",
                "quilted_fabric_api" => "Quilted Fabric API",
                _ => id,
            }
            .to_string()
        })
    };
    let game = |id: &str| id.eq_ignore_ascii_case("minecraft");
    let (mut wants, mut wrong): (Vec<[String; 3]>, Vec<[String; 3]>) = (Vec::new(), Vec::new());
    let plain = rx!(r"§.").replace_all(text, "").into_owned();
    for m in rx!(r"Mod '([^'\n]+)' \(([\w-]+)\)[^\n]* requires [^\n]*? of (?:mod )?(?:'[^'\n]+' \(([\w-]+)\)|([\w-]+)), (which is missing|but only the wrong version)").captures_iter(&plain) {
        let id = m.get(3).or(m.get(4)).map(|x| x.as_str()).unwrap_or("");
        if &m[5] == "which is missing" { &mut wants } else { &mut wrong }.push([m[1].to_string(), id.to_string(), m[2].to_string()]);
    }
    for m in rx!(r"Mod ID: '([\w-]+)', Requested by: '([\w-]+)'[^\n]*Actual version: '([^']*)'").captures_iter(&plain) {
        let missing = m[3].to_lowercase().contains("missing") || m[3].to_lowercase().contains("null");
        if missing { &mut wants } else { &mut wrong }.push([name(&m[2]), m[1].to_string(), m[2].to_string()]);
    }
    for m in rx!(r"Mod ([\w-]+) requires ([\w-]+) [^\n]*\n?[^\n]*Currently, [\w-]+ is (not installed)?").captures_iter(&plain) {
        if m.get(3).is_some() { &mut wants } else { &mut wrong }.push([name(&m[1]), m[2].to_string(), m[1].to_string()]);
    }
    let mut need: Vec<String> = Vec::new();
    for [_, id, _] in &wants {
        if !game(id) && !need.contains(id) {
            need.push(id.clone());
        }
    }
    let whose = |list: &[&[String; 3]]| list.iter().map(|x| x[2].clone()).collect::<Vec<_>>();
    let found = |text: String, ids: Vec<String>| Some(Clash { text, ids });
    let lack: Vec<&[String; 3]> = wants.iter().filter(|x| !game(&x[1])).collect();
    if need.len() == 1 {
        return found(format!("Моду {} нужен мод {}, а его в сборке нет. Установите его на вкладке «Моды».", lack[0][0], name(&need[0])), whose(&lack));
    }
    if !need.is_empty() {
        return found(format!("В сборке не хватает модов: {}. Установите их на вкладке «Моды».", need.iter().take(5).map(|x| name(x)).collect::<Vec<_>>().join(", ")), whose(&lack));
    }
    let old: Vec<&[String; 3]> = wrong.iter().chain(&wants).filter(|x| game(&x[1])).collect();
    if let Some(first) = old.first() {
        return found(format!("Мод {} сделан для другой версии Minecraft. Обновите его или выключите.", first[0]), whose(&old));
    }
    if let Some(first) = wrong.first() {
        return found(format!("Моду {} нужна другая версия мода {}. Обновите оба.", first[0], name(&first[1])), whose(&wrong.iter().collect::<Vec<_>>()));
    }
    let m = rx!(r"Mod '([^'\n]+)' \(([\w-]+)\)[^\n]* is incompatible with [^\n]*? of (?:mod )?'([^'\n]+)' \(([\w-]+)\)").captures(&plain)?;
    let at = |id: &str| by_id(mods, id).map(|x| x.at).unwrap_or(0);
    let newer = if at(&m[4]) > at(&m[2]) { &m[4] } else { &m[2] };
    found(format!("Моды {} и {} не работают вместе. Выключите один из них.", &m[1], &m[3]), vec![newer.to_string()])
}

fn by_id<'a>(mods: &'a [Mod], id: &str) -> Option<&'a Mod> {
    let has = |m: &&Mod| std::iter::once(&m.id).chain(&m.gives).any(|x| x.eq_ignore_ascii_case(id));
    mods.iter().find(|m| m.id.eq_ignore_ascii_case(id)).or(mods.iter().find(has))
}

fn shared(id: &str) -> bool {
    rx!(r"(?i)^(?:fabric(?:-.*|loader)?|quilt.*|qsl|architectury|cloth[-_]config|forge|neoforge|minecraft|java|mixinextras|kotlinforforge|fabric_api)$").is_match(id)
}

const FEW: usize = 5;

pub fn turn_off(blame: &[String], mods: &[Mod]) -> Vec<Mod> {
    let mut out: Vec<Mod> = mods.iter().filter(|m| blame.contains(&m.file)).cloned().collect();
    if out.is_empty() || out.iter().any(|m| shared(&m.id)) {
        return Vec::new();
    }
    loop {
        let left: Vec<&Mod> = mods.iter().filter(|m| !out.iter().any(|x| x.file == m.file)).collect();
        let has = |list: &[&Mod], id: &str| list.iter().any(|m| std::iter::once(&m.id).chain(&m.gives).any(|x| x.eq_ignore_ascii_case(id)));
        let gone: Vec<&Mod> = out.iter().collect();
        let more: Vec<Mod> = left.iter().filter(|m| m.needs.iter().any(|id| has(&gone, id) && !has(&left, id))).map(|m| (*m).clone()).collect();
        if more.is_empty() {
            break;
        }
        out.extend(more);
    }
    if out.len() > FEW { Vec::new() } else { out }
}

fn plain_file(file: &str) -> String {
    let name = file.rsplit('/').next().unwrap_or("").to_lowercase();
    name.strip_suffix(".disabled").unwrap_or(&name).to_string()
}

fn suspect<'a>(part: &[String], mods: &'a [Mod]) -> Option<&'a Mod> {
    let mut by_id: HashMap<String, &Mod> = HashMap::new();
    let mut by_file: HashMap<String, &Mod> = HashMap::new();
    for m in mods {
        by_file.insert(plain_file(&m.file), m);
        for id in std::iter::once(&m.id).chain(&m.gives).filter(|x| !x.is_empty()) {
            by_id.entry(id.to_lowercase()).or_insert(m);
        }
    }
    let pick = |key: &str| -> Option<&'a Mod> {
        let low = key.to_lowercase();
        by_id.get(&low).or(by_file.get(&low)).copied().filter(|m| !shared(&m.id))
    };
    let text = part.join("\n");
    let mut named: Vec<String> = rx!(r"provided by '([\w-]+)'").captures(&text).map(|m| m[1].to_string()).into_iter().collect();
    if let Some(m) = rx!(r"Suspected Mods?:([\s\S]{0,600})").captures(&text) {
        let said = m[1].to_string();
        let block = rx!(r"\n\S").find(&said).map(|x| &said[..x.start()]).unwrap_or(&said);
        named.extend(rx!(r"\(([\w-]+)\)").captures_iter(block).map(|m| m[1].to_string()));
    }
    if let Some(found) = named.iter().find_map(|id| pick(id)) {
        return Some(found);
    }
    for line in part {
        for m in rx!(r"from mod ([\w-]+)|TRANSFORMER/([\w-]+)@|\$[a-z]{3}\w{3}\$([\w-]+)\$|\[([^/\\\[\]~]+?\.jar)").captures_iter(line) {
            let key = (1..=4).find_map(|i| m.get(i)).map(|x| x.as_str()).unwrap_or("");
            if let Some(found) = pick(key) {
                return Some(found);
            }
        }
    }
    None
}

pub fn explain(log: &str, report: &str, hint: &str, mods: &[Mod]) -> Verdict {
    let split = |text: &str| -> Vec<String> { text.split('\n').map(|l| l.trim_end_matches('\r').to_string()).filter(|l| !noise(l)).collect() };
    let (lines, told) = (split(log), split(report));
    let part = if told.len() > 1 {
        let found = crash_part(&told);
        if found.is_empty() {
            told.iter().take(80).cloned().collect()
        } else {
            found
        }
    } else {
        crash_part(&lines)
    };
    let all = format!("{}\n{}\n{hint}", lines.join("\n"), part.join("\n"));
    let say = |category: &str, diagnosis: String, part: Vec<String>| Verdict { category: category.into(), diagnosis, part, blame: Vec::new() };
    let blamed = |ids: &[String]| -> Vec<String> {
        let mut files: Vec<String> = Vec::new();
        for m in ids.iter().filter_map(|id| by_id(mods, id)) {
            if !files.contains(&m.file) {
                files.push(m.file.clone());
            }
        }
        files
    };
    let find = |rules: &Rules, text: &str| rules.iter().find(|(r, _, _)| r.is_match(text)).map(|(_, c, t)| (*c, *t));
    if rx!(r"(?im)^Error: (?:Could not create the Java Virtual Machine|Could not find or load main class)|^Error occurred during initialization of VM").is_match(&all) {
        let argument = bad_argument(&all);
        if !argument.is_empty() {
            return say("arguments", argument, part);
        }
        if let Some((category, text)) = find(&VM, &all) {
            return say(category, text.into(), part);
        }
    }
    let sure = find(&SURE, &all);
    if let Some((category, text)) = sure.filter(|s| s.0 != "mods") {
        let old: Vec<String> = if category == "java" { rx!(r"Mod '[^'\n]+' \(([\w-]+)\)[^\n]* requires [^\n]*\(java\)").captures_iter(&all).map(|m| m[1].to_string()).collect() } else { Vec::new() };
        return Verdict { blame: blamed(&old), ..say(category, text.into(), part) };
    }
    let place = format!("{}\n{hint}", part.iter().filter(|l| !rx!(r"^\s*at\s").is_match(l)).cloned().collect::<Vec<_>>().join("\n"));
    if let Some((category, text)) = find(&PLAIN, &place) {
        return say(category, text.into(), part);
    }
    if sure.is_some() {
        if let Some(named) = clash(&all, mods) {
            return Verdict { blame: blamed(&named.ids), ..say("mods", named.text, part) };
        }
    }
    if rx!(r"(?i)zip END header not found|error in opening zip file|invalid (?:CEN|LOC) header|zip file is empty|ZipException").is_match(&place) {
        let files: HashSet<String> = rx!(r#"([^\\/\n:*?"<>|]+\.jar)"#).captures_iter(&part.join("\n")).map(|m| m[1].trim().to_lowercase()).collect();
        return match mods.iter().find(|m| files.contains(&m.file.rsplit('/').next().unwrap_or("").to_lowercase())) {
            Some(m) => Verdict { blame: vec![m.file.clone()], ..say("mods", format!("Файл мода {} повреждён. Удалите его и установите заново.", if m.name.is_empty() { &m.file } else { &m.name }), part) },
            None => say("files", FILES.into(), part),
        };
    }
    if let Some(m) = suspect(&part, mods) {
        let text = format!("Похоже, сбой связан с модом {}. Обновите его, верните прежнюю версию через историю или выключите на время.", if m.name.is_empty() { &m.file } else { &m.name });
        return Verdict { blame: vec![m.file.clone()], ..say("mods", text, part) };
    }
    if let Some((category, text)) = sure.or_else(|| find(&MAYBE, &place)) {
        return say(category, text.into(), part);
    }
    say("unknown", String::new(), part)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mods() -> Vec<Mod> {
        let one = |file: &str, id: &str, name: &str, needs: &[&str], at: i64| Mod { file: file.into(), id: id.into(), name: name.into(), gives: vec![], needs: needs.iter().map(|x| x.to_string()).collect(), at };
        vec![one("sodium-0.6.jar", "sodium", "Sodium", &["fabric-api"], 5), one("fabric-api.jar", "fabric-api", "Fabric API", &[], 1), one("iris.jar", "iris", "Iris", &["sodium"], 9)]
    }

    #[test]
    fn names_the_missing_mod() {
        let log = "[main/ERROR]: Incompatible mods found!\n - Mod 'Create' (create) 0.5 requires version 0.90 or later of fabric-api, which is missing!";
        assert_eq!(explain(log, "", "", &[]).diagnosis, "Моду Create нужен мод Fabric API, а его в сборке нет. Установите его на вкладке «Моды».");
    }

    #[test]
    fn blames_the_right_mod() {
        let report = "---- Minecraft Crash Report ----\njava.lang.NullPointerException: x\n\tat a.b.handler$zzz000$sodium$draw(A.java:1)\n-- System Details --\nOpenGL";
        let v = explain("", report, "", &mods());
        assert_eq!(v.category, "mods");
        assert!(v.diagnosis.contains("Sodium"));
        assert_eq!(v.blame, vec!["sodium-0.6.jar"]);
    }

    #[test]
    fn turns_off_with_followers() {
        let files = |blame: &str| turn_off(&[blame.to_string()], &mods()).into_iter().map(|m| m.file).collect::<Vec<_>>();
        assert_eq!(files("sodium-0.6.jar"), vec!["sodium-0.6.jar", "iris.jar"]);
        assert_eq!(files("iris.jar"), vec!["iris.jar"]);
        assert!(files("fabric-api.jar").is_empty());
        assert!(files("чужой.jar").is_empty());
    }

    #[test]
    fn finds_the_guilty_in_a_clash() {
        let head = "Some of your mods are incompatible with the game or each other!\n";
        let blame = |text: &str| explain(&format!("{head}{text}"), "", "", &mods()).blame;
        assert_eq!(blame(" - Mod 'Iris' (iris) 1.8 requires any version of indium, which is missing!"), vec!["iris.jar"]);
        assert_eq!(blame(" - Mod 'Sodium' (sodium) 0.6 is incompatible with any version of mod 'Iris' (iris) 1.8, but it is present!"), vec!["iris.jar"]);
        assert_eq!(blame(" - Mod 'Sodium' (sodium) 0.6 requires version 1.21.4 of 'Minecraft' (minecraft), but only the wrong version is present: 1.21.1!"), vec!["sodium-0.6.jar"]);
        assert_eq!(blame(" - Mod 'Iris' (iris) 1.8 requires version 25 or later of 'Java' (java), but only the wrong version is present: 21!"), vec!["iris.jar"]);
    }

    #[test]
    fn healthy_words_mean_nothing() {
        let log = "[Render thread/INFO]: OpenGL debug\n[Render thread/INFO]: Connection refused\n[Render thread/INFO]: Stopping!";
        assert_eq!(explain(log, "", "", &mods()).category, "unknown");
    }

    #[test]
    fn java_said_no() {
        let v = explain("Unrecognized VM option 'UseFoo'\nError: Could not create the Java Virtual Machine.", "", "", &[]);
        assert_eq!(v.category, "arguments");
        assert!(v.diagnosis.contains("«UseFoo»"));
        assert_eq!(explain("Error occurred during initialization of VM\nToo small maximum heap", "", "", &[]).diagnosis, HEAP);
        assert_eq!(explain("java.lang.OutOfMemoryError: Java heap space", "", "", &[]).category, "memory");
    }

    #[test]
    fn broken_jar() {
        let v = explain("Exception in thread \"main\" java.util.zip.ZipException: zip END header not found\nC:\\mods\\sodium-0.6.jar", "", "", &mods());
        assert_eq!(v.diagnosis, "Файл мода Sodium повреждён. Удалите его и установите заново.");
    }
}
