// Запись построек из игры в лаунчере обратно в мир Minecraft.
// NBT читается «с типами», чтобы записать файл ровно таким, каким его ждёт игра.
// Перед первой правкой файла региона он копируется в резервную папку. Без Electron.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---------- NBT с типами ----------
// Узел: { t: тип, v: значение }. У списка ещё k — тип элементов; у составного v — [[имя, узел], ...].
function parse(buf) {
  let at = 0;
  const text = () => { const n = buf.readUInt16BE(at); at += 2 + n; return buf.toString('utf8', at - n, at); };
  const array = size => { const n = buf.readInt32BE(at); at += 4; if (n < 0 || at + n * size > buf.length) throw new Error('NBT'); const out = Buffer.from(buf.subarray(at, at + n * size)); at += n * size; return out; };
  const value = (t, depth) => {
    if (depth > 64) throw new Error('NBT');
    switch (t) {
      case 1: return { t, v: buf.readInt8(at++) };
      case 2: at += 2; return { t, v: buf.readInt16BE(at - 2) };
      case 3: at += 4; return { t, v: buf.readInt32BE(at - 4) };
      case 4: at += 8; return { t, v: buf.readBigInt64BE(at - 8) };
      case 5: at += 4; return { t, v: buf.readFloatBE(at - 4) };
      case 6: at += 8; return { t, v: buf.readDoubleBE(at - 8) };
      case 7: return { t, v: array(1) };
      case 8: return { t, v: text() };
      case 9: { const k = buf[at++], n = buf.readInt32BE(at); at += 4; const v = []; for (let i = 0; i < n; i++) v.push(value(k, depth + 1)); return { t, k, v }; }
      case 10: { const v = []; for (;;) { const k = buf[at++]; if (!k) return { t, v }; const name = text(); v.push([name, value(k, depth + 1)]); } }
      case 11: return { t, v: array(4) };
      case 12: return { t, v: array(8) };
      default: throw new Error('NBT');
    }
  };
  if (buf[at++] !== 10) throw new Error('NBT');
  const name = text();
  return { name, root: value(10, 0) };
}
function write({ name, root }) {
  const parts = [];
  const u8 = n => { const b = Buffer.alloc(1); b.writeUInt8(n); parts.push(b); };
  const text = s => { const b = Buffer.from(s, 'utf8'), h = Buffer.alloc(2); h.writeUInt16BE(b.length); parts.push(h, b); };
  const int = n => { const b = Buffer.alloc(4); b.writeInt32BE(n); parts.push(b); };
  const value = node => {
    const { t, v } = node, b = Buffer.alloc(8);
    switch (t) {
      case 1: b.writeInt8(v); parts.push(b.subarray(0, 1)); break;
      case 2: b.writeInt16BE(v); parts.push(b.subarray(0, 2)); break;
      case 3: b.writeInt32BE(v); parts.push(b.subarray(0, 4)); break;
      case 4: b.writeBigInt64BE(BigInt(v)); parts.push(b); break;
      case 5: b.writeFloatBE(v); parts.push(b.subarray(0, 4)); break;
      case 6: b.writeDoubleBE(v); parts.push(b); break;
      case 7: int(v.length); parts.push(v); break;
      case 8: text(v); break;
      case 9: u8(v.length ? node.k : node.k || 0); int(v.length); v.forEach(value); break;
      case 10: for (const [k, x] of v) { u8(x.t); text(k); value(x); } u8(0); break;
      case 11: int(v.length / 4); parts.push(v); break;
      case 12: int(v.length / 8); parts.push(v); break;
      default: throw new Error('NBT');
    }
  };
  u8(10); text(name); value(root);
  return Buffer.concat(parts);
}
const get = (node, name) => node?.t === 10 ? node.v.find(([k]) => k === name)?.[1] : undefined;
const put = (node, name, value) => { const i = node.v.findIndex(([k]) => k === name); if (i >= 0) node.v[i][1] = value; else node.v.push([name, value]); };
const drop = (node, name) => { node.v = node.v.filter(([k]) => k !== name); };
const str = v => ({ t: 8, v });

// ---------- блоки в секции ----------
const keyOf = (name, props) => `${name}|${Object.keys(props).sort().map(k => `${k}=${props[k]}`)}`;
function readEntry(node) {
  if (node.t === 8) return { name: node.v, props: {} };
  const bare = get(node, '');
  if (bare) return { name: bare.v, props: {} };
  const name = get(node, 'Name') || get(node, 'id'), props = get(node, 'Properties') || get(node, 'properties'), out = {};
  for (const [k, x] of props?.v || []) out[k] = String(x.v);
  return { name: name?.v || 'minecraft:air', props: out };
}
function packedGet(data, i, bits, spans) {
  const each = Math.floor(64 / bits), bit = spans ? i * bits : Math.floor(i / each) * 64 + (i % each) * bits;
  const word = Math.floor(bit / 64), shift = BigInt(bit % 64);
  let v = data.readBigUInt64BE(word * 8) >> shift;
  if (spans && bit % 64 + bits > 64) v |= data.readBigUInt64BE((word + 1) * 8) << (64n - shift);
  return Number(v & ((1n << BigInt(bits)) - 1n));
}
function pack(cells, bits, spans) {
  const each = Math.floor(64 / bits), words = new BigUint64Array(spans ? Math.ceil(4096 * bits / 64) : Math.ceil(4096 / each)), mask = (1n << 64n) - 1n;
  cells.forEach((v, i) => {
    const bit = spans ? i * bits : Math.floor(i / each) * 64 + (i % each) * bits, word = Math.floor(bit / 64), shift = BigInt(bit % 64);
    words[word] = (words[word] | (BigInt(v) << shift)) & mask;
    if (spans && bit % 64 + bits > 64) words[word + 1] |= BigInt(v) >> (64n - shift);
  });
  const out = Buffer.alloc(words.length * 8);
  words.forEach((w, i) => out.writeBigUInt64BE(w, i * 8));
  return out;
}
function editSection(section, changes, dataVersion) {
  const holder = get(section, 'block_states') || section, palName = get(section, 'block_states') ? 'palette' : 'Palette', dataName = palName === 'palette' ? 'data' : 'BlockStates';
  const list = get(holder, palName);
  if (!list) return false;
  // С 26-й версии запись короче: просто имя, а со свойствами — {id, properties}.
  const fresh = list.k === 8 || list.v.some(e => get(e, '') || get(e, 'id'));
  const entries = list.v.map(readEntry), spans = dataVersion < 2529;
  const data = get(holder, dataName)?.v, bits0 = Math.max(4, Math.ceil(Math.log2(entries.length)));
  const cells = new Uint16Array(4096);
  if (entries.length > 1 && data) for (let i = 0; i < 4096; i++) cells[i] = Math.min(entries.length - 1, packedGet(data, i, bits0, spans));
  const index = new Map(entries.map((e, i) => [keyOf(e.name, e.props), i]));
  for (const { at, name, props } of changes) {
    const key = keyOf(name, props);
    if (!index.has(key)) { index.set(key, entries.length); entries.push({ name, props }); }
    cells[at] = index.get(key);
  }
  // Лишнее из палитры убираем, иначе она растёт с каждой правкой.
  const used = [...new Set(cells)].sort((a, b) => a - b), remap = new Map(used.map((old, i) => [old, i]));
  const kept = used.map(i => entries[i]);
  for (let i = 0; i < 4096; i++) cells[i] = remap.get(cells[i]);
  let nodes;
  if (fresh) {
    const plain = kept.every(e => !Object.keys(e.props).length);
    nodes = kept.map(e => Object.keys(e.props).length ? { t: 10, v: [['id', str(e.name)], ['properties', { t: 10, v: Object.entries(e.props).map(([k, v]) => [k, str(v)]) }]] } : plain ? str(e.name) : { t: 10, v: [['', str(e.name)]] });
    put(holder, palName, { t: 9, k: plain ? 8 : 10, v: nodes });
  } else {
    nodes = kept.map(e => ({ t: 10, v: [['Name', str(e.name)], ...(Object.keys(e.props).length ? [['Properties', { t: 10, v: Object.entries(e.props).map(([k, v]) => [k, str(v)]) }]] : [])] }));
    put(holder, palName, { t: 9, k: 10, v: nodes });
  }
  if (kept.length > 1) put(holder, dataName, { t: 12, v: pack(cells, Math.max(4, Math.ceil(Math.log2(kept.length))), spans) });
  else if (holder !== section) drop(holder, dataName);
  else put(holder, dataName, { t: 12, v: pack(cells, 4, spans) });
  return true;
}

// ---------- регионы ----------
// edits: [{ x, y, z, name, props }]. backup — папка для копий файлов до правки.
function applyEdits(regionFolder, edits, backup) {
  const files = new Map();
  for (const e of edits) {
    const cx = e.x >> 4, cz = e.z >> 4, file = path.join(regionFolder, `r.${cx >> 5}.${cz >> 5}.mca`);
    if (!files.has(file)) files.set(file, new Map());
    const chunks = files.get(file), key = `${cx},${cz}`;
    if (!chunks.has(key)) chunks.set(key, { cx, cz, list: [] });
    chunks.get(key).list.push(e);
  }
  let done = 0, skipped = 0;
  for (const [file, chunks] of files) {
    if (!fs.existsSync(file)) { skipped += [...chunks.values()].reduce((n, c) => n + c.list.length, 0); continue; }
    if (backup) { fs.mkdirSync(backup, { recursive: true }); const copy = path.join(backup, path.basename(file)); if (!fs.existsSync(copy)) fs.copyFileSync(file, copy); }
    let buf = fs.readFileSync(file);
    for (const { cx, cz, list } of chunks.values()) {
      const slot = ((cz & 31) * 32 + (cx & 31)) * 4, start = buf.readUIntBE(slot, 3) * 4096, count = buf[slot + 3];
      if (!start || !count || start + 5 > buf.length) { skipped += list.length; continue; }
      const size = buf.readUInt32BE(start), way = buf[start + 4];
      // Вынесенные в отдельный файл и несжатые участки не трогаем.
      if (way !== 2 && way !== 1) { skipped += list.length; continue; }
      const raw = buf.subarray(start + 5, start + 4 + size), limit = { maxOutputLength: 64e6 };
      const tree = parse(way === 1 ? zlib.gunzipSync(raw, limit) : zlib.inflateSync(raw, limit));
      const top = tree.root, level = get(top, 'Level') || top, version = Number(get(top, 'DataVersion')?.v ?? 0);
      const sections = get(level, 'sections') || get(level, 'Sections');
      if (!sections) { skipped += list.length; continue; }
      const bySection = new Map();
      for (const e of list) {
        const sy = e.y >> 4, section = sections.v.find(s => Number(get(s, 'Y')?.v) === sy);
        if (!section || get(section, 'Blocks')) { skipped++; continue; }
        if (!bySection.has(section)) bySection.set(section, []);
        bySection.get(section).push({ at: ((e.y & 15) << 8) | ((e.z & 15) << 4) | (e.x & 15), name: e.name, props: e.props || {} });
      }
      let changed = false;
      for (const [section, changes] of bySection) if (editSection(section, changes, version)) { changed = true; done += changes.length; } else skipped += changes.length;
      if (!changed) continue;
      // Свет и карты высот игра пересчитает сама.
      put(level, 'isLightOn', { t: 1, v: 0 });
      drop(level, 'Heightmaps');
      // Сундук или печь, которых больше нет, — убираем их содержимое.
      const gone = new Set(list.map(e => `${e.x},${e.y},${e.z}`));
      for (const name of ['block_entities', 'TileEntities']) {
        const ents = get(level, name);
        if (ents?.v) ents.v = ents.v.filter(b => !gone.has(`${get(b, 'x')?.v},${get(b, 'y')?.v},${get(b, 'z')?.v}`));
      }
      const body = zlib.deflateSync(write(tree)), need = Math.ceil((body.length + 5) / 4096);
      if (need > 255) { skipped += list.length; continue; }
      const block = Buffer.alloc(need * 4096); block.writeUInt32BE(body.length + 1, 0); block[4] = 2; body.copy(block, 5);
      let at = start;
      if (need > count) { at = Math.ceil(buf.length / 4096) * 4096; buf = Buffer.concat([buf, Buffer.alloc(at + need * 4096 - buf.length)]); }
      else buf.fill(0, start, start + count * 4096);
      block.copy(buf, at);
      buf.writeUIntBE(at / 4096, slot, 3); buf[slot + 3] = need;
      buf.writeUInt32BE(Math.floor(Date.now() / 1000), 4096 + slot);
    }
    // Сначала во временный файл: оборванная запись не испортит мир.
    const temp = file + '.osy-tmp';
    fs.writeFileSync(temp, buf); fs.renameSync(temp, file);
  }
  return { done, skipped };
}

module.exports = { applyEdits, parse, write };
