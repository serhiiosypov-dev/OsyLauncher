(() => {
  const { clamp, rand, pick, ease, pop, spring, sparks, part, pixels, sheet, box: bar, pen, dusk, shadow, tone, mix, shape, icon, disc, pill, stroke } = window.osyArt;
  const KEY = 'osy-yard-v1';
  const t = (text, vars) => window.osyT ? window.osyT(text, vars) : text;
  const hash2 = (x, y, seed) => { let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const sound = (name, arg) => { if (document.hasFocus()) window.osySound?.play(name, arg); };
  const FIRE = ['#ff5a4f', '#ffc83d', '#5fd36a', '#4cc3ff', '#c77dff', '#ff8fd1', '#ffffff'];

  const TOYS = [['red', 'Красный шар'], ['gold', 'Золотой шар'], ['blue', 'Синий шар'], ['bell', 'Колокольчик'], ['candy', 'Леденец'], ['icicle', 'Сосулька'], ['star', 'Звёздочка'], ['ginger', 'Пряник'], ['silver', 'Серебряный шар']];
  const START_TOYS = 3;
  const ball = (a, b) => [['..y..', '.aaa.', 'awaaa', 'aaaab', 'aaabb', '.bbb.'], { y: '#e6bd62', a, b, w: '#ffffff' }];
  const TOY_ART = {
    red: ball('#ff4f5e', '#c42642'), gold: ball('#ffc93d', '#d98a1e'), blue: ball('#4a9bff', '#2b5fd0'), silver: ball('#e6edf5', '#a5b3c6'),
    bell: [['..o..', '.yyy.', '.wyo.', '.wyo.', 'yyyyo', '..k..'], { y: '#ffcf4a', o: '#dc9526', w: '#fff3b8', k: '#7a4a16' }],
    candy: [['.rwr', 'w..w', 'r..r', '...w', '...r', '...w'], { r: '#ff4f5e', w: '#ffffff' }],
    icicle: [['bbb', 'wbB', 'wbB', '.b.', '.b.', '.B.'], { w: '#ffffff', b: '#bfeaff', B: '#7cc4f2' }],
    star: [['..y..', 'yywyy', '.ywy.', '.yyy.', 'y...o'], { y: '#ffd84a', w: '#fff6c2', o: '#e8a82a' }],
    ginger: [['.ddd.', '.kdk.', '.dwd.', 'ddddd', '.dwd.', '.ddd.', '.d.d.'], { d: '#c9803f', k: '#3a2012', w: '#ffffff' }],
  };
  const toys = {}, toyArt = k => toys[k] ||= (() => { const img = pixels(...TOY_ART[TOYS[k]?.[0] || 'red']); return part(img, img.width / 2, 0); })();

  function normalize(s) {
    const out = { toys: [], lights: !!s?.lights, gift: typeof s?.gift === 'string' ? s.gift : '', gifts: Number(s?.gifts) || 0, kinds: clamp(Number(s?.kinds) || START_TOYS, START_TOYS, TOYS.length), stars: Number(s?.stars) || 0, mobs: Number(s?.mobs) || 0, weather: ['auto', 'clear', 'rain', 'storm'].includes(s?.weather) ? s.weather : 'auto' };
    for (const toy of Array.isArray(s?.toys) ? s.toys.slice(0, 40) : []) {
      if (!Array.isArray(toy)) continue;
      const dx = Math.round(toy[0]), dy = Math.round(toy[1]), k = Math.round(toy[2]);
      if (Math.abs(dx) <= 14 && dy <= -6 && dy >= -42 && k >= 0 && k < TOYS.length) out.toys.push([dx, dy, k]);
    }
    return out;
  }
  const load = () => { try { return normalize(JSON.parse(localStorage.getItem(KEY)) || {}); } catch { return normalize({}); } };

  const TREE_H = 34, girth = r => r < 0 || r >= TREE_H ? 0 : Math.max(1, Math.round((13 - Math.floor(r / 9) * 3) * (1 - (r % 9) / 9 * .55)));
  const firs = {};
  function fir(u, snowy) {
    const key = u.toFixed(2) + snowy; if (firs[key]) return firs[key];
    const green = '#2f9a5c', light = tone(green, .24), pale = tone(green, .42), dark = tone(green, -.3), deep = tone(green, -.5), tiers = [], bulbs = [];
    for (let i = 0; i < 4; i++) {
      const base = (13.8 - i * 3) * u, h = Math.round((i === 3 ? 8 : 11) * u), mid = Math.round(base), w = mid * 2 + 1, [c, g] = sheet(w, h + 3), dot = (color, x, y, ww = 1, hh = 1) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
      const half = y => Math.max(i === 3 ? 1 : 3, Math.round(base * (1 - y / h * (i === 3 ? .92 : .68))));
      for (let y = 0; y < h; y++) dot(green, mid - half(y), h - 1 - y, half(y) * 2 + 1);
      for (let x = 0; x < w; x++) { const n = [2, 3, 2, 1, 0, 1][(x + i * 2) % 6]; if (n > 0) dot(dark, x, h, 1, n - 1 || 0); }
      g.globalCompositeOperation = 'source-atop';
      for (let y = 0; y < h; y++) { const hw = half(y), Y = h - 1 - y; dot(light, mid - hw, Y, hw * .62); dot(dark, mid + hw * .46, Y, hw); }
      dot(deep, 0, h - 1, w, 4); dot(dark, 0, h - 2, w); for (let k = 0; k < w * h / 26; k++) { const x = hash2(k, i, 31) * w, y = hash2(k, i, 32) * (h - 3); dot(x < mid * .8 ? pale : x > mid * 1.3 ? deep : light, x, y, 2 + hash2(k, i, 33) * 2); dot(x < mid ? light : dark, x + 1, y + 1, 1); }
      g.globalCompositeOperation = 'source-over';
      if (snowy) for (let y = 2; y < h; y++) { const b = half(y), Y = h - 1 - y, n = 2 + Math.round((Math.sin(y * 1.1 + i * 2) + 1) * .9); dot('#ffffff', mid - b, Y, n); dot('#d3e6f7', mid + b + 1 - n, Y, n); if (y === 3) { dot('#ffffff', mid - b, Y, 5, 2); dot('#e4f0fa', mid - b + 1, Y + 2, 2); dot('#d3e6f7', mid + b - 4, Y, 5, 2); } }
      tiers.push({ art: part(c, mid + .5, h), y: -(6 + 9 * i) * u, h, base });
      const reach = half(Math.round(h * .3)) - 2, n = Math.max(1, Math.round(reach * 2 / 8)), wire = [];
      for (let x = -reach; x <= reach; x++) wire.push([x, -h * .42 + Math.round((1 - (x / reach) ** 2) * h * .26)]);
      for (let k = 0; k <= n; k++) { const x = Math.round(-reach + k / n * reach * 2), y = wire[clamp(x + reach, 0, wire.length - 1)]?.[1] ?? 0; bulbs.push({ i, x, y: y + 1, n: bulbs.length }); }
      tiers[i].wire = wire;
    }
    const trunk = part(bar(Math.round(4.4 * u), Math.round(7 * u), '#a06a38', { shade: .3, marks: [[1, 2, 1, 3, '#7d4d24'], [Math.round(2.6 * u), 4, 1, 4, '#7d4d24']] }), Math.round(2.2 * u), Math.round(7 * u));
    return firs[key] = { u, tiers, bulbs, trunk, top: (6 + 27 + 8) * u };
  }
  const drifts = {}, drift = r => drifts[r] ||= (() => { const [c, g] = sheet(r * 2 + 1, 5); for (let x = 0; x <= r * 2; x++) { const n = Math.max(1, Math.round(4.6 * Math.sqrt(Math.max(0, 1 - ((x - r) / (r + 1)) ** 2)) - (x % 7 === 3 ? 1 : 0))); g.fillStyle = '#ffffff'; g.fillRect(x, 5 - n, 1, n); g.fillStyle = '#cfe2f4'; g.fillRect(x, 4, 1, 1); if (x > r * 1.3) g.fillRect(x, 5 - n + 1, 1, n); } return part(c, r + .5, 5); })();
  const STAR = () => toys.top ||= part(pixels(['.....y.....', '.....y.....', '....yyy....', '....ywy....', 'yyyywwyyyyy', '.yywwwyyyo.', '..yywyyyo..', '..yyyyyyo..', '..yyyoyyo..', '.yyo...yoo.', '.yo.....oo.'], { y: '#ffd84a', w: '#fff8cf', o: '#eaa02a' }), 5.5, 9);
  const BULB = {}, bulb = (color, small) => BULB[color + !!small] ||= small ? part(pixels(['a'], { a: color }), .5, 0) : part(pixels(['aa', 'aa', 'bb'], { a: color, b: tone(color, -.25) }), 1, 0);
  const tiny = k => toys['tiny' + k] ||= part(pixels(['wa', 'aa'], { w: '#ffffff', a: Object.values(TOY_ART[TOYS[k][0]][1])[TOYS[k][0] === 'red' || TOYS[k][0] === 'gold' || TOYS[k][0] === 'blue' || TOYS[k][0] === 'silver' ? 1 : 0] }), 1, 0);

  const WRAPS = [['#f0455c', '#ffd84a'], ['#3f86e8', '#ffffff'], ['#3fae5a', '#ff5d73'], ['#9a5fd0', '#ffd84a']];
  const gifts = {};
  function giftArt(n) {
    return gifts[n] ||= (() => {
      const [paper, tape] = WRAPS[n], box = bar(16, 11, paper, { shade: .28, marks: [[7, 0, 3, 11, tape], [2, 3, 1, 1, tone(paper, .5)], [12, 6, 1, 1, tone(paper, .5)], [4, 8, 1, 1, tone(paper, .5)]] }), lid = bar(18, 4, paper, { shine: .45, marks: [[8, 0, 3, 4, tape]] });
      const bow = pixels(['.aa...aa.', 'abba.abba', 'abbaaabba', '.aaacaaa.', '..aa.aa..'], { a: tape, b: tone(tape, -.3), c: tone(tape, .4) });
      return { box: part(box, 8, 11), lid: part(lid, 9, 4), bow: part(bow, 4.5, 5) };
    })();
  }

  function cloud(long, seed, light, dark) {
    const h = 26, [c, g] = window.osyFine.sheet(long, h);
    g.fillStyle = light; for (let i = 0; i < long / 7; i++) { const w = 14 + hash2(i, 1, seed) * 20, hh = 8 + hash2(i, 2, seed) * 13; pill(g, light, hash2(i, 3, seed) * (long - w), h - 4 - hh, w, hh, 6); }
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = dark; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= long; x += 2) g.lineTo(x, h - 9 - Math.sin(x * .21 + seed) * 2 - Math.sin(x * .07) * 2); g.lineTo(long, h); g.fill();
    return c;
  }
  const line = (g, x0, y0, x1, y1, w = 1) => stroke(g, g.fillStyle, [[x0, y0], [x1, y1]], w);

  function create(host, scene, opts = {}) {
    const live = opts.live !== false, alive = live || !!opts.alive, A = scene.art, calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const layer = () => { const c = document.createElement('canvas'); c.className = 'yard-canvas'; c.setAttribute('aria-hidden', 'true'); return c; };
    const canvas = layer(), over = alive ? layer() : null;
    if (opts.before) host.insertBefore(canvas, opts.before); else host.appendChild(canvas);
    if (over) { if (opts.before) opts.before.after(over); else host.appendChild(over); }
    const ctx = canvas.getContext('2d'), top = over?.getContext('2d') || ctx, fx = sparks(620);
    let S = 3, W = 0, H = 0, data = live ? { ...load(), weather: 'auto' } : normalize({}), roofs = [], roofAt = 0;

    function measure() {
      const w = host.clientWidth, h = host.clientHeight; if (w < 40 || h < 40) return false;
      S = scene.scale?.() || 3;
      const cw = Math.ceil(w / S), ch = Math.ceil(h / S);
      if (canvas.osyW !== cw || canvas.osyH !== ch || canvas.osyScale !== S || canvas.osyD !== S * (window.devicePixelRatio || 1)) { for (const c of [canvas, over]) if (c) { window.osyFine.stage(c, cw, ch, S); c.osyScale = S; window.osyFine.pin(c); } if (W) moved(); }
      W = w / S; H = h / S; return true;
    }
    const ground = x => A.ground(clamp(x, 1, W - 1)), sky = () => scene.sky?.() || null;
    const roof = x => { const now = performance.now(); if (now - roofAt > 600) { roofAt = now; roofs = Array.from({ length: Math.ceil(W) + 1 }, (_, i) => A.roof(clamp(i, 1, W - 1))); } return roofs[clamp(Math.round(x), 0, roofs.length - 1)] ?? 0; };
    const lone = s => s?.biome === 'nether' || s?.biome === 'end';
    const rainy = () => live && (data.weather === 'rain' || data.weather === 'storm') && !lone(sky());
    let saveTimer = 0;
    function save() {
      if (!live) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} opts.onChange?.(); }, 300);
    }

    let stand, treeY = 0, treeV = 0;
    const wobble = spring(0, 90, 5), flick = spring(0, 210, 9);
    function plant() {
      if (stand !== undefined) return stand;
      const span = A.span(), want = W * (opts.treeAt ?? .84), lo = Math.max(30, (span?.[0] ?? 0) + 12), hi = Math.min(W - 30, (span?.[1] ?? W) - 12); let best = null;
      for (let x = Math.ceil(lo); x <= hi; x += 3) {
        const g = ground(x), rough = [-22, -13, -6, 6, 13, 22].reduce((n, d) => n + Math.min(24, Math.abs(ground(x + d) - g)) * (Math.abs(d) < 8 ? 3 : Math.abs(d) < 15 ? 1.4 : .6), 0);
        const room = Math.min(g - 4, ...[-12, 0, 12].map(d => g - (ground(x + d) - A.headroom(x + d)))), u = clamp((room - 11) / 41, 0, 2); if (u < .72) continue;
        const cost = Math.abs(x - want) + rough * .7 + (2 - u) * 70; if (!best || cost < best.cost) best = { x, u, cost };
      }
      stand = best; if (best) { treeY = ground(best.x); treeV = 0; } return stand;
    }
    const shown = () => live ? opts.decor?.() !== false && !!plant() : !!data.tree && !!plant();
    const giftSpot = () => { const p = plant(), d = Math.round(9 * p.u) + 4, side = p.x + d + 10 < W && Math.abs(ground(p.x + d) - ground(p.x)) < 4 ? 1 : Math.abs(ground(p.x - d) - ground(p.x)) < 4 ? -1 : 1; return { x: p.x + side * d, y: ground(p.x + side * d) }; };
    const leaning = (i, now) => alive && !calm.matches ? (Math.sin(now / 1500 - i * .5) * .34 + Math.sin(now / 620 - i * .8) * .16) * i + wobble.x * (i + 1) * 2.4 : 0;
    const tierAt = dy => clamp(Math.floor((-dy - 6) / 9), 0, 3);

    function drawTree(g, now, snowy) {
      const p = plant(), F = fir(p.u, snowy), at = pen(g), x = p.x, y = treeY, { u } = p;
      shadow(g, x, y, 30 * u);
      at.put(F.trunk, x, y);
      if (snowy) at.put(drift(Math.round(8 * u)), x, y + 1);
      F.tiers.forEach((tier, i) => {
        const dx = leaning(i, now), turn = alive ? wobble.x * .05 * (i + 1) : 0;
        at.put(tier.art, x + dx, y + tier.y, turn);
        stroke(g, '#17402c', tier.wire.map(([wx, wy]) => [x + dx + wx + .5, y + tier.y + wy + .5]), .9);
        for (const b of F.bulbs) if (b.i === i) at.put(bulb(tone(FIRE[b.n % 5], -.36), u < 1.4), x + dx + b.x, y + tier.y + b.y);
        for (const [tx, ty, k] of data.toys) if (tierAt(ty) === i) at.put(u < 1.4 ? tiny(k) : toyArt(k), x + dx + tx * u, y + ty * u - (u < 1.4 ? 1 : 3), alive ? Math.sin(now / 760 + tx * 2.1) * .09 - wobble.v * .035 : 0);
      });
      const s = 1 + clamp(flick.x * .5, -.4, .6); at.put(STAR(), x + leaning(3.4, now), y - F.top + 1, alive ? Math.sin(now / 1300) * .06 + wobble.x * .2 : 0, s, s);
    }
    function drawLights(g, now, dark) {
      const p = plant(), F = fir(p.u, opts.snowy?.() !== false), at = pen(g), y = treeY, mode = Math.floor(now / 9000) % 3;
      for (const b of F.bulbs) {
        const on = !alive ? b.n % 3 : mode === 0 ? Math.floor(now / 520 + b.n) % 2 : mode === 1 ? Math.floor(now / 170 - b.n) % 5 > 1 : Math.sin(now / 260 + b.n * 2.4) > -.3; if (!on) continue;
        const x = p.x + leaning(b.i, now) + b.x, by = y + F.tiers[b.i].y + b.y, color = FIRE[b.n % 5];
        g.globalAlpha = dark ? .16 : .09; for (const r of [5, 3.6, 2.4]) disc(g, color, x, by + 1.5, r); g.globalAlpha = 1; at.put(bulb(tone(color, .2), p.u < 1.4), x, by); if (p.u >= 1.4) disc(g, '#ffffff', x - .4, by + .6, .5);
      }
      const x = p.x + leaning(3.4, now), sy = y - F.top - 4, r = 13 + Math.sin(now / 400) * 2, glow = g.createRadialGradient(x, sy, 1, x, sy, r); glow.addColorStop(0, `rgba(255,232,140,${dark ? .6 : .34})`); glow.addColorStop(1, 'rgba(255,232,140,0)'); g.fillStyle = glow; g.fillRect(x - r, sy - r, r * 2, r * 2);
    }
    const giftReady = () => live && data.gift !== dayKey();
    function drawGift(g, now) {
      const { x, y } = giftSpot(), art = giftArt(new Date().getDate() % WRAPS.length), at = pen(g), c = (now % 4200) / 1000, jump = c < .5 ? Math.sin(c / .5 * Math.PI) * 6 : c > .5 && c < .86 ? Math.sin((c - .5) / .36 * Math.PI) * 3 : 0, squash = c > 4 ? Math.sin((c - 4) / .2 * Math.PI) * .16 : jump ? -.05 : 0, turn = jump ? Math.sin(c * 22) * .07 : 0;
      shadow(g, x, y, 18, jump);
      at.group(x, y - jump, turn, 1 + squash, 1 - squash, () => { at.put(art.box, 0, 0); at.put(art.lid, 0, -10 - (jump > 3 ? 1 : 0)); at.put(art.bow, 0, -13 - (jump > 3 ? 1 : 0)); });
      if (Math.floor(now / 900) % 3 === 0) { const k = (now % 900) / 900; g.globalAlpha = Math.sin(k * Math.PI); at.put(shape('star', false), x + 9, y - 14 - k * 4); g.globalAlpha = 1; }
    }
    let lid = null;
    function dropTree(dt) {
      if (!stand) return; const g = ground(stand.x), d = g - treeY;
      if (d > .5) { treeV += 640 * dt; treeY += treeV * dt; if (treeY >= g) { treeY = g; if (treeV > 60) { wobble.kick(treeV > 200 ? 9 : 5); sound('thud', .8); fx.dust(stand.x, g, 7); } treeV = 0; } } else if (d < -.5) { treeY = Math.max(g, treeY - 160 * dt); treeV = 0; } else { treeY = g; treeV = 0; }
    }
    function shake(now) {
      wobble.kick(pick([-1, 1]) * 9); sound('bell'); sound('leaf');
      const p = stand, F = fir(p.u, false); for (let i = 0; i < 16; i++) { const tier = pick(F.tiers), x = p.x + rand(-1, 1) * tier.base, y = treeY + tier.y - rand(0, tier.h * .6); if (opts.snowy?.() !== false) fx.add({ x, y, vx: rand(-14, 14), vy: rand(-12, 8), grav: 70, life: rand(.7, 1.3), color: pick(['#ffffff', '#dcecf9']), size: Math.random() < .5 ? 2 : 1 }); else fx.one('leaf', x, y, { vx: rand(-14, 14), vy: rand(8, 20), life: 1.1, color: '#3fae6a' }); }
      zoo.event?.('fall', p.x);
    }

    function say(text, x, y) {
      if (!live) return;
      const el = document.createElement('div');
      el.className = 'yard-say'; el.textContent = text;
      host.appendChild(el);
      const w = el.offsetWidth;
      el.style.left = `${clamp(x * S - w / 2, 8, host.clientWidth - w - 8)}px`; el.style.top = `${clamp(y * S - 44, 8, host.clientHeight - 60)}px`;
      setTimeout(() => el.classList.add('leaving'), 2600); setTimeout(() => el.remove(), 3100);
    }

    const crowd = () => opts.folk?.() || null, people = () => crowd()?.people?.() || [];
    const zoo = alive ? window.osyCritters.create({
      size: () => ({ W, H }), ground, span: () => A.span() || [0, W], sky, outdoors: () => A.open(), weather: () => lone(sky()) ? 'clear' : data.weather, night: () => dark, people,
      push: (id, kx, ky) => crowd()?.push(id, kx * S, ky * S), react: (id, mood, ms) => crowd()?.react?.(id, mood, ms), water: () => crowd()?.pools?.() || [], perches: () => A.perches(), headroom: x => A.headroom(clamp(x, 1, W - 1)), ceiling: x => ground(x) - A.headroom(clamp(x, 1, W - 1)),
      tree: () => shown() ? { x: stand.x, y: treeY, top: treeY - 41 * stand.u } : null, fx, sound, say, boom,
      animals: () => opts.animals?.() !== false, room: live ? 0 : 76,
    }) : null;
    function boom(x, y) {
      const box = host.getBoundingClientRect(), parts = A.blast(x, y + 6, 30); roofAt = 0;
      sound('boom'); flash = .5; rumble = 1; lights.push({ x, y, r: 90, color: '255,170,80', t: 0, life: .35 });
      fx.burst(x, y, ['#ffd84a', '#ff8a2a', '#ff5a4f', '#ffffff'], 30, 150, .6, 60);
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; fx.one('puff', x + Math.cos(a) * 6, y + Math.sin(a) * 5, { vx: Math.cos(a) * rand(30, 80), vy: Math.sin(a) * rand(20, 60) - 14, life: rand(.7, 1.4), drag: .04, big: true, shrink: true, color: pick(['#ffffff', '#cfcad8', '#8f8a9c']) }); }
      crowd()?.debris?.(parts, 0, -3); crowd()?.blast(box.left + x * S, box.top + y * S, 58 * S);
    }

    const rockets = [], lights = [], puddles = [], drops = [];
    let star = null, nextStar = performance.now() + rand(15000, 40000), show = 0, flash = 0, rumble = 0, bolt = null, nextBolt = 0, wet = 0, storm = 0, rainbow = 0, dark = false, soaked = false, nextDrip = 0, nextRain = 0;
    const PATTERNS = ['heart', 'creeper', 'star', 'diamond', 'haha', 'snow'];
    const figure = {}, dots = name => figure[name] ||= (() => { const c = icon(name), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, out = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) out.push([(i / 4) % c.width - 4, Math.floor(i / 4 / c.width) - 4, `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`]); return out; })();
    function launch(x, y) {
      if (rockets.length > 7) return;
      const g = ground(x), lid = g - A.headroom(x);
      rockets.push({ x, y: g - 2, ty: clamp(y, Math.max(10, lid + 4), g - 26), color: pick(FIRE), second: Math.random() < .4 ? pick(FIRE) : null, kind: pick(['ring', 'ring', 'ball', 'willow', 'spark', 'icon', 'icon']), sway: rand(0, 6), t: 0 });
      sound('rocket');
    }
    function blossom(r) {
      const color = i => r.second && i % 2 ? r.second : r.color;
      if (r.kind === 'icon') { const k = rand(15, 19); for (const [dx, dy, c] of dots(pick(PATTERNS))) fx.add({ x: r.x, y: r.y, vx: dx * k + rand(-1, 1), vy: dy * k + rand(-1, 1), life: rand(1.5, 1.9), drag: .02, color: c, size: 2 }); }
      else if (r.kind === 'willow') for (let i = 0; i < 46; i++) { const a = rand(0, 6.283), v = rand(20, 74); fx.add({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 22, life: rand(1.3, 2.2), grav: 46, drag: .3, color: pick(['#ffd84a', '#ffb13b', '#fff3b0']), size: Math.random() < .3 ? 2 : 1 }); }
      else { const n = r.kind === 'ball' ? 64 : 40; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rand(-.04, .04), v = r.kind === 'ring' ? (i % 2 ? 96 : 56) : rand(24, 108); fx.add({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(1, 1.6), drag: .06, color: color(i), size: r.kind === 'ring' || Math.random() < .5 ? 2 : 1 }); } if (r.kind === 'spark') setTimeout(() => { for (let i = 0; i < 5; i++) fx.burst(r.x + rand(-34, 34), r.y + rand(-26, 26), ['#ffffff', r.color], 6, 34, .5, 30); sound('crackle'); }, 420); }
      lights.push({ x: r.x, y: r.y, r: 74, color: '255,240,200', t: 0, life: .5 }); sound('pop'); setTimeout(() => sound('twinkle'), 350); crowd()?.event?.('firework', r.x, r.y); zoo?.event?.('firework', r.x);
    }
    function moveSky(dt, now, s) {
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]; r.t += dt; r.y -= 175 * dt; r.x += Math.sin(r.t * 16 + r.sway) * 14 * dt;
        if (Math.random() < .85) fx.add({ x: r.x + rand(-1, 1), y: r.y + 6, vx: rand(-6, 6), vy: rand(10, 30), life: rand(.3, .6), color: pick(['#ffd9a0', '#ffb13b', '#ffffff']), size: Math.random() < .3 ? 2 : 1 });
        if (r.y > r.ty) continue;
        rockets.splice(i, 1); blossom(r);
      }
      for (let i = lights.length - 1; i >= 0; i--) if ((lights[i].t += dt) > lights[i].life) lights.splice(i, 1);
      if (show > now && Math.random() < dt * 2.4) launch(rand(W * .12, W * .88), rand(H * .1, H * .34));
      const d = new Date();
      if (live && d.getMonth() === 0 && d.getDate() === 1 && d.getHours() === 0 && d.getMinutes() < 2 && localStorage.getItem('osy-ny') !== String(d.getFullYear())) {
        localStorage.setItem('osy-ny', String(d.getFullYear())); show = now + 70000; say(t('С Новым годом!'), W / 2, H * .3);
      }
      if (live && !star && s.phase === 'night' && !s.cover && !rainy() && !lone(s) && now > nextStar && roof(W / 2) > 20) {
        const dir = Math.random() < .5 ? -1 : 1;
        star = { x: dir < 0 ? rand(W * .5, W * .95) : rand(W * .05, W * .5), y: rand(H * .05, H * .2), vx: dir * rand(110, 150), vy: rand(26, 44), born: now }; crowd()?.event?.('star', star.x + star.vx, star.y);
      }
      if (star) { star.x += star.vx * dt; star.y += star.vy * dt; if (Math.random() < .5) fx.add({ x: star.x, y: star.y, vx: rand(-8, 8), vy: rand(2, 16), life: rand(.3, .7), color: pick(['#fff2a8', '#ffffff', '#bfe0ff']) }); if (now - star.born > 1700) { star = null; nextStar = now + rand(20000, 60000); } }
      moveWeather(dt, now, s);
      flash = Math.max(0, flash - dt * 2.2); rumble = Math.max(0, rumble - dt * 2.6);
    }

    const snowfall = s => s.biome === 'snow';
    function moveWeather(dt, now, s) {
      const rain = rainy(), heavy = data.weather === 'storm', snow = snowfall(s);
      wet += clamp((rain ? 1 : 0) - wet, -dt / 2.2, dt / 2.2); storm += clamp((rain && heavy ? 1 : 0) - storm, -dt / 2, dt / 2);
      if (rain !== soaked) { soaked = rain; crowd()?.event?.(rain ? 'rain' : 'clear', W / 2, 0); if (rain) pour(); else if (!snow && s.phase !== 'night' && !s.cover) rainbow = now + 30000; }
      const want = s.cover && !rain ? 0 : Math.round(W * (heavy ? .72 : .36) * wet * (snow ? 1.9 : 1)), shades = want ? people().filter(p => p.standing || p.shade).map(p => p.shade || { x0: p.x - 13, x1: p.x + 13, y: p.top }) : [];
      while (drops.length < want) drops.push({ x: rand(0, W + 26), y: rand(-H, 0), v: rand(230, 310), near: Math.random() < .6, a: rand(0, 6) });
      if (drops.length > want) drops.length = want;
      const wind = heavy ? .3 : .16;
      for (const p of drops) {
        if (snow) { p.y += p.v * (heavy ? .34 : .13) * dt; p.x += (Math.sin(now / 700 + p.a) * 9 - (heavy ? 96 : 8)) * dt; } else { p.y += p.v * dt; p.x -= p.v * wind * dt; }
        const shade = p.near && shades.find(q => p.x > q.x0 && p.x < q.x1 && p.y > q.y && p.y < q.y + 14), end = shade ? shade.y : roof(p.x) || -1;
        if (p.y < end && p.x > -4) continue;
        if (!snow && p.near && p.x > 0 && p.x < W && p.y > 0 && end > 2 && Math.random() < .5) for (let i = 0; i < 2; i++) fx.add({ x: p.x, y: end - 1, vx: rand(-16, 16), vy: -rand(12, 30), life: rand(.14, .3), color: '#cfe6ff', grav: 160 });
        p.x = rand(0, W + (snow && heavy ? 60 : 26)); p.y = rand(-26, 0);
      }
      for (let i = puddles.length - 1; i >= 0; i--) { const p = puddles[i]; p.k = clamp(p.k + (rain ? dt / 9 : -dt / 16), 0, 1); if (!rain && !p.k) puddles.splice(i, 1); }
      if (rain && !snow && wet > .4 && now > nextRain) { nextRain = now + rand(2600, 3800); sound('rain'); }
      if (rain && heavy && now > nextBolt) { nextBolt = now + rand(5000, 13000); thunder(now); }
      if (s.world && !A.open() && now > nextDrip) { nextDrip = now + rand(2600, 7000); const span = A.span() || [0, W], x = rand(span[0], span[1]), g = ground(x), y = g - A.headroom(x); if (y > 4 && y < g - 20) fx.add({ x, y: y + 1, vy: 4, grav: 260, life: Math.sqrt((g - y) * 2 / 260), color: '#8fd0ff', size: 2 }), setTimeout(() => { for (let i = 0; i < 4; i++) fx.add({ x, y: g - 1, vx: rand(-18, 18), vy: -rand(12, 28), grav: 160, life: .3, color: '#bfe6ff' }); sound('drip'); }, Math.sqrt((g - y) * 2 / 260) * 1000); }
    }
    function pour() {
      puddles.length = 0; const s = sky(); if (!s || snowfall(s)) return;
      for (let i = 0; i < 40 && puddles.length < W / 70; i++) { const x = rand(16, W - 16), w = rand(7, 14), g = ground(x); if (roof(x) >= g - 2 && [-w, -w / 2, w / 2, w].every(d => ground(x + d) === g) && !puddles.some(p => Math.abs(p.x - x) < 44)) puddles.push({ x: Math.round(x), w, k: 0, a: rand(0, 6) }); }
    }
    function thunder(now) {
      const tall = A.perches(), hit = tall.length && Math.random() < .3 ? pick(tall) : null, x = hit ? hit.x : rand(W * .1, W * .9), y1 = hit ? hit.y + 4 : roof(x); if (y1 < 12) { flash = .3; return; }
      const pts = [[x + rand(-20, 20), -4]], twigs = []; while (pts.at(-1)[1] < y1 - 12) { const [px, py] = pts.at(-1); pts.push([px + (x - px) * .25 + rand(-9, 9), py + rand(8, 15)]); if (Math.random() < .3) twigs.push([...pts.at(-1), rand(-20, 20), rand(8, 22)]); } pts.push([x, y1]);
      bolt = { pts, twigs, t0: now, until: now + 300 }; flash = .6; lights.push({ x, y: y1, r: 70, color: '215,225,255', t: 0, life: .5 }); fx.burst(x, y1, ['#ffffff', '#ffe98a', '#a9c8ff'], 16, 90, .6, 160);
      if (hit) { const b = A.block(hit.x, hit.y + 5); if (b?.kind === 'leaf') { crowd()?.debris?.(A.smash(b), 0, -2); roofAt = 0; } }
      setTimeout(() => { sound('thunder'); crowd()?.event?.('thunder', x, y1); zoo.event?.('thunder', x); }, rand(120, 700));
    }
    let bank = null;
    function backdrop(g, w, h, drift) {
      const s = sky(); if (!s || s.cover || lone(s)) return; const now = performance.now(), night = s.phase === 'night';
      if (night && wet < .5 && (s.biome === 'snow' || s.biome === 'taiga')) {
        for (let r = 0; r < 2; r++) for (let x = 0; x < w; x += 2) { const a = x * .021 + r * 2.2, y = h * (.12 + r * .07) + Math.sin(a + drift * .16) * 9 + Math.sin(a * 2.7 - drift * .11) * 4, tall = 18 + Math.sin(a * 1.6 + drift * .23) * 9, k = (.5 + .5 * Math.sin(a * 1.1 - drift * .3)) * (1 - wet * 2); const veil = g.createLinearGradient(0, y - tall, 0, y + 5), [c1, c2, c3] = r ? ['208,138,255', '138,140,255', '176,255,216'] : ['154,123,255', '92,184,232', '138,255,193']; veil.addColorStop(0, `rgba(${c1},0)`); veil.addColorStop(.45, `rgba(${c2},.2)`); veil.addColorStop(.85, `rgba(${c3},.4)`); veil.addColorStop(1, `rgba(${c3},0)`); g.globalAlpha = Math.max(0, k); g.fillStyle = veil; g.fillRect(x, y - tall, 2, tall + 5); }
        g.globalAlpha = 1;
      }
      if (rainbow > now) {
        const k = Math.min(1, (rainbow - now) / 6000, 1 - (rainbow - now - 26000) / 4000);
        const R = Math.min(w * .46, h * .9); g.globalAlpha = clamp(k, 0, 1) * .42; g.lineWidth = 4.1;
        ['#ff6b6b', '#ffb14a', '#ffe66b', '#7be07b', '#6cc4ff', '#b48aff'].forEach((color, i) => { g.strokeStyle = color; g.beginPath(); g.arc(w * .44, h * .98, R - i * 4 - 2, Math.PI, 0); g.stroke(); }); g.globalAlpha = 1;
      }
      if (wet > .02) {
        g.globalAlpha = wet * (.46 + storm * .24); g.fillStyle = night ? '#0b1026' : mix('#7d8da6', '#38415e', storm); g.fillRect(0, 0, w, h);
        bank ||= [0, 1, 2, 3, 4, 5, 6].map(i => ({ img: cloud(92 + i * 13, i * 7 + 3, '#8c97ae', '#5b6682'), dim: cloud(92 + i * 13, i * 7 + 3, '#454d68', '#262c44'), x: i * 71, y: [-8, -2, -11, 3, -6, 1, -9][i], v: 2.2 + (i % 3) }));
        for (const c of bank) { const x = (c.x + drift * c.v) % (w + 190) - 180; g.globalAlpha = wet * .95; g.drawImage(night || storm > .5 ? c.dim : c.img, x, c.y - (1 - wet) * 24); }
        g.globalAlpha = 1;
      }
    }

    const air = [];
    function drawAir(g, now, dt, s) {
      if (s.cover) return;
      const cave = s.world && !A.open(), night = s.phase === 'night', kind = lone(s) ? 'ember' : cave ? 'dust' : wet > .3 ? '' : night ? ['plains', 'cherry', 'taiga', 'ocean'].includes(s.biome) && 'fly' : s.biome === 'cherry' ? 'petal' : s.biome === 'plains' || s.biome === 'taiga' ? 'leaf' : s.biome === 'snow' ? 'glint' : 'dust', want = Math.round(({ ember: 34, fly: 18, petal: 34, leaf: 9, dust: 12, glint: 12 }[kind] || 0) * clamp(W / 360, .5, 1.6));
      if (air.length < want && Math.random() < .35) { const x = rand(-4, W); air.push({ kind, x, y: kind === 'petal' || kind === 'leaf' ? rand(H * .06, H * .4) : ground(x) - (kind === 'glint' ? 1 : rand(3, 62)), a: rand(0, 6), t: 0, life: kind === 'glint' ? rand(.8, 1.6) : rand(6, 11) }); }
      const at = pen(g);
      for (let i = air.length - 1; i >= 0; i--) {
        const p = air[i]; p.t += dt; if (p.t > p.life || p.x > W + 8 || (p.kind !== kind && p.t < p.life - 1 && (p.life = p.t + 1))) { if (p.t > p.life || p.x > W + 8) { air.splice(i, 1); continue; } }
        const fade = Math.min(1, p.t * 2, (p.life - p.t) * 2);
        if (p.kind === 'fly') {
          p.x += Math.sin(now / 900 + p.a * 5) * 11 * dt; p.y += Math.cos(now / 700 + p.a * 3) * 8 * dt;
          const on = fade * clamp(.55 + .6 * Math.sin(now / 330 + p.a * 9), 0, 1), { x, y } = p; g.globalAlpha = on * .12; for (const r of [4.4, 3.2, 2.2]) disc(g, '#c8ff6a', x, y, r); g.globalAlpha = on; disc(g, '#eaffa0', x, y, 1);
        } else if (p.kind === 'ember') { p.y -= 11 * dt; p.x += Math.sin(now / 600 + p.a) * 6 * dt; g.globalAlpha = fade * .9; disc(g, s.biome === 'end' ? (p.a > 3 ? '#d9a5ff' : '#9a6bff') : p.a > 3 ? '#ffb04a' : '#ff5a2a', p.x, p.y, p.a > 4 ? 1.1 : .65); }
        else if (p.kind === 'dust') { p.x += 3 * dt; p.y += Math.sin(now / 1100 + p.a) * 2 * dt; g.globalAlpha = fade * .4; disc(g, '#fff4d0', p.x, p.y, .6); }
        else if (p.kind === 'glint') { g.globalAlpha = Math.sin(clamp(p.t / p.life, 0, 1) * Math.PI); disc(g, '#ffffff', p.x, p.y, 1.8, .35); disc(g, '#ffffff', p.x, p.y, .35, 1.8); }
        else {
          const end = ground(p.x) - 1; if (p.y < end) { p.y += (10 + Math.cos(now / 420 + p.a) * 5) * dt; p.x += (9 + Math.sin(now / 500 + p.a) * 13) * dt; } else p.y = end;
          g.globalAlpha = fade; at.put(shape('leaf', p.a > 3.4, p.kind === 'petal' ? (p.a > 3 ? '#ff9fc8' : '#ffd0e4') : s.biome === 'taiga' ? '#5a9a5a' : p.a > 3 ? '#8fce4a' : '#e0b040'), p.x, p.y, p.y < end ? Math.sin(now / 360 + p.a) * 1.2 : 0);
        }
      }
      g.globalAlpha = 1;
    }

    function draw(now, dt, s) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.imageSmoothingEnabled = false;
      const tree = shown(), snowy = opts.snowy?.() !== false && !lone(s), night = s.phase === 'night';
      if (!alive) { if (tree) { drawTree(ctx, now, snowy); dusk(ctx, s); if (data.lights) drawLights(ctx, now, night); } return; }
      if (star) { const x = star.x, y = star.y, len = 22, k = Math.min(1, (now - star.born) / 200, (star.born + 1700 - now) / 300); for (let i = 1; i < len; i++) { ctx.globalAlpha = (1 - i / len) * .7 * k; disc(ctx, i < 8 ? '#fff6c8' : '#bfe0ff', x - Math.sign(star.vx) * i, y - i * star.vy / Math.abs(star.vx), 1.2 * (1 - i / len) + .2); } ctx.globalAlpha = k; pen(ctx).put(shape('star', true), x, y, now / 160); ctx.globalAlpha = 1; }
      if (tree) { drawTree(ctx, now, snowy); if (giftReady()) drawGift(ctx, now); }
      for (const p of puddles) { const w = p.w * ease(p.k); if (w < 2) continue; const y = ground(p.x); disc(ctx, '#2f5f9e', p.x, y + 1.5, w - 1, 1.7); disc(ctx, '#4f8fd6', p.x, y + 1.1, w, 1.5); disc(ctx, '#a9dcff', p.x, y + .6, w * .86, .6); if (rainy()) { const k = (now / 700 + p.a) % 1; ctx.strokeStyle = `rgba(255,255,255,${(1 - k).toFixed(2)})`; ctx.lineWidth = .6; ctx.beginPath(); ctx.ellipse(p.x, y + 1, k * w * .8, k * 1.3, 0, 0, 6.2832); ctx.stroke(); } }
      zoo.draw(ctx, now);
      dusk(ctx, s, wet > .05 ? ['#141a38', .16 * wet + .16 * storm] : null, [...A.glows(), ...(A.lights?.() || []), ...(tree && data.lights ? [{ x: stand.x, y: treeY - 20 * stand.u, wide: 30 * stand.u, k: .4 }] : [])]);
      if (wet > .02) { const end = A.line?.() ?? H, k = wet * .14 + storm * .16, veil = ctx.createLinearGradient(0, end - 34, 0, end); veil.addColorStop(0, `rgba(16,22,48,${k.toFixed(3)})`); veil.addColorStop(1, 'rgba(16,22,48,0)'); ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = veil; ctx.fillRect(0, 0, canvas.width, end); ctx.globalCompositeOperation = 'source-over'; }
      if (tree && data.lights) drawLights(ctx, now, night || storm > .3);
      zoo.glow?.(ctx, now);
      drawFront(now, dt, s);
    }
    function drawFront(now, dt, s) {
      const g = top, at = pen(g); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, over.width, over.height); g.imageSmoothingEnabled = false;
      drawAir(g, now, dt, s);
      zoo.front?.(g, now);
      if (lid) { lid.t += dt; lid.v += 300 * dt; lid.y += lid.v * dt; lid.x += lid.vx * dt; if (lid.t > 2 || lid.y > ground(lid.x) + 4) lid = null; else { at.put(giftArt(lid.n).lid, lid.x, lid.y, lid.t * 7); at.put(giftArt(lid.n).bow, lid.x, lid.y - 3, lid.t * 7); } }
      if (prize) { prize.t += dt; const k = prize.t; if (k > 2.4) prize = null; else { const s2 = pop(clamp(k / .4, 0, 1)) * 2.4 * clamp((2.4 - k) * 4, 0, 1); g.globalAlpha = .5; g.fillStyle = '#fff3b0'; for (let i = 0; i < 8; i++) { const a = i * .785 + k; line(g, prize.x + Math.cos(a) * 14, prize.y + Math.sin(a) * 14, prize.x + Math.cos(a) * 21, prize.y + Math.sin(a) * 21, 2); } g.globalAlpha = 1; at.put(toyArt(prize.k), prize.x, prize.y - 7 - Math.sin(k * 3) * 2, Math.sin(k * 5) * .2, s2, s2); } }
      for (const r of rockets) { at.put(rocketArt(r.color), r.x, r.y, Math.sin(r.t * 16 + r.sway) * .12); disc(g, Math.floor(now / 40) % 2 ? '#ffd84a' : '#ff8a2a', r.x, r.y + 7.4, 1.1, 2.2); }
      for (const o of lights) { const k = 1 - o.t / o.life, glow = g.createRadialGradient(o.x, o.y, 2, o.x, o.y, o.r); glow.addColorStop(0, `rgba(${o.color},${(.55 * k).toFixed(3)})`); glow.addColorStop(1, `rgba(${o.color},0)`); g.fillStyle = glow; g.fillRect(o.x - o.r, o.y - o.r, o.r * 2, o.r * 2); }
      fx.draw(g);
      if (drops.length) {
        const snow = snowfall(s), lean = data.weather === 'storm' ? 2 : 1;
        for (const p of drops) { if (p.y > (roof(p.x) || -1)) continue; const { x, y } = p; if (snow) disc(g, p.near ? '#ffffff' : 'rgba(225,238,250,.7)', x, y, p.near ? 1.05 : .65); else stroke(g, p.near ? 'rgba(190,220,255,.8)' : 'rgba(150,185,235,.45)', [[x, y + 2], p.near && lean > 1 ? [x + 2.4, y - 6] : [x + 1, y - 4]], p.near ? .7 : .5); }
      }
      if (bolt && now < bolt.until) {
        const blinkOn = Math.floor((now - bolt.t0) / 50) !== 2; if (blinkOn) for (const [color, w] of [['rgba(150,170,255,.55)', 5], ['#ffffff', 2]]) { stroke(g, color, bolt.pts, w); if (w < 5) for (const [x, y, dx, dy] of bolt.twigs) stroke(g, color, [[x, y], [x + dx, y + dy]], .9); }
      }
      if (flash > 0) { g.fillStyle = `rgba(240,244,255,${(flash * .8).toFixed(3)})`; g.fillRect(0, 0, over.width, over.height); }
    }
    const rocketArt = color => toys['rocket' + color] ||= part(pixels(['..a..', '.awa.', '.awa.', '.www.', '.www.', '.awa.', 'aawaa', 'a.k.a'], { a: color === '#ffffff' ? '#ff5a4f' : color, w: '#f4f6fb', k: '#4a4f6a' }), 2.5, 2);

    let last = 0, painted = 0;
    function frame(now) {
      if (document.hidden) { last = 0; window.osyWhenSeen(() => requestAnimationFrame(frame)); return; }
      requestAnimationFrame(frame);
      if (!host.offsetParent || host.classList.contains('gaming')) { last = 0; return; }
      if (now - painted < (calm.matches ? 500 : document.hasFocus() ? 32 : 100)) return;
      const dt = last ? Math.min(.1, (now - last) / 1000) : 1 / 30; last = painted = now;
      if (!measure()) return;
      const s = sky(); if (!s) return;
      dark = s.phase === 'night' || (rainy() && data.weather === 'storm') || (s.world && !A.open());
      if (!calm.matches) { zoo.step(dt, now); moveSky(dt, now, s); }
      wobble.step(dt, 0); flick.step(dt, 0); if (shown()) dropTree(dt); fx.step(dt, ground);
      draw(now, dt, s);
      const shift = rumble > .02 && !calm.matches ? `translate(${Math.round(Math.sin(now / 22) * rumble * 3) * S}px, ${Math.round(Math.cos(now / 17) * rumble * 2) * S}px)` : ''; if (host.firstElementChild && shift !== shaken) { shaken = shift; for (const el of [canvas, over, scene.canvas]) if (el) el.style.transform = shift; }
    }
    let shaken = '';
    function moved() { stand = undefined; roofAt = 0; puddles.length = 0; air.length = 0; rainbow = 0; if (soaked) pour(); zoo?.moved?.(); }

    let tool = 'hand', toyKind = 0, press = null, prize = null;
    const me = () => people().find(p => p.me);
    function grab(x, y, button, now) {
      const right = button === 2, s = sky();
      if (!right && tool === 'hand') {
        const c = zoo.at(x, y);
        if (c?.hostile) { zoo.hit(c, (Math.sign(c.x - (me()?.x ?? x)) || 1) * 5, now); return {}; }
        if (star && Math.hypot(x - star.x, y - star.y) < 14) {
          fx.burst(star.x, star.y, ['#fff2a8', '#ffd84a', '#ffffff'], 30, 90, 1, 30); for (let i = 0; i < 6; i++) fx.one('star', star.x, star.y, { vx: rand(-50, 50), vy: rand(-60, 20), big: i % 2 === 0, life: 1 }); sound('star');
          data.stars++; save(); say(t('Поймана падающая звезда! Всего: {{count}}', { count: data.stars }), star.x, star.y + 10); star = null; nextStar = now + rand(20000, 60000); opts.onStat?.(); return {};
        }
        if (c) { zoo.poke(c, now); return {}; }
      }
      if (shown()) {
        const { x: tx, u } = stand, g = treeY, high = g - 41 * u, gift = giftSpot();
        if (!right && giftReady() && Math.abs(x - gift.x) <= 11 && y >= gift.y - 20 && y <= gift.y + 1) { openGift(gift.x, gift.y); return {}; }
        if (!right && Math.abs(x - tx) <= 8 && y >= high - 12 && y <= high + 3) { data.lights = !data.lights; save(); flick.kick(9); wobble.kick(2.4); fx.burst(tx, high - 4, ['#fff2a8', '#ffd84a'], 10, 40, .6, 20); sound(data.lights ? 'toggleOn' : 'toggleOff'); return {}; }
        const r = Math.round((g - y) / u - 6), wide = girth(r);
        if (r >= 0 && r < TREE_H && Math.abs(x - tx) <= (wide + 1.5) * u) {
          if (tool === 'toys') {
            const dx = clamp(Math.round((x - tx) / u), -wide + 1, wide - 1) || 0, dy = clamp(Math.round((y - g) / u), -42, -6), near = data.toys.findIndex(([a, b]) => Math.abs(a - dx) <= 1.6 && Math.abs(b - dy) <= 2);
            if (near >= 0) { data.toys.splice(near, 1); sound('remove'); wobble.kick(1.6); }
            else if (!right && data.toys.length < 40) { data.toys.push([dx, dy, toyKind]); sound('pick'); wobble.kick(2.2); fx.burst(x, y, ['#fff2a8', '#ffffff'], 6, 26, .5, 20); }
            save(); return {};
          }
          if (!right) { shake(now); return {}; }
        }
      }
      if (right || tool !== 'hand') return tool !== 'hand' ? {} : null;
      if (s?.sun) {
        const sun = s.sun, cx = x * S, cy = y * S;
        if (cx > sun.x - 12 && cx < sun.x + sun.size + 12 && cy > sun.y - 12 && cy < sun.y + sun.size + 12) { cycleWeather((sun.x + sun.size / 2) / S, (sun.y + sun.size) / S + 8); return {}; }
      }
      return null;
    }
    function setWeather(name) { data.weather = name; window.osyWinter?.hush(name !== 'auto'); nextBolt = performance.now() + 1600; }
    const WEATHER = { auto: 'как обычно', clear: 'ясно', rain: 'дождь', storm: 'гроза' }, SNOWY = { rain: 'снегопад', storm: 'метель' };
    function cycleWeather(x, y) {
      const order = Object.keys(WEATHER), s = sky();
      setWeather(order[(order.indexOf(data.weather) + 1) % order.length]);
      say(t('Погода: {{name}}', { name: t((s && snowfall(s) && SNOWY[data.weather]) || WEATHER[data.weather]) }), x, y + 14);
      sound('pick'); save();
    }
    function openGift(x, y) {
      const n = new Date().getDate() % WRAPS.length;
      data.gift = dayKey(); data.gifts++; lid = { x, y: y - 12, v: -170, vx: rand(-34, 34), t: 0, n };
      fx.burst(x, y - 8, FIRE, 46, 130, 1.3, 150); for (let i = 0; i < 5; i++) fx.one('star', x, y - 10, { vx: rand(-44, 44), vy: -rand(30, 80), big: i % 2 === 0, life: 1.1 }); wobble.kick(3); sound('gift');
      const pal = me(); if (pal) crowd()?.react?.(pal.id, 'happy', 2600);
      if (data.kinds < TOYS.length) { data.kinds++; toyKind = data.kinds - 1; prize = { k: toyKind, x, y: y - 40, t: 0 }; say(t('В подарке новая игрушка: {{name}}. Повесьте её на ёлку инструментом «Игрушки».', { name: t(TOYS[data.kinds - 1][1]) }), x, y - 40); drawPicker(); }
      else { show = performance.now() + 7000; say(t('В подарке салют!'), x, y - 24); }
      save(); opts.onStat?.();
    }

    let tools = null, picker = null;
    const TOOLS = [['hand', 'Рука', 'hand'], ['toys', 'Игрушки', 'bauble']];
    const toyIcon = k => { const [c, g] = sheet(11, 11), p = toyArt(k); g.drawImage(p.whole, Math.round((11 - p.w) / 2), Math.round((11 - p.h) / 2)); return c.toDataURL(); };
    function drawTools() {
      tools.innerHTML = TOOLS.map(([id, name, icon]) => `<button type="button" data-yard-tool="${id}" class="${tool === id ? 'on' : ''}" title="${t(name)}" aria-label="${t(name)}" aria-pressed="${tool === id}"><img class="px" src="${window.osyPixels.icon(icon)}" alt=""></button>`).join('')
        + `<button type="button" data-yard-help title="${t('Что можно делать во дворе')}" aria-label="${t('Что можно делать во дворе')}"><img class="px" src="${window.osyPixels.icon('help')}" alt=""></button>`;
      drawPicker();
    }
    function drawPicker() {
      if (!picker) return;
      const items = tool === 'toys' ? TOYS.slice(0, data.kinds).map(([, name], k) => [k, name, toyIcon(k), k === toyKind]) : [];
      picker.hidden = !items.length;
      picker.innerHTML = items.map(([k, name, src, on]) => `<button type="button" data-yard-pick="${k}" class="${on ? 'on' : ''}" title="${t(name)}" aria-label="${t(name)}"><img src="${src}" alt=""></button>`).join('')
        + (items.length ? `<span>${t('Нажмите на ёлку, чтобы повесить. На игрушку — чтобы снять.')}</span>` : '');
    }
    function setTool(next) { tool = next; host.dataset.yardTool = next; drawTools(); }

    if (alive) { A.behind = backdrop; requestAnimationFrame(frame); }
    if (live) {
      tools = document.createElement('div'); tools.className = 'yard-tools'; tools.setAttribute('role', 'toolbar'); tools.setAttribute('aria-label', t('Двор'));
      picker = document.createElement('div'); picker.className = 'yard-picker'; picker.hidden = true;
      host.append(tools, picker);
      setTool('hand');
      tools.onclick = e => { const b = e.target.closest('[data-yard-tool]'); if (b) setTool(b.dataset.yardTool === tool && tool !== 'hand' ? 'hand' : b.dataset.yardTool); if (e.target.closest('[data-yard-help]')) opts.onHelp?.(); };
      picker.onclick = e => { const b = e.target.closest('[data-yard-pick]'); if (!b) return; toyKind = +b.dataset.yardPick; drawPicker(); };
      addEventListener('keydown', e => { if (e.key === 'Escape' && tool !== 'hand' && host.offsetParent) setTool('hand'); });
      const BLOCKED = '.folk, button, a, input, select, textarea, .ground, .menu, .game, .yard-tools, .yard-picker, .yard-say, dialog';
      const at = e => { const b = host.getBoundingClientRect(); return [(e.clientX - b.left) / S, (e.clientY - b.top) / S]; };
      const underFolk = e => {
        if (e.button !== 0 || !e.target.closest('.folk') || !host.contains(e.target) || !measure()) return null;
        return zoo.at(...at(e));
      };
      addEventListener('pointerdown', e => {
        const pet = underFolk(e);
        if (pet) { const now = performance.now(); if (pet.hostile) zoo.hit(pet, (Math.sign(pet.x - (me()?.x ?? pet.x)) || 1) * 5, now); else zoo.poke(pet, now); press = { claim: {}, id: e.pointerId }; e.stopPropagation(); e.preventDefault(); return; }
        if ((e.button !== 0 && e.button !== 2) || !host.contains(e.target) || e.target.closest(BLOCKED) || host.classList.contains('gaming') || !host.offsetParent || !measure() || !sky()) return;
        const [x, y] = at(e), now = performance.now(), claim = grab(x, y, e.button, now);
        press = { x, y, t: now, id: e.pointerId, claim, cx: e.clientX, cy: e.clientY, button: e.button };
        if (claim) { e.stopPropagation(); e.preventDefault(); }
      }, true);
      const release = e => {
        if (!press || e.pointerId !== press.id) return;
        const p = press; press = null;
        if (p.claim) return;
        const [x, y] = at(e);
        if (e.type === 'pointerup' && p.button === 0 && tool === 'hand' && performance.now() - p.t < 350 && Math.hypot(e.clientX - p.cx, e.clientY - p.cy) < 6 && y < ground(x) - 3) launch(x, y);
      };
      addEventListener('pointerup', release, true);
      addEventListener('pointercancel', release, true);
      host.addEventListener('contextmenu', e => { if (tool === 'toys') e.preventDefault(); });
      window.osyWinter?.hush(data.weather !== 'auto');
    }

    function hit(sx, sy, vx) {
      if (!live || !W || !host.offsetParent) return false;
      const b = host.getBoundingClientRect(), x = (sx - b.left) / S, y = (sy - b.top) / S, c = zoo.at(x, y); if (!c) return false;
      fx.burst(x, y, ['#ffffff', '#d5e8f7', '#a9cdee'], 10, 60, .6, 170); zoo.hit(c, clamp(vx / S, -9, 9) || 1, performance.now()); return true;
    }
    function summary() { return { t: data.toys.slice(0, 30).map(x => x.slice()), l: data.lights ? 1 : 0, tr: opts.decor?.() !== false ? 1 : 0 }; }
    function showData(d) { data = normalize({ toys: d?.t || [], lights: !!d?.l }); data.tree = !!d?.tr; stand = undefined; paint(); }
    function paint() { if (!measure()) return; const s = sky(); if (s) draw(performance.now(), 0, s); }
    if (!alive) new ResizeObserver(() => { stand = undefined; paint(); }).observe(host);
    function spot(name) {
      if (!alive || !W) return null;
      if (name === 'weather') { const s = sky(); return !s || lone(s) ? 'clear' : rainy() ? snowfall(s) ? 'snow' : data.weather : opts.snowy?.() !== false && data.weather === 'auto' ? 'snow' : 'clear'; }
      if (name === 'zoo') return zoo;
      if (name !== 'tree' || !shown()) return null;
      const b = host.getBoundingClientRect();
      return { x: b.left + stand.x * S, top: b.top + (treeY - 41 * stand.u) * S };
    }

    return {
      hit, summary, weather: setWeather, paint, show: showData, setTool, refresh: () => { if (tools) drawTools(); }, say, spot, place(healed) { if (healed) roofAt = 0; else moved(); },
      beat() { data.mobs++; save(); opts.onStat?.(); }, stats: () => ({ stars: data.stars, mobs: data.mobs, gifts: data.gifts }),
      debug: { spawn: (kind, x) => zoo.spawn(kind || 'zombie', x), launch, star: () => { star = { x: W * .3, y: H * .1, vx: 140, vy: 40, born: performance.now() }; }, zoo: () => zoo.list().filter(c => !c.hostile).map(c => ({ kind: c.kind, x: Math.round(c.x), y: Math.round(c.y), mode: c.mode })), mobs: () => zoo.list().filter(c => c.hostile).map(c => ({ kind: c.kind, x: Math.round(c.x), hp: c.hp, mode: c.mode })), data: () => data, W: () => W, H: () => H, S: () => S, ground, tree: () => stand, shake: () => stand && shake(performance.now()), boom, weather: setWeather, flash: () => flash, rainbow: () => { rainbow = performance.now() + 28000; }, zooApi: () => zoo },
    };
  }

  window.osyYard = { create, TOYS };
})();
