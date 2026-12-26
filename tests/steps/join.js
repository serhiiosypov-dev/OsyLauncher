const fs = require('fs'), net = require('net'), path = require('path');
const project = path.join(__dirname, '..', '..'), part = require('../stand').part;
const must = (ok, text) => { if (!ok) throw new Error(typeof text === 'string' ? text : JSON.stringify(text)); };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const call = (win, ch, arg) => js(win, `return api.invoke(${JSON.stringify(ch)},${JSON.stringify(arg)})`).catch(error => ({ refused: String(error.message).replace(/^.*?Error: /, '') }));
const until = async (f, ms = 9000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return false; await new Promise(r => setTimeout(r, 100)); } };

const OLD = { j7: '1.7.10', j12: '1.12.2', j16: '1.16.5' };
const say = (id, text) => fs.appendFileSync(part('core').live.games.get(id).log, text + '\n');
const open = port => new Promise(resolve => { const s = net.connect(port, '127.0.0.1', () => setTimeout(() => { s.destroy(); resolve(true); }, 100)); s.on('error', () => resolve(false)); });
const lines = n => Array.from({ length: n }, (_, i) => `[12:00:01] [main/INFO]: Loading for game Minecraft, часть ${i}`).join('\n');
const started = (options, who = 'Tester') => `[MCLC]: Launching with arguments ${[...options.customArgs, '-cp', 'C:\\libraries\\org\\apache\\commons\\commons-lang3\\3.5\\commons-lang3-3.5.jar;io\\netty\\netty-all-4.1.25.Final.jar', 'net.minecraft.client.main.Main', '--username', who, ...(options.customLaunchArgs || [])].join(' ')}`;
const version = (data, mc) => { const file = path.join(data, 'versions', mc, mc + '.json'); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ id: mc, assetIndex: { id: 'x' }, downloads: {}, libraries: [] })); };
let port = 0; const runs = {};
const start = async (win, id, server, lan = true) => { global.lastLaunch = null; const r = await call(win, 'game:launch', { id, server, lan }); must(!r?.refused, r?.refused); must(await until(() => part('core').live.games.get(id)?.from), id + ' не пошла'); return runs[id] = global.lastLaunch; };

const quit = async (win, ...ids) => { for (const id of ids) await call(win, 'game:stop', id); must(await until(() => !ids.some(id => part('core').live.games.has(id))), 'не остановились: ' + ids); };

module.exports = [
  ['_гость', async ({ win, data, wait }) => {
    const { cfg } = part('core'); for (const [id, mc] of Object.entries(OLD)) { cfg.profiles.push({ id, name: 'Друг ' + mc, mc, type: 'release', loader: 'vanilla', friend: 'x:' + id }); fs.mkdirSync(path.join(data, 'instances', id), { recursive: true }); version(data, mc); }
    await js(win, "window.lan=[];window.shares=[];api.on('world:lan',x=>lan.push(x.pid+x.open));addEventListener('osy-social',e=>{if(e.detail.type==='world-sharing')shares.push(e.detail.active)});const c=osySocial;c._require=()=>{};c._trackPresence=()=>{};window.online=setInterval(()=>{socialConnected=true;c.connected=true},50)");
    port = (await call(win, 'rtc:client-listen', { motd: 'Друг' })).port; must(port > 0 && await open(port), 'вход не открылся');
    for (const id of Object.keys(OLD)) { const o = await start(win, id, `127.0.0.1:${port}`); must(o.customLaunchArgs?.join(' ') === `--server 127.0.0.1 --port ${port}`, o.customLaunchArgs); say(id, started(o)); }
    await wait(3600); must(await js(win, 'return lan.join()') === '', 'свой мир выдуман: ' + await js(win, 'return lan.join()'));
    for (const id of Object.keys(OLD)) say(id, lines(60)); await wait(3600);
    must(await js(win, "return lan.join()+'|'+shares.join()") === '|', 'мир объявлен: ' + await js(win, "return lan.join()+'|'+shares.join()")); must(await open(port), 'вход к другу закрыт');
    return Object.values(OLD).join();
  }],
  ['_свой_мир', async ({ win }) => {
    say('j16', '[12:30:00] [main/INFO]: Started serving on 61811'); must(await until(() => js(win, "return lan.join()==='j16true'"), 7000), await js(win, 'return lan.join()')); must((await call(win, 'world:metadata', { pid: 'j16' })).port === 61811, 'порт своего мира');
    say('j16', '[12:40:00] [Server thread/INFO]: Stopping server'); must(await until(() => js(win, "return lan.join()==='j16true,j16false'"), 7000), await js(win, 'return lan.join()')); await js(win, 'clearInterval(online);socialConnected=false');
    say('j12', '[12:41:00] [Client thread/INFO] [lanplus]: LAN world is ready, port 40123'); must(await until(() => js(win, "return lan.at(-1)==='j12true'"), 7000), await js(win, 'return lan.join()')); must((await call(win, 'world:metadata', { pid: 'j12' })).port === 40123, 'порт необычной сборки');
    await quit(win, ...Object.keys(OLD));
  }],
  ['_старый_хозяин', async ({ win, wait }) => {
    await js(win, 'lan.length=0'); const chat = `[13:00:00] [Client thread/INFO]: [CHAT] ${Buffer.from('cbeee0ebfcede0ff20e8e3f0e020f0e0e7ece5f9e5ede020ede020eff0f2f3', 'hex').toString('utf8')}`;
    for (const [id, port] of [['j7', 52013], ['j12', 52014]]) { await start(win, id, ''); say(id, lines(5)); say(id, `[13:00:00] [Client thread/INFO]: Started on ${port}\n${chat} ${port}`); }
    must(await until(() => js(win, "return lan.join()==='j7true'"), 7000), 'мир не замечен: ' + await js(win, 'return lan.join()')); must((await call(win, 'world:metadata', { pid: 'j7' })).port === 52013 && (await call(win, 'world:metadata', { pid: 'j12' })).port === 52014, 'порты');
    say('j7', lines(80)); await wait(3600); must(await js(win, 'return lan.join()') === 'j7true', 'мир потерян: ' + await js(win, 'return lan.join()'));
    say('j7', '[13:10:00] [Server thread/INFO]: Stopping singleplayer server as player logged out'); must(await until(() => js(win, "return lan.join()==='j7true,j7false,j12true'"), 7000), await js(win, 'return lan.join()'));
    await quit(win, 'j7', 'j12');
  }],
  ['_сервер', async ({ win, wait }) => {
    await js(win, 'lan.length=0'); const o = await start(win, 'j16', 'play.example.com:25570', false); must(o.customLaunchArgs.join(' ') === '--server play.example.com --port 25570' && !o.customArgs.includes('-Dosy.lan=true'), o.customLaunchArgs);
    say('j16', started(o, 'Milana')); say('j16', '[12:00:02] [main/INFO] [cpw.mods.modlauncher.Launcher/MODLAUNCHER]: ModLauncher running: args [--username, Milana, --version, 1.16.5-forge, --server, play.example.com, --port, 25570, --launchTarget, fmlclient]');
    await wait(3600); must(await js(win, 'return lan.join()') === '', 'сервер принят за свой мир: ' + await js(win, 'return lan.join()')); await call(win, 'game:stop', 'j16'); must(await until(() => !part('core').live.games.size), 'не остановилась');
  }],
  ['_чат', async ({ win, wait }) => {
    await js(win, 'lan.length=0'); await start(win, 'j16', ''); await start(win, 'j12', ''); const seen = () => js(win, 'return lan.join()');
    for (const text of ['[main/INFO]: [CHAT] <Петя> Local game hosted on port 25565', '[Server thread/INFO]: <Петя> hosted on port 25566', '[Render thread/INFO]: [System] [CHAT] [Петя: Local game hosted on port 25567]', '[main/INFO]: [CHAT] VIP Петя » LAN port 25568', '[Render thread/INFO]: [CHAT] <Петя> Domain assigned: evil.e4mc.link']) { say('j16', '[12:00:00] ' + text); say('j12', '[12:00:00] ' + text); }
    await wait(3400); must(await seen() === '', 'мир из чата: ' + await seen()); say('j16', '[12:01:00] [main/INFO]: Started serving on 50321'); must(await until(async () => await seen() === 'j16true', 7000), await seen());
    for (const text of ['[main/INFO]: [CHAT] <Петя> stopping server in 5 min', '[Server thread/INFO]: <Петя> Stopping server', '[Server thread/INFO]: [Not Secure] <Петя> stopping singleplayer server', '[Server thread/INFO] [minecraft/MinecraftServer]: <Петя> stopping server', '[Server thread/INFO] (Minecraft) <Петя> stopping server', '[Server thread/INFO]: [Петя] stopping server', '[Server thread/INFO]: * Петя stopping server', '[main/INFO]: [CHAT] Петя whispers to you: stopping server']) say('j16', '[12:02:00] ' + text);
    await wait(3400); must(await seen() === 'j16true', 'мир закрыт словами из чата: ' + await seen()); must((await call(win, 'world:metadata', { pid: 'j16' })).port === 50321, 'порт');
    say('j16', '[12:03:00] [Server thread/INFO] [minecraft/MinecraftServer]: Stopping server'); must(await until(async () => await seen() === 'j16true,j16false', 7000), await seen()); say('j12', '[12:04:00] [Client thread/INFO]: [CHAT] Local game hosted on port 52020'); must(await until(async () => await seen() === 'j16true,j16false,j12true', 7000), 'сообщение самой игры: ' + await seen()); await quit(win, 'j12', 'j16');
  }],
  ['_какая_игра', async ({ win }) => {
    const r = await js(win, `const pack={hostName:'Петя',name:'Моя',build:'b1',mc:'1.16.5',loader:'fabric'},p=(id,x)=>({id,mc:'1.16.5',loader:'fabric',...x}),of=(list,more)=>{const r=osyWorld.plan({...pack,...more},'друг',{games:list.map(x=>x.id),profiles:list});return r.ready?r.ready.id:'рядом'};
      const his=p('его',{friend:'Петя:Моя',friendId:'друг',friendBuild:'b1'}),other=p('другая',{friend:'Петя:Вторая',friendId:'друг',friendBuild:'b2'}),old=p('давняя',{friend:'Петя:Моя',friendId:'друг'}),own=p('своя'),bare=p('пустая',{loader:'vanilla'});
      return [of([]),of([own]),of([own,his]),of([other]),of([old]),of([bare]),of([bare],{loader:'vanilla'}),of([own],{loader:'vanilla'}),of([p('форж',{loader:'forge'})],{loader:'vanilla'}),of([p('1.20',{mc:'1.20.1',loader:'vanilla'})],{loader:'vanilla'}),of([his],{build:''})].join()`);
    must(r === 'рядом,рядом,его,рядом,давняя,рядом,пустая,своя,рядом,рядом,его', r);
  }],
  ['_рядом', async ({ win, data }) => {
    const { live, cfg } = part('core'); await start(win, 'j12', ''); await js(win, `apply(await call('state'));localStorage.setItem('osy-bell','[]');bellItems=[];window.realRTC=RTCPeerConnection;
      window.RTCPeerConnection=class{constructor(){this.connectionState='new'}createDataChannel(){const c={};setTimeout(()=>{this.connectionState='connected';c.onopen?.()},30);return c}async createOffer(){return{}}async setLocalDescription(){this.localDescription={toJSON:()=>({})}}close(){}};
      const c=osySocial,id='f'.repeat(64);window.realSignal=c.signal;c.isFriend=()=>true;c.signal=(to,type,d)=>{if(type==='pack-ask')setTimeout(()=>osyWorld.onSignal(c,to,'pack',{q:d.q,pack:{hostName:'Петя',name:'Старая',build:'p1',mc:'1.7.10',type:'release',loader:'vanilla',versions:[],omittedMods:5,made:1}}),20);return Promise.resolve()};
      socialItems=[{kind:'friend',id,nick:'Петя',online:true,playing:true,worldAvailable:true,pack:{hostName:'Петя',name:'Старая',build:'p1',mc:'1.7.10',loader:'vanilla',versions:[],omittedMods:5}}];window.go=()=>joinFriend(id)`);
    must(await js(win, "go();await new Promise(r=>setTimeout(r,300));const t=$('#askDlg').open&&$('#askText').textContent;$('#askCancel').click();await new Promise(r=>setTimeout(r,300));return !!t&&/«Друг 1\\.12\\.2»/.test(t)&&!$('#joinDlg').open"), 'не спросил про память'); must(live.games.size === 1, 'запустил без спроса');
    await js(win, "go();await new Promise(r=>setTimeout(r,300));$('#askOk').click()"); must(await until(() => live.games.size === 2 && [...live.games.values()].every(g => g.from)), 'рядом не запустилась: ' + await js(win, "return $('#joinNote').textContent")); const his = cfg.profiles.find(p => p.friendBuild === 'p1'); must(his?.mc === '1.7.10' && live.games.has(his.id), his);
    const told = await js(win, "return [$('#toasts').textContent,bellItems[0]?.title+'|'+bellItems[0]?.body]"); must(/Не все моды друга/.test(told[0]) && /не с Modrinth: 5/.test(told[1]), told);
    must(await until(() => js(win, "return !$('#joinDlg').open")), 'окно входа'); await js(win, "apply(await call('state'));$('#toasts').replaceChildren();await go()"); must(live.games.size === 2 && await js(win, "return !$('#askDlg').open&&/Мир готов/.test($('#toasts').textContent)"), await js(win, "return $('#toasts').textContent+$('#joinNote').textContent"));
    const tunnel = await call(win, 'rtc:client-listen', { motd: 'x' }); await js(win, "osySocial.gamePresence={playing:true,id:'j12',game:'1.12.2',worldAvailable:true,pack:{}};await osyWorld.stop(osySocial)"); must(await open(tunnel.port), 'вход к другу закрыт вместе со своим миром');
    await js(win, "osySocial.gamePresence={playing:false};await osyWorld.stop(osySocial)"); must(!await open(tunnel.port), 'вход остался открыт'); await quit(win, 'j12', his.id);
    const mods = path.join(data, 'instances', his.id, 'mods'); fs.mkdirSync(mods, { recursive: true }); for (let i = 0; i < 5; i++) fs.writeFileSync(path.join(mods, `свой${i}.jar`), 'x'); await js(win, "apply(await call('state'));$('#toasts').replaceChildren();await go()"); must(await until(() => live.games.has(his.id)) && !/Не все моды/.test(await js(win, "return $('#toasts').textContent")), 'предупредил зря');
    await js(win, 'await osyWorld.cancel();window.RTCPeerConnection=realRTC;osySocial.signal=realSignal;delete osySocial.isFriend;socialItems=[]'); await quit(win, his.id);
  }],
  ['_тестовые', async ({ win, data }) => {
    const { cfg } = part('core'), p = cfg.profiles.find(x => x.id === 'j7'), was = p.mc, got = [];
    for (const mc of ['19w14b', '23w13a_or_b', '23w14a', '24w14potato', '3D Shareware v1.34', '1.RV-Pre1', '1.19.4-pre2', '1.20-pre1', '1.20', '26.4-snapshot-1']) { p.mc = mc; version(data, mc); const o = await start(win, 'j7', 'play.example.com:25570', false); got.push(o.quickPlay ? 'н' : o.customLaunchArgs ? 'с' : '?'); await quit(win, 'j7'); }
    p.mc = was; must(got.join('') === 'ссннсссннн', got.join(''));
  }],
  ['_окно', async ({ win, wait }) => {
    await start(win, 'j16', ''); say('j16', '[12:01:00] [main/INFO]: Started serving on 50322'); const { live } = part('core'); must(await until(() => live.lanId === 'j16', 7000), 'мир не замечен'); await js(win, 'sessionStorage.clear()');
    const again = async () => { win.webContents.reload(); await wait(500); must(await until(() => js(win, "return typeof lanWorld==='string'&&state.profiles.length>2").catch(() => false), 12000), 'окно не открылось'); await wait(700); return js(win, "window.shared=[];osySocial.startWorldShare=async id=>{shared.push(id);osySocial.gamePresence={...osySocial.gamePresence,worldAvailable:true};return{omittedMods:0}};const g=osySocial.gamePresence;dispatchEvent(new CustomEvent('osy-social',{detail:{type:'status',status:{connected:true}}}));await new Promise(r=>setTimeout(r,200));return [lanWorld,shared.join(),state.playing,g.playing&&g.id].join('|')"); };
    const first = await again(); must(first === 'j16|j16|j16|j16', first); await js(win, "osySocial.stopWorldShare=async()=>{osySocial.gamePresence.worldAvailable=false};$('#worldShare').click();await new Promise(r=>setTimeout(r,200))"); const second = await again(); must(second === '||j16|j16', second);
    say('j16', '[12:05:00] [Server thread/INFO]: Stopping server'); must(await until(() => !live.lanId, 7000), 'не закрылся'); say('j16', '[12:06:00] [main/INFO]: Started serving on 50323'); must(await until(() => js(win, "return lanWorld==='j16'"), 7000), 'новый мир не показан'); await quit(win, 'j16');
  }],
  ['_права', async ({ win, data }) => {
    const { cfg } = part('core'), p = cfg.profiles.find(x => x.id === 'j16'), hosts = o => o.customArgs.filter(a => a.startsWith('-Dminecraft.api.')), quit = async () => { await call(win, 'game:stop', 'j16'); must(await until(() => !part('core').live.games.size), 'не остановилась'); };
    for (const [mc, count] of [['1.16.5', 4], ['1.16.4', 4], ['1.16.3', 0], ['1.17.1', 0], ['1.21.1', 0]]) {
      Object.assign(p, { mc }); version(data, mc); const got = hosts(await start(win, 'j16')); must(got.length === count, [mc, got]); if (count) must(got.includes('-Dminecraft.api.services.host=https://offline.invalid') && got.includes('-Dminecraft.api.session.host=https://sessionserver.mojang.com') && got.includes('-Dminecraft.api.auth.host=https://authserver.mojang.com') && got.includes('-Dminecraft.api.account.host=https://api.mojang.com'), got); await quit();
    }
    const { net } = require('../stand').E, before = cfg.account, was = [net.fetch, global.fetch]; net.fetch = global.fetch = async () => { throw new TypeError('fetch failed'); }; p.mc = '1.16.5';
    cfg.account = { type: 'ms', name: 'Licensed', uuid: 'a'.repeat(32), refreshEncrypted: await part('account').lock('ключ') };
    try { const got = hosts(await start(win, 'j16')); must(!got.length, got); await quit(); } finally { cfg.account = before; [net.fetch, global.fetch] = was; }
  }],
];
