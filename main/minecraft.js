// Файлы самой игры: описание версии, ресурсы, правки библиотеки запуска.
const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { live, ROOT, transferWaiters, VDIR } = require('./core');
const { download, hashFile, getJson } = require('./net');
const { versionManifest } = require('./java');

// Библиотека запуска подключается при первом запуске игры, и мы правим в ней загрузку файлов.
let minecraftCore = null;
function loadMinecraftCore() {
  if (minecraftCore) return minecraftCore;
  minecraftCore = require('minecraft-launcher-core');
  const MCLCHandler = require('minecraft-launcher-core/components/handler');
  // Загрузки идут очередью: тысячи одновременных запросов обрывались по тайм-ауту.
  let active = 0; const queue = [];
  const enter = () => active < 8 ? (active++, Promise.resolve()) : new Promise(resolve => queue.push(resolve));
  const leave = () => { const next = queue.shift(); if (next) next(); else active--; };
  // В описании версии одна библиотека бывает указана дважды (например, LWJGL в 1.14–1.18):
  // две загрузки в один файл портили его, поэтому вторая ждёт первую.
  const running = new Map();
  MCLCHandler.prototype.downloadAsync = function (url, directory, name, retry, type) {
    const destination = path.join(directory, name);
    if (!running.has(destination)) running.set(destination, fetchFile.call(this, url, destination, name, type).finally(() => running.delete(destination)));
    return running.get(destination);
  };
  async function fetchFile(url, destination, name, type) {
    await enter();
    try {
      await download(url, destination, name, stats => this.client.emit('download-status', { name, type, current: stats.received, total: stats.total }), 5);
      this.client.emit('download', name);
      return { failed: false, asset: null };
    } catch (error) {
      this.client.emit('debug', `[MCLC]: Failed to download asset to ${destination} due to ${error}.`);
      // Файл, которого нет на сервере, игре может быть и не нужен; обрыв связи — повод остановиться.
      if (error.status !== 404) (this.client.osyMissing ||= []).push(destination);
      return false;
    } finally { leave(); }
  }
  // Сама библиотека контрольную сумму не проверяет: испорченный файл Mojang убираем, он скачается заново.
  const getLibraries = MCLCHandler.prototype.downloadToDirectory;
  MCLCHandler.prototype.downloadToDirectory = async function (directory, libraries, eventName) {
    for (const library of libraries) {
      const item = library?.downloads?.artifact;
      if (!item?.sha1 || !/^https:\/\/libraries\.minecraft\.net\//.test(item.url || '')) continue;
      const file = path.join(directory, item.path);
      if (fs.existsSync(file) && await hashFile(file, 'sha1') !== item.sha1) fs.rmSync(file, { force: true });
    }
    return getLibraries.call(this, directory, libraries, eventName);
  };
  const getAssets = MCLCHandler.prototype.getAssets;
  MCLCHandler.prototype.getAssets = async function () {
    try {
      const lost = (this.client.osyMissing || []).filter(file => !fs.existsSync(file));
      if (lost.length) throw new Error(`Не скачались файлы игры (${lost.length}). Проверьте интернет и нажмите «Играть» ещё раз: загрузка продолжится.`);
      await ensureAssets(this.version, this.options.version.custom || this.options.version.number, this.client.osyDeep, (task, total) => this.client.emit('progress', { type: 'assets', task, total }));
      if (this.isLegacy()) await getAssets.call(this);
      else this.client.emit('debug', '[MCLC]: Downloaded assets');
    } catch (error) { this.client.osyError = error; throw error; }
  };
  return minecraftCore;
}

// Скачивает недостающие ресурсы и не даёт запустить игру, пока не хватает хотя бы одного.
async function ensureAssets(version, indexName, deep, progress) {
  const info = version.assetIndex, root = path.join(ROOT, 'assets');
  const indexFile = path.join(root, 'indexes', `${indexName}.json`);
  let valid = false;
  try { valid = info.sha1 ? await hashFile(indexFile, 'sha1') === info.sha1 : fs.existsSync(indexFile); } catch {}
  if (!valid) { fs.rmSync(indexFile, { force: true }); await download(info.url, indexFile, 'Список ресурсов', null, 5); }
  const unique = new Map(Object.values(JSON.parse(fs.readFileSync(indexFile, 'utf8')).objects).map(item => [item.hash, item]));
  const wanted = [];
  for (const { hash, size } of unique.values()) {
    const file = path.join(root, 'objects', hash.slice(0, 2), hash);
    let good = false;
    try { good = (await fs.promises.stat(file)).size === size && (!deep || await hashFile(file, 'sha1') === hash); } catch {}
    if (!good) wanted.push({ hash, file });
  }
  if (!wanted.length) return;
  let next = 0, done = 0, failed = 0, streak = 0, lastError = '';
  const worker = async () => {
    while (next < wanted.length && streak < 24) {
      const { hash, file } = wanted[next++];
      let ok = false;
      for (let attempt = 0; attempt < 6 && !ok && streak < 24; attempt++) {
        if (live.transfersPaused) await new Promise(resolve => transferWaiters.add(resolve));
        if (attempt) await new Promise(resolve => setTimeout(resolve, attempt * 800));
        try {
          const response = await fetch(`https://resources.download.minecraft.net/${hash.slice(0, 2)}/${hash}`, { signal: AbortSignal.timeout(90000) });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const body = Buffer.from(await response.arrayBuffer());
          if (crypto.createHash('sha1').update(body).digest('hex') !== hash) throw new Error('файл повреждён при передаче');
          await fs.promises.mkdir(path.dirname(file), { recursive: true });
          const part = `${file}.osy-part`;
          await fs.promises.writeFile(part, body);
          await fs.promises.rename(part, file);
          ok = true;
        } catch (error) { lastError = error.cause?.code || error.message; }
      }
      if (ok) { streak = 0; done++; } else { streak++; failed++; }
      progress(done, wanted.length);
    }
  };
  await Promise.all(Array.from({ length: 16 }, worker));
  if (done < wanted.length) throw new Error(`Не скачались файлы игры (${wanted.length - done}). Проверьте интернет и нажмите «Играть» ещё раз: загрузка продолжится. (${lastError})`);
}

// Описание версии Mojang лежит рядом с jar; без него запускать нечего.
async function versionJsonFor(mc, custom) {
  const file = path.join(VDIR, custom || mc, `${mc}.json`);
  try { const saved = JSON.parse(fs.readFileSync(file, 'utf8')); if (saved.id && saved.assetIndex) return saved; } catch {}
  const info = (await versionManifest()).versions.find(item => item.id === mc);
  if (!info) throw new Error(`Версия Minecraft ${mc} не найдена`);
  const json = await getJson(info.url);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(json, null, 2));
  return json;
}

// Аргументы Java из описания версии и загрузчика: без них Forge и NeoForge не стартуют.
function versionJvmArgs(json, values) {
  const out = [];
  for (const item of json?.arguments?.jvm || []) {
    if (typeof item !== 'string') {
      const fits = (item.rules || []).reduce((allowed, rule) => {
        const match = (!rule.os?.name || rule.os.name === 'windows') && (!rule.os?.arch || rule.os.arch === process.arch) && !rule.os?.version && !rule.features;
        return match ? rule.action === 'allow' : allowed;
      }, false);
      if (!fits) continue;
    }
    for (const raw of [].concat(typeof item === 'string' ? item : item.value)) {
      if (raw === '-cp' || raw === '${classpath}' || /^-D(java\.library\.path|minecraft\.launcher)|HeapDumpPath/.test(raw)) continue;
      out.push(raw.replace(/\$\{(\w+)\}/g, (all, key) => values[key] ?? all));
    }
  }
  return out;
}

process.on('uncaughtException', e => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'crash.log'), `${new Date().toISOString()} ${e && e.stack || e}\n`); } catch {} });
process.on('unhandledRejection', e => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'crash.log'), `${new Date().toISOString()} ${e && e.stack || e}\n`); } catch {} });

module.exports = { loadMinecraftCore, versionJvmArgs, versionJsonFor };
