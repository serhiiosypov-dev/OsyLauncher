const fs = require('fs'), path = require('path'), crypto = require('crypto');
const E = require('../stand').E, project = path.join(__dirname, '..', '..'), part = require('../stand').part;
const must = (ok, text) => { if (!ok) throw new Error(typeof text === 'string' ? text : JSON.stringify(text)); };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const call = (win, ch, arg) => js(win, `return api.invoke(${JSON.stringify(ch)},${JSON.stringify(arg)})`).catch(error => ({ refused: String(error.message).replace(/^.*?Error: /, '') }));
const HELP = `const wait=ms=>new Promise(r=>setTimeout(r,ms)),until=async f=>{for(let k=0;k<120;k++){const v=await f();if(v)return v;await wait(50)}return false},block=id=>{const w=osyGame.packWorld(id);return w?Object.values(w.land).join('').length:0},play=async(id,name,seed)=>{state.sel=id;renderProfiles();enterGame('land',seed?{seed,mode:'creative'}:undefined);await wait(300);const g=osyGame.current();g.skipMobs();if(name){const c=5-g.state().left;for(let y=18;y<23;y++)g.edit(c,y,name)}const seen=[18,22].map(y=>g.at(5-g.state().left,y).name);osyGame.close();await wait(150);return seen};`;
const put = (data, file, size = 1000) => { const full = path.join(data, file); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, typeof size === 'number' ? crypto.randomBytes(size) : typeof size === 'string' ? size : JSON.stringify(size)); return full; };
const has = (data, file) => fs.existsSync(path.join(data, file)), maven = name => { const [group, id, version] = name.split(':'); return `${group.replace(/\./g, '/')}/${id}/${version}/${id}-${version}.jar`; };

module.exports = [
  ['_мир_на_диске', async ({ win, data }) => {
    const seen = await js(win, `${HELP}document.querySelectorAll('dialog[open]').forEach(d=>d.close());localStorage.setItem('osy.game.help','1');return play('a1','gold_block','храню')`); must(seen.join() === 'gold_block,gold_block', seen);
    must(has(data, 'yard-worlds/a1.json'), 'копии на диске нет'); return Math.round(fs.statSync(path.join(data, 'yard-worlds/a1.json')).size / 1024) + ' КБ';
  }],
  ['_вернулся', async ({ win }) => { const got = await js(win, `${HELP}osyGame.forget('a1');if(osyGame.hasLand('a1'))return 'не стёрся';await reviveYards();return play('a1')`); must(String(got) === 'gold_block,gold_block', got); }],
  ['_дубликат', async ({ win }) => {
    const got = await js(win, `${HELP}state.sel='a1';renderProfiles();openBuildMenu('a1',300,300);document.querySelector('#buildMenu [data-profile-duplicate]').click();const p=await until(()=>state.profiles.find(p=>p.name==='Выживание с друзьями (копия)'));await until(()=>osyGame.hasLand(p.id));const seen=await play(p.id);await play(p.id,'diamond_block');return [seen,await play('a1'),p.id]`);
    must(got[0].join() === 'gold_block,gold_block' && got[1].join() === 'gold_block,gold_block', got); await js(win, `await removeBuild(${JSON.stringify(got[2])})`); must(!(await call(win, 'yard:list')).includes(got[2]), 'мир удалённой сборки остался на диске');
  }],
  ['_удалена_в_игре', async ({ win, data }) => {
    const id = await js(win, `${HELP}const r=await call('profile:duplicate','a1');apply(r.state);state.sel=r.profileId;renderProfiles();enterGame('land',{seed:'y',mode:'creative'});await wait(300);await removeBuild(r.profileId);await wait(400);return r.profileId`); must(!has(data, `yard-worlds/${id}.json`), 'мир удалённой сборки снова на диске'); must(!(await js(win, `return osyGame.hasWorld(${JSON.stringify(id)})`)), 'мир остался в окне');
  }],
  ['_копия', async ({ win, data }) => {
    const got = await js(win, `${HELP}await openBackups('a1');$('#backupCreate').click();await until(()=>document.querySelector('[data-backup-restore]'));await play('a1','bricks');const now=await play('a1');document.querySelector('[data-backup-restore]').click();await wait(200);$('#askOk').click();await until(()=>!$('#backupDlg').open);await wait(300);return [now,await play('a1')]`);
    must(got[0].join() === 'bricks,bricks' && got[1].join() === 'gold_block,gold_block', got);
    const root = path.join(data, 'backups', 'a1'), own = fs.readdirSync(root).find(id => !JSON.parse(fs.readFileSync(path.join(root, id, 'info.json'), 'utf8')).automatic); fs.rmSync(path.join(root, own, 'yard.json')); await js(win, `${HELP}await play('a1','glass')`); const r = await call(win, 'backup:restore', { id: 'a1', backupId: own }); must(r.restored && r.yard === false, r); const still = await js(win, `${HELP}return play('a1')`); must(still.join() === 'glass,glass', still);
  }],
  ['_архив', async ({ win, data }) => {
    const zip = path.join(data, 'мир.zip'), late = path.join(data, 'instances/a1/.osy-mod-history/1.jar'); put(data, 'instances/a1/.osy-mod-history/1.jar', 5000); put(data, 'instances/a1/options.txt', 'a:1');
    E.dialog.showSaveDialog = async () => ({ canceled: false, filePath: zip }); E.dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [zip] });
    const got = await js(win, `${HELP}await keepYard('a1');await api.invoke('profile:export','a1');$('#importProfile').click();const p=await until(()=>state.profiles.find(p=>/^i/.test(p.id)));await until(()=>osyGame.hasLand(p.id));return [await play(p.id),p.id]`); must(got[0].join() === 'glass,glass', got);
    must(has(data, `instances/${got[1]}/options.txt`) && !has(data, `instances/${got[1]}/.osy-mod-history`), 'лишнее в архиве'); fs.rmSync(late); await js(win, `await removeBuild(${JSON.stringify(got[1])})`);
  }],
  ['_мусор', async ({ win, data }) => {
    const { copyYard } = part('yard'), to = path.join(data, 'проба.json'), bad = [null, 5, { v: 2, land: {} }, { v: 1 }, { v: 1, land: { '': 'не json' } }, { v: 1, land: { '': '{"seed":"x"}' } }, { v: 1, land: { '.over1': '{}' } }];
    for (const b of bad) must(!await copyYard(put(data, 'плохой.json', JSON.stringify(b)), to) && !fs.existsSync(to), b);
    must(await copyYard(put(data, 'хороший.json', JSON.stringify({ v: 1, land: { '': '{"seed":7}', '.over-3': '{}', '.луна1': 'x', '__proto__x': 'y', '.over1': 5 }, slice: 9 })), to), 'хороший не взят'); must(JSON.stringify(JSON.parse(fs.readFileSync(to, 'utf8')).land) === '{"":"{\\"seed\\":7}",".over-3":"{}"}', fs.readFileSync(to, 'utf8'));
    must(await call(win, 'yard:keep', { id: '../config', world: { v: 1, land: { '': '{"seed":7}' } } }) === false && await call(win, 'yard:load', '../config') === null, 'путь наружу');
  }],

  ['_лишнее', async ({ win, data }) => {
    const { cfg, save } = part('core'), hash = n => crypto.createHash('sha1').update('ресурс ' + n).digest('hex'), object = n => `assets/objects/${hash(n).slice(0, 2)}/${hash(n)}`, index = list => ({ objects: Object.fromEntries(list.map(n => [n, { hash: hash(n), size: 1000 }])) }), lib = name => ({ name, downloads: { artifact: { path: maven(name) } } }), file = name => 'libraries/' + maven(name);
    const version = (id, mc, libs, more = {}) => { put(data, `versions/${id}/${id}.jar`, 3000); put(data, `versions/${id}/${mc}.json`, { id: mc, assetIndex: { id: 'x' }, libraries: libs.map(lib) }); if (id !== mc) put(data, `versions/${id}/${id}.json`, { id, inheritsFrom: mc, libraries: [], ...more }); };
    version('1.21.1', '1.21.1', ['org.lwjgl:lwjgl:3.3.3', 'common:shared:1']); version('1.20.1', '1.20.1', ['common:shared:1']); version('1.20.1-forge-47.2.0', '1.20.1', ['common:shared:1'], { osyFiles: ['net/minecraftforge/forge/1.20.1-47.2.0/own.jar'] });
    version('1.12.2', '1.12.2', ['org.lwjgl.lwjgl:lwjgl:2.9.4', 'common:shared:1']); version('fabric-loader-0.17.0-1.16.5', '1.16.5', ['net.fabricmc:fabric-loader:0.17.0']); version('fabric-loader-0.15.0-1.19.2', '1.19.2', []); version('fabric-loader-0.14.0-1.16.5', '1.16.5', ['net.fabricmc:fabric-loader:0.14.0']);
    for (const name of ['org.lwjgl:lwjgl:3.3.3', 'common:shared:1', 'org.lwjgl.lwjgl:lwjgl:2.9.4', 'net.fabricmc:fabric-loader:0.17.0', 'net.fabricmc:fabric-loader:0.14.0']) put(data, file(name)); put(data, 'libraries/net/minecraftforge/forge/1.20.1-47.2.0/own.jar'); put(data, 'libraries/неизвестная/чужая.jar');
    put(data, 'assets/indexes/1.21.1.json', index([1, 2])); put(data, 'assets/indexes/1.20.1-forge-47.2.0.json', index([2, 3])); put(data, 'assets/indexes/1.12.2.json', index([3, 4, 5])); for (const n of [1, 2, 3, 4, 5]) put(data, object(n));
    for (const mc of ['1.12.2', '1.16.5']) put(data, `natives/${mc}/lwjgl.dll`); put(data, 'natives/1.12.2-java/x.dll'); for (const name of ['temurin-8', 'mojang-17', 'mojang-21', 'mojang-25']) put(data, `runtimes/${name}/bin/java.exe`); put(data, 'installers/forge-1.20.1-47.2.0-installer.jar'); put(data, 'installers/forge-1.12.2-14.23.5.2859-installer.jar');
    put(data, 'instances/a1/saves/мир/level.dat', 'мой мир'); put(data, 'instances/забытая/saves/мир/level.dat', 'тоже мир');
    const was = JSON.stringify([cfg.loaders, cfg.profiles]); cfg.loaders = { 'forge-1.20.1': '1.20.1-forge-47.2.0', 'fabric-1.16.5': 'fabric-loader-0.17.0-1.16.5', 'fabric-1.16.5-0.14.0': 'fabric-loader-0.14.0-1.16.5', 'fabric-1.12.2': '1.12.2' }; for (const p of cfg.profiles) if (p.id === 'b2') p.loaderId = '1.20.1-forge-47.2.0'; else if (p.id === 'd4') p.loaderId = 'fabric-loader-0.17.0-1.16.5'; save();
    const { unused } = await call(win, 'storage:overview'); must(unused.versions.join() === '1.12.2,1.19.2' && unused.java.join() === '25', unused);
    const shown = await js(win, `document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelector('nav [data-tab=play]').click();$('#storageOpen').click();for(let k=0;k<60&&$('#storageUnused').hidden;k++)await new Promise(r=>setTimeout(r,50));return $('#storageUnusedNote').textContent`); must(/Minecraft 1\.12\.2, 1\.19\.2; Java 25/.test(shown), shown); global.keepWas = was; return shown;
  }],
  ['keep_storage', '', 300],
  ['_убрано', async ({ win, data }) => {
    const { cfg, live } = part('core'); live.launchInProgress = true; must((await call(win, 'storage:unused')).refused === 'Подождите, пока игра запустится', 'во время запуска'); live.launchInProgress = false; must(has(data, 'versions/1.12.2'), 'убрал во время запуска');
    await js(win, `$('#storageFree').click();await new Promise(r=>setTimeout(r,200));$('#askOk').click();for(let k=0;k<100&&!$('#storageUnused').hidden;k++)await new Promise(r=>setTimeout(r,50))`);
    const gone = ['versions/1.12.2', 'versions/fabric-loader-0.15.0-1.19.2', 'versions/fabric-loader-0.14.0-1.16.5', 'libraries/org/lwjgl/lwjgl/lwjgl/2.9.4', 'libraries/net/fabricmc/fabric-loader/0.14.0', 'assets/indexes/1.12.2.json', 'natives/1.12.2', 'natives/1.12.2-java', 'runtimes/mojang-25', 'installers/forge-1.12.2-14.23.5.2859-installer.jar'];
    const stay = ['versions/1.21.1/1.21.1.jar', 'versions/1.20.1/1.20.1.jar', 'versions/1.20.1-forge-47.2.0/1.20.1-forge-47.2.0.jar', 'versions/fabric-loader-0.17.0-1.16.5/1.16.5.json', 'libraries/org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3.jar', 'libraries/common/shared/1/shared-1.jar', 'libraries/net/fabricmc/fabric-loader/0.17.0/fabric-loader-0.17.0.jar', 'libraries/net/minecraftforge/forge/1.20.1-47.2.0/own.jar', 'libraries/неизвестная/чужая.jar', 'natives/1.16.5/lwjgl.dll', 'runtimes/temurin-8/bin/java.exe', 'runtimes/mojang-17/bin/java.exe', 'runtimes/mojang-21/bin/java.exe', 'installers/forge-1.20.1-47.2.0-installer.jar', 'instances/a1/saves/мир/level.dat', 'instances/забытая/saves/мир/level.dat', 'yard-worlds/a1.json'];
    must(gone.every(f => !has(data, f)), ['остались', gone.filter(f => has(data, f))]); must(stay.every(f => has(data, f)), ['пропали', stay.filter(f => !has(data, f))]);
    const objects = fs.readdirSync(path.join(data, 'assets/objects')).flatMap(d => fs.readdirSync(path.join(data, 'assets/objects', d))); must(objects.length === 3, 'ресурсов осталось ' + objects.length); must(!('fabric-1.12.2' in cfg.loaders) && !('fabric-1.16.5-0.14.0' in cfg.loaders) && cfg.loaders['forge-1.20.1'], cfg.loaders);
  }],
  ['_осторожно', async ({ win, data }) => {
    const { cfg, save } = part('core'), { findUnused } = part('unused'); put(data, 'versions/1.21.1/1.21.1.json', '{испорчен'); put(data, 'assets/indexes/1.21.1.json', '{испорчен'); put(data, 'versions/1.8.9/1.8.9.json', { id: '1.8.9', libraries: [{ name: 'old:lib:1' }] }); put(data, 'libraries/old/lib/1/lib-1.jar'); put(data, 'runtimes/mojang-16/bin/java.exe'); put(data, 'assets/objects/ab/' + 'ab'.repeat(20)); cfg.profiles.push({ id: 'q9', name: 'Снимок', mc: '26w03a', type: 'snapshot', loader: 'vanilla' }); save();
    const found = (await findUnused()).map(x => path.relative(data, x).replace(/\\/g, '/')); must(found.join() === 'versions/1.8.9', found); const [loaders, profiles] = JSON.parse(global.keepWas); cfg.loaders = loaders; cfg.profiles.splice(0, cfg.profiles.length, ...profiles); save();
  }],
];
