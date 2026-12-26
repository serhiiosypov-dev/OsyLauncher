(() => {
  const SHADER = `#version 300 es
precision highp float; uniform sampler2D img; uniform vec2 size; uniform float k; out vec4 color;
vec4 at(ivec2 p) { return texelFetch(img, clamp(p, ivec2(0), ivec2(size) - 1), 0); }
void main() {
  vec2 here = vec2(gl_FragCoord.x, size.y * k - gl_FragCoord.y) / k; vec4 sum = vec4(0.);
  vec4 c[9]; float same[81]; float bias[9]; ivec2 cell = ivec2(floor(here)); bool rough = false;
  for (int i = 0; i < 9; i++) c[i] = at(cell + ivec2(i % 3 - 1, i / 3 - 1));
  for (int i = 0; i < 9; i++) if (abs(c[i].a - c[4].a) > .3 || distance(c[i].rgb, c[4].rgb) > .5) rough = true;
  if (!rough) {
    vec4 plain = vec4(0.); for (int s = 0; s < 4; s++) plain += at(ivec2(floor(here + (vec2(s & 1, s >> 1) - .5) * .5 / k))); color = plain / 4.; return;
  }
  for (int i = 0; i < 9; i++) { bias[i] = 1. + .06 * c[i].a * (1. - dot(c[i].rgb, vec3(.3, .59, .11))); for (int j = 0; j < 9; j++) same[i * 9 + j] = 1. - smoothstep(.16, .4, distance(c[i], c[j])); }
  for (int s = 0; s < 4; s++) {
    vec2 f = here + (vec2(s & 1, s >> 1) - .5) * .5 / k - vec2(cell); float w[9]; float top = -1.; int best = 4;
    for (int i = 0; i < 9; i++) { vec2 d = f - vec2(i % 3 - 1, i / 3 - 1) - .5; w[i] = exp(-dot(d, d) / .32); }
    for (int i = 0; i < 9; i++) { float n = 0.; for (int j = 0; j < 9; j++) n += w[j] * same[i * 9 + j]; n *= bias[i]; if (n > top + .0001) { top = n; best = i; } }
    if (same[best * 9 + 4] > .5) { sum += c[4]; continue; }
    float near = -1.; int pick = best; for (int j = 0; j < 9; j++) if (same[best * 9 + j] > .5 && w[j] > near) { near = w[j]; pick = j; }
    sum += c[pick];
  }
  color = sum / 4.;
}`;
  let gl = null, dead = false, at = null;
  function engine() {
    if (gl || dead) return gl;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: true });
    try {
      if (!gl) throw new Error('нет WebGL');
      const program = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }'], [gl.FRAGMENT_SHADER, SHADER]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); }
      gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('шейдер не собрался');
      gl.useProgram(program); at = { size: gl.getUniformLocation(program, 'size'), k: gl.getUniformLocation(program, 'k') };
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, n, v);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      canvas.addEventListener('webglcontextlost', () => { gl = null; });
    } catch { gl = null; dead = true; }
    return gl;
  }
  function enlarge(img, k) {
    const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k)), out = document.createElement('canvas'); out.width = w; out.height = h; const g = out.getContext('2d'), G = engine();
    if (!G || G.isContextLost() || Math.max(w, h) > G.getParameter(G.MAX_RENDERBUFFER_SIZE)) { g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, w, h); return out; }
    const c = G.canvas; if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    G.viewport(0, 0, w, h); G.texImage2D(G.TEXTURE_2D, 0, G.RGBA, G.RGBA, G.UNSIGNED_BYTE, img); G.uniform2f(at.size, img.width, img.height); G.uniform1f(at.k, k);
    G.disable(G.BLEND); G.drawArrays(G.TRIANGLES, 0, 3); g.drawImage(c, 0, c.height - h, w, h, 0, 0, w, h);
    if (c.width > 512 || c.height > 512) c.width = c.height = 512; return out;
  }
  const kept = new WeakMap();
  function free(...list) { for (const img of list) { if (!img) continue; const was = kept.get(img); if (was) { kept.delete(img); for (const c of was.by.values()) c.width = c.height = 0; } img.width = img.height = 0; } }
  function smooth(img, k) {
    const v = img.osyV || 0; let was = kept.get(img); if (!was || was.v !== v) { if (was) free(...was.by.values()); kept.set(img, was = { v, by: new Map() }); }
    if (!was.by.has(k)) { if (was.by.size > 3) { const [old, c] = was.by.entries().next().value; was.by.delete(old); free(c); } was.by.set(k, enlarge(img, k)); }
    return was.by.get(k);
  }

  function wire(g) {
    if (g.osyFine) return g;
    const set = g.setTransform.bind(g), put = g.drawImage.bind(g), canvas = g.canvas;
    g.osyFine = true;
    g.setTransform = (a, b, c, d, e, f) => { const D = canvas.osyD; set(a * D, b * D, c * D, d * D, e * D, f * D); };
    g.drawImage = (img, ...p) => {
      let src = img, k = img.osyD || 1;
      if (!img.osyD && !img.osyRaw) { const want = canvas.osyD * (p.length === 2 ? 1 : p.length === 4 ? p[2] / img.width : p[6] / p[2]); k = Math.max(1, +want.toFixed(3)); src = smooth(img, k); }
      if (p.length === 2) put(src, p[0], p[1], src.width / k, src.height / k); else if (p.length === 4) put(src, ...p); else put(src, p[0] * k, p[1] * k, p[2] * k, p[3] * k, p[4], p[5], p[6], p[7]);
    };
    g.osyPut = (img, m, px, py) => {
      const D = canvas.osyD, sx = Math.hypot(m[0], m[1]) * D, sy = Math.hypot(m[2], m[3]) * D, k = Math.abs(sx / D - 1) < .05 ? D : Math.max(1, Math.round(sx));
      if (Math.abs(m[1]) + Math.abs(m[2]) < .025 && Math.abs(sx / k - 1) < .05 && Math.abs(sy / k - 1) < .05) {
        const a = m[0] < 0 ? -1 : 1, d = m[3] < 0 ? -1 : 1; set(a, 0, 0, d, Math.round(m[4] * D - a * px * k), Math.round(m[5] * D - d * py * k)); put(smooth(img, k), 0, 0);
      } else { const q = Math.min(12, Math.max(2, Math.ceil(Math.max(sx, sy) - .05) * 2)); set(m[0] * D, m[1] * D, m[2] * D, m[3] * D, m[4] * D, m[5] * D); const s = smooth(img, q); put(s, -px, -py, img.width, img.height); }
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    Object.defineProperty(g, 'imageSmoothingEnabled', { get: () => true, set() {} });
    return g;
  }
  function size(canvas, w, h, D) {
    canvas.width = Math.max(1, Math.round(w * D)); canvas.height = Math.max(1, Math.round(h * D)); canvas.osyD = D; canvas.osyW = w; canvas.osyH = h; canvas.style.imageRendering = 'auto';
    const g = wire(canvas.getContext('2d')); g.setTransform(1, 0, 0, 1, 0, 0); return g;
  }
  let density = 3;
  function stage(canvas, w, h, S) { density = S * (window.devicePixelRatio || 1); return size(canvas, w, h, density); }
  function sheet(w, h, D = density) { const c = document.createElement('canvas'), g = size(c, Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)), D); return [c, g]; }
  function pin(canvas) { const dpr = window.devicePixelRatio || 1; canvas.style.width = `${canvas.width / dpr}px`; canvas.style.height = `${canvas.height / dpr}px`; }
  window.osyFine = { pin, smooth, free, stage, sheet, wide: c => c.osyW ?? c.width, high: c => c.osyH ?? c.height };
})();
