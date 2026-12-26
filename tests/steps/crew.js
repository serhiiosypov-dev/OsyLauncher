const { offline, talk, run, js, wait } = require('../duo');
const me = process.env.OSY_WHO, SYNC = 'sync-crew', { tell, hear } = talk(SYNC), A = [], B = [];
const a = (name, fn, ms = 1) => A.push([name, fn, ms]), b = (name, fn, ms = 1) => B.push([name, fn, ms]);
const PAD = `{const c=Math.floor(S().x);window.duoC=c+S().left;for(let x=-16;x<=16;x++){for(let y=10;y<24;y++)if(g.at(c+x,y).tile)g.edit(c+x,y,0);g.edit(c+x,24,'stone')}g.go(c,24)}`;

a('_yard', async ({ win }) => { await js(win, `const g=osyGame.current(),S=()=>g.state();g.skipMobs();g.time(12);${PAD}`); tell('yard', await js(win, 'return window.duoC')); });
b('_enter', async ({ win }) => { const c = await hear('yard'); return js(win, `window.duoC=${c};osyGame.close();const join=osyCoop.join;osyCoop.join=(client,id,who)=>join(fakeClient,id,{...who,name:'FriendB',slim:true});await joinYard('A');const g=osyGame.current();g.go(${c}-g.state().left+9,24);await new Promise(r=>setTimeout(r,400));g.go(${c}-g.state().left+9,24);return g.coop().role`); });
a('_meet', async ({ win }) => { const r = await run(win, `await until(()=>pal()?.seen&&Math.abs(pal().x-window.duoC-9)<1.5,20000,'гость на месте');return [pal().name,pal().slim,pal().wear]`); if (r[1] !== true || r[2]) throw new Error(JSON.stringify(r)); tell('met'); return r; });

b('_wear', async ({ win }) => { await hear('met'); const r = await run(win, `for(const id of ['diamond_helmet','iron_chest'])g.give(id);g.wear();return S().armor`); tell('worn', r); return r; });
a('crew_armor', async ({ win }) => { const want = await hear('worn'); const r = await run(win, `await until(()=>pal().wear===${JSON.stringify(want.join())},6000,'броня видна');g.go(C+7,24);await sleep(500);return pal().wear`); return r; }, 300);

a('_drop', async ({ win }) => { const r = await run(win, `g.go(C-10,24);await sleep(300);g.give('diamond',5);g.hold('diamond');const had=has('diamond');for(let k=0;k<3;k++)g.gift(false);await sleep(200);g.go(C-15,24);await sleep(1500);return [had,has('diamond'),g.news().lying]`); if (r[0] - r[1] !== 3) throw new Error(JSON.stringify(r)); tell('dropped'); return r; });
b('crew_drops', async ({ win }) => { await hear('dropped'); return run(win, `await until(()=>g.news().alien>0,5000,'вещи друга видны');g.go(C-5,24);await sleep(600);return g.news().alien`); }, 300);
b('_take', async ({ win }) => { const r = await run(win, `const was=has('diamond');for(let x=-6;x>=-12&&has('diamond')<was+3;x--){g.go(C+x,24);await sleep(500)}await until(()=>has('diamond')===was+3,5000,'гость взял');await until(()=>!g.news().alien,3000,'на земле пусто');return has('diamond')-was`); tell('taken'); return r; });
a('_gone', async ({ win }) => { await hear('taken'); return run(win, `ok(has('diamond'),2,'алмазы хозяина');ok(g.news().lying,0,'на земле у хозяина');return 'поровну'`); });
b('_back', async ({ win }) => { await run(win, `g.go(C+4,24);await sleep(300);g.give('emerald',4);g.hold('emerald');for(let k=0;k<4;k++)g.gift(false);await sleep(100);g.go(C+14,24);await sleep(1200)`); tell('thrown'); });
a('_both', async ({ win }) => { await hear('thrown'); const r = await run(win, `await until(()=>g.news().alien>0,5000,'вещи гостя видны');for(let x=2;x<=9&&has('emerald')<4;x++){g.go(C+x,24);await sleep(500)}await sleep(1200);return has('emerald')`); tell('mine', r); return r; });
b('_sum', async ({ win }) => { const other = await hear('mine'); const r = await run(win, `await until(()=>!g.news().lying&&!g.news().alien,5000,'пусто');return has('emerald')`); if (r + other !== 4) throw new Error(`изумрудов ${r} и ${other}`); tell('summed'); return [r, other]; });

b('_lost', async ({ win }) => { await hear('summed'); const r = await js(win, `const until=async(f,ms)=>{const t=Date.now();for(;;){if(f())return true;if(Date.now()-t>ms)return false;await new Promise(r=>setTimeout(r,50))}};const old=osyGame.current(),had=old.state().inv.filter(Boolean).reduce((n,s)=>n+s.n,0);old.unplug();if(!await until(()=>osyGame.current()&&osyGame.current()!==old&&osyGame.current().coop().others.length,25000))throw new Error('не вернулся');await new Promise(r=>setTimeout(r,500));const g=osyGame.current();return [g.coop().role,g.state().inv.filter(Boolean).reduce((n,s)=>n+s.n,0)-had,document.querySelector('#toasts').textContent.includes('Вы снова в игре друга')]`); if (JSON.stringify(r) !== '["guest",0,true]') throw new Error(JSON.stringify(r)); tell('returned'); return r; });
a('_again', async ({ win }) => { await hear('returned'); const r = await run(win, `await until(()=>g.coop().others.length===1&&pal().seen,6000,'гость один и на месте');return pal().name`); tell('seen'); return r; });
b('_seen', async () => { await hear('seen'); await wait(100); return 'вместе'; });

module.exports = offline(me, SYNC, me === 'A' ? A : B);
