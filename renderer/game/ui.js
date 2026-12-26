(() => {
  const W = 16, t = (text, vars) => window.osyT ? window.osyT(text, vars) : text, FINE = window.osyFine;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const TABS = [['all', 'Всё'], ['build', 'Блоки'], ['tool', 'Снаряжение'], ['food', 'Еда'], ['red', 'Механизмы'], ['color', 'Цвета']];

  function create(G, $) {
    const I = window.osyItems, { inv, armor, same, stackOf, sound } = G, bag = $('.game-inv'), side = $('.game-side'), cursorBox = $('.game-cursor'), bar = $('.game-bar');
    let cursor = null, view = { kind: '' }, tab = 'all', query = '', palette = 'all', need = '';

    function face(b, item) {
      const img = G.itemArt(item); if (!img) return;
      const [c, g] = FINE.sheet(W, W, 2 * (window.devicePixelRatio || 1)); g.drawImage(img, 0, 0); b.append(c); if (item.ench) b.classList.add('magic');
    }
    function slot(item, k, on) {
      const b = el('button', 'game-slot' + (on ? ' on' : '')); b.dataset.k = k; b.title = item ? G.describe(item) : ''; b.setAttribute('aria-label', item ? `${G.label(item)}: ${item.n}` : t('Пусто')); face(b, item);
      if (item && stackOf(item) > 1 && (G.mode() === 'survival' || item.id) && item.n > 1) b.append(el('span', '', item.n));
      const top = item?.id && I.ITEMS[item.id].dur; if (top && item.dmg) { const line = el('em'); line.style.setProperty('--left', Math.max(.04, 1 - item.dmg / top)); b.append(line); } return b;
    }
    function click(list, k, e, { fits = () => true, sent, take = false, done } = {}) {
      const here = list[k];
      if (e.shiftKey && here && !cursor) { const left = sent(here); if (left) here.n = left; else list[k] = null; }
      else if (take) { if (here && (!cursor || (same(cursor, here) && cursor.n + here.n <= stackOf(here)))) { if (cursor) cursor.n += here.n; else cursor = here; list[k] = null; } }
      else if (e.button === 2) { if (cursor && fits(cursor) && (!here || same(here, cursor)) && (here?.n || 0) < stackOf(cursor)) { if (!here) list[k] = { ...cursor, n: 0 }; list[k].n++; if (--cursor.n <= 0) cursor = null; } else if (!cursor && here) { const half = Math.ceil(here.n / 2); cursor = { ...here, n: half }; here.n -= half; if (!here.n) list[k] = null; } }
      else if (cursor && here && same(here, cursor)) { const add = Math.min(cursor.n, stackOf(here) - here.n); here.n += add; cursor.n -= add; if (!cursor.n) cursor = null; }
      else if (!cursor || fits(cursor)) { list[k] = cursor; cursor = here; }
      sound('slot'); done?.(); G.changed(); draw();
    }
    function pour(item, list, from = 0, to = list.length, ok = () => true) {
      let n = item.n; for (const join of [true, false]) for (let j = from; j < to && n > 0; j++) if (ok(j) && (join ? same(list[j], item) && list[j].n < stackOf(item) : !list[j])) { const add = Math.min(n, stackOf(item) - (list[j]?.n || 0)); if (list[j]) list[j].n += add; else list[j] = { ...item, n: add }; n -= add; } return n;
    }
    function wire(b, list, k, o = {}) { b.onclick = e => click(list, k, e, o); b.oncontextmenu = e => { e.preventDefault(); click(list, k, { button: 2, shiftKey: false }, o); }; return b; }
    const fromBag = k => item => { const it = I.ITEMS[item.id]; if (view.pour) { const left = view.pour(item); if (left < item.n) return left; } if (it?.armor && !armor[it.slot]) { armor[it.slot] = item; G.worn(); return 0; } return k < 9 ? pour(item, inv, 9, inv.length) : pour(item, inv, 0, 9); };

    let shownPick = ''; const pickName = $('.game-pick');
    function namePick() { const item = inv[G.pick()], text = item ? G.label(item) : '', k = G.pick() + text; if (k === shownPick) return; const first = !shownPick; shownPick = k; pickName.textContent = first ? '' : text; pickName.classList.remove('on'); void pickName.offsetWidth; if (text && !first) pickName.classList.add('on'); }
    function drawBar() { namePick(); bar.replaceChildren(...inv.slice(0, 9).map((s, k) => { const b = slot(s, k, k === G.pick()); b.onclick = () => { G.choose(k); G.focus(); }; b.append(el('i', '', k + 1)); return b; })); }

    function drawCursor() { cursorBox.hidden = !cursor; cursorBox.replaceChildren(); if (cursor) cursorBox.append(slot(cursor, -1)); }
    function draw() {
      if (bag.hidden) return; const make = (from, to) => inv.slice(from, to).map((s, j) => wire(slot(s, from + j, from + j === G.pick()), inv, from + j, { sent: fromBag(from + j) }));
      $('.game-main').replaceChildren(...make(9, inv.length)); $('.game-hot').replaceChildren(...make(0, 9));
      const wear = $('.game-wear'); wear.hidden = !G.wild; if (G.wild) { wear.querySelector('.game-armor').replaceChildren(...armor.map((s, k) => { const b = wire(slot(s, k), armor, k, { fits: q => I.ITEMS[q.id]?.slot === k, sent: q => pour(q, inv), done: G.worn }); if (!s) b.classList.add('ghost' + k); return b; })); wear.querySelector('small').textContent = G.guard() ? t('Броня: {{n}} из 20', { n: G.guard() }) : t('Место для брони'); drawFigure(wear.querySelector('canvas')); }
      const all = $('.game-all-wrap'); all.hidden = G.mode() !== 'creative'; if (!all.hidden) drawPalette();
      drawCursor(); (PANES[view.kind] || PANES.craft)();
    }
    function drawFigure(canvas) { const m = G.model(); if (!m) return; const g = canvas.osyD ? canvas.getContext('2d') : (FINE.stage(canvas, 44, 58, 2), canvas.getContext('2d')); g.clearRect(0, 0, canvas.width, canvas.height); window.osyMini.draw(g, m, 22, 56, { dir: 1, face: window.osyMini.MOODS.happy }); }
    function drawPalette() {
      const grid = $('.game-all'), stamp = palette + '|' + query + '|' + window.osyLocale?.(); if (grid.osyStamp === stamp) return; grid.osyStamp = stamp; const q = query.trim().toLowerCase();
      const list = G.everything().filter(([item, group]) => (palette === 'all' || group === palette) && (!q || G.label(item).toLowerCase().includes(q)));
      grid.replaceChildren(); let n = 0; const more = () => { for (const [item] of list.slice(n, n += 90)) { const b = slot(item, -1); b.querySelector('span')?.remove(); b.onclick = e => { if (e.shiftKey) pour({ ...item }, inv, 0, inv.length); else cursor = cursor ? null : { ...item }; sound('pick'); G.changed(); draw(); }; grid.append(b); } }; more(); grid.onscroll = () => { if (n < list.length && grid.scrollTop + grid.clientHeight > grid.scrollHeight - 160) more(); };
    }

    const rows = new Map(), title = (text, back) => { const h = el('h2', '', text); if (back) h.prepend(back); return h; };
    const PANES = {
      craft() {
        side.hidden = G.mode() !== 'survival'; if (side.hidden) return; const near = G.nearTable(), brew = view.at === 'brew', close = r => !r.at || !G.wild || (r.at === 'table' ? near : G.nearTable(r.at));
        if (side.dataset.pane !== 'craft') {
          side.dataset.pane = 'craft'; const box = el('div', 'game-find'), input = el('input'); input.type = 'search'; input.placeholder = t('Найти рецепт'); input.value = need; input.oninput = () => { need = input.value; list.scrollTop = 0; PANES.craft(); }; input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { input.blur(); G.focus(); } }; box.append(input);
          const tabs = el('div', 'game-tabs'); for (const [k, name] of TABS) { const b = el('button', '', t(name)); b.dataset.tab = k; b.onclick = () => { tab = k; list.scrollTop = 0; sound('slot'); PANES.craft(); }; tabs.append(b); } const list = el('div', 'game-recipes'); list.onscroll = () => { if (list.scrollTop + list.clientHeight > list.scrollHeight - 200) PANES.craft(list.childElementCount + 40); }; side.replaceChildren(el('h2'), box, tabs, el('p', 'game-hint'), list);
        }
        const list = side.querySelector('.game-recipes'), q = need.trim().toLowerCase(), more = arguments[0] || 40; side.querySelector('h2').textContent = brew ? t('Варочная стойка') : near && G.wild ? t('Верстак') : t('Мастерская'); side.querySelector('.game-hint').hidden = near || brew || !G.wild; side.querySelector('.game-hint').textContent = t('Для большинства вещей встаньте рядом с верстаком'); side.querySelectorAll('.game-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); side.querySelector('.game-tabs').hidden = !G.wild || brew; side.querySelector('.game-find').hidden = !G.wild;
        const have = G.stock(), ready = r => close(r) && r.need.every(([what, n]) => have(what) >= n), some = r => r.need.some(([what]) => have(what) > 0);
        const sorted = G.recipes.map((r, k) => [r, k]).filter(([r]) => brew ? r.at === 'brew' : (tab === 'all' || r.kind === tab) && (!q || G.label(r.item).toLowerCase().includes(q))).map(([r, k]) => [r, k, ready(r) ? 2 : some(r) ? 1 : 0]).sort((a, b) => b[2] - a[2] || a[1] - b[1]).slice(0, more);
        list.replaceChildren(...sorted.map(([r, , can]) => {
          let b = rows.get(r); if (!b) { b = el('button', 'game-recipe'); const icon = el('span', 'game-slot'); face(icon, r.item); if (r.item.n > 1) icon.append(el('span', '', r.item.n)); const text = el('div'); text.append(el('b', '', G.label(r.item)), el('small')); b.append(icon, text); b.onclick = e => { let n = e.shiftKey ? 64 : 1, ok = false; while (n-- > 0 && G.craft(r)) ok = true; if (ok) sound('craft'); }; rows.set(r, b); }
          b.disabled = can !== 2; b.querySelector('b').textContent = G.label(r.item); const line = b.querySelector('small'); line.replaceChildren(); r.need.forEach(([what, n], k) => { const got = have(what), s = el('span', got < n ? 'short' : '', `${G.partName(what)} ${Math.min(got, n)}/${n}`); if (k) line.append(' · '); line.append(s); }); if (!close(r)) { const s = el('span', 'short', r.at === 'brew' ? t('нужна варочная стойка') : t('нужен верстак')); line.append(' · ', s); } return b;
        })); if (!sorted.length) list.append(el('p', 'game-tip', t('Ничего не нашлось')));
      },
      chest() {
        side.hidden = false; if (side.dataset.pane !== 'chest') { side.dataset.pane = 'chest'; side.replaceChildren(title(view.title), el('div', 'game-grid game-box')); }
        const items = view.items, o = { sent: q => pour(q, inv), done: view.save }; side.querySelector('.game-box').replaceChildren(...items.map((s, k) => wire(slot(s, k), items, k, o))); view.pour = q => { const left = pour(q, items); view.save(); return left; };
      },
      furnace() {
        side.hidden = false; const f = view.box(); if (!f) return G.shut();
        if (side.dataset.pane !== 'furnace') { side.dataset.pane = 'furnace'; const row = el('div', 'game-oven'); for (const c of ['in', 'flame', 'fuel', 'arrow', 'out']) row.append(el('div', 'oven-' + c)); side.replaceChildren(title(t('Печь')), row, el('p', 'game-tip', t('Сверху — что плавить или жарить, снизу — топливо: уголь, дерево, палки'))); }
        const list = view.items, o = { in: { fits: q => !!G.smelts(q) }, fuel: { fits: q => G.burns(q) > 0 }, out: { take: true, done: () => { view.save(); view.taken?.(); } } }; [['in', 0], ['fuel', 1], ['out', 2]].forEach(([c, k]) => side.querySelector('.oven-' + c).replaceChildren(wire(slot(list[k], k), list, k, { sent: q => { if (k === 2) view.taken?.(); return pour(q, inv); }, done: view.save, ...o[c] })));
        PANES.heat(); view.pour = q => { let left = q.n; if (G.smelts(q)) left = pour(q, list, 0, 1); if (left && G.burns(q)) left = pour({ ...q, n: left }, list, 1, 2); view.save(); return left; };
      },
      heat() { const f = view.box?.(); if (!f || side.dataset.pane !== 'furnace') return; side.querySelector('.oven-flame').style.setProperty('--k', f.max ? Math.max(0, f.burn / f.max) : 0); side.querySelector('.oven-arrow').style.setProperty('--k', Math.min(1, (f.cook || 0) / I.SMELT_TIME)); },
      trade() {
        side.hidden = false; side.dataset.pane = 'trade'; const box = el('div', 'game-spells'); for (const o of G.offers()) { const b = el('button', 'game-recipe'), icon = el('span', 'game-slot'), text = el('div'); face(icon, o.item); if (o.item.n > 1) icon.append(el('span', '', o.item.n)); const [[a, n]] = o.need; text.append(el('b', '', G.label(o.item)), el('small', o.can ? '' : 'short', `${G.partName(a)} × ${n}`)); b.append(icon, text); b.disabled = !o.can; b.onclick = () => G.deal(o); box.append(b); }
        side.replaceChildren(title(G.trader() || t('Торговля')), el('p', 'game-hint', t('Платят изумрудами. Их дают за урожай, уголь, кожу и книги')), box);
      },
      enchant() {
        side.hidden = false; side.dataset.pane = 'enchant'; const item = inv[G.pick()], list = G.spells(item), box = el('div', 'game-spells');
        for (const s of list) { const b = el('button', 'game-recipe'), icon = el('span', 'game-slot magic'); face(icon, item); const text = el('div'); text.append(el('b', '', `${s.name} ${'I'.repeat(s.level).replace('IIIII', 'V').replace('IIII', 'IV')}`), el('small', s.can ? '' : 'short', t('Уровни: {{n}}, лазурит: {{m}}', { n: s.cost, m: s.blue }))); b.append(icon, text); b.disabled = !s.can; b.onclick = () => { G.enchant(s); draw(); }; box.append(b); }
        side.replaceChildren(title(t('Зачаровывание')), el('p', 'game-hint', item && list.length ? t('В руке: {{name}}', { name: G.label(item) }) : t('Возьмите в руку инструмент, оружие или броню')), box, el('p', 'game-tip', t('Опыт дают руда, мобы, плавка и животные. Книжные полки рядом открывают сильные чары')));
      },
      anvil() {
        side.hidden = false; side.dataset.pane = 'anvil'; const fix = G.repair(), b = el('button', 'primary', t('Починить')); b.disabled = !fix?.can; b.onclick = () => { G.mend(); draw(); };
        side.replaceChildren(title(t('Наковальня')), el('p', 'game-hint', fix ? t('{{name}}: осталось {{n}} из {{all}}', { name: G.label(fix.item), n: fix.left, all: fix.all }) : t('Возьмите в руку повреждённый инструмент или броню')), ...(fix ? [el('p', fix.can ? 'game-tip' : 'game-tip short', t('Нужно: {{what}}', { what: `${G.partName(fix.what)} × ${fix.n}` })), b] : []));
      },
    };
    function open(next = { kind: 'craft' }) { view = next; bag.hidden = false; side.dataset.pane = ''; draw(); }
    function close() { bag.hidden = true; if (cursor) { const c = cursor; cursor = null; if (G.mode() === 'survival') { const left = G.give(c, c.n); if (left) G.toss({ ...c, n: left }); } drawCursor(); } view.shut?.(); view = { kind: '' }; }
    const find = $('.game-all-find'), groups = $('.game-all-tabs'); find.oninput = () => { query = find.value; $('.game-all').scrollTop = 0; drawPalette(); }; find.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { find.blur(); G.focus(); } };
    for (const [k, name] of G.groups) { const b = el('button', k === 'all' ? 'on' : '', t(name)); b.onclick = () => { palette = k; groups.querySelectorAll('button').forEach(q => q.classList.toggle('on', q === b)); $('.game-all').scrollTop = 0; sound('slot'); drawPalette(); }; groups.append(b); }
    bag.addEventListener('pointermove', e => { const r = bag.getBoundingClientRect(); cursorBox.style.transform = `translate(${e.clientX - r.left - 22}px, ${e.clientY - r.top - 22}px)`; });
    bag.addEventListener('pointerdown', e => { if (e.target === bag) G.shut(); }); bag.addEventListener('contextmenu', e => e.preventDefault());
    return { open, close, draw, drawBar, slot, isOpen: () => !bag.hidden, kind: () => view.kind, heat: PANES.heat, holds: () => cursor, at: () => view.at };
  }
  window.osyGameUi = { create };
})();
