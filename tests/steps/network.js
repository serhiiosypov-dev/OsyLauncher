const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const project = path.join(__dirname, '..', '..'), part = require('../stand').part;
const must = (ok, text) => { if (!ok) throw new Error(text); };
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true);

const body = crypto.randomBytes(3 * 1048576 + 777);
let server, site = '', cuts = 0, opened = []; const { E } = require('../stand'), real = [E.net.fetch, global.fetch];
const answer = (req, res) => {
  const from = Number(/bytes=(\d+)-/.exec(req.headers.range || '')?.[1] || 0);
  if (req.url === '/page') return res.end('<html>Доступ ограничен</html>');
  if (req.url === '/none') { res.statusCode = 404; return res.end(); }
  if (req.url === '/short') { res.writeHead(200, { 'Content-Length': body.length }); res.write(body.subarray(0, 1000)); return setTimeout(() => res.destroy(), 30); }
  res.writeHead(from ? 206 : 200, { 'Content-Length': body.length - from });
  const piece = body.subarray(from, from + 600 * 1024);
  if (from + piece.length >= body.length) return res.end(piece);
  cuts++; res.write(piece); setTimeout(() => res.destroy(), 60);
};
const failure = async promise => { try { await promise; } catch (error) { return error; } throw new Error('Ошибки не было'); };

module.exports = [
  ['_обрывы', async ({ data }) => {
    server = http.createServer(answer); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); site = `http://127.0.0.1:${server.address().port}`;
    const { download } = part('net'), file = path.join(data, 'tmp', 'big.bin'); await download(site + '/big', file);
    must(fs.readFileSync(file).equals(body), 'файл собрался неверно'); must(cuts >= 5, `обрывов ${cuts}`); must(!fs.existsSync(file + '.osy-part'), 'остался обрывок');
    return `обрывов ${cuts}, файл целый`;
  }],
  ['_причины', async ({ data }) => {
    const { download, getJson } = part('net'), to = path.join(data, 'tmp', 'x.bin');
    const page = await failure(getJson(site + '/page')), none = await failure(download(site + '/none', to, 'Файл')), short = await failure(download(site + '/short', to, 'Файл', null, 2)), dead = await failure(download('http://127.0.0.1:9/x', to, 'Файл', null, 1));
    must(/чужая страница/.test(page.message), page.message); must(/кодом 404/.test(none.message), none.message);
    must(/Соединение оборвалось/.test(short.message), short.message); must(/Не удалось скачать: Файл \(127\.0\.0\.1:9\)/.test(dead.message), dead.message);
  }],
  ['_java', async () => {
    const { javaMajor } = part('java'); must(await javaMajor('C:\\нет\\java.exe') === 0, 'несуществующая Java');
  }],
  ['net_crash', async ({ win, app, wait }) => {
    E.net.fetch = global.fetch = async () => { throw new TypeError('fetch failed'); }; E.shell.openPath = file => { opened.push(file); };
    await js(win, "await launchProfile('d4')");
    for (let i = 0; i < 60 && !await js(win, "return document.querySelector('#crashDlg').open"); i++) await wait(250);
    const [open, text, log] = await js(win, "return [document.querySelector('#crashDlg').open,document.querySelector('#crashSummary').textContent,document.querySelector('#crashExcerpt').textContent]");
    must(open, 'окно сбоя не открылось'); must(!/invoking|fetch failed/.test(text) && /Соединение оборвалось/.test(text), text); must(/MC 1\.16\.5, загрузчик fabric/.test(log) && /ОШИБКА/.test(log), 'журнал: ' + log.slice(0, 300));
    return text;
  }, 700],
  ['_журнал', async ({ win, wait, data }) => {
    const log = path.join(data, 'logs', 'latest.log');
    await js(win, "document.querySelector('#crashOpenLog').click()"); await wait(300); await js(win, "document.querySelector('#crashOpenLog').click()"); await wait(300);
    must(opened.length === 2 && opened.every(file => file === log) && fs.existsSync(log), 'кнопка журнала: ' + opened);
  }],
  ['_языки', async ({ win }) => {
    const text = 'Не удалось скачать: Java 25 (piston-data.mojang.com). Соединение оборвалось. Его могут закрывать антивирус, брандмауэр или провайдер.';
    const out = await js(win, `const l=document.querySelector('#language'),was=l.value,out=[];for(const x of ['en','uk']){l.value=x;out.push(osyTranslateRuntime(${JSON.stringify(text)}),osyTranslateRuntime('Сайт meta.fabricmc.net не ответил. На диске закончилось место.'),osyTranslateRuntime('Не скачались файлы игры: 12 (a.net). Сайт ответил кодом 503.'))}l.value=was;return out`);
    must(!out.slice(0, 3).some(x => /[а-я]/i.test(x)), out[0]); must(out.slice(3).every(x => !/[ыэё]/i.test(x)), out[3]);
    return out[0];
  }],
  ['_ключ', async ({ win, data }) => {
    const key = 'osy-social-' + 'a'.repeat(24), folder = path.join(data, 'social-sessions'), name = crypto.createHash('sha256').update(key).digest('hex') + '.bin';
    fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(folder, name), 'не ключ');
    must(await js(win, `return await api.invoke('social:session:get','${key}')`) === null, 'ключ'); must(fs.readdirSync(folder).some(file => file.startsWith(name + '.broken-')), 'старый ключ не отложен');
  }],
  ['_снова', async ({ win }) => {
    [E.net.fetch, global.fetch] = real;
    await js(win, "document.querySelector('#crashClose').click()"); must(!part('core').live.launchInProgress, 'запуск завис');
    must(await js(win, "return !document.querySelector('#crashDlg').open&&!state.launching"), 'кнопка «Играть» занята');
    server.close();
  }],
];
