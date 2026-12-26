(() => {
  const { clamp, sheet, part, pen, ink, tone, mix, lum, hex, toHsl, fromHsl, pixels, box, ease } = window.osyArt;

  const OUTFIT = window.osyOutfit;
  const ink3 = c => window.osyArt.rgb(c);
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function read(img) {
    const old = img.height * 2 <= img.width, [c, g] = sheet(64, 64);
    g.imageSmoothingEnabled = img.width > 64; g.drawImage(img, 0, 0, img.width, img.height, 0, 0, 64, old ? 32 : 64);
    if (old) {
      const twin = (sx, sy, dx, dy) => { for (const [x, w, to] of [[4, 4, 4], [0, 4, 8], [8, 4, 0], [12, 4, 12]]) { g.save(); g.translate(dx + to + w, dy); g.scale(-1, 1); g.drawImage(c, sx + x, sy + 4, w, 12, 0, 4, w, 12); g.restore(); } };
      twin(0, 16, 16, 48); twin(40, 16, 32, 48);
    }
    const d = g.getImageData(0, 0, 64, 64).data;
    const at = (x, y) => { const i = (y * 64 + x) * 4; return d[i + 3] < 26 ? null : [d[i], d[i + 1], d[i + 2]]; };
    let hat = !old; if (old) for (let y = 8; y < 16 && !hat; y++) for (let x = 32; x < 64; x++) if (!at(x, y)) { hat = true; break; }
    return { at, hat, slim: false, meta: img.width === 64 && !old ? OUTFIT.readMeta(d) : null };
  }
  const vivid = c => { const [h, s, l] = toHsl(c); return s < .04 ? c : fromHsl(h, Math.min(1, s * 1.08 + .02), l); };
  const dim = (c, k = .74) => { const [h, s, l] = toHsl(c); return fromHsl(h, Math.min(1, s * 1.05), l * k); };

  function study(M) {
    const meta = M.meta || {}, glass = OUTFIT.GLASSES[meta.glasses - 1];
    const face = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (M.hat && !(glass && r > 2 && r < 6) && !(meta.hat && r < 3) && M.at(40 + c, 8 + r)) || M.at(8 + c, 8 + r) || [90, 70, 60]));
    const common = (r0, r1, c0, c1, ok = () => true) => {
      let best = null, score = -1;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        if (!ok(face[r][c])) continue; let n = 0; const sum = [0, 0, 0];
        for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) { const d = far(face[r][c], face[y][x]); if (d < 52 && ok(face[y][x])) { const w = 1 - d / 80; n += w; for (let i = 0; i < 3; i++) sum[i] += face[y][x][i] * w; } }
        if (n > score) { score = n; best = sum.map(v => v / n); }
      }
      return best;
    };
    const hair = common(0, 1, 0, 7), hairy = (r, c) => far(face[r][c], hair) < 42 && (!r || hairy(r - 1, c));
    let skin = common(3, 6, 1, 6), odd = false, giant = null;
    const masked = far(skin, hair) < 52, black = lum(skin) < .14;
    if (masked || black) { const other = c => lum(c) > .18 && (!masked || far(c, hair) > 70), n = face.slice(2).flat().filter(other), best = n.length > 7 && common(2, 7, 0, 7, other); if (best && n.filter(c => far(c, best) < 70).length > 7) {
        const lines = face.slice(2).filter(row => row.some(c => far(c, best) < 70)); giant = lines.length > 1 && lines.every(row => far(row[3], best) > 70 && far(row[4], best) > 70) ? best : null;
        if (!giant) { skin = best; odd = true; }
      } }
    const cap = (r, c) => M.hat ? M.at(40 + c, 8 + r) : null, pinkish = c => { const [h, s] = toHsl(c); return (h > 305 || h < 14) && s > .12 && far(c, hair) > 26; };
    const eared = [0, 1].some(r => !cap(r, 3) && !cap(r, 4) && [0, 1, 2].some(c => cap(r, c) && cap(r, 7 - c))) && ![0, 1, 2, 5, 6, 7].some(c => cap(3, c)) && (!!giant || [0, 1, 2].some(r => pinkish(face[r][1]) && pinkish(face[r][6]) && far(face[r][0], hair) < 30)) && !meta.kind;
    const [hue, sat, light] = toHsl(skin), kind = OUTFIT.KINDS[meta.kind || (eared ? (hue > 12 && hue < 42 && sat > .55 && light > .4 ? 4 : 2) : 1)], beast = kind.id !== 'human', style = OUTFIT.EYES[meta.eyes || 0]?.id || '', forced = beast || !!meta.faced || !!style;
    if (meta.tone && forced) { skin = ink3(meta.tone); odd = false; giant = null; }
    const near = c => far(c, skin) < 70, pale = c => lum(c) > .72 && toHsl(c)[1] < .5;
    let eyes = null;
    for (let r = 2; r <= 6; r++) {
      const gap = c => hairy(r, c) || hairy(r, 7 - c) ? 0 : Math.min(far(face[r][c], skin), far(face[r][7 - c], skin)), pick = [1, 2].filter(c => gap(c) > 44);
      if (!pick.length) { if (gap(0) > 60 && r > 2 && Math.min(far(face[r][0], face[r - 1][0]), far(face[r][7], face[r - 1][7])) > 60) pick.push(0); else continue; }
      else if (pick.length === 1 && pick[0] === 1 && gap(0) > 60 && r > 2 && far(face[r][0], face[r - 1][0]) > 60 && far(face[r][7], face[r - 1][7]) > 60) pick.unshift(0);
      const l = pick, size = l.reduce((s, c) => s + gap(c), 0) / l.length, twin = l.reduce((s, c) => s + far(face[r][c], face[r][7 - c]), 0) / l.length, mid = Math.min(far(face[r][3], skin), far(face[r][4], skin));
      const white = l.length > 1 && [c => c, c => 7 - c].some(m => l.some(c => pale(face[r][m(c)]) && far(face[r][m(c)], skin) > 40) && l.some(c => !pale(face[r][m(c)])));
      const score = size - twin * .4 - mid * .9 + (white ? 60 : 0) + (l.length > 1 ? 10 : 0) + [0, 0, -34, -4, 14, 6, -34][r];
      if (!eyes || score > eyes.score) eyes = { score, row: r, l, white };
    }
    const own = face.map(row => row.slice()), edge = !!eyes && eyes.l.join() === '0' && [-1, 1].some(d => far(face[eyes.row][0], face[eyes.row + d]?.[0] || skin) < 40), seen = !!eyes && eyes.score > 30 && !edge, native = seen && !forced && !giant && (!odd || eyes.white), sure = true;
    const vividest = seen ? eyes.l.flatMap(c => [own[eyes.row][c], own[eyes.row][7 - c]]).sort((a, b) => toHsl(b)[1] - toHsl(a)[1])[0] : null;
    const eyeC = meta.eye ? ink3(meta.eye) : giant || (vividest && toHsl(vividest)[1] > .25 && !(beast && (lum(vividest) < .12 || !['cat', 'fox', 'wolf', 'tiger'].includes(kind.id))) ? vividest : kind.eye ? ink3(kind.eye) : null);
    if (!native) { eyes = { score: 0, row: beast || giant ? 3 : 4, l: [1, 2], white: true }; const pupil = giant ? [24, 18, 26] : eyeC || (lum(skin) < .2 ? [70, 120, 190] : [44, 32, 48]), ball = giant || [255, 255, 255]; for (const r of beast || giant ? [3, 4] : [4]) for (const [c, v] of [[1, ball], [2, pupil], [5, pupil], [6, ball]]) face[r][c] = v; }
    const same = r => native && r > 1 && r < 7 && !eyes.l.some(c => hairy(r, c) || hairy(r, 7 - c)) && eyes.l.every(c => far(face[r][c], skin) > 46 && far(face[r][7 - c], skin) > 46) && Math.min(far(face[r][3], skin), far(face[r][4], skin)) < 60;
    let from = eyes.row, to = native ? eyes.row : beast || giant ? 4 : eyes.row;
    if (sure) { if (same(to + 1)) to++; if (same(from - 1) && !(eyes.white && eyes.l.every(c => far(face[from - 1][c], face[0][3]) < 40))) from--; if (to - from < 2 && same(to + 1)) to++; }
    const tones = c => Array.from({ length: to - from + 1 }, (_, i) => face[from + i][c]);
    const eye = cols => { const rows = cols[0] !== undefined && cols.map(tones), row = clamp(eyes.row - from, 0, to - from); const kinds = cols.map((_, i) => eyes.white && pale(rows[i][row]) ? 'w' : 'i'); return { c0: cols[0], c1: cols.at(-1), kinds, white: rows[Math.max(0, kinds.indexOf('w'))][row], iris: rows[Math.max(0, kinds.indexOf('i'))][row] }; };
    const left = eye(eyes.l.slice().sort((a, b) => a - b)), right = eye(eyes.l.map(c => 7 - c).sort((a, b) => a - b));
    for (const [a, b] of [[left, right], [right, left]]) if (lum(a.iris) > .7 && lum(b.iris) <= .7) a.iris = b.iris;
    if (beast) left.iris = right.iris = [26, 20, 30];
    const chin = common(5, 7, 1, 6), lips = [];
    for (let r = Math.max(5, to + 1); r <= 7; r++) for (let c = 2; c <= 5; c++) if (far(face[r][c], chin) > 34) lips.push([c, r]);
    const mouthRow = clamp(lips.length && lips.length < 9 ? Math.round(lips.reduce((s, [, r]) => s + r, 0) / lips.length) : 6, Math.min(7, to + 2), 7);
    const last = own.reduce((n, row, r) => row.filter(near).length > 1 ? r : n, 0), clean = own.map((row, r) => {
      const like = row.filter(near), tint = like.length > 1 ? [0, 1, 2].map(i => like.reduce((s, c) => s + c[i], 0) / like.length) : null, brows = r === from - 1;
      if (beast || forced || giant) return row.map((v, c) => r < 3 ? (eared && cap(r, c) ? hair : null) : near(v) || ((!c || c > 6) && !giant && hairy(r, c)) ? null : tint || skin);
      if (odd) return row.map((v, c) => r > 1 && r <= last && ((c && c < 7) || !tint) && !near(v) ? tint || skin : null);
      if (r < from - 1 || (brows && native && !r)) return row.map(() => null);
      let base = tint || skin; if (r > to) { const kin = v => row.slice(1, 7).filter(o => far(o, v) < 52), top = row.slice(1, 7).sort((a, b) => kin(b).length - kin(a).length)[0]; if (kin(top).length > 3 && (near(top) || r === 7 || own[r + 1].slice(1, 7).filter(near).length < 4)) base = [0, 1, 2].map(i => kin(top).reduce((s, c) => s + c[i], 0) / kin(top).length); }
      return row.map((v, c) => {
        if (native && lips.length < 9 && lips.some(q => q[0] === c && q[1] === r)) return base;
        const eye = r >= from && r <= to && (eyes.l.includes(c) || eyes.l.includes(7 - c)); if (eye) return base;
        if (!c || c > 6 || hairy(r, c) || far(v, base) < 44) return null;
        return brows && !near(own[r - 1][c]) ? null : base;
      });
    });
    if (glass) for (let r = 3; r < 6; r++) for (let c = 0; c < 8; c++) if (cap(r, c) && !clean[r][c]) clean[r][c] = own[r][c];
    const shown = (r, c) => clean[r][c] || own[r][c], bright = lum(skin) < .2;
    const line = bright ? hex(lum(right.iris) > .3 ? right.iris : tone(skin, .5)) : ink(skin);
    const under = !native ? shown(mouthRow, 3) : lips.length && lips.length < 9 ? chin : [0, 1, 2].map(i => (face[mouthRow][2][i] + face[mouthRow][3][i] + face[mouthRow][4][i] + face[mouthRow][5][i]) / 4);
    const lip = far(ink3(line), under) < 84 ? hex(tone(lum(skin) - lum(under) > .1 ? skin : under, .22)) : line;
    const brow = far(hair, skin) > 60 ? hex(tone(hair, lum(hair) < .16 ? .12 : -.3)) : line;
    return { style, blush: OUTFIT.BLUSH[meta.blush || 0]?.id || '', face, skin: hex(vivid(skin)), chin: hex(vivid(chin)), sure, from, rows: to - from + 1, tall: sure && to === from ? T + 1 : (to - from + 1) * T, left, right, lips: native && !odd && lips.length < 9 ? lips : [], shown: (r, c) => hex(vivid(shown(r, c))), clean, odd, giant: giant || (beast && eyeC && lum(skin) < .25 ? eyeC : null), native: native && !odd, kind: kind.id, nose: kind.nose, beast, variant: meta.variant || 0, eyeC: eyeC && hex(eyeC), hairC: hair, rest: OUTFIT.MOODS[meta.mood]?.id || '', glass, glassC: meta.glassesC, mouthRow, line, lip, brow, dark: bright, blushy: lum(skin) > .5 ? '#ff7d86' : lum(skin) > .3 ? '#d6543f' : '#8a3a4a' };
  }

  const T = 3, LIFT = 11, TOP = 3 + LIFT;
  const FRONT = [[4, 3, 3, 3, 3, 3, 3, 4], [3, 3, 3, 3, 3, 3, 3, 4], [3, 3, 3, 3, 3, 3, 3, 3], [3, 3, 3, 3, 2, 3, 3, 3], [3, 3, 3, 2, 2, 3, 3, 3]];
  const SIDE = [[], [1, 4, 7], [0, 2, 3, 5, 6, 7], [0, 1, 2, 3, 4, 5, 6, 7, 7], [0, 0, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7]];
  const TURN = 4;
  function head(M, turn) {
    if (M.heads[turn]) return M.heads[turn];
    const dir = turn < 0 ? -1 : 1, a = Math.abs(turn), wide = dir > 0 ? FRONT[a] : FRONT[a].slice().reverse(), side = SIDE[a], sw = side.length, fw = wide.reduce((s, v) => s + v, 0);
    const W = fw + sw + 2, H = TOP + 8 * T + 1, [c, g] = sheet(W, H), fx = dir > 0 ? 1 + sw : 1, sx = dir > 0 ? 1 : 1 + fw;
    const xs = []; wide.reduce((x, w, i) => (xs[i] = x, x + w), fx);
    const fill = (color, x, y, w, h) => { if (!color) return; g.fillStyle = hex(color); g.fillRect(x, y, w, h); };
    const { giant, skin } = M.face, bare = v => v && giant && toHsl(v)[1] > .3 && far(v, giant) < 130 ? ink3(skin) : v, lit = (v, r) => v && vivid(r > 2 ? bare(v) : v), low = (v, r) => v && dim(vivid(r > 2 ? bare(v) : v));
    const back = i => dir > 0 ? sx + i : sx + sw - 1 - i, texel = k => dir > 0 ? k : 23 - k;
    for (const hat of M.hat ? [0, 32] : [0]) {
      const puff = hat ? 1 : 0;
      for (let r = 0; r < 8; r++) {
        const y = TOP + r * T, h = T + (puff && r === 7 ? 1 : 0);
        side.forEach((k, i) => { const v = low(M.at(texel(k) + hat, 8 + r), r); fill(v, back(i) - (puff && !i && dir > 0 ? 1 : 0), y, 1 + (puff && !i ? 1 : 0), h); });
        wide.forEach((w, col) => { const v = lit(M.at(8 + col + hat, 8 + r), r), l = puff && col === 0 && (dir < 0 || !a) ? 1 : 0, m = puff && col === 7 && (dir > 0 || !a) ? 1 : 0; fill(v, xs[col] - l, y, w + l + m, h); });
      }
      const up = v => v && tone(vivid(v), .2);
      wide.forEach((w, col) => { fill(up(M.at(8 + col + hat, 7)), xs[col], TOP - 1 - puff, w, 1 + puff); fill(up(M.at(8 + col + hat, 5)), xs[col], TOP - 2 - puff, w, 1); });
      side.forEach((k, i) => { const v = M.at((dir > 0 ? 8 : 15) + hat, k); fill(v && tone(vivid(v), -.06), back(i), TOP - 2 - puff, 1, 2 + puff); });
      if (hat) for (let r = 0; r < 7; r++) for (let col = 0; col < 8; col++) if (!M.face.clean[r][col] && !(M.face.odd && r > 1) && M.at(40 + col, 8 + r) && !M.at(40 + col, 9 + r) && M.at(8 + col, 9 + r)) { g.fillStyle = 'rgba(48,10,46,.3)'; g.fillRect(xs[col], TOP + (r + 1) * T, wide[col], 1); }
    }
    const F = M.face;
    F.clean.forEach((row, r) => row.forEach((v, col) => { const over = F.beast && r > 2 && M.at(40 + col, 8 + r) ? 1 : 0, l = over && !col ? 1 : 0, m = over && col === 7 ? 1 : 0; fill(v && vivid(v), xs[col] - l, TOP + r * T, wide[col] + l + m, T); }));
    if (F.beast) for (let col = 0; col < 8; col++) if (M.at(40 + col, 8) && F.clean[0][col]) fill(tone(vivid(F.hairC), .2), xs[col], TOP - 3, wide[col], 3);
    for (const [col, r] of F.lips) fill(vivid(F.face[r][col]), xs[col], TOP + r * T, wide[col], T);
    if (!F.beast && !F.style) for (const e of [F.left, F.right]) {
      for (let r = 0; r < F.rows; r++) for (let col = e.c0; col <= e.c1; col++) fill(vivid(F.face[F.from + r][col]), xs[col], TOP + (F.from + r) * T, wide[col], F.rows === 1 ? F.tall : T);
      g.globalAlpha = .62; fill(F.line, xs[e.c0], TOP + F.from * T - 1, xs[e.c1] + wide[e.c1] - xs[e.c0], 1); g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'source-atop';
    const veil = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    veil('rgba(255,250,205,.1)', fx, TOP, Math.round(fw * .62), 11); veil('rgba(255,250,205,.1)', fx + 2, TOP + 1, Math.round(fw * .34), 6);
    veil('rgba(120,20,70,.1)', fx, TOP + 8 * T - 2, fw, 3);
    if (sw) { veil('rgba(150,30,60,.13)', dir > 0 ? fx : fx + fw - 2, TOP, 2, 8 * T); veil('rgba(40,4,50,.34)', dir > 0 ? fx - 1 : fx + fw, TOP, 1, 8 * T + 1); veil('rgba(30,4,60,.16)', sx, TOP + 8 * T - 4, sw, 5); }
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, 1, TOP); g.clearRect(W - 1, 0, 1, TOP); g.clearRect(1, TOP - 3, 1, 1); g.clearRect(W - 2, TOP - 3, 1, 1);
    if (!M.at(M.hat ? 40 : 8, 7)) { g.clearRect(1, TOP - 2, 1, 1); g.clearRect(W - 2, TOP - 2, 1, 1); }
    crest(M, g, { xs, wide, W, dir });
    return M.heads[turn] = { part: part(c, W / 2, H - 1), xs, wide, fx, fw, dir, W, H, looks: new Map() };
  }

  const EARS = {
    cat: ['o.......', 'oo......', 'oio.....', 'oiio....', 'oiiio...', 'oiiiio..', 'oiiiiioo'], fox: ['d.......', 'dd......', 'ddo.....', 'oioo....', 'oiio....', 'oiiio...', 'oiiioo..', 'oiiiioo.', 'oiiiiioo'],
    rabbit: ['..ooo..', '.oiiio.', '.oiiio.', '.oiiio.', '.oiiio.', '.oiiio.', '.oiiio.', '.oiiio.', '.oiiio.', '.oiiio.', '.ooooo.'], bear: ['.oooo..', 'oooooo.', 'ooiiioo', 'ooiiioo', 'ooiiioo'],
    mouse: ['..ooooo..', '.ooooooo.', 'ooiiiiioo', 'ooiiiiioo', 'ooiiiiioo', 'ooiiiiioo', '.ooiiioo.', '..ooooo..'], pig: ['oo.....', 'oooo...', 'oiiooo.', '.oiiooo', '..ooooo'], frog: ['..oooo..', '.oooooo.', 'oooooooo'],
    dog: ['...ooooo', '..oooooo', '.ooooooo', 'ooooooo.', 'oooooo..', 'ooooo...', 'oooood..', 'ooood...', 'ooodd...', 'oodd....', '.dd.....'],
    robot: ['.yy.', '.yy.', '.oo.', '.oo.', 'oooo'], chick: ['..oo...', '.oo.oo.', '..ooo..', '...oo..'], owl: ['o......', 'oo.....', 'ooo....', 'oooo...', 'ooooo..'], dino: ['.....yy.....', '....yyyy....', '.yy.yyyy.yy.', 'yyyyoyyoyyyy', 'yyoyooooyoyy'],
  }, EAR_OF = { cat: 'cat', fox: 'fox', wolf: 'fox', dog: 'dog', bear: 'bear', panda: 'bear', tiger: 'bear', rabbit: 'rabbit', pig: 'pig', mouse: 'mouse', frog: 'frog', robot: 'robot', chick: 'chick', raccoon: 'bear', koala: 'mouse', owl: 'owl', dino: 'dino' };
  function crest(M, g, { xs, wide, W, dir }) {
    const F = M.face, m = M.meta || {}, hat = OUTFIT.HATS[m.hat - 1], a = m.hatC?.[0] || hat?.c[0], c = m.hatC?.[1] || hat?.c[1], stamp = (rows, x, y, colors, flip) => rows.forEach((row, j) => [...row].forEach((ch, i) => { if (colors[ch]) { g.fillStyle = hex(colors[ch]); g.fillRect(x + (flip ? row.length - 1 - i : i), y + j, 1, 1); } }));
    const pair = (name, outer, inner) => {
      const rows = EARS[name]; if (!rows) return; const w = rows[0].length, low = name === 'dog' ? 7 : 0, y = TOP - rows.length + low, colors = { o: outer, i: inner, d: tone(outer, -.4), y: '#ffd84a' };
      if (['robot', 'chick', 'dino'].includes(name)) return stamp(rows, Math.round(W / 2 - w / 2), y - 1, colors);
      stamp(rows, xs[0] - (low ? 1 : 0), y, colors); stamp(rows, xs[7] + wide[7] - w + (low ? 1 : 0), y, colors, true);
    };
    if (F.beast && (!hat || hat.keep) && !hat?.top?.ears) { const fur = F.kind === 'panda' ? '#26232c' : vivid(F.hairC); pair(EAR_OF[F.kind], fur, F.kind === 'fox' || F.kind === 'wolf' ? '#fff0e0' : F.kind === 'panda' ? '#3a3642' : mix(fur, '#ff8fa8', lum(fur) < .25 ? .42 : .6)); }
    const top = hat?.top || (!hat && OUTFIT.HAIR[m.hair - 1]?.top), [p, q] = hat ? [a, c] : [m.hairC?.[0], m.hairC?.[1]]; if (!top) return;
    if (top.ears) return pair(top.ears, p, q);
    const n = top.rows[0].length, k = n > 12 && n < 19 ? 24 / n : n === 9 ? 1.35 : 1, rows = k === 1 ? top.rows : top.rows.map(row => Array.from({ length: Math.round(n * k) }, (_, i) => row[Math.min(n - 1, Math.floor(i / k))]).join(''));
    stamp(rows, Math.round(W / 2 - rows[0].length / 2 + (top.dx || 0) * dir), TOP - 1 - top.rows.length + (top.rows.length > 12 ? 1 : 0), { a: p, A: tone(p, -.22), c: q, C: tone(q, -.22), w: '#ffffff', k: '#26282f', y: '#ffe27a', r: '#e8505b' }, dir > 0);
  }

  const MOODS = {
    calm: {}, happy: { mouth: 'smile', blush: 1 }, joy: { eyes: 'happy', mouth: 'open', blush: 1 }, laugh: { eyes: 'happy', mouth: 'laugh', blush: 1 }, love: { eyes: 'love', mouth: 'smile', blush: 1 },
    wow: { eyes: 'wide', brow: 'up', mouth: 'o' }, scared: { eyes: 'wide', brow: 'sad', mouth: 'wavy' }, scream: { eyes: 'wide', brow: 'sad', mouth: 'scream' }, panic: { eyes: 'pain', mouth: 'scream' },
    angry: { brow: 'angry', mouth: 'teeth' }, grump: { eyes: 'half', brow: 'angry', mouth: 'frown' }, sad: { brow: 'sad', mouth: 'frown', gy: 1 }, cry: { eyes: 'cry', brow: 'sad', mouth: 'wail' }, pain: { eyes: 'pain', mouth: 'teeth' },
    dizzy: { eyes: 'dizzy', mouth: 'wavy' }, bored: { eyes: 'half', mouth: 'flat' }, sleepy: { eyes: 'half', mouth: 'flat' }, sleep: { eyes: 'sleep', mouth: 'small' }, yawn: { eyes: 'closed', mouth: 'yawn' }, doze: { eyes: 'sleep' },
    think: { brow: 'one', gy: -1, mouth: 'side' }, smug: { eyes: 'half', brow: 'one', mouth: 'smirk' }, wink: { eyes: 'wink', mouth: 'open', blush: 1 }, effort: { eyes: 'squint', brow: 'angry', mouth: 'teeth' }, star: { eyes: 'star', mouth: 'open', blush: 1 },
    whistle: { eyes: 'closed', mouth: 'whistle' }, tasty: { eyes: 'happy', mouth: 'chew', blush: 1 }, chew: { mouth: 'chew' }, talk: { mouth: 'talk' }, shy: { gy: 1, mouth: 'smile', blush: 2 }, cheeky: { eyes: 'happy', mouth: 'tongue', blush: 1 }, focus: { eyes: 'squint', brow: 'angry', mouth: 'flat' }, sneeze: { eyes: 'closed', brow: 'sad', mouth: 'open' }, worry: { brow: 'sad', mouth: 'wavy' }, cool: { eyes: 'half', mouth: 'smile' },
    kiss: { eyes: 'closed', mouth: 'kiss', blush: 1 }, proud: { eyes: 'closed', brow: 'up', mouth: 'smile' }, uwu: { eyes: 'happy', mouth: 'purr', blush: 2 }, sparkle: { eyes: 'spark', mouth: 'open', blush: 1 }, disgust: { eyes: 'squint', brow: 'sad', mouth: 'tongue' }, sly: { eyes: 'half', brow: 'angry', mouth: 'smirk' }, drool: { eyes: 'star', mouth: 'drool', blush: 1 },
    blank: { eyes: 'dots', mouth: 'flat' }, sob: { eyes: 'cry', brow: 'sad', mouth: 'wavy' }, hype: { eyes: 'spark', brow: 'angry', mouth: 'laugh' }, sing: { eyes: 'closed', mouth: 'talk2' }, gum: { mouth: 'gum' }, brave: { brow: 'angry', mouth: 'smile' }, relief: { eyes: 'closed', brow: 'sad', mouth: 'smile', blush: 1 }, giddy: { eyes: 'wink', mouth: 'tongue', blush: 1 },
  };
  const MOUTHS = {
    smile: ['x....x', '.xxxx.'], smirk: ['.....x', 'xxxxx.'], flat: ['xxxx'], side: ['..xxxx'], small: ['xx', 'xx'], frown: ['.xxxx.', 'x....x'], wavy: ['.xx..xx', 'x..xx..'], whistle: ['.xx.', 'xmmx', '.xx.'],
    o: ['.xxx.', 'xmmmx', 'xmmmx', '.xxx.'], open: ['xxxxxx', 'xwwwwx', 'xmttmx', '.xxxx.'], laugh: ['xxxxxxxx', 'xwwwwwwx', 'xmmmmmmx', 'xmttttmx', '.xxxxxx.'], tongue: ['x....x', '.xxxx.', '..ttx.', '..ttx.'],
    scream: ['.xxxxx.', 'xwwwwwx', 'xmmmmmx', 'xmmmmmx', 'xmtttmx', '.xxxxx.'], wail: ['.xxxxx.', 'xmmmmmx', 'xmtttmx', 'xxxxxxx'], yawn: ['.xxxx.', 'xmmmmx', 'xmmmmx', 'xmttmx', '.xxxx.'], teeth: ['xxxxxxxx', 'xwxwwxwx', 'xxxxxxxx'],
    kiss: ['.xx.', 'xrrx', '.xx.'], purr: ['x..x..x', '.xx.xx.'], drool: ['xxxxxx', 'xwwwwx', 'xmttmx', '.xxxxb', '.....b'], gum: ['.pp.', 'pwpp', 'pppp', '.pp.'], gum2: ['..ppp..', '.pwwpp.', 'ppwpppp', 'ppppppp', 'ppppppp', '.ppppp.', '..ppp..'],
    talk: ['.xxxx.', 'xmttmx', '.xxxx.'], talk2: ['xxxxxx', 'xwwwwx', 'xmttmx', 'xmttmx', '.xxxx.'], chew: ['.xxxx.', '......'], chew2: ['......', 'xxxxx.'],
  };
  const EYES = { happy: ['..xx..', '.xxxx.', 'xx..xx', 'x....x'], love: ['rr..rr', 'rprrrr', 'rrrrrr', '.rrrr.', '..rr..'], star: ['..yy..', 'yywyyy', '.yyyy.', '.yyyy.', 'yy..yy'], spark: ['.kkkk.', 'kwwkkk', 'kwwkkk', 'kkkkwk', '.kkkk.'], dots: ['......', '..kk..', '..kk..', '......'] };
  const PAINT = { m: '#6b1230', t: '#ff7f8f', w: '#ffffff', r: '#ff3f63', p: '#ffa6c0', y: '#ffd33d', k: '#221a2e', b: '#8fd4ff' };
  const narrow = (row, w) => { if (w >= row.length) return row; const cut = row.length - w, at = Math.ceil(row.length / 2 - cut / 2); return row.slice(0, at) + row.slice(at + cut); };

  function look(M, turn, feel = {}) {
    const H = head(M, turn), F = M.face; if (F.rest && !feel.eyes && !feel.mouth && !feel.brow) feel = { ...feel, ...MOODS[F.rest], gx: feel.gx, gy: feel.gy || MOODS[F.rest].gy, shut: feel.shut };
    const gx = Math.round((feel.gx || 0) * 3), gy = Math.round(feel.gy || 0);
    const key = [feel.eyes, feel.brow, feel.mouth, gx, gy, feel.blush, feel.shut ? 1 : 0, feel.snow ? 1 : 0, feel.spin || 0].join();
    if (H.looks.has(key)) return H.looks.get(key);
    if (H.looks.size > 30) H.looks.clear();
    const [over, g] = sheet(H.W, H.H);
    paintFace(g, H, F, feel, gx, gy);
    const p = H.part, stack = img => { const [c, k] = sheet(img.width, img.height); k.drawImage(img, 0, 0); k.drawImage(over, 2, 2); return c; };
    const out = { ...p, fill: stack(p.fill), whole: stack(p.whole), tints: {} };
    H.looks.set(key, out);
    return out;
  }
  const NOSE = { small: ['nnnn', '.nn.'], big: ['.nnnn.', 'nnnnnn', '.nnnn.'], snout: ['.nnnnnn.', 'nnknnknn', 'nnknnknn', '.nnnnnn.'], beak: ['..nn..', '.nnnn.', 'nnnnnn', '.kkkk.'], dots: ['n..n'], koala: ['.nnnn.', 'nnnnnn', 'nnnnnn', '.nnnn.'], bone: ['.n.', 'nnn'] };
  const NOSE_OF = { cat: 'small', fox: 'small', wolf: 'big', tiger: 'small', dog: 'big', bear: 'big', panda: 'small', rabbit: 'small', mouse: 'small', pig: 'snout', chick: 'beak', frog: 'dots', alien: 'dots', skull: 'bone', raccoon: 'big', koala: 'koala', owl: 'beak', dino: 'dots' };
  const PURR = { smile: ['x...x...x', '.xxx.xxx.'], frown: ['.xxx.xxx.', 'x...x...x'], flat: ['.xxx.xxx.'], smirk: ['....x...x', 'xxxx.xxx.'] }, GRID = ['xxxxxxxxxx', 'xwxwxxwxwx', 'xxxxxxxxxx'];
  function paintFace(g, H, F, feel, gx, gy) {
    const dot = (color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    const art = (rows, x, y, colors) => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (colors[row[i]]) dot(colors[row[i]], x + i, y + j); });
    const { xs, wide } = H, y0 = TOP + F.from * T, tall = F.tall, lid = tone(F.skin, F.dark ? .1 : -.07), line = F.line;
    const spots = [F.left, F.right].map((e, i) => ({ ...e, x: xs[e.c0], w: xs[e.c1] + wide[e.c1] - xs[e.c0], in: i ? 0 : 1, i }));
    const mid = (spots[0].x + spots[0].w + spots[1].x) / 2, noseY = TOP + 5 * T, pale = F.variant === 1 || ['fox', 'panda', 'wolf', 'tiger', 'raccoon'].includes(F.kind) ? .72 : F.kind === 'dog' || F.kind === 'bear' ? .34 : 0;
    const spot = (color, x, y, w, h) => { const a = Math.max(H.fx, x), b = Math.min(H.fx + H.fw, x + w); if (b > a) dot(color, a, y, b - a, h); };
    if (F.variant === 5) spot(mix(F.skin, F.dark ? '#ffffff' : '#3a2620', .5), spots[1].x - 1, y0 - 2, spots[1].w + 2, tall + 4);
    if (F.kind === 'raccoon') for (const e of spots) { spot('#33303c', e.x - 2, y0 - 1, e.w + 4, tall + 2); spot('#33303c', e.i ? e.x + e.w - 1 : e.x - 3, y0 + 1, 4, tall + 1); }
    if (F.kind === 'owl') for (const e of spots) { spot(mix(F.skin, '#ffffff', .62), e.x - 1, y0 - 2, e.w + 2, tall + 4); spot(mix(F.skin, '#ffffff', .62), e.x - 2, y0 - 1, e.w + 4, tall + 2); }
    if (F.kind === 'panda') for (const e of spots) { spot('#26232c', e.x, y0 - 1, e.w, tall + 3); spot('#26232c', e.x - 1, y0, e.w + 2, tall + 1); }
    if (pale) { const c = mix(F.skin, '#ffffff', F.dark ? pale * .8 : pale); spot(c, Math.round(mid) - 5, noseY, 10, 9); spot(c, Math.round(mid) - 7, noseY + 2, 14, 7); if (F.kind === 'fox' || F.kind === 'wolf') spot(c, H.fx, noseY + 4, H.fw, 5); }
    if (F.variant === 2 || F.kind === 'tiger') { const c = tone(F.skin, F.dark ? .28 : -.5), m = Math.round(mid); for (const [x, y, w, h] of [[m - 1, y0 - 5, 2, 4], [m - 5, y0 - 4, 2, 2], [m + 3, y0 - 4, 2, 2], [H.fx, noseY, 3, 1], [H.fx, noseY + 3, 2, 1], [H.fx + H.fw - 3, noseY, 3, 1], [H.fx + H.fw - 2, noseY + 3, 2, 1]]) spot(c, x, y, w, h); }
    if (F.variant === 3) for (const e of spots) for (const [i, j] of [[0, 1], [2, 2], [4, 1]]) spot(mix(F.skin, F.dark ? '#ffb08a' : '#8a3a1c', .5), e.x + i, noseY + j, 1, 1);
    const ball = (c, x, y, w, h) => { dot(c, x + 1, y, w - 2, 1); dot(c, x, y + 1, w, h - 2); dot(c, x + 1, y + h - 1, w - 2, 1); };
    function beastEye(e, x, w) {
      const c = F.eyeC || '#2a2230', dx = Math.sign(gx), dy = Math.sign(gy), k = F.kind;
      if (k === 'robot') { dot('#1d2430', x - 1, y0, w + 2, tall); dot(c, x + 1 + dx, y0 + 1 + (dy > 0 ? 1 : 0), w - 2, tall - 3); dot(tone(c, .6), x + 1 + dx, y0 + 1 + (dy > 0 ? 1 : 0), 2, 1); return; }
      if (k === 'skull') { ball(c, x, y0, w, tall); dot('#ffffff', x + Math.round(w / 2) - 1 + dx, y0 + 2 + dy, 2, 2); return; }
      if (['cat', 'fox', 'wolf', 'tiger', 'frog', 'dino'].includes(k)) {
        ball(c, x, y0, w, tall); dot(tone(c, .4), x + 1, y0 + tall - 2, w - 2, 1); const p = clamp(x + Math.round(w / 2) - 1 + dx, x, x + w - 2);
        if (k === 'frog') dot('#17131a', x + 1, y0 + 2 + dy, w - 2, 2); else dot('#17131a', p, y0 + (dy > 0 ? 1 : 0), 2, tall - (dy ? 1 : 0)); dot('#ffffff', p + (e.i ? 1 : -1), y0 + 1, 1, 1); return;
      }
      if (F.dark || k === 'panda') { ball('#ffffff', x, y0, w, tall); ball(c, x + 1 + dx, y0 + 1 + Math.max(0, dy), w - 2, tall - 2); } else ball(c, x, y0 + (k === 'alien' ? -1 : 0), w, tall + (k === 'alien' ? 1 : 0));
      dot('#ffffff', x + 1 + (dx > 0 ? 1 : 0), y0 + 1 + (dy > 0 ? 1 : 0), 2, 2); if (!F.dark) dot(tone(c, .35), x + w - 2, y0 + tall - 2, 1, 1);
    }
    function cuteEye(e, x, w) {
      const c = F.eyeC || (F.beast ? '#5a3a2a' : hex(e.iris)), dx = Math.sign(gx), dy = Math.sign(gy), m = Math.round(x + w / 2), dark = '#1c1626', put = (rows, px, py, colors) => art(rows, px, py, { k: dark, w: '#ffffff', c, C: tone(c, -.42), l: tone(c, .42), p: '#ff8fb0', y: '#ffe27a', s: lid, ...colors });
      if (F.style === 'dots') return put(['.kk.', 'kwkk', 'kkkk', '.kk.'], m - 2 + dx, y0 - 1 + dy); if (F.style === 'round') { put(['.kkkk.', 'kwwkkk', 'kwwkkk', 'kkkkkk', 'kkkkwk', '.kkkk.'], m - 3 + dx, y0 - 2 + dy); return; }
      if (F.style === 'button') { put(['.kkkk.', 'kCCCCk', 'kCwCCk', 'kCCCCk', 'kCCCCk', '.kkkk.'], m - 3, y0 - 2); return; }
      const base = ['.kkkkk.', 'kCCCCCk', 'kCCCCCk', 'kCcccCk', 'kccccck', 'kclllck', '.kkkkk.'], top = y0 - 2, left = m - 3 - (e.i ? 0 : 1); put(base, left, top); const hx = left + 1 + (dx > 0 ? 2 : dx < 0 ? 0 : 1), hy = top + 1 + (dy > 0 ? 1 : 0);
      if (F.style === 'star') put(['.y.', 'yyy', '.y.'], hx, hy + 1); else if (F.style === 'heart') put(['p.p', 'ppp', '.p.'], hx, hy + 1); else { put(['ww', 'ww'], hx, hy); } put(['w'], left + (dx > 0 ? 2 : 5), top + 4);
      if (F.style === 'lash') { const o = e.i ? left + 6 : left; put(e.i ? ['..k', '.k.', 'k..'] : ['k..', '.k.', '..k'], e.i ? o : o - 2, top - 2); put(['k'], e.i ? o + 1 : o - 1, top + 2); g.globalAlpha = .45; dot('#ff8fb0', left + 1, top - 1, 5, 1); g.globalAlpha = 1; } if (F.style === 'sleepy') { dot(lid, left, top - 1, 7, 4); dot(line, left, top + 3, 7, 1); } if (F.style === 'slit') { dot('#120d18', m - 1 + dx, top + 1, 1, 5); }
    }
    let kind = feel.eyes || 'open';
    if (feel.shut && ['open', 'wide', 'half', 'squint'].includes(kind)) kind = 'closed';
    for (const e of spots) {
      const { x, w } = e, mid = y0 + Math.floor(tall / 2), mine = kind === 'wink' ? (e.i === (H.dir > 0 ? 0 : 1) ? 'open' : 'happy') : kind;
      const wipe = (up = F.sure ? 1 : 0, down = 0) => dot(lid, x, y0 - up, w, tall + up + down);
      if (mine === 'open' || mine === 'half' || mine === 'squint') {
        if (F.style) cuteEye(e, x, w); else if (F.beast) beastEye(e, x, w); else if (F.sure && (gx || gy)) gaze(e, x, w);
        if (mine === 'half') { const h = Math.max(1, Math.ceil(tall * .5)); dot(lid, x, y0 - 1, w, h + 1); dot(line, x, y0 + h - 1, w, 1); }
        if (mine === 'squint') { dot(lid, x, y0 - 1, w, 2); dot(line, x, y0, w, 1); if (tall > 2) dot(lid, x, y0 + tall - 1, w, 1); }
      } else if (mine === 'closed') { wipe(); dot(line, x, Math.min(y0 + tall - 1, mid + 1), w, 1); }
      else if (mine === 'sleep') { wipe(); dot(line, x, mid, 1, 1); dot(line, x + w - 1, mid, 1, 1); dot(line, x + 1, mid + 1, w - 2, 1); }
      else if (mine === 'cry') { wipe(); dot(line, x, mid, w, 1); dot('#7fd0ff', x + 1, mid + 1, w - 2, 8 * T - (mid - TOP) - 2); dot('#d4f1ff', x + 1, mid + 1, 1, 8 * T - (mid - TOP) - 2); }
      else if (mine === 'happy') { wipe(); art(EYES.happy.map(r => narrow(r, Math.max(4, w))), x + (w < 4 ? -1 : 0), mid - 2, { x: line }); }
      else if (mine === 'pain') { wipe(1); const a = e.i ? [[3, 0], [4, 0], [1, 1], [2, 1], [3, 2], [4, 2]] : [[1, 0], [2, 0], [3, 1], [4, 1], [1, 2], [2, 2]]; for (const [i, j] of a) dot(line, x + Math.min(i, w - 1), mid - 1 + j); }
      else if (EYES[mine]) { wipe(1, 1); art(EYES[mine], x + Math.round((w - 6) / 2), mid - 2, PAINT); }
      else {
        const ww = Math.max(5, w), wx = x + Math.round((w - ww) / 2), h = Math.max(5, tall + 2), wy = Math.round(y0 + tall / 2 - h / 2);
        dot(line, wx, wy - 1, ww, h + 1); dot(line, wx - 1, wy, 1, h - 1); dot(line, wx + ww, wy, 1, h - 1); dot('#ffffff', wx, wy, ww, h);
        const pupil = lum(e.iris) > .7 ? '#2c2440' : hex(tone(e.iris, -.1));
        if (mine === 'dizzy') { const a = (feel.spin || 0) * Math.PI / 2 + e.i * 2; dot(pupil, Math.round(wx + ww / 2 - 1 + Math.cos(a) * 1.5), Math.round(wy + h / 2 - 1 + Math.sin(a) * 1.5), 2, 2); }
        else { dot(pupil, clamp(Math.round(wx + ww / 2 - 1 + gx * .6), wx, wx + ww - 2), clamp(Math.round(wy + h / 2 - 1 + gy), wy, wy + h - 2), 2, 2); }
      }
    }
    function gaze(e, x, w) {
      const n = e.kinds.filter(k => k === 'i').length, white = hex(vivid(e.white)), iris = hex(vivid(e.iris));
      if (n && n < e.kinds.length) {
        const first = e.kinds.indexOf('i'), iw = e.kinds.reduce((s, k, i) => s + (k === 'i' ? wide[e.c0 + i] : 0), 0), home = xs[e.c0 + first] - x, room = w - iw, at = Math.round(gx > 0 ? home + (room - home) * gx / 3 : home * (1 + gx / 3));
        const rows = F.rows > 1 ? 1 : 0, y = y0 + (rows && lum(F.face[F.from][e.c0]) < .4 && lum(F.face[F.from][e.c1]) < .4 ? T : 0), h = y0 + tall - y;
        dot(white, x, y, w, h); dot(iris, x + at, y + Math.max(0, gy), iw, h - Math.abs(gy));
      } else {
        const dx = Math.sign(gx), dy = gy; if (!dx && !dy) return;
        dot(lid, x, y0, w, tall);
        for (let r = 0; r < F.rows; r++) for (let c = e.c0; c <= e.c1; c++) dot(hex(vivid(F.face[F.from + r][c])), xs[c] + dx, y0 + r * T + dy, wide[c], F.rows === 1 ? tall : T);
      }
    }
    if (feel.brow) {
      const up = kind === 'wide' ? 2 : 1;
      for (const e of spots) {
        const inner = e.i ? e.x : e.x + e.w - 1, step = e.i ? 1 : -1, w = Math.max(4, e.w), y = y0 - up - 1;
        for (let i = 0; i < w; i++) {
          const k = i / (w - 1), px = inner + step * i;
          const dy = feel.brow === 'angry' ? Math.round(1.6 - k * 2.6) + up - 1 : feel.brow === 'sad' ? Math.round(k * 2.4 - 2) : feel.brow === 'one' ? (e.i === (H.dir > 0 ? 1 : 0) ? -2 - (k > .3 && k < .8 ? 1 : 0) : 0) : -1 - (k > .25 && k < .85 ? 1 : 0);
          dot(F.brow, px, y + dy, 1, feel.brow === 'angry' ? 2 : 1);
        }
      }
    }
    if (F.blush) for (const e of spots) { const x = e.i ? e.x + e.w - 3 : e.x - 1, y = y0 + tall + 1, pink = lum(F.skin) > .35 ? '#ff7f9c' : '#d8506e'; g.globalAlpha = F.blush === 'soft' ? .55 : .85; const rows = { soft: ['.rrr.', 'rrrrr', '.rrr.'], lines: ['..r.r', '.r.r.', 'r.r..'], hearts: ['r.r', 'rrr', '.r.'], stars: ['.y.', 'yyy', '.y.'], freckles: ['b..b.', '..b..', 'b...b'], round: ['.rrr.', 'rrrrr', 'rwrrr', '.rrr.'] }[F.blush]; art(rows, e.i ? x : x - 1, y - (rows.length > 3 ? 1 : 0), { r: pink, y: '#ffd84a', b: '#a8623c', w: '#ffd8e0' }); g.globalAlpha = 1; }
    if (feel.blush && !F.blush) for (const e of spots) { g.globalAlpha = feel.blush > 1 ? .75 : .5; dot(F.blushy, e.i ? e.x + e.w - 2 : e.x - 1, y0 + tall + 1, 3, 2); g.globalAlpha = 1; }
    const mouth = feel.mouth || (F.native ? '' : 'smile'), quiet = ['smile', 'flat', 'side', 'smirk', 'small', 'frown'].includes(mouth), clawed = ['cat', 'fox', 'wolf', 'tiger', 'mouse', 'rabbit', 'dog', 'bear', 'panda'].includes(F.kind);
    if (mouth && !(['chick', 'owl'].includes(F.kind) && quiet)) {
      const rows = F.kind === 'robot' && quiet ? GRID : clawed && PURR[mouth] || MOUTHS[mouth], w = Math.max(...rows.map(r => r.length)), cx = (spots[0].x + spots[0].w + spots[1].x) / 2, y = TOP + F.mouthRow * T + 1 - Math.floor(rows.length / 2) + (F.mouthRow > 6 ? -1 : 0);
      for (const [c, r] of F.lips) dot(F.shown(r, c), xs[c], TOP + r * T, wide[c], T);
      art(rows, Math.round(cx - w / 2), Math.min(y, TOP + 8 * T - rows.length), { ...PAINT, x: F.lip });
      if (F.variant === 4) dot('#ffffff', Math.round(cx) + 2, TOP + F.mouthRow * T + 1, 1, 2);
      if (F.kind === 'rabbit' && (quiet || mouth === 'open')) dot('#ffffff', Math.round(cx) - 1, TOP + F.mouthRow * T + 2, 2, 2);
    }
    if (F.beast) {
      const rows = NOSE[NOSE_OF[F.kind]]; if (rows) art(rows, Math.round(mid - rows[0].length / 2), noseY - (rows.length > 3 ? 1 : 0), { n: F.nose, k: tone(F.nose, -.35) });
      if (['cat', 'mouse', 'rabbit', 'tiger', 'fox'].includes(F.kind)) { g.globalAlpha = .75; const c = F.dark ? '#d8d4de' : tone(F.skin, -.5); for (const [x, y] of [[H.fx + 1, noseY + 1], [H.fx + 1, noseY + 4], [H.fx + H.fw - 4, noseY + 1], [H.fx + H.fw - 4, noseY + 4]]) dot(c, x, y, 3, 1); g.globalAlpha = 1; }
    }
    if (F.glass) wearGlasses();
    function wearGlasses() {
      const it = F.glass, f = F.glassC?.[0] || it.c[0], l = F.glassC?.[1] || it.c[1], h = it.lens.length, y = y0 + Math.round(tall / 2 - h / 2) + (h > 7 ? 1 : 0), end = spots[1].x + spots[1].w;
      const put = (ch, x, yy, w, second) => { if (ch === '.') return; if (ch === 'f') return dot(f, x, yy, w, 1); g.globalAlpha = it.see; dot(second && it.other || l, x, yy, w, 1); g.globalAlpha = 1; if (ch === 'w') { g.globalAlpha = .75; dot('#ffffff', x, yy, w, 1); g.globalAlpha = 1; } };
      if (it.wide) { const x = spots[0].x - 2, w = end + 2 - x; it.lens.forEach((row, j) => { put(row[1], x, y + j, w); put(row[0], x, y + j, 1); put(row[7], x + w - 1, y + j, 1); }); g.globalAlpha = .7; dot('#ffffff', x + 2, y + 1, 3, 1); g.globalAlpha = 1; return; }
      if (it.strap) dot(f, H.fx, y, H.fw, 1); else if (!it.one) dot(f, spots[0].x + spots[0].w, y + (it.bar ? 0 : 1), spots[1].x - spots[0].x - spots[0].w, 1);
      for (const e of it.one ? [spots[1]] : spots) it.lens.forEach((row, j) => [...row].forEach((ch, i) => put(ch, e.x + Math.round((e.w - 8) / 2) + i, y + j, 1, e.i)));
    }
    if (feel.snow) { art(['..wwwww...', '.wwwwwwww.', 'wwwwwwwwww', 'wwwwwwwwww', '.wwwwwwwww', '..ww.www..', '......ww..'], H.fx + Math.round(H.fw / 2) - 5, TOP + 9, { w: '#ffffff' }); dot('#cfe3f5', H.fx + Math.round(H.fw / 2) - 3, TOP + 14, 6, 1); }
  }

  function patch(M, cols, rows, shade) {
    const [c, g] = sheet(cols.length, rows.length);
    rows.forEach((r, y) => cols.forEach(([u, v, lu, lv, k = 1], x) => {
      const over = M.at(lu, lv + r), base = over || M.at(u, v + r); if (!base) return;
      const col = vivid(base); g.fillStyle = hex(k < 1 ? dim(col, k) : col); g.fillRect(x, y, 1, 1);
    }));
    shade?.(g, cols.length, rows.length);
    return c;
  }
  const veil = (g, color, x, y, w, h) => { g.globalCompositeOperation = 'source-atop'; g.fillStyle = color; g.fillRect(x, y, w, h); g.globalCompositeOperation = 'source-over'; };
  const LIGHT = 'rgba(255,248,215,.24)', SHADE = 'rgba(50,8,70,.2)';
  function body(M, dir) {
    if (M.bodies[dir]) return M.bodies[dir];
    const aw = M.slim ? 3 : 4, ARM = [0, 2, 4, 6, 8, 10, 11], LEG = [1, 3, 6, 8, 10, 11];
    const span = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    const arm = (right, near) => {
      const f = right ? i => [44 + i, 20, 44 + i, 36] : i => [36 + i, 52, 52 + i, 52], o = right ? i => [40 + i, 20, 40 + i, 36, .76] : i => [36 + aw + i, 52, 52 + aw + i, 52, .76];
      const front = span(aw, f), outer = span(4, o), cols = !near ? (aw === 4 ? [...front, right ? front[0] : front[3]].sort((a, b) => a[0] - b[0]) : [...front, right ? front[0] : front[2]].sort((a, b) => a[0] - b[0])) : right ? [...outer, ...front] : [...front, ...outer];
      return part(patch(M, cols, ARM, (g, w, h) => { veil(g, LIGHT, 0, 0, w, 1); veil(g, SHADE, 0, h - 1, w, 1); if (!near) veil(g, SHADE, 0, 0, w, h); }), cols.length / 2, 1);
    };
    const leg = (right, near) => {
      const f = right ? i => [4 + i, 20, 4 + i, 36] : i => [20 + i, 52, 4 + i, 52], o = right ? i => [2 + i, 20, 2 + i, 36, .7] : i => [24 + i, 52, 8 + i, 52, .7];
      const front = [0, 0, 1, 1, 2, 3, 3].map(f), outer = span(2, o), cols = !near ? front : right ? [...outer, ...front] : [...front, ...outer];
      return part(patch(M, cols, LEG, (g, w) => { veil(g, SHADE, 0, 0, w, 1); if (!near) veil(g, 'rgba(50,8,70,.12)', 0, 0, w, 9); }), cols.length / 2 + (near ? (right ? 1 : -1) : 0), 1);
    };
    const chest = part(patch(M, span(16, i => [20 + (i >> 1), 20, 20 + (i >> 1), 36]), [0, 1, 3, 5, 7, 9, 11], (g, w, h) => { veil(g, 'rgba(50,8,70,.3)', 0, 0, w, 1); veil(g, SHADE, dir > 0 ? 0 : w - 3, 0, 3, h); veil(g, SHADE, 0, h - 1, w, 1); }), 8, 7);
    const seat = (right, near) => {
      const f = right ? i => [4 + i, 20, 4 + i, 36] : i => [20 + i, 52, 4 + i, 52], rows = [1, 2, 3, 5, 6, 8, 9, 10, 11], [c, g] = sheet(9, 6);
      rows.forEach((r, i) => { const x = dir > 0 ? i : 8 - i; [0, 0, 1, 2, 2, 3].forEach((k, y) => { if (!y && i < 6) return; const [u, v, lu, lv] = f(k), base = M.at(lu, lv + r) || M.at(u, v + r); if (!base) return; const col = vivid(base); g.fillStyle = hex(near ? col : dim(col, .82)); g.fillRect(x, y, 1, 1); }); });
      veil(g, LIGHT, 0, 0, 9, 2); veil(g, SHADE, 0, 5, 9, 1);
      return part(c, dir > 0 ? 0 : 9, 5);
    };
    const right = dir > 0;
    return M.bodies[dir] = { chest, armN: arm(right, true), armF: arm(!right, false), legN: leg(right, true), legF: leg(!right, false), sitN: seat(right, true), sitF: seat(!right, false) };
  }

  function cloak(M) {
    if (M.cloak !== undefined) return M.cloak; const m = M.meta, img = m?.cape ? OUTFIT.capeCanvas(m.cape, ...m.capeC) : null; if (!img) return M.cloak = null;
    const [c, g] = sheet(14, 13); g.imageSmoothingEnabled = false; g.drawImage(img, 1, 1, 10, 16, 0, 0, 14, 13); veil(g, LIGHT, 0, 0, 14, 1); veil(g, SHADE, 0, 11, 14, 2); return M.cloak = part(c, 9, 1);
  }
  const models = new WeakMap();
  function model(img, slim = false) {
    let kept = models.get(img); if (!kept) models.set(img, kept = {});
    if (!kept[slim]) { const M = { ...read(img), slim, heads: {}, bodies: {} }; M.face = study(M); kept[slim] = M; }
    return kept[slim];
  }

  const things = {};
  const RECIPES = {
    pickaxe: () => part(pixels(['..cccccc....', '.cCCCCCCcc..', '......dDCCc.', '.....dD..CCc', '....dD....Cc', '...dD.....Cc', '..dD.......c', '.dD.........', 'dD..........'], { c: '#6fe3da', C: '#2fa9a5', d: '#a8743d', D: '#6d4522' }), 2, 7),
    sword: () => part(pixels(['.........cCc', '........cCcc', '.......cCcc.', '......cCcc..', '.D...cCcc...', '.dD.cCcc....', '..dDCcc.....', '...DDd......', '..bD.dDd....', '.bD.........', 'dD..........'], { c: '#8df0e8', C: '#35b5b0', d: '#a8743d', D: '#3d5a66', b: '#8a5a2e' }), 2, 9),
    rod: () => part(pixels(['...............D', '..............dD', '............ddD.', '..........ddD...', '........ddD.....', '......ddD.......', '....ddD.........', '..sSS...........', 'bbSs............', 'bB..............'], { d: '#b07a40', D: '#6d4522', s: '#e8edf5', S: '#9aa6b8', b: '#5c3a1e', B: '#3c2412' }), 2, 8),
    stick: () => part(pixels(['..............ww', '.............wwW', '...........ddwWW', '.........ddD....', '.......ddD......', '.....ddD........', '...ddD..........', '.ddD............', 'dD..............'], { d: '#a8743d', D: '#6d4522', w: '#ffffff', W: '#e4d3cf' }), 2, 7),
    toast: () => part(pixels(['..............ob', '.............ooB', '...........ddoBB', '.........ddD....', '.......ddD......', '.....ddD........', '...ddD..........', '.ddD............', 'dD..............'], { d: '#a8743d', D: '#6d4522', o: '#f3c98b', b: '#c98642', B: '#8a5226' }), 2, 7),
    apple: () => part(pixels(['...d..', '..dgG.', '.rrdrr', 'rprrrR', 'rrrrrR', 'rrrrRR', '.rRRR.'], { r: '#e8333f', R: '#a81c33', p: '#ff9aa0', d: '#6d4522', g: '#6cc04a', G: '#3e8a35' }), 3, 5),
    cake: () => part(pixels(['...rr...', 'wwwrrwww', 'wewwwwew', 'dedeeded', 'dddddddd', 'DDDDDDDD'], { r: '#e8333f', w: '#fffaf0', e: '#f1dfb8', d: '#b8773a', D: '#7d4a22' }), 4, 5),
    mug: () => part(pixels(['wwwww..', 'bbbbbw.', 'rrrrr.w', 'rrrrr.w', 'rrrrrw.', 'RRRRR..'], { w: '#ffffff', b: '#6d3f22', r: '#e8505b', R: '#a82c42' }), 2, 4),
    book: () => part(pixels(['RRRRRR.RRRRRR', 'RwwwwwRwwwwwR', 'RwsswwRwsswwR', 'RwwwwwRwwwwwR', 'RwsswwRwwsswR', 'RwwwwwRwwwwwR', '.RRRRRRRRRRR.'], { R: '#a8462e', w: '#fff6e0', s: '#b9a98a' }), 6, 6),
    flower: () => part(pixels(['.rrr..', 'rryrr.', 'ryyyr.', 'rryrr.', '.rrr..', '..g...', '.gg.G.', '..gG..', '..g...', '..g...'], { r: '#ff5b78', y: '#ffd84a', g: '#4fae4a', G: '#2f7a3a' }), 2, 8),
    torch: () => part(pixels(['.yy.', 'yoyy', 'yooy', '.dd.', '.dD.', '.dD.', '.dD.', '.dD.'], { y: '#ffd84a', o: '#fff4bd', d: '#a8743d', D: '#6d4522' }), 2, 7),
    bone: () => part(pixels(['ww.....ww', 'wwwwwwwww', '.wwwwwww.', 'wssssssww', 'ss.....ss'], { w: '#ffffff', s: '#c9ced8' }), 1, 2),
    meat: () => part(pixels(['...rrr..', '..rprrr.', '.rrrrrr.', '.rrrrrR.', '..rrrR..', '..ww....', '.ww.....', 'ww......'], { r: '#d9603f', R: '#9a3524', p: '#ffad8a', w: '#fff6e6' }), 1, 6),
    ball: () => part(pixels(['.rrr.', 'rwrrR', 'rrrrR', 'rrrRR', '.RRR.'], { r: '#ff5b6e', R: '#c23252', w: '#ffc2cc' }), 2, 2), ball2: () => part(pixels(['.rrr.', 'rwrrR', 'rrrrR', 'rrrRR', '.RRR.'], { r: '#4cc3ff', R: '#1f7fb8', w: '#d8f2ff' }), 2, 2), ball3: () => part(pixels(['.rrr.', 'rwrrR', 'rrrrR', 'rrrRR', '.RRR.'], { r: '#ffc83d', R: '#c8861e', w: '#fff0c0' }), 2, 2),
    balloon: () => part(pixels(['..rrrr..', '.rwwrrr.', 'rrwrrrrR', 'rrrrrrrR', 'rrrrrrRR', '.rrrrRR.', '..rrRR..', '...RR...', '...s....', '....s...', '...s....', '....s...', '....s...'], { r: '#ff5b6e', R: '#c23252', w: '#ffc2cc', s: '#e8e8ec' }), 4, 12), dumbbell: () => part(pixels(['kk.......kk', 'kkk.....kkk', 'kkksssssKKK', 'kkkSSSSSKKK', 'kk.......KK'], { k: '#4a4654', K: '#2c2834', s: '#c3ccd8', S: '#7d8797' }), 5, 2), mic: () => part(pixels(['.kk.', 'kwkk', 'kkkk', '.kk.', '.dd.', '.dD.', '.dD.', '.dD.'], { k: '#5a5666', w: '#b9bcc4', d: '#2c2834', D: '#1c1822' }), 2, 6), phone: () => part(pixels(['kkkk', 'kbbk', 'kbBk', 'kbbk', 'kbbk', 'kkkk'], { k: '#2c2834', b: '#7cd0ff', B: '#ffffff' }), 2, 4), pizza: () => part(pixels(['eeeeeee', 'yryyyry', '.yyryy.', '.yyyyy.', '..yry..', '..yyy..', '...y...'], { e: '#c98642', y: '#ffd05a', r: '#d8402c' }), 3, 4), icecream: () => part(pixels(['..pp..', '.pwpp.', 'pppppp', 'wwpwww', 'wwwwww', '.dDdD.', '.DdDd.', '..dD..', '..Dd..', '...d..'], { p: '#ff9cc0', w: '#fff4ec', d: '#e0a860', D: '#b87c3c' }), 3, 7),
    snowball: () => part(pixels(['.www.', 'wwwww', 'wwwws', 'wwwss', '.sss.'], { w: '#ffffff', s: '#c3daf0' }), 2, 2),
    map: () => part(pixels(['eeeeeeeeeee', 'egggeebbbee', 'egGgeeebbbe', 'eeggereebbe', 'eeeeerrreee', 'eggeeeeegge', 'eeeeeeeeeee'], { e: '#f1dfb8', g: '#7fbf5a', G: '#4f9a45', b: '#5aa8e0', r: '#e8333f' }), 5, 6),
    umbrella: () => {
      const [c, g] = sheet(39, 47), put = (color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
      put('#a8743d', 19, 6, 1, 38); put('#6d4522', 20, 6, 1, 38); put('#a8743d', 16, 43, 1, 2); put('#a8743d', 17, 45, 3, 1); put('#6d4522', 20, 44, 1, 2);
      for (let x = 0; x < 39; x++) { const k = (x - 19) / 19.5, top = Math.round(9 - Math.sqrt(Math.max(0, 1 - k * k)) * 9), rib = Math.floor((x + 3.2) / 7.6), low = 10 + Math.round(Math.abs(Math.sin((x + 3.2) / 7.6 * Math.PI)) * 2.4), red = rib % 2 === 0; put(red ? '#ff5b6e' : '#fff6ec', x, top, 1, low - top); put(red ? '#ffa0a6' : '#ffffff', x, top); put(red ? '#c23252' : '#d9c8d0', x, low - 1); }
      put('#ffd84a', 19, 0, 2, 1);
      return part(c, 19, 40);
    },
    guitar: () => part(pixels(['...........kk', '..........kkk', '.........dDk.', '........dD...', '.......dD....', '..oo..dD.....', '.oooodD......', 'oookkoo......', 'ookkkooo.....', 'oOokkoo......', '.OOoooo......', '..OOOo.......'], { k: '#3a2a22', d: '#c98a4a', D: '#8a5a2e', o: '#e98a3a', O: '#b35a20' }), 5, 7),
    bucket: () => part(pixels(['.sssssss.', 's.......s', 'SwwwwwwwS', 'SwwwwwwsS', '.Swwwws S'.replace(' ', ''), '.Swwwss..', '..SSSS...'], { s: '#7d8797', S: '#5b6474', w: '#c3ccd8' }), 4, 1),
    lens: () => part(pixels(['.kkkkkk.', 'koookkkk', 'kobokkck', 'koookkkk', '.kkkkkk.'], { k: '#4a4456', o: '#8f8aa0', b: '#7cd0ff', c: '#ff5b6e' }), 4, 4),
  };
  const thing = name => things[name] ||= RECIPES[name]?.();

  const HIP = 6, NECK = 13, SPOT = { legN: [-5, 1 - HIP], legF: [4.5, 1 - HIP], chest: [0, -HIP], head: [0, -NECK], armN: [-12, 2 - NECK], armF: [10.5, 2 - NECK] };
  function draw(g, M, x, y, pose = {}) {
    const dir = pose.dir < 0 ? -1 : 1, B = body(M, dir), at = pose.pen || pen(g), sit = pose.sit || 0, low = sit * (HIP - 1) + (pose.crouch || 0), lie = pose.lie || 0, out = {};
    const turn = clamp(Math.round(pose.turn ?? dir * TURN), -TURN, TURN), h = pose.head || {}, face = h.img || look(M, turn, pose.face);
    const limb = (name, down) => {
      const s = SPOT[name], p = pose[name] || {}, r = (p.r || 0) * dir, item = p.item && (thing(p.item) || (p.item.fill ? p.item : null));
      at.group((s[0] + (p.x || 0)) * dir, s[1] + (p.y || 0) + down, r, p.sx ?? 1, p.sy ?? 1, () => {
        const held = () => at.group((p.ix || 0) * dir, 5 + (p.iy || 0), (p.ir || 0) * dir - (p.free ? r : 0), dir * (p.k || 1), p.k || 1, () => { out.item = at.spot(0, 0); out.tip = at.spot(p.tx || 0, p.ty || 0); at.put(item, 0, 0); });
        if (item && !p.top) held();
        at.put(B[name], 0, 0); out[name] = at.spot(0, 5);
        if (item && p.top) held();
      });
    };
    const all = () => {
      const back = cloak(M); if (back) at.put(back, -10 * dir, SPOT.head[1] + low, dir * Math.min(1.1, .28 + Math.abs(pose.legN?.r || 0) * .4 + Math.min(.4, (pose.up || 0) * .03) + sit * .1));
      const armN = () => limb('armN', low), armF = () => limb('armF', low);
      if (!pose.armF?.over) armF();
      if (sit > .5) { const n = pose.legN || {}, f = pose.legF || {}; at.put(B.sitF, (6 + (f.x || 0)) * dir, -1 + (f.y || 0), (f.r || 0) * dir * .5); at.put(B.sitN, (0 + (n.x || 0)) * dir, (n.y || 0), (n.r || 0) * dir * .5); }
      else { limb('legF', sit * 4); limb('legN', sit * 4); }
      const c = pose.chest || {}; at.put(B.chest, (SPOT.chest[0] + (c.x || 0)) * dir, SPOT.chest[1] + (c.y || 0) + low, (c.r || 0) * dir, c.sx ?? 1, c.sy ?? 1);
      if (!pose.armN?.over) armN();
      at.group((SPOT.head[0] + (h.x || 0) + lie * 8) * dir, SPOT.head[1] + low + (pose.duck || 0) + (h.y || 0), (h.r || 0) * dir, h.sx ?? 1, h.sy ?? 1, () => { at.put(face, 0, 0); out.head = at.spot(0, -14); out.top = at.spot(0, -27); out.mouth = at.spot(dir * 5, -5); });
      if (pose.armF?.over) armF();
      if (pose.armN?.over) armN();
      for (const q of pose.props || []) at.put(thing(q.item), q.x * dir, q.y, q.r || 0, q.k || 1, q.k || 1);
    };
    const spin = (pose.spin || 0) * dir - lie * dir * Math.PI / 2, mid = lie ? 14 : 20;
    at.group(x + (pose.shake || 0) + lie * dir * 13, y - (pose.up || 0), 0, 1, 1, () => {
      if (spin) at.group(0, -mid + lie * 8, spin, pose.sx ?? 1, pose.sy ?? 1, () => at.group(0, mid * (1 - lie), 0, 1, 1, all));
      else at.group(0, 0, (pose.lean || 0) * dir, pose.sx ?? 1, pose.sy ?? 1, all);
    });
    return out;
  }
  function still(img, slim, { dir = 1, mood = 'calm', turn, pose } = {}) {
    const [c, g] = sheet(44, 56);
    draw(g, model(img, slim), 22, 54, { dir, turn, face: MOODS[mood], ...pose });
    return c;
  }

  const about = (img, slim) => { const F = model(img, slim).face; return { kind: OUTFIT.KINDS.findIndex(k => k.id === F.kind), tone: F.skin, giant: !!F.giant, eye: F.eyeC || (F.beast ? '' : hex(F.left.iris)) }; };
  window.osyMini = { model, about, draw, look, still, thing, MOODS, TURN, HEIGHT: 40, WIDTH: 34, NECK, HIP };
})();
