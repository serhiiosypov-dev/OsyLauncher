(() => {
  const W = 16;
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
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const blankCanvas = (w = W, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  const NAMES = ['grass_block', 'dirt', 'stone', 'oak_log', 'oak_leaves', 'oak_planks', 'cobblestone', 'coal_ore', 'iron_ore', 'bricks', 'bedrock',
    'torch', 'gold_ore', 'diamond_ore', 'glass', 'ladder', 'short_grass', 'poppy', 'dandelion', 'stone_bricks', 'lantern'];
  const GEN = { grass: 1, dirt: 2, stone: 3, log: 4, leaf: 5, planks: 6, cobble: 7, coal: 8, iron: 9, bricks: 10, bedrock: 11, torch: 12, gold: 13, diamond: 14, glass: 15, ladder: 16, tuft: 17, poppy: 18, dandelion: 19, stoneBricks: 20, lantern: 21 };
  function paintTiles(biome, seed) {
    const out = new Uint8Array(NAMES.length * 1024);
    const put = (n, x, y, c, a = 255) => { if (x < 0 || y < 0 || x >= W || y >= W) return; const i = (n - 1) * 1024 + (y * W + x) * 4; out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = a; };
    const vary = (c, x, y, s, depth = .2) => { const k = 1 + (Math.floor(hash2(x, y, s) * 4) / 3 - .5) * depth; return c.map(v => clamp(Math.round(v * k), 0, 255)); };
    const top = toRgb(biome.top), soil = toRgb(biome.soil), rock = toRgb(biome.rock), wood = toRgb(biome.wood), leaf = toRgb(biome.leaf), plank = [184, 142, 88];
    const scale = (c, k) => c.map(v => clamp(Math.round(v * k), 0, 255));
    const stone = (x, y) => scale(vary(rock, x, y, seed + 3, .1), .9 + Math.floor(noise2(x / 2.6, y / 1.6, seed + 40) * 4) / 3 * .2);
    const earth = (x, y) => { const pebble = hash2(x >> 1, y >> 1, seed + 41); return pebble > .9 ? scale(mix(soil, rock, .55), 1.05) : vary(soil, x, y, seed + 2, .26); };
    const clumps = { coal: [], iron: [], gold: [], diamond: [] };
    for (const [n, name] of Object.keys(clumps).entries()) for (const [k, [cx, cy]] of [[4, 4], [11, 5], [6, 11], [12, 12]].entries()) clumps[name].push([cx + Math.round(hash2(k, n, seed + 50) * 2 - 1), cy + Math.round(hash2(k, n, seed + 51) * 2 - 1)]);
    const ore = (name, x, y, color, light) => {
      for (const [cx, cy] of clumps[name]) {
        const d = Math.abs(x - cx) + Math.abs(y - cy);
        if (d === 0 || (d === 1 && x + y < cx + cy)) return light;
        if (d === 1 || (d === 2 && hash2(x, y, seed + 52) > .45)) return color;
        if (d === 2) return scale(rock, .68);
      }
      return stone(x, y);
    };
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const edge = 3 + Math.floor(hash2(x, 1, seed) * 3);
      put(GEN.grass, x, y, y < edge ? scale(vary(top, x, y, seed + 1, .2), y === 0 ? 1.12 : 1) : y === edge ? scale(earth(x, y), .74) : earth(x, y));
      put(GEN.dirt, x, y, earth(x, y));
      put(GEN.stone, x, y, stone(x, y));
      const bark = x % 4 === 0 || hash2(x, y >> 2, seed + 4) > .84;
      put(GEN.log, x, y, scale(vary(bark ? scale(wood, .7) : wood, x, y, seed + 4, .14), x < 3 ? 1.12 : x > 12 ? .82 : 1));
      if (hash2(x, y, seed + 5) > .14) put(GEN.leaf, x, y, scale(vary(leaf, x, y, seed + 5, .3), .8 + noise2(x / 3, y / 3, seed + 42) * .5));
      const board = y % 4 === 3 || (x + (y >> 2) * 5) % 8 === 7;
      put(GEN.planks, x, y, vary(board ? scale(plank, .66) : y % 4 === 0 ? scale(plank, 1.1) : plank, x, y, seed + 6, .1));
      const cell = [[3, 3], [10, 2], [14, 7], [6, 8], [1, 12], [11, 12], [6, 14]].map(([cx, cy]) => Math.hypot(((x - cx + 24) % 16) - 8, (((y - cy + 24) % 16) - 8) * 1.15)).sort((a, b) => a - b);
      const gap = cell[1] - cell[0];
      put(GEN.cobble, x, y, gap < 1.1 ? scale(rock, .52) : vary(scale(rock, gap < 2.2 ? .88 : 1.12), x, y, seed + 7, .12));
      put(GEN.coal, x, y, ore('coal', x, y, [38, 38, 42], [74, 74, 82]));
      put(GEN.iron, x, y, ore('iron', x, y, [206, 160, 130], [240, 208, 186]));
      put(GEN.gold, x, y, ore('gold', x, y, [236, 186, 50], [255, 238, 140]));
      put(GEN.diamond, x, y, ore('diamond', x, y, [70, 208, 206], [196, 255, 250]));
      const row = y >> 2, seam = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7;
      put(GEN.bricks, x, y, vary(seam ? [186, 176, 166] : y % 4 === 0 ? [176, 92, 74] : [152, 72, 58], x, y, seed + 10, .12));
      put(GEN.bedrock, x, y, vary(noise2(x / 2.4, y / 2, seed + 11) > .5 ? [46, 46, 52] : [92, 92, 98], x, y, seed + 11, .2));
      const half = y >> 3, joint = y % 8 === 7 || (x + half * 8) % 16 === 15;
      put(GEN.stoneBricks, x, y, vary(scale(rock, joint ? .56 : y % 8 === 0 || (x + half * 8) % 16 === 0 ? 1.16 : 1), x, y, seed + 12, .1));
      if (x === 0 || y === 0 || x === 15 || y === 15) put(GEN.glass, x, y, [206, 232, 240]);
      else if ((x + y === 9 && x < 7) || (x + y === 11 && x > 3 && x < 7) || (x + y === 21 && x > 9 && x < 13)) put(GEN.glass, x, y, [235, 250, 255], 210);
      else put(GEN.glass, x, y, [190, 225, 240], 34);
      if (x === 2 || x === 3 || x === 12 || x === 13) put(GEN.ladder, x, y, scale(plank, x % 10 === 2 ? 1.05 : .7));
      else if (x > 3 && x < 12 && (y % 5 === 1 || y % 5 === 2)) put(GEN.ladder, x, y, scale(plank, y % 5 === 1 ? .98 : .62));
    }
    for (let y = 7; y < 16; y++) { put(GEN.torch, 7, y, [150, 108, 62]); put(GEN.torch, 8, y, [108, 76, 42]); }
    for (const [x, y, c] of [[7, 5, [255, 214, 90]], [8, 5, [255, 176, 52]], [7, 6, [255, 244, 176]], [8, 6, [255, 214, 90]], [7, 4, [255, 150, 50]], [8, 3, [255, 120, 40]]]) put(GEN.torch, x, y, c);
    for (let y = 5; y < 15; y++) for (let x = 5; x < 11; x++) { const rim = x === 5 || x === 10 || y === 5 || y === 14 || y === 6; put(GEN.lantern, x, y, rim ? [70, 74, 86] : Math.abs(x - 7.5) < 1 && y > 8 && y < 13 ? [255, 246, 190] : [255, 186, 74]); }
    for (const [x, y] of [[7, 3], [8, 3], [6, 4], [9, 4], [7, 1], [8, 1], [7, 0]]) put(GEN.lantern, x, y, [92, 97, 110]);
    for (let x = 1; x < 15; x++) { const tall = 3 + Math.floor(hash2(x, 3, seed + 60) * 8); if (hash2(x, 4, seed + 60) > .3) for (let k = 0; k < tall; k++) put(GEN.tuft, x + (k > 5 ? (hash2(x, 5, seed) > .5 ? 1 : -1) : 0), 15 - k, scale(top, .62 + k / tall * .4)); }
    for (const [n, petal, heart] of [[GEN.poppy, [222, 58, 48], [70, 24, 24]], [GEN.dandelion, [250, 210, 60], [214, 150, 32]]]) {
      for (let y = 9; y < 16; y++) put(n, 8, y, [84, 140, 58]);
      put(n, 9, 13, [84, 140, 58]); put(n, 10, 12, [104, 166, 70]); put(n, 7, 14, [104, 166, 70]);
      for (const [x, y] of [[7, 5], [8, 5], [9, 5], [6, 6], [7, 6], [9, 6], [10, 6], [6, 7], [7, 7], [8, 7], [9, 7], [10, 7], [7, 8], [8, 8], [9, 8]]) put(n, x, y, y < 7 ? petal : scale(petal, .8));
      put(n, 8, 6, heart);
    }
    return out;
  }

  const TIERS = [['wood', { l: '#d9b27a', d: '#a87a48' }], ['stone', { l: '#b9bcc0', d: '#85888d' }], ['iron', { l: '#ffffff', d: '#cfd4d8' }], ['diamond', { l: '#b7f3ee', d: '#4fc7c2' }]];
  const TOOL_NAMES = { pick: ['Деревянная кирка', 'Каменная кирка', 'Железная кирка', 'Алмазная кирка'], sword: ['Деревянный меч', 'Каменный меч', 'Железный меч', 'Алмазный меч'] };
  const ITEMS = {
    pork: { name: 'Свиная отбивная', heal: 6 },
    cooked: { name: 'Жареная отбивная', heal: 12, art: 'pork', cooked: true },
    drumstick: { name: 'Куриная ножка', heal: 4, art: 'drumstick' },
    apple: { name: 'Яблоко', heal: 4, art: 'apple' },
    coal: { name: 'Уголь', art: 'coal' },
    iron: { name: 'Железо', art: 'ingot' },
    gold: { name: 'Золото', art: 'ingot', swap: { l: '#fff2a8', m: '#f2c94c', d: '#b98a1e' } },
    diamond: { name: 'Алмаз', art: 'diamond' },
  };
  TIERS.forEach(([tier, ink], n) => {
    ITEMS['pick_' + tier] = { name: TOOL_NAMES.pick[n], tool: 'pick', tier: n + 1, max: 1, art: 'pickaxe', swap: ink };
    ITEMS['sword_' + tier] = { name: TOOL_NAMES.sword[n], tool: 'sword', tier: n + 1, max: 1, art: 'sword', swap: { l: ink.l, m: ink.d } };
  });
  const PICK_SPEED = [1, 2.2, 3.2, 4.6, 6.5], SWORD_HIT = [4, 6, 7, 9, 12];
  function porkArt(cooked) {
    const c = blankCanvas(), x = c.getContext('2d'), rim = cooked ? [104, 60, 34] : [168, 78, 78], meat = cooked ? [186, 116, 66] : [240, 148, 146];
    for (let y = 0; y < W; y++) for (let i = 0; i < W; i++) {
      const d = Math.hypot((i - 8) / 6.5, (y - 8) / 4.8); if (d > 1) continue;
      const k = .88 + hash2(i, y, 5) * .24 + (y < 7 ? .08 : 0);
      x.fillStyle = css((d > .78 ? rim : meat).map(v => clamp(Math.round(v * k), 0, 255))); x.fillRect(i, y, 1, 1);
    }
    x.fillStyle = '#f5e9dc'; x.fillRect(4, 6, 2, 3); x.fillRect(5, 5, 1, 1);
    return c;
  }
  const itemMade = {};
  function itemArt(id) {
    const item = ITEMS[id]; if (!item) return null;
    if (itemMade[id]) return itemMade[id];
    if (id === 'pork' || id === 'cooked') return itemMade[id] = porkArt(!!item.cooked);
    if (item.tool) { const p = heldPart({ id }), c = blankCanvas(); c.getContext('2d').drawImage(p.whole, Math.round((W - p.w) / 2), Math.round((W - p.h) / 2)); return itemMade[id] = c; }
    const small = window.osyPixels.raster(item.art, item.swap), c = blankCanvas(), at = (W - small.width) >> 1;
    c.getContext('2d').drawImage(small, at, at);
    return itemMade[id] = c;
  }

  const PARTS = {
    log: { name: 'Бревно', test: b => /(_log|_wood|_stem|_hyphae)$/.test(b) },
    planks: { name: 'Доски', test: b => /_planks$/.test(b) },
    cobble: { name: 'Булыжник', test: b => /^(cobblestone|cobbled_deepslate|blackstone)$/.test(b) },
    dirt: { name: 'Земля', test: b => /^(dirt|coarse_dirt|clay|mud)$/.test(b) },
    torch: { name: 'Факел', test: b => b === 'torch' },
    coal: { name: 'Уголь', id: 'coal', test: b => /coal_ore$/.test(b) },
    iron: { name: 'Железо', id: 'iron', test: b => /iron_ore$/.test(b) },
    diamond: { name: 'Алмаз', id: 'diamond', test: b => /diamond_ore$/.test(b) },
    pork: { name: 'Свиная отбивная', id: 'pork' },
  };
  const RECIPES = [
    { block: /_planks$/, n: 4, need: [['log', 1]], goal: 'planks' },
    { id: 'pick_wood', need: [['planks', 3]], goal: 'pick' },
    { block: /^torch$/, n: 4, need: [['coal', 1], ['planks', 1]], goal: 'torch' },
    { id: 'pick_stone', need: [['cobble', 3], ['planks', 1]], goal: 'pick' },
    { id: 'pick_iron', need: [['iron', 3], ['planks', 1]], goal: 'ironpick' },
    { id: 'pick_diamond', need: [['diamond', 3], ['planks', 1]] },
    { id: 'sword_wood', need: [['planks', 2]] },
    { id: 'sword_stone', need: [['cobble', 2], ['planks', 1]] },
    { id: 'sword_iron', need: [['iron', 2], ['planks', 1]] },
    { id: 'sword_diamond', need: [['diamond', 2], ['planks', 1]] },
    { id: 'cooked', need: [['pork', 1], ['coal', 1]] },
    { block: /^ladder$/, n: 3, need: [['planks', 2]] },
    { block: /^lantern$/, n: 1, need: [['iron', 1], ['torch', 1]] },
    { block: /^stone_bricks$/, n: 4, need: [['cobble', 4]] },
    { block: /^bricks$/, n: 4, need: [['dirt', 4], ['coal', 1]] },
  ];
  const GOALS = [
    ['wood', 'Срубите дерево', 'tree'], ['planks', 'Сделайте доски в инвентаре', 'table'], ['pick', 'Сделайте кирку', 'pickaxe'],
    ['stone', 'Добудьте булыжник', 'furnace'], ['coal', 'Найдите уголь', 'coal'], ['torch', 'Сделайте факелы', 'star'],
    ['iron', 'Найдите железо', 'ingot'], ['ironpick', 'Сделайте железную кирку', 'pickaxe'], ['mob', 'Победите моба', 'sword'],
    ['night', 'Переживите ночь', 'clock'], ['build', 'Поставьте 100 блоков', 'bricks'], ['diamond', 'Найдите алмаз', 'diamond'],
  ];
  const BLOCK_NAMES = {
    grass_block: 'Дёрн', dirt: 'Земля', stone: 'Камень', oak_log: 'Дубовое бревно', oak_leaves: 'Листва', oak_planks: 'Дубовые доски', cobblestone: 'Булыжник', coal_ore: 'Угольная руда', iron_ore: 'Железная руда', gold_ore: 'Золотая руда', diamond_ore: 'Алмазная руда',
    bricks: 'Кирпичи', bedrock: 'Коренная порода', torch: 'Факел', glass: 'Стекло', ladder: 'Лестница', short_grass: 'Трава', poppy: 'Мак', dandelion: 'Одуванчик', stone_bricks: 'Каменные кирпичи', lantern: 'Фонарь', sand: 'Песок', gravel: 'Гравий', water: 'Вода', lava: 'Лава',
  };
  const material = name => /wool|carpet/.test(name) ? 'cloth' : /^(grass_block|podzol|mycelium|moss)/.test(name) ? 'grass' : /sand$/.test(name) ? 'sand' : /leaves|grass$|fern|vine|poppy|dandelion|flower|moss|wheat|hay/.test(name) ? 'leaf' : /log|wood|planks|stem|hyphae|door|fence|ladder|chest|bookshelf|table|barrel/.test(name) ? 'wood'
    : /glass|ice$|lantern|amethyst/.test(name) ? 'glass' : /snow|wool|carpet/.test(name) ? 'snow' : /sand|gravel|dirt|grass_block|podzol|mud|clay|farmland|soul|mycelium|path/.test(name) ? 'soil' : 'stone';

  const GRIP = {
    pick: [['..cccccc....', '.cCCCCCCcc..', '......dDCCc.', '.....dD..CCc', '....dD....Cc', '...dD.....Cc', '..dD.......c', '.dD.........', 'dD..........'], 2, 7],
    sword: [['.........cCc', '........cCcc', '.......cCcc.', '......cCcc..', '.D...cCcc...', '.dD.cCcc....', '..dDCcc.....', '...DDd......', '..bD.dDd....', '.bD.........', 'dD..........'], 2, 9],
    axe: [['....cccc...', '..cCCCCd...', '.cCCCCdDC..', '.cCCCdDCC..', '..cCdDCc...', '....dD.....', '...dD......', '..dD.......', '.dD........', 'dD.........'], 2, 8], shovel: [['........ccc', '.......cCCc', '......cCCCc', '......dCCc.', '.....dDc...', '....dD.....', '...dD......', '..dD.......', '.dD........', 'dD.........'], 2, 8], hoe: [['...ccccc...', '..cCCCCdD..', '.......dDC.', '......dD.c.', '.....dD....', '....dD.....', '...dD......', '..dD.......', '.dD........', 'dD.........'], 2, 8],
  }, METAL = [['#d9b27a', '#a87a48'], ['#b9bcc4', '#7f8290'], ['#f4f8fc', '#b4bfcc'], ['#7df0e6', '#2fa9a5'], ['#ffe27a', '#d8a01e'], ['#7a7480', '#403a44']];
  const held = new Map();
  function heldPart(item, key = item.id, img = null) {
    if (!held.has(key)) {
      const { part, pixels, sheet } = window.osyArt, it = ITEMS[item.id], grip = GRIP[it?.tool];
      if (grip) { const [c, C] = METAL[it.tier - 1]; held.set(key, part(pixels(grip[0], { c, C, d: '#a8743d', D: '#6d4522', b: '#8a5a2e' }), grip[1], grip[2])); }
      else { const [c, g] = sheet(10, 10); g.drawImage(img, 0, 0, W, W, 0, 0, 10, 10); held.set(key, part(c, 5, 5, { line: !it?.px })); }
    }
    return held.get(key);
  }

  let cracks = null;
  function crackArt(stage) {
    if (!cracks) {
      cracks = [];
      const c = blankCanvas(), x = c.getContext('2d');
      const rays = Array.from({ length: 7 }, (_, k) => ({ x: 8, y: 8, a: k / 7 * Math.PI * 2 + hash2(k, 1, 91) * .6 }));
      for (let s = 0; s < 6; s++) {
        for (const [k, ray] of rays.entries()) {
          if (k >= 3 + s) continue;
          for (let n = 0; n < 2; n++) {
            ray.a += (hash2(k, s * 2 + n, 92) - .5) * 1.1; ray.x += Math.cos(ray.a); ray.y += Math.sin(ray.a);
            const px = Math.floor(ray.x), py = Math.floor(ray.y);
            x.fillStyle = 'rgba(8,6,10,.72)'; x.fillRect(px, py, 1, 1);
            x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(px + 1, py + 1, 1, 1);
          }
        }
        const copy = blankCanvas(); copy.getContext('2d').drawImage(c, 0, 0); cracks.push(copy);
      }
    }
    return cracks[clamp(stage, 0, 5)];
  }

  const SKY = [[0, '#0a0f24', '#1b2a55'], [4.6, '#0c1230', '#25356a'], [5.8, '#3b3f7c', '#e79a72'], [7.4, '#5a93d6', '#e8dcc0'], [9, '#4f94dd', '#c6e4f5'], [16.5, '#4f94dd', '#c6e4f5'], [18.4, '#5a5f9e', '#f2b06e'], [19.8, '#2b2c5e', '#a8566a'], [21, '#0f1533', '#2a3568'], [24, '#0a0f24', '#1b2a55']].map(([h, a, b]) => [h, toRgb(a), toRgb(b)]);
  function skyColors(hour) {
    const k = SKY.findIndex(([h]) => h > hour), [h0, a0, b0] = SKY[Math.max(0, k - 1)], [h1, a1, b1] = SKY[k < 0 ? SKY.length - 1 : k], f = h1 > h0 ? (hour - h0) / (h1 - h0) : 0;
    return [mix(a0, a1, f), mix(b0, b1, f)];
  }
  const dayLight = h => h < 4.8 || h >= 20.8 ? .4 : h < 7 ? .4 + (h - 4.8) / 2.2 * .6 : h < 18 ? 1 : 1 - (h - 18) / 2.8 * .6;
  const strips = [], AHEAD = 120;
  function hills(x, n, from, w, relief, tint, trees) {
    const D = x.canvas.osyD || 1, color = css(tint), up = Math.ceil(relief * .7 + 20), high = up + Math.ceil(relief * .3 + 4), key = [color, w, D, relief, trees].join(); let s = strips[n];
    if (s && s.key === key && from >= s.from && from <= s.from + AHEAD) return s;
    const wide = w + AHEAD + 2; if (!s || s.w !== wide || s.D !== D || s.high !== high) { if (s) window.osyFine.free(s.c); const [c, g] = window.osyFine.sheet(wide, high, D); s = strips[n] = { c, g, w: wide, D, high, up }; } else s.g.clearRect(0, 0, wide, high);
    s.key = key; s.from = Math.floor((from - AHEAD / 2) * D) / D; const g = s.g, top = q => up - (noise(q / 60, 70 + n) - .3) * relief - noise(q / 19, 80 + n) * 5, bark = css(tint.map(v => Math.round(v * .86)));
    if (trees) for (let c = Math.floor(s.from / 13) - 1; c * 13 - s.from < wide + 13; c++) { if (hash2(c, 5, 90 + n) < .45) continue; const q = c * 13 + hash2(c, 6, 90) * 8, tx = q - s.from, ty = top(q); g.fillStyle = bark; g.fillRect(tx - .7, ty - 4, 1.4, 6); if (trees === 'spruce') { g.beginPath(); g.moveTo(tx, ty - 13); g.lineTo(tx + 3.6, ty - 3); g.lineTo(tx - 3.6, ty - 3); g.fill(); } else window.osyArt.pill(g, bark, tx - 3.6, ty - 10, 7.2, 7.2, 2); }
    const pts = []; for (let q = Math.floor(s.from / 4) * 4 - 4; q <= s.from + wide + 4; q += 4) pts.push([q - s.from, top(q)]);
    g.fillStyle = color; g.beginPath(); g.moveTo(-8, high); for (const [a, b] of pts) g.lineTo(a, b); g.lineTo(wide + 8, high); g.fill(); window.osyArt.stroke(g, css(mix(tint, [255, 250, 215], .14)), pts.map(([a, b]) => [a, b + .8]), 1.6); return s;
  }
  const restSky = () => { window.osyFine.free(...strips.map(s => s?.c)); strips.length = 0; };
  function paintSky(x, view, look, now) {
    const { disc, pill } = window.osyArt, { w, h } = view, still = look.still && look.look.sky.map(toRgb), bands = still || skyColors(look.hour), dark = still ? 0 : 1 - (dayLight(look.hour) - .4) / .6;
    const air = x.createLinearGradient(0, 0, 0, h * .86); bands.forEach((b, i) => air.addColorStop(i / (bands.length - 1), css(b))); x.fillStyle = air; x.fillRect(0, 0, w, h);
    if (dark > .15 || still) for (let k = 0; k < 90; k++) {
      const a = (still ? (look.nether ? 0 : .7) : dark) * (.3 + .7 * Math.abs(Math.sin(now / 1400 + k * 1.7))); if (a <= 0) continue;
      const sx = hash2(k, 1, 33) * w, sy = hash2(k, 2, 33) * h * .7, big = k % 11 === 0; x.globalAlpha = a; disc(x, '#ffffff', sx, sy, big ? .9 : .5); if (big) { x.globalAlpha = a * .6; disc(x, '#ffffff', sx, sy, 2.4, .3); disc(x, '#ffffff', sx, sy, .3, 2.4); }
    }
    x.globalAlpha = 1;
    if (!still) {
      const orb = (t, day) => {
        if (t < -.05 || t > 1.05) return;
        const ox = w * (.08 + t * .84), oy = h * (.62 - Math.sin(clamp(t, 0, 1) * Math.PI) * .5), r = day ? 10 : 8, halo = day ? '255,240,180' : '190,210,255';
        const glow = x.createRadialGradient(ox, oy, r * .6, ox, oy, r * 5); glow.addColorStop(0, `rgba(${halo},${day ? .5 : .34})`); glow.addColorStop(.3, `rgba(${halo},.14)`); glow.addColorStop(1, `rgba(${halo},0)`);
        x.fillStyle = glow; x.fillRect(ox - r * 5, oy - r * 5, r * 10, r * 10);
        const [edge, face, core] = day ? ['#ffe27a', '#fff3b0', '#fffbe0'] : ['#c4cdea', '#e9eefb', '#ffffff'];
        pill(x, edge, ox - r, oy - r, r * 2, r * 2, 3.4); pill(x, face, ox - r + 1, oy - r + 1, r * 2 - 2, r * 2 - 2, 2.6); pill(x, core, ox - r + 3, oy - r + 3, r * 2 - 8, r * 2 - 8, 2);
        if (!day) for (const [a, b, c] of [[-4, -4, 4], [2, 1, 4], [-3, 3, 2.4]]) pill(x, '#c3cee6', ox + a, oy + b, c, c, 1.2);
      };
      orb((look.hour - 5.4) / 13.8, true); orb(((look.hour + 24 - 19.4) % 24) / 10.6, false);
      const drift = now / 500, lit = css(mix([255, 255, 255], bands[0], dark * .78)), low = css(mix(mix([255, 255, 255], bands[0], dark * .78), bands[0], .28));
      for (let k = 0; k < 9; k++) {
        const cw = 40 + hash2(k, 3, 9) * 50, cx = ((hash2(k, 1, 9) * 1600 - view.x * .22 + drift * (1 + k % 3 * .3)) % 1700 + 1700) % 1700 - 100, cy = 14 + hash2(k, 2, 9) * h * .32 - view.y * .06; if (cx > w + 20) continue;
        x.globalAlpha = .82 - dark * .4; pill(x, low, cx + 2, cy + 2, cw - 4, 6.4); pill(x, lit, cx, cy, cw, 6); pill(x, lit, cx + 9, cy - 4, cw * .55, 6); if (k % 2) pill(x, lit, cx - 8, cy + 2.4, 26, 3); else pill(x, lit, cx + cw - 16, cy + 1.8, 26, 3);
      }
      x.globalAlpha = 1;
    }
    const shade = 1 - dark * .66, woods = ['hills', 'peaks'].includes(look.look.back);
    look.look.far.forEach((color, n) => {
      const speed = [.08, .16, .28][n], base = [.58, .66, .76][n], relief = [64, 46, 34][n], tint = mix(toRgb(color).map(v => v * shade), bands.at(-1), [.4, .2, .06][n]).map(v => Math.round(v / 3) * 3), from = view.x * speed;
      const s = hills(x, n, from, w, relief, tint, woods && n ? look.look.plant || 'round' : ''), dot = v => Math.round(v * s.D) / s.D, y = dot(h * base - clamp((view.y - look.level) * speed * .5, -h, h * .4) - s.up);
      x.drawImage(s.c, dot(s.from - from), y); if (y + s.high < h) { x.fillStyle = css(tint); x.fillRect(0, y + s.high - .5, w, h - y - s.high + 1); }
    });
  }

  window.osyGameArt = { W, clamp, hashText, hash2, noise, noise2, toRgb, mix, css, NAMES, GEN, paintTiles, ITEMS, itemArt, PARTS, RECIPES, GOALS, BLOCK_NAMES, PICK_SPEED, SWORD_HIT, material, heldPart, crackArt, dayLight, paintSky, restSky };
})();
