// Общее для шагов: мышь и код внутри окна.
const inp = (win, type, x, y, o = {}) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...o });
const js = (win, code) => win.webContents.executeJavaScript(code, true);
// Цвет точки развёртки скина.
const px = (win, x, y) => js(win, `[...cx.getImageData(${x},${y},1,1).data].join()`);
module.exports = { inp, js, px };