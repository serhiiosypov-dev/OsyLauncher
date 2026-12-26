let versionId = '', versionPlan = null, versionTurn = 0;
const versionBuild = () => state.profiles.find(p => p.id === versionId);
const versionPick = () => ({ mc: $('#vver').value, loader: document.querySelector('#vloader .on')?.dataset.loader || 'vanilla' });
const versionLine = (level, text) => `<div class="preflight-item ${level}">${esc(text)}</div>`;
const versionNames = list => list.slice(0, 12).join(', ') + (list.length > 12 ? ` ${window.osyT('и ещё {{count}}', { count: list.length - 12 })}` : '');
function drawVersionList() {
  const p = versionBuild(); if (!p) return;
  const was = $('#vver').value || p.mc;
  $('#vver').innerHTML = state.versions.filter(v => $('#vall').checked || v.type === 'release' || v.id === p.mc).map(v => `<option value="${esc(v.id)}">${esc(v.id)}</option>`).join('');
  $('#vver').value = [...$('#vver').options].some(o => o.value === was) ? was : p.mc;
  resetVersionPlan();
}
function resetVersionPlan() {
  const p = versionBuild(), pick = versionPick(); versionPlan = null; versionTurn++;
  $('#versionPlan').innerHTML = ''; $('#versionGo').textContent = window.osyT('Проверить моды');
  $('#versionGo').disabled = !p || !pick.mc || pick.mc === p.mc && pick.loader === p.loader;
}
async function openVersion(id) {
  versionId = id; const p = versionBuild(); if (!p) return;
  $('#versionTitle').textContent = `${window.osyT('Сменить версию')}: ${p.name}`; $('#versionNow').textContent = window.osyT('Сейчас: {{now}}', { now: buildKind(p) });
  $('#vloader').innerHTML = Object.entries(LOADER_NAMES).map(([key, name]) => `<button type="button" class="${key === p.loader ? 'on' : ''}" data-loader="${key}">${name}</button>`).join('');
  $('#vall').checked = p.type !== 'release'; $('#vver').innerHTML = ''; drawVersionList(); $('#versionDlg').showModal();
  await loadVersions(); if (versionId !== id) return; drawVersionList();
  if (!state.versions.length) $('#versionPlan').innerHTML = versionLine('error', window.osyT('Список версий не загрузился.'));
}
function drawVersionPlan(plan, p, pick) {
  const at = id => Date.parse(state.versions.find(v => v.id === id)?.releaseTime) || 0, lines = [];
  if (at(pick.mc) < at(p.mc)) lines.push(['warning', window.osyT('Выбранная версия старее нынешней. Миры этой сборки в ней могут не открыться.')]);
  if (pick.loader === 'vanilla') { if (plan.off.length) lines.push(['warning', window.osyT('Моды в Vanilla не работают, поэтому выключатся: {{count}}', { count: plan.off.length })]); }
  else {
    if (plan.ready) lines.push(['ok', window.osyT('Подойдут моды: {{count}}', { count: plan.ready })]);
    if (plan.off.length) lines.push(['warning', window.osyT('Выключатся, потому что для этой версии их нет: {{names}}', { names: versionNames(plan.off) })]);
    if (plan.added.length) lines.push(['info', window.osyT('Добавятся нужные помощники: {{names}}', { names: versionNames(plan.added) })]);
  }
  lines.push(['info', window.osyT('Перед сменой лаунчер сделает копию сборки. Если что-то пойдёт не так, верните её через «Резервные копии».')]);
  $('#versionPlan').innerHTML = lines.map(([level, text]) => versionLine(level, text)).join('');
}
$('#versionGo').onclick = async () => {
  const p = versionBuild(), pick = versionPick(), button = $('#versionGo'), locked = [button, $('#versionCancel'), $('#vver'), $('#vall'), ...$('#vloader').children]; if (!p) return;
  const text = error => window.osyTranslateRuntime(String(error?.message || error).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, ''));
  if (!versionPlan) {
    const turn = ++versionTurn; button.disabled = true; button.textContent = window.osyT('Проверяю моды…'); $('#versionPlan').innerHTML = '';
    try { const plan = await api.invoke('version:plan', { id: p.id, ...pick }); if (turn !== versionTurn) return; versionPlan = plan; drawVersionPlan(plan, p, pick); button.textContent = window.osyT('Сменить'); }
    catch (error) { if (turn !== versionTurn) return; sfx.err(); $('#versionPlan').innerHTML = versionLine('error', text(error)); button.textContent = window.osyT('Проверить моды'); }
    button.disabled = false; return;
  }
  locked.forEach(el => { el.disabled = true; }); button.textContent = window.osyT('Меняю…');
  try {
    const { state: next } = await api.invoke('version:change', { id: p.id, ...pick }); apply(next); refreshMods(); sfx.ok();
    $('#versionDlg').close(); if ($('#profileSettingsDlg').open) $('#profileSettingsDlg').close();
    toast(window.osyT('Теперь в сборке {{name}}', { name: buildKind(versionBuild()) }));
  } catch (error) { sfx.err(); versionPlan = null; $('#versionPlan').innerHTML = versionLine('error', text(error)); }
  finally { locked.forEach(el => { el.disabled = false; }); $('#bar').hidden = true; button.textContent = window.osyT(versionPlan ? 'Сменить' : 'Проверить моды'); }
};
$('#vver').onchange = resetVersionPlan; $('#vall').onchange = drawVersionList;
$('#vloader').onclick = e => { const button = e.target.closest('[data-loader]'); if (!button) return; [...$('#vloader').children].forEach(b => b.classList.toggle('on', b === button)); resetVersionPlan(); };
$('#versionCancel').onclick = () => $('#versionDlg').close();
$('#versionDlg').addEventListener('close', () => { versionTurn++; });
$('#versionDlg').addEventListener('cancel', e => { if ($('#versionCancel').disabled) e.preventDefault(); });
$('#profileVersionChange').onclick = () => openVersion(settingsProfileId);
