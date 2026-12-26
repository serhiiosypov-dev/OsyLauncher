const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), { jar } = require('../jars');
const E = require('../stand').E, project = path.join(__dirname, '..', '..'), part = require('../stand').part;
const must = (ok, text) => { if (!ok) throw new Error(typeof text === 'string' ? text : JSON.stringify(text)); };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true), wait = ms => new Promise(r => setTimeout(r, ms));
const call = (win, ch, arg) => js(win, `return api.invoke(${JSON.stringify(ch)},${JSON.stringify(arg)})`).catch(error => ({ refused: String(error.message).replace(/^.*?Error: /, '') }));
const until = async (f, ms = 9000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return false; await wait(80); } };
const HELP = `const wait=ms=>new Promise(r=>setTimeout(r,ms)),until=async f=>{for(let k=0;k<120;k++){const v=await f();if(v)return v;await wait(50)}return false};`;
const put = (data, file, text = 'x') => { const full = path.join(data, file); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, text); return full; };
const has = (data, file) => fs.existsSync(path.join(data, file)), read = (data, file) => fs.readFileSync(path.join(data, file), 'utf8'), names = (data, folder) => fs.readdirSync(path.join(data, folder)).filter(f => !f.startsWith('.osy-')).sort().join();
const hold = file => new Promise(resolve => { const p = cp.spawn('powershell.exe', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${file.replace(/'/g, "''")}','Open','Read','ReadWrite');'ok';Start-Sleep 60`], { windowsHide: true }); p.stdout.once('data', () => resolve(p)); });

const store = {}, real = E.net.fetch, node = global.fetch, json = (value, status = 200) => new Response(JSON.stringify(value), { status }), dead = new Set(); let gate = null, down = false;
async function publish(data, id, n, mc, { needs = [], loaders = ['fabric'], type = 'release' } = {}) {
  const file = await jar(path.join(data, 'tmp', `${id}-${n}.jar`), { 'fabric.mod.json': { schemaVersion: 1, id, name: 'Мод ' + id, version: String(n) } }), body = fs.readFileSync(file);
  const v = { id: `${id}v${n}`, project_id: id, name: id, version_number: String(n), version_type: type, date_published: `2026-01-0${n}T00:00:00Z`, game_versions: [mc].flat(), loaders, dependencies: needs.map(project_id => ({ dependency_type: 'required', project_id })), files: [{ primary: true, filename: `${id}-${n}.jar`, url: `https://cdn.modrinth.com/${id}/${n}`, hashes: { sha1: crypto.createHash('sha1').update(body).digest('hex') } }], body };
  (store[id] ||= []).unshift(v); return v;
}
const all = () => Object.values(store).flat(), bare = v => ({ ...v, body: undefined }), bySum = h => all().find(v => v.files[0].hashes.sha1 === h);
const GAMES = [['26.4.1', '2026-12-01'], ['1.21.4', '2024-12-03'], ['1.21.1', '2024-08-08'], ['1.20.1', '2023-06-12'], ['1.16.5', '2021-01-15']];
const fake = async (url, options) => {
  url = String(url?.url || url); let m;
  if (/version_manifest/.test(url)) return json({ versions: GAMES.map(([id, day]) => ({ id, type: 'release', url: `https://piston-meta.mojang.com/${id}.json`, releaseTime: day + 'T00:00:00Z' })) });
  if ((m = /piston-meta\.mojang\.com\/([\d.]+)\.json/.exec(url))) return json({ id: m[1], assetIndex: { id: 'x' }, downloads: {}, libraries: [], javaVersion: { majorVersion: 21 } });
  if ((m = /meta\d?\.fabricmc\.net\/v2\/versions\/loader\/([^/]+)$/.exec(url))) return m[1] === '1.20.1' ? json([], 400) : json([{ loader: { version: '0.17.0', stable: true } }]);
  if (!/modrinth\.com/.test(url)) return json({}, 404);
  if (down) return json({}, 500);
  if ((m = /cdn\.modrinth\.com\/(\w+)\/(\d+)$/.exec(url))) { if (gate) await gate; return new Response(store[m[1]].find(v => v.version_number === m[2]).body); }
  if ((m = /\/project\/(\w+)\/version$/.exec(url))) return store[m[1]] ? json(store[m[1]].map(bare)) : json({}, 404);
  if ((m = /\/project\/(\w+)\/version\?(.*)$/.exec(url))) { const q = new URLSearchParams(m[2]), mc = JSON.parse(q.get('game_versions') || '[]'), l = JSON.parse(q.get('loaders') || '[]'); return store[m[1]] ? json(store[m[1]].filter(v => v.game_versions.some(x => mc.includes(x)) && (!l.length || v.loaders.some(x => l.includes(x)))).map(bare)) : json({}, 404); }
  if ((m = /\/version\/(\w+)$/.exec(url))) { const v = all().find(x => x.id === m[1]); return v && !dead.has(m[1]) ? json(bare(v)) : json({ error: 'not_found' }, 404); }
  if (/version_files\/update$/.test(url)) { const q = JSON.parse(options.body); return json(Object.fromEntries(q.hashes.flatMap(h => { const v = bySum(h), next = v && store[v.project_id].find(x => x.game_versions.some(g => q.game_versions.includes(g)) && x.loaders.some(l => q.loaders.includes(l)) && (!q.version_types || q.version_types.includes(x.version_type))); return next ? [[h, bare(next)]] : []; }))); }
  if (/version_files$/.test(url)) return json(Object.fromEntries(JSON.parse(options.body).hashes.flatMap(h => { const v = bySum(h); return v ? [[h, bare(v)]] : []; })));
  if ((m = /\/project\/(\w+)$/.exec(url))) return json({ id: m[1], title: 'Проект ' + m[1], project_type: 'mod', loaders: ['fabric'], game_versions: ['1.21.1'], body: 'Описание' });
  if ((m = /\/projects\?ids=(.*)$/.exec(url))) return json(JSON.parse(decodeURIComponent(m[1])).map(id => ({ id, title: 'Проект ' + id, loaders: ['fabric'], project_type: 'mod' })));
  return json([]);
};
const online = () => { E.net.fetch = fake; global.fetch = fake; }, back = () => { E.net.fetch = real; global.fetch = node; };
const build = (id, more = {}) => { const { cfg, save } = part('core'), p = { id, name: 'Проба ' + id, mc: '1.21.1', type: 'release', loader: 'fabric', ...more }; cfg.profiles.push(p); save(); return p; };
const install = (data, id, v, file = v.files[0].filename) => { put(data, `instances/${id}/mods/${file}`, v.body); const book = path.join(data, 'instances', id, 'mods', '.osy-mods.json'), was = fs.existsSync(book) ? JSON.parse(fs.readFileSync(book, 'utf8')) : {}; was[file] = { project: v.project_id, versionId: v.id, version: v.version_number, mc: '1.21.1', loader: 'fabric', dependencies: [] }; fs.writeFileSync(book, JSON.stringify(was)); };

module.exports = [
  ['_сбой', async ({ win, data }) => {
    const { live } = part('core'); build('r1'); await jar(path.join(data, 'tmp', 'cool.jar'), { 'fabric.mod.json': { schemaVersion: 1, id: 'cool', name: 'Крутой мод', version: '1' } }); fs.mkdirSync(path.join(data, 'instances/r1/mods'), { recursive: true }); fs.copyFileSync(path.join(data, 'tmp/cool.jar'), path.join(data, 'instances/r1/mods/cool-1.jar'));
    live.lastLaunchId = 'r1'; live.currentSessionStartedAt = Date.now() - 5000; put(data, 'logs/latest.log', 'MC 1.21.1, загрузчик fabric\n[12:00:01] [Render thread/INFO]: [Iris] GPU: GeForce (Supports OpenGL 4.6.0)\n[12:00:02] [Render thread/INFO]: Stopping!\n');
    const plain = await call(win, 'crash:analyze', { code: -1 }); must(plain.category === 'unknown', plain);
    put(data, 'instances/r1/crash-reports/crash-1.txt', '---- Minecraft Crash Report ----\nDescription: Ticking entity\n\njava.lang.IllegalStateException: x\n\tat com.example.Cool.tick(Cool.java:1) ~[cool-1.jar:?]\n\n-- System Details --\nOpenGL: 4.6\n');
    const r = await call(win, 'crash:analyze', { code: -1 }); must(r.category === 'mods' && /модом Крутой мод\./.test(r.diagnosis) && /^---- Minecraft Crash/.test(r.excerpt) && !/System Details/.test(r.excerpt), r);
    const old = path.join(data, 'instances/r1/crash-reports/crash-1.txt'); fs.utimesSync(old, new Date(Date.now() - 864e5), new Date(Date.now() - 864e5)); must((await call(win, 'crash:analyze', { code: -1 })).category === 'unknown', 'вчерашний отчёт');
    fs.utimesSync(old, new Date(), new Date()); const said = await js(win, `const l=$('#language'),was=l.value,out=[];for(const x of ['en','uk']){l.value=x;out.push(osyTranslateRuntime(${JSON.stringify(r.diagnosis)}))}l.value=was;return out`); must(/^The crash seems to come from the mod Крутой мод/.test(said[0]) && /^Схоже/.test(said[1]), said);
    await js(win, "document.querySelectorAll('dialog[open]').forEach(d=>d.close());await openCrashAssistant(-1,'')");
  }],
  ['rescue_crash', '', 400],

  ['_починка', async ({ win, data }) => {
    online(); const { cfg } = part('core'); build('r2', { loader: 'vanilla' });
    for (const id of ['aaa', 'bbb', 'ccc']) install(data, 'r2', await publish(data, id, 1, '1.21.1')); dead.add('aaav1'); put(data, 'instances/r2/mods/bbb-1.jar', 'испорчен');
    try {
      const r = await call(win, 'profile:repair', 'r2'); must(r.repairedMods === 1 && r.lostMods?.join() === 'aaa-1.jar' && !r.failedMods.length, r); must(fs.readFileSync(path.join(data, 'instances/r2/mods/bbb-1.jar')).equals(store.bbb[0].body), 'не починен'); must(has(data, 'instances/r2/mods/aaa-1.jar'), 'убранный мод пропал');
      down = true; const bad = await call(win, 'profile:repair', 'r2'); down = false; must(bad.failedMods?.length === 3 && !bad.repairedMods, bad);
      const told = await js(win, `${HELP}document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('#toasts').replaceChildren();apply(await call('state'));openBuildMenu('r2',300,300);document.querySelector('#buildMenu [data-repair]').click();await until(()=>/Modrinth/.test($('#toasts').textContent));return $('#toasts').textContent`); must(/больше нет на Modrinth.*aaa-1\.jar/.test(told), told);
    } finally { down = false; dead.clear(); back(); }
  }],

  ['_ждёт', async ({ win, data }) => {
    online(); const { gameProcesses, live } = part('core'), p = build('r3'); await publish(data, 'slow', 1, '1.21.1'); await publish(data, 'next', 1, '1.21.1'); let open; gate = new Promise(r => { open = r; }); fs.mkdirSync(path.join(data, 'instances/r3/mods'), { recursive: true }); global.lastLaunch = null;
    const first = call(win, 'mods:install', { pid: 'r3', project: 'slow' }); await wait(500); p.loader = 'vanilla'; const run = call(win, 'game:launch', 'r3'); await wait(1500); must(!gameProcesses.size && !global.lastLaunch, 'игра пошла без мода'); must(/Жду, пока встанут моды/.test(await js(win, "return $('#status')?.textContent||document.body.innerText")), 'не сказал, чего ждёт');
    p.loader = 'fabric'; const second = first.then(() => call(win, 'mods:install', { pid: 'r3', project: 'next' })); open(); gate = null; await second; p.loader = 'vanilla'; const r = await run; must(!r?.refused && global.lastLaunch, r); must(names(data, 'instances/r3/mods') === 'next-1.jar,slow-1.jar', names(data, 'instances/r3/mods')); await until(() => live.activeGamePresence.playing); await call(win, 'game:stop'); must(await until(() => !gameProcesses.size), 'игра не закрылась');
  }],
  ['_отмена', async ({ win, data }) => {
    const { gameProcesses, live } = part('core'), { withMods } = part('net'), p = part('core').cfg.profiles.find(x => x.id === 'r3'); let open; const busy = withMods('r3', () => new Promise(r => { open = r; })); await until(() => open);
    const r = await js(win, `${HELP}document.querySelectorAll('dialog[open]').forEach(d=>d.close());apply(await call('state'));state.sel='r3';renderProfiles();$('#playbtn').click();await wait(1300);const mid=$('#playbtn').textContent;$('#playbtn').click();await until(()=>!state.launching);return [mid,$('#playbtn').textContent,$('#crashDlg').open]`); open(); await busy;
    must(r.join() === 'Отменить запуск,Играть,false', r); must(!gameProcesses.size && !live.launchInProgress, 'осталось что-то запущенное'); back();
  }],

  ['_удалили', async ({ win, data }) => {
    const { cfg } = part('core'), at = cfg.profiles.findIndex(p => p.id === 'b2'); put(data, 'instances/b2/saves/Мир/level.dat', 'мой мир'); put(data, 'instances/b2/mods/a.jar'); put(data, 'backups/b2/k1/info.json', '{}'); put(data, 'world-backups/b2/w/k/info.json', '{}'); cfg.profiles[at].cover = 'profile-covers/b2.png'; put(data, 'profile-covers/b2.png');
    await js(win, `${HELP}document.querySelectorAll('dialog[open]').forEach(d=>d.close());localStorage.setItem('osy.game.help','1');$('#toasts').replaceChildren();apply(await call('state'));state.sel='b2';renderProfiles();enterGame('land',{seed:'q',mode:'creative'});await wait(300);osyGame.close();openBuildMenu('b2',300,300);document.querySelector('#buildMenu [data-del]').click();await wait(200);$('#askOk').click();await until(()=>!state.profiles.some(p=>p.id==='b2'))`);
    must(!has(data, 'instances/b2') && !has(data, 'backups/b2') && !has(data, 'world-backups/b2') && !has(data, 'yard-worlds/b2.json'), 'файлы остались на месте'); must(read(data, 'deleted/b2/instance/saves/Мир/level.dat') === 'мой мир' && has(data, 'deleted/b2/yard.json'), 'мир не сохранён'); must(!(await js(win, "return osyGame.hasWorld('b2')")), 'мир остался в окне');
    const got = await js(win, `${HELP}const b=await until(()=>[...document.querySelectorAll('#toasts button')].find(b=>b.textContent==='Вернуть сборку'));b.click();await until(()=>state.profiles.some(p=>p.id==='b2')&&osyGame.hasLand('b2'));return [state.profiles.findIndex(p=>p.id==='b2'),state.sel]`);
    must(got.join() === at + ',b2', got); must(read(data, 'instances/b2/saves/Мир/level.dat') === 'мой мир' && has(data, 'backups/b2/k1/info.json') && has(data, 'world-backups/b2/w/k/info.json') && has(data, 'profile-covers/b2.png') && !has(data, 'deleted/b2'), 'вернулось не всё'); cfg.profiles[at].cover = '';
  }],
  ['_занято', async ({ win, data }) => {
    const p = await hold(path.join(data, 'instances/b2/saves/Мир/level.dat')); const r = await call(win, 'profile:del', { id: 'b2', deleteFiles: true }); p.kill(); must(/держит другая программа/.test(r.refused), r); must(part('core').cfg.profiles.some(x => x.id === 'b2') && has(data, 'instances/b2/mods/a.jar') && has(data, 'backups/b2/k1/info.json') && !has(data, 'deleted/b2'), 'сборка пострадала');
  }],
  ['_хранилище', async ({ win, data }) => {
    build('r5', { name: 'Старая сборка с длинным русским названием' }); put(data, 'instances/r5/saves/Мир/level.dat', 'x'.repeat(5000)); for (const id of ['r1', 'r5']) must(!(await call(win, 'profile:del', { id, deleteFiles: true })).refused, id);
    const text = await js(win, `${HELP}document.querySelectorAll('dialog[open]').forEach(d=>d.close());apply(await call('state'));document.querySelector('nav [data-tab=settings]').click();$('#storageOpen').click();await until(()=>!$('#storageBin').hidden);$('#storageBin').scrollIntoView();return $('#storageBinList').textContent`); must(/Старая сборка/.test(text) && /через 14\sдн/.test(text), text);
  }],
  ['rescue_bin', '', 400],
  ['_насовсем', async ({ win, data }) => {
    const left = await js(win, `${HELP}document.querySelector('[data-bin-drop=r5]').click();await wait(200);$('#askOk').click();await until(()=>!document.querySelector('[data-bin-drop=r5]'));document.querySelector('[data-bin-back=r1]').click();await until(()=>state.profiles.some(p=>p.id==='r1'));await until(()=>$('#storageBin').hidden);return $('#storageBin').hidden`); must(left && !has(data, 'deleted/r5') && has(data, 'instances/r1/mods/cool-1.jar'), 'корзина');
    const { sweep, recover } = part('bin'); await call(win, 'profile:del', { id: 'r1', deleteFiles: true }); const info = JSON.parse(read(data, 'deleted/r1/info.json')); put(data, 'deleted/чужое/файл.txt'); put(data, 'deleted/zzz/файл.txt'); await sweep(); must(has(data, 'deleted/r1'), 'рано'); put(data, 'deleted/r1/info.json', JSON.stringify({ ...info, at: Date.now() - 15 * 864e5 })); await sweep(); must(!has(data, 'deleted/r1') && has(data, 'deleted/чужое/файл.txt') && has(data, 'deleted/zzz/файл.txt'), 'уборка'); fs.rmSync(path.join(data, 'deleted'), { recursive: true });
    build('r6'); put(data, 'deleted/r6/instance/saves/Мир/level.dat', 'цел'); put(data, 'deleted/r6/info.json', '{}'); await recover(); must(read(data, 'instances/r6/saves/Мир/level.dat') === 'цел' && !has(data, 'deleted/r6'), 'оборванное удаление');
    for (const id of ['../config', '', 'нет']) must((await call(win, 'bin:drop', id)).refused && (await call(win, 'bin:restore', id)).refused, 'путь наружу ' + id);
  }],
  ['_файлы', async ({ win, data }) => {
    must(await call(win, 'profile:delete-files', 'r6') === true && !has(data, 'instances/r6'), 'не убрал'); const [copy] = await call(win, 'backup:list', 'r6'); must(copy?.deleted && !copy.automatic, copy); must((await call(win, 'backup:restore', { id: 'r6', backupId: copy.id })).restored && read(data, 'instances/r6/saves/Мир/level.dat') === 'цел', 'не вернулось');
  }],
  ['_мод_в_корзину', async ({ win, data }) => {
    const file = put(data, 'instances/r6/mods/один.jar'); global.trashed = []; await call(win, 'mods:remove', { pid: 'r6', file: 'один.jar' }); must(global.trashed.join() === file && !fs.existsSync(file), global.trashed); const two = put(data, 'instances/r6/mods/два.jar'), p = await hold(two); const r = await call(win, 'mods:remove', { pid: 'r6', file: 'два.jar' }); p.kill(); must(/Файл мода занят/.test(r.refused) && fs.existsSync(two), r);
  }],

  ['_смена', async ({ win, data }) => {
    online(); for (const id of Object.keys(store)) delete store[id]; build('r7', { name: 'Minecraft 1.21.1', launches: 3, loaderId: 'fabric-loader-0.16.0-1.21.1' });
    for (const id of ['aaa', 'bbb', 'ccc']) install(data, 'r7', await publish(data, id, 1, '1.21.1'), id === 'ccc' ? 'ccc-1.jar.disabled' : undefined); await publish(data, 'aaa', 2, '1.21.4', { needs: ['help'] }); await publish(data, 'aaa', 3, '1.21.4', { type: 'beta' }); await publish(data, 'ccc', 2, '1.21.4'); await publish(data, 'help', 1, '1.21.4');
    await jar(path.join(data, 'tmp', 'hand.jar'), { 'fabric.mod.json': { schemaVersion: 1, id: 'hand', name: 'Ручной', version: '1' } }); fs.copyFileSync(path.join(data, 'tmp/hand.jar'), path.join(data, 'instances/r7/mods/hand.jar')); put(data, 'instances/r7/mods/настройки/a.txt', 'моё'); put(data, 'instances/r7/saves/Мир/level.dat', 'мир'); put(data, 'instances/r7/.osy-mod-history/history.json', '[]');
    const shown = await js(win, `${HELP}document.querySelectorAll('dialog[open]').forEach(d=>d.close());apply(await call('state'));state.versions=[];versionsAt=0;state.sel='r7';renderProfiles();await openProfileSettings('r7');$('#profileVersionChange').click();await until(()=>$('#vver').options.length>3);const off=$('#versionGo').disabled;$('#vver').value='1.21.4';$('#vver').onchange();$('#versionGo').click();await until(()=>$('#versionGo').textContent==='Сменить');return [off,$('#versionPlan').innerText]`);
    must(shown[0] && /Подойдут моды: 1/.test(shown[1]) && /их нет: .*Мод bbb.*Ручной/.test(shown[1]) && /помощники: Проект help/.test(shown[1]) && !/старее/.test(shown[1]), shown); must(names(data, 'instances/r7/mods') === 'aaa-1.jar,bbb-1.jar,ccc-1.jar.disabled,hand.jar,настройки', 'проверка что-то изменила');
  }],
  ['rescue_version', '', 400],
  ['_сменил', async ({ win, data }) => {
    const p = part('core').cfg.profiles.find(x => x.id === 'r7'), mods = 'instances/r7/mods', book = () => JSON.parse(read(data, mods + '/.osy-mods.json'));
    const said = await js(win, `${HELP}$('#toasts').replaceChildren();$('#versionGo').click();await until(()=>!$('#versionDlg').open);return [$('#profileSettingsDlg').open,$('#toasts').textContent,state.profiles.find(p=>p.id==='r7').name]`); must(said.join('|') === 'false|Теперь в сборке 1.21.4, Fabric|Minecraft 1.21.4', said);
    must(names(data, mods) === 'aaa-2.jar,bbb-1.jar.disabled,ccc-2.jar.disabled,hand.jar.disabled,help-1.jar,настройки', names(data, mods)); must(p.mc === '1.21.4' && p.loader === 'fabric' && !p.loaderId && read(data, mods + '/настройки/a.txt') === 'моё' && read(data, 'instances/r7/saves/Мир/level.dat') === 'мир' && !has(data, 'instances/r7/.osy-mod-history'), p);
    const b = book(); must(b['bbb-1.jar.disabled'].parked && !b['ccc-2.jar.disabled'].parked && b['aaa-2.jar'].mc === '1.21.4', b); must(!fs.readdirSync(path.join(data, 'instances/r7')).some(f => f.startsWith('.osy-')), 'остался мусор'); must(!(await call(win, 'profile:check', 'r7')).hasWarnings, 'проверка ругается');
    const plan = await call(win, 'version:plan', { id: 'r7', mc: '1.21.1', loader: 'fabric' }); must(plan.ready === 2 && plan.off.join() === 'Мод help', plan); must((await call(win, 'version:change', { id: 'r7', mc: '1.21.1', loader: 'fabric' })).on === 2, 'обратно'); must(names(data, mods) === 'aaa-1.jar,bbb-1.jar,ccc-1.jar.disabled,hand.jar.disabled,help-1.jar.disabled,настройки', names(data, mods));
  }],
  ['_вернул_версию', async ({ win, data }) => {
    const p = part('core').cfg.profiles.find(x => x.id === 'r7'); const list = await call(win, 'backup:list', 'r7'), old = list.find(b => b.mc === '1.21.4'); must(list.length === 2 && old, list); const r = await call(win, 'backup:restore', { id: 'r7', backupId: old.id }); must(r.moved && p.mc === '1.21.4' && p.name === 'Minecraft 1.21.4' && names(data, 'instances/r7/mods').startsWith('aaa-2.jar'), [r, p]);
    const v = await call(win, 'version:plan', { id: 'r7', mc: '1.21.4', loader: 'vanilla' }); must(v.off.join() === 'Мод aaa,Мод help' && !v.ready, v); must(/пока не поддерживает/.test((await call(win, 'version:change', { id: 'r7', mc: '1.20.1', loader: 'fabric' })).refused), 'нет загрузчика'); must(/уже стоит/.test((await call(win, 'version:plan', { id: 'r7', mc: '1.21.4', loader: 'fabric' })).refused), 'та же'); p.friend = 'x:y'; must(/сам друг/.test((await call(win, 'version:plan', { id: 'r7', mc: '1.21.1', loader: 'fabric' })).refused), 'друг'); delete p.friend;
    const was = names(data, 'instances/r7/mods'); down = true; const bad = await call(win, 'version:change', { id: 'r7', mc: '1.21.1', loader: 'fabric' }); down = false; must(bad.refused && p.mc === '1.21.4' && names(data, 'instances/r7/mods') === was, bad); back();
  }],
  ['_мало', async ({ win }) => { online(); win.setSize(820, 560); await wait(300); await js(win, `${HELP}$('#toasts').replaceChildren();document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('#language').value='en';$('#language').dispatchEvent(new Event('change',{bubbles:true}));await wait(200);await openProfileSettings('r7');$('#profileVersionChange').click();await until(()=>$('#vver').options.length>3);$('#vver').value='1.16.5';$('#vver').onchange();$('#versionGo').click();await until(()=>$('#versionPlan').childElementCount)`); back(); const left = await js(win, "return $('#versionDlg').innerText"); must(!/[а-яё]/i.test(left.replace(/Мод \w+|Ручной|Проект \w+/g, '')), left); }],
  ['rescue_small', '', 400],
  ['_язык', async ({ win }) => js(win, "$('#language').value='ru';$('#language').dispatchEvent(new Event('change',{bubbles:true}));document.querySelectorAll('dialog[open]').forEach(d=>d.close())")],
];
module.exports.kit = { must, js, wait, call, until, HELP, put, has, read, names, store, publish, online, back, build, install, json };
