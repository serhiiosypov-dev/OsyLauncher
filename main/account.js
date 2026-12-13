// Вход: Microsoft и офлайн-профиль.
const { ipcMain, safeStorage } = require('electron');
const { cfg, save, live, accountKey, useAccount } = require('./core');
const { pub } = require('./profiles');

// fresh — всегда спрашивать, под кем войти (добавление аккаунта).
async function msAuth(fresh = false) {
  const { Auth } = require('msmc');
  const am = new Auth('select_account');
  let xbox;
  if (!fresh && cfg.account && (cfg.account.refreshEncrypted || cfg.account.refresh)) {
    try {
      const refresh = cfg.account.refreshEncrypted
        ? safeStorage.decryptString(Buffer.from(cfg.account.refreshEncrypted, 'base64'))
        : cfg.account.refresh;
      xbox = await am.refresh(refresh);
    } catch {}
  }
  if (!xbox) xbox = await am.launch('electron');
  const mc = await xbox.getMinecraft();
  const account = { type: 'ms', name: mc.profile.name, uuid: mc.profile.id };
  if (safeStorage.isEncryptionAvailable()) {
    account.refreshEncrypted = safeStorage.encryptString(xbox.save()).toString('base64');
  }
  useAccount(account); save();
  return mc;
}

// Пока игра запускается, аккаунт под ней не меняем.
function idle() { if (live.launchInProgress) throw new Error('Подождите, пока игра запустится'); }

ipcMain.handle('login:offline', (_, name) => {
  idle();
  name = String(name || '').trim();
  if (!/^\w{3,16}$/.test(name)) throw new Error('Ник должен содержать 3–16 символов: латиница, цифры или _');
  useAccount({ type: 'offline', name }); save();
  return pub();
});
ipcMain.handle('login:ms', async () => { idle(); await msAuth(true); return pub(); });
ipcMain.handle('accounts:use', (_, key) => {
  idle();
  const account = cfg.accounts.find(a => accountKey(a) === key);
  if (!account) throw new Error('Аккаунт не найден');
  useAccount(account); save(); return pub();
});
// Без ключа — выйти из текущего аккаунта.
ipcMain.handle('logout', (_, key) => {
  idle();
  const gone = key || cfg.account && accountKey(cfg.account);
  cfg.accounts = cfg.accounts.filter(a => accountKey(a) !== gone);
  if (cfg.account && accountKey(cfg.account) === gone) cfg.account = cfg.accounts[0] || null;
  save(); return pub();
});

module.exports = { msAuth };
