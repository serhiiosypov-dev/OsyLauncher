const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), assert = require('assert/strict');
const { makeWorld } = require('../world');

const step = (name, work) => ['_' + name, async ({ win, data, l, wait }) => {
  const ask = (channel, arg) => win.run(`osy.invoke(${JSON.stringify(channel)},${JSON.stringify(arg ?? null)})`);
  const refuse = async (channel, arg, words) => { const said = await win.run(`osy.invoke(${JSON.stringify(channel)},${JSON.stringify(arg ?? null)}).then(()=>'',e=>e.message)`); assert.match(said, words); return said; };
  const home = id => path.join(data, 'instances', id), config = () => JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8'));
  return work({ win, data, l, wait, ask, refuse, home, config, pick: file => fs.writeFileSync(l.pick, file) });
}, 50];
const seen = {};

module.exports = [
  step('settings', async ({ ask, refuse, config }) => {
    await ask('config:set', { ram: 6, autoRam: false, width: 1000, jvmArgs: ' -Xss2m ' }); assert.deepEqual([config().s.ram, config().s.width, config().s.jvmArgs], [6, 1000, '-Xss2m']);
    await refuse('config:set', { ram: 100 }, /Память должна быть/); await refuse('config:set', { javaPath: 'C:\\нет.exe' }, /java\.exe/);
    await ask('profile:settings:set', { id: 'a1', settings: { ram: 6, width: 1280, height: 480, fullscreen: false, jvmArgs: '-Xss2m' } });
    assert.deepEqual(config().profiles[0].settings, { width: 1280 });
  }),
  step('builds', async ({ ask, refuse, home, config }) => {
    const s = await ask('profile:add', { name: 'Проба', mc: '1.21.1', loader: 'fabric' }); seen.fab = s.profiles.at(-1).id; assert.ok(fs.existsSync(path.join(home(seen.fab), 'mods')));
    await refuse('profile:add', { name: 'Нет', mc: '1.5.2', loader: 'forge' }, /больше не скачать/); await refuse('profile:add', { name: '', mc: '1.21.1' }, /название сборки/);
    await ask('profile:rename', { id: seen.fab, name: 'Проба два' }); await ask('profile:reorder', { id: seen.fab, direction: -1 }); assert.equal(config().profiles[2].name, 'Проба два');
    assert.deepEqual(await ask('loaders:for', '1.21.1'), { fabric: true, forge: true, neoforge: true, quilt: true });
    assert.equal((await ask('loaders:for', '1.7.10')).neoforge, false);
  }),
  step('mods', async ({ ask, home, wait }) => {
    const found = await ask('mods:search', { q: 'миникарта', mc: '1.21.1', loader: 'fabric', type: 'mod' }); assert.equal(found.asked, 'minimap'); assert.ok(found.hits.length > 5);
    const list = await ask('mods:versions', { pid: seen.fab, type: 'mod', project: 'AANobbMI' }); assert.ok(list.length > 2); seen.old = list[1].id; seen.top = list[0].id;
    seen.file = await ask('mods:install', { pid: seen.fab, project: 'AANobbMI', versionId: seen.old });
    let mods = await ask('mods:list', seen.fab); const sodium = mods.find(m => m.project === 'AANobbMI'); assert.ok(sodium.tracked); assert.equal(sodium.info.id, 'sodium'); assert.match(sodium.info.icon, /^data:image\/png/);
    const file = await ask('mods:update', { pid: seen.fab, project: 'AANobbMI', versionId: seen.top }); assert.notEqual(file, seen.file);
    const history = await ask('mods:history', { pid: seen.fab, project: 'AANobbMI' }); assert.equal(history.length, 1);
    assert.equal(await ask('mods:rollback', { pid: seen.fab, historyId: history[0].id }), seen.file);
    const off = await ask('mods:toggle', { pid: seen.fab, file: seen.file }); assert.match(off, /\.disabled$/); assert.equal(await ask('mods:toggle', { pid: seen.fab, file: off }), seen.file);
    await ask('mods:install', { pid: seen.fab, project: 'mOgUt4GM' }); mods = await ask('mods:list', seen.fab); assert.ok(mods.some(m => m.info.id === 'fabric-api'), 'помощник Mod Menu');
    const about = await ask('mods:details', { pid: seen.fab, file: mods.find(m => m.info.id === 'modmenu').file }); assert.ok(about.online.title);
    assert.ok(Array.isArray(await ask('mods:updates', seen.fab)));
    const check = await ask('profile:check', seen.fab); assert.equal(check.mods.on, mods.length); assert.ok(!check.issues.some(i => i.level === 'error'));
    fs.copyFileSync(path.join(home(seen.fab), 'mods', seen.file), path.join(home('d4'), 'mods', 'чужое имя.jar')); const online = await ask('mods:online', { pid: 'd4' }); assert.equal(online.files['чужое имя.jar'].project, 'AANobbMI');
    await ask('mods:remove', { pid: 'd4', file: 'чужое имя.jar' }); assert.equal((await ask('mods:list', 'd4')).length, 0);
    return mods.map(m => m.info.name);
  }),
  step('packs', async ({ ask, refuse, home }) => {
    const hit = (await ask('mods:search', { q: 'faithful 32x', mc: '1.21.1', type: 'resourcepack' })).hits[0], name = await ask('content:install', { pid: seen.fab, type: 'resourcepack', project: hit.id });
    assert.ok(fs.existsSync(path.join(home(seen.fab), 'resourcepacks', name))); fs.writeFileSync(path.join(home(seen.fab), 'options.txt'), 'lang:ru_ru\nresourcePacks:["vanilla"]\n');
    assert.equal(await ask('content:enable', { pid: seen.fab, file: name, check: true }), 'can'); assert.equal(await ask('content:enable', { pid: seen.fab, file: name }), 'on'); assert.match(fs.readFileSync(path.join(home(seen.fab), 'options.txt'), 'utf8'), /file\//);
    const list = await ask('content:list', { pid: seen.fab, type: 'resourcepack' }); assert.equal(list.length, 1); assert.ok(list[0].info.icon); await refuse('content:remove', { pid: seen.fab, type: 'resourcepack', file: '../options.txt' }, /не найден/);
    await ask('content:remove', { pid: seen.fab, type: 'resourcepack', file: name }); return name;
  }),
  step('version', async ({ ask, refuse, home, config }) => {
    await refuse('version:plan', { id: seen.fab, mc: '1.21.1', loader: 'fabric' }, /уже стоит/);
    const plan = await ask('version:plan', { id: seen.fab, mc: '1.21.4', loader: 'fabric' }); assert.ok(plan.ready >= 2);
    const done = await ask('version:change', { id: seen.fab, mc: '1.21.4', loader: 'fabric' }); assert.equal(done.on, plan.ready + plan.added.length); assert.equal(config().profiles.find(p => p.id === seen.fab).mc, '1.21.4');
    const back = (await ask('backup:list', seen.fab))[0]; assert.equal(back.mc, '1.21.1'); const was = await ask('backup:restore', { id: seen.fab, backupId: back.id }); assert.ok(was.moved);
    assert.equal(config().profiles.find(p => p.id === seen.fab).mc, '1.21.1'); assert.ok(fs.existsSync(path.join(home(seen.fab), 'mods', seen.file))); return plan;
  }),
  step('worlds', async ({ ask, refuse, home, data }) => {
    const saves = path.join(home('a1'), 'saves'); makeWorld(path.join(saves, 'Мой мир'), 'next', {}); const [world] = await ask('worlds:list', 'a1'); assert.equal(world.name, 'Мой мир');
    const { id } = await ask('worlds:backup', { id: 'a1', world: 'Мой мир' }), level = fs.readFileSync(path.join(saves, 'Мой мир', 'level.dat'));
    await ask('worlds:rename', { id: 'a1', world: 'Мой мир', title: 'Новое имя' }); assert.equal((await ask('worlds:list', 'a1'))[0].title, 'Новое имя');
    await ask('worlds:restore', { id: 'a1', world: 'Мой мир', backupId: id }); assert.deepEqual(fs.readFileSync(path.join(saves, 'Мой мир', 'level.dat')), level);
    assert.equal((await ask('worlds:copy', { id: 'a1', world: 'Мой мир', to: 'b2' })).world, 'Мой мир'); assert.equal((await ask('worlds:copy', { id: 'a1', world: 'Мой мир', to: 'b2' })).world, 'Мой мир (2)');
    await ask('worlds:drop', { id: 'b2', world: 'Мой мир (2)' }); assert.ok((await ask('worlds:list', 'b2')).find(w => w.gone)); await refuse('worlds:drop', { id: 'b2', world: '..' }, /не найден/);
    assert.ok((await ask('worlds:sizes', 'a1'))['Мой мир'] > 1000); assert.ok(!fs.readdirSync(saves).some(n => n.startsWith('.osy-'))); assert.ok(!fs.existsSync(path.join(data, 'moving.json')));
  }),
  step('view', async ({ win, home }) => {
    const r = await win.run(`(async()=>{const v=await osy.invoke('world:view',{id:'a1'});window.view1=v;const same=await osy.invoke('world:view',{id:'a1',stamp:v.stamp});const cell=v.mid+3,row=v.feet-3;const e=await osy.invoke('world:edit',{id:'a1',stamp:v.stamp,cells:[[cell,row,1]]});const next=await osy.invoke('world:view',{id:'a1'});return{kinds:[v.front.constructor.name,v.solid.constructor.name,v.front.length,v.tiles.length/1024===v.names.length],same,e:e.result,done:e.done,put:next.names[next.front[row*v.cols+cell]-1]?.[0]===v.names[0][0]}})()`);
    assert.deepEqual(r.kinds, ['Uint16Array', 'Uint8Array', 97 * 64, true]); assert.deepEqual([r.same, r.e, r.done, r.put], [{ same: true }, 'ok', 1, true]); assert.ok(fs.existsSync(path.join(home('a1'), 'world-backups', 'Мой мир')));
  }),
  step('archive', async ({ ask, refuse, pick, l, home }) => {
    fs.mkdirSync(path.join(home('a1'), 'config'), { recursive: true }); fs.writeFileSync(path.join(home('a1'), 'config', 'настройка.txt'), 'да'); const file = path.join(l.box, 'архив.osyprofile.zip'); pick(file);
    assert.deepEqual(await ask('profile:export', { id: 'a1', worlds: true }), { file: 'архив.osyprofile.zip' }); const made = await ask('profile:import', file); seen.copy = made.profile.id;
    assert.equal(made.profile.name, 'Выживание с друзьями'); assert.equal(fs.readFileSync(path.join(home(seen.copy), 'config', 'настройка.txt'), 'utf8'), 'да'); assert.ok(fs.existsSync(path.join(home(seen.copy), 'saves', 'Мой мир', 'level.dat')));
    fs.writeFileSync(path.join(l.box, 'пусто.zip'), Buffer.from('504b0506000000000000000000000000000000000000', 'hex')); await refuse('profile:import', path.join(l.box, 'пусто.zip'), /не подходит/);
  }),
  step('bin', async ({ ask, home, config }) => {
    const twin = await ask('profile:duplicate', seen.copy); assert.ok(fs.existsSync(path.join(home(twin.profileId), 'saves', 'Мой мир'))); await ask('profile:del', { id: twin.profileId, deleteFiles: true });
    const [gone] = await ask('bin:list'); assert.equal(gone.id, twin.profileId); assert.ok(!fs.existsSync(home(twin.profileId))); await ask('bin:restore', twin.profileId); assert.ok(fs.existsSync(path.join(home(twin.profileId), 'saves', 'Мой мир')));
    await ask('profile:del', { id: twin.profileId, deleteFiles: true }); await ask('bin:drop', twin.profileId); assert.deepEqual(await ask('bin:list'), []); assert.ok(!config().profiles.some(p => p.id === twin.profileId));
    await ask('profile:delete-files', seen.copy); const [copy] = await ask('backup:list', seen.copy); assert.ok(copy.deleted); await ask('backup:restore', { id: seen.copy, backupId: copy.id }); assert.ok(fs.existsSync(path.join(home(seen.copy), 'saves')));
  }),
  step('storage', async ({ ask, data }) => {
    fs.mkdirSync(path.join(data, 'versions', '1.12.2'), { recursive: true }); fs.writeFileSync(path.join(data, 'versions', '1.12.2', '1.12.2.json'), '{}'); const all = await ask('storage:overview'); assert.deepEqual(all.unused.versions, ['1.12.2']); assert.ok(all.freeBytes > 1e6 && all.total.bytes > 1e5);
    await ask('storage:unused'); assert.ok(!fs.existsSync(path.join(data, 'versions', '1.12.2'))); await ask('storage:clean');
  }),
  step('skins', async ({ win, ask, data }) => {
    const url = await win.run(`(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle='#a52';x.fillRect(0,0,64,64);return c.toDataURL()})()`), s = await ask('skin:wear', { dataUrl: url, variant: 'slim' });
    assert.deepEqual([s.skinVariant, s.skin === url], ['slim', true]); assert.match(fs.readFileSync(path.join(data, 'game-skins', 'players.txt'), 'utf8'), /^Tester\tslim\t[0-9a-f]{40}\n$/); const shelf = await ask('skins:list'); assert.equal(shelf.length, 1);
    await ask('look:set', { dataUrl: url, variant: 'classic' }); assert.ok((await ask('state')).look); await ask('look:clear'); await ask('skins:delete', shelf[0].file); await ask('skin:takeoff'); assert.equal((await ask('state')).skin, '');
  }),
  step('secrets', async ({ ask, data }) => {
    const key = 'osy-social-' + 'a'.repeat(24); assert.equal(await ask('social:session:get', key), null); await ask('social:session:set', { key, value: 'тайна' }); assert.equal(await ask('social:session:get', key), 'тайна');
    const file = path.join(data, 'social-sessions', fs.readdirSync(path.join(data, 'social-sessions'))[0]); assert.ok(!fs.readFileSync(file).includes(Buffer.from('тайна')));
  }),
  step('friend', async ({ ask, home, config }) => {
    const mine = await ask('mods:versions', { pid: seen.fab, type: 'mod', project: 'P7dR8mSH' }), done = await ask('world:sync', { friendId: 'f'.repeat(64), pack: { hostName: 'Вася', name: 'Сервер', build: 'x1', mc: '1.21.1', type: 'release', loader: 'fabric', versions: [mine[0].id, seen.top] } });
    const p = config().profiles.find(x => x.id === done.profileId); assert.deepEqual([p.name, p.friendBuild, p.loader], ['Сервер (Вася)', 'x1', 'fabric']); assert.equal(fs.readdirSync(path.join(home(p.id), 'mods')).filter(n => n.endsWith('.jar')).length, 2);
    const check = await ask('profile:check', { id: p.id, pack: { mc: '1.21.1', loader: 'fabric', versions: [mine[0].id] } }); assert.ok(check.outdated); await ask('profile:del', { id: p.id });
  }),
  step('tunnel', async ({ win }) => {
    const r = await win.run(`(async()=>{const got=[];osy.on('rtc:tcp-open',x=>got.push(['open',x.id]));osy.on('rtc:tcp-data',x=>got.push(['data',x.id,x.data.length,x.data[0],x.data.at(-1)]));osy.on('rtc:tcp-close',x=>got.push(['close',x.id]));window.tunnel=got;const real=osy.invoke;osy.invoke=(c,a)=>c==='rtc:tcp-destroy'&&!window.mine?Promise.resolve():real(c,a);return osy.invoke('rtc:client-listen',{motd:'Проба'})})()`), net = require('net');
    const socket = net.connect(r.port, '127.0.0.1'), back = []; socket.on('data', b => back.push(b)); await new Promise(resolve => socket.once('connect', resolve)); const big = Buffer.alloc(300000, 7); big[big.length - 1] = 9; socket.write(big);
    const read = `(async()=>{const end=Date.now()+5000,size=()=>tunnel.filter(x=>x[0]==='data').reduce((n,x)=>n+x[2],0);while(Date.now()<end&&!tunnel.some(x=>x[0]==='open'))await new Promise(r=>setTimeout(r,20));const id=tunnel[0][1],early=size();await osy.invoke('rtc:tcp-flow',{id,paused:false});while(Date.now()<end&&size()<300000)await new Promise(r=>setTimeout(r,20));const all=new Uint8Array(200000).map((_,i)=>i*7);for(let i=0;i<200000;i+=1000)osy.invoke('rtc:tcp-write',{id,data:all.slice(i,i+1000)});window.mine=true;await osy.invoke('rtc:tcp-destroy',id);return{early,size:size(),last:tunnel.filter(x=>x[0]==='data').at(-1)[4]}})()`;
    assert.deepEqual(await win.run(read), { early: 0, size: 300000, last: 9 }); await new Promise(resolve => { socket.once('close', resolve); socket.once('end', () => socket.end()); setTimeout(resolve, 4000); });
    const all = Buffer.concat(back); assert.equal(all.length, 200000); assert.ok(all.every((b, i) => b === (i * 7 & 255)), 'порядок байтов'); await win.run(`osy.invoke('rtc:client-close')`);
  }),
  step('outside', async ({ ask, refuse }) => {
    const news = await ask('news:list'); assert.ok(news.list.length > 3); const clock = await ask('clock:now'); assert.ok(!clock || Math.abs(clock - Date.now()) < 6e5); assert.equal((await ask('update:check')).current, (await ask('state')).version); await refuse('open', 'file:///C:/', /Недопустимая/); await refuse('нет такого', null, /Запрещённый/);
    const s = await ask('servers:add', { name: 'Hypixel', address: 'mc.hypixel.net' }), ping = await ask('servers:ping', { id: s.servers[0].id, pid: 'a1' }); await refuse('servers:add', { address: 'mc.hypixel.net' }, /уже есть/); await ask('servers:remove', s.servers[0].id); return [ping.online, ping.version, ping.players > 0];
  }),
  step('crash', async ({ ask, home, data }) => {
    fs.mkdirSync(path.join(data, 'logs'), { recursive: true }); fs.writeFileSync(path.join(data, 'logs', 'latest.log'), "MC 1.21.1, загрузчик fabric\nUnrecognized VM option 'Foo'\nError: Could not create the Java Virtual Machine.\n"); const r = await ask('crash:analyze', { id: 'a1', code: 1 }); assert.equal(r.category, 'arguments'); assert.match(r.diagnosis, /«Foo»/);
  }),
  step('modpack', async ({ ask, home, config }) => {
    const hit = (await ask('mods:search', { q: 'fabulously optimized', type: 'modpack' })).hits[0], list = await ask('mods:versions', { type: 'modpack', project: hit.id }), calm = list.filter(v => v.type === 'release'), old = calm.find((v, i) => i > 0 && calm.slice(0, i).some(x => x.mc === v.mc)) || list[1];
    const made = await ask('modpack:install', { project: hit.id, versionId: old.id }), p = config().profiles.find(x => x.id === made.profileId); assert.ok(p.loaderVersion && p.pack === hit.id); const count = () => fs.readdirSync(path.join(home(p.id), 'mods')).filter(n => n.endsWith('.jar')).length, before = count(); assert.ok(before > 10);
    fs.mkdirSync(path.join(home(p.id), 'saves', 'Дом'), { recursive: true }); fs.writeFileSync(path.join(home(p.id), 'saves', 'Дом', 'level.dat'), 'мир'); fs.writeFileSync(path.join(home(p.id), 'options.txt'), 'мои:1\n');
    const next = await ask('pack:check', p.id); let after = ''; if (next.options.length) { after = (await ask('pack:update', { id: p.id, versionId: next.options[0].versionId })).version; assert.equal(fs.readFileSync(path.join(home(p.id), 'saves', 'Дом', 'level.dat'), 'utf8'), 'мир'); assert.equal(fs.readFileSync(path.join(home(p.id), 'options.txt'), 'utf8'), 'мои:1\n'); }
    return [made.name, old.number, before, after, count()];
  }),
  step('whole', async ({ config, l }) => { assert.equal(l.crash(), ''); assert.ok(config().profiles.length >= 4); }),
];
