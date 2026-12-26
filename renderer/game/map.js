(() => {
  const PART = 32, ZOOMS = [1, 1.5, 2, 3, 4, 6, 8], SKY = { over: ['#7db8ec', '#cfe6f6'], nether: ['#3a1418', '#2a0c12'], end: ['#1a1430', '#2c2146'] };

  function create(G, root) {
    const { t } = G, box = document.createElement('div'); box.className = 'game-map'; box.hidden = true;
    box.innerHTML = `<div class="game-map-box" role="dialog" aria-label="${t('Карта')}"><header><h2>${t('Карта')}</h2><p></p><button class="ghost" data-map="out" title="${t('Отдалить')}" aria-label="${t('Отдалить')}">−</button><button class="ghost" data-map="in" title="${t('Приблизить')}" aria-label="${t('Приблизить')}">+</button><button class="ghost" data-map="me">${t('Где я')}</button><button class="ghost" data-map="close">${t('Закрыть')}</button></header><div class="game-map-view"><canvas></canvas></div></div>`;
    root.append(box); const canvas = box.querySelector('canvas'), view = box.querySelector('.game-map-view'), info = box.querySelector('p'), FINE = window.osyFine;
    const strips = new Map(); let cx = 0, cy = 0, z = 3, raf = 0, drag = null, over = null, font = '';

    function paint(k) {
      const s = G.strip(k), c = document.createElement('canvas'); c.width = PART; c.height = G.rows(); const g = c.getContext('2d'), img = g.createImageData(PART, c.height), d = img.data, free = G.free();
      for (let i = 0; i < s.tile.length; i++) { const n = s.tile[i], wall = s.back[i]; if (!n && !wall) continue; const v = n ? G.color(n, i < PART || !s.tile[i - PART], !free && !s.placed[i]) : G.color(wall, false, false), dim = n ? 1 : .42, p = i * 4; d[p] = v[0] * dim; d[p + 1] = v[1] * dim; d[p + 2] = v[2] * dim; d[p + 3] = 255; }
      g.putImageData(img, 0, 0); return c;
    }
    const clampY = () => { const h = canvas.osyH || 1, half = h / z / 2, rows = G.rows(); cy = rows <= half * 2 ? rows / 2 : Math.max(half, Math.min(rows - half, cy)); };
    const at = e => { const b = canvas.getBoundingClientRect(); return { x: (e.clientX - b.left - b.width / 2) / z + cx, y: (e.clientY - b.top - b.height / 2) / z + cy }; };
    const seen = x => { const s = G.span(); return !s || (x >= s[0] && x < s[1]); };

    function frame() {
      raf = 0; if (box.hidden || !box.isConnected) return; raf = requestAnimationFrame(frame);
      const w = Math.floor(view.clientWidth), h = Math.floor(view.clientHeight), dpr = window.devicePixelRatio || 1; if (w < 2 || h < 2) return; if (canvas.osyW !== w || canvas.osyH !== h || canvas.osyD !== dpr) { FINE.stage(canvas, w, h, 1); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; } clampY();
      const g = canvas.getContext('2d'), x0 = cx - w / z / 2, y0 = cy - h / z / 2, X = x => (x - x0) * z, Y = y => (y - y0) * z, sky = g.createLinearGradient(0, Y(0), 0, Y(70)), [a, b] = SKY[G.dim()] || SKY.over; sky.addColorStop(0, a); sky.addColorStop(1, b); g.globalAlpha = 1; g.fillStyle = sky; g.fillRect(0, 0, w, h);
      const start = performance.now(), mid = Math.floor(cx / PART), want = []; for (let k = Math.floor(x0 / PART); k * PART < x0 + w / z; k++) want.push(k); want.sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid)); g.imageSmoothingEnabled = false; const span = G.span();
      for (const k of want) { if (span && ((k + 1) * PART <= span[0] || k * PART >= span[1])) continue; let c = strips.get(k); if (!c) { if (performance.now() - start > 8) continue; strips.set(k, c = paint(k)); } const l = Math.round(X(k * PART) * dpr) / dpr, r = Math.round(X((k + 1) * PART) * dpr) / dpr; g.drawImage(c, l, Y(0), r - l, G.rows() * z); }
      g.imageSmoothingEnabled = true; if (strips.size > 400) for (const k of strips.keys()) { if (!want.includes(k)) strips.delete(k); if (strips.size < 300) break; }
      g.fillStyle = 'rgba(12,13,18,.94)'; if (Y(G.rows()) < h) g.fillRect(0, Y(G.rows()), w, h); if (Y(0) > 0 && G.dim() === 'nether') g.fillRect(0, 0, w, Y(0));
      font ||= getComputedStyle(box.querySelector('h2')).fontFamily; g.font = `600 12px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (span) for (const [l, r] of [[0, Math.min(w, X(span[0]))], [Math.max(0, X(span[1])), w]]) if (r > l) { g.fillStyle = '#15171d'; g.fillRect(l, 0, r - l, h); if (r - l > 170) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText(t('Здесь вы ещё не были'), (l + r) / 2, h / 2); } }
      const me = G.me(), mx = X(me.x), my = Y(me.y); for (const m of G.marks()) { const x = X(m.x), y = Y(m.y); if (x < -60 || x > w + 60 || !seen(m.x)) continue; const tw = g.measureText(m.name).width + 12, top = Math.max(4, y - (Math.abs(x - mx) < 60 && Math.abs(y - my) < 60 ? 66 : 36)); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, top + 18); g.lineTo(x, y - 3); g.stroke(); g.fillStyle = 'rgba(14,16,22,.86)'; g.beginPath(); g.roundRect(x - tw / 2, top, tw, 19, 3); g.fill(); g.fillStyle = m.color; g.fillRect(x - tw / 2, top + 16, tw, 3); g.beginPath(); g.arc(x, y - 2, 3.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(m.name, x, top + 8.5); }
      if (mx > 0 && mx < w) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my - 14, 22 + Math.sin(performance.now() / 260) * 1.6, 0, 7); g.stroke(); G.figure(g, mx, my); } else { const d = mx <= 0 ? -1 : 1, x = d < 0 ? 14 : w - 14; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + d * 8, h / 2); g.lineTo(x - d * 6, h / 2 - 10); g.lineTo(x - d * 6, h / 2 + 10); g.fill(); }
      const p = over || me; info.textContent = t('Вправо: {{x}}, высота: {{y}}', { x: Math.floor(p.x), y: G.rows() - Math.floor(p.y) }) + (G.free() ? '. ' + t('Щёлкните, чтобы перенестись') : '');
    }
    function zoom(step, p) { const k = ZOOMS.indexOf(z), n = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, k + step))]; if (n === z) return; if (p) { cx = p.x + (cx - p.x) * z / n; cy = p.y + (cy - p.y) * z / n; } z = n; }
    const center = () => { const m = G.me(); cx = m.x; cy = m.y - 6; };
    function open() { strips.clear(); center(); over = drag = null; box.hidden = false; z = ZOOMS.find(v => v * G.rows() >= view.clientHeight) || 8; G.sound('page'); if (!raf) raf = requestAnimationFrame(frame); }
    function close() { if (box.hidden) return; box.hidden = true; strips.clear(); G.sound('page'); G.focus(); }
    box.addEventListener('click', e => { const what = e.target.closest('[data-map]')?.dataset.map; if (what === 'close' || e.target === box) close(); else if (what === 'me') center(); else if (what) zoom(what === 'in' ? 1 : -1); if (what && what !== 'close') G.focus(); });
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1, at(e)); }, { passive: false });
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, cx, cy, far: 0 }; try { canvas.setPointerCapture(e.pointerId); } catch {} });
    canvas.addEventListener('pointermove', e => { over = at(e); if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far = Math.max(drag.far, Math.hypot(dx, dy)); if (drag.far > 4) { cx = drag.cx - dx / z; cy = drag.cy - dy / z; } });
    canvas.addEventListener('pointerleave', () => { over = null; });
    canvas.addEventListener('pointerup', e => { const d = drag; drag = null; if (d && d.far <= 4 && e.button === 0 && G.free()) { const p = at(e); close(); G.go(Math.floor(p.x), Math.floor(p.y)); } });
    function key(k) { if (box.hidden) return false; if (k === 'escape' || k === 'm') close(); else if (k === '-' || k === '_') zoom(-1); else if (k === '=' || k === '+') zoom(1); else if (k === 'a' || k === 'arrowleft') cx -= 60 / z; else if (k === 'd' || k === 'arrowright') cx += 60 / z; else if (k === 'w' || k === 'arrowup') cy -= 60 / z; else if (k === 's' || k === 'arrowdown') cy += 60 / z; return true; }
    return { open, close, key, isOpen: () => !box.hidden, state: () => ({ open: !box.hidden, x: cx, y: cy, z, strips: strips.size }) };
  }
  window.osyGameMap = { create };
})();
