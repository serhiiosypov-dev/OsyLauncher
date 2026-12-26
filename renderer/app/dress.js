const OUTFIT = window.osyOutfit, DRESS_KEY = 'osy-wardrobe', DRESS_MODE = 'osy-skin-mode';
const DRESS_TABS = [['face', 'Лицо'], ['hair', 'Волосы'], ['hat', 'Шляпы'], ['glasses', 'Очки'], ['top', 'Верх'], ['bottom', 'Низ'], ['shoes', 'Обувь'], ['extra', 'Вещи'], ['cape', 'Плащи']];
const DRESS_INK = ['#ffffff', '#b9bcc4', '#6d7078', '#26262c', '#7a4e2c', '#c9a06a', '#d8403a', '#e8803a', '#f2c83f', '#6fae3f', '#2f8f83', '#4aa0e0', '#33507f', '#8052c8', '#e585b4', '#8a1f34'];
const FACE_KEYS = ['kind', 'mood', 'variant', 'eye', 'eyes', 'blush'];
let dressTab = 'face', dress = { base: null, look: {}, touch: new Map(), baked: null, owner: [], info: null }, dressTurn = 0;

const pixelsOf = canvas => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, 64, 64).data;
function canvasOf(data) { const c = document.createElement('canvas'); c.osyRaw = true; c.width = c.height = 64; c.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(new Uint8ClampedArray(data), 64, 64), 0, 0); return c; }
const dressHash = data => { let h = 2166136261; for (let i = 0; i < data.length; i++) h = Math.imul(h ^ data[i], 16777619); return (h >>> 0).toString(36); };
const isSlim = () => $('#variant').value === 'slim';
const infoOf = base => window.osyMini.about(canvasOf(base), isSlim());
const sameDot = (a, b, i) => a[i + 3] === b[i + 3] && (!a[i + 3] || (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]));

const dressSaved = () => { try { return JSON.parse(localStorage.getItem(DRESS_KEY)) || []; } catch { return []; } };
function dressKeep() {
  const worn = Object.values(dress.look).some(Boolean), key = dressHash(dress.baked), list = dressSaved().filter(s => s.key !== key);
  if (worn) list.unshift({ key, base: canvasOf(dress.base).toDataURL('image/png'), look: dress.look, touch: [...dress.touch] });
  try { localStorage.setItem(DRESS_KEY, JSON.stringify(list.slice(0, 24))); } catch {}
}
let adopting = 0;
async function dressAdopt() {
  const turn = ++adopting, now = new Uint8ClampedArray(pixelsOf(cv)), saved = dressSaved().find(s => s.key === dressHash(now)), meta = OUTFIT.readMeta(now);
  let base = now, look = {}, touch = new Map();
  if (saved) { const img = await window.osySkin.load(saved.base).catch(() => null); if (turn !== adopting) return; if (img) { const c = document.createElement('canvas'); c.osyRaw = true; c.width = c.height = 64; c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0); base = new Uint8ClampedArray(pixelsOf(c)); look = saved.look; touch = new Map(saved.touch); } }
  else if (meta) { if (meta.faced) Object.assign(look, { kind: meta.kind, mood: meta.mood, variant: meta.variant, eye: meta.eye, eyes: meta.eyes, blush: meta.blush }); if (meta.cape) look.cape = [meta.cape, ...meta.capeC]; }
  const info = infoOf(base); dress = { base, look, touch, baked: now, owner: OUTFIT.bake(base, look, info, isSlim()).owner, info };
  if (!$('#dress').hidden) dressDraw(); dressCape();
}
function dressAbsorb() {
  const now = pixelsOf(cv); if (!dress.baked) return;
  let base = null; const touch = new Map(dress.touch);
  for (let k = 0; k < 4096; k++) { const i = k * 4; if (sameDot(now, dress.baked, i)) continue; const dot = [...now.slice(i, i + 4)]; if (dress.owner[k]) touch.set(k, [dress.owner[k], ...dot]); else { base ||= new Uint8ClampedArray(dress.base); base.set(dot, i); } }
  dress = { ...dress, touch, baked: new Uint8ClampedArray(now), ...(base ? { base, info: infoOf(base) } : {}) };
}
function dressApply(change) {
  dressAbsorb(); snap();
  const look = { ...dress.look, ...change }; for (const key of Object.keys(look)) if (!look[key]) delete look[key];
  const slots = Object.keys(change).map(k => FACE_KEYS.includes(k) ? 'face' : k), touch = new Map([...dress.touch].filter(([, [slot]]) => !slots.includes(slot)));
  const { data, owner } = OUTFIT.bake(dress.base, look, dress.info, isSlim());
  for (const [k, [slot, ...dot]] of touch) if (owner[k] === slot) data.set(dot, k * 4); else touch.delete(k);
  cx.putImageData(new ImageData(data, 64, 64), 0, 0);
  dress = { ...dress, look, touch, owner, baked: new Uint8ClampedArray(data) };
  preview(); dressKeep(); dressCape(); dressDraw(); cutie.react(slots[0]);
}
function dressCape() { const cape = dress.look.cape; skinFigure?.cape(cape ? OUTFIT.capeCanvas(...cape) : null); }

const cutie = (() => {
  const box = $('#dressCute'), canvas = box.querySelector('canvas'), toggle = $('#figureCute'), A = window.osyArt, M = window.osyMini, ACTS = window.osyActs.ACTS, W = 78, H = 88, fx = A.sparks(140), TRICKS = ['wave', 'laugh', 'dance', 'kiss', 'clap', 'flip', 'hero', 'juggle', 'gum', 'photo', 'balloon', 'jacks', 'snack'];
  const AURA = { love: 'heart', happy: 'star', laugh: 'note', sad: 'drop', cry: 'drop', sob: 'drop', sleepy: 'zed', sleep: 'zed', star: 'star', sparkle: 'star', hype: 'star', uwu: 'heart', kiss: 'heart', shy: 'heart', relief: 'heart', whistle: 'note', drool: 'star', angry: 'puff', proud: 'star' };
  let seen = null, skin = null, on = null, raf = 0, act = null, last = 0, hop = 0, aura = 0, gaze = [0, 0], bubble = null; const me = { x: W / 2, y: H - 12, dir: 1, bounce: { kick() {} }, tilt: { kick() {} } };
  const stage = { MOODS: M.MOODS, fx, say(f, name, ms = 1500, kind = 'say') { bubble = { name, t0: performance.now(), ms, kind }; }, sound: (n, a) => window.osySound?.play(n, a), event() {}, gift() {}, splash() {}, throwSnow() {}, toss() {}, get: () => null, night: () => false, ground: () => me.y, colors: () => ['#8a8a94'], mouth: f => [f.x + 6, f.y - 18], hand: f => [f.x + 12, f.y - 8] };
  const visible = () => !$('#skin').hidden && !$('#dress').hidden && (on ?? dressTab === 'face');
  function show() { const v = visible(); box.hidden = !v; $('#skinModel').classList.toggle('covered', v); toggle.setAttribute('aria-pressed', String(v)); toggle.hidden = $('#dress').hidden; if (v && !raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function perform(kind) { const a = ACTS[kind]; act = { kind, t0: performance.now(), until: performance.now() + Math.min(5200, a.ms[0]), was: -1, seed: 5 }; if (raf === 0) show(); }
  function react(slot) { hop = performance.now(); if (slot !== 'face') { fx.burst(me.x, me.y - 26, ['#ffd84a', '#ff8fb8', '#8fd8ff', '#b8f08a'], 16, 60, .8, 30); if (Math.random() < .5) perform(['hero', 'wave', 'clap'][Math.floor(Math.random() * 3)]); } else act = null; }
  const limb = () => ({ r: 0, x: 0, y: 0 });
  function frame(now) {
    raf = 0; if (!visible() || !box.isConnected) { box.hidden = true; $('#skinModel').classList.remove('covered'); return; } raf = requestAnimationFrame(frame); if (now - last < 30) return; const dt = last ? Math.min(.06, (now - last) / 1000) : .03; last = now;
    const b = box.getBoundingClientRect(), S = Math.max(1, Math.min(b.width / W, b.height / H)); if (canvas.osyW !== W || Math.abs((canvas.osyS || 0) - S) > .01) { window.osyFine.stage(canvas, W, H, S); canvas.osyS = S; window.osyFine.pin(canvas); } const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height);
    const T = now / 1000, breath = Math.sin(T * 2.3), jump = Math.max(0, 1 - (now - hop) / 420), p = { dir: 1, turn: 2 + Math.round(gaze[0] * 2), up: jump ? Math.sin((1 - jump) * Math.PI) * 9 : 0, lean: Math.sin(T * .9) * .025, crouch: 0, sx: 1, sy: 1 + breath * .015, shake: 0, spin: 0, lie: 0, sit: 0, duck: 0, face: null, head: limb(), chest: limb(), armN: { r: .06 + breath * .05, x: 0, y: 0 }, armF: { r: -.05 - breath * .05, x: 0, y: 0 }, legN: limb(), legF: limb() }; p.head.y = -.5 - breath * .6; p.head.r = Math.sin(T * .7) * .05;
    if (act && now > act.until) act = null; if (seen !== dress.baked) { seen = dress.baked; skin = canvasOf(seen); } const model = M.model(skin, isSlim()), mood = OUTFIT.MOODS[dress.look.mood || 0]?.id; if (act) { const k = (now - act.t0) / 1000; p.face = {}; p.turn = 4; ACTS[act.kind].run(me, act, k, p, stage); act.was = k; }
    const own = p.face && (p.face.eyes || p.face.mouth); p.face = { ...(own ? p.face : {}), gx: p.face?.gx ?? gaze[0], gy: p.face?.gy ?? gaze[1] }; if (!own && A.blink(now, 7)) p.face.shut = 1;
    if (!act && mood && AURA[mood] && now > aura) { aura = now + 900 + Math.random() * 700; const kind = AURA[mood], side = Math.random() < .5 ? -1 : 1; fx.one(kind, me.x + side * (15 + Math.random() * 6), me.y - (kind === 'drop' ? 22 : 34 + Math.random() * 8), kind === 'drop' ? { vx: side * 10, vy: -14, grav: 120, sway: undefined, life: .9 } : { life: 1.4, big: Math.random() < .5 }); }
    A.shadow(g, me.x, me.y, 24, p.up); M.draw(g, model, me.x, me.y, p); fx.step(dt); fx.draw(g); if (bubble) { const k = (now - bubble.t0) / bubble.ms; if (k > 1) bubble = null; else A.bubble(g, me.x + 8, me.y - 47, bubble.name, { k: Math.min(1, k * 8, (1 - k) * 8), kind: bubble.kind }); }
  }
  toggle.onclick = () => { on = !visible(); show(); window.osySound?.play('pick'); };
  box.onclick = () => perform(TRICKS[Math.floor(Math.random() * TRICKS.length)]);
  $('#skin3d').addEventListener('pointermove', e => { const b = box.getBoundingClientRect(); if (b.width) gaze = [Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / (b.width / 3))), Math.max(-1, Math.min(1, (e.clientY - b.top - b.height * .55) / (b.height / 3)))]; }, { passive: true }); $('#skin3d').addEventListener('pointerleave', () => { gaze = [0, 0]; });
  new MutationObserver(show).observe($('#skin'), { attributes: true, attributeFilter: ['hidden'] });
  return { show, react, perform, state: () => ({ on: visible(), act: act?.kind || '' }) };
})();

const FLAT = { front: [[8, 8, 8, 8, 4, 0], [20, 20, 8, 12, 4, 8], [44, 20, 4, 12, 0, 8], [36, 52, 4, 12, 12, 8], [4, 20, 4, 12, 4, 20], [20, 52, 4, 12, 8, 20], [40, 8, 8, 8, 4, 0], [20, 36, 8, 12, 4, 8], [44, 36, 4, 12, 0, 8], [52, 52, 4, 12, 12, 8], [4, 36, 4, 12, 4, 20], [4, 52, 4, 12, 8, 20]], back: [[24, 8, 8, 8, 4, 0], [32, 20, 8, 12, 4, 8], [52, 20, 4, 12, 12, 8], [44, 52, 4, 12, 0, 8], [12, 20, 4, 12, 8, 20], [28, 52, 4, 12, 4, 20], [56, 8, 8, 8, 4, 0], [32, 36, 8, 12, 4, 8], [52, 36, 4, 12, 12, 8], [60, 52, 4, 12, 0, 8], [12, 36, 4, 12, 8, 20], [12, 52, 4, 12, 4, 20]] };
function dressThumb(canvas, slot, change) {
  if (slot === 'cape') { canvas.width = 10; canvas.height = 16; canvas.osyRaw = true; canvas.getContext('2d').drawImage(OUTFIT.capeCanvas(...change.cape), 1, 1, 10, 16, 0, 0, 10, 16); return; }
  const skin = canvasOf(OUTFIT.bake(dress.base, { ...dress.look, ...change }, dress.info, isSlim()).data);
  if (['top', 'bottom', 'shoes', 'extra'].includes(slot)) {
    canvas.width = 16; canvas.height = 24; canvas.osyRaw = true; const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false;
    for (const [x, y, w, h, dx, dy] of FLAT[OUTFIT.SLOTS.extra[change.extra?.[0] - 1]?.id === 'backpack' ? 'back' : 'front']) g.drawImage(skin, x, y, w, h, dx, dy - 8, w, h); return;
  }
  const g = canvas.osyD ? canvas.getContext('2d') : window.osyFine.stage(canvas, 42, 46, 2) || canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height);
  window.osyMini.draw(g, window.osyMini.model(skin, isSlim()), 21, 55, { dir: 1, face: {} });
}
let dressStale = true;
function dressDraw() {
  if ($('#skin').hidden) { dressStale = true; return; } dressStale = false;
  const turn = ++dressTurn, look = dress.look, tr = window.osyT, jobs = [], list = $('#dressList'), top = list.scrollTop, faced = dressTab === 'face';
  document.querySelectorAll('#dressTabs button').forEach(b => { b.classList.toggle('on', b.dataset.dress === dressTab); b.classList.toggle('worn', b.dataset.dress === 'face' ? FACE_KEYS.some(k => look[k]) : !!look[b.dataset.dress]); });
  const card = (name, on, change) => { jobs.push([dressTab, change]); return `<button class="dress-item${on ? ' on' : ''}" data-n="${jobs.length - 1}" aria-pressed="${!!on}"><canvas aria-hidden="true"></canvas><span>${esc(tr(name))}</span></button>`; };
  const group = (title, body) => `<h3>${esc(tr(title))}</h3><div class="dress-grid">${body}</div>`;
  if (faced) {
    const kind = look.kind || dress.info?.kind || 1;
    list.innerHTML = group('Эмоция', OUTFIT.MOODS.map((m, i) => card(m.name, (look.mood || 0) === i, { mood: i })).join(''))
      + group('Глаза', OUTFIT.EYES.map((m, i) => card(m.name, (look.eyes || 0) === i, { eyes: i })).join(''))
      + group('Щёчки', OUTFIT.BLUSH.map((m, i) => card(m.name, (look.blush || 0) === i, { blush: i })).join(''))
      + group('Мордочка', OUTFIT.KINDS.map((k, i) => card(k.name, (look.kind || 0) === i, { kind: i })).join(''))
      + (kind > 1 ? group('Узор', OUTFIT.VARIANTS.map((v, i) => card(v, (look.variant || 0) === i, { variant: i })).join('')) : '');
  } else list.innerHTML = `<div class="dress-grid"><button class="dress-item none${look[dressTab] ? '' : ' on'}" data-n="-1" aria-pressed="${!look[dressTab]}"><i aria-hidden="true"></i><span>${esc(tr('Как на скине'))}</span></button>${OUTFIT.SLOTS[dressTab].map((item, i) => card(item.name, look[dressTab]?.[0] === i + 1, { [dressTab]: look[dressTab]?.[0] === i + 1 ? look[dressTab] : [i + 1, ...item.c] })).join('')}</div>`;
  list.osyJobs = jobs; list.scrollTop = top; dressInks();
  const canvases = [...list.querySelectorAll('.dress-item canvas')]; let n = 0;
  const next = () => { if (turn !== dressTurn) return; const until = performance.now() + 9; while (n < jobs.length && performance.now() < until) { dressThumb(canvases[n], ...jobs[n]); n++; } if (n < jobs.length) requestAnimationFrame(next); }; next();
}
function dressInks() {
  const box = $('#dressInks'), look = dress.look, tr = window.osyT, pick = look[dressTab], rows = dressTab === 'face' ? [['eye', 'Глаза', look.eye || dress.info?.eye || '']] : pick ? [[1, 'Основной', pick[1]], [2, 'Второй', pick[2]]].filter(r => r[2]) : [];
  box.hidden = !rows.length;
  box.innerHTML = rows.map(([n, name, now]) => `<div class="ink-row" data-ink="${n}"><span>${esc(tr(name))}</span><div class="swatches">${DRESS_INK.map(c => `<button data-color="${c}" class="${c === now ? 'on' : ''}" title="${c}" aria-label="${c}"></button>`).join('')}</div><input type="color" value="${/^#[0-9a-f]{6}$/.test(now) ? now : '#4aa0e0'}" aria-label="${esc(tr('Выбрать цвет'))}" title="${esc(tr('Выбрать цвет'))}"></div>`).join('');
  for (const b of box.querySelectorAll('[data-color]')) b.style.backgroundColor = b.dataset.color;
}
function dressInk(row, color) { if (row === 'eye') return dressApply({ eye: color }); const now = [...dress.look[dressTab]]; now[row] = color; dressApply({ [dressTab]: now }); }
function dressRandom() {
  const any = n => Math.floor(Math.random() * n), ink = () => DRESS_INK[any(DRESS_INK.length)], put = (slot, chance) => { const list = OUTFIT.SLOTS[slot], i = any(list.length); return Math.random() < chance ? [i + 1, ...(Math.random() < .5 ? list[i].c : [ink(), ink()])] : null; };
  dressApply({ top: put('top', 1), bottom: put('bottom', 1), shoes: put('shoes', .9), hat: put('hat', .6), glasses: put('glasses', .3), extra: put('extra', .3), cape: put('cape', .45), mood: 1 + any(OUTFIT.MOODS.length - 1), eyes: Math.random() < .7 ? 1 + any(OUTFIT.EYES.length - 1) : 0, blush: Math.random() < .6 ? 1 + any(OUTFIT.BLUSH.length - 1) : 0 });
}
function skinMode(mode) {
  const on = mode === 'dress'; document.querySelector('.skin-grid').dataset.mode = on ? 'dress' : 'draw'; localStorage.setItem(DRESS_MODE, on ? 'dress' : 'draw');
  document.querySelectorAll('#skinMode button').forEach(b => { b.classList.toggle('on', b.dataset.mode === (on ? 'dress' : 'draw')); b.setAttribute('aria-pressed', b.classList.contains('on')); });
  for (const id of ['dress', 'dressTabs', 'dressRandom', 'dressStrip']) $('#' + id).hidden = !on;
  if (on) { dressAbsorb(); dressDraw(); } skinFigure?.draw(); cutie.show();
}

$('#dressTabs').innerHTML = DRESS_TABS.map(([id, name]) => `<button data-dress="${id}">${name}</button>`).join('');
$('#dressTabs').onclick = e => { const id = e.target.closest('[data-dress]')?.dataset.dress; if (id) { dressTab = id; $('#dressList').scrollTop = 0; dressDraw(); cutie.show(); } };
$('#dressList').onclick = e => {
  const n = e.target.closest('[data-n]')?.dataset.n; if (n === undefined) return;
  if (n === '-1') return dressApply({ [dressTab]: null });
  const [slot, change] = $('#dressList').osyJobs[n]; dressApply(slot !== 'face' && dress.look[slot]?.[0] === change[slot][0] ? { [slot]: null } : change);
};
$('#dressInks').onclick = e => { const b = e.target.closest('[data-color]'); if (b) { const row = b.closest('[data-ink]').dataset.ink; dressInk(row === 'eye' ? row : +row, b.dataset.color); } };
$('#dressInks').onchange = e => { if (e.target.type === 'color') { const row = e.target.closest('[data-ink]').dataset.ink; dressInk(row === 'eye' ? row : +row, e.target.value); } };
$('#dressRandom').onclick = dressRandom;
$('#dressStrip').onclick = () => dressApply(Object.fromEntries([...FACE_KEYS, ...Object.keys(OUTFIT.SLOTS)].map(k => [k, null])));
$('#skinMode').onclick = e => { const mode = e.target.closest('[data-mode]')?.dataset.mode; if (mode) skinMode(mode); };
$('#variant').addEventListener('change', () => { if (dress.base) { const keep = undo.length; dressApply({}); undo.length = Math.min(undo.length, keep); syncUndo(); } });
window.addEventListener('osy-language-change', () => { if (!$('#dress').hidden) dressDraw(); });
window.osyDress = { state: () => dress, restore(next) { if (next) { dress = next; dressCape(); if (!$('#dress').hidden) dressDraw(); } }, adopt: dressAdopt, on: () => !$('#dress').hidden };
new MutationObserver(() => { if (dressStale && !$('#skin').hidden && !$('#dress').hidden) dressDraw(); }).observe($('#skin'), { attributes: true, attributeFilter: ['hidden'] });
dressAdopt(); skinMode(localStorage.getItem(DRESS_MODE) === 'draw' ? 'draw' : 'dress');
