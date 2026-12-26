(() => {
  const A = window.osyArt, { tone, clamp, rgb, hex, sheet } = A;

  const dims = new Map();
  function dim(c, k = 1) {
    const key = c + k; if (dims.has(key)) return dims.get(key);
    const v = rgb(c), [h] = A.toHsl(v), t = clamp(((Math.max(...v) - Math.min(...v)) / 255 - .06) / .16, 0, 1), m = h < 75 || h > 300 ? [.8, .62, .68] : h < 200 ? [.58, .74, .74] : [.68, .68, .84], grey = [.79, .77, .88];
    dims.set(key, hex(v.map((x, i) => x * (1 - (1 - grey[i] - (m[i] - grey[i]) * t) * k)))); return dims.get(key);
  }
  const tones = (letters, c) => ({ [letters[0]]: c, [letters[1]]: tone(c, .34), [letters[2]]: dim(c, .8), ...(letters[3] ? { [letters[3]]: dim(dim(c), .9) } : {}) });
  const inks = new Map();
  function ink(c) {
    if (!inks.has(c)) { const v = rgb(c), [h, , l] = A.toHsl(v), t = (Math.max(...v) - Math.min(...v)) / 255, turn = clamp(((((260 - h + 540) % 360) + 360) % 360) - 180, -14, 14); inks.set(c, rgb(hex(t < .1 ? A.fromHsl(286, .2, .1 + .15 * l) : A.fromHsl(h + turn, clamp(t * 1.5 + .16, .3, .78), .085 + .2 * l)))); }
    return inks.get(c);
  }
  const leaf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; return [c, g]; };
  const pixels = (rows, colors) => { const [c, g] = leaf(Math.max(...rows.map(r => r.length)), rows.length); rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const color = colors[row[x]]; if (color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); } } }); return c; };
  const PAD = 2;
  function part(img, px = img.width / 2, py = img.height / 2, { line = true, color = '' } = {}) {
    const w = img.width + PAD * 2, h = img.height + PAD * 2, [fill, g] = sheet(w, h), q = { fill, w, h, px: px + PAD, py: py + PAD, line, dark: null, whole: fill, tints: {} }; g.drawImage(img, PAD, PAD);
    if (!line) return q;
    const [soft, s] = leaf(w, h); s.drawImage(img, PAD, PAD); const d = s.getImageData(0, 0, w, h), a = d.data, one = color && rgb(color);
    for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 40) { a[i + 3] = 0; continue; } const c = one || ink(hex([a[i], a[i + 1], a[i + 2]])); a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; a[i + 3] = 255; }
    const [dark, k] = sheet(w, h); k.putImageData(d, 0, 0); q.dark = dark;
    const [whole, t] = sheet(w, h); for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) t.drawImage(dark, x, y); t.drawImage(fill, 0, 0); q.whole = whole; return q;
  }
  const P = (rows, colors, px, py, o) => part(pixels(rows, colors), px, py, o);
  const bare = { line: false };
  function shade(img, x, y, w, h, k = 1) {
    const g = img.getContext('2d'), d = g.getImageData(x, y, w, h), a = d.data;
    for (let i = 0; i < a.length; i += 4) if (a[i + 3]) { const c = rgb(dim(hex([a[i], a[i + 1], a[i + 2]]), k)); a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; }
    g.putImageData(d, x, y); return img;
  }
  const chop = (img, n) => { const g = img.getContext('2d'), { width: w, height: h } = img; for (let i = 0; i < n; i++) { const k = n - i; g.clearRect(0, i, k, 1); g.clearRect(w - k, i, k, 1); g.clearRect(0, h - 1 - i, k, 1); g.clearRect(w - k, h - 1 - i, k, 1); } return img; };
  function slab(w, h, c, { round = 1, marks = [], low = Math.max(1, Math.round(h * .2)), edge = Math.max(1, Math.round(w * .1)), shine = 1 } = {}) {
    const [img, g] = leaf(w, h), f = (col, x, y, ww, hh) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
    f(c, 0, 0, w, h); for (const [x, y, mw, mh, col] of marks) f(col, x, y, mw, mh);
    if (low) shade(img, 0, h - low, w, low, .8); if (edge) shade(img, w - edge, 0, edge, h - low, .55);
    if (shine) { g.fillStyle = 'rgba(255,253,246,.42)'; g.fillRect(0, 0, w - edge, 1); g.fillStyle = 'rgba(255,253,246,.2)'; g.fillRect(0, 1, 1, h - low - 1); }
    return chop(img, round);
  }
  const S = (w, h, c, px = w / 2, py = 0, o = {}) => part(slab(w, h, c, o), px, py, o);
  function cube(w, h, side, c, marks = [], cut = 1, k = w > 20 ? .78 : 1) {
    const [img, g] = leaf(w, h), f = (col, x, y, ww, hh) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
    f(c, 0, 0, w, h); f(tone(c, .22), side, 1, Math.max(2, Math.round((w - side) * .3)), Math.max(2, Math.round(h * .3)));
    for (const [x, y, mw, mh, col] of marks) f(col, x, y, mw, mh);
    g.fillStyle = 'rgba(255,253,246,.46)'; g.fillRect(side, 0, w - side, 1); g.fillStyle = 'rgba(255,253,246,.3)'; g.fillRect(0, 0, side, 1);
    if (side) shade(img, 0, 0, side, h, k); shade(img, side, h - 1, w - side, 1, .7); shade(img, w - 1, 1, 1, h - 2, .5);
    return chop(img, cut);
  }
  function fluff(w, h, c, { step = 4, curl = tone(c, .6), dark = dim(c, .7), low = 3 } = {}) {
    const [img, g] = leaf(w, h), f = (col, x, y, ww = 1, hh = 1) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
    f(c, 1, 1, w - 2, h - 2);
    for (let x = 2; x < w - 2; x += step) { f(c, x, 0, step - 1, 1); f(c, x - 1, h - 1, step - 1, 1); }
    for (let y = 2; y < h - 2; y += step) { f(c, 0, y, 1, step - 1); f(c, w - 1, y - 1, 1, step - 1); }
    for (const [x, y] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) g.clearRect(x, y, 1, 1);
    for (let j = 0, y = 2; y < h - 3; y += step, j++) for (let x = 2 + (j % 2) * 3; x < w - 4; x += 6) { f(curl, x, y, 3, 1); f(curl, x, y + 1); f(dark, x + 1, y + 2, 3, 1); f(dark, x + 3, y + 1); }
    if (low) shade(img, 0, h - low, w, low, .7); return img;
  }
  function over(img, rows, colors, x, y, w = img.width, h = img.height, dx = 0, dy = 0) { const [c, g] = leaf(w, h); g.drawImage(img, dx, dy); if (rows) g.drawImage(Array.isArray(rows) ? pixels(rows, colors) : rows, x, y); return c; }
  const turnBy = v => v;

  function eye(g, x, y, i, E, mood, look) {
    const f = (c, X, Y, W = 1, H = 1) => { g.fillStyle = c; g.fillRect(X, Y, W, H); }, { w, h } = E, line = E.line || '#2a1a26', brow = E.brow || line;
    const arc = up => {
      const a = up ? 0 : 1, wide = w > 2 || !E.tight, X = w > 2 ? x : wide ? x - 1 : i && w > 1 ? x - 1 : x - (w > 1 ? 1 : 1), n = w > 2 ? w : wide ? w + 2 : 3, Y = y + (up ? Math.max(0, Math.floor(h / 2) - 1) : Math.max(0, h - 2));
      f(line, X, Y + 1 - a); f(line, X + 1, Y + a, n - 2); f(line, X + n - 1, Y + 1 - a);
    };
    if (mood === 'wink') mood = i ? 'happy' : 'open';
    if (['blink', 'sleep', 'happy', 'dizzy', 'love'].includes(mood)) {
      f(E.lid, x, y, w, h);
      if (mood === 'happy') arc(true); else if (mood === 'sleep') arc(false);
      else if (mood === 'blink') f(line, x, y + h - 1 - (h > 2 ? 1 : 0), w);
      else if (mood === 'love') { const X = x + Math.floor((w - 3) / 2) + (w === 2 && i ? 1 : 0), Y = y - (h < 3 ? 1 : 0); f('#ff4d6d', X, Y); f('#ff4d6d', X + 2, Y); f('#ff4d6d', X, Y + 1, 3); f('#ff4d6d', X + 1, Y + 2); }
      else { const X = x + Math.floor((w - 3) / 2) + (w === 2 && i ? 1 : 0), Y = y - (h < 3 ? 1 : 0); for (let j = 0; j < 3; j++) { f(line, X + j, Y + j); f(line, X + 2 - j, Y + j); } }
      return;
    }
    const wide = mood === 'wide', big = mood === 'beg', top = wide ? y - 1 : y, tall = wide ? h + 1 : h;
    if (big || (E.dot && !wide)) { f(big ? E.pupil || E.iris : E.iris, x, y, w, h); if (h > 1 && w > 1 && (big || E.spark !== false)) { f('#ffffff', x, y); if (big && h > 2) f(tone(E.iris, .5), x + w - 1, y + h - 1); } }
    else {
      f(E.white || '#ffffff', x, top, w, tall);
      const pw = E.pw ? E.pw : wide || w < 3 ? 1 : w > 4 ? 3 : 2, ph = E.ph ? E.ph : wide ? Math.max(1, h - 2) : h, room = w - pw, px = x + (wide && w > 2 ? Math.round(room / 2) + Math.sign(look) : look < 0 ? 0 : look > 0 ? room : i ? Math.floor(room / 2) * (w > 3 ? 1 : 0) : w > 3 ? Math.ceil(room / 2) : room), py = wide || E.ph ? top + Math.floor((tall - ph) / 2) + (h > 2 ? 0 : 1) : y;
      f(wide && E.pupil ? E.pupil : E.iris, px, py, pw, ph); if (E.pupil && !wide && h > 1) f(E.pupil, px + (pw > 1 && i ? 0 : pw - 1), py, 1, ph);
      if (pw > 1 && ph > 2) f('#ffffff', px, py);
    }
    if (E.lash && !['angry', 'half'].includes(mood)) f(E.lash, x, top - 1, w);
    const out = i ? 1 : -1, near = i ? x : x + w - 1, far = i ? x + w - 1 : x;
    if (mood === 'angry') { f(brow, far + out, y - 1); f(brow, far, y - 1); if (w < 2) return; f(E.lid, near, y); if (w > 2) f(brow, far - out, y - 1 + (w > 3 ? 1 : 0)); f(brow, near, y); if (!E.tight) f(brow, near - out, y); }
    else if (mood === 'sad') { if (w < 2) return f(brow, x, y - 2); f(E.lid, far, y); if (!E.tight) f(brow, far + out, y); f(brow, far, y - 1); f(brow, near, y - 2); if (w > 2) f(brow, far - out, y - 1); }
    else if (mood === 'half') { const n = Math.max(1, Math.floor(h / 2)); f(E.lid, x, y, w, n); f(line, x, y + n - 1, w); }
    else if (wide && E.brow) f(brow, x, top - 2, w);
  }
  function face(img, px, py, E, o) {
    const made = {}, eyes = E.at.map(([x, y]) => [x - px + E.w / 2, y - py + E.h / 2, E.w, E.h]);
    return Object.assign((mood = 'open', look = 0, mouth = 0) => made[mood + look + mouth] ||= (() => {
      const [c, g] = leaf(img.width, img.height); g.drawImage(img, 0, 0);
      E.at.forEach(([x, y], i) => eye(g, x, y, i, E, mood, look));
      if (E.mouth && mouth) { const [x, y, w, h = 2, dark = '#6b1f33', tongue = '#ef7a8a'] = E.mouth, n = mouth === 2 ? Math.min(3, w) : w, X = x + (mouth === 2 ? Math.floor((w - n) / 2) : 0), H = h + (mouth === 3 ? 1 : 0); g.fillStyle = dark; g.fillRect(X, y, n, H); if (mouth !== 2 && H > 1) { g.fillStyle = tongue; g.fillRect(X + 1, y + H - 1, Math.max(1, n - 2), 1); } }
      E.extra?.(g, mood, look, mouth);
      return Object.assign(part(c, px, py, o), { raw: c });
    })(), { eyes });
  }

  const under = q => q.under ||= (() => { const [c, g] = sheet(q.w, q.h); g.drawImage(q.whole, 0, 0); g.globalCompositeOperation = 'source-atop'; g.drawImage(q.dark, 0, 0); return { ...q, fill: q.dark, whole: c, tints: {}, under: null, top: null }; })();
  const above = q => q.top ||= { ...q, dark: null, whole: q.fill, tints: {}, under: null, top: null };
  function fuse(p, draw) { const put = p.put; p.put = (d, ...r) => put(d?.dark ? under(d) : d, ...r); draw(); p.put = (d, ...r) => put(d?.dark ? above(d) : d, ...r); draw(); p.put = put; }
  function chain(p, list, x, y, turn, bend) { const next = i => { if (i >= list.length) return; const [d, len] = list[i]; p.put(d, 0, 0); p.group(0, -len, turnBy(bend), 1, 1, () => next(i + 1)); }; p.group(x, y, turnBy(turn), 1, 1, () => next(0)); }
  function wear(p, list, q, front) { if (list) for (const [d, x, y, turn = 0, layer = 0, sway = 0] of list) if (!!layer === front) p.put(d, x, y, turnBy(turn + q.ear * sway + (sway ? q.lag : 0))); }
  const LOAD = { bone: P(['ww....ww', 'wwwwwwww', 'sswwwwss', 'ss....ss'], { w: '#fff8ea', s: '#d3c3c8' }, 4, 2), fish: P(['a..hhh..', 'aahaaaa.', 'aaaaaaka', 'aassaas.', 'a..sss..'], { a: '#7fb0d8', h: '#b5dcf5', s: '#5a86b8', k: '#2a1a26' }, 4, 2), stick: P(['nn........', '.nnnnnnnn.', '....n...nn'], { n: '#8a5a34' }, 5, 1), berry: P(['.g.', 'rrr', 'rRr'], { r: '#e23c4c', R: '#a8263a', g: '#4f963f' }, 1.5, 1.5) };
  const headOf = (p, k, a, q, x, y, turn = 0) => p.group(x + q.hx, y + q.hy, turnBy(turn + q.hr), a.back ? -1 : 1, 1, () => { wear(p, k.wear, q, false); p.put(k.face(a.mood, a.look, a.mouth), 0, 0); wear(p, k.wear, q, true); if (a.load) { const [bx, by] = ART[a.kind].bite || [6, -2]; p.put(LOAD[a.load], bx, by); } a.shine?.push(...k.face.eyes.map(([ex, ey, w, h]) => [...p.spot(ex, ey), w, h])); });

  function quad(p, k, a, q, J) {
    if (a.pose === 'back') return p.group(0, -J.back[0], 0, 1, -1, () => quad(p, k, { ...a, pose: 'stand' }, { ...q, hy: q.hy + J.back[1], hr: -q.hr }, J));
    const pose = k.body[a.pose] ? a.pose : 'stand', stand = pose === 'stand', n = J.neck[pose] || J.neck.stand, tl = J.tail && (pose in J.tail ? J.tail[pose] : J.tail.stand), up = stand ? -J.len : 0, s = (a.swing || 0) * (J.sway || .5);
    if (stand) { p.put(k.legF, J.lx[0] + J.far, up - 1, turnBy(s)); p.put(k.legF, J.lx[1] + J.far, up - 1, turnBy(-s)); }
    const tail = () => { if (tl && k.tail) { const base = (tl[2] || 0) + q.tail + q.lag * .5; if (Array.isArray(k.tail)) fuse(p, () => chain(p, k.tail, tl[0], tl[1], base, (tl[3] || 0) + q.tail * .7 + q.lag * .6)); else p.put(k.tail, tl[0], tl[1], turnBy(base)); } };
    if (!(tl && tl[4])) tail();
    p.put(k.body[pose], 0, up);
    if (stand) { p.put(k.leg, J.lx[0], up - 1, turnBy(-s)); p.put(k.leg, J.lx[1], up - 1, turnBy(s)); }
    if (tl && tl[4]) tail();
    k.belly?.(p, a, q, up);
    headOf(p, k, a, q, n[0], n[1], n[2]);
  }
  function biped(p, k, a, q, J) {
    const s = (a.swing || 0) * .6, sit = a.pose === 'sit', up = sit ? -2 : -J.legs, arm = (d, at, turn) => d && p.put(d, at[0], up + at[1], turnBy(turn));
    arm(k.armF, J.arm[1], q.arm2 + s * .8);
    if (sit) { p.put(k.legF, J.hip, -4, -1.4); p.put(k.leg, -J.hip + 3, -4, -1.4); } else { p.put(k.legF, J.hip, up - 1, turnBy(s)); p.put(k.leg, -J.hip, up - 1, turnBy(-s)); }
    p.put(k.torso, 0, up); k.belly?.(p, a, q, up);
    headOf(p, k, a, q, J.head[0], up + J.head[1]);
    arm(k.arm, J.arm[0], q.arm - s * .8); k.held?.(p, a, q, up);
  }

  const ART = {}, kits = new Map();
  const kit = (kind, v = 0) => { const key = kind + '|' + v; if (!kits.has(key)) kits.set(key, ART[kind].make(v)); return kits.get(key); };
  function show(g, a, x, y, now) {
    const s = ART[a.kind], k = kit(a.kind, a.v), p = A.pen(g), q = a.q, sy = clamp(q.sy, .45, 1.6), sx = 1 + (1 - sy) * .8;
    const paint = () => p.group(x, y, turnBy(q.tilt) * (a.view || a.dir), (a.view || a.dir) * sx * (a.thin || 1) * (a.zoom || 1), sy * (a.zoom || 1), () => s.draw(p, k, a, q, now));
    if (a.wash) p.wash(a.wash[0], a.wash[1], paint); else paint();
    return p;
  }

  ART.chicken = { w: 15, h: 17, r: 5, eat: [1, 6, .5],
    make() {
      const c = { ...tones('ahsd', '#f5f0e8'), h: '#ffffff', b: '#dfd8e0', y: '#f7b838', o: '#dc8322', r: '#e2433c', R: '#b52a35' };
      return {
        body: P(['bb.........', 'bbb........', '.bbhhhhhh..', '.baaaaaaaa.', '..aaaaaaaa.', '..aaaaaaas.', '...aaaass..', '....ssss...'], c, 6, 8),
        wing: P(['.hhhhh', 'hbbbbb', 'bbbbs.', '.bss..'], c, 5, 1), leg: P(['o.', 'y.', 'y.', 'yy'], c, .5, 0, bare),
        face: face(pixels(['..rr......', '.hhhhhh...', 'shaaaaa...', 'shaaaaa...', 'shaaaaa...', 'saaayyyy..', 'saaayyoo..', '.saarR....', '..aarr....'], c), 3, 8, { at: [[2, 3], [5, 3]], w: 2, h: 2, tight: true, iris: '#2a1a26', lid: '#f5f0e8', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#7a2330'; g.fillRect(4, 6, 3, 1); g.fillStyle = '#dc8322'; g.fillRect(4, 7, 3, 1); } } }),
      };
    },
    draw(p, k, a, q) {
      const low = a.pose === 'lie', up = low ? 0 : -4, s = (a.swing || 0) * .7;
      if (!low) { p.put(k.leg, 2, up, turnBy(s)); p.put(k.leg, -1, up, turnBy(-s)); }
      p.put(k.body, 0, up + 1); headOf(p, k, a, q, 4, up - 5 + (low ? 1 : 0)); p.put(k.wing, 2, up - 5, turnBy(q.wing));
    } };
  ART.chick = { w: 9, h: 9, r: 3, eat: [0, 3, .6],
    make() {
      const c = { ...tones('ahs', '#ffd94a'), b: '#f2bb35', o: '#f0862c' };
      return { body: face(pixels(['.hhhhh..', 'hhaaaaa.', 'haaaaaa.', 'aaaaaaa.', 'abbaaoo.', 'aabbaaa.', '.sssss..'], c), 4, 7, { at: [[2, 2], [5, 2]], w: 1, h: 2, dot: true, tight: true, iris: '#2a1a26', lid: '#ffd94a' }), leg: P(['o', 'o'], c, .5, 0, bare), wing: P(['bbb', '.b.'], c, 2, 0) };
    },
    draw(p, k, a, q) { const low = a.pose === 'lie', s = (a.swing || 0) * .7; if (!low) { p.put(k.leg, -1, -2, turnBy(s)); p.put(k.leg, 2, -2, turnBy(-s)); } p.group(0, low ? 0 : -1, turnBy(q.hr * .5), a.back ? -1 : 1, 1, () => { p.put(k.body(a.mood, a.look, 0), 0, Math.round(q.hy * .4)); if (Math.abs(q.wing) > .2) p.put(k.wing, -1, -3, turnBy(q.wing)); }); } };
  ART.egg = { w: 7, h: 8, r: 3, make: () => ({ egg: P(['.hha.', 'hhaaa', 'haaaa', 'aaaas', 'aaass', '.sss.'], tones('ahs', '#f3e4c6'), 2.5, 6), crack: P(['..k..', '.k.k.', 'k...k'], { k: '#7a5a48' }, 2.5, 4, bare) }), draw(p, k, a, q) { p.group(0, 0, turnBy(q.hr), 1, 1, () => { p.put(k.egg, 0, 0); if (a.cracked) p.put(k.crack, 0, 0); }); } };

  const CATS = [['#ee9f42', '#bd6424', '#fff1dc', '#58b04a'], ['#3f3a4a', '#2c2937', '#f6f2ec', '#e8c93a'], ['#a3a9b6', '#747b8c', '#f3f1f2', '#4aa7c9'], ['#ecdfc9', '#7d5b49', '#f9f1e2', '#4aa7e0'], ['#f5f1ea', '#dd9540', '#ffffff', '#58b04a']];
  ART.cat = { w: 22, h: 19, r: 6, eat: [1, 5, .3], tame: true, bite: [3, -1],
    make(v) {
      const [fur, stripe, muzzle, iris] = CATS[v % CATS.length], c = { ...tones('ahsd', fur), b: stripe, w: muzzle, W: dim(muzzle, .7), n: '#f08c96', k: '#6a2f3a' };
      const head = pixels(['.hhhhhhhhhhh.', 'sshbhbhbhaaa.', 'sshbabababaaa', 'ssaaaaaaaaaaa', 'ssaaaaaaaaaaa', 'ssaaaaaaaaaaa', 'ssaaawwnnwwaa', 'sssawwwkkwwwa', '.ssswwwwwwww.', '..sssssssss..'], c);
      return {
        body: {
          stand: P(['.hhhhhhhhhhh..', 'haabaabaabaaa.', 'aaabaabaabaaaa', 'aaabaabaabaaaa', 'aaaaaaaaaaaaaa', 'saawwwwwwwwaas', '.sssssssssss..'], c, 7, 7),
          sit: P(['....hhhhh..', '...haaaaaa.', '...aabaawa.', '..haaaawww.', '..aabaawww.', '.haaaaawww.', '.aabbaawww.', 'haaaaaawww.', 'aabbbaaaww.', 'aaaaaaaaaa.', 'ssswwsswwww'], c, 6, 11),
          lie: P(['..hhhhhhhhh....', '.haabaabaabaa..', 'haaabaabaabaaa.', 'aaaabaabaabaaaa', 'aaaaaaaaaaaaaaa', 'saaaaaaaaaaawww', '.sssssssssssWW.'], c, 8, 7),
        },
        leg: P(['aa', 'aa', 'as', 'as', 'ww'], c, 1, 0), legF: P(['ss', 'ss', 'sd', 'sd', 'WW'], c, 1, 0), paw: P(['aa', 'as', 'aa', 'ww'], c, 1, 0),
        tail: [[P(['aa', 'aa', 'as', 'aa', 'aa'], c, 1, 5), 4], [P(['bb', 'bs', 'aa', 'as', 'aa'], c, 1, 5), 4]],
        wear: [[P(['..a', '.na', 'nna', 'naa'], c, 1.5, 3.5), 6, -9, 0, 0, 1], [P(['h..', 'an.', 'ann', 'aan'], c, 1.5, 3.5), -2, -9, 0, 0, -1]],
        face: face(head, 5, 9, { at: [[4, 3], [9, 3]], w: 2, h: 3, white: '#f4ffd8', iris, pupil: '#17202a', lid: fur, brow: stripe, mouth: [7, 7, 2, 2] }),
      };
    },
    J: { len: 5, lx: [-5, 4], far: 3, sway: .6, back: [12, 6], neck: { stand: [5, -8], sit: [2, -9], lie: [6, -3] }, tail: { stand: [-7, -10, -.25, -.35], sit: [-6, -1, -1.45, -.4], lie: [-7, -1, -1.5, -.2] } },
    draw(p, k, a, q) { quad(p, k, a, q, this.J); if (a.pose === 'sit' && q.arm < -.3) p.put(k.paw, 3, -7, turnBy(q.arm)); } };

  const DOGS = [['#c08146', '#7e4c2d', '#f7e2bd'], ['#d3ced5', '#938e9e', '#fbf7f2'], ['#5f4a43', '#3b2d30', '#ddb98d'], ['#e3a85f', '#ab6d37', '#fff1d8']];
  ART.dog = { w: 27, h: 22, r: 8, eat: [2, 7, .35], tame: true, bite: [8, 0],
    make(v) {
      const [fur, dark, light] = DOGS[v % DOGS.length], c = { ...tones('ahsd', fur), b: dark, B: dim(dark), w: light, W: dim(light, .7), n: '#2b1c26', N: '#77606e', r: '#e23c3c', R: '#a8263a', y: '#ffd84a', k: '#5b3029' };
      const head = pixels(['.hhhhhhhhhhh......', 'sshhaaaaaaaaa.....', 'ssshaaaaaaaaa.....', 'sssaaaaaaaaaa.....', 'sssaaaaaaaaaa.....', 'sssaaaaaaaaaa.....', 'sssaaaawwwwwNnn...', 'ssaaawwwwwwwnnnw..', 'ssaaawwwwwwwwwwww.', 'sssaawwkkkkkkkkkW.', '.ssssaWWWWWWWWW...', '...sssssss........'], c);
      return {
        body: {
          stand: P(['.hhhhhhhhhhhhh..', 'haaaaaaaaaaaaaa.', 'aabbbaaaaaaaaaaa', 'aabbbbaaaaaaaaaa', 'aaabbaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa', 'saawwwwwwwwwaaas', '.ssWWWWWWWWsss..'], c, 8, 8),
          sit: P(['.....hhhhhh..', '....haaaaaaa.', '....aaaaawwa.', '...haaaawwww.', '...aaaaawwww.', '..haaaaawwww.', '.haabaaawwww.', '.aabbbaawwww.', 'haabbbaaawww.', 'aaabbaaaaaaa.', 'aaaaaasaaaaa.', 'sswwwsswwwwww'], c, 7, 12),
          lie: P(['..hhhhhhhhhhh.....', '.haaaaaaaaaaaaa...', 'haabbbaaaaaaaaaa..', 'aaabbbbaaaaaaaaaa.', 'aaaabbaaaaaaaaaaa.', 'saaaaaaaaaaaaawwww', '.sssssssssssssWWW.'], c, 9, 7),
        },
        leg: P(['aaa', 'aas', 'aas', 'aas', 'aas', 'www'], c, 1.5, 0), legF: P(['sss', 'ssd', 'ssd', 'ssd', 'ssd', 'WWW'], c, 1.5, 0), paw: P(['aaa', 'aas', 'aas', 'www'], c, 1.5, 0),
        tail: [[P(['aaa', 'aas', 'aas', 'aas', '.s.'], c, 1.5, 5), 4], [P(['.w.', 'www', 'aas', 'aas', 'aas'], c, 1.5, 5), 4]],
        wear: [[P(['.b..', '.bb.', 'bbb.', 'bbbb', 'bbbb'], c, 2, 4.5), 5, -10, .1, 0, 1], [P(['bbb..', 'bbbb.', 'bbbbb', 'Bbbbb', '.Bbbb', '..BB.'], c, 3, 1), -3, -9, .1, 1, -1]],
        collar: P(['rrrrrrrr', '.RRRyRR.'], c, 4, 1),
        face: face(head, 6, 10, { at: [[4, 3], [9, 3]], w: 2, h: 3, iris: '#2c1a1c', pupil: '#2c1a1c', lid: fur, brow: dark, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(8, 9, 7, 2); g.fillStyle = '#ef7a8a'; g.fillRect(9, 10, 4, mouth === 3 ? 3 : 1); } else if (m === 'angry') { g.fillStyle = '#ffffff'; for (const x of [9, 11, 13]) g.fillRect(x, 10, 1, 1); } } }),
      };
    },
    J: { len: 6, lx: [-6, 5], far: 3, sway: .55, back: [14, 6], neck: { stand: [6, -10], sit: [3, -10], lie: [6, -3] }, tail: { stand: [-8, -12, -.7, -.25], sit: [-7, -2, -1.5, -.3], lie: [-9, -2, -1.6, -.2] } },
    draw(p, k, a, q) {
      const J = this.J, n = J.neck[k.body[a.pose] ? a.pose : 'stand'];
      if (a.pose === 'sit' && q.arm < -.3) p.put(k.paw, 5, -8, turnBy(q.arm + .3));
      quad(p, k, a, q, J); if (a.pose === 'stand' || a.pose === 'sit') p.put(k.collar, n[0] + Math.round(q.hx * .3), n[1] + 2, 0); if (a.pose === 'sit' && q.arm < -.3) p.put(k.paw, 2, -7, turnBy(q.arm));
    } };

  ART.pig = { w: 29, h: 21, r: 10, eat: [2, 4, .3],
    make(v) {
      const fur = ['#f4abaa', '#ecb492', '#dc959e'][v % 3], c = { ...tones('ahsd', fur), q: tone(fur, .34), Q: dim(fur, .5), n: tone(fur, -.5), k: '#7a2a44' };
      return {
        body: { stand: S(20, 12, fur, 10, 12, { marks: [[2, 2, 5, 2, c.h], [12, 7, 4, 2, c.Q]] }), sit: S(16, 14, fur, 8, 14, { round: 2, marks: [[3, 2, 4, 3, c.h]] }), lie: S(22, 10, fur, 11, 10, { round: 2, marks: [[3, 2, 5, 2, c.h]] }) },
        leg: S(4, 5, fur, 2, 0, { round: 0, low: 0, marks: [[0, 4, 4, 1, c.n]] }), legF: S(4, 5, c.s, 2, 0, { round: 0, low: 0, shine: 0, marks: [[0, 4, 4, 1, c.n]] }),
        tail: P(['.aa.', 'a.a.', '..aa', '.a..'], { a: c.s }, 3.5, 2),
        wear: [[P(['..aa', '.aaa', 'aaas', 'sss.'], c, 1, 3), 7, -10, 0, 0, 1], [P(['aa..', 'aaa.', 'saaa', '.sss'], c, 2.5, 3), -3, -9, 0, 1, -1]],
        face: face(over(cube(15, 13, 4, fur), ['qqqqqqqq', 'qnnqqnnq', 'qnnqqnnQ', 'qqqqqqqQ', '.QQQQQQ.'], c, 7, 6, 17, 13), 6, 11, { at: [[5, 2], [11, 2]], w: 2, h: 3, iris: '#2c1a26', lid: fur, brow: c.n, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = c.k; g.fillRect(8, 11, 5, 1); if (mouth > 1) g.fillRect(9, 12, 3, 1); } } }),
      };
    },
    J: { len: 5, lx: [-7, 4], far: 3, sway: .5, back: [13, 1], neck: { stand: [7, -7], sit: [3, -9], lie: [8, -2] }, tail: { stand: [-10, -13], sit: [-8, -4], lie: [-11, -7] } },
    draw(p, k, a, q) { quad(p, k, a, q, this.J); } };
  ART.cow = { w: 36, h: 29, r: 12, eat: [3, 9, .3],
    make(v) {
      const fur = ['#66493a', '#40384a', '#b06c42'][v % 3], w = ['#f4ebe1', '#f4ebe1', '#fbead2'][v % 3], c = { ...tones('ahsd', fur), w, W: dim(w, .7), m: '#eabdb0', M: '#c98f8e', n: '#8a4f58', g: '#ece3d3', G: '#b9ab9f' };
      const muzzle = ['.mmmmmmmmmm.', 'mmmmmmmmmmmm', 'mnnmmmmmnnmm', 'mnnmmmmmnnmM', 'mmmmmmmmmmmM', '.MMMMMMMMMM.'], ear = ['.aaaa', 'aaaaa', '.ssss'];
      return {
        body: { stand: part(over(slab(26, 15, fur, { round: 1, marks: [[4, 0, 8, 7, w], [2, 3, 3, 5, w], [16, 6, 7, 6, w], [19, 3, 5, 4, w]] }), ['uuuuu', '.u.u.'], { u: '#f2a9ab' }, 6, 14, 26, 17), 13, 15), lie: S(28, 12, fur, 14, 12, { round: 2, marks: [[5, 0, 8, 6, w], [17, 5, 7, 6, w]] }) },
        leg: S(5, 8, fur, 2.5, 0, { round: 0, low: 0, marks: [[0, 5, 5, 2, w], [0, 7, 5, 1, '#5b4a55']] }), legF: S(5, 8, c.s, 2.5, 0, { round: 0, low: 0, shine: 0, marks: [[0, 5, 5, 2, c.W], [0, 7, 5, 1, '#4a3b48']] }),
        tail: [[P(['aa', 'aa', 'as', 'as', 'as'], c, 1, 0), -4], [P(['as', 'as', 'www', 'www', '.W.'], c, 1, 0), -4]],
        wear: [[P(['.gg', 'ggG', 'gG.', 'g..'], c, .5, 3.5), 8, -13, 0, 0, 0], [P(['gg.', 'Ggg', '.Gg', '..g'], c, 2.5, 3.5), -2, -13, 0, 0, 0], [P(['aaaa.', 'aaaaa', 'ssss.'], c, .5, 1), 9, -9, 0, 0, 1], [P(ear, c, 4.5, 1), -5, -9, 0, 1, -1]],
        face: face(over(cube(15, 15, 4, fur, [[8, 1, 3, 6, w], [5, 6, 9, 3, w]]), muzzle, c, 5, 9, 18, 15), 6, 13, { at: [[5, 4], [12, 4]], w: 2, h: 3, iris: '#2a1a22', lid: fur, brow: c.d, lash: c.d, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(7, 13, 7, 1); if (mouth > 1) { g.fillStyle = '#ef7a8a'; g.fillRect(9, 14, 3, 1); } } } }),
      };
    },
    J: { len: 7, lx: [-9, 7], far: 3, sway: .4, back: [22, 6], neck: { stand: [9, -12], lie: [10, -2] }, tail: { stand: [-13, -20, .25, -.1], lie: [-14, -10, .5, .3] } },
    draw(p, k, a, q) { quad(p, k, a, q, this.J); } };
  const WOOL = ['#f3eee6', '#f3eee6', '#5b5363', '#a07a5e', '#f2b8cb', '#c9c3cc'];
  ART.sheep = { w: 30, h: 25, r: 10, eat: [2, 8, .3],
    make(v) {
      const wool = WOOL[v % WOOL.length], skin = '#dcb397', c = { ...tones('ahsd', skin), w: wool, W: dim(wool, .7), n: '#9a5f58' };
      const head = over(cube(13, 12, 4, skin, [[4, 0, 9, 3, wool], [0, 0, 4, 5, wool], [4, 3, 3, 1, wool], [10, 3, 3, 1, wool]]), ['.wwwwwwwww..', 'wwwwwwwwwww.'], c, 0, 0, 14, 14, 0, 2);
      return {
        body: { stand: part(fluff(24, 16, wool), 12, 16), lie: part(fluff(26, 13, wool), 13, 13), sit: part(fluff(20, 17, wool), 10, 17) },
        leg: S(3, 5, skin, 1.5, 0, { round: 0, low: 0, marks: [[0, 4, 3, 1, '#6a4a52']] }), legF: S(3, 5, c.s, 1.5, 0, { round: 0, low: 0, shine: 0, marks: [[0, 4, 3, 1, '#573c46']] }), tail: P(['.ww', 'www', 'wwW', '.W.'], c, 2.5, 1),
        wear: [[P(['aaa.', 'aaaa', '.ss.'], c, .5, 1), 7, -8, .2, 0, 1], [P(['.aaa', 'aaaa', '.ss.'], c, 3.5, 1), -5, -8, -.2, 1, -1]],
        face: face(head, 5, 12, { at: [[5, 6], [11, 6]], w: 2, h: 3, iris: '#2a1a26', lid: skin, brow: '#8a5a50', extra(g, m, l, mouth) { g.fillStyle = '#c08a7e'; g.fillRect(7, 10, 4, 1); if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(7, 11, 4, mouth > 1 ? 2 : 1); } } }),
      };
    },
    J: { len: 4, lx: [-7, 5], far: 3, sway: .5, back: [18, 2], neck: { stand: [10, -9], lie: [11, -2], sit: [5, -11] }, tail: { stand: [-11, -14], lie: [-12, -8], sit: [-10, -5] } },
    draw(p, k, a, q) { quad(p, k, a, q, this.J); } };
  ART.goat = { w: 30, h: 28, r: 9, eat: [3, 10, .35],
    make(v) {
      const fur = ['#efe7da', '#cfc6c0', '#b89a86'][v % 3], c = { ...tones('ahsd', fur), m: tone(fur, .3), M: dim(fur, .5), g: '#a79b8d', G: '#6f6470', k: '#5b3a45', n: '#7a5a60' };
      const head = over(cube(12, 12, 4, fur), ['..aaaaaaa..', 'mmmmmmmmmm.', 'mmmmmmmmnnm', 'mmmmmmmmmmm', '.MMMMMMMMM.', '..aa.......', '..as.......', '...s.......'], c, 4, 6, 15, 15);
      return {
        body: { stand: P(['.hhhhhhhhhhhhhhhhh..', 'haaaaaaaaaaaaaaaaaa.', 'haaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaas', 'saaaaaaaaaaaaaaaaass', 'ssasasaaasaasaaasss.', '.s.s.sss.ss.sss.s...'], c, 10, 9), lie: S(22, 10, fur, 11, 10, { round: 2 }) },
        leg: P(['aaa', 'aas', 'aas', 'aas', 'aas', 'aas', 'GGG', 'GGG'], c, 1.5, 0), legF: P(['sss', 'ssd', 'ssd', 'ssd', 'ssd', 'ssd', 'GGG', 'GGG'], c, 1.5, 0), tail: P(['.h.', 'hhh', 'haa', '.aa'], c, 2, 3.5),
        wear: [[P(['g...', 'gg..', 'Ggg.', '.GgG', '..gG', '..gg'], c, 3, 6), 4, -10, .15, 0, 0], [P(['g...', 'gg..', 'Ggg.', '.GgG', '..gG', '..gg'], c, 3, 6), 0, -10, -.1, 1, 0], [P(['aaaa', '.sss'], c, .5, .5), 7, -8, .3, 0, 1], [P(['aaaa', 'sss.'], c, 3.5, .5), -4, -8, -.3, 1, -1]],
        face: face(head, 5, 11, { at: [[4, 3], [9, 3]], w: 2, h: 2, white: '#f7d26a', iris: '#2a1a26', lid: fur, brow: '#8a7c78', extra(g, m, l, mouth) { g.fillStyle = mouth ? '#6b1f33' : '#a88f8c'; g.fillRect(7, 9, 6, mouth ? 2 : 1); if (mouth > 1) { g.fillStyle = '#ef7a8a'; g.fillRect(9, 10, 3, 2); } } }),
      };
    },
    J: { len: 7, lx: [-7, 5], far: 3, sway: .5, back: [16, 8], neck: { stand: [8, -13], lie: [9, -3] }, tail: { stand: [-10, -15, -.2], lie: [-11, -8, -.4] } },
    draw(p, k, a, q) { quad(p, k, a, q, this.J); } };

  const FURS = [['#b3865d', '#f3e3cb'], ['#f4f1ec', '#ffffff'], ['#e6bb72', '#fbeecb'], ['#544e5c', '#8d8596'], ['#c9c1c2', '#f7f3f0']];
  ART.rabbit = { w: 14, h: 17, r: 4, eat: [1, 4, .3],
    make(v) {
      const [fur, belly] = FURS[v % FURS.length], c = { ...tones('ahsd', fur), w: belly, W: dim(belly, .6), n: '#f0939c', k: '#7a2a44' };
      return {
        body: P(['....hhhhh..', '..hhaaaaaa.', '.haaaaaaaaa', 'haaaaaaaaaa', 'haaaaaaaaas', 'aaaaaaaaaas', 'aaaaawwwwas', '.ssswwwwss.'], c, 5, 8), up: P(['...hhhh..', '..haaaaa.', '..aaaaaw.', '.haaaaww.', '.aaaaaww.', 'haaaaaww.', 'haaaaaaw.', 'aaaaaaaa.', 'aaaaaaaas', 'saaaaaass', 'wwwwwssss'], c, 4, 11), flat: P(['..hhhhhhhhh...', '.haaaaaaaaaa..', 'haaaaaaaaaaaa.', 'aaaaaaaaaaaaas', 'saaaaaaaaawwws', '.sssssssswwww.'], c, 6, 6),
        hind: P(['.aaa.', 'aaaaa', 'aaaas', '.wwww'], c, 2, 1), hindF: P(['.sss.', 'sssss', 'ssssd', '.WWWW'], c, 2, 1), front: P(['aa', 'aa', 'ww'], c, 1, 0), frontF: P(['ss', 'ss', 'WW'], c, 1, 0), tail: P(['.ww', 'www', 'wwW'], c, 2, 1.5),
        wear: [[P(['.a.', 'aan', 'ann', 'ann', 'ann', 'aan', '.aa'], c, 1.5, 6.5), 3, -7, .15, 0, 1], [P(['.h.', 'han', 'hnn', 'ann', 'ann', 'aan', 'aa.'], c, 1.5, 6.5), -1, -7, -.1, 0, -1]],
        face: face(pixels(['..hhhhhh..', '.shaaaaaa.', 'sshaaaaaaa', 'sssaaaaaaa', 'sssaaaaaaa', 'ssaaawnwaa', '.saawwkwwa', '..sssswws.'], c), 4, 7, { at: [[3, 2], [7, 2]], w: 2, h: 3, dot: true, iris: v === 1 ? '#b8334a' : '#2a1a26', pupil: '#2a1a26', lid: fur, brow: c.d, mouth: [5, 6, 3, 1] }),
      };
    },
    draw(p, k, a, q) {
      const s = a.swing || 0, sit = a.pose === 'sit', lie = a.pose === 'lie';
      if (lie) { p.put(k.tail, -6, -3); p.put(k.flat, 0, 0); return headOf(p, k, a, { ...q, ear: q.ear + .5, lag: q.lag - .9 }, 5, -1); }
      if (sit) { p.put(k.tail, -5, -2); p.put(k.hindF, 1, -3); p.put(k.up, 0, 0); p.put(k.front, 2, -7, turnBy(-.5 + q.arm)); headOf(p, k, a, q, 1, -9); p.put(k.front, 0, -6, turnBy(-.6 + q.arm)); return; }
      p.put(k.hindF, -1, -3, turnBy(s * .9)); p.put(k.frontF, 5, -3, turnBy(-s * .9)); p.put(k.tail, -5, -6); p.put(k.body, 0, -2); p.put(k.front, 3, -3, turnBy(-s * .8)); p.put(k.hind, -3, -3, turnBy(s)); headOf(p, k, a, q, 4, -6);
    } };
  ART.fox = { w: 28, h: 20, r: 8, eat: [2, 5, .35], bite: [8, 0],
    make(v) {
      const fur = v ? '#f0eef2' : '#ec8a32', dark = v ? '#8f8a9c' : '#4f2e33', c = { ...tones('ahsd', fur), w: '#fff7ec', W: '#dccbd0', k: dark, K: dim(dark), n: '#2b1c26', m: '#7a2a34' };
      return {
        body: { stand: P(['.hhhhhhhhhhhhh..', 'haaaaaaaaaaaaaa.', 'haaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaawwww', 'saaaaaaaaaawwwww', '.ssssssaaaawwww.', '...ssssssssWWW..'], c, 8, 8), sit: P(['.....hhhhh..', '....haaaaaa.', '....aaaaaww.', '...haaaawww.', '...aaaaawww.', '..haaaaawww.', '.haaaaaawww.', '.aaaaaaaww..', 'haaaaaaaak..', 'aaaaaaasak..', 'aaaaaaaskkk.', 'ssssskkskkkk'], c, 7, 12), lie: P(['...hhhhhhhhh....', '.hhaaaaaaaaaaa..', 'haaaaaaaaaaaaaa.', 'haaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa', 'saaaaaaaaaaaaaas', '.ssssssssssssss.'], c, 9, 7) },
        leg: P(['aa', 'ak', 'kk', 'kk', 'kk', 'kk'], c, 1, 0), legF: P(['ss', 'sK', 'KK', 'KK', 'KK', 'KK'], c, 1, 0),
        tail: [[P(['aaaa', 'aaaas', 'aaaas', 'aaaas', '.aas.', '..s..'], c, 2.5, 6), 5], [P(['.www.', 'wwwww', 'wwwwW', 'wawaW', 'aaaaa', 'aaaas'], c, 2.5, 6), 4]], wrap: P(['..aaaaaaaaaaww..', '.aaaaaaaaaaawwww', 'aaaaaaaaaaawwwww', '.ssssssssssWWWW.'], c, 8, 4),
        wear: [[P(['..k', '.kk', 'kka', 'kaa', 'aaa'], c, 1.5, 4.5), 6, -8, .05, 0, 1], [P(['k..', 'kk.', 'akk', 'aak', 'aaa'], c, 1.5, 4.5), -2, -8, -.05, 0, -1]],
        face: face(pixels(['.hhhhhhhhhhh......', 'sshhaaaaaaaaa.....', 'ssshaaaaaaaaa.....', 'sssaaaaaaaaaa.....', 'sssaaaaaaaaaa.....', 'sswwaaaaaaaaaaa...', 'swwwwwaaaaaaaaannn', 'swwwwwwwwwwwwwwnn.', '.wwwwwwmmmmmmmmW..', '..WWWWWWWWWWW.....'], c), 6, 9, { at: [[4, 3], [9, 3]], w: 2, h: 2, iris: '#2a1a26', lid: fur, line: '#4f2430', brow: dark, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(8, 8, 6, 2); g.fillStyle = '#ef7a8a'; g.fillRect(9, 9, 4, 1); } } }),
      };
    },
    J: { len: 6, lx: [-6, 5], far: 3, sway: .6, back: [14, 4], neck: { stand: [7, -9], sit: [3, -10], lie: [6, -2] }, tail: { stand: [-7, -11, -1.35, .15], sit: [-6, -2, -1.4, .3], lie: null } },
    draw(p, k, a, q) { quad(p, k, a, q, this.J); if (a.pose === 'lie') p.put(k.wrap, -2, 0); } };
  const FROGS = [['#e08a3c', '#ffe6bb', '#ffd98a'], ['#6fae46', '#e4f0b8', '#f7e08a'], ['#d9d0c4', '#fff8ea', '#e9b3a0']];
  ART.frog = { w: 17, h: 13, r: 6, eat: [0, 0, 0],
    make(v) {
      const [skin, belly, eyes] = FROGS[v % FROGS.length], c = { ...tones('ahsd', skin), w: belly, W: dim(belly, .6), k: '#6b3040' };
      return {
        body: face(pixels(['..aaaa...aaaa...', '.haaaah.haaaah..', '.aaaaas.aaaaas..', '.aaaaaaaaaaaaaa.', 'haaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaas', 'akaaaaaaaaaaaaka', 'aakkkkkkkkkkkkas', 'swwwwwwwwwwwwwws', '.swwwwwwwwwwwws.', '..sWWWWWWWWWWs..'], c), 7, 11, { at: [[2, 1], [9, 1]], w: 4, h: 2, white: eyes, iris: '#2a1a26', lid: skin, brow: c.d, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(3, 7, 10, mouth === 3 ? 3 : 2); g.fillStyle = '#ef7a8a'; g.fillRect(5, mouth === 3 ? 9 : 8, 6, 1); } } }),
        hind: P(['.aaa.', 'aaaas', 'aaass', 'aaaaa'], c, 2, 4), hindF: P(['.sss.', 'ssssd', 'sssdd', 'sssss'], c, 2, 4), front: P(['as', 'as', 'aaa'], c, 1, 0), long: P(['aaaaaaaa', '.ssssaaa'], c, 1, 1),
        puff: P(['.www.', 'wwwww', 'wwwwW', '.WWW.'], { w: tone(eyes, .3), W: eyes }, 2.5, 1),
      };
    },
    draw(p, k, a, q) {
      const air = a.air > 1; if (air) { p.put(k.long, -5, -3, turnBy(2.6)); p.put(k.long, -3, -3, turnBy(2.5)); } else { p.put(k.hindF, 7, 0); p.put(k.hind, -7, 0); }
      p.group(Math.round(q.hx), (air ? -1 : 0) + Math.round(q.hy), turnBy(q.hr), 1, 1, () => { p.put(k.body(a.mood, a.look, a.mouth), 0, 0); if (q.arm > .15) p.put(k.puff, 1, -3, 0, .6 + q.arm, .5 + q.arm); });
      p.put(k.front, -3, -2, air ? -.8 : 0); p.put(k.front, 4, -2, air ? -.8 : 0);
      if (a.tongue) { const [tx, ty] = a.tongue, n = Math.ceil(Math.hypot(tx - 5, ty + 5) / 2); for (let i = 0; i <= n; i++) p.dab(i === n ? '#ff9db0' : '#e8566f', Math.round(5 + (tx - 5) * i / n) - (i === n ? 1 : 0), Math.round(-5 + (ty + 5) * i / n) - (i === n ? 1 : 0), i === n ? 3 : 2, i === n ? 3 : 2); }
    } };
  ART.turtle = { w: 28, h: 13, r: 10, eat: [2, 3, .3],
    make() {
      const c = { ...tones('ahsd', '#4fa551'), y: '#ece0ae', Y: '#bba47f', G: '#2f7a52' }, t = { ...tones('ahsd', '#93c763'), k: '#3a4a2a' };
      return {
        shell: P(['......hhhhhhh......', '....hhaGaaaGahh....', '...haaaGaaaGaaaa...', '..haaaGGGGGGGaaaa..', '..aGGGaaaaaaaGGGa..', '.aaaaGaaaaaaaGaaaa.', '.aaaaGaaaaaaaGaaas.', 'saaGGGGGGGGGGGGGass', 'yyyyyyyyyyyyyyyyyyy', '.YYYYYYYYYYYYYYYYY.'], c, 9, 10), hole: P(['kkkk', 'kkkk', 'kkkk'], { k: '#1f2f2a' }, 0, 3), spy: { open: P(['w.w', 'w.w'], { w: '#ffffff' }, 1, 1, bare), shut: P(['w.w'], { w: '#6f8f6a' }, 1, 0, bare) },
        fin: P(['aaaa.', 'aaaaa', '.ssaa', '...ss'], t, 1, 1), finF: P(['ssss.', 'sssss', '.ssss'], t, 1, 1), back: P(['aaa', 'aaa', 'sss'], t, 1.5, 0),
        face: face(cube(10, 9, 3, '#93c763', [[1, 2, 2, 2, t.d], [1, 5, 1, 2, t.d], [6, 0, 3, 1, t.s]]), 1, 7, { at: [[4, 2], [8, 2]], w: 2, h: 3, iris: '#1f2430', lid: '#93c763', brow: t.d, extra(g, m, l, mouth) { g.fillStyle = mouth ? '#6b1f33' : '#5c8a45'; g.fillRect(5, 7, 4, 1); } }),
      };
    },
    draw(p, k, a, q) {
      const s = (a.swing || 0) * .6;
      if (a.pose === 'ball') { p.put(k.hole, 7, -1); p.put(k.shell, 0, 0); if (a.peek) p.put(k.spy[a.mood === 'blink' ? 'shut' : 'open'], 9, -3); return; }
      const low = a.pose === 'lie', y = low ? 0 : -2;
      p.put(k.back, 3 - 7, y - 1, turnBy(s)); p.put(k.finF, 8, y - 2, turnBy(.5 - s)); headOf(p, k, a, q, 8, y - 2 + (low ? 2 : 0)); p.put(k.shell, 0, y); p.put(k.back, -7, y - 1, turnBy(-s)); p.put(k.fin, 4, y - 1, turnBy(.6 + s));
    } };
  ART.armadillo = { w: 22, h: 14, r: 7, eat: [2, 4, .4],
    make() {
      const c = { ...tones('ahsd', '#c47f6d'), b: '#9a5650', p: '#ecc2a6', P: '#c18d80', n: '#7a3f48' };
      return {
        shell: P(['....hhhhhhhh....', '..haabaabaabaa..', '.haabaabaabaaaa.', 'haaabaabaabaabaa', 'haabaabaabaabaaa', 'aaabaabaabaabaas', 'aabaabaabaabaass', 'sbaabaabaabaabss', 'sssssssssssssss.', '.PPPPPPPPPPPP...'], c, 8, 10),
        ball: P(['....hhhhhh....', '..hhaabaabaa..', '.haaabaabaaaa.', '.haabaaabaabaa', 'haaabaabaaabaa', 'haabaaabaabaaa', 'abaabaabaaabaa', 'aabaaabaabaaab', 'aabaabaaabaaba', 'aaabaaabaabaas', '.aabaabaaabaas', '.aaabaaabaass.', '..ssabaabass..', '....ssssss....'], c, 7, 7),
        leg: P(['pp', 'pP', 'pp'], c, 1, 0), legF: P(['PP', 'PP', 'PP'], c, 1, 0), tail: P(['aaa..', '.sbaa', '...ss'], c, 4.5, .5),
        wear: [[P(['.p', 'pn', 'pn', 'pp'], c, 1, 3.5), 2, -5, .2, 0, 1], [P(['p.', 'np', 'np', 'pp'], c, 1, 3.5), -1, -5, -.1, 0, -1]],
        face: face(pixels(['.aaaaa....', 'bhaaaaa...', 'spppppp...', 'spppppppp.', 'PpppppppPn', '.PPPPPPP..'], c), 2, 5, { at: [[3, 2], [6, 2]], w: 1, h: 2, dot: true, tight: true, iris: '#2a1a26', lid: '#ecc2a6', mouth: [5, 5, 3, 1] }),
      };
    },
    draw(p, k, a, q) {
      if (a.pose === 'ball') { p.group(0, -7, turnBy(a.roll || 0), 1, 1, () => p.put(k.ball, 0, 0)); if (a.peek) p.group(4, -4, 0, 1, 1, () => { wear(p, k.wear, q, false); p.put(k.face(a.mood, a.look, 0), 0, 0); }); return; }
      const s = (a.swing || 0) * .6, low = a.pose === 'lie', y = low ? 0 : -2;
      if (!low) { p.put(k.legF, -3, y - 1, turnBy(s)); p.put(k.legF, 6, y - 1, turnBy(-s)); } p.put(k.tail, -6, y - 3, turnBy(q.tail * .4)); p.put(k.shell, 0, y); if (!low) { p.put(k.leg, -5, y - 1, turnBy(-s)); p.put(k.leg, 4, y - 1, turnBy(s)); } headOf(p, k, a, q, 7, y - 1);
    } };

  ART.vulture = { w: 38, h: 28, r: 8, eat: [4, 12, .5], fly: true,
    make() {
      const c = { a: '#e5705c', h: '#f79a84', s: '#c04a44', b: '#a8481c', B: '#5d3128', w: '#f4e6d2', W: '#cbb9a8', g: '#a2958c', G: '#6f646a', k: '#3a2b40', K: '#2b2033', l: '#57455c', r: '#743a2c', R: '#552820', q: '#96685c', t: '#8a4f3e', T: '#653529', f: '#a79a94' };
      return {
        face: face(pixels(['.hhhhhhhhh.......', 'saaaaaaaaaa......', 'saaaaaaaaaabbbb..', 'saaaaaaaaaabbbBB.', 'ssaaaaaaaaabbbBBB', 'sssaaaaaaabbbbBBB', '..ssssssss...BBB.', '..............B..'], c), 3, 6, { at: [[6, 1]], w: 4, h: 3, iris: '#2a1a26', lid: '#e5705c', brow: '#8f2f34', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(10, 5, 5, 1); } } }),
        ruff: P(['..gggwww..', '.ggGGgwww.', '.gGGggGwww', 'gggwwwgGww', 'gGwwwwwGww', 'gwwwwwwGgw', '.wwwwwWGgw', '.WwwwWWGWw', '..WWWW.WW.'], c, 5, 7),
        body: P(['....kkkkkkkkk...', '..kkkkkllkkkkk..', '.kkkkkllkkkkkkkk', 'kkkkkllkkkkkkkkk', 'kkkkllkkkkkkkkkB', 'KkkkkkkkkkkkkkBB', '.KKKkkkkkkkkBBB.', '...KKKKKKKBBB...'], c, 8, 8),
        wing: P(['rrrrrrrrrrrrrrrrrr......', 'rrrrrrrrrrrrrrrrrrrrr...', 'rrrqqqrrrrrrrRRrrrrrrrr.', 'Rrrqqqrrrrrrrrrrrrrrrrrr', '.RrrrrrrrRRqqqrrrrrrrrrr', '..RrrrrrrRRqqqrRRrqqqrrr', '....RrrrrrrrrrrRRrqqqrrr', '......RRrrrrrrrrrrrrrRR.', '........RRRRrrrrrRRRR...', '............RRRRR.......'], c, 21, 2),
        tail: P(['KkkkkK', 'kklkkk', 'kklkkK', 'kKlkkK', '.K.KK.'], c, 5, 0), thigh: P(['tttttt', 'trtttT', 'tttttT', 'TtttTT', '.TTTT.'], c, 3, 0), thighF: P(['TTTTT', 'TTTTT', 'TTTTT', 'TTTT.'], c, 2.5, 0), foot: P(['.ff.', '.ff.', 'ffff'], c, 2, 0), far: P(['RRRRRRRRRRRRRRRR....', 'RRRRRRRRRRRRRRRRRR..', '..RRRRRRRRRRRRRRRRR.', '....RRRRRRRRRRRRRRR.', '.......RRRRRRRRRR...'], c, 18, 1),
      };
    },
    draw(p, k, a, q) {
      const fly = a.pose === 'fly';
      if (fly) { p.put(k.far, 4, -13, turnBy(q.wing + .15)); p.put(k.tail, -6, -11, 1.3); p.put(k.foot, -4, -8, .9); p.put(k.body, 1, -7, turnBy(.12)); p.put(k.ruff, 8, -9); headOf(p, k, a, q, 14, -12); p.put(k.wing, 4, -13, turnBy(q.wing)); return; }
      const s = (a.swing || 0) * .4; p.put(k.tail, -7, -10, .25); p.put(k.foot, 5, -3); p.put(k.thighF, 4, -7, turnBy(s)); p.put(k.foot, 0, -3); p.put(k.body, 1, -6, turnBy(-.21)); p.put(k.thigh, 0, -8, turnBy(-s)); p.put(k.ruff, 8, -13); p.put(k.wing, 4, -17, turnBy(-.35 + q.wing)); headOf(p, k, a, q, 13, -17);
    } };
  const PARROTS = [['#e8433f', '#ffd24a', '#3f7fe0'], ['#3f7fe0', '#ffd24a', '#2f55b8'], ['#6cc04a', '#b9e06a', '#2f8a5a'], ['#46c9c4', '#f6f2d8', '#1f8f96'], ['#b9bcc8', '#f4d870', '#8a8fa3']];
  ART.parrot = { w: 14, h: 17, r: 3, eat: [2, 5, .5], fly: true,
    make(v) {
      const [a, b, d] = PARROTS[v % PARROTS.length], c = { ...tones('ahsq', a), b, B: dim(b, .7), d, D: dim(d, .7), w: '#fff6ea', k: '#3b3244', K: '#6b6076', f: '#8d8494' };
      return {
        body: P(['.hhhhh..', 'haaaaaa.', 'haaaaaa.', 'aaaaaaa.', 'aaaaaaa.', 'aaaaaas.', '.aaaass.', '..ssss..'], c, 4, 8), wing: P(['aaaa', 'aaaa', 'bbbb', 'bbbb', 'dddd', '.ddD', '..dD', '...D'], c, 2, 1), tail: P(['aaa', 'aas', 'aas', 'dad', 'ddD', 'dD.', 'd..'], c, 1.5, 0), foot: P(['f.', 'ff'], c, .5, 0, bare),
        wear: [[P(['aa..', '.aaa', '..aa'], c, 3, 2.5), 0, -6, 0, 0, -1]],
        face: face(pixels(['.hhhhh....', 'haaaaaa...', 'haaaaaaKK.', 'aaaaaaaKkk', 'aawwwaakkk', '.awwwaa.kk', '..sss....k'], c), 3, 6, { at: [[3, 2]], w: 3, h: 2, iris: '#2a1a26', lid: a, brow: c.q, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(7, 5, 2, 1); } } }),
      };
    },
    draw(p, k, a, q) {
      const fly = a.pose === 'fly', y = fly ? -3 : -2;
      if (fly) { p.put(k.tail, -3, y - 2, 1.1 + q.tail * .4); p.put(k.wing, 1, y - 6, turnBy(1.5 + q.wing)); p.put(k.body, 0, y, .5); headOf(p, k, a, q, 3, y - 6); p.put(k.wing, 0, y - 6, turnBy(1.2 + q.wing)); return; }
      p.put(k.tail, -3, y - 2, turnBy(.35 + q.tail * .4)); p.put(k.foot, 1, -2); p.put(k.foot, -1, -2); p.put(k.body, 0, y + 1); headOf(p, k, a, q, 1, y - 6); p.put(k.wing, -1, y - 6, turnBy(.15 + q.wing));
    } };
  const BIRDS = [['#a5764f', '#f2e2c8', '#7a4f38'], ['#7d8596', '#f08a4a', '#5a6070'], ['#4f8fd9', '#ffe27a', '#2f5fa8'], ['#e2524a', '#ffd9b8', '#a83238']];
  ART.bird = { w: 14, h: 12, r: 3, eat: [1, 4, .6], fly: true,
    make(v) {
      const [a, b, d] = BIRDS[v % BIRDS.length], c = { ...tones('ahsq', a), b, B: dim(b, .7), d, o: '#f0a02c', f: '#8a5a4a' };
      return { body: face(pixels(['....hhhh....', '...haaaaa...', '...aaaaaaoo.', '...aaaaaaoo.', '..haaaaabb..', '.aaaaaabbbb.', 'aaaaaabbbbb.', 'aaaaaabbbbb.', '.saaaabbbB..', '..sssBBBB...'], c), 5, 10, { at: [[6, 2]], w: 2, h: 2, dot: true, tight: true, iris: '#2a1a26', lid: a, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#7a2330'; g.fillRect(9, 3, 2, 1); } } }), wing: P(['aaaa..', 'ddddda', '.ddddd', '...ddd'], { a: tone(a, .15), d }, 4.5, .5), tail: P(['dd..', 'ddd.', '.ddd', '..dd'], c, 3, 3), foot: P(['f', 'f'], c, .5, 0, bare) };
    },
    draw(p, k, a, q) { const fly = a.pose === 'fly', y = fly || a.pose === 'lie' ? 0 : -1; p.group(0, y, turnBy(q.hr * .7), a.back ? -1 : 1, 1, () => { p.put(k.tail, -4, -3, turnBy(q.tail * .5 + (fly ? .3 : 0))); if (fly) p.put(k.wing, 1, -5, turnBy(q.wing + .4)); p.put(k.body(a.mood, a.look, a.mouth), 0, Math.round(q.hy * .3)); p.put(k.wing, 1, -5, turnBy(fly ? q.wing : q.wing * .7 - .1)); }); if (y) { p.put(k.foot, 0, -2); p.put(k.foot, 2, -2); } } };
  ART.gull = { w: 20, h: 14, r: 4, eat: [2, 5, .5], fly: true, bite: [8, -1],
    make() {
      const c = { ...tones('ahsd', '#f7f5f2'), b: '#a8b2c4', B: '#7d879c', k: '#3b3a4a', o: '#f5a02c', r: '#e2433c' };
      return { face: face(pixels(['.hhhhh.....', 'haaaaaa....', 'haaaaaaooo.', 'aaaaaaaooor', '.aaaaaa..o.', '..sssss....'], c), 2, 5, { at: [[4, 1]], w: 2, h: 2, tight: true, iris: '#2a1a26', lid: '#f7f5f2', brow: '#7d879c', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#7a2330'; g.fillRect(7, 3, 2, 1); g.fillStyle = '#dc8322'; g.fillRect(7, 4, 3, 1); } } }), body: P(['....hhhhhhh..', '..aaaaaaaaaa.', '.aaaaaaaaaaaa', 'aaaaaaaaaaaaa', '.aaaaaaaaaas.', '...sssssss...'], c, 6, 6), wing: P(['kbbbbbbbbb..', '.kkbbbbbbbbb', '...kbbbbbbbb', '......BBBB..'], c, 10, 1), leg: P(['o', 'o', 'o', 'oo'], c, .5, 0, bare) };
    },
    draw(p, k, a, q) { const fly = a.pose === 'fly', y = fly ? -2 : -3, s = (a.swing || 0) * .5; if (!fly) { p.put(k.leg, 2, -4, turnBy(s)); p.put(k.leg, -1, -4, turnBy(-s)); } else p.put(k.wing, 3, y - 4, turnBy(q.wing + .2)); p.put(k.body, 0, y); headOf(p, k, a, q, 6, y - 3); p.put(k.wing, 3, y - 4, turnBy(fly ? q.wing : -.1 + q.wing)); } };
  ART.owl = { w: 16, h: 19, r: 4, eat: [0, 3, .2], fly: true,
    make(v) {
      const [fur, light] = v ? ['#f1eef0', '#ffffff'] : ['#9c6b48', '#e9c9a0'], c = { ...tones('ahsd', fur), w: light, W: dim(light, .7), b: v ? '#b9b3c2' : '#6f4534', o: '#f0a02c' };
      return { face: face(pixels(['a...........a', 'aahhhhhhhhhaa', '.aawwwaawwwaa', '.awwwwwwwwwwa', '.awwwwwwwwwwa', '.awwwwoowwwwa', '.aawwwoowwwas', '..sssssssss..'], c), 6, 7, { at: [[3, 3], [8, 3]], w: 3, h: 3, white: '#ffd24a', iris: '#2a1a26', pupil: '#2a1a26', lid: light, line: '#6a4438', brow: c.b }), body: P(['.hhhhhhhhh.', 'haaaaaaaaaa', 'aawwwwwwwaa', 'aawbwwbwwaa', 'aawwwwwwwaa', 'aawwbwwbwaa', 'aawwwwwwwas', '.aawwwwwas.', '..sssssss..'], c, 5.5, 9), wing: P(['aaaa', 'abaa', 'aaba', 'abaa', 'aaab', '.aas', '..ss'], c, 2, 1), foot: P(['oo.oo'], c, 2.5, 0) };
    },
    draw(p, k, a, q) { const fly = a.pose === 'fly', y = fly ? -2 : -1; if (fly) p.put(k.wing, 4, y - 8, turnBy(-1.4 - q.wing), 1.4, 1.4); p.put(k.foot, 0, y); p.put(k.body, 0, y); headOf(p, k, a, q, 0, y - 7); if (fly) p.put(k.wing, -4, y - 8, turnBy(1.4 + q.wing), 1.4, 1.4); else { p.put(k.wing, -5, y - 7, turnBy(.1 + q.wing)); p.put(k.wing, 5, y - 7, turnBy(-.1 - q.wing), -1, 1); } } };

  ART.bee = { w: 17, h: 15, r: 4, fly: true,
    make() {
      const c = { ...tones('ahs', '#f7c840'), b: '#54302a', B: '#3c2129', w: '#eaf6ff', W: '#b9d3ee', k: '#3c2129' };
      return {
        body: face(pixels(['.hhhhhhhhhhhh..', 'hahbbhahbbhaaa.', 'aaabbaaabaaaaaa', 'aaabbaaabaaaaaa', 'aaabbaaabaaaaaa', 'aaabbaaabaaaaaa', 'aaabbaaabbaaaaa', 'saabbsaabbsaaas', '.ssBBsssBBssss.'], c), 7, 5, { at: [[9, 3], [12, 3]], w: 2, h: 3, dot: true, tight: true, iris: '#2a1a3a', pupil: '#2a1a3a', lid: '#f7c840', extra(g, m) { if (m === 'angry') { g.fillStyle = '#e2333c'; g.fillRect(9, 4, 2, 2); g.fillRect(12, 4, 2, 2); } } }),
        wing: P(['.ww...', 'wwww..', 'wwwwww', 'WwwwwW', '.WwwW.'], c, 4, 5), wingF: P(['.WW..', 'WWWW.', 'WWWWW', '.WWWW'], c, 3, 4), feel: P(['kk', 'k.'], c, 0, 2, bare), sting: P(['kk'], c, 1, 0, bare), leg: P(['k.k.k'], c, 2, 0, bare), dust: P(['y.y', '.y.', 'y.y'], { y: '#fff3b0' }, 1.5, 1.5, bare),
      };
    },
    draw(p, k, a, q) { const y = -7; p.put(k.wingF, 1, y - 5, turnBy(.5 + q.wing)); p.put(k.sting, -8, y); p.put(k.leg, 1, y + 4); p.put(k.body(a.mood, a.look, 0), 0, y); p.put(k.feel, 5, y - 5); p.put(k.wing, -1, y - 5, turnBy(-.1 - q.wing)); if (a.full) p.put(k.dust, -2, y + 2); } };
  const FLIES = [['#f08a2c', '#ffd24a', '#5a2a30'], ['#5fa8f0', '#d8f0ff', '#2f3f7a'], ['#fff6ea', '#ffd24a', '#8a7a86'], ['#e86ab0', '#ffd0e8', '#7a2a5e'], ['#8fd04a', '#f0ffb0', '#3a6a3a']];
  ART.butterfly = { w: 13, h: 11, r: 2, fly: true,
    make(v) { const [a, b, d] = FLIES[v % FLIES.length], c = { a, b, d, k: '#3a2a38' }; const rows = ['.aaa...', 'dabba..', 'dabbba.', 'daabbaa', '.aaaaaa', '...aaaa', '..abbaa', '..abba.', '...dd..']; return { wing: P(rows, c, 7, 4), wingF: P(rows, { a: dim(a, .7), b: dim(b, .7), d }, 7, 4), body: P(['k.k', '.k.', 'kk.', 'kk.', 'kk.', '.k.'], c, 1, 3, bare) }; },
    draw(p, k, a, q) { const open = Math.max(.25, Math.abs(Math.cos(q.wing))), sit = a.pose === 'sit', y = sit ? -4 : -5; p.put(k.wingF, 1, y, sit ? .1 : .3, sit ? .8 : -open * .8, 1); p.put(k.body, 0, y, sit ? .4 : .2); p.put(k.wing, 0, y, sit ? .25 : -.15, sit ? open : open, 1); } };
  ART.bat = { w: 20, h: 13, r: 3, fly: true,
    make() {
      const c = { ...tones('ahsd', '#7d5a54'), k: '#3a2530', p: '#e0a08e', m: '#533a42', M: '#3f2b35' };
      return { body: face(pixels(['a......a', 'aa....aa', 'apa..apa', '.hhhhhh.', 'haaaaaaa', 'aaaaaaaa', 'aaappaaa', 'saaaaaas', '.saaaas.', '..ssss..'], c), 4, 6, { at: [[1, 4], [5, 4]], w: 2, h: 2, tight: true, iris: '#2a1a26', lid: '#7d5a54', mouth: [3, 7, 2, 1], extra(g) { g.fillStyle = '#ffffff'; g.fillRect(3, 8, 1, 1); g.fillRect(5, 8, 1, 1); } }), wing: P(['.......mm', '...mmmmmm', '.mmmMmmMm', 'mmmMmmMmm', 'm.mMm.MMm', '...m...MM'], c, 8.5, 1.5), wrap: P(['mm', 'mm', 'mM', 'mM', '.M'], c, 1, 0), foot: P(['m.m'], c, 1.5, 0, bare) };
    },
    draw(p, k, a, q) {
      if (a.pose === 'hang') return p.group(0, 0, 0, 1, -1, () => { p.put(k.foot, 0, -1); p.put(k.body(a.mood, a.look, a.mouth), 0, -6); p.put(k.wrap, -4, -8); p.put(k.wrap, 4, -8, 0, -1, 1); });
      const y = -6; p.put(k.wing, -3, y, turnBy(q.wing * .8)); p.put(k.wing, 3, y, turnBy(-q.wing * .8), -1, 1); p.put(k.body(a.mood, a.look, a.mouth), 0, y);
    } };

  ART.crab = { w: 27, h: 15, r: 9, eat: [0, 0, 0],
    make() {
      const c = { ...tones('ahsd', '#ee6246'), w: '#ffd9b8', k: '#6b1f33' };
      const claw = ['.aaaa...', 'haaaa.aa', 'haaa..aa', 'aaaa.aaa', 'aaaaaaas', 'saaaaaas', '.ssssss.'], shut = ['........', '.haaaaa.', 'haaakaaa', 'haakaaaa', 'aaaaaaas', 'saaaaaas', '.ssssss.'];
      return {
        body: face(pixels(['..aaaa...aaaa..', '..aaaa...aaaa..', '..aaaa...aaaa..', '...ss.....ss...', '.hhhhhhhhhhhhh.', 'haaaaaaaaaaaaaa', 'haabaaaaaaabaaa', 'aaaaaaaaaaaaaaa', 'saaaaaaaaaaaaas', '.sswwwwwwwwwss.'], { ...c, b: c.h }), 7, 10, { at: [[2, 0], [9, 0]], w: 4, h: 3, iris: '#2a1a26', lid: '#ee6246', brow: c.d, mouth: [6, 7, 4, 1], extra(g, m, l, mouth) { if (!mouth) { g.fillStyle = c.d; g.fillRect(6, 7, 4, 1); } } }),
        leg: P(['aaa', '.aa', '..a', '..s'], c, .5, .5), legF: P(['sss', '.ss', '..s', '..d'], c, .5, .5), claw: P(claw, c, 4, 7), shut: P(shut, c, 4, 7), small: P(['aa.aa', 'aa.aa', 'aaaaa', '.sss.'], c, 2.5, 4), arm: P(['aa', 'as', 'as'], c, 1, 3),
      };
    },
    draw(p, k, a, q) {
      const s = a.swing || 0; for (const [x, i] of [[-6, 0], [-3, 1], [0, 2]]) p.put(i % 2 ? k.legF : k.leg, x - 1, -4, turnBy((i % 2 ? s : -s) * .5), -1, 1); for (const [x, i] of [[6, 0], [3, 1], [0, 2]]) p.put(i % 2 ? k.legF : k.leg, x + 1, -4, turnBy((i % 2 ? -s : s) * .5));
      p.put(k.arm, 7, -6, turnBy(.7 + q.arm2)); p.group(7, -6, turnBy(.7 + q.arm2), 1, 1, () => p.put(k.small, 0, -3, turnBy(-.5 - q.arm2 * .6)));
      p.group(Math.round(q.hx), -3 + Math.round(q.hy * .5), turnBy(q.hr * .5), 1, 1, () => p.put(k.body(a.mood, a.look, a.mouth), 0, 0));
      p.put(k.arm, -7, -6, turnBy(-.7 - q.arm)); p.group(-7, -6, turnBy(-.7 - q.arm), 1, 1, () => p.put(a.snap ? k.shut : k.claw, 0, -3, turnBy(.5 + q.arm * .6)));
    } };
  ART.penguin = { w: 17, h: 21, r: 5, eat: [2, 5, .5],
    make(v) {
      const c = { ...tones('ahsd', v ? '#4f5f86' : '#343c5c'), w: '#fffaf0', W: '#cfcbe0', y: '#ffd24a', o: '#f59a2c', O: '#c9661f' };
      return {
        body: P(['...hhhhhh...', '..haaawwww..', '.haaawwwwww.', '.haaawwwwww.', '.aaawwwwwwww', 'aaaawwwwwwww', 'aaaawwwwwwww', 'aaaawwwwwwww', 'aaaawwwwwwwW', 'saaawwwwwwWW', '.saaWWWWWWW.', '..ssWWWWWW..'], c, 6, 12), flip: P(['aaa', 'haa', 'haa', 'aaa', 'aas', 'aas', '.s.'], c, 1.5, 1), flipF: P(['sss', 'sss', 'sss', 'ssd', 'ssd', '.d.'], c, 1.5, 1), foot: P(['ooo', 'oooo'], c, 1.5, 1), footF: P(['OOO', 'OOOO'], c, 1.5, 1),
        face: face(pixels(['..hhhhhhh....', '.shaaaaaaa...', 'ssyyaaaayyaa.', 'saaawwaawwaa.', 'saawwwwwwwwa.', 'saawwwwwwwwa.', 'saawwwooowwa.', 'saaawwoooooo.', '.saaawwOOOw..', '..ssswwwws...'], c), 6, 9, { at: [[4, 4], [8, 4]], w: 2, h: 2, white: '#fffaf0', dot: true, iris: '#2a1a26', lid: '#fffaf0', tight: true, spark: false, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#7a2330'; g.fillRect(6, 8, 4, 1); g.fillStyle = '#c9661f'; g.fillRect(6, 9, 3, 1); } } }),
      };
    },
    draw(p, k, a, q) {
      if (a.pose === 'slide') return p.group(-3, -6, 1.4, 1, 1, () => { p.put(k.footF, 1, 6, .8); p.put(k.flipF, 3, -8, -.6 + q.arm); p.put(k.body, 0, 5); p.group(1, -5, -1.2 + q.hr, 1, 1, () => p.put(k.face(a.mood, a.look, a.mouth), 0, 0)); p.put(k.flip, -3, -5, turnBy(.5 + q.arm)); });
      const low = a.pose === 'lie', y = low ? 0 : -1, s = (a.swing || 0) * .4; if (!low) { p.put(k.footF, 3, y - (s > .1 ? 1 : 0), 0); p.put(k.foot, -2, y - (s < -.1 ? 1 : 0), 0); }
      p.put(k.flipF, 5, y - 9, turnBy(-.25 - q.arm)); p.put(k.body, 0, y); headOf(p, k, a, q, 0, y - 9 + (low ? 3 : 0)); p.put(k.flip, -4, y - 9, turnBy(.2 + q.arm));
    } };
  ART.bear = { w: 44, h: 29, r: 15, eat: [3, 7, .3], bite: [9, 0],
    make() {
      const fur = '#f6f3ee', c = { ...tones('ahsd', fur), n: '#2f2a38', k: '#6b1f33', p: '#d9b9b4' };
      const head = over(cube(15, 13, 4, fur), ['.aaaaaa...', 'aaaaaaannn', 'aaaaaaannn', 'aaaaaaaaan', 'aaaaaaaaas', '.ssssssss.'], c, 8, 6, 18, 14);
      return {
        body: { stand: P(['...hhhhhhhhhhhhhhhhhhh.......', '.hhaaaaaaaaaaaaaaaaaaahhhhh..', 'haaaaaaaaaaaaaaaaaaaaaaaaaah.', 'haaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'aaaaahaaaaaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaasssaaaaaaaaa', 'aasssaaaaaaaaaaaaaasaaaaaaaaa', 'aaaasaaaaaaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaasssaaaaaaaaaaaaaaas', 'aaaaaaaaaaaasaaaaaaaaaaaaaaas', 'saaaaaaaaaaaaaaaaaaaaaaaaaass', 'ssaaaaaaaaaaaaaaaaaaaaaaaasss', 'sssssssssssssssssssssssssssss', '.ssssssssssssssssssssssssss..'], c, 15, 14), sit: S(20, 20, fur, 10, 20, { round: 3 }), lie: S(32, 13, fur, 16, 13, { round: 3 }) },
        leg: S(7, 8, fur, 3.5, 0, { round: 0, low: 0, marks: [[0, 7, 7, 1, c.n]] }), legF: S(7, 8, c.s, 3.5, 0, { round: 0, low: 0, shine: 0, marks: [[0, 7, 7, 1, c.n]] }), tail: P(['.aa', 'aaa', 'sa.'], c, 2.5, 1.5),
        wear: [[P(['.aa.', 'apps', 'aaaa'], c, 2, 2.5), 7, -11, 0, 0, .6], [P(['.aa.', 'aaps', 'aaaa'], c, 2, 2.5), -1, -11, 0, 0, -.6]],
        face: face(head, 5, 12, { at: [[5, 3], [11, 3]], w: 2, h: 2, dot: true, iris: '#2a1a26', lid: fur, brow: c.d, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = c.k; g.fillRect(9, 11, 6, 2); g.fillStyle = '#ef7a8a'; g.fillRect(10, 12, 4, 1); } } }),
      };
    },
    J: { len: 7, lx: [-10, 8], far: 3, sway: .4, back: [20, 2], neck: { stand: [13, -10], sit: [5, -14], lie: [14, -1] }, tail: { stand: [-14, -17], sit: [-10, -5], lie: [-16, -8] } },
    draw(p, k, a, q) { quad(p, k, a, q, this.J); } };

  const COATS = ['#f0dfc0', '#8d6245', '#f3efe9', '#a9a0a6'], RUGS = [['#d8403a', '#ffd24a'], ['#3f6fd8', '#ffd24a'], ['#4aa36a', '#fff0c8'], ['#8a4fc0', '#ffb0d8']];
  function tall(p, k, a, q, J) {
    const pose = k.body[a.pose] ? a.pose : 'stand', stand = pose === 'stand', up = stand ? -J.len : 0, s = (a.swing || 0) * J.sway, n = J.neck[pose] || J.neck.stand;
    if (stand) { p.put(k.legF, J.lx[0] + J.far, up - 1, turnBy(s)); p.put(k.legF, J.lx[1] + J.far, up - 1, turnBy(-s)); }
    p.put(k.tail, J.tail[0], up + J.tail[1], turnBy(q.tail)); if (k.hump) p.put(k.hump, -1, up - 12);
    const bend = turnBy(n[2] + q.hr * J.nod + q.hy * .06), head = () => p.group(0, -J.long, turnBy(-bend + q.hr), a.back ? -1 : 1, 1, () => { wear(p, k.wear, q, false); p.put(k.face(a.mood, a.look, a.mouth), Math.round(q.hx), 0); wear(p, k.wear, q, true); });
    p.group(n[0], n[1] + up, bend, 1, 1, () => p.put(k.neck, 0, 0)); p.put(k.body[pose], 0, up);
    if (stand) { p.put(k.leg, J.lx[0], up - 1, turnBy(-s)); p.put(k.leg, J.lx[1], up - 1, turnBy(s)); }
    if (k.rug) p.put(k.rug, J.rug[0], up + J.rug[1]); p.group(n[0], n[1] + up, bend, 1, 1, head);
  }
  ART.llama = { w: 34, h: 40, r: 10, eat: [0, 30, .4],
    make(v) {
      const fur = COATS[v % COATS.length], rug = RUGS[Math.floor(v / 4) % RUGS.length], c = { ...tones('ahsd', fur), m: tone(fur, .4), n: '#7a4a48', r: rug[0], R: dim(rug[0]), y: rug[1] };
      return {
        body: { stand: part(fluff(22, 13, fur, { step: 5, low: 3 }), 11, 13), lie: part(fluff(24, 11, fur, { step: 5, low: 3 }), 12, 11) }, neck: S(8, 17, fur, 4, 16, { round: 1, low: 0, edge: 2, marks: [[1, 4, 3, 2, c.h], [4, 9, 3, 2, c.s]] }),
        leg: S(4, 10, fur, 2, 0, { round: 0, low: 0, marks: [[0, 9, 4, 1, '#5b4a55']] }), legF: S(4, 10, c.s, 2, 0, { round: 0, low: 0, shine: 0, marks: [[0, 9, 4, 1, '#4a3b48']] }), tail: P(['.aa', 'aaa', 'saa', '.s.'], c, 2.5, 1),
        rug: v >= 4 ? P(['yrryrryrryrry', 'rrrrrrrrrrrrr', 'yryryryryryry', 'rrrrrrrrrrrrr', 'rryyrrryyrrrr', 'ryrryrryrryrr', 'rryyrrryyrrrR', 'RRRRRRRRRRRRR', 'y.y.y.y.y.y.y'], c, 6.5, 0) : null,
        wear: [[P(['.a.', 'aa.', 'an.', 'an.', 'aa.'], c, 1, 4.5), 5, -8, .1, 0, 1], [P(['.a.', '.aa', '.na', '.na', '.aa'], c, 1.5, 4.5), 0, -8, -.05, 0, -1]],
        face: face(over(cube(11, 10, 3, fur, [[3, 0, 8, 2, c.h]]), ['mmmmmm', 'mmmnnm', 'mmmmmm', 'MkkkkM'], { ...c, M: dim(fur, .5), k: '#8a5a56' }, 6, 5, 13, 11), 4, 9, { at: [[4, 3], [8, 3]], w: 2, h: 2, dot: true, iris: '#2a1a26', lid: fur, brow: '#7a5a50', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(7, 8, 4, mouth > 1 ? 2 : 1); } } }),
      };
    },
    J: { len: 9, lx: [-7, 5], far: 3, sway: .4, nod: 1, long: 14, neck: { stand: [8, -7, .1], lie: [9, -5, .1] }, tail: [-11, -11], rug: [-1, -13] },
    draw(p, k, a, q) { tall(p, k, a, q, this.J); } };
  ART.camel = { w: 48, h: 44, r: 14, eat: [0, 28, .5],
    make() {
      const fur = '#e2b063', c = { ...tones('ahsd', fur), m: tone(fur, .4), n: '#7a4a38', b: '#a8743c' };
      return {
        body: { stand: S(30, 13, fur, 15, 13, { round: 2, marks: [[3, 2, 6, 2, c.h], [20, 4, 5, 2, c.h]] }), lie: S(32, 12, fur, 16, 12, { round: 2 }) }, hump: P(['....bbbbbb....', '..bbhhhhbbbb..', '.bhhaaaaaabbb.', 'bhaaaaaaaaaabb', 'haaaaaaaaaaaab', 'haaaaaaaaaaaaa', 'aaaaaaaaaaaaaa', 'aaaaaaaaaaaaaa'], c, 7, 8),
        neck: S(8, 18, fur, 4, 17, { low: 0, edge: 2, marks: [[1, 3, 3, 3, c.h], [0, 14, 8, 2, c.b]] }), leg: S(5, 16, fur, 2.5, 0, { round: 0, low: 0, marks: [[0, 6, 5, 2, c.s], [0, 14, 5, 2, c.b]] }), legF: S(5, 16, c.s, 2.5, 0, { round: 0, low: 0, shine: 0, marks: [[0, 14, 5, 2, c.n]] }), tail: P(['aa', 'as', 'as', 'as', 'bb', 'bb'], c, 1, .5),
        wear: [[P(['aa.', 'aaa', 'saa'], c, 1, 2.5), 6, -10, .2, 0, 1], [P(['.aa', 'aaa', 'aas'], c, 2, 2.5), 0, -10, -.2, 1, -1]],
        face: face(over(cube(13, 11, 4, fur, [[4, 0, 6, 2, c.b]]), ['.mmmmmmmm', 'mmmmmmmmm', 'mmmmmnmnm', 'mmmmmmmmm', 'mkkkkkkkm', '.mmmmmmm.'], { ...c, k: '#8a5a3a' }, 7, 5, 16, 12), 5, 10, { at: [[5, 3], [10, 3]], w: 2, h: 3, iris: '#3a2420', lid: tone(fur, -.2), line: '#4a2a26', brow: c.b, lash: '#6a4028', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(8, 9, 7, 2); g.fillStyle = '#ef7a8a'; g.fillRect(9, 10, 4, 1); } } }),
      };
    },
    J: { len: 15, lx: [-11, 8], far: 4, sway: .35, nod: 1, long: 14, neck: { stand: [13, -5, .5], lie: [14, -5, .5] }, tail: [-15, -10] },
    draw(p, k, a, q) { tall(p, k, a, q, this.J); } };

  ART.meerkat = { w: 13, h: 23, r: 4, eat: [1, 4, .4],
    make() {
      const c = { ...tones('ahsd', '#d9a869'), w: '#f8e6c6', W: '#cfae8f', k: '#5a3834', b: '#a8743f' };
      return {
        up: P(['..hhhhh.', '.haaaaw.', '.aaaaww.', '.baaaww.', '.aaaaww.', '.baaaww.', 'haaaaww.', 'abaaaww.', 'aaaaaawa', 'aabaaaaa', 'aaaaaaas', 'saaaaaas'], c, 4, 12), long: P(['.hhhhhhhhhh.', 'haabaabaabaa', 'aaabaabaabaa', 'saaaaaaaaaaa', '.sWWWWWWWWs.'], c, 6, 5),
        arm: P(['aa', 'aa', 'as', 'kk'], c, 1, .5), leg: P(['aa', 'as', 'ww'], c, 1, 0), tail: [[P(['aa', 'aa', 'as', 'as'], c, 1, 4), 3], [P(['kk', 'kk', 'aa', 'as'], c, 1, 4), 3]],
        wear: [[P(['k.', 'kk'], c, .5, 1), 6, -6, 0, 0, 1], [P(['.k', 'kk'], c, 1.5, 1), -3, -6, 0, 1, -1]],
        face: face(pixels(['.hhhhhhhh...', 'shaaaaaaa...', 'sakkaaakk...', 'sakkaaakk...', 'saawwwwwwwk.', 'saawwwwwwwk.', '.saawwwwww..', '..sssWWW....'], c), 4, 7, { at: [[2, 2], [7, 2]], w: 2, h: 2, dot: true, tight: true, iris: '#1d1420', lid: '#5a3834', line: '#f8e6c6', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(6, 6, 4, 1); } } }), hill: P(['....bbbbbb....', '..bbaaaaaabb..', '.baakkkkkkaab.', 'baaakkkkkkaaab'], { a: '#d9b26a', b: '#efcf8a', k: '#4a2a30' }, 7, 4),
      };
    },
    draw(p, k, a, q) {
      const s = (a.swing || 0) * .6; if (a.pose === 'run') { fuse(p, () => chain(p, k.tail, -6, -4, -1.1 + q.tail, -.3)); p.put(k.leg, 4, -3, turnBy(-s)); p.put(k.leg, -3, -3, turnBy(s)); p.put(k.long, 0, -2); headOf(p, k, a, q, 6, -4); return; }
      fuse(p, () => chain(p, k.tail, -4, -1, -1.4 + q.tail * .5, .2)); p.put(k.up, 0, 0); p.put(k.arm, 3, -9, turnBy(-.3 + q.arm)); headOf(p, k, a, q, 0, -10); p.put(k.arm, -1, -8, turnBy(-.5 + q.arm));
    } };
  const LOTLS = [['#ffb3cc', '#e8638f'], ['#9fd6f0', '#e8638f'], ['#ffd86a', '#e8983a'], ['#a07a62', '#6a4a44'], ['#6a7fe8', '#f0a83a']];
  ART.axolotl = { w: 24, h: 13, r: 7, eat: [1, 2, .3],
    make(v) {
      const [skin, gill] = LOTLS[v % LOTLS.length], c = { ...tones('ahsd', skin), g: gill, G: dim(gill) };
      return { body: P(['...hhhhhhhh..', '.hhaaaaaaaaaa', 'haaaaaaaaaaaa', 'saaaaaaaaaaaa', '.ssssssssssss'], c, 6, 5), tail: P(['......hhh', '...hhaaaa', '.haaaaaaa', 'haaaaaaaa', 'ssaaaaaaa', '..sssssss'], c, 8, 4), leg: P(['aa', 'aa'], c, 1, 0), gill: P(['g....', '.gg..', 'gggg.', '.gggg', 'ggg..', '..gg.'], c, 4, 3), gillF: P(['....G', '..GG.', '.GGGG', 'GGGG.', '..GGG', '.GG..'], c, 1, 3), face: face(pixels(['.hhhhhhhhhh.', 'shaaaaaaaaaa', 'saaaaaaaaaaa', 'saaaaaaaaaaa', 'saaaaaaaaaaa', 'saaaaaaaaaas', '.ssssssssss.'], c), 5, 6, { at: [[2, 2], [9, 2]], w: 1, h: 2, dot: true, tight: true, iris: '#2a1a26', lid: skin, extra(g, m, l, mouth) { g.fillStyle = mouth ? '#6b1f33' : c.d; g.fillRect(4, 4, 4, mouth ? 2 : 1); } }) };
    },
    draw(p, k, a, q) { if (a.pose === 'back') return p.group(0, -8, 0, 1, -1, () => this.draw(p, k, { ...a, pose: 'stand' }, { ...q, hy: 2 })); const s = (a.swing || 0) * .5; fuse(p, () => { p.put(k.tail, -5, -2, turnBy(q.tail * .4)); p.put(k.body, 0, -1); }); p.put(k.leg, -3, -2, turnBy(s)); p.put(k.leg, 3, -2, turnBy(-s)); p.group(7 + Math.round(q.hx), -1 + Math.round(q.hy * .5), turnBy(q.hr * .6), a.back ? -1 : 1, 1, () => { p.put(k.gill, -4, -5, turnBy(-q.ear * .5)); p.put(k.gillF, 6, -5, turnBy(q.ear * .5)); p.put(k.face(a.mood, a.look, a.mouth), 0, 0); }); } };
  const FISH = [['#e8735a', '#ffd0a8'], ['#c9a878', '#f3e3c3'], ['#ffa02c', '#ffffff'], ['#5f9fe8', '#ffe27a']];
  ART.fish = { w: 12, h: 8, r: 3, make(v) { const [a, b] = FISH[v % FISH.length], c = { ...tones('ahs', a), b }; return { body: face(pixels(['a...hhhh..', 'aa.haaaaa.', 'aaaaabaaaa', 'aaaaabaaaa', 'aa.sabaas.', 'a...ssss..'], c), 5, 3, { at: [[7, 1]], w: 2, h: 2, tight: true, iris: '#2a1a26', lid: a, extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(9, 3, 1, 1); } } }) }; }, draw(p, k, a, q) { p.put(k.body(a.mood, a.look, a.mouth), 0, -3, turnBy(q.hr)); } };
  ART.dolphin = { w: 32, h: 16, r: 10, make() { const c = { ...tones('ahsd', '#7fa3c9'), w: '#eef4fa', W: '#b9cfe2' }; return { body: face(pixels(['..........hhhhhh..........', '.......hhhaaaaaahhh.......', '.....hhaaaaaaaaaaaahh.....', '...hhaaaaaaaaaaaaaaaah....', '..haaaaaaaaaaaaaaaaaaaaaa.', '.haaaaaaaaaaaaaaaaaaaaaaaa', 'aaaaaaaawwwwwwwwwwwwwwwwa.', '.aa...wwwwwwwwwwwwwwwww...', '.........WWWWWWWWWW.......'], c), 13, 5, { at: [[18, 4]], w: 2, h: 2, tight: true, dot: true, iris: '#22304a', lid: '#7fa3c9' }), fin: P(['a....', 'aa...', 'aaaa.', 'aaaaa'], c, 3, 4), tail: P(['aa..', 'aaaa', '.aaa', 'aaaa', 'aa..'], c, 3, 2.5), flap: P(['aaa.', '.aaa', '..aa'], c, .5, .5) }; }, draw(p, k, a, q) { p.put(k.tail, -11, -5, turnBy(q.tail)); p.put(k.fin, 0, -9); p.put(k.body(a.mood, 0, 0), 0, -5); p.put(k.flap, 3, -2, .4); } };

  ART.tumbleweed = { w: 20, h: 20, r: 8, make: () => ({ ball: P(['....d..dd....d......', '...dddddddddddd.....', '..ddybbddyddyddd....', '.dddybbyddyydybdd...', '.ddyyddyybydddyddd..', 'ddybddddybbyyyybdd..', '.dyddrddyddybdddydd.', 'ddybyddyyddybrddybdd', '.dddyyyybyyyyyddydd.', 'ddrddbyddybddyyyydd.', '.ddyyyddryyddddybddd', 'ddybddyyyybydrdydd..', '.dyddddbydddyyybydd.', '.ddybrddyydddyddbdd.', 'dddyyyydybyyyddydd..', '..ddbddyyyybddydddd.', '..dddyddbyddyybdd...', '...dddyyyyyybddd....', '....dddddddddd.d....', '.....d..dd..........'], { d: '#553428', b: '#8a5c36', y: '#d3a45c', r: '#7a3f30' }, 10, 10, { color: '#33202a' }) }), draw(p, k, a) { p.group(0, -10, Math.round((a.roll || 0) / .26) * .26, 1, 1, () => p.put(k.ball, 0, 0)); } };

  const JOBS = [{ robe: '#80543c', trim: '#5e3b2e' }, { robe: '#8d6a42', trim: '#c9a24a', hat: 'straw' }, { robe: '#a8513c', trim: '#f2e2c4', hat: 'book' }, { robe: '#5f6470', trim: '#3a3844', hat: 'smith' }, { robe: '#4169c4', trim: '#e0a63c', hat: 'hood' }];
  function dressed(job) {
    const skin = '#d49f80', dark = '#6a4334', { robe, trim, hat } = JOBS[job], c = { ...tones('ahsd', skin), r: robe, R: dim(robe), t: trim, T: dim(trim) }, hood = hat === 'hood';
    const marks = [[14, 9, 18, 2, dark], [13, 19, 3, 4, tone(skin, .16)], [18, 23, 11, 1, dim(skin, .7)], ...(hood ? [[0, 0, 34, 6, robe], [0, 0, 14, 26, robe], [14, 6, 20, 1, dim(robe)], [14, 0, 2, 9, robe], [3, 3, 4, 3, tone(robe, .3)], [0, 23, 14, 3, trim]] : [[4, 12, 4, 5, dim(skin, .4)]])];
    const head = cube(34, 26, 12, skin, marks), wear = [[S(6, 10, tone(skin, -.05), 3, 0, { marks: [[1, 1, 2, 5, c.h]], low: 2, edge: 1 }), 5, -12, 0, 1, .35]];
    if (hat === 'straw') wear.push([S(36, 8, '#f0cb66', 18, 8, { round: 2, low: 0, marks: [[3, 2, 6, 2, '#ffe39a'], [14, 3, 7, 2, '#d9aa48'], [25, 1, 6, 2, '#ffe39a'], [0, 6, 36, 2, '#b0533c']] }), 0, -21, 0, 1, 0], [S(46, 3, '#f0cb66', 23, 1, { low: 1, marks: [[6, 0, 5, 1, '#ffe39a'], [20, 1, 6, 1, '#d9aa48'], [34, 0, 5, 1, '#ffe39a']] }), 0, -20, 0, 1, 0]);
    if (hat === 'book') wear.push([S(36, 7, '#c9463c', 18, 7, { round: 2, low: 0, marks: [[4, 1, 8, 2, '#e2695c'], [0, 5, 36, 2, '#f2e2c4']] }), 0, -21, 0, 1, 0]);
    if (hat === 'smith') wear.push([P(['kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk', '.........................kkkkkkkk.', '.........................kkkkkkkk.', '..........................kkkkkk..', '...........................kkkk...'], { k: '#33303c' }, 18, 0), 0, -16, 0, 1, 0]);
    const E = { at: [[15, 12], [27, 12]], w: 4, h: 3, iris: '#3f9a4c', pupil: '#1f3a26', lid: skin, brow: dark, line: '#5a3430', extra(g, m, l, mouth) { if (hat === 'book') { g.fillStyle = '#3a2c3a'; for (const x of [14, 26]) { g.fillRect(x, 11, 6, 1); g.fillRect(x, 15, 6, 1); g.fillRect(x, 11, 1, 5); g.fillRect(x + 5, 11, 1, 5); } g.fillRect(20, 12, 6, 1); } if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(18, 22, 11, mouth === 3 ? 3 : 2); g.fillStyle = '#ef7a8a'; g.fillRect(20, 23, 6, 1); } } };
    return {
      face: face(head, 18, 25, E), wear, robe: S(19, 14, robe, 9.5, 14, { round: 0, low: 2, marks: [[7, 0, 6, 14, dim(robe, .6)], [0, 11, 19, 1, trim], ...(hood ? [[2, 3, 3, 3, '#d8403a'], [14, 5, 3, 3, trim]] : [])] }),
      cross: S(24, 7, tone(robe, .1), 12, 3, { round: 1, low: 2, marks: [[8, 2, 8, 4, skin], [8, 5, 8, 1, c.s]] }), arm: S(8, 11, tone(robe, .08), 4, 1, { low: 0, edge: 2, marks: [[0, 8, 8, 3, skin]] }), armF: S(6, 10, dim(robe, .7), 3, 1, { low: 0, shine: 0, marks: [[0, 7, 6, 3, c.s]] }), foot: S(7, 3, '#6a5148', 3.5, 0, { round: 0, low: 1 }), footF: S(7, 3, '#4d3a3c', 3.5, 0, { round: 0, low: 1, shine: 0 }),
    };
  }
  function villager(p, k, a, q) {
    const s = a.swing || 0, up = -2, sit = a.pose === 'sit', free = q.arm < -.5; if (!sit) { p.put(k.footF, 4 + Math.round(s * 2), -2 - (s < -.2 ? 1 : 0)); p.put(k.foot, -4 - Math.round(s * 2), -2 - (s > .2 ? 1 : 0)); }
    const y = sit ? 0 : up; if (free) p.put(k.armF, 9, y - 11, turnBy(q.arm2 - .2)); p.put(k.robe, 0, y, turnBy(s * .04)); if (!free) p.put(k.cross, 1, y - 8 + Math.round(q.hy * .3), turnBy(s * .06));
    headOf(p, k, a, q, 0, y - 12); if (free) p.put(k.arm, -9, y - 11, turnBy(q.arm)); k.held?.(p, a, q, y);
  }
  ART.villager = { w: 36, h: 41, r: 10, eat: [0, 2, .1], make: v => dressed(v % 4), draw: villager };
  ART.trader = { w: 36, h: 41, r: 10, eat: [0, 2, .1], make: () => dressed(4), draw: villager };
  ART.golem = { w: 48, h: 53, r: 16, eat: [0, 0, 0],
    make() {
      const iron = '#ded6cc', c = { ...tones('ahsd', iron), g: '#7aa84a', G: '#4f7f3f', r: '#e23c3c', R: '#a8263a', k: '#8f8790', y: '#ffd24a' };
      const vines = (x, y) => [[x, y, 2, 6, c.g], [x + 2, y + 3, 2, 5, c.G], [x + 1, y + 8, 2, 3, c.g]];
      const leg = m => ({ round: 0, low: 1, edge: 2, marks: m });
      return {
        face: face(cube(22, 20, 7, iron, [[8, 6, 14, 2, c.s], [2, 9, 3, 4, dim(iron, .5)], [10, 17, 9, 1, c.k]]), 11, 19, { at: [[8, 9], [18, 9]], w: 3, h: 3, white: '#fbf4ea', iris: '#d8343a', pupil: '#8f1f30', lid: iron, brow: '#8f8790', line: '#6f6672', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6f6672'; g.fillRect(11, 17, 8, 2); } } }), wear: [[S(6, 9, tone(iron, -.06), 3, 0, { marks: [[1, 0, 2, 5, c.h]], low: 2, edge: 1 }), 4, -10, 0, 1, .2]],
        chest: S(33, 17, iron, 16.5, 17, { round: 2, edge: 5, low: 3, marks: [...vines(5, 2), ...vines(23, 5), [12, 3, 5, 2, c.h], [15, 9, 1, 4, c.k], [16, 12, 3, 1, c.k]] }), belt: S(18, 7, dim(iron, .35), 9, 7, { round: 0, marks: [[3, 2, 2, 5, c.G]] }),
        arm: S(9, 28, iron, 4.5, 3, leg([[2, 16, 2, 6, c.g], [4, 19, 2, 4, c.G], [0, 26, 9, 2, c.s]])), armF: S(8, 27, dim(iron, .6), 4, 3, leg([[3, 10, 2, 7, c.G]])), leg: S(10, 14, iron, 5, 0, leg([[2, 4, 2, 5, c.g]])), legF: S(10, 14, dim(iron, .6), 5, 0, leg([])),
        poppy: P(['.rr.r.', 'rrrrr.', 'rrkkrr', '.rkkrr', '.rrrr.', '...g..', '.g.g..', '.ggg.g', '...ggg', '...g..'], c, 3, 9),
      };
    },
    draw(p, k, a, q) {
      const s = (a.swing || 0) * .3, sit = a.pose === 'sit', up = sit ? -6 : -13; p.put(k.armF, 18, up - 19, turnBy(q.arm2 + s)); if (a.gift) p.group(18, up - 19, turnBy(q.arm2 + s), 1, 1, () => p.put(k.poppy, 1, 25, turnBy(-q.arm2 - s)));
      p.put(k.legF, 6, up - 1, turnBy(sit ? -1.4 : s)); p.put(k.leg, -6, up - 1, turnBy(sit ? -1.4 : -s)); p.put(k.belt, 0, up); p.put(k.chest, 0, up - 5, turnBy(s * .15)); headOf(p, k, a, q, 1, up - 19); p.put(k.arm, -18, up - 19, turnBy(q.arm - s));
    } };
  ART.snowman = { w: 28, h: 40, r: 9, eat: [0, 0, 0],
    make() {
      const snow = '#fdfdff', c = { ...tones('ahsd', '#f09a28'), k: '#5a2418', K: '#8f3f1c', g: '#5f8a3a', n: '#7a5230', N: '#523328' };
      const head = over(cube(20, 16, 6, '#f09a28', [[8, 1, 1, 15, c.s], [13, 1, 1, 15, c.s], [18, 1, 1, 15, c.s], [2, 1, 1, 15, c.d]]), ['.gg', 'gg.'], c, 11, 0, 20, 18, 0, 2);
      return { face: face(head, 10, 17, { at: [[8, 6], [14, 6]], w: 3, h: 3, dot: true, spark: false, iris: c.k, pupil: c.k, white: '#ffe08a', lid: '#f09a28', line: c.k, brow: c.k, extra(g, m, l, mouth) { g.fillStyle = c.k; if (mouth) g.fillRect(9, 12, 7, mouth === 3 ? 4 : 3); else { g.fillRect(8, 12, 9, 1); for (const x of [8, 11, 14]) g.fillRect(x, 13, 2, 1); } } }), top: part(fluff(17, 12, snow, { step: 5, low: 3, dark: '#dfe7f5' }), 8.5, 12), low: part(fluff(23, 14, snow, { step: 6, low: 4, dark: '#dfe7f5' }), 11.5, 14), stick: P(['nn.......', '.nnn...n.', '..Nnnnnn.', '.....Nnnn', '......N.n'], c, 1, 1), stickF: P(['NN......', '.NNN..N.', '...NNNN.', '.....N.N'], c, 1, 1), coal: P(['kk', 'kk'], { k: '#3a3444' }, 1, 1, bare) };
    },
    draw(p, k, a, q) { const y = 0; p.put(k.stickF, 8, y - 19, turnBy(-.3 + q.arm2)); p.put(k.low, 0, y); p.put(k.top, 0, y - 12, turnBy((a.swing || 0) * .08)); p.put(k.coal, 5, y - 17); p.put(k.coal, 5, y - 8); headOf(p, k, a, q, 0, y - 22); p.put(k.stick, -7, y - 19, turnBy(.4 - q.arm), -1, 1); } };

  const MOB = { w: 6, h: 4, pw: 2, ph: 2, white: '#1d2a22', iris: '#e9f7c6', line: '#16211a' };
  ART.zombie = { w: 36, h: 38, r: 9, hostile: 3, eat: [0, 0, 0],
    make() {
      const skin = '#74b062', c = { ...tones('ahsd', skin), p: dim(skin, .6), k: '#1d2a22', t: '#2fa6ad', i: '#4448a8' };
      return {
        face: face(cube(34, 26, 12, skin, [[24, 2, 7, 3, c.p], [13, 19, 4, 5, c.p], [28, 16, 5, 4, c.p], [2, 8, 5, 6, c.p], [16, 6, 4, 2, c.h], [21, 15, 4, 3, c.s], [17, 20, 11, 2, c.k]]), 18, 25, { ...MOB, at: [[14, 11], [26, 11]], lid: skin, brow: '#3f6b3a', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#1d2a22'; g.fillRect(17, 20, 11, mouth === 3 ? 5 : 4); g.fillStyle = '#f0ead8'; g.fillRect(19, 20, 2, 1); g.fillRect(24, 20, 2, 1); } } }),
        torso: S(17, 9, c.t, 8.5, 9, { round: 0, low: 2, marks: [[3, 1, 6, 2, tone(c.t, .3)], [11, 6, 3, 3, c.s]] }), arm: S(7, 17, skin, 3.5, 2, { edge: 2, low: 1, marks: [[0, 0, 7, 6, c.t], [0, 6, 3, 1, c.t]] }), armF: S(6, 15, c.s, 3, 2, { shine: 0, low: 1, marks: [[0, 0, 6, 5, dim(c.t)]] }), leg: S(8, 6, c.i, 4, 0, { round: 0, low: 0, edge: 2, marks: [[0, 5, 8, 1, '#4a4250']] }), legF: S(8, 6, dim(c.i, .8), 4, 0, { round: 0, low: 0, shine: 0, marks: [[0, 5, 8, 1, '#393241']] }),
      };
    },
    J: { legs: 5, hip: 4, arm: [[0, -4], [8, -5]], head: [0, -7] },
    draw(p, k, a, q) { biped(p, k, a, { ...q, arm: q.arm - 1.45, arm2: q.arm2 - 1.6 }, this.J); } };
  ART.skeleton = { w: 36, h: 38, r: 8, hostile: 3, eat: [0, 0, 0],
    make() {
      const bone = '#e2ddd3', c = { ...tones('ahsd', bone), k: '#2c2834', w: '#8a5a34', W: '#5e3b2a', l: '#f2ead8' };
      return {
        face: face(cube(34, 26, 12, bone, [[25, 2, 6, 3, dim(bone, .4)], [3, 7, 6, 5, dim(bone, .5)], [16, 5, 4, 2, c.h], [21, 16, 4, 3, c.k], [14, 21, 17, 1, c.k], [16, 20, 1, 3, c.k], [20, 20, 1, 3, c.k], [24, 20, 1, 3, c.k], [28, 20, 1, 3, c.k]]), 18, 25, { ...MOB, at: [[14, 10], [26, 10]], h: 5, white: c.k, iris: '#ffffff', lid: bone, line: c.k, brow: '#8f8790', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = c.k; g.fillRect(16, 20, 13, mouth === 3 ? 5 : 4); g.fillStyle = bone; for (const x of [17, 20, 23, 26]) g.fillRect(x, 20, 2, 1); } } }),
        torso: P(['aaaaaaaaaa', 'k...aa...k', 'aaaaaaaaaa', 'k...aa...k', '.aaaaaaaa.', '....aa....', '....as....', '..aaaaaa..'].map(r => r.replace(/k/g, '.')), c, 5, 8), arm: S(4, 12, bone, 2, 1, { low: 1, edge: 1, round: 0 }), armF: S(3, 12, c.s, 1.5, 1, { shine: 0, round: 0, low: 1 }), leg: S(4, 7, bone, 2, 0, { round: 0, low: 1, edge: 1 }), legF: S(4, 7, c.s, 2, 0, { round: 0, low: 1, shine: 0 }),
        bow: P(['ww...', '.ww..', '..ww.', '...ww', '...wW', '...wW', '...WW', '..WW.', '.WW..', 'WW...'], c, 3, 5), arrow: P(['f........k', 'ffwwwwwwkk', 'f........k'], { f: '#ffffff', w: '#a8743f', k: '#8f8790' }, 5, 1.5),
        held(p, a, q, up) { p.group(8, up - 6, turnBy(q.arm2), 1, 1, () => { p.put(this.bow, 1, 11, turnBy(1.55)); const pull = a.pull || 0; p.dab('#e8e0d0', -4, 8 - pull * 5, 1, 2); if (pull) { for (let i = 0; i < 5; i++) { p.dab('#e8e0d0', -4 + i, 8 - Math.round(pull * 5 * (1 - i / 5)), 1, 1); } } }); if (a.pull) p.group(8, up - 6, turnBy(q.arm2), 1, 1, () => p.put(this.arrow, 0, 10 - a.pull * 5, turnBy(1.55))); },
      };
    },
    J: { legs: 6, hip: 3, arm: [[-6, -7], [7, -7]], head: [0, -7] },
    draw(p, k, a, q) { biped(p, k, a, q, this.J); } };
  ART.creeper = { w: 26, h: 36, r: 9, hostile: 2, eat: [0, 0, 0],
    make() {
      const g0 = '#66c457', l = '#a5e68a', d = '#3f9a4c', k = '#17281c', c = { ...tones('ahsd', g0) }, spots = (w, h, n, seed) => Array.from({ length: n }, (_, i) => { const r = m => ((Math.sin((i + 1) * 12.9 + seed * 7.7 + m) * 43758.5) % 1 + 1) % 1; return [Math.floor(r(1) * (w - 3)), Math.floor(r(2) * (h - 2)), 2 + Math.floor(r(3) * 3), 2, r(4) < .5 ? l : r(4) < .8 ? d : '#d2f0b8']; });
      return {
        face: face(cube(26, 21, 9, g0, spots(26, 21, 13, 3)), 14, 20, { at: [[11, 6], [19, 6]], w: 4, h: 4, dot: true, spark: false, iris: k, pupil: k, white: '#f4fff0', lid: g0, line: k, brow: d, extra(g, m, look, mouth) { const f = (x, y, w, h) => { g.fillStyle = k; g.fillRect(x, y, w, h); }; if (m === 'happy' || m === 'love') { f(13, 12, 2, 2); f(19, 12, 2, 2); f(14, 14, 6, 3); } else if (m === 'wide' || mouth === 2) f(15, 12, 4, 6); else { f(15, 10, 4, 3); f(13, 13, 8, 3); f(13, 16, 2, 2); f(19, 16, 2, 2); } } }),
        torso: part(cube(16, 13, 6, g0, spots(16, 13, 6, 5)), 8, 13), foot: part(cube(9, 6, 3, g0, [[1, 1, 3, 2, l], [5, 2, 3, 2, d], [0, 5, 9, 1, '#4a4250']]), 4.5, 0), footF: S(8, 6, c.s, 4, 0, { shine: 0, low: 1, marks: [[0, 5, 8, 1, '#393241']] }),
      };
    },
    draw(p, k, a, q) { const s = (a.swing || 0) * .5, up = -5; p.put(k.footF, 5, up, turnBy(-s)); p.put(k.footF, -3, up, turnBy(s)); p.put(k.torso, 0, up + 1); p.put(k.foot, 4, up, turnBy(s)); p.put(k.foot, -5, up, turnBy(-s)); headOf(p, k, a, q, 0, up - 11); } };
  function limb(p, joints, core, line) {
    const at = joints.map(([x, y]) => p.spot(x, y)); A.stroke(p.g, line, at, 3); A.stroke(p.g, core, at, 1.2);
  }
  ART.spider = { w: 38, h: 20, r: 13, hostile: 2, eat: [0, 0, 0],
    make() {
      const fur = '#6a5358', c = { ...tones('ahsd', fur) };
      return { body: P(['....hhhhhhh....', '..hhaaaaaaahh..', '.haaaaaaaaaaaa.', 'haaasaaaasaaaaa', 'haaaassaassaaaa', 'aaaaaasssaaaaaa', 'aaaaaaaaaaaaaaa', 'saaaaaaaaaaaaas', '.sssaaaaaaasss.', '...sssssssss...'], c, 8, 9), neck: S(6, 6, fur, 3, 5, {}), fang: P(['ww', 'w.'], { w: '#f2ead8' }, .5, 0, bare), core: '#8a6c6e', coreF: '#4f3c44', line: '#2a1f2a', face: face(cube(17, 13, 5, fur, [[7, 1, 2, 2, '#ff5a6e'], [14, 1, 2, 2, '#ff5a6e'], [11, 2, 1, 1, '#ff5a6e'], [8, 11, 6, 1, c.d]]), 7, 11, { at: [[7, 5], [13, 5]], w: 3, h: 4, dot: true, iris: '#ff3b52', pupil: '#ff3b52', white: '#ffd0d6', lid: fur, brow: '#2a1f2a', line: '#ffb0ba', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#3a1420'; g.fillRect(8, 10, 6, 2); } } }) };
    },
    draw(p, k, a, q) {
      const s = a.swing || 0, up = a.air > 1, legs = (far) => { for (let i = 0; i < 4; i++) { const right = i > 1, side = right ? 1 : -1, near = i === 1 || i === 2, step = (i % 2 ? s : -s) * 3, x0 = -1 + (i - 1.5) * 3 + (far ? 2 : 0), foot = x0 + side * (near ? 7 : 14) + step + (far ? 3 : 0), knee = x0 + side * (near ? 6 : 10) + step * .5 + (far ? 2 : 0); limb(p, [[x0, -6], [knee, (near ? -13 : -12) - (far ? 1 : 0)], [foot, up ? -3 : (i % 2 ? s : -s) > .3 ? -3 : -1]], far ? k.coreF : k.core, k.line); } };
      legs(true); p.put(k.body, -10, -5, turnBy(.08 + q.tail * .15)); p.put(k.neck, -1, -5); legs(false); headOf(p, k, a, q, 8, -4); p.group(8 + q.hx, -4 + q.hy, turnBy(q.hr), 1, 1, () => { p.put(k.fang, 2, 1); p.put(k.fang, 6, 1); });
    } };
  const SIZES = [11, 17, 26];
  ART.slime = { w: 26, h: 26, r: 8, hostile: 2, size: v => SIZES[v], eat: [0, 0, 0],
    make(v) { const n = SIZES[v], c = '#8fe27c', core = '#5fbf55', side = Math.round(n * .26), in0 = Math.round(n * .2), w = Math.max(2, v + 2), y = Math.round(n * .4); return { face: face(cube(n, n - 1, side, c, [[in0, in0, n - in0 * 2, n - in0 * 2, core], [side, 1, Math.round(n * .3), 2, '#c9f7b4'], [side + 1, 3, 2, 2, '#e6ffd8']], v ? 2 : 1), Math.round(n / 2), n - 1, { at: [[Math.round(n * .36), y], [Math.round(n * .7), y]], w, h: w, dot: true, tight: !v, iris: '#1f3a24', pupil: '#1f3a24', lid: core, line: '#1f3a24', brow: '#2f7a3a', mouth: [Math.round(n * .5), Math.round(n * .68), Math.max(2, Math.round(n * .24)), v ? 2 : 1, '#1f3a24', '#4a9a48'], extra(g, m, l, mouth) { if (!mouth) { g.fillStyle = '#1f3a24'; g.fillRect(Math.round(n * .52), Math.round(n * .7), Math.max(2, Math.round(n * .16)), 1); } } }) }; },
    draw(p, k, a, q) { p.put(k.face(a.mood, a.look, a.mouth), 0, 0, turnBy(q.hr * .3)); } };
  ART.magma = { w: 26, h: 26, r: 8, size: v => SIZES[v], eat: [0, 0, 0],
    make(v) { const n = SIZES[v], c = '#6a2a26', side = Math.round(n * .26), w = Math.max(2, v + 2), rows = 4, h = (n - 1) / rows, img = cube(n, n - 1, side, c, [[side + 1, 2, Math.round(n * .25), Math.max(1, Math.round(n * .1)), '#8f3f30']], 1), E = { at: [[Math.round(n * .36), Math.round(n * .3)], [Math.round(n * .7), Math.round(n * .3)]], w, h: Math.max(1, w - 1), dot: true, spark: false, iris: '#ffb13b', pupil: '#ffe27a', white: '#ffe27a', lid: c, line: '#ff8a2a', brow: '#2a1218' }, f = face(img, Math.round(n / 2), n - 1, E), cuts = {}; return { n, rows, h, f, slice(q, i) { const key = i; const m = cuts[key] ||= new Map(); if (!m.has(q)) { const y0 = Math.round(i * h), y1 = Math.round((i + 1) * h), [t, g] = leaf(n, y1 - y0); g.drawImage(q.raw, 0, -y0); m.set(q, part(t, Math.round(n / 2), y1 - y0, { color: '#2a1218' })); } return m.get(q); }, core: part(slab(Math.max(3, n - 4), n - 4, '#ff8a2a', { round: 1, low: 0, edge: 0, marks: [[1, 1, Math.max(1, n - 7), 2, '#ffd24a'], [2, Math.round(n * .5), Math.max(1, n - 9), 2, '#ffd24a']] }), Math.max(3, n - 4) / 2, n - 4, { color: '#8f2a14' }) }; },
    draw(p, k, a, q) { const whole = k.f(a.mood, a.look, 0), gap = Math.max(0, (a.gap || 0) * 2); p.put(k.core, 0, -1, 0, 1, 1 + gap * .1); for (let i = k.rows - 1; i >= 0; i--) p.put(k.slice(whole, i), 0, -Math.round((k.rows - 1 - i) * k.h) - gap * (k.rows - 1 - i)); } };

  ART.piglin = { w: 38, h: 37, r: 9, eat: [0, 0, 0],
    make() {
      const skin = '#f0a98a', c = { ...tones('ahsd', skin), g: '#ffd24a', G: '#c98f2c', w: '#fff3d8', k: '#7a3a3a', b: '#6a4434' };
      const head = over(cube(33, 23, 11, skin, [[13, 1, 7, 3, c.h], [22, 18, 9, 1, c.k]]), ['.qqqqqqqqqq.', 'qqqqqqqqqqqq', 'qnnqqqqqnnqq', 'qnnqqqqqnnqQ', 'qqqqqqqqqqqQ', 'wQQQQQQQQQQw', 'w..........w'], { q: tone(skin, .25), Q: dim(skin, .5), n: '#8f4a48', w: '#fff3d8' }, 17, 10, 34, 23);
      return { face: face(head, 17, 22, { at: [[13, 6], [28, 6]], w: 4, h: 3, white: '#ffffff', iris: '#3a2430', lid: skin, brow: '#8f5a48', extra(g, m, l, mouth) { if (mouth) { g.fillStyle = '#6b1f33'; g.fillRect(19, 18, 9, mouth === 3 ? 4 : 2); g.fillStyle = '#ef7a8a'; g.fillRect(21, 19, 5, 1); } } }), wear: [[P(['aaaaa.', 'aaaaaa', 'saaaaa', 'saaaaa', '.saaaa', '.saaaa', '..ssaa', '...ss.'], c, 1, 1), 16, -17, -.25, 0, 1], [P(['.aaaaa', 'aaaaaa', 'aaaaas', 'aaaaas', 'aaaas.', 'aaaas.', 'aass..', '.ggg..'], c, 5, 1), -15, -17, .25, 1, -1]],
        torso: S(17, 9, c.b, 8.5, 9, { round: 0, low: 1, marks: [[0, 6, 17, 2, c.g], [7, 5, 3, 4, c.G], [3, 1, 4, 3, tone(c.b, .25)]] }), arm: S(8, 11, skin, 4, 1, { edge: 2, low: 1, marks: [[0, 0, 8, 4, c.b], [0, 4, 8, 1, c.g]] }), armF: S(6, 10, c.s, 3, 1, { shine: 0, low: 1, marks: [[0, 0, 6, 4, dim(c.b)]] }), leg: S(8, 6, '#5a3c34', 4, 0, { round: 0, low: 1, edge: 2 }), legF: S(8, 6, '#42292c', 4, 0, { round: 0, low: 1, shine: 0 }), gold: P(['.yyyyy.', 'ywwyyyy', 'yyyyyyo', 'ooooooo'], { y: '#ffd24a', w: '#fff6c8', o: '#d9922c' }, 3.5, 2), held(p, a, q, up) { if (a.gold) p.group(8, up - 7, turnBy(q.arm2), 1, 1, () => p.put(this.gold, 0, 10, turnBy(-q.arm2))); } };
    },
    J: { legs: 5, hip: 4, arm: [[-10, -7], [10, -7]], head: [0, -7] },
    draw(p, k, a, q) { biped(p, k, a, q, this.J); } };
  ART.strider = { w: 28, h: 34, r: 9, eat: [0, 0, 0],
    make() {
      const skin = '#c24a48', c = { ...tones('ahsd', skin), l: '#8a3440', w: '#fff3e8', t: '#e8d0c0' };
      return { face: face(cube(26, 19, 8, skin, [[0, 13, 26, 6, '#8f3444'], [10, 13, 15, 1, '#5a1f33'], [2, 3, 3, 3, c.h], [18, 2, 4, 2, c.h]], 1), 13, 18, { at: [[9, 5], [21, 5]], w: 4, h: 4, white: '#fff3e8', iris: '#3a1a2a', lid: skin, brow: '#7a2436', extra(g, m, l, mouth) { g.fillStyle = '#5a1f33'; if (mouth) { g.fillRect(12, 13, 11, mouth === 3 ? 5 : 3); g.fillStyle = '#e8566f'; g.fillRect(14, 15, 7, 1); } else if (m === 'happy') { g.fillRect(10, 12, 2, 1); g.fillRect(23, 12, 2, 1); } else { g.fillRect(10, 14, 1, 2); g.fillRect(24, 14, 1, 2); } } }), hair: P(['t....', 'tt...', '.tt..', '..tt.', '...tt'], c, 4.5, 4.5), hairF: P(['....t', '...tt', '..tt.', '.tt..', 'tt...'], c, .5, 4.5), leg: P(['.lll.', '.lll.', '.lll.', '.lls.', '.lls.', '.lls.', '.lls.', '.lls.', '.lls.', '.lls.', '.llll', 'llllll', 'llllll'], { l: '#8a3440', s: '#6a2436' }, 2.5, 0), legF: P(['.sss.', '.sss.', '.sss.', '.sss.', '.sss.', '.sss.', '.sss.', '.sss.', '.sss.', '.sss.', '.ssss', 'ssssss', 'ssssss'], { s: '#5e2032' }, 2.5, 0) };
    },
    draw(p, k, a, q) { const s = (a.swing || 0) * .5, low = a.pose === 'lie', deep = a.deep ? 7 : 0, up = low ? 0 : -12 + deep; if (!low) { p.put(k.legF, 6, up - 1, turnBy(s)); p.put(k.leg, -5, up - 1, turnBy(-s)); } p.group(q.hx * .5, up + 1 + q.hy * .4, turnBy(q.hr * .4), 1, 1, () => { for (const x of [-9, -3]) p.put(k.hair, x, -17, turnBy(-.2 + q.lag)); for (const x of [4, 10]) p.put(k.hairF, x, -17, turnBy(.2 + q.lag)); p.put(k.face(a.mood, a.look, a.mouth), 0, 0); }); } };
  ART.ghast = { w: 34, h: 44, r: 14, fly: true, eat: [0, 0, 0],
    make() { const w = '#f6f3f7', c = { ...tones('ahsd', w), g: '#b9b3c6', k: '#4a4456' }; return { face: face(cube(32, 27, 10, w, [[14, 14, 2, 5, c.g], [26, 14, 2, 5, c.g], [3, 6, 5, 6, c.s], [20, 2, 6, 2, '#ffffff']]), 16, 13, { at: [[13, 11], [24, 11]], w: 5, h: 3, white: '#e2333c', iris: '#5a1420', lid: w, line: c.k, brow: c.k, extra(g, m, l, mouth) { g.fillStyle = c.k; if (mouth) g.fillRect(18, 19, 7, mouth === 3 ? 6 : 4); else g.fillRect(18, 21, 6, 1); } }), leg: P(['aaa', 'aas', 'aas', 'aas', 'aas', 'aas', '.s.'], c, 1.5, 0), long: P(['aaa', 'aas', 'aas', 'aas', 'aas', 'aas', 'aas', 'aas', 'aas', '.s.'], c, 1.5, 0) }; },
    draw(p, k, a, q, now) { for (let i = 0; i < 6; i++) p.put(i % 2 ? k.leg : k.long, -12 + i * 5, -16, turnBy(Math.sin(now / 420 + i * 1.3) * .28 + q.lag)); p.put(k.face(a.mood, a.look, a.mouth), 0, -28, turnBy(q.hr * .3)); } };
  ART.enderman = { w: 32, h: 58, r: 8, eat: [0, 0, 0],
    make() {
      const skin = '#2f2740', c = { ...tones('ahsd', skin), v: '#e08cff', w: '#fdeaff' };
      const limb = (w, h, o) => S(w, h, skin, w / 2, 1, { low: 1, edge: 1, round: 0, ...o });
      return { face: face(cube(30, 17, 10, skin, [[12, 1, 6, 3, c.h], [22, 13, 5, 2, dim(skin, .5)], [3, 6, 4, 4, dim(skin, .6)]]), 15, 16, { at: [[12, 8], [23, 8]], w: 6, h: 3, pw: 2, ph: 3, white: c.v, iris: c.w, lid: skin, line: '#c47af0', brow: '#1a1426' }), jaw: S(28, 5, dim(skin, .5), 14, 0, { low: 1, edge: 2, shine: 0 }), maw: S(26, 6, '#7a2a6a', 13, 0, { low: 0, edge: 0, shine: 0 }), torso: S(13, 13, skin, 6.5, 13, { low: 2, edge: 3, round: 0, marks: [[2, 2, 4, 3, c.h]] }), arm: limb(4, 27), armF: S(4, 26, c.s, 2, 1, { shine: 0, round: 0, low: 1 }), leg: limb(4, 25), legF: S(4, 25, c.s, 2, 0, { shine: 0, round: 0, low: 1 }), block: P(['gGgggGgggg', 'ggGgggGgGg', 'GdGddGdGdG', 'ddddDddddd', 'dDddddddDd', 'dddddDdddd', 'ddDddddddd', 'ddddddDddd', 'DDDDDDDDDD'], { g: '#74b84a', G: '#4f963f', d: '#a06e46', D: '#7a4f38' }, 5, 5) };
    },
    draw(p, k, a, q) {
      const s = (a.swing || 0) * .35, up = -24, open = a.mouth ? 1 : 0; p.put(k.armF, 8, up - 11, turnBy(q.arm2 + s)); p.put(k.legF, 3, up, turnBy(s)); p.put(k.leg, -3, up, turnBy(-s)); p.put(k.torso, 0, up); if (a.holds) p.put(k.block, 9, up + 2 + Math.round(q.hy * .3));
      p.group(q.hx, up - 12 + q.hy, turnBy(q.hr), a.back ? -1 : 1, 1, () => { if (open) p.put(k.maw, 0, -5); p.put(k.jaw, 0, -4 + (open ? 1 : 0)); p.put(k.face(a.mood, a.look, 0), 0, open ? -7 : -3); }); p.put(k.arm, -8, up - 11, turnBy(q.arm - s));
    } };
  ART.shulker = { w: 24, h: 24, r: 11, eat: [0, 0, 0],
    make() { const v = '#a877b8', c = { ...tones('ahsd', v) }; return { low: part(cube(24, 10, 8, v, [[10, 3, 5, 3, c.h], [18, 5, 4, 3, c.s], [0, 8, 24, 2, c.s]]), 12, 10), lid: part(cube(24, 13, 8, v, [[10, 2, 6, 3, c.h], [17, 6, 5, 3, c.s], [2, 5, 4, 4, c.s], [12, 9, 4, 2, c.h]]), 12, 13), face: face(cube(12, 9, 3, '#f2e2a8', [[5, 6, 5, 1, '#8a6a4a']]), 6, 9, { at: [[4, 2], [9, 2]], w: 2, h: 3, iris: '#2a1a26', lid: '#f2e2a8', brow: '#8a6a4a' }) }; },
    draw(p, k, a, q) { const open = (a.open || 0) * 9; if (open > 1) p.put(k.face(a.mood, a.look, 0), 1, -8 - Math.round(open * .25)); p.put(k.low, 0, 0); p.put(k.lid, 0, -9 - open, turnBy(q.hr * .5)); } };

  ART.blaze = { w: 30, h: 40, r: 10, fly: true, eat: [0, 0, 0],
    make() { const y = '#f8b830'; return { face: face(cube(24, 19, 8, y, [[10, 1, 6, 3, '#ffe27a'], [2, 4, 4, 4, '#c8761c'], [16, 14, 6, 2, '#c8761c'], [9, 15, 4, 2, '#e8942c']]), 12, 18, { at: [[12, 7], [20, 7]], w: 5, h: 4, white: '#4a1c0c', iris: '#fff6c8', lid: y, line: '#8a3c10', brow: '#8a3c10' }), rod: P(['.oo.', 'oyyo', 'ywyo', 'ywyo', 'ywyo', 'ywyo', 'ywyo', 'yyyo', 'oyyo', '.oo.'], { y: '#ffd24a', w: '#fff4b8', o: '#e8841c' }, 2, 5), core: P(['..rr..', '.royr.', 'royyor', 'royyor', '.royr.', '..rr..'], { r: '#e8502c', o: '#ff9a2c', y: '#ffe27a' }, 3, 3, bare) }; },
    draw(p, k, a, q, now) { const T = now / 1000, ring = front => { for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const w = T * (r % 2 ? -2.2 : 2.4) + i * Math.PI / 2 + r, z = Math.sin(w); if (z > 0 !== front) continue; p.put(k.rod, Math.cos(w) * (13 - r * 3), -20 + r * 8 + Math.sin(T * 3 + i + r) * 1.4, 0, 1, z > 0 ? 1 : .85); } }; ring(false); for (let i = 0; i < 3; i++) p.put(k.core, Math.sin(T * 7 + i * 2) * 2, -6 - i * 6, T * 2); p.put(k.face(a.mood, a.look, a.mouth), 0, -22 + Math.sin(T * 2.6), turnBy(q.hr * .3)); ring(true); } };
  window.osyCritterArt = { ART, LOAD, kit, show, turnBy, dim, part, bare };
})();
