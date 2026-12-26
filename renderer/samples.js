(() => {
  const n = (name, count) => Array.from({ length: count }, (_, i) => name + (i + 1)), MAP = {};
  for (const [what, dig, step, own] of [['grass', n('dig/grass', 5), n('step/grass', 5), 1], ['leaf', n('dig/grass', 5), n('step/grass', 5), 1], ['soil', 'dig/soil', 'step/soil', 1], ['sand', 'dig/soil', 'step/soil', 1], ['snow', n('dig/snow', 4), n('step/snow', 4)], ['stone', n('dig/stone', 2), n('step/stone', 5), 1], ['wood', n('dig/wood', 6), n('step/wood', 5), 1], ['cloth', n('step/cloth', 4), n('step/cloth', 4)], ['glass', n('random/glass', 3), n('step/stone', 5)]]) {
    const q = what === 'grass' || what === 'leaf' ? .42 : 1, a = own ? .94 : .76, b = own ? 1.06 : .86; MAP['break:' + what] = [dig, .8 * q, a, b]; MAP['place:' + what] = [what === 'glass' ? n('dig/stone', 2) : dig, .7 * q, a, b]; MAP['dig:' + what] = own ? [['stone', 'wood'].includes(what) ? dig : step, .3, .88, .96] : [step, .32, .5, .56]; MAP['step:' + what] = [step, .16, .95, 1.05];
  }
  Object.assign(MAP, {
    pickup: ['random/pop', .22, 1.4, 2.1], hurt: [n('damage/hit', 3), .6, .95, 1.05], fall: ['damage/fallsmall', .5, .95, 1.05], fallbig: ['damage/fallbig', .6, .95, 1.05],
    eat: [n('random/eat', 2), .5, .95, 1.06], burp: ['random/burp', .5, .9, 1], splash: [n('random/splash', 2), .25, .8, 1.2], craft: [n('dig/wood', 6), .5, .9, 1], timber: ['random/timber', .45, .95, 1.05],
    bagOpen: ['block/chest/open', .3, 1, 1.1], bagClose: ['block/chest/close', .3, 1, 1.1], slot: ['random/wood_click', .4, 1, 1.15], boom: [n('random/explode', 2), .5, .95, 1.05],
    hiss: ['random/creeperfuse', .4, 1, 1], draw: ['random/draw', .3, .97, 1.03], bow: ['random/bow', .5, .95, 1.05], arrow: ['random/bowhit', .5, .95, 1.08], throw: ['random/throw', .35, .4, .5], grab: ['random/pop', .25, .9, 1.1], poof: ['random/pop', .4, .5, .6], fizz: ['random/fizz', .3, 1.6, 1.9],
    thunder: [n('ambient/weather/thunder', 2), .4, .9, 1.05], rain: [n('ambient/weather/rain', 2), .14, .95, 1.05], cave: [n('ambient/cave/cave', 3), .35, .9, 1], crackle: ['fire/fire', .25, .9, 1.2], ignite: ['fire/ignite', .4, .9, 1.1],
    door: ['block/wooden_door/open', .4, .97, 1.04], doorClose: ['block/wooden_door/open', .4, .76, .82],
    pop: [n('fireworks/blast', 2), .45, .95, 1.05], twinkle: ['fireworks/twinkle1', .35, .95, 1.05],
    splat: [n('dig/snow', 4), .5, .9, 1.1], shake: [n('step/snow', 4), .3, .95, 1.1], pack: [n('step/snow', 4), .25, 1.1, 1.3], leaf: [n('dig/grass', 5), .35, .94, 1.06], gift: ['block/chest/open', .45, 1, 1],
    woof: [n('mob/wolf/bark', 2), .3, .96, 1.04], meow: ['mob/cat/meow', .3, .97, 1.04], purr: ['mob/cat/purr', .28, .98, 1.02], oink: ['mob/pig/say', .4, .93, 1.06],
    groan: [n('mob/zombie/say', 3), .45, .95, 1.05], hurt_zombie: ['mob/zombie/hurt', .5, .95, 1.08], die_zombie: ['mob/zombie/death', .5, .95, 1.05],
    rattle: [n('mob/skeleton/say', 3), .45, .95, 1.05], hurt_skeleton: [n('mob/skeleton/hurt', 3), .5, .95, 1.05], die_skeleton: ['mob/skeleton/death', .5, .95, 1.05], slime: [n('mob/slime/small', 4), .35, .9, 1.1], hurt_slime: [n('mob/slime/attack', 2), .45, .95, 1.05], die_slime: [n('mob/slime/big', 2), .45, .9, 1],
    spider: [n('mob/spider/say', 2), .35, .95, 1.05], hurt_spider: [n('mob/spider/hurt', 2), .45, .95, 1.05], die_spider: ['mob/spider/death', .5, .95, 1.05],
  });
  const click = (v, a, b = a) => [n('random/click', 3), v, a, b], orb = (v, a, b = a) => ['random/orb', v, a, b];
  for (const [name, item] of Object.entries({
    click: click(.4, 1), primary: click(.55, 1), tab: click(.4, 1.1), pick: ['random/wood_click', .5, 1, 1.1], copy: click(.45, 1.35), refresh: ['random/pop', .3, 1, 1.2], folder: ['block/wooden_door/open', .35, 1, 1.1], font: ['random/wood_click', .5, 1.2], recolor: ['random/pop', .25, 1.3, 1.5],
    toggleOn: click(.45, 1.2), toggleOff: click(.45, .85), open: ['random/wood_click', .4, .95], close: ['random/wood_click', .35, .8], menu: ['random/wood_click', .35, 1.1], paint: ['random/wood_click', .12, 1.5, 1.7], level: orb(.2, .8, 1.4),
    ok: orb(.35, 1, 1.15), done: orb(.4, .8), err: ['random/anvil_land', .16, .8], remove: ['random/break', .45, .9, 1], msg: ['random/pop', .4, .9, 1], sent: ['random/pop', .25, 1.4, 1.5], online: ['block/wooden_door/open', .4, 1], joined: ['block/wooden_door/open', .5, .95], request: orb(.35, .7), invite: orb(.45, .9), update: orb(.4, 1.3), launch: ['ui/launch', .35, 1], bell: orb(.25, 1.5, 1.8),
  })) MAP['ui:' + name] = item;
  for (const item of Object.values(MAP)) { if (!Array.isArray(item[0])) item[0] = [item[0]]; item[3] ??= item[2]; }

  const LOUD = .23, EVEN = .65;
  const ready = new Map(), root = 'sounds/';
  function load(ctx, file) { if (!ready.has(file)) { ready.set(file, null); fetch(root + file + '.ogg').then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => ready.set(file, b)).catch(() => ready.set(file, false)); } return ready.get(file); }
  function play(ctx, out, key, loud = 1) {
    const item = MAP[key]; if (!item) return false; const [files, volume, a, b] = item, have = files.map(f => load(ctx, f)).filter(Boolean);
    if (!have.length) return files.some(f => ready.get(f) === null);
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = have[Math.floor(Math.random() * have.length)]; s.playbackRate.value = a + Math.random() * (b - a); g.gain.value = LOUD * volume ** EVEN * loud; s.connect(g).connect(out); s.start(); return true;
  }
  const warm = ctx => { for (const item of Object.values(MAP)) for (const f of item[0]) load(ctx, f); };
  window.osySamples = { MAP, play, warm, ready };
})();
