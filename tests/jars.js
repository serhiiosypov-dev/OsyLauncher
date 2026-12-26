const path = require('path'), zlib = require('zlib'), { pack: jar } = require('./zip');
const ICON = (() => {
  const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  const part = (type, body) => { const head = Buffer.alloc(4), all = Buffer.concat([Buffer.from(type), body]), tail = Buffer.alloc(4); head.writeUInt32BE(body.length); tail.writeUInt32BE(crc(all)); return Buffer.concat([head, all, tail]); };
  const size = Buffer.alloc(13); size.writeUInt32BE(16, 0); size.writeUInt32BE(16, 4); size[8] = 8; size[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(16).fill(Buffer.from([90, 180, 80])))]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', size), part('IDAT', zlib.deflateSync(Buffer.concat(Array(16).fill(row)))), part('IEND', Buffer.alloc(0))]);
})();
const SETS = {
  'fabric-api-0.170.1.jar': { 'fabric.mod.json': { schemaVersion: 1, id: 'fabric-api', name: 'Fabric API', version: '0.170.1', description: 'Core API for Fabric mods.', authors: ['FabricMC'], contact: { homepage: 'https://fabricmc.net' }, icon: 'assets/fabric-api/icon.png' }, 'assets/fabric-api/icon.png': ICON },
  'sodium-fabric-0.9.4.jar': { 'fabric.mod.json': '{"schemaVersion":1,"id":"sodium","name":"Sodium","version":"0.9.4","description":"Fast\nrenderer","authors":[{"name":"CaffeineMC"},"jellysquid3"],"contact":{"sources":"https://github.com/CaffeineMC/sodium"},"icon":{"16":"a.png","64":"b.png"},}', 'b.png': ICON },
  'quilted.jar': { 'quilt.mod.json': { schema_version: 1, quilt_loader: { id: 'quilted', version: '2.0', metadata: { name: 'Quilted Thing', description: 'For Quilt', contributors: { Haven: 'Owner' } } } } },
  'create-forge.jar': {
    'META-INF/mods.toml': `modLoader="javafml" # загрузчик
license="MIT"
[[mods]]
modId="create"
version="\${file.jarVersion}"
displayName="Create"
authors="simibubi, Tterrag"
displayURL="https://createmod.net"
description='''
Шестерёнки
и поезда'''
[[dependencies.create]]
modId="flywheel"
mandatory=true
`,
    'META-INF/MANIFEST.MF': 'Manifest-Version: 1.0\r\nImplementation-Version: 6.0\r\n .4\r\n',
  },
  'neo.jar': { 'META-INF/neoforge.mods.toml': '[[mods]]\nmodId = "neo_thing"\nversion = "1.1"\ndisplayName = "Neo Thing"\ndescription = """Line \\"one\\""""\n' },
  'old-1.7.jar': { 'mcmod.info': [{ modid: 'oldmod', name: 'Old Mod', version: '1.7', description: 'From the old days', authorList: ['Notch'] }] },
  'just-library.jar': { 'META-INF/MANIFEST.MF': 'Manifest-Version: 1.0\nFMLModType: GAMELIBRARY\n', 'x.class': 'x' },
  'mystery.jar': { 'readme.txt': 'hi' },
};
async function fill(folder, names = Object.keys(SETS)) { for (const name of names) await jar(path.join(folder, name), SETS[name]); return folder; }
module.exports = { jar, fill, SETS, ICON };
