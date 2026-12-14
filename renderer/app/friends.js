// Друзья, чат и игра в одном мире.
const unread = {};
async function showFriends() {
  try {
    const current = await call('state');
    {
      await window.osySocial.connect({ username: current.s.socialUsername || current.account?.name || 'Player' });
      window.dispatchEvent(new CustomEvent('osy-game-state', { detail: current.gamePresence || { playing: false } }));
      socialItems = await window.osySocial.list();
      socialConnected = true;
      setSocialStatus('Подключено');
      noteSocialSnapshot(socialItems);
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
  $('#socialFriendId').textContent = friendCode || (socialConnected ? 'Создаю код…' : '—');
  $('#socialSettingsFriendId').textContent = friendCode || '—';
  $('#socialCopyFriendId').disabled = $('#socialCopySettingsId').disabled = !friendCode;
}
function renderFriends() {
  // заявки сверху, затем те, кто играет и в сети
  const weight = f => f.kind === 'incoming' ? 0 : f.kind !== 'friend' ? 4 : f.playing ? 1 : f.online ? 2 : 3;
  socialItems.sort((x, y) => weight(x) - weight(y));
  window.osyPlayer.folk();
  $('#friendsDot').hidden = !(socialItems.some(f => f.kind === 'incoming') || Object.values(unread).some(Boolean));
  const friendCount = socialItems.filter(f => f.kind === 'friend').length;
  $('#friendCount').textContent = window.osyT('Друзей: {{count}}', { count: friendCount });
  $('#flist').innerHTML = !socialConnected ? `
    <div class="friends-empty"><h3>${window.osyT('Нет связи с сервером друзей')}</h3><p>${window.osyT('Проверьте интернет. Список появится, как только сервер ответит.')}</p><button class="ghost" data-social-retry>${window.osyT('Повторить')}</button></div>` : socialItems.length ? socialItems.map(f => {
    const friend = f.kind === 'friend', mine = !!window.osySocial.gamePresence?.worldAvailable;
    const status = friend ? (f.worldAvailable ? window.osyT('Мир открыт') : f.playing ? window.osyT('Играет') : f.online ? window.osyT('В сети') : window.osyT('Не в сети')) : f.kind === 'incoming' ? window.osyT('Заявка в друзья') : window.osyT('Ожидает ответа');
    const meta = f.playing ? [f.gameProfile, f.game].filter(Boolean).join(', ') : f.card?.status || (f.code ? `${window.osyT('Код')}: ${f.code}` : '');
    const small = (key, label, icon) => `<button class="ghost icon-action" data-${key}="${esc(f.id)}" title="${window.osyT(label)}" aria-label="${window.osyT(label)}">${window.osyPixels.html(icon)}</button>`;
    const actions = friend ? `${f.worldAvailable ? `<button class="primary" data-social-join="${esc(f.id)}">${window.osyT('Зайти в мир')}</button>` : f.online && mine ? `<button class="primary" data-social-invite="${esc(f.id)}">${window.osyT('Позвать')}</button>` : f.playing ? `<button class="ghost" data-social-knock="${esc(f.id)}">${window.osyT('Попроситься')}</button>` : ''}<button class="ghost" data-social-chat="${esc(f.id)}">${window.osyT('Чат')}${unread[f.id] ? `<span class="chat-badge">${unread[f.id]}</span>` : ''}</button>${small('social-profile', 'Профиль', 'steve')}${small('social-remove', 'Удалить', 'tnt')}` : f.kind === 'incoming' ? `<button class="primary" data-social-accept="${esc(f.requestId)}">${window.osyT('Принять')}</button><button class="ghost" data-social-decline="${esc(f.requestId)}">${window.osyT('Отклонить')}</button>` : `<button class="ghost" data-social-cancel="${esc(f.id)}">${window.osyT('Отменить')}</button>`;
    return `
    <article class="friend-entry${friend && f.online ? ' online' : ''}" data-friend="${esc(f.id)}" data-accent="${esc(f.card?.accent || '')}">
      <div class="friend-body">
        <div class="friend-top">
          ${f.card?.avatar ? `<div class="friend-avatar frame-${esc(f.card.frame || 'none')}" aria-hidden="true"><img class="photo" src="${esc(f.card.avatar)}" alt=""></div>` : ''}
          <div class="friend-details">
            <div class="friend-name-row"><b>${esc(f.nick)}</b><span class="pill${friend && f.online ? ' on' : ''}">${status}</span></div>
            <div class="friend-meta">${esc(meta)}</div>
          </div>
        </div>
        <div class="friend-actions">${actions}</div>
      </div>
    </article>`;
  }).join('') : `
    <div class="friends-empty"><canvas class="postcard" aria-hidden="true"></canvas><h3>${window.osyT('Пока нет друзей')}</h3><p>${window.osyT('Отправьте другу свой код или введите код друга, чтобы добавить его.')}</p></div>`;
  document.querySelectorAll('#flist .friend-entry').forEach(el => {
    const f = socialItems.find(item => item.id === el.dataset.friend);
    if (el.dataset.accent) el.style.setProperty('--friend', el.dataset.accent);
    // Картинку мира храним, чтобы она не мигала при каждом обновлении списка.
    const picture = friendScenes[f.id] ||= Object.assign(document.createElement('canvas'), { className: 'friend-scene' });
    el.prepend(picture);
    window.osyPixels.postcard(picture, { id: f.id, biome: biomeOfCard(f.card), people: [{ ...friendLook(f), at: .5 }] });
  });
  const lonely = document.querySelector('#flist .friends-empty .postcard');
  if (lonely) window.osyPixels.postcard(lonely, { id: 'osy-friends', biome: 'plains', people: [{ ...window.osyPlayer.look(), at: .5 }] });
}
const friendScenes = {};
const biomeOfCard = card => /^biome:/.test(card?.banner || '') ? card.banner.slice(6) : 'plains';
const friendLook = f => ({ skin: f.card?.skin || window.osySkin.starter(f.card?.mc || f.nick), slim: !!f.card?.slim });
function noteSocialSnapshot(list) {
  const next = Array.isArray(list) ? list : [];
  if (socialSnapshotReady) {
    const incomingBefore = new Set(previousSocialItems.filter(item => item.kind === 'incoming').map(item => item.id));
    for (const item of next) {
      if (item.kind === 'incoming' && !incomingBefore.has(item.id)) {
        fromFriend('request', window.osyT('Заявка в друзья'), item.nick, { go: 'friends', onclick: () => document.querySelector('nav button[data-tab="friends"]')?.click() });
      }
      if (item.kind === 'friend') {
        const previous = socialPresence[item.id];
        if (prefs.notifyFriends && previous === false && item.online) {
          fromFriend('online', window.osyT('Друг в сети'), item.nick, { go: 'friends', onclick: () => document.querySelector('nav button[data-tab="friends"]')?.click() });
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

// В новых версиях кнопки «Открыть для сети» в меню нет: она переехала в параметры мира.
const LAN_HINT = 'Откройте мир в игре: меню, «Открыть для сети» (в новых версиях — «Параметры мира»). Остальное лаунчер сделает сам.';
window.addEventListener('osy-social', event => {
  const detail = event.detail || {};
  if (detail.type === 'status') {
    socialConnected = !!detail.status?.connected;
    setSocialStatus(window.osyT(socialConnected ? 'Подключено' : 'Нет связи, переподключаюсь…'));
    if (socialConnected) window.osySocial.list().then(list => { socialItems = list; renderFriends(); }).catch(() => {}); else renderFriends();
  }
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
      item.gameProfile = detail.profile; item.game = detail.game; item.since = detail.since;
      item.worldAvailable = detail.worldAvailable; item.pack = detail.pack;
      const before = previousSocialItems;
      if (before.length) noteSocialSnapshot(socialItems);
      renderFriends(); window.osyPlayer.render();
    }
  }
  if (detail.type === 'world-sharing') {
    $('#worldShareStatus').textContent = window.osyT(detail.active ? 'Мир открыт друзьям.' : LAN_HINT);
    $('#worldShare').textContent = window.osyT(detail.active ? 'Закрыть для друзей' : 'Открыть друзьям сейчас');
    renderFriends();
  }
  if (detail.type === 'world-guest') { const friend = socialItems.find(f => f.id === detail.id); fromFriend('joined', window.osyT('Друг заходит в ваш мир'), friend?.nick || ''); }
  if (detail.type === 'join-step') joinStep(detail);
  if (detail.type === 'world-ask') {
    const friend = socialItems.find(f => f.id === detail.id); if (!friend) return;
    if (detail.ask === 'invite') fromFriend('invite', window.osyT('{{name}} зовёт в свой мир', { name: friend.nick }), '', { go: 'join:' + friend.id, action: [window.osyT('Зайти'), () => joinFriend(friend.id)] });
    else fromFriend('invite', window.osyT('{{name}} просится в ваш мир', { name: friend.nick }), window.osyT(LAN_HINT));
  }
  if (detail.type === 'coop-invite') {
    const friend = socialItems.find(f => f.id === detail.id); if (!friend) return;
    if (!detail.same) return fromFriend('invite', window.osyT('{{name}} зовёт копать и строить вместе', { name: friend.nick }), window.osyT('Обновите лаунчер: у вас с другом разные версии'));
    fromFriend('invite', window.osyT('{{name}} зовёт копать и строить вместе', { name: friend.nick }), '', { go: 'coop:' + friend.id, action: [window.osyT('Зайти'), () => joinYard(friend.id)] });
  }
  if (detail.type === 'coop-error') say(String(detail.error || 'Ошибка WebRTC'));
  if (detail.type === 'world-error') say(String(detail.error || 'Ошибка WebRTC'));
  if (detail.type === 'message') {
    const message = detail.message;
    const friend = socialItems.find(item => item.id === message.senderId && item.kind === 'friend');
    if (!friend) return;
    const viewMessage = { ...message, me: false };
    if ($('#chatDlg').open && chatFriend === friend.id) {
      $('#chatLog').insertAdjacentHTML('beforeend', chatBubble(viewMessage));
      $('#chatLog').scrollTop = 1e9;
      if (document.hasFocus()) return fromFriend('msg');
    } else unread[friend.id] = (unread[friend.id] || 0) + 1;
    fromFriend('msg', friend.nick, viewMessage.text.slice(0, 80), { go: 'chat:' + friend.id, onclick: () => openChat(friend.id) });
    renderFriends();
  }
  if (detail.type === 'error') setSocialStatus(String(detail.error || 'Проблема соединения'));
});

// ---------- чат ----------
let chatFriend = null;
const hhmm = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function chatBubble(m) { return `<div class="chat-msg${m.me ? ' me' : ''}">${esc(m.text)}<small>${hhmm(m.ts)}</small></div>`; }
async function openChat(id) {
  const f = socialItems.find(x => x.id === id && x.kind === 'friend'); if (!f) return;
  chatFriend = id; unread[id] = 0; renderFriends(); if (typeof bellReadChat === 'function') bellReadChat(id);
  $('#chatTitle').textContent = f.nick;
  $('#chatStatus').textContent = window.osyT(f.playing ? 'Играет' : f.online ? 'В сети' : 'Не в сети'); $('#chatStatus').classList.toggle('on', !!f.online);
  $('#chatAvatar').innerHTML = `<img alt=""${f.card?.avatar ? ' class="photo"' : ''}>`;
  $('#chatAvatar img').src = f.card?.avatar || await window.osySkin.face(friendLook(f).skin).catch(() => '');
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
    sfx.sent(); $('#chatInput').value = ''; $('#chatLog').insertAdjacentHTML('beforeend', chatBubble(m)); $('#chatLog').scrollTop = 1e9;
  } catch (error) { say(String(error.message || error)); } finally { $('#chatSend').disabled = false; $('#chatInput').focus(); }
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
$('#chatClose').onclick = () => $('#chatDlg').close();
$('#chatDlg').addEventListener('close', () => { chatFriend = null; });
$('#flist').onclick = async e => {
  if (e.target.closest('[data-social-retry]')) { e.target.disabled = true; return showFriends(); }
  const open = e.target.closest('[data-social-chat]');
  if (open) { openChat(open.dataset.socialChat); return; }
  const profileView = e.target.closest('[data-social-profile]');
  if (profileView) {
    const friend = socialItems.find(item => item.id === profileView.dataset.socialProfile);
    if (friend) window.osyPlayer.open(friend);
    return;
  }
  const accept = e.target.closest('[data-social-accept]');
  const decline = e.target.closest('[data-social-decline]');
  const cancel = e.target.closest('[data-social-cancel]');
  const remove = e.target.closest('[data-social-remove]');
  const join = e.target.closest('[data-social-join]');
  if (join) return joinFriend(join.dataset.socialJoin);
  const ask = e.target.closest('[data-social-invite], [data-social-knock]');
  if (ask) {
    const invite = ask.dataset.socialInvite;
    ask.disabled = true;
    window.osySocial.signal(invite || ask.dataset.socialKnock, invite ? 'invite' : 'knock', {});
    sfx.sent(); toast(window.osyT(invite ? 'Приглашение отправлено' : 'Просьба отправлена'));
    return;
  }
  if (remove && !await askDelete(window.osyT('Удалить этого друга из списка?'))) return;
  try {
    if (accept || decline) socialItems = await window.osySocial.respond((accept || decline).dataset[accept ? 'socialAccept' : 'socialDecline'], !!accept);
    else if (cancel || remove) {
      const item = socialItems.find(f => f.id === (cancel || remove).dataset[cancel ? 'socialCancel' : 'socialRemove']);
      if (item) socialItems = await window.osySocial.remove(item);
    } else return;
    noteSocialSnapshot(socialItems);
    renderFriends();
    if (accept) sfx.ok();
  } catch (error) { say(String(error.message || error)); sfx.err(); }
};

// ---------- вход в мир друга ----------
let joiningId = '';
async function joinFriend(id) {
  const friend = socialItems.find(f => f.id === id); if (!friend) return;
  if (!state.account) { say(window.osyT('Войдите через Microsoft или введите ник, чтобы играть')); toggleAccountMenu(true); return; }
  joiningId = id;
  $('#joinTitle').textContent = window.osyT('Мир игрока {{name}}', { name: friend.nick });
  $('#joinNote').textContent = '';
  $('#joinNote').classList.remove('danger');
  $('#joinRetry').hidden = true; $('#joinCancel').textContent = window.osyT('Отмена');
  document.querySelectorAll('#joinSteps li').forEach(li => { li.className = ''; });
  if (!$('#joinDlg').open) $('#joinDlg').showModal();
  window.osyPixels.postcard($('#joinScene'), { id: friend.id, biome: biomeOfCard(friend.card), people: [{ ...window.osyPlayer.look(), at: .4 }, { ...friendLook(friend), at: .6 }] });
  try { await window.osySocial.joinWorld(friend); } catch (error) { joinStep({ id, step: 'error', error: String(error.message || error) }); }
  finally { $('#bar').hidden = true; try { apply(await call('state')); } catch {} }
}
function joinStep({ id, step, error, name, running }) {
  if (id !== joiningId || !$('#joinDlg').open) return;
  const items = [...document.querySelectorAll('#joinSteps li')];
  if (step === 'error') {
    const at = items.find(li => li.classList.contains('now')); if (at) at.className = 'bad';
    $('#joinNote').textContent = String(error).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); $('#joinNote').classList.add('danger');
    $('#joinRetry').hidden = false; $('#joinCancel').textContent = window.osyT('Закрыть');
    sfx.err(); return;
  }
  if (step === 'done') {
    joiningId = ''; $('#joinDlg').close(); sfx.joined();
    const friend = socialItems.find(f => f.id === id);
    if (running) notify(window.osyT('Мир готов'), window.osyT('В игре откройте «Сетевая игра» и выберите мир {{name}}.', { name: friend?.nick || name || '' }), { force: true });
    return;
  }
  const at = items.findIndex(li => li.dataset.step === step);
  items.forEach((li, i) => { li.className = i < at ? 'ok' : i === at ? 'now' : ''; });
}
$('#joinRetry').onclick = () => joinFriend(joiningId);
$('#joinCancel').onclick = () => $('#joinDlg').close();
$('#joinDlg').addEventListener('close', () => { if (joiningId) { joiningId = ''; window.osyWorld.cancel(); } });
// ---------- свой мир для друзей ----------
async function shareWorld(pid, quiet) {
  if (!socialConnected) return;
  try {
    const pack = await window.osySocial.startWorldShare(pid);
    sfx.ok();
    notify(window.osyT('Мир открыт друзьям'), pack.omittedMods ? window.osyT('Модов не с Modrinth: {{count}}. Друзьям их нужно передать отдельно.', { count: pack.omittedMods }) : '');
  } catch (error) { $('#worldShareStatus').textContent = String(error.message || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); if (!quiet) sfx.err(); }
}
api.on('world:lan', ({ pid, open }) => {
  if (open && prefs.autoShare) shareWorld(pid, true);
  else if (!open && window.osySocial.gamePresence?.worldAvailable) window.osySocial.stopWorldShare().catch(() => {});
});
$('#worldShare').onclick = async () => {
  const button = $('#worldShare'); button.disabled = true;
  if (window.osySocial.gamePresence?.worldAvailable) await window.osySocial.stopWorldShare().catch(() => {}); else await shareWorld();
  button.disabled = false;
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
