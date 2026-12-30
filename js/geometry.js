// Procedural models. Every mesh is generated from code, so nothing has to be downloaded.
// Vertex layout (12 floats): position 3, normal 3, colour 3, metalness, roughness, emissive.

export const mat = (hex, metal = 0, rough = 0.6, glow = 0) => {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c) => Math.pow(c / 255, 2.2);
  return [lin(n >> 16), lin((n >> 8) & 255), lin(n & 255), metal, rough, glow];
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class Geo {
  constructor() { this.v = []; this.i = []; }

  // Adds triangles, smooths normals across shared vertices and fixes winding so faces point outward.
  part(pts, tris, material, { flat = false, move = null } = {}) {
    if (move) pts = pts.map(move);
    let vol = 0;
    for (const [a, b, c] of tris) {
      const n = cross(pts[b], pts[c]);
      vol += pts[a][0] * n[0] + pts[a][1] * n[1] + pts[a][2] * n[2];
    }
    if (vol < 0) tris = tris.map(([a, b, c]) => [a, c, b]);
    if (flat) {
      const p2 = [], t2 = [], src = [];
      for (const t of tris) { t2.push([p2.length, p2.length + 1, p2.length + 2]); for (const k of t) { p2.push(pts[k]); src.push(k); } }
      const m0 = material; pts = p2; tris = t2;
      if (typeof m0 === 'function') material = (p, k) => m0(p, src[k]);
    }
    const nor = pts.map(() => [0, 0, 0]);
    for (const [a, b, c] of tris) {
      const n = cross(sub(pts[b], pts[a]), sub(pts[c], pts[a]));
      for (const k of [a, b, c]) { nor[k][0] += n[0]; nor[k][1] += n[1]; nor[k][2] += n[2]; }
    }
    const base = this.v.length / 12;
    pts.forEach((p, k) => {
      const m = typeof material === 'function' ? material(p, k) : material;
      this.v.push(...p, ...norm(nor[k]), ...m);
    });
    for (const t of tris) this.i.push(base + t[0], base + t[1], base + t[2]);
    return this;
  }

  // Skins a list of closed rings (same point count each) and caps both ends.
  loft(rings, material, opt = {}) {
    const n = rings[0].length, pts = rings.flat(), tris = [];
    for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < n; s++) {
      const a = r * n + s, b = r * n + (s + 1) % n, c = a + n, d = b + n;
      tris.push([a, b, d], [a, d, c]);
    }
    for (const r of opt.open ? [] : [0, rings.length - 1]) {
      const mid = pts.length, ring = rings[r];
      pts.push([0, 1, 2].map((k) => ring.reduce((t, p) => t + p[k], 0) / n));
      for (let s = 0; s < n; s++) { const a = r * n + s, b = r * n + (s + 1) % n; tris.push(r ? [a, b, mid] : [b, a, mid]); }
    }
    return this.part(pts, tris, material, opt);
  }

  // Spins a [z, radius] profile around the z axis.
  lathe(profile, material, opt = {}) {
    const seg = opt.seg || 28;
    return this.loft(profile.map(([z, r]) => Array.from({ length: seg }, (_, s) => {
      const a = s / seg * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z];
    })), material, opt);
  }

  // Superellipsoid: n=2 is an ellipsoid, higher n becomes a rounded box.
  blob([x, y, z], [sx, sy, sz], material, n = 2, opt = {}) {
    const e = 2 / n, P = (v) => Math.sign(v) * Math.pow(Math.abs(v), e), rings = [], R = opt.rings || 18, S = opt.seg || 28;
    for (let r = 0; r <= R; r++) {
      const t = -Math.PI / 2 + Math.PI * Math.min(Math.max(r / R, 0.004), 0.996), cy = P(Math.cos(t));
      rings.push(Array.from({ length: S }, (_, s) => {
        const a = s / S * Math.PI * 2;
        return [x + sx * cy * P(Math.cos(a)), y + sy * P(Math.sin(t)), z + sz * cy * P(Math.sin(a))];
      }));
    }
    return this.loft(rings, material, opt);
  }

  // Rounded limb between two points; "folds" adds fabric ripples.
  limb(a, b, r0, r1, material, folds = 0) {
    const d = norm(sub(b, a)), len = Math.hypot(...sub(b, a));
    const u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(d, u), rings = [], N = 26, S = 22;
    for (let k = 0; k <= N; k++) {
      const t = k / N, along = -r0 + t * (len + r0 + r1);
      let r = r0 + (r1 - r0) * t;
      if (along < 0) r *= Math.sqrt(Math.max(0.0004, 1 - (along / r0) ** 2));
      if (along > len) r *= Math.sqrt(Math.max(0.0004, 1 - ((along - len) / r1) ** 2));
      if (folds) r *= 1 + 0.045 * Math.sin(t * folds * 6.28);
      rings.push(Array.from({ length: S }, (_, s) => {
        const g = s / S * 6.2832, c = Math.cos(g) * r, q = Math.sin(g) * r;
        return [0, 1, 2].map((j) => a[j] + d[j] * along + u[j] * c + w[j] * q);
      }));
    }
    return this.loft(rings, material);
  }

  torus([x, y, z], R, r, material, axis = 'z', seg = 40) {
    const pts = [], tris = [], T = 10;
    for (let s = 0; s < seg; s++) for (let t = 0; t < T; t++) {
      const a = s / seg * 6.2832, b = t / T * 6.2832, q = R + r * Math.cos(b), h = r * Math.sin(b);
      const p = axis === 'z' ? [q * Math.cos(a), q * Math.sin(a), h] : axis === 'y' ? [q * Math.cos(a), h, q * Math.sin(a)] : [h, q * Math.cos(a), q * Math.sin(a)];
      pts.push([x + p[0], y + p[1], z + p[2]]);
      const n = ((s + 1) % seg) * T, m = s * T, t2 = (t + 1) % T;
      tris.push([m + t, n + t, n + t2], [m + t, n + t2, m + t2]);
    }
    return this.part(pts, tris, material);
  }
}

// Catmull-Rom resampling of section tables.
const smooth = (rows, count) => Array.from({ length: count + 1 }, (_, k) => {
  const f = k / count * (rows.length - 1), i = Math.min(Math.floor(f), rows.length - 2), t = f - i;
  const g = (j) => rows[Math.min(Math.max(j, 0), rows.length - 1)];
  return rows[0].map((_, c) => {
    const [a, b, d, e] = [g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c]];
    return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
  });
});

export function buildShip() {
  const g = new Geo();
  const hull = mat('#aab2c4', 0.92, 0.34), dark = mat('#2b3044', 0.85, 0.45), trim = mat('#5b6480', 0.95, 0.28);
  const pink = mat('#FF2DAA', 0, 0.4, 3.2), blue = mat('#00BFFF', 0, 0.4, 3.2), glass = mat('#071426', 0.35, 0.06);

  // Fuselage: z, half-width, height above, height below
  const body = smooth([[3.7, .015, .012, .012], [3.2, .13, .075, .06], [2.4, .29, .17, .12], [1.4, .44, .31, .19], [.3, .56, .4, .24], [-.9, .64, .43, .28], [-2, .6, .4, .28], [-2.7, .44, .31, .22]], 56);
  g.loft(body.map(([z, w, t, b]) => Array.from({ length: 36 }, (_, s) => {
    const a = s / 36 * 6.2832, c = Math.cos(a), q = Math.sin(a), P = (v) => Math.sign(v) * Math.abs(v) ** 0.8;
    return [P(c) * w, P(q) * (q > 0 ? t : b), z];
  })), (p) => (p[1] < -0.06 ? dark : Math.abs(p[0]) < 0.1 && p[2] < 0.4 && p[1] > 0 ? trim : hull));

  g.blob([0, .27, 1.25], [.21, .17, .7], glass, 2.1);
  g.blob([0, .235, 1.22], [.245, .13, .78], trim, 2.2);

  for (const s of [-1, 1]) {
    const lamp = s < 0 ? pink : blue, m = (p) => [p[0] * s, p[1], p[2]];
    // Main wing: x, leading z, trailing z, y, thickness
    const wing = smooth([[.4, 1.0, -2.1, -.02, .13], [1.0, .35, -2.15, -.05, .1], [1.9, -.55, -2.35, -.13, .07], [2.75, -1.45, -2.75, -.24, .035]], 18);
    const section = ([x, l, t, y, h]) => Array.from({ length: 20 }, (_, k) => {
      const a = k / 20 * 6.2832, c = (1 - Math.cos(a)) / 2;
      return [x, y + Math.sin(a) * h * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - c))), l + (t - l) * c];
    });
    g.loft(wing.map(section), (p) => (p[2] < -1.95 + -.0 * p[0] && Math.abs(p[0]) > .9 ? trim : hull), { move: m });
    // Glowing leading edge
    g.loft(wing.slice(5).map(([x, l, , y]) => Array.from({ length: 8 }, (_, k) => { const a = k / 8 * 6.2832; return [x, y + Math.sin(a) * .013, l + .012 + Math.cos(a) * .02]; })), lamp, { move: m });
    // Wing tip pod
    const tip = (p) => m([p[0] + 2.78, p[1] - .24, p[2] - 2.05]);
    g.lathe([[.95, .004], [.8, .035], [.4, .062], [-.5, .066], [-.72, .045]], trim, { move: tip, seg: 16 });
    g.lathe([[-.72, .046], [-.78, .04], [-.84, .02]], lamp, { move: tip, seg: 14 });
    // Engine nacelle
    const nac = (p) => m([p[0] + .84, p[1] + .13, p[2] - 1.55]);
    g.lathe([[1.25, .1], [1.2, .2], [1.0, .25], [.4, .3], [-.5, .31], [-1.0, .27], [-1.32, .23], [-1.34, .2], [-1.15, .17]], (p) => (p[2] < -2.45 ? dark : hull), { move: nac, open: true });
    g.lathe([[1.22, .15], [1.0, .1], [.95, .001]], dark, { move: nac });
    g.lathe([[-1.05, .17], [-1.12, .165], [-1.0, .001]], mat('#9fe6ff', 0, .4, 5), { move: nac });
    for (const z of [.55, -.72]) g.torus([0, 0, z], z > 0 ? .3 : .3, .014, z > 0 ? trim : lamp, 'z', 36);
    // The two rings above were built at the origin; move them into place.
    for (let k = g.v.length - 2 * 360 * 12; k < g.v.length; k += 12) { g.v[k] = (g.v[k] + .84) * s; g.v[k + 1] += .13; g.v[k + 2] -= 1.55; }
    // Pylon
    g.blob([.6 * s, .1, -1.5], [.28, .07, .75], trim, 4);
    // Canted tail fin
    const fin = smooth([[0, -1.35, -2.55, .055], [.45, -1.85, -2.75, .04], [.95, -2.4, -2.95, .016]], 10);
    g.loft(fin.map(([h, l, t, w]) => Array.from({ length: 16 }, (_, k) => { const a = k / 16 * 6.2832, c = (1 - Math.cos(a)) / 2; return [.4 + h * .42 + Math.sin(a) * w, .3 + h, l + (t - l) * c]; })), hull, { move: m });
    g.blob([(.4 + .95 * .42) * s, 1.255, -2.68], [.018, .018, .28], lamp, 2, { rings: 8, seg: 10 });
    // Hull running lights, intakes and forward canards
    g.blob([.585 * s, .12, -.35], [.012, .02, .62], lamp, 3, { rings: 8, seg: 12 });
    g.blob([.46 * s, -.08, .95], [.14, .1, .42], dark, 4);
    g.loft([[.3, 2.15, 1.65, .03], [.62, 1.85, 1.6, .018], [.85, 1.62, 1.5, .006]].map(([x, l, t, h]) => Array.from({ length: 12 }, (_, k) => { const a = k / 12 * 6.2832, c = (1 - Math.cos(a)) / 2; return [x, .02 + Math.sin(a) * h, l + (t - l) * c]; })), trim, { move: m });
    g.limb([.16 * s, -.12, 2.3], [.16 * s, -.12, 3.05], .022, .014, dark);
  }
  // Main engine
  g.lathe([[-2.5, .3], [-2.75, .33], [-3.0, .3], [-3.05, .26], [-2.8, .22]], dark, { open: true });
  g.lathe([[-2.75, .24], [-2.84, .23], [-2.7, .001]], mat('#ffc2ea', 0, .4, 5));
  // Surface detail along the spine
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 46; k++) {
    const z = .2 - rnd() * 2.6, x = (rnd() - .5) * .62, y = .43 * Math.sqrt(Math.max(0, 1 - (x / .66) ** 2)) - .015;
    g.blob([x, y, z], [.02 + rnd() * .05, .012 + rnd() * .03, .03 + rnd() * .11], rnd() > .5 ? trim : dark, 6, { rings: 6, seg: 8 });
  }
  for (let k = 0; k < 9; k++) g.blob([0, .437 - k * .001, .05 - k * .27], [.012, .012, .05], k % 2 ? blue : pink, 3, { rings: 6, seg: 8 });
  return g;
}

export function buildAstronaut() {
  const suit = mat('#e4e7ee', 0, .82), grey = mat('#8d94a8', .3, .55), dark = mat('#252a3c', .4, .5);
  const gold = mat('#ffb24a', 1, .09), pink = mat('#FF2DAA', 0, .5, 1.6), blue = mat('#00BFFF', 0, .5, 1.6), shell = mat('#f3f5fa', .05, .3);
  const body = new Geo();
  body.blob([0, 1.02, 0], [.42, .43, .42], shell, 2, { rings: 26, seg: 40 });
  body.blob([0, 1.02, .16], [.345, .3, .305], gold, 2.35, { rings: 26, seg: 40 });
  body.torus([0, .64, 0], .29, .055, grey, 'y');
  for (const s of [-1, 1]) {
    body.lathe([[-.06, .1], [-.05, .13], [.04, .13], [.06, .1]], grey, { seg: 20, move: (p) => [p[2] * s + .42 * s, p[1] + 1.02, p[0]] });
    body.limb([.3 * s, 1.28, .1], [.3 * s, 1.31, .25], .045, .05, dark);
    body.blob([.302 * s, 1.313, .292], [.036, .036, .02], s < 0 ? pink : blue);
  }
  body.blob([0, .17, 0], [.43, .5, .3], suit, 2.7, { rings: 24, seg: 36 });
  body.blob([0, -.38, 0], [.36, .24, .27], suit, 2.4);
  body.torus([0, -.23, 0], .335, .045, grey, 'y');
  body.blob([0, .22, -.42], [.41, .56, .21], mat('#cfd4e0', .1, .5), 5);
  body.blob([0, .22, -.63], [.26, .34, .05], grey, 5);
  body.blob([0, .24, .32], [.25, .17, .085], mat('#c9cedb', .2, .45), 5);
  body.blob([-.1, .28, .405], [.085, .05, .012], dark, 5);
  for (let k = 0; k < 3; k++) body.blob([.06 + k * .065, .3, .405], [.02, .02, .014], [pink, blue, mat('#ffffff', 0, .5, 1.2)][k]);
  body.blob([.12, .18, .405], [.09, .02, .012], blue, 4);
  for (const s of [-1, 1]) {
    let last = [.2 * s, .14, .37];
    for (let k = 1; k <= 7; k++) { const t = k / 7, p = [(.2 + .24 * Math.sin(t * 2.6)) * s, .14 - .22 * Math.sin(t * 3), .37 - .7 * t]; body.limb(last, p, .032, .032, dark); last = p; }
    body.blob([.34 * s, .5, .08], [.12, .04, .2], s < 0 ? pink : blue, 4);
  }

  const arm = (s) => {
    const g = new Geo(), lamp = s < 0 ? pink : blue; // pivot: shoulder
    g.blob([0, 0, 0], [.19, .19, .19], suit);
    g.limb([.06 * s, -.02, 0], [.38 * s, -.2, .1], .165, .14, suit, 5);
    g.torus([0, 0, 0], .001, .001, suit);
    g.limb([.38 * s, -.2, .1], [.64 * s, .08, .3], .14, .115, suit, 5);
    g.limb([.6 * s, .04, .27], [.645 * s, .085, .305], .135, .135, lamp);
    g.limb([.66 * s, .1, .315], [.69 * s, .135, .34], .12, .12, grey);
    g.blob([.75 * s, .2, .39], [.105, .12, .09], grey, 2.4);
    for (let f = 0; f < 4; f++) g.limb([(.7 + f * .045) * s, .27, .4 - f * .012], [(.71 + f * .06) * s, .4 - Math.abs(f - 1.3) * .02, .47 - f * .012], .033, .026, grey);
    g.limb([.66 * s, .2, .42], [.6 * s, .29, .48], .036, .03, grey);
    return g;
  };
  const leg = (s) => {
    const g = new Geo(), lamp = s < 0 ? pink : blue, k = s < 0 ? [.06, -.5, .3] : [.1, -.56, .08], a = s < 0 ? [.04, -1.02, .1] : [.14, -1.08, -.22];
    const P = (p) => [p[0] * s, p[1], p[2]];
    g.limb([0, 0, 0], P(k), .21, .165, suit, 6);
    g.limb(P(k), P(a), .165, .145, suit, 6);
    g.blob([k[0] * s, k[1], k[2] + .1], [.13, .13, .09], grey, 3);
    g.limb(P([a[0], a[1] + .1, a[2] + .035]), P([a[0], a[1] + .05, a[2] + .02]), .165, .165, lamp);
    g.blob([a[0] * s, a[1] - .12, a[2] + .07], [.15, .13, .24], mat('#b9bfce', .1, .6), 3);
    g.blob([a[0] * s, a[1] - .24, a[2] + .07], [.16, .045, .26], dark, 4);
    return g;
  };
  return { body, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) };
}

export function buildSphere(rings = 64, seg = 96) {
  const g = new Geo();
  g.blob([0, 0, 0], [1, 1, 1], mat('#ffffff'), 2, { rings, seg });
  return g;
}
