(() => {
  const { hash2, noise, noise2, hashText, clamp } = window.osyGameArt, B = window.osyBlocks, id = B.id;
  const ROWS = 160, SEA = 64, OLD = { cols: 240, rows: 96, left: -120, down: 22 };
  const FLOWERS = ['poppy', 'dandelion', 'cornflower', 'oxeye_daisy', 'azure_bluet', 'allium'];
  const BIOMES = {
    plains: { top: 'grass_block', base: 59, amp: 6, trees: [['oak', .03]], herb: .5, flowers: FLOWERS, look: 'plains', beasts: ['cow', 'sheep', 'pig', 'chicken', 'rabbit'] },
    meadow: { top: 'grass_block', base: 57, amp: 5, trees: [['oak', .015], ['birch', .015]], herb: .75, bloom: .5, flowers: [...FLOWERS, 'red_tulip', 'orange_tulip', 'pink_tulip', 'white_tulip', 'lily_of_the_valley', 'sunflower', 'rose_bush', 'lilac', 'peony'], look: 'plains', beasts: ['sheep', 'cow', 'rabbit'] },
    forest: { top: 'grass_block', base: 58, amp: 8, trees: [['oak', .13], ['birch', .06]], herb: .4, flowers: ['poppy', 'lily_of_the_valley', 'rose_bush', 'lilac'], look: 'plains', beasts: ['pig', 'chicken', 'rabbit', 'sheep'] },
    birch: { top: 'grass_block', base: 58, amp: 7, trees: [['birch', .18]], herb: .4, flowers: ['oxeye_daisy', 'lily_of_the_valley', 'peony'], look: 'plains', beasts: ['cow', 'chicken', 'sheep'] },
    dark: { top: 'grass_block', base: 58, amp: 6, trees: [['dark_oak', .16], ['shroom', .03], ['pale_oak', .04]], herb: .3, flowers: ['red_mushroom', 'brown_mushroom', 'rose_bush'], look: 'taiga', beasts: ['pig', 'chicken'] },
    taiga: { top: 'grass_block@taiga', base: 57, amp: 10, trees: [['spruce', .14]], herb: .45, herbs: ['fern', 'short_grass', 'fern'], flowers: ['brown_mushroom', 'sweet_berry_bush', 'poppy'], look: 'taiga', beasts: ['fox', 'rabbit', 'sheep', 'cow'] },
    snow: { top: 'grass_block@snowy', base: 58, amp: 9, trees: [['spruce', .06]], herb: 0, snow: 1, look: 'snow', beasts: ['rabbit', 'fox', 'sheep'] },
    peaks: { top: 'stone', under: 'stone', base: 34, amp: 22, trees: [], herb: 0, snow: 40, look: 'snow', rock: 1, beasts: ['goat', 'llama'] },
    desert: { top: 'sand', under: 'sand', deep: 'sandstone', base: 59, amp: 6, trees: [['cactus', .06]], herb: .08, herbs: ['dead_bush'], look: 'desert', dry: 1, beasts: ['rabbit', 'camel'] },
    badlands: { top: 'red_sand', under: 'terracotta', bands: 1, base: 50, amp: 17, trees: [['cactus', .04]], herb: .06, herbs: ['dead_bush'], look: 'badlands', dry: 1, beasts: ['rabbit', 'armadillo'] },
    savanna: { top: 'grass_block@savanna', base: 57, amp: 7, trees: [['acacia', .05]], herb: .6, herbs: ['short_grass', 'tall_grass'], flowers: ['dandelion', 'orange_tulip'], look: 'desert', dry: 1, beasts: ['llama', 'cow', 'sheep', 'armadillo'] },
    jungle: { top: 'grass_block@jungle', base: 57, amp: 9, trees: [['jungle', .17]], herb: .75, herbs: ['fern', 'short_grass', 'tall_grass'], flowers: ['melon', 'blue_orchid', 'allium'], look: 'plains', beasts: ['parrot', 'chicken', 'pig'] },
    swamp: { top: 'grass_block@swamp', base: 63.4, amp: 2.4, trees: [['mangrove', .09]], herb: .5, flowers: ['blue_orchid', 'brown_mushroom', 'red_mushroom'], clay: 1, look: 'taiga', beasts: ['frog', 'pig'] },
    cherry: { top: 'grass_block@cherry', base: 54, amp: 9, trees: [['cherry', .1]], herb: .5, bloom: .35, flowers: ['pink_tulip', 'peony', 'white_tulip'], look: 'cherry', beasts: ['sheep', 'pig', 'rabbit'] },
    mushroom: { top: 'mycelium', base: 58, amp: 7, trees: [['shroom', .06]], herb: .14, herbs: ['red_mushroom', 'brown_mushroom'], look: 'cherry', calm: 1, beasts: ['cow'] },
    beach: { top: 'sand', under: 'sand', deep: 'sandstone', base: 61.5, amp: 2.4, trees: [['palm', .05]], herb: .05, herbs: ['dead_bush'], look: 'ocean', beasts: ['turtle', 'crab'] },
    ocean: { top: 'sand', under: 'gravel', base: 80, amp: 9, trees: [], herb: .5, sea: 1, look: 'ocean', beasts: [] },
  };
  const HOME = { plains: 'plains', taiga: 'taiga', cherry: 'cherry', desert: 'desert', badlands: 'badlands', snow: 'snow', ocean: 'beach' };
  const AROUND = ['plains', 'forest', 'meadow', 'birch', 'dark', 'taiga', 'snow', 'peaks', 'desert', 'badlands', 'savanna', 'jungle', 'swamp', 'cherry', 'ocean', 'ocean', 'forest', 'plains', 'mushroom'];
  const SPAN = 150, STRATA = ['terracotta', 'orange_terracotta', 'terracotta', 'yellow_terracotta', 'brown_terracotta', 'terracotta', 'red_terracotta', 'white_terracotta', 'light_gray_terracotta', 'orange_terracotta'];
  const ORES = [['coal', 66, 140, .017], ['copper', 76, 130, .011], ['iron', 72, 156, .014], ['lapis', 96, 156, .006], ['gold', 104, 156, .008], ['redstone', 116, 157, .011], ['diamond', 128, 157, .0075], ['emerald', 40, 100, 0]];

  function create({ seed, biome = 'plains', dim = 'over', old = 0, oldSeed = 0 }) {
    const S = (seed ^ hashText(dim)) >>> 0, home = HOME[biome] || 'plains', cellOf = wx => Math.floor((wx + SPAN / 2 + (noise(wx / 40, S + 900) - .5) * 26) / SPAN);
    const cells = new Map(), land = c => { if (!cells.has(c)) { let b = c ? AROUND[Math.floor(hash2(c, 3, S + 901) * AROUND.length)] : home; if (Math.abs(c) === 1) b = home === 'beach' && c === (hash2(1, 1, S) > .5 ? 1 : -1) ? 'ocean' : b === 'ocean' ? 'forest' : b; cells.set(c, b); } return cells.get(c); };
    const biomeAt = wx => { const b = land(cellOf(wx)); return b !== 'ocean' && (land(cellOf(wx - 20)) === 'ocean' || land(cellOf(wx + 20)) === 'ocean') ? 'beach' : b; };
    const oldHeight = c => Math.round(38 + (noise(c / 22, oldSeed) - .5) * 16 + (noise(c / 7, oldSeed + 1) - .5) * 5), inOld = wx => old && wx >= OLD.left && wx < OLD.left + OLD.cols;
    const heights = new Map();
    function height(wx) {
      if (heights.has(wx)) return heights.get(wx); if (heights.size > 6000) heights.clear();
      let h;
      if (inOld(wx)) h = oldHeight(wx - OLD.left) + OLD.down;
      else {
        let base = 0, amp = 0; for (let k = -3; k <= 3; k++) { const b = BIOMES[biomeAt(wx + k * 7)]; base += b.base; amp += b.amp; } base /= 7; amp /= 7;
        h = base + (noise(wx / 47, S + 1) - .5) * amp * 2 + (noise(wx / 17, S + 2) - .5) * amp * .8 + (noise(wx / 5, S + 3) - .5) * 1.6;
        if (old) { const edge = wx < OLD.left ? OLD.left : OLD.left + OLD.cols - 1, d = Math.abs(wx - edge), k = clamp(1 - d / 34, 0, 1); if (k) h += (oldHeight(edge - OLD.left) + OLD.down - h) * k * k * (3 - 2 * k); }
        h = clamp(Math.round(h), 12, 96);
      }
      heights.set(wx, h); return h;
    }
    const deepAt = wx => 112 + Math.round((noise(wx / 9, S + 7) - .5) * 6), mossy = (wx, r) => noise2(wx / 7, r / 6, S + 60);
    const isCave = (wx, r, deep) => {
      const mouth = noise(wx / 36, S + 21) > .74 && deep > 0; if (deep < 6 && !mouth) return false;
      return Math.abs(noise2(wx / 14, r / 7.5, S + 20) - .5) < .042 + Math.min(.034, deep / 1400) || (deep > 26 && noise2(wx / 26, r / 13, S + 22) > .755);
    };
    function rock(wx, r) {
      const low = r >= deepAt(wx), a = hash2(wx >> 1, r >> 1, S + 31), b = hash2(wx, r, S + 32); let at = 0;
      if (b > .3) for (const [name, from, to, rare] of ORES) { const chance = name === 'emerald' ? (BIOMES[biomeAt(wx)].rock ? .012 : 0) : rare; if (r >= from && r <= to && a >= at && a < at + chance) return id((low ? 'deepslate_' : '') + name + '_ore'); at += chance; }
      const m = noise2(wx / 5.5, r / 4.5, S + 40); if (m > .8) return id(low ? 'tuff' : r > 90 ? 'granite' : 'andesite'); if (m < .17) return id(low ? 'tuff' : r % 40 > 20 ? 'diorite' : 'gravel');
      return id(low ? 'deepslate' : 'stone');
    }

    const LOT = 96;
    function site(k) {
      const x = k * LOT + 16 + Math.floor(hash2(k, 11, S) * (LOT - 34)); if (Math.abs(x) < 26 || (old && x > OLD.left - 16 && x < OLD.left + OLD.cols + 4)) return null; const b = biomeAt(x), luck = hash2(k, 12, S), h = height(x + 4);
      if (h >= SEA || Math.abs(height(x) - height(x + 9)) > 5) return b === 'ocean' && luck < .35 ? { kind: 'wreck', x, h: height(x + 5) } : null;
      if (b === 'desert' && luck < .4) return { kind: 'temple', x, h }; if (luck < .34 && !['peaks', 'badlands', 'swamp'].includes(b)) return { kind: b === 'snow' ? 'igloo' : 'house', x, h, wood: { taiga: 'spruce', snow: 'spruce', savanna: 'acacia', jungle: 'jungle', birch: 'birch', dark: 'dark_oak', cherry: 'cherry', desert: 'birch' }[b] || 'oak' };
      if (luck < .42) return { kind: 'gate', x, h }; if (luck < .5) return { kind: 'well', x, h }; return null;
    }
    const HOUSE = [['....ssss....', '..ssssssss..', '.ssssssssss.', '..LPPPPPPL..', '..LPPPPPPL..', '..G.f..t.G..', '..L.CBbcFL..', '..LPPPPPPL..'], ['............', '...ssssss...', '..ssssssss..', '.LPPPPPPPPL.', '.LPPPPPPPPL.', '.D..t...f.G.', '.d.Bb.cCFhL.', '.LPPPPPPPPL.']];
    function build(put, s) {
      const { x, h } = s, box = (x0, r0, w, n, b) => { for (let i = 0; i < w; i++) for (let j = 0; j < n; j++) put(x0 + i, r0 + j, b); }, wall = (x0, r0, w, n, b) => { for (let i = 0; i < w; i++) for (let j = 0; j < n; j++) put(x0 + i, r0 + j, b, 0, 1); };
      const pile = (x0, w, r, b) => { for (let i = 0; i < w; i++) for (let j = r; j < height(x0 + i); j++) put(x0 + i, j, b); };
      if (s.kind === 'house') {
        const w = s.wood, P = id(w + '_planks'), L = id(w + '_log'), E = 0; box(x - 1, h - 9, 13, 9, E); pile(x + 1, 10, h, id('cobblestone')); wall(x + 1, h - 4, 9, 4, P); box(x + 1, h, 9, 1, P);
        for (let i = 0; i < 6; i++) { put(x + i, h - 4 - i, id(w + '_stairs'), 0); put(x + 10 - i, h - 4 - i, id(w + '_stairs'), 1); for (let q = x + i + 1; q < x + 10 - i; q++) put(q, h - 4 - i, i ? P : 0); } put(x + 5, h - 9, id(w + '_slab')); wall(x + 1, h - 5, 9, 1, P);
        for (const q of [1, 9]) { put(x + q, h - 4, L); put(x + q, h - 1, L); put(x + q, h - 2, id('glass')); put(x + q, h - 3, L); } put(x + 1, h - 1, id(w + '_door'), 0); put(x + 1, h - 2, id(w + '_door'), 2);
        const color = ['red', 'blue', 'green', 'yellow', 'white', 'purple'][Math.floor(hash2(x, 1, S) * 6)]; put(x + 7, h - 1, id(color + '_bed'), 0); put(x + 8, h - 1, id(color + '_bed'), 1); put(x + 3, h - 1, id('crafting_table')); put(x + 4, h - 1, id('furnace')); put(x + 5, h - 1, id('chest')); put(x + 4, h - 2, id('flower_pot')); put(x + 6, h - 3, id('lantern'));
        if (Math.abs(height(x + 17) - h) < 3 && Math.abs(height(x + 12) - h) < 3) { const crop = id(hash2(x, 2, S) > .5 ? 'wheat' : 'carrots'); box(x + 11, h - 3, 8, 3, 0); pile(x + 11, 8, h + 1, id('dirt')); put(x + 11, h, id('dirt_path')); put(x + 18, h, id(w + '_log')); for (let i = 0; i < 6; i++) { put(x + 12 + i, h, i === 3 ? id('water') : id('farmland')); put(x + 12 + i, h + 1, id('dirt')); if (i !== 3) put(x + 12 + i, h - 1, crop, 3 + Math.floor(hash2(x + i, 3, S) * 5)); } }
      } else if (s.kind === 'igloo') { const N = id('snow_block'); for (let i = -4; i <= 4; i++) for (let j = 0; j <= 4; j++) { const d = Math.hypot(i, j * 1.05); if (d < 4.6) { const shell = d > 3.5; put(x + 4 + i, h - 1 - j, shell ? N : 0); wall(x + 4 + i, h - 1 - j, 1, 1, N); } } pile(x, 9, h, N); box(x, h, 9, 1, N); put(x, h - 1, 0); put(x, h - 2, 0); put(x + 1, h - 1, 0); put(x + 1, h - 2, 0); put(x + 5, h - 1, id('white_bed'), 0); put(x + 6, h - 1, id('white_bed'), 1); put(x + 3, h - 1, id('furnace')); put(x + 4, h - 1, id('chest')); put(x + 2, h - 1, id('redstone_torch')); }
      else if (s.kind === 'temple') { const A = id('sandstone'), C = id('cut_sandstone'); for (let j = 0; j < 8; j++) for (let i = j; i < 17 - j; i++) { const r = h - 1 - j, inside = i > j + 1 && i < 15 - j && j > 0 && j < 6; put(x + i, r, inside ? 0 : i === j || i === 16 - j ? A : C); wall(x + i, r, 1, 1, A); } pile(x, 17, h, A); box(x, h, 17, 1, id('orange_terracotta')); put(x + 8, h, id('blue_terracotta')); for (let j = 1; j < 3; j++) { put(x + j, h - 1 - j, 0); put(x + j + 1, h - 1 - j, 0); } put(x, h - 1, 0); put(x + 1, h - 1, 0); put(x + 1, h - 2, 0);
        box(x + 6, h + 1, 5, 9, 0); wall(x + 6, h + 1, 5, 9, A); for (const q of [5, 11]) box(x + q, h + 1, 1, 10, C); box(x + 5, h + 10, 7, 1, id('tnt')); box(x + 6, h + 9, 5, 1, C); put(x + 6, h + 8, id('chest')); put(x + 10, h + 8, id('chest')); put(x + 8, h + 8, id('stone_pressure_plate')); }
      else if (s.kind === 'well') { const C = id('mossy_cobblestone'); pile(x, 5, h, C); box(x, h, 5, 6, C); box(x + 1, h - 1, 3, 5, id('water')); put(x, h - 1, C); put(x + 4, h - 1, C); for (const q of [0, 4]) { put(x + q, h - 2, id('oak_fence')); put(x + q, h - 3, id('oak_fence')); } for (let q = 0; q < 5; q++) put(x + q, h - 4, id('oak_slab')); }
      else if (s.kind === 'gate') { const O = id('obsidian'), C = id('crying_obsidian'), N = id('netherrack'); pile(x, 8, h, N); for (let q = 0; q < 8; q++) put(x + q, height(x + q), hash2(q, x, S) > .4 ? N : id('magma_block')); for (let j = 1; j <= 5; j++) { if (hash2(j, x, S) > .25) put(x + 2, h - j, j === 3 ? C : O); if (hash2(j, x + 1, S) > .35) put(x + 5, h - j, O); } put(x + 3, h - 5, O); put(x + 3, h - 1, O); put(x + 4, h - 1, C); put(x + 6, height(x + 6) - 1, id('chest')); put(x + 1, height(x + 1) - 1, id('gold_block')); }
      else if (s.kind === 'wreck') { const P = id('spruce_planks'), L = id('spruce_log'), r = Math.min(h, height(x), height(x + 12)); for (let i = 0; i < 13; i++) { put(x + i, r - 1, P); if (i < 2 || i > 10) { put(x + i, r - 2, P); put(x + i, r - 3, P); } wall(x + i, r - 2, 1, 1, P); } for (let j = 2; j < 9; j++) put(x + 6, r - j, L); put(x + 3, r - 2, id('chest')); put(x + 9, r - 2, id('barrel')); }
    }
    function under(put, k) {
      const x = k * LOT + 8 + Math.floor(hash2(k, 21, S) * 70), luck = hash2(k, 22, S), r = 84 + Math.floor(hash2(k, 23, S) * 58); if (old && x > OLD.left - 40 && x < OLD.left + OLD.cols + 4) return;
      if (luck < .5) { const C = id('mossy_cobblestone'), D = id('cobblestone'); for (let i = 0; i < 11; i++) for (let j = 0; j < 7; j++) { const edge = !i || i === 10 || !j || j === 6; put(x + i, r + j, edge ? (hash2(x + i, r + j, S) > .5 ? C : D) : 0); if (!edge) put(x + i, r + j, D, 0, 1); } put(x + 5, r + 5, id('spawner')); put(x + 1, r + 5, id('chest')); if (luck < .25) put(x + 9, r + 5, id('chest')); put(x, r + 5, 0); put(x, r + 4, 0); }
      else if (luck < .85) { const P = id('oak_planks'), F = id('oak_fence'); for (let i = 0; i < 44; i++) { for (let j = 0; j < 4; j++) { put(x + i, r + j, 0); put(x + i, r + j, id('dirt'), 0, 1); } if (hash2(i, k, S) > .12) put(x + i, r + 4, P); if (i % 7 === 3) { for (let j = 1; j < 4; j++) put(x + i, r + j, F); for (const q of [-1, 0, 1]) put(x + i + q, r, P); if (hash2(i, 5, S + k) > .5) put(x + i + 1, r + 1, id('torch')); } else if (hash2(i, 6, S + k) > .9) put(x + i, r, id('cobweb')); } put(x + 13, r + 3, id('chest')); if (luck > .7) put(x + 34, r + 3, id('chest')); }
      const g = k * LOT + 20 + Math.floor(hash2(k, 24, S) * 56), q = 100 + Math.floor(hash2(k, 25, S) * 40); if (hash2(k, 26, S) < .3 && !(old && g > OLD.left - 10 && g < OLD.left + OLD.cols + 10)) for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const d = Math.hypot(i, j) + hash2(g + i, q + j, S) * .5; if (d < 5.4) put(g + i, q + j, d > 4.4 ? id('smooth_stone') : d > 3.5 ? id('calcite') : d > 2.4 ? id('amethyst_block') : 0); }
    }

    function tree(put, kind, x, h) {
      const tall = (a, b) => a + Math.floor(hash2(x, 51, S) * (b - a + 1)), leaf = (cx, cr, L, w, up, down) => { for (let y = -up; y <= down; y++) for (let q = -w; q <= w; q++) if (Math.abs(q) + Math.abs(y) * .9 <= w + .6 && !(Math.abs(q) === w && hash2(cx + q, cr + y, S) > .6)) put(cx + q, cr + y, L, 0, 0, 1); };
      const trunk = (T, n, dx = () => 0) => { for (let k = 1; k <= n; k++) put(x + dx(k), h - k, T); };
      if (kind === 'oak' || kind === 'birch') { const n = kind === 'birch' ? tall(5, 7) : tall(4, 6), L = id(kind + '_leaves'); trunk(id(kind + '_log'), n); leaf(x, h - n, L, 2, 2, 1); if (n > 5) leaf(x, h - n - 1, L, 1, 2, 0); }
      else if (kind === 'dark_oak' || kind === 'pale_oak') { const n = tall(5, 7), L = id(kind + '_leaves'); trunk(id(kind + '_log'), n); leaf(x, h - n, L, 3, 1, 1); leaf(x, h - n - 1, L, 2, 1, 0); }
      else if (kind === 'spruce') { const n = tall(6, 10), L = id('spruce_leaves'); trunk(id('spruce_log'), n); for (let k = 2; k <= n + 1; k++) { const w = k > n ? 0 : k === n ? 1 : (n - k) % 2 ? Math.min(3, 1 + ((n - k) >> 1)) : Math.min(2, (n - k) >> 1); for (let q = -w; q <= w; q++) put(x + q, h - k, L, 0, 0, 1); } }
      else if (kind === 'jungle') { const n = tall(7, 13), L = id('jungle_leaves'); trunk(id('jungle_log'), n); leaf(x, h - n, L, 3, 2, 1); if (n > 9) leaf(x + (n % 2 ? 1 : -1), h - Math.round(n * .55), L, 2, 1, 0); for (const q of [-3, -2, 2, 3]) for (let k = 0; k < hash2(x + q, 52, S) * 5; k++) put(x + q, h - n + 2 + k, id('vine'), 0, 0, 1); }
      else if (kind === 'acacia') { const n = tall(4, 6), d = hash2(x, 53, S) > .5 ? 1 : -1, L = id('acacia_leaves'), dx = k => k > 3 ? (k - 3) * d : 0; trunk(id('acacia_log'), n, dx); for (let q = -3; q <= 3; q++) { put(x + dx(n) + q, h - n - 1, L, 0, 0, 1); if (Math.abs(q) < 3) put(x + dx(n) + q, h - n - 2, L, 0, 0, 1); } put(x - d * 1, h - 4, id('acacia_log')); for (let q = -2; q <= 2; q++) put(x - d * 2 + q, h - 5, L, 0, 0, 1); }
      else if (kind === 'cherry') { const n = tall(4, 6), L = id('cherry_leaves'); trunk(id('cherry_log'), n); leaf(x, h - n - 1, L, 3, 1, 1); leaf(x - 3, h - n, L, 2, 1, 1); leaf(x + 3, h - n, L, 2, 1, 1); }
      else if (kind === 'mangrove') { const n = tall(5, 8), L = id('mangrove_leaves'); trunk(id('mangrove_log'), n); leaf(x, h - n, L, 3, 1, 1); for (const q of [-3, 3, 2]) for (let k = 0; k < 1 + hash2(x + q, 52, S) * 4; k++) put(x + q, h - n + 1 + k, id('vine'), 0, 0, 1); }
      else if (kind === 'palm') { const n = tall(5, 7), d = hash2(x, 53, S) > .5 ? 1 : -1, L = id('jungle_leaves'), dx = k => k > 3 ? d : 0; trunk(id('jungle_log'), n, dx); const t = x + dx(n), r = h - n; for (const [q, y] of [[0, -1], [1, -1], [-1, -1], [2, -1], [-2, -1], [3, 0], [-3, 0], [1, -2], [-1, -2], [4, 1], [-4, 1]]) put(t + q, r + y, L, 0, 0, 1); }
      else if (kind === 'shroom') { const n = tall(4, 6), red = hash2(x, 54, S) > .5, C = id(red ? 'red_mushroom_block' : 'brown_mushroom_block'); trunk(id('mushroom_stem'), n); for (let q = -3; q <= 3; q++) put(x + q, h - n - 1, Math.abs(q) < 3 || !red ? C : 0, 0, 0, 1); if (red) { for (const q of [-3, 3]) for (let k = 0; k < 2; k++) put(x + q, h - n + k, C, 0, 0, 1); for (let q = -1; q <= 1; q++) put(x + q, h - n - 2, C, 0, 0, 1); } }
      else if (kind === 'cactus') { for (let k = 1; k <= tall(1, 3); k++) put(x, h - k, id('cactus')); }
      else if (kind === 'crimson' || kind === 'warped') { const n = tall(5, 9), C = id(kind === 'crimson' ? 'nether_wart_block' : 'warped_wart_block'); trunk(id(kind + '_stem'), n); leaf(x, h - n, C, 3, 1, 0); leaf(x, h - n - 1, C, 2, 1, 0); put(x + 2, h - n + 1, id('shroomlight'), 0, 0, 1); put(x - 1, h - n + 1, id('shroomlight'), 0, 0, 1); }
      else if (kind === 'chorus') { const n = tall(3, 7), P = id('chorus_plant'), F = id('chorus_flower'); trunk(P, n); put(x, h - n - 1, F); const d = hash2(x, 53, S) > .5 ? 1 : -1; for (const [q, k] of [[d, 2], [-d, n - 2]]) if (k > 1) { put(x + q, h - k, P, 0, 0, 1); put(x + q, h - k - 1, P, 0, 0, 1); put(x + q, h - k - 2, F, 0, 0, 1); } }
    }
    const spaced = (x, chance) => { const v = hash2(x, 50, S); if (v > chance) return false; for (let q = 1; q < 5; q++) if (hash2(x - q, 50, S) < chance) return false; return true; };

    function overworld(put, x0, x1) {
      for (let x = x0; x < x1; x++) {
        const h = height(x), b = BIOMES[biomeAt(x)], was = inOld(x); if (was) { legacy(put, x, h); continue; }
        const top = id(b.top), under = id(b.under || 'dirt'), sunk = h > SEA, thick = 3 + Math.floor(hash2(x, 8, S) * 2), snowy = b.snow === 1 || (b.snow > 1 && h < b.snow);
        for (let r = Math.min(h, SEA); r < ROWS; r++) {
          const deep = r - h; if (r >= ROWS - 2 - (hash2(x, r, S) > .6 ? 1 : 0)) { put(x, r, id('bedrock')); put(x, r, id('bedrock'), 0, 1); continue; }
          if (deep < 0) { put(x, r, r === SEA && (b.snow || b.look === 'snow') ? id('ice') : id('water')); continue; }
          put(x, r, deep < 4 ? under : r >= deepAt(x) ? id('deepslate') : id(b.deep && deep < 9 ? b.deep : 'stone'), 0, 1);
          if (isCave(x, r, deep) && !(sunk && deep < 9)) { put(x, r, r > ROWS - 13 ? id('lava') : noise2(x / 30, r / 24, S + 70) > .82 && r > 90 && isCave(x, r + 1, deep + 1) === false ? id('water') : 0); continue; }
          let t; if (!deep) t = sunk ? id(b.clay && hash2(x, 9, S) > .5 ? 'clay' : b.sea ? (noise(x / 9, S + 5) > .62 ? 'gravel' : 'sand') : b.top === 'mycelium' ? 'dirt' : 'sand') : snowy ? id(b.rock ? 'snow_block' : b.top) : top; else if (b.bands && r < 82) t = id(STRATA[(r + Math.round(noise(x / 30, S + 6) * 3)) % STRATA.length]); else if (deep < thick) t = snowy && b.rock && deep < 2 ? id('snow_block') : sunk && b.top !== b.under ? id('dirt') : under; else if (b.deep && deep < 8) t = id(b.deep); else t = rock(x, r); put(x, r, t);
        }
      }
      for (let k = Math.floor((x0 - 24) / LOT); k <= Math.floor((x1 + 4) / LOT); k++) under(put, k);
      for (let x = x0 - 8; x < x1 + 8; x++) { if (inOld(x)) continue; const h = height(x), b = BIOMES[biomeAt(x)]; if (h > SEA - (b.look === 'taiga' ? 0 : 1) || isCave(x, h, 0) || taken(x)) continue; let pass = 0; for (const [kind, chance] of b.trees) { if (kind === 'cactus' ? spaced(x, chance) : spaced(x + pass * 5003, chance) && Math.abs(height(x - 1) - h) < 2 && Math.abs(height(x + 1) - h) < 2) { tree(put, kind, x, h); break; } pass++; } }
      for (let x = x0; x < x1; x++) {
        if (inOld(x)) continue; const h = height(x), b = BIOMES[biomeAt(x)], luck = hash2(x, 60, S), which = hash2(x, 61, S), pick = list => id(list[Math.floor(which * list.length)]); if (isCave(x, h, 0) || taken(x)) continue;
        if (h > SEA) { const deep = h - SEA; if (b.sea || b.look === 'ocean') { if (luck < .16 && deep > 5) for (let k = 1; k < 2 + which * (deep - 3); k++) put(x, h - k, id('kelp'), 0, 0, 2); else if (luck < .4) put(x, h - 1, id('seagrass'), 0, 0, 2); else if (luck > .9) { put(x, h - 1, pick(['tube_coral', 'brain_coral', 'bubble_coral', 'fire_coral', 'horn_coral']), 0, 0, 2); if (luck > .95) put(x, h, pick(['tube_coral_block', 'brain_coral_block', 'bubble_coral_block', 'fire_coral_block', 'horn_coral_block'])); } } else if (b.clay && luck < .2) put(x, SEA - 1, id('lily_pad'), 0, 0, 1); continue; }
        if (h === SEA && (height(x + 1) > SEA || height(x - 1) > SEA) && !b.snow && luck < .5) { for (let k = 1; k < 2 + which * 3; k++) put(x, h - k, id('sugar_cane'), 0, 0, 1); continue; }
        if (b.snow === 1 || (b.snow && h < b.snow)) { if (!b.rock && luck > .06) put(x, h - 1, id('snow'), hash2(x, 62, S) > .8 ? 1 : 0, 0, 1); continue; }
        if (luck < b.herb) put(x, h - 1, luck < b.herb * (b.bloom || .22) && b.flowers ? pick(b.flowers) : pick(b.herbs || ['short_grass', 'short_grass', 'tall_grass']), hash2(x, 63, S) > .5 ? 2 : 0, 0, 1);
        else if (b.top === 'grass_block@jungle' && luck > .93) { for (let k = 1; k < 4 + which * 5; k++) put(x, h - k, id('bamboo'), 0, 0, 1); } else if (luck > .986 && luck < .994 && b.herb > .3) put(x, h - 1, id(b.look === 'cherry' ? 'pink_petals' : which > .5 ? 'wildflowers' : 'firefly_bush'), 0, 0, 1);
        else if (luck > .994 && !b.dry && b.top !== 'stone') put(x, h - 1, id('pumpkin'), 0, 0, 1);
      }
      for (let k = Math.floor((x0 - 20) / LOT); k <= Math.floor((x1 + 4) / LOT); k++) { const s = site(k); if (s) build(put, s); }
      for (let x = x0; x < x1; x++) { if (inOld(x)) continue; const h = height(x); for (let r = h + 12; r < ROWS - 16; r++) { const v = hash2(x, r, S + 71); if (v > .05 && v < .955) continue; if (!isCave(x, r, r - h)) continue; if (v < .035 && !isCave(x, r + 1, r + 1 - h)) put(x, r, id('pointed_dripstone'), 0, 0, 1); else if (v > .97 && !isCave(x, r - 1, r - 1 - h)) for (let k = 0; k < 1 + v * 100 % 3; k++) { if (isCave(x, r + k, r + k - h)) put(x, r + k, id('glow_berries'), 0, 0, 1); else break; } else if (v > .955 && r > 128 && !isCave(x, r + 1, r + 1 - h)) put(x, r + 1, id('sculk')); } }
      if (x1 > STRONG.x - 4 && x0 < STRONG.x + 72) fortress(put);
    }
    const STRONG = { x: Math.round((hash2(3, 41, S) > .5 ? 1 : -1) * (640 + hash2(4, 41, S) * 460)), r: 106, wide: 66 };
    function fortress(put) {
      const { x, r, wide } = STRONG, brick = (a, b) => { const v = hash2(a, b, S + 72); return id(v < .16 ? 'mossy_stone_bricks' : v < .3 ? 'cracked_stone_bricks' : 'stone_bricks'); }, room = (a, w, n) => { for (let i = -1; i <= w; i++) for (let j = -1; j <= n; j++) { const edge = i < 0 || i === w || j < 0 || j === n; put(a + i, r - j, edge ? brick(a + i, r - j) : 0); put(a + i, r - j, brick(a + i + 99, r - j), 0, 1); } }, gap = (a, n = 3) => { for (let j = 0; j < n; j++) for (const i of [-1, 0]) put(a + i, r - j, 0); };
      room(x, 15, 5); room(x + 16, 17, 9); room(x + 34, 9, 6); room(x + 44, 21, 9); for (const a of [x + 16, x + 34, x + 44]) gap(a);
      for (const q of [3, 11]) { put(x + q, r - 2, id('torch')); } put(x + 7, r, id('chest')); put(x + 5, r - 4, id('iron_bars')); put(x + 9, r - 4, id('iron_bars'));
      for (let i = 0; i < 17; i++) { if (i % 5 < 3 && i < 15) for (const j of [0, 1, 2]) if (i > 1) put(x + 16 + i, r - j, id('bookshelf')); put(x + 16 + i, r - 4, i === 8 ? id('ladder') : id('oak_planks')); if (i % 5 < 3 && i > 1 && i < 15) for (const j of [5, 6]) put(x + 16 + i, r - j, id('bookshelf')); } for (const j of [0, 1, 2, 3]) put(x + 24, r - j, id('ladder')); put(x + 20, r - 5, id('chest')); put(x + 19, r - 3, id('cobweb')); put(x + 27, r - 8, id('lantern')); put(x + 21, r, 0); put(x + 21, r - 1, 0); put(x + 21, r - 2, 0); for (const q of [18, 19, 20, 22, 23, 25, 26, 27, 28, 29, 30]) for (const j of [0, 1]) put(x + q, r - j, 0);
      put(x + 38, r, id('spawner')); put(x + 36, r - 5, id('cobweb')); put(x + 41, r, id('chest'));
      const px = x + 51; for (let i = 0; i <= 8; i++) put(px + i, r, brick(px + i, r)); for (let i = 1; i <= 7; i++) put(px + i, r + 1, id('lava')); for (let i = 0; i <= 8; i++) put(px + i, r + 2, brick(px + i, r + 2)); put(px, r + 1, brick(px, r + 1)); put(px + 8, r + 1, brick(px + 8, r + 1));
      [[1, 1], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [7, 1]].forEach(([i, j], n) => put(px + i, r - j, id('end_portal_frame'), hash2(n, 42, S) < .22 ? 1 : 0)); put(px - 2, r, id('torch')); put(px + 10, r, id('torch')); put(px + 4, r - 7, id('lantern')); put(px - 5, r, id('chest'));
    }
    const taken = x => { const s = site(Math.floor(x / LOT)); return !!s && x > s.x - 3 && x < s.x + (s.kind === 'house' || s.kind === 'temple' ? 21 : 10); };

    const OLD_TILE = { desert: ['sand', 'sand', 'sandstone'], badlands: ['red_sand', 'terracotta', 'orange_terracotta'], ocean: ['sand', 'sand', 'stone'], snow: ['grass_block@snowy', 'dirt', 'stone', 'spruce'], taiga: ['grass_block@taiga', 'dirt', 'stone', 'spruce'], cherry: ['grass_block@cherry', 'dirt', 'stone', 'cherry'], nether: ['crimson_nylium', 'netherrack', 'netherrack'], end: ['end_stone', 'end_stone', 'end_stone'] }[biome] || ['grass_block', 'dirt', 'stone', 'oak'];
    const bare = ['desert', 'badlands', 'ocean', 'nether', 'end'].includes(biome);
    function legacy(put, x, h) {
      const s = oldSeed, c = x - OLD.left, [T, D, R] = OLD_TILE.map(id);
      for (let r = h; r < ROWS; r++) {
        const deep = r - h, q = r - OLD.down; if (r >= ROWS - 2) { put(x, r, id('bedrock')); put(x, r, id('bedrock'), 0, 1); continue; }
        if (q >= OLD.rows - 2) { put(x, r, r >= deepAt(x) ? id('deepslate') : R, 0, 1); put(x, r, isCave(x, r, deep) && r > 122 ? (r > ROWS - 13 ? id('lava') : 0) : rock(x, r)); continue; }
        const cave = deep > 5 && Math.abs(noise2(c / 13, q / 7, s + 20) - .5) < .055 + Math.min(.05, deep / 600); put(x, r, deep < 4 ? D : R, 0, 1); if (cave) { put(x, r, 0); continue; }
        let t = deep === 0 ? T : deep < 4 ? D : R; if (deep > 3) { const ore = hash2(c, q, s + 30), rare = hash2(c >> 1, q >> 1, s + 31), here = hash2(c, q, s + 32) > .35; if (ore < .018) t = id('coal_ore'); else if (ore < .026 && deep > 14) t = id('iron_ore'); else if (deep >= 14 && deep > 30 && rare < .012 && here) t = id('diamond_ore'); else if (deep > 20 && rare > .985 && here) t = id('gold_ore'); } put(x, r, t);
      }
      if (bare) return;
      for (let a = x - 2; a <= x + 2; a++) { const k = a - OLD.left; if (!oldTree(k)) continue; const g = oldHeight(k) + OLD.down, tall = 4 + Math.floor(hash2(k, 51, s) * 3), W = OLD_TILE[3], dx = x - a; if (!dx) for (let j = 1; j <= tall; j++) put(x, g - j, id(W + '_log')); for (let y = -2; y <= 1; y++) { if (Math.abs(dx) + Math.abs(y) > 3 || (y === 1 && Math.abs(dx) > 1)) continue; put(x, g - tall - y, id(W + '_leaves'), 0, 0, 1); } }
      const luck = hash2(c, 60, s); if (luck < .42) put(x, h - 1, id(luck < .05 ? 'poppy' : luck < .1 ? 'dandelion' : 'short_grass'), 0, 0, 1);
    }
    const trees = new Map();
    function oldTree(k) { if (!trees.size) for (let c = 4; c < OLD.cols - 4; c++) { if (hash2(c, 50, oldSeed) > .11 || Math.abs(oldHeight(c) - oldHeight(c - 1)) > 1 || Math.abs(oldHeight(c) - oldHeight(c + 1)) > 1) { trees.set(c, 0); continue; } trees.set(c, 1); c += 4; } return trees.get(k); }

    const HELL = ['wastes', 'crimson', 'warped', 'souls', 'wastes', 'basalt'], LAVA = 118, hell = wx => HELL[Math.floor(hash2(Math.floor((wx + (noise(wx / 30, S + 90) - .5) * 24) / 90), 5, S) * HELL.length)];
    const hollow = (wx, r) => r > 24 && r < 134 && noise2(wx / 34, r / 19, S + 81) * .65 + noise2(wx / 13, r / 9, S + 82) * .35 > (r < 40 ? .46 + (40 - r) * .02 : r > 118 ? .5 + (r - 118) * .02 : .46);
    function nether(put, x0, x1) {
      for (let x = x0; x < x1; x++) { const b = hell(x); for (let r = 0; r < ROWS; r++) {
        if (r < 14 || r >= ROWS - 2) { put(x, r, id('bedrock')); put(x, r, id('bedrock'), 0, 1); continue; }
        put(x, r, id(b === 'basalt' ? 'basalt' : 'netherrack'), 0, 1); if (hollow(x, r)) { put(x, r, r >= LAVA ? id('lava') : 0); continue; }
        const floor = hollow(x, r - 1) && r - 1 < LAVA, near = floor || hollow(x, r - 2) || hollow(x, r - 3), a = hash2(x >> 1, r >> 1, S + 31), q = hash2(x, r, S + 32) > .3;
        let t = 'netherrack'; if (floor && b === 'crimson') t = 'crimson_nylium'; else if (floor && b === 'warped') t = 'warped_nylium'; else if (near && b === 'souls') t = noise2(x / 5, r / 4, S + 83) > .5 ? 'soul_sand' : 'soul_soil'; else if (b === 'basalt') t = noise2(x / 6, r / 5, S + 84) > .55 ? 'blackstone' : 'basalt'; else if (near && r > LAVA - 5 && hash2(x, r, S) > .6) t = 'magma_block'; else if (q && a < .016) t = 'nether_quartz_ore'; else if (q && a < .024) t = 'nether_gold_ore'; else if (q && r > 122 && a > .9945) t = 'ancient_debris'; else if (noise2(x / 6, r / 5, S + 85) > .82) t = 'blackstone';
        put(x, r, id(t));
      }
      if (b !== 'basalt' && noise(x / 4, S + 86) > .68) for (let r = 24; r < LAVA - 4; r++) if (!hollow(x, r) && hollow(x, r + 1)) for (let k = 1; k < 2 + hash2(x, r, S) * 3 && [0, 1, 2, 3].every(n => hollow(x, r + k + n)); k++) put(x, r + k, id('glowstone'), 0, 0, 1); }
      for (let x = x0 - 6; x < x1 + 6; x++) { const b = hell(x); for (let r = 30; r < LAVA; r++) if (!hollow(x, r) && hollow(x, r - 1)) { const v = hash2(x, r, S + 87); if ((b === 'crimson' || b === 'warped') && spaced(x, .1) && hollow(x, r - 7) && hollow(x, r - 3)) tree(put, b, x, r); else if (v < .3 && (b === 'crimson' || b === 'warped')) put(x, r - 1, id(v < .06 ? b + '_fungus' : b + '_roots'), 0, 0, 1); else if (b === 'souls' && v < .12) put(x, r - 1, id('nether_wart'), Math.floor(v * 30), 0, 1); else if (v > .985) put(x, r - 1, id('fire'), 0, 0, 1); } }
      for (let k = Math.floor((x0 - 50) / 160); k <= Math.floor(x1 / 160); k++) if (hash2(k, 7, S) < .7) { const x = k * 160 + 30 + Math.floor(hash2(k, 8, S) * 60), r = 86 + Math.floor(hash2(k, 9, S) * 14), N = id('nether_bricks'); for (let i = 0; i < 46; i++) { for (let j = 1; j < 6; j++) put(x + i, r - j, 0); put(x + i, r, N); put(x + i, r + 1, N); put(x + i, r - 1, i % 6 === 0 ? id('nether_brick_wall') : 0); if (i % 12 === 5) for (let j = 2; r + j < LAVA + 6; j++) { put(x + i, r + j, N); put(x + i + 1, r + j, N); } } for (let j = 1; j < 6; j++) for (let i = 18; i < 28; i++) { put(x + i, r - j, i === 18 || i === 27 ? (j > 3 ? N : 0) : j === 5 ? N : 0); put(x + i, r - j, N, 0, 1); } put(x + 23, r - 1, id('spawner')); put(x + 25, r - 1, id('chest')); }
    }
    const island = wx => { const v = noise(wx / 60, S + 95) - .5 + (Math.abs(wx) < 70 ? .5 * (1 - Math.abs(wx) / 90) : 0); return v > .02 ? v : 0; };
    const endTop = x => 62 + Math.round((noise(x / 24, S + 96) - .5) * 8), PILLARS = [-46, -32, -18, 18, 32, 46].map((x, k) => ({ x: x + .5, y: endTop(0) - 11 - Math.floor(hash2(k, 31, S) * 11) }));
    function end(put, x0, x1) {
      for (let x = x0; x < x1; x++) { const k = island(x); if (!k) continue; const h = 62 + Math.round((noise(x / 24, S + 96) - .5) * 8), n = Math.round(Math.sqrt(k) * 34 + noise(x / 5, S + 97) * 4); for (let r = h; r < h + n; r++) { put(x, r, id('end_stone')); put(x, r, r > h + 2 ? id('end_stone') : 0, 0, 1); } }
      const top = endTop, h0 = endTop(0); for (let x = Math.max(x0, -6); x < Math.min(x1, 7); x++) { for (let r = h0 - 6; r < h0; r++) put(x, r, 0); for (let r = h0; r < h0 + 8; r++) put(x, r, id(r === h0 && Math.abs(x) < 4 ? 'bedrock' : 'end_stone')); }
      for (const p of PILLARS) for (let i = -1; i < 2; i++) { const x = Math.floor(p.x) + i; for (let r = p.y; r < top(x) + 4; r++) put(x, r, id(r === p.y && !i ? 'bedrock' : 'obsidian')); } for (let i = 0; i < 5; i++) { put(-62 + i, top(-60), id('obsidian')); for (let j = 1; j < 4; j++) put(-62 + i, top(-60) - j, 0); }
      for (let x = x0 - 3; x < x1 + 3; x++) if (island(x) > .05 && Math.abs(x) > 66 && spaced(x, .07)) tree(put, 'chorus', x, top(x));
      for (let k = Math.floor((x0 - 14) / 130); k <= Math.floor(x1 / 130); k++) { const x = k * 130 + 40 + Math.floor(hash2(k, 8, S) * 50); if (hash2(k, 7, S) > .55 || island(x) < .1 || island(x + 9) < .1) continue; const h = Math.min(top(x), top(x + 9)) , P = id('purpur_block'); for (let i = 0; i < 10; i++) for (let j = 0; j < 14; j++) { const edge = !i || i === 9 || !(j % 5) && !(i > 1 && i < 4); put(x + i, h - j, edge ? P : 0); if (!edge) put(x + i, h - j, P, 0, 1); } for (let i = 0; i < 10; i++) for (let r = h + 1; r < Math.max(top(x + i), h + 1); r++) put(x + i, r, P); put(x, h - 1, 0); put(x, h - 2, 0); put(x + 5, h - 11, id('chest')); put(x + 7, h - 1, id('end_rod')); put(x + 6, h - 6, id('ender_chest')); put(x + 8, h - 11, id('dragon_head')); for (let j = 1; j < 12; j++) put(x + 2, h - j, id('ladder')); }
    }

    function fill(map, c0, c1) {
      const { rows, left, tile, kind, back, meta, fixed } = map, x0 = left + c0, x1 = left + c1, cols = map.cols, WATER = id('water'), BED = id('bedrock');
      for (let r = 0; r < rows; r++) { const a = r * cols + c0, b = r * cols + c1; tile.fill(0, a, b); kind.fill(0, a, b); back.fill(0, a, b); meta.fill(0, a, b); fixed.fill(0, a, b); map.placed.fill(0, a, b); }
      const put = (x, r, t, m = 0, wall = 0, soft = 0) => { if (x < x0 || x >= x1 || r < 0 || r >= rows) return; const i = r * cols + x - left; if (wall) { back[i] = t; return; } if (soft === 1 && tile[i]) return; if (soft === 2 && tile[i] !== WATER) return; if (tile[i] === BED && t !== BED) return; tile[i] = t; kind[i] = t ? B.LIST[t].kind : 0; meta[i] = m; fixed[i] = t === BED ? 1 : 0; };
      ({ over: overworld, nether, end })[dim](put, x0, x1);
    }
    function spawn() {
      if (dim === 'end') return { x: .5, y: 62 + Math.round((noise(0, S + 96) - .5) * 8) };
      if (dim === 'nether') { for (let d = 0; d < 400; d++) for (const x of [d, -d]) for (let r = 60; r < LAVA - 2; r++) if (!hollow(x, r) && hollow(x, r - 1) && hollow(x, r - 2) && hollow(x, r - 3)) return { x: x + .5, y: r }; return { x: .5, y: 60 }; }
      if (old) return { x: OLD.left + 120.5, y: height(OLD.left + 120) };
      for (let d = 0; d < 300; d++) for (const x of [d, -d]) if (height(x) < SEA && !isCave(x, height(x), 0) && !taken(x) && Math.abs(height(x) - height(x + 1)) < 2) return { x: x + .5, y: height(x) };
      return { x: .5, y: height(0) };
    }
    const lookAt = wx => dim === 'nether' ? 'nether' : dim === 'end' ? 'end' : BIOMES[biomeAt(wx)].look;
    const oldTile = n => [0, ...OLD_TILE.slice(0, 3), (OLD_TILE[3] || 'oak') + '_log', (OLD_TILE[3] || 'oak') + '_leaves'][n];
    return { strong: dim === 'over' ? STRONG : null, pillars: dim === 'end' ? PILLARS : [], endTop, site: k => dim === 'over' ? site(k) : null, LOT, oldTile: n => n && n < 6 ? id(oldTile(n)) : n, fill, spawn, height, lookAt, biomeAt, biome: wx => BIOMES[biomeAt(wx)] || null, hell: dim === 'nether' ? hell : null, dim, seed, spaceOf: wx => dim === 'over' ? height(wx) : dim === 'nether' ? 0 : 62, tree };
  }

  const LOOT = {
    over: [['bread', 3], ['apple', 4], ['iron', 4], ['coal', 6], ['wheat_seeds', 6], ['oak_sapling', 3], ['string', 4], ['carrot', 4], ['potato', 4], ['torch', 8], ['book', 2], ['arrow', 10], ['leather', 3], ['emerald', 2], ['iron_helmet', 1], ['gold', 3], ['saddle', 0], ['painting', 1], ['teddy', 1]],
    deep: [['iron', 6], ['gold', 5], ['redstone', 10], ['lapis', 8], ['diamond', 2], ['bone', 5], ['gunpowder', 6], ['string', 5], ['golden_apple', 1], ['iron_pick', 0], ['bread', 4], ['melon_seeds', 4], ['pumpkin_seeds', 4], ['beetroot_seeds', 4], ['torch', 12], ['iron_chest', 1], ['bow', 1], ['name', 0], ['ender_pearl', 2], ['rail', 12], ['glass_bottle', 3]],
    nether: [['gold', 8], ['gold_nugget', 20], ['obsidian', 6], ['nether_wart', 5], ['blaze_rod', 2], ['gold_chest', 1], ['flint_and_steel', 1], ['diamond', 2], ['scrap', 1], ['iron', 5], ['magma_cream', 3]],
    end: [['diamond', 5], ['iron', 8], ['gold', 8], ['ender_pearl', 4], ['chorus_fruit', 6], ['diamond_boots', 1], ['diamond_helmet', 1], ['emerald', 5], ['obsidian', 8], ['elytra', 1], ['elytra', 1], ['firework_rocket', 12], ['bread', 6], ['oak_sapling', 2], ['oak_log', 12], ['dirt', 16], ['wheat_seeds', 5]],
  };
  function loot(seed, dim, wx, r) {
    const list = LOOT[dim === 'over' ? (r > 72 ? 'deep' : 'over') : dim], out = Array(27).fill(null), n = 4 + Math.floor(hash2(wx, r, seed + 5) * 5);
    for (let k = 0; k < n; k++) { const [what, max] = list[Math.floor(hash2(wx * 31 + k, r, seed + 6) * list.length)]; if (!max) continue; out[Math.floor(hash2(wx * 17 + k, r, seed + 7) * 27)] = [what, 1 + Math.floor(hash2(wx * 13 + k, r, seed + 8) * max)]; }
    return out;
  }
  window.osyWorldgen = { create, loot, BIOMES, ROWS, SEA, OLD };
})();
