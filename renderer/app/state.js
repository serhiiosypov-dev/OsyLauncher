// Вкладки и то, что лаунчер знает об игроке и сборках.
const tabButtons = [...document.querySelectorAll('nav button')];
function activateTab(button) {
  closeBuildMenu();
  if (!state.launching && $('#bar').hidden) say('Готово');
  tabButtons.forEach(x => x.classList.toggle('on', x === button));
  document.querySelectorAll('main > section').forEach(section => section.hidden = section.id !== button.dataset.tab);
  if (button.dataset.tab === 'mods') { fillProfSelect(); searchMods(); listInstalled(); }
  if (button.dataset.tab === 'friends') showFriends();
  if (button.dataset.tab === 'skin') { window.osyPlayer.wardrobe(); window.osyPlayer.stage(); preview(); }
  if (button.dataset.tab === 'play') window.osyPlayer.place();
  if (button.dataset.tab === 'settings') drawMe();
  showCrust();
  window.osyPlayer.closeEditor(); window.osyPlayer.reset();
}
tabButtons.forEach(button => button.onclick = () => activateTab(button));
const openTab = id => {
  closeBuildMenu();
  const tab = tabButtons.find(button => button.dataset.tab === id);
  if (tab) tab.click();
  else {
    tabButtons.forEach(x => x.classList.remove('on'));
    document.querySelectorAll('main > section').forEach(section => section.hidden = section.id !== id);
    if (id === 'profile') window.osyPlayer.render();
  }
  const section = document.getElementById(id);
  if (section) section.scrollTop = 0;
};
document.addEventListener('keydown', e => {
  const index = Number(e.key) - 1;
  if (e.ctrlKey && !e.altKey && !e.shiftKey && tabButtons[index] && !document.querySelector('dialog[open]')) { e.preventDefault(); tabButtons[index].click(); }
});
const accountMenu = $('#accountMenu');
function toggleAccountMenu(force) {
  const open = typeof force === 'boolean' ? force : accountMenu.hidden;
  if (open && accountMenu.hidden) sfx.menu();
  accountMenu.hidden = !open;
  $('#whoCard').setAttribute('aria-expanded', String(open));
  if (open && !state.account) $('#nick').focus();
}
const accountProfile = $('#accountProfile');
if (accountProfile) {
  accountProfile.onclick = () => {
    toggleAccountMenu(false);
    window.osyPlayer.open(null);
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
  state.s = s.s; state.account = s.account; state.accounts = s.accounts || []; state.avatar = s.avatar;
  Object.assign(state, { skin: s.skin, skinVariant: s.skinVariant, skinInGame: s.skinInGame, banner: s.banner, playLog: s.playLog, servers: s.servers });
  // Пока в редакторе ничего не рисовали, в нём лежит то, что надето на игроке.
  const { skin: worn, slim } = window.osyPlayer.look();
  if (skinLoaded !== worn && undo.length < 2) { skinLoaded = worn; $('#variant').value = slim ? 'slim' : 'classic'; loadSkinToEditor(worn); }
  state.playing = s.gamePresence?.playing ? s.gamePresence.id || null : null;
  if (s.totalRam) {
    $('#ram').max = Math.max(2, Math.min(64, s.totalRam - 2), s.s.ram);
    $('#ramHint').textContent = window.osyT('На этом компьютере {{total}} ГБ. Оставьте Windows хотя бы 2–4 ГБ.', { total: s.totalRam });
  }
  if (document.activeElement !== $('#socialUsername')) $('#socialUsername').value = s.s.socialUsername || s.account?.name || '';
  state.lastProfileId = s.lastProfileId || null;
  state.onboardingComplete = s.onboardingComplete !== false;
  document.body.classList.toggle('has-account', !!s.account);
  $('#who').textContent = s.account ? s.account.name : window.osyT('Войти в игру');
  $('#whoNote').textContent = s.account ? (s.account.type === 'ms' ? window.osyT('Аккаунт Microsoft') : window.osyT('Офлайн-профиль')) : window.osyT('Microsoft или офлайн-вход');
  $('#out').hidden = !s.account;
  $('#whoName').textContent = $('#meName').textContent = s.account ? s.account.name : window.osyT('Вы не вошли');
  $('#meKind').textContent = $('#whoNote').textContent;
  $('#meLogin').hidden = !!s.account;
  showFaces();
  renderAccounts();
  document.querySelectorAll('[data-k]').forEach(el => {
    const v = s.s[el.dataset.k];
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  });
  $('#ramv').textContent = s.s.ram + ' ' + window.osyT('ГБ');
  fillRange($('#ram'));
  $('#java').textContent = window.osyT('Лаунчер сам подготовит нужную Java внутри своей папки. Устанавливать JDK отдельно не нужно.');
  $('#accountSecurity').textContent = s.tokenProtection ? window.osyT('Токен Microsoft защищён системным шифрованием Windows.') : window.osyT('Системное шифрование недоступно: токен Microsoft не сохраняется на этом устройстве.');
  renderProfiles();
  window.osyPlayer.update();
  if (!state.onboardingComplete && !state.onboardingShown) setTimeout(startOnboarding, 700);
}
// Лицо игрока: своя картинка или лицо скина.
async function showFaces() {
  const own = state.avatar, face = own || await window.osySkin.face(window.osyPlayer.look().skin).catch(() => '');
  for (const id of ['#whoAvatar', '#menuFace', '#avatarPreview', '#settingsFace']) {
    const img = $(id);
    img.hidden = !face || !own && !state.account && id !== '#settingsFace';
    img.classList.toggle('photo', !!own);
    if (face && img.getAttribute('src') !== face) img.src = face;
  }
}
// Другие аккаунты в меню: щелчок — играть под ним.
function renderAccounts() {
  const others = state.accounts.filter(a => !a.active);
  $('#accountList').innerHTML = others.map(a => `<div class="account-row"><button class="menu-item" data-account="${esc(a.key)}"><img class="face" alt=""><span>${esc(a.name)}<small>${window.osyT(a.type === 'ms' ? 'Аккаунт Microsoft' : 'Офлайн-профиль')}</small></span></button><button class="account-drop" data-account-drop="${esc(a.key)}" aria-label="${window.osyT('Убрать из списка')}" title="${window.osyT('Убрать из списка')}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9"/></svg></button></div>`).join('');
  others.forEach(async (a, i) => {
    const img = $('#accountList').children[i].querySelector('img'), face = await window.osySkin.face(window.osySkin.starter(a.name)).catch(() => '');
    if (face) img.src = face;
  });
}
$('#accountList').onclick = async e => {
  const use = e.target.closest('[data-account]')?.dataset.account, drop = e.target.closest('[data-account-drop]')?.dataset.accountDrop;
  try {
    if (drop && await askUser({ title: 'Убрать аккаунт?', text: state.accounts.find(a => a.key === drop)?.name || '', ok: 'Убрать', danger: true })) apply(await call('logout', drop));
    else if (use) { apply(await call('accounts:use', use)); toggleAccountMenu(false); }
  } catch {}
};
$('#meLogin').onclick = () => toggleAccountMenu(true);
$('#meProfile').onclick = () => window.osyPlayer.open(null);
document.querySelectorAll('[data-k]').forEach(el => el.onchange = async () => {
  const v = el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' ? +el.value : el.value.trim();
  try { apply(await call('config:set', { [el.dataset.k]: v })); }
  catch { try { apply(await call('state')); } catch {} }
});
$('#ram').oninput = e => { $('#ramv').textContent = e.target.value + ' ' + window.osyT('ГБ'); };
$('#folder').onclick = () => call('folder:open');
$('#log').onclick = () => call('log:open');
$('#tgOpen').onclick = () => call('open', 'https://t.me/osylauncher');
$('#ghOpen').onclick = () => call('open', 'https://github.com/serhiiosypov-dev/OsyLauncher');

const LOADER_NAMES = { vanilla: 'Vanilla', fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge' };
const buildKind = p => `${p.mc}, ${LOADER_NAMES[p.loader] || p.loader}`;
function playtimeLabel(seconds) {
  const minutes = Math.floor((Number(seconds) || 0) / 60), hours = Math.floor(minutes / 60);
  if (!minutes) return '';
  return [hours && `${hours} ${window.osyT('ч')}`, hours < 100 && minutes % 60 && `${minutes % 60} ${window.osyT('мин')}`].filter(Boolean).join(' ');
}
const buildIcon = p => p.coverUrl ? `<img class="photo" src="${esc(p.coverUrl)}" alt="">` : `<img src="${window.osyScene.blockIcon(window.osyScene.biomeOf(p))}" alt="">`;
function renderPlay() {
  const button = $('#playbtn'), running = !!state.playing;
  button.textContent = window.osyT(running ? 'Остановить' : state.launching ? 'Запускаю…' : 'Играть');
  button.classList.toggle('stop', running);
  button.disabled = !running && (state.launching || !state.profiles.length);
}
function renderProfiles() {
  if (!state.profiles.find(p => p.id === state.sel)) state.sel = state.profiles.find(p => p.id === state.lastProfileId)?.id || (state.profiles[0] && state.profiles[0].id);
  const filter = $('#buildFilter');
  filter.hidden = state.profiles.length < 7;
  const query = filter.hidden ? '' : filter.value.trim().toLowerCase();
  const visible = state.profiles.filter(p => !query || `${p.name} ${p.mc} ${p.loader}`.toLowerCase().includes(query));
  $('#profiles').innerHTML = visible.map(p => `
    <button class="build${p.id === state.sel ? ' on' : ''}${p.id === state.playing ? ' running' : ''}" data-sel="${p.id}"${p.id === state.sel ? ' aria-current="true"' : ''}>
      <span class="slot">${buildIcon(p)}</span>
      <span><b>${esc(p.name)}</b><small>${p.id === state.playing ? window.osyT('Игра запущена') : esc(buildKind(p))}</small></span>
    </button>`).join('') || `<p class="builds-empty">${window.osyT(query ? 'Ничего не найдено.' : 'Пока пусто. Создайте первую сборку.')}</p>`;
  const p = state.profiles.find(x => x.id === state.sel);
  $('#dname').textContent = p ? p.name : window.osyT('Нет сборки');
  if (p) {
    const played = playtimeLabel(p.playSeconds);
    $('#dinfo').textContent = [
      `Minecraft ${buildKind(p)}.`,
      p.lastPlayed ? window.osyT('Последняя игра: {{date}}', { date: new Date(p.lastPlayed).toLocaleDateString(window.osyLocale(), { day: 'numeric', month: 'long' }) }) + '.' : window.osyT('Ещё не запускалась.'),
      played && window.osyT('В игре {{time}}.', { time: played }),
    ].filter(Boolean).join(' ');
  } else $('#dinfo').textContent = window.osyT('Создайте сборку, чтобы начать');
  $('#buildLinks').innerHTML = p ? [['data-build-mods', 'Моды', 'chest'], ['data-worlds', 'Миры', 'compass'], ['data-build-ach', 'Достижения', 'trophy'], ['data-build-shots', 'Скриншоты', 'painting'], ['data-profile-settings', 'Параметры', 'lever'], ['data-build-folder', 'Открыть папку', 'folder'], ['data-build-menu', 'Ещё', 'dots']].map(([key, label, icon]) => key === 'data-build-menu'
    ? `<button class="ghost icon-only" ${key}="${p.id}" title="${window.osyT(label)}" aria-label="${window.osyT(label)}">${window.osyPixels.html(icon)}</button>`
    : `<button class="ghost" ${key}="${p.id}" title="${window.osyT(label)}">${icon ? window.osyPixels.html(icon) : ''}<span>${window.osyT(label)}</span></button>`).join('') : `<button class="primary" data-build-new>${window.osyT('Новая сборка')}</button>`;
  fitBuildLinks();
  $('#playbtn').hidden = !p;
  renderPlay();
  if (state.sel) localStorage.setItem('sel', state.sel);
  applyAccent();
  showScene();
}
$('#buildFilter').oninput = renderProfiles;
function fillProfSelect() {
  $('#mprof').innerHTML = state.profiles.map(p => `<option value="${p.id}">${esc(p.name)} (${esc(buildKind(p))})</option>`).join('');
  $('#mprof').value = state.sel || '';
}

// Кнопки под сборкой всегда в одну строку. Не влезают — «Открыть папку» уходит в меню «Ещё»;
// всё ещё тесно — остаются только значки, а подписи видны при наведении.
function fitBuildLinks() {
  const row = $('#buildLinks'); if (!row) return;
  const wraps = () => { const tops = [...row.children].filter(b => b.offsetParent).map(b => b.offsetTop); return tops.length > 1 && Math.max(...tops) > Math.min(...tops) + 2; };
  row.classList.remove('tight', 'tighter');
  if (!row.offsetParent) return;
  if (wraps()) row.classList.add('tight');
  if (wraps()) row.classList.add('tighter');
}
new ResizeObserver(() => fitBuildLinks()).observe(document.querySelector('#buildLinks')?.parentElement || document.body);