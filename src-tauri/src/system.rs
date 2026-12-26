use crate::base::*;
use std::path::Path;
use windows::core::{Interface, BOOL, HSTRING, PCWSTR, PWSTR};
use windows::Win32::Foundation::{CloseHandle, FILETIME, HWND, LPARAM, WPARAM};
use windows::Win32::Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory1};
use windows::Win32::Storage::EnhancedStorage::PKEY_AppUserModel_ID;
use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED};
use windows::Win32::System::ProcessStatus::EnumProcesses;
use windows::Win32::System::Threading::{GetExitCodeProcess, GetProcessTimes, OpenProcess, QueryFullProcessImageNameW, TerminateProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE};
use windows::Win32::UI::Shell::PropertiesSystem::IPropertyStore;
use windows::Win32::UI::Shell::{IShellLinkW, SHChangeNotify, ShellExecuteW, ShellLink, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
use windows::Win32::UI::WindowsAndMessaging::*;

struct Handle(windows::Win32::Foundation::HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

fn process(pid: u32, rights: windows::Win32::System::Threading::PROCESS_ACCESS_RIGHTS) -> Option<Handle> {
    unsafe { OpenProcess(rights, false, pid).ok().map(Handle) }
}

pub fn alive(pid: i64) -> bool {
    let Some(handle) = process(pid as u32, PROCESS_QUERY_LIMITED_INFORMATION) else { return false };
    let mut code = 0u32;
    unsafe { GetExitCodeProcess(handle.0, &mut code).is_ok() && code == 259 }
}

pub fn started_at(pid: i64) -> i64 {
    let Some(handle) = process(pid as u32, PROCESS_QUERY_LIMITED_INFORMATION) else { return 0 };
    let (mut a, mut b, mut c, mut d) = (FILETIME::default(), FILETIME::default(), FILETIME::default(), FILETIME::default());
    unsafe {
        if GetProcessTimes(handle.0, &mut a, &mut b, &mut c, &mut d).is_err() {
            return 0;
        }
    }
    let ticks = ((a.dwHighDateTime as i64) << 32) | a.dwLowDateTime as i64;
    ticks / 10_000 - 11_644_473_600_000
}

pub fn kill(pid: i64) {
    if let Some(handle) = process(pid as u32, PROCESS_TERMINATE) {
        unsafe {
            let _ = TerminateProcess(handle.0, 1);
        }
    }
}

struct Search {
    pid: u32,
    found: Option<HWND>,
}

unsafe extern "system" fn each_window(hwnd: HWND, data: LPARAM) -> BOOL {
    let search = &mut *(data.0 as *mut Search);
    let mut pid = 0u32;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));
    let owned = GetWindow(hwnd, GW_OWNER).map(|h| !h.is_invalid()).unwrap_or(false);
    if pid == search.pid && !owned && IsWindowVisible(hwnd).as_bool() {
        search.found = Some(hwnd);
        return false.into();
    }
    true.into()
}

pub fn has_window(pid: i64) -> bool {
    if let Some(seen) = swapped("window") {
        return seen.as_bool() == Some(true);
    }
    main_window(pid).is_some()
}

fn main_window(pid: i64) -> Option<HWND> {
    let mut search = Search { pid: pid as u32, found: None };
    unsafe {
        let _ = EnumWindows(Some(each_window), LPARAM(&mut search as *mut Search as isize));
    }
    search.found
}

pub fn ask_to_close(pid: i64) -> bool {
    if let Some(heard) = swapped("polite") {
        trial_note("OSY_ASKED", "закройтесь");
        return heard.as_bool() == Some(true);
    }
    main_window(pid).map(|hwnd| unsafe { PostMessageW(Some(hwnd), WM_SYSCOMMAND, WPARAM(SC_CLOSE as usize), LPARAM(0)).is_ok() }).unwrap_or(false)
}

pub fn cards() -> Vec<String> {
    if let Some(list) = swapped("cards") {
        return list.as_array().map(|x| x.iter().map(text_of).collect()).unwrap_or_default();
    }
    let mut out: Vec<(u32, u32, String)> = Vec::new();
    unsafe {
        let Ok(factory) = CreateDXGIFactory1::<IDXGIFactory1>() else { return Vec::new() };
        let mut at = 0;
        while let Ok(card) = factory.EnumAdapters1(at) {
            at += 1;
            let Ok(about) = card.GetDesc1() else { continue };
            let end = about.Description.iter().position(|c| *c == 0).unwrap_or(about.Description.len());
            let name = String::from_utf16_lossy(&about.Description[..end]);
            if about.VendorId != 0x1414 && !out.iter().any(|x| x.0 == about.VendorId && x.1 == about.DeviceId) {
                out.push((about.VendorId, about.DeviceId, cut(name.trim(), 80)));
            }
        }
    }
    out.into_iter().map(|x| x.2).collect()
}

fn shell(verb: PCWSTR, target: &str, args: &str) -> Res<()> {
    if trial_note("OSY_OPENED", &format!("{target} {args}")) {
        return Ok(());
    }
    let (target, args) = (HSTRING::from(target), HSTRING::from(args));
    let done = unsafe { ShellExecuteW(None, verb, &target, &args, PCWSTR::null(), SW_SHOWNORMAL) };
    let code = done.0 as usize;
    if code > 32 {
        Ok(())
    } else {
        fail(format!("Windows не открыла: код {code}"))
    }
}

pub fn open_path(path: &std::path::Path) -> Res<()> {
    shell(windows::core::w!("open"), &show_path(path), "")
}

pub fn open_url(url: &str) -> Res<()> {
    shell(windows::core::w!("open"), url, "")
}

pub fn show_in_folder(path: &std::path::Path) {
    let _ = shell(windows::core::w!("open"), &show_path(&system32("..").join("explorer.exe")), &format!("/select,\"{}\"", path.display()));
}

pub fn safe_url(value: &str) -> bool {
    url::Url::parse(value).map(|u| matches!(u.scheme(), "http" | "https") && u.username().is_empty() && u.password().is_none()).unwrap_or(false)
}

pub async fn trash(path: &std::path::Path) -> Res<()> {
    let path = path.to_path_buf();
    if trial_note("OSY_TRASHED", &show_path(&path)) {
        remove(&path);
        return Ok(());
    }
    let (tell, hear) = tokio::sync::oneshot::channel();
    std::thread::spawn(move || {
        let _ = tell.send(trash::delete(&path).map_err(|e| Fail::new(e.to_string())));
    });
    hear.await.unwrap_or_else(|_| fail("Корзина Windows не ответила"))
}

fn key_path(path: &str) -> String {
    match trial("OSY_REG") {
        Some(name) => format!("Software\\OsyTrial\\{name}\\{path}"),
        None => path.into(),
    }
}

pub fn registry(path: &str) -> std::io::Result<winreg::RegKey> {
    winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).create_subkey(key_path(path)).map(|x| x.0)
}

pub fn forget_key(path: &str) {
    let _ = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).delete_subkey_all(key_path(path));
}

pub fn running_from(dir: &Path) -> Vec<u32> {
    let root = format!("{}\\", show_path(dir).trim_end_matches('\\').to_lowercase());
    let (mut pids, mut used) = (vec![0u32; 8192], 0u32);
    unsafe {
        if EnumProcesses(pids.as_mut_ptr(), (pids.len() * 4) as u32, &mut used).is_err() {
            return Vec::new();
        }
    }
    pids.truncate(used as usize / 4);
    pids.into_iter()
        .filter(|pid| *pid != std::process::id())
        .filter(|pid| {
            let Some(handle) = process(*pid, PROCESS_QUERY_LIMITED_INFORMATION) else { return false };
            let (mut name, mut size) = ([0u16; 1024], 1024u32);
            let done = unsafe { QueryFullProcessImageNameW(handle.0, PROCESS_NAME_WIN32, PWSTR(name.as_mut_ptr()), &mut size) };
            done.is_ok() && String::from_utf16_lossy(&name[..size as usize]).to_lowercase().starts_with(&root)
        })
        .collect()
}

pub fn shortcut(link: &Path, exe: &Path, dir: &Path) -> Res<()> {
    if let Some(folder) = link.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let (link, exe, dir) = (link.to_path_buf(), exe.to_path_buf(), dir.to_path_buf());
    let work = move || -> windows::core::Result<()> {
        unsafe {
            let ready = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let done = (|| {
                let shell: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
                shell.SetPath(&HSTRING::from(exe.as_os_str()))?;
                shell.SetWorkingDirectory(&HSTRING::from(dir.as_os_str()))?;
                let store: IPropertyStore = shell.cast()?;
                store.SetValue(&PKEY_AppUserModel_ID, &PROPVARIANT::from(crate::toast::ID))?;
                store.Commit()?;
                let file: IPersistFile = shell.cast()?;
                file.Save(&HSTRING::from(link.as_os_str()), true)
            })();
            if ready {
                CoUninitialize();
            }
            done
        }
    };
    std::thread::spawn(work).join().map_err(|_| Fail::new("Ярлык не создан"))??;
    Ok(())
}

pub fn refresh_icons() {
    unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None) };
}
