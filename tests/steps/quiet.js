const { box } = require('../stand'), must = (ok, text) => { if (!ok) throw new Error(typeof text === 'string' ? text : JSON.stringify(text)); };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
module.exports = [
  ['_в_трее', async ({ win, wait }) => { await wait(1500); must(!win.isVisible(), 'окно показалось само'); must(!await js(win, "return !!document.querySelector('#startupSplash')"), 'заставка осталась'); }, 50],
  ['_открыть', async ({ win, app, wait }) => { app.emit('second-instance'); await wait(500); must(win.isVisible(), 'окно не открылось'); win.hide(); await js(win, "await api.invoke('window:show')"); must(win.isVisible(), 'не показалось'); }, 50],
  ['_покой', async ({ win, wait }) => {
    const count = async ms => { await js(win, "window.drawn=0;window.drawHook||=(()=>{const d=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(...a){drawn++;return d.apply(this,a)};return 1})()"); await wait(ms); return js(win, 'return drawn'); };
    must(!await js(win, 'return document.hidden') && await count(1500) > 200, 'двор не живёт'); win.hide(); await wait(400); must(await js(win, 'return document.hidden'), 'не знает, что спрятан'); const idle = await count(2500); must(idle < 5, 'рисует в трее: ' + idle);
    win.show(); await wait(300); must(await count(1500) > 200, 'не ожил'); win.minimize(); await wait(500); must(await js(win, 'return document.hidden'), 'не знает, что свёрнут'); win.restore(); await wait(500); must(!await js(win, 'return document.hidden'), 'не знает, что развёрнут');
  }, 50],
  ['_игра_на_паузе', async ({ win, wait }) => {
    await js(win, "enterGame('land')"); await wait(1500); const day = () => js(win, "return JSON.stringify([osyGame.current()?.id])"), count = async () => { await js(win, 'window.drawn=0'); await wait(1200); return js(win, 'return drawn'); };
    must(await count() > 100, 'игра не идёт'); win.hide(); await wait(300); must(await count() < 5, 'игра рисуется в трее'); win.show(); await wait(400); must(await count() > 100, 'игра не продолжилась'); must(await day() !== '[null]', 'игра закрылась'); await js(win, 'osyGame.close()');
  }, 50],
  ['_автозапуск', async ({ win }) => {
    const KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Run', now = () => box.l.reg(KEY, 'com.osy.launcher'); await js(win, "await api.invoke('config:set',{ram:5})"); must(!now(), 'другая настройка переписала автозапуск');
    await js(win, "await api.invoke('config:set',{autostart:true})"); must(!now(), 'неустановленная копия записалась в автозапуск'); await js(win, "await api.invoke('config:set',{autostart:false})");
  }, 50],
];
