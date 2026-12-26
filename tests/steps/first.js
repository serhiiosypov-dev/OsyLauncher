const fs = require('fs'), path = require('path'), crypto = require('crypto');
const E = require('../stand').E, project = path.join(__dirname, '..', '..'), part = require('../stand').part;
const { must, js, wait, call, until, HELP, put, has, read, names, store, online, back, build } = require('./rescue').kit, { jar } = require('../jars');
const CLEAN = "document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('#toasts').replaceChildren();", MIN = 60000, lang = l => `$('#language').value='${l}';$('#language').dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,250));`;
const paint = (file, color) => { const b = Buffer.alloc(32 * 32 * 4); for (let i = 0; i < 1024; i++) b.set(color, i * 4); fs.writeFileSync(file, E.nativeImage.createFromBitmap(b, { width: 32, height: 32 }).toPNG()); return file; };

module.exports = [
  ['_ждём_связи', async ({ win }) => {
    const r = await js(win, `${HELP}window.wasConnect=osySocial.connect;let no;osySocial.connect=()=>new Promise((ok,bad)=>{no=bad});socialConnected=false;const text=()=>$('#flist').innerText.replace(/\\s+/g,' ').trim();document.querySelector('nav [data-tab=friends]').click();await until(()=>text());const a=text();window.giveUp=()=>no(new Error('Нет связи с серверами друзей. Проверьте интернет.'));return a`); must(/^Подключаюсь… Список друзей появится/.test(r), r);
  }],
  ['first_friends', '', 300],
  ['_не_вышло', async ({ win }) => {
    const r = await js(win, `${HELP}const text=()=>$('#flist').innerText.replace(/\\s+/g,' ').trim();giveUp();await until(()=>/Нет связи/.test(text()));const a=text();document.querySelector('[data-social-retry]').click();await until(()=>/Подключаюсь/.test(text()));const b=text();giveUp();await wait(50);osySocial.connect=wasConnect;return [a,b]`); must(/^Нет связи с сервером друзей .*Повторить$/.test(r[0]) && /^Подключаюсь…/.test(r[1]), r);
  }],

  ['_обложка', async ({ win, data }) => {
    const was = E.dialog.showOpenDialog, pick = file => { E.dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }); }, folder = path.join(data, 'profile-covers');
    const seen = () => js(win, "const i=new Image();i.crossOrigin='anonymous';i.src=document.querySelector('#profiles .on .slot img').src;await i.decode();const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(i,0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3).join()"), put2 = () => js(win, "document.querySelector('nav [data-tab=play]').click();state.sel='a1';apply(await call('profile:cover:set','a1'))");
    try {
      pick(paint(path.join(data, 'красная.png'), [0, 0, 255, 255])); await put2(); const one = await seen(); pick(paint(path.join(data, 'синяя.png'), [255, 0, 0, 255])); await wait(20); await put2(); const two = await seen(); must(one === '255,0,0' && two === '0,0,255', [one, two]); must(fs.readdirSync(folder).length === 1, 'прежняя осталась: ' + fs.readdirSync(folder));
      await js(win, "apply(await call('profile:cover:clear','a1'))"); must(!fs.readdirSync(folder).length, 'не убрана');
    } finally { E.dialog.showOpenDialog = was; }
  }],

  ['_вопросы', async ({ win }) => {
    const r = await js(win, `${HELP}${CLEAN}const seen=[];askUser({title:'Первый'}).then(x=>seen.push('1:'+x));await wait(60);askUser({title:'Второй'}).then(x=>seen.push('2:'+x));await wait(120);const a=seen.join();$('#askOk').click();await wait(80);const b=seen.join();askUser({title:'Имя',value:'А'}).then(x=>seen.push('3:'+x));askUser({title:'Список',pick:[['x','Икс'],['y','Игрек']]}).then(x=>seen.push('4:'+x));await wait(60);$('#askPick').value='y';$('#askOk').click();await wait(80);const c=seen.join();askUser({title:'Отказ'}).then(x=>seen.push('5:'+x));$('#askCancel').click();await wait(80);return [a,b,c,seen.join(),$('#askDlg').open]`);
    must(JSON.stringify(r) === '["1:false","1:false,2:true","1:false,2:true,3:null,4:y","1:false,2:true,3:null,4:y,5:false",false]', r);
  }],

  ['_копия', async ({ win }) => {
    const out = []; for (const l of ['en', 'uk', 'ru']) out.push(await js(win, `${lang(l)}const r=await call('profile:duplicate','d4');apply(r.state);return state.profiles.find(p=>p.id===r.profileId).name`)); must(out.join() === 'Хардкор (copy),Хардкор (копія),Хардкор (копия)', out);
  }],

  ['_первый_запуск', async ({ data }) => {
    const { firstOptions, langFor } = part('firstrun'), sum = text => crypto.createHash('sha1').update(text).digest('hex'), home = id => path.join(data, 'first', id), file = id => `first/${id}/options.txt`, fresh = await jar(path.join(data, 'first/new.jar'), { 'version.json': { id: '26.4.1', world_version: 4990 } }), old = await jar(path.join(data, 'first/old.jar'), { 'a.class': 'x' });
    const go = (id, releaseTime, from = fresh) => firstOptions({ home: home(id), jar: from, releaseTime });
    must(await go('new', '2026-12-01T00:00:00Z') && read(data, file('new')) === 'version:4990\nonboardAccessibility:false\nlang:ru_ru\n', read(data, file('new')));
    must(await go('lost', '2026-12-01T00:00:00Z', path.join(data, 'нет.jar')) && read(data, file('lost')) === 'onboardAccessibility:false\nlang:ru_ru\n', read(data, file('lost')));
    must(await go('forge', '2014-05-14T00:00:00Z', old) && read(data, file('forge')) === 'lang:ru_RU\n', read(data, file('forge'))); must(!await go('beta', '2011-07-08T00:00:00Z', old) && !has(data, file('beta')), 'бета'); must((await Promise.all([langFor('2016-06-23', 'uk'), langFor('2016-11-14', 'uk'), langFor('2024-01-01', 'en'), langFor(undefined)])).join() === 'uk_UA,uk_ua,en_us,', 'язык');
    put(data, file('mine'), 'version:4000\nlang:en_us\nfov:1.0\n'); must(!await go('mine', '2026-12-01T00:00:00Z') && read(data, file('mine')) === 'version:4000\nlang:en_us\nfov:1.0\n', 'тронул чужие');
    const authors = 'version:4000\r\nlang:zh_cn\r\nfov:0.4\r\nkey_key.jump:key.keyboard.space\r\n'; for (const [id, now] of [['pack', authors], ['packmine', authors + 'x:1\n']]) { put(data, file(id), now); put(data, `first/${id}/.osy-pack.json`, JSON.stringify({ files: { 'options.txt': sum(authors) } })); }
    must(await go('pack', '2026-12-01T00:00:00Z') && read(data, file('pack')) === 'version:4000\nlang:ru_ru\nfov:0.4\nkey_key.jump:key.keyboard.space\nonboardAccessibility:false\n', read(data, file('pack'))); must(!await go('packmine', '2026-12-01T00:00:00Z') && read(data, file('packmine')).includes('zh_cn'), 'правки игрока');
    for (const [id, where] of [['yosbr', 'config/yosbr'], ['defaults', 'config/defaultoptions'], ['configured', 'configureddefaults'], ['deep', 'config/defaultsettings/main']]) { put(data, `first/${id}/${where}/options.txt`, 'fov:0.9\nlang:en_us\n'); put(data, `first/${id}/config/other/options.txt`, 'чужое:1\n'); must(await go(id, '2026-12-01T00:00:00Z') && read(data, file(id)) === 'fov:0.9\nlang:ru_ru\nonboardAccessibility:false\n', id + ': ' + read(data, file(id))); }
  }],

  ['_обновление', async ({ win, data }) => {
    online(); for (const id of Object.keys(store)) delete store[id]; const p = build('pk', { name: 'Пак', mc: '1.21.1', loader: 'fabric', pack: 'multi' }); put(data, 'instances/pk/.osy-pack.json', JSON.stringify({ project: 'multi', versionId: 'm1', version: '1', files: {} }));
    let day = 0; const out = (id, mc, loader, type = 'release') => { (store.multi ||= []).unshift({ id, project_id: 'multi', version_number: id.slice(1), version_type: type, date_published: new Date(Date.UTC(2026, 1, ++day)).toISOString(), game_versions: [].concat(mc), loaders: [loader], dependencies: [], files: [{ primary: true, filename: id + '.mrpack', url: 'https://cdn.modrinth.com/multi/' + id, hashes: { sha1: 'a'.repeat(40) } }] }); };
    const check = async () => (await call(win, 'pack:check', 'pk')).options?.map(o => [o.version, o.mc, o.loader, o.same].join(' ')).join('; ');
    out('m0', '26.3', 'fabric'); out('m1', '1.21.1', 'fabric'); must(await check() === '', await check()); out('m2', '1.20.1', 'fabric'); out('m3', '1.21.1', 'neoforge'); out('m4', ['1.21.1'], 'fabric', 'beta'); must(await check() === '', 'лишнее: ' + await check());
    const none = await js(win, `${HELP}${CLEAN}apply(await call('state'));await openProfileSettings('pk');$('#profilePackUpdate').click();await until(()=>$('#toasts').textContent);return [$('#toasts').textContent,$('#askDlg').open]`); must(/Новее версии нет: стоит 1/.test(none[0]) && !none[1], none);
    out('m5', ['1.21', '1.21.1'], 'fabric'); must(await check() === '5 1.21.1 fabric true', await check()); out('m6', '1.21.4', 'neoforge'); must(await check() === '5 1.21.1 fabric true; 6 1.21.4 neoforge false', await check()); out('m7', '26.1.2', 'fabric'); out('m8', '1.21.4', 'fabric'); must(await check() === '5 1.21.1 fabric true; 7 26.1.2 fabric false', await check());
    const r = await js(win, `${HELP}${CLEAN}const o=(await call('pack:check','pk')).options;const a=askPackUpdate('pk',o);await wait(60);const list=[...$('#askPick').options].map(x=>x.textContent),text=$('#askText').textContent;$('#askPick').value='m7';$('#askOk').click();const one=await a;const b=askPackUpdate('pk',[o[0]]);await wait(60);const plain=[$('#askPick').hidden,$('#askText').textContent];$('#askCancel').click();const no=await b;const c=askPackUpdate('pk',[{...o[1],loader:'neoforge'}]);await wait(60);const far=$('#askText').textContent;$('#askOk').click();return [list,text,one,plain,no,far,await c]`);
    must(r[0].join('|') === '5, Minecraft 1.21.1 (как сейчас)|7, Minecraft 26.1.2' && /для вашего Minecraft 1\.21\.1 и для более нового/.test(r[1]) && /уже не откроет/.test(r[1]) && r[2] === 'm7', r); must(r[3][0] && /^Новая версия: 5, Minecraft 1\.21\.1\./.test(r[3][1]) && !/не откроет/.test(r[3][1]) && r[4] === false, r[3]); must(/Сейчас в сборке Minecraft 1\.21\.1/.test(r[5]) && /сменится на NeoForge/.test(r[5]) && r[6] === 'm7', r[5]);
    fs.rmSync(path.join(data, 'instances/pk/.osy-pack.json')); must((await check()).startsWith('5 1.21.1 fabric true'), await check()); p.mc = '25w10a'; must(await check() === '', 'тестовая версия: ' + await check()); p.mc = '1.21.1';
    await js(win, `${HELP}${CLEAN}askPackUpdate('pk',(await call('pack:check','pk')).options);await wait(60)`);
  }],
  ['first_update', '', 300],

  ['_время', async ({ win, data }) => {
    back(); await js(win, CLEAN); const { beat, adoptGame, keepTime } = part('launch'), { live, cfg } = part('core'), t = Date.now(), run = { from: t - 200 * MIN }; await beat(run, t - 199.5 * MIN); await beat(run, t - 199 * MIN); await beat(run, t - 60 * MIN); await beat(run, t - 59.5 * MIN); must(JSON.stringify(run.parts) === JSON.stringify([[t - 200 * MIN, t - 199 * MIN]]) && run.open === t - 60 * MIN && run.seen === t - 59.5 * MIN, run); await beat(run, t - 90 * MIN); must(run.parts.length === 2 && run.open === t - 90 * MIN, 'часы перевели назад');
    const p = cfg.profiles.find(x => x.id === 'a1'), today = () => Object.values(cfg.playLog || {}).reduce((a, b) => a + b, 0), near = (a, b) => Math.abs(a - b) <= 25; let was = p.playSeconds, log = today();
    const go = js(win, "return api.invoke('game:launch','a1').then(()=>1,e=>e.message)"); must(await until(() => live.games.get('a1')?.from), 'игра не пошла: ' + await go); const g = live.games.get('a1'), now = Date.now(); Object.assign(g, { from: now - 131 * MIN, open: now - 131 * MIN, seen: now - 121 * MIN, parts: [] }); await beat(g, now - MIN); await call(win, 'game:stop', 'a1'); must(await until(() => !live.games.size), 'не закрылась'); must(near(p.playSeconds - was, 660) && near(today() - log, 660), [p.playSeconds - was, today() - log]);
    await js(win, CLEAN); void js(win, "return api.invoke('game:launch','a1').catch(()=>0)"); must(await until(() => live.games.get('a1')?.from && has(data, 'running.json')), 'вторая не пошла'); live.games.get('a1').parts = [[now - 50 * MIN, now - 40 * MIN]]; await keepTime(); const note = JSON.parse(read(data, 'running.json'))[0]; must(note.parts.length === 1 && note.open > 0 && note.seen >= note.open && note.id === 'a1', note); await call(win, 'game:stop', 'a1'); await until(() => !live.games.size); must(!has(data, 'running.json'), 'запись осталась');
    was = p.playSeconds; log = today(); const at = Date.now() - 90 * MIN; put(data, 'instances/a1/logs/latest.log', 'Stopping!'); fs.utimesSync(path.join(data, 'instances/a1/logs/latest.log'), new Date(at + 80 * MIN), new Date(at + 80 * MIN)); put(data, 'running.json', JSON.stringify([{ pid: 999999, id: 'a1', at, log: 'latest.log', parts: [[at, at + 10 * MIN]], open: at + 60 * MIN, seen: at + 61 * MIN }]));
    must(!await adoptGame() && !has(data, 'running.json') && near(p.playSeconds - was, 1800) && near(today() - log, 1800), [p.playSeconds - was, today() - log]);
    was = p.playSeconds; put(data, 'running.json', JSON.stringify({ pid: 999999, id: 'a1', at: Date.now() - 2 * MIN })); await adoptGame(); must(p.playSeconds === was, 'прибавил лишнее');
  }],

  ['_кэш', async ({ data }) => {
    const { trimCache } = part('achievements'), { cfg } = part('core'), folder = 'cache/achievements'; fs.rmSync(path.join(data, folder), { recursive: true, force: true }); const name = i => crypto.createHash('sha1').update('k' + i).digest('hex').slice(0, 20) + '.json';
    for (let i = 0; i < 40; i++) { const f = put(data, `${folder}/${name(i)}`, '{}'), d = new Date(Date.now() - i * 3600000); fs.utimesSync(f, d, d); } put(data, folder + '/заметка.txt'); await trimCache(); const left = names(data, folder).split(','), most = Math.max(8, cfg.profiles.length * 2); must(left.length === most + 1 && left.includes(name(0)) && left.includes(name(most - 1)) && !left.includes(name(most)) && left.includes('заметка.txt'), [left.length, most]);
  }],
];
