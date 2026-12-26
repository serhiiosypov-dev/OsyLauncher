const fs = require('fs'), path = require('path');
const { makeWorld } = require('../world'), { phases } = require('../duo');
const dir = path.join(__dirname, '..', 'out', 'sync-coop'); fs.mkdirSync(dir, { recursive: true });
const f = n => path.join(dir, n), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 40000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return 'TIMEOUT'; await wait(300); } };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const online = ({ win }) => until(() => js(win, 'return socialConnected && osySocial.connected && osySocial.profile.friend_code'), 60000);
const G = 'const g=osyGame.current();', wild = phases(process.env.OSY_WHO, 'sync-coop/wild', 'c_');
const TOAST = `const t=[...document.querySelectorAll('#toasts .toast')].find(x=>/копать и строить вместе/.test(x.textContent)); if(!t) return false; const txt=t.firstChild.textContent; t.querySelector('button').click(); return txt`;

const A = [
  ['_online', async c => { const code = await online(c); fs.writeFileSync(f('codeA'), code); return code; }],
  ['_accept', async c => { await until(() => js(c.win, `return socialItems.some(x=>x.kind==='incoming')`), 90000); return js(c.win, `document.querySelector('nav [data-tab=friends]').click(); await new Promise(r=>setTimeout(r,1500)); document.querySelector('[data-social-accept]').click(); await new Promise(r=>setTimeout(r,1500)); return socialItems.map(x=>[x.kind,x.nick])`); }],
  ['_world', async ({ win, data }) => {
    makeWorld(path.join(data, 'instances/a1/saves/house'), 'next', {});
    return js(win, `await loadWorldView('a1'); return worldViews.a1 && worldViews.a1.world`);
  }],
  ['_friendOnline', async c => until(() => js(c.win, `return socialItems.some(x=>x.kind==='friend'&&x.online)`), 90000)],
  ['_open', `document.querySelector('nav [data-tab=play]').click(); await new Promise(r=>setTimeout(r,600)); document.querySelector('#gameEnter').click(); document.querySelector('#worldSlice').click(); await new Promise(r=>setTimeout(r,800)); ${G} return [g.state().base.slice(0,6), !!document.querySelector('.game-invite')]`],
  ['c1_invite', `document.querySelector('.game-invite').click(); await new Promise(r=>setTimeout(r,300)); const b=document.querySelector('.game-friends .menu-item'); const name=b&&b.textContent; b.click(); return name`, 300],
  ['_guest', async c => until(() => js(c.win, `${G} const o=g&&g.coop().others; return o&&o.length&&o[0].seen&&o.map(x=>x.name)`), 90000)],
  ['_hostDig', async c => { const r = await js(c.win, `${G} const s=g.state(), col=Math.floor(s.x)+3; let row=0; while(row<s.rows&&!g.at(col,row).tile) row++; g.edit(col,row,0); return [col,row,g.at(col,row).tile]`); fs.writeFileSync(f('dug'), JSON.stringify(r)); return r; }],
  ['_guestBuilt', async c => { const want = await until(() => fs.existsSync(f('built')) && JSON.parse(fs.readFileSync(f('built'), 'utf8'))); return until(() => js(c.win, `${G} const a=g.at(${want[0]},${want[1]}); return a.tile===${want[2]} && [a.name, g.state().dirty]`)); }],
  ['c2_host', `${G} return g.coop().others.map(o=>[o.name,o.x,o.y])`, 600],
  ['_waitB', async () => until(() => fs.existsSync(f('seen')), 60000)],
  ['_leave', `osyGame.close(); await new Promise(r=>setTimeout(r,1500)); return [!osyGame.current(), osyCoop.hosting()===null]`],
  ['_ended', async () => until(() => fs.existsSync(f('ended')), 30000)],
  ['_wild', `localStorage.setItem('osy.game.help','1');localStorage.setItem('osy.game.wallhint','1');await new Promise(r=>setTimeout(r,5200));enterGame('land',{seed:'вдвоём',mode:'creative'});await new Promise(r=>setTimeout(r,600));document.querySelector('.game-invite').click();await new Promise(r=>setTimeout(r,300));const b=document.querySelector('.game-friends .menu-item');b.click();return b.textContent`],
  ['_wildGuest', async c => until(() => js(c.win, `${G} return g.coop().others.some(o=>o.seen)`), 90000)],
  ...wild.steps,
  ['_wildLeave', async c => { await wild.hear('last'); await js(c.win, 'osyGame.close()'); return until(() => fs.existsSync(f('ended2')), 20000); }],
];

const B = [
  ['_online', online],
  ['_add', async c => { const code = await until(() => fs.existsSync(f('codeA')) && fs.readFileSync(f('codeA'), 'utf8'), 90000); return js(c.win, `document.querySelector('nav [data-tab=friends]').click(); document.querySelector('#socialFriendCode').value=${JSON.stringify(String(code).toLowerCase())}; document.querySelector('#socialAddFriend').click(); await new Promise(r=>setTimeout(r,2500)); return socialItems.map(x=>[x.kind,x.nick])`); }],
  ['_friend', async c => until(() => js(c.win, `return socialItems.some(x=>x.kind==='friend'&&x.online)`), 90000)],
  ['_invite', async c => until(() => js(c.win, TOAST), 90000)],
  ['_joined', async c => until(() => js(c.win, `${G} return g&&g.coop().role==='guest'&&g.coop().others.length&&[g.state().base.slice(0,6), g.coop().others.map(o=>o.name)]`), 60000)],
  ['c3_guest', `${G} return [g.state().cols, g.state().rows, document.querySelector('.game-note').textContent]`, 800],
  ['_seeDig', async c => { const d = await until(() => fs.existsSync(f('dug')) && JSON.parse(fs.readFileSync(f('dug'), 'utf8'))); return until(() => js(c.win, `${G} return g.at(${d[0]},${d[1]}).tile===0 && 'host dig seen'`)); }],
  ['_build', async c => { const r = await js(c.win, `${G} const s=g.state(), col=Math.floor(s.x)-2; let row=0; while(row<s.rows&&!g.at(col,row).tile) row++; const tile=g.at(col,row).tile; g.edit(col,row-1,tile); return [col,row-1,tile]`); fs.writeFileSync(f('built'), JSON.stringify(r)); return r; }],
  ['_seeHost', async c => { const r = await until(() => js(c.win, `${G} const h=g.coop().others.find(o=>o.tag==='h'); return h&&h.seen&&[h.name,h.x,h.y]`)); fs.writeFileSync(f('seen'), '1'); return r; }],
  ['_end', async c => { const r = await until(() => js(c.win, `return !osyGame.current() && 'closed after host left'`), 40000); fs.writeFileSync(f('ended'), '1'); return r; }],
  ['_wild', async c => { await js(c.win, `localStorage.setItem('osy.game.help','1');localStorage.setItem('osy.game.wallhint','1')`); return until(() => js(c.win, TOAST), 90000); }],
  ['_wildJoined', async c => until(() => js(c.win, `${G} return g&&g.coop().role==='guest'&&g.coop().others.length&&g.coop().others[0].name`), 60000)],
  ...wild.steps,
  ['_wildEnd', async c => { wild.tell('last'); const r = await until(() => js(c.win, `return !osyGame.current() && 'closed after host left'`), 20000); fs.writeFileSync(f('ended2'), '1'); return r; }],
];
module.exports = process.env.OSY_WHO === 'A' ? A : B;
