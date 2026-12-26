const { spawn, spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const { start, wait, out, project } = require('./launcher'), stand = require('./stand');

const HOLD = "localStorage.setItem('osy-yard-news-5','1');localStorage.setItem('osy.game.full','0');prefs.winterOnly=false;syncWinter();0";
const window_ = l => {
  const run = code => l.page.run(code), ask = (what, arg) => run(`osy.invoke('window:${what}'${arg === undefined ? '' : ',' + JSON.stringify(arg)})`);
  const mouse = { mouseDown: 'mousePressed', mouseUp: 'mouseReleased', mouseMove: 'mouseMoved', mouseWheel: 'mouseWheel' };
  return {
    page: l.page, ask, run,
    setSize: async (width, height) => { await l.page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false }); await wait(150); },
    setContentSize(width, height) { return this.setSize(width, height); },
    maximize: () => ask('maximize'), unmaximize: () => ask('restore'), minimize: () => ask('minimize'), restore: () => stand.tell('window.act', 'unminimize'), show: () => stand.tell('window.act', 'show'), hide: () => stand.tell('window.act', 'hide'),
    getBounds: () => ({ x: stand.view.x, y: stand.view.y, width: stand.view.width, height: stand.view.height }), setBounds: b => stand.tell('window.place', b),
    getContentSize: () => [stand.view.width, stand.view.height], isVisible: () => stand.view.visible, isFullScreen: () => stand.view.full, isDestroyed: () => false, setFullScreen: on => ask('full', on), reload: () => { l.page.turned = Date.now(); return ask('reload'); }, close: () => ask('close'),
    webContents: {
      debugger: { attach: () => {}, sendCommand: (what, arg) => l.page.send(what, arg) },
      once: (what, go) => (l.page.loaded ||= []).push(go), isCrashed: () => !!l.page.fell, isLoading: () => false, getZoomFactor: () => stand.view.zoom,
      forcefullyCrashRenderer: () => { l.page.fell = true; l.page.send('Page.crash').catch(() => {}); },
      executeJavaScript: async code => { await stand.before(); try { return await run(code); } finally { await stand.after().catch(() => {}); } },
      capturePage: async () => { const r = await l.page.send('Page.captureScreenshot', { format: 'png' }); return { toPNG: () => Buffer.from(r.data, 'base64') }; },
      reload: () => { l.page.turned = Date.now(); return ask('reload'); },
      send: (channel, data) => run(`osy.tell(${JSON.stringify(channel)},${JSON.stringify(data)})`),
      sendInputEvent: e => e.type === 'keyDown' || e.type === 'keyUp'
        ? l.page.send('Input.dispatchKeyEvent', { type: e.type, key: e.keyCode, code: e.keyCode })
        : l.page.send('Input.dispatchMouseEvent', { type: mouse[e.type], x: e.x, y: e.y, button: e.type === 'mouseMove' ? 'none' : e.button || 'left', buttons: e.type === 'mouseUp' ? 0 : 1, clickCount: e.clickCount || 1, deltaX: 0, deltaY: -(e.deltaY || 0) }),
    },
  };
};

async function launcher(name, { only, steps = name, who = 'A', limit = 150000, ...options } = {}) {
  let bad = 0, l, stage = 'запуск';
  const say = (...x) => console.log(options.pair ? who : name, ...x);
  const stop = setTimeout(() => { say('TIMEOUT', stage); l?.child.kill(); process.exit(1); }, limit);
  process.env.OSY_WHO = who;
  try {
    l = await start({ name, who, ...options });
    await l.page.run(HOLD); await wait(1500);
    const win = window_(l); await stand.begin(l, win);
    const app = { video: l.video, emit: () => l.again(), getPath: what => what === 'userData' ? path.join(l.box, 'osylauncher') : l.box };
    for (const [title, code, ms] of require(path.join(__dirname, 'steps', steps + '.js')).filter(([title]) => !only || only.test(title))) {
      let result; stage = title;
      try { result = typeof code === 'function' ? await code({ win, data: l.data, app, wait, l }) : await l.page.run(`(async()=>{${code}})()`); }
      catch (error) { result = 'ОШИБКА ' + (error.stack || error); }
      await wait(ms || 500);
      if (result !== undefined) say(title, JSON.stringify(result).slice(0, 1500));
      if (/^(ОШИБКА|TIMEOUT)/.test(String(result))) bad++;
      if (!title.startsWith('_')) await l.page.shot(path.join(out, title + '.png'));
    }
  } catch (error) { bad++; say(error); }
  clearTimeout(stop);
  if (l) {
    for (const error of l.page.errors) { bad++; say('окно:', String(error).slice(0, 600)); }
    if (l.crash()) { bad++; say(l.crash()); }
    await l.stop();
  }
  return !bad;
}

const both = async (steps, limit, online = false) => {
  fs.rmSync(path.join(out, 'sync-' + steps), { recursive: true, force: true });
  const post = online === 'post' ? await require('./relay').open() : null;
  const done = await Promise.all(['A', 'B'].map(who => new Promise(resolve => spawn(process.execPath, [__filename, '--one', steps, who, String(limit), online === true ? '1' : '', post?.port || ''], { stdio: 'inherit' }).on('close', code => resolve(code === 0)))));
  post?.close(); return done.every(Boolean);
};

const PLAIN = ['features', 'world', 'game', 'sandbox', 'adventure', 'screens', 'more', 'skin', 'dress', 'english', 'ukrainian', 'yard', 'places', 'together', 'mates', 'core', 'mods', 'looks', 'network', 'guard', 'builds', 'loaders', 'edge', 'keep', 'rescue', 'tidy', 'safe', 'handy', 'fresh', 'many', 'season', 'join', 'bits', 'first', 'care', 'deep'];
const SUITES = {
  unit: () => spawnSync('cargo', ['test'], { cwd: path.join(project, 'src-tauri'), stdio: 'inherit' }).status === 0,
  ...Object.fromEntries(PLAIN.map(name => [name, () => launcher(name)])),
  setup: () => require('./setup')(),
  loaders: () => launcher('loaders', { limit: 240000 }),
  tune: () => launcher('tune', { env: { OSY_DISCORD: require('./steps/tune').PIPE } }),
  broken: () => launcher('broken', { broken: true }), quiet: () => launcher('quiet', { args: ['--osy-hidden'] }), thrift: () => launcher('thrift', { thrift: true }),
  duo: () => both('duo', 150000), quest: () => both('quest', 150000), crew: () => both('crew', 150000),
  coop: () => both('coop', 360000, true), pair: () => both('pair', 200000, 'post'), pairnet: () => both('pair', 420000, true),
};
const ONLINE = new Set(['coop', 'pairnet']);

const PAIRS = new Set(['duo', 'quest', 'crew', 'pair', 'coop', 'pairnet']);
const alone = name => new Promise(resolve => { let text = ''; const child = spawn(process.execPath, [__filename, name], { stdio: ['ignore', 'pipe', 'pipe'] }); for (const pipe of [child.stdout, child.stderr]) pipe.on('data', part => { text += part; }); child.on('close', code => resolve({ name, good: code === 0, text })); });

async function pool(names) {
  const failed = [], left = [...names]; let room = 4; const running = new Set();
  while (left.length || running.size) {
    const at = left.findIndex(name => (PAIRS.has(name) ? 2 : 1) <= room);
    if (at < 0) { await Promise.race(running); continue; }
    const [name] = left.splice(at, 1), size = PAIRS.has(name) ? 2 : 1; room -= size;
    const work = alone(name).then(r => { room += size; running.delete(work); console.log(`${r.good ? 'прошло' : 'НЕ ПРОШЛО'}: ${name}`); if (!r.good) { failed.push(name); console.log(r.text.split('\n').filter(l => /ОШИБКА|TIMEOUT|окно:|panicked|Error/.test(l)).map(l => '  ' + l.slice(0, 700)).join('\n')); } }); running.add(work);
  }
  const bad = [];
  for (const name of failed) { console.log(`\n== ещё раз: ${name}`); const r = await alone(name); if (!r.good) { bad.push(name); console.log(r.text); } }
  return bad;
}

(async () => {
  const args = process.argv.slice(2);
  if (args[0] === '--one') { const [, steps, who, limit, online, relay] = args; process.exit(await launcher(steps, { who, limit: +limit, online: !!online, relay: +relay, pair: true }) ? 0 : 1); }
  const names = args.length ? args : Object.keys(SUITES).filter(name => !ONLINE.has(name));
  for (const asked of names) {
    const [name, part] = asked.split(':');
    if (!SUITES[name]) { console.log(`Нет такой проверки: ${name}. Есть: ${Object.keys(SUITES).join(', ')}`); process.exit(1); }
    if (part) SUITES[asked] = () => launcher(name, { only: new RegExp(part) });
  }
  const failed = names.length > 1 ? await pool(names) : await SUITES[names[0]]() ? [] : names;
  console.log(failed.length ? `\nНе прошло: ${failed.join(', ')}` : '\nВсё прошло.');
  process.exit(failed.length ? 1 : 0);
})();