const cp = require('child_process'), fs = require('fs'), net = require('net'), path = require('path');

const stand = require('./stand'), { fetch } = globalThis;

const project = path.join(__dirname, '..'), out = path.join(__dirname, 'out');
const exe = fs.realpathSync.native(process.env.OSY_EXE || path.join(project, 'src-tauri', 'target', 'debug', 'OsyLauncher.exe'));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const freePort = () => new Promise(resolve => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });

function prepare(box, who, { broken = false, thrift = false, config = {} } = {}) {
  const clear = () => fs.rmSync(box, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
  try { clear(); } catch { cp.spawnSync('icacls', [box, '/reset', '/T', '/C', '/Q'], { windowsHide: true, stdio: 'ignore' }); clear(); }
  const data = path.join(box, '.osylauncher'), day = 864e5, iso = d => new Date(Date.now() - d * day).toISOString();
  const key = d => { const x = new Date(Date.now() - d * day); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({
    account: { type: 'offline', name: who === 'A' ? 'Tester' : 'Friend' + who }, onboardingComplete: true, lastProfileId: 'a1', locale: 'ru', s: { hideOnLaunch: false, saveMemory: thrift },
    playLog: who === 'A' ? { [key(6)]: 5400, [key(4)]: 12600, [key(3)]: 2400, [key(1)]: 8200, [key(0)]: 4100 } : { [key(0)]: 4000 },
    profiles: [
      { id: 'a1', name: 'Выживание с друзьями', mc: '1.21.1', type: 'release', loader: 'vanilla', lastPlayed: iso(1), playSeconds: 123000, launches: 41, biome: 'plains' },
      { id: 'b2', name: 'Create и паровозы', mc: '1.20.1', type: 'release', loader: 'forge', lastPlayed: iso(6), playSeconds: 64000, launches: 18, biome: 'badlands' },
      { id: 'd4', name: 'Хардкор', mc: '1.16.5', type: 'release', loader: 'fabric', playSeconds: 9000, launches: 5, biome: 'nether', lastPlayed: iso(20) },
    ],
    ...config,
  }));
  if (broken) { fs.renameSync(path.join(data, 'config.json'), path.join(data, 'config.backup.json')); fs.writeFileSync(path.join(data, 'config.json'), Buffer.alloc(2048)); }
  for (const id of ['a1', 'b2', 'd4']) fs.mkdirSync(path.join(data, 'instances', id, 'mods'), { recursive: true });
  return data;
}

class Page {
  constructor(socket) { this.socket = socket; this.seq = 0; this.calls = new Map(); this.errors = []; socket.addEventListener('message', e => this.read(JSON.parse(e.data))); socket.addEventListener('close', () => { for (const [, r] of this.calls.values()) r(new Error('окно закрылось')); this.calls.clear(); }); }
  read(m) {
    if (m.id) { const c = this.calls.get(m.id); this.calls.delete(m.id); if (c) m.error ? c[1](new Error(m.error.message)) : c[0](m.result); return; }
    if (m.method === 'Page.loadEventFired') { this.turned = Date.now(); const list = this.loaded || []; this.loaded = []; for (const go of list) go(); }
    if (m.method === 'Inspector.targetCrashed') { this.fell = true; this.turned = Date.now(); }
    if (m.method === 'Inspector.targetReloadedAfterCrash') this.fell = false;
    if (m.method === 'Runtime.bindingCalled') this.bound?.(m.params.payload);
    if (m.method === 'Runtime.exceptionThrown') this.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) { const text = m.params.args.map(a => a.value ?? a.description).join(' '); if (!(Date.now() - (this.turned || 0) < 12000 && /^\[TAURI\] Couldn't find callback id|^IPC custom protocol failed/.test(text))) this.errors.push(text); }
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/WebSocket|net::ERR|Failed to load resource/.test(m.params.entry.text)) this.errors.push(m.params.entry.text);
  }
  send(method, params = {}) { return new Promise((resolve, reject) => { if (this.socket.readyState !== 1) return reject(new Error('окно закрылось')); const id = ++this.seq; this.calls.set(id, [resolve, reject]); this.socket.send(JSON.stringify({ id, method, params })); }); }
  async run(code) {
    const r = await this.send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || r.exceptionDetails.exception?.value || r.exceptionDetails.text).split('\n    at ')[0]);
    return r.result.value;
  }
  async shot(file) { const r = await this.send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); }
}

async function attach(port, limit = 30000) {
  for (const end = Date.now() + limit; Date.now() < end; await wait(150)) {
    const list = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).catch(() => []), found = list.find(t => t.type === 'page' && /tauri\.localhost/.test(t.url));
    if (!found) continue;
    const socket = new WebSocket(found.webSocketDebuggerUrl); await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    const page = new Page(socket); for (const part of ['Runtime', 'Page', 'Log']) await page.send(part + '.enable'); return page;
  }
  throw new Error('окно лаунчера не открылось');
}

const RELAY = port => `{const R=WebSocket;window.WebSocket=class extends R{constructor(url,...a){super(/nos\\.lol/.test(url)?'ws://127.0.0.1:${port}':url,...a)}}}`;

async function start({ name, who = 'A', args = [], online = false, relay = 0, fresh = true, env = {}, ...options }) {
  const box = path.join(out, `box${who}-${name}`), data = fresh ? prepare(box, who, options) : path.join(box, '.osylauncher'), port = await freePort(), pick = path.join(box, 'pick.txt');
  fs.mkdirSync(box, { recursive: true });
  const quiet = online ? '' : ' --host-resolver-rules="MAP nos.lol 0.0.0.0, MAP relay.primal.net 0.0.0.0, MAP nostr.mom 0.0.0.0, MAP offchain.pub 0.0.0.0"';
  const child = cp.spawn(exe, args, { cwd: box, stdio: 'inherit', env: { ...process.env, APPDATA: box, ProgramData: box, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-allow-origins=*${quiet}`, OSY_PICK: pick, OSY_OPENED: path.join(box, 'opened.txt'), OSY_ASKED: path.join(box, 'asked.txt'), OSY_LEFT: path.join(box, 'left.txt'), OSY_PLAN: path.join(box, 'plan.txt'), OSY_GAME: 'ping', OSY_REG: name + who + process.pid, OSY_TRASHED: path.join(box, 'trashed.txt'), OSY_NET: 'http://127.0.0.1:' + await stand.open(), OSY_NO_TOAST: '1', ...env } });
  let code = null; const closed = new Promise(resolve => child.once('exit', c => { code = c; resolve(c); }));
  try {
    const page = await attach(port);
    if (relay) { while (!await page.run("document.readyState==='complete'&&typeof state!=='undefined'&&state.profiles.length>0").catch(() => false)) await wait(100); await page.send('Page.setBypassCSP', { enabled: true }); await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RELAY(relay) }); page.turned = Date.now(); await page.run('window.osyOld=1'); await page.send('Page.reload'); while (!await page.run("!window.osyOld&&document.readyState==='complete'&&location.host==='tauri.localhost'").catch(() => false)) await wait(100); }
    for (let i = 0; i < 100 && !await page.run("typeof prefs!=='undefined'&&typeof state!=='undefined'&&state.profiles.length>0").catch(() => false); i++) await wait(100);
    const video = async () => {
      const { webSocketDebuggerUrl } = await fetch(`http://127.0.0.1:${port}/json/version`).then(r => r.json()), socket = new WebSocket(webSocketDebuggerUrl); await new Promise(resolve => { socket.onopen = resolve; });
      const whole = new Page(socket), { processInfo } = await whole.send('SystemInfo.getProcessInfo'), { gpu } = await whole.send('SystemInfo.getInfo'), id = processInfo.find(p => p.type === 'GPU')?.id; socket.close();
      const size = id ? +cp.spawnSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${id}).PrivateMemorySize64`], { encoding: 'utf8', windowsHide: true }).stdout : 0; return { size: size / 1048576, drawn: gpu.featureStatus.gpu_compositing };
    };
    const again = (...more) => cp.spawnSync(exe, more, { stdio: 'ignore', env: { ...process.env, APPDATA: box, ProgramData: box } });
    const registry = `HKCU:\\Software\\OsyTrial\\${env.OSY_REG || name + who + process.pid}`, power = code => cp.spawnSync('powershell', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;${code}`], { encoding: 'utf8', windowsHide: true }).stdout.trim(), words = x => `'${x.replace(/'/g, "''")}'`;
    const sweep = () => cp.spawnSync('reg', ['delete', registry.replace('HKCU:', 'HKCU'), '/f'], { windowsHide: true, stdio: 'ignore' }); process.once('exit', sweep);
    const reg = (key, value) => power(`(Get-Item -LiteralPath ${words(registry + '\\' + key)} -ErrorAction SilentlyContinue).GetValue(${words(value)})`), setReg = (key, value, text) => power(`New-ItemProperty -LiteralPath ${words(registry + '\\' + key)} -Name ${words(value)} -Value ${words(text)} -Force`);
    const stop = async () => { cp.spawnSync(exe, ['--osy-quit'], { env: { ...process.env, APPDATA: box, ProgramData: box } }); await Promise.race([closed, wait(6000)]); if (code === null) child.kill(); sweep(); };
    return { page, data, box, child, pick, port, stop, closed, video, again, reg, setReg, crash: () => { try { return fs.readFileSync(path.join(box, 'osylauncher', 'crash.log'), 'utf8'); } catch { return ''; } } };
  } catch (error) { child.kill(); throw error; }
}

module.exports = { start, prepare, attach, wait, out, project, exe };
