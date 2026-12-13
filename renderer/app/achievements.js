// Достижения из игры: окно у сборки, всплывающая плашка во время игры, рассылка друзьям и сводка для профиля.
const ACH_PINS = 'osy-ach-pins', ACH_SHOWCASE = 3;
let achSummary = null, achData = null, achProfileId = '', achTab = '', achWorld = '';
const achPins = () => { try { return (JSON.parse(localStorage.getItem(ACH_PINS)) || []).filter(p => p && p.profileId && p.id).slice(0, ACH_SHOWCASE); } catch { return []; } };
const ACH_FRAME = { task: 'Достижение получено!', goal: 'Цель достигнута!', challenge: 'Испытание выполнено!' };

async function loadAchSummary() {
  try { achSummary = await api.invoke('ach:summary'); } catch { achSummary = null; }
  window.osyPlayer?.render(); window.osyPlayer?.publish?.();
  return achSummary;
}
// Витрина профиля: сначала выбранные игроком, потом последние полученные.
function achShowcase(limit = 6) {
  const recent = achSummary?.recent || [], out = [];
  for (const pin of achPins()) { const hit = recent.find(r => r.profileId === pin.profileId && r.id === pin.id) || (pin.title ? pin : null); if (hit) out.push({ ...hit, pinned: true }); }
  for (const r of recent) { if (out.length >= limit) break; if (!out.some(x => x.profileId === r.profileId && x.id === r.id)) out.push(r); }
  return out.slice(0, limit);
}
window.osyAchSummary = () => achSummary;
window.osyAchShowcase = achShowcase;

// ---------- окно ----------
const achIcon = (icon, frame, got = true) => `<span class="ach-plate ${esc(frame)}${got ? '' : ' locked'}">${icon ? `<img src="${esc(icon)}" alt="">` : window.osyPixels.html('trophy')}</span>`;
function achDate(at) { return at ? new Date(at).toLocaleDateString(window.osyLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
function drawAchievements() {
  const d = achData; if (!d) return;
  const done = achWorld ? Object.fromEntries(Object.entries(d.worlds.find(w => w.name === achWorld)?.done || {}).map(([id, at]) => [id, { at, world: achWorld }])) : d.done;
  const visible = d.items.filter(i => !i.hidden), got = d.items.filter(i => done[i.id]);
  $('#achCount').textContent = window.osyT('{{done}} из {{all}}', { done: got.length, all: visible.length });
  $('#achBar').style.width = `${visible.length ? Math.min(100, got.length / visible.length * 100) : 0}%`;
  $('#achTabs').innerHTML = [['', window.osyT('Все'), ''], ...d.tabs.map(t => [t.id, t.title, t.icon])].map(([id, title, icon]) => {
    const n = d.items.filter(i => (!id || i.root === id) && done[i.id]).length, all = d.items.filter(i => (!id || i.root === id) && !i.hidden).length;
    return `<button class="${achTab === id ? 'on' : ''}" data-ach-tab="${esc(id)}" type="button">${icon ? `<img src="${esc(icon)}" alt="">` : ''}<span>${esc(title)}</span><small>${n}/${all}</small></button>`;
  }).join('');
  const pins = achPins();
  const list = d.items.filter(i => (!achTab || i.root === achTab) && (!i.hidden || done[i.id]))
    .sort((a, b) => (done[b.id]?.at || 0) - (done[a.id]?.at || 0) || (!!done[b.id] - !!done[a.id]) || a.title.localeCompare(b.title));
  const secret = d.items.filter(i => (!achTab || i.root === achTab) && i.hidden && !done[i.id]).length;
  $('#achGrid').innerHTML = list.map(i => {
    const g = done[i.id], pinned = pins.some(p => p.profileId === achProfileId && p.id === i.id);
    return `<div class="ach${g ? ' got' : ''} ${esc(i.frame)}">${achIcon(i.icon, i.frame, !!g)}<span class="ach-text"><b>${esc(i.title)}</b><small>${esc(i.desc)}</small>${g ? `<time>${esc(achDate(g.at))}${g.world && !achWorld ? ` · ${esc(g.world)}` : ''}</time>` : ''}</span>${g ? `<button class="ach-pin${pinned ? ' on' : ''}" data-ach-pin="${esc(i.id)}" type="button" title="${esc(window.osyT(pinned ? 'Убрать с витрины профиля' : 'На витрину профиля'))}" aria-label="${esc(window.osyT('На витрину профиля'))}">★</button>` : ''}</div>`;
  }).join('') + (secret ? `<p class="ach-secret muted">${esc(window.osyT('И ещё секретных: {{count}}. Они откроются, когда вы их получите.', { count: secret }))}</p>` : '');
  if (!list.length && !secret) $('#achGrid').innerHTML = `<p class="muted">${esc(window.osyT('Здесь пока пусто.'))}</p>`;
}
async function openAchievements(id) {
  const p = state.profiles.find(x => x.id === id); if (!p) return;
  achProfileId = id; achTab = ''; achWorld = '';
  $('#achTitle').textContent = window.osyT('Достижения: {{name}}', { name: p.name });
  $('#achGrid').innerHTML = `<p class="muted">${esc(window.osyT('Читаю миры…'))}</p>`; $('#achTabs').innerHTML = ''; $('#achCount').textContent = ''; $('#achBar').style.width = '0';
  if (!$('#achDlg').open) $('#achDlg').showModal();
  try { achData = await call('ach:list', id); } catch { $('#achDlg').close(); return; }
  if (achProfileId !== id) return;
  if (!achData.supported) {
    $('#achGrid').innerHTML = `<p class="muted">${esc(window.osyT('Не нашёл файлы игры этой сборки. Запустите её один раз, и достижения появятся здесь. В версиях до 1.12 достижений в нынешнем виде нет.'))}</p>`;
    $('#achWorld').hidden = true; return;
  }
  $('#achWorld').hidden = achData.worlds.length < 2;
  $('#achWorld').innerHTML = `<option value="">${esc(window.osyT('Все миры'))}</option>` + achData.worlds.map(w => `<option value="${esc(w.name)}">${esc(w.name)}</option>`).join('');
  drawAchievements();
}
$('#achTabs').onclick = e => { const b = e.target.closest('[data-ach-tab]'); if (b) { achTab = b.dataset.achTab; drawAchievements(); } };
$('#achWorld').onchange = e => { achWorld = e.target.value; drawAchievements(); };
$('#achClose').onclick = () => $('#achDlg').close();
$('#achGrid').onclick = e => {
  const id = e.target.closest('[data-ach-pin]')?.dataset.achPin; if (!id) return;
  let pins = achPins();
  const item = achData.items.find(i => i.id === id);
  if (pins.some(p => p.profileId === achProfileId && p.id === id)) pins = pins.filter(p => !(p.profileId === achProfileId && p.id === id));
  else {
    if (pins.length >= ACH_SHOWCASE) { say(window.osyT('На витрине помещается три достижения. Уберите одно, чтобы поставить другое.')); sfx.err(); return; }
    pins.push({ profileId: achProfileId, id, title: item.title, desc: item.desc, icon: item.icon, frame: item.frame, at: achData.done[id]?.at || 0 });
  }
  localStorage.setItem(ACH_PINS, JSON.stringify(pins));
  drawAchievements(); window.osyPlayer?.render(); window.osyPlayer?.publish?.();
};

// ---------- во время игры ----------
function achPop({ title, icon, frame, who = '' }, onclick) {
  const el = document.createElement('button');
  el.type = 'button'; el.className = `ach-pop ${frame}`;
  el.innerHTML = `${achIcon(icon, frame)}<span><small>${esc(who || window.osyT(ACH_FRAME[frame] || ACH_FRAME.task))}</small><b>${esc(title)}</b></span>`;
  el.onclick = () => { el.remove(); onclick?.(); };
  $('#achPops').appendChild(el);
  setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 400); }, 6500);
}
let achSent = [];
api.on('ach:got', got => {
  if (!got?.title) return;
  const frame = ACH_FRAME[got.frame] ? got.frame : 'task';
  achPop({ ...got, frame }, () => { window.osy.invoke('window:show').catch(() => {}); openAchievements(got.profileId); });
  bellAdd('ach', window.osyT(ACH_FRAME[frame]), got.title, { go: `ach:${got.profileId}` });
  sfx.ach(frame);
  if (!document.hasFocus() && prefs.notify) try { new Notification(window.osyT(ACH_FRAME[frame]), { body: got.title, silent: true, icon: got.icon || undefined }); } catch {}
  // Друзьям — коротко и не чаще пяти раз в минуту.
  const now = Date.now(); achSent = achSent.filter(at => now - at < 60000);
  if (window.osyPlayer?.own().showAch !== false && window.osySocial?.connected && achSent.length < 5) {
    achSent.push(now);
    const data = { t: String(got.title).slice(0, 80), f: frame, i: got.icon && got.icon.length <= 4000 ? got.icon : '' };
    for (const f of socialItems.filter(x => x.kind === 'friend' && x.online).slice(0, 20)) window.osySocial.signal(f.id, 'ach', data);
  }
  setTimeout(loadAchSummary, 1500);
});
api.on('ach:changed', () => { loadAchSummary(); if ($('#achDlg').open && achProfileId) openAchievements(achProfileId); });
// Достижение друга.
window.addEventListener('osy-social', event => {
  const { type, id, data } = event.detail || {};
  if (type !== 'ach' || !data) return;
  const friend = socialItems.find(f => f.id === id && f.kind === 'friend'); if (!friend) return;
  const title = String(data.t || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80); if (!title) return;
  const frame = ACH_FRAME[data.f] ? data.f : 'task', icon = /^data:image\/png;base64,[A-Za-z0-9+/=]{1,4000}$/.test(data.i || '') ? data.i : '';
  const text = window.osyT({ task: '{{name}} получил достижение', goal: '{{name}} достиг цели', challenge: '{{name}} выполнил испытание' }[frame], { name: friend.nick });
  bellAdd('ach', text, title, { go: `friend:${id}` });
  if (prefs.dnd) return;
  sfx.ach(frame);
  achPop({ title, icon, frame, who: text }, () => window.osyPlayer.open(friend));
  if (!document.hasFocus() && prefs.notifyFriends !== false) try { new Notification(text, { body: title, silent: true }); } catch {}
});
setTimeout(loadAchSummary, 3000);
