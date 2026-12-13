const test = require('node:test'), assert = require('node:assert');
const { readPack, safePath } = require('../../main/pack');

const file = (more = {}) => ({ path: 'mods/a.jar', hashes: { sha1: 'a'.repeat(40) }, downloads: ['https://cdn.modrinth.com/data/x/a.jar'], fileSize: 5, ...more });
const pack = (more = {}) => ({ formatVersion: 1, game: 'minecraft', name: 'Сборка', files: [file()], dependencies: { minecraft: '1.21.1', 'fabric-loader': '0.16.0' }, ...more });

test('обычная сборка', () => {
  const p = readPack(pack());
  assert.deepEqual([p.name, p.mc, p.loader, p.loaderVersion, p.files.length], ['Сборка', '1.21.1', 'fabric', '0.16.0', 1]);
});
test('без загрузчика — обычная игра', () => assert.equal(readPack(pack({ dependencies: { minecraft: '1.21' } })).loader, 'vanilla'));
test('серверные файлы пропускаются', () => assert.equal(readPack(pack({ files: [file(), file({ env: { client: 'unsupported' } })] })).files.length, 1));
for (const bad of ['../x', 'mods/../../x', 'C:/x', '/x', 'mods\\..\\..\\x', 'mods/con.jar', 'mods//x', 'mods/x:y', 'mods/x.']) test(`опасный путь ${bad}`, () => { assert.throws(() => safePath(bad)); assert.throws(() => readPack(pack({ files: [file({ path: bad })] }))); });
for (const link of ['http://cdn.modrinth.com/a', 'https://evil.example/a', 'https://cdn.modrinth.com.evil.example/a', 'file:///c:/x']) test(`чужая ссылка ${link}`, () => assert.throws(() => readPack(pack({ files: [file({ downloads: [link] })] }))));
test('без контрольной суммы нельзя', () => assert.throws(() => readPack(pack({ files: [file({ hashes: {} })] }))));
test('не сборка', () => { for (const x of [null, {}, pack({ game: 'x' }), pack({ dependencies: { minecraft: '../..' } }), pack({ dependencies: { minecraft: '1.21', forge: '1/../2' } })]) assert.throws(() => readPack(x)); });