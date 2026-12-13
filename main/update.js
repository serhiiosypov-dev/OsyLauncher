// Обновление лаунчера: смотрим последний релиз на GitHub, по кнопке скачиваем установщик,
// сверяем SHA-256 и ставим его тихо поверх. Сборки, миры и настройки лежат отдельно и не трогаются.
const { ipcMain, app } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { download, hashFile } = require('./net');
const { gameProcesses } = require('./core');

const REPO = 'serhiiosypov-dev/OsyLauncher';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const ASSET = /^OsyLauncher-Setup-(\d+\.\d+\.\d+)\.exe$/;

const parts = v => String(v || '').replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
function newer(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

async function latest() {
  const r = await fetch(API, { headers: { 'User-Agent': 'OsyLauncher', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const rel = await r.json();
  if (rel.draft || rel.prerelease) return null;
  const version = String(rel.tag_name || '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) return null;
  const asset = (rel.assets || []).find(a => ASSET.test(a.name || '') && a.name.includes(version));
  // Качаем только со своей страницы релизов.
  const url = asset?.browser_download_url || '';
  const own = url.startsWith(`https://github.com/${REPO}/releases/download/`);
  // Контрольная сумма: GitHub сам считает её для файлов релиза; запасной вариант — строка SHA-256 в описании.
  const fromApi = /^sha256:([0-9a-f]{64})$/i.exec(asset?.digest || '')?.[1];
  const fromNotes = /SHA-256:\s*`?([0-9a-f]{64})`?/i.exec(rel.body || '')?.[1];
  return { version, url: own ? url : '', name: asset?.name || '', size: asset?.size || 0, sha: (fromApi || fromNotes || '').toLowerCase(), page: `https://github.com/${REPO}/releases/tag/v${version}` };
}

let checked = null;
ipcMain.handle('update:check', async () => {
  const current = app.getVersion();
  try {
    const rel = await latest();
    checked = rel && newer(rel.version, current) && rel.url && rel.sha ? rel : null;
    return { current, available: !!checked, version: checked?.version || rel?.version || '', size: checked?.size || 0, page: rel?.page || '' };
  } catch (error) {
    return { current, available: false, error: String(error.message || error) };
  }
});

let busy = false;
ipcMain.handle('update:install', async () => {
  if (busy) throw new Error('Обновление уже скачивается');
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft');
  if (!app.isPackaged) throw new Error('Обновление работает только в установленном лаунчере');
  busy = true;
  try {
    // Ссылку и сумму берём заново с GitHub, а не из окна лаунчера.
    const rel = await latest();
    if (!rel || !newer(rel.version, app.getVersion()) || !rel.url || !rel.sha) throw new Error('Новая версия не найдена');
    const dir = path.join(app.getPath('temp'), 'OsyLauncher-update');
    fs.rmSync(dir, { recursive: true, force: true });
    const file = path.join(dir, rel.name);
    await download(rel.url, file, `OsyLauncher ${rel.version}`);
    const sum = await hashFile(file);
    if (sum !== rel.sha) { fs.rmSync(file, { force: true }); throw new Error('Файл обновления повреждён: контрольная сумма не совпала. Попробуйте ещё раз.'); }
    // Тихая установка поверх текущей; после неё установщик сам запустит новую версию.
    spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    setTimeout(() => app.quit(), 400);
    return { ok: true, version: rel.version };
  } finally {
    busy = false;
  }
});

module.exports = { newer };
