(() => {
  const { clamp, rgb, hex, mix, ink, tone, sheet, pixels, part, flip, toHsl, fromHsl, disc, pill, stroke } = window.osyArt, fine = window.osyFine;
  const B = 24, TILE = 16;
  const FAR_PAD = 12;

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
  const LOOK = {
    plains:   { sky: ['#4f9fe6', '#77b9ef', '#a2d3f2', '#cfe8e6', '#f6f0c4'], far: ['#a5cbd0', '#83b99a', '#5fa066'], top: '#7ac63c', soil: '#ad6a3c', rock: '#7d7b8c', leaf: '#4bab3f', wood: '#93602f', cap: 'grass', plant: 'oak', back: 'hills', decor: ['tuft', 'tuft', 'tuft', 'poppy', 'dandelion', 'cornflower', 'daisy', 'pumpkin', 'mushroom', 'lamp'] },
    taiga:    { sky: ['#4a86c0', '#719fcd', '#9fbfd6', '#c9d6d4', '#ece3c6'], far: ['#9db4c8', '#6f9aa0', '#457b72'], top: '#5dae58', soil: '#94603a', rock: '#737887', leaf: '#2f8a5c', wood: '#70482a', cap: 'grass', plant: 'spruce', back: 'peaks', decor: ['fern', 'tuft', 'fern', 'berry', 'mushroom', 'rock', 'tulip', 'lamp', 'pumpkin'] },
    cherry:   { sky: ['#6ba2e2', '#9dbdee', '#c9cdf2', '#ecd0e6', '#ffe1da'], far: ['#c3bbe4', '#dda3c6', '#a7b983'], top: '#8fd04c', soil: '#ad6a3c', rock: '#857d92', leaf: '#f79cc4', wood: '#6a3a4a', cap: 'grass', plant: 'cherry', back: 'peaks', decor: ['tuft', 'petals', 'tulip', 'petals', 'daisy', 'tuft', 'lamp', 'rock'] },
    desert:   { sky: ['#5fb0e2', '#93cbe4', '#c4dfd6', '#efe4b2', '#ffd98a'], far: ['#e6c4a4', '#d9a680', '#c98d63'], top: '#f7d987', soil: '#e6b863', rock: '#c78f52', leaf: '#3fa356', wood: '#a56f3c', cap: 'sand', seam: '#a4672f', plant: 'cactus', back: 'dunes', decor: ['bush', 'cactling', 'rock', 'bush', 'tuftdry', 'skull'] },
    badlands: { sky: ['#e6cda0', '#efdbb0', '#f7e8ba', '#f9e296', '#f2c79c'], far: ['#d3a29d', '#a87a92', '#7f5877'], top: '#e07333', soil: '#cb5a2b', rock: '#8f3c2c', leaf: '#3fa356', wood: '#a56f3c', cap: 'clay', plant: 'cactus', back: 'mesas', decor: ['bush', 'cactling', 'tuftdry', 'bush', 'rock', 'skull'] },
    snow:     { sky: ['#6fa6d8', '#94bfe3', '#bbd6ec', '#dce9f2', '#fbf3e6'], far: ['#c0d2e8', '#9cb4d4', '#7a95bd'], top: '#f6faff', soil: '#97694a', rock: '#7a8098', leaf: '#2f7f70', wood: '#62432f', cap: 'snow', gap: '#a6bce4', plant: 'spruce', back: 'peaks', decor: ['drift', 'rock', 'berry', 'drift', 'lamp', 'icicle'] },
    ocean:    { sky: ['#3a97e4', '#62b3ee', '#93d0f3', '#c4e8ee', '#f4f3d0'], far: ['#8fc7dc', '#56a7d6', '#3a86cc'], top: '#f8e3a0', soil: '#e8c67c', rock: '#a98a66', leaf: '#4fb458', wood: '#a8743e', cap: 'sand', seam: '#a9783f', plant: 'palm', back: 'sea', decor: ['shell', 'starfish', 'tuftdry', 'rock', 'castle', 'shell'] },
    nether:   { sky: ['#240a14', '#3d0f18', '#5f1a1a', '#8c2f1c', '#c4551f'], far: ['#7a2420', '#5a1a20', '#3f131d'], top: '#c8323c', soil: '#86303a', rock: '#5c2234', leaf: '#cf3238', wood: '#8a3464', cap: 'nylium', plant: 'fungus', back: 'fort', decor: ['roots', 'toadstool', 'roots', 'roots', 'embers', 'skull'], lit: 1 },
    end:      { sky: ['#120c20', '#1b1230', '#281a42', '#382553', '#4c3363'], far: ['#40305c', '#322548', '#251b38'], top: '#f2f3b8', soil: '#dfe0a0', rock: '#b5b07e', leaf: '#c79ada', wood: '#9a6cab', cap: 'pale', seam: '#8f8c56', plant: 'chorus', back: 'spires', decor: ['sprout', 'rod', 'sprout', 'pebble', 'pebble'], lit: 1 },
  };

  const SKIES = {
    night: { bands: ['#0e1336', '#171f4e', '#252f69', '#3a4283', '#5a5796'], cloud: '#4a5594', shade: '#38427c', bath: ['#6674c6', '#1b2158', .12] },
    dawn:  { bands: ['#5570b6', '#8a8cc4', '#cba0ba', '#f3b99c', '#ffdf9e'], cloud: '#ffe3cf', shade: '#e9b7b4', bath: ['#ffdcc4', '#ff8a6a', .05] },
    day:   { bands: null, cloud: '#ffffff', shade: '#d9e8f2', bath: null },
    dusk:  { bands: ['#3b3a82', '#6e4d97', '#ad5f8f', '#e67d74', '#ffbb66'], cloud: '#f3a79c', shade: '#b56a92', bath: ['#eeb0ac', '#6a2470', .1] },
  };
  const phaseAt = hour => hour < 5 || hour >= 21 ? 'night' : hour < 8 ? 'dawn' : hour < 18 ? 'day' : 'dusk';

  const hashText = text => { let h = 2166136261; for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const hash2 = (x, y, seed) => { let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const smooth = t => t * t * (3 - 2 * t);
  const noise = (x, seed) => { const i = Math.floor(x), f = smooth(x - i); return hash2(i, 7, seed) * (1 - f) + hash2(i + 1, 7, seed) * f; };
  const dots = g => (color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const pickBy = (list, k) => list[Math.floor(k * list.length) % list.length];
  const over = (g, draw) => { g.globalCompositeOperation = 'source-atop'; draw(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; };
  const biomeOf = profile => BIOMES[profile?.biome] ? profile.biome : DEFAULT_ROTATION[hashText(profile?.id || 'osy') % DEFAULT_ROTATION.length];

  function bathe(img, bath) {
    if (!bath) return img;
    const [c, g] = img.osyD ? fine.sheet(img.osyW, img.osyH) : sheet(img.width, img.height); g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = bath[0]; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = bath[2]; g.fillStyle = bath[1]; g.fillRect(0, 0, c.width, c.height); g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-over';
    return c;
  }

  function paintSky(w, h, horizon, bands, seed, stars) {
    const [c, g] = fine.sheet(w, h), air = g.createLinearGradient(0, 0, 0, Math.max(1, horizon));
    bands.forEach((b, i) => air.addColorStop(i / (bands.length - 1), b)); g.fillStyle = air; g.fillRect(0, 0, w, h);
    c.lights = [];
    if (stars) for (let i = 0; i < w * horizon / 230; i++) {
      const x = Math.floor(hash2(i, 1, seed) * w), y = Math.floor(Math.pow(hash2(i, 2, seed), 1.25) * horizon * .84), k = hash2(i, 4, seed);
      disc(g, k > .86 ? '#ffdcb8' : k > .7 ? '#b4ccff' : '#e8ecff', x + .5, y + .5, hash2(i, 3, seed) < .4 ? .34 : .58);
      if (hash2(i, 3, seed) > .82) c.lights.push([x, y, hash2(i, 5, seed) * 6.3]);
    }
    return c;
  }
  function paintSun(g, w, horizon, hour, phase) {
    const night = phase === 'night', t = clamp(night ? ((hour + 3) % 24) / 8 : (hour - 5) / 16, 0, 1), size = night ? 17 : 21;
    const x = Math.round(w * (.14 + t * .72) - size / 2), y = Math.round(horizon * (.5 - Math.sin(t * Math.PI) * .34)), halo = night ? '190,205,255' : phase === 'day' ? '255,246,196' : '255,208,130';
    const mx = x + size / 2, my = y + size / 2, aura = g.createRadialGradient(mx, my, size * .4, mx, my, size * 1.7); aura.addColorStop(0, `rgba(${halo},.42)`); aura.addColorStop(.4, `rgba(${halo},.16)`); aura.addColorStop(1, `rgba(${halo},0)`); g.fillStyle = aura; g.fillRect(mx - size * 1.7, my - size * 1.7, size * 3.4, size * 3.4);
    const [edge, face, core] = night ? ['#c4cdea', '#e9eefb', '#ffffff'] : phase === 'day' ? ['#ffe27a', '#fff3b0', '#fffbe0'] : ['#ffb257', '#ffd27a', '#ffe7a8'];
    pill(g, edge, x, y, size, size, 3.4); pill(g, face, x + 1, y + 1, size - 2, size - 2, 2.6); pill(g, core, x + 3, y + 3, size - 8, size - 8, 2);
    if (night) for (const [cx, cy, cw, ch] of [[4, 4, 4, 4], [10, 8, 4, 5], [5, 11, 3, 2]]) { pill(g, '#b9c3e2', x + cx, y + cy, cw, ch, 1.2); pill(g, '#d3dbf0', x + cx + .8, y + cy + .8, cw - .8, ch - .8, 1); }
    return { x, y, size };
  }
  function paintCloud(long, seed, color, shade) {
    const rows = 2 + Math.floor(hash2(1, 1, seed) * 3), [c, g] = fine.sheet(long, rows * 4 + 5);
    for (const low of [true, false]) for (let r = 0; r < rows; r++) {
      const mid = 1 - Math.abs(r - (rows - 1) * .55) / rows, len = long * (.32 + .62 * mid * (.7 + hash2(r, 2, seed) * .3)), x = (long - len) * (.2 + hash2(r, 3, seed) * .6), y = 1 + r * 4, k = 4 + hash2(r, 4, seed) * 7;
      if (low) { pill(g, shade, x + 1, y + 1.4, len - 2, 5.4); continue; }
      pill(g, color, x, y, len, 5); pill(g, color, x + k, y - 1, len * .5, 4); pill(g, color, x - k, y + 2, k * 2.4, 2.6); pill(g, color, x + len - k * 1.6, y + 1, k * 2.4, 2.6);
    }
    return c;
  }

  function haze(g, w, from, to, color, k = 1) {
    over(g, () => {
      const [r, gg, b] = rgb(color), mist = g.createLinearGradient(0, from, 0, to); mist.addColorStop(0, `rgba(${r},${gg},${b},0)`); mist.addColorStop(1, `rgba(${r},${gg},${b},${.72 * k})`); g.fillStyle = mist; g.fillRect(0, from, w, to);
    });
  }
  function peak(g, cx, base, tall, color, { cap = '', seed = 0, wide = 1 } = {}) {
    const lit = tone(color, .15), dark = tone(color, -.13), deep = tone(color, -.24), left = [[cx, base - tall - 2]], ridge = [[cx, base - tall - 2]], right = [[cx, base - tall - 2]]; let l = 1, r = 1;
    for (let y = 0; y < tall; y += 3) {
      const i = y / 3, a = Math.round((1 + hash2(i, 1, seed) * 3.6) * wide), b = Math.round((1 + hash2(i, 2, seed) * 3.6) * wide), mid = Math.round((hash2(i >> 1, 3, seed) - .5) * 7), top = base - tall + y;
      l += a; r += b; if (i % 2) { left.push([cx - l, top]); ridge.push([cx + Math.min(mid, r * .6), top]); right.push([cx + r, top]); }
    }
    left.push([cx - l - 2, base]); ridge.push([cx, base]); right.push([cx + r + 2, base]);
    const area = (a, b) => { g.beginPath(); a.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (const [x, y] of b.slice().reverse()) g.lineTo(x, y); g.closePath(); }, inner = right.map(([x, y], i) => [x - Math.min((x - ridge[i][0]) * .4, 3 + i), y]);
    for (const [a, b, c, snow] of [[left, ridge, lit, cap], [ridge, right, dark, cap && tone(cap, -.12)], [inner, right, deep, cap && tone(cap, -.2)]]) {
      area(a, b); g.fillStyle = c; g.fill(); if (!cap) continue;
      g.save(); area(a, b); g.clip(); g.fillStyle = snow; g.beginPath(); g.moveTo(cx - l, base - tall - 4); for (let x = -l, i = 0; x < r + 8; x += 5, i++) g.lineTo(cx + x, base - tall * (i % 2 ? .78 : .6) + hash2(i, 5, seed) * 7); g.lineTo(cx + r + 8, base - tall - 4); g.fill(); g.restore();
    }
  }
  function mesa(dot, x, base, wide, tall, color, seed, strata) {
    const pink = mix(tone(color, .1), '#ffb59a', .2), dark = tone(color, -.13), rect = (rx, ry, rw) => {
      const top = base - ry; dot(color, rx, top, rw, base - top); dot(pink, rx + rw * .66, top, rw * .34, base - top); dot(tone(color, .17), rx, top, rw, 2); dot(dark, rx, top + 2, 3, base - top);
      for (let i = 0; i < 1 + rw / 26; i++) { const sx = rx + 4 + hash2(i, 21, seed) * (rw * .6), sw = 2 + hash2(i, 22, seed) * 4; dot(dark, sx, top + 4 + hash2(i, 23, seed) * 9, sw, ry * (.4 + hash2(i, 24, seed) * .5)); }
      if (strata) for (let i = 1; i < ry / 13; i++) { dot(tone(color, .1), rx + 3, top + i * 13 - 3, rw - 6, 2); }
    };
    rect(x - wide * .16 - 6, tall * (.3 + hash2(1, 25, seed) * .2), wide * 1.4); rect(x, tall * .72, wide * 1.12); rect(x + wide * .06, tall, wide * (.6 + hash2(2, 25, seed) * .35));
  }
  const FAR_ART = {
    tree: ['..gg..', '.gggg.', 'gggggG', 'ggggGG', '.gGGG.', '..dD..', '..dD..'],
    pine: ['...g...', '...g...', '..ggG..', '.gggGG.', '..ggG..', '.gggGG.', 'ggggGGG', '..gGG..', '.gggGG.', 'ggggGGG', '...d...', '...d...'],
    house: ['...rrrrrr...', '..rrrrrrrr..', '.rrrrrrrrrr.', 'rrrrrrrrrrrR', '.wwwwwwwwwW.', '.wyywwwyywW.', '.wyywddyywW.', '.wwwwddwwwW.', '.wwwwddwwwW.'],
    mill: ['s.........s.', '.s.......s..', '..s..r..s...', '...srrrs....', '....rsr.....', '...srrrs....', '..s.www.s...', '.s..wwW..s..', 's...wwW...s.', '...wwwwW....', '...wyywW....', '...wyywW....', '..wwwwwwW...', '..wwddwwW...', '..wwddwwW...'],
    ship: ['......w.....', '...ww.ww....', '..www.www...', '.wwww.wwww..', '..www.www...', '......d.....', 'dd....d...dd', '.dddddddddd.', '..DDDDDDDD..'],
  };
  function farArt(name, color, extra = {}) { return pixels(FAR_ART[name], { g: color, G: tone(color, -.16), d: tone(color, -.34), D: tone(color, -.5), r: mix(color, '#b0483c', .42), R: mix(color, '#7a2f38', .5), w: mix(color, '#fff3dc', .5), W: mix(color, '#b9a2a8', .5), s: mix(color, '#fff3dc', .66), y: mix(color, '#2c2a48', .5), ...extra }); }

  function paintFar(w, line, level, L, seed, horizon, phase) {
    const wide = w + FAR_PAD * 2, list = [], kind = L.back, night = phase === 'night' || phase === 'dusk';
    for (let n = 0; n < 3; n++) {
      const [c, g] = fine.sheet(wide, line + 2), dot = dots(g), color = L.far[n], s = seed + n * 37, foot = level + 26, lamps = [];
      const line2 = (step, rise, salt) => x => level - rise * (.35 + noise(x / step, s + salt) * .65);
      const fillUnder = top => { const pts = []; for (let x = -2; x <= wide + 2; x += 2) pts.push([x, top(x)]); g.fillStyle = color; g.beginPath(); g.moveTo(-2, foot); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(wide + 2, foot); g.fill(); stroke(g, tone(color, .16), pts.map(([x, y]) => [x, y + .9]), 1.8); };
      if (kind === 'hills' || (kind === 'peaks' && n === 2)) {
        if (kind === 'hills' && !n) for (let i = 0; i < 1 + wide / 150; i++) peak(g, (i + .3 + hash2(i, 9, s) * .5) * 150, foot, 46 + hash2(i, 8, s) * 26, color, { seed: s + i, wide: 1.5 });
        else {
          const top = line2(n === 1 ? 46 : 60, n === 1 ? 40 : 22, 3); fillUnder(top);
          const wood = L.plant === 'spruce' ? 'pine' : 'tree', art = farArt(wood, tone(L.plant === 'cherry' ? mix(color, L.leaf, .55) : color, -.12));
          for (let x = 4; x < wide - 8; x += 7 + Math.floor(hash2(x, 71, s) * 9)) if (hash2(x, 72, s) > .34) g.drawImage(art, x, top(x + 3) - art.height + 2);
          if (n === 1 && L.plant !== 'cherry') { const vx = Math.round(wide * (.3 + hash2(5, 5, s) * .3)); for (let i = 0; i < 3; i++) { const hx = vx + i * 17 + Math.floor(hash2(i, 6, s) * 5), img = farArt(i === 1 && L.plant === 'oak' ? 'mill' : 'house', color, night ? { y: '#ffd873' } : {}), hy = Math.max(top(hx + 2), top(hx + 9)) - img.height + 2; g.drawImage(img, hx, hy); if (night) lamps.push([hx + (i === 1 ? 4 : 2), hy + (i === 1 ? 10 : 5)]); } }
        }
      } else if (kind === 'peaks') {
        for (let i = 0; i < 1 + wide / (n ? 74 : 92); i++) peak(g, (i + .2 + hash2(i, 9, s) * .6) * (n ? 74 : 92), foot, (n ? 38 : 62) + hash2(i, 8, s) * (n ? 24 : 34), color, { seed: s + i, cap: n && L.cap !== 'snow' ? '' : mix(color, '#ffffff', .72), wide: n ? 1.35 : 1.1 });
        if (n) { const art = farArt('pine', L.plant === 'cherry' ? mix(color, L.leaf, .5) : tone(color, -.14)), pink = farArt('tree', mix(color, L.leaf, .6)); for (let x = 2; x < wide; x += 9 + Math.floor(hash2(x, 71, s) * 10)) { const img = L.plant === 'cherry' ? pink : art; g.drawImage(img, x, level - img.height + 4 + Math.floor(hash2(x, 73, s) * 6)); } }
      } else if (kind === 'mesas') {
        for (let x = -30 - hash2(1, 1, s) * 40, i = 0; x < wide; i++) { const ww = 34 + hash2(i, 2, s) * 56; mesa(dot, x, foot, ww, [58, 44, 24][n] + hash2(i, 3, s) * [46, 30, 12][n], color, s + i, n > 0); x += ww * 1.35 + 8 + hash2(i, 4, s) * 34; }
      } else if (kind === 'dunes') {
        if (n === 1) for (const [at, size] of [[.27, 62], [.4, 40], [.62, 48]]) { const cx = Math.round(wide * (at + (hash2(size, 1, s) - .5) * .06)); for (let y = 0; y < size; y += 4) { const half = (y + 4) * .92; dot(tone(color, .16), cx - half, foot - size + y - 32, half, 4); dot(tone(color, -.14), cx, foot - size + y - 32, half, 4); dot(tone(color, .02), cx - half, foot - size + y - 29, half * 2, 1); } }
        if (n) fillUnder(line2(n === 1 ? 70 : 84, n === 1 ? 26 : 17, 5)); else for (let i = 0, x = -20; x < wide; i++) { const ww = 40 + hash2(i, 2, s) * 50; mesa(dot, x, foot, ww, 34 + hash2(i, 3, s) * 30, color, s + i, false); x += ww * 1.5 + 20 + hash2(i, 4, s) * 50; }
        if (n === 2) for (let x = 0; x < wide; x += 13) { const y = level - 8 + Math.floor(hash2(x, 74, s) * 14); pill(g, tone(color, .14), x, y, 7 + hash2(x, 75, s) * 9, 1); }
      } else if (kind === 'sea') {
        if (!n) { for (const [at, ww, hh] of [[.16, 60, 20], [.68, 86, 27]]) { const x = wide * at; const foot2 = level - 33, isle = (k, c2) => { g.fillStyle = c2; g.beginPath(); g.moveTo(x, foot2); for (let q = 0; q <= 12; q++) g.lineTo(x + ww * q / 12, foot2 - hh * k * Math.sin(q / 12 * Math.PI) ** .7 * (.75 + hash2(q, 3, s) * .25)); g.fill(); }; isle(1, tone(color, .12)); isle(.78, tone(color, -.08)); } const ship = farArt('ship', '#7f8fae', { w: '#fff8ea', d: '#8a5a48', D: '#6a3f3a' }); g.drawImage(ship, Math.round(wide * .32), level - 34 - ship.height + 2); }
        else { const top = level - (n === 1 ? 35 : 17); dot(color, 0, top, wide, foot - top); dot(tone(color, .3), 0, top, wide, 1); for (let i = 0; i < wide / 5; i++) { const y = top + 3 + Math.floor(Math.pow(hash2(i, 1, s), 1.4) * (n === 1 ? 17 : 34)); pill(g, tone(color, hash2(i, 4, s) > .4 ? .24 : -.12), hash2(i, 2, s) * wide, y, 4 + hash2(i, 3, s) * 13, 1); } if (n === 2) { const foam = []; for (let x = -2; x <= wide + 2; x += 2) foam.push([x, level - 1 + noise(x / 11, s) * 3]); stroke(g, '#ffffff', foam, 1.6); } }
      } else if (kind === 'fort') {
        if (n === 1) {
          const deck = level - 42; dot(tone(color, -.1), 0, deck, wide, 9); dot(tone(color, .13), 0, deck, wide, 1); for (let x = 0; x < wide; x += 8) dot(tone(color, -.1), x, deck - 4, 4, 4);
          for (let x = 14 + hash2(1, 1, s) * 30; x < wide; x += 62) { dot(tone(color, -.16), x, deck, 13, foot - deck); dot(tone(color, .05), x, deck + 9, 3, foot - deck); for (let y = deck + 14; y < foot; y += 9) dot(tone(color, -.3), x + 3, y, 7, 1); }
          for (const at of [.24, .78]) { const x = Math.round(wide * at); dot(tone(color, -.12), x, deck - 28, 27, 30); dot(tone(color, .1), x, deck - 28, 27, 1); for (let i = 0; i < 4; i++) dot(tone(color, -.12), x + i * 7, deck - 33, 5, 5); dot('#ffb13b', x + 6, deck - 18, 3, 6); dot('#ffb13b', x + 17, deck - 18, 3, 6); }
        } else { for (let i = 0, x = -10; x < wide; i++) { const ww = 20 + hash2(i, 2, s) * 44; mesa(dot, x, foot, ww, (n ? 14 : 48) + hash2(i, 3, s) * (n ? 16 : 40), color, s + i, false); x += ww * 1.3 + hash2(i, 4, s) * 30; } if (!n) { for (let i = 0; i < 3; i++) { const x = Math.round(wide * (.14 + i * .33 + hash2(i, 6, s) * .12)); dot('#ff8a2a', x, 0, 6, foot); dot('#ffd05a', x + 1, 0, 2, foot); dot('#d8501c', x + 5, 0, 1, foot); } g.fillStyle = color; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= wide; x++) g.lineTo(x, 5 + noise(x / 9, s) * 10); g.lineTo(wide, 0); g.fill(); } }
      } else {
        for (let i = 0, x = 8 + hash2(1, 1, s) * 24; x < wide && n < 2; i++) { const ww = 9 + Math.floor(hash2(i, 2, s) * 9), hh = (n ? 40 : 66) + hash2(i, 3, s) * 38; dot(color, x, level - hh, ww, foot - level + hh); dot(tone(color, .13), x, level - hh, 2, foot - level + hh); dot(tone(color, .2), x, level - hh, ww, 1); dot(tone(color, -.2), x + ww - 3, level - hh + 1, 3, foot - level + hh); for (let y = level - hh + 6; y < level; y += 11) dot(tone(color, -.22), x + 3, y, ww - 7, 1); if (n) { dot('#ff8fe0', x + ww / 2 - 2, level - hh - 7, 4, 4); dot('#ffd6f6', x + ww / 2 - 1, level - hh - 6, 2, 2); lamps.push([x + ww / 2, level - hh - 5]); } x += 44 + hash2(i, 4, s) * 50; }
        if (n === 2) fillUnder(line2(40, 14, 5));
      }
      haze(g, wide, level - [44, 32, 14][n], foot, horizon, [1, .8, .4][n] * (L.lit ? .45 : 1));
      list.push({ canvas: c, depth: [.3, .6, 1][n], lamps });
    }
    return list;
  }

  const kept = new Map();
  const keep = (key, make) => { if (!kept.has(key)) { if (kept.size > 700) kept.clear(); kept.set(key, speckle(make(), hashText(key))); } return kept.get(key); };
  function speckle(img, seed, k = .13) {
    if (!(img instanceof HTMLCanvasElement)) return img; const g = img.getContext('2d'), data = g.getImageData(0, 0, img.width, img.height), d = data.data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] + d[i + 1] + d[i + 2] > 170) { const m = 1 + (Math.floor(hash2(i >> 2, 3, seed) * 4) / 3 - .5) * k; for (let j = 0; j < 3; j++) d[i + j] *= m; }
    g.putImageData(data, 0, 0); return img;
  }
  const woven = new Map(), GRID = { soil: [8, 3.2], rock: [8, 2.667], leaf: [4, 4], log: [2, 8] };
  const STEPS = { soil: [[.3, -.2], [.4, -.1], [.66, 0], [1, .12]], rock: [[.3, -.19], [.42, -.09], [.64, 0], [1, .11]], leaf: [[.28, -.24], [.42, -.11], [.62, 0], [.74, .13], [1, .27]], log: [[.3, -.24], [.44, -.11], [.68, 0], [1, .14]] };
  function weave(kind, color, N, spot = '') {
    const key = kind + color + N + spot; if (woven.has(key)) return woven.get(key); if (woven.size > 160) woven.clear();
    const [w, h] = GRID[kind], nx = Math.round(N / w), ny = Math.round(N / h), seed = hashText(kind), out = new Uint8ClampedArray(N * N * 3), shades = STEPS[kind].map(([, k], i) => rgb(spot && i === STEPS[kind].length - 1 ? spot : tone(color, k))), deep = rgb(tone(color, -.34)), pale = rgb(tone(color, .22));
    const layer = (x, y, a, b, s) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j), q = (m, n) => hash2(m % a, n % b, s); return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const n = layer(x / N * nx, y / N * ny, nx, ny, seed) * .7 + layer(x / N * nx * 2, y / N * ny * 2, nx * 2, ny * 2, seed + 1) * .3, k = STEPS[kind].findIndex(([t]) => n <= t), dot = kind === 'soil' || kind === 'rock' ? hash2(x >> 1, y, seed + 2) : 1;
      out.set(dot < .008 ? deep : dot < .018 ? pale : shades[k], (y * N + x) * 3);
    }
    woven.set(key, out); return out;
  }
  function woveTile(kind, color, T, q, turn = false) {
    const N = T * 4, tex = weave(kind, color, N), [img, g] = sheet(T, T), data = g.createImageData(T, T), ox = (q & 3) * T, oy = (q >> 2) * T;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const a = turn ? oy + y : ox + x, b = turn ? ox + x : oy + y, i = (b * N + a) * 3, p = (y * T + x) * 4; data.data[p] = tex[i]; data.data[p + 1] = tex[i + 1]; data.data[p + 2] = tex[i + 2]; data.data[p + 3] = 255; }
    g.putImageData(data, 0, 0); return [img, g];
  }
  const cloths = new Map(), wrap = v => ((v % 64) + 64) % 64;
  function fabric(kind, c, spot = '') {
    const key = kind + c + spot; if (cloths.has(key)) return cloths.get(key); if (cloths.size > 90) cloths.clear();
    const [img, g] = sheet(64, 64), seed = hashText(kind), put = (col, x, y, w = 1, h = 1) => { g.fillStyle = col; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g.fillRect(wrap(x + i), wrap(y + j), 1, 1); };
    if (kind === 'boards') for (let r = 0; r < 8; r++) {
      const y = r * 8, first = Math.floor(hash2(r, 1, seed) * 8) * 8 + 3, cuts = [first, first + 24 + Math.floor(hash2(r, 2, seed) * 3) * 8];
      for (const [n, x0] of cuts.entries()) {
        const w = n ? 64 - (cuts[1] - cuts[0]) : cuts[1] - cuts[0], base = tone(c, (hash2(r, n + 3, seed) - .5) * .16), line = tone(base, -.13), pale = tone(base, .11); put(base, x0, y, w, 8);
        for (let k = 0; k < w / 5; k++) { const a = hash2(k, r * 2 + n, seed + 5), b = hash2(k, r * 2 + n, seed + 6); put(b > .4 ? line : pale, x0 + 2 + Math.floor(a * (w - 4)), y + 2 + Math.floor(b * 5), 4 + Math.floor(hash2(k, r, seed + 7) * 9), 1); }
        if (hash2(r, n, seed + 8) > .45) { const kx = x0 + 6 + Math.floor(hash2(r, n, seed + 9) * (w - 14)); put(tone(base, -.2), kx, y + 3, 4, 2); put(tone(base, -.34), kx + 1, y + 3, 2, 2); put(line, kx - 2, y + 2, 7, 1); put(line, kx - 2, y + 5, 7, 1); }
        put(tone(base, .24), x0, y, w, 1); put(tone(base, -.16), x0, y + 6, w, 1); put(tone(c, -.42), x0, y + 7, w, 1); put(tone(c, -.42), x0 + w - 1, y, 1, 8); put(tone(base, .16), x0, y + 1, 1, 5);
        for (const nx of [x0 + 2, x0 + w - 4]) put(tone(c, -.5), nx, y + 3);
      }
    }
    if (kind === 'leaves') {
      put(tone(c, -.34), 0, 0, 64, 64);
      for (let k = 0; k < 430; k++) { const x = Math.floor(hash2(k, 1, seed) * 64), y = Math.floor(hash2(k, 2, seed) * 64), n = hash2(k, 3, seed), up = noise(x / 9, seed + 3) * .16, d = spot && n > .8 ? spot : tone(c, (k < 170 ? -.16 : k < 320 ? 0 : .15) + up - .06), side = hash2(k, 4, seed) > .5; put(tone(d, -.2), x, y + 1, 4, 2); put(d, x + (side ? 1 : 0), y, 3, 1); put(d, x, y + 1, 3, 1); put(tone(d, .22), x + (side ? 1 : 0), y, 2, 1); }
    }
    cloths.set(key, img); return img;
  }
  const soilArt = (c, q) => keep(`soil${c}${q}`, () => woveTile('soil', c, B, q)[0]);
  const GEMS = ['#53e0d2', '#ffd34d', '#ff5b4f', '#3a3346', '#5fe07a'];
  const rockArt = (c, v, gem) => keep(`rock${c}${v}${gem}`, () => {
    const [img, g] = woveTile('rock', c, B, v), dot = dots(g);
    if (gem) for (let i = 0; i < 5; i++) { const x = 4 + hash2(i, v, 61) * 13, y = 4 + hash2(i, v, 62) * 13; dot(tone(gem, -.4), x - 1, y, 4, 2); dot(gem, x, y - 1, 2, 3); dot(tone(gem, .5), x, y - 1); }
    return img;
  });
  const CAP_UP = 4;
  const capArt = (kind, c, v) => keep(`cap${kind}${c}${v}`, () => {
    const [img, g] = sheet(B, B + CAP_UP), dot = dots(g), wave = (x, s) => { const N = 40, u = (x + v * B) / (B * 4) * N, i = Math.floor(u), f = smooth(u - i); return hash2(i % N, 7, s) * (1 - f) + hash2((i + 1) % N, 7, s) * f; }, n = (x, s) => wave(x, s), light = tone(c, .3), pale = tone(c, .14), dark = tone(c, -.26), deep = tone(c, -.46);
    for (let x = 0; x < B; x++) {
      const y0 = CAP_UP, thick = { grass: 4 + Math.round(n(x, 1) * 5), nylium: 4 + Math.round(n(x, 1) * 6), snow: 6 + Math.round(n(x, 1) * 4), sand: 3 + Math.round(n(x, 1) * 3), clay: 3 + Math.round(n(x, 1) * 4), pale: 3 + Math.round(n(x, 1) * 3) }[kind];
      dot(c, x, y0, 1, thick); dot(light, x, y0, 1, kind === 'snow' ? 2 : 1); if (hash2(x >> 1, v, 5) > .45) dot(pale, x, y0 + 1, 1, 1 + (kind === 'snow'));
      dot(kind === 'snow' ? '#b4c8ea' : dark, x, y0 + thick - 1); if (kind === 'grass' || kind === 'nylium') { dot(deep, x, y0 + thick); if (hash2(x, v, 8) > .74) dot(dark, x, y0 + 2, 1, 2); }
      if ((kind === 'grass' && hash2(x, v, 6) > .64) || (kind === 'nylium' && hash2(x, v, 6) > .82)) { const up = 1 + Math.floor(hash2(x, v, 7) * 2); dot(hash2(x, v, 9) > .5 ? c : pale, x, y0 - up, 1, up); }
    }
    return img;
  });

  const leafArt = (w, h, c, v, spot = '') => keep(`leaf${w}|${h}${c}${v}${spot}`, () => {
    const [img, g] = sheet(w, h), dot = dots(g), lit = tone(c, .36), pale = tone(c, .17), dark = tone(c, -.2);
    dot(c, 0, 0, w, h);
    for (let y = 0; y < h; y++) { dot(lit, 0, y, 2 + (hash2(y >> 1, v, 3) > .62), 1); const d = 3 + (hash2(y >> 1, v, 4) > .5); dot(dark, w - d, y, d, 1); }
    dot(lit, 0, 0, w - 3, 1); dot(dark, 2, h - 2, w - 2, 2);
    for (let i = 0; i < w * h / 60; i++) { const x = 4 + Math.floor(hash2(i, v, 11) * (w - 9)), y = 3 + Math.floor(hash2(i, v, 12) * (h - 7)), k = hash2(i, v, 13), col = spot && k > .6 ? spot : k > .4 ? pale : dark; dot(col, x, y, 2, 2); if (k > .4) dot(col, x + (k > .7 ? 2 : -1), y + 1); }
    for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) g.clearRect(x, y, 1, 1);
    return Object.assign(part(img).whole, { osySkin: ['leaf', c, spot] });
  });
  const logArt = (w, h, c, v) => keep(`log${w}|${h}${c}${v}`, () => {
    const [img, g] = sheet(w, h), dot = dots(g), lit = tone(c, .24), dark = tone(c, -.24);
    dot(c, 0, 0, w, h); dot(lit, 0, 0, 2, h); dot(dark, w - 3, 0, 3, h);
    for (let i = 0; i < 4; i++) dot(i % 2 ? dark : lit, 3 + hash2(i, v, 21) * (w - 7), hash2(i, v, 22) * h * .6, 1, 3 + hash2(i, v, 23) * h * .5);
    return Object.assign(part(img).whole, { osySkin: ['log', c, ''] });
  });
  const cactusArt = (w, h, c, v) => keep(`cact${w}|${h}${c}${v}`, () => {
    const [img, g] = sheet(w, h), dot = dots(g);
    dot(c, 0, 0, w, h); dot('#a4e02c', 0, 1, 2, h - 2); dot(tone(c, .22), 2, 0, w - 4, 1); dot(tone(c, -.2), w - 2, 0, 2, h); for (let y = 2; y < h - 1; y += 5) dot('#a4e02c', 2, y, 1, 2);
    for (const [x, y] of [[.3, .24], [.68, .3], [.5, .52], [.32, .76], [.7, .8]]) dot(tone(c, .2), w * x, h * y, 2, 1);
    const whole = part(img).whole, d = dots(whole.getContext('2d')), spike = ink(c);
    for (const [x, y] of [[0, 0], [w / 2 - .5, 0], [w, 0], [0, h / 2 - .5], [w, h / 2 - .5], [0, h], [w / 2 - .5, h], [w, h]]) d(spike, x + 1 - (x === w ? 1 : 0), y + 1 - (y === h ? 1 : 0), 2, 2);
    return whole;
  });
  const bloomArt = v => keep(`bloom${v}`, () => part(pixels(v % 2 ? ['.ppP', 'rrpP', 'rrrp', 'rrr.'] : ['rrrr.', 'rprrP', 'rrrpP', '.rrr.'], { r: '#d8315f', p: '#ff8fb0', P: '#ffc9d8' })).whole);
  const tierArt = (w, h, c, v, snow) => keep(`tier${w}|${h}${c}${v}${snow}`, () => {
    const [img, g] = sheet(w, h + 3), dot = dots(g), lit = tone(c, .3), pale = tone(c, .13), dark = tone(c, -.2), mid = w / 2;
    for (let y = 0; y < h; y++) {
      const half = Math.max(3, Math.round(mid * (.38 + .62 * Math.floor(y / 3 + 1) * 3 / (h + 2)))), x = mid - half;
      dot(c, x, y, half * 2, 1); dot(lit, x, y, 2 + (y % 3 === 0 ? 1 : 0), 1); dot(dark, mid + half * .45, y, half * .55, 1);
      if (snow && (y < 4 || y % 3 === 0 && y < h * .7)) { dot(snow, x, y, y < 4 ? half * 2 - 2 : 5, 1); dot('#c3d5ee', mid + half - 3, y, y < 4 ? 3 : 0, 1); }
    }
    for (let x = 0; x < w; x += 4) { const k = 1 + Math.floor(hash2(x, v, 14) * 3); dot(x < w * .25 ? lit : x > w * .68 ? dark : c, x, h, 3, k); }
    for (let i = 0; i < w * h / 60; i++) { const y = 3 + Math.floor(hash2(i, v, 12) * (h - 5)), half = mid * (.38 + .5 * y / h), x = mid + (hash2(i, v, 11) * 2 - 1) * (half - 5); dot(hash2(i, v, 13) > .45 ? pale : dark, x, y, 2, 1); }
    return part(img).whole;
  });
  const frondArt = (long, drop, c) => keep(`frond${long}|${drop}${c}`, () => {
    const [img, g] = sheet(long + 4, Math.abs(drop) + 22), dot = dots(g);
    for (let i = 0; i <= long; i++) { const t = i / long, y = 9 - Math.sin(t * Math.PI * .75) * 8 + t * t * drop, thick = t < .15 ? 2 : t > .9 ? 2 : 4; dot(tone(c, .3), i, y, 1, 1); dot(c, i, y + 1, 1, thick - 1); dot(tone(c, -.22), i, y + thick, 1, 1 + (i % 4 < 2 ? 2 : 0)); }
    return part(img).whole;
  });

  function fuse(g, list) {
    const x0 = Math.min(...list.map(p => p.x)) - 1, y0 = Math.min(...list.map(p => p.y)) - 1, w = Math.max(...list.map(p => p.x + p.w)) + 1 - x0, h = Math.max(...list.map(p => p.y + p.h)) + 1 - y0, mask = new Uint8Array(w * h), [kind, color, spot] = list[0].art.osySkin, N = 96, tex = weave(kind, color, N, spot), line = rgb(ink(color)), seed = hashText(kind);
    for (const p of list) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { if (kind === 'leaf' && (x === 0 || x === p.w - 1) && (y === 0 || y === p.h - 1)) continue; mask[(p.y - y0 + y) * w + p.x - x0 + x] = 1; }
    const [img, c] = sheet(w, h), data = c.createImageData(w, h), d = data.data, at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x], put = (x, y, v, k) => { const i = (y * w + x) * 4; for (let j = 0; j < 3; j++) d[i + j] = v[j] * k; d[i + 3] = 255; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!at(x, y)) { if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) put(x, y, line, 1); continue; }
      const wx = ((x + x0) % N + N) % N, wy = ((y + y0) % N + N) % N, i = (wy * N + wx) * 3, grain = 1 + (Math.floor(hash2(x + x0, y + y0, seed) * 4) / 3 - .5) * .13;
      const edge = !at(x, y - 1) ? 1.3 : !at(x, y - 2) || !at(x - 1, y) ? 1.16 : !at(x, y + 1) || !at(x + 1, y) ? .76 : !at(x, y + 2) || !at(x + 2, y) ? .86 : 1; put(x, y, [tex[i], tex[i + 1], tex[i + 2]], grain * edge);
    }
    c.putImageData(data, 0, 0); g.drawImage(img, x0, y0);
  }

  const PLANTS = {
    oak(add, x, g, room, c, wood, s) {
      const n = room > 104 ? 3 : 2; let on = -1, y = g; for (let i = 0; i < n; i++) { y -= 17; on = add('wood', logArt(13, 18, wood, i + s % 3), x - 6 + (i % 2), y, 13, 18, on); }
      const top = y + 9, tint = k => k % 3 ? c : tone(c, .07), core = add('leaf', leafArt(24, 22, c, 1), x - 12, top - 22, 24, 22, on);
      const left = add('leaf', leafArt(21, 19, tint(1), 2), x - 32, top - 18, 21, 19, core), right = add('leaf', leafArt(21, 18, tone(c, -.07), 3), x + 11, top - 16, 21, 18, core), up = add('leaf', leafArt(22, 20, tint(3), 4), x - 23, top - 41, 22, 20, core), up2 = add('leaf', leafArt(21, 19, c, 5), x - 2, top - 40, 21, 19, core);
      if (room > 96) add('leaf', leafArt(23, 17, tone(c, .05), 6), x - 13, top - 57, 23, 17, up); return [x, top - 58, left, right, up2];
    },
    cherry(add, x, g, room, c, wood, s) {
      let on = -1, y = g; const bend = s % 2 ? 1 : -1, n = room > 104 ? 3 : 2; for (let i = 0; i < n; i++) { y -= 15; on = add('wood', logArt(12, 16, wood, i), x - 6 + bend * i * 4, y, 12, 16, on); }
      const cx = x + bend * (n - 1) * 4, top = y + 7, light = tone(c, .2), core = add('leaf', leafArt(25, 21, c, 11, '#ffffff'), cx - 12, top - 21, 25, 21, on);
      const l = add('leaf', leafArt(22, 18, light, 12, '#ffffff'), cx - 33, top - 16, 22, 18, core), r = add('leaf', leafArt(22, 17, tone(c, -.08), 13, light), cx + 12, top - 15, 22, 17, core);
      add('leaf', leafArt(15, 13, c, 14), cx - 47, top - 8, 15, 13, l); add('leaf', leafArt(14, 12, light, 15), cx + 33, top - 7, 14, 12, r);
      add('leaf', leafArt(23, 18, light, 16, '#ffffff'), cx - 24, top - 38, 23, 18, core); add('leaf', leafArt(22, 17, c, 17, '#ffffff'), cx - 2, top - 37, 22, 17, core); if (room > 96) add('leaf', leafArt(20, 14, light, 18), cx - 13, top - 51, 20, 14, core);
    },
    spruce(add, x, g, room, c, wood, s, snow) {
      let on = add('wood', logArt(10, 14, wood, 1), x - 5, g - 13, 10, 14, -1), y = g - 9; const n = room > 108 ? 5 : room > 88 ? 4 : 3;
      for (let i = 0; i < n; i++) { const w = 52 - i * (n > 4 ? 9 : 11), h = 21 - i; y -= i ? h - 5 : h; on = add('leaf', tierArt(w, h, tone(c, i % 2 ? .05 : 0), i + s % 4, snow), x - w / 2, y, w, h, on); }
    },
    cactus(add, x, g, room, c, wood, s) {
      const block = (dx, dy, w, h, on, v) => add('leaf', cactusArt(w, h, c, v), x + dx, g + dy, w, h, on), bloom = (dx, dy, on, v) => add('leaf', bloomArt(v), x + dx, g + dy, 5, 4, on);
      const root = block(-10, -21, 21, 21, -1, 1), a = block(-19, -38, 12, 17, root, 2), b = block(5, -38, 17, 17, root, 3);
      if (room > 74) { const big = block(0, -58, 19, 19, b, 4); bloom(-5, -61, big, 0); bloom(17, -61, big, 1); bloom(-6, -51, big, 0); bloom(20, -51, big, 1); }
      const top = block(-28, -50, 12, 12, a, 5); bloom(-25, -56, top, 0); bloom(-33, -53, top, 1); bloom(-34, -45, top, 0); bloom(-16, -53, top, 1);
      const side = block(-32, -21, 12, 12, root, 6); bloom(-36, -25, side, 1); if (s % 2) { const next = block(19, -17, 12, 17, -1, 7), up = block(31, -27, 12, 12, next, 8); bloom(42, -31, up, 1); }
    },
    palm(add, x, g, room, c, wood, s) {
      let on = -1, y = g; const lean = s % 2 ? 1 : -1, n = clamp(Math.floor((room - 34) / 10), 4, 7); for (let i = 0; i < n; i++) { y -= 10; on = add('wood', logArt(9 - (i > 3 ? 1 : 0), 11, i % 2 ? wood : tone(wood, .08), i), x - 4 + lean * Math.round(i * i * .42), y, 9, 11, on); }
      const cx = x + lean * Math.round(n * n * .42), put = (img, dx, dy, w, h) => add('leaf', img, cx + dx, y + dy, w, h, on);
      put(flip(frondArt(27, 15, tone(c, -.1))), -28, -10, 26, 18); put(frondArt(27, 13, tone(c, -.1)), -1, -10, 26, 18); put(flip(frondArt(24, 2, c)), -26, -14, 24, 10); put(frondArt(25, 3, c), 0, -14, 24, 10); put(frondArt(14, -8, tone(c, .08)), -3, -17, 12, 8); add('leaf', leafArt(7, 7, '#8a5a34', 1), cx - 6, y - 1, 7, 7, on); add('leaf', leafArt(7, 7, '#7a4c2c', 2), cx + 2, y, 7, 7, on);
    },
    fungus(add, x, g, room, c, wood, s) {
      const n = room > 92 ? 4 : 3; let on = -1, y = g; for (let i = 0; i < n; i++) { y -= 14; on = add('wood', logArt(12, 15, wood, i), x - 6, y, 12, 15, on); }
      const top = y + 7, core = add('leaf', leafArt(22, 17, c, 21), x - 11, top - 17, 22, 17, on); add('leaf', leafArt(19, 15, tone(c, -.08), 22), x - 29, top - 13, 19, 15, core); add('leaf', leafArt(19, 15, tone(c, .06), 23), x + 10, top - 13, 19, 15, core);
      add('leaf', leafArt(18, 14, tone(c, .06), 24), x - 19, top - 30, 18, 14, core); add('leaf', leafArt(18, 14, c, 25), x + 1, top - 30, 18, 14, core); add('glow', leafArt(10, 10, '#ffb347', 26, '#fff0b0'), x - 25, top - 1, 10, 10, core); add('glow', leafArt(9, 9, '#ffb347', 27, '#fff0b0'), x + 15, top - 2, 9, 9, core);
    },
    chorus(add, x, g, room, c, wood, s) {
      const node = (nx, ny, on, v) => add('wood', leafArt(12, 12, wood, 31 + v, tone(wood, .4)), nx - 6, ny - 12, 12, 12, on), stem = (nx, ny, on) => add('wood', logArt(7, 9, tone(wood, -.08), 2), nx - 3, ny - 8, 7, 9, on), bloom = (nx, ny, on, v) => add('leaf', leafArt(13, 12, c, 41 + v, '#ffffff'), nx - 6, ny - 11, 13, 12, on);
      const a = stem(x, g, node(x, g, -1, 0) && -1), n1 = node(x, g - 8, a, 1), s2 = stem(x, g - 20, n1), n2 = node(x, g - 28, s2, 2), l = node(x - 13, g - 31, n2, 3), ls = stem(x - 13, g - 42, l), r = node(x + 13, g - 12, n1, 4), rs = stem(x + 13, g - 23, r); bloom(x + 13, g - 31, rs, 0); bloom(x - 13, g - 50, ls, 1);
      if (room > 84) { const s3 = stem(x, g - 39, n2), n3 = node(x, g - 47, s3, 5); bloom(x, g - 58, n3, 2); } else bloom(x, g - 39, n2, 2);
    },
  };

  const SPRIG = {
    tuft: ['...g......', '.g.g..G...', '.gg.g.G.g.', 'g.gGg.GG.g', 'gggGgGGggg', 'gGggGgGGgG'], tuftdry: ['..g....g..', '.g.g..g...', 'g..g.g.G.g', '.g.gGg.Gg.', '..ggGgGg..'],
    fern: ['.....g.....', '..g..g..g..', '.g.g.G.g.g.', '...ggGgg...', '.gg..G..gg.', 'g..ggGgg..g', '.gg..G..gg.', '...ggGgg...', '.....G.....'],
    flower: ['.rrr.', 'rrrrr', 'rrkrr', '.rrr.', '..g..', '.gg..', '..gG.', '..g..', '..g..'], tulip: ['r.r.r', 'rrrrr', 'rrrrR', '.rRR.', '..g..', 'g.g.g', 'g.g.g', '.ggG.', '..g..'],
    petals: ['..r..r....', '.rkrrkr.r.', '..r.gr.rkr', '.gg..gg.r.', '..g.gg.gg.'], mushroom: ['..rrrr..', '.rwrrrR.', 'rrrrwrRR', 'rwrrrrwR', '.R.ee.R.', '...eE...', '...eE...'],
    pumpkin: ['......dd.....', '.....dd......', '..ooOoooOoo..', '.oooOoooOooO.', 'ooooOoooOoooO', 'ookoOoooOkooO', 'okkkOoooOkkkO', 'ooooOoooOoooO', 'okokokokokooO', '.okkkkkkkkoO.', '..OOOOOOOOO..'],
    berry: ['...ggg....', '.gggggGg..', 'gggrgggGg.', 'ggggggrGgg', 'grggGggGGg', 'gggGgrGGGG', '.gGGgGGrG.', '..GGdGGG..', '....dD....'], rock: ['...ssss...', '.sssssSS..', 'ssssssSSS.', 'sssSssSSSS', 'SSsSSSSSSS'],
    cactling: ['...rr....', '..rrrP...', '.lgggG...', '.lggggG..', '.lgggG.k.', 'klggggG..', '.lgggG...', '.lggggGk.', '.lgggG...', '.lgggGG..'], skull: ['..wwwww..', '.wwwwwww.', 'wwwwwwwws', 'wkkwwkkws', 'wkkwwkkws', '.wwkwwws.', '..wwwws..', '..w.w.s..'],
    drift: ['......wwww......', '...wwwwwwwww....', '.wwwwwwwwwwwww..', 'wwwwwwwwwwwwwwss', 'wsswwwwwssswwsss'], icicle: ['...ii...', '..iwi.i.', '..iwiiii', 'i.iwiiwi', 'iiiwiiwI', 'iwiwIiwI', 'iwiiIiiI'],
    shell: ['.pppp.', 'pwpwpP', 'pwpwpP', '.pppP.', '..PP..'], starfish: ['...o...', '..ooo..', 'ooowooO', '.owoOO.', '.oo.OO.', 'oo...OO'], castle: ['.r...........', '.rr..........', '.d....y..y..y', '.d....yyyyyyy', 'y.y.y.yyYyYyy', 'yyyyyyyYyyyyY', 'yyYyyyyykkyyY', 'yYyyyYyykkyYY', 'yyyyyyyykkyYY'],
    roots: ['..r....r...', 'r.r.r..r.r.', '.r.r.r.r.r.', '.rrRr.rRr..', '..rRrrRr.r.', '..rrRRrrr..'], toadstool: ['..rrrrr..', '.rryrrrR.', 'rrrrrryRR', 'rRrrRrrRR', '...ee.R..', '...eE....', '...eE....', '...eE....'], embers: ['...y....', '..yoy...', '..yooy.r', '.roooor.', 'roowoor.', 'roowwoor', '.rkkkkr.', 'kkkkkkkk'],
    sprout: ['..fff..', '.fwfff.', '.ffwfF.', '..fFF..', '..vV...', '..vV.f.', '.vvVvV.', '..vV...', '.vvVV..'], rod: ['.ww.', '.ww.', '.wW.', '.ww.', '.ww.', '.wW.', '.ww.', '.pP.', 'kppk'], pebble: ['..eee...', '.eeeeE..', 'eeeEeEE.', 'EeEEEEEE'],
    lamp: ['..kkkkkk..', '..kyyyyk..', '..kywwyk..', '..kywwyk..', '..kyyyyk..', '..kkkkkk..', '....dD....', '....dD....', '....dD....', '....dD....', '....dD....', '....dD....', '....dD....', '...ddDD...'],
  };
  const BUSH = seed => { const [c, g] = sheet(25, 25), dot = dots(g), at = (x, y, col) => { if (Math.hypot(x - 12, y - 12) < 12.4) dot(col, x, y); }; for (const [col, off] of [['#6d4a2e', 1], ['#c99a5a', 0]]) for (let i = 0; i < 15; i++) { let x = 12, y = 12, dir = i * .42; for (let k = 0; k < 13; k++) { const turn = hash2(i, k, seed); if (turn > .66) dir += turn > .83 ? 1.57 : -1.57; x += Math.cos(dir) * 1.15; y += Math.sin(dir) * 1.15; at(Math.round(x) + off, Math.round(y) + off, col); if (off) at(Math.round(x) + 1, Math.round(y), '#4c301f'); } } return c; };
  const FLOWERS = { poppy: ['flower', '#f0424f', '#3a1a2a'], dandelion: ['flower', '#ffd63d', '#f09a1e'], cornflower: ['flower', '#5b7df2', '#ffffff'], daisy: ['flower', '#ffffff', '#ffc93d'], tulip: ['tulip', '#ff7fa8', '#ff7fa8'], petals: ['petals', '#ffb3d1', '#ff7fb0'] };
  function sprig(name, L, seed) {
    if (name === 'bush') return BUSH(seed);
    const green = tone(L.cap === 'grass' ? L.top : '#6cae48', -.12), [rows, r, k] = FLOWERS[name] || [name], dry = '#c89a4e';
    const base = { g: name === 'tuftdry' ? dry : name === 'fern' || name === 'berry' ? tone(L.leaf, .06) : name === 'cactling' ? L.leaf : green, G: name === 'tuftdry' ? tone(dry, -.25) : tone(name === 'fern' || name === 'berry' || name === 'cactling' ? L.leaf : green, -.22), l: '#a4e02c', r: r || '#e8404c', R: tone(r || '#e8404c', -.28), k: k || '#33233a', w: '#ffffff', e: '#fff0d8', E: '#d9b99a', o: '#f58a2a', O: '#c55f1c', d: '#8a5a34', D: '#5f3a24', s: L.rock === '#c78f52' ? '#c98f5a' : '#9a9cae', S: '#70728a', p: '#ff9db8', P: '#e0668c', y: '#ffe07a', Y: '#e0b85a', i: '#a8dcff', I: '#6fb0e8', f: '#d9b0ea', F: '#a97cc0', v: L.wood, V: tone(L.wood, -.24) };
    if (name === 'drift') { base.s = '#c3d5ee'; } if (name === 'rock' && L.cap === 'clay') { base.s = '#b8664a'; base.S = '#8a4436'; } if (name === 'pebble') { base.e = tone(L.top, -.08); base.E = tone(L.top, -.3); } if (name === 'skull') { base.w = '#f6efe0'; base.s = '#cbbfae'; } if (name === 'castle') { base.y = L.top; base.Y = tone(L.top, -.18); } if (name === 'rod') { base.p = '#b58ac8'; base.P = '#8a609e'; base.W = '#e2d6f0'; } if (name === 'lamp') { base.y = '#ffd873'; base.w = '#fff6d0'; }
    if (name === 'roots') { base.r = '#e0484c'; base.R = '#8f2030'; } if (name === 'toadstool') base.y = '#ffb347';
    return pixels(SPRIG[rows], base);
  }
  const SOFT = ['tuft', 'tuftdry', 'fern', 'poppy', 'dandelion', 'cornflower', 'daisy', 'tulip', 'roots', 'berry', 'sprout'];
  

  function buildLand({ w, h, line, key, seed, base, cover = false, flat = false, low, bath = null, phase = 'day' }) {
    const L = LOOK[key], cols = Math.ceil(w / B) + 1, ground0 = line - (low ?? (cover ? 20 : clamp(Math.round(line * .3), 30, 58)));
    const levels = Array(cols).fill(0);
    if (!cover && !flat) {
      let at = hash2(3, 3, seed) > .5 ? 1 : 0, left = 2 + Math.floor(hash2(4, 4, seed) * 3);
      for (let c = 0; c < cols; c++) { if (!left) { left = 3 + Math.floor(hash2(c, 5, seed) * 4); at = clamp(at + (hash2(c, 6, seed) < .5 ? -1 : 1), line < 110 ? 0 : -1, 1); } levels[c] = at; left--; }
      const pin = (from, to) => { from = clamp(from, 0, cols - 1); to = clamp(to, 0, cols - 1); const v = levels[(from + to) >> 1]; for (let c = from; c <= to; c++) levels[c] = v; for (let c = from - 1; c >= 0; c--) levels[c] = clamp(levels[c], levels[c + 1] - 1, levels[c + 1] + 1); for (let c = to + 1; c < cols; c++) levels[c] = clamp(levels[c], levels[c - 1] - 1, levels[c - 1] + 1); };
      const col = k => Math.floor(w * k / B); pin(col(.52) - 2, col(.52) + 2); pin(col(.84) - 1, col(.84) + 1);
      for (let turn = 0; turn < 3; turn++) for (let c = 1, from = 0; c <= cols; c++) if (c === cols || levels[c] !== levels[from]) { if (from && c < cols && c - from < 3 && levels[c] === levels[from - 1]) for (let k = from; k < c; k++) levels[k] = levels[c]; from = c; }
    }
    const grass = levels.map(v => ground0 - v * B), tops = grass.slice(), pieces = [], decor = [], lost = [];
    const [img, g] = sheet(w, h), dot = dots(g), dug = c => tops[c] > grass[c];
    const edge = ink(L.soil), side = tone(L.soil, .22), blank = [];
    const shade = 'rgb(38,10,52)';
    const isBase = (c, y) => y >= line - 5 || (y > grass[c] + B && y >= line - B && hash2(c, Math.round(y), seed + 5) < .24);
    function column(c) {
      const x = c * B, v = c & 3, cell = y => (Math.round(y / B) & 3) * 4 + v, veil = (color, y, a, b) => { const s = g.createLinearGradient(0, y, 0, y + B), [r, q, z] = rgb(color); s.addColorStop(0, `rgba(${r},${q},${z},${a})`); s.addColorStop(1, `rgba(${r},${q},${z},${b})`); g.fillStyle = s; g.fillRect(x, y, B, B); };
      g.clearRect(x, 0, B, h);
      for (let y = grass[c]; y < tops[c]; y += B) { g.drawImage(soilArt(L.soil, cell(y)), x, y); g.globalAlpha = .66; dot(shade, x, y, B, B); g.globalAlpha = .3; dot('rgb(8,2,20)', x, y, B, 5); g.globalAlpha = 1; }
      for (let y = tops[c]; y < h; y += B) {
        const k = y === grass[c] ? 0 : Math.max(1, Math.round((y - Math.max(...[-2, -1, 0, 1, 2].map(d => grass[clamp(c + d, 0, cols - 1)]))) / B)); if (isBase(c, y)) { dot(base, x, y, B, B + 1); blank.push([x, y, 1, 1]); continue; }
        const deep = clamp((y + B - (line - 34)) / 50, 0, 1), gem = k > 1 && deep < .4 && hash2(c, k, seed + 91) > .8 ? pickBy(GEMS, hash2(c, k, seed + 92)) : '';
        g.drawImage(k > 1 ? rockArt(L.rock, cell(y), gem) : soilArt(L.soil, cell(y)), x, y);
        if (k > 0) veil('#260a34', y, Math.min(.62, .1 + k * .14), Math.min(.62, .24 + k * .14));
        const fadeAt = q => clamp(clamp((q - (line - 34)) / 50, 0, 1) * (k > 1 ? 1.12 : .84), 0, .97), f0 = fadeAt(y), f1 = fadeAt(y + B); if (k > 0 && f1) { if (bath) blank.push([x, y, f0, f1]); else veil(base, y, f0, f1); }
        if (c > 0 && tops[c - 1] > y) { dot(edge, x, y, 1, B); g.globalAlpha = .8; dot(side, x + 1, y + 1, 2, B - 2); g.globalAlpha = 1; }
        if (c < cols - 1 && tops[c + 1] > y) { dot(edge, x + B - 1, y, 1, B); g.globalAlpha = .34; dot(shade, x + B - 5, y + 1, 4, B - 2); g.globalAlpha = 1; }
      }
      if (dug(c)) { dot(tone(L.soil, .28), x + 1, tops[c], B - 2, 1); dot(tone(L.soil, .12), x + 1, tops[c] + 1, B - 2, 1); return; }
      const cap = capArt(L.cap, L.top, v), cy = tops[c]; if (isBase(c, cy)) return; g.drawImage(cap, x, cy - CAP_UP);
      if (c > 0 && tops[c - 1] > cy) { dot(ink(L.top), x, cy, 1, 7); dot(tone(L.top, .4), x + 1, cy + 1, 2, 4); } if (c < cols - 1 && tops[c + 1] > cy) { dot(ink(L.top), x + B - 1, cy, 1, 7); dot(tone(L.top, -.2), x + B - 3, cy + 1, 2, 5); }
    }

    if (!cover) {
      const add = (kind, art, x, y, pw, ph, on) => pieces.push({ kind: kind === 'glow' ? 'leaf' : kind, glow: kind === 'glow', art, x: Math.round(x), y: Math.round(y), w: pw, h: ph, on, col: clamp(Math.floor((pieces[on]?.root ?? x + pw / 2) / B), 0, cols - 1), root: pieces[on]?.root ?? x + pw / 2 }) - 1;
      const taken = new Set(), reach = { oak: 2, cherry: 2, spruce: 1, cactus: 2, palm: 1, fungus: 1, chorus: 1 }[L.plant];
      const spots = flat ? [.78, .1, .96] : w < 300 ? [.1] : w < 440 ? [.1, .675] : w < 600 ? [.08, .68, .995] : [.07, .3, .69, .985];
      spots.forEach((at, i) => {
        const c = clamp(Math.floor((w * at + (hash2(i, 7, seed) - .5) * B * 1.6) / B), 0, cols - 2), y = grass[c], room = y - (flat ? 4 : 6); if (room < 46 || (i && taken.has(c))) return;
        const from = pieces.length, mid = c * B + B / 2, twist = Math.floor(hash2(i, 8, seed) * 9);
        PLANTS[L.plant](add, mid, y, Math.min(room, i % 2 ? 100 : 130), L.leaf, L.wood, twist, L.cap === 'snow' ? '#ffffff' : '');
        if ((i + twist) % 2) for (const p of pieces.slice(from)) p.x = Math.round(mid * 2 - p.x - p.w); for (let k = -1; k <= 1; k++) taken.add(c + k);
      });
      let lamps = 0;
      for (let c = 0; c < cols - 1; c++) {
        const roll = hash2(c, 55, seed); if (roll < .3 || taken.has(c) || Math.abs(c * B + B / 2 - w * .84) < 32) continue;
        const name = pickBy(L.decor, hash2(c, 57, seed)), big = ['bush', 'pumpkin', 'castle', 'lamp', 'rock', 'skull', 'cactling', 'embers', 'rod'].includes(name); if (name === 'lamp' && (lamps++ || c < 2)) continue;
        if (big && Math.abs(c * B + B / 2 - w * .52) < 44) continue;
        const art = sprig(name, L, seed + c), x = c * B + 4 + Math.floor(hash2(c, 56, seed) * Math.max(1, B - 8 - art.width)), soft = SOFT.includes(name), look = bathe(part(art).whole, name === 'lamp' || name === 'embers' || name === 'rod' ? null : bath);
        decor.push({ name, x, y: grass[c] - art.height + (big ? 1 : 2), w: art.width, h: art.height, look, soft, col: c, glow: { lamp: ['255,205,110', 34, 6], embers: ['255,130,50', 26, 4], rod: ['226,190,255', 24, 4] }[name] });
      }
    }
    let land = img;
    function paint() {
      blank.length = 0; for (let c = 0; c < cols; c++) column(c);
      for (let i = 0; i < pieces.length;) {
        const p = pieces[i], skin = p.art.osySkin?.[0], run = []; if (!skin || p.gone) { if (!p.gone) g.drawImage(p.art, p.x - 2, p.y - 2); i++; continue; }
        while (i < pieces.length && (pieces[i].gone || pieces[i].art.osySkin?.[0] === skin)) { if (!pieces[i].gone) run.push(pieces[i]); i++; } fuse(g, run);
      }
      img.osyV = (img.osyV || 0) + 1; const was = land; land = bathe(img, bath); if (was && was !== img && was !== land) fine.free(was);
      if (bath) { const lg = land.getContext('2d'), put = dots(lg), [r, q, z] = rgb(base); for (const [x, y, a, b] of blank) { if (a === 1) { put(base, x, y, B, B + 1); continue; } const s = lg.createLinearGradient(0, y, 0, y + B); s.addColorStop(0, `rgba(${r},${q},${z},${a})`); s.addColorStop(1, `rgba(${r},${q},${z},${b})`); lg.fillStyle = s; lg.fillRect(x, y, B, B); } for (const p of pieces) if (!p.gone && p.glow) lg.drawImage(p.art, p.x - 2, p.y - 2); }
      out.canvas = land; out.day = bath ? img : null;
    }

    const last = c => tops[c] + B > line - 14;
    const cut = c => { const [s, sg] = sheet(B, B); sg.drawImage(land, c * B, tops[c], B, B, 0, 0, B, B); return { kind: 'ground', sprite: s, x: c * B, y: tops[c], w: B, h: B }; };
    const fell = i => { const p = pieces[i]; p.gone = true; lost.push({ i }); return { kind: p.kind, sprite: p.art, x: p.x - 2, y: p.y - 2, w: p.art.width, h: p.art.height }; };
    const holds = i => { for (let p = pieces[i]; p; p = pieces[p.on]) { if (p.on < 0) return p.y + p.h >= tops[p.col] - 1; if (pieces[p.on].gone) return false; } return false; };
    const drop = parts => { let more = true; while (more) { more = false; pieces.forEach((p, i) => { if (!p.gone && !holds(i)) { parts.push({ ...fell(i), fall: true }); more = true; } }); } return parts; };
    const out = {
      canvas: img, pieces, decor, unit: B, cols,
      ground: x => tops[clamp(Math.floor(x / B), 0, cols - 1)],
      shown: d => tops[d.col] === grass[d.col],
      block(x, y) {
        for (let i = pieces.length - 1; i >= 0; i--) { const p = pieces[i]; if (!p.gone && x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) return { i, kind: p.kind, x: p.x, y: p.y, w: p.w, h: p.h }; }
        const c = Math.floor(x / B); return c >= 0 && c < cols && !cover && !last(c) && y >= tops[c] && y < tops[c] + B * 1.6 ? { c, kind: 'ground', x: c * B, y: tops[c], w: B, h: B } : null;
      },
      smash(b) {
        const parts = [];
        if (b.i !== undefined) { if (pieces[b.i].gone) return parts; parts.push(fell(b.i)); }
        else { if (last(b.c) || tops[b.c] !== b.y) return parts; parts.push(cut(b.c)); tops[b.c] += B; lost.push({ c: b.c }); }
        drop(parts); paint(); return parts;
      },
      mend() {
        if (!lost.length) return null;
        const i = lost.findIndex(l => l.c !== undefined && !lost.some(o => o !== l && o.c === l.c && lost.indexOf(o) > lost.indexOf(l))), at = i >= 0 ? i : lost.findIndex(l => { const on = pieces[l.i].on; return on < 0 || !pieces[on].gone; }), l = lost.splice(at < 0 ? 0 : at, 1)[0];
        if (l.c !== undefined) { tops[l.c] -= B; paint(); return { x: l.c * B + B / 2, y: tops[l.c] }; }
        const p = pieces[l.i]; p.gone = false; paint(); return { x: p.x + p.w / 2, y: p.y + p.h / 2 };
      },
      headroom: () => 1e3, roof: x => { let y = out.ground(x); for (const p of pieces) if (!p.gone && p.kind === 'leaf' && x >= p.x + 2 && x < p.x + p.w - 2 && p.y < y) y = p.y; return y; },
      span: () => null, outdoors: () => true,
      perches: () => pieces.filter(p => !p.gone && p.kind === 'leaf' && !p.glow && p.w > 10 && !pieces.some(q => q !== p && !q.gone && q.y < p.y && q.x < p.x + p.w * .7 && q.x + q.w > p.x + p.w * .3)).map(p => ({ x: p.x + p.w / 2, y: p.y })),
      glows: () => [...decor.filter(d => d.glow && out.shown(d)).map(d => ({ x: d.x + d.w / 2, y: d.y + d.glow[2], r: d.glow[1], color: d.glow[0] })), ...pieces.filter(p => p.glow && !p.gone).map(p => ({ x: p.x + p.w / 2, y: p.y + p.h / 2, r: 24, color: '255,170,80' }))],
    };
    paint();
    return out;
  }

  const FAMILY = [
    [/leaves$|wart_block$|moss_block$|azalea$|shroomlight$/, 'leaf'], [/(_log|_wood|_stem|_hyphae)$|^cactus$|bamboo_block$|^hay_block$/, 'log'], [/_ore$|ancient_debris$/, 'ore'],
    [/(oak|spruce|birch|jungle|acacia|cherry|mangrove|bamboo|crimson|warped).*(planks|slab|stairs|mosaic)$/, 'board'], [/brick|_tiles/, 'brick'], [/cobble|gravel$/, 'cobble'],
    [/grass_block|podzol|mycelium|nylium|dirt|mud$|clay$|farmland|soul_s|netherrack|sand$|sandstone|terracotta$|end_stone|snow|concrete/, 'soil'],
    [/stone|granite|diorite|andesite|deepslate|tuff|basalt|calcite|bedrock|obsidian|copper|quartz|prismarine|purpur|ice$/, 'rock'],
  ];
  const CAPPED = /grass_block|podzol|mycelium|nylium|dirt_path|farmland/;
  const mean = list => { const s = [0, 0, 0]; for (const p of list) for (let j = 0; j < 3; j++) s[j] += p[j]; return s.map(v => v / Math.max(1, list.length)); };
  const enrich = c => { const [h, s, l] = toHsl(c.map(v => clamp(Math.round(v), 0, 255))); return s < .05 ? c : fromHsl(h, Math.min(1, s * 1.24 + .05), clamp(l * 1.05 + .015, 0, 1)); };
  function toonTile(view, n, v) {
    const vivid = view.pure ? c => c : enrich;
    const T = TILE, src = view.tiles, from = (n - 1) * 1024, [name, props] = view.names?.[n - 1] || ['', {}], bare = String(name).replace(/^.*:/, ''), all = [];
    let holes = 0; for (let i = 0; i < 1024; i += 4) if (src[from + i + 3] > 40) all.push([src[from + i], src[from + i + 1], src[from + i + 2], i >> 2]); else holes++;
    const kind = all.length ? (FAMILY.find(([rx]) => rx.test(bare)) || [0, 'own'])[1] : 'own', capped = CAPPED.test(bare) && holes < 200, rows = (a, b) => mean(all.filter(p => (p[3] >> 4) >= a && (p[3] >> 4) <= b));
    const color = hex(vivid(capped ? rows(9, 15) : mean(all)).map(Math.round)), out = new Uint8ClampedArray(1024); out.mean = rgb(color); out.ink = rgb(ink(color)); out.cap = '';
    if (kind === 'own') {
      const mid = mean(all); for (let i = 0; i < 1024; i += 4) { const a = src[from + i + 3]; out[i + 3] = a > 40 ? 255 : 0; if (!out[i + 3]) continue; const c = vivid([0, 1, 2].map(j => mid[j] + Math.round((src[from + i + j] - mid[j]) / 12) * 12)); for (let j = 0; j < 3; j++) out[i + j] = c[j]; if (a < 200) out[i + 3] = a; }
      return out;
    }
    const [img, g] = sheet(T, T), dot = dots(g), light = tone(color, .17), dark = tone(color, -.18), deep = tone(color, -.36), lap = x => { const u = x / 64 * 32, i = Math.floor(u), f = smooth(u - i); return hash2(i % 32, 7, 1) * (1 - f) + hash2((i + 1) % 32, 7, 1) * f; };
    dot(color, 0, 0, T, T);
    const plain = { soil: 'soil', rock: 'rock', ore: 'rock', leaf: 'leaf', log: 'log' }[kind]; if (plain) g.drawImage(woveTile(plain, color, T, v, kind === 'log' && !!props?.axis && props.axis !== 'y')[0], 0, 0);
    if (kind === 'ore') { const far = all.map(p => [...p, Math.max(...p.slice(0, 3)) - Math.min(...p.slice(0, 3))]).sort((a, b) => b[4] - a[4]).slice(0, 34), gem = /coal/.test(bare) ? '#3a3444' : hex(vivid(mean(far)).map(Math.round)); for (let i = 0; i < 4; i++) { const x = 2 + (i % 2) * 6 + hash2(i, v, 61) * 4, y = 3 + (i >> 1) * 6 + hash2(i, v, 62) * 3; dot(tone(gem, -.42), x - 1, y, 4, 2); dot(gem, x, y - 1, 2, 3); dot(tone(gem, .45), x, y - 1); } }
    if (kind === 'cobble') { dot(deep, 0, 0, T, T); for (const [x, y, w, h] of v % 2 ? [[0, 0, 5, 4], [6, 0, 9, 5], [0, 5, 7, 5], [8, 6, 4, 4], [13, 6, 3, 5], [1, 11, 5, 4], [7, 11, 8, 4]] : [[0, 0, 8, 5], [9, 0, 6, 4], [0, 6, 4, 5], [5, 6, 6, 4], [12, 5, 4, 6], [0, 12, 7, 3], [8, 11, 7, 4]]) { dot(tone(color, (hash2(x, y, 71) - .5) * .16), x, y, w, h); dot(light, x, y, w - 1, 1); dot(dark, x + 1, y + h - 1, w - 1, 1); } }
    if (kind === 'brick') { const tall = /stone|slate|_tiles|prismarine/.test(bare) ? 8 : 4; dot(deep, 0, 0, T, T); for (let y = 0; y < T; y += tall) for (let x = (y / tall) % 2 ? -4 : 0; x < T; x += 8) { dot(tone(color, (hash2(x, y, v + 71) - .5) * .14), x, y, 7, tall - 1); dot(light, x, y, 7, 1); dot(dark, x + 1, y + tall - 2, 6, 1); } }
    if (kind === 'board') g.drawImage(fabric('boards', color), (v & 3) * 16, (v >> 2) * 16, 16, 16, 0, 0, 16, 16);
    if (capped) {
      const top = hex(vivid(props?.snowy === 'true' ? [240, 246, 252] : rows(0, 1)).map(Math.round)), low = tone(top, -.3); if (/grass_block|nylium/.test(bare) && props?.snowy !== 'true') out.cap = top;
      for (let x = 0; x < T; x++) { const y0 = 15 - Math.max(...all.filter(p => (p[3] & 15) === x).map(p => 15 - (p[3] >> 4)), 0), k = 3 + Math.round(lap(x + (v & 3) * T) * 3); dot(top, x, y0, 1, k); dot(tone(top, .26), x, y0); if (hash2(x, v, 8) > .6) dot(tone(top, .14), x, y0 + 1); dot(low, x, y0 + k); }
    }
    const d = g.getImageData(0, 0, T, T).data, solid = p => p >= 0 && p < 256 && (kind === 'leaf' || src[from + p * 4 + 3] > 40);
    for (let p = 0; p < 256; p++) {
      if (!solid(p)) continue; const x = p & 15, y = p >> 4; let c = [d[p * 4], d[p * 4 + 1], d[p * 4 + 2]];
      const m = 1 + (Math.floor(hash2(p, 5, v + 900) * 4) / 3 - .5) * .13; c = c.map(q => q * m);
      if (holes && kind !== 'leaf') { if (y && !solid(p - T)) c = rgb(tone(hex(c), .3)); else if ((x && !solid(p - 1)) || (x < 15 && !solid(p + 1)) || (y < 15 && !solid(p + T))) c = out.ink; }
      out.set([c[0], c[1], c[2], 255], p * 4);
    }
    return out;
  }
  function realmBiome(view) {
    if (view.dim === 'the_nether') return 'nether'; if (view.dim === 'the_end') return 'end';
    const { cols, rows, names = [] } = view, seen = { snow: 0, desert: 0, badlands: 0, cherry: 0, taiga: 0 }; let columns = 0;
    for (let c = 0; c < cols; c++) for (let r = 0, top = 1; r < rows; r++) {
      const i = r * cols + c, n = view.front[i]; if (!n) continue; const [name, props] = names[n - 1] || ['']; const bare = String(name);
      if (/cherry_(leaves|log)/.test(bare)) seen.cherry += .5; if (/spruce_(leaves|log)/.test(bare)) seen.taiga += .5;
      if (!top || !view.solid[i] || view.solid[i] > 1) { if (/:?snow$/.test(bare)) seen.snow++; continue; }
      top = 0; columns++; if (props?.snowy === 'true' || /snow|ice$/.test(bare)) seen.snow++; else if (/red_sand|terracotta/.test(bare)) seen.badlands++; else if (/:?sand$|:sandstone/.test(bare)) seen.desert++;
    }
    const [best, count] = Object.entries(seen).sort((a, b) => b[1] - a[1])[0]; return count > columns * .3 ? best : 'plains';
  }

  function buildRealm({ w, h, line, view, phase, base }) {
    const { cols, rows, layers } = view, T = TILE, seed = hashText(view.world), alien = view.dim === 'the_nether' || view.dim === 'the_end', S = SKIES[phase];
    const sunny = alien ? .85 : { night: .5, dawn: .9, day: 1, dusk: .82 }[phase], tint = alien ? null : { night: [58, 74, 168], dawn: [255, 190, 150], day: null, dusk: [214, 104, 140] }[phase], tintK = { night: .3, dawn: .1, day: 0, dusk: .16 }[phase];
    const screenCols = Math.ceil(w / T), screenRows = Math.ceil(h / T), baseRow = Math.round(line / T), floor = clamp(Math.round(baseRow * .72), 3, Math.max(3, baseRow - 2));
    const left = Math.round(w * .52 / T - .5), c0 = view.mid - left, r0 = view.feet - floor, baseColor = rgb(base), broken = new Set(), lost = [];
    const at = (c, r) => c + c0 < 0 || c + c0 >= cols || r + r0 < 0 || r + r0 >= rows ? -1 : (r + r0) * cols + c + c0;
    const toon = new Map(), tile = (n, c = 0, r = 0) => { const v = (r + r0 & 3) * 4 + (c + c0 & 3), k = n * 16 + v; if (!toon.has(k)) toon.set(k, toonTile(view, n, v)); return toon.get(k); };
    function lamp(light) {
      const s = Math.pow((light >> 4) / 15, 1.2) * sunny, b = Math.pow((light & 15) / 15, 1.05), bright = .3 + .72 * Math.max(s, b), warm = b > s ? Math.min(.34, b - s) : 0, cold = s >= b && tint ? tintK : 0;
      return [bright * (1 + warm * .12), bright * (1 - warm * .24), bright * (1 - warm * .8), cold];
    }
    const solid = (c, r) => { const i = at(c, r); return i >= 0 ? view.solid[i] > 0 && !broken.has(c + ',' + r) : r + r0 >= rows; };
    const depthOf = (c, r) => { for (let d = 1; d <= 3; d++) for (let y = -d; y <= d; y++) for (let x = -d; x <= d; x++) if (Math.max(Math.abs(x), Math.abs(y)) === d && !solid(c + x, r + y)) return d; return 4; };
    const [front, f] = sheet(w, h), [back, k] = sheet(w, h), isBase = (c, r) => r >= baseRow || hash2(c, r, seed + 5) < (r - (baseRow - 1.6)) / 2;
    function backCell(c, r) {
      const x = c * T, y = r * T, i = at(c, r); k.clearRect(x, y, T, T); if (i < 0) return;
      const image = k.createImageData(T, T), d = image.data;
      if (!view.sky[i]) for (let p = 0; p < 1024; p += 4) { d[p] = 22; d[p + 1] = 14; d[p + 2] = 34; d[p + 3] = 255; }
      for (let n = layers - 1; n >= 0; n--) {
        const j = i * layers + n; if (!view.back[j]) continue;
        const t = tile(view.back[j], c, r), [lr, lg, lb, cold] = lamp(view.backLight[j]), far = view.depth[j], dim = Math.max(.42, .74 - far * .013), wall = Math.min(.5, .24 + far * .012), sky = (view.backLight[j] >> 4) / 15;
        for (let p = 0; p < 1024; p += 4) {
          const a = t[p + 3] / 255; if (!a) continue;
          const col = [0, 1, 2].map(q => { let v = (t.mean[q] + (t[p + q] - t.mean[q]) * .8) * [lr, lg, lb][q] * dim; if (cold) v += (tint[q] * .6 - v) * cold; return v + ([64, 52, 112][q] * (.35 + sky * .5) - v) * wall; });
          const was = d[p + 3] / 255; for (let q = 0; q < 3; q++) d[p + q] = d[p + q] * (1 - a) + col[q] * a; d[p + 3] = Math.max(was, a) * 255;
        }
      }
      k.putImageData(image, x, y);
    }
    function frontCell(c, r) {
      const x = c * T, y = r * T, i = at(c, r); f.clearRect(x, y, T, T);
      if (isBase(c, r)) { f.fillStyle = base; f.fillRect(x, y, T, T + 1); return; }
      if (i < 0) { if (r + r0 >= rows) { f.fillStyle = '#150e22'; f.fillRect(x, y, T, T); } return; }
      if (!view.front[i] || broken.has(c + ',' + r)) {
        const j = at(c, r + 1), n = j >= 0 && solid(c, r + 1) && view.front[j], cap = n && tile(n, c, r + 1).cap; if (!cap) return;
        const l = lamp(view.frontLight[j]), tint2 = k2 => hex(rgb(tone(cap, k2)).map((v, q) => clamp(Math.round(v * l[q]), 0, 255)));
        for (let q = 0; q < T; q++) { const up = hash2(c * T + q, r, seed + 6); if (up > .6) { f.fillStyle = tint2(up > .85 ? .22 : 0); f.fillRect(x + q, y + T - 1 - (up > .9), 1, 1 + (up > .9)); } } return;
      }
      const image = f.createImageData(T, T), d = image.data, t = tile(view.front[i], c, r), [lr, lg, lb, cold] = lamp(view.frontLight[i]), hard = view.solid[i] > 0;
      const up = hard && !solid(c, r - 1), down = hard && !solid(c, r + 1), lf = hard && !solid(c - 1, r), rt = hard && !solid(c + 1, r), deep = hard ? [0, 1, .68, .44, .3][depthOf(c, r)] : 1, fade = clamp((r - (baseRow - 3)) / 3, 0, .72);
      for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) {
        const p = (py * T + px) * 4, a = t[p + 3];
        if (!a) {
          if (!hard && ((px && t[p - 1] > 120) || (px < T - 1 && t[p + 7] > 120) || (py && t[p - T * 4 + 3] > 120) || (py < T - 1 && t[p + T * 4 + 3] > 120))) { for (let q = 0; q < 3; q++) d[p + q] = t.ink[q] * .8; d[p + 3] = 235; }
          continue;
        }
        let m = deep, line1 = false;
        if (hard) {
          if (up && py === 0) m *= 1.42; else if (up && py === 1) m *= 1.2;
          else { if (rt ? px === T - 1 : lf && px === 0) line1 = true; if (down && py === T - 1) line1 = true; if (lf && px === 1) m *= 1.2; if (rt && px === T - 2) m *= .78; if (down && py === T - 2) m *= .8; }
        }
        for (let q = 0; q < 3; q++) {
          let v = (line1 ? t.ink[q] * 1.1 : t[p + q]) * [lr, lg, lb][q] * m; if (cold) v += (tint[q] * .7 - v) * cold * .7;
          if (deep < 1) v += ([30, 18, 46][q] - v) * (1 - deep) * .5; if (fade) v += (baseColor[q] - v) * fade; d[p + q] = v;
        }
        d[p + 3] = a;
      }
      f.putImageData(image, x, y);
    }
    for (let c = 0; c < screenCols; c++) for (let r = 0; r < screenRows; r++) { backCell(c, r); frontCell(c, r); }

    const tops = []; let span = [left, left];
    const branch = view.solid[at(left, floor)] > 1;
    const hard = (c, r) => { const i = at(c, r); return i >= 0 && !broken.has(c + ',' + r) && (branch ? view.solid[i] > 0 : view.solid[i] === 1); };
    function walk() {
      span = [left, left];
      const drop = (c, r) => { while (r < baseRow && !hard(c, r)) r++; return r; };
      tops.length = 0; tops[left] = drop(left, floor);
      for (const dir of [-1, 1]) {
        let was = tops[left], calm = true;
        for (let c = left + dir; c >= 0 && c < screenCols; c += dir) {
          let y = was;
          if (hard(c, y - 1)) { let up = 0; while (up < 4 && hard(c, y - 1)) { y--; up++; } if (up > 3 || hard(c, y - 2)) y = 0; } else y = drop(c, y);
          tops[c] = y;
          if (calm && y > 0 && Math.abs(y - was) <= 2) span[dir < 0 ? 0 : 1] = c; else calm = false;
          if (y > 0) was = y;
        }
      }
    }
    walk();
    const colAt = x => clamp(Math.floor(x / T), 0, screenCols - 1), around = (c, r) => { for (let y = r - 3; y <= r + 3; y++) for (let x = c - 3; x <= c + 3; x++) if (x >= 0 && y >= 0 && x < screenCols && y < screenRows) frontCell(x, y); front.osyV = (front.osyV || 0) + 1; };
    const KIND = ['', 'ground', 'wood', 'leaf'];
    const out = {
      canvas: front, back, unit: T, pieces: [], decor: [], cols: screenCols,
      airy: !alien && (() => { let n = 0; for (let c = 0; c < screenCols; c += 2) for (let r = 0; r < baseRow; r++) { const i = at(c, r); if (i >= 0 && view.sky[i] && !view.solid[i]) n++; } return n > 12; })(),
      ground: x => (tops[colAt(x)] ?? floor) * T,
      span: () => [span[0] * T + 5, (span[1] + 1) * T - 5],
      headroom(x) { const c = colAt(x), r = tops[c] ?? floor; let n = 0; while (n < 6 && r - 1 - n >= 0 && !hard(c, r - 1 - n)) n++; return n > 5 || r - 1 - n < 0 ? 1e3 : n * T; },
      roof(x) { const c = colAt(x), sky = at(c, 0); if (alien || (sky >= 0 && !view.sky[sky])) return 0; for (let r = 0; r < screenRows; r++) if (solid(c, r)) return r * T; return h; },
      outdoors: () => !alien && out.roof(left * T + 8) >= (tops[left] ?? floor) * T - 1,
      block(x, y) { const c = Math.floor(x / T), r = Math.floor(y / T), i = at(c, r); return i >= 0 && r < baseRow - 1 && view.solid[i] && solid(c, r) ? { c, r, kind: KIND[view.solid[i]], x: c * T, y: r * T, w: T, h: T } : null; },
      smash(b) {
        const { c, r } = b; if (!solid(c, r) || at(c, r) < 0) return [];
        const [s, g] = fine.sheet(T, T); g.drawImage(front, c * T, r * T, T, T, 0, 0, T, T);
        const j = at(c, r - 1), up = j >= 0 && !view.solid[j] && view.front[j] && !broken.has(c + ',' + (r - 1));
        broken.add(c + ',' + r); if (up) broken.add(c + ',' + (r - 1)); lost.push([c, r, up]); around(c, r); walk();
        return [{ kind: b.kind, sprite: s, x: c * T, y: r * T, w: T, h: T }];
      },
      mend() { const l = lost.pop(); if (!l) return null; broken.delete(l[0] + ',' + l[1]); if (l[2]) broken.delete(l[0] + ',' + (l[1] - 1)); around(l[0], l[1]); walk(); return { x: l[0] * T + 8, y: l[1] * T + 8 }; },
      perches() { const list = []; for (let c = 2; c < screenCols - 2; c += 1) for (let r = 2; r < baseRow - 1; r++) if (solid(c, r)) { const i = at(c, r); if (view.solid[i] !== 1 && r < (tops[c] ?? floor) - 1) list.push({ x: c * T + 8, y: r * T }); break; } return list; },
      shown: () => true,
      glows() { const list = []; for (let c = 0; c < screenCols; c++) for (let r = 0; r < baseRow; r++) { const i = at(c, r); if (i >= 0 && (view.frontLight[i] & 15) > 13 && view.front[i] && !broken.has(c + ',' + r)) list.push({ x: c * T + 8, y: r * T + 8, r: 30, color: '255,190,100' }); } return list.slice(0, 12); },
    };
    return out;
  }

  function fit(wide, tall, need = [380, 130]) {
    const dpr = window.devicePixelRatio || 1;
    return Math.max(2, Math.round(clamp(Math.min(wide / need[0], tall / need[1]), 1.5, 6) * dpr)) / dpr;
  }

  function createScene(canvas, host, panel, ready, { need, zoom = 1 } = {}) {
    const ctx = canvas.getContext('2d'), calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let current = null, L = null, world = null, S = 3, W = 0, H = 0, drift = 0, hurt = 0, sun = null, key = 'plains', edge = 0;

    let stale = false, quiet = 0; const playing = () => host.classList.contains('gaming');
    function wake() { quiet = performance.now() + 180; setTimeout(() => { quiet = 0; if (stale) schedule(); }, 190); }
    function rebuild() {
      const rect = host.getBoundingClientRect();
      if (!current || rect.width < 10 || rect.height < 10) return;
      if (playing() || performance.now() < quiet) { stale = true; return; } stale = false;
      S = fit(rect.width, rect.height - panel.offsetHeight, need) * zoom;
      W = Math.ceil(rect.width / S); H = Math.ceil(rect.height / S);
      fine.stage(canvas, W, H, S); fine.pin(canvas);
      const now = new Date(), hour = world?.hour ?? now.getHours() + now.getMinutes() / 60, phase = phaseAt(hour);
      key = world ? realmBiome(world) : current.biome;
      const line = edge = H - Math.round(panel.offsetHeight / S);
      const old = L; L = compose({ w: W, h: H, line, key, id: current.id, hour, phase, base: current.base, cover: !!current.cover, flat: !!current.flat, low: current.floor ? Math.round(line * (1 - current.floor)) : undefined, world });
      if (old) fine.free(old.sky, ...old.clouds.map(c => c.img), ...old.far.map(f => f.canvas), old.land.canvas, old.land.day, old.land.back);
      sun = L.sun; draw(); ready?.();
    }
    function draw() {
      if (!L) return;
      ctx.clearRect(0, 0, W, H); render(ctx, L, W, H, { drift, lean, still: calm.matches, behind: art.behind, lights: art.lights?.() });
    }
    let lean = 0, leanTo = 0, leaning = 0;
    const settle = () => {
      leaning = 0; if (!L || document.hidden || !host.offsetParent || playing()) return;
      lean += (leanTo - lean) * .12; if (Math.abs(leanTo - lean) < .004) lean = leanTo;
      draw(); if (lean !== leanTo) leaning = requestAnimationFrame(settle);
    };
    addEventListener('pointermove', e => {
      if (calm.matches) return;
      leanTo = clamp((e.clientX / Math.max(1, innerWidth) - .5) * 2, -1, 1);
      if (!leaning) leaning = requestAnimationFrame(settle);
    }, { passive: true });
    let pending = 0;
    const schedule = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(rebuild); };
    new ResizeObserver(schedule).observe(host);
    new ResizeObserver(schedule).observe(panel);
    let ticks = 0;
    setInterval(() => { if (calm.matches || document.hidden || !L || L.cover || !host.offsetParent || host.classList.contains('gaming') || (!document.hasFocus() && ++ticks % 8)) return; drift += .05; draw(); }, 50);
    setInterval(schedule, 10 * 60 * 1000);
    setInterval(() => { if (!L || Date.now() - hurt < 45000 || document.hidden || !host.offsetParent || playing()) return; if (L.land.mend()) { draw(); ready?.(true); } }, 220);
    const smash = b => { const out = L ? L.land.smash(b) : []; if (out.length) { hurt = Date.now(); draw(); } return out; };
    const probe = Object.assign(document.createElement('canvas'), { width: 1, height: 12 }).getContext('2d', { willReadFrequently: true });
    const art = {
      behind: null, lights: null, line: () => edge,
      ground: x => L ? L.land.ground(x) : 0, headroom: x => L ? L.land.headroom(x) : 1e3, roof: x => L ? L.land.roof(x) : 0, span: () => L?.land.span() || null, outdoors: () => L ? L.land.outdoors() : true,
      open: () => !L || L.land.airy !== false || L.land.outdoors(),
      block: (x, y) => L?.land.block(x, y) || null, smash, perches: () => L?.land.perches() || [], glows: () => L?.land.glows() || [], unit: () => L?.land.unit || B,
      blast(x, y, r) { if (!L) return []; const out = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, d = r * Math.sqrt(i / 26), b = L.land.block(x + Math.cos(a) * d, y + Math.sin(a) * d * .8); if (b) out.push(...L.land.smash(b)); } if (out.length) { hurt = Date.now(); draw(); } return out; },
      colors(x) { if (!L) return ['#888888']; const y = L.land.ground(x), out = []; probe.clearRect(0, 0, 1, 12); const from = L.land.canvas, D = from.osyD || 1; probe.drawImage(from, clamp(Math.round(x), 1, W - 3) * D, y * D, D, 12 * D, 0, 0, 1, 12); const d = probe.getImageData(0, 0, 1, 12).data; for (const dy of [2, 6, 11]) if (d[dy * 4 + 3] > 200) out.push(hex([d[dy * 4], d[dy * 4 + 1], d[dy * 4 + 2]])); return out.length ? out : ['#888888']; },
    };
    return {
      canvas, art, wake,
      groundAt: x => L ? L.land.ground(x / S) * S : 0,
      span: () => L?.land.span()?.map(x => x * S) || null,
      grid: () => ({ px: S, unit: L?.land.unit || B }),
      scale: () => S,
      sky: () => L ? { sun: sun && { x: sun.x * S, y: sun.y * S, size: sun.size * S }, phase: L.phase, biome: key, cover: L.cover, world: !!world } : null,
      block: (x, y) => L?.land.block(x / S, y / S) || null,
      smash,
      show(next, view = null) { const k = JSON.stringify(next); if (k === JSON.stringify(current) && view === world) return; current = next; world = next.cover ? null : view; schedule(); },
    };
  }

  function compose({ w, h, line, key, id, hour, phase, base, cover, flat, low, world }) {
    const look = LOOK[key] || LOOK.plains, seed = hashText(world ? world.world : id), own = !!look.lit, S = SKIES[phase], bath = own ? null : S.bath;
    if (cover) return { cover: true, phase, land: buildLand({ w, h, line, key, seed, base, cover: true, bath, phase }), clouds: [], far: [], sky: null, sun: null };
    const bands = own || phase === 'day' ? look.sky : S.bands.map((b, i) => mix(b, look.sky[i], phase === 'night' ? .08 : .16)), horizon = line * .8, stars = (phase === 'night' && !own) || key === 'end';
    const sky = paintSky(w, h, horizon, bands, seed, stars), sun = own ? null : paintSun(sky.getContext('2d'), w, line * .8, hour, phase);
    const land = world ? buildRealm({ w, h, line, view: world, phase, base }) : buildLand({ w, h, line, key, seed, base, flat, low, bath, phase });
    const level = world ? Math.min(line, land.ground(w * .52) + 6) : Math.max(...[.1, .3, .5, .7, .9].map(k => land.ground(w * k))), far = world && !land.outdoors() && !land.airy ? [] : paintFar(w, line, Math.min(level, line - 8), look, seed, mix(bands.at(-1), bands.at(-2), .3), phase).map(f => { const lit = bathe(f.canvas, bath); if (lit !== f.canvas) fine.free(f.canvas); return { ...f, canvas: lit }; });
    for (const f of far) if (f.lamps.length) { const d = dots(f.canvas.getContext('2d')); for (const [x, y] of f.lamps) { d(key === 'end' ? '#ffb8ee' : '#ffd873', x, y, 2, 2); if (key !== 'end') d('#ffd873', x + 6, y, 2, 2); } }
    const clouds = [];
    if (!own) for (let i = 0; i < Math.max(4, w / 62); i++) { const long = 54 + Math.floor(hash2(i, 6, seed) * 92), near = hash2(i, 9, seed); clouds.push({ img: paintCloud(long, seed + i * 7, near > .5 ? S.cloud : mix(S.cloud, bands[1], .4), near > .5 ? S.shade : mix(S.shade, bands[1], .4)), x: hash2(i, 5, seed) * (w + 200), y: Math.round((.03 + hash2(i, 4, seed) * .6) * horizon), speed: .7 + near * 1.5, k: phase === 'night' ? .5 : .5 + near * .4 }); }
    return { cover: false, phase, sky, sun, clouds, far, land, key };
  }
  let torch = null;
  function reveal(g, day, o, k) {
    const r = Math.ceil(o.r), n = r * 2, x = Math.round(o.x) - r, y = Math.round(o.y) - r; if (!torch || torch.canvas.osyW < n || torch.canvas.osyD !== g.canvas.osyD) torch = fine.sheet(n, n, g.canvas.osyD)[1];
    const width = torch.canvas.osyW; torch.globalCompositeOperation = 'source-over'; torch.clearRect(0, 0, width, width); torch.drawImage(day, -x, -y);
    const m = torch.createRadialGradient(r, r, 1, r, r, r); m.addColorStop(0, `rgba(0,0,0,${k})`); m.addColorStop(.4, `rgba(0,0,0,${k * .7})`); m.addColorStop(1, 'rgba(0,0,0,0)');
    torch.globalCompositeOperation = 'destination-in'; torch.fillStyle = m; torch.fillRect(0, 0, width, width); g.drawImage(torch.canvas, 0, 0, n, n, x, y, n, n);
  }
  function render(g, L, w, h, { drift = 0, lean = 0, still = true, behind = null, lights = null } = {}) {
    if (L.sky) {
      g.drawImage(L.sky, 0, 0);
      if (!still) for (const [x, y, a] of L.sky.lights) { const k = Math.sin(drift * 1.6 + a); if (k > .3) { g.globalAlpha = (k - .3) * 1.2; disc(g, '#ffffff', x + .5, y + .5, .7); if (k > .6) { g.globalAlpha = (k - .6) * 1.4; disc(g, '#ffffff', x + .5, y + .5, 2, .28); disc(g, '#ffffff', x + .5, y + .5, .28, 2); } } }
      for (const c of L.clouds) { g.globalAlpha = c.k; g.drawImage(c.img, (c.x + drift * c.speed) % (w + 200) - 150, c.y); }
      g.globalAlpha = 1;
      behind?.(g, w, h, drift);
      for (const f of L.far) g.drawImage(f.canvas, -FAR_PAD - lean * FAR_PAD * f.depth * .8, 0);
    }
    if (L.land.back) { const by = -lean * 2, b = L.land.back; g.drawImage(b, by, 0); if (by > 0) g.drawImage(b, 0, 0, by, h, 0, 0, by, h); else if (by < 0) g.drawImage(b, w + by, 0, -by, h, w + by, 0, -by, h); }
    g.drawImage(L.land.canvas, 0, 0);
    for (const d of L.land.decor) if (L.land.shown(d)) { const k = d.soft && !still ? Math.sin(drift * 1.5 + d.x * .05) * .9 + Math.sin(drift * .37 + d.x * .02) * .5 : 0; g.save(); g.translate(d.x, d.y + d.h); if (k) g.transform(1, 0, -k * 1.7 / d.h, 1, 0, 0); g.drawImage(d.look, -2, -d.h - 2); g.restore(); }
    if (!L.cover) { const dark = L.phase === 'night' ? .34 : L.phase === 'dusk' ? .22 : L.key === 'nether' || L.key === 'end' ? .2 : .06; for (const o of [...L.land.glows(), ...(lights || [])]) { const k = (o.power ?? dark) * (still ? 1 : .92 + Math.sin(drift * 5 + o.x) * .08); if (L.land.day && dark > .2) reveal(g, L.land.day, o, Math.min(.9, k * 2.6)); const glow = g.createRadialGradient(o.x, o.y, 1, o.x, o.y, o.r); glow.addColorStop(0, `rgba(${o.color},${k * .8})`); glow.addColorStop(1, `rgba(${o.color},0)`); g.globalCompositeOperation = 'lighter'; g.fillStyle = glow; g.fillRect(o.x - o.r, o.y - o.r, o.r * 2, o.r * 2); g.globalCompositeOperation = 'source-over'; } }
  }

  const clock = () => { const now = new Date(); return now.getHours() + now.getMinutes() / 60; };
  function view(canvas, { id, biome, scale = 2, hour = clock(), low }) {
    const w = Math.ceil(canvas.clientWidth / scale), h = Math.ceil(canvas.clientHeight / scale);
    if (w < 16 || h < 16) return null;
    const g = fine.stage(canvas, w, h, scale);
    const L = compose({ w, h, line: h + 30, key: LOOK[biome] ? biome : 'plains', id, hour, phase: phaseAt(hour), base: '#000000', cover: false, flat: h < 110, low: 30 + (low ?? clamp(Math.round(h * .22), 12, 34)) });
    render(g, L, w, h);
    return { w, h, groundAt: x => L.land.ground(x), sky: { phase: L.phase, biome: L.key, cover: false } };
  }
  const PX = 3, CB = 8;
  function painter(width, height) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(width, height), data = image.data;
    return { set(x, y, c) { if (x < 0 || y < 0 || x >= width || y >= height) return; const i = (y * width + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; }, done() { ctx.putImageData(image, 0, 0); return canvas; } };
  }
  const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const grain = (c, x, y, seed, depth = .16) => { const step = Math.floor(hash2(x, y, seed) * 4) / 3 - .5; return c.map(v => clamp(v * (1 + step * depth), 0, 255)); };
  const DIM = { night: [.52, '#2a3f78', .28], dawn: [.86, '#f0a878', .14], day: [1, '#ffffff', 0], dusk: [.76, '#d97352', .18] };
  function paintCrust(cols, rows, key, baseColor, seed) {
    const p = painter(cols * CB, rows * CB), biome = BIOMES[key], phase = DIM[phaseAt(clock())], light = biome.lit || phase[0], tint = rgb(phase[1]), amount = biome.lit ? 0 : phase[2];
    const base = rgb(baseColor), top = rgb(biome.top), soil = rgb(biome.soil), rock = rgb(biome.rock), bands = biome.bands?.map(rgb), filled = new Set();
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const reach = smooth(clamp((col / cols - .3) / .7, 0, 1));
      const has = !row || filled.has(`${col},${row - 1}`) && hash2(col, row, seed) < (row === 1 ? .15 + reach * (rows > 2 ? .75 : .45) : reach * (1 - row / (rows + .5)));
      if (!has) continue;
      filled.add(`${col},${row}`);
      for (let y = 0; y < CB; y++) for (let x = 0; x < CB; x++) {
        const ax = col * CB + x, ay = row * CB + y;
        let color = bands ? bands[row % bands.length] : row ? row > 1 ? rock : soil : y < 2 || (y < 4 && hash2(ax, 3, seed) > (y - 1) * .33) ? top : soil;
        color = blend(grain(color, ax, ay, seed).map(v => v * light), tint, amount);
        p.set(ax, ay, blend(color, base, [0, .2, .5, .72][row] ?? .8));
      }
    }
    return p.done();
  }
  function crust(canvas, { id, biome, base }) {
    const width = Math.ceil(canvas.clientWidth / PX), height = Math.ceil(canvas.clientHeight / PX);
    if (width < 16 || height < CB) return;
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(paintCrust(Math.ceil(width / CB), Math.ceil(height / CB), biome, base, hashText(id)), 0, 0);
  }
  const turf = (biome, base) => paintCrust(32, 1, biome, base, 7).toDataURL();

  const icons = {};
  function blockIcon(key) {
    if (icons[key]) return icons[key];
    const biome = BIOMES[key], p = painter(16, 16), seed = hashText(key), top = rgb(biome.top), soil = rgb(biome.soil);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = 4 + Math.floor(hash2(x, 1, seed) * 3);
      const color = biome.bands ? rgb(biome.bands[Math.floor(y / 4) % biome.bands.length]) : biome.water && y > 5 ? rgb(biome.water) : y < edge ? top : soil;
      p.set(x, y, grain(color, x, y, seed, .22));
    }
    if (biome.plant === 'cherry') for (let i = 0; i < 9; i++) p.set(Math.floor(hash2(i, 8, seed) * 16), Math.floor(hash2(i, 9, seed) * 5), rgb(biome.leaf));
    return icons[key] = p.done().toDataURL();
  }

  window.osyScene = { fabric, BIOMES, LOOK, toonTile, biomeOf, createScene, blockIcon, view, crust, turf, compose, render, fit, realmBiome, BLOCK: B };
})();
