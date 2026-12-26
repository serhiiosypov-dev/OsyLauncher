const fs = require('fs'), path = require('path'), cp = require('child_process');
const project = path.join(__dirname, '..', '..'), part = require('../stand').part;
const { must, js, wait, call, until, HELP, put, has, read, build } = require('./rescue').kit;
const CLEAN = "document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('#toasts').replaceChildren();", VERSION = JSON.stringify({ id: '1.21.1', assetIndex: { id: 'x' }, downloads: {}, libraries: [], javaVersion: { majorVersion: 21 } });
const games = () => [...part('core').live.games.keys()].join(), log = (data, name) => { try { return read(data, 'logs/' + name); } catch { return ''; } }, down = async (win, id) => { await call(win, 'game:stop', id); must(await until(() => !part('core').live.games.has(id)), 'не остановилась ' + id); };
const press = (win, id) => js(win, `state.sel='${id}';renderProfiles();return [$('#playbtn').textContent,document.querySelectorAll('#profiles .running').length,$('#playbtn').disabled].join()`);

module.exports = [
  ['_первая', async ({ win, data }) => {
    for (const id of ['g1', 'g2', 'g3', 'g4']) build(id, { name: 'Игра ' + id, loader: 'vanilla', settings: { ram: 3 } }), put(data, `instances/${id}/options.txt`); put(data, 'versions/1.21.1/1.21.1.json', VERSION);
    must(!(await call(win, 'game:launch', 'g1'))?.refused, 'g1'); must(await until(() => part('core').live.games.get('g1')?.from), 'не пошла'); await js(win, "apply(await call('state'))"); must(await press(win, 'g1') === 'Остановить,1,false' && await press(win, 'g2') === 'Играть,1,false', await press(win, 'g2'));
    must(/уже запущена/.test((await call(win, 'game:launch', 'g1')).refused), 'та же сборка дважды');
  }],
  ['_вторая', async ({ win, data }) => {
    const asked = await js(win, `${HELP}${CLEAN}state.sel='g2';renderProfiles();$('#playbtn').click();await until(()=>$('#askDlg').open);const t=$('#askText').textContent;$('#askCancel').click();await wait(400);return [t,state.launching]`); must(/«Игра g1».*до 6 ГБ/.test(asked[0]) && !asked[1] && games() === 'g1', asked);
    await js(win, `${HELP}$('#playbtn').click();await until(()=>$('#askDlg').open);$('#askOk').click();await until(()=>state.games.length===2)`); must(await until(() => part('core').live.games.get('g2')?.from, 15000), await js(win, "return ['вторая не пошла',$('#preflightDlg').open&&$('#preflightList').textContent,$('#crashDlg').open&&$('#crashSummary').textContent].join()")); must(await press(win, 'g2') === 'Остановить,2,false' && await press(win, 'g3') === 'Играть,2,false', await press(win, 'g2'));
    must(/^MC 1\.21\.1/.test(log(data, 'latest.log')) && /^MC 1\.21\.1/.test(log(data, 'latest-2.log')) && /127\.0\.0\.1/.test(log(data, 'latest-2.log')), log(data, 'latest-2.log')); const list = JSON.parse(read(data, 'running.json')); must(list.map(x => x.id + x.log).join() === 'g1latest.log,g2latest-2.log' && list.every(x => x.pid > 0), list);
    must((await call(win, 'state')).games.join() === 'g1,g2' && part('core').live.activeGamePresence.id === 'g2', 'кто виден друзьям');
  }],
  ['many_two', async ({ win }) => js(win, `${CLEAN}document.querySelector('nav [data-tab=play]').click();state.sel='g1';renderProfiles()`), 400],
  ['_предел', async ({ win }) => {
    must(!(await call(win, 'game:launch', 'g3'))?.refused && await until(() => part('core').live.games.get('g3')?.from), 'третья'); must(/Больше трёх/.test((await call(win, 'game:launch', 'g4')).refused), 'четвёртая'); await down(win, 'g3'); must(games() === 'g1,g2', games());
    for (const [ch, arg] of [['profile:del', { id: 'g1', deleteFiles: true }], ['backup:create', 'g2'], ['profile:duplicate', 'g1']]) must((await call(win, ch, arg)).refused, 'файлы под игрой: ' + ch);
  }],
  ['_мир', async ({ win, data }) => {
    const { live } = part('core'); await js(win, "window.lan=[];api.on('world:lan',x=>lan.push(x.pid+x.open));socialConnected=false"); const say = (id, text) => fs.appendFileSync(live.games.get(id).log, text + '\n'), seen = () => js(win, 'return lan.join()'), told = text => until(async () => await seen() === text, 4000);
    say('g1', '[Render thread/INFO]: Started serving on 25570'); must(await until(() => live.lanId === 'g1', 9000), 'мир не замечен'); must(await told('g1true') && live.activeGamePresence.id === 'g1', await seen()); say('g2', '[Render thread/INFO]: Started serving on 25571'); await wait(3600); must(live.lanId === 'g1' && await seen() === 'g1true', 'второй мир перебил первый: ' + await seen());
    must((await call(win, 'world:metadata', { pid: 'g2' })).port === 25571 && (await call(win, 'world:metadata', { pid: 'g1' })).port === 25570, 'порты перепутаны'); say('g1', '[Server thread/INFO]: Stopping singleplayer server'); must(await until(() => live.lanId === 'g2', 9000), 'очередь не дошла'); must(await told('g1true,g1false,g2true') && live.activeGamePresence.id === 'g2', await seen());
  }],
  ['_закрыл_одну', async ({ win, data }) => {
    const { live, cfg } = part('core'); await js(win, 'window.ends=[];api.on("closed",x=>ends.push(x.id+x.stopped))'); win.hide(); await down(win, 'g1'); await wait(500); must(!win.isVisible(), 'выскочил поверх игры'); must(live.activeGamePresence.id === 'g2' && live.lanId === 'g2' && games() === 'g2' && JSON.parse(read(data, 'running.json')).map(x => x.id).join() === 'g2', games());
    must(cfg.profiles.find(p => p.id === 'g1').playSeconds > 0 && !cfg.profiles.find(p => p.id === 'g2').playSeconds, 'время'); must(await js(win, 'return ends.join()') === 'g1true', 'чей конец');
    const second = log(data, 'latest-2.log').length; must(!(await call(win, 'game:launch', 'g1'))?.refused && await until(() => live.games.get('g1')?.from), 'снова'); must(live.games.get('g1').log.endsWith('latest.log') && log(data, 'latest-2.log').length >= second, 'журналы');
  }],
  ['_сбой', async ({ win, data }) => {
    const { live } = part('core'); win.show(); await js(win, CLEAN); fs.appendFileSync(live.games.get('g2').log, 'Exception in thread "main" java.lang.OutOfMemoryError: Java heap space\n'); live.games.get('g2').proc.kill(); must(await until(() => js(win, "return $('#crashDlg').open"), 8000), 'сбой не замечен'); const text = await js(win, "return $('#crashSummary').textContent"); must(/лимит памяти/.test(text), text); must(games() === 'g1' && !live.lanId, games());
    const clean = await call(win, 'crash:analyze', { id: 'g1', code: 1 }); must(clean.category !== 'memory', clean); await js(win, CLEAN); await down(win, 'g1'); must(win.isVisible() && !has(data, 'running.json') && !(await call(win, 'state')).games.length, 'после последней');
  }],
  ['_копии_обеих', async ({ data }) => {
    const { copyWorlds, stop } = part('autocopy'), { cfg } = part('core'), p = id => cfg.profiles.find(x => x.id === id);
    for (const id of ['g3', 'g4']) put(data, `instances/${id}/saves/Мир ${id}/level.dat`); const since = Date.now() - 1000, made = await Promise.all([copyWorlds(p('g3'), since, { rest: 300 }), copyWorlds(p('g4'), since, { rest: 100 })]); must(made.join() === '1,1', made);
    for (const id of ['g3', 'g4']) put(data, `instances/${id}/saves/Второй ${id}/level.dat`); const two = [copyWorlds(p('g3'), since, { rest: 3000 }), copyWorlds(p('g4'), since, { rest: 3000 })]; await wait(100); await stop(); must((await Promise.all(two)).join() === '0,0', 'не прервалось');
  }],
  ['_смена_мира', async ({ win }) => { const r = await js(win, `const said=[],on=e=>{if(e.detail?.type==='world-sharing')said.push(e.detail.active)};window.addEventListener('osy-social',on);const c={gamePresence:{playing:true,id:'g1',worldAvailable:true},_trackPresence(){}},p=osyWorld.stop(c);c.gamePresence={playing:true,id:'g2',worldAvailable:true};await p;window.removeEventListener('osy-social',on);return [said.join(),c.gamePresence.worldAvailable]`); must(r.join() === ',true', r); }],
  ['_узнал', async ({ win, data }) => {
    const { live } = part('core'), { adoptGame } = part('launch'), kids = [0, 1].map(() => cp.spawn('ping', ['-n', '60', '127.0.0.1'], { windowsHide: true, stdio: 'ignore' })); await Promise.all(kids.map(k => new Promise(r => k.once('spawn', r))));
    try {
      put(data, 'running.json', JSON.stringify([{ pid: kids[0].pid, id: 'g1', at: Date.now(), log: 'latest.log' }, { pid: kids[1].pid, id: 'g2', at: Date.now(), log: '..\\config.json' }, { pid: 4, id: 'нет', at: 1 }])); must(await adoptGame() && games() === 'g1,g2', games()); must(live.games.get('g2').log.endsWith('latest.log'), live.games.get('g2').log); must(await until(async () => (await js(win, 'return state.games.length')) === 2), 'окно не знает');
      await down(win, 'g1'); must(games() === 'g2' && JSON.parse(read(data, 'running.json')).map(x => x.id).join() === 'g2', games()); await down(win, 'g2'); must(!has(data, 'running.json'), 'запись осталась');
      const old = cp.spawn('ping', ['-n', '60', '127.0.0.1'], { windowsHide: true, stdio: 'ignore' }); kids.push(old); await new Promise(r => old.once('spawn', r)); put(data, 'running.json', JSON.stringify({ pid: old.pid, id: 'g3', at: Date.now() })); must(await adoptGame() && games() === 'g3', 'прежняя запись'); await down(win, 'g3'); must(!await js(win, "return $('#crashDlg').open"), 'показан сбой');
    } finally { for (const k of kids) k.kill(); }
  }],
];
