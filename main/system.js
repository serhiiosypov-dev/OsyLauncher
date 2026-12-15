// Окно, настройки, язык, хранилище, трей.
const { app, ipcMain, shell, dialog, Menu, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { live, ROOT, cfg, save, LOGFILE, gameProcesses, validJavaPath, DEF } = require('./core');
const { getJson } = require('./net');
const { dir, pub } = require('./profiles');

const SOCIAL_SESSION_DIR = path.join(ROOT, 'social-sessions');
function socialSessionFile(key) {
  if (typeof key !== 'string' || !/^osy-social-[a-f0-9]{24}$/.test(key)) throw new Error('Недопустимый ключ сессии');
  return path.join(SOCIAL_SESSION_DIR, `${crypto.createHash('sha256').update(key).digest('hex')}.bin`);
}
ipcMain.handle('social:session:get', (_, key) => {
  const file = socialSessionFile(key);
  if (!fs.existsSync(file)) return null;
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Системное шифрование недоступно');
  return safeStorage.decryptString(fs.readFileSync(file));
});
ipcMain.handle('social:session:set', (_, { key, value } = {}) => {
  if (typeof value !== 'string' || value.length > 100000) throw new Error('Недопустимый размер сессии');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Системное шифрование недоступно');
  const file = socialSessionFile(key);
  fs.mkdirSync(SOCIAL_SESSION_DIR, { recursive: true });
  fs.writeFileSync(file, safeStorage.encryptString(value), { mode: 0o600 });
  return true;
});
ipcMain.handle('locale:set', (_, locale) => {
  cfg.locale = ['en', 'uk'].includes(locale) ? locale : 'ru';
  save();
  rememberLanguage(cfg.locale);
  refreshTray();
  return cfg.locale;
});
ipcMain.handle('window:minimize', () => live.win.minimize());
ipcMain.handle('window:maximize', () => live.win.maximize());
ipcMain.handle('window:restore', () => live.win.unmaximize());
ipcMain.handle('window:isMaximized', () => live.win.isMaximized());
ipcMain.handle('window:close', () => live.win.close());
ipcMain.handle('window:zoom', (_, factor) => { const value = Number(factor); if (value >= .5 && value <= 2) live.win.webContents.setZoomFactor(value); return true; });
ipcMain.handle('versions', async () => (await getJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json')).versions.map(v => ({ id: v.id, type: v.type, releaseTime: v.releaseTime })));
function safeExternalUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
ipcMain.handle('open', (_, url) => {
  if (!safeExternalUrl(url)) throw new Error('Недопустимая внешняя ссылка');
  return shell.openExternal(String(url));
});
ipcMain.handle('log:open', () => shell.openPath(LOGFILE));
ipcMain.handle('onboarding:complete', () => { cfg.onboardingComplete = true; save(); return true; });

async function measureTree(root) {
  let bytes = 0, files = 0;
  const pending = [root];
  while (pending.length) {
    const current = pending.pop();
    let entries; try { entries = await fs.promises.readdir(current, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) pending.push(file);
      else if (entry.isFile()) { try { bytes += (await fs.promises.stat(file)).size; files++; } catch {} }
    }
  }
  return { bytes, files };
}
ipcMain.handle('storage:overview', async () => {
  const joinSize = async names => {
    let bytes = 0, files = 0;
    for (const name of names) { const value = await measureTree(path.join(ROOT, name)); bytes += value.bytes; files += value.files; }
    return { bytes, files };
  };
  const [game, java, backups, temporary, logs, profileSizes] = await Promise.all([
    joinSize(['assets', 'libraries', 'versions', 'installers']), joinSize(['runtimes']),
    joinSize(['backups', 'world-backups']), joinSize(['imports', 'tmp']), joinSize(['logs']),
    Promise.all(cfg.profiles.map(async p => ({ id: p.id, name: p.name, ...(await measureTree(dir(p))) }))),
  ]);
  const profiles = profileSizes.reduce((sum, item) => ({ bytes: sum.bytes + item.bytes, files: sum.files + item.files }), { bytes: 0, files: 0 });
  const excluded = new Set(['instances','assets','libraries','versions','installers','runtimes','backups','world-backups','imports','tmp','logs']);
  let other = { bytes: 0, files: 0 };
  for (const entry of await fs.promises.readdir(ROOT, { withFileTypes: true })) {
    if (excluded.has(entry.name) || entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) { const size = await measureTree(path.join(ROOT, entry.name)); other.bytes += size.bytes; other.files += size.files; }
    else if (entry.isFile()) { const stat = await fs.promises.stat(path.join(ROOT, entry.name)); other.bytes += stat.size; other.files++; }
  }
  const total = [profiles, game, java, backups, temporary, logs, other].reduce((sum, item) => ({ bytes: sum.bytes + item.bytes, files: sum.files + item.files }), { bytes: 0, files: 0 });
  let freeBytes = null;
  try { const stat = fs.statfsSync(ROOT); freeBytes = stat.bavail * stat.bsize; } catch {}
  return { total, freeBytes, groups: { profiles, game, java, backups, temporary, logs, other }, profileSizes };
});
ipcMain.handle('storage:clean', async () => {
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft');
  const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
  let removedBytes = 0, removedFiles = 0;
  // Удаляем только служебные файлы самого лаунчера, чтобы не затронуть миры и моды игрока.
  const launcherTempFile = /(?:^|\.)osy-part$|(?:^|\.)osy-old$|^\.osy-(?:download|friend|repair)-[a-f0-9]+\.(?:jar|tmp)$|^\.osy-mods\.json\.tmp$|\.rollback$/i;
  const launcherTempDir = /^\.osy-(?:installing|restore|previous)-[a-f0-9]+$/i;
  const cleanTree = async root => {
    let entries; try { entries = await fs.promises.readdir(root, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const file = path.join(root, entry.name);
      let stat; try { stat = await fs.promises.stat(file); } catch { continue; }
      if (stat.mtimeMs > cutoff) continue;
      if (entry.isDirectory() && launcherTempDir.test(entry.name)) {
        const size = await measureTree(file); await fs.promises.rm(file, { recursive: true, force: true }); removedBytes += size.bytes; removedFiles += size.files; continue;
      }
      if (entry.isDirectory()) await cleanTree(file);
      else if (entry.isFile() && launcherTempFile.test(entry.name)) {
        removedBytes += stat.size; await fs.promises.rm(file, { force: true }); removedFiles++;
      }
    }
  };
  await Promise.all(['instances','runtimes','tmp','assets','libraries','versions','installers'].map(name => cleanTree(path.join(ROOT, name))));
  const imports = path.join(ROOT, 'imports');
  try {
    for (const entry of await fs.promises.readdir(imports, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const file = path.join(imports, entry.name);
      const stat = await fs.promises.stat(file);
      if (stat.mtimeMs <= cutoff) { const size = await measureTree(file); removedBytes += size.bytes; removedFiles += size.files; await fs.promises.rm(file, { recursive: true, force: true }); }
    }
  } catch {}
  return { removedFiles, removedBytes };
});
ipcMain.handle('config:set', async (_, patch) => {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Некорректные параметры');
  if ('ram' in patch && (!Number.isInteger(+patch.ram) || +patch.ram < 1 || +patch.ram > 64)) throw new Error('Память должна быть от 1 до 64 ГБ');
  if ('width' in patch && (!Number.isInteger(+patch.width) || +patch.width < 640 || +patch.width > 7680)) throw new Error('Ширина окна должна быть от 640 до 7680');
  if ('height' in patch && (!Number.isInteger(+patch.height) || +patch.height < 360 || +patch.height > 4320)) throw new Error('Высота окна должна быть от 360 до 4320');
  if ('socialUsername' in patch && String(patch.socialUsername || '').trim().length > 24) throw new Error('Имя в друзьях должно быть не длиннее 24 символов');
  if ('javaPath' in patch && String(patch.javaPath || '').trim() && !validJavaPath(patch.javaPath)) throw new Error('Выберите существующий файл java.exe или javaw.exe');
  for (const k of Object.keys(DEF)) if (k in patch) {
    if (['fullscreen', 'tray', 'hideOnLaunch', 'autostart'].includes(k)) cfg.s[k] = !!patch[k];
    else if (['ram', 'width', 'height'].includes(k)) cfg.s[k] = +patch[k];
    else cfg.s[k] = String(patch[k] || '').trim().slice(0, k === 'socialUsername' ? 24 : 500);
  }
  save();
  app.setLoginItemSettings({ openAtLogin: !!cfg.s.autostart });
  return pub();
});
ipcMain.handle('theme:image:pick', async () => {
  const imageLabels = { ru: 'Изображения', uk: 'Зображення', en: 'Images' };
  const r = await dialog.showOpenDialog(live.win, { filters: [{ name: imageLabels[cfg.locale] || imageLabels.ru, extensions: ['png', 'jpg', 'jpeg', 'webp'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const ext = path.extname(r.filePaths[0]).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) throw new Error('Формат обоев не поддерживается');
  const target = path.join(ROOT, 'theme-wallpaper' + ext);
  fs.copyFileSync(r.filePaths[0], target);
  return { url: pathToFileURL(target).href, name: path.basename(r.filePaths[0]) };
});
ipcMain.handle('folder:open', () => shell.openPath(ROOT));
ipcMain.handle('window:show', () => { if (live.win) { live.win.show(); live.win.focus(); } });
function refreshTray() {
  if (!live.tray) return;
  const labels = { en: ['Open', 'Quit'], uk: ['Відкрити', 'Вийти'] }[cfg.locale] || ['Открыть', 'Выйти'];
  live.tray.setContextMenu(Menu.buildFromTemplate([{ label: labels[0], click: () => { live.win.show(); live.win.focus(); } }, { type: 'separator' }, { label: labels[1], click: () => app.quit() }]));
}

// Язык лаунчера помнит и Windows: по нему говорят установщик обновления и деинсталлятор.
const LANG_IDS = { ru: 1049, uk: 1058, en: 1033 };
const LANG_KEY = 'HKCU\\Software\\OsyLauncher';
function rememberLanguage(locale) {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  require('child_process').execFile('reg', ['add', LANG_KEY, '/v', 'Language', '/t', 'REG_DWORD', '/d', String(LANG_IDS[locale] || 1049), '/f'], { windowsHide: true }, () => {});
}
// Язык, выбранный в установщике: нужен только при первом запуске.
function installerLanguage() {
  if (process.platform !== 'win32' || !app.isPackaged) return '';
  try {
    const out = require('child_process').execFileSync('reg', ['query', LANG_KEY, '/v', 'Language'], { windowsHide: true, encoding: 'utf8', timeout: 3000 });
    const id = parseInt((out.match(/0x[0-9a-f]+/i) || [])[0], 16);
    return Object.keys(LANG_IDS).find(k => LANG_IDS[k] === id) || '';
  } catch { return ''; }
}

module.exports = { safeExternalUrl, refreshTray, installerLanguage };
