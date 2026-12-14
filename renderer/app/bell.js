// Колокольчик в верхней панели: что было от друзей (сообщения, заявки, приглашения) и новости лаунчера.
// Записи о друзьях хранятся только на этом компьютере. Новости приходят из news.json на GitHub.
const BELL_KEY = 'osy-bell', NEWS_SEEN_KEY = 'osy-news-seen', BELL_MAX = 40;
const bellLoad = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
let bellItems = bellLoad(BELL_KEY, []).filter(item => item && typeof item.title === 'string');
let newsSeen = new Set(bellLoad(NEWS_SEEN_KEY, []));
let newsList = [], newsLive = true, bellTab = 'friends';
const bellSave = () => localStorage.setItem(BELL_KEY, JSON.stringify(bellItems.slice(0, BELL_MAX)));

const BELL_KINDS = { msg: 'msg', request: 'request', online: 'online', invite: 'invite', joined: 'online', update: 'update', ach: 'ach' };
function bellAdd(sound, title, body, opts = {}) {
  const kind = BELL_KINDS[sound] || 'online';
  // Новое сообщение от того же друга заменяет прошлое, чтобы список не забивался перепиской.
  if (kind === 'msg' && opts.go) bellItems = bellItems.filter(item => !(item.kind === 'msg' && item.go === opts.go && !item.read));
  bellItems.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind, title: String(title || '').slice(0, 80), body: String(body || '').slice(0, 120), go: opts.go || 'friends', ts: Date.now(), read: false });
  bellItems = bellItems.slice(0, BELL_MAX);
  bellSave(); bellRender(true);
}
// Открыли чат с другом — его сообщения в колокольчике прочитаны.
function bellReadChat(id) {
  let changed = false;
  for (const item of bellItems) if (item.go === 'chat:' + id && !item.read) { item.read = true; changed = true; }
  if (changed) { bellSave(); bellRender(); }
}

const bellUnreadFriends = () => bellItems.filter(item => !item.read).length;
const bellUnreadNews = () => newsList.filter(n => !newsSeen.has(n.id)).length;
const newsText = value => (window.osyLocale?.() === 'en' ? value?.en : value?.ru) || value?.ru || '';
function bellWhen(ts) {
  const lang = window.osyLocale?.() || 'ru', diff = (ts - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  if (diff > -60) return window.osyT('только что');
  if (diff > -3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (diff > -86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return new Date(ts).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
}
const newsWhen = date => date ? new Date(date + 'T12:00:00').toLocaleDateString(window.osyLocale?.() || 'ru', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

function bellRender(ring = false) {
  const count = bellUnreadFriends() + bellUnreadNews();
  const badge = $('#bellCount');
  badge.hidden = !count; badge.textContent = count > 9 ? '9+' : String(count);
  $('#bellBtn').setAttribute('aria-label', window.osyT(count ? 'Уведомления: {{count}} новых' : 'Уведомления', { count }));
  $('#bellFriendsDot').hidden = !bellUnreadFriends();
  $('#bellNewsDot').hidden = !bellUnreadNews();
  if (ring && !prefs.dnd) { const b = $('#bellBtn'); b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); }
  if ($('#bellMenu').hidden) return;
  document.querySelectorAll('[data-bell-tab]').forEach(b => b.classList.toggle('on', b.dataset.bellTab === bellTab));
  $('#bellClear').hidden = bellTab !== 'friends' || !bellItems.length;
  const list = $('#bellList');
  if (bellTab === 'friends') {
    list.innerHTML = bellItems.length
      ? bellItems.map(item => `<button class="bell-item${item.read ? '' : ' new'}" data-bell-go="${esc(item.go)}" type="button"><i class="bell-kind ${esc(item.kind)}"></i><span><b>${esc(item.title)}</b>${item.body ? `<small>${esc(item.body)}</small>` : ''}</span><time>${esc(bellWhen(item.ts))}</time></button>`).join('')
      : `<p class="bell-empty">${esc(window.osyT('Пока тихо. Здесь появятся сообщения, заявки и приглашения друзей.'))}</p>`;
  } else {
    list.innerHTML = newsList.length
      ? newsList.map(n => `<article class="bell-news${newsSeen.has(n.id) ? '' : ' new'}"><time>${esc(newsWhen(n.date))}</time><b>${esc(newsText(n.title))}</b><p>${esc(newsText(n.text))}</p>${n.url ? `<button class="ghost" data-news-url="${esc(n.url)}" type="button">${esc(window.osyT(n.url.includes('t.me/') ? 'Открыть канал' : 'Подробнее'))}</button>` : ''}</article>`).join('')
      : `<p class="bell-empty">${esc(window.osyT(newsLive ? 'Новостей пока нет.' : 'Не удалось загрузить новости. Проверьте интернет.'))}</p>`;
  }
}
// Что открыто, то прочитано: отмечаем при закрытии, чтобы метки «новое» были видны, пока список открыт.
function bellMarkTab() {
  if (bellTab === 'friends') { if (bellItems.some(i => !i.read)) { bellItems.forEach(i => { i.read = true; }); bellSave(); } }
  else { newsList.forEach(n => newsSeen.add(n.id)); localStorage.setItem(NEWS_SEEN_KEY, JSON.stringify([...newsSeen].slice(-200))); }
}
function toggleBell(force) {
  const menu = $('#bellMenu'), open = typeof force === 'boolean' ? force : menu.hidden;
  if (!open && !menu.hidden) bellMarkTab();
  if (open && menu.hidden) sfx.bell();
  menu.hidden = !open;
  $('#bellBtn').setAttribute('aria-expanded', String(open));
  if (open) {
    toggleAccountMenu(false);
    if (!bellUnreadFriends() && bellUnreadNews()) bellTab = 'news';
    bellRender();
  } else bellRender();
}
$('#bellBtn').onclick = () => toggleBell();
document.querySelectorAll('[data-bell-tab]').forEach(b => { b.onclick = () => { bellMarkTab(); bellTab = b.dataset.bellTab; bellRender(); }; });
$('#bellClear').onclick = () => { bellItems = []; bellSave(); bellRender(); };
$('#bellList').addEventListener('click', e => {
  const url = e.target.closest('[data-news-url]')?.dataset.newsUrl;
  if (url) return call('open', url).catch(() => {});
  const go = e.target.closest('[data-bell-go]')?.dataset.bellGo;
  if (!go) return;
  toggleBell(false);
  const [what, id] = go.split(':');
  if (what === 'chat' && id) openChat(id);
  else if (what === 'join' && id) joinFriend(id);
  else if (what === 'coop' && id) joinYard(id);
  else if (what === 'update') openUpdate();
  else if (what === 'ach' && id) openAchievements(id);
  else if (what === 'friend' && id) { const friend = socialItems.find(f => f.id === id); if (friend) window.osyPlayer.open(friend); }
  else document.querySelector('nav button[data-tab="friends"]')?.click();
});
document.addEventListener('pointerdown', e => { if (!$('#bellMenu').hidden && !e.target.closest('#bellMenu, #bellBtn')) toggleBell(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#bellMenu').hidden) toggleBell(false); });
$('#whoCard').addEventListener('click', () => { if (!$('#bellMenu').hidden) toggleBell(false); });
$('#language').addEventListener('change', () => setTimeout(() => bellRender(), 0));

async function loadNews() {
  try {
    const before = bellUnreadNews();
    const res = await api.invoke('news:list');
    newsList = Array.isArray(res?.list) ? res.list : []; newsLive = !!res?.live || newsList.length > 0;
    bellRender(bellUnreadNews() > before);
  } catch { newsLive = false; bellRender(); }
}
bellRender();
setTimeout(loadNews, 2500);
setInterval(loadNews, 6 * 3600 * 1000);
