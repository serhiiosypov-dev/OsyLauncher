(() => {
  const { clamp, rand, pick, ease, pop } = window.osyArt;
  const wave = (T, hz, shift = 0) => Math.sin((T * hz + shift) * Math.PI * 2);
  function track(T, keys, how = ease) {
    if (T <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (T < keys[i][0]) { const [a, v] = keys[i - 1], [b, w] = keys[i]; return v + (w - v) * how((T - a) / (b - a || 1)); }
    return keys.at(-1)[1];
  }
  const snap = t => pop(clamp(t, 0, 1));
  const cue = (a, T, at, every = 0) => { const was = a.was ?? -1; return every ? Math.floor((T - at) / every) > Math.floor((was - at) / every) && T >= at : was < at && T >= at; };
  const arm = (p, name, r, x = 0, y = 0, more) => { p[name] = { ...p[name], r, x, y, ...more }; };
  const both = (p, r, more) => { arm(p, 'armN', r, 0, 0, more); arm(p, 'armF', r, 0, 0, more); };
  const cheer = (p, k, wobble = 0) => { arm(p, 'armN', 2.5 * k + wobble, -3 * k, 0, { over: k > .4 }); arm(p, 'armF', -2.5 * k + wobble, 4 * k, 0, { over: k > .4 }); };

  const FOOD = [['apple', '#e8333f', '#ffe9c9'], ['cake', '#ffffff', '#d98a4a'], ['meat', '#d9603f', '#9a3524']];
  const CATCH = { water: [['fish', 'joy', 5], ['fish', 'star', 3], ['boot', 'bored', 2], ['diamond', 'star', .5]], lava: [['fire', 'wow', 3], ['fish', 'joy', 4], ['skull', 'scared', 1.4], ['diamond', 'star', .6]], void: [['star', 'star', 3], ['diamond', 'star', 1], ['ask', 'think', 2], ['fish', 'joy', 3]] };
  const chance = list => { let r = Math.random() * list.reduce((s, v) => s + v[2], 0); for (const v of list) if ((r -= v[2]) <= 0) return v; return list[0]; };
  const THOUGHTS = ['diamond', 'heart', 'fish', 'house', 'pickaxe', 'ask', 'note', 'cake', 'star', 'creeper', 'sword', 'apple', 'flower'];
  const TALK = ['haha', 'heart', 'diamond', 'pickaxe', 'fish', 'cake', 'creeper', 'house', 'sun', 'star', 'sword', 'note', 'ask', 'bang', 'meat', 'flower', 'skull', 'gift'];

  const DANCES = {
    jump(p, T) { const b = T * 2.2, k = Math.abs(Math.sin(b * Math.PI)), left = Math.floor(b) % 2; p.up += k * 6; p.sy *= .92 + k * .14; arm(p, 'armN', left ? 2.6 : .5, left ? -3 : 0, 0, { over: left }); arm(p, 'armF', left ? -.5 : -2.6, left ? 0 : 4, 0, { over: !left }); p.head.r += (left ? -.1 : .1); p.legN.r = left ? .3 : -.2; p.legF.r = left ? -.2 : .3; },
    sway(p, T) { const s = wave(T, 1.1); p.lean += s * .09; p.head.r -= s * .14; p.head.x += s * 2; arm(p, 'armN', s * 1.1, 0, 0, {}); arm(p, 'armF', s * 1.1, 0, 0, {}); p.chest.x -= s * 1.6; p.up += Math.abs(wave(T, 1.1, .25)) * 1.5; },
    spin(p, T, f) { const step = Math.floor(T * 9) % 8, turns = [4, 2, 0, -2, -4, -2, 0, 2]; p.turn = turns[step] * f.dir; if (step > 2 && step < 7) p.dir = -f.dir; cheer(p, .82); p.up += Math.abs(wave(T, 2.2)) * 3; },
    robot(p, T) { const s = Math.floor(T * 3.2) % 4; arm(p, 'armN', [-1.57, 0, 1.57, 0][s], 0); arm(p, 'armF', [0, -1.57, 0, -2.6][s], [0, 0, 0, 3][s], 0, { over: s === 3 }); p.turn = [4, 0, -2, 0][s] * p.dir; p.head.y += s % 2; p.face = { mouth: 'flat' }; p.lean += [0, .05, 0, -.05][s]; },
    bang(p, T) { const k = Math.max(0, wave(T, 2.4)); p.head.r += k * .38; p.head.x += k * 3; p.head.y += k * 2; p.crouch += 1 + k; arm(p, 'armN', .5 + k * .3); arm(p, 'armF', -1.2 - k * .5, 2); p.lean += .06; p.face = { eyes: 'happy', mouth: 'open' }; },
    floss(p, T) { const s = wave(T, 1.8) > 0 ? 1 : -1; p.chest.x += s * 2; p.legN.x = p.legF.x = s; arm(p, 'armN', s * .95, 0, 0, { over: Math.floor(T * 1.8) % 2 }); arm(p, 'armF', s * .95); p.head.x -= s; p.head.r -= s * .05; },
    moonwalk(p, T, f) { const s = wave(T, 1.4); p.lean += .1; p.legN.r = .45 * s; p.legF.r = -.45 * s; p.legN.x = -2 * s; p.up += Math.max(0, s) * .8; arm(p, 'armN', .3 - s * .5); arm(p, 'armF', -2.6, 3, 0, { over: 1 }); p.head.r += .12; p.head.y += 1; p.face = { eyes: 'half', mouth: 'smirk' }; },
    twist(p, T) { const s = wave(T, 2); p.crouch += 1.5 + Math.abs(wave(T, .5)) * 2.5; p.chest.x += s * 1.8; p.legN.r = s * .35; p.legF.r = s * .35; arm(p, 'armN', -1.2 + s * .6, 5, 0, { over: 1 }); arm(p, 'armF', -1.2 - s * .6, 1); p.head.x -= s * 1.5; },
    kick(p, T) { const n = Math.floor(T * 2.6), k = Math.abs(wave(T, 1.3)); p.crouch += 4; p.up += k * 3; if (n % 2) { p.legN.r = -1.25 * k; } else p.legF.r = -1.25 * k; arm(p, 'armN', -1.25, 6, 2, { over: 1 }); arm(p, 'armF', -1.15, 1, 2); p.head.r += n % 2 ? .06 : -.06; p.face = { eyes: 'happy', mouth: 'laugh', blush: 1 }; },
    disco(p, T, f) { const up = Math.floor(T * 1.7) % 2; arm(p, 'armN', up ? 2.5 : -.8, up ? -3 : 5, 0, { over: 1 }); arm(p, 'armF', up ? .6 : -.4); p.lean += up ? -.08 : .1; p.turn = up ? 0 : f.dir * 4; p.up += Math.abs(wave(T, 1.7)) * 3; p.legN.r = up ? .35 : 0; p.face = { eyes: up ? 'star' : 'happy', mouth: 'open' }; },
  };

  const ACTS = {
    look: { ms: [3600, 5200], run(f, a, T, p) {
      p.turn = f.dir * track(T, [[.2, 4], [.42, 1], [.9, 0], [1.05, -4], [1.9, -4], [2.05, 4], [5, 4]]); p.face.gx = track(T, [[.05, 1], [.3, -1], [1.7, -1], [1.95, 1]]) * f.dir;
      if (T > 2.1 && T < 3.6) { arm(p, 'armF', -2.55, 1, 2, { over: 1 }); p.lean += .07; p.face = { eyes: 'squint', gx: f.dir }; }
    } },
    think: { ms: [6200, 10500], run(f, a, T, p, E) {
      arm(p, 'armN', -2.5, 9, 3, { over: 1 }); p.head.r += .05 + wave(T, .16) * .05; p.lean += .02; p.face = { ...E.MOODS.think, gx: f.dir * (.3 + wave(T, .11) * .7) };
      if (T % 3.4 > 2.2) p.legF.r = wave(T, 2.5) > 0 ? -.35 : 0;
      a.idea ??= pick(THOUGHTS);
      if (cue(a, T, .7, 5.6)) E.say(f, 'dots', 1500, 'think');
      if (cue(a, T, 2.3, 5.6)) { E.say(f, a.idea, 2600, 'think'); a.idea = pick(THOUGHTS.filter(x => x !== a.idea)); }
      const c = (T - 4.6) % 11.2; if (T > 4.6 && c < 1) { p.up += Math.sin(clamp(c / .45, 0, 1) * Math.PI) * 9; arm(p, 'armN', 0); arm(p, 'armF', -2.7, 4, 0, { over: 1 }); p.face = E.MOODS.star; if (cue(a, T, 4.6, 11.2)) { E.say(f, 'bang', 900, 'shout'); f.bounce.kick(3); } }
    } },
    stretch: { ms: [2700, 2700], run(f, a, T, p, E) {
      const k = track(T, [[0, 0], [.25, -.12], [.8, 1], [1.7, 1], [2, 0]]); if (k > 0) cheer(p, k * 1.12); p.sy *= 1 + k * .11; p.sx *= 1 - k * .05; p.head.r -= k * .1; p.turn = f.dir * 2;
      p.face = T < 2 ? E.MOODS.yawn : E.MOODS.calm; if (T > 2 && T < 2.5) { p.head.r += wave(T, 6) * .09; }
    } },
    yawn: { ms: [2300, 2300], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.5, 1], [1.5, 1], [1.9, 0]]); p.head.r -= k * .13; p.face = T < 1.8 ? E.MOODS.yawn : E.MOODS.sleepy; arm(p, 'armF', -2.1 * k, 2 * k, 3 * k, { over: k > .5 }); } },
    eat: { ms: [4700, 4700], run(f, a, T, p, E) {
      a.food ??= pick(FOOD); const bite = [.9, 1.8, 2.7].findIndex(t => T > t - .16 && T < t + .1), k = track(T, [[0, 0], [.4, 1], [3, 1], [3.3, 0]]);
      if (k > 0) arm(p, 'armN', -1.75 * k, (bite >= 0 ? 12 : 10) * k, k, { over: k > .3, free: 1, item: T < 2.75 ? a.food[0] : null, top: 1, k: T < .9 ? 1 : T < 1.8 ? .85 : .65, iy: -2 });
      p.face = T > 3.1 ? E.MOODS.tasty : bite >= 0 ? { mouth: 'open' } : T > 1 ? E.MOODS.chew : { mouth: 'smile' }; if (bite >= 0) p.head.r += .1;
      for (const t of [.95, 1.85, 2.75]) if (cue(a, T, t)) E.fx.burst(...E.mouth(f), a.food.slice(1), 7, 26, .6, 160);
      if (T > 3.3) { arm(p, 'armN', -1.1, 6, 2 + wave(T, 2.5), { over: 1 }); if (cue(a, T, 3.4)) E.say(f, 'heart', 1100); }
    } },
    drink: { ms: [5600, 5600], run(f, a, T, p, E) {
      const sip = (T > 1.2 && T < 2) || (T > 3.2 && T < 4.1), k = track(T, [[0, 0], [.4, 1], [5, 1], [5.4, 0]]);
      arm(p, 'armN', -1.7 * k, (sip ? 12 : 8) * k, (sip ? 0 : 3) * k, { over: 1, free: 1, item: 'mug', top: 1, iy: -2, ir: sip ? -.5 : 0 }); p.head.r -= sip ? .12 : 0; p.face = sip ? { eyes: 'closed' } : T > 4.1 ? E.MOODS.happy : {};
      if (cue(a, T, .3, .5) && !sip) { E.fx.one('puff', f.x + f.dir * rand(17, 21), f.y - 15, { vy: -12, life: .9, shrink: true }); } if (cue(a, T, 4.2)) E.fx.one('puff', ...E.mouth(f), { vx: f.dir * 12, vy: -3, life: .8, shrink: true, big: true });
    } },
    read: { sits: 1, ms: [13000, 19000], run(f, a, T, p, E) {
      const page = T % 3.4, flip = page > 3.1, mood = a.mood ||= 'calm'; if (cue(a, T, 1.6, 3.4)) a.mood = pick(['laugh', 'wow', 'sad', 'calm', 'happy', 'calm', 'scared', 'love']); if (cue(a, T, 0, 3.4)) { a.mood = 'calm'; }
      arm(p, 'armF', -1.2, 0, 1); arm(p, 'armN', -1.25 - (flip ? .5 : 0), 9 + (flip ? 2 : 0), 0, { over: 1, free: 1, item: 'book', top: 1, iy: -1, ix: 1 }); p.head.r += .06; p.head.y += 1; p.turn = f.dir * 3;
      p.face = a.mood === 'calm' ? { gy: 1, gx: (page * 1.6 % 1) * 2 - 1 } : E.MOODS[a.mood]; if (flip && cue(a, T, 3.12, 3.4)) E.sound('page');
    } },
    guitar: { ms: [9000, 14000], run(f, a, T, p, E) {
      const strum = wave(T, 3.2), beat = Math.abs(wave(T, .8)); arm(p, 'armN', -.75 + strum * .28, 7, -1, { over: 1, free: 1, item: 'guitar', top: 0, iy: 1 }); arm(p, 'armF', -1.5, 1, 0);
      p.head.r += wave(T, .8) * .1; p.up += beat * 1.6; p.lean += wave(T, .4) * .04; p.legF.r = beat > .7 ? -.25 : 0; p.face = Math.floor(T / 3) % 2 ? E.MOODS.joy : { eyes: 'closed', mouth: 'smile' };
      if (cue(a, T, .4, .62)) E.fx.notes(f.x + rand(-8, 16) * f.dir, f.y - 40, 1); if (cue(a, T, .5, .31)) E.sound('pluck', pick([0, 2, 4, 7, 9, 12])); if (cue(a, T, .8, 2)) E.event('dance', f);
    } },
    whistle: { ms: [4200, 6500], run(f, a, T, p, E) { p.lean += wave(T, .7) * .04; p.up += Math.abs(wave(T, .7)) * 1.4; both(p, .35); p.face = E.MOODS.whistle; p.head.r += wave(T, .35) * .07; if (cue(a, T, .5, .7)) E.fx.notes(f.x + f.dir * 20, f.y - 26, 1); } },
    laugh: { ms: [2600, 2600], run(f, a, T, p, E) { const s = Math.abs(wave(T, 3.4)); p.sy *= 1 - s * .06; p.head.r -= .1 - s * .05; p.lean -= .04; arm(p, 'armN', -1.1, 6, 1, { over: 1 }); arm(p, 'armF', -.8 - s * .4); p.face = E.MOODS.laugh; if (cue(a, T, .1)) E.say(f, 'haha', 2000); if (cue(a, T, .1)) E.sound('giggle'); } },
    sneeze: { ms: [2900, 2900], run(f, a, T, p, E) {
      const wind = track(T, [[.2, 0], [.5, .4], [.8, .35], [1.1, .8], [1.4, .75], [1.65, 1.15], [1.72, -1], [2.1, -.3], [2.5, 0]]); p.head.r -= wind * .22; p.lean -= wind * .06; if (wind < -.5) { p.up += 3; p.sx *= 1.08; }
      p.face = T < 1.68 ? E.MOODS.sneeze : T < 2.1 ? E.MOODS.pain : E.MOODS.shy; if (T < 1.7) both(p, -.4 - wind * .4);
      if (cue(a, T, 1.7)) { const [x, y] = E.mouth(f); for (let i = 0; i < 9; i++) E.fx.add({ shape: 'puff', x, y, vx: f.dir * rand(20, 90), vy: rand(-24, 14), life: rand(.3, .7), drag: .06, shrink: true }); f.bounce.kick(-5); E.sound('achoo'); E.event('sneeze', f); }
      if (T > 2.2) arm(p, 'armN', -2.2, 11, 3, { over: 1 });
    } },
    flip: { ms: [1900, 1900], run(f, a, T, p, E) {
      const k = clamp((T - .28) / .62, 0, 1); if (T < .28) { p.crouch += 3 * ease(T / .28); both(p, .8); } else if (k < 1) { p.up += Math.sin(k * Math.PI) * 34; p.spin = -Math.PI * 2 * ease(k); p.legN.r = -.7; p.legF.r = -.9; both(p, -.6); p.face = E.MOODS.effort; }
      else { cheer(p, track(T, [[.95, 0], [1.1, 1], [1.7, 1], [1.9, 0]])); p.face = E.MOODS.star; } if (cue(a, T, .28)) { E.fx.dust(f.x, f.y, 4); E.sound('hop'); } if (cue(a, T, .9)) { f.bounce.kick(-7); E.fx.dust(f.x, f.y, 6); E.sound('thud', .3); }
    } },
    greet: { ms: [1300, 1300], run(f, a, T, p, E) { p.crouch += T < 1.1 && Math.floor(T * 7) % 2 === 0 ? 3 : 0; p.lean += p.crouch ? .07 : 0; p.face = E.MOODS.happy; } },
    shiver: { ms: [2200, 3200], run(f, a, T, p, E) { p.shake = Math.floor(T * 24) % 2 ? .6 : -.6; arm(p, 'armN', -1.3, 6, 1, { over: 1 }); arm(p, 'armF', -1.2, -2, 1); p.crouch += 1; p.face = { ...E.MOODS.worry, mouth: 'teeth' }; if (cue(a, T, .5, .9)) E.fx.one('puff', ...E.mouth(f), { vx: f.dir * 9, vy: -5, life: .9, shrink: true }); } },
    phew: { ms: [1700, 1700], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.3, 1], [1.2, 1], [1.5, 0]]); arm(p, 'armN', -2.5 * k, 10 * k, k, { over: k > .4 }); p.face = { eyes: 'closed', mouth: 'open' }; p.head.r += .05; if (cue(a, T, .2)) E.fx.one('drop', f.x - f.dir * 12, f.y - 36, { vx: -f.dir * 14, vy: -18, grav: 120, sway: undefined }); if (cue(a, T, .8)) E.fx.one('puff', ...E.mouth(f), { vx: f.dir * 14, vy: 2, life: .7, shrink: true }); } },
    shrug: { ms: [1500, 1500], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.2, 1], [1.1, 1], [1.4, 0]], snap); arm(p, 'armN', 1.5 * k, -1, -2 * k); arm(p, 'armF', -1.5 * k, 1, -2 * k); p.head.r += .14 * k; p.turn = f.dir * 1; p.face = E.MOODS.smug; if (cue(a, T, .15)) E.say(f, 'ask', 1200); } },
    mine: { ms: [6200, 8800], run(f, a, T, p, E) {
      const c = T % .74, end = a.until === Infinity ? 1e9 : (a.until - a.t0) / 1000 - 1.5;
      if (T < end) {
        const r = track(c, [[0, -.8], [.34, -2.7], [.46, -2.75], [.54, -.55], [.62, -.7], [.74, -.8]]); arm(p, 'armN', r, 5, 0, { over: 1, item: 'pickaxe', ir: 1.25 }); arm(p, 'armF', r * .5); p.lean += track(c, [[0, .05], [.4, -.09], [.54, .15], [.74, .05]]); p.face = c > .42 && c < .62 ? E.MOODS.effort : E.MOODS.focus;
        if (cue(a, T, .54, .74)) { const x = f.x + f.dir * 19; E.fx.burst(x, E.ground(x) - 1, E.colors(x), 9, 70, .7, 260); E.sound('dig', 'stone'); }
      } else { a.found ??= Math.random() < .6; const k = T - end; if (cue(a, T, end + .1)) { E.say(f, a.found ? 'diamond' : 'no', 1400, a.found ? 'shout' : 'say'); if (a.found) E.sound('star'); } p.face = a.found ? E.MOODS.star : E.MOODS.sad; if (a.found) { cheer(p, 1); p.up += Math.abs(wave(k, 1.6)) * 6; } else p.head.r += .08; }
    } },
    sword: { ms: [3400, 3400], run(f, a, T, p, E) {
      const r = track(T, [[0, 0], [.35, -2.6], [.55, -2.7], [.64, -.5], [.95, -.4], [1.2, -2.7], [1.3, -2.7], [1.4, -.5], [1.7, -.4], [2, -2.7], [3, -2.7], [3.4, 0]]); arm(p, 'armN', r, 6, 0, { over: 1, item: 'sword', ir: 1.3, tx: 9, ty: -9 }); p.lean += track(T, [[0, 0], [.5, -.1], [.64, .16], [1.2, -.1], [1.4, .16], [2, 0]]); p.face = T < 1.9 ? E.MOODS.angry : E.MOODS.cool; if (T > 2 && T < 2.4) p.spin = 0;
      for (const t of [.6, 1.36]) if (cue(a, T, t)) { E.fx.add({ swish: f.dir, x: f.x + f.dir * 22, y: f.y - 16, life: .2 }); E.sound('swing'); } if (cue(a, T, 2.05)) E.fx.one('star', f.x + f.dir * 20, f.y - 40, { life: .7, big: true });
    } },
    gaze: { flat: 1, ms: [9000, 15000], run(f, a, T, p, E) { p.lie = 1; arm(p, 'armN', .1, 7, 0); arm(p, 'armF', T % 6 > 3.6 ? -1.5 + wave(T, .8) * .15 : -.2, -4); p.legN.r = -.1; p.legF.r = -.35 + wave(T, .5) * .12; p.face = T % 6 > 3.6 ? E.MOODS.wow : { gy: -1, gx: wave(T, .13), mouth: 'smile' }; if (cue(a, T, 3.7, 6)) E.say(f, E.night() ? 'star' : pick(['sun', 'heart', 'cake', 'fish']), 2000, 'think'); } },
    flower: { ms: [4600, 4600], run(f, a, T, p, E) {
      if (T < .9) { const k = Math.sin(clamp(T / .9, 0, 1) * Math.PI); p.crouch += 4 * k; p.lean += .14 * k; arm(p, 'armN', -.9 * k, 7 * k, 2 * k, { over: 1 }); p.face = { gy: 1 }; if (cue(a, T, .5)) E.fx.burst(f.x + f.dir * 13, f.y - 2, ['#6cc04a', '#3e8a35'], 6, 22, .5, 120); }
      else { const sniff = T > 1.4 && T < 2.6; arm(p, 'armN', -1.65, sniff ? 11 : 8, sniff ? 1 : 2, { over: 1, free: 1, item: 'flower', top: 1 }); p.face = sniff ? { eyes: 'closed', mouth: 'smile', blush: 1 } : E.MOODS.shy; if (cue(a, T, 2.7)) E.fx.hearts(f.x, f.y - 42, 2); }
      if (cue(a, T, 3.2)) E.gift(f);
    } },
    dance: { ms: [4200, 7600], run(f, a, T, p, E) { a.style ||= pick(Object.keys(DANCES)); p.face = Math.floor(T * 1.1) % 3 ? E.MOODS.joy : E.MOODS.laugh; DANCES[a.style](p, T, f); if (cue(a, T, .3, .8)) E.fx.notes(f.x + rand(-14, 14), f.y - 42, 1); if (cue(a, T, .6, 2)) E.event('dance', f); if (cue(a, T, 3.2, 3.2)) a.style = pick(Object.keys(DANCES)); } },
    wave: { ms: [1700, 1700], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.18, 1], [1.4, 1], [1.65, 0]]); arm(p, 'armN', (2.35 + wave(T, 3.4) * .34) * k, -3 * k, 0, { over: k > .3 }); p.up += T < .36 ? Math.sin(T / .36 * Math.PI) * 6 : 0; p.head.r += wave(T, 1.7) * .05; p.turn = f.dir * 2; p.face = E.MOODS.joy; } },
    point: { ms: [2600, 2600], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.16, 1], [2.2, 1], [2.5, 0]], snap); arm(p, 'armF', -(a.up ? 2.45 : 1.6) * k, (a.up ? 3 : 1) * k, 0, { over: a.up }); p.face = { ...E.MOODS[a.mood || 'wow'], gx: f.dir, gy: a.up ? -1 : 0 }; p.armF.x += 2 * k; p.lean += .04 * k; if (cue(a, T, .1)) { E.say(f, a.icon || 'bang', 1300, 'shout'); f.bounce.kick(3); } } },

    clap: { ms: [2200, 3000], run(f, a, T, p, E) { const k = Math.abs(wave(T, 2.4)); arm(p, 'armN', -1.3 - k * .32, 8, 0, { over: 1 }); arm(p, 'armF', -1.72 + k * .32, -2, 0, { over: 1 }); p.up += Math.abs(wave(T, 1.2)) * 2.4; p.face = E.MOODS.joy; if (cue(a, T, .1, .21)) E.sound('clap'); } },
    cry: { ms: [3400, 4800], run(f, a, T, p, E) { const s = Math.abs(wave(T, 2.2)); p.head.r += .16 + s * .03; p.head.y += 1.5; p.crouch += 1.5; p.sy *= 1 - s * .03; if (T % 2.4 > 1.4) { arm(p, 'armN', -2.35, 11, 3, { over: 1 }); arm(p, 'armF', -2.2, 2, 3, { over: 1 }); } else both(p, -.2); p.face = E.MOODS[T % 2.4 > 1.2 ? 'cry' : 'sob']; if (cue(a, T, .2, .3)) E.fx.one('drop', f.x + rand(-9, 9), f.y - 22, { vx: rand(-10, 10), vy: -8, grav: 130, sway: undefined }); if (cue(a, T, .3)) E.say(f, 'broken', 1800); } },
    facepalm: { ms: [2400, 2400], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.22, 1], [1.8, 1], [2.2, 0]], snap); arm(p, 'armN', -2.75 * k, 13 * k, -4 * k, { over: k > .3 }); p.head.r += .16 * k; p.lean += .03 * k; p.head.x += wave(T, 1.4) * k * .6; p.face = E.MOODS[T < 1.8 ? 'disgust' : 'grump']; if (cue(a, T, .22)) { E.sound('splat', .15); E.say(f, 'dots', 1500); } } },
    tap: { ms: [3600, 5600], run(f, a, T, p, E) { p.legN.r = Math.max(0, wave(T, 2.2)) * -.32; arm(p, 'armN', -1.2, 6, 1, { over: 1 }); arm(p, 'armF', -1.25, -3, 1, { over: 1 }); p.head.r += T % 3 > 2 ? .12 : -.02; p.face = { ...E.MOODS.bored, gx: T % 3 > 2 ? f.dir : -f.dir * .4 }; if (cue(a, T, 1.9, 3.4)) E.say(f, 'dots', 1300, 'think'); } },
    dust: { ms: [2300, 2300], run(f, a, T, p, E) { const s = wave(T, 3); if (T < 1) { arm(p, 'armN', -.9 + s * .4, 5, 1, { over: 1 }); arm(p, 'armF', -.2); p.head.r += .1; } else if (T < 1.8) { arm(p, 'armF', -1 - s * .4, 0, 1); arm(p, 'armN', .1); p.head.r += .1; p.lean += .05; } else { p.sy *= 1.03; } p.face = T < 1.8 ? { gy: 1 } : E.MOODS.proud; if (cue(a, T, .2, .33) && T < 1.8) E.fx.dust(f.x + rand(-7, 7), f.y - rand(6, 16), 2); } },
    warm: { ms: [2800, 3600], run(f, a, T, p, E) { const s = wave(T, .9); p.lean += s * .12; p.head.r -= s * .1; arm(p, 'armN', s > 0 ? 2.5 : -.9, s > 0 ? -3 : 4, 0, { over: 1 }); arm(p, 'armF', s > 0 ? -.8 : -2.5, s > 0 ? 0 : 4, 0, { over: s < 0 }); p.turn = 0; p.face = E.MOODS.brave; } },
    bow: { ms: [2000, 2000], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.45, 1], [1.1, 1], [1.6, 0]]); p.lean += k * .5; p.head.r += k * .22; arm(p, 'armN', -1.1 * k, 6 * k, k, { over: k > .4 }); arm(p, 'armF', .9 * k); p.face = k > .3 ? { eyes: 'closed', mouth: 'smile' } : E.MOODS.happy; } },
    salute: { ms: [1900, 1900], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.16, 1], [1.4, 1], [1.6, 0]], snap); arm(p, 'armN', -2.5 * k, 8 * k, -2 * k, { over: k > .3 }); p.sy *= 1 + .03 * k; p.turn = f.dir * 2; p.face = E.MOODS.brave; if (cue(a, T, .16)) f.bounce.kick(2); } },
    pushup: { ms: [5200, 6800], run(f, a, T, p, E) { const k = (Math.cos(T * 3.4) + 1) / 2; p.lean += 1.12 - k * .12; p.up -= 1 - k * 4; p.crouch += 2; arm(p, 'armN', -1.35 - k * .1, 3, 2, { over: 1 }); arm(p, 'armF', -1.35, 0, 2); p.legN.r = .12; p.legF.r = .06; p.head.r -= .5; p.face = E.MOODS[T > 4 ? 'effort' : 'brave']; if (cue(a, T, 1, .92)) E.fx.one('drop', f.x + f.dir * 15, f.y - 14, { vx: f.dir * 8, vy: -14, grav: 120, sway: undefined }); if (cue(a, T, 3.4)) E.say(f, 'sweat', 1300); } },
    jacks: { ms: [3600, 4800], run(f, a, T, p) { const k = Math.abs(wave(T, 1)); cheer(p, k); p.legN.r = .5 * k; p.legF.r = -.5 * k; p.up += Math.abs(wave(T, 2)) * 5; p.turn = 0; p.face = { eyes: k > .5 ? 'happy' : 'open', mouth: 'open' }; } },
    karate: { ms: [3200, 3200], run(f, a, T, p, E) {
      const hits = [.5, 1, 1.7], n = hits.findIndex(t => T > t - .06 && T < t + .2); p.crouch += 2.5; p.legN.r = -.3; p.legF.r = .35; arm(p, 'armN', n === 0 ? -1.6 : -1, n === 0 ? 13 : 5, 0, { over: 1 }); arm(p, 'armF', n === 1 ? -1.6 : -1.3, n === 1 ? 9 : 1, -1); if (n === 2) { p.legN.r = -1.5; p.crouch = 0; p.lean -= .22; p.up += 3; } p.face = n >= 0 ? E.MOODS.hype : T > 2.2 ? E.MOODS.proud : E.MOODS.focus;
      for (const t of hits) if (cue(a, T, t)) { E.fx.add({ swish: f.dir, x: f.x + f.dir * 16, y: f.y - 14, life: .18 }); E.sound('swing'); } if (T > 2.3) { p.crouch = 0; p.legN.r = p.legF.r = 0; both(p, 0); arm(p, 'armN', -1.5, 8, 0, { over: 1 }); arm(p, 'armF', -1.6, -1, 0, { over: 1 }); p.lean += track(T, [[2.3, 0], [2.6, .3], [2.9, 0]]); } } },
    juggle: { ms: [5600, 8200], run(f, a, T, p, E) { p.props = ['ball', 'ball2', 'ball3'].map((item, i) => { const k = (T * 1.15 + i / 3) % 1, side = Math.floor(T * 1.15 + i / 3) % 2 ? 1 : -1; return { item, x: 4 + side * (15 - k * 30), y: -17 - Math.sin(k * Math.PI) * 34, r: T * 6 + i }; }); const s = wave(T, 1.7); arm(p, 'armN', -1.15 - s * .25, 5, 1, { over: 1 }); arm(p, 'armF', -1.25 + s * .25, 0, 1); p.head.r -= .08; p.face = { ...E.MOODS[T % 4 > 3 ? 'wow' : 'joy'], gy: -1, gx: s }; } },
    gum: { ms: [4200, 4200], run(f, a, T, p, E) { const k = T % 4.2; p.face = k < 1.2 ? { mouth: Math.floor(T * 7) % 2 ? 'chew' : 'chew2' } : k < 1.9 ? { mouth: 'gum' } : k < 3 ? { mouth: 'gum2', eyes: 'wide' } : { ...E.MOODS[k < 3.4 ? 'pain' : 'giddy'] }; p.head.r -= k > 1.2 && k < 3 ? .06 : 0; if (cue(a, T, 3)) { E.sound('pop'); E.fx.burst(...E.mouth(f), ['#ffa6c0', '#ffd3de'], 12, 34, .5, 120); f.bounce.kick(-3); } } },
    photo: { ms: [3000, 3000], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.35, 1], [2.4, 1], [2.8, 0]]); arm(p, 'armF', -2 * k, 6 * k, -1, { over: k > .3, free: 1, item: 'phone', top: 1 }); arm(p, 'armN', -.6 * k, 4 * k, 0, { over: 1 }); p.head.r -= .1 * k; p.face = E.MOODS[T < 1.2 ? 'giddy' : T < 2 ? 'kiss' : 'joy']; for (const t of [1, 1.8]) if (cue(a, T, t)) { E.fx.one('star', f.x + f.dir * 17, f.y - 30, { life: .4, big: true }); E.sound('pick'); } } },
    yoga: { ms: [7000, 9500], run(f, a, T, p, E) { const k = ease(clamp(T / 1, 0, 1)) * ease(clamp((6.6 - T % 7) / .6, 0, 1)); p.turn = 0; p.legN.r = .75 * k; p.legN.y = -3 * k; arm(p, 'armN', 2.75 * k, -1, -1, { over: k > .5 }); arm(p, 'armF', -2.75 * k, 1, -1, { over: k > .5 }); p.lean += wave(T, .35) * .05 * k; p.face = { eyes: 'closed', mouth: 'smile' }; if (cue(a, T, 1.4, 2.4)) E.fx.one('leaf', f.x + rand(-14, 14), f.y - 34, { vy: 6, life: 1.6 }); } },
    sing: { ms: [5200, 8000], run(f, a, T, p, E) { arm(p, 'armN', -2, 9, 1, { over: 1, free: 1, item: 'mic', top: 1 }); const s = wave(T, .7); arm(p, 'armF', -1.3 - Math.max(0, s) * 1.2, 2, 0, { over: s > .4 }); p.lean += s * .06; p.head.r -= .06 + s * .05; p.up += Math.abs(wave(T, 1.4)) * 1.4; p.face = Math.floor(T * 5) % 2 ? E.MOODS.sing : { eyes: 'closed', mouth: 'open' }; if (cue(a, T, .3, .55)) { E.fx.notes(f.x + rand(-12, 16) * f.dir, f.y - 38, 1); E.sound('pluck', pick([4, 7, 9, 12, 11])); } if (cue(a, T, 1, 2.4)) E.event('dance', f); } },
    lift: { ms: [5000, 6400], run(f, a, T, p, E) { const k = track(T % 2.1, [[0, 0], [.6, 1], [1.2, 1], [1.6, 0]]); arm(p, 'armN', -1.2 - k * 1.7, 5, 0, { over: 1 }); arm(p, 'armF', -1.2 - k * 1.7, 1, 0, { over: 1 }); p.props = [{ item: 'dumbbell', x: 9 - k * 6, y: -9 - k * 32, r: wave(T, 5) * .04 * k }]; p.crouch += (1 - k) * 2; p.shake = k > .8 ? (Math.floor(T * 22) % 2 ? .5 : -.5) : 0; p.face = E.MOODS[k > .4 ? 'effort' : 'relief']; if (cue(a, T, 1, 2.1)) E.fx.one('drop', f.x - f.dir * 12, f.y - 34, { vx: -f.dir * 14, vy: -16, grav: 130, sway: undefined }); } },
    balloon: { ms: [5200, 7600], run(f, a, T, p, E) { arm(p, 'armF', -2.2 + wave(T, .5) * .08, 4, 0, { over: 1, free: 1, item: 'balloon', ir: wave(T, .4) * .14 }); p.up += Math.abs(wave(T, .5)) * 2.4; p.legN.r = wave(T, .5) * .1; p.face = { ...E.MOODS.sparkle, gy: -1 }; } },
    snack: { ms: [4200, 4200], run(f, a, T, p, E) { a.food ??= pick(['pizza', 'icecream']); const bite = [.9, 1.9, 2.9].some(t => T > t - .16 && T < t + .12); arm(p, 'armN', -1.85, bite ? 12 : 9, bite ? 0 : 1, { over: 1, free: 1, item: T < 3 ? a.food : null, top: 1, k: T < .9 ? 1 : T < 1.9 ? .85 : .68 }); p.face = T > 3 ? E.MOODS.drool : bite ? { mouth: 'open' } : a.food === 'icecream' && T > 2 && T < 2.6 ? E.MOODS.pain : E.MOODS.tasty; for (const t of [.95, 1.95, 2.95]) if (cue(a, T, t)) E.fx.burst(...E.mouth(f), a.food === 'pizza' ? ['#ffd05a', '#d8402c'] : ['#ff9cc0', '#fff4ec'], 6, 24, .5, 160); if (cue(a, T, 3.1)) E.say(f, 'heart', 1000); } },
    hero: { ms: [2800, 2800], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.25, 1], [2.3, 1], [2.7, 0]], snap); arm(p, 'armN', .75 * k, -2, 1); arm(p, 'armF', -.75 * k, 3, 1); p.sx *= 1 + .05 * k; p.sy *= 1 + .02 * k; p.turn = f.dir * 2; p.head.r -= .08 * k; p.face = E.MOODS.proud; if (cue(a, T, .3)) { E.fx.one('star', f.x + 14, f.y - 36, { life: .6, big: true }); E.fx.one('star', f.x - 14, f.y - 30, { life: .5 }); } } },
    kiss: { ms: [1900, 1900], run(f, a, T, p, E) { const k = track(T, [[0, 0], [.3, 1], [.7, 1], [1, .4], [1.6, 0]]); arm(p, 'armN', T < .7 ? -2.3 * k : -1.7 * k, 11 * k, 2, { over: 1 }); p.lean += .05; p.face = T < .8 ? E.MOODS.kiss : E.MOODS.wink; if (cue(a, T, .7)) { E.fx.hearts(f.x + f.dir * 16, f.y - 26, 3); E.sound('blip'); } } },

    fire: { sits: 1, ms: [Infinity, Infinity], run(f, a, T, p, E) {
      const lead = a.seed % 5, c = (T + lead) % 18; if (f.sleep > .3) return;
      if (c < 5) { const rub = wave(T, 2.2) * .8; arm(p, 'armN', -1.35, 6 + rub, -1, { over: 1 }); arm(p, 'armF', -1.5, 1 - rub, -1); p.face = c < 3.4 ? E.MOODS.cool : E.MOODS.happy; p.turn = f.dir * 3; }
      else if (c < 12.4) {
        const done = c > 9.6, spin = wave(T, .5) * .06; arm(p, 'armF', -1.45 + (done ? -.35 : .12) + spin, 1, 0, { free: 1, item: done ? 'toast' : 'stick', ir: done ? -.1 : .42 + spin, tx: 13, ty: -7 }); arm(p, 'armN', -.5, 2, 0); p.face = done ? E.MOODS.star : { gx: f.dir, gy: 1 };
        if (cue(a, T, 9.62 - lead, 18)) E.say(f, 'fire', 1000);
      } else if (c < 15.4) { const bite = c % .9 < .3; arm(p, 'armF', -2.2, -3, 1, { over: 1, free: 1, item: 'toast', ir: .5, k: c > 14.4 ? .8 : 1 }); p.head.r += bite ? .08 : 0; p.face = c > 14.4 ? E.MOODS.tasty : bite ? { mouth: 'open' } : E.MOODS.chew; if (bite && cue(a, T, 0, .9)) E.fx.burst(...E.mouth(f), ['#f3c98b', '#8a5226'], 4, 16, .5, 120); }
      else { p.head.r += wave(T, .8) * .08; p.lean += wave(T, .8) * .04; p.face = E.MOODS.whistle; if (cue(a, T, 0, .8)) E.fx.notes(f.x, f.y - 38, 1); }
    } },
    fish: { sits: 1, ms: [Infinity, Infinity], start(f, a) { a.phase = 'cast'; a.at = 0; }, run(f, a, T, p, E) {
      const s = f.site, t = T - a.at, next = phase => { a.phase = phase; a.at = T; }; if (!s) return;
      const pull = a.phase === 'pull', cast = a.phase === 'cast', bite = a.phase === 'bite';
      const r = cast ? track(t, [[0, -1.4], [.45, -2.6], [.6, -2.7], [.74, -1], [1, -1.35]]) : pull ? -1.8 + wave(T, 7) * .08 : bite ? -1.3 : -1.4 + wave(T, .3) * .04, tilt = cast ? track(t, [[0, 0], [.5, -.9], [.74, .5], [1, 0]]) : pull ? -.35 + wave(T, 9) * .06 : bite ? .12 : 0;
      arm(p, 'armF', r, 1, 0, { free: 1, item: 'rod', ir: tilt, tx: 13, ty: -8 }); arm(p, 'armN', pull ? -1.5 : -1.1, pull ? 8 : 5, 0, { over: pull });
      if (f.sleep > .3) return;
      if (cast) { p.face = E.MOODS.focus; if (cue(a, T, a.at + .7)) E.sound('swing'); if (t > 1.1) { next('wait'); a.bite = rand(4, 9); a.idle = pick(['calm', 'whistle', 'bored', 'sleepy', 'calm', 'cool']); E.splash(s, .4); } }
      else if (a.phase === 'wait') { p.face = { ...E.MOODS[a.idle], gx: f.dir, gy: 1 }; if (a.idle === 'whistle' && cue(a, T, 0, 1.1)) E.fx.notes(f.x, f.y - 38, 1); if (a.idle === 'sleepy') p.head.r += Math.max(0, wave(T, .3)) * .14; if (t > a.bite) { next('bite'); E.say(f, 'bang', 900, 'shout'); f.bounce.kick(4); E.sound('drip'); } }
      else if (bite) { p.face = E.MOODS.wow; p.up += Math.sin(clamp(t / .3, 0, 1) * Math.PI) * 4; if (t > .75) { next('pull'); a.hard = rand(1, 2.1); } }
      else if (pull) { p.lean -= .2 + wave(T, 6) * .03; p.face = E.MOODS.effort; p.shake = Math.floor(T * 20) % 2 ? .5 : -.5; if (cue(a, T, 0, .3)) E.splash(s, .5); if (cue(a, T, 0, .5)) E.fx.one('drop', f.x - f.dir * 14, f.y - 32, { vx: -f.dir * 16, vy: -16, grav: 140, sway: undefined }); if (t > a.hard) { next('fly'); a.loot = chance(CATCH[s.pool] || CATCH.water); E.splash(s, 1.4); E.sound(s.pool === 'lava' ? 'crackle' : 'splash'); f.bounce.kick(6); } }
      else if (a.phase === 'fly') { p.lean -= .1; p.face = E.MOODS.wow; p.face = { ...E.MOODS.wow, gy: -1 }; a.fly = clamp(t / .85, 0, 1); if (t > .85) { next('done'); a.fly = 0; s.caught++; E.sound('pick'); E.say(f, a.loot[0], 1900); } }
      else { p.face = E.MOODS[a.loot[1]]; const glad = ['joy', 'star'].includes(a.loot[1]); if (glad) { arm(p, 'armN', 2.3 + wave(T, 3) * .2, -3, 0, { over: 1 }); p.up += Math.abs(wave(T, 1.5)) * 2; } else p.head.r += .06; if (t > 2.4) next('cast'); }
    } },
    tree: { ms: [Infinity, Infinity], run(f, a, T, p, E) {
      const c = T % 12.5; p.head.r -= .06; if (f.sleep > .3) return;
      if (c < 4) { both(p, .75); p.lean += wave(T, .5) * .03; p.face = { gy: -1, gx: f.dir, mouth: 'smile' }; }
      else if (c < 6) { arm(p, 'armF', -2.45, 3, 0, { over: 1 }); p.face = { ...E.MOODS.star, gy: -1 }; if (cue(a, T, 4.02, 12.5)) f.bounce.kick(3); }
      else if (c < 8.4) { const k = Math.abs(wave(T, 2.6)); arm(p, 'armN', -1.3 - k * .3, 8, 0, { over: 1 }); arm(p, 'armF', -1.7 + k * .3, -2, 0, { over: 1 }); p.up += Math.abs(wave(T, 1.3)) * 4; p.face = E.MOODS.joy; }
      else { p.face = { ...E.MOODS.shy, gx: f.dir }; both(p, .6); p.lean += wave(T, .8) * .04; }
      if (cue(a, T, 1.2, 12.5)) E.say(f, 'star', 2200, 'think'); if (cue(a, T, 8.7, 12.5)) E.say(f, pick(['gift', 'heart', 'snowman']), 2600, 'think');
    } },

    talk: { ms: [7000, 11000], run(f, a, T, p, E) {
      const o = E.get(a.with), turn = Math.floor(T / 1.9), mine = turn % 2 === (a.first ? 0 : 1), t = T % 1.9; if (!o || o.act?.with !== f.id) return;
      f.dir = Math.sign(o.x - f.x) || f.dir;
      if (mine) { const how = (turn * 7 + a.seed) % 4; p.face = E.MOODS[t < 1.2 ? 'talk' : how === 1 ? 'laugh' : 'happy']; p.head.r += wave(T, 2.6) * .05; if (how === 0) arm(p, 'armF', -1.5 + wave(T, 2) * .35, 1); else if (how === 1) { arm(p, 'armN', -1.2 + wave(T, 2) * .3, 6, 0, { over: 1 }); arm(p, 'armF', -1.2 - wave(T, 2) * .3, 1); } else if (how === 2) cheer(p, .7 + wave(T, 2) * .12); p.up += Math.abs(wave(T, 1.6)) * 1.2; if (cue(a, T, .12, 1.9)) E.say(f, pick(TALK), 1500); }
      else { const how = (turn * 5 + a.seed) % 4; p.face = E.MOODS[['happy', 'wow', 'laugh', 'calm'][how]]; p.head.r += how === 3 ? Math.max(0, wave(T, 1.4)) * .12 : 0; if (how === 2) p.sy *= 1 - Math.abs(wave(T, 3)) * .05; }
    } },
    five: { ms: [2200, 2200], run(f, a, T, p, E) {
      const o = E.get(a.with); if (o) f.dir = Math.sign(o.x - f.x) || f.dir; const k = track(T, [[.2, 0], [.55, 1], [.85, 1], [1.1, 0]]); p.up += T > .4 && T < .95 ? Math.sin((T - .4) / .55 * Math.PI) * 13 : 0; if (T < .4) p.crouch += 3 * ease(T / .4); arm(p, 'armF', -2.2 * k, 5 * k, -2 * k, { over: k > .3 }); p.face = T < .95 ? E.MOODS.joy : E.MOODS.laugh; p.lean += .08 * k;
      if (a.first && cue(a, T, .68) && o) { const x = (f.x + o.x) / 2, y = f.y - 36; for (let i = 0; i < 6; i++) E.fx.one('star', x, y, { vx: Math.cos(i) * 34, vy: Math.sin(i) * 34, life: .5, sway: undefined }); E.sound('clap'); } if (cue(a, T, .95)) { E.fx.dust(f.x, f.y, 4); f.bounce.kick(-5); }
    } },
    hug: { ms: [2600, 3200], run(f, a, T, p, E) { const o = E.get(a.with); if (o) f.dir = Math.sign(o.x - f.x) || f.dir; const k = track(T, [[0, 0], [.4, 1], [2, 1], [2.4, 0]]); p.lean += .16 * k; p.chest.x += 3 * k; p.head.x += 4 * k; arm(p, 'armN', -1.5 * k, 8 * k, 0, { over: k > .3 }); arm(p, 'armF', -1.6 * k, 5 * k, 0, { over: k > .3 }); p.lean += wave(T, .8) * .04 * k; p.face = k > .5 ? E.MOODS.relief : E.MOODS.joy; if (a.first && cue(a, T, .6) && o) E.fx.hearts((f.x + o.x) / 2, f.y - 40, 4); } },
    rps: { ms: [3600, 3600], run(f, a, T, p, E) { const o = E.get(a.with); if (o) f.dir = Math.sign(o.x - f.x) || f.dir; const won = (Math.floor(a.seed / 3) + (o?.act?.seed || 0)) % 2 === (a.first ? 0 : 1); if (T < 1.5) { arm(p, 'armN', -1.3 + Math.abs(wave(T, 1)) * .6, 7, 0, { over: 1 }); p.up += Math.abs(wave(T, 1)) * 2; p.face = E.MOODS.focus; } else if (T < 2) { arm(p, 'armN', -1.6, 10, 0, { over: 1 }); p.face = E.MOODS.wow; } else if (won) { cheer(p, .9); p.up += Math.abs(wave(T, 1.6)) * 6; p.face = E.MOODS.hype; } else { p.head.r += .16; p.crouch += 1; both(p, .1); p.face = E.MOODS.sob; } if (cue(a, T, 1.5)) E.say(f, won ? 'check' : 'no', 1200); if (a.first && cue(a, T, 1.5)) E.sound('clap'); } },
    snow: { ms: [2300, 2300], run(f, a, T, p, E) {
      const o = E.get(a.with); if (o) f.dir = Math.sign(o.x - f.x) || f.dir;
      if (T < .8) { p.crouch += 4 * Math.sin(T / .8 * Math.PI); arm(p, 'armN', -.8, 7, 3, { over: 1 }); arm(p, 'armF', -.8, 0, 2); p.face = E.MOODS.cheeky; }
      else { const r = track(T, [[.8, -.8], [1.1, 2.2], [1.25, 2.3], [1.36, -1.5], [1.9, -.6], [2.2, 0]]); arm(p, 'armN', r, r > 0 ? -3 : 6, 0, { over: 1, item: T < 1.34 ? 'snowball' : null, top: 1 }); p.lean += track(T, [[.8, 0], [1.2, -.13], [1.36, .17], [1.8, 0]]); p.face = T < 1.34 ? E.MOODS.effort : E.MOODS.laugh; }
      if (cue(a, T, 1.34) && o) E.throwSnow(f, o);
    } },
    pet: { ms: [4200, 5600], run(f, a, T, p, E) { const s = wave(T, 1.5); p.crouch += 4; p.lean += .1; arm(p, 'armF', -1.15 + s * .1, 2 + s * 2, 3); arm(p, 'armN', -.3, 1, 0); p.face = T % 3 < 2 ? E.MOODS.love : E.MOODS.joy; p.head.r += .05; if (cue(a, T, .6, 1.7)) E.fx.hearts(f.x + f.dir * 20, f.y - 18, 1); } },
    feed: { ms: [3600, 3600], run(f, a, T, p, E) { const c = T % 1.1, r = track(c, [[0, -.6], [.3, -1.9], [.42, -1], [1.1, -.6]]); arm(p, 'armF', r, 1); p.face = E.MOODS.happy; p.lean += .05; if (cue(a, T, .4, 1.1)) for (let i = 0; i < 5; i++) E.fx.add({ x: f.x + f.dir * 16, y: f.y - 15, vx: f.dir * rand(14, 60), vy: -rand(20, 60), grav: 260, life: rand(.7, 1.1), color: pick(['#d9b25a', '#b58b3a', '#f3dfa0']), bounce: true }); } },
    fetch: { ms: [5200, 5200], run(f, a, T, p, E) {
      if (T < 1) { arm(p, 'armF', -2.2 + wave(T, 3) * .2, 3, 0, { over: 1, free: 1, item: 'bone', top: 1 }); p.face = E.MOODS.joy; p.up += Math.abs(wave(T, 2)) * 3; }
      else { const r = track(T, [[1, -2.2], [1.3, 2.2], [1.44, -1.6], [2, -.4]]); arm(p, 'armN', T < 1.44 ? r : r * .5, r > 0 ? -3 : 5, 0, { over: 1, item: T < 1.4 ? 'bone' : null }); p.lean += track(T, [[1, 0], [1.3, -.13], [1.44, .16], [2, 0]]); p.face = T < 1.44 ? E.MOODS.effort : E.MOODS.happy; if (T > 2.6) { const k = Math.abs(wave(T, 2.6)); arm(p, 'armN', -1.3 - k * .3, 8, 0, { over: 1 }); arm(p, 'armF', -1.7 + k * .3, -2, 0, { over: 1 }); p.face = E.MOODS.joy; } }
      if (cue(a, T, 1.4)) { E.sound('throw'); E.toss(f, 'bone', a.to); }
    } },

    cower: { ms: [2600, 3400], run(f, a, T, p, E) { p.crouch += 4; p.head.y += 3; p.shake = Math.floor(T * 26) % 2 ? .7 : -.7; arm(p, 'armN', 2.6, -2, 2, { over: 1 }); arm(p, 'armF', -2.6, 3, 2, { over: 1 }); p.face = T < 1.6 ? E.MOODS.panic : E.MOODS.scared; if (cue(a, T, .2, .5)) E.fx.one('drop', f.x + rand(-16, 16), f.y - 34, { vx: rand(-14, 14), vy: -18, grav: 130, sway: undefined }); } },
    cheer: { ms: [2400, 2400], run(f, a, T, p, E) { cheer(p, .9 + wave(T, 2.4) * .12); p.up += Math.abs(wave(T, 1.3)) * 8; p.face = E.MOODS.star; if (cue(a, T, .1)) E.say(f, a.icon || 'star', 1500, 'shout'); if (cue(a, T, .38, .77)) E.fx.dust(f.x, f.y, 2); } },
    watch: { ms: [2600, 3600], run(f, a, T, p, E) { p.head.r -= .12; p.face = { ...E.MOODS[T % 2 < 1 ? 'wow' : 'star'], gy: -1 }; if (T > .4) { const k = Math.abs(wave(T, 2.4)); arm(p, 'armN', -1.3 - k * .3, 8, 0, { over: 1 }); arm(p, 'armF', -1.7 + k * .3, -2, 0, { over: 1 }); } } },
  };

  const EMOTES = [['wave', 'heart', 'Помахать'], ['dance', 'note', 'Танцевать'], ['laugh', 'haha', 'Смеяться'], ['clap', 'star', 'Хлопать'], ['kiss', 'heart', 'Воздушный поцелуй'], ['cry', 'broken', 'Плакать'], ['facepalm', 'dots', 'Рука-лицо'], ['flip', 'bang', 'Сальто'], ['karate', 'sword', 'Каратэ'], ['guitar', 'note', 'Гитара'], ['sing', 'note', 'Петь'], ['juggle', 'gift', 'Жонглировать'], ['pushup', 'sweat', 'Отжиматься'], ['yoga', 'sun', 'Йога'], ['hero', 'diamond', 'Поза героя'], ['gaze', 'zed', 'Прилечь']];
  window.osyActs = { EMOTES, ACTS, DANCES, track, wave, snap, cue, arm, cheer, THOUGHTS };
})();
