// Общее для всех экранов: настройки звука, уведомления, окно с вопросом, связь с main.
const PREF_KEY = 'osy-prefs';
const prefs = { kit: 'wood', autoShare: true, sound: true, notify: true, notifyFriends: true, volume: 60, snow: true, garland: true, hoverSound: true, animals: true, mobs: true, splash: true, ...(() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })() };
const savePrefs = () => localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
const sfx = new Proxy({}, { get: (_, name) => arg => window.osySound.play(name, arg) });
const syncSound = () => window.osySound.set({ on: prefs.sound, volume: prefs.volume, kit: prefs.kit, hover: prefs.hoverSound });
syncSound();
document.addEventListener('click', e => {
  const target = e.target.closest('button, .chip, summary');
  if (!target || target.disabled || target.id === 'soundTest') return;
  if (target.id === 'playbtn') { if (!state.playing) sfx.launch(); return; }
  if (target.matches('nav button')) return sfx.tab([...target.parentElement.children].indexOf(target));
  if (target.matches('.build, .biome, .chip, .theme-swatch, .frame-pick, .switch button, .settings-nav button, .folk, [data-wear]')) return sfx.pick();
  if (target.matches('.danger, [data-rm]')) return sfx.remove();
  if (target.classList.contains('primary')) return sfx.primary();
  sfx.click();
}, true);
// Тихий щелчок при наведении на пункты меню, вкладки и сборки.
const HOVER = 'nav button, .menu-item, .build, .settings-nav button, .theme-swatch, .font-swatch, .build-links button, .play, .bell-item';
document.addEventListener('pointerover', e => {
  const el = e.target.closest?.(HOVER);
  if (el && !el.disabled && !el.contains(e.relatedTarget)) sfx.hover();
}, true);
document.addEventListener('change', e => { if (e.target.matches('input[type=checkbox]')) e.target.checked ? sfx.toggleOn() : sfx.toggleOff(); else if (e.target.matches('select') && e.target.id !== 'prefKit') sfx.pick(); }, true);
let lastLevel = -1;
document.addEventListener('input', e => {
  if (!e.target.matches('input[type=range]')) return;
  fillRange(e.target);
  const { min, max, value } = e.target, level = Math.round((value - min) / (max - min || 1) * 12);
  if (level !== lastLevel) { lastLevel = level; sfx.level(level / 12); }
}, true);
const showModal = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () { sfx.open(); return showModal.call(this); };
document.addEventListener('close', e => { if (e.target instanceof HTMLDialogElement) sfx.close(); }, true);

function toast(text, action) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = window.osyTranslateRuntime(String(text));
  if (action) { const b = document.createElement('button'); b.className = 'primary'; b.textContent = action[0]; b.onclick = () => { el.remove(); action[1](); }; el.appendChild(b); }
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), action ? 15000 : 4000);
}
function notify(title, body, { force = false, onclick, action } = {}) {
  if (!force && !prefs.notify) return;
  toast(title + (body ? ': ' + body : ''), action);
  if (document.hasFocus()) return;
  try {
    const n = new Notification(title, { body, silent: true });
    n.onclick = () => { api.invoke('window:show'); (action ? action[1] : onclick)?.(); };
  } catch {}
}
// Всё, что приходит от друзей. Колокольчик записывает всё; «Не беспокоить» — ни звука, ни всплывающего сообщения.
function fromFriend(sound, ...message) {
  if (message.length && typeof bellAdd === 'function') bellAdd(sound, message[0], message[1], message[2]);
  if (prefs.dnd) return;
  sfx[sound]();
  if (message.length) notify(...message);
}
function showPrefs() {
  document.querySelectorAll('[data-pref]').forEach(el => { el.checked = !!prefs[el.dataset.pref]; });
  document.documentElement.classList.toggle('dnd-on', !!prefs.dnd);
}
document.querySelectorAll('[data-pref]').forEach(el => { el.onchange = () => { prefs[el.dataset.pref] = el.checked; savePrefs(); syncSound(); showPrefs(); syncWinter(); }; });
const syncWinter = () => window.osyWinter?.set({ snow: prefs.snow, garland: prefs.garland });
syncWinter();
showPrefs();
$('#prefKit').value = window.osySound.KITS[prefs.kit] ? prefs.kit : 'wood';
$('#prefKit').onchange = e => { prefs.kit = e.target.value; savePrefs(); syncSound(); sfx.ok(); };
$('#soundTest').onclick = () => ['click', 'primary', 'ok', 'msg', 'online', 'invite', 'launch'].forEach((name, i) => setTimeout(() => sfx[name](), i * 650));
$('#prefVolume').value = prefs.volume; fillRange($('#prefVolume'));
$('#prefVolume').onchange = e => { prefs.volume = +e.target.value; savePrefs(); syncSound(); sfx.ok(); };

const call = async (ch, arg) => {
  try { return await api.invoke(ch, arg); }
  catch (e) { say(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); sfx.err(); throw e; }
};
// prompt() в Electron не работает, а confirm() выглядит системным окном — поэтому свой диалог.
function askUser({ title = '', text = '', ok = 'Продолжить', danger = false, value = null }) {
  const dlg = $('#askDlg'), input = $('#askInput');
  if (dlg.open) dlg.close();
  $('#askTitle').textContent = window.osyT(title); $('#askTitle').hidden = !title;
  $('#askText').textContent = text; $('#askText').hidden = !text;
  $('#askOk').textContent = window.osyT(ok);
  $('#askOk').className = danger ? 'ghost danger' : 'primary';
  input.hidden = value === null; input.value = value ?? '';
  return new Promise(resolve => {
    let result = value === null ? false : null;
    const accept = () => { result = value === null ? true : input.value.trim(); dlg.close(); };
    $('#askOk').onclick = accept;
    $('#askCancel').onclick = () => dlg.close();
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); accept(); } };
    dlg.addEventListener('close', () => resolve(result), { once: true });
    dlg.showModal();
    if (value !== null) { input.focus(); input.select(); } else $('#askCancel').focus();
  });
}
const ask = text => askUser({ text });
const askDelete = text => askUser({ text, ok: 'Удалить', danger: true });
