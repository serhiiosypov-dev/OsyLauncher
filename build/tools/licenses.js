const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');

const root = path.join(__dirname, '..', '..'), store = path.join(process.env.CARGO_HOME || path.join(os.homedir(), '.cargo'), 'registry', 'src');
const tree = execFileSync('cargo', ['tree', '-e', 'normal', '--target', 'x86_64-pc-windows-msvc', '--prefix', 'none', '-f', '{p}|{l}'], { cwd: path.join(root, 'src-tauri'), encoding: 'utf8' });
const clean = text => text.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim(), key = text => text.replace(/\s+/g, ' ').toLowerCase();

function textOf(dir) {
  const files = fs.readdirSync(dir).filter(f => /^(licen[sc]e|copying|unlicense)([-_.].*)?$/i.test(f) && fs.statSync(path.join(dir, f)).isFile());
  const best = files.find(f => /mit/i.test(f)) || files.find(f => !/apache/i.test(f)) || files[0];
  return best ? clean(fs.readFileSync(path.join(dir, best), 'utf8')) : '';
}

const OWNER = /^[ \t]*(?:\*[ \t]*)?copyright (?:\(c\)|©|\d)[^\n]*$/gim;
const split = text => ({ owners: (text.match(OWNER) || []).map(x => x.trim()), body: clean(text.replace(OWNER, '').replace(/\n{3,}/g, '\n\n')) });
const authors = dir => (/^authors = \[([\s\S]*?)\]/m.exec(fs.readFileSync(path.join(dir, 'Cargo.toml'), 'utf8'))?.[1] || '').split(',').map(x => x.trim().replace(/"/g, '').replace(/ *<.*>/, '')).filter(Boolean).join(', ');

const parts = [{ id: '@noble/curves 1.9.7', kind: 'MIT', text: clean(fs.readFileSync(path.join(__dirname, 'noble.txt'), 'utf8')) }, { id: '@noble/hashes 1.8.0', kind: 'MIT', text: clean(fs.readFileSync(path.join(__dirname, 'noble.txt'), 'utf8')) }];
for (const line of new Set(tree.split(/\r?\n/))) {
  const m = /^(\S+) v([\w.+-]+)(?: \(proc-macro\))?\|(.*?)(?: \(\*\))?$/.exec(line.trim()); if (!m || parts.some(p => p.id === `${m[1]} ${m[2]}`)) continue;
  const dir = fs.readdirSync(store).map(s => path.join(store, s, `${m[1]}-${m[2]}`)).find(d => fs.existsSync(d)); if (!dir) continue;
  parts.push({ id: `${m[1]} ${m[2]}`, kind: m[3], text: textOf(dir) || (/MIT/.test(m[3]) ? `Copyright (c) ${authors(dir) || m[1]}\n\n${split(parts[0].text).body.replace(/^The MIT License \(MIT\)\s*/, '')}` : '') });
}
parts.sort((a, b) => a.id.localeCompare(b.id));

const same = new Map(), line = '='.repeat(72);
for (const x of parts) { Object.assign(x, split(x.text)); const k = key(x.body.replace(/^(the )?mit license( \(mit\))?/i, '') || x.kind); if (!same.has(k)) same.set(k, []); same.get(k).push(x); }
fs.writeFileSync(path.join(root, 'THIRD-PARTY.txt'), [`Third-party parts of OsyLauncher / Сторонние части OsyLauncher

Each part belongs to its author and stays under its own license.
Каждая часть принадлежит своему автору и распространяется по его лицензии.

The window is drawn by Microsoft Edge WebView2, a part of Windows. Окно рисует Microsoft Edge WebView2, часть Windows.
Fonts Manrope, Monocraft, Press Start 2P, Tiny5, Unbounded: SIL Open Font License 1.1, texts in renderer/fonts.
Sounds: CC0 1.0, sources in renderer/sounds/SOURCES.txt.
Libraries (${parts.length}): ${parts.map(x => `${x.id} (${x.kind})`).join(', ')}.`, ...[...same.values()].map(g => `${line}\n${g.map(x => x.id).join('\n')}\n${'-'.repeat(72)}\n${[[...new Set(g.flatMap(x => x.owners))].join('\n'), g[0].body || 'License: ' + g[0].kind].filter(Boolean).join('\n\n')}`)].join('\n\n') + '\n');
console.log('частей', parts.length, 'разных текстов', same.size, 'без текста:', parts.filter(x => !x.text).map(x => `${x.id} ${x.kind}`).join(', '));
