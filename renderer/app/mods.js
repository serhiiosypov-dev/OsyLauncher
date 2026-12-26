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
  $('#mprofField').hidden = $('#modsAll').hidden = packs;
  $('#installedFilter').value = '';
  searchMods(); listInstalled();
};
$('#modSort').onchange = () => searchMods();
$('#modsMore').onclick = () => searchMods(true);
function emptyMods(title, text, extra = '') {
  $('#results').innerHTML = `<div class="empty-card">${window.osyPixels.html('chest')}<div><h3>${window.osyT(title)}</h3><p>${window.osyT(text)}</p><button class="primary" data-empty-new>${window.osyT('Новая сборка')}</button>${extra}</div></div>`;
  $('#results [data-empty-new]').onclick = () => { if ($('#ploader').value === 'vanilla') $('#ploaderPick [data-loader=fabric]').click(); $('#new').click(); };
}
function refreshMods() { if ($('#mods').hidden) return; fillProfSelect(); searchMods(); listInstalled().catch(() => {}); }
const noMods = p => contentType === 'mod' && p.loader === 'vanilla';
const hitBook = new Map();
const hitInstalled = (id, type = contentType) => type === 'modpack' ? state.profiles.some(p => p.pack === id) : installedProjects.has(id);
function modRow(h) {
  const installed = hitInstalled(h.id), none = h.author && !h.compatible, packs = contentType === 'modpack', label = none ? 'Нет версии' : installed ? packs ? 'Установить ещё одну' : 'Установлено' : 'Установить'; hitBook.set(h.id, h);
  return `
      <div class="mod">
        <button class="hit-open" data-hit="${esc(h.id)}" aria-label="${esc(h.title)}">
          <span class="slot">${h.icon ? `<img src="${esc(h.icon)}" alt="" loading="lazy">` : window.osyPixels.html('chest')}</span>
          <span><b translate="no">${esc(h.title)}</b>${h.author ? `<span class="author-badge">${window.osyT('от Автора')}</span>` : ''}<span class="hit-text">${esc(h.desc)}</span>${h.downloads ? `<small>${window.osyT('Загрузок: {{count}}', { count: compactNumber(h.downloads) })}</small>` : ''}</span>
        </button>
        <button class="${installed || none ? 'ghost' : 'primary'}" data-id="${esc(h.id)}" ${none || installed && !packs ? 'disabled' : ''}>${window.osyT(label)}</button>
      </div>`;
}
async function searchMods(more = false) {
  const packs = contentType === 'modpack', p = packs ? {} : curProfile(), seq = ++searchSeq;
  more = more === true;
  if (!more) { $('#modsMore').hidden = true; shownHits = 0; }
  $('#mods').classList.toggle('no-builds', !p);
  if (!p) {
    emptyMods('Сначала создайте сборку', 'Моды, ресурспаки и шейдеры ставятся в сборку. Создайте свою или возьмите готовую.', ` <button class="ghost" data-empty-packs>${window.osyT('Готовые сборки')}</button>`);
    $('#results [data-empty-packs]').onclick = () => $('#contentType [data-type="modpack"]').click();
    return;
  }
  if (noMods(p)) {
    emptyMods('В этой сборке нет модов', 'У Vanilla нет модов. Создайте сборку с Fabric, Forge, NeoForge или Quilt.');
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
    const note = found.asked ? `<p class="muted small">${window.osyT('Ищу по-английски: {{words}}', { words: esc(found.asked) })}</p>` : '', none = `<p class="muted">${window.osyT(found.foreign ? 'Ничего не найдено. На Modrinth всё подписано по-английски, попробуйте английское название.' : 'Ничего не найдено.')}</p>`;
    const html = [...authorMods, ...found.hits.filter(h => !authorIds.has(h.id))].map(modRow).join('');
    shownHits += found.hits.length;
    if (more) $('#results').insertAdjacentHTML('beforeend', html);
    else $('#results').innerHTML = note + (html || none);
    $('#modsMore').hidden = !found.hits.length || shownHits >= found.total;
  } catch {
    if (seq === searchSeq && !more) $('#results').innerHTML = `<p class="muted">${window.osyT('Modrinth не ответил. Проверьте интернет и повторите поиск.')}</p>`;
  } finally { $('#modsMore').disabled = false; }
}
$('#results').onclick = e => {
  const hit = e.target.closest('[data-hit]'); if (hit) return openHit(hit.dataset.hit);
  const button = e.target.closest('button[data-id]'); if (button) installHit(button.dataset.id, button);
};
async function installHit(id, button, versionId = '') {
  const pid = $('#mprof').value, type = contentType;
  button.disabled = true; button.textContent = window.osyT('Загрузка…');
  if (type === 'modpack') return installPack(id, button, versionId);
  try {
    const f = type === 'mod' ? await call('mods:install', { pid, project: id, versionId }) : await call('content:install', { pid, type, project: id, versionId });
    button.textContent = window.osyT('Установлено'); button.className = 'ghost';
    say(window.osyT('Установлено: {{name}}', { name: f })); listInstalled().catch(() => {}); if (type === 'shader') offerShaderMod(pid); if (type === 'resourcepack') offerPack(pid, f); return true;
  } catch (error) {
    button.disabled = false; button.textContent = window.osyT('Установить');
    const message = String(error?.message || 'Не удалось установить мод').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    $('#bar').hidden = true;
    say(message); notify('Ошибка установки', message, { force: true }); return false;
  }
}
async function offerShaderMod(pid) {
  const helper = await api.invoke('shader:helper', pid).catch(() => null); if (!helper) return;
  if (!helper.project) return toast(window.osyT('Шейдерам нужен мод Iris или Oculus, а для этой сборки его нет. Поставьте шейдер в сборку с Fabric.'));
  toast(window.osyT('Чтобы шейдеры заработали, нужен мод {{name}}.', { name: helper.title }), [window.osyT('Установить'), async () => {
    try { await call('mods:install', { pid, project: helper.project }); sfx.ok(); toast(window.osyT('Установлено: {{name}}', { name: helper.title })); listInstalled().catch(() => {}); } catch {}
  }]);
}
async function offerPack(pid, file) {
  const now = await api.invoke('content:enable', { pid, file, check: true }).catch(() => 'on'); if (now === 'on') return;
  if (now === 'no') return toast('Включите ресурспак в игре: «Настройки», «Наборы ресурсов».');
  toast(window.osyT('Включить ресурспак в игре?'), [window.osyT('Включить'), async () => { try { await call('content:enable', { pid, file }); sfx.ok(); toast('Ресурспак включён'); } catch {} }]);
}
async function installPack(project, button, versionId = '') {
  try {
    const { state: next, profileId, name } = await call('modpack:install', { project, versionId });
    apply(next); state.sel = profileId; renderProfiles();
    button.disabled = false; button.textContent = window.osyT('Установить ещё одну'); button.className = 'ghost';
    sfx.ok(); say(window.osyT('Установлено: {{name}}', { name }));
    toast(window.osyT('Установлено: {{name}}', { name }), [window.osyT('Открыть'), () => openTab('play')]); return true;
  } catch (error) {
    button.disabled = false; button.textContent = window.osyT('Установить');
    $('#bar').hidden = true;
    if (/Установка отменена$/.test(String(error?.message || ''))) return;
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
const intoBuild = () => !$('#mods').hidden && contentType !== 'modpack', intoList = () => (!$('#play').hidden || !$('#mods').hidden && contentType === 'modpack') && !document.querySelector('dialog[open]') && !window.osyGame.current();
window.addEventListener('dragenter', e => { if (!hasFiles(e)) return; const hint = intoBuild() ? curProfile() && !noMods(curProfile()) && $('#dropHint') : intoList() && $('#dropBuild'); if (hint) { dragDepth++; hint.hidden = false; } });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('#dropHint').hidden = $('#dropBuild').hidden = true; });
function dropArchive(files) {
  const file = files.find(f => /\.(zip|mrpack)$/i.test(f)); if (file) return importBuild(file);
  toast(files.some(f => /\.jar$/i.test(f)) ? 'Моды добавляются на вкладке «Моды»: откройте её и перетащите файл туда.' : 'Сюда можно перетащить архив сборки: .zip или .mrpack.');
}
window.addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault(); dragDepth = 0; $('#dropHint').hidden = $('#dropBuild').hidden = true;
  const files = [...e.dataTransfer.files].map(file => api.pathOf(file)).filter(Boolean); if (!files.length) return;
  if (intoBuild()) addContent(files); else if (intoList()) dropArchive(files);
});
$('#installedFilter').oninput = filterInstalled;
function filterInstalled() {
  const query = $('#installedFilter').hidden ? '' : $('#installedFilter').value.trim().toLowerCase();
  document.querySelectorAll('#installed .installed-mod').forEach(el => { const m = modBook.files.find(x => x.file === el.dataset.mod); el.hidden = !!query && !(m ? modFound(m, query) : el.querySelector('b').textContent.toLowerCase().includes(query)); });
}
const BARE = { rm: 'tnt', 'mod-history': 'clock' };
const bareButton = (key, value, label) => `<button class="bare${key === 'rm' ? ' danger' : ''}" data-${key}="${esc(value)}" title="${window.osyT(label)}" aria-label="${window.osyT(label)}">${window.osyPixels.html(BARE[key])}</button>`;
let listSeq = 0;
const modBook = { pid: '', type: 'mod', files: [], online: {}, updates: new Map(), seq: 0 };
const bookOf = (pid, type) => { if (modBook.pid !== pid || modBook.type !== type) Object.assign(modBook, { pid, type, files: [], online: {}, updates: new Map() }); return modBook; };
const KIND_NAMES = { mod: ['Установленные моды', 'Мод', 'В папке этой сборки пока нет модов.'], resourcepack: ['Установленные ресурспаки', 'Ресурспак', 'В этой сборке пока нет ресурспаков.'], shader: ['Установленные шейдеры', 'Шейдер', 'В этой сборке пока нет шейдеров.'], modpack: ['', 'Готовая сборка', ''] };
const modFile = m => m.file.replace(/^.*\//, '').replace(/\.disabled$/i, '');
const modName = m => m.info?.known && m.info.name || modBook.online[m.file]?.title || m.info?.name || modFile(m);
const modKnown = m => !!(m.info?.known || modBook.online[m.file]);
const modText = m => m.info?.desc || modBook.online[m.file]?.desc || '';
const modVersion = m => m.version || modBook.online[m.file]?.version || '';
const modNote = m => modKnown(m) || modBook.type !== 'mod' && !m.info?.broken ? '' : window.osyT(m.info?.broken ? 'Файл не читается' : m.info?.library ? 'Библиотека, описания нет' : 'Сведений о моде нет');
const modPicture = (m, icon = m.info?.icon || modBook.online[m.file]?.icon) => `<span class="slot mod-pic${icon ? '' : ' bare-pic'}">${icon ? `<img src="${esc(icon)}" alt="" loading="lazy" decoding="async">` : window.osyPixels.html('chest')}</span>`;
const modSwitch = m => { const label = window.osyT(m.disabled ? 'Включить' : 'Выключить'); return `<input type="checkbox" data-toggle="${esc(m.file)}" ${m.disabled ? '' : 'checked'} title="${label}" aria-label="${label}">`; };
const modTools = m => { const update = modBook.updates.get(m.file); return `<div class="installed-tools">${update ? `<button class="primary" data-update-project="${esc(update.project)}" data-update-version="${esc(update.versionId)}" title="${window.osyT('Доступна версия {{version}}', { version: esc(update.version) })}">${window.osyT('Обновить')}</button>` : ''}${m.project ? bareButton('mod-history', m.project, 'История версий') : ''}${bareButton('rm', m.file, 'Удалить')}${modBook.type === 'mod' ? modSwitch(m) : ''}</div>`; };
const modSize = m => m.folder ? window.osyT('Папка') : byteLabel(m.size);
const modRowSmall = m => `<div class="installed-mod${m.disabled ? ' disabled' : ''}" data-mod="${esc(m.file)}"><button class="mod-open" data-mod-open="${esc(m.file)}" title="${esc(modFile(m))}">${modPicture(m)}<span><b translate="no">${esc(modName(m))}</b><small>${esc([m.disabled && window.osyT('Выключен'), modVersion(m), modNote(m)].filter(Boolean).join(', ') || modSize(m))}</small></span></button>${modTools(m)}</div>`;
const modRowBig = m => `<div class="mod-row${m.disabled ? ' disabled' : ''}" data-mod="${esc(m.file)}"><button class="mod-open" data-mod-open="${esc(m.file)}">${modPicture(m)}<span><span class="mod-line"><b translate="no">${esc(modName(m))}</b>${modVersion(m) ? `<small>${esc(modVersion(m))}</small>` : ''}${m.disabled ? `<i class="mod-tag">${window.osyT('Выключен')}</i>` : ''}${modNote(m) ? `<i class="mod-tag dim">${esc(modNote(m))}</i>` : ''}</span><small class="mod-text">${esc(modText(m) || (modName(m) === modFile(m) ? modSize(m) : modFile(m)))}</small></span></button>${modTools(m)}</div>`;
function fillList(box, html) { if (box.osyHtml === html && box.childElementCount) return; const top = box.scrollTop, at = document.activeElement?.closest?.('[data-mod]')?.dataset.mod, was = box.contains(document.activeElement); box.innerHTML = box.osyHtml = html; box.scrollTop = top; if (was && at) box.querySelector(`[data-mod="${CSS.escape(at)}"] .mod-open`)?.focus({ preventScroll: true }); }
const modFound = (m, query) => !query || [modName(m), modFile(m), m.info?.id, (m.info?.authors || []).join(' '), modText(m)].join(' ').toLowerCase().includes(query);
const countText = files => { const off = files.filter(m => m.disabled).length; return off ? window.osyT('{{count}}, из них выключено: {{off}}', { count: files.length, off }) : String(files.length); };
let modsShow = 'all';
function drawMods() {
  const p = curProfile();
  if (contentType === modBook.type && p && p.id === modBook.pid) {
    $('#modsCount').textContent = modBook.files.length; $('#modsAllCount').textContent = modBook.files.length;
    $('#installedFilter').hidden = modBook.files.length < 8;
    fillList($('#installed'), modBook.files.map(modRowSmall).join('') || `<p class="muted">${window.osyT('Пока ничего.')}</p>`);
    filterInstalled();
  }
  if (!$('#modsDlg').open) return;
  const query = $('#modsFind').value.trim().toLowerCase(), list = modBook.files.filter(m => (modsShow === 'all' || (modsShow === 'off') === m.disabled) && modFound(m, query));
  $('#modsDlgCount').textContent = countText(modBook.files);
  document.querySelectorAll('#modsShow button').forEach(b => b.classList.toggle('on', b.dataset.show === modsShow));
  fillList($('#modsList'), list.map(modRowBig).join('') || `<p class="muted mods-none">${window.osyT(modBook.files.length ? 'Ничего не найдено.' : KIND_NAMES[modBook.type][2])}</p>`);
}
async function readMods(pid, type = 'mod', { force = false } = {}) {
  const book = bookOf(pid, type), seq = ++book.seq, fresh = () => book.pid === pid && book.type === type && book.seq === seq;
  const files = await (type === 'mod' ? call('mods:list', pid) : call('content:list', { pid, type })); if (!fresh()) return false;
  book.files = files.sort((a, b) => modName(a).localeCompare(modName(b))); drawMods();
  const online = await api.invoke('mods:online', { pid, force, type }).catch(() => null); if (!fresh()) return false;
  if (online) { book.online = online.files; book.files.sort((a, b) => modName(a).localeCompare(modName(b))); }
  drawMods(); return true;
}
let watched = '';
function watchMods() {
  const type = $('#modsDlg').open ? modBook.type : contentType, pid = document.hidden ? '' : $('#modsDlg').open ? modBook.pid : !$('#mods').hidden && type !== 'modpack' ? curProfile()?.id || '' : '', key = pid && type + ':' + pid;
  if (key === watched) return; watched = key; api.invoke('mods:watch', pid ? { pid, type } : null).catch(() => {});
}
setInterval(watchMods, 700);
document.addEventListener('visibilitychange', () => { if (document.hidden) return watchMods(); if ($('#modsDlg').open) refreshBook(modBook.pid); else if (!$('#mods').hidden) listInstalled().catch(() => {}); });
api.on('mods:changed', ({ pid, type }) => { if (pid === modBook.pid && type === modBook.type) refreshBook(pid); });
function refreshBook(pid) { const type = modBook.type; return !$('#mods').hidden && contentType === type && curProfile()?.id === pid ? listInstalled() : readMods(pid, type).catch(() => {}); }
async function openInstalled(pid, type = 'mod') {
  const p = state.profiles.find(x => x.id === pid); if (!p) return;
  $('#modsDlgName').textContent = `${p.name}, ${buildKind(p)}`; $('#modsFind').value = ''; modsShow = 'all';
  $('#modsDlg h2').textContent = window.osyT(KIND_NAMES[type][0]); $('#modsShow').hidden = type !== 'mod';
  bookOf(pid, type); $('#modsList').innerHTML = `<p class="muted mods-none">${window.osyT('Читаю папку…')}</p>`; $('#modsList').osyHtml = '';
  if (!$('#modsDlg').open) $('#modsDlg').showModal(); if (modBook.files.length) drawMods(); watchMods();
  await readMods(pid, type).catch(() => {}); $('#modsFind').focus({ preventScroll: true });
}
$('#modsAll').onclick = () => curProfile() && openInstalled(curProfile().id, contentType);
$('#modsFind').oninput = drawMods;
$('#modsShow').onclick = e => { const b = e.target.closest('[data-show]'); if (b) { modsShow = b.dataset.show; drawMods(); } };
$('#modsDlgClose').onclick = () => $('#modsDlg').close();
$('#modsDlg').addEventListener('close', watchMods);
$('#modsDlgFolder').onclick = () => call('content:folder', { pid: modBook.pid, type: modBook.type }).catch(() => {});
$('#modsDlgAdd').onclick = async () => { const pid = modBook.pid; try { const result = await call('content:add', { pid, type: modBook.type }); if (!result) return; toast(result.skipped ? window.osyT('Добавлено: {{added}}, пропущено: {{skipped}}', result) : window.osyT('Добавлено: {{added}}', result)); await refreshBook(pid); } catch {} };

let card = null;
function pageText(body) {
  const plain = String(body || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/```[^\n]*\n?/g, '').replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '').replace(/!\[[^\]]*\](\([^)]*\)|\[[^\]]*\])/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  const rows = [], bold = s => esc(s).replace(/(\*\*|__)(?=\S)(.+?)\1/g, '<b>$2</b>').replace(/(^|\s)[*_](\S[^*_]*)[*_](?=[\s.,!?)]|$)/g, '$1$2').replace(/`([^`]+)`/g, '$1'); let size = 0;
  for (const raw of plain.split('\n')) {
    const line = raw.trim(); if (!line || /^([-*_=]\s*){3,}$/.test(line) || /^\|?[\s:|-]+\|?$/.test(line)) continue; if ((size += line.length) > 7000) { rows.push('<p>…</p>'); break; }
    const head = /^#{1,6}\s+(.+?)\s*#*$/.exec(line), item = /^(?:[-*+•]|\d+[.)])\s+(.+)$/.exec(line);
    rows.push(head ? `<h3>${bold(head[1].replace(/\*\*/g, ''))}</h3>` : item ? `<p class="dot">${bold(item[1])}</p>` : `<p>${bold(line.replace(/^>\s?/, '').replace(/^\||\|$/g, '').replace(/\s*\|\s*/g, ' — '))}</p>`);
  }
  return rows.join('');
}
const loaderNames = list => (list || []).filter(l => l !== 'minecraft').map(l => ({ liteloader: 'LiteLoader', iris: 'Iris', optifine: 'OptiFine', canvas: 'Canvas', datapack: 'Data Pack' }[l] || LOADER_NAMES[l] || l)).join(', ');
const versionRange = list => { const real = (list || []).filter(v => /^\d+(\.\d+)+$/.test(v)); return !real.length ? (list || []).slice(-1)[0] || '' : real.length === 1 ? real[0] : `${real[0]} — ${real.at(-1)}`; };
function drawCard({ m, h, online, page }) {
  const type = h ? h.type : modBook.type, info = m?.info || {}, icon = info.icon || online?.icon || h?.icon || page?.icon || '', none = window.osyT('Неизвестно'), kind = window.osyT(KIND_NAMES[type][1]);
  $('#modInfoHead').innerHTML = `${modPicture(m || { file: '' }, icon)}<div><h2 translate="no">${esc(m ? modName(m) : h.title)}</h2><p class="muted">${esc([kind, m ? type === 'mod' ? window.osyT(m.disabled ? 'Выключен' : 'Включён') : window.osyT('Установлен') : hitInstalled(h.id, type) ? window.osyT('Установлен') : '', m && modNote(m)].filter(Boolean).join('. '))}</p></div>`;
  $('#modInfoText').textContent = (m ? info.desc || online?.desc : h.desc) || page?.desc || window.osyT(info.broken ? 'Файл не открывается как архив: возможно, он скачался не до конца. Удалите его и установите заново.' : 'Описания нет ни в файле, ни на Modrinth. Работать это не мешает.');
  $('#modInfoShots').innerHTML = (page?.gallery || []).map(g => `<button data-shot-url="${esc(g.url)}" title="${esc(g.title)}"><img src="${esc(g.url)}" alt="${esc(g.title)}" loading="lazy" decoding="async"></button>`).join(''); $('#modInfoShots').hidden = !page?.gallery?.length;
  const facts = [[m && 'Версия', m && (modVersion(m) || online?.version), type !== 'mod'], ['Автор', (info.authors || []).join(', ') || online?.author || page?.author], [type === 'mod' || type === 'modpack' ? 'Загрузчик' : 'Работает с', loaderNames(info.loaders?.length ? info.loaders : page?.loaders), type === 'resourcepack' || type !== 'mod' && !page], [page && 'Minecraft', versionRange(page?.versions)], [page && 'Загрузок', page && compactNumber(page.downloads)], [page?.updated && 'Обновлён', page?.updated && new Date(page.updated).toLocaleDateString(window.osyLocale(), { day: 'numeric', month: 'long', year: 'numeric' })], [page?.license && 'Лицензия', page?.license?.replace(/^LicenseRef-/, '').replace(/-/g, ' ')], [m && 'Файл', m?.file], [m && 'Размер', m && modSize(m)]];
  $('#modInfoFacts').innerHTML = facts.filter(([k, v, skip]) => k && (v || !skip)).map(([k, v]) => `<dt>${window.osyT(k)}</dt><dd>${esc(v || none)}</dd>`).join('');
  const url = page?.url || online?.url || info.url || '', site = url && (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  $('#modInfoLink').hidden = !site; $('#modInfoLink').dataset.url = url; $('#modInfoLink').textContent = window.osyT('Открыть страницу: {{site}}', { site: site || '' }); $('#modInfoLink').title = url;
  $('#modInfoBody').innerHTML = page ? pageText(page.body) : ''; $('#modInfoBody').hidden = !$('#modInfoBody').childElementCount;
  $('#modInfoRemove').hidden = !m; $('#modInfoToggle').hidden = !m || type !== 'mod'; if (m) $('#modInfoToggle').textContent = window.osyT(m.disabled ? 'Включить' : 'Выключить');
  const button = $('#modInfoInstall'), has = h && hitInstalled(h.id, type), no = h?.author && !h.compatible; button.hidden = !h; if (h && !card.busy) { button.disabled = has || no; button.className = has || no ? 'ghost' : 'primary'; button.textContent = window.osyT(no ? 'Нет версии' : has ? 'Установлено' : 'Установить'); }
  if (h && type === 'modpack' && has && !card.busy) { button.disabled = false; button.textContent = window.osyT('Установить ещё одну'); }
  $('#modInfoClose').className = h ? 'ghost' : 'primary';
}
const VERSION_KIND = { beta: 'бета', alpha: 'альфа' };
async function cardVersions(next, id, type, now) {
  const box = $('#modInfoVersions'), pid = type === 'modpack' ? '' : next.pid || $('#mprof').value; box.hidden = true;
  const list = await api.invoke('mods:versions', { pid, type, project: id }).catch(() => []); if (card !== next || !$('#modInfoDlg').open || list.length < 2) return;
  const at = now && list.find(v => v.id === now || v.number === now)?.id || '';
  $('#modInfoVersion').innerHTML = list.map(v => `<option value="${esc(v.id)}">${esc([v.number, v.mc && 'Minecraft ' + v.mc, new Date(v.date).toLocaleDateString(window.osyLocale(), { day: 'numeric', month: 'short', year: 'numeric' }), VERSION_KIND[v.type] && window.osyT(VERSION_KIND[v.type]), v.id === at && window.osyT('стоит сейчас')].filter(Boolean).join(', '))}</option>`).join('');
  if (at) $('#modInfoVersion').value = at; const go = $('#modInfoPut'), draw = () => { go.disabled = $('#modInfoVersion').value === at; }; draw(); $('#modInfoVersion').onchange = draw; box.hidden = false;
  go.textContent = window.osyT('Поставить эту');
  go.onclick = async () => {
    const versionId = $('#modInfoVersion').value; go.disabled = true; go.textContent = window.osyT('Загрузка…'); let ok = false;
    try {
      if (next.file) { await call(type === 'mod' ? 'mods:update' : 'content:install', { pid, type, project: id, versionId, chosen: true, replace: next.file }); sfx.ok(); await refreshBook(pid); ok = true; }
      else { next.busy = true; ok = await installHit(id, go, versionId); next.busy = false; }
    } catch {}
    if (ok && card === next) $('#modInfoDlg').close(); else { go.textContent = window.osyT('Поставить эту'); go.disabled = false; }
  };
}
async function showCard(next, data) {
  card = next; $('#modInfoVersions').hidden = true; drawCard(data); const dlg = $('#modInfoDlg'), mine = () => card === next && dlg.open; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  if (data.m && modBook.type === 'mod') try { const full = await api.invoke('mods:details', { pid: next.pid, file: next.file }); if (!mine()) return; Object.assign(data, { m: { ...data.m, info: full.info }, online: full.online || data.online }); drawCard(data); } catch {}
  const id = data.h?.id || data.m?.project || data.online?.project; if (!id) return;
  if (!(data.h?.author && !data.h.compatible)) cardVersions(next, id, data.h ? data.h.type : modBook.type, data.m ? data.m.versionId || data.online?.version || data.m.version : '').catch(() => {});
  try { const page = await api.invoke('project:info', id); if (mine()) { data.page = page; drawCard(data); } } catch {}
}
function openMod(file) { const m = modBook.files.find(x => x.file === file); if (m) return showCard({ file, pid: modBook.pid }, { m, online: modBook.online[file] ? { ...modBook.online[file] } : null }); }
function openHit(id) { const h = hitBook.get(id); if (h) return showCard({ hit: id }, { h: { ...h, type: contentType } }); }
$('#modInfoClose').onclick = () => $('#modInfoDlg').close();
$('#modInfoDlg').addEventListener('close', () => { card = null; });
$('#modInfoLink').onclick = e => call('open', e.currentTarget.dataset.url).catch(() => {});
$('#modInfoShots').onclick = e => { const url = e.target.closest('[data-shot-url]')?.dataset.shotUrl; if (url) call('open', url).catch(() => {}); };
$('#modInfoToggle').onclick = async () => {
  const pid = modBook.pid, file = card?.file; if (!file) return;
  try { const next = await call('mods:toggle', { pid, file }); await refreshBook(pid); if ($('#modInfoDlg').open) openMod(next); } catch {}
};
$('#modInfoRemove').onclick = async () => { const pid = modBook.pid, type = modBook.type, file = card?.file; if (!file || !await askDelete(window.osyT('Удалить {{name}}? Файл попадёт в корзину Windows.', { name: file }))) return; try { await call(type === 'mod' ? 'mods:remove' : 'content:remove', { pid, type, file }); sfx.ok(); $('#modInfoDlg').close(); } catch {} refreshBook(pid); };
$('#modInfoInstall').onclick = async () => {
  const mine = card, id = mine?.hit, button = $('#modInfoInstall'); if (!id) return;
  mine.busy = true; const twin = document.querySelector(`#results [data-id="${CSS.escape(id)}"]`), ok = await installHit(id, button); mine.busy = false;
  if (ok && twin) { twin.disabled = true; twin.className = 'ghost'; twin.textContent = window.osyT('Установлено'); }
};

let updatingAll = false;
const allButton = (text, off) => { if (updatingAll) return; if (text) $('#modsUpdateAll').textContent = text; $('#modsUpdateAll').disabled = off; };
async function listInstalled() {
  if (contentType === 'modpack') return;
  const p = curProfile(), seq = ++listSeq;
  $('#modsAll span').textContent = window.osyT(KIND_NAMES[contentType][0]);
  if (!p) { $('#installed').innerHTML = ''; $('#installed').osyHtml = ''; $('#modsCount').textContent = $('#modsAllCount').textContent = ''; allButton('', true); return; }
  if (modBook.pid !== p.id || modBook.type !== contentType) { $('#installed').innerHTML = ''; $('#installed').osyHtml = ''; }
  allButton('', true);
  const marks = () => { installedProjects = new Set([...modBook.files.map(m => m.project), ...Object.values(modBook.online).map(x => x.project)].filter(Boolean)); document.querySelectorAll('#results button[data-id]').forEach(b => { if (installedProjects.has(b.dataset.id)) { b.disabled = true; b.className = 'ghost'; b.textContent = window.osyT('Установлено'); } }); };
  const type = contentType;
  if (updatingAll) { if (await readMods(p.id, type) && seq === listSeq) marks(); return; }
  const reading = readMods(p.id, type), looking = (type === 'mod' ? api.invoke('mods:updates', p.id) : api.invoke('content:updates', { pid: p.id, type })).catch(() => null);
  allButton(window.osyT('Проверяю обновления…'), true);
  if (!await reading || seq !== listSeq) return; marks();
  const untracked = modBook.files.filter(m => !m.project && !modBook.online[m.file]?.project).length;
  $('#modsUpdateNote').textContent = untracked
    ? window.osyT('Нет на Modrinth: {{count}}. Такие файлы лаунчер показывает, но обновить не может.', { count: untracked })
    : modBook.files.length ? window.osyT('Обновления ищутся на Modrinth и подходят к версии Minecraft и загрузчику сборки.') : '';
  const updates = await looking; if (seq !== listSeq || modBook.pid !== p.id || modBook.type !== type) return;
  if (!updates) { modBook.updates = new Map(); drawMods(); allButton(window.osyT('Проверить обновления ещё раз'), false); return; }
  modBook.updates = new Map(updates.map(u => [u.file, u])); drawMods();
  allButton(updates.length ? `${window.osyT('Обновить все')} (${updates.length})` : window.osyT('Всё обновлено'), !updates.length);
}
$('#modsFolder').onclick = () => curProfile() && call('content:folder', { pid: curProfile().id, type: contentType }).catch(() => {});
async function modClick(e) {
  const pid = modBook.pid, type = modBook.type, again = () => refreshBook(pid);
  const open = e.target.closest('[data-mod-open]'); if (open) return openMod(open.dataset.modOpen);
  const update = e.target.closest('[data-update-project]');
  if (update) {
    update.disabled = true; update.textContent = '…';
    try { const was = update.closest('[data-mod]')?.dataset.mod, file = await updateFile((ch, arg) => call(ch, arg), { pid, type, project: update.dataset.updateProject, versionId: update.dataset.updateVersion, file: was }); modBook.updates.delete(was); say(window.osyT('Мод обновлён: {{name}}', { name: file })); await again(); }
    catch { update.disabled = false; update.textContent = window.osyT('Обновить'); }
    return;
  }
  const history = e.target.closest('[data-mod-history]'); if (history) return openModHistory(history.dataset.modHistory, pid);
  const tg = e.target.closest('[data-toggle]');
  if (tg) { try { await call('mods:toggle', { pid, file: tg.dataset.toggle }); } catch { tg.checked = !tg.checked; } return again(); }
  const remove = e.target.closest('[data-rm]');
  if (!remove) return;
  if (!await askDelete(window.osyT('Удалить {{name}}? Файл попадёт в корзину Windows.', { name: remove.dataset.rm }))) return;
  try { await call(type === 'mod' ? 'mods:remove' : 'content:remove', { pid, type, file: remove.dataset.rm }); sfx.ok(); } catch {}
  again();
}
const updateFile = (invoke, { pid, type, project, versionId, file }) => type === 'mod' ? invoke('mods:update', { pid, project, versionId }) : invoke('content:install', { pid, type, project, versionId, replace: file });
$('#installed').onclick = $('#modsList').onclick = modClick;
$('#modsUpdateAll').onclick = async () => {
  if (updatingAll) return;
  const button = $('#modsUpdateAll'), pid = $('#mprof').value, type = contentType, name = file => { const m = modBook.files.find(x => x.file === file); return m ? modName(m) : file; };
  button.disabled = true; updatingAll = true;
  try {
    const updates = type === 'mod' ? await call('mods:updates', pid) : await call('content:updates', { pid, type }), failed = [];
    let done = 0;
    for (const item of updates) {
      button.textContent = window.osyT('Обновлено {{done}}/{{total}}', { done, total: updates.length });
      try { await updateFile((ch, arg) => api.invoke(ch, arg), { pid, type, ...item }); done++; }
      catch (error) { failed.push([name(item.file), String(error?.message || error).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '')]); }
    }
    if (failed.length) { sfx.err(); toast(`${window.osyT('Обновлено модов: {{done}}, не вышло: {{failed}}', { done, failed: failed.length })}. ${failed.slice(0, 4).map(f => f[0]).join(', ')}${failed.length > 4 ? '…' : ''}: ${window.osyTranslateRuntime(failed[0][1])}`); }
    else say(updates.length ? window.osyT('Обновлено модов: {{count}}', { count: done }) : window.osyT('Обновлений нет'));
  } catch {} finally { updatingAll = false; }
  await listInstalled();
};
let historyPid = '';
async function openModHistory(project, pid = $('#mprof').value) {
  historyPid = pid;
  try {
    const entries = await call('mods:history', { pid, project });
    $('#modHistoryList').innerHTML = entries.map(h => `<article class="entry"><div><b>${window.osyT('Версия {{version}}', { version: esc(h.version) })}</b><span class="muted">${esc(new Date(h.updatedAt).toLocaleString(window.osyLocale()))}</span></div><button class="ghost" data-mod-rollback="${esc(h.id)}">${window.osyT('Откатить')}</button></article>`).join('') || `<p class="muted">${window.osyT('История версий пока пуста.')}</p>`;
    $('#modHistoryDlg').showModal();
  } catch {}
}
$('#modHistoryClose').onclick = () => $('#modHistoryDlg').close();
$('#modHistoryList').onclick = async e => {
  const id = e.target.closest('[data-mod-rollback]')?.dataset.modRollback;
  if (!id || !await ask(window.osyT('Вернуть выбранную версию мода?'))) return;
  try { const file = await call('mods:rollback', { pid: historyPid, historyId: id }); $('#modHistoryDlg').close(); say(window.osyT('Восстановлена версия мода: {{name}}. Версию, с которой вы ушли, лаунчер больше не предложит', { name: file })); await refreshBook(historyPid); }
  catch {}
};
