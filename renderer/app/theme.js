const $ = s => document.querySelector(s);
const api = window.osy;
const state = { profiles: [], versions: [], sel: localStorage.getItem('sel'), lastProfileId: null, onboardingComplete: true, onboardingShown: false };
let startupTimer;

const splashWanted = (() => { try { return JSON.parse(localStorage.getItem('osy-prefs'))?.splash !== false; } catch { return true; } })();
const SPLASH_TIPS = [
  'Нажмите на небо на главной — взлетит салют.',
  'При каждом запуске ваш человечек занят новым делом: костёр, рыбалка, ёлка или раздумья.',
  'Под ёлкой на главной каждый день ждёт подарок.',
  'В «Копать и строить» по ночам приходят мобы. Запаситесь факелами и едой.',
  'Нажмите на солнце или луну, чтобы сменить погоду.',
  'Друзья в сети приходят к вам в гости на главную.',
  'Два быстрых клика по человечку — и он станцует.',
  'Ночью ловите падающие звёзды — за десять дадут значок.',
  'Зайти в мир друга можно одной кнопкой: сборку лаунчер поставит сам.',
  'Собака во дворе ходит за вашим человечком по пятам.',
  'Нажмите на ёлку во дворе — с веток посыплется снег.',
  'Днём во двор прилетают пчёлы и бабочки.',
  'После дождя над двором бывает радуга.',
  'Пощекочите человечка — он рассмеётся. Главное — вовремя остановиться.',
  'Человечка можно схватить за голову, руку или ногу и бросить.',
];
let splashFolk = null;
(() => {
  const splash = $('#startupSplash'); if (!splash) return;
  if (!splashWanted) { splash.querySelector('.splash-mid').hidden = true; return; }
  $('#splashTip').textContent = window.osyT(SPLASH_TIPS[Math.floor(Math.random() * SPLASH_TIPS.length)]);
  try { const back = $('#splashLand'), land = window.osyScene.view(back, { id: 'osy-splash', biome: ['plains', 'cherry', 'taiga', 'snow'][new Date().getDate() % 4], scale: 3 }); if (land) { back.classList.add('on'); splashFolk = splashActors(land, land.w, land.h); } } catch {}
})();
async function splashActors(land, w, h) {
  const canvas = $('#splashFolk'), g = window.osyFine.stage(canvas, w, h, 3), { osyMini: mini, osyArt: art, osyCritterArt: beasts, osySkin: skins } = window, still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let look = null; try { look = JSON.parse(localStorage.getItem('osy-splash-look')); } catch {}
  const img = await skins.load(look?.skin || skins.starter('Osy')).catch(() => skins.load(skins.starter('Osy'))), model = mini.model(img, !!look?.slim), [crowd, c] = window.osyFine.sheet(w, h);
  const wave = (T, hz, shift = 0) => Math.sin((T * hz + shift) * Math.PI * 2), limb = (r, x = 0, y = 0, over = 0) => ({ r, x, y, over }), bounce = art.spring(0, 210, 13), level = {};
  let last = 0, landed = false;
  const feet = (who, x, dt) => { const y = land.groundAt(art.clamp(Math.round(x), 0, w - 1)); return level[who] = (level[who] ?? y) + (y - (level[who] ?? y)) * Math.min(1, dt * 20); };
  return start => function frame(now) {
    if (!canvas.isConnected) return;
    const T = still ? 1.2 : (now - start) / 1000, dt = art.clamp(T - last, 0, .05), RUN = .62, goal = Math.round(w * .27); last = T;
    const path = (t, to) => ({ k: art.clamp(t / RUN, 0, 1), x: -24 + (to + 24) * (1 - (1 - art.clamp(t / RUN, 0, 1)) ** 1.35) });
    const me = path(T, goal), n = me.k * 5, side = Math.floor(n) % 2 ? -1 : 1, hop = Math.sin(n % 1 * Math.PI), swing = Math.cos(n % 1 * Math.PI) * side, there = me.k >= 1; if (there && !landed) { landed = true; bounce.v = -5; } bounce.step(dt);
    const hi = art.ease(art.clamp((T - RUN - .08) / .16, 0, 1)), up = there ? Math.max(0, Math.sin((T - RUN) / .34 * Math.PI)) * (T - RUN < .34 ? 9 : 0) : hop * 6;
    const pose = there ? { up, sy: 1 + bounce.x * .5, sx: 1 - bounce.x * .35, turn: 2, face: mini.MOODS.joy, head: limb(wave(T, 1.6) * .06), armN: limb((2.4 + wave(T, 3.2) * .34) * hi, -3 * hi, 0, hi > .3), armF: limb(-.1) }
      : { up, sy: .95 + hop * .1, lean: .16, turn: 4, face: mini.MOODS.happy, head: limb(side * hop * .05), legN: limb(swing * 1.05), legF: limb(-swing * 1.05), armN: limb(-swing * 1.4), armF: limb(swing * 1.4) };
    const pup = path(T - .16, goal - 32), sat = pup.k >= 1, trot = Math.sin(pup.k * 7 % 1 * Math.PI), beat = wave(T, 3);
    const dogY = feet('dog', pup.x, dt), myY = feet('me', me.x, dt); c.clearRect(0, 0, w, h);
    art.shadow(c, pup.x, dogY, 20, sat ? 0 : trot * 5); art.shadow(c, me.x, myY, 20, up);
    beasts.show(c, { kind: 'dog', v: 0, dir: 1, pose: sat ? 'sit' : 'stand', mood: 'happy', look: 0, mouth: 1, swing: sat ? 0 : Math.cos(pup.k * 7 * Math.PI) * 1.2, thin: 1, shine: [], q: { tilt: 0, hx: 0, hy: sat ? 0 : -trot, hr: sat ? wave(T, .8) * .08 : 0, ear: sat ? 0 : -trot * .4, lag: 0, tail: beat * .5, arm: 0, arm2: 0, wing: 0, sy: 1 } }, pup.x, dogY - (sat ? 0 : trot * 5), now);
    mini.draw(c, model, me.x, myY, { dir: 1, ...pose });
    art.dusk(c, land.sky); g.clearRect(0, 0, w, h); g.drawImage(crowd, 0, 0);
    if (!still) requestAnimationFrame(frame);
  };
}
function finishStartup() {
  if (startupTimer) return;
  const splash = $('#startupSplash');
  if (!splash) return;
  document.documentElement.classList.add('launcher-visible');
  splashFolk?.then(run => { const now = performance.now(); run(now)(now); }).catch(() => {});
  const motionReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const wait = !splashWanted ? 0 : Math.max(motionReduced ? 400 : 300, 1900 - performance.now());
  startupTimer = setTimeout(() => {
    splash.classList.add('leaving');
    setTimeout(() => splash.remove(), 360);
  }, wait);
}
window.osyStartSplash = finishStartup;
setTimeout(finishStartup, 2500);

const THEME_KEY = 'osy-theme-v5';
const DEFAULT_THEME = { mode: 'dark', autoAccent: true, accent: '#86b84f', bgColor: '#2b2d31', textColor: '#eceae4', wallpaper: '', wallpaperName: '', scale: 100, preset: 'deepslate', font: 'minecraft' };
const FONTS = ['minecraft', 'pixel', 'arcade', 'modern', 'classic'];
const THEME_PRESETS = {
  deepslate: { mode: 'dark', bgColor: '#2b2d31', textColor: '#eceae4' },
  lapis: { mode: 'dark', bgColor: '#1f2d4d', textColor: '#e8ecf6' },
  darkoak: { mode: 'dark', bgColor: '#33271c', textColor: '#f1e7da' },
  prismarine: { mode: 'dark', bgColor: '#1f3b3a', textColor: '#e3f0ec' },
  amethyst: { mode: 'dark', bgColor: '#34284a', textColor: '#efe8f6' },
  calcite: { mode: 'light', bgColor: '#dfe0de', textColor: '#25272a' },
  sandstone: { mode: 'light', bgColor: '#e0d3ab', textColor: '#33291a' },
  birch: { mode: 'light', bgColor: '#d8d6c4', textColor: '#2b2a22' },
};
const validColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
const luminance = hex => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
let theme = { ...DEFAULT_THEME };
function applyAccent() {
  const selected = state.profiles.find(p => p.id === state.sel);
  const accent = theme.autoAccent ? window.osyScene.BIOMES[window.osyScene.biomeOf(selected)].accent : theme.accent;
  const root = document.documentElement.style;
  root.setProperty('--acc', accent);
  root.setProperty('--on-acc', luminance(accent) > .2 ? '#15170f' : '#ffffff');
}
function applyTheme(input = {}) {
  const t = theme = { ...DEFAULT_THEME, ...input };
  t.mode = t.mode === 'light' ? 'light' : 'dark';
  t.autoAccent = t.autoAccent !== false;
  t.accent = validColor(t.accent, DEFAULT_THEME.accent);
  t.bgColor = validColor(t.bgColor, DEFAULT_THEME.bgColor);
  t.textColor = validColor(t.textColor, t.mode === 'light' ? '#25272a' : DEFAULT_THEME.textColor);
  t.scale = Math.max(85, Math.min(120, +t.scale || 100));
  if (!FONTS.includes(t.font)) t.font = DEFAULT_THEME.font;
  document.documentElement.dataset.font = t.font;
  document.querySelectorAll('#fontPresets .font-swatch').forEach(b => b.classList.toggle('on', b.dataset.font === t.font));
  const light = t.mode === 'light', root = document.documentElement.style;
  root.setProperty('--base', t.bgColor);
  root.setProperty('--text', t.textColor);
  root.setProperty('--wallpaper-image', t.wallpaper ? `url("${t.wallpaper.replaceAll('"', '%22')}")` : 'none');
  root.colorScheme = t.mode;
  document.documentElement.classList.toggle('light-theme', light);
  $('#themeMode').value = t.mode;
  $('#themeAutoAccent').checked = t.autoAccent;
  $('#themeAccent').disabled = t.autoAccent;
  $('#themeAccent').value = t.accent;
  $('#themeBgColor').value = t.bgColor;
  $('#themeTextColor').value = t.textColor;
  $('#themeScale').value = t.scale;
  $('#themeScaleValue').textContent = t.scale + '%';
  $('#themeImageName').textContent = t.wallpaperName || 'Без изображения';
  $('#themeImageClear').disabled = !t.wallpaper;
  document.querySelectorAll('#themePresets .theme-swatch').forEach(b => b.classList.toggle('on', t.preset === b.dataset.preset));
  document.querySelectorAll('input[type=range]').forEach(fillRange);
  applyAccent();
  showScene();
  return t;
}
(() => {
  const c = document.createElement('canvas'), x = c.getContext('2d'), n = 40, k = 4; c.width = c.height = n * k;
  let seed = 7; const rnd = () => (seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 1 >>> 0) / 4294967296;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = rnd(); if (v < .62) continue; x.fillStyle = v > .81 ? `rgb(255 255 255 / ${(.004 + (v - .81) * .07).toFixed(3)})` : `rgb(0 0 0 / ${(.01 + (v - .62) * .14).toFixed(3)})`; x.fillRect(i * k, j * k, k * (rnd() > .7 ? 2 : 1), k); }
  document.documentElement.style.setProperty('--grain', `url("${c.toDataURL()}")`);
})();
let fadeTimer = 0;
function saveTheme(changes = {}) {
  document.body.classList.add('recolor'); clearTimeout(fadeTimer); fadeTimer = setTimeout(() => document.body.classList.remove('recolor'), 400);
  localStorage.setItem(THEME_KEY, JSON.stringify(applyTheme({ ...theme, ...changes })));
}
let scaleTimer = 0;
async function applyScale() {
  const zoom = await api.invoke('window:zoom', theme.scale / 100).catch(() => 0), now = Math.round(zoom * 100), tight = zoom > 0 && now < theme.scale;
  $('#themeScaleHint').hidden = !tight;
  if (tight) $('#themeScaleHint').textContent = window.osyT('В окне такого размера помещается {{now}}%. Разверните окно, и станет крупнее.', { now });
}
window.addEventListener('resize', () => { clearTimeout(scaleTimer); scaleTimer = setTimeout(applyScale, 120); });
window.addEventListener('osy-language-change', () => applyScale());
const worldViews = {};
let worldAsked = '';
async function loadWorldView(id) {
  worldAsked = id;
  try {
    const view = await api.invoke('world:view', { id, stamp: worldViews[id]?.stamp });
    if (view?.same) return;
    if (view) worldViews[id] = view; else delete worldViews[id];
    if (id === state.sel) showScene();
  } catch {}
}
setInterval(() => { if (state.sel && !document.hidden && !$('#play').hidden) loadWorldView(state.sel); }, 60000);
const scene = window.osyScene.createScene($('#scene'), $('#world'), $('#ground'), healed => { window.osyPlayer.place(healed); window.osyYardPlace?.(healed); }, { zoom: .86 });
function showScene() {
  const p = state.profiles.find(x => x.id === state.sel), biome = window.osyScene.biomeOf(p);
  const game = window.osyGame.current(); if (game && !game.guest && game.id !== (p?.id || 'osy')) window.osyGame.close();
  const view = p && !p.worldOff && !p.coverUrl ? worldViews[p.id] || null : null;
  scene.show({ id: p?.id || 'osy', biome, base: theme.bgColor, cover: p?.coverUrl || '' }, view);
  if (p && worldAsked !== p.id) loadWorldView(p.id);
  $('#worldCover').style.backgroundImage = p?.coverUrl ? `url("${p.coverUrl}")` : 'none';
  if (turfKey !== biome + theme.bgColor) {
    turfKey = biome + theme.bgColor;
    document.documentElement.style.setProperty('--crust', `url("${window.osyScene.turf(biome, theme.bgColor)}")`);
    $('#tabBlock').src = window.osyScene.blockIcon(biome);
  }
  showCrust();
}
const coopMe = () => { const look = window.osyPlayer.look(), name = state.account?.name || state.s?.socialUsername || 'Osy'; return { name, skin: look.skin || window.osySkin.starter(name), slim: !!look.slim }; };
window.osyCoop.picture = id => typeof socialItems === 'undefined' ? '' : socialItems.find(f => f.id === id)?.card?.avatar || '';
function coopHost() {
  if (!window.osySocial?.connected || typeof socialItems === 'undefined') return null;
  const link = window.osyCoop.host(window.osySocial, coopMe());
  link.friends = () => socialItems.filter(f => f.kind === 'friend' && f.online).map(f => ({ id: f.id, nick: f.nick }));
  return link;
}
async function joinYard(friendId, again = false) {
  const friend = typeof socialItems !== 'undefined' ? socialItems.find(f => f.id === friendId) : null;
  if (!again) toast(window.osyT('Подключаюсь к {{name}}…', { name: friend?.nick || window.osyT('другу') }), null, true);
  let link;
  try { link = await window.osyCoop.join(window.osySocial, friendId, coopMe()); }
  catch (error) { if (again) throw error; toast(String(error.message || error)); return; }
  link.onLost = () => returnToYard(friendId);
  link.hostName = friend?.nick || '';
  window.osyGame.close();
  openTab('play');
  $('#world').classList.add('gaming'); gameFull(wantsFull());
  window.osyGame.open({
    host: $('#world'), id: 'coop', view: null, biome: 'plains', skin: coopMe().skin, coop: link, full: FULL,
    onClose: () => { $('#world').classList.remove('gaming'); if (!window.osyGame.current()) gameFull(false); scene.wake(); },
  });
}
let returning = 0;
async function returnToYard(friendId) {
  const turn = ++returning, busy = () => turn !== returning || window.osyCoop.visiting() || window.osyGame.current();
  await new Promise(resolve => setTimeout(resolve, 2200)); let why = '';
  for (let i = 0; i < 6; i++) {
    if (busy()) return;
    try { await joinYard(friendId, true); toast('Вы снова в игре друга'); return; }
    catch (error) { why = String(error.message || error); if (/вышел из игры|устарело|разные версии|нет мест/.test(why)) break; }
    await new Promise(resolve => setTimeout(resolve, 3000 + i * 2000));
  }
  if (!busy()) toast(why || 'Связь с другом прервалась');
}
const FULL_KEY = 'osy.game.full', wantsFull = () => localStorage.getItem(FULL_KEY) !== '0';
function gameFull(on) { if (document.body.classList.contains('game-full') === on) return; document.body.classList.toggle('game-full', on); api.invoke('window:full', on).catch(() => {}); window.dispatchEvent(new Event('osy-game-full')); }
const FULL = { is: () => document.body.classList.contains('game-full'), set(on, keep) { if (keep) localStorage.setItem(FULL_KEY, on ? '1' : '0'); gameFull(on); } };
function enterGame(kind, fresh) {
  const p = state.profiles.find(x => x.id === state.sel), id = p?.id || 'osy', look = window.osyPlayer.look(), slice = kind === 'slice' && p && !p.worldOff ? worldViews[p.id] || null : null;
  $('#worlds').hidden = true; window.osyGame.close(); $('#world').classList.add('gaming'); gameFull(wantsFull());
  window.osyGame.open({
    host: $('#world'), id, view: slice, biome: window.osyScene.biomeOf(p), fresh,
    skin: look.skin || window.osySkin.starter(state.account?.name || 'Osy'), busy: isRunning(id), coop: coopHost(), onWorlds: () => showWorlds(), full: FULL,
    onFlush: cells => api.invoke('world:edit', { id: p.id, stamp: worldViews[p.id]?.stamp, cells }),
    onClose: done => {
      $('#world').classList.remove('gaming'); $('#worlds').hidden = true; if (!window.osyGame.current()) gameFull(false); scene.wake(); $('#gameEnter').focus(); keepYard(id);
      done?.then(res => { if (res?.result === 'ok' && res.done) toast(window.osyT('Постройки сохранены в мире. Копия до правок — в папке сборки, world-backups')); });
    },
  });
}
const sliceHere = () => { const p = state.profiles.find(x => x.id === state.sel); return p && !p.worldOff ? worldViews[p.id] || null : null; };
function showWorlds() {
  const p = state.profiles.find(x => x.id === state.sel), id = p?.id || 'osy', tr = window.osyT, land = window.osyGame.hasLand(id), slice = sliceHere(), box = $('#worlds');
  $('#worldLand small').textContent = land ? `${tr('День {{n}}', { n: land.day })}, ${tr(land.mode === 'creative' ? 'Творческий' : 'Выживание').toLowerCase()}` : tr('Земля без края, пещеры, Незер. Растёт, пока вы идёте');
  $('#worldSlice').hidden = !slice; if (slice) $('#worldSlice b').textContent = tr('Мой мир «{{name}}»', { name: slice.world });
  $('#worldNew').textContent = tr(land ? 'Начать новый мир' : 'Создать мир'); $('#worldForm').hidden = true; $('#worldSeed').value = ''; box.hidden = false; $('#worldLand').focus();
}
$('#gameEnter').onclick = () => sliceHere() ? showWorlds() : enterGame('land');
$('#worldLand').onclick = () => enterGame('land');
$('#worldSlice').onclick = () => enterGame('slice');
$('#worldNew').onclick = () => { $('#worldForm').hidden = !$('#worldForm').hidden; if (!$('#worldForm').hidden) $('#worldSeed').focus(); };
$('#worldPickClose').onclick = () => { $('#worlds').hidden = true; (document.querySelector('.game') || $('#gameEnter')).focus(); };
$('#worlds').onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); $('#worldPickClose').click(); } };
$('#worldForm').onsubmit = async e => {
  e.preventDefault(); const p = state.profiles.find(x => x.id === state.sel), mode = $('#worldForm [name=worldMode]:checked').value;
  if (window.osyGame.hasLand(p?.id || 'osy') && !await askDelete(window.osyT('Начать новый мир? Прежний бесконечный мир этой сборки, постройки и вещи пропадут.'))) return;
  enterGame('land', { seed: $('#worldSeed').value.trim(), mode });
};

let turfKey = '';
function showCrust() {
  const canvas = $('main > section:not([hidden]) > .crust'); if (!canvas) return;
  const p = state.profiles.find(x => x.id === state.sel), look = { id: p?.id || 'osy', biome: window.osyScene.biomeOf(p), base: theme.bgColor };
  const key = JSON.stringify([look, canvas.clientWidth, canvas.clientHeight]);
  if (canvas.osyKey !== key) { canvas.osyKey = key; window.osyScene.crust(canvas, look); }
}
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { showCrust(); drawMe(); }, 150); });
function fillRange(el) { el.style.setProperty('--fill', `${(el.value - el.min) / (el.max - el.min || 1) * 100}%`); }
let savedTheme = {};
try {
  savedTheme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
  if (!Object.keys(savedTheme).length) {
    const old = JSON.parse(localStorage.getItem('osy-theme-v4') || '{}');
    savedTheme = { wallpaper: old.wallpaper || '', wallpaperName: old.wallpaperName || '', scale: old.scale || 100 };
  }
} catch {}
applyTheme(savedTheme);
applyScale();
$('#themeMode').onchange = e => saveTheme(e.target.value === 'light' ? { ...THEME_PRESETS.calcite, preset: 'calcite' } : { ...THEME_PRESETS.deepslate, preset: 'deepslate' });
$('#themeAutoAccent').onchange = e => saveTheme({ autoAccent: e.target.checked });
$('#themeAccent').oninput = e => saveTheme({ accent: e.target.value });
$('#themeBgColor').oninput = e => saveTheme({ bgColor: e.target.value, mode: luminance(e.target.value) > .35 ? 'light' : 'dark', preset: '' });
$('#themeTextColor').oninput = e => saveTheme({ textColor: e.target.value, preset: '' });
document.querySelectorAll('#fontPresets .font-swatch').forEach(b => { b.onclick = () => saveTheme({ font: b.dataset.font }); });
$('#themeScale').oninput = e => { $('#themeScaleValue').textContent = e.target.value + '%'; };
$('#themeScale').onchange = e => { saveTheme({ scale: +e.target.value }); applyScale(); };
$('#themePresets').onclick = e => {
  const preset = e.target.closest('[data-preset]')?.dataset.preset;
  if (preset) saveTheme({ ...THEME_PRESETS[preset], preset });
};
$('#themeImage').onclick = async () => {
  const picked = await call('theme:image:pick');
  if (picked) saveTheme({ wallpaper: `${picked.url}?${Date.now()}`, wallpaperName: picked.name });
};
$('#themeImageClear').onclick = () => saveTheme({ wallpaper: '', wallpaperName: '' });
$('#themeReset').onclick = async () => { if (!await askUser({ title: 'Сбросить оформление?', text: window.osyT('Цвета, шрифт, масштаб и обои станут такими, как при первом запуске.'), ok: 'Сбросить', danger: true })) return; theme = { ...DEFAULT_THEME }; saveTheme(); applyScale(); };
$('#settingsNav').onclick = e => {
  const pane = e.target.closest('[data-pane]')?.dataset.pane;
  if (pane) openSettingsPane(pane);
};
function openSettingsPane(pane) {
  document.querySelectorAll('#settingsNav [data-pane]').forEach(b => b.classList.toggle('on', b.dataset.pane === pane));
  document.querySelectorAll('.settings-panes [data-pane]').forEach(el => { el.hidden = el.dataset.pane !== pane; });
  drawMe();
}
function drawMe() {
  const p = state.profiles.find(x => x.id === state.sel);
  if (state.s) window.osyPixels.postcard($('#meScene'), { id: p?.id || 'osy', biome: window.osyScene.biomeOf(p), people: [{ ...window.osyPlayer.look(), at: .5 }] });
}
$('#win-min').onclick = () => call('window:minimize');
$('#win-max').onclick = async () => call(await call('window:isMaximized') ? 'window:restore' : 'window:maximize');
$('#win-close').onclick = () => call('window:close');

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let sayTimer;
function say(t) {
  $('#status').textContent = window.osyTranslateRuntime(String(t));
  sayOver(t === 'Готово' ? '' : $('#status').textContent);
  $('footer').classList.toggle('on', t !== 'Готово');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => $('footer').classList.remove('on'), 6000);
}
