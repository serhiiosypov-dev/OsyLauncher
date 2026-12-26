use crate::base::*;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use windows::core::HSTRING;
use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;

#[derive(Clone, Copy, Default, Debug)]
pub struct Size {
    pub bytes: u64,
    pub files: u64,
}

impl std::ops::AddAssign for Size {
    fn add_assign(&mut self, other: Size) {
        self.bytes += other.bytes;
        self.files += other.files;
    }
}

pub fn measure_now(root: &Path) -> Size {
    let mut out = Size::default();
    match fs::symlink_metadata(root) {
        Ok(meta) if meta.is_file() => return Size { bytes: meta.len(), files: 1 },
        Ok(meta) if meta.is_dir() => {}
        _ => return out,
    }
    let mut pending = vec![root.to_path_buf()];
    while let Some(at) = pending.pop() {
        let Ok(list) = fs::read_dir(&at) else { continue };
        for entry in list.flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            if kind.is_symlink() {
                continue;
            }
            if kind.is_dir() {
                pending.push(entry.path());
            } else if let Ok(meta) = entry.metadata() {
                out.bytes += meta.len();
                out.files += 1;
            }
        }
    }
    out
}

pub async fn measure(root: &Path) -> Size {
    let root = root.to_path_buf();
    blocking(move || Ok(measure_now(&root))).await.unwrap_or_default()
}

pub fn free_bytes(at: &Path) -> Option<u64> {
    if let Some(free) = swapped("free") {
        return free.as_u64();
    }
    let mut at = at.to_path_buf();
    while !at.exists() {
        at = at.parent()?.to_path_buf();
    }
    let mut free = 0u64;
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(at.as_os_str()), Some(&mut free), None, None).ok()? };
    Some(free)
}

const SPARE: f64 = 100.0 * 1024.0 * 1024.0;

pub async fn need_room_in(from: &Path, place: &Path, times: f64) -> Res<()> {
    let need = measure(from).await.bytes as f64 * times + SPARE;
    let free = free_bytes(place).map(|n| n as f64).unwrap_or(f64::INFINITY);
    if need > free {
        let gb = |n: f64| format!("{:.1}", (n / 1_073_741_824.0).max(0.1));
        return fail(format!("Не хватает места на диске: нужно {} ГБ, свободно {} ГБ.", gb(need), gb(free)));
    }
    Ok(())
}

pub async fn need_room(from: &Path) -> Res<()> {
    let place = from.parent().unwrap_or(from).to_path_buf();
    need_room_in(from, &place, 1.0).await
}

pub type Halt = Arc<dyn Fn() -> bool + Send + Sync>;

fn copy_now(from: &Path, to: &Path, halt: Option<&Halt>, above: &mut Vec<PathBuf>) -> Res<()> {
    if halt.map(|h| h()).unwrap_or(false) {
        return Ok(());
    }
    let meta = fs::metadata(from)?;
    if !meta.is_dir() {
        fs::copy(from, to)?;
        return Ok(());
    }
    let real = fs::canonicalize(from).unwrap_or_else(|_| from.to_path_buf());
    if above.contains(&real) {
        return Ok(());
    }
    above.push(real);
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)?.flatten() {
        match copy_now(&entry.path(), &to.join(entry.file_name()), halt, above) {
            Err(error) if error.code == "ENOENT" => {}
            other => other?,
        }
    }
    above.pop();
    Ok(())
}

pub async fn copy_tree(from: &Path, to: &Path) -> Res<()> {
    let (from, to) = (from.to_path_buf(), to.to_path_buf());
    blocking(move || copy_now(&from, &to, None, &mut Vec::new())).await
}

pub async fn copy_tree_until(from: &Path, to: &Path, halt: Halt) -> Res<()> {
    let (from, to) = (from.to_path_buf(), to.to_path_buf());
    blocking(move || copy_now(&from, &to, Some(&halt), &mut Vec::new())).await
}

pub fn link_or_copy(from: &Path, to: &Path) -> Res<()> {
    if fs::hard_link(from, to).is_err() {
        copy_now(from, to, None, &mut Vec::new())?;
    }
    Ok(())
}

pub fn junction(target: &Path, link: &Path) -> Res<()> {
    use std::os::windows::process::CommandExt;
    let done = quiet(&system32("cmd.exe")).raw_arg(format!("/c mklink /J \"{}\" \"{}\"", link.display(), target.display())).output()?;
    if done.status.success() {
        Ok(())
    } else {
        fail(format!("Не удалось создать ссылку: {}", link.display()))
    }
}

pub fn walk(root: &Path) -> Vec<String> {
    fn go(root: &Path, prefix: &str, out: &mut Vec<String>) {
        let Ok(list) = fs::read_dir(root.join(prefix.replace('/', "\\"))) else { return };
        for entry in list.flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            let rel = format!("{prefix}{}", entry.file_name().to_string_lossy());
            if kind.is_symlink() {
                continue;
            }
            if kind.is_dir() {
                go(root, &format!("{rel}/"), out);
            } else {
                out.push(rel);
            }
        }
    }
    let mut out = Vec::new();
    go(root, "", &mut out);
    out
}

pub fn links_in(root: &Path) -> Vec<String> {
    fn go(root: &Path, prefix: &str, out: &mut Vec<String>) {
        let Ok(list) = fs::read_dir(root.join(prefix.replace('/', "\\"))) else { return };
        for entry in list.flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            let rel = format!("{prefix}{}", entry.file_name().to_string_lossy());
            if kind.is_symlink() {
                out.push(rel);
            } else if kind.is_dir() {
                go(root, &format!("{rel}/"), out);
            }
        }
    }
    let mut out = Vec::new();
    go(root, "", &mut out);
    out
}

pub fn local_path(root: &Path, rel: &str) -> PathBuf {
    root.join(rel.replace('/', "\\"))
}

pub async fn carry(from: &Path, to: &Path) -> Res<bool> {
    if !from.exists() {
        return Ok(false);
    }
    if let Some(folder) = to.parent() {
        fs::create_dir_all(folder)?;
    }
    for left in (0..=10).rev() {
        match fs::rename(from, to).map_err(Fail::from) {
            Ok(()) => return Ok(true),
            Err(error) if error.code == "EXDEV" => {
                copy_tree(from, to).await?;
                erase_later(from.to_path_buf()).await?;
                return Ok(true);
            }
            Err(error) if !(error.held() || error.code == "ENOTEMPTY") => return Err(error),
            Err(_) if left == 0 => return fail("Файлы сборки держит другая программа. Закройте её и повторите."),
            Err(_) => sleep(200).await,
        }
    }
    unreachable!()
}
