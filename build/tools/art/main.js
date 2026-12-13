// Рисует логотип, иконки и картинки установщика из того же пейзажа, что и лаунчер.
// Запуск: node_modules\electron\dist\electron.exe build\tools\art
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
app.setPath('userData', path.join(app.getPath('temp'), 'osy-art'));
const build = path.join(__dirname, '..', '..');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 900, height: 600, webPreferences: { contextIsolation: false, sandbox: false } });
  await win.loadFile(path.join(__dirname, 'index.html'));
  const run = code => win.webContents.executeJavaScript(code, true);
  const bytes = url => Buffer.from(url.split(',')[1], 'base64');

  const sizes = [16, 24, 32, 48, 64, 128, 256], pngs = [];
  for (const size of sizes) pngs.push(bytes(await run(`logo(${size}).toDataURL()`)));
  fs.writeFileSync(path.join(build, 'icon.png'), bytes(await run('logo(512).toDataURL()')));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, i) => { const at = 6 + i * 16; head[at] = head[at + 1] = size % 256; head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6); head.writeUInt32LE(pngs[i].length, at + 8); head.writeUInt32LE(offset, at + 12); offset += pngs[i].length; });
  fs.writeFileSync(path.join(build, 'icon.ico'), Buffer.concat([head, ...pngs]));

  const out = path.join(build, 'installer'); fs.mkdirSync(out, { recursive: true });
  for (const [name, hour] of [['install', 11], ['remove', 22]]) for (const scale of [100, 125, 150, 200]) {
    const { w, h, data } = await run(`poster(${scale / 100}, ${hour})`);
    const rgba = Buffer.from(data, 'base64'), row = Math.ceil(w * 3 / 4) * 4, bmp = Buffer.alloc(54 + row * h);
    bmp.write('BM'); bmp.writeUInt32LE(bmp.length, 2); bmp.writeUInt32LE(54, 10); bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(w, 18); bmp.writeInt32LE(h, 22); bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28); bmp.writeUInt32LE(row * h, 34);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 4, d = 54 + (h - 1 - y) * row + x * 3; bmp[d] = rgba[s + 2]; bmp[d + 1] = rgba[s + 1]; bmp[d + 2] = rgba[s]; }
    fs.writeFileSync(path.join(out, `${name}-${scale}.bmp`), bmp);
    if (process.env.OSY_PREVIEW && scale === 125) fs.writeFileSync(path.join(process.env.OSY_PREVIEW, `poster-${name}.png`), bytes(await run('posterUrl')));
  }
  if (process.env.OSY_PREVIEW) fs.writeFileSync(path.join(process.env.OSY_PREVIEW, 'logo.png'), bytes(await run('sheet().toDataURL()')));
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
