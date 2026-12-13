// Строит маленький мир Minecraft для проверок: холм, дом и шахта под ним.
// Форматы: 'old' (до 1.13), 'flat' (1.16–1.17), 'new' (1.18–1.21), 'next' (26.x).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const T = { byte: v => [1, v], int: v => [3, v], long: v => [4, v], float: v => [5, v], double: v => [6, v], bytes: v => [7, v], text: v => [8, v], list: (type, v) => [9, v, type], tag: v => [10, v], longs: v => [12, v] };
const OWNER = '3f1b6c1e-8d1c-3a5a-9a1c-111122223333';
const num = (size, method, v) => { const b = Buffer.alloc(size); b[method](v); return b; };
const text = v => { const b = Buffer.from(v); return Buffer.concat([num(2, 'writeUInt16BE', b.length), b]); };
function body([type, v, inner]) {
  switch (type) {
    case 1: return num(1, 'writeInt8', v);
    case 3: return num(4, 'writeInt32BE', v);
    case 4: return num(8, 'writeBigInt64BE', BigInt(v));
    case 5: return num(4, 'writeFloatBE', v);
    case 6: return num(8, 'writeDoubleBE', v);
    case 7: return Buffer.concat([num(4, 'writeInt32BE', v.length), Buffer.from(v)]);
    case 8: return text(v);
    case 9: return Buffer.concat([Buffer.from([v.length ? inner : 0]), num(4, 'writeInt32BE', v.length), ...v.map(x => body([inner, x]))]);
    case 10: return Buffer.concat([...Object.entries(v).map(([k, x]) => Buffer.concat([Buffer.from([x[0]]), text(k), body(x)])), Buffer.from([0])]);
    case 11: return Buffer.concat([num(4, 'writeInt32BE', v.length / 4), v]);
    case 12: return Buffer.concat([num(4, 'writeInt32BE', v.length), ...v.map(x => num(8, 'writeBigUInt64BE', x))]);
  }
}
const nbt = v => Buffer.concat([Buffer.from([10, 0, 0]), body(T.tag(v))]);

// Что стоит в точке. Земля на высоте 64, дом у x=0, шахта на высоте 40.
function blockAt(x, y, z) {
  const B = (name, props) => [name, props];
  if (y >= 64 && y <= 69 && Math.abs(x) <= 5 && z >= -4 && z <= 4) {
    const wall = Math.abs(x) === 5 || Math.abs(z) === 4;
    if (y === 69) return B('oak_planks');
    if (y === 64) return B('cobblestone');
    if (x === 5 && z === 0 && y < 67) return B('oak_door', { half: y === 65 ? 'lower' : 'upper', facing: 'east', hinge: 'left', open: 'false' });
    if (wall) return y === 67 && x % 3 === 0 ? B('glass') : B(Math.abs(x) === 5 && Math.abs(z) === 4 ? 'oak_log' : 'oak_planks', Math.abs(x) === 5 && Math.abs(z) === 4 ? { axis: 'y' } : undefined);
    if (y === 65 && x === -3 && z === -2) return B('chest', { facing: 'south' });
    if (y === 65 && x === -2 && z === -2) return B('crafting_table');
    if (y === 65 && x === 2 && z === -2) return B('oak_stairs', { facing: 'west', half: 'bottom', shape: 'straight' });
    if (y === 66 && x === 0 && z === -3) return B('wall_torch', { facing: 'south' });
    return B('air');
  }
  if (y === 70 && Math.abs(x) <= 6 && Math.abs(z) <= 5) return B('oak_slab', { type: 'bottom' });
  // Шахта: ход вдоль x, крепь, рельсы, руда в стенах; рядом замурованная пещера.
  if (z >= -1 && z <= 0 && y >= 40 && y <= 42 && x >= -20 && x <= 25) {
    if (y === 42 && x % 5 === 0) return B('oak_planks');
    if (x % 5 === 0 && z === -1) return B('oak_fence');
    if (y === 40 && z === 0) return B('rail', { shape: 'east_west' });
    return B('air');
  }
  if (y >= 28 && y <= 33 && x >= -8 && x <= 8 && Math.abs(z) < 4) return B('air');
  if (y < 0) return B('bedrock');
  if (y < 60) return (x * 7 + y * 13 + z * 5) % 11 === 0 ? B('iron_ore') : B('stone');
  if (y < 64) return B('dirt');
  if (y === 64) return B('grass_block', { snowy: 'false' });
  return B('air');
}
const litSky = (x, y, z) => y > 70 || y > 64 && !(Math.abs(x) <= 6 && Math.abs(z) <= 5) ? 15 : 0;
const litTorch = (x, y, z) => y >= 64 && y < 70 ? Math.max(0, 14 - Math.abs(x) - Math.abs(y - 66) - Math.abs(z + 3)) : y >= 40 && y <= 42 ? Math.max(0, 12 - Math.abs(x - 6)) : 0;

function chunk(format, cx, cz) {
  const sections = [];
  for (let sy = 0; sy < 6; sy++) {
    const names = new Map(), cells = [], sky = new Uint8Array(2048), lamp = new Uint8Array(2048);
    for (let i = 0; i < 4096; i++) {
      const x = cx * 16 + (i & 15), z = cz * 16 + ((i >> 4) & 15), y = sy * 16 + (i >> 8), b = blockAt(x, y, z), key = JSON.stringify(b);
      if (!names.has(key)) names.set(key, b);
      cells.push(key); sky[i >> 1] |= litSky(x, y, z) << (i & 1) * 4; lamp[i >> 1] |= litTorch(x, y, z) << (i & 1) * 4;
    }
    const light = { SkyLight: T.bytes(sky), BlockLight: T.bytes(lamp) };
    if (format === 'old') {
      const ids = { air: 0, stone: 1, grass_block: 2, dirt: 3, cobblestone: 4, oak_planks: 5, bedrock: 7, iron_ore: 15, oak_log: 17, glass: 20, oak_slab: 126, oak_stairs: 53, chest: 54, crafting_table: 58, oak_door: 64, rail: 66, wall_torch: 50, oak_fence: 85 };
      sections.push({ Y: T.byte(sy), Blocks: T.bytes(cells.map(k => ids[names.get(k)[0]])), Data: T.bytes(new Uint8Array(2048)), ...light });
      continue;
    }
    const keys = [...names.keys()], bits = Math.max(4, Math.ceil(Math.log2(keys.length))), each = Math.floor(64 / bits), words = new Array(Math.ceil(4096 / each)).fill(0n);
    cells.forEach((k, i) => { words[Math.floor(i / each)] |= BigInt(keys.indexOf(k)) << BigInt(i % each * bits); });
    const str = o => T.tag(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, T.text(v)])));
    const palette = keys.map(k => names.get(k)).map(([name, props]) => format === 'next'
      ? props ? { id: T.text('minecraft:' + name), properties: str(props) } : { '': T.text('minecraft:' + name) }
      : { Name: T.text('minecraft:' + name), ...(props ? { Properties: str(props) } : {}) });
    if (format === 'flat') sections.push({ Y: T.byte(sy), Palette: T.list(10, palette), BlockStates: T.longs(words), ...light });
    else sections.push({ Y: T.byte(sy), block_states: T.tag({ palette: T.list(10, palette), ...(keys.length > 1 ? { data: T.longs(words) } : {}) }), ...light });
  }
  const version = { old: 1343, flat: 2586, new: 3953, next: 5136 }[format], list = T.list(10, sections);
  return nbt(format === 'old' || format === 'flat' ? { DataVersion: T.int(version), Level: T.tag({ Sections: list }) } : { DataVersion: T.int(version), sections: list });
}

function makeWorld(folder, format, { pos = [0.5, 65, 0.5], yaw = 180, dim = 'overworld' } = {}) {
  const region = path.join(folder, format === 'next' ? `dimensions/minecraft/${dim}/region` : dim === 'the_nether' ? 'DIM-1/region' : 'region');
  fs.mkdirSync(region, { recursive: true });
  for (const rx of [-1, 0]) for (const rz of [-1, 0]) {
    const head = Buffer.alloc(8192), parts = []; let at = 2;
    for (let cx = rx ? -4 : 0; cx < (rx ? 0 : 4); cx++) for (let cz = rz ? -3 : 0; cz < (rz ? 0 : 3); cz++) {
      const data = zlib.deflateSync(chunk(format, cx, cz)), size = Math.ceil((data.length + 5) / 4096), part = Buffer.alloc(size * 4096);
      part.writeUInt32BE(data.length + 1, 0); part[4] = 2; data.copy(part, 5); parts.push(part);
      const slot = ((cz & 31) * 32 + (cx & 31)) * 4; head.writeUIntBE(at, slot, 3); head[slot + 3] = size; at += size;
    }
    fs.writeFileSync(path.join(region, `r.${rx}.${rz}.mca`), Buffer.concat([head, ...parts]));
  }
  const ids = { overworld: 0, the_nether: -1, the_end: 1 };
  const me = { Pos: T.list(6, pos), Rotation: T.list(5, [yaw, 0]), Dimension: format === 'old' ? T.int(ids[dim]) : T.text('minecraft:' + dim) };
  const level = { DayTime: T.long(6000), ...(format === 'next' ? { singleplayer_uuid: [11, Buffer.from(OWNER.replaceAll('-', ''), 'hex')] } : { Player: T.tag(me) }) };
  if (format === 'next') { fs.mkdirSync(path.join(folder, 'players/data'), { recursive: true }); fs.writeFileSync(path.join(folder, `players/data/${OWNER}.dat`), zlib.gzipSync(nbt(me))); }
  fs.writeFileSync(path.join(folder, 'level.dat'), zlib.gzipSync(nbt({ Data: T.tag(level) })));
  return folder;
}
module.exports = { makeWorld, OWNER };