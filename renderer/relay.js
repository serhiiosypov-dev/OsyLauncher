(() => {
  const api = window.osy, secp = window.osySecp;
  const RELAYS = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://offchain.pub'];
  const KIND = { state: 30078, chat: 1078, live: 20078 };
  const APP = 'osylauncher';
  const BEAT = 70000, OFFLINE_AFTER = 175000;
  const CHAT_MAX = 1000;
  const BURST = 14, WINDOW = 10000, MUTE = 10 * 60000;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const toHex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  const fromHex = hex => Uint8Array.from(hex.match(/../g), h => parseInt(h, 16));
  const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
  const fromB64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const sha256 = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const isKey = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
  const emit = (type, detail = {}) => window.dispatchEvent(new CustomEvent('osy-social', { detail: { type, ...detail } }));

  const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ0'.replace('0', '').padEnd(32, '1');
  async function codeOf(pk) {
    const bytes = await sha256(fromHex(pk));
    let bits = 0, value = 0, out = '';
    for (const byte of bytes) { value = value << 8 | byte; bits += 8; while (bits >= 5 && out.length < 16) { out += ALPHABET[value >>> (bits - 5) & 31]; bits -= 5; } value &= (1 << bits) - 1; }
    return out;
  }
  const normalCode = text => String(text || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const prettyCode = code => code.replace(/(.{4})(?=.)/g, '$1-');

  const client = {
    kind: 'relay', connected: false, connecting: null, userId: '', profile: null, gamePresence: { playing: false },
    sockets: new Map(), muted: new Map(), sent: [], seen: new Set(), keys: new Map(), live: new Map(), store: null, requests: new Map(), closed: true,
    incoming: new Map(),
    dev: '', other: null, CHAT_MAX,
    skew: 0, clockAt: -1e9, wall: NaN,
    now() { return Date.now() + this.skew; },
    async _clock(force = false) {
      const tick = performance.now(); if (!force && tick - this.clockAt < (this.wall ? 3600000 : 600000)) return; this.clockAt = tick;
      const real = await api.invoke('clock:now').catch(() => 0); if (!real) return;
      const was = this.skew, skew = real - Date.now(); this.wall = Date.now() - performance.now(); this.skew = Math.abs(skew) < 3000 ? 0 : skew;
      if (Math.abs(this.skew - was) < 20000) return;
      for (const link of this.sockets.values()) if (link.ws?.readyState === 1) this._listen(link.ws);
      if (this.connected) this._trackPresence('hello');
    },

    get status() { return { connected: this.connected, userId: this.userId, profile: this.profile }; },

    async connect({ username } = {}) {
      username = String(username || '').trim().slice(0, 24) || 'Player';
      if (this.profile) this.profile.username = username;
      if (this.connected) return this.status;
      if (this.connecting) return this.connecting;
      this.connecting = this._connect(username);
      try { return await this.connecting; } finally { this.connecting = null; }
    },

    async _connect(username) {
      if (!secp) throw new Error('Не загрузился модуль шифрования. Переустановите лаунчер.');
      if (!this.sk) {
        const { slot, secure } = await this._slot();
        let saved = secure ? await api.invoke('social:session:get', slot) : localStorage.getItem(slot);
        if (!isKey(saved)) { saved = toHex(secp.random()); await this._keepKey(saved); }
        this.sk = fromHex(saved);
        this.userId = toHex(secp.pub(this.sk));
        this.storeKey = `osy-relay-${this.userId.slice(0, 16)}`;
        try { this.store = JSON.parse(localStorage.getItem(this.storeKey)) || {}; } catch { this.store = {}; }
        this.store.links ||= {}; this.store.chats ||= {};
        this.dev = localStorage.getItem('osy-device') || ''; if (!/^[0-9a-f]{16}$/.test(this.dev)) { this.dev = toHex(crypto.getRandomValues(new Uint8Array(8))); try { localStorage.setItem('osy-device', this.dev); } catch {} }
      }
      const code = await codeOf(this.userId);
      this.profile = { username, friend_code: prettyCode(code), code };
      this.closed = false;
      for (const url of RELAYS) this._open(url);
      await new Promise((resolve, reject) => {
        const started = Date.now();
        const timer = setInterval(() => {
          if ([...this.sockets.values()].some(s => s.ready)) { clearInterval(timer); resolve(); }
          else if (Date.now() - started > 15000) { clearInterval(timer); reject(new Error('Нет связи с серверами друзей. Проверьте интернет: список появится сам, как только связь вернётся.')); }
        }, 100);
      });
      return this.status;
    },

    async _slot() { return { slot: `osy-social-${toHex(await sha256(enc.encode('osy-relay-identity'))).slice(0, 24)}`, secure: (await api.invoke('state')).tokenProtection }; },
    async _keepKey(value) { const { slot, secure } = await this._slot(); if (secure) await api.invoke('social:session:set', { key: slot, value }); else localStorage.setItem(slot, value); },

    async _fileKey(password, salt) {
      const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    },
    async exportFriends(password) {
      if (!this.sk) throw new Error('Нет связи с серверами друзей. Проверьте интернет.');
      const links = Object.fromEntries(Object.entries(this.store.links).map(([id, l]) => [id, { mine: l.mine, theirs: l.theirs, nick: l.nick, code: l.code, blocked: l.blocked }]));
      const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), text = JSON.stringify({ sk: toHex(this.sk), links, chats: this.store.chats, chatSeen: this.store.chatSeen });
      const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this._fileKey(password, salt), enc.encode(text)));
      return JSON.stringify({ format: 'osy-friends', v: 1, salt: toB64(salt), iv: toB64(iv), data: toB64(data) });
    },
    async importFriends(text, password) {
      let file; try { file = JSON.parse(text); } catch {} if (file?.format !== 'osy-friends' || file.v !== 1) throw new Error('Это не файл с друзьями OsyLauncher.');
      let got; try { got = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(file.iv) }, await this._fileKey(password, fromB64(file.salt)), fromB64(file.data)))); } catch { throw new Error('Пароль не подошёл, или файл повреждён.'); }
      if (!isKey(got?.sk)) throw new Error('Пароль не подошёл, или файл повреждён.');
      const links = Object.fromEntries(Object.entries(got.links || {}).filter(([id, l]) => isKey(id) && l && typeof l === 'object')), chats = Object.fromEntries(Object.entries(got.chats || {}).filter(([id, list]) => isKey(id) && Array.isArray(list)));
      await this._keepKey(got.sk);
      localStorage.setItem(`osy-relay-${toHex(secp.pub(fromHex(got.sk))).slice(0, 16)}`, JSON.stringify({ links, chats, chatSeen: Number(got.chatSeen) || 0 }));
      return Object.values(links).filter(l => this._kind(l) === 'friend').length;
    },

    _open(url, wait = 3000) {
      if (this.closed) return;
      const link = { url, ws: null, ready: false, acks: new Map() };
      let ws;
      try { ws = new WebSocket(url); } catch { return; }
      link.ws = ws; this.sockets.set(url, link);
      ws.onopen = () => {
        link.openedAt = Date.now(); this._listen(ws);
      };
      ws.onmessage = event => { try { this._frame(link, JSON.parse(event.data)); } catch {} };
      ws.onclose = () => {
        link.ready = false;
        if (this.sockets.get(url) === link) this.sockets.delete(url);
        for (const done of link.acks.values()) done(false);
        this._checkOnline();
        if (!this.closed) setTimeout(() => this._open(url, Math.min(60000, wait * 1.7)), link.openedAt && Date.now() - link.openedAt > 60000 ? 3000 : wait);
      };
    },

    _listen(ws) {
      const since = Math.floor(this.now() / 1000), lastChat = Math.max(0, Math.min(this.store.chatSeen || since - 7 * 86400, since) - 3600);
      ws.send(JSON.stringify(['REQ', 'in', { kinds: [KIND.state], '#p': [this.userId], limit: 300 }, { kinds: [KIND.chat], '#p': [this.userId], since: lastChat, limit: 300 }, { kinds: [KIND.live], '#p': [this.userId], since: since - 60 },
        { kinds: [KIND.state], authors: [this.userId], limit: 300 }, { kinds: [KIND.chat], authors: [this.userId], since: lastChat, limit: 300 }, { kinds: [KIND.live], authors: [this.userId], since: since - 60 }]));
    },

    _frame(link, [type, a, b, c]) {
      if (type === 'EVENT' && b) {
        const request = this.requests.get(a);
        if (request) return request.onEvent(b);
        return void this._event(b).catch(() => {});
      }
      if (type === 'EOSE') {
        if (a === 'in') { if (!link.ready) { link.ready = true; this._ready(); } }
        else this.requests.get(a)?.onEnd(link);
      }
      if (type === 'CLOSED') { if (a === 'in') link.ws.close(); else this.requests.get(a)?.onEnd(link); }
      if (type === 'OK') { if (b === false && /rate|banned|too (many|much|fast)|slow down/i.test(String(c))) this.muted.set(link.url, Date.now() + MUTE); link.acks.get(a)?.(b === true); link.acks.delete(a); }
    },

    _checkOnline() {
      const online = [...this.sockets.values()].some(s => s.ready);
      if (online === this.connected) return;
      this.connected = online;
      emit('status', { status: this.status });
      if (!online) for (const id of this.live.keys()) this._setLive(id, null);
    },

    _ready() {
      const first = !this.connected;
      this._checkOnline();
      if (!first) return;
      if (performance.now() - this.clockAt > 60000) this._clock(true);
      if (Date.now() - (this.store.announced || 0) > 20 * 3600000) this._announce().then(() => { this.store.announced = Date.now(); this._save(); }).catch(() => {});
      for (const [id, link] of Object.entries(this.store.links)) if (link.dirty) this._publishLink(id).catch(() => {}); else this._introduce(id);
      this._trackPresence('hello');
      clearInterval(this.beat);
      this.beat = setInterval(() => this._beat(), BEAT);
      setTimeout(() => emit('list', { list: this._items() }), 700);
    },

    _beat() {
      this._clock(Math.abs(Date.now() - performance.now() - this.wall) > 5000);
      this._sendPresence('presence');
      for (const [id, info] of this.live) if (Date.now() - info.at > OFFLINE_AFTER) this._setLive(id, null);
    },

    async _event(event) {
      if (!event || !isKey(event.id) || !isKey(event.pubkey) || this.seen.has(event.id)) return;
      this.seen.add(event.id);
      if (this.seen.size > 4000) this.seen = new Set([...this.seen].slice(-2000));
      if (typeof event.content !== 'string' || event.content.length > 200000) return;
      if (event.pubkey === this.userId) return this._mine(event);
      let data;
      try { data = await this._decrypt(event.pubkey, event.kind, event.content); } catch { return; }
      if (!data || typeof data !== 'object') return;
      if (event.kind === KIND.state) this._onLink(event.pubkey, data);
      else if (event.kind === KIND.chat) this._onChat(event.pubkey, event.id, data);
      else if (event.kind === KIND.live) this._onLive(event.pubkey, data);
    },

    async _mine(event) {
      if (event.kind === KIND.state && event.created_at > 0) this.stateAt = Math.max(this.stateAt || 0, Math.min(event.created_at, Math.floor(this.now() / 1000) + 600));
      const tag = name => (Array.isArray(event.tags) ? event.tags : []).find(t => t?.[0] === name)?.[1], peer = tag('p'); if (!isKey(peer) || peer === this.userId) return;
      let data; try { data = await this._decrypt(peer, event.kind, event.content, true); } catch { return; } if (!data || typeof data !== 'object') return;
      if (event.kind === KIND.chat) {
        const text = String(data.text || '').trim().slice(0, 1000); if (!text || !this.isFriend(peer)) return;
        const message = { id: event.id, senderId: this.userId, me: true, text, ts: Math.min(this.now(), Number(data.ts) || this.now()) }; if (this._remember(peer, message)) emit('message-mine', { id: peer, message });
      } else if (event.kind === KIND.state) {
        if (!String(tag('d') || '').startsWith(`${APP}/link/`)) return;
        const s = data.s ? 1 : 0, n = Math.max(0, Math.min(1e9, Number(data.n) || 0)), known = this.store.links[peer]; if (known?.blocked || !(n > (known?.mine?.n || 0)) || !known && !s) return;
        const link = this.store.links[peer] ||= {}, before = this._kind(link); link.mine = { s, n }; link.dirty = false; if (!s) { delete link.card; delete this.store.chats[peer]; this._setLive(peer, null); }
        this._save(); if (before !== 'friend' && this._kind(link) === 'friend') this._sendLive(peer, 'hello'); this._refresh();
      } else if (event.kind === KIND.live) {
        if (typeof data.dev !== 'string' || !data.dev || data.dev === this.dev || !['hello', 'presence', 'bye'].includes(data.type)) return;
        const leaving = data.type === 'bye', playing = data.data?.playing === true; this.other = leaving ? null : { at: Date.now(), playing };
        if (this.connected && this.isFriend(peer) && (leaving || !playing && this.gamePresence?.playing)) this._sendLive(peer, 'presence', this._presence());
      }
    },
    elsewhere() { return !!this.other && Date.now() - this.other.at < OFFLINE_AFTER; },

    _writable() { return [...this.sockets.values()].filter(s => s.ws.readyState === 1 && (this.muted.get(s.url) || 0) < Date.now()); },
    async _pace() {
      for (;;) {
        const now = Date.now();
        this.sent = this.sent.filter(at => now - at < WINDOW);
        if (this.sent.length < BURST) { this.sent.push(now); return; }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    },

    async _publish(kind, tags, content, { confirm = true } = {}) {
      await this._pace();
      const created_at = kind === KIND.state ? this.stateAt = Math.max((this.stateAt || 0) + 1, Math.floor(this.now() / 1000)) : Math.floor(this.now() / 1000);
      const id = await sha256(enc.encode(JSON.stringify([0, this.userId, created_at, kind, tags, content])));
      const event = { id: toHex(id), pubkey: this.userId, created_at, kind, tags, content, sig: toHex(secp.sign(id, this.sk)) };
      this.seen.add(event.id);
      const open = this._writable();
      const frame = JSON.stringify(['EVENT', event]);
      if (!confirm) { for (const s of open.slice(0, 3)) s.ws.send(frame); return event; }
      if (!open.length) throw new Error('Нет связи с серверами друзей.');
      const ok = await new Promise(resolve => {
        let left = open.length;
        const timer = setTimeout(() => resolve(false), 9000);
        for (const s of open) {
          s.acks.set(event.id, good => { left--; if (good || !left) { clearTimeout(timer); resolve(good); } });
          s.ws.send(frame);
        }
      });
      if (!ok) throw new Error('Серверы друзей не приняли запись. Повторите через минуту.');
      return event;
    },

    async _query(filter, timeout = 7000) {
      const name = `q${Math.random().toString(36).slice(2, 9)}`, open = [...this.sockets.values()].filter(s => s.ws.readyState === 1), found = [];
      if (!open.length) throw new Error('Нет связи с серверами друзей.');
      await new Promise(resolve => {
        const pending = new Set(open);
        let settle;
        const timer = setTimeout(resolve, timeout);
        this.requests.set(name, {
          onEvent: event => found.push(event),
          onEnd: link => { pending.delete(link); if (!pending.size) { clearTimeout(timer); resolve(); } else if (found.length && !settle) settle = setTimeout(resolve, 600); },
        });
        for (const s of open) s.ws.send(JSON.stringify(['REQ', name, filter]));
      });
      this.requests.delete(name);
      for (const s of open) if (s.ws.readyState === 1) s.ws.send(JSON.stringify(['CLOSE', name]));
      return found;
    },

    async _key(peer) {
      if (!this.keys.has(peer)) {
        const shared = secp.shared(this.sk, peer);
        const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
        this.keys.set(peer, await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('osylauncher-v1'), info: new Uint8Array() }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));
      }
      return this.keys.get(peer);
    },
    async _encrypt(peer, kind, data) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`${this.userId}:${peer}:${kind}`) }, await this._key(peer), enc.encode(JSON.stringify(data))));
      const out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12);
      return toB64(out);
    },
    async _decrypt(peer, kind, content, mine = false) {
      const bytes = fromB64(content);
      const body = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: enc.encode(mine ? `${this.userId}:${peer}:${kind}` : `${peer}:${this.userId}:${kind}`) }, await this._key(peer), bytes.subarray(12));
      return JSON.parse(dec.decode(body));
    },

    _announce() { return this._publish(KIND.state, [['d', `${APP}/id/${this.profile.code}`]], ''); },
    _save() { try { localStorage.setItem(this.storeKey, JSON.stringify(this.store)); } catch {} },
    _kind(link) {
      if (link?.blocked) return '';
      const mine = link?.mine, theirs = link?.theirs;
      if (mine?.s && theirs?.s) return 'friend';
      if (mine?.s) return theirs && theirs.n > mine.n ? '' : 'outgoing';
      if (theirs?.s) return mine && mine.n >= theirs.n ? '' : 'incoming';
      return '';
    },
    isFriend(id) { return this._kind(this.store?.links[id]) === 'friend'; },
    async _publishLink(id) {
      const link = this.store.links[id];
      link.dirty = true; this._save();
      const tag = toHex(await sha256(enc.encode(this.userId + id))).slice(0, 24);
      const print = JSON.stringify({ s: link.mine.s, n: link.mine.n, card: link.mine.s ? this._card() : null }), { body, art } = this._fit(JSON.parse(print));
      await this._publish(KIND.state, [['d', `${APP}/link/${tag}`], ['p', id]], await this._encrypt(id, KIND.state, body));
      link.print = toHex(await sha256(enc.encode(print))).slice(0, 16); link.dirty = false; this._save();
      const artPrint = art ? toHex(await sha256(enc.encode(art))).slice(0, 16) : ''; if (link.artPrint === artPrint || !link.mine.s) return;
      try { await this._publish(KIND.state, [['d', `${APP}/art/${tag}`], ['p', id]], await this._encrypt(id, KIND.state, { s: 0, n: 0, art: art || '' })); link.artPrint = artPrint; this._save(); } catch {}
    },
    _fit(body) {
      const c = body.card, big = () => enc.encode(JSON.stringify(body)).length > 42000; if (!c) return { body, art: '' };
      const art = c.bannerImg || ''; if (art) c.bannerImg = '';
      if (big() && c.ach?.s) for (const a of c.ach.s) a.i = ''; if (big()) c.avatar = ''; if (big() && c.look) c.look = null; return { body, art };
    },
    _decide(id, yes) {
      const link = this.store.links[id] ||= {};
      link.mine = { s: yes ? 1 : 0, n: Math.max(link.mine?.n || 0, link.theirs?.n || 0) + 1 };
      return this._publishLink(id);
    },
    async _introduce(id) {
      const link = this.store?.links[id]; if (!link || !this.connected || this._kind(link) !== 'incoming') return;
      const c = window.osyProfileCard?.() || {}, card = { nick: this.profile.username, mc: c.mc || '', skin: c.skin || '', slim: !!c.slim };
      const body = { s: 0, n: link.mine?.n || 0, card }, told = toHex(await sha256(enc.encode(JSON.stringify(body)))).slice(0, 16); if (link.told === told) return;
      const tag = toHex(await sha256(enc.encode(this.userId + id))).slice(0, 24);
      try { await this._publish(KIND.state, [['d', `${APP}/link/${tag}`], ['p', id]], await this._encrypt(id, KIND.state, body)); link.told = told; this._save(); } catch {}
    },
    _card() {
      const card = window.osyProfileCard?.() || {};
      return { ...card, nick: this.profile.username };
    },
    refreshCard() {
      clearTimeout(this.cardTimer);
      this.cardTimer = setTimeout(async () => {
        let failed = false;
        for (const [id, link] of Object.entries(this.store?.links || {})) {
          if (!link.mine?.s || !this.connected) continue;
          const print = toHex(await sha256(enc.encode(JSON.stringify({ s: link.mine.s, n: link.mine.n, card: this._card() })))).slice(0, 16);
          if (print !== link.print) await this._publishLink(id).catch(() => { failed = true; });
        }
        if (failed) setTimeout(() => this.refreshCard(), 30000);
      }, 8000);
    },
    _onLink(id, data) {
      const s = data.s ? 1 : 0, n = Math.max(0, Math.min(1e9, Number(data.n) || 0));
      const known = this.store.links[id]; if (known?.blocked) return;
      if (data.art !== undefined) { if (known) { known.art = typeof data.art === 'string' && window.osyCleanCard ? window.osyCleanCard({ bannerImg: data.art }).bannerImg : ''; this._save(); this._refresh(); } return; }
      if (!known && (!s || Object.values(this.store.links).filter(l => this._kind(l) === 'incoming').length >= 50)) return;
      const link = this.store.links[id] ||= {};
      if (link.theirs && n < link.theirs.n) return;
      const before = this._kind(link);
      link.theirs = { s, n };
      if (data.card && typeof data.card === 'object' && String(data.card.nick || '').trim()) link.nick = String(data.card.nick).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 24);
      const lookNow = link.card && { skin: link.card.skin, slim: link.card.slim, look: link.card.look, lookAt: link.card.lookAt || 0 };
      if (data.card && typeof data.card === 'object') link.card = window.osyCleanCard ? window.osyCleanCard(data.card) : { nick: String(data.card.nick || 'Player').slice(0, 24) };
      if (lookNow && link.card && lookNow.lookAt > (link.card.lookAt || 0)) Object.assign(link.card, lookNow);
      if (link.mine?.s && !s && n > link.mine.n) link.mine = { s: 0, n };
      const after = this._kind(link);
      if (!after) { delete link.card; this._setLive(id, null); }
      if (before !== 'friend' && after === 'friend') this._sendLive(id, 'hello');
      if (after === 'incoming') setTimeout(() => this._introduce(id), 400);
      this._save();
      this._refresh();
    },
    _refresh() { clearTimeout(this.refreshTimer); this.refreshTimer = setTimeout(() => emit('list', { list: this._items() }), 60); },
    _items() {
      return Object.entries(this.store?.links || {}).map(([id, link]) => {
        const kind = this._kind(link); if (!kind) return null;
        const live = kind === 'friend' ? this.live.get(id) : null, info = live?.info || {};
        return { kind, id, requestId: id, nick: link.nick || link.card?.nick || link.code || id.slice(0, 8), named: !!(link.nick || link.card?.nick), code: link.code || '', card: link.card ? { ...link.card, bannerImg: link.card.bannerImg || link.art || '' } : null, online: !!live, playing: !!info.playing, gameProfile: info.profile || '', game: info.game || '', since: info.since || 0, worldAvailable: !!info.worldAvailable, pack: info.pack || null };
      }).filter(Boolean);
    },
    async list() {
      this._require();
      for (const [id, link] of Object.entries(this.store.links)) if (!link.code && this._kind(link)) link.code = prettyCode(await codeOf(id));
      return this._items();
    },
    async sendRequest(text) {
      this._require();
      const code = normalCode(text);
      if (/^[A-F0-9]{10}$/.test(code)) throw new Error('Это код из прежней версии. Попросите друга обновить лаунчер и прислать новый код.');
      if (code.length !== 16) throw new Error('В коде друга 16 знаков, например 7KQ2-M9XA-4TRD-HW6P.');
      if (code === this.profile.code) throw new Error('Это ваш собственный код. Отправьте его другу.');
      let id = '';
      for (const event of await this._query({ kinds: [KIND.state], '#d': [`${APP}/id/${code}`], limit: 20 })) {
        if (isKey(event.pubkey) && await codeOf(event.pubkey) === code) { id = event.pubkey; break; }
      }
      if (!id) throw new Error('Код не найден. Проверьте знаки и попросите друга один раз открыть лаунчер с интернетом.');
      const barred = this.store.links[id]; if (barred?.blocked) { delete barred.blocked; delete barred.theirs; }
      const before = this._kind(this.store.links[id]);
      if (before === 'friend') return { result: 'already_friends', list: await this.list() };
      (this.store.links[id] ||= {}).code = prettyCode(code);
      await this._decide(id, true);
      if (before === 'incoming') this._sendLive(id, 'hello');
      const list = await this.list(); emit('list', { list });
      return { result: before === 'incoming' ? 'accepted' : 'sent', list };
    },
    async respond(id, accept) {
      this._require();
      if (this._kind(this.store.links[id]) !== 'incoming') throw new Error('Заявка уже недействительна.');
      await this._decide(id, accept);
      if (accept) this._sendLive(id, 'hello');
      const list = await this.list(); emit('list', { list }); return list;
    },
    async remove(item) {
      this._require();
      await this._decide(item.id, false);
      this._setLive(item.id, null); delete this.store.links[item.id].card; delete this.store.chats[item.id]; this._save();
      const list = await this.list(); emit('list', { list }); return list;
    },

    async block(id) {
      this._require(); if (!isKey(id)) return this.list();
      await this._decide(id, false).catch(() => {}); const link = this.store.links[id]; link.blocked = 1; delete link.card; delete this.store.chats[id]; this._setLive(id, null); this._save();
      const list = await this.list(); emit('list', { list }); return list;
    },
    async unblock(id) { const link = this.store?.links[id]; if (link) { delete link.blocked; delete link.theirs; this._save(); } const list = this._items(); emit('list', { list }); return list; },
    blocked() { return Object.entries(this.store?.links || {}).filter(([, l]) => l.blocked).map(([id, l]) => ({ id, nick: l.nick || l.code || id.slice(0, 8), code: l.nick && l.code || '' })); },

    _sendLive(id, type, data = {}) {
      return this._encrypt(id, KIND.live, { type, data, dev: this.dev }).then(content => this._publish(KIND.live, [['p', id]], content, { confirm: false })).catch(() => {});
    },
    _presence() {
      const g = this.gamePresence || {};
      return { playing: !!g.playing, profile: String(g.profile || '').slice(0, 48), game: String(g.game || '').slice(0, 24), since: Number(g.since) || 0, worldAvailable: !!g.worldAvailable, pack: g.pack || null };
    },
    _trackPresence(type = 'presence') {
      clearTimeout(this.presenceTimer);
      if (type !== 'presence') return this._sendPresence(type);
      this.presenceTimer = setTimeout(() => { const now = JSON.stringify(this._presence()); if (now !== this.lastPresence) this._sendPresence(type); }, 500);
    },
    _sendPresence(type) {
      if (!this.connected) return;
      if (type === 'presence' && this.elsewhere() && this.other.playing && !this.gamePresence?.playing) return;
      this.lastPresence = JSON.stringify(this._presence());
      for (const id of Object.keys(this.store.links)) if (this.isFriend(id)) this._sendLive(id, type, this._presence());
    },
    _setLive(id, info) {
      if (info) this.live.set(id, { info, at: Date.now() }); else if (!this.live.delete(id)) return;
      emit('presence', { id, online: !!info, playing: !!info?.playing, profile: info?.profile || '', game: info?.game || '', since: info?.since || 0, worldAvailable: !!info?.worldAvailable, pack: info?.pack || null });
    },
    _onLive(id, { type, data }) {
      if (!this.isFriend(id)) return;
      if (type === 'hello' || type === 'presence') {
        const info = { playing: data?.playing === true, profile: String(data?.profile || '').slice(0, 48), game: String(data?.game || '').slice(0, 24), since: Number(data?.since) || 0, worldAvailable: data?.worldAvailable === true, pack: data?.pack && typeof data.pack === 'object' ? data.pack : null };
        this._setLive(id, info);
        if (type === 'hello') { this._sendLive(id, 'presence', this._presence()); this._sendLook([id]); }
      } else if (type === 'look') this._onLook(id, data);
      else if (type === 'bye') this._setLive(id, null);
      else window.osyWorld?.onSignal(this, id, type, data);
    },
    signal(id, type, data) { return this._sendLive(id, type, data); },

    _look() { const c = window.osyProfileCard?.(); return c && { skin: c.skin, slim: c.slim, look: c.look || null, at: c.lookAt || 0, mc: c.mc }; },
    _sendLook(ids) { const look = this.connected && this._look(); if (look) for (const id of ids) if (this.isFriend(id) && this.live.has(id)) this._sendLive(id, 'look', look); },
    shareLook() {
      const look = this._look(), now = JSON.stringify(look); if (!look || now === this.lookSent) return; this.lookSent = now;
      clearTimeout(this.lookTimer); this.lookTimer = setTimeout(() => { this.lookLast = Date.now(); this._sendLook([...this.live.keys()]); }, Math.max(0, 1500 - (Date.now() - (this.lookLast || 0))));
    },
    _onLook(id, data) {
      const link = this.store.links[id]; if (!link || !data || typeof data !== 'object' || !window.osyCleanCard) return;
      const c = window.osyCleanCard({ skin: data.skin, slim: data.slim, look: data.look, lookAt: data.at, mc: data.mc }); if (link.card?.lookAt && c.lookAt < link.card.lookAt) return;
      link.card ||= { ...c, nick: link.nick || '' }; Object.assign(link.card, { skin: c.skin, slim: c.slim, look: c.look, lookAt: c.lookAt, mc: c.mc || link.card.mc }); this._save(); this._refresh();
    },

    _remember(id, message) {
      const chat = this.store.chats[id] ||= [];
      if (chat.some(m => m.id === message.id)) return false;
      chat.push(message); chat.sort((a, b) => a.ts - b.ts);
      if (chat.length > CHAT_MAX) chat.splice(0, chat.length - CHAT_MAX);
      this._save();
      return true;
    },
    _onChat(id, eventId, data) {
      const text = String(data.text || '').trim().slice(0, 1000);
      if (!this.isFriend(id) || !text) return;
      const message = { id: eventId, senderId: id, me: false, text, ts: Math.min(this.now(), Number(data.ts) || this.now()) };
      if (!this._remember(id, message)) return;
      this.store.chatSeen = Math.floor(this.now() / 1000); this._save();
      setTimeout(() => emit('message', { message }), this.connected ? 0 : 1500);
    },
    async history(id) { return (this.store.chats[id] || []).slice(); },
    async sendMessage(id, text) {
      this._require();
      text = String(text || '').trim();
      if (!this.isFriend(id) || !text || text.length > 1000) throw new Error('Проверьте текст сообщения.');
      const ts = this.now(), expires = Math.floor(ts / 1000) + 30 * 86400;
      const event = await this._publish(KIND.chat, [['p', id], ['expiration', String(expires)]], await this._encrypt(id, KIND.chat, { text, ts }));
      const message = { id: event.id, senderId: this.userId, me: true, text, ts };
      this._remember(id, message);
      return message;
    },

    updateProfile(username) { if (this.profile) this.profile.username = username; this.refreshCard(); },
    async disconnect() {
      await window.osyWorld.stop(this).catch(() => {});
      this.closed = true; clearInterval(this.beat);
      for (const s of this.sockets.values()) s.ws.close();
      this.sockets.clear(); this.connected = false;
    },
    _require() { if (!this.connected) throw new Error('Нет связи с серверами друзей. Проверьте интернет.'); },

    startWorldShare(id) { return window.osyWorld.share(this, id); },
    joinWorld(friend) { return window.osyWorld.join(this, friend); },
    stopWorldShare() { return window.osyWorld.stop(this); },
  };

  window.addEventListener('osy-game-state', event => window.osyWorld.gameState(client, event.detail));
  window.addEventListener('beforeunload', () => { for (const id of Object.keys(client.store?.links || {})) if (client.isFriend(id)) client._sendLive(id, 'bye'); });
  window.osySocial = client;
})();
