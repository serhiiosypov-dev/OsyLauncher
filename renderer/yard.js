// Двор на главной. Поверх пейзажа живут курица, овца и кот, лепятся снеговики, стоит ёлка
// с игрушками и подарком, можно поставить блоки. Ночью приходят зомби и криперы, в небе —
// салют, падающие звёзды и погода. Всё рисуется на одном холсте в пикселях пейзажа.
(() => {
  const KEY = 'osy-yard-v1';
  const t = (text, vars) => window.osyT ? window.osyT(text, vars) : text;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const hash2 = (x, y, seed) => { let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const sound = (name, arg) => { if (document.hasFocus()) window.osySound?.play(name, arg); };
  const FIRE = ['#ff5a4f', '#ffc83d', '#5fd36a', '#4cc3ff', '#c77dff', '#ffffff', '#ff8fd1'];

  // ---------- блоки ----------
  const BLOCKS = [
    ['planks', 'Доски'], ['cobble', 'Булыжник'], ['bricks', 'Кирпичи'], ['glass', 'Стекло'],
    ['log', 'Бревно'], ['leaves', 'Листва'], ['lantern', 'Фонарь'], ['wool', 'Шерсть'],
  ];
  const blockArt = [];
  function makeBlocks() {
    if (blockArt.length) return;
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    BLOCKS.forEach(([id], k) => {
      const c = document.createElement('canvas'); c.width = c.height = 8;
      const g = c.getContext('2d'), img = g.createImageData(8, 8), d = img.data;
      const put = (x, y, hex, a = 255, vary = .14) => { const v = rgb(hex), s = 1 + (Math.floor(hash2(x, y, k * 31 + 7) * 4) / 3 - .5) * vary, i = (y * 8 + x) * 4; d[i] = clamp(v[0] * s, 0, 255); d[i + 1] = clamp(v[1] * s, 0, 255); d[i + 2] = clamp(v[2] * s, 0, 255); d[i + 3] = a; };
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        if (id === 'planks') put(x, y, y % 4 === 3 || (x + (y >> 2) * 3) % 8 === 7 ? '#7a5a32' : '#b48a52');
        else if (id === 'cobble') { const n = hash2(x >> 1, y >> 1, 5); put(x, y, n < .3 ? '#5d5f63' : n > .75 ? '#9b9da1' : '#7e8084', 255, .2); }
        else if (id === 'bricks') put(x, y, y % 4 === 3 || (x + (y >> 2) % 2 * 4) % 8 === 7 ? '#c9beb2' : '#9c4a3a', 255, .1);
        else if (id === 'glass') { const edge = x === 0 || y === 0 || x === 7 || y === 7; put(x, y, edge ? '#d6eef5' : x === y + 2 || x === y + 3 ? '#ffffff' : '#bfe3ee', edge ? 255 : x === y + 2 || x === y + 3 ? 170 : 60, 0); }
        else if (id === 'log') put(x, y, x % 3 === 0 || hash2(x, y >> 1, 9) > .8 ? '#4d3a22' : '#6e5232', 255, .12);
        else if (id === 'leaves') { if (hash2(x, y, 11) > .16) put(x, y, hash2(x, y, 12) > .6 ? '#3f7d33' : '#2f6326', 255, .25); }
        else if (id === 'lantern') { const frame = x < 2 || x > 5 || y < 1 || y > 6; put(x, y, y === 0 ? '#3a3c40' : frame ? (x === 0 || x === 7 ? '#00000000' : '#45474c') : y % 2 ? '#ffd36a' : '#ffb13b', (x === 0 || x === 7) && y < 7 ? 0 : 255, .05); }
        else put(x, y, hash2(x, y, 13) > .82 ? '#b83a34' : '#d8473f', 255, .12);
      }
      g.putImageData(img, 0, 0); blockArt[k] = c;
    });
  }

  // ---------- ёлочные игрушки ----------
  const TOYS = [['red', 'Красный шар'], ['gold', 'Золотой шар'], ['blue', 'Синий шар'], ['bell', 'Колокольчик'], ['candy', 'Леденец'], ['icicle', 'Сосулька'], ['star', 'Звёздочка'], ['ginger', 'Пряник'], ['silver', 'Серебряный шар']];
  const START_TOYS = 3;
  function drawToy(fill, k, x, y) {
    const id = TOYS[k]?.[0] || 'red';
    const ball = color => { fill('#b9a46a', x, y - 2, 1, 1); fill(color, x - 1, y - 1, 3, 3); fill('rgba(255,255,255,.85)', x - 1, y - 1, 1, 1); };
    if (id === 'red') ball('#d8403a'); else if (id === 'gold') ball('#e9b949'); else if (id === 'blue') ball('#3f86d8'); else if (id === 'silver') ball('#c9d2dc');
    else if (id === 'bell') { fill('#e9b949', x - 1, y - 1, 3, 2); fill('#e9b949', x - 2, y + 1, 5, 1); fill('#8a6a20', x, y + 2, 1, 1); }
    else if (id === 'candy') { for (let i = 0; i < 4; i++) fill(i % 2 ? '#ffffff' : '#d8403a', x, y - 1 + i, 1, 1); fill('#d8403a', x + 1, y - 2, 1, 1); fill('#ffffff', x + 2, y - 1, 1, 1); }
    else if (id === 'icicle') { fill('#cfefff', x, y - 1, 1, 4); fill('#a8dcf5', x - 1, y - 1, 1, 2); fill('#ffffff', x + 1, y - 1, 1, 1); }
    else if (id === 'star') { fill('#ffd84a', x - 1, y, 3, 1); fill('#ffd84a', x, y - 1, 1, 3); }
    else { fill('#b86a32', x, y - 2, 1, 1); fill('#b86a32', x - 1, y - 1, 3, 2); fill('#b86a32', x - 1, y + 1, 1, 1); fill('#b86a32', x + 1, y + 1, 1, 1); fill('#ffffff', x, y - 1, 1, 1); }
  }

  // ---------- сохранение ----------
  function normalize(s) {
    const out = { snow: [], blocks: [], toys: [], lights: !!s?.lights, gift: typeof s?.gift === 'string' ? s.gift : '', gifts: Number(s?.gifts) || 0, kinds: clamp(Number(s?.kinds) || START_TOYS, START_TOYS, TOYS.length), stars: Number(s?.stars) || 0, mobs: Number(s?.mobs) || 0, weather: ['auto', 'clear', 'rain', 'storm'].includes(s?.weather) ? s.weather : 'auto', snowman: !!s?.snowman, placed: Number(s?.placed) || 0, shorn: 0 };
    const ids = new Set();
    for (const p of Array.isArray(s?.snow) ? s.snow.slice(0, 9) : []) {
      if (!p || !/^\w{1,12}$/.test(p.id || '') || ids.has(p.id)) continue;
      ids.add(p.id); out.snow.push({ id: p.id, x: clamp(Number(p.x) || .5, .02, .98), r: clamp(Number(p.r) || 4, 2.5, 10), on: typeof p.on === 'string' ? p.on : null });
    }
    // Ком может лежать только на существующем коме, и на одном коме — только один.
    const taken = new Set();
    for (const p of out.snow) if (p.on && (!ids.has(p.on) || p.on === p.id || taken.has(p.on))) p.on = null; else if (p.on) taken.add(p.on);
    const seen = new Set();
    for (const b of Array.isArray(s?.blocks) ? s.blocks.slice(0, 150) : []) {
      if (!Array.isArray(b)) continue;
      const c = Math.round(b[0]), l = Math.round(b[1]), k = Math.round(b[2]);
      if (!(c >= 0 && c < 400 && l >= 0 && l < 8 && k >= 0 && k < BLOCKS.length) || seen.has(c * 16 + l)) continue;
      seen.add(c * 16 + l); out.blocks.push([c, l, k]);
    }
    for (const toy of Array.isArray(s?.toys) ? s.toys.slice(0, 40) : []) {
      if (!Array.isArray(toy)) continue;
      const dx = Math.round(toy[0]), dy = Math.round(toy[1]), k = Math.round(toy[2]);
      if (Math.abs(dx) <= 14 && dy <= -6 && dy >= -42 && k >= 0 && k < TOYS.length) out.toys.push([dx, dy, k]);
    }
    return out;
  }
  const load = () => { try { return normalize(JSON.parse(localStorage.getItem(KEY)) || {}); } catch { return normalize({}); } };

  // ---------- двор ----------
  // live: настоящий двор на главной; иначе — картинка двора друга в профиле (без зверей и мобов).
  function create(host, scene, opts = {}) {
    const live = opts.live !== false;
    makeBlocks();
    const canvas = document.createElement('canvas');
    canvas.className = 'yard-canvas'; canvas.setAttribute('aria-hidden', 'true');
    if (opts.before) host.insertBefore(canvas, opts.before); else host.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    let S = 3, U = 8, W = 0, H = 0;
    let data = live ? load() : normalize({}), treeShown = false;
    const fill = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

    function measure() {
      const w = host.clientWidth, h = host.clientHeight; if (w < 40 || h < 40) return false;
      const g = scene.grid?.() || { px: 3, unit: 8 };
      S = g.px; U = g.unit;
      const cw = Math.ceil(w / S), ch = Math.ceil(h / S);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; canvas.style.width = `${cw * S}px`; canvas.style.height = `${ch * S}px`; }
      W = w / S; H = h / S; return true;
    }
    const ground = x => scene.groundAt(clamp(x, 0, W - 1) * S) / S;
    const sky = () => scene.sky?.() || null;
    let saveTimer = 0;
    function save() {
      if (!live) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} opts.onChange?.(); }, 300);
    }

    // ---------- ёлка ----------
    const TREE_H = 34;
    const treeX = () => Math.round(W * .84);
    const treeShape = r => r < 0 || r >= TREE_H ? 0 : Math.max(1, Math.round((13 - Math.floor(r / 9) * 3) * (1 - (r % 9) / 9 * .55)));
    const lightSpots = [];
    for (let r = 2; r < TREE_H - 2; r += 3) { const hw = treeShape(r); for (const dx of [-hw + 1, hw - 2, ((r * 5) % Math.max(1, hw * 2 - 2)) - hw + 1]) lightSpots.push([dx, -6 - r, lightSpots.length]); }
    function drawTree(now, snowy) {
      const x = treeX(), g = Math.round(ground(x));
      fill('#5b3d22', x - 2, g - 5, 4, 5); fill('#3f2a16', x + 1, g - 5, 1, 5);
      for (let r = 0; r < TREE_H; r++) {
        const hw = treeShape(r), y = g - 6 - r;
        fill('#24572f', x - hw, y, hw * 2, 1);
        fill('#347a3d', x - hw, y, Math.max(1, Math.round(hw * .55)), 1);
        if (r % 9 === 0) { fill(snowy ? '#eef4f7' : '#1d4626', x - hw, y, 2, 1); fill(snowy ? '#eef4f7' : '#1d4626', x + hw - 2, y, 2, 1); }
      }
      const top = g - 6 - TREE_H;
      fill('#ffd84a', x - 1, top - 4, 2, 5); fill('#ffd84a', x - 3, top - 2, 6, 1); fill('#fff2a8', x - 1, top - 2, 1, 1);
      if (data.lights) for (const [dx, dy, i] of lightSpots) { const on = live ? Math.floor(now / 420 + i * 1.7) % 3 !== 0 : i % 3; fill(on ? FIRE[i % 5] : '#1d3b22', x + dx, g + dy, 1, 1); }
      for (const [dx, dy, k] of data.toys) drawToy(fill, k, x + dx, g + dy);
      if (live && data.gift !== dayKey()) {
        const box = new Date().getDate() % 2 ? ['#d8403a', '#ffd84a'] : ['#3f86d8', '#ffffff'], gx = x + 7;
        fill(box[0], gx, g - 6, 7, 6); fill('rgba(0,0,0,.2)', gx + 5, g - 6, 2, 6); fill(box[1], gx + 3, g - 6, 1, 6); fill(box[1], gx, g - 4, 7, 1);
        const bob = Math.round(Math.sin(now / 300));
        fill(box[1], gx + 1, g - 8 + bob, 2, 2); fill(box[1], gx + 4, g - 8 + bob, 2, 2); fill(box[1], gx + 3, g - 7 + bob, 1, 1);
      }
      return { x, g, top };
    }

    // ---------- снег: комья и снеговики ----------
    let dragPiece = null;
    function stacks() {
      const above = new Map(); for (const p of data.snow) if (p.on && p !== dragPiece) above.set(p.on, p);
      const out = [];
      for (const base of data.snow) {
        if (base.on || base === dragPiece) continue;
        const chain = [base]; let cur = base;
        while (above.has(cur.id) && chain.length < 3) { cur = above.get(cur.id); chain.push(cur); }
        let x = base.x * W, y = ground(x);
        for (const p of chain) { p.cx = x; p.cy = y - p.r; y = p.cy - p.r * .72; }
        out.push(chain);
      }
      return out;
    }
    function drawBall(cx, cy, r) {
      const R = Math.round(r); cx = Math.round(cx); cy = Math.round(cy);
      for (let y = -R; y <= R; y++) {
        const half = Math.round(Math.sqrt(Math.max(0, r * r - y * y))); if (!half) continue;
        fill(y > R * .55 ? '#d7e2ee' : '#f4f6f9', cx - half, cy + y, half * 2, 1);
        fill('#c3d2e2', cx + half - Math.max(1, Math.round(half * .35)), cy + y, Math.max(1, Math.round(half * .35)), 1);
      }
      fill('#ffffff', cx - Math.round(r * .45), cy - Math.round(r * .5), 2, 1);
    }
    function drawSnow() {
      const list = stacks();
      for (const chain of list) {
        for (const p of chain) drawBall(p.cx, p.cy, p.r);
        if (chain.length === 3) {
          const [, mid, top] = chain, tx = Math.round(top.cx), ty = Math.round(top.cy), mx = Math.round(mid.cx), my = Math.round(mid.cy);
          for (let k = 0; k < 5; k++) { fill('#6b4a2a', mx - mid.r - k, my - 1 - Math.round(k * .7), 1, 1); fill('#6b4a2a', mx + mid.r + k - 1, my - 1 - Math.round(k * .7), 1, 1); }
          fill('#1d1d1d', mx, my - 2, 1, 1); fill('#1d1d1d', mx, my + 1, 1, 1);
          fill('#1d1d1d', tx - 2, ty - 1, 1, 1); fill('#1d1d1d', tx + 1, ty - 1, 1, 1);
          fill('#ff8a2a', tx, ty, 3, 1);
          fill('#1d1d1d', tx - 2, ty + 2, 1, 1); fill('#1d1d1d', tx - 1, ty + 3, 2, 1); fill('#1d1d1d', tx + 1, ty + 2, 1, 1);
          const hat = Math.round(top.r);
          fill('#1f1f24', tx - hat, ty - hat, hat * 2, 1); fill('#1f1f24', tx - hat + 2, ty - hat - 3, hat * 2 - 4, 3); fill('#c0392b', tx - hat + 2, ty - hat - 1, hat * 2 - 4, 1);
        }
      }
      if (dragPiece) drawBall(dragPiece.cx, dragPiece.cy, dragPiece.r);
      return list;
    }

    // ---------- блоки ----------
    const colGround = c => Math.round(ground(c * U + U / 2));
    const blockTop = (c, l) => colGround(c) - (l + 1) * U;
    function drawBlocks() {
      for (const [c, l, k] of data.blocks) { if (c * U > W) continue; ctx.drawImage(blockArt[k], c * U, blockTop(c, l), U, U); }
    }
    function lanternGlow(night) {
      if (!night) return;
      for (const [c, l, k] of data.blocks) {
        if (BLOCKS[k][0] !== 'lantern' || c * U > W) continue;
        const x = c * U + U / 2, y = blockTop(c, l) + U / 2, g = ctx.createRadialGradient(x, y, 1, x, y, U * 3);
        g.addColorStop(0, 'rgba(255,205,110,.42)'); g.addColorStop(1, 'rgba(255,205,110,0)');
        ctx.fillStyle = g; ctx.fillRect(x - U * 3, y - U * 3, U * 6, U * 6);
      }
    }

    // ---------- частицы ----------
    const bits = [];
    function burst(x, y, colors, n, speed = 40, life = .9, grav = 60) {
      for (let i = 0; i < n && bits.length < 600; i++) { const a = rand(0, Math.PI * 2), s = rand(speed * .3, speed); bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * .3, life: rand(life * .6, life), max: life, color: pick(colors), grav }); }
    }
    const hearts = (x, y) => { for (let i = 0; i < 3; i++) bits.push({ x: x + rand(-4, 4), y: y - i * 3, vx: rand(-4, 4), vy: -rand(10, 18), life: 1.2, max: 1.2, grav: 0, shape: 'heart' }); };
    function debris(part) {
      const k = part.size / S / 8;
      for (let i = 0; i < 9; i++) bits.push({ img: part.sprite, sx: (i % 3) * 3, sy: Math.floor(i / 3) * 3, n: 2 + (Math.random() > .5), k, x: part.x / S + (i % 3) * 3 * k, y: part.y / S + Math.floor(i / 3) * 3 * k, vx: rand(-70, 70), vy: rand(-110, -40), life: rand(.6, 1.2), max: 1.2, grav: 300 });
    }
    function drawBits(dt) {
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        b.vy += (b.grav ?? 60) * dt; b.vx *= Math.pow(.6, dt); b.x += b.vx * dt; b.y += b.vy * dt;
        ctx.globalAlpha = clamp(b.life / b.max * 1.6, 0, 1);
        if (b.img) ctx.drawImage(b.img, b.sx, b.sy, b.n, b.n, Math.round(b.x), Math.round(b.y), b.n * b.k, b.n * b.k);
        else if (b.shape === 'heart') { const x = Math.round(b.x), y = Math.round(b.y); fill('#e0384a', x, y, 1, 1); fill('#e0384a', x + 2, y, 1, 1); fill('#e0384a', x, y + 1, 3, 1); fill('#e0384a', x + 1, y + 2, 1, 1); }
        else fill(b.color, b.x, b.y, b.size || 1, b.size || 1);
      }
      ctx.globalAlpha = 1;
    }

    // ---------- надписи над двором ----------
    function say(text, x, y) {
      if (!live) return;
      const el = document.createElement('div');
      el.className = 'yard-say'; el.textContent = text;
      host.appendChild(el);
      const w = el.offsetWidth;
      el.style.left = `${clamp(x * S - w / 2, 8, host.clientWidth - w - 8)}px`; el.style.top = `${clamp(y * S - 44, 8, host.clientHeight - 60)}px`;
      setTimeout(() => el.classList.add('leaving'), 2600); setTimeout(() => el.remove(), 3100);
    }

    // ---------- звери ----------
    const zoo = [];
    let zooKey = '';
    const animal = (kind, x) => ({ kind, x, dir: Math.random() < .5 ? -1 : 1, mode: 'idle', until: 0, hop: 0, flee: 0, step: 0, awake: 0, grown: Infinity });
    function syncZoo() {
      const s = sky(), key = `${s?.biome}|${opts.animals?.() !== false}|${Math.round(W)}`;
      if (key === zooKey || !W) return;
      const fresh = !zooKey; zooKey = key;
      const wild = !['nether', 'end'].includes(s?.biome), want = opts.animals?.() === false ? [] : [...(wild ? [['chicken', .3], ['sheep', .62]] : []), ['cat', .45]];
      for (let i = zoo.length - 1; i >= 0; i--) if (!want.some(([k]) => k === zoo[i].kind) || (zoo[i].kind === 'chick' && !wild)) zoo.splice(i, 1);
      for (const [kind, at] of want) if (!zoo.some(a => a.kind === kind)) zoo.push(animal(kind, W * at + (fresh ? 0 : rand(-10, 10))));
      for (const a of zoo) a.x = clamp(a.x, W * .06, W * .94);
    }
    const eggs = [];
    function meFigure() {
      const box = host.getBoundingClientRect(), me = opts.folk?.()?.positions().find(p => p.me);
      return me ? { x: (me.x - box.left) / S } : null;
    }
    function moveZoo(dt, now, night) {
      const hen = zoo.find(a => a.kind === 'chicken'), me = night ? meFigure() : null;
      for (const a of zoo) {
        const speed = { chicken: 7, sheep: 5, cat: 9, chick: 9 }[a.kind];
        a.hop = Math.max(0, a.hop - dt * 3);
        let walk = 0;
        if (a.kind === 'cat' && night && me && now > a.awake) {
          // Ночью кот приходит к вашему человечку и засыпает рядом.
          const spot = me.x + 11, dx = spot - a.x;
          if (Math.abs(dx) > 1.5) { walk = Math.sign(dx) * 1.3; a.mode = 'walk'; } else { a.mode = 'sleep'; a.dir = -1; }
        } else if (a.kind === 'chick' && hen) {
          const dx = hen.x - hen.dir * 6 - a.x; walk = Math.abs(dx) > 2 ? Math.sign(dx) : 0; a.mode = walk ? 'walk' : 'idle';
          if (now > a.grown) { a.gone = true; continue; }
        } else if (a.flee > now) { walk = a.dir * 2.6; a.mode = 'walk'; }
        else {
          if (a.mode === 'sleep') a.mode = 'idle';
          if (now > a.until) {
            const r = Math.random();
            a.mode = r < .45 ? 'walk' : r < .75 ? (a.kind === 'cat' ? 'sit' : 'eat') : 'idle';
            if (a.mode === 'walk' && Math.random() < .5) a.dir = -a.dir;
            a.until = now + rand(1500, 4500);
          }
          if (a.mode === 'walk') walk = a.dir;
        }
        if (walk) {
          a.dir = Math.sign(walk); a.x += walk * speed * dt; a.step += dt * speed;
          if (a.x < W * .05) { a.x = W * .05; a.dir = 1; } else if (a.x > W * .95) { a.x = W * .95; a.dir = -1; }
        }
      }
      for (let i = zoo.length - 1; i >= 0; i--) if (zoo[i].gone) zoo.splice(i, 1);
    }
    function drawAnimal(a, now) {
      const g = Math.round(ground(a.x) - a.hop * 4), X = Math.round(a.x), dir = a.dir;
      const R = (dx, dy, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(dir > 0 ? X + dx : X - dx - w, g + dy, w, h); };
      const moving = a.mode === 'walk', leg = moving ? (Math.sin(a.step * 1.4) > 0 ? 1 : 0) : 0;
      if (a.kind === 'chicken') {
        R(-1, -2 - leg, 1, 2, '#e0a020'); R(1, -3 + leg, 1, 3 - leg, '#e0a020');
        R(-3, -6, 6, 4, '#f4f2ee'); R(-3, -3, 6, 1, '#d9d5cc'); R(-2, -5, 3, 2, '#e2ddd2'); R(-4, -8, 1, 3, '#f4f2ee');
        const peck = a.mode === 'eat' && Math.sin(now / 160) > 0, hx = peck ? 3 : 2, hy = peck ? -5 : -9;
        R(hx, hy, 3, 3, '#f4f2ee'); R(hx + 1, hy - 1, 1, 1, '#d8403a'); R(hx + 3, hy + 1, 1, 1, '#f0a020'); R(hx + 2, hy, 1, 1, '#1d1d1d'); R(hx + 2, hy + 2, 1, 1, '#d8403a');
      } else if (a.kind === 'sheep') {
        const bald = data.shorn > now, eat = a.mode === 'eat';
        for (const [dx, up] of [[-4, leg], [-2, 1 - leg], [2, leg], [4, 1 - leg]]) R(dx, -3 - up, 1, 3, '#cdb8a4');
        if (bald) R(-4, -9, 9, 6, '#d9b9a3');
        else { R(-5, -10, 11, 7, '#ecebe6'); R(-3, -9, 2, 1, '#d6d3cc'); R(1, -7, 2, 1, '#d6d3cc'); R(-1, -4, 3, 1, '#d6d3cc'); R(3, -10, 2, 1, '#f8f8f4'); }
        const hx = 5, hy = eat ? -7 : -11;
        R(hx, hy, 4, 4, '#d9b9a3'); R(hx, hy - 1, 4, 1, bald ? '#d9b9a3' : '#ecebe6'); R(hx + 2, hy + 1, 1, 1, '#2a2a2a'); R(hx + 3, hy + 2, 1, 1, '#b08a78');
      } else if (a.kind === 'cat') {
        if (a.mode === 'sleep') {
          R(-4, -3, 8, 3, '#e39b3d'); R(-2, -3, 1, 1, '#b8722a'); R(1, -3, 1, 1, '#b8722a'); R(-5, -1, 7, 1, '#b8722a');
          R(3, -4, 3, 3, '#e39b3d'); R(3, -5, 1, 1, '#e39b3d'); R(5, -5, 1, 1, '#e39b3d'); R(4, -3, 1, 1, '#6a4420');
          const z = (now / 1400) % 1; ctx.globalAlpha = 1 - z; fill('#ffffff', X + 2 - dir * 0 + z * 4, g - 8 - z * 6, 2, 1); ctx.globalAlpha = 1;
        } else {
          const sit = a.mode === 'sit';
          if (sit) { R(-2, -2, 1, 2, '#d18a33'); R(2, -2, 1, 2, '#d18a33'); R(-3, -6, 5, 4, '#e39b3d'); R(-1, -6, 1, 4, '#b8722a'); R(-5, -1, 4, 1, '#b8722a'); R(1, -9, 4, 4, '#e39b3d'); R(1, -10, 1, 1, '#e39b3d'); R(4, -10, 1, 1, '#e39b3d'); R(3, -8, 1, 1, '#3c9b3c'); R(4, -7, 1, 1, '#e08a8a'); }
          else {
            for (const [dx, up] of [[-3, leg], [-2, 1 - leg], [2, leg], [3, 1 - leg]]) R(dx, -2 - up * 0, 1, 2, '#d18a33');
            R(-4, -5, 8, 3, '#e39b3d'); R(-2, -5, 1, 3, '#b8722a'); R(1, -5, 1, 3, '#b8722a');
            R(3, -8, 4, 4, '#e39b3d'); R(3, -9, 1, 1, '#e39b3d'); R(6, -9, 1, 1, '#e39b3d'); R(5, -7, 1, 1, '#3c9b3c'); R(6, -6, 1, 1, '#e08a8a');
            R(-5, -9, 1, 4, '#e39b3d'); R(-5, -10, 1, 1, '#b8722a');
          }
        }
      } else if (a.kind === 'chick') { R(-1, -3, 3, 3, '#ffd84a'); R(2, -2, 1, 1, '#f0a020'); R(1, -3, 1, 1, '#1d1d1d'); }
    }
    const animalBox = a => ({ chicken: [5, 11], sheep: [7, 13], cat: [6, 10], chick: [3, 4] })[a.kind];
    function poke(a, now) {
      const g = ground(a.x);
      a.hop = 1;
      if (a.kind === 'chicken') {
        sound('cluck'); burst(a.x + a.dir * 4, g - 1, ['#d9b25a', '#b58b3a'], 6, 14, .6, 40); hearts(a.x, g - 12); a.mode = 'eat'; a.until = now + 2000;
        if (Math.random() < .4 && eggs.length < 2) eggs.push({ x: a.x - a.dir * 5, born: now });
      } else if (a.kind === 'sheep') {
        if (data.shorn > now) { sound('baa'); hearts(a.x, g - 14); }
        else { data.shorn = now + 120000; sound('baa'); sound('poof'); burst(a.x, g - 7, ['#ecebe6', '#ffffff', '#d6d3cc'], 26, 34, 1.1, 90); say(t('Подстригли овечку. Шерсть отрастёт через пару минут.'), a.x, g - 14); }
      } else if (a.kind === 'cat') {
        a.awake = now + 15000; a.mode = 'sit'; a.until = now + 3000;
        sound('meow'); setTimeout(() => sound('purr'), 350); hearts(a.x, g - 11);
      } else { sound('cluck'); hearts(a.x, g - 5); }
    }

    // ---------- мобы ----------
    const mobs = [];
    let nextMob = 0, wasNight = false;
    const tints = new Map();
    const hurtTint = (hex, hurt) => {
      if (!hurt) return hex;
      if (!tints.has(hex)) { const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); tints.set(hex, `rgb(${Math.round(v[0] * .4 + 150)},${Math.round(v[1] * .35)},${Math.round(v[2] * .35)})`); }
      return tints.get(hex);
    };
    function spawnMob(kind) {
      const side = Math.random() < .5 ? -1 : 1;
      kind ||= Math.random() < .55 ? 'zombie' : 'creeper';
      mobs.push({ kind, x: side < 0 ? -6 : W + 6, dir: -side, hp: kind === 'creeper' ? 2 : 3, hurt: -1e9, fuse: 0, kx: 0, step: 0, hitAt: 0, burn: 0, born: performance.now(), groan: performance.now() + rand(2000, 6000) });
      if (mobs.at(-1).kind === 'zombie') sound('groan');
    }
    function targets() {
      const box = host.getBoundingClientRect();
      return (opts.folk?.()?.positions() || []).filter(p => p.standing).map(p => ({ id: p.id, x: (p.x - box.left) / S }));
    }
    function moveMobs(dt, now, dark) {
      const list = targets();
      for (const m of [...mobs]) {
        if (m.kx) { m.x += m.kx * dt; m.kx *= Math.pow(.02, dt); if (Math.abs(m.kx) < 1) m.kx = 0; }
        if (!dark) { m.burn += dt; if (m.burn > 2.5) { kill(m, false); continue; } }
        if (now - m.born > 180000 || m.x < -40 || m.x > W + 40) { mobs.splice(mobs.indexOf(m), 1); continue; }
        if (m.kind === 'zombie' && now > m.groan) { m.groan = now + rand(5000, 11000); sound('groan'); }
        if (m.fuse) { m.fuse += dt; if (m.fuse > 1.5) explode(m); continue; }
        const target = list.reduce((best, p) => !best || Math.abs(p.x - m.x) < Math.abs(best.x - m.x) ? p : best, null);
        const dx = target ? target.x - m.x : (W / 2 - m.x), reach = m.kind === 'creeper' ? 9 : 6;
        if (Math.abs(dx) > reach || !target) { m.dir = Math.sign(dx) || m.dir; m.x += m.dir * (m.kind === 'creeper' ? 7 : 9) * dt; m.step += dt * 9; continue; }
        m.dir = Math.sign(dx) || m.dir;
        if (m.kind === 'creeper') { m.fuse = .001; sound('hiss'); }
        else if (now - m.hitAt > 1300) { m.hitAt = now; opts.folk?.()?.push(target.id, m.dir * 4.5 * S, -3.2 * S); sound('thud', .8); }
      }
    }
    function strike(m, dir, now) {
      m.hp--; m.hurt = now; m.kx = dir * 40; m.fuse = 0;
      sound('thud', .7);
      if (m.hp <= 0) kill(m, true);
    }
    function kill(m, beaten) {
      const g = ground(m.x);
      burst(m.x, g - 14, ['#d7d7d7', '#a9a9a9', '#ffffff'], 26, 30, 1, -10);
      sound('poof');
      mobs.splice(mobs.indexOf(m), 1);
      if (beaten && live) { data.mobs++; save(); say(t(m.kind === 'creeper' ? 'Крипер прогнан!' : 'Зомби прогнан!'), m.x, g - 30); opts.onStat?.(); }
    }
    function explode(m) {
      const cx = m.x, cy = ground(m.x) - 10, box = host.getBoundingClientRect();
      mobs.splice(mobs.indexOf(m), 1);
      sound('boom'); flash = .45;
      burst(cx, cy, ['#ffffff', '#d7d7d7', '#9a9a9a'], 40, 60, 1.3, -6);
      burst(cx, cy, ['#ffd84a', '#ff8a2a', '#ff5a4f'], 24, 70, .6, 20);
      opts.folk?.()?.blast(box.left + cx * S, box.top + cy * S, 34 * S);
      for (let k = 0; k < 7; k++) { const x = cx + rand(-14, 14), b = scene.block?.(x * S, (ground(x) + rand(0, 10)) * S); if (b) for (const part of scene.smash(b)) debris(part); }
      for (const p of data.snow) { const px = p.cx ?? p.x * W; if (Math.abs(px - cx) < 30) { p.on = null; p.x = clamp((px + Math.sign(px - cx || 1) * rand(12, 24)) / W, .03, .97); } }
      save();
    }
    function drawZombie(m, now) {
      const g = Math.round(ground(m.x)), hurt = now - m.hurt < 220, c = hex => hurtTint(hex, hurt);
      ctx.save(); ctx.translate(Math.round(m.x), g); ctx.scale(m.dir, 1);
      const swing = Math.sin(m.step * .55) * .55;
      const limb = (color, x, y, w, h, angle) => { ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = color; ctx.fillRect(-w / 2, 0, w, h); ctx.restore(); };
      limb(c('#2c3874'), 0, -12, 4, 12, -swing);
      limb(c('#4d7a3a'), 0, -22, 4, 11, -Math.PI / 2 + .12);
      ctx.fillStyle = c('#3aa0a8'); ctx.fillRect(-2, -24, 4, 12);
      limb(c('#3b4a9a'), 0, -12, 4, 12, swing);
      ctx.fillStyle = c('#5b8f45'); ctx.fillRect(-4, -32, 8, 8);
      ctx.fillStyle = c('#467335'); ctx.fillRect(-4, -32, 8, 2);
      ctx.fillStyle = '#1b2a14'; ctx.fillRect(2, -29, 2, 1); ctx.fillRect(2, -26, 2, 1);
      limb(c('#5b8f45'), 0, -22, 4, 11, -Math.PI / 2);
      ctx.restore();
      if (m.burn) flames(m.x, g - 32, 8, now);
    }
    function drawCreeper(m, now) {
      const g = Math.round(ground(m.x)), hurt = now - m.hurt < 220, c = hex => hurtTint(hex, hurt), white = m.fuse && Math.floor(m.fuse * 8) % 2;
      ctx.save(); ctx.translate(Math.round(m.x), g);
      if (m.fuse) { const k = 1 + m.fuse * .1; ctx.translate(0, -12); ctx.scale(k, k); ctx.translate(0, 12); }
      const step = Math.sin(m.step * .7) > 0 ? 1 : 0, green = (x, y, w, h, s) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const n = hash2(x + i + s, y + j, 17); ctx.fillStyle = white ? '#f4f6f4' : c(n < .25 ? '#3f7f33' : n > .8 ? '#8fd47a' : '#5fae4a'); ctx.fillRect(x + i, y + j, 1, 1); } };
      green(-4, -4 - step, 3, 4 - (1 - step), 1); green(1, -4 - (1 - step), 3, 4 - step, 2);
      green(-3, -16, 6, 12, 3); green(-4, -24, 8, 8, 4);
      if (!white) { ctx.fillStyle = '#1d1d1d'; ctx.fillRect(-3, -22, 2, 2); ctx.fillRect(1, -22, 2, 2); ctx.fillRect(-1, -20, 2, 3); ctx.fillRect(-2, -19, 1, 2); ctx.fillRect(1, -19, 1, 2); }
      ctx.restore();
      if (m.burn) flames(m.x, g - 24, 8, now);
    }
    function flames(x, y, w, now) { for (let i = 0; i < w; i++) { const h = 2 + Math.round((Math.sin(now / 90 + i * 1.7) + 1) * 1.5); fill(i % 2 ? '#ffb13b' : '#ff6a2a', x - w / 2 + i, y - h, 1, h); } }

    // ---------- небо ----------
    const rockets = [];
    let star = null, nextStar = performance.now() + rand(15000, 40000), show = 0, flash = 0, bolt = null, nextBolt = 0;
    const drops = [];
    function launch(x, y) {
      if (rockets.length > 6) return;
      const g = ground(x);
      rockets.push({ x, y: g - 2, ty: clamp(y, 8, g - 24), color: pick(FIRE), second: Math.random() < .35 ? pick(FIRE) : null });
      sound('rocket');
    }
    function moveSky(dt, now, s) {
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]; r.y -= 160 * dt;
        if (Math.random() < .7) bits.push({ x: r.x + rand(-.5, .5), y: r.y + 2, vx: rand(-4, 4), vy: rand(4, 12), life: .4, max: .4, color: '#ffd9a0', grav: 0 });
        if (r.y > r.ty) continue;
        rockets.splice(i, 1);
        const n = 44;
        for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + rand(-.05, .05), sp = rand(30, 62); bits.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(.9, 1.5), max: 1.5, color: r.second && k % 2 ? r.second : r.color, grav: 26, glow: true }); }
        sound('pop');
      }
      if (show > now && Math.random() < dt * 2.2) launch(rand(W * .12, W * .88), rand(H * .08, H * .35));
      // Новый год: в полночь салют начинается сам.
      const d = new Date();
      if (live && d.getMonth() === 0 && d.getDate() === 1 && d.getHours() === 0 && d.getMinutes() < 2 && localStorage.getItem('osy-ny') !== String(d.getFullYear())) {
        localStorage.setItem('osy-ny', String(d.getFullYear())); show = now + 70000; say(t('С Новым годом!'), W / 2, H * .3);
      }
      // Падающая звезда ночью.
      const clear = data.weather === 'auto' || data.weather === 'clear';
      if (!star && s.phase === 'night' && !s.cover && clear && now > nextStar) {
        const dir = Math.random() < .5 ? -1 : 1;
        star = { x: dir < 0 ? rand(W * .45, W * .95) : rand(W * .05, W * .55), y: rand(H * .04, H * .22), vx: dir * rand(120, 160), vy: rand(30, 50), born: now };
      }
      if (star) { star.x += star.vx * dt; star.y += star.vy * dt; if (now - star.born > 1500) { star = null; nextStar = now + rand(20000, 60000); } }
      // Дождь и гроза.
      const want = !live ? 0 : data.weather === 'rain' ? Math.round(W / 3) : data.weather === 'storm' ? Math.round(W / 1.5) : 0;
      while (drops.length < want) drops.push({ x: rand(0, W + 20), y: rand(-H, 0), v: rand(200, 260) });
      if (drops.length > want) drops.length = want;
      for (const p of drops) { p.x -= p.v * .18 * dt; p.y += p.v * dt; if (p.y > ground(p.x) || p.x < -4) { if (p.y > 0 && Math.random() < .3) bits.push({ x: p.x, y: ground(p.x) - 1, vx: rand(-8, 8), vy: -rand(8, 16), life: .25, max: .25, color: '#bcd4f5', grav: 120 }); p.x = rand(0, W + 20); p.y = rand(-20, 0); } }
      if (data.weather === 'storm' && live && now > nextBolt) {
        nextBolt = now + rand(5000, 13000);
        const x = rand(W * .1, W * .9), g = ground(x), pts = [[x, 0]];
        for (let y = 0; y < g; y += rand(6, 12)) pts.push([pts.at(-1)[0] + rand(-6, 6), y]);
        pts.push([pts.at(-1)[0], g]);
        bolt = { pts, until: now + 220 }; flash = .55;
        setTimeout(() => sound('thunder'), rand(150, 900));
      }
      flash = Math.max(0, flash - dt * 2.2);
    }
    function drawSkyFront(now) {
      if (drops.length) { ctx.fillStyle = 'rgba(176,204,245,.7)'; for (const p of drops) ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 4); }
      if (star) {
        const x = Math.round(star.x), y = Math.round(star.y), len = 14;
        for (let i = 1; i < len; i++) { ctx.globalAlpha = (1 - i / len) * .8; fill('#e9f1ff', x - star.vx / Math.abs(star.vx) * i, y - Math.round(i * star.vy / Math.abs(star.vx)), 1, 1); }
        ctx.globalAlpha = 1; fill('#ffffff', x - 1, y, 3, 1); fill('#ffffff', x, y - 1, 1, 3);
      }
      if (bolt && now < bolt.until) {
        ctx.strokeStyle = '#f4f6ff'; ctx.lineWidth = 1; ctx.beginPath();
        bolt.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      }
      if (flash > 0) { ctx.fillStyle = `rgba(240,244,255,${flash.toFixed(3)})`; ctx.fillRect(0, 0, W + 1, H + 1); }
    }

    // ---------- рисунок ----------
    function draw(now, dt, s) {
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.imageSmoothingEnabled = false;
      const night = s.phase === 'night' || s.phase === 'dusk' || data.weather === 'storm';
      treeShown = live ? opts.decor?.() !== false : !!data.tree;
      if (treeShown) drawTree(now, opts.snowy?.() !== false);
      drawBlocks();
      drawSnow();
      if (live) {
        for (const e of eggs) { const g = Math.round(ground(e.x)); fill('#efe2c4', e.x - 1, g - 3, 2, 3); fill('#d8c8a4', e.x, g - 1, 1, 1); }
        for (const a of zoo) drawAnimal(a, now);
        for (const m of mobs) (m.kind === 'creeper' ? drawCreeper : drawZombie)(m, now);
      }
      drawBits(dt);
      if (live && (data.weather === 'storm' || data.weather === 'rain')) { ctx.fillStyle = data.weather === 'storm' ? 'rgba(8,12,26,.3)' : 'rgba(18,28,48,.14)'; ctx.fillRect(0, 0, W + 1, H + 1); }
      lanternGlow(night);
      if (live) drawSkyFront(now);
    }

    // ---------- живой двор ----------
    let raf = 0, last = 0, lastDraw = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (document.hidden || !host.offsetParent || host.classList.contains('gaming')) { last = 0; return; }
      if (now - lastDraw < 32) return;
      const dt = last ? Math.min(.1, (now - last) / 1000) : 1 / 30; last = now; lastDraw = now;
      if (!measure()) return;
      const s = sky(); if (!s) return;
      syncZoo();
      const dark = s.phase === 'night' || data.weather === 'storm';
      if (dark && !wasNight) nextMob = now + rand(8000, 16000);
      wasNight = dark;
      if (dark && opts.mobs?.() !== false && !mobs.length && now > nextMob) { spawnMob(); nextMob = now + rand(35000, 80000); }
      if (opts.mobs?.() === false) mobs.length = 0;
      for (let i = eggs.length - 1; i >= 0; i--) if (now - eggs[i].born > 25000) eggs.splice(i, 1);
      if (data.shorn && data.shorn < now) data.shorn = 0;
      moveZoo(dt, now, s.phase === 'night');
      moveMobs(dt, now, dark);
      moveSky(dt, now, s);
      draw(now, dt, s);
    }

    // ---------- нажатия ----------
    let tool = 'hand', blockKind = 0, toyKind = 0, press = null;
    function grab(x, y, button, now) {
      const right = button === 2, s = sky();
      if (!right) {
        for (const m of mobs) { const h = m.kind === 'creeper' ? 25 : 33, g = ground(m.x); if (Math.abs(x - m.x) < 6 && y > g - h && y < g + 2) { strike(m, Math.sign(m.x - (meFigure()?.x ?? x)) || 1, now); return {}; } }
        if (star && Math.hypot(x - star.x, y - star.y) < 12) {
          burst(star.x, star.y, ['#fff2a8', '#ffd84a', '#ffffff'], 24, 30, 1, 10); sound('star');
          data.stars++; save(); say(t('Поймана падающая звезда! Всего: {{count}}', { count: data.stars }), star.x, star.y + 10); star = null; nextStar = now + rand(20000, 60000); opts.onStat?.(); return {};
        }
        for (const a of zoo) { const [w, h] = animalBox(a), g = ground(a.x); if (Math.abs(x - a.x) <= w && y >= g - h && y <= g + 1) { poke(a, now); return {}; } }
        for (const e of eggs) { const g = ground(e.x); if (Math.abs(x - e.x) < 3 && y > g - 5 && y < g + 1) { eggs.splice(eggs.indexOf(e), 1); sound('crack'); burst(e.x, g - 2, ['#efe2c4', '#ffffff'], 8, 16, .5); if (zoo.filter(a => a.kind === 'chick').length < 3) { const c = animal('chick', e.x); c.grown = now + 180000; zoo.push(c); say(t('Вылупился цыплёнок!'), e.x, g - 6); } return {}; } }
      }
      if (treeShown) {
        const tx = treeX(), g = Math.round(ground(tx)), top = g - 6 - TREE_H;
        if (!right && data.gift !== dayKey() && x >= tx + 6 && x <= tx + 14 && y >= g - 9 && y <= g) { openGift(tx + 10, g - 4); return {}; }
        if (!right && Math.abs(x - tx) <= 4 && y >= top - 6 && y <= top + 2) { data.lights = !data.lights; save(); sound(data.lights ? 'toggleOn' : 'toggleOff'); return {}; }
        const r = Math.round(g - 6 - y);
        if (tool === 'toys' && r >= 0 && r < TREE_H && Math.abs(x - tx) <= treeShape(r)) {
          const dx = Math.round(x - tx), dy = Math.round(y - g), near = data.toys.findIndex(([a, b]) => Math.abs(a - dx) <= 2 && Math.abs(b - dy) <= 2);
          if (near >= 0 || right) { if (near >= 0) { data.toys.splice(near, 1); sound('remove'); } }
          else if (data.toys.length < 40) { data.toys.push([clamp(dx, -treeShape(r) + 1, treeShape(r) - 1), dy, toyKind]); sound('pick'); }
          save(); return {};
        }
      }
      if (tool === 'blocks') {
        const c = Math.floor(x / U), col = data.blocks.filter(b => b[0] === c), hitBlock = col.find(([, l]) => { const top = blockTop(c, l); return y >= top && y < top + U; });
        if (hitBlock || right) {
          const target = hitBlock || col.reduce((best, b) => !best || b[1] > best[1] ? b : best, null);
          if (target) { data.blocks.splice(data.blocks.indexOf(target), 1); for (const b of data.blocks) if (b[0] === c && b[1] > target[1]) b[1]--; sound('crack', 1); burst(c * U + U / 2, blockTop(c, target[1]) + U / 2, ['#8a8a8a', '#c9c9c9'], 8, 20, .5, 80); save(); }
          return {};
        }
        if (y < colGround(c) + U * 2 && col.length < 8 && data.blocks.length < 150) { data.blocks.push([c, col.length, blockKind]); data.placed++; sound('thud', .35); save(); opts.onStat?.(); }
        return {};
      }
      if (right) return null;
      // Комья снега: верхний ком стопки можно взять рукой и переставить.
      const list = stacks();
      for (const chain of list) for (let i = chain.length - 1; i >= 0; i--) {
        const p = chain[i];
        if (Math.hypot(x - p.cx, y - p.cy) > p.r + 1.5) continue;
        if (i !== chain.length - 1) return {};
        dragPiece = p; p.on = null; p.cx = x; p.cy = y;
        return { move: (nx, ny) => { p.cx = clamp(nx, 4, W - 4); p.cy = Math.min(ny, ground(nx) - p.r); }, end: () => dropPiece(p) };
      }
      if (tool === 'snow' && data.snow.length < 9 && Math.abs(y - ground(x)) < 10) {
        const p = { id: Math.random().toString(36).slice(2, 10), x: x / W, r: 2.5, on: null };
        data.snow.push(p); dragPiece = p; p.cx = x; p.cy = ground(x) - p.r;
        let lastX = x, packAt = 0;
        return {
          move: nx => { const step = Math.abs(nx - lastX); lastX = nx; p.r = Math.min(10, p.r + step * .045); p.cx = clamp(nx, 4, W - 4); p.cy = ground(p.cx) - p.r; const t2 = performance.now(); if (step > .5 && t2 - packAt > 140) { packAt = t2; sound('pack'); } },
          end: () => { if (p.r < 3) { data.snow.splice(data.snow.indexOf(p), 1); dragPiece = null; return; } dropPiece(p); },
        };
      }
      if (s?.sun) {
        const sun = s.sun, cx = x * S, cy = y * S;
        if (cx > sun.x - 12 && cx < sun.x + sun.size + 12 && cy > sun.y - 12 && cy < sun.y + sun.size + 12) { cycleWeather((sun.x + sun.size / 2) / S, (sun.y + sun.size) / S + 8); return {}; }
      }
      return null;
    }
    function dropPiece(p) {
      dragPiece = null;
      // Положить на другую стопку, если ком не больше нижнего и стопка ниже трёх комьев.
      const list = stacks().filter(chain => !chain.includes(p));
      const under = list.find(chain => chain.length < 3 && Math.abs(chain.at(-1).cx - p.cx) < chain.at(-1).r + 2 && p.r <= chain.at(-1).r + .6 && p.cy < chain.at(-1).cy);
      if (under) { p.on = under.at(-1).id; p.x = under[0].x; sound('pack'); if (under.length === 2 && !data.snowman) { data.snowman = true; sound('done'); say(t('Снеговик готов!'), p.cx, p.cy - 10); opts.onStat?.(); } }
      else { p.on = null; p.x = clamp(p.cx / W, .02, .98); sound('pack'); }
      save();
    }
    const WEATHER = { auto: 'как обычно', clear: 'ясно', rain: 'дождь', storm: 'гроза' };
    function cycleWeather(x, y) {
      const order = Object.keys(WEATHER);
      data.weather = order[(order.indexOf(data.weather) + 1) % order.length];
      window.osyWinter?.hush(data.weather !== 'auto');
      say(t('Погода: {{name}}', { name: t(WEATHER[data.weather]) }), x, y + 14);
      sound(data.weather === 'storm' ? 'thunder' : 'pick'); save();
    }
    function openGift(x, y) {
      data.gift = dayKey(); data.gifts++;
      burst(x, y, FIRE, 40, 50, 1.2, 70); sound('gift');
      if (data.kinds < TOYS.length) { data.kinds++; toyKind = data.kinds - 1; say(t('В подарке новая игрушка: {{name}}. Повесьте её на ёлку инструментом «Игрушки».', { name: t(TOYS[data.kinds - 1][1]) }), x, y - 8); drawPicker(); }
      else { show = performance.now() + 7000; say(t('В подарке салют!'), x, y - 8); }
      save(); opts.onStat?.();
    }

    // ---------- панель инструментов ----------
    let tools = null, picker = null;
    const TOOLS = [['hand', 'Рука', 'hand'], ['snow', 'Снег', 'snowball'], ['blocks', 'Блоки', 'bricks'], ['toys', 'Игрушки', 'bauble']];
    const toyIcon = k => { const c = document.createElement('canvas'); c.width = c.height = 7; const g = c.getContext('2d'); drawToy((color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); }, k, 3, 3); return c.toDataURL(); };
    function drawTools() {
      tools.innerHTML = TOOLS.map(([id, name, icon]) => `<button type="button" data-yard-tool="${id}" class="${tool === id ? 'on' : ''}" title="${t(name)}" aria-label="${t(name)}" aria-pressed="${tool === id}"><img class="px" src="${window.osyPixels.icon(icon)}" alt=""></button>`).join('')
        + `<button type="button" data-yard-help title="${t('Что можно делать во дворе')}" aria-label="${t('Что можно делать во дворе')}"><img class="px" src="${window.osyPixels.icon('help')}" alt=""></button>`;
      drawPicker();
    }
    function drawPicker() {
      if (!picker) return;
      const items = tool === 'blocks' ? BLOCKS.map(([, name], k) => [k, name, blockArt[k].toDataURL(), k === blockKind]) : tool === 'toys' ? TOYS.slice(0, data.kinds).map(([, name], k) => [k, name, toyIcon(k), k === toyKind]) : [];
      picker.hidden = !items.length;
      picker.innerHTML = items.map(([k, name, src, on]) => `<button type="button" data-yard-pick="${k}" class="${on ? 'on' : ''}" title="${t(name)}" aria-label="${t(name)}"><img src="${src}" alt=""></button>`).join('')
        + (tool === 'blocks' ? `<span>${t('Нажмите, чтобы поставить. На блок — чтобы убрать.')}</span>` : tool === 'toys' ? `<span>${t('Нажмите на ёлку, чтобы повесить. На игрушку — чтобы снять.')}</span>` : '');
    }
    function setTool(next) { tool = next; host.dataset.yardTool = next; drawTools(); }

    if (live) {
      tools = document.createElement('div'); tools.className = 'yard-tools'; tools.setAttribute('role', 'toolbar'); tools.setAttribute('aria-label', t('Двор'));
      picker = document.createElement('div'); picker.className = 'yard-picker'; picker.hidden = true;
      host.append(tools, picker);
      setTool('hand');
      tools.onclick = e => { const b = e.target.closest('[data-yard-tool]'); if (b) setTool(b.dataset.yardTool === tool && tool !== 'hand' ? 'hand' : b.dataset.yardTool); if (e.target.closest('[data-yard-help]')) opts.onHelp?.(); };
      picker.onclick = e => { const b = e.target.closest('[data-yard-pick]'); if (!b) return; if (tool === 'blocks') blockKind = +b.dataset.yardPick; else toyKind = +b.dataset.yardPick; drawPicker(); };
      addEventListener('keydown', e => { if (e.key === 'Escape' && tool !== 'hand' && host.offsetParent) setTool('hand'); });
      const BLOCKED = '.folk, button, a, input, select, textarea, .ground, .menu, .game, .yard-tools, .yard-picker, .yard-say, dialog';
      const at = e => { const b = host.getBoundingClientRect(); return [(e.clientX - b.left) / S, (e.clientY - b.top) / S]; };
      addEventListener('pointerdown', e => {
        if ((e.button !== 0 && e.button !== 2) || !host.contains(e.target) || e.target.closest(BLOCKED) || host.classList.contains('gaming') || !host.offsetParent || !measure() || !sky()) return;
        const [x, y] = at(e), now = performance.now(), claim = grab(x, y, e.button, now);
        press = { x, y, t: now, id: e.pointerId, claim, cx: e.clientX, cy: e.clientY, button: e.button };
        if (claim) { e.stopPropagation(); e.preventDefault(); }
      }, true);
      addEventListener('pointermove', e => { if (!press || e.pointerId !== press.id || !press.claim?.move) return; const [x, y] = at(e); press.claim.move(x, y); }, true);
      const release = e => {
        if (!press || e.pointerId !== press.id) return;
        const p = press; press = null;
        if (p.claim) { p.claim.end?.(); return; }
        const [x, y] = at(e);
        if (e.type === 'pointerup' && p.button === 0 && tool === 'hand' && performance.now() - p.t < 350 && Math.hypot(e.clientX - p.cx, e.clientY - p.cy) < 6 && y < ground(x) - 3) launch(x, y);
      };
      addEventListener('pointerup', release, true);
      addEventListener('pointercancel', release, true);
      host.addEventListener('contextmenu', e => { if (tool === 'blocks' || tool === 'toys') e.preventDefault(); });
      window.osyWinter?.hush(data.weather !== 'auto');
      raf = requestAnimationFrame(frame);
    }

    // Попадание снежком: в моба или в зверя.
    function hit(sx, sy, vx) {
      if (!live || !W || !host.offsetParent) return false;
      const b = host.getBoundingClientRect(), x = (sx - b.left) / S, y = (sy - b.top) / S, now = performance.now();
      for (const m of mobs) { const h = m.kind === 'creeper' ? 25 : 33, g = ground(m.x); if (Math.abs(x - m.x) < 6 && y > g - h && y < g + 2) { strike(m, Math.sign(vx) || 1, now); return true; } }
      for (const a of zoo) {
        const [w, h] = animalBox(a), g = ground(a.x);
        if (Math.abs(x - a.x) > w || y < g - h || y > g + 1) continue;
        a.hop = 1; a.dir = Math.sign(vx) || 1; a.flee = now + 1800;
        sound({ chicken: 'cluck', sheep: 'baa', cat: 'meow', chick: 'cluck' }[a.kind]);
        return true;
      }
      return false;
    }
    // Для профиля: что показать друзьям.
    function summary() {
      return {
        b: data.blocks.slice(0, 60).map(b => b.slice()),
        s: stacks().slice(0, 4).map(chain => [Math.round(chain[0].x * 1000), ...chain.map(p => Math.round(p.r * 10))]),
        t: data.toys.slice(0, 30).map(x => x.slice()), l: data.lights ? 1 : 0, tr: opts.decor?.() !== false ? 1 : 0,
      };
    }
    // Чужой двор в профиле: рисуется один раз, без зверей и погоды.
    function showData(d) {
      const snow = [];
      for (const st of d?.s || []) { let below = null; st.slice(1).forEach((r, i) => { const id = `s${snow.length}`; snow.push({ id, x: st[0] / 1000, r: r / 10, on: below }); below = id; }); }
      data = normalize({ snow, blocks: d?.b || [], toys: d?.t || [], lights: !!d?.l });
      data.tree = !!d?.tr;
      paint();
    }
    function paint() { if (!measure()) return; const s = sky(); if (s) draw(performance.now(), 0, s); }
    if (!live) new ResizeObserver(paint).observe(host);

    return {
      hit, summary, paint, show: showData, setTool, say,
      stats: () => ({ stars: data.stars, mobs: data.mobs, snowman: data.snowman, placed: data.placed, gifts: data.gifts }),
      // Для проверок: позвать моба, запустить салют, поймать звезду.
      debug: { spawn: kind => spawnMob(kind), launch, star: () => { star = { x: W * .3, y: H * .1, vx: 140, vy: 40, born: performance.now() }; }, zoo: () => zoo.map(a => ({ kind: a.kind, x: Math.round(a.x), mode: a.mode })), mobs: () => mobs.map(m => ({ kind: m.kind, x: Math.round(m.x), hp: m.hp, fuse: m.fuse })), data: () => data, W: () => W, S: () => S, ground },
    };
  }

  window.osyYard = { create, BLOCKS, TOYS };
})();
