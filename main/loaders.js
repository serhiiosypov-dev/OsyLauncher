// Установка Fabric, Quilt, Forge и NeoForge.
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { cfg, VDIR, ROOT, send, save } = require('./core');
const { getJson, download } = require('./net');

// wanted — точная версия загрузчика (её просят готовые сборки); пусто — последняя.
const loaderKey = (mc, loader, wanted = '') => `${loader}-${mc}${wanted ? '-' + wanted : ''}`;
async function installLoader(mc, loader, javaPath, wanted = '') {
  const key = loaderKey(mc, loader, wanted);
  const cached = cfg.loaders[key];
  if (cached && cached !== mc && fs.existsSync(path.join(VDIR, cached, cached + '.json'))) return cached;

  let id;
  if (loader === 'fabric' || loader === 'quilt') {
    const base = loader === 'fabric' ? 'https://meta.fabricmc.net/v2' : 'https://meta.quiltmc.org/v3';
    const list = await getJson(`${base}/versions/loader/${mc}`).catch(error => { if (/^(400|404)/.test(error.message)) return []; throw error; });
    if (!Array.isArray(list) || !list.length) throw new Error(`${loader === 'quilt' ? 'Quilt' : 'Fabric'} пока не поддерживает Minecraft ${mc}. Выберите другой загрузчик или версию.`);
    const l = (list.find(item => item.loader.version === wanted) || list.find(item => item.loader.stable) || list[0]).loader.version;
    id = `${loader}-loader-${l}-${mc}`;
    await download(`${base}/versions/loader/${mc}/${l}/profile/json`, path.join(VDIR, id, id + '.json'));
  } else {
    let url;
    if (loader === 'forge') {
      const pr = (await getJson('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json')).promos;
      const v = wanted || pr[`${mc}-recommended`] || pr[`${mc}-latest`];
      if (!v) throw new Error(`Forge для ${mc} не найден`);
      url = `https://maven.minecraftforge.net/net/minecraftforge/forge/${mc}-${v}/forge-${mc}-${v}-installer.jar`;
    } else {
      const all = (await getJson('https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge')).versions;
      const [ma, mi, pa = 0] = mc.split('.');
      // С 26-й версии номер NeoForge начинается с полного номера Minecraft.
      const prefix = +ma >= 25 ? `${ma}.${mi}.${pa}.` : `${mi}.${pa}.`;
      const c = all.filter(v => v.startsWith(prefix));
      const v = wanted || [...c].reverse().find(x => !x.includes('beta')) || c[c.length - 1];
      if (!v) throw new Error(`NeoForge для ${mc} не найден`);
      // Для 1.20.1 NeoForge ещё назывался по-старому.
      url = mc === '1.20.1' ? `https://maven.neoforged.net/releases/net/neoforged/forge/${mc}-${v}/forge-${mc}-${v}-installer.jar` : `https://maven.neoforged.net/releases/net/neoforged/neoforge/${v}/neoforge-${v}-installer.jar`;
    }
    const jar = path.join(ROOT, 'installers', path.basename(url));
    if (!fs.existsSync(jar)) { send('log', 'Скачиваю установщик ' + loader + '…'); await download(url, jar); }
    const lp = path.join(ROOT, 'launcher_profiles.json');
    if (!fs.existsSync(lp)) fs.writeFileSync(lp, '{"profiles":{}}');
    send('log', 'Устанавливаю ' + loader + '…'); send('progress', { pct: -1, text: 'Установка ' + loader });
    await new Promise((res, rej) =>
      execFile(javaPath, ['-jar', jar, '--installClient', ROOT], {
        timeout: 10 * 60 * 1000,
        windowsHide: true,
        maxBuffer: 10 * 1024 * 1024,
      }, (e, so, se) => (e ? rej(new Error(se || e.message)) : res())));
    // Установщик кладёт рядом и обычную версию, поэтому ищем именно загрузчик.
    id = fs.readdirSync(VDIR).filter(d => {
      try { const j = JSON.parse(fs.readFileSync(path.join(VDIR, d, d + '.json'), 'utf8')); return j.inheritsFrom === mc && (loader === 'neoforge' ? /neoforge/i.test(d) || /neoforge/i.test(JSON.stringify(j.libraries || '')) : /forge/i.test(d) && !/neoforge/i.test(d)); } catch { return false; }
    }).sort((a, b) => (wanted ? b.endsWith(wanted) - a.endsWith(wanted) : 0) || fs.statSync(path.join(VDIR, b)).mtimeMs - fs.statSync(path.join(VDIR, a)).mtimeMs)[0];
    if (!id) throw new Error('Не удалось определить установленную версию');
  }
  cfg.loaders[key] = id;
  save();
  return id;
}

module.exports = { installLoader, loaderKey };
