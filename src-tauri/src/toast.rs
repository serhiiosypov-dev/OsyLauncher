use crate::base::*;
use serde_json::{json, Value};
use windows::core::{Interface, HSTRING};
use windows::Data::Xml::Dom::{XmlDocument, XmlElement};
use windows::Foundation::TypedEventHandler;
use windows::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID;
use windows::UI::Notifications::{ToastNotification, ToastNotificationManager};

pub const ID: &str = "com.osy.launcher";

pub fn start() {
    unsafe {
        let _ = SetCurrentProcessExplicitAppUserModelID(&HSTRING::from(ID));
    }
    if let Ok(key) = crate::system::registry(&format!("Software\\Classes\\AppUserModelId\\{ID}")) {
        let _ = key.set_value("DisplayName", &"OsyLauncher");
        if let Some(icon) = std::env::current_exe().ok().and_then(|f| f.parent().map(|p| p.join("icon.ico"))).filter(|f| f.exists()) {
            let _ = key.set_value("IconUri", &show_path(&icon));
        }
    }
}

fn show_toast(id: i64, title: &str, body: &str) -> windows::core::Result<()> {
    let page = XmlDocument::new()?;
    page.LoadXml(&HSTRING::from("<toast><visual><binding template=\"ToastGeneric\"><text></text><text></text></binding></visual><audio silent=\"true\"/></toast>"))?;
    let lines = page.GetElementsByTagName(&HSTRING::from("text"))?;
    for (i, line) in [title, body].into_iter().enumerate() {
        let node: XmlElement = lines.Item(i as u32)?.cast()?;
        node.SetInnerText(&HSTRING::from(line))?;
    }
    let toast = ToastNotification::CreateToastNotification(&page)?;
    toast.Activated(&TypedEventHandler::new(move |_, _| {
        send("notify:click", json!(id));
        Ok(())
    }))?;
    ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(ID))?.Show(&toast)?;
    KEPT.lock().push(toast);
    let mut kept = KEPT.lock();
    if kept.len() > 12 {
        kept.remove(0);
    }
    Ok(())
}

static KEPT: parking_lot::Mutex<Vec<ToastNotification>> = parking_lot::Mutex::new(Vec::new());

pub fn show(arg: &Value) -> Value {
    if trial("OSY_NO_TOAST").is_none() {
        let _ = show_toast(arg.i("id"), &arg.s("title"), &arg.s("body"));
    }
    json!(true)
}
