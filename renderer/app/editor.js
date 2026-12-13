// Редактор скина: развёртка, кисти, фигура.
// [название, ширина, высота, глубина, u, v] — раскладка текстуры 64×64
const PARTS = [
  ['Голова', 8, 8, 8, 0, 0], ['Голова · слой', 8, 8, 8, 32, 0],
  ['Тело', 8, 12, 4, 16, 16], ['Тело · слой', 8, 12, 4, 16, 32],
  ['Правая рука', 4, 12, 4, 40, 16], ['Правая рука · слой', 4, 12, 4, 40, 32],
  ['Левая рука', 4, 12, 4, 32, 48], ['Левая рука · слой', 4, 12, 4, 48, 48],
  ['Правая нога', 4, 12, 4, 0, 16], ['Правая нога · слой', 4, 12, 4, 0, 32],
  ['Левая нога', 4, 12, 4, 16, 48], ['Левая нога · слой', 4, 12, 4, 0, 48],
];
const faces = (w, h, d, u, v) => [
  ['сверху', u + d, v, w, d], ['снизу', u + d + w, v, w, d], ['справа', u, v + d, d, h],
  ['спереди', u + d, v + d, w, h], ['слева', u + d + w, v + d, d, h], ['сзади', u + d + w + d, v + d, w, h],
];
let REG = [], regSlim = null;
function skinRegions() {
  const slim = $('#variant').value === 'slim';
  if (slim === regSlim) return false;
  regSlim = slim;
  REG = PARTS.flatMap(([n, w, ...g]) => faces(slim && n.includes('рука') ? 3 : w, ...g).map(([f, x, y, fw, fh]) => ({ n, f, x, y, w: fw, h: fh })));
  return true;
}
skinRegions();
const regionAt = (x, y) => REG.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);

const cv = $('#cv'), cx = cv.getContext('2d', { willReadFrequently: true });
const gc = $('#grid'), g = gc.getContext('2d'), K = 8;
let skinLoaded = '', skinFigure = null;
// Что раскрашиваем: всё, тело или верхний слой (шапка, куртка, рукава).
let skinGrid = true, skinLayer = 'all', skinMirror = false;
const canPaint = r => skinLayer === 'all' || r.n.includes('слой') === (skinLayer === 'wear');
let down = false; const undo = [], redo = [];

function drawGrid() {
  g.clearRect(0, 0, 512, 512);
  if (!skinGrid && skinLayer === 'all') return;
  g.fillStyle = 'rgba(20,21,24,.78)'; g.fillRect(0, 0, 512, 512);
  const open = REG.filter(canPaint);
  open.forEach(r => g.clearRect(r.x * K, r.y * K, r.w * K, r.h * K));
  if (!skinGrid) return;
  g.font = '11px Bahnschrift, "Segoe UI", sans-serif';
  open.forEach(r => {
    const layer = r.n.includes('слой');
    g.strokeStyle = layer ? 'rgba(236,234,228,.28)' : 'rgba(236,234,228,.8)';
    g.strokeRect(r.x * K + .5, r.y * K + .5, r.w * K - 1, r.h * K - 1);
    if (r.f !== 'спереди') return;
    const name = partName(r), wide = g.measureText(name).width + 8, left = Math.min(r.x * K + 1, 511 - wide);
    g.fillStyle = 'rgba(20,21,24,.72)'; g.fillRect(left, r.y * K + 1, wide, 17);
    g.fillStyle = '#fff'; g.fillText(name, left + 4, r.y * K + 14);
  });
}
let previewTimer;
function preview() {
  if (skinRegions()) drawGrid();
  if (skinFigure) { skinFigure.shape(regSlim); skinFigure.refresh(); return; }
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => { window.osyPlayer.model(cv.toDataURL('image/png'), regSlim); }, 120);
}
$('#variant').addEventListener('change', preview);
function loadSkinToEditor(url) {
  return new Promise(resolve => {
  const img = new Image();
  img.onerror = resolve;
  img.onload = () => {
    snap(); cx.imageSmoothingEnabled = false; cx.clearRect(0, 0, 64, 64);
    if (img.height * 2 === img.width) {
      // Старый формат 64×32: левые рука и нога берутся с правых.
      const k = img.width / 64;
      cx.drawImage(img, 0, 0, 64, 32);
      cx.drawImage(img, 0, 16 * k, 16 * k, 16 * k, 16, 48, 16, 16); cx.drawImage(img, 40 * k, 16 * k, 16 * k, 16 * k, 32, 48, 16, 16);
    } else cx.drawImage(img, 0, 0, 64, 64);
    preview(); resolve();
  };
  img.src = url;
  });
}
const pos = e => { const r = gc.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * 64), Math.floor((e.clientY - r.top) / r.height * 64)]; };
const snap = () => { undo.push(cx.getImageData(0, 0, 64, 64)); if (undo.length > 40) undo.shift(); redo.length = 0; syncUndo(); };
const hex = n => n.toString(16).padStart(2, '0');

// ---------- инструменты ----------
const TOOLS = { brush: 'Кисть', fill: 'Заливка', eraser: 'Ластик', pick: 'Пипетка' };
const HOT = { brush: [3, 17], fill: [17.4, 18], eraser: [5, 15], pick: [4, 16] }; // чем касаемся холста
const PALETTE = ['#ffffff', '#c9c9c9', '#808080', '#3a3a3a', '#111111', '#f2c9a5', '#c98f68', '#7a5138', '#d8403a', '#e8803a', '#f2c83f', '#6fae3f', '#2f8f83', '#3b82f6', '#8052c8', '#e585b4'];
let skinTool = 'brush', skinPaint = 'brush', skinSize = 1, recent = [];
try { recent = (JSON.parse(localStorage.getItem('osy-skin-colors')) || []).filter(c => /^#[0-9a-f]{6}$/.test(c)).slice(0, 5); } catch {}

function drawSwatches() {
  const now = $('#color').value, list = [...recent, ...PALETTE.filter(c => !recent.includes(c))];
  $('#swatches').innerHTML = list.map(c => '<button data-color="' + c + '" title="' + c + '" aria-label="' + c + '"' + (c === now ? ' class="on"' : '') + '></button>').join('');
  for (const b of $('#swatches').children) b.style.backgroundColor = b.dataset.color;
}
function syncUndo() { $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length; }
// Курсор — сам инструмент, а его кончик окрашен выбранным цветом.
function toolCursor() {
  const color = $('#color').value, art = document.querySelector('.tool[data-tool="' + skinTool + '"] svg').innerHTML;
  const look = (ink, line, width) => '<g fill="none" stroke="' + line + '" stroke-width="' + width + '" stroke-linejoin="round" stroke-linecap="round">' + art.replace(/class="ink"/g, 'fill="' + ink + '"').replace(/class="solid"/g, 'fill="' + line + '"') + '</g>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="-1 -1 22 22">' + look('#000', '#000', 4) + look(color, '#fff', 1.5) + '</svg>';
  const [hx, hy] = HOT[skinTool].map(v => Math.round((v + 1) / 22 * 30));
  gc.style.cursor = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") ' + hx + ' ' + hy + ', crosshair';
}
function syncTools() {
  const color = $('#color').value;
  $('#skin').style.setProperty('--ink', color);
  document.querySelectorAll('.tool[data-tool]').forEach(b => { b.classList.toggle('on', b.dataset.tool === skinTool); b.setAttribute('aria-pressed', b.dataset.tool === skinTool); });
  document.querySelectorAll('#sizes button').forEach(b => b.classList.toggle('on', +b.dataset.size === skinSize));
  $('#sizes').classList.toggle('off', skinTool === 'fill' || skinTool === 'pick');
  document.querySelectorAll('#skinLayer button').forEach(b => b.classList.toggle('on', b.dataset.layer === skinLayer));
  $('#showgrid').setAttribute('aria-pressed', skinGrid); $('#mirror').setAttribute('aria-pressed', skinMirror);
  skinFigure?.draw();
  $('#toolNow').innerHTML = document.querySelector('.tool[data-tool="' + skinTool + '"] svg').outerHTML + '<b>' + esc(window.osyT(TOOLS[skinTool])) + '</b>' + (skinTool === 'eraser' ? '' : '<i></i>');
  for (const b of $('#swatches').children) b.classList.toggle('on', b.dataset.color === color);
  skinHint(); toolCursor();
}
const partName = r => window.osyT(r.n.replace(' · слой', '')) + (r.n.includes('слой') ? window.osyT(' (одежда)') : '');
function skinHint(r) {
  $('#hover').textContent = r ? window.osyT('{{part}} · {{face}}', { part: partName(r), face: window.osyT(r.f) }) : window.osyT({ brush: 'Рисуйте прямо на фигуре. Правая кнопка берёт цвет', fill: 'Красит грань целиком', eraser: 'Стирает до прозрачного', pick: 'Нажмите на нужный цвет' }[skinTool]);
}
function pickTool(name) { skinTool = name; if (name === 'brush' || name === 'fill') skinPaint = name; syncTools(); }
function setColor(color) {
  $('#color').value = color;
  // Выбрали цвет — значит, дальше рисуют, а не стирают.
  if (skinTool === 'eraser' || skinTool === 'pick') pickTool(skinPaint); else syncTools();
}
function keepColor() {
  const color = $('#color').value;
  if (recent[0] === color || PALETTE.includes(color) || recent.includes(color)) return;
  recent = [color, ...recent].slice(0, 5); localStorage.setItem('osy-skin-colors', JSON.stringify(recent));
  drawSwatches(); syncTools();
}
function colorAt(x, y) { const d = cx.getImageData(x, y, 1, 1).data; return d[3] ? '#' + hex(d[0]) + hex(d[1]) + hex(d[2]) : ''; }

let lastCell = null;
// Та же точка на другой половине фигуры: левая рука отражает правую, правая щека — левую.
function mirrorOf(x, y) {
  const r = regionAt(x, y); if (!r) return null;
  const n = r.n.startsWith('Правая') ? r.n.replace('Правая', 'Левая') : r.n.replace('Левая', 'Правая'), f = { справа: 'слева', слева: 'справа' }[r.f] || r.f;
  const m = REG.find(o => o.n === n && o.f === f);
  return m ? [m.x + m.w - 1 - (x - r.x), m.y + y - r.y] : null;
}
// Мазок по одной грани: на развёртке соседние клетки могут быть другой частью тела.
function dab(px, py) {
  const off = Math.floor((skinSize - 1) / 2), home = regionAt(px, py);
  for (let y = py - off; y < py - off + skinSize; y++) for (let x = px - off; x < px - off + skinSize; x++) {
    const r = regionAt(x, y); if (!r || r !== home || !canPaint(r)) continue;
    for (const [tx, ty] of [[x, y], skinMirror && mirrorOf(x, y)].filter(Boolean)) {
      if (skinTool === 'eraser') cx.clearRect(tx, ty, 1, 1); else { cx.fillStyle = $('#color').value; cx.fillRect(tx, ty, 1, 1); }
    }
  }
}
function paint(x, y) {
  const from = lastCell || [x, y];
  // Быстрый мазок соединяем линией, чтобы между событиями мыши не было дыр.
  const steps = Math.max(Math.abs(x - from[0]), Math.abs(y - from[1]), 1);
  for (let i = 0; i <= steps; i++) dab(Math.round(from[0] + (x - from[0]) * i / steps), Math.round(from[1] + (y - from[1]) * i / steps));
  lastCell = [x, y];
  preview();
}
// Заливка не выходит за грань, по которой щёлкнули, и захватывает близкие оттенки: у скинов почти всегда есть «шум».
function pour(x, y) {
  const spots = [[x, y], skinMirror && mirrorOf(x, y)].filter(Boolean).filter(([px, py]) => { const r = regionAt(px, py); return r && canPaint(r); });
  if (!spots.length) return false;
  const was = cx.getImageData(0, 0, 64, 64);
  if (!spots.map(([px, py]) => flood(px, py)).some(Boolean)) return false;
  undo.push(was); if (undo.length > 40) undo.shift(); redo.length = 0; syncUndo();
  preview();
  return true;
}
function flood(x, y) {
  const r = regionAt(x, y), img = cx.getImageData(r.x, r.y, r.w, r.h), d = img.data, at = (px, py) => (py * r.w + px) * 4, start = at(x - r.x, y - r.y), was = [...d.slice(start, start + 4)];
  const to = [1, 3, 5].map(i => parseInt($('#color').value.slice(i, i + 2), 16)).concat(255);
  if (was.every((v, i) => v === to[i])) return false;
  const same = i => was[3] === 0 ? d[i + 3] === 0 : was.every((v, k) => Math.abs(d[i + k] - v) <= 26) && !to.every((v, k) => d[i + k] === v), next = [[x - r.x, y - r.y]];
  while (next.length) {
    const [px, py] = next.pop(); if (px < 0 || py < 0 || px >= r.w || py >= r.h) continue;
    const i = at(px, py); if (!same(i)) continue;
    to.forEach((v, k) => { d[i + k] = v; });
    next.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
  cx.putImageData(img, r.x, r.y);
  return true;
}
// Подсветка того, что закрасится: сразу и на развёртке, и на фигуре.
function showTip(x, y) {
  const tip = $('#tip'), r = regionAt(x, y), ok = r && canPaint(r);
  tip.hidden = !ok;
  if (!ok) { skinFigure?.tip(null); return; }
  const wide = skinTool === 'brush' || skinTool === 'eraser' ? skinSize : 1, off = Math.floor((wide - 1) / 2), pc = v => v / 64 * 100 + '%';
  // Заливка подсвечивает всю грань, остальные — точку под курсором.
  const x0 = Math.max(r.x, x - off), y0 = Math.max(r.y, y - off);
  const box = skinTool === 'fill' ? [r.x, r.y, r.w, r.h] : [x0, y0, Math.min(r.x + r.w, x - off + wide) - x0, Math.min(r.y + r.h, y - off + wide) - y0];
  ['left', 'top', 'width', 'height'].forEach((side, i) => { tip.style[side] = pc(box[i]); });
  tip.className = skinTool;
  skinFigure?.tip({ rect: box, ink: skinTool === 'eraser' || skinTool === 'pick' ? '#ffffff' : $('#color').value, strength: skinTool === 'fill' ? .4 : skinTool === 'brush' ? .85 : .45 });
}
// Что сделать с точкой, в которую ткнули, — на развёртке или на фигуре. true — дальше тянут мазок.
function pressCell(x, y) {
  if (skinTool === 'pick') { const c = colorAt(x, y); if (c) { setColor(c); sfx.pick(); } return false; }
  if (skinTool === 'fill') { if (pour(x, y)) { keepColor(); sfx.paint(); } return false; }
  lastCell = null; snap(); paint(x, y); sfx.paint();
  if (skinTool === 'brush') keepColor();
  return true;
}
function hoverCell(x, y) {
  const r = regionAt(x, y);
  if (r && canPaint(r)) skinHint(r); else $('#hover').textContent = window.osyT('Здесь рисовать нельзя');
  showTip(x, y);
}
function leaveCells() { $('#tip').hidden = true; skinFigure?.tip(null); skinHint(); }
gc.onmousedown = e => { if (e.button === 0) down = pressCell(...pos(e)); };
gc.onmousemove = e => {
  const cell = pos(e);
  hoverCell(...cell);
  if (down) paint(...cell);
};
gc.onmouseleave = leaveCells;
gc.oncontextmenu = e => { e.preventDefault(); const c = colorAt(...pos(e)); if (c) setColor(c); };
window.onmouseup = () => { down = false; lastCell = null; };

// Фигура: те же инструменты прямо на модели.
let onFigure = false;
try {
  skinFigure = window.osyFigure.create($('#skinModel'), cv, {
    alpha: (x, y) => cx.getImageData(x, y, 1, 1).data[3] > 25,
    layer: () => skinLayer,
    cursor: () => gc.style.cursor,
    grid: () => skinGrid,
    down: (x, y) => { onFigure = pressCell(x, y); },
    drag: (x, y) => { if (onFigure) { dab(x, y); preview(); } },
    up: () => { onFigure = false; lastCell = null; },
    hover: cell => { if (cell) hoverCell(cell.x, cell.y); else leaveCells(); },
    pick: (x, y) => { const c = colorAt(x, y); if (c) { setColor(c); sfx.pick(); } },
  });
} catch (error) { console.warn('Фигура без рисования:', error.message); }
window.osySkinFigure = skinFigure;
$('#figureLeft').onclick = () => skinFigure?.turn(45);
$('#figureRight').onclick = () => skinFigure?.turn(-45);
$('#figureReset').onclick = () => skinFigure?.reset();
$('#skinView').onclick = e => {
  const view = e.target.closest('[data-view]')?.dataset.view; if (!view) return;
  document.querySelector('.skin-grid').dataset.view = view;
  document.querySelectorAll('#skinView button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
};
$('#mirror').onclick = () => { skinMirror = !skinMirror; syncTools(); };
function step(from, to) { if (!from.length) return; to.push(cx.getImageData(0, 0, 64, 64)); cx.putImageData(from.pop(), 0, 0); syncUndo(); preview(); }
window.onkeydown = e => {
  if ($('#skin').hidden || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'color') return;
  if (e.ctrlKey && e.code === 'KeyZ' && !e.shiftKey) step(undo, redo);
  else if (e.ctrlKey && (e.code === 'KeyY' || e.code === 'KeyZ')) step(redo, undo);
  else if (!e.ctrlKey && !e.altKey && !e.metaKey) { const name = { KeyB: 'brush', KeyG: 'fill', KeyE: 'eraser', KeyI: 'pick' }[e.code]; if (name) pickTool(name); else if (e.code === 'KeyM') $('#mirror').click(); }
};
document.querySelector('.tools').addEventListener('click', e => { const name = e.target.closest('[data-tool]')?.dataset.tool; if (name) pickTool(name); });
$('#color').oninput = e => setColor(e.target.value);
$('#swatches').onclick = e => { const c = e.target.closest('[data-color]')?.dataset.color; if (c) setColor(c); };
$('#sizes').onclick = e => { const n = +e.target.closest('[data-size]')?.dataset.size; if (!n) return; skinSize = n; if (skinTool === 'fill' || skinTool === 'pick') pickTool('brush'); else syncTools(); };
$('#skinLayer').onclick = e => { const name = e.target.closest('[data-layer]')?.dataset.layer; if (name) { skinLayer = name; drawGrid(); syncTools(); } };
$('#showgrid').onclick = () => { skinGrid = !skinGrid; drawGrid(); syncTools(); };
$('#undo').onclick = () => step(undo, redo);
$('#redo').onclick = () => step(redo, undo);
$('#clear').onclick = () => { snap(); cx.clearRect(0, 0, 64, 64); preview(); };
$('#base').onclick = () => {
  snap(); cx.clearRect(0, 0, 64, 64); cx.fillStyle = '#b98e6a';
  REG.filter(r => !r.n.includes('слой')).forEach(r => cx.fillRect(r.x, r.y, r.w, r.h));
  preview();
};
$('#sopen').onclick = async () => {
  const url = await call('skin:open');
  if (!url) return;
  await loadSkinToEditor(url);
  $('#skinWear').click();
};
$('#ssave').onclick = () => call('skin:save', cv.toDataURL('image/png'));
$('#supload').onclick = async () => {
  try { await call('skin:upload', { dataUrl: cv.toDataURL('image/png'), variant: $('#variant').value }); say(window.osyT('Скин загружен')); } catch {}
};
drawGrid(); drawSwatches(); syncTools(); syncUndo(); preview();
