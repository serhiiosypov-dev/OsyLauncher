// Зима в лаунчере: снег, который ложится на кнопки, и гирлянда под верхней панелью.
// Всё рисуется на одном холсте поверх окна. Холст не принимает нажатия, поэтому кнопки работают как обычно,
// а курсор лишь двигает снег: медленный — ловит снежинки в снежок, быстрый — сдувает их и счищает сугробы.
(() => {
  const cv = document.createElement('canvas');
  cv.className = 'winter';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = window.devicePixelRatio || 1; W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  };
  addEventListener('resize', () => { resize(); refreshSurfaces(); });
  resize();

  const on = { snow: false, garland: false };
  // Дождь или ясная погода во дворе на главной: новый снег не падает, а лежащий остаётся.
  let hushed = false;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- цвета под тему ----------
  let light = null, ink = '#fff', textColor = '#eceae4', sprites = [];
  function paint() {
    const isLight = document.documentElement.classList.contains('light-theme') || document.body.classList.contains('light-theme');
    const text = getComputedStyle(document.body).getPropertyValue('--text').trim() || '#eceae4';
    if (isLight === light && text === textColor) return;
    light = isLight; textColor = text;
    ink = '#ffffff';
    sprites = [1, 1.4, 1.9, 2.6, 3.3, 4.1].map(r => makeSprite(r));
  }
  // Снежинку рисуем один раз в маленький холст, потом только копируем: так сотня штук не грузит окно.
  function makeSprite(r) {
    const size = Math.ceil((r * 2 + 4) * dpr), c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'), m = size / 2;
    g.scale(dpr, dpr);
    const mid = m / dpr;
    if (light) { g.shadowColor = 'rgba(30,60,100,.85)'; g.shadowBlur = 2; }
    if (r < 2.4) {
      const grad = g.createRadialGradient(mid, mid, 0, mid, mid, r);
      grad.addColorStop(0, ink); grad.addColorStop(.65, ink); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(mid, mid, r, 0, Math.PI * 2); g.fill();
    } else {
      g.strokeStyle = ink; g.lineWidth = r > 3 ? 1.1 : .9; g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, cx = Math.cos(a), sy = Math.sin(a);
        g.beginPath(); g.moveTo(mid, mid); g.lineTo(mid + cx * r, mid + sy * r);
        const bx = mid + cx * r * .55, by = mid + sy * r * .55, k = r * .32;
        g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + .8) * k, by + Math.sin(a + .8) * k);
        g.moveTo(bx, by); g.lineTo(bx + Math.cos(a - .8) * k, by + Math.sin(a - .8) * k);
        g.stroke();
      }
    }
    return { c, half: mid, r };
  }

  // ---------- мышь ----------
  const mouse = { x: -99, y: -99, in: false, vx: 0, vy: 0, px: -99, py: -99, speed: 0 };
  addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; if (!mouse.in) { mouse.px = mouse.x; mouse.py = mouse.y; } mouse.in = true; }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.in = false; });
  addEventListener('blur', () => { mouse.in = false; });

  // ---------- поверхности: верхние края кнопок ----------
  const COL = 3, MAXH = 6;
  const piles = new WeakMap();
  let surfaces = [];
  const SKIP = '.windowbar, .menu, dialog, .game, .folk, .winter-skip';
  function refreshSurfaces() {
    if (!on.snow) { surfaces = []; return; }
    const next = [];
    for (const el of document.querySelectorAll('button, .chip')) {
      if (next.length > 90) break;
      if (el.closest(SKIP)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 24 || r.height < 16 || r.top < 50 || r.top > H - 8 || r.right < 0 || r.left > W) continue;
      // Кнопка должна быть видна сверху, а не спрятана под другой панелью или прокруткой.
      if (!solid(el)) continue;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 2);
      if (!hit || !(hit === el || el.contains(hit))) continue;
      let pile = piles.get(el);
      const n = Math.max(2, Math.floor((r.width - 2) / COL));
      if (!pile || pile.h.length !== n) {
        const h = new Float32Array(n);
        if (pile) for (let i = 0; i < n; i++) h[i] = pile.h[Math.min(pile.h.length - 1, Math.floor(i * pile.h.length / n))];
        pile = { el, h }; piles.set(el, pile);
      }
      pile.x0 = r.left + 1; pile.x1 = r.left + 1 + n * COL; pile.top = r.top;
      next.push(pile);
    }
    surfaces = next;
  }
  // Снег ложится только на кнопки, у которых есть фон: на текстовой ссылке он висел бы в воздухе.
  const solidCache = new WeakMap();
  function solid(el) {
    if (el.matches('.build')) return true;
    const key = el.className + '|' + (el.matches(':hover') ? 1 : 0);
    const hit = solidCache.get(el);
    if (hit && hit.key === key) return hit.value;
    const st = getComputedStyle(el), bg = st.backgroundColor;
    const value = !(bg === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(bg)) || st.boxShadow !== 'none' || st.backgroundImage !== 'none';
    solidCache.set(el, { key, value });
    return value;
  }
  let refreshTimer = 0;
  const softRefresh = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refreshSurfaces, 60); };
  addEventListener('scroll', softRefresh, { capture: true, passive: true });
  document.addEventListener('click', softRefresh, true);
  setInterval(refreshSurfaces, 450);

  const capAt = (pile, i) => (pile.max || MAXH) * Math.min(1, (i + .6) / (pile.ramp || 3), (pile.h.length - i - .4) / (pile.ramp || 3));

  // Снег на человечках: макушка и плечи, их даёт folk.js. Человечек упал или его схватили — снег с него осыпается.
  const bodyPiles = new Map();
  let bodies = [], allSurf = [];
  function updateBodies() {
    const list = on.snow ? window.osyFolkTops?.() : [];
    if (list === null || list === undefined) { bodies = []; return; }
    const seen = new Set(), next = [];
    for (const s of list) {
      seen.add(s.key);
      const n = Math.max(2, Math.floor((s.x1 - s.x0) / COL));
      let pile = bodyPiles.get(s.key);
      if (!pile || pile.h.length !== n) { pile = { h: new Float32Array(n), max: s.key.endsWith('|head') ? 4.5 : 3, ramp: s.key.endsWith('|head') ? 2 : 1.2 }; bodyPiles.set(s.key, pile); }
      pile.x0 = s.x0 + ((s.x1 - s.x0) - n * COL) / 2; pile.x1 = pile.x0 + n * COL; pile.top = s.top;
      next.push(pile);
    }
    for (const [key, pile] of bodyPiles) {
      if (seen.has(key)) continue;
      let total = 0; for (let i = 0; i < pile.h.length; i++) total += pile.h[i];
      if (on.snow && pile.x0 !== undefined) for (let k = 0; k < Math.min(16, total / 1.4); k++) spawn(rand(pile.x0, pile.x1), pile.top - rand(0, 3), { r: rand(.8, 1.8), vx: rand(-1.4, 1.4), vy: -rand(.2, 1.6), thrown: true });
      bodyPiles.delete(key);
    }
    bodies = next;
  }
  function addSnow(pile, x, amount) {
    const i = Math.max(0, Math.min(pile.h.length - 1, Math.floor((x - pile.x0) / COL)));
    for (let d = -1; d <= 1; d++) {
      const j = i + d; if (j < 0 || j >= pile.h.length) continue;
      pile.h[j] += amount * (d ? .35 : 1);
      const cap = capAt(pile, j);
      if (pile.h[j] > cap) {
        const extra = pile.h[j] - cap; pile.h[j] = cap;
        // Лишний снег съезжает с края кнопки и падает дальше.
        if (extra > .4 && Math.random() < .5) {
          const left = j < pile.h.length / 2;
          spawn(left ? pile.x0 - 1 : pile.x1 + 1, pile.top - 1, { r: 1, vx: left ? -.4 : .4, vy: .6 });
        }
      }
    }
  }
  function settle(pile) {
    const h = pile.h;
    for (let i = 0; i < h.length - 1; i++) {
      const d = h[i] - h[i + 1];
      if (Math.abs(d) > 1.4) { const m = (Math.abs(d) - 1.4) * .25 * Math.sign(d); h[i] -= m; h[i + 1] += m; }
    }
  }
  function heightAt(pile, x) {
    const i = Math.floor((x - pile.x0) / COL);
    return i >= 0 && i < pile.h.length ? pile.h[i] : 0;
  }
  // Звуки снега. Частые события (ловля, смахивание) звучат не чаще, чем раз в несколько кадров.
  const heard = {};
  const sound = (name, arg, gap = 0) => { const now = performance.now(); if (gap && now - (heard[name] || 0) < gap) return; heard[name] = now; window.osySound?.play(name, arg); };
  // Курсор, проведённый по сугробу, счищает его, и снег разлетается в сторону движения.
  function brush() {
    if (!mouse.in || mouse.speed < 1.2) return;
    for (const p of allSurf) {
      if (mouse.x < p.x0 - 6 || mouse.x > p.x1 + 6) continue;
      if (mouse.y < p.top - MAXH - 9 || mouse.y > p.top + 6) continue;
      const c = Math.floor((mouse.x - p.x0) / COL);
      let removed = 0;
      for (let j = c - 3; j <= c + 3; j++) if (j >= 0 && j < p.h.length && p.h[j] > 0) { removed += p.h[j]; p.h[j] = 0; }
      if (removed > 2) sound('swish', 0, 140);
      for (let k = 0; k < Math.min(14, removed / 1.3); k++) {
        spawn(mouse.x + rand(-8, 8), p.top - rand(1, 5), { r: rand(.8, 1.8), vx: mouse.vx * rand(.25, .6) + rand(-1, 1), vy: -rand(.8, 2.4) - Math.abs(mouse.vy) * .15, thrown: true });
      }
    }
  }
  // Нажатие на кнопку стряхивает с неё снег.
  document.addEventListener('pointerdown', e => {
    if (!on.snow) return;
    const el = e.target.closest?.('button, .chip'); const pile = el && piles.get(el);
    if (pile && pile.x0 !== undefined) {
      let total = 0; for (let i = 0; i < pile.h.length; i++) total += pile.h[i];
      if (total > 4) sound('shake');
      for (let k = 0; k < Math.min(30, total / 1.6); k++) spawn(rand(pile.x0, pile.x1), pile.top - rand(0, 4), { r: rand(.8, 1.9), vx: rand(-1.2, 1.2), vy: -rand(.3, 1.8), thrown: true });
      pile.h.fill(0);
    }
    if (e.button === 0 && !e.target.closest?.(BUSY)) startGather(e);
  }, true);

  // ---------- снежинки ----------
  const flakes = [];
  const goal = () => Math.round(Math.max(40, Math.min(150, W * H / 9000)) * (calm.matches ? .35 : 1));
  function spawn(x, y, o = {}) {
    const r = o.r ?? (Math.random() < .7 ? rand(.9, 2.2) : rand(2.6, 4.1));
    const sprite = sprites.reduce((best, s) => Math.abs(s.r - r) < Math.abs(best.r - r) ? s : best, sprites[0]);
    const f = { x, y, r, sprite, fall: .35 + r * .17 + rand(0, .2), vx: o.vx ?? 0, vy: o.vy ?? 0, ph: rand(0, 6.3), phs: rand(.01, .03), rot: rand(0, 6.3), vr: rand(-.02, .02), thrown: !!o.thrown, extra: !!o.thrown || o.r !== undefined };
    if (!f.vy) f.vy = f.fall;
    flakes.push(f);
    return f;
  }
  const reset = f => { f.x = rand(-20, W + 20); f.y = rand(-40, -6); f.vx = 0; f.vy = f.fall; f.thrown = false; };

  // ---------- снежок под курсором ----------
  // Медленный курсор сам ловит снежинки. С зажатой левой кнопкой снежок лепится быстрее и тянет снег к себе;
  // если отпустить кнопку на взмахе, снежок летит и сбивает человечков на главной.
  let caught = 0, lastCatch = 0, gathering = false;
  const ballR = () => Math.min(12, 2 + Math.sqrt(caught) * 1.15);
  const ballAt = () => gathering ? [mouse.x, mouse.y] : [mouse.x + 12, mouse.y + 16];
  // Там, где зажатая кнопка мыши уже что-то делает, снежок не лепим.
  const BUSY = 'button, a, input, select, textarea, label, summary, [contenteditable], .chip, .folk, .game, dialog, .menu, .stage, #skinBack, #skin3d, [draggable="true"], .set, .windowbar';
  const trail = [];
  addEventListener('pointermove', e => { if (!gathering) return; trail.push({ x: e.clientX, y: e.clientY, t: performance.now() }); while (trail.length > 2 && trail.at(-1).t - trail[0].t > 90) trail.shift(); }, { passive: true });
  function startGather(e) {
    gathering = true; mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true;
    trail.length = 0; trail.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    document.body.classList.add('snow-gather');
    kick();
  }
  function endGather() {
    if (!gathering) return;
    gathering = false; document.body.classList.remove('snow-gather');
    const a = trail[0], b = trail.at(-1), span = b && a ? Math.max(16, b.t - a.t) : 0;
    if (!span || performance.now() - b.t > 120 || caught < 3) return;
    const vx = (b.x - a.x) / span * 16.67, vy = (b.y - a.y) / span * 16.67, v = Math.hypot(vx, vy);
    if (v < 5) return;
    const k = Math.min(1, 38 / v);
    balls.push({ x: b.x, y: b.y, vx: vx * k, vy: vy * k, r: ballR() });
    sound('throw');
    caught = 0;
  }
  addEventListener('pointerup', endGather, true);
  addEventListener('pointercancel', endGather, true);
  addEventListener('blur', endGather);

  // ---------- летящие снежки ----------
  const balls = [];
  function splash(x, y, vx, vy, r) {
    for (let k = 0; k < Math.min(34, r * 3.2); k++) {
      const a = rand(0, Math.PI * 2), s = rand(.6, 3.2);
      spawn(x, y, { r: rand(.8, 2.1), vx: Math.cos(a) * s - vx * .15, vy: Math.sin(a) * s - Math.abs(vy) * .1 - 1, thrown: true });
    }
  }
  function flyBalls(dt) {
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      let gone = false;
      // Быстрый снежок проверяем по частям пути, чтобы он не пролетал сквозь человечка.
      const parts = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 6));
      for (let s = 0; s < parts && !gone; s++) {
        const prevY = b.y;
        b.vy += .32 * dt / parts; b.x += b.vx * dt / parts; b.y += b.vy * dt / parts;
        if (window.osyYardHit?.(b.x, b.y, b.vx, b.vy, b.r) || window.osyFolkHit?.(b.x, b.y, b.vx, b.vy, b.r)) { splash(b.x, b.y, b.vx, b.vy, b.r); sound('splat', 1); gone = true; break; }
        if (b.vy > 0) for (const p of allSurf) {
          if (b.x < p.x0 || b.x > p.x1) continue;
          const sy = p.top - heightAt(p, b.x);
          if (prevY + b.r <= sy && b.y + b.r >= sy) { addSnow(p, b.x, 2.5); splash(b.x, sy - 2, b.vx * .3, -2, b.r * .7); sound('splat', .5); gone = true; break; }
        }
        if (b.y > H + 20 || b.x < -40 || b.x > W + 40) { if (b.y > H + 20) splash(b.x, H - 2, 0, -3, b.r * .6); gone = true; }
      }
      if (gone) { balls.splice(i, 1); continue; }
      drawSnowball(b.x, b.y, b.r);
    }
  }
  function drawSnowball(x, y, r) {
    const g = ctx.createRadialGradient(x - r * .35, y - r * .35, r * .1, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, light ? '#a9c3de' : '#cfe0f0');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    if (light) { ctx.strokeStyle = 'rgba(60,90,130,.5)'; ctx.lineWidth = 1; ctx.stroke(); }
  }

  // ---------- гирлянда ----------
  const COLORS = ['#ff5a4f', '#ffc83d', '#5fd36a', '#4cc3ff', '#c77dff'];
  let bulbs = [], barY = 46, wireW = 0;
  function buildGarland() {
    const bar = document.querySelector('.windowbar');
    barY = bar ? bar.getBoundingClientRect().bottom : 46;
    wireW = W;
    const span = 150, spans = Math.max(2, Math.round(W / span)), step = W / spans;
    bulbs = [];
    let i = 0;
    for (let s = 0; s < spans; s++) {
      const x0 = s * step, x1 = x0 + step;
      for (const t of [.18, .39, .61, .82]) {
        const x = x0 + (x1 - x0) * t, sag = 10 * 4 * t * (1 - t);
        bulbs.push({ x, y: barY - 2 + sag, color: COLORS[i % COLORS.length], a: 0, va: 0, ph: rand(0, 6.3), idx: i++ });
      }
    }
  }
  function wirePath() {
    const spans = Math.max(2, Math.round(W / 150)), step = W / spans;
    ctx.beginPath();
    for (let s = 0; s < spans; s++) {
      const x0 = s * step, x1 = x0 + step;
      ctx.moveTo(x0, barY - 2);
      ctx.quadraticCurveTo((x0 + x1) / 2, barY - 2 + 20, x1, barY - 2);
    }
  }
  function lit(b, t) {
    if (calm.matches) return .85;
    const mode = Math.floor(t / 7000) % 4, s = t / 1000;
    if (mode === 0) return .7 + .3 * Math.sin(s * 2 + b.idx * .5);
    if (mode === 1) return ((b.idx - Math.floor(s * 7)) % 5 + 5) % 5 < 2 ? 1 : .18;
    if (mode === 2) return (Math.floor(s * 1.6) + b.idx) % 2 ? 1 : .2;
    return Math.max(.15, Math.sin(s * 3.1 + b.ph * 3) * Math.sin(s * 1.3 + b.ph));
  }
  function drawGarland(t, dt) {
    if (wireW !== W) buildGarland();
    ctx.save();
    ctx.lineWidth = 1.5; ctx.strokeStyle = light ? '#2f4d31' : '#1c331d';
    wirePath(); ctx.stroke();
    for (const b of bulbs) {
      // Лампочки качаются, если провести рядом курсором.
      if (mouse.in) {
        const dx = mouse.x - b.x, dy = mouse.y - (b.y + 6);
        if (dx * dx + dy * dy < 320 && mouse.speed > .5) b.va += -mouse.vx * .012;
      }
      b.va += -b.a * .03 * dt; b.va *= Math.pow(.95, dt); b.a += b.va * dt;
      b.a = Math.max(-1, Math.min(1, b.a));
      const k = lit(b, t);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      if (k > .3) {
        ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
        const g = ctx.createRadialGradient(0, 9, 0, 0, 9, 19);
        g.addColorStop(0, hexA(b.color, (light ? .35 : .55) * k)); g.addColorStop(1, hexA(b.color, 0));
        ctx.fillStyle = g; ctx.fillRect(-19, -10, 38, 38);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.fillStyle = light ? '#3a3f45' : '#2a2d31';
      ctx.fillRect(-3, 0, 6, 4);
      ctx.fillStyle = mix(b.color, k);
      ctx.fillRect(-4, 4, 8, 9); ctx.fillRect(-3, 13, 6, 2);
      ctx.fillStyle = `rgba(255,255,255,${.25 + .45 * k})`;
      ctx.fillRect(-3, 5, 2, 3);
      ctx.restore();
    }
    ctx.restore();
  }
  const hexA = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a.toFixed(3)})`;
  const mix = (hex, k) => {
    const v = i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (.38 + .62 * k));
    return `rgb(${v(1)},${v(3)},${v(5)})`;
  };

  // ---------- кадр ----------
  let raf = 0, last = 0;
  function frame(t) {
    raf = 0;
    // Окно не в фокусе — снег и гирлянда рисуются 10 раз в секунду, шаг побольше.
    const focused = document.hasFocus();
    if (!focused && last && t - last < 100) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(focused ? 3 : 6, last ? (t - last) / 16.67 : 1); last = t;
    paint();
    mouse.vx = mouse.x - mouse.px; mouse.vy = mouse.y - mouse.py; mouse.px = mouse.x; mouse.py = mouse.y;
    mouse.speed = mouse.speed * .7 + Math.hypot(mouse.vx, mouse.vy) / dt * .3;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    updateBodies();
    allSurf = bodies.length ? surfaces.concat(bodies) : surfaces;
    if (on.snow || flakes.length || balls.length) stepSnow(t, dt);
    if (on.garland) drawGarland(t, dt);
    if (on.snow || on.garland || flakes.length || balls.length) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  function stepSnow(t, dt) {
    const want = on.snow && !hushed ? goal() : 0;
    let base = 0;
    for (const f of flakes) if (!f.extra) base++;
    while (on.snow && !hushed && base < want) { const f = spawn(rand(-20, W + 20), rand(-H, -6)); f.extra = false; base++; }
    if (on.snow) brush();
    const wind = Math.sin(t / 4300) * .25 + Math.sin(t / 1700) * .08;
    const slow = gathering || (mouse.in && mouse.speed < 7), br = ballR();
    const [bx, by] = ballAt();
    if (gathering) caught = Math.min(400, caught + .07 * dt), lastCatch = t;
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      const prevY = f.y;
      f.ph += f.phs * dt; f.rot += f.vr * dt;
      if (f.thrown) { f.vy += .12 * dt; f.vx *= Math.pow(.97, dt); if (f.vy >= f.fall) { f.vy = f.fall; f.thrown = false; } }
      else { f.vx *= Math.pow(.97, dt); f.vy += (f.fall - f.vy) * .05 * dt; }
      f.x += (f.vx + (f.thrown ? 0 : Math.sin(f.ph) * .3 * (f.r / 2.5) + wind)) * dt;
      f.y += f.vy * dt;

      if (on.snow && mouse.in) {
        const dx = f.x - bx, dy = f.y - by, d2 = dx * dx + dy * dy;
        if (gathering && d2 < 8100) { const d = Math.sqrt(d2) || 1; f.vx -= dx / d * .18 * dt; f.vy -= dy / d * .12 * dt; }
        if (slow && (!f.thrown || gathering) && d2 < (br + f.r + (gathering ? 7 : 3)) ** 2) {
          caught = Math.min(400, caught + 1); lastCatch = t;
          sound(gathering ? 'pack' : 'catch', Math.min(1, caught / 120), gathering ? 160 : 90);
          flakes.splice(i, 1); continue;
        }
        const mx = f.x - mouse.x, my = f.y - mouse.y, m2 = mx * mx + my * my;
        if (!slow && m2 < 1600) {
          const k = 1 - Math.sqrt(m2) / 40;
          f.vx += mouse.vx * .09 * k; f.vy += mouse.vy * .06 * k;
          if (f.vy < 0) f.thrown = true;
        }
      }

      let landed = false;
      if (on.snow && f.vy > 0) {
        for (const p of allSurf) {
          if (f.x < p.x0 || f.x > p.x1) continue;
          const sy = p.top - heightAt(p, f.x);
          if (prevY <= sy && f.y >= sy) { addSnow(p, f.x, (.35 + f.r * .22) * (p.max ? 2.2 : 1)); landed = true; break; }
        }
      }
      if (landed || f.y > H + 10 || f.x < -60 || f.x > W + 60) {
        if (f.extra || !on.snow || flakes.length > want + 60) flakes.splice(i, 1); else reset(f);
        continue;
      }
      const s = f.sprite;
      if (f.r >= 2.4) {
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
        ctx.drawImage(s.c, -s.half, -s.half, s.half * 2, s.half * 2);
        ctx.restore();
      } else ctx.drawImage(s.c, f.x - s.half, f.y - s.half, s.half * 2, s.half * 2);
    }
    drawPiles(dt);
    flyBalls(dt);
    drawBall(t, dt);
  }
  function drawPiles(dt) {
    ctx.fillStyle = ink;
    if (light) { ctx.strokeStyle = 'rgba(60,90,130,.6)'; ctx.lineWidth = 1; }
    for (const p of allSurf) {
      let any = false;
      for (let i = 0; i < p.h.length; i++) {
        if (!on.snow) p.h[i] = Math.max(0, p.h[i] - .06 * dt);
        if (p.h[i] > .05) any = true;
      }
      if (!any) continue;
      settle(p);
      ctx.beginPath();
      ctx.moveTo(p.x0, p.top + .5);
      for (let i = 0; i < p.h.length; i++) ctx.lineTo(p.x0 + i * COL + COL / 2, p.top + .5 - p.h[i]);
      ctx.lineTo(p.x1, p.top + .5);
      ctx.closePath();
      ctx.fill();
      if (light) ctx.stroke();
    }
  }
  function drawBall(t, dt) {
    if (caught <= 0) return;
    if (t - lastCatch > 5000) caught = Math.max(0, caught - .04 * dt);
    if (!mouse.in || caught < .5) return;
    const r = ballR(), [x, y] = ballAt();
    drawSnowball(x, y, r);
    if (caught >= 5) {
      ctx.font = '600 11px Bahnschrift, "Segoe UI", sans-serif';
      ctx.fillStyle = textColor; ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.floor(caught)), x + r + 4, y);
    }
  }

  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function set(next) {
    on.snow = !!next.snow; on.garland = !!next.garland; document.body.classList.toggle('garland-on', on.garland);
    cv.hidden = !on.snow && !on.garland && !flakes.length;
    if (!on.snow) { caught = 0; balls.length = 0; endGather(); }
    refreshSurfaces();
    paint();
    if (on.snow || on.garland) { cv.hidden = false; kick(); }
  }
  // Масштаб интерфейса меняет высоту верхней панели: перестраиваем гирлянду.
  new ResizeObserver(() => { wireW = 0; }).observe(document.querySelector('.windowbar') || document.body);
  const stats = () => ({ flakes: flakes.length, surfaces: surfaces.length, snowy: surfaces.filter(p => p.h.some(v => v > .5)).length, bodies: bodies.length, snowyBodies: bodies.filter(p => p.h.some(v => v > .5)).length, caught: Math.floor(caught), balls: balls.length, gathering, running: !!raf });
  window.osyWinter = { set, stats, hush(v) { hushed = !!v; } };
})();
