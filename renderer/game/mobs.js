(() => {
  const { W, clamp, dayLight } = window.osyGameArt, DRAW = window.osyArt, SLIME = [.5, .75, 1.15];
  const KIND = {
    pig: { w: .9, h: .9, hp: 10, dust: '#e9a1a1', eats: ['carrot', 'potato', 'beetroot'], loot: [['pork', 1, 3]], say: 'oink' }, cow: { w: 1.1, h: 1.3, hp: 10, dust: '#6a4a3a', eats: ['wheat'], loot: [['beef', 1, 3], ['leather', 0, 2]], say: 'moo' }, sheep: { w: 1, h: 1.15, hp: 8, dust: '#f3eee6', eats: ['wheat'], loot: [['mutton', 1, 2], ['white_wool', 1, 1]], say: 'baa' },
    chicken: { w: .5, h: .8, hp: 4, dust: '#f3f3ef', eats: ['wheat_seeds', 'beetroot_seeds', 'melon_seeds', 'pumpkin_seeds'], loot: [['drumstick', 1, 1], ['feather', 0, 2]], say: 'cluck', float: 1 }, rabbit: { w: .45, h: .6, hp: 3, dust: '#b3865d', eats: ['carrot', 'dandelion'], loot: [['rabbit', 0, 1]], quick: 1, shy: 1 }, goat: { w: .9, h: 1.2, hp: 10, dust: '#e8e2d8', eats: ['wheat'], loot: [['mutton', 1, 2]], say: 'baa' },
    fox: { w: .8, h: .8, hp: 10, dust: '#e08a3c', eats: ['sweet_berries'], loot: [['leather', 0, 1]], shy: 1, quick: 1 }, llama: { w: 1, h: 1.7, hp: 15, dust: '#f0dfc0', eats: ['wheat', 'hay_block'], loot: [['leather', 0, 2]] }, camel: { w: 1.5, h: 2, hp: 32, dust: '#d8b070', eats: ['cactus'], loot: [['leather', 0, 2]] }, armadillo: { w: .7, h: .6, hp: 12, dust: '#b88a7a', eats: ['spider_eye'], loot: [] }, turtle: { w: .9, h: .5, hp: 20, dust: '#5aa05a', eats: ['seagrass'], loot: [], slow: 1 }, crab: { w: .8, h: .5, hp: 6, dust: '#e0603c', eats: ['kelp'], loot: [['cod', 0, 1]] }, frog: { w: .5, h: .5, hp: 10, dust: '#6fae46', eats: ['slimeball'], loot: [] }, parrot: { w: .4, h: .7, hp: 6, dust: '#e8433f', eats: ['wheat_seeds'], loot: [['feather', 1, 2]], float: 1 },
    zombie: { evil: 1, w: .6, h: 1.9, hp: 20, speed: 2.4, hit: 3, loot: [['rotten', 0, 2], ['iron', 1, 1, .06], ['carrot', 1, 1, .05], ['potato', 1, 1, .05]], say: 'groan', dust: '#55804a', burns: 1 }, creeper: { evil: 1, w: .6, h: 1.6, hp: 16, speed: 2.1, loot: [['gunpowder', 0, 2]], dust: '#60b054' }, skeleton: { evil: 1, w: .6, h: 1.9, hp: 16, speed: 2.2, loot: [['bone', 0, 2], ['arrow', 0, 3], ['bow', 1, 1, .06]], say: 'rattle', dust: '#e4dfe6', burns: 1 },
    spider: { evil: 1, w: 1.2, h: .85, hp: 14, speed: 3.1, hit: 2, loot: [['string', 0, 2], ['spider_eye', 1, 1, .33]], say: 'spider', dust: '#6a5358' }, slime: { evil: 1, w: 1.1, h: 1.1, hp: 10, speed: 2.6, hit: 2, loot: [['slimeball', 0, 2]], say: 'slime', dust: '#8fe27c' }, enderman: { evil: 1, w: .6, h: 2.8, hp: 40, speed: 3.6, hit: 5, loot: [['ender_pearl', 1, 1, .55]], dust: '#b060e0', calm: 1 },
    magma: { evil: 1, w: 1.1, h: 1.1, hp: 14, speed: 2.6, hit: 3, loot: [['magma_cream', 0, 1]], say: 'slime', dust: '#f08a2c', proof: 1 }, piglin: { evil: 1, w: .6, h: 1.8, hp: 16, speed: 2.6, hit: 4, loot: [['gold_nugget', 0, 3], ['gold', 1, 1, .12], ['blaze_rod', 1, 1, .15]], say: 'oink', dust: '#e8a08a', proof: 1 }, ghast: { evil: 1, w: 1.6, h: 1.7, hp: 10, speed: 1.6, loot: [['gunpowder', 0, 2], ['ghast_tear', 1, 1, .5]], dust: '#f6f3f7', fly: 1, proof: 1 },
    blaze: { evil: 1, w: .8, h: 1.7, hp: 20, speed: 2, loot: [['blaze_rod', 1, 1, .75]], say: 'crackle', dust: '#ffb02c', fly: 1, proof: 1, near: 5, rounds: 3 },
    villager: { w: .6, h: 1.9, hp: 20, dust: '#80543c', loot: [], say: 'hum', trader: 1 }, dog: { w: .8, h: .85, hp: 20, dust: '#c08146', eats: ['beef', 'pork', 'mutton', 'rotten'], loot: [], say: 'woof', tame: 'bone', hit: 4 }, cat: { w: .6, h: .6, hp: 14, dust: '#ee9f42', eats: ['cod'], loot: [], say: 'meow', tame: 'cod', shy: 1 },
  };
  const DARK = { over: ['zombie', 'zombie', 'skeleton', 'skeleton', 'spider', 'creeper', 'creeper', 'slime', 'enderman'], nether: ['piglin', 'piglin', 'magma', 'ghast', 'skeleton', 'enderman'], end: ['enderman'] };

  function create(G) {
    const { me, bits, sound } = G; let map = G.map, serial = 0; const mobs = [], rnd = (a, b) => a + Math.random() * (b - a), roll = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), jumps = m => ['slime', 'magma'].includes(m.type);
    let spawnAt = 0, cageAt = 0, herdAt = 0, herd = []; const vacant = new Map();
    const BARE = 150, older = (m, s) => { if (m.type === 'sheep' && !m.wool && (m.shorn = (m.shorn ?? BARE) - s) <= 0) { m.wool = 1; m.shorn = 0; } if (m.baby > 0) m.baby = Math.max(0, m.baby - s); };
    function spot(c, near, tall = 2) {
      let best = null; for (let r = Math.max(3, near - 14); r <= Math.min(map.rows - 1, near + 14); r++) {
        if (!G.solidAt(c, r)) continue; let ok = true; for (let k = 1; k <= tall; k++) if (G.solidAt(c, r - k) || G.wetAt(c, r - k)) ok = false; if (!ok) continue; if (best === null || Math.abs(r - near) < Math.abs(best - near)) best = r;
      } return best;
    }
    function spawn(type, c, r, size) {
      const k = KIND[type], m = { type, w: k.w, h: k.h, hp: k.hp, v: Math.floor(Math.random() * 6) }; if (jumps(m)) { m.size = size ?? 1 + Math.floor(Math.random() * 2); m.w = m.h = SLIME[m.size]; m.hp = [3, 6, 12][m.size]; }
      Object.assign(m, { id: ++serial, full: m.hp, x: c + .5, y: r, vx: 0, vy: 0, speed: 2, ground: false, dir: Math.random() < .5 ? -1 : 1, step: 0, want: 0, think: 0, shootAt: 0, leapAt: 0, hurtAt: -1e9, hitAt: 0, flee: 0, stun: 0, peak: r, burn: 0, fuse: 0, voice: performance.now() + rnd(2000, 8000), air: 0, jump: 9, lift: 0, hop: false, baby: 0, love: 0, wool: 1, egg: performance.now() + rnd(60000, 160000) });
      mobs.push(m); return m;
    }
    const count = f => mobs.reduce((n, m) => n + (f(m) ? 1 : 0), 0);
    const nearest = (list, m) => { let best = null, far = Infinity; for (const p of list) { const d = Math.hypot(p.x - m.x, p.y - m.y); if (d < far) { far = d; best = p; } } return best; };
    function populate(now) {
      if (G.guest()) return;
      if (G.quiet()) { if (mobs.length) { keep(1e9); mobs.length = 0; } return; }
      const all = G.players().filter(p => p.x > 34 && p.x < map.cols - 34), who = all[Math.floor(Math.random() * all.length)] || me, dist = x => all.reduce((n, p) => Math.min(n, Math.abs(x - p.x)), Math.abs(x - me.x)), crowd = Math.max(1, all.length);
      if (now < spawnAt) return; spawnAt = now + 1700; const past = herdAt ? Math.min(5, (now - herdAt) / 1000) : 0; herdAt = now; for (const h of herd) older(h, past);
      for (let k = mobs.length - 1; k >= 0; k--) { const m = mobs[k], far = dist(m.x); if (far > 52 && (!m.kept || far > 60)) { if (m.kept) herd.push(pack(m)); mobs.splice(k, 1); } }
      for (let k = herd.length - 1; k >= 0; k--) { const h = herd[k], x = h.x - map.left; if (dist(x) < 46 && x > 1 && x < map.cols - 1) { herd.splice(k, 1); const m = spawn(h.type, x - .5, h.y); Object.assign(m, { v: h.v, baby: h.baby, wool: h.wool, shorn: h.shorn, kept: 1, hp: h.hp, job: h.job, home: h.home, tame: h.tame }); G.unstuck(m); } }
      if (G.wild && G.dim() === 'over') folk(who);
      const wild = G.wild, mode = who.mode || G.mode(), dim = G.dim(), side = Math.random() < .5 ? -1 : 1, c = Math.floor(who.x + side * rnd(13, 28)); if (c < 2 || c >= map.cols - 2 || dist(c) < 11) return;
      const near = Math.floor(who.y + (Math.random() - .5) * 14), light = r => G.brightAt(c, r - 1);
      if (mode === 'survival' && count(m => KIND[m.type].evil) < 5 + crowd * 3 && !(G.peace?.(c))) {
        const type = dim === 'nether' && G.fort?.(c, near) ? 'blaze' : DARK[dim][Math.floor(Math.random() * DARK[dim].length)], k = KIND[type], r = spot(c, near, Math.ceil(k.h)); if (r !== null && count(m => m.type === type) < 2 + crowd) { const dark = dim === 'nether' ? G.fireAt(c, r - 1) < 12 : dim === 'end' ? Math.random() < .3 : light(r) < .45; if (dark) { if (k.fly) { const m = spawn(type, c, Math.max(4, r - 7)); G.unstuck(m); } else spawn(type, c, r); return; } }
      }
      if (dim !== 'over' || G.still) return; const r = spot(c, near), list = wild ? G.beasts(c) : ['pig', 'chicken', 'cow', 'sheep']; if (r === null || !list.length || count(m => !KIND[m.type].evil) > 7) return;
      if (G.skyAt(c, r - 1) >= 12 && dayLight(G.hour()) > .9 && G.earthy(c, r)) { const type = list[Math.floor(Math.random() * list.length)]; for (let n = roll(1, 3); n > 0; n--) { const q = clamp(c + roll(-2, 2), 1, map.cols - 2), y = spot(q, r); if (y !== null && count(m => m.type === type) < 5) spawn(type, q, y); } }
    }
    function folk(who) { const h = G.house?.(who); if (!h || (vacant.get(h.c + map.left) || 0) > performance.now() || mobs.some(m => m.type === 'villager' && Math.abs(m.x - h.c) < 26) || herd.some(m => m.type === 'villager' && Math.abs(m.x - map.left - h.c) < 26)) return; if (Math.abs(h.c - who.x) > 44 || Math.abs(h.c - who.x) < 4) return; const r = spot(h.c, h.r); if (r === null) return; const m = spawn('villager', h.c, r); m.job = h.job; m.v = { farmer: 1, smith: 3, sage: 2, hunter: 0 }[h.job]; m.home = h.c + map.left; m.kept = 1; if (h.cat && !mobs.some(q => q.type === 'cat' && Math.abs(q.x - h.c) < 40) && !herd.some(q => q.type === 'cat' && Math.abs(q.x - map.left - h.c) < 40)) { const c = spawn('cat', h.c - 2, r); c.kept = 1; } }
    function cages(now) { if (now < cageAt || G.guest() || G.quiet()) return; const all = G.players().filter(p => p.mode === 'survival' && !p.dead); if (!all.length) return; cageAt = now + 3500; const s = G.nearCage?.(all[Math.floor(Math.random() * all.length)]); if (!s || count(m => KIND[m.type].evil) > 6) return; const c = s[0] + roll(-3, 3), r = spot(c, s[1]); if (r !== null && G.fireAt(c, r - 1) < 9) { const type = G.dim() === 'nether' ? 'blaze' : ['zombie', 'skeleton', 'spider'][Math.abs(map.left + s[0]) % 3]; spawn(type, c, r); smoke(c + .5, r - .5); } }
    const smoke = (x, y) => { for (let k = 0; k < 10; k++) bits.push({ color: k % 2 ? '#6a6a72' : '#ff9a2c', x: x * W + rnd(-8, 8), y: y * W + rnd(-8, 8), vx: rnd(-30, 30), vy: rnd(-50, 0), g: -30, left: rnd(.3, .7) }); };
    const pack = m => ({ type: m.type, x: Math.round((m.x + map.left) * 10) / 10, y: Math.round(m.y * 10) / 10, v: m.v, baby: m.baby > 0 ? Math.round(m.baby) : 0, wool: m.wool, ...(m.wool ? {} : { shorn: Math.ceil(m.shorn ?? BARE) }), hp: m.hp, ...(m.job ? { job: m.job, home: m.home } : {}), ...(m.tame ? { tame: 1 } : {}) }), keep = () => { for (const m of mobs) if (m.kept) herd.push(pack(m)); };
    const saved = () => [...herd, ...mobs.filter(m => m.kept).map(pack)].slice(0, 120), restore = list => { herd = (Array.isArray(list) ? list : []).filter(h => h && KIND[h.type] && !KIND[h.type].evil && Number.isFinite(h.x) && Number.isFinite(h.y)).slice(0, 120); };

    function think(m, now, dt) {
      const K = KIND[m.type], all = G.players(), close = nearest(all, m), who = (K.evil ? nearest(all.filter(p => !p.dead && p.mode === 'survival'), m) : m.tame ? all.find(p => p.tag === (m.own || '')) : null) || close, mode = who.mode, dx = who.x - m.x, dy = who.y - m.y, gap = Math.hypot(dx, dy); let want = 0;
      older(m, dt); if (m.love > 0) m.love -= dt;
      const mild = (m.type === 'spider' && !m.angry && G.brightAt(Math.floor(m.x), Math.floor(m.y - .5)) > .6) || (K.calm && !m.angry) || (m.type === 'piglin' && !m.angry && who.gold), hunting = K.evil && !mild && mode === 'survival' && !who.dead && Math.abs(dx) < (K.fly ? 26 : 18) && Math.abs(dy) < (K.fly ? 16 : 9);
      const lure = !K.evil && gap < 8 && Math.abs(dy) < 3 && K.eats?.includes(who.hand);
      if (hunting) want = Math.abs(dx) > .3 ? Math.sign(dx) : 0;
      else if (m.tame && !who.dead) {
        const foe = m.type === 'dog' && mobs.find(q => KIND[q.type].evil && (q.shown > now || Math.hypot(q.x - who.x, q.y - who.y) < 5) && !(KIND[q.type].calm && !q.angry) && q.type !== 'creeper' && Math.hypot(q.x - m.x, q.y - m.y) < 9); if (foe) { want = Math.abs(foe.x - m.x) > .5 ? Math.sign(foe.x - m.x) : 0; if (Math.hypot(foe.x - m.x, foe.y - m.y) < 1.5 && now - m.hitAt > 900) { m.hitAt = now; strike(foe, 4, Math.sign(foe.x - m.x) || 1, now, true, { mine: 1, by: m.own || '' }); sound('growl'); } m.fast = 1; }
        else if (gap > 18) { warp(m, who.x - who.dir * 1.5, true, who.y); } else { want = gap > 3.4 ? Math.sign(dx) : 0; m.fast = gap > 7; if (!want && now > m.think) { m.think = now + rnd(2500, 7000); if (Math.random() < .3) G.hearts(m.x, m.y - m.h, 1); } }
      }
      else if (m.type === 'villager') { const home = m.home - map.left, night = !G.still && dayLight(G.hour()) < .6, scared = mobs.some(q => KIND[q.type].evil && Math.hypot(q.x - m.x, q.y - m.y) < 7); if (gap < 3 && !scared) { m.dir = Math.sign(dx) || m.dir; } else { if (now > m.think) { m.think = now + rnd(1500, 5000); m.want = [-1, 0, 0, 1][Math.floor(Math.random() * 4)]; } want = Math.abs(m.x - home) > (night ? 2 : 9) ? Math.sign(home - m.x) : night ? 0 : m.want * .5; if (scared) want = Math.sign(home - m.x) || 1; } }
      else if (m.flee > now) want = -Math.sign(dx) || 1;
      else if (m.love > 0) { const o = mobs.find(q => q !== m && q.type === m.type && q.love > 0 && Math.abs(q.x - m.x) < 9); if (o) { want = Math.abs(o.x - m.x) > .7 ? Math.sign(o.x - m.x) : 0; if (!want && Math.abs(o.y - m.y) < 2) { m.love = o.love = 0; const b = spawn(m.type, (m.x + o.x) / 2 - .5, m.y); b.baby = 240; b.v = Math.random() < .5 ? m.v : o.v; b.kept = m.kept = o.kept = 1; G.hearts(b.x, b.y - .8, 5); G.xp(4); G.reach('breed'); } } }
      else if (lure) want = Math.abs(dx) > 1.6 ? Math.sign(dx) : 0;
      else if (K.shy && gap < 4 && !who.dead && mode === 'survival') m.flee = now + 1200;
      else { if (now > m.think) { m.think = now + rnd(1500, 4500); m.want = [-1, 0, 0, 0, 1][Math.floor(Math.random() * 5)]; } want = m.want * .5; }
      if (!hunting && want && m.ground && !K.float) { const c = Math.floor(m.x + Math.sign(want) * (m.w / 2 + .4)), r = Math.floor(m.y + .1); let deep = 0; while (deep < 4 && !G.solidAt(c, r + deep)) deep++; if (deep > 3 || G.wetAt(c, r)) { want = 0; m.want *= -1; } }
      if (hunting && m.type === 'skeleton') {
        if (Math.abs(dx) < 4) want = -Math.sign(dx) || 1; else if (Math.abs(dx) < 8) want = 0; m.aim = gap < 11 && clearShot(m, who);
        if (m.aim) { want = Math.abs(dx) < 4 ? want : 0; m.shootAt ||= now + 1100; if (!m.drawn && m.shootAt - now < 900) { m.drawn = true; sound('draw'); } if (now > m.shootAt) { m.drawn = false; m.shootAt = now + rnd(1900, 2800); shoot(m, who); } } else { m.shootAt = 0; m.drawn = false; }
      }
      m.speed = K.evil ? K.speed : m.fast ? 5.6 : m.flee > now ? (K.quick ? 5 : 3.6) : K.slow ? .9 : 1.6; if (m.baby) m.speed *= 1.25;
      if (now > m.voice) { m.voice = now + rnd(6000, 15000); if (K.say && Math.abs(me.x - m.x) < 14) sound(K.say); }
      if (m.type === 'chicken' && !m.baby && now > m.egg && G.wild) { m.egg = now + rnd(120000, 260000); G.drop('egg', 1, m.x, m.y - .3); }
      if (m.type === 'creeper') { const tight = hunting && gap < (m.fuse ? 3.6 : 2.2); if (tight) { if (!m.fuse) sound('hiss'); m.fuse += dt / 1.5; want = 0; if (m.fuse >= 1) { mobs.splice(mobs.indexOf(m), 1); G.explode(m.x, m.y - .8); return; } } else m.fuse = Math.max(0, m.fuse - dt); }
      if (m.type === 'enderman' && (now > (m.warpAt || 0)) && ((m.angry && gap > 7 && gap < 20) || G.wetAt(Math.floor(m.x), Math.floor(m.y - .5)) || (!m.angry && Math.random() < .0006))) { m.warpAt = now + 2600; warp(m, m.angry ? who.x + (Math.random() < .5 ? 2 : -2) : m.x + rnd(-14, 14)); }
      if (hunting && m.type === 'skeleton') m.dir = Math.sign(dx) || m.dir; else if (want) m.dir = Math.sign(want); else if (lure) m.dir = Math.sign(dx) || m.dir;
      if (K.fly) {
        const tx = hunting ? who.x - Math.sign(dx || 1) * (K.near || 8) : m.x + m.want * 4, ty = hunting ? who.y - (K.near ? 2.4 : 4.5) : m.y + Math.sin(now / 900) * .6; m.vx += (clamp(tx - m.x, -1, 1) * m.speed - m.vx) * Math.min(1, dt * 1.5); m.vy += (clamp(ty - m.y, -1, 1) * m.speed - m.vy) * Math.min(1, dt * 1.5); if (!G.hits(m, m.x + m.vx * dt, m.y)) m.x += m.vx * dt; else m.vx = 0; if (!G.hits(m, m.x, m.y + m.vy * dt)) m.y += m.vy * dt; else m.vy = 0; m.ground = false; m.dir = Math.sign(dx) || m.dir;
        if (hunting && gap < 20) { m.shootAt ||= now + 1800; m.puff = clamp(1 - (m.shootAt - now) / 700, 0, 1); if (now > m.shootAt) { m.round = ((m.round || 0) + 1) % (K.rounds || 1); m.shootAt = now + (m.round ? 380 : rnd(2600, 4200)); if (clearShot(m, who)) { const d = gap || 1; G.shoot({ kind: K.near ? 'spark' : 'fireball', x: m.x, y: m.y - .9, vx: dx / d * 9, vy: (dy + .3) / d * 9, g: 0, age: 0, stuck: 0 }); sound('ignite'); } } } else m.puff = 0;
      } else if (jumps(m)) { if (m.ground) { if (now < m.leapAt) want = 0; else if (want) { m.leapAt = now + rnd(900, 1600); m.vy = -6 - m.size * 1.2; m.vx = want * m.speed; m.ground = false; m.squash = now; } } G.physics(m, dt, want, false, false); if (m.ground && m.vyWas > 3) m.squash = now; m.vyWas = m.vy; }
      else {
        if (hunting && m.type === 'spider' && m.ground && gap < 4 && gap > 1.4 && now > m.leapAt) { m.leapAt = now + 1800; m.vy = -7; m.vx = Math.sign(dx) * 6; m.ground = false; m.stun = .35; }
        const climbs = m.type === 'spider' && m.blocked && want; G.physics(m, dt, want, !climbs && m.blocked && m.ground && !m.fenced, false); if (climbs && G.hits(m, m.x + Math.sign(want) * .1, m.y)) { m.vy = -3.4; m.peak = m.y; }
        if (m.wet && !m.sink) m.vy = Math.max(-2.4, m.vy - 34 * dt);
      }
      if (K.float && m.vy > 3.2) m.vy = 3.2;
      const c = Math.floor(m.x), head = Math.floor(m.y - m.h + .2), hot = G.hotAt(c, Math.floor(m.y - .3)); m.burn = (K.burns && !G.still && dayLight(G.hour()) > .9 && G.skyAt(c, head) >= 13 && !G.raining()) || (hot && !K.proof) || m.fired > now;
      if (m.burn && now - m.hurtAt > 1000) strike(m, 2, 0, now, true);
      if (hunting && K.hit && Math.abs(dx) < (m.w + who.w) / 2 + .2 && m.y - m.h < who.y && who.y - who.h < m.y && now - m.hitAt > 1000) { m.hitAt = now; m.swing = now; G.hurt(jumps(m) ? m.size + (m.type === 'magma' ? 2 : 1) : K.hit, Math.sign(dx) || 1, who.tag); }
      if (m.y > map.rows + 6) { const n = mobs.indexOf(m); if (n >= 0) mobs.splice(n, 1); }
    }
    function warp(m, x, still = false, y = m.y) { const c = clamp(Math.floor(x), 1, map.cols - 2), r = spot(c, Math.floor(y), 3); if (r === null) return; if (!still) smoke(m.x, m.y - 1); m.x = c + .5; m.y = m.peak = r; m.vx = m.vy = 0; if (!still) { smoke(m.x, m.y - 1); sound('warp'); } }
    function clearShot(m, who) { const x0 = m.x, y0 = m.y - Math.min(1.2, m.h * .6), x1 = who.x, y1 = who.y - 1, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3); for (let k = 1; k < n; k++) if (G.solidAt(Math.floor(x0 + (x1 - x0) * k / n), Math.floor(y0 + (y1 - y0) * k / n))) return false; return true; }
    function shoot(m, who) { const x = m.x + m.dir * .5, y = m.y - 1.2, T = clamp(Math.abs(who.x - x) / 13, .22, 1), g = 16; G.shoot({ kind: 'arrow', x, y, vx: (who.x - x) / T, vy: (who.y - 1 - y) / T - g * T / 2, g, age: 0, stuck: 0, hit: 3 }); m.pull = 0; sound('bow'); }
    function strike(m, damage, from, now, quiet, o = {}) {
      if (G.guest()) { G.hit(m, damage, from, o); m.shown = now + 4000; m.hurtAt = now; if (!quiet) voice(m, m.hp > damage); return; }
      const K = KIND[m.type]; if (!quiet || o.mine) m.by = o.by || ''; m.hp -= damage; m.hurtAt = now; if (from) { m.vx = from * 6 * (o.push || 1); m.vy = -4; m.stun = .35; m.ground = false; } m.shown = now + 4000; if (o.fire) m.fired = now + o.fire * 1000;
      if (!K.evil) { if (!m.tame) m.flee = now + 3000; } else if (!quiet) { m.angry = true; if (m.type === 'piglin') for (const q of mobs) if (q.type === 'piglin' && Math.abs(q.x - m.x) < 14) q.angry = true; if (m.type === 'enderman' && m.hp > 0 && Math.random() < .4) warp(m, m.x + rnd(-8, 8)); }
      if (!quiet && Math.abs(me.x - m.x) < 20) voice(m, m.hp > 0);
      if (m.hp > 0) return; const at = mobs.indexOf(m); if (at < 0) return; mobs.splice(at, 1); const P = G.purse(m.by ?? nearest(G.players(), m)?.tag ?? '');
      if (m.type === 'villager' && m.home !== undefined) vacant.set(m.home, performance.now() + 240000);
      for (let k = 0; k < 12; k++) bits.push({ color: K.dust, x: m.x * W + rnd(-5, 5), y: (m.y - m.h / 2) * W, vx: rnd(-70, 70), vy: rnd(-150, -60), left: rnd(.5, .9) }); sound('poof');
      if (jumps(m) && m.size) { for (const d of [-1, 1]) { const s = spawn(m.type, Math.floor(m.x + d * .3), m.y, m.size - 1); s.x = m.x + d * .2; G.unstuck(s); s.vx = d * 4; s.vy = -5; s.stun = .3; } if (!quiet) P.reach('mob'); P.done(); return; }
      const mine = !quiet || o.mine; if (mine && K.evil) { P.reach('mob'); if (!m.by) window.osyYardBeat?.(); } if (mine) P.xp(m.baby ? 0 : K.evil ? 5 : 2);
      if (!m.baby) for (const [what, a, b, chance] of K.loot) { if (chance && Math.random() > chance * (1 + (o.loot || 0) * .5)) continue; let n = roll(a, b + (chance ? 0 : o.loot || 0)); if (K.evil && !mine && Math.random() < .5) n = 0; if (what === 'white_wool' && !m.wool) continue; if (n > 0) P.drop((m.burn || o.fire) && { pork: 'cooked', beef: 'steak', mutton: 'cooked_mutton', drumstick: 'cooked_chicken', rabbit: 'cooked_rabbit' }[what] || (what === 'white_wool' ? ['white_wool', 'white_wool', 'gray_wool', 'brown_wool', 'pink_wool', 'light_gray_wool'][m.v % 6] : what), n, m.x, m.y - .3); }
      P.done();
    }
    const voice = (m, alive) => { sound({ pig: 'oink', chicken: 'cluck', cow: 'moo', sheep: 'baa', goat: 'baa', magma: alive ? 'hurt_slime' : 'die_slime', piglin: 'oink' }[m.type] || (['zombie', 'skeleton', 'spider', 'slime', 'creeper'].includes(m.type) ? (alive ? 'hurt_' : 'die_') + m.type : 'hit')); if (!['zombie', 'skeleton', 'spider', 'slime'].includes(m.type)) sound('hit'); };
    const mobAt = (x, y) => mobs.find(m => Math.abs(x - m.x) < m.w / 2 + .15 && y > m.y - m.h - .1 && y < m.y + .1);
    function treat(m, item, now, A = G) {
      const K = KIND[m.type], what = typeof item === 'string' ? item : G.nameOfItem(item); if (K.evil) return false; if (K.trader) { if (A !== G) return false; G.trade(m); return true; }
      if (G.guest() && !(m.type === 'cow' && what === 'bucket')) { if (m.tame && !K.eats?.includes(what)) { G.hearts(m.x, m.y - m.h, 3); sound(m.type === 'cat' ? 'purr' : 'woof'); return true; } if (!m.tame && !K.eats?.includes(what) && !(K.tame && what === K.tame) && !(m.type === 'sheep' && what === 'shears' && m.wool && !m.baby)) return false; G.care(m, what); return true; }
      if (K.tame && !m.tame && what === K.tame) { A.useUp(); sound('eat'); if (Math.random() < .5) { m.tame = m.kept = 1; m.own = A.own || ''; m.flee = 0; G.hearts(m.x, m.y - m.h, 6); sound(K.say); A.reach('pet'); } else smoke(m.x, m.y - .5); return true; }
      if (m.tame && !K.eats?.includes(what)) { G.hearts(m.x, m.y - m.h, 3); sound(m.type === 'cat' ? 'purr' : 'woof'); return true; }
      if (K.eats?.includes(what)) { if (m.baby) { m.baby = Math.max(1, m.baby - 40); G.hearts(m.x, m.y - m.h, 1); } else if (m.love > 0 || now < (m.rest || 0)) return false; else { m.love = 25; m.rest = now + 90000; m.kept = 1; G.hearts(m.x, m.y - m.h, 4); } sound('eat'); A.useUp(); return true; }
      if (m.type === 'cow' && what === 'bucket') { A.swapHand('milk_bucket'); sound('splash'); return true; }
      if (m.type === 'sheep' && what === 'shears' && m.wool && !m.baby) { m.wool = 0; m.shorn = BARE; m.kept = 1; A.drop(['white_wool', 'white_wool', 'gray_wool', 'brown_wool', 'pink_wool', 'light_gray_wool'][m.v % 6], roll(1, 3), m.x, m.y - .8); sound('snip'); A.wearHand(1); return true; }
      return false;
    }
    function draw(ctx, m, now, X, Y, zoom) {
      const K = KIND[m.type], walk = Math.abs(m.vx) > .2, s = Math.sin(m.step * 1.5), hurt = now - m.hurtAt < 250, hits = now - (m.swing || 0) < 260, reach = m.type === 'skeleton' ? (m.aim ? -1.5 : -.3) : m.type === 'zombie' ? Math.sin(now / 300) * .1 - (hits ? .7 : 0) : m.type === 'enderman' ? (m.angry ? -1.1 : 0) : 0, soft = jumps(m) ? (m.ground ? Math.sin(Math.min(1, (now - (m.squash || 0)) / 260) * Math.PI) * -.22 : .12) : 0;
      if (m.type === 'skeleton') m.pull = m.aim ? clamp(1 - (m.shootAt - now) / 900, 0, 1) : 0; const small = m.baby ? .58 : 1, x = X(m.x), y = Y(m.y + m.lift), flying = K.fly || (K.float && !m.ground); if (m.ground) DRAW.shadow(ctx, x, y, m.w * W * 1.5 * small);
      const eating = !K.evil && !walk && Math.floor(now / 2600 + m.v * 3) % 5 === 0, look = { kind: m.type, v: m.size ?? m.v, tame: m.tame, pull: m.pull || 0, air: m.ground ? 0 : 5, dir: m.dir, view: m.dir, pose: flying && ['parrot', 'ghast', 'blaze'].includes(m.type) ? 'fly' : m.tame && !walk && m.ground ? 'sit' : 'stand', mood: hurt ? 'dizzy' : m.flee > now || m.fuse ? 'wide' : m.love > 0 ? 'happy' : K.evil && !(K.calm && !m.angry) ? 'angry' : DRAW.blink(now, m.seed ??= Math.floor(Math.random() * 99)) ? 'blink' : 'open', look: 0, mouth: m.burn || m.flee > now || m.puff > .6 ? 1 : 0, swing: walk ? s : 0, thin: 1, shine: [], zoom: zoom * small * (1 + Math.min(1, m.fuse) * .16), wash: hurt ? ['#ff4a4a', .45] : m.fuse && Math.floor(m.fuse * 8) % 2 ? ['#ffffff', .6] : m.burn ? ['#ff7a2a', .35] : null, q: { tilt: 0, hx: 0, hy: walk ? -Math.abs(s) : eating ? 3 + Math.sin(now / 160) : 0, hr: eating ? .35 : 0, ear: walk ? -Math.abs(s) * .2 : Math.sin(now / 700 + m.v) * .08, lag: 0, tail: walk ? s * .2 : Math.sin(now / 380 + m.v) * .16, arm: reach, arm2: reach - .1, wing: K.float && !m.ground ? Math.sin(now / 35) * .9 : 0, sy: 1 + Math.sin(now / 420) * .015 + soft } };
      window.osyCritterArt.show(ctx, look, x, y - (walk && m.ground && !['spider', 'slime', 'magma'].includes(m.type) ? Math.abs(s) * 1.4 : 0), now);
      if (m.burn && Math.random() < .3) bits.push({ color: Math.random() < .5 ? '#ff8a2a' : '#ffd24a', x: m.x * W + rnd(-7, 7), y: (m.y - Math.random() * m.h) * W, vx: 0, vy: -30, g: -20, left: .4 });
      if (m.type === 'enderman' && Math.random() < .2) bits.push({ color: '#c060ff', x: m.x * W + rnd(-8, 8), y: (m.y - Math.random() * m.h) * W, vx: rnd(-10, 10), vy: rnd(-14, 6), g: 0, left: .6 });
      if (m.shown > now && m.hp < m.full) { const a = x - 9, b = Y(m.y - m.h * small) - 9; DRAW.pill(ctx, 'rgba(20,10,34,.8)', a, b, 18, 3.6); DRAW.pill(ctx, m.hp > m.full / 2 ? '#7ac74f' : '#e0483f', a + .8, b + .8, Math.max(2, 16.4 * m.hp / m.full), 2); }
    }
    const flags = (m, now) => (m.ground ? 1 : 0) | (m.tame ? 2 : 0) | (m.wool ? 4 : 0) | (m.angry ? 8 : 0) | (m.love > 0 ? 16 : 0) | (m.burn ? 32 : 0) | (m.flee > now ? 64 : 0) | (now - m.hurtAt < 250 ? 128 : 0) | (now - (m.swing || 0) < 250 ? 256 : 0) | (m.aim ? 512 : 0) | (m.baby > 0 ? 1024 : 0);
    const news = now => mobs.map(m => [m.id, m.type, +(m.x + map.left).toFixed(2), +m.y.toFixed(2), m.dir, +m.vx.toFixed(1), flags(m, now), Math.max(1, Math.round(m.hp)), m.full, m.v, m.size ?? -1, +(m.fuse || 0).toFixed(2), +(m.puff || m.pull || 0).toFixed(2), m.job || '']);
    function mirror(list, now) {
      if (!Array.isArray(list) || list.length > 80) return false; const live = new Set();
      for (const e of list) {
        if (!Array.isArray(e) || !Object.hasOwn(KIND, e[1]) || ![0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every(k => Number.isFinite(e[k]))) continue; const [id, type, wx, y, dir, vx, f, hp, full, v, size, fuse, puff, job] = e, x = wx - map.left; live.add(id);
        let m = mobs.find(q => q.id === id); if (!m) { m = spawn(type, x - .5, y, size >= 0 && size < 3 ? size : undefined); m.id = id; m.x = x; m.seed = id; if (type === 'enderman') smoke(x, y - 1); }
        if (f & 128 && now - m.hurtAt > 300) { m.hurtAt = now; m.shown = now + 4000; } if (f & 256 && now - (m.swing || 0) > 400) m.swing = now; if (f & 16 && !(m.love > 0)) G.hearts(x, y - m.h, 4); if (f & 2 && !m.tame) G.hearts(x, y - m.h, 6); if (fuse && !m.fuse && Math.abs(x - me.x) < 16) sound('hiss');
        Object.assign(m, { tx: x, ty: y, dir: dir < 0 ? -1 : 1, vx: clamp(vx, -20, 20), ground: !!(f & 1), tame: f & 2 ? 1 : 0, wool: f & 4 ? 1 : 0, angry: !!(f & 8), love: f & 16 ? 1 : 0, burn: !!(f & 32), flee: f & 64 ? now + 300 : 0, aim: !!(f & 512), baby: f & 1024 ? 1 : 0, hp, full, v: v | 0, fuse: clamp(fuse, 0, 1), puff: clamp(puff, 0, 1), job: typeof job === 'string' ? job.slice(0, 12) : '' }); if (m.aim) m.shootAt = now + (1 - m.puff) * 900;
      }
      for (let k = mobs.length - 1; k >= 0; k--) { const m = mobs[k]; if (live.has(m.id)) continue; mobs.splice(k, 1); if (now - m.hurtAt < 900) { for (let q = 0; q < 12; q++) bits.push({ color: KIND[m.type].dust, x: m.x * W + rnd(-5, 5), y: (m.y - m.h / 2) * W, vx: rnd(-70, 70), vy: rnd(-150, -60), left: rnd(.5, .9) }); if (Math.abs(m.x - me.x) < 20) sound('poof'); } else if (m.type === 'enderman') smoke(m.x, m.y - 1); }
      return true;
    }
    function glide(dt, now) {
      for (const m of mobs) { if (m.tx === undefined) continue; const jump = Math.hypot(m.tx - m.x, m.ty - m.y) > 5, k = jump ? 1 : 1 - Math.exp(-dt * 13); if (jump && m.type === 'enderman') { smoke(m.x, m.y - 1); if (Math.abs(m.tx - me.x) < 20) sound('warp'); } m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k; m.step += Math.abs(m.vx) * dt * 2.4; if (now > m.voice) { m.voice = now + rnd(6000, 15000); if (KIND[m.type].say && Math.abs(me.x - m.x) < 14) sound(KIND[m.type].say); } }
    }
    return { map(next) { map = next; }, news, mirror, glide, byId: id => mobs.find(m => m.id === id), list: mobs, populate, cages, think, strike, mobAt, treat, draw, spawn, spot, saved, restore, shift(dc) { for (const m of mobs) { m.x -= dc; if (m.tx !== undefined) m.tx -= dc; } }, trim() { for (let k = mobs.length - 1; k >= 0; k--) { const m = mobs[k]; if (m.x > 2 && m.x < map.cols - 2) continue; if (m.kept) herd.push(pack(m)); mobs.splice(k, 1); } }, calm() { for (let k = mobs.length - 1; k >= 0; k--) if (KIND[mobs[k].type].evil) mobs.splice(k, 1); }, stop() { spawnAt = cageAt = Infinity; }, pass(s) { for (const m of [...mobs, ...herd]) older(m, s); }, census() { spawnAt = 0; populate(performance.now()); }, evilNear: d => mobs.some(m => KIND[m.type].evil && !(KIND[m.type].calm && !m.angry) && Math.hypot(m.x - me.x, m.y - me.y) < d) };
  }
  window.osyMobs = { create, KIND };
})();
