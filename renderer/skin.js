(() => {
  const BODY = [
    ['head', 8, 8, 8, 0, 4, 0, 0, 32, 0], ['body', 8, 12, 4, 0, 14, 16, 16, 16, 32],
    ['rightArm', 4, 12, 4, -6, 14, 40, 16, 40, 32], ['leftArm', 4, 12, 4, 6, 14, 32, 48, 48, 48],
    ['rightLeg', 4, 12, 4, -2, 26, 0, 16, 0, 32], ['leftLeg', 4, 12, 4, 2, 26, 16, 48, 0, 48],
  ];
  const el = cls => { const node = document.createElement('div'); node.className = cls; return node; };

  function box(url, S, w, h, d, u, v, grow) {
    const k = S * (1 + grow), cube = el('skin-box');
    const faces = [
      [u + d, v + d, w, h, `translateZ(${d * k / 2}px)`], [u + d + w + d, v + d, w, h, `rotateY(180deg) translateZ(${d * k / 2}px)`],
      [u, v + d, d, h, `rotateY(-90deg) translateZ(${w * k / 2}px)`], [u + d + w, v + d, d, h, `rotateY(90deg) translateZ(${w * k / 2}px)`],
      [u + d, v, w, d, `rotateX(90deg) translateZ(${h * k / 2}px)`], [u + d + w, v, w, d, `rotateX(-90deg) translateZ(${h * k / 2}px)`],
    ];
    for (const [x, y, fw, fh, transform] of faces) {
      const face = el('skin-face'), s = face.style;
      s.width = `${fw * k}px`; s.height = `${fh * k}px`; s.left = `${-fw * k / 2}px`; s.top = `${-fh * k / 2}px`;
      s.backgroundImage = `url("${url}")`; s.backgroundSize = `${64 * k}px ${64 * k}px`; s.backgroundPosition = `${-x * k}px ${-y * k}px`;
      s.transform = transform;
      cube.appendChild(face);
    }
    return cube;
  }

  function mount(host, url, { slim = false, size = 6 } = {}) {
    const key = `${url.length}|${url.slice(-80)}|${slim}|${size}`;
    if (host.osySkinKey === key) return;
    host.osySkinKey = key;
    host.textContent = '';
    host.classList.add('skin-stage');
    const model = el('skin-model');
    model.style.width = `${16 * size}px`; model.style.height = `${32 * size}px`;
    for (const [name, w0, h, d, x, y, u, v, lu, lv] of BODY) {
      const arm = name.endsWith('Arm'), w = arm && slim ? 3 : w0;
      const limb = el(`skin-limb ${name}`), s = limb.style;
      s.left = `${(8 + (arm && slim ? Math.sign(x) * 5.5 : x)) * size}px`; s.top = `${y * size}px`;
      s.transformOrigin = `0 ${-h / 2 * size}px`;
      limb.append(box(url, size, w, h, d, u, v, 0), box(url, size, w, h, d, lu, lv, name === 'head' ? .12 : .08));
      model.appendChild(limb);
    }
    host.appendChild(model);
    let turn = host.osyTurn ?? -24;
    const apply = () => { host.osyTurn = turn; model.style.transform = `rotateX(-6deg) rotateY(${turn}deg)`; };
    apply();
    host.onpointerdown = e => { host.setPointerCapture(e.pointerId); const from = e.clientX, base = turn; host.onpointermove = m => { turn = base + (m.clientX - from) * .8; apply(); }; };
    host.onpointerup = host.onpointercancel = () => { host.onpointermove = null; };
  }

  const images = new Map();
  function load(url) {
    if (!images.has(url)) {
      if (images.size > 60) images.clear();
      images.set(url, new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url; }));
    }
    return images.get(url);
  }
  const FRONT = slim => { const a = slim ? 3 : 4, x = slim ? 1 : 0; return [[8,8,8,8,4,0],[20,20,8,12,4,8],[44,20,a,12,x,8],[36,52,a,12,12,8],[4,20,4,12,4,20],[20,52,4,12,8,20],[40,8,8,8,4,0],[20,36,8,12,4,8],[44,36,a,12,x,8],[52,52,a,12,12,8],[4,36,4,12,4,20],[4,52,4,12,8,20]]; };
  const TWIN = [[4, 16, 16, 32, 4, 4], [8, 16, 16, 32, 4, 4], [0, 20, 24, 32, 4, 12], [4, 20, 16, 32, 4, 12], [8, 20, 8, 32, 4, 12], [12, 20, 16, 32, 4, 12], [44, 16, -8, 32, 4, 4], [48, 16, -8, 32, 4, 4], [40, 20, 0, 32, 4, 12], [44, 20, -8, 32, 4, 12], [48, 20, -16, 32, 4, 12], [52, 20, -8, 32, 4, 12]];
  function unfold(img) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, old = h * 2 === w, c = document.createElement('canvas'); c.osyRaw = true; c.width = c.height = 64;
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, w, h, 0, 0, 64, old ? 32 : 64); if (!old) return c;
    const data = g.getImageData(0, 0, 64, 64), d = data.data, at = (x, y) => (y * 64 + x) * 4;
    for (const [sx, sy, dx, dy, wide, high] of TWIN) for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) d.copyWithin(at(sx + dx + wide - 1 - x, sy + dy + y), at(sx + x, sy + y), at(sx + x, sy + y) + 4);
    let solid = true; for (let y = 0; y < 32 && solid; y++) for (let x = 32; x < 64; x++) if (d[at(x, y) + 3] < 128) { solid = false; break; }
    if (solid) for (let y = 0; y < 16; y++) d.fill(0, at(32, y), at(63, y) + 4);
    g.putImageData(data, 0, 0); return c;
  }
  async function flat(canvas, url, slim = false) {
    const img = unfold(await load(url)), c = canvas.getContext('2d');
    canvas.width = 16; canvas.height = 32; c.imageSmoothingEnabled = false;
    FRONT(slim).forEach(([sx, sy, w, h, dx, dy]) => c.drawImage(img, sx, sy, w, h, dx, dy, w, h));
  }
  async function face(url, size = 64) {
    const img = unfold(await load(url)), canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.width = canvas.height = size; c.imageSmoothingEnabled = false;
    c.drawImage(img, 8, 8, 8, 8, 0, 0, size, size); c.drawImage(img, 40, 8, 8, 8, 0, 0, size, size);
    return canvas.toDataURL();
  }

  const made = {};
  function starter(name) {
    if (made[name]) return made[name];
    let h = 7; for (const ch of String(name)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
    const pick = (list, shift) => list[(h >>> shift) % list.length];
    const skin = pick(['#e0b08d', '#c98f68', '#a5714c', '#7a5138'], 1), hair = pick(['#3d2a1d', '#6b4a2a', '#1f1c1f', '#a5763a', '#7d3b2b'], 5), shirt = pick(['#3f8f88', '#b0553f', '#5a6fb0', '#7a9a44', '#8b5a96', '#c29036'], 9), legs = pick(['#3a4470', '#4b4238', '#2f3b3c'], 13);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d'), fill = (color, x, y, w, hh) => { c.fillStyle = color; c.fillRect(x, y, w, hh); };
    const shade = (x, y, w, hh) => { for (let yy = y; yy < y + hh; yy++) for (let xx = x; xx < x + w; xx++) { const n = Math.sin(xx * 12.9 + yy * 78.2 + h) * 43758.5; fill(`rgba(0,0,0,${(n - Math.floor(n)) * .13})`, xx, yy, 1, 1); } };
    fill(skin, 0, 8, 32, 8); fill(hair, 8, 0, 8, 8); fill(skin, 16, 0, 8, 8);
    fill(hair, 0, 8, 8, 3); fill(hair, 16, 8, 8, 3); fill(hair, 8, 8, 8, 2); fill(hair, 24, 8, 8, 6); fill(hair, 8, 10, 1, 1); fill(hair, 15, 10, 1, 1);
    fill('#f4f2ee', 9, 12, 2, 1); fill('#f4f2ee', 13, 12, 2, 1); fill('#34456b', 10, 12, 1, 1); fill('#34456b', 13, 12, 1, 1); fill('rgba(80,30,20,.45)', 11, 14, 2, 1);
    fill(shirt, 16, 16, 24, 16); fill(skin, 22, 20, 4, 1);
    for (const [x, y] of [[40, 16], [32, 48]]) { fill(skin, x, y, 16, 16); fill(shirt, x, y, 16, 9); }
    for (const [x, y] of [[0, 16], [16, 48]]) { fill(legs, x, y, 16, 16); fill('#4a4a4d', x, y + 13, 16, 3); }
    for (const [x, y, w, hh] of [[0, 0, 32, 16], [16, 16, 24, 16], [40, 16, 16, 16], [32, 48, 16, 16], [0, 16, 16, 16], [16, 48, 16, 16]]) shade(x, y, w, hh);
    for (const [x, y, w, hh] of [[0, 0, 8, 8], [24, 0, 8, 8], [16, 16, 4, 4], [36, 16, 8, 4], [52, 16, 4, 4], [32, 48, 4, 4], [44, 48, 4, 4], [0, 16, 4, 4], [12, 16, 4, 4], [16, 48, 4, 4], [28, 48, 4, 4]]) c.clearRect(x, y, w, hh);
    return made[name] = canvas.toDataURL();
  }
  window.osySkin = { mount, flat, face, starter, load, unfold };
})();
