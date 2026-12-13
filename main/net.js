// Загрузка файлов: повторы, докачка, пауза, проверка контрольных сумм; чтение больших логов.
const { ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { live, send, transferWaiters, transferControllers } = require('./core');

const fetchOk = async url => {
  const r = await fetch(url, { headers: { 'User-Agent': 'OsyLauncher/1.0' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r;
};
const getJson = async url => (await fetchOk(url)).json();
const download = async (url, dest, label = 'Загрузка', onProgress = null, maxAttempts = 3) => {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const partial = `${dest}.osy-part`;
  let failures = 0;
  while (true) {
    if (live.transfersPaused) {
      send('transfer', { label, received: fs.existsSync(partial) ? fs.statSync(partial).size : 0, paused: true, controllable: true });
      await new Promise(resolve => transferWaiters.add(resolve));
    }
    const controller = new AbortController();
    transferControllers.add(controller);
    const offset = fs.existsSync(partial) ? fs.statSync(partial).size : 0;
    let received = offset;
    let started = Date.now();
    let lastSent = 0;
    let stall = setTimeout(() => controller.abort(), 45000);
    try {
      let response = await fetch(url, { headers: { 'User-Agent': 'OsyLauncher/1.0', ...(offset ? { Range: `bytes=${offset}-` } : {}) }, signal: controller.signal });
      if (offset && response.status !== 206) {
        controller.abort();
        fs.rmSync(partial, { force: true });
        transferControllers.delete(controller);
        continue;
      }
      if (!response.ok || !response.body) { const error = new Error(`${response.status || 'Ошибка сети'} ${url}`); error.status = response.status; throw error; }
      const total = offset + (Number(response.headers.get('content-length')) || 0);
      const meter = new Transform({ transform(chunk, enc, cb) {
        received += chunk.length;
        stall.refresh();
        const now = Date.now();
        if (now - lastSent >= 180 || (total && received === total)) {
          const seconds = Math.max((now - started) / 1000, .1);
          const speed = Math.max(0, Math.round((received - offset) / seconds));
          send('transfer', { label, received, total, speed, eta: total && speed ? Math.ceil((total - received) / speed) : null, paused: false, controllable: true });
          if (onProgress) onProgress({ received, total, speed });
          lastSent = now;
        }
        cb(null, chunk);
      } });
      await pipeline(Readable.fromWeb(response.body), meter, fs.createWriteStream(partial, { flags: offset ? 'a' : 'w' }), { signal: controller.signal });
      fs.rmSync(dest, { force: true });
      fs.renameSync(partial, dest);
      send('transfer', { label, done: true });
      return dest;
    } catch (error) {
      if (live.transfersPaused) {
        send('transfer', { label, paused: true, received, controllable: true });
        await new Promise(resolve => transferWaiters.add(resolve));
        continue;
      }
      failures++;
      if (error.status === 404 || failures >= maxAttempts) {
        send('transfer', { label, failed: true, received, resumable: fs.existsSync(partial), controllable: true });
        const final = new Error(`Не удалось завершить загрузку. Повторите действие, загрузка продолжится с сохранённого места. ${error.message}`);
        final.status = error.status;
        throw final;
      }
      await new Promise(resolve => setTimeout(resolve, failures * 700));
    } finally {
      clearTimeout(stall);
      transferControllers.delete(controller);
    }
  }
};

const hashFile = (file, algorithm = 'sha256') => new Promise((resolve, reject) => {
  const hash = crypto.createHash(algorithm);
  const stream = fs.createReadStream(file);
  stream.on('data', chunk => hash.update(chunk));
  stream.on('error', reject);
  stream.on('end', () => resolve(hash.digest('hex')));
});

// Читает только конец файла, чтобы огромный лог Minecraft не подвешивал интерфейс.
function readLogTail(file, maxBytes = 1024 * 1024) {
  try {
    const stat = fs.statSync(file);
    if (stat.size <= maxBytes) return fs.readFileSync(file, 'utf8');
    const fd = fs.openSync(file, 'r');
    try {
      const buffer = Buffer.allocUnsafe(maxBytes);
      fs.readSync(fd, buffer, 0, maxBytes, stat.size - maxBytes);
      return buffer.toString('utf8');
    } finally { fs.closeSync(fd); }
  } catch { return ''; }
}

// Читает начало файла — там лаунчер пишет версию текущего запуска.
function readLogHead(file, maxBytes = 4096) {
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const buffer = Buffer.allocUnsafe(maxBytes);
      const read = fs.readSync(fd, buffer, 0, maxBytes, 0);
      return buffer.subarray(0, read).toString('utf8');
    } finally { fs.closeSync(fd); }
  } catch { return ''; }
}
ipcMain.handle('downloads:pause', () => {
  live.transfersPaused = true;
  for (const controller of transferControllers) controller.abort();
  send('downloads:paused', true);
  return true;
});
ipcMain.handle('downloads:resume', () => {
  live.transfersPaused = false;
  for (const resolve of transferWaiters) resolve();
  transferWaiters.clear();
  send('downloads:paused', false);
  return true;
});

module.exports = { download, hashFile, getJson, readLogTail, fetchOk, readLogHead };
