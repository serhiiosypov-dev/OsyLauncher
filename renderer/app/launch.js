let crashId = '';
async function openCrashAssistant(code, hint, failed = false, id = '') {
  try {
    crashId = id; const result = await call('crash:analyze', { id, code, hint: String(hint || '').replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, ''), failed });
    $('#crashSummary').textContent = window.osyTranslateRuntime(result.diagnosis);
    showCure(id && result.fix);
    $('#crashExcerpt').textContent = result.excerpt || window.osyT('Нет строк лога для показа.');
    if (!$('#crashDlg').open) $('#crashDlg').showModal();
    $('#crashExcerpt').scrollTop = $('#crashExcerpt').scrollHeight;
  } catch {}
}
function showCure(fix) {
  const names = fix?.names || [], plan = $('#crashPlan');
  plan.hidden = $('#crashRepair').hidden = !fix; $('#crashClose').className = fix ? 'ghost' : 'primary'; if (!fix) return;
  plan.textContent = fix.kind === 'memory' ? window.osyT('Кнопка «Починить» даст игре {{to}} ГБ памяти вместо {{from}} и запустит её снова.', fix)
    : names.length === 1 ? window.osyT('Кнопка «Починить» выключит мод {{name}} и запустит игру снова. Включить его обратно можно на вкладке «Моды».', { name: names[0] })
      : window.osyT('Кнопка «Починить» выключит моды {{names}} и запустит игру снова. Включить их обратно можно на вкладке «Моды».', { names: names.join(', ') });
}
const onboardingSteps = [
  ['Привет! Это OsyLauncher', 'Лаунчер для Minecraft, в котором удобно играть с друзьями, ставить моды и обустраивать свой двор прямо на главной. Пара шагов — и можно играть.', [['compass', 'Любая версия'], ['chest', 'Моды'], ['heads', 'Друзья']]],
  ['Сборки и вход', 'Создайте сборку или импортируйте архив: версия Minecraft и загрузчик у каждой свои. Войдите через Microsoft или офлайн. Java лаунчер подготовит сам.', [['table', 'Своя сборка'], ['folder', 'Импорт архива'], ['nametag', 'Вход']]],
  ['Ваш двор на главной', 'Пейзаж на вкладке «Игра» живой. Ваш человечек сам гуляет и думает, а при каждом запуске занят своим делом: то сидит у костра, то рыбачит. Рядом кот и собака, а под ёлкой каждый день подарок.', [['fish', 'Занятия'], ['dog', 'Звери'], ['tree', 'Ёлка'], ['rocket', 'Салют']]],
  ['Играйте вместе', 'Добавьте друга по его коду. Друзья в сети приходят к вам во двор: им можно помахать или кинуть снежок. В мир друга можно зайти одной кнопкой.', [['heads', 'Гости'], ['snowball', 'Снежки'], ['map', 'Мир друга']]],
  ['Настройте под себя', 'Цвета, обои, язык и размер интерфейса меняются в настройках. Там же можно выключить снег, зверей и заставку. Кнопка «?» во дворе подскажет, что можно делать.', [['painting', 'Оформление'], ['help', 'Подсказка'], ['gear', 'Настройки']]],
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
  if (!localStorage.getItem('osy-news-seen') && !localStorage.getItem('osy-news-since')) localStorage.setItem('osy-news-since', new Date().toISOString().slice(0, 10));
  if (!$('#onboardingDlg').open) $('#onboardingDlg').showModal();
  drawOnboarding();
}
function drawOnboarding() {
  const together = onboardingIndex === 3;
  window.osyPixels.postcard($('#onboardingScene'), { id: 'osy-intro', biome: ['plains', 'cherry', 'snow', 'taiga', 'desert'][onboardingIndex], people: [{ ...window.osyPlayer.look(), at: together ? .38 : .5, doing: ['wave', 'idle', 'play', 'idle', 'cheer'][onboardingIndex] }, ...(together ? [{ skin: window.osySkin.starter('Мята'), at: .62, doing: 'wave' }] : [])] });
}
async function finishOnboarding() {
  state.onboardingComplete = true;
  localStorage.setItem('osy-yard-news', '1'); localStorage.setItem('osy-yard-news-3', '1');
  $('#onboardingDlg').close();
  try { await call('onboarding:complete'); } catch {}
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
const storageGroupKeys = { profiles: 'Сборки', game: 'Файлы Minecraft', java: 'Java', backups: 'Резервные копии', deleted: 'Удалённые сборки', temporary: 'Временные файлы', logs: 'Логи', other: 'Прочее' };
const filesLabel = count => window.osyT('Файлов: {{count}}', { count: count.toLocaleString(window.osyLocale()) });
async function renderStorage() {
  $('#storageSummary').textContent = window.osyT('Считаю размер файлов…');
  try {
    const data = await call('storage:overview');
    $('#storageSummary').innerHTML = '<b>' + byteLabel(data.total.bytes) + '</b><span>' + window.osyT('Занято всего') + '. ' + filesLabel(data.total.files) + '</span><p class="muted small">' + window.osyT('Свободно на диске') + ': ' + (data.freeBytes == null ? '—' : byteLabel(data.freeBytes)) + '</p>';
    $('#storageGroups').innerHTML = Object.entries(data.groups).filter(([, item]) => item.files).sort((a, b) => b[1].bytes - a[1].bytes).map(([key, item]) => '<div class="storage-group"><span>' + window.osyT(storageGroupKeys[key]) + '</span><b>' + byteLabel(item.bytes) + '</b><span>' + filesLabel(item.files) + '</span></div>').join('');
    $('#storageProfiles').innerHTML = data.profileSizes.map(item => '<div class="storage-profile"><span translate="no">' + esc(item.name) + '</span><b>' + byteLabel(item.bytes) + '</b></div>').join('') || '<p class="muted small">' + window.osyT('Пока пусто.') + '</p>';
    const extra = data.unused, what = extra ? [extra.versions.length && 'Minecraft ' + extra.versions.slice(0, 6).join(', ') + (extra.versions.length > 6 ? '…' : ''), extra.java.length && 'Java ' + extra.java.join(', ')].filter(Boolean).join('; ') : '';
    const gone = data.groups.deleted.files ? await api.invoke('bin:list').catch(() => []) : [];
    $('#storageBin').hidden = !gone.length; $('#storageBinList').innerHTML = gone.map(b => `<div class="entry"><div><b translate="no">${esc(b.name)}</b><span class="muted">${esc(buildKind(b))}, ${byteLabel(b.bytes)}. ${window.osyT('Исчезнет через {{days}} дн.', { days: b.days })}</span></div><div class="entry-actions"><button class="ghost" data-bin-back="${esc(b.id)}">${window.osyT('Вернуть сборку')}</button><button class="ghost danger" data-bin-drop="${esc(b.id)}" data-name="${esc(b.name)}">${window.osyT('Удалить насовсем')}</button></div></div>`).join('');
    $('#storageUnused').hidden = !extra?.files; $('#storageUnusedNote').textContent = extra?.files ? byteLabel(extra.bytes) + (what ? ': ' + what : '') : '';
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
$('#storageBinList').onclick = async e => {
  const back = e.target.closest('[data-bin-back]')?.dataset.binBack, drop = e.target.closest('[data-bin-drop]');
  if (back) { if (await bringBuildBack(back)) await renderStorage(); return; }
  if (!drop || !await askDelete(window.osyT('Удалить сборку «{{name}}» насовсем? Вернуть её уже не получится.', { name: drop.dataset.name }))) return;
  try { await call('bin:drop', drop.dataset.binDrop); await renderStorage(); } catch {}
};
$('#storageFree').onclick = async e => {
  const button = e.currentTarget;
  if (!await askDelete(window.osyT('Удалить старые версии игры и Java, которые не нужны ни одной сборке? Сборки, миры, моды и копии останутся. Если файлы понадобятся снова, лаунчер скачает их сам.'))) return;
  button.disabled = true;
  try { const result = await call('storage:unused'); say(window.osyT('Освобождено {{size}}', { size: byteLabel(result.removedBytes) })); sfx.ok(); await renderStorage(); } catch {} finally { button.disabled = false; }
};
let pendingLaunchId = '', pendingServer = '', pendingPack = null;
async function launchProfile(id, server = '') {
  pendingLaunchId = '';
  if ($('#preflightDlg').open) $('#preflightDlg').close();
  if (state.launchCancel) { state.launchCancel = false; return say(window.osyT('Запуск отменён')); }
  setLaunching(true);
  try { await api.invoke('game:launch', server ? { id, server } : id); }
  catch (error) {
    const text = String(error?.message || error).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '');
    say(text);
    if (text !== 'Запуск отменён') { sfx.err(); openCrashAssistant(1, text, true, id); }
  } finally { state.launchCancel = false; setLaunching(false); $('#bar').hidden = true; }
}
async function friendPack(p) {
  if (!p?.friend) return null;
  const friend = socialItems.find(f => f.kind === 'friend' && f.online && f.id === p.friendId); if (!friend) return null;
  say(window.osyT('Спрашиваю у друга состав сборки…'));
  return window.osyWorld.askPack(window.osySocial, friend.id, { build: p.friendBuild || '', name: p.name.replace(/ \([^()]*\)$/, '') });
}
const issueText = item => window.osyT(item.key, item.note === 'friend' ? { date: item.values.at ? new Date(item.values.at).toLocaleDateString(window.osyLocale(), { day: 'numeric', month: 'long' }) : window.osyT('день, когда вы заходили к нему') } : item.values || {});
async function preflightProfile(id, server = '', retry = false) {
  try {
    const pack = await friendPack(state.profiles.find(p => p.id === id)), result = await call('profile:check', { id, pack, force: retry });
    if (state.launchCancel) { state.launchCancel = false; return say(window.osyT('Запуск отменён')); }
    const note = result.issues.find(item => item.note === 'friend');
    if (!result.hasWarnings && !retry) { if (note) toast(issueText(note)); return launchProfile(id, server); }
    pendingLaunchId = id; pendingServer = server; pendingPack = result.outdated ? pack : null;
    const items = result.hasWarnings ? result.issues : [{ level: 'ok', key: 'Всё в порядке. Включено модов: {{on}}, выключено: {{off}}.', values: result.mods }, ...result.issues];
    $('#preflightList').innerHTML = items.map(item => '<div class="preflight-item ' + item.level + '">' + esc(issueText(item)) + '</div>').join('');
    $('#preflightLaunch').textContent = window.osyT(result.hasWarnings ? 'Запустить всё равно' : 'Играть');
    $('#preflightUpdate').hidden = !pendingPack; $('#preflightLoader').hidden = !result.oldLoader;
    if (!$('#preflightDlg').open) $('#preflightDlg').showModal();
  } catch (error) {
    if (state.launchCancel) { state.launchCancel = false; return say(window.osyT('Запуск отменён')); }
    if (retry) return; openCrashAssistant(1, error?.message || String(error), true); }
}
async function preflightBusy(button, text, work) { const was = button.textContent, all = [$('#preflightRetry'), $('#preflightUpdate'), $('#preflightLoader'), $('#preflightLaunch')]; all.forEach(b => { b.disabled = true; }); button.textContent = window.osyT(text); try { await work(); } catch {} finally { all.forEach(b => { b.disabled = false; }); button.textContent = was; } }
$('#preflightRetry').onclick = e => preflightBusy(e.currentTarget, 'Проверяю…', () => preflightProfile(pendingLaunchId, pendingServer, true));
$('#preflightUpdate').onclick = e => preflightBusy(e.currentTarget, 'Обновляю…', async () => { const p = state.profiles.find(x => x.id === pendingLaunchId); await call('world:sync', { pack: pendingPack, friendId: p?.friendId, profileId: pendingLaunchId }); apply(await call('state')); await preflightProfile(pendingLaunchId, pendingServer, true); });
$('#preflightLoader').onclick = e => preflightBusy(e.currentTarget, 'Обновляю…', async () => { if (await updateLoader(pendingLaunchId)) await preflightProfile(pendingLaunchId, pendingServer, true); });
$('#preflightCancel').onclick = () => { pendingLaunchId = ''; $('#preflightDlg').close(); };
$('#preflightLaunch').onclick = () => !state.launching && pendingLaunchId && launchProfile(pendingLaunchId, pendingServer);
$('#crashClose').onclick = () => $('#crashDlg').close();
$('#crashRepair').onclick = async e => {
  const button = e.currentTarget, id = crashId; if (state.launching) return say(window.osyT('Подождите, пока игра запустится'));
  button.disabled = true;
  try { const { state: next, server } = await call('crash:fix', id); apply(next); refreshMods(); $('#crashDlg').close(); if (await secondGame(id)) launchProfile(id, server); }
  catch {} finally { button.disabled = false; }
};
$('#crashOpenLog').onclick = () => call('log:open', crashId).catch(() => {});

api.on('log', say);
api.on('notice', text => { say(text); notify(window.osyTranslateRuntime(text), '', { force: true }); });
api.on('game:presence', status => {
  window.dispatchEvent(new CustomEvent('osy-game-state', { detail: status }));
  state.playing = status?.playing ? status.id || state.sel : null; state.games = status?.games || (state.playing ? [state.playing] : []); renderProfiles();
  window.osyPlayer.render();
});
api.on('profile:played', data => {
  const p = state.profiles.find(x => x.id === data.id);
  if (p) { Object.assign(p, data); state.lastProfileId = p.id; renderProfiles(); }
  loadWorldView(data.id);
});
api.on('closed', ({ id, code, signal, hint, stopped }) => {
  closingGames.delete(id);
  if (!(state.games || []).length) window.osySocial?.stopWorldShare().catch(() => {});
  if (state.sel) loadWorldView(state.sel);
  const failed = code !== 0 && !stopped;
  say(failed ? window.osyT('Игра завершилась с ошибкой (код {{code}}). {{hint}}', { code: code ?? signal ?? '—', hint: hint ? window.osyTranslateRuntime(hint) : window.osyT('Откройте лог в Настройках.') }) : window.osyT('Игра закрыта'));
  if (failed) { sfx.err(); notify('Игра завершилась с ошибкой', '', { force: true }); openCrashAssistant(code ?? 1, hint, false, id); }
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
api.on('job', ({ name, on }) => { if (name === 'pack') { jobOn = on; $('#jobCancel').hidden = !on; $('#jobCancel').disabled = false; $('#toasts .toast-job')?.remove(); jobToast(); } });
$('#jobCancel').onclick = e => { e.currentTarget.disabled = true; cancelJob(); };
api.on('pack:extra', ask => {
  const dlg = $('#extraDlg'); if (!ask) { if (dlg.open) dlg.close(); return; }
  $('#extraNote').textContent = window.osyT('В сборке «{{name}}» это необязательно: выключите то, что вам не нужно.', { name: ask.name });
  $('#extraList').innerHTML = ask.list.map((f, i) => `<label class="set"><span translate="no">${esc(f.name)}<small>${esc([f.desc, f.size ? byteLabel(f.size) : ''].filter(Boolean).join(' · '))}</small></span><input type="checkbox" data-extra="${i}" ${f.on ? 'checked' : ''}></label>`).join('');
  $('#extraGo').onclick = () => { const paths = [...document.querySelectorAll('#extraList [data-extra]:checked')].map(el => ask.list[el.dataset.extra].path); dlg.close(); api.invoke('pack:extra', paths).catch(() => {}); };
  $('#extraCancel').onclick = () => { dlg.close(); cancelJob(); };
  if (!dlg.open) dlg.showModal(); jobToast();
});
$('#extraDlg').addEventListener('cancel', e => e.preventDefault());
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
