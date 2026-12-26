const must = (what, code) => `const ok=(a,b,k='')=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(${JSON.stringify(what)}+' '+k+': '+JSON.stringify(a)+' вместо '+JSON.stringify(b))},sleep=ms=>new Promise(r=>setTimeout(r,ms)),until=async(f,ms=8000)=>{const t=Date.now();for(;;){const v=f();if(v)return v;if(Date.now()-t>ms)return false;await sleep(40)}};${code}`;
const PAIR = `const pair=()=>{const side=(me,to)=>({isFriend:()=>true,async signal(id,type,data){const d=JSON.parse(JSON.stringify(data));setTimeout(()=>osyCoop.onSignal(sides[to],me,type,d),5)}});const sides={};sides.h=side('h','g');sides.g=side('g','h');return sides};window.testPair=pair;`;
module.exports = [
  ['_big', must('большой мир', `${PAIR}
    const land={seed:1,oldSeed:0,old:0,biome:'plains',dim:'over',parts:Object.fromEntries(Array.from({length:40},(_,k)=>[k,'x'.repeat(150000)]))},got=[],log=[];
    const S=pair(),host=osyCoop.host(S.h,{name:'Хозяин',skin:''});host.attach({snapshot:()=>({v:osyCoop.VERSION,slice:null,id:'a',biome:'plains',edits:[],glow:[],land,at:[0,50],hour:12}),where:()=>({x:1,y:50,dir:1,w:0,g:1}),onPeer:(tag,info)=>{log.push(info?'пришёл':'ушёл');if(info)for(let k=0;k<5;k++)host.send({k:'set',x:k,r:9,t:1,m:0,p:1,b:0})},onMessage:(tag,m)=>{got.push(m);return true}});
    await host.invite('g');const t0=Date.now(),link=await Promise.race([osyCoop.join(S.g,'h',{name:'Гость',skin:''}),sleep(12000).then(()=>null)]);ok(!!link,true,'соединились');ok(Object.keys(link.snapshot.land.parts).length,40,'мир целиком');
    const seen=[];link.attach({onPeer:(tag,i)=>seen.push(['peer',tag,!!i]),onMessage:(tag,m)=>seen.push([m.k,tag,m.x]),onEnd:w=>seen.push(['end',w])});await until(()=>seen.filter(s=>s[0]==='set').length===5);ok(seen,[['peer','h',true],['pos','h',1],...[0,1,2,3,4].map(x=>['set','h',x])],'всё по порядку');
    for(let k=0;k<150;k++)link.send({k:'set',x:k,r:5,t:0,m:0,p:0,b:0});await until(()=>got.filter(m=>m.k==='set').length===150,4000);ok(got.filter(m=>m.k==='set').length,150,'правки гостя');
    host.leave();await until(()=>seen.some(s=>s[0]==='end'));ok(seen.at(-1)[0],'end','конец');link.leave();await sleep(500);return Date.now()-t0`)],
  ['_stay', must('гостя выкидывает', `${PAIR}
    enterGame('land',{seed:'гости',mode:'creative'});await sleep(500);const g=osyGame.current(),x=Math.floor(g.state().x);g.edit(x+2,20,'gold_block');g.save();osyGame.close();
    const parts={},key=Object.keys(localStorage).find(k=>/^osy\\.land\\.[^.]+$/.test(k)),head=JSON.parse(localStorage.getItem(key));for(const k of Object.keys(localStorage))if(k.startsWith(key+'.over'))parts[k.slice((key+'.over').length)]=localStorage.getItem(k);
    const link={role:'guest',hostName:'Аня',attach(h){link.h=h},send(){},leave(){link.left=1},snapshot:{v:osyCoop.VERSION,id:'a1',biome:'plains',edits:[],slice:null,land:{...head,dim:'over',parts},at:[head.pos[0],head.pos[1]],hour:12}};
    osyCoop.join=async()=>link;await joinYard('друг');await sleep(500);const here=()=>osyGame.current()?.coop().role||'';ok(here(),'guest','зашёл');
    showScene();ok(here(),'guest','пейзаж');renderProfiles();ok(here(),'guest','список сборок');await loadWorldView(state.sel);ok(here(),'guest','мир сборки');apply(await call('state'));ok(here(),'guest','состояние');
    const was=state.profiles;state.profiles=[];state.sel=null;renderProfiles();ok(here(),'guest','без сборок');state.profiles=was;renderProfiles();ok([here(),!!link.left],['guest',false],'после всего');
    osyGame.close();ok(link.left,1,'вышел');`)],
  ['_own', must('смена сборки', `enterGame('land');await sleep(300);const now=state.sel,other=state.profiles.find(p=>p.id!==now).id;state.sel=other;renderProfiles();ok(!!osyGame.current(),false);state.sel=now;renderProfiles()`)],
  ['_memory', async ({ win, app, wait }) => {
    const js = code => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true), gpu = async () => (await app.video()).size;
    await js(`enterGame('land',{seed:'память',mode:'creative'});gameFull(true);await new Promise(r=>setTimeout(r,1500));const g=osyGame.current();for(let k=0;k<20;k++){g.go(Math.floor(g.state().x)+14,20+k%5*14);await new Promise(r=>setTimeout(r,200))}`);
    const was = await gpu(); await wait(6000); const now = await gpu(); if (now - was > 150) throw new Error(`видеопамять растёт: ${Math.round(was)} → ${Math.round(now)} МБ`); return [Math.round(was), Math.round(now)];
  }],
  ['together_back', must('двор после игры', `osyGame.close();await until(()=>{const c=document.querySelector('#scene'),w=document.querySelector('#world');return !document.body.classList.contains('game-full')&&Math.abs(c.getBoundingClientRect().width-w.clientWidth)<8&&innerWidth<1300});await sleep(700);const c=document.querySelector('#scene').getBoundingClientRect().width,w=document.querySelector('#world').clientWidth,y=document.querySelector('.yard-canvas').getBoundingClientRect().width,v=document.querySelector('canvas.winter').width;ok([Math.abs(c-w)<8,Math.abs(y-w)<8,v>100],[true,true,true],[c,w,y,v].join())`), 600],
];
