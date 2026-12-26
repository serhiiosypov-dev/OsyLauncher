(() => {
  const { clamp, rand, pick, ease, spring, blink, sparks, part, icon, pixels, box: bar, pen, bubble, dusk, warm, shadow, pill, stroke, flame } = window.osyArt;
  const MINI = window.osyMini, { ACTS } = window.osyActs, MOODS = MINI.MOODS;
  const STEP = 1 / 120, GRAVITY = 640 * STEP * STEP, MAX_SPEED = 8.5;
  const TALL = 41, MID = 20, HALF = 17, CLIMB = 62;
  const GRIP = [[0, -13], [0, 6], [0, 13], [-13, 12], [13, 12], [-5, 19], [5, 19]];
  const BALLS = [[-5, -12, 8], [5, -12, 8], [-5, -1, 8], [5, -1, 8], [-3, 14, 6], [3, 14, 6]], HULL = [[0, -9], [0, 12]], INERTIA = 170;
  const t = (text, vars) => window.osyT ? window.osyT(text, vars) : text;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const SIT_AFTER = 150, SLEEP_AFTER = 210;
  let active = performance.now();
  for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(type, () => { active = performance.now(); }, { passive: true, capture: true });
  const saved = () => { try { return JSON.parse(localStorage.getItem('osy-prefs') || '{}'); } catch { return {}; } };
  const HOBBIES = ['fire', 'fish', 'tree', 'think'];
  const HOBBY = (() => { try { const own = saved().hobby; if (own === 'none') return null; if (HOBBIES.includes(own)) return own; const n = Number(localStorage.getItem('osy-folk-hobby')) || 0; localStorage.setItem('osy-folk-hobby', String(n + 1)); return HOBBIES[n % HOBBIES.length]; } catch { return 'fire'; } })();
  const POOLS = {
    water: { deep: '#2a5fc0', top: '#3f86e8', light: '#a9dcff', rim: '#7d8797', drops: ['#a9dcff', '#5aa6f2', '#ffffff'] },
    lava: { deep: '#c2371a', top: '#f2691f', light: '#ffd95a', rim: '#4a2030', drops: ['#ffd95a', '#ff8a2a', '#e0401a'], glow: '255,130,50' },
    void: { deep: '#0d0818', top: '#2a1d48', light: '#c99bf5', rim: '#a9a672', drops: ['#c99bf5', '#7f5bb8', '#ffffff'], glow: '190,130,255' },
  };
  const PETS = new Set(['cat', 'dog', 'chicken', 'chick', 'cow', 'pig', 'sheep', 'rabbit', 'fox', 'wolf', 'horse', 'goat', 'camel', 'llama', 'panda', 'turtle', 'armadillo', 'axolotl', 'frog', 'mooshroom', 'strider', 'penguin', 'donkey', 'duck', 'capybara']);
  const PARTS = ['head', 'chest', 'armN', 'armF', 'legN', 'legF'];
  const limb = () => ({ x: 0, y: 0, r: 0 });
  const mixPose = (a, b, k) => { b.spin = wrap(a.spin || 0) * (1 - k) + (b.spin || 0) * k; for (const n of ['up', 'lean', 'crouch', 'sit', 'lie']) b[n] = a[n] + (b[n] - a[n]) * k; for (const n of PARTS) for (const q of ['x', 'y', 'r']) b[n][q] = (a[n][q] || 0) + ((b[n][q] || 0) - (a[n][q] || 0)) * k; return b; };

  function create(host, world, { onMenu, onToss, onHit, spot, roam = true, at: home = .52, hobby: mine = HOBBY, plain = false } = {}) {
    const canvas = document.createElement('canvas'), A = world.art;
    canvas.className = 'folk-canvas'; canvas.setAttribute('aria-hidden', 'true');
    host.prepend(canvas);
    const ctx = canvas.getContext('2d'), folk = new Map(), cursor = { x: 0, y: 0, seen: false }, fx = sparks(620);
    const calmly = window.matchMedia('(prefers-reduced-motion: reduce)');
    let W = 0, H = 0, S = 3, frame = 0, last = 0, spare = 0, busy = false, lively = false, calm = false, painted = 0;
    const falling = [], flying = [];
    let cracked = 0, settled = false;
    const ground = x => A.ground(clamp(x, 1, W - 1));
    const box = () => host.getBoundingClientRect();
    const at = e => { const b = box(); return { x: (e.clientX - b.left) / S, y: (e.clientY - b.top) / S }; };
    const sound = (name, arg) => { if (document.hasFocus()) window.osySound?.play(name, arg); };
    const night = () => world.sky?.()?.phase === 'night', weather = () => spot?.('weather') || 'clear';
    const zoo = () => spot?.('zoo') || null;
    let lit = []; A.lights = () => lit;
    let herd = [], herdAt = 0;
    const beasts = now => { if (now - herdAt > 120) { herdAt = now; herd = zoo()?.list?.() || []; } return herd; };
    const bounds = () => { const span = A.span(); return [Math.max(HALF + 3, (span?.[0] ?? 0) + 6), Math.min(W - HALF - 3, (span?.[1] ?? W) - 6)]; };
    const busyWith = f => f.state === 'stand' && !f.walk && !f.leap ? f.act : null;

    const say = (f, name, ms = 1500, kind = 'say') => { f.say = { name, t0: performance.now(), ms, kind }; wake(); };
    const feel = (f, name, ms = 1800) => { f.mood = { name, until: performance.now() + ms }; wake(); };
    const hop = (f, high = 7, ms = 320) => { f.jolt = { t0: performance.now(), high, ms }; };
    const get = id => folk.get(id);
    const E = {
      MOODS, fx, say, get, ground, night, sound, colors: x => A.colors(clamp(x, 2, W - 2)),
      mouth: f => f.out?.mouth || [f.x + f.dir * 5, f.y - 18], hand: (f, name) => f.out?.[name] || [f.x + f.dir * 12, f.y - 8],
      event(name, f) {
        zoo()?.event?.(name, f.x);
        for (const o of folk.values()) if (o !== f && free(o) && Math.abs(o.x - f.x) < 110) { if (name === 'dance' && Math.random() < .3) { face(o, f.x); begin(o, Math.random() < .5 ? 'dance' : 'watch', performance.now(), { ms: rand(2600, 4200) }); } else if (name === 'sneeze' && Math.abs(o.x - f.x) < 60) { hop(o, 6); feel(o, 'wow', 1200); } }
      },
      gift(f) { const o = near(f, 90); if (o && meet(f, o, 'give', performance.now())) return; f.bloom = performance.now() + 60000; feel(f, 'happy', 2500); },
      splash(s, k = 1) { const P = POOLS[s.pool] || POOLS.water, y = ground(s.cx); for (let i = 0; i < 5 + k * 9; i++) fx.add({ x: s.cx + rand(-7, 7), y, vx: rand(-26, 26) * k, vy: -rand(20, 74) * Math.sqrt(k), grav: 210, life: rand(.4, .8), color: pick(P.drops), size: Math.random() < .3 ? 2 : 1 }); },
      throwSnow(f, o) { sound('throw'); launch('snowball', f, o.x, { hit: o.id, y1: () => (get(o.id)?.y ?? f.y) - 27, high: 14 }); },
      toss(f, what, to) { launch(what, f, to, { rest: 5000, high: 34 }); },
    };
    function launch(what, f, x1, more) { const [x0, y0] = E.hand(f, 'armN'); flying.push({ what, x0, y0: Math.min(y0, f.y - 12), x1: clamp(x1, 4, W - 4), t: 0, dur: clamp(Math.abs(x1 - x0) / 190, .32, .9), spin: rand(9, 15), ...more }); wake(); }
    function fly(dt, now) {
      for (let i = flying.length - 1; i >= 0; i--) {
        const o = flying[i]; o.t += dt; const k = o.t / o.dur;
        if (k < 1) continue;
        if (o.hit !== undefined) {
          flying.splice(i, 1); const f = get(o.hit); fx.burst(o.x1, o.y1(), ['#ffffff', '#d5e8f7', '#a9cdee'], 14, 60, .7, 170); sound('splat', .6);
          if (f && f.state === 'stand') { f.snowy = now + 1500; f.bounce.kick(-5); f.tilt.kick(-5); feel(f, 'pain', 500); const a = f.act; if (a?.kind === 'snow') a.hitAt = now; }
        } else if (o.t > o.dur + o.rest / 1000 || (o.taken && o.taken())) flying.splice(i, 1);
      }
    }
    function drawFlying() {
      const p = pen(ctx);
      for (const o of flying) { const k = Math.min(1, o.t / o.dur), y1 = o.y1 ? o.y1() : ground(o.x1) - 3, img = MINI.thing(o.what); p.put(img, o.x0 + (o.x1 - o.x0) * k, o.y0 + (y1 - o.y0) * k - Math.sin(k * Math.PI) * o.high, k < 1 ? o.t * o.spin : 0); }
    }

    function begin(f, kind, now, { ms, ...more } = {}) {
      const act = ACTS[kind]; if (!act) return;
      f.from = f.shown && { p: f.shown, t0: now, ms: act.sits || act.flat ? 320 : 170 };
      f.act = { kind, t0: now, until: now + (ms ?? rand(...act.ms)), sits: !!act.sits, seed: Math.floor(Math.random() * 99), was: -1, ...more }; f.walk = null;
      act.start?.(f, f.act); wake();
    }
    function stop(f, now, why) {
      const a = f.act; if (!a) return;
      f.from = f.shown && { p: f.shown, t0: now, ms: a.sits || f.shown.lie ? 300 : 170 }; f.act = null; f.date = null;
      const L = f.life; L.next = now + (why === 'reset' ? 500 : rand(700, 2600)); if (a.hobby) L.back = why === 'poke' ? now + 30000 : why === 'break' ? now + rand(13000, 24000) : 0;
      const o = a.with !== undefined && get(a.with); if (o?.act?.with === f.id && why) stop(o, now);
      wake();
    }
    function finish(f, now) {
      const a = f.act, o = a.with !== undefined && get(a.with), next = { talk: ['five', 'dance', 'laugh', 'wave', 'rps', 'hug', 'salute'], five: ['dance', 'talk', 'rps'], rps: ['rps', 'five', 'laugh'], hug: ['wave', 'talk'], snow: ['snow'] }[a.kind];
      stop(f, now);
      if (!a.first || !o || !next || Math.random() > (a.kind === 'snow' ? .6 : .55) || !free(o, true) || (a.round || 0) > 2) return;
      const kind = pick(next), more = { round: (a.round || 0) + 1 };
      if (kind === 'five' && Math.abs(o.x - f.x) > 40) { meet(f, o, 'five', now); return; }
      if (o.act) stop(o, now);
      if (kind === 'snow') { begin(o, 'snow', now, { with: f.id, first: true, ...more }); begin(f, 'watch', now, { ms: 1900 }); f.mood = null; }
      else if (ACTS[kind]) { const ms = kind === 'dance' ? rand(4200, 6500) : undefined; begin(f, kind, now, { with: o.id, first: true, ms, ...more }); begin(o, kind, now, { with: f.id, first: false, ms, ...more }); }
    }
    const free = (f, soft) => !!f?.image && f.state === 'stand' && !f.leap && !f.walk && !f.leaving && !f.remote && f.rest < .05 && !f.date && (soft || !f.act || (['look', 'think', 'whistle', 'yawn', 'stretch', 'tap', 'dust', 'gum'].includes(f.act.kind) && !f.act.hobby));
    const near = (f, reach) => [...folk.values()].filter(o => o !== f && free(o) && Math.abs(o.x - f.x) < reach).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
    const face = (f, x) => { if (Math.abs(x - f.x) > 3) f.dir = Math.sign(x - f.x); };
    function meet(f, o, kind, now) {
      const gap = kind === 'snow' ? rand(86, 122) : kind === 'hug' ? 27 : kind === 'five' || kind === 'give' ? 37 : 42, [lo, hi] = bounds(), side = Math.sign(f.x - o.x) || 1;
      const to = [o.x + side * gap, o.x - side * gap].find(x => x >= lo && x <= hi && Math.abs(ground(x) - ground(o.x)) < (kind === 'snow' ? 60 : 4) && even(x) && way(f.x, x) && !crowded(f, x, 26, o) && !gaps().some(s => Math.abs(s.x - x) < s.r + 4)); if (to === undefined) return false;
      if (o.act) stop(o, now); if (f.act) stop(f, now);
      f.date = o.date = { until: now + 12000 }; face(o, f.x);
      go(f, to, now, ok => {
        const t1 = performance.now(); f.date = null; if (get(o.id) !== o) return; o.date = null;
        if (!ok || !free(o)) return;
        face(f, o.x); face(o, f.x);
        if (kind === 'give') { begin(f, 'wave', t1, { ms: 1500 }); f.mood = null; feel(f, 'shy', 3000); o.bloom = t1 + 60000; feel(o, 'love', 3200); say(o, 'heart', 1800); fx.hearts(o.x, o.y - 42, 4); return; }
        const ms = rand(...ACTS[kind].ms); begin(f, kind, t1, { with: o.id, first: true, ms }); begin(o, kind === 'snow' ? 'watch' : kind, t1, { with: f.id, first: false, ms: kind === 'snow' ? 1500 : ms });
      }, { run: Math.abs(to - f.x) > 120 });
      return true;
    }

    const gaps = () => { const out = []; for (const f of folk.values()) if (f.site) out.push(f.site.kind === 'fish' ? { x: f.site.cx, r: 21 } : { x: f.site.x, r: 13 }); return out; };
    const even = x => Math.abs(ground(x - 9) - ground(x)) < 3 && Math.abs(ground(x + 9) - ground(x)) < 3;
    const crowded = (f, x, wide = 34, but) => [...folk.values()].some(o => o !== f && o !== but && !o.leaving && Math.abs((o.walk?.to ?? o.x) - x) < wide);
    function room(f, x) {
      const [lo, hi] = bounds(), hot = gaps(), bad = v => crowded(f, v) || !even(v) || hot.some(s => Math.abs(v - s.x) < s.r + 5);
      x = clamp(x, lo, hi);
      for (let d = 0; d < 140; d += 5) for (const v of d ? [x + d, x - d] : [x]) if (v >= lo && v <= hi && !bad(v)) return v;
      return x;
    }
    function go(f, to, now, then, more = {}) {
      if (Math.abs(to - f.x) < 2) { f.walk = null; return then?.(true); }
      f.walk = { to, then, t0: now, ...more }; wake();
    }
    const arrive = (f, ok) => { const w = f.walk; f.walk = null; w?.then?.(ok); };
    function jump(f, to, { high = 0, fall = false } = {}) {
      const y1 = ground(to), rise = f.y - y1, top = fall ? 0 : Math.max(7, Math.abs(rise) * .5 + 9, high);
      if (f.shown) f.from = { p: f.shown, t0: performance.now(), ms: 110 };
      f.leap = { x0: f.x, y0: f.y, x1: to, y1, rise, fall, high: top, t: fall ? 0 : -.1, dur: fall ? clamp(Math.sqrt(Math.max(4, -rise) / 320), .12, .6) : .29 + top * .008 + Math.max(0, -rise) * .002 };
      if (rise > 34 || (fall && rise < -14)) feel(f, fall ? 'wow' : 'effort', 700);
      wake();
    }
    function move(f, dt, now) {
      const l = f.leap;
      if (l) {
        l.t += dt; busy = true; if (l.t < 0) return;
        const k = Math.min(1, l.t / l.dur);
        f.x = l.x0 + (l.x1 - l.x0) * k; f.y = l.fall ? l.y0 + (l.y1 - l.y0) * k * k : l.y0 + (l.y1 - l.y0) * k - l.high * 4 * k * (1 - k);
        if (k < 1) return;
        f.leap = null; f.y = ground(f.x); f.phase = 0; f.bounce.kick(-4.5 - Math.min(5, Math.max(l.high, -l.rise) * .09)); f.nod.kick(46); fx.dust(f.x, f.y, l.high > 12 || l.rise < -14 ? 5 : 3);
        return;
      }
      const drop = ground(f.x) - f.y;
      if (drop > 40) { loosen(f, now); return; }
      if (Math.abs(drop) > 3) return jump(f, f.x, { fall: drop > 0 });
      f.y += drop;
      const w = f.walk;
      if (!w) { const part = f.phase % 1; if (part > .02) { f.phase = part + dt * 3.4 >= 1 ? 0 : f.phase + dt * 3.4; busy = true; } return; }
      busy = true;
      const d = w.to - f.x, dir = Math.sign(d);
      if (Math.abs(d) < 1.2 || now - w.t0 > 25000) return arrive(f, Math.abs(d) < 6);
      if (f.dir !== dir) { f.dir = dir; f.turned = now; }
      if (now - f.turned < 120) return;
      const nx = f.x + dir * Math.min(Math.abs(d), (w.run ? 82 : 32) * dt);
      const gap = gaps().find(s => Math.abs(nx - s.x) < s.r && (s.x - f.x) * dir > 0 && (w.to - s.x) * dir > 4);
      if (gap) return jump(f, clamp(gap.x + dir * (gap.r + 4), -20, W + 20), { high: 17 });
      const rise = f.y - ground(nx + dir * 7), inside = nx > 6 && nx < W - 6;
      if (inside && rise > CLIMB) { feel(f, 'worry', 1200); return arrive(f, false); }
      if (inside && Math.abs(rise) > 3 && !(Math.abs(d) < 9 && Math.abs(ground(w.to) - f.y) < 3)) { const land = nx + dir * 12; return jump(f, (w.to - land) * dir < 0 && Math.abs(ground(w.to) - ground(land)) < 3 ? w.to : land); }
      const was = Math.floor(f.phase); f.x = nx; f.phase += dt * (w.run ? 4.4 : 2.9);
      if (Math.floor(f.phase) !== was) { f.nod.kick(w.run ? 34 : 20); if (w.run) fx.dust(f.x - dir * 6, f.y, 2, -dir); }
    }

    const pool = () => { const b = world.sky?.()?.biome; return b === 'nether' ? 'lava' : b === 'end' ? 'void' : 'water'; };
    const treeAt = () => { const s = spot?.('tree'); return s ? (s.x - box().left) / S : null; };
    const level = (x, y) => Math.abs(ground(x) - y) < 1.5;
    const way = (x0, x1) => { const d = Math.sign(x1 - x0) * 6; for (let x = x0; (x1 - x) * d > 0; x += d) if (ground(x) - ground(x + d) > CLIMB) return false; return true; };
    function place(f, kind, x0) {
      const [lo, hi] = bounds(), tx = treeAt(), reach = kind === 'fish' ? 43 : 28, wide = kind === 'fish' ? 20 : 9, look = strict => {
        for (let d = 0; d <= W; d += 4) for (const sx of d ? [x0 + d, x0 - d] : [x0]) {
          if (sx < lo || sx > hi) continue;
          for (const dir of sx > W / 2 ? [-1, 1] : [1, -1]) {
            const cx = sx + dir * reach, y = ground(cx); if (cx - wide < 3 || cx + wide > W - 3 || cx < lo - 8 || cx > hi + 8) continue;
            if (strict && tx != null && (Math.abs(cx - tx) < wide + 24 || Math.abs(sx - tx) < 26)) continue;
            if (strict && [...folk.values()].some(o => o !== f && !o.leaving && (Math.abs((o.walk?.to ?? o.x) - cx) < wide + 18 || Math.abs((o.walk?.to ?? o.x) - sx) < 30))) continue;
            if (![-wide, -wide / 2, 0, wide / 2, wide].every(k => level(cx + k, y)) || ![-4, 0, 4].every(k => level(sx + k, y)) || !way(f.x, sx)) continue;
            return { kind, sx, cx, x: cx, dir, caught: 0, pool: pool() };
          }
        }
        return null;
      };
      const dir = x0 > W / 2 ? -1 : 1; return look(true) || look(false) || { kind, sx: x0, cx: x0 + dir * reach, x: x0 + dir * reach, dir, caught: 0, pool: pool() };
    }
    function hobby(f, now) {
      const L = f.life, [lo, hi] = bounds(), start = (kind, more) => begin(f, kind, performance.now(), { ms: Infinity, hobby: true, ...more });
      L.tired = 0;
      if (L.hobby === 'think') return start('think');
      if (L.hobby === 'tree') {
        const tx = treeAt(); if (tx === null) return begin(f, 'think', now, { ms: 9000 });
        if (!way(f.x, tx)) return begin(f, 'think', now, { ms: 9000 });
        return go(f, clamp(tx + (f.x < tx ? -33 : 33), lo, hi), now, () => { if (Math.abs(f.x - tx) > 60) return; face(f, tx); start('tree'); });
      }
      if (f.site?.kind !== L.hobby) f.site = place(f, L.hobby, f.x);
      const s = f.site; return go(f, s.sx, now, () => { if (Math.abs(f.x - s.sx) > 5) { f.site = null; L.back = performance.now() + 6000; return; } f.dir = s.dir; start(L.hobby); });
    }
    function join(f, now) {
      const o = [...folk.values()].find(q => q !== f && q.site && busyWith(q)?.kind === q.site.kind && !q.site.shared); if (!o) return false;
      const s = o.site, step = s.kind === 'fish' ? 43 : 28, y = ground(s.x), [lo, hi] = bounds();
      const seat = [[step, -1], [-step - 38, 1], [step + 38, -1]].map(([d, dir]) => ({ x: s.x + d * s.dir, dir: dir * s.dir })).slice(0, s.kind === 'fish' ? 1 : 3).find(q => q.x > lo && q.x < hi && level(q.x, y) && ![...folk.values()].some(p => p !== f && Math.abs((p.walk?.to ?? p.x) - q.x) < 26)); if (!seat) return false;
      go(f, seat.x, now, ok => { if (!ok || !o.site || busyWith(o)?.kind !== s.kind) return; f.dir = seat.dir; f.site = { ...s, sx: seat.x, dir: seat.dir, caught: 0, shared: true }; begin(f, s.kind, performance.now(), { ms: rand(24000, 46000) }); wave(o, f); });
      return true;
    }
    const wave = (o, f) => { say(o, pick(['heart', 'bang', 'haha']), 1300); feel(o, 'joy', 1600); feel(f, 'happy', 2000); };
    const leaveSite = f => { if (f.site?.shared || (f.site && f.life.hobby !== f.site.kind)) f.site = null; };

    const ALONE = [['look', 8], ['think', 5], ['stretch', 4], ['yawn', 2], ['eat', 4], ['drink', 2], ['whistle', 5], ['shrug', 2], ['laugh', 3], ['dance', 5], ['wave', 6], ['flip', 2], ['guitar', 4], ['read', 2], ['sneeze', 1], ['clap', 2], ['juggle', 3], ['gum', 3], ['photo', 2], ['hero', 2], ['snack', 3], ['balloon', 2], ['sing', 3], ['karate', 2], ['yoga', 2], ['dust', 2], ['kiss', 2]];
    function decide(f, now) {
      if (!roam) { const L = f.life, list = ALONE.filter(v => !L.past.includes(v[0])); let r = Math.random() * list.reduce((s, v) => s + v[1], 0), what = 'look'; for (const [k, w] of list) if ((r -= w) <= 0) { what = k; break; } L.past = [what, ...L.past].slice(0, 5); return begin(f, what, now); }
      const L = f.life, sky = world.sky?.() || {}, dark = sky.phase === 'night', out = A.outdoors(), wx = weather(), wet = out && (wx === 'rain' || wx === 'storm'), cold = sky.biome === 'snow' || sky.biome === 'taiga' || wx === 'snow', green = out && !sky.world && !['desert', 'badlands', 'nether', 'end', 'ocean', 'snow'].includes(sky.biome);
      const mate = near(f, 240), pets = beasts(now).filter(c => !c.hostile && PETS.has(c.kind) && Math.abs(c.x - f.x) < 190 && Math.abs((c.y ?? f.y) - f.y) < 60 && !['flee', 'fly', 'gone', 'sleep'].includes(c.mode)), dog = pets.find(c => c.kind === 'dog' || c.kind === 'wolf');
      const fires = [...folk.values()].some(o => o !== f && o.site && busyWith(o)?.kind === o.site.kind);
      const list = [
        ['stroll', 20], ['look', 8], ['think', 6], ['stretch', 3], ['yawn', dark ? 8 : 1.5], ['eat', 5], ['drink', cold ? 9 : 3.5], ['read', wet ? 0 : 3.5], ['guitar', 5], ['whistle', 4.5], ['sneeze', cold || sky.biome === 'cherry' ? 3.5 : 1], ['flip', 3], ['shrug', 1.2], ['dance', 3.5], ['sword', 2.6], ['laugh', 1],
        ['juggle', 4], ['gum', 4], ['photo', 3.5], ['hero', 2.2], ['snack', 4.5], ['balloon', wet ? 0 : 3], ['sing', 4], ['karate', 3], ['yoga', wet ? 0 : 3], ['pushup', 2.6], ['jacks', 2.6], ['lift', 2.6], ['dust', 2], ['tap', 2], ['facepalm', .8], ['cry', .5], ['bow', mate ? 1.6 : .3], ['salute', mate ? 1.6 : .4], ['kiss', mate ? 2 : .4], ['clap', mate ? 2 : .5], ['hug', mate ? 5 : 0], ['rps', mate ? 5 : 0],
        ['mine', out ? 2 : 13], ['gaze', out && !wet && !sky.world ? (dark ? 8 : 3) : 0], ['flower', green && !wet ? 4 : 0], ['shiver', cold || wet ? 5 : 0],
        ['talk', mate ? 16 : 0], ['five', mate ? 6 : 0], ['snow', mate && (cold || wx === 'snow') ? 11 : 0], ['duo', mate ? 5 : 0], ['pet', pets.length ? 11 : 0], ['feed', pets.length ? 5 : 0], ['fetch', dog && !f.site ? 8 : 0], ['join', fires ? 16 : 0],
      ].map(([k, w]) => [k, L.past.includes(k) ? w * .12 : w]);
      let r = Math.random() * list.reduce((s, v) => s + v[1], 0), what = 'stroll'; for (const [k, w] of list) if ((r -= w) <= 0) { what = k; break; }
      L.past = [what, ...L.past].slice(0, 3); L.next = now + 900;
      if (what === 'stroll') return stroll(f, now);
      if (what === 'join') return join(f, now) || stroll(f, now);
      if (['talk', 'five', 'snow', 'hug', 'rps'].includes(what)) return meet(f, mate, what, now) || stroll(f, now);
      if (what === 'duo') { const ms = rand(4600, 7600), style = pick(Object.keys(window.osyActs.DANCES)); if (mate.act) stop(mate, now); begin(f, 'dance', now, { ms, style }); return begin(mate, 'dance', now, { ms, style }); }
      if (what === 'pet' || what === 'feed') return pet(f, pick(pets), what, now) || stroll(f, now);
      if (what === 'fetch') { const [lo, hi] = bounds(), side = f.x > (lo + hi) / 2 ? -1 : 1, to = clamp(f.x + side * rand(60, 120), lo, hi); if (!zoo()?.invite?.(dog.ref ?? dog, { what: 'play', x: to, dir: -side, ms: 7000 })) return stroll(f, now); f.dir = side; return begin(f, 'fetch', now, { to }); }
      if (['flip', 'sword', 'guitar', 'gaze', 'mine', 'karate', 'pushup', 'jacks', 'juggle', 'lift'].includes(what)) { const x = room(f, f.x); if (Math.abs(x - f.x) > 4) return go(f, x, now, () => begin(f, what, performance.now())); }
      begin(f, what, now);
    }
    function stroll(f, now) {
      const [lo, hi] = bounds(), far = Math.random() < .25 ? rand(90, 200) : rand(34, 96), side = f.x < lo + 40 ? 1 : f.x > hi - 40 ? -1 : Math.random() < .5 ? 1 : -1;
      go(f, room(f, f.x + side * far), now, ok => { const L = f.life, t1 = performance.now(); L.next = t1 + rand(300, 1800); if (!ok) begin(f, 'shrug', t1); else if (Math.random() < .3) begin(f, 'look', t1); }, { run: Math.random() < .16 });
      return true;
    }
    function pet(f, c, kind, now) {
      const side = Math.sign(f.x - c.x) || 1, [lo, hi] = bounds(), gap = 21 + (c.w || 16) / 2, x = [c.x + side * gap, c.x - side * gap].find(v => v > lo && v < hi && Math.abs(ground(v) - ground(c.x)) < 4 && !crowded(f, v, 26)); if (x === undefined) return false;
      if (!zoo()?.invite?.(c.ref ?? c, { what: kind, x: c.x, dir: Math.sign(x - c.x), ms: Math.abs(x - f.x) / 32 * 1000 + 6500 })) return false;
      go(f, x, now, ok => { if (!ok) return; const t1 = performance.now(), pal = beasts(t1).find(b => (b.ref ?? b) === (c.ref ?? c)); if (!pal || Math.abs(pal.x - f.x) > 48) return feel(f, 'sad', 1600); face(f, pal.x); begin(f, kind, t1); });
      return true;
    }
    function live(f, now, idle) {
      const L = f.life, a = f.act; if (!W || !f.image) return;
      if (f.state !== 'stand' || f.leaving || f.remote) { if (a) stop(f, now, 'poke'); if (f.walk && !f.leaving) f.walk = null; return; }
      if (f.date && now > f.date.until) f.date = null;
      if (calmly.matches) return;
      if (now > f.fright && !f.leap) alarm(f, now);
      if (f.walk || f.leap) return;
      if (now > f.shy && f.rest < .05) { f.shy = now + 600; if (aside(f, now)) return; }
      if (a) {
        if (f.rest > .05 && !a.sits) return stop(f, now, 'rest');
        if (now > a.until) return finish(f, now);
        if (a.hobby && f.rest < .05) { L.tired ||= now + rand(48000, 86000); if (now > L.tired && (a.kind !== 'fish' || a.phase === 'wait')) { stop(f, now, 'break'); L.next = now + 500; feel(f, 'happy', 1500); } }
        return;
      }
      if (now < L.next || idle > SIT_AFTER || f.rest > .01 || f.date || now < f.dizzy) return;
      if (L.hobby && now > L.back) return hobby(f, now);
      leaveSite(f); decide(f, now);
    }
    const weight = f => f.act?.hobby ? 3 : f.act?.sits ? 2 : f.act?.with !== undefined ? 1 : 0;
    function aside(f, now) {
      const o = [...folk.values()].find(q => q !== f && q.image && q.state === 'stand' && !q.walk && !q.leap && !q.leaving && Math.abs(q.x - f.x) < 22 && Math.abs(q.y - f.y) < 30); if (!o) return false;
      const mine = weight(f), other = weight(o); if (mine > other || (mine === other && f.id < o.id)) return false;
      const [lo, hi] = bounds(), side = Math.sign(f.x - o.x) || (f.x > (lo + hi) / 2 ? -1 : 1), to = [f.x + side * 30, f.x - side * 46].map(x => room(f, x)).find(x => !crowded(f, x, 24) && way(f.x, x)); if (to === undefined) return false;
      stop(f, now, 'aside'); f.date = null; feel(f, 'shy', 900); go(f, to, now); return true;
    }
    function alarm(f, now) {
      const foe = beasts(now).filter(c => c.hostile && c.hp !== 0 && !['gone', 'dead', 'hide'].includes(c.mode) && Math.abs(c.x - f.x) < (c.kind === 'creeper' ? 74 : 50) && Math.abs((c.y ?? f.y) - f.y) < 60).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
      if (!foe) { if (f.scared && now - f.scared < 9000 && !f.act && !f.walk) { f.scared = 0; f.fright = now + 600; begin(f, 'phew', now); } return; }
      if (f.act?.foe || f.walk?.flee) return;
      if (f.act) stop(f, now, 'poke'); f.date = null; f.walk = null; f.sleep = f.rest = 0; f.lazy = Math.max(f.lazy, 0);
      const [lo, hi] = bounds(), away = Math.sign(f.x - foe.x) || 1;
      if (foe.kind === 'creeper' || f.timid) {
        let to = f.x + away * rand(80, 130); if (to < lo + 8 || to > hi - 8) to = Math.abs(foe.x - f.x) > 30 ? clamp(to, lo, hi) : clamp(foe.x - away * 90, lo, hi);
        f.scared = now; f.fright = now + 700; say(f, 'bang', 900, 'shout'); feel(f, 'scream', 2600); hop(f, 9, 260);
        go(f, to, now, () => { face(f, foe.x); begin(f, 'cower', performance.now(), { foe: 1 }); f.scared = performance.now(); }, { run: true, flee: true });
      } else { f.fright = now + 400; face(f, foe.x); say(f, 'sword', 900, 'shout'); begin(f, 'sword', now, { foe: foe.ref ?? foe }); }
    }

    const fresh = f => ({ dir: f.dir, turn: f.turn, up: 0, lean: 0, crouch: 0, sx: 1, sy: 1, shake: 0, spin: 0, lie: 0, sit: 0, duck: 0, face: null, head: limb(), chest: limb(), armN: limb(), armF: limb(), legN: limb(), legF: limb() });
    const swing = (p, name, r, more) => Object.assign(p[name], { r }, more);
    function posture(f, now, dt) {
      const T = now / 1000, p = fresh(f), l = f.leap, a = f.act && !f.walk && !l ? f.act : null, breath = Math.sin(T * 2.3 + f.seed);
      if (l) {
        if (l.t < 0) { const k = ease(clamp(1 + l.t / .1, 0, 1)); p.crouch = 3 * k; swing(p, 'armN', .9 * k); swing(p, 'armF', .9 * k); }
        else { const k = Math.min(1, l.t / l.dur), s = Math.sin(k * Math.PI); p.sy = 1 + s * .09; p.sx = 1 - s * .06; swing(p, 'armN', 2.1 - k * .8, { x: -2, over: l.high > 14 }); swing(p, 'armF', -2.1 + k * .8, { x: 2, over: l.high > 14 }); p.legN.r = k < .5 ? .6 : -.3; p.legF.r = k < .5 ? -.4 : .35; p.lean = l.x0 === l.x1 ? 0 : (k - .4) * .16; p.head.r = (k - .5) * -.16; }
      } else if (f.walk || f.phase % 1 > .02) {
        const part = f.phase % 1, side = Math.floor(f.phase) % 2 ? -1 : 1, s = Math.sin(part * Math.PI), a1 = Math.cos(part * Math.PI) * side, run = f.walk?.run ? 1 : 0;
        p.up = s * (4.2 + run * 2.6); p.sy = .95 + s * .09; p.sx = 1.035 - s * .06; p.lean = .05 + run * .13; p.head.r = side * s * .04 - run * .05;
        p.legN.r = a1 * (.7 + run * .4); p.legF.r = -p.legN.r; swing(p, 'armN', -a1 * (.8 + run * .7)); swing(p, 'armF', a1 * (.8 + run * .7));
        if (f.walk?.flee) { swing(p, 'armN', 2.4 + a1 * .3, { x: -3, over: 1 }); swing(p, 'armF', -2.4 + a1 * .3, { x: 4, over: 1 }); }
      } else {
        const shift = Math.sin(T * .43 + f.seed * 3); p.sy = 1 + breath * .013; p.head.y = -.5 - breath * .5; swing(p, 'armN', .05 + breath * .05); swing(p, 'armF', -.03 - breath * .05); { const k = ease(clamp((Math.abs(shift) - .5) / .4, 0, 1)) * Math.sign(shift); p.chest.x = k; p.head.x = k * .6; }
      }
      const mood = f.mood && now < f.mood.until ? f.mood.name : null; p.face = { ...MOODS[mood || f.base] };
      gaze(f, now, dt, p);
      if (a) {
        const Ta = (now - a.t0) / 1000, act = ACTS[a.kind]; if (act.sits) p.sit = 1;
        act.run(f, a, Ta, p, E); a.was = Ta; p.dir = p.dir || f.dir;
        if (mood && !a.sits && ['pain', 'scared', 'scream', 'wow'].includes(mood)) p.face = { ...MOODS[mood] };
        if (a.foe && a.kind === 'sword') for (const at of [.6, 1.36]) if (Ta >= at && !(a.hits?.[at])) { (a.hits ||= {})[at] = 1; zoo()?.hit?.(a.foe, f.dir * 5, now); }
      }
      if (f.rest > .01) { const k = ease(Math.min(1, f.rest)); p.sit = Math.max(p.sit, k); if (!a) { swing(p, 'armN', -.45 * k); swing(p, 'armF', -.4 * k); } }
      if (f.sleep > .01) { const k = ease(Math.min(1, f.sleep)); p.head.r = p.head.r * (1 - k) + (.2 + breath * .035) * k; p.head.y = p.head.y * (1 - k) + (2.4 + breath * .7) * k; p.head.x += 2 * k; if (k > .35) p.face = { ...MOODS.sleep }; else if (k > .1) p.face = { ...MOODS.sleepy }; }
      const wx = f.wet ? 1 : 0; f.brolly.step(dt, wx); if (f.brolly.x > .05 && !p.armF.item && !p.lie && f.sleep < .5 && !(a && Math.abs(p.armF.r) > 1)) swing(p, 'armF', -1.95, { x: 2, y: 0, over: 1, free: 1, item: 'umbrella', ir: -.24 + Math.sin(T * 1.7 + f.seed) * .03, k: clamp(f.brolly.x, .1, 1) });
      else if (f.walk && f.torch && !p.armF.item) swing(p, 'armF', -1.35, { x: 1, free: 1, item: 'torch', ir: .1, top: 0 });
      if (f.jolt) { const k = (now - f.jolt.t0) / f.jolt.ms; if (k >= 1) { f.jolt = null; f.bounce.kick(-3); } else { p.up += Math.sin(k * Math.PI) * f.jolt.high; if (!a) { swing(p, 'armN', 1.7, { x: -2 }); swing(p, 'armF', -1.7, { x: 2 }); } } }
      p.sy *= 1 + clamp(f.bounce.x * .6, -.34, .24); p.sx *= 1 - clamp(f.bounce.x * .45, -.26, .2); p.head.y += f.nod.x; p.head.r += f.tilt.x;
      if (f.dizzy > now) { p.face = { eyes: 'dizzy', mouth: f.dizzy - now > 900 ? 'wavy' : 'flat' }; p.head.r += Math.sin(T * 5) * .13; p.lean += Math.sin(T * 5 - .7) * .07; }
      if (f.hushed > now && !a) { p.head.r += Math.sin(T * 24) * .1 * clamp((f.hushed - now) / 400, 0, 1); p.turn = Math.sin(T * 20) * 3; }
      const low = Math.min(A.headroom(f.x), A.headroom(clamp(f.x - 9, 1, W - 1)), A.headroom(clamp(f.x + 9, 1, W - 1))), bent = clamp(TALL + 1 - low, 0, 9); f.bent += clamp(bent - f.bent, -dt * 70, dt * 70); p.duck = f.bent;
      return p;
    }
    function finishFace(f, face, now) {
      const F = { ...face };
      if (F.mouth === 'talk') F.mouth = ['talk', 'talk2', 'small', 'talk2', 'talk', 'o'][Math.floor(now / 105 + f.seed) % 6]; else if (F.mouth === 'chew' && Math.floor(now / 170) % 2) F.mouth = 'chew2';
      if (F.eyes === 'dizzy') F.spin = Math.floor(now / 95) % 4;
      F.shut = blink(now, f.seed); if (f.snowy > now) F.snow = 1;
      F.gx = clamp(F.gx || 0, -1, 1); F.gy = clamp(F.gy || 0, -1, 1);
      return F;
    }
    function gaze(f, now, dt, p) {
      let tx = null, ty = 0; const o = f.act?.with !== undefined ? get(f.act.with) : null;
      if (cursor.seen && f.sleep < .3 && (now < f.watch || f.hover)) { tx = cursor.x; ty = cursor.y; }
      else if (f.lookAt && now < f.lookAt.until && (!(f.walk || f.leap) || (f.lookAt.x - f.x) * f.dir > 12)) { tx = f.lookAt.x; ty = f.lookAt.y; }
      else if (o) { tx = o.x; ty = o.y - 24; }
      if (tx !== null) {
        const dx = tx - f.x, dy = ty - (f.y - 24); f.eye.x += (clamp(dx / 26, -1, 1) - f.eye.x) * Math.min(1, dt * 14); f.eye.y += (clamp(dy / 24, -1, 1) - f.eye.y) * Math.min(1, dt * 14); f.want = f.walk || f.leap ? f.dir * 4 : clamp(dx / 8, -4, 4);
        if (!f.act && !f.walk && !f.leap && Math.abs(dx) > 16 && Math.sign(dx) !== f.dir) { f.turning += dt; if (f.turning > .35) { f.dir = Math.sign(dx); f.turning = 0; f.nod.kick(18); } } else f.turning = 0;
      } else {
        if (now > f.glance) {
          f.glance = now + rand(700, 3600); f.eye.tx = pick([-1, 0, 0, 0, 1, .6, -.6]); f.eye.ty = pick([0, 0, 0, 0, -1, 1]); f.front = Math.random() < .22; if (Math.random() < .3) f.base = pick(['calm', 'calm', 'happy', 'calm', 'cool']);
          const c = beasts(now).find(b => Math.abs(b.x - f.x) < 90 && Math.random() < .4); if (c && !f.act) f.lookAt = { x: c.x, y: (c.y ?? f.y) - 8, until: now + rand(900, 2200) };
        }
        f.eye.x += ((f.eye.tx || 0) - f.eye.x) * Math.min(1, dt * 16); f.eye.y += ((f.eye.ty || 0) - f.eye.y) * Math.min(1, dt * 16); f.want = f.walk || f.leap ? f.dir * 4 : f.front ? f.dir : f.dir * 4;
      }
      const go = clamp(f.want - f.turn, -dt * 34, dt * 34); if (Math.abs(go) > .01) f.turn += go;
      p.turn = f.turn; p.face.gx ??= f.eye.x; p.face.gy ??= f.eye.y;
    }

    function loosen(f, now) {
      if (!f.body) f.body = { x: f.x, y: f.y - MID, vx: 0, vy: 0, a: 0, w: 0 };
      f.leap = f.walk = f.jolt = f.date = null; f.phase = 0; if (f.act) stop(f, now, 'poke'); f.rest = f.sleep = 0;
      f.state = 'fall'; f.since = now; f.calm = 0; f.top = 0;
    }
    const grip = f => { const b = f.body, [x, y] = GRIP[f.grab], c = Math.cos(b.a), s = Math.sin(b.a); return [x * c - y * s, x * s + y * c]; };
    function take(f, k, now) {
      if (f.state !== 'fall') loosen(f, now);
      f.grab = k; const [x, y] = grip(f), b = f.body; f.hand = { x: b.x + x, y: b.y + y, px: b.x + x, py: b.y + y }; b.lx = b.x; b.ly = b.y; f.state = 'drag'; f.node.classList.add('held');
    }
    function letGo(f, vx, vy, now) {
      const b = f.body; b.vx = clamp(vx, -MAX_SPEED, MAX_SPEED); b.vy = clamp(vy, -MAX_SPEED, MAX_SPEED); b.w = clamp(b.w * .8 + vx * .012, -.24, .24);
      f.state = 'fall'; f.since = now; f.calm = 0; f.top = Math.hypot(vx, vy); f.remote = null; f.node.classList.remove('held'); if (Math.hypot(vx, vy) > 3) sound('throw'); wake();
    }
    function hang(f, share) {
      const b = f.body, hx = f.hand.px + (f.hand.x - f.hand.px) * share, hy = f.hand.py + (f.hand.y - f.hand.py) * share, [gx, gy] = GRIP[f.grab], L = Math.max(10, Math.hypot(gx, gy));
      const vx = (b.x - b.lx) * .986, vy = (b.y - b.ly) * .986 + GRAVITY; b.lx = b.x; b.ly = b.y; b.x += vx; b.y += vy;
      const dx = b.x - hx, dy = b.y - hy, d = Math.hypot(dx, dy) || .01; b.x = hx + dx / d * L; b.y = hy + dy / d * L;
      const turn = clamp(wrap(Math.atan2(-dy, -dx) - Math.atan2(gy, gx) - b.a), -.15, .15); b.a += turn; b.w = turn;
      for (const [lx, ly, r] of BALLS) { const c = Math.cos(b.a), s = Math.sin(b.a), px = b.x + lx * c - ly * s, deep = b.y + lx * s + ly * c + r - ground(px); if (deep > 0) b.y -= deep; }
    }
    function tick(f) {
      const b = f.body; b.vy = clamp(b.vy + GRAVITY, -MAX_SPEED, MAX_SPEED); b.vx = clamp(b.vx * .9992, -MAX_SPEED, MAX_SPEED); b.x += b.vx; b.y += b.vy; b.a += b.w; b.w = clamp(b.w * .9985, -.3, .3);
      if (b.x < 13) { b.x = 13; b.vx = Math.abs(b.vx) * .5; b.w *= -.6; } else if (b.x > W - 13) { b.x = W - 13; b.vx = -Math.abs(b.vx) * .5; b.w *= -.6; }
      if (b.y < 14) { b.y = 14; b.vy = Math.abs(b.vy) * .4; }
      crash(f); let hit = 0;
      for (const [lx, ly, r] of BALLS) {
        const c = Math.cos(b.a), s = Math.sin(b.a), ox = lx * c - ly * s, oy = lx * s + ly * c, px = b.x + ox, floor = ground(px), deep = b.y + oy + r - floor; if (deep <= 0) continue;
        if (deep > 5 && ground(px - b.vx * 1.5) > floor + 5) {
          if (Math.abs(b.vx) > 3.8 && dig(f, px + Math.sign(b.vx) * (r + 1), Math.max(b.y + oy, floor + 2), b.vx, b.vy)) { b.vx *= .6; continue; }
          b.x -= b.vx * 1.2; hit = Math.max(hit, Math.abs(b.vx)); b.vx *= -.38; b.w = clamp(b.w - b.vx * .012, -.2, .2); continue;
        }
        const ay = oy + r, vx = b.vx - b.w * ay, vy = b.vy + b.w * ox;
        if (vy > 4.3 && dig(f, px, floor + 3, b.vx, vy)) { hit = Math.max(hit, vy); b.vy *= .5; b.vx *= .82; return done(f, hit); }
        b.y -= Math.min(deep, 6);
        if (vy > 0) { const e = vy > .9 ? .32 : 0, j = (1 + e) * vy / (1 + ox * ox / INERTIA), q = clamp(vx * .3, -j * .5, j * .5); b.vy -= j; b.w -= j * ox / INERTIA; b.vx -= q; b.w += q * ay / INERTIA; hit = Math.max(hit, vy); }
        b.w *= .975; b.vx *= .992;
      }
      done(f, hit);
    }
    function done(f, hit) {
      if (hit < 2.2 || performance.now() - f.thud < 150) return;
      f.thud = performance.now(); sound('fall', clamp(hit / 8, .2, 1)); fx.dust(f.body.x, ground(f.body.x), Math.min(9, 2 + hit), 0); f.pain = f.thud + 420; f.top = Math.max(f.top, hit); if (hit > 4) for (let i = 0; i < 4; i++) fx.one('star', f.body.x + rand(-9, 9), f.body.y - 12, { vx: rand(-44, 44), vy: -rand(20, 60), life: .6, sway: undefined });
    }
    function crumble(p, vx, vy, k = 1) { const n = 5; for (let y = 0; y < p.h; y += n) for (let x = 0; x < p.w; x += n) if (Math.random() < .62 * k) fx.chip(p.sprite, x, y, n - (Math.random() < .4 ? 1 : 0), p.x + x, p.y + y, vx * 34 + rand(-64, 64), vy * 18 - rand(10, 130)); }
    function debris(parts, vx, vy, k) { for (const p of parts) if (p.fall) falling.push({ ...p, vy: 0, wait: rand(.04, .34), turn: 0, spin: rand(-1.4, 1.4) }); else crumble(p, vx, vy, k); wake(); }
    function shatter(block, vx, vy) { const parts = A.smash(block), now = performance.now(); if (!parts.length) return false; debris(parts, vx, vy); if (now - cracked > 70) { cracked = now; sound('break', block.kind === 'leaf' ? 'leaf' : block.kind === 'wood' ? 'wood' : 'soil'); } return true; }
    function dig(f, x, y, vx, vy) { const now = performance.now(); if (now - f.dug < 70) return false; const b = A.block(x, y); if (b?.kind !== 'ground' || !shatter(b, vx, vy)) return false; f.dug = now; return true; }
    function crash(f) {
      const b = f.body, v = Math.hypot(b.vx, b.vy); if (v < 2) return;
      for (const [lx, ly] of HULL) { const c = Math.cos(b.a), s = Math.sin(b.a), hit = A.block(b.x + lx * c - ly * s, b.y + lx * s + ly * c); if (!hit || hit.kind === 'ground' || (hit.kind === 'wood' && v < 3.1)) continue; shatter(hit, b.vx, b.vy); const slow = hit.kind === 'wood' ? .7 : .95; b.vx *= slow; b.vy *= slow; b.w += rand(-.03, .03); }
    }
    function scatter(dt) {
      for (let i = falling.length - 1; i >= 0; i--) {
        const p = falling[i]; if ((p.wait -= dt) > 0) continue;
        p.vy += 640 * dt; p.y += p.vy * dt; p.turn += p.spin * dt;
        const floor = ground(p.x + p.w / 2) - p.h; if (p.y < floor) continue;
        falling.splice(i, 1); p.y = floor; crumble(p, 0, -2, .7); fx.dust(p.x + p.w / 2, floor + p.h, 3); sound('thud', .3);
      }
    }
    function knock(f, now) {
      const b = f.body; if (Math.hypot(b.vx, b.vy) < 2.4) return;
      for (const o of folk.values()) { if (o === f || o.state !== 'stand' || !o.image || Math.abs(o.x - b.x) > 24 || Math.abs(o.y - MID - b.y) > 28) continue; loosen(o, now); o.body.vx = b.vx * .75; o.body.vy = b.vy * .4 - 1.4; o.body.w = b.vx * .02; o.watch = now + 5000; b.vx *= .55; b.vy *= .7; sound('thud', .7); }
    }
    function advance(f, now, steps) {
      if (f.state === 'drag') { for (let i = 1; i <= steps; i++) hang(f, i / steps); f.hand.px = f.hand.x; f.hand.py = f.hand.y; f.since = now; return; }
      if (f.state === 'fall') {
        for (let i = 0; i < steps && f.state === 'fall'; i++) tick(f);
        knock(f, now); const b = f.body, slow = Math.hypot(b.vx, b.vy) < .3 && Math.abs(b.w) < .014; f.calm = slow ? f.calm + steps * STEP : 0;
        const upright = Math.abs(wrap(b.a)) < .5 && b.y + MID > ground(b.x) - 5 && Math.abs(b.vy) < 1.4 && Math.abs(b.vx) < 1.6;
        if (upright && now - f.since > 120) return onFeet(f, now, f.top > 5 ? 'star' : null);
        if (f.calm > .3 || now - f.since > 7000) { f.state = 'rise'; f.since = now; b.a = wrap(b.a); b.from = { x: b.x, y: b.y, a: b.a }; f.dir = Math.sign(b.vx) || f.dir; }
      } else if (f.state === 'rise') {
        const b = f.body, k = clamp((now - f.since - 520) / 420, 0, 1), e = ease(k), x = clamp(b.from.x, HALF, W - HALF); b.x = b.from.x + (x - b.from.x) * e; b.a = b.from.a * (1 - e); b.y = b.from.y + (ground(b.x) - MID - b.from.y) * e - Math.sin(k * Math.PI) * 15;
        if (k >= 1) onFeet(f, now, 'dizzy');
      }
    }
    function onFeet(f, now, mood) {
      f.x = clamp(f.body.x, HALF - 6, W - HALF + 6); f.y = ground(f.x); f.body = null; f.state = 'stand'; f.watch = now + 4000; f.bounce.kick(-7); f.nod.kick(50); fx.dust(f.x, f.y, 5); caption(f, ''); f.life.next = Math.max(f.life.next, now + 1400);
      if (mood === 'dizzy') { f.dizzy = now + clamp(500 + f.top * 330, 700, 3000); const after = pick(['angry', 'laugh', 'sad', 'cheeky', 'laugh']); setTimeout(() => { if (f.state !== 'stand' || f.act) return; f.hushed = performance.now() + 420; feel(f, after, 2200); say(f, { angry: 'anger', laugh: 'haha', sad: 'broken', cheeky: 'star' }[after], 1500, after === 'angry' ? 'shout' : 'say'); }, f.dizzy - now); }
      else if (mood) begin(f, 'cheer', now, { ms: 1700 });
      const [lo, hi] = bounds(); if (f.x < lo || f.x > hi) f.x = clamp(f.x, lo, hi), f.y = ground(f.x);
    }
    function flightPose(f, now, dt) {
      const p = fresh(f), b = f.body, T = now / 1000, held = f.state === 'drag', vx = held ? (b.x - b.lx) : b.vx, vy = held ? (b.y - b.ly) : b.vy, v = Math.hypot(vx, vy), k = held ? .6 : .5, down = Math.atan2(vx * k, Math.max(.05, 1 - vy * k * .6) * (vy * k > 1.6 ? -1 : 1));
      const want = clamp(wrap(down - b.a) * f.dir, -2.5, 2.5), kick = Math.min(1, v / 3);
      ['armN', 'armF', 'legN', 'legF'].forEach((n, i) => { const s = f.limp[i], arm = i < 2; s.step(dt, clamp(want * (arm ? 1 : .55) + Math.sin(T * (24 + i * 3) + i * 2.1) * .42 * kick, arm ? -2.6 : -1.1, arm ? 2.6 : 1.1)); swing(p, n, s.x, arm ? { over: Math.abs(s.x) > 1.2 } : null); });
      const rise = f.state === 'rise', lying = rise && now - f.since < 520;
      p.spin = b.a * f.dir; p.turn = f.dir * 4; p.sy = 1 + clamp(f.bounce.x * .5, -.3, .2);
      p.face = { ...(lying ? MOODS.dizzy : rise ? MOODS.effort : now < f.pain ? MOODS.pain : held ? (v > 1.6 ? MOODS.scream : now - f.grabbed > 6000 ? MOODS.grump : MOODS.worry) : f.calm > .05 ? MOODS.dizzy : v > 2.2 ? MOODS.scream : MOODS.scared) };
      if (held && cursor.seen && v < 1.6) p.face.gy = -1;
      return p;
    }
    function replay(f, now, passed) {
      const r = f.remote;
      if (!r.on) {
        if (now - r.touched > 6000) { f.remote = null; return; }
        if (f.state !== 'fall') loosen(f, now);
        take(f, r.grab, now); Object.assign(r, { on: true, clock: 0, x0: f.hand.x, y0: f.hand.y, from: { t: 0, x: 0, y: 0 } }); f.grabbed = now; caption(f, r.note);
      }
      if (f.state !== 'drag') { f.remote = null; f.node.classList.remove('held'); return; }
      r.clock += passed * 1000;
      while (r.q.length && r.q[0].t <= r.clock) r.from = r.q.shift();
      const to = r.q[0] || r.from, t = to === r.from ? 1 : (r.clock - r.from.t) / (to.t - r.from.t);
      f.hand.x = clamp(r.x0 + r.from.x + (to.x - r.from.x) * t, 3, W - 3); f.hand.y = clamp(r.y0 + r.from.y + (to.y - r.from.y) * t, 2, H);
      if (r.q.length) return;
      if (r.end) letGo(f, r.end[0], r.end[1], now); else if (now - r.touched > 8000) letGo(f, 0, 0, now);
    }
    function caption(f, note) { f.note = note; f.node.classList.toggle('noted', !!note); f.node.firstChild.setAttribute('translate', 'no'); f.node.firstChild.textContent = note || f.label; f.tagW = 0; }

    const art = {}; const once = (name, make) => art[name] ||= make();
    const LOG = () => once('log', () => part(bar(17, 4, '#9a6236', { shade: .3, marks: [[0, 0, 2, 4, '#e2b06a'], [5, 2, 4, 1, '#6d4522'], [11, 1, 3, 1, '#6d4522']] }), 8.5, 2)), STONE = i => once('stone' + i, () => part(bar(5 + i % 2, 4, i % 2 ? '#8d8a9c' : '#a19eb0', { round: 1 }))), FLOAT = () => once('float', () => part(pixels(['.rr.', 'rrrr', 'wwww', '.ww.'], { r: '#f0364a', w: '#ffffff' }), 2, 3)), LOOT = n => once('loot' + n, () => part(icon(n)));
    function drawFire(s, now, dt) {
      const x = s.x, y = ground(x), p = pen(ctx);
      [-11, 11, -7, 7].forEach((d, i) => p.put(STONE(i), x + d, y - 1)); p.put(LOG(), x - 1, y - 3, .3); p.put(LOG(), x + 1, y - 3, -.3);
      const tall = []; for (let i = -6; i <= 6; i++) tall.push(Math.max(0, (1 - Math.abs(i) / 7.4) * 18 + Math.sin(now / 92 + i * 1.7) * 2.6 + Math.sin(now / 57 + i * .9) * 2));
      const row = (color, k, wide, grow) => flame(ctx, color, x, y - 4, tall, k, wide, grow);
      row('#7d1626', 1, 6, 1); row('#ff4a2c', 1, 6); row('#ff9a2b', .7, 5); row('#ffe14d', .44, 3); row('#fff8cf', .22, 1);
      s.next ??= now; if (now > s.next) { s.next = now + rand(170, 420); fx.add({ x: x + rand(-5, 5), y: y - rand(12, 20), vx: rand(-6, 6), vy: -rand(16, 34), life: rand(.7, 1.3), sway: rand(0, 6), drag: .9, color: pick(['#ffd95a', '#ff9a2b', '#fff3b0']) }); if (Math.random() < .4) fx.one('puff', x + rand(-3, 3), y - 24, { vx: rand(2, 7), vy: -rand(12, 18), life: rand(1.2, 2), color: '#a9a3b8', shrink: true, big: true }); }
      if (now > (s.crack ??= now + 4000)) { s.crack = now + rand(6000, 12000); if (host.offsetParent) sound('crackle'); }
    }
    function drawPool(s, now) {
      const P = POOLS[s.pool] || POOLS.water, x = s.cx, y = ground(x), bob = .5 + Math.sin(now / 420) * .5;
      pill(ctx, '#241a36', x - 19, y - 1, 38, 11, 3); pill(ctx, P.deep, x - 17, y + 1, 34, 8, 2.4);
      const crest = dy => { const pts = []; for (let i = -17; i <= 17; i++) pts.push([x + i, y + 1.6 + bob + dy + Math.sin(i * .5 + now / 300) * .35]); return pts; }, top = crest(0); ctx.fillStyle = P.top; ctx.beginPath(); ctx.moveTo(x - 17, y + 5 + bob); for (const [px, py] of top) ctx.lineTo(px, py); ctx.lineTo(x + 17, y + 5 + bob); ctx.fill(); stroke(ctx, P.light, top, 1);
      for (let i = 0; i < 4; i++) { const u = (i * 9 + now / 260) % 28; ctx.globalAlpha = Math.min(1, u / 4, (28 - u) / 4); pill(ctx, P.light, x - 16 + u, y + 3 + (i * 5) % 5, 3 + i % 2, .9); } ctx.globalAlpha = 1;
      const p = pen(ctx); p.put(STONE(0), x - 20, y - 1); p.put(STONE(1), x + 20, y - 1); p.put(STONE(1), x - 24, y);
      if (P.glow && Math.random() < .05) fx.add({ x: x + rand(-14, 14), y: y + 1, vy: -rand(8, 26), life: rand(.5, 1), color: pick(P.drops), drag: .7 });
    }
    function drawFishing(f, now) {
      const s = f.site, a = busyWith(f)?.kind === 'fish' ? f.act : null, p = pen(ctx), y = ground(s.cx), bx = s.sx - s.dir * 24, by = ground(bx);
      if (s.caught) p.put(LOOT('fish'), bx + 1, by - 9, -1.2 + Math.sin(now / 160) * (s.caught % 2 ? .12 : 0), .8, .8); p.put(MINI.thing('bucket'), bx, by - 6);
      if (!a || !f.out?.tip) return;
      const [tx, ty] = f.out.tip, bite = a.phase === 'bite', pull = a.phase === 'pull'; let x = s.cx + s.dir * 2, fy = y + 2 + (bite || pull ? Math.sin(now / 45) * 2 + 2 : .5 + Math.sin(now / 420) * .5);
      if (a.phase === 'cast') { const k = clamp((now - a.t0) / 1000 - a.at, 0, 1.1); if (k < .74) return; const q = clamp((k - .74) / .3, 0, 1); x = tx + (x - tx) * q; fy = ty + (fy - ty) * q - Math.sin(q * Math.PI) * 14; }
      if (a.phase === 'fly' || a.phase === 'done') { const k = a.fly || 0; if (a.phase === 'done') return thread(tx, ty, tx + s.dir, ty + 11, 0); x += (bx - x) * k; fy = y + (by - 10 - y) * k - Math.sin(k * Math.PI) * 44; p.put(LOOT(a.loot[0]), x, fy, now / 90); return thread(tx, ty, x, fy - 4, 0); }
      thread(tx, ty, x, fy - 3, pull || bite ? 0 : 6); p.put(FLOAT(), x, fy);
      if (bite || pull) { pill(ctx, '#ffffff', x - 6, y + 1, 3, 1); pill(ctx, '#ffffff', x + 4, y + 1, 3, 1); }
    }
    function thread(x0, y0, x1, y1, sag) { const pts = []; for (let i = 0; i <= 16; i++) { const k = i / 16; pts.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag]); } stroke(ctx, '#eef2ff', pts, .6); }

    function show(f, now, dt) {
      const flight = f.state !== 'stand';
      f.bounce.step(dt, 0); f.nod.step(dt, 0);
      const speed = (f.x - f.px) / Math.max(dt, .001); f.px = f.x; f.tilt.step(dt, flight ? 0 : clamp(-speed * f.dir * .0016, -.13, .13));
      let p = flight ? flightPose(f, now, dt) : posture(f, now, dt);
      if (!flight && f.from) { const k = (now - f.from.t0) / f.from.ms; if (k >= 1) f.from = null; else { p = mixPose(f.from.p, p, ease(clamp(k, 0, 1))); busy = true; } }
      p.face = finishFace(f, p.face || {}, now); f.shown = p;
      const x = flight ? f.body.x : f.x, y = flight ? f.body.y + MID : f.y, g = ground(x);
      if (x > -HALF && x < W + HALF) shadow(ctx, x, g, flight ? 24 : p.lie || p.sit > .5 ? 28 : 20, Math.max(0, g - y) + (flight ? 0 : p.up));
      const out = f.out = MINI.draw(ctx, f.model, x, y, p);
      if (f.bloom > now && !flight) { const [bx, by] = out.top; pen(ctx).put(once('bloom', () => part(pixels(['.r.r.', 'rrrrr', '.ryr.', 'rrrrr', '.r.r.'], { r: '#ff7fa8', y: '#ffe14d' }))), bx - f.dir * 9, by + 2); }
      f.high = Math.round(out.top[1]); f.shade = p.armF.item === 'umbrella' ? { x0: out.armF[0] - 18, x1: out.armF[0] + 18, y: out.armF[1] - 34 } : null;
      if (f.bounce.v || Math.abs(f.nod.v) > 1) busy = true;
    }
    function overlay(f, now) {
      const [hx, hy] = f.out.top;
      if (f.dizzy > now || (f.state === 'rise' && now - f.since < 700)) { const p = pen(ctx); for (let i = 0; i < 3; i++) { const a = now / 210 + i * 2.09; p.put(window.osyArt.shape('star', false), hx + Math.cos(a) * 15, hy + 1 + Math.sin(a) * 4); } busy = true; }
      if (f.sleep > .7 && now > f.zed) { f.zed = now + 1300; fx.one('zed', hx + f.dir * 12, hy + 6, { vx: f.dir * 5, vy: -9, life: 2.4, big: (f.zeds = (f.zeds || 0) + 1) % 2 === 0, color: '#dfe8ff' }); }
      const s = f.say; if (!s) return;
      const age = now - s.t0; if (age > s.ms) { f.say = null; return; }
      bubble(ctx, clamp(hx + f.dir * 13, 11, W - 12), Math.max(22, hy - 1), s.name, { kind: s.kind, k: Math.min(1, age / 150, (s.ms - age) / 130) }); busy = busy || age < 200 || s.ms - age < 200;
    }
    function hold(f) {
      const flight = f.state !== 'stand', b = f.body, x0 = flight ? b.x - 21 : f.x - HALF, wide = flight ? 42 : HALF * 2, y0 = flight ? b.y - 21 : Math.min(f.high, f.y - 24), high = flight ? 42 : f.y - y0, s = f.node.style;
      s.width = `${wide * S}px`; s.height = `${high * S}px`; s.transform = `translate(${Math.round(x0 * S)}px, ${Math.round(y0 * S)}px)`;
      f.tagW ||= f.node.firstChild?.offsetWidth || 0;
      const mid = (x0 + wide / 2) * S, half = f.tagW / 2, edge = W * S, shift = mid - half < 6 ? 6 - (mid - half) : mid + half > edge - 6 ? edge - 6 - (mid + half) : 0;
      if (shift !== f.tagShift) { f.tagShift = shift; s.setProperty('--tag', `${Math.round(shift)}px`); }
    }
    function draw(now) {
      frame = 0;
      if (calm && now - painted < (document.hasFocus() ? 32 : 100)) { wake(); return; }
      painted = now;
      if (!measure()) { last = 0; return; }
      const dt = last ? Math.min(.1, (now - last) / 1000) : STEP; last = now; spare = Math.min(.06, spare + dt); const steps = Math.floor(spare / STEP); spare -= steps * STEP;
      const sky = world.sky?.(), idle = (now - active) / 1000 * (sky?.phase === 'night' ? 2 : 1), out = A.outdoors(), wx = weather(), raining = wx === 'rain' || wx === 'storm', dark = sky?.phase === 'night' || (!out && sky?.world);
      busy = lively = false;
      for (const f of [...folk.values()]) {
        if (!f.image) continue; lively = true;
        if (f.remote) replay(f, now, dt);
        const lazy = idle - f.lazy, sit = f.state === 'stand' && !f.walk && !f.leap && !f.leaving && now > f.fright && lazy > SIT_AFTER && !calmly.matches, nap = sit && lazy > SLEEP_AFTER;
        f.rest = sit ? Math.min(1, f.rest + dt * 1.8) : Math.max(0, f.rest - dt * 4); f.sleep = nap ? Math.min(1, f.sleep + dt * .8) : Math.max(0, f.sleep - dt * 5);
        if (f.sleep >= 1) f.napped = true; else if (f.napped && !nap) { f.napped = false; if (f.state === 'stand') { hop(f, 8, 300); feel(f, 'wow', 900); say(f, 'bang', 800, 'shout'); f.life.next = now + 1200; f.life.wake = true; } }
        if (f.life.wake && now > f.life.next && !f.act && f.state === 'stand') { f.life.wake = false; begin(f, 'stretch', now); }
        f.wet = raining && f.state === 'stand' && A.roof(f.x) >= ground(f.x) - 2; f.torch = dark && !f.wet;
        live(f, now, idle);
        if (f.leaving && !f.walk && f.state === 'stand' && !f.leap) go(f, f.x < W / 2 ? -26 : W + 26, now, () => { f.node.remove(); folk.delete(f.id); });
        if (f.state === 'stand') move(f, dt, now); else { busy = true; if (steps) advance(f, now, steps); }
      }
      scatter(dt); fly(dt, now); fx.step(dt, ground); if (falling.length || flying.length) busy = true; if (fx.list.length) lively = true;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.imageSmoothingEnabled = false;
      const list = [...folk.values()].filter(f => f.image && (f.state === 'stand' || f.body)).sort((a, b) => (a.state === 'drag') - (b.state === 'drag') || a.y - b.y), sites = list.filter(f => f.site);
      const glow = (x, y, r, color, k) => { const c = ctx.createRadialGradient(x, y, 1, x, y, r); c.addColorStop(0, `rgba(${color},${k})`); c.addColorStop(1, `rgba(${color},0)`); ctx.fillStyle = c; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
      lit = [];
      for (const f of sites) if (f.site.kind === 'fire') { if (!f.site.shared) { const x = f.site.x, y = ground(x) - 13; lit.push({ x, y, r: 62, wide: 96, power: dark ? .32 : .05, k: .95, color: '255,140,50' }); glow(x, y, 34, '255,170,70', (dark ? .3 : .14) + Math.sin(now / 130) * .03); } } else if (!f.site.shared) drawPool(f.site, now);
      for (const f of list) if (f.torch && f.walk && f.out?.item) lit.push({ x: f.out.item[0], y: f.out.item[1] - 6, r: 44, wide: 60, power: .24, k: .85, color: '255,160,70' });
      for (const f of list) show(f, now, dt);
      for (const f of sites) if (f.site.kind === 'fish') drawFishing(f, now);
      drawFlying(); { const p = pen(ctx); for (const b of falling) { ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.rotate(b.turn); ctx.drawImage(b.sprite, -b.w / 2, -b.h / 2); ctx.restore(); } }
      if (!plain) dusk(ctx, sky, raining ? ['#141a38', wx === 'storm' ? .28 : .15] : null, [...A.glows(), ...lit]);
      for (const f of sites) if (f.site.kind === 'fire' && !f.site.shared) { warm(ctx, f.site.x, ground(f.site.x) - 13, 70, '255,150,60', dark ? .17 : .06); drawFire(f.site, now, dt); }
      for (const f of list) if (f.torch && f.walk && f.out.item) { const [x, y] = f.out.item; warm(ctx, x, y - 6, 44, '255,170,80', .14); glow(x, y - 6, 22, '255,200,110', .26); }
      fx.draw(ctx);
      for (const f of list) { overlay(f, now); hold(f); }
      calm = !busy; if (busy || lively) wake(); else last = 0;
    }
    function wake() { if (host.closest('.gaming') || document.hidden) { last = 0; return; } frame ||= requestAnimationFrame(draw); }
    setInterval(() => { if (!document.hidden && host.offsetParent && folk.size) wake(); }, 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && host.isConnected && host.offsetParent && folk.size) wake(); });
    function measure() {
      const w = host.clientWidth, h = host.clientHeight; if (w < 40 || h < 40) return false;
      const scale = world.scale?.() || 2, cw = Math.ceil(w / scale), ch = Math.ceil(h / scale);
      if (cw !== canvas.osyW || ch !== canvas.osyH || scale !== S || canvas.osyD !== scale * (window.devicePixelRatio || 1)) {
        const ratio = W ? (w / scale) / W : 1; W = w / scale; H = h / scale; S = scale;
        window.osyFine.stage(canvas, cw, ch, scale); window.osyFine.pin(canvas);
        for (const f of folk.values()) settle(f, f.x * ratio);
        falling.length = flying.length = 0; fx.clear();
      }
      return true;
    }
    function settle(f, x) {
      const [lo, hi] = bounds(), now = performance.now();
      if (f.act) stop(f, now, 'reset'); if (!f.leaving) { f.x = clamp(x, lo, hi); f.walk = null; }
      f.px = f.x; f.y = ground(f.x); f.body = f.leap = f.site = f.date = f.remote = f.from = null; f.state = 'stand'; f.phase = 0; f.node.classList.remove('held');
    }

    window.addEventListener('pointermove', e => { Object.assign(cursor, at(e), { seen: true }); });
    function poke(f) {
      const now = performance.now(), quick = now - f.poked < 400; f.pokes = now - f.poked < 1600 ? f.pokes + 1 : 1; f.poked = now; f.watch = now + 9000; f.walk = f.leap ? f.walk : null; f.sleep = f.rest = 0; f.lookAt = null;
      if (f.pokes > 9) { stop(f, now, 'poke'); f.pokes = 0; begin(f, 'shrug', now); f.act.kind = 'shrug'; feel(f, 'grump', 2600); say(f, 'anger', 1700, 'shout'); f.bounce.kick(6); sound('hurt'); }
      else if (f.pokes > 4) { if (f.act?.kind !== 'laugh') { stop(f, now, 'poke'); begin(f, 'laugh', now); } else f.act.until = now + 1500; f.bounce.kick(5); }
      else if (quick && f.act?.kind !== 'dance') { stop(f, now, 'poke'); begin(f, 'dance', now, { ms: 3200 }); window.osySound?.play('joined'); }
      else { stop(f, now, 'poke'); begin(f, 'wave', now); f.bounce.kick(4); window.osySound?.play('pick'); }
      wake();
    }
    function bind(f) {
      const node = f.node; let down = null, mine = false;
      node.onpointerenter = () => { f.hover = true; if (free(f) && !f.act && Math.random() < .5) feel(f, 'happy', 1600); wake(); };
      node.onpointerleave = () => { f.hover = false; wake(); };
      node.onpointerdown = e => { if (e.button !== 0) return; down = at(e); f.trail = [{ ...down, t: performance.now() }]; node.setPointerCapture(e.pointerId); };
      node.onpointermove = e => {
        if (!down) return;
        const p = at(e), now = performance.now();
        if (!mine) {
          if (Math.hypot(p.x - down.x, p.y - down.y) * S < 5 || !f.image) return;
          if (f.remote) { f.remote = null; caption(f, ''); }
          if (f.state !== 'fall') loosen(f, now);
          const b = f.body, c = Math.cos(-b.a), s = Math.sin(-b.a), dx = down.x - b.x, dy = down.y - b.y, lx = dx * c - dy * s, ly = dx * s + dy * c;
          take(f, GRIP.reduce((best, g, i) => Math.hypot(g[0] - lx, g[1] - ly) < Math.hypot(GRIP[best][0] - lx, GRIP[best][1] - ly) ? i : best, 0), now); mine = true; f.grabbed = now; sound('grab');
          f.toss = { g: Math.random().toString(36).slice(2, 10), n: 0, x: f.hand.x, y: f.hand.y, p: [], last: now, sent: now };
        }
        f.hand.x = p.x; f.hand.y = p.y; f.trail.push({ ...p, t: now }); while (f.trail.length > 2 && now - f.trail[0].t > 90) f.trail.shift();
        record(p, now); wake();
      };
      const record = (p, now, end) => {
        const t = f.toss;
        if (end || now - t.last >= 45) { t.p.push([Math.round(now - t.last), Math.round(p.x - t.x), Math.round(p.y - t.y)]); t.last = now; if (t.p.length > 90) t.p.shift(); }
        if (!end && (!f.id || now - t.sent < (t.n ? 1000 : 350))) return;
        if (onToss?.(f.id, { g: t.g, n: t.n, k: f.grab, p: t.p, ...(end ? { v: end } : {}) })) { t.n++; t.p = []; }
        t.sent = now;
      };
      const release = () => {
        if (!down) return; down = null;
        if (!mine) { if (f.state === 'stand' && f.image) poke(f); return; }
        mine = false; node.classList.remove('held'); if (f.state !== 'drag') return;
        const now = performance.now(), from = f.trail[0], to = f.trail.at(-1), span = Math.max(16, now - from.t) / 1000;
        const vx = clamp((to.x - from.x) / span * STEP, -MAX_SPEED, MAX_SPEED), vy = clamp((to.y - from.y) / span * STEP, -MAX_SPEED, MAX_SPEED);
        record(to, now, [Math.round(vx * 100) / 100, Math.round(vy * 100) / 100]); letGo(f, vx, vy, now);
      };
      node.onpointerup = node.onpointercancel = node.onlostpointercapture = release; window.addEventListener('blur', release);
      const menu = (x, y) => onMenu(f.id, x, y);
      node.oncontextmenu = e => { e.preventDefault(); menu(e.clientX, e.clientY); };
      node.onclick = e => { if (e.detail === 0) { const b = node.getBoundingClientRect(); menu(b.right, b.top); } };
    }

    function hit(x, y, vx, vy, r) {
      const b = box(); if (!b.width || !W) return false;
      const lx = (x - b.left) / S, ly = (y - b.top) / S, reach = r / S, now = performance.now();
      for (const f of folk.values()) {
        if (!f.image || f.state === 'drag') continue;
        const cx = f.body ? f.body.x : f.x, cy = f.body ? f.body.y : f.y - MID;
        if (Math.hypot(cx - lx, cy - 7 - ly) > reach + 16 && (Math.abs(cx - lx) > reach + 11 || ly < cy || ly > cy + MID + reach)) continue;
        const power = clamp(r / 6, .6, 1.7); if (f.remote) { f.remote = null; caption(f, ''); }
        shove(f, vx / S / 2 * 1.7 * power, vy / S / 2 * power - 1.7 * power, now); f.snowy = now + 2600; f.body.w = clamp((ly < cy ? 1 : -1) * vx / S * .02, -.16, .16); fx.burst(lx, ly, ['#ffffff', '#d5e8f7', '#a9cdee'], 12, 60, .7, 170);
        sound('thud', clamp(power * .6, .3, 1)); onHit?.(f.id, vx, vy, r); return true;
      }
      return false;
    }
    function shove(f, kx, ky, now = performance.now()) {
      if (!f?.image || f.state === 'drag') return false;
      if (f.state !== 'fall') loosen(f, now); if (f.remote) { f.remote = null; caption(f, ''); }
      const b = f.body; b.vx = clamp(kx * rand(.9, 1.1), -MAX_SPEED, MAX_SPEED); b.vy = clamp(ky * rand(.9, 1.1), -MAX_SPEED, MAX_SPEED); b.w = clamp(kx * .022, -.2, .2); f.state = 'fall'; f.since = now; f.calm = 0; f.top = Math.hypot(kx, ky); f.watch = now + 6000; wake(); return true;
    }
    const noteFor = (f, note, ms = 3500) => { caption(f, note); setTimeout(() => { if (f.note === note) caption(f, ''); }, ms); };

    function enter(f, to, now) {
      f.dir = Math.sign(to - f.x); f.y = ground(f.x);
      go(f, room(f, to), now, () => { const t1 = performance.now(), o = near(f, 400); begin(f, 'wave', t1); say(f, 'heart', 1500); f.life.next = t1 + 2600; if (o) { face(f, o.x); face(o, f.x); setTimeout(() => { if (free(o)) begin(o, 'wave', performance.now()); }, 500); } });
    }
    function dress(f, skin) { window.osySkin.load(skin).then(img => { if (f.skin !== skin) return; f.image = img; f.model = MINI.model(img, f.slim); wake(); }).catch(() => {}); }
    function add({ id, x, me = false }) {
      const node = document.createElement('button'), now = performance.now(); node.className = 'folk'; node.append(document.createElement('span')); host.appendChild(node);
      const f = { id, node, me, x, px: x, y: W ? ground(x) : 0, dir: 1, state: 'stand', image: null, model: null, label: '', note: '', seed: Math.floor(rand(0, 97)), timid: !me && Math.random() < .4, base: 'calm', phase: 0, turn: 4, want: 4, turned: 0, turning: 0, eye: { x: 0, y: 0 }, glance: 0, watch: 0, hover: false, lookAt: null, mood: null, say: null, jolt: null, from: null, shown: null, out: null, high: 0,
        poked: -1e9, pokes: 0, dug: 0, thud: 0, pain: 0, top: 0, calm: 0, since: 0, dizzy: 0, hushed: 0, snowy: 0, bloom: 0, shy: 0, bent: 0, fright: 0, scared: 0, zed: 0, grabbed: 0, body: null, leap: null, walk: null, act: null, site: null, date: null, remote: null, leaving: false, lazy: me ? 0 : 1 + Math.random() * 8, rest: 0, sleep: 0,
        bounce: spring(0, 190, 12), nod: spring(0, 220, 14), tilt: spring(0, 120, 9), brolly: spring(0, 120, 13), limp: [0, 1, 2, 3].map(i => spring(0, 130 + i * 18, 9)), life: { next: now + (me ? 700 : rand(1500, 5000)), hobby: me ? mine : null, back: 0, tired: 0, past: [] } };
      folk.set(id, f); bind(f); return f;
    }

    return {
      hit,
      boxes() { const b = box(); if (!b.width || !W) return []; return [...folk.values()].filter(f => f.image).map(f => { const x = b.left + (f.body ? f.body.x : f.x) * S, y = b.top + (f.body ? f.body.y + MID : f.y) * S; return { x0: x - 18 * S, x1: x + 18 * S, y0: y - 42 * S, y1: y }; }); },
      positions() {
        const b = box(); if (!b.width || !W) return [];
        return [...folk.values()].filter(f => f.image).map(f => { const x = f.body ? f.body.x : f.x, y = f.body ? f.body.y : f.y - 12; return { id: f.id, me: f.me, x: b.left + x * S, y: b.top + y * S, feet: b.top + (f.body ? f.body.y + MID : f.y) * S, standing: f.state === 'stand', sleeping: f.sleep > .6, dir: f.dir, busy: !!f.act }; });
      },
      people: () => W ? [...folk.values()].filter(f => f.image).map(f => { const x = f.body ? f.body.x : f.x, y = f.body ? f.body.y + MID : f.y; return { id: f.id, me: f.me, x, y, top: f.out && f.state === 'stand' ? f.high : y - TALL, dir: f.dir, standing: f.state === 'stand', walking: !!f.walk, sleeping: f.sleep > .6, act: busyWith(f)?.kind || null, shade: f.brolly.x > .6 && f.shade ? f.shade : null }; }) : [],
      pools: () => { const list = []; for (const f of folk.values()) { const s = f.site; if (s?.kind === 'fish' && !s.shared) list.push({ x0: s.cx - 18, x1: s.cx + 18, y: ground(s.cx), kind: s.pool }); } return list; },
      push: (id, vx, vy) => shove(folk.get(id), vx / S, vy / S),
      blast(x, y, radius) {
        const b = box(), cx = (x - b.left) / S, cy = (y - b.top) / S, reach = radius / S;
        for (const f of folk.values()) { const hx = f.body ? f.body.x : f.x, hy = f.body ? f.body.y : f.y - MID, d = Math.hypot(hx - cx, hy - cy); if (d > reach) continue; const k = (1 - d / reach) * 6.5 + 2.4; shove(f, (Math.sign(hx - cx) || 1) * k, -k * .9); }
      },
      debris,
      event(name, x, y = 0) {
        const now = performance.now();
        for (const f of folk.values()) {
          if (!f.image || f.state !== 'stand' || f.leap || f.sleep > .6) continue;
          if (name === 'thunder') { if (f.act?.hobby || Math.random() < .6) { hop(f, 9, 260); feel(f, 'scared', 1500); } else { stop(f, now); f.walk = null; begin(f, 'cower', now, { ms: 1800 }); } }
          else if (name === 'rain') { feel(f, 'worry', 1600); if (Math.random() < .6) say(f, 'rain', 1700); }
          else if (name === 'clear') { feel(f, 'joy', 2000); if (Math.random() < .6) say(f, 'sun', 1700); }
          else if (name === 'boom') { feel(f, 'scared', 1700); hop(f, 8, 260); }
          else if (free(f)) { f.lookAt = { x, y, until: now + 2600 }; face(f, x); stop(f, now); begin(f, name === 'star' ? 'point' : 'watch', now, name === 'star' ? { up: 1, icon: 'star', mood: 'star' } : { ms: rand(1900, 2900) }); }
          else { f.lookAt = { x, y, until: now + 1600 }; feel(f, 'wow', 1300); }
        }
        wake();
      },
      react(id, mood, ms) { const f = folk.get(id); if (!f || f.state !== 'stand') return; feel(f, { surprised: 'wow', scared: 'scared', angry: 'angry', laugh: 'laugh', love: 'love', happy: 'happy' }[mood] || 'wow', ms); if (mood === 'surprised' || mood === 'scared') hop(f, 6, 260); },
      hobby(id, kind) { const f = folk.get(id); if (!f) return; if (f.act) stop(f, performance.now(), 'reset'); f.walk = f.site = null; Object.assign(f.life, { hobby: kind, back: 0, next: 0, tired: 0 }); wake(); },
      flat: id => { const f = folk.get(id), s = f?.site; return !!s && (s.kind !== 'fish' || Math.abs(ground(f.x) - ground(s.cx)) <= 1.5); },
      doing: id => { const f = folk.get(id); return f ? { act: f.act?.kind || null, walking: !!f.walk, site: f.site?.kind || null, pool: f.site?.kind === 'fish' ? f.site.pool : null, hobby: f.life.hobby || null, x: Math.round(f.x), y: Math.round(f.y), dir: f.dir, state: f.state, leap: !!f.leap, to: f.walk ? Math.round(f.walk.to) : null, seat: f.site ? Math.round(f.site.sx) : null, mood: f.mood && performance.now() < f.mood.until ? f.mood.name : null } : null; },
      go: (id, x, run) => { const f = folk.get(id); if (f && f.state === 'stand') { stop(f, performance.now(), 'poke'); go(f, x, performance.now(), null, { run }); } },
      begin: (id, kind, more) => { const f = folk.get(id); if (f && f.state === 'stand') { stop(f, performance.now(), 'poke'); begin(f, kind, performance.now(), more); } },
      dance(id) { const f = folk.get(id); if (!f || f.state !== 'stand') return; const now = performance.now(); stop(f, now, 'poke'); f.walk = f.leaving ? f.walk : null; begin(f, 'dance', now, { ms: 3400 }); window.osySound?.play('joined'); },
      wave(id, note) { const f = folk.get(id); if (!f || f.state !== 'stand') return; const now = performance.now(); if (!f.act?.sits) { stop(f, now, 'poke'); f.walk = f.leaving ? f.walk : null; begin(f, 'wave', now); } else feel(f, 'joy', 1800); f.watch = now + 4000; if (note) noteFor(f, note); window.osySound?.play('wave'); wake(); },
      struck(id, msg, note) {
        const f = folk.get(id); if (!f) return;
        const num = (v, max) => clamp(Number(v) || 0, -max, max), power = clamp(num(msg?.r, 12) / 6, .6, 1.7);
        if (shove(f, num(msg?.vx, 60) / S / 2 * 1.6 * power, num(msg?.vy, 60) / S / 2 * power - 1.6 * power)) { f.snowy = performance.now() + 2600; sound('thud', .6); if (note) noteFor(f, note); }
      },
      set(people) {
        measure();
        const alive = new Set(people.map(p => p.id)), now = performance.now();
        for (const [id, f] of folk) {
          if (alive.has(id)) { if (f.leaving) { f.leaving = false; f.walk = null; } continue; }
          if (f.leaving) continue;
          if (settled && f.image && f.state === 'stand' && W) { if (f.act) stop(f, now); f.leaving = true; f.walk = null; f.rest = f.sleep = 0; } else { f.node.remove(); folk.delete(id); }
        }
        people.forEach((p, i) => {
          let f = folk.get(p.id); const side = i % 2 ? -1 : 1;
          if (!f) {
            const wide = W || 300, x = Math.round(wide * home + side * Math.ceil(i / 2) * Math.min(46, wide * .15)); f = add({ id: p.id, me: !!p.me, x }); f.dir = p.me ? 1 : -side; f.turn = f.want = f.dir * 4;
            if (settled && !p.me && W) { f.x = f.px = x < W / 2 ? -26 : W + 26; enter(f, x, now); setTimeout(() => noteFor(f, t('{{name}} пришёл в гости', { name: p.name || p.label })), 50); }
          }
          const slim = !!p.slim; if (f.image && f.slim !== slim) f.model = MINI.model(f.image, slim); f.slim = slim;
          f.node.classList.toggle('me', !!p.me); f.node.classList.toggle('joinable', !!p.join); f.label = p.label; caption(f, f.note); f.node.setAttribute('aria-label', p.label);
          if (f.skin !== p.skin) { f.skin = p.skin; dress(f, p.skin); }
        });
        if (W) setTimeout(() => { settled = true; }, 1500);
        wake();
      },
      place(healed) {
        if (!measure() || healed) return wake();
        const span = A.span(); let i = 0;
        for (const f of folk.values()) { const step = span ? Math.min(40, (span[1] - span[0]) / Math.max(1, folk.size)) : 46, out = span && (f.x < span[0] || f.x > span[1]); settle(f, out ? W * home + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * step : f.x); i++; }
        fx.clear(); falling.length = flying.length = 0; wake();
      },
      toss(id, msg, note) {
        const f = folk.get(id), num = (v, max) => clamp(Number(v) || 0, -max, max);
        if (!f?.image || !msg || !/^\w{4,12}$/.test(msg.g || '') || !Array.isArray(msg.p) || (f.state === 'drag' && !f.remote)) return;
        const n = Math.round(num(msg.n, 9999)), now = performance.now();
        if (f.remote?.g !== msg.g) f.remote = { g: msg.g, n: -1, on: false, grab: clamp(Math.round(num(msg.k, 6)), 0, 6), q: [], t: 0, clock: 0, end: null, note };
        const r = f.remote; if (n <= r.n) return;
        r.n = n; r.touched = now; r.t = Math.max(r.t, r.clock);
        for (const step of msg.p.slice(0, 100)) { if (!Array.isArray(step)) continue; r.t += clamp(Number(step[0]) || 0, 1, 1500); r.q.push({ t: r.t, x: num(step[1], 3000), y: num(step[2], 3000) }); }
        if (Array.isArray(msg.v)) r.end = [num(msg.v[0], MAX_SPEED), num(msg.v[1], MAX_SPEED)];
        wake();
      },
    };
  }
  window.osyFolk = { create };
})();
