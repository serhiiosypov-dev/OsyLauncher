// Запуск и остановка игры.
const { app, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { live, ROOT, VDIR, gameProcesses, cfg, send, LOGFILE, save } = require('./core');
const { jvmArgsFor, javaFor, javaMajor, javaNeededFor } = require('./java');
const { versionJvmArgs, loadMinecraftCore, versionJsonFor } = require('./minecraft');
const { installLoader } = require('./loaders');
const { prof, addPlayTime, dir } = require('./profiles');
const { msAuth } = require('./account');
const { skinAgentArgs } = require('./skins');
const { parseServerAddress, formatServerAddress } = require('./servers');
const { watchLanWorld, stopLanWatch } = require('./world');
const achievements = require('./achievements');

function launchJvmArgs(p, versionJson, custom, configured) {
  const natives = path.join(ROOT, 'natives', `${p.mc}-java`);
  const values = { natives_directory: natives, library_directory: path.join(ROOT, 'libraries'), classpath_separator: ';', version_name: custom || p.mc, launcher_name: 'OsyLauncher', launcher_version: app.getVersion() };
  let loaderJson = null;
  if (custom) try { loaderJson = JSON.parse(fs.readFileSync(path.join(VDIR, custom, `${custom}.json`), 'utf8')); } catch {}
  const own = jvmArgsFor(p.mc, configured);
  const args = [...versionJvmArgs(versionJson, values), ...versionJvmArgs(loaderJson, values)].filter(arg => !arg.includes('${') && !(arg.startsWith('-XX:StackShadowPages') && own.some(x => x.startsWith('-XX:StackShadowPages'))));
  for (const arg of args) { const m = /^-D[\w.]+=(.+)$/.exec(arg); if (m && m[1].startsWith(natives)) fs.mkdirSync(m[1], { recursive: true }); }
  // Java соединяет свои потоки через файл во временной папке; короткие имена вида DAC7~1 (кириллица в имени пользователя) её ломают.
  const sockets = path.join(ROOT, 'tmp', 'java');
  fs.mkdirSync(sockets, { recursive: true });
  args.push(`-Djdk.net.unixdomain.tmpdir=${sockets}`);
  return [...args, ...own];
}
function serverOpts(p, addr) {
  if (!addr) return {};
  const { host, port } = parseServerAddress(addr);
  const [major, minor] = p.mc.split('.').map(Number);
  // Быстрый вход появился в 1.20; старым версиям адрес передаём прежними ключами.
  return major !== 1 || isNaN(minor) || minor >= 20
    ? { quickPlay: { type: 'multiplayer', identifier: formatServerAddress(host, port) } }
    : { customLaunchArgs: ['--server', host, '--port', String(port)] };
}

async function launchGame(arg) {
  if (live.launchInProgress) throw new Error('Запуск Minecraft уже выполняется');
  if (gameProcesses.size) throw new Error('Minecraft уже запущен');
  live.launchInProgress = true;
  try {
  const { Client, Authenticator } = loadMinecraftCore();
  const id = typeof arg === 'string' ? arg : arg.id;
  const joinAddr = typeof arg === 'string' ? null : arg.server;
  const p = prof(id);
  if (!cfg.account) throw new Error('Сначала войдите в аккаунт (Настройки)');
  // Заход в мир друга без лицензии: см. build/skin-agent.
  const lanJoin = !!joinAddr && arg.lan === true && cfg.account.type !== 'ms';
  if (!p) throw new Error('Сборка не найдена');
  const profileSettings = p.settings || {};
  const javaPath = await javaFor(p.mc);
  const have = javaMajor(javaPath), need = await javaNeededFor(p.mc);

  const custom = p.loader === 'vanilla' ? undefined : await installLoader(p.mc, p.loader, javaPath, p.loaderVersion);
  const versionJson = await versionJsonFor(p.mc, custom);
  // Недокачанный или повреждённый файл игры качаем заново.
  const jarPath = path.join(VDIR, custom || p.mc, `${custom || p.mc}.jar`), client = versionJson.downloads?.client;
  if (client?.size && fs.existsSync(jarPath) && fs.statSync(jarPath).size !== client.size) fs.rmSync(jarPath, { force: true });
  const authorization = cfg.account.type === 'ms' ? (await msAuth()).mclc() : Authenticator.getAuth(cfg.account.name);

  const launcher = new Client();
  let launchError = '';
  launcher.on('debug', line => { const m = /Failed to start due to (?:Error: )?(.+), closing/.exec(String(line)); if (m) launchError = m[1]; });
  let gameProcess = null;
  const names = { assets: 'ресурсы', classes: 'библиотеки', 'classes-custom': 'библиотеки', natives: 'нативные файлы' };
  launcher.on('progress', e => send('progress', { pct: Math.round(e.task / Math.max(e.total, 1) * 100), text: 'Загрузка: ' + (names[e.type] || e.type) }));
  launcher.on('package-extract', () => send('progress', { pct: -1, text: 'Распаковка…' }));
  fs.mkdirSync(path.dirname(LOGFILE), { recursive: true });
  live.currentSessionStartedAt = Date.now();
  fs.writeFileSync(LOGFILE, `Java ${have}, нужна ${need}\nMC ${p.mc}, загрузчик ${p.loader}\nПапка: ${ROOT}\n\n`);
  const log = t => {
    const clean = String(t).replace(/(--accessToken|--session)\s+\S+/g, '$1 ***').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '***');
    try { fs.appendFileSync(LOGFILE, clean.replace(/\r?\n$/, '') + '\n'); } catch {}
  };
  let hidden = false, playedMarked = false, playedFrom = 0;
  live.stopRequested = false;
  launcher.on('data', t => {
    log(t);
    try { achievements.onLine(p, t); } catch {}
    if (playedMarked) return;
    playedMarked = true; playedFrom = Date.now();
    p.launches = (Number(p.launches) || 0) + 1;
    p.lastPlayed = new Date().toISOString();
    cfg.lastProfileId = p.id;
    save();
    send('profile:played', { id: p.id, lastPlayed: p.lastPlayed, launches: p.launches, playSeconds: p.playSeconds || 0 });
    live.activeGamePresence = { playing: true, id: p.id, profile: p.name, game: p.mc, since: Date.now() };
    watchLanWorld(p);
    send('game:presence', live.activeGamePresence);
    send('log', 'Игра запущена');
    send('progress', null);
    send('transfer', { done: true });
    if (cfg.s.hideOnLaunch && !hidden) { hidden = true; live.win.hide(); }
  });
  launcher.on('debug', log);
  launcher.on('close', (code, signal) => {
    if (gameProcess) gameProcesses.delete(gameProcess);
    achievements.onClose(p);
    stopLanWatch();
    if (playedFrom) {
      addPlayTime(playedFrom, Date.now());
      p.playSeconds = (Number(p.playSeconds) || 0) + Math.round((Date.now() - playedFrom) / 1000); playedFrom = 0;
      try { save(); } catch {}
      send('profile:played', { id: p.id, lastPlayed: p.lastPlayed, launches: p.launches, playSeconds: p.playSeconds });
    }
    live.activeGamePresence = { playing: false }; send('game:presence', live.activeGamePresence);
    let hint = '';
    if (code && need === 8 && have > 8) hint = `Для ${p.mc} нужна Java 8, а установлена ${have}.`;
    if (hint) log('ПОДСКАЗКА: ' + hint);
    send('progress', null); send('transfer', { done: true }); if (!live.win.isDestroyed()) live.win.show(); send('closed', { code, signal, hint, stopped: live.stopRequested });
  });

  send('progress', { pct: -1, text: 'Подготовка…' });
  const proc = await launcher.launch({
    authorization,
    root: ROOT,
    version: { number: p.mc, type: p.type || 'release', custom },
    memory: { max: `${profileSettings.ram || cfg.s.ram}G`, min: '1G' },
    javaPath,
    customArgs: [...skinAgentArgs(p), ...(lanJoin ? ['-Dosy.lan=true'] : []), ...launchJvmArgs(p, versionJson, custom, profileSettings.jvmArgs || cfg.s.jvmArgs)],
    window: (profileSettings.fullscreen ?? cfg.s.fullscreen) ? { fullscreen: true } : { width: +(profileSettings.width || cfg.s.width), height: +(profileSettings.height || cfg.s.height) },
    ...serverOpts(p, joinAddr),
    // Рабочая папка игры — папка сборки: иначе старые версии пишут свой журнал поверх журнала лаунчера.
    overrides: { gameDirectory: dir(p), cwd: dir(p) },
  });
  if (!proc) throw launcher.osyError || new Error(launchError ? `Не удалось запустить игру: ${launchError}` : 'Не удалось запустить игру');
  gameProcess = proc;
  gameProcesses.add(proc);
  proc.once('close', () => gameProcesses.delete(proc));
  } finally {
    live.launchInProgress = false;
  }
}
ipcMain.handle('game:launch', async (_, arg) => {
  try { return await launchGame(arg); }
  catch (e) { send('progress', null); send('transfer', { done: true }); throw e; }
});
ipcMain.handle('game:stop', () => {
  if (!gameProcesses.size) return false;
  live.stopRequested = true;
  for (const proc of gameProcesses) proc.kill();
  return true;
});
