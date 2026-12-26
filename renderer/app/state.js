const tabButtons = [...document.querySelectorAll('nav button')];
function activateTab(button) {
  closeBuildMenu();
  if (!state.launching && $('#bar').hidden) say('Готово');
  tabButtons.forEach(x => x.classList.toggle('on', x === button));
  document.querySelectorAll('main > section').forEach(section => section.hidden = section.id !== button.dataset.tab);
  if (button.dataset.tab === 'mods') { fillProfSelect(); searchMods(); listInstalled(); }
  if (button.dataset.tab === 'friends') showFriends();
  if (button.dataset.tab === 'skin') { window.osyPlayer.wardrobe(); window.osyPlayer.stage(); preview(); }
  if (button.dataset.tab === 'play') window.osyPlayer.place(true);
  if (button.dataset.tab === 'settings') { drawMe(); drawRam(); }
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
function apply(s) {
  state.profiles = s.profiles;
  $('#appVersion').textContent = s.version || '';
  state.s = s.s; state.account = s.account; state.accounts = s.accounts || []; state.avatar = s.avatar;
  Object.assign(state, { skin: s.skin, skinVariant: s.skinVariant, skinInGame: s.skinInGame, look: s.look || null, banner: s.banner, playLog: s.playLog, servers: s.servers });
  window.osyLook?.follow();
  state.playing = s.gamePresence?.playing ? s.gamePresence.id || null : null; state.games = s.games || []; state.totalRam = s.totalRam || 0;
  $('#gpuPanel').hidden = (s.cards || []).length < 2; $('#gpuNames').textContent = window.osyT('Игра пойдёт на самой быстрой, а не на экономной. У вас: {{names}}.', { names: (s.cards || []).join(', ') });
  if (s.totalRam) $('#ram').max = Math.max(2, Math.min(64, s.totalRam - 2), s.s.ram);
  $('#discordRow').hidden = !s.discord; $('#oneControls').checked = !!s.s.oneControls;
  if (document.activeElement !== $('#socialUsername')) $('#socialUsername').value = s.s.socialUsername || s.account?.name || '';
  state.lastProfileId = s.lastProfileId || null;
  state.onboardingComplete = s.onboardingComplete !== false;
  document.body.classList.toggle('has-account', !!s.account);
  for (const id of ['#who', '#whoName', '#meName']) $(id).setAttribute('translate', s.account ? 'no' : 'yes');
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
  fillRange($('#ram')); drawRam();
  $('#java').textContent = window.osyT('Лаунчер сам подготовит нужную Java внутри своей папки. Устанавливать JDK отдельно не нужно.');
  $('#accountSecurity').textContent = s.tokenProtection ? window.osyT('Токен Microsoft защищён системным шифрованием Windows.') : window.osyT('Системное шифрование недоступно: токен Microsoft не сохраняется на этом устройстве.');
  renderProfiles();
  window.osyPlayer.update();
  const nick = String(s.s.socialUsername || s.account?.name || '').trim().slice(0, 24), social = window.osySocial;
  if (nick && social?.profile && social.profile.username !== nick) social.updateProfile(nick);
  if (!state.onboardingComplete && !state.onboardingShown) setTimeout(startOnboarding, 700);
}
async function drawRam() {
  const auto = !!state.s?.autoRam, hint = $('#ramHint'); $('#ramRow').hidden = auto;
  if (!auto) { hint.textContent = state.totalRam ? window.osyT('На этом компьютере {{total}} ГБ. Оставьте Windows хотя бы 2–4 ГБ.', { total: state.totalRam }) : ''; return; }
  const p = state.profiles.find(x => x.id === state.sel); if (!p || $('#settings').hidden) return;
  const plan = await api.invoke('memory:of', p.id).catch(() => null); if (!plan || !state.s.autoRam) return;
  hint.textContent = window.osyT(plan.auto ? 'Сборка «{{name}}» получит {{ram}} ГБ.' : 'У сборки «{{name}}» своё число: {{ram}} ГБ.', { name: p.name, ram: plan.ram });
}
async function showFaces() {
  const own = state.avatar, face = own || await window.osySkin.face(window.osyPlayer.look().skin).catch(() => '');
  for (const id of ['#whoAvatar', '#menuFace', '#avatarPreview', '#settingsFace']) {
    const img = $(id);
    img.hidden = !face || !own && !state.account && id !== '#settingsFace';
    img.classList.toggle('photo', !!own);
    if (face && img.getAttribute('src') !== face) img.src = face;
  }
}
function renderAccounts() {
  const others = state.accounts.filter(a => !a.active);
  $('#accountList').innerHTML = others.map(a => `<div class="account-row"><button class="menu-item" data-account="${esc(a.key)}"><img class="face" alt=""><span><bdi translate="no">${esc(a.name)}</bdi><small>${window.osyT(a.type === 'ms' ? 'Аккаунт Microsoft' : 'Офлайн-профиль')}</small></span></button><button class="account-drop" data-account-drop="${esc(a.key)}" aria-label="${window.osyT('Убрать из списка')}" title="${window.osyT('Убрать из списка')}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9"/></svg></button></div>`).join('');
  others.forEach(async (a, i) => {
    const img = $('#accountList').children[i].querySelector('img'), face = await window.osySkin.face(a.skin || window.osySkin.starter(a.name)).catch(() => '');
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
  catch { try { apply(await call('state')); } catch {} return; }
  if (el.dataset.k === 'saveMemory') toast('Заработает после перезапуска лаунчера', [window.osyT('Перезапустить'), () => call('window:relaunch').catch(() => {})]);
});
$('#oneControls').onchange = async e => {
  const box = e.currentTarget;
  try {
    if (!box.checked) return apply(await call('config:set', { oneControls: false }));
    const from = (await call('controls:from')).map(id => state.profiles.find(p => p.id === id)).filter(Boolean);
    const id = from.length > 1 ? await askUser({ title: 'Откуда взять управление?', text: window.osyT('Клавиши и мышь этой сборки встанут во все остальные, когда вы их запустите.'), pick: from.map(p => [p.id, `${p.name} (${buildKind(p)})`]), ok: 'Взять отсюда' }) : from[0]?.id || '';
    if (id === null) box.checked = false; else apply(await call('controls:share', id));
  } catch { box.checked = !!state.s.oneControls; }
};
window.addEventListener('osy-language-change', () => { api.invoke('state').then(apply).catch(() => {}); });
$('#ram').oninput = e => { $('#ramv').textContent = e.target.value + ' ' + window.osyT('ГБ'); };
$('#folder').onclick = () => call('folder:open');
$('#log').onclick = () => call('log:open').catch(() => {});
$('#logFolder').onclick = () => call('log:folder').catch(() => {});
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
const isRunning = id => (state.games || []).includes(id);
let playTimer = 0;
function setLaunching(on) { if (on && !state.launching) state.launchAt = Date.now(); state.launching = on; renderPlay(); }
function renderPlay() {
  const button = $('#playbtn'), running = isRunning(state.sel), left = state.launching ? Math.max(0, 1000 - (Date.now() - state.launchAt)) : 0, cancel = !!state.launching && !left;
  clearTimeout(playTimer); if (left) playTimer = setTimeout(renderPlay, left + 20);
  button.textContent = window.osyT(running ? 'Остановить' : cancel ? 'Отменить запуск' : state.launching ? 'Запускаю…' : 'Играть');
  button.classList.toggle('stop', running || cancel);
  button.disabled = !running && (left > 0 || state.launchCancel && state.launching || !state.profiles.length);
}
let shownSel = '', keepShown = false;
const showSelected = () => $('#profiles .on')?.scrollIntoView({ block: 'nearest' });
new ResizeObserver(() => { if (keepShown) showSelected(); }).observe($('#profiles'));
for (const name of ['wheel', 'pointerdown', 'keydown']) $('#profiles').addEventListener(name, () => { keepShown = false; }, { passive: true });
function renderProfiles() {
  if (!state.profiles.find(p => p.id === state.sel)) state.sel = state.profiles.find(p => p.id === state.lastProfileId)?.id || (state.profiles[0] && state.profiles[0].id);
  const filter = $('#buildFilter');
  filter.hidden = state.profiles.length < 7;
  const query = filter.hidden ? '' : filter.value.trim().toLowerCase();
  const visible = state.profiles.filter(p => !query || `${p.name} ${p.mc} ${p.loader}`.toLowerCase().includes(query));
  $('#profiles').innerHTML = visible.map(p => `
    <button class="build${p.id === state.sel ? ' on' : ''}${isRunning(p.id) ? ' running' : ''}" data-sel="${p.id}"${p.id === state.sel ? ' aria-current="true"' : ''}>
      <span class="slot">${buildIcon(p)}</span>
      <span><b translate="no">${esc(p.name)}</b><small>${isRunning(p.id) ? window.osyT('Игра запущена') : esc(buildKind(p))}</small></span>
    </button>`).join('') || `<p class="builds-empty">${window.osyT(query ? 'Ничего не найдено.' : 'Пока пусто. Создайте первую сборку.')}</p>`;
  if (shownSel !== state.sel && $('#profiles').offsetParent) { shownSel = state.sel; keepShown = true; showSelected(); }
  const p = state.profiles.find(x => x.id === state.sel);
  $('#dname').setAttribute('translate', p ? 'no' : 'yes'); $('#dname').textContent = p ? p.name : window.osyT('Нет сборки');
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

function fitBuildLinks() {
  const row = $('#buildLinks'); if (!row) return;
  const wraps = () => { const tops = [...row.children].filter(b => b.offsetParent).map(b => b.offsetTop); return tops.length > 1 && Math.max(...tops) > Math.min(...tops) + 2; };
  row.classList.remove('tight', 'tighter');
  if (!row.offsetParent) return;
  if (wraps()) row.classList.add('tight');
  if (wraps()) row.classList.add('tighter');
}
new ResizeObserver(() => fitBuildLinks()).observe(document.querySelector('#buildLinks')?.parentElement || document.body);