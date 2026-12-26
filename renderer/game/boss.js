(() => {
  const DRAW = window.osyArt, { W, clamp } = window.osyGameArt, { tone, part, pixels } = DRAW;
  const TOP = 200, rnd = (a, b) => a + Math.random() * (b - a);
  const HEAD = () => part(pixels([
    '...S......S.............', '...SS.....SS............', '....SS.....SS...........', '....kSkkkkkkSk..........', '...kkkkkkkkkkkkk........', '..kkklkkkkkkkkkkkkk.....', '.kkkllkkkkkkkkkkkkkkkk..', '.kkkkkkkkVVVkkkkkkkkkkk.', '.kkkkkkkkVwVkkkkkkkkSkkk', 'kkkkkkkkkkvvkkkkkkkkkkkk', 'kkkkkkkkkkkkkkkkkkkkkkkk', '.kkKKKKKKKKKKKKKKKKKKKKK', '.kkKKKKwKKwKKwKKwKKwKKw.', '..KKK...................'], { k: '#54486e', K: '#2e2640', l: '#7a6c98', S: '#c8c2da', V: '#e08cff', v: '#8a3ac0', w: '#ffffff' }), 3, 10);
  const JAW = () => part(pixels(['..w..w..w..w..w...', 'kkkkkkkkkkkkkkkkk.', '.kkkkkkkkkkkkkkkkk', '...KKKKKKKKKKKKK..'], { k: '#463c5c', K: '#241d32', w: '#ffffff' }), 1, 1);
  let parts = null;

  const MODES = ['circle', 'dive', 'climb', 'strafe', 'land', 'perch', 'dying', 'gone'];
  function create(G, state) {
    const { bits, sound } = G, S = state, top = wx => G.top(wx);
    const crystals = G.pillars.map((p, k) => ({ x: p.x, y: p.y - 1.3, k, on: !(S.gone & 1 << k) }));
    const b = { x: 0, y: top(0) - 18, vx: 6, vy: 0, hp: clamp(S.hp ?? TOP, 1, TOP), mode: 'circle', t: 0, a: 0, dir: 1, wing: 0, trail: [], hurtAt: -1e9, shots: 0, hitAt: 0, heal: null }, clouds = [];
    let foe = null; const bitten = {}, struck = {}, fair = p => !p.dead && p.mode === 'survival', choose = () => { const list = G.players().filter(fair); return foe = list[Math.floor(Math.random() * list.length)] || null; };
    const sx = x => x - G.map().left, next = (mode, t = 0) => { b.mode = mode; b.t = t; b.shots = 0; };
    sound('growl');
    function steer(tx, ty, speed, turn, dt) { const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1; b.vx += (dx / d * speed - b.vx) * Math.min(1, dt * turn); b.vy += (dy / d * speed - b.vy) * Math.min(1, dt * turn); b.x += b.vx * dt; b.y += b.vy * dt; if (Math.abs(b.vx) > 1.2) b.dir = Math.sign(b.vx); return d; }
    const mouth = () => [b.x + b.dir * 3.9, b.y - .9];
    function breathe(x, y, n = 1) { clouds.push({ x, y, t: 0, life: 5.5, r: 1.2 + n * .5 }); }
    function step(dt, now) {
      b.wing += dt * (b.mode === 'perch' ? 1.6 : b.mode === 'dive' ? 3 : 5.2); b.t += dt; const all = G.players(); if (!foe || !fair(foe) || !all.includes(foe)) choose(); const who = foe || all[0], left = G.map().left, mx = who.x + left, my = who.y - 1, alive = !!foe, far = Math.hypot(mx - b.x, my - b.y);
      if (b.mode === 'dying') { b.vx *= .96; b.y -= dt * .9; b.wing += dt * 5; if (Math.random() < .5) G.fx.burst((sx(b.x) + rnd(-3, 3)) * W, (b.y + rnd(-2, 2)) * W, ['#ffffff', '#e0c0ff', '#b060ff'], 7, 60, .7, 0); if (Math.random() < dt * 4) sound('boom'); if (b.t > 5.5) { b.mode = 'gone'; G.fx.burst(sx(b.x) * W, b.y * W, ['#ffffff', '#f0d8ff', '#a050ff', '#ffe27a'], 60, 160, 1.6, 0); S.hp = 0; S.won = 1; G.won(); } }
      else if (b.mode === 'circle') { b.a += dt * .55; steer(Math.sin(b.a) * 40, top(0) - 13 + Math.cos(b.a * 2) * 4, 10, 1.6, dt); if (b.t > 7 && Math.abs(b.x) < 40) { const r = Math.random(); choose(); if (!alive) b.t = 3; else if (r < .45) { next('dive'); sound('growl'); } else if (r < .72) next('strafe'); else next('land'); } }
      else if (b.mode === 'dive') { steer(mx, my, 15, 1.7, dt); if (b.t > 3.2 || far < 2.4) next('climb'); }
      else if (b.mode === 'climb') { steer(b.x + b.dir * 14, top(0) - 16, 12, 1.5, dt); if (b.t > 2.4) next('circle', 2); }
      else if (b.mode === 'strafe') { steer(mx + (b.shots % 2 ? 9 : -9), my - 11, 9, 1.6, dt); if (b.t > 1.3 * (b.shots + 1)) { b.shots++; const [x, y] = mouth(), d = Math.hypot(mx - x, my - y) || 1; G.shoot({ kind: 'dragonfire', x: sx(x), y, vx: (mx - x) / d * 11, vy: (my - y) / d * 11, g: 0, age: 0, stuck: 0 }); sound('ignite'); if (b.shots > 3) next('circle'); } }
      else if (b.mode === 'land') { const d = steer(0, top(0) - 2.6, 9, 2.2, dt); if (d < 1.4) { next('perch'); b.vx = b.vy = 0; G.shake(.6); sound('boom'); } else if (b.t > 9) next('circle'); }
      else if (b.mode === 'perch') { b.dir = mx > b.x ? 1 : -1; b.vx = b.vy = 0; if (b.t > 1.2 * (b.shots + 1) && b.shots < 4) { b.shots++; const x = b.x + b.dir * (4 + b.shots * 1.5); breathe(x, top(Math.round(x)) - .4, 1); sound('hiss'); } if (b.t > 7) { next('climb'); sound('growl'); } }
      b.trail.unshift([b.x, b.y, b.dir]); if (b.trail.length > 90) b.trail.length = 90;
      if (b.mode !== 'dying') for (const p of all) if (fair(p) && now - (bitten[p.tag] || 0) > 900 && Math.abs(p.x + left - b.x) < 3.6 && Math.abs(p.y - 1 - b.y) < 2.4) { bitten[p.tag] = now; G.hurt(b.mode === 'dive' ? 9 : 5, Math.sign(p.x + left - b.x) || 1, p.tag); }
      b.heal = null; if (b.mode !== 'dying' && b.hp < TOP) { const c = crystals.filter(q => q.on && Math.hypot(q.x - b.x, q.y - b.y) < 32).sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0]; if (c) { b.heal = c; b.hp = Math.min(TOP, b.hp + dt * 2.6); } }
      smoulder(dt, c => { for (const p of all) if (fair(p) && Math.abs(p.x + left - c.x) < c.r + .3 && Math.abs(p.y - .4 - c.y) < 1.6) G.hurt(3, 0, p.tag); });
      S.hp = Math.round(b.hp); if (S.shown !== S.hp) { S.shown = S.hp; G.bar(b.hp / TOP); }
    }
    function smoulder(dt, burn) {
      for (let k = clouds.length - 1; k >= 0; k--) { const c = clouds[k]; c.t += dt; if (c.t > c.life) { clouds.splice(k, 1); continue; } if (Math.random() < .5) bits.push({ color: Math.random() < .5 ? '#d080ff' : '#8a3ac0', x: (sx(c.x) + rnd(-c.r, c.r)) * W, y: (c.y + rnd(-.4, .3)) * W, vx: rnd(-8, 8), vy: rnd(-22, -4), g: -6, left: rnd(.4, .9) }); burn?.(c); }
    }
    const news = () => ({ x: +b.x.toFixed(2), y: +b.y.toFixed(2), vx: +b.vx.toFixed(1), i: b.dir, m: MODES.indexOf(b.mode), t: +b.t.toFixed(1), hp: Math.round(b.hp), gone: S.gone | 0, heal: b.heal ? b.heal.k : -1, c: clouds.map(c => [+c.x.toFixed(1), +c.y.toFixed(1), +c.r.toFixed(1), +c.t.toFixed(1)]) });
    let goal = null;
    function mirror(m) {
      if (![m.x, m.y, m.vx, m.i, m.m, m.t, m.hp, m.gone, m.heal].every(Number.isFinite) || !MODES[m.m] || !Array.isArray(m.c) || m.c.length > 60) return false; const mode = MODES[m.m]; if (mode !== b.mode && ['dive', 'climb'].includes(mode)) sound('growl'); if (!goal) { b.x = m.x; b.y = m.y; }
      goal = m; b.mode = mode; b.t = m.t; b.vx = m.vx; b.dir = m.i < 0 ? -1 : 1; if (m.hp < b.hp - .5) { b.hurtAt = performance.now(); sound('hit'); } b.hp = clamp(m.hp, 0, TOP); for (const c of crystals) c.on = !(m.gone & 1 << c.k); S.gone = m.gone; b.heal = crystals.find(c => c.k === m.heal && c.on) || null;
      clouds.length = 0; for (const c of m.c) if (Array.isArray(c) && c.length === 4 && c.every(Number.isFinite)) clouds.push({ x: c[0], y: c[1], r: clamp(c[2], 0, 4), t: c[3], life: 5.5 }); G.bar(b.hp / TOP); return true;
    }
    function glide(dt) {
      b.wing += dt * (b.mode === 'perch' ? 1.6 : b.mode === 'dive' ? 3 : 5.2); b.t += dt; if (goal) { const k = Math.hypot(goal.x - b.x, goal.y - b.y) > 14 ? 1 : 1 - Math.exp(-dt * 9); b.x += (goal.x - b.x) * k; b.y += (goal.y - b.y) * k; }
      if (b.mode === 'dying') { if (Math.random() < .5) G.fx.burst((sx(b.x) + rnd(-3, 3)) * W, (b.y + rnd(-2, 2)) * W, ['#ffffff', '#e0c0ff', '#b060ff'], 7, 60, .7, 0); if (Math.random() < dt * 4) sound('boom'); } b.trail.unshift([b.x, b.y, b.dir]); if (b.trail.length > 90) b.trail.length = 90; smoulder(dt);
    }
    const near = (x, y) => { const [hx, hy] = mouth(); return Math.hypot(x - hx + b.dir, y - hy) < 1.7 ? 2 : Math.abs(x - b.x) < 3.4 && Math.abs(y - b.y) < 1.8 ? 1 : 0; };
    function damage(n, spot, now, by = '') { if (b.mode === 'dying' || b.mode === 'gone' || now - (struck[by] || -1e9) < 260) return false; b.hurtAt = struck[by] = now; b.hp -= n * (spot === 2 ? 1.5 : 1) * (b.mode === 'perch' ? 1.15 : 1); S.hp = Math.max(1, Math.round(b.hp)); sound('hit'); sound('growl'); if (b.hp <= 0) { b.hp = 0; next('dying'); clouds.length = 0; G.note('dying'); sound('ghast'); } return true; }
    function shatter(c) { c.on = false; S.gone |= 1 << c.k; G.explode(sx(c.x), c.y, 2.6, 9, true); if (b.heal === c) damage(12, 1, performance.now()); G.save(); }
    function hit(x, y, n, now = performance.now(), by = '') { const q = x + G.map().left; const c = crystals.find(o => o.on && Math.hypot(o.x - q, o.y - y) < 1.1), spot = c || b.mode === 'gone' ? 0 : near(q, y); if (!c && !spot) return false; if (G.guest) { G.strike(q, y, n, c ? c.k : -1); if (c) c.on = false; return true; } if (c) shatter(c); else damage(n, spot, now, by); return true; }
    function struckBy(tag, m) { const c = crystals.find(o => o.k === m.c && o.on); if (c) { shatter(c); return true; } return m.c < 0 && Math.hypot(m.x - b.x, m.y - b.y) < 9 && damage(clamp(m.n, 1, 40), near(m.x, m.y) || 1, performance.now(), tag); }

    function draw(ctx, now, X, Y, zoom) {
      parts ||= { head: HEAD(), jaw: JAW() }; const z = zoom * 1.75, L = G.map().left, px = x => X(x - L), hurt = now - b.hurtAt < 160, T = now / 1000, col = c => hurt ? DRAW.mix(c, '#ff4a4a', .5) : c;
      for (const c of crystals) if (c.on) {
        const x = px(c.x), y = Y(c.y) + Math.sin(T * 2 + c.k) * 2, w = 6 + Math.sin(T * 3 + c.k) * 1.2; if (b.heal === c) { ctx.strokeStyle = 'rgba(255,170,255,.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 1; k < 8; k++) ctx.lineTo(x + (px(b.x) - x) * k / 8 + Math.sin(T * 14 + k) * 2, y + (Y(b.y) - y) * k / 8 + Math.cos(T * 12 + k) * 2); ctx.lineTo(px(b.x), Y(b.y)); ctx.stroke(); }
        ctx.save(); ctx.translate(x, y); ctx.rotate(T * 1.2); DRAW.pill(ctx, 'rgba(255,220,255,.35)', -w - 2, -w - 2, w * 2 + 4, w * 2 + 4, 2); ctx.rotate(-T * 2.4); DRAW.pill(ctx, '#ff9af0', -w * .7, -w * .7, w * 1.4, w * 1.4, 1.5); DRAW.pill(ctx, '#ffffff', -w * .3, -w * .3, w * .6, w * .6, 1); ctx.restore(); DRAW.pill(ctx, '#4a4654', x - 5, Y(c.y + 1.3) - 3, 10, 3, 1);
      }
      if (b.mode === 'gone') return; const at = n => b.trail[Math.min(b.trail.length - 1, n)] || [b.x, b.y, b.dir], perch = b.mode === 'perch', sit = perch ? Math.sin(T * 1.4) * 1.2 : 0, cx = px(b.x), cy = Y(b.y) + sit, d = b.dir, u = z, flap = Math.sin(b.wing) * (perch ? .22 : .85), seg = (x, y, w, h, c) => { c = c === '#332c42' ? '#54486e' : c; DRAW.pill(ctx, '#120d1c', x - w / 2 - 1.2, y - h / 2 - 1.2, w + 2.4, h + 2.4, 3); DRAW.pill(ctx, col(c), x - w / 2, y - h / 2, w, h, 2.6); DRAW.pill(ctx, col(tone(c, .16)), x - w / 2 + 1, y - h / 2 + 1, w - 2, h * .3, 1.6); };
      const wing = (side, dark) => {
        const ox = cx - d * 3 * u, oy = cy - 8 * u, a = -1.15 - flap * side, e = [ox - d * Math.cos(a) * 26 * u * .5 - d * 7 * u, oy + Math.sin(a) * 26 * u], tip = [e[0] - d * 34 * u, e[1] + (18 - flap * 26) * u * .7], low = [ox - d * 22 * u, oy + 12 * u], mid = [(tip[0] + low[0]) / 2, (tip[1] + low[1]) / 2 + 3 * u];
        ctx.fillStyle = col(dark ? '#3a3050' : '#6a5a90'); ctx.strokeStyle = '#17121f'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(...e); ctx.lineTo(...tip); ctx.quadraticCurveTo((tip[0] + mid[0]) / 2, (tip[1] + mid[1]) / 2 - 7 * u, ...mid); ctx.quadraticCurveTo((mid[0] + low[0]) / 2, (mid[1] + low[1]) / 2 - 6 * u, ...low); ctx.closePath(); ctx.fill(); ctx.stroke();
        for (const q of [tip, mid, low]) DRAW.stroke(ctx, col(dark ? '#1f1a2a' : '#2b2438'), [e, q], 1.6); DRAW.stroke(ctx, col(dark ? '#241e30' : '#352d46'), [[ox, oy], e], 4 * u); DRAW.disc(ctx, '#a8a2ba', e[0], e[1] - 1, 1.8);
      };
      wing(.8, true);
      for (let k = 10; k > 0; k--) { const [tx, ty] = perch ? [b.x - d * (2 + k * .52), b.y + Math.sin(T * 2 + k * .5) * .2] : at(5 + k * 3), w = (14 - k) * u; const x = px(tx) - (perch ? 0 : d * 0), y = Y(ty) + sit; seg(x, y, w, w * .85, '#332c42'); if (k % 2) DRAW.pill(ctx, '#a8a2ba', x - 1.4, y - w * .5 - 3, 2.8, 3.4, 1); }
      for (const [q, dy] of [[-6, 0], [5, 0]]) { const swing = perch ? 0 : Math.sin(b.wing + q) * 2; seg(cx + d * q * u, cy + (12 + dy) * u + swing, 6 * u, 11 * u, '#2a2438'); DRAW.pill(ctx, '#a8a2ba', cx + d * q * u - 3 * u, cy + 17 * u + swing, 7 * u, 2, 1); }
      seg(cx, cy, 34 * u, 19 * u, '#332c42'); DRAW.pill(ctx, col('#4c4462'), cx - 12 * u, cy + 5 * u, 24 * u, 3.4 * u, 1.6); for (let k = -2; k < 3; k++) DRAW.pill(ctx, '#a8a2ba', cx + k * 6.4 * u - 1.6, cy - 9.5 * u - 3.6, 3.2, 4.4, 1);
      const [hx, hy] = [cx + d * 40 * u, cy - (perch ? 4 : 10) * u + Math.sin(T * 2.2) * 2]; for (let k = 1; k < 5; k++) { const f = k / 5, x = cx + d * 15 * u + (hx - cx - d * 15 * u) * f, y = cy - 3 * u + (hy - cy + 3 * u) * f - Math.sin(f * Math.PI) * 5 * u; seg(x, y, (13 - k) * u, (12 - k) * u, '#332c42'); DRAW.pill(ctx, '#a8a2ba', x - 1.3, y - 8.4 * u, 2.6, 3.4, 1); }
      const open = b.mode === 'dying' ? .6 : perch || b.mode === 'strafe' ? .3 + Math.sin(T * 9) * .12 : b.mode === 'dive' ? .35 : .06, p = DRAW.pen(ctx), draw = () => { p.group(hx, hy, b.mode === 'dive' ? d * .25 : 0, d * z, z, () => { p.put(parts.jaw, 1, 4, open); p.put(parts.head, 0, 2, -open * .3); }); }; if (hurt) p.wash('#ff4a4a', .45, draw); else draw(); wing(1, false);
      if (b.mode === 'dying') { ctx.save(); ctx.translate(cx, cy); for (let k = 0; k < 12; k++) { ctx.rotate(Math.PI / 6 + T * .05); const n = Math.min(1, b.t / 4) * (60 + (k * 37 % 50)); const s = ctx.createLinearGradient(0, 0, n, 0); s.addColorStop(0, 'rgba(255,255,255,.85)'); s.addColorStop(1, 'rgba(220,140,255,0)'); ctx.fillStyle = s; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(n, -5); ctx.lineTo(n, 5); ctx.fill(); } ctx.restore(); }
    }
    return { step, draw, hit, struckBy, news, mirror, glide, breathe, dying: () => b.mode === 'dying', over: () => b.mode === 'gone', state: () => ({ mode: b.mode, hp: Math.round(b.hp), x: b.x, y: b.y, crystals: crystals.filter(c => c.on).length }), test: { hurt: n => { delete struck['']; return damage(n, 1, performance.now()); }, crystal: k => crystals[k].on && shatter(crystals[k]), put: (x, y) => { b.x = x; b.y = y; } } };
  }
  window.osyBoss = { create };
})();
