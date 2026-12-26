(() => {
  const A = window.osyArt, { clamp, rand, pick } = A, { ART, LOAD, kit, show } = window.osyCritterArt;
  const TAU = Math.PI * 2, chance = p => Math.random() < p, int = (a, b) => Math.floor(rand(a, b + 1)), wave = (T, hz, shift = 0) => Math.sin((T * hz + shift) * TAU);
  const G = 620, STEP = 30, TURN = 520;

  const SPRING = { tilt: [210, 17], hx: [230, 17], hy: [240, 17], hr: [240, 16], ear: [170, 9], lag: [140, 8], tail: [150, 9], arm: [220, 16], arm2: [220, 16], wing: [300, 20], sy: [340, 15] };
  const REST = { tilt: 0, hx: 0, hy: 0, hr: 0, ear: 0, lag: 0, tail: 0, arm: 0, arm2: 0, wing: 0, sy: 1 };

  const LIFE = {
    cat: { v: 5, walk: [6, 2, .18, .05], run: [13, 4, .19], say: 'meow', gap: 34, wag: [.4, .4], eyes: '#c8ff8a', do: { stroll: 4, look: 2, groom: 3, loaf: 2.5, sit: 2, stretch: 1.2, yawn: .8, scratch: .8, zoom: .5, call: .5, rub: 1.3, sneeze: .3, shake: .4 } },
    dog: { v: 4, walk: [7, 3, .18, .04], run: [14, 5, .2], say: 'woof', gap: 34, wag: [2.4, .45], do: { heel: 4, sniff: 3, stroll: 2, sit: 2, dig: 1.2, whirl: .7, beg: 1.4, roll: .8, scratch: 1, shake: .5, stretch: .6, yawn: .5, call: .4, visit: 1.2 } },
    chicken: { walk: [4, 2, .16, .1], run: [9, 3, .15], say: 'cluck', night: 1, do: { peck: 7, stroll: 5, look: 2, flap: 1.2, lay: .5, preen: 1, call: .5 } },
    chick: { walk: [3, 2, .14, .05], run: [6, 3, .13], say: 'chirp', night: 1, do: { follow: 8, peck: 2, tumble: .9, call: .8, joy: .8 } },
    egg: { walk: [0, 0, .1, 0], run: [0, 0, .1], brain: 'egg' },
    pig: { v: 3, walk: [6, 2, .2, .08], run: [12, 4, .2], say: 'oink', night: 1, wag: [2, .3], do: { stroll: 4, root: 3, sniff: 2, sit: 1.5, mud: 1.2, sneeze: .5, look: 1.5, call: .7, joy: .5, scratch: .6 } },
    cow: { v: 3, walk: [6, 2, .24, .16], run: [12, 4, .24], say: 'moo', night: 1, wag: [.7, .35], do: { graze: 6, stroll: 3, cud: 3, look: 2, call: .8, lie: 1.4, sneeze: .3, visit: .6, shake: .3 } },
    sheep: { v: 6, walk: [6, 3, .2, .1], run: [12, 5, .2], say: 'baa', night: 1, do: { graze: 6, stroll: 3, look: 2, call: .8, pronk: 1.2, lie: 1, shake: .8, sit: .6, visit: .6, sneeze: .3 } },
    goat: { v: 3, walk: [6, 3, .19, .08], run: [15, 5, .2], say: 'bleat', night: 1, gap: 34, wag: [3, .3], do: { graze: 3, stroll: 3, look: 2, leapUp: 1.4, scream: .6, cud: 1.5, ram: .8, lie: .8, call: .6, pronk: .8, scratch: .5 } },
    rabbit: { v: 5, walk: [8, 5, .22, .3], run: [16, 7, .22], say: 'squeak', do: { stroll: 5, graze: 4, upright: 3, wash: 2, binky: 1.4, scratch: .8, flop: .8, thump: .4 } },
    fox: { walk: [7, 3, .18, .04], run: [15, 5, .2], say: 'yip', gap: 34, wag: [.5, .3], eyes: '#ffe27a', do: { stroll: 4, sniff: 2, mouse: 2.2, look: 2, sit: 2, curl: 1.4, scratch: .8, stretch: .7, yawn: .6, joy: .5, call: .4 } },
    frog: { v: 3, walk: [13, 9, 0, .8], run: [19, 13, 0], say: 'croak', swim: 'water', dip: 6, do: { stroll: 3, croak: 4, tongue: 3, gawp: 2 } },
    turtle: { walk: [3, 1, .24, .18], run: [4, 1, .2], say: 'sniff', swim: 'water', dip: 7, gap: 1, do: { stroll: 4, look: 2, graze: 2, hide: 1, bask: 2, yawn: .8 } },
    armadillo: { walk: [4, 2, .15, .06], run: [8, 3, .15], say: 'sniff', do: { stroll: 4, sniff: 4, dig: 1.5, look: 1, ball: 1, sneeze: .4 } },
    vulture: { walk: [6, 4, .2, .25], run: [10, 6, .2], fly: 70, hz: 1.8, say: 'squawk', do: { cock: 5, preen: 3, spread: 1.4, flit: 1.2, stroll: .8, look: 1 } },
    parrot: { v: 5, walk: [4, 3, .16, .14], run: [8, 5, .16], fly: 80, hz: 5, say: 'chirp', do: { cock: 2, preen: 2, boogie: 2, mimic: 1, flit: 2.5, call: .8, ride: 1.2 } },
    bird: { v: 4, walk: [5, 4, .15, .16], run: [9, 6, .15], fly: 92, hz: 7, say: 'chirp', do: { peck: 4, stroll: 4, sing: 2, flit: 3, preen: 2, ride: .8, look: 1 } },
    gull: { walk: [4, 2, .16, .1], run: [9, 4, .16], fly: 84, hz: 1.6, say: 'squawk', do: { stroll: 3, peck: 1.5, call: 1, flit: 3, preen: 2, look: 1 } },
    owl: { walk: [4, 3, .17, .2], run: [8, 5, .17], fly: 74, hz: 2.4, say: 'hoot', day: 1, eyes: '#ffd24a', do: { swivel: 4, call: 2, preen: 1, flit: 1, wink: 1.5, spread: .5 } },
    bee: { fly: 36, hz: 14, say: 'buzz', brain: 'bee' }, butterfly: { v: 5, fly: 22, hz: 1.7, brain: 'flutter' }, bat: { fly: 66, hz: 4.6, say: 'squeak', brain: 'bat' },
    crab: { walk: [5, 1, .14, .05], run: [9, 2, .13], side: 1, say: 'snip', do: { stroll: 5, snap: 4, menace: 1.4, foam: 1, bury: 1.4, look: 1 } },
    penguin: { walk: [3, 2, .17, .07], run: [6, 3, .16], waddle: .14, swim: 'water', dip: 9, say: 'honk', do: { stroll: 5, slide: 2.2, flap: 1.6, look: 2, call: 1, preen: 1.2, sneeze: .4, stretch: .5 } },
    bear: { walk: [8, 2, .3, .18], run: [15, 4, .28], say: 'growl', gap: 34, do: { stroll: 4, sniff: 2, sit: 2, roll: 1.4, yawn: 1.2, scratch: 1, roar: .6, lie: 1.4, shake: .6 } },
    llama: { v: 4, walk: [7, 3, .24, .12], run: [13, 5, .24], say: 'hum', night: 1, do: { graze: 4, stroll: 3, look: 2, cud: 2, spit: .9, lie: .8, call: .6 } },
    camel: { walk: [8, 2, .3, .2], run: [14, 4, .28], say: 'hum', night: 1, gap: 34, do: { stroll: 3, cud: 4, look: 2, lie: 2, graze: 1.6, spit: .6, yawn: .6, call: .5 } },
    meerkat: { walk: [7, 3, .16, .03], run: [12, 4, .16], move: 'run', say: 'chirp', night: 1, do: { sentry: 5, stroll: 4, dig: 1.6, burrow: 1.4, look: 1, joy: .5 } },
    axolotl: { v: 5, walk: [4, 1, .2, .14], run: [8, 2, .18], swim: 'water', dip: 6, say: 'squeak', do: { stroll: 4, look: 2, playDead: 1, joy: 1.2, yawn: 1 } },
    villager: { v: 4, walk: [5, 2, .2, .07], run: [10, 4, .18], waddle: .07, say: 'hum', do: { hm: 4, stroll: 4, look: 2, chat: 3, yawn: .4, wave: .6 } },
    trader: { walk: [5, 2, .2, .07], run: [10, 4, .18], waddle: .07, say: 'hum', do: { hm: 3, chat: 4, stroll: 2, look: 2, wave: 1 } },
    golem: { walk: [8, 2, .34, .22], run: [13, 3, .32], waddle: .07, say: 'clank', gap: 34, do: { stroll: 4, look: 3, poppy: 1.6, creak: 1 } },
    snowman: { walk: [5, 3, .2, .1], run: [9, 4, .2], say: 'pack', do: { stroll: 4, wave: 2, look: 2, swivel: 1, joy: 1, snowball: .8 } },
    piglin: { walk: [5, 2, .2, .07], run: [11, 4, .18], waddle: .07, say: 'oink', do: { stroll: 4, gold: 3, look: 2, jig: 1.2, call: .8, visit: .8 } },
    strider: { walk: [6, 3, .26, .14], run: [11, 5, .24], swim: 'lava', dip: 6, say: 'warble', do: { stroll: 4, look: 2, shiver: 1.4, call: 1, lie: 1, joy: .8 } },
    enderman: { walk: [9, 2, .26, .1], run: [16, 3, .24], say: 'warp', eyes: '#e6a0ff', gap: 34, do: { stroll: 4, look: 2, cock: 2, carry: 2, blinkOut: 1 } },
    shulker: { walk: [0, 0, .1, 0], run: [0, 0, .1], say: 'clank', do: { peek: 5, gape: 2, doze: 1 } },
    tumbleweed: { walk: [24, 9, 0, 0], run: [30, 14, 0], brain: 'roam' },
    zombie: { walk: [5, 2, .24, .3], run: [8, 3, .22], waddle: .1, say: 'groan', brain: 'zombie' }, skeleton: { walk: [6, 3, .2, .12], run: [11, 4, .18], waddle: .07, say: 'rattle', brain: 'skeleton' },
    creeper: { walk: [4, 2, .2, .26], run: [9, 3, .18], say: 'hiss', brain: 'creeper' }, spider: { walk: [8, 2, .15, .03], run: [14, 4, .17], gap: 40, eyes: '#ff3b52', say: 'spit', brain: 'spider' },
    slime: { v: 3, walk: [14, 9, 0, .6], run: [20, 13, 0], say: 'slime', brain: 'slime' }, magma: { v: 3, walk: [13, 11, 0, .9], run: [18, 16, 0], swim: 'lava', dip: 5, say: 'slime', eyes: '#ffd24a', brain: 'magma' },
    ghast: { fly: 9, hz: 1 }, dolphin: { fly: 60, hz: 1 }, fish: { v: 4, fly: 60, hz: 1 },
  };

  const CAST = { plains: { bee: 2, butterfly: 2 }, taiga: { butterfly: 2 }, cherry: { bee: 2, butterfly: 2 }, ocean: { butterfly: 2 }, desert: {}, badlands: {}, snow: {}, nether: {}, end: {}, cave: {} };
  const PETS = ['cat', 'dog'], AIR = new Set(['bee', 'butterfly', 'bat']), WINGS = new Set(['vulture', 'parrot', 'bird', 'gull', 'owl']), SITS = new Set(['cat', 'dog', 'fox', 'rabbit', 'bear', 'pig', 'sheep']), TINY = new Set(['egg', 'chick', 'tumbleweed', 'fish']);
  const SHY = new Set(['chicken', 'chick', 'rabbit', 'meerkat', 'bird', 'sheep', 'gull', 'parrot', 'villager', 'trader']), KIND = new Set(['cat', 'dog', 'chicken', 'chick', 'pig', 'cow', 'sheep', 'goat', 'rabbit', 'fox', 'turtle', 'armadillo', 'parrot', 'penguin', 'bear', 'llama', 'camel', 'meerkat', 'axolotl', 'golem', 'snowman', 'strider', 'frog', 'crab', 'piglin']);
  const BACK = { cow: 23, sheep: 20, pig: 17, goat: 16, llama: 22, bear: 21, camel: 36, turtle: 12, golem: 52, strider: 31 };
  const SOIL = { plains: ['#7ac63c', '#ad6a3c', '#8a5232'], taiga: ['#5dae58', '#94603a', '#70482a'], cherry: ['#8fd04c', '#ad6a3c', '#f79cc4'], desert: ['#f7d987', '#e6b863', '#fff0b8'], badlands: ['#e07333', '#cb5a2b', '#f2a765'], snow: ['#ffffff', '#dfe9f7', '#a6bce4'], ocean: ['#f8e3a0', '#e8c67c', '#fff6cc'], nether: ['#c8323c', '#86303a', '#5c2234'], end: ['#e2e4ae', '#d3d59d', '#9b78a8'] };
  const FLAME = [['....r....', '...rr..r.', '.r.rorrr.', '.rrrooor.', 'rrooyoorr', 'roooyyoor', 'rooywyyor', '.royyyor.', '..rooor..'], ['..r......', '..rr..r..', '..rorrr..', '.rrooorr.', '.rooyoor.', 'rrooyyoor', 'rooywyyor', '.royyyor.', '..rooor..'], ['.....r...', '.r..rr...', '.rr.ror..', '.rrrooor.', 'rrooyoor.', 'roooyyorr', 'rooywyyor', '.royyyor.', '..rooor..']].map(rows => A.pixels(rows, { r: '#e2452a', o: '#ff8a2a', y: '#ffd24a', w: '#fff6c8' }));
  const DARK = '#2a2540';
  const FAR = { flock: [A.pixels(['k...k', '.k.k.', '..k..'], { k: '#4a5a78' }), A.pixels(['.....', 'kkkkk', '..k..'], { k: '#4a5a78' })], vulture: [A.pixels(['kk.....kk', '.kkk.kkk.', '...kkk...', '....k....'], { k: '#6a4640' }), A.pixels(['.........', 'kkkkkkkkk', '.k.kkk.k.', '....k....'], { k: '#6a4640' })] };

  function create(env) {
    const zoo = [], props = [], bugs = [], fx = env.fx;
    const timer = { census: 0, skit: rand(4, 8), guest: rand(35, 70), mob: rand(8, 16), voice: rand(6, 12), far: rand(6, 20), fish: rand(10, 25), side: 0 };
    let W = 360, H = 190, lo = 0, hi = 360, pools = [], folk = [], now = 0, sky = { phase: 'day', biome: 'plains' }, place = '', dark = false, night0 = false, ids = 0, heard = -1e9, wind = pick([-1, 1]), poolsAt = -1e9;

    const R = a => ART[a.kind].size ? ART[a.kind].size(a.v) / 2 : ART[a.kind].r, WIDE = a => ART[a.kind].size ? ART[a.kind].size(a.v) : ART[a.kind].w, TALL = a => ART[a.kind].size ? ART[a.kind].size(a.v) : ART[a.kind].h;
    const poolAt = x => pools.length ? pools.find(p => x > p.x0 && x < p.x1) : undefined, swims = (a, p) => !!p && LIFE[a.kind].swim === p.kind;
    const floor = (a, x) => { const p = LIFE[a.kind].swim && poolAt(x); return swims(a, p) ? p.y + LIFE[a.kind].dip : env.ground(x); };
    const wet = (a, x) => { const p = poolAt(x); return !!p && !swims(a, p); };
    const open = d => d < 0 ? lo <= 3 : hi >= W - 3, home = (a, x) => clamp(x, lo + Math.min(R(a), 14) + 3, hi - Math.min(R(a), 14) - 3);
    const high = x => env.headroom?.(clamp(x, lo + 1, hi - 1)) ?? 1e3, lid = x => { const h = high(x); return h < 900 ? env.ground(x) - h : env.outdoors() ? -1e3 : env.ground(x) - 94; };
    const passes = (a, x) => high(x) >= TALL(a) * .82;
    const steady = (a, x = a.x) => { const w = WIDE(a) / 3, y = floor(a, x); return Math.abs(floor(a, x - w) - y) < 3 && Math.abs(floor(a, x + w) - y) < 3; };
    const tilted = a => !a.up && !a.seat && !a.out && !LIFE[a.kind].brain && !((a.tried || 0) > now) && !steady(a);
    const grove = (x, wide = 34) => { const t = env.tree(); return !!t && Math.abs(x - t.x) < wide; }, quiet = x => { const t = env.tree(); return !t || x < t.x - 38 || x > t.x + 46; };
    const alive = o => o && !o.gone && !o.dead, person = id => folk.find(p => p.id === id), owner = () => folk.find(p => p.me) || folk[0];
    const dist = (a, b) => Math.abs(a.x - b.x);

    function stride(a, d, left, run) {
      const L = LIFE[a.kind], r = R(a), [len, H, T] = run ? L.run : L.walk, y = a.y, want = Math.min(left, len + (ART[a.kind].size ? a.v * 3 : 0));
      let at = 0, what = '', up = 0;
      for (let i = 1; i <= want + r + 2; i++) {
        const x = a.x + d * i; if (!a.out && (x < lo + 1 || x > hi - 1)) { at = i; what = 'wall'; break; }
        if (wet(a, x)) { at = i; what = 'gap'; break; }
        if (!passes(a, x)) { at = i; what = 'wall'; break; }
        up = y - floor(a, x); if (Math.abs(up) > 2) { at = i; what = up > STEP ? 'wall' : up < -STEP ? 'gap' : up > 0 ? 'up' : 'down'; break; }
      }
      const flat = dx => ({ dx: d * dx, up: 0, H, T });
      if (!what) return flat(want);
      const near = what === 'up' || what === 'wall' ? at - r - 2 : at - 2; if (near > 2) return flat(Math.min(want, near));
      if (what === 'wall') return null;
      const fits = (dx, y1) => { const x = a.x + d * dx; if (!a.out && (x < lo + 1 || x > hi - 1) || wet(a, x) || !passes(a, x)) return false; for (let i = -Math.floor(r * .9); i <= r * .9; i += 2) if (floor(a, x + i) < y1 - 2) return false; return Math.abs(floor(a, x) - y1) < 1; };
      if (what === 'up') { for (let k = r + 1; k >= Math.max(2, r * .35); k -= 1.5) if (fits(at + k, y - up)) return { dx: d * (at + k), up, H: up + 6, big: true }; return null; }
      if (what === 'down') for (let k = r + 1; k <= r + 7; k += 2) if (fits(at + k, y - up)) return { dx: d * (at + k), up, H: 6, big: true };
      for (let j = at + 1; j <= at + (L.gap ?? 20); j++) { const x = a.x + d * j, rise = y - floor(a, x); if (wet(a, x) || Math.abs(rise) > STEP || rise < -2 && what === 'down' && Math.abs(rise - up) < 2) continue; for (const k of [r * .8, r * .5, 3]) if (fits(j + k, y - rise)) return { dx: d * (j + k), up: rise, H: Math.max(10, rise + 8), big: true }; }
      return null;
    }
    function room(a, d, want) { const r = R(a) * .8, y = a.hop ? floor(a, a.x) : a.y; let i = 0; while (i < want) { const x = a.x + d * (i + 1); if (x - r < lo || x + r > hi || wet(a, x + d * r) || Math.abs(floor(a, x + d * r) - y) > 1.5 || Math.abs(floor(a, x) - y) > 1.5) break; i++; } return i; }
    function spot(a, x, close) {
      const r = R(a), y = floor(a, x); if (x - r * .6 < lo || x + r * .6 > hi || wet(a, x) || !passes(a, x) || !steady(a, x)) return false;
      for (let i = -Math.ceil(r); i <= r; i += 2) if (floor(a, x + i) < y - 2) return false;
      if (close) return true; const others = zoo.filter(o => o !== a && !o.up && !o.seat && !o.gone); if (grove(x) && others.filter(o => grove(o.goal ?? o.x)).length > 1) return false;
      return !others.some(o => Math.abs((o.goal ?? o.x) - x) < (R(o) + r) * .9) && !folk.some(p => Math.abs(p.x - x) < 13 + r * .5);
    }
    function somewhere(a, min = 22, max = 120) { for (let i = 0; i < 16; i++) { const d = pick([-1, 1]); if (a.shut[d] > now) continue; const x = a.x + d * rand(min, max); if (spot(a, x)) return x; } return null; }

    const set = (a, o) => Object.assign(a.to, o), jolt = (a, k, v) => { a.s[k].x = v; a.s[k].v = 0; a.to[k] = 0; };
    function add(kind, x, o = {}) {
      const s = {}, q = {}; for (const k in SPRING) { s[k] = A.spring(REST[k], ...SPRING[k]); q[k] = REST[k]; }
      const a = { id: ++ids, kind, v: int(0, (LIFE[kind].v || 1) - 1), x, vx: 0, vy: 0, dir: pick([-1, 1]), s, q, to: { ...REST }, pose: 'stand', mood: 'open', look: 0, mouth: 0, swing: 0, thin: 1, seed: (ids * 7) % 23 + 1, turned: -1e9, wait: 0, pause: rand(.1, 1.2), shut: {}, shine: [], air: 0, born: now, dart: 1, ...o };
      a.hp = ART[kind].hostile ? (kind === 'slime' ? a.v + 1 : ART[kind].hostile) : 0; a.hostile = !!(a.hp && a.wild); a.y ??= floor(a, x); a.view = a.dir; if (AIR.has(kind)) a.up = true; zoo.push(a); return a;
    }
    function jump(a, dx, up = 0, H = 6, o = {}) {
      if (a.seat) { a.s.sy.v += 2; a.s.hy.v -= 30; return; }
      H = Math.max(Math.min(H, Math.max(2, high(a.x) - TALL(a) * .85)), up + (H > up + 4 ? 4 : 2), .6); const k = 2 * H + 2 * Math.sqrt(H * Math.max(0, H - up)), fall = k - up, T = o.T || Math.sqrt(2 * H / G) + Math.sqrt(2 * Math.max(.2, H - up) / G);
      a.hop = { x0: a.x, x1: a.x + dx, y0: a.y, k, fall, T, t: 0, from: up > 4 ? Math.min(.6, up / fall * .8) : 0, till: up < -4 ? Math.min(1, k / fall) : 1, legs: (a.leg = -(a.leg || 1)) * (o.legs ?? 1), run: o.run };
      a.s.sy.v += Math.min(4, H * .25 + .5);
    }
    function thump(a, v) {
      a.s.sy.v -= clamp(v * .028, .6, 7); a.s.hy.v += clamp(v * .34, 8, 60); a.s.lag.v += clamp(v * .022, .5, 4); a.s.tail.v += clamp(v * .02, .4, 3);
      if (swims(a, poolAt(a.x)) && v > 60) { splash(a.x, poolAt(a.x).y, poolAt(a.x).kind); if (!a.out) env.sound('splash'); } else if (v > 105) fx.dust(a.x, a.y, v > 170 ? 5 : 2);
    }
    function splash(x, y, kind = 'water', n = 9) { const hot = kind === 'lava'; for (let i = 0; i < n; i++) fx.add(hot ? { x: x + rand(-5, 5), y, vx: rand(-34, 34), vy: -rand(20, 70), grav: 220, life: rand(.4, .8), color: pick(['#ff8a2a', '#ffd24a', '#ffe9a0']) } : { shape: 'drop', big: chance(.3), x: x + rand(-5, 5), y, vx: rand(-34, 34), vy: -rand(26, 74), grav: 220, life: rand(.4, .8) }); }
    function move(a, dt) {
      const h = a.hop;
      if (h) {
        h.t = Math.min(1, h.t + dt / h.T); const t = h.t; a.x = h.x0 + (h.x1 - h.x0) * clamp((t - h.from) / (h.till - h.from), 0, 1); a.y = h.y0 - h.k * t + h.fall * t * t; a.air = Math.max(0, floor(a, a.x) - a.y); a.swing = h.legs * Math.sin(t * Math.PI); h.run?.(t);
        if (t >= 1) { a.hop = null; a.swing = 0; a.air = 0; const v = (2 * h.fall - h.k) / h.T, gy = floor(a, a.x); if (gy > a.y + 2) a.fall = v; else { if (gy > a.y - 2) a.y = gy; thump(a, v); } }
        return;
      }
      if (a.up) { a.air = Math.max(0, floor(a, a.x) - a.y); return; }
      if (a.seat) {
        const s = a.seat; if (s.on) { if (!alive(s.on) || s.on.leave || s.on.out) return drop(a); a.x = s.on.x - (s.on.view || 1) * 3; a.y = s.on.y - BACK[s.on.kind] * s.on.q.sy + (s.on.pose === 'lie' ? 5 : 0); }
        else if (s.id !== undefined) { const p = person(s.id); if (!p) return drop(a); a.x = p.x + s.dx; a.y = p.top + 1; } else a.y = s.y;
        a.air = Math.max(0, floor(a, a.x) - a.y); return;
      }
      const gy = floor(a, a.x);
      if (a.fall || gy > a.y + 1.5) { a.fall = (a.fall || 0) + G * dt; a.y += a.fall * dt; a.air = Math.max(0, gy - a.y); if (a.y >= gy) { const v = a.fall; a.fall = 0; a.y = gy; a.air = 0; thump(a, v); } }
      else if (gy < a.y - 1.5) { if (a.y - gy <= STEP + 6) jump(a, 0, a.y - gy, a.y - gy + 5); else { puff(a); a.y = gy; } } else { a.y = gy; a.air = 0; }
    }
    function drop(a) { a.seat = null; if (WINGS.has(a.kind)) start(a, 'scatter', ACT.scatter(a), 2); }
    function face(a, d) { if (!d || a.dir === d) return true; if (now - a.turned < TURN) return false; a.dir = d; a.turned = now; a.flip = .001; a.s.tail.v += 4; a.s.ear.v -= 4; return true; }
    const toward = (a, o) => face(a, (o.x ?? o) < a.x ? -1 : 1);
    function animate(a, dt) {
      for (const k in SPRING) a.q[k] = a.s[k].step(dt, a.to[k]);
      const h = a.up || a.seat ? 1 : clamp(high(a.x) / TALL(a), .8, 1); a.duck = (a.duck ?? h) + clamp(h - (a.duck ?? h), -dt * 3, dt * 3); a.q.sy *= a.duck;
      const w = LIFE[a.kind].wag; if (w && !a.asleep && a.mood !== 'angry') a.q.tail += wave(now / 1000, w[0] * (a.glad ? 1.7 : 1), a.seed / 9) * w[1] * (a.glad ? 1.4 : 1) * (a.kind === 'dog' && a.mood === 'wide' ? .2 : 1);
      if (!a.up && !a.hop) { if (a.asleep) a.q.sy += (Math.sin(now / 640 + a.seed) > 0 ? 1.1 : 0) / TALL(a); else if (Math.sin(now / 480 + a.seed * 2) > .4) a.q.hy += 1; }
      if (a.flip) { a.flip += dt / .16; if (a.flip >= .5) a.view = a.dir; a.thin = a.flip >= 1 ? 1 : Math.max(.3, Math.abs(Math.cos(a.flip * Math.PI))); if (a.flip >= 1) a.flip = 0; }
      if ((a.dart -= dt) < 0) { a.dart = rand(.9, 3); if (!a.act || a.act.prio === 0 && !a.keen) { a.look = pick([-1, 0, 0, 1]); if (chance(.3)) a.s.ear.v += pick([-7, 7]); } }
    }
    const puff = (a, n = 8) => { for (let i = 0; i < n; i++) fx.one('puff', a.x + rand(-R(a), R(a)), a.y - rand(0, TALL(a) * .8), { vx: rand(-16, 16), vy: -rand(2, 16), life: rand(.4, .8), shrink: true, big: chance(.5) }); };
    const nose = a => { const e = a.shine[1] || a.shine[0]; return e && !a.hop ? [e[0] + a.view * (a.back ? -4 : 4), e[1] + 3] : [a.x + a.dir * WIDE(a) * .42, a.y - TALL(a) * .5]; };
    const top = a => a.y - TALL(a) * (a.pose === 'lie' ? .72 : 1) * a.q.sy;
    const crumbs = (a, colors, n = 3) => { const [x, y] = nose(a); for (let i = 0; i < n; i++) fx.add({ x: x + rand(-2, 2), y: Math.min(y, a.y - 2), vx: rand(-22, 22), vy: -rand(14, 44), grav: 240, life: rand(.3, .6), color: pick(colors) }); };
    const soil = () => SOIL[sky.biome] || SOIL.plains;
    const dirt = (a, d, n = 3) => { for (let i = 0; i < n; i++) fx.add({ x: a.x + d * rand(2, 6), y: a.y - 1, vx: d * rand(20, 64), vy: -rand(30, 84), grav: 320, life: rand(.4, .8), color: pick(soil()), size: chance(.5) ? 2 : 1, bounce: true }); };
    const sweat = a => fx.one('drop', a.x - a.dir * 4, top(a) + 3, { vx: -a.dir * 16, vy: -18, grav: 130, life: .6, sway: undefined });
    const stars = (a, n = 3) => { for (let i = 0; i < n; i++) fx.one('star', a.x + (i - 1) * 7, top(a) - 2, { vx: (i - 1) * 9, vy: -10, life: .9 }); };
    const word = (a, icon, ms = 1300, kind = 'say') => { a.word = { icon, at: now, ms, kind }; };
    function voice(a, loud) { const s = LIFE[a.kind].say; if (!s || a.out || now - heard < (loud ? 260 : 9000)) return; heard = now; env.sound(s, a.v); }

    function relax(a) { Object.assign(a.to, REST); a.pose = a.up ? 'fly' : 'stand'; a.mood = 'open'; a.mouth = 0; a.look = 0; a.swing = a.hop ? a.swing : 0; a.back = a.keen = a.glad = a.peek = a.snap = a.asleep = false; a.wash = a.tongue = null; a.arrow = 0; a.sink = 0; a.pull = 0; a.gap = 0; a.goal = undefined; a.going = ''; }
    function start(a, name, gen, prio = 0) { if (a.gone || a.dead && prio < 9 || a.act && a.act.prio > prio) return false; if (a.busy) { later(0, () => start(a, name, gen, prio)); return false; } const was = a.act; a.act = null; was?.gen.return(); relax(a); a.act = { name, gen, prio }; a.wait = 0; a.each = null; a.last = name; return true; }
    function think(a, dt) {
      const act = a.act; if (!act) { if (((a.pause -= dt) < 0 || a.pause < 1.2 && tilted(a)) && !a.hop && !a.fall) begin(a); return; }
      if (a.hop || a.fall) return;
      if (a.each) { a.T += dt; if (a.each(a.T, dt) !== true && a.T < a.wait) return; if (a.act !== act) return; a.each = null; a.wait = 0; } else if ((a.wait -= dt) > 0) return;
      a.busy = true; let turn; try { turn = act.gen.next(); } catch (e) { console.warn('critter ' + a.kind + ' ' + act.name, e); turn = { done: true }; } a.busy = false; const { value, done } = turn; if (a.act !== act) return;
      if (done) { a.act = null; relax(a); a.pause = act.prio ? rand(.1, .5) : rand(.15, 1.3); } else if (Array.isArray(value)) { [a.wait, a.each] = value; a.T = 0; } else a.wait = value || 0;
    }
    function begin(a) {
      const L = LIFE[a.kind]; if (a.leave) return start(a, 'leave', ACT.leave(a), 3); if (tilted(a)) { a.tried = now + 7000; return start(a, 'footing', footing(a)); } if (a.brain || L.brain) return start(a, a.brain || L.brain, ACT[a.brain || L.brain](a));
      if ((L.night && night0 || L.day && !night0) && !a.guest && chance(.86)) return start(a, 'sleep', ACT.sleep(a, rand(22, 60)));
      const list = Object.entries(a.seat ? { flit: 1.2, look: 1, cock: L.do.cock || .5, preen: 2, call: L.do.call || 0, sing: L.do.sing || 0, boogie: L.do.boogie || 0, swivel: L.do.swivel || 0, wink: L.do.wink || 0, spread: L.do.spread || 0 } : L.do).filter(([k, w]) => w && (k !== a.last || k === 'stroll')); let r = Math.random() * list.reduce((s, [, w]) => s + w, 0); const name = (list.find(([, w]) => (r -= w) < 0) || list[0])[0];
      start(a, name, ACT[name](a));
    }
    const free = a => alive(a) && !a.leave && !a.out && !a.hop && !a.fall && !a.up && !a.seat && !a.asleep && (!a.act || a.act.prio === 0);
    const near = (a, test, far = 100) => { let best = null; for (const o of zoo) if (o !== a && alive(o) && (typeof test === 'string' ? o.kind === test : test(o)) && dist(a, o) < far && (!best || dist(a, o) < dist(a, best))) best = o; return best; };
    const human = (a, far = 200, test) => { let best = null; for (const p of folk) if (dist(a, p) < far && (!test || test(p)) && (!best || dist(a, p) < dist(a, best))) best = p; return best; };

    function* turn(a, d) { while (d && a.dir !== d) { const left = TURN - (now - a.turned); if (left > 0) yield left / 1000 + .01; face(a, d); } yield .06; }
    function* go(a, goal, { run = false, near: close = 3, secs = 14, low = 0, tidy = true } = {}) {
      const L = LIFE[a.kind], end = now + secs * 1000; a.going = run ? 'run' : 'walk'; if (typeof goal === 'number') a.goal = goal; if (L.move) a.pose = L.move;
      try {
        while (now < end) {
          const x = typeof goal === 'function' ? goal() : goal; if (x === null || x === undefined) return false;
          const left = Math.abs(x - a.x), d = x < a.x ? -1 : 1; if (left <= close) { if (tidy && !steady(a)) yield* footing(a); return true; }
          if (!L.side) yield* turn(a, d);
          const s = stride(a, d, low ? Math.min(left, low) : left, run); if (!s) { a.shut[d] = now + 8000; return false; }
          a.to.lag = run ? -.42 : -.18; if (L.waddle) a.to.tilt = (a.leg || 1) * L.waddle;
          if (s.big) { const sy = a.to.sy; a.to.sy = .78; a.s.hy.v += 20; yield .12; a.to.sy = sy; }
          if (low) jump(a, s.dx, s.up, s.big ? s.H : 1, { T: s.big ? 0 : .13 }); else jump(a, s.dx, s.up, s.H, { T: s.T }); if (run && chance(.4)) fx.dust(a.x - d * 3, a.y, 1, -d);
          yield 0; if (s.big) yield .1; else if (!run && L.walk[3]) yield L.walk[3] * rand(.7, 1.4);
        }
        return false;
      } finally { a.going = ''; a.goal = undefined; a.to.lag = 0; if (L.waddle) a.to.tilt = 0; if (L.move && a.pose === L.move) a.pose = 'stand'; }
    }
    function* footing(a) { if (a.up || a.seat || steady(a)) return; for (let i = 2; i < 110; i += 2) for (const d of [a.dir, -a.dir]) { const x = a.x + d * i; if (x > lo + 2 && x < hi - 2 && !wet(a, x) && steady(a, x) && Math.abs(floor(a, x) - a.y) <= STEP && passes(a, x)) { yield* go(a, x, { near: 1, secs: 5, tidy: false }); return; } } }
    function* bed(a) { const ok = x => spot(a, x) && quiet(x); if (a.up || a.seat || ok(a.x)) return true; for (let i = 0, n = 0; i < 60 && n < 4; i++) { const x = a.x + pick([-1, 1]) * rand(8, 40 + i * 6); if (!ok(x)) continue; n++; if (yield* go(a, x, { secs: 12 })) return true; } yield* footing(a); return quiet(a.x) && steady(a); }
    const inch = (a, d, len, H) => { const s = stride(a, d, len); if (!s || s.big || !steady(a, a.x + s.dx) || grove(a.x + s.dx) && !grove(a.x)) return false; jump(a, s.dx, 0, H ?? s.H, { T: s.T }); return true; };
    function* bite(a, n, colors) { const [hx, hy, hr] = ART[a.kind].eat; set(a, { hx, hy, hr, ear: .15 }); a.mood = 'half'; yield .26; while (n--) { a.mouth = 1; a.s.hr.v -= 2; crumbs(a, colors); yield .1; a.mouth = 0; a.s.hr.v += 2; yield rand(.12, .24); } set(a, { hx: 0, hy: 0, hr: 0, ear: 0 }); yield .2; }
    function* chew(a, n) { while (n--) { a.mouth = 1; a.to.hy = 1; yield .12; a.mouth = 0; a.to.hy = 0; yield rand(.1, .18); } a.mood = 'open'; }
    const sniffing = a => T => { a.to.hy = (a.sniffY || 0) + (wave(T, 4.5) > 0 ? 1 : 0); };

    const gap = (a, x) => { const c = lid(x), y1 = floor(a, x) - (a.landing ? 0 : 3), y0 = c + TALL(a) + 2; return env.outdoors() && a.y < c - 14 ? [-1e3, c - 16] : [y0, y1]; };
    function steer(a, dt, x, y, { speed = LIFE[a.kind].fly, close = 3, amp = .95, hz = LIFE[a.kind].hz, glide = .35 } = {}) {
      const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy) || 1, v = Math.min(speed, d * 3.2 + 7), ease = Math.min(1, dt * 5);
      a.vx += (dx / d * v - a.vx) * ease; a.vy += (dy / d * v - a.vy) * ease; let nx = a.x + a.vx * dt; if (!a.out) nx = clamp(nx, lo + 5, hi - 5);
      const [f0, f1] = gap(a, nx + Math.sign(a.vx) * 5), [y0, y1] = gap(a, a.x);
      if (f0 > f1 || a.y < f0 - .5 || a.y > f1 + .5) { nx = a.x; a.vx *= .6; a.vy = f0 > f1 ? a.vy : (a.y < f0 ? 1 : -1) * Math.max(34, speed * .7); a.jam = (a.jam || 0) + dt; } else a.jam = 0;
      a.x = nx; const ny = a.y + a.vy * dt; a.y = y0 > y1 ? ny : ny < y0 ? Math.min(y0, Math.max(ny, a.y + 90 * dt)) : ny > y1 ? Math.max(y1, Math.min(ny, a.y - 90 * dt)) : ny;
      const climb = clamp(-a.vy / speed, -1, 1); a.beat = (a.beat || 0) + dt * hz * (climb < -.25 ? glide : 1 + Math.max(0, climb) * .7); a.s.wing.x = a.to.wing = Math.sin(a.beat * TAU) * amp; a.s.wing.v = 0;
      a.to.tilt = clamp(a.vy / speed, -.8, .8) * .45; if (Math.abs(a.vx) > 9) face(a, a.vx < 0 ? -1 : 1); return d <= close;
    }
    function* rise(a) { if (a.up) return; const high = a.seat; set(a, { sy: .74, wing: .6 }); yield .1; a.seat = null; a.up = true; a.pose = 'fly'; a.vy = -80; a.vx = a.dir * 24; a.to.sy = 1; a.s.sy.v += 4; if (!high) fx.dust(a.x, a.y, 2); if (a.kind !== 'bat' && chance(.35)) fx.one('feather', a.x, a.y - 8, { vy: 6, life: 1.6 }); }
    function settle(a, seat = null) { a.up = false; a.pose = 'stand'; a.vx = a.vy = 0; a.seat = seat; set(a, { wing: 0, tilt: 0 }); a.s.sy.v -= 3.4; a.s.hy.v += 20; }
    function* fly(a, x, y, o = {}) {
      const X = typeof x === 'function' ? x : () => x, Y = typeof y === 'function' ? y : () => y; yield* rise(a); let there = false; a.landing = !!o.seat; a.jam = 0;
      try { yield [o.secs || 9, (T, dt) => (there = steer(a, dt, X(), Y(), { close: o.seat ? 2 : 4, ...o })) || a.jam > 1.4]; } finally { a.landing = false; }
      if (o.seat && there) settle(a, o.seat === true ? null : o.seat); return there;
    }
    function roost(a) {
      const list = env.perches().filter(p => p.x > lo + 6 && p.x < hi - 6 && Math.abs(p.x - a.x) > 14 && !zoo.some(o => o !== a && o.seat && Math.abs(o.x - p.x) < 14 && Math.abs(o.y - p.y) < 14)), n = a.kind === 'vulture' || a.kind === 'owl' ? .9 : .5;
      if (list.length && chance(n)) { const p = pick(list); return { x: p.x, y: p.y, seat: { y: p.y, x: p.x } }; }
      for (let i = 0; i < 16; i++) { const x = rand(lo + 12, hi - 12); if (spot(a, x) && (high(x) > 900 || !env.outdoors())) return { x, y: floor(a, x), seat: true }; } return null;
    }

    const ACT = {
      *look(a) { a.look = 1; set(a, { hx: 1, ear: -.3 }); yield rand(.3, .7); if (chance(.65)) { a.back = true; a.s.hr.v += 3; a.s.ear.v += 5; a.to.hx = -1; yield rand(.5, 1.1); a.back = false; a.s.hr.v -= 2; } a.look = pick([-1, 0]); yield rand(.2, .5); },
      *yawn(a) { a.mood = 'half'; set(a, { hr: -.24, hy: -1, ear: .35 }); yield .3; a.mouth = 3; a.mood = 'sleep'; a.to.sy = 1.06; yield rand(.6, .9); a.mouth = 0; set(a, { hr: .12, hy: 1, ear: 0, sy: 1 }); a.mood = 'half'; yield .3; set(a, { hr: 0, hy: 0 }); a.mood = 'open'; yield .2; },
      *sneeze(a) {
        for (let i = 1; i < 3; i++) { a.mood = 'wide'; a.mouth = 2; set(a, { hr: -.15 * i, hy: -i }); yield .22; a.to.hr = -.07 * i; yield .15; }
        a.mood = 'blink'; a.mouth = 1; set(a, { hr: .45, hx: 3, hy: 3 }); a.s.sy.v -= 4; a.s.ear.v += 9; a.s.tail.v -= 6; const [x, y] = nose(a); for (let i = 0; i < 7; i++) fx.add({ x, y, vx: a.dir * rand(20, 70), vy: rand(-22, 16), life: rand(.2, .45), color: pick(['#ffffff', '#cfe9ff']) }); if (!a.out) env.sound('sneeze');
        yield .24; set(a, { hr: 0, hx: 0, hy: 0 }); a.mouth = 0; yield* ACT.shake(a);
      },
      *shake(a, colors) { a.mood = 'blink'; const wild = a.pose === 'stand'; yield [.6, T => { const k = 1 - T / .75, s = wave(T, 8); jolt(a, 'hr', s * .28 * k); jolt(a, 'ear', -s * .9 * k); jolt(a, 'tail', s * .6 * k); if (wild) jolt(a, 'tilt', -s * .1 * k); if (colors && chance(.5)) fx.add({ x: a.x + rand(-8, 8), y: a.y - TALL(a) * .5, vx: rand(-60, 60), vy: -rand(10, 60), grav: 240, life: .5, color: pick(colors) }); }]; a.mood = 'open'; a.wash = null; yield .15; },
      *scratch(a) {
        const sits = SITS.has(a.kind); if (sits && a.pose !== 'sit') { a.pose = 'sit'; a.s.sy.v -= 2.5; yield .25; } a.mood = 'happy'; set(a, sits ? { hr: .3, hx: 1, hy: 1 } : { hr: .2, hy: 1 });
        yield [rand(.9, 1.6), T => { if (sits) jolt(a, 'arm', -2.1 + wave(T, 6) * .5); else a.swing = wave(T, 7) * .5; jolt(a, 'ear', wave(T, 6) * .4); if (chance(.05)) fx.add({ x: a.x + rand(-6, 6), y: a.y - TALL(a) * .6, vx: rand(-14, 14), vy: -10, grav: 30, life: .7, color: '#f3e8d8' }); }];
        a.swing = 0; set(a, { hr: 0, hx: 0, hy: 0 }); a.mood = 'open'; yield .3;
      },
      *stretch(a) { set(a, { tilt: .15, hy: 2, hr: -.2, tail: .5, ear: .3 }); a.mood = 'happy'; yield .9; set(a, { tilt: -.12, hy: -2, hr: -.1, sy: 1.08 }); yield .5; set(a, { ...REST }); a.mood = 'open'; yield .2; },
      *sniff(a) { const [hx, hy, hr] = ART[a.kind].eat; for (let n = int(1, 3); n--;) { a.sniffY = hy * .8; set(a, { hx: hx * .9, hy: a.sniffY, hr: hr * .7, ear: -.2 }); yield .2; yield [rand(.6, 1.1), sniffing(a)]; if (chance(.25)) voice(a); if (n && inch(a, a.dir, 8)) yield 0; } set(a, { hx: 0, hy: 0, hr: 0, ear: 0 }); yield .2; if (chance(.12)) yield* ACT.sneeze(a); },
      *graze(a) { const green = ['desert', 'badlands', 'nether', 'end', 'snow'].includes(sky.biome) ? soil() : ['#7ac63c', '#4f9f38', '#b6e06a']; for (let n = int(1, 3); n--;) { yield* bite(a, int(2, 4), green); yield* chew(a, int(3, 6)); if (n && inch(a, a.dir, 8)) yield .1; } if (a.kind === 'sheep' && chance(.4)) yield* ACT.pronk(a); },
      *cud(a) { a.mood = 'half'; for (let i = int(5, 10); i--;) { a.mouth = 1; set(a, { hx: i % 2 ? 1 : -1, hy: 1 }); yield .16; a.mouth = 0; a.to.hy = 0; yield .2; if (chance(.12)) { a.s.ear.v += 9; a.s.tail.v += 7; } } set(a, { hx: 0 }); if (chance(.3)) { a.mood = 'happy'; yield .6; } },
      *call(a) { a.mouth = 1; set(a, { hr: -.22, hy: -1, sy: 1.05 }); a.s.ear.v -= 4; voice(a, a.act?.prio > 0); yield .42; a.mouth = 0; set(a, { hr: 0, hy: 0, sy: 1 }); yield .3; },
      *stroll(a) { const x = somewhere(a); if (x === null) return yield* ACT.look(a); yield* go(a, x); yield .1; if (chance(.25)) yield* ACT.look(a); },
      *joy(a) { a.mood = 'happy'; a.glad = true; a.mouth = 1; for (let n = int(2, 3); n--;) { set(a, { sy: .84 }); yield .07; a.to.sy = 1; jump(a, 0, 0, rand(5, 9)); yield .05; } a.mouth = 0; yield .4; },
      *sit(a) { a.pose = 'sit'; a.s.sy.v -= 3; yield .4; for (let n = int(2, 4); n--;) { yield* pick([ACT.look, ACT.look, ACT.yawn, ACT.scratch, a.kind === 'dog' ? ACT.pant : ACT.gawp])(a); yield rand(.4, 1.3); } a.pose = 'stand'; a.s.sy.v += 2.5; yield .2; },
      *gawp(a) { a.mood = pick(['half', 'happy', 'open']); yield rand(.8, 1.8); a.mood = 'open'; if (chance(.4)) { a.mood = 'wink'; yield .35; a.mood = 'open'; } },
      *pant(a) { a.mouth = 1; a.mood = 'happy'; yield [rand(1, 2), T => { a.to.hy = wave(T, 3) > 0 ? 1 : 0; }]; a.mouth = 0; a.to.hy = 0; a.mood = 'open'; },
      *lie(a) { if (!(yield* bed(a))) return yield* ACT.look(a); a.pose = 'lie'; a.s.sy.v -= 4; a.to.hy = 1; yield .5; for (let n = int(2, 4); n--;) { yield* pick([ACT.look, ACT.yawn, ACT.gawp, ACT.cud])(a); a.to.hy = 1; yield rand(.6, 1.8); } a.pose = 'stand'; a.to.hy = 0; a.s.sy.v += 3; yield .3; },
      *sleep(a, secs = rand(8, 16)) {
        if (!(yield* bed(a))) return yield* ACT.look(a); yield* ACT.yawn(a); a.pose = 'lie'; a.s.sy.v -= 4; set(a, { hy: 1, ear: .3 }); a.mood = 'half'; yield .6; a.mood = 'sleep'; a.asleep = true;
        for (let t = 0; t < secs; t += 1.7) { fx.one('zed', a.x + a.dir * WIDE(a) * .3, top(a), { vx: a.dir * 4, vy: -9, life: 1.5, big: chance(.35) }); if (chance(.1)) { a.s.ear.v += 9; a.s.tail.v += 6; a.s.hy.v -= 22; } yield 1.7; }
        a.asleep = false; a.mood = 'half'; yield .4; a.pose = 'stand'; a.s.sy.v += 3; yield .2; yield* ACT.stretch(a);
      },
      *visit(a, who) {
        const o = who || near(a, b => free(b) && !ART[b.kind].hostile && !TINY.has(b.kind) && !grove(b.x, 50), 120); if (!o) return yield* ACT.look(a); const side = a.x < o.x ? -1 : 1;
        if (!(yield* go(a, () => alive(o) && !o.up ? o.x + side * (R(a) + R(o) + 3) : null, { secs: 6 })) || !alive(o)) return; yield* turn(a, -side);
        if (free(o)) start(o, 'meet', ACT.meet(o, a), 1); a.keen = true; a.sniffY = 0; set(a, { hx: 2, hr: .1, ear: -.3 }); yield [.9, sniffing(a)]; a.glad = true;
        if (chance(.55)) { a.mood = 'happy'; fx.hearts((a.x + o.x) / 2, Math.min(top(a), top(o)), 1); yield .8; } else if (chance(.4)) yield* ACT.sneeze(a); else yield* ACT.joy(a);
      },
      *meet(a, o) { yield* turn(a, o.x < a.x ? -1 : 1); a.mood = 'wide'; set(a, { hx: 1, ear: -.4 }); yield .35; a.mood = 'open'; a.sniffY = 0; yield [.8, sniffing(a)]; a.mood = 'happy'; a.glad = true; yield .8; },
      *leave(a) {
        if (WINGS.has(a.kind) || AIR.has(a.kind)) { a.up || (yield* rise(a)); if (!env.outdoors()) { puff(a, 5); return gone(a); } const x = home(a, a.x + a.dir * rand(40, 120)); yield [8, (T, dt) => { steer(a, dt, x, -40); return a.y < -26; }]; return gone(a); }
        const d = open(-1) && (!open(1) || a.x < W / 2) ? -1 : open(1) ? 1 : 0; if (d) { a.out = true; if (yield* go(a, d < 0 ? -WIDE(a) : W + WIDE(a), { run: a.kind === 'tumbleweed' || a.hurry, secs: 40 })) return gone(a); a.out = false; }
        a.mood = 'wide'; a.to.sy = 1.15; yield .2; puff(a); gone(a);
      },
      *arrive(a, x) { a.keen = true; if (a.up) yield [6, (T, dt) => steer(a, dt, x, floor(a, x) - 46)]; else yield* go(a, x, { secs: 20 }); a.out = false; if (!a.up && (a.x < lo + 2 || a.x > hi - 2)) a.x = home(a, a.x); a.brain = ''; if (!a.up) yield* ACT.look(a); },
      *flee(a, from, far = rand(50, 100)) {
        a.mood = 'wide'; a.keen = true; set(a, { ear: .7, sy: 1.1 }); word(a, 'bang', 700, 'shout'); jump(a, 0, 0, 5); yield .04; let d = a.x < from ? -1 : 1; if (a.shut[d] > now || !stride(a, d, 20, true)) d = -d;
        a.to.sy = 1; yield* go(a, home(a, a.x + d * far), { run: true, secs: 3.5 }); a.mood = 'wide'; yield* turn(a, -d); sweat(a); yield rand(.5, 1); a.mood = 'open'; yield* ACT.look(a);
      },
      *flinch(a, what) {
        yield rand(0, .16); a.mood = 'wide'; a.keen = true; a.mouth = 2; set(a, { ear: .8, sy: 1.12 }); if (!a.up && !a.seat) jump(a, 0, 0, rand(4, 9)); yield .12; a.mouth = 0; a.to.sy = 1;
        if (what === 'firework') { set(a, { hr: -.32, hy: -1, ear: -.3 }); yield rand(.8, 1.4); a.mood = 'happy'; yield rand(.8, 1.6); return; }
        if (a.kind === 'goat' && chance(.6)) { yield* ACT.faint(a); return; } if (a.kind === 'turtle') return yield* ACT.hide(a); if (a.kind === 'armadillo') return yield* ACT.ball(a);
        set(a, { sy: .88, hy: 2 }); a.mood = 'sad'; sweat(a); yield [rand(1, 1.7), T => { a.to.hx = wave(T, 7) > 0 ? .6 : -.6; }]; a.mood = 'open'; set(a, REST); yield .3;
      },
      *faint(a) { a.mood = 'dizzy'; a.pose = 'back'; a.s.sy.v -= 5; fx.dust(a.x, a.y, 4); stars(a); yield 1.7; a.mood = 'open'; yield .3; a.pose = 'stand'; a.s.sy.v += 5; jump(a, 0, 0, 6); yield .1; yield* ACT.shake(a); },
      *petted(a) { const nap = a.asleep || a.pose === 'lie'; a.keen = a.glad = true; a.mood = 'happy'; a.s.sy.v -= 5; set(a, { hr: -.1, ear: .3 }); fx.hearts(a.x, top(a), 3); voice(a, true); if (!nap && !a.up && !a.seat) { yield .12; jump(a, 0, 0, 5); } yield .35; if (a.kind === 'cat') env.sound('purr'); a.mood = 'love'; yield .7; a.mood = 'happy'; yield .7; if (a.kind === 'dog') yield* ACT.whirl(a); },
      *greet(a, x, what, end) {
        a.keen = a.glad = true; if (Math.abs(x - a.x) > 6) yield* go(a, x, { run: Math.abs(x - a.x) > 50, near: 4, secs: 4 }); let close = 0; a.mood = 'open';
        while (now < end) { const p = human(a, 170); if (!p) return null; yield* turn(a, p.x < a.x ? -1 : 1); if (p.act === what && dist(a, p) < 60 || dist(a, p) < 40 && ++close > 7) return p; if (chance(.12)) { a.mood = pick(['happy', 'wide', 'open']); jump(a, 0, 0, 3); } set(a, { hr: pick([0, -.1, .08]) }); yield .22; }
        return null;
      },
      *pet(a, x, dir, ms) {
        const p = yield* ACT.greet(a, x, 'pet', now + ms); if (!p) return; if (chance(.4) && SITS.has(a.kind)) { a.pose = 'sit'; a.s.sy.v -= 2; } a.mood = 'happy'; const end = now + 4200, on = () => now < end && person(p.id) && (now < end - 3000 || person(p.id).act === 'pet'); if (a.kind === 'cat') env.sound('purr'); else voice(a, true);
        while (on()) { set(a, { hr: -.14, hx: 2, hy: -1, ear: .4 }); yield .5; set(a, { hr: .1, hx: 1, hy: 1 }); yield .5; if (chance(.4)) { a.mood = pick(['love', 'happy', 'sleep']); fx.hearts(...nose(a), 1); } } a.pose = 'stand'; set(a, { ...REST }); yield .2; if (chance(.4)) yield* ACT.joy(a);
      },
      *feed(a, x, dir, ms) {
        a.mood = 'beg'; const p = yield* ACT.greet(a, x, 'feed', now + ms); if (!p) return; const end = now + 3800; a.mood = 'beg'; yield .5; while (now < end - 500) { yield* bite(a, 2, ['#d9b25a', '#b58b3a', '#f3dfa0']); yield* chew(a, 2); a.mood = 'happy'; } fx.hearts(a.x, top(a), 2); yield* ACT.joy(a);
      },
      *fetch(a, x) {
        const p = human(a, 160) || owner(); a.keen = a.glad = true; a.mood = 'beg'; if (p) yield* turn(a, p.x < a.x ? -1 : 1); for (let i = 0; i < 3; i++) { set(a, { tilt: .14, hy: 2, tail: .4 }); yield .3; set(a, { tilt: 0, hy: 0 }); jump(a, 0, 0, 4); yield .12; }
        a.mouth = 1; yield* go(a, home(a, x), { run: true, near: 5, secs: 4 }); set(a, { hy: 7, hx: 2, hr: .35 }); yield .16; a.mouth = 0; a.load = 'bone'; a.s.hr.v -= 5; set(a, { hy: 0, hx: 0, hr: 0 });
        try { a.mood = 'happy'; yield .2; const q = p && person(p.id); if (q) yield* go(a, () => { const w = person(p.id); return w ? w.x + (a.x < w.x ? -23 : 23) : null; }, { run: true, near: 5, secs: 5 }); if (q) yield* turn(a, q.x < a.x ? -1 : 1); set(a, { hy: 6, hr: .3 }); yield .2; } finally { a.load = null; }
        drops(a, 'bone'); set(a, { hy: 0, hr: 0 }); a.mouth = 1; voice(a, true); fx.hearts(a.x, top(a), 2); a.pose = 'sit'; yield 1.2;
      },
      *dunk(a) { a.mood = 'wide'; a.keen = true; splash(a.x, a.y, poolAt(a.x)?.kind); env.sound('splash'); word(a, 'bang', 700, 'shout'); jump(a, 0, 0, 8); yield .05; const p = poolAt(a.x); if (!p) return; const d = a.x - p.x0 < p.x1 - a.x ? -1 : 1; for (const s of [d, -d]) if (yield* go(a, (s < 0 ? p.x0 : p.x1) + s * (R(a) + 6), { run: true, secs: 1.5 })) break; yield* ACT.shake(a, ['#9fd4ff', '#ffffff']); },
      *cold(a, d) {
        a.mood = 'dizzy'; a.keen = true; a.s.sy.v -= 5; a.s.hr.v += d * a.dir * 6; yield .3; const glad = ['dog', 'bear', 'penguin', 'snowman', 'golem'].includes(a.kind) || a.kind === 'fox' && a.v;
        if (a.kind === 'cat') { a.mood = 'angry'; set(a, { sy: 1.14, ear: .8, tail: -.5 }); env.sound('spit'); yield .8; } if (a.kind === 'turtle') return yield* ACT.hide(a); if (a.kind === 'armadillo') return yield* ACT.ball(a); if (a.kind === 'shulker') return yield* ACT.shut(a); if (a.kind === 'enderman') return yield* ACT.blinkOut(a);
        yield* ACT.shake(a, ['#ffffff', '#dfe9f7']); if (glad) { voice(a, true); return yield* ACT.joy(a); } if (a.kind === 'goat') { const p = human(a, 130); if (p) return yield* ACT.ram(a, p); } if (a.kind === 'llama') return yield* ACT.spit(a);
        if (SHY.has(a.kind)) return yield* ACT.flee(a, a.x - d * 10); a.mood = 'angry'; word(a, 'anger', 900); voice(a, true); yield 1;
      },
      *groom(a) { a.pose = 'sit'; a.s.sy.v -= 2.5; yield .3; a.mood = 'happy'; for (let n = int(2, 3); n--;) { set(a, { hr: .25, hx: 1, hy: 2 }); yield [rand(.8, 1.3), T => { jolt(a, 'arm', -2 + wave(T, 2.6) * .35); a.mouth = wave(T, 2.6) > .2 ? 1 : 0; }]; a.mouth = 0; yield [.7, T => { jolt(a, 'arm', -2.6 + wave(T, 3) * .3); jolt(a, 'ear', -Math.abs(wave(T, 1.5)) * .5); }]; } set(a, { hr: 0, hx: 0, hy: 0, arm: 0 }); a.mood = 'open'; yield .5; },
      *loaf(a) { if (!(yield* bed(a))) return yield* ACT.look(a); a.pose = 'lie'; a.s.sy.v -= 3.5; a.mood = 'half'; yield rand(1, 2); a.mood = 'happy'; for (let n = int(2, 4); n--;) { yield rand(1.2, 2.4); if (chance(.3)) a.s.ear.v += 8; if (chance(.2)) yield* ACT.yawn(a); a.mood = pick(['happy', 'half', 'sleep']); } a.pose = 'stand'; a.s.sy.v += 2.5; yield .15; yield* ACT.stretch(a); },
      *zoom(a) { a.mood = 'wide'; set(a, { ear: .4, sy: .86, tail: .5 }); a.keen = true; yield .4; a.to.sy = 1; let d = a.dir; for (let n = int(2, 4); n--;) { yield* go(a, home(a, a.x + d * rand(50, 90)), { run: true, secs: 2 }); a.mood = 'wide'; d = -d; } a.mood = 'happy'; yield* ACT.groom(a); },
      *rub(a) {
        const p = human(a, 150, q => q.standing && !q.walking); if (!p) return yield* ACT.loaf(a); const side = a.x < p.x ? -1 : 1; if (!(yield* go(a, () => person(p.id) ? person(p.id).x + side * 17 : null, { secs: 6 }))) return; yield* turn(a, -side); a.keen = a.glad = true;
        a.mood = 'happy'; for (let i = 0; i < 3; i++) { set(a, { tilt: -.08, hr: .3, hx: 3, hy: -1, tail: .4 }); yield .45; set(a, { tilt: .08, hr: -.1, hx: 0 }); yield .35; } env.sound('purr'); fx.hearts(a.x, top(a), 2); env.react(p.id, 'love', 1500); yield .8;
      },
      *stalk(a, o) {
        a.keen = true; a.mood = 'wide'; set(a, { ear: -.5, sy: .82, hy: 2, tail: -.2 }); yield .3; const X = () => alive(o) ? o.x : null, side = () => a.x < o.x ? -1 : 1;
        yield* go(a, () => X() === null ? null : o.x + side() * 26, { low: 3, near: 5, secs: 5 }); if (!alive(o) || dist(a, o) > 60) return yield* ACT.look(a); yield* turn(a, o.x < a.x ? -1 : 1);
        a.mood = 'wide'; set(a, { sy: .78, hy: 3 }); yield [.9, T => { jolt(a, 'tilt', wave(T, 4) * .06); a.to.tail = wave(T, 4) * .5; }]; if (!alive(o)) return; const d = o.x < a.x ? -1 : 1, dx = Math.min(room(a, d, 40), Math.abs(o.x - a.x) + 4); set(a, { sy: 1.12, hr: -.2, hy: 0, tilt: -.3, ear: -.3 }); if (o.up) o.scare = now + 900; else if (alive(o)) startle(o, a.x);
        jump(a, d * dx, 0, o.up ? clamp(a.y - o.y + 4, 12, 26) : 12, { run: t => { a.to.tilt = -.3 + t * .7; } }); yield 0; set(a, { tilt: 0, sy: 1, hr: .3, hy: 4, ear: .4 }); a.s.sy.v -= 5; fx.dust(a.x, a.y, 3); a.mood = 'dizzy'; yield .5; set(a, { hr: 0, hy: 0, ear: 0 }); a.mood = 'open'; yield* ACT.look(a); yield* footing(a); yield* ACT.groom(a);
      },
      *cuddle(a) { const p = owner(); if (!p) return yield* ACT.loaf(a); const side = a.x < p.x ? -1 : 1; yield* go(a, () => person(p.id) ? person(p.id).x + side * 24 : null, { secs: 9 }); yield* turn(a, -side); yield* ACT.sleep(a, rand(20, 45)); },
      *heel(a) {
        const p = owner(); if (!p) return yield* ACT.stroll(a); const side = a.x < p.x ? -1 : 1, far = dist(a, p); if (far > 34) yield* go(a, () => { const q = person(p.id); return q ? q.x + side * 23 : null; }, { run: far > 90 || p.walking, near: 6, secs: 7 });
        yield* turn(a, (person(p.id)?.x ?? a.x + 1) < a.x ? -1 : 1); a.glad = true; if (p.sleeping) return yield* ACT.sleep(a, rand(10, 26)); if (chance(.6)) { a.pose = 'sit'; a.s.sy.v -= 2.5; } a.mood = 'happy'; yield* ACT.pant(a); if (chance(.35)) yield* ACT.beg(a);
      },
      *beg(a) { const p = human(a, 90); if (p) yield* turn(a, p.x < a.x ? -1 : 1); a.pose = 'sit'; a.mood = 'beg'; a.keen = a.glad = true; a.s.sy.v -= 2; yield .5; set(a, { hr: -.16, hy: -1 }); yield [1.8, T => { jolt(a, 'arm', -1.5 + wave(T, 2) * .35); }]; a.to.arm = 0; if (chance(.5)) { voice(a, true); a.mouth = 1; a.s.sy.v += 3; yield .3; a.mouth = 0; } if (p && chance(.5)) env.react(p.id, 'laugh', 1200); yield .8; a.mood = 'happy'; yield .5; },
      *bark(a, o, n = int(2, 3)) { a.keen = true; if (o) yield* turn(a, o.x < a.x ? -1 : 1); while (n--) { a.mood = 'angry'; set(a, { hr: .1, hy: 1, sy: .92 }); yield .12; a.mouth = 1; set(a, { hr: -.24, hx: 2, sy: 1.06 }); env.sound('woof'); jump(a, 0, 0, 3); yield .1; a.mouth = 0; set(a, { hr: 0, hx: 0, sy: 1 }); yield rand(.15, .4); } },
      *dig(a) {
        const [hx, hy, hr] = ART[a.kind].eat; if (LIFE[a.kind].move) a.pose = LIFE[a.kind].move; set(a, { hx, hy: hy * .8, hr, tilt: a.kind === 'dog' ? .12 : .06, tail: .4 }); a.keen = true; a.mood = 'half'; yield .2; yield [rand(1.1, 1.9), T => { a.swing = wave(T, 6); if (chance(.35)) dirt(a, -a.dir, 1); }]; a.swing = 0; if (a.kind !== 'dog' || chance(.6)) { set(a, { ...REST }); a.mood = 'open'; yield* ACT.shake(a, soil()); return; }
        a.load = 'bone'; set(a, { ...REST }); a.mood = 'happy'; a.glad = true; a.s.hr.v -= 6; fx.one('star', ...nose(a), { life: .7 }); try { jump(a, 0, 0, 7); yield .2; const p = owner(), side = p && a.x < p.x ? -1 : 1; if (p) yield* go(a, () => person(p.id) ? person(p.id).x + side * 23 : null, { near: 5, secs: 7 }); yield .3; } finally { a.load = null; } drops(a, 'bone'); a.pose = 'sit'; yield* ACT.pant(a);
      },
      *whirl(a) { a.mood = 'wide'; a.glad = true; set(a, { hr: .3, hy: 2, tail: .8 }); for (let n = int(3, 4); n--;) { face(a, -a.dir); jump(a, 0, 0, 4, { T: .2 }); yield .34; } a.mood = 'dizzy'; stars(a); set(a, { ...REST }); yield [.8, T => { a.to.tilt = wave(T, 1.4) * .12; }]; a.to.tilt = 0; a.mood = 'happy'; yield .4; },
      *roll(a) { yield* footing(a); a.pose = 'back'; a.s.sy.v -= 4; a.mood = 'happy'; a.glad = true; fx.dust(a.x, a.y, 3); yield [rand(1.4, 2.4), T => { a.swing = wave(T, 2.2) * .8; jolt(a, 'tilt', wave(T, 1.6) * .1); if (chance(.05)) dirt(a, pick([-1, 1]), 1); }]; a.swing = 0; a.pose = 'stand'; a.s.sy.v += 4; yield* ACT.shake(a, soil()); },
      *guard(a, o) { a.keen = true; a.mood = 'angry'; word(a, 'anger', 900); while (alive(o) && !o.leave && dist(a, o) < 190) { const side = a.x < o.x ? -1 : 1; if (dist(a, o) < 22) yield* go(a, home(a, a.x + side * 26), { run: true, secs: 1 }); else yield* go(a, () => alive(o) ? o.x + side * 30 : null, { run: true, near: 9, secs: 1.6 }); if (alive(o)) { yield* ACT.bark(a, o); if (['fox', 'skeleton'].includes(o.kind) && dist(a, o) < 60) startle(o, a.x, 3); } yield rand(.1, .5); } a.mood = 'happy'; a.glad = true; yield* ACT.joy(a); },
      *chase(a, o) { a.keen = a.glad = true; set(a, { tilt: .14, hy: 2, tail: .5 }); a.mood = 'happy'; voice(a, true); yield .5; a.to.tilt = 0; a.mouth = 1; const end = now + 4200; while (now < end && alive(o) && !o.up) { yield* go(a, () => alive(o) && !o.up ? o.x : null, { run: true, near: 15, secs: .7 }); if (dist(a, o) < 20) break; } if (!alive(o) || o.up || dist(a, o) > 40) return yield* ACT.pant(a); if (o.kind !== 'chicken') return yield* ACT.joy(a); start(o, 'cross', ACT.cross(o, a), 2); yield .5; yield* ACT.flee(a, o.x, 60); },
      *cross(a, o) { yield* turn(a, o.x < a.x ? -1 : 1); a.mood = 'angry'; a.keen = true; for (let i = 0; i < 4; i++) { jolt(a, 'wing', 1.1); set(a, { hx: 3, hr: .4, wing: .4 }); yield .1; set(a, { hx: 0, hr: 0 }); yield .1; } voice(a, true); a.to.wing = 0; yield .5; a.mood = 'happy'; yield .6; },
      *peck(a) { const [hx, hy, hr] = ART[a.kind].eat; for (let n = int(2, 6); n--;) { set(a, { hx, hy, hr, tilt: .12, wing: .1 }); yield .1; a.s.sy.v -= 1; crumbs(a, soil(), 1); yield .06; set(a, { hx: 0, hy: 0, hr: 0, tilt: 0, wing: 0 }); yield rand(.1, .32); if (chance(.18) && a.kind === 'chicken') { yield [.4, T => { a.swing = wave(T, 5); if (chance(.3)) dirt(a, -a.dir, 1); }]; a.swing = 0; } } },
      *flap(a) { a.mood = 'happy'; const arms = a.kind === 'penguin' ? 'arm' : 'wing', beat = T => jolt(a, arms, .7 + wave(T, 6) * .65); yield [.4, beat]; jump(a, 0, 0, 8, { T: .42, run: t => beat(.4 + t * .42) }); yield 0; yield [.35, beat]; if (a.kind !== 'penguin') fx.one('feather', a.x, a.y - 10, { vy: 6, life: 1.5 }); voice(a, a.act?.prio > 0); yield .2; },
      *preen(a) { a.mood = 'half'; const far = a.kind === 'vulture'; a.back = !far; for (let n = int(3, 6); n--;) { set(a, { hx: far ? -4 : 0, hy: far ? 5 : 3, hr: far ? 1 : .5, wing: .25 }); yield .12; set(a, { hy: far ? 4 : 2, hr: far ? .8 : .3 }); yield .1; } a.back = false; set(a, { ...REST }); a.mood = 'open'; yield* ACT.shake(a); if (chance(.3) && WINGS.has(a.kind)) fx.one('feather', a.x, a.y - 8, { vy: 6, life: 1.6 }); },
      *lay(a) {
        if (zoo.filter(o => o.kind === 'egg').length >= 2 || zoo.filter(o => o.kind === 'chick').length >= 3 || !(a.act?.prio > 0) && zoo.filter(o => !o.hostile).length >= cap()) return yield* ACT.peck(a); a.pose = 'lie'; a.s.sy.v -= 3; a.mood = 'half'; yield .8; a.mood = 'blink'; yield [.9, T => { jolt(a, 'tilt', wave(T, 7) * .08); }];
        a.mood = 'wide'; a.pose = 'stand'; a.s.sy.v += 6; add('egg', a.x, { dir: 1 }); jump(a, (room(a, a.dir, 9) > 7 ? 1 : room(a, -a.dir, 9) > 7 ? -1 : 0) * a.dir * 8, 0, 9, { run: t => jolt(a, 'wing', .8 + wave(t, 3) * .5) }); env.sound('cluck'); yield .3; yield* turn(a, -a.dir); a.mood = 'happy'; fx.hearts(a.x, top(a), 1); yield 1;
      },
      *egg(a) { yield a.wait2 ?? rand(14, 26); for (let i = 0; i < 3; i++) { yield [.5, T => jolt(a, 'hr', wave(T, 5) * .24 * (1 - T))]; if (i) { a.cracked = true; env.sound('crack', 0); } yield rand(.4, 1); } hatch(a); },
      *follow(a) { const h = near(a, 'chicken', 400); if (!h) { if (now - a.born > 9000) a.leave = !near(a, 'chick', 400) && chance(.2); return yield* ACT.stroll(a); } const n = zoo.filter(o => o.kind === 'chick').indexOf(a); yield* go(a, () => alive(h) ? h.x - h.dir * (12 + n * 9) : null, { run: dist(a, h) > 50, near: 5, secs: 5 }); if (chance(.3)) voice(a); if (h.asleep) return yield* ACT.sleep(a, 14); yield* ACT.peck(a); },
      *tumble(a) { const s = room(a, a.dir, 16); if (s > 9) { jump(a, a.dir * 8, 0, 4, { T: .18 }); yield 0; } a.to.tilt = 1.4; a.mood = 'dizzy'; fx.dust(a.x, a.y, 2); yield .9; a.to.tilt = 0; a.mood = 'open'; jump(a, 0, 0, 4); yield .1; yield* ACT.shake(a); },
      *root(a) { for (let n = int(2, 4); n--;) { yield* bite(a, 2, soil()); if (inch(a, a.dir, 6, 2)) yield 0; } voice(a); if (chance(.35)) { word(a, pick(['flower', 'apple', 'star']), 1300); a.mood = 'happy'; yield* ACT.joy(a); } },
      *mud(a) { if (!(yield* bed(a))) return yield* ACT.look(a); const p = { x: a.x, y: a.y, life: 9, t: 0, w: 26, draw: puddle }; props.push(p); a.mood = 'happy'; jump(a, 0, 0, 9); yield 0; a.pose = 'back'; a.s.sy.v -= 5; voice(a); yield [rand(2, 3.2), T => { a.swing = wave(T, 2) * .9; jolt(a, 'tilt', wave(T, 1.3) * .12); if (chance(.25)) fx.add({ x: a.x + rand(-11, 11), y: a.y - 1, vx: rand(-40, 40), vy: -rand(20, 70), grav: 260, life: .6, color: pick(['#7a4f38', '#5c3a2c', '#96684a']), size: 2 }); }]; a.swing = 0; a.pose = 'stand'; a.s.sy.v += 5; a.wash = ['#6a4434', .38]; a.glad = true; yield rand(1.4, 2.4); yield* ACT.shake(a, ['#7a4f38', '#5c3a2c']); },
      *pronk(a) { a.mood = 'happy'; voice(a); for (let n = int(2, 4); n--;) { const s = stride(a, a.dir, 9), dx = s && !s.big && steady(a, a.x + s.dx) ? s.dx : 0; a.to.sy = .84; yield .08; a.to.sy = 1.06; jump(a, dx, 0, rand(8, 12), { legs: 0 }); yield .04; } a.to.sy = 1; yield .3; },
      *leapUp(a) { a.look = 0; set(a, { sy: .72, hr: -.3 }); a.mood = 'wide'; yield .28; a.to.sy = 1.12; jump(a, 0, 0, 24, { legs: .4 }); yield 0; a.to.sy = 1; a.mood = 'happy'; yield .5; },
      *scream(a) { a.mood = 'wide'; set(a, { hr: -.3, hy: -2, sy: 1.1 }); yield .15; a.mouth = 3; env.sound('scream'); yield [.8, T => { a.to.hx = wave(T, 9) > 0 ? 1 : 0; }]; a.mouth = 0; for (const o of zoo) if (o !== a && free(o) && dist(a, o) < 90) start(o, 'gaze', ACT.gaze(o, a.x), 1); set(a, { ...REST }); a.mood = 'open'; yield .8; },
      *gaze(a, x) { a.keen = true; yield rand(0, .2); a.mood = 'wide'; yield* turn(a, x < a.x ? -1 : 1); set(a, { hx: 2, ear: -.4 }); yield rand(.7, 1.2); a.mood = 'open'; yield .3; },
      *ram(a, who) {
        const o = who || near(a, b => free(b) && !TINY.has(b.kind) && b.kind !== 'chicken' && dist(a, b) > 34, 110); if (!o) return yield* ACT.leapUp(a); const d = o.x < a.x ? -1 : 1, man = o.top !== undefined; yield* turn(a, d);
        a.mood = 'angry'; a.keen = true; word(a, 'anger', 1100); set(a, { hy: 5, hx: 2, hr: .7, tilt: .08 }); for (let i = 0; i < 3; i++) { a.swing = .8; yield .13; a.swing = -.3; fx.dust(a.x - d * 6, a.y, 2, -d); yield .13; } a.swing = 0; if (!man && free(o)) start(o, 'gaze', ACT.gaze(o, a.x), 1);
        const X = () => man ? person(o.id)?.x : alive(o) ? o.x : null; yield* go(a, () => { const x = X(); return x === null || x === undefined ? null : x + d * 4; }, { run: true, near: R(a) + (man ? 13 : R(o)) + 2, secs: 2.4 }); const x = X(); if (x === null || x === undefined || Math.abs(x - a.x) > 46) { set(a, { ...REST }); return yield* ACT.look(a); }
        env.sound('thud', .8); a.s.sy.v -= 6; for (let i = 0; i < 4; i++) fx.one('star', a.x + d * 12, a.y - 12, { vx: rand(-40, 40), vy: -rand(10, 40), life: .5 }); if (man) { env.push(o.id, d * 2.6, -2); env.react(o.id, 'surprised', 1400); } else if (o.kind === 'golem') word(o, 'dots', 1000); else { shove(o, d * 22, 12); start(o, 'daze', ACT.daze(o), 2); }
        set(a, { ...REST }); shove(a, -d * 12, 8); yield 0; yield* ACT.daze(a);
      },
      *daze(a) { a.mood = 'dizzy'; stars(a); a.keen = true; yield [1.1, T => { a.to.hr = wave(T, 1.4) * .2; a.to.tilt = wave(T, 1.4, .3) * .08; }]; set(a, { hr: 0, tilt: 0 }); a.mood = 'open'; yield* ACT.shake(a); },
      *upright(a) { a.pose = 'sit'; a.s.sy.v += 3; for (let n = int(2, 4); n--;) { a.look = pick([-1, 1]); a.to.ear = pick([-.4, .3, 0]); a.sniffY = 0; yield [rand(.5, 1.1), sniffing(a)]; if (chance(.4)) { a.back = !a.back; a.s.ear.v += 6; } } a.back = false; a.pose = 'stand'; yield .15; },
      *wash(a) { a.pose = 'sit'; a.mood = 'happy'; yield .2; yield [rand(1.2, 2), T => { jolt(a, 'arm', -1.6 + wave(T, 4) * .4); a.to.hr = .2 + wave(T, 2) * .12; a.to.ear = wave(T, 2) * .3; }]; set(a, { hr: 0, ear: 0 }); a.mood = 'open'; a.pose = 'stand'; yield .2; },
      *binky(a) { a.mood = 'happy'; for (let n = int(1, 3); n--;) { a.to.sy = .8; yield .07; a.to.sy = 1; const s = stride(a, a.dir, 10), k = pick([-1, 1]); jump(a, s && !s.big && steady(a, a.x + s.dx) ? s.dx : 0, 0, rand(11, 16), { run: t => { a.to.tilt = Math.sin(t * Math.PI) * .5 * k; a.to.ear = -k * .5; } }); yield 0; set(a, { tilt: 0, ear: 0 }); yield .12; } },
      *flop(a) { a.to.tilt = .3; yield .1; a.to.tilt = 0; a.pose = 'lie'; a.s.sy.v -= 5; fx.dust(a.x, a.y, 2); a.mood = 'sleep'; yield rand(2, 4); a.mood = 'open'; a.pose = 'stand'; a.s.sy.v += 3; yield .2; },
      *thump(a) { a.mood = 'wide'; a.keen = true; a.to.ear = -.5; for (let i = 0; i < 3; i++) { a.swing = 1; yield .08; a.swing = 0; a.s.sy.v -= 2; env.sound('thud', .16); fx.dust(a.x - a.dir * 4, a.y, 1); yield .2; } a.to.ear = 0; },
      *mouse(a) {
        a.keen = true; set(a, { ear: -.4, hx: 1 }); for (const r of [.25, -.2, .3]) { a.to.hr = r; a.look = 1; yield .38; } set(a, { hr: 0, sy: .74, hy: 2 }); a.mood = 'wide'; yield [.7, T => { jolt(a, 'tilt', wave(T, 3.5) * .06); a.to.tail = wave(T, 3.5) * .4; }];
        const dx = Math.min(24, room(a, a.dir, 28) - 2); set(a, { sy: 1.1, hy: 0, tail: -.3 }); jump(a, a.dir * Math.max(0, dx), 0, 24, { legs: .6, run: t => { a.to.tilt = t < .4 ? -.7 : -.7 + (t - .4) * 4; } }); yield 0; a.buried = true; a.to.tilt = 1.3; a.s.tilt.x = 1.2; dirt(a, 1, 6); dirt(a, -1, 6); env.sound('dig', sky.biome === 'snow' ? 'snow' : 'soil');
        try { yield [rand(1, 1.6), T => { a.to.tail = wave(T, 3) * .7; a.swing = wave(T, 4) * .5; if (chance(.12)) dirt(a, pick([-1, 1]), 1); }]; a.swing = 0; } finally { a.buried = false; } set(a, { ...REST }); a.s.tilt.x = 0; a.load = chance(.55) ? 'berry' : null; jump(a, 0, 0, 7); try { yield .1; if (!a.load) { a.mood = 'dizzy'; yield* ACT.shake(a, soil()); return; } a.mood = 'happy'; yield* ACT.shake(a, soil()); yield .3; } finally { a.load = null; } yield* chew(a, 5); a.mood = 'happy'; yield .4;
      },
      *curl(a) { if (!(yield* bed(a))) return yield* ACT.look(a); a.pose = 'lie'; a.s.sy.v -= 3; a.mood = 'sleep'; a.asleep = night0; for (let n = int(3, 6); n--;) { yield 1.4; if (chance(.4)) fx.one('zed', a.x + a.dir * 8, top(a), { vy: -9, life: 1.4 }); if (chance(.25)) { a.s.ear.v += 9; a.mood = 'half'; yield .5; a.mood = 'sleep'; } } a.asleep = false; a.mood = 'open'; a.pose = 'stand'; a.s.sy.v += 3; yield* ACT.stretch(a); },
      *steal(a, x, id) {
        a.keen = true; a.mood = 'wide'; set(a, { ear: -.5, sy: .85 }); yield .3; const p = person(id), side = a.x < x ? -1 : 1; if (a.kind === 'gull') { if (!(yield* fly(a, () => person(id)?.x ?? x, () => (person(id)?.top ?? a.y) + 8, { close: 7, secs: 4 }))) return; } else if (!(yield* go(a, x + side * 18, { run: true, secs: 3, near: 5 }))) return;
        if (!a.up) { a.to.sy = 1; jump(a, 0, 0, 8); yield 0; } a.load = 'fish'; env.sound('blip'); if (p) env.react(id, 'angry', 2200); try { a.mood = 'happy'; if (a.up) { yield* fly(a, home(a, a.x + a.dir * 90), 26, { secs: 4 }); const r = roost(a); if (r) yield* fly(a, r.x, r.y, { seat: r.seat }); } else yield* go(a, home(a, a.x + side * 130), { run: true, secs: 5 }); yield .4; } finally { a.load = null; } yield* bite(a, 4, ['#7fb0d8', '#b5dcf5', '#ffffff']); a.mood = 'happy'; yield* chew(a, 4); yield .5;
      },
      *hunt(a, hen) { a.keen = true; a.mood = 'half'; const side = a.x < hen.x ? -1 : 1; set(a, { sy: .84, hy: 2, ear: .3 }); yield* go(a, () => alive(hen) ? hen.x + side * 34 : null, { low: 4, near: 5, secs: 7 }); if (!alive(hen)) return; a.mood = 'wide'; yield .5; startle(hen, a.x); set(a, { ...REST }); a.mood = 'happy'; yield* go(a, () => alive(hen) ? hen.x : null, { run: true, near: 16, secs: 2.4 }); if (dist(a, hen) < 20 && !hen.up) { start(hen, 'cross', ACT.cross(hen, a), 2); yield .5; yield* ACT.flee(a, hen.x, 90); } else { a.mood = 'half'; yield* ACT.look(a); } },
      *croak(a) { for (let n = int(2, 4); n--;) { set(a, { arm: 1, sy: .94 }); a.mood = 'half'; voice(a, n === 0 && a.act?.prio > 0); yield .34; set(a, { arm: 0, sy: 1 }); yield .3; } a.mood = 'open'; yield .4; },
      *tongue(a) {
        const b = { x: a.x + a.dir * 40, y: a.y - 26, t: rand(0, 6) }; bugs.push(b); a.keen = true; a.mood = 'open'; a.look = 1; try { yield [rand(1.6, 2.6), (T, dt) => { b.t += dt; const k = Math.min(1, T / 1.3); b.x = a.x + a.dir * (40 - 22 * k) + wave(b.t, 1.7) * 5; b.y = a.y - 20 + wave(b.t, 2.3) * 4; a.to.hr = -.12; }]; a.to.sy = .86; yield .14; a.mouth = 1; a.to.sy = 1.08; const dx = (b.x - a.x) * a.dir, dy = b.y - a.y; yield [.1, T => { const k = Math.min(1, T / .07); a.tongue = [6 + (dx - 6) * k, -5 + (dy + 5) * k]; }]; b.dead = true; env.sound('blip'); yield [.12, T => { const k = Math.max(0, 1 - T / .1); a.tongue = [6 + (dx - 6) * k, -5 + (dy + 5) * k]; }]; } finally { b.dead = true; a.tongue = null; } a.mouth = 0; a.to.sy = 1; a.mood = 'happy'; a.s.sy.v -= 3; yield .8;
      },
      *hide(a) { a.mood = 'wide'; a.keen = true; yield .08; a.pose = 'ball'; a.s.sy.v -= 5; fx.dust(a.x, a.y, 2); yield rand(1.4, 2.4); for (let n = int(1, 3); n--;) { a.peek = true; a.mood = 'open'; yield rand(.4, .8); a.mood = 'blink'; yield .14; a.mood = 'open'; yield .3; a.peek = false; yield rand(.4, 1); } a.pose = 'lie'; a.mood = 'half'; yield .5; a.pose = 'stand'; a.s.sy.v += 3; yield* ACT.look(a); },
      *bask(a) { if (!(yield* bed(a))) return yield* ACT.look(a); a.pose = 'lie'; a.mood = 'happy'; yield rand(3, 6); a.pose = 'stand'; a.s.sy.v += 2; yield .3; },
      *ball(a, from) {
        a.mood = 'wide'; a.keen = true; yield .06; a.pose = 'ball'; a.roll = 0; a.s.sy.v -= 5; fx.dust(a.x, a.y, 3); jump(a, 0, 0, 5); yield .05; if (from !== undefined || chance(.5)) { const d = from === undefined ? a.dir : a.x < from ? -1 : 1; let v = 70, left = Math.min(56, room(a, d, 56)); yield [1.6, (T, dt) => { const s = Math.min(left, v * dt); left -= s; v = Math.max(12, v - 46 * dt); a.x += d * s; a.roll += d * a.view * s / 7; if (chance(.1)) fx.dust(a.x - d * 5, a.y, 1, -d); return left <= .5; }]; }
        yield rand(1, 1.8); a.peek = true; a.mood = 'open'; yield rand(.6, 1.1); a.peek = false; yield .5; a.pose = 'stand'; a.roll = 0; a.s.sy.v += 4; yield* ACT.shake(a);
      },
      *playDead(a) { a.mood = 'wide'; yield .15; yield* footing(a); a.pose = 'back'; a.mood = 'dizzy'; a.s.sy.v -= 5; fx.dust(a.x, a.y, 2); yield rand(2, 3.4); a.mood = 'wink'; yield .5; a.pose = 'stand'; a.mood = 'happy'; a.s.sy.v += 4; yield* ACT.joy(a); },
      *cock(a) { a.keen = true; for (let n = int(2, 4); n--;) { a.to.hr = pick([-.4, .45, .25, 0]); a.look = pick([-1, 0, 1]); a.s.hr.v += 3; yield rand(.45, 1.1); if (chance(.2)) { a.mood = 'half'; yield .3; a.mood = 'open'; } } a.to.hr = 0; yield .2; },
      *spread(a) { a.mood = 'happy'; set(a, { wing: 1.2, sy: 1.08, hy: -2 }); yield .3; yield [.8, T => { a.to.wing = 1.1 + wave(T, 2.5) * .35; }]; a.to.wing = 0; a.to.sy = 1; fx.one('feather', a.x, a.y - 12, { vy: 6, life: 1.7 }); yield .3; },
      *flit(a) { const r = roost(a); if (!r) return yield* ACT.look(a); const mid = Math.max(18, Math.min(a.y, r.y) - rand(18, 44)); yield* fly(a, (a.x + r.x) / 2, mid, { close: 16, secs: 3 }); if (['gull', 'vulture'].includes(a.kind)) { const c = home(a, W * rand(.3, .7)), h = rand(24, 50); yield [rand(3, 7), (T, dt) => { steer(a, dt, c + Math.cos(T * .9 + a.seed) * 70, h + Math.sin(T * 1.8) * 8, { glide: .1, hz: LIFE[a.kind].hz * .6 }); }]; } if (yield* fly(a, r.x, r.y, { seat: r.seat })) { yield .3; if (chance(.5)) voice(a); yield* ACT.look(a); } },
      *ride(a) { const p = a.kind === 'parrot' && human(a, 260, q => !q.walking && !q.sleeping && !zoo.some(o => o.seat?.id === q.id)), b = !p && near(a, o => BACK[o.kind] && !o.out && !o.leave && !o.guest && !zoo.some(z => z.seat?.on === o), 260); if (!p && !b) return yield* ACT.flit(a); const seat = p ? { id: p.id, dx: 0 } : { on: b }; if (!(yield* fly(a, () => p ? person(p.id)?.x ?? a.x : b.x, () => p ? (person(p.id)?.top ?? a.y) + 1 : b.y - BACK[b.kind], { seat, secs: 6 }))) return; if (p) env.react(p.id, 'happy', 1600); yield .4; for (let n = int(2, 5); n--;) { yield* pick([ACT.cock, ACT.preen, ACT.look, ACT.sing])(a); yield rand(.4, 1.2); const q = p && person(p.id); if (p && (!q || q.walking && chance(.5))) break; } yield* ACT.flit(a); },
      *sing(a) { a.mood = 'happy'; for (let n = int(2, 4); n--;) { a.mouth = 1; set(a, { hr: -.3, sy: 1.08, tail: .3 }); fx.notes(...nose(a), 1); if (n === 1) voice(a); yield .22; a.mouth = 0; set(a, { hr: 0, sy: 1, tail: 0 }); yield .16; } yield .3; },
      *boogie(a, x) { a.mood = 'happy'; a.glad = true; a.keen = true; if (x !== undefined) toward(a, x); yield [rand(2.6, 4), T => { const s = wave(T, 1.9); a.to.hy = -s * 3; a.to.hr = s * .2; a.to.tilt = wave(T, .95) * .13; a.to.wing = Math.max(0, wave(T, .95)) * .7; a.to.sy = 1 + s * .07; a.mouth = s > .6 ? 1 : 0; if (chance(.03)) fx.notes(a.x, top(a), 1); }]; a.mouth = 0; set(a, { ...REST }); yield .2; },
      *mimic(a) { const s = pick(['meow', 'woof', 'moo', 'baa', 'oink', 'groan']); a.mood = 'happy'; set(a, { hr: -.3, sy: 1.1 }); a.mouth = 1; if (now - heard > 3000 || a.act?.prio) { heard = now; env.sound(s); } yield .4; a.mouth = 0; set(a, { hr: 0, sy: 1 }); word(a, 'haha', 1300); for (const o of zoo) if (o !== a && free(o) && dist(a, o) < 80) start(o, 'gaze', ACT.gaze(o, a.x), 1); yield* ACT.boogie(a); },
      *swivel(a) { a.keen = true; for (let n = int(2, 4); n--;) { a.back = !a.back; a.s.hr.v += pick([-4, 4]); a.look = pick([-1, 0, 1]); yield rand(.5, 1.2); } a.back = false; yield .3; },
      *wink(a) { a.mood = 'wink'; yield .5; a.mood = 'open'; yield .3; a.mood = 'half'; yield .8; a.mood = 'open'; },
      *scatter(a, x = a.x) { a.mood = 'wide'; a.keen = true; yield rand(0, .18); if (AIR.has(a.kind)) { a.scare = now + 1200; return; } const d = a.x < x ? -1 : 1; if (chance(.3)) voice(a, true); face(a, d); yield* fly(a, home(a, a.x + d * rand(30, 90)), rand(16, 40), { secs: 2.4, speed: LIFE[a.kind].fly * 1.25, close: 8 }); a.mood = 'open'; const r = roost(a); if (r) yield* fly(a, r.x, r.y, { seat: r.seat }); else a.leave = true; },
      *bee(a) {
        a.near = chance(.35); if (a.anger > now) { const p = human(a, 260); a.mood = 'angry'; if (p) { yield [2.6, (T, dt) => { const q = person(p.id); if (!q) return true; steer(a, dt, q.x + wave(T, 1.4) * 14, q.top + 6 + wave(T, 2.1) * 6, { speed: 70, amp: .5 }); if (chance(.02)) env.react(p.id, 'scared', 900); }]; a.anger = 0; a.mood = 'open'; } }
        const tree = env.tree(), hive = a.full && tree ? [tree.x + rand(-8, 8), tree.top + rand(8, 18)] : null, x = hive ? hive[0] : clamp(a.x + pick([-1, 1]) * rand(20, 90), lo + 10, hi - 10), y = hive ? hive[1] : floor(a, x) - rand(5, 14); if (hive) a.near = false;
        yield [7, (T, dt) => { const s = a.scare > now; return steer(a, dt, x + wave(T, .7) * 7, y + wave(T, 1.1) * 5 - (s ? 30 : 0), { speed: s ? 80 : undefined, amp: .5, close: 6 }); }]; a.mood = hive ? 'happy' : 'open'; if (!hive && chance(.4)) voice(a);
        yield [rand(1.2, 2.4), (T, dt) => { steer(a, dt, x + wave(T, .5) * 2, y + wave(T, .9) * 1.6, { speed: 14, amp: .5 }); if (!hive && chance(.05)) fx.add({ x: a.x, y: a.y + 1, vx: rand(-6, 6), vy: 8, life: .7, color: '#fff3b0' }); }]; a.full = !hive;
      },
      *flutter(a) {
        a.near = chance(.45); const host = chance(.22) && near(a, o => (o.asleep || o.pose === 'sit' || o.pose === 'lie') && !AIR.has(o.kind) && !o.up, 140), gx = host ? 0 : clamp(a.x + pick([-1, 1]) * rand(20, 100), lo + 8, hi - 8), low = chance(.4), gy = host ? 0 : floor(a, gx) - (low ? 1 : rand(12, 44)); if (host) a.near = true;
        const X = () => host ? nose(host)[0] : gx, Y = () => host ? nose(host)[1] - 1 : gy; let there = false; a.pose = 'fly'; yield [9, (T, dt) => { if (host && !alive(host)) return true; const s = a.scare > now, far = Math.min(1, Math.hypot(X() - a.x, Y() - a.y) / 26); there = steer(a, dt, X() + wave(T, .9, a.seed / 7) * 12 * far, Y() + wave(T, 1.7) * 9 * far - (s ? 34 : 0), { speed: s ? 64 : undefined, close: 3, glide: 1 }); a.s.wing.x = a.beat * Math.PI; a.to.tilt = 0; return there && !s; }];
        if (!there || !(low || host)) return; a.pose = 'sit'; if (host && free(host)) start(host, 'tickled', ACT.tickled(host, a), 1); yield [host ? 1.5 : rand(1.4, 3.4), (T, dt) => { if (host) { if (!alive(host) || host.hop) return true; const [x, y] = nose(host), k = Math.min(1, dt * 14); a.x += (clamp(x, lo, hi) - a.x) * k; a.y += (y - a.y) * k; } a.s.wing.x = Math.abs(wave(T, .5)) * 1.1; return a.scare > now; }]; a.pose = 'fly';
      },
      *tickled(a, b) { a.keen = true; a.mood = 'wide'; a.look = 1; a.pose = a.pose === 'stand' ? 'stand' : a.pose; yield .7; a.mood = 'half'; yield .4; b.scare = now + 1400; yield* ACT.sneeze(a); a.mood = 'angry'; yield .4; },
      *bat(a) { const out = env.outdoors(); for (let n = int(3, 6); n--;) { const x = clamp(a.x + pick([-1, 1]) * rand(30, 110), lo + 10, hi - 10), y1 = floor(a, x) - 26, y0 = Math.min(y1, Math.max(lid(x) + 12, y1 - (out ? 90 : 46))), y = rand(y0, y1); yield [3, (T, dt) => steer(a, dt, x + wave(T, 1.3) * 9, y + wave(T, 2.4) * 7 - (a.scare > now ? 22 : 0), { close: 9, glide: .9 })]; } if (!out && chance(.4)) { const x = a.x, y = lid(x); yield [4, (T, dt) => steer(a, dt, x, y + 3, { close: 5 })]; if (Math.abs(a.y - y) < 9 && Math.abs(a.x - x) < 8) { a.pose = 'hang'; a.vx = a.vy = 0; a.y = y; a.to.tilt = 0; a.mood = 'sleep'; yield [rand(4, 9), T => { a.to.wing = 0; if (chance(.004)) fx.one('zed', a.x, a.y + 14, { vy: 6, life: 1.2 }); return a.scare > now; }]; a.mood = 'open'; a.pose = 'fly'; } } if (chance(.25)) voice(a); },
      *snap(a) { for (let n = int(2, 4); n--;) { set(a, { arm: -.5, hy: -1 }); yield .14; a.snap = true; a.s.arm.v -= 5; a.s.sy.v += 1.5; if (n === 0) voice(a, a.act?.prio > 0); yield .1; a.snap = false; yield rand(.1, .3); } a.to.arm = 0; yield .2; },
      *menace(a) { a.mood = 'angry'; a.keen = true; set(a, { arm: -.8, arm2: -.9, sy: 1.12, hy: -2 }); yield .25; yield [1, T => { a.snap = wave(T, 4) > 0; a.to.tilt = wave(T, 2) * .1; }]; a.snap = false; set(a, { ...REST }); a.mood = 'open'; yield .3; },
      *foam(a) { a.mood = 'half'; yield [1.8, T => { if (chance(.14)) fx.one('drop', a.x + rand(-4, 4), a.y - 8, { vy: -16, life: rand(.7, 1.2), color: '#e8f6ff' }); }]; a.mood = 'happy'; yield .5; },
      *bury(a) { if (poolAt(a.x) || a.seat) return; a.keen = true; yield [.6, T => { a.sink = Math.min(9, T * 16); if (chance(.3)) dirt(a, pick([-1, 1]), 1); }]; a.sink = 9; for (let n = int(2, 4); n--;) { a.look = pick([-1, 1]); yield rand(.5, 1.1); } a.sink = 0; a.s.sy.v += 5; dirt(a, 1, 4); dirt(a, -1, 4); jump(a, 0, 0, 7); yield .2; },
      *pinch(a, o) { const side = a.x < o.x ? -1 : 1; a.keen = true; yield* go(a, () => alive(o) ? o.x + side * (R(o) + 9) : null, { run: true, near: 4, secs: 4 }); if (!alive(o) || o.asleep && chance(.5) || dist(a, o) > R(o) + 18) return; yield* turn(a, -side); set(a, { arm: -.6 }); yield .3; a.snap = true; voice(a, true); startle(o, a.x, 2); a.mood = 'happy'; yield .5; a.snap = false; a.to.arm = 0; yield* ACT.snap(a); },
      *slide(a) {
        let d = a.dir; if (room(a, d, 46) < 26) d = -d; if (room(a, d, 46) < 22) return yield* ACT.flap(a); yield* turn(a, d); a.mood = 'happy'; for (let i = 0; i < 2; i++) { const s = stride(a, d, 7, true); if (!s || s.big) break; jump(a, s.dx, 0, 3, { T: .15 }); yield 0; } a.pose = 'slide'; a.to.sy = .8; a.s.sy.v -= 4; voice(a, a.act?.prio > 0); let v = 96, left = room(a, d, 90);
        yield [2.4, (T, dt) => { const s = Math.min(left, v * dt); left -= s; v = Math.max(0, v - 48 * dt); a.x += d * s; jolt(a, 'arm', wave(T, 3) * .3); if (v > 30 && chance(.4)) fx.dust(a.x - d * 8, a.y, 1, -d); return v < 6 || left < .5; }]; a.mood = v > 30 ? 'dizzy' : 'happy'; if (v > 30) stars(a); yield .4; a.pose = 'stand'; a.to.sy = 1; a.s.sy.v += 5; jump(a, 0, 0, 4); yield .1; yield* ACT.shake(a, soil());
      },
      *roar(a) { a.mood = 'angry'; set(a, { hr: -.3, hy: -3, sy: 1.06 }); yield .3; a.mouth = 3; env.sound('growl'); for (const o of zoo) if (o !== a && free(o) && dist(a, o) < 80 && o.kind !== 'dog') start(o, 'flinch', ACT.flinch(o, 'roar'), 1); yield .9; a.mouth = 0; set(a, { ...REST }); a.mood = 'open'; yield .4; a.mood = 'happy'; yield* ACT.gawp(a); },
      *spit(a, who) { const o = who || human(a, 120, p => dist(a, p) > 26) || near(a, b => free(b) && dist(a, b) > 26 && !b.up && !TINY.has(b.kind), 110); a.keen = true; yield* chew(a, 3); if (!o) return; yield* turn(a, o.x < a.x ? -1 : 1); a.mood = 'angry'; set(a, { hr: -.2, hx: -1 }); yield .4; a.mouth = 1; set(a, { hr: .25, hx: 3 }); const [x, y] = nose(a); env.sound('spit'); shoot('spit', x, y, o, a); yield .2; a.mouth = 0; set(a, { hr: 0, hx: 0 }); a.mood = 'happy'; yield .8; },
      *sentry(a) { a.pose = 'stand'; a.s.sy.v += 4; for (let n = int(3, 6); n--;) { a.look = pick([-1, 1]); if (chance(.5)) { a.back = !a.back; a.s.hr.v += 3; } a.to.hy = pick([0, -1]); if (n === 1 && chance(.3)) voice(a); yield rand(.5, 1.1); } a.back = false; a.to.hy = 0; if (chance(.4)) for (const o of zoo) if (o !== a && o.kind === 'meerkat' && free(o) && dist(a, o) < 90) start(o, 'sentry', ACT.gaze(o, a.x + a.dir * 200), 1); },
      *burrow(a) {
        if (a.seat || poolAt(a.x)) return; const hole = x => { const h = { x, y: floor(a, x), t: 0, life: 7, draw: burrowHole, over: true }; props.push(h); return h; }, first = hole(a.x); a.keen = true; a.mood = 'wide'; dirt(a, 1, 4); dirt(a, -1, 4); yield .12; jump(a, 0, 0, 8); yield 0;
        yield [.22, T => { a.sink = T / .2 * 26; }]; a.sink = 40; try { const x = somewhere(a, 24, 90) ?? a.x; yield rand(.7, 1.6); first.life = Math.min(first.life, first.t + .8); a.x = x; a.y = floor(a, x); hole(x); dirt(a, 1, 3); yield .3; a.mood = 'open'; yield [.16, T => { a.sink = 26 - T / .16 * 14; }]; a.sink = 12; a.look = -1; yield .5; a.look = 1; yield .5; } finally { a.sink = 0; } a.s.sy.v += 5; jump(a, 0, 0, 8); yield .2; yield* ACT.sentry(a);
      },
      *hm(a) { a.s.ear.v += 7; set(a, { hr: .1, hy: -1 }); a.mood = pick(['open', 'half', 'happy']); voice(a, a.act?.prio > 0); word(a, pick(['diamond', 'dots', 'apple', 'ask', 'fish', 'cake', 'check', 'no']), 1500); yield .3; const no = chance(.4); yield [.8, T => { if (no) a.to.hx = wave(T, 2.4) > 0 ? 1 : -1; else a.to.hy = wave(T, 2.4) > 0 ? 2 : -1; }]; set(a, { hx: 0, hy: 0, hr: 0 }); yield .5; },
      *chat(a) { const p = human(a, 170, q => q.standing && !q.sleeping); if (!p) return yield* ACT.hm(a); const side = a.x < p.x ? -1 : 1; yield* go(a, () => person(p.id) ? person(p.id).x + side * 33 : null, { near: 6, secs: 7 }); const q = person(p.id); if (!q || dist(a, q) > 60) return; yield* turn(a, q.x < a.x ? -1 : 1); a.keen = true; voice(a, true); word(a, pick([['diamond', 'fish'], ['cake', 'diamond'], ['apple', 'star'], ['flower', 'diamond']]), 2000); a.s.ear.v += 6; yield 1.2; env.react(p.id, pick(['happy', 'surprised', 'laugh']), 1500); set(a, { hy: 2 }); yield .25; set(a, { hy: 0 }); yield .7; a.mood = 'happy'; word(a, pick(['check', 'heart', 'star']), 1100); a.mouth = 1; yield .5; a.mouth = 0; yield .5; },
      *wave(a) { const p = human(a, 260); if (p) yield* turn(a, p.x < a.x ? -1 : 1); a.mood = 'happy'; a.mouth = 1; const snow = a.kind === 'snowman'; a.to.arm2 = snow ? -.5 : -.6; yield [1.5, T => { a.to.arm = snow ? -.8 + wave(T, 2.6) * .4 : -2.4 + wave(T, 2.6) * .35; }]; a.mouth = 0; set(a, { arm: 0, arm2: 0 }); if (p && chance(.6)) env.react(p.id, 'happy', 1300); yield .3; },
      *panic(a, x) { a.mood = 'wide'; a.keen = true; word(a, 'bang', 800, 'shout'); a.mouth = 3; const d = a.x < x ? -1 : 1; a.to.arm = -2.7; a.to.arm2 = -2.5; if (!a.up) jump(a, 0, 0, 5); yield 0; yield* go(a, home(a, a.x + d * rand(70, 130)), { run: true, secs: 4 }); a.mouth = 0; set(a, { arm: 0, arm2: 0 }); sweat(a); yield* turn(a, -d); yield .8; },
      *poppy(a, who) { const p = who || human(a, 150, q => !q.walking) || near(a, b => ['villager', 'cat', 'chicken', 'sheep'].includes(b.kind) && free(b), 120); if (!p) return yield* ACT.look(a); const side = a.x < p.x ? -1 : 1, X = () => p.top !== undefined ? person(p.id)?.x ?? null : alive(p) ? p.x : null; yield* go(a, () => X() === null ? null : X() + side * 40, { near: 7, secs: 8 }); if (X() === null) return; yield* turn(a, X() < a.x ? -1 : 1); a.keen = true; a.gift = 1; set(a, { arm2: -1.35, hr: .1 }); a.mood = 'happy'; try { yield 1.6; } finally { a.gift = 0; } fx.hearts(a.x + a.dir * 24, a.y - 26, 3); if (p.top !== undefined) env.react(p.id, 'love', 2000); else if (alive(p) && free(p)) start(p, 'joy', ACT.joy(p), 1); a.to.arm2 = 0; yield .8; },
      *creak(a) { a.keen = true; set(a, { hr: .2, arm: .15 }); env.sound('clank'); yield .5; set(a, { hr: -.15, arm: 0, arm2: .15 }); yield .5; set(a, { ...REST }); yield .3; },
      *smash(a, o) { a.mood = 'angry'; a.keen = true; const side = a.x < o.x ? -1 : 1; yield* go(a, () => alive(o) ? o.x + side * 26 : null, { run: true, near: 9, secs: 7 }); if (!alive(o) || dist(a, o) > 44) return; yield* turn(a, -side); set(a, { arm: .4, arm2: .4, sy: .92, tilt: .08 }); yield .25; set(a, { arm: -2.5, arm2: -2.5, sy: 1.06, tilt: -.1 }); env.sound('clank'); yield .08; if (alive(o)) strike(o, -side * 20, 9, 34); yield .5; set(a, { ...REST }); a.mood = 'open'; yield .8; },
      *snowball(a, who) { const o = who || near(a, b => ART[b.kind].hostile && !b.v0, 160) || near(a, b => free(b) && !TINY.has(b.kind) && b.kind !== 'cat', 130); if (!o) return yield* ACT.wave(a); yield* turn(a, o.x < a.x ? -1 : 1); a.keen = true; set(a, { arm: -1, tilt: -.1 }); a.mood = 'happy'; yield .4; set(a, { arm: .5, tilt: .14 }); env.sound('throw'); shoot('snow', a.x + a.dir * 8, a.y - 24, o, a); yield .4; set(a, { ...REST }); yield .5; },
      *gold(a) { a.keen = true; word(a, 'star', 800, 'shout'); a.gold = 1; a.to.arm2 = -1.3; a.mood = 'wide'; yield .5; a.mood = 'love'; try { for (let n = 3; n--;) { set(a, { hr: .12, hx: 1 }); yield .5; set(a, { hr: -.08 }); yield .4; fx.one('star', a.x + a.dir * 14, a.y - 14, { life: .5 }); } } finally { a.gold = 0; } a.to.arm2 = 0; a.mood = 'half'; yield* ACT.look(a); a.mood = 'happy'; yield .5; },
      *jig(a) { a.mood = 'happy'; a.mouth = 1; a.glad = true; yield [rand(2.4, 3.6), T => { const s = wave(T, 1.6); a.to.tilt = wave(T, .8) * .14; a.to.arm = -1.2 + s; a.to.arm2 = -1.2 - s; a.to.hy = Math.abs(s) * -2; a.to.sy = 1 - Math.abs(s) * .06; if (chance(.02)) fx.notes(a.x, top(a), 1); }]; a.mouth = 0; set(a, { ...REST }); yield .3; },
      *shiver(a) { if (swims(a, poolAt(a.x))) { a.mood = 'happy'; a.deep = 1; try { yield rand(2, 4); } finally { a.deep = 0; } return; } a.mood = 'sad'; yield [1.4, T => { a.to.hx = wave(T, 8) > 0 ? 1.2 : -1.2; }]; a.to.hx = 0; word(a, 'fire', 1200, 'think'); yield .8; },
      *magma(a) { for (let n = int(2, 4); n--;) { const x = somewhere(a, 16, 70); if (x === null) break; const d = x < a.x ? -1 : 1; yield* turn(a, d); const s = stride(a, d, Math.abs(x - a.x)); if (!s) break; a.to.sy = .78; yield .2; a.to.sy = 1; jump(a, s.dx, s.up, Math.max(s.H, 11 + a.v * 2), { legs: 0, run: t => { a.gap = Math.sin(t * Math.PI) * 1.6; } }); yield 0; a.gap = 0; if (a.v && chance(.4)) for (let i = 0; i < 3; i++) fx.add({ x: a.x, y: a.y - 2, vx: rand(-34, 34), vy: -rand(20, 50), grav: 160, life: .6, color: pick(['#ff8a2a', '#ffd24a']) }); if (!n) voice(a); yield LIFE.magma.walk[3] * rand(.6, 1.5); } if (!steady(a)) yield* footing(a); yield* pick([ACT.look, ACT.gawp])(a); },
      *blinkOut(a) { const spark = () => { for (let i = 0; i < 16; i++) fx.add({ x: a.x + rand(-10, 10), y: a.y - rand(2, TALL(a)), vx: rand(-22, 22), vy: rand(-22, 22), life: rand(.4, .9), color: pick(['#c77dff', '#e6a0ff', '#8a4fd0']) }); }; if (a.seat) return; a.keen = true; a.mood = 'wide'; a.mouth = 1; yield .35; spark(); env.sound('warp'); const x = somewhere(a, 60, 260) ?? a.x; a.hidden = true; try { yield .22; a.x = x; a.y = floor(a, x); } finally { a.hidden = false; } spark(); a.s.sy.v += 5; a.mouth = 0; yield .4; yield* ACT.cock(a); },
      *carry(a) { set(a, { hy: 3, tilt: .1, arm: -.5, arm2: -.7 }); yield .4; a.holds = 1; crumbs(a, soil(), 4); env.sound('thud', .3); try { set(a, { hy: 0, tilt: 0 }); yield .3; const x = somewhere(a, 20, 90); if (x !== null) yield* go(a, x, { secs: 8 }); a.to.hr = .25; yield 1; a.to.hr = -.2; yield .8; } finally { a.holds = 0; } dirt(a, a.dir, 4); set(a, { ...REST }); yield .4; },
      *peek(a) { const to = rand(.35, .6); yield [.25, T => { a.open = Math.min(to, T * 3); }]; a.look = -1; yield rand(.4, .9); a.look = 1; yield rand(.4, .9); a.look = 0; yield .4; yield [.12, T => { a.open = Math.max(0, to - T * 6); }]; a.open = 0; a.s.sy.v -= 3; yield rand(.5, 1.6); },
      *gape(a) { yield [.3, T => { a.open = Math.min(1, T * 4); }]; a.open = 1; a.mood = 'happy'; a.s.sy.v += 3; yield rand(1.2, 2.2); a.mood = 'open'; yield* ACT.shut(a); },
      *shut(a) { a.open = 0; a.s.sy.v -= 6; env.sound('clank'); yield rand(1.4, 2.6); },
      *doze(a) { a.open = 0; for (let n = int(2, 4); n--;) { fx.one('zed', a.x, a.y - 24, { vy: -9, life: 1.4 }); yield 1.7; } },
      *zombie(a) {
        a.mood = 'open'; const p = human(a, 280); if (!p) { yield* pick([ACT.shuffle, ACT.look, ACT.droop])(a); return; }
        if (dist(a, p) > 26) { const ok = yield* go(a, () => { const q = person(p.id); return q ? q.x + (a.x < q.x ? -22 : 22) : null; }, { secs: rand(2, 4) }); if (!ok && a.shut[p.x < a.x ? -1 : 1] > now) yield* ACT.shuffle(a); else if (chance(.16)) yield* ACT.trip(a); else if (chance(.2)) yield* ACT.droop(a); return; }
        yield* turn(a, p.x < a.x ? -1 : 1); a.mood = 'angry'; a.mouth = 1; set(a, { arm: -.6, arm2: -.5, tilt: -.1 }); yield .34; set(a, { arm: .4, arm2: .5, tilt: .16, hx: 3 }); a.s.sy.v -= 3; const q = person(p.id); if (q && dist(a, q) < 32) { env.push(p.id, a.dir * 4.5, -3.2); env.sound('thud', .8); fx.one('star', (a.x + q.x) / 2, a.y - 22, { life: .5 }); } yield .3; set(a, { ...REST }); a.mouth = 0; a.mood = 'happy'; yield 1; },
      *shuffle(a) { a.shut = {}; const x = somewhere(a, 10, 50); if (x !== null) yield* go(a, x, { secs: 5 }); voice(a, chance(.3)); a.mouth = 1; a.to.hr = -.14; yield .7; a.mouth = 0; a.to.hr = .1; yield .5; },
      *droop(a) { a.mood = 'half'; set(a, { arm: 1.2, arm2: 1.3, hr: .3, hy: 2 }); yield rand(.8, 1.5); a.mood = 'wide'; set(a, { ...REST }); a.s.sy.v += 3; voice(a, true); yield .5; },
      *trip(a) { const d = a.dir, dx = Math.min(8, room(a, d, 8)); a.to.tilt = 1.35; a.mood = 'wide'; jump(a, d * dx, 0, 5); yield 0; a.s.tilt.x = 1.35; a.s.sy.v -= 3; fx.dust(a.x, a.y, 5); env.sound('thud', .4); a.mood = 'dizzy'; stars(a); yield 1.1; a.to.tilt = 0; a.mood = 'half'; yield .4; a.look = 1; yield .3; a.look = -1; yield .4; },
      *skeleton(a) {
        const p = human(a, 300); if (!p) { yield* pick([ACT.shuffle, ACT.look, ACT.rattle])(a); return; } const far = dist(a, p), side = a.x < p.x ? -1 : 1; if (far < 52) { yield* go(a, home(a, p.x + side * 84), { run: true, secs: 2 }); } else if (far > 130) { yield* go(a, () => person(p.id) ? person(p.id).x + side * 92 : null, { secs: 3, near: 8 }); return; }
        yield* footing(a); const q = person(p.id); if (!q) return; yield* turn(a, q.x < a.x ? -1 : 1); a.mood = 'angry'; set(a, { arm: -1.5, arm2: -1.5 }); yield .25; yield [.8, T => { a.pull = Math.min(1, T / .7); a.to.tilt = -a.pull * .07; }]; const z = person(p.id); a.pull = 0; if (z && dist(a, z) < 170) { shoot('arrow', a.x + a.dir * 16, a.y - 13, z, a); env.sound('swish'); } a.s.arm.v += 7; a.s.arm2.v -= 5; a.to.tilt = 0; yield .3; set(a, { arm: 0, arm2: 0 }); a.mood = chance(.4) ? 'happy' : 'open'; yield rand(1, 2.2); if (chance(.3)) yield* ACT.rattle(a); },
      *rattle(a) { voice(a, true); yield [.6, T => { jolt(a, 'hr', wave(T, 7) * .14); a.mouth = wave(T, 5) > 0 ? 1 : 0; }]; a.mouth = 0; yield .4; },
      *creeper(a) {
        const cat = near(a, o => o.kind === 'cat' && !o.asleep, 40); if (cat && !a.brave) { a.brave = chance(.3); word(a, 'sweat', 900); return yield* ACT.flee(a, cat.x, 80); } const p = human(a, 260); if (!p) { yield* pick([ACT.shuffle2, ACT.look])(a); return; }
        if (dist(a, p) > 30) { yield* go(a, () => person(p.id) ? person(p.id).x + (a.x < p.x ? -24 : 24) : null, { secs: rand(1.4, 3) }); if (chance(.3)) { a.look = 1; a.mood = 'half'; yield .5; a.look = -1; yield .4; } return; }
        yield* turn(a, p.x < a.x ? -1 : 1); env.sound('hiss'); a.keen = true; let calm = false; yield [1.5, T => { a.wash = Math.floor(T * (4 + T * 5)) % 2 ? ['#ffffff', .75] : null; a.to.sy = 1 + T * .12; a.mood = T > 1 ? 'wide' : 'open'; const q = person(p.id); if (!q || dist(a, q) > 58) { calm = true; return true; } }]; a.wash = null; a.to.sy = 1; if (calm) { a.mood = 'sad'; word(a, 'broken', 1000); yield 1; return; } const x = a.x, y = a.y - 12; gone(a); env.boom(x, y); alarm(x, 130); },
      *shuffle2(a) { a.shut = {}; const x = somewhere(a, 14, 60); if (x !== null) yield* go(a, x, { secs: 5 }); yield* ACT.look(a); },
      *spider(a) {
        const p = human(a, 300); if (!p) { yield* ACT.shuffle2(a); return; } const far = dist(a, p), d = p.x < a.x ? -1 : 1; if (far > 58) { yield* go(a, () => person(p.id) ? person(p.id).x - d * 44 : null, { run: chance(.6), secs: rand(.8, 1.8), near: 8 }); a.look = pick([-1, 1]); yield rand(.2, .7); return; }
        yield* turn(a, d); a.mood = 'angry'; set(a, { sy: .7, tilt: -.1 }); yield .45; const dx = Math.min(room(a, d, 46), Math.max(0, far - 16)); a.to.sy = 1.1; env.sound('spit'); jump(a, d * dx, 0, 17, { run: t => { a.to.tilt = -.3 + t * .5; } }); yield 0; set(a, { ...REST }); const q = person(p.id); if (q && dist(a, q) < 28) { env.push(p.id, d * 2.6, -2.2); env.react(p.id, 'scared', 1200); } a.mood = 'happy'; yield .5; yield* go(a, home(a, a.x - d * 60), { run: true, secs: 1.6 }); yield rand(.6, 1.4); },
      *slime(a) { const calm = !a.wild, p = !calm && human(a, 260), x = p ? p.x : somewhere(a, 16, 80); if (x === null) { a.shut = {}; yield* ACT.gawp(a); return; } const d = x < a.x ? -1 : 1; yield* turn(a, d); const s = stride(a, d, Math.abs(x - a.x)); if (!s) { a.shut[d] = now + 5000; yield* ACT.gawp(a); return; } a.to.sy = .66; yield .24; a.to.sy = 1.1; jump(a, s.dx, s.up, Math.max(s.H, 8 + a.v * 3), { legs: 0 }); yield 0; a.to.sy = 1; a.s.sy.v -= 5; if (chance(.4)) voice(a); for (let i = 0; i < 2 + a.v; i++) fx.add({ x: a.x + rand(-6, 6), y: a.y - 1, vx: rand(-30, 30), vy: -rand(8, 30), grav: 200, life: .5, color: pick(['#8fe27c', '#5fbf55']) }); if (p && a.v && dist(a, p) < R(a) + 13) { env.push(p.id, d * 1.8, -1.6); env.react(p.id, 'surprised', 900); } if (!steady(a)) yield* footing(a); yield LIFE.slime.walk[3] * rand(.6, 1.6); if (chance(.2)) yield* ACT.gawp(a); },
      *burn(a) { a.mood = 'wide'; a.keen = true; a.mouth = 3; word(a, 'fire', 1200, 'shout'); env.sound('crackle'); a.flaming = true; const end = now + 2500; let d = a.dir; while (now < end) { set(a, { arm: -1.4 + rand(-.2, .2), arm2: -1.2 + rand(-.2, .2) }); if (!(yield* go(a, home(a, a.x + d * rand(24, 44)), { run: true, secs: .9 }))) yield .1; d = -d; } puff(a, 10); gone(a); },
      *hurt(a, d) { a.mood = 'dizzy'; a.keen = true; yield .32; a.mood = 'angry'; yield .35; },
      *die(a, d) { a.mood = 'dizzy'; a.keen = true; a.flaming = false; set(a, { tilt: -d * a.dir * 1.5 }); yield 0; fx.dust(a.x, a.y, 4); stars(a); yield .5; puff(a, 9); if (a.kind === 'slime' && a.v) for (const k of a.v > 1 ? [-1, 0, 1] : [-1, 1]) { const o = add('slime', home(a, a.x + k * 5), { v: a.v - 1, wild: a.wild, y: a.y, dir: k || 1 }); jump(o, room(o, k || 1, 14) > 9 ? k * 10 : 0, 0, 12); } else if (a.kind === 'skeleton' && chance(.6)) drops(a, 'bone'); gone(a); },
    };
    ACT.roam = function* (a) {
      const d = wind; a.out = open(d); let stuck = 0; while (stuck < 5) { const s = stride(a, d, rand(16, 30), chance(.4)); if (!s) { stuck++; jump(a, 0, 0, rand(3, 8), { run: () => {} }); yield rand(.3, .9); continue; } const x0 = a.x; let last = a.x; jump(a, s.dx, s.up, Math.max(s.H, rand(4, 13)), { legs: 0, run: () => { a.roll = (a.roll || 0) + (a.x - last) / 9 * a.view; last = a.x; } }); if (chance(.4)) fx.dust(x0, a.y, 1, -d); yield 0; a.s.sy.v -= 1.5; if (a.x < -24 || a.x > W + 24) return gone(a); } puff(a, 5); gone(a);
    };

    const puddle = (g, p) => { const k = Math.min(1, p.t * 3, (p.life - p.t) * .8), w = p.w * k; if (w < 4) return; A.disc(g, '#4a2c26', p.x, p.y + .4, w / 2, 1.6); A.disc(g, '#7a4f38', p.x, p.y + .4, w / 2 - 1.5, .9); A.disc(g, '#9a6b4c', p.x - w * .15, p.y + .2, w / 8, .4); };
    const burrowHole = (g, p) => { const k = Math.min(1, p.t * 6, (p.life - p.t) * 2.5); if (k > .1) A.pen(g).put(kit('meerkat', 0).hill, p.x, p.y + (1 - k) * 4 + (p.dip || 0), 0); };
    const lying = part => (g, p) => { if (p.life - p.t > .8 || Math.floor(p.t * 12) % 2) A.pen(g).put(part, p.x, p.y - (p.rise || 2), p.turn || 0); };
    function drops(a, what) { props.push({ x: a.x + a.dir * (R(a) + 4), y: 0, land: true, t: 0, life: 14, draw: lying(LOAD[what]) }); }
    function shoot(what, x, y, o, by) { const man = o.top !== undefined, ty = man ? (o.top + o.y) / 2 : o.y - TALL(o) * .5, T = clamp(Math.abs(o.x - x) / (what === 'arrow' ? 150 : 120), .25, 1.1), g = 240; props.push({ what, x, y, vx: (o.x - x) / T, vy: (ty - y) / T - g * T / 2, g, t: 0, life: 6, man: man ? o.id : null, foe: man ? null : o, by, over: true, draw: missile }); }
    const missile = (g, p) => {
      const { x, y } = p; if (p.what === 'arrow') { if (!p.stuck || p.life - p.t > .8 || Math.floor(p.t * 12) % 2) A.pen(g).put(kit('skeleton', 0).arrow, x, y, p.turn ?? Math.atan2(p.vy, p.vx)); return; }
      A.disc(g, DARK, x, y, 2.2); A.disc(g, p.what === 'snow' ? '#ffffff' : '#dff0c0', x, y, 1.3);
    };
    function flight(p, dt) {
      if (p.stuck) return; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.turn = undefined; const gy = env.ground(p.x), spent = () => { p.life = p.t; };
      if (p.x < -30 || p.x > W + 30) p.life = p.t;
      for (const q of folk) if (p.t > .08 && (p.man !== null || p.what === 'arrow') && Math.abs(q.x - p.x) < 11 && p.y > q.top + 2 && p.y < q.y) { const d = p.vx < 0 ? -1 : 1; env.push(q.id, d * (p.what === 'arrow' ? 1.8 : .8), p.what === 'arrow' ? -1.5 : -.6); env.react(q.id, p.what === 'spit' ? 'angry' : 'surprised', 1300); env.sound(p.what === 'arrow' ? 'thud' : 'splat', .4); fx.burst(p.x, p.y, p.what === 'spit' ? ['#dff0c0', '#ffffff'] : ['#ffffff', '#d9c7a0'], 6, 34, .5); return spent(); }
      if (p.foe && alive(p.foe) && Math.abs(p.foe.x - p.x) < R(p.foe) && p.y > top(p.foe) - 2) { const o = p.foe, d = p.vx < 0 ? -1 : 1; fx.burst(p.x, p.y, p.what === 'snow' ? ['#ffffff', '#dfe9f7'] : ['#dff0c0', '#ffffff'], 8, 38, .5); env.sound('splat', .5); spent(); if (o.hostile) strike(o, d * 12, 1); else start(o, 'cold', ACT.cold(o, d), 2); return; }
      if (p.y >= gy) { if (p.what === 'arrow') { p.stuck = true; p.turn = Math.atan2(p.vy, p.vx); p.y = gy - 2; p.life = p.t + 5; } else { fx.burst(p.x, gy - 1, ['#ffffff', '#dfe9f7'], 5, 24, .4); p.life = p.t; } }
    }
    function hatch(a) {
      if (a.gone) return; fx.burst(a.x, a.y - 4, ['#f3e4c6', '#ffffff', '#ffe9b0'], 12, 44, .7, 160); env.sound('crack', 0); gone(a); const c = add('chick', a.x, { y: a.y, dir: a.dir }); jump(c, 0, 0, 9); env.sound('chirp'); fx.hearts(a.x, a.y - 12, 2); env.say(window.osyT ? window.osyT('Вылупился цыплёнок!') : 'Вылупился цыплёнок!', a.x, a.y - 18);
      const h = near(c, 'chicken', 300); if (h && free(h)) start(h, 'joy', ACT.joy(h), 1);
    }
    const gone = a => { a.gone = true; };
    function shove(a, dx, up = 8) { const h = a.hop; if (a.up || a.seat || a.fall || h && (h.shoved || Math.abs(h.k - h.fall) > 4)) return; const d = Math.sign(dx) || 1, step = d * room(a, d, Math.abs(dx)), rise = a.y - floor(a, a.x); a.hop = null; jump(a, step, Math.min(0, rise), up); a.hop.shoved = true; }
    function startle(o, x, prio = 2) { if (!alive(o) || o.act && o.act.prio > prio) return; if (o.up || AIR.has(o.kind)) { o.scare = now + 1200; return; } start(o, 'flee', WINGS.has(o.kind) ? ACT.scatter(o, x) : o.kind === 'turtle' ? ACT.hide(o) : o.kind === 'armadillo' ? ACT.ball(o, x) : ['villager', 'trader'].includes(o.kind) ? ACT.panic(o, x) : ACT.flee(o, x), prio); }
    function alarm(x, far) { for (const o of zoo) if (Math.abs(o.x - x) < far && !ART[o.kind].hostile && !o.out) startle(o, x, 2); }
    function strike(a, vx, power = 1, high = 9, mine = false) {
      if (!alive(a)) return; a.hp -= power; a.flash = now + 170; env.sound('thud', .7); a.s.sy.v -= 5; const d = Math.sign(vx) || 1; if (a.kind === 'creeper') a.wash = null;
      if (a.hp <= 0) { a.dead = true; start(a, 'die', ACT.die(a, d), 9); shove(a, vx, high); return; } start(a, 'hurt', ACT.hurt(a, d), 3); shove(a, vx, high);
    }

    const lone = () => sky.biome === 'nether' || sky.biome === 'end', cap = () => Math.max(env.room ? 5 : 7, Math.floor((hi - lo) / (env.room || 22)));
    function roster() {
      if (!env.animals()) return {}; const out = env.outdoors(), wetSky = ['rain', 'storm'].includes(env.weather()), k = clamp((hi - lo) / 360, .5, 1.5), want = { cat: 1, dog: 1 }, base = lone() || out ? CAST[sky.biome] || CAST.plains : CAST.cave; let used = 28, flat = 0, run = 0;
      for (let x = Math.ceil(lo) + 2, y = env.ground(x); x < hi; x += 4) { const g = env.ground(x); if (Math.abs(g - y) < 2 && !poolAt(x)) run += 4; else run = 0; y = g; flat = Math.max(flat, run); }
      for (const [kind, n] of Object.entries(base)) {
        const air = AIR.has(kind) || WINGS.has(kind); if (air && kind !== 'vulture' && out && (night0 || wetSky && kind !== 'gull')) continue; if (ART[kind].r >= 12 && flat < 64) continue; if (kind === 'axolotl' && !pools.some(p => p.kind === 'water') && out) continue;
        let c = Math.max(1, Math.round(n * k)); if (!air) while (c && used + c * ART[kind].r * 2 > (hi - lo) * .52) c--; if (!air) used += c * ART[kind].r * 2; if (c) want[kind] = c;
      }
      for (let n = Object.values(want).reduce((s, c) => s + c, 0) - cap() + 2; n > 0; n--) { const most = Object.keys(want).filter(q => !PETS.includes(q)).sort((p, q) => want[q] - want[p])[0]; if (!most) break; if (!--want[most]) delete want[most]; } return want;
    }
    const COLOR = { rabbit: () => sky.biome === 'snow' ? 1 : pick([0, 2, 3, 4]), fox: () => sky.biome === 'snow' ? 1 : 0, owl: () => sky.biome === 'snow' ? 1 : 0, sheep: () => sky.biome === 'cherry' && chance(.6) ? 4 : pick([0, 0, 1, 2, 3, 5]), penguin: () => chance(.3) ? 1 : 0, slime: () => int(0, 1), cat: () => 0, dog: () => 0 };
    function census(full) {
      const want = roster(); for (const a of zoo) { if (a.guest || a.leave || a.gone || ART[a.kind].hostile && a.wild || ['egg', 'chick'].includes(a.kind) && want.chicken) continue; const mine = zoo.filter(o => o.kind === a.kind && !o.leave && !o.gone && !o.guest); if (!want[a.kind] || mine.length > want[a.kind] && a === mine.at(-1) && !PETS.includes(a.kind)) { if (full) gone(a); else { a.leave = true; if (a.act && a.act.prio === 0) start(a, 'leave', ACT.leave(a), 3); } } }
      for (const kind in want) { let n = want[kind] - zoo.filter(o => o.kind === kind && !o.leave && !o.gone && !o.guest && !o.wild).length; if (kind === 'chick' && !full) continue; while (n-- > 0) { settleIn(kind, full); if (!full) return; } }
    }
    function settleIn(kind, full) {
      const o = { v: COLOR[kind]?.() ?? int(0, (LIFE[kind].v || 1) - 1) }, sky0 = AIR.has(kind) || WINGS.has(kind);
      if (kind === 'tumbleweed') { const d = wind, x = open(-d) ? (d > 0 ? -18 : W + 18) : d > 0 ? lo + 12 : hi - 12; const a = add(kind, full ? rand(lo + 20, hi - 20) : x, { ...o, dir: 1 }); a.out = !full && open(-d); return a; }
      if (sky0) { const x = rand(lo + 14, hi - 14); if (full && WINGS.has(kind)) { const a = add(kind, x, o), r = roost(a); if (r) { a.x = r.x; a.y = r.y; if (r.seat !== true) a.seat = r.seat; } return a; } const a = add(kind, x, { ...o, up: true, pose: 'fly' }), [y0, y1] = gap(a, x), low = floor(a, x) - 14; a.y = env.outdoors() ? full ? Math.max(24, low - rand(0, 60)) : -20 : clamp(low - rand(0, 40), y0, Math.max(y0, y1)); if (!full && !AIR.has(kind)) a.brain = 'arrive2'; return a; }
      const a = add(kind, (lo + hi) / 2, o); if (full) { for (let i = 0; i < 40; i++) { const x = rand(lo + R(a) + 4, hi - R(a) - 4); if (spot(a, x, i > 30)) { a.x = x; break; } } a.y = floor(a, a.x); return a; }
      return enter(a);
    }
    function enter(a, side = pick([-1, 1]), deep = rand(30, 90)) {
      if (!open(side)) side = -side; if (open(side)) { a.out = true; a.x = side < 0 ? -WIDE(a) * .7 : W + WIDE(a) * .7; a.y = floor(a, a.x); a.dir = a.view = -side; start(a, 'arrive', ACT.arrive(a, side < 0 ? lo + deep : hi - deep), 1); return a; }
      for (let i = 0; i < 30; i++) { const x = rand(lo + R(a) + 4, hi - R(a) - 4); if (spot(a, x, i > 22)) { a.x = x; break; } } a.y = floor(a, a.x); start(a, 'rise', ACT.dug(a), 1); return a;
    }
    ACT.dug = function* (a) { const n = TALL(a) + 4; a.sink = n; a.keen = true; a.mood = 'half'; try { yield [.9, T => { a.sink = Math.max(0, n * (1 - T / .85)); if (chance(.4)) dirt(a, pick([-1, 1]), 1); }]; } finally { a.sink = 0; } a.s.sy.v += 4; jump(a, 0, 0, 5); yield .1; yield* ACT.shake(a, soil()); };
    ACT.arrive2 = function* (a) { a.brain = ''; const r = roost(a); if (r) yield* fly(a, r.x, r.y, { seat: r.seat }); };

    function skit() {
      const of = k => pick(zoo.filter(a => a.kind === k && free(a)) || []), cat = of('cat'), dog = of('dog'), hen = of('chicken'), fox = of('fox'), list = [], add2 = (w, run) => { while (w--) list.push(run); };
      const bug = cat && near(cat, o => ['butterfly', 'bee', 'bird', 'chick'].includes(o.kind) && o.y > cat.y - 60, 90); if (bug) add2(3, () => start(cat, 'stalk', ACT.stalk(cat, bug), 1));
      if (dog && hen && dist(dog, hen) < 160) add2(2, () => { start(dog, 'chase', ACT.chase(dog, hen), 1); startle(hen, dog.x); });
      if (fox && hen && dist(fox, hen) < 200) add2(3, () => { start(fox, 'hunt', ACT.hunt(fox, hen), 1); if (dog) later(rand(2, 4), () => alive(fox) && free2(dog) && start(dog, 'guard', ACT.guard(dog, fox), 1)); });
      const goat = of('goat'); if (goat) add2(2, () => start(goat, 'ram', ACT.ram(goat, chance(.4) ? human(goat, 110, p => p.standing && dist(goat, p) > 36) : null), 1));
      const sheep = zoo.filter(a => ['sheep', 'goat', 'pig'].includes(a.kind) && free(a)); if (sheep.length > 1) add2(1, () => sheep.forEach((a, i) => later(i * .25, () => free(a) && start(a, 'pronk', ACT.pronk(a), 1))));
      const birds = zoo.filter(a => a.kind === 'penguin' && free(a)); if (birds.length > 1) add2(3, () => { const d = pick([-1, 1]); birds.forEach((a, i) => later(i * .3, () => { if (free(a)) { face(a, d); start(a, 'slide', ACT.slide(a), 1); } })); });
      const crab = of('crab'), toe = crab && near(crab, o => free(o) && ['dog', 'cat', 'turtle', 'parrot', 'gull', 'crab'].includes(o.kind), 110); if (toe) add2(2, () => start(crab, 'pinch', ACT.pinch(crab, toe), 1));
      const lama = of('llama') || of('camel'); if (lama) add2(1, () => start(lama, 'spit', ACT.spit(lama), 1)); const parrot = of('parrot'); if (parrot) add2(1, () => start(parrot, 'mimic', ACT.mimic(parrot), 1));
      const two = zoo.filter(a => a.kind === 'rabbit' && free(a)); if (two.length > 1) add2(2, () => two.slice(0, 2).forEach((a, i) => { toward(a, two[1 - i]); start(a, 'binky', ACT.binky(a), 1); }));
      const many = zoo.filter(a => a.kind === 'meerkat' && free(a)); if (many.length > 1) add2(2, () => many.forEach(a => start(a, 'sentry', ACT.sentry(a), 1))); if (dog && cat && dist(dog, cat) < 130) add2(2, () => start(dog, 'tease', ACT.tease(dog, cat), 1));
      const guest = zoo.filter(a => free(a) && !ART[a.kind].hostile && !TINY.has(a.kind) && KIND.has(a.kind)); if (guest.length > 2) add2(2, () => { const a = pick(guest); start(a, 'visit', ACT.visit(a), 1); }); if (list.length) pick(list)();
    }
    ACT.tease = function* (a, cat) { const side = a.x < cat.x ? -1 : 1; if (!(yield* go(a, () => alive(cat) ? cat.x + side * 24 : null, { near: 5, secs: 5 }))) return; yield* turn(a, -side); a.glad = a.keen = true; a.mood = 'happy'; for (let i = 0; i < 2; i++) { set(a, { tilt: .15, hy: 3, tail: .5 }); yield .4; set(a, { tilt: 0, hy: 0 }); jump(a, 0, 0, 4); yield .1; } voice(a, true); if (!alive(cat) || dist(a, cat) > 34) return; if (start(cat, 'swat', ACT.swat(cat, a), 1)) yield 1.1; a.mood = 'wide'; a.s.hr.v -= 8; a.s.sy.v -= 4; env.sound('blip'); fx.one('star', a.x + a.dir * 12, a.y - 14, { life: .5 }); yield .6; a.mood = 'happy'; yield* ACT.whirl(a); };
    ACT.swat = function* (a, dog) { a.keen = true; yield* turn(a, dog.x < a.x ? -1 : 1); a.mood = 'angry'; a.pose = 'sit'; set(a, { ear: .7, sy: 1.08 }); yield .7; for (let i = 0; i < 2; i++) { jolt(a, 'arm', -2.2); yield .08; jolt(a, 'arm', -1.2); a.s.hx.v += 20; yield .12; } a.to.sy = 1; env.sound('spit'); yield .6; a.mood = 'happy'; yield .5; };
    const free2 = a => alive(a) && !a.out && (!a.act || a.act.prio === 0);
    const queue = [], later = (s, run) => queue.push({ at: now + s * 1000, run });

    function step(dt, ms) {
      now = ms; dt = clamp(dt, 0, .1); const size = env.size(); W = size.W; H = size.H; [lo, hi] = env.span() || [0, W]; sky = env.sky() || sky; folk = env.people() || []; dark = !!env.night(); night0 = sky.phase === 'night' && env.outdoors(); if (now - poolsAt > 120) { poolsAt = now; pools = env.water() || []; }
      const key = sky.biome + '|' + env.outdoors(); if (key !== place) { place = key; census(true); for (const a of zoo) if (!a.gone) replace(a); } if ((timer.census -= dt) < 0) { timer.census = rand(1.6, 3); census(false); }
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].at <= now) queue.splice(i, 1)[0].run();
      for (const a of zoo) if (!a.gone) { move(a, dt); think(a, dt); animate(a, dt); if (a.flaming && chance(.4)) { if (chance(.4)) fx.one('puff', a.x + rand(-9, 9), top(a), { vy: -rand(18, 34), life: .7, shrink: true, color: '#6a6472' }); else fx.add({ x: a.x + rand(-12, 12), y: a.y - rand(8, 34), vx: rand(-8, 8), vy: -rand(24, 50), life: rand(.3, .6), color: pick(['#ff8a2a', '#ffd24a']) }); } if (a.guest && (a.guest -= dt) < 0 && !a.leave) { a.leave = true; a.brain = ''; if (a.act?.prio === 0) start(a, 'leave', ACT.leave(a), 3); } if (a.kind === 'chick' && now - a.born > 180000) grow(a); }
      for (const p of props) { p.t += dt; if (p.what) flight(p, dt); else p.y = env.ground(p.x); } for (let i = props.length - 1; i >= 0; i--) if (props[i].t >= props[i].life) props.splice(i, 1); for (let i = zoo.length - 1; i >= 0; i--) if (zoo[i].gone) zoo.splice(i, 1);
      if ((timer.skit -= dt) < 0) { timer.skit = rand(6, 13); skit(); } if ((timer.voice -= dt) < 0) { timer.voice = rand(9, 22); const a = pick(zoo.filter(o => free(o) && !ART[o.kind].hostile)); if (a && ACT.call && LIFE[a.kind].say) start(a, 'call', ACT.call(a), 0); }
      if ((timer.side -= dt) < 0) { timer.side = .5; apart(); neighbours(); } for (let i = bugs.length - 1; i >= 0; i--) if (bugs[i].dead) bugs.splice(i, 1);
    }
    function replace(a) { if (a.up || a.kind === 'egg' || a.out) return; a.hop = null; a.fall = 0; if (a.seat) { a.seat = null; a.act = null; } a.x = home(a, a.x); if (!spot(a, a.x)) for (let i = 0; i < 24; i++) { const x = rand(lo + R(a) + 3, hi - R(a) - 3); if (spot(a, x, i > 18)) { a.x = x; break; } } a.y = floor(a, a.x); }
    function grow(a) { a.gone = true; if (zoo.filter(o => o.kind === 'chicken' && !o.gone).length < 4) { const c = add('chicken', a.x, { y: a.y, dir: a.dir }); puff(c, 5); jump(c, 0, 0, 8); } }
    function apart() {
      const ring = zoo.filter(a => !a.up && !a.seat && !a.out && !a.gone && grove(a.x)).sort((a, b) => a.id - b.id); for (const a of ring.slice(2)) if ((free(a) || a.asleep && a.act?.prio === 0) && a.act?.name !== 'aside') { for (let i = 0; i < 20; i++) { const x = rand(lo + 10, hi - 10); if (!grove(x, 40) && spot(a, x)) { start(a, 'aside', go(a, x, { secs: 14 }), 0); break; } } }
      for (const a of zoo) if (free(a) && !a.going && a.pose !== 'slide' && a.pose !== 'ball') { const o = zoo.find(b => b !== a && (b.id < a.id || !free(b)) && !b.up && !b.seat && !b.out && !b.gone && !b.going && !b.hop && dist(a, b) < (R(a) + R(b)) * .6 && !TINY.has(b.kind)); if (o && !TINY.has(a.kind)) { const d = a.x < o.x ? -1 : 1, x = [d, -d].map(s => o.x + s * (R(a) + R(o) + 5)).find(v => spot(a, v)) ?? somewhere(a, 16, 90); if (x !== null && x !== undefined) start(a, 'aside', go(a, x, { secs: 4 }), 0); } } }
    function neighbours() {
      for (const a of zoo) { if (!a.up && !a.seat && !a.out && !a.hop && !(a.act?.prio > 1) && wet(a, a.x) && a.kind !== 'egg') { start(a, 'dunk', ACT.dunk(a), 2); continue; } if (!free(a) && !a.seat || a.act?.prio) continue; if (['bird', 'gull'].includes(a.kind) && !a.seat && (zoo.some(o => o.going === 'run' && dist(a, o) < 26 && !o.up) || folk.some(p => p.walking && dist(a, p) < 24)) && chance(.7)) start(a, 'scatter', ACT.scatter(a, a.x - a.dir), 2); else if (a.kind === 'cat' && night0 && a.act?.name !== 'cuddle' && chance(.05)) start(a, 'cuddle', ACT.cuddle(a), 1); }
    }
    const BLINKS = new Set(['open', 'sad', 'angry', 'beg']), baked = new Set(); let oven = 0;
    const ready = a => { const k = a.kind + a.v; if (baked.has(k)) return true; if (oven < 1) return false; oven--; baked.add(k); return true; };
    function paint(g, a, ms) {
      if (a.hidden || !ready(a)) return; const mood = a.mood, wash = a.wash; if (BLINKS.has(mood) && A.blink(ms, a.seed)) a.mood = 'blink'; if (a.flash > ms) a.wash = ['#ff4a4a', .45]; else if (a.flaming) a.wash = ['#ff7a2a', .3];
      a.shine.length = 0; const pool = !a.up && !a.hop && LIFE[a.kind].swim ? poolAt(a.x) : null, line = a.sink || a.buried ? a.y : swims(a, pool) ? pool.y + 1 : null; if (line !== null) { g.save(); g.beginPath(); g.rect(Math.round(a.x) - 60, Math.round(line) - 100, 120, 100); g.clip(); }
      const flat = a.buried || a.up ? 0 : Math.max(0, Math.abs(Math.sin(a.q.tilt)) - .4) / .6; show(g, a, a.x, a.y + (a.sink || 0) - flat * WIDE(a) * .42, ms); if (line !== null) g.restore(); a.mood = mood; a.wash = wash;
      if (a.flaming) for (let i = 0; i < 6; i++) { const f = FLAME[(Math.floor(ms / 85) + i) % 3], x = a.x + (i % 3 - 1) * WIDE(a) * .3 + (i > 2 ? 4 : -2), y = a.y - (i > 2 ? TALL(a) * .62 : 1) - (i % 2) * 5; g.drawImage(f, x - f.width / 2, y - f.height); }
    }
    const size = a => (a.up ? 900 : 0) - WIDE(a) * TALL(a) / 10;
    function draw(g, ms) {
      if (!place) step(0, ms);
      oven = 1; for (const p of props) if (!p.over) p.draw(g, p); const list = zoo.filter(a => !(a.near && a.up)).sort((a, b) => size(a) - size(b));
      for (const a of list) if (!a.hidden && !a.seat && !(a.sink > 8) && a.kind !== 'fish' && ready(a)) A.shadow(g, a.x, floor(a, a.x), R(a) * 2.1 + 3, a.air + (a.up ? 6 : 0)); for (const a of list) paint(g, a, ms); for (const p of props) if (p.over) p.draw(g, p); for (const b of bugs) { A.disc(g, DARK, b.x + 1, b.y + 1, 1); A.disc(g, '#ffffff', b.x - .5 + Math.floor(b.t * 20) % 2 * 2, b.y - .3, .6); }
    }
    function front(g, ms) { for (const a of zoo) if (a.near && a.up) paint(g, a, ms); for (const a of zoo) if (a.word && !a.hidden) { const w = a.word, t = ms - w.at; if (t > w.ms) { a.word = null; continue; } A.bubble(g, clamp(a.x, 12, W - 12), Math.max(22, top(a) - 3), w.icon, { k: Math.min(1, t / 140, (w.ms - t) / 120), kind: w.kind, wide: Array.isArray(w.icon) ? (w.icon.length - 1) * 11 : 0 }); } }
    function glow(g, ms) {
      for (const a of zoo) { const c = LIFE[a.kind].eyes; if (a.hidden || a.sink) continue; if (c && !['sleep', 'happy', 'blink', 'dizzy', 'love'].includes(a.mood) && (dark || a.kind === 'enderman' || a.kind === 'magma')) for (const [x, y, w, h] of a.shine) { g.globalAlpha = .22; A.disc(g, c, x, y, w / 2 + 1, h / 2 + 1); g.globalAlpha = .95; A.disc(g, c, x, y, Math.max(.5, Math.min(1.1, w / 2 - .4)), Math.max(.5, Math.min(1.1, h / 2 - .4))); g.globalAlpha = 1; } }
    }

    function at(x, y) { let best = null, score = 1e9; for (const a of zoo) { if (a.hidden || a.dead || a.sink > 20) continue; const w = WIDE(a) / 2 + 2, h = TALL(a) * (a.pose === 'lie' || a.pose === 'back' ? .75 : 1) + 3, mid = a.up ? 4 : 0; if (Math.abs(x - a.x) > w || y > a.y + 2 + mid || y < a.y - h) continue; const s = (a.hostile ? 0 : 1e5) + w * h; if (s < score) { score = s; best = a; } } return best; }
    const POKE = { chicken: a => chance(.4) ? ACT.lay(a) : ACT.flap(a), chick: a => ACT.tumble(a), pig: a => ACT.joy(a), cow: a => ACT.call(a), sheep: a => ACT.pronk(a), goat: a => ACT.scream(a), rabbit: a => ACT.binky(a), fox: a => ACT.petted(a), frog: a => ACT.croak(a), turtle: a => ACT.hide(a), armadillo: a => ACT.ball(a, a.x - a.dir), vulture: a => ACT.spread(a), parrot: a => ACT.mimic(a), bird: a => ACT.scatter(a, a.x - a.dir), gull: a => ACT.scatter(a, a.x - a.dir), owl: a => ACT.hoot(a), crab: a => ACT.menace(a), penguin: a => ACT.flap(a), bear: a => ACT.petted(a), llama: a => ACT.spit(a), camel: a => ACT.call(a), meerkat: a => ACT.burrow(a), axolotl: a => ACT.playDead(a), villager: a => ACT.hm(a), trader: a => ACT.hm(a), golem: a => ACT.poppy(a), snowman: a => ACT.wave(a), piglin: a => ACT.gold(a), strider: a => ACT.shiver(a), enderman: a => ACT.blinkOut(a), shulker: a => ACT.shut(a) };
    ACT.hoot = function* (a) { voice(a, true); yield* ACT.swivel(a); };
    function poke(a, ms) {
      if (!a || a.gone || a.dead) return; now = ms ?? now; a.s.sy.v -= 4; if (a.hostile) return strike(a, (human(a, 400)?.x ?? a.x - a.dir) < a.x ? 14 : -14, 1, 9, true);
      if (a.kind === 'egg') return hatch(a); if (a.kind === 'bee') { a.anger = now + 3000; a.scare = now + 300; a.act = null; return; } if (AIR.has(a.kind)) { a.scare = now + 1600; if (a.pose === 'hang') a.pose = 'fly'; voice(a, true); return; } if (a.kind === 'tumbleweed') { shove(a, -wind * 10, 22); return; } if (a.kind === 'slime' || a.kind === 'magma') { a.act = null; relax(a); voice(a, true); shove(a, pick([-10, 10]), 20); return; } if (a.kind === 'fish') return;
      if (a.up) return void start(a, 'scatter', ACT.scatter(a, a.x - a.dir), 2); if (['pig', 'cow', 'sheep', 'camel', 'chicken', 'turtle'].includes(a.kind)) { voice(a, true); fx.hearts(a.x, top(a), 1); } if (!PETS.includes(a.kind) && a.kind !== 'fox' && a.kind !== 'bear' && !['golem', 'villager', 'trader', 'goat', 'frog', 'parrot', 'owl'].includes(a.kind)) voice(a, true);
      start(a, 'poke', (POKE[a.kind] || ACT.petted)(a), 2);
    }
    function hit(a, vx = 0, ms) {
      if (!a || a.gone || a.dead) return; now = ms ?? now; const d = Math.sign(vx) || 1; if (ART[a.kind].hostile && a.wild) { fx.burst(a.x, a.y - TALL(a) * .6, ['#ffffff', '#ffe9a0', '#ff8a7a'], 7, 46, .4); return strike(a, d * 16, 1, 9, true); } fx.burst(a.x, a.y - TALL(a) * .6, ['#ffffff', '#dfe9f7'], 8, 40, .5); if (a.kind === 'egg') return; if (AIR.has(a.kind) || a.up) { a.vx += d * 60; a.vy += 50; a.scare = now + 1500; if (a.kind === 'bee') a.anger = now + 3500; return; } if (a.seat) return drop(a); if (['slime', 'magma', 'tumbleweed'].includes(a.kind)) return shove(a, d * 12, 10); start(a, 'cold', ACT.cold(a, d), 2); shove(a, d * 5, 4);
    }
    function invite(a, { what = 'pet', x = a?.x, dir = 1, ms = 4000 } = {}) { if (!a || a.gone || !KIND.has(a.kind) || a.up || a.seat || a.out || a.leave || a.act?.prio > 0 || Math.abs(x - a.x) > (what === 'play' ? 240 : 130)) return false; if (a.asleep && what !== 'pet') return false; return start(a, what, what === 'feed' ? ACT.feed(a, x, dir, ms) : what === 'play' ? ACT.fetch(a, x) : ACT.pet(a, x, dir, ms), 1); }
    function event(name, x = W / 2) {
      for (const a of zoo) {
        if (a.gone || a.dead || a.out || TINY.has(a.kind) || a.act?.prio > 1) continue; const off = Math.abs(a.x - x);
        if (name === 'thunder' || name === 'firework') { if (AIR.has(a.kind)) a.scare = now + 1200; else if (!ART[a.kind].hostile && !['golem', 'enderman', 'shulker', 'snowman'].includes(a.kind) && (name === 'thunder' || chance(.6)) && !a.up) start(a, 'flinch', ACT.flinch(a, name), 2); }
        else if (name === 'dance') { if (off < 100 && free(a) && now - (a.danced || -1e9) > 9000 && !ART[a.kind].hostile && chance(a.kind === 'parrot' ? 1 : .35)) { a.danced = now; start(a, 'dance', a.kind === 'piglin' ? ACT.jig(a) : ACT.boogie(a, x), 1); } }
        else if (name === 'fall') { if (off < 80 && free(a)) start(a, 'gaze', ACT.gaze(a, x), 1); }
        else if (name === 'fish') { const p = folk.find(q => Math.abs(q.x - x) < 24); if (a.kind === 'cat' && off < 190 && free(a) && p) start(a, 'beg', ACT.fishy(a, p.id), 1); else if ((a.kind === 'fox' || a.kind === 'gull') && off < 260 && p && (free(a) || a.kind === 'gull' && !a.act?.prio) && chance(.55)) { start(a, 'steal', ACT.steal(a, x, p.id), 1); break; } }
      }
    }
    ACT.fishy = function* (a, id) { const p = person(id); if (!p) return; const side = a.x < p.x ? -1 : 1; a.keen = true; a.mood = 'wide'; yield* go(a, () => person(id) ? person(id).x + side * 22 : null, { run: true, near: 5, secs: 4 }); yield* turn(a, -side); a.pose = 'sit'; a.mood = 'beg'; voice(a, true); word(a, 'fish', 1600, 'think'); yield 1.6; yield* ACT.gawp(a); };
    const modeOf = a => a.dead ? 'dead' : a.asleep ? 'sleep' : ['flee', 'scatter'].includes(a.act?.name) ? 'flee' : a.leave || a.out ? 'gone' : a.flaming ? 'burn' : a.hop ? a.going || 'hop' : a.up ? 'fly' : a.act ? a.going || a.act.name : 'idle';
    const list = () => zoo.filter(a => !a.gone).map(a => ({ ref: a, kind: a.kind, x: a.x, y: a.y, w: WIDE(a), h: TALL(a), dir: a.dir, mode: modeOf(a), hostile: a.hostile, hp: a.hp, tame: PETS.includes(a.kind), out: !!(a.out || a.leave), air: a.air }));
    function spawn(kind, x) { if (!ART[kind] || !LIFE[kind]) return null; if (x === undefined) return settleIn(kind, true); const a = add(kind, 0); a.x = home(a, x); a.y = floor(a, a.x); if (AIR.has(kind)) a.y -= 24; return a; }
    const act = (a, name, ...rest) => start(a, name, name === 'go' ? go(a, ...rest) : ACT[name](a, ...rest), 2);
    function clear() { for (const a of zoo) a.gone = true; zoo.length = props.length = bugs.length = queue.length = 0; place = ''; }
    function moved() { poolsAt = -1e9; const s = env.size(); W = s.W; H = s.H; [lo, hi] = env.span() || [0, W]; sky = env.sky() || sky; pools = env.water() || []; const key = sky.biome + '|' + env.outdoors(); if (place && key !== place) { place = key; census(true); for (let i = zoo.length - 1; i >= 0; i--) if (zoo[i].gone) zoo.splice(i, 1); } for (const a of zoo) replace(a); for (const p of props) p.x = clamp(p.x, lo, hi); timer.census = 0; }
    return { step, draw, front, glow, at, poke, hit, list, invite, event, spawn, act, clear, moved };
  }
  window.osyCritters = { create, LIFE, CAST };
})();
