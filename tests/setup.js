const cp = require('child_process'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { attach, prepare, wait, out, exe } = require('./launcher');

const box = path.join(out, 'boxA-setup'), at = (...x) => path.join(box, ...x), NAME = 'setup' + process.pid, REG = `HKCU\\Software\\OsyTrial\\${NAME}`, GUID = '041c0f61-b8cc-57c4-8ff2-677951596127';
const reg = (key, name) => { const r = cp.spawnSync('powershell', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;$v=Get-ItemProperty -LiteralPath 'Registry::${REG.replace('HKCU', 'HKEY_CURRENT_USER')}\\${key}' -Name '${name}' -ErrorAction SilentlyContinue;if($null -ne $v){$v.'${name}'}`], { encoding: 'utf8', windowsHide: true }); return r.stdout.trim() || null; };
const until = async (fn, what, ms = 25000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(200)) { const v = await fn(); if (v) return v; } throw new Error('не дождались: ' + what); };
const doorOf = folder => { try { return +fs.readFileSync(path.join(folder, 'EBWebView', 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { return 0; } };
const setupView = () => fs.readdirSync(at('temp')).filter(n => n.startsWith('OsyLauncher-view-')).map(n => at('temp', n)).find(doorOf), launcherView = () => at('osylauncher', 'view');
const enter = async (view, what) => { const door = await until(() => { const v = view(); return v && doorOf(v); }, what); return attach(door); };

async function main() {
  prepare(box, 'A'); for (const name of ['desk', 'temp', 'local', 'dl']) fs.mkdirSync(at(name));
  const setup = at('dl', 'OsyLauncher-Setup-4.0.0.exe'), home = at('local', 'Programs', 'OsyLauncher'), app = path.join(home, 'OsyLauncher.exe'), menu = at('Microsoft', 'Windows', 'Start Menu', 'Programs', 'OsyLauncher.lnk'); fs.copyFileSync(exe, setup);
  const env = { ...process.env, APPDATA: box, ProgramData: box, LOCALAPPDATA: at('local'), TEMP: at('temp'), TMP: at('temp'), OSY_REG: NAME, OSY_DESKTOP: at('desk'), OSY_PICK: at('pick.txt'), OSY_NO_TOAST: '1', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=0 --remote-allow-origins=* --host-resolver-rules="MAP nos.lol 0.0.0.0, MAP relay.primal.net 0.0.0.0, MAP nostr.mom 0.0.0.0, MAP offchain.pub 0.0.0.0"` };
    const quit = () => cp.spawnSync(app, ['--osy-quit'], { env, stdio: 'ignore' }), forget = () => fs.rmSync(path.join(launcherView(), 'EBWebView', 'DevToolsActivePort'), { force: true });
  const shot = (page, name) => page.shot(path.join(out, `setup_${name}.png`)), text = page => page.run("document.querySelector('h1').textContent");
  const overflow = page => page.run("[...document.querySelectorAll('h1,button,.row,.terms,.tip')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+2).map(e=>e.id||e.className||e.tagName)");

  cp.spawn(setup, [], { env, stdio: 'inherit' }); let page = await enter(setupView, 'окно установщика'); await until(() => page.run('!!window.osySetupReady'), 'страница'); await page.run("document.querySelector('[data-lang=ru]').click()"); await wait(1500);
  assert.equal(await text(page), 'Установить лаунчер'); await shot(page, 'new');
  for (const [lang, title] of [['uk', 'Встановити лаунчер'], ['en', 'Install the launcher'], ['ru', 'Установить лаунчер']]) { await page.run(`document.querySelector('[data-lang=${lang}]').click()`); await wait(120); assert.equal(await text(page), title); assert.deepEqual(await overflow(page), [], lang); }
  fs.writeFileSync(at('pick.txt'), at('Игры')); await page.run("document.querySelector('#pick').click()"); await until(() => page.run("document.querySelector('#folder').textContent.includes('Игры\\\\OsyLauncher')"), 'выбор папки');
  fs.writeFileSync(at('pick.txt'), home); await page.run("document.querySelector('#pick').click()"); await until(() => page.run("document.querySelector('#folder').textContent.includes('Programs')"), 'возврат папки');
  await page.run("document.querySelector('#go').click()"); await wait(1200); await shot(page, 'work'); await until(() => page.run("document.querySelector('h1').textContent==='Всё готово'"), 'установка'); await wait(500); await shot(page, 'done'); assert.deepEqual(await overflow(page), []);
  for (const file of [app, path.join(home, 'icon.ico'), path.join(home, 'LICENSE'), path.join(home, 'PRIVACY.md'), menu, at('desk', 'OsyLauncher.lnk')]) assert.ok(fs.existsSync(file), file);
  assert.equal(reg(`Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${GUID}`, 'InstallLocation'), home); assert.equal(reg('Software\\OsyLauncher', 'Language'), '1049'); assert.deepEqual(page.errors, []);
  console.log('установлено, МБ:', (fs.readdirSync(home).reduce((n, f) => n + fs.statSync(path.join(home, f)).size, 0) / 1048576).toFixed(1));

  await page.run("document.querySelector('#go').click()").catch(() => {}); await until(() => page.socket.readyState === 3, 'установщик закрылся'); page = await enter(launcherView, 'лаунчер'); await until(() => page.run("typeof state!=='undefined'&&state.profiles.length").catch(() => 0), 'лаунчер после установки'); console.log('«Играть» открывает лаунчер');
  await page.run("osy.invoke('config:set',{autostart:true})"); assert.match(reg('Software\\Microsoft\\Windows\\CurrentVersion\\Run', 'com.osy.launcher'), /OsyLauncher\.exe" --osy-hidden$/); cp.spawnSync(app, [], { env, stdio: 'ignore' });

  for (const name of ['resources', 'locales']) fs.mkdirSync(path.join(home, name)); for (const name of ['resources/app.asar', 'locales/ru.pak', 'icudtl.dat', 'ffmpeg.dll', 'Uninstall OsyLauncher.exe', 'моё.txt']) fs.writeFileSync(path.join(home, name), 'x'); fs.rmSync(at('desk', 'OsyLauncher.lnk'));
  const was = fs.statSync(app).mtimeMs; cp.spawn(setup, ['/S', '--updated', '--force-run'], { env, stdio: 'inherit' }); await wait(1500); forget(); quit(); await until(() => !fs.existsSync(path.join(home, 'resources')) && !fs.existsSync(path.join(home, 'icudtl.dat')), 'старые файлы убраны'); page = await enter(launcherView, 'лаунчер после обновления');
  await until(() => page.run("typeof state!=='undefined'&&state.profiles.length").catch(() => 0), 'лаунчер после обновления'); assert.ok(fs.existsSync(path.join(home, 'моё.txt'))); assert.ok(!fs.existsSync(at('desk', 'OsyLauncher.lnk')), 'удалённый ярлык не возвращается'); assert.ok(!fs.existsSync(path.join(home, 'Uninstall OsyLauncher.exe'))); console.log('обновление поверх старой версии на Electron прошло'); fs.rmSync(path.join(home, 'моё.txt'));

  await until(() => !fs.readdirSync(at('temp')).some(n => n.startsWith('OsyLauncher-view-')), 'временные данные установщика убраны'); const remove = cp.spawnSync(app, ['--osy-remove'], { env, stdio: 'ignore' }); assert.equal(remove.status, 0); quit(); await wait(1200);
  page = await enter(setupView, 'окно удаления'); await until(() => page.run('!!window.osySetupReady'), 'страница удаления'); await wait(1500); assert.equal(await text(page), 'Удалить лаунчер?'); await shot(page, 'wipe'); assert.deepEqual(await overflow(page), []);
  await page.run("document.querySelector('#desk').click()"); await wait(200); await shot(page, 'keep'); await page.run("document.querySelector('#desk').click()"); await page.run("document.querySelector('#go').click()"); await until(() => page.run("document.querySelector('h1').textContent==='Лаунчер удалён'"), 'удаление'); await shot(page, 'gone');
  for (const file of [home, menu, at('.osylauncher'), at('osylauncher')]) assert.ok(!fs.existsSync(file), 'осталось: ' + file); assert.equal(reg(`Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${GUID}`, 'DisplayName'), null); assert.equal(reg('Software\\Microsoft\\Windows\\CurrentVersion\\Run', 'com.osy.launcher'), null);
  await page.run("document.querySelector('#go').click()").catch(() => {}); await until(() => !fs.existsSync(at('temp', 'OsyLauncher-remove')), 'временная копия удалилась'); console.log('удаление убирает всё за собой');
}
module.exports = async () => { try { await main(); return true; } catch (error) { console.log('ОШИБКА', error.stack); return false; } finally { cp.spawnSync('reg', ['delete', REG, '/f'], { windowsHide: true }); cp.spawnSync('powershell', ['-NoProfile', '-Command', `Get-Process | Where-Object { $_.Path -like '${box}\\*' } | Stop-Process -Force`], { windowsHide: true }); } };
if (require.main === module) module.exports().then(ok => process.exit(ok ? 0 : 1));
