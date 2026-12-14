// Запуск окна и оформление: цвета, пейзаж, строка сообщений.
const $ = s => document.querySelector(s);
const api = window.osy;
const state = { profiles: [], versions: [], sel: localStorage.getItem('sel'), lastProfileId: null, onboardingComplete: true, onboardingShown: false };
let startupTimer;

// Заставка: пейзаж, значок, название и совет. Её можно выключить в настройках.
const splashWanted = (() => { try { return JSON.parse(localStorage.getItem('osy-prefs'))?.splash !== false; } catch { return true; } })();
const SPLASH_TIPS = [
  'Нажмите на небо на главной — взлетит салют.',
  'При каждом запуске ваш человечек занят новым делом: костёр, рыбалка, ёлка или раздумья.',
  'Под ёлкой на главной каждый день ждёт подарок.',
  'Ночью во двор приходят мобы. Прогоните их снежками.',
  'Нажмите на солнце или луну, чтобы сменить погоду.',
  'Друзья в сети приходят к вам в гости на главную.',
  'Два быстрых клика по человечку — и он станцует.',
  'Ночью ловите падающие звёзды — за десять дадут значок.',
  'Зайти в мир друга можно одной кнопкой: сборку лаунчер поставит сам.',
  'Собака во дворе ходит за вашим человечком по пятам.',
];
(() => {
  const splash = $('#startupSplash'); if (!splash) return;
  if (!splashWanted) { splash.querySelector('.splash-mid').hidden = true; return; }
  $('#splashTip').textContent = window.osyT(SPLASH_TIPS[Math.floor(Math.random() * SPLASH_TIPS.length)]);
  try { if (window.osyScene.view($('#splashLand'), { id: 'osy-splash', biome: ['plains', 'cherry', 'taiga', 'snow'][new Date().getDate() % 4], scale: 3 })) $('#splashLand').classList.add('on'); } catch {}
})();
function finishStartup() {
  if (startupTimer) return;
  const splash = $('#startupSplash');
  if (!splash) return;
  document.documentElement.classList.add('launcher-visible');
  const motionReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // Красивой заставке даём доиграть, но не держим дольше пары секунд.
  const wait = !splashWanted ? 0 : Math.max(motionReduced ? 400 : 300, 1900 - performance.now());
  startupTimer = setTimeout(() => {
    splash.classList.add('leaving');
    setTimeout(() => splash.remove(), 360);
  }, wait);
}
// The main process calls this when the window is first shown.
window.osyStartSplash = finishStartup;
// Last-resort guard in case the main-process callback ever fails.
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
// Цвет кнопок по умолчанию берётся из биома выбранной сборки.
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
  // Переменные оттенков считаются от --base, поэтому класс ставим там же, где --base.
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
// Смена материала или цвета плавно перекрашивает окно, а не мигает.
let fadeTimer = 0;
function saveTheme(changes = {}) {
  document.body.classList.add('recolor'); clearTimeout(fadeTimer); fadeTimer = setTimeout(() => document.body.classList.remove('recolor'), 400);
  localStorage.setItem(THEME_KEY, JSON.stringify(applyTheme({ ...theme, ...changes })));
}
const applyScale = () => api.invoke('window:zoom', theme.scale / 100).catch(() => {});
// Место, где игрок вышел из игры. Видит его только он сам: друзьям ничего не отправляется.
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
// Пока идёт игра, лаунчер изредка заглядывает в сохранение.
setInterval(() => { if (state.sel && !document.hidden && !$('#play').hidden) loadWorldView(state.sel); }, 60000);
const scene = window.osyScene.createScene($('#scene'), $('#world'), $('#ground'), () => window.osyPlayer.place());
function showScene() {
  const p = state.profiles.find(x => x.id === state.sel), biome = window.osyScene.biomeOf(p);
  if (window.osyGame.current() && window.osyGame.current().id !== (p?.id || 'osy')) window.osyGame.close();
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
// Игра прямо в пейзаже: в «Моём мире», если он есть, иначе в мире по биому сборки.
// Кто я для друзей в совместной игре: ник и скин.
const coopMe = () => { const look = window.osyPlayer.look(), name = state.account?.name || state.s?.socialUsername || 'Osy'; return { name, skin: look.skin || window.osySkin.starter(name) }; };
// Хозяин: друзей в сети можно позвать прямо из игры.
function coopHost() {
  if (!window.osySocial?.connected || typeof socialItems === 'undefined') return null;
  const link = window.osyCoop.host(window.osySocial, coopMe());
  link.friends = () => socialItems.filter(f => f.kind === 'friend' && f.online).map(f => ({ id: f.id, nick: f.nick }));
  return link;
}
// Гость: заходим в «Копать и строить» друга, в его мир.
async function joinYard(friendId) {
  const friend = typeof socialItems !== 'undefined' ? socialItems.find(f => f.id === friendId) : null;
  toast(window.osyT('Подключаюсь к {{name}}…', { name: friend?.nick || window.osyT('другу') }));
  let link;
  try { link = await window.osyCoop.join(window.osySocial, friendId, coopMe()); }
  catch (error) { toast(String(error.message || error)); return; }
  link.hostName = friend?.nick || '';
  window.osyGame.close();
  openTab('play');
  $('#world').classList.add('gaming');
  window.osyGame.open({
    host: $('#world'), id: 'coop', view: null, biome: 'plains', skin: coopMe().skin, coop: link,
    onClose: () => { $('#world').classList.remove('gaming'); },
  });
}
$('#gameEnter').onclick = () => {
  const p = state.profiles.find(x => x.id === state.sel), look = window.osyPlayer.look();
  $('#world').classList.add('gaming');
  window.osyGame.open({
    host: $('#world'), id: p?.id || 'osy', view: p && !p.worldOff ? worldViews[p.id] || null : null, biome: window.osyScene.biomeOf(p),
    skin: look.skin || window.osySkin.starter(state.account?.name || 'Osy'), busy: !!state.playing, coop: coopHost(),
    // Постройки из «Моего мира» возвращаются в сохранение Minecraft.
    onFlush: cells => api.invoke('world:edit', { id: p.id, stamp: worldViews[p.id]?.stamp, cells }),
    onClose: done => {
      $('#world').classList.remove('gaming'); $('#gameEnter').focus();
      done?.then(res => { if (res?.result === 'ok' && res.done) toast(window.osyT('Постройки сохранены в мире. Копия до правок — в папке сборки, world-backups')); });
    },
  });
};

// Над каждой страницей — кромка земли выбранной сборки.
let turfKey = '';
function showCrust() {
  const canvas = $('main > section:not([hidden]) > .crust'); if (!canvas) return;
  const p = state.profiles.find(x => x.id === state.sel), look = { id: p?.id || 'osy', biome: window.osyScene.biomeOf(p), base: theme.bgColor };
  const key = JSON.stringify([look, canvas.clientWidth, canvas.clientHeight]);
  if (canvas.osyKey !== key) { canvas.osyKey = key; window.osyScene.crust(canvas, look); }
}
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { showCrust(); drawMe(); }, 150); });
// Шкала ползунка закрашена до текущего значения.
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
$('#themeReset').onclick = () => { theme = { ...DEFAULT_THEME }; saveTheme(); applyScale(); };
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
// Строка внизу всплывает с сообщением и прячется сама; пока идёт загрузка, её держит CSS.
let sayTimer;
function say(t) {
  $('#status').textContent = window.osyTranslateRuntime(String(t));
  $('footer').classList.toggle('on', t !== 'Готово');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => $('footer').classList.remove('on'), 6000);
}
