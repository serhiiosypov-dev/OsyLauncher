(() => {
  const api = window.osy;
  const VERSION = 3, MAX_GUESTS = 3, INVITE_TTL = 10 * 60000, CHUNK = 48000, HIGH = 1 << 20;
  const emit = (type, detail = {}) => window.dispatchEvent(new CustomEvent('osy-social', { detail: { type, ...detail } }));
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const KEPT = ['set', 'box', 'gift', 'say', 'hit', 'bosshit', 'care', 'go', 'thing', 'gone', 'want', 'took'], PERSONAL = ['gift', 'want', 'took'], SHOWN = ['pos', 'bomb', 'boom', 'fall', 'shot', 'mark'];
  const FIRST = ['sky', 'mobs', 'boss', 'ouch', 'loot', 'cared', 'trip', 'world', 'credits', 'won'], KINDS = [...KEPT, ...SHOWN, ...FIRST], BRIEF = ['pos', 'mobs', 'boss'];
  const TYPED = { Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Uint8ClampedArray };

  async function iceServers() {
    const stun = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
    try { return [...stun, ...await Promise.race([api.invoke('turn:ice-servers'), wait(5000).then(() => [])])]; } catch { return stun; }
  }

  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromBase64(text) {
    const s = atob(text), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  const pack = value => JSON.stringify(value, (k, v) => ArrayBuffer.isView(v) ? { $t: v.constructor.name, $b: toBase64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) } : v);
  const unpack = text => JSON.parse(text, (k, v) => {
    if (!v || typeof v !== 'object' || typeof v.$t !== 'string') return v;
    const Type = TYPED[v.$t]; if (!Type || typeof v.$b !== 'string') throw new Error('bad array');
    const bytes = fromBase64(v.$b); if (bytes.length % Type.BYTES_PER_ELEMENT) throw new Error('bad array');
    return new Type(bytes.buffer, 0, bytes.length / Type.BYTES_PER_ELEMENT);
  });
  function checkSnapshot(s) {
    const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
    if (!s || s.v !== VERSION || !Array.isArray(s.edits) || s.edits.length > 200000) return false;
    if (s.slice) {
      const v = s.slice, size = v.cols * v.rows;
      if (!int(v.cols, 8, 400) || !int(v.rows, 8, 400) || !int(v.layers, 1, 8) || !int(v.mid, 0, v.cols - 1) || !Number.isFinite(v.feet) || !Number.isFinite(v.deep)) return false;
      if (!ArrayBuffer.isView(v.tiles) || v.tiles.length % 1024 || v.tiles.length > 4096 * 1024 || !Array.isArray(v.names)) return false;
      for (const k of ['front', 'solid', 'frontLight']) if (!ArrayBuffer.isView(v[k]) || v[k].length !== size) return false;
      for (const k of ['back', 'depth']) if (!ArrayBuffer.isView(v[k]) || v[k].length !== size * v.layers) return false;
      if (!ArrayBuffer.isView(v.sky) || v.sky.length !== size) return false;
      const tiles = v.tiles.length / 1024;
      for (let i = 0; i < size; i++) if (v.front[i] < 0 || v.front[i] > tiles) return false;
    } else {
      const l = s.land; if (typeof s.id !== 'string' || s.id.length > 120 || !l || !int(l.seed, 0, 4294967295) || !int(l.oldSeed, 0, 4294967295) || !['over', 'nether', 'end'].includes(l.dim) || typeof l.biome !== 'string' || l.biome.length > 20 || !l.parts || typeof l.parts !== 'object') return false;
      const parts = Object.entries(l.parts); if (parts.length > 20000 || !parts.every(([k, v]) => /^-?\d{1,8}$/.test(k) && typeof v === 'string' && v.length < 400000)) return false;
    }
    return true;
  }
  const cleanSkin = skin => typeof skin === 'string' && /^data:image\/png;base64,[\w+/=]+$/.test(skin) && skin.length < 150000 ? skin : '';
  const cleanName = name => String(name || '').replace(/[\u0000-\u001f]/g, '').slice(0, 24);

  function wire(channel, onMessage, onClose) {
    let parts = [];
    channel.onmessage = e => {
      if (typeof e.data !== 'string' || e.data.length > CHUNK + 64) return;
      if (e.data[0] === '+') { parts.push(e.data.slice(1)); if (parts.length > 400) parts = []; return; }
      let text = e.data;
      if (text[0] === '=') { text = parts.join('') + text.slice(1); parts = []; }
      let msg; try { msg = text.length > 400 * CHUNK ? null : text.includes('"$t"') ? unpack(text) : JSON.parse(text); } catch { return; }
      if (msg && typeof msg === 'object' && typeof msg.k === 'string') onMessage(msg);
    };
    channel.onclose = channel.onerror = () => onClose();
    const put = async text => {
      for (let i = 0; i < text.length; i += CHUNK) {
        while (channel.bufferedAmount > HIGH && channel.readyState === 'open') await wait(30);
        if (channel.readyState !== 'open') return;
        channel.send(text.length <= CHUNK ? text : (i + CHUNK >= text.length ? '=' : '+') + text.slice(i, i + CHUNK));
      }
    };
    let line = null;
    return msg => {
      if (channel.readyState !== 'open') return;
      const busy = !!line || channel.bufferedAmount > HIGH * 4;
      if (busy && BRIEF.includes(msg.k)) return;
      const text = msg.k === 'snap' ? pack(msg) : JSON.stringify(msg);
      if (!busy && text.length <= CHUNK) { channel.send(text); return; }
      const mine = line = (line || Promise.resolve()).then(() => put(text)).catch(() => {}).then(() => { if (line === mine) line = null; });
    };
  }

  function makePeer(client, peerId, sid, servers) {
    const pc = new RTCPeerConnection({ iceServers: servers });
    const peer = { pc, peerId, sid, ice: [], out: [], timer: 0 };
    pc.onicecandidate = e => {
      if (!e.candidate) return;
      peer.out.push(e.candidate.toJSON());
      clearTimeout(peer.timer);
      peer.timer = setTimeout(() => client.signal(peerId, 'coop', { sid, t: 'ice', d: peer.out.splice(0) }), 250);
    };
    return peer;
  }
  async function remote(peer, description) {
    await peer.pc.setRemoteDescription(description);
    for (const c of peer.ice.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
  }
  async function addIce(peer, list) {
    for (const c of (Array.isArray(list) ? list : []).slice(0, 40)) {
      if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(c).catch(() => {}); else peer.ice.push(c);
    }
  }

  const invited = new Map();
  const guests = new Map();
  let hosting = null;
  let seq = 0;

  function host(client, me) {
    if (hosting) hosting.leave();
    const link = {
      role: 'host', handlers: null,
      attach(handlers) { link.handlers = handlers; },
      send(msg, to) { for (const g of guests.values()) if (g.ready && (!to || g.tag === to)) g.send({ ...msg, from: 'h' }); },
      invite(friendId) { invited.set(friendId, Date.now()); return client.signal(friendId, 'coop-invite', { v: VERSION }); },
      count: () => [...guests.values()].filter(g => g.ready).length,
      leave() {
        if (hosting !== link) return;
        hosting = null; invited.clear();
        for (const sid of [...guests.keys()]) dropGuest(sid, { k: 'end' });
      },
      me,
    };
    hosting = link;
    return link;
  }
  function dropGuest(sid, last) {
    const g = guests.get(sid); if (!g) return;
    guests.delete(sid);
    if (last && g.ready) g.send(last);
    setTimeout(() => { try { g.pc.close(); } catch {} }, last ? 400 : 0);
    if (g.ready) {
      hosting?.handlers?.onPeer(g.tag, null);
      for (const o of guests.values()) if (o.ready) o.send({ k: 'leave', from: g.tag });
      emit('coop-left', { id: g.peerId });
    }
  }
  function fromGuest(g, msg) {
    if (!hosting?.handlers) return;
    if (msg.k === 'bye') return dropGuest(g.sid);
    const kept = KEPT.includes(msg.k); if (!kept && !SHOWN.includes(msg.k)) return;
    const now = Date.now(); if (now - (g.since || 0) > 1000) { g.since = now; g.steps = g.shows = g.edits = 0; }
    if (kept) return g.late?.length || ++g.edits > 3000 ? hold(g, msg) : pass(g, msg);
    if (msg.k === 'pos' ? ++g.steps <= 60 : ++g.shows <= 400) pass(g, msg);
  }
  function hold(g, msg) {
    (g.late ||= []).push(msg); if (g.late.length > 200000) return dropGuest(g.sid);
    const next = () => { g.wait = 0; if (guests.get(g.sid) !== g) return; for (const m of g.late.splice(0, 600)) pass(g, m); if (g.late.length) g.wait = setTimeout(next, 200); }; g.wait ||= setTimeout(next, 200);
  }
  function pass(g, msg) {
    if (!hosting?.handlers) return;
    if (PERSONAL.includes(msg.k) && msg.to !== 'h') { for (const o of guests.values()) if (o !== g && o.ready && o.tag === msg.to) o.send({ ...msg, from: g.tag }); return; }
    const ok = hosting.handlers.onMessage(g.tag, msg);
    if (ok === false || PERSONAL.includes(msg.k)) return;
    const out = { ...msg, from: g.tag };
    for (const o of guests.values()) if (o !== g && o.ready) o.send(out);
  }
  async function onOffer(client, peerId, sid, description) {
    const no = m => client.signal(peerId, 'coop', { sid, t: 'no', m });
    if (!hosting) return client.elsewhere?.() ? undefined : no('Друг уже вышел из игры.');
    if (Date.now() - (invited.get(peerId) || 0) > INVITE_TTL) return no('Приглашение устарело. Попросите друга позвать вас ещё раз.');
    for (const [key, g] of guests) if (g.peerId === peerId) dropGuest(key);
    if (guests.size >= MAX_GUESTS) return no('В игре друга уже нет мест.');
    const g = { sid, peerId, tag: `g${++seq}`, ready: false, ice: [], pc: { close() {} } };
    guests.set(sid, g);
    const peer = makePeer(client, peerId, sid, await iceServers());
    if (guests.get(sid) !== g) { peer.pc.close(); return; }
    peer.ice = g.ice; Object.assign(g, { pc: peer.pc, peer });
    peer.pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(peer.pc.connectionState)) dropGuest(sid); };
    peer.pc.ondatachannel = e => {
      if (e.channel.label !== 'coop' || g.send) return;
      g.send = wire(e.channel, msg => {
        if (g.ready) return fromGuest(g, msg);
        if (msg.k !== 'hello' || !hosting?.handlers) return;
        if (msg.v !== VERSION) { g.send({ k: 'no', m: 'У вас с другом разные версии лаунчера. Обновите лаунчер у обоих.' }); return setTimeout(() => dropGuest(sid), 500); }
        g.name = cleanName(msg.name) || 'Гость'; g.skin = cleanSkin(msg.skin); g.slim = !!msg.slim;
        g.send({ k: 'snap', ...hosting.handlers.snapshot() });
        const others = [{ from: 'h', name: hosting.me.name, skin: hosting.me.skin, slim: hosting.me.slim, at: hosting.handlers.where() }];
        for (const o of guests.values()) if (o.ready) others.push({ from: o.tag, name: o.name, skin: o.skin, slim: o.slim, at: o.at });
        g.send({ k: 'peers', list: others });
        g.ready = true;
        for (const o of guests.values()) if (o !== g && o.ready) o.send({ k: 'join', from: g.tag, name: g.name, skin: g.skin, slim: g.slim });
        invited.set(peerId, Infinity);
        hosting.handlers.onPeer(g.tag, { name: g.name, skin: g.skin, slim: g.slim, id: peerId });
        emit('coop-joined', { id: peerId, name: g.name });
      }, () => dropGuest(sid));
    };
    await remote(peer, description);
    await peer.pc.setLocalDescription(await peer.pc.createAnswer());
    await client.signal(peerId, 'coop', { sid, t: 'answer', d: peer.pc.localDescription.toJSON() });
  }

  let visit = null;
  async function join(client, friendId, me) {
    leaveVisit();
    const sid = crypto.randomUUID(), slot = { friendId, sid };
    visit = slot;
    const peer = makePeer(client, friendId, sid, await iceServers());
    slot.peer = peer;
    const channel = peer.pc.createDataChannel('coop', { ordered: true });
    const link = {
      role: 'guest', handlers: null, early: [], friendId,
      attach(handlers) { link.handlers = handlers; for (const m of link.early.splice(0)) deliver(m); },
      send: () => {},
      leave() { if (visit === slot) leaveVisit(); },
    };
    const deliver = msg => {
      if (msg.k === 'join') return link.handlers.onPeer(msg.from, { name: cleanName(msg.name), skin: cleanSkin(msg.skin), slim: !!msg.slim });
      if (msg.k === 'leave') return link.handlers.onPeer(msg.from, null);
      if (msg.k === 'end') { link.over = true; return link.handlers.onEnd('end'); }
      if (msg.k === 'peers') { for (const p of Array.isArray(msg.list) ? msg.list.slice(0, MAX_GUESTS + 1) : []) { link.handlers.onPeer(p.from, { name: cleanName(p.name), skin: cleanSkin(p.skin), slim: !!p.slim, id: p.from === 'h' ? friendId : '' }); if (p.at) link.handlers.onMessage(p.from, { k: 'pos', ...p.at }); } return; }
      if (KINDS.includes(msg.k) && (msg.from === 'h' || !FIRST.includes(msg.k))) link.handlers.onMessage(msg.from, msg);
    };
    const lose = () => { if (visit !== slot) return; const playing = link.handlers && !link.over; link.handlers?.onEnd('lost'); leaveVisit(); if (playing) link.onLost?.(); };
    const result = await new Promise(resolve => {
      let timer = 0; const arm = () => { clearTimeout(timer); timer = setTimeout(() => resolve({ error: 'Друг не отвечает. Проверьте, что он ещё в игре, и попробуйте снова.' }), 30000); }; arm(); channel.addEventListener('message', () => { if (timer) arm(); });
      const finish = value => { clearTimeout(timer); timer = 0; resolve(value); };
      slot.fail = m => finish({ error: m });
      let snap = null;
      const send = wire(channel, msg => {
        if (typeof msg.from !== 'string' || !/^(h|g\d{1,6})$/.test(msg.from)) msg.from = 'h';
        if (msg.k === 'no') return finish({ error: String(msg.m || 'Друг не может принять').slice(0, 160) });
        if (msg.k === 'snap') { if (!checkSnapshot(msg)) return finish({ error: 'Друг прислал повреждённый мир.' }); snap = msg; return; }
        if (!snap) return;
        if (msg.k === 'peers') finish({ snap });
        if (link.handlers) deliver(msg); else if (link.early.length < 20000) link.early.push(msg);
      }, () => { if (visit === slot) { finish({ error: 'Связь с другом прервалась.' }); lose(); } });
      channel.onopen = () => send({ k: 'hello', v: VERSION, name: cleanName(me.name), skin: cleanSkin(me.skin), slim: me.slim ? 1 : 0 });
      link.send = msg => send(msg); slot.send = send; link.drop = () => peer.pc.close();
      let away = 0;
      peer.pc.onconnectionstatechange = () => {
        const now = peer.pc.connectionState; clearTimeout(away);
        if (now === 'failed') { finish({ error: 'Не удалось соединиться напрямую. Попробуйте ещё раз или другую сеть.' }); if (link.handlers) lose(); }
        else if (now === 'disconnected') away = setTimeout(() => { if (link.handlers && peer.pc.connectionState === 'disconnected') lose(); }, 8000);
      };
      peer.pc.createOffer().then(async offer => { await peer.pc.setLocalDescription(offer); await client.signal(friendId, 'coop', { sid, t: 'offer', d: peer.pc.localDescription.toJSON() }); }).catch(error => finish({ error: error.message }));
    });
    if (visit !== slot) throw new Error('Подключение отменено');
    if (result.error) { leaveVisit(); throw new Error(result.error); }
    link.snapshot = result.snap;
    return link;
  }
  function leaveVisit() {
    const slot = visit; if (!slot) return;
    visit = null;
    try { slot.send?.({ k: 'bye' }); } catch {}
    setTimeout(() => { try { slot.peer?.pc.close(); } catch {} }, slot.send ? 300 : 0);
  }

  const lastInvite = {};
  async function onSignal(client, peerId, type, data) {
    if (!client.isFriend(peerId)) return;
    if (type === 'coop-invite') {
      if (Date.now() - (lastInvite[peerId] || 0) < 5000) return;
      lastInvite[peerId] = Date.now();
      return emit('coop-invite', { id: peerId, same: data?.v === VERSION });
    }
    if (type !== 'coop' || !data || !/^[\w-]{8,40}$/.test(String(data.sid))) return;
    try {
      if (data.t === 'offer') return await onOffer(client, peerId, data.sid, data.d);
      const mine = visit?.sid === data.sid && visit.friendId === peerId ? visit : null;
      const g = guests.get(data.sid)?.peerId === peerId ? guests.get(data.sid) : null;
      if (mine) {
        if (data.t === 'ice') await addIce(mine.peer, data.d);
        else if (data.t === 'answer') await remote(mine.peer, data.d);
        else if (data.t === 'no') mine.fail?.(String(data.m || 'Друг не может принять').slice(0, 160));
      } else if (g?.peer && data.t === 'ice') await addIce(g.peer, data.d);
      else if (g && data.t === 'ice') g.ice.push(...(Array.isArray(data.d) ? data.d.slice(0, 40) : []));
    } catch (error) { emit('coop-error', { id: peerId, error: error.message }); }
  }

  window.osyCoop = { host, join, onSignal, hosting: () => hosting, visiting: () => !!visit, VERSION, pack, unpack, checkSnapshot };
})();
