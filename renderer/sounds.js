(() => {
  const SCALE = [0, 2, 4, 7, 9];
  const note = step => 523.25 * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);
  const vary = (value, amount) => value * (1 + (Math.random() * 2 - 1) * amount);
  let ctx = null, out = null, room = null, noise = null, lastStep = 0, options = { on: true, volume: 60, kit: 'minecraft', hover: true };

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new AudioContext();
      out = ctx.createGain();
      const soft = ctx.createDynamicsCompressor(); soft.threshold.value = -16; soft.ratio.value = 4;
      out.connect(soft).connect(ctx.destination);
      const length = Math.floor(ctx.sampleRate * .9), buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const data = buffer.getChannelData(c); for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.4; }
      const verb = ctx.createConvolver(); verb.buffer = buffer;
      const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3400;
      room = ctx.createGain(); room.connect(verb).connect(tone).connect(out);
      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      window.osySamples?.warm(ctx);
      return true;
    } catch { return false; }
  }
  function voice(t, length, peak, attack, wet) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + length);
    g.connect(out);
    if (wet) { const send = ctx.createGain(); send.gain.value = wet; g.connect(send).connect(room); }
    return g;
  }
  function osc(type, freq, t, length, peak, { attack = .004, wet = 0, to = 0 } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
    o.connect(voice(t, length, peak, attack, wet)); o.start(t); o.stop(t + length + .02);
  }
  function puff(t, length, peak, freq, q = 1, type = 'bandpass') {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    s.connect(f).connect(voice(t, length, peak, .002, .05)); s.start(t, Math.random() * .3, length + .05);
  }

  const KITS = {
    minecraft: { name: 'Minecraft', play: (f, t, v = 1) => KITS.blocks.play(f, t, v), tap: (t, v = 1) => KITS.blocks.tap(t, v) },
    wood: { name: 'Дерево',
      play(f, t, v = 1) { osc('sine', f, t, .5, .2 * v, { wet: .16 }); osc('sine', f * 3.93, t, .11, .05 * v); puff(t, .02, .05 * v, 1800); },
      tap(t, v = 1) { puff(t, .035, .3 * v, vary(1150, .16), 2.4); osc('sine', vary(310, .08), t, .06, .12 * v, { to: 190 }); } },
    crystal: { name: 'Аметист',
      play(f, t, v = 1) { osc('sine', f * 2, t, 1.1, .1 * v, { wet: .5 }); osc('sine', f * 5.4, t, .5, .03 * v, { wet: .5 }); osc('sine', f * 8.9, t, .22, .012 * v, { wet: .4 }); },
      tap(t, v = 1) { const f = vary(2350, .12); osc('sine', f, t, .16, .06 * v, { wet: .35 }); osc('sine', f * 1.51, t, .09, .025 * v, { wet: .35 }); } },
    soft: { name: 'Шерсть',
      play(f, t, v = 1) { osc('triangle', f / 2, t, .6, .16 * v, { attack: .022, wet: .28 }); osc('sine', f, t, .42, .05 * v, { attack: .03, wet: .28 }); },
      tap(t, v = 1) { puff(t, .06, .22 * v, vary(420, .15), .9, 'lowpass'); osc('sine', vary(170, .08), t, .07, .13 * v, { attack: .008 }); } },
    blocks: { name: 'Нотный блок',
      play(f, t, v = 1) { osc('triangle', f, t, .34, .17 * v, { wet: .12 }); osc('square', f, t, .07, .022 * v); },
      tap(t, v = 1) { osc('square', vary(620, .07), t, .028, .05 * v); puff(t, .03, .12 * v, 900, 1.4); } },
    winter: { name: 'Зимний',
      play(f, t, v = 1) { osc('sine', f * 2, t, .9, .09 * v, { wet: .45 }); osc('sine', f * 5.52, t, .18, .02 * v, { wet: .3 }); puff(t, .05, .035 * v, vary(6200, .1), 4); },
      tap(t, v = 1) { for (let i = 0; i < 3; i++) puff(t + i * .018, .04, .07 * v, vary(5400, .12), 5); osc('sine', vary(3100, .08), t, .07, .025 * v, { wet: .2 }); } },
    retro: { name: 'Ретро',
      play(f, t, v = 1) { osc('square', f, t, .12, .045 * v); osc('square', f * 2, t + .045, .1, .03 * v); osc('triangle', f / 2, t, .2, .1 * v); },
      tap(t, v = 1) { osc('square', vary(880, .06), t, .035, .04 * v, { to: 440 }); } },
    bubbles: { name: 'Пузыри',
      play(f, t, v = 1) { osc('sine', f / 2, t, .2, .16 * v, { to: f * 1.05, wet: .15 }); osc('sine', f * 2, t + .03, .08, .03 * v, { to: f * 2.6 }); },
      tap(t, v = 1) { const f = vary(520, .18); osc('sine', f, t, .07, .13 * v, { to: f * 2.7 }); } },
    harp: { name: 'Арфа',
      play(f, t, v = 1) { osc('triangle', f, t, 1, .16 * v, { attack: .002, wet: .3 }); osc('sine', f * 2, t, .45, .05 * v, { wet: .3 }); osc('sine', f * 3, t, .2, .02 * v); },
      tap(t, v = 1) { osc('triangle', vary(1320, .1), t, .06, .07 * v, { attack: .001 }); puff(t, .015, .06 * v, 2600, 2); } },
    stone: { name: 'Камень',
      play(f, t, v = 1) { osc('sine', f / 2, t, .55, .17 * v, { wet: .4 }); osc('triangle', f, t, .1, .06 * v, { wet: .3 }); puff(t, .03, .12 * v, 1500, 1.8); },
      tap(t, v = 1) { puff(t, .028, .34 * v, vary(1900, .14), 1.6); puff(t + .012, .05, .16 * v, vary(640, .12), 1.2); } },
    music: { name: 'Музыкальная шкатулка',
      play(f, t, v = 1) { osc('sine', f * 2, t, .85, .1 * v, { attack: .002, wet: .35 }); osc('sine', f * 4.02, t, .3, .045 * v, { attack: .002, wet: .3 }); osc('sine', f * 6.8, t, .08, .02 * v); },
      tap(t, v = 1) { osc('sine', vary(1760, .1), t, .09, .07 * v, { attack: .001, wet: .2 }); puff(t, .012, .08 * v, 3600, 3); } },
    space: { name: 'Космос',
      play(f, t, v = 1) { osc('sawtooth', f / 2, t, .5, .028 * v, { attack: .03, wet: .6 }); osc('sine', f, t, .9, .11 * v, { attack: .02, wet: .6 }); osc('sine', f * 1.004, t, .9, .07 * v, { attack: .02, wet: .6 }); },
      tap(t, v = 1) { const f = vary(740, .1); osc('sine', f, t, .11, .1 * v, { to: f * .6, wet: .45 }); osc('triangle', f * 2, t, .03, .03 * v); } },
  };
  const kit = () => KITS[options.kit] || KITS.minecraft;
  const tune = (t, steps, gap = .07, v = 1) => steps.forEach((step, i) => step !== null && kit().play(note(step), t + i * gap, v));
  const any = list => list[Math.floor(Math.random() * list.length)];
  function sweep(t, length, peak, from, to, q = 1.2) {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length);
    s.connect(f).connect(voice(t, length, peak, length * .35, .08)); s.start(t, Math.random() * .3, length + .05);
  }
  const wander = () => { lastStep = Math.max(-3, Math.min(4, lastStep + [-2, -1, 1, 2][Math.floor(Math.random() * 4)])); return lastStep; };

  const MATTER = {
    soil: [620, .7, .09, 0, 'lowpass'], stone: [1700, 1.3, .06, 210, 'bandpass'], wood: [820, 1.8, .07, 260, 'bandpass'],
    leaf: [3400, .8, .1, 0, 'bandpass'], snow: [1300, .6, .11, 0, 'lowpass'], glass: [5200, 3, .06, 2100, 'bandpass'],
  };
  function matter(t, name, loud, stretch = 1) {
    const [freq, q, length, tone, type] = MATTER[name] || MATTER.stone;
    puff(t, length * stretch, loud, vary(freq, .18), q, type);
    if (name === 'leaf' || name === 'snow') puff(t + .03, length * stretch * .8, loud * .6, vary(freq * 1.3, .2), q, type);
    if (tone) osc(name === 'glass' ? 'sine' : 'triangle', vary(tone, .1), t, .05 * stretch, loud * .35, { to: tone * .7 });
  }

  const SOUNDS = {
    step: (t, m) => matter(t, m, .085, .8),
    dig: (t, m) => matter(t, m, .15),
    break: (t, m) => { matter(t, m, .26, 1.5); matter(t + .045, m, .15); matter(t + .09, m, .08); if (m === 'glass') for (let i = 0; i < 5; i++) osc('sine', vary(3200, .35), t + i * .03, .12, .025, { wet: .3 }); },
    place: (t, m) => { matter(t, m, .22, 1.1); osc('sine', vary(150, .08), t, .07, .13, { to: 85 }); },
    jump: t => sweep(t, .09, .03, 500, 1100, .9),
    pickup: t => { const f = vary(880, .12); osc('sine', f, t, .07, .08, { to: f * 1.9 }); },
    slot: t => { osc('square', vary(1250, .05), t, .018, .022); puff(t, .02, .07, 2400, 2); },
    swing: t => sweep(t, .13, .06, 1700, 600, 1),
    hit: t => { puff(t, .09, .3, vary(520, .15), .8, 'lowpass'); osc('sine', vary(190, .1), t, .1, .2, { to: 70 }); sweep(t, .06, .06, 2600, 900); },
    hurt: t => { osc('sawtooth', vary(300, .08), t, .16, .07, { to: 130 }); osc('sine', 120, t, .16, .24, { to: 50 }); puff(t, .1, .18, 480, .8, 'lowpass'); },
    eat: t => { for (let i = 0; i < 4; i++) puff(t + i * .11, .05, .15, vary(1300, .3), 1.4); osc('sine', 210, t + .46, .16, .09, { to: 120 }); },
    craft: t => { matter(t, 'wood', .2); matter(t + .09, 'wood', .24); tune(t + .16, [2, 5], .06, .45); },
    timber: t => { for (let i = 0; i < 6; i++) puff(t + i * .06 + Math.random() * .03, .03, .1, vary(900 - i * 60, .2), 3); osc('sawtooth', 170, t, .55, .03, { attack: .1, to: 70 }); puff(t + .55, .3, .2, 320, .6, 'lowpass'); },
    bagOpen: t => { puff(t, .12, .1, vary(700, .1), .8, 'lowpass'); osc('sine', 260, t + .02, .1, .07, { to: 390 }); },
    bagClose: t => { puff(t, .1, .1, vary(520, .1), .8, 'lowpass'); osc('sine', 380, t, .09, .06, { to: 230 }); },
    oink: t => { for (let i = 0; i < 2; i++) { const f = vary(210, .1); osc('sawtooth', f, t + i * .14, .1, .045, { attack: .012, to: f * .7 }); puff(t + i * .14, .08, .05, 800, 2); } },
    copy: t => { kit().tap(t, .6); kit().tap(t + .07, .9); kit().play(note(4), t + .09, .3); },
    refresh: t => { sweep(t, .2, .05, 700, 2600, 1.4); tune(t + .06, [1, 3], .08, .32); },
    folder: t => { puff(t, .09, .1, vary(1500, .1), .7); puff(t + .07, .07, .08, vary(2300, .1), .8); kit().play(note(0), t + .06, .25); },
    font: t => tune(t, [wander(), wander() + 2], .05, .32),
    recolor: t => tune(t, [-1, 1, 3], .045, .36),
    click: t => kit().tap(t, vary(1, .15)),
    primary: t => { kit().tap(t); kit().play(note(wander()), t + .012, .5); },
    tab: (t, index = 0) => { kit().tap(t, .6); kit().play(note(index - 2), t, .5); },
    pick: t => kit().play(note(wander()), t, .38),
    toggleOn: t => tune(t, [0, 2], .06, .5),
    toggleOff: t => tune(t, [2, 0], .06, .4),
    open: t => { puff(t, .13, .07, 900, .7); kit().play(note(-1), t + .03, .35); },
    close: t => { puff(t, .1, .06, 520, .7); kit().play(note(-3), t + .02, .28); },
    ok: t => tune(t, any([[0, 2, 4], [0, 2, 5], [2, 4, 5], [0, 1, 2, 4]]), .075, .8),
    err: t => tune(t, any([[-2, -5], [-1, -3, -5], [-3, -5]]), .13, .75),
    remove: t => { osc('sine', 240, t, .18, .16, { to: 90 }); puff(t + .02, .12, .12, 500, .8); },
    msg: t => tune(t, any([[4, 6], [3, 5], [4, 5, 7], [5, 7]]), .09, .7),
    sent: t => tune(t, [5], 0, .4),
    online: t => tune(t, [0, 3, 5], .1, .7),
    request: t => tune(t, [2, null, 2, 4], .085, .75),
    invite: t => tune(t, [0, 2, 4, null, 4, 5], .09, .85),
    joined: t => tune(t, [0, 2, 4, 5, 7], .08, .9),
    launch: t => { tune(t, [-5, -3, 0, 2, 5], .085, .9); puff(t, .5, .05, 300, .5, 'lowpass'); },
    done: t => tune(t, any([[4, 5, 7], [2, 4, 7], [5, 6, 7]]), .1, .7),
    paint: t => kit().tap(t, .22),
    thud: (t, force = .5) => { osc('sine', vary(125, .12), t, .13, .22 * force, { to: 52 }); puff(t, .07, .16 * force, 380, .8, 'lowpass'); },
    crack: (t, hard = 0) => { puff(t, .06, .2, vary(hard ? 900 : 2100, .25), .8); puff(t + .035, .05, .13, vary(hard ? 620 : 1500, .25), .9); if (hard) osc('sine', vary(170, .1), t, .08, .1, { to: 80 }); },
    level: (t, value = 0) => kit().play(note(Math.round(value * 8) - 3), t, .35),
    hover: t => { osc('sine', vary(1900, .12), t, .03, .018); },
    menu: t => { puff(t, .07, .05, vary(1400, .1), .8); kit().play(note(wander()), t + .015, .22); },
    bell: t => { for (let i = 0; i < 5; i++) { const f = vary(4300, .06); osc('sine', f, t + i * .045, .16, .028, { wet: .4 }); osc('sine', f * 1.49, t + i * .045, .08, .012); } tune(t + .05, [5, 7], .1, .45); },
    update: t => tune(t, [0, 2, 4, 7, 9], .07, .75),
    ach: (t, frame = 'task') => frame === 'challenge' ? (tune(t, [0, 2, 4, 5, 7, null, 7, 9, 10], .085, .5), puff(t + .6, .4, .04, 6000, 3)) : frame === 'goal' ? tune(t, [2, 4, 7, 9], .09, .45) : tune(t, any([[0, 4, 7], [2, 4, 7], [0, 2, 7]]), .08, .45),
    swish: t => sweep(t, .16, .07, vary(1400, .2), vary(4200, .15), .8),
    shake: t => { for (let i = 0; i < 4; i++) puff(t + i * .03 + Math.random() * .015, .05, .06, vary(2400, .3), 1.2); },
    catch: (t, size = 0) => { osc('sine', 1300 + size * 1400 + Math.random() * 120, t, .05, .02, { wet: .25 }); puff(t, .02, .02, 5000, 2); },
    pack: t => puff(t, .06, .09, vary(900, .25), .9, 'lowpass'),
    throw: t => sweep(t, .22, .12, 500, 2600, 1),
    splat: (t, force = 1) => { puff(t, .14, .22 * force, vary(700, .2), .7, 'lowpass'); puff(t + .01, .09, .12 * force, vary(2200, .25), .9); osc('sine', vary(150, .1), t, .09, .12 * force, { to: 70 }); },
    cluck: t => { for (let i = 0; i < 3; i++) { const f = vary(900, .12); osc('square', f, t + i * .085, .05, .035, { to: f * 1.5 }); } },
    baa: t => { const f = vary(330, .1); osc('sawtooth', f, t, .42, .05, { attack: .03, to: f * .86 }); osc('sine', f * 2, t, .4, .03, { attack: .03 }); for (let i = 0; i < 6; i++) osc('sine', f * 3, t + i * .06, .04, .015); },
    meow: t => { const f = vary(620, .1); osc('triangle', f, t, .16, .07, { attack: .02, to: f * 1.45 }); osc('triangle', f * 1.45, t + .16, .22, .06, { to: f * .9 }); },
    woof: t => { for (let i = 0; i < 2; i++) { const f = vary(260, .08), s = t + i * .2; osc('square', f, s, .09, .05, { attack: .005, to: f * .62 }); puff(s, .07, .05, 700, 1.2, 'bandpass'); } },
    crackle: t => { for (let i = 0; i < 4; i++) puff(t + Math.random() * .25, .02, .03, 2400, 2, 'highpass'); },
    splash: t => { puff(t, .25, .06, 1200, .8, 'lowpass'); puff(t + .05, .18, .04, 2600, 1.4, 'bandpass'); },
    purr: t => { for (let i = 0; i < 9; i++) puff(t + i * .045, .04, .05, 180, .7, 'lowpass'); },
    groan: t => { osc('sawtooth', vary(110, .1), t, .7, .05, { attack: .12, to: 80 }); puff(t, .6, .03, 300, .6, 'lowpass'); },
    hiss: t => { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3800; s.connect(f).connect(voice(t, 1.4, .12, .5, 0)); s.start(t, 0, 1.45); },
    boom: t => { osc('sine', 90, t, .9, .5, { to: 32 }); puff(t, .8, .45, 260, .5, 'lowpass'); puff(t + .02, .35, .2, 1200, .6); },
    rocket: t => sweep(t, .55, .06, 700, 3600, 2),
    pop: t => { puff(t, .3, .2, 500, .5, 'lowpass'); osc('sine', 70, t, .3, .2, { to: 40 }); for (let i = 0; i < 7; i++) puff(t + .15 + Math.random() * .4, .02, .05, vary(5200, .2), 3); },
    thunder: t => { puff(t, 2.2, .35, 140, .4, 'lowpass'); puff(t + .08, .5, .25, 700, .5); osc('sine', 48, t, 1.6, .2, { attack: .1, to: 30 }); },
    star: t => { tune(t, [7, 9, 12], .06, .5); puff(t, .3, .02, 7000, 4); },
    gift: t => { puff(t, .18, .1, 1800, .8); tune(t + .1, [0, 4, 7, 9, 12], .07, .8); },
    poof: t => { puff(t, .25, .14, 900, .5); puff(t + .05, .2, .08, 2600, .6); },
    wave: t => tune(t, [4, 2], .08, .35),
    hop: t => { osc('sine', vary(210, .1), t, .09, .05, { to: 340 }); puff(t, .04, .03, 700, .8, 'lowpass'); },
    clap: t => { puff(t, .035, .16, vary(1500, .12), 1.4); puff(t + .012, .05, .08, vary(2600, .12), 1.1); },
    giggle: t => { const f = vary(640, .12); for (let i = 0; i < 5; i++) osc('triangle', f * (i % 2 ? 1.12 : 1) * (1 - i * .035), t + i * .085, .07, .045, { attack: .01, to: f * .86 }); },
    achoo: t => { osc('triangle', vary(330, .08), t, .24, .04, { attack: .06, to: 520 }); puff(t + .27, .16, .15, vary(2300, .12), .7); osc('triangle', vary(420, .08), t + .27, .13, .06, { to: 190 }); },
    page: t => { sweep(t, .12, .045, 1600, 4200, .9); puff(t + .1, .03, .03, 2600, 1.5); },
    pluck: (t, step = 0) => { const f = note(step) / 4; osc('triangle', f, t, .7, .085, { attack: .003, wet: .2 }); osc('sine', f * 2, t, .35, .03, { attack: .003, wet: .2 }); puff(t, .012, .035, 1800, 2); },
    drip: t => { osc('sine', vary(760, .15), t, .07, .045, { to: 1500, wet: .55 }); osc('sine', vary(1300, .12), t + .05, .05, .018, { to: 2100, wet: .55 }); },
    moo: t => { const f = vary(126, .08); osc('sawtooth', f, t, .72, .04, { attack: .12, to: f * 1.16 }); osc('sine', f * 2, t, .66, .034, { attack: .14, to: f * 2.2 }); puff(t, .5, .014, 400, .7, 'lowpass'); },
    bleat: t => { const f = vary(420, .1); for (let i = 0; i < 6; i++) osc('sawtooth', f * (i % 2 ? 1.07 : 1), t + i * .06, .066, .036, { attack: .008 }); osc('sine', f * 2, t, .34, .016, { attack: .03 }); },
    scream: t => { const f = vary(520, .08); for (let i = 0; i < 11; i++) osc('sawtooth', f * (i % 2 ? 1.05 : .98) * (1 - i * .012), t + i * .065, .08, .036, { attack: .012 }); puff(t, .7, .02, 1900, 1.4); },
    croak: t => { for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) osc('sawtooth', vary(k ? 196 : 148, .04), t + k * .24 + i * .026, .03, .042, { to: k ? 150 : 112 }); },
    buzz: t => { const f = vary(188, .08); osc('sawtooth', f, t, .42, .015, { attack: .1, to: f * 1.2 }); osc('sawtooth', f * 1.03, t, .42, .011, { attack: .1, to: f * 1.17 }); },
    chirp: t => { const n = 2 + Math.floor(Math.random() * 3), f = vary(3000, .14); for (let i = 0; i < n; i++) osc('sine', vary(f, .06), t + i * .088, .06, .026, { to: f * (i % 2 ? .8 : 1.36), wet: .15 }); },
    squawk: t => { for (let i = 0; i < 2; i++) { const f = vary(780, .08), s = t + i * .2; osc('sawtooth', f, s, .16, .026, { attack: .018, to: f * .66 }); puff(s, .13, .026, 1800, 2); } },
    hoot: t => { osc('sine', 392, t, .17, .055, { attack: .04, wet: .3, to: 372 }); osc('sine', 392, t + .26, .36, .055, { attack: .05, wet: .3, to: 346 }); },
    squeak: t => { for (let i = 0; i < 2; i++) { const f = vary(1900, .12); osc('sine', f, t + i * .1, .065, .03, { to: f * 1.4 }); } },
    sniff: t => { for (let i = 0; i < 2; i++) puff(t + i * .13, .07, .035, vary(2500, .1), 1.2); },
    growl: t => { const f = vary(84, .06); for (let i = 0; i < 9; i++) osc('sawtooth', vary(f, .08), t + i * .058, .07, .036); puff(t, .55, .045, 330, .7, 'lowpass'); },
    rattle: t => { for (let i = 0; i < 7; i++) puff(t + i * .045 + Math.random() * .02, .024, .07, vary(2300, .28), 5); },
    slime: t => { puff(t, .1, .07, vary(520, .2), 1.2, 'lowpass'); osc('sine', vary(190, .15), t, .12, .06, { to: 88 }); osc('sine', vary(430, .1), t + .06, .06, .024, { to: 720 }); },
    hum: t => { const f = vary(168, .12); osc('sawtooth', f, t, .15, .022, { attack: .03, to: f * 1.2 }); osc('triangle', f * 1.2, t + .14, .24, .046, { attack: .03, to: f * .84 }); },
    clank: t => { osc('square', vary(420, .08), t, .08, .016, { wet: .3 }); osc('sine', vary(1260, .06), t, .3, .026, { wet: .4 }); puff(t, .05, .09, 1600, 2); },
    ghast: t => { osc('sine', 700, t, .95, .034, { attack: .22, wet: .6, to: 940 }); osc('triangle', 1048, t + .12, .7, .014, { attack: .2, wet: .6, to: 1290 }); },
    spit: t => { puff(t, .04, .11, 3100, .9); sweep(t + .02, .12, .05, 2400, 900, 1); },
    yip: t => { for (let i = 0; i < 2; i++) { const f = vary(700, .08); osc('triangle', f, t + i * .15, .09, .044, { to: f * 1.55 }); } },
    snip: t => { puff(t, .018, .11, vary(3600, .1), 3); puff(t + .075, .018, .09, vary(3100, .1), 3); },
    honk: t => { for (let i = 0; i < 2; i++) { const f = vary(370, .07); osc('square', f, t + i * .19, .13, .02, { attack: .02, to: f * .8 }); osc('sine', f * 2, t + i * .19, .1, .014); } },
    warp: t => { sweep(t, .28, .045, 500, 3200, 3); osc('sine', 920, t, .3, .024, { to: 220, wet: .5 }); },
    warble: t => { for (let i = 0; i < 5; i++) osc('triangle', vary(i % 2 ? 330 : 440, .04), t + i * .075, .085, .03, { attack: .01 }); },
    sneeze: t => { puff(t, .05, .04, 900, .8); puff(t + .12, .14, .13, vary(2700, .12), .7); },
    blip: t => { const f = vary(620, .15); osc('sine', f, t, .07, .06, { to: f * 2.2 }); },
  };
  let lastAt = 0, lastHover = 0;
  function play(name, arg) {
    const taped = window.osySamples, key = typeof arg === 'string' && taped?.MAP[name + ':' + arg] ? name + ':' + arg : options.kit === 'minecraft' && taped?.MAP['ui:' + name] ? 'ui:' + name : name;
    if (!options.on || !options.volume || (!SOUNDS[name] && !taped?.MAP[key]) || !start()) return;
    const now = performance.now();
    if (now - lastAt < 22 && (name === 'click' || name === 'paint')) return;
    if (name === 'hover') {
      if (!options.hover || now - lastHover < 45 || ctx.state !== 'running') return;
      lastHover = now;
    } else lastAt = now;
    out.gain.value = .6 * (options.volume / 100) ** 1.4;
    try { if (!taped?.play(ctx, out, key, typeof arg === 'number' && ['splat', 'fall'].includes(name) ? Math.max(.3, Math.min(1, arg)) : 1)) SOUNDS[name]?.(ctx.currentTime + .006, arg); } catch {}
  }
  window.osySound = { play, KITS, set(next) { options = { ...options, ...next }; } };
})();
