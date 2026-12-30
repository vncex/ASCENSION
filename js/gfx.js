// ASCENSION renderer: a small WebGL2 engine with three scenes (ship, planet, astro).
import { buildShip, buildAstronaut, buildSphere } from './geometry.js';
import * as S from './shaders.js';

/* ---------- matrix helpers (column-major) ---------- */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const ident = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const move = (x, y, z) => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
const scale = (s) => { const m = ident(); m[0] = m[5] = m[10] = s; return m; };
const rot = (axis, a) => { const m = ident(), c = Math.cos(a), s = Math.sin(a), [i, j] = axis === 'x' ? [1, 2] : axis === 'y' ? [2, 0] : [0, 1]; m[i * 5] = c; m[j * 5] = c; m[i * 4 + j] = s; m[j * 4 + i] = -s; return m; };
const chain = (...m) => m.reduce(mul);
const persp = (fov, asp, n, f, sx = 0, sy = 0) => { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[8] = -sx; m[9] = -sy; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; };
const ortho = (r, n, f) => { const m = ident(); m[0] = m[5] = 1 / r; m[10] = 2 / (n - f); m[14] = (f + n) / (n - f); return m; };
const v3 = { sub: (a, b) => a.map((x, i) => x - b[i]), norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
const lookAt = (e, t, up = [0, 1, 0]) => { const z = v3.norm(v3.sub(e, t)), x = v3.norm(v3.cross(up, z)), y = v3.cross(z, x), d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]); };
const invert = (m) => { const a = Array.from(m), o = Array.from(ident()); for (let c = 0; c < 4; c++) { let p = c; for (let r = c; r < 4; r++) if (Math.abs(a[c * 4 + r]) > Math.abs(a[c * 4 + p])) p = r; for (let k = 0; k < 4; k++) { [a[k * 4 + c], a[k * 4 + p]] = [a[k * 4 + p], a[k * 4 + c]]; [o[k * 4 + c], o[k * 4 + p]] = [o[k * 4 + p], o[k * 4 + c]]; } const q = a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[k * 4 + c] /= q; o[k * 4 + c] /= q; } for (let r = 0; r < 4; r++) if (r !== c) { const f = a[c * 4 + r]; for (let k = 0; k < 4; k++) { a[k * 4 + r] -= f * a[k * 4 + c]; o[k * 4 + r] -= f * o[k * 4 + c]; } } } return new Float32Array(o); };
const apply = (m, p) => [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);

export const QUALITY = {
  low: { dpr: 1, stars: 260, trails: 0, sky: 1024, planet: 1024, shadow: 0, aa: false },
  medium: { dpr: 1.5, stars: 620, trails: 90, sky: 2048, planet: 2048, shadow: 1024, aa: true },
  high: { dpr: 2, stars: 1200, trails: 220, sky: 2048, planet: 3072, shadow: 2048, aa: true },
};
const ORDER = ['low', 'medium', 'high'];

/** First guess from hardware hints; measured frame time corrects it while running. */
export function recommendQuality() {
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  if (cores <= 2 || mem <= 2) return 'low';
  return cores >= 6 && Math.min(screen.width, screen.height) * devicePixelRatio >= 1100 ? 'high' : 'medium';
}

export class Renderer {
  constructor(canvas, { onQuality = () => {}, onLost = () => {} } = {}) {
    this.canvas = canvas; this.onQuality = onQuality; this.scene = 'ship'; this.time = 0; this.last = 0; this.meshes = {}; this.tex = {};
    this.auto = true; this.level = 'medium'; this.still = false; this.calm = false; this.flare = 0; this.rings = []; this.shots = []; this.nextShot = 2; this.frames = []; this.running = false; this.dim = 1; this.dimTo = 1;
    this.loop = this.loop.bind(this);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.stop(); this.gl = null; onLost(); });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.wanted && this.start()));
    addEventListener('resize', () => { this.resize(); if (this.still) this.once(); });
  }

  /** @returns {boolean} false when WebGL2 is unavailable, so the caller can show the flat fallback. */
  init(level) {
    this.level = level;
    const gl = this.canvas.getContext('webgl2', { antialias: QUALITY[level].aa, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    this.gl = gl;
    try {
      this.p = { sky: this.prog(S.quadVS, S.skyFS), body: this.prog(S.bodyVS, S.bodyFS), depth: this.prog(S.depthVS, S.depthFS), star: this.prog(S.starVS, S.starFS), glow: this.prog(S.glowVS, S.glowFS) };
      this.empty = gl.createVertexArray(); this.build();
    } catch (e) { console.error('ASCENSION graphics disabled:', e); this.gl = null; return false; }
    return true;
  }

  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (let k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); k--;) { const n = gl.getActiveUniform(p, k).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }

  mesh(geo) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.v), gl.STATIC_DRAW);
    for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 48, k * 12); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.i), gl.STATIC_DRAW);
    return { vao, n: geo.i.length };
  }

  /** Runs a fragment shader once into a texture. */
  bake(fs, w, set = () => {}) {
    const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(), pr = this.prog(S.quadVS, fs); w = Math.min(w, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(w)) + 1, gl.RGBA8, w, w / 2);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, w / 2); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(pr.p); set(pr.u); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteProgram(pr.p); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  /** (Re)creates everything that depends on the quality level. */
  build() {
    const gl = this.gl, q = QUALITY[this.level];
    for (const t of Object.values(this.tex)) gl.deleteTexture(t); this.tex = {};
    this.tex.sky = this.bake(S.skyBakeFS, q.sky);
    if (this.shadowFB) gl.deleteFramebuffer(this.shadowFB); this.shadowFB = null;
    this.tex.shadow = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex.shadow);
    const sz = q.shadow || 4; gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, sz, sz);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (q.shadow) { this.shadowFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex.shadow, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    const mk = (n, pair) => { const a = []; for (let k = 0; k < n; k++) { const s = [(Math.random() - .5) * 44, (Math.random() - .5) * 60, Math.random(), Math.random()]; a.push(...s); if (pair) a.push(...s); } const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); return { vao, n: a.length / 4 }; };
    this.stars = mk(q.stars); this.trails = mk(q.trails, true);
    if (!this.glowVao) { this.glowVao = gl.createVertexArray(); this.glowBuf = gl.createBuffer(); gl.bindVertexArray(this.glowVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, k * 12); } }
    this.ensure(this.scene); this.resize();
  }

  /** Scenes load lazily: geometry and textures are made the first time a screen needs them. */
  ensure(scene) {
    const m = this.meshes, q = QUALITY[this.level], gl = this.gl;
    if (scene === 'ship' && !m.ship) m.ship = this.mesh(buildShip());
    if (scene === 'astro' && !m.body) for (const [k, g] of Object.entries(buildAstronaut())) m[k] = this.mesh(g);
    if (scene === 'planet') {
      if (!m.sphere) { m.sphere = this.mesh(buildSphere()); this.p.planet = this.prog(S.planetVS, S.planetFS); this.p.air = this.prog(S.planetVS, S.airFS); }
      if (!this.tex.pa) { this.tex.pa = this.bake(S.planetBakeFS, q.planet, (u) => gl.uniform1i(u.uPass, 0)); this.tex.pb = this.bake(S.planetBakeFS, q.planet, (u) => gl.uniform1i(u.uPass, 1)); }
    }
  }

  resize() {
    if (!this.gl) return;
    const d = Math.min(devicePixelRatio || 1, QUALITY[this.level].dpr), w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.px = d; this.canvas.width = Math.round(w * d); this.canvas.height = Math.round(h * d);
  }

  setScene(name) { if (this.scene === name) return; this.scene = name; if (this.gl) { this.ensure(name); if (this.still) this.once(); } }
  setQuality(level, auto) { this.auto = auto; this.frames = []; if (this.gl && level !== this.level) { this.level = level; this.build(); } if (this.still) this.once(); }
  setStill(on) { this.still = on; if (!this.gl) return; if (on) { this.stop(); this.once(); } else if (this.wanted) this.start(); }
  once() { if (this.gl) { this.time = this.time || 4.2; this.dim = this.dimTo; this.draw(0); } }
  start() { this.wanted = true; if (!this.gl || this.running || document.hidden) return; if (this.still) return this.once(); this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.frames = []; }
  /** Victory: engines flare and glowing rings expand from the ship. */
  victory() { this.flare = 1; for (let k = 0; k < 4; k++) this.rings.push({ t: -k * .32, c: k % 2 ? [0, .75, 1] : [1, .18, .67] }); }

  loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = now - this.last;
    if (this.calm && dt < 30) return;                 // 30 fps while a full panel covers the scene
    this.last = now;
    if (!this.calm && dt < 200) { this.frames.push(dt); if (this.frames.length >= 100) this.govern(); }
    this.time += Math.min(dt, 60) / 1000; this.draw(Math.min(dt, 60) / 1000);
  }

  govern() {
    const f = this.frames.sort((a, b) => a - b), mid = f[50]; this.frames = []; this.fps = Math.round(1000 / mid);
    const i = ORDER.indexOf(this.level);
    if (this.auto && mid > 27 && i > 0) { this.level = ORDER[i - 1]; this.build(); this.onQuality(this.level, this.fps); }
  }

  draw(dt) {
    const gl = this.gl, W = this.canvas.width, Hh = this.canvas.height, asp = W / Hh, t = this.time, q = QUALITY[this.level], tall = asp < 1, sc = this.scene;
    this.flare = Math.max(0, this.flare - dt * .28); this.dim += (this.dimTo - this.dim) * Math.min(1, dt * 5);
    const fov = tall ? .82 : .62; let eye, at, sx = 0, sy = 0, key = v3.norm([.35, .82, .62]);
    if (sc === 'ship') { const d = Math.max(9.5, 3.4 / (.4348 * Math.max(asp, .4))); eye = [0, d * .4, d * .92]; at = [0, 0, 0]; sy = tall ? .12 : .14; }
    else if (sc === 'planet') { eye = [0, 0, tall ? 6.3 : 5.2]; at = [0, 0, 0]; sx = tall ? .3 : .5; sy = tall ? .4 : .1; key = v3.norm([-.78, .42, .5]); }
    else if (sc === 'void') { eye = [0, 0, 10]; at = [0, 0, 0]; }
    else { eye = [0, .1, tall ? 7.9 : 6.6]; at = [0, 0, 0]; sx = tall ? 0 : .5; sy = tall ? .47 : .06; }
    const P = persp(fov, asp, .1, 120, sx, sy), Vw = lookAt(eye, at), VP = mul(P, Vw), draws = [], glows = [];
    let shadowR = 0;

    if (sc === 'ship') {
      const m = chain(move(0, Math.sin(t * .8) * .09, 0), rot('y', t * .32 + .7), rot('z', Math.sin(t * .5) * .05), rot('x', Math.sin(t * .37) * .035));
      draws.push([this.meshes.ship, m]); shadowR = 4.2;
      const f = 1 + this.flare * 1.6 + .06 * Math.sin(t * 31), dir = v3.sub(apply(m, [0, 0, -1]), apply(m, [0, 0, 0]));
      for (const [x, y, z, r, c] of [[-.84, .13, -2.72, .5, [.15, .75, 1.3]], [.84, .13, -2.72, .5, [.15, .75, 1.3]], [0, 0, -2.88, .62, [1.3, .22, .85]]]) {
        const o = apply(m, [x, y, z]); this.streak(glows, eye, o, o.map((v, i) => v + dir[i] * 1.9 * f), r * .62, c, 3); this.sprite(glows, Vw, o, r * 1.15 * f, c.map((v) => v * .5));
      }
      for (const [x, y, z, c] of [[-2.78, -.24, -2.85, [1.2, .2, .8]], [2.78, -.24, -2.85, [.1, .8, 1.3]]]) this.sprite(glows, Vw, apply(m, [x, y, z]), .34, c.map((v) => v * (.55 + .35 * Math.sin(t * 2.6))));
    } else if (sc === 'astro') {
      const b = chain(move(Math.sin(t * .21) * .16, Math.sin(t * .47) * .12, 0), rot('y', Math.sin(t * .16) * .55 - .25), rot('z', Math.sin(t * .23) * .16 - .12), rot('x', Math.sin(t * .19) * .14 + .06), scale(.86));
      const s = (k, a) => Math.sin(t * k) * a, M = this.meshes; shadowR = 1.9;
      draws.push([M.body, b], [M.armL, chain(b, move(-.42, .42, 0), rot('z', -.12 + s(.6, .16)), rot('x', s(.45, .14)))], [M.armR, chain(b, move(.42, .42, 0), rot('z', .3 + s(.52, .14)), rot('x', -.1 + s(.4, .14)))],
        [M.legL, chain(b, move(-.19, -.46, 0), rot('x', .1 + s(.5, .1)))], [M.legR, chain(b, move(.19, -.46, 0), rot('x', .05 - s(.43, .12)))]);
      this.sprite(glows, Vw, apply(b, [-.302, 1.313, .33]), .24, [.7, .12, .45]); this.sprite(glows, Vw, apply(b, [.302, 1.313, .33]), .24, [.05, .45, .75]);
      if (!this.still) { this.nextShot -= dt; if (this.nextShot < 0) { this.nextShot = 1.4 + Math.random() * 3.4; const x = (Math.random() - .3) * 9, y = 2 + Math.random() * 4; this.shots.push({ a: 0, p: [x, y, -4 - Math.random() * 5], v: [-6 - Math.random() * 5, -3.2 - Math.random() * 2, 0] }); } }
      this.shots = this.shots.filter((o) => (o.a += dt) < 1.1);
      for (const o of this.shots) { const h = o.p.map((v, i) => v + o.v[i] * o.a), k = Math.sin(o.a / 1.1 * Math.PI); this.streak(glows, eye, h.map((v, i) => v - o.v[i] * .26 * k), h, .05, [1.1 * k, 1.25 * k, 1.5 * k], 1); }
    }
    this.rings = this.rings.filter((r) => (r.t += dt) < 2.4);
    for (const r of this.rings) if (r.t > 0) { const k = 1 - r.t / 2.4; this.sprite(glows, Vw, [0, 0, 0], .5 + r.t * 2.6, r.c.map((v) => v * k * k * 1.5), 2); }

    /* shadow pass */
    const eyeL = key.map((v) => v * 10), LV = mul(ortho(shadowR || 1, 1, 20), lookAt(eyeL, [0, 0, 0], [0, 0, 1]));
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
    if (this.shadowFB && draws.length) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB); gl.viewport(0, 0, q.shadow, q.shadow); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.p.depth.p); gl.uniformMatrix4fv(this.p.depth.u.uLight, false, LV); for (const [m, M] of draws) { gl.uniformMatrix4fv(this.p.depth.u.uM, false, M); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); }

    /* sky */
    gl.viewport(0, 0, W, Hh); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    let p = this.p.sky; const rotOnly = Vw.slice(); rotOnly[12] = rotOnly[13] = rotOnly[14] = 0;
    gl.useProgram(p.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.sky); gl.uniform1i(p.u.uSky, 0); gl.uniformMatrix4fv(p.u.uInv, false, invert(mul(P, rotOnly))); gl.uniform1f(p.u.uDim, this.dim); gl.uniform1f(p.u.uSpin, t * .006 + { ship: 1.9, planet: .4, astro: 3.6, void: 1.9 }[sc]); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);

    /* traveling stars */
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); p = this.p.star; gl.useProgram(p.p);
    const speed = sc === 'ship' ? 5.2 + this.flare * 22 : .55; gl.uniformMatrix4fv(p.u.uP, false, persp(fov * 1.25, asp, .1, 120, sx * .4, sy)); this.travel = (this.travel || 0) + dt * speed;
    gl.uniform1f(p.u.uT, this.travel); gl.uniform1f(p.u.uSpeed, 1); gl.uniform1f(p.u.uDepth, 42); gl.uniform1f(p.u.uPx, this.px); gl.uniform1f(p.u.uStretch, .5 + this.flare * 3);
    gl.uniform1f(p.u.uMode, 0); gl.bindVertexArray(this.stars.vao); gl.drawArrays(gl.POINTS, 0, this.stars.n);
    if (sc === 'ship' && this.trails.n) { gl.uniform1f(p.u.uMode, 1); gl.bindVertexArray(this.trails.vao); gl.drawArrays(gl.LINES, 0, this.trails.n); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);

    /* solid bodies */
    if (draws.length) {
      p = this.p.body; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniformMatrix4fv(p.u.uLight, false, LV); gl.uniform3fv(p.u.uEye, eye); gl.uniform3fv(p.u.uKey, key); gl.uniform1i(p.u.uSky, 0); gl.uniform1i(p.u.uShadow, 1);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex.shadow); gl.activeTexture(gl.TEXTURE0); gl.uniform1f(p.u.uShadowOn, q.shadow ? 1 : 0); gl.uniform1f(p.u.uPanel, sc === 'ship' ? 1 : 0); gl.uniform1f(p.u.uPulse, .85 + .15 * Math.sin(t * 2.2) + this.flare * 1.5);
      for (const [m, M] of draws) { gl.uniformMatrix4fv(p.u.uM, false, M); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
    }
    if (sc === 'planet') {
      const M = chain(rot('z', .36), rot('y', t * .045 + 1.2), scale(1.36)), sp = this.meshes.sphere, a = this.p.air;
      p = this.p.planet; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniformMatrix4fv(p.u.uM, false, M); gl.uniform1f(p.u.uScale, 1); gl.uniform3fv(p.u.uEye, eye); gl.uniform3fv(p.u.uKey, key); gl.uniform3f(p.u.uC, 0, 0, 0); gl.uniform1f(p.u.uCloud, t * .0016);
      gl.uniform1i(p.u.uA, 0); gl.uniform1i(p.u.uB, 1); gl.bindTexture(gl.TEXTURE_2D, this.tex.pa); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex.pb); gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(sp.vao); gl.drawElements(gl.TRIANGLES, sp.n, gl.UNSIGNED_INT, 0);
      gl.enable(gl.BLEND); gl.cullFace(gl.FRONT); gl.useProgram(a.p); gl.uniformMatrix4fv(a.u.uVP, false, VP); gl.uniformMatrix4fv(a.u.uM, false, M); gl.uniform1f(a.u.uScale, 1.17); gl.uniform3fv(a.u.uEye, eye); gl.uniform3fv(a.u.uKey, key); gl.uniform3f(a.u.uC, 0, 0, 0); gl.drawElements(gl.TRIANGLES, sp.n, gl.UNSIGNED_INT, 0); gl.cullFace(gl.BACK); gl.disable(gl.BLEND);
      const n = q.stars / 5; for (let k = 0; k < n; k++) { const h = (k * .618034) % 1, r = 1.86 + h * .55, g = k * 2.399 + t * (.11 + .05 * (1 - h)); this.sprite(glows, Vw, apply(chain(rot('z', .36), rot('x', .22)), [Math.cos(g) * r, (((k * .377) % 1) - .5) * .07, Math.sin(g) * r]), .018 + ((k * .73) % 1) * .022, k % 3 ? [.3, .75, 1.1] : [1.1, .35, .8]); }
    }
    /* additive light */
    if (glows.length) { gl.enable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false); p = this.p.glow; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform1f(p.u.uT, t); gl.bindVertexArray(this.glowVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(glows), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, glows.length / 9); gl.depthMask(true); }
  }

  quad(out, a, b, c, d, col, kind) { for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [d, 0, 1]]) out.push(p[0], p[1], p[2], u, v, kind, col[0], col[1], col[2]); }
  sprite(out, V, p, r, col, kind = 0) { const x = [V[0] * r, V[4] * r, V[8] * r], y = [V[1] * r, V[5] * r, V[9] * r], k = (a, b) => p.map((v, i) => v + x[i] * a + y[i] * b); this.quad(out, k(-1, -1), k(1, -1), k(1, 1), k(-1, 1), col, kind); }
  streak(out, eye, a, b, w, col, kind) { const s = v3.norm(v3.cross(v3.sub(b, a), v3.sub(eye, a))).map((v) => v * w), k = (p, d) => p.map((v, i) => v + s[i] * d); this.quad(out, k(a, -1), k(b, -1), k(b, 1), k(a, 1), col, kind); }
}
