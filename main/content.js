// Моды, ресурспаки и шейдеры: поиск на Modrinth, установка, обновление, откат.
const { ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { live, send } = require('./core');
const { getJson, download, hashFile } = require('./net');
const { prof, dir } = require('./profiles');

const CONTENT = {
  mod: { folder: 'mods', pattern: /\.jar$/i, ext: 'jar' },
  resourcepack: { folder: 'resourcepacks', pattern: /\.zip$/i, ext: 'zip' },
  shader: { folder: 'shaderpacks', pattern: /\.zip$/i, ext: 'zip' },
};
function contentTarget(pid, type) {
  const p = prof(pid), kind = Object.hasOwn(CONTENT, type) ? CONTENT[type] : null;
  if (!p) throw new Error('Сборка не найдена');
  if (!kind) throw new Error('Неизвестный тип содержимого');
  if (type === 'mod' && p.loader === 'vanilla') throw new Error('Для модов выберите сборку с загрузчиком');
  return { p, ...kind, root: path.join(dir(p), kind.folder) };
}
ipcMain.handle('mods:search', async (_, { q, cat, mc, loader, type = 'mod', sort = 'relevance', offset = 0 }) => {
  if (type !== 'modpack' && !Object.hasOwn(CONTENT, type)) throw new Error('Неизвестный тип содержимого');
  const f = [[`project_type:${type}`]];
  if (mc) f.push([`versions:${mc}`]);
  if (type === 'mod' && loader && loader !== 'vanilla') f.push(loader === 'quilt' ? ['categories:quilt', 'categories:fabric'] : [`categories:${loader}`]);
  if (cat) f.push([`categories:${cat}`]);
  const index = ['relevance', 'downloads', 'follows', 'updated', 'newest'].includes(sort) ? sort : 'relevance';
  const r = await getJson(`https://api.modrinth.com/v2/search?limit=20&offset=${Math.max(0, Number(offset) || 0)}&index=${index}&query=${encodeURIComponent(q || '')}&facets=${encodeURIComponent(JSON.stringify(f))}`);
  return { total: r.total_hits, hits: r.hits.map(h => ({ id: h.project_id, slug: h.slug, title: h.title, desc: h.description, icon: h.icon_url, downloads: h.downloads })) };
});
ipcMain.handle('content:list', (_, { pid, type } = {}) => {
  const { root, pattern } = contentTarget(pid, type);
  let files = []; try { files = fs.readdirSync(root); } catch {}
  return files.filter(file => pattern.test(file) && !file.startsWith('.osy-')).map(file => {
    let size = 0; try { size = fs.statSync(path.join(root, file)).size; } catch {}
    return { file, size };
  }).sort((a, b) => a.file.localeCompare(b.file));
});
ipcMain.handle('content:install', async (_, { pid, type, project } = {}) => {
  if (type === 'mod') throw new Error('Неизвестный тип содержимого');
  const { p, root, pattern } = contentTarget(pid, type);
  const versions = await getJson(`https://api.modrinth.com/v2/project/${encodeURIComponent(project)}/version?game_versions=${encodeURIComponent(JSON.stringify([p.mc]))}`);
  const file = versions[0]?.files?.find(x => x.primary) || versions[0]?.files?.[0];
  if (!file) throw new Error('Нет версии для этой сборки');
  const filename = path.basename(file.filename);
  if (!pattern.test(filename)) throw new Error('Modrinth вернул файл неподходящего формата');
  fs.mkdirSync(root, { recursive: true });
  const temp = path.join(root, `.osy-download-${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    await download(file.url, temp, filename);
    if (file.hashes?.sha1 && await hashFile(temp, 'sha1') !== file.hashes.sha1) throw new Error('Контрольная сумма файла не совпала');
    fs.rmSync(path.join(root, filename), { force: true });
    fs.renameSync(temp, path.join(root, filename));
  } finally { fs.rmSync(temp, { force: true }); }
  return filename;
});
ipcMain.handle('content:add', async (_, { pid, type, files } = {}) => {
  const { root, pattern, ext } = contentTarget(pid, type);
  let sources = Array.isArray(files) ? files.map(String) : null;
  if (!sources) {
    const r = await dialog.showOpenDialog(live.win, { filters: [{ name: ext.toUpperCase(), extensions: [ext] }], properties: ['openFile', 'multiSelections'] });
    if (r.canceled) return null;
    sources = r.filePaths;
  }
  fs.mkdirSync(root, { recursive: true });
  let added = 0, skipped = 0;
  for (const source of sources.slice(0, 200)) {
    const name = path.basename(source);
    try {
      if (!pattern.test(name) || !fs.statSync(source).isFile()) { skipped++; continue; }
      await fs.promises.copyFile(source, path.join(root, name), fs.constants.COPYFILE_EXCL);
      added++;
    } catch { skipped++; }
  }
  return { added, skipped };
});
ipcMain.handle('content:remove', async (_, { pid, type, file } = {}) => {
  const { root, pattern } = contentTarget(pid, type), name = path.basename(String(file || ''));
  if (type === 'mod' || !pattern.test(name)) throw new Error('Файл не найден');
  await shell.trashItem(path.join(root, name));
  return true;
});
ipcMain.handle('content:folder', async (_, { pid, type } = {}) => {
  const { root } = contentTarget(pid, type); fs.mkdirSync(root, { recursive: true });
  const error = await shell.openPath(root); if (error) throw new Error(error); return true;
});
ipcMain.handle('mods:featured', async (_, { mc, loader }) => {
  const projects = await getJson('https://api.modrinth.com/v2/user/NEXISGONE/projects');
  const loaders = loader === 'quilt' ? ['quilt', 'fabric'] : [loader];
  return projects.filter(p => p.project_type === 'mod').map(p => ({
    id: p.id, title: p.title, desc: p.description || '', icon: p.icon_url || '', author: 'NEXISGONE',
    compatible: p.game_versions?.includes(mc) && p.loaders?.some(l => loaders.includes(l)),
  }));
});
const modManifestPath = p => path.join(dir(p), 'mods', '.osy-mods.json');
function readModManifest(p) {
  try {
    const manifest = JSON.parse(fs.readFileSync(modManifestPath(p), 'utf8'));
    return manifest && typeof manifest === 'object' && !Array.isArray(manifest) ? manifest : {};
  } catch { return {}; }
}
function writeModManifest(p, manifest) {
  const target = modManifestPath(p);
  const temp = target + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(manifest, null, 2));
  fs.renameSync(temp, target);
}
async function compatibleModVersions(p, project) {
  const loaders = p.loader === 'quilt' ? ['quilt', 'fabric'] : [p.loader];
  return getJson(`https://api.modrinth.com/v2/project/${encodeURIComponent(project)}/version?game_versions=${encodeURIComponent(JSON.stringify([p.mc]))}&loaders=${encodeURIComponent(JSON.stringify(loaders))}`);
}
async function installModVersion(p, project, version, dependencyState = { visiting: new Set(), installed: new Set() }) {
  if (dependencyState.visiting.has(project)) return null;
  dependencyState.visiting.add(project);
  const manifestBeforeInstall = readModManifest(p);
  const modsDirectory = path.join(dir(p), 'mods');
  const installedVersions = new Map(Object.entries(manifestBeforeInstall).filter(([file, record]) => record.project && fs.existsSync(path.join(modsDirectory, path.basename(file)))).map(([, record]) => [record.project, record.versionId]));
  for (const dependency of version.dependencies || []) {
    if (dependency.dependency_type !== 'required') continue;
    let requiredVersion;
    if (dependency.version_id) {
      requiredVersion = await getJson(`https://api.modrinth.com/v2/version/${encodeURIComponent(dependency.version_id)}`);
      const loaders = p.loader === 'quilt' ? ['quilt', 'fabric'] : [p.loader];
      if (!requiredVersion.game_versions?.includes(p.mc) || !requiredVersion.loaders?.some(loader => loaders.includes(loader))) {
        throw new Error(`Обязательная зависимость ${dependency.project_id} не подходит для Minecraft ${p.mc} и ${p.loader}`);
      }
    }
    const dependencyProject = dependency.project_id || requiredVersion?.project_id;
    if (!dependencyProject) throw new Error('Modrinth вернул обязательную зависимость без идентификатора проекта');
    if (installedVersions.has(dependencyProject) && (!dependency.version_id || installedVersions.get(dependencyProject) === dependency.version_id)) continue;
    if (!requiredVersion) {
      const versions = await compatibleModVersions(p, dependencyProject);
      requiredVersion = versions[0];
    }
    if (!requiredVersion) throw new Error(`Не удалось найти обязательную зависимость мода: ${dependencyProject}`);
    send('progress', { pct: -1, text: `Устанавливаю обязательную зависимость ${dependencyProject}…` });
    await installModVersion(p, dependencyProject, requiredVersion, dependencyState);
    dependencyState.installed.add(dependencyProject);
    installedVersions.set(dependencyProject, requiredVersion.id);
  }
  dependencyState.visiting.delete(project);
  const modsDir = path.join(dir(p), 'mods');
  const file = version.files.find(f => f.primary) || version.files[0];
  if (!file || !file.url || !file.filename) throw new Error('У версии мода нет файла для установки');
  const filename = path.basename(file.filename);
  if (!filename.toLowerCase().endsWith('.jar')) throw new Error('Modrinth вернул файл не в формате JAR');
  fs.mkdirSync(modsDir, { recursive: true });
  const destination = path.join(modsDir, filename);
  const temp = path.join(modsDir, `.osy-download-${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    await download(file.url, temp);
    if (file.hashes?.sha1 && await hashFile(temp, 'sha1') !== file.hashes.sha1) throw new Error(`Контрольная сумма мода ${filename} не совпала`);
    const manifest = readModManifest(p);
    const previous = Object.entries(manifest).find(([oldFile, record]) => record.project === project && record.versionId && fs.existsSync(path.join(modsDir, path.basename(oldFile))));
    if (previous && previous[1].versionId !== version.id) {
      const historyDir = path.join(dir(p), '.osy-mod-history');
      fs.mkdirSync(historyDir, { recursive: true });
      const id = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const backupFile = `${id}.jar`;
      fs.copyFileSync(path.join(modsDir, path.basename(previous[0])), path.join(historyDir, backupFile));
      const historyPath = path.join(historyDir, 'history.json');
      let history = []; try { history = JSON.parse(fs.readFileSync(historyPath, 'utf8')); } catch {}
      history.unshift({ id, project, file: previous[0], backupFile, version: previous[1].version || 'unknown', versionId: previous[1].versionId, published: previous[1].published || '', updatedAt: new Date().toISOString() });
      for (const expired of history.splice(10)) if (expired.backupFile) fs.rmSync(path.join(historyDir, path.basename(expired.backupFile)), { force: true });
      fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
    }
    const oldFiles = Object.entries(manifest).filter(([oldFile, record]) => record.project === project && oldFile !== filename).map(([oldFile]) => oldFile);
    const old = destination + '.osy-old';
    if (fs.existsSync(destination)) fs.renameSync(destination, old);
    try { fs.renameSync(temp, destination); }
    catch (e) { if (fs.existsSync(old) && !fs.existsSync(destination)) fs.renameSync(old, destination); throw e; }
    fs.rmSync(old, { force: true });
    for (const oldFile of oldFiles) delete manifest[oldFile];
    manifest[filename] = { project, versionId: version.id, version: version.version_number, published: version.date_published, mc: p.mc, loader: p.loader, dependencies: (version.dependencies || []).filter(dep => dep.project_id && ['required', 'incompatible'].includes(dep.dependency_type)).map(dep => ({ project: dep.project_id, type: dep.dependency_type })) };
    writeModManifest(p, manifest);
    for (const oldFile of oldFiles) fs.rmSync(path.join(modsDir, path.basename(oldFile)), { force: true });
    return filename;
  } finally { fs.rmSync(temp, { force: true }); }
}
ipcMain.handle('mods:install', async (_, { pid, project }) => {
  const p = prof(pid);
  if (!p || p.loader === 'vanilla') throw new Error('Для модов выберите сборку с загрузчиком');
  try {
    const vs = await compatibleModVersions(p, project);
    if (!vs.length) throw new Error('Нет подходящей версии мода для этой сборки');
    return await installModVersion(p, project, vs[0]);
  } finally { send('progress', null); }
});
ipcMain.handle('mods:list', (_, pid) => {
  const p = prof(pid);
  if (!p) throw new Error('Сборка не найдена');
  const d = path.join(dir(p), 'mods');
  if (!fs.existsSync(d)) return [];
  const manifest = readModManifest(p);
  return fs.readdirSync(d).filter(f => /\.jar(\.disabled)?$/i.test(f)).map(file => {
    const disabled = /\.disabled$/i.test(file), key = disabled ? file.replace(/\.disabled$/i, '') : file;
    let size = 0; try { size = fs.statSync(path.join(d, file)).size; } catch {}
    return { ...(manifest[file] || manifest[key] || {}), file, disabled, size };
  }).sort((a, b) => a.file.localeCompare(b.file));
});
ipcMain.handle('mods:toggle', (_, { pid, file }) => {
  const p = prof(pid); if (!p) throw new Error('Сборка не найдена');
  const name = path.basename(file), md = path.join(dir(p), 'mods'), from = path.join(md, name);
  if (!fs.existsSync(from)) throw new Error('Файл мода не найден');
  const disabled = /\.disabled$/i.test(name), to = disabled ? name.replace(/\.disabled$/i, '') : name + '.disabled';
  fs.renameSync(from, path.join(md, to));
  const manifest = readModManifest(p), activeName = name.replace(/\.disabled$/i, '');
  const record = manifest[name] || manifest[activeName];
  if (record) {
    delete manifest[name];
    delete manifest[activeName];
    manifest[to] = record;
    writeModManifest(p, manifest);
  }
  return to;
});
ipcMain.handle('mods:updates', async (_, pid) => {
  const p = prof(pid);
  if (!p || p.loader === 'vanilla') return [];
  const modsDir = path.join(dir(p), 'mods');
  const manifest = readModManifest(p);
  const entries = Object.entries(manifest).filter(([file, m]) => fs.existsSync(path.join(modsDir, path.basename(file))) && m.project && m.versionId);
  return (await Promise.all(entries.map(async ([file, current]) => {
    try {
      const versions = await compatibleModVersions(p, current.project);
      if (!versions.length) return null;
      const currentIndex = versions.findIndex(v => v.id === current.versionId);
      const latest = versions[0];
      const isNewer = currentIndex > 0 || currentIndex < 0;
      return isNewer ? { file, project: current.project, versionId: latest.id, version: latest.version_number } : null;
    } catch { return null; }
  }))).filter(Boolean);
});
ipcMain.handle('mods:update', async (_, { pid, project, versionId }) => {
  const p = prof(pid);
  if (!p || p.loader === 'vanilla') throw new Error('Для обновления выберите сборку с загрузчиком');
  const manifest = readModManifest(p);
  if (!Object.values(manifest).some(m => m.project === project)) throw new Error('Этот мод не отслеживается лаунчером');
  const versions = await compatibleModVersions(p, project);
  const target = versions.find(v => v.id === versionId);
  if (!target) throw new Error('Обновление больше не подходит этой сборке');
  return installModVersion(p, project, target);
});
ipcMain.handle('mods:history', (_, { pid, project }) => {
  const p = prof(pid); if (!p) throw new Error('Сборка не найдена');
  try { return JSON.parse(fs.readFileSync(path.join(dir(p), '.osy-mod-history', 'history.json'), 'utf8')).filter(x => x.project === project); } catch { return []; }
});
ipcMain.handle('mods:rollback', (_, { pid, historyId }) => {
  const p = prof(pid); if (!p || !/^[\w-]{1,80}$/.test(String(historyId || ''))) throw new Error('Некорректная версия мода');
  const historyDir = path.join(dir(p), '.osy-mod-history'), historyPath = path.join(historyDir, 'history.json');
  const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
  const entry = history.find(x => x.id === historyId);
  if (!entry || !/^[\w.-]+\.jar$/i.test(entry.backupFile)) throw new Error('Версия для отката не найдена');
  const source = path.join(historyDir, entry.backupFile), modsDir = path.join(dir(p), 'mods');
  if (!fs.existsSync(source)) throw new Error('Файл прежней версии не найден');
  fs.mkdirSync(modsDir, { recursive: true });
  const manifest = readModManifest(p);
  const active = Object.entries(manifest).find(([file, record]) => record.project === entry.project && fs.existsSync(path.join(modsDir, path.basename(file))));
  if (active?.[1].versionId && active[1].versionId !== entry.versionId) {
    fs.mkdirSync(historyDir, { recursive: true });
    const id = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const backupFile = `${id}.jar`;
    fs.copyFileSync(path.join(modsDir, path.basename(active[0])), path.join(historyDir, backupFile));
    history.unshift({ id, project: entry.project, file: active[0], backupFile, version: active[1].version || 'unknown', versionId: active[1].versionId, published: active[1].published || '', updatedAt: new Date().toISOString() });
    for (const expired of history.splice(10)) if (expired.backupFile) fs.rmSync(path.join(historyDir, path.basename(expired.backupFile)), { force: true });
  }
  const destName = path.basename(entry.file), dest = path.join(modsDir, destName), temp = `${dest}.rollback`;
  const previous = `${dest}.rollback-old`;
  fs.rmSync(temp, { force: true });
  fs.rmSync(previous, { force: true });
  fs.copyFileSync(source, temp);
  const hadDestination = fs.existsSync(dest);
  try {
    if (hadDestination) fs.renameSync(dest, previous);
    fs.renameSync(temp, dest);
    const nextManifest = { ...manifest };
    for (const [file, record] of Object.entries(nextManifest)) if (record.project === entry.project) delete nextManifest[file];
    nextManifest[destName] = { project: entry.project, versionId: entry.versionId, version: entry.version, published: entry.published };
    fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
    writeModManifest(p, nextManifest);
    for (const [file, record] of Object.entries(manifest)) {
      if (record.project === entry.project && path.basename(file) !== destName) {
        try { fs.rmSync(path.join(modsDir, path.basename(file)), { force: true }); } catch {}
      }
    }
    try { fs.rmSync(previous, { force: true }); } catch {}
  } catch (error) {
    fs.rmSync(temp, { force: true });
    if (fs.existsSync(dest)) fs.rmSync(dest, { force: true });
    if (hadDestination && fs.existsSync(previous)) fs.renameSync(previous, dest);
    throw error;
  }
  return destName;
});
ipcMain.handle('mods:remove', (_, { pid, file }) => {
  const p = prof(pid);
  if (!p) throw new Error('Сборка не найдена');
  const safeFile = path.basename(file);
  fs.rmSync(path.join(dir(p), 'mods', safeFile), { force: true });
  const manifest = readModManifest(p);
  delete manifest[safeFile]; delete manifest[safeFile.replace(/\.disabled$/i, '')];
  writeModManifest(p, manifest);
});

module.exports = { readModManifest, writeModManifest };
