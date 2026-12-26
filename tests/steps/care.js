const fs = require('fs'), path = require('path'), cp = require('child_process');
const E = require('../stand').E, project = path.join(__dirname, '..', '..'), { part, swap, notes, forget } = require('../stand');
const { must, js, wait, call, until, HELP, put, has, read, build, json } = require('./rescue').kit, { jar } = require('../jars');
const CLEAN = "document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('#toasts').replaceChildren();";
const real = E.net.fetch, node = global.fetch; let down = false; const asked = [];
const sites = async url => {
  url = String(url?.url || url); asked.push(url); if (down) throw new TypeError('fetch failed'); let m;
  if (/version_manifest/.test(url)) return json({ versions: ['26.4.1', '1.21.1', '1.20.1', '1.12.2', '1.8.9', '1.5.2', '1.0'].map((id, i) => ({ id, type: 'release', url: 'https://piston-meta.mojang.com/' + id, releaseTime: `20${26 - i * 2}-01-01T00:00:00Z` })) });
  if (/fabricmc\.net\/v2\/versions\/game$/.test(url)) return json(['26.4.1', '1.21.1', '1.20.1'].map(version => ({ version, stable: true })));
  if (/quiltmc\.org\/v3\/versions\/game$/.test(url)) return json(['1.21.1', '1.20.1'].map(version => ({ version, stable: true })));
  if ((m = /\/versions\/loader\/([^/]+)$/.exec(url))) return m[1] === '26.4.1' ? json([{ loader: { version: '0.29.0' } }]) : json({}, 404);
  if (/promotions_slim/.test(url)) return json({ promos: { '1.20.1-recommended': '47.4.0', '1.12.2-latest': '14.23.5.2860', '1.8.9-latest': '11.15.1.2318' } });
  if (/neoforged\/neoforge$/.test(url)) return json({ versions: ['21.1.77', '26.4.1.3-beta'] }); if (/neoforged\/forge$/.test(url)) return json({ versions: ['1.20.1-47.1.106'] });
  return json({}, 404);
};
const PICK = "const pick=async(mc,l)=>{$('#pver').value=mc;$('#pver').onchange();if(l)$('#ploaderPick [data-loader='+l+']').click();await until(()=>Object.keys(loaderFit).length);await wait(60);return [[...document.querySelectorAll('#ploaderPick button')].filter(b=>b.disabled).map(b=>b.dataset.loader).join('+'),$('#ploaderNote').hidden?'':$('#ploaderNote').textContent,$('#pok').disabled].join('|')};";

module.exports = [
  ['_без_связи', async ({ win }) => {
    E.net.fetch = global.fetch = sites; down = true; const { cfg } = part('core'); const r = await js(win, `${HELP}state.versions=[{id:'1.8.9',type:'release',releaseTime:'2015-12-09T00:00:00Z'}];versionsAt=Date.now();$('#new').click();await until(()=>$('#pver').options.length);$('#pver').value='1.8.9';$('#pver').onchange();await wait(1500);const s=[[...document.querySelectorAll('#ploaderPick button')].some(b=>b.disabled),$('#pok').disabled];$('#dlg').close();return s`); must(r.join() === 'false,false', r);
    const t = Date.now(); must(!(await call(win, 'profile:add', { name: 'Без сети', mc: '1.7.2', loader: 'fabric' })).refused && cfg.profiles.at(-1).name === 'Без сети' && Date.now() - t < 9000, 'не дал создать'); down = false; await js(win, 'state.versions=[];versionsAt=0');
  }],
  ['_загрузчики', async ({ win }) => {
    E.net.fetch = global.fetch = sites; asked.length = 0; const { loaderFits } = part('loaders'), fits = async mc => (await Promise.all(['fabric', 'quilt', 'forge', 'neoforge'].map(l => loaderFits(mc, l)))).join();
    must(await fits('1.12.2') === 'false,false,true,false' && await fits('1.8.9') === 'false,false,true,false' && await fits('1.5.2') === 'false,false,false,false' && await fits('1.20.1') === 'true,true,true,true' && await fits('1.21.1') === 'true,true,false,true', [await fits('1.12.2'), await fits('1.20.1'), await fits('1.21.1')]);
    must(await fits('26.4.1') === 'true,true,false,true', await fits('26.4.1')); must(asked.filter(u => /versions\/game$/.test(u)).length === 2 && asked.filter(u => /promotions/.test(u)).length === 1, asked);
    const { cfg } = part('core'), was = cfg.profiles.length; for (const [mc, loader, text] of [['1.12.2', 'fabric', /Fabric пока не поддерживает Minecraft 1\.12\.2/], ['1.8.9', 'neoforge', /NeoForge для 1\.8\.9 не найден/]]) must(text.test((await call(win, 'profile:add', { name: 'x', mc, loader })).refused), mc); must(cfg.profiles.length === was, 'создалась');
    must(!(await call(win, 'profile:add', { name: 'Годится', mc: '1.12.2', loader: 'forge' })).refused && cfg.profiles.at(-1).name === 'Годится', 'forge');
  }],
  ['_окно', async ({ win }) => {
    const r = await js(win, `${HELP}${CLEAN}state.versions=[];$('#new').click();await until(()=>$('#pver').options.length);${PICK}const a=await pick('1.21.1','fabric'),b=await pick('1.12.2'),c=await pick('1.12.2','forge'),d=await pick('1.0','forge'),e=await pick('26.4.1','quilt');return [a,b,c,d,e]`);
    must(r[0] === 'forge||false', r); must(r[1] === 'fabric+neoforge+quilt|Для Minecraft 1.12.2 нет Fabric. Есть Forge.|true', r[1]); must(r[2] === 'fabric+neoforge+quilt||false', r[2]); must(/^fabric\+forge\+neoforge\+quilt\|Для Minecraft 1\.0 загрузчиков модов нет\..*\|true$/.test(r[3]), r[3]); must(r[4] === 'forge||false', r[4]);
    await js(win, `${HELP}${PICK}await pick('1.21.1','fabric');await pick('1.12.2')`); E.net.fetch = real; global.fetch = node;
  }],
  ['care_new', '', 300],
  ['_просьба', async ({ data }) => {
    const { askToClose } = part('gamewindow'), file = path.join(data, 'сохранено.txt'), code = `Add-Type -A System.Windows.Forms;$f=New-Object Windows.Forms.Form;$f.StartPosition='Manual';$f.Left=-3000;$f.Top=-3000;$f.Width=200;$f.Height=80;$f.add_FormClosing({[IO.File]::WriteAllText('${file}','мир')});[Windows.Forms.Application]::Run($f)`, kid = cp.spawn('powershell.exe', ['-NoProfile', '-Command', code], { stdio: 'ignore' });
    try { must(await until(async () => await part('gamewindow').look(kid.pid) === true, 15000), 'окно пробы не появилось'); must(await askToClose(kid.pid), 'просьба не дошла'); must(await until(() => kid.exitCode !== null, 6000) && has(data, 'сохранено.txt'), 'закрыта силой'); } finally { kid.kill(); }
    const mute = cp.spawn('ping', ['-n', '30', '127.0.0.1'], { windowsHide: true, stdio: 'ignore' }); await new Promise(r => mute.once('spawn', r)); try { must(!await askToClose(mute.pid) && !await askToClose(999999), 'просил того, кого нет'); } finally { mute.kill(); }
  }],
  ['_остановить', async ({ win }) => {
    const { live } = part('core'), polite = () => notes('asked').length, runs = () => live.games.size, begin = async () => { void js(win, "return api.invoke('game:launch','a1').catch(()=>0)"); must(await until(() => live.games.get('a1')?.from), 'не пошла'); await until(() => js(win, "return isRunning('a1')")); }; forget('asked'); await js(win, `${CLEAN}document.querySelector('nav [data-tab=play]').click();state.sel='a1';renderProfiles();window.ends=[];api.on('closed',x=>ends.push([x.id,x.stopped].join()))`);
    const press = ok => js(win, `${HELP}$('#playbtn').click();await until(()=>$('#askDlg').open);const t=[$('#askTitle').textContent,$('#askOk').textContent].join('|');$('#${ok ? 'askOk' : 'askCancel'}').click();await wait(400);return t`);
    try {
      await swap('polite', true); await begin(); must(await press(true) === 'Остановить игру?|Остановить', 'первый вопрос'); must(polite() === 1 && runs() === 1 && await js(win, "return closingGames.has('a1')&&/сохраняет мир/.test($('#status').textContent)"), 'оборвана сразу'); must(await press(false) === 'Закрыть игру силой?|Закрыть силой' && runs() === 1, 'отказ не услышан'); await press(true); must(await until(() => !runs()) && polite() === 1, 'второй раз не закрыта'); must(await until(() => js(win, "return ends.join('|')==='a1,true'&&!closingGames.size&&!$('#crashDlg').open")), await js(win, 'return [ends,[...closingGames]]'));
      await swap('polite', false); await js(win, 'ends=[]'); await begin(); await press(true); must(await until(() => !runs()) && !await js(win, 'return closingGames.size'), 'без окна не закрыта');
    } finally { await swap('polite'); }
  }],

  ['_снапшот', async ({ win }) => {
    const { cfg } = part('core'), sync = (mc, type) => call(win, 'world:sync', { pack: { hostName: 'Петя', name: 'Тест ' + mc, mc, type, loader: 'vanilla', versions: [] }, friendId: 'a'.repeat(64) });
    for (const mc of ['26.5-snapshot-3', '25w10a', '1.21.11-pre2', '1.14.2 Pre-Release 4', '1.21.1']) { const r = await sync(mc, 'snapshot'); must(!r.refused && cfg.profiles.find(p => p.id === r.profileId).mc === mc, [mc, r]); } await sync('26.5-snapshot-9', '../../зло'); must(cfg.profiles.at(-1).type === 'release', cfg.profiles.at(-1)); for (const mc of ['../1.21', '1.21/..', '', 'C:\\x']) must((await sync(mc)).refused, mc);
  }],

  ['_знамя', async ({ data }) => {
    const { catalog } = part('achievements'), paint = f => { const b = Buffer.alloc(64 * 64 * 4); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const a = f(x, y); b.set([255, 255, 255, a], (y * 64 + x) * 4); if (!a) b.set([0, 0, 0, 0], (y * 64 + x) * 4); } return E.nativeImage.createFromBitmap(b, { width: 64, height: 64 }).toPNG(); }, face = (x, y) => x >= 1 && x < 21 && y >= 1 && y < 41;
    const adv = icon => ({ display: { icon, title: { text: 'Т' }, description: { text: 'о' } }, criteria: {} }), white = { id: 'minecraft:white_banner', components: { 'minecraft:banner_patterns': [{ color: 'red', pattern: 'minecraft:half_horizontal' }] } };
    const p = build('zn', { mc: '1.21.4', loader: 'vanilla' }); await jar(path.join(data, 'versions/1.21.4/1.21.4.jar'), { 'pad.bin': require('crypto').randomBytes(1100000), 'data/minecraft/advancement/a/new.json': adv(white), 'data/minecraft/advancement/a/old.json': adv({ item: 'minecraft:white_banner', nbt: '{BlockEntityTag:{Patterns:[{Color:14,Pattern:"hh"}]}}' }), 'data/minecraft/advancement/a/plain.json': adv({ id: 'minecraft:blue_banner' }), 'assets/minecraft/lang/en_us.json': {}, 'assets/minecraft/textures/entity/banner/base.png': paint((x, y) => face(x, y) ? 255 : 0), 'assets/minecraft/textures/entity/banner/half_horizontal.png': paint((x, y) => face(x, y) && y < 21 ? 255 : 0), 'assets/minecraft/textures/entity/banner/border.png': paint((x, y) => face(x, y) && (x < 4 || x > 17) ? 255 : 0) });
    const c = await catalog(p), icon = id => c.items.find(i => i.id === 'minecraft:a/' + id).icon, dot = (id, x, y) => { const b = E.nativeImage.createFromDataURL(icon(id)).toBitmap(), i = (y * 16 + x) * 4; return [b[i + 2], b[i + 1], b[i], b[i + 3]].join(); };
    must(dot('new', 8, 2) === '176,46,38,255' && dot('new', 8, 13) === '249,255,254,255' && dot('new', 1, 8) === '0,0,0,0', [dot('new', 8, 2), dot('new', 8, 13), dot('new', 1, 8)]); must(dot('plain', 8, 8) === '60,68,170,255', dot('plain', 8, 8)); must(dot('old', 8, 2) === '157,157,151,255' && dot('old', 4, 13) === '29,29,33,255', [dot('old', 8, 2), dot('old', 4, 13)]);
  }],

  ['_переводы', async ({ win }) => {
    const { explain } = part('crash'), mods = [{ file: 'a.jar', id: 'iris', name: 'Iris', gives: [] }], head = 'Some of your mods are incompatible with the game or each other!\n', VM = 'Error: Could not create the Java Virtual Machine.\n', thrown = x => `Exception in thread "main" ${x}\n\tat a.b(C.java:1)\n`;
    const list = (await Promise.all([VM + 'Unrecognized option: -foo', 'Error: Could not find or load main class ы', VM + 'Invalid maximum heap size: -Xmx2Q', VM + 'Multiple garbage collectors selected', '# There is insufficient memory for the Java Runtime Environment to continue.', thrown('x: No space left on device'), thrown('x: contains a virus'), thrown('x$DirectoryLock$LockException: DirectoryLock$LockException'), thrown('x: Loading NBT data'), thrown('ShaderCompileException'), 'Error: Invalid or corrupt jarfile x.jar', thrown('java.util.zip.ZipException: C:\\mods\\a.jar'), head + "Mod 'Iris' (iris) 1 requires any version of fabric-api, which is missing!", head + "Mod 'Iris' (iris) 1 requires any version of one, which is missing!\nMod 'Iris' (iris) 1 requires any version of two, which is missing!", head + "Mod 'Iris' (iris) 1 requires version 2 of 'Minecraft' (minecraft), but only the wrong version is present: 1!", head + "Mod 'Iris' (iris) 1 requires version 2 of sodium, but only the wrong version is present: 1!", head + "Mod 'Iris' (iris) 1 is incompatible with any version of mod 'Sodium' (sodium) 2, but"].map(log => explain({ log, mods })))).map(r => r.diagnosis);
    must(list.every(Boolean) && new Set(list).size === list.length, list); for (const [l, foreign] of [['en', '/[а-яё]/i'], ['uk', '/[ыэъё]/i']]) { const bad = await js(win, `$('#language').value='${l}';$('#language').dispatchEvent(new Event('change',{bubbles:true}));return ${JSON.stringify(list)}.map(x=>[x,osyTranslateRuntime(x)]).filter(([x,t])=>t===x||${foreign}.test(t))`); must(!bad.length, bad); } await js(win, "$('#language').value='ru';$('#language').dispatchEvent(new Event('change',{bubbles:true}))");
    const hint = await js(win, "return [LAN_HINT===$('#worldShareStatus').getAttribute('data-osy-source')||LAN_HINT===$('#worldShareStatus').textContent,/«Настройки мира».*«Локальная сеть».*«Применить»/.test(LAN_HINT)]"); must(hint.join() === 'true,true', hint);
  }],
];
