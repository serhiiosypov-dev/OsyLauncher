// Звуки лаунчера. Записей нет: каждый звук складывается на лету из «инструментов»,
// поэтому можно менять набор целиком, а повторные нажатия не звучат одинаково.
(() => {
  // Пентатоника до мажор: любые ноты подряд звучат согласованно.
  const SCALE = [0, 2, 4, 7, 9];
  const note = step => 523.25 * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);
  const vary = (value, amount) => value * (1 + (Math.random() * 2 - 1) * amount);
  let ctx = null, out = null, room = null, noise = null, lastStep = 0, options = { on: true, volume: 60, kit: 'wood' };

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new AudioContext();
      out = ctx.createGain();
      const soft = ctx.createDynamicsCompressor(); soft.threshold.value = -16; soft.ratio.value = 4;
      out.connect(soft).connect(ctx.destination);
      // короткое эхо небольшой комнаты
      const length = Math.floor(ctx.sampleRate * .9), buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const data = buffer.getChannelData(c); for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.4; }
      const verb = ctx.createConvolver(); verb.buffer = buffer;
      const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3400;
      room = ctx.createGain(); room.connect(verb).connect(tone).connect(out);
      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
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

  // Набор задаёт, как звучит одна нота и одно касание.
  const KITS = {
    wood: { name: 'Дерево', // маримба и деревянная кнопка
      play(f, t, v = 1) { osc('sine', f, t, .5, .2 * v, { wet: .16 }); osc('sine', f * 3.93, t, .11, .05 * v); puff(t, .02, .05 * v, 1800); },
      tap(t, v = 1) { puff(t, .035, .3 * v, vary(1150, .16), 2.4); osc('sine', vary(310, .08), t, .06, .12 * v, { to: 190 }); } },
    crystal: { name: 'Аметист', // стеклянные колокольчики
      play(f, t, v = 1) { osc('sine', f * 2, t, 1.1, .1 * v, { wet: .5 }); osc('sine', f * 5.4, t, .5, .03 * v, { wet: .5 }); osc('sine', f * 8.9, t, .22, .012 * v, { wet: .4 }); },
      tap(t, v = 1) { const f = vary(2350, .12); osc('sine', f, t, .16, .06 * v, { wet: .35 }); osc('sine', f * 1.51, t, .09, .025 * v, { wet: .35 }); } },
    soft: { name: 'Шерсть', // тихие приглушённые касания
      play(f, t, v = 1) { osc('triangle', f / 2, t, .6, .16 * v, { attack: .022, wet: .28 }); osc('sine', f, t, .42, .05 * v, { attack: .03, wet: .28 }); },
      tap(t, v = 1) { puff(t, .06, .22 * v, vary(420, .15), .9, 'lowpass'); osc('sine', vary(170, .08), t, .07, .13 * v, { attack: .008 }); } },
    blocks: { name: 'Нотный блок', // короткие щипки из самой игры
      play(f, t, v = 1) { osc('triangle', f, t, .34, .17 * v, { wet: .12 }); osc('square', f, t, .07, .022 * v); },
      tap(t, v = 1) { osc('square', vary(620, .07), t, .028, .05 * v); puff(t, .03, .12 * v, 900, 1.4); } },
  };
  const kit = () => KITS[options.kit] || KITS.wood;
  const tune = (t, steps, gap = .07, v = 1) => steps.forEach((step, i) => step !== null && kit().play(note(step), t + i * gap, v));
  // Случайная нота рядом с прошлой: серия нажатий складывается в мелодию, а не в дробь.
  const wander = () => { lastStep = Math.max(-3, Math.min(4, lastStep + [-2, -1, 1, 2][Math.floor(Math.random() * 4)])); return lastStep; };

  const SOUNDS = {
    click: t => kit().tap(t, vary(1, .15)),
    primary: t => { kit().tap(t); kit().play(note(wander()), t + .012, .5); },
    tab: (t, index = 0) => { kit().tap(t, .6); kit().play(note(index - 2), t, .5); },
    pick: t => kit().play(note(wander()), t, .38),
    toggleOn: t => tune(t, [0, 2], .06, .5),
    toggleOff: t => tune(t, [2, 0], .06, .4),
    open: t => { puff(t, .13, .07, 900, .7); kit().play(note(-1), t + .03, .35); },
    close: t => { puff(t, .1, .06, 520, .7); kit().play(note(-3), t + .02, .28); },
    ok: t => tune(t, [0, 2, 4], .075, .8),
    err: t => tune(t, [-2, -5], .13, .75),
    remove: t => { osc('sine', 240, t, .18, .16, { to: 90 }); puff(t + .02, .12, .12, 500, .8); },
    msg: t => tune(t, [4, 6], .09, .7),
    sent: t => tune(t, [5], 0, .4),
    online: t => tune(t, [0, 3, 5], .1, .7),
    request: t => tune(t, [2, null, 2, 4], .085, .75),
    invite: t => tune(t, [0, 2, 4, null, 4, 5], .09, .85),
    joined: t => tune(t, [0, 2, 4, 5, 7], .08, .9),
    launch: t => { tune(t, [-5, -3, 0, 2, 5], .085, .9); puff(t, .5, .05, 300, .5, 'lowpass'); },
    done: t => tune(t, [4, 5, 7], .1, .7),
    paint: t => kit().tap(t, .22),
    thud: (t, force = .5) => { osc('sine', vary(125, .12), t, .13, .22 * force, { to: 52 }); puff(t, .07, .16 * force, 380, .8, 'lowpass'); },
    crack: (t, hard = 0) => { puff(t, .06, .2, vary(hard ? 900 : 2100, .25), .8); puff(t + .035, .05, .13, vary(hard ? 620 : 1500, .25), .9); if (hard) osc('sine', vary(170, .1), t, .08, .1, { to: 80 }); },
    level: (t, value = 0) => kit().play(note(Math.round(value * 8) - 3), t, .35),
  };
  let lastAt = 0;
  function play(name, arg) {
    if (!options.on || !options.volume || !SOUNDS[name] || !start()) return;
    const now = performance.now();
    if (now - lastAt < 22 && (name === 'click' || name === 'paint')) return;
    lastAt = now;
    out.gain.value = (options.volume / 100) ** 1.4;
    try { SOUNDS[name](ctx.currentTime + .006, arg); } catch {}
  }
  window.osySound = { play, KITS, set(next) { options = { ...options, ...next }; } };
})();
