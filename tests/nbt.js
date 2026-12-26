const fs = require('fs'), zlib = require('zlib');

function readNbt(buf) {
  let at = 0;
  const text = () => { const n = buf.readUInt16BE(at); at += 2 + n; return buf.toString('utf8', at - n, at); };
  const chunk = size => { const n = buf.readInt32BE(at); at += 4; if (n < 0 || at + n * size > buf.length) throw new Error('NBT'); const out = buf.subarray(at, at + n * size); at += n * size; return out; };
  const value = (type, depth) => {
    if (depth > 64) throw new Error('NBT');
    switch (type) {
      case 1: return buf.readInt8(at++);
      case 2: at += 2; return buf.readInt16BE(at - 2);
      case 3: at += 4; return buf.readInt32BE(at - 4);
      case 4: at += 8; return Number(buf.readBigInt64BE(at - 8));
      case 5: at += 4; return buf.readFloatBE(at - 4);
      case 6: at += 8; return buf.readDoubleBE(at - 8);
      case 7: return chunk(1);
      case 8: return text();
      case 9: {
        const kind = buf[at++], n = buf.readInt32BE(at), out = []; at += 4;
        if (kind) for (let i = 0; i < n; i++) out.push(value(kind, depth + 1));
        return out;
      }
      case 10: {
        const out = Object.create(null);
        for (;;) {
          const kind = buf[at++];
          if (!kind) return out;
          const name = text(); out[name] = value(kind, depth + 1);
        }
      }
      case 11: return chunk(4);
      case 12: return chunk(8);
      default: throw new Error('NBT');
    }
  };
  if (buf[at++] !== 10) throw new Error('NBT');
  text();
  return value(10, 0);
}
function readNbtFile(file) {
  const raw = fs.readFileSync(file);
  return readNbt(raw[0] === 0x1f && raw[1] === 0x8b ? zlib.gunzipSync(raw, { maxOutputLength: 64e6 }) : raw);
}

module.exports = { readNbt, readNbtFile };
