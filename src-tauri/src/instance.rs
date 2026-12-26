use crate::base::*;
use crate::leave::quit;
use crate::window;
use std::io::Write;
use std::time::Duration;
use tokio::io::AsyncReadExt;
use tokio::net::windows::named_pipe::ServerOptions;
use windows::core::HSTRING;
use windows::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS};
use windows::Win32::System::Threading::CreateMutexW;
use windows::Win32::UI::WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY};

pub const WAIT: &str = "--osy-wait";

fn name() -> String {
    format!("osylauncher-{}", &sha1_hex(show_path(&USER).to_lowercase().as_bytes())[..16])
}

fn own() -> bool {
    unsafe {
        match CreateMutexW(None, false, &HSTRING::from(format!("Local\\{}", name()))) {
            Ok(handle) if GetLastError() == ERROR_ALREADY_EXISTS => {
                let _ = CloseHandle(handle);
                false
            }
            Ok(_) => true,
            Err(_) => false,
        }
    }
}

pub fn first(args: &[String]) -> bool {
    let leaving = args.iter().any(|a| a == QUIT);
    let mut tries = if args.iter().any(|a| a == WAIT) { 60 } else { 1 };
    loop {
        if own() {
            return !leaving;
        }
        tries -= 1;
        if tries <= 0 {
            break;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    unsafe {
        let _ = AllowSetForegroundWindow(ASFW_ANY);
    }
    for _ in 0..20 {
        if let Ok(mut pipe) = std::fs::OpenOptions::new().write(true).open(format!("\\\\.\\pipe\\{}", name())) {
            let _ = pipe.write_all(if leaving { b"quit" } else { b"show" });
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    false
}

pub fn listen() {
    tauri::async_runtime::spawn(async {
        let place = format!("\\\\.\\pipe\\{}", name());
        loop {
            let Ok(mut pipe) = ServerOptions::new().access_outbound(false).create(&place) else {
                sleep(1000).await;
                continue;
            };
            if pipe.connect().await.is_err() {
                continue;
            }
            let mut word = [0u8; 4];
            if tokio::time::timeout(Duration::from_secs(2), pipe.read_exact(&mut word)).await.map(|r| r.is_ok()).unwrap_or(false) {
                match &word {
                    b"quit" => quit(),
                    b"show" => window::show(),
                    _ => {}
                }
            }
        }
    });
}
