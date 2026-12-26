const PREF_KEY = 'osy-prefs';
const prefs = { kit: 'minecraft', autoShare: true, sound: true, notify: true, notifyFriends: true, volume: 60, snow: true, garland: true, winterOnly: true, hoverSound: true, animals: true, splash: true, ...(() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })() };
const savePrefs = () => localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
const sfx = new Proxy({}, { get: (_, name) => arg => window.osySound.play(name, arg) });
if (!prefs.taped) { prefs.taped = true; if (prefs.kit === 'wood') prefs.kit = 'minecraft'; }
const syncSound = () => window.osySound.set({ on: prefs.sound, volume: prefs.volume, kit: prefs.kit, hover: prefs.hoverSound });
syncSound();
document.addEventListener('click', e => {
  const target = e.target.closest('button, .chip, summary');
  if (!target || target.disabled || target.id === 'soundTest') return;
  if (target.id === 'playbtn') { if (!isRunning(state.sel) && !state.launching) sfx.launch(); return; }
  if (target.closest('.game')) { if (target.matches('.game-exit, .game-keys, .game-invite, .menu-item, .game-again')) sfx.click(); return; }
  if (target.matches('nav button')) return sfx.tab([...target.parentElement.children].indexOf(target));
  if (target.matches('.theme-swatch')) return sfx.recolor();
  if (target.matches('.font-swatch')) return sfx.font();
  if (target.matches('#socialCopyFriendId, #socialCopySettingsId, #profCode')) return sfx.copy();
  if (target.matches('#frefresh, #storageRefresh, #modsUpdateAll')) return sfx.refresh();
  if (target.matches('#folder, #log, #modsFolder, #shotsFolder, #worldsOpenFolder, #profileOpenFolder, [data-build-folder]')) return sfx.folder();
  if (target.matches('.build, .biome, .chip, .frame-pick, .switch button, .settings-nav button, .folk, [data-wear]')) return sfx.pick();
  if (target.matches('.danger, [data-rm]')) return sfx.remove();
  if (target.classList.contains('primary')) return sfx.primary();
  sfx.click();
}, true);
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
const showModal = HTMLDialogElement.prototype.showModal, closeModal = HTMLDialogElement.prototype.close;
const layers = [], messageBoxes = ['#toasts', '#achPops'].map(id => $(id)), messageHomes = messageBoxes.map(box => box.parentElement);
function raiseMessages() {
  const top = layers.at(-1);
  messageBoxes.forEach((box, i) => {
    const host = top || messageHomes[i]; if (box.parentElement === host) return;
    if (box.matches(':popover-open')) box.hidePopover();
    host.append(box); if (top) box.showPopover();
  });
  if (!top) $('#toasts .toast-say')?.remove();
  jobToast();
}
let jobOn = false;
const cancelJob = () => { say('Отменяю установку…'); api.invoke('job:cancel', 'pack').catch(() => {}); };
function jobToast() {
  const had = $('#toasts .toast-job'); if (!jobOn || !layers.length || $('#extraDlg').open) return had?.remove(); if (had) return;
  const el = document.createElement('div'), b = document.createElement('button'); el.className = 'toast toast-job'; el.textContent = window.osyT('Сборка устанавливается'); b.className = 'ghost'; b.textContent = window.osyT('Отменить установку'); b.onclick = () => { b.disabled = true; cancelJob(); }; el.append(b); $('#toasts').prepend(el);
}
function leaveLayer(dialog) { const at = layers.indexOf(dialog); if (at < 0) return; layers.splice(at, 1); raiseMessages(); }
HTMLDialogElement.prototype.showModal = function () { sfx.open(); showModal.call(this); if (!layers.includes(this)) layers.push(this); raiseMessages(); };
HTMLDialogElement.prototype.close = function (...args) { closeModal.apply(this, args); leaveLayer(this); };
document.addEventListener('close', e => { if (e.target instanceof HTMLDialogElement) { sfx.close(); if (!e.target.open) leaveLayer(e.target); } }, true);
let overTimer = 0;
function sayOver(text) {
  const box = $('#toasts'); let el = box.querySelector('.toast-say');
  if (!layers.length || !text || [...box.children].some(x => x !== el && x.textContent.includes(text))) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.className = 'toast toast-say'; box.append(el); }
  if (el.textContent !== text) el.textContent = text;
  clearTimeout(overTimer); overTimer = setTimeout(() => el.remove(), 6000);
}

function toast(text, action, own = false) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = own ? String(text) : window.osyTranslateRuntime(String(text)); if (own) el.setAttribute('translate', 'no');
  if (action) { const b = document.createElement('button'); b.className = 'primary'; b.textContent = action[0]; b.onclick = () => { el.remove(); action[1](); }; el.appendChild(b); }
  const twin = $('#toasts .toast-say'); if (twin && el.textContent.includes(twin.textContent)) twin.remove();
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), action ? 15000 : Math.min(12000, Math.max(4000, el.textContent.length * 75)));
}
function notify(title, body, { force = false, onclick, action, own = false } = {}) {
  if (!force && !prefs.notify) return;
  if (!own) { title = window.osyTranslateRuntime(String(title)); body = body ? window.osyTranslateRuntime(String(body)) : ''; }
  toast(title + (body ? ': ' + body : ''), action, own);
  if (document.hasFocus()) return;
  try {
    const n = new Notification(title, { body, silent: true });
    n.onclick = () => { api.invoke('window:show'); (action ? action[1] : onclick)?.(); };
  } catch {}
}
function fromFriend(sound, ...message) {
  if (message.length && typeof bellAdd === 'function') bellAdd(sound, message[0], message[1], message[2]);
  if (prefs.dnd) return;
  sfx[sound]();
  if (message.length) notify(message[0], message[1], { ...message[2], own: true });
}
function showPrefs() {
  document.querySelectorAll('[data-pref]').forEach(el => { el.checked = !!prefs[el.dataset.pref]; });
  document.documentElement.classList.toggle('dnd-on', !!prefs.dnd);
}
document.querySelectorAll('[data-pref]').forEach(el => { el.onchange = () => { prefs[el.dataset.pref] = el.checked; savePrefs(); syncSound(); showPrefs(); syncWinter();
  if (el.dataset.pref === 'snow' && el.checked) window.osyYardWeather?.('auto'); }; });
delete prefs.guests;
const winterNow = () => prefs.winterOnly === false || [11, 0, 1].includes(new Date().getMonth());
const syncWinter = () => window.osyWinter?.set({ snow: prefs.snow && winterNow(), garland: prefs.garland && winterNow() });
syncWinter(); setInterval(syncWinter, 1800000);
showPrefs();
$('#prefKit').value = window.osySound.KITS[prefs.kit] ? prefs.kit : 'minecraft';
$('#prefKit').onchange = e => { prefs.kit = e.target.value; savePrefs(); syncSound(); sfx.ok(); };
$('#soundTest').onclick = () => ['click', 'primary', 'ok', 'copy', 'msg', 'online', 'invite', 'launch'].forEach((name, i) => setTimeout(() => sfx[name](), i * 600));
$('#prefVolume').value = prefs.volume; fillRange($('#prefVolume'));
$('#prefVolume').onchange = e => { prefs.volume = +e.target.value; savePrefs(); syncSound(); sfx.ok(); };

const call = async (ch, arg) => {
  try { return await api.invoke(ch, arg); }
  catch (e) { say(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); sfx.err(); throw e; }
};
let askDrop = null;
function askUser({ title = '', text = '', ok = 'Продолжить', danger = false, value = null, secret = false, own = false, pick = null }) {
  const dlg = $('#askDlg'), input = $('#askInput'), list = $('#askPick');
  askDrop?.(); if (dlg.open) dlg.close();
  $('#askTitle').setAttribute('translate', own ? 'no' : 'yes'); $('#askTitle').textContent = own ? title : window.osyT(title); $('#askTitle').hidden = !title;
  $('#askText').textContent = text; $('#askText').hidden = !text;
  $('#askOk').textContent = window.osyT(ok);
  $('#askOk').className = danger ? 'ghost danger' : 'primary';
  list.hidden = !pick; list.setAttribute('translate', 'no'); list.innerHTML = (pick || []).map(([key, label]) => `<option value="${esc(key)}">${esc(label)}</option>`).join('');
  input.hidden = value === null; input.type = secret ? 'password' : 'text'; input.value = value ?? '';
  return new Promise(resolve => {
    const none = value === null && !pick ? false : null; let result = none;
    const end = answer => { if (askDrop !== drop) return; askDrop = null; dlg.removeEventListener('close', closed); resolve(answer); }, drop = () => end(none), closed = () => { if (!dlg.open) end(result); };
    const accept = () => { result = pick ? list.value : value === null ? true : input.value.trim(); dlg.close(); };
    $('#askOk').onclick = accept;
    $('#askCancel').onclick = () => dlg.close();
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); accept(); } };
    askDrop = drop; dlg.addEventListener('close', closed);
    dlg.showModal();
    if (value !== null) { input.focus(); input.select(); } else if (pick) list.focus(); else $('#askCancel').focus();
  });
}
const ask = text => askUser({ text });
const askDelete = text => askUser({ text, ok: 'Удалить', danger: true });
