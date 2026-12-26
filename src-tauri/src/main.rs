#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod account;
mod achievements;
mod archive;
mod autocopy;
mod base;
mod bin;
mod blocks;
mod calls;
mod checks;
mod content;
mod controls;
mod crash;
mod discord;
mod files;
mod firstrun;
mod gpu;
mod instance;
mod java;
mod land;
mod landscape;
mod launch;
mod leave;
mod loaders;
mod memory;
mod mend;
mod minecraft;
mod modinfo;
mod modpacks;
mod mods;
mod moved;
mod nbt;
mod net;
mod news;
mod options;
mod pack;
mod profiles;
mod proxy;
mod runtime;
mod saves;
mod season;
mod servers;
mod setup;
mod skins;
#[cfg(debug_assertions)]
mod stand;
mod storage;
mod system;
mod toast;
mod update;
mod vault;
mod version;
mod view;
mod window;
mod words;
mod world;
mod worldedit;
mod worlds;
mod yard;

use tauri::RunEvent;

pub fn context() -> tauri::Context<tauri::Wry> {
    tauri::generate_context!()
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    std::panic::set_hook(Box::new(|info| base::crash_note(&info.to_string())));
    if setup::run(&args) || !instance::first(&args) || !runtime::ready() {
        return;
    }
    java::start();
    base::begin();
    mend::start();
    bin::start();
    profiles::start();
    loaders::start();
    net::begin();
    season::start();
    toast::start();
    let done = tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("osyfile", |_, request, responder| {
            std::thread::spawn(move || responder.respond(calls::picture(request)));
        })
        .invoke_handler(tauri::generate_handler![calls::call, calls::hear, calls::bytes, calls::reply])
        .setup(move |app| {
            let _ = base::APP.set(app.handle().clone());
            window::open(&args)?;
            instance::listen();
            launch::start();
            gpu::start();
            Ok(())
        })
        .build(context());
    match done {
        Ok(app) => app.run(|_, event| match event {
            RunEvent::ExitRequested { api, code: None, .. } => api.prevent_exit(),
            RunEvent::Exit => {
                launch::keep_time();
                base::save_last();
            }
            _ => {}
        }),
        Err(error) => base::crash_note(&error.to_string()),
    }
}
