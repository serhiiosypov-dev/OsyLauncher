// Аккаунты, «Не беспокоить», готовые сборки.
const must = (what, code) => `const ok=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(${JSON.stringify(what)}+': '+JSON.stringify(a))};${code}`;
const message = `window.dispatchEvent(new CustomEvent('osy-social',{detail:{type:'message',message:{id:1,senderId:'x',text:'эй',ts:Date.now()}}}));`;
module.exports = [
  ['features_accounts', must('аккаунты', `apply(await call('login:offline','Alex_1'));apply(await call('login:offline','Steve22'));ok(state.accounts.map(a=>a.name+a.active),['Testerfalse','Alex_1false','Steve22true']);toggleAccountMenu(true)`), 500],
  ['_switch', must('смена аккаунта', `document.querySelector('[data-account="offline:alex_1"]').click();await new Promise(r=>setTimeout(r,500));ok([state.account.name,document.querySelector('#who').textContent],['Alex_1','Alex_1'])`)],
  ['_out', must('выход', `apply(await call('logout','offline:steve22'));apply(await call('logout'));ok([state.account.name,state.accounts.length],['Tester',1])`)],
  ['_disk', ({ data }) => { const cfg = JSON.parse(require('fs').readFileSync(data + '/config.json', 'utf8')); if (cfg.accounts.length !== 1 || cfg.account.name !== 'Tester') throw new Error('аккаунты на диске'); }],
  ['features_dnd', must('не беспокоить', `openTab('friends');socialConnected=true;socialItems=[{id:'x',kind:'friend',nick:'Вася',online:true}];renderFriends();const n=()=>document.querySelectorAll('#toasts .toast').length,out=[n()];${message}out.push(n());document.querySelector('.dnd input').click();${message}window.dispatchEvent(new CustomEvent('osy-social',{detail:{type:'world-ask',id:'x',ask:'invite'}}));out.push(n(),unread.x);ok(out,[0,1,1,2]);document.querySelector('.dnd input').click()`), 500],
  ['features_packs', `document.querySelector('#new').click();document.querySelector('#ppack').click();await new Promise(r=>setTimeout(r,3500));if(document.querySelector('#dlg').open||!document.querySelector('#mods.packs'))throw new Error('готовые сборки не открылись')`, 300],
  ['_refuse', must('плохая сборка', `const e=await osy.invoke('modpack:install','../x').catch(e=>e.message);ok(/Сборка не найдена/.test(e),true)`)],
];