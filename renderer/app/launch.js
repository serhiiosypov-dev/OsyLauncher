// Запуск игры: знакомство, проверка перед запуском, разбор сбоев, хранилище, ход загрузки.
async function openCrashAssistant(code, hint) {
  try {
    const result = await call('crash:analyze', { code, hint });
    $('#crashSummary').textContent = window.osyT(result.diagnosis);
    $('#crashExcerpt').textContent = result.excerpt || window.osyT('Нет строк лога для показа.');
    $('#crashDlg').showModal();
  } catch {}
}
// Приветствие для тех, кто только что скачал лаунчер: пять коротких шагов.
const onboardingSteps = [
  ['Привет! Это OsyLauncher', 'Лаунчер для Minecraft, в котором удобно играть с друзьями, ставить моды и обустраивать свой двор прямо на главной. Пара шагов — и можно играть.', [['compass', 'Любая версия'], ['chest', 'Моды'], ['heads', 'Друзья']]],
  ['Сборки и вход', 'Создайте сборку или импортируйте архив: версия Minecraft и загрузчик у каждой свои. Войдите через Microsoft или офлайн. Java лаунчер подготовит сам.', [['table', 'Своя сборка'], ['folder', 'Импорт архива'], ['nametag', 'Вход']]],
  ['Ваш двор на главной', 'Пейзаж на вкладке «Игра» живой. Ваш человечек сам гуляет и думает, а при каждом запуске занят своим делом: то сидит у костра, то рыбачит. Рядом кот и собака, под ёлкой каждый день подарок, а ночью приходят мобы.', [['fish', 'Занятия'], ['dog', 'Звери'], ['tree', 'Ёлка'], ['creeper', 'Мобы'], ['rocket', 'Салют']]],
  ['Играйте вместе', 'Добавьте друга по его коду. Друзья в сети приходят к вам во двор: им можно помахать или кинуть снежок. В мир друга можно зайти одной кнопкой.', [['heads', 'Гости'], ['snowball', 'Снежки'], ['map', 'Мир друга']]],
  ['Настройте под себя', 'Цвета, обои, язык и размер интерфейса меняются в настройках. Там же можно выключить снег, зверей, мобов и заставку. Кнопка «?» во дворе подскажет, что можно делать.', [['painting', 'Оформление'], ['help', 'Подсказка'], ['lever', 'Настройки']]],
];
let onboardingIndex = 0;
function renderOnboarding() {
  const step = onboardingSteps[onboardingIndex];
  $('#onboardingStep').textContent = window.osyT('Шаг {{current}} из {{total}}', { current: onboardingIndex + 1, total: onboardingSteps.length });
  $('#onboardingHeading').textContent = window.osyT(step[0]);
  $('#onboardingCopy').textContent = window.osyT(step[1]);
  $('#onboardingIcons').innerHTML = step[2].map(([icon, label]) => `<span>${window.osyPixels.html(icon)}${esc(window.osyT(label))}</span>`).join('');
  $('#onboardingDots').innerHTML = onboardingSteps.map((_, index) => '<i class="' + (index === onboardingIndex ? 'on' : '') + '"></i>').join('');
  $('#onboardingBack').disabled = onboardingIndex === 0;
  $('#onboardingNext').textContent = window.osyT(onboardingIndex === onboardingSteps.length - 1 ? 'Начать играть' : 'Далее');
}
function startOnboarding() {
  if (state.onboardingComplete || state.onboardingShown) return;
  state.onboardingShown = true; onboardingIndex = 0; renderOnboarding();
  if (!$('#onboardingDlg').open) $('#onboardingDlg').showModal();
  drawOnboarding();
}
// На каждом шаге фигурка стоит в новом месте.
function drawOnboarding() {
  const together = onboardingIndex === 3;
  window.osyPixels.postcard($('#onboardingScene'), { id: 'osy-intro', biome: ['plains', 'cherry', 'snow', 'taiga', 'desert'][onboardingIndex], people: [{ ...window.osyPlayer.look(), at: together ? .42 : .5 }, ...(together ? [{ skin: window.osySkin.starter('Мята'), at: .58 }] : [])] });
}
async function finishOnboarding() {
  state.onboardingComplete = true;
  localStorage.setItem('osy-yard-news', '1'); localStorage.setItem('osy-yard-news-2', '1');
  $('#onboardingDlg').close();
  try { await call('onboarding:complete'); } catch {}
  // Автоматически открываем меню аккаунта при первом запуске, если не вошли
  if (!state.account) setTimeout(() => toggleAccountMenu(true), 500);
}
$('#onboardingNext').onclick = () => onboardingIndex >= onboardingSteps.length - 1 ? finishOnboarding() : (onboardingIndex++, renderOnboarding(), drawOnboarding());
$('#onboardingBack').onclick = () => { onboardingIndex = Math.max(0, onboardingIndex - 1); renderOnboarding(); drawOnboarding(); };
$('#onboardingSkip').onclick = finishOnboarding;
const byteLabel = value => {
  let n = Number(value) || 0;
  const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ']; let unit = 0;
  while (n >= 1024 && unit < units.length - 1) { n /= 1024; unit++; }
  return n.toFixed(unit > 1 ? 1 : 0) + ' ' + window.osyT(units[unit]);
};
const storageGroupKeys = { profiles: 'Сборки', game: 'Файлы Minecraft', java: 'Java', backups: 'Резервные копии', temporary: 'Временные файлы', logs: 'Логи', other: 'Прочее' };
const filesLabel = count => window.osyT('Файлов: {{count}}', { count: count.toLocaleString(window.osyLocale()) });
async function renderStorage() {
  $('#storageSummary').textContent = window.osyT('Считаю размер файлов…');
  try {
    const data = await call('storage:overview');
    $('#storageSummary').innerHTML = '<b>' + byteLabel(data.total.bytes) + '</b><span>' + window.osyT('Занято всего') + '. ' + filesLabel(data.total.files) + '</span><p class="muted small">' + window.osyT('Свободно на диске') + ': ' + (data.freeBytes == null ? '—' : byteLabel(data.freeBytes)) + '</p>';
    $('#storageGroups').innerHTML = Object.entries(data.groups).filter(([, item]) => item.files).sort((a, b) => b[1].bytes - a[1].bytes).map(([key, item]) => '<div class="storage-group"><span>' + window.osyT(storageGroupKeys[key]) + '</span><b>' + byteLabel(item.bytes) + '</b><span>' + filesLabel(item.files) + '</span></div>').join('');
    $('#storageProfiles').innerHTML = data.profileSizes.map(item => '<div class="storage-profile"><span>' + esc(item.name) + '</span><b>' + byteLabel(item.bytes) + '</b></div>').join('') || '<p class="muted small">' + window.osyT('Пока пусто.') + '</p>';
  } catch {}
}
$('#storageOpen').onclick = async () => { $('#storageDlg').showModal(); await renderStorage(); };
$('#storageRefresh').onclick = renderStorage;
$('#storageClose').onclick = () => $('#storageDlg').close();
$('#storageClean').onclick = async () => {
  try {
    const result = await call('storage:clean');
    say(window.osyT('Удалено временных файлов: {{count}}, освобождено {{size}}', { count: result.removedFiles, size: byteLabel(result.removedBytes) }));
    await renderStorage();
  } catch {}
};
let pendingLaunchId = '', pendingServer = '';
async function launchProfile(id, server = '') {
  pendingLaunchId = '';
  if ($('#preflightDlg').open) $('#preflightDlg').close();
  state.launching = true; renderPlay();
  try { await call('game:launch', server ? { id, server } : id); }
  catch (error) { openCrashAssistant(1, error?.message || String(error)); }
  finally { state.launching = false; renderPlay(); $('#bar').hidden = true; }
}
async function preflightProfile(id, server = '') {
  try {
    const result = await call('profile:check', id);
    // Справочные заметки не мешают игре — окно открываем только при настоящих проблемах.
    if (!result.hasWarnings) return launchProfile(id, server);
    pendingLaunchId = id; pendingServer = server;
    $('#preflightList').innerHTML = result.issues.map(item => '<div class="preflight-item ' + item.level + '">' + window.osyT(item.key, item.values || {}) + '</div>').join('');
    $('#preflightLaunch').textContent = window.osyT(result.hasWarnings ? 'Запустить всё равно' : 'Продолжить');
    $('#preflightDlg').showModal();
  } catch (error) { openCrashAssistant(1, error?.message || String(error)); }
}
$('#preflightCancel').onclick = () => { pendingLaunchId = ''; $('#preflightDlg').close(); };
$('#preflightLaunch').onclick = () => pendingLaunchId && launchProfile(pendingLaunchId, pendingServer);
$('#crashClose').onclick = () => $('#crashDlg').close();
$('#crashOpenLog').onclick = () => call('log:open');

api.on('log', say);
api.on('game:presence', status => {
  window.dispatchEvent(new CustomEvent('osy-game-state', { detail: status }));
  state.playing = status?.playing ? status.id || state.sel : null; renderProfiles();
  window.osyPlayer.render();
});
api.on('profile:played', data => {
  const p = state.profiles.find(x => x.id === data.id);
  if (p) { Object.assign(p, data); state.lastProfileId = p.id; renderProfiles(); }
  loadWorldView(data.id);
});
api.on('closed', ({ code, signal, hint, stopped }) => {
  window.osySocial?.stopWorldShare().catch(() => {});
  if (state.sel) loadWorldView(state.sel);
  const failed = code !== 0 && !stopped;
  say(failed ? window.osyT('Игра завершилась с ошибкой (код {{code}}). {{hint}}', { code: code ?? signal ?? '—', hint: hint ? window.osyTranslateRuntime(hint) : window.osyT('Откройте лог в Настройках.') }) : window.osyT('Игра закрыта'));
  if (failed) { sfx.err(); notify('Игра завершилась с ошибкой', '', { force: true }); openCrashAssistant(code ?? 1, hint); }
});
api.on('progress', p => {
  $('#bar').hidden = !p;
  if (!p) return;
  $('#bar').classList.toggle('busy', p.pct < 0);
  $('#fill').style.width = Math.max(p.pct, 0) + '%';
  say(window.osyTranslateRuntime(p.text) + (p.pct >= 0 ? ` ${p.pct}%` : ''));
});
function showConnectionModStatus(result) {
  if (!result) return;
  const mod = result.mod === 'e4all' ? 'e4all' : 'e4mc';
  if (result.status === 'installed' && result.added) {
    const offline = result.offlineModeDefaulted ? ' · офлайн-доступ к LAN включён по умолчанию' : '';
    toast(`${mod} установлен${result.version ? ` (${result.version})` : ''}${offline}`);
  } else if (result.status === 'unavailable') notify('Нет подходящего мода для подключения к миру этой версии Minecraft', 'Для этой сборки не нашлась совместимая версия e4all или e4mc.', { force: true });
  else if (result.status === 'failed') notify('Не удалось установить мод для подключения к миру', result.message || '', { force: true });
  else if (result.status === 'unsupported') notify('Для подключения к миру выберите сборку с Fabric, Forge, NeoForge или Quilt', '', { force: true });
}
api.on('connection-mod:status', showConnectionModStatus);
function etaLabel(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const minutes = Math.floor(seconds / 60), rest = seconds % 60;
  return minutes ? `${minutes}:${String(rest).padStart(2, '0')}` : `${rest} ${window.osyT('с')}`;
}
let downloadsPaused = false;
let transferActive = false;
api.on('transfer', d => {
  const strip = $('#downloadStrip');
  if (d.done) {
    transferActive = false;
    if (downloadsPaused) {
      strip.hidden = false;
      $('#downloadText').textContent = window.osyT('Загрузки приостановлены');
      $('#downloadMeta').textContent = '';
      $('#downloadToggle').hidden = false;
    } else strip.hidden = true;
    return;
  }
  strip.hidden = false;
  transferActive = !d.failed;
  $('#downloadText').textContent = d.failed
    ? window.osyT('Загрузка прервалась. Повторите действие — файл продолжит скачиваться.')
    : `${window.osyTranslateRuntime(d.label || window.osyT('Загрузка'))}${d.paused ? ` · ${window.osyT('Пауза')}` : ''}`;
  const total = d.total ? `${byteLabel(d.received)} / ${byteLabel(d.total)}` : byteLabel(d.received);
  const speed = d.speed ? `${byteLabel(d.speed)}/${window.osyT('с')}` : '';
  const eta = d.eta != null ? `${window.osyT('Осталось')} ${etaLabel(d.eta)}` : '';
  $('#downloadMeta').textContent = [total, speed, eta].filter(Boolean).join('   ');
  $('#downloadToggle').hidden = !!d.failed || d.controllable === false;
  $('#downloadToggle').textContent = downloadsPaused ? window.osyT('Продолжить') : window.osyT('Пауза');
});
api.on('downloads:paused', paused => {
  downloadsPaused = !!paused;
  $('#downloadToggle').textContent = downloadsPaused ? window.osyT('Продолжить') : window.osyT('Пауза');
  if (downloadsPaused && !transferActive) {
    $('#downloadStrip').hidden = false;
    $('#downloadText').textContent = window.osyT('Загрузки приостановлены');
    $('#downloadMeta').textContent = '';
    $('#downloadToggle').hidden = false;
  } else if (!downloadsPaused && !transferActive) $('#downloadStrip').hidden = true;
});
$('#downloadToggle').onclick = () => call(downloadsPaused ? 'downloads:resume' : 'downloads:pause');
