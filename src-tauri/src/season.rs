use crate::base::*;
use crate::profiles::is_winter;
use crate::update::installed;
use serde_json::json;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::image::Image;
use windows::core::{Interface, HSTRING};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, STGM_READWRITE};
use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};

static WINTER: AtomicBool = AtomicBool::new(false);

pub fn worn() -> bool {
    WINTER.load(Ordering::SeqCst)
}

macro_rules! tray {
    ($name:literal) => {
        [
            include_bytes!(concat!("../../build/", $name, ".png")).as_slice(),
            include_bytes!(concat!("../../build/", $name, "@1.25x.png")).as_slice(),
            include_bytes!(concat!("../../build/", $name, "@1.5x.png")).as_slice(),
            include_bytes!(concat!("../../build/", $name, "@2x.png")).as_slice(),
            include_bytes!(concat!("../../build/", $name, "@2.5x.png")).as_slice(),
            include_bytes!(concat!("../../build/", $name, "@3x.png")).as_slice(),
        ]
    };
}

static GREEN: [&[u8]; 6] = tray!("tray");
static WHITE: [&[u8]; 6] = tray!("tray-winter");

fn picture(scale: f64) -> Image<'static> {
    let at = [1.0, 1.25, 1.5, 2.0, 2.5, 3.0].iter().position(|s| *s >= scale - 0.01).unwrap_or(5);
    Image::from_bytes(if worn() { WHITE[at] } else { GREEN[at] }).expect("tray")
}

pub fn tray_icon() -> Image<'static> {
    let scale = app().primary_monitor().ok().flatten().map(|m| m.scale_factor()).unwrap_or(1.0);
    picture(scale)
}

pub fn window_icon() -> Image<'static> {
    picture(3.0)
}

pub fn icon_file(winter: bool) -> PathBuf {
    let name = if winter { "icon-winter.ico" } else { "icon.ico" };
    std::env::current_exe().ok().and_then(|f| f.parent().map(|p| p.join(name))).unwrap_or_default()
}

fn shortcuts() -> Vec<PathBuf> {
    let name = "OsyLauncher.lnk";
    let mut out = Vec::new();
    if let Some(desk) = trial("OSY_DESKTOP").map(PathBuf::from).or_else(|| desktop().ok()) {
        out.push(desk.join(name));
    }
    out.push(APPDATA.join("Microsoft\\Windows\\Start Menu\\Programs").join(name));
    let bar = APPDATA.join("Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar");
    out.extend(names(&bar).into_iter().filter(|f| f.to_lowercase().ends_with(".lnk")).map(|f| bar.join(f)));
    out
}

pub fn desktop() -> windows::core::Result<PathBuf> {
    use windows::Win32::UI::Shell::{FOLDERID_Desktop, SHGetKnownFolderPath, KF_FLAG_DEFAULT};
    unsafe {
        let text = SHGetKnownFolderPath(&FOLDERID_Desktop, KF_FLAG_DEFAULT, None)?;
        let out = PathBuf::from(text.to_string().unwrap_or_default());
        windows::Win32::System::Com::CoTaskMemFree(Some(text.0 as *const _));
        Ok(out)
    }
}

fn wide(buffer: &[u16]) -> String {
    String::from_utf16_lossy(&buffer[..buffer.iter().position(|c| *c == 0).unwrap_or(buffer.len())])
}

pub fn dress(link: &Path, winter: bool, exe: &Path) -> windows::core::Result<bool> {
    if !link.exists() {
        return Ok(false);
    }
    let same = |a: &str, b: &Path| Path::new(a).to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase();
    unsafe {
        let shell: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        let file: IPersistFile = shell.cast()?;
        file.Load(&HSTRING::from(link.as_os_str()), STGM_READWRITE)?;
        let (mut target, mut icon, mut index) = ([0u16; 1024], [0u16; 1024], 0);
        shell.GetPath(&mut target, std::ptr::null_mut(), 0)?;
        shell.GetIconLocation(&mut icon, &mut index)?;
        let icon = wide(&icon);
        let own = [exe.to_path_buf(), icon_file(true), icon_file(false)];
        if !same(&wide(&target), exe) || (!icon.is_empty() && !own.iter().any(|f| same(&icon, f))) {
            return Ok(false);
        }
        let want = if winter { icon_file(true) } else { exe.to_path_buf() };
        if same(if icon.is_empty() { exe.to_str().unwrap_or("") } else { &icon }, &want) {
            return Ok(false);
        }
        shell.SetIconLocation(&HSTRING::from(want.as_os_str()), 0)?;
        file.Save(&HSTRING::from(link.as_os_str()), true)?;
        Ok(true)
    }
}

fn dress_all() {
    let Ok(exe) = std::env::current_exe() else { return };
    if !installed() {
        return;
    }
    let winter = worn();
    std::thread::spawn(move || unsafe {
        let ready = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
        for link in shortcuts() {
            let _ = dress(&link, winter, &exe);
        }
        if ready {
            CoUninitialize();
        }
    });
}

pub fn wear(next: bool) -> bool {
    if WINTER.swap(next, Ordering::SeqCst) == next {
        return false;
    }
    crate::window::dress();
    send("season", json!(next));
    dress_all();
    true
}

pub fn start() {
    WINTER.store(is_winter(), Ordering::SeqCst);
    tauri::async_runtime::spawn(async {
        sleep(6000).await;
        dress_all();
        loop {
            sleep(3_600_000).await;
            wear(is_winter());
        }
    });
}
