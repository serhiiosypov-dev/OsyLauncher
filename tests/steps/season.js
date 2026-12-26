const fs = require('fs'), path = require('path'), cp = require('child_process'), { part, box } = require('../stand');
const js = (win, code) => win.webContents.executeJavaScript(`(async()=>{${code}})()`, true), wait = ms => new Promise(r => setTimeout(r, ms)), must = (ok, why) => { if (!ok) throw new Error(typeof why === 'string' ? why : JSON.stringify(why)); };
const season = part('season'), cold = [11, 0, 1].includes(new Date().getMonth());
const top = `const see=img=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const g=c.getContext('2d');g.drawImage(img,0,0);const w=c.width,d=g.getImageData(w>>2,Math.round(w*.08),w>>1,Math.max(1,Math.round(w*.08))).data;let r=0,q=0,b=0;for(let i=0;i<d.length;i+=4){r+=d[i];q+=d[i+1];b+=d[i+2]}const n=d.length/4;return [r/n,q/n,b/n].map(Math.round)};`;
const shell = code => { const r = cp.spawnSync('powershell', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;$w=New-Object -ComObject WScript.Shell;${code}`], { encoding: 'utf8', windowsHide: true }); must(r.status === 0, r.stderr); return r.stdout.trim(); }, text = x => `'${String(x).replace(/'/g, "''")}'`;
const read = file => { const [target, args, icon, about] = shell(`$l=$w.CreateShortcut(${text(file)});$l.TargetPath;$l.Arguments;$l.IconLocation;$l.Description`).split(/\r?\n/); return { target, args, icon, about }; };

module.exports = [
  ['при запуске', async ({ win }) => { const seen = await js(win, `return {url:location.search,all:[...document.querySelectorAll('[data-logo]')].map(i=>[i.getAttribute('src'),i.naturalWidth,i.complete])}`); must(seen.url.includes('season=winter') === cold, seen); must(seen.all.length >= 1 && seen.all.every(([src, w]) => src.includes('-winter') === cold && w > 0), seen); return seen; }],
  ['лето', async ({ win }) => {
    await season.wear(true); await wait(300); must(await season.wear(false) === true && await season.wear(false) === false, 'второй раз менять нечего'); await wait(500);
    const seen = await js(win, `${top} const i=document.querySelector('.brand img'); await i.decode(); return {src:i.currentSrc.split('/').pop(),ink:see(i),cls:document.documentElement.className}`); must(!seen.src.includes('winter') && seen.ink[1] > seen.ink[0] + 30 && seen.ink[1] > seen.ink[2] + 60, seen); return seen;
  }],
  ['зима', async ({ win }) => {
    must(await season.wear(true) === true, 'не сменилось'); await wait(500);
    const seen = await js(win, `${top} const i=document.querySelector('.brand img'); await i.decode(); return {src:i.currentSrc.split('/').pop(),ink:see(i),w:i.naturalWidth,css:i.getBoundingClientRect().width,dpr:devicePixelRatio}`); must(seen.src.includes('winter') && Math.min(...seen.ink) > 150, seen); return seen;
  }],
  ['рисунок под каждый масштаб', async ({ win }) => { const bad = await js(win, `const out=[];for(const b of [24,96])for(const k of [1,1.25,1.5,2,3])for(const m of ['','-winter']){const i=new Image();i.src='logo/'+b*k+m+'.png';await i.decode().catch(()=>{});if(i.naturalWidth!==b*k)out.push(i.src)}return out`); must(!bad.length, bad); return 'все на месте'; }],
  ['ярлыки', async () => {
    const folder = path.join(box.l.box, 'links'), exe = require('../launcher').exe, [green, white] = await season.icons(), sys = path.join(process.env.SystemRoot, 'System32'); fs.mkdirSync(folder, { recursive: true });
    const make = (name, target, icon = '') => { const file = path.join(folder, name + '.lnk'); shell(`$l=$w.CreateShortcut(${text(file)});$l.TargetPath=${text(target)};${name === 'OsyLauncher' ? "$l.Arguments='--один --два';$l.Description='OsyLauncher';" : ''}${icon ? `$l.IconLocation=${text(icon)};` : ''}$l.Save()`); return file; };
    const mine = make('OsyLauncher', exe, exe + ',0'), bare = make('без значка', exe), alien = make('чужой', path.join(sys, 'notepad.exe'), path.join(sys, 'notepad.exe') + ',0'), chosen = make('своя картинка', exe, path.join(sys, 'shell32.dll') + ',13'), stamp = [alien, chosen].map(f => fs.readFileSync(f).toString('base64'));
    const all = async on => { const out = []; for (const f of [mine, bare, alien, chosen]) out.push(await season.dress(f, on)); return out.join(); }, icon = file => path.basename(read(file).icon).toLowerCase();
    const first = await all(true); must(first === 'true,true,false,false', ['зима', first, read(mine), read(bare)]); must(icon(mine) === 'icon-winter.ico,0' && icon(bare) === 'icon-winter.ico,0', [icon(mine), icon(bare), green, white]); must(await all(true) === 'false,false,false,false', 'второй раз зимой');
    const s = read(mine); must(s.args === '--один --два' && s.target.toLowerCase() === exe.toLowerCase() && s.about === 'OsyLauncher', s);
    must(await all(false) === 'true,true,false,false', 'весна'); must(icon(mine) === path.basename(exe).toLowerCase() + ',0', icon(mine)); must([alien, chosen].every((f, i) => fs.readFileSync(f).toString('base64') === stamp[i]), 'чужие ярлыки изменились');
    must(await season.dress(path.join(folder, 'нет такого.lnk'), true) === false, 'нет файла'); fs.writeFileSync(path.join(folder, 'битый.lnk'), 'не ярлык'); must(await season.dress(path.join(folder, 'битый.lnk'), true) === false, 'битый'); return 'свои меняются, чужие нет';
  }],
];
