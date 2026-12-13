const $ = s => document.querySelector(s);
const api = window.osy;
const state = { profiles: [], versions: [], sel: localStorage.getItem('sel'), lastProfileId: null, onboardingComplete: true, onboardingShown: false };
const socialConfig = window.OSY_SOCIAL_CONFIG || {};
function socialCredentials() {
  const projectUrl = String(socialConfig.projectUrl || '').trim();
  const publishableKey = String(socialConfig.publishableKey || '').trim();
  return { url: projectUrl, key: publishableKey };
}
let startupTimer;

function finishStartup() {
  if (startupTimer) return;
  const splash = $('#startupSplash');
  if (!splash) return;
  document.documentElement.classList.add('launcher-visible');
  const motionReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  startupTimer = setTimeout(() => {
    splash.classList.add('leaving');
    setTimeout(() => splash.remove(), 460);
  }, motionReduced ? 0 : 1050);
}
// The main process calls this when the window is first shown.
window.osyStartSplash = finishStartup;
// Last-resort guard in case the main-process callback ever fails.
setTimeout(finishStartup, 2500);

const THEME_KEY = 'osy-theme-v4';
const DEFAULT_THEME = { mode: 'dark', accent: '#8b5cf6', bgColor: '#0f0f1a', textColor: '#f0eeff', wallpaper: '', wallpaperName: '', scale: 100, radius: 14, density: 'compact', glow: false };
const THEME_PRESETS = {
  midnight: { mode: 'dark', accent: '#8b5cf6', bgColor: '#0f0f1a', textColor: '#f0eeff' },
  violet: { mode: 'dark', accent: '#a78bfa', bgColor: '#13101f', textColor: '#f3f0ff' },
  forest: { mode: 'dark', accent: '#34d399', bgColor: '#0a1a14', textColor: '#e8faf0' },
  sunset: { mode: 'dark', accent: '#fb923c', bgColor: '#1a120a', textColor: '#fff5eb' },
  ocean: { mode: 'dark', accent: '#38bdf8', bgColor: '#0a1420', textColor: '#e8f4ff' },
  rose: { mode: 'dark', accent: '#f472b6', bgColor: '#1a0e16', textColor: '#ffeef6' },
  graphite: { mode: 'dark', accent: '#94a3b8', bgColor: '#111318', textColor: '#f1f5f9' },
  amber: { mode: 'dark', accent: '#fbbf24', bgColor: '#16130a', textColor: '#fef9e7' },
};
const validColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',');
function applyTheme(input = {}) {
  const t = { ...DEFAULT_THEME, ...input };
  t.mode = t.mode === 'light' ? 'light' : 'dark';
  t.density = 'compact';
  t.accent = validColor(t.accent, DEFAULT_THEME.accent);
  t.bgColor = validColor(t.bgColor, DEFAULT_THEME.bgColor);
  t.textColor = validColor(t.textColor, t.mode === 'light' ? '#1a2432' : DEFAULT_THEME.textColor);
  t.scale = Math.max(85, Math.min(120, +t.scale || DEFAULT_THEME.scale));
  t.radius = Math.max(4, Math.min(24, +t.radius || DEFAULT_THEME.radius));
  const light = t.mode === 'light';
  const root = document.documentElement;
  root.style.setProperty('--acc', t.accent);
  root.style.setProperty('--acc2', t.accent);
  root.style.setProperty('--spark', t.accent);
  root.style.setProperty('--surface-rgb', rgb(t.bgColor));
  root.style.setProperty('--background-rgb', rgb(t.bgColor));
  root.style.setProperty('--text', t.textColor);
  root.style.setProperty('--panel-alpha', '1');
  root.style.setProperty('--panel2-alpha', '1');
  root.style.setProperty('--main-alpha', '1');
  root.style.colorScheme = light ? 'light' : 'dark';
  root.style.setProperty('--ui-scale', (t.scale / 100).toFixed(2));
  root.style.setProperty('--corner', `${t.radius}px`);
  root.style.setProperty('--wallpaper-image', t.wallpaper ? `url("${t.wallpaper.replaceAll('"', '%22')}")` : 'none');
  document.body.classList.toggle('light-theme', light);
  document.body.classList.add('compact');
  document.body.classList.remove('glow-on');
  $('#themeMode').value = light ? 'light' : 'dark';
  $('#themeAccent').value = t.accent;
  $('#themeBgColor').value = t.bgColor;
  $('#themeTextColor').value = t.textColor;
  $('#themeScale').value = t.scale;
  $('#themeScaleValue').textContent = t.scale + '%';
  // radius slider removed
  $('#themeImageName').textContent = t.wallpaperName || 'Без изображения';
  document.querySelectorAll('.theme-swatch').forEach(b => b.classList.toggle('on', t.preset === b.dataset.preset));
  return t;
}
function saveTheme(changes = {}) {
  let current = {};
  try { current = JSON.parse(localStorage.getItem(THEME_KEY) || '{}'); } catch {}
  const theme = applyTheme({ ...current, ...changes });
  localStorage.setItem(THEME_KEY, JSON.stringify(theme));
}
let savedTheme = {};
try {
  savedTheme = JSON.parse(localStorage.getItem(THEME_KEY) || '{}');
  if (!Object.keys(savedTheme).length) {
    const oldTheme = JSON.parse(localStorage.getItem('osy-theme-v3') || localStorage.getItem('osy-theme-v2') || localStorage.getItem('osy-theme-v1') || '{}');
    savedTheme = { ...oldTheme, mode: oldTheme.mode || 'dark', bgColor: oldTheme.mode === 'light' ? '#e7e9ed' : (oldTheme.bgColor || DEFAULT_THEME.bgColor), textColor: oldTheme.mode === 'light' ? '#303641' : (oldTheme.textColor || DEFAULT_THEME.textColor), scale: oldTheme.scale ?? DEFAULT_THEME.scale, radius: oldTheme.radius ?? DEFAULT_THEME.radius, density: oldTheme.density || DEFAULT_THEME.density };
  }
} catch {}
applyTheme(savedTheme);
$('#themeMode').onchange = e => saveTheme({ mode: e.target.value, bgColor: e.target.value === 'light' ? '#f5f5f7' : '#0f0f1a', textColor: e.target.value === 'light' ? '#1a1a2e' : '#f0eeff', preset: '' });
$('#themeAccent').oninput = e => saveTheme({ accent: e.target.value, preset: '' });
$('#themeBgColor').oninput = e => saveTheme({ bgColor: e.target.value, preset: '' });
$('#themeTextColor').oninput = e => saveTheme({ textColor: e.target.value, preset: '' });
$('#themeScale').oninput = e => saveTheme({ scale: +e.target.value });
// radius slider handler removed

$('#themePresets').onclick = e => {
  const preset = e.target.closest('[data-preset]')?.dataset.preset;
  if (preset) saveTheme({ ...THEME_PRESETS[preset], preset });
};
$('#themeImage').onclick = async () => {
  const picked = await call('theme:image:pick');
  if (picked) saveTheme({ wallpaper: picked.url, wallpaperName: picked.name });
};
$('#themeImageClear').onclick = () => saveTheme({ wallpaper: '', wallpaperName: '' });
$('#themeReset').onclick = () => { localStorage.removeItem(THEME_KEY); applyTheme(DEFAULT_THEME); localStorage.setItem(THEME_KEY, JSON.stringify(DEFAULT_THEME)); };
$('#win-min').onclick = () => call('window:minimize');
const maxButton = $('#win-max');
async function syncMaxButton() {
  try {
    const maximized = await api.window.isMaximized();
    maxButton.setAttribute('aria-label', maximized ? 'Восстановить окно' : 'Развернуть');
    maxButton.title = maximized ? 'Восстановить окно' : 'Развернуть';
    maxButton.classList.toggle('is-maximized', maximized);
  } catch {}
}
maxButton.onclick = async () => { try { await api.window.toggleMaximize(); await syncMaxButton(); } catch (error) { say(String(error.message || error)); } };
const stopWindowResize = api.window.onResized(() => syncMaxButton());
window.addEventListener('pagehide', () => stopWindowResize(), { once: true });
syncMaxButton();
$('.windowbar').addEventListener('dblclick', event => {
  if (event.target.closest('.window-controls')) return;
  api.window.toggleMaximize().then(syncMaxButton).catch(error => say(String(error.message || error)));
});
$('#win-close').onclick = () => call('window:close');

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const say = t => { $('#status').textContent = window.osyTranslateRuntime(String(t)); };

// ---------- настройки звука/уведомлений ----------
const PREF_KEY = 'osy-prefs';
const prefs = { sound: true, notify: true, notifyFriends: true, volume: 60, ...(() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })() };
const savePrefs = () => localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
let actx;
function tone(freqs, dur = 0.09, type = 'sine', gain = 0.25) {
  if (!prefs.sound || !prefs.volume) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t0 = actx.currentTime;
    freqs.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain(), s = t0 + i * dur;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(gain * prefs.volume / 100, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + dur * 1.6);
      o.connect(g).connect(actx.destination); o.start(s); o.stop(s + dur * 1.7);
    });
  } catch {}
}
const sfx = {
  click: () => tone([740], 0.035, 'sine', 0.08),
  tab: () => tone([392, 587], 0.045, 'triangle', 0.1),
  ok: () => tone([523, 659, 784], 0.055, 'sine', 0.13),
  err: () => tone([330, 261, 196], 0.075, 'triangle', 0.1),
  msg: () => tone([880, 1174], 0.06, 'sine', 0.1),
  online: () => tone([392, 523, 659], 0.06, 'triangle', 0.11),
  launch: () => tone([392, 523, 659, 784, 1046], 0.055, 'triangle', 0.1),
};
document.addEventListener('click', e => {
  const target = e.target.closest('button, .chip');
  if (!target || target.classList.contains('hero-shortcut')) return;
  if (target.id === 'playbtn' || target.id === 'continuebtn') { sfx.launch(); return; }
  if (target.matches('nav button')) sfx.tab(); else sfx.click();
}, true);

function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = window.osyTranslateRuntime(String(text));
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 4000);
}
function notify(title, body, { force = false, onclick } = {}) {
  if (!force && !prefs.notify) return;
  toast(title + (body ? ': ' + body : ''));
  if (document.hasFocus()) return;
  try {
    const n = new Notification(title, { body, silent: true });
    n.onclick = () => { api.window.show().catch(() => {}); onclick && onclick(); };
  } catch {}
}
document.querySelectorAll('[data-pref]').forEach(el => { el.checked = !!prefs[el.dataset.pref]; el.onchange = () => { prefs[el.dataset.pref] = el.checked; savePrefs(); }; });
$('#prefVolume').value = prefs.volume;
$('#prefVolume').onchange = e => { prefs.volume = +e.target.value; savePrefs(); sfx.ok(); };

const call = async (ch, arg) => {
  try { return await api.invoke(ch, arg); }
  catch (e) { say(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); sfx.err(); throw e; }
};
async function openCrashAssistant(code, hint) {
  try {
    const result = await call('crash:analyze', { code, hint });
    $('#crashSummary').textContent = window.osyT(result.diagnosis);
    $('#crashExcerpt').textContent = result.excerpt || window.osyT('Нет строк лога для показа.');
    $('#crashDlg').showModal();
  } catch {}
}
const onboardingSteps = [
  ['Добро пожаловать в OsyLauncher','Создайте игровую сборку или импортируйте её архив. Версия Minecraft и загрузчик задаются для каждой сборки отдельно.'],
  ['Войдите и запускайте','Войдите через Microsoft или используйте офлайн-профиль. Если Java понадобится, лаунчер сам подготовит её в своей папке.'],
  ['Настройте под себя','В Настройках можно выбрать тему, цвет, язык и плотность интерфейса. Память и размер окна настраиваются отдельно для каждой сборки.'],
  ['Играйте вместе','Добавьте друга по коду приглашения. Перед подключением лаунчер скачает его сборку прямо в ваш список профилей.'],
];
let onboardingIndex = 0;
function renderOnboarding() {
  const step = onboardingSteps[onboardingIndex];
  $('#onboardingStep').textContent = window.osyT('ШАГ {{current}} ИЗ 4', { current: onboardingIndex + 1 });
  $('#onboardingHeading').textContent = window.osyT(step[0]);
  $('#onboardingCopy').textContent = window.osyT(step[1]);
  $('#onboardingDots').innerHTML = onboardingSteps.map((_, index) => '<i class="' + (index === onboardingIndex ? 'on' : '') + '"></i>').join('');
  $('#onboardingBack').disabled = onboardingIndex === 0;
  $('#onboardingNext').textContent = window.osyT(onboardingIndex === onboardingSteps.length - 1 ? 'Начать играть' : 'Далее');
}
function startOnboarding() {
  if (state.onboardingComplete || state.onboardingShown) return;
  state.onboardingShown = true; onboardingIndex = 0; renderOnboarding();
  if (!$('#onboardingDlg').open) $('#onboardingDlg').showModal();
}
async function finishOnboarding() {
  state.onboardingComplete = true;
  $('#onboardingDlg').close();
  try { await call('onboarding:complete'); } catch {}
  // Автоматически открываем меню аккаунта при первом запуске, если не вошли
  if (!state.s?.account) {
    setTimeout(() => toggleAccountMenu(true), 500);
  }
}
$('#onboardingNext').onclick = () => onboardingIndex >= onboardingSteps.length - 1 ? finishOnboarding() : (onboardingIndex++, renderOnboarding());
$('#onboardingBack').onclick = () => { onboardingIndex = Math.max(0, onboardingIndex - 1); renderOnboarding(); };
$('#onboardingSkip').onclick = finishOnboarding;
const byteLabel = value => {
  let n = Number(value) || 0;
  const units = ['B','KB','MB','GB','TB']; let unit = 0;
  while (n >= 1024 && unit < units.length - 1) { n /= 1024; unit++; }
  return n.toFixed(unit > 1 ? 1 : 0) + ' ' + units[unit];
};
const storageGroupKeys = { profiles: 'Сборки', game: 'Файлы Minecraft', java: 'Java', backups: 'Резервные копии', temporary: 'Временные файлы', logs: 'Логи', other: 'Прочее' };
async function renderStorage() {
  $('#storageSummary').textContent = window.osyT('Считаю размер файлов…');
  try {
    const data = await call('storage:overview');
    $('#storageSummary').innerHTML = '<b>' + byteLabel(data.total.bytes) + '</b><span>' + window.osyT('Занято всего') + ' · ' + data.total.files.toLocaleString(window.osyLocale()) + ' ' + window.osyT('файлов') + '</span><p class="muted small">' + window.osyT('Свободно на диске') + ': ' + (data.freeBytes == null ? '—' : byteLabel(data.freeBytes)) + '</p>';
    $('#storageGroups').innerHTML = Object.entries(data.groups).map(([key, item]) => '<div class="storage-group"><span>' + window.osyT(storageGroupKeys[key]) + '</span><b>' + byteLabel(item.bytes) + '</b><span>' + item.files.toLocaleString(window.osyLocale()) + ' ' + window.osyT('файлов') + '</span></div>').join('');
    $('#storageProfiles').innerHTML = data.profileSizes.map(item => '<div class="storage-profile"><span>' + esc(item.name) + '</span><b>' + byteLabel(item.bytes) + '</b></div>').join('') || '<p class="muted small">' + window.osyT('Пока пусто.') + '</p>';
  } catch {}
}
$('#storageOpen').onclick = async () => { $('#storageDlg').showModal(); await renderStorage(); };
$('#storageRefresh').onclick = renderStorage;
$('#storageClose').onclick = () => $('#storageDlg').close();
$('#storageClean').onclick = async () => {
  try {
    const result = await call('storage:clean');
    say(window.osyT('Удалено временных файлов: {{count}}, освобождено {{size}}', { count: result.removedFiles, size: byteLabel(result.removedBytes) }));
    await renderStorage();
  } catch {}
};
async function renderActivity() {
  try {
    const items = await call('activity:list');
    $('#activityList').innerHTML = items.map(item => '<div class="activity-entry"><div><b>' + window.osyT(item.action) + '</b><small>' + esc(item.detail || '') + '</small></div><time>' + esc(new Date(item.at).toLocaleString(window.osyLocale())) + '</time></div>').join('') || '<p class="muted small">' + window.osyT('Пока нет записей.') + '</p>';
  } catch {}
}
$('#activityOpen').onclick = async () => { await renderActivity(); $('#activityDlg').showModal(); };
$('#activityClose').onclick = () => $('#activityDlg').close();
let pendingLaunchId = '';
async function launchProfile(id) {
  pendingLaunchId = '';
  if ($('#preflightDlg').open) $('#preflightDlg').close();
  $('#playbtn').disabled = true;
  try { await call('game:launch', id); }
  catch (error) { openCrashAssistant(1, error?.message || String(error)); }
  finally { $('#playbtn').disabled = false; $('#bar').hidden = true; }
}
async function preflightProfile(id) {
  try {
    const result = await call('profile:check', id);
    if (!result.issues.length) {
      say(window.osyT('Проверка завершена — замечаний нет.'));
      return launchProfile(id);
    }
    pendingLaunchId = id;
    $('#preflightList').innerHTML = result.issues.map(item => '<div class="preflight-item ' + item.level + '">' + window.osyT(item.key, item.values || {}) + '</div>').join('');
    $('#preflightLaunch').textContent = window.osyT(result.hasWarnings ? 'Запустить всё равно' : 'Продолжить');
    $('#preflightDlg').showModal();
  } catch (error) { openCrashAssistant(1, error?.message || String(error)); }
}
$('#preflightCancel').onclick = () => { pendingLaunchId = ''; $('#preflightDlg').close(); };
$('#preflightLaunch').onclick = () => pendingLaunchId && launchProfile(pendingLaunchId);
$('#crashClose').onclick = () => $('#crashDlg').close();
$('#crashOpenLog').onclick = () => call('log:open');

api.on('log', say);
api.on('game:presence', status => {
  window.dispatchEvent(new CustomEvent('osy-game-state', { detail: status }));
  if (!status?.playing) $('#worldShareStatus').textContent = '';
});
api.on('profile:played', data => {
  const p = state.profiles.find(x => x.id === data.id);
  if (p) { p.lastPlayed = data.lastPlayed; state.lastProfileId = p.id; state.sel = p.id; renderProfiles(); }
});
api.on('closed', ({ code, signal, hint }) => {
  window.osySocial?.stopWorldShare().catch(() => {});
  const failed = code !== 0;
  say(failed ? window.osyT('Игра завершилась с ошибкой (код {{code}}). {{hint}}', { code: code ?? signal ?? '—', hint: hint ? window.osyTranslateRuntime(hint) : window.osyT('Откройте лог в Настройках.') }) : window.osyT('Игра закрыта'));
  if (failed) { sfx.err(); notify('Игра завершилась с ошибкой', '', { force: true }); openCrashAssistant(code ?? 1, hint); }
});
api.on('progress', p => {
  $('#bar').hidden = !p;
  if (!p) return;
  $('#bar').classList.toggle('busy', p.pct < 0);
  $('#fill').style.width = Math.max(p.pct, 0) + '%';
  say(window.osyTranslateRuntime(p.text) + (p.pct >= 0 ? ` ${p.pct}%` : ''));
});
function etaLabel(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const minutes = Math.floor(seconds / 60), rest = seconds % 60;
  return minutes ? `${minutes}:${String(rest).padStart(2, '0')}` : `${rest} ${window.osyT('с')}`;
}
let downloadsPaused = false;
let transferActive = false;
api.on('transfer', d => {
  const strip = $('#downloadStrip');
  if (d.done) {
    transferActive = false;
    if (downloadsPaused) {
      strip.hidden = false;
      $('#downloadText').textContent = window.osyT('Загрузки приостановлены');
      $('#downloadMeta').textContent = '';
      $('#downloadToggle').hidden = false;
    } else strip.hidden = true;
    return;
  }
  strip.hidden = false;
  transferActive = !d.failed;
  $('#downloadText').textContent = d.failed
    ? window.osyT('Загрузка прервалась. Повторите действие — файл продолжит скачиваться.')
    : `${window.osyTranslateRuntime(d.label || window.osyT('Загрузка'))}${d.paused ? ` · ${window.osyT('Пауза')}` : ''}`;
  const total = d.total ? `${byteLabel(d.received)} / ${byteLabel(d.total)}` : byteLabel(d.received);
  const speed = d.speed ? `${byteLabel(d.speed)}/s` : '';
  const eta = d.eta != null ? `${window.osyT('Осталось')} ${etaLabel(d.eta)}` : '';
  $('#downloadMeta').textContent = [total, speed, eta].filter(Boolean).join('  ·  ');
  $('#downloadToggle').hidden = !!d.failed || d.controllable === false;
  $('#downloadToggle').textContent = downloadsPaused ? window.osyT('Продолжить') : window.osyT('Пауза');
});
api.on('downloads:paused', paused => {
  downloadsPaused = !!paused;
  $('#downloadToggle').textContent = downloadsPaused ? window.osyT('Продолжить') : window.osyT('Пауза');
  if (downloadsPaused && !transferActive) {
    $('#downloadStrip').hidden = false;
    $('#downloadText').textContent = window.osyT('Загрузки приостановлены');
    $('#downloadMeta').textContent = '';
    $('#downloadToggle').hidden = false;
  } else if (!downloadsPaused && !transferActive) $('#downloadStrip').hidden = true;
});
$('#downloadToggle').onclick = () => call(downloadsPaused ? 'downloads:resume' : 'downloads:pause');

// ---------- вкладки ----------
const tabButtons = [...document.querySelectorAll('nav button'), $('#gameShortcut'), $('#skinShortcut'), $('#settingsShortcut')].filter(Boolean);
function activateTab(button) {
  tabButtons.forEach(x => x.classList.toggle('on', x === button));
  document.querySelectorAll('main > section').forEach(section => section.hidden = section.id !== button.dataset.tab);
  if (button.dataset.tab === 'mods') { fillProfSelect(); searchMods(); listInstalled(); }
  if (button.dataset.tab === 'friends') showFriends();
  if (button.dataset.tab === 'profile') {
    currentProfileView = null;
    renderProfilePage();
  }
}
tabButtons.forEach(button => button.onclick = () => activateTab(button));
const openTab = id => {
  const tab = tabButtons.find(button => button.dataset.tab === id);
  if (tab) tab.click();
  else {
    tabButtons.forEach(x => x.classList.remove('on'));
    document.querySelectorAll('main > section').forEach(section => section.hidden = section.id !== id);
    if (id === 'profile') renderProfilePage();
  }
  const section = document.getElementById(id);
  if (section) section.scrollTop = 0;
};
$('#friendsShortcut').onclick = () => openTab('friends');
const accountMenu = $('#accountMenu');
function toggleAccountMenu(force) {
  const open = typeof force === 'boolean' ? force : accountMenu.hidden;
  accountMenu.hidden = !open;
  $('#whoCard').setAttribute('aria-expanded', String(open));
  if (open) {
    const anchor = $('#whoCard').getBoundingClientRect();
    const menu = accountMenu.getBoundingClientRect();
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - menu.width - 8));
    const top = Math.max(48, Math.min(anchor.top - menu.height - 9, window.innerHeight - menu.height - 8));
    accountMenu.style.left = `${left}px`;
    accountMenu.style.top = `${top}px`;
  }
}
$('#homeAccountShortcut').onclick = () => toggleAccountMenu();
const accountProfile = $('#accountProfile');
if (accountProfile) {
  accountProfile.onclick = () => {
    toggleAccountMenu(false);
    openProfilePage(null);
  };
}
$('#whoCard').onclick = () => toggleAccountMenu();
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.who-wrap')) toggleAccountMenu(false);
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') toggleAccountMenu(false); });
// ---------- состояние ----------
function apply(s) {
  state.profiles = s.profiles;
  state.s = s.s;
  if (document.activeElement !== $('#socialUsername')) $('#socialUsername').value = s.s.socialUsername || s.account?.name || '';
  state.lastProfileId = s.lastProfileId || null;
  state.onboardingComplete = s.onboardingComplete !== false;
  document.body.classList.toggle('has-account', !!s.account);
  $('#who').textContent = s.account ? `${s.account.name} · ${s.account.type === 'ms' ? 'Microsoft' : window.osyT('Офлайн')}` : window.osyT('Не выполнен вход');
  $('#whoNote').textContent = s.account ? window.osyT('Аккаунт подключён') : window.osyT('Microsoft или офлайн-вход');
  $('#out').hidden = !s.account;
  $('#homeAccountLabel').textContent = s.account ? window.osyT('Сменить аккаунт') : window.osyT('Войти в аккаунт');
  for (const id of ['#whoAvatar', '#avatarPreview']) { $(id).hidden = !s.avatar; if (s.avatar) $(id).src = s.avatar; }
  document.querySelectorAll('[data-k]').forEach(el => {
    const v = s.s[el.dataset.k];
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  });
  $('#ramv').textContent = s.s.ram + ' ' + window.osyT('ГБ');
  $('#java').textContent = window.osyT('Лаунчер сам подготовит нужную Java внутри своей папки. Устанавливать JDK отдельно не нужно.');
  $('#accountSecurity').textContent = s.tokenProtection ? window.osyT('Токен Microsoft защищён системным шифрованием Windows.') : window.osyT('Токен Microsoft не хранится на этом устройстве.');
  $('#socialSessionNote').textContent = 'Сессия Supabase шифруется Windows DPAPI и сохраняется после перезапуска.';
  const builtInSocialConfig = String(socialConfig.projectUrl || '').trim() && String(socialConfig.publishableKey || '').trim();
  $('#socialBackendInfo').textContent = builtInSocialConfig
    ? window.osyT('Подключение к серверу друзей настроено в лаунчере. Вводить адрес и ключ не нужно.')
    : window.osyT('Сервер друзей не настроен в этой сборке.');
  renderProfiles();
  if (!state.onboardingComplete && !state.onboardingShown) setTimeout(startOnboarding, 1650);
}
document.querySelectorAll('[data-k]').forEach(el => el.onchange = async () => {
  const v = el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' ? +el.value : el.value.trim();
  try { apply(await call('config:set', { [el.dataset.k]: v })); }
  catch { try { apply(await call('state')); } catch {} }
});
$('#ram').oninput = e => { $('#ramv').textContent = e.target.value + ' ' + window.osyT('ГБ'); };
$('#folder').onclick = () => call('folder:open');
$('#log').onclick = () => call('log:open');

function renderProfiles() {
  if (!state.profiles.find(p => p.id === state.sel)) state.sel = state.profiles.find(p => p.id === state.lastProfileId)?.id || (state.profiles[0] && state.profiles[0].id);
  $('#profiles').innerHTML = state.profiles.map(p => `
    <div class="card ${p.id === state.sel ? 'on' : ''}" data-sel="${p.id}" data-cover-url="${esc(p.coverUrl || '')}">
      <div><b>${esc(p.name)}</b><span class="muted">${esc(p.mc)} · ${esc(p.loader)}</span>${p.lastPlayed ? `<span class="profile-last-played">${window.osyT('Последняя игра: {{date}}', { date: esc(new Date(p.lastPlayed).toLocaleDateString(window.osyLocale())) })}</span>` : ''}</div>
      <details class="profile-actions-more"><summary>Управление сборкой</summary><div class="profile-tools">${[
        ['repair', 'Починить', 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z'],
        ['profile-settings', 'Параметры', 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4'],
        ['worlds', 'Миры', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z'],
        ['profile-export', 'Экспорт', 'M12 16V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4'],
        ['backup-create', 'Копия', 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6'],
        ['backup-list', 'Копии', 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2'],
        ['profile-rename', 'Переименовать', 'M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17zM14 7l3 3'],
        ['profile-duplicate', 'Дублировать', 'M9 9h11v11H9zM5 15H4V4h11v1'],
        ['profile-cover', 'Обложка', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01'],
        ...(p.coverUrl ? [['profile-cover-clear', 'Убрать обложку', 'M4 5h16v14H4zM9 9l6 6M15 9l-6 6']] : []),
        ['profile-up', 'Выше', 'M12 19V5M6 11l6-6 6 6'],
        ['profile-down', 'Ниже', 'M12 5v14M6 13l6 6 6-6'],
        ['del', 'Удалить', 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', 'danger'],
      ].map(([k, label, d, cls]) => `<button class="icon-btn ${cls || ''}" data-${k}="${p.id}" title="${window.osyT(label)}" aria-label="${window.osyT(label)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`).join('')}</div></details>
    </div>`).join('') || '<p class="muted">Пока пусто. Создайте первую сборку.</p>';
  document.querySelectorAll('#profiles .card[data-cover-url]').forEach(el => { if (el.dataset.coverUrl) el.style.setProperty('--profile-cover', `url("${el.dataset.coverUrl}")`); });
  const p = state.profiles.find(x => x.id === state.sel);
  const count = state.profiles.length;
  const countLabel = window.osyLocale() === 'ru' ? (count === 1 ? 'сборка' : count > 1 && count < 5 ? 'сборки' : 'сборок') : (count === 1 ? 'сборка' : 'сборок');
  $('#profileCount').textContent = `${count} ${window.osyT(countLabel)}`;
  $('#libraryHint').textContent = count ? `${window.osyT('Выбрана')} ${p?.name || '—'} · ${p?.mc || ''} ${p?.loader || ''}` : window.osyT('Создайте отдельные профили для разных версий и модов');
  $('#dname').textContent = p ? p.name : window.osyT('Нет сборки');
  $('#dinfo').textContent = p ? (p.lastPlayed ? window.osyT('Последняя игра: {{date}}', { date: new Date(p.lastPlayed).toLocaleString(window.osyLocale()) }) : `${p.mc} · ${p.loader}`) : window.osyT('Создайте сборку, чтобы начать');
  $('#playbtn').textContent = window.osyT('Играть');
  const recent = state.profiles.find(profile => profile.id === state.lastProfileId)
    || state.profiles.filter(profile => profile.lastPlayed).sort((a, b) => new Date(b.lastPlayed) - new Date(a.lastPlayed))[0]
    || null;
  $('#continueName').textContent = recent?.name || window.osyT('Нет недавней игры');
  $('#continueInfo').textContent = recent ? `${recent.mc} · ${recent.loader} · ${window.osyT('Последняя игра: {{date}}', { date: new Date(recent.lastPlayed || Date.now()).toLocaleString(window.osyLocale()) })}` : window.osyT('Запустите сборку, чтобы она появилась здесь');
  $('#continuebtn').disabled = !recent;
  $('#playbtn').disabled = !p;
  $('#dashboardLastPlayed').hidden = !p?.lastPlayed;
  $('#dashboardLastPlayed').textContent = p?.lastPlayed ? window.osyT('Последняя игра: {{name}} · {{date}}', { name: p.name, date: new Date(p.lastPlayed).toLocaleString(window.osyLocale()) }) : '';
  if (state.sel) localStorage.setItem('sel', state.sel);
}
function fillProfSelect() {
  const select = $('#mprof');
  const current = state.profiles.find(profile => profile.id === select.value) || state.profiles.find(profile => profile.id === state.sel) || state.profiles[0];
  setProfileOptions(select, state.profiles, window.osyT('Создайте сборку, чтобы выбрать профиль'), current?.id);
  const hasProfiles = state.profiles.length > 0;
  $('#q').disabled = !hasProfiles;
  $('#chips').querySelectorAll('button').forEach(button => { button.disabled = !hasProfiles; });
  $('#modsFolder').disabled = !hasProfiles;
}

function setProfileOptions(select, profiles, emptyLabel, selectedId = '') {
  if (!profiles.length) {
    select.replaceChildren(new Option(emptyLabel, ''));
    select.disabled = true;
    return false;
  }
  select.innerHTML = profiles.map(profile => `<option value="${esc(profile.id)}">${esc(profile.name)} · ${esc(profile.mc)} · ${esc(profile.loader)}</option>`).join('');
  select.disabled = false;
  select.value = profiles.some(profile => profile.id === selectedId) ? selectedId : profiles[0].id;
  return true;
}

function emptyStateMarkup(title, detail) {
  return `<div class="empty-state"><span class="empty-state-mark" aria-hidden="true">✦</span><div><b>${esc(title)}</b><p>${esc(detail)}</p></div></div>`;
}

$('#profiles').onclick = async e => {
  const repair = e.target.closest('[data-repair]')?.dataset.repair;
  const exportId = e.target.closest('[data-profile-export]')?.dataset.profileExport;
  const createBackup = e.target.closest('[data-backup-create]')?.dataset.backupCreate;
  const showBackups = e.target.closest('[data-backup-list]')?.dataset.backupList;
  const profileSettings = e.target.closest('[data-profile-settings]')?.dataset.profileSettings;
  const worlds = e.target.closest('[data-worlds]')?.dataset.worlds;
  const rename = e.target.closest('[data-profile-rename]')?.dataset.profileRename;
  const duplicate = e.target.closest('[data-profile-duplicate]')?.dataset.profileDuplicate;
  const cover = e.target.closest('[data-profile-cover]')?.dataset.profileCover;
  const clearCover = e.target.closest('[data-profile-cover-clear]')?.dataset.profileCoverClear;
  const moveUp = e.target.closest('[data-profile-up]')?.dataset.profileUp;
  const moveDown = e.target.closest('[data-profile-down]')?.dataset.profileDown;
  const del = e.target.closest('[data-del]')?.dataset.del, card = e.target.closest('[data-sel]');
  if (rename) {
    const p = state.profiles.find(x => x.id === rename), name = prompt(window.osyT('Выберите новое название сборки'), p?.name || '');
    if (name !== null) try { apply(await call('profile:rename', { id: rename, name })); say(window.osyT('Профиль переименован')); } catch {}
  } else if (duplicate) {
    try { const result = await call('profile:duplicate', duplicate); apply(result.state); state.sel = result.profileId; renderProfiles(); say(window.osyT('Профиль скопирован')); } catch {}
  } else if (cover) {
    try { const result = await call('profile:cover:set', cover); if (result) { apply(result); say(window.osyT('Обложка сборки обновлена')); } } catch {}
  } else if (clearCover) {
    try { apply(await call('profile:cover:clear', clearCover)); } catch {}
  } else if (moveUp || moveDown) {
    try { apply(await call('profile:reorder', { id: moveUp || moveDown, direction: moveUp ? -1 : 1 })); } catch {}
  } else if (profileSettings) openProfileSettings(profileSettings);
  else if (worlds) openWorldManager(worlds);
  else if (repair) {
    const button = e.target.closest('[data-repair]'); button.disabled = true;
    try {
      const result = await call('profile:repair', repair);
      const text = window.osyT('Восстановление завершено · исправлено модов: {{count}}', { count: result.repairedMods });
      say(result.untrackedMods ? `${text} · ${window.osyT('Неотслеживаемых модов: {{count}}', { count: result.untrackedMods })}` : text);
    } catch {} finally { button.disabled = false; $('#bar').hidden = true; }
  } else if (exportId) {
    if (!confirm(window.osyT('В архив попадут файлы профиля и сохранённые миры. Передавайте архив только тем, кому доверяете.'))) return;
    try { const result = await call('profile:export', exportId); if (result) say(window.osyT('Сборка экспортирована: {{file}}', { file: result.file })); }
    catch {}
  } else if (createBackup) {
    try { await call('backup:create', createBackup); say(window.osyT('Резервная копия создана')); }
    catch {}
  } else if (showBackups) {
    await openBackups(showBackups);
  }
  else if (del) {
    if (confirm(window.osyT('Полностью удалить сборку, её файлы, миры и резервные копии?'))) apply(await call('profile:del', { id: del, deleteFiles: true }));
  } else if (e.target.closest('.profile-actions-more')) return;
  else if (card) { state.sel = card.dataset.sel; renderProfiles(); }
};
let settingsProfileId = '';
async function openProfileSettings(id) {
  const p = state.profiles.find(x => x.id === id); if (!p) return;
  const s = p.settings || {};
  settingsProfileId = id;
  $('#profileSettingsTitle').textContent = `${window.osyT('Параметры сборки')}: ${p.name}`;
  try { $('#profilePath').value = await call('profile:path', id); } catch { return; }
  $('#profileRam').value = s.ram || state.s?.ram || 4;
  $('#profileWidth').value = s.width || state.s?.width || 854;
  $('#profileHeight').value = s.height || state.s?.height || 480;
  $('#profileJvmArgs').value = s.jvmArgs || state.s?.jvmArgs || '';
  $('#profileFullscreen').checked = s.fullscreen ?? state.s?.fullscreen ?? false;
  $('#profileSettingsDlg').showModal();
}
$('#profileOpenFolder').onclick = async () => { try { await call('profile:open', settingsProfileId); } catch {} };
$('#profileDeleteFiles').onclick = async () => {
  if (!confirm(window.osyT('Удалить все файлы этой сборки, включая моды и сохранённые миры? Сам профиль останется в списке.'))) return;
  try { await call('profile:delete-files', settingsProfileId); say(window.osyT('Файлы сборки удалены')); } catch {}
};
$('#profileSettingsDelete').onclick = async () => {
  if (!confirm(window.osyT('Полностью удалить сборку, её файлы, миры и резервные копии?'))) return;
  try { apply(await call('profile:del', { id: settingsProfileId, deleteFiles: true })); $('#profileSettingsDlg').close(); say(window.osyT('Сборка и её файлы удалены')); } catch {}
};
$('#profileSettingsCancel').onclick = () => $('#profileSettingsDlg').close();
$('#profileSettingsSave').onclick = async () => {
  try {
    apply(await call('profile:settings:set', { id: settingsProfileId, settings: { ram: +$('#profileRam').value, width: +$('#profileWidth').value, height: +$('#profileHeight').value, jvmArgs: $('#profileJvmArgs').value, fullscreen: $('#profileFullscreen').checked } }));
    $('#profileSettingsDlg').close(); say(window.osyT('Параметры сборки сохранены'));
  } catch {}
};
let worldsProfileId = '';
async function openWorldManager(id) {
  worldsProfileId = id;
  const p = state.profiles.find(x => x.id === id); if (!p) return;
  $('#worldsTitle').textContent = `${window.osyT('Миры')}: ${p.name}`;
  try {
    const worlds = await call('worlds:list', id);
    $('#worldsList').innerHTML = worlds.map(w => `<article class="world-entry"><div><b>${esc(w.name)}</b><span class="muted">${window.osyT('Изменён: {{date}}', { date: esc(new Date(w.modifiedAt).toLocaleString(window.osyLocale())) })} · ${window.osyT('Копий: {{count}}', { count: w.backups.length })}</span></div><div class="world-actions"><button class="ghost" data-world-backup="${esc(w.name)}">${window.osyT('Создать копию')}</button>${w.backups.length ? `<select data-world-restore-select="${esc(w.name)}">${w.backups.map(b => `<option value="${esc(b.id)}">${esc(new Date(b.createdAt).toLocaleString(window.osyLocale()))}</option>`).join('')}</select><button class="ghost" data-world-restore="${esc(w.name)}">${window.osyT('Восстановить')}</button>` : ''}</div></article>`).join('') || `<p class="muted">${window.osyT('Сохранённых миров пока нет.')}</p>`;
    $('#worldsDlg').showModal();
  } catch {}
}
$('#worldsClose').onclick = () => $('#worldsDlg').close();
$('#worldsOpenFolder').onclick = () => call('worlds:open', worldsProfileId);
$('#worldsList').onclick = async e => {
  const backup = e.target.closest('[data-world-backup]')?.dataset.worldBackup;
  const restore = e.target.closest('[data-world-restore]')?.dataset.worldRestore;
  try {
    if (backup) { await call('worlds:backup', { id: worldsProfileId, world: backup }); say(window.osyT('Копия мира создана')); $('#worldsDlg').close(); await openWorldManager(worldsProfileId); }
    if (restore) {
      const select = $(`[data-world-restore-select="${CSS.escape(restore)}"]`);
      if (confirm(window.osyT('Текущий мир перед восстановлением тоже будет сохранён в копиях. Продолжить?'))) { await call('worlds:restore', { id: worldsProfileId, world: restore, backupId: select.value }); say(window.osyT('Мир восстановлен')); $('#worldsDlg').close(); await openWorldManager(worldsProfileId); }
    }
  } catch {}
};
$('#importProfile').onclick = async () => {
  try {
    const result = await call('profile:import');
    if (result) { apply(await call('state')); state.sel = result.profile.id; renderProfiles(); say(window.osyT('Сборка импортирована: {{name}}', { name: result.profile.name })); }
  } catch {}
};
let backupProfileId = '';
async function openBackups(profileId) {
  backupProfileId = profileId;
  const p = state.profiles.find(x => x.id === profileId);
  $('#backupHint').textContent = window.osyT('Копии сборки «{{name}}». Перед восстановлением текущая папка автоматически сохранится как резервная копия.', { name: p?.name || '' });
  try {
    const backups = await call('backup:list', profileId);
    $('#backupList').innerHTML = backups.map(b => `
      <div class="backup-entry">
        <div><b>${esc(new Date(b.createdAt).toLocaleString(window.osyLocale()))}</b><span class="muted">${esc(b.mc)} · ${esc(b.loader)}</span></div>
        <div class="row"><button class="ghost" data-backup-restore="${esc(b.id)}">Восстановить</button><button class="ghost" data-backup-delete="${esc(b.id)}">Удалить</button></div>
      </div>`).join('') || '<p class="muted">Пока нет резервных копий.</p>';
    $('#backupDlg').showModal();
  } catch {}
}
$('#backupClose').onclick = () => $('#backupDlg').close();
$('#backupList').onclick = async e => {
  const restoreId = e.target.closest('[data-backup-restore]')?.dataset.backupRestore;
  const deleteId = e.target.closest('[data-backup-delete]')?.dataset.backupDelete;
  if (restoreId && confirm(window.osyT('Заменить файлы этой сборки выбранной копией? Текущие файлы будут сначала сохранены отдельно.'))) {
    try { await call('backup:restore', { id: backupProfileId, backupId: restoreId }); $('#backupDlg').close(); say(window.osyT('Сборка восстановлена')); }
    catch {}
  } else if (deleteId && confirm(window.osyT('Удалить эту резервную копию без возможности восстановления?'))) {
    try { await call('backup:delete', { id: backupProfileId, backupId: deleteId }); await openBackups(backupProfileId); say(window.osyT('Копия удалена')); }
    catch {}
  }
};
async function launchFromButton(id, buttons) {
  if (!id) return;
  buttons.forEach(button => { button.disabled = true; });
  try { await preflightProfile(id); }
  finally { buttons.forEach(button => { button.disabled = false; }); }
}
$('#playbtn').onclick = () => launchFromButton(state.sel, [$('#playbtn')]);
$('#continuebtn').onclick = () => {
  const recent = state.profiles.find(profile => profile.id === state.lastProfileId)
    || state.profiles.filter(profile => profile.lastPlayed).sort((a, b) => new Date(b.lastPlayed) - new Date(a.lastPlayed))[0];
  if (recent) launchFromButton(recent.id, [$('#continuebtn')]);
};

// ---------- новая сборка ----------
async function loadVersions() {
  if (!state.versions.length) { try { state.versions = await call('versions'); } catch { return; } }
  const all = $('#pall').checked;
  $('#pver').innerHTML = state.versions.filter(v => all || v.type === 'release').map(v => `<option value="${v.id}">${v.id}</option>`).join('');
  updateReleaseDate();
}
function updateReleaseDate() {
  const v = state.versions.find(x => x.id === $('#pver').value);
  if (!v) { $('#releaseDate').textContent = window.osyT('Выберите версию, чтобы увидеть дату релиза'); return; }
  const lang = window.osyLocale();
  const date = v.releaseTime ? new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(v.releaseTime)) : '—';
  const type = v.type === 'release' ? window.osyT('Релиз') : v.type === 'snapshot' ? window.osyT('Снапшот') : v.type;
  $('#releaseDate').textContent = `${type} · ${date}`;
}
$('#new').onclick = async () => { $('#dlg').showModal(); await loadVersions(); };
$('#pall').onchange = loadVersions;
$('#pver').onchange = updateReleaseDate;
$('#language').addEventListener('change', () => { updateReleaseDate(); renderProfiles(); });
$('#pcancel').onclick = () => $('#dlg').close();
$('#pok').onclick = async () => {
  const mc = $('#pver').value;
  if (!mc) return;
  const v = state.versions.find(x => x.id === mc);
  const button = $('#pok');
  button.disabled = true;
  try {
    const result = await call('profile:add', { name: $('#pname').value.trim() || `Minecraft ${mc}`, mc, type: v.type, loader: $('#ploader').value });
    apply(result);
    showConnectionModStatus(result.connectivity);
    $('#dlg').close();
  } catch (error) {
    say(error?.message || 'Не удалось создать сборку');
    notify('Не удалось создать сборку', error?.message || '', { force: true });
  } finally { button.disabled = false; }
};

// ---------- моды ----------
const CATS = [
  { n: 'Все' }, { n: 'Хорроры', q: 'horror' }, { n: 'Оптимизация', c: 'optimization' },
  { n: 'Технологии', c: 'technology' }, { n: 'Магия', c: 'magic' }, { n: 'Приключения', c: 'adventure' },
  { n: 'Мобы', c: 'mobs' }, { n: 'Миры', c: 'worldgen' }, { n: 'Декор', c: 'decoration' },
];
let cat = CATS[0];
$('#chips').innerHTML = CATS.map((c, i) => `<button class="chip ${i ? '' : 'on'}" data-i="${i}">${c.n}</button>`).join('');
$('#chips').onclick = e => {
  if (e.target.dataset.i === undefined) return;
  cat = CATS[e.target.dataset.i];
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === e.target));
  searchMods();
};
let timer;
$('#q').oninput = () => { clearTimeout(timer); timer = setTimeout(searchMods, 350); };
$('#mprof').onchange = () => { searchMods(); listInstalled(); };
const curProfile = () => state.profiles.find(p => p.id === $('#mprof').value);

async function searchMods() {
  const p = curProfile();
  if (!p) { $('#results').innerHTML = emptyStateMarkup(window.osyT('Сборка пока не выбрана'), window.osyT('Создайте сборку на вкладке «Игра», чтобы искать и устанавливать моды.')); return; }
  if (p.loader === 'vanilla') { $('#results').innerHTML = `<p class="muted">${window.osyT('У Vanilla нет модов. Создайте сборку с Fabric, Forge, NeoForge или Quilt.')}</p>`; return; }
  say(window.osyT('Ищу…'));
  const q = [$('#q').value, cat.q].filter(Boolean).join(' ');
  try {
    const [hits, featured] = await Promise.all([
      call('mods:search', { q, cat: cat.c, mc: p.mc, loader: p.loader }),
      call('mods:featured', { mc: p.mc, loader: p.loader }).catch(() => []),
    ]);
    const authorMods = cat === CATS[0]
      ? featured.filter(h => !q || `${h.title} ${h.desc}`.toLowerCase().includes(q.toLowerCase()))
      : [];
    const authorIds = new Set(authorMods.map(h => h.id));
    const ordered = [...authorMods, ...hits.filter(h => !authorIds.has(h.id))];
    $('#results').innerHTML = ordered.map(h => `
      <div class="mod">
        <img src="${esc(h.icon || '')}" alt="">
        <div class="info"><b>${esc(h.title)}${h.author ? ' <span class="author-badge">от Автора</span>' : ''}</b><p>${esc(h.desc)}</p></div>
        <button class="ghost icon-label mod-install" data-id="${esc(h.id)}" ${h.author && !h.compatible ? 'disabled title="Нет версии для этой сборки"' : ''}>${h.author && !h.compatible ? `<span>${window.osyT('Нет версии')}</span>` : `<img class="ui-action-icon" src="icons/download.svg" alt="" aria-hidden="true"><span>${window.osyT('Установить')}</span>`}</button>
      </div>`).join('') || '<p class="muted">Ничего не найдено.</p>';
    say(window.osyT('Найдено: {{count}}', { count: ordered.length }));
  } catch {}
}
$('#results').onclick = async e => {
  const button = e.target.closest('button[data-id]');
  const id = button?.dataset.id;
  if (!id || !$('#results').contains(button)) return;
  const label = button.querySelector('span');
  button.disabled = true; if (label) label.textContent = window.osyT('Загрузка…');
  try {
    const f = await call('mods:install', { pid: $('#mprof').value, project: id });
    if (label) label.textContent = window.osyT('Установлено'); say(window.osyT('Установлено: {{name}}', { name: f })); listInstalled();
  } catch (error) {
    button.disabled = false; if (label) label.textContent = window.osyT('Установить');
    const message = error?.message || 'Не удалось установить мод';
    $('#bar').hidden = true;
    say(message); notify('Ошибка установки мода', message, { force: true });
  }
};
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' МБ' : Math.max(1, Math.round(b / 1024)) + ' КБ';
let listSeq = 0;
async function listInstalled() {
  const p = curProfile(), seq = ++listSeq;
  if (!p) {
    $('#installed').innerHTML = emptyStateMarkup(window.osyT('Нет активной сборки'), window.osyT('Установленные моды появятся здесь после создания профиля.'));
    $('#modsCount').textContent = '0';
    $('#modsUpdateAll').disabled = true;
    $('#modsUpdateAll').textContent = window.osyT('Обновить все');
    return;
  }
  let files;
  try { files = await call('mods:list', p.id); }
  catch (error) {
    if (seq !== listSeq) return;
    $('#installed').innerHTML = `<p class="muted">${esc(error?.message || window.osyT('Не удалось загрузить список модов.'))}</p>`;
    $('#modsCount').textContent = '—';
    $('#modsUpdateAll').disabled = true;
    $('#modsUpdateAll').textContent = window.osyT('Обновить все');
    return;
  }
  if (seq !== listSeq) return;
  $('#modsCount').textContent = files.length;
  const draw = available => {
    $('#installed').innerHTML = files.map(m => {
      const update = available.get(m.file);
      const name = m.file.replace(/\.disabled$/i, '');
      const info = m.project ? (update ? window.osyT('Доступна версия {{version}}', { version: esc(update.version) }) : window.osyT('Текущая версия: {{version}}', { version: esc(m.version || window.osyT('Неизвестна')) })) : window.osyT('Не отслеживается Modrinth');
      return `<div class="card installed-mod${m.disabled ? ' disabled' : ''}"><div><b>${esc(name)}</b><span class="muted">${info} · ${fmtSize(m.size)}${m.disabled ? ' · ' + window.osyT('Выключен') : ''}</span></div><div class="row">${update ? `<button class="ghost" data-update-project="${esc(update.project)}" data-update-version="${esc(update.versionId)}">${window.osyT('Обновить')}</button>` : ''}${m.project ? `<button class="ghost" data-mod-history="${esc(m.project)}">${window.osyT('История')}</button>` : ''}<button class="ghost" data-toggle="${esc(m.file)}">${window.osyT(m.disabled ? 'Включить' : 'Выключить')}</button><button class="ghost" data-rm="${esc(m.file)}">${window.osyT('Удалить')}</button></div></div>`;
    }).join('') || `<p class="muted">${window.osyT('Пока ничего.')}</p>`;
  };
  const untracked = files.filter(m => !m.project).length;
  $('#modsUpdateNote').textContent = untracked
    ? window.osyT('Сборка не отслеживается: {{count}} мод(а) добавлено вручную или раньше; версия Modrinth неизвестна. Автообновление работает для модов, установленных через лаунчер.', { count: untracked })
    : window.osyT('Автообновление проверяет моды, установленные через лаунчер, и учитывает версию Minecraft и загрузчик.');
  draw(new Map());
  $('#modsUpdateAll').disabled = true;
  $('#modsUpdateAll').textContent = window.osyT('Проверяю обновления…');
  let updates;
  try { updates = await call('mods:updates', p.id); }
  catch (error) {
    if (seq !== listSeq) return;
    $('#modsUpdateAll').disabled = false;
    $('#modsUpdateAll').textContent = window.osyT('Повторить проверку');
    $('#modsUpdateNote').textContent = error?.message || window.osyT('Не удалось проверить обновления.');
    return;
  }
  if (seq !== listSeq) return;
  draw(new Map(updates.map(u => [u.file, u])));
  $('#modsUpdateAll').disabled = !updates.length;
  $('#modsUpdateAll').textContent = updates.length ? `${window.osyT('Обновить все')} (${updates.length})` : window.osyT('Всё обновлено');
}
$('#modsFolder').onclick = () => curProfile() && call('mods:folder', curProfile().id);
$('#installed').onclick = async e => {
  const update = e.target.closest('[data-update-project]');
  if (update) {
    update.disabled = true; update.textContent = '…';
    try { const file = await call('mods:update', { pid: $('#mprof').value, project: update.dataset.updateProject, versionId: update.dataset.updateVersion }); say(window.osyT('Мод обновлён: {{name}}', { name: file })); await listInstalled(); }
    catch { update.disabled = false; update.textContent = window.osyT('Обновить'); }
    return;
  }
  const tg = e.target.closest('[data-toggle]');
  if (tg) { try { await call('mods:toggle', { pid: $('#mprof').value, file: tg.dataset.toggle }); } catch {} return listInstalled(); }
  const remove = e.target.closest('[data-rm]');
  if (!remove) return;
  if (!confirm(window.osyT('Удалить мод {{name}}?', { name: remove.dataset.rm }))) return;
  try { await call('mods:remove', { pid: $('#mprof').value, file: remove.dataset.rm }); sfx.ok(); } catch {}
  listInstalled();
};
$('#modsUpdateAll').onclick = async () => {
  const button = $('#modsUpdateAll');
  button.disabled = true;
  try {
    const updates = await call('mods:updates', $('#mprof').value);
    let done = 0;
    for (const item of updates) {
      button.textContent = window.osyT('Обновлено {{done}}/{{total}}', { done, total: updates.length });
      await call('mods:update', { pid: $('#mprof').value, project: item.project, versionId: item.versionId });
      done++;
    }
    say(updates.length ? window.osyT('Обновлено модов: {{count}}', { count: done }) : window.osyT('Обновлений нет'));
  } catch {}
  await listInstalled();
};
async function openModHistory(project) {
  try {
    const entries = await call('mods:history', { pid: $('#mprof').value, project });
    $('#modHistoryList').innerHTML = entries.map(h => `<article class="history-entry"><div><b>${window.osyT('Версия {{version}}', { version: esc(h.version) })}</b><span class="muted">${esc(new Date(h.updatedAt).toLocaleString(window.osyLocale()))}</span></div><button class="ghost" data-mod-project="${esc(project)}" data-mod-rollback="${esc(h.id)}">${window.osyT('Откатить')}</button></article>`).join('') || `<p class="muted">${window.osyT('История версий пока пуста.')}</p>`;
    $('#modHistoryDlg').showModal();
  } catch {}
}
$('#modHistoryClose').onclick = () => $('#modHistoryDlg').close();
$('#modHistoryList').onclick = async e => {
  const rollback = e.target.closest('[data-mod-rollback]');
  const id = rollback?.dataset.modRollback;
  if (!id || !confirm(window.osyT('Вернуть выбранную версию мода?'))) return;
  try { const file = await call('mods:rollback', { pid: $('#mprof').value, project: rollback.dataset.modProject, historyId: id }); $('#modHistoryDlg').close(); say(window.osyT('Восстановлена версия мода: {{name}}', { name: file })); await listInstalled(); }
  catch {}
};
$('#installed').addEventListener('click', e => {
  const history = e.target.closest('[data-mod-history]');
  if (history) openModHistory(history.dataset.modHistory);
});

// ---------- редактор скина: макет ----------
// [название, ширина, высота, глубина, u, v] — раскладка текстуры 64×64
const PARTS = [
  ['Голова', 8, 8, 8, 0, 0], ['Голова · слой', 8, 8, 8, 32, 0],
  ['Тело', 8, 12, 4, 16, 16], ['Тело · слой', 8, 12, 4, 16, 32],
  ['Правая рука', 4, 12, 4, 40, 16], ['Правая рука · слой', 4, 12, 4, 40, 32],
  ['Левая рука', 4, 12, 4, 32, 48], ['Левая рука · слой', 4, 12, 4, 48, 48],
  ['Правая нога', 4, 12, 4, 0, 16], ['Правая нога · слой', 4, 12, 4, 0, 32],
  ['Левая нога', 4, 12, 4, 16, 48], ['Левая нога · слой', 4, 12, 4, 0, 48],
];
const faces = (w, h, d, u, v) => [
  ['сверху', u + d, v, w, d], ['снизу', u + d + w, v, w, d], ['справа', u, v + d, d, h],
  ['спереди', u + d, v + d, w, h], ['слева', u + d + w, v + d, d, h], ['сзади', u + d + w + d, v + d, w, h],
];
const REG = PARTS.flatMap(([n, ...g]) => faces(...g).map(([f, x, y, w, h]) => ({ n, f, x, y, w, h })));
const regionAt = (x, y) => REG.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);

const cv = $('#cv'), cx = cv.getContext('2d', { willReadFrequently: true });
const gc = $('#grid'), g = gc.getContext('2d'), K = 8;
const pv = $('#pv'), pc = pv.getContext('2d');
let erase = false, down = false; const undo = [];

function drawGrid() {
  g.clearRect(0, 0, 512, 512);
  if (!$('#showgrid').checked) return;
  g.fillStyle = 'rgba(8,10,16,.78)'; g.fillRect(0, 0, 512, 512);
  REG.forEach(r => g.clearRect(r.x * K, r.y * K, r.w * K, r.h * K));
  g.font = '11px "Segoe UI", Arial, sans-serif';
  REG.forEach(r => {
    const layer = r.n.includes('слой');
    g.strokeStyle = layer ? 'rgba(147,197,253,.4)' : 'rgba(59,130,246,.95)';
    g.strokeRect(r.x * K + .5, r.y * K + .5, r.w * K - 1, r.h * K - 1);
    if (r.f === 'спереди') { g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(window.osyT(r.n.replace(' · слой', '')) + (r.n.includes('слой') ? window.osyT(' (слой)') : ''), r.x * K + 4, r.y * K + 14); }
  });
}
const FRONT = [[8,8,8,8,4,0],[20,20,8,12,4,8],[44,20,4,12,0,8],[36,52,4,12,12,8],[4,20,4,12,4,20],[20,52,4,12,8,20],
               [40,8,8,8,4,0],[20,36,8,12,4,8],[44,36,4,12,0,8],[52,52,4,12,12,8],[4,36,4,12,4,20],[4,52,4,12,8,20]];
function preview() { pc.clearRect(0, 0, 16, 32); FRONT.forEach(([sx, sy, w, h, dx, dy]) => pc.drawImage(cv, sx, sy, w, h, dx, dy, w, h)); }
const pos = e => { const r = gc.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * 64), Math.floor((e.clientY - r.top) / r.height * 64)]; };
const snap = () => { undo.push(cx.getImageData(0, 0, 64, 64)); if (undo.length > 40) undo.shift(); };
const hex = n => n.toString(16).padStart(2, '0');

function paint(e) {
  const [x, y] = pos(e);
  if (!regionAt(x, y)) return;
  if (erase) cx.clearRect(x, y, 1, 1); else { cx.fillStyle = $('#color').value; cx.fillRect(x, y, 1, 1); }
  preview();
}
gc.onmousedown = e => {
  if (e.button === 2) return;
  down = true; snap(); paint(e);
};
gc.onmousemove = e => {
  const [x, y] = pos(e), r = regionAt(x, y);
  $('#hover').textContent = r ? window.osyT('{{part}} · {{face}}', { part: window.osyT(r.n), face: window.osyT(r.f) }) : window.osyT('Эта область не используется');
  if (down) paint(e);
};
gc.oncontextmenu = e => {
  e.preventDefault();
  const [x, y] = pos(e), d = cx.getImageData(x, y, 1, 1).data;
  if (d[3]) $('#color').value = '#' + hex(d[0]) + hex(d[1]) + hex(d[2]);
};
const stopPainting = () => { down = false; };
window.addEventListener('mouseup', stopPainting);
window.addEventListener('blur', stopPainting);
window.addEventListener('keydown', e => {
  const target = e.target;
  const editingText = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
  if ($('#skin').hidden || editingText || !e.ctrlKey || e.key.toLowerCase() !== 'z' || !undo.length) return;
  e.preventDefault();
  cx.putImageData(undo.pop(), 0, 0);
  preview();
});
$('#showgrid').onchange = drawGrid;
$('#eraser').onclick = e => { erase = !erase; e.target.textContent = window.osyT(erase ? 'Кисть' : 'Ластик'); };
$('#undo').onclick = () => { if (undo.length) { cx.putImageData(undo.pop(), 0, 0); preview(); } };
$('#clear').onclick = () => { snap(); cx.clearRect(0, 0, 64, 64); preview(); };
$('#base').onclick = () => {
  snap(); cx.fillStyle = '#b98e6a';
  REG.filter(r => !r.n.includes('слой')).forEach(r => cx.fillRect(r.x, r.y, r.w, r.h));
  preview();
};
$('#sopen').onclick = async () => {
  const url = await call('skin:open');
  if (!url) return;
  const img = new Image();
  img.onload = () => { snap(); cx.clearRect(0, 0, 64, 64); cx.drawImage(img, 0, 0); preview(); };
  img.src = url;
};
$('#ssave').onclick = () => call('skin:save', cv.toDataURL('image/png'));
$('#supload').onclick = async () => {
  try { await call('skin:upload', { dataUrl: cv.toDataURL('image/png'), variant: $('#variant').value }); say(window.osyT('Скин загружен')); } catch {}
};
drawGrid(); preview();

// ---------- друзья ----------
const unread = {};
async function showFriends() {
  const hasProfiles = setProfileOptions($('#worldProfile'), state.profiles, window.osyT('Создайте сборку, чтобы поделиться миром'), state.sel);
  $('#worldShare').disabled = !hasProfiles;
  $('#worldShareStatus').textContent = hasProfiles ? '' : window.osyT('Сначала создайте сборку на вкладке «Игра».');
  try {
    const current = await call('state');
    const activeProfile = current.profiles.find(profile => profile.name === current.gamePresence?.profile);
    if (activeProfile) $('#worldProfile').value = activeProfile.id;
    const credentials = socialCredentials();
    if (credentials.url && credentials.key) {
      await window.osySocial.connect({ ...credentials, username: current.s.socialUsername || current.account?.name || 'Player' });
      window.dispatchEvent(new CustomEvent('osy-game-state', { detail: current.gamePresence || { playing: false } }));
      socialItems = await window.osySocial.list();
      socialConnected = true;
      setSocialStatus('Подключено');
      noteSocialSnapshot(socialItems);
    } else {
      socialConnected = false;
      socialItems = [];
      setSocialStatus(window.osyT('Сервер друзей не настроен'));
    }
  } catch (error) {
    socialConnected = false;
    socialItems = [];
    setSocialStatus(String(error.message || error));
  }
  renderFriends();
}
let socialItems = [];
let previousSocialItems = [];
let socialConnected = false;
let socialSnapshotReady = false;
const socialPresence = {};
function setSocialStatus(text) {
  $('#socialStatus').textContent = text;
  $('#socialFriendsStatus').textContent = text;
  const friendCode = window.osySocial?.profile?.friend_code || '';
  $('#socialFriendId').textContent = friendCode || (socialConnected ? 'Создаю код…' : window.osyT('Сервер друзей не настроен'));
  $('#socialSettingsFriendId').textContent = friendCode || '—';
  $('#socialCopyFriendId').disabled = $('#socialCopySettingsId').disabled = !friendCode;
  $('#socialFriendCode').disabled = !socialConnected;
  $('#socialAddFriend').disabled = !socialConnected;
}
function renderFriends() {
  const friendCount = socialItems.filter(f => f.kind === 'friend').length;
  $('#friendCount').textContent = window.osyT('{{count}} друзей', { count: friendCount });
  $('#flist').innerHTML = !socialConnected ? `
    <div class="friends-empty social-empty"><span class="friends-empty-icon">♧</span><h3>${window.osyT('Сервер друзей не настроен')}</h3><p>${window.osyT('Социальный сервер нужно подключить один раз при сборке лаунчера.')}</p><button class="ghost" data-social-settings>${window.osyT('Открыть настройки')}</button></div>` : socialItems.length ? socialItems.map(f => {
    const status = f.kind === 'friend' ? (f.worldAvailable ? 'В игре (открыт для друзей)' : f.playing ? window.osyT('Играет') : f.online ? window.osyT('В сети') : window.osyT('Не в сети')) : f.kind === 'incoming' ? window.osyT('Заявка в друзья') : window.osyT('Ожидает ответа');
    return `
    <article class="friend-entry social-entry">
      <div class="friend-avatar" aria-hidden="true">${esc((f.nick || '?').trim().slice(0, 1).toUpperCase())}</div>
      <div class="friend-details">
        <div class="friend-name-row"><b>${esc(f.nick)}</b><span class="pill ${f.kind === 'friend' && f.online ? 'on' : ''}">${status}</span></div>
        <div class="friend-meta"><span>${f.playing ? `${window.osyT('Сборка')}: ${esc(f.gameProfile || f.game || '')}` : `${window.osyT('Код')}: ${esc(f.code)}`}</span></div>
      </div>
      <div class="friend-actions">
        ${f.kind === 'friend' ? `${f.worldAvailable ? `<button class="primary" data-social-join="${esc(f.id)}">Присоединиться</button>` : ''}<button class="ghost icon-label" data-social-chat="${esc(f.id)}"><img class="ui-action-icon" src="icons/messages.svg" alt="" aria-hidden="true"><span>${window.osyT('Чат')}</span>${unread[f.id] ? `<span class="chat-badge">${unread[f.id]}</span>` : ''}</button><button class="ghost icon-action" data-social-profile="${esc(f.id)}" title="${window.osyT('Профиль')}" aria-label="${window.osyT('Профиль')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0"/></svg></button><button class="ghost icon-action" data-social-remove="${esc(f.id)}" title="${window.osyT('Удалить')}" aria-label="${window.osyT('Удалить')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>` : f.kind === 'incoming' ? `<button class="primary" data-social-accept="${esc(f.requestId)}">${window.osyT('Принять')}</button><button class="ghost icon-action" data-social-decline="${esc(f.requestId)}" title="${window.osyT('Отклонить')}" aria-label="${window.osyT('Отклонить')}">×</button>` : `<button class="ghost" disabled>${window.osyT('Ожидает ответа')}</button><button class="ghost icon-action" data-social-cancel="${esc(f.id)}" title="${window.osyT('Отменить')}" aria-label="${window.osyT('Отменить')}">×</button>`}
      </div>
    </article>`;
  }).join('') : `
    <div class="friends-empty"><span class="friends-empty-icon"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="18" cy="16" r="7"/><path d="M5 39v-3a13 13 0 0 1 26 0v3M33 12a7 7 0 0 1 0 13M36 30a10 10 0 0 1 7 9"/><path d="M34 17h9m-4.5-4.5v9"/></svg></span><h3>${window.osyT('Пока нет друзей')}</h3><p>${window.osyT('Отправьте другу свой код или добавьте его код справа.')}</p></div>`;
}

function noteSocialSnapshot(list) {
  const next = Array.isArray(list) ? list : [];
  if (socialSnapshotReady) {
    const incomingBefore = new Set(previousSocialItems.filter(item => item.kind === 'incoming').map(item => item.id));
    for (const item of next) {
      if (item.kind === 'incoming' && !incomingBefore.has(item.id)) {
        notify(window.osyT('Заявка в друзья'), item.nick, { onclick: () => document.querySelector('nav button[data-tab="friends"]')?.click() });
      }
      if (item.kind === 'friend') {
        const previous = socialPresence[item.id];
        if (prefs.notifyFriends && previous === false && item.online) {
          sfx.online();
          notify(window.osyT('Друг в сети'), item.nick, { onclick: () => document.querySelector('nav button[data-tab="friends"]')?.click() });
        }
        socialPresence[item.id] = item.online;
      }
    }
    for (const id of Object.keys(socialPresence)) if (!next.some(item => item.kind === 'friend' && item.id === id)) delete socialPresence[id];
  } else {
    next.filter(item => item.kind === 'friend').forEach(item => { socialPresence[item.id] = item.online; });
    socialSnapshotReady = true;
  }
  previousSocialItems = next.map(item => ({ ...item }));
}

window.addEventListener('osy-social', event => {
  const detail = event.detail || {};
  if (detail.type === 'status') setSocialStatus(detail.status?.connected ? 'Подключено' : 'Не подключено');
  if (detail.type === 'list') {
    socialConnected = true;
    socialItems = detail.list || [];
    noteSocialSnapshot(socialItems);
    renderFriends();
  }
  if (detail.type === 'presence') {
    const item = socialItems.find(friend => friend.kind === 'friend' && friend.id === detail.id);
    if (item) {
      item.online = detail.online; item.playing = detail.playing;
      item.status = detail.status;
      item.nodeId = detail.nodeId;
      item.gameProfile = detail.profile; item.game = detail.game;
      item.worldAvailable = detail.worldAvailable; item.pack = detail.pack;
      renderFriends();
    }
  }
  if (detail.type === 'world-sharing') $('#worldShareStatus').textContent = detail.active ? 'Мир доступен друзьям.' : detail.waitingForLan ? 'P2P-узел готов. Ожидаю объявление Minecraft LAN…' : '';
  if (detail.type === 'world-error') say(String(detail.error || 'Ошибка P2P-туннеля'));
  if (detail.type === 'message') {
    const message = detail.message;
    const friend = socialItems.find(item => item.id === message.senderId && item.kind === 'friend');
    if (!friend) return;
    const viewMessage = { ...message, me: false };
    if ($('#chatDlg').open && chatFriend === friend.id) {
      $('#chatLog').insertAdjacentHTML('beforeend', chatBubble(viewMessage));
      $('#chatLog').scrollTop = 1e9;
      if (document.hasFocus()) { sfx.msg(); return; }
    } else unread[friend.id] = (unread[friend.id] || 0) + 1;
    sfx.msg();
    notify(friend.nick, viewMessage.text.slice(0, 80), { onclick: () => openChat(friend.id) });
    if (!$('#friends').hidden) renderFriends();
  }
  if (detail.type === 'error') setSocialStatus(String(detail.error || 'Проблема соединения'));
});

// ---------- чат ----------
let chatFriend = null;
const hhmm = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function chatBubble(m) { return `<div class="chat-msg${m.me ? ' me' : ''}">${esc(m.text)}<small>${hhmm(m.ts)}</small></div>`; }
async function openChat(id) {
  const f = socialItems.find(x => x.id === id && x.kind === 'friend'); if (!f) return;
  chatFriend = id; unread[id] = 0; renderFriends();
  $('#chatTitle').textContent = f.nick;
  $('#chatAvatar').textContent = String(f.nick || '?').trim().slice(0, 1).toLocaleUpperCase();
  $('#chatEmojiTray').hidden = true;
  const h = await window.osySocial.history(id).catch(() => []);
  $('#chatLog').innerHTML = h.map(chatBubble).join('');
  $('#chatDlg').showModal();
  $('#chatLog').scrollTop = 1e9; $('#chatInput').focus();
}
async function sendChat() {
  const text = $('#chatInput').value.trim();
  if (!text || !chatFriend) return;
  $('#chatSend').disabled = true;
  try {
    const m = await window.osySocial.sendMessage(chatFriend, text);
    $('#chatInput').value = ''; $('#chatLog').insertAdjacentHTML('beforeend', chatBubble(m)); $('#chatLog').scrollTop = 1e9;
  } catch {} finally { $('#chatSend').disabled = false; $('#chatInput').focus(); }
}
$('#chatSend').onclick = sendChat;
$('#chatInput').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } };
$('#chatEmoji').onclick = () => { $('#chatEmojiTray').hidden = !$('#chatEmojiTray').hidden; };
$('#chatEmojiTray').onclick = e => {
  const emoji = e.target.closest('button')?.textContent;
  if (!emoji) return;
  const input = $('#chatInput'), start = input.selectionStart, end = input.selectionEnd;
  input.setRangeText(emoji, start, end, 'end'); input.focus();
};
$('#chatClose').onclick = () => { chatFriend = null; $('#chatDlg').close(); };
$('#chatDlg').addEventListener('close', () => { chatFriend = null; });
$('#flist').onclick = async e => {
  if (e.target.closest('[data-social-settings]')) { document.querySelector('nav button[data-tab="settings"]')?.click(); return; }
  const open = e.target.closest('[data-social-chat]');
  if (open) { openChat(open.dataset.socialChat); return; }
  const profileView = e.target.closest('[data-social-profile]');
  if (profileView) {
    const friend = socialItems.find(item => item.id === profileView.dataset.socialProfile);
    if (friend) openProfilePage(friend);
    return;
  }
  const accept = e.target.closest('[data-social-accept]');
  const decline = e.target.closest('[data-social-decline]');
  const cancel = e.target.closest('[data-social-cancel]');
  const remove = e.target.closest('[data-social-remove]');
  const join = e.target.closest('[data-social-join]');
  if (join) {
    const friend = socialItems.find(item => item.id === join.dataset.socialJoin);
    join.disabled = true; say(`Подготавливаюсь к подключению к миру ${friend?.gameProfile || friend?.nick || 'друга'}…`);
    try { await window.osySocial.joinWorld(friend); }
    catch (error) { say(String(error.message || error)); sfx.err(); }
    finally { join.disabled = false; $('#bar').hidden = true; }
    return;
  }
  try {
    if (accept || decline) socialItems = await window.osySocial.respond((accept || decline).dataset[accept ? 'socialAccept' : 'socialDecline'], !!accept);
    else if (cancel || remove) {
      const item = socialItems.find(f => f.id === (cancel || remove).dataset[cancel ? 'socialCancel' : 'socialRemove']);
      if (item) socialItems = await window.osySocial.remove(item);
    } else return;
    noteSocialSnapshot(socialItems);
    renderFriends();
  } catch (error) { say(String(error.message || error)); }
};

// ---------- страница профиля ----------
let currentProfileView = null;
let profileThemeKey = 'osy-profile-theme';
let profileTheme = { accent: '#8b5cf6', bgColor: '#0f0f1a' };

function loadProfileTheme() {
  try {
    const saved = localStorage.getItem(profileThemeKey);
    if (saved) profileTheme = JSON.parse(saved);
  } catch {}
  return profileTheme;
}

function saveProfileTheme(theme, preset = '') {
  profileTheme = { ...profileTheme, ...theme };
  if (preset !== undefined) profileTheme.preset = preset;
  localStorage.setItem(profileThemeKey, JSON.stringify(profileTheme));
  applyProfileTheme(profileTheme.preset);
}

function applyProfileTheme(preset = profileTheme.preset || '') {
  const root = document.documentElement;
  root.style.setProperty('--profile-accent', profileTheme.accent);
  root.style.setProperty('--profile-bg', profileTheme.bgColor);
  if ($('#profileAccent')) $('#profileAccent').value = profileTheme.accent;
  if ($('#profileBgColor')) $('#profileBgColor').value = profileTheme.bgColor;
  document.querySelectorAll('#profileThemePresets .theme-swatch').forEach(b => {
    b.classList.toggle('on', preset === b.dataset.preset);
  });
}

function openProfilePage(friend = null) {
  currentProfileView = friend;
  openTab('profile');
  renderProfilePage();
}

function renderProfilePage() {
  if (!$('#profileName')) return; // Safety check
  
  const isOwnProfile = !currentProfileView;
  let savedProfile = null;
  try {
    savedProfile = JSON.parse(localStorage.getItem('osy-profile-data'));
  } catch {}

  const userData = isOwnProfile ? {
    name: savedProfile?.name || state.account?.name || state.s?.socialUsername || 'Игрок',
    status: savedProfile?.status || (state.s?.socialUsername ? (window.osyT ? window.osyT('Онлайн') : 'Онлайн') : ''),
    uuid: state.account?.uuid || '',
    bio: savedProfile?.bio || 'Нет описания',
    country: savedProfile?.country || null,
    social: savedProfile?.social || {},
    nameHistory: [],
    badges: [],
    stats: { profiles: state.profiles ? state.profiles.length : 0, hours: 0, views: 0, likes: 0 }
  } : {
    name: currentProfileView.nick || 'Друг',
    status: currentProfileView.online ? (window.osyT ? window.osyT('Онлайн') : 'Онлайн') : (window.osyT ? window.osyT('Офлайн') : 'Офлайн'),
    uuid: currentProfileView.code || '',
    bio: currentProfileView.bio || 'Нет описания',
    country: currentProfileView.country || null,
    social: currentProfileView.social || {},
    nameHistory: [],
    badges: [],
    stats: { profiles: 0, hours: 0, views: 0, likes: 0 }
  };

  if ($('#profileName')) $('#profileName').textContent = userData.name;
  if ($('#profileStatus')) $('#profileStatus').textContent = userData.status;
  if ($('#profileUuid')) $('#profileUuid').textContent = userData.uuid ? `UUID: ${userData.uuid}` : '';
  if ($('#profileBio')) $('#profileBio').textContent = userData.bio;
  if ($('#statProfiles')) $('#statProfiles').textContent = userData.stats.profiles;
  if ($('#statHours')) $('#statHours').textContent = userData.stats.hours;
  if ($('#statViews')) $('#statViews').textContent = userData.stats.views;
  if ($('#statLikes')) $('#statLikes').textContent = userData.stats.likes;

  // Avatar
  const avatarImg = $('#profileAvatarImg');
  const avatarLetter = $('#profileAvatarLetter');
  if (avatarImg && avatarLetter) {
    if (isOwnProfile && state.avatar) {
      avatarImg.src = state.avatar;
      avatarImg.hidden = false;
      avatarLetter.hidden = true;
    } else {
      avatarImg.hidden = true;
      avatarLetter.hidden = false;
      avatarLetter.textContent = userData.name.charAt(0).toUpperCase();
    }
  }

  // Country
  const countryDiv = $('#profileCountry');
  if (countryDiv && userData.country) {
    countryDiv.hidden = false;
    if ($('#profileCountryFlag')) $('#profileCountryFlag').textContent = getCountryFlag(userData.country);
    if ($('#profileCountryName')) $('#profileCountryName').textContent = userData.country;
  } else if (countryDiv) {
    countryDiv.hidden = true;
  }

  // Social links
  const socialLinksDiv = $('#profileSocialLinks');
  if (socialLinksDiv && Object.keys(userData.social).length > 0) {
    socialLinksDiv.hidden = false;
    const socialLinksGrid = $('#socialLinksGrid');
    if (socialLinksGrid) {
      socialLinksGrid.innerHTML = Object.entries(userData.social)
        .filter(([_, value]) => value)
        .map(([platform, username]) => `<a href="#" class="social-link" data-platform="${platform}">${getSocialIcon(platform)} ${username}</a>`)
        .join('');
    }
  } else if (socialLinksDiv) {
    socialLinksDiv.hidden = true;
  }

  // Name history
  const nameHistoryDiv = $('#profileNameHistory');
  if (nameHistoryDiv && userData.nameHistory && userData.nameHistory.length > 0) {
    nameHistoryDiv.hidden = false;
    const nameHistoryList = $('#nameHistoryList');
    if (nameHistoryList) {
      nameHistoryList.innerHTML = userData.nameHistory
        .map(entry => `<div class="name-history-entry"><span>${esc(entry.name)}</span><small class="muted">${esc(new Date(entry.date).toLocaleDateString())}</small></div>`)
        .join('');
    }
  } else if (nameHistoryDiv) {
    nameHistoryDiv.hidden = true;
  }

  // Badges
  const badgesDiv = $('#profileBadges');
  if (badgesDiv && userData.badges && userData.badges.length > 0) {
    badgesDiv.hidden = false;
    const badgesList = $('#badgesList');
    if (badgesList) {
      badgesList.innerHTML = userData.badges
        .map(badge => `<span class="badge" title="${esc(badge.description)}">${esc(badge.icon)}</span>`)
        .join('');
    }
  } else if (badgesDiv) {
    badgesDiv.hidden = true;
  }

  // Theme card and edit button - only for own profile
  const themeCard = $('#profileThemeCard');
  const editBtn = $('#editProfileBtn');
  if (themeCard && editBtn) {
    if (isOwnProfile) {
      themeCard.hidden = false;
      editBtn.hidden = false;
      loadProfileTheme();
    } else {
      themeCard.hidden = true;
      editBtn.hidden = true;
    }
  }
}

function getCountryFlag(country) {
  const flags = {
    'Germany': '🇩🇪',
    'Russia': '🇷🇺',
    'USA': '🇺🇸',
    'United States': '🇺🇸',
    'UK': '🇬🇧',
    'United Kingdom': '🇬🇧',
    'France': '🇫🇷',
    'Poland': '🇵🇱',
    'Spain': '🇪🇸',
    'Italy': '🇮🇹',
    'Ukraine': '🇺🇦',
    'Japan': '🇯🇵',
    'China': '🇨🇳',
    'Brazil': '🇧🇷',
    'Canada': '🇨🇦',
    'Australia': '🇦🇺',
  };
  return flags[country] || '🌍';
}

function getSocialIcon(platform) {
  const icons = {
    'github': '🐙',
    'spotify': '🎵',
    'twitter': '🐦',
    'discord': '💬',
  };
  return icons[platform.toLowerCase()] || '🔗';
}

// Profile editing
const editProfileBtn = $('#editProfileBtn');
if (editProfileBtn) {
  editProfileBtn.onclick = () => {
    let savedProfile = null;
    try { savedProfile = JSON.parse(localStorage.getItem('osy-profile-data')); } catch {}
    if ($('#editProfileName')) $('#editProfileName').value = savedProfile?.name || state.s?.socialUsername || state.account?.name || '';
    if ($('#editProfileStatus')) $('#editProfileStatus').value = savedProfile?.status || '';
    if ($('#editProfileBio')) $('#editProfileBio').value = savedProfile?.bio || '';
    if ($('#editProfileCountry')) $('#editProfileCountry').value = savedProfile?.country || '';
    if ($('#editProfileGithub')) $('#editProfileGithub').value = savedProfile?.social?.github || '';
    if ($('#editProfileSpotify')) $('#editProfileSpotify').value = savedProfile?.social?.spotify || '';
    if ($('#editProfileTwitter')) $('#editProfileTwitter').value = savedProfile?.social?.twitter || '';
    if ($('#editProfileDiscord')) $('#editProfileDiscord').value = savedProfile?.social?.discord || '';
    const editProfileDlg = $('#editProfileDlg');
    if (editProfileDlg) editProfileDlg.showModal();
  };
}

const editProfileCancel = $('#editProfileCancel');
if (editProfileCancel) {
  editProfileCancel.onclick = () => {
    const editProfileDlg = $('#editProfileDlg');
    if (editProfileDlg) editProfileDlg.close();
  };
}

const editProfileSave = $('#editProfileSave');
if (editProfileSave) {
  editProfileSave.onclick = async () => {
    try {
      const profileData = {
        name: $('#editProfileName')?.value?.trim() || '',
        status: $('#editProfileStatus')?.value?.trim() || '',
        bio: $('#editProfileBio')?.value?.trim() || '',
        country: $('#editProfileCountry')?.value?.trim() || '',
        social: {
          github: $('#editProfileGithub')?.value?.trim() || '',
          spotify: $('#editProfileSpotify')?.value?.trim() || '',
          twitter: $('#editProfileTwitter')?.value?.trim() || '',
          discord: $('#editProfileDiscord')?.value?.trim() || '',
        }
      };
      // Save to config
      await call('config:set', { socialUsername: profileData.name });
      if (state.s) state.s.socialUsername = profileData.name;
      // Save extended profile data
      localStorage.setItem('osy-profile-data', JSON.stringify(profileData));
      const editProfileDlg = $('#editProfileDlg');
      if (editProfileDlg) editProfileDlg.close();
      renderProfilePage();
      say(window.osyT ? window.osyT('Профиль сохранён') : 'Профиль сохранён');
    } catch (error) {
      say(error?.message || (window.osyT ? window.osyT('Не удалось сохранить профиль') : 'Не удалось сохранить профиль'));
    }
  };
}

// Profile theme customization
const profileAccent = $('#profileAccent');
if (profileAccent) {
  profileAccent.oninput = e => saveProfileTheme({ accent: e.target.value }, '');
}

const profileBgColor = $('#profileBgColor');
if (profileBgColor) {
  profileBgColor.oninput = e => saveProfileTheme({ bgColor: e.target.value }, '');
}

const profileThemeReset = $('#profileThemeReset');
if (profileThemeReset) {
  profileThemeReset.onclick = () => {
    saveProfileTheme({ accent: '#8b5cf6', bgColor: '#0f0f1a' }, 'midnight');
    say(window.osyT ? window.osyT('Тема профиля сброшена') : 'Тема профиля сброшена');
  };
}

const profileThemePresets = $('#profileThemePresets');
if (profileThemePresets) {
  profileThemePresets.onclick = e => {
    const preset = e.target.closest('[data-preset]')?.dataset.preset;
    if (preset) {
      const presets = {
        midnight: { accent: '#8b5cf6', bgColor: '#0f0f1a' },
        violet: { accent: '#a78bfa', bgColor: '#13101f' },
        forest: { accent: '#34d399', bgColor: '#0a1a14' },
        sunset: { accent: '#fb923c', bgColor: '#1a120a' },
        ocean: { accent: '#38bdf8', bgColor: '#0a1420' },
        rose: { accent: '#f472b6', bgColor: '#1a0e16' },
        graphite: { accent: '#94a3b8', bgColor: '#111318' },
        amber: { accent: '#fbbf24', bgColor: '#16130a' },
      };
      if (presets[preset]) saveProfileTheme(presets[preset], preset);
    }
  };
}
$('#worldShare').onclick = async () => {
  const profileId = $('#worldProfile').value;
  const button = $('#worldShare'); button.disabled = true;
  $('#worldShareStatus').textContent = 'Запускаю P2P-туннель Minecraft…';
  try {
    const result = await window.osySocial.startWorldShare(profileId);
    const omitted = result.omittedMods ? ` Не получилось сопоставить с Modrinth модов: ${result.omittedMods}.` : '';
    const route = `P2P NodeId: ${result.p2p?.nodeId || 'неизвестен'} · LAN-порт ${result.port || 'ожидание объявления'}.`;
    $('#worldShareStatus').textContent = `${route} Minecraft ${result.mc}, ${result.loader}.${omitted}`;
    say('Мир опубликован. Друг может нажать «Подключиться».'); sfx.ok();
  } catch (error) { $('#worldShareStatus').textContent = String(error.message || error); say(String(error.message || error)); sfx.err(); }
  finally { button.disabled = false; }
};
$('#socialAddFriend').onclick = async () => {
  const code = $('#socialFriendCode').value.trim();
  if (!code) return;
  const button = $('#socialAddFriend'); button.disabled = true;
  try {
    const result = await window.osySocial.sendRequest(code);
    $('#socialFriendCode').value = '';
    socialItems = result.list; noteSocialSnapshot(socialItems); renderFriends();
    say(result.result === 'already_friends' ? window.osyT('Вы уже друзья') : result.result === 'accepted' ? window.osyT('Заявка принята, вы теперь друзья') : window.osyT('Заявка отправлена'));
    sfx.ok();
  } catch (error) { say(String(error.message || error)); sfx.err(); }
  finally { button.disabled = false; }
};
$('#frefresh').onclick = showFriends;

// ---------- аккаунт ----------
$('#offline').onclick = async () => { try { apply(await call('login:offline', $('#nick').value)); say(window.osyT('Вход выполнен')); } catch {} };
$('#nick').onkeydown = event => { if (event.key === 'Enter') $('#offline').click(); };
$('#ms').onclick = async () => { toggleAccountMenu(false); say(window.osyT('Открываю окно Microsoft…')); try { apply(await call('login:ms')); say(window.osyT('Вход выполнен')); } catch {} };
$('#avatarPick').onclick = async () => { try { apply(await call('avatar:pick')); sfx.ok(); } catch {} };
$('#avatarClear').onclick = async () => { try { apply(await call('avatar:clear')); } catch {} };
$('#out').onclick = async () => apply(await call('logout'));
$('#accountSupabase').onclick = () => { toggleAccountMenu(false); $('#socialConnect').click(); };
$('#socialConnect').onclick = async () => {
  const { url, key } = socialCredentials();
  const username = $('#socialUsername').value.trim() || 'Player';
  const button = $('#socialConnect'); button.disabled = true;
  $('#socialStatus').textContent = window.osyT('Подключаюсь…');
  try {
    if (!url || !key) throw new Error(window.osyT('Сервер друзей не настроен в этой сборке.'));
    const saved = await call('config:set', { socialUsername: username });
    apply(saved);
    socialItems = []; previousSocialItems = []; socialSnapshotReady = false;
    await window.osySocial.connect({ url, key, username });
    socialConnected = true;
    socialItems = await window.osySocial.list();
    noteSocialSnapshot(socialItems);
    setSocialStatus(window.osyT('Подключено'));
    renderFriends();
    say(window.osyT('Supabase подключён. Ваш код друга: {{code}}', { code: window.osySocial.profile.friend_code }));
    sfx.ok();
  } catch (error) {
    socialConnected = false; socialItems = [];
    setSocialStatus(String(error.message || error));
    renderFriends();
    say(String(error.message || error)); sfx.err();
  } finally { button.disabled = false; }
};
async function copySocialCode() {
  const code = window.osySocial?.profile?.friend_code;
  if (!code) return;
  try { await navigator.clipboard.writeText(code); }
  catch {
    const helper = document.createElement('textarea'); helper.value = code; document.body.appendChild(helper); helper.select(); document.execCommand('copy'); helper.remove();
  }
  say(window.osyT('Код друга скопирован')); sfx.ok();
}
$('#socialCopyFriendId').onclick = copySocialCode;
$('#socialCopySettingsId').onclick = copySocialCode;
window.addEventListener('osy-language-change', () => {
  renderProfiles();
  renderFriends();
  drawGrid();
  updateReleaseDate();
  $('#ramv').textContent = $('#ram').value + ' ' + window.osyT('ГБ');
  listInstalled().catch(() => {});
});
(async () => {
  try {
    const initial = await call('state');
    apply(initial);
    loadProfileTheme();
    applyProfileTheme();
    const credentials = socialCredentials();
    if (credentials.url && credentials.key) {
      try {
        await window.osySocial.connect({ ...credentials, username: initial.s.socialUsername || initial.account?.name || 'Player' });
        window.dispatchEvent(new CustomEvent('osy-game-state', { detail: initial.gamePresence || { playing: false } }));
        socialConnected = true;
        socialItems = await window.osySocial.list();
        noteSocialSnapshot(socialItems);
        setSocialStatus(window.osyT('Подключено'));
        renderFriends();
      } catch (error) {
        socialConnected = false; socialItems = [];
        setSocialStatus(String(error.message || error));
      }
    }
  } catch {}
})();
