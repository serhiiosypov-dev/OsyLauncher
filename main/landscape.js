// Пейзаж из мира игрока: вырезает кусок мира вокруг места, где игрок вышел из игры.
// Смотрим в ту же сторону, что и он: игрок стоит в «передней» плоскости, за ней виден мир в глубину.
// Здесь мир только читается, картинка остаётся на этом компьютере. Без Electron.
const fs = require('fs');
const path = require('path');
const { readNbtFile, readChunk, packed } = require('./nbt');
const { openJar, makeArt } = require('./blocks');

// Окно: 97×64 блока, игрок стоит в столбце MID, его ноги — в строке FEET - 1.
const COLS = 97, ROWS = 64, MID = 48, FEET = 40, DEPTH = 28, LAYERS = 3;
const pause = () => new Promise(resolve => setImmediate(resolve));
const mtime = file => { try { return fs.statSync(file).mtimeMs; } catch { return 0; } };
const list = folder => { try { return fs.readdirSync(folder); } catch { return []; } };

// Последний мир сборки и место, где в нём стоит игрок.
function lastWorld(instance) {
  const saves = path.join(instance, 'saves');
  const found = list(saves).map(name => ({ name, root: path.join(saves, name), at: mtime(path.join(saves, name, 'level.dat')) })).filter(w => w.at).sort((a, b) => b.at - a.at)[0];
  if (!found) return null;
  // С 26-й версии игрок хранится в players/data, раньше — внутри level.dat.
  // Если в мир заходили друзья, файлов несколько: нужен хозяин мира.
  let owner = '';
  try { owner = readNbtFile(path.join(found.root, 'level.dat')).Data.singleplayer_uuid?.toString('hex') || ''; } catch {}
  const mine = file => owner && path.basename(file, '.dat').replaceAll('-', '') === owner ? 1 : 0;
  const player = ['players/data', 'playerdata'].map(folder => list(path.join(found.root, folder)).filter(f => f.endsWith('.dat')).map(f => path.join(found.root, folder, f)).sort((a, b) => mine(b) - mine(a) || mtime(b) - mtime(a))[0]).find(Boolean) || '';
  return { ...found, player, stamp: `${found.name}|${found.at}|${mtime(player)}` };
}
function whereIs(world) {
  const level = readNbtFile(path.join(world.root, 'level.dat')).Data;
  const me = level.Player || (world.player && readNbtFile(world.player));
  if (!me || !Array.isArray(me.Pos) || me.Pos.length < 3) return null;
  const numbered = { 0: 'overworld', '-1': 'the_nether', 1: 'the_end' }, raw = String(me.Dimension ?? 0), dim = numbered[raw] || raw;
  const [space, name] = dim.includes(':') ? dim.split(':') : ['minecraft', dim];
  if (!/^[\w.-]+$/.test(space) || !/^[\w./-]+$/.test(name) || name.includes('..')) return null;
  const old = { the_nether: 'DIM-1/region', the_end: 'DIM1/region', overworld: 'region' }[name];
  const region = [path.join(world.root, 'dimensions', space, name, 'region'), old && path.join(world.root, old)].find(folder => folder && list(folder).length);
  if (!region) return null;
  let ticks = level.DayTime;
  if (ticks === undefined) try { ticks = readNbtFile(path.join(world.root, 'data/minecraft/world_clocks.dat')).data['minecraft:overworld'].total_ticks; } catch {}
  return { pos: me.Pos.map(Number), yaw: Number(me.Rotation?.[0]) || 0, dim: name, region, hour: Number.isFinite(ticks) ? (ticks / 1000 + 6) % 24 : null };
}

// Миры до 1.13 хранят номера блоков вместо имён.
const LEGACY = Object.fromEntries('1 stone,2 grass_block,3 dirt,4 cobblestone,5 oak_planks,6 oak_sapling,7 bedrock,8 water,9 water,10 lava,11 lava,12 sand,13 gravel,14 gold_ore,15 iron_ore,16 coal_ore,17 oak_log,18 oak_leaves,19 sponge,20 glass,21 lapis_ore,22 lapis_block,23 dispenser,24 sandstone,25 noteblock,26 bed,27 golden_rail,28 detector_rail,30 web,31 tall_grass,32 dead_bush,35 white_wool,37 dandelion,38 poppy,39 brown_mushroom,40 red_mushroom,41 gold_block,42 iron_block,43 stone_double_slab,44 stone_slab,45 brick_block,46 tnt,47 bookshelf,48 mossy_cobblestone,49 obsidian,50 torch,53 oak_stairs,54 chest,56 diamond_ore,57 diamond_block,58 crafting_table,59 wheat,60 farmland,61 furnace,62 lit_furnace,63 standing_sign,64 wooden_door,65 ladder,66 rail,67 stone_stairs,68 wall_sign,73 redstone_ore,78 snow_layer,79 ice,80 snow_block,81 cactus,82 clay,83 reeds,84 jukebox,85 fence,86 pumpkin,87 netherrack,88 soul_sand,89 glowstone,91 lit_pumpkin,95 white_stained_glass,97 stone_monster_egg,98 stonebrick,99 brown_mushroom_block,100 red_mushroom_block,101 iron_bars,102 glass_pane,103 melon_block,106 vine,107 fence_gate,108 brick_stairs,109 stone_brick_stairs,110 mycelium,111 waterlily,112 nether_brick,113 nether_brick_fence,114 nether_brick_stairs,121 end_stone,125 oak_double_slab,126 oak_slab,128 sandstone_stairs,129 emerald_ore,133 emerald_block,134 spruce_stairs,135 birch_stairs,136 jungle_stairs,139 cobblestone_wall,145 anvil,152 redstone_block,153 quartz_ore,155 quartz_block,159 white_stained_hardened_clay,160 white_stained_glass_pane,161 acacia_leaves,162 acacia_log,163 acacia_stairs,164 dark_oak_stairs,168 prismarine,169 sea_lantern,170 hay_block,172 hardened_clay,173 coal_block,174 packed_ice,175 double_fern,179 red_sandstone,198 end_rod,199 chorus_plant,201 purpur_block,206 end_bricks,208 grass_path,213 magma,251 white_concrete'.split(',').map(x => x.split(' ')));
const COLORS = 'white,orange,magenta,light_blue,yellow,lime,pink,gray,silver,cyan,purple,blue,brown,green,red,black'.split(',');
const WOODS = 'oak,spruce,birch,jungle,acacia,dark_oak'.split(',');
function legacyName(id, meta) {
  if (!id) return 'air';
  const name = LEGACY[id] || 'stone';
  if ([5, 125, 126].includes(id)) return name.replace('oak', WOODS[meta & 7] || 'oak');
  if (id === 17 || id === 18) return name.replace('oak', WOODS[meta & 3]);
  if (id === 161 || id === 162) return name.replace('acacia', WOODS[4 + (meta & 1)]);
  if ([35, 95, 159, 160, 251].includes(id)) return name.replace('white', COLORS[meta]);
  if (id === 1) return ['stone', 'granite', 'smooth_granite', 'diorite', 'smooth_diorite', 'andesite', 'smooth_andesite'][meta] || 'stone';
  return name;
}

// Сквозь это можно пройти, поэтому ногами на нём не стоят.
const SOFT = /(^|_)(air|water|lava|grass|fern|flower|sapling|tulip|dandelion|poppy|orchid|allium|bluet|daisy|cornflower|lily_pad|waterlily|rose|peony|lilac|bush|wheat|carrots|potatoes|beetroots|vines?|torch|rail|carpet|sign|banner|button|lever|pressure_plate|wire|repeater|comparator|kelp|seagrass|coral|coral_fan|fire|ladder|cobweb|web|litter|petals|roots|sprouts|dripleaf|cane|reeds|door|gate|snow|snow_layer|lichen|vein|column|pickle|fungus|skull|head|candle|lantern|chain|portal|eyeblossom|propagule|bed|bars|plant|blossom|moss)$|(red|brown)_mushroom$|(pumpkin|melon)_stem$|^(light|cocoa|scaffolding|cactus_flower)$/;
const kindOf = name => /leaves$|wart_block$|shroomlight/.test(name) ? 'leaf' : /(_log|_wood|_stem|_hyphae)$/.test(name) ? 'wood' : 'ground';

function worldReader(region) {
  const chunks = new Map(), ids = new Map(), kinds = [];
  const add = (name, props) => { const bare = name.replace(/^[\w.-]+:/, ''), air = /^(cave_|void_)?air$/.test(bare); kinds.push({ name, bare, props, air, solid: !air && !SOFT.test(bare), kind: kindOf(bare) }); return kinds.length - 1; };
  const intern = (name, props) => {
    const keys = Object.keys(props), key = keys.length ? `${name}|${keys.sort().map(k => `${k}=${props[k]}`)}` : name;
    if (!ids.has(key)) ids.set(key, add(name, props));
    return ids.get(key);
  };
  const AIR = intern('minecraft:air', {});
  function decode(section, spans) {
    const cells = new Uint16Array(4096);
    if (section.Blocks) {
      const half = (a, n) => a ? (a[n >> 1] >> (n & 1) * 4) & 15 : 0;
      for (let i = 0; i < 4096; i++) { const id = section.Blocks[i] | half(section.Add, i) << 8; cells[i] = id ? intern(`minecraft:${legacyName(id, half(section.Data, i))}`, {}) : AIR; }
      return cells;
    }
    // Вид записи менялся: {Name, Properties}, {id, properties} или просто имя.
    const palette = (section.block_states?.palette || section.Palette || []).map(e => {
      const x = e?.[''] ?? e;
      return typeof x === 'string' ? intern(x, {}) : intern(String(x?.Name || x?.id || 'minecraft:air'), x?.Properties || x?.properties || {});
    });
    const data = section.block_states?.data || section.BlockStates;
    if (palette.length < 2 || !data) return cells.fill(palette[0] ?? AIR);
    const bits = Math.max(4, Math.ceil(Math.log2(palette.length))), each = Math.floor(64 / bits);
    for (let i = 0; i < 4096; i++) cells[i] = palette[packed(data, spans ? i * bits : Math.floor(i / each) * 64 + i % each * bits, bits)] ?? AIR;
    return cells;
  }
  function chunk(cx, cz) {
    const key = `${cx},${cz}`;
    if (!chunks.has(key)) {
      const raw = readChunk(region, cx, cz), map = new Map();
      for (const s of raw?.sections || raw?.Level?.Sections || []) if (Number.isInteger(s.Y)) map.set(s.Y, s);
      chunks.set(key, map.size ? { map, spans: Number(raw.DataVersion) < 2529 } : null);
    }
    return chunks.get(key);
  }
  const at = (x, y, z) => ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
  return {
    kinds, add,
    // -1 — этот участок игра ещё не создавала.
    block(x, y, z) {
      const c = chunk(x >> 4, z >> 4); if (!c) return -1;
      const s = c.map.get(y >> 4); if (!s) return AIR;
      s.osy ||= decode(s, c.spans);
      return s.osy[at(x, y, z)];
    },
    // Свет неба и факелов в точке.
    light(x, y, z, sunny) {
      const s = chunk(x >> 4, z >> 4)?.map.get(y >> 4), i = at(x, y, z), half = a => a?.length === 2048 ? (a[i >> 1] >> (i & 1) * 4) & 15 : -1;
      const sky = half(s?.SkyLight), lamp = half(s?.BlockLight);
      return [sky >= 0 ? sky : sunny ? 15 : 0, Math.max(0, lamp)];
    },
    biome(x, y, z) { const b = chunk(x >> 4, z >> 4)?.map.get(y >> 4)?.biomes?.palette?.[0]; return String(b?.[''] ?? b ?? ''); },
  };
}

// Стороны: север, восток, юг, запад. Куда смотрим и что на экране справа.
const AHEAD = [[0, -1], [1, 0], [0, 1], [-1, 0]], RIGHT = [[1, 0], [0, 1], [-1, 0], [0, -1]];

// jars — архивы игры; mods — папка модов; decode — чтение PNG; stamp — отметка прошлой картинки.
async function buildView(instance, { jars, mods = '', decode, stamp = '' }) {
  const world = lastWorld(instance);
  if (!world) return null;
  if (stamp === world.stamp) return { same: true };
  const me = whereIs(world);
  if (!me) return null;
  const w = worldReader(me.region), [px, py0, pz] = me.pos.map(v => Math.floor(v + .01));
  const solid = id => id >= 0 && w.kinds[id].solid, hard = y => solid(w.block(px, y, pz));
  if (w.block(px, py0, pz) < 0) return null;
  // Игрок мог лететь или стоять на полублоке: ищем землю рядом.
  let py = py0;
  while (py > py0 - 14 && !hard(py - 1)) py--;
  if (!hard(py - 1)) py = py0;
  if (hard(py) && !hard(py + 1)) py++;
  const spot = (side, c, r, d) => [px + RIGHT[side][0] * (c - MID) + AHEAD[side][0] * d, py + FEET - 1 - r, pz + RIGHT[side][1] * (c - MID) + AHEAD[side][1] * d];

  // Куда смотрел игрок; в тесной шахте поворачиваемся вдоль хода, чтобы его было видно.
  const faced = ((Math.round(me.yaw / 90) + 2) % 4 + 4) % 4, room = [];
  for (const side of [faced, (faced + 1) % 4]) {
    const seen = new Set(), next = [[MID, FEET - 1]];
    while (next.length && seen.size < 70) {
      const [c, r] = next.pop(), key = c * 100 + r;
      if (seen.has(key) || Math.abs(c - MID) > 14 || Math.abs(r - FEET) > 9 || solid(w.block(...spot(side, c, r, 0)))) continue;
      seen.add(key); next.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
    }
    room.push(seen.size); await pause();
  }
  const side = room[1] > room[0] * 1.6 ? (faced + 1) % 4 : faced, turn = [0, 3, 2, 1][side];

  const size = COLS * ROWS, front = new Int32Array(size), open = new Uint8Array(size), sunny = new Uint8Array(size);
  for (let c = 0; c < COLS; c++) {
    let roof = false;
    for (let up = 1; up < 48 && !roof; up++) roof = solid(w.block(...spot(side, c, -up, 0)));
    for (let r = 0; r < ROWS; r++) {
      const i = r * COLS + c;
      front[i] = w.block(...spot(side, c, r, 0));
      if (solid(front[i])) roof = true;
      sunny[i] = roof ? 0 : 1;
    }
    if (c % 16 === 0) await pause();
  }
  // Видно только то, куда от игрока или с неба есть ход: скрытые пещеры и руда остаются тайной.
  const nether = me.dim === 'the_nether', queue = [(FEET - 1) * COLS + MID];
  if (!nether) sunny.forEach((v, i) => { if (v) queue.push(i); });
  while (queue.length) {
    const i = queue.pop(); if (open[i] || solid(front[i])) continue;
    open[i] = 1;
    const c = i % COLS; if (c) queue.push(i - 1); if (c < COLS - 1) queue.push(i + 1); if (i >= COLS) queue.push(i - COLS); if (i < size - COLS) queue.push(i + COLS);
  }
  const near = i => { const c = i % COLS, r = (i - c) / COLS; for (let y = Math.max(0, r - 1); y <= Math.min(ROWS - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(COLS - 1, c + 1); x++) if (open[y * COLS + x]) return true; return false; };

  // ---------- картинки блоков ----------
  const opened = jars.map(file => { try { return openJar(file); } catch { return null; } }).filter(Boolean);
  const known = new Set(opened.flatMap(jar => [...jar.spaces]));
  let modsRead = false;
  const need = space => {
    if (known.has(space) || modsRead) return;
    modsRead = true;
    for (const f of list(mods).filter(f => f.endsWith('.jar')).slice(0, 500)) try { const jar = openJar(path.join(mods, f)); if (jar.spaces.size) opened.push(jar); } catch {}
  };
  const art = makeArt(() => opened, decode, w.biome(px, py, pz));
  const tiles = [], tileOf = new Map(), wholeTile = [], names = [];
  const tile = id => {
    if (id < 0 || w.kinds[id].air) return 0;
    if (!tileOf.has(id)) {
      const { name, props } = w.kinds[id];
      need(name.split(':')[0]);
      const pixels = art.render(name, props, turn);
      let some = false, every = true;
      for (let i = 3; i < 1024; i += 4) { if (pixels[i]) some = true; if (pixels[i] < 255) every = false; }
      if (some) { tiles.push(pixels); wholeTile[tiles.length] = every; names.push([name, props]); }
      tileOf.set(id, some ? tiles.length : 0);
    }
    return tileOf.get(id);
  };
  const filler = new Map();
  const fill = y => {
    const name = nether ? 'minecraft:netherrack' : me.dim === 'the_end' ? 'minecraft:end_stone' : y < 0 ? 'minecraft:deepslate' : 'minecraft:stone';
    if (!filler.has(name)) filler.set(name, w.add(name, {}));
    return filler.get(name);
  };
  const SECRET = /_ore$|ancient_debris|spawner|chest|vault|raw_.*_block/;

  const out = { front: new Uint16Array(size), solid: new Uint8Array(size), back: new Uint16Array(size * LAYERS), depth: new Uint8Array(size * LAYERS), backLight: new Uint8Array(size * LAYERS), frontLight: new Uint8Array(size), sky: new Uint8Array(size) };
  const lightAt = (c, r, d, bright) => { const [a, b] = w.light(...spot(side, c, r, d), bright); return a << 4 | b; };
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const i = r * COLS + c; let id = front[i];
      if (id >= 0 && !near(i) && (!solid(id) || SECRET.test(w.kinds[id].bare))) id = fill(spot(side, c, r, 0)[1]);
      out.front[i] = tile(id);
      if (solid(id)) out.solid[i] = { ground: 1, wood: 2, leaf: 3 }[w.kinds[id].kind];
      if (open[i]) out.frontLight[i] = lightAt(c, r, 0, sunny[i]);
      // Взгляд в глубину: прозрачное пропускает, первый сплошной блок останавливает.
      let n = 0, stopped = false, last = out.frontLight[i], bright = !!sunny[i];
      for (let d = 1; d <= DEPTH && !stopped; d++) {
        const deep = w.block(...spot(side, c, r, d));
        if (deep < 0) break;
        const t = tile(deep), at = i * LAYERS + n;
        if (t && (n < LAYERS - 1 || wholeTile[t])) { out.back[at] = t; out.depth[at] = d; out.backLight[at] = last; n++; }
        if (wholeTile[t]) stopped = true; else { last = lightAt(c, r, d, bright); bright = (last >> 4) > 7; }
      }
      out.sky[i] = nether || me.dim === 'the_end' || !stopped && (last >> 4) > 3 ? 1 : 0;
    }
    if (c % 6 === 0) await pause();
  }
  // Возле самого игрока всегда хоть немного видно.
  for (let i = 0; i < size; i++) if (open[i]) {
    const c = i % COLS, glow = Math.max(0, Math.round(11 - Math.hypot(c - MID, (i - c) / COLS - FEET + 1)));
    out.frontLight[i] = (out.frontLight[i] & 240) | Math.max(out.frontLight[i] & 15, glow);
  }
  // В толще земли свет быстро гаснет.
  let lit = Uint8Array.from(open);
  for (let step = 0; step < 10; step++) {
    const more = lit.slice(), loss = step ? 2 : 1;
    for (let i = 0; i < size; i++) if (!lit[i]) {
      const c = i % COLS; let a = 0, b = 0;
      for (const j of [c ? i - 1 : -1, c < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS]) if (j >= 0 && j < size && lit[j]) { a = Math.max(a, out.frontLight[j] >> 4); b = Math.max(b, out.frontLight[j] & 15); }
      if (a || b) { out.frontLight[i] = Math.max(0, a - loss) << 4 | Math.max(0, b - loss); more[i] = 1; }
    }
    lit = more;
  }
  const pixels = new Uint8Array(tiles.length * 1024);
  tiles.forEach((t, i) => pixels.set(t, i * 1024));
  // place и region нужны, чтобы вернуть постройки из игры в лаунчере в этот мир (main/worldedit.js).
  return { stamp: world.stamp, world: world.name, dim: me.dim, hour: me.hour, cols: COLS, rows: ROWS, mid: MID, feet: FEET, layers: LAYERS, deep: DEPTH, tiles: pixels, names, place: { px, py, pz, side }, region: me.region, ...out };
}

module.exports = { buildView, lastWorld, worldReader, spotOf: (place, c, r) => [place.px + RIGHT[place.side][0] * (c - MID), place.py + FEET - 1 - r, place.pz + RIGHT[place.side][1] * (c - MID)], COLS, ROWS };
