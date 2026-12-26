const fs = require('fs'), http = require('http'), path = require('path');
const { png, unpng } = require('./png');

const node = global.fetch, real = (url, options) => node(url, options);
const box = { l: null, was: null, liveWas: null, pick: Promise.resolve(), read: {}, stubs: {}, busy: Promise.resolve() };
const clone = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isMap = x => x && typeof x === 'object' && !Array.isArray(x);

function graft(to, from) {
  if (Array.isArray(from)) {
    const known = new Map(to.filter(x => x?.id).map(x => [x.id, x]));
    to.splice(0, to.length, ...from.map((x, i) => { const old = x?.id ? known.get(x.id) : isMap(x) && isMap(to[i]) && !to[i].id ? to[i] : null; return old ? graft(old, x) : clone(x); }));
    return to;
  }
  for (const key of Object.keys(to)) if (!(key in from)) delete to[key];
  for (const [key, x] of Object.entries(from)) to[key] = isMap(x) && isMap(to[key]) || Array.isArray(x) && Array.isArray(to[key]) ? graft(to[key], x) : clone(x);
  return to;
}

function carry(now, was, fresh) {
  const out = { ...fresh };
  for (const key of new Set([...Object.keys(now), ...Object.keys(was)])) {
    if (same(now[key], was[key])) continue;
    if (key === 'profiles') out.profiles = now.profiles.map(p => { const old = was.profiles.find(x => x.id === p.id), last = fresh.profiles.find(x => x.id === p.id); return old && last ? carry(p, old, last) : p; });
    else if (isMap(now[key]) && isMap(was[key]) && isMap(fresh[key])) out[key] = carry(now[key], was[key], fresh[key]);
    else if (now[key] === undefined) delete out[key]; else out[key] = now[key];
  }
  return out;
}

const cfg = {}, live = {}, gameProcesses = new Map(), view = {};
const raw = (what, arg = null) => box.l.page.run(`osy.invoke(${JSON.stringify('stand:' + what)},${JSON.stringify(arg)})`);
const GAME = ['from', 'open', 'seen', 'parts'], gameOf = g => Object.fromEntries(['id', ...GAME].map(k => [k, g[k]])), plain = x => { const { win, tray, ...rest } = x; return clone({ ...rest, games: null }); };

async function sync() {
  if (!box.l) return;
  await box.pick;
  let now;
  for (;;) {
    const at = { was: clone(cfg), liveWas: plain(live), games: Object.fromEntries([...gameProcesses.values()].map(g => [g.id, clone(gameOf(g))])) }, mark = JSON.stringify(at), send = {};
    const moved = Object.values(at.games).filter(g => box.games?.[g.id] && !same(g, box.games[g.id])), fresh = await raw('look');
    if (box.was && !same(at.was, box.was)) send.config = carry(at.was, box.was, fresh.config);
    if (box.liveWas) for (const key of Object.keys(at.liveWas)) if (key !== 'games' && !same(at.liveWas[key], box.liveWas[key])) (send.live ||= {})[key] = at.liveWas[key];
    if (moved.length) send.games = moved;
    if (Object.keys(send).length) await raw('set', send);
    now = Object.keys(send).length ? await raw('look') : fresh;
    if (mark === JSON.stringify({ was: cfg, liveWas: plain(live), games: Object.fromEntries([...gameProcesses.values()].map(g => [g.id, gameOf(g)])) })) break;
    if (box.was) Object.assign(box, at); else break;
  }
  graft(cfg, now.config); box.was = clone(cfg); Object.assign(view, now.window, { root: now.root, notice: now.notice });
  graft(live, now.live); live.games = gameProcesses; live.win = box.win; box.liveWas = plain(live);
  for (const id of [...gameProcesses.keys()]) if (!now.live.games.some(g => g.id === id)) gameProcesses.delete(id);
  for (const g of now.live.games) gameProcesses.set(g.id, Object.assign(gameProcesses.get(g.id) || { proc: { kill: () => process.kill(g.pid) } }, g));
  box.games = Object.fromEntries(now.live.games.map(g => [g.id, gameOf(g)]));
  lines('trashed.txt', line => (global.trashed ||= []).push(line));
  lines('plan.txt', line => { global.lastLaunch = JSON.parse(line); });
  lines('opened.txt', line => { const picked = /explorer\.exe \/select,"(.*)"$/.exec(line); if (picked) E.shell.showItemInFolder?.(picked[1]); else if (/^https?:/.test(line)) E.shell.openExternal?.(line.trim()); else E.shell.openPath?.(line.trim()); });
}
const synced = () => box.busy = box.busy.catch(() => {}).then(sync);
const notes = name => { try { return fs.readFileSync(path.join(box.l.box, name + '.txt'), 'utf8').split('\n').filter(Boolean); } catch { return []; } }, forget = name => fs.rmSync(path.join(box.l.box, name + '.txt'), { force: true });
function lines(name, work) {
  let text; try { text = fs.readFileSync(path.join(box.l.box, name), 'utf8'); } catch { return; }
  const all = text.split('\n').slice(0, -1), from = box.read[name] || 0; box.read[name] = all.length;
  for (const line of all.slice(from)) work(line);
}

const choose = (fn, key) => { box.pick = Promise.resolve(fn({}, {})).then(r => fs.writeFileSync(box.l.pick, r?.canceled ? '' : [r?.[key]].flat().filter(Boolean).join('\n'))).catch(() => {}); };
const dialog = {
  set showOpenDialog(fn) { this.open = fn; choose(fn, 'filePaths'); }, get showOpenDialog() { return this.open; }, open: async () => ({ canceled: true, filePaths: [] }),
  set showSaveDialog(fn) { this.keep = fn; choose(fn, 'filePath'); }, get showSaveDialog() { return this.keep; }, keep: async () => ({ canceled: true }),
};
const picture = file => ({ toPNG: () => file, toDataURL: () => 'data:image/png;base64,' + file.toString('base64'), toBitmap() { const { data } = unpng(file), out = Buffer.from(data); for (let i = 0; i < out.length; i += 4) [out[i], out[i + 2]] = [out[i + 2], out[i]]; return out; }, getSize() { const { width, height } = unpng(file); return { width, height }; } });
const E = {
  net: { fetch: real }, dialog, shell: {},
  app: { getVersion: () => /^version = "(.+)"/m.exec(fs.readFileSync(path.join(__dirname, '..', 'src-tauri', 'Cargo.toml'), 'utf8'))[1], getPath: what => what === 'userData' ? path.join(box.l.box, 'osylauncher') : box.l.box },
  nativeImage: {
    createFromBitmap(data, { width, height }) { const out = Buffer.from(data); for (let i = 0; i < out.length; i += 4) [out[i], out[i + 2]] = [out[i + 2], out[i]]; return picture(png(width, height, out)); },
    createFromDataURL: url => picture(Buffer.from(url.split(',')[1], 'base64')),
  },
  ipcMain: { removeHandler: channel => { delete box.stubs[channel]; box.stubbed = true; }, handle: (channel, fn) => { box.stubs[channel] = fn; box.stubbed = true; } },
};

const headersOf = all => new Proxy(Object.fromEntries(Object.entries(all).filter(([k]) => !/^(osy-.*|host|connection|content-length|transfer-encoding|accept)$/.test(k))), { get: (to, key) => typeof key === 'string' ? to[key] ?? to[key.toLowerCase()] : to[key] });
const site = http.createServer(async (ask, answer) => {
  const parts = []; for await (const part of ask) parts.push(part);
  const work = ask.headers['osy-direct'] ? global.fetch : E.net.fetch;
  if (work === node || work === real || work.lets?.(ask.headers['osy-url'])) return answer.writeHead(200, { 'osy-pass': '1' }).end();
  const stop = new AbortController(); answer.on('close', () => { if (!answer.writableEnded) stop.abort(); });
  try {
    const body = parts.length ? Buffer.concat(parts) : undefined, reply = await work(ask.headers['osy-url'], { method: ask.method, headers: headersOf(ask.headers), signal: stop.signal, ...body && { body: /json|text|urlencoded/.test(ask.headers['content-type']) ? body.toString() : body } });
    const heads = Object.fromEntries([...reply.headers].filter(([k]) => !/^(content-encoding|transfer-encoding|connection)$/.test(k) && !(k === 'content-length' && reply.headers.has('content-encoding'))));
    answer.writeHead(reply.status, heads); answer.flushHeaders();
    if (reply.body) for await (const part of reply.body) if (!answer.write(part)) await new Promise(resolve => { answer.once('drain', resolve); answer.once('close', resolve); });
    answer.end();
  } catch { ask.socket.destroy(); }
});

const tell = async (name, ...args) => { await synced(); try { return await raw('do', [name, ...args]); } catch (error) { throw new Error(error.message.replace(/^(Error: )+/, '')); } finally { await synced(); } };
const swap = (name, value = null) => tell('swap', name, value);
async function lend(p, work) {
  await synced(); if (cfg.profiles.some(x => x.id === p.id)) return work();
  p.name ||= 'Проба'; cfg.profiles.push(p); try { return await work(); } finally { const at = cfg.profiles.findIndex(x => x.id === p.id); if (at >= 0) cfg.profiles.splice(at, 1); await synced(); }
}
const doors = {
  core: { cfg, live, gameProcesses, save: () => {}, startLog: text => tell('core.startLog', text) },
  loaders: { installLoader: (p, java) => lend(p, () => tell('loaders.installLoader', p.id, java)), loaderNow: p => lend(p, () => tell('loaders.loaderNow', p.id)) },
  autocopy: { copyWorlds: (p, since, { rest = 0 } = {}) => tell('autocopy.copyWorlds', p.id, since, rest) },
  launch: { beat: async (run, at) => Object.assign(run, await tell('launch.beat', run, at)) },
  net: { withMods: async (id, work) => { await tell('net.hold', id, true); try { return await work(); } finally { await tell('net.hold', id, false); } } },
  saves: { createProfileBackup: (p, own) => tell('saves.createProfileBackup', p.id, own), trimOwnBackups: p => tell('saves.trimOwnBackups', p.id) },
  mend: { swap: (staged, dest, previous, bad) => tell('mend.swap', staged, dest, previous, !!bad) },
  world: { watchLanWorld: p => tell('world.watchLanWorld', p.id) },
  achievements: { catalog: p => tell('achievements.catalog', p.id) },
  firstrun: { firstOptions: ({ home, jar, releaseTime }) => tell('firstrun.firstOptions', home, jar, releaseTime), langFor: (day, lang = cfg.locale) => tell('firstrun.langFor', day, lang) },
  crash: { explain: ({ log, mods, report = '' }) => tell('crash.explain', log, mods, report) },
};
const part = name => { name = name.replace(/\.js$/, ''); return new Proxy(doors[name] || {}, { get: (own, what) => what in own ? own[what] : (...args) => tell(`${name}.${String(what)}`, ...args) }); };
async function begin(l, win) {
  Object.assign(box, { l, win, was: null, liveWas: null, games: null, read: {}, stubs: {}, stubbed: false });
  for (const key of Object.keys(cfg)) delete cfg[key];
  await l.page.send('Runtime.addBinding', { name: 'standAsk' });
  l.page.bound = async text => {
    const { id, channel, arg } = JSON.parse(text); let done;
    try { done = { value: await box.stubs[channel]({}, arg) }; } catch (error) { done = { error: error.message }; }
    await l.page.run(`window.standReply(${id},${JSON.stringify(done)})`).catch(() => {});
  };
  await synced();
  const beat = setInterval(() => synced().catch(() => {}), 150); l.closed.then(() => clearInterval(beat));
}
const STUB = `(()=>{const real=osy.invoke,wait=new Map();let n=0;window.stubbed=new Set();window.standReply=(id,r)=>{const w=wait.get(id);wait.delete(id);r.error?w[1](new Error(r.error)):w[0](r.value)};osy.invoke=(c,a)=>stubbed.has(c)?new Promise((y,x)=>{wait.set(++n,[y,x]);standAsk(JSON.stringify({id:n,channel:c,arg:a}))}):real(c,a)})()`;
async function before() {
  await synced();
  if (box.stubbed) { await box.l.page.run(`window.stubbed||${STUB};window.stubbed=new Set(${JSON.stringify(Object.keys(box.stubs))});0`); }
}

const open = () => site.listening ? site.address().port : new Promise(resolve => site.listen(0, '127.0.0.1', () => { site.unref(); resolve(site.address().port); }));
module.exports = { E, part, tell, swap, notes, forget, begin, before, after: synced, open, view, box };
