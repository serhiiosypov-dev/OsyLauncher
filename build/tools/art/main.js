// Рисует логотип, иконки и картинки установщика из того же пейзажа, что и лаунчер.
// Запуск: node_modules\electron\dist\electron.exe build\tools\art [--icons]
// Без --icons пересобираются только картинки и фильмы установщика.
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
app.setPath('userData', path.join(app.getPath('temp'), 'osy-art'));
const build = path.join(__dirname, '..', '..');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 900, height: 600, webPreferences: { contextIsolation: false, sandbox: false, nodeIntegration: true } });
  await win.loadFile(path.join(__dirname, 'index.html'));
  const run = code => win.webContents.executeJavaScript(code, true);
  const bytes = url => Buffer.from(url.split(',')[1], 'base64');

  if (process.argv.includes('--icons')) {
    const sizes = [16, 24, 32, 48, 64, 128, 256], pngs = [];
    for (const size of sizes) pngs.push(bytes(await run(`logo(${size}).toDataURL()`)));
    fs.writeFileSync(path.join(build, 'icon.png'), bytes(await run('logo(512).toDataURL()')));
    const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
    let offset = head.length;
    sizes.forEach((size, i) => { const at = 6 + i * 16; head[at] = head[at + 1] = size % 256; head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6); head.writeUInt32LE(pngs[i].length, at + 8); head.writeUInt32LE(offset, at + 12); offset += pngs[i].length; });
    fs.writeFileSync(path.join(build, 'icon.ico'), Buffer.concat([head, ...pngs]));
  }

  const out = path.join(build, 'installer'); fs.mkdirSync(out, { recursive: true });
  for (const kind of ['install', 'remove']) for (const scale of [100, 125, 150, 200]) {
    const url = await run(`makeFilm(${scale}, '${kind}', ${JSON.stringify(out)})`);
    if (process.env.OSY_PREVIEW && scale === 125) fs.writeFileSync(path.join(process.env.OSY_PREVIEW, `poster-${kind}.png`), bytes(url));
  }
  if (process.env.OSY_PREVIEW) fs.writeFileSync(path.join(process.env.OSY_PREVIEW, 'logo.png'), bytes(await run('sheet().toDataURL()')));
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });