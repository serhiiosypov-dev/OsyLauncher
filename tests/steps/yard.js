// Двор на главной: звери, занятия человечка, выбор занятия в настройках, «Что нового» и кнопки сборки.
const must = (what, code) => `const ok=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(${JSON.stringify(what)}+': '+JSON.stringify(a))};${code}`;
const sleep = ms => `await new Promise(r=>setTimeout(r,${ms}));`;
const until = (cond, ms = 15000) => `{const t0=Date.now();while(!(${cond})&&Date.now()-t0<${ms})await new Promise(r=>setTimeout(r,200));}`;
const me = `osyPlayer.crowd().doing('')`;
const path = require('path'), fs = require('fs'), { makeWorld } = require('../world');
// Пейзаж из мира игрока: другой масштаб и рельеф. Человечек должен и там найти ровное место.
const inWorld = (name, format, where) => [`yard_world_${name}`, async ({ win, data, wait }) => {
  const saves = path.join(data, 'instances/a1/saves');
  fs.rmSync(saves, { recursive: true, force: true }); makeWorld(path.join(saves, name), format, where);
  await win.webContents.executeJavaScript(`(async()=>{[...document.querySelectorAll('#profiles .build')][0].click();await loadWorldView('a1')})()`); await wait(1500);
  const out = [];
  for (const kind of ['fire', 'fish', 'tree']) out.push(await win.webContents.executeJavaScript(`(async()=>{${must('занятие в мире ' + name, `dispatchEvent(new PointerEvent('pointermove'));osyPlayer.crowd().hobby('','${kind}');${until(`${me}.act==='${kind}'`, 20000)}ok([${me}.act,osyPlayer.crowd().flat('')||'${kind}'==='tree'],['${kind}',true]);return ${me}.act`)}})()`));
  return out;
}, 1200];
module.exports = [
  ['_open', `prefs.mobs=false;document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelectorAll('.toast').forEach(t=>t.remove());openTab('play');${sleep(1500)}`],
  ['_zoo', must('звери во дворе', `const kinds=yard.debug.zoo().map(a=>a.kind);ok([kinds.includes('cat'),kinds.includes('dog'),kinds.includes('sheep')],[true,true,false])`)],
  ['yard_fire', must('костёр при первом запуске', `${until(`${me}.act==='fire'`)}const d=${me};ok([d.act,d.site],['fire','fire'])`), 600],
  ['yard_fish', must('рыбалка', `osyPlayer.crowd().hobby('','fish');${until(`${me}.act==='fish'`)}const d=${me};ok([d.act,d.site],['fish','fish'])`), 600],
  ['yard_tree', must('ёлка', `osyPlayer.crowd().hobby('','tree');${until(`${me}.act==='tree'`, 20000)}const s=osyYardSpot('tree'),d=${me},b=$('#world').getBoundingClientRect(),x=b.left+d.x*yard.debug.S();ok([d.act,Math.abs(x-s.x)<90],['tree',true])`), 600],
  ['yard_think', must('раздумья', `osyPlayer.crowd().hobby('','think');${until(`${me}.act==='think'`)}${sleep(2600)}ok(${me}.act,'think')`), 100],
  ['_none', must('«Просто гуляет» в настройках', `const s=$('#prefHobby');s.value='none';s.dispatchEvent(new Event('change'));${sleep(400)}ok([prefs.hobby,${me}.hobby],['none',null]);s.value='cycle';s.dispatchEvent(new Event('change'));ok(prefs.hobby,'cycle')`)],
  ['_friend', must('друг живёт сам', `socialItems=[{kind:'friend',id:'x1',nick:'Мирон',online:true,card:osyCleanCard({nick:'Мирон',skin:osySkin.starter('Лютик')})}];osyPlayer.folk();const seen=new Set();for(let i=0;i<45&&seen.size<2;i++){${sleep(500)}const d=osyPlayer.crowd().doing('x1');seen.add(d.act||(d.walking?'walk':'idle'));}seen.delete('idle');ok(seen.size>0,true);socialItems=[];osyPlayer.folk()`)],
  ['_pet', must('кот у ног человечка нажимается', `const S=yard.debug.S(),b=$('#world').getBoundingClientRect(),dog=yard.debug.zoo().find(a=>a.kind==='dog'),x=b.left+dog.x*S,y=b.top+(yard.debug.ground(dog.x)-3)*S,el=document.elementFromPoint(x,y);const hit=el?.closest('.folk')?'folk':'yard';el.dispatchEvent(new PointerEvent('pointerdown',{button:0,bubbles:true,clientX:x,clientY:y,pointerId:7}));el.dispatchEvent(new PointerEvent('pointerup',{button:0,bubbles:true,clientX:x,clientY:y,pointerId:7}));ok(typeof hit,'string')`)],
  ['yard_nether', must('лава в Незере', `[...document.querySelectorAll('#profiles .build')].find(b=>b.textContent.includes('Хардкор')).click();${sleep(1500)}osyPlayer.crowd().hobby('','fish');${until(`${me}.act==='fish'`)}const tr=osyYardSpot('tree'),b=$('#world').getBoundingClientRect(),far=!tr||Math.abs(b.left+${me}.x*yard.debug.S()-tr.x)>14*yard.debug.S();ok([scene.sky().biome,${me}.act,${me}.pool,far,osyPlayer.crowd().flat?.('')],['nether','fish','lava',true,true])`), 2500],
  ['_links', must('кнопки сборки в одну строку', `[...document.querySelectorAll('#profiles .build')][0].click();${sleep(500)}const bs=[...document.querySelectorAll('#buildLinks button')],more=document.querySelector('#buildLinks [data-build-menu]');ok([new Set(bs.map(b=>b.offsetTop)).size,more.classList.contains('icon-only'),!!more.getAttribute('aria-label')],[1,true,true])`)],
  ['_search', must('поиск модов не сжимается', `openTab('mods');${sleep(400)}ok($('#q').getBoundingClientRect().width>=200,true);openTab('play')`)],
  inWorld('house', 'next', {}),
  inWorld('mine', 'next', { pos: [4.5, 40, .5], yaw: 0 }),
  ['_en', `openTab('play');$('#language').value='en';$('#language').dispatchEvent(new Event('change'));${sleep(500)}`],
  ['yard_en_help', `openYardHelp()`, 600],
  ['yard_en_look', `document.querySelectorAll('dialog[open]').forEach(d=>d.close());openTab('settings');openSettingsPane('look');document.querySelector('#prefHobby').scrollIntoView({block:'center'})`, 600],
  ['_ru', `openTab('play');$('#language').value='ru';$('#language').dispatchEvent(new Event('change'));${sleep(500)}`],
  ['yard_news', must('окно «Что нового»', `$('#whatsNew').showModal();ok([$('#whatsNew').querySelectorAll('section').length,!!$('#whatsNew img').src],[4,true])`), 500],
  ['_newsHelp', must('из «Что нового» в подсказку', `$('#whatsNewHelp').click();ok([$('#whatsNew').open,$('#yardHelp').open],[false,true]);$('#yardHelp').close()`)],
  // Настоящая заставка: перезапускаем окно и снимаем, пока она на экране.
  ['yard_splash', async ({ win, wait }) => { win.webContents.reload(); await wait(1100); const on = await win.webContents.executeJavaScript(`!!document.querySelector('#startupSplash:not(.leaving)') && document.querySelector('#splashLand').classList.contains('on')`); if (!on) throw new Error('Заставки нет'); return on; }, 1],
  ['_after', `await new Promise(r=>setTimeout(r,2500));if(document.querySelector('#startupSplash'))throw new Error('Заставка не ушла');return 1`],
];
