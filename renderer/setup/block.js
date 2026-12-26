const osyBlock = (() => {
  const RGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), HEX = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const blend = (a, b, k) => { const p = RGB(a), q = RGB(b); return HEX(p.map((v, i) => v + (q[i] - v) * k)); };
  const hash = (x, y = 0, s = 0) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const ramp = ([d, m, l]) => { const r = [0, 1, 2, 3, 4, 5, 6].map(i => i < 3 ? blend(d, m, i / 3) : blend(m, l, (i - 3) / 3)); return t => r[Math.max(0, Math.min(6, Math.round(t)))]; };
  const GRASS = { green: ['#2c6a1e', '#66b534', '#c4f070'], winter: ['#8090b0', '#d8e2f0', '#ffffff'] }, EARTH = ['#4a2a1c', '#8c5a38', '#c08a58'], ROCK = ['#5d5a63', '#8f8d98', '#d2d2da'], INK = '#24100c', RIM = '#1a0a10', ROOT = '#c99a68';
  const PEBBLES = [[12, 41, 2.6], [47, 36, 2.2], [30, 51, 3], [54, 53, 2.4], [30, 34, 1.8]], ROOTS = [[21, 21, 15, 1], [40, 21, 17, 2]], SEED = 3, CORNER = 11, DEEP = 13, LONG = 9;
  function clod(X, Y, size) {
    const px = X / (size * 1.25), py = Y / size, gx = Math.floor(px), gy = Math.floor(py); let a = 9, b = 9, id = [0, 0], dx = 0, dy = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = gx + i, v = gy + j, cx = u + .15 + .7 * hash(u, v, SEED), cy = v + .15 + .7 * hash(u, v, SEED + 9), d = Math.hypot(px - cx, py - cy); if (d < a) { b = a; a = d; id = [u, v]; dx = px - cx; dy = py - cy; } else if (d < b) b = d; }
    let t = 2.9 + (hash(id[0], id[1], SEED + 5) - .5) * 2.6; if (b - a < .15) t -= 1.3; else if (dx + dy < -.34) t += .9; else if (dx + dy > .34) t -= .6; return t;
  }
  function paint(N, season = 'green') {
    const u = 64 / N, A = new Array(N * N).fill(null), G = new Uint8Array(N * N), tones = new Float32Array(N * N), E = ramp(EARTH), T = ramp(GRASS[season]), R = ramp(ROCK);
    const mask = (x, y) => { const X = (x + .5) * u, Y = (y + .5) * u; return X >= 0 && X <= 64 && Y >= 0 && Y <= 64 && Math.hypot(Math.max(CORNER - X, X - 64 + CORNER, 0), Math.max(CORNER - Y, Y - 64 + CORNER, 0)) <= CORNER; };
    const each = f => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(x, y, (x + .5) * u, (y + .5) * u, y * N + x); }, ok = (x, y) => x >= 0 && y >= 0 && x < N && y < N && mask(x, y);
    each((x, y, X, Y, i) => { if (!mask(x, y)) return; let t = clod(X, Y, Math.max(7, 3.2 * u)) - Math.max(0, (Y - 26) / 38) * 1.1; if (N >= 32) { const g = hash(x, y, 2); if (g > .95) t += 1.1; else if (g < .06) t -= 1; } A[i] = E(t); });
    for (const [X, Y, ry] of PEBBLES) { const rx = ry * 1.25; if (rx / u < 1.1) continue; each((x, y, PX, PY, i) => { if (!A[i]) return; const a = (PX - X) / rx, d = (PY - Y) / ry, q = a * a + d * d; if (q <= 1) A[i] = R(q > .62 && a + d > 0 ? .6 : a + d < -.55 ? 5.6 : a + d > .45 ? 2 : 3.6); else if ((PX - X) ** 2 / (rx + u * .9) ** 2 + (PY - Y - u * .5) ** 2 / (ry + u * .9) ** 2 <= 1) A[i] = blend(A[i], INK, .5); }); }
    if (N >= 48) for (const [X, Y, L, s] of ROOTS.flatMap(([X, Y, L, s]) => [[X, Y, L, s], [X + 1.5, Y + L * .3, L * .45, s + 40]])) { let px = X; for (let k = 0; k < L; k += u) { px += (hash(Math.floor(k / 3), X, s) - .5) * 1.5 * u + (s > 30 ? .55 * u : 0); const x = Math.floor(px / u), y = Math.floor((Y + k) / u), i = y * N + x; if (!ok(x, y) || !A[i]) continue; A[i] = blend(ROOT, A[i], k / L * .55); if (ok(x + 1, y)) A[i + 1] = blend(A[i + 1], INK, .35); } }
    const stroke = (cx, y0, w, L, tone, sway) => { for (const pass of [0, 1]) for (let y = Math.floor(y0 / u); y <= Math.ceil((y0 + L) / u) + 1; y++) for (let x = Math.floor((cx - w - Math.abs(sway)) / u); x <= Math.ceil((cx + w + Math.abs(sway)) / u); x++) {
      if (!ok(x, y)) continue; const X = (x + .5) * u, Y = (y + .5) * u - (pass ? 0 : u), t = (Y - y0) / L; if (t < 0 || t > 1) continue; const half = Math.max(w / 2 * (1 - Math.pow(t, 1.7)), u * .5), a = X - cx - sway * t * t; if (Math.abs(a) > half) continue; const i = y * N + x;
      if (!pass) { if (G[i]) A[i] = T(Math.max(0, tones[i] - 1.7)); continue; } let v = tone + 2.7 * t; if (a < -half * .3) v += .6; else if (a > half * .35) v -= .8; if (t > .86) v += .4; tones[i] = v; A[i] = T(v); G[i] = 1; } };
    const wide = Math.max(7, 2.3 * u), gap = wide * .7, ranks = Math.max(2, Math.round((DEEP - 2) / Math.max(4.8, 1.7 * u)));
    each((x, y, X, Y, i) => { if (ok(x, y) && Y < DEEP) { A[i] = T(1.4); G[i] = 1; tones[i] = 1.4; } });
    for (let k = 0; k <= ranks; k++) { let n = 0; for (let X = -2 + (k % 2) * gap / 2; X < 67; X += gap, n++) { const h = hash(n, k, SEED + 20), L = k ? 7 + h * 4 : 5 + Math.pow(h, 1.4) * LONG + (n % 4 === 1 ? LONG * .45 : 0); stroke(X + (hash(n, k, 31) - .5) * 2, DEEP - k * (DEEP / ranks) - 1, wide * (.85 + hash(n, k, 33) * .4), L, .9 + k * .25 + hash(n, k, 35) * 1.1, (hash(n, k, 37) - .5) * 4); } }
    const S = A.slice(); each((x, y, X, Y, i) => { if (!A[i] || G[i]) return; for (let k = 1; k <= Math.max(1, Math.round(5 / u)); k++) if (y >= k && G[(y - k) * N + x]) { S[i] = blend(A[i], INK, k * u <= 2 ? .55 : k * u <= 4 ? .34 : .18); break; } });
    const Z = S.slice(), low = Math.max(1, Math.round(2.4 / u)); each((x, y, X, Y, i) => { if (!S[i]) return; const out = (a, d) => !mask(x + a, y + d); if (out(0, -1)) Z[i] = blend(S[i], '#ffffff', .38); else if (out(0, 1)) Z[i] = blend(S[i], RIM, .5); else if (out(0, low)) Z[i] = blend(S[i], RIM, .28); else if (out(1, 0)) Z[i] = blend(S[i], RIM, .3); else if (out(-1, 0)) Z[i] = blend(S[i], '#ffffff', .14); });
    return Z;
  }
  function draw(size, season) {
    let N = size; for (const k of [1, 2, 3, 4, 5, 6, 8]) if (size % k === 0 && size / k <= 64) { N = size / k; break; }
    const c = document.createElement('canvas'), g = c.getContext('2d'), k = size / N; c.width = c.height = size; paint(N, season).forEach((v, i) => { if (v) { g.fillStyle = v; g.fillRect(i % N * k, Math.floor(i / N) * k, k, k); } }); return c;
  }
  return { draw, paint };
})();
