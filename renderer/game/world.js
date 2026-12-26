(() => {
  const { hash2, clamp } = window.osyGameArt, B = window.osyBlocks, GEN = window.osyWorldgen, id = B.id;
  const COLS = 384, STEP = 64, EDGE = 116, PART = 32;
  const ID = Object.fromEntries(['water', 'lava', 'dirt', 'grass_block', 'farmland', 'obsidian', 'cobblestone', 'stone', 'fire', 'nether_portal', 'piston', 'sticky_piston', 'piston_head', 'redstone_wire', 'redstone_torch', 'redstone_block', 'lever', 'stone_button', 'stone_pressure_plate', 'repeater', 'redstone_lamp', 'tnt', 'sugar_cane', 'cactus', 'basalt'].map(n => [n, id(n)]));
  const THICK = /^(dirt|coarse_dirt|stone|deepslate|granite|diorite|andesite|tuff|calcite|gravel|sand|red_sand|sandstone|clay|mud|netherrack|basalt|blackstone|bedrock|end_stone)$|_ore$|terracotta$/;
  const SOIL = /^(grass_block|dirt|coarse_dirt|podzol|mycelium|mud|moss_block|farmland|clay|crimson_nylium|warped_nylium|soul_soil|netherrack)$/;

  function pack(part) {
    const vals = [], index = new Map(), runs = []; let end = 0, last = null;
    for (const [cell, v] of [...part.cells].sort((a, b) => a[0] - b[0])) {
      const key = v.join(); if (!index.has(key)) { index.set(key, vals.length); vals.push(v); } const n = index.get(key);
      if (last && last[2] === n && cell === end) last[1]++; else runs.push(last = [cell - end, 1, n]); end = cell + 1;
    }
    return JSON.stringify({ v: vals, r: runs.flat(), ...(part.boxes.size ? { b: [...part.boxes] } : {}) });
  }
  function unpack(text) {
    const part = { cells: new Map(), boxes: new Map(), dirty: false }; if (!text) return part;
    try {
      const o = JSON.parse(text); let at = 0; const top = B.LIST.length;
      for (let i = 0; i + 2 < o.r.length; i += 3) { at += o.r[i] | 0; const v = o.v[o.r[i + 2]]; if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isInteger) || v[0] < 0 || v[0] >= top || v[2] < 0 || v[2] >= top) { at += o.r[i + 1] | 0; continue; } for (let k = Math.min(o.r[i + 1] | 0, PART * GEN.ROWS); k > 0; k--) { if (at >= 0 && at < PART * GEN.ROWS) part.cells.set(at, v); at++; } }
      for (const [cell, box] of o.b || []) if (Number.isInteger(cell) && box && typeof box === 'object') part.boxes.set(cell, box);
    } catch {}
    return part;
  }

  function create({ key, seed, biome, dim, old = 0, oldSeed = 0, persist = true, given = null, at = null, on }) {
    const gen = GEN.create({ seed, biome, dim, old, oldSeed }), rows = GEN.ROWS, cols = COLS, size = cols * rows, spawn = gen.spawn(), start = Math.floor(at ?? spawn.x);
    const arr = (T = Uint8Array) => new T(size), map = { infinite: true, cols, rows, left: Math.floor((start - cols / 2) / STEP) * STEP, tile: arr(Uint16Array), kind: arr(), placed: arr(), meta: arr(), back: arr(Uint16Array), fixed: arr(), emit: new Map(), skyTop: new Uint8Array(cols).fill(dim === 'nether' ? 0 : 1) };
    const first = { tile: arr(Uint16Array), meta: arr(), back: arr(Uint16Array) }, skyL = arr(), fireL = arr(), LIST = B.LIST;
    const slot = k => `${key}.${dim}${k}`;

    const parts = new Map();
    function part(k) { if (!parts.has(k)) { let text = ''; if (given) text = given[k] || ''; else if (persist) try { text = localStorage.getItem(slot(k)) || ''; } catch {} parts.set(k, unpack(text)); } return parts.get(k); }
    const where = i => { const c = i % cols, wx = map.left + c, k = Math.floor(wx / PART); return [part(k), (wx - k * PART) * rows + (i - c) / cols, k]; };
    function record(i) {
      const [p, cell] = where(i); p.dirty = true;
      if (map.tile[i] === first.tile[i] && map.back[i] === first.back[i] && map.meta[i] === first.meta[i] && !map.placed[i]) p.cells.delete(cell); else p.cells.set(cell, [map.tile[i], map.placed[i] | map.meta[i] << 1, map.back[i]]);
    }
    let full = false;
    function save() {
      const lo = Math.floor(map.left / PART) - 1, hi = Math.floor((map.left + cols) / PART) + 1;
      for (const [k, p] of parts) {
        if (p.dirty && persist) try { if (p.cells.size || p.boxes.size) localStorage.setItem(slot(k), pack(p)); else localStorage.removeItem(slot(k)); p.dirty = false; full = false; } catch { full = true; }
        if ((k < lo || k > hi) && !p.dirty && persist) parts.delete(k);
      }
      return !full;
    }
    function edits() { save(); const out = {}; if (persist) for (let n = 0; n < localStorage.length; n++) { const name = localStorage.key(n); if (name.startsWith(`${key}.${dim}`)) out[name.slice(key.length + 1 + dim.length)] = localStorage.getItem(name); } for (const [k, p] of parts) if (p.dirty || !persist) if (p.cells.size || p.boxes.size) out[k] = pack(p); return out; }
    const box = i => { const [p, cell] = where(i); return p.boxes.get(cell); }, setBox = (i, v) => { const [p, cell] = where(i); if (v) p.boxes.set(cell, v); else p.boxes.delete(cell); p.dirty = true; };
    const col = wx => wx - map.left, index = (wx, r) => { const c = wx - map.left; return c < 0 || c >= cols || r < 0 || r >= rows ? -1 : r * cols + c; };

    function load(c0, c1) {
      gen.fill(map, c0, c1);
      for (let r = 0; r < rows; r++) { const a = r * cols + c0, b = r * cols + c1; first.tile.set(map.tile.subarray(a, b), a); first.meta.set(map.meta.subarray(a, b), a); first.back.set(map.back.subarray(a, b), a); }
      for (let k = Math.floor((map.left + c0) / PART); k <= Math.floor((map.left + c1 - 1) / PART); k++) for (const [cell, [tile, bits, back]] of part(k).cells) {
        const c = k * PART + Math.floor(cell / rows) - map.left, i = cell % rows * cols + c; if (c < c0 || c >= c1 || map.fixed[i]) continue;
        map.tile[i] = tile; map.kind[i] = tile ? LIST[tile].kind : 0; map.placed[i] = bits & 1; map.meta[i] = bits >> 1; map.back[i] = back;
      }
      for (let r = 0; r < rows; r++) for (let c = c0; c < c1; c++) track(r * cols + c);
    }
    const grow = new Set(), red = new Set(), hops = new Set(), glowOf = i => { const t = map.tile[i], b = LIST[t]; if (!b) return 0; if (b.name === 'redstone_lamp' || /copper_bulb$/.test(b.name)) return map.meta[i] & 1 ? 15 : 0; if (b.use === 'furnace') return map.meta[i] & 1 ? 13 : 0; if (b.name === 'redstone_torch') return map.meta[i] & 1 ? 0 : 7; return b.glow; };
    const grows = b => b.stages || b.grows || (b.stack && b.name !== 'kelp'), reds = b => b.red || b.power || b.shape === 'door' || b.shape === 'trapdoor' || b.name === 'tnt';
    function track(i) { const b = LIST[map.tile[i]], g = glowOf(i); if (g) map.emit.set(i, g); else map.emit.delete(i); if (b && grows(b)) grow.add(i); else grow.delete(i); if (b && reds(b)) red.add(i); else red.delete(i); if (b?.name === 'hopper') hops.add(i); else hops.delete(i); }
    const moved = (i, dc) => { const c = i % cols - dc; return c < 0 || c >= cols ? -1 : i - dc; };
    function slide(dc) {
      for (const a of [map.tile, map.kind, map.placed, map.meta, map.back, map.fixed, first.tile, first.meta, first.back, skyL, fireL]) for (let r = 0; r < rows; r++) { const o = r * cols; if (dc > 0) a.copyWithin(o, o + dc, o + cols); else a.copyWithin(o - dc, o, o + cols + dc); }
      map.left += dc;
      for (const m of [map.emit, flow, waits]) { const list = [...m]; m.clear(); for (const [i, v] of list) { const j = moved(i, dc); if (j >= 0) m.set(j, v); } } for (const s of [grow, red, hops]) { const list = [...s]; s.clear(); for (const i of list) { const j = moved(i, dc); if (j >= 0) s.add(j); } }
      const [c0, c1] = dc > 0 ? [cols - dc, cols] : [0, -dc]; load(c0, c1); relight(c0, c1); on.shift(dc); save();
    }
    function follow(x) { let n = 0; while (x < EDGE && n++ < 200) { slide(-STEP); x += STEP; } while (x > cols - EDGE && n++ < 200) { slide(STEP); x -= STEP; } return x; }
    function jump(wx) { save(); map.left = Math.floor((wx - cols / 2) / STEP) * STEP; map.emit.clear(); flow.clear(); waits.clear(); grow.clear(); red.clear(); hops.clear(); load(0, cols); relight(0, cols); }

    const opaque = i => { const b = LIST[map.tile[i]]; return !!b && ((map.kind[i] === 1 && b.full && !b.glass) || (map.kind[i] === 2 && map.placed[i] === 1)); }, cost = i => { const b = LIST[map.tile[i]]; return !b ? 1 : opaque(i) ? (THICK.test(b.name) ? 3 : 2) : b.liquid ? 2 : map.kind[i] === 3 ? 2 : 1; };
    const queues = Array.from({ length: 16 }, () => []);
    function spread(level, lo, hi) {
      for (let v = 15; v > 1; v--) { const q = queues[v]; for (let n = 0; n < q.length; n++) { const i = q[n]; if (level[i] !== v) continue; const c = i % cols; for (const j of [c > lo ? i - 1 : -1, c < hi - 1 ? i + 1 : -1, i - cols, i + cols]) { if (j < 0 || j >= size) continue; const next = v - cost(j); if (next > level[j]) { level[j] = next; queues[next].push(j); } } } q.length = 0; } queues[1].length = queues[0].length = 0;
    }
    function relight(c0 = 0, c1 = cols) {
      const lo = Math.max(0, c0 - 17), hi = Math.min(cols, c1 + 17), rim = level => { for (const c of [lo - 1, hi]) if (c >= 0 && c < cols) for (let r = 0; r < rows; r++) { const i = r * cols + c; if (level[i] > 1) { const j = c < lo ? i + 1 : i - 1, next = level[i] - cost(j); if (next > level[j]) { level[j] = next; queues[next].push(j); } } } };
      for (let r = 0; r < rows; r++) { skyL.fill(0, r * cols + lo, r * cols + hi); fireL.fill(0, r * cols + lo, r * cols + hi); }
      for (let c = lo; c < hi; c++) if (map.skyTop[c]) { let v = 15; for (let r = 0; r < rows && v > 0; r++) { const i = r * cols + c; if (opaque(i)) break; const b = LIST[map.tile[i]]; if (b && (map.kind[i] === 3 || b.liquid)) v -= b.liquid ? 1 : 2; if (v <= 0) break; skyL[i] = v; queues[v].push(i); } }
      rim(skyL); spread(skyL, lo, hi);
      for (const [i, v] of map.emit) { const c = i % cols; if (c >= lo && c < hi && v > fireL[i]) { fireL[i] = v; queues[v].push(i); } }
      rim(fireL); spread(fireL, lo, hi); map.lightAge = (map.lightAge || 0) + 1;
    }
    let dimA = cols, dimB = 0;
    const stale = i => { const c = i % cols; dimA = Math.min(dimA, c); dimB = Math.max(dimB, c + 1); };

    function put(i, tile, { meta = 0, placed = 1, quiet = false, wake: stir = true } = {}) {
      const was = map.tile[i], old = map.meta[i]; if (map.fixed[i]) return false;
      map.tile[i] = tile; map.kind[i] = tile ? LIST[tile].kind : 0; map.meta[i] = meta; map.placed[i] = tile ? placed : 0; if (was !== tile && was && LIST[was].use) setBox(i, null);
      track(i); record(i); stale(i); on.changed(i, was, old, quiet); if (stir) wake(i); if (red.has(i) || (was && reds(LIST[was])) || nearRed(i)) redAt = true; return true;
    }
    const setMeta = (i, meta) => put(i, map.tile[i], { meta, placed: map.placed[i], wake: false });
    function setBack(i, tile) { map.back[i] = tile; record(i); stale(i); on.changed(i, map.tile[i], map.meta[i], true); wake(i); }
    const nearRed = i => { for (const j of [i - 1, i + 1, i - cols, i + cols]) if (red.has(j)) return true; return false; };

    const solidTop = i => { if (i >= size) return true; const t = map.tile[i], b = LIST[t]; if (!b) return false; if (b.shape === 'slab') return !!(map.meta[i] & 3); if (b.shape === 'stairs') return !!(map.meta[i] & 2); if (b.shape === 'trapdoor') return (map.meta[i] & 3) === 2; if (b.shape === 'fence') return true; return map.kind[i] > 0 && (map.kind[i] === 1 || true) && (b.full || b.name === 'cactus' || b.name === 'chest' || b.glass); };
    function stays(i, tile, meta = 0) {
      const b = LIST[tile], c = i % cols, low = i + cols, up = i - cols, under = LIST[map.tile[low]], n = b.name; if (!b) return true;
      if (b.wet) return map.tile[i] === ID.water || map.tile[i] === tile ? !!under && (under.name === n || solidTop(low)) : false;
      if (b.floats) return map.tile[low] === ID.water; if (n === 'vine' || b.hangs) return (up >= 0 && (map.kind[up] > 0 || map.tile[up] === tile)) || !!map.back[i] || (c > 0 && map.kind[i - 1] > 0) || (c < cols - 1 && map.kind[i + 1] > 0);
      if (n === 'cactus') return !!under && /sand$|^cactus$/.test(under.name); if (n === 'bamboo') return !!under && (under.name === n || SOIL.test(under.name) || /sand$/.test(under.name)); if (n === 'sugar_cane') return !!under && (n === under.name || ((SOIL.test(under.name) || /sand$/.test(under.name)) && [low - 1, low + 1].some(j => map.tile[j] === ID.water))); if (n === 'nether_wart') return under?.name === 'soul_sand'; if (b.crop || b.bears) return map.tile[low] === ID.farmland; if (n === 'cobweb') return true; if (n === 'dead_bush') return !!under && (SOIL.test(under.name) || /sand$|terracotta$/.test(under.name));
      if (/coral$/.test(n)) return solidTop(low); if (b.plant) return !!under && (SOIL.test(under.name) || (/mushroom|fungus/.test(n) && solidTop(low))); if (n === 'snow') return solidTop(low);
      if (b.shape === 'door') return meta & 2 ? LIST[map.tile[low]]?.shape === 'door' || map.tile[low] === tile : solidTop(low); if (b.rests === 3) return !!map.back[i] || solidTop(low) || (up >= 0 && map.kind[up] > 0) || (c > 0 && map.kind[i - 1] > 0) || (c < cols - 1 && map.kind[i + 1] > 0); if (b.rests === 2) return solidTop(low) || (up >= 0 && map.kind[up] > 0) || LIST[map.tile[up]]?.shape === 'fence' || !!map.back[i];
      if (b.rests) return solidTop(low) || (/torch|lever|button|end_rod|fire/.test(n) && (!!map.back[i] || (c > 0 && map.kind[i - 1] === 1) || (c < cols - 1 && map.kind[i + 1] === 1))); if (n === 'ladder') return !!map.back[i] || map.tile[low] === tile || (up >= 0 && (map.tile[up] === tile || map.kind[up] > 0)) || solidTop(low) || (c > 0 && map.kind[i - 1] > 0) || (c < cols - 1 && map.kind[i + 1] > 0);
      return true;
    }
    const hollow = i => { const b = LIST[map.tile[i]]; return !b || (map.kind[i] === 0 && !b.liquid && !b.climb && !b.use && b.shape !== 'portal' && b.name !== 'cobweb' && !b.wet); };
    const flow = new Map(), waits = new Map(); let clock = 0;
    function wake(i) { const c = i % cols; for (const j of [i, i - cols, i + cols, c ? i - 1 : -1, c < cols - 1 ? i + 1 : -1]) if (j >= 0 && j < size && map.tile[j]) { const b = LIST[map.tile[j]]; if (b.name === 'observer') { if (j !== i && !(map.meta[j] & 1)) { setMeta(j, 1); waits.set(j, { eye: 1, at: clock + .2 }); redAt = true; } continue; } if (!flow.has(j)) flow.set(j, clock + (b.liquid === 'lava' ? (dim === 'nether' ? .3 : .75) : b.liquid ? .16 : b.fall ? .06 : .02)); } }
    const level = i => { const m = map.meta[i]; return m === 8 ? 0 : m; };
    function wanted(i, tile, step) {
      const up = i - cols, c = i % cols; if (up >= 0 && map.tile[up] === tile) return 8; let best = 99, springs = 0;
      for (const j of [c ? i - 1 : -1, c < cols - 1 ? i + 1 : -1]) if (j >= 0 && map.tile[j] === tile) { if (!map.meta[j]) springs++; const low = j + cols; if (low < size && hollow(low) && map.meta[j]) continue; best = Math.min(best, level(j) + step); }
      if (tile === ID.water && springs > 1 && i + cols < size && (map.kind[i + cols] > 0 || (map.tile[i + cols] === tile && !map.meta[i + cols]))) return 0; return best > 7 ? -1 : best;
    }
    function stir(i) {
      const tile = map.tile[i], b = LIST[tile]; if (!b) return; const c = i % cols, low = i + cols, sides = [c ? i - 1 : -1, c < cols - 1 ? i + 1 : -1].filter(j => j >= 0);
      if (b.liquid) {
        const step = b.liquid === 'lava' && dim !== 'nether' ? 2 : 1;
        if (b.liquid === 'lava' && [i - cols, ...sides].some(j => map.tile[j] === ID.water)) { put(i, map.meta[i] ? ID.cobblestone : ID.obsidian); on.sound('fizz', i); return; } if (b.liquid === 'water' && map.tile[low] === ID.lava) { put(low, map.meta[low] ? ID.stone : ID.obsidian); on.sound('fizz', i); }
        if (dim === 'nether' && b.liquid === 'water') { put(i, 0); on.sound('fizz', i); return; }
        if (map.meta[i]) { const want = wanted(i, tile, step); if (want < 0) { put(i, 0, { quiet: true }); return; } if (want !== map.meta[i]) { put(i, tile, { meta: want, quiet: true }); return; } }
        if (low < size && hollow(low)) { spill(low, tile, 8); return; } if (low < size && map.tile[low] === tile && map.meta[low]) { if (map.meta[low] !== 8) put(low, tile, { meta: 8, quiet: true }); return; }
        const next = level(i) + step; if (next > 7 || (low < size && map.tile[low] === tile)) return; for (const j of sides) if (hollow(j)) spill(j, tile, next); else if (map.tile[j] === tile && map.meta[j] && map.meta[j] !== 8 && map.meta[j] > next) put(j, tile, { meta: next, quiet: true });
        return;
      }
      if (b.fall && low < size) { const t = map.tile[low]; if (!t || LIST[t].liquid || hollow(low)) { on.fall(i, tile); return; } } if (b.wets && [i - cols, low, ...sides].some(j => map.tile[j] === ID.water)) { put(i, id(b.wets)); return; }
      if (!stays(i, tile, map.meta[i])) { if (!(b.shape === 'door' && map.meta[i] & 2)) on.drop(tile, i, map.meta[i]); put(i, b.wet ? ID.water : 0); return; }
      if (b.shape === 'door' && !(map.meta[i] & 2) && LIST[map.tile[i - cols]]?.shape !== 'door') { on.drop(tile, i, 0); put(i, 0); return; }
      if (b.shape === 'bed') { const j = i + (map.meta[i] & 1 ? -1 : 1) * (map.meta[i] & 2 ? -1 : 1); if (LIST[map.tile[j]]?.shape !== 'bed') put(i, 0); return; }
      if (b.shape === 'portal' && [i - cols, low, ...sides].some(j => !map.tile[j] || (map.tile[j] !== tile && !/obsidian/.test(LIST[map.tile[j]].name)))) put(i, 0);
    }
    function spill(i, tile, meta) { const b = LIST[map.tile[i]]; if (b && b.name !== 'fire' && b.drop !== '') on.drop(map.tile[i], i, map.meta[i]); put(i, tile, { meta, quiet: true }); }
    function flood(dt) { clock += dt; let n = 0; for (const [i, at] of flow) { if (at > clock) continue; flow.delete(i); stir(i); if (++n > 260) break; } }

    const wetNear = i => { for (let q = -4; q <= 4; q++) for (const j of [i + q, i + q - cols]) if (map.tile[j] === ID.water) return true; return false; };
    function sprout(i, boost = false) {
      const b = LIST[map.tile[i]], m = map.meta[i], c = i % cols, r = (i - c) / cols, up = i - cols; if (!b) return false; const lit = Math.max(skyL[i], fireL[i]) > 8 || b.name === 'nether_wart';
      if (b.stages && m < b.stages) { if (!lit) return false; put(i, map.tile[i], { meta: Math.min(b.stages, m + (boost ? 2 : 1)), placed: map.placed[i], quiet: true, wake: false }); return true; }
      if (b.bears) { for (const j of hash2(i, clock | 0, 3) > .5 ? [i - 1, i + 1] : [i + 1, i - 1]) if (!map.tile[j] && map.kind[j + cols] > 0) { put(j, id(b.bears), { placed: 1 }); return true; } return false; }
      if (b.stack) { let n = 1; while (map.tile[i + n * cols] === map.tile[i]) n++; if (n < (b.tall || 3) && up >= 0 && !map.tile[up]) { put(up, map.tile[i], { placed: map.placed[i], quiet: true }); return true; } return false; }
      if (b.grows) { if (!lit) return false; for (let k = 1; k < 6; k++) if (map.kind[i - k * cols] === 1) return false; plant(i, b.grows); return true; }
      return false;
    }
    function plant(i, wood) {
      const c = i % cols, r = (i - c) / cols, base = map.left + c; put(i, 0, { quiet: true, wake: false }); const cells = [];
      gen.tree((wx, y, t, m, wall, soft) => { const j = index(wx, y); if (j >= 0 && !wall && t) cells.push([j, t, m || 0, soft]); }, wood, base, r + 1);
      for (const [j, t, m, soft] of cells) if (!map.tile[j] || (!soft && map.kind[j] !== 1) || LIST[map.tile[j]].soft) put(j, t, { meta: m, placed: 0, quiet: true, wake: false }); on.sound('leaf', i);
    }
    let growAt = 0;
    function live(dt, near) {
      growAt -= dt; if (growAt > 0) return; growAt = 1;
      for (const i of [...grow]) { const b = LIST[map.tile[i]]; if (!b || Math.abs(i % cols - near) > 90) continue; const wet = b.crop || b.bears ? wetNear(i + cols) : true; if (Math.random() < (b.grows ? .011 : b.stack ? .012 : b.bears && map.meta[i] >= b.stages ? .03 : wet ? .045 : .018)) sprout(i); }
      for (let k = 0; k < 26; k++) { const c = clamp(Math.floor(near + (Math.random() - .5) * 90), 1, cols - 2); let r = 0; while (r < rows && map.kind[r * cols + c] !== 1) r++; const i = r * cols + c; if (map.tile[i] !== ID.dirt || skyL[i - cols] < 9 || map.tile[i - cols]) continue; for (const j of [i - 1, i + 1, i - 1 - cols, i + 1 - cols, i - 1 + cols, i + 1 + cols]) if (LIST[map.tile[j]]?.name === 'grass_block') { put(i, map.tile[j], { placed: map.placed[i], quiet: true, wake: false }); break; } }
    }

    let redAt = false, beat = 0; const powered = new Map();
    const around = i => { const c = i % cols; return [c ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols].filter(j => j >= 0 && j < size); }, isWire = i => map.tile[i] === ID.redstone_wire;
    const DIRS = [-cols, 1, cols, -1];
    function signal(dt) {
      beat -= dt; if (beat > 0) return; beat = .1;
      for (const [i, w] of waits) { if (w.at > clock) continue; waits.delete(i); if (w.eye) { if (LIST[map.tile[i]]?.name === 'observer') { setMeta(i, 0); redAt = true; } } else if (w.button && LIST[map.tile[i]]?.use === 'button') { setMeta(i, map.meta[i] & ~1); on.sound('switch', i); redAt = true; } else if (w.to !== undefined && map.tile[i] === ID.repeater) { setMeta(i, map.meta[i] & ~2 | w.to); redAt = true; } }
      if (!redAt) return; redAt = false; powered.clear();
      const strong = new Set(), hot = new Set(), wires = [], live = [];
      for (const i of red) { const t = map.tile[i], m = map.meta[i]; if (t === ID.redstone_block) { hot.add(i); } else if (t === ID.redstone_torch) { if (!(m & 1)) { hot.add(i); if (map.kind[i - cols] === 1) strong.add(i - cols); } } else if (t === ID.lever || LIST[t].use === 'button' || LIST[t].plate || LIST[t].name === 'observer' || LIST[t].name === 'daylight_detector') { if (m & 1) { hot.add(i); for (const j of around(i)) if (map.kind[j] === 1) strong.add(j); } } else if (t === ID.repeater && m & 2) { const j = i + (m & 1 ? -1 : 1); if (isWire(j)) live.push([j, 15]); else if (map.kind[j] === 1) strong.add(j); if (map.tile[j] === ID.repeater) powered.set('r' + j, 1); } if (t === ID.redstone_wire) wires.push(i); }
      for (const i of wires) if (around(i).some(j => hot.has(j) || strong.has(j))) live.push([i, 15]);
      const force = new Map(); while (live.length) { live.sort((a, b) => a[1] - b[1]); const [i, v] = live.pop(); if ((force.get(i) || 0) >= v) continue; force.set(i, v); if (v > 1) for (const j of [...around(i), i - cols - 1, i - cols + 1, i + cols - 1, i + cols + 1]) if (j >= 0 && j < size && isWire(j) && (force.get(j) || 0) < v - 1) live.push([j, v - 1]); }
      const fed = i => strong.has(i) || (map.kind[i] === 1 && around(i).some(j => force.get(j))), on_ = (i, skip = -1) => around(i).some(j => j !== skip && (hot.has(j) || force.get(j) || (map.kind[j] === 1 && fed(j)))) || strong.has(i);
      const todo = [];
      for (const i of red) {
        const t = map.tile[i], b = LIST[t], m = map.meta[i];
        if (t === ID.redstone_wire) { const v = force.get(i) || 0; if ((m & 15) !== v) todo.push(() => setMeta(i, v)); }
        else if (t === ID.redstone_torch) { const off = fed(i + cols) ? 1 : 0; if ((m & 1) !== off) todo.push(() => { setMeta(i, off); redAt = true; }); }
        else if (b.name === 'powered_rail') { const v = on_(i) || red.has(i - 1) && LIST[map.tile[i - 1]].name === b.name && map.meta[i - 1] & 2 || red.has(i + 1) && LIST[map.tile[i + 1]].name === b.name && map.meta[i + 1] & 2 ? 1 : 0, own = on_(i) ? 2 : 0; if ((m & 3) !== (v | own)) todo.push(() => { setMeta(i, v | own); redAt = true; }); }
        else if (/copper_bulb$/.test(b.name)) { const v = on_(i) ? 2 : 0; if ((m & 2) !== v) todo.push(() => setMeta(i, v ? (m ^ 1) & 1 | 2 : m & 1)); }
        else if (b.name === 'dispenser') { const v = on_(i) ? 32 : 0; if ((m & 32) !== v) todo.push(() => { setMeta(i, m & 31 | v); if (v) on.dispense(i, m & 3); }); }
        else if (t === ID.redstone_lamp) { const v = on_(i) ? 1 : 0; if ((m & 1) !== v) todo.push(() => setMeta(i, v)); }
        else if (t === ID.repeater) { const j = i + (m & 1 ? 1 : -1), v = hot.has(j) || force.get(j) || (map.kind[j] === 1 && fed(j)) || powered.has('r' + i) ? 2 : 0; if ((m & 2) !== v) { if (waits.get(i)?.to !== v) waits.set(i, { to: v, at: clock + .1 * (1 + (m >> 2 & 3)) }); redAt = true; } else if (waits.get(i)?.to !== undefined) waits.delete(i); }
        else if (b.shape === 'door' || b.shape === 'trapdoor') { const v = on_(i) || (b.shape === 'door' && on_(m & 2 ? i + cols : i - cols)) ? 1 : 0, key = m >> 5 & 1; if (key !== v) todo.push(() => { setMeta(i, m & ~33 | v | v << 5); if (!(m & 2)) on.sound(v ? 'door' : 'doorClose', i); }); }
        else if (t === ID.tnt) { if (on_(i)) todo.push(() => { put(i, 0); on.boom(i); }); }
        else if (b.name === 'note_block') { const v = on_(i) ? 32 : 0; if ((m & 32) !== v) todo.push(() => { setMeta(i, m & 31 | v); if (v) on.sound('note', i, m & 31); }); }
        else if (t === ID.piston || t === ID.sticky_piston) { const v = on_(i, i + DIRS[m & 3]); if (v !== !!(m & 4)) todo.push(() => shove(i, v)); }
      }
      for (const f of todo) f();
    }
    const heavy = j => { const b = LIST[map.tile[j]]; return map.fixed[j] || b.hard > 25 || b.use === 'chest' || b.use === 'furnace' || b.shape === 'door' || b.shape === 'bed' || b.name === 'piston_head' || (/piston/.test(b.name) && map.meta[j] & 4) || b.name === 'spawner' || b.use === 'enchant'; };
    function shove(i, out) {
      const m = map.meta[i], tile = map.tile[i], d = DIRS[m & 3], head = i + d, sticky = tile === ID.sticky_piston; if (head < 0 || head >= size) return;
      if (out) {
        const line = []; let j = head; while (map.tile[j] && !hollow(j) && !LIST[map.tile[j]].liquid) { if (line.length > 11 || heavy(j)) return; line.push(j); j += d; if (j < 0 || j >= size) return; }
        if (map.tile[j] && !LIST[map.tile[j]].liquid) { on.drop(map.tile[j], j, map.meta[j]); } for (const q of line.reverse()) put(q + d, map.tile[q], { meta: map.meta[q], placed: map.placed[q] });
        put(head, ID.piston_head, { meta: (m & 3) | (sticky ? 8 : 0) }); setMeta(i, m | 4); on.pushed(head, d === 1 ? 1 : d === -1 ? -1 : 0, d === -cols ? -1 : d === cols ? 1 : 0, line.length); on.sound('piston', i);
      } else { setMeta(i, m & ~4); if (map.tile[head] === ID.piston_head) put(head, 0); const q = head + d; if (sticky && q >= 0 && q < size && map.tile[q] && map.kind[q] > 0 && !heavy(q)) { const t = map.tile[q], mm = map.meta[q], pl = map.placed[q]; put(q, 0); put(head, t, { meta: mm, placed: pl }); } on.sound('piston', i); }
    }
    const press = i => { if (LIST[map.tile[i]]?.use === 'button' && !(map.meta[i] & 1)) { setMeta(i, 1); waits.set(i, { button: 1, at: clock + 1.2 }); redAt = true; return true; } return false; };

    function openPortal(i) {
      const seen = new Set([i]), list = [i]; for (const j of list) { if (map.tile[j] && map.tile[j] !== ID.fire) return false; if (list.length > 144) return false; for (const q of around(j)) { if (seen.has(q)) continue; const b = LIST[map.tile[q]]; if (b && /obsidian/.test(b.name)) continue; if (b && b.name !== 'fire') return false; seen.add(q); list.push(q); } }
      const wide = new Set(list.map(j => j % cols)).size, tall = new Set(list.map(j => Math.floor(j / cols))).size; if (wide < 2 || tall < 3 || list.length !== wide * tall) return false; for (const j of list) put(j, ID.nether_portal, { wake: false }); return true;
    }

    load(0, cols); relight(0, cols);
    const live2 = (dt, x) => { flood(dt); signal(dt); live(dt, x); if (dimB > dimA) { const a = dimA, b = dimB; dimA = cols; dimB = 0; relight(a, b); } };
    function remote(m) { const k = Math.floor(m.x / PART), p = part(k); p.cells.set((m.x - k * PART) * rows + m.r, [m.t, (m.p ? 1 : 0) | m.m << 1, m.b]); p.dirty = true; return true; }
    const plates = () => [...red].filter(i => LIST[map.tile[i]]?.plate), count = () => { let n = 0; for (const p of parts.values()) n += p.cells.size; return n; };
    function ovens() { const out = []; for (const [k, p] of parts) for (const [cell, b] of p.boxes) if (b?.oven && Array.isArray(b.items)) { const i = index(k * PART + Math.floor(cell / rows), cell % rows); if (i >= 0 && LIST[map.tile[i]]?.use === 'furnace') out.push([i, b]); } return out; }
    const suns = () => [...red].filter(i => LIST[map.tile[i]]?.name === 'daylight_detector'), named = name => [...map.emit.keys()].filter(i => LIST[map.tile[i]]?.name === name);
    function openEnd(i) { const F = id('end_portal_frame'), seen = new Set([i]), list = [i]; for (const j of list) for (const q of [...around(j), j - cols - 1, j - cols + 1, j + cols - 1, j + cols + 1]) if (q >= 0 && !seen.has(q) && map.tile[q] === F) { seen.add(q); list.push(q); } if (list.length < 5 || !list.every(j => map.meta[j] & 1)) return false; const r = Math.min(...list.map(j => Math.floor(j / cols))), cs = list.map(j => j % cols), a = Math.min(...cs), b = Math.max(...cs); const flat = list.every(j => Math.floor(j / cols) === r) ? 1 : 0; for (let c = a + 1 - flat; c < b + flat; c++) put((r - flat) * cols + c, id('end_portal'), { wake: false }); return true; }
    function peek(k) {
      const n = PART * rows, m = { cols: PART, rows, left: k * PART, tile: new Uint16Array(n), kind: new Uint8Array(n), placed: new Uint8Array(n), meta: new Uint8Array(n), back: new Uint16Array(n), fixed: new Uint8Array(n) }; gen.fill(m, 0, PART);
      for (const [cell, [tile, bits, back]] of part(k).cells) { const i = cell % rows * PART + Math.floor(cell / rows); if (m.fixed[i]) continue; m.tile[i] = tile; m.back[i] = back; m.placed[i] = bits & 1; } return m;
    }
    function known() { let a = Infinity, b = -Infinity; const add = k => { if (Number.isInteger(k)) { a = Math.min(a, k * PART); b = Math.max(b, (k + 1) * PART); } }; if (persist) for (let n = 0; n < localStorage.length; n++) { const name = localStorage.key(n), head = `${key}.${dim}`; if (name.startsWith(head) && name.length > head.length) add(Number(name.slice(head.length))); } for (const [k, p] of parts) if (p.cells.size) add(k); return a < b ? [a, b] : null; }
    return { peek, known, suns, named, openEnd, hops: () => hops, remote, plates, count, ovens, map, gen, spawn, skyL, fireL, put, setMeta, setBack, record, box, setBox, save, edits, follow, jump, relight, wake, stays, solidTop, hollow, sprout, press, openPortal, tick: live2, index, col, first, red: () => { redAt = true; }, sizes: () => ({ parts: parts.size, flow: flow.size, red: red.size, grow: grow.size }), ID };
  }
  window.osyLand = { create, pack, unpack, ID, PART };
})();
