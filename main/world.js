// Мир для друзей: поиск открытого мира, сборка друга, канал между компьютерами.
const { ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const os = require('os');
const crypto = require('crypto');
const { live, send, cfg, save, LOGFILE } = require('./core');
const { getJson, hashFile, download, readLogTail, readLogHead } = require('./net');
const { dir, prof } = require('./profiles');
const { readModManifest, writeModManifest } = require('./content');

const rtcTcpSockets = new Map();
const RTC_MAX_STREAMS = 24;
let rtcTcpServer = null, rtcBeacon = null, rtcHostPort = 0, rtcStreamSeq = 0;
const knownLanPorts = new Set();
const HDR = { 'Content-Type': 'application/json', 'User-Agent': 'OsyLauncher/1.0' };

const friendKey = d => d.n + ':' + d.name;
// ставит (или обновляет) сборку друга: профиль + моды с Modrinth по id версий
async function syncPack(inv) {
  send('progress', { pct: -1, text: `Проверяю сборку ${inv.name}…` });
  let p = cfg.profiles.find(x => x.friend === friendKey(inv));
  if (!p) {
    p = { id: 'f' + Date.now().toString(36), name: `${inv.name} (${inv.n})`, friend: friendKey(inv) };
    cfg.profiles.push(p);
  }
  Object.assign(p, { mc: inv.mc, type: inv.t || 'release', loader: inv.l });
  save();
  const mdir = path.join(dir(p), 'mods');
  fs.mkdirSync(mdir, { recursive: true });
  const previousManifest = readModManifest(p);
  const vers = inv.v.length ? await getJson(`https://api.modrinth.com/v2/versions?ids=${encodeURIComponent(JSON.stringify(inv.v))}`) : [];
  const want = new Set();
  const importedManifest = {};
  let i = 0;
  for (const v of vers) {
    const f = v.files.find(x => x.primary) || v.files[0];
    const filename = path.basename(String(f?.filename || ''));
    if (!filename.toLowerCase().endsWith('.jar') || !f.url || !f.hashes?.sha1) continue;
    const dest = path.join(mdir, filename);
    want.add(filename);
    send('progress', { pct: Math.round((i + 1) / Math.max(vers.length, 1) * 100), text: `Сборка друга · мод ${i + 1}/${vers.length}: ${filename}` });
    if (!fs.existsSync(dest) || await hashFile(dest, 'sha1') !== f.hashes.sha1) {
      const temp = path.join(mdir, `.osy-friend-${crypto.randomBytes(6).toString('hex')}.jar`);
      await download(f.url, temp, filename);
      if (await hashFile(temp, 'sha1') !== f.hashes.sha1) { fs.rmSync(temp, { force: true }); throw new Error(`Контрольная сумма мода ${filename} не совпала`); }
      fs.rmSync(dest, { force: true });
      fs.renameSync(temp, dest);
    }
    importedManifest[filename] = { project: v.project_id, versionId: v.id, version: v.version_number, published: v.date_published, mc: inv.mc, loader: inv.l, dependencies: (v.dependencies || []).filter(dep => dep.project_id && ['required', 'incompatible'].includes(dep.dependency_type)).map(dep => ({ project: dep.project_id, type: dep.dependency_type })) };
    i++;
  }
  for (const oldFile of Object.keys(previousManifest)) {
    const oldName = path.basename(oldFile), activeName = oldName.replace(/\.disabled$/i, '');
    if (activeName.toLowerCase().endsWith('.jar') && (!want.has(activeName) || oldName !== activeName)) {
      fs.rmSync(path.join(mdir, oldName), { force: true });
    }
  }
  writeModManifest(p, importedManifest);
  return p;
}

function readMinecraftWorldEndpoint(p) {
  let text = '';
  let newestLogTime = -1;
  // Minecraft output is forwarded into the launcher's log as well as the profile log.
  // Some versions write only to the launcher's log, so check both and use the freshest.
  for (const logPath of [LOGFILE, path.join(dir(p), 'logs', 'latest.log')]) {
    try {
      const stat = fs.statSync(logPath);
      if (stat.mtimeMs < newestLogTime) continue;
      // Логи прошлых запусков не должны подменять текущую сессию.
      if (live.currentSessionStartedAt && stat.mtimeMs < live.currentSessionStartedAt - 5000) continue;
      const candidate = readLogTail(logPath);
      // В логе лаунчера первая строка содержит версию Minecraft текущего запуска.
      if (logPath === LOGFILE && !readLogHead(logPath).includes(`MC ${p.mc},`)) continue;
      text = candidate;
      newestLogTime = stat.mtimeMs;
    } catch {}
  }
  if (!text) return { e4mcAddress: '', port: 0 };
  const allLines = text.split(/\r?\n/);
  // Публикация LAN-порта и запуск ретранслятора — разные события, ищем их отдельно.
  const portPattern = /Published LAN server on port\s+(\d{4,5})|Started serving on\s+(?:[^\s:]+:)?(\d{4,5})|(?:integrated|local)[\w\s]{0,24}server on port\s+(\d{4,5})|hosted on port\s+(\d{4,5})|serving on port\s+(\d{4,5})/i;
  const relayPattern = /e4all: starting a relay session for the current world|Domain assigned:\s*(?:[a-z0-9-]+\.)+e4mc\.link/i;
  let portIndex = -1, relayIndex = -1, stopIndex = -1;
  for (let i = allLines.length - 1; i >= 0; i--) {
    if (stopIndex < 0 && /Unpublishing integrated server|This world is no longer open to multiplayer|Stopping (?:singleplayer )?server|e4all: server#.* is stopping|Local game no longer publicly hosted|stopped serving/i.test(allLines[i])) stopIndex = i;
    if (portIndex < 0 && portPattern.test(allLines[i])) portIndex = i;
    if (relayIndex < 0 && relayPattern.test(allLines[i])) relayIndex = i;
    if (stopIndex >= 0 && portIndex >= 0 && relayIndex >= 0) break;
  }
  const openIndexes = [portIndex, relayIndex].filter(index => index >= 0);
  const firstOpen = openIndexes.length ? Math.min(...openIndexes) : -1;
  const lastOpen = openIndexes.length ? Math.max(...openIndexes) : -1;
  if (stopIndex >= 0 && (lastOpen < 0 || stopIndex > lastOpen)) return { e4mcAddress: '', port: 0 };
  // Порт и e4mc-адрес ищем в своих окнах: ретранслятор может напечатать домен
  // как до, так и после строки о публикации порта.
  const portWindow = portIndex >= 0 ? allLines.slice(portIndex, portIndex + 120) : allLines.slice(-40);
  const relayWindow = firstOpen >= 0 ? allLines.slice(firstOpen, firstOpen + 240) : allLines.slice(-240);
  const e4mcMatches = [...relayWindow.join('\n').matchAll(/Domain assigned:\s*((?:[a-z0-9-]+\.)+e4mc\.link(?::\d{1,5})?)/ig)];
  const e4mcAddress = e4mcMatches.at(-1)?.[1] || '';
  let port = 0;
  if (portIndex >= 0) {
    for (let i = portWindow.length - 1; i >= 0 && !port; i--) {
      const match = portPattern.exec(portWindow[i]);
      if (!match) continue;
      const candidate = Number(match.slice(1).find(value => value) || 0);
      if (candidate >= 1024 && candidate <= 65535) port = candidate;
    }
  } else if (stopIndex < 0) {
    // Запасной вариант для нестандартных сборок: ищем порт только в свежих строках лога.
    for (let i = portWindow.length - 1; i >= 0 && !port; i--) {
      if (!/(?:LAN|local game|локальн)/i.test(portWindow[i])) continue;
      const match = /(?:port(?: number)?(?: is)?|порт\w*(?:\s+\w+)?)[^\d]{0,24}[\[(]?([1-9]\d{3,4})/i.exec(portWindow[i]);
      if (!match) continue;
      const candidate = Number(match[1]);
      if (candidate >= 1024 && candidate <= 65535) port = candidate;
    }
  }
  return { e4mcAddress, port };
}
async function waitForMinecraftWorldEndpoint(p) {
  const deadline = Date.now() + 2000;
  let last = { e4mcAddress: '', port: 0 };
  do {
    last = readMinecraftWorldEndpoint(p);
    if (last.port || last.e4mcAddress) return last;
    await new Promise(resolve => setTimeout(resolve, 500));
  } while (Date.now() < deadline);
  throw new Error('Не нашёл открытый мир в логе Minecraft. Откройте мир для сети и повторите нажатие.');
}
// Следим, открыт ли мир для сети, чтобы друзья видели его без лишних нажатий.
let lanWatch = 0;
const stopLanWatch = () => clearInterval(lanWatch);
function watchLanWorld(p) {
  clearInterval(lanWatch);
  let last = '';
  lanWatch = setInterval(() => {
    let endpoint = { port: 0, e4mcAddress: '' };
    try { endpoint = readMinecraftWorldEndpoint(p); } catch {}
    const key = `${endpoint.port}|${endpoint.e4mcAddress}`;
    if (key === last) return;
    last = key;
    send('world:lan', { pid: p.id, open: !!(endpoint.port || endpoint.e4mcAddress) });
  }, 3000);
}
ipcMain.handle('world:metadata', async (_, { pid } = {}) => {
  const p = prof(pid);
  if (!p) throw new Error('Сборка не найдена');
  if (!p.mc || !p.loader) throw new Error('В сборке не указаны версия Minecraft и загрузчик');
  const endpoint = await waitForMinecraftWorldEndpoint(p);
  if (!endpoint.e4mcAddress && (!Number.isInteger(endpoint.port) || endpoint.port < 1 || endpoint.port > 65535)) throw new Error('Не удалось определить LAN-порт Minecraft. Откройте мир для сети и повторите нажатие.');
  const modsDir = path.join(dir(p), 'mods');
  const jars = fs.existsSync(modsDir) ? fs.readdirSync(modsDir).filter(file => file.toLowerCase().endsWith('.jar')) : [];
  const byHash = {};
  for (const file of jars) byHash[await hashFile(path.join(modsDir, file), 'sha1')] = file;
  let found = {};
  const hashes = Object.keys(byHash);
  for (let offset = 0; offset < hashes.length; offset += 200) {
    const response = await fetch('https://api.modrinth.com/v2/version_files', { method: 'POST', headers: HDR, body: JSON.stringify({ hashes: hashes.slice(offset, offset + 200), algorithm: 'sha1' }) });
    if (!response.ok) throw new Error(`Modrinth не ответил (${response.status})`);
    found = { ...found, ...await response.json() };
  }
  const versionIds = hashes.filter(hash => found[hash]).map(hash => found[hash].id).slice(0, 1000);
  if (Number.isInteger(endpoint.port) && endpoint.port > 0) knownLanPorts.add(endpoint.port);
  return { hostName: cfg.account?.name || 'Player', name: p.name, mc: p.mc, type: p.type || 'release', loader: p.loader, versions: versionIds, port: endpoint.port, e4mcAddress: endpoint.e4mcAddress, omittedMods: jars.length - versionIds.length };
});
ipcMain.handle('world:sync', async (_, { pack } = {}) => {
  if (!pack || !Array.isArray(pack.versions)) throw new Error('Данные сборки друга повреждены');
  const inv = { n: String(pack.hostName || 'Player').slice(0, 32), name: String(pack.name || 'Сборка друга').slice(0, 48), mc: String(pack.mc || ''), t: String(pack.type || 'release'), l: String(pack.loader || ''), v: pack.versions.filter(id => /^[\w-]{1,64}$/.test(id)).slice(0, 1000) };
  if (!/^\d+\.\d+(?:\.\d+)?$/.test(inv.mc) || !['vanilla', 'fabric', 'forge', 'neoforge', 'quilt'].includes(inv.l)) throw new Error('Версия Minecraft или загрузчика друга не поддерживается');
  send('progress', { pct: -1, text: `Подготавливаю сборку ${inv.name}…` });
  const profile = await syncPack(inv);
  return { profileId: profile.id, name: profile.name };
});
// Запасной путь к миру друга, если компьютеры не видят друг друга напрямую.
const TURN_URL = 'https://osylauncher.metered.live/api/v1/turn/credentials?apiKey=f1acb88331f297c8b784d53dd8edf7548cf0';
let turnCache = null;
ipcMain.handle('turn:ice-servers', async () => {
  if (turnCache && Date.now() - turnCache.at < 10 * 60 * 1000) return turnCache.servers;
  let response;
  try { response = await fetch(TURN_URL, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) }); }
  catch { throw new Error('Реле для мира друга не ответило.'); }
  if (!response.ok) throw new Error(`Реле для мира друга отклонило запрос (${response.status}).`);
  let servers;
  try { servers = await response.json(); } catch { throw new Error('Реле для мира друга вернуло некорректный ответ.'); }
  if (!Array.isArray(servers) || !servers.some(server => server?.urls && server?.username && server?.credential)) {
    throw new Error('Реле для мира друга недоступно.');
  }
  turnCache = { at: Date.now(), servers };
  return servers;
});
ipcMain.handle('rtc:host', (_, port) => {
  const value = Number(port);
  if (!Number.isInteger(value) || value < 1 || value > 65535 || !knownLanPorts.has(value)) throw new Error('Сначала откройте мир для сети, чтобы лаунчер определил его LAN-порт');
  rtcHostPort = value;
  return true;
});
function trackRtcSocket(id, socket) {
  rtcTcpSockets.set(id, socket);
  socket.setNoDelay(true);
  socket.on('data', bytes => { for (let offset = 0; offset < bytes.length; offset += 16384) send('rtc:tcp-data', { id, data: bytes.subarray(offset, offset + 16384) }); });
  socket.on('close', () => { if (rtcTcpSockets.get(id) === socket) rtcTcpSockets.delete(id); send('rtc:tcp-close', { id }); });
  socket.on('error', () => socket.destroy());
}
const isLocalAddress = address => {
  const plain = String(address || '').replace(/^::ffff:/, '');
  return plain === '127.0.0.1' || plain === '::1' || Object.values(os.networkInterfaces()).flat().some(item => item?.address === plain);
};
// Minecraft сам находит миры локальной сети по такому объявлению, поэтому мир друга
// появляется в «Сетевой игре» без ввода адреса.
async function startLanBeacon(port, motd) {
  stopLanBeacon();
  const socket = require('dgram').createSocket({ type: 'udp4', reuseAddr: true });
  socket.on('error', () => {});
  const text = Buffer.from(`[MOTD]${String(motd || 'OsyLauncher').replace(/[\[\]\x00-\x1f§]/g, ' ').slice(0, 60)}[/MOTD][AD]${port}[/AD]`);
  await new Promise(resolve => { socket.once('error', resolve); socket.bind(0, resolve); });
  try { socket.setMulticastTTL(0); socket.setMulticastLoopback(true); } catch {}
  const timer = setInterval(() => socket.send(text, 4445, '224.0.2.60', () => {}), 1500);
  rtcBeacon = { socket, timer };
}
function stopLanBeacon() {
  if (!rtcBeacon) return;
  clearInterval(rtcBeacon.timer);
  try { rtcBeacon.socket.close(); } catch {}
  rtcBeacon = null;
}
async function closeRtc() {
  stopLanBeacon();
  for (const socket of rtcTcpSockets.values()) socket.destroy();
  rtcTcpSockets.clear();
  const server = rtcTcpServer; rtcTcpServer = null; rtcHostPort = 0;
  if (server) await new Promise(resolve => server.close(resolve));
}
ipcMain.handle('rtc:client-listen', async (_, { motd } = {}) => {
  await closeRtc();
  const server = net.createServer({ pauseOnConnect: true }, socket => {
    // Порт слушает все адреса этого компьютера ради списка LAN-миров, но чужие компьютеры не впускает.
    if (!isLocalAddress(socket.remoteAddress) || rtcTcpSockets.size >= RTC_MAX_STREAMS) { socket.destroy(); return; }
    const id = `c${++rtcStreamSeq}`;
    trackRtcSocket(id, socket);
    socket.pause();
    send('rtc:tcp-open', { id });
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '0.0.0.0', resolve); });
  rtcTcpServer = server;
  const { port } = server.address();
  await startLanBeacon(port, motd);
  return { port };
});
ipcMain.handle('rtc:tcp-open', async (_, id) => {
  if (!rtcHostPort || !/^h\d{1,12}$/.test(String(id))) throw new Error('Хост не подготовил LAN-порт Minecraft');
  if (rtcTcpSockets.size >= RTC_MAX_STREAMS) throw new Error('Слишком много одновременных игровых подключений');
  const socket = net.createConnection({ host: '127.0.0.1', port: rtcHostPort });
  trackRtcSocket(id, socket);
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('error', reject); });
  return true;
});
ipcMain.handle('rtc:tcp-write', (_, { id, data } = {}) => {
  const socket = rtcTcpSockets.get(String(id));
  if (!socket || !socket.writable) return false;
  if (!(data instanceof Uint8Array) || data.length > 262144) throw new Error('Некорректный пакет игрового туннеля');
  socket.write(data);
  return true;
});
ipcMain.handle('rtc:tcp-flow', (_, { id, paused } = {}) => { const socket = rtcTcpSockets.get(String(id)); if (socket) paused ? socket.pause() : socket.resume(); return true; });
ipcMain.handle('rtc:tcp-destroy', (_, id) => { const socket = rtcTcpSockets.get(String(id)); if (socket) socket.end(() => socket.destroySoon()); return true; });
ipcMain.handle('rtc:client-close', async () => { await closeRtc(); return true; });

module.exports = { watchLanWorld, stopLanWatch };
