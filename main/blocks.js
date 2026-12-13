// Как выглядят блоки: берёт модели и текстуры из установленной игры и рисует блок сбоку, 16×16 точек. Без Electron.
const fs = require('fs');
const zlib = require('zlib');

// Архив игры или мода. Читаем только нужные файлы: по умолчанию то, из чего рисуются блоки.
const BLOCK_FILES = /^assets\/([\w.-]+)\/(blockstates|models|textures\/blocks?)\/.+\.(json|png)$/;
function openJar(file, only = BLOCK_FILES) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, tail = Buffer.alloc(Math.min(size, 66000));
    fs.readSync(fd, tail, 0, tail.length, size - tail.length);
    const end = tail.lastIndexOf(Buffer.from('504b0506', 'hex'));
    if (end < 0) throw new Error('ZIP');
    const length = tail.readUInt32LE(end + 12);
    if (length > size) throw new Error('ZIP');
    const list = Buffer.alloc(length), files = new Map(), spaces = new Set();
    fs.readSync(fd, list, 0, length, tail.readUInt32LE(end + 16));
    for (let at = 0; at + 46 <= length && list.readUInt32LE(at) === 0x02014b50;) {
      const name = list.readUInt16LE(at + 28), next = at + 46 + name + list.readUInt16LE(at + 30) + list.readUInt16LE(at + 32);
      const key = list.toString('utf8', at + 46, at + 46 + name), m = only.exec(key);
      if (m) { files.set(key, [list.readUInt16LE(at + 10), list.readUInt32LE(at + 20), list.readUInt32LE(at + 42)]); spaces.add(m[1]); }
      at = next;
    }
    return {
      spaces, has: key => files.has(key), keys: () => files.keys(),
      read(key) {
        const entry = files.get(key);
        if (!entry || entry[1] > 4e6) return null;
        const [way, bytes, at] = entry, fh = fs.openSync(file, 'r');
        try {
          const head = Buffer.alloc(30); fs.readSync(fh, head, 0, 30, at);
          const body = Buffer.alloc(bytes); fs.readSync(fh, body, 0, bytes, at + 30 + head.readUInt16LE(26) + head.readUInt16LE(28));
          return way ? zlib.inflateRawSync(body, { maxOutputLength: 16e6 }) : body;
        } catch { return null; } finally { fs.closeSync(fh); }
      },
    };
  } finally { fs.closeSync(fd); }
}

// Цвет травы и листвы в разных биомах.
const TINTS = [
  [/pale_garden/, '778272', '878d76'], [/badlands|mesa/, '90814d', '9e814d'], [/swamp/, '6a7039', '6a7039'], [/savanna|desert/, 'bfb755', 'aea42a'], [/jungle/, '59c93c', '30bb0b'],
  [/snow|frozen|ice|grove|peaks/, '80b497', '60a17b'], [/taiga/, '86b783', '68a464'], [/dark_forest/, '507a32', '59ae30'], [/birch/, '88bb67', '6ba941'], [/cherry/, 'b6db61', 'b6db61'],
  [/meadow/, '83bb6d', '63a948'], [/ocean|river|beach/, '8eb971', '71a74d'], [/forest/, '79c05a', '59ae30'],
];
const rgb = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
// Имена до версии 1.13.
const OLD = { grass_block: 'grass', short_grass: 'tall_grass', dirt_path: 'grass_path', cobweb: 'web', bricks: 'brick_block', stone_bricks: 'stonebrick', terracotta: 'hardened_clay' };
const GONE = /^(.*air|barrier|light|structure_void|moving_piston|end_portal|end_gateway|nether_portal|.*banner)$/;
const path = id => id.includes(':') ? id.split(':') : ['minecraft', id];
const DIRS = { north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };

// Игра 26-й версии пропускает обычные значения свойств, поэтому недостающие угадываем.
const USUAL = ['y', 'north', 'bottom', 'lower', 'straight', 'false', 'none', '0', 'foot', 'wall', 'normal', 'single', 'floor'];

// Точка поверх точки с учётом прозрачности.
function put(out, i, r, g, b, a) {
  if (a < 8) return;
  const t = a / 255, under = out[i + 3] / 255, whole = t + under * (1 - t);
  out[i] = Math.round((r * t + out[i] * under * (1 - t)) / whole);
  out[i + 1] = Math.round((g * t + out[i + 1] * under * (1 - t)) / whole);
  out[i + 2] = Math.round((b * t + out[i + 2] * under * (1 - t)) / whole);
  out[i + 3] = Math.round(whole * 255);
}
// Кусок текстуры uv ложится на прямоугольник x0..x1, y0..y1 (в шестнадцатых блока, y вниз).
function blit(out, img, uv, x0, y0, x1, y1, tint, roll) {
  const side = Math.min(img.width, img.height), k = side / 16, d = img.data, [tr, tg, tb] = tint || [255, 255, 255];
  const X0 = Math.max(0, Math.round(x0)), X1 = Math.min(16, Math.max(X0 + 1, Math.round(x1))), Y0 = Math.max(0, Math.round(y0)), Y1 = Math.min(16, Math.max(Y0 + 1, Math.round(y1)));
  const pick = v => Math.max(0, Math.min(side - 1, Math.floor(v * k)));
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    let u = (x + .5 - x0) / (x1 - x0 || 1), v = (y + .5 - y0) / (y1 - y0 || 1);
    if (roll) [u, v] = [v, 1 - u];
    const s = (pick(uv[1] + (uv[3] - uv[1]) * v) * img.width + pick(uv[0] + (uv[2] - uv[0]) * u)) * 4;
    put(out, (y * 16 + x) * 4, d[s] * tr / 255, d[s + 1] * tg / 255, d[s + 2] * tb / 255, d[s + 3]);
  }
}

// Полоска в две точки: в каждом столбце — верхний цвет текстуры.
function stripe(out, img, x0, y, x1, tint) {
  const side = Math.min(img.width, img.height), d = img.data, [tr, tg, tb] = tint || [255, 255, 255];
  for (let x = Math.round(x0); x < Math.round(x1); x++) {
    const column = Math.floor(x * side / 16);
    for (let row = 0; row < side; row++) {
      const s = (row * img.width + column) * 4;
      if (d[s + 3] < 128) continue;
      for (let k = 0; k < 2; k++) if (y + k < 16) put(out, ((y + k) * 16 + x) * 4, d[s] * tr / 255, d[s + 1] * tg / 255, d[s + 2] * tb / 255, 255);
      break;
    }
  }
}

// jars() — архивы по старшинству; decode(png) → { width, height, data: RGBA }.
function makeArt(jars, decode, biome = '') {
  const read = key => { for (const jar of jars()) if (jar.has(key)) return jar.read(key); return null; };
  const json = key => { try { return JSON.parse(read(key).toString('utf8')); } catch { return null; } };
  const cache = make => { const map = new Map(); return key => { if (!map.has(key)) map.set(key, make(key)); return map.get(key); }; };
  const image = cache(id => { const [space, name] = path(id); try { const data = read(`assets/${space}/textures/${name}.png`); return data && decode(data); } catch { return null; } });
  const part = cache(id => { const [space, name] = path(id); return json(`assets/${space}/models/${name}.json`) || (name.startsWith('block/') ? null : json(`assets/${space}/models/block/${name}.json`)); });
  const state = cache(id => { const [space, name] = path(id); return json(`assets/${space}/blockstates/${name}.json`) || (OLD[name] ? json(`assets/${space}/blockstates/${OLD[name]}.json`) : null); });
  const model = cache(id => {
    const textures = {}; let elements = null;
    for (let step = 0, at = id; at && step < 12; step++) {
      const m = part(at); if (!m) break;
      for (const [k, v] of Object.entries(m.textures || {})) textures[k] ??= typeof v === 'string' ? v : v?.sprite;
      elements ||= m.elements; at = m.parent;
    }
    return { textures, elements };
  });
  const texture = (textures, ref) => { for (let i = 0; i < 8 && typeof ref === 'string'; i++) { if (!ref.startsWith('#')) return image(ref); ref = textures[ref.slice(1)]; } return null; };
  const fits = (key, props) => !key || key === 'normal' || key.split(',').every(x => { const [k, v] = x.split('='); return String(props[k]) === v; });
  const when = (w, props) => !w || (w.OR ? w.OR.some(x => when(x, props)) : w.AND ? w.AND.every(x => when(x, props)) : Object.entries(w).every(([k, v]) => String(v).split('|').some(x => props[k] === undefined ? USUAL.includes(x) || x === '1' : x === String(props[k]))));
  const one = v => Array.isArray(v) ? v[0] : v;
  function best(keys, props) {
    let pick, top = -1;
    for (const key of keys) {
      if (fits(key, props)) return key;
      let score = 1;
      for (const x of key.split(',')) { const [k, v] = x.split('='); if (props[k] === undefined) score += USUAL.includes(v) ? 1 : 0; else if (String(props[k]) !== v) score = -1e3; }
      if (score > top) { top = score; pick = key; }
    }
    return pick ?? keys[0];
  }
  function parts(id, props) {
    const s = state(id); if (!s) return [];
    if (s.variants) { const keys = Object.keys(s.variants), key = best(keys, props); return key === undefined ? [] : [one(s.variants[key])]; }
    return (s.multipart || []).filter(x => when(x.when, props)).map(x => one(x.apply));
  }
  const [, grass, leaf] = TINTS.find(([r]) => r.test(biome)) || [0, '91bd59', '77ab2f'];
  const tintOf = name => rgb(/spruce_leaves/.test(name) ? '619961' : /birch_leaves/.test(name) ? '80a755' : /water|bubble/.test(name) ? '3f76e4' : /redstone/.test(name) ? 'd02010' : /lily_pad/.test(name) ? '208030' : /leaf_litter/.test(name) ? 'a0724a' : /leaves|vine/.test(name) ? leaf : grass);

  // turn — на сколько четвертей повёрнут мир; на картинке видна южная сторона.
  function render(id, props, turn) {
    const out = new Uint8Array(1024), [, name] = path(id), full = [0, 0, 16, 16];
    if (GONE.test(name)) return out;
    const faces = [], flat = [], list = parts(id, props);
    let particle = null, shapes = 0;
    for (const v of list) {
      const m = model(v?.model || ''); particle ||= texture(m.textures, '#particle');
      const rx = ((v.x || 0) / 90) & 3, ry = ((v.y || 0) / 90 + turn) & 3;
      const spin = ([x, y, z], c) => { for (let i = 0; i < rx; i++) [y, z] = [z, c - y]; for (let i = 0; i < ry; i++) [x, z] = [c - z, x]; return [x, y, z]; };
      for (const e of m.elements || []) {
        shapes++;
        if (!Array.isArray(e.from) || !Array.isArray(e.to)) continue;
        const f = e.from, t = e.to, a = spin(f, 16), b = spin(t, 16), box = [0, 1, 2].map(i => [Math.min(a[i], b[i]), Math.max(a[i], b[i])]);
        for (const [side, face] of Object.entries(e.faces || {})) {
          const seen = DIRS[side] && spin(DIRS[side], 0);
          // Плоское (листья на земле, рельсы, ковёр) сбоку видно тонкой полоской.
          if (seen?.[1] === 1 && box[1][1] < 4) flat.push({ img: texture(m.textures, face.texture), box, tint: face.tintindex >= 0 });
          if (seen?.[2] !== 1) continue;
          const uv = face.uv || (side === 'up' || side === 'down' ? [f[0], f[2], t[0], t[2]] : side === 'east' || side === 'west' ? [f[2], 16 - t[1], t[2], 16 - f[1]] : [f[0], 16 - t[1], t[0], 16 - f[1]]);
          faces.push({ z: box[2][1], img: texture(m.textures, face.texture), uv, x0: box[0][0], x1: box[0][1], y0: 16 - box[1][1], y1: 16 - box[1][0], tint: face.tintindex >= 0, roll: (rx & 1) && (side === 'east' || side === 'west') });
        }
      }
    }
    faces.sort((a, b) => a.z - b.z);
    for (const f of faces) if (f.img) blit(out, f.img, f.uv, f.x0, f.y0, f.x1, f.y1, f.tint ? tintOf(name) : null, f.roll);
    if (!faces.length) for (const f of flat) if (f.img) stripe(out, f.img, f.box[0][0], Math.max(0, 15 - Math.round(f.box[1][1])), f.box[0][1], f.tint ? tintOf(name) : null);
    // Густая крона: просветы между листьями тёмные, а не дырявые.
    if (/leaves/.test(name)) {
      let n = 0; const sum = [0, 0, 0];
      for (let i = 0; i < 1024; i += 4) if (out[i + 3] > 200) { n++; for (let k = 0; k < 3; k++) sum[k] += out[i + k]; }
      if (n) for (let i = 0; i < 1024; i += 4) if (out[i + 3] <= 200) out.set([...sum.map(v => v / n * .55), 255], i);
    }
    // Сундуки, таблички, головы игра рисует отдельно; здесь это простая коробка.
    if (!shapes && particle && !/^(water|lava|bubble_column)$/.test(name)) {
      const [x0, y0, x1, y1] = /chest|barrel/.test(name) ? [1, 2, 15, 16] : /sign/.test(name) ? [1, 2, 15, 10] : /skull|head/.test(name) ? [4, 8, 12, 16] : /_bed$/.test(name) ? [0, 7, 16, 16] : /pot$/.test(name) ? [2, 1, 14, 16] : full;
      blit(out, particle, full, x0, y0, x1, y1);
      if (/chest/.test(name)) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * 16 + x) * 4, edge = x === x0 || x === x1 - 1 || y === y0 || y === y1 - 1 || y === 6;
        if ((x === 7 || x === 8) && y > 4 && y < 9) out.set([196, 196, 190], i); else if (edge) for (let k = 0; k < 3; k++) out[i + k] *= .42;
      }
    }
    const wet = /^(water|bubble_column|kelp|kelp_plant|seagrass|tall_seagrass)$/.test(name) || props.waterlogged === 'true', lava = name === 'lava';
    if (wet || lava) {
      const still = `block/${lava ? 'lava' : 'water'}_still`, img = image(still) || image(still.replace('block/', 'blocks/'));
      // В старых версиях вода уже синяя, в новых её красит игра.
      const gray = img && Math.abs(img.data[0] - img.data[2]) < 24;
      if (img) blit(out, img, full, 0, 0, 16, 16, wet && gray ? tintOf('water') : null);
      else for (let i = 0; i < 1024; i += 4) put(out, i, ...(lava ? [216, 96, 24, 255] : [63, 100, 200, 170]));
    }
    if (out.some((v, i) => i % 4 === 3 && v)) return out;
    if (particle && !shapes) blit(out, particle, full, 0, 0, 16, 16);
    else if (!list.length && !state(id)) {
      // Блок, о котором ничего не известно: ровный цвет, у каждого свой.
      let h = 7; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
      for (let i = 0; i < 256; i++) { const s = 1 - (Math.imul(i + 1, 2654435761) >>> 28) / 15 * .18; put(out, i * 4, (90 + h % 70) * s, (80 + (h >> 8) % 70) * s, (70 + (h >> 16) % 70) * s, 255); }
    }
    return out;
  }
  return { render };
}

module.exports = { openJar, makeArt };
