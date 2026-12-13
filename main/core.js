// Основа: где лежат файлы лаунчера, его настройки и общее состояние.
const { app } = require('electron');
const path = require('path');
const fs = require('fs');

// Меняющееся состояние, общее для всех частей.
const live = {
  win: null, tray: null,
  launchInProgress: false, stopRequested: false, currentSessionStartedAt: 0,
  transfersPaused: false, activeGamePresence: { playing: false },
};

// Запуск из исходников — под другим именем, иначе панель задач покажет у установленного лаунчера значок Electron.
app.setAppUserModelId(app.isPackaged ? 'com.osy.launcher' : 'com.osy.launcher.dev');
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
app.on('second-instance', () => { if (live.win) { if (live.win.isMinimized()) live.win.restore(); live.win.show(); live.win.focus(); } });

const appData = app.getPath('appData');
// Кириллица в пути (например в имени пользователя) ломает запуск Minecraft, поэтому берём ASCII-путь
const base = /^[\x00-\x7F]*$/.test(appData) ? appData : (process.env.ProgramData || 'C:\\Users\\Public');
const ROOT = path.join(base, '.osylauncher');
const LOGFILE = path.join(ROOT, 'logs', 'latest.log');
const CFG = path.join(ROOT, 'config.json');
const VDIR = path.join(ROOT, 'versions');
fs.mkdirSync(ROOT, { recursive: true });

function validJavaPath(value) {
  const file = String(value || '').trim();
  if (!file || !path.isAbsolute(file) || !/^javaw?\.exe$/i.test(path.basename(file))) return false;
  try { return fs.statSync(file).isFile(); } catch { return false; }
}
let cfg = { account: null, ram: 4, profiles: [], loaders: {}, locale: 'ru', lastProfileId: null, onboardingComplete: false };
try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(CFG, 'utf8')) }; }
catch (error) {
  if (fs.existsSync(CFG)) {
    try { fs.copyFileSync(CFG, `${CFG}.broken-${Date.now()}`); } catch {}
  }
}
const DEF = { ram: 4, javaPath: '', jvmArgs: '', width: 854, height: 480, fullscreen: false, tray: true, hideOnLaunch: true, autostart: false, socialUsername: '' };
cfg.s = { ...DEF, ...(cfg.s || {}) };
cfg.s.ram = Number.isInteger(+cfg.s.ram) && +cfg.s.ram >= 1 && +cfg.s.ram <= 64 ? +cfg.s.ram : DEF.ram;
cfg.s.width = Number.isInteger(+cfg.s.width) && +cfg.s.width >= 640 && +cfg.s.width <= 7680 ? +cfg.s.width : DEF.width;
cfg.s.height = Number.isInteger(+cfg.s.height) && +cfg.s.height >= 360 && +cfg.s.height <= 4320 ? +cfg.s.height : DEF.height;
cfg.s.javaPath = validJavaPath(cfg.s.javaPath) ? cfg.s.javaPath : '';
// Настройки убранных функций: прямые приглашения, свой сервер друзей, история действий.
for (const key of ['socialUrl', 'socialKey', 'chatPort', 'autoPortMapping', 'turnDisabled', 'turnCredentialUrl']) delete cfg.s[key];
for (const key of ['peerToken', 'inviteTokens', 'actionHistory']) delete cfg[key];
// Аккаунтов может быть несколько; cfg.account — тот, под которым играем сейчас.
const accountKey = a => a.type === 'ms' ? 'ms:' + a.uuid : 'offline:' + String(a.name).toLowerCase();
cfg.accounts = Array.isArray(cfg.accounts) ? cfg.accounts.filter(a => a && (a.type === 'ms' || a.type === 'offline') && typeof a.name === 'string') : [];
// Делает аккаунт текущим и запоминает его в списке.
function useAccount(account) {
  const at = cfg.accounts.findIndex(a => accountKey(a) === accountKey(account));
  if (at < 0) cfg.accounts.push(account); else cfg.accounts[at] = account;
  cfg.account = account;
}
if (cfg.account?.name) useAccount(cfg.account); else cfg.account = null;
cfg.s.socialUsername = typeof cfg.s.socialUsername === 'string' ? cfg.s.socialUsername.trim().slice(0, 24) : '';
cfg.profiles = Array.isArray(cfg.profiles) ? cfg.profiles.filter(p => p && /^[\w-]{1,80}$/.test(String(p.id || '')) && typeof p.name === 'string' && typeof p.mc === 'string' && ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'].includes(p.loader)) : [];
cfg.loaders = cfg.loaders && typeof cfg.loaders === 'object' && !Array.isArray(cfg.loaders) ? cfg.loaders : {};
const save = () => {
  const temp = `${CFG}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(cfg, null, 2));
    fs.renameSync(temp, CFG);
  } catch (error) {
    try { fs.rmSync(temp, { force: true }); } catch {}
    throw error;
  }
};
save();
const gameProcesses = new Set();
const send = (c, d) => live.win && !live.win.isDestroyed() && live.win.webContents.send(c, d);
const transferControllers = new Set();
const transferWaiters = new Set();

module.exports = { ROOT, transferWaiters, VDIR, send, transferControllers, validJavaPath, cfg, save, gameProcesses, LOGFILE, DEF, gotLock, live, accountKey, useAccount };
