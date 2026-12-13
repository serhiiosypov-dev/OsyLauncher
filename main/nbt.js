// Чтение файлов мира Minecraft: данные NBT и регионы (.mca). Только чтение (запись — в worldedit.js), без Electron.
const fs = require('fs');
const zlib = require('zlib');

function readNbt(buf) {
  let at = 0;
  const text = () => { const n = buf.readUInt16BE(at); at += 2 + n; return buf.toString('utf8', at - n, at); };
  // Большие массивы не разбираем: отдаём кусок файла как есть.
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

// Участок мира 16×16 из файла региона; null, если игра его ещё не создала.
function readChunk(folder, cx, cz) {
  let fd;
  try { fd = fs.openSync(`${folder}/r.${cx >> 5}.${cz >> 5}.mca`, 'r'); } catch { return null; }
  try {
    const head = Buffer.alloc(4), slot = ((cz & 31) * 32 + (cx & 31)) * 4;
    if (fs.readSync(fd, head, 0, 4, slot) < 4) return null;
    const start = head.readUIntBE(0, 3) * 4096, span = head[3] * 4096;
    if (!start || !span) return null;
    const body = Buffer.alloc(span);
    if (fs.readSync(fd, body, 0, span, start) < 5) return null;
    const size = body.readUInt32BE(0), way = body[4] & 127, limit = { maxOutputLength: 64e6 };
    // Очень большой участок игра выносит в отдельный файл.
    const data = body[4] & 128 ? fs.readFileSync(`${folder}/c.${cx}.${cz}.mcc`) : body.subarray(5, 4 + size);
    if (way === 1) return readNbt(zlib.gunzipSync(data, limit));
    if (way === 2) return readNbt(zlib.inflateSync(data, limit));
    return way === 3 ? readNbt(data) : null;
  } catch { return null; } finally { fs.closeSync(fd); }
}

// Число из упакованного массива long: bits бит, начиная с бита bit.
function packed(buf, bit, bits) {
  const word = n => { const at = (n >> 1) * 8 + (n & 1 ? 0 : 4); return at + 4 <= buf.length ? buf.readUInt32BE(at) : 0; };
  const first = Math.floor(bit / 32), shift = bit % 32;
  let out = word(first) >>> shift;
  if (shift + bits > 32) out |= word(first + 1) << (32 - shift);
  return (out & ((1 << bits) - 1)) >>> 0;
}

module.exports = { readNbt, readNbtFile, readChunk, packed };
