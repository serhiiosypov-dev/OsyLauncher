// Проверка сборки перед запуском, починка файлов, разбор сбоев.
const { ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { validJavaPath, cfg, LOGFILE, gameProcesses, send, VDIR, ROOT } = require('./core');
const { readLogTail, getJson, hashFile, download } = require('./net');
const { javaNeededFor, javaMajor, findRuntimeJava, runtimeRoot, javaFor, jvmArgsFor } = require('./java');
const { loadMinecraftCore } = require('./minecraft');
const { installLoader, loaderKey } = require('./loaders');
const { prof, dir } = require('./profiles');
const { readModManifest, writeModManifest } = require('./content');

ipcMain.handle('profile:check', async (_, id) => {
  const p = prof(id); if (!p) throw new Error('Сборка не найдена');
  const issues = [], instance = dir(p), modsDir = path.join(instance, 'mods');
  if (!fs.existsSync(instance)) issues.push({ level: 'error', key: 'Файлы профиля не найдены. Создайте сборку заново или импортируйте резервную копию.' });
  const manifest = readModManifest(p);
  const installedFiles = fs.existsSync(modsDir) ? fs.readdirSync(modsDir).filter(file => file.toLowerCase().endsWith('.jar') && !file.startsWith('.osy-')) : [];
  const installedProjects = new Set(Object.entries(manifest).filter(([file, mod]) => fs.existsSync(path.join(modsDir, path.basename(file))) && mod.project).map(([, mod]) => mod.project));
  for (const [file, mod] of Object.entries(manifest)) {
    if (!fs.existsSync(path.join(modsDir, path.basename(file)))) issues.push({ level: 'warning', key: 'Не найден файл мода: {{name}}', values: { name: path.basename(file) } });
    if (mod.mc && mod.mc !== p.mc) issues.push({ level: 'warning', key: 'Мод {{name}} отмечен для Minecraft {{version}}, профиль использует {{profileVersion}}.', values: { name: path.basename(file), version: mod.mc, profileVersion: p.mc } });
    if (mod.loader && mod.loader !== p.loader && !(p.loader === 'quilt' && mod.loader === 'fabric')) issues.push({ level: 'warning', key: 'Мод {{name}} отмечен для загрузчика {{loader}}, профиль использует {{profileLoader}}.', values: { name: path.basename(file), loader: mod.loader, profileLoader: p.loader } });
    for (const dep of mod.dependencies || []) if (dep.type === 'required' && dep.project && !installedProjects.has(dep.project)) issues.push({ level: 'warning', key: 'Для мода {{name}} не установлен обязательный мод {{dependency}}.', values: { name: path.basename(file), dependency: dep.title || dep.project } });
    for (const dep of mod.dependencies || []) if (dep.type === 'incompatible' && dep.project && installedProjects.has(dep.project)) issues.push({ level: 'warning', key: 'Мод {{name}} конфликтует с {{dependency}}.', values: { name: path.basename(file), dependency: dep.title || dep.project } });
  }
  if (p.loader === 'vanilla' && installedFiles.length) issues.push({ level: 'warning', key: 'В Vanilla-профиле найдены JAR-файлы. Моды не загрузятся без Fabric, Forge, NeoForge или Quilt.' });
  for (const file of installedFiles) if (!manifest[file]) issues.push({ level: 'info', key: 'Неотслеживаемый мод: {{name}}. Его совместимость лаунчер проверить не может.', values: { name: file } });
  const javaRequired = await javaNeededFor(p.mc), configuredMajor = validJavaPath(cfg.s.javaPath) ? javaMajor(cfg.s.javaPath) : 0, systemMajor = javaMajor('java');
  const bundled = findRuntimeJava(path.join(runtimeRoot, `temurin-${javaRequired}`));
  const usableJava = configuredMajor === javaRequired || systemMajor === javaRequired || (bundled && javaMajor(bundled) === javaRequired);
  if (!usableJava) issues.push({ level: 'info', key: 'При первом запуске лаунчер подготовит Java {{version}} в своей папке.', values: { version: javaRequired } });
  if (p.loader !== 'vanilla' && !cfg.loaders[loaderKey(p.mc, p.loader, p.loaderVersion)]) issues.push({ level: 'info', key: 'Загрузчик {{loader}} будет подготовлен при первом запуске.', values: { loader: p.loader } });
  const rank = { error: 0, warning: 1, info: 2 };
  issues.sort((a, b) => rank[a.level] - rank[b.level]);
  return { profile: p.name, issues, hasWarnings: issues.some(item => item.level !== 'info') };
});
ipcMain.handle('crash:analyze', (_, { code, hint } = {}) => {
  let log = ''; try { log = readLogTail(LOGFILE); } catch {}
  const evidence = `${log}\n${String(hint || '')}`;
  const rules = [
    [/NoSuchFileException[^\n]*assets[\\/]objects|Не скачались файлы игры/i, 'network', 'Не все файлы игры скачались. Проверьте интернет и нажмите «Играть» ещё раз: лаунчер докачает недостающее.'],
    [/UnsupportedClassVersionError|class file version|requires? Java (?:version )?\d+/i, 'java', 'Версия Java не подходит этой версии Minecraft. Проверьте рекомендуемую Java и не задавайте неподходящий путь вручную.'],
    [/OutOfMemoryError|Could not reserve enough space|Java heap space/i, 'memory', 'Игра упёрлась в лимит памяти. Уменьшите число тяжёлых модов или выделите профилю больше оперативной памяти, оставив память Windows.'],
    [/MixinApplyError|Mixin apply failed|ModResolutionException|Incompatible mods|depends on/i, 'mods', 'Похоже на конфликт модов или несовместимую зависимость. Проверьте последние установленные и обновлённые моды; откатите их через историю версий.'],
    [/GLFW error|OpenGL|Failed to create.*(context|window)|Pixel format not accelerated/i, 'graphics', 'Ошибка графики. Обновите драйвер видеокарты и проверьте, что игра запускается на дискретной видеокарте.'],
    [/Connection timed out|UnknownHostException|Connection refused|ECONNRESET|Failed to download/i, 'network', 'Сбой сети при загрузке или подключении. Проверьте соединение и повторите запуск; незавершённые загрузки можно продолжить.'],
    [/NoClassDefFoundError|ClassNotFoundException|NoSuchMethodError/i, 'dependency', 'Не найдена библиотека или обнаружена несовместимая версия мода. Проверьте зависимости модов и восстановите файлы профиля.'],
  ];
  const match = rules.find(([pattern]) => pattern.test(evidence));
  return { code: Number(code) || 0, hint: String(hint || ''), category: match?.[1] || 'unknown', diagnosis: match?.[2] || (hint ? `Не удалось запустить игру: ${String(hint).slice(0, 240)}` : log ? 'По последнему логу нет однозначной причины. Посмотрите последние строки и отправьте их тому, кто помогает с проблемой.' : 'Лог игры пока пуст. Попробуйте запустить игру ещё раз и откройте диагностику после сбоя.'), excerpt: log.split(/\r?\n/).filter(Boolean).slice(-45).join('\n') };
});

ipcMain.handle('profile:repair', async (_, id) => {
  const { Client, Authenticator } = loadMinecraftCore();
  const p = prof(id);
  if (!p) throw new Error('Сборка не найдена');
  if (gameProcesses.size) throw new Error('Сначала закройте Minecraft');
  send('progress', { pct: -1, text: `Проверяю сборку ${p.name}…` });
  const profileSettings = p.settings || {};
  const javaPath = await javaFor(p.mc);
  const custom = p.loader === 'vanilla' ? undefined : await installLoader(p.mc, p.loader, javaPath, p.loaderVersion);

  const manifest = await getJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
  const versionInfo = manifest.versions.find(v => v.id === p.mc);
  if (!versionInfo) throw new Error(`Версия Minecraft ${p.mc} не найдена`);
  const versionJson = await getJson(versionInfo.url);
  const jarDirectory = path.join(VDIR, custom || p.mc);
  fs.mkdirSync(jarDirectory, { recursive: true });
  fs.writeFileSync(path.join(jarDirectory, `${p.mc}.json`), JSON.stringify(versionJson, null, 2));
  const jarPath = path.join(jarDirectory, `${custom || p.mc}.jar`);
  if (fs.existsSync(jarPath) && versionJson.downloads?.client?.sha1 && await hashFile(jarPath, 'sha1') !== versionJson.downloads.client.sha1) fs.rmSync(jarPath, { force: true });
  const assetIndexPath = path.join(ROOT, 'assets', 'indexes', `${versionJson.assetIndex?.id || ''}.json`);
  if (fs.existsSync(assetIndexPath) && versionJson.assetIndex?.sha1 && await hashFile(assetIndexPath, 'sha1') !== versionJson.assetIndex.sha1) fs.rmSync(assetIndexPath, { force: true });
  fs.rmSync(path.join(ROOT, 'natives', p.mc), { recursive: true, force: true });

  const repairClient = new Client();
  repairClient.osyDeep = true;
  let reachedGameStart = false;
  let repairFailure = '';
  repairClient.on('progress', e => send('progress', { pct: Math.round(e.task / Math.max(e.total, 1) * 100), text: `Проверка игры: ${e.type}` }));
  repairClient.on('package-extract', () => send('progress', { pct: -1, text: 'Восстанавливаю файлы игры…' }));
  repairClient.on('debug', line => { if (String(line).includes('Failed to start due to')) repairFailure = String(line); });
  // The launcher's own downloader verifies assets/libraries and repairs missing or damaged files.
  // Replace only its final process-start step so repair never opens a Minecraft window.
  repairClient.startMinecraft = () => { reachedGameStart = true; return null; };
  await repairClient.launch({
    authorization: Authenticator.getAuth(cfg.account?.name || 'OsyRepair'),
    root: ROOT,
    version: { number: p.mc, type: p.type || 'release', custom },
    memory: { max: `${profileSettings.ram || cfg.s.ram}G`, min: '1G' },
    javaPath,
    customArgs: jvmArgsFor(p.mc, profileSettings.jvmArgs || cfg.s.jvmArgs),
    overrides: { gameDirectory: dir(p) },
  });
  send('transfer', { done: true });
  if (!reachedGameStart) throw repairClient.osyError || new Error(repairFailure || 'Не удалось восстановить файлы Minecraft');

  const modsDir = path.join(dir(p), 'mods');
  const tracked = readModManifest(p);
  const records = Object.entries(tracked).filter(([name, record]) => record?.versionId && !/\.disabled$/i.test(name));
  let fixed = 0;
  for (let i = 0; i < records.length; i++) {
    const [name, record] = records[i];
    const version = await getJson(`https://api.modrinth.com/v2/version/${encodeURIComponent(record.versionId)}`);
    const file = version.files?.find(x => x.filename === name) || version.files?.find(x => x.primary) || version.files?.[0];
    if (!file?.url || !file?.hashes?.sha1 || !file.filename?.toLowerCase().endsWith('.jar')) continue;
    const oldPath = path.join(modsDir, path.basename(name));
    const nextPath = path.join(modsDir, path.basename(file.filename));
    send('progress', { pct: Math.round((i + 1) / Math.max(records.length, 1) * 100), text: `Проверяю мод ${i + 1}/${records.length}: ${file.filename}` });
    if (!fs.existsSync(oldPath) || await hashFile(oldPath, 'sha1') !== file.hashes.sha1) {
      const temp = path.join(modsDir, `.osy-repair-${crypto.randomBytes(6).toString('hex')}.jar`);
      await download(file.url, temp, file.filename);
      if (await hashFile(temp, 'sha1') !== file.hashes.sha1) { fs.rmSync(temp, { force: true }); throw new Error(`Контрольная сумма мода ${file.filename} не совпала`); }
      const previous = `${nextPath}.osy-old`;
      fs.rmSync(previous, { force: true });
      if (fs.existsSync(nextPath)) fs.renameSync(nextPath, previous);
      try { fs.renameSync(temp, nextPath); fs.rmSync(previous, { force: true }); }
      catch (error) { if (!fs.existsSync(nextPath) && fs.existsSync(previous)) fs.renameSync(previous, nextPath); throw error; }
      if (oldPath !== nextPath) fs.rmSync(oldPath, { force: true });
      fixed++;
    }
    if (oldPath !== nextPath) { delete tracked[name]; tracked[file.filename] = { ...record, version: version.version_number || record.version }; }
  }
  writeModManifest(p, tracked);
  send('progress', null);
  return { repairedMods: fixed, trackedMods: records.length, untrackedMods: fs.existsSync(modsDir) ? fs.readdirSync(modsDir).filter(f => f.toLowerCase().endsWith('.jar') && !tracked[f]).length : 0 };
});
