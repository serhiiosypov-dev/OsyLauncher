// Лаунчер для проверок: своя папка, без настоящего Minecraft и без реле друзей.
// Шаг — [имя, код или функция, пауза]; имя с «_» — без снимка экрана.
const { app, session } = require('electron');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const Module = require('module'), EventEmitter = require('events');

const project = path.join(__dirname, '..', '..'), who = process.env.OSY_WHO || 'A', out = path.join(project, 'tests', 'out'), box = path.join(out, 'box' + who);
fs.rmSync(box, { recursive: true, force: true });
fs.mkdirSync(box, { recursive: true });
app.setPath('appData', box); app.setPath('userData', path.join(box, 'ud'));
process.env.ProgramData = box;
app.setLoginItemSettings = () => {};

const data = path.join(box, '.osylauncher'), day = 864e5;
const iso = d => new Date(Date.now() - d * day).toISOString();
const key = d => { const x = new Date(Date.now() - d * day); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
fs.mkdirSync(data, { recursive: true });
fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({
  account: { type: 'offline', name: who === 'A' ? 'Tester' : 'Friend' + who }, onboardingComplete: true, lastProfileId: 'a1', locale: 'ru', s: { hideOnLaunch: false },
  playLog: who === 'A' ? { [key(6)]: 5400, [key(4)]: 12600, [key(3)]: 2400, [key(1)]: 8200, [key(0)]: 4100 } : { [key(0)]: 4000 },
  profiles: [
    { id: 'a1', name: 'Выживание с друзьями', mc: '1.21.1', type: 'release', loader: 'vanilla', lastPlayed: iso(1), playSeconds: 123000, launches: 41, biome: 'plains' },
    { id: 'b2', name: 'Create и паровозы', mc: '1.20.1', type: 'release', loader: 'forge', lastPlayed: iso(6), playSeconds: 64000, launches: 18, biome: 'badlands' },
    { id: 'd4', name: 'Хардкор', mc: '1.16.5', type: 'release', loader: 'fabric', playSeconds: 9000, launches: 5, biome: 'nether', lastPlayed: iso(20) },
  ],
}));
for (const id of ['a1', 'b2', 'd4']) fs.mkdirSync(path.join(data, 'instances', id, 'mods'), { recursive: true });

// С настоящими реле связываемся только в проверке двух лаунчеров.
app.whenReady().then(() => session.defaultSession.webRequest.onBeforeRequest({ urls: ['wss://*/*'] }, (d, cb) => cb({ cancel: process.env.OSY_PUBLIC !== '1' })));
// Вместо Minecraft — программа, которая просто ждёт.
const load = Module._load;
Module._load = function (id, ...rest) {
  if (id === 'minecraft-launcher-core') return {
    Client: class extends EventEmitter { async launch(options) { global.lastLaunch = options; const p = cp.spawn('ping', ['-n', '120', '127.0.0.1'], { windowsHide: true }); p.stdout.on('data', d => this.emit('data', String(d))); p.on('close', (code, signal) => this.emit('close', code, signal)); return p; } },
    Authenticator: { getAuth: name => ({ name, uuid: '3f1b6c1e-8d1c-3a5a-9a1c-111122223333' }) },
  };
  if (id === 'minecraft-launcher-core/components/handler') return class {};
  return load.call(this, id, ...rest);
};
process.chdir(project);
require(path.join(project, 'main.js'));

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let bad = 0;
app.on('browser-window-created', (_, win) => {
  const errors = [];
  win.webContents.on('console-message', e => { if (e.level === 'warning' || e.level === 'error') errors.push(`${path.basename(e.sourceId || '')}:${e.lineNumber} ${e.message}`); });
  win.webContents.once('did-finish-load', async () => {
    // Настоящее уведомление создаёт в «Пуске» ярлык Electron.
    // Окно «Что нового» показывается обновившимся; в проверках оно мешало бы снимкам.
    await win.webContents.executeJavaScript("window.Notification = class {}; localStorage.setItem('osy-yard-news-2', '1'); 0");
    await wait(2500);
    try {
      for (const [name, code, ms] of require(path.join(project, 'tests', 'steps', process.env.OSY_STEPS))) {
        let result;
        try { result = typeof code === 'function' ? await code({ win, data, app, wait }) : await win.webContents.executeJavaScript(`(async()=>{${code}})()`, true); }
        catch (error) { result = 'ОШИБКА ' + (error.stack || error); }
        await wait(ms || 500);
        if (result !== undefined) console.log(who, name, JSON.stringify(result));
        if (/^(ОШИБКА|TIMEOUT)/.test(String(result))) bad++;
        if (!name.startsWith('_')) fs.writeFileSync(path.join(out, name + '.png'), (await win.webContents.capturePage()).toPNG());
      }
    } catch (error) { bad++; console.log(who, error); }
    for (const error of errors) console.log(who, 'окно:', error);
    const crash = path.join(app.getPath('userData'), 'crash.log');
    if (fs.existsSync(crash)) { bad++; console.log(fs.readFileSync(crash, 'utf8')); }
    app.exit(bad || errors.length ? 1 : 0);
  });
});
setTimeout(() => { console.log(who, 'TIMEOUT'); app.exit(1); }, Number(process.env.OSY_LIMIT || 150000));