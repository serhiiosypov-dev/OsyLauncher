const fs = require('fs'), path = require('path'), cp = require('child_process'), net = require('net'), { jar } = require('../jars');
const E = require('../stand').E, project = path.join(__dirname, '..', '..'), { part, view } = require('../stand'), { start } = require('../launcher');
const must = (ok, text) => { if (!ok) throw new Error(typeof text === 'string' ? text : JSON.stringify(text)); };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const call = (win, ch, arg) => js(win, `return api.invoke(${JSON.stringify(ch)},${JSON.stringify(arg)})`).catch(error => ({ refused: String(error.message).replace(/^.*?Error: /, '') }));
const until = async (f, ms = 9000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 100)); } };
const real = E.net.fetch, json = value => new Response(JSON.stringify(value)), nope = () => new Response('', { status: 404 });
const nodeFetch = global.fetch; let asked = [];
const fake = answer => { asked = []; E.net.fetch = global.fetch = async (url, options) => { asked.push(String(url)); return await answer(String(url), options) || nope(); }; };
const back = () => { E.net.fetch = real; global.fetch = nodeFetch; };
const offline = () => { E.net.fetch = global.fetch = async () => { throw new TypeError('fetch failed'); }; };
const fabric = version => url => /\/profile\/json$/.test(url) ? json({ id: `fabric-loader-${version}-1.16.5`, inheritsFrom: '1.16.5', libraries: [] }) : /versions\/loader/.test(url) ? json([{ loader: { version, stable: true } }, { loader: { version: '0.1.0', stable: false } }]) : null;

module.exports = [
  ['_номера', async () => {
    const { compareVersions: cmp, loaderVersionOf: of } = part('loaders'), { atLeast } = part('modinfo');
    must(await cmp('0.9.1', '0.15') < 0 && await cmp('47.2.0', '47.2') === 0 && await cmp('21.1.77-beta', '21.1.8') > 0, 'сравнение');
    const names = (await Promise.all([['1.21.1', 'fabric', 'fabric-loader-0.17.3-1.21.1'], ['1.20.1', 'forge', '1.20.1-forge-47.4.0'], ['1.7.10', 'forge', '1.7.10-Forge10.13.4.1614-1.7.10'], ['1.8.9', 'forge', '1.8.9-forge1.8.9-11.15.1.2318-1.8.9'], ['1.21.1', 'neoforge', 'neoforge-21.1.77'], ['1.20.1', 'neoforge', '1.20.1-forge-47.1.106']].map(x => of(...x)))).join();
    must(names === '0.17.3,47.4.0,10.13.4.1614,11.15.1.2318,21.1.77,47.1.106', names);
    const need = (await Promise.all(['>=0.16.0', '~0.15', '[47.2,)', '*', '<0.18 >=0.14.1', '(,2]', ['>=0.17', '>=0.9'], undefined, '>0.15.0-'].map(x => atLeast(x)))).join(); must(need === '0.16.0,0.15,47.2,,0.14.1,,0.9,,0.15.0', need);
    const fix = (await Promise.all([['1.7.2', '10.12.2.1161'], ['1.6.4', '9.11.1.965'], ['1.6.4', '9.11.1.1345'], ['1.7.10', '10.13.4.1614'], ['1.5.2', '7.8.1.738'], ['1.12.2', '14.23.5.2768'], ['1.7.10', ''], ['1.6.2', '9.10.1.871'], ['1.6.3', '9.11.0.878']].map(x => part('loaders').needsJavaFix(...x)))).map(Number).join(''); must(fix === '110000000', fix);
  }, 50],
  ['_fabric', async ({ data }) => {
    const { installLoader, loaderNow } = part('loaders'), { cfg } = part('core'), p = cfg.profiles.find(x => x.id === 'd4'), other = { id: 'x', mc: '1.16.5', loader: 'fabric', launches: 3, loaderId: '' };
    fake(fabric('0.15.0')); await installLoader(p, 'java'); must(await loaderNow(p) === '0.15.0' && p.loaderId === 'fabric-loader-0.15.0-1.16.5', p); other.loaderId = p.loaderId;
    fake(fabric('0.17.3')); await installLoader(p, 'java'); must(await loaderNow(p) === '0.15.0' && !asked.some(url => /fabric/.test(url)), 'спросил снова в тот же день');
    p.loaderAt = Date.now() - 2 * 864e5; offline(); must(await installLoader(p, 'java') === 'fabric-loader-0.15.0-1.16.5', 'без связи');
    p.loaderAt = 0; fake(fabric('0.17.3')); await installLoader(p, 'java'); must(await loaderNow(p) === '0.17.3', await loaderNow(p));
    must(await loaderNow(other) === '0.15.0', 'соседняя сборка'); const fresh = { id: 'y', mc: '1.16.5', loader: 'fabric' }; await installLoader(fresh, 'java'); must(await loaderNow(fresh) === '0.17.3', 'новая сборка');
    p.loaderAt = 0; fake(fabric('0.16.0')); await installLoader(p, 'java'); must(await loaderNow(p) === '0.17.3', 'откатился'); must(fs.existsSync(path.join(data, 'versions', 'fabric-loader-0.17.3-1.16.5')), 'файл'); back();
  }, 50],
  ['loader_button', async ({ win }) => {
    const { cfg, save } = part('core'), p = cfg.profiles.find(x => x.id === 'd4'); p.loaderVersion = '0.17.3'; save(); fake(fabric('0.18.1'));
    await part('loaders').installLoader(p, 'java'); must(await part('loaders').loaderNow(p) === '0.17.3', 'сменилась сама');
    await js(win, "apply(await call('state'));await openProfileSettings('d4')"); const was = await js(win, "return [$('#profileLoaderRow').hidden,$('#profileLoaderNow').textContent,$('#profileLoaderUpdate').hidden]"); must(was.join() === 'false,Fabric 0.17.3,false', was);
    await js(win, "await $('#profileLoaderUpdate').onclick({currentTarget:$('#profileLoaderUpdate')})"); back(); const now = await js(win, "return [$('#profileLoaderNow').textContent,$('#toasts').textContent,$('#profileLoaderUpdate').disabled]"); must(now[0] === 'Fabric 0.18.1' && /Загрузчик обновлён: Fabric 0\.18\.1/.test(now[1]) && !now[2], now); must(p.loaderVersion === '0.18.1', p.loaderVersion);
  }, 300],
  ['_ваниль', async ({ win }) => { await js(win, "$('#profileSettingsDlg').close();await openProfileSettings('a1')"); must(await js(win, "const h=$('#profileLoaderRow').offsetHeight;$('#profileSettingsDlg').close();return h") === 0, 'строка загрузчика у Vanilla'); }, 50],
  ['_старый_forge', async ({ data }) => {
    const { installLoader, loaderNow } = part('loaders'), { cfg } = part('core'), full = '1.8.9-11.15.1.2318-1.8.9', p = { id: 'old', mc: '1.8.9', loader: 'forge' };
    const profile = { install: { path: `net.minecraftforge:forge:${full}`, filePath: 'universal.jar', target: 'x', minecraft: '1.8.9' }, versionInfo: { id: `1.8.9-forge${full}`, mainClass: 'net.minecraft.launchwrapper.Launch', minecraftArguments: '--username ${auth_player_name}', libraries: [{ name: `net.minecraftforge:forge:${full}`, url: 'http://files.minecraftforge.net/maven/' }, { name: 'net.minecraft:launchwrapper:1.12' }, { name: 'a.b:scala:2.11', url: 'http://files.minecraftforge.net/maven/', clientreq: true }, { name: 'only.server:x:1', clientreq: false }, { name: 'org.lwjgl:lwjgl-platform:2.9.4', natives: { windows: 'natives-windows' } }] } };
    const body = fs.readFileSync(await jar(path.join(data, 'tmp', 'forge-installer.jar'), { 'install_profile.json': profile, 'universal.jar': 'сам Forge' }));
    fake(url => /promotions_slim/.test(url) ? json({ promos: { '1.8.9-latest': '11.15.1.2318' } }) : /maven-metadata\.json/.test(url) ? json({ '1.8.9': ['1.8.9-11.15.1.1', full] }) : url.endsWith(`/${full}/forge-${full}-installer.jar`) ? new Response(body) : /libraries\.minecraft\.net\/net\/minecraft\/launchwrapper\/1\.12\/launchwrapper-1\.12\.jar|maven\.minecraftforge\.net\/a\/b\/scala/.test(url) ? new Response('библиотека') : null);
    const id = await installLoader(p, 'java-которой-нет'); back(); must(id === `1.8.9-forge${full}` && await loaderNow(p) === '11.15.1.2318', [id, await loaderNow(p)]);
    const made = JSON.parse(fs.readFileSync(path.join(data, 'versions', id, id + '.json'), 'utf8')); must(made.inheritsFrom === '1.8.9' && made.libraries.map(l => l.name.split(':')[1]).join() === 'forge,launchwrapper,scala', made.libraries);
    must(fs.readFileSync(path.join(data, 'libraries', made.osyFile), 'utf8') === 'сам Forge' && made.libraries.every(l => fs.existsSync(path.join(data, 'libraries', l.downloads.artifact.path))), 'файлы на месте');
    fs.rmSync(path.join(data, 'libraries', made.osyFile)); offline(); must(await installLoader(p, 'java').then(() => false, () => true), 'запустился бы без Forge'); back(); delete cfg.loaders[`forge-1.8.9`];
  }, 50],
  ['_новый_forge', async ({ data }) => {
    const { installLoader } = part('loaders'), sha = text => require('crypto').createHash('sha1').update(text).digest('hex'), at = (...way) => path.join(data, ...way), put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
    const id = '1.19.2-forge-43.2.0', own = 'net/minecraftforge/forge/1.19.2-43.2.0/forge-1.19.2-43.2.0-client.jar', lib = (name, url = `https://maven.minecraftforge.net/n/${name}.jar`) => ({ name, downloads: { artifact: { path: `n/${name}.jar`, url, sha1: sha(name), size: 9 } } });
    const body = fs.readFileSync(await jar(at('tmp', 'new-forge.jar'), { 'install_profile.json': { spec: 1, version: id, json: '/version.json', minecraft: '1.19.2', data: { PATCHED: { client: '[net.minecraftforge:forge:1.19.2-43.2.0:client]' } }, libraries: [lib('tool'), lib('inner', ''), lib('gone')] }, 'version.json': { id, inheritsFrom: '1.19.2', libraries: [lib('loader')] } }));
    put(at('versions', '1.19.2', '1.19.2.json'), JSON.stringify({ id: '1.19.2', assetIndex: {}, downloads: { client: { url: 'https://piston-data.mojang.com/client.jar', sha1: sha('client'), size: 6 } } })); put(at('libraries', 'n', 'tool.jar'), 'испорчен');
    const site = url => /43\.2\.0-installer\.jar$/.test(url) ? new Response(body) : /promotions_slim/.test(url) ? json({ promos: { '1.19.2-latest': '43.9.9', '1.19.2-recommended': '43.2.0' } }) : /\/(tool|loader|client)\.jar$/.test(url) ? new Response(/(\w+)\.jar$/.exec(url)[1]) : null, tried = p => installLoader(p, path.join(data, 'нет-такой-java.exe')).then(x => x, error => error.message);
    fake(site); let r = await tried({ id: 'n', mc: '1.19.2', loader: 'forge' }); must(/^Установщик forge не справился/.test(r), r);
    const got = [at('libraries', 'n', 'tool.jar'), at('libraries', 'n', 'loader.jar'), at('versions', '1.19.2', '1.19.2.jar')].map(file => fs.existsSync(file) && fs.readFileSync(file, 'utf8')).join(); must(got === 'tool,loader,client', got); must(asked.some(url => /gone\.jar/.test(url)) && !asked.some(url => /inner/.test(url)), asked);
    put(at('versions', id, id + '.json'), JSON.stringify({ id, inheritsFrom: '1.19.2', osyFiles: [own], libraries: [] })); put(at('libraries', own), 'собран здесь'); const p = { id: 'n', mc: '1.19.2', loader: 'forge', loaderId: id, launches: 1 };
    offline(); must(await tried(p) === id, 'целый Forge не узнан'); fs.rmSync(at('libraries', own)); fake(site); r = await tried(p); back(); must(/не справился/.test(r) && asked.some(url => /43\.2\.0-installer/.test(url)) && !asked.some(url => /promotions/.test(url)), [r, asked]);
  }, 50],
  ['_адреса', async ({ win }) => {
    const { installLoader } = part('loaders'), tried = async p => { await installLoader({ id: 'q', ...p }, 'java').catch(error => asked.push(error.message)); return asked.join('\n'); };
    fake(url => /net\/neoforged\/forge$/.test(url) ? json({ versions: ['1.20.1-47.1.99', '1.20.1-47.1.106', '1.20.1-47.1.7', '47.1.82'] }) : null); let out = await tried({ mc: '1.20.1', loader: 'neoforge' }); must(/neoforged\/forge\/1\.20\.1-47\.1\.106\/forge-1\.20\.1-47\.1\.106-installer\.jar/.test(out), out);
    fake(url => /promotions_slim/.test(url) ? json({ promos: { '1.4.7-latest': '6.6.2.534' } }) : null); out = await tried({ mc: '1.4.7', loader: 'forge' }); must(/^Forge для Minecraft 1\.4\.7 больше не скачать: .+ Выберите 1\.6 или новее\.$/.test(out), out); back();
    const count = (await call(win, 'state')).profiles.length, no = await call(win, 'profile:add', { name: 'x', mc: '1.5.2', type: 'release', loader: 'forge' }); must(/Выберите 1\.6/.test(no.refused) && (await call(win, 'state')).profiles.length === count, no);
    const said = await js(win, `const was=$('#language').value,out=[];for(const l of ['en','uk']){$('#language').value=l;$('#language').dispatchEvent(new Event('change'));out.push(window.osyTranslateRuntime(${JSON.stringify(no.refused)}))}$('#language').value=was;$('#language').dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,400));return out`); must(/1\.5\.2 can no longer/.test(said[0]) && /1\.5\.2 більше не/.test(said[1]), said);
  }, 50],
  ['loader_need', async ({ win, data }) => {
    const { cfg, save } = part('core'), p = cfg.profiles.find(x => x.id === 'b2'), id = '1.20.1-forge-47.1.0', d4 = cfg.profiles.find(x => x.id === 'd4'); fs.mkdirSync(path.join(data, 'versions', id), { recursive: true }); fs.writeFileSync(path.join(data, 'versions', id, id + '.json'), JSON.stringify({ id, inheritsFrom: '1.20.1' })); p.loaderId = id; save();
    await jar(path.join(data, 'instances', 'b2', 'mods', 'need.jar'), { 'META-INF/mods.toml': '[[mods]]\nmodId="need"\ndisplayName="Need"\nversion="1"\n[[dependencies.need]]\nmodId="forge"\nmandatory=true\nversionRange="[47.2,)"\n' });
    const r = await call(win, 'profile:check', 'b2'); must(r.oldLoader && r.issues.some(i => /нужен/.test(i.key) && i.values.need === '47.2' && i.values.now === '47.1.0'), r);
    await js(win, "apply(await call('state'));await preflightProfile('b2')"); const seen = await js(win, "return [$('#preflightDlg').open,$('#preflightLoader').hidden,$('#preflightList').textContent]"); must(seen[0] && !seen[1] && /need\.jar нужен Forge 47\.2 или новее, а в сборке 47\.1\.0/.test(seen[2]), seen);
    delete d4.loaderVersion; d4.loaderId = 'fabric-loader-0.15.0-1.16.5'; d4.loaderAt = Date.now(); await jar(path.join(data, 'instances', 'd4', 'mods', 'needf.jar'), { 'fabric.mod.json': { schemaVersion: 1, id: 'needf', version: '1', depends: { fabricloader: '>=0.17.0' } } });
    const f = await call(win, 'profile:check', 'd4'); must(!f.oldLoader && !d4.loaderAt, [f.issues, d4.loaderAt]);
  }, 400],
  ['_после_проверки', async ({ win, data }) => { await js(win, "$('#preflightDlg').close()"); for (const f of ['b2/mods/need.jar', 'd4/mods/needf.jar']) fs.rmSync(path.join(data, 'instances', f)); }, 50],
  ['_новая_версия', async () => {
    const { versionInfo, javaNeededFor } = part('java'); let out = false; const list = () => json({ versions: [{ id: '1.21.1', url: 'https://x/1.json' }, ...(out ? [{ id: '27.1', url: 'https://x/27.json' }] : [])] });
    fake(url => /version_manifest/.test(url) ? list() : /27\.json/.test(url) ? json({ javaVersion: { majorVersion: 26 } }) : null);
    must(!await versionInfo('27.1') && await javaNeededFor('27.1') === 25, 'ещё не вышла'); out = true; must((await versionInfo('27.1'))?.id === '27.1', 'не нашлась'); must(await javaNeededFor('27.1') === 26, 'догадка о Java запомнилась');
    offline(); must((await versionInfo('27.1'))?.id === '27.1' && !await versionInfo('99'), 'без связи список пропал'); back();
  }, 50],
  ['_серверы', async ({ win }) => {
    const { parseServerAddress: parse } = part('servers'), ru = await parse('Майнкрафт.рф:25570'); must(ru.host === 'xn--80aa0aehiwrr.xn--p1ai' && ru.shown === 'майнкрафт.рф' && ru.port === 25570, ru); must((await parse('mc.hypixel.net')).host === 'mc.hypixel.net' && (await parse('[::1]:5')).host === '::1', 'обычные');
    for (const bad of ['a_b.com', '-x.ru', 'два слова.рф', 'a..b', '']) { let ok = false; try { await parse(bad); } catch { ok = true; } must(ok, 'принят адрес ' + bad); }
    const mute = net.createServer(s => { s.on('error', () => {}); s.once('data', () => s.end()); }); await new Promise(r => mute.listen(0, '127.0.0.1', r));
    const added = await call(win, 'servers:add', { name: '', address: `127.0.0.1:${mute.address().port}` }), t = Date.now(), pong = await Promise.race([call(win, 'servers:ping', added.servers.at(-1).id), new Promise(r => setTimeout(r, 4000, 'завис'))]); mute.close(); must(pong.online === false && Date.now() - t < 3000, pong);
    const named = await call(win, 'servers:add', { name: '', address: 'Майнкрафт.рф' }); must(named.servers.at(-1).address === 'майнкрафт.рф' && named.servers.at(-1).name === 'майнкрафт.рф', named.servers); for (const s of named.servers) await call(win, 'servers:remove', s.id);
  }, 50],
  ['_копии', async ({ win, data }) => {
    fs.writeFileSync(path.join(data, 'instances', 'd4', 'метка.txt'), 'моя'); const mine = (await call(win, 'backup:create', 'd4')).id; for (let i = 0; i < 5; i++) { fs.writeFileSync(path.join(data, 'instances', 'd4', 'метка.txt'), String(i)); must((await call(win, 'backup:restore', { id: 'd4', backupId: mine })).restored, 'не восстановилась'); }
    const list = await call(win, 'backup:list', 'd4'), own = list.filter(b => b.automatic); must(list.length === 3 && own.length === 2 && list.some(b => b.id === mine && !b.automatic), list); must(fs.readFileSync(path.join(data, 'instances', 'd4', 'метка.txt'), 'utf8') === 'моя', 'содержимое');
    must((await call(win, 'backup:restore', { id: 'd4', backupId: own[1].id })).restored, 'старая копия'); must((await call(win, 'backup:list', 'd4')).some(b => b.id === own[1].id), 'копия, из которой восстановили, пропала');
  }, 50],
  ['_шейдеры', async ({ win, data }) => {
    const shaders = path.join(data, 'instances', 'd4', 'shaderpacks'); fs.mkdirSync(shaders, { recursive: true }); fs.writeFileSync(path.join(shaders, 'S.zip'), 'x');
    fake(url => /project\/iris\/version/.test(url) ? json([{ id: 'i' }]) : json([])); const lacks = async () => (await call(win, 'profile:check', 'd4')).issues.some(i => /шейдеры/.test(i.key));
    must((await call(win, 'shader:helper', 'd4'))?.title === 'Iris' && await lacks(), 'не подсказал'); must((await call(win, 'shader:helper', 'a1')).project === '', 'Vanilla');
    await js(win, "document.querySelectorAll('#toasts>*').forEach(t=>t.remove());await offerShaderMod('d4')"); must(/нужен мод Iris.*Установить/s.test(await js(win, "return $('#toasts').textContent")), 'подсказка');
    await jar(path.join(data, 'instances', 'd4', 'mods', 'renderer.jar'), { 'fabric.mod.json': { schemaVersion: 1, id: 'iris', version: '1' } }); must(await call(win, 'shader:helper', 'd4') === null && !await lacks(), 'Iris не узнан'); back();
  }, 50],
  ['_обновить_все', async ({ win, data }) => {
    let running = 0, most = 0, calls = 0; const swap = (ch, fn) => { E.ipcMain.removeHandler(ch); E.ipcMain.handle(ch, fn); }, mods = path.join(data, 'instances', 'd4', 'mods');
    swap('mods:updates', () => [1, 2, 3, 4].map(n => ({ file: `m${n}.jar`, project: 'p' + n, versionId: 'v', version: '2' }))); swap('mods:update', async (_, { project: name }) => { calls++; most = Math.max(most, ++running); await new Promise(r => setTimeout(r, 900)); fs.writeFileSync(path.join(mods, name + '.jar'), 'x'); running--; return name; });
    await js(win, "apply(await call('state'));openTab('mods');$('#mprof').value='d4';await listInstalled();window.said=[];window.eye=new MutationObserver(()=>said.push($('#modsUpdateAll').textContent+($('#modsUpdateAll').disabled?'':'!')));eye.observe($('#modsUpdateAll'),{childList:true,characterData:true,subtree:true,attributes:true})");
    await js(win, "const one=$('#modsUpdateAll').onclick();setTimeout(()=>{$('#modsUpdateAll').disabled=false;$('#modsUpdateAll').onclick();listInstalled()},700);await one;eye.disconnect()"); const said = await js(win, 'return said'), middle = said.slice(0, said.findLastIndex(x => /^Обновлено/.test(x)) + 1);
    must(calls === 4 && most === 1, { calls, most }); must(!middle.some(x => /Проверяю|Обновить все/.test(x) && !/Обновить все \(4\)/.test(x)), said);
  }, 50],
  ['scale_small', async ({ win }) => {
    const size = win.getBounds(); await js(win, "openTab('play');saveTheme({scale:120});applyScale()"); await win.setBounds({ width: 820, height: 560 }); must(await until(() => win.webContents.getZoomFactor() < 1.02), 'масштаб ' + win.webContents.getZoomFactor());
    const fits = () => js(win, "await new Promise(r=>setTimeout(r,250));const a=$('#playbtn').getBoundingClientRect(),w=document.documentElement;return [Math.round(a.right),innerWidth,w.scrollWidth]"); let r = await fits(); must(r[0] <= r[1] && r[2] <= r[1], r); must(await js(win, "return !$('#themeScaleHint').hidden&&/100%/.test($('#themeScaleHint').textContent)"), 'подсказка');
    await win.setBounds({ width: 1300, height: 860 }); must(await until(() => Math.abs(win.webContents.getZoomFactor() - 1.2) < .01), 'не вырос ' + win.webContents.getZoomFactor()); r = await fits(); must(r[0] <= r[1] && await js(win, "return $('#themeScaleHint').hidden"), r); await js(win, "saveTheme({scale:100});applyScale()"); await win.setBounds(size);
  }, 300],
  ['_язык', async ({ win }) => {
    const pick = lang => js(win, `$('#language').value='${lang}';$('#language').dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,500));return $('#ramHint').textContent+$('#ramv').textContent`); must(/This computer|GB/.test(await pick('en')) && !/[а-яё]/i.test(await pick('en')), 'английский'); must(/ГБ/.test(await pick('ru')), 'русский');
  }, 50],
  ['_колокольчик', async ({ win }) => {
    const r = await js(win, `const was=newsList,seen=newsSeen,none=localStorage.getItem('osy-news-seen'),day=new Date(Date.now()+864e5).toISOString().slice(0,10);newsSeen=new Set();localStorage.removeItem('osy-news-seen');localStorage.removeItem('osy-news-since');newsList=[{id:'n1',date:'2026-01-01',title:{ru:'a'},text:{ru:'b'}},{id:'n2',date:day,title:{ru:'c'},text:{ru:'d'}}];const old=bellUnreadNews();state.onboardingComplete=false;state.onboardingShown=false;startOnboarding();$('#onboardingDlg').close();state.onboardingComplete=true;const fresh=bellUnreadNews();newsList=was;newsSeen=seen;localStorage.removeItem('osy-news-since');if(none)localStorage.setItem('osy-news-seen',none);return [old,fresh]`); must(r.join() === '2,1', r);
  }, 50],
  ['_второй_пользователь', async ({ data }) => {
    const box = path.join(data, 'tmp', 'two'), shared = path.join(box, '.osylauncher'), config = path.join(shared, 'config.json'), ud = path.join(box, 'Юзер', 'osylauncher'), who = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`; fs.rmSync(box, { recursive: true, force: true }); fs.mkdirSync(shared, { recursive: true }); fs.writeFileSync(config, '{"account":{"type":"offline","name":"Первый"}}');
    fs.mkdirSync(path.join(box, 'Юзер'), { recursive: true }); const run = async () => { const l = await start({ name: 'two', fresh: false, args: ['--osy-hidden'], env: { APPDATA: path.join(box, 'Юзер'), ProgramData: box } }); try { const r = await l.page.run("osy.invoke('stand:look')"); return { root: r.root, name: r.config.account?.name || '', notice: r.notice || await l.page.run("$('#toasts').textContent") }; } finally { await l.stop(); } };
    let r = await run(); must(r.root === shared && r.name === 'Первый' && !fs.existsSync(path.join(ud, 'data.ini')), r); fs.chmodSync(config, 0o444); r = await run(); must(r.root === shared, 'пометка «только чтение» принята за чужой файл');
    const rights = (...args) => cp.execFileSync('icacls', args, { windowsHide: true, stdio: 'ignore' }); rights(config, '/deny', `${who}:(WD,AD,WEA,WA)`);
    try {
      r = await run(); must(r.root === shared && r.name === 'Первый', 'своя папка принята за чужую'); rights(config, '/remove:d', who); rights(config, '/deny', `${who}:(WD,AD,WEA,WA,DE)`); rights(shared, '/deny', `${who}:(DC)`);
      const text = fs.readFileSync(config, 'utf8'); r = await run(); must(/\.osylauncher-[0-9a-f]{8}$/.test(r.root) && r.name === '' && /своя папка/.test(r.notice), r); must(fs.readFileSync(path.join(ud, 'data.ini'), 'utf8') === `[data]\r\nfolder=${r.root}\r\n`, 'запись для удаления'); must(fs.readFileSync(config, 'utf8') === text, 'чужой файл изменён');
      const again = await run(); must(again.root === r.root && !again.notice, again);
    } finally { rights(shared, '/remove:d', who); rights(config, '/remove:d', who); for (const name of fs.readdirSync(shared)) fs.chmodSync(path.join(shared, name), 0o666); }
  }, 50],
  ['_падение_на_весь_экран', async ({ win }) => {
    win.setFullScreen(true); must(await until(() => win.isFullScreen()), 'не развернулось'); const loaded = new Promise(r => win.webContents.once('did-finish-load', r)); win.webContents.forcefullyCrashRenderer(); await loaded; must(await until(() => !win.isFullScreen()), 'осталось на весь экран');
    const crash = path.join(E.app.getPath('userData'), 'crash.log'), text = fs.readFileSync(crash, 'utf8').trim(); must(/окно: \d+$/.test(text) && !text.includes('\n'), text); fs.rmSync(crash);
  }, 1500],
];
