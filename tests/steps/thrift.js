const { must, js, wait, HELP } = require('./rescue').kit;
const ink = sel => `(()=>{const c=document.querySelector('${sel}');if(!c)return -1;const t=document.createElement('canvas');t.width=c.width;t.height=c.height;const g=t.getContext('2d');g.drawImage(c,0,0);const d=g.getImageData(0,0,t.width,t.height).data,seen=new Set();for(let i=0;i<d.length;i+=404)if(d[i+3])seen.add(d[i]<<16|d[i+1]<<8|d[i+2]);return seen.size})()`;
module.exports = [
  ['_без_видеокарты', async ({ app }) => { const { size, drawn } = await app.video(); must(/^(disabled|unavailable|software)/.test(drawn), drawn); must(size < 200, 'процесс видеокарты: ' + size); return [Math.round(size), drawn]; }],
  ['thrift_yard', async ({ win }) => { const n = await js(win, `return ${ink('#scene')}`); must(n > 20, 'двор пустой: ' + n); }],
  ['thrift_skin', async ({ win }) => js(win, `${HELP}document.querySelector('nav [data-tab=skin]').click();await until(()=>$('#skinModel').children.length)`), 900],
  ['thrift_editor', async ({ win }) => js(win, `document.querySelector('nav [data-tab=skin]').click();document.querySelector('#skinMode [data-mode=draw]').click()`), 900],
  ['thrift_game', async ({ win }) => {
    await js(win, "document.querySelector('nav [data-tab=play]').click();document.querySelectorAll('dialog[open]').forEach(d=>d.close());localStorage.setItem('osy.game.help','1');enterGame('land',{seed:'память',mode:'creative'})"); await wait(2500);
    const n = await js(win, 'return new Promise(r=>{let n=0;const t=performance.now(),f=()=>{n++;performance.now()-t<2000?requestAnimationFrame(f):r(n/2)};requestAnimationFrame(f)})'); must(n > 25, 'кадров в секунду: ' + n); return Math.round(n);
  }, 300],
];
