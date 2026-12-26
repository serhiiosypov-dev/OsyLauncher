(() => {
  const api = window.osy;
  const emit = (type, detail = {}) => window.dispatchEvent(new CustomEvent('osy-social', { detail: { type, ...detail } }));
  const MAX_GUESTS = 8, HIGH = 1 << 20, LOW = 1 << 18;
  const hosts = new Map();
  const streams = new Map();
  let guest = null;
  let hostSeq = 0, joinToken = 0, joinWork = '';
  const during = async (name, work) => { joinWork = name; try { return await work; } finally { if (joinWork === name) joinWork = ''; } };
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function iceServers() {
    const stun = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
    try { return [...stun, ...await Promise.race([api.invoke('turn:ice-servers'), wait(5000).then(() => [])])]; } catch { return stun; }
  }

  function bind(id, channel) {
    streams.set(id, channel);
    channel.binaryType = 'arraybuffer';
    channel.bufferedAmountLowThreshold = LOW;
    channel.onmessage = e => { if (e.data instanceof ArrayBuffer) api.invoke('rtc:tcp-write', { id, data: new Uint8Array(e.data) }).catch(() => channel.close()); };
    channel.onbufferedamountlow = () => { if (channel.osyPaused) { channel.osyPaused = false; api.invoke('rtc:tcp-flow', { id, paused: false }); } };
    channel.onclose = channel.onerror = () => { if (streams.delete(id)) api.invoke('rtc:tcp-destroy', id).catch(() => {}); };
  }

  function makePeer(client, peerId, sid, servers) {
    const pc = new RTCPeerConnection({ iceServers: servers });
    const peer = { pc, peerId, sid, ice: [], out: [], timer: 0, failed: null };
    pc.onicecandidate = e => {
      if (!e.candidate) return;
      peer.out.push(e.candidate.toJSON());
      clearTimeout(peer.timer);
      peer.timer = setTimeout(() => client.signal(peerId, 'rtc', { sid, t: 'ice', d: peer.out.splice(0) }), 250);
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
  function dropHost(sid) { const peer = hosts.get(sid); if (!peer) return; hosts.delete(sid);
    for (const id of peer.tcp || []) if (streams.delete(id)) api.invoke('rtc:tcp-destroy', id).catch(() => {});
    try { peer.pc.close(); } catch {} emit('world-guests', { count: guestCount() }); }
  const guestCount = () => [...hosts.values()].filter(p => p.pc.connectionState === 'connected').length;

  const asked = new Map(), askedBy = {}; let askSeq = 0;
  function askPack(client, friendId, { build = '', name = '' } = {}, ms = 6000) {
    return new Promise(resolve => {
      const q = `q${++askSeq}-${Math.random().toString(36).slice(2, 8)}`, done = pack => { clearTimeout(timer); asked.delete(q); resolve(pack); }, timer = setTimeout(() => done(null), ms);
      asked.set(q, { friendId, done }); client.signal(friendId, 'pack-ask', { q, build: String(build).slice(0, 80), name: String(name).slice(0, 80) });
    });
  }
  async function onPackSignal(client, peerId, type, data) {
    if (!data || !/^[\w-]{1,30}$/.test(String(data.q))) return;
    if (type === 'pack-ask') {
      if (Date.now() - (askedBy[peerId] || 0) < 1500) return; askedBy[peerId] = Date.now();
      const pack = await api.invoke('world:pack', { build: String(data.build || ''), name: String(data.name || '') }).catch(() => null);
      if (!pack && client.elsewhere?.()) return;
      return client.signal(peerId, 'pack', { q: data.q, pack });
    }
    const wait = asked.get(data.q), pack = data.pack; if (!wait || wait.friendId !== peerId) return;
    wait.done(pack && typeof pack === 'object' && Array.isArray(pack.versions) && typeof pack.mc === 'string' && typeof pack.loader === 'string' ? { hostName: pack.hostName, name: pack.name, build: pack.build, mc: pack.mc, type: pack.type, loader: pack.loader, versions: pack.versions.slice(0, 1000).map(String), omittedMods: Number(pack.omittedMods) || 0, made: Number(pack.made) || 0 } : null);
  }

  async function dial(client, friendId, attempts = 3) {
    if (guest?.ready && guest.peerId === friendId) return guest;
    if (guest?.dialing && guest.peerId === friendId) return guest.dialing;
    const slot = guest = { peerId: friendId, ready: false };
    slot.dialing = (async () => {
      const servers = await iceServers();
      let reason = 'Не удалось соединиться напрямую. Попробуйте ещё раз или другую сеть.';
      for (let i = 0; i < attempts && guest === slot; i++) {
        const sid = crypto.randomUUID(), peer = makePeer(client, friendId, sid, servers);
        Object.assign(slot, { pc: peer.pc, sid, peer });
        const result = await new Promise(resolve => {
          const timer = setTimeout(() => resolve('timeout'), i ? 20000 : 14000);
          const finish = value => { clearTimeout(timer); resolve(value); };
          peer.failed = message => finish({ message });
          const control = peer.pc.createDataChannel('control');
          control.onopen = () => finish('ok');
          peer.pc.onconnectionstatechange = () => {
            const state = peer.pc.connectionState;
            if (state === 'failed') finish('failed');
            if (['failed', 'closed', 'disconnected'].includes(state) && slot.ready) { slot.ready = state === 'disconnected'; if (state !== 'disconnected') emit('world-state', { id: friendId, state }); }
          };
          peer.pc.createOffer().then(async offer => { await peer.pc.setLocalDescription(offer); await client.signal(friendId, 'rtc', { sid, t: 'offer', d: peer.pc.localDescription.toJSON() }); }).catch(error => finish({ message: error.message }));
        });
        if (guest !== slot) { peer.pc.close(); throw new Error('Подключение отменено'); }
        if (result === 'ok') { slot.ready = true; slot.dialing = null; emit('world-state', { id: friendId, state: 'connected' }); return slot; }
        peer.pc.close();
        if (result.message) { reason = result.message; break; }
        if (result === 'timeout') reason = 'Друг не отвечает. Проверьте, что его лаунчер открыт, а мир доступен для сети.';
      }
      if (guest === slot) guest = null;
      throw new Error(reason);
    })();
    slot.dialing.catch(() => {});
    return slot.dialing;
  }

  function plan(pack, friendId, state) {
    const games = (state?.games || []).map(id => (state.profiles || []).find(p => p.id === id)).filter(Boolean);
    const theirs = games.find(p => p.friend && (pack.build && p.friendBuild ? p.friendId === friendId && p.friendBuild === pack.build : p.friend === `${pack.hostName}:${pack.name}`));
    return { games, theirs, ready: theirs || games.find(p => p.mc === pack.mc && pack.loader === 'vanilla' && ['vanilla', 'fabric', 'quilt'].includes(p.loader)) };
  }
  async function join(client, friend) {
    const token = ++joinToken, step = (name, extra) => emit('join-step', { id: friend.id, step: name, ...extra });
    const live = () => { if (token !== joinToken) throw new Error('Подключение отменено'); };
    if (client.gamePresence?.worldAvailable) throw new Error('Сначала закройте свой мир для друзей.');
    const pack = friend.pack;
    if (!friend.worldAvailable || !pack) throw new Error('Друг пока не открыл мир. Нажмите «Попроситься», и он увидит просьбу.');
    const state = await api.invoke('state');
    if (!state.account) throw new Error('Сначала войдите в игру: через Microsoft или под своим ником.');
    const { games, theirs, ready: open } = plan(pack, friend.id, state), running = !!open;
    if (theirs && (theirs.mc !== pack.mc || theirs.loader !== pack.loader)) throw new Error(`Друг играет на Minecraft ${pack.mc}. Закройте свою игру и подключитесь ещё раз.`);
    if (!running && games.length >= 3) throw new Error('Больше трёх игр сразу лаунчер не запускает');
    const relayAddress = /^(?:[a-z0-9-]+\.)+e4mc\.link(?::\d{1,5})?$/i.test(String(pack.e4mcAddress || '')) ? pack.e4mcAddress : '';
    try {
      step('connect');
      const ready = running ? null : askPack(client, friend.id, pack).then(fresh => { live(); if (!fresh) emit('pack-old', { id: friend.id }); const now = fresh ? { ...pack, ...fresh } : pack; return during('sync', api.invoke('world:sync', { pack: now, friendId: friend.id })).then(done => ({ ...done, lacks: Math.max(0, (Number(now.omittedMods) || 0) - (done.own || 0)) })); });
      ready?.catch(() => {});
      let local = null;
      try {
        await dial(client, friend.id); live();
        local = await api.invoke('rtc:client-listen', { motd: `${friend.nick}: ${pack.name}`.slice(0, 60) });
      } catch (error) { live(); if (!relayAddress) throw error; }
      step('sync');
      const synced = await ready; live();
      if (running) { step('done', { running: true }); return { running: true }; }
      if (synced.lacks) emit('pack-short', { id: friend.id, count: synced.lacks });
      step('launch');
      await during('launch', api.invoke('game:launch', { id: synced.profileId, server: local ? `127.0.0.1:${local.port}` : relayAddress, lan: true }));
      step('done', { name: pack.name });
      return {};
    } catch (error) {
      if (token === joinToken) { if (joinWork) await api.invoke('job:cancel', joinWork).catch(() => {}); await close(); }
      step('error', { error: String(error.message || error) });
      throw error;
    }
  }
  function cancel() { joinToken++; if (joinWork) api.invoke('job:cancel', joinWork).catch(() => {}); return close(); }

  async function share(client, profileId) {
    client._require();
    const game = client.gamePresence;
    if (!game?.playing) throw new Error('Сначала запустите Minecraft и откройте одиночный мир для сети.');
    const was = !!game.worldAvailable;
    let pack;
    try { pack = await api.invoke('world:metadata', { pid: profileId || game.id }); }
    catch (error) { if (was) await stop(client); throw error; }
    if (pack.port) await api.invoke('rtc:host', pack.port);
    if (!client.gamePresence?.playing) throw new Error('Игра уже закрыта');
    client.gamePresence = { ...client.gamePresence, worldAvailable: true, pack };
    client._trackPresence();
    emit('world-sharing', { active: true, pack });
    return pack;
  }

  async function refresh(client) {
    const game = client.gamePresence; if (!game?.worldAvailable) return;
    const pack = await api.invoke('world:metadata', { pid: game.id }).catch(() => null); if (!pack || !client.gamePresence?.worldAvailable) return;
    client.gamePresence = { ...client.gamePresence, pack }; client._trackPresence();
  }

  async function onOffer(client, peerId, sid, description) {
    const closed = !client.gamePresence?.worldAvailable || !client.gamePresence.pack?.port; if (closed && client.elsewhere?.()) return;
    if (closed) return client.signal(peerId, 'rtc', { sid, t: 'no', m: 'Друг уже закрыл мир.' });
    for (const [key, peer] of hosts) if (peer.peerId === peerId || ['failed', 'closed'].includes(peer.pc.connectionState)) dropHost(key);
    if (hosts.size >= MAX_GUESTS) return client.signal(peerId, 'rtc', { sid, t: 'no', m: 'В мире друга уже нет мест.' });
    const early = [];
    hosts.set(sid, { pc: { connectionState: 'new', close() {}, remoteDescription: null }, peerId, ice: early });
    const peer = makePeer(client, peerId, sid, await iceServers());
    if (!hosts.has(sid)) { peer.pc.close(); return; }
    peer.ice = early;
    hosts.set(sid, peer);
    peer.pc.onconnectionstatechange = () => {
      const state = peer.pc.connectionState;
      if (state === 'connected') emit('world-guest', { id: peerId, count: guestCount() });
      if (['failed', 'closed'].includes(state)) dropHost(sid);
    };
    peer.pc.ondatachannel = e => {
      if (e.channel.label !== 'mc') return;
      const id = `h${++hostSeq}`; (peer.tcp ||= new Set()).add(id);
      bind(id, e.channel);
      api.invoke('rtc:tcp-open', id).catch(() => e.channel.close());
    };
    await remote(peer, description);
    await peer.pc.setLocalDescription(await peer.pc.createAnswer());
    await client.signal(peerId, 'rtc', { sid, t: 'answer', d: peer.pc.localDescription.toJSON() });
  }

  const lastAsk = {};
  async function onSignal(client, peerId, type, data) {
    if (!client.isFriend(peerId)) return;
    if (type === 'invite' || type === 'knock') {
      if (Date.now() - (lastAsk[peerId + type] || 0) < 8000) return;
      lastAsk[peerId + type] = Date.now();
      return emit('world-ask', { id: peerId, ask: type });
    }
    if (type === 'pack-ask' || type === 'pack') return onPackSignal(client, peerId, type, data);
    if (type === 'coop' || type === 'coop-invite') return window.osyCoop?.onSignal(client, peerId, type, data);
    if (type === 'toss') return emit('toss', { id: peerId, data });
    if (type === 'ach' || type === 'wave' || type === 'snowhit') return emit(type, { id: peerId, data });
    if (type !== 'rtc' || !data || !/^[\w-]{8,40}$/.test(String(data.sid))) return;
    try {
      if (data.t === 'offer') return await onOffer(client, peerId, data.sid, data.d);
      const mine = guest?.sid === data.sid && guest.peerId === peerId ? guest.peer : null;
      const peer = mine || (hosts.get(data.sid)?.peerId === peerId ? hosts.get(data.sid) : null);
      if (!peer) return;
      if (data.t === 'ice') await addIce(peer, data.d);
      else if (data.t === 'answer' && mine) await remote(mine, data.d);
      else if (data.t === 'no' && mine) mine.failed?.(String(data.m || 'Друг не может принять подключение').slice(0, 160));
    } catch (error) { emit('world-error', { id: peerId, error: error.message }); }
  }

  function gameState(client, next) {
    next = next || { playing: false };
    const now = client.gamePresence || {};
    const same = next.playing && now.playing && (!next.id || !now.id || next.id === now.id);
    client.gamePresence = same ? { ...now, ...next, worldAvailable: now.worldAvailable, pack: now.pack } : next;
    if (!next.playing && now.playing) stop(client).catch(() => {}); else client._trackPresence();
  }

  async function close() {
    if (guest) { const old = guest; guest = null; try { old.pc?.close(); } catch {} }
    for (const sid of [...hosts.keys()]) dropHost(sid);
    streams.clear();
    await api.invoke('rtc:client-close').catch(() => {});
  }
  async function stop(client) {
    const was = !!client.gamePresence?.worldAvailable;
    client.gamePresence = { ...client.gamePresence, worldAvailable: false, pack: null };
    client._trackPresence();
    if (guest?.ready && client.gamePresence.playing) for (const sid of [...hosts.keys()]) dropHost(sid); else await close();
    if (was && !client.gamePresence.worldAvailable) emit('world-sharing', { active: false });
  }

  api.on('rtc:tcp-open', async ({ id }) => {
    const friendId = guest?.peerId;
    try {
      if (!friendId) throw new Error('Нет соединения с другом');
      const link = guest.ready && guest.pc.connectionState === 'connected' ? guest : await (guest = null, dial(window.osySocial, friendId, 2));
      const channel = link.pc.createDataChannel('mc', { ordered: true });
      bind(id, channel);
      channel.onopen = () => api.invoke('rtc:tcp-flow', { id, paused: false });
    } catch (error) {
      api.invoke('rtc:tcp-destroy', id).catch(() => {});
      emit('world-error', { id: friendId, error: String(error.message || error) });
    }
  });
  api.on('rtc:tcp-data', ({ id, data }) => {
    const channel = streams.get(id);
    if (channel?.readyState !== 'open') return;
    try { channel.send(data); } catch { channel.close(); return; }
    if (channel.bufferedAmount > HIGH && !channel.osyPaused) { channel.osyPaused = true; api.invoke('rtc:tcp-flow', { id, paused: true }); }
  });
  api.on('rtc:tcp-close', ({ id }) => { const channel = streams.get(id); streams.delete(id); try { channel?.close(); } catch {} });

  window.osyWorld = { plan, askPack, refresh, join, cancel, share, stop, gameState, onSignal, guests: guestCount };
})();
