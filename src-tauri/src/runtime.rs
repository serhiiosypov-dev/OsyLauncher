use crate::base::*;
use crate::net::{body_of, web};
use reqwest::Method;
use std::process::Command;
use windows::core::PWSTR;
use windows::Win32::System::Com::CoTaskMemFree;

const PLACE: &str = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";
const PAGE: &str = "https://developer.microsoft.com/microsoft-edge/webview2/";

fn found() -> bool {
    if trial("OSY_NO_VIEW").is_some() {
        return false;
    }
    let mut text = PWSTR::null();
    unsafe {
        let done = webview2_com::Microsoft::Web::WebView2::Win32::GetAvailableCoreWebView2BrowserVersionString(windows::core::PCWSTR::null(), &mut text);
        let good = done.is_ok() && !text.is_null() && !text.to_string().unwrap_or_default().is_empty();
        if !text.is_null() {
            CoTaskMemFree(Some(text.0 as *const _));
        }
        good
    }
}

fn ask(text: &str, yes: &str, no: &str) -> bool {
    let answer = rfd::MessageDialog::new().set_level(rfd::MessageLevel::Info).set_title("OsyLauncher").set_description(text).set_buttons(rfd::MessageButtons::OkCancelCustom(yes.into(), no.into())).show();
    matches!(answer, rfd::MessageDialogResult::Ok | rfd::MessageDialogResult::Yes) || answer == rfd::MessageDialogResult::Custom(yes.into())
}

async fn fetch() -> Res<std::path::PathBuf> {
    let response = web(Method::GET, PLACE, |r| r).await?;
    if !response.status().is_success() {
        return fail(response.status().as_u16().to_string());
    }
    let file = std::env::temp_dir().join("OsyLauncher-WebView2.exe");
    std::fs::write(&file, body_of(response).await?)?;
    Ok(file)
}

pub fn ready() -> bool {
    if found() {
        return true;
    }
    let text = say(
        "Лаунчеру нужен компонент Windows «WebView2» от Microsoft, а на этом компьютере его нет. Скачать и поставить? Это займёт около минуты.",
        "Лаунчеру потрібен компонент Windows «WebView2» від Microsoft, а на цьому комп’ютері його немає. Завантажити й встановити? Це займе близько хвилини.",
        "The launcher needs the Windows component “WebView2” by Microsoft, and this computer does not have it. Download and install it? It takes about a minute.",
    );
    if !ask(text, say("Поставить", "Встановити", "Install"), say("Отмена", "Скасувати", "Cancel")) {
        return false;
    }
    if let Ok(file) = tauri::async_runtime::block_on(fetch()) {
        let _ = Command::new(&file).arg("/install").status();
        remove(&file);
    }
    if found() {
        return true;
    }
    let text = say(
        "WebView2 не поставился. Проверьте интернет или скачайте его с сайта Microsoft и запустите лаунчер снова.",
        "WebView2 не встановився. Перевірте інтернет або завантажте його із сайту Microsoft і запустіть лаунчер знову.",
        "WebView2 was not installed. Check your internet connection, or get it from the Microsoft site and start the launcher again.",
    );
    if ask(text, say("Открыть сайт", "Відкрити сайт", "Open the site"), say("Закрыть", "Закрити", "Close")) {
        let _ = crate::system::open_url(PAGE);
    }
    false
}
