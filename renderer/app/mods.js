// Моды, ресурспаки, шейдеры и готовые сборки.
const CATS = [
  { n: 'Все' }, { n: 'Хорроры', q: 'horror' }, { n: 'Оптимизация', c: 'optimization' },
  { n: 'Технологии', c: 'technology' }, { n: 'Магия', c: 'magic' }, { n: 'Приключения', c: 'adventure' },
  { n: 'Мобы', c: 'mobs' }, { n: 'Миры', c: 'worldgen' }, { n: 'Декор', c: 'decoration' },
];
const PACK_CATS = [
  { n: 'Все' }, { n: 'Приключения', c: 'adventure' }, { n: 'Технологии', c: 'technology' }, { n: 'Магия', c: 'magic' }, { n: 'Квесты', c: 'quests' },
  { n: 'Сложные', c: 'challenging' }, { n: 'Лёгкие', c: 'lightweight' }, { n: 'Оптимизация', c: 'optimization' }, { n: 'Для игры с друзьями', c: 'multiplayer' },
];
let cats = CATS, cat = CATS[0];
function drawCats(list) {
  cats = list; cat = list[0];
  $('#chips').innerHTML = list.map((c, i) => `<button class="chip ${i ? '' : 'on'}" data-i="${i}">${window.osyT(c.n)}</button>`).join('');
}
drawCats(CATS);
$('#chips').onclick = e => {
  if (e.target.dataset.i === undefined) return;
  cat = cats[e.target.dataset.i];
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === e.target));
  searchMods();
};
let timer;
$('#q').oninput = () => { clearTimeout(timer); timer = setTimeout(searchMods, 350); };
$('#mprof').onchange = () => { searchMods(); listInstalled(); };
const curProfile = () => state.profiles.find(p => p.id === $('#mprof').value);
let contentType = 'mod', searchSeq = 0, shownHits = 0, installedProjects = new Set();
const compactNumber = n => new Intl.NumberFormat(window.osyLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0);
$('#contentType').onclick = e => {
  const button = e.target.closest('[data-type]'); if (!button || button.dataset.type === contentType) return;
  contentType = button.dataset.type;
  document.querySelectorAll('#contentType button').forEach(b => b.classList.toggle('on', b === button));
  const packs = contentType === 'modpack';
  $('#chips').hidden = contentType !== 'mod' && !packs;
  if (!$('#chips').hidden) drawCats(packs ? PACK_CATS : CATS);
  $('#mods').classList.toggle('packs', packs);
  $('#mprofField').hidden = packs;
  $('#installedFilter').value = '';
  searchMods(); listInstalled();
};
$('#modSort').onchange = () => searchMods();
$('#modsMore').onclick = () => searchMods(true);
const noMods = p => contentType === 'mod' && p.loader === 'vanilla';
function modRow(h) {
  const pack = contentType === 'modpack', installed = pack ? state.profiles.some(p => p.pack === h.id) : installedProjects.has(h.id), none = h.author && !h.compatible;
  const label = none ? 'Нет версии' : installed ? 'Установлено' : 'Установить';
  return `
      <div class="mod">
        <span class="slot">${h.icon ? `<img src="${esc(h.icon)}" alt="" loading="lazy">` : ''}</span>
        <div><b>${esc(h.title)}</b>${h.author ? `<span class="author-badge">${window.osyT('от Автора')}</span>` : ''}<p>${esc(h.desc)}</p>${h.downloads ? `<small>${window.osyT('Загрузок: {{count}}', { count: compactNumber(h.downloads) })}</small>` : ''}</div>
        <button class="${installed || none ? 'ghost' : 'primary'}" data-id="${esc(h.id)}" ${none || installed ? 'disabled' : ''}>${window.osyT(label)}</button>
      </div>`;
}
async function searchMods(more = false) {
  const packs = contentType === 'modpack', p = packs ? {} : curProfile(), seq = ++searchSeq;
  more = more === true;
  if (!more) { $('#modsMore').hidden = true; shownHits = 0; }
  if (!p) { $('#results').innerHTML = `<p class="muted">${window.osyT('Сначала создайте сборку.')}</p>`; return; }
  if (noMods(p)) {
    $('#results').innerHTML = `<div class="empty-card">${window.osyPixels.html('chest')}<div><h3>${window.osyT('В этой сборке нет модов')}</h3><p>${window.osyT('У Vanilla нет модов. Создайте сборку с Fabric, Forge, NeoForge или Quilt.')}</p><button class="primary" data-empty-new>${window.osyT('Новая сборка')}</button></div></div>`;
    $('#results [data-empty-new]').onclick = () => $('#new').click();
    return;
  }
  const isMod = contentType === 'mod' || packs, typed = $('#q').value.trim();
  const q = [typed, isMod && cat.q].filter(Boolean).join(' ');
  $('#modsMore').disabled = true;
  try {
    const [found, featured] = await Promise.all([
      call('mods:search', { q, cat: isMod ? cat.c : '', mc: p.mc, loader: p.loader, type: contentType, sort: $('#modSort').value, offset: shownHits }),
      isMod && !packs && !more && cat === CATS[0] ? call('mods:featured', { mc: p.mc, loader: p.loader }).catch(() => []) : [],
    ]);
    if (seq !== searchSeq) return;
    const authorMods = featured.filter(h => h.compatible).filter(h => !q || `${h.title} ${h.desc}`.toLowerCase().includes(q.toLowerCase()));
    const authorIds = new Set(authorMods.map(h => h.id));
    const html = [...authorMods, ...found.hits.filter(h => !authorIds.has(h.id))].map(modRow).join('');
    shownHits += found.hits.length;
    if (more) $('#results').insertAdjacentHTML('beforeend', html);
    else $('#results').innerHTML = html || `<p class="muted">${window.osyT('Ничего не найдено.')}</p>`;
    $('#modsMore').hidden = !found.hits.length || shownHits >= found.total;
  } catch {
    if (seq === searchSeq && !more) $('#results').innerHTML = `<p class="muted">${window.osyT('Modrinth не ответил. Проверьте интернет и повторите поиск.')}</p>`;
  } finally { $('#modsMore').disabled = false; }
}
$('#results').onclick = async e => {
  const button = e.target.closest('button[data-id]'), id = button?.dataset.id;
  if (!id) return;
  const pid = $('#mprof').value, type = contentType;
  button.disabled = true; button.textContent = window.osyT('Загрузка…');
  if (type === 'modpack') return installPack(id, button);
  try {
    const f = type === 'mod' ? await call('mods:install', { pid, project: id }) : await call('content:install', { pid, type, project: id });
    button.textContent = window.osyT('Установлено'); button.className = 'ghost';
    say(window.osyT('Установлено: {{name}}', { name: f })); listInstalled().catch(() => {});
  } catch (error) {
    button.disabled = false; button.textContent = window.osyT('Установить');
    const message = String(error?.message || 'Не удалось установить мод').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    $('#bar').hidden = true;
    say(message); notify('Ошибка установки', message, { force: true });
  }
};
async function installPack(project, button) {
  try {
    const { state: next, profileId, name } = await call('modpack:install', project);
    apply(next); state.sel = profileId; renderProfiles();
    button.textContent = window.osyT('Установлено'); button.className = 'ghost';
    sfx.ok(); say(window.osyT('Установлено: {{name}}', { name }));
    toast(window.osyT('Установлено: {{name}}', { name }), [window.osyT('Открыть'), () => openTab('play')]);
  } catch (error) {
    button.disabled = false; button.textContent = window.osyT('Установить');
    $('#bar').hidden = true;
    notify(window.osyT('Не удалось установить сборку'), String(error?.message || '').replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), { force: true });
  }
}
async function addContent(files) {
  const p = curProfile(); if (!p || contentType === 'modpack') return;
  try {
    const result = await call('content:add', { pid: p.id, type: contentType, files });
    if (!result) return;
    toast(result.skipped ? window.osyT('Добавлено: {{added}}, пропущено: {{skipped}}', result) : window.osyT('Добавлено: {{added}}', result));
    await listInstalled();
  } catch {}
}
$('#modsAdd').onclick = () => addContent();
let dragDepth = 0;
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('dragenter', e => { if (hasFiles(e) && !$('#mods').hidden && contentType !== 'modpack' && curProfile() && !noMods(curProfile())) { dragDepth++; $('#dropHint').hidden = false; } });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('#dropHint').hidden = true; });
window.addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault(); dragDepth = 0; $('#dropHint').hidden = true;
  if (!$('#mods').hidden) addContent([...e.dataTransfer.files].map(file => api.pathOf(file)).filter(Boolean));
});
$('#installedFilter').oninput = filterInstalled;
function filterInstalled() {
  const query = $('#installedFilter').hidden ? '' : $('#installedFilter').value.trim().toLowerCase();
  document.querySelectorAll('#installed .installed-mod').forEach(el => { el.hidden = !!query && !el.querySelector('b').textContent.toLowerCase().includes(query); });
}
// Ресурспаки и шейдеры — просто файлы в папке, без версий и истории.
async function listPacks(p, seq) {
  const files = await call('content:list', { pid: p.id, type: contentType });
  if (seq !== listSeq) return;
  installedProjects = new Set();
  $('#modsCount').textContent = files.length;
  $('#installedFilter').hidden = files.length < 8;
  $('#installed').innerHTML = files.map(f => `<div class="installed-mod"><div><b>${esc(f.file)}</b><span class="muted">${byteLabel(f.size)}</span></div><div class="installed-tools">${bareButton('rm', f.file, 'Удалить')}</div></div>`).join('') || `<p class="muted">${window.osyT('Пока ничего.')}</p>`;
  $('#modsUpdateNote').textContent = '';
  filterInstalled();
}
const BARE = { rm: 'tnt', 'mod-history': 'clock' };
const bareButton = (key, value, label) => `<button class="bare${key === 'rm' ? ' danger' : ''}" data-${key}="${esc(value)}" title="${window.osyT(label)}" aria-label="${window.osyT(label)}">${window.osyPixels.html(BARE[key])}</button>`;
let listSeq = 0;
async function listInstalled() {
  if (contentType === 'modpack') return;
  const p = curProfile(), seq = ++listSeq;
  if (!p) { $('#installed').innerHTML = ''; $('#modsCount').textContent = ''; $('#modsUpdateAll').disabled = true; return; }
  $('#modsUpdateAll').hidden = contentType !== 'mod';
  if (contentType !== 'mod') return listPacks(p, seq);
  const files = await call('mods:list', p.id);
  if (seq !== listSeq) return;
  $('#modsCount').textContent = files.length;
  $('#installedFilter').hidden = files.length < 8;
  installedProjects = new Set(files.map(m => m.project).filter(Boolean));
  document.querySelectorAll('#results button[data-id]').forEach(b => { if (installedProjects.has(b.dataset.id)) { b.disabled = true; b.className = 'ghost'; b.textContent = window.osyT('Установлено'); } });
  const draw = available => {
    $('#installed').innerHTML = files.map(m => {
      const update = available.get(m.file);
      const name = m.file.replace(/\.disabled$/i, '');
      const info = m.project ? (update ? window.osyT('Доступна версия {{version}}', { version: esc(update.version) }) : window.osyT('Текущая версия: {{version}}', { version: esc(m.version || window.osyT('Неизвестна')) })) : window.osyT('Не отслеживается Modrinth');
      return `<div class="installed-mod${m.disabled ? ' disabled' : ''}"><div><b>${esc(name)}</b><span class="muted">${info}, ${byteLabel(m.size)}</span></div><div class="installed-tools">${update ? `<button class="primary" data-update-project="${esc(update.project)}" data-update-version="${esc(update.versionId)}">${window.osyT('Обновить')}</button>` : ''}${m.project ? bareButton('mod-history', m.project, 'История версий') : ''}${bareButton('rm', m.file, 'Удалить')}<input type="checkbox" data-toggle="${esc(m.file)}" ${m.disabled ? '' : 'checked'} title="${window.osyT(m.disabled ? 'Включить' : 'Выключить')}" aria-label="${window.osyT(m.disabled ? 'Включить' : 'Выключить')}"></div></div>`;
    }).join('') || `<p class="muted">${window.osyT('Пока ничего.')}</p>`;
    filterInstalled();
  };
  const untracked = files.filter(m => !m.project).length;
  $('#modsUpdateNote').textContent = untracked
    ? window.osyT('Сборка не отслеживается: {{count}} мод(а) добавлено вручную или раньше; версия Modrinth неизвестна. Автообновление работает для модов, установленных через лаунчер.', { count: untracked })
    : window.osyT('Автообновление проверяет моды, установленные через лаунчер, и учитывает версию Minecraft и загрузчик.');
  draw(new Map());
  $('#modsUpdateAll').disabled = true;
  $('#modsUpdateAll').textContent = window.osyT('Проверяю обновления…');
  const updates = await call('mods:updates', p.id).catch(() => []);
  if (seq !== listSeq) return;
  draw(new Map(updates.map(u => [u.file, u])));
  $('#modsUpdateAll').disabled = !updates.length;
  $('#modsUpdateAll').textContent = updates.length ? `${window.osyT('Обновить все')} (${updates.length})` : window.osyT('Всё обновлено');
}
$('#modsFolder').onclick = () => curProfile() && call('content:folder', { pid: curProfile().id, type: contentType }).catch(() => {});
$('#installed').onclick = async e => {
  const update = e.target.closest('[data-update-project]');
  if (update) {
    update.disabled = true; update.textContent = '…';
    try { const file = await call('mods:update', { pid: $('#mprof').value, project: update.dataset.updateProject, versionId: update.dataset.updateVersion }); say(window.osyT('Мод обновлён: {{name}}', { name: file })); await listInstalled(); }
    catch { update.disabled = false; update.textContent = window.osyT('Обновить'); }
    return;
  }
  const tg = e.target.closest('[data-toggle]');
  if (tg) { try { await call('mods:toggle', { pid: $('#mprof').value, file: tg.dataset.toggle }); } catch {} return listInstalled(); }
  const remove = e.target.closest('[data-rm]');
  if (!remove) return;
  if (!await askDelete(window.osyT('Удалить мод {{name}}?', { name: remove.dataset.rm }))) return;
  try { await call(contentType === 'mod' ? 'mods:remove' : 'content:remove', { pid: $('#mprof').value, type: contentType, file: remove.dataset.rm }); sfx.ok(); } catch {}
  listInstalled();
};
$('#modsUpdateAll').onclick = async () => {
  const button = $('#modsUpdateAll');
  button.disabled = true;
  try {
    const updates = await call('mods:updates', $('#mprof').value);
    let done = 0;
    for (const item of updates) {
      button.textContent = window.osyT('Обновлено {{done}}/{{total}}', { done, total: updates.length });
      await call('mods:update', { pid: $('#mprof').value, project: item.project, versionId: item.versionId });
      done++;
    }
    say(updates.length ? window.osyT('Обновлено модов: {{count}}', { count: done }) : window.osyT('Обновлений нет'));
  } catch {}
  await listInstalled();
};
async function openModHistory(project) {
  try {
    const entries = await call('mods:history', { pid: $('#mprof').value, project });
    $('#modHistoryList').innerHTML = entries.map(h => `<article class="entry"><div><b>${window.osyT('Версия {{version}}', { version: esc(h.version) })}</b><span class="muted">${esc(new Date(h.updatedAt).toLocaleString(window.osyLocale()))}</span></div><button class="ghost" data-mod-rollback="${esc(h.id)}">${window.osyT('Откатить')}</button></article>`).join('') || `<p class="muted">${window.osyT('История версий пока пуста.')}</p>`;
    $('#modHistoryDlg').showModal();
  } catch {}
}
$('#modHistoryClose').onclick = () => $('#modHistoryDlg').close();
$('#modHistoryList').onclick = async e => {
  const id = e.target.closest('[data-mod-rollback]')?.dataset.modRollback;
  if (!id || !await ask(window.osyT('Вернуть выбранную версию мода?'))) return;
  try { const file = await call('mods:rollback', { pid: $('#mprof').value, historyId: id }); $('#modHistoryDlg').close(); say(window.osyT('Восстановлена версия мода: {{name}}', { name: file })); await listInstalled(); }
  catch {}
};
$('#installed').addEventListener('click', e => {
  const history = e.target.closest('[data-mod-history]');
  if (history) openModHistory(history.dataset.modHistory);
});
