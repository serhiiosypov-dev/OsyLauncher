use std::{env, fs, path::Path};

fn main() {
    println!("cargo:rerun-if-changed=turn-key.json");
    println!("cargo:rerun-if-changed=../news.json");
    let key = fs::read_to_string("turn-key.json").unwrap_or_default();
    let key = key
        .split('"')
        .skip_while(|part| *part != "key")
        .nth(2)
        .unwrap_or("")
        .to_string();
    let out = env::var("OUT_DIR").unwrap();
    fs::write(Path::new(&out).join("turn.txt"), key).unwrap();
    let windows = tauri_build::WindowsAttributes::new().app_manifest(include_str!("app.manifest"));
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows)).unwrap();
}
