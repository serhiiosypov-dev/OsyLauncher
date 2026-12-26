const fs = require('fs'), net = require('net'), path = require('path');
const { E, part, swap } = require('../stand'), { jar } = require('../jars');
const { must, js, wait, call, until, HELP, put, has, read, build } = require('./rescue').kit;

const CLEAN = "document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('#toasts').replaceChildren();";
const VERSION = id => JSON.stringify({ id, assetIndex: { id: 'x' }, downloads: {}, libraries: [], javaVersion: { majorVersion: 21 } });
const PIPE = `\\\\.\\pipe\\osy-trial-${process.pid}-`;
const playing = id => part('core').live.games.get(id)?.from, prof = id => part('core').cfg.profiles.find(p => p.id === id);
const run = async (win, id) => { const r = await call(win, 'game:launch', id); must(!r?.refused && await until(() => playing(id)), r?.refused || 'не пошла ' + id); };
const stop = async (win, id) => { await call(win, 'game:stop', id); must(await until(() => !part('core').live.games.has(id)), 'не остановилась ' + id); };
const lines = (data, id) => Object.fromEntries(read(data, `instances/${id}/options.txt`).split('\n').filter(Boolean).map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1)]));
const change = (data, id, key, value) => { const file = `instances/${id}/options.txt`; put(data, file, read(data, file).replace(new RegExp(`^${key.replace(/\./g, '\\.')}:.*$`, 'm'), `${key}:${value}`)); };

const discord = { frames: [], links: 0 };
function listen() {
  const server = net.createServer(socket => {
    let rest = Buffer.alloc(0); discord.links++; discord.socket = socket; socket.on('error', () => {}); socket.on('close', () => { discord.links--; });
    const say = (kind, body) => { const text = Buffer.from(JSON.stringify(body)), head = Buffer.alloc(8); head.writeUInt32LE(kind, 0); head.writeUInt32LE(text.length, 4); socket.write(Buffer.concat([head, text])); };
    discord.say = say;
    socket.on('data', part => {
      rest = Buffer.concat([rest, part]);
      while (rest.length >= 8 && rest.length >= 8 + rest.readUInt32LE(4)) {
        const size = rest.readUInt32LE(4), kind = rest.readUInt32LE(0), body = JSON.parse(rest.subarray(8, 8 + size)); rest = rest.subarray(8 + size); discord.frames.push([kind, body]);
        if (kind === 0) say(1, { cmd: 'DISPATCH', evt: 'READY', data: { v: 1 } }); else if (kind === 1) say(1, { cmd: body.cmd, nonce: body.nonce, data: {} });
      }
    });
  });
  return new Promise(resolve => server.listen(PIPE + '3', () => resolve(server)));
}
const shown = () => discord.frames.filter(f => f[0] === 1).at(-1)?.[1].args.activity;

module.exports = [
  ['_память', async ({ win, data }) => {
    for (const id of ['1.21.1', '1.8.9']) put(data, `versions/${id}/${id}.json`, VERSION(id)); await swap('ram', 32);
    build('t1', { name: 'Простая', loader: 'vanilla' }); build('t2', { name: 'С модами' }); build('t3', { name: 'Старая', loader: 'vanilla', mc: '1.8.9' }); for (let i = 0; i < 120; i++) put(data, `instances/t2/mods/m${i}.jar`); put(data, 'instances/t2/mods/off.jar.disabled');
    const of = id => call(win, 'memory:of', id), [a, b, c] = [await of('t1'), await of('t2'), await of('t3')]; must([a.ram, b.ram, c.ram].join() === '3,6,2' && a.auto && b.mods === 120, [a, b, c]);
    fs.mkdirSync(path.join(data, 'instances/t1/resourcepacks'), { recursive: true }); const pack = path.join(data, 'instances/t1/resourcepacks/big.zip'); fs.writeFileSync(pack, ''); fs.truncateSync(pack, 300 * 1048576); must((await of('t1')).ram === 3, 'выключенный пак посчитан');
    put(data, 'instances/t1/options.txt', 'version:3955\nresourcePacks:["vanilla","file/big.zip","file/нет.zip"]\n'); const d = await of('t1'); must(d.ram === 5 && d.packs === 300 * 1048576, d); await swap('ram', 8); must((await of('t2')).ram === 4 && (await of('t1')).ram === 4, 'Windows без памяти'); await swap('ram', 32);
    fs.rmSync(pack); await run(win, 't1'); must(global.lastLaunch.memory.max === '3G' && /Память: 3 ГБ, подобрана/.test(read(data, 'logs/latest.log')), global.lastLaunch.memory); await stop(win, 't1');
  }],
  ['tune_settings', async ({ win }) => {
    const seen = await js(win, `${HELP}${CLEAN}apply(await call('state'));state.sel='t2';renderProfiles();openTab('settings');document.querySelector('#settingsNav [data-pane=game]').click();await until(()=>/С модами/.test($('#ramHint').textContent));return [$('#ramRow').hidden,$('#ramHint').textContent,document.querySelector('[data-k=autoRam]').checked,$('#discordRow').hidden,$('#oneControls').checked]`);
    must(seen[0] && seen[1] === 'Сборка «С модами» получит 6 ГБ.' && seen[2] && !seen[3] && !seen[4], seen);
  }, 400],
  ['tune_build', async ({ win }) => {
    const note = await js(win, `${CLEAN}await openProfileSettings('t2');return [$('#profileAutoRam').checked,$('#profileRamRow').hidden,$('#profileRamNote').textContent]`); must(note[0] && note[1] && note[2] === 'Для этой сборки: 6 ГБ. Модов: 120.', note);
    await js(win, "$('#profileAutoRam').click();$('#profileRam').value=7;$('#profileSettingsSave').click()"); must(await until(() => JSON.stringify(prof('t2').settings) === '{"ram":7}'), prof('t2').settings); const own = await call(win, 'memory:of', 't2'); must(!own.auto && own.ram === 7 && own.best === 6, own);
    await js(win, "await openProfileSettings('t2')"); must(!await js(win, "return $('#profileAutoRam').checked||$('#profileRamRow').hidden"), 'своё число забыто');
  }, 400],
  ['_память_вручную', async ({ win }) => {
    await js(win, "$('#profileShared').click();$('#profileSettingsSave').click()"); must(await until(() => !prof('t2').settings), 'общие'); must((await call(win, 'memory:of', 't2')).auto, 'не вернулась');
    const flip = on => js(win, `${HELP}const x=document.querySelector('[data-k=autoRam]');if(x.checked!==${on}){x.click();await until(()=>state.s.autoRam===${on})}return [$('#ramRow').hidden,$('#ramHint').textContent]`), off = await flip(false); must(!off[0] && /На этом компьютере/.test(off[1]), off);
    must((await call(win, 'memory:of', 't2')).ram === 4, 'общее число'); await js(win, "await openProfileSettings('t2');$('#profileAutoRam').click();$('#profileSettingsSave').click()"); must(await until(() => JSON.stringify(prof('t2').settings) === '{"autoRam":true}'), prof('t2').settings); must((await call(win, 'memory:of', 't2')).ram === 6 && (await call(win, 'memory:of', 't3')).ram === 4, 'своя галочка');
    await flip(true); await js(win, "await openProfileSettings('t2');$('#profileSettingsSave').click()"); must(await until(() => !prof('t2').settings), prof('t2').settings);
  }],
  ['tune_mod', async ({ win, data }) => {
    build('f1', { name: 'Сломанная' }); const mods = path.join(data, 'instances/f1/mods'); fs.mkdirSync(mods, { recursive: true });
    const mod = (id, name, depends) => jar(path.join(mods, id + '.jar'), { 'fabric.mod.json': { schemaVersion: 1, id, name, version: '1', depends } }); await mod('cool', 'Крутой мод'); await mod('tail', 'Хвост', { cool: '*' }); await mod('calm', 'Тихий');
    put(data, 'logs/latest.log', 'MC 1.21.1, загрузчик fabric\n'); put(data, 'instances/f1/crash-reports/crash-1.txt', '---- Minecraft Crash Report ----\nDescription: Ticking entity\n\njava.lang.IllegalStateException: x\n\tat com.example.Cool.tick(Cool.java:1) ~[cool.jar:?]\n\n-- System Details --\n');
    Object.assign(part('core').live, { lastLaunchId: 'f1', currentSessionStartedAt: Date.now() - 5000 }); global.again = []; E.ipcMain.handle('game:launch', (_, arg) => { global.again.push(arg); });
    const seen = await js(win, `${CLEAN}apply(await call('state'));await openCrashAssistant(-1,'',false,'f1');return [$('#crashRepair').hidden,$('#crashPlan').textContent,$('#crashClose').className]`); must(!seen[0] && /выключит моды Крутой мод, Хвост и запустит/.test(seen[1]) && seen[2] === 'ghost', seen);
  }, 400],
  ['_починить_мод', async ({ win, data }) => {
    await js(win, "$('#crashRepair').click()"); must(await until(() => global.again.length), 'не запущена снова'); must(JSON.stringify(global.again) === '["f1"]' && !await js(win, "return $('#crashDlg').open"), global.again); const list = fs.readdirSync(path.join(data, 'instances/f1/mods')).sort().join(); must(list === 'calm.jar,cool.jar.disabled,tail.jar.disabled', list);
    E.ipcMain.removeHandler('game:launch'); const more = await call(win, 'crash:fix', 'f1'); must(/изменилась/.test(more.refused), more); await wait(300);
    const none = await js(win, `${CLEAN}await openCrashAssistant(-1,'',false,'f1');return [$('#crashDlg').open,$('#crashRepair').hidden,$('#crashPlan').hidden,$('#crashClose').className]`); must(none.join() === 'true,true,true,primary', none); await js(win, CLEAN);
  }],
  ['tune_memory', async ({ win }) => {
    const { live } = part('core'); await run(win, 't1'); fs.appendFileSync(live.games.get('t1').log, 'Exception in thread "main" java.lang.OutOfMemoryError: Java heap space\n'); live.games.get('t1').proc.kill();
    must(await until(() => js(win, "return $('#crashDlg').open&&!$('#crashRepair').hidden")), 'кнопки нет'); const text = await js(win, "return $('#crashPlan').textContent"); must(/даст игре 5 ГБ памяти вместо 3/.test(text), text);
  }, 400],
  ['_починить_память', async ({ win, data }) => {
    await js(win, "$('#crashRepair').click()"); must(await until(() => playing('t1')), 'не запущена снова'); must(global.lastLaunch.memory.max === '5G' && prof('t1').ramMore === 2 && !await js(win, "return $('#crashDlg').open"), [global.lastLaunch.memory, prof('t1')]); await stop(win, 't1');
    const said = await js(win, "await openProfileSettings('t1');const t=$('#profileRamNote').textContent;$('#profileSettingsDlg').close();return t"); must(/Из них 2 ГБ добавлено после сбоя/.test(said), said);
    fs.appendFileSync(path.join(data, 'logs/latest.log'), 'java.lang.OutOfMemoryError: Java heap space\n'); await swap('ram', 8); const full = await call(win, 'crash:analyze', { id: 't1', code: 1 }); must(full.category === 'memory' && !full.fix, full); await swap('ram', 32);
    prof('t1').settings = { ram: 4 }; const own = await call(win, 'crash:analyze', { id: 't1', code: 1 }); must(own.fix.from === 4 && own.fix.to === 6, own.fix); await call(win, 'crash:fix', 't1'); must(await until(() => prof('t1').settings.ram === 6), prof('t1')); prof('t1').settings = { jvmArgs: '-Xmx2G' }; must(!(await call(win, 'crash:analyze', { id: 't1', code: 1 })).fix, 'свой -Xmx'); delete prof('t1').settings; delete prof('t1').ramMore;
  }],
  ['tune_controls', async ({ win, data }) => {
    put(data, 'instances/t1/options.txt', 'version:3955\nlang:ru_ru\nmouseSensitivity:0.8\nfov:0.5\nkey_key.forward:key.keyboard.up\nkey_key.attack:key.mouse.left\nkey_key.swapOffhand:key.mouse.4\nkey_mod.x:key.keyboard.x\n'); put(data, 'instances/t3/options.txt', 'mouseSensitivity:0.5\nfov:0.1\nkey_key.forward:17\nkey_key.attack:-100\nkey_key.swapHands:33\n');
    prof('t1').lastPlayed = new Date().toISOString(); const list = await call(win, 'controls:from'); must(list.join() === 't1,t3', list);
    const seen = await js(win, `${HELP}${CLEAN}apply(await call('state'));openTab('settings');document.querySelector('#settingsNav [data-pane=game]').click();$('#oneControls').click();await until(()=>$('#askDlg').open);return [$('#askTitle').textContent,[...$('#askPick').options].map(o=>o.textContent).join('|')]`); must(seen[0] === 'Откуда взять управление?' && /^Простая \(1\.21\.1, Vanilla\)\|Старая/.test(seen[1]), seen);
  }, 400],
  ['_управление', async ({ win, data }) => {
    await js(win, `${HELP}$('#askCancel').click();await until(()=>!$('#oneControls').checked)`); must(!part('core').cfg.s.oneControls && !has(data, 'controls.json'), 'отказ не услышан');
    await js(win, `${HELP}$('#oneControls').click();await until(()=>$('#askDlg').open);$('#askOk').click();await until(()=>state.s.oneControls)`); must(await until(() => part('core').cfg.s.oneControls), 'не включилось');
    await run(win, 't3'); let now = lines(data, 't3'); must(now['key_key.forward'] === '200' && now['key_key.swapHands'] === '-97' && now.mouseSensitivity === '0.8' && now.fov === '0.1' && now['key_key.attack'] === '-100' && !now.version, now);
    change(data, 't3', 'key_key.forward', '44'); change(data, 't3', 'fov', '0.9'); await stop(win, 't3'); await run(win, 't1'); now = lines(data, 't1'); must(now['key_key.forward'] === 'key.keyboard.z' && now['key_key.swapOffhand'] === 'key.mouse.4' && now.fov === '0.5' && now['key_mod.x'] === 'key.keyboard.x', now);
    await run(win, 't3'); change(data, 't3', 'key_key.attack', '-99'); await stop(win, 't3'); await stop(win, 't1'); const keys = JSON.parse(read(data, 'controls.json')); must(keys.keys['key_key.attack'] === 'key.mouse.right' && keys.keys['key_key.forward'] === 'key.keyboard.z' && !Object.keys(keys.was).length, keys);
    await js(win, `${HELP}$('#oneControls').click();await until(()=>!state.s.oneControls)`); const before = read(data, 'instances/t1/options.txt'); await run(win, 't1'); must(read(data, 'instances/t1/options.txt') === before, 'выключенное управление меняет файлы'); await stop(win, 't1');
  }],
  ['_discord', async ({ win }) => {
    const quiet = async (id, name) => { build(id, { name, loader: 'vanilla' }); }; await quiet('q1', 'Тайная'); await run(win, 't1'); const server = await listen(); must(await until(() => shown(), 20000), 'не нашёл Discord, открытый позже');
    must(discord.frames[0][0] === 0 && discord.frames[0][1].v === 1 && discord.frames[0][1].client_id === '1', discord.frames[0]); const at = shown(); must(at.details === 'Minecraft 1.21.1' && at.state === 'Сборка «Простая»' && Math.abs(at.timestamps.start - Date.now() / 1000) < 120, at);
    discord.say(3, { жив: 1 }); must(await until(() => discord.frames.some(f => f[0] === 4 && f[1].жив === 1)), 'не ответил на проверку связи');
    await stop(win, 't1'); must(await until(() => shown() === null), 'статус остался'); await run(win, 'q1'); must(await until(() => /Тайная/.test(shown()?.state)), 'вторая игра');
    await call(win, 'config:set', { discord: false }); must(await until(() => shown() === null), 'выключенный статус остался'); const count = discord.frames.length; await stop(win, 'q1'); await run(win, 't1'); await wait(700); must(discord.frames.length === count, 'пишет в Discord без спроса');
    await call(win, 'config:set', { discord: true }); must(await until(() => shown()?.details), 'не вернулся'); discord.socket.destroy(); const was = discord.frames.length; must(await until(() => discord.frames.length > was && discord.frames.at(-1)[0] === 1, 20000), 'не соединился снова'); await stop(win, 't1'); server.close(); discord.socket.destroy();
  }],
];
module.exports.PIPE = PIPE;
