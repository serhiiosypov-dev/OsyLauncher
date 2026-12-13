const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { makeWorld, OWNER } = require('../world');
const { buildView, lastWorld } = require('../../main/landscape');
const { packed, readNbt } = require('../../main/nbt');

const temp = t => { const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'osy-')); t.after(() => fs.rmSync(folder, { recursive: true, force: true })); return folder; };
const view = folder => buildView(folder, { jars: [], decode: () => null });
const cell = (v, c, r) => r * v.cols + c;

for (const format of ['old', 'flat', 'new', 'next']) test(`мир формата ${format}`, async t => {
  const folder = temp(t); makeWorld(path.join(folder, 'saves', 'W'), format);
  const v = await view(folder);
  assert.equal(v.dim, 'overworld'); assert.equal(v.hour, 12);
  // Под ногами пол, вокруг комната, дальше стены дома.
  assert.equal(v.solid[cell(v, v.mid, v.feet)], 1);
  assert.equal(v.solid[cell(v, v.mid, v.feet - 1)], 0);
  assert.equal(v.solid[cell(v, v.mid - 5, v.feet - 1)] > 0, true);
});
test('повторный запрос не перечитывает мир', async t => {
  const folder = temp(t); makeWorld(path.join(folder, 'saves', 'W'), 'new');
  const { stamp } = await view(folder);
  assert.deepEqual(await buildView(folder, { jars: [], decode: () => null, stamp }), { same: true });
});
test('берётся последний мир', t => {
  const folder = temp(t);
  for (const name of ['a', 'b', 'c']) makeWorld(path.join(folder, 'saves', name), 'new');
  fs.utimesSync(path.join(folder, 'saves/b/level.dat'), new Date(), new Date(Date.now() + 60000));
  assert.equal(lastWorld(folder).name, 'b');
});
test('замурованная пещера не видна', async t => {
  const folder = temp(t); makeWorld(path.join(folder, 'saves', 'W'), 'new', { pos: [4.5, 40, .5], yaw: 0 });
  const v = await view(folder);
  // Пещера на 8–12 блоков ниже игрока.
  assert.equal(v.solid[cell(v, v.mid, v.feet - 1)], 0);
  assert.equal(v.solid[cell(v, v.mid, v.feet - 1 + 9)], 1);
});
test('в узком ходе смотрим вдоль него', async t => {
  const folder = temp(t); makeWorld(path.join(folder, 'saves', 'W'), 'new', { pos: [4.5, 40, .5], yaw: -90 });
  const v = await view(folder);
  for (const c of [-8, 8]) assert.equal(v.solid[cell(v, v.mid + c, v.feet - 1)], 0);
});
test('в мире с друзьями берётся хозяин', async t => {
  const folder = temp(t), root = makeWorld(path.join(folder, 'saves', 'W'), 'next'), data = path.join(root, 'players/data');
  const other = makeWorld(path.join(folder, 'other'), 'next', { pos: [40.5, 65, .5] });
  fs.copyFileSync(path.join(other, `players/data/${OWNER}.dat`), path.join(data, 'friend.dat'));
  fs.utimesSync(path.join(data, 'friend.dat'), new Date(), new Date(Date.now() + 60000));
  assert.equal(path.basename(lastWorld(folder).player, '.dat'), OWNER);
});
test('без миров пейзажа нет', async t => assert.equal(await view(temp(t)), null));
test('испорченный мир не роняет чтение', async t => {
  const folder = temp(t), root = makeWorld(path.join(folder, 'saves', 'W'), 'new');
  fs.writeFileSync(path.join(root, 'level.dat'), 'мусор');
  await assert.rejects(view(folder));
  assert.throws(() => readNbt(Buffer.from([10, 0, 0, 7, 0, 0, 127, 255, 255, 255])));
});
test('упакованные числа', () => {
  const b = Buffer.alloc(16); b.writeBigUInt64BE((21n << 60n) & 0xffffffffffffffffn | 5n, 0); b.writeBigUInt64BE(1n, 8);
  assert.equal(packed(b, 0, 4), 5); assert.equal(packed(b, 60, 5), 21);
});
// Запись построек из игры в лаунчере: меняются ровно нужные блоки, копия файла сохраняется.
const { applyEdits } = require('../../main/worldedit');
const { worldReader } = require('../../main/landscape');
for (const format of ['flat', 'new', 'next']) test(`запись в мир формата ${format}`, t => {
  const folder = temp(t), root = makeWorld(path.join(folder, 'W'), format);
  const region = path.join(root, format === 'next' ? 'dimensions/minecraft/overworld/region' : 'region'), backup = path.join(folder, 'copy');
  const before = worldReader(region), name = (w, x, y, z) => { const k = w.kinds[w.block(x, y, z)]; return k.bare + JSON.stringify(k.props); };
  const old = []; for (let x = -3; x < 4; x++) for (let y = 60; y < 72; y++) old.push([x, y, 0, name(before, x, y, 0)]);
  const edits = [{ x: 0, y: 65, z: 0, name: 'minecraft:oak_planks', props: {} }, { x: 1, y: 65, z: 0, name: 'minecraft:oak_stairs', props: { facing: 'east', half: 'bottom' } }, { x: 0, y: 64, z: 0, name: 'minecraft:air', props: {} }];
  assert.deepEqual(applyEdits(region, edits, backup), { done: 3, skipped: 0 });
  assert.ok(fs.readdirSync(backup).some(f => f.endsWith('.mca')));
  const after = worldReader(region);
  assert.equal(name(after, 0, 65, 0), 'oak_planks{}');
  assert.equal(name(after, 1, 65, 0), 'oak_stairs{"facing":"east","half":"bottom"}');
  assert.equal(name(after, 0, 64, 0), 'air{}');
  for (const [x, y, z, was] of old) if (!edits.some(e => e.x === x && e.y === y && e.z === z)) assert.equal(name(after, x, y, z), was, `${x},${y},${z}`);
});
