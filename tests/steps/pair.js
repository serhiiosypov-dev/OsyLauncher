const fs = require('fs'), path = require('path'), net = require('net'), crypto = require('crypto'), dgram = require('dgram');
const dir = path.join(__dirname, '..', 'out', 'sync'); fs.mkdirSync(dir, { recursive: true });
const f = n => path.join(dir, n), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 40000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return 'TIMEOUT'; await wait(300); } };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const online = ({ win }) => until(() => js(win, 'return socialConnected && osySocial.connected && osySocial.profile.friend_code'));
let server, conns = 0;
const A = [
  ['_online', async c => { const code = await online(c); fs.writeFileSync(f('codeA'), code); return code; }],
  ['_incoming', async c => until(() => js(c.win, `const i=socialItems.find(x=>x.kind==='incoming'); return i&&[i.nick,i.card&&i.card.status]`), 60000)],
  ['_accept', async c => js(c.win, `document.querySelector('nav [data-tab=friends]').click(); await new Promise(r=>setTimeout(r,1500)); document.querySelector('[data-social-accept]').click(); await new Promise(r=>setTimeout(r,1500)); return socialItems.map(x=>[x.kind,x.nick,x.online])`)],
  ['_mc', async c => { server = net.createServer(s => { conns++; s.on('error', () => {}); s.pipe(s); }); await new Promise(r => server.listen(0, '127.0.0.1', r)); c.port = server.address().port;
    await js(c.win, `await call('game:launch','a1')`); await wait(2500);
    fs.appendFileSync(path.join(c.data, 'logs', 'latest.log'), `[21:00:00] [Server thread/INFO]: Started serving on ${c.port}\n`); fs.writeFileSync(f('mc'), '1'); return c.port; }],
  ['_shared', async c => until(() => js(c.win, `return osySocial.gamePresence.worldAvailable && [osySocial.gamePresence.pack.port, document.querySelector('#worldShareStatus').textContent]`))],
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
  ['_online', online],
  ['_badcode', async c => js(c.win, `const r=[]; for (const x of ['ABC','3A7F91C042','ZZZZ-ZZZZ-ZZZZ-ZZZZ',osySocial.profile.friend_code]) await osySocial.sendRequest(x).catch(e=>r.push(e.message)); return r`)],
  ['_add', async c => { const code = await until(() => fs.existsSync(f('codeA')) && fs.readFileSync(f('codeA'), 'utf8')); return js(c.win, `document.querySelector('nav [data-tab=friends]').click(); document.querySelector('#socialFriendCode').value=${JSON.stringify(code.toLowerCase())}; document.querySelector('#socialAddFriend').click(); await new Promise(r=>setTimeout(r,2500)); return [document.querySelector('#status').textContent, socialItems.map(x=>[x.kind,x.nick])]`); }],
  ['_friend', async c => until(() => js(c.win, `const x=socialItems.find(i=>i.kind==='friend'&&i.online); return x&&[x.nick,x.card&&x.card.hours,x.card&&x.card.week]`), 60000)],
  ['n1friends', ''],
  ['_profile', async c => js(c.win, `osyPlayer.open(socialItems[0]); await new Promise(r=>setTimeout(r,1000))`)],
  ['n2friendprofile', ''],
  ['_world', async c => until(() => js(c.win, `const x=socialItems.find(i=>i.worldAvailable); return x&&[x.gameProfile,x.pack.port]`), 90000)],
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
