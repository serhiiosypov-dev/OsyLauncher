// Достижения и статистика из миров игрока.
// Список достижений, их названия и значки берём из самой игры и модов, поэтому видны и достижения модов.
// Во время игры ловим строку «… получил достижение …» в выводе игры и сразу сообщаем окну.
const { ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { cfg, ROOT, send } = require('./core');
const { prof, dir } = require('./profiles');
const { openJar, makeArt } = require('./blocks');
const { gameJars, decode } = require('./view');
const { readNbtFile } = require('./nbt');

const FILES = /^(?:data|assets)\/([\w.-]+)\/(?:advancements?\/.+\.json|lang\/\w+\.(?:json|lang)|textures\/(?:item|items|block|blocks)\/.+\.png|models\/.+\.json|blockstates\/.+\.json)$/;
const CACHE = path.join(ROOT, 'cache', 'achievements');
const JOURNAL = path.join(ROOT, 'achievements-live.json');
const FRAMES = new Set(['task', 'goal', 'challenge']);
const list = folder => { try { return fs.readdirSync(folder); } catch { return []; } };
const readJson = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const langOf = locale => ({ ru: 'ru_ru', en: 'en_us', uk: 'uk_ua', de: 'de_de', es: 'es_es', fr: 'fr_fr', pl: 'pl_pl' }[locale] || 'en_us');

// ---------- файлы игры ----------
function jarsOf(p) {
  const folder = dir(p), opened = [];
  for (const file of gameJars(p)) try { opened.push(openJar(file, FILES)); } catch {}
  const mods = path.join(folder, 'mods');
  for (const name of list(mods).filter(f => f.endsWith('.jar')).slice(0, 500)) try { const jar = openJar(path.join(mods, name), FILES); if (jar.spaces.size) opened.push(jar); } catch {}
  return opened;
}
function stampOf(p) {
  const parts = [langOf(cfg.locale), gameLang(p)];
  for (const file of gameJars(p)) try { parts.push(file, fs.statSync(file).size); } catch {}
  const mods = path.join(dir(p), 'mods');
  for (const name of list(mods).filter(f => f.endsWith('.jar'))) try { parts.push(name, fs.statSync(path.join(mods, name)).size); } catch {}
  return crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 20);
}
// Язык, выбранный в самой игре: на нём игра пишет о достижениях в чат.
function gameLang(p) {
  try { const m = /^lang:(\w+)/m.exec(fs.readFileSync(path.join(dir(p), 'options.txt'), 'utf8')); return m ? m[1].toLowerCase() : 'en_us'; } catch { return 'en_us'; }
}

// Переводы: из архивов игры и модов и, для языков кроме английского, из скачанных ресурсов игры.
function parseLang(buffer, legacy) {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  if (!legacy) try { return JSON.parse(text); } catch { return {}; }
  const out = {};
  for (const line of text.split(/\r?\n/)) { const at = line.indexOf('='); if (at > 0 && !line.startsWith('#')) out[line.slice(0, at)] = line.slice(at + 1); }
  return out;
}
function assetLang(p, code) {
  const names = new Set();
  for (const jar of gameJars(p)) {
    const folder = path.dirname(jar);
    names.add(path.basename(folder));
    for (const f of list(folder).filter(f => f.endsWith('.json'))) { const v = readJson(path.join(folder, f)); if (v?.assetIndex?.id) names.add(v.assetIndex.id); }
  }
  for (const name of names) {
    const index = readJson(path.join(ROOT, 'assets', 'indexes', `${name}.json`));
    const entry = index?.objects?.[`minecraft/lang/${code}.json`] || index?.objects?.[`minecraft/lang/${code}.lang`];
    if (!entry?.hash || !/^[0-9a-f]{40}$/.test(entry.hash)) continue;
    try { return parseLang(fs.readFileSync(path.join(ROOT, 'assets', 'objects', entry.hash.slice(0, 2), entry.hash)), !index.objects[`minecraft/lang/${code}.json`]); } catch {}
  }
  return {};
}
function langs(p, jars, code) {
  const out = {};
  const from = c => {
    for (const jar of [...jars].reverse()) for (const key of jar.keys()) {
      const m = /^assets\/[\w.-]+\/lang\/(\w+)\.(json|lang)$/.exec(key);
      if (m && m[1].toLowerCase() === c) { const data = jar.read(key); if (data) Object.assign(out, parseLang(data, m[2] === 'lang')); }
    }
  };
  from('en_us');
  if (code !== 'en_us') { Object.assign(out, assetLang(p, code)); from(code); }
  return out;
}
// Текст из описания достижения: строка, {translate}, {text} или список.
function words(value, lang, depth = 0) {
  if (depth > 6 || value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(v => words(v, lang, depth + 1)).join('');
  if (typeof value !== 'object') return String(value);
  let out = '';
  if (value.translate) {
    const args = (value.with || []).map(v => words(v, lang, depth + 1));
    let i = 0;
    out = String(lang[value.translate] ?? value.fallback ?? value.translate).replace(/%(?:(\d+)\$)?s/g, (_, n) => args[n ? n - 1 : i++] ?? '');
  } else if (value.text !== undefined) out = String(value.text);
  if (Array.isArray(value.extra)) out += value.extra.map(v => words(v, lang, depth + 1)).join('');
  return out;
}

// ---------- значки ----------
function encode(rgba, size = 16) {
  const bgra = Buffer.from(rgba);
  for (let i = 0; i < bgra.length; i += 4) { const r = bgra[i]; bgra[i] = bgra[i + 2]; bgra[i + 2] = r; }
  return nativeImage.createFromBitmap(bgra, { width: size, height: size }).toDataURL();
}
// Первый кадр текстуры, сжатый до 16×16 точек.
function square(img) {
  const side = Math.min(img.width, img.height), out = new Uint8Array(1024);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const s = (Math.floor(y * side / 16) * img.width + Math.floor(x * side / 16)) * 4;
    out.set(img.data.subarray(s, s + 4), (y * 16 + x) * 4);
  }
  return out;
}
function iconMaker(jars) {
  const read = key => { for (const jar of jars) if (jar.has(key)) return jar.read(key); return null; };
  const json = key => { try { return JSON.parse(read(key).toString('utf8')); } catch { return null; } };
  const image = ref => { const [ns, name] = ref.includes(':') ? ref.split(':') : ['minecraft', ref]; const data = read(`assets/${ns}/textures/${name}.png`); try { return data && decode(data); } catch { return null; } };
  let art = null;
  const made = new Map();
  return id => {
    id = String(id || '').toLowerCase();
    if (!/^[\w.-]+(:[\w./-]+)?$/.test(id)) return '';
    if (made.has(id)) return made.get(id);
    const [ns, name] = id.includes(':') ? id.split(':') : ['minecraft', id];
    let img = image(`${ns}:item/${name}`) || image(`${ns}:items/${name}`);
    // Предмет со своей моделью: берём нижний слой текстуры.
    for (let at = `${ns}:item/${name}`, step = 0; !img && at && step < 5; step++) {
      const [mns, mname] = at.includes(':') ? at.split(':') : ['minecraft', at];
      const model = json(`assets/${mns}/models/${mname}.json`); if (!model) break;
      if (model.textures?.layer0) img = image(model.textures.layer0);
      at = model.parent && !/builtin|block\//.test(model.parent) ? model.parent : '';
    }
    let pixels = img ? square(img) : null;
    if (!pixels) {
      art ||= makeArt(() => jars, decode);
      try { const out = art.render(`${ns}:${name}`, {}, 0); if (out.some((v, i) => i % 4 === 3 && v)) pixels = out; } catch {}
    }
    const url = pixels ? encode(pixels) : '';
    made.set(id, url);
    return url;
  };
}

// ---------- список достижений сборки ----------
const catalogs = new Map();
function catalog(p) {
  const stamp = stampOf(p);
  if (catalogs.get(p.id)?.stamp === stamp) return catalogs.get(p.id);
  const file = path.join(CACHE, `${stamp}.json`), cached = readJson(file);
  if (cached?.stamp === stamp) { catalogs.set(p.id, cached); return cached; }
  const jars = jarsOf(p), code = langOf(cfg.locale), game = gameLang(p);
  const shown = langs(p, jars, code), english = code === 'en_us' ? shown : langs(p, jars, 'en_us'), chat = game === code ? shown : game === 'en_us' ? english : langs(p, jars, game);
  const icon = iconMaker(jars), raw = new Map();
  for (const jar of jars) for (const key of jar.keys()) {
    const m = /^(?:data|assets)\/([\w.-]+)\/advancements?\/(.+)\.json$/.exec(key);
    if (!m || /^recipes\//.test(m[2]) || raw.has(`${m[1]}:${m[2]}`)) continue;
    try { const value = JSON.parse(jar.read(key).toString('utf8')); if (value?.display) raw.set(`${m[1]}:${m[2]}`, value); } catch {}
  }
  const items = [];
  for (const [id, value] of raw) {
    const d = value.display, title = words(d.title, shown).trim();
    if (!title) continue;
    let root = id;
    for (let step = 0, at = value.parent; at && raw.has(at) && step < 40; step++) { root = at; at = raw.get(at).parent; }
    items.push({
      id, title: title.slice(0, 80), desc: words(d.description, shown).trim().slice(0, 200),
      en: words(d.title, english).trim().slice(0, 80), chat: words(d.title, chat).trim().slice(0, 80),
      icon: icon(d.icon?.id || d.icon?.item), frame: FRAMES.has(d.frame) ? d.frame : 'task', hidden: d.hidden === true, parent: typeof value.parent === 'string' ? value.parent : '', root,
    });
  }
  const tabs = [...new Set(items.map(i => i.root))].map(root => ({ id: root, title: items.find(i => i.id === root)?.title || root.split(':')[0], icon: items.find(i => i.id === root)?.icon || '' }));
  // Как игра пишет о достижении в чат: по-английски от сервера и на языке игры в чате.
  const phrases = [...new Set([english, chat].flatMap(lang => ['task', 'challenge', 'goal'].map(k => lang[`chat.type.advancement.${k}`])).filter(Boolean))];
  const result = { stamp, items, tabs, phrases };
  if (items.length) try { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file, JSON.stringify(result)); } catch {}
  catalogs.set(p.id, result);
  return result;
}

// ---------- что получено в мирах ----------
function offlineUuid(name) {
  // Так же, как лаунчер выдаёт UUID игроку без лицензии: uuid v3 в пространстве имён DNS.
  const hash = crypto.createHash('md5').update(Buffer.concat([Buffer.from('6ba7b8109dad11d180b400c04fd430c8', 'hex'), Buffer.from(String(name))])).digest();
  hash[6] = (hash[6] & 0x0f) | 0x30; hash[8] = (hash[8] & 0x3f) | 0x80;
  return dashed(hash.toString('hex'));
}
const dashed = hex => String(hex).toLowerCase().replace(/-/g, '').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
function myIds() {
  const ids = new Set();
  for (const a of [cfg.account, ...(cfg.accounts || [])].filter(Boolean)) {
    if (a.type === 'ms' && /^[0-9a-f-]{32,36}$/i.test(a.uuid || '')) ids.add(dashed(a.uuid));
    if (a.name) ids.add(offlineUuid(a.name));
  }
  return ids;
}
// Файл игрока в мире: свой UUID, владелец одиночного мира или единственный файл.
function ownFile(world, kind) {
  const folder = [path.join(world, 'players', kind), path.join(world, kind)].find(f => fs.existsSync(f));
  if (!folder) return '';
  const files = list(folder).filter(f => /^[0-9a-f-]{36}\.json$/i.test(f));
  const ids = myIds();
  try { const owner = readNbtFile(path.join(world, 'level.dat')).Data.singleplayer_uuid?.toString('hex'); if (owner) ids.add(dashed(owner)); } catch {}
  const mine = files.find(f => ids.has(f.slice(0, 36).toLowerCase()));
  if (mine) return path.join(folder, mine);
  return files.length === 1 ? path.join(folder, files[0]) : '';
}
const when = text => { const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)$/.exec(String(text)); const at = m ? Date.parse(`${m[1]}T${m[2]}${m[3]}:${m[4]}`) : NaN; return Number.isFinite(at) ? at : 0; };
function progress(world) {
  const data = readJson(ownFile(world, 'advancements')), done = {};
  if (!data || typeof data !== 'object') return done;
  for (const [id, value] of Object.entries(data)) {
    if (!value || value.done !== true || /:recipes\//.test(id)) continue;
    done[id] = Math.max(0, ...Object.values(value.criteria || {}).map(when));
  }
  return done;
}
const EMPTY = () => ({ blocks: 0, kills: 0, meters: 0, diamonds: 0, deaths: 0, fish: 0, jumps: 0, ticks: 0 });
function stats(world) {
  const out = EMPTY(), data = readJson(ownFile(world, 'stats'));
  if (!data) return out;
  const num = v => Math.max(0, Number(v) || 0);
  if (data.stats) {
    const s = data.stats, c = s['minecraft:custom'] || {}, mined = s['minecraft:mined'] || {};
    out.blocks = Object.values(mined).reduce((a, v) => a + num(v), 0);
    out.diamonds = num(mined['minecraft:diamond_ore']) + num(mined['minecraft:deepslate_diamond_ore']);
    out.kills = num(c['minecraft:mob_kills']); out.deaths = num(c['minecraft:deaths']); out.fish = num(c['minecraft:fish_caught']); out.jumps = num(c['minecraft:jump']);
    out.meters = (num(c['minecraft:walk_one_cm']) + num(c['minecraft:sprint_one_cm']) + num(c['minecraft:crouch_one_cm']) + num(c['minecraft:swim_one_cm']) + num(c['minecraft:walk_under_water_one_cm']) + num(c['minecraft:walk_on_water_one_cm'])) / 100;
    out.ticks = num(c['minecraft:play_time'] ?? c['minecraft:play_one_minute']);
  } else {
    // 1.12: плоский список «stat.…».
    for (const [k, v] of Object.entries(data)) if (k.startsWith('stat.mineBlock.')) { out.blocks += num(v); if (/diamond_ore$/.test(k)) out.diamonds += num(v); }
    out.kills = num(data['stat.mobKills']); out.deaths = num(data['stat.deaths']); out.fish = num(data['stat.fishCaught']); out.jumps = num(data['stat.jump']);
    out.meters = (num(data['stat.walkOneCm']) + num(data['stat.sprintOneCm']) + num(data['stat.crouchOneCm']) + num(data['stat.swimOneCm'])) / 100;
    out.ticks = num(data['stat.playOneMinute']);
  }
  return out;
}
const add = (a, b) => { for (const k of Object.keys(a)) a[k] += b[k] || 0; return a; };
function worlds(p) {
  const saves = path.join(dir(p), 'saves');
  return list(saves).filter(name => !name.startsWith('.osy-') && fs.existsSync(path.join(saves, name, 'level.dat'))).map(name => ({ name, root: path.join(saves, name) }));
}

// Достижения, замеченные во время игры (в том числе на серверах, где файлов мира у нас нет).
const journal = () => readJson(JOURNAL) || {};
function remember(p, id, at) {
  const all = journal(), mine = all[p.id] ||= {};
  if (mine[id]) return;
  mine[id] = at;
  try { fs.writeFileSync(JOURNAL, JSON.stringify(all)); } catch {}
}

function details(p) {
  const cat = catalog(p), all = {}, out = [], total = EMPTY();
  for (const w of worlds(p)) {
    const done = progress(w.root);
    for (const [id, at] of Object.entries(done)) if (!all[id] || (at && at < all[id].at)) all[id] = { at, world: w.name };
    out.push({ name: w.name, done });
    add(total, stats(w.root));
  }
  for (const [id, at] of Object.entries(journal()[p.id] || {})) if (!all[id]) all[id] = { at, world: '' };
  return { supported: cat.items.length > 0, items: cat.items.map(({ en, chat, ...item }) => item), tabs: cat.tabs, worlds: out, done: all, stats: total };
}
ipcMain.handle('ach:list', (_, id) => {
  const p = prof(id); if (!p) throw new Error('Сборка не найдена');
  return details(p);
});
// Сводка для профиля: сколько получено во всех сборках, последние достижения и общая статистика.
ipcMain.handle('ach:summary', () => {
  const recent = [], per = {}, total = EMPTY();
  let done = 0, of = 0;
  for (const p of cfg.profiles) {
    const played = worlds(p).some(w => ownFile(w.root, 'advancements')) || journal()[p.id];
    if (!played) continue;
    let d; try { d = details(p); } catch { continue; }
    const byId = new Map(d.items.map(i => [i.id, i]));
    const got = Object.entries(d.done).filter(([id]) => byId.has(id));
    per[p.id] = { done: got.length, of: d.items.filter(i => !i.hidden).length };
    done += got.length; of += per[p.id].of; add(total, d.stats);
    for (const [id, v] of got) { const i = byId.get(id); recent.push({ profileId: p.id, id, title: i.title, desc: i.desc, icon: i.icon, frame: i.frame, at: v.at }); }
  }
  recent.sort((a, b) => b.at - a.at);
  return { done, of, per, stats: total, recent: recent.slice(0, 60) };
});

// ---------- во время игры ----------
const sessions = new Map();
function escape(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function matcher(cat) {
  return cat.phrases.map(phrase => {
    let order = [], i = 0;
    const body = escape(phrase).replace(/%(?:(\d+)\\\$)?s/g, (_, n) => { order.push(n ? n - 1 : i++); return '(.+?)'; });
    return { re: new RegExp(`${body}\\s*$`), order };
  });
}
function start(p) {
  const session = { p, seen: new Set(), ready: null, queue: [] };
  sessions.set(p.id, session);
  // Список готовим в фоне, чтобы не задержать запуск игры.
  setTimeout(() => {
    try { const cat = catalog(p); session.ready = { cat, rules: matcher(cat), byTitle: new Map(cat.items.flatMap(i => [i.title, i.en, i.chat].filter(Boolean).map(t => [t.toLowerCase(), i]))) }; } catch { session.ready = { cat: { items: [] }, rules: [], byTitle: new Map() }; }
    for (const line of session.queue.splice(0)) line_(session, line);
  }, 1500);
  return session;
}
function line_(session, text) {
  if (!session.ready) { if (session.queue.length < 200 && /advancement|достижени|цел|испытани|\[/i.test(text)) session.queue.push(text); return; }
  const me = String(cfg.account?.name || '');
  for (const raw of String(text).split(/\r?\n/)) {
    if (!raw.includes('[') || !me || !raw.includes(me)) continue;
    for (const rule of session.ready.rules) {
      const m = rule.re.exec(raw); if (!m) continue;
      const parts = rule.order.map(k => m[k + 1]), who = String(parts[0] || '').trim(), title = String(parts[1] || '').trim().replace(/^[«"]?\[?(.*?)\]?[»"]?$/, '$1');
      if (!(who === me || who.endsWith(' ' + me) || who.endsWith('>' + me) || who.endsWith(']' + me))) continue;
      // Сервер пишет о достижении по-английски, чат — на языке игры: одно достижение приходит дважды.
      const item = session.ready.byTitle.get(title.toLowerCase()), key = item?.id || title.toLowerCase(), at = Date.now();
      if (!title || session.seen.has(key)) break;
      session.seen.add(key);
      if (item) remember(session.p, item.id, at);
      send('ach:got', { profileId: session.p.id, profile: session.p.name, id: item?.id || '', title: item?.title || title, desc: item?.desc || '', icon: item?.icon || '', frame: item?.frame || 'task', at });
      break;
    }
  }
}
function onLine(p, text) { line_(sessions.get(p.id) || start(p), text); }
function onClose(p) {
  sessions.delete(p.id);
  // Игра дописывает файлы мира при выходе: даём ей пару секунд.
  setTimeout(() => send('ach:changed', { id: p.id }), 2500);
}

module.exports = { onLine, onClose, catalog, details, offlineUuid };
