// Пейзаж сборки: пиксельный срез мира, где небо следует за часами игрока,
// а камень внизу переходит в цвет интерфейса. Каждая сборка получает свой
// рельеф (зерно — её id) и биом, из которого берётся цвет акцента.
(() => {
  const PX = 3;      // CSS-пикселей в одном пикселе рисунка
  const B = 8;       // пикселей рисунка в стороне блока
  const FAR_PAD = 10; // запас дальних слоёв по краям, чтобы сдвигать их за мышкой

  const BIOMES = {
    plains:   { name: 'Равнина',       accent: '#86b84f', top: '#79ad45', soil: '#86603f', rock: '#7b7d80', far: '#5f8a52', plant: 'oak',    leaf: '#4c7d31', wood: '#6b5133' },
    taiga:    { name: 'Тайга',         accent: '#66ab90', top: '#5b8f63', soil: '#75563a', rock: '#74787c', far: '#426b5d', plant: 'spruce', leaf: '#2f5745', wood: '#4d3a27' },
    cherry:   { name: 'Вишнёвая роща', accent: '#eda3bf', top: '#8eb756', soil: '#86603f', rock: '#85868a', far: '#b58aa0', plant: 'cherry', leaf: '#eba9c4', wood: '#4a2c33' },
    desert:   { name: 'Пустыня',       accent: '#e2bb63', top: '#e0cf95', soil: '#d3bf83', rock: '#c0a56c', far: '#c4a873', plant: 'cactus', leaf: '#5c8a3c', wood: '#5c8a3c' },
    badlands: { name: 'Бесплодные земли', accent: '#e08a50', top: '#c96f3d', soil: '#a9502f', rock: '#8a3f2a', far: '#9c5a44', plant: 'cactus', leaf: '#60803f', wood: '#60803f', bands: ['#c96f3d', '#a9502f', '#d9a065', '#8e4a38', '#dcc3a4'] },
    snow:     { name: 'Снега',         accent: '#9dc8e2', top: '#eef4f7', soil: '#7a634c', rock: '#878c92', far: '#a9bccb', plant: 'spruce', leaf: '#3a5f58', wood: '#4d3a27', cap: '#eef4f7' },
    ocean:    { name: 'Побережье',     accent: '#5c9fe0', top: '#ddcf99', soil: '#d0bf84', rock: '#8b8d8c', far: '#4c7f9c', plant: 'none',   leaf: '#4c7d31', wood: '#6b5133', water: '#3f74c9' },
    nether:   { name: 'Незер',         accent: '#e5684c', top: '#8a3534', soil: '#6f2b2b', rock: '#5b2425', far: '#4f1a1a', plant: 'fungus', leaf: '#b02d2c', wood: '#5d2540', sky: ['#1f0808', '#350d0b', '#541511', '#7b2416'], lit: 1 },
    end:      { name: 'Край',          accent: '#b795df', top: '#e2e4ae', soil: '#d3d59d', rock: '#bfc18c', far: '#3a2d4b', plant: 'chorus', leaf: '#9b78a8', wood: '#6f5579', sky: ['#0e0b14', '#15101f', '#1d162a', '#271d36'], lit: .92 },
  };
  const DEFAULT_ROTATION = ['plains', 'taiga', 'cherry', 'desert', 'badlands', 'snow', 'ocean'];

  const SKIES = {
    night: { bands: ['#0f1730', '#162242', '#1e2f57', '#2b4270', '#3c5786'], light: .52, tint: '#2a3f78', tintAmount: .28, cloud: '#51648f' },
    dawn:  { bands: ['#46619b', '#7283b1', '#a996b0', '#dca996', '#f0c58c'], light: .86, tint: '#f0a878', tintAmount: .14, cloud: '#f5d9c7' },
    day:   { bands: ['#5c9bdc', '#74aee4', '#8dc0ea', '#a7d1ee', '#c3e1f2'], light: 1, tint: '#ffffff', tintAmount: 0, cloud: '#ffffff' },
    dusk:  { bands: ['#33407a', '#5a5090', '#935f8f', '#cd7574', '#eda066'], light: .76, tint: '#d97352', tintAmount: .18, cloud: '#e3aba2' },
  };
  const phaseAt = hour => hour < 5 || hour >= 21 ? 'night' : hour < 8 ? 'dawn' : hour < 18 ? 'day' : 'dusk';

  // ---------- утилиты ----------
  const hashText = text => { let h = 2166136261; for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const hash2 = (x, y, seed) => { let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const smooth = t => t * t * (3 - 2 * t);
  const noise = (x, seed) => { const i = Math.floor(x), f = smooth(x - i); return hash2(i, 7, seed) * (1 - f) + hash2(i + 1, 7, seed) * f; };
  const ridge = (x, seed) => noise(x, seed) * .65 + noise(x * 2.3, seed + 11) * .35;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);

  const biomeOf = profile => BIOMES[profile?.biome] ? profile.biome : DEFAULT_ROTATION[hashText(profile?.id || 'osy') % DEFAULT_ROTATION.length];

  function painter(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height), data = image.data;
    return {
      canvas,
      set(x, y, c, alpha = 255) {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        const i = (y * width + x) * 4;
        data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = alpha;
      },
      blend(x, y, c, t) {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        const i = (y * width + x) * 4;
        if (!data[i + 3]) { this.set(x, y, c, Math.round(255 * t)); return; }
        for (let k = 0; k < 3; k++) data[i + k] += (c[k] - data[i + k]) * t;
      },
      // Поставить точку, только если там пусто: верх блока не закрывает цветок или факел.
      under(x, y, c, alpha = 255) {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        if (!data[(y * width + x) * 4 + 3]) this.set(x, y, c, alpha);
      },
      // Сделать точку темнее или светлее: тени и свет по граням блоков.
      mul(x, y, f) {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        const i = (y * width + x) * 4;
        if (!data[i + 3]) return;
        for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, data[i + k] * f));
      },
      done() { ctx.putImageData(image, 0, 0); return canvas; },
    };
  }

  // Четыре ступени яркости дают текстуру блока без градиентов.
  const grain = (c, x, y, seed, depth = .16) => { const step = Math.floor(hash2(x, y, seed) * 4) / 3 - .5; return c.map(v => Math.max(0, Math.min(255, v * (1 + step * depth)))); };

  function paintSky(width, height, horizon, sky, seed, stars) {
    const p = painter(width, height), bands = sky.map(toRgb), last = bands.length - 1;
    for (let y = 0; y < height; y++) {
      const t = Math.min(.999, y / Math.max(1, horizon)) * last, i = Math.floor(t), f = Math.max(0, (t - i - .55) / .45);
      for (let x = 0; x < width; x++) p.set(x, y, f > BAYER[(y & 3) * 4 + (x & 3)] ? bands[i + 1] : bands[i]);
    }
    if (stars) for (let i = 0; i < width * horizon / 420; i++) {
      const x = Math.floor(hash2(i, 1, seed) * width), y = Math.floor(hash2(i, 2, seed) * horizon * .8);
      p.set(x, y, [226, 232, 245], hash2(i, 3, seed) > .6 ? 255 : 150);
    }
    return p.done();
  }

  function paintSun(ctx, width, horizon, hour, phase) {
    const night = phase === 'night', t = night ? ((hour + 3) % 24) / 8 : (hour - 5) / 16;
    const x = Math.round(width * (.14 + Math.max(0, Math.min(1, t)) * .72)), y = Math.round(horizon * (.62 - Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * .46));
    const size = night ? 12 : 16;
    ctx.fillStyle = night ? 'rgba(220,230,250,.10)' : 'rgba(255,240,190,.16)';
    ctx.fillRect(x - 6, y - 6, size + 12, size + 12);
    ctx.fillStyle = night ? '#dfe6f2' : phase === 'day' ? '#fff4c4' : '#ffd98f';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = night ? '#bfc9dc' : phase === 'day' ? '#ffe894' : '#ffbf69';
    if (night) { ctx.fillRect(x + 2, y + 2, 3, 3); ctx.fillRect(x + 7, y + 6, 3, 4); ctx.fillRect(x + 3, y + 8, 2, 2); }
    else ctx.fillRect(x + 4, y + 4, size - 8, size - 8);
    return { x, y, size };
  }

  function paintLand(width, height, baseLine, biomeKey, skySet, seed, baseColor, coverOnly, shape = {}) {
    // back — то, что видно за разбитыми блоками: дальние горы и стенка раскопа.
    const p = painter(width, height), back = painter(width, height), biome = BIOMES[biomeKey];
    const cells = new Map(), tops = [], id = (col, row) => `${col},${row}`;
    const light = biome.lit || skySet.light, tint = toRgb(skySet.tint), amount = biome.lit ? 0 : skySet.tintAmount;
    const shade = c => mix(c.map(v => v * light), tint, amount);
    const base = toRgb(baseColor), skyBands = (biome.sky || skySet.bands).map(toRgb), horizonColor = mix(skyBands.at(-2), skyBands.at(-1), skySet === SKIES.day ? .6 : .15);
    const cols = Math.ceil(width / B) + 1;
    const baseRow = Math.round(baseLine / B);
    const surface = shape.surface ?? Math.max(5, Math.min(baseRow - 5, Math.round(baseRow * .66))), relief = shape.relief ?? 7;
    const heightAt = col => Math.round(surface + (ridge(col * .13, seed) - .5) * relief);

    // Откуда светит: утром солнце слева, вечером справа. Освещённые склоны и грани светлее.
    const sun = shape.sunLeft === false ? -1 : 1;
    const far = [];
    if (!coverOnly) {
      // Дальние хребты — три слоя, каждый на своём полотне с запасом по краям: они чуть сдвигаются за мышкой.
      // Чем дальше слой, тем он бледнее; у подножия — дымка, на гребне — светлая кромка.
      const pad = FAR_PAD, wide = width + pad * 2;
      [[.8, 47, .035, 12, -2.5, .3], [.62, 13, .055, 8.5, 0, .6], [.34, 29, .085, 6, 1, 1]].forEach(([haze, salt, freq, rise, lift, depth], layer) => {
        const fp = painter(wide, height), color = mix(shade(toRgb(biome.far)), horizonColor, haze), rim = mix(color, [255, 255, 255], .12);
        const topAt = x => Math.round((surface - rise * .5 + (ridge(Math.floor((x - pad) / 4) * freq, seed + salt) - .5) * rise * 1.7 + lift) * 2) * (B / 2);
        for (let x = 0; x < wide; x++) {
          const top = Math.max(0, topAt(x)), slope = topAt(x + 6) - topAt(x - 6), face = slope ? (slope * sun < 0 ? .05 : -.05) : 0;
          for (let y = top; y < baseLine; y++) {
            const low = Math.min(1, (y - top) / Math.max(8, baseLine - top));
            let c = mix(color.map(v => v * (1 + face)), horizonColor, low * haze * .45);
            if (y < top + 1) c = rim;
            fp.set(x, y, c);
          }
        }
        // На среднем слое — силуэты деревьев.
        if (layer === 1 && biome.plant !== 'none' && biome.plant !== 'cactus' && biome.plant !== 'chorus') {
          const dark = color.map(v => v * .9);
          for (let x = 3; x < wide - 3; x += 7) {
            if (hash2(x, 71, seed) < .45) continue;
            const top = topAt(x), h = 3 + Math.floor(hash2(x, 72, seed) * 3);
            for (let dy = 0; dy < h; dy++) {
              const half = biome.plant === 'spruce' ? Math.floor(dy / 2) : dy ? 2 + (dy > 1 && hash2(x, dy, seed) > .5 ? 1 : 0) : 1;
              for (let dx = -half; dx <= half; dx++) fp.set(x + dx, top - h + dy + 2, dark);
            }
          }
        }
        far.push({ canvas: fp.done(), depth, pad });
      });
    }

    const top = toRgb(biome.top), soil = toRgb(biome.soil), rock = toRgb(biome.rock), ores = ['#3f6fd0', '#e0b84a', '#c9483a', '#d89a78', '#59c7b0'].map(toRgb);
    const bands = biome.bands?.map(toRgb), sea = surface + 1;
    for (let col = 0; col < cols; col++) {
      const groundRow = tops[col] = heightAt(col);
      for (let row = Math.min(groundRow, sea); row * B < height; row++) {
        const dissolve = (row - (baseRow - 3)) / 3;
        const isBase = row >= baseRow || hash2(col, row, seed + 5) < dissolve;
        if (!isBase && coverOnly) { if (row < baseRow - 2) continue; }
        if (row < groundRow) {
          if (biome.water && row >= sea && !coverOnly) {
            const water = shade(toRgb(biome.water));
            for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) p.blend(col * B + x, row * B + y, row === sea && y < 1 ? mix(water, [255, 255, 255], .35) : water, .84);
          }
          continue;
        }
        const depth = row - groundRow;
        const ore = depth > 3 && hash2(col, row, seed + 91) > .945 ? ores[Math.floor(hash2(col, row, seed + 92) * ores.length)] : null;
        for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
          const ax = col * B + x, ay = row * B + y;
          if (isBase) { p.set(ax, ay, base); continue; }
          let color;
          if (bands) color = bands[(row + Math.floor(hash2(0, row, seed) * 2)) % bands.length];
          else if (depth === 0) color = y < 2 || (y < 4 && hash2(ax, 3, seed) > (y - 1) * .33) ? top : soil;
          else color = depth < 3 ? soil : rock;
          if (ore && x > 0 && x < 7 && y > 0 && y < 7 && hash2(ax >> 1, ay >> 1, seed + 3) > .6) color = ore;
          color = shade(grain(color, ax, ay, seed));
          // грань блока читается тонкой тенью снизу, а не обводкой
          if (y === B - 1 && depth > 0 && !bands) color = color.map(v => v * .9);
          // Объём: чем глубже под поверхностью, тем темнее; бок ступеньки светлый к солнцу и тёмный от него.
          // Передняя грань верхнего блока темнее его верха — так читается, что верх смотрит в небо.
          let lit = (1 - Math.min(.3, (ay - groundRow * B) / B * .045)) * (depth === 0 && y >= 2 ? .9 : 1);
          if (x < 2 && heightAt(col - 1) > row) lit *= sun > 0 ? (x ? 1.05 : 1.12) : (x ? .9 : .8);
          if (x > B - 3 && heightAt(col + 1) > row) lit *= sun < 0 ? (x < B - 1 ? 1.05 : 1.12) : (x < B - 1 ? .9 : .8);
          if (lit !== 1) color = color.map(v => Math.min(255, v * lit));
          p.set(ax, ay, color);
          if (depth && !coverOnly) back.set(ax, ay, color.map(v => v * .4));
        }
      }
    }
    // Верхняя грань: камера чуть сверху, поэтому над каждым столбцом видна полоска верха блока.
    // Фигурки стоят на её переднем краю — на прежней высоте земли.
    if (!coverOnly) for (let col = 0; col < cols; col++) {
      const row = tops[col]; if (biome.water && row > sea) continue;
      const c = bands ? bands[(row + Math.floor(hash2(0, row, seed) * 2)) % bands.length] : top;
      for (let x = 0; x < B; x++) {
        const ax = col * B + x, y0 = row * B, edge = (x === 0 && heightAt(col - 1) > row) || (x === B - 1 && heightAt(col + 1) > row);
        const face = k => shade(grain(c.map(v => Math.min(255, v * k)), ax, y0 - k * 9, seed + 8, .1));
        p.set(ax, y0 - 1, edge ? face(1.08) : face(1.2));
        p.set(ax, y0 - 2, face(1.04));
        p.set(ax, y0 - 3, face(.88));
        if (!bands && biomeKey !== 'desert' && biomeKey !== 'ocean' && hash2(ax, 77, seed) > .8) p.set(ax, y0 - 4, face(.8));
      }
    }
    // Высота поверхности под точкой x — туда встают фигурки игроков.
    const finish = () => {
      const image = p.done(), art = image.getContext('2d'), whole = document.createElement('canvas'), grass = tops.slice(), lost = [];
      whole.width = width; whole.height = height; whole.getContext('2d').drawImage(image, 0, 0);
      image.back = back.done(); image.far = far;
      image.groundAt = x => { const col = Math.floor(x / B); return (coverOnly ? baseRow - 2 : Math.min(tops[col] ?? heightAt(col), biome.water ? sea : 1e6)) * B; };

      // ---------- разрушение ----------
      const digs = row => !coverOnly && row <= baseRow - 4 && !(biome.water && row >= sea);
      // Ветка держится, пока по соседним блокам от неё можно дойти до земли.
      const held = () => {
        const ok = new Set(), next = [...cells.values()].filter(c => c.row === tops[c.col] - 1);
        while (next.length) {
          const c = next.pop(), key = id(c.col, c.row);
          if (ok.has(key)) continue;
          ok.add(key);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = cells.get(id(c.col + dx, c.row + dy)); if (n) next.push(n); }
        }
        return ok;
      };
      const steady = held();
      for (const key of [...cells.keys()]) if (!steady.has(key)) cells.delete(key);
      const plants = new Set(cells.keys());
      const tuft = c => c.kind === 'ground' && c.row === grass[c.col] && !plants.has(id(c.col, c.row - 1)); // цветок на блоке
      const cut = cell => {
        const sprite = document.createElement('canvas'); sprite.width = sprite.height = B;
        sprite.getContext('2d').drawImage(image, cell.col * B, cell.row * B, B, B, 0, 0, B, B);
        art.clearRect(cell.col * B, (cell.row - (tuft(cell) ? 1 : 0)) * B, B, B * (tuft(cell) ? 2 : 1));
        lost.push(cell);
        return { ...cell, sprite };
      };
      image.blockAt = (x, y) => {
        const col = Math.floor(x / B), row = Math.floor(y / B), top = tops[col];
        return cells.get(id(col, row)) || (top !== undefined && row >= top && row <= top + 1 && digs(top) ? { col, row: top, kind: 'ground' } : null);
      };
      image.breakBlock = ({ col, row }) => {
        const cell = cells.get(id(col, row)), out = [];
        if (cell) { cells.delete(id(col, row)); out.push(cut(cell)); }
        else if (row === tops[col] && digs(row)) { tops[col]++; out.push(cut({ col, row, kind: 'ground' })); }
        else return out;
        const ok = held();
        for (const [key, c] of [...cells]) if (!ok.has(key)) { cells.delete(key); out.push({ ...cut(c), fall: true }); }
        return out;
      };
      // Мир отрастает снизу вверх: сначала земля, потом стволы и листва.
      image.mend = () => {
        if (!lost.length) return false;
        lost.sort((a, b) => (a.kind === 'ground') - (b.kind === 'ground') || a.row - b.row);
        const c = lost.pop(), up = tuft(c) ? 1 : 0, box = [c.col * B, (c.row - up) * B, B, B * (1 + up)];
        art.drawImage(whole, ...box, ...box);
        if (c.kind === 'ground') tops[c.col] = c.row; else cells.set(id(c.col, c.row), c);
        return true;
      };
      return image;
    };
    if (coverOnly) return finish();

    // crown — середина и верх кроны в точках: листва светлее сверху и со стороны солнца, ствол — с одного бока.
    let crown = null;
    const block = (col, row, c, salt, hole = 0) => {
      const color = toRgb(c), wood = c === biome.wood;
      cells.set(id(col, row), { col, row, kind: wood ? 'wood' : 'leaf' });
      for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
        const ax = col * B + x, ay = row * B + y;
        if (hole && hash2(ax >> 1, ay >> 1, seed + salt) < hole) continue;
        let lit = 1;
        if (wood) lit = (sun > 0 ? x < 2 : x > B - 3) ? 1.1 : (sun > 0 ? x > B - 3 : x < 2) ? .8 : 1;
        else if (crown) lit = Math.max(.72, Math.min(1.22, 1 + (crown.x - ax) / crown.w * sun * .2 - ((ay - crown.y) / crown.h - .45) * .32));
        p.set(ax, ay, shade(grain(color, ax, ay, seed + salt, .26)).map(v => Math.min(255, v * lit)));
      }
    };
    // Тень дерева на земле: тёмное пятно у ствола, сдвинутое от солнца.
    const shadow = (col, ground, reach) => {
      const cx = col * B + B / 2 - sun * B * .6, gy = ground * B;
      for (let x = Math.round(cx - reach * B); x <= Math.round(cx + reach * B); x++) {
        const k = 1 - Math.abs(x - cx) / (reach * B + 1);
        for (let y = gy - 2; y < gy + 2; y++) p.mul(x, y, 1 - .26 * k * (y < gy ? .8 : 1));
      }
    };
    let last = -9;
    for (let col = 1; col < cols - 1; col++) {
      const ground = heightAt(col), roll = hash2(col, 99, seed);
      if (biome.water && ground > sea) continue;
      const gap = biome.plant === 'cactus' || biome.plant === 'chorus' ? 6 : biome.plant === 'spruce' ? 4 : 7;
      if (roll > .62 && col - last >= gap && biome.plant !== 'none') {
        last = col;
        const tall = (biome.plant === 'oak' || biome.plant === 'cherry' ? 4 : 3) + Math.floor(hash2(col, 98, seed) * 2);
        if (biome.plant === 'oak' || biome.plant === 'cherry') {
          shadow(col, ground, 2.2);
          for (let i = 1; i <= tall; i++) block(col, ground - i, biome.wood, 20);
          crown = { x: col * B + B / 2, y: (ground - tall - 2) * B, w: 2.5 * B, h: 4 * B };
          for (let dy = 0; dy < 4; dy++) { const reach = dy < 2 ? 1 : 2; for (let dx = -reach; dx <= reach; dx++) if (dy || Math.abs(dx) < 1 || hash2(col + dx, 41, seed) > .45) block(col + dx, ground - tall - 2 + dy, biome.leaf, 30, dy === 3 ? .16 : Math.abs(dx) === reach ? .1 : 0); }
        } else if (biome.plant === 'spruce') {
          shadow(col, ground, 1.5);
          block(col, ground - 1, biome.wood, 20);
          crown = { x: col * B + B / 2, y: (ground - 2 - tall) * B, w: 1.5 * B, h: (tall + 1) * B };
          for (let i = 0; i < tall + 1; i++) { const reach = i === tall ? 0 : (tall - i) % 2 ? 1 : 0; for (let dx = -reach; dx <= reach; dx++) block(col + dx, ground - 2 - i, biome.leaf, 30, dx ? .18 : 0); }
          if (biome.cap) for (let x = 1; x < B - 1; x++) { p.set(col * B + x, (ground - 2 - tall) * B, shade(toRgb(biome.cap))); p.set(col * B + x, (ground - 2 - tall) * B + 1, shade(toRgb(biome.cap))); }
        } else if (biome.plant === 'cactus') {
          for (let i = 1; i < tall - 1; i++) cells.set(id(col, ground - i), { col, row: ground - i, kind: 'leaf' });
          for (let i = 1; i < tall - 1; i++) for (let y = 0; y < B; y++) for (let x = 1; x < B - 1; x++) p.set(col * B + x, (ground - i) * B + y, shade(grain(toRgb(biome.leaf).map(v => v * (x % 2 ? 1 : .84)), x, y, seed)));
        } else if (biome.plant === 'fungus') {
          shadow(col, ground, 1.6);
          for (let i = 1; i <= tall; i++) block(col, ground - i, biome.wood, 20);
          crown = { x: col * B + B / 2, y: (ground - tall - 2) * B, w: 1.5 * B, h: 3 * B };
          for (let dx = -1; dx <= 1; dx++) block(col + dx, ground - tall - 1, biome.leaf, 30);
          block(col, ground - tall - 2, biome.leaf, 31); block(col + 1, ground - tall, '#f0b563', 32);
        } else if (biome.plant === 'chorus') {
          for (let i = 1; i <= tall; i++) cells.set(id(col, ground - i), { col, row: ground - i, kind: 'wood' });
          for (let i = 1; i <= tall; i++) for (let y = 0; y < B; y++) for (let x = 2; x < B - 2; x++) p.set(col * B + x, (ground - i) * B + y, shade(grain(toRgb(biome.wood), x, y, seed)));
          block(col, ground - tall - 1, biome.leaf, 30);
        }
        crown = null;
      } else if (['plains', 'cherry', 'taiga'].includes(biomeKey) && hash2(col, 55, seed) > .5) {
        const x0 = col * B + 2 + Math.floor(hash2(col, 56, seed) * 4), y0 = ground * B - 1, flower = ['#e8d34f', '#d8594c', '#e9e6dc', biome.leaf][Math.floor(hash2(col, 57, seed) * 4)];
        p.set(x0, y0, shade(toRgb(biome.leaf))); p.set(x0, y0 - 1, shade(toRgb(biome.leaf))); p.set(x0, y0 - 2, shade(toRgb(flower))); p.set(x0 + 1, y0 - 2, shade(toRgb(flower)));
      }
    }
    return finish();
  }

  // Мир игрока в разрезе: передняя плоскость — там, где он стоит, за ней всё темнее и дальше.
  const W = 16; // точек в блоке
  function paintWorld(width, height, baseLine, view, skySet, biomeSky, baseColor, sunLeft = true) {
    const front = painter(width, height), back = painter(width, height), base = toRgb(baseColor), seed = hashText(view.world);
    const { cols, rows, layers } = view, sunny = biomeSky ? .8 : skySet.light, tint = toRgb(skySet.tint), amount = biomeSky ? 0 : skySet.tintAmount;
    const bands = (biomeSky || skySet.bands).map(toRgb), haze = bands.at(-1);
    const baseRow = Math.round(baseLine / W), floor = Math.max(3, Math.min(baseRow - 3, Math.round(baseRow * .7)));
    // Столбец и строка экрана → клетка мира.
    const left = Math.round(width * .52 / W - .5), c0 = view.mid - left, r0 = view.feet - floor;
    const at = (c, r) => c + c0 < 0 || c + c0 >= cols || r + r0 < 0 || r + r0 >= rows ? -1 : (r + r0) * cols + c + c0;
    const broken = new Set();
    const lamp = (light, out) => {
      const s = Math.pow((light >> 4) / 15, 1.3) * sunny, b = Math.pow((light & 15) / 15, 1.1) * .95, bright = .24 + .76 * Math.max(s, b), warm = b > s ? Math.min(.32, b - s) : 0, cold = s >= b ? amount : 0;
      out[0] = bright; out[1] = bright * (1 - warm * .3); out[2] = bright * (1 - warm); out[3] = cold; return out;
    };
    const mul = [1, 1, 1, 0], color = [0, 0, 0];
    // edge — с каких сторон у камня пустота: в темноте край обведён, чтобы ход читался.
    // Объём: открытый бок блока светлее со стороны солнца и темнее с другой. Под землёй, где неба нет, разницы почти нет.
    const sun = sunLeft ? 1 : -1;
    function stamp(p, col, row, tile, light, far, edge = -1) {
      lamp(light, mul);
      const gloom = edge < 0 ? 0 : 1 - Math.min(1, (light >> 4) / 9), sky = (light >> 4) / 15;
      const fog = far ? Math.min(.38, far / view.deep * .4) * (light >> 4) / 15 : 0, dim = far ? Math.max(.6, .86 - far * .012) : 1 - gloom * .4, from = (tile - 1) * 1024;
      const side = edge > 0 ? x => (edge & 4 && x < 3 ? (sun > 0 ? 1 + (3 - x) * .045 : 1 - (3 - x) * .07) : 1) * (edge & 8 && x > W - 4 ? (sun < 0 ? 1 + (x - W + 4) * .045 : 1 - (x - W + 4) * .07) : 1) : null;
      const paint = (x, y, extra) => {
        const i = from + (y * W + x) * 4;
        const rim = gloom && edge && (edge & 1 && y === 0 || edge & 2 && y === W - 1 || edge & 4 && x === 0 || edge & 8 && x === W - 1) ? 1 - gloom * .6 : 1;
        const lit = side ? 1 + (side(x) - 1) * sky : 1;
        for (let k = 0; k < 3; k++) { let v = view.tiles[i + k] * mul[k] * dim * rim * lit * extra; v += (tint[k] * .8 - v) * mul[3] * .6; color[k] = Math.min(255, v + (haze[k] - v) * fog); }
        return view.tiles[i + 3];
      };
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        if (!view.tiles[from + (y * W + x) * 4 + 3]) continue;
        const a = paint(x, y, 1);
        if (a > 250) p.set(col * W + x, row * W + y, color); else p.blend(col * W + x, row * W + y, color, a / 255);
      }
      // Над открытым сверху блоком — полоска его верхней грани: камера чуть сверху. Ниже по полоске светлее.
      if (edge > 0 && edge & 1) for (let x = 0; x < W; x++) {
        if (view.tiles[from + x * 4 + 3] < 250) continue;
        [[1, 1.2], [2, 1.06], [3, .94], [4, .82]].forEach(([dy, k]) => { paint(x, Math.min(W - 1, dy - 1), 1 + (k - 1) * Math.max(.35, sky)); p.under(col * W + x, row * W - dy, color.slice()); });
      }
    }
    const fillCell = (p, col, row, c) => { for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) p.set(col * W + x, row * W + y, c); };
    const screenCols = Math.ceil(width / W), screenRows = Math.ceil(height / W), dark = [13, 13, 17];
    const isBase = (col, row) => row >= baseRow || hash2(col, row, seed + 5) < (row - (baseRow - 2)) / 2;
    for (let col = 0; col < screenCols; col++) for (let row = 0; row < screenRows; row++) {
      if (isBase(col, row)) { fillCell(front, col, row, base); continue; }
      const i = at(col, row);
      // Ниже края вырезанного куска — просто толща земли.
      if (i < 0) { if (row + r0 >= rows) fillCell(front, col, row, dark); continue; }
      if (!view.sky[i]) fillCell(back, col, row, dark);
      for (let n = layers - 1; n >= 0; n--) { const j = i * layers + n; if (view.back[j]) stamp(back, col, row, view.back[j], view.backLight[j], view.depth[j]); }
      if (!view.front[i]) continue;
      const hollow = (c, r) => { const j = at(c, r); return j >= 0 && !view.solid[j]; };
      stamp(front, col, row, view.front[i], view.frontLight[i], 0, view.solid[i] ? hollow(col, row - 1) | hollow(col, row + 1) << 1 | hollow(col - 1, row) << 2 | hollow(col + 1, row) << 3 : -1);
    }
    const image = front.done(), art = image.getContext('2d'), whole = document.createElement('canvas'), lost = [];
    whole.width = width; whole.height = height; whole.getContext('2d').drawImage(image, 0, 0);
    image.back = back.done();

    // ---------- где стоять ----------
    const tops = [];
    let span = [left, left];
    // Обычно сквозь деревья проходят, но если игрок стоит на ветке — она и есть земля.
    const branch = view.solid[at(left, floor)] > 1;
    const hard = (c, r, kinds = 1) => { const i = at(c, r); return i >= 0 && !broken.has(c + ',' + r) && (kinds && !branch ? view.solid[i] === 1 : view.solid[i] > 0); };
    function walk() {
      span = [left, left];
      const drop = (c, r) => { while (r < baseRow && !hard(c, r)) r++; return r; };
      tops.length = 0; tops[left] = drop(left, floor);
      for (const dir of [-1, 1]) {
        let was = tops[left], calm = true;
        for (let c = left + dir; c >= 0 && c < screenCols; c += dir) {
          let f = was;
          if (hard(c, f - 1)) { let up = 0; while (up < 4 && hard(c, f - 1)) { f--; up++; } if (up > 3 || hard(c, f - 2)) f = 0; } else f = drop(c, f);
          tops[c] = f;
          if (calm && f > 0 && Math.abs(f - was) <= 2) span[dir < 0 ? 0 : 1] = c; else calm = false;
          if (f > 0) was = f;
        }
      }
    }
    walk();
    image.groundAt = x => (tops[Math.max(0, Math.min(screenCols - 1, Math.floor(x / W)))] ?? floor) * W;
    image.span = () => [span[0] * W + W / 2, (span[1] + 1) * W - W / 2];

    // ---------- разрушение ----------
    const KIND = [null, 'ground', 'wood', 'leaf'];
    image.blockAt = (x, y) => { const col = Math.floor(x / W), row = Math.floor(y / W), i = at(col, row); return i >= 0 && row < baseRow - 2 && hard(col, row, 0) ? { col, row, kind: KIND[view.solid[i]] } : null; };
    image.breakBlock = ({ col, row }) => {
      const i = at(col, row); if (i < 0 || !hard(col, row, 0)) return [];
      const sprite = document.createElement('canvas'); sprite.width = sprite.height = B;
      const c = sprite.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(image, col * W, row * W, W, W, 0, 0, B, B);
      // Цветок или факел на блоке и полоска его верха пропадают вместе с ним.
      const j = at(col, row - 1), up = j >= 0 && !view.solid[j] ? 1 : 0;
      art.clearRect(col * W, (row - up) * W, W, W * (1 + up));
      broken.add(col + ',' + row); lost.push([col, row, up]); walk();
      return [{ col, row, kind: KIND[view.solid[i]], sprite }];
    };
    image.mend = () => {
      const last = lost.pop(); if (!last) return false;
      const [col, row, up] = last, box = [col * W, (row - up) * W, W, W * (1 + up)];
      art.clearRect(...box); art.drawImage(whole, ...box, ...box);
      broken.delete(col + ',' + row); walk();
      return true;
    };
    return image;
  }

  // ---------- живая сцена ----------
  function createScene(canvas, host, panel, ready) {
    const ctx = canvas.getContext('2d');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let current = null, layers = null, drift = 0, hurt = 0, world = null, px = PX, unit = B, sun = null;

    function rebuild() {
      const rect = host.getBoundingClientRect();
      if (!current || rect.width < 10 || rect.height < 10) return;
      // Блоки настоящего мира крупнее, поэтому точка мельче; на большом экране — снова крупная.
      px = world ? (rect.width > 1700 ? 3 : 2) : PX; unit = world ? W : B;
      const width = Math.ceil(rect.width / px), height = Math.ceil(rect.height / px);
      canvas.width = width; canvas.height = height;
      const now = new Date(), hour = world?.hour ?? now.getHours() + now.getMinutes() / 60, phase = phaseAt(hour);
      const biome = world ? world.dim === 'the_nether' ? BIOMES.nether : world.dim === 'the_end' ? BIOMES.end : BIOMES.plains : BIOMES[current.biome], sky = SKIES[phase], seed = hashText(current.id);
      const baseLine = height - Math.round(panel.offsetHeight / px);
      const horizon = baseLine * .72;
      let skyCanvas = null;
      sun = null;
      if (!current.cover) {
        skyCanvas = paintSky(width, height, horizon, biome.sky || sky.bands, seed, phase === 'night' && !biome.sky || biome === BIOMES.end);
        if (!biome.sky) sun = paintSun(skyCanvas.getContext('2d'), width, horizon, hour, phase);
      }
      const clouds = [];
      if (!current.cover && !biome.sky) for (let i = 0; i < Math.max(3, width / 70); i++) {
        const y = Math.round((.06 + hash2(i, 4, seed) * .42) * horizon), x = hash2(i, 5, seed) * (width + 80), long = 2 + Math.floor(hash2(i, 6, seed) * 3);
        clouds.push({ x, y, parts: [[0, 4, long * B + 8, 5], [B, 0, long * B - 6, 5]] });
      }
      layers = { sky: skyCanvas, land: world ? paintWorld(width, height, baseLine, world, sky, biome.sky, current.base, !sun || sun.x < width / 2) : paintLand(width, height, baseLine, current.biome, sky, seed, current.base, !!current.cover, { sunLeft: !sun || sun.x < width / 2, ...(current.flat ? { surface: Math.max(4, Math.floor(baseLine / B) - 2), relief: 2 } : {}) }), clouds, cloudColor: sky.cloud, phase };
      draw();
      ready?.();
    }
    function draw() {
      if (!layers) return;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      if (layers.sky) ctx.drawImage(layers.sky, 0, 0);
      ctx.globalAlpha = layers.phase === 'night' ? .3 : .72; ctx.fillStyle = layers.cloudColor;
      for (const cloud of layers.clouds) {
        const x = Math.round((cloud.x + drift) % (width + 80)) - 60;
        for (const [dx, dy, w, h] of cloud.parts) ctx.fillRect(x + dx, cloud.y + dy, w, h);
      }
      ctx.globalAlpha = 1;
      // Дальние хребты: чем ближе слой, тем сильнее он сдвигается за мышкой — пейзаж кажется объёмным.
      for (const layer of layers.land.far || []) ctx.drawImage(layer.canvas, Math.round(-layer.pad - lean * layer.pad * layer.depth), 0);
      // В «Моём мире» за мышкой чуть сдвигается задний план: стены и блоки за передней плоскостью.
      ctx.drawImage(layers.land.back, layers.land.far ? 0 : Math.round(-lean * 3), 0);
      ctx.drawImage(layers.land, 0, 0);
    }
    // Сдвиг за мышкой: плавно догоняет курсор, без лишних кадров, когда мышка стоит.
    let lean = 0, leanTo = 0, leaning = 0;
    const settle = () => {
      leaning = 0;
      if (!(layers?.land.far?.length || world) || document.hidden || !host.offsetParent) return;
      lean += (leanTo - lean) * .12;
      if (Math.abs(leanTo - lean) < .004) lean = leanTo;
      draw();
      if (lean !== leanTo) leaning = requestAnimationFrame(settle);
    };
    addEventListener('pointermove', e => {
      if (calm.matches) return;
      leanTo = Math.max(-1, Math.min(1, (e.clientX / Math.max(1, innerWidth) - .5) * 2));
      if (!leaning) leaning = requestAnimationFrame(settle);
    }, { passive: true });
    let pending = 0;
    const schedule = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(rebuild); };
    new ResizeObserver(schedule).observe(host);
    new ResizeObserver(schedule).observe(panel);
    setInterval(() => { if (calm.matches || document.hidden || !layers?.clouds.length || !host.offsetParent) return; drift += 1; draw(); }, 260);
    setInterval(schedule, 10 * 60 * 1000);
    // Через сорок пять секунд тишины разбитое начинает возвращаться, блок за блоком.
    setInterval(() => { if (!layers || Date.now() - hurt < 45000 || document.hidden || !host.offsetParent) return; if (layers.land.mend()) { draw(); ready?.(); } }, 220);
    const sized = b => ({ ...b, x: b.col * unit * px, y: b.row * unit * px, size: unit * px });
    return {
      groundAt: x => layers ? layers.land.groundAt(x / px) * px : 0,
      // Где человечкам есть место: в шахте это только ход.
      span: () => layers?.land.span?.().map(x => x * px) || null,
      // В настоящем мире человечек ростом в два блока.
      scale: () => world ? px : 0,
      // Сетка пейзажа: сколько точек экрана в пикселе рисунка и пикселей рисунка в блоке.
      grid: () => ({ px, unit }),
      // Солнце или луна (в точках экрана), время суток и биом — для двора на главной.
      sky: () => layers ? { sun: sun && { x: sun.x * px, y: sun.y * px, size: sun.size * px }, phase: layers.phase, biome: world ? (world.dim === 'the_nether' ? 'nether' : world.dim === 'the_end' ? 'end' : 'plains') : current?.biome, cover: !!current?.cover, world: !!world } : null,
      // Блок под точкой, если его можно разбить; smash возвращает осколки.
      block(x, y) { const b = layers?.land.blockAt(x / px, y / px); return b ? sized(b) : null; },
      smash(b) { const out = layers ? layers.land.breakBlock(b).map(sized) : []; if (out.length) { hurt = Date.now(); draw(); } return out; },
      // view — кусок мира игрока (main/landscape.js) или null.
      show(next, view = null) { const key = JSON.stringify(next); if (key === JSON.stringify(current) && view === world) return; current = next; world = next.cover ? null : view; schedule(); },
    };
  }

  // ---------- картинки для остальных экранов ----------
  const clock = () => { const now = new Date(); return now.getHours() + now.getMinutes() / 60; };
  // Небольшой вид мира; возвращает высоту земли, чтобы поставить на неё фигурку.
  function view(canvas, { id, biome: key, scale = 2 }) {
    const width = Math.ceil(canvas.clientWidth / scale), height = Math.ceil(canvas.clientHeight / scale);
    if (width < 16 || height < 16) return null;
    canvas.width = width; canvas.height = height;
    const hour = clock(), phase = phaseAt(hour), biome = BIOMES[key] || BIOMES.plains, seed = hashText(id), horizon = height * .9;
    const sky = paintSky(width, height, horizon, biome.sky || SKIES[phase].bands, seed, phase === 'night' && !biome.sky || key === 'end');
    const sun = biome.sky ? null : paintSun(sky.getContext('2d'), width, horizon, hour, phase);
    const land = paintLand(width, height, height + B * 4, BIOMES[key] ? key : 'plains', SKIES[phase], seed, '#000000', false, { surface: Math.floor(height / B) - 1, relief: 2.4, sunLeft: !sun || sun.x < width / 2 });
    const ctx = canvas.getContext('2d');
    ctx.drawImage(sky, 0, 0);
    for (const layer of land.far) ctx.drawImage(layer.canvas, -layer.pad, 0);
    ctx.drawImage(land.back, 0, 0); ctx.drawImage(land, 0, 0);
    return land;
  }
  // Кромка земли над страницей: дёрн, под ним грунт, а ниже камень рассыпается в цвет интерфейса.
  // Слева, под заголовком, блоков почти нет.
  function paintCrust(cols, rows, key, baseColor, seed) {
    const p = painter(cols * B, rows * B), biome = BIOMES[key], phase = SKIES[phaseAt(clock())], light = biome.lit || phase.light, tint = toRgb(phase.tint), amount = biome.lit ? 0 : phase.tintAmount;
    const base = toRgb(baseColor), top = toRgb(biome.top), soil = toRgb(biome.soil), rock = toRgb(biome.rock), bands = biome.bands?.map(toRgb), filled = new Set();
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const reach = smooth(Math.max(0, Math.min(1, (col / cols - .3) / .7)));
      const has = !row || filled.has(`${col},${row - 1}`) && hash2(col, row, seed) < (row === 1 ? .15 + reach * (rows > 2 ? .75 : .45) : reach * (1 - row / (rows + .5)));
      if (!has) continue;
      filled.add(`${col},${row}`);
      for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
        const ax = col * B + x, ay = row * B + y;
        let color = bands ? bands[row % bands.length] : row ? row > 1 ? rock : soil : y < 2 || (y < 4 && hash2(ax, 3, seed) > (y - 1) * .33) ? top : soil;
        color = mix(grain(color, ax, ay, seed).map(v => v * light), tint, amount);
        p.set(ax, ay, mix(color, base, [0, .2, .5, .72][row] ?? .8));
      }
    }
    return p.done();
  }
  function crust(canvas, { id, biome, base }) {
    const width = Math.ceil(canvas.clientWidth / PX), height = Math.ceil(canvas.clientHeight / PX);
    if (width < 16 || height < B) return;
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(paintCrust(Math.ceil(width / B), Math.ceil(height / B), biome, base, hashText(id)), 0, 0);
  }
  const turf = (biome, base) => paintCrust(32, 1, biome, base, 7).toDataURL();

  // Иконка сборки — один блок её биома.
  const icons = {};
  function blockIcon(key) {
    if (icons[key]) return icons[key];
    const biome = BIOMES[key], p = painter(16, 16), seed = hashText(key), top = toRgb(biome.top), soil = toRgb(biome.soil);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = 4 + Math.floor(hash2(x, 1, seed) * 3);
      let color = biome.bands ? toRgb(biome.bands[Math.floor(y / 4) % biome.bands.length]) : biome.water && y > 5 ? toRgb(biome.water) : y < edge ? top : soil;
      p.set(x, y, grain(color, x, y, seed, .22));
    }
    if (biome.plant === 'cherry') for (let i = 0; i < 9; i++) p.set(Math.floor(hash2(i, 8, seed) * 16), Math.floor(hash2(i, 9, seed) * 5), toRgb(biome.leaf));
    return icons[key] = p.done().toDataURL();
  }

  window.osyScene = { BIOMES, biomeOf, createScene, blockIcon, view, crust, turf };
})();
