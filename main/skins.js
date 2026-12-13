// Скины, аватар и фон профиля; показ скинов в игре.
const { ipcMain, dialog, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { live, cfg, save, ROOT, gameProcesses } = require('./core');
const { getJson, fetchOk } = require('./net');
const { pub, AVATAR, SKIN, SKINDIR, toDataUrl, BANNER, dir } = require('./profiles');
const { msAuth } = require('./account');

function skinImageBuffer(dataUrl) {
  const text = String(dataUrl || '');
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(text.trim());
  if (!match) throw new Error('Скин должен быть в формате PNG');
  const buffer = Buffer.from(match[1], 'base64');
  if (!buffer.length) throw new Error('Файл скина пустой');
  if (buffer.length > 4 * 1024 * 1024) throw new Error('Файл скина должен быть меньше 4 МБ');
  if (buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Файл скина не является корректным PNG');
  return buffer;
}
ipcMain.handle('skin:open', async () => {
  const r = await dialog.showOpenDialog(live.win, { filters: [{ name: 'PNG', extensions: ['png'] }] });
  if (r.canceled) return null;
  const stat = fs.statSync(r.filePaths[0]);
  if (stat.size > 4 * 1024 * 1024) throw new Error('Файл скина должен быть меньше 4 МБ');
  return 'data:image/png;base64,' + fs.readFileSync(r.filePaths[0]).toString('base64');
});
ipcMain.handle('skin:save', async (_, dataUrl) => {
  const buffer = skinImageBuffer(dataUrl);
  const r = await dialog.showSaveDialog(live.win, { defaultPath: 'skin.png' });
  if (!r.canceled) fs.writeFileSync(r.filePath, buffer);
});
ipcMain.handle('skin:upload', async (_, { dataUrl, variant }) => {
  if (!cfg.account || cfg.account.type !== 'ms') throw new Error('Загрузка скина доступна только после входа через Microsoft');
  if (!['classic', 'slim'].includes(String(variant || ''))) throw new Error('Некорректный тип модели скина');
  const buffer = skinImageBuffer(dataUrl);
  const mc = await msAuth();
  const fd = new FormData();
  fd.append('variant', variant);
  fd.append('file', new Blob([buffer], { type: 'image/png' }), 'skin.png');
  const r = await fetch('https://api.minecraftservices.com/minecraft/profile/skins', {
    method: 'POST', headers: { Authorization: 'Bearer ' + mc.mcToken }, body: fd,
  });
  if (!r.ok) throw new Error('Mojang вернул ' + r.status);
});

// ---------- аватарка ----------
function squarePng(img) {
  const { width, height } = img.getSize(), side = Math.min(width, height);
  if (!side) throw new Error('Не удалось прочитать картинку');
  return img.crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side }).resize({ width: 96, height: 96, quality: 'best' }).toPNG();
}
ipcMain.handle('avatar:pick', async () => {
  const r = await dialog.showOpenDialog(live.win, { filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }], properties: ['openFile'] });
  if (r.canceled) return pub();
  const img = nativeImage.createFromPath(r.filePaths[0]);
  if (img.isEmpty()) throw new Error('Не удалось прочитать картинку');
  fs.writeFileSync(AVATAR, squarePng(img));
  return pub();
});
const pngSize = buffer => ({ width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) });
function wearableSkin(dataUrl) {
  const buffer = skinImageBuffer(dataUrl), { width, height } = pngSize(buffer);
  if (width !== 64 || height !== 64) throw new Error('Нужен скин 64×64 пикселя');
  return buffer;
}
ipcMain.handle('skin:wear', (_, { dataUrl, variant } = {}) => {
  const buffer = wearableSkin(dataUrl);
  fs.writeFileSync(SKIN, buffer);
  cfg.skinVariant = variant === 'slim' ? 'slim' : 'classic';
  fs.mkdirSync(SKINDIR, { recursive: true });
  fs.writeFileSync(path.join(SKINDIR, `${crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 16)}-${cfg.skinVariant}.png`), buffer);
  save(); writeGameSkins();
  return pub();
});
ipcMain.handle('skin:takeoff', () => { fs.rmSync(SKIN, { force: true }); writeGameSkins(); return pub(); });
ipcMain.handle('skin:in-game', (_, on) => { cfg.skinInGame = !!on; save(); writeGameSkins(); return pub(); });
ipcMain.handle('skins:list', () => {
  if (!fs.existsSync(SKINDIR)) return [];
  return fs.readdirSync(SKINDIR).filter(f => /^[0-9a-f]{16}-(classic|slim)\.png$/.test(f))
    .map(f => ({ file: f, variant: f.includes('-slim') ? 'slim' : 'classic', url: toDataUrl(path.join(SKINDIR, f)), at: fs.statSync(path.join(SKINDIR, f)).mtimeMs }))
    .sort((a, b) => b.at - a.at).slice(0, 40);
});
ipcMain.handle('skins:delete', (_, file) => {
  if (!/^[0-9a-f]{16}-(classic|slim)\.png$/.test(String(file))) throw new Error('Скин не найден');
  fs.rmSync(path.join(SKINDIR, file), { force: true }); return true;
});
// Скин лицензионного аккаунта лежит в открытом профиле Mojang.
ipcMain.handle('skin:fetch', async () => {
  if (cfg.account?.type !== 'ms' || !/^[0-9a-f]{32}$/i.test(cfg.account.uuid || '')) throw new Error('Войдите через Microsoft, чтобы взять скин аккаунта');
  const profile = await getJson(`https://sessionserver.mojang.com/session/minecraft/profile/${cfg.account.uuid}`);
  const skin = JSON.parse(Buffer.from(profile.properties.find(x => x.name === 'textures').value, 'base64').toString()).textures?.SKIN;
  const url = new URL(String(skin?.url || '').replace(/^http:/, 'https:') || 'https://invalid');
  if (url.hostname !== 'textures.minecraft.net') throw new Error('У аккаунта нет своего скина');
  const buffer = Buffer.from(await (await fetchOk(url)).arrayBuffer());
  return { dataUrl: 'data:image/png;base64,' + buffer.toString('base64'), variant: skin.metadata?.model === 'slim' ? 'slim' : 'classic' };
});
ipcMain.handle('banner:pick', async () => {
  const r = await dialog.showOpenDialog(live.win, { filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const img = nativeImage.createFromPath(r.filePaths[0]);
  if (img.isEmpty()) throw new Error('Не удалось прочитать картинку');
  const { width } = img.getSize();
  fs.writeFileSync(BANNER, (width > 1400 ? img.resize({ width: 1400, quality: 'good' }) : img).toJPEG(84));
  return pub();
});

// ---------- скины в игре ----------
// Небольшой Java-агент (build/skin-agent) подсказывает игре скины по никам: свой и друзей.
// Работает в любой сборке без модов; файлы игры он не меняет.
const GAMESKINS = path.join(ROOT, 'game-skins');
let friendSkins = [];
function writeGameSkins() {
  fs.mkdirSync(GAMESKINS, { recursive: true });
  const players = [], keep = new Set();
  if (cfg.account?.name && cfg.skinInGame !== false && fs.existsSync(SKIN)) players.push({ own: true, name: cfg.account.name, slim: cfg.skinVariant === 'slim', buffer: fs.readFileSync(SKIN) });
  players.push(...friendSkins);
  // Свой ник занят всегда: друг не может подменить ваш скин.
  const seen = new Set(), lines = [], mine = String(cfg.account?.name || '').toLowerCase();
  players.forEach(p => {
    const key = p.name.toLowerCase();
    if (seen.has(key) || (key === mine && !p.own)) return;
    seen.add(key);
    const hash = crypto.createHash('sha1').update(p.buffer).digest('hex'), file = path.join(GAMESKINS, hash + '.png');
    keep.add(hash + '.png');
    if (!fs.existsSync(file)) fs.writeFileSync(file, p.buffer);
    lines.push(`${p.name}\t${p.slim ? 'slim' : 'classic'}\t${hash}`);
  });
  const list = path.join(GAMESKINS, 'players.txt'), text = lines.join('\n') + '\n';
  if (!fs.existsSync(list) || fs.readFileSync(list, 'utf8') !== text) { fs.writeFileSync(list + '.tmp', text); fs.renameSync(list + '.tmp', list); }
  // Пока игра идёт, старые картинки могут ей понадобиться.
  if (!gameProcesses.size) for (const f of fs.readdirSync(GAMESKINS)) if (f.endsWith('.png') && !keep.has(f)) fs.rmSync(path.join(GAMESKINS, f), { force: true });
}
ipcMain.handle('skins:friends', (_, list) => {
  friendSkins = (Array.isArray(list) ? list : []).slice(0, 200).flatMap(f => {
    try {
      const name = String(f?.name || '');
      return /^\w{1,16}$/.test(name) ? [{ name, slim: f.slim === true, buffer: wearableSkin(f.skin) }] : [];
    } catch { return []; }
  });
  writeGameSkins();
  return true;
});
function skinAgentArgs(p) {
  try {
    writeGameSkins();
    removeOldSkinPack(p);
    const source = path.join(__dirname, '..', 'build', 'osy-skins.jar'), jar = fs.readFileSync(source), folder = path.join(ROOT, 'game-skins-agent');
    const target = path.join(folder, `osy-skins-${crypto.createHash('sha1').update(jar).digest('hex').slice(0, 10)}.jar`);
    fs.mkdirSync(folder, { recursive: true });
    if (!fs.existsSync(target)) fs.writeFileSync(target, jar);
    return [`-javaagent:${target}=${GAMESKINS}`];
  } catch (error) { console.error('skins in game:', error.message); return []; }
}
// До 1.12 скин подменялся ресурспаком; теперь он не нужен.
function removeOldSkinPack(p) {
  const name = 'OsyLauncher skin', pack = path.join(dir(p), 'resourcepacks', name), options = path.join(dir(p), 'options.txt');
  if (!fs.existsSync(pack)) return;
  fs.rmSync(pack, { recursive: true, force: true });
  if (!fs.existsSync(options)) return;
  const text = fs.readFileSync(options, 'utf8'), next = text.replace(/^((?:incompatibleR|r)esourcePacks):(.*)$/gm, (line, key, value) => {
    try { return `${key}:${JSON.stringify(JSON.parse(value).filter(item => item !== 'file/' + name))}`; } catch { return line; }
  });
  if (next !== text) fs.writeFileSync(options, next);
}
ipcMain.handle('avatar:clear', () => { fs.rmSync(AVATAR, { force: true }); return pub(); });

module.exports = { skinAgentArgs };
