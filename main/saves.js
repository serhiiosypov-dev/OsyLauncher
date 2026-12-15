// Скриншоты, миры, резервные копии, экспорт и импорт сборок.
const { ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { live, ROOT, save, gameProcesses, cfg, send } = require('./core');
const { dir, prof, profileCoverPath, pub } = require('./profiles');

// ---------- скриншоты ----------
const shotsDir = p => path.join(dir(p), 'screenshots');
function shotPath(id, file) {
  const p = prof(id), name = path.basename(String(file || ''));
  if (!p) throw new Error('Сборка не найдена');
  const target = path.join(shotsDir(p), name);
  if (!/\.(png|jpe?g)$/i.test(name) || !fs.existsSync(target)) throw new Error('Скриншот не найден');
  return { p, target };
}
ipcMain.handle('shots:list', (_, id) => {
  const p = prof(id); if (!p) throw new Error('Сборка не найдена');
  let files = []; try { files = fs.readdirSync(shotsDir(p)); } catch {}
  return files.filter(file => /\.(png|jpe?g)$/i.test(file)).map(file => {
    const target = path.join(shotsDir(p), file);
    let at = 0; try { at = fs.statSync(target).mtimeMs; } catch {}
    return { file, at, url: pathToFileURL(target).href };
  }).sort((a, b) => b.at - a.at).slice(0, 120);
});
ipcMain.handle('shots:open', async (_, { id, file } = {}) => { const error = await shell.openPath(shotPath(id, file).target); if (error) throw new Error(error); return true; });
ipcMain.handle('shots:delete', async (_, { id, file } = {}) => { await shell.trashItem(shotPath(id, file).target); return true; });
ipcMain.handle('shots:folder', async (_, id) => { const p = prof(id); if (!p) throw new Error('Сборка не найдена'); fs.mkdirSync(shotsDir(p), { recursive: true }); const error = await shell.openPath(shotsDir(p)); if (error) throw new Error(error); return true; });
ipcMain.handle('shots:cover', async (_, { id, file } = {}) => {
  const { p, target } = shotPath(id, file), covers = path.join(ROOT, 'profile-covers');
  fs.mkdirSync(covers, { recursive: true });
  // Новое имя файла, чтобы интерфейс не показал прежнюю обложку из кэша.
  const destination = path.join(covers, `${p.id}-${Date.now().toString(36)}${path.extname(target).toLowerCase()}`);
  await fs.promises.copyFile(target, destination);
  const old = profileCoverPath(p); if (old) fs.rmSync(old, { force: true });
  p.cover = path.relative(ROOT, destination);
  save();
  return pub();
});

// ---------- миры и копии ----------
const worldBackupRoot = (p, world) => path.join(ROOT, 'world-backups', p.id, encodeURIComponent(world));
ipcMain.handle('worlds:list', (_, id) => {
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  const saves = path.join(dir(p), 'saves');
  if (!fs.existsSync(saves)) return [];
  return fs.readdirSync(saves, { withFileTypes: true }).filter(x => x.isDirectory() && !x.name.startsWith('.osy-')).map(entry => {
    const name = entry.name;
    const level = path.join(saves, name, 'level.dat');
    const backupsPath = worldBackupRoot(p, name);
    let backups = [];
    if (fs.existsSync(backupsPath)) backups = fs.readdirSync(backupsPath, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => {
      try { const info = JSON.parse(fs.readFileSync(path.join(backupsPath, x.name, 'info.json'), 'utf8')); return { id: x.name, createdAt: info.createdAt }; } catch { return null; }
    }).filter(Boolean).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    return { name, modifiedAt: fs.existsSync(level) ? fs.statSync(level).mtime.toISOString() : fs.statSync(path.join(saves, name)).mtime.toISOString(), backups };
  });
});
ipcMain.handle('worlds:backup', async (_, { id, world }) => {
  const p = prof(id), name = String(world || '');
  if (!p || !name || name === '.' || name === '..' || path.basename(name) !== name || !fs.existsSync(path.join(dir(p), 'saves', name))) throw new Error('Мир не найден');
  if (gameProcesses.size) throw new Error('Закройте Minecraft перед копированием мира');
  const root = worldBackupRoot(p, name), backupId = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const target = path.join(root, backupId), data = path.join(target, 'data');
  await fs.promises.mkdir(target, { recursive: true });
  try {
    await fs.promises.cp(path.join(dir(p), 'saves', name), data, { recursive: true, errorOnExist: true });
    fs.writeFileSync(path.join(target, 'info.json'), JSON.stringify({ name, createdAt: new Date().toISOString() }));
  } catch (error) { await fs.promises.rm(target, { recursive: true, force: true }); throw error; }
  return { id: backupId };
});
ipcMain.handle('worlds:restore', async (_, { id, world, backupId }) => {
  const p = prof(id), name = String(world || '');
  if (!p || !name || name === '.' || name === '..' || path.basename(name) !== name || !/^[\w-]{1,100}$/.test(String(backupId || ''))) throw new Error('Некорректный мир или копия');
  if (gameProcesses.size) throw new Error('Закройте Minecraft перед восстановлением мира');
  const source = path.join(worldBackupRoot(p, name), backupId, 'data');
  if (!fs.existsSync(source)) throw new Error('Копия мира не найдена');
  const saves = path.join(dir(p), 'saves'), dest = path.join(saves, name);
  const staged = path.join(saves, `.osy-restore-${crypto.randomBytes(5).toString('hex')}`);
  const previous = path.join(saves, `.osy-previous-${crypto.randomBytes(5).toString('hex')}`);
  await fs.promises.cp(source, staged, { recursive: true });
  try {
    if (fs.existsSync(dest)) {
      const rollbackId = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, rollback = path.join(worldBackupRoot(p, name), rollbackId);
      await fs.promises.mkdir(rollback, { recursive: true });
      await fs.promises.cp(dest, path.join(rollback, 'data'), { recursive: true });
      fs.writeFileSync(path.join(rollback, 'info.json'), JSON.stringify({ name, createdAt: new Date().toISOString(), automatic: true }));
      await fs.promises.rename(dest, previous);
    }
    await fs.promises.rename(staged, dest);
    await fs.promises.rm(previous, { recursive: true, force: true });
  } catch (error) {
    if (!fs.existsSync(dest) && fs.existsSync(previous)) await fs.promises.rename(previous, dest);
    await fs.promises.rm(staged, { recursive: true, force: true });
    throw error;
  }
  return { restored: backupId };
});
ipcMain.handle('worlds:open', (_, id) => {
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  const saves = path.join(dir(p), 'saves'); fs.mkdirSync(saves, { recursive: true }); return shell.openPath(saves);
});
function profileBackupRoot(p) { return path.join(ROOT, 'backups', p.id); }
function createProfileBackup(p) {
  const source = dir(p);
  if (!fs.existsSync(source)) throw new Error('Папка сборки не найдена');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupId = `${stamp}-${crypto.randomBytes(3).toString('hex')}`;
  const backupRoot = profileBackupRoot(p);
  const backupPath = path.join(backupRoot, backupId);
  const dataPath = path.join(backupPath, 'data');
  fs.mkdirSync(backupPath, { recursive: true });
  try {
    fs.cpSync(source, dataPath, { recursive: true, errorOnExist: true, force: false });
    fs.writeFileSync(path.join(backupPath, 'info.json'), JSON.stringify({ name: p.name, mc: p.mc, loader: p.loader, createdAt: new Date().toISOString() }, null, 2));
  } catch (e) {
    fs.rmSync(backupPath, { recursive: true, force: true });
    throw e;
  }
  return backupId;
}
ipcMain.handle('backup:create', (_, id) => {
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft, чтобы копия мира была целой');
  const idCreated = createProfileBackup(p);
  return { id: idCreated, name: p.name };
});
const archiveLabel = locale => ({ ru: 'Профиль OsyLauncher', uk: 'Профіль OsyLauncher', en: 'OsyLauncher profile' }[locale] || 'OsyLauncher profile');
function safeProfileMeta(value) {
  const profile = value && value.profile;
  if (!value || value.format !== 'osy-profile' || value.schema !== 1 || !profile) throw new Error('Архив не является профилем OsyLauncher');
  const name = String(profile.name || '').trim().slice(0, 80);
  const mc = String(profile.mc || '');
  const loader = String(profile.loader || 'vanilla');
  if (!name || !/^[A-Za-z0-9._-]{1,30}$/.test(mc) || !/\d/.test(mc) || !['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'].includes(loader)) throw new Error('В архиве некорректные сведения о сборке');
  return { name, mc, type: ['release', 'snapshot', 'old_beta', 'old_alpha'].includes(profile.type) ? profile.type : 'release', loader };
}
// Проверяет архив до распаковки: безопасные пути, разумный размер, нужный файл внутри.
function inspectZip(file, needed = 'osy-profile.json') {
  const yauzl = require('yauzl');
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, autoClose: true, decodeStrings: true, strictFileNames: true }, (openError, zip) => {
      if (openError) return reject(openError);
      let entries = 0, size = 0, hasMeta = false;
      const fail = error => { try { zip.close(); } catch {} reject(error); };
      zip.on('error', fail);
      zip.on('entry', entry => {
        const name = String(entry.fileName || '').replace(/\\/g, '/');
        const unixMode = (entry.externalFileAttributes >>> 16) & 0xf000;
        if (!name || name.startsWith('/') || /^[A-Za-z]:/.test(name) || name.split('/').some(part => part === '..' || /[:<>|"?*\x00]/.test(part) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)) || unixMode === 0xa000) return fail(new Error('Архив содержит небезопасный путь'));
        entries++;
        size += Number(entry.uncompressedSize) || 0;
        if (entries > 100000 || size > 20 * 1024 * 1024 * 1024) return fail(new Error('Архив слишком большой или содержит слишком много файлов'));
        if (name === needed) hasMeta = true;
        zip.readEntry();
      });
      zip.on('end', () => hasMeta ? resolve({ entries, size }) : reject(new Error('В архиве нет описания профиля')));
      zip.readEntry();
    });
  });
}
ipcMain.handle('profile:export', async (_, id) => {
  const archiver = require('archiver');
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft, чтобы архив был целым');
  const source = dir(p);
  if (!fs.existsSync(source)) throw new Error('Папка сборки не найдена');
  const result = await dialog.showSaveDialog(live.win, {
    title: archiveLabel(cfg.locale),
    defaultPath: `${p.name.replace(/[\\/:*?"<>|]/g, '_')}.osyprofile.zip`,
    filters: [{ name: 'OsyLauncher profile', extensions: ['zip'] }],
  });
  if (result.canceled || !result.filePath) return null;
  const temp = `${result.filePath}.tmp`;
  const output = fs.createWriteStream(temp);
  const archive = archiver('zip', { zlib: { level: 6 } });
  send('progress', { pct: -1, text: 'Создаю архив сборки…' });
  archive.on('progress', data => send('progress', { pct: -1, text: `Добавляю файлы в архив: ${data.entries.processed}` }));
  try {
    await new Promise((resolve, reject) => {
      output.once('close', resolve);
      output.once('error', reject);
      archive.once('error', reject);
      archive.pipe(output);
      archive.append(JSON.stringify({ format: 'osy-profile', schema: 1, profile: { name: p.name, mc: p.mc, type: p.type || 'release', loader: p.loader }, exportedAt: new Date().toISOString() }, null, 2), { name: 'osy-profile.json' });
      archive.glob('**/*', { cwd: source, dot: true, ignore: ['**/*.osy-part', '**/*.tmp', '**/*.osy-old'] }, { prefix: 'instance' });
      archive.finalize().catch(reject);
    });
    fs.rmSync(result.filePath, { force: true });
    fs.renameSync(temp, result.filePath);
    send('progress', null);
    return { file: path.basename(result.filePath) };
  } catch (error) {
    fs.rmSync(temp, { force: true });
    send('progress', null);
    throw error;
  }
});
ipcMain.handle('profile:import', async () => {
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft');
  const labels = { ru: 'Профиль OsyLauncher', uk: 'Профіль OsyLauncher', en: 'OsyLauncher profile' };
  const selected = await dialog.showOpenDialog(live.win, { title: labels[cfg.locale] || labels.en, filters: [{ name: 'OsyLauncher profile', extensions: ['zip', 'mrpack'] }], properties: ['openFile'] });
  if (selected.canceled || !selected.filePaths[0]) return null;
  const zipPath = selected.filePaths[0];
  if (fs.statSync(zipPath).size > 8 * 1024 * 1024 * 1024) throw new Error('Архив больше 8 ГБ');
  // Сборка Modrinth.
  if (/\.mrpack$/i.test(zipPath)) return require('./modpacks').installPackFile(zipPath);
  await inspectZip(zipPath);
  const importRoot = path.join(ROOT, 'imports', crypto.randomBytes(8).toString('hex'));
  fs.mkdirSync(importRoot, { recursive: true });
  send('progress', { pct: -1, text: 'Импортирую сборку…' });
  try {
    await require('extract-zip')(zipPath, { dir: importRoot });
    const metadataPath = path.join(importRoot, 'osy-profile.json');
    const metadata = safeProfileMeta(JSON.parse(fs.readFileSync(metadataPath, 'utf8')));
    const importedInstance = path.join(importRoot, 'instance');
    if (!fs.existsSync(importedInstance) || !fs.statSync(importedInstance).isDirectory()) throw new Error('В архиве нет файлов сборки');
    const id = `i${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
    const profile = { id, ...metadata };
    const destination = dir(profile);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.renameSync(importedInstance, destination);
    cfg.profiles.push(profile);
    save();
    return { profile, folder: path.basename(zipPath) };
  } finally {
    send('progress', null);
    fs.rmSync(importRoot, { recursive: true, force: true });
  }
});
ipcMain.handle('backup:list', (_, id) => {
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  const root = profileBackupRoot(p);
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => {
    try {
      const info = JSON.parse(fs.readFileSync(path.join(root, x.name, 'info.json'), 'utf8'));
      return { id: x.name, createdAt: info.createdAt, name: info.name || p.name, mc: info.mc || p.mc, loader: info.loader || p.loader };
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});
ipcMain.handle('backup:restore', (_, { id, backupId }) => {
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft');
  if (!/^[\w-]{1,80}$/.test(String(backupId || ''))) throw new Error('Некорректная резервная копия');
  const source = path.join(profileBackupRoot(p), backupId, 'data');
  if (!fs.existsSync(source)) throw new Error('Резервная копия не найдена');
  if (fs.existsSync(dir(p))) createProfileBackup(p); // keep the current files as a rollback point before replacing anything
  const instanceRoot = path.dirname(dir(p));
  fs.mkdirSync(instanceRoot, { recursive: true });
  const restored = path.join(instanceRoot, `.restore-${p.id}-${Date.now()}`);
  const previous = path.join(instanceRoot, `.previous-${p.id}-${Date.now()}`);
  fs.cpSync(source, restored, { recursive: true, errorOnExist: true, force: false });
  try {
    if (fs.existsSync(dir(p))) fs.renameSync(dir(p), previous);
    fs.renameSync(restored, dir(p));
    fs.rmSync(previous, { recursive: true, force: true });
  } catch (e) {
    if (!fs.existsSync(dir(p)) && fs.existsSync(previous)) fs.renameSync(previous, dir(p));
    fs.rmSync(restored, { recursive: true, force: true });
    throw e;
  }
  return { restored: backupId };
});
ipcMain.handle('backup:delete', (_, { id, backupId }) => {
  const p = prof(id);
  if (!p || !/^[\w-]{1,80}$/.test(String(backupId || ''))) throw new Error('Некорректная резервная копия');
  const target = path.join(profileBackupRoot(p), backupId);
  if (!fs.existsSync(path.join(target, 'info.json'))) throw new Error('Резервная копия не найдена');
  fs.rmSync(target, { recursive: true, force: true });
});

module.exports = { inspectZip };
