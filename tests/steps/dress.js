const must = (what, code) => `const ok=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(${JSON.stringify(what)}+': '+JSON.stringify(a)+' вместо '+JSON.stringify(b))};const all=()=>[...pixelsOf(cv)].join();const wait=ms=>new Promise(r=>setTimeout(r,ms));${code}`;
module.exports = [
  ['_open', must('вкладка', `document.querySelector('[data-tab=skin]').click();await loadSkinToEditor(osySkin.starter('Мята'));$('#skinMode [data-mode=dress]').click();await wait(500);window.bare=all();ok([$('#dress').hidden,document.querySelectorAll('.dress-item').length>25],[false,true])`), 500],
  ['d1face', '', 100],
  ['_wear', must('одежда', `dressApply({top:[6,'#2d3142','#b8323a'],bottom:[1,'#3f5f94','#d8a94a'],shoes:[1,'#e4483c','#ffffff'],hat:[4,'#c62f35','#ffffff'],glasses:[3,'#1b1a20','#33313c'],cape:[4,'#2b2833','#e8405a']});ok(all()!==window.bare,true);const m=OUTFIT.metaOf(cv);ok([m.hat,m.glasses,m.cape,m.kind],[4,3,4,1])`), 700],
  ['d2worn', `$('#figureLeft').click()`, 200],
  ['_cute', must('живая фигурка', `dressTab='face';dressDraw();cutie.show();await wait(200);ok(cutie.state().on,true);dressApply({eyes:1,blush:2,mood:9});const m=OUTFIT.metaOf(cv);ok([m.eyes,m.blush,m.mood],[1,2,9]);const F=osyMini.model(canvasOf(pixelsOf(cv)),false).face;ok([F.style,F.blush],['shine','round']);$('#dressCute').click();ok(cutie.state().act!=='',true);$('#figureCute').click();ok(cutie.state().on,false);$('#figureCute').click();$('#undo').click()`), 200],
  ['_strip', must('снять всё', `$('#dressStrip').click();ok(all()===window.bare,true);$('#undo').click();ok([OUTFIT.metaOf(cv).cape,dress.look.cape[0]],[4,4]);$('#redo').click();ok(all()===window.bare,true)`), 100],
  ['_paint', must('мазок кистью', `dressApply({top:[1,'#4f8fd0','#ffffff']});snap();cx.fillStyle='#ff0000';cx.fillRect(22,24,1,1);cx.fillRect(12,2,1,1);dressApply({hat:[1,'#d8403a','#ffffff']});const at=(x,y)=>[...cx.getImageData(x,y,1,1).data];ok(at(22,24),[255,0,0,255]);dressApply({top:null,hat:null});ok([at(22,24)[0]!==255,at(12,2)],[true,[255,0,0,255]])`), 100],
  ['_again', must('образ после повторного открытия', `dressApply({top:[3,'#7a55b0','#e9e4f2'],cape:[2,'#2f7fc0','#ffffff'],mood:3});const url=cv.toDataURL('image/png');await loadSkinToEditor(osySkin.starter('Кварц'));ok(dress.look,{});await loadSkinToEditor(url);ok([dress.look.top[0],dress.look.cape[0],dress.look.mood],[3,2,3]);await osyLook.flush();for(let i=0;i<40&&state.skin!==url;i++)await wait(100);ok(state.skin,url);ok(!!(await OUTFIT.capeOf(state.skin)),true)`), 300],
  ['_beasts', must('мордочки', `dressApply({kind:2,variant:2,mood:0});const F=osyMini.model(canvasOf(pixelsOf(cv)),false).face;ok([F.kind,F.beast,F.variant],['cat',true,2])`), 700],
  ['d3cat', `dressTab='hat';dressDraw()`, 700],
  ['d4hats', `dressTab='cape';dressDraw();$('#figureLeft').click();$('#figureLeft').click();$('#figureLeft').click()`, 700],
  ['d5cape', `dressTab='top';dressDraw()`, 700],
  ['d6top', `$('#dressRandom').click()`, 700],
  ['d7random', '', 50],
  ['_small', ({ win }) => { win.setSize(820, 560); }, 900], ['d8small', '', 50],
  ['_big', ({ win }) => { win.setSize(1800, 980); }, 900], ['d9big', '', 50],
];
