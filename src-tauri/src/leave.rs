use crate::base::*;
use crate::net::mods_busy;
use crate::window::{ask_box, page_number};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

fn work_now() -> &'static str {
    if LIVE.files_busy.load(Ordering::SeqCst) {
        "files"
    } else if LIVE.pack_busy.load(Ordering::SeqCst) {
        "pack"
    } else if mods_busy() {
        "mods"
    } else if LIVE.launching.load(Ordering::SeqCst) {
        "launch"
    } else {
        ""
    }
}

fn why(what: &str) -> &'static str {
    match (what, locale().as_str()) {
        ("files", "uk") => "Лаунчер зараз працює з файлами збірок: копіює, відновлює або оновлює.",
        ("files", "en") => "The launcher is working with build files: copying, restoring or updating them.",
        ("files", _) => "Лаунчер сейчас работает с файлами сборок: копирует, восстанавливает или обновляет.",
        ("pack", "uk") => "Зараз встановлюється готова збірка.",
        ("pack", "en") => "A modpack is being installed.",
        ("pack", _) => "Сейчас устанавливается готовая сборка.",
        ("mods", "uk") => "Зараз встановлюються моди.",
        ("mods", "en") => "Mods are being installed.",
        ("mods", _) => "Сейчас устанавливаются моды.",
        ("launch", "uk") => "Гра ще запускається.",
        ("launch", "en") => "The game is still starting.",
        ("launch", _) => "Игра ещё запускается.",
        (_, "uk") => "У вашому світі зараз друзі. Без лаунчера зв’язок із ними перерветься.",
        (_, "en") => "Friends are in your world right now. Without the launcher they will be disconnected.",
        _ => "В вашем мире сейчас друзья. Без лаунчера связь с ними прервётся.",
    }
}

async fn guests() -> i64 {
    page_number("(window.osyWorld?.guests?.()||0)+(window.osyCoop?.hosting?.()?.count?.()||0)", Duration::from_millis(800)).await
}

static ASKING: AtomicBool = AtomicBool::new(false);

pub async fn may_leave() -> bool {
    let mut what = work_now();
    if what.is_empty() && guests().await > 0 {
        what = "friends";
    }
    if what.is_empty() {
        return true;
    }
    if ASKING.swap(true, Ordering::SeqCst) {
        return false;
    }
    let title = say("Закрыть лаунчер?", "Закрити лаунчер?", "Close the launcher?");
    let (stay, close) = (say("Остаться", "Залишитися", "Stay"), say("Закрыть", "Закрити", "Close"));
    let answer = ask_box(title, why(what), close, stay).await;
    ASKING.store(false, Ordering::SeqCst);
    answer
}

pub fn quit() {
    if trial_note("OSY_LEFT", "выход") {
        return;
    }
    LIVE.quitting.store(true, Ordering::SeqCst);
    std::thread::spawn(|| {
        std::thread::sleep(Duration::from_secs(4));
        std::process::exit(0);
    });
    app().exit(0);
}

pub async fn leave() {
    if may_leave().await {
        quit();
    }
}

pub fn calm() -> Res<()> {
    game_idle("")?;
    match work_now() {
        "" => Ok(()),
        "mods" => fail("Подождите, пока установятся моды"),
        "pack" => fail("Подождите, пока установится готовая сборка"),
        _ => fail(FILES_BUSY),
    }
}
