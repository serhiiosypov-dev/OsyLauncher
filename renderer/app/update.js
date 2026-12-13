// Новая версия лаунчера: полоска сверху «Вышла версия …» с кнопкой «Обновить» и запись в колокольчике.
// Скачивание, проверку файла и установку делает main/update.js.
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
// Из колокольчика: показать полоску снова, даже если раньше нажали «Позже».
function openUpdate() { localStorage.removeItem(UPDATE_LATER_KEY); showUpdateBar(); }

$('#updateLater').onclick = () => { if (updateInfo) localStorage.setItem(UPDATE_LATER_KEY, updateInfo.version); $('#updateBar').hidden = true; };
$('#updateGo').onclick = async () => {
  if (updating) return;
  updating = true;
  const go = $('#updateGo');
  go.disabled = true; go.textContent = window.osyT('Скачиваю…'); $('#updateLater').hidden = true;
  try {
    await call('update:install');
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
