// Человечки на главной. Стоят на рельефе; за них можно взяться и швырнуть — дальше
// работает тряпичная физика: семь точек тела на «палках», которые падают, бьются
// о землю, а потом человечек сам поднимается. Всё считается в пикселях скина.
// Брошенный на скорости человечек ломает блоки пейзажа; бросок можно передать другу
// записью движения руки (onToss), и у друга он повторится (toss).
(() => {
  const HEAD = 0, NECK = 1, HIPS = 2, HAND_L = 3, HAND_R = 4, FOOT_L = 5, FOOT_R = 6;
  const RADIUS = [2, 2, 2, 1.5, 1.5, 0, 0];
  // [точка, точка, не ближе, не дальше]
  const STICKS = [
    [NECK, HIPS, 12, 12], [HEAD, NECK, 8, 8], [HEAD, HIPS, 16.5, 20],
    [NECK, HAND_L, 10, 13.4], [NECK, HAND_R, 10, 13.4], [HIPS, HAND_L, 4, 24], [HIPS, HAND_R, 4, 24], [HAND_L, HAND_R, 5, 26],
    [HIPS, FOOT_L, 10.5, 12.2], [HIPS, FOOT_R, 10.5, 12.2], [NECK, FOOT_L, 15, 24.2], [NECK, FOOT_R, 15, 24.2], [FOOT_L, FOOT_R, 3.5, 14],
  ];
  const STEP = 1 / 120, GRAVITY = 640 * STEP * STEP, MAX_SPEED = 8.5;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const ease = t => t * t * (3 - 2 * t);
  const back = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
  const blend = (a, b, t) => a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * t, y: p.y + (b[i].y - p.y) * t }));

  // world — пейзаж: groundAt(x), block(x, y), smash(block) в пикселях экрана.
  function create(host, world, { onMenu, onToss }) {
    const canvas = document.createElement('canvas');
    canvas.className = 'folk-canvas'; canvas.setAttribute('aria-hidden', 'true');
    host.prepend(canvas);
    const ctx = canvas.getContext('2d');
    const folk = new Map(), cursor = { x: 0, y: 0, seen: false };
    let W = 0, H = 0, S = 3, frame = 0, last = 0, spare = 0;

    const bits = []; // осколки и падающие блоки
    let cracked = 0;
    const ground = x => world.groundAt(clamp(x, 1, W - 1) * S) / S;
    const at = e => { const box = host.getBoundingClientRect(); return { x: (e.clientX - box.left) / S, y: (e.clientY - box.top) / S }; };

    // ---------- позы ----------
    function standing(f, now) {
      const g = ground(f.x);
      let hop = 0, arms = 0, shake = 0;
      const t = (now - f.poked) / 420;
      if (t >= 0 && t < 1) { hop = t < .6 ? Math.sin(t / .6 * Math.PI) * 5 : 0; arms = Math.sin(t * Math.PI) * 1.5; shake = Math.sin(t * 34) * (1 - t) * 1.6; }
      const x = f.x + shake, y = g - hop, hand = side => ({ x: x + side * (6 + Math.sin(arms) * 12), y: y - 24 + Math.cos(arms) * 12 });
      return [{ x, y: y - 32 }, { x, y: y - 24 }, { x, y: y - 12 }, hand(-1), hand(1), { x: x - 2, y }, { x: x + 2, y }];
    }
    function crouching(x, dir) {
      const g = ground(x);
      return [{ x: x + dir * 6, y: g - 22 }, { x: x + dir * 3, y: g - 15 }, { x: x - dir * 2, y: g - 6 }, { x: x + dir * 3 - 4, y: g - 2 }, { x: x + dir * 7, y: g - 2 }, { x: x - 3, y: g }, { x: x + 3, y: g }];
    }
    function pose(f, now) {
      if (f.state === 'stand') return standing(f, now);
      if (f.state !== 'rise') return f.points;
      const t = (now - f.since) / 1150, crouch = crouching(f.x, f.dir);
      if (t < .5) return blend(f.from, crouch, ease(t / .5));
      if (t < .62) return crouch;
      return blend(crouch, standing(f, now), back(clamp((t - .62) / .38, 0, 1)));
    }

    // ---------- физика ----------
    function loosen(f, now) {
      f.points = pose(f, now).map(p => ({ x: p.x, y: p.y, px: p.x, py: p.y }));
      f.state = 'fall'; f.since = now; f.calm = 0;
    }
    function letGo(f, vx, vy, now) {
      f.points.forEach((p, i) => { const own = i === f.grab ? 0 : .4; p.px = p.x - (vx * (1 - own) + (p.x - p.px) * own); p.py = p.y - (vy * (1 - own) + (p.y - p.py) * own); });
      f.state = 'fall'; f.since = now; f.calm = 0; f.remote = null; f.node.classList.remove('held'); wake();
    }
    function collide(p, r, f) {
      const vx = p.x - p.px, vy = p.y - p.py;
      if (p.x < 3) { p.x = 3; p.px = p.x + vx * .5; } else if (p.x > W - 3) { p.x = W - 3; p.px = p.x + vx * .5; }
      if (p.y < 2) { p.y = 2; p.py = p.y + vy * .4; }
      const floor = ground(p.x) - r;
      if (p.y <= floor) return;
      // Сбоку в уступ — отскок от стенки, сверху — удар о землю.
      const thrown = f.state === 'fall';
      if (p.py > floor + 3 && ground(p.px) - r >= p.py - .5) {
        if (thrown && Math.abs(vx) > 3.8 && dig(f, p.x + Math.sign(vx), p.y, vx, vy)) { p.px = p.x - vx * .55; return; }
        p.x = p.px; p.px = p.x + vx * .35; return;
      }
      if (thrown && vy > 4.3 && dig(f, p.x, floor + r + 2, vx, vy)) { f.hit = Math.max(f.hit, vy); p.py = p.y - vy * .45; p.px = p.x - vx * .8; return; }
      p.y = floor;
      if (vy > f.hit) f.hit = vy;
      p.py = p.y + Math.max(0, vy) * .28;
      p.px = p.x - vx * .62;
    }
    // ---------- разрушение ----------
    function shatter(block, vx, vy) {
      const now = performance.now();
      for (const part of world.smash(block)) {
        if (part.fall) bits.push({ ...part, whole: true, k: part.size / S / 8, x: part.x / S, y: part.y / S, vx: 0, vy: 0, wait: .05 + Math.random() * .3, left: 4 });
        else burst(part, vx, vy, part.x / S, part.y / S);
      }
      if (now - cracked > 70) { cracked = now; sound('crack', block.kind === 'leaf' ? 0 : 1); }
    }
    function burst(part, vx, vy, x, y) {
      const k = part.size / S / 8;
      for (let i = 0; i < 9 && bits.length < 320; i++) {
        const sx = (i % 3) * 3, sy = Math.floor(i / 3) * 3, n = 2 + (Math.random() > .6);
        bits.push({ sprite: part.sprite, sx, sy, n, k, x: x + sx * k, y: y + sy * k, vx: vx * 34 + (Math.random() - .5) * 120, vy: vy * 18 - Math.random() * 120, left: .6 + Math.random() * .8 });
      }
    }
    function dig(f, x, y, vx, vy) {
      const now = performance.now();
      if (now - (f.dug || 0) < 70) return false;
      const block = world.block(x * S, y * S);
      if (block?.kind !== 'ground') return false;
      f.dug = now; shatter(block, vx, vy);
      return true;
    }
    // Ветки и стволы ломаются, если влететь в них с разгона.
    function crash(f) {
      for (const p of f.points) {
        const vx = p.x - p.px, vy = p.y - p.py, v = Math.hypot(vx, vy);
        if (v < 2) continue;
        const block = world.block(p.x * S, p.y * S);
        if (!block || block.kind === 'ground' || (block.kind === 'wood' && v < 3.1)) continue;
        shatter(block, vx, vy);
        const slow = block.kind === 'wood' ? .66 : .95;
        for (const o of f.points) { o.px = o.x - (o.x - o.px) * slow; o.py = o.y - (o.y - o.py) * slow; }
      }
    }
    function scatter(dt) {
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        if ((b.wait -= dt) > 0) continue;
        b.vy += 640 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.left -= dt;
        const size = (b.whole ? 8 : b.n) * b.k, floor = ground(b.x + size / 2) - size;
        if (b.whole && b.y >= floor) { bits.splice(i, 1); burst(b, 0, -2, b.x, floor); sound('thud', .3); continue; }
        if (b.y > floor) { b.y = floor; b.vy *= -.35; b.vx *= .6; }
        if (b.left <= 0) bits.splice(i, 1);
      }
    }
    function drawBits() {
      for (const b of bits) {
        const n = b.whole ? 8 : b.n, size = n * b.k * (b.whole ? 1 : Math.min(1, b.left * 3));
        ctx.drawImage(b.sprite, b.whole ? 0 : b.sx, b.whole ? 0 : b.sy, n, n, Math.round(b.x), Math.round(b.y), size, size);
      }
    }
    // Друг может швырять вас, пока вы заняты другим окном: звучать это не должно.
    const sound = (name, arg) => { if (document.hasFocus()) window.osySound?.play(name, arg); };

    function tick(f, share) {
      const pts = f.points;
      for (const p of pts) {
        const vx = clamp((p.x - p.px) * .999, -MAX_SPEED, MAX_SPEED), vy = clamp((p.y - p.py) * .999 + GRAVITY, -MAX_SPEED, MAX_SPEED);
        p.px = p.x; p.py = p.y; p.x += vx; p.y += vy;
      }
      const held = f.state === 'drag' ? pts[f.grab] : null;
      const hx = held && f.hand.px + (f.hand.x - f.hand.px) * share, hy = held && f.hand.py + (f.hand.y - f.hand.py) * share;
      f.hit = 0;
      for (let n = 0; n < 8; n++) {
        for (const [a, b, min, max] of STICKS) {
          const p = pts[a], o = pts[b], dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || .01;
          if (d >= min && d <= max) continue;
          const fix = (d - clamp(d, min, max)) / d * .5;
          p.x += dx * fix; p.y += dy * fix; o.x -= dx * fix; o.y -= dy * fix;
        }
        if (held) { held.x = hx; held.y = hy; }
      }
      pts.forEach((p, i) => { if (p !== held) collide(p, RADIUS[i], f); });
      if (f.state === 'fall') crash(f);
      if (f.hit > 2.6 && performance.now() - f.thud > 160) { f.thud = performance.now(); sound('thud', clamp(f.hit / 8, .2, 1)); }
    }
    const speed = f => Math.max(...f.points.map(p => Math.hypot(p.x - p.px, p.y - p.py)));
    function knock(f, now) {
      const hips = f.points[HIPS], vx = hips.x - hips.px, vy = hips.y - hips.py;
      if (Math.hypot(vx, vy) < 2.4) return;
      for (const other of folk.values()) {
        if (other === f || other.state !== 'stand' || Math.abs(other.x - hips.x) > 9 || Math.abs(ground(other.x) - 14 - hips.y) > 18) continue;
        loosen(other, now);
        for (const p of other.points) { p.px = p.x - vx * .7; p.py = p.y - vy * .4 + 1; }
        for (const p of f.points) { p.px = p.x - (p.x - p.px) * .55; }
        sound('thud', .7);
      }
    }
    function advance(f, now, steps) {
      if (f.state === 'drag' || f.state === 'fall') {
        for (let i = 1; i <= steps; i++) tick(f, i / steps);
        if (f.state === 'drag') { f.hand.px = f.hand.x; f.hand.py = f.hand.y; return; }
        knock(f, now);
        f.calm = speed(f) < .22 ? f.calm + steps * STEP : 0;
        if (f.calm > .45 || now - f.since > 7000) {
          f.dir = f.points[HEAD].x >= f.points[HIPS].x ? 1 : -1;
          f.x = clamp(Math.round(f.points[HIPS].x), 8, W - 8);
          f.from = f.points.map(p => ({ x: p.x, y: p.y })); f.state = 'rise'; f.since = now;
        }
      } else if (f.state === 'rise' && now - f.since > 1150) { f.state = 'stand'; f.watch = now + 4000; f.sky = null; caption(f, ''); }
    }
    // Чужой бросок: рука друга проходит тот же путь, дальше работает физика.
    function replay(f, now, passed) {
      const r = f.remote;
      if (!r.on) {
        if (now - r.touched > 6000) { f.remote = null; return; }
        if (f.state !== 'fall') loosen(f, now);
        const p = f.points[r.grab];
        f.grab = r.grab; f.hand = { x: p.x, y: p.y, px: p.x, py: p.y }; f.state = 'drag';
        Object.assign(r, { on: true, clock: 0, x0: p.x, y0: p.y, from: { t: 0, x: 0, y: 0 } });
        f.node.classList.add('held'); caption(f, r.note);
      }
      if (f.state !== 'drag') { f.remote = null; f.node.classList.remove('held'); return; }
      r.clock += passed * 1000;
      while (r.q.length && r.q[0].t <= r.clock) r.from = r.q.shift();
      const to = r.q[0] || r.from, t = to === r.from ? 1 : (r.clock - r.from.t) / (to.t - r.from.t);
      f.hand.x = clamp(r.x0 + r.from.x + (to.x - r.from.x) * t, 3, W - 3);
      f.hand.y = clamp(r.y0 + r.from.y + (to.y - r.from.y) * t, 2, H);
      if (r.q.length) return;
      if (r.end) letGo(f, r.end[0], r.end[1], now); else if (now - r.touched > 8000) letGo(f, 0, 0, now);
    }
    function caption(f, note) { f.note = note; f.node.classList.toggle('noted', !!note); f.node.firstChild.textContent = note || f.label; }

    // ---------- рисунок ----------
    const SRC = { leg: [[4, 20, 4, 36], [20, 52, 4, 52]], arm: [[44, 20, 44, 36], [36, 52, 52, 52]] };
    function limb(f, [sx, sy, lx, ly], w, ax, ay, bx, by) {
      const dx = bx - ax, dy = by - ay, length = clamp(Math.hypot(dx, dy), 5, 12), angle = Math.atan2(dy, dx) - Math.PI / 2;
      ctx.save(); ctx.translate(ax, ay); if (Math.abs(angle) > .02) ctx.rotate(angle);
      ctx.drawImage(f.image, sx, sy, w, 12, -w / 2, 0, w, length); ctx.drawImage(f.image, lx, ly, w, 12, -w / 2, 0, w, length);
      ctx.restore();
    }
    function head(f, x, y, angle) {
      const img = f.image, turn = Math.round(Math.abs(f.look.x) * 3), front = 8 - turn, right = f.look.x > 0;
      ctx.save(); ctx.translate(x, y + (f.state === 'stand' ? Math.max(0, Math.round(f.look.y)) : 0)); if (Math.abs(angle) > .02) ctx.rotate(angle);
      for (const layer of [0, 32]) {
        ctx.drawImage(img, 8 + layer, 8, 8, 8, right ? -4 + turn : -4, -8, front, 8);
        if (turn) right ? ctx.drawImage(img, 8 - turn * 2 + layer, 8, turn * 2, 8, -4, -8, turn, 8) : ctx.drawImage(img, 16 + layer, 8, turn * 2, 8, 4 - turn, -8, turn, 8);
      }
      if (turn) { ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(right ? -4 : 4 - turn, -8, turn, 8); }
      ctx.restore();
    }
    function paint(f, pts) {
      if (!f.image) return;
      const [top, neck, hips] = pts, length = Math.hypot(neck.x - hips.x, neck.y - hips.y) || 1;
      const ux = (neck.x - hips.x) / length, uy = (neck.y - hips.y) / length, rx = -uy, ry = ux;
      const whole = f.state === 'stand', q = v => whole ? Math.round(v) : v;
      const arm = f.slim ? 3 : 4, reach = f.slim ? 5.5 : 6, hx = q(hips.x), hy = q(hips.y), nx = hx + ux * 12, ny = hy + uy * 12;
      [-1, 1].forEach((side, i) => { const foot = pts[FOOT_L + i], ax = hx + rx * 2 * side, ay = hy + ry * 2 * side; limb(f, SRC.leg[i], 4, ax, ay, whole ? ax : foot.x, whole ? ay + 12 : foot.y); });
      ctx.save(); ctx.translate(hx, hy); const lean = Math.atan2(uy, ux) + Math.PI / 2; if (Math.abs(lean) > .02) ctx.rotate(lean);
      ctx.drawImage(f.image, 20, 20, 8, 12, -4, -12, 8, 12); ctx.drawImage(f.image, 20, 36, 8, 12, -4, -12, 8, 12); ctx.restore();
      [-1, 1].forEach((side, i) => { const hand = pts[HAND_L + i]; limb(f, SRC.arm[i], arm, nx + rx * reach * side, ny + ry * reach * side, hand.x - (whole ? Math.sign(side) * (6 - reach) : 0), hand.y); });
      head(f, nx, ny, Math.atan2(top.y - neck.y, top.x - neck.x) + Math.PI / 2);
    }
    function hold(f, pts) {
      const xs = pts.map(p => p.x), ys = pts.map(p => p.y), stand = f.state === 'stand';
      const x0 = stand ? f.x - 8 : Math.min(...xs) - 5, x1 = stand ? f.x + 8 : Math.max(...xs) + 5, y0 = Math.min(...ys) - (stand ? 0 : 3), y1 = Math.max(...ys) + (stand ? 0 : 3);
      const s = f.node.style;
      s.width = `${(x1 - x0) * S}px`; s.height = `${(y1 - y0) * S}px`; s.transform = `translate(${Math.round(x0 * S)}px, ${Math.round(y0 * S)}px)`;
    }
    function watchCursor(f, pts, now) {
      const wants = cursor.seen && (now < f.watch || f.hover || f.state === 'drag');
      const dx = wants ? (cursor.x - pts[HEAD].x) / 26 : 0, dy = wants ? (cursor.y - pts[HEAD].y) / 40 : 0;
      const tx = clamp(dx, -1, 1), ty = clamp(dy, -1, 1);
      f.look.x += (tx - f.look.x) * .22; f.look.y += (ty - f.look.y) * .22;
      return now < f.watch || Math.abs(tx - f.look.x) + Math.abs(ty - f.look.y) > .02;
    }
    function draw(now) {
      frame = 0;
      if (!measure()) { last = 0; return; }
      const passed = last ? Math.min(.05, (now - last) / 1000) : STEP; last = now;
      spare += passed; const steps = Math.floor(spare / STEP); spare -= steps * STEP;
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.imageSmoothingEnabled = false;
      let busy = false;
      const list = [...folk.values()].sort((a, b) => (a.state === 'drag') - (b.state === 'drag'));
      for (const f of list) {
        if (f.remote) replay(f, now, passed);
        // Из-под ног выбили землю — человечек падает.
        if (f.state !== 'stand') f.sky = null;
        else { const g = ground(f.x); if (f.sky !== null && g - f.sky > 2) loosen(f, now); else f.sky = g; }
        if (steps) advance(f, now, steps);
        const pts = pose(f, now);
        if (watchCursor(f, pts, now) || f.state !== 'stand' || now - f.poked < 420) busy = true;
        paint(f, pts); hold(f, pts);
      }
      if (bits.length) { scatter(passed); drawBits(); busy = true; }
      if (busy) wake(); else last = 0;
    }
    function wake() { frame ||= requestAnimationFrame(draw); }
    function measure() {
      const w = host.clientWidth, h = host.clientHeight; if (w < 40 || h < 40) return false;
      const scale = world.scale?.() || (innerHeight <= 620 ? 2 : 3), cw = Math.ceil(w / scale), ch = Math.ceil(h / scale);
      if (cw !== canvas.width || ch !== canvas.height || scale !== S) {
        const ratio = W ? (w / scale) / W : 1;
        W = w / scale; H = h / scale; S = scale;
        canvas.width = cw; canvas.height = ch; canvas.style.width = `${cw * scale}px`; canvas.style.height = `${ch * scale}px`;
        for (const f of folk.values()) { f.x = clamp(f.x * ratio, 8, W - 8); f.state = 'stand'; f.sky = null; f.remote = null; }
        bits.length = 0;
      }
      return true;
    }

    // ---------- мышь ----------
    window.addEventListener('pointermove', e => { Object.assign(cursor, at(e), { seen: true }); for (const f of folk.values()) if (f.hover || f.state === 'drag' || performance.now() < f.watch) { wake(); break; } });
    function poke(f) { f.poked = performance.now(); f.watch = f.poked + 9000; window.osySound?.play('pick'); wake(); }
    function bind(f) {
      const node = f.node; let down = null, mine = false;
      node.onpointerenter = () => { f.hover = true; wake(); };
      node.onpointerleave = () => { f.hover = false; wake(); };
      node.onpointerdown = e => {
        if (e.button !== 0) return;
        down = at(e); f.trail = [{ ...down, t: performance.now() }]; node.setPointerCapture(e.pointerId);
      };
      node.onpointermove = e => {
        if (!down) return;
        const p = at(e), now = performance.now();
        if (!mine) {
          if (Math.hypot(p.x - down.x, p.y - down.y) * S < 5) return;
          // Своя рука важнее чужой.
          if (f.remote) { f.remote = null; caption(f, ''); }
          if (f.state !== 'fall' && f.state !== 'drag') loosen(f, now);
          f.grab = f.points.reduce((best, q, i) => Math.hypot(q.x - down.x, q.y - down.y) < Math.hypot(f.points[best].x - down.x, f.points[best].y - down.y) ? i : best, 0);
          f.hand = { x: f.points[f.grab].x, y: f.points[f.grab].y, px: f.points[f.grab].x, py: f.points[f.grab].y };
          f.state = 'drag'; node.classList.add('held'); mine = true;
          f.toss = { g: Math.random().toString(36).slice(2, 10), n: 0, x: f.hand.x, y: f.hand.y, p: [], last: now, sent: now };
        }
        f.hand.x = p.x; f.hand.y = p.y;
        f.trail.push({ ...p, t: now }); while (f.trail.length > 2 && now - f.trail[0].t > 90) f.trail.shift();
        record(p, now);
        wake();
      };
      const record = (p, now, end) => {
        const t = f.toss;
        if (end || now - t.last >= 45) { t.p.push([Math.round(now - t.last), Math.round(p.x - t.x), Math.round(p.y - t.y)]); t.last = now; if (t.p.length > 90) t.p.shift(); }
        // Своего человечка показываем друзьям один раз, готовым броском; чужого ведём вживую.
        if (!end && (!f.id || now - t.sent < (t.n ? 1000 : 350))) return;
        if (onToss?.(f.id, { g: t.g, n: t.n, k: f.grab, p: t.p, ...(end ? { v: end } : {}) })) { t.n++; t.p = []; }
        t.sent = now;
      };
      const release = () => {
        if (!down) return; down = null;
        if (!mine) { if (f.state === 'stand') poke(f); return; }
        mine = false; node.classList.remove('held');
        if (f.state !== 'drag') return;
        const now = performance.now(), from = f.trail[0], to = f.trail.at(-1), span = Math.max(16, now - from.t) / 1000;
        const vx = clamp((to.x - from.x) / span * STEP, -MAX_SPEED, MAX_SPEED), vy = clamp((to.y - from.y) / span * STEP, -MAX_SPEED, MAX_SPEED);
        record(to, now, [Math.round(vx * 100) / 100, Math.round(vy * 100) / 100]);
        letGo(f, vx, vy, now);
      };
      node.onpointerup = node.onpointercancel = node.onlostpointercapture = release;
      window.addEventListener('blur', release);
      const menu = (x, y) => onMenu(f.id, x, y);
      node.oncontextmenu = e => { e.preventDefault(); menu(e.clientX, e.clientY); };
      node.onclick = e => { if (e.detail === 0) { const box = node.getBoundingClientRect(); menu(box.right, box.top); } };
    }

    // Попадание снежком: x, y — точка на экране, vx, vy — скорость снежка в пикселях экрана за кадр,
    // r — его радиус. Человечек, в которого попали, отлетает по ходу снежка.
    function hit(x, y, vx, vy, r) {
      const box = host.getBoundingClientRect();
      if (!box.width || !W) return false;
      const lx = (x - box.left) / S, ly = (y - box.top) / S, reach = r / S + 2.5, now = performance.now();
      if (lx < -reach || ly < -reach || lx > W + reach || ly > H + reach) return false;
      for (const f of folk.values()) {
        if (!f.image || f.state === 'drag') continue;
        const pts = pose(f, now);
        const near = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((lx - a.x) * dx + (ly - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(a.x + dx * t - lx, a.y + dy * t - ly); };
        const d = Math.min(near(pts[HEAD], pts[NECK]) - 3, near(pts[NECK], pts[HIPS]) - 3, near(pts[HIPS], pts[FOOT_L]) - 1, near(pts[HIPS], pts[FOOT_R]) - 1);
        if (d > reach) continue;
        if (f.state !== 'fall') loosen(f, now);
        if (f.remote) { f.remote = null; caption(f, ''); }
        // Скорость снежка — в шаги физики человечка (120 в секунду против 60 кадров), большой снежок бьёт сильнее.
        const power = clamp(r / 6, .6, 1.7), kx = clamp(vx / S / 2 * 1.6 * power, -MAX_SPEED, MAX_SPEED), ky = clamp(vy / S / 2 * power - 1.6 * power, -MAX_SPEED, MAX_SPEED);
        f.points.forEach(p => {
          const close = clamp(1.4 - Math.hypot(p.x - lx, p.y - ly) / 20, .55, 1.3);
          p.px = p.x - kx * close; p.py = p.y - ky * close;
        });
        f.state = 'fall'; f.since = now; f.calm = 0; f.watch = now + 6000;
        sound('thud', clamp(power * .6, .3, 1));
        wake();
        return true;
      }
      return false;
    }

    // Куда может лечь снег: макушка и плечи стоящих человечков, в пикселях экрана.
    // null — пейзаж сейчас не виден (другая вкладка), снег на человечках тогда просто ждёт.
    function tops() {
      const box = host.getBoundingClientRect();
      if (!box.width || !W) return null;
      const now = performance.now(), list = [];
      for (const f of folk.values()) {
        if (!f.image || f.state !== 'stand') continue;
        const pts = standing(f, now), neck = pts[NECK], x = Math.round(pts[HIPS].x), arm = f.slim ? 3 : 4;
        const headTop = Math.round(neck.y) - 8 + Math.max(0, Math.round(f.look.y));
        const shoulder = Math.round(neck.y);
        const put = (part, a, b, y) => list.push({ key: `${f.id}|${part}`, x0: box.left + (x + a) * S, x1: box.left + (x + b) * S, top: box.top + y * S });
        put('head', -4, 4, headTop);
        put('left', -4 - arm, -4, shoulder);
        put('right', 4, 4 + arm, shoulder);
      }
      return list;
    }

    return {
      hit,
      tops,
      // people: [{ id, name, label, skin, slim, me, join }]
      set(people) {
        measure();
        const alive = new Set(people.map(p => p.id));
        for (const [id, f] of folk) if (!alive.has(id)) { f.node.remove(); folk.delete(id); }
        people.forEach((p, i) => {
          let f = folk.get(p.id);
          if (!f) {
            const side = i % 2 ? -1 : 1, node = document.createElement('button');
            node.className = 'folk'; node.append(document.createElement('span')); host.appendChild(node);
            f = { id: p.id, node, x: Math.round((W || 300) * .52 + side * Math.ceil(i / 2) * Math.min(42, (W || 300) * .15)), state: 'stand', poked: -1e9, watch: 0, look: { x: 0, y: 0 }, thud: 0, hit: 0, hover: false, sky: null, remote: null, note: '' };
            folk.set(p.id, f); bind(f);
          }
          f.slim = p.slim; f.node.classList.toggle('me', !!p.me); f.node.classList.toggle('joinable', !!p.join);
          f.label = p.label; caption(f, f.note); f.node.setAttribute('aria-label', p.label);
          if (f.skin !== p.skin) { f.skin = p.skin; window.osySkin.load(p.skin).then(img => { if (f.skin === p.skin) { f.image = img; wake(); } }).catch(() => {}); }
        });
        wake();
      },
      // Пейзаж сменился: встаём на новую землю, а в тесном месте — поближе друг к другу.
      place() {
        measure();
        const span = world.span?.()?.map(x => x / S);
        let i = 0;
        for (const f of folk.values()) {
          f.sky = null;
          if (!span || f.state !== 'stand') continue;
          const step = Math.min(16, (span[1] - span[0]) / Math.max(1, folk.size - 1));
          if (f.x < span[0] || f.x > span[1]) f.x = Math.round(clamp(W * .52 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * step, span[0], span[1]));
          i++;
        }
        wake();
      },
      // Бросок, присланный другом. Данным чужого лаунчера не доверяем: всё проверяем и урезаем.
      toss(id, msg, note) {
        const f = folk.get(id), num = (v, max) => clamp(Number(v) || 0, -max, max);
        if (!f?.image || !msg || !/^\w{4,12}$/.test(msg.g || '') || !Array.isArray(msg.p) || (f.state === 'drag' && !f.remote)) return;
        const n = Math.round(num(msg.n, 9999)), now = performance.now();
        if (f.remote?.g !== msg.g) f.remote = { g: msg.g, n: -1, on: false, grab: clamp(Math.round(num(msg.k, 6)), 0, 6), q: [], t: 0, clock: 0, end: null, note };
        const r = f.remote;
        if (n <= r.n) return;
        r.n = n; r.touched = now; r.t = Math.max(r.t, r.clock);
        for (const item of msg.p.slice(0, 100)) {
          if (!Array.isArray(item)) continue;
          r.t += clamp(num(item[0], 1500), 1, 1500);
          r.q.push({ t: r.t, x: num(item[1], 3000), y: num(item[2], 3000) });
        }
        if (Array.isArray(msg.v)) r.end = [num(msg.v[0], MAX_SPEED), num(msg.v[1], MAX_SPEED)];
        wake();
      },
    };
  }
  window.osyFolk = { create };
})();
