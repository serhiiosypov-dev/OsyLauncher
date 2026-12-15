// OsyLauncher: создаёт окно. Всё остальное лежит в папке main — по файлу на тему.
const { app, BrowserWindow, shell, Tray, nativeImage, safeStorage } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { live, gotLock, cfg, save } = require('./main/core');
const { safeExternalUrl, refreshTray, installerLanguage } = require('./main/system');
require('./main/net');
require('./main/java');
require('./main/minecraft');
require('./main/loaders');
require('./main/profiles');
require('./main/account');
require('./main/content');
require('./main/saves');
require('./main/skins');
require('./main/servers');
require('./main/world');
require('./main/checks');
require('./main/launch');
require('./main/view');
require('./main/achievements');
require('./main/modpacks');
require('./main/news');
require('./main/update');

app.whenReady().then(() => {
  if (!gotLock) return;
  if (cfg.account?.refresh) {
    try {
      if (safeStorage.isEncryptionAvailable()) cfg.account.refreshEncrypted = safeStorage.encryptString(cfg.account.refresh).toString('base64');
      delete cfg.account.refresh;
      save();
    } catch { delete cfg.account.refresh; save(); }
  }
  live.win = new BrowserWindow({
    width: 1120, height: 720, minWidth: 820, minHeight: 560, icon: path.join(__dirname, 'build', 'icon.png'),
    frame: false, transparent: false, thickFrame: true, hasShadow: true,
    backgroundColor: '#2b2d31', autoHideMenuBar: true, title: 'OsyLauncher', show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      // Лаунчер прячется на время игры, но должен держать друзей и туннель к миру.
      backgroundThrottling: false,
    },
  });
  const appUrl = pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
  live.win.webContents.setWindowOpenHandler(({ url }) => {
    if (safeExternalUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  live.win.webContents.on('will-navigate', (event, url) => {
    if (url.split('?')[0] === appUrl) return;
    event.preventDefault();
    if (safeExternalUrl(url)) shell.openExternal(url);
  });
  live.win.webContents.on('will-attach-webview', event => event.preventDefault());
  const lang = installerLanguage();
  live.win.loadFile(path.join(__dirname, 'renderer', 'index.html'), lang ? { query: { lang } } : undefined);
  live.win.once('ready-to-show', () => {
    live.win.show();
    live.win.webContents.executeJavaScript('window.osyStartSplash?.()').catch(() => {});
  });

  const showWin = () => { live.win.show(); live.win.focus(); };
  live.tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: 16, height: 16 }));
  live.tray.setToolTip('OsyLauncher');
  live.tray.on('click', showWin);
  refreshTray();
  live.win.on('close', e => { if (cfg.s.tray && !quitting) { e.preventDefault(); live.win.hide(); } });
});
let quitting = false;
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => app.quit());
