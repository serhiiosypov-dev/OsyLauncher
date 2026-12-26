const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), { jar } = require('../jars');
const E = require('../stand').E, project = path.join(__dirname, '..', '..'), { part, notes, forget } = require('../stand');
const must = (ok, text) => { if (!ok) throw new Error(typeof text === 'string' ? text : JSON.stringify(text)); };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const call = (win, ch, arg) => js(win, `return api.invoke(${JSON.stringify(ch)},${JSON.stringify(arg)})`).catch(error => ({ refused: String(error.message).replace(/^.*?Error: /, '') }));
const until = async (f, ms = 9000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 100)); } };
const replace = (ch, fn) => { E.ipcMain.removeHandler(ch); E.ipcMain.handle(ch, fn); };

const store = {}, real = E.net.fetch; let asked = 0;
const folder = data => path.join(data, 'instances', 'z1', 'mods'), files = data => fs.readdirSync(folder(data)).filter(f => !f.startsWith('.osy-')).sort();
async function publish(data, { id, mod = id, n, needs = [], type = 'release' }) {
  const file = await jar(path.join(data, 'tmp', `${id}-${n}.jar`), { 'fabric.mod.json': { schemaVersion: 1, id: mod, name: mod, version: String(n) } }), body = fs.readFileSync(file);
  (store[id] ||= []).unshift({ id: `${id}v${n}`, project_id: id, version_number: String(n), version_type: type, date_published: `2026-01-0${n}T00:00:00Z`, game_versions: ['1.21.1'], loaders: ['fabric'], dependencies: needs.map(d => ({ dependency_type: 'required', ...d })), files: [{ primary: true, filename: `${id}-${n}.jar`, url: `https://cdn.modrinth.com/${id}/${n}`, hashes: { sha1: crypto.createHash('sha1').update(body).digest('hex') } }], body });
}
const all = () => Object.values(store).flat(), bare = v => ({ ...v, body: undefined }), json = value => new Response(JSON.stringify(value));
const modrinth = async (url, options) => {
  let m; if (!/modrinth\.com/.test(url)) return real.call(E.net, url, options);
  if ((m = /cdn\.modrinth\.com\/(\w+)\/(\d+)$/.exec(url))) return new Response(store[m[1]].find(v => v.version_number === m[2]).body);
  if ((m = /\/project\/(\w+)\/version/.exec(url))) return json((store[m[1]] || []).map(bare));
  if ((m = /\/version\/(\w+)$/.exec(url))) return json(bare(all().find(v => v.id === m[1])));
  asked++;
  if (/version_files\/update$/.test(url)) { const q = JSON.parse(options.body); return json(Object.fromEntries(q.hashes.flatMap(h => { const mine = all().find(x => x.files[0].hashes.sha1 === h), next = mine && store[mine.project_id].find(v => !q.version_types || q.version_types.includes(v.version_type)); return next ? [[h, bare(next)]] : []; }))); }
  if (/version_files$/.test(url)) return json(Object.fromEntries(JSON.parse(options.body).hashes.flatMap(h => { const v = all().find(x => x.files[0].hashes.sha1 === h); return v ? [[h, bare(v)]] : []; })));
  return json([]);
};
const clean = data => { fs.rmSync(folder(data), { recursive: true, force: true }); fs.rmSync(path.join(folder(data), '..', '.osy-mod-history'), { recursive: true, force: true }); fs.mkdirSync(folder(data), { recursive: true }); };
const history = data => { try { return JSON.parse(fs.readFileSync(path.join(folder(data), '..', '.osy-mod-history', 'history.json'), 'utf8')).map(h => h.file); } catch { return []; } };

const hold = file => new Promise(resolve => { const p = cp.spawn('powershell.exe', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${file.replace(/'/g, "''")}','Open','Read','ReadWrite');'ok';Start-Sleep 60`], { windowsHide: true }); p.stdout.once('data', () => resolve(p)); });
let game = null;
module.exports = [
  ['_мир', async ({ win, data, wait }) => {
    const { cfg } = part('core'), { watchLanWorld, stopLanWatch } = part('world'), log = path.join(data, 'logs', 'latest.log'), lan = () => js(win, 'return lan.join()');
    fs.mkdirSync(path.dirname(log), { recursive: true }); await js(win, "window.lan=[];api.on('world:lan',x=>lan.push(x.open))");
    fs.writeFileSync(log, 'MC 1.21.1, загрузчик vanilla\n[Server thread/INFO]: Published LAN server on port 50321\n'); await watchLanWorld(cfg.profiles[0]); must(await until(async () => await lan() === 'true'), 'мир не замечен');
    for (let i = 0; i < 3; i++) { fs.appendFileSync(log, '[Render thread/WARN]: обычная строка мода про текстуры и звуки\n'.repeat(9000)); await wait(3200); }
    must(await lan() === 'true', 'мир потерян: ' + await lan()); const info = await call(win, 'world:metadata', { pid: 'a1' }); must(info.port === 50321, info);
    fs.appendFileSync(log, '[Server thread/INFO]: Stopping singleplayer server\n'); must(await until(async () => await lan() === 'true,false'), 'закрытие не замечено'); await stopLanWatch('a1'); return `журнал ${(fs.statSync(log).size / 1048576).toFixed(1)} МБ`;
  }],
  ['_запуск', async ({ win }) => {
    const { live } = part('core'); live.launchInProgress = true; const out = []; for (const [ch, arg] of [['profile:del', { id: 'd4', deleteFiles: true }], ['profile:delete-files', 'd4'], ['profile:duplicate', 'd4'], ['backup:create', 'd4'], ['storage:clean']]) out.push((await call(win, ch, arg)).refused); live.launchInProgress = false;
    must(out.every(x => x === 'Подождите, пока игра запустится'), out);
  }],
  ['_перезапуск', async ({ win, data }) => {
    const { live, gameProcesses } = part('core'), { adoptGame } = part('launch'), file = path.join(data, 'running.json'), busy = () => js(win, 'return state.playing||""');
    game = cp.spawn('ping', ['-n', '60', '127.0.0.1'], { windowsHide: true, stdio: 'ignore' }); await new Promise(r => game.once('spawn', r));
    fs.writeFileSync(file, JSON.stringify({ pid: game.pid, id: 'a1', at: Date.now() - 3600000 })); must(!await adoptGame() && !gameProcesses.size && !fs.existsSync(file), 'чужой процесс принят за игру');
    fs.writeFileSync(file, JSON.stringify({ pid: game.pid, id: 'a1', at: Date.now() })); must(await adoptGame(), 'игра не узнана'); must(await until(async () => await busy() === 'a1'), 'окно не знает об игре');
    must((await call(win, 'profile:del', { id: 'a1', deleteFiles: true })).refused === 'Сначала закройте Minecraft', 'сборку можно удалить'); must(/уже запущен/.test((await call(win, 'game:launch', 'a1')).refused), 'вторая игра');
    await call(win, 'game:stop'); must(await until(async () => !gameProcesses.size && !await busy() && !live.activeGamePresence.playing, 8000), 'конец игры не замечен'); must(!fs.existsSync(file), 'запись осталась'); must(!await js(win, "return $('#crashDlg').open"), 'показан сбой');
  }],
  ['_мир_позже', async ({ win }) => {
    const { live } = part('core'); await js(win, "window.shared=[];osySocial.startWorldShare=async id=>{shared.push(id);osySocial.gamePresence={worldAvailable:true};return {omittedMods:0}};socialConnected=false"); live.win.webContents.send('world:lan', { pid: 'a1', open: true }); await new Promise(r => setTimeout(r, 200));
    const emit = "dispatchEvent(new CustomEvent('osy-social',{detail:{type:'status',status:{connected:true}}}));await new Promise(r=>setTimeout(r,200));return shared.join()"; must(await js(win, emit) === 'a1', 'мир не показан друзьям'); must(await js(win, emit) === 'a1', 'показан дважды'); live.win.webContents.send('world:lan', { pid: 'a1', open: false }); await js(win, 'osySocial.gamePresence={playing:false};socialConnected=false');
  }],
  ['_моды', async ({ win, data }) => {
    const { cfg, save } = part('core'); cfg.profiles.push({ id: 'z1', name: 'Проба', mc: '1.21.1', type: 'release', loader: 'fabric' }); save(); clean(data); E.net.fetch = modrinth;
    await publish(data, { id: 'helper', n: 1 }); await publish(data, { id: 'helper', n: 2 }); await publish(data, { id: 'main', n: 1, needs: [{ project_id: 'helper' }] }); await publish(data, { id: 'main', n: 2, needs: [{ project_id: 'helper', version_id: 'helperv2' }] });
    fs.writeFileSync(path.join(folder(data), 'helper-1.jar'), store.helper[1].body); await call(win, 'mods:install', { pid: 'z1', project: 'main' }); must(files(data).join() === 'helper-1.jar,main-2.jar', files(data));
    clean(data); await jar(path.join(folder(data), 'с другого сайта.jar'), { 'fabric.mod.json': { id: 'helper', version: '9' } }); await call(win, 'mods:install', { pid: 'z1', project: 'main' }); must(files(data).join() === 'main-2.jar,с другого сайта.jar', files(data));
    clean(data); fs.writeFileSync(path.join(folder(data), 'старый main.jar'), store.main[1].body); await call(win, 'mods:install', { pid: 'z1', project: 'main' }); must(files(data).join() === 'helper-2.jar,main-2.jar', files(data)); must(history(data).join() === 'старый main.jar', history(data));
    clean(data); await call(win, 'mods:install', { pid: 'z1', project: 'main' }); must(files(data).join() === 'helper-2.jar,main-2.jar', files(data));
  }],
  ['_выключенный', async ({ win, data }) => {
    clean(data); fs.writeFileSync(path.join(folder(data), 'main-1.jar.disabled'), store.main[1].body); fs.writeFileSync(path.join(folder(data), '.osy-mods.json'), JSON.stringify({ 'main-1.jar.disabled': { project: 'main', versionId: 'mainv1', version: '1' } }));
    const up = await call(win, 'mods:updates', 'z1'); must(up.length === 1, up); await call(win, 'mods:update', { pid: 'z1', project: 'main', versionId: 'mainv2' }); must(files(data).join() === 'main-2.jar.disabled', files(data)); must(!(await call(win, 'mods:updates', 'z1')).length, 'снова просит обновить');
    const [was] = await call(win, 'mods:history', { pid: 'z1', project: 'main' }); await call(win, 'mods:rollback', { pid: 'z1', historyId: was.id }); must(files(data).join() === 'main-1.jar.disabled', files(data)); E.net.fetch = real;
  }],
  ['_история', async ({ win, data }) => {
    E.net.fetch = modrinth; clean(data); const names = Array.from({ length: 12 }, (_, k) => 'pack' + k), up = async () => { const list = await call(win, 'mods:updates', 'z1'); for (const u of list) await call(win, 'mods:update', { pid: 'z1', project: u.project, versionId: u.versionId }); return list.length; };
    for (const id of names) { await publish(data, { id, n: 1 }); await call(win, 'mods:install', { pid: 'z1', project: id }); } for (const id of names) await publish(data, { id, n: 2 }); must(await up() === 12, 'обновлений'); must(history(data).length === 12, 'в истории ' + history(data).length);
    const back = async id => { const [was] = await call(win, 'mods:history', { pid: 'z1', project: id }); must(was, 'нет истории у ' + id); return call(win, 'mods:rollback', { pid: 'z1', historyId: was.id }); }; await back('pack0'); must(files(data).includes('pack0-1.jar') && !files(data).includes('pack0-2.jar'), files(data));
    must(await up() === 0 && files(data).includes('pack0-1.jar'), 'неудачная версия вернулась'); await publish(data, { id: 'pack0', n: 3 }); must((await call(win, 'mods:updates', 'z1')).map(u => u.versionId).join() === 'pack0v3', 'следующую не предложил'); await up(); must(files(data).includes('pack0-3.jar'), files(data));
    for (const n of [3, 4, 5, 6]) { await publish(data, { id: 'pack1', n }); await up(); } const mine = await call(win, 'mods:history', { pid: 'z1', project: 'pack1' }); must(mine.map(h => h.version).join() === '5,4,3', mine.map(h => h.version)); must(await (async () => { for (const id of names.slice(2)) if ((await call(win, 'mods:history', { pid: 'z1', project: id })).length !== 1) return false; return true; })(), 'чужая история пропала');
    const kept = fs.readdirSync(path.join(folder(data), '..', '.osy-mod-history')).filter(f => f.endsWith('.jar')).length; must(kept === history(data).length, 'файлов ' + kept + ', записей ' + history(data).length);
    const [newer] = await call(win, 'mods:history', { pid: 'z1', project: 'pack2' }); await call(win, 'mods:rollback', { pid: 'z1', historyId: newer.id }); const [again] = await call(win, 'mods:history', { pid: 'z1', project: 'pack2' }); must(again.version === '2', again); await call(win, 'mods:rollback', { pid: 'z1', historyId: again.id }); must(!JSON.parse(fs.readFileSync(path.join(folder(data), '.osy-mods.json'), 'utf8'))['pack2-2.jar'].skip, 'запрет остался');
    const list = await call(win, 'mods:history', { pid: 'z1', project: 'pack2' }); must(list.map(h => h.version).join() === '1', list.map(h => h.version));
    clean(data); E.net.fetch = real;
  }],
  ['_моды_под_игрой', async ({ win, data, wait }) => {
    E.net.fetch = modrinth; clean(data); fs.writeFileSync(path.join(folder(data), 'main-1.jar'), store.main[1].body); fs.writeFileSync(path.join(folder(data), 'helper-2.jar'), store.helper[0].body);
    fs.writeFileSync(path.join(folder(data), '.osy-mods.json'), JSON.stringify({ 'main-1.jar': { project: 'main', versionId: 'mainv1', version: '1' }, 'helper-2.jar': { project: 'helper', versionId: 'helperv2', version: '2' } }));
    const update = () => call(win, 'mods:update', { pid: 'z1', project: 'main', versionId: 'mainv2' }), held = await hold(path.join(folder(data), 'main-1.jar')), no = await update(); held.kill(); await wait(400);
    must(no.refused === 'Файл мода занят. Закройте Minecraft и повторите.', no); must(files(data).join() === 'helper-2.jar,main-1.jar', files(data)); must(!history(data).length, 'история без обновления');
    await update(); must(files(data).join() === 'helper-2.jar,main-2.jar', files(data)); must(history(data).join() === 'main-1.jar', history(data));
    const [was] = await call(win, 'mods:history', { pid: 'z1', project: 'main' }), again = await hold(path.join(folder(data), 'main-2.jar')), stay = await call(win, 'mods:rollback', { pid: 'z1', historyId: was.id }); again.kill(); await wait(400);
    must(/Файл мода занят/.test(stay.refused) && files(data).join() === 'helper-2.jar,main-2.jar', [stay, files(data)]);
    fs.writeFileSync(path.join(folder(data), 'main-1.jar'), store.main[1].body); const found = await call(win, 'profile:check', 'z1'); must(found.issues.some(i => /дважды/.test(i.key) && /main-1\.jar, main-2\.jar/.test(i.values.files)), found.issues); E.net.fetch = real;
  }],
  ['_настройки_заняты', async ({ win, data }) => {
    const { live } = part('core'), file = path.join(data, 'config.json'), disk = () => JSON.parse(fs.readFileSync(file, 'utf8')), held = await hold(file);
    const set = await call(win, 'config:set', { ram: 6 }); must(set.s?.ram === 6, set); must(disk().s.ram !== 6, 'файл не был занят');
    const run = await call(win, 'game:launch', 'a1'); must(!run?.refused, run); must(await until(() => live.activeGamePresence.playing), 'лаунчер не узнал об игре'); must(await until(() => js(win, "return state.playing==='a1'&&$('#bar').hidden")), 'окно не узнало об игре'); await call(win, 'game:stop'); must(await until(() => !live.activeGamePresence.playing), 'игра не закрылась');
    held.kill(); must(await until(() => disk().s.ram === 6 && disk().lastProfileId === 'a1', 5000), 'настройки не легли на диск'); must(JSON.parse(fs.readFileSync(path.join(data, 'config.backup.json'), 'utf8')).profiles.length > 1, 'нет копии'); await js(win, "document.querySelectorAll('dialog[open]').forEach(d=>d.close())");
  }],
  ['_много_модов', async ({ win, data }) => {
    E.net.fetch = modrinth; clean(data); const list = {};
    for (let i = 0; i < 100; i++) { const id = 'many' + i; await publish(data, { id, n: 1, type: i === 7 ? 'beta' : 'release' }); await publish(data, { id, n: 2, type: i === 7 || i === 8 ? 'beta' : 'release' }); fs.writeFileSync(path.join(folder(data), id + '-1.jar'), store[id][1].body); list[id + '-1.jar'] = { project: id, versionId: id + 'v1', version: '1' }; }
    fs.writeFileSync(path.join(folder(data), '.osy-mods.json'), JSON.stringify(list)); asked = 0; const up = await call(win, 'mods:updates', 'z1');
    must(up.length === 99 && !up.some(u => u.project === 'many8') && up.some(u => u.project === 'many7'), up.length); must(asked < 6, 'запросов: ' + asked);
    const was = global.fetch; global.fetch = E.net.fetch = async () => { throw new TypeError('fetch failed'); }; await js(win, "apply(await call('state'));openTab('mods');$('#mprof').value='z1';state.sel='z1';listInstalled()"); must(await until(() => js(win, "return $('#modsUpdateAll').textContent==='Проверить обновления ещё раз'&&!$('#modsUpdateAll').disabled")), 'кнопка: ' + await js(win, "return $('#modsUpdateAll').textContent")); global.fetch = was; E.net.fetch = real; clean(data);
  }],
  ['_сборка_рывками', async ({ win, data }) => {
    const sum = b => crypto.createHash('sha1').update(b).digest('hex'), bodies = { a: crypto.randomBytes(900000), b: crypto.randomBytes(700000), c: crypto.randomBytes(1000) }, log = []; let closed = true;
    const file = await jar(path.join(data, 'tmp', 'pack.zip'), { 'modrinth.index.json': { formatVersion: 1, game: 'minecraft', name: 'Рывками', dependencies: { minecraft: '1.21.1', 'fabric-loader': '0.16.0' }, files: Object.entries(bodies).map(([k, b]) => ({ path: `mods/${k}.jar`, hashes: { sha1: sum(b), sha512: crypto.createHash('sha512').update(b).digest('hex') }, downloads: [`https://cdn.modrinth.com/pack/${k}.jar`], fileSize: b.length })) } }), pack = file.replace('.zip', '.mrpack'); fs.renameSync(file, pack);
    E.net.fetch = async (url, options = {}) => {
      const k = /pack\/(\w)\.jar/.exec(url)?.[1]; if (!k) return json({}); const from = Number(/bytes=(\d+)/.exec(options.headers?.Range || '')?.[1] || 0); log.push(k + from);
      if (k === 'c' && closed) return new Response('нет', { status: 404 }); const rest = bodies[k].subarray(from), cut = k === 'b' && !from ? rest.subarray(0, 300000) : rest;
      return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(cut)); if (cut.length === rest.length) c.close(); else setTimeout(() => c.error(new Error('обрыв')), 50); } }), { status: from ? 206 : 200, headers: { 'content-length': String(rest.length) } });
    };
    E.dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [pack] }); const no = await call(win, 'profile:import'); must(/Не удалось скачать: c\.jar \(cdn\.modrinth\.com\)/.test(no.refused), no); must(log.includes('b300000'), 'не докачал: ' + log);
    closed = false; log.length = 0; const yes = await call(win, 'profile:import'); must(yes.profile?.mc === '1.21.1', yes); must(log.every(x => x[0] === 'c'), 'качал заново: ' + log);
    const mods = path.join(data, 'instances', yes.profile.id, 'mods'); must(Object.entries(bodies).every(([k, b]) => fs.readFileSync(path.join(mods, k + '.jar')).equals(b)), 'файлы не те'); E.net.fetch = real; await call(win, 'profile:del', { id: yes.profile.id, deleteFiles: true });
  }],
  ['guard_update_all', async ({ win }) => {
    const tried = []; replace('mods:updates', () => ['A', 'B', 'C', 'D'].map(x => ({ file: x + '.jar', project: x, versionId: x, version: '2' }))); replace('mods:update', (_, a) => { tried.push(a.project); if (a.project === 'B') throw new Error('Нет подходящей версии мода для этой сборки'); return a.project; });
    await js(win, "apply(await call('state'));openTab('mods');$('#mprof').value='z1';await $('#modsUpdateAll').onclick()"); must(tried.join('') === 'ABCD', tried); const text = await js(win, "return $('#toasts').textContent"); must(/Обновлено модов: 3, не вышло: 1\. B\.jar: Нет подходящей/.test(text), text);
  }, 300],
  ['guard_toast', async ({ win }) => {
    const text = await js(win, `document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('#toasts').replaceChildren();const seen=t=>{const el=[...document.querySelectorAll('.toast')].find(x=>x.textContent===t);if(!el)return'нет';const r=el.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return at?.closest('.toast')===el?'видно':'закрыто: '+(at?.id||at?.tagName)},pause=ms=>new Promise(r=>setTimeout(r,ms)),out=[];
      await openInstalled('b2');toast('Добавлено: 3');say('Файл мода занят. Закройте Minecraft и повторите.');await pause(500);out.push(seen('Добавлено: 3'),seen('Файл мода занят. Закройте Minecraft и повторите.'));const asked=askUser({text:'Точно?'});await pause(500);out.push(seen('Добавлено: 3'));window.osyShot=()=>{$('#askCancel').click();return asked};return out`);
    must(text.every(x => x === 'видно'), text);
  }, 100],
  ['_после_окна', async ({ win }) => { const r = await js(win, "await osyShot();await new Promise(r=>setTimeout(r,200));const one=$('#toasts').parentElement.id;$('#modsDlg').close();await new Promise(r=>setTimeout(r,200));return [one,$('#toasts').parentElement===document.body,!!$('.toast-say'),getComputedStyle($('#toasts')).display]"); must(JSON.stringify(r) === '["modsDlg",true,false,"grid"]', r); }],
  ['guard_versions', async ({ win, data }) => {
    E.net.fetch = async () => { throw new Error('net::ERR_INTERNET_DISCONNECTED'); }; const was = global.fetch; global.fetch = async () => { throw new TypeError('fetch failed'); };
    fs.rmSync(path.join(data, 'cache', 'versions.json'), { force: true }); await js(win, "openTab('play');state.versions=[];versionsAt=0;$('#new').click()"); must(await until(() => js(win, "return !$('#pretry').hidden")), 'нет кнопки «Повторить»');
    const r = await js(win, "return [$('#releaseDate').textContent,$('#pok').disabled]"); must(/не загрузился\. Сайт launchermeta\.mojang\.com не ответил\. /.test(r[0]) && r[1], r); global.fetch = was;
  }, 400],
  ['_версии_на_диске', async ({ win, data }) => {
    E.net.fetch = async () => json({ versions: [{ id: '26.2', type: 'release', releaseTime: '2026-06-01T00:00:00Z' }, { id: '26w01a', type: 'snapshot', releaseTime: '2026-01-01T00:00:00Z' }] }); await js(win, "$('#pretry').click()"); must(await until(() => js(win, "return $('#pver').value==='26.2'&&!$('#pok').disabled&&$('#pretry').hidden")), 'повтор не сработал: ' + await js(win, "return [$('#pver').value,$('#pok').disabled,$('#pretry').hidden,$('#releaseDate').textContent].join('|')"));
    must(fs.existsSync(path.join(data, 'cache', 'versions.json')), 'список не сохранён'); const was = global.fetch; E.net.fetch = async () => { throw new Error('net::ERR_INTERNET_DISCONNECTED'); }; global.fetch = async () => { throw new TypeError('fetch failed'); };
    await js(win, "$('#dlg').close();state.versions=[];versionsAt=0;$('#new').click()"); must(await until(() => js(win, "return $('#pver').options.length===1&&!$('#pok').disabled")), 'без сети список пуст'); await js(win, "$('#dlg').close()"); global.fetch = was;
  }],
  ['_лицензия', async ({ win, data }) => {
    const { cfg } = part('core'), VDIR = path.join(data, 'versions'), asked = () => notes('asked').length; forget('asked');
    const was = global.fetch, id = 'a'.repeat(32); global.fetch = async () => { throw new TypeError('fetch failed'); }; E.net.fetch = async () => { throw new Error('net::ERR_INTERNET_DISCONNECTED'); };
    const before = cfg.account; cfg.account = { type: 'ms', name: 'Licensed', uuid: id, refreshEncrypted: await part('account').lock('ключ') };
    fs.mkdirSync(path.join(VDIR, '1.21.1'), { recursive: true }); fs.writeFileSync(path.join(VDIR, '1.21.1', '1.21.1.json'), JSON.stringify({ id: '1.21.1', assetIndex: { id: '17' }, libraries: [] }));
    const r = await call(win, 'game:launch', 'a1'); must(!r?.refused, r?.refused); const a = global.lastLaunch.authorization; must(!asked() && a.uuid === id && a.name === 'Licensed', [asked(), a]); must(await until(() => js(win, "return /Microsoft не отвечает/.test($('#toasts').textContent)")), 'нет пояснения');
    must(await until(() => fs.existsSync(path.join(data, 'running.json'))), 'игра не записана'); await call(win, 'game:stop'); must(await until(() => !part('core').gameProcesses.size && !fs.existsSync(path.join(data, 'running.json'))), 'запись об игре осталась');
    E.net.fetch = async () => new Response('{"error":"invalid_grant"}', { status: 400 }); const no = await call(win, 'game:launch', 'a1'); must(asked() === 1 && /окно Microsoft закрыто/.test(no?.refused), [asked(), no]);
    global.fetch = was; E.net.fetch = real; cfg.account = before; await js(win, "document.querySelectorAll('dialog[open]').forEach(d=>d.close())");
  }],
  ['guard_crash', async ({ win, app, wait }) => {
    win.webContents.forcefullyCrashRenderer(); await wait(600); must(await until(async () => !win.webContents.isCrashed() && !win.webContents.isLoading() && await js(win, "return typeof state==='object'&&state.profiles.length>1").catch(() => false), 12000), 'окно не ожило');
    must(await until(() => js(win, "return /открылось заново/.test($('#toasts').textContent)")), 'нет пояснения'); const crash = path.join(app.getPath('userData'), 'crash.log'); must(/окно: /.test(fs.readFileSync(crash, 'utf8')), 'нет записи'); fs.rmSync(crash);
  }, 600],
];
