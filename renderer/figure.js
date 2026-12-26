(() => {
  const PARTS = [
    [0, 4, 8, 8, 8, 0, 0, 32, 0, .5], [0, 14, 8, 12, 4, 16, 16, 16, 32, .25],
    [-6, 14, 4, 12, 4, 40, 16, 40, 32, .25], [6, 14, 4, 12, 4, 32, 48, 48, 48, .25],
    [-2, 26, 4, 12, 4, 0, 16, 0, 32, .25], [2, 26, 4, 12, 4, 16, 48, 0, 48, .25],
  ];
  const FAR = 78;

  function build(slim) {
    const list = [];
    for (const [x, y, w0, h, d, u, v, lu, lv, grow] of PARTS) {
      const arm = w0 === 4 && y === 14, w = arm && slim ? 3 : w0, cx = arm && slim ? Math.sign(x) * 5.5 : x;
      for (const layer of [0, 1]) {
        const g = layer ? grow : 0, a = w / 2 + g, b = h / 2 + g, c = d / 2 + g, tu = layer ? lu : u, tv = layer ? lv : v;
        const add = (corner, right, down, normal, rect, light) => list.push({ p: [corner[0] + cx, corner[1] + y - 16, corner[2]], r: right, d: down, n: normal, rect, layer, light });
        add([-a, -b, c], [2 * a, 0, 0], [0, 2 * b, 0], [0, 0, 1], [tu + d, tv + d, w, h], 1);
        add([a, -b, -c], [-2 * a, 0, 0], [0, 2 * b, 0], [0, 0, -1], [tu + d + w + d, tv + d, w, h], .94);
        add([-a, -b, -c], [0, 0, 2 * c], [0, 2 * b, 0], [-1, 0, 0], [tu, tv + d, d, h], .86);
        add([a, -b, c], [0, 0, -2 * c], [0, 2 * b, 0], [1, 0, 0], [tu + d + w, tv + d, d, h], .86);
        add([-a, -b, -c], [2 * a, 0, 0], [0, 0, 2 * c], [0, -1, 0], [tu + d, tv, w, d], 1.04);
        add([-a, b, -c], [2 * a, 0, 0], [0, 0, 2 * c], [0, 1, 0], [tu + d + w, tv, w, d], .7);
      }
    }
    const lean = .16, c = Math.cos(lean), s = Math.sin(lean), y0 = -8, z0 = -2.35, at = (x, y, z) => [x, y0 + y * c - z * s, z0 - y * s - z * c];
    const face = (o, r, d, n, rect, light) => { const a = at(...o), b = at(...r), e = at(...d); list.push({ p: a, r: b.map((v, i) => v - a[i]), d: e.map((v, i) => v - a[i]), n, rect, layer: 2, light }); };
    face([5, 0, 1], [-5, 0, 1], [5, 16, 1], [0, -s, -c], [1, 65, 10, 16], .98); face([-5, 0, 0], [5, 0, 0], [-5, 16, 0], [0, s, c], [12, 65, 10, 16], .8);
    face([-5, 0, 1], [-5, 0, 0], [-5, 16, 1], [-1, 0, 0], [0, 65, 1, 16], .86); face([5, 0, 0], [5, 0, 1], [5, 16, 0], [1, 0, 0], [11, 65, 1, 16], .86);
    face([-5, 0, 1], [5, 0, 1], [-5, 0, 0], [0, -1, 0], [1, 64, 10, 1], 1.04); face([-5, 16, 1], [5, 16, 1], [-5, 16, 0], [0, 1, 0], [11, 64, 10, 1], .7);
    return list;
  }

  const VERTEX = `#version 300 es
    in vec3 at; in vec2 uv; in vec3 normal; in float light;
    uniform vec4 turn; uniform vec4 view; uniform vec2 room;
    out vec2 st; out float shine; out float facing;
    vec3 spin(vec3 p) { p = vec3(p.x * turn.y + p.z * turn.x, p.y, p.z * turn.y - p.x * turn.x); return vec3(p.x, p.y * turn.w - p.z * turn.z, p.y * turn.z + p.z * turn.w); }
    void main() {
      vec3 p = spin(at); float w = (view.w - p.z) / view.w;
      vec2 s = (view.xy * w + p.xy * view.z) / room * 2.0;
      float near = (view.w - 34.0) / view.w, far = (view.w + 34.0) / view.w;
      gl_Position = vec4(s.x - w, w - s.y, (w * (far + near) - 2.0 * far * near) / (far - near), w);
      st = uv; shine = light;
      vec3 n = spin(normal); facing = dot(n, vec3(0.0, 0.0, view.w) - p);
    }`;
  const PIXEL = `#version 300 es
    precision highp float;
    in vec2 st; in float shine; in float facing; out vec4 color;
    uniform sampler2D skin; uniform vec4 hover; uniform vec4 ink; uniform float lines;
    void main() {
      vec4 c = texelFetch(skin, ivec2(clamp(floor(st), vec2(0.0), vec2(63.0, 95.0))), 0);
      vec2 cell = floor(st);
      bool mark = hover.z > 0.0 && facing > 0.0 && all(greaterThanEqual(cell, hover.xy)) && all(lessThan(cell, hover.xy + hover.zw));
      if (mark) c = vec4(mix(c.rgb, ink.rgb, c.a > 0.1 ? ink.a : 1.0), 1.0);
      if (c.a < 0.1) discard;
      vec3 rgb = c.rgb * min(shine, 1.0);
      vec2 wide = fwidth(st), f = fract(st);
      float grid = 1.0 - step(wide.x, f.x) * step(wide.y, f.y);
      rgb = mix(rgb, vec3(dot(rgb, vec3(0.33)) > 0.5 ? 0.0 : 1.0), grid * lines * step(max(wide.x, wide.y), 0.22));
      color = vec4(rgb, 1.0);
    }`;

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function create(host, source, on) {
    const canvas = document.createElement('canvas');
    canvas.className = 'figure';
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!gl) return null;
    const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    let u = null;
    function prepare() {
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(program, shader(gl.FRAGMENT_SHADER, PIXEL));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const spot = name => gl.getUniformLocation(program, name); u = { turn: spot('turn'), view: spot('view'), room: spot('room'), hover: spot('hover'), ink: spot('ink'), lines: spot('lines') };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    [['at', 3, 0], ['uv', 2, 12], ['normal', 3, 20], ['light', 1, 32]].forEach(([name, size, offset]) => { const i = gl.getAttribLocation(program, name); if (i < 0) return; gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 40, offset); });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    }
    prepare();
    host.appendChild(canvas);
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { const was = slim; prepare(); slim = null; fresh = true; if (was !== null) shape(was); ask(); });

    let slim = null, faces = [], fresh = true, queued = false;
    const START = { yaw: -24, pitch: -8 };
    const look = { ...START, zoom: 1, x: 0, y: 0 }, base = { size: 8, floor: 300 };
    let tip = null, cloak = null;
    const atlas = document.createElement('canvas'), paper = atlas.getContext('2d', { willReadFrequently: true }); atlas.osyRaw = true; atlas.width = 64; atlas.height = 96;

    function shape(next) {
      if (slim === next) return;
      slim = next; faces = build(slim);
      const data = [];
      for (const layer of [0, 1, 2]) for (const f of faces.filter(x => x.layer === layer)) {
        const [tx, ty, tw, th] = f.rect, corner = (a, b) => [f.p[0] + f.r[0] * a + f.d[0] * b, f.p[1] + f.r[1] * a + f.d[1] * b, f.p[2] + f.r[2] * a + f.d[2] * b, tx + tw * a, ty + th * b, ...f.n, f.light, layer];
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) data.push(...corner(a, b));
      }
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    }
    const angle = v => v * Math.PI / 180;
    const view = () => ({ x: host.clientWidth / 2 + look.x, y: base.floor - 16 * base.size + look.y, size: base.size * look.zoom });
    function draw() {
      queued = false;
      const w = host.clientWidth, h = host.clientHeight, ratio = Math.min(2, devicePixelRatio || 1);
      if (w < 4 || h < 4 || slim === null || gl.isContextLost()) return;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (fresh) { paper.clearRect(0, 0, 64, 96); paper.drawImage(source, 0, 0); if (cloak) paper.drawImage(cloak, 0, 64); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas); fresh = false; }
      const at = view(), yaw = angle(look.yaw), pitch = angle(look.pitch), ink = tip?.ink || '#ffffff', layer = on.layer();
      gl.uniform4f(u.turn, Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch));
      gl.uniform4f(u.view, at.x, at.y, at.size, FAR); gl.uniform2f(u.room, w, h);
      const r = tip?.rect || [0, 0, 0, 0]; gl.uniform4f(u.hover, r[0], r[1], r[2], r[3]);
      gl.uniform4f(u.ink, parseInt(ink.slice(1, 3), 16) / 255, parseInt(ink.slice(3, 5), 16) / 255, parseInt(ink.slice(5, 7), 16) / 255, tip?.strength ?? .7);
      gl.uniform1f(u.lines, on.grid?.() ? .16 : 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const count = n => faces.filter(f => f.layer <= n).length * 6;
      gl.drawArrays(gl.TRIANGLES, 0, count(layer === 'body' ? 0 : cloak ? 2 : 1));
    }
    const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };

    function hit(mx, my) {
      if (on.still?.()) return null;
      const at = view(), yaw = angle(look.yaw), pitch = angle(look.pitch), sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
      const back = ([x, y, z]) => { const y2 = y * cp + z * sp, z2 = z * cp - y * sp; return [x * cy - z2 * sy, y2, z2 * cy + x * sy]; };
      const eye = back([0, 0, FAR]), to = back([(mx - at.x) / at.size, (my - at.y) / at.size, 0]), way = to.map((v, i) => v - eye[i]);
      const found = [];
      for (const f of faces) {
        if (f.layer === 2 && !cloak) continue; const slope = dot(way, f.n); if (slope >= 0) continue;
        const t = dot(f.p.map((v, i) => v - eye[i]), f.n) / slope; if (t <= 0) continue;
        const q = eye.map((v, i) => v + way[i] * t - f.p[i]), a = dot(q, f.r) / dot(f.r, f.r), b = dot(q, f.d) / dot(f.d, f.d);
        if (a < 0 || b < 0 || a >= 1 || b >= 1) continue;
        found.push({ t, x: f.rect[0] + Math.floor(a * f.rect[2]), y: f.rect[1] + Math.floor(b * f.rect[3]), layer: f.layer });
      }
      found.sort((a, b) => a.t - b.t);
      const layer = on.layer(); if (found[0]?.layer === 2 && layer !== 'body') return null;
      return found.find(c => c.layer === 2 ? false : layer === 'wear' ? c.layer === 1 : layer === 'body' ? c.layer === 0 : c.layer === 0 || on.alpha(c.x, c.y)) || null;
    }
    const spotOf = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * host.clientWidth / r.width, (e.clientY - r.top) * host.clientHeight / r.height]; };

    let mode = '', from = null, moved = false, last = [0, 0];
    canvas.onpointerdown = e => {
      if (e.button > 2) return;
      const [x, y] = spotOf(e), cell = e.button === 0 ? hit(x, y) : null;
      canvas.setPointerCapture(e.pointerId);
      from = { x, y, yaw: look.yaw, pitch: look.pitch, dx: look.x, dy: look.y }; moved = false;
      mode = cell ? 'paint' : e.button === 1 || e.shiftKey ? 'move' : 'turn';
      last = [x, y];
      if (mode === 'paint') on.down(cell.x, cell.y);
      e.preventDefault();
    };
    canvas.onpointermove = e => {
      const [x, y] = spotOf(e);
      if (mode === 'turn' || mode === 'move') {
        if (Math.hypot(x - from.x, y - from.y) > 3) moved = true;
        if (mode === 'turn') { look.yaw = from.yaw + (x - from.x) * .7; look.pitch = Math.max(-80, Math.min(80, from.pitch - (y - from.y) * .5)); }
        else { look.x = from.dx + x - from.x; look.y = from.dy + y - from.y; }
        if (moved) canvas.style.cursor = 'grabbing';
        return ask();
      }
      const cell = hit(x, y);
      canvas.style.cursor = cell || mode === 'paint' ? on.cursor() : 'grab';
      if (mode === 'paint') {
        const steps = Math.max(1, Math.ceil(Math.hypot(x - last[0], y - last[1]) / Math.max(2, view().size * .6)));
        for (let i = 1; i <= steps; i++) { const c = hit(last[0] + (x - last[0]) * i / steps, last[1] + (y - last[1]) * i / steps); if (c) on.drag(c.x, c.y); }
        last = [x, y];
      }
      on.hover(cell);
    };
    canvas.onpointerup = canvas.onpointercancel = e => {
      if (mode === 'paint') on.up();
      else if (e.button === 2 && !moved) { const cell = hit(...spotOf(e)); if (cell) on.pick(cell.x, cell.y); }
      mode = '';
    };
    canvas.onpointerleave = () => { if (!mode) on.hover(null); };
    canvas.oncontextmenu = e => e.preventDefault();
    canvas.ondblclick = e => { if (!hit(...spotOf(e))) reset(); };
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const [x, y] = spotOf(e), was = view(), zoom = Math.max(1, Math.min(5, look.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const k = zoom / look.zoom;
      look.x += (x - was.x) * (1 - k); look.y += (y - was.y) * (1 - k); look.zoom = zoom;
      if (zoom === 1) look.x = look.y = 0;
      ask();
    }, { passive: false });
    function reset() { Object.assign(look, START, { zoom: 1, x: 0, y: 0 }); ask(); }
    new ResizeObserver(ask).observe(host);

    return {
      canvas, hit, look, reset, draw: ask,
      refresh() { fresh = true; ask(); },
      shape(next) { shape(next); ask(); },
      fit(size, floor) { base.size = size; base.floor = floor; ask(); },
      turn(step) { look.yaw += step; ask(); },
      tip(next) { tip = next; ask(); },
      cape(next) { cloak = next; fresh = true; ask(); },
    };
  }
  window.osyFigure = { create };
})();
