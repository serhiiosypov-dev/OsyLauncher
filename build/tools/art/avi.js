// AVI без сжатия для элемента SysAnimate32: кадры 24 или 8 бит.
function avi(frames, w, h, fps, bits = 24, palette = null) {
  const row = Math.ceil(w * bits / 8 / 4) * 4, size = row * h, n = frames.length;
  const strf = 40 + (bits === 8 ? 1024 : 0);
  const chunk = (id, body) => { const b = Buffer.alloc(8 + body.length + (body.length & 1)); b.write(id, 0, 'ascii'); b.writeUInt32LE(body.length, 4); body.copy(b, 8); return b; };
  const list = (type, parts) => { const body = Buffer.concat([Buffer.from(type, 'ascii'), ...parts]); return chunk('LIST', body); };
  const avih = Buffer.alloc(56); avih.writeUInt32LE(Math.round(1e6 / fps), 0); avih.writeUInt32LE(size * fps, 4); avih.writeUInt32LE(0x10, 12); avih.writeUInt32LE(n, 16); avih.writeUInt32LE(1, 24); avih.writeUInt32LE(size, 28); avih.writeUInt32LE(w, 32); avih.writeUInt32LE(h, 36);
  const strh = Buffer.alloc(56); strh.write('vids', 0, 'ascii'); strh.write('DIB ', 4, 'ascii'); strh.writeUInt32LE(1, 20); strh.writeUInt32LE(fps, 24); strh.writeUInt32LE(n, 32); strh.writeUInt32LE(size, 36); strh.writeInt32LE(-1, 40); strh.writeInt16LE(w, 52); strh.writeInt16LE(h, 54);
  const bih = Buffer.alloc(strf); bih.writeUInt32LE(40, 0); bih.writeInt32LE(w, 4); bih.writeInt32LE(h, 8); bih.writeUInt16LE(1, 12); bih.writeUInt16LE(bits, 14); bih.writeUInt32LE(size, 20);
  if (bits === 8) { bih.writeUInt32LE(256, 32); for (let i = 0; i < 256; i++) { const c = palette[i] || [0, 0, 0]; bih[40 + i * 4] = c[2]; bih[41 + i * 4] = c[1]; bih[42 + i * 4] = c[0]; } }
  const hdrl = list('hdrl', [chunk('avih', avih), list('strl', [chunk('strh', strh), chunk('strf', bih)])]);
  const chunks = frames.map(f => chunk('00db', f));
  const movi = list('movi', chunks);
  const idx = Buffer.alloc(16 * n); let at = 4;
  chunks.forEach((c, i) => { idx.write('00db', i * 16, 'ascii'); idx.writeUInt32LE(0x10, i * 16 + 4); idx.writeUInt32LE(at, i * 16 + 8); idx.writeUInt32LE(size, i * 16 + 12); at += c.length; });
  const body = Buffer.concat([Buffer.from('AVI ', 'ascii'), hdrl, movi, chunk('idx1', idx)]);
  return chunk('RIFF', body);
}
// RGBA сверху вниз -> строки DIB снизу вверх.
function dib(rgba, w, h, bits = 24, index = null) {
  const row = Math.ceil(w * bits / 8 / 4) * 4, out = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x), d = (h - 1 - y) * row;
    if (bits === 8) out[d + x] = index[s];
    else { out[d + x * 3] = rgba[s * 4 + 2]; out[d + x * 3 + 1] = rgba[s * 4 + 1]; out[d + x * 3 + 2] = rgba[s * 4]; }
  }
  return out;
}
module.exports = { avi, dib };