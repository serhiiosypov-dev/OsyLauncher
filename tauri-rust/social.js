(() => {
  const api = window.osy;
  const supabaseStorage = {
    async getItem(key) {
      const saved = await api.invoke('social:session:get', key);
      if (typeof saved === 'string') return saved;
      const legacy = window.localStorage.getItem(key);
      if (legacy) {
        await api.invoke('social:session:set', { key, value: legacy });
        window.localStorage.removeItem(key);
        return legacy;
      }
      return null;
    },
    async setItem(key, value) {
      await api.invoke('social:session:set', { key, value });
      window.localStorage.removeItem(key);
    },
    async removeItem(key) {
      await api.invoke('social:session:remove', key);
      window.localStorage.removeItem(key);
    },
  };
  const emit = (type, detail = {}) => window.dispatchEvent(new CustomEvent('osy-social', { detail: { type, ...detail } }));
  const errText = error => {
    const message = String(error?.message || error || 'Ошибка Supabase');
    if (/failed to fetch|networkerror|load failed/i.test(message)) return 'Supabase не ответил на сетевой запрос. Проверьте доступ к Supabase и повторите подключение.';
    if (/anonymous.*(disabled|not enabled)|anonymous sign.?in is disabled/i.test(message)) return 'Включите Anonymous Sign-Ins в Supabase: Authentication → Sign In / Providers.';
    if (/osy_(set_my_profile|list_social|heartbeat|send_friend_request|respond_friend_request|cancel_friend_request|remove_friend)|schema cache|could not find the function/i.test(message)) return 'Сначала запустите файл supabase/schema.sql в SQL Editor проекта.';
    if (/Friend code not found/i.test(message)) return 'Код друга не найден.';
    if (/You cannot add yourself/i.test(message)) return 'Нельзя добавить себя в друзья.';
    return message;
  };

  const client = {
    sb: null, userId: '', profile: null, url: '', apiKey: '', storageKey: '', channel: null,
    heartbeatTimer: null, refreshTimer: null, connected: false, connecting: null,
    presenceChannel: null, friendPresence: new Map(), gamePresence: { playing: false },

    get status() { return { connected: this.connected, userId: this.userId, profile: this.profile }; },

    async connect({ url, key, username } = {}) {
      url = String(url || '').trim().replace(/\/$/, '');
      key = String(key || '').trim();
      username = String(username || '').trim();
      if (!url || !key) throw new Error('Укажите адрес проекта и публичный ключ Supabase в Настройках.');
      if (/^sb_secret_/i.test(key) || this._isServiceRoleJwt(key)) throw new Error('Нужен только publishable/anon key. service_role и secret keys дают полный доступ к базе и запрещены в лаунчере.');
      let parsed;
      try { parsed = new URL(url); } catch { throw new Error('Адрес Supabase должен начинаться с https://'); }
      if (!['https:', 'http:'].includes(parsed.protocol) || (parsed.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(parsed.hostname))) throw new Error('Проект Supabase должен использовать HTTPS.');
      if (username.length < 2 || username.length > 24) throw new Error('Имя в друзьях должно содержать от 2 до 24 символов.');
      if (this.connecting) return this.connecting;
      this.connecting = this._connect(url, key, username);
      try { return await this.connecting; } finally { this.connecting = null; }
    },

    async _connect(url, key, username) {
      if (!window.supabase?.createClient) throw new Error('Не загрузилась библиотека Supabase. Перезапустите лаунчер.');
      if (this.sb && this.url === url && this.connected) {
        await this.updateProfile(username);
        return this.status;
      }
      await this.disconnect();
      this.storageKey = `osy-social-${await this._hash(url)}`;
      this.url = url;
      this.apiKey = key;
      this.sb = window.supabase.createClient(url, key, {
        auth: { storage: supabaseStorage, storageKey: this.storageKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 8 } },
      });

      let stage = 'проверка сессии';
      let { data, error } = await this.sb.auth.getSession();
      if (error) throw new Error(`${errText(error)} (${stage})`);
      if (!data.session) {
        stage = 'создание гостевого профиля';
        ({ data, error } = await this.sb.auth.signInAnonymously());
        if (error) throw new Error(`${errText(error)} (${stage})`);
      }
      this.userId = data.session?.user?.id || '';
      if (!this.userId) throw new Error('Supabase не выдал ID пользователя. Проверьте настройки Anonymous Sign-Ins.');
      stage = 'загрузка профиля друзей';
      try { await this.updateProfile(username); }
      catch (profileError) { throw new Error(`${errText(profileError)} (${stage})`); }
      this.connected = true;
      this._subscribe();
      this._subscribePresence();
      this._startHeartbeat();
      emit('status', { status: this.status });
      return this.status;
    },

    async _hash(value) {
      const bytes = new TextEncoder().encode(value);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return [...new Uint8Array(digest)].slice(0, 12).map(byte => byte.toString(16).padStart(2, '0')).join('');
    },

    _isServiceRoleJwt(value) {
      try {
        const segment = value.split('.')[1];
        if (!segment) return false;
        const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
        return JSON.parse(atob(normalized)).role === 'service_role';
      } catch { return false; }
    },

    async updateProfile(username) {
      const { data, error } = await this.sb.rpc('osy_set_my_profile', { p_username: username });
      if (error) throw new Error(errText(error));
      this.profile = Array.isArray(data) ? data[0] : data;
      this.userId = this.profile?.user_id || this.userId;
      if (!this.profile?.friend_code) throw new Error('Профиль Supabase не создан. Запустите supabase/schema.sql в SQL Editor.');
      return this.profile;
    },

    async _tunnelAuth() {
      const { data, error } = await this.sb.auth.getSession();
      if (error) throw new Error(errText(error));
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error('Сессия сервера друзей истекла. Переподключите аккаунт.');
      return { supabaseUrl: this.url, supabaseAnonKey: this.apiKey, accessToken };
    },

    _subscribe() {
      if (!this.sb || !this.userId) return;
      const uid = this.userId;
      this.channel = this.sb.channel(`osy-social-${uid}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'osy_friend_requests', filter: `receiver_id=eq.${uid}` }, () => this._refreshEvent())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'osy_friend_requests', filter: `sender_id=eq.${uid}` }, () => this._refreshEvent())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'osy_friendships', filter: `user_a=eq.${uid}` }, () => this._refreshEvent())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'osy_friendships', filter: `user_b=eq.${uid}` }, () => this._refreshEvent())
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'osy_messages', filter: `recipient_id=eq.${uid}` }, payload => {
          const row = payload.new;
          if (row?.sender_id && row.sender_id !== uid) emit('message', { message: this._message(row, false) });
        })
        .subscribe(status => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') emit('error', { error: 'Supabase Realtime отключён. Список обновляется автоматически.' }); });
    },

    _subscribePresence() {
      if (!this.sb || !this.userId) return;
      const uid = this.userId;
      this.presenceChannel = this.sb.channel(`osy-presence-${uid}`, {
        config: { presence: { key: uid }, broadcast: { self: false } },
      });
      this.presenceChannel.subscribe(status => {
        if (status === 'SUBSCRIBED') this._trackPresence();
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') emit('error', { error: 'Не удалось обновить статус в сети.' });
      });
      window.addEventListener('osy-game-state', this._gameStateListener ||= event => {
        const wasSharing = !!this.gamePresence?.worldAvailable;
        this.gamePresence = event.detail || { playing: false };
        this._trackPresence();
        if (wasSharing && !this.gamePresence.playing) this.stopWorldShare().catch(() => {});
      });
    },

    _trackPresence() {
      if (this.presenceChannel?.state !== 'joined') return;
      this.presenceChannel.track({
        username: this.profile?.username || 'Player',
        playing: !!this.gamePresence?.playing,
        status: this.gamePresence?.worldAvailable ? 'В игре (открыт для друзей)' : this.gamePresence?.playing ? 'В игре' : 'В сети',
        profile: String(this.gamePresence?.profile || '').slice(0, 48),
        game: String(this.gamePresence?.game || '').slice(0, 24),
        worldAvailable: !!this.gamePresence?.worldAvailable,
        nodeId: this.gamePresence?.pack?.p2p?.nodeId || null,
        pack: this.gamePresence?.pack || null,
        updatedAt: Date.now(),
      }).catch(() => {});
    },

    _syncFriendPresence(items) {
      const ids = new Set(items.filter(item => item.kind === 'friend').map(item => item.id));
      for (const [id, entry] of this.friendPresence) {
        if (!ids.has(id)) { this.sb?.removeChannel(entry.channel); this.friendPresence.delete(id); }
      }
      for (const id of ids) {
        if (this.friendPresence.has(id)) continue;
        const channel = this.sb.channel(`osy-presence-${id}`, { config: { presence: { key: id } } });
        const entry = { channel, info: null, synced: false };
        this.friendPresence.set(id, entry);
        channel.on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState();
          const records = Object.values(state).flat();
          entry.synced = true;
          entry.info = records.length ? records[records.length - 1] : null;
          emit('presence', { id, online: !!entry.info, playing: !!entry.info?.playing, status: entry.info?.status || '', nodeId: entry.info?.nodeId || null, profile: entry.info?.profile || '', game: entry.info?.game || '', worldAvailable: !!entry.info?.worldAvailable, pack: entry.info?.pack || null });
        }).subscribe(status => {
          if (status === 'SUBSCRIBED') {
            const state = channel.presenceState();
            const records = Object.values(state).flat();
            entry.synced = true;
            entry.info = records.length ? records[records.length - 1] : null;
            emit('presence', { id, online: !!entry.info, playing: !!entry.info?.playing, status: entry.info?.status || '', nodeId: entry.info?.nodeId || null, profile: entry.info?.profile || '', game: entry.info?.game || '', worldAvailable: !!entry.info?.worldAvailable, pack: entry.info?.pack || null });
          }
        });
      }
    },

    _refreshEvent() {
      emit('changed');
      this.list().then(list => emit('list', { list })).catch(() => {});
    },

    _startHeartbeat() {
      clearInterval(this.heartbeatTimer);
      clearInterval(this.refreshTimer);
      const pulse = () => this.sb?.rpc('osy_heartbeat').then(({ error }) => { if (error) emit('error', { error: errText(error) }); }).catch(() => {});
      pulse();
      this.heartbeatTimer = setInterval(pulse, 25000);
      this.refreshTimer = setInterval(() => this.list().then(list => emit('list', { list })).catch(() => {}), 15000);
    },

    async list() {
      this._require();
      const { data, error } = await this.sb.rpc('osy_list_social');
      if (error) throw new Error(errText(error));
      const items = Array.isArray(data) ? data.map(row => {
        const live = this.friendPresence.get(row.peer_id);
        const presence = live?.info;
        return {
          kind: row.kind, id: row.peer_id, nick: row.username, code: row.friend_code,
          online: row.kind === 'friend' && live?.synced ? !!presence : !!row.online,
          playing: row.kind === 'friend' && !!presence?.playing,
          status: presence?.status || '',
          nodeId: presence?.nodeId || presence?.pack?.p2p?.nodeId || null,
          gameProfile: presence?.profile || '', game: presence?.game || '',
          worldAvailable: !!presence?.worldAvailable, pack: presence?.pack || null,
          requestId: row.request_id || '',
        };
      }) : [];
      this._syncFriendPresence(items);
      return items;
    },

    async startWorldShare(profileId) {
      this._require();
      if (!this.gamePresence?.playing) throw new Error('Сначала запустите Minecraft и откройте одиночный мир для сети.');
      for (let attempt = 0; this.presenceChannel?.state !== 'joined' && attempt < 100; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
      if (this.presenceChannel?.state !== 'joined') throw new Error('Supabase Realtime ещё не подключился. Повторите через несколько секунд.');
      const appState = await api.invoke('state');
      if (this.gamePresence.profile !== appState.profiles.find(item => item.id === profileId)?.name) throw new Error('Выберите сборку, в которой сейчас открыт мир для сети.');
      let pack = await api.invoke('world:metadata', { pid: profileId });
      const tunnel = await api.startHostTunnel(pack.port || null, await this._tunnelAuth());
      pack = { ...pack, p2p: { nodeId: tunnel.nodeId, endpointAddr: tunnel.endpointAddr, addresses: tunnel.addresses, lanPort: tunnel.lanPort || pack.port || null } };
      const lanPort = tunnel.lanPort || pack.port || null;
      this.gamePresence = {
        ...this.gamePresence,
        playing: true,
        worldAvailable: !!lanPort,
        profile: pack.name || this.gamePresence.profile,
        game: pack.mc || this.gamePresence.game,
        pack: { ...pack, port: lanPort, p2p: { ...pack.p2p, lanPort } },
      };
      this._trackPresence();
      emit('world-sharing', { active: !!lanPort, waitingForLan: !lanPort, nodeId: tunnel.nodeId });
      return this.gamePresence.pack;
    },

    async joinWorld(friend) {
      this._require();
      if (this.gamePresence?.worldAvailable) throw new Error('Сначала остановите публикацию своего мира.');
      const current = this.friendPresence.get(friend.id)?.info;
      if (!current?.worldAvailable || !current.pack) throw new Error('Друг ещё не поделился миром. Попросите его открыть мир для сети и нажать «Поделиться миром».');
      const nodeId = current.pack.p2p?.nodeId;
      if (!nodeId) throw new Error('Друг использует старый формат приглашения. Попросите его заново поделиться миром.');
      const synced = await api.invoke('world:sync', { pack: current.pack });
      const tunnel = await api.connectToFriend(nodeId, await this._tunnelAuth());
      try {
        const port = Number(tunnel.localPort);
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('P2P-туннель не вернул корректный локальный порт.');
        const launchSpec = synced?.launchSpec;
        if (!launchSpec?.pendingId || !launchSpec.minecraftVersion) throw new Error('Rust не подготовил защищённый запуск сборки друга.');
        await api.launchFriendWorld({ pendingId: launchSpec.pendingId, localPort: port, minecraftVersion: launchSpec.minecraftVersion });
        return true;
      } catch (error) {
        await api.stopP2pTunnel().catch(() => {});
        throw error;
      }
    },

    async stopWorldShare() {
      this.gamePresence = { ...this.gamePresence, worldAvailable: false, pack: null };
      this._trackPresence();
      await api.stopP2pTunnel().catch(() => {});
      emit('world-sharing', { active: false });
    },
    async sendRequest(code) {
      this._require();
      const { data, error } = await this.sb.rpc('osy_send_friend_request', { p_friend_code: String(code || '').trim().toUpperCase() });
      if (error) throw new Error(errText(error));
      const list = await this.list(); emit('list', { list });
      return { result: data, list };
    },

    async respond(requestId, accept) {
      this._require();
      const { error } = await this.sb.rpc('osy_respond_friend_request', { p_request_id: requestId, p_accept: !!accept });
      if (error) throw new Error(errText(error));
      const list = await this.list(); emit('list', { list }); return list;
    },

    async remove(item) {
      this._require();
      const { error } = item.kind === 'outgoing'
        ? await this.sb.rpc('osy_cancel_friend_request', { p_request_id: item.requestId })
        : await this.sb.rpc('osy_remove_friend', { p_peer_id: item.id });
      if (error) throw new Error(errText(error));
      const list = await this.list(); emit('list', { list }); return list;
    },

    _message(row, me = row.sender_id === this.userId) {
      return { id: row.id, senderId: row.sender_id, me, text: row.body, ts: new Date(row.created_at).getTime() };
    },

    async history(peerId) {
      this._require();
      if (!/^[0-9a-f-]{36}$/i.test(peerId)) throw new Error('Некорректный ID друга');
      const { data, error } = await this.sb.from('osy_messages').select('id,sender_id,recipient_id,body,created_at')
        .or(`and(sender_id.eq.${this.userId},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${this.userId})`)
        .order('created_at', { ascending: false }).limit(200);
      if (error) throw new Error(errText(error));
      return (data || []).reverse().map(row => this._message(row));
    },

    async sendMessage(peerId, text) {
      this._require();
      text = String(text || '').trim();
      if (!/^[0-9a-f-]{36}$/i.test(peerId) || !text || text.length > 1000) throw new Error('Проверьте текст сообщения.');
      const { data, error } = await this.sb.from('osy_messages').insert({ sender_id: this.userId, recipient_id: peerId, body: text })
        .select('id,sender_id,recipient_id,body,created_at').single();
      if (error) throw new Error(errText(error));
      return this._message(data, true);
    },

    async disconnect() {
      await this.stopWorldShare().catch(() => {});
      clearInterval(this.heartbeatTimer); clearInterval(this.refreshTimer);
      this.heartbeatTimer = this.refreshTimer = null;
      window.removeEventListener('osy-game-state', this._gameStateListener);
      for (const entry of this.friendPresence.values()) { try { await this.sb?.removeChannel(entry.channel); } catch {} }
      this.friendPresence.clear();
      if (this.presenceChannel) { try { await this.presenceChannel.untrack(); await this.sb?.removeChannel(this.presenceChannel); } catch {} }
      this.presenceChannel = null;
      if (this.channel) { try { await this.sb.removeChannel(this.channel); } catch {} }
      this.channel = null; this.sb = null; this.userId = ''; this.profile = null; this.url = ''; this.apiKey = ''; this.connected = false;
    },

    _require() { if (!this.connected || !this.sb || !this.userId) throw new Error('Сначала подключите Supabase в Настройках.'); },
  };

  window.osySocial = client;
  api.on('p2p:lan-port', ({ port }) => {
    if (!Number.isInteger(port) || port < 1 || port > 65535 || client.gamePresence?.pack?.p2p?.nodeId == null) return;
    client.gamePresence = {
      ...client.gamePresence,
      playing: true,
      worldAvailable: true,
      pack: { ...client.gamePresence.pack, port, p2p: { ...client.gamePresence.pack.p2p, lanPort: port } },
    };
    client._trackPresence();
    emit('world-sharing', { active: true, nodeId: client.gamePresence.pack.p2p.nodeId, port });
  });
  api.on('p2p:status', status => emit('world-state', { id: status.peerNodeId || '', state: status.status, error: status.error }));
})();
