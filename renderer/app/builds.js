// Сборки: меню, скриншоты, миры, копии, параметры, создание новой.
const buildMenu = $('#buildMenu');
function openBuildMenu(id, x, y, above = false) {
  const p = state.profiles.find(item => item.id === id); if (!p) return;
  const item = (key, label, cls = '', icon = '') => `<button class="menu-item ${cls}" role="menuitem" ${key}="${p.id}">${icon ? window.osyPixels.html(icon) : ''}${window.osyT(label)}</button>`;
  buildMenu.innerHTML = [
    item('data-profile-rename', 'Переименовать', '', 'nametag'), item('data-profile-duplicate', 'Дублировать', '', 'copy'), item('data-build-biome', 'Сменить пейзаж', '', 'map'),
    item('data-profile-cover', 'Поставить обложку', '', 'painting'), p.coverUrl ? item('data-profile-cover-clear', 'Убрать обложку', '', 'barrier') : '', '<hr>',
    item('data-build-folder', 'Открыть папку', 'only-tight', 'folder'), item('data-backup-list', 'Резервные копии', '', 'barrel'), item('data-profile-export', 'Экспорт', '', 'pearl'), item('data-repair', 'Починить файлы', '', 'anvil'), '<hr>',
    state.profiles[0] !== p ? item('data-profile-up', 'Поднять в списке', '', 'up') : '', state.profiles.at(-1) !== p ? item('data-profile-down', 'Опустить в списке', '', 'down') : '',
    item('data-del', 'Удалить', 'danger', 'tnt'),
  ].join('');
  if (buildMenu.hidden) sfx.menu();
  buildMenu.hidden = false;
  const box = buildMenu.getBoundingClientRect();
  buildMenu.style.left = `${Math.max(8, Math.min(x, innerWidth - box.width - 8))}px`;
  buildMenu.style.top = `${Math.max(8, Math.min(above ? y - box.height : y, innerHeight - box.height - 8))}px`;
  buildMenu.querySelector('button').focus({ preventScroll: true });
}
const closeBuildMenu = () => { buildMenu.hidden = true; };
document.addEventListener('pointerdown', e => { if (!e.target.closest('#buildMenu, [data-build-menu]')) closeBuildMenu(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeBuildMenu();
  if (buildMenu.hidden || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const items = [...buildMenu.querySelectorAll('button')], at = items.indexOf(document.activeElement);
  items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
});
$('#profiles').oncontextmenu = e => {
  const id = e.target.closest('[data-sel]')?.dataset.sel; if (!id) return;
  e.preventDefault(); openBuildMenu(id, e.clientX, e.clientY);
};
$('#profiles').ondblclick = e => { const id = e.target.closest('[data-sel]')?.dataset.sel; if (id && !state.playing && !state.launching) launchFromButton(id); };

// ---------- скриншоты и пейзаж ----------
let shotsId = '';
async function openShots(id) {
  shotsId = id;
  const p = state.profiles.find(x => x.id === id); if (!p) return;
  try {
    const shots = await call('shots:list', id);
    $('#shotsTitle').textContent = `${window.osyT('Скриншоты')}: ${p.name}`;
    $('#shotsList').innerHTML = shots.map(s => `<div class="shot" data-file="${esc(s.file)}"><button class="shot-open" data-shot="open" title="${esc(s.file)}"><img src="${esc(s.url)}" loading="lazy" alt=""></button><div class="row"><button class="text-btn" data-shot="cover">${window.osyT('На обложку')}</button><button class="text-btn" data-shot="delete">${window.osyT('Удалить')}</button></div></div>`).join('') || `<p class="muted">${window.osyT('Скриншотов пока нет. В игре нажмите F2, и снимок появится здесь.')}</p>`;
    if (!$('#shotsDlg').open) $('#shotsDlg').showModal();
  } catch {}
}
$('#shotsList').onclick = async e => {
  const action = e.target.closest('[data-shot]')?.dataset.shot, file = e.target.closest('[data-file]')?.dataset.file;
  if (!action || !file) return;
  try {
    if (action === 'open') await call('shots:open', { id: shotsId, file });
    if (action === 'cover') { apply(await call('shots:cover', { id: shotsId, file })); toast('Обложка сборки обновлена'); }
    if (action === 'delete' && await askDelete(window.osyT('Переместить скриншот в корзину?'))) { await call('shots:delete', { id: shotsId, file }); await openShots(shotsId); }
  } catch {}
};
$('#shotsFolder').onclick = () => call('shots:folder', shotsId).catch(() => {});
$('#shotsClose').onclick = () => $('#shotsDlg').close();
let biomeId = '';
function openBiomes(id) {
  biomeId = id;
  const p = state.profiles.find(x => x.id === id); if (!p) return;
  const mine = !p.worldOff && worldViews[id], current = mine ? 'world' : window.osyScene.biomeOf(p);
  $('#biomeList').innerHTML = `<button class="biome${mine ? ' on' : ''}" data-biome="world" data-tip="${window.osyT('Место, где вы вышли из игры. Видите его только вы.')}"><img src="${window.osyScene.blockIcon('plains')}" alt="">${window.osyT('Мой мир')}</button>` + Object.entries(window.osyScene.BIOMES).map(([key, b]) => `<button class="biome${key === current ? ' on' : ''}" data-biome="${key}"><img src="${window.osyScene.blockIcon(key)}" alt="">${window.osyT(b.name)}</button>`).join('');
  if (!$('#biomeDlg').open) $('#biomeDlg').showModal();
}
$('#biomeList').onclick = async e => {
  const biome = e.target.closest('[data-biome]')?.dataset.biome; if (!biome) return;
  state.sel = biomeId;
  if (biome === 'world') {
    try {
      apply(await call('profile:world', { id: biomeId, on: true }));
      await loadWorldView(biomeId);
      if (!worldViews[biomeId]) toast('В этой сборке пока нет своего мира: зайдите в одиночную игру');
      openBiomes(biomeId);
    } catch {}
    return;
  }
  try { apply(await call('profile:biome', { id: biomeId, biome })); openBiomes(biomeId); } catch {}
};
$('#biomeClose').onclick = () => $('#biomeDlg').close();

async function buildAction(e) {
  const on = key => e.target.closest(`[data-${key}]`)?.getAttribute(`data-${key}`);
  const menu = e.target.closest('[data-build-menu]');
  if (menu) { const r = menu.getBoundingClientRect(); buildMenu.hidden ? openBuildMenu(menu.dataset.buildMenu, r.left, r.top - 6, true) : closeBuildMenu(); return; }
  const fromMenu = !!e.target.closest('#buildMenu'); if (fromMenu) closeBuildMenu();
  if (e.target.closest('[data-build-new]')) return $('#new').click();
  if (on('build-mods')) return openTab('mods');
  if (on('build-shots')) return openShots(on('build-shots'));
  if (on('build-ach')) return openAchievements(on('build-ach'));
  if (on('build-biome')) return openBiomes(on('build-biome'));
  if (on('build-folder')) { try { await call('profile:open', on('build-folder')); } catch {} return; }
  const repair = on('repair'), exportId = on('profile-export'), showBackups = on('backup-list'), profileSettings = on('profile-settings'), worlds = on('worlds');
  const rename = on('profile-rename'), duplicate = on('profile-duplicate'), cover = on('profile-cover'), clearCover = on('profile-cover-clear');
  const moveUp = on('profile-up'), moveDown = on('profile-down'), del = on('del'), card = e.target.closest('[data-sel]');
  if (rename) {
    const p = state.profiles.find(x => x.id === rename), name = await askUser({ title: 'Новое название сборки', value: p?.name || '', ok: 'Переименовать' });
    if (name && name !== p?.name) try { apply(await call('profile:rename', { id: rename, name })); say(window.osyT('Профиль переименован')); } catch {}
  } else if (duplicate) {
    try { const result = await call('profile:duplicate', duplicate); apply(result.state); state.sel = result.profileId; renderProfiles(); say(window.osyT('Профиль скопирован')); } catch {}
  } else if (cover) {
    try { const result = await call('profile:cover:set', cover); if (result) { apply(result); say(window.osyT('Обложка сборки обновлена')); } } catch {}
  } else if (clearCover) {
    try { apply(await call('profile:cover:clear', clearCover)); } catch {}
  } else if (moveUp || moveDown) {
    try { apply(await call('profile:reorder', { id: moveUp || moveDown, direction: moveUp ? -1 : 1 })); } catch {}
  } else if (profileSettings) openProfileSettings(profileSettings);
  else if (worlds) openWorldManager(worlds);
  else if (repair) {
    try {
      const result = await call('profile:repair', repair);
      const text = window.osyT('Восстановление завершено · исправлено модов: {{count}}', { count: result.repairedMods });
      say(result.untrackedMods ? `${text} · ${window.osyT('Неотслеживаемых модов: {{count}}', { count: result.untrackedMods })}` : text);
    } catch {} finally { $('#bar').hidden = true; }
  } else if (exportId) {
    if (!await ask(window.osyT('В архив попадут файлы профиля и сохранённые миры. Передавайте архив только тем, кому доверяете.'))) return;
    try { const result = await call('profile:export', exportId); if (result) say(window.osyT('Сборка экспортирована: {{file}}', { file: result.file })); }
    catch {}
  } else if (showBackups) {
    await openBackups(showBackups);
  }
  else if (del) {
    if (await askDelete(window.osyT('Полностью удалить сборку, её файлы, миры и резервные копии?'))) try { apply(await call('profile:del', { id: del, deleteFiles: true })); } catch {}
  }
  else if (card && state.sel !== card.dataset.sel) {
    state.sel = card.dataset.sel; renderProfiles();
    document.querySelector(`#profiles [data-sel="${CSS.escape(state.sel)}"]`)?.focus({ preventScroll: true });
  }
}
for (const id of ['#profiles', '#buildLinks', '#buildMenu']) $(id).onclick = buildAction;
let settingsProfileId = '';
async function openProfileSettings(id) {
  const p = state.profiles.find(x => x.id === id); if (!p) return;
  const s = p.settings || {};
  settingsProfileId = id;
  $('#profileSettingsTitle').textContent = `${window.osyT('Параметры сборки')}: ${p.name}`;
  try { $('#profilePath').value = await call('profile:path', id); } catch { return; }
  $('#profileRam').value = s.ram || state.s?.ram || 4;
  $('#profileWidth').value = s.width || state.s?.width || 854;
  $('#profileHeight').value = s.height || state.s?.height || 480;
  $('#profileJvmArgs').value = s.jvmArgs || state.s?.jvmArgs || '';
  $('#profileFullscreen').checked = s.fullscreen ?? state.s?.fullscreen ?? false;
  $('#profileSettingsDlg').showModal();
}
$('#profileOpenFolder').onclick = async () => { try { await call('profile:open', settingsProfileId); } catch {} };
$('#profileDeleteFiles').onclick = async () => {
  if (!await askDelete(window.osyT('Удалить все файлы этой сборки, включая моды и сохранённые миры? Сам профиль останется в списке.'))) return;
  try { await call('profile:delete-files', settingsProfileId); say(window.osyT('Файлы сборки удалены')); } catch {}
};
$('#profileSettingsDelete').onclick = async () => {
  if (!await askDelete(window.osyT('Полностью удалить сборку, её файлы, миры и резервные копии?'))) return;
  try { apply(await call('profile:del', { id: settingsProfileId, deleteFiles: true })); $('#profileSettingsDlg').close(); say(window.osyT('Сборка и её файлы удалены')); } catch {}
};
$('#profileSettingsCancel').onclick = () => $('#profileSettingsDlg').close();
$('#profileSettingsSave').onclick = async () => {
  try {
    apply(await call('profile:settings:set', { id: settingsProfileId, settings: { ram: +$('#profileRam').value, width: +$('#profileWidth').value, height: +$('#profileHeight').value, jvmArgs: $('#profileJvmArgs').value, fullscreen: $('#profileFullscreen').checked } }));
    $('#profileSettingsDlg').close(); say(window.osyT('Параметры сборки сохранены'));
  } catch {}
};
let worldsProfileId = '';
async function openWorldManager(id) {
  worldsProfileId = id;
  const p = state.profiles.find(x => x.id === id); if (!p) return;
  $('#worldsTitle').textContent = `${window.osyT('Миры')}: ${p.name}`;
  try {
    const worlds = await call('worlds:list', id);
    $('#worldsList').innerHTML = worlds.map(w => `<article class="entry"><div><b>${esc(w.name)}</b><span class="muted">${window.osyT('Изменён: {{date}}', { date: esc(new Date(w.modifiedAt).toLocaleString(window.osyLocale())) })}. ${window.osyT('Копий: {{count}}', { count: w.backups.length })}</span></div><div class="entry-actions"><button class="ghost" data-world-backup="${esc(w.name)}">${window.osyT('Создать копию')}</button>${w.backups.length ? `<select data-world-restore-select="${esc(w.name)}">${w.backups.map(b => `<option value="${esc(b.id)}">${esc(new Date(b.createdAt).toLocaleString(window.osyLocale()))}</option>`).join('')}</select><button class="ghost" data-world-restore="${esc(w.name)}">${window.osyT('Восстановить')}</button>` : ''}</div></article>`).join('') || `<p class="muted">${window.osyT('Сохранённых миров пока нет.')}</p>`;
    $('#worldsDlg').showModal();
  } catch {}
}
$('#worldsClose').onclick = () => $('#worldsDlg').close();
$('#worldsOpenFolder').onclick = () => call('worlds:open', worldsProfileId);
$('#worldsList').onclick = async e => {
  const backup = e.target.closest('[data-world-backup]')?.dataset.worldBackup;
  const restore = e.target.closest('[data-world-restore]')?.dataset.worldRestore;
  try {
    if (backup) { await call('worlds:backup', { id: worldsProfileId, world: backup }); say(window.osyT('Копия мира создана')); $('#worldsDlg').close(); await openWorldManager(worldsProfileId); }
    if (restore) {
      const select = $(`[data-world-restore-select="${CSS.escape(restore)}"]`);
      if (await ask(window.osyT('Текущий мир перед восстановлением тоже будет сохранён в копиях. Продолжить?'))) { await call('worlds:restore', { id: worldsProfileId, world: restore, backupId: select.value }); say(window.osyT('Мир восстановлен')); $('#worldsDlg').close(); await openWorldManager(worldsProfileId); }
    }
  } catch {}
};
$('#importProfile').onclick = async () => {
  try {
    const result = await call('profile:import');
    if (result) { apply(await call('state')); state.sel = result.profile.id; renderProfiles(); say(window.osyT('Сборка импортирована: {{name}}', { name: result.profile.name })); }
  } catch {}
};
let backupProfileId = '';
async function openBackups(profileId) {
  backupProfileId = profileId;
  const p = state.profiles.find(x => x.id === profileId);
  $('#backupHint').textContent = window.osyT('Копии сборки «{{name}}». Перед восстановлением текущая папка автоматически сохранится как резервная копия.', { name: p?.name || '' });
  try {
    const backups = await call('backup:list', profileId);
    $('#backupList').innerHTML = backups.map(b => `
      <div class="entry">
        <div><b>${esc(new Date(b.createdAt).toLocaleString(window.osyLocale()))}</b><span class="muted">${esc(buildKind(b))}</span></div>
        <div class="entry-actions"><button class="ghost" data-backup-restore="${esc(b.id)}">${window.osyT('Восстановить')}</button><button class="ghost" data-backup-delete="${esc(b.id)}">${window.osyT('Удалить')}</button></div>
      </div>`).join('') || `<p class="muted">${window.osyT('Пока нет резервных копий.')}</p>`;
    if (!$('#backupDlg').open) $('#backupDlg').showModal();
  } catch {}
}
$('#backupCreate').onclick = async () => {
  const button = $('#backupCreate'); button.disabled = true;
  try { await call('backup:create', backupProfileId); say(window.osyT('Резервная копия создана')); await openBackups(backupProfileId); }
  catch {} finally { button.disabled = false; }
};
$('#backupClose').onclick = () => $('#backupDlg').close();
$('#backupList').onclick = async e => {
  const restoreId = e.target.closest('[data-backup-restore]')?.dataset.backupRestore;
  const deleteId = e.target.closest('[data-backup-delete]')?.dataset.backupDelete;
  if (restoreId && await ask(window.osyT('Заменить файлы этой сборки выбранной копией? Текущие файлы будут сначала сохранены отдельно.'))) {
    try { await call('backup:restore', { id: backupProfileId, backupId: restoreId }); $('#backupDlg').close(); say(window.osyT('Сборка восстановлена')); }
    catch {}
  } else if (deleteId && await askDelete(window.osyT('Удалить эту резервную копию без возможности восстановления?'))) {
    try { await call('backup:delete', { id: backupProfileId, backupId: deleteId }); await openBackups(backupProfileId); say(window.osyT('Копия удалена')); }
    catch {}
  }
};
async function launchFromButton(id, server = '') {
  if (!id || state.launching) return;
  if (!state.account) { say(window.osyT('Войдите через Microsoft или введите ник, чтобы играть')); toggleAccountMenu(true); return; }
  state.launching = true; renderPlay();
  try { await preflightProfile(id, server); }
  finally { state.launching = false; renderPlay(); }
}
$('#playbtn').onclick = async () => {
  if (!state.playing) return launchFromButton(state.sel);
  if (await askUser({ title: 'Остановить игру?', text: window.osyT('Несохранённые изменения в мире могут пропасть. Надёжнее выйти через меню игры.'), ok: 'Остановить', danger: true })) call('game:stop').catch(() => {});
};

// ---------- новая сборка ----------
async function loadVersions() {
  if (!state.versions.length) { try { state.versions = await call('versions'); } catch { return; } }
  const all = $('#pall').checked;
  $('#pver').innerHTML = state.versions.filter(v => all || v.type === 'release').map(v => `<option value="${v.id}">${v.id}</option>`).join('');
  updateReleaseDate();
}
function updateReleaseDate() {
  const v = state.versions.find(x => x.id === $('#pver').value);
  if (!v) { $('#releaseDate').textContent = window.osyT('Выберите версию, чтобы увидеть дату релиза'); return; }
  const lang = window.osyLocale();
  const date = v.releaseTime ? new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(v.releaseTime)) : '—';
  const type = v.type === 'release' ? window.osyT('Релиз') : v.type === 'snapshot' ? window.osyT('Снапшот') : v.type;
  $('#releaseDate').textContent = `${type}, ${date}`;
}
$('#new').onclick = async () => { $('#dlg').showModal(); await loadVersions(); };
$('#ploaderPick').innerHTML = [...$('#ploader').options].map(o => `<button type="button" class="${o.selected ? 'on' : ''}" data-loader="${o.value}">${o.textContent}</button>`).join('');
$('#ploaderPick').onclick = e => {
  const loader = e.target.closest('[data-loader]')?.dataset.loader; if (!loader) return;
  $('#ploader').value = loader;
  document.querySelectorAll('#ploaderPick button').forEach(b => b.classList.toggle('on', b.dataset.loader === loader));
};
$('#pall').onchange = loadVersions;
$('#pver').onchange = updateReleaseDate;
$('#language').addEventListener('change', () => { updateReleaseDate(); renderProfiles(); });
$('#ppack').onclick = () => { $('#dlg').close(); openTab('mods'); $('#contentType [data-type="modpack"]').click(); };
$('#pcancel').onclick = () => $('#dlg').close();
$('#pok').onclick = async () => {
  const mc = $('#pver').value;
  if (!mc) return;
  const v = state.versions.find(x => x.id === mc);
  const button = $('#pok');
  button.disabled = true;
  try {
    const result = await call('profile:add', { name: $('#pname').value.trim() || `Minecraft ${mc}`, mc, type: v.type, loader: $('#ploader').value });
    state.sel = result.profiles.at(-1)?.id || state.sel;
    apply(result); $('#pname').value = '';
    showConnectionModStatus(result.connectivity);
    $('#dlg').close();
  } catch (error) {
    say(error?.message || 'Не удалось создать сборку');
    notify('Не удалось создать сборку', error?.message || '', { force: true });
  } finally { button.disabled = false; }
};
