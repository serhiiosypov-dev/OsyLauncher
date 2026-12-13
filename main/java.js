// Какая Java нужна версии Minecraft, где её взять и как проверить.
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const { ROOT, send, validJavaPath, cfg } = require('./core');
const { getJson, download, hashFile } = require('./net');

function javaMajor(javaPath = 'java') {
  const r = spawnSync(javaPath, ['-version'], { encoding: 'utf8', timeout: 10000, windowsHide: true, maxBuffer: 1024 * 1024 });
  if (r.error) return 0;
  const m = (r.stderr || '').match(/version "(\d+)(?:\.(\d+))?/);
  if (!m) return 0;
  return +m[1] === 1 ? +m[2] : +m[1];
}
function javaNeeded(mc) {
  const match = String(mc || '').match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return 21;
  const [, majorText, minorText, patchText = '0'] = match;
  const major = Number(majorText), minor = Number(minorText), patch = Number(patchText);
  // 26.1 uses year-based versioning and requires Java 25.
  if (major >= 26) return 25;
  if (major !== 1) return 21;
  if (minor > 20 || (minor === 20 && patch >= 5)) return 21;
  return minor >= 17 ? 17 : 8;
}
const javaRequirementCache = new Map();
let versionManifestPromise = null;
function versionManifest() {
  return versionManifestPromise ||= getJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json').catch(error => { versionManifestPromise = null; throw error; });
}
async function javaNeededFor(mc) {
  const version = String(mc || '').trim();
  if (/^1\.\d+(?:\.\d+)?$/.test(version)) return javaNeeded(version);
  if (javaRequirementCache.has(version)) return javaRequirementCache.get(version);
  let required = 21;
  try {
    const manifest = await versionManifest();
    const info = manifest.versions.find(item => item.id === version);
    if (info) {
      const details = await getJson(info.url);
      const major = Number(details?.javaVersion?.majorVersion);
      if (Number.isInteger(major) && major > 0) required = major;
    }
  } catch {
    required = javaNeeded(version);
  }
  javaRequirementCache.set(version, required);
  return required;
}
function jvmArgsFor(mc, configuredArgs = '') {
  const args = String(configuredArgs || '').split(/\s+/).filter(Boolean);
  const version = String(mc || '').match(/^(\d+)\.(\d+)(?:\.|[-+]|$)/);
  if (!version) return args;

  const major = Number(version[1]);
  const minor = Number(version[2]);
  // Minecraft 26.3+ needs the same stack-shadow setting as the official launcher.
  if ((major > 26 || (major === 26 && minor >= 3)) && !args.some(arg => arg.startsWith('-XX:StackShadowPages='))) {
    args.push('-XX:StackShadowPages=32');
  }
  return args;
}

const runtimeRoot = path.join(ROOT, 'runtimes');
function findRuntimeJava(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, ent.name);
    if (ent.isFile() && ent.name.toLowerCase() === 'java.exe') return file;
    if (ent.isDirectory()) {
      const found = findRuntimeJava(file);
      if (found) return found;
    }
  }
  return null;
}

async function bundledJava(major) {
  const installDir = path.join(runtimeRoot, `temurin-${major}`);
  const installedJava = findRuntimeJava(installDir);
  if (installedJava && javaMajor(installedJava) === major) return installedJava;

  send('progress', { pct: -1, text: `Подготавливаю Java ${major} внутри лаунчера…` });
  const arch = process.arch === 'ia32' ? 'x32' : 'x64';
  const api = `https://api.adoptium.net/v3/assets/latest/${major}/hotspot?architecture=${arch}&image_type=jre&os=windows&vendor=eclipse`;
  const assets = await getJson(api);
  const pkg = assets[0] && assets[0].binary && assets[0].binary.package;
  if (!pkg || !pkg.link || !pkg.checksum) throw new Error(`Не удалось найти встроенную Java ${major}`);

  fs.mkdirSync(runtimeRoot, { recursive: true });
  const zipPath = path.join(runtimeRoot, `temurin-${major}.zip`);
  const tempDir = path.join(runtimeRoot, `temurin-${major}.installing`);
  fs.rmSync(zipPath, { force: true });
  fs.rmSync(tempDir, { recursive: true, force: true });

  try {
    await download(pkg.link, zipPath, `Java ${major}`, stats => {
      if (stats.total) send('progress', { pct: Math.min(99, Math.floor(stats.received / stats.total * 100)), text: `Скачиваю Java ${major}…` });
    });
    if ((await hashFile(zipPath)).toLowerCase() !== pkg.checksum.toLowerCase()) throw new Error('Контрольная сумма Java не совпала; файл удалён');

    send('progress', { pct: -1, text: `Распаковываю Java ${major}…` });
    fs.mkdirSync(tempDir, { recursive: true });
    await require('extract-zip')(zipPath, { dir: tempDir });
    const extractedJava = findRuntimeJava(tempDir);
    if (!extractedJava || javaMajor(extractedJava) !== major) throw new Error(`Архив Java ${major} не прошёл проверку`);
    fs.rmSync(installDir, { recursive: true, force: true });
    fs.renameSync(tempDir, installDir);
    fs.rmSync(zipPath, { force: true });
  } catch (e) {
    fs.rmSync(zipPath, { force: true });
    fs.rmSync(tempDir, { recursive: true, force: true });
    throw e;
  }
  const result = findRuntimeJava(installDir);
  if (!result) throw new Error(`Не удалось подготовить Java ${major}`);
  return result;
}

async function javaFor(mc) {
  const required = await javaNeededFor(mc);
  const configured = validJavaPath(cfg.s.javaPath) ? javaMajor(cfg.s.javaPath) : 0;
  if (configured === required) return cfg.s.javaPath;
  const system = javaMajor('java');
  if (system === required) return 'java';
  return bundledJava(required);
}

module.exports = { versionManifest, javaMajor, javaNeededFor, findRuntimeJava, runtimeRoot, javaFor, jvmArgsFor };
