const fs = require('fs'), path = require('path'), net = require('net'), crypto = require('crypto'), dgram = require('dgram');
const dir = path.join(__dirname, '..', 'out', 'sync-pair'); fs.mkdirSync(dir, { recursive: true });
const f = n => path.join(dir, n), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 40000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return 'TIMEOUT'; await wait(300); } };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const online = ({ win }) => until(() => js(win, 'return socialConnected && osySocial.connected && osySocial.profile.friend_code'));
const LYNX = `const dots=async u=>{const i=new Image();i.src=u;await i.decode();const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(i,0,0);return g.getImageData(0,0,64,64).data},apart=async(a,b)=>{const x=await dots(a),y=await dots(b);let m=0;for(let i=0;i<x.length;i++)if(x[i|3]>200)m=Math.max(m,Math.abs(x[i]-y[i]));return m},lynx=osySkin.starter('Рысь'),x=socialItems[0],worn=x?.card&&osyPlayer.friendLook(x),same=!!worn&&await apart(worn.skin,lynx)<4;`
let server, conns = 0;
const A = [
  ['_online', async c => { const code = await online(c); fs.writeFileSync(f('codeA'), code); return code; }],
  ['_incoming', async c => until(() => js(c.win, `const i=socialItems.find(x=>x.kind==='incoming'); return i&&[i.nick,i.card&&i.card.status]`), 60000)],
  ['_accept', async c => js(c.win, `document.querySelector('nav [data-tab=friends]').click(); await new Promise(r=>setTimeout(r,1500)); document.querySelector('[data-social-accept]').click(); await new Promise(r=>setTimeout(r,1500)); return socialItems.map(x=>[x.kind,x.nick,x.online])`)],
  ['_mc', async c => { server = net.createServer(s => { conns++; s.on('error', () => {}); s.pipe(s); }); await new Promise(r => server.listen(0, '127.0.0.1', r)); c.port = server.address().port;
    await js(c.win, `await call('game:launch','a1')`); await wait(2500);
    fs.appendFileSync(path.join(c.data, 'logs', 'latest.log'), `[21:00:00] [Server thread/INFO]: Started serving on ${c.port}\n`); fs.writeFileSync(f('mc'), '1'); return c.port; }],
  ['_shared', async c => until(() => js(c.win, `return osySocial.gamePresence.worldAvailable && [osySocial.gamePresence.pack.port, document.querySelector('#worldShareStatus').textContent]`))],
  ['_dress', async c => js(c.win, `const skin=osySkin.starter('Рысь');document.querySelector('nav [data-tab=skin]').click();await osyLook.goTo('launcher');const r=await api.invoke('skin:put',{dataUrl:skin,variant:'slim',where:'launcher'});apply(r.state);osyPlayer.publish();localStorage.setItem('t0',Date.now());return state.look.skin===skin`)],
  ['_seen', async () => until(() => fs.existsSync(f('dressed')) && fs.readFileSync(f('dressed'), 'utf8'), 40000)],
  ['_big', async c => js(c.win, `const card=osyProfileCard,noise=n=>{let s='';while(s.length<n)s+=Math.random().toString(36).slice(2);return s.slice(0,n)};window.testArt='data:image/jpeg;base64,'+noise(39996);const a='data:image/png;base64,'+noise(28000);window.osyProfileCard=()=>({...card(),banner:'image',bannerImg:testArt,avatar:a,status:'большая карточка'});osySocial.refreshCard();return testArt.length`)],
  ['_bigSeen', async () => until(() => fs.existsSync(f('big')) && fs.readFileSync(f('big'), 'utf8'), 60000)],
  ['_friendsTab', async c => js(c.win, `await showFriends(); await new Promise(r=>setTimeout(r,800)); return ['still open', osySocial.gamePresence.worldAvailable]`)],
  ['_guest', async c => until(() => js(c.win, `return osyWorld.guests()`), 60000)],
  ['_chat', async c => until(() => js(c.win, `const b=socialItems[0]; return (await osySocial.history(b.id)).map(m=>[m.me,m.text])[0]`), 60000)],
  ['_waitB', async () => until(() => fs.existsSync(f('rejoined')), 90000)],
  ['_conns', async c => [conns, await js(c.win, 'return osyWorld.guests()')]],
  ['_closeWorld', async c => { fs.appendFileSync(path.join(c.data, 'logs', 'latest.log'), '[21:10:00] [Server thread/INFO]: Stopping singleplayer server as player logged out\n'); return until(() => js(c.win, 'return !osySocial.gamePresence.worldAvailable')); }],
  ['_removed', async c => until(() => js(c.win, 'return socialItems.length===0 && "removed on both sides"'), 60000)],
];
function beacon() {
  return new Promise(resolve => { const s = dgram.createSocket({ type: 'udp4', reuseAddr: true }); const t = setTimeout(() => { s.close(); resolve(null); }, 8000);
    s.on('message', (m, r) => { const port = /\[AD\](\d+)/.exec(m); if (!port || !/Выживание/.test(m)) return; clearTimeout(t); s.close(); resolve({ ip: r.address, port: +port[1], text: m.toString() }); });
    s.bind(4445, () => { try { s.addMembership('224.0.2.60'); } catch (e) { console.log(e.message); } }); });
}
function echo(host, port, size) {
  return new Promise(resolve => { const out = crypto.randomBytes(size), h = crypto.createHash('sha1'); let got = 0; const t0 = Date.now(); const s = net.connect(port, host);
    const t = setTimeout(() => { s.destroy(); resolve(`TIMEOUT got ${got}/${size}`); }, 45000);
    s.on('connect', () => s.write(out)); s.on('error', e => { clearTimeout(t); resolve('ERR ' + e.message + ' got ' + got); });
    s.on('data', d => { got += d.length; h.update(d); if (got >= size) { clearTimeout(t); s.end(); resolve([h.digest('hex') === crypto.createHash('sha1').update(out).digest('hex') ? 'identical' : 'DIFF', size, (Date.now() - t0) + 'ms']); } }); });
}
const B = [
  ['_clock', async c => { const d = c.win.webContents.debugger; d.attach('1.3'); await d.sendCommand('Page.enable'); await d.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: '{const R=Date;window.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+420000)}static now(){return R.now()+420000}}}' }); c.win.webContents.reload(); await wait(4000); return js(c.win, 'return Math.round((Date.now()-performance.timeOrigin-performance.now())/1000)'); }],
  ['_online', online],
  ['_badcode', async c => js(c.win, `const r=[]; for (const x of ['ABC','3A7F91C042','ZZZZ-ZZZZ-ZZZZ-ZZZZ',osySocial.profile.friend_code]) await osySocial.sendRequest(x).catch(e=>r.push(e.message)); return r`)],
  ['_add', async c => { const code = await until(() => fs.existsSync(f('codeA')) && fs.readFileSync(f('codeA'), 'utf8')); return js(c.win, `document.querySelector('nav [data-tab=friends]').click(); document.querySelector('#socialFriendCode').value=${JSON.stringify(code.toLowerCase())}; document.querySelector('#socialAddFriend').click(); await new Promise(r=>setTimeout(r,2500)); return [document.querySelector('#status').textContent, socialItems.map(x=>[x.kind,x.nick])]`); }],
  ['_friend', async c => until(() => js(c.win, `const x=socialItems.find(i=>i.kind==='friend'&&i.online); return x&&[x.nick,x.card&&x.card.hours,x.card&&x.card.week]`), 60000)],
  ['n1friends', ''],
  ['_profile', async c => js(c.win, `osyPlayer.open(socialItems[0]); await new Promise(r=>setTimeout(r,1000))`)],
  ['n2friendprofile', ''],
  ['_world', async c => until(() => js(c.win, `const x=socialItems.find(i=>i.worldAvailable); return x&&[x.gameProfile,x.pack.port]`), 90000)],
  ['_dressed', async c => { const t = Date.now(), r = await until(() => js(c.win, LYNX + 'return same&&worn.slim&&x.card.skin!==worn.skin'), 40000); fs.writeFileSync(f('dressed'), String(r)); return [r, Date.now() - t]; }],
  ['_bigCard', async c => { const r = await until(() => js(c.win, LYNX + "return same&&x.card?.status==='большая карточка'&&x.card.bannerImg.length>39000&&[x.card.bannerImg.length,x.card.avatar.length]"), 60000); fs.writeFileSync(f('big'), JSON.stringify(r)); return r; }],
  ['n3home', `document.querySelector('nav [data-tab=play]').click()`, 1200],
  ['_join', async c => { js(c.win, `joinFriend(socialItems[0].id)`).catch(e => console.log(e)); return until(() => js(c.win, `return (!document.querySelector('#joinDlg').open || document.querySelector('#joinNote').classList.contains('danger')) && [document.querySelector('#joinNote').textContent, state.profiles.map(p=>p.name)]`), 90000); }],
  ['_tunnel', async c => { const b = await beacon(); if (!b) return 'no beacon'; c.b = b; return [b, 'server' in global.lastLaunch, await echo(b.ip, b.port, 1000), await echo(b.ip, b.port, 4e6), await Promise.all([echo(b.ip, b.port, 800000), echo(b.ip, b.port, 800000)])]; }],
  ['_chat', async c => js(c.win, `await openChat(socialItems[0].id); document.querySelector('#chatInput').value='привет <b>'; await sendChat(); const t=document.querySelector('#chatLog').innerText; document.querySelector('#chatDlg').close(); return t`)],
  ['_drop', async c => { await js(c.win, `await call('game:stop'); await new Promise(r=>setTimeout(r,2500))`); return js(c.win, `return [state.playing, socialItems[0].worldAvailable]`); }],
  ['_rejoin', async c => { js(c.win, `joinFriend(socialItems[0].id)`).catch(e => console.log(e)); await wait(1000); const r = await until(() => js(c.win, `return (!document.querySelector('#joinDlg').open || document.querySelector('#joinNote').classList.contains('danger')) && document.querySelector('#joinNote').textContent+'|'+state.profiles.length`), 60000); const b = await beacon(); return [r, b && await echo(b.ip, b.port, 300000)]; }],
  ['_mark', async () => { fs.writeFileSync(f('rejoined'), '1'); }],
  ['_closed', async c => until(() => js(c.win, `return socialItems[0] && !socialItems[0].worldAvailable && 'world closed seen'`), 60000)],
  ['_remove', async c => js(c.win, `await call('game:stop'); await osySocial.remove(socialItems[0]); await new Promise(r=>setTimeout(r,3000)); return socialItems.length`), 3000],
];
module.exports = process.env.OSY_WHO === 'A' ? A : B;
