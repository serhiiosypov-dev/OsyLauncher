const fs = require('fs'), path = require('path'), crypto = require('crypto'), { jar } = require('../jars');
const E = require('../stand').E, project = path.join(__dirname, '..', '..'), { part, swap } = require('../stand');
const must = (ok, text) => { if (!ok) throw new Error(typeof text === 'string' ? text : JSON.stringify(text)); };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);
const call = (win, ch, arg) => js(win, `return api.invoke(${JSON.stringify(ch)},${JSON.stringify(arg)})`).catch(error => ({ refused: String(error.message).replace(/^.*?Error: /, '') }));
const real = E.net.fetch, nodeFetch = global.fetch, json = value => new Response(JSON.stringify(value)), sha = b => crypto.createHash('sha1').update(b).digest('hex');
let asked = []; const fake = answer => { asked = []; E.net.fetch = global.fetch = async (url, options) => { asked.push(String(url)); return await answer(String(url), options) || new Response('', { status: 404 }); }; };
const back = () => { E.net.fetch = real; global.fetch = nodeFetch; };
const prof = id => part('core').cfg.profiles.find(p => p.id === id), mods = (data, id) => path.join(data, 'instances', id, 'mods');

module.exports = [
  ['_общий_мод', async ({ win, data }) => {
    const body = async (name, meta) => fs.readFileSync(await jar(path.join(data, 'tmp', name), { 'fabric.mod.json': { schemaVersion: 1, version: '1', ...meta } }));
    const both = await body('both.jar', { id: 'both', depends: { fabricloader: '>=0.1', minecraft: '*', helper: '*' } }), helper = await body('helper.jar', { id: 'helper' }), files = { both, helper };
    const version = (id, loaders, deps = []) => ({ id: id + '1', project_id: id, version_number: '1', version_type: 'release', game_versions: ['1.16.5'], loaders, dependencies: deps.map(d => ({ dependency_type: 'required', project_id: d })), files: [{ primary: true, filename: id + '.jar', url: 'https://cdn.modrinth.com/' + id, hashes: { sha1: sha(files[id]) } }] });
    let loaders = ['fabric', 'forge']; fake(url => { let m; if ((m = /cdn\.modrinth\.com\/(\w+)$/.exec(url))) return new Response(files[m[1]]); if ((m = /project\/(\w+)\/version/.exec(url))) return json(m[1] === 'both' ? [version('both', loaders, ['helper', 'forgeonly'])] : m[1] === 'helper' ? [version('helper', ['fabric'])] : []); if (/projects\?ids/.test(url)) return json([{ id: 'forgeonly', title: 'Forge Only', slug: 'fo', loaders: ['forge', 'neoforge'] }, { id: 'helper', title: 'Helper', slug: 'h', loaders: ['fabric'] }]); return json({}); });
    must(await call(win, 'mods:install', { pid: 'd4', project: 'both' }) === 'both.jar' && fs.existsSync(path.join(mods(data, 'd4'), 'helper.jar')), fs.readdirSync(mods(data, 'd4')));
    let check = await call(win, 'profile:check', 'd4'); must(!check.issues.some(i => /обязательный мод/.test(i.key)), check.issues);
    const file = path.join(mods(data, 'd4'), 'both.jar'); await jar(file, { 'fabric.mod.json': { schemaVersion: 1, version: '1', id: 'both', depends: { inner_library: '*' } } }); check = await call(win, 'profile:check', 'd4'); must(!check.issues.some(i => /обязательный мод/.test(i.key)), check.issues); fs.writeFileSync(file, both);
    fs.rmSync(path.join(mods(data, 'd4'), 'helper.jar')); check = await call(win, 'profile:check', 'd4'); must(check.issues.some(i => /обязательный мод/.test(i.key) && i.values.dependency === 'Helper'), check.issues);
    fs.rmSync(path.join(mods(data, 'd4'), 'both.jar')); loaders = ['fabric', 'quilt']; const no = await call(win, 'mods:install', { pid: 'd4', project: 'both' }); must(/Не удалось найти обязательную зависимость мода: Forge Only/.test(no.refused), no); back(); for (const f of fs.readdirSync(mods(data, 'd4'))) if (f.endsWith('.jar')) fs.rmSync(path.join(mods(data, 'd4'), f));
  }, 50],
  ['_загрузчики', async () => { const { loadersFor: l } = part('loaders'); must((await Promise.all([l('quilt', '1.21.1'), l('neoforge', '1.20.1'), l('neoforge', '1.21.1'), l('fabric', '1.20.1')])).map(x => x.join('+')).join() === 'quilt+fabric,neoforge+forge,neoforge,fabric', 'подходящие загрузчики'); }, 50],
  ['_друг_сменил_версию', async ({ win, data }) => {
    const id = 'fabric-loader-0.17.3-1.16.5', pack = mc => ({ hostName: 'Друг', name: 'Общая', mc, type: 'release', loader: 'fabric', versions: [] }); fs.mkdirSync(path.join(data, 'versions', id), { recursive: true }); fs.writeFileSync(path.join(data, 'versions', id, id + '.json'), JSON.stringify({ id, inheritsFrom: '1.16.5' }));
    const { profileId } = await call(win, 'world:sync', { pack: pack('1.16.5') }), p = prof(profileId); Object.assign(p, { loaderId: id, loaderAt: Date.now(), launches: 2 }); await call(win, 'world:sync', { pack: pack('1.16.5'), profileId }); must(p.loaderId === id, 'сбросился зря');
    await call(win, 'world:sync', { pack: pack('1.21.1'), profileId }); must(p.mc === '1.21.1' && !p.loaderId && !p.loaderAt, p);
    p.loaderId = id; p.loaderAt = Date.now(); fake(() => null); const got = await part('loaders').installLoader(p, 'java').catch(error => 'отказ'); back(); must(got === 'отказ', got); await call(win, 'profile:del', { id: profileId, deleteFiles: true });
  }, 50],
  ['_вход', async ({ win }) => {
    const { plain } = part('account'); for (const code of ['closed', 'profile', 'child', 'userNotFound', 'bannedCountry', 'другое']) {
      const text = await plain(code); must(!/error\.|\[object/.test(text) && /[а-я]/.test(text), text); const said = await js(win, `const l=$('#language'),was=l.value,out=[];for(const x of ['en','uk']){l.value=x;l.dispatchEvent(new Event('change'));out.push(window.osyTranslateRuntime(${JSON.stringify(text)}))}l.value=was;l.dispatchEvent(new Event('change'));return out`); must(!/[а-яё]/i.test(said[0]) && said[1] !== text, said);
    }
  }, 600],
  ['_память_сборки', async ({ data }) => {
    const body = Buffer.from('x'), make = n => jar(path.join(data, 'tmp', `p${n}.mrpack`), { 'modrinth.index.json': { formatVersion: 1, game: 'minecraft', name: 'Большая', dependencies: { minecraft: '1.21.1' }, files: Array.from({ length: n }, (_, i) => ({ path: `mods/m${i}.jar`, hashes: { sha1: sha(body), sha512: crypto.createHash('sha512').update(body).digest('hex') }, downloads: ['https://cdn.modrinth.com/x'], fileSize: 1 })) } });
    fake(url => /cdn/.test(url) ? new Response(body) : json({})); const { installPackFile } = part('modpacks'), out = []; part('core').cfg.s.autoRam = false; try { for (const [n, gb] of [[20, 32], [120, 32], [220, 32], [220, 8]]) { await swap('ram', gb); out.push((await installPackFile(await make(n))).profile.settings?.ram || 0); } } finally { await swap('ram'); part('core').cfg.s.autoRam = true; back(); }
    must(out.join() === '0,6,8,0', out); const { cfg, save } = part('core'); for (const p of cfg.profiles.filter(p => p.name === 'Большая')) fs.rmSync(path.join(data, 'instances', p.id), { recursive: true, force: true }); cfg.profiles = cfg.profiles.filter(p => p.name !== 'Большая'); save();
  }, 50],
  ['_чат', async ({ win }) => {
    const r = await js(win, `await call('state').then(apply);const friend=(id,nick)=>({kind:'friend',id,nick,named:true,online:true,card:null,code:''}),was={list:socialItems,face:osySkin.face,history:osySocial.history,send:osySocial.sendMessage,on:socialConnected};socialConnected=true;socialItems=[friend('a'.repeat(64),'Аня'),friend('b'.repeat(64),'Боря')];
      const wait=ms=>new Promise(r=>setTimeout(r,ms));let slow=true;osySkin.face=async()=>{if(slow){slow=false;await wait(400)}return ''};osySocial.history=async id=>[{id:'1',me:false,text:id[0],ts:Date.now()}];
      const one=openChat('a'.repeat(64));await wait(30);await openChat('b'.repeat(64));await one;const both=[$('#chatTitle').textContent,$('#chatLog .chat-msg').textContent[0],chatFriend[0]].join();
      osySocial.sendMessage=async(id,text)=>{await wait(200);return{id:'2',me:true,text,ts:Date.now()}};$('#chatInput').value='привет';const sending=sendChat();await wait(20);$('#chatDlg').close();await openChat('a'.repeat(64));await sending;const mixed=$('#chatLog').textContent.includes('привет');$('#chatDlg').close();
      const before=bellItems.length;for(let i=0;i<5;i++)bellAdd('online','Друг в сети','Аня');bellAdd('online','Друг в сети','Боря');const added=bellItems.length-before;
      osySkin.face=was.face;osySocial.history=was.history;osySocial.sendMessage=was.send;socialItems=was.list;socialConnected=was.on;return [both,mixed,added]`);
    must(r[0] === 'Боря,b,b' && r[1] === false && r[2] === 2, r);
  }, 50],
];
