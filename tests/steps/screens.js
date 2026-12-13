const friends=`socialConnected=true;socialItems=[{kind:'friend',id:'x1',nick:'Мирон',code:'7KQ2-M9XA-4TRD-HW6P',online:true,playing:true,gameProfile:'Выживание',game:'1.21.1',worldAvailable:true,pack:{},card:osyCleanCard({nick:'Мирон',frame:'diamond',accent:'#4fc7c2',status:'Строю мост',skin:osySkin.starter('Лютик')})},{kind:'friend',id:'x2',nick:'Alina_K',online:true,code:'X',card:osyCleanCard({nick:'Alina_K',frame:'gold',accent:'#e2b93b',status:'Ищу шерсть'})},{kind:'friend',id:'x3',nick:'Deniska',online:false,code:'AAAA'},{kind:'incoming',id:'x4',requestId:'x4',nick:'Pelmen',code:'BBBB-CCCC-DDDD-EEEE'}];unread.x2=2;renderFriends();`;
const tab=t=>`document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelector('nav [data-tab=${t}]').click();`;
const mods=`installedProjects=new Set(['b']);$('#results').innerHTML=[['a','Sodium','Быстрее рисует мир: больше кадров и меньше рывков.',98765432],['b','Iris Shaders','Шейдеры рядом с Sodium.',54000000],['c','Xaero Minimap','Карта в углу экрана с метками и существами.',32100000],['d','Create','Шестерёнки, поезда и заводы из движущихся частей.',21000000],['e','Waystones','Камни перемещения между базами.',9000000]].map(([id,title,desc,downloads])=>modRow({id,title,desc,downloads,compatible:true})).join('');$('#modsCount').textContent=3;$('#installed').innerHTML=['iris-1.8.jar','fabric-api-0.115.jar','old-mod.jar'].map((f,i)=>'<div class="installed-mod'+(i===2?' disabled':'')+'"><div><b>'+f+'</b><span class="muted">Текущая версия: 1.8, 2.4 МБ</span></div><div class="installed-tools">'+(i===0?'<button class="primary">Обновить</button>':'')+bareButton('mod-history','x','История версий')+bareButton('rm','x','Удалить')+'<input type="checkbox" '+(i===2?'':'checked')+'></div></div>').join('');`;
module.exports=[
 ['_x','await new Promise(r=>setTimeout(r,500));return [socialConnected,$("#socialFriendsStatus").textContent]'],
 ['s01play',`apply({...await call('state'),servers:[{id:'s1',name:'Hypixel',address:'mc.hypixel.net'}]});${friends}`,900],
 ['s02mods',tab('mods')+`await new Promise(r=>setTimeout(r,1500));${mods}`,400],
 ['s03friends',tab('friends')+`await new Promise(r=>setTimeout(r,1800));${friends}`,500],
 ['s04look',tab('settings')+`openSettingsPane('look')`],['s05game',`openSettingsPane('game')`],['s06account',`openSettingsPane('account')`],['s07sound',`openSettingsPane('sound')`],['s08launcher',`openSettingsPane('launcher')`],
 ['s09profile',`osyPlayer.open(null)`,1000],['s10edit',`document.querySelector('#profEdit').click()`,600],
 ['s11new',tab('play')+`$('#dlg').showModal();loadVersions()`,1500],
 ['s12bset',tab('play')+`openProfileSettings('a1')`,500],
 ['s13worlds',tab('play')+`$('#worldsList').innerHTML='';openWorldManager('a1')`,500],
 ['s14backups',tab('play')+`await call('backup:create','a1');openBackups('a1')`,700],
 ['s15storage',tab('play')+`$('#storageOpen').click()`,900],
 ['s16biome',tab('play')+`openBiomes('a1')`,400],
 ['s17ask',tab('play')+`askDelete('Полностью удалить сборку, её файлы, миры и резервные копии?')`,400],
 ['s18onb',tab('play')+`state.onboardingComplete=false;state.onboardingShown=false;startOnboarding()`,400],
 ['s19chat',tab('friends')+`${friends}openChat('x1');await new Promise(r=>setTimeout(r,300));$('#chatLog').innerHTML=[{me:false,text:'Привет! Заходи, я достроил мост',ts:Date.now()-6e5},{me:true,text:'Уже бегу',ts:Date.now()-5e5},{me:false,text:'Только возьми еды, тут ночь и зомби у входа',ts:Date.now()-4e5}].map(chatBubble).join('')`,400],
 ['s20join',`document.querySelectorAll('dialog[open]').forEach(d=>d.close());joiningId='q';$('#joinTitle').textContent='Мир игрока Мирон';$('#joinDlg').showModal();joinStep({id:'q',step:'sync'});`,400],
 ['s21menu',`joiningId='';`+tab('play')+`toggleAccountMenu(true)`,400],
 ['s22bmenu',`toggleAccountMenu(false);document.querySelector('[data-build-menu]').click()`,400],
 ['s23crash',`closeBuildMenu();$('#crashSummary').textContent='Не хватает памяти. Увеличьте её в параметрах сборки.';$('#crashExcerpt').textContent='java.lang.OutOfMemoryError: Java heap space';$('#crashDlg').showModal()`,400],
 ['s24light',tab('settings')+`document.querySelector('[data-preset=sandstone]').click();openSettingsPane('look')`,500],
 ['s25skin',tab('skin'),900],
 ['_small',({win})=>{win.setSize(820,560)},900],
 ['s26',tab('settings'),300],['s27',tab('mods'),900],['s28',tab('friends')+friends,500],['s29',tab('play'),700],['s30',`osyPlayer.open(null)`,700],
];