const fs = require('fs'), path = require('path'), zlib = require('zlib');

const bytes = body => Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'object' ? JSON.stringify(body) : String(body));

async function pack(file, entries) {
  const parts = [], list = []; let at = 0;
  const put = (...all) => { for (const x of all) { parts.push(x); at += x.length; } };
  for (const [name, body] of Object.entries(entries)) {
    const title = Buffer.from(name), raw = bytes(body), small = zlib.deflateRawSync(raw), head = Buffer.alloc(26), from = at;
    head.writeUInt16LE(20, 0); head.writeUInt16LE(0x800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(33, 8); head.writeUInt32LE(zlib.crc32(raw), 10); head.writeUInt32LE(small.length, 14); head.writeUInt32LE(raw.length, 18); head.writeUInt16LE(title.length, 22);
    put(Buffer.from('PK\x03\x04'), head, title, small); list.push([title, head, from]);
  }
  const start = at;
  for (const [title, head, from] of list) { const tail = Buffer.alloc(14); tail.writeUInt32LE(from, 10); put(Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), head, tail, title); }
  const end = Buffer.alloc(18); end.writeUInt16LE(list.length, 4); end.writeUInt16LE(list.length, 6); end.writeUInt32LE(at - start, 8); end.writeUInt32LE(start, 12); put(Buffer.from('PK\x05\x06'), end);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.concat(parts)); return file;
}

function unpack(file) {
  const all = fs.readFileSync(file), end = all.lastIndexOf('PK\x05\x06', all.length, 'latin1'), out = {};
  for (let at = all.readUInt32LE(end + 16), left = all.readUInt16LE(end + 10); left > 0; left--) {
    const how = all.readUInt16LE(at + 10), small = all.readUInt32LE(at + 20), title = all.readUInt16LE(at + 28), more = all.readUInt16LE(at + 30) + all.readUInt16LE(at + 32), from = all.readUInt32LE(at + 42), name = all.toString('utf8', at + 46, at + 46 + title);
    const body = from + 30 + all.readUInt16LE(from + 26) + all.readUInt16LE(from + 28), raw = all.subarray(body, body + small); out[name] = how ? zlib.inflateRawSync(raw) : raw; at += 46 + title + more;
  }
  return out;
}

module.exports = { pack, unpack };