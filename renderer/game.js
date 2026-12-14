// Игра прямо на главном экране: свой человечек ходит по пейзажу, копает и строит.
// Если у сборки есть «Мой мир» — играем в копии этого среза, иначе в мире, выросшем
// из биома сборки. Настоящее сохранение Minecraft не меняется: всё, что вы
// накопали и построили, хранится только в лаунчере.
(() => {
  const W = 16;                 // точек в блоке
  const REACH = 4.6;            // докуда дотягивается рука, в блоках
  const GRAVITY = 30, JUMP = 9.6, WALK = 4.4, FALL = 30;
  const BODY = { w: .6, h: 1.8 };
  const DIG = [0.06, .55, .7, .2];   // секунд на блок: мелочь, земля, дерево, листва
  const SLOTS = 9;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hashText = text => { let h = 2166136261; for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const hash2 = (x, y, seed) => { let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const smooth = t => t * t * (3 - 2 * t);
  const noise = (x, seed) => { const i = Math.floor(x), f = smooth(x - i); return hash2(i, 7, seed) * (1 - f) + hash2(i + 1, 7, seed) * f; };
  const noise2 = (x, y, seed) => {
    const i = Math.floor(x), j = Math.floor(y), fx = smooth(x - i), fy = smooth(y - j);
    const a = hash2(i, j, seed), b = hash2(i + 1, j, seed), c = hash2(i, j + 1, seed), d = hash2(i + 1, j + 1, seed);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const t = (text, vars) => window.osyT ? window.osyT(text, vars) : text;

  // ---------- блоки для мира без сохранения ----------
  // Номера плиток: 1 дёрн, 2 земля, 3 камень, 4 бревно, 5 листва, 6 доски, 7 булыжник, 8 уголь, 9 железо, 10 кирпич, 11 коренная порода.
  const GEN = { grass: 1, dirt: 2, stone: 3, log: 4, leaf: 5, planks: 6, cobble: 7, coal: 8, iron: 9, bricks: 10, bedrock: 11 };
  function paintTiles(biome, seed) {
    const out = new Uint8Array(11 * 1024);
    const put = (n, x, y, c, a = 255) => { const i = (n - 1) * 1024 + (y * W + x) * 4; out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = a; };
    const vary = (c, x, y, s, depth = .2) => { const k = 1 + (Math.floor(hash2(x, y, s) * 4) / 3 - .5) * depth; return c.map(v => clamp(Math.round(v * k), 0, 255)); };
    const top = toRgb(biome.top), soil = toRgb(biome.soil), rock = toRgb(biome.rock), wood = toRgb(biome.wood), leaf = toRgb(biome.leaf);
    const darker = (c, k) => c.map(v => Math.round(v * k));
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const edge = 3 + Math.floor(hash2(x, 1, seed) * 3);
      put(GEN.grass, x, y, vary(y < edge ? top : soil, x, y, seed + 1, .22));
      put(GEN.dirt, x, y, vary(soil, x, y, seed + 2, .24));
      put(GEN.stone, x, y, vary(rock, x, y, seed + 3, .18));
      // Бревно сбоку: тёмные продольные полосы коры.
      put(GEN.log, x, y, vary(x % 4 === 0 || hash2(x, y >> 2, seed + 4) > .8 ? darker(wood, .72) : wood, x, y, seed + 4, .14));
      if (hash2(x, y, seed + 5) > .18) put(GEN.leaf, x, y, vary(leaf, x, y, seed + 5, .34));
      const board = y % 4 === 3 || (x + (y >> 2) * 5) % 8 === 7;
      put(GEN.planks, x, y, vary(board ? darker([178, 136, 84], .7) : [178, 136, 84], x, y, seed + 6, .1));
      const stoneCell = noise2(x / 3.2, y / 3.2, seed + 7);
      put(GEN.cobble, x, y, vary(stoneCell < .3 || stoneCell > .78 ? darker(rock, .66) : rock.map(v => v * 1.05), x, y, seed + 7, .16));
      const spot = (s, color) => hash2(x >> 1, y >> 1, s) > .78 && x > 1 && y > 1 && x < 14 && y < 14 ? color : vary(rock, x, y, seed + 3, .18);
      put(GEN.coal, x, y, spot(seed + 8, [38, 38, 42]));
      put(GEN.iron, x, y, spot(seed + 9, [214, 170, 140]));
      const row = y >> 2, brick = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7;
      put(GEN.bricks, x, y, vary(brick ? [196, 186, 176] : [150, 72, 58], x, y, seed + 10, .12));
      put(GEN.bedrock, x, y, vary(hash2(x, y, seed + 11) > .5 ? [52, 52, 56] : [96, 96, 100], x, y, seed + 11, .2));
    }
    return out;
  }
  // Мир по биому сборки: холмы, пещеры, руда и деревья.
  function grow(id, biomeKey) {
    const biome = window.osyScene.BIOMES[biomeKey] || window.osyScene.BIOMES.plains, seed = hashText(id + biomeKey);
    const cols = 240, rows = 96, size = cols * rows;
    const map = blank(cols, rows, paintTiles(biome, seed));
    const heights = [];
    for (let c = 0; c < cols; c++) heights[c] = Math.round(38 + (noise(c / 22, seed) - .5) * 16 + (noise(c / 7, seed + 1) - .5) * 5);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const i = r * cols + c, h = heights[c];
      if (r < h) continue;
      if (r >= rows - 2) { set(map, i, GEN.bedrock, 1); map.fixed[i] = 1; continue; }
      const deep = r - h;
      // Пещеры начинаются не у самой травы, чтобы поверхность не была дырявой.
      const cave = deep > 5 && Math.abs(noise2(c / 13, r / 7, seed + 20) - .5) < .055 + Math.min(.05, deep / 600);
      map.back[i] = deep < 4 ? GEN.dirt : GEN.stone;
      if (cave) continue;
      let tile = deep === 0 ? GEN.grass : deep < 4 ? GEN.dirt : GEN.stone;
      if (tile === GEN.stone) { const ore = hash2(c, r, seed + 30); if (ore < .018) tile = GEN.coal; else if (ore < .026 && deep > 14) tile = GEN.iron; }
      set(map, i, tile, 1);
    }
    // Деревья: ствол проходим, как в Террарии, но его можно срубить.
    if (!['desert', 'badlands', 'ocean', 'nether', 'end'].includes(biomeKey)) {
      for (let c = 4; c < cols - 4; c++) {
        if (hash2(c, 50, seed) > .11 || Math.abs(heights[c] - heights[c - 1]) > 1 || Math.abs(heights[c] - heights[c + 1]) > 1) continue;
        const h = heights[c], tall = 4 + Math.floor(hash2(c, 51, seed) * 3);
        for (let k = 1; k <= tall; k++) set(map, (h - k) * cols + c, GEN.log, 2);
        for (let y = -2; y <= 1; y++) for (let x = -2; x <= 2; x++) {
          if (Math.abs(x) + Math.abs(y) > 3 || (y === 1 && Math.abs(x) > 1)) continue;
          const i = (h - tall - y) * cols + c + x;
          if (!map.tile[i]) set(map, i, GEN.leaf, 3);
        }
        c += 4;
      }
    }
    const mid = cols >> 1;
    map.spawn = { x: mid + .5, y: heights[mid] };
    map.skyTop = new Uint8Array(cols).fill(1);
    map.emit = new Map();
    map.base = `gen:${biomeKey}:${seed}`;
    return map;
  }
  function blank(cols, rows, tiles) {
    const size = cols * rows;
    return { cols, rows, tiles, tile: new Uint16Array(size), kind: new Uint8Array(size), placed: new Uint8Array(size), fixed: new Uint8Array(size), back: new Uint16Array(size), layers: null, emit: new Map() };
  }
  const set = (map, i, tile, kind) => { map.tile[i] = tile; map.kind[i] = kind; };
  // Срез настоящего мира (main/landscape.js) превращаем в карту игры.
  function fromView(view) {
    const map = blank(view.cols, view.rows, view.tiles);
    map.tile.set(view.front); map.kind.set(view.solid);
    map.layers = { back: view.back, depth: view.depth, n: view.layers, deep: view.deep, sky: view.sky };
    // Небо над столбцом: верхняя клетка пустая и в игре там светло.
    map.skyTop = new Uint8Array(view.cols);
    for (let c = 0; c < view.cols; c++) map.skyTop[c] = !view.solid[c] && (view.frontLight[c] >> 4) >= 12 ? 1 : 0;
    // Факелы, фонари и лава светят сами.
    for (let i = 0; i < view.front.length; i++) if ((view.frontLight[i] & 15) >= 14 && view.front[i]) map.emit.set(i, view.frontLight[i] & 15);
    map.spawn = { x: view.mid + .5, y: view.feet };
    map.base = `world:${view.stamp}:${hashText((view.names || []).map(([n, p]) => n + JSON.stringify(p)).join(';'))}`;
    map.hour = view.hour;
    return map;
  }

  // ---------- сама игра ----------
  const GEN_NAMES = ['grass_block', 'dirt', 'stone', 'oak_log', 'oak_leaves', 'oak_planks', 'cobblestone', 'coal_ore', 'iron_ore', 'bricks', 'bedrock'].map(n => ['minecraft:' + n, {}]);
  const SOFT = /(^|_)(air|water|lava|grass|short_grass|tall_grass|fern|flower|sapling|tulip|dandelion|poppy|orchid|allium|bluet|daisy|cornflower|rose|peony|lilac|bush|wheat|carrots|potatoes|beetroots|vines?|torch|rail|carpet|sign|banner|button|lever|pressure_plate|wire|kelp|seagrass|coral|fire|ladder|cobweb|litter|petals|roots|sprouts|dripleaf|cane|door|snow|lichen|lantern|chain|candle|mushroom)$/;
  const GLOW = { lava: 15, glowstone: 15, sea_lantern: 15, shroomlight: 15, jack_o_lantern: 15, lantern: 15, beacon: 15, froglight: 15, redstone_lamp: 15, torch: 14, end_rod: 14, campfire: 15, magma_block: 3, soul_torch: 10, soul_lantern: 10 };
  const HARM = /^(lava|fire|soul_fire|magma_block|cactus|sweet_berry_bush|campfire)$/;
  const HARD = /^(bedrock|barrier|end_portal_frame|command_block|structure_block|reinforced_deepslate)$/;
  const bare = name => String(name || '').replace(/^[\w.-]+:/, '');
  const STACK = 64, BAG = 36;
  // Зомби — те же части, что у скина игрока, только нарисованные здесь.
  function zombieSkin() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const fill = (col, ...rects) => { for (const [a, b, w, h] of rects) for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const k = .85 + hash2(a + i, b + j, 77) * .3; x.fillStyle = `rgb(${col.map(v => Math.round(v * k))})`; x.fillRect(a + i, b + j, 1, 1); } };
    fill([82, 130, 64], [0, 0, 32, 16], [40, 16, 16, 16]);
    fill([45, 150, 160], [16, 16, 24, 16]);
    fill([56, 62, 150], [0, 16, 16, 16]);
    x.fillStyle = '#1b2a14'; x.fillRect(1, 11, 2, 1); x.fillRect(5, 11, 2, 1); x.fillRect(9, 11, 2, 1); x.fillRect(13, 11, 2, 1);
    return c;
  }
  function porkArt() {
    const c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d');
    for (let y = 0; y < W; y++) for (let i = 0; i < W; i++) {
      const d = Math.hypot((i - 8) / 6.5, (y - 8) / 4.6); if (d > 1) continue;
      const k = .85 + hash2(i, y, 5) * .3, edge = d > .8;
      x.fillStyle = edge ? `rgb(${[150, 70, 70].map(v => v * k)})` : `rgb(${[238, 140, 140].map(v => v * k)})`; x.fillRect(i, y, 1, 1);
    }
    x.fillStyle = '#f5e9dc'; x.fillRect(4, 6, 2, 3);
    return c;
  }
  const same = (a, b) => a && b && a.tile === b.tile && a.kind === b.kind && (a.food || '') === (b.food || '');

  let game = null;
  // world — для «Моего мира»: { onFlush(cells) → Promise<{result}>, busy } — постройки уходят в настоящий мир.
  // coop — связь из coop.js: хозяин зовёт друзей, гость играет в присланном мире хозяина.
  function open({ host, id, view: given, biome, skin, onClose, onFlush, busy, coop }) {
    close();
    const snap = coop?.role === 'guest' ? coop.snapshot : null, persist = !snap;
    const slice = snap ? snap.slice || null : given;
    const map = slice ? fromView(slice) : grow(snap ? snap.id : id, snap ? snap.biome : biome);
    const names = slice ? slice.names || [] : GEN_NAMES, writes = !!(slice && onFlush && names.length);
    const key = `osy.game.${id}`;
    const root = document.createElement('div');
    root.className = 'game'; root.tabIndex = -1;
    root.innerHTML = `<canvas class="game-canvas"></canvas>
      <div class="game-top"><p class="game-hint"></p>
        <div class="switch game-mode" role="group" aria-label="${t('Режим')}"><button data-mode="survival">${t('Выживание')}</button><button data-mode="creative">${t('Творческий')}</button></div>
        ${coop?.role === 'host' ? `<div class="game-call"><button class="ghost game-invite">${t('Позвать друга')}</button><div class="game-friends" hidden></div></div>` : ''}<button class="ghost game-bag">${t('Инвентарь')}</button><button class="ghost game-exit">${t('Выйти')}</button></div>
      <p class="game-note" hidden></p>
      <div class="game-hearts" aria-live="polite"></div>
      <div class="game-bar" role="toolbar" aria-label="${t('Блоки')}"></div>
      <div class="game-inv" hidden><div class="game-inv-box"><h2>${t('Инвентарь')}</h2><div class="game-grid game-main"></div><div class="game-grid game-hot"></div><div class="game-all-wrap"><h3>${t('Все блоки')}</h3><div class="game-grid game-all"></div></div></div></div>
      <div class="game-dead" hidden><div><h2>${t('Вы погибли')}</h2><p>${t('Вещи остались там, где вы упали.')}</p><button class="primary game-again">${t('Возродиться')}</button></div></div>
      <div class="game-cursor" hidden></div>`;
    host.append(root);
    const $ = s => root.querySelector(s);
    const canvas = $('canvas'), ctx = canvas.getContext('2d'), bar = $('.game-bar');
    const me = { x: map.spawn.x, y: map.spawn.y, vx: 0, vy: 0, w: .6, h: 1.8, speed: WALK, ground: false, dir: 1, step: 0, swing: 0, peak: map.spawn.y, hp: 20, hurtAt: -1e9, healAt: 0, fly: false, dead: false, stun: 0 };
    const inv = Array.from({ length: BAG }, () => null);
    let pick = 0, mode = 'survival', cursorItem = null;
    const stash = [], edits = new Map(), dirty = new Set(), firstTile = map.tile.slice(), firstKind = map.kind.slice();

    // Что за блок у каждой плитки: по клеткам мира, а для остальных — по имени.
    const tileCount = map.tiles.length / 1024, tileKind = new Uint8Array(tileCount + 1).fill(255);
    for (let i = 0; i < map.tile.length; i++) if (map.tile[i] && tileKind[map.tile[i]] === 255) tileKind[map.tile[i]] = map.kind[i];
    const nameOf = tile => bare(names[tile - 1]?.[0]);
    for (let n = 1; n <= tileCount; n++) if (tileKind[n] === 255) { const b = nameOf(n); tileKind[n] = /leaves$/.test(b) ? 3 : /(_log|_wood|_stem|_hyphae)$/.test(b) ? 2 : SOFT.test(b) ? 0 : 1; }
    const glowOf = tile => { const b = nameOf(tile); return GLOW[b] || (/torch$/.test(b) ? 14 : /lantern$/.test(b) ? 15 : 0); };
    const findTile = name => { const i = names.findIndex(([n, p]) => bare(n) === name && !Object.keys(p || {}).length); return i >= 0 ? i + 1 : 0; };
    const DIRT = findTile('dirt'), COBBLE = findTile('cobblestone');
    // Как в игре: с дёрна падает земля, с камня — булыжник, с листвы — ничего.
    const dropOf = tile => { const b = nameOf(tile); if (b === 'grass_block' && DIRT) return DIRT; if (b === 'stone' && COBBLE) return COBBLE; if (/leaves$/.test(b)) return 0; return tile; };
    const isWater = i => /water|kelp|seagrass/.test(nameOf(map.tile[i]));

    // В гостях: правки хозяина поверх его мира, встаём рядом с ним.
    if (snap) {
      for (const e of snap.edits) {
        if (!Array.isArray(e)) continue;
        const [i, tile, kind, placed] = e;
        if (!Number.isInteger(i) || i < 0 || i >= map.tile.length || map.fixed[i] || !Number.isInteger(tile) || tile < 0 || tile > tileCount) continue;
        map.tile[i] = tile; map.kind[i] = kind & 3; map.placed[i] = placed ? 1 : 0; map.emit.delete(i); edits.set(i, [i, tile, kind & 3, placed ? 1 : 0]);
      }
      for (const g of Array.isArray(snap.glow) ? snap.glow : []) if (Array.isArray(g) && map.tile[g[0]]) map.emit.set(g[0], clamp(g[1] | 0, 0, 15));
      if (Array.isArray(snap.at) && Number.isFinite(snap.at[0]) && Number.isFinite(snap.at[1])) { me.x = clamp(snap.at[0] + 1, 1, map.cols - 1); me.y = clamp(snap.at[1], 2, map.rows - 1); }
    }
    // Прошлые раскопки этой сборки, пока мир в игре не менялся.
    if (persist) try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved?.base === map.base) {
        for (const e of saved.edits || []) edits.set(e[0], e);
        for (const [i, tile, kind, placed] of saved.edits || []) if (i >= 0 && i < map.tile.length && !map.fixed[i] && tile <= tileCount) { map.tile[i] = tile; map.kind[i] = kind & 3; map.placed[i] = placed ? 1 : 0; map.emit.delete(i); }
        for (const [i, glow] of saved.glow || []) if (map.tile[i]) map.emit.set(i, clamp(glow, 0, 15));
        if (Array.isArray(saved.pos)) { me.x = clamp(+saved.pos[0] || me.x, 1, map.cols - 1); me.y = clamp(+saved.pos[1] || me.y, 2, map.rows - 1); }
        for (const i of saved.dirty || []) if (edits.has(i)) dirty.add(i);
      }
      if (saved) {
        pick = clamp(saved.pick | 0, 0, 8);
        if (saved.mode === 'creative') mode = 'creative';
        if (saved.hp > 0) me.hp = clamp(saved.hp | 0, 1, 20);
        (saved.bag || []).slice(0, BAG).forEach((s, i) => {
          if (!s || !(s.n > 0)) return;
          const tile = s.food ? 0 : names.findIndex(([n, p]) => n + JSON.stringify(p) === s.block) + 1;
          if (s.food === 'pork') inv[i] = { tile: 0, kind: 0, n: Math.min(STACK, s.n), food: 'pork' };
          else if (tile) inv[i] = { tile, kind: tileKind[tile], n: Math.min(STACK, s.n), glow: s.glow || glowOf(tile) };
          else stash.push(s);
        });
        for (const s of saved.stash || []) stash.push(s);
      }
    } catch {}
    function save() {
      if (!persist) return;
      try { localStorage.setItem(key, JSON.stringify({ base: map.base, edits: [...edits.values()], glow: [...map.emit].filter(([i]) => map.placed[i]), bag: inv.map(s => s && (s.food ? { food: s.food, n: s.n } : { block: names[s.tile - 1] ? names[s.tile - 1][0] + JSON.stringify(names[s.tile - 1][1]) : '', n: s.n, glow: s.glow })), stash, pos: [Math.round(me.x * 100) / 100, Math.round(me.y * 100) / 100], pick, mode, hp: me.hp, dirty: [...dirty] })); } catch {}
    }

    // ---------- картинки ----------
    const art = [];
    const tileArt = n => {
      if (!n || n > tileCount) return null;
      if (art[n]) return art[n];
      const c = document.createElement('canvas'); c.width = c.height = W;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(map.tiles.buffer.slice(map.tiles.byteOffset + (n - 1) * 1024, map.tiles.byteOffset + n * 1024)), W, W), 0, 0);
      return art[n] = c;
    };
    const pork = porkArt(), zombie = zombieSkin();
    const itemArt = item => item?.food ? pork : tileArt(item?.tile);
    const dimmed = new Map();
    const dimArt = (n, k) => {
      const keyD = n * 16 + k; if (dimmed.has(keyD)) return dimmed.get(keyD);
      const src = tileArt(n); if (!src) return null;
      const c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d');
      x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(8,10,16,${.35 + k * .05})`; x.fillRect(0, 0, W, W);
      dimmed.set(keyD, c); return c;
    };
    const front = document.createElement('canvas'), back = document.createElement('canvas');
    front.width = back.width = map.cols * W; front.height = back.height = map.rows * W;
    const fx = front.getContext('2d'), bx = back.getContext('2d');
    function paintBack(i) {
      const c = i % map.cols, r = (i - c) / map.cols;
      bx.clearRect(c * W, r * W, W, W);
      if (map.layers) {
        const L = map.layers;
        if (!L.sky[i]) { bx.fillStyle = '#0d0d11'; bx.fillRect(c * W, r * W, W, W); }
        for (let n = L.n - 1; n >= 0; n--) { const j = i * L.n + n; if (L.back[j]) { const img = dimArt(L.back[j], Math.min(7, Math.round(L.depth[j] / L.deep * 7))); if (img) bx.drawImage(img, c * W, r * W); } }
      } else if (map.back[i]) { const img = dimArt(map.back[i], 2); if (img) bx.drawImage(img, c * W, r * W); }
    }
    function paintFront(i) {
      const c = i % map.cols, r = (i - c) / map.cols;
      fx.clearRect(c * W, r * W, W, W);
      const img = tileArt(map.tile[i]); if (img) fx.drawImage(img, c * W, r * W);
    }
    for (let i = 0; i < map.tile.length; i++) { paintBack(i); paintFront(i); }

    // ---------- свет ----------
    // Два канала, как в Minecraft: небо и огонь. Свет пересчитывается после каждой правки.
    const size = map.cols * map.rows, skyL = new Uint8Array(size), fireL = new Uint8Array(size);
    const shade = document.createElement('canvas'); shade.width = map.cols; shade.height = map.rows;
    const sx = shade.getContext('2d'), shadeData = sx.createImageData(map.cols, map.rows);
    const cost = i => { const k = map.kind[i]; return k === 1 || (k === 2 && map.placed[i]) ? 4 : k === 3 ? 2 : 1; };
    function spread(level, queue) {
      while (queue.length) {
        const i = queue.pop(), v = level[i], c = i % map.cols;
        for (const j of [c ? i - 1 : -1, c < map.cols - 1 ? i + 1 : -1, i - map.cols, i + map.cols]) {
          if (j < 0 || j >= size) continue;
          const next = v - cost(j);
          if (next > level[j]) { level[j] = next; queue.push(j); }
        }
      }
    }
    let lightKey = '';
    function relight() {
      skyL.fill(0); fireL.fill(0);
      const seeds = [];
      for (let c = 0; c < map.cols; c++) {
        if (!map.skyTop[c]) continue;
        let v = 15;
        for (let r = 0; r < map.rows && v > 0; r++) {
          const i = r * map.cols + c, k = map.kind[i];
          if (k === 1 || (k === 2 && map.placed[i])) break;
          if (k === 3) v -= 2;
          if (v <= 0) break;
          skyL[i] = v; seeds.push(i);
        }
      }
      spread(skyL, seeds);
      const fires = [];
      for (const [i, v] of map.emit) { fireL[i] = v; fires.push(i); }
      spread(fireL, fires);
      lightKey = '';
    }
    const hourNow = () => map.hour ?? (new Date().getHours() + new Date().getMinutes() / 60);
    const dayLight = () => { const h = hourNow(); return h < 5 || h >= 21 ? .55 : h < 7 || h >= 19 ? .8 : 1; };
    const brightAt = (c, r) => { if (c < 0 || r < 0 || c >= map.cols || r >= map.rows) return 0; const i = r * map.cols + c; return Math.max(skyL[i] / 15 * dayLight(), fireL[i] / 15); };
    function shadeFor() {
      const pc = Math.floor(me.x), pr = Math.floor(me.y - 1), keyL = `${pc},${pr}`;
      if (keyL === lightKey) return;
      lightKey = keyL;
      const day = dayLight(), d = shadeData.data;
      for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
        const i = r * map.cols + c;
        // Вокруг игрока всегда немного видно — как в Террарии.
        const near = Math.max(0, 1 - Math.hypot(c + .5 - me.x, r + .5 - (me.y - 1)) / 7) * .62;
        const b = Math.max(skyL[i] / 15 * day, fireL[i] / 15, near, .025);
        d[i * 4] = 6; d[i * 4 + 1] = 7; d[i * 4 + 2] = 14; d[i * 4 + 3] = Math.round((1 - Math.pow(b, .75)) * 250);
      }
      sx.putImageData(shadeData, 0, 0);
    }
    relight();

    // ---------- столкновения и движение ----------
    const solidAt = (c, r) => {
      if (c < 0 || c >= map.cols || r >= map.rows) return true;
      if (r < 0) return false;
      const i = r * map.cols + c, k = map.kind[i];
      return k === 1 || (k > 1 && map.placed[i] === 1);
    };
    const hits = (e, x, y) => {
      for (let r = Math.floor(y - e.h + .001); r <= Math.floor(y - .001); r++) for (let c = Math.floor(x - e.w / 2 + .001); c <= Math.floor(x + e.w / 2 - .001); c++) if (solidAt(c, r)) return true;
      return false;
    };
    const touching = (e, test) => {
      for (let r = Math.floor(e.y - e.h + .05); r <= Math.floor(e.y - .05); r++) for (let c = Math.floor(e.x - e.w / 2 + .05); c <= Math.floor(e.x + e.w / 2 - .05); c++) if (c >= 0 && r >= 0 && c < map.cols && r < map.rows && test(r * map.cols + c)) return true;
      return false;
    };
    const unstuck = e => { for (let k = 0; k < map.rows && hits(e, e.x, e.y); k++) e.y -= 1; };
    unstuck(me); me.peak = me.y;
    // want — куда идти (-1…1), up — прыжок или подъём, down — спуск в полёте. Возвращает высоту падения.
    function physics(e, dt, want, up, down) {
      const wet = touching(e, isWater), control = e.stun > 0 ? .08 : 1;
      e.stun = Math.max(0, e.stun - dt);
      e.vx += (want * e.speed * (wet ? .6 : 1) - e.vx) * Math.min(1, dt * (e.ground || e.fly ? 18 : 6) * control);
      if (e.fly) e.vy += (((down ? 1 : 0) - (up ? 1 : 0)) * 7 - e.vy) * Math.min(1, dt * 10);
      else if (wet) { e.vy = Math.min(3, e.vy + GRAVITY * .25 * dt); if (up) e.vy = Math.max(-4.2, e.vy - 40 * dt); }
      else { if (up && e.ground) { e.vy = -JUMP; e.ground = false; } e.vy = Math.min(FALL, e.vy + GRAVITY * dt); }
      e.blocked = false;
      const nx = e.x + e.vx * dt;
      if (hits(e, nx, e.y)) {
        // В ступеньку в один блок заходим сами.
        if (e.ground && want && !hits(e, nx, e.y - 1) && !hits(e, e.x, e.y - 1)) { e.y -= 1; e.x = nx; }
        else { e.vx = 0; e.blocked = true; }
      } else e.x = nx;
      const ny = e.y + e.vy * dt, was = e.ground;
      let fell = 0;
      if (hits(e, e.x, ny)) {
        if (e.vy > 0) { e.y = Math.floor(ny - .001); while (hits(e, e.x, e.y)) e.y -= .0625; e.ground = true; if (!was) { fell = e.y - e.peak; } }
        else e.y = Math.ceil(ny - e.h) + e.h;
        e.vy = 0;
      } else { e.y = ny; e.ground = false; }
      if (e.ground || wet || e.fly) e.peak = e.y; else e.peak = Math.min(e.peak, e.y);
      e.step += Math.abs(e.vx) * dt * 2.4;
      return wet ? 0 : fell;
    }
    const pressed = (...list) => list.some(k => keys.has(k));
    function move(dt) {
      if (me.dead || bagOpen()) { physics(me, dt, 0, false, false); return; }
      const want = (pressed('d', 'arrowright', 'в') ? 1 : 0) - (pressed('a', 'arrowleft', 'ф') ? 1 : 0);
      if (want) me.dir = want;
      const fell = physics(me, dt, want, pressed(' ', 'w', 'arrowup', 'ц'), pressed('s', 'arrowdown', 'ы', 'shift'));
      if (fell > 3.5) hurt(Math.floor(fell - 3), 0);
      else if (fell > 1.5) sound('thud', .3);
      if (me.y > map.rows + 4) respawnAt();
    }
    const respawnAt = () => { me.x = map.spawn.x; me.y = map.spawn.y; me.vx = me.vy = 0; unstuck(me); me.peak = me.y; };

    // ---------- здоровье ----------
    const hearts = $('.game-hearts');
    function drawHearts() {
      hearts.hidden = mode !== 'survival';
      hearts.innerHTML = Array.from({ length: 10 }, (_, k) => `<i class="${me.hp >= (k + 1) * 2 ? 'full' : me.hp === k * 2 + 1 ? 'half' : ''}"></i>`).join('');
      hearts.setAttribute('aria-label', t('Здоровье: {{n}} из 20', { n: me.hp }));
    }
    function hurt(amount, from) {
      if (mode !== 'survival' || me.dead || performance.now() - me.hurtAt < 500) return;
      me.hp = Math.max(0, me.hp - amount); me.hurtAt = performance.now();
      if (from) { me.vx = from * 7; me.vy = -5; me.stun = .3; me.ground = false; }
      sound('thud', .9); drawHearts();
      if (!me.hp) die();
    }
    function die() {
      me.dead = true; digging = null; mouse.left = false;
      // Всё, что было с собой, остаётся на месте гибели.
      inv.forEach((item, k) => { if (item) { drops.push({ item, x: me.x + (Math.random() - .5), y: me.y - 1, vx: (Math.random() - .5) * 6, vy: -4 - Math.random() * 3, age: -1.5 }); inv[k] = null; } });
      drawBar(); save();
      $('.game-dead').hidden = false; $('.game-again').focus();
      sound('err');
    }
    $('.game-again').onclick = () => { me.dead = false; me.hp = 20; respawnAt(); drawHearts(); $('.game-dead').hidden = true; root.focus(); save(); };

    // ---------- предметы ----------
    const drops = [];
    function give(item, count = item.n || 1) {
      while (count > 0) {
        let slot = inv.findIndex(s => same(s, item) && s.n < STACK);
        if (slot < 0) slot = inv.findIndex(s => !s);
        if (slot < 0) break;
        if (!inv[slot]) inv[slot] = { tile: item.tile, kind: item.kind, glow: item.glow || 0, n: 0, ...(item.food ? { food: item.food } : {}) };
        const add = Math.min(count, STACK - inv[slot].n); inv[slot].n += add; count -= add;
      }
      drawBar(); if (!bagOpen()) {} else drawBag();
      return count;
    }
    function dropItem(item, c, r) { drops.push({ item, x: c + .5, y: r + .6, vx: (Math.random() - .5) * 2, vy: -3, age: 0 }); }
    function updateDrops(dt) {
      for (let k = drops.length - 1; k >= 0; k--) {
        const d = drops[k]; d.age += dt;
        const dx = me.x - d.x, dy = (me.y - .9) - d.y, far = Math.hypot(dx, dy);
        if (!me.dead && d.age > .4 && far < 3.3) {
          if (far < .8) { const left = give(d.item, d.item.n); if (left < d.item.n) sound('pick'); if (left) d.item = { ...d.item, n: left }; else { drops.splice(k, 1); continue; } }
          d.vx = dx / far * 8; d.vy = dy / far * 8;
        } else { d.vy = Math.min(14, d.vy + GRAVITY * dt); d.vx *= .9; }
        const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
        if (!solidAt(Math.floor(nx), Math.floor(d.y - .1))) d.x = nx; else d.vx = 0;
        if (solidAt(Math.floor(d.x), Math.floor(ny))) { d.y = Math.floor(ny) - .001; d.vy = 0; } else d.y = ny;
        if (d.age > 300 || d.y > map.rows + 2) drops.splice(k, 1);
      }
    }

    // ---------- мобы ----------
    const mobs = [];
    let spawnAt = 0;
    function spot(c, near) {
      let best = null;
      for (let r = Math.max(3, near - 14); r <= Math.min(map.rows - 1, near + 14); r++) {
        if (!solidAt(c, r) || solidAt(c, r - 1) || solidAt(c, r - 2) || r >= map.rows) continue;
        const i = (r - 1) * map.cols + c; if (isWater(i) || isWater(i - map.cols)) continue;
        if (!best || Math.abs(r - near) < Math.abs(best - near)) best = r;
      }
      return best;
    }
    function spawn(type, c, r) {
      const m = type === 'pig' ? { type, w: .9, h: .9, speed: 1.6, hp: 10 } : { type, w: .6, h: 1.9, speed: 2.4, hp: 20 };
      mobs.push(Object.assign(m, { x: c + .5, y: r, vx: 0, vy: 0, ground: false, dir: 1, step: 0, want: 0, think: 0, hurtAt: -1e9, hitAt: 0, flee: 0, stun: 0, peak: r, burn: 0 }));
    }
    function populate(now) {
      // Вместе играют без мобов: у каждого были бы свои, и они бы не совпадали.
      if (coop && (snap || others.size)) { if (mobs.length) mobs.length = 0; return; }
      if (now < spawnAt) return; spawnAt = now + 2500;
      for (let k = mobs.length - 1; k >= 0; k--) if (Math.abs(mobs[k].x - me.x) > 42) mobs.splice(k, 1);
      const side = Math.random() < .5 ? -1 : 1, c = Math.floor(me.x + side * (12 + Math.random() * 12));
      if (c < 1 || c >= map.cols - 1) return;
      const r = spot(c, Math.floor(me.y)); if (r === null) return;
      const light = brightAt(c, r - 1), sky = skyL[(r - 1) * map.cols + c];
      const count = type => mobs.filter(m => m.type === type).length;
      if (mode === 'survival' && light < .45 && count('zombie') < 4) spawn('zombie', c, r);
      else if (sky >= 12 && dayLight() > .9 && count('pig') < 3 && /grass_block|dirt/.test(nameOf(map.tile[r * map.cols + c]))) spawn('pig', c, r);
    }
    function think(m, now, dt) {
      const dx = me.x - m.x, hunting = m.type === 'zombie' && mode === 'survival' && !me.dead && Math.abs(dx) < 18 && Math.abs(me.y - m.y) < 8;
      let want = 0;
      if (hunting) want = Math.abs(dx) > .3 ? Math.sign(dx) : 0;
      else if (m.flee > now) want = -Math.sign(dx) || 1;
      else { if (now > m.think) { m.think = now + 1500 + Math.random() * 3000; m.want = [-1, 0, 0, 1][Math.floor(Math.random() * 4)]; } want = m.want * .5; }
      m.speed = m.type === 'pig' ? (m.flee > now ? 3.4 : 1.6) : 2.4;
      if (want) m.dir = Math.sign(want);
      physics(m, dt, want, m.blocked && m.ground, false);
      // Днём на открытом небе зомби горят.
      const head = Math.floor(m.y - m.h + .2) * map.cols + Math.floor(m.x);
      m.burn = m.type === 'zombie' && dayLight() > .9 && skyL[head] >= 13;
      if (m.burn && now - m.hurtAt > 1000) strike(m, 2, 0, now, true);
      if (hunting && Math.abs(dx) < (m.w + me.w) / 2 + .2 && m.y - m.h < me.y && me.y - me.h < m.y && now - m.hitAt > 1000) { m.hitAt = now; hurt(3, Math.sign(dx) || 1); }
    }
    function strike(m, damage, from, now, quiet) {
      m.hp -= damage; m.hurtAt = now;
      if (from) { m.vx = from * 6; m.vy = -4; m.stun = .35; m.ground = false; }
      if (m.type === 'pig') m.flee = now + 3000;
      if (!quiet) sound('thud', .6);
      if (m.hp > 0) return;
      mobs.splice(mobs.indexOf(m), 1);
      for (let k = 0; k < 12; k++) bits.push({ color: m.type === 'pig' ? '#e9a1a1' : '#55804a', x: m.x * W + (Math.random() - .5) * 10, y: (m.y - m.h / 2) * W, vx: (Math.random() - .5) * 140, vy: -60 - Math.random() * 90, left: .5 + Math.random() * .4 });
      if (m.type === 'pig') drops.push({ item: { tile: 0, kind: 0, food: 'pork', n: 1 + (Math.random() < .5) }, x: m.x, y: m.y - .3, vx: 0, vy: -3, age: 0 });
    }
    function mobAt(wx, wy) { return mobs.find(m => Math.abs(wx - m.x) < m.w / 2 + .15 && wy > m.y - m.h - .1 && wy < m.y + .1); }

    // ---------- копать и строить ----------
    const mouse = { x: -1, y: -1, in: false, left: false, hit: false };
    let digging = null, repeat = 0;
    const bits = [];
    const sound = (name, arg) => window.osySound?.play(name, arg);
    const view = { x: 0, y: 0, px: 3, w: 0, h: 0 };
    const worldPoint = () => ({ x: (mouse.x / view.px + view.x) / W, y: (mouse.y / view.px + view.y) / W });
    function cellUnder() {
      if (!mouse.in) return null;
      const p = worldPoint(), c = Math.floor(p.x), r = Math.floor(p.y);
      if (c < 0 || r < 0 || c >= map.cols || r >= map.rows) return null;
      const reach = Math.hypot(c + .5 - me.x, r + .5 - (me.y - 1.1)) <= (mode === 'creative' ? REACH + 1.5 : REACH);
      return { c, r, i: r * map.cols + c, reach };
    }
    function record(i) {
      if (map.tile[i] === firstTile[i] && map.kind[i] === firstKind[i] && !map.placed[i]) edits.delete(i);
      else edits.set(i, [i, map.tile[i], map.kind[i], map.placed[i]]);
      if (writes) dirty.add(i);
      if (coop && !remoteApply) coop.send({ k: 'set', i, t: map.tile[i], d: map.kind[i], p: map.placed[i], e: map.emit.get(i) || 0 });
    }
    const breakable = i => map.tile[i] && !map.fixed[i] && (mode === 'creative' || !HARD.test(nameOf(map.tile[i])));
    function breakCell(i) {
      const tile = map.tile[i], kind = map.kind[i], glow = map.emit.get(i) || 0, c = i % map.cols, r = (i - c) / map.cols;
      if (mode === 'survival') { const got = dropOf(tile); if (got) dropItem({ tile: got, kind: got === tile ? kind : tileKind[got], glow, n: 1 }, c, r); }
      burst(i, tile);
      map.tile[i] = 0; map.kind[i] = 0; map.placed[i] = 0; map.emit.delete(i);
      paintFront(i); record(i);
      // Цветок или факел на блоке пропадает вместе с ним.
      const up = i - map.cols;
      if (up >= 0 && map.tile[up] && !map.kind[up] && !map.placed[up] && kind && !isWater(up)) { map.tile[up] = 0; map.emit.delete(up); paintFront(up); record(up); }
      sound('crack', kind === 3 ? 0 : 1);
      relight(); save();
    }
    function place(cell) {
      const item = inv[pick];
      if (!item || !cell.reach || me.dead) return false;
      const i = cell.i;
      if (map.tile[i] && (map.kind[i] || map.placed[i]) && !isWater(i)) return false;
      // Блок держится, если рядом есть другой блок или стена позади.
      const c = cell.c, r = cell.r, near = [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].some(([x, y]) => x >= 0 && y >= 0 && x < map.cols && y < map.rows && map.tile[y * map.cols + x] && (map.kind[y * map.cols + x] || map.placed[y * map.cols + x]));
      const wall = map.layers ? map.layers.back[i * map.layers.n] : map.back[i];
      if (!near && !wall) return false;
      const body = e => c + 1 > e.x - e.w / 2 && c < e.x + e.w / 2 && r + 1 > e.y - e.h && r < e.y;
      if (item.kind && (body(me) || mobs.some(body))) return false;
      map.tile[i] = item.tile; map.kind[i] = item.kind; map.placed[i] = 1;
      if (item.glow) map.emit.set(i, item.glow); else map.emit.delete(i);
      if (mode === 'survival' && --item.n <= 0) inv[pick] = null;
      paintFront(i); record(i); drawBar(); relight(); save();
      me.swing = 1; sound('thud', .22);
      return true;
    }
    function eat(item) {
      if (mode !== 'survival' || me.hp >= 20) return;
      me.hp = Math.min(20, me.hp + 6); if (--item.n <= 0) inv[pick] = null;
      drawBar(); drawHearts(); sound('ok'); save();
    }
    function burst(i, tile) {
      const img = tileArt(tile); if (!img) return;
      const c = i % map.cols, r = (i - c) / map.cols;
      for (let k = 0; k < 10; k++) bits.push({ img, sx: (k % 4) * 4, sy: Math.floor(k / 4) * 4, x: c * W + 2 + Math.random() * 12, y: r * W + 2 + Math.random() * 12, vx: (Math.random() - .5) * 120, vy: -40 - Math.random() * 110, left: .45 + Math.random() * .5 });
    }
    function dig(dt) {
      const cell = cellUnder();
      if (!mouse.left || mouse.hit || me.dead || !cell || !cell.reach || !breakable(cell.i)) { digging = null; return; }
      me.dir = cell.c + .5 >= me.x ? 1 : -1; me.swing = 1;
      // В творческом режиме блок исчезает сразу.
      if (mode === 'creative') { repeat -= dt; if (repeat <= 0) { breakCell(cell.i); repeat = .18; } digging = null; return; }
      if (!digging || digging.i !== cell.i) digging = { i: cell.i, done: 0, tick: 0 };
      const need = DIG[map.kind[cell.i]] * (map.placed[cell.i] ? .7 : 1) * (/stone|ore|deepslate|cobble|brick|obsidian/.test(nameOf(map.tile[cell.i])) ? 1.6 : 1);
      digging.done += dt / need; digging.tick += dt;
      if (digging.tick > .22 && digging.done < 1) { digging.tick = 0; sound('paint'); }
      if (digging.done >= 1) { breakCell(cell.i); digging = null; }
    }

    // ---------- рисунок ----------
    let skinImg = null;
    window.osySkin?.load(skin).then(img => { skinImg = img; }).catch(() => {});
    // Человечек сбоку: дальние рука и нога темнее, голова смотрит на look.
    function figure(img, e, walk, arm, farArm, look, filter) {
      const x = Math.round(e.x * W), y = Math.round(e.y * W);
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1); if (filter) ctx.filter = filter;
      const part = (sx, sy, w, h, px, py, ang, dark = 0) => {
        ctx.save(); ctx.translate(px, py); if (ang) ctx.rotate(ang);
        ctx.drawImage(img, sx, sy, w, h, -w / 2, 0, w, h);
        if (img.height >= 64 && img !== zombie) ctx.drawImage(img, sx, sy + 16, w, h, -w / 2, 0, w, h);
        if (dark) { ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(-w / 2, 0, w, h); }
        ctx.restore();
      };
      part(0, 20, 4, 12, 0, -12, -walk, .28);
      part(40, 20, 4, 12, 0, -22, farArm, .28);
      part(16, 20, 4, 12, 0, -24, 0);
      part(0, 20, 4, 12, 0, -12, walk);
      ctx.save(); ctx.translate(0, -24); ctx.rotate(look);
      ctx.drawImage(img, 0, 8, 8, 8, -4, -8, 8, 8); if (img !== zombie) ctx.drawImage(img, 32, 8, 8, 8, -4.5, -8.5, 9, 9);
      ctx.restore();
      part(40, 20, 4, 12, 0, -22, arm);
      ctx.restore();
    }
    // ---------- вместе ----------
    const others = new Map();   // метка игрока -> его человечек
    let remoteApply = false, relightSoon = false, posAt = 0, sentAt = 0, lastPos = '', ended = false;
    function onPeer(tag, info) {
      const old = others.get(tag);
      if (!info) { if (old) { old.label.remove(); others.delete(tag); note(t('{{name}} вышел из игры', { name: old.name })); } return; }
      if (old) return;
      const label = document.createElement('div'); label.className = 'game-name'; label.textContent = info.name || t('Игрок'); root.append(label);
      const o = { name: info.name || t('Игрок'), label, img: null, x: me.x, y: me.y, tx: me.x, ty: me.y, dir: 1, w: BODY.w, h: BODY.h, step: 0, walk: false, ground: true, chop: false, held: 0, seen: false };
      window.osySkin?.load(info.skin || window.osySkin.starter(o.name)).then(img => { o.img = img; }).catch(() => {});
      others.set(tag, o);
      if (snap && tag === 'h') return;
      note(t('{{name}} зашёл в игру', { name: o.name }));
      if (coop.role === 'host') { mobs.length = 0; sound('ok'); }
    }
    function onMove(tag, m) {
      const o = others.get(tag), x = +m.x, y = +m.y; if (!o || !Number.isFinite(x) || !Number.isFinite(y)) return;
      o.tx = clamp(x, 0, map.cols); o.ty = clamp(y, 0, map.rows + 4);
      if (!o.seen) { o.x = o.tx; o.y = o.ty; o.seen = true; }
      o.dir = m.dir === -1 ? -1 : 1; o.walk = !!m.w; o.ground = !!m.g; o.chop = !!m.c;
      o.held = Number.isInteger(m.h) && m.h > 0 && m.h <= tileCount ? m.h : 0;
    }
    // Чужая правка блока. Хозяин проверяет её и только потом передаёт остальным.
    function applySet(m) {
      const i = m.i, tile = m.t, kind = m.d, placed = m.p ? 1 : 0, glow = m.e | 0;
      if (!Number.isInteger(i) || i < 0 || i >= map.tile.length || map.fixed[i] || !Number.isInteger(tile) || tile < 0 || tile > tileCount || ![0, 1, 2, 3].includes(kind) || glow < 0 || glow > 15) return false;
      const old = map.tile[i];
      if (old === tile && map.kind[i] === kind && map.placed[i] === placed) return true;
      remoteApply = true;
      map.tile[i] = tile; map.kind[i] = kind; map.placed[i] = placed;
      if (glow && tile) map.emit.set(i, glow); else map.emit.delete(i);
      paintFront(i); record(i);
      remoteApply = false;
      const c = i % map.cols, r = (i - c) / map.cols, near = Math.hypot(c + .5 - me.x, r + .5 - me.y) < 14;
      if (old && !tile && near) { burst(i, old); sound('crack', .4); } else if (tile && near) sound('thud', .15);
      if (digging?.i === i) digging = null;
      relightSoon = true;
      return true;
    }
    function sendPos(now) {
      if (!coop || now - posAt < 70) return;
      posAt = now;
      const p = { k: 'pos', x: Math.round(me.x * 100) / 100, y: Math.round(me.y * 100) / 100, dir: me.dir, w: Math.abs(me.vx) > .3 ? 1 : 0, g: me.ground ? 1 : 0, c: digging || me.swing > .3 ? 1 : 0, h: inv[pick]?.tile || 0 };
      const key = JSON.stringify(p);
      if (key === lastPos && now - sentAt < 1000) return;
      lastPos = key; sentAt = now; coop.send(p);
    }
    function drawOthers(dt, now) {
      for (const o of others.values()) {
        if (!o.seen) continue;
        const k = Math.min(1, dt * 12);
        o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k;
        if (o.walk) o.step += dt * 10;
        const walk = o.walk && o.ground ? Math.sin(o.step) * .7 : o.ground ? 0 : .35;
        const arm = o.chop ? -.7 - Math.abs(Math.sin(now / 70)) * .9 : walk;
        if (!o.img) { ctx.fillStyle = '#b0553f'; ctx.fillRect(Math.round(o.x * W) - 4, Math.round(o.y * W) - 32, 8, 32); continue; }
        figure(o.img, o, walk, arm, o.chop ? .2 : -walk, 0, '');
        const held = tileArt(o.held);
        if (held) { ctx.save(); ctx.translate(Math.round(o.x * W), Math.round(o.y * W)); ctx.scale(o.dir, 1); ctx.translate(0, -22); ctx.rotate(arm); ctx.drawImage(held, 0, 0, W, W, -3, 9, 6, 6); ctx.restore(); }
      }
    }
    function placeNames() {
      for (const o of others.values()) {
        o.label.hidden = !o.seen;
        o.label.style.transform = `translate(${Math.round((o.x * W - view.x) * view.px)}px, ${Math.round(((o.y - o.h) * W - view.y) * view.px - 6)}px) translate(-50%, -100%)`;
      }
    }
    const hurtFilter = when => performance.now() - when < 250 ? 'sepia(1) saturate(7) hue-rotate(-45deg) brightness(.9)' : '';
    function drawMe() {
      if (me.dead) return;
      if (!skinImg) { ctx.fillStyle = '#3b6fb6'; ctx.fillRect(Math.round(me.x * W) - 4, Math.round(me.y * W) - 32, 8, 32); return; }
      const walk = Math.abs(me.vx) > .3 && me.ground ? Math.sin(me.step) * .7 : me.ground ? 0 : .35;
      const chop = digging || (mouse.left && mode === 'creative' && cellUnder()?.reach) ? Math.abs(Math.sin(performance.now() / 70)) : me.swing, arm = chop ? -.7 - chop * .9 : walk;
      const p = worldPoint(), look = mouse.in ? clamp(Math.atan2(p.y - (me.y - 1.75), Math.abs(p.x - me.x) + .1) * .5, -.5, .5) : 0;
      figure(skinImg, me, walk, arm, chop ? .2 : -walk, look, hurtFilter(me.hurtAt));
      // Что в руке — маленький блок у кисти.
      const item = inv[pick], held = itemArt(item);
      if (held) {
        ctx.save(); ctx.translate(Math.round(me.x * W), Math.round(me.y * W)); ctx.scale(me.dir, 1); ctx.translate(0, -22); ctx.rotate(arm);
        ctx.drawImage(held, 0, 0, W, W, -3, 9, 6, 6); ctx.restore();
      }
    }
    function drawPig(m) {
      const x = Math.round(m.x * W), y = Math.round(m.y * W), legs = Math.abs(m.vx) > .2 ? Math.round(Math.sin(m.step * 1.5) * 1.5) : 0;
      ctx.save(); ctx.translate(x, y); ctx.scale(m.dir, 1); const f = hurtFilter(m.hurtAt); if (f) ctx.filter = f;
      const box = (col, a, b, w, h) => { ctx.fillStyle = col; ctx.fillRect(a, b, w, h); };
      box('#c98585', -6, -4, 2, 4 + legs); box('#c98585', 3, -4, 2, 4 - legs); box('#e7a0a0', -5, -4, 2, 4 - legs); box('#e7a0a0', 4, -4, 2, 4 + legs);
      box('#efaaa9', -7, -12, 14, 8); box('#e39a9a', -7, -6, 14, 2);
      box('#f1b0ae', 4, -15, 8, 8); box('#d98888', 11, -12, 3, 3); box('#9c4f55', 12, -11, 1, 1);
      box('#1a1a1a', 9, -13, 1, 1); box('#ffffff', 8, -13, 1, 1);
      ctx.restore();
    }
    function drawMob(m) {
      if (m.type === 'pig') return drawPig(m);
      const walk = Math.abs(m.vx) > .2 && m.ground ? Math.sin(m.step) * .6 : 0, reach = -1.45 + Math.sin(performance.now() / 300) * .08;
      figure(zombie, m, walk, reach, reach + .1, 0, hurtFilter(m.hurtAt) || (m.burn ? 'sepia(.8) saturate(3) brightness(1.15)' : ''));
    }
    function drawCrack(i, done) {
      const c = i % map.cols, r = (i - c) / map.cols, n = Math.ceil(done * 6);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      for (let k = 0; k < n * 5; k++) ctx.fillRect(c * W + Math.floor(hash2(k, i, 3) * 15), r * W + Math.floor(hash2(i, k, 4) * 15), 1 + (k % 3 === 0), 1);
    }
    let clouds = null;
    function sky() {
      const h = hourNow(), night = h < 5 || h >= 21, dusk = !night && (h < 7 || h >= 19);
      const nether = map.base.includes('the_nether') || slice?.dim === 'the_nether', g = ctx.createLinearGradient(0, 0, 0, view.h);
      const bands = nether ? ['#1f0808', '#541511'] : night ? ['#0f1730', '#2b4270'] : dusk ? ['#5a5090', '#eda066'] : ['#5c9bdc', '#c3e1f2'];
      g.addColorStop(0, bands[0]); g.addColorStop(1, bands[1]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, view.w, view.h);
      if (nether) return;
      clouds ||= Array.from({ length: 9 }, (_, k) => ({ x: hash2(k, 1, 9) * 1600, y: 10 + hash2(k, 2, 9) * 120, w: 30 + hash2(k, 3, 9) * 50 }));
      ctx.fillStyle = night ? 'rgba(81,100,143,.35)' : 'rgba(255,255,255,.75)';
      const drift = performance.now() / 400;
      for (const cl of clouds) { const x = ((cl.x - view.x * .3 + drift) % 1700 + 1700) % 1700 - 100; ctx.fillRect(Math.round(x), Math.round(cl.y - view.y * .15), Math.round(cl.w), 6); ctx.fillRect(Math.round(x + 8), Math.round(cl.y - view.y * .15 - 5), Math.round(cl.w - 16), 5); }
    }
    function frame(now) {
      raf = 0;
      if (!root.isConnected) return;
      if (!host.offsetParent || document.hidden) { last = 0; raf = requestAnimationFrame(frame); return; }
      const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60; last = now;
      const rect = host.getBoundingClientRect();
      view.px = rect.width > 1700 ? 4 : 3;
      const cw = Math.ceil(rect.width / view.px), ch = Math.ceil(rect.height / view.px);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      view.w = cw; view.h = ch;
      move(dt); dig(dt); updateDrops(dt); populate(now); sendPos(now);
      if (relightSoon) { relightSoon = false; relight(); }
      for (const m of [...mobs]) think(m, now, dt);
      // Огонь и лава жгут, если в них зайти.
      if (mode === 'survival' && !me.dead && touching(me, i => HARM.test(nameOf(map.tile[i])))) hurt(2, 0);
      if (mode === 'survival' && !me.dead && me.hp < 20 && now - me.hurtAt > 5000 && now > me.healAt) { me.hp++; me.healAt = now + 2000; drawHearts(); }
      if (me.swing > 0) me.swing = Math.max(0, me.swing - dt * 3.5);
      // Камера держит человечка чуть ниже середины и не выходит за края мира.
      const mw = map.cols * W, mh = map.rows * W;
      const tx = me.x * W - cw / 2, ty = (me.y - 1) * W - ch * .55;
      view.x += ((mw <= cw ? (mw - cw) / 2 : clamp(tx, 0, mw - cw)) - view.x) * Math.min(1, dt * 10);
      view.y += ((mh <= ch ? (mh - ch) / 2 : clamp(ty, 0, mh - ch)) - view.y) * Math.min(1, dt * 10);
      ctx.imageSmoothingEnabled = false;
      sky();
      const ox = Math.round(view.x), oy = Math.round(view.y);
      ctx.save(); ctx.translate(-ox, -oy);
      ctx.drawImage(back, 0, 0); ctx.drawImage(front, 0, 0);
      for (const m of mobs) drawMob(m);
      drawOthers(dt, now);
      drawMe();
      for (const d of drops) { const img = itemArt(d.item); if (img) ctx.drawImage(img, Math.round(d.x * W - 4), Math.round(d.y * W - 8 + Math.sin(d.age * 3) * 1.5), 8, 8); }
      for (let k = bits.length - 1; k >= 0; k--) {
        const b = bits[k]; b.vy += 500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.left -= dt;
        if (b.left <= 0) { bits.splice(k, 1); continue; }
        if (b.img) ctx.drawImage(b.img, b.sx, b.sy, 4, 4, Math.round(b.x), Math.round(b.y), 3, 3); else { ctx.fillStyle = b.color; ctx.fillRect(Math.round(b.x), Math.round(b.y), 2, 2); }
      }
      shadeFor();
      ctx.imageSmoothingEnabled = true; ctx.drawImage(shade, 0, 0, mw, mh); ctx.imageSmoothingEnabled = false;
      const cell = !me.dead && !bagOpen() && cellUnder();
      if (cell && cell.reach) {
        if (digging) drawCrack(digging.i, digging.done);
        ctx.strokeStyle = map.tile[cell.i] ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
        ctx.strokeRect(cell.c * W + .5, cell.r * W + .5, W - 1, W - 1);
      }
      ctx.restore();
      if (others.size) placeNames();
      if (now - me.hurtAt < 300) { ctx.fillStyle = `rgba(200,30,30,${.25 * (1 - (now - me.hurtAt) / 300)})`; ctx.fillRect(0, 0, cw, ch); }
      raf = requestAnimationFrame(frame);
    }
    let raf = 0, last = 0;

    // ---------- панель, инвентарь, режим ----------
    const label = item => item?.food ? t('Свиная отбивная') : (nameOf(item?.tile) || '').replaceAll('_', ' ');
    function slotHtml(item, k, on) {
      const b = document.createElement('button');
      b.className = 'game-slot' + (on ? ' on' : ''); b.dataset.k = k;
      b.title = item ? label(item) : '';
      b.setAttribute('aria-label', item ? `${label(item)}: ${item.n}` : t('Пусто'));
      const img = itemArt(item);
      if (img) { const c = document.createElement('canvas'); c.width = c.height = W; c.getContext('2d').drawImage(img, 0, 0); b.append(c); }
      if (item && (mode === 'survival' || item.food)) { const n = document.createElement('span'); n.textContent = item.n; b.append(n); }
      return b;
    }
    function drawBar() {
      bar.replaceChildren(...inv.slice(0, 9).map((s, k) => { const b = slotHtml(s, k, k === pick); b.onclick = () => { pick = k; drawBar(); root.focus(); }; return b; }));
    }
    const bag = $('.game-inv'), bagOpen = () => !bag.hidden, cursorBox = $('.game-cursor');
    function drawCursor() {
      cursorBox.hidden = !cursorItem; cursorBox.replaceChildren();
      if (cursorItem) cursorBox.append(slotHtml(cursorItem, -1));
    }
    function clickSlot(k, e) {
      const here = inv[k];
      if (e.shiftKey && here && !cursorItem) {
        // Быстрый перенос между панелью и рюкзаком.
        const range = k < 9 ? [9, BAG] : [0, 9];
        for (let j = range[0]; j < range[1] && inv[k]; j++) if (same(inv[j], here) && inv[j].n < STACK) { const add = Math.min(here.n, STACK - inv[j].n); inv[j].n += add; here.n -= add; if (!here.n) inv[k] = null; }
        for (let j = range[0]; j < range[1] && inv[k]; j++) if (!inv[j]) { inv[j] = here; inv[k] = null; }
      } else if (e.button === 2) {
        if (cursorItem && (!here || same(here, cursorItem)) && (here?.n || 0) < STACK) { if (!here) inv[k] = { ...cursorItem, n: 0 }; inv[k].n++; if (--cursorItem.n <= 0) cursorItem = null; }
        else if (!cursorItem && here) { const half = Math.ceil(here.n / 2); cursorItem = { ...here, n: half }; here.n -= half; if (!here.n) inv[k] = null; }
      } else if (cursorItem && same(here, cursorItem)) { const add = Math.min(cursorItem.n, STACK - here.n); here.n += add; cursorItem.n -= add; if (!cursorItem.n) cursorItem = null; }
      else { inv[k] = cursorItem; cursorItem = here; }
      sound('click'); drawBag(); drawBar(); save();
    }
    function drawBag() {
      const make = (from, to) => inv.slice(from, to).map((s, j) => { const k = from + j, b = slotHtml(s, k, k === pick); b.onclick = e => clickSlot(k, e); b.oncontextmenu = e => { e.preventDefault(); clickSlot(k, { button: 2, shiftKey: false }); }; return b; });
      $('.game-main').replaceChildren(...make(9, BAG)); $('.game-hot').replaceChildren(...make(0, 9));
      const all = $('.game-all-wrap'); all.hidden = mode !== 'creative';
      if (mode === 'creative' && !$('.game-all').childElementCount) {
        const list = [];
        for (let n = 1; n <= tileCount; n++) if (!HARD.test(nameOf(n)) || !slice) list.push({ tile: n, kind: tileKind[n], glow: glowOf(n), n: STACK });
        // Сначала обычные блоки, потом дерево и листва, в конце мелочь, вода и лава.
        const order = item => ({ 1: 0, 2: 1, 3: 2, 0: 3 })[item.kind] * 2 + (/water|lava|seagrass|kelp/.test(nameOf(item.tile)) ? 1 : 0);
        list.sort((a, b) => order(a) - order(b));
        list.push({ tile: 0, kind: 0, food: 'pork', n: STACK });
        $('.game-all').replaceChildren(...list.map(item => { const b = slotHtml(item, -1); b.querySelector('span')?.remove(); b.onclick = () => { cursorItem = cursorItem ? null : { ...item }; sound('pick'); drawCursor(); }; return b; }));
      }
      drawCursor();
    }
    function toggleBag(force) {
      const show = force ?? bag.hidden;
      bag.hidden = !show; keys.clear(); mouse.left = false; digging = null;
      if (show) drawBag();
      else if (cursorItem) { if (mode === 'survival') { const left = give(cursorItem); if (left) drops.push({ item: { ...cursorItem, n: left }, x: me.x, y: me.y - 1, vx: me.dir * 4, vy: -3, age: -.8 }); } cursorItem = null; drawCursor(); }
      root.focus();
    }
    bag.addEventListener('pointermove', e => { const r = root.getBoundingClientRect(); cursorBox.style.transform = `translate(${e.clientX - r.left - 22}px, ${e.clientY - r.top - 22}px)`; });
    bag.addEventListener('pointerdown', e => { if (e.target === bag) toggleBag(false); });
    $('.game-bag').onclick = () => toggleBag();
    function setMode(next) {
      mode = next; me.fly = false;
      root.querySelectorAll('.game-mode button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
      if (mode === 'creative') { for (let k = mobs.length - 1; k >= 0; k--) if (mobs[k].type === 'zombie') mobs.splice(k, 1); me.hp = 20; }
      $('.game-hint').textContent = mode === 'creative'
        ? t('A, D — идти · пробел дважды — полёт · E — инвентарь · левая кнопка — убрать блок · правая — поставить · 1–9 — блок')
        : t('A, D — идти · пробел — прыжок · E — инвентарь · левая кнопка — копать и бить · правая — поставить или съесть · 1–9 — блок');
      if (bagOpen()) { $('.game-all').replaceChildren(); drawBag(); }
      drawBar(); drawHearts(); save();
    }
    root.querySelectorAll('.game-mode button').forEach(b => { b.onclick = () => { setMode(b.dataset.mode); sound('click'); root.focus(); }; });

    // ---------- в настоящий мир ----------
    const noteBox = $('.game-note');
    let noteTimer = 0;
    function note(text, ms = 4500) { noteBox.textContent = text; noteBox.hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => { noteBox.hidden = true; }, ms); }
    let flushing = null, told = false;
    async function flush(final) {
      if (!writes || !dirty.size || flushing) return flushing;
      const cells = [...dirty].map(i => [i % map.cols, Math.floor(i / map.cols), map.tile[i]]), sent = new Set(dirty);
      flushing = onFlush(cells).then(res => {
        if (res?.result === 'ok' || res?.result === 'stale') for (const i of sent) dirty.delete(i);
        save();
        if (!final) {
          if (res?.result === 'ok' && !told) { told = true; note(t('Постройки сохраняются и в мире «{{name}}»', { name: slice.world })); }
          if (res?.result === 'busy') note(t('Пока Minecraft открыт, мир не меняется: постройки остаются здесь'));
          if (res?.result === 'stale') note(t('Мир изменился в Minecraft: эти постройки остались только в лаунчере'));
          if (res?.result === 'error') note(t('Не удалось записать в мир: {{why}}', { why: res.message || '' }));
        }
        return res;
      }).catch(() => null).finally(() => { flushing = null; });
      return flushing;
    }
    if (busy && writes) note(t('Пока Minecraft открыт, мир не меняется: постройки остаются здесь'), 7000);

    // ---------- ввод ----------
    const keys = new Set();
    let spaceAt = 0;
    const pos = e => { const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.in = true; };
    canvas.addEventListener('pointermove', pos);
    canvas.addEventListener('pointerleave', () => { mouse.in = false; mouse.left = false; });
    canvas.addEventListener('pointerdown', e => {
      pos(e); root.focus(); canvas.setPointerCapture(e.pointerId);
      if (me.dead) return;
      if (e.button === 0) {
        mouse.left = true; mouse.hit = false; repeat = 0;
        // Сначала бьём моба под курсором, если он рядом.
        const p = worldPoint(), m = mobAt(p.x, p.y);
        if (m && Math.hypot(m.x - me.x, (m.y - m.h / 2) - (me.y - .9)) < 3.8) { mouse.hit = true; me.swing = 1; me.dir = m.x >= me.x ? 1 : -1; strike(m, mode === 'creative' ? 20 : 4, me.dir, performance.now()); }
      }
      if (e.button === 2) { const item = inv[pick], cell = cellUnder(); if (item?.food) eat(item); else if (cell) place(cell); }
    });
    canvas.addEventListener('pointerup', e => { if (e.button === 0) { mouse.left = false; mouse.hit = false; } });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { e.preventDefault(); pick = (pick + (e.deltaY > 0 ? 1 : -1) + 9) % 9; drawBar(); }, { passive: false });
    const down = e => {
      if (!root.isConnected || document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') { e.preventDefault(); e.stopPropagation(); if (bagOpen()) toggleBag(false); else close(); return; }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if ((k === 'e' || k === 'у') && !me.dead) { e.preventDefault(); e.stopPropagation(); toggleBag(); return; }
      if (/^[1-9]$/.test(k)) { pick = +k - 1; drawBar(); if (bagOpen()) drawBag(); e.preventDefault(); e.stopPropagation(); return; }
      if (['a', 'd', 'w', 's', ' ', 'shift', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'ф', 'в', 'ц', 'ы'].includes(k)) {
        if (k === ' ' && !e.repeat && mode === 'creative') { const now = performance.now(); if (now - spaceAt < 300) { me.fly = !me.fly; me.vy = 0; spaceAt = 0; } else spaceAt = now; }
        if (!bagOpen()) keys.add(k);
        e.preventDefault(); e.stopPropagation();
      }
    };
    const up = e => keys.delete(e.key.toLowerCase());
    const blur = () => { keys.clear(); mouse.left = false; };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', blur);
    $('.game-exit').onclick = () => close();
    if (coop?.role === 'host') {
      const list = $('.game-friends');
      $('.game-invite').onclick = () => {
        if (!list.hidden) { list.hidden = true; return; }
        const friends = coop.friends();
        list.replaceChildren(...(friends.length ? friends.map(f => { const b = document.createElement('button'); b.className = 'menu-item'; b.textContent = f.nick; b.onclick = () => { list.hidden = true; coop.invite(f.id); note(t('Позвали {{name}}. Когда друг согласится, он появится здесь', { name: f.nick }), 7000); root.focus(); }; return b; }) : [Object.assign(document.createElement('p'), { textContent: t('Сейчас нет друзей в сети') })]));
        list.hidden = false;
      };
    }
    if (coop) coop.attach({
      onPeer,
      onMessage(from, m) { if (m.k === 'pos') { onMove(from, m); return true; } if (m.k === 'set') return applySet(m); return false; },
      onEnd(why) { if (ended) return; ended = true; note(why === 'end' ? t('Друг закончил игру') : t('Связь с другом прервалась'), 4000); setTimeout(() => { if (game === self) close(); }, 1800); },
      snapshot: () => ({ v: window.osyCoop.VERSION, slice: slice || null, id, biome, edits: [...edits.values()], glow: [...map.emit].filter(([i]) => map.placed[i]), at: [me.x, me.y] }),
      where: () => ({ x: me.x, y: me.y, dir: me.dir, w: 0, g: 1 }),
    });
    if (snap) note(t('Вы в гостях у {{name}}. Всё, что вы строите, сохраняется у друга', { name: coop.hostName || t('друга') }), 6000);
    const timer = setInterval(() => { save(); flush(); }, 6000);

    for (let k = stash.length - 1; k >= 0; k--) { const tile = names.findIndex(([n, p]) => n + JSON.stringify(p) === stash[k].block) + 1; if (tile) { give({ tile, kind: tileKind[tile], glow: glowOf(tile) }, stash[k].n); stash.splice(k, 1); } }
    setMode(mode);
    drawHearts();
    root.focus();
    raf = requestAnimationFrame(frame);
    sound('open');
    if (dirty.size) flush();
    const self = game = {
      id,
      coop: () => ({ role: coop?.role || '', others: [...others.entries()].map(([tag, o]) => ({ tag, name: o.name, x: +o.tx.toFixed(2), y: +o.ty.toFixed(2), seen: o.seen })) }),
      close() {
        coop?.leave();
        if (cursorItem) toggleBag(false);
        save(); cancelAnimationFrame(raf); clearInterval(timer); clearTimeout(noteTimer);
        window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', blur);
        root.remove(); sound('close');
        const done = flush(true);
        onClose?.(done);
      },
      // Для проверок.
      state: () => ({ x: me.x, y: me.y, ground: me.ground, hp: me.hp, dead: me.dead, fly: me.fly, mode, inv: inv.map(s => s && { tile: s.tile, n: s.n, food: s.food }), pick, edits: edits.size, dirty: dirty.size, drops: drops.length, dropAt: drops.map(d => [+d.x.toFixed(1), +d.y.toFixed(1), +d.age.toFixed(1)]), mobs: mobs.map(m => ({ type: m.type, x: +m.x.toFixed(1), y: +m.y.toFixed(1), hp: m.hp })), cols: map.cols, rows: map.rows, base: map.base, view: { ...view } }),
      at: (c, r) => ({ tile: map.tile[r * map.cols + c], kind: map.kind[r * map.cols + c], placed: map.placed[r * map.cols + c], name: nameOf(map.tile[r * map.cols + c]) }),
      light: (c, r) => [skyL[r * map.cols + c], fireL[r * map.cols + c]],
      spawn: (type, dc) => { const c = Math.floor(me.x) + dc, r = spot(c, Math.floor(me.y)); if (r !== null) spawn(type, c, r); return r; },
      hurt: n => hurt(n, 0),
      mode: setMode,
      flush: () => flush(),
      // Для проверок: сломать блок (tile = 0) или поставить плитку tile.
      edit: (c, r, tile) => { const i = r * map.cols + c; if (!tile) { if (map.tile[i]) breakCell(i); return; } map.tile[i] = tile; map.kind[i] = tileKind[tile] === 255 ? 1 : tileKind[tile]; map.placed[i] = 1; paintFront(i); record(i); relight(); save(); },
    };
  }
  function close() { const g = game; game = null; g?.close(); }
  window.osyGame = { open, close, current: () => game };
})();
