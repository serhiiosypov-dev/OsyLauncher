(() => {
const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const DAY = 18, NIGHT = 4;
const W = 720, H = 264, ALL = 480, SKIP = 160, FILM_X = 360, LOOP = 3000;
const A = window.osyArt, MINI = window.osyMini, MOODS = MINI.MOODS, TAU = Math.PI * 2, { clamp, ease } = A;
function landscape(hour, id, lights) {
  const S = osyScene.fit(W + SKIP, H, [450, 165]), w = Math.ceil((W + SKIP) / S), h = Math.ceil(ALL / S), line = h - Math.round((ALL - H) / S), off = Math.round(SKIP / S), phase = hour > 6 && hour < 20 ? 'day' : 'night';
  const L = osyScene.compose({ w, h, line, key: 'plains', id, hour, phase, base: '#2b2d31', cover: false, flat: false, low: 60, world: null });
  L.clouds = L.clouds.filter(c => { const x = c.x % (w + 200) - 150 - off; return x > 230 || x + c.img.osyW < 0 || c.y > 60; });
  const canvas = make(1, 1), all = osyFine.stage(canvas, w, h, S); osyScene.render(all, L, w, h, { lights: lights?.map(l => ({ ...l, x: l.x + off })) });
  const [part, g] = osyFine.sheet(w - off, h, canvas.osyD), ground = []; g.drawImage(canvas, -off, 0); for (let x = 0; x < w - off; x++) ground[x] = L.land.ground(x + off);
  return { canvas: part, ground, sky: { phase, biome: 'plains', cover: false } };
}
let rng = 1; const rnd = () => (rng = rng * 16807 % 2147483647) / 2147483647;
const wave = (t, n, shift = 0) => Math.sin((t * n + shift) * TAU), limb = (r, x = 0, y = 0, more) => ({ r, x, y, ...more });
const blinks = (t, at) => Math.abs(((t - at) % 1 + 1) % 1 - .02) < .025, face = (mood, t, at) => blinks(t, at) ? { ...MOODS[mood], eyes: 'closed' } : MOODS[mood];
const REST = { tilt: 0, hx: 0, hy: 0, hr: 0, ear: 0, lag: 0, tail: 0, arm: 0, arm2: 0, wing: 0, sy: 1 };
const beast = (g, kind, v, x, y, more = {}) => osyCritterArt.show(g, { kind, v, dir: 1, pose: 'stand', mood: 'open', look: 0, mouth: 0, swing: 0, thin: 1, shine: [], ...more, q: { ...REST, ...more.q } }, x, y, 0);
function stride(n) {
  const part = n % 1, side = Math.floor(n) % 2 ? -1 : 1, s = Math.sin(part * Math.PI), a = Math.cos(part * Math.PI) * side;
  return { up: s * 4.6, sy: .95 + s * .09, sx: 1.035 - s * .06, lean: .07, head: { r: side * s * .04 }, legN: limb(a * .8), legF: limb(-a * .8), armN: limb(-a), armF: limb(a) };
}
function patrol(t, steps) {
  const go = .38, half = t < .5 ? 0 : 1, u = (t % .5) / go, k = clamp(u, 0, 1);
  return { k: half ? 1 - k : k, step: k * steps, still: u >= 1, turn: clamp((u - 1) / (.5 / go - 1), 0, 1), dir: half ? -1 : 1 };
}
function actor(g, model, x, y, pose) { A.shadow(g, x, y, 20, pose.up || 0); return MINI.draw(g, model, x, y, pose); }
const plank = (w, h, color, marks = []) => { const c = make(w, h), x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h); x.fillStyle = A.tone(color, .3); x.fillRect(0, 0, w, 1); x.fillStyle = A.tone(color, -.3); x.fillRect(0, h - 1, w, 1); for (const [mx, my, mw, mh, mc] of marks) { x.fillStyle = mc; x.fillRect(mx, my, mw, mh); } return A.part(c, w / 2, h / 2); };
let wood = null;
function campfire(g, x, y, t) {
  wood ||= { log: plank(17, 4, '#9a6236', [[0, 0, 2, 4, '#e2b06a'], [5, 2, 4, 1, '#6d4522'], [11, 1, 3, 1, '#6d4522']]), stones: [plank(5, 4, '#a19eb0'), plank(6, 4, '#8d8a9c')] };
  const p = A.pen(g); [-11, 11, -7, 7].forEach((d, i) => p.put(wood.stones[i % 2], x + d, y - 1)); p.put(wood.log, x - 1, y - 3, .3); p.put(wood.log, x + 1, y - 3, -.3);
  const tall = []; for (let i = -6; i <= 6; i++) tall.push(Math.max(0, (1 - Math.abs(i) / 7.4) * 18 + wave(t, 5, i * .27) * 2.6 + wave(t, 8, i * .14) * 2));
  const row = (color, k, wide, grow) => A.flame(g, color, x, y - 4, tall, k, wide, grow);
  row('#7d1626', 1, 6, 1); row('#ff4a2c', 1, 6); row('#ff9a2b', .7, 5); row('#ffe14d', .44, 3); row('#fff8cf', .22, 1);
}
const rise = (t, count, draw) => { for (let i = 0; i < count; i++) draw((t + i / count) % 1, i); };
const sprite = (g, name, big, color, x, y) => A.pen(g).put(A.shape(name, big, color), x, y);
const dot = (g, color, x, y, w = 1, h = 1) => A.disc(g, color, x + w / 2, y + h / 2, w * .58, h * .58);

function welcome({ ground, from, to, model }) {
  const at = x => ground[clamp(Math.round(x), 0, ground.length - 1)], walkX = from + 37, greet = from + 105, guitar = from + 143;
  const moths = [0, 1].map(i => ({ x: from + 24 + i * 78, ph: rnd(), v: i * 2 })), birds = [0, 1, 2].map(i => ({ y: 10 + i * 8 + rnd() * 4, ph: i / 3 + rnd() * .1 }));
  return {
    back(g, t) {
      for (const b of birds) { const u = (t + b.ph) % 1, x = to + 10 - u * (to - from + 30), y = b.y + wave(t, 2, b.ph) * 1.5, up = Math.floor(t * 12 + b.ph * 10) % 2; A.stroke(g, '#4a5a78', up ? [[x - 2.4, y - 1.4], [x, y + 1], [x + 2.4, y - 1.4]] : [[x - 2.8, y], [x, y + .8], [x + 2.8, y]], .9); }
    },
    cast(g, t) {
      
      const strum = wave(t, 9), beat = Math.abs(wave(t, 2));
      actor(g, model.zz, guitar, at(guitar), { dir: -1, up: beat * 1.6, lean: wave(t, 1) * .04, face: t < .5 ? MOODS.joy : { eyes: 'closed', mouth: 'smile' }, head: { r: wave(t, 2) * .1 }, armN: limb(-.75 + strum * .28, 7, -1, { over: 1, free: 1, item: 'guitar', top: 0, iy: 1 }), armF: limb(-1.5, 1), legF: limb(beat > .7 ? -.25 : 0) });
      const hop = t < .5 ? 0 : Math.max(0, wave(t, 4)), hello = t < .5 ? 1 : 0;
      actor(g, model.Dinnerbone, greet, at(greet), { dir: -1, turn: -2, up: hop * 9, sy: 1 + hop * .06, face: face(hello ? 'joy' : 'star', t, .3), head: { r: wave(t, 3) * .05 }, armN: limb(2.4 + (hello ? wave(t, 10) * .34 : hop * .1), -3, 0, { over: 1 }), armF: limb(hello ? -.1 : -2.4, hello ? 0 : 4, 0, { over: !hello }), legN: limb(hop * .4), legF: limb(-hop * .4) });
      const s = patrol(t, 6), x = walkX - 20 + s.k * 40, dir = s.still && s.turn > .5 ? -s.dir : s.dir, walk = s.still ? { sy: 1 - Math.max(0, .07 - s.turn * .3), armN: limb(.1), armF: limb(-.1) } : stride(s.step);
      const side = s.still ? -s.dir * (1 - 2 * ease(s.turn)) : -s.dir, dx = clamp(x + side * 25, from + 10, from + 68), run = Math.abs(wave(t, 6));
      const dog = () => { const y = at(dx); A.shadow(g, dx, y, 20, run * 3); beast(g, 'dog', 0, dx, y - run * 3, { dir: s.dir, swing: wave(t, 6), mood: 'happy', mouth: 1, q: { tail: wave(t, 9) * .5, ear: -run * .3, hy: -run, sy: .97 + run * .06 } }); };
      if (s.still) dog(); actor(g, model.Miron, x, at(x), { dir, turn: s.still ? Math.round(4 * s.dir * Math.cos(s.turn * Math.PI)) : dir * 4, face: face('happy', t, .7), ...walk }); if (!s.still) dog();
    },
    glow(g, t) {
      rise(t, 3, (u, i) => { if (u < .8) sprite(g, 'note', i % 2 === 0, ['#ffd84a', '#7ad0ff', '#ff9ac2'][i], guitar - 12 + i * 10 + wave(u, 1, i / 3) * 4, at(guitar) - 42 - u * 24); });
      for (const m of moths) beast(g, 'butterfly', m.v, m.x + wave(t, 1, m.ph) * 14, at(m.x) - 50 + wave(t, 2, m.ph) * 5, { dir: Math.cos((t + m.ph) * TAU) < 0 ? -1 : 1, pose: 'fly', q: { wing: Math.PI * 12 * t } });
    },
  };
}
const bricks = {}; const cube = (kind = 'grass') => bricks[kind] ||= A.part(kind === 'grass' ? osyBlock.draw(16) : rock(), 8, 16);
function rock() { const c = make(16, 16), x = c.getContext('2d'); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const v = Math.sin((i >> 1) * 12.9 + (j >> 1) * 78.2) * 43758.5, n = v - Math.floor(v); x.fillStyle = !j || !i ? '#b4b8c6' : j === 15 || i === 15 ? '#4c5064' : n < .3 ? '#737889' : n < .75 ? '#878c9e' : '#9ba0b2'; x.fillRect(i, j, 1, 1); } return c; }
const CRACKS = [[], [[7, 5], [8, 6], [8, 7], [7, 8]], [[7, 5], [8, 6], [8, 7], [7, 8], [6, 9], [5, 10], [9, 8], [10, 9], [11, 9]], [[7, 5], [8, 6], [8, 7], [7, 8], [6, 9], [5, 10], [4, 11], [9, 8], [10, 9], [11, 9], [12, 10], [6, 4], [5, 3], [9, 4], [10, 3], [8, 10], [8, 11], [9, 12]]];
const bump = u => 1 + Math.sin(clamp(u, 0, 1) * Math.PI) * .22;
function work({ ground, from, to, model }) {
  const at = x => ground[clamp(Math.round(x), 0, ground.length - 1)], miner = from + 24, stone = from + 55, walk = from + 92, mason = from + 149, wall = from + 174, HITS = 6, ROWS = 3, COLS = 2, N = ROWS * COLS;
  const birds = [0, 1].map(i => ({ y: 12 + i * 11, ph: i / 2 }));
  return {
    back(g, t) { for (const b of birds) { const u = (t + b.ph) % 1, x = to + 10 - u * (to - from + 30), y = b.y + wave(t, 2, b.ph) * 1.5, up = Math.floor(t * 12 + b.ph * 10) % 2; A.stroke(g, '#4a5a78', up ? [[x - 2.4, y - 1.4], [x, y + 1], [x + 2.4, y - 1.4]] : [[x - 2.8, y], [x, y + .8], [x + 2.8, y]], .9); } },
    cast(g, t) {
      const pen = A.pen(g), base = at(wall), hit = t * HITS, n = Math.floor(hit) % 3, part = hit % 1, sy = at(stone);
      const gone = clamp((t - .94) / .06, 0, 1), built = t / .84 * N; A.shadow(g, wall + 8, base, 34);
      for (let i = 0; i < N; i++) { const age = built - i; if (age <= 0) continue; const drop = Math.max(0, 1 - age * 2.4), k = (age < 1 ? .5 + .5 * Math.min(1, age * 2.4) : 1) * (1 - gone); if (k > .05) pen.put(cube(), wall + (i % COLS) * 16, base - Math.floor(i / COLS) * 16 - drop * drop * 16 - gone * 6, 0, k * bump(age * 1.4 - .6), k); }
      const fresh = n === 0 ? Math.max(0, 1 - part * 3.2) : 0; A.shadow(g, stone, sy, 16, fresh * 14); pen.put(cube('rock'), stone + (part < .16 ? wave(part, 9) * .8 : 0), sy - fresh * fresh * 16); if (!fresh) for (const [x, y] of CRACKS[n + (part < .1 ? 0 : 1)] || []) dot(g, '#2c2f40', stone - 8 + x, sy - 16 + y);
      const swing = part < .6 ? -1.05 - 1.5 * ease(part / .6) : -2.55 + 1.5 * ((part - .6) / .4) ** 2;
      actor(g, model.Miron, miner, at(miner), { dir: 1, turn: 3, sy: 1 - Math.max(0, .06 - part * .3), lean: .05 + (part > .6 ? (part - .6) * .3 : part < .15 ? .1 : 0), face: face('brave', t, .5), head: { r: part > .85 || part < .12 ? .07 : 0 }, armN: limb(swing + .5, 8, 0, { over: 1 }), armF: limb(swing, 0, 0, { over: 1, item: 'pickaxe', ir: 2.15, top: 0, iy: 1 }) });
      const s = patrol(t, 5), x = walk + s.k * 24, dir = s.still && s.turn > .5 ? -s.dir : s.dir, step = s.still ? { sy: 1 - Math.max(0, .06 - s.turn * .3) } : stride(s.step), load = s.dir > 0 && !(s.still && s.turn > .35);
      const up = load ? { armN: limb(-2.9, 2, -2, { over: 1 }), armF: limb(-2.9, 0, -2, { over: 1 }) } : {}; actor(g, model.zz, x, at(x), { dir, turn: s.still ? Math.round(4 * s.dir * Math.cos(s.turn * Math.PI)) : dir * 4, face: face('happy', t, .2), ...step, ...up }); if (load) pen.put(cube(), x, at(x) - (step.up || 0) - 41, wave(t, 5) * .06, 1, 1);
      const beat = built % 1, joy = t > .84, hop = joy ? Math.max(0, wave(t - .84, 6)) : Math.sin(Math.min(1, beat * 2.2) * Math.PI) * .7;
      actor(g, model.Dinnerbone, mason, at(mason), { dir: 1, turn: 3, up: hop * 7, sy: 1 + hop * .05, face: joy ? MOODS.star : face('happy', t, .3), armN: limb(joy ? -2.8 : -1 - hop * 1.5, 3, 0, { over: 1 }), armF: limb(joy ? -2.8 : -.8 - hop, 2), legN: limb(hop * .35), legF: limb(-hop * .35) });
    },
    glow(g, t) {
      const hit = t * HITS, n = Math.floor(hit) % 3, part = hit % 1, sy = at(stone);
      if (part < .42) for (let i = 0; i < (n ? 4 : 11); i++) { const a = -2.7 + i * (n ? .7 : .24), v = 12 + (i * 7) % 11, u = part / .42, big = n ? 1 : 2; g.globalAlpha = 1 - u * .7; dot(g, ['#9ba0b2', '#737889', '#b4b8c6'][i % 3], stone + (n ? -6 : 0) + Math.cos(a) * v * u, sy - 9 + Math.sin(a) * v * u + u * u * 16, big, big); } g.globalAlpha = 1;
      if (t > .93) { const u = (t - .93) / .07; g.globalAlpha = 1 - u * .8; for (let i = 0; i < 6; i++) sprite(g, 'puff', true, undefined, wall + 8 + Math.cos(i) * (10 + u * 14), at(wall) - 22 + Math.sin(i * 1.7) * (14 + u * 10)); g.globalAlpha = 1; }
      if (t > .84 && t < .95) for (let i = 0; i < 4; i++) sprite(g, 'star', i % 2 === 0, '#ffd84a', wall + 8 + Math.cos(i * 1.6 + t * 9) * 26, at(wall) - 26 + Math.sin(i * 1.6 + t * 9) * 22);
    },
  };
}
function party({ ground, from, to, model }) {
  const at = x => ground[clamp(Math.round(x), 0, ground.length - 1)], INKS = ['#ff5d73', '#ffd84a', '#7ad0ff', '#8fe05a', '#c79aff', '#ff9a4a'], spots = [from + 28, from + 100, from + 146], pup = from + 62;
  const bits = [...Array(46)].map((_, i) => ({ x: from + rnd() * (to - from), ph: rnd(), sway: 2 + rnd() * 5, c: INKS[i % 6], k: 1 + Math.floor(rnd() * 2) })), rockets = [[from + 30, 26, 0, 0], [from + 118, 22, .36, 2], [from + 160, 40, .68, 4], [from + 88, 34, .82, 5]];
  return {
    back(g, t) {
      for (const [x, y, ph, c] of rockets) { const u = ((t - ph) % 1 + 1) % 1; if (u < .16) { const k = u / .16; dot(g, '#fff3b0', x, y + (1 - k) * 60, 1, 3); dot(g, INKS[c], x, y + (1 - k) * 60 + 3, 1, 3); continue; } if (u > .62) continue; const k = (u - .16) / .46, far = 1 - (1 - k) ** 3; g.globalAlpha = 1 - k * k;
        for (const [n, rad, ink] of [[14, 24, INKS[c]], [9, 14, '#ffffff']]) for (let i = 0; i < n; i++) { const a = i / n * TAU + (n === 9 ? .3 : 0), at2 = q => [x + Math.cos(a) * rad * far * q, y + Math.sin(a) * rad * far * q + k * k * 9 * q]; for (const [q, big] of [[.62, 1], [.8, 2], [1, 3]]) { const [px, py] = at2(q); dot(g, ink, px, py, big, big); } } g.globalAlpha = 1; }
    },
    cast(g, t) {
      [['Miron', 1, 0, 'joy'], ['Dinnerbone', -1, .33, 'star'], ['zz', -1, .66, 'laugh']].forEach(([name, dir, ph, mood], i) => { const w = wave(t, 4, ph), hop = Math.max(0, w), land = Math.max(0, -w), x = spots[i]; actor(g, model[name], x, at(x), { dir, turn: dir * 2, up: hop * 13, sy: 1 + hop * .07 - land * .06, sx: 1 - hop * .04 + land * .05, face: face(mood, t, .2 + ph), head: { r: wave(t, 2, ph) * .06 }, armN: limb(-2.6 + wave(t, 8, ph) * .3, 2, 0, { over: 1 }), armF: limb(2.6 - wave(t, 8, ph) * .3, 0, 0, { over: 1 }), legN: limb(hop * .5), legF: limb(-hop * .5) }); });
      const run = Math.abs(wave(t, 4, .1)); A.shadow(g, pup, at(pup), 20, run * 5); beast(g, 'dog', 0, pup, at(pup) - run * 7, { dir: 1, mood: 'happy', mouth: 1, swing: wave(t, 4), q: { tail: wave(t, 9) * .6, ear: -run * .4, hy: -run, sy: .96 + run * .08 } });
    },
    glow(g, t) { for (const b of bits) { const u = (t * b.k + b.ph) % 1, x = b.x + wave(u, 2, b.ph) * b.sway, y = -4 + u * 172; if (y > at(x)) continue; const flat = Math.abs(wave(u, 5, b.ph)); dot(g, b.c, x, y, 3, flat > .5 ? 3 : 1.4); } },
  };
}
function farewell({ ground, from, to, model }) {
  const at = x => ground[clamp(Math.round(x), 0, ground.length - 1)], fire = from + 68, bye = from + 138, fy = at(fire), ax = fire - 28, bx = fire + 28, pup = from + 14;
  const flies = [...Array(8)].map(() => ({ x: from + 14 + rnd() * (to - from - 28), y: 26 + rnd() * 60, rx: 5 + rnd() * 12, ry: 3 + rnd() * 7, k: 1 + Math.floor(rnd() * 2), ph: rnd() })), stars = [...Array(16)].map(() => ({ x: from + 4 + rnd() * (to - from - 8), y: 3 + rnd() * 44, ph: rnd(), k: 1 + Math.floor(rnd() * 2) }));
  return {
    lights: [{ x: fire, y: fy - 13, r: 62, wide: 96, power: .32, k: .95, color: '255,140,50' }],
    back(g, t, clear) { for (const s of stars) { const a = Math.max(0, wave(t, s.k, s.ph)); if (a < .2 || !clear(s.x, s.y)) continue; g.globalAlpha = .3 + a * .7; dot(g, '#fff6d8', s.x, s.y); if (a > .8) { g.globalAlpha = .5; dot(g, '#fff6d8', Math.round(s.x) - 1, s.y, 3, 1); dot(g, '#fff6d8', s.x, Math.round(s.y) - 1, 1, 3); } g.globalAlpha = 1; } },
    cast(g, t) {
      const breath = wave(t, 1), nod = Math.max(0, wave(t, 1, .6)) ** 2, rub = wave(t, 5) * .8;
      A.shadow(g, pup, at(pup), 20); beast(g, 'dog', 0, pup, at(pup), { pose: 'lie', mood: 'sleep', q: { tail: wave(t, 1) * .12, sy: 1 + breath * .03, hy: 1 } });
      const y = at(bye); actor(g, model.Dinnerbone, bye, y, { dir: -1, turn: -2, sy: 1 + breath * .012, face: face('sad', t, .8), head: { r: wave(t, 2) * .05 }, armN: limb(2.4 + wave(t, 5) * .3, -3, 0, { over: 1 }), armF: limb(-.08) });
      actor(g, model.zz, bx, at(bx), { dir: -1, sit: 1, face: nod > .5 ? MOODS.sleep : MOODS.sleepy, head: { x: nod * 2, y: nod * 3, r: nod * .24 }, armN: limb(-.45), armF: limb(-.4) });
      actor(g, model.Miron, ax, at(ax), { dir: 1, turn: 3, sit: 1, face: face('worry', t, .4), sy: 1 + breath * .012, armN: limb(-1.35, 6 + rub, -1, { over: 1 }), armF: limb(-1.5, 1 - rub, -1) });
      campfire(g, fire, fy, t);
    },
    glow(g, t) {
      rise(t, 7, (u, i) => { if (u > .75) return; g.globalAlpha = 1 - u; dot(g, ['#ffd95a', '#ff9a2b', '#fff3b0'][i % 3], fire - 4 + i * 1.4 + wave(u, 1, i / 7) * 4, fy - 16 - u * 40); g.globalAlpha = 1; });
      if (wave(t, 1, .6) > .2) rise(t, 2, (u, i) => { if (u < .7) sprite(g, 'zed', i > 0, '#ffffff', bx + 6 + u * 10, fy - 40 - u * 18); });
      for (const f of flies) { const on = .5 + .5 * wave(t, 2, f.ph), x = f.x + wave(t, f.k, f.ph) * f.rx, y = f.y + wave(t, 1, f.ph * 2) * f.ry; if (on < .15) continue; g.globalAlpha = .13 * on; dot(g, '#c8ff6a', x - 2, y - 2, 5, 5); dot(g, '#c8ff6a', x - 1, y - 1, 3, 3); g.globalAlpha = .4 + .6 * on; dot(g, '#f0ffb4', x, y); g.globalAlpha = 1; }
    },
  };
}

const PLAYS = { remove: farewell, start: welcome, work, done: party };
async function show(canvas, first) {
  const night = first === 'remove', hour = night ? NIGHT : DAY, id = 'osy-26', model = {};
  for (const name of ['Miron', 'Dinnerbone', 'zz']) model[name] = MINI.model(await osySkin.load(osySkin.starter(name)), false);
  let back = null, play = null, began = 0;
  const change = kind => {
    let made = landscape(hour, id); const from = Math.round(FILM_X * made.canvas.osyW / W) + 6, to = made.canvas.osyW - 4;
    rng = night ? 99 : 7; play = PLAYS[kind]({ ground: made.ground, from, to, model }); if (play.lights) made = { ...landscape(hour, id, play.lights), ground: made.ground };
    back = made; began = performance.now();
    const land = made.canvas.getContext('2d').getImageData(0, 0, made.canvas.width, made.canvas.height).data, D = made.canvas.osyD, wide = made.canvas.width;
    back.clear = (x, y) => { const i = (Math.round(y * D) * wide + Math.round(x * D)) * 4; return land[i + 2] > land[i] + 12 && land[i + 2] >= land[i + 1]; };
    [back.stage, back.g] = osyFine.sheet(made.canvas.osyW, made.canvas.osyH, D); [back.crowd, back.c] = osyFine.sheet(made.canvas.osyW, made.canvas.osyH, D);
  };
  change(first);
  const x = canvas.getContext('2d'); let last = 0;
  const frame = now => {
    requestAnimationFrame(frame); if (now - last < 30) return; last = now;
    const k = devicePixelRatio, w = Math.round(W * k), h = Math.round(ALL * k); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const { canvas: land, sky, stage, g, crowd, c, clear } = back, t = (now - began) % LOOP / LOOP;
    g.drawImage(land, 0, 0); play.back(g, t, clear);
    c.clearRect(0, 0, crowd.width, crowd.height); play.cast(c, t); A.dusk(c, sky, null, play.lights); if (play.lights) A.warm(c, play.lights[0].x, play.lights[0].y, 70, '255,150,60', .17);
    g.drawImage(crowd, 0, 0); play.glow(g, t);
    x.imageSmoothingQuality = 'high'; x.fillStyle = '#2b2d31'; x.fillRect(0, 0, w, h); x.drawImage(stage, 0, 0, w, h);
  };
  requestAnimationFrame(frame); return change;
}
window.osySetupScene = { show };
})();