// Вход в аккаунт и первый запуск связи с друзьями.
$('#offline').onclick = async () => { try { apply(await call('login:offline', $('#nick').value)); toggleAccountMenu(false); say(window.osyT('Вход выполнен')); } catch {} };
$('#nick').onkeydown = event => { if (event.key === 'Enter') $('#offline').click(); };
$('#ms').onclick = async () => { toggleAccountMenu(false); say(window.osyT('Открываю окно Microsoft…')); try { apply(await call('login:ms')); say(window.osyT('Вход выполнен')); } catch {} };
$('#avatarPick').onclick = async () => { try { apply(await call('avatar:pick')); sfx.ok(); } catch {} };
$('#avatarClear').onclick = async () => { try { apply(await call('avatar:clear')); } catch {} };
$('#out').onclick = async () => { toggleAccountMenu(false); apply(await call('logout')); };
$('#accountFriends').onclick = () => { toggleAccountMenu(false); openTab('settings'); openSettingsPane('account'); $('#socialUsername').focus(); };
$('#socialConnect').onclick = async () => {
  const username = $('#socialUsername').value.trim() || 'Player';
  const button = $('#socialConnect'); button.disabled = true;
  $('#socialStatus').textContent = window.osyT('Подключаюсь…');
  try {
    const saved = await call('config:set', { socialUsername: username });
    apply(saved);
    socialItems = []; previousSocialItems = []; socialSnapshotReady = false;
    await window.osySocial.connect({ username });
    socialConnected = true;
    socialItems = await window.osySocial.list();
    noteSocialSnapshot(socialItems);
    setSocialStatus(window.osyT('Подключено'));
    renderFriends();
    say(window.osyT('Друзья подключены. Ваш код: {{code}}', { code: window.osySocial.profile.friend_code }));
    sfx.ok();
  } catch (error) {
    socialConnected = false; socialItems = [];
    setSocialStatus(String(error.message || error));
    renderFriends();
    say(String(error.message || error)); sfx.err();
  } finally { button.disabled = false; }
};
async function copyText(code, note) {
  if (!code) return;
  try { await navigator.clipboard.writeText(code); }
  catch {
    const helper = document.createElement('textarea'); helper.value = code; document.body.appendChild(helper); helper.select(); document.execCommand('copy'); helper.remove();
  }
  say(note); toast(note); sfx.ok();
}
const copySocialCode = () => copyText(window.osySocial?.profile?.friend_code, window.osyT('Код друга скопирован'));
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
    {
      try {
        await window.osySocial.connect({ username: initial.s.socialUsername || initial.account?.name || 'Player' });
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
