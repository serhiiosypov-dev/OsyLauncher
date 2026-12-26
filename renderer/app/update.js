const UPDATE_LATER_KEY = 'osy-update-later', UPDATE_NOTED_KEY = 'osy-update-noted';
let updateInfo = null, updating = false;

function showUpdateBar() {
  const bar = $('#updateBar');
  if (!updateInfo?.available) { bar.hidden = true; return; }
  $('#updateTitle').textContent = window.osyT('Вышла версия {{version}}', { version: updateInfo.version });
  $('#updateNote').textContent = window.osyT('Сейчас у вас {{version}}. Сборки, миры и настройки сохранятся.', { version: updateInfo.current });
  const was = bar.hidden;
  bar.hidden = localStorage.getItem(UPDATE_LATER_KEY) === updateInfo.version && !updating;
  if (was && !bar.hidden) sfx.update();
}
async function checkUpdate() {
  try {
    const info = await api.invoke('update:check');
    if (!info?.available) { updateInfo = info; showUpdateBar(); return; }
    updateInfo = info;
    if (localStorage.getItem(UPDATE_NOTED_KEY) !== info.version) {
      localStorage.setItem(UPDATE_NOTED_KEY, info.version);
      if (typeof bellAdd === 'function') bellAdd('update', window.osyT('Вышла версия {{version}}', { version: info.version }), window.osyT('Нажмите, чтобы обновить лаунчер'), { go: 'update' });
      sfx.ok();
    }
    showUpdateBar();
  } catch {}
}
function openUpdate() { localStorage.removeItem(UPDATE_LATER_KEY); showUpdateBar(); }

$('#updateNews').onclick = async () => {
  const mine = () => newsList.some(n => n.id === 'v' + updateInfo?.version); if (!mine()) await loadNews();
  if (mine()) { bellTab = 'news'; toggleBell(true); bellTab = 'news'; bellRender(); } else if (updateInfo?.page) call('open', updateInfo.page).catch(() => {});
};
$('#updateCheck').onclick = async () => {
  const button = $('#updateCheck'); button.disabled = true; button.textContent = window.osyT('Проверяю…');
  try {
    await checkUpdate();
    if (updateInfo?.available) openUpdate(); else if (!updateInfo || updateInfo.error) { sfx.err(); toast('GitHub не ответил. Проверьте интернет и повторите.'); } else { sfx.ok(); toast(window.osyT('У вас самая новая версия: {{version}}', { version: updateInfo.current })); }
  } finally { button.disabled = false; button.textContent = window.osyT('Проверить обновления'); }
};
$('#updateLater').onclick = () => { if (updateInfo) localStorage.setItem(UPDATE_LATER_KEY, updateInfo.version); $('#updateBar').hidden = true; };
$('#updateGo').onclick = async () => {
  if (updating) return;
  updating = true;
  const go = $('#updateGo');
  go.disabled = true; go.textContent = window.osyT('Скачиваю…'); $('#updateLater').hidden = true;
  try {
    if ((await call('update:install'))?.later) { updating = false; go.disabled = false; go.textContent = window.osyT('Обновить'); $('#updateLater').hidden = false; return; }
    go.textContent = window.osyT('Устанавливаю…');
    $('#updateNote').textContent = window.osyT('Лаунчер закроется и через несколько секунд откроется уже новым.');
  } catch {
    updating = false; go.disabled = false; go.textContent = window.osyT('Обновить'); $('#updateLater').hidden = false;
  }
};
api.on('transfer', d => {
  if (!updating || !String(d?.label || '').startsWith('OsyLauncher ')) return;
  if (d.total && d.received) $('#updateGo').textContent = window.osyT('Скачиваю… {{percent}}%', { percent: Math.floor(d.received / d.total * 100) });
});
$('#language').addEventListener('change', () => setTimeout(showUpdateBar, 0));

setTimeout(checkUpdate, 4000);
setInterval(checkUpdate, 6 * 3600 * 1000);
