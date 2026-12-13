// Готовые сборки с Modrinth: скачать, проверить, разложить по папкам.
const { ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { cfg, ROOT, save, send, gotLock } = require('./core');
const { getJson, download, hashFile } = require('./net');
const { dir, pub } = require('./profiles');
const { writeModManifest } = require('./content');
const { readPack } = require('./pack');
const { inspectZip } = require('./saves');

const IMPORTS = path.join(ROOT, 'imports');
// Остатки прерванной установки.
if (gotLock) fs.rm(IMPORTS, { recursive: true, force: true }, () => {});

let busy = false;
async function fetchFile(file, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(file.url, { headers: { 'User-Agent': 'OsyLauncher/1.0' }, signal: AbortSignal.timeout(300000) });
      if (!response.ok || !response.body) throw new Error(`${response.status} ${file.url}`);
      await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(dest));
      if (await hashFile(dest, file.check[0]) !== file.check[1]) throw new Error(`Контрольная сумма файла не совпала: ${path.basename(dest)}`);
      return;
    } catch (error) {
      if (attempt >= 4) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 900));
    }
  }
}
// По контрольным суммам узнаём моды на Modrinth, чтобы работали обновления и вход к друзьям.
async function knownMods(pack) {
  const mods = pack.files.filter(f => /^mods\/[^/]+\.jar$/i.test(f.path) && f.sha1), manifest = {};
  try {
    const response = await fetch('https://api.modrinth.com/v2/version_files', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'OsyLauncher/1.0' }, body: JSON.stringify({ hashes: mods.map(f => f.sha1), algorithm: 'sha1' }), signal: AbortSignal.timeout(30000) });
    const versions = response.ok ? await response.json() : {};
    for (const f of mods) {
      const v = versions[f.sha1];
      if (v) manifest[path.basename(f.path)] = { project: v.project_id, versionId: v.id, version: v.version_number, published: v.date_published, mc: pack.mc, loader: pack.loader, dependencies: (v.dependencies || []).filter(d => d.project_id && ['required', 'incompatible'].includes(d.dependency_type)).map(d => ({ project: d.project_id, type: d.dependency_type })) };
    }
  } catch {}
  return manifest;
}

// get(folder) отдаёт путь к архиву .mrpack.
async function install(get, project = '', title = '') {
  if (busy) throw new Error('Одна сборка уже устанавливается');
  busy = true;
  const folder = path.join(IMPORTS, crypto.randomBytes(8).toString('hex')), instance = path.join(folder, 'instance');
  const show = pct => send('progress', { pct, text: 'Устанавливаю сборку…' });
  let destination = '';
  try {
    fs.mkdirSync(path.join(instance, 'mods'), { recursive: true });
    show(-1);
    const zip = await get(folder);
    await inspectZip(zip, 'modrinth.index.json');
    const unpacked = path.join(folder, 'pack');
    await require('extract-zip')(zip, { dir: unpacked });
    const pack = readPack(JSON.parse(fs.readFileSync(path.join(unpacked, 'modrinth.index.json'), 'utf8')));
    const total = pack.files.reduce((sum, f) => sum + f.size, 0) || 1, queue = [...pack.files];
    let done = 0, failed = null;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (queue.length && !failed) {
        const file = queue.shift();
        try { await fetchFile(file, path.join(instance, file.path)); } catch (error) { failed ||= error; return; }
        done += file.size; show(Math.min(99, Math.round(done / total * 100)));
      }
    }));
    if (failed) throw failed;
    for (const part of ['overrides', 'client-overrides']) {
      const from = path.join(unpacked, part);
      if (fs.existsSync(from)) await fs.promises.cp(from, instance, { recursive: true, force: true });
    }
    const p = { id: `m${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`, name: title || pack.name, mc: pack.mc, type: 'release', loader: pack.loader };
    if (pack.loaderVersion) p.loaderVersion = pack.loaderVersion;
    if (project) p.pack = project;
    const manifest = await knownMods(pack);
    destination = dir(p);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    await fs.promises.rename(instance, destination);
    if (Object.keys(manifest).length) writeModManifest(p, manifest);
    cfg.profiles.push(p); save();
    return { profile: p };
  } catch (error) {
    if (destination) await fs.promises.rm(destination, { recursive: true, force: true }).catch(() => {});
    throw error;
  } finally {
    busy = false;
    send('progress', null);
    await fs.promises.rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}
ipcMain.handle('modpack:install', async (_, project) => {
  if (!/^[\w-]{1,80}$/.test(String(project || ''))) throw new Error('Сборка не найдена');
  const title = String((await getJson(`https://api.modrinth.com/v2/project/${encodeURIComponent(project)}`)).title || '').replace(/[\x00-\x1f\x7f\\/]/g, '').trim().slice(0, 48);
  const { profile } = await install(async folder => {
    const versions = await getJson(`https://api.modrinth.com/v2/project/${encodeURIComponent(project)}/version`);
    const packed = versions.filter(v => v.files?.some(f => /\.mrpack$/i.test(f.filename))), best = packed.find(v => v.version_type === 'release') || packed[0];
    const file = best?.files.find(f => f.primary && /\.mrpack$/i.test(f.filename)) || best?.files.find(f => /\.mrpack$/i.test(f.filename));
    if (!file || new URL(file.url).hostname !== 'cdn.modrinth.com') throw new Error('У этой сборки нет файла для установки');
    const target = path.join(folder, 'pack.mrpack');
    await download(file.url, target, 'Сборка');
    if (file.hashes?.sha1 && await hashFile(target, 'sha1') !== file.hashes.sha1) throw new Error('Контрольная сумма файла не совпала');
    return target;
  }, project, title);
  return { state: pub(), profileId: profile.id, name: profile.name };
});

module.exports = { installPackFile: file => install(async () => file) };