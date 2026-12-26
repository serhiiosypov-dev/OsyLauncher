const fs = require('fs'), path = require('path'), zlib = require('zlib'), assert = require('assert/strict');
const { part, tell } = require('../stand'), { makeWorld, OWNER } = require('../world'), { call } = require('./rescue').kit;

const HEALTHY = `MC 1.21.1, загрузчик fabric
[MCLC]: Launching with arguments -cp lwjgl-opengl-3.3.3.jar
[12:00:01] [Render thread/INFO]: Setting user: Tester
[12:00:01] [Render thread/WARN]: Failed to fetch user properties
com.mojang.authlib.exceptions.AuthenticationUnavailableException: Cannot contact authentication server
Caused by: java.net.UnknownHostException: api.minecraftservices.com
[12:00:02] [Render thread/INFO]: [Iris] GPU: NVIDIA GeForce RTX 3060 (Supports OpenGL 4.6.0 NVIDIA 551.86)
WARNING: Use --enable-native-access=org.lwjgl.opengl to avoid a warning
[12:00:03] [main/WARN]: Error loading class: me/some/Foo (java.lang.ClassNotFoundException: me/some/Foo)
[12:00:04] [Server Pinger #1/ERROR]: Can't ping play.example.org: Connection refused: no further information
`;
const NPE = `[12:00:09] [Render thread/ERROR]: Reported exception thrown!
java.lang.NullPointerException: Cannot invoke "ItemStack.getItem()" because "stack" is null
\tat com.example.coolmod.Tick.run(Tick.java:42) ~[coolmod-1.2.jar:?]
\tat net.minecraft.class_310.method_1574(class_310.java:1839) ~[client-intermediary.jar:?]
\tat org.lwjgl.opengl.GL11.nglDrawElements(Native Method) ~[lwjgl-opengl-3.3.3.jar:build 5]
#@!@# Game crashed! Crash report saved to: #@!@# crash.txt
`;
const mods = [{ file: 'fabric-api-0.100.jar', id: 'fabric-api', name: 'Fabric API', gives: [] }, { file: 'coolmod-1.2.jar', id: 'coolmod', name: 'Cool Mod', gives: ['coolmod-core'] }];
const explain = arg => part('crash').explain({ mods: [], ...arg }), kind = async (log, more = {}) => (await explain({ log, ...more })).category, blamed = r => /Cool Mod/.test(r.diagnosis);
const step = (name, work) => ['_' + name, work, 20];

const home = (data, id = 'd4') => path.join(data, 'instances', id), clear = data => fs.rmSync(path.join(home(data), 'saves'), { recursive: true, force: true }), save = (data, name = 'W') => path.join(home(data), 'saves', name);
const look = (win, code) => win.webContents.executeJavaScript(`(async()=>{const v=await osy.invoke('world:view',{id:'d4'});const at=(c,r)=>v.solid[r*v.cols+c];${code}})()`);
const cut = region => { const buf = fs.readFileSync(path.join(region, 'r.0.0.mca')), start = buf.readUIntBE(0, 3) * 4096; return zlib.inflateSync(buf.subarray(start + 5, start + 4 + buf.readUInt32BE(start))); };
const name = (region, x, y, z) => tell('world.nameAt', region, x, y, z), change = (region, edits) => tell('world.apply', region, edits);

const file = (more = {}) => ({ path: 'mods/a.jar', hashes: { sha1: 'a'.repeat(40) }, downloads: ['https://cdn.modrinth.com/data/x/a.jar'], fileSize: 5, ...more });
const pack = (more = {}) => ({ formatVersion: 1, game: 'minecraft', name: 'Сборка', files: [file()], dependencies: { minecraft: '1.21.1', 'fabric-loader': '0.16.0' }, ...more }), read = x => tell('pack.read', x);

module.exports = [
  step('здоровый журнал', async () => { assert.equal(await kind(HEALTHY), 'unknown'); assert.equal(await kind(HEALTHY + NPE), 'unknown'); assert.equal(await kind(''), 'unknown'); assert.equal(await kind('java.net.ConnectException: Connection refused\n\tat a.b(C.java:1)\n' + 'строка\n'.repeat(200)), 'unknown'); }),
  step('виновный мод', async () => {
    const r = await explain({ log: HEALTHY + NPE, mods }); assert.equal(r.category, 'mods'); assert.match(r.diagnosis, /модом Cool Mod\./);
    for (const line of ["\tat x ... provided by 'coolmod'!", 'Mixin apply for mod failed: coolmod.mixins.json from mod coolmod', '\tat TRANSFORMER/coolmod@1.2/com.example.A.b(A.java:1)', '\tat net.minecraft.class_310.handler$zab000$coolmod$tick(class_310.java:1)', 'Suspected Mods:\n\tCool Mod (coolmod), Version: 1.2\nStacktrace:', "\tat x provided by 'coolmod-core'!"]) assert.ok(blamed(await explain({ log: HEALTHY + `Exception in thread "main" java.lang.RuntimeException: x\n${line}\n`, mods })), line);
    assert.doesNotMatch((await explain({ log: HEALTHY + NPE.replace('coolmod-1.2.jar', 'fabric-api-0.100.jar'), mods })).diagnosis, /Fabric API|Cool Mod/);
  }),
  step('ясные причины', async () => {
    assert.equal(await kind(HEALTHY + 'java.lang.OutOfMemoryError: Java heap space\n' + NPE, { mods }), 'memory');
    for (const [text, want] of [['java.lang.UnsupportedClassVersionError: a/B has been compiled by a more recent version of the Java Runtime\n', 'java'], ['GLFW error 65542: The driver does not appear to support OpenGL\n', 'graphics'], ['# A fatal error has been detected by the Java Runtime Environment:\n#\n# Problematic frame:\n# C  [nvoglv64.dll+0x1a2b3c]\n', 'graphics'], ['Some of your mods are incompatible with the game or each other!\n', 'mods'], ["\t - Mod 'X' (x) 1.0 requires version 0.16 or later of 'Fabric Loader' (fabricloader), but only the wrong version is present: 0.15!\n", 'loader']]) assert.equal(await kind(HEALTHY + text), want, text);
    for (const [text, want] of [['java.lang.NoClassDefFoundError: com/example/Lib', 'dependency'], ['java.net.ConnectException: Connection refused', 'network'], ['java.lang.IllegalStateException: OpenGL context lost', 'graphics'], ['java.lang.IllegalStateException: что-то', 'unknown']]) assert.equal(await kind(HEALTHY + `[12:00:09] [main/ERROR]: Failed to start Minecraft\n${text}\n\tat a.b(C.java:1)\n`), want, text);
  }),
  step('отчёт', async () => {
    const report = '---- Minecraft Crash Report ----\n// Oops.\n\nDescription: Ticking entity\n\njava.lang.IllegalStateException: x\n\tat com.example.coolmod.A.b(A.java:1) ~[coolmod-1.2.jar:?]\n\n-- System Details --\nDetails:\n\tGraphics card: x\n\tOpenGL: 4.6\n', r = await explain({ log: HEALTHY, report, mods });
    assert.ok(blamed(r)); assert.ok(!r.part.join('\n').includes('System Details')); assert.equal(await kind(HEALTHY, { report: report.replace(/coolmod-1\.2/, 'zzz') }), 'unknown');
  }),
  step('частые причины', async () => {
    const vm = 'Error: Could not create the Java Virtual Machine.\n', crash = text => HEALTHY + `Exception in thread "main" ${text}\n\tat a.b(C.java:1) ~[coolmod-1.2.jar:?]\n`;
    for (const [log, category, words] of [
      ['Unrecognized option: -XX+UseG1GC\n' + vm, 'arguments', /«-XX\+UseG1GC»/], ["Unrecognized VM option 'UseConcMarkSweepGC'\n" + vm, 'arguments', /«UseConcMarkSweepGC»/], ["Error: VM option 'G1NewSizePercent' is experimental and must be enabled via -XX:+UnlockExperimentalVMOptions.\n" + vm, 'arguments', /«G1NewSizePercent»/], ['Error: Could not find or load main class слово\n', 'arguments', /лишние слова/],
      ['Invalid maximum heap size: -Xmx2Q\n' + vm, 'arguments', /-Xmx и -Xms/], ['Error occurred during initialization of VM\nMultiple garbage collectors selected\n', 'arguments', /два сборщика/],
      ['# There is insufficient memory for the Java Runtime Environment to continue.\n# Native memory allocation (mmap) failed to map 262144 bytes.\n', 'room', /меньше памяти/], ['Error occurred during initialization of VM\nCould not reserve enough space for 9437184KB object heap\n', 'room', /меньше памяти/], [crash('java.lang.OutOfMemoryError: unable to create native thread'), 'room', /меньше памяти/],
      [crash('java.io.IOException: There is not enough space on the disk'), 'disk', /закончилось место/], [crash('java.lang.UnsatisfiedLinkError: C:\\x\\lwjgl.dll: файл содержит вирус'), 'virus', /Антивирус/],
      [crash('net.minecraft.util.DirectoryLock$LockException: C:\\x\\session.lock: already locked (possibly by other Minecraft instance?)'), 'world', /уже открыт/], [crash('java.io.IOException: Failed to load C:\\x\\level.dat'), 'world', /из копии/],
      [crash('net.irisshaders.iris.gl.shader.ShaderCompileException: composite.fsh: 0(12) : error'), 'shader', /шейдере/], ['Error: Could not find or load main class net.minecraft.client.main.Main\n', 'files', /Починить файлы/], [crash('java.util.zip.ZipException: zip END header not found').replace(' ~[coolmod-1.2.jar:?]', ''), 'files', /Починить файлы/], [crash('java.util.zip.ZipException: zip END header not found: C:\\x\\mods\\coolmod-1.2.jar'), 'mods', /Файл мода Cool Mod повреждён/],
    ]) { const r = await explain({ log, mods }); assert.equal(r.category, category, log.slice(0, 90)); assert.match(r.diagnosis, words); }
    assert.equal(await kind(HEALTHY + '[12:00:05] [Worker/WARN]: Skipping shader composite.fsh\n[12:00:06] [main/WARN]: java.util.zip.ZipException: zip END header not found\n[12:00:07] [main/INFO]: Stopping!\n[12:00:08] [main/INFO]: a\n[12:00:09] [main/INFO]: b\n'), 'unknown');
  }),
  step('чужие слова', async () => {
    for (const line of ["[12:00:02] [main/WARN]: [Iris] Unrecognized option 'shadowDistance' in shaders.properties", '[12:00:02] [main/WARN]: Unrecognized option: fancyLeaves, skipping', '[12:00:02] [Render thread/INFO]: [System] [CHAT] <Петя> Error: Could not find or load main class ы', '[12:00:02] [main/WARN]: Could not find or load main class of plugin', '[12:00:02] [Worker/WARN]: unable to create native thread, falling back', '[12:00:02] [main/INFO]: Invalid maximum heap size', '[12:00:02] [main/WARN]: Multiple garbage collectors selected', 'Unrecognized option: --modflag', '[12:00:02] [main/WARN]: Invalid or corrupt jarfile addon.jar']) {
      const r = await explain({ log: HEALTHY + line + '\n' + NPE, mods }); assert.ok(blamed(r), line + ' → ' + r.diagnosis); assert.equal(await kind(HEALTHY + line + '\n'), 'unknown', line);
    }
  }),
  step('чего не хватает', async () => {
    const head = 'net.fabricmc.loader.impl.FormattedException: Some of your mods are incompatible with the game or each other!\n', list = [{ file: 'iris.jar', id: 'iris', name: 'Iris', gives: [] }, { file: 'create.jar', id: 'create', name: 'Create', gives: [] }];
    for (const [text, words] of [
      [head + "\t - Mod 'Iris' (iris) 1.9 requires any version of fabric-api, which is missing!\n", /^Моду Iris нужен мод Fabric API, а его/], [head + "\t - Mod 'Iris' (iris) 1.9 requires version 0.6 or later of sodium, which is missing!\n\t - Mod 'Zoom' (zoom) 1 requires any version of 'YACL' (yacl), which is missing!\n", /не хватает модов: sodium, YACL\./],
      [head + "\t - Mod 'Sodium' (sodium) 0.9 requires version 1.21.4 of 'Minecraft' (minecraft), but only the wrong version is present: 1.21.1!\n", /^Мод Sodium сделан для другой версии Minecraft/], [head + "\t - Mod 'Iris' (iris) 1.9 requires version 0.6 or later of mod 'Sodium' (sodium), but only the wrong version is present: 0.5!\n", /^Моду Iris нужна другая версия мода Sodium\./],
      [head + "\t - Mod 'OptiFabric' (optifabric) 1.1 is incompatible with any version of mod 'Sodium' (sodium), but a matching version is present: 0.6!\n", /^Моды OptiFabric и Sodium не работают вместе/], ["[main/ERROR]: Missing or unsupported mandatory dependencies:\n\tMod ID: 'flywheel', Requested by: 'create', Expected range: '[1.0,)', Actual version: '[MISSING]'\n", /^Моду Create нужен мод flywheel/], [head + 'что-то новое, чего мы не знаем\n', /конфликт модов/],
    ]) assert.match((await explain({ log: HEALTHY + text, mods: list })).diagnosis, words);
  }),

  ...['old', 'flat', 'new', 'next'].map(format => step('мир ' + format, async ({ win, data }) => { clear(data); makeWorld(save(data), format); assert.deepEqual(await look(win, 'return [v.dim,v.hour,at(v.mid,v.feet),at(v.mid,v.feet-1),at(v.mid-5,v.feet-1)>0]'), ['overworld', 12, 1, 0, true]); })),
  step('выбор мира', async ({ win, data }) => {
    clear(data); assert.equal(await win.webContents.executeJavaScript("osy.invoke('world:view',{id:'d4'})"), null); for (const n of ['a', 'b', 'c']) makeWorld(save(data, n), 'new', { title: 'Мир ' + n }); fs.utimesSync(path.join(save(data, 'b'), 'level.dat'), new Date(), new Date(Date.now() + 60000)); assert.equal((await call(win, 'worlds:list', 'd4')).length, 3); assert.equal((await tell('world.last', home(data)))[0], 'b');
    clear(data); makeWorld(save(data), 'new'); fs.writeFileSync(path.join(save(data), 'level.dat'), 'мусор'); assert.equal(await win.webContents.executeJavaScript("osy.invoke('world:view',{id:'d4'}).catch(()=>null)"), null);
  }),
  step('пещеры', async ({ win, data }) => {
    clear(data); makeWorld(save(data), 'new', { pos: [4.5, 40, .5], yaw: 0 }); assert.deepEqual(await look(win, 'return [at(v.mid,v.feet-1),at(v.mid,v.feet+8)]'), [0, 1]);
    clear(data); makeWorld(save(data), 'new', { pos: [4.5, 40, .5], yaw: -90 }); assert.deepEqual(await look(win, 'return [at(v.mid-8,v.feet-1),at(v.mid+8,v.feet-1)]'), [0, 0]);
  }),
  step('хозяин мира', async ({ data }) => {
    clear(data); const root = makeWorld(save(data), 'next'), other = makeWorld(path.join(data, 'tmp', 'other'), 'next', { pos: [40.5, 65, .5] }), friend = path.join(root, 'players/data/friend.dat'); fs.copyFileSync(path.join(other, `players/data/${OWNER}.dat`), friend); fs.utimesSync(friend, new Date(), new Date(Date.now() + 60000)); assert.equal((await tell('world.last', home(data)))[1], OWNER);
  }),
  step('стройка до 1.13', async ({ data }) => {
    const region = path.join(makeWorld(path.join(data, 'tmp', 'old'), 'old'), 'region'), old = []; for (let x = -3; x < 4; x++) for (const y of [60, 63, 64, 65, 66, 68, 69, 71]) old.push([x, y, await name(region, x, y, 0)]);
    const edits = [{ x: 0, y: 65, z: 0, name: 'minecraft:spruce_planks', number: [5, 1] }, { x: 1, y: 64, z: 0, name: 'minecraft:air', number: [0, 0] }, { x: 2, y: 200, z: 0, name: 'minecraft:stone', number: [1, 0] }]; assert.deepEqual(await change(region, edits), [3, 0]);
    assert.deepEqual([await name(region, 0, 65, 0), await name(region, 1, 64, 0), await name(region, 2, 200, 0), await name(region, 3, 200, 0)], ['spruce_planks', 'air', 'stone', 'air']); for (const [x, y, was] of old) if (!edits.some(e => e.x === x && e.y === y)) assert.equal(await name(region, x, y, 0), was, `${x},${y}`);
  }),
  step('стройка в небе', async ({ data }) => {
    const region = path.join(makeWorld(path.join(data, 'tmp', 'flat'), 'flat'), 'region'); assert.deepEqual(await change(region, [{ x: 0, y: 190, z: 0, name: 'minecraft:stone' }, { x: 0, y: 300, z: 0, name: 'minecraft:stone' }]), [1, 1]); assert.deepEqual([await name(region, 0, 190, 0), await name(region, 1, 190, 0)], ['stone', 'air']);
  }),
  step('смайлики', async ({ data }) => {
    const sign = Buffer.concat([Buffer.from('Дом '), Buffer.from('eda0bcedbfa0', 'hex')]), region = path.join(makeWorld(path.join(data, 'tmp', 'smile'), 'new'), 'region'), at = path.join(region, 'r.0.0.mca'), tree = cut(region);
    const tag = Buffer.concat([Buffer.from([8, 0, 4]), Buffer.from('Text'), Buffer.from([0, sign.length]), sign, Buffer.from([0])]), body = zlib.deflateSync(Buffer.concat([tree.subarray(0, -1), tag])), buf = fs.readFileSync(at), size = Math.ceil((body.length + 5) / 4096), piece = Buffer.alloc(size * 4096);
    piece.writeUInt32BE(body.length + 1, 0); piece[4] = 2; body.copy(piece, 5); buf.writeUIntBE(buf.length / 4096, 0, 3); buf[3] = size; fs.writeFileSync(at, Buffer.concat([buf, piece])); assert.equal((await change(region, [{ x: 1, y: 65, z: 1, name: 'minecraft:stone' }]))[0], 1); assert.ok(cut(region).includes(sign));
  }),

  step('готовая сборка', async () => {
    const p = await read(pack()); assert.deepEqual(p, { name: 'Сборка', mc: '1.21.1', loader: 'fabric', loaderVersion: '0.16.0', files: [false] }); assert.equal((await read(pack({ dependencies: { minecraft: '1.21' } }))).loader, 'vanilla');
    assert.deepEqual((await read(pack({ files: ['required', 'optional', 'unsupported'].map(client => file({ path: `mods/${client}.jar`, env: { client } })) }))).files, [false, true]);
    for (const bad of ['../x', 'mods/../../x', 'C:/x', '/x', 'mods\\..\\..\\x', 'mods/con.jar', 'mods//x', 'mods/x:y', 'mods/x.']) await assert.rejects(read(pack({ files: [file({ path: bad })] })), undefined, bad);
    for (const link of ['http://cdn.modrinth.com/a', 'https://evil.example/a', 'https://cdn.modrinth.com.evil.example/a', 'file:///c:/x']) await assert.rejects(read(pack({ files: [file({ downloads: [link] })] })), undefined, link);
    for (const x of [null, {}, pack({ files: [file({ hashes: {} })] }), pack({ game: 'x' }), pack({ dependencies: { minecraft: '../..' } }), pack({ dependencies: { minecraft: '1.21', forge: '1/../2' } })]) await assert.rejects(read(x));
  }),
  step('номера версий', async () => { for (const [mc, n] of [['1.7.10', 5], ['1.8', 47], ['1.8.9', 47], ['1.12.2', 340], ['1.16.5', 754], ['1.20.1', 763], ['1.20.6', 766], ['1.21', 767], ['1.21.1', 767], ['1.21.4', 769], ['26.1', 0], ['24w14a', 0], ['', 0]]) assert.equal(await tell('servers.protocolOf', mc), n, mc); }),
  step('значки', async () => {
    const build = path.join(__dirname, '..', '..', 'build'), wide = file => { const b = fs.readFileSync(file); assert.equal(b.readUInt32BE(0), 0x89504e47, file); return b.readUInt32BE(16); }; assert.equal(wide(path.join(build, 'icon.png')), 512);
    for (const mark of ['', '-winter']) {
      const ico = fs.readFileSync(path.join(build, `icon${mark}.ico`)), sizes = []; for (let i = 0; i < ico.readUInt16LE(4); i++) sizes.push(ico.readUInt32BE(ico.readUInt32LE(6 + i * 16 + 12) + 16)); assert.deepEqual(sizes, [16, 20, 24, 32, 40, 48, 64, 128, 256]);
      for (const [scale, size] of [['', 16], ['@1.25x', 20], ['@1.5x', 24], ['@2x', 32], ['@2.5x', 40], ['@3x', 48]]) assert.equal(wide(path.join(build, `tray${mark}${scale}.png`)), size); for (const base of [24, 96]) for (const k of [1, 1.25, 1.5, 2, 3]) assert.equal(wide(path.join(build, '..', 'renderer', 'logo', `${base * k}${mark}.png`)), base * k);
    }
  }),
  step('новости', async () => { for (const n of JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'news.json'), 'utf8')).news.slice(0, 5)) for (const [lang, text] of Object.entries(n.text)) assert.ok(text.length <= 900, n.id + ' ' + lang + ': ' + text.length); }),
];
