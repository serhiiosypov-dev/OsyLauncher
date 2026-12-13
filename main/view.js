// Пейзаж из мира игрока для главного экрана.
const { ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { cfg, VDIR, save, live } = require('./core');
const { prof, dir, pub } = require('./profiles');
const { loaderKey } = require('./loaders');
const { buildView, lastWorld, spotOf, COLS, ROWS } = require('./landscape');
const { applyEdits } = require('./worldedit');

// Где лежит последний показанный мир каждой сборки: туда игра в лаунчере возвращает постройки.
const shown = new Map();

function decode(png) {
  const image = nativeImage.createFromBuffer(png), { width, height } = image.getSize();
  if (!width || !height) return null;
  const data = image.toBitmap();
  for (let i = 0; i < data.length; i += 4) { const blue = data[i]; data[i] = data[i + 2]; data[i + 2] = blue; }
  return { width, height, data };
}
// Игра лежит под именем версии или под именем загрузчика.
function gameJars(p) {
  const names = [p.mc, cfg.loaders[loaderKey(p.mc, p.loader, p.loaderVersion)]];
  try { names.push(...fs.readdirSync(VDIR).filter(name => name.endsWith(`-${p.mc}`) || name.startsWith(`${p.mc}-`))); } catch {}
  const jars = [...new Set(names.filter(Boolean))].map(name => path.join(VDIR, name, `${name}.jar`));
  return jars.filter(file => { try { return fs.statSync(file).size > 1e6; } catch { return false; } }).slice(0, 2);
}
ipcMain.handle('world:view', async (_, { id, stamp } = {}) => {
  const p = prof(id);
  if (!p || p.cover || p.worldOff) return null;
  const folder = dir(p);
  // Мир, с которым что-то не так, просто не показываем.
  try {
    const view = await buildView(folder, { jars: gameJars(p), mods: path.join(folder, 'mods'), decode, stamp: String(stamp || '') });
    if (!view || view.same) return view;
    const { region, ...rest } = view;
    shown.set(p.id, { stamp: view.stamp, place: view.place, names: view.names, region, world: view.world });
    return rest;
  } catch { return null; }
});
// cells: [[столбец, строка, плитка]], плитка 0 — пусто. Пишем только в тот же мир, что был показан.
ipcMain.handle('world:edit', (_, { id, stamp, cells } = {}) => {
  const p = prof(id), seen = shown.get(id);
  if (!p || !seen || seen.stamp !== stamp || !Array.isArray(cells)) return { result: 'stale' };
  if (live.launchInProgress || (live.activeGamePresence.playing && live.activeGamePresence.id === id)) return { result: 'busy' };
  const folder = dir(p), now = lastWorld(folder);
  if (!now || now.stamp !== stamp) return { result: 'stale' };
  const edits = [];
  for (const cell of cells.slice(0, 20000)) {
    const [c, r, tile] = Array.isArray(cell) ? cell.map(Number) : [];
    if (![c, r, tile].every(Number.isInteger) || c < 0 || r < 0 || c >= COLS || r >= ROWS || tile < 0 || tile > seen.names.length) continue;
    const [x, y, z] = spotOf(seen.place, c, r), [name, props] = tile ? seen.names[tile - 1] : ['minecraft:air', {}];
    edits.push({ x, y, z, name, props });
  }
  // Копии файлов до правки: одна папка на каждый заход в игру, последние десять.
  const backups = path.join(folder, 'world-backups', seen.world.replace(/[<>:"/\\|?*]/g, '_'));
  const day = new Date(), name = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}_${String(day.getHours()).padStart(2, '0')}-${String(day.getMinutes()).padStart(2, '0')}`;
  try {
    const out = applyEdits(seen.region, edits, path.join(backups, name));
    try { const all = fs.readdirSync(backups).sort(); for (const old of all.slice(0, Math.max(0, all.length - 10))) fs.rmSync(path.join(backups, old), { recursive: true, force: true }); } catch {}
    return { result: 'ok', ...out, backups };
  } catch (e) { return { result: 'error', message: String(e.message || e) }; }
});
ipcMain.handle('profile:world', (_, { id, on } = {}) => {
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  if (on) delete p.worldOff; else p.worldOff = true;
  save(); return pub();
});

module.exports = { gameJars, decode };
