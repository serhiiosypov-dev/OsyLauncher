const zlib = require('zlib');

const HEAD = Buffer.from('89504e470d0a1a0a', 'hex');
const chunk = (type, body) => { const all = Buffer.concat([Buffer.from(type), body]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(body.length); sum.writeUInt32BE(zlib.crc32(all)); return Buffer.concat([size, all, sum]); };

function png(width, height, rgba) {
  const head = Buffer.alloc(13), rows = Buffer.alloc((width * 4 + 1) * height);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 6;
  for (let y = 0; y < height; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(rows, y * (width * 4 + 1) + 1);
  return Buffer.concat([HEAD, chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

function unpng(file) {
  let at = 8, head, palette, clear; const parts = [];
  while (at < file.length) {
    const size = file.readUInt32BE(at), type = file.toString('latin1', at + 4, at + 8), body = file.subarray(at + 8, at + 8 + size); at += size + 12;
    if (type === 'IHDR') head = body; else if (type === 'PLTE') palette = body; else if (type === 'tRNS') clear = body; else if (type === 'IDAT') parts.push(body);
  }
  const width = head.readUInt32BE(0), height = head.readUInt32BE(4), depth = head[8], kind = head[9], many = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind], raw = zlib.inflateSync(Buffer.concat(parts));
  const line = Math.ceil(width * many * depth / 8), step = Math.max(1, many * depth >> 3), data = Buffer.alloc(width * height * 4); let last = Buffer.alloc(line);
  for (let y = 0; y < height; y++) {
    const how = raw[y * (line + 1)], row = Buffer.from(raw.subarray(y * (line + 1) + 1, (y + 1) * (line + 1)));
    for (let i = 0; i < line; i++) {
      const a = i >= step ? row[i - step] : 0, b = last[i], c = i >= step ? last[i - step] : 0, p = a + b - c, near = [a, b, c].reduce((x, z) => Math.abs(p - z) < Math.abs(p - x) ? z : x);
      row[i] += [0, a, b, a + b >> 1, near][how];
    }
    for (let x = 0; x < width; x++) {
      const read = n => depth === 8 ? row[x * many + n] : row[x * depth >> 3] >> 8 - depth - (x * depth & 7) & (1 << depth) - 1, v = read(0), to = (y * width + x) * 4;
      const pixel = kind === 3 ? [palette[v * 3], palette[v * 3 + 1], palette[v * 3 + 2], clear?.[v] ?? 255] : kind === 0 ? [v, v, v, 255] : kind === 4 ? [v, v, v, read(1)] : [v, read(1), read(2), kind === 6 ? read(3) : 255];
      data.set(pixel, to);
    }
    last = row;
  }
  return { width, height, data };
}

module.exports = { png, unpng };
