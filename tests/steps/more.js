const base=require('./screens.js'); const pick=n=>base.find(x=>x[0]===n);
const friends=pick('s03friends')[1];
module.exports=[
 ['_x','await new Promise(r=>setTimeout(r,500));return 1'],
 ['t01prof',`osyPlayer.open(null)`,1000],
 ['t02skin',`openTab('skin')`,1200],
 ['t03friends',friends,500],
 ['t04empty',`socialItems=[];socialConnected=true;renderFriends()`,500],
 ['t05join',`socialItems=[{kind:'friend',id:'x1',nick:'Мирон',online:true,worldAvailable:true,card:osyCleanCard({nick:'Мирон',banner:'biome:cherry',skin:osySkin.starter('Лютик')})}];osySocial.joinWorld=()=>new Promise(()=>{});joinFriend('x1');joinStep({id:'x1',step:'sync'})`,600],
 ['t06onb',`document.querySelectorAll('dialog[open]').forEach(d=>d.close());state.onboardingComplete=false;state.onboardingShown=false;startOnboarding();for(let i=0;i<3;i++)$('#onboardingNext').click();`,600],
 ['t07foot',`document.querySelectorAll('dialog[open]').forEach(d=>d.close());openTab('play');$('#bar').hidden=false;$('#fill').style.width='42%';say('Скачиваю файлы игры 42%');$('#downloadStrip').hidden=false;$('#downloadText').textContent='minecraft-26.4.jar';$('#downloadMeta').textContent='12.4 MB / 29.0 MB   3.1 MB/s';toast('Обложка сборки обновлена')`,700],
 ['t08stor',`$('#bar').hidden=true;$('#downloadStrip').hidden=true;$('#storageOpen').click()`,900],
 ['t09modh',`document.querySelectorAll('dialog[open]').forEach(d=>d.close());openTab('mods');state.sel=state.profiles[1].id;fillProfSelect();searchMods();listInstalled()`,3500],
 ['_light',`document.querySelector('[data-preset=birch]').click();return 1`,300],
 ['t10modl',`return 1`,200],
 ['_small',({win})=>{win.setSize(820,560)},900],
 ['t11mods',`openTab('mods');$('#mprof').value=state.profiles[1].id;searchMods()`,3000],
 ['t12fr',friends,500],['t13prof',`osyPlayer.open(null)`,900],['t14skin',`openTab('skin')`,900],
 ['t15prof','document.querySelector("[data-preset=lapis]").click();osyPlayer.open(null);document.querySelector("#profile").scrollTop=300',900],
];