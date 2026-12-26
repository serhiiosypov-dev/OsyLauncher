(() => {
  const tauri = window.__TAURI_INTERNALS__, { Channel } = window.__TAURI__.core;
  const ears = new Map(), text = new TextDecoder();
  const tell = (channel, data) => { for (const fn of [...(ears.get(channel) || [])]) try { fn(data); } catch (error) { console.error(error); } };

  const words = new Channel(), bytes = new Channel();
  words.onmessage = ([channel, data]) => tell(channel, data);
  bytes.onmessage = raw => {
    const all = new Uint8Array(raw), size = all[1], id = text.decode(all.subarray(2, 2 + size));
    if (all[0] === 0) tell('rtc:tcp-data', { id, data: all.slice(2 + size) });
    else tell(all[0] === 1 ? 'rtc:tcp-close' : 'rtc:tcp-open', { id });
  };
  tauri.invoke('hear', { ear: words, bytes });

  const fail = error => { throw new Error(typeof error === 'string' ? error : String(error?.message || error)); };
  const call = (channel, arg) => tauri.invoke('call', { channel, arg: arg ?? null }).catch(fail);

  const pipes = new Map();
  function write(id, data) {
    let pipe = pipes.get(id);
    if (!pipe) pipes.set(id, pipe = { parts: [], work: null });
    pipe.parts.push(data);
    return pipe.work ||= (async () => {
      let good = true;
      try {
        while (pipe.parts.length && good) {
          const parts = pipe.parts.splice(0, 200), size = parts.reduce((sum, x) => sum + x.length, 0), body = new Uint8Array(size);
          let at = 0; for (const part of parts) { body.set(part, at); at += part.length; }
          good = await tauri.invoke('bytes', body, { headers: { 'osy-id': id } });
        }
      } finally { pipe.work = null; if (!pipe.parts.length || !good) pipes.delete(id); }
      return good;
    })();
  }

  const unpack = value => { const raw = Uint8Array.from(atob(value), c => c.charCodeAt(0)); return raw; };
  function revive(view) {
    if (view) for (const [key, value] of Object.entries(view)) {
      if (value?.$u8 !== undefined) view[key] = unpack(value.$u8);
      else if (value?.$u16 !== undefined) view[key] = new Uint16Array(unpack(value.$u16).buffer);
    }
    return view;
  }

  window.osy = {
    invoke: (channel, arg) => channel === 'rtc:tcp-write' ? write(String(arg.id), arg.data)
      : channel === 'rtc:tcp-destroy' ? Promise.resolve(pipes.get(String(arg))?.work).catch(() => {}).then(() => call(channel, arg))
      : channel === 'world:view' ? call(channel, arg).then(revive)
      : call(channel, arg),
    pathOf: file => file.path || '',
    tell,
    on: (channel, fn) => {
      if (typeof fn !== 'function') return () => {};
      if (!ears.has(channel)) ears.set(channel, new Set());
      ears.get(channel).add(fn);
      return () => ears.get(channel).delete(fn);
    },
  };

  const LAND = /^osy\.(?:land|guest)\./, own = window.localStorage, lands = new Map(); let names = null, turn = 0;
  const keep = (key, value) => call('land:put', { key, value, turn: ++turn }).catch(error => console.error(error));
  const put = (key, value) => { if (lands.get(key) === value) return; if (!lands.has(key)) names = null; lands.set(key, value); keep(key, value); };
  try {
    const ask = new XMLHttpRequest(); ask.open('GET', 'http://osyfile.localhost/land.json', false); ask.send();
    for (const [key, value] of Object.entries(JSON.parse(ask.responseText))) lands.set(key, value);
  } catch (error) { console.error(error); }
  for (const key of Object.keys(own).filter(key => LAND.test(key))) { put(key, own.getItem(key)); own.removeItem(key); }
  const store = {
    key: n => n < own.length ? own.key(n) : (names ||= [...lands.keys()])[n - own.length] ?? null,
    getItem: key => LAND.test(key) ? lands.get(String(key)) ?? null : own.getItem(key),
    setItem: (key, value) => LAND.test(key) ? put(String(key), String(value)) : own.setItem(key, value),
    removeItem: key => { if (!LAND.test(key)) return own.removeItem(key); if (lands.delete(String(key))) { names = null; keep(String(key), null); } },
    clear: () => { own.clear(); for (const key of [...lands.keys()]) store.removeItem(key); },
  };
  Object.defineProperty(window, 'localStorage', { configurable: true, value: new Proxy({}, {
    get: (_, key) => key === 'length' ? own.length + lands.size : Object.hasOwn(store, key) ? store[key] : typeof key === 'string' ? store.getItem(key) ?? undefined : undefined,
    set: (_, key, value) => { store.setItem(key, value); return true; },
    deleteProperty: (_, key) => { store.removeItem(key); return true; },
    has: (_, key) => store.getItem(key) !== null,
    ownKeys: () => [...Object.keys(own), ...lands.keys()],
    getOwnPropertyDescriptor: (_, key) => { const value = store.getItem(key); return value === null ? undefined : { value, writable: true, enumerable: true, configurable: true }; },
  }) });

  window.osy.on('drag', ({ kind, paths }) => {
    const event = new Event(kind, { bubbles: true, cancelable: true });
    event.dataTransfer = { types: ['Files'], files: paths.map(path => ({ path, name: path.split(/[\\/]/).pop() })) };
    (document.body || window).dispatchEvent(event);
  });
  window.addEventListener('contextmenu', event => event.preventDefault());

  const shown = new Map(); let seq = 0;
  window.Notification = class {
    static permission = 'granted';
    static requestPermission = async () => 'granted';
    constructor(title, { body = '' } = {}) {
      this.onclick = null; const id = ++seq; shown.set(id, this);
      if (shown.size > 20) shown.delete(shown.keys().next().value);
      call('notify', { id, title: String(title), body: String(body) }).catch(() => {});
    }
    close() {}
  };
  window.osy.on('notify:click', id => shown.get(id)?.onclick?.());
})();
