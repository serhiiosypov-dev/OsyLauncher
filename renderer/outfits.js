(() => {
  const PARTS = { head: [8, 8, 8, 0, 0, 32, 0], body: [8, 12, 4, 16, 16, 16, 32], armR: [4, 12, 4, 40, 16, 40, 32], armL: [4, 12, 4, 32, 48, 48, 48], legR: [4, 12, 4, 0, 16, 0, 32], legL: [4, 12, 4, 16, 48, 0, 48] };
  const ARMS = ['armR', 'armL'], LEGS = ['legR', 'legL'], SIDES = ['right', 'front', 'left', 'back'];
  function rects(part, layer, slim) {
    let [w, h, d, u, v, lu, lv] = PARTS[part]; if (slim && ARMS.includes(part)) w = 3; if (layer) { u = lu; v = lv; }
    return { top: [u + d, v, w, d], bottom: [u + d + w, v, w, d], right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + d * 2 + w, v + d, w, h] };
  }
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const rgb = c => typeof c === 'string' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c;
  const hex = c => '#' + rgb(c).map(v => clamp(v).toString(16).padStart(2, '0')).join('');
  const mul = (c, k) => rgb(c).map(v => clamp(k > 1 ? v + (255 - v) * (k - 1) : v * k));
  const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return x.map((v, i) => v + (y[i] - v) * k); };
  const lum = c => { const [r, g, b] = rgb(c); return (r * .3 + g * .59 + b * .11) / 255; };
  const grain = (x, y) => { const n = Math.sin(x * 12.9 + y * 78.2) * 43758.5; return n - Math.floor(n); };

  function brush(data, slim, owner) {
    const B = {
      tag: '', slim,
      px(part, layer, face, x, y, color, flat) {
        const [rx, ry, w, h] = rects(part, layer, slim)[face]; if (x < 0 || y < 0 || x >= w || y >= h || color === null || color === undefined) return;
        const at = (ry + y) * 64 + rx + x, i = at * 4; owner[at] = B.tag;
        if (color === '') { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; return; }
        const c = mul(color, 1 + (grain(rx + x, ry + y) - .5) * (flat ? .04 : .11)); data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
      },
      wrap(part, layer, fn) {
        for (const list of [].concat(part)) for (const [f, [, , w, h]] of Object.entries(rects(list, layer, slim))) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const c = typeof fn === 'function' ? fn({ f, x, y, w, h, part: list }) : fn; if (c === null || c === undefined) continue;
          B.px(list, layer, f, x, y, c === '' ? '' : mul(c, ({ top: 1.07, bottom: .74, back: .96, right: .92, left: .92 }[f] || 1) * (SIDES.includes(f) ? 1 - y / h * .1 : 1)));
        }
      },
      art(part, layer, face, x0, y0, rows, colors) { rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch in colors) B.px(part, layer, face, x0 + x, y0 + y, colors[ch], true); })); },
    };
    return B;
  }

  const side = e => SIDES.includes(e.f);
  function shirt(B, color, { sleeve = 4, neck = 1, layer = 0 } = {}) {
    const paint = typeof color === 'function' ? color : () => color;
    B.wrap('body', layer, e => e.f === 'bottom' ? null : neck && e.f === 'front' && e.y < neck && e.x > 1 && e.x < 6 ? null : paint(e));
    B.wrap(ARMS, layer, e => e.f === 'top' ? paint(e) : side(e) && e.y < sleeve ? paint(e) : null);
  }
  function jacket(B, a, c, { long = 0, trim = mul(a, .7), sleeve = 11 } = {}) {
    shirt(B, c, { sleeve: 3 });
    B.wrap('body', 1, e => e.f === 'top' ? a : e.f === 'bottom' ? null : e.f === 'front' && e.x > 2 && e.x < 5 ? null : e.f === 'front' && (e.x === 2 || e.x === 5) ? trim : e.y === 11 ? trim : a);
    B.wrap(ARMS, 1, e => e.f === 'top' ? a : side(e) && e.y < sleeve ? (e.y === sleeve - 1 ? trim : a) : null);
    if (long) B.wrap(LEGS, 1, e => side(e) && e.y < long && !(e.f === 'front' && (e.part === 'legR' ? e.x === 3 : !e.x)) ? a : null);
  }
  const CREEPER = ['kk..kk', 'kk..kk', '..kk..', '.kkkk.', '.k..k.'];
  const TOPS = [
    { id: 'tee', name: 'Футболка', c: ['#4f8fd0', '#ffffff'], draw(B, a) { shirt(B, a); } },
    { id: 'stripes', name: 'Тельняшка', c: ['#f2f0ea', '#33507f'], draw(B, a, c) { shirt(B, e => side(e) && e.y % 3 === 1 ? c : a, { sleeve: 10 }); } },
    { id: 'hoodie', name: 'Худи', c: ['#7a55b0', '#e9e4f2'], draw(B, a, c) { shirt(B, e => side(e) && (e.y > 9 && e.part !== 'body' || e.y === 11) ? mul(a, .78) : a, { sleeve: 11, neck: 0 }); B.art('body', 0, 'front', 1, 0, ['.D..D.', '.c..c.', '.c..c.', '.c..c.', '......', '......', '.DDDD.', 'DddddD', 'DddddD'], { c, D: mul(a, .7), d: mul(a, .86) }); B.wrap('body', 1, e => e.f === 'top' || (side(e) && e.y < (e.f === 'back' ? 3 : 1) && !(e.f === 'front' && e.x > 1 && e.x < 6)) ? mul(a, .9) : null); } },
    { id: 'sweater', name: 'Свитер с узором', c: ['#b23a3a', '#fff6ea'], draw(B, a, c) { shirt(B, e => side(e) && e.y > 2 && e.y < 6 ? ((e.y === 4 ? e.x % 2 : (e.x + 1) % 4 === (e.y === 3 ? 0 : 2)) ? c : a) : side(e) && (e.y === 11 || (e.part !== 'body' && e.y === 10)) ? mul(a, .8) : a, { sleeve: 11, neck: 0 }); } },
    { id: 'plaid', name: 'Клетчатая рубашка', c: ['#b8402e', '#2c2a2e'], draw(B, a, c) { shirt(B, e => { const m = (e.x % 4 === 1) + (e.y % 4 === 2); return m === 2 ? c : m ? mix(a, c, .5) : a; }, { sleeve: 10 }); B.art('body', 0, 'front', 3, 1, ['w', '.', '.', 'w', '.', '.', 'w', '.', '.', 'w'], { w: '#f0e6d4' }); } },
    { id: 'suit', name: 'Костюм с галстуком', c: ['#2d3142', '#b8323a'], draw(B, a, c) { shirt(B, a, { sleeve: 11, neck: 0 }); const v = { w: '#f4f4f2', t: c, l: mul(a, .66), b: '#d8b04a' }; B.art('body', 0, 'front', 1, 0, ['lwttwl', 'lwttwl', '.lttl.', '.lttl.', '..tt..', '..ll..', '...b..', '......', '...b..'], v); for (const p of ARMS) B.wrap(p, 0, e => side(e) && e.y === 10 ? '#f4f4f2' : null); } },
    { id: 'leather', name: 'Кожаная куртка', c: ['#2b2426', '#d8d4cc'], draw(B, a, c) { jacket(B, a, c, { trim: '#8d8f98' }); } },
    { id: 'denim', name: 'Джинсовая куртка', c: ['#4c6f9c', '#f0ede6'], draw(B, a, c) { jacket(B, a, c, { trim: mul(a, 1.3) }); B.art('body', 1, 'front', 0, 3, ['dd....dd', 'dy....yd'], { d: mul(a, .72), y: '#d8a94a' }); } },
    { id: 'jersey', name: 'Спортивная форма', c: ['#2f7fc0', '#ffffff'], draw(B, a, c) { shirt(B, e => side(e) && e.part !== 'body' && e.y === 3 ? c : e.part === 'body' && (e.f === 'right' || e.f === 'left') ? c : a); const n = ['ccc', '..c', '.c.', '.c.', '.c.']; B.art('body', 0, 'front', 2, 3, n, { c }); B.art('body', 0, 'back', 3, 3, n, { c }); } },
    { id: 'tank', name: 'Майка', c: ['#e8e4da', '#c05050'], draw(B, a, c) { B.wrap('body', 0, e => e.f === 'bottom' ? null : e.f === 'top' ? (e.x === 1 || e.x === 6 ? a : null) : e.y < 2 ? (e.f === 'front' || e.f === 'back') && (e.x === 1 || e.x === 6 || (e.y === 1 && (e.x === 2 || e.x === 5))) ? a : null : e.y === 11 ? c : a); } },
    { id: 'creeper', name: 'Худи крипера', c: ['#5fae4a', '#17241a'], draw(B, a, c) { shirt(B, e => grain(e.x * 3 + e.y, e.y * 5) > .7 ? mul(a, .84) : a, { sleeve: 11, neck: 0 }); B.art('body', 0, 'front', 1, 3, CREEPER, { k: c }); B.wrap('body', 1, e => e.f === 'top' || (e.f === 'back' && e.y < 3) ? mul(a, .9) : null); } },
    { id: 'armor', name: 'Латы', c: ['#c8ccd4', '#8a5a2e'], draw(B, a, c) { shirt(B, c, { sleeve: 10, neck: 0 }); B.wrap('body', 1, e => e.f === 'bottom' ? null : e.f === 'top' ? mul(a, 1.15) : e.y === 0 && e.f === 'front' && e.x > 2 && e.x < 5 ? null : e.y > 9 ? mul(a, .72) : e.f === 'front' && (e.x === 3 || e.x === 4) ? mul(a, 1.3) : e.y === 5 ? mul(a, .8) : a); B.wrap(ARMS, 1, e => e.f === 'top' ? mul(a, 1.15) : side(e) && e.y < 4 ? (e.y === 3 ? mul(a, .7) : a) : side(e) && e.y > 7 && e.y < 11 ? mul(a, .9) : null); } },
    { id: 'robe', name: 'Мантия мага', c: ['#3a3f9c', '#ffd84a'], draw(B, a, c) { const star = e => side(e) && grain(e.x * 7 + e.f.length, e.y * 3 + 2) > .9 ? c : a; shirt(B, star, { sleeve: 12, neck: 0 }); B.wrap(ARMS, 1, e => side(e) && e.y > 7 ? (e.y === 11 ? c : a) : null); B.wrap('body', 1, e => side(e) && e.y === 8 ? c : null); B.wrap(LEGS, 1, e => side(e) && e.y < 11 ? (e.y === 10 ? c : star(e)) : null); } },
    { id: 'santa', name: 'Шуба Деда Мороза', c: ['#c62f35', '#ffffff'], draw(B, a, c) { shirt(B, e => side(e) && e.y === 10 && e.part !== 'body' ? c : a, { sleeve: 11, neck: 0 }); B.wrap('body', 1, e => side(e) && (e.y === 0 || (e.f === 'front' && (e.x === 3 || e.x === 4))) ? c : side(e) && e.y === 8 ? '#26201f' : null); B.art('body', 1, 'front', 3, 8, ['yy'], { y: '#f2c83f' }); B.wrap(LEGS, 1, e => side(e) && e.y < 3 ? (e.y === 2 ? c : a) : null); } },
    { id: 'coat', name: 'Плащ-пальто', c: ['#b99a68', '#3d4250'], draw(B, a, c) { jacket(B, a, c, { long: 6 }); B.wrap('body', 1, e => side(e) && e.y === 8 && !(e.f === 'front' && e.x > 2 && e.x < 5) ? mul(a, .6) : null); } },
    { id: 'dress', name: 'Платье', c: ['#e06a94', '#fff0f5'], draw(B, a, c) { shirt(B, e => side(e) && e.part === 'body' && e.y === 7 ? c : a, { sleeve: 3 }); B.wrap(LEGS, 1, e => side(e) && e.y < 6 ? (e.y === 5 ? c : e.x % 2 ? a : mul(a, .92)) : null); } },
    { id: 'puffer', name: 'Пуховик', c: ['#e88a2c', '#3c414e'], draw(B, a, c) { shirt(B, c, { sleeve: 3 }); const puff = e => side(e) ? (e.y % 3 === 2 ? mul(a, .74) : e.y % 3 ? a : mul(a, 1.12)) : a; B.wrap('body', 1, e => e.f === 'bottom' ? null : e.f === 'front' && e.x === 4 ? c : puff(e)); B.wrap(ARMS, 1, e => e.f === 'top' ? a : side(e) && e.y < 11 ? puff(e) : null); } },
    { id: 'bomber', name: 'Бомбер', c: ['#2f5a4a', '#e8e2d4'], draw(B, a, c) { jacket(B, a, c, { trim: mul(a, .62) }); B.wrap(ARMS, 1, e => side(e) && e.y > 1 && e.y < 4 && (e.f === 'left' || e.f === 'right') ? '#f2c83f' : null); } },
    { id: 'varsity', name: 'Университетская куртка', c: ['#8a1f34', '#f4f0e4'], draw(B, a, c) { jacket(B, a, '#26282f', { trim: c }); B.wrap(ARMS, 1, e => e.f === 'top' ? c : side(e) && e.y < 10 ? c : null); B.art('body', 1, 'front', 0, 3, ['cc.', 'c..', 'cc.'], { c }); } },
    { id: 'hawaii', name: 'Гавайская рубашка', c: ['#1f9fb0', '#ffd84a'], draw(B, a, c) { shirt(B, e => { const n = grain((e.x >> 1) + e.f.length * 2, (e.y >> 1) + 3); return n > .74 ? c : n < .2 ? '#ff7f9f' : n > .6 ? '#4fae4a' : a; }, { sleeve: 4 }); B.art('body', 0, 'front', 3, 1, ['w', '.', '.', 'w', '.', '.', 'w'], { w: '#ffffff' }); } },
    { id: 'kimono', name: 'Кимоно', c: ['#3a4f8a', '#e8405a'], draw(B, a, c) { shirt(B, e => side(e) && grain(e.x * 3, e.y * 5 + e.f.length) > .9 ? mix(a, '#ffffff', .6) : a, { sleeve: 11, neck: 0 }); B.art('body', 0, 'front', 1, 0, ['w....w', '.w..w.', '..ww..', '..w...', '.w....'], { w: '#f4f0ea' }); B.wrap('body', 1, e => side(e) && e.y > 6 && e.y < 10 ? (e.y === 8 ? mul(c, 1.2) : c) : null); B.wrap(ARMS, 1, e => side(e) && e.y > 5 && e.y < 10 ? a : null); B.wrap(LEGS, 1, e => side(e) && e.y < 9 ? a : null); } },
    { id: 'chefcoat', name: 'Китель повара', c: ['#f6f4ee', '#26282f'], draw(B, a, c) { shirt(B, a, { sleeve: 11, neck: 0 }); B.art('body', 0, 'front', 1, 1, ['c....c', '......', 'c....c', '......', 'c....c', '......', 'c....c'], { c }); B.wrap('body', 1, e => side(e) && e.y === 0 ? '#d8403a' : null); } },
    { id: 'spacesuit', name: 'Скафандр', c: ['#eceff2', '#f08a3a'], draw(B, a, c) { shirt(B, a, { sleeve: 12, neck: 0 }); B.wrap('body', 1, e => e.f === 'bottom' ? null : side(e) && (e.y === 0 || e.y === 11) ? '#9aa2ae' : e.f === 'back' && e.y > 1 && e.y < 10 ? '#b9c0ca' : null); B.art('body', 1, 'front', 1, 3, ['kkkkkk', 'krgbbk', 'kkkkkk'], { k: '#4a5262', r: '#ff5b4f', g: '#5fd36a', b: '#4cc3ff' }); B.wrap(ARMS, 1, e => side(e) && (e.y === 3 || e.y === 9) ? c : null); B.wrap(LEGS, 1, e => side(e) && e.y === 6 ? c : null); } },
    { id: 'bones', name: 'Костюм скелета', c: ['#1b1a20', '#f0ece0'], draw(B, a, c) { shirt(B, a, { sleeve: 12, neck: 0 }); B.art('body', 0, 'front', 1, 1, ['cccccc', '..cc..', 'cccccc', '..cc..', 'cccccc', '..cc..', '..cc..', '..cc..', '.cccc.', 'cc..cc'], { c }); for (const p of ARMS) B.art(p, 0, 'front', 1, 1, ['cc', '.c', 'c.', '.c', 'cc', '..', 'cc', 'c.', '.c', 'cc'], { c }); } },
    { id: 'pajama', name: 'Пижама со звёздами', c: ['#6a7fd8', '#ffe9a0'], draw(B, a, c) { shirt(B, e => side(e) && (e.x * 3 + e.y * 5 + e.f.length) % 11 === 0 ? c : a, { sleeve: 11 }); B.wrap(ARMS, 0, e => side(e) && e.y === 10 ? mul(a, .7) : null); B.art('body', 0, 'front', 3, 2, ['w', '.', '.', 'w', '.', '.', 'w'], { w: '#ffffff' }); } },
    { id: 'gamer', name: 'Геймерская футболка', c: ['#26282f', '#58e06a'], draw(B, a, c) { shirt(B, a); B.wrap(ARMS, 0, e => side(e) && e.y === 3 ? c : null); B.art('body', 0, 'front', 1, 3, ['.cccc.', 'cccccc', 'ckcckc', 'cccccc', 'cc..cc'], { c, k: a }); } },
    { id: 'ninja', name: 'Костюм ниндзя', c: ['#20222c', '#b8323a'], draw(B, a, c) { shirt(B, e => side(e) && e.part !== 'body' && e.y > 6 ? mul(a, 1.3) : a, { sleeve: 12, neck: 0 }); B.art('body', 0, 'front', 1, 0, ['d....d', '.d..d.', '..dd..'], { d: mul(a, 1.5) }); B.wrap('body', 1, e => side(e) && e.y === 9 ? c : e.f === 'front' && e.y > 9 && (e.x === 5 || e.x === 6) ? c : null); } },
    { id: 'bunnyhoodie', name: 'Худи с зайкой', c: ['#ffd6e2', '#ffffff'], draw(B, a, c) { shirt(B, a, { sleeve: 11, neck: 0 }); B.art('body', 0, 'front', 1, 2, ['.c..c.', '.c..c.', 'cccccc', 'ckcckc', 'cpccpc', '.cccc.'], { c, k: '#3b2a33', p: '#ff8fb0' }); B.wrap(ARMS, 0, e => side(e) && e.y === 10 ? mul(a, .86) : null); B.wrap('body', 1, e => e.f === 'top' || (e.f === 'back' && e.y < 3) ? mul(a, .94) : null); } },
    { id: 'strawberry', name: 'Клубничный свитер', c: ['#f04a5e', '#fff0c8'], draw(B, a, c) { shirt(B, e => side(e) && (e.x * 2 + e.y * 3) % 7 === 0 ? c : a, { sleeve: 11, neck: 0 }); B.wrap('body', 1, e => side(e) && e.y === 0 || e.f === 'top' ? '#5fae4a' : side(e) && e.y === 1 && e.x % 2 ? '#5fae4a' : null); } },
    { id: 'clouds', name: 'Свитер с облачками', c: ['#9cd0f8', '#ffffff'], draw(B, a, c) { shirt(B, a, { sleeve: 11, neck: 0 }); for (const f of ['front', 'back']) B.art('body', 0, f, 0, 2, ['.cc.....', 'cccc..c.', '.....ccc', '........', '..cc....', '.cccc...', '......cc'], { c }); B.wrap(ARMS, 0, e => side(e) && (e.y === 4 || e.y === 5) && e.x > 0 && e.x < 3 ? c : null); } },
    { id: 'sailor', name: 'Матроска', c: ['#ffffff', '#3a5fa8'], draw(B, a, c) { shirt(B, a, { sleeve: 9, neck: 0 }); B.wrap('body', 1, e => e.f === 'top' || (e.f === 'back' && e.y < 4) ? (e.f === 'back' && e.y === 2 ? '#ffffff' : c) : null); B.art('body', 1, 'front', 0, 0, ['cc....cc', '.cc..cc.', '..crrc..', '..rrrr..', '...rr...'], { c, r: '#e8505b' }); B.wrap(ARMS, 0, e => side(e) && e.y === 8 ? c : null); } },
    { id: 'pawtee', name: 'Футболка с лапкой', c: ['#c8b0f0', '#ffffff'], draw(B, a, c) { shirt(B, a); B.art('body', 0, 'front', 1, 3, ['.c..c.', 'c.cc.c', '.cccc.', '.cccc.', '..cc..'], { c }); } },
  ];

  const trousers = (B, color, to = 12) => B.wrap(LEGS, 0, e => e.f === 'top' ? (typeof color === 'function' ? color(e) : color) : side(e) && e.y < to ? (typeof color === 'function' ? color(e) : color) : null);
  const outer = e => e.part === 'legR' ? e.f === 'right' : e.f === 'left';
  const BOTTOMS = [
    { id: 'jeans', name: 'Джинсы', c: ['#3f5f94', '#d8a94a'], draw(B, a, c) { trousers(B, e => side(e) && !e.y ? mul(a, .75) : outer(e) && e.x === 1 ? mul(a, .8) : e.f === 'front' && e.y > 4 && e.y < 8 ? mul(a, 1.14) : a); B.px('legR', 0, 'front', 3, 1, c); B.px('legL', 0, 'front', 0, 1, c); } },
    { id: 'sport', name: 'Спортивные штаны', c: ['#26282f', '#ffffff'], draw(B, a, c) { trousers(B, e => outer(e) && (e.x === 1 || e.x === 2) ? c : a); } },
    { id: 'shorts', name: 'Шорты', c: ['#c9a56a', '#8d6a3c'], draw(B, a, c) { trousers(B, e => side(e) && e.y === 5 ? c : a, 6); } },
    { id: 'cargo', name: 'Карго', c: ['#6b7248', '#474d31'], draw(B, a, c) { trousers(B, e => outer(e) && e.y > 3 && e.y < 8 ? (e.y === 4 ? c : mul(a, .9)) : side(e) && !e.y ? c : a); } },
    { id: 'slacks', name: 'Брюки', c: ['#2d3142', '#1a1c26'], draw(B, a, c) { trousers(B, e => e.f === 'front' && e.x === (e.part === 'legR' ? 1 : 2) ? mul(a, 1.12) : side(e) && !e.y ? c : a); } },
    { id: 'camo', name: 'Камуфляж', c: ['#6f7a4a', '#3d4630'], draw(B, a, c) { trousers(B, e => { const n = grain((e.x >> 1) + e.f.length * 3, (e.y >> 1) * 2 + 1); return n > .68 ? c : n < .24 ? mix(a, '#c9b98a', .5) : a; }); } },
    { id: 'ripped', name: 'Рваные джинсы', c: ['#5d7fae', '#cfdcee'], draw(B, a, c, tone) { trousers(B, a); B.art('legR', 0, 'front', 0, 4, ['.ctt', '.ttc', '....', '....', 'cc..'], { t: tone, c }); B.art('legL', 0, 'front', 0, 5, ['tt..', '....', '.ctt', '.cc.'], { t: tone, c }); } },
    { id: 'skirt', name: 'Юбка', c: ['#8a3f6d', '#f3c6dd'], draw(B, a, c) { B.wrap(LEGS, 1, e => side(e) && e.y < 5 ? (e.y === 4 ? c : e.x % 2 ? a : mul(a, .88)) : null); } },
    { id: 'overalls', name: 'Комбинезон', c: ['#3f62a0', '#e8c04a'], draw(B, a, c) { trousers(B, a); B.wrap('body', 1, e => side(e) && e.y > 6 ? a : null); B.art('body', 1, 'front', 1, 0, ['a....a', 'a....a', 'a....a', 'caaaac', 'aaaaaa', 'aDDDDa', 'aDDDDa'], { a, c, D: mul(a, .8) }); B.art('body', 1, 'back', 1, 0, ['a....a', 'a....a', '.a..a.', '.a..a.', '..aa..', 'aaaaaa', 'aaaaaa'], { a }); } },
    { id: 'greaves', name: 'Латные поножи', c: ['#c8ccd4', '#5a4636'], draw(B, a, c) { trousers(B, c); B.wrap(LEGS, 1, e => side(e) && e.y < 8 ? (e.y === 4 ? mul(a, 1.25) : e.y === 7 || e.y === 3 ? mul(a, .75) : a) : null); } },
    { id: 'plaidpants', name: 'Клетчатые штаны', c: ['#a8423a', '#26282f'], draw(B, a, c) { trousers(B, e => { const m = (e.x % 4 === 1) + (e.y % 4 === 2); return m === 2 ? c : m ? mix(a, c, .5) : a; }); } },
    { id: 'tights', name: 'Полосатые чулки', c: ['#26282f', '#e06a94'], draw(B, a, c) { trousers(B, e => side(e) && e.y > 4 && e.y % 2 ? c : a); } },
    { id: 'joggers', name: 'Джоггеры', c: ['#8a8d96', '#5a5d66'], draw(B, a, c) { trousers(B, e => side(e) && (e.y === 0 || e.y === 10) ? c : outer(e) && e.y > 1 && e.y < 5 && e.x === 1 ? c : a, 11); } },
    { id: 'tutu', name: 'Пачка балерины', c: ['#f8c0d8', '#ffffff'], draw(B, a, c, tone) { trousers(B, mix(tone, '#ffffff', .4)); B.wrap(LEGS, 1, e => side(e) && e.y < 4 ? ((e.x + e.y) % 2 ? a : c) : null); B.wrap('body', 1, e => side(e) && e.y === 11 ? a : null); } },
    { id: 'spacepants', name: 'Штаны от скафандра', c: ['#eceff2', '#f08a3a'], draw(B, a, c) { trousers(B, e => side(e) && (e.y === 5 || e.y === 6) ? mul(a, .82) : a); B.wrap(LEGS, 1, e => side(e) && e.y === 2 ? c : null); } },
    { id: 'pajamapants', name: 'Пижамные штаны', c: ['#6a7fd8', '#ffe9a0'], draw(B, a, c) { trousers(B, e => side(e) && (e.x * 3 + e.y * 5 + e.f.length) % 11 === 0 ? c : a); } },
  ];

  const boot = (B, from, a, sole, layer = 0) => B.wrap(LEGS, layer, e => e.f === 'bottom' ? sole : side(e) && e.y >= from ? (e.y === 11 ? sole : a) : null);
  const SHOES = [
    { id: 'sneakers', name: 'Кроссовки', c: ['#e4483c', '#ffffff'], draw(B, a, c) { boot(B, 9, a, c); for (const p of LEGS) B.art(p, 0, 'front', 1, 9, ['cc'], { c }); } },
    { id: 'keds', name: 'Кеды', c: ['#26282f', '#f4f2ec'], draw(B, a, c) { boot(B, 8, a, c); for (const p of LEGS) B.art(p, 0, 'front', 1, 8, ['cc', '..', 'cc'], { c }); } },
    { id: 'boots', name: 'Ботинки', c: ['#7a4e2c', '#33241a'], draw(B, a, c) { boot(B, 7, a, c); B.wrap(LEGS, 1, e => side(e) && e.y === 7 ? mul(a, .7) : null); } },
    { id: 'high', name: 'Высокие сапоги', c: ['#2c2a33', '#d8b04a'], draw(B, a, c) { boot(B, 4, a, mul(a, .6)); B.wrap(LEGS, 1, e => side(e) && e.y === 4 ? c : null); } },
    { id: 'valenki', name: 'Валенки', c: ['#a8a49c', '#c8433c'], draw(B, a, c) { boot(B, 6, a, mul(a, .8), 1); B.wrap(LEGS, 1, e => side(e) && e.y === 6 ? c : null); } },
    { id: 'sabatons', name: 'Латные сапоги', c: ['#c8ccd4', '#7d828e'], draw(B, a, c) { boot(B, 7, a, c, 1); B.wrap(LEGS, 1, e => side(e) && e.y === 9 ? c : null); } },
    { id: 'slippers', name: 'Тапочки-зайки', c: ['#f4b6c8', '#ffffff'], draw(B, a, c) { boot(B, 10, a, c, 1); for (const p of LEGS) B.art(p, 1, 'front', 0, 9, ['c..c', '.kk.'], { c, k: '#3b2a33' }); } },
    { id: 'rain', name: 'Резиновые сапоги', c: ['#f2c83f', '#c89a1e'], draw(B, a, c) { boot(B, 6, a, c, 1); B.wrap(LEGS, 1, e => side(e) && e.y === 6 ? mul(a, 1.3) : null); } },
    { id: 'roller', name: 'Ролики', c: ['#f4f2ec', '#e8505b'], draw(B, a, c) { boot(B, 6, a, '#26282f', 1); B.wrap(LEGS, 1, e => side(e) && e.y === 11 ? (e.x % 2 ? c : '#26282f') : side(e) && e.y === 8 ? c : null); } },
    { id: 'neon', name: 'Светящиеся кроссовки', c: ['#26282f', '#3be0e8'], draw(B, a, c) { boot(B, 8, a, c); B.wrap(LEGS, 0, e => side(e) && e.y === 10 && e.x % 2 ? mul(c, 1.3) : null); } },
    { id: 'sandals', name: 'Сандалии', c: ['#8a5a30', '#5a3a1e'], draw(B, a, c) { B.wrap(LEGS, 0, e => e.f === 'bottom' ? c : side(e) && (e.y === 11 || e.y === 9) ? a : null); } },
    { id: 'claws', name: 'Лапы дракона', c: ['#5fae4a', '#f4ead2'], draw(B, a, c) { boot(B, 8, a, mul(a, .6), 1); for (const p of LEGS) B.art(p, 1, 'front', 0, 11, ['c.cc'], { c }); } },
  ];

  function hair(B, a, tone, { front = [], sides = 3, back = 5, wear }) {
    B.wrap('head', 1, ''); B.wrap('head', 0, e => e.f === 'top' ? a : e.f === 'bottom' ? null : e.f === 'front' ? (e.y < 3 ? tone : null) : e.f === 'back' ? (e.y < back ? a : tone) : e.y < sides ? a : tone);
    B.art('head', 0, 'front', 0, 0, front, { h: a, H: mul(a, .82) }); wear?.();
  }
  const HAIR = [
    { id: 'short', name: 'Короткая', c: ['#4a3020'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hHhhHhhh', 'h......h'] }); } },
    { id: 'fringe', name: 'Чёлка набок', c: ['#6b4a2a'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhhhHhhh', 'hhhH...h', 'h......h'], sides: 4, back: 6, wear: () => B.art('head', 1, 'front', 0, 0, ['aaaaaaa.', 'aaaaaa..', 'aaa.....', 'a.......'], { a: mul(a, 1.1) }) }); } },
    { id: 'long', name: 'Длинная', c: ['#c9964a'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhhHHhhh', 'hh....hh', 'h......h', 'h......h', 'h......h'], sides: 8, back: 8, wear: () => { B.wrap('head', 1, e => e.f === 'top' || (side(e) && e.f !== 'front') ? mul(a, 1.06) : null); B.art('head', 1, 'front', 0, 0, ['aaaaaaaa', 'aaa..aaa', 'a......a', 'a......a', 'a......a', 'a......a', 'a......a'], { a: mul(a, 1.08) }); B.wrap('body', 1, e => e.f === 'back' && e.y < 4 && e.x > 0 && e.x < 7 ? a : null); } }); } },
    { id: 'tail', name: 'Хвостик', c: ['#8c3b22'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhHhhHhh', 'h......h'], sides: 4, back: 5, wear: () => { B.art('head', 1, 'back', 2, 1, ['.rr.', 'aaaa', 'aaaa', 'aaaa', '.aa.', '.aa.', '.aa.'], { a: mul(a, 1.1), r: '#e8505b' }); B.wrap('body', 1, e => e.f === 'back' && e.y < 3 && e.x > 2 && e.x < 5 ? a : null); } }); } },
    { id: 'curls', name: 'Кудри', c: ['#2c211d'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhhhhhhh', 'hH.hH.hh', 'h......h'], sides: 5, back: 6, wear: () => B.wrap('head', 1, e => e.f === 'top' || (side(e) && e.y < (e.f === 'front' ? 2 : 4)) ? (grain(e.x * 5, e.y * 9 + e.f.length) > .38 ? mul(a, grain(e.x, e.y) > .5 ? 1.16 : .9) : null) : null) }); } },
    { id: 'mohawk', name: 'Ирокез', c: ['#58c04a'], draw(B, a, c, t) { hair(B, mul(t, .86), t, { front: [], sides: 2, back: 3, wear: () => { B.wrap('head', 1, e => (e.f === 'top' || (e.f === 'back' && e.y < 6)) && (e.x === 3 || e.x === 4) ? a : null); B.art('head', 1, 'front', 3, 0, ['aa', 'aa'], { a }); } }); } },
    { id: 'bob', name: 'Каре', c: ['#1d1a24'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhhhhhhh', 'hHhhhhHh', 'h......h', 'h......h', 'h......h', 'h......h'], sides: 7, back: 7, wear: () => B.art('head', 1, 'front', 0, 0, ['aaaaaaaa', 'aaaaaaaa', 'a......a', 'a......a', 'a......a', 'a......a', 'a......a'], { a: mul(a, 1.12) }) }); } },
    { id: 'buns', name: 'Пучки', c: ['#d8688c'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhHhhHhh', 'hh....hh', 'h......h'], sides: 5, back: 5, wear: () => { for (const x of [0, 5]) B.art('head', 1, 'top', x, 2, ['aaa', 'aAa', 'aaa'], { a: mul(a, 1.12), A: mul(a, .82) }); B.art('head', 1, 'front', 0, 0, ['aa....aa'], { a: mul(a, 1.1) }); } }); }, top: { rows: ['..aaa.............aaa..', '.aaaaa...........aaaaa.', '.aaaaA...........aaaaA.', '..aAA.............aAA..'] } },
    { id: 'bald', name: 'Без волос', c: ['#8a6a50'], draw(B, a, c, t) { hair(B, t, t, { front: [], sides: 0, back: 0 }); } },
    { id: 'spiky', name: 'Иголки', c: ['#e8c04a'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'h.hh.hh.', '...h..h.'], sides: 3, back: 5, wear: () => B.wrap('head', 1, e => e.f === 'top' ? ((e.x + e.y) % 2 ? mul(a, 1.15) : null) : side(e) && e.y < 2 && (e.x + e.y) % 2 ? mul(a, 1.08) : null) }); }, top: { rows: ['..a.....a....a...', '..aa...aaa...aa..', '.aaaa.aaaaa.aaaa.', '.aaaaaaaaaaaaaaA.'] } },
    { id: 'braids', name: 'Две косы', c: ['#a8582c'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhhhHhhh', 'hh....hh', 'h......h'], sides: 5, back: 6, wear: () => { B.wrap('body', 1, e => e.f === 'front' && (e.x === 0 || e.x === 7) && e.y < 6 ? (e.y === 5 ? '#e8505b' : e.y % 2 ? a : mul(a, .8)) : null); B.art('head', 1, 'front', 0, 0, ['aaaaaaaa'], { a: mul(a, 1.1) }); } }); } },
    { id: 'afro', name: 'Афро', c: ['#2a1c18'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhhhhhhh', 'hh.hh.hh'], sides: 6, back: 7, wear: () => B.wrap('head', 1, e => e.f === 'top' || (side(e) && e.y < (e.f === 'front' ? 2 : 6)) ? mul(a, .86 + grain(e.x * 3, e.y * 7 + e.f.length) * .4) : null) }); }, top: { rows: ['......aaaaaaaaaaaa......', '...aaaaaaaaaaaaaaaaaa...', '..aaaaaAaaaaaAaaaaaaaa..', '.aaaaaaaaaAaaaaaaAaaaaa.', '.aaaAaaaaaaaaaaaaaaaaAa.', 'aaaaaaaaAaaaaaAaaaaaaaaa'] } },
    { id: 'dreads', name: 'Дреды', c: ['#4a3324', '#d8a94a'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hHhHhHhH', 'h..h.h.h'], sides: 7, back: 8, wear: () => { B.wrap('head', 1, e => e.f === 'top' ? (e.x % 2 ? a : null) : side(e) && e.f !== 'front' && e.x % 2 ? (e.y === 5 ? c : mul(a, 1.12)) : null); B.wrap('body', 1, e => e.f === 'back' && e.y < 4 && e.x % 2 ? (e.y === 3 ? c : a) : null); } }); } },
    { id: 'halfdye', name: 'Двухцветная', c: ['#f4f4f8', '#26242c'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hhhhhhhh', 'hh.hh.hh', 'h......h', 'h......h'], sides: 8, back: 8, wear: () => { for (const layer of [0, 1]) B.wrap('head', layer, e => e.f === 'right' || (e.f === 'top' && e.x < 4) || (e.f === 'back' && e.x > 3) || (e.f === 'front' && e.y < 2 && e.x < 4) ? c : layer && e.f === 'top' ? mul(a, 1.05) : null); B.px('head', 0, 'front', 0, 2, c); B.px('head', 0, 'front', 1, 2, c); B.px('head', 0, 'front', 0, 3, c); B.px('head', 0, 'front', 0, 4, c); } }); } },
    { id: 'topknot', name: 'Хвост на макушке', c: ['#1f1a1c'], draw(B, a, c, t) { hair(B, a, t, { front: ['hhhhhhhh', 'hH....Hh'], sides: 2, back: 4, wear: () => B.art('head', 1, 'top', 2, 2, ['.aa.', 'aAAa', 'aAAa', '.aa.'], { a: mul(a, 1.2), A: mul(a, .8) }) }); }, top: { rows: ['...aaaa...', '..aaaaAA..', '..aaaaaA..', '...aaAA...', '...rrrr...'] } },
    { id: 'rainbow', name: 'Радужная', c: ['#ff5b6e'], draw(B, a, c, t) { const R = [a, '#ff9a2c', '#ffd84a', '#5fd36a', '#4cc3ff', '#8a6ae8', '#e07ae0', '#ff8fc0']; hair(B, a, t, { front: ['hhhhhhhh', 'hhhhhhhh', 'hh....hh', 'h......h', 'h......h'], sides: 8, back: 8, wear: () => { for (const layer of [0, 1]) B.wrap('head', layer, e => e.f === 'top' ? R[e.x % 8] : side(e) && (e.f !== 'front' || e.y < 2) ? (layer && e.f === 'front' && e.y ? null : R[(e.x + (e.f === 'back' ? 3 : 0)) % 8]) : null); } }); } },
  ];

  const clearTop = B => B.wrap('head', 1, e => e.f === 'top' || (side(e) && e.y < 3) ? '' : null);
  const dome = (B, a, depth, band) => B.wrap('head', 1, e => e.f === 'top' ? a : side(e) && e.y < depth ? (band && e.y === depth - 1 ? band : a) : null);
  const ears = (B, a, c, rows, from) => { B.art('head', 1, 'front', 0, 0, rows, { a, c }); B.wrap('head', 1, e => e.f === 'top' && e.y > 4 && from(e.x) ? a : e.f === 'back' && e.y < 1 && from(e.x) ? a : null); };
  const HATS = [
    { id: 'cap', name: 'Кепка', c: ['#d8403a', '#ffffff'], draw(B, a, c) { dome(B, a, 2); B.wrap('head', 1, e => e.f === 'front' && e.y === 2 ? mul(a, .72) : null); B.art('head', 1, 'front', 3, 0, ['cc', 'cc'], { c }); B.px('head', 1, 'top', 3, 3, c); } },
    { id: 'capback', name: 'Кепка назад', c: ['#33507f', '#e8c04a'], draw(B, a, c) { dome(B, a, 2); B.wrap('head', 1, e => e.f === 'back' && e.y > 1 && e.y < 4 ? mul(a, .72) : null); B.art('head', 1, 'front', 2, 0, ['....', '.cc.'], { c }); } },
    { id: 'beanie', name: 'Шапка с помпоном', c: ['#2f8f83', '#fff4e4'], draw(B, a, c) { dome(B, a, 3, c); B.wrap('head', 1, e => side(e) && e.y < 2 && e.x % 2 ? mul(a, .86) : null); }, top: { rows: ['...ccc...', '..ccccc..', '..ccccC..', '...cCC...', 'aaaaaaaaa'] } },
    { id: 'santa', name: 'Колпак Деда Мороза', c: ['#c62f35', '#ffffff'], draw(B, a, c) { dome(B, a, 3, c); }, top: { rows: ['..........aaaa....', '.......aaaaaaaa...', '.....aaaaaaaAAAA..', '...aaaaaaaAA..AAA.', '..aaaaaaaaA....ccc', '.aaaaaaaaaAA...ccC', 'aaaaaaaaaaaAA..CC.'] } },
    { id: 'crown', name: 'Корона', c: ['#f2c83f', '#e0475a'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => side(e) && e.y < 2 ? (e.y ? (e.x % 4 === 2 ? c : a) : e.x % 2 ? null : mul(a, 1.2)) : null); }, top: { rows: ['w......w......w', 'a......a......a', 'aa....aaa....aa', 'aaa..aaaaa..aaA', 'aaaaaaaacaaaaaA', 'AAAAAAAAAAAAAAA'] } },
    { id: 'tophat', name: 'Цилиндр', c: ['#25232c', '#b8323a'], draw(B, a, c) { dome(B, a, 2, c); B.wrap('head', 1, e => side(e) && e.y === 2 ? mul(a, .8) : null); }, top: { rows: ['..aaaaaaaaaaaa..', '..aaaaaaaaaaAA..', '..aaaaaaaaaaAA..', '..aaaaaaaaaaAA..', '..aaaaaaaaaaAA..', '..aaaaaaaaaaAA..', '..ccccccccccCC..', '..ccccccccccCC..'], wide: 1 } },
    { id: 'wizard', name: 'Шляпа мага', c: ['#4a3f9c', '#ffd84a'], draw(B, a, c) { dome(B, a, 2, c); B.wrap('head', 1, e => side(e) && e.y === 2 ? mul(a, .8) : null); }, top: { rows: ['.......aa.......', '......aaaA......', '......aaaA......', '.....aacaaA.....', '.....aaaaaA.....', '....aaaaaaAA....', '....aaaacaAA....', '...aaaaaaaaAA...', '...ccccccccCC...'], wide: 1 } },
    { id: 'chef', name: 'Колпак повара', c: ['#ffffff', '#d8dce4'], draw(B, a, c) { dome(B, a, 2, c); }, top: { rows: ['...aaaa..aaaa...', '..aaaaaaaaaaaa..', '.aaaaaaaaaaaaac.', '.aaaaaaaaaaaacc.', '..aaacaaacaacc..', '..aaacaaacaacc..'] } },
    { id: 'cowboy', name: 'Ковбойская шляпа', c: ['#9a6a3a', '#4a2f1c'], draw(B, a, c) { dome(B, a, 2, c); B.wrap('head', 1, e => side(e) && e.y === 2 ? mul(a, 1.1) : null); }, top: { rows: ['...aaaa.aaaa...', '..aaaaaaaaaaa..', '..aaaaaaaaaAA..', '..cccccccccCC..'], wide: 1 } },
    { id: 'miner', name: 'Каска шахтёра', c: ['#f2b52e', '#fff6c8'], draw(B, a, c) { dome(B, a, 3); B.wrap('head', 1, e => side(e) && e.y === 2 ? mul(a, .8) : null); B.art('head', 1, 'front', 2, 0, ['kcck', 'kcck'], { c, k: '#4a4a52' }); }, top: { rows: ['...aaaaaaaaaaa...', '.aaaaaaaaaaaaaAA.'] } },
    { id: 'knight', name: 'Рыцарский шлем', c: ['#c0c5ce', '#b8323a'], draw(B, a, c) { B.wrap('head', 1, e => e.f === 'bottom' ? null : e.f === 'top' ? (e.x === 3 || e.x === 4 ? c : a) : e.f === 'front' ? (e.y < 3 ? (e.y === 2 ? mul(a, .75) : a) : e.x < 1 || e.x > 6 ? a : null) : e.y === 7 ? mul(a, .75) : a); }, top: { rows: ['....ccccccc....', '...cccccccccc..', '..ccccCCCCcccc.', '..aaaaaaaaaaaCC', '.aaaaaaaaaaaAAC'] } },
    { id: 'headphones', name: 'Наушники', c: ['#e0475a', '#26282f'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' && (e.y === 3 || e.y === 4) ? c : (e.f === 'right' || e.f === 'left') && e.x > 1 && e.x < 6 && e.y > 2 && e.y < 7 ? (e.x === 2 || e.x === 5 || e.y === 3 || e.y === 6 ? c : a) : (e.f === 'right' || e.f === 'left') && (e.x === 3 || e.x === 4) && e.y < 3 ? c : null); }, top: { rows: ['..kkkkkkkkkkkkkkkkkkkk..', '.kk..................kk.'] } },
    { id: 'catears', name: 'Кошачьи ушки', c: ['#26242c', '#f29ab0'], keep: 1, draw(B, a, c) { ears(B, a, c, ['aaa..aaa', 'aca..aca'], x => x < 3 || x > 4); }, top: { ears: 'cat' } },
    { id: 'bunny', name: 'Заячьи уши', c: ['#f6f2ee', '#f7b2c2'], keep: 1, draw(B, a, c) { ears(B, a, c, ['.aa..aa.', '.ac..ca.'], x => (x > 0 && x < 3) || (x > 4 && x < 7)); }, top: { ears: 'rabbit' } },
    { id: 'bearears', name: 'Ушки медведя', c: ['#7a5236', '#d9a878'], keep: 1, draw(B, a, c) { ears(B, a, c, ['aa....aa', 'ac....ca'], x => x < 2 || x > 5); }, top: { ears: 'bear' } },
    { id: 'horns', name: 'Рожки', c: ['#c62f35', '#ffd0a0'], keep: 1, draw(B, a, c) { ears(B, a, c, ['.c....c.', '.a....a.'], x => x === 1 || x === 6); }, top: { rows: ['.c..................c.', '.aa................aa.', '.aaa..............aaA.', '..aaa............aaA..', '...aa............aA...'] } },
    { id: 'halo', name: 'Нимб', c: ['#ffe27a', '#fff8d8'], keep: 1, draw(B, a) { B.wrap('head', 1, e => e.f === 'top' && (e.x === 0 || e.x === 7 || e.y === 0 || e.y === 7) ? a : null); }, top: { rows: ['...ccccccccccc...', '.aac.........caa.', '.aa...........aa.', '...aaaaaaaaaaa...', '.................', '.................'] } },
    { id: 'bow', name: 'Бант', c: ['#e8505b', '#ffa0a6'], keep: 1, draw(B, a, c) { B.art('head', 1, 'front', 4, 0, ['a.aa', 'acaa'], { a, c }); B.wrap('head', 1, e => e.f === 'top' && e.y > 5 && e.x > 3 ? a : null); }, top: { rows: ['aa...aa', 'aaacaaa', 'aaacaaA', 'aa...AA'], dx: 7 } },
    { id: 'wreath', name: 'Венок', c: ['#58a045', '#f27a9a'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => side(e) && e.y === 1 ? (e.x % 3 === 0 ? c : e.x % 3 === 1 ? a : '#ffe27a') : side(e) && e.y === 0 && e.x % 3 === 1 ? mul(a, .85) : null); }, top: { rows: ['.cc..aa.cc..ww.aa.cc..', 'ccycaaaccycwwywaaccyca', '.ccaaAA.ccaawwaaA.ccaa'] } },
    { id: 'grad', name: 'Шапка выпускника', c: ['#2b2a35', '#f2c83f'], draw(B, a, c) { dome(B, a, 2); B.art('head', 1, 'right', 5, 0, ['c', 'c', 'c'], { c }); }, top: { rows: ['........aaaa........', '....aaaaaaaaaaaa....', '.aaaaaaaaaaaaaaaaaa.', '....AAAAAAAAAAAAc...', '......AAAAAAAA..c...'] } },
    { id: 'party', name: 'Праздничный колпак', c: ['#5aa8e0', '#ffd84a'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' && e.x > 1 && e.x < 6 && e.y > 1 && e.y < 6 ? ((e.x + e.y) % 2 ? a : c) : null); }, top: { rows: ['....c....', '...ccc...', '....a....', '...aaA...', '...acA...', '..aaaaA..', '..aacaA..', '.aaaaaaA.', '.acaacaA.'] } },
    { id: 'viking', name: 'Шлем викинга', c: ['#a8adb8', '#f4ead2'], draw(B, a, c) { dome(B, a, 3, mul(a, .7)); for (const f of ['right', 'left']) B.art('head', 1, f, 3, 0, ['cc', 'cc'], { c }); }, top: { rows: ['cc....................cc', '.cc..................cc.', '.ccc...aaaaaaaaaa...ccC.', '..cccaaaaaaaaaaaAAcccC..'] } },
    { id: 'bandana', name: 'Бандана', c: ['#b8323a', '#ffffff'], draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' ? a : side(e) && e.y < 2 ? ((e.x + e.y * 2) % 4 === 1 ? c : a) : e.f === 'back' && e.y < 5 && (e.x === 3 || e.x === 4) ? a : null); } },
    { id: 'frogcap', name: 'Шапка-лягушка', c: ['#6cb84a', '#ffffff'], draw(B, a, c) { dome(B, a, 3); B.art('head', 1, 'front', 0, 0, ['ck....kc', '........', '.kkkkkk.'], { c, k: '#1f2a1c' }); }, top: { ears: 'frog' } },
    { id: 'pirate', name: 'Треуголка пирата', c: ['#26222e', '#f2c83f'], draw(B, a, c) { dome(B, a, 2, c); B.art('head', 1, 'front', 3, 0, ['ww', 'ww'], { w: '#f4f0ea' }); }, top: { rows: ['.........aaaa.........', '.cc...aaaaaaaaaa...cc.', '.aaccaaaawwwwaaaaccaA.', '..aaaaaaawkkwaaaaaaA..', '...ccccccwwwwccccccC..'], wide: 1 } },
    { id: 'astro', name: 'Шлем космонавта', c: ['#eceff2', '#f08a3a'], draw(B, a, c) { B.wrap('head', 1, e => e.f === 'bottom' ? null : e.f === 'front' ? (e.y < 1 || e.y > 6 || e.x < 1 || e.x > 6 ? a : null) : (e.f === 'right' || e.f === 'left') && e.x > 2 && e.x < 6 && e.y > 2 && e.y < 6 ? c : a); }, top: { rows: ['.....aaaaaaaaaaaaa......', '..aaaaaaaaaaaaaaaaaAA...', '.aaaaaaaaaaaaaaaaaaaaAA.'] } },
    { id: 'ufo', name: 'Летающая тарелка', c: ['#b9c0ca', '#58e06a'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' ? (e.x > 1 && e.x < 6 && e.y > 1 && e.y < 6 ? c : a) : side(e) && !e.y ? (e.x % 3 ? a : c) : null); }, top: { rows: ['.......cccccc.......', '......cwccccCC......', '......cwcccccC......', '..aaaaaaaaaaaaaaaa..', 'aayaaaayaaaayaaaayaA', '..AAAAAAAAAAAAAAAA..'] } },
    { id: 'pumpkinhat', name: 'Тыква на голове', c: ['#f08a2a', '#4a7a2c'], draw(B, a, c) { dome(B, a, 3); B.wrap('head', 1, e => side(e) && e.y < 3 && e.x % 3 === 2 ? mul(a, .74) : e.f === 'top' && e.x > 2 && e.x < 5 && e.y > 2 && e.y < 5 ? c : null); }, top: { rows: ['..........cc............', '..........ccC...........', '...aaaaaaaaaaaaaaaaaa...', '..aaaAaaaaAaaaaAaaaaAA..', '.aaaaAaaaaAaaaaAaaaaaAA.', '.aaaaAaaaaAaaaaAaaaaaAA.'] } },
    { id: 'mushroomhat', name: 'Шляпа-мухомор', c: ['#e0342c', '#ffffff'], draw(B, a, c) { dome(B, a, 2); B.wrap('head', 1, e => (e.f === 'top' && (e.x * 3 + e.y * 5) % 7 === 0) || (side(e) && !e.y && e.x % 4 === 1) ? c : side(e) && e.y === 2 ? '#f4e8d4' : null); }, top: { rows: ['.......aaaaaaaa.......', '....aaaaaaccaaaaaa....', '..aaaccaaaccaaaaaaAA..', '.aaaaccaaaaaaaccaaaAA.', 'aaaaaaaaaaaaaaccaaaaAA', '..wwwwwwwwwwwwwwwwww..'], wide: 1 } },
    { id: 'antlers', name: 'Оленьи рога', c: ['#8a5a30', '#e8303c'], keep: 1, draw(B, a, c) { ears(B, a, c, ['.a....a.', '.a....a.'], x => x === 1 || x === 6); }, top: { rows: ['a...a..............a...a', 'aa..a..............a..aa', '.aa.aa............aa.aa.', '..aaaa............aaaa..', '...aaa............aaa...', '....aa............aa....'] } },
    { id: 'headband', name: 'Повязка ниндзя', c: ['#33507f', '#c8ccd4'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => side(e) && e.y === 2 ? (e.f === 'front' && e.x > 1 && e.x < 6 ? c : a) : e.f === 'back' && e.y > 2 && e.y < 6 && (e.x === 3 || e.x === 5) ? a : null); } },
    { id: 'flowercrown', name: 'Корона из подсолнухов', c: ['#ffd63d', '#7a4a1c'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => side(e) && e.y < 2 ? ((e.x + e.y) % 3 === 1 ? c : a) : null); }, top: { rows: ['..aa....aaa....aaa....a.', '.aaaa..aaaaa..aaaaa..aaa', '.accaaaaccaaaaaccaaaaacc', '.aaaa..aaaaa..aaaaa..aaa'] } },
    { id: 'helmet', name: 'Шлем', c: ['#dce0e8', '#9aa2ae'], keep: 0, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'bottom' ? null : e.f === 'top' ? mul(a, 1.08) : e.f === 'front' ? (e.y < 3 ? (e.y === 2 ? c : a) : (e.x < 1 || e.x > 6) && e.y < 6 ? a : null) : e.y < 6 ? (e.y === 5 ? c : a) : null); }, top: { rows: ['....aaaaaaaaaaaaaaaa....', '..aaaaaaaaaaaaaaaaaaAA..', '.aaaaaaaaaaaaaaaaaaaaAA.'] } },
    { id: 'icecream', name: 'Рожок мороженого', c: ['#ff9cc0', '#e0a860'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' && e.x > 1 && e.x < 6 && e.y > 1 && e.y < 6 ? a : side(e) && !e.y && e.x > 1 && e.x < 6 ? mul(a, 1.1) : null); }, top: { rows: ['......cC......', '.....ccC......', '.....cCcC.....', '....ccCcC.....', '....cCcCcC....', '..aaaaaaaaaa..', '.aawaaaaaaaaA.', 'aaaaaaaaaaaaAA', '.a.aaa.aaaa.A.'] } },
    { id: 'propeller', name: 'Кепка с пропеллером', c: ['#4cc3ff', '#ff5b4f'], draw(B, a, c) { dome(B, a, 2); B.wrap('head', 1, e => (e.f === 'top' && (e.x < 4) !== (e.y < 4)) || (side(e) && e.y < 2 && e.x < 4) ? c : e.f === 'front' && e.y === 2 ? '#ffd84a' : null); }, top: { rows: ['..yyyyyy.cc.yyyyyy..', '.........cc.........', '......aaaaccccc.....', '....aaaaaacccccCC...', '..aaaaaaaacccccccCC.'] } },
    { id: 'crystal', name: 'Ледяная корона', c: ['#a8dcff', '#ffffff'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => side(e) && e.y < 2 ? (e.y ? a : e.x % 3 === 1 ? c : e.x % 3 ? a : null) : null); }, top: { rows: ['..........cc..........', '....c.....ca....c.....', '....ca...caa...ca...c.', '.c..caa..caaa..caa..ca', '.ca.caa.ccaaA.ccaA.caA', '.caacaaacaaaAacaaAacaA', '.aaaaaaaaaaaaaaaaaaaaA'] } },
    { id: 'bigbow', name: 'Огромный бант', c: ['#ff8fb8', '#ffd0e0'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' && e.y > 2 && e.y < 6 ? (e.x === 3 || e.x === 4 ? c : a) : null); }, top: { rows: ['.aaaaa......aaaaa.', 'aacaaaa....aaaacaA', 'accaaaaaccaaaaaccA', 'aacaaaacccaaaaacaA', 'aaaaaaaaccaaaaaaAA', '.aaaaA......aaaAA.'] } },
    { id: 'duck', name: 'Уточка на голове', c: ['#ffd84a', '#f08a2c'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' && e.x > 1 && e.x < 6 && e.y > 1 && e.y < 6 ? a : null); }, top: { rows: ['.......aaaa..', '......aaaaaa.', '......akaaaacc', '......aaaaaacc', '.a...aaaaaaa.', '.aaaaaaaaaa..', '.aaaAAAaaaA..', '..aaaaaaaAA..', '...AAAAAAA...'] } },
    { id: 'plushcat', name: 'Шапка-котик', c: ['#ffffff', '#ffb0c8'], draw(B, a, c) { dome(B, a, 3); B.art('head', 1, 'front', 0, 0, ['ac....ca', '.k....k.', '...cc...'], { a, c, k: '#3b2a33' }); }, top: { ears: 'cat' } },
    { id: 'bearhood', name: 'Капюшон мишки', c: ['#a8743d', '#e8c49a'], draw(B, a, c) { B.wrap('head', 1, e => e.f === 'bottom' ? null : e.f === 'front' ? (e.y < 2 || (e.x < 1 || e.x > 6) ? a : null) : a); B.art('head', 1, 'front', 0, 0, ['ac....ca'], { a, c }); }, top: { ears: 'bear' } },
    { id: 'strawhat', name: 'Клубничка', c: ['#f04a5e', '#5fae4a'], draw(B, a, c) { dome(B, a, 3); B.wrap('head', 1, e => e.f === 'top' && (e.x + e.y) % 3 === 0 ? c : side(e) && e.y < 3 && (e.x * 2 + e.y * 3) % 5 === 0 ? '#fff0c8' : null); }, top: { rows: ['..........cc..........', '.......c..cc..c.......', '........cccccc........', '...aaaaaccccccaaaaa...', '..aaawaaaaccaaaawaaA..', '.aaaaaaawaaaaawaaaaaA.', '.aawaaaaaaawaaaaaawaA.'] } },
    { id: 'cloudhat', name: 'Облачко', c: ['#ffffff', '#c8e4f8'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' ? ((e.x + e.y) % 3 ? a : c) : null); }, top: { rows: ['.......aaaaa......', '..aaa.aaaaaaa.....', '.aaaaaaaaaaaaaaa..', 'aaaaaaaaaaaaaaaaa.', 'aaaacaaaaaacaaaaaa', '.ccccc.cccccc.ccc.', '....c.....c....c..', '......c.......c...'] } },
    { id: 'heartband', name: 'Ободок с сердечками', c: ['#ff5b7f', '#ffffff'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' && (e.y === 3 || e.y === 4) ? a : null); }, top: { rows: ['.aa.aa.......aa.aa.', 'awaaaaa.....awaaaaa', 'aaaaaaA.....aaaaaaA', '.aaaaA.......aaaaA.', '..aaA.........aaA..', '...c...........c...', '....c.........c....'] } },
    { id: 'unicorn', name: 'Рог единорога', c: ['#ffe27a', '#ff9ad0'], keep: 1, draw(B, a, c) { B.wrap('head', 1, e => e.f === 'top' && e.y > 5 && (e.x === 3 || e.x === 4) ? a : e.f === 'back' && e.x > 2 && e.x < 5 ? c : null); }, top: { rows: ['.....a.....', '.....a.....', '....aAa....', '....aaa....', '....Aaa....', '...aaAaa...', '...aaaaA...', '.cccaaAccc.', 'ccCcccccCcc'] } },
  ];

  const FULL = ['ffffffff', 'fwllllll', 'fwllllll', 'flllllll', 'ffffffff'];
  const GLASSES = [
    { id: 'round', name: 'Круглые', c: ['#5a3a24', '#d6eef8'], see: .3, big: ['........', 'fl.ff.lf'], lens: ['.ffffff.', 'fwlllllf', 'fwlllllf', 'fllllllf', 'fllllllf', '.ffffff.'] },
    { id: 'square', name: 'Квадратные', c: ['#1f1f26', '#d6eef8'], see: .25, big: ['........', 'fl.ff.lf'], lens: ['ffffffff', 'fwlllllf', 'fwlllllf', 'fllllllf', 'ffffffff'] },
    { id: 'sun', name: 'Солнечные', c: ['#1b1a20', '#33313c'], see: 1, big: ['........', 'ffffffff', '.ll..ll.'], lens: ['ffffffff', 'fwwllllf', 'fwlllllf', 'fllllllf', '.ffffff.'] },
    { id: 'pixel', name: 'Дерзкие', c: ['#111114', '#111114'], see: 1, big: ['........', 'ffffffff', '.ff..ff.'], lens: ['ffffffff', 'fwwfffff', '.fwwfff.', '..ffff..'], bar: 1 },
    { id: 'threed', name: '3D-очки', c: ['#f4f4f4', '#e0384a'], see: .8, other: '#38b6e0', big: ['........', 'fllffrrf', '........'], lens: ['ffffffff', 'fwlllllf', 'fllllllf', 'fllllllf', 'ffffffff'] },
    { id: 'hearts', name: 'Сердечки', c: ['#d8345a', '#ff8aa8'], see: .85, big: ['.f.ff.f.', 'flffffl.', '.f....f.'], lens: ['.ff..ff.', 'fwlffllf', 'fwlllllf', 'fllllllf', '.fllllf.', '..ffff..'] },
    { id: 'stars', name: 'Звёзды', c: ['#e0a020', '#ffe27a'], see: .9, big: ['.f....f.', 'fllffllf', '.f....f.'], lens: ['...ff...', '..fllf..', 'fffllfff', 'fwlllllf', '.fllllf.', 'ff.ff.ff'] },
    { id: 'aviator', name: 'Авиаторы', c: ['#d8b04a', '#5a4a30'], see: .85, big: ['........', 'ffffffff', '.ll..ll.'], lens: ['ffffffff', 'fwwllllf', 'fwlllllf', 'fllllllf', '.flllff.', '..fff...'] },
    { id: 'monocle', name: 'Монокль', c: ['#d8b04a', '#e8f6fb'], see: .35, one: 1, big: ['........', '....fllf', '.......f'], lens: ['.ffffff.', 'fwlllllf', 'fwlllllf', 'fllllllf', 'fllllllf', '.ffffff.', '......f.', '......f.'] },
    { id: 'ski', name: 'Лыжные', c: ['#26282f', '#f08a3a'], see: .85, wide: 1, big: ['ffffffff', 'fllllllf', 'ffffffff'], lens: FULL },
    { id: 'patch', name: 'Повязка пирата', c: ['#1b1a20', '#2a2833'], see: 1, one: 1, big: ['ffffffff', '....flll', '.....ll.'], lens: ['ffffffff', 'fllllllf', 'fllllllf', 'fllllllf', '.fllllf.', '..ffff..'], strap: 1 },
    { id: 'visor', name: 'Кибервизор', c: ['#3a3f52', '#3be0e8'], see: .9, wide: 1, big: ['........', 'llllllll', 'ffffffff'], lens: ['ffffffff', 'llllllll', 'lwwlllll', 'llllllll', 'ffffffff'] },
    { id: 'cateye', name: 'Кошачий глаз', c: ['#8a1f5a', '#f4d8ec'], see: .35, big: ['f......f', 'fl.ff.lf'], lens: ['ff....ff', 'ffffffff', 'fwlllllf', 'fllllllf', '.ffffff.'] },
    { id: 'steampunk', name: 'Гогглы механика', c: ['#a8743d', '#5fd0b0'], see: .8, big: ['.ff..ff.', 'fllffllf', '.ff..ff.'], lens: ['.ffffff.', 'ffffffff', 'fwwllllf', 'fwlllllf', 'fllllllf', 'ffffffff', '.ffffff.'], strap: 1 },
    { id: 'rainbowg', name: 'Радужные очки', c: ['#ffffff', '#ff7ab8'], see: .85, other: '#58d0ff', big: ['........', 'ffffffff', '.ll..rr.'], lens: ['ffffffff', 'fwwllllf', 'fwlllllf', 'fllllllf', '.ffffff.'] },
    { id: 'vr', name: 'Шлем VR', c: ['#26282f', '#4a4f5e'], see: 1, wide: 1, big: ['ffffffff', 'fllllllf', 'ffffffff'], lens: ['ffffffff', 'fwwllllf', 'fllllllf', 'fllllllf', 'fllllllf', 'ffffffff'], strap: 1 },
    { id: 'mask', name: 'Карнавальная маска', c: ['#7a2f9c', '#ffd84a'], see: .3, wide: 0, big: ['f.ffff.f', 'fl.ff.lf', 'ff....ff'], lens: ['f......f', 'ffffffff', 'ff.ll.ff', 'ff.ll.ff', 'ffffffff', '.ff..ff.'], bar: 1 },
    { id: 'daisy', name: 'Ромашки', c: ['#ffffff', '#ffd84a'], see: .9, big: ['.f....f.', 'fllffllf', '.f....f.'], lens: ['.ff.ff..', 'ffffffff', 'fflllff.', 'ffllllff', '.fflllff', 'ffffffff', '..ff.ff.'] },
    { id: 'eyepatchheart', name: 'Сердечко на глазу', c: ['#ff5b7f', '#ffc2cc'], see: 1, one: 1, big: ['........', '.....f.f', '.....fff'], lens: ['.ff..ff.', 'fwlffllf', 'fwlllllf', '.flllff.', '..fff...'] },
  ];

  const EXTRAS = [
    { id: 'scarf', name: 'Шарф', c: ['#d8403a', '#ffffff'], draw(B, a, c) { B.wrap('body', 1, e => e.f === 'top' ? a : side(e) && e.y < 2 ? ((e.x + e.y) % 3 ? a : c) : e.f === 'front' && e.x > 4 && e.x < 7 && e.y < 8 ? (e.y === 7 ? c : a) : null); } },
    { id: 'backpack', name: 'Рюкзак', c: ['#b8763a', '#6a4322'], draw(B, a, c) { B.wrap('body', 1, e => e.f === 'back' && e.y > 0 && e.y < 10 && e.x > 0 && e.x < 7 ? (e.y === 4 || e.x === 1 || e.x === 6 ? c : a) : e.f === 'front' && (e.x === 1 || e.x === 6) && e.y < 8 ? c : null); } },
    { id: 'gloves', name: 'Перчатки', c: ['#3b3a44', '#8d8a98'], draw(B, a, c) { B.wrap(ARMS, 1, e => e.f === 'bottom' ? a : side(e) && e.y > 8 ? (e.y === 9 ? c : a) : null); } },
    { id: 'belt', name: 'Ремень', c: ['#5a3a22', '#f2c83f'], draw(B, a, c) { B.wrap('body', 1, e => side(e) && e.y === 10 ? a : null); B.art('body', 1, 'front', 3, 10, ['cc'], { c }); } },
    { id: 'medal', name: 'Медаль', c: ['#33507f', '#f2c83f'], draw(B, a, c) { B.art('body', 1, 'front', 2, 0, ['a..a', 'a..a', '.aa.', '.cc.', '.cc.'], { a, c }); } },
    { id: 'bag', name: 'Сумка через плечо', c: ['#7a4e2c', '#d8a94a'], draw(B, a, c) { B.wrap('body', 1, e => e.f === 'front' && Math.abs(e.x - e.y * .8) < .7 && e.y < 9 ? a : e.f === 'back' && Math.abs(7 - e.x - e.y * .8) < .7 && e.y < 9 ? a : (e.f === 'left' && e.y > 6 && e.y < 11) ? (e.y === 8 && (e.x === 1 || e.x === 2) ? c : a) : null); } },
    { id: 'bowtie', name: 'Бабочка', c: ['#b8323a', '#7a1f28'], draw(B, a, c) { B.art('body', 1, 'front', 2, 0, ['a..a', 'acca', 'a..a'], { a, c }); } },
    { id: 'jetpack', name: 'Реактивный ранец', c: ['#c8ccd4', '#e8505b'], draw(B, a, c) { B.wrap('body', 1, e => e.f === 'back' && e.y < 10 && e.x !== 3 && e.x !== 4 && e.x > 0 && e.x < 7 ? (e.y < 2 ? c : e.y === 9 ? '#4a4654' : e.x % 3 === 1 ? mul(a, 1.2) : a) : e.f === 'back' && (e.x === 3 || e.x === 4) && e.y > 2 && e.y < 7 ? '#5a5666' : e.f === 'front' && (e.x === 1 || e.x === 6) && e.y < 8 ? '#5a5666' : null); } },
    { id: 'quiver', name: 'Колчан со стрелами', c: ['#8a5a30', '#e8303c'], draw(B, a, c) { B.wrap('body', 1, e => e.f === 'back' && e.x > 3 && e.x < 7 && e.y > 1 && e.y < 10 ? (e.y === 3 ? '#5a3a1e' : a) : e.f === 'back' && e.y < 2 && e.x > 3 && e.x < 7 ? (e.x === 5 ? '#ffffff' : c) : e.f === 'front' && Math.abs(e.x - e.y * .8) < .7 && e.y < 9 ? '#5a3a1e' : null); } },
    { id: 'fairy', name: 'Крылышки феи', c: ['#c8f0ff', '#f0a8ff'], draw(B, a, c) { B.art('body', 1, 'back', 0, 0, ['aa....aa', 'aca..aca', 'acca.cca'.slice(0, 8), 'aac..caa', '.aa..aa.', '..a..a..', '.ac..ca.', '.aa..aa.'], { a, c }); } },
    { id: 'watch', name: 'Часы', c: ['#26282f', '#58e06a'], draw(B, a, c) { B.wrap('armL', 1, e => side(e) && e.y === 9 ? (e.f === 'left' && (e.x === 1 || e.x === 2) ? c : a) : null); } },
    { id: 'apron', name: 'Фартук', c: ['#e8505b', '#ffffff'], draw(B, a, c) { B.wrap('body', 1, e => e.f === 'front' && e.x > 0 && e.x < 7 && e.y > 2 ? (e.y === 3 || (e.y === 8 && e.x > 1 && e.x < 6) ? c : a) : e.f === 'front' && e.y < 3 && (e.x === 1 || e.x === 6) ? a : side(e) && e.y === 7 ? a : null); B.wrap(LEGS, 1, e => e.f === 'front' && e.y < 4 ? (e.y === 3 ? c : a) : null); } },
    { id: 'chain', name: 'Золотая цепь', c: ['#f2c83f', '#fff6c8'], draw(B, a, c) { B.art('body', 1, 'front', 1, 0, ['a....a', 'a....a', '.a..a.', '..aa..', '..cc..'], { a, c }); } },
    { id: 'guitarback', name: 'Гитара за спиной', c: ['#c8723a', '#5a3a22'], draw(B, a, c) { B.art('body', 1, 'back', 1, 0, ['....cc', '...cc.', '...c..', '..aa..', '.aaaa.', '.akka.', 'aakkaa', 'aaaaaa', 'aaaaaa', '.aaaa.'], { a, c, k: '#2a1c16' }); B.wrap('body', 1, e => e.f === 'front' && Math.abs(e.x - e.y * .8) < .7 && e.y < 9 ? c : null); } },
    { id: 'floaties', name: 'Надувные нарукавники', c: ['#ff9a2c', '#ffffff'], draw(B, a, c) { B.wrap(ARMS, 1, e => side(e) && e.y > 0 && e.y < 5 ? (e.y === 2 || e.y === 3 ? a : c) : null); } },
    { id: 'plushpack', name: 'Мишка за спиной', c: ['#c8864a', '#ffe0b8'], draw(B, a, c) { B.art('body', 1, 'back', 1, 0, ['aa..aa', 'aaaaaa', 'akaaka', 'aaccaa', '.acca.', 'aaaaaa', 'acccca', 'acccca', 'aa..aa'], { a, c, k: '#3b2a22' }); B.wrap('body', 1, e => e.f === 'front' && (e.x === 1 || e.x === 6) && e.y < 8 ? a : null); } },
    { id: 'foxtail', name: 'Лисий хвост', c: ['#f08a3c', '#fff0e0'], draw(B, a, c) { B.art('body', 1, 'back', 2, 7, ['.aa.', 'aaaa', 'aaaa', 'aaaa', 'cccc'], { a, c }); B.wrap(LEGS, 1, e => e.f === 'back' && e.y < 5 && (e.part === 'legR' ? e.x < 2 : e.x > 1) ? (e.y > 2 ? c : a) : null); } },
    { id: 'heartneck', name: 'Кулон-сердечко', c: ['#ff5b7f', '#e8edf5'], draw(B, a, c) { B.art('body', 1, 'front', 1, 0, ['c....c', '.c..c.', '.a.a..', '.aaa..', '..a...'], { a, c }); } },
    { id: 'flowerpin', name: 'Букетик', c: ['#ff9ac0', '#ffe27a'], draw(B, a, c) { B.art('body', 1, 'front', 5, 1, ['.a.', 'aca', '.ab', '.b.'], { a, c, b: '#4fae4a' }); } },
  ];

  const pic = (rows, x0, y0, colors, base) => (x, y) => { const ch = rows[y - y0]?.[x - x0]; return ch && colors[ch] ? colors[ch] : base(x, y); };
  const fold = a => (x, y) => mul(a, 1.06 - y * .014 - (x % 3 === 2 ? .07 : 0));
  const CAPES = [
    { id: 'plain', name: 'Простой', c: ['#b8323a', '#f2c83f'], at: (a, c) => (x, y) => y > 14 ? c : fold(a)(x, y) },
    { id: 'stripe', name: 'Полосы', c: ['#2f7fc0', '#ffffff'], at: (a, c) => (x, y) => x > 3 && x < 6 ? c : fold(a)(x, y) },
    { id: 'creeper', name: 'Крипер', c: ['#4f9a3f', '#16241a'], at: (a, c) => pic(['kk..kk', 'kk..kk', '..kk..', '.kkkk.', '.kkkk.', '.k..k.'], 2, 4, { k: c }, (x, y) => mul(a, .84 + grain(x, y) * .3)) },
    { id: 'heart', name: 'Сердце', c: ['#2b2833', '#e8405a'], at: (a, c) => pic(['.cc..cc.', 'cwcccccc', 'cccccccc', '.cccccc.', '..cccc..', '...cc...'], 1, 4, { c, w: '#ffd0d8' }, fold(a)) },
    { id: 'stars', name: 'Звёздное небо', c: ['#232a5c', '#ffe9a0'], at: (a, c) => (x, y) => { const n = grain(x * 3 + 1, y * 7); return n > .9 ? '#ffffff' : n > .83 ? c : mix(a, '#6a3f9c', y / 15); } },
    { id: 'flame', name: 'Пламя', c: ['#3a1a1c', '#ff8a2c'], at: (a, c) => (x, y) => { const h = 6 + grain(x, 3) * 5; return y > h + 5 ? '#ffe27a' : y > h + 2 ? c : y > h ? mix(c, '#c62f1c', .7) : fold(a)(x, y); } },
    { id: 'snow', name: 'Снежинка', c: ['#3a78b8', '#ffffff'], at: (a, c) => pic(['...cc...', 'c..cc..c', '.c.cc.c.', '..cccc..', 'cccccccc', '..cccc..', '.c.cc.c.', 'c..cc..c', '...cc...'], 1, 3, { c }, fold(a)) },
    { id: 'moon', name: 'Луна', c: ['#1f2440', '#f4ecc8'], at: (a, c) => pic(['..cccc..', '.ccc....', 'ccc.....', 'ccc....c', 'cccc..cc', '.cccccc.', '..cccc..'], 1, 3, { c }, (x, y) => grain(x * 5, y * 3) > .93 ? '#ffffff' : fold(a)(x, y)) },
    { id: 'checker', name: 'Шахматы', c: ['#1f1f24', '#f0ede6'], at: (a, c) => (x, y) => (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? a : c },
    { id: 'rainbow', name: 'Радуга', c: ['#e0475a', '#5a6fe0'], at: (a, c) => (x, y) => { const s = [a, '#f08a3a', '#f2c83f', '#5fb84a', '#3aa0e0', c, '#9a5ad0', '#d868b8'][y >> 1]; return mul(s, x % 3 === 2 ? .92 : 1.03); } },
    { id: 'sword', name: 'Меч', c: ['#3d4250', '#7df0e6'], at: (a, c) => pic(['.......c', '......cc', '.....cc.', '....cc..', 'd..cc...', 'ddcc....', '.dd.....', 'bddd....', 'b..d....'], 1, 3, { c, d: '#2fa9a5', b: '#a8743d' }, fold(a)) },
    { id: 'ender', name: 'Око Края', c: ['#1a1424', '#5fe0b0'], at: (a, c) => pic(['..cccc..', '.cddddc.', 'cddkkddc', 'cddkkddc', '.cddddc.', '..cccc..'], 1, 4, { c, d: mul(c, .6), k: '#0d1614' }, (x, y) => grain(x * 2, y) > .88 ? '#8a4fc0' : fold(a)(x, y)) },
    { id: 'bee', name: 'Пчела', c: ['#f2b52e', '#2a2024'], at: (a, c) => (x, y) => y % 6 > 2 ? c : fold(a)(x, y) },
    { id: 'paw', name: 'Лапка', c: ['#2c2a33', '#f7a8bc'], at: (a, c) => pic(['.cc..cc.', '.cc..cc.', 'c......c', 'cc.cc.cc', '..cccc..', '.cccccc.', '.cccccc.', '..c..c..'], 1, 3, { c }, fold(a)) },
    { id: 'king', name: 'Королевский', c: ['#8a1f34', '#ffffff'], at: (a, c) => (x, y) => y < 2 || y > 13 || x < 1 || x > 8 ? (grain(x * 9, y * 4) > .78 ? '#26201f' : c) : fold(a)(x, y) },
    { id: 'tree', name: 'Ёлка', c: ['#b8323a', '#3f8f4a'], at: (a, c) => pic(['....y...', '...cc...', '..cccc..', '...cr...', '..cccc..', '.crcccc.', '..cccc..', '.cccycc.', 'cccccccc', '...bb...'], 1, 3, { c, y: '#ffe27a', r: '#ff8aa0', b: '#6a4322' }, fold(a)) },
    { id: 'wings', name: 'Крылья', c: ['#cfe6f7', '#5a8ac0'], at: (a, c) => (x, y) => { const k = Math.abs(x - 4.5); return (y + Math.round(k * 1.4)) % 4 === 0 ? c : k < 1 ? mul(c, .8) : mul(a, 1 - y * .012); } },
    { id: 'dragon', name: 'Дракон', c: ['#2c2a33', '#e0483f'], at: (a, c) => pic(['c......c', 'cc.cc.cc', '.cccccc.', '..cycy..'.replace(/y/g, 'y'), '..cccc..', '.cc.cc..', 'cc..ccc.', '....c.cc', '...cc..c', '...c....'], 1, 2, { c, y: '#ffd84a' }, fold(a)) },
    { id: 'wave', name: 'Волны', c: ['#1f5fa8', '#d8f0ff'], at: (a, c) => (x, y) => { const h = Math.sin(x * .9 + Math.floor(y / 5) * 2) * 1.2 + (y % 5); return Math.abs(h - 2) < .8 ? c : mix(a, '#0f2f5c', y / 22); } },
    { id: 'pixelheart', name: 'Полоска жизней', c: ['#26282f', '#ff4a5e'], at: (a, c) => (x, y) => { const r = y % 5, k = ['.c.c.', 'ccccc', '.ccc.', '..c..', '.....'][r][x % 5]; return k === 'c' ? (y > 9 && x > 4 ? '#5a2a34' : c) : fold(a)(x, y); } },
    { id: 'galaxy', name: 'Галактика', c: ['#2a1a4c', '#ff8ae0'], at: (a, c) => (x, y) => { const d = Math.hypot(x - 4.5, (y - 7.5) * .8), n = Math.sin(d * 1.6 - Math.atan2(y - 7.5, x - 4.5) * 2); return grain(x * 7, y * 3) > .93 ? '#ffffff' : d < 1.3 ? '#fff0c8' : n > .45 ? mix(c, a, d / 9) : mix(a, '#0c0a1e', d / 11); } },
    { id: 'pizza', name: 'Пицца', c: ['#ffd05a', '#d8402c'], at: (a, c) => (x, y) => y < 2 ? '#c98642' : (x * 3 + y * 7) % 11 === 0 || (x * 3 + y * 7) % 11 === 3 ? c : (x + y * 2) % 13 === 0 ? '#4fae4a' : mul(a, .94 + grain(x, y) * .14) },
    { id: 'camo', name: 'Камуфляж', c: ['#6f7a4a', '#3d4630'], at: (a, c) => (x, y) => { const n = grain((x >> 1) + 5, (y >> 1) * 3 + 1); return n > .66 ? c : n < .26 ? mix(a, '#c9b98a', .5) : a; } },
    { id: 'sakura', name: 'Сакура', c: ['#fbe4ec', '#f06a9c'], at: (a, c) => pic(['bb......', '.bbb.cc.', '...bcwcc', '..cc.cc.', '.cwcb...', '..ccbb..', '......b.', '.cc...bb', 'cwcc..c.', '.cc..ccc'], 1, 2, { c, w: '#ffffff', b: '#6a3a4a' }, fold(a)) },
    { id: 'robotc', name: 'Микросхема', c: ['#14463a', '#5fe07a'], at: (a, c) => (x, y) => (x % 4 === 1 && y % 5 !== 2) || (y % 5 === 2 && x % 4 !== 3) ? c : (x % 4 === 3 && y % 5 === 2) ? '#ffd84a' : a },
    { id: 'bunny', name: 'Зайчик', c: ['#ffd6e2', '#ffffff'], at: (a, c) => pic(['.cc..cc.', '.cp..pc.', '.cc..cc.', '.cccccc.', 'cckcckcc', 'cccppccc', 'cpccccpc', '.cccccc.'], 1, 4, { c, p: '#ff8fb0', k: '#3b2a33' }, fold(a)) },
    { id: 'cloudy', name: 'Небо с облаками', c: ['#8ac8f8', '#ffffff'], at: (a, c) => pic(['.cc.......', 'cccc...cc.', '......cccc', '..........', '..ccc.....', '.ccccc....', '..........', '......cc..', '.....cccc.', 'cc........', 'ccc.......'], 0, 2, { c }, (x, y) => mix(a, '#fff0d8', y / 20)) },
    { id: 'kitty', name: 'Котик', c: ['#2c2a33', '#ffffff'], at: (a, c) => pic(['c......c', 'cc....cc', 'cccccccc', 'ckcccckc', 'cccppccc', 'cckcckcc', '.cccccc.'], 1, 4, { c, k: '#26222c', p: '#ff8fb0' }, fold(a)) },
    { id: 'strawb', name: 'Клубнички', c: ['#ffe8ee', '#f04a5e'], at: (a, c) => (x, y) => { const k = ['.g.', 'ccc', 'cwc', '.c.', '...'][y % 5]?.[(x + (Math.floor(y / 5) % 2) * 2) % 5]; return k === 'c' ? c : k === 'g' ? '#5fae4a' : k === 'w' ? '#ffe8c0' : fold(a)(x, y); } },
  ];
  function capeCanvas(id, main, accent) {
    const item = CAPES[id - 1]; if (!item) return null;
    const a = main || item.c[0], c = accent || item.c[1], at = item.at(a, c), out = document.createElement('canvas'); out.osyRaw = true; out.width = 64; out.height = 32;
    const g = out.getContext('2d'), dot = (color, x, y, w = 1, h = 1) => { g.fillStyle = hex(color); g.fillRect(x, y, w, h); };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) { dot(at(x, y), 1 + x, 1 + y); dot(mul(a, .62 - y * .006), 12 + x, 1 + y); }
    for (let y = 0; y < 16; y++) { dot(mul(at(0, y), .85), 0, 1 + y); dot(mul(at(9, y), .85), 11, 1 + y); }
    for (let x = 0; x < 10; x++) { dot(mul(at(x, 0), 1.1), 1 + x, 0); dot(mul(at(x, 15), .7), 11 + x, 0); }
    for (let y = 0; y < 20; y++) for (let x = 0; x < 10; x++) { const gone = y > 12 && x < (y - 12) * 1.1; if (gone) continue; dot(at(x, Math.min(15, Math.floor(y * .8))), 24 + x, 2 + y); dot(mul(a, .66), 36 + 9 - x, 2 + y); }
    dot(mul(a, .8), 22, 2, 2, 20); dot(mul(a, .8), 34, 2, 2, 20); dot(mul(a, 1.1), 24, 0, 20, 2);
    return out;
  }

  const KINDS = [
    { id: 'auto', name: 'Сама угадает' }, { id: 'human', name: 'Человек' }, { id: 'cat', name: 'Кот', nose: '#f29ab0', eye: '#8fd04a' }, { id: 'dog', name: 'Собака', nose: '#241c20', eye: '#5a3a22' }, { id: 'fox', name: 'Лиса', nose: '#241c20', eye: '#e0a030' },
    { id: 'bear', name: 'Медведь', nose: '#2a1c18', eye: '#33221c' }, { id: 'panda', name: 'Панда', nose: '#1f1c22', eye: '#2a2430' }, { id: 'rabbit', name: 'Кролик', nose: '#f08aa4', eye: '#7a3a4a' }, { id: 'pig', name: 'Свинка', nose: '#e8788e', eye: '#33242c' },
    { id: 'mouse', name: 'Мышка', nose: '#f29ab0', eye: '#2a2230' }, { id: 'frog', name: 'Лягушка', nose: '#3f7a34', eye: '#f2c83f' }, { id: 'chick', name: 'Птенец', nose: '#f29a2c', eye: '#2a2230' }, { id: 'robot', name: 'Робот', nose: '#5a6478', eye: '#3be0e8' }, { id: 'alien', name: 'Пришелец', nose: '#4a6a5a', eye: '#17131f' }, { id: 'skull', name: 'Скелет', nose: '#3a3640', eye: '#1c1a22' },
    { id: 'wolf', name: 'Волк', nose: '#1f1c22', eye: '#8ac0e8' }, { id: 'tiger', name: 'Тигр', nose: '#e88a94', eye: '#f2c83f' }, { id: 'raccoon', name: 'Енот', nose: '#1f1c22', eye: '#e8c04a' }, { id: 'koala', name: 'Коала', nose: '#2a2630', eye: '#2a2230' }, { id: 'owl', name: 'Сова', nose: '#f29a2c', eye: '#c8861e' }, { id: 'dino', name: 'Дракончик', nose: '#2f6a34', eye: '#f2742c' },
  ];
  const EYES = [{ id: '', name: 'Как у мордочки' }, { id: 'shine', name: 'Блестящие' }, { id: 'lash', name: 'С ресничками' }, { id: 'round', name: 'Бусинки' }, { id: 'dots', name: 'Точечки' }, { id: 'star', name: 'Со звёздочкой' }, { id: 'heart', name: 'С сердечком' }, { id: 'sleepy', name: 'Сонные' }, { id: 'slit', name: 'Кошачьи' }, { id: 'button', name: 'Пуговки' }];
  const BLUSH = [{ id: '', name: 'Без румянца' }, { id: 'soft', name: 'Нежный' }, { id: 'round', name: 'Румяные щёки' }, { id: 'lines', name: 'Смущённый' }, { id: 'hearts', name: 'Сердечки на щеках' }, { id: 'stars', name: 'Звёздочки' }, { id: 'freckles', name: 'Веснушки на щеках' }];
  const VARIANTS = ['Обычная', 'Светлая мордочка', 'Полоски', 'Веснушки', 'Клычок', 'Пятно на глазу'];
  const MOODS = [
    { id: '', name: 'Как на скине' }, { id: 'calm', name: 'Спокойное', eye: ['wi', 'ss'], mouth: ['ssss', 'skks'] }, { id: 'happy', name: 'Улыбка', eye: ['wi', 'ss'], mouth: ['kssk', 'skks'] }, { id: 'laugh', name: 'Смех', eye: ['kk', 'ss'], mouth: ['kwwk', 'sttk'] },
    { id: 'sad', name: 'Грусть', eye: ['wi', 'ss'], mouth: ['skks', 'kssk'], brow: 'in' }, { id: 'angry', name: 'Злость', eye: ['wi', 'ss'], mouth: ['ssss', 'kkkk'], brow: 'out' }, { id: 'wow', name: 'Удивление', eye: ['wi', 'ww'], mouth: ['skks', 'skks'] }, { id: 'sleepy', name: 'Сонное', eye: ['ss', 'kk'], mouth: ['ssss', 'skks'] },
    { id: 'wink', name: 'Подмигивание', eye: ['wi', 'ss'], other: ['kk', 'ss'], mouth: ['kssk', 'skks'] }, { id: 'love', name: 'Влюблённое', eye: ['rr', 'rr'], mouth: ['kssk', 'skks'] }, { id: 'shy', name: 'Смущение', eye: ['wi', 'cc'], mouth: ['ssss', 'skks'] }, { id: 'cheeky', name: 'Показывает язык', eye: ['kk', 'ss'], mouth: ['kkkk', 'stts'] }, { id: 'smug', name: 'Хитрое', eye: ['kk', 'wi'], mouth: ['sssk', 'kkks'] },
    { id: 'uwu', name: 'Милашка', eye: ['kk', 'cc'], mouth: ['kskk', 'skss'] }, { id: 'proud', name: 'Гордость', eye: ['ss', 'kk'], mouth: ['kssk', 'skks'], brow: 'in' }, { id: 'sob', name: 'Слёзы', eye: ['kk', 'bs'], mouth: ['skks', 'kssk'], brow: 'in' }, { id: 'sparkle', name: 'Восторг', eye: ['wp', 'pw'], mouth: ['kwwk', 'sttk'] }, { id: 'sly', name: 'Коварство', eye: ['kk', 'wi'], mouth: ['kssk', 'skkk'], brow: 'out' }, { id: 'blank', name: 'Без эмоций', eye: ['ps', 'ss'], mouth: ['ssss', 'kkkk'] }, { id: 'kiss', name: 'Поцелуй', eye: ['ss', 'kk'], mouth: ['srrs', 'srrs'] }, { id: 'brave', name: 'Решимость', eye: ['wi', 'ss'], mouth: ['kssk', 'skks'], brow: 'out' },
    { id: 'star', name: 'Звёзды в глазах', eye: ['yy', 'yy'], mouth: ['kwwk', 'sttk'] }, { id: 'drool', name: 'Вкуснятина', eye: ['yy', 'yy'], mouth: ['kwwk', 'sttb'] }, { id: 'sleep', name: 'Сладкий сон', eye: ['ss', 'kk'], mouth: ['ssss', 'skks'] }, { id: 'cry', name: 'Рёва', eye: ['kk', 'bb'], mouth: ['skks', 'kttk'], brow: 'in' }, { id: 'giddy', name: 'Дразнилка', eye: ['wi', 'ss'], other: ['kk', 'ss'], mouth: ['kkkk', 'stts'] }, { id: 'whistle', name: 'Насвистывает', eye: ['ss', 'kk'], mouth: ['ssks', 'ssks'] }, { id: 'relief', name: 'Умиление', eye: ['ss', 'kk'], mouth: ['kssk', 'skks'], brow: 'in' }, { id: 'hype', name: 'Ура!', eye: ['wp', 'pw'], mouth: ['kwwk', 'kttk'], brow: 'out' },
  ];
  const eyeFor = (look, info) => { const n = look.kind || info.kind || 1, k = KINDS[n]; return look.eye || ((n === info.kind || ['human', 'cat', 'fox', 'wolf', 'tiger', 'frog', 'raccoon', 'dino'].includes(k.id)) && info.eye) || k.eye || '#3b5a9c'; };
  function bakeFace(B, look, info) {
    const kind = KINDS[look.kind || info.kind || 1] || KINDS[1], mood = MOODS[look.mood || 1], beast = kind.id !== 'human', skin = info.tone, dark = lum(skin) < .3, line = dark ? mul(skin, 1.3) : mul(skin, .42), eye = eyeFor(look, info);
    const light = look.variant === 1 || ['fox', 'panda', 'wolf', 'tiger', 'raccoon'].includes(kind.id) ? mix(skin, '#ffffff', dark ? .55 : .7) : kind.id === 'dog' || kind.id === 'bear' ? mix(skin, '#ffffff', .35) : null;
    const C = { w: beast ? eye : '#ffffff', i: beast ? '#17131a' : eye, k: line, r: '#ff3f63', t: '#ff7f8f', c: mix(skin, '#ff6a80', .5), p: '#1c1822', b: '#7fd0ff', y: '#ffd33d' };
    if (kind.id === 'robot') Object.assign(C, { i: '#eaffff', k: eye }); if (kind.id === 'alien' || kind.id === 'skull') C.w = eye;
    for (let y = 3; y < 8; y++) for (let x = 0; x < 8; x++) { if ((x === 0 || x === 7) && !beast) continue; B.px('head', 1, 'front', x, y, ''); B.px('head', 0, 'front', x, y, skin); }
    if (info.giant) for (const layer of [0, 1]) B.wrap('head', layer, (e => ['right', 'left'].includes(e.f) && e.y > 2 && (e.f === 'right' ? e.x > 4 : e.x < 3) ? (layer ? '' : skin) : null));
    const set = (x, y, c) => { if (c) B.px('head', 0, 'front', x, y, c, true); };
    if (light) for (const [x, y] of [[2, 5], [3, 5], [4, 5], [5, 5], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6], [2, 7], [3, 7], [4, 7], [5, 7]]) set(x, y, light);
    if (kind.id === 'raccoon') for (const x of [0, 1, 2, 5, 6, 7]) for (const y of [3, 4]) set(x, y, '#33303c');
    if (kind.id === 'owl') for (const x of [0, 1, 2, 5, 6, 7]) for (const y of [2, 3, 4, 5]) set(x, y, mix(skin, '#ffffff', .55));
    if (kind.id === 'panda') for (const x of [0, 1, 2, 5, 6, 7]) for (const y of [3, 4]) set(x, y, '#26232c');
    if (look.variant === 2 || kind.id === 'tiger') for (const [x, y] of [[3, 3], [4, 3], [0, 5], [7, 5], [0, 7], [7, 7]]) set(x, y, mul(skin, dark ? 1.4 : .5));
    if (look.variant === 3) for (const [x, y] of [[1, 5], [6, 5]]) set(x, y, mix(skin, '#8a4a2c', .5));
    if (look.variant === 5) for (const [x, y] of [[5, 3], [6, 3], [7, 3], [7, 4], [5, 5], [6, 5]]) set(x, y, mix(skin, dark ? '#ffffff' : '#3a2620', .5));
    const tallEye = rows => beast && rows[0] === 'wi' && rows[1] !== 'ww' ? [rows[0], rows[0]] : rows, pair = [mood.eye, mood.other || mood.eye].map(tallEye);
    pair.forEach((rows, n) => rows.forEach((row, y) => [...row].forEach((ch, x) => set(n ? 6 - x : 1 + x, (beast ? 3 : 4) + y, C[ch]))));
    const style = EYES[look.eyes || 0]?.id; if (style && !mood.other && ['wi', 'wp', 'ps'].includes(mood.eye[0])) for (const n of [0, 1]) { const dot = (x, y, c) => set(n ? 6 - x : 1 + x, 3 + y, c), dk = '#1c1626'; if (style === 'dots') { dot(0, 0, skin); dot(1, 0, skin); dot(0, 1, skin); dot(1, 1, dk); } else { dot(0, 0, dk); dot(1, 0, ['star', 'heart'].includes(style) ? (style === 'star' ? '#ffe27a' : '#ff8fb0') : '#ffffff'); dot(0, 1, style === 'round' || style === 'button' ? dk : eye); dot(1, 1, style === 'round' ? dk : mul(eye, 1.35)); if (style === 'sleepy') { dot(0, 0, mul(skin, .8)); dot(1, 0, mul(skin, .8)); } } }
    const cheek = BLUSH[look.blush || 0]?.id; if (cheek) for (const x of cheek === 'freckles' ? [1, 6] : [0, 1, 6, 7]) set(x, 5 + (beast ? 1 : 0), cheek === 'stars' ? '#ffd84a' : cheek === 'freckles' ? mul(skin, .7) : mix(skin, '#ff6a88', cheek === 'soft' ? .4 : .7));
    if (mood.brow) for (const n of [0, 1]) for (const x of [0, 1]) if (mood.brow === 'out' ? x : !x || lum(skin) > .3) set(n ? 6 - x : 1 + x, beast ? 2 : 3, mood.brow === 'out' ? line : x ? line : null);
    mood.mouth.forEach((row, y) => [...row].forEach((ch, x) => set(2 + x, 6 + y, C[ch] && ch === 'w' ? '#ffffff' : C[ch])));
    if (beast && kind.nose) { set(3, 5, kind.nose); set(4, 5, kind.nose); if (kind.id === 'pig') { set(2, 5, kind.nose); set(5, 5, kind.nose); set(3, 5, mul(kind.nose, .6)); set(4, 5, mul(kind.nose, .6)); } }
    if (look.variant === 4) set(5, 7, '#ffffff'); if (kind.id === 'rabbit') { set(3, 7, '#ffffff'); set(4, 7, '#ffffff'); }
  }

  const MARK = [79, 83, 89], cell = n => ((16 + (n >> 3)) * 64 + 56 + (n & 7)) * 4;
  function readMeta(data) {
    const p = n => { const i = cell(n); return data[i + 3] < 250 ? null : [data[i], data[i + 1], data[i + 2]]; }, head = p(0);
    if (!head || head.some((v, i) => v !== MARK[i])) return null;
    const a = p(1), b = p(3), f = p(4); if (!a || !b || !f || ([...a, ...b].reduce((s, v) => s + v, 0) & 255) !== f[2]) return null;
    const near = (v, list) => v <= list.length ? v : 0;
    return { kind: a[0] < KINDS.length ? a[0] : 0, mood: a[1] < MOODS.length ? a[1] : 0, variant: a[2] < VARIANTS.length ? a[2] : 0, eyes: p(13) && p(13)[0] < EYES.length ? p(13)[0] : 0, blush: p(13) && p(13)[1] < BLUSH.length ? p(13)[1] : 0, eye: f[0] & 1 ? hex(p(2)) : '', faced: !!(f[0] & 2), tone: p(12) ? hex(p(12)) : '', hat: near(b[0], HATS), glasses: near(b[1], GLASSES), cape: near(b[2], CAPES), hair: near(f[1], HAIR), hatC: [p(5), p(6)].map(c => c && hex(c)), glassesC: [p(7), p(8)].map(c => c && hex(c)), capeC: [p(9), p(10)].map(c => c && hex(c)), hairC: [p(11), p(11)].map(c => c && hex(c)) };
  }
  function writeMeta(data, m) {
    const put = (n, c) => { const i = cell(n); if (!c) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; return; } const v = rgb(c); data[i] = v[0]; data[i + 1] = v[1]; data[i + 2] = v[2]; data[i + 3] = 255; };
    const used = m && (m.faced || m.hat || m.glasses || m.cape || m.hair);
    if (!used) { if (readMeta(data)) for (let n = 0; n < 16; n++) put(n, null); return; }
    const a = [m.kind || 0, m.mood || 0, m.variant || 0], b = [m.hat || 0, m.glasses || 0, m.cape || 0];
    put(0, MARK); put(1, a); put(2, m.eye || '#000000'); put(3, b); put(4, [(m.eye ? 1 : 0) | (m.faced ? 2 : 0), m.hair || 0, [...a, ...b].reduce((s, v) => s + v, 0) & 255]);
    [m.hatC, m.glassesC, m.capeC].forEach((c, k) => { put(5 + k * 2, c?.[0] || '#000000'); put(6 + k * 2, c?.[1] || '#000000'); }); put(11, m.hairC?.[0] || '#000000'); put(12, m.tone || null); put(13, m.eyes || m.blush ? [m.eyes || 0, m.blush || 0, 0] : null);
  }

  const SLOTS = { hair: HAIR, top: TOPS, bottom: BOTTOMS, shoes: SHOES, extra: EXTRAS, hat: HATS, glasses: GLASSES, cape: CAPES };
  function bake(base, look, info, slim) {
    const data = new Uint8ClampedArray(base), owner = new Array(4096).fill(''), B = brush(data, slim, owner), old = readMeta(base) || {};
    const wear = slot => { const pick = look[slot], item = pick && SLOTS[slot][pick[0] - 1]; return item ? { item, a: pick[1] || item.c[0], c: pick[2] || item.c[1] || item.c[0] } : null; };
    const now = Object.fromEntries(Object.keys(SLOTS).map(slot => [slot, wear(slot)]));
    B.tag = 'top'; if (now.top) { B.wrap('body', 0, info.tone); B.wrap(ARMS, 0, info.tone); B.wrap('body', 1, ''); B.wrap(ARMS, 1, ''); }
    B.tag = 'bottom'; if (now.bottom) { B.wrap(LEGS, 0, info.tone); B.wrap(LEGS, 1, ''); }
    B.tag = 'hair'; if (now.hair) now.hair.item.draw(B, now.hair.a, now.hair.c, info.tone);
    const faced = !!(look.mood || look.kind || look.variant || look.eye || look.eyes || look.blush); B.tag = 'face'; if (faced) bakeFace(B, look, info);
    for (const slot of ['bottom', 'top', 'shoes', 'extra']) if (now[slot]) { B.tag = slot; if (slot === 'shoes') B.wrap(LEGS, 1, e => side(e) && e.y > 8 || e.f === 'bottom' ? '' : null); now[slot].item.draw(B, now[slot].a, now[slot].c, info.tone); }
    B.tag = 'hat'; if (now.hat) { if (!now.hat.item.keep) clearTop(B); now.hat.item.draw(B, now.hat.a, now.hat.c, info.tone); }
    B.tag = 'glasses'; if (now.glasses) {
      const { item, a, c } = now.glasses, colors = { f: a, l: item.see < .5 ? mix(c, info.tone, .35) : c, r: item.other || c };
      item.big.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch] && !(item.see < .5 && ch === 'l')) B.px('head', 1, 'front', x, 3 + y, colors[ch], true); }));
      if (!item.one || item.strap) B.wrap('head', 1, e => (e.f === 'right' || e.f === 'left' || (item.strap && e.f === 'back')) && e.y === (item.strap ? 3 : 4) && (item.strap || item.wide || (e.f === 'right' ? e.x > 2 : e.x < 5)) ? a : null);
    }
    const mark = slot => look[slot] ? [look[slot][0], [now[slot].a, now[slot].c]] : slot === 'cape' ? [0, null] : [old[slot] || 0, old[slot + 'C']];
    const [hat, hatC] = mark('hat'), [glasses, glassesC] = mark('glasses'), [cape, capeC] = mark('cape'), [hairId, hairC] = mark('hair');
    writeMeta(data, { faced: faced || old.faced, kind: look.kind || info.kind || 1, mood: faced ? look.mood : old.mood, variant: faced ? look.variant : old.variant, eyes: faced ? look.eyes : old.eyes, blush: faced ? look.blush : old.blush, eye: eyeFor(look, info), tone: hex(info.tone), hat, hatC, glasses, glassesC, cape, capeC, hair: hairId, hairC });
    return { data, owner };
  }
  const suits = new WeakMap();
  function armored(img, colors, slim, tone) {
    let kept = suits.get(img); if (!kept) suits.set(img, kept = new Map()); const key = colors.join(); if (kept.has(key)) return kept.get(key);
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.osyRaw = true; c.width = c.height = 64; g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, img.width, img.height, 0, 0, 64, img.height * 2 <= img.width ? 32 : 64); if (img.height * 2 <= img.width) return kept.set(key, null), null;
    const data = g.getImageData(0, 0, 64, 64).data, old = readMeta(data) || {}, B = brush(data, slim, []), [head, chest, legs, feet] = colors, by = (list, id) => list.find(i => i.id === id);
    if (legs) by(BOTTOMS, 'greaves').draw(B, legs, mul(legs, .45), tone); if (chest) by(TOPS, 'armor').draw(B, chest, mul(chest, .5), tone); if (feet) by(SHOES, 'sabatons').draw(B, feet, mul(feet, .7), tone); if (head) { clearTop(B); by(HATS, 'helmet').draw(B, head, mul(head, .72), tone); }
    if (head) writeMeta(data, { ...old, faced: old.faced, hat: HATS.findIndex(h => h.id === 'helmet') + 1, hatC: [hex(head), hex(mul(head, .72))], tone: old.tone || tone }); g.putImageData(new ImageData(new Uint8ClampedArray(data), 64, 64), 0, 0); kept.set(key, c); return c;
  }
  const metaOf = canvas => { try { return readMeta(canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, 64, 64).data); } catch { return null; } };
  async function capeOf(url) {
    const img = await window.osySkin.load(url); if (img.width !== 64 || img.height !== 64) return null;
    const c = document.createElement('canvas'); c.osyRaw = true; c.width = c.height = 64; c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
    const m = metaOf(c); return m?.cape ? capeCanvas(m.cape, ...m.capeC) : null;
  }
  window.osyOutfit = { EYES, BLUSH, armored, SLOTS, HATS, GLASSES, CAPES, HAIR, KINDS, MOODS, VARIANTS, bake, readMeta, writeMeta, metaOf, capeCanvas, capeOf, mul, mix, lum, rgb, hex };
})();
