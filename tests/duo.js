const fs = require('fs'), path = require('path');
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 30000, step = 60) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return 'TIMEOUT'; await wait(step); } };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const PRE = `const g=osyGame.current(),S=()=>g.state(),sleep=ms=>new Promise(r=>setTimeout(r,ms)),ok=(a,b,m='')=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(m+': '+JSON.stringify(a)+' вместо '+JSON.stringify(b))},until=async(f,ms=8000,m='')=>{const t=performance.now();while(performance.now()-t<ms){const v=f();if(v)return v;await sleep(16)}throw new Error('Не дождались: '+m+' '+JSON.stringify([g.news(),g.mates().ways,g.coop().others]))},C=window.duoC-S().left,pal=()=>g.coop().others[0],has=n=>S().inv.reduce((k,s)=>k+(s&&(s.id||osyBlocks.LIST[s.tile].name)===n?s.n:0),0),region=()=>{let s='';for(let y=8;y<34;y++)for(let x=-14;x<=30;x++){const q=g.at(C+x,y);s+=[q.tile,q.meta,q.placed,q.back].join('.')+','}return s};`;
const key = (code, k, type = 'keydown', more = '') => `(document.activeElement||window).dispatchEvent(new KeyboardEvent('${type}',{code:'${code}',key:'${k}',bubbles:true,cancelable:true${more}}));`;
const press = (code, k, more) => key(code, k, 'keydown', more) + key(code, k, 'keyup', more);

const YARD = `g.skipMobs();g.time(11);const c=Math.floor(S().x);window.duoC=c+S().left;for(let x=-14;x<=30;x++){for(let y=8;y<24;y++)if(g.at(c+x,y).tile)g.edit(c+x,y,0);g.edit(c+x,24,'stone')}for(let x=4;x<9;x++)for(let y=20;y<24;y++)g.edit(c+x,y,'bricks');g.go(c,24);`;

function talk(sync) {
  const dir = path.join(__dirname, 'out', sync), f = n => path.join(dir, n); fs.mkdirSync(dir, { recursive: true });
  const tell = (n, v = 1) => { fs.writeFileSync(f(n + '.tmp'), JSON.stringify(v)); fs.renameSync(f(n + '.tmp'), f(n)); }, hear = n => until(() => fs.existsSync(f(n)) && { v: JSON.parse(fs.readFileSync(f(n), 'utf8')) }, 30000).then(r => { if (r === 'TIMEOUT') throw new Error('Второй лаунчер не ответил: ' + n); return r.v; });
  return { f, tell, hear };
}
const run = (win, code) => js(win, PRE + code);
function phases(who, sync, shot) {
  const { tell, hear } = talk(sync), A = [], B = [], a = (name, fn, ms = 1) => A.push([name, fn, ms]), b = (name, fn, ms = 1) => B.push([name, fn, ms]), pic = n => shot + n;
  const same = n => { a('_same_' + n, async ({ win }) => { await wait(500); tell('ra' + n, await run(win, 'return region()')); await hear('rb' + n); return 'сверили'; }); b('_same_' + n, async ({ win }) => { const mine = await hear('ra' + n); const r = await run(win, `const want=${JSON.stringify(mine)};await until(()=>region()===want,6000,'миры разные');return 'миры одинаковы'`); tell('rb' + n); return r; }); };

  a('_yard', async ({ win }) => { await js(win, `const g=osyGame.current(),S=()=>g.state();${YARD}`); await wait(300); tell('yard', await js(win, 'return window.duoC')); });
  b('_yard', async ({ win }) => { const c = await hear('yard'); return js(win, `window.duoC=${c};${PRE}g.mode('creative');g.time(11);g.go(C+1,24);await until(()=>g.at(C+8,20).name==='bricks',8000,'стена');await until(()=>pal()?.seen&&pal().fresh,5000,'хозяин виден');return pal().name`); });
  a('_meet', async ({ win }) => { const r = await run(win, `await until(()=>pal()?.seen&&pal().fresh&&Math.abs(pal().x-window.duoC-1.5)<1,20000,'гость пришёл');await sleep(100);const tops=[...document.querySelectorAll('.game-top > :not(.game-goal):not([hidden])')].map(e=>Math.round(e.getBoundingClientRect().top));ok(new Set(tops).size,1,'кнопки в один ряд');return [pal().name,document.querySelector('.game-talk').hidden]`); tell('met'); return r; });

  b('_light', async ({ win }) => { await hear('watching'); await run(win, `g.edit(C+6,19,'tnt');g.give('flint_and_steel');g.hold('flint_and_steel');await until(()=>g.at(C+6,19).name==='tnt');g.item(C+6,19);ok(g.news().bombs.length,1,'загорелся')`); tell('lit'); });
  a(pic('tnt'), async ({ win }) => { tell('watching'); return run(win, `const b=await until(()=>g.news().bombs[0],15000,'динамит друга');ok([b.friend,Math.round(b.x-window.duoC-6.5),b.fuse>2],[true,0,true],'горит');await until(()=>!g.news().bombs[0]||g.news().bombs[0].fuse<1.9);return b`); });
  a(pic('boom'), ({ win }) => run(win, `const wall=()=>{let n=0;for(let x=4;x<9;x++)for(let y=20;y<24;y++)if(g.at(C+x,y).tile)n++;return n};ok(wall(),20,'стена цела до взрыва');await until(()=>g.news().flashes,6000,'вспышка');const n=g.news();ok([n.bombs.length,n.shake>.3,n.bits>20],[0,true,true],'взрыв');return [n.bits,n.shake]`), 70);
  a('_gone', ({ win }) => run(win, `await until(()=>{let n=0;for(let x=4;x<9;x++)for(let y=20;y<24;y++)if(g.at(C+x,y).tile)n++;return n<16},3000,'блоки пропали');return S().hp`));
  same(1);
  a('_heap', async ({ win }) => { const r = await run(win, `g.mode('creative');for(let x=14;x<22;x++)for(let y=18;y<24;y++)g.edit(C+x,y,'tnt');await sleep(300);g.give('flint_and_steel');g.hold('flint_and_steel');g.item(C+17,18);await until(()=>g.news().bombs.length>8,6000,'цепочка');return g.news().bombs.length`); tell('heap'); await run(win, `await until(()=>!g.news().bombs.length,9000,'всё взорвалось')`); return r; });
  b(pic('heap'), async ({ win }) => { await run(win, `let most=0;await until(()=>{const n=g.news().bombs.filter(b=>b.friend).length;most=Math.max(most,n);return most>8&&g.news().flashes},16000,'цепочка у гостя');window.heapSeen=most`); return js(win, 'return window.heapSeen'); }, 70);
  b('_heapEnd', async ({ win }) => (await hear('heap'), run(win, `await until(()=>!g.news().bombs.length,9000,'догорело')`)));
  same(2);

  b('_dig', async ({ win }) => { await run(win, `g.mode('survival');g.edit(C+3,23,'obsidian');g.go(C+1,24);await sleep(300);const cv=document.querySelector('.game-canvas'),b=cv.getBoundingClientRect(),v=S().view,at={clientX:b.left+((C+3.5)*16-v.x)*v.px,clientY:b.top+(23.5*16-v.y)*v.px,button:0,pointerId:1,bubbles:true};cv.dispatchEvent(new PointerEvent('pointermove',at));cv.dispatchEvent(new PointerEvent('pointerdown',at));`); await hear('dug'); await run(win, `document.querySelector('.game-canvas').dispatchEvent(new PointerEvent('pointerup',{button:0,pointerId:1,bubbles:true}));g.mode('creative');g.edit(C+3,23,0);await sleep(400);g.edit(C+2,21,'gold_block')`); tell('built'); });
  a(pic('dig'), ({ win }) => run(win, `const d=await until(()=>pal().dig&&pal().dig[2]>=1&&pal().dig,15000,'трещины');ok([d[0]-window.duoC,d[1]],[3,23],'где копает');return d`));
  a('_broke', async ({ win }) => { tell('dug'); return run(win, `const n=g.news().bits;await until(()=>!g.at(C+3,23).tile,6000,'сломал');await until(()=>g.news().glints,6000,'рамка на новом блоке');ok(g.at(C+2,21).name,'gold_block');return 'видно'`); });
  same(3);
  for (const [q, list] of [['A', A], ['B', B]]) list.push(['_race', async ({ win }) => { tell('race' + q); await hear('race' + (q === 'A' ? 'B' : 'A')); return run(win, `for(let r=0;r<6;r++){for(let x=-12;x<-4;x++)g.edit(C+x,20,['${q === 'A' ? 'stone' : 'dirt'}','${q === 'A' ? 'bricks' : 'glass'}'][r%2]);await sleep(${q === 'A' ? 37 : 41})}await sleep(900);return g.at(C-8,20).name`); }, 0]);
  same(4);

  b('_away', async ({ win }) => { await run(win, `g.go(C+70,20)`); tell('away'); await hear('way1'); await run(win, `g.go(C-3,-0+24);g.go(C-2,24);await sleep(200)`); tell('back'); await hear('way2'); });
  a(pic('way'), async ({ win }) => { await hear('away'); return run(win, `const w=await until(()=>g.mates().ways[0],8000,'указатель');await sleep(700);const [q]=g.mates().ways,box=document.querySelector('.game').getBoundingClientRect(),r=[q.x-q.w/2,q.y-q.h/2,q.x+q.w/2,q.y+q.h/2],hit=g.mates().walls.filter(s=>r[0]<s[2]&&r[2]>s[0]&&r[1]<s[3]&&r[3]>s[1]);ok([q.name,q.dir,q.face,hit.length,q.x>box.width*.7,parseInt(q.far)>50],['FriendB',0,true,0,true,true],'стрелка вправо');return q`); }, 200);
  a('_wayGone', async ({ win }) => { tell('way1'); await hear('back'); const r = await run(win, `await until(()=>!g.mates().ways.length,5000,'друг в кадре, а стрелка осталась');return 'пропала'`); tell('way2'); return r; });

  a(pic('chat'), async ({ win }) => { const r = await run(win, `const x=S().x;${key('KeyD', 'в')}await sleep(120);${press('KeyT', 'е')}await sleep(80);ok([g.mates().open,document.activeElement.tagName],[true,'INPUT'],'чат открыт');await sleep(250);const x1=S().x;${key('KeyD', 'в')}${key('KeyA', 'ф')}await sleep(350);ok([Math.abs(S().x-x1)<.05,!!osyGame.current()],[true,true],'игрок стоит');const i=document.activeElement;i.value='<b>Привет</b> <img src=x onerror=alert(1)>';i.form.requestSubmit();await sleep(80);ok(g.mates().open,false,'после отправки закрылся');ok(document.querySelectorAll('.game-log img, .game-log p b b').length,0,'не HTML');${press('KeyT', 'е')}await sleep(60);document.activeElement.value='Смотри, что с домом';return g.mates().lines.at(-1)`); tell('said'); await run(win, `await until(()=>g.mates().lines.some(l=>/сам взорвал/.test(l)),12000,'ответ друга')`); return r; }, 250);
  b(pic('heard'), async ({ win }) => { await hear('said'); const r = await run(win, `const l=await until(()=>g.mates().lines.find(q=>q.includes('Привет')),6000,'сообщение');ok([l,document.querySelectorAll('.game-log img').length,document.querySelector('.game-name q')?.textContent.includes('<b>Привет</b>')],['Tester <b>Привет</b> <img src=x onerror=alert(1)>',0,true],'только текст');ok(g.talk('Это я сам взорвал'),true);return l`); return r; }, 200);
  a('_chatEsc', ({ win }) => run(win, `ok(g.mates().open,true);${press('Escape', 'Escape')}await sleep(80);ok([g.mates().open,!!osyGame.current()],[false,true],'Esc закрывает чат, а не игру')`));

  a('_gift', async ({ win }) => { await run(win, `g.mode('survival');g.go(C-4,24);g.give('diamond',5);g.hold('diamond');await until(()=>Math.abs(pal().x-window.duoC+1.5)<1.2,6000,'друг рядом');${press('KeyD', 'd')}await sleep(150);${press('KeyQ', 'q')}ok(has('diamond'),4,'отдал один');await sleep(80);${press('KeyQ', 'q', ',shiftKey:true')}ok(has('diamond'),0,'отдал стопку')`); tell('gave'); });
  b('_gift', async ({ win }) => { await hear('gave'); return run(win, `await until(()=>has('diamond')===5,5000,'алмазы у друга');return g.note()`); });
  b('_mark', async ({ win }) => { await run(win, `g.mark(C+2,22)`); tell('marked'); await hear('sawMark'); });
  a(pic('mark'), async ({ win }) => { await hear('marked'); const r = await run(win, `await until(()=>g.mates().marks===1,4000,'метка');await sleep(300);return g.mates().marks`); return r; }, 0);
  a('_snow', async ({ win }) => { tell('sawMark'); await hear('aim'); await run(win, `g.give('snowball',4);g.hold('snowball');g.go(C-4,24);await sleep(120);for(let k=0;k<3;k++){g.item(C+3,22);await sleep(160)}`); await hear('hit'); });
  b('_snow', async ({ win }) => { await run(win, `g.go(C,24);await sleep(150)`); tell('aim'); const r = await run(win, `const x=S().x;await until(()=>g.news().shots>0,6000,'снежок летит');await until(()=>S().x>x+.15,4000,'снежок толкнул');return +(S().x-x).toFixed(2)`); tell('hit'); return r; });

  a('_bed', async ({ win }) => { await run(win, `g.time(22);g.go(C-9,24);g.edit(C-8,23,0);g.give('red_bed');g.hold('red_bed');g.place(C-8,23);await sleep(100);ok(g.at(C-8,23).name,'red_bed');g.use(C-8,23);ok(S().sleeping,true,'лёг');await sleep(700);ok(S().hour>20,true,'один ночь не пропустит')`); tell('bedA'); });
  b(pic('bed'), async ({ win }) => { await hear('bedA'); return run(win, `await until(()=>pal().sleep,4000,'друг спит');await until(()=>S().hour>21.5,5000,'часы как у хозяина');g.mode('survival');g.go(C-5,24);await sleep(500);return g.note()`); }, 0);
  b('_sleep', async ({ win }) => { const r = await run(win, `g.give('blue_bed');g.hold('blue_bed');g.edit(C-4,23,0);g.edit(C-3,23,0);g.place(C-4,23);await sleep(100);g.use(C-4,23);ok(S().sleeping,true,'лёг');await until(()=>S().hour<8,9000,'утро');await until(()=>!S().sleeping,5000);return +S().hour.toFixed(1)`); tell('dawn'); return r; });
  a('_dawn', async ({ win }) => { await hear('dawn'); return run(win, `ok(S().hour<8,true,'утро у хозяина');await until(()=>!S().sleeping,4000);return +S().hour.toFixed(1)`); });
  b('_visit', async ({ win }) => { const r = await run(win, `g.go(C+100,20);await sleep(200);${press('KeyH', 'р')}await sleep(300);ok(Math.abs(S().x+S().left-pal().x)<3,true,'рядом с хозяином');return g.note()`); tell('visited'); return r; });
  a('_visit', async () => hear('visited'));
  same(5);
  b('_button', async ({ win }) => run(win, `g.edit(C-13,23,'stone_button');await sleep(200);g.use(C-13,23);ok(g.at(C-13,23).meta&1,1,'нажата');await until(()=>!(g.at(C-13,23).meta&1),5000,'отжалась');return 'отжалась'`));
  return { steps: who === 'A' ? A : B, tell, hear };
}

function offline(who, sync, steps, mode = 'creative') {
  const { f, tell, hear } = talk(sync), other = who === 'A' ? 'B' : 'A'; let sent = 0, got = 0;
  const CLIENT = `document.querySelectorAll('dialog[open]').forEach(d=>d.close());localStorage.setItem('osy.game.help','1');localStorage.setItem('osy.game.wallhint','1');document.querySelector('#world').classList.add('gaming');window.fakeOut=[];window.fakeClient={isFriend:()=>true,async signal(id,type,data){fakeOut.push({type,data:JSON.parse(JSON.stringify(data))});return true}};window.skin=n=>osySkin.starter(n);`;
  const VISIT = `window.enterFriend=async()=>{const link=await osyCoop.join(fakeClient,'A',{name:'FriendB',skin:skin('FriendB')});link.hostName='Tester';osyGame.open({host:document.querySelector('#world'),id:'coop',view:null,biome:'plains',skin:skin('FriendB'),coop:link});await new Promise(r=>setTimeout(r,300));return osyGame.current().coop().role};`;
  const post = win => setInterval(async () => {
    try {
      for (const m of await js(win, 'return window.fakeOut?fakeOut.splice(0):[]')) { const n = f(who + sent++); fs.writeFileSync(n + '.tmp', JSON.stringify(m)); fs.renameSync(n + '.tmp', n + '.json'); }
      while (fs.existsSync(f(other + got + '.json'))) { const m = JSON.parse(fs.readFileSync(f(other + got++ + '.json'), 'utf8')); await js(win, `osyCoop.onSignal(fakeClient,'${other}',${JSON.stringify(m.type)},${JSON.stringify(m.data)})`); }
    } catch {}
  }, 50);
  return who === 'A' ? [
    ['_open', async ({ win }) => { post(win); await js(win, `${CLIENT}osyGame.forget('a1');const link=osyCoop.host(fakeClient,{name:'Tester',skin:skin('Tester')});link.friends=()=>[];osyGame.open({host:document.querySelector('#world'),id:'a1',view:null,biome:'plains',skin:skin('Tester'),coop:link,fresh:{seed:'вдвоём',mode:'${mode}'}});await new Promise(r=>setTimeout(r,400));await link.invite('B')`); tell('open'); }, 1],
    ...steps,
    ['_leave', async ({ win }) => { await hear('last'); await js(win, 'osyGame.close()'); return until(() => fs.existsSync(f('ended')), 15000); }, 1],
  ] : [
    ['_join', async ({ win }) => { await hear('open'); post(win); await wait(200); return js(win, `${CLIENT}${VISIT}return enterFriend()`); }, 1],
    ...steps,
    ['_end', async ({ win }) => { tell('last'); const r = await until(() => js(win, `return !osyGame.current()&&'вышли вместе с хозяином'`), 15000); tell('ended'); return r; }, 1],
  ];
}
module.exports = { phases, offline, talk, run, key, press, js, until, wait };
