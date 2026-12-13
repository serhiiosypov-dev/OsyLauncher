// Список серверов и проверка, кто на них играет.
const { ipcMain } = require('electron');
const net = require('net');
const dns = require('dns').promises;
const crypto = require('crypto');
const { cfg, save } = require('./core');
const { pub } = require('./profiles');

function parseServerAddress(value) {
  const input = String(value || '').trim();
  let host, rawPort = '25565';
  if (input.startsWith('[')) {
    const match = /^\[([0-9a-f:]+)\](?::(\d+))?$/i.exec(input);
    if (!match || net.isIP(match[1]) !== 6) throw new Error('Адрес должен быть вида домен:порт или [IPv6]:порт');
    [, host, rawPort = '25565'] = match;
  } else {
    const colon = input.lastIndexOf(':');
    if (colon >= 0) {
      if (input.indexOf(':') !== colon) throw new Error('IPv6-адрес укажите в квадратных скобках');
      host = input.slice(0, colon); rawPort = input.slice(colon + 1);
    } else host = input;
  }
  const port = Number(rawPort);
  const validHost = net.isIP(host) !== 0 || (host.length <= 253 && host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)));
  if (!validHost || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Проверьте адрес сервера и порт от 1 до 65535');
  return { host, port };
}
function formatServerAddress(host, port) { return net.isIP(host) === 6 ? `[${host}]:${port}` : `${host}:${port}`; }

function pingMinecraft(host, port) {
  return new Promise((resolve, reject) => {
    const varint = n => { const out = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; out.push(b); } while (n); return Buffer.from(out); };
    const packet = (...parts) => { const body = Buffer.concat(parts); return Buffer.concat([varint(body.length), body]); };
    const started = Date.now(), name = Buffer.from(host);
    const socket = net.createConnection({ host, port, timeout: 5000 });
    let data = Buffer.alloc(0);
    const fail = message => { socket.destroy(); reject(new Error(message)); };
    socket.on('timeout', () => fail('Сервер не отвечает'));
    socket.on('error', () => fail('Сервер не отвечает'));
    socket.on('connect', () => { const ports = Buffer.alloc(2); ports.writeUInt16BE(port); socket.write(Buffer.concat([packet(varint(0), varint(767), varint(name.length), name, ports, varint(1)), packet(varint(0))])); });
    socket.on('data', chunk => {
      data = Buffer.concat([data, chunk]);
      if (data.length > 600000) return fail('Сервер прислал слишком большой ответ');
      let at = 0;
      const read = () => { let value = 0, shift = 0, byte; do { if (at >= data.length) return -1; byte = data[at++]; value |= (byte & 127) << shift; shift += 7; } while (byte & 128 && shift < 35); return value; };
      const size = read();
      if (size < 0 || data.length < at + size) return;
      read(); const length = read();
      socket.destroy();
      try {
        const info = JSON.parse(data.subarray(at, at + length).toString());
        const flat = node => typeof node === 'string' ? node : Array.isArray(node) ? node.map(flat).join('') : node ? (node.text || '') + flat(node.extra || '') : '';
        resolve({ online: true, ping: Date.now() - started, players: Number(info.players?.online) || 0, max: Number(info.players?.max) || 0, version: String(info.version?.name || '').slice(0, 40), motd: flat(info.description).replace(/§./g, '').trim().slice(0, 160), icon: /^data:image\/png;base64,[A-Za-z0-9+/=\s]{1,60000}$/.test(info.favicon || '') ? info.favicon : '' });
      } catch { reject(new Error('Сервер ответил непонятно')); }
    });
  });
}
ipcMain.handle('servers:add', (_, { name, address } = {}) => {
  const { host, port } = parseServerAddress(String(address || '').trim());
  cfg.servers = Array.isArray(cfg.servers) ? cfg.servers : [];
  if (cfg.servers.length >= 40) throw new Error('Можно сохранить не больше 40 серверов');
  cfg.servers.push({ id: crypto.randomBytes(5).toString('hex'), name: String(name || '').trim().slice(0, 40) || host, address: port === 25565 ? host : formatServerAddress(host, port) });
  save(); return pub();
});
ipcMain.handle('servers:remove', (_, id) => { cfg.servers = (cfg.servers || []).filter(x => x.id !== id); save(); return pub(); });
ipcMain.handle('servers:ping', async (_, id) => {
  const server = (cfg.servers || []).find(x => x.id === id);
  if (!server) throw new Error('Сервер не найден');
  let { host, port } = parseServerAddress(server.address);
  if (!/:\d+$/.test(server.address) && !net.isIP(host)) { try { const [srv] = await dns.resolveSrv('_minecraft._tcp.' + host); if (srv) { host = srv.name; port = srv.port; } } catch {} }
  try { return await pingMinecraft(host, port); } catch (error) { return { online: false, error: error.message }; }
});

module.exports = { parseServerAddress, formatServerAddress };
