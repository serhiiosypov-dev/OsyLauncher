// Описание готовой сборки (modrinth.index.json): проверка и разбор. Без Electron.

// Откуда сборкам Modrinth разрешено брать файлы.
const HOSTS = new Set(['cdn.modrinth.com', 'github.com', 'raw.githubusercontent.com', 'gitlab.com']);
const LOADERS = { 'fabric-loader': 'fabric', 'quilt-loader': 'quilt', forge: 'forge', neoforge: 'neoforge' };

// Путь не должен выходить за папку сборки.
function safePath(value) {
  const name = String(value || '').replace(/\\/g, '/'), parts = name.split('/');
  const bad = !name || name.startsWith('/') || name.length > 400 || parts.some(part => !part || part === '.' || part === '..' || /[:<>|"?*\x00-\x1f]/.test(part) || /[. ]$/.test(part) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));
  if (bad) throw new Error('Архив содержит небезопасный путь');
  return name;
}
const safeLink = url => { try { const u = new URL(url); return u.protocol === 'https:' && HOSTS.has(u.hostname); } catch { return false; } };

function readPack(index) {
  if (!index || index.formatVersion !== 1 || index.game !== 'minecraft' || !Array.isArray(index.files)) throw new Error('Это не сборка Modrinth');
  const needs = index.dependencies || {}, mc = String(needs.minecraft || '');
  if (!/^[A-Za-z0-9._-]{1,30}$/.test(mc) || !/\d/.test(mc)) throw new Error('В архиве некорректные сведения о сборке');
  const key = Object.keys(LOADERS).find(name => needs[name]), loaderVersion = key ? String(needs[key]) : '';
  if (loaderVersion && !/^[A-Za-z0-9.+_-]{1,60}$/.test(loaderVersion)) throw new Error('В архиве некорректные сведения о сборке');
  if (index.files.length > 5000) throw new Error('Архив слишком большой или содержит слишком много файлов');
  const files = index.files.filter(f => f?.env?.client !== 'unsupported').map(f => {
    const link = (f.downloads || []).find(safeLink), sum = f.hashes || {};
    const check = /^[0-9a-f]{128}$/i.test(sum.sha512 || '') ? ['sha512', sum.sha512.toLowerCase()] : /^[0-9a-f]{40}$/i.test(sum.sha1 || '') ? ['sha1', sum.sha1.toLowerCase()] : null;
    if (!link || !check) throw new Error('Сборка просит скачать файл из непроверенного места');
    return { path: safePath(f.path), url: link, check, sha1: String(sum.sha1 || ''), size: Math.max(0, Number(f.fileSize) || 0) };
  });
  return { name: String(index.name || '').replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 48) || 'Сборка Modrinth', mc, loader: key ? LOADERS[key] : 'vanilla', loaderVersion, files };
}

module.exports = { readPack, safePath };