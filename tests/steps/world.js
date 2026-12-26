const path = require('path'), fs = require('fs');
const { makeWorld } = require('../world');

const CASES = {
  house: ['next', {}], house_side: ['new', { yaw: -90 }], mine: ['next', { pos: [4.5, 40, .5], yaw: 0 }], mine_turn: ['flat', { pos: [4.5, 40, .5], yaw: -90 }],
  old: ['old', { pos: [9.5, 65, .5] }], nether: ['new', { pos: [4.5, 40, .5], yaw: 0, dim: 'the_nether' }],
};
const steps = Object.entries(CASES).map(([name, [format, where]]) => ['world_' + name, async ({ win, data, wait }) => {
  const saves = path.join(data, 'instances/a1/saves');
  fs.rmSync(saves, { recursive: true, force: true });
  makeWorld(path.join(saves, name), format, where);
  if (process.env.OSY_JAR) { const jar = path.join(data, 'versions/1.21.1/1.21.1.jar'); fs.mkdirSync(path.dirname(jar), { recursive: true }); fs.copyFileSync(process.env.OSY_JAR, jar); }
  const got = await win.webContents.executeJavaScript(`(async()=>{await loadWorldView('a1');const v=worldViews.a1;return v&&[v.world,v.dim,v.hour,v.solid.reduce((n,x)=>n+!!x,0)]})()`);
  if (!got || got[0] !== name || got[1] !== (where.dim || 'overworld') || got[2] !== 12 || got[3] < 500) throw new Error('Пейзаж не тот: ' + JSON.stringify(got));
  await wait(1500); return got;
}, 300]);
const cell = (win, dc, dr) => win.webContents.executeJavaScript(`(()=>{const g=osyGame.current(),s=g.state(),b=document.querySelector('#world').getBoundingClientRect(),c=Math.floor(s.x)+${dc},r=Math.floor(s.y)+${dr};return {c,r,x:Math.round(b.left+((c+.5)*16-s.view.x)*s.view.px),y:Math.round(b.top+((r+.5)*16-s.view.y)*s.view.px),tile:g.at(c,r).tile}})()`);
const press = async (win, input, ms, wait) => { win.webContents.sendInputEvent({ ...input, type: input.type + 'Down' }); await wait(ms); win.webContents.sendInputEvent({ ...input, type: input.type + 'Up' }); };
const game = [
  ['world_game', async ({ win, wait }) => {
    await win.webContents.executeJavaScript(`document.querySelector('#gameEnter').click();document.querySelector('#worldSlice').click();osyGame.current().skipMobs()`); await wait(700);
    await press(win, { type: 'key', keyCode: 'D' }, 500, wait); await wait(400);
    const below = await cell(win, 0, 0); if (!below.tile) throw new Error('Под ногами пусто');
    win.webContents.sendInputEvent({ type: 'mouseMove', x: below.x, y: below.y });
    const left = { x: below.x, y: below.y, button: 'left', clickCount: 1 }, there = () => win.webContents.executeJavaScript(`osyGame.current().at(${below.c},${below.r}).tile`), until = Date.now() + 9000;
    await win.webContents.executeJavaScript(`window.osyDig=[];for(const n of ['pointerdown','pointerup','pointerleave','pointermove'])document.querySelector('.game-canvas').addEventListener(n,e=>osyDig.push(n+' '+Math.round(e.clientX)+','+Math.round(e.clientY)),true);window.addEventListener('blur',()=>osyDig.push('blur'),true)`);
    win.webContents.sendInputEvent({ type: 'mouseDown', ...left }); while (Date.now() < until && await there()) await wait(60); win.webContents.sendInputEvent({ type: 'mouseUp', ...left });
    if (await there()) throw new Error('Блок не выкопан: ' + JSON.stringify([below, await win.webContents.executeJavaScript(`(()=>{const s=osyGame.current().state();return [osyDig.slice(0,30),s.x,s.y,s.view,s.dead,s.mobs]})()`)]));
    const side = await cell(win, 1, -1);
    if (!side.tile) { await press(win, { type: 'mouse', x: side.x, y: side.y, button: 'right', clickCount: 1 }, 60, wait); if (!(await cell(win, 1, -1)).tile) throw new Error('Блок не поставился'); }
    const saved = await win.webContents.executeJavaScript('osyGame.current().flush()');
    if (saved?.result !== 'ok' || !saved.done) throw new Error('Мир не изменился: ' + JSON.stringify(saved));
    await press(win, { type: 'key', keyCode: 'Escape' }, 40, wait); await wait(300);
    return win.webContents.executeJavaScript(`(async()=>{if(osyGame.current())throw new Error('Игра не закрылась');document.querySelector('#gameEnter').click();document.querySelector('#worldSlice').click();await new Promise(r=>setTimeout(r,400));const s=osyGame.current().state();osyGame.close();if(!s.edits)throw new Error('Раскопки не сохранились');return s.edits})()`);
  }, 300],
];
module.exports = [...steps, ...game,
  ['world_break', `const r=document.querySelector('#world').getBoundingClientRect();let n=0;for(let x=300;x<420;x+=32)for(let y=60;y<r.height;y+=32){const b=scene.block(x,y);if(b)n+=scene.smash(b).length}if(!n)throw new Error('Ничего не разбилось');return n`, 400],
  ['world_off', `apply(await call('profile:biome',{id:'a1',biome:'taiga'}));await loadWorldView('a1');if(worldViews.a1)throw new Error('Пейзаж мира не выключился')`, 900],
  ['_on', `apply(await call('profile:world',{id:'a1',on:true}));await loadWorldView('a1');if(!worldViews.a1)throw new Error('Пейзаж мира не включился')`],
];