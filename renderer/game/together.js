(() => {
  const LONG = 120, KEEP = 60, FADE = 9000, SPEAK = 6000, MARK = 9000, ARROW = 14;
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const plain = text => document.createTextNode(text + '\u2060');
  const clean = (text, n = LONG) => [...String(text ?? '').slice(0, 2000).replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, n).join('').trim();
  const often = (list, now, most, span) => { while (list.length && now - list[0] > span) list.shift(); if (list.length >= most) return true; list.push(now); return false; };
  const COLORS = ['#ffd84a', '#c9a0ff', '#8fe27c', '#ff9db0'], colorOf = tag => COLORS[tag === 'h' ? 0 : 1 + (Number(String(tag).slice(1)) || 0) % 3];
  const TIP = [['kk.....', 'kwkk...', 'kwwwkk.', 'kwwwwwk', 'kwwwkk.', 'kwkk...', 'kk.....'], ['.....kk', '....kwk', '...kwwk', '..kwwwk', '.kwwwwk', 'kwwwwwk', 'kkkkkkk']];
  const BUBBLE = ['.ooooooooo.', 'owwwwwwwwwo', 'owwwwwwwwwo', 'owbbwbbwbbo', 'owwwwwwwwwo', 'owwwwwwwwso', '.oowwsooooo', '...owso....', '...oso.....', '...oo......', '...........'];
  const FLAG = ['..kkk..', '.kwwwk.', '.kwwwk.', '.kwwwk.', 'kkwwwkk', 'kwwwwwk', '.kwwwk.', '..kwk..', '...k...'];
  const arts = {}, art = (rows, color) => arts[rows[0] + rows[1] + color] ||= window.osyArt.pixels(rows, { k: '#14161c', o: '#2a2c33', w: color, s: '#b9c3cf', b: '#5b6474' });
  const picture = (rows, color) => art(rows, color).toDataURL();

  function create(G, root) {
    const { t, W, view, others } = G, DRAW = window.osyArt;

    const chat = el('div', 'game-chat'), log = el('div', 'game-log'), form = el('form', 'game-say'), input = el('input'), hint = el('small');
    log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-label', t('Чат')); input.maxLength = LONG; input.autocomplete = 'off'; input.spellcheck = false; input.placeholder = t('Сообщение друзьям'); input.setAttribute('aria-label', t('Сообщение друзьям')); hint.textContent = t('Enter: отправить, Esc: закрыть'); form.hidden = true; form.append(input, hint); chat.append(log, form); root.append(chat);
    function fit() { const list = [...log.children].reverse(); for (const p of list) p.classList.remove('over'); if (isOpen()) return; let left = parseFloat(getComputedStyle(log).maxHeight) || 168; for (const p of list) { left -= p.offsetHeight + (p === list[0] ? 0 : 3); if (left < 0) p.classList.add('over'); } }
    const mine = [], timers = new Set(), after = (ms, work) => { const id = setTimeout(() => { timers.delete(id); work(); }, ms); timers.add(id); return id; };
    function line(name, text, color) {
      const p = el('p'); if (name) { const b = el('b'); b.style.color = color; b.append(plain(name)); p.append(b, ' ', plain(text)); } else { p.className = 'sys'; p.append(text); }
      log.append(p); while (log.childElementCount > KEEP) log.firstChild.remove(); fit(); log.scrollTop = 1e9; after(FADE, () => p.classList.add('old'));
    }
    const isOpen = () => !form.hidden;
    function open() {
      if (isOpen()) return input.focus(); if (!G.together()) return G.note(t('Чат заработает, когда в игру зайдёт друг'));
      G.opened(); form.hidden = false; chat.classList.add('open'); fit(); input.value = ''; warn(''); log.scrollTop = 1e9; input.focus(); G.sound('slot');
    }
    function shut() { if (!isOpen()) return; form.hidden = true; chat.classList.remove('open'); fit(); log.scrollTop = 1e9; G.focus(); }
    const warn = text => { hint.textContent = text || t('Enter: отправить, Esc: закрыть'); hint.classList.toggle('bad', !!text); };
    function say(text) {
      const words = clean(text), now = performance.now(); if (!words) return true; if (now - (mine.at(-1) ?? -1e9) < 400 || often(mine, now, 6, 10000)) { warn(t('Не так быстро, подождите пару секунд')); return false; }
      G.send({ k: 'say', s: words }); line(t('Вы'), words, '#ffffff'); G.sound('sent'); return true;
    }
    form.onsubmit = e => { e.preventDefault(); if (say(input.value)) shut(); };
    for (const type of ['keydown', 'keyup', 'keypress']) input.addEventListener(type, e => { e.stopPropagation(); if (type === 'keydown' && e.key === 'Escape') { e.preventDefault(); shut(); } });
    function heard(tag, m) {
      const o = others.get(tag); if (!o || typeof m.s !== 'string') return false; const words = clean(m.s); if (!words || often(o.said ||= [], performance.now(), 8, 10000)) return false;
      m.s = words; line(o.name, words, colorOf(tag)); G.sound('msg'); const q = el('q'); q.append(plain(words)); o.label.querySelector('q')?.remove(); o.label.prepend(q); after(SPEAK, () => q.remove()); return true;
    }

    const marks = new Map(); let markAt = 0;
    const put = (tag, x, y, name) => { marks.set(tag, { x, y, name, t0: performance.now(), until: performance.now() + MARK, color: tag ? colorOf(tag) : '#ffffff' }); G.sound('blip'); };
    function mark(x, y) { if (!G.together()) return G.note(t('Метки видят друзья. Сначала позовите кого-нибудь')); const now = performance.now(); if (now - markAt < 500) return; markAt = now; G.send({ k: 'mark', x: +x.toFixed(2), y: +y.toFixed(2) }); put('', x, y, t('Вы')); }
    function marked(tag, m) { const o = others.get(tag), now = performance.now(); if (!o || !Number.isFinite(m.x) || !Number.isFinite(m.y) || Math.abs(m.x) > 3e7 || Math.abs(m.y) > 4000 || now - (o.markAt ?? -1e9) < 300) return false; o.markAt = now; put(tag, m.x, m.y, o.name); return true; }
    function drawMarks(ctx, X, Y, now, font) {
      for (const [tag, m] of marks) {
        if (now > m.until) { marks.delete(tag); continue; } const x = X(m.x - G.left()), y = Y(m.y), k = Math.min(1, (now - m.t0) / 180, (m.until - now) / 400), hop = Math.abs(Math.sin(now / 260)) * 4, ring = (now - m.t0) / 900 % 1, img = art(FLAG, m.color);
        if (x < -40 || y < -60 || x > view.w + 40 || y > view.h + 40) continue;
        ctx.globalAlpha = k * (1 - ring) * .9; ctx.strokeStyle = m.color; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, y, 3 + ring * 11, 1.5 + ring * 5, 0, 0, 6.3); ctx.stroke(); ctx.globalAlpha = k; ctx.drawImage(img, x - 7, y - 21 - hop, 14, 18);
        ctx.font = `600 5px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(m.name).width + 6; DRAW.pill(ctx, 'rgba(14,16,22,.8)', x - w / 2, y - 32 - hop, w, 8, 1.6); ctx.fillStyle = m.color; ctx.fillText(m.name, x, y - 27.8 - hop); ctx.globalAlpha = 1;
      }
    }

    const signs = new Map(), room = { w: 0, h: 0, at: -1e9, walls: [] };
    function signOf(key, color) {
      let e = signs.get(key); if (e) return e; const box = el('div', 'game-way'), tip = el('i'), img = el('img'), text = el('div'), name = el('b'), far = el('small'); img.alt = ''; text.append(name, far); box.append(tip, img, text); box.style.setProperty('--straight', `url("${picture(TIP[0], color)}")`); box.style.setProperty('--slant', `url("${picture(TIP[1], color)}")`);
      box.hidden = true; root.append(box); e = { box, tip, img, name, far, called: '', x: NaN, y: NaN, w: 0, h: 0, dir: 0 }; signs.set(key, e); room.at = -1e9; return e;
    }
    function measure(now) {
      if (now - room.at < 180) return; room.at = now; const r = root.getBoundingClientRect(); room.w = r.width; room.h = r.height; room.walls = document.body.classList.contains('garland-on') && !document.body.classList.contains('game-full') ? [[0, 0, r.width, 28]] : [];
      for (const e of root.querySelectorAll('.game-top > *, .game-fx, .game-boss, .game-bar, .game-stats, .game-xp, .game-layer, .game-layer em, .game-note, .game-emotes, .game-help, .game-say, .game-log p')) { if (e.parentElement === log && !isOpen() && e.classList.contains('old')) continue; const b = e.getBoundingClientRect(); if (b.width && b.height && b.bottom > r.top && b.top < r.bottom) room.walls.push([b.left - r.left, b.top - r.top, b.right - r.left, b.bottom - r.top]); }
      for (const e of signs.values()) if (!e.box.hidden) { e.w = e.box.offsetWidth; e.h = e.box.offsetHeight; }
    }
    function seat(e, dx, dy, walls) {
      const { w, h } = room, ax = Math.round(Math.cos(e.dir * Math.PI / 4)), ay = Math.round(Math.sin(e.dir * Math.PI / 4)), a = Math.max(10, w / 2 - 6 - e.w / 2 - ARROW), b = Math.max(10, h / 2 - 6 - e.h / 2 - ARROW), k = Math.min(a / Math.max(.01, Math.abs(dx)), b / Math.max(.01, Math.abs(dy))), x0 = dx * k, y0 = dy * k, long = Math.hypot(x0, y0) || 1, side = a / Math.max(.01, Math.abs(dx)) < b / Math.max(.01, Math.abs(dy));
      const box = (x, y) => [w / 2 + x - e.w / 2 - (ax < 0 ? ARROW : 0) - 3, h / 2 + y - e.h / 2 - (ay < 0 ? ARROW : 0) - 3, w / 2 + x + e.w / 2 + (ax > 0 ? ARROW : 0) + 3, h / 2 + y + e.h / 2 + (ay > 0 ? ARROW : 0) + 3], free = (x, y) => { const q = box(x, y); return !walls.some(s => q[0] < s[2] && q[2] > s[0] && q[1] < s[3] && q[3] > s[1]); };
      let spot = [x0, y0]; for (let s = 0; s < 520; s += 5) { const in_ = 1 - s / long, tries = [[x0 * in_, y0 * in_]]; for (const d of [-1, 1]) tries.push(side ? [x0, y0 + d * s * 1.3] : [x0 + d * s * 1.3, y0]); const got = tries.find(([x, y], n) => (n || in_ > .25) && Math.abs(x) <= a + .5 && Math.abs(y) <= b + .5 && free(x, y)); if (got) { spot = got; break; } }
      if (!free(...spot)) { let best = Infinity; for (let y = -b; y <= b; y += 11) for (let x = -a; x <= a; x += 13) { const d = Math.hypot(x - x0, y - y0); if (d < best && free(x, y)) { best = d; spot = [x, y]; } } }
      walls.push(box(...spot)); return [w / 2 + spot[0], h / 2 + spot[1]];
    }
    function point(now, dt) {
      const px = view.px, list = []; for (const [tag, o] of others) if (o.seen) list.push({ key: 'f' + tag, tag, x: o.x, y: o.y - .9, name: o.name, face: o.face, photo: o.photo, half: [.45, .95] }); for (const [tag, m] of marks) list.push({ key: 'm' + tag, tag, x: m.x - G.left(), y: m.y - .6, name: m.name, color: m.color, half: [.2, .6] });
      let busy = false; for (const q of list) { q.sx = (q.x * W - view.x) * px; q.sy = (q.y * W - view.y) * px; const e = signs.get(q.key), on = e && !e.box.hidden, w = view.w * px, h = view.h * px, edge = on ? 10 : -4, hx = q.half[0] * W * px, hy = q.half[1] * W * px; q.out = q.sx + hx < edge + (on ? hx : 0) || q.sx - hx > w - edge - (on ? hx : 0) || q.sy + hy < edge + (on ? hy : 0) || q.sy - hy > h - edge - (on ? hy : 0); busy ||= q.out; }
      if (busy) { for (const q of list) if (q.out) { const e = signOf(q.key, q.color || colorOf(q.tag)); if (e.called !== q.name) { e.called = q.name; e.name.replaceChildren(plain(q.name)); } const src = q.face || (q.color ? picture(FLAG, q.color) : ''); if (e.src !== src) { e.src = src; e.img.hidden = !src; e.img.className = q.photo ? 'photo' : q.color ? 'flag' : ''; if (src) e.img.src = src; } if (e.box.hidden) { e.box.hidden = false; e.x = NaN; e.w = e.box.offsetWidth; e.h = e.box.offsetHeight; room.at = -1e9; } } measure(now); }
      const walls = room.walls.slice(), seenKeys = new Set();
      for (const q of list) {
        seenKeys.add(q.key); const e = signs.get(q.key); if (!e) continue; if (!q.out) { e.box.hidden = true; continue; }
        const n = Math.round(Math.hypot(q.x - G.me.x, q.y - G.me.y + .9)), text = t('{{n}} бл.', { n }); if (e.said !== text) { e.said = text; e.far.dataset.far = text; }
        const dx = q.sx - room.w / 2, dy = q.sy - room.h / 2; e.dir = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8; const [x, y] = seat(e, dx, dy, walls), k = Number.isNaN(e.x) ? 1 : 1 - Math.exp(-dt * 14); e.x = k === 1 ? x : e.x + (x - e.x) * k; e.y = k === 1 ? y : e.y + (y - e.y) * k;
        const odd = e.dir % 2, ax = Math.round(Math.cos(e.dir * Math.PI / 4)), ay = Math.round(Math.sin(e.dir * Math.PI / 4)), off = odd ? 0 : 8; e.box.style.transform = `translate(${Math.round(e.x - e.w / 2)}px, ${Math.round(e.y - e.h / 2)}px)`; e.tip.className = odd ? 'slant' : ''; e.tip.style.transform = `translate(${Math.round(e.w / 2 + ax * (e.w / 2 + off)) - 7}px, ${Math.round(e.h / 2 + ay * (e.h / 2 + off)) - 7}px) rotate(${Math.floor(e.dir / 2) * 90}deg)`;
      }
      for (const [key, e] of signs) if (!seenKeys.has(key)) { e.box.remove(); signs.delete(key); }
    }

    function meet(o, info) { const photo = info.id && window.osyCoop?.picture?.(info.id); if (typeof photo === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,[\w+/=]+$/.test(photo)) { o.face = photo; o.photo = true; } else window.osySkin?.face(info.skin || window.osySkin.starter(o.name)).then(url => { o.face = url; }).catch(() => {}); }
    let greeted = false;
    return {
      open, shut, isOpen, say, heard, mark, marked, drawMarks, point, meet, line, color: colorOf, focus: () => input.focus(), icon: () => picture(BUBBLE, '#ffffff'),
      hello() { if (greeted) return; greeted = true; line('', t('T: чат. G: метка для друга. H: перенестись к другу. Q рядом с другом: отдать предмет')); },
      stale(o) { if (o.warned) return; o.warned = true; line('', o.fresh ? t('У {{name}} не последняя версия лаунчера. Мобы и порталы заработают вместе, когда лаунчер обновят', { name: o.name }) : t('У {{name}} старая версия лаунчера. Чат и новинки заработают, когда лаунчер обновят', { name: o.name })); },
      gone(tag) { marks.delete(tag); }, clear() { marks.clear(); }, marks: () => [...marks.values()],
      close() { for (const id of timers) clearTimeout(id); timers.clear(); },
      state: () => ({ open: isOpen(), lines: [...log.children].map(p => p.textContent.replaceAll('\u2060', '')), shown: [...log.children].filter(p => !p.classList.contains('old')).length, ways: [...signs].filter(([, e]) => !e.box.hidden).map(([key, e]) => ({ key, name: e.called, far: e.said, dir: e.dir, x: Math.round(e.x), y: Math.round(e.y), w: e.w, h: e.h, face: !!e.src })), marks: marks.size, walls: room.walls }),
    };
  }
  window.osyTogether = { create, clean, LONG };
})();
