const http = require('http'), crypto = require('crypto');

const frame = text => { const body = Buffer.from(text), n = body.length, head = n < 126 ? Buffer.from([129, n]) : n < 65536 ? Buffer.from([129, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([129, 127, 0, 0, 0, 0]), Buffer.from([n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255])]); return Buffer.concat([head, body]); };

function listen(socket, tell) {
  let rest = Buffer.alloc(0), parts = [];
  socket.on('data', data => {
    rest = Buffer.concat([rest, data]);
    for (;;) {
      if (rest.length < 6) return;
      const kind = rest[0] & 15, last = rest[0] & 128; let size = rest[1] & 127, at = 2;
      if (size === 126) { size = rest.readUInt16BE(2); at = 4; } else if (size === 127) { if (rest.length < 14) return; size = Number(rest.readBigUInt64BE(2)); at = 10; }
      if (rest.length < at + 4 + size) return;
      const mask = rest.subarray(at, at + 4), body = Buffer.from(rest.subarray(at + 4, at + 4 + size)); for (let i = 0; i < size; i++) body[i] ^= mask[i & 3]; rest = rest.subarray(at + 4 + size);
      if (kind === 8) return socket.end(); if (kind > 2) continue;
      parts.push(body); if (last) { tell(Buffer.concat(parts).toString()); parts = []; }
    }
  });
}

const tagOf = (event, name) => event.tags.find(t => t[0] === name)?.[1];
const fits = (event, f) => (!f.kinds || f.kinds.includes(event.kind)) && (!f.authors || f.authors.includes(event.pubkey)) && (!f.since || event.created_at >= f.since) && Object.entries(f).every(([k, list]) => k[0] !== '#' || event.tags.some(t => t[0] === k[1] && list.includes(t[1])));

function open(port = 0) {
  const kept = new Map(), people = new Set();
  const server = http.createServer((_, answer) => answer.end('ok'));
  server.on('upgrade', (ask, socket) => {
    socket.on('error', () => {}); socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(ask.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    const me = { asks: new Map(), say: x => socket.writable && socket.write(frame(JSON.stringify(x))) }; people.add(me); socket.on('close', () => people.delete(me));
    listen(socket, text => {
      const [type, a, ...filters] = JSON.parse(text);
      if (type === 'REQ') { me.asks.set(a, filters); for (const f of filters) for (const e of [...kept.values()].filter(e => fits(e, f)).slice(-(f.limit || 300))) me.say(['EVENT', a, e]); me.say(['EOSE', a]); }
      if (type === 'CLOSE') me.asks.delete(a);
      if (type === 'EVENT') {
        const key = a.kind >= 30000 ? `${a.kind}:${a.pubkey}:${tagOf(a, 'd')}` : a.id, old = kept.get(key); if (old && old.created_at > a.created_at) return me.say(['OK', a.id, false, 'replaced: have newer event']);
        if (a.kind < 20000 || a.kind >= 30000) kept.set(key, a); me.say(['OK', a.id, true, '']);
        for (const other of people) for (const [name, list] of other.asks) if (list.some(f => fits(a, f))) other.say(['EVENT', name, a]);
      }
    });
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve({ port: server.address().port, close: () => { for (const p of people) people.delete(p); server.closeAllConnections(); server.close(); } })));
}

module.exports = { open };
