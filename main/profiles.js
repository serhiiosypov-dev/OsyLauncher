// Сборки: список, создание, копирование, обложки, параметры, время в игре.
const { ipcMain, shell, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { live, cfg, ROOT, save, gameProcesses, accountKey } = require('./core');
const { javaMajor } = require('./java');

const prof = id => cfg.profiles.find(p => p.id === id);
const dayKey = time => { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Сессия через полночь делится между днями.
function addPlayTime(from, to) {
  const log = cfg.playLog && typeof cfg.playLog === 'object' && !Array.isArray(cfg.playLog) ? cfg.playLog : {};
  while (from < to) {
    const next = new Date(from); next.setHours(24, 0, 0, 0);
    const end = Math.min(to, next.getTime()), key = dayKey(from);
    log[key] = (Number(log[key]) || 0) + Math.round((end - from) / 1000);
    from = end;
  }
  cfg.playLog = Object.fromEntries(Object.entries(log).sort().slice(-370));
}
const dir = p => path.join(ROOT, 'instances', p.id);
function profileCoverPath(p) {
  if (!p.cover) return '';
  const cover = path.resolve(ROOT, p.cover), coverRoot = path.resolve(ROOT, 'profile-covers') + path.sep;
  return cover.startsWith(coverRoot) ? cover : '';
}
function profileCoverUrl(p) { const cover = profileCoverPath(p); return cover && fs.existsSync(cover) ? pathToFileURL(cover).href : ''; }
const AVATAR = path.join(ROOT, 'avatar.png'), SKIN = path.join(ROOT, 'player-skin.png'), SKINDIR = path.join(ROOT, 'skins'), BANNER = path.join(ROOT, 'profile-banner.jpg');
const toDataUrl = f => { try { return 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'); } catch { return ''; } };
const selfAvatar = () => fs.existsSync(AVATAR) ? toDataUrl(AVATAR) : '';
// Всё, что видит окно лаунчера.
const pub = () => ({
  profiles: cfg.profiles.map(p => ({ ...p, coverUrl: profileCoverUrl(p) })), s: cfg.s, root: ROOT, java: javaMajor(), lastProfileId: cfg.lastProfileId,
  gamePresence: live.activeGamePresence,
  onboardingComplete: cfg.onboardingComplete !== false,
  tokenProtection: safeStorage.isEncryptionAvailable(),
  account: cfg.account && { type: cfg.account.type, name: cfg.account.name, uuid: cfg.account.uuid || '' },
  accounts: cfg.accounts.map(a => ({ key: accountKey(a), type: a.type, name: a.name, active: a === cfg.account })),
  totalRam: Math.round(os.totalmem() / 1073741824),
  avatar: selfAvatar(),
  skin: toDataUrl(SKIN), skinVariant: cfg.skinVariant === 'slim' ? 'slim' : 'classic', skinInGame: cfg.skinInGame !== false,
  banner: fs.existsSync(BANNER) ? 'data:image/jpeg;base64,' + fs.readFileSync(BANNER).toString('base64') : '',
  playLog: cfg.playLog || {}, servers: Array.isArray(cfg.servers) ? cfg.servers : [],
});

ipcMain.handle('state', () => pub());

ipcMain.handle('profile:add', async (_, input) => {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const name = String(source.name || '').trim();
  const mc = String(source.mc || '').trim();
  const type = ['release', 'snapshot', 'old_beta', 'old_alpha'].includes(source.type) ? source.type : 'release';
  const loader = String(source.loader || 'vanilla');
  if (!name || name.length > 80 || /[\x00-\x1f\x7f]/.test(name)) throw new Error('Введите название сборки длиной до 80 символов');
  if (!/^[A-Za-z0-9._-]{1,30}$/.test(mc) || !/\d/.test(mc)) throw new Error('Некорректная версия Minecraft');
  if (!['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'].includes(loader)) throw new Error('Некорректный загрузчик модов');
  const p = { id: Date.now().toString(36), name, mc, type, loader };
  fs.mkdirSync(path.join(dir(p), 'mods'), { recursive: true });
  cfg.profiles.push(p); save();
  return pub();
});
ipcMain.handle('profile:del', async (_, arg) => {
  const id = typeof arg === 'string' ? arg : arg?.id, deleteFiles = !!arg?.deleteFiles, p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  if (deleteFiles) {
    if (gameProcesses.size) throw new Error('Сначала закройте Minecraft');
    const folder = path.resolve(dir(p)), root = path.resolve(path.join(ROOT, 'instances')) + path.sep;
    if (!folder.startsWith(root)) throw new Error('Недопустимый путь сборки');
    await fs.promises.rm(folder, { recursive: true, force: true });
  }
  cfg.profiles = cfg.profiles.filter(x => x.id !== id); if (cfg.lastProfileId === id) cfg.lastProfileId = null;
  const cover = profileCoverPath(p); if (cover) fs.rmSync(cover, { force: true });
  await fs.promises.rm(path.join(ROOT, 'backups', p.id), { recursive: true, force: true });
  await fs.promises.rm(path.join(ROOT, 'world-backups', p.id), { recursive: true, force: true });
  save();
  // Окну нужен новый список, иначе удалённая сборка висит в нём до перезапуска.
  return pub();
});
ipcMain.handle('profile:path', (_, id) => { const p = prof(id); if (!p) throw new Error('Сборка не найдена'); return dir(p); });
ipcMain.handle('profile:open', async (_, id) => { const p = prof(id); if (!p) throw new Error('Сборка не найдена'); const folder = dir(p); await fs.promises.mkdir(folder, { recursive: true }); const error = await shell.openPath(folder); if (error) throw new Error(error); return folder; });
ipcMain.handle('profile:delete-files', async (_, id) => {
  const p = prof(id); if (!p) throw new Error('Сборка не найдена');
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft');
  const folder = path.resolve(dir(p)), root = path.resolve(path.join(ROOT, 'instances')) + path.sep;
  if (!folder.startsWith(root)) throw new Error('Недопустимый путь сборки');
  await fs.promises.rm(folder, { recursive: true, force: true });
  return true;
});
ipcMain.handle('profile:rename', (_, { id, name }) => {
  const p = prof(id), normalized = String(name || '').trim();
  if (!p || !normalized || normalized.length > 48 || /[\x00-\x1f\x7f\\/]/.test(normalized)) throw new Error('Введите название длиной до 48 символов');
  p.name = normalized; save(); return pub();
});
ipcMain.handle('profile:duplicate', async (_, id) => {
  const p = prof(id); if (!p) throw new Error('Сборка не найдена');
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft');
  const duplicate = { ...p, id: `d${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`, name: `${p.name} (копия)`, settings: p.settings ? { ...p.settings } : undefined, lastPlayed: null, playSeconds: 0, launches: 0 };
  delete duplicate.friend; delete duplicate.cover; delete duplicate.coverUrl;
  await fs.promises.mkdir(path.dirname(dir(duplicate)), { recursive: true });
  try {
    if (fs.existsSync(dir(p))) await fs.promises.cp(dir(p), dir(duplicate), { recursive: true, errorOnExist: true });
    else await fs.promises.mkdir(path.join(dir(duplicate), 'mods'), { recursive: true });
    const sourceCover = profileCoverPath(p);
    if (sourceCover && fs.existsSync(sourceCover)) {
      const extension = path.extname(sourceCover), destination = path.join(ROOT, 'profile-covers', duplicate.id + extension);
      await fs.promises.copyFile(sourceCover, destination); duplicate.cover = path.relative(ROOT, destination);
    }
  } catch (error) { await fs.promises.rm(dir(duplicate), { recursive: true, force: true }); throw error; }
  cfg.profiles.splice(cfg.profiles.indexOf(p) + 1, 0, duplicate); save(); return { state: pub(), profileId: duplicate.id };
});
ipcMain.handle('profile:reorder', (_, { id, direction }) => {
  const from = cfg.profiles.findIndex(p => p.id === id), step = Number(direction);
  if (from < 0 || ![-1, 1].includes(step)) throw new Error('Не удалось изменить порядок сборок');
  const to = Math.max(0, Math.min(cfg.profiles.length - 1, from + step));
  if (to !== from) { const [item] = cfg.profiles.splice(from, 1); cfg.profiles.splice(to, 0, item); save(); }
  return pub();
});
ipcMain.handle('profile:cover:set', async (_, id) => {
  const p = prof(id); if (!p) throw new Error('Сборка не найдена');
  const labels = { ru: 'Обложка сборки', uk: 'Обкладинка збірки', en: 'Profile cover' };
  const imageLabels = { ru: 'Изображения', uk: 'Зображення', en: 'Images' };
  const result = await dialog.showOpenDialog(live.win, { title: labels[cfg.locale] || labels.en, filters: [{ name: imageLabels[cfg.locale] || imageLabels.en, extensions: ['png', 'jpg', 'jpeg', 'webp'] }], properties: ['openFile'] });
  if (result.canceled || !result.filePaths[0]) return null;
  const ext = path.extname(result.filePaths[0]).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) throw new Error('Формат обложки не поддерживается');
  if (fs.statSync(result.filePaths[0]).size > 8 * 1024 * 1024) throw new Error('Обложка должна быть меньше 8 МБ');
  const root = path.join(ROOT, 'profile-covers'); fs.mkdirSync(root, { recursive: true });
  const destination = path.join(root, `${p.id}${ext}`), temp = `${destination}.tmp`;
  await fs.promises.copyFile(result.filePaths[0], temp);
  for (const oldExt of ['.png', '.jpg', '.jpeg', '.webp']) fs.rmSync(path.join(root, `${p.id}${oldExt}`), { force: true });
  fs.renameSync(temp, destination); p.cover = path.relative(ROOT, destination); save(); return pub();
});
ipcMain.handle('profile:cover:clear', (_, id) => { const p = prof(id); if (!p) throw new Error('Сборка не найдена'); const cover = profileCoverPath(p); if (cover) fs.rmSync(cover, { force: true }); p.cover = ''; save(); return pub(); });
const BIOMES = ['plains', 'taiga', 'cherry', 'desert', 'badlands', 'snow', 'ocean', 'nether', 'end'];
ipcMain.handle('profile:biome', (_, { id, biome } = {}) => {
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  if (!BIOMES.includes(biome)) throw new Error('Неизвестный пейзаж');
  p.biome = biome; p.worldOff = true; save(); return pub();
});
ipcMain.handle('profile:settings:set', (_, { id, settings }) => {
  const p = prof(id);
  if (!p || !settings || typeof settings !== 'object') throw new Error('Сборка не найдена');
  const ram = Number(settings.ram);
  const width = Number(settings.width), height = Number(settings.height);
  if (!Number.isFinite(ram) || ram < 1 || ram > 64 || !Number.isInteger(ram)) throw new Error('Память должна быть от 1 до 64 ГБ');
  if (!Number.isInteger(width) || width < 640 || width > 7680 || !Number.isInteger(height) || height < 360 || height > 4320) throw new Error('Некорректный размер окна');
  p.settings = { ram, width, height, fullscreen: !!settings.fullscreen, jvmArgs: String(settings.jvmArgs || '').slice(0, 500) };
  save();
  return pub();
});

module.exports = { pub, dir, prof, profileCoverPath, AVATAR, SKIN, SKINDIR, toDataUrl, BANNER, addPlayTime };
