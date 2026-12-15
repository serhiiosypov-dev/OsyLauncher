// Проверки лаунчера: npm test — всё, кроме связи двух лаунчеров; npm test -- pair и npm test -- coop — она.
// Снимки экранов складываются в tests/out.
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const project = path.join(__dirname, '..'), electron = require('electron');
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
const env = extra => { const e = { ...process.env, ...extra }; delete e.ELECTRON_RUN_AS_NODE; return e; };
const launcher = (steps, extra = {}) => new Promise(resolve => spawn(electron, [path.join(__dirname, 'app')], { cwd: project, stdio: 'inherit', env: env({ OSY_STEPS: steps + '.js', ...extra }) }).on('close', code => resolve(code === 0)));

const SUITES = {
  unit: () => spawnSync(process.execPath, ['--test', 'tests/unit/*.test.js'], { cwd: project, stdio: 'inherit' }).status === 0,
  features: () => launcher('features'),
  world: () => launcher('world'),
  screens: () => launcher('screens'),
  more: () => launcher('more'),
  skin: () => launcher('skin'),
  english: () => launcher('english'),
  ukrainian: () => launcher('ukrainian'),
  yard: () => launcher('yard'),
  // Совместная «Копать и строить» на двух лаунчерах: нужен интернет, около трёх минут.
  coop: async () => {
    fs.rmSync(path.join(__dirname, 'out', 'sync'), { recursive: true, force: true });
    const extra = who => ({ OSY_WHO: who, OSY_PUBLIC: '1', OSY_LIMIT: '360000' });
    return (await Promise.all([launcher('coop', extra('A')), launcher('coop', extra('B'))])).every(Boolean);
  },
  // Два лаунчера знакомятся через настоящие реле: нужен интернет, занимает до семи минут.
  pair: async () => {
    fs.rmSync(path.join(__dirname, 'out', 'sync'), { recursive: true, force: true });
    const extra = who => ({ OSY_WHO: who, OSY_PUBLIC: '1', OSY_LIMIT: '420000' });
    return (await Promise.all([launcher('pair', extra('A')), launcher('pair', extra('B'))])).every(Boolean);
  },
};
(async () => {
  const asked = process.argv.slice(2), names = asked.length ? asked : Object.keys(SUITES).filter(name => name !== 'pair' && name !== 'coop'), failed = [];
  for (const name of names) {
    if (!SUITES[name]) { console.log(`Нет такой проверки: ${name}. Есть: ${Object.keys(SUITES).join(', ')}`); process.exit(1); }
    console.log(`\n== ${name}`);
    if (!await SUITES[name]()) failed.push(name);
  }
  console.log(failed.length ? `\nНе прошло: ${failed.join(', ')}` : '\nВсё прошло.');
  process.exit(failed.length ? 1 : 0);
})();