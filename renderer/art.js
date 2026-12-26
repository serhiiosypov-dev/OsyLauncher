(() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const rgb = c => Array.isArray(c) ? c : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const hex = c => Array.isArray(c) ? '#' + c.slice(0, 3).map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('') : c;
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
  const lum = c => { const [r, g, b] = rgb(c); return (r * .299 + g * .587 + b * .114) / 255; };
  function toHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    if (!d) return [0, 0, l];
    const s = l > .5 ? d / (2 - max - min) : d / (max + min);
    return [(max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, s, l];
  }
  function fromHsl(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
    const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
    return [f(0), f(8), f(4)];
  }
  const swing = (h, by) => { let d = 260 - h; d = ((d + 540) % 360) - 180; return h + clamp(d, -by, by); };
  const inks = new Map(), tones = new Map();
  function ink(c) {
    const key = hex(c);
    if (!inks.has(key)) {
      if (inks.size > 6000) inks.clear();
      const v = rgb(key), [h, s, l] = toHsl(v), pale = Math.max(...v) - Math.min(...v) < 16;
      inks.set(key, hex(s < .09 || pale ? fromHsl(250, .16, l * .3 + .02) : fromHsl(swing(h, 16), Math.min(.92, s * 1.05 + .14), Math.min(.27, l * .36 + .02))));
    }
    return inks.get(key);
  }
  function tone(c, k) {
    const key = hex(c) + k;
    if (!tones.has(key)) {
      if (tones.size > 6000) tones.clear();
      const [h, s, l] = toHsl(rgb(c));
      tones.set(key, hex(k < 0 ? fromHsl(s < .05 ? h : swing(h, -k * 26), s < .05 ? s : Math.min(1, s * (1 - k * .16)), l * (1 + k * .62)) : fromHsl(s < .05 ? h : h - clamp(((h - 55 + 540) % 360) - 180, -k * 16, k * 16), s, l + (1 - l) * k * .62)));
    }
    return tones.get(key);
  }

  function sheet(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; return [c, g]; }
  function pixels(rows, colors) {
    const [c, g] = sheet(Math.max(...rows.map(r => r.length)), rows.length);
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const color = colors[row[x]]; if (color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); } } });
    return c;
  }
  function box(w, h, color, { round = 0, shine = .3, shade = .24, marks = [], side = 0, base = 0 } = {}) {
    const [c, g] = sheet(w, h), fill = (col, x, y, ww, hh) => { g.fillStyle = hex(col); g.fillRect(x, y, ww, hh); };
    fill(color, 0, 0, w, h);
    for (const [x, y, mw, mh, col] of marks) fill(col, x, y, mw, mh);
    const veil = (k, x, y, ww, hh) => { g.globalCompositeOperation = 'source-atop'; g.fillStyle = k > 0 ? `rgba(255,246,214,${k})` : `rgba(34,10,64,${-k})`; g.fillRect(x, y, ww, hh); g.globalCompositeOperation = 'source-over'; };
    if (shine) { veil(shine, 0, 0, w - side, 1); veil(shine * .55, 0, 1, 1, h - 2); }
    if (side) { veil(-shade, w - side, 0, side, h); veil(shine * .4, w - side, 0, side, 1); }
    else if (shade) veil(-shade, w - Math.max(1, Math.round(w * .16)), 1, Math.max(1, Math.round(w * .16)), h - 1);
    if (shade) veil(-shade * .8, 0, h - 1, w, 1);
    if (base) veil(-shade, 0, h - base, w, base);
    for (let i = 0; i < round; i++) { const n = round - i; g.clearRect(0, i, n, 1); g.clearRect(w - n, i, n, 1); g.clearRect(0, h - 1 - i, n, 1); g.clearRect(w - n, h - 1 - i, n, 1); }
    return c;
  }
  function flip(img) { const [c, g] = sheet(img.width, img.height); g.translate(img.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0); return c; }

  const PAD = 2;
  function part(img, px = img.width / 2, py = img.height / 2, { line = true, color = null } = {}) {
    const w = img.width + PAD * 2, h = img.height + PAD * 2, [fill, g] = sheet(w, h); g.drawImage(img, PAD, PAD);
    const p = { fill, w, h, px: px + PAD, py: py + PAD, line, dark: null, whole: fill, tints: {} };
    if (!line) return p;
    const [dark, d] = sheet(w, h), data = g.getImageData(0, 0, w, h), a = data.data;
    for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 40) { a[i + 3] = 0; continue; } const c = rgb(color || ink([a[i], a[i + 1], a[i + 2]])); a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; a[i + 3] = 255; }
    d.putImageData(data, 0, 0); p.dark = dark;
    const [whole, t] = sheet(w, h);
    for (const [x, y] of AROUND) t.drawImage(dark, x, y);
    t.drawImage(fill, 0, 0); p.whole = whole;
    return p;
  }
  const AROUND = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  function dyed(p, color, k) {
    const key = color + k;
    if (!p.tints[key]) {
      const over = img => { if (!img) return img; const [c, g] = sheet(img.width, img.height); g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = k; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c; };
      p.tints[key] = { ...p, fill: over(p.fill), whole: over(p.whole), dark: over(p.dark), tints: {} };
    }
    return p.tints[key];
  }

  function pen(g) {
    let a = 1, b = 0, c = 0, d = 1, e = 0, f = 0, wash = null;
    const kept = [];
    function join(x, y, turn, sx, sy) {
      const cos = turn ? Math.cos(turn) : 1, sin = turn ? Math.sin(turn) : 0, na = cos * sx, nb = sin * sx, nc = -sin * sy, nd = cos * sy;
      return [a * na + c * nb, b * na + d * nb, a * nc + c * nd, b * nc + d * nd, a * x + c * y + e, b * x + d * y + f];
    }
    return {
      g,
      group(x, y, turn, sx, sy, draw) { kept.push([a, b, c, d, e, f]); [a, b, c, d, e, f] = join(x, y, turn || 0, sx ?? 1, sy ?? 1); draw(); [a, b, c, d, e, f] = kept.pop(); },
      put(p, x, y, turn = 0, sx = 1, sy = 1) {
        if (!p) return;
        if (wash) p = dyed(p, wash[0], wash[1]);
        if (g.osyFine) {
          return g.osyPut(p.whole, join(x, y, turn, sx, sy), p.px, p.py);
        }
        const [ma, mb, mc, md, me, mf] = join(x, y, Math.abs(turn) < .035 ? 0 : turn, sx, sy), tx = Math.round(me), ty = Math.round(mf);
        if (Math.abs(mb) + Math.abs(mc) < .04 && Math.abs(Math.abs(ma) - 1) < .03 && Math.abs(Math.abs(md) - 1) < .03) {
          g.setTransform(Math.sign(ma), 0, 0, Math.sign(md), tx, ty); g.drawImage(p.whole, -Math.round(p.px), -Math.round(p.py));
        } else {
          if (p.dark) for (const [ox, oy] of AROUND) { g.setTransform(ma, mb, mc, md, tx + ox, ty + oy); g.drawImage(p.dark, -p.px, -p.py); }
          g.setTransform(ma, mb, mc, md, tx, ty); g.drawImage(p.fill, -p.px, -p.py);
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
      },
      spot: (x, y) => [a * x + c * y + e, b * x + d * y + f],
      dab(color, x, y, w, h) { g.setTransform(a, b, c, d, e, f); g.fillStyle = color; g.fillRect(x, y, w, h); g.setTransform(1, 0, 0, 1, 0, 0); },
      wash(color, k, draw) { const was = wash; wash = k ? [color, k] : null; draw(); wash = was; },
      get still() { return !b && !c && Math.abs(a) === 1 && d === 1; },
    };
  }

  function disc(g, color, x, y, rx, ry = rx) { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, 6.2832); g.fill(); }
  function pill(g, color, x, y, w, h, r = Math.min(w, h) / 2) { if (w <= 0 || h <= 0) return; g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); g.fill(); }
  function stroke(g, color, pts, w = 1) { g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
  function flame(g, color, x, y, tall, k, wide, grow = 0) {
    const n = tall.length - 1, mid = n / 2, pts = tall.map((h, i) => [(i - mid) * wide / mid, h * k]); g.fillStyle = color; g.beginPath(); g.moveTo(x - wide - .5 - grow, y + grow);
    pts.forEach(([px, h], i) => { const [nx, nh] = pts[i + 1] || [wide + .5, 0]; g.quadraticCurveTo(x + px + Math.sign(px) * grow, y - h - grow, x + (px + nx) / 2 + Math.sign(px) * grow, y - (h + nh) / 2 - grow); });
    g.lineTo(x + wide + .5 + grow, y + grow); g.closePath(); g.fill();
  }

  const ease = t => t * t * (3 - 2 * t);
  const pop = t => t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
  function spring(value = 0, stiff = 160, damp = 14) {
    return { x: value, v: 0, to: value, step(dt, to = this.to) { this.to = to; let left = Math.min(dt, .1); while (left > 0) { const h = Math.min(left, 1 / 90); this.v += ((to - this.x) * stiff - this.v * damp) * h; this.x += this.v * h; left -= h; } return this.x; }, kick(v) { this.v += v; return this; }, set(x) { this.x = this.to = x; this.v = 0; return this; } };
  }
  function blink(now, seed = 0) {
    const cycle = 3400 + (seed * 977) % 2600, t = (now + seed * 1531) % cycle, twice = (Math.floor((now + seed * 1531) / cycle) + seed) % 4 === 0;
    return t < 130 || (twice && t > 230 && t < 350) ? 1 : 0;
  }

  const rand = (a, b) => a + Math.random() * (b - a), pick = list => list[Math.floor(Math.random() * list.length)];
  const SHAPES = {
    heart: [['r.r', 'rrr', '.r.'], ['rr.rr', 'rwrrr', 'rrrrr', '.rrr.', '..r..']],
    note: [['.bb', '.b.', 'bb.', 'bb.'], ['..bbb', '..b.b', '..b.b', 'bbbbb', 'bb.bb']],
    star: [['.y.', 'ywy', '.y.'], ['..y..', '.yyy.', 'yywyy', '.yyy.', '.y.y.']],
    drop: [['.b', 'bw', 'bb'], ['..b.', '.bb.', 'bwbb', 'bbbb', '.bb.']],
    feather: [['..w', '.ww', 'wg.'], ['...ww', '.www.', 'www..', 'g....']],
    leaf: [['.g', 'gg'], ['.gg', 'ggg', 'gg.']],
    puff: [['.ww.', 'wwww', 'wwgw', '.gg.'], ['.wwww.', 'wwwwww', 'wwwwgw', 'wwwggg', '.gggg.']],
    zed: [['www', '.w.', 'www'], ['wwww', '..w.', '.w..', 'wwww']],
  };
  const PAINT = { r: '#ff5d73', w: '#ffffff', b: '#4a4f7a', y: '#ffd84a', g: '#b9c3cf' };
  const shapes = {};
  function shape(name, big, color) {
    const key = name + big + (color || '');
    return shapes[key] ||= part(pixels(SHAPES[name][big ? 1 : 0], { ...PAINT, ...(name === 'drop' ? { b: '#6cc4ff' } : {}), ...(color ? { [{ heart: 'r', note: 'b', star: 'y', drop: 'b', feather: 'w', leaf: 'g', puff: 'w', zed: 'w' }[name]]: color } : {}) }), undefined, undefined, { line: name !== 'puff' });
  }
  function sparks(limit = 420) {
    const list = [], add = o => { if (list.length < limit) list.push({ x: 0, y: 0, vx: 0, vy: 0, life: 1, grav: 0, drag: .5, size: 1, turn: 0, spin: 0, ...o, max: o.life || 1, t: 0 }); };
    return {
      list, add,
      burst(x, y, colors, n = 10, speed = 40, life = .9, grav = 60) { for (let i = 0; i < n; i++) { const a = rand(0, 6.283), s = rand(speed * .3, speed); add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * .3, life: rand(life * .6, life), color: pick(colors), grav, size: Math.random() < .25 ? 2 : 1 }); } },
      dust(x, y, n = 3, dir = 0, color = '') { for (let i = 0; i < n; i++) { const side = dir || (i % 2 ? 1 : -1); add({ shape: 'puff', color, x: x + side * rand(1, 5), y: y - rand(0, 2), vx: side * rand(8, 26), vy: -rand(3, 12), life: rand(.28, .55), drag: .05, shrink: true, big: Math.random() < .35 }); } },
      hearts(x, y, n = 3) { for (let i = 0; i < n; i++) add({ shape: 'heart', big: i === 0, x: x + rand(-6, 6), y: y - i * 3, vx: rand(-5, 5), vy: -rand(12, 20), life: rand(1, 1.5), sway: rand(0, 6) }); },
      notes(x, y, n = 2) { for (let i = 0; i < n; i++) add({ shape: 'note', big: i % 2 === 0, color: pick(['#ff8fd1', '#4cc3ff', '#ffc83d', '#7be07b']), x: x + rand(-5, 5), y: y - i * 4, vx: rand(-7, 7), vy: -rand(12, 20), life: rand(1, 1.6), sway: rand(0, 6) }); },
      one(name, x, y, o = {}) { add({ shape: name, x, y, vx: 0, vy: -14, life: 1, sway: rand(0, 6), ...o }); },
      chip(img, sx, sy, n, x, y, vx, vy, k = 1) { add({ img, sx, sy, n, k, x, y, vx, vy, life: rand(.7, 1.4), grav: 420, drag: .7, bounce: true }); },
      step(dt, ground) {
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i]; p.t += dt; p.life -= dt;
          if (p.life <= 0) { list.splice(i, 1); continue; }
          p.vy += p.grav * dt; const k = Math.pow(p.drag, dt); p.vx *= k; if (!p.grav) p.vy *= k;
          p.x += p.vx * dt + (p.sway !== undefined ? Math.sin(p.t * 5 + p.sway) * 9 * dt : 0); p.y += p.vy * dt; p.turn += p.spin * dt;
          if (p.bounce && ground) { const g = ground(p.x) - (p.n || p.size) * (p.k || 1); if (p.y > g) { p.y = g; p.vy *= -.35; p.vx *= .6; } }
        }
      },
      draw(g) {
        const at = pen(g);
        for (const p of list) {
          const k = p.life / p.max, { x, y } = p;
          if (p.swish) { g.fillStyle = '#ffffff'; for (let i = 0; i < 9; i++) { const a = -1.25 + i * .28, on = clamp(k * 1.6 - Math.abs(i / 8 - (1 - k)) * 1.2, 0, 1); if (on < .06) continue; g.globalAlpha = on * .85; disc(g, '#ffffff', x + p.swish * Math.cos(a) * 15 + 1, y + Math.sin(a) * 14 + 1, i > 1 && i < 7 ? 1.9 : 1.2); } continue; }
          if (p.img) { g.globalAlpha = Math.min(1, k * 4); g.drawImage(p.img, p.sx, p.sy, p.n, p.n, x, y, p.n * p.k, p.n * p.k); }
          else if (p.shape) { g.globalAlpha = Math.min(1, k * 2.6); const s = p.shrink ? Math.max(.4, Math.min(1, k * 1.5)) : p.t < .12 ? pop(p.t / .12) : 1; at.put(shape(p.shape, p.big, p.color), x, y, p.turn, s, s); }
          else { g.globalAlpha = Math.min(1, k * 1.8); disc(g, p.color, x + p.size / 2, y + p.size / 2, .25 + p.size * .5); }
        }
        g.globalAlpha = 1;
      },
      clear() { list.length = 0; },
    };
  }

  const INK = { k: '#2a2540', r: '#f0455c', R: '#b3213f', p: '#ff9db0', y: '#ffd84a', o: '#f08a2c', O: '#b35a14', b: '#3f7fe0', B: '#7cc4ff', g: '#4fae4a', G: '#2f7a3a', w: '#ffffff', s: '#b9c3cf', S: '#7d8797', d: '#8a5a30', D: '#5c3a1e', c: '#46c9c4', C: '#1f8f96', v: '#9a5fd0', e: '#f2dfb4' };
  const ICONS = {
    heart: ['.........', '.rr...rr.', 'rprr.rrrr', 'rprrrrrrr', 'rrrrrrrrr', '.rrrrrrR.', '..rrrrR..', '...rrR...', '....R....'],
    broken: ['.........', '.rr...rr.', 'rrr.r.rrr', 'rrrr.rrrr', 'rrr.rrrrr', '.rrr.rrR.', '..r.rrR..', '...r.R...', '....R....'],
    bang: ['...rrr...', '...rrr...', '...rrr...', '...rrr...', '....r....', '....r....', '.........', '...rr....', '...rr....'],
    ask: ['..bbbb...', '.bb..bb..', '.bb..bb..', '.....bb..', '....bb...', '...bb....', '.........', '...bb....', '...bb....'],
    note: ['....vvvv.', '....vvvv.', '....v..v.', '....v..v.', '....v..v.', '..vvv.vvv', '.vvvvvvvv', '.vvv..vvv', '..v....v.'],
    dots: ['.........', '.........', '.........', '.kk.kk.kk', '.kk.kk.kk', '.........', '.........', '.........', '.........'],
    zed: ['bbbbb....', '...bb....', '..bb.....', '.bb......', 'bbbbb.BBB', '.......B.', '......B..', '......BBB', '.........'],
    anger: ['..rr..r..', '...r.rr..', 'rr.r.r..r', '.rrr.rrrr', '.........', 'rrrr.rrr.', 'r..r.r.rr', '..rr.r...', '..r..rr..'],
    sweat: ['....B....', '...BB....', '...BBb...', '..BwBBb..', '..BwBBb..', '.BBBBBBb.', '.BBBBBBb.', '..BBBBb..', '...bbb...'],
    star: ['....y....', '....y....', '...yyy...', 'yyyywyyyy', '.yywwyyo.', '..yyyyo..', '..yyyyo..', '.yyo.yyo.', '.yo...yo.'],
    diamond: ['.........', '..ccccc..', '.cBBBccC.', 'cBwBcccCC', 'cBBccccCC', '.cccccCC.', '..cccCC..', '...cCC...', '....C....'],
    pickaxe: ['..SSSS...', '.SssssS..', '....ddsS.', '...dDdsS.', '..dD..sS.', '.dD...sS.', 'dD.....S.', 'D........', '.........'],
    sword: ['.......cc', '......cCc', '.....cCc.', '....cCc..', '.D.cCc...', '.DDCc....', '..DD.....', '.d.DD....', 'dd.......'],
    fish: ['.........', '...oooo..', 'o.oeoooo.', 'oooooookO', 'oOooooooO', 'o.OooooO.', '...OOOO..', '.........', '.........'],
    meat: ['....ooo..', '...ooOoo.', '..oOoooo.', '..ooooOo.', '..OooooO.', '...OOOO..', '..ee.....', '.eee.....', '.ee......'],
    apple: ['....d....', '...dgG...', '.rrdrrr..', 'rprrrrrR.', 'rprrrrrR.', 'rrrrrrrR.', 'rrrrrrRR.', '.rrrrRR..', '..RR.R...'],
    cake: ['....r....', '...rrr...', 'wwwwwwwww', 'wewwewwew', 'eeeeeeeee', 'dedeedede', 'ddddddddd', 'DDDDDDDDD', '.........'],
    bone: ['.........', '.ww....ww', 'wwww..www', '.www.wwss', '..wwwwws.', '.wwwws...', 'wws.wws..', 'ww...ws..', '.........'],
    fire: ['....r....', '...rr....', '...ror...', '.r.roor..', '.rroyoor.', 'rroyyyor.', 'royywyyor', '.royyyor.', '..rrrrr..'],
    house: ['....r....', '...rrr...', '..rrrrr..', '.rrrrrrr.', 'rrrrrrrrr', '.eeeeeee.', '.eBBedde.', '.eBBeDde.', '.eeeeDde.'],
    creeper: ['ggGgggGgg', 'gggggggGg', 'gkkgggkkg', 'gkkgggkkg', 'GgggkgggG', 'ggGkkkggg', 'gggkkkgGg', 'gGgk.kggg', 'gggggGggg'],
    skull: ['.wwwwwww.', 'wwwwwwwws', 'wkkwwwkks', 'wkkwwwkks', 'wwwwkwwws', '.wwkkwws.', '..wwwwws.', '..wkwkws.', '..wkwks..'],
    sun: ['y...y...y', '.y.....y.', '...yyy...', '..ywyyo..', 'y.yyyyo.y', '..yyyoo..', '...ooo...', '.y.....y.', 'y...y...y'],
    rain: ['...sss...', '.ssswsss.', 'sswwwwsss', 'SssssssSS', '.........', '.b..b..b.', 'b..b..b..', '.........', '..b..b..b'],
    snow: ['....B....', '.B..B..B.', '..B.B.B..', '...BwB...', 'BBBwwwBBB', '...BwB...', '..B.B.B..', '.B..B..B.', '....B....'],
    gift: ['..y...y..', '.y.y.y.y.', '..yyyyy..', 'rrrryrrrr', 'RRRRyRRRR', 'rrrryrrrr', 'rrrryrrrr', 'rrrryrrrr', 'RRRRyRRRR'],
    flower: ['...rrr...', '..rprrr..', '.rryyrr..', '.rryyrr..', '..rrrr.G.', '...g..Gg.', '.g.g.Gg..', '.gggGg...', '...gg....'],
    check: ['.........', '.......gg', '......ggG', '.....ggG.', 'gg..ggG..', 'ggGggG...', '.gggG....', '..gG.....', '.........'],
    no: ['rr.....rr', 'rrr...rrr', '.rrr.rrr.', '..rrrrr..', '...rrr...', '..rrrrr..', '.rrr.rrr.', 'rrr...rrr', 'rr.....rr'],
    haha: ['.........', '..yyyyy..', '.yyyyyyy.', 'ykkyyykky', 'yyyyyyyyo', 'yrrrrrrro', '.yrppprO.', '..yrrrO..', '...ooo...'],
    plus: ['.........', '...ggg...', '...gwg...', '.ggggggg.', '.gwwwwwg.', '.ggggggg.', '...gwg...', '...ggg...', '.........'],
    boot: ['..ddd....', '..dedD...', '..dddD...', '..dddD...', '..ddddd..', '..dddddd.', '.kkkkkkkk', '.........', '.........'],
    snowman: ['...kkk...', '..kkkkk..', '...www...', '..wkwkw..', '..wwoow..', '.rrrrrrr.', '.wwwkwws.', '.wwwkwws.', '..wwwws..'],
  };
  const icons = {};
  const icon = name => icons[name] ||= pixels(ICONS[name] || ICONS.ask, INK);
  function bubble(g, x, y, name, { k = 1, kind = 'say', wide = 0 } = {}) {
    if (k <= .02) return;
    const s = pop(clamp(k, 0, 1)), w = 15 + wide, h = 15, cx = x, by = y - 4;
    g.save(); g.translate(cx, y); g.scale(s, s); g.translate(-cx, -y);
    const L = cx - w / 2, T = by - h, line = '#2a2540', paper = '#ffffff', tail = (color, r) => { g.fillStyle = color; g.beginPath(); g.moveTo(cx - 2.6 - r, by - .5); g.lineTo(cx + 1.6 + r, by - .5); g.lineTo(cx - .4, by + 2.6 + r * 1.4); g.closePath(); g.fill(); };
    pill(g, line, L - 1, T - 1, w + 2, h + 2, 4.6); if (kind === 'think') { disc(g, line, cx, by + 2.4, 2.1); disc(g, line, cx - .4, by + 5, 1.1); } else tail(line, 1);
    if (kind === 'shout') { stroke(g, line, [[L - 2.2, T + 4], [L - 2.2, T + 7]]); stroke(g, line, [[L + w + 2.2, T + 6], [L + w + 2.2, T + 9]]); stroke(g, line, [[L + 4, T - 2.4], [L + 7, T - 2.4]]); }
    pill(g, '#d5dcea', L, T, w, h, 3.8); pill(g, paper, L, T, w - .8, h - 1, 3.6);
    if (kind === 'think') disc(g, paper, cx, by + 2.2, 1.2); else tail(paper, 0);
    const list = Array.isArray(name) ? name : [name];
    list.forEach((n, i) => g.drawImage(icon(n), L + 3 + i * 11, T + 3));
    g.restore();
  }

  const AMBIENT = { night: ['#141c4e', .46], dawn: ['#ff9a6a', .12], dusk: ['#8a2f5e', .24], day: null };
  const HOME = { nether: ['#7a1a10', .16], end: ['#2c1a4a', .26] };
  const veils = new WeakMap();
  function dusk(g, sky, extra = null, lights = null) {
    const list = [sky && (HOME[sky.biome] || AMBIENT[sky.phase]), extra].filter(Boolean), w = g.canvas.osyW ?? g.canvas.width, h = g.canvas.osyH ?? g.canvas.height; if (!list.length) return;
    const fill = to => { for (const [color, k] of list) { to.globalAlpha = k; to.fillStyle = color; to.fillRect(0, 0, w, h); } to.globalAlpha = 1; };
    if (lights?.length) {
      let v = veils.get(g.canvas); if (!v || v.canvas.width !== w || v.canvas.height !== h) { veils.set(g.canvas, v = sheet(w, h)[1]); v.canvas.osyRaw = true; }
      v.globalCompositeOperation = 'source-over'; v.clearRect(0, 0, w, h); fill(v); v.globalCompositeOperation = 'destination-out';
      for (const o of lights) { const r = o.wide ?? o.r * 1.3, k = o.k ?? .8, hole = v.createRadialGradient(o.x, o.y, 1, o.x, o.y, r); hole.addColorStop(0, `rgba(0,0,0,${k})`); hole.addColorStop(.45, `rgba(0,0,0,${k * .75})`); hole.addColorStop(1, 'rgba(0,0,0,0)'); v.fillStyle = hole; v.fillRect(o.x - r, o.y - r, r * 2, r * 2); }
      g.globalCompositeOperation = 'source-atop'; g.drawImage(v.canvas, 0, 0);
    } else { g.globalCompositeOperation = 'source-atop'; fill(g); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  function warm(g, x, y, r, color = '255,170,80', k = .5) {
    const glow = g.createRadialGradient(x, y, 1, x, y, r); glow.addColorStop(0, `rgba(${color},${k})`); glow.addColorStop(1, `rgba(${color},0)`);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over';
  }
  function shadow(g, x, y, w, up = 0) {
    const k = Math.max(0, 1 - up / 46), ww = w * (.55 + .45 * k); if (k <= 0 || ww < 2) return;
    disc(g, `rgba(20,8,40,${(.2 * k).toFixed(3)})`, x, y + .9, ww / 2, 1.5); disc(g, `rgba(20,8,40,${(.2 * k).toFixed(3)})`, x, y + .8, ww * .4, 1);
  }

  window.osyArt = { clamp, rand, pick, rgb, hex, mix, lum, ink, tone, toHsl, fromHsl, sheet, pixels, box, flip, part, dyed, pen, ease, pop, spring, blink, sparks, shape, icon, ICONS, bubble, dusk, warm, shadow, disc, pill, stroke, flame };
})();
