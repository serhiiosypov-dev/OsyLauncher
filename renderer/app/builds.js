const buildMenu = $('#buildMenu');
function openBuildMenu(id, x, y, above = false) {
  const p = state.profiles.find(item => item.id === id); if (!p) return;
  const item = (key, label, cls = '', icon = '') => `<button class="menu-item ${cls}" role="menuitem" ${key}="${p.id}">${icon ? window.osyPixels.html(icon) : ''}${window.osyT(label)}</button>`;
  buildMenu.innerHTML = [
    item('data-profile-rename', 'Переименовать', '', 'nametag'), item('data-profile-duplicate', 'Дублировать', '', 'copy'), item('data-build-biome', 'Сменить пейзаж', '', 'map'),
    item('data-profile-cover', 'Поставить обложку', '', 'painting'), p.coverUrl ? item('data-profile-cover-clear', 'Убрать обложку', '', 'barrier') : '', '<hr>',
    item('data-build-installed', 'Установленные моды', '', 'chest'), item('data-build-folder', 'Открыть папку', 'only-tight', 'folder'), item('data-backup-list', 'Резервные копии', '', 'barrel'), item('data-profile-export', 'Экспорт', '', 'pearl'), item('data-repair', 'Починить файлы', '', 'anvil'), '<hr>',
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
$('#profiles').ondblclick = e => { const id = e.target.closest('[data-sel]')?.dataset.sel; if (id && !isRunning(id) && !state.launching) launchFromButton(id); };

let shotsId = '';
async function openShots(id) {
  shotsId = id;
  const p = state.profiles.find(x => x.id === id); if (!p) return;
  try {
    const shots = await call('shots:list', id);
    $('#shotsTitle').textContent = `${window.osyT('Скриншоты')}: ${p.name}`;
    $('#shotsList').innerHTML = shots.map(s => `<div class="shot" data-file="${esc(s.file)}"><button class="shot-open" data-shot="open" title="${esc(s.file)}"><img alt=""></button><div class="row"><button class="text-btn" data-shot="cover">${window.osyT('На обложку')}</button><button class="text-btn" data-shot="delete">${window.osyT('Удалить')}</button></div></div>`).join('') || `<p class="muted">${window.osyT('Скриншотов пока нет. В игре нажмите F2, и снимок появится здесь.')}</p>`;
    if (!$('#shotsDlg').open) $('#shotsDlg').showModal();
    shotsSeen.disconnect(); for (const el of document.querySelectorAll('#shotsList .shot')) shotsSeen.observe(el);
  } catch {}
}
const shotsSeen = new IntersectionObserver(list => { for (const { target, isIntersecting } of list) if (isIntersecting) { shotsSeen.unobserve(target); const id = shotsId; api.invoke('shots:thumb', { id, file: target.dataset.file }).then(url => { if (url && id === shotsId) target.querySelector('img').src = url; }).catch(() => {}); } }, { rootMargin: '300px' });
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

async function removeBuild(id) {
  const name = state.profiles.find(p => p.id === id)?.name || ''; await keepYard(id);
  const next = await call('profile:del', { id, deleteFiles: true });
  if (window.osyGame.current()?.id === id) window.osyGame.close();
  window.osyGame.forget(id); localStorage.removeItem('osy.game.' + id); apply(next);
  toast(window.osyT('Сборка «{{name}}» удалена', { name }), [window.osyT('Вернуть сборку'), () => bringBuildBack(id)], true);
}
async function bringBuildBack(id) {
  try { const { state: next, yard } = await call('bin:restore', id); if (yard) await loadYard(id); apply(next); state.sel = id; renderProfiles(); refreshMods(); sfx.ok(); say(window.osyT('Сборка возвращена: {{name}}', { name: state.profiles.find(p => p.id === id)?.name || '' })); return true; } catch { return false; }
}
function askExport() {
  const dlg = $('#exportDlg'), box = { worlds: $('#exportWorlds'), shots: $('#exportShots'), logs: $('#exportLogs') }; for (const [key, el] of Object.entries(box)) el.checked = key === 'worlds';
  return new Promise(resolve => {
    let want = null; $('#exportGo').onclick = () => { want = Object.fromEntries(Object.entries(box).map(([key, el]) => [key, el.checked])); dlg.close(); }; $('#exportCancel').onclick = () => dlg.close();
    dlg.addEventListener('close', () => resolve(want), { once: true }); dlg.showModal();
  });
}
async function buildAction(e) {
  const on = key => e.target.closest(`[data-${key}]`)?.getAttribute(`data-${key}`);
  const menu = e.target.closest('[data-build-menu]');
  if (menu) { const r = menu.getBoundingClientRect(); buildMenu.hidden ? openBuildMenu(menu.dataset.buildMenu, r.left, r.top - 6, true) : closeBuildMenu(); return; }
  const fromMenu = !!e.target.closest('#buildMenu'); if (fromMenu) closeBuildMenu();
  if (e.target.closest('[data-build-new]')) return $('#new').click();
  if (on('build-installed')) return openInstalled(on('build-installed'));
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
    try { await keepYard(duplicate); const result = await call('profile:duplicate', duplicate); if (result.yard) await loadYard(result.profileId); apply(result.state); state.sel = result.profileId; renderProfiles(); say(window.osyT('Профиль скопирован')); } catch {}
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
      const some = list => list.slice(0, 4).join(', ') + (list.length > 4 ? '…' : '');
      if (result.lostMods?.length) toast(window.osyT('Этих модов больше нет на Modrinth, сверить их нельзя: {{names}}', { names: some(result.lostMods) }));
      if (result.failedMods?.length) toast(window.osyT('Эти моды проверить не вышло: {{names}}. Повторите позже.', { names: some(result.failedMods) }));
    } catch {} finally { $('#bar').hidden = true; }
  } else if (exportId) {
    const want = await askExport(); if (!want) return;
    try { await keepYard(exportId); const result = await call('profile:export', { id: exportId, ...want }); if (result) say(window.osyT('Сборка экспортирована: {{file}}', { file: result.file })); }
    catch {}
  } else if (showBackups) {
    await openBackups(showBackups);
  }
  else if (del) {
    if (await askDelete(window.osyT('Удалить сборку вместе с мирами и резервными копиями? Две недели её можно вернуть: «Настройки», «Хранилище».'))) try { await removeBuild(del); } catch {}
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
  const plan = await api.invoke('memory:of', id).catch(() => ({ auto: false, ram: s.ram || state.s?.ram || 4 }));
  $('#profileAutoRam').checked = plan.auto; $('#profileRam').value = plan.ram; drawOwnRam(plan);
  $('#profileWidth').value = s.width || state.s?.width || 854;
  $('#profileHeight').value = s.height || state.s?.height || 480;
  $('#profileJvmArgs').value = s.jvmArgs ?? state.s?.jvmArgs ?? '';
  $('#profileFullscreen').checked = s.fullscreen ?? state.s?.fullscreen ?? false;
  drawLoader(p);
  $('#profileVersionNow').textContent = buildKind(p); $('#profileVersionRow').hidden = !!p.friend;
  $('#profilePackRow').hidden = !p.pack; if (p.pack) { const now = await api.invoke('pack:now', id).catch(() => ''); $('#profilePackNow').textContent = now ? window.osyT('Версия {{version}}', { version: now }) : window.osyT('Версия неизвестна'); }
  $('#profileSettingsDlg').showModal();
}
function drawOwnRam(plan) {
  const mb = plan.packs / 1048576, parts = [window.osyT('Для этой сборки: {{ram}} ГБ.', { ram: plan.best }), plan.mods && window.osyT('Модов: {{count}}.', { count: plan.mods }), mb >= 1 && window.osyT('Ресурспаки: {{size}}.', { size: byteLabel(plan.packs) }), plan.more && window.osyT('Из них {{more}} ГБ добавлено после сбоя.', { more: plan.more })];
  $('#profileRamNote').textContent = plan.best ? parts.filter(Boolean).join(' ') : '';
  $('#profileRamRow').hidden = $('#profileAutoRam').checked;
}
$('#profileAutoRam').onchange = e => { $('#profileRamRow').hidden = e.target.checked; };
function drawLoader(p) {
  $('#profileLoaderRow').hidden = p.loader === 'vanilla';
  $('#profileLoaderNow').textContent = p.loaderNow ? `${LOADER_NAMES[p.loader]} ${p.loaderNow}` : window.osyT('{{loader}}, самый свежий встанет при запуске', { loader: LOADER_NAMES[p.loader] });
  $('#profileLoaderUpdate').hidden = !p.loaderNow;
}
async function updateLoader(id) {
  try {
    const { state: next, version, changed } = await call('loader:update', id), p = next.profiles.find(x => x.id === id), name = `${LOADER_NAMES[p.loader]} ${version}`;
    apply(next); sfx.ok(); toast(window.osyT(changed ? 'Загрузчик обновлён: {{name}}' : 'Новее загрузчика нет: стоит {{name}}', { name })); return true;
  } catch { return false; } finally { $('#bar').hidden = true; }
}
$('#profileLoaderUpdate').onclick = async e => {
  const button = e.currentTarget, id = settingsProfileId; button.disabled = true; button.textContent = window.osyT('Обновляю…');
  await updateLoader(id); button.disabled = false; button.textContent = window.osyT('Обновить загрузчик');
  const p = state.profiles.find(x => x.id === id); if (p && settingsProfileId === id) drawLoader(p);
};
async function askPackUpdate(id, options) {
  const p = state.profiles.find(x => x.id === id), one = options.length === 1 ? options[0] : null, up = options.find(o => !o.same), other = options.find(o => o.loader !== p.loader);
  const text = [one ? window.osyT('Новая версия: {{version}}, Minecraft {{mc}}. Миры, настройки игры и моды, которые вы добавили сами, останутся. Перед обновлением лаунчер сделает копию.', { version: one.version, mc: one.mc }) : window.osyT('Есть новая версия для вашего Minecraft {{mc}} и для более нового. Миры, настройки игры и моды, которые вы добавили сами, останутся. Перед обновлением лаунчер сделает копию.', { mc: p.mc }),
    up && (one ? window.osyT('Сейчас в сборке Minecraft {{mc}}. Если перейти на более новый, прежняя версия игры эти миры уже не откроет.', { mc: p.mc }) : window.osyT('Если выбрать более новый, прежняя версия игры эти миры уже не откроет.')), other && window.osyT('Загрузчик сменится на {{loader}}, и моды, которые вы добавили сами, могут не подойти.', { loader: LOADER_NAMES[other.loader] })].filter(Boolean).join(' ');
  const answer = await askUser({ title: 'Обновить готовую сборку?', text, ok: 'Обновить', pick: one ? null : options.map(o => [o.versionId, `${o.version}, Minecraft ${o.mc}${o.loader === p.loader ? '' : ', ' + LOADER_NAMES[o.loader]}${o.same ? ` (${window.osyT('как сейчас')})` : ''}`]) });
  return one ? answer && one.versionId : answer;
}
$('#profilePackUpdate').onclick = async e => {
  const button = e.currentTarget, id = settingsProfileId; button.disabled = true; button.textContent = window.osyT('Проверяю…');
  try {
    const found = await call('pack:check', id);
    if (!found.newer) toast(window.osyT('Новее версии нет: стоит {{version}}', { version: found.now }));
    else { const versionId = await askPackUpdate(id, found.options); if (!versionId) return;
      button.textContent = window.osyT('Обновляю…'); const { state: next, version } = await call('pack:update', { id, versionId });
      apply(next); refreshMods(); sfx.ok(); $('#profileSettingsDlg').close(); toast(window.osyT('Сборка обновлена до {{version}}', { version }));
    }
  } catch {} finally { button.disabled = false; button.textContent = window.osyT('Проверить обновление'); $('#bar').hidden = true; }
};
$('#profileOpenFolder').onclick = async () => { try { await call('profile:open', settingsProfileId); } catch {} };
$('#profileDeleteFiles').onclick = async () => {
  if (!await askDelete(window.osyT('Удалить все файлы этой сборки, включая моды и миры? Сама она останется в списке, а файлы можно будет вернуть из «Резервных копий».'))) return;
  try { await call('profile:delete-files', settingsProfileId); say(window.osyT('Файлы сборки удалены. Вернуть их можно из «Резервных копий»')); } catch {}
};
$('#profileSettingsDelete').onclick = async () => {
  if (!await askDelete(window.osyT('Удалить сборку вместе с мирами и резервными копиями? Две недели её можно вернуть: «Настройки», «Хранилище».'))) return;
  try { await removeBuild(settingsProfileId); $('#profileSettingsDlg').close(); } catch {}
};
$('#profileShared').onclick = () => {
  const s = state.s || {};
  $('#profileAutoRam').checked = !!s.autoRam; $('#profileRamRow').hidden = !!s.autoRam; $('#profileRam').value = s.ram; $('#profileWidth').value = s.width; $('#profileHeight').value = s.height; $('#profileJvmArgs').value = s.jvmArgs || ''; $('#profileFullscreen').checked = !!s.fullscreen;
};
$('#profileSettingsCancel').onclick = () => $('#profileSettingsDlg').close();
$('#profileSettingsSave').onclick = async () => {
  try {
    apply(await call('profile:settings:set', { id: settingsProfileId, settings: { autoRam: $('#profileAutoRam').checked, ram: +$('#profileRam').value, width: +$('#profileWidth').value, height: +$('#profileHeight').value, jvmArgs: $('#profileJvmArgs').value, fullscreen: $('#profileFullscreen').checked } }));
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
    const when = date => esc(new Date(date).toLocaleString(window.osyLocale(), { dateStyle: 'short', timeStyle: 'short' })), copies = w => window.osyT('Копий: {{count}}', { count: w.backups.length });
    const title = w => w.title || w.name, icon = (key, w, label, img) => `<button class="ghost icon-action" data-world-${key}="${esc(w.name)}" title="${window.osyT(label)}" aria-label="${window.osyT(label)}">${window.osyPixels.html(img)}</button>`, made = b => b.after ? 'после игры' : b.automatic ? 'сделана лаунчером' : b.deleted ? 'удалённый мир' : '';
    worldBook = worlds;
    $('#worldsList').innerHTML = worlds.map(w => `<article class="entry world-entry"><div class="world-top"><div><b translate="no">${esc(title(w))}</b><span class="muted">${w.gone ? window.osyT('Мира в сборке уже нет, но копии остались. {{count}}', { count: copies(w) }) : `${window.osyT('Изменён: {{date}}', { date: when(w.modifiedAt) })}. <i data-world-size="${esc(w.name)}"></i>${copies(w)}`}</span>${title(w) !== w.name ? `<span class="muted" translate="no"> (${esc(w.name)})</span>` : ''}</div>${w.gone ? '' : `<div class="entry-actions">${icon('rename', w, 'Переименовать', 'nametag')}${icon('move', w, 'Скопировать в другую сборку', 'copy')}${icon('remove', w, 'Убрать мир из сборки', 'tnt')}</div>`}</div><div class="entry-actions world-copies">${w.gone ? '' : `<button class="ghost" data-world-backup="${esc(w.name)}">${window.osyT('Создать копию')}</button>`}${w.backups.length ? `<select data-world-restore-select="${esc(w.name)}">${w.backups.map(b => `<option value="${esc(b.id)}">${when(b.createdAt)}${made(b) ? `, ${window.osyT(made(b))}` : ''}</option>`).join('')}</select><button class="ghost" data-world-restore="${esc(w.name)}">${window.osyT('Восстановить')}</button><button class="ghost danger" data-world-drop="${esc(w.name)}">${window.osyT('Удалить копию')}</button>` : ''}</div></article>`).join('') || `<p class="muted">${window.osyT('Сохранённых миров пока нет.')}</p>`;
    if (!$('#worldsDlg').open) $('#worldsDlg').showModal();
    api.invoke('worlds:sizes', id).then(sizes => { if (worldsProfileId === id) for (const el of document.querySelectorAll('#worldsList [data-world-size]')) if (sizes[el.dataset.worldSize] !== undefined) el.textContent = byteLabel(sizes[el.dataset.worldSize]) + '. '; }).catch(() => {});
  } catch {}
}
let worldBook = [];
const olderGame = (to, from) => { const real = /^\d+(\.\d+)+$/; return real.test(to) && real.test(from) && to.localeCompare(from, 'en', { numeric: true }) < 0; };
async function worldAction(name, what) {
  const id = worldsProfileId, w = worldBook.find(x => x.name === name); if (!w) return; const title = w.title || w.name, again = async () => { await openWorldManager(id); if (id === state.sel) loadWorldView(id); };
  if (what === 'rename') {
    const next = await askUser({ title: 'Новое название мира', value: title, ok: 'Переименовать' }); if (!next || next === title) return;
    await call('worlds:rename', { id, world: name, title: next }); say(window.osyT('Мир переименован')); return again();
  }
  if (what === 'remove') {
    if (!await askUser({ title: 'Убрать мир из сборки?', text: window.osyT('Мир «{{name}}» уедет в копии. Оттуда его можно вернуть или удалить насовсем.', { name: title }), ok: 'Убрать', danger: true })) return;
    await call('worlds:drop', { id, world: name }); say(window.osyT('Мир убран. Он лежит в копиях')); return again();
  }
  const others = state.profiles.filter(p => p.id !== id); if (!others.length) return toast('Другой сборки пока нет: сначала создайте её');
  const to = await askUser({ title: 'Скопировать мир в сборку', text: window.osyT('Здесь мир останется как есть.'), pick: others.map(p => [p.id, `${p.name} (${buildKind(p)})`]), ok: 'Скопировать' }), target = others.find(p => p.id === to); if (!target) return;
  if (olderGame(target.mc, w.mc) && !await askUser({ title: 'Сборка старее мира', text: window.osyT('Мир открывали в Minecraft {{from}}, а в сборке {{to}}. Старая версия может испортить его копию. Исходный мир не пострадает.', { from: w.mc, to: target.mc }), ok: 'Всё равно скопировать', danger: true })) return;
  const done = await call('worlds:copy', { id, world: name, to }); sfx.ok(); toast(window.osyT('Мир скопирован в сборку «{{name}}»', { name: done.name }), null, true);
}
$('#worldsImport').onclick = async () => {
  const id = worldsProfileId; try { const done = await call('worlds:import', id); if (!done) return; sfx.ok(); await openWorldManager(id); if (id === state.sel) loadWorldView(id); toast(done.worlds.length > 1 ? window.osyT('Добавлено миров: {{count}}. {{names}}', { count: done.worlds.length, names: done.worlds.join(', ') }) : window.osyT('Мир добавлен: {{name}}', { name: done.world }), null, true); } catch {}
};
$('#worldsClose').onclick = () => $('#worldsDlg').close();
$('#worldsOpenFolder').onclick = () => call('worlds:open', worldsProfileId);
$('#worldsList').onclick = async e => {
  const backup = e.target.closest('[data-world-backup]')?.dataset.worldBackup;
  const restore = e.target.closest('[data-world-restore]')?.dataset.worldRestore, drop = e.target.closest('[data-world-drop]')?.dataset.worldDrop;
  try {
    for (const what of ['rename', 'move', 'remove']) { const name = e.target.closest(`[data-world-${what}]`)?.getAttribute(`data-world-${what}`); if (name) return await worldAction(name, what); }
    if (backup) { await call('worlds:backup', { id: worldsProfileId, world: backup }); say(window.osyT('Копия мира создана')); await openWorldManager(worldsProfileId); }
    if (drop) {
      const backupId = $(`[data-world-restore-select="${CSS.escape(drop)}"]`).value;
      if (await askDelete(window.osyT('Удалить эту копию мира без возможности восстановления?'))) { await call('worlds:backup:delete', { id: worldsProfileId, world: drop, backupId }); say(window.osyT('Копия удалена')); await openWorldManager(worldsProfileId); }
    }
    if (restore) {
      const select = $(`[data-world-restore-select="${CSS.escape(restore)}"]`);
      if (await ask(window.osyT('Текущий мир перед восстановлением тоже будет сохранён в копиях. Продолжить?'))) { await call('worlds:restore', { id: worldsProfileId, world: restore, backupId: select.value }); say(window.osyT('Мир восстановлен')); await openWorldManager(worldsProfileId); }
    }
  } catch {}
};
async function importBuild(file = '') {
  try {
    const result = await call('profile:import', file);
    if (result) { if (result.yard) await loadYard(result.profile.id); apply(await call('state')); state.sel = result.profile.id; renderProfiles(); say(window.osyT('Сборка импортирована: {{name}}', { name: result.profile.name })); }
  } catch {}
}
$('#importProfile').onclick = () => importBuild();
let backupProfileId = '';
async function openBackups(profileId) {
  backupProfileId = profileId;
  const p = state.profiles.find(x => x.id === profileId);
  $('#backupHint').textContent = window.osyT('Копии сборки «{{name}}». В них есть и мир «Копать и строить». Перед восстановлением текущая папка автоматически сохранится как резервная копия.', { name: p?.name || '' });
  try {
    const backups = await call('backup:list', profileId);
    $('#backupList').innerHTML = backups.map(b => `
      <div class="entry">
        <div><b>${esc(new Date(b.createdAt).toLocaleString(window.osyLocale()))}</b><span class="muted"><i data-backup-size="${esc(b.id)}"></i>${esc(buildKind(b))}${b.deleted || b.automatic ? `, ${window.osyT(b.deleted ? 'удалённые файлы' : 'сделана лаунчером')}` : ''}</span></div>
        <div class="entry-actions"><button class="ghost" data-backup-restore="${esc(b.id)}">${window.osyT('Восстановить')}</button><button class="ghost" data-backup-delete="${esc(b.id)}">${window.osyT('Удалить')}</button></div>
      </div>`).join('') || `<p class="muted">${window.osyT('Пока нет резервных копий.')}</p>`;
    if (!$('#backupDlg').open) $('#backupDlg').showModal();
    api.invoke('backup:sizes', profileId).then(sizes => { if (backupProfileId === profileId) for (const el of document.querySelectorAll('#backupList [data-backup-size]')) if (sizes[el.dataset.backupSize] !== undefined) el.textContent = byteLabel(sizes[el.dataset.backupSize]) + '. '; }).catch(() => {});
  } catch {}
}
$('#backupCreate').onclick = async () => {
  const button = $('#backupCreate'); button.disabled = true;
  try { await keepYard(backupProfileId); await call('backup:create', backupProfileId); say(window.osyT('Резервная копия создана')); await openBackups(backupProfileId); }
  catch {} finally { button.disabled = false; }
};
$('#backupClose').onclick = () => $('#backupDlg').close();
$('#backupList').onclick = async e => {
  const restoreId = e.target.closest('[data-backup-restore]')?.dataset.backupRestore;
  const deleteId = e.target.closest('[data-backup-delete]')?.dataset.backupDelete;
  if (restoreId && await ask(window.osyT('Заменить файлы этой сборки выбранной копией? Текущие файлы будут сначала сохранены отдельно.'))) {
    try { await keepYard(backupProfileId); const { yard, moved } = await call('backup:restore', { id: backupProfileId, backupId: restoreId }); if (yard) await loadYard(backupProfileId); if (moved) apply(await call('state')); $('#backupDlg').close(); say(window.osyT('Сборка восстановлена')); }
    catch {}
  } else if (deleteId && await askDelete(window.osyT('Удалить эту резервную копию без возможности восстановления?'))) {
    try { await call('backup:delete', { id: backupProfileId, backupId: deleteId }); await openBackups(backupProfileId); say(window.osyT('Копия удалена')); }
    catch {}
  }
};
async function launchFromButton(id, server = '') {
  if (!id || state.launching || isRunning(id)) return;
  if (!state.account) { say(window.osyT('Войдите через Microsoft или введите ник, чтобы играть')); toggleAccountMenu(true); return; }
  if (!await secondGame(id)) return;
  state.launchCancel = false; setLaunching(true);
  try { await preflightProfile(id, server); }
  finally { setLaunching(false); }
}
async function secondGame(id, p = state.profiles.find(x => x.id === id)) {
  const on = state.profiles.filter(x => isRunning(x.id)); if (!on.length || !p) return true;
  const rams = await Promise.all([...on, p].map(x => x.id ? api.invoke('memory:of', x.id).then(plan => plan.ram).catch(() => state.s.ram) : state.s.ram)), need = rams.reduce((sum, ram) => sum + ram, 0);
  return askUser({ title: 'Запустить ещё одну игру?', text: window.osyT('Уже запущена сборка «{{name}}». Вместе играм понадобится до {{need}} ГБ памяти, а на компьютере {{total}} ГБ.', { name: on.at(-1).name, need, total: state.totalRam }), ok: 'Запустить' });
}
function cancelLaunch() {
  if (!state.launching || state.launchCancel) return;
  state.launchCancel = true; renderPlay(); say(window.osyT('Отменяю запуск…'));
  for (const job of ['check', 'launch']) api.invoke('job:cancel', job).catch(() => {});
}
const closingGames = new Set();
$('#playbtn').onclick = async () => {
  const id = state.sel; if (!isRunning(id)) return state.launching ? cancelLaunch() : launchFromButton(id);
  const hurry = closingGames.has(id), sure = hurry ? { title: 'Закрыть игру силой?', text: window.osyT('Она ещё сохраняет мир. Если закрыть её сейчас, последние изменения пропадут.'), ok: 'Закрыть силой' } : { title: 'Остановить игру?', text: window.osyT('Игра сохранит мир и закроется сама. Если она зависла, через минуту лаунчер закроет её силой.'), ok: 'Остановить' };
  if (!await askUser({ ...sure, danger: true }) || !isRunning(id)) return;
  try { if (await call('game:stop', id) === 'closing' && isRunning(id)) { closingGames.add(id); say(window.osyT('Игра сохраняет мир и закрывается…')); } } catch {}
};

let versionsAt = 0;
let loaderFit = {}, fitTurn = 0;
function drawFit() {
  const mc = $('#pver').value, chosen = $('#ploader').value, bad = loaderFit[chosen] === false, others = Object.keys(LOADER_NAMES).filter(key => loaderFit[key]).map(key => LOADER_NAMES[key]);
  document.querySelectorAll('#ploaderPick button').forEach(b => { const no = loaderFit[b.dataset.loader] === false; b.disabled = no; b.title = no ? window.osyT('Для Minecraft {{mc}} такого загрузчика нет', { mc }) : ''; });
  $('#ploaderNote').hidden = !bad; if (bad) $('#ploaderNote').textContent = others.length ? window.osyT('Для Minecraft {{mc}} нет {{loader}}. Есть {{list}}.', { mc, loader: LOADER_NAMES[chosen], list: others.join(', ') }) : window.osyT('Для Minecraft {{mc}} загрузчиков модов нет. Выберите Vanilla или другую версию.', { mc });
  $('#pok').disabled = bad || !state.versions.length;
}
async function fitLoaders() {
  const mc = $('#pver').value, turn = ++fitTurn; loaderFit = {}; drawFit(); if (!mc) return;
  const fit = await api.invoke('loaders:for', mc).catch(() => ({})); if (turn === fitTurn) { loaderFit = fit || {}; drawFit(); }
}
function drawVersions() {
  const all = $('#pall').checked, was = $('#pver').value;
  $('#pver').innerHTML = state.versions.filter(v => all || v.type === 'release').map(v => `<option value="${v.id}">${v.id}</option>`).join('');
  if (was && [...$('#pver').options].some(o => o.value === was)) $('#pver').value = was;
  $('#pretry').hidden = true; updateReleaseDate(); fitLoaders();
}
async function loadVersions() {
  drawVersions();
  if (state.versions.length && Date.now() - versionsAt < 3600000) return;
  if (!state.versions.length) $('#releaseDate').textContent = window.osyT('Загружаю список версий…');
  try { state.versions = await api.invoke('versions'); versionsAt = Date.now(); drawVersions(); }
  catch (error) {
    if (state.versions.length) return;
    $('#releaseDate').textContent = `${window.osyT('Список версий не загрузился.')} ${window.osyTranslateRuntime(String(error?.message || '').replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, ''))}`;
    $('#pretry').hidden = false;
  }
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
  document.querySelectorAll('#ploaderPick button').forEach(b => b.classList.toggle('on', b.dataset.loader === loader)); drawFit();
};
$('#pall').onchange = drawVersions;
$('#pretry').onclick = loadVersions;
$('#pver').onchange = () => { updateReleaseDate(); fitLoaders(); };
$('#language').addEventListener('change', () => { updateReleaseDate(); drawFit(); renderProfiles(); });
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
    $('#dlg').close(); refreshMods();
  } catch (error) {
    say(error?.message || 'Не удалось создать сборку');
    notify('Не удалось создать сборку', String(error?.message || '').replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, ''), { force: true });
  } finally { button.disabled = false; }
};
