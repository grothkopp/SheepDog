// The small places that exist only once: what stands at the nooks a level lists (their shapes are in nooks.js).
// Each builder works in its own metres, u to the right, v towards the front; y() is the ground there.
import * as THREE from 'three';
import { G, patch } from '../gfx/globals.js';
import { Builder, rgb, trs } from '../gfx/geo.js';
import { makeRng, lerp, noise2, TAU } from '../core.js';
import { paintMaterial } from './buildings.js';
import { wallStones, wallMesh, WALLS } from './stone.js';

const C = (h) => rgb(h);
const MORTAR = C('#34352f');
const WOOD = ['#75583a', '#86684a', '#64492f'].map(C), GREY = ['#8f8e84', '#7d7c74', '#a19d8e', '#6d706c'].map(C), HAY = C('#b39c62'), STRAW = C('#c4aa66'), WHITE = C('#e9e5d8'), DARK = C('#2a2825');

/** Tools for one place. */
class Site {
  constructor(n, land, rng) {
    Object.assign(this, { n, land, rng, b: new Builder({ aGlow: 1 }), ms: [], cols: [], extra: [], lights: [] });
    this.base = n.brim ? n.brim(0, 0) : land.height(n.x, n.z);
  }
  y(u, v) { return (this.land.height(...this.n.at(u, v)) - this.base) / this.n.s; }
  tone(c, a = 0.85, b = 1.12) { const k = this.rng.range(a, b); return c.map((v) => v * k); }
  /** Box standing on the ground, turned by yaw. */
  box(u, v, y, w, h, d, col, yaw = 0, tilt = 0, glow = 0) {
    const m = trs(u, y, v, tilt, yaw, 0, 1), p = new THREE.Vector3();
    this.b.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, col, (q) => { p.set(...q).applyMatrix4(m); return [p.x, p.y, p.z]; }, glow ? { aGlow: glow } : undefined);
  }
  pole(u, v, h, r = 0.06, col = WOOD[0], y = this.y(u, v)) { this.b.tube([[u, y - 0.3, v, r], [u + this.rng.range(-0.03, 0.03), y + h, v + this.rng.range(-0.03, 0.03), r * 0.85], [u, y + h + 0.02, v, 0.01]], 6, col); }
  bar(a, b, r = 0.04, col = WOOD[0], sides = 5) { this.b.tube([[...a, r], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r], [...b, r]], sides, col); }
  /** Round body from [y, radius] pairs. */
  lathe(u, v, y, prof, col, sides = 12, wob = 0, glow) {
    const rows = prof.map(([h, r], i) => Array.from({ length: sides + 1 }, (_, k) => {
      const a = (k / sides) * TAU, q = r * (1 + (noise2(Math.cos(a) * 2 + i * 1.7 + u, Math.sin(a) * 2 + v) - 0.5) * wob), nxt = prof[Math.min(i + 1, prof.length - 1)], prv = prof[Math.max(0, i - 1)];
      const sl = (prv[1] - nxt[1]) / Math.max(0.05, Math.abs(nxt[0] - prv[0])), l = Math.hypot(1, sl), c = typeof col === 'function' ? col(i, k) : this.tone(col, 0.92, 1.06);
      return this.b.vert([u + Math.cos(a) * q, y + h, v + Math.sin(a) * q], [Math.cos(a) / l, sl / l, Math.sin(a) / l], c, glow ? { aGlow: glow } : undefined);
    }));
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < sides; k++) this.b.quad(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
  }
  /** Loose masonry: a line of stones in local metres, or a course of them as a ring. */
  wall(pts, o = {}) { wallStones(pts.map((p) => this.n.at(...p)), o.at ? (x, z) => this.base + o.at * this.n.s : (x, z) => this.land.height(x, z), this.rng, { ...WALLS.dry, cope: false, ...o }, this.ms, this.cols); }
  stone(u, v, y, sx, sy, sz, yaw = this.rng() * TAU, tone = 1) {
    const [x, z] = this.n.at(u, v), s = this.n.s;
    this.ms.push(trs(x, this.base + y * s, z, this.rng.range(-0.1, 0.1), this.n.yaw + yaw, this.rng.range(-0.1, 0.1), sx * s, sy * s, sz * s));
    this.cols.push(this.tone(this.rng.pick(GREY), 0.8 * tone, 1.15 * tone));
  }
  /** Stones laid in rings that close in towards the top: huts, kilns, round towers. */
  corbel(u, v, prof, size, door) {
    for (const [h, r] of prof) {
      const n = Math.max(3, Math.round((TAU * r) / size));
      for (let k = 0; k < n; k++) {
        const a = ((k + this.rng.range(-0.2, 0.2) + (h * 3.7) % 1) / n) * TAU;
        if (door && h < door.h && Math.abs(Math.atan2(Math.sin(a - door.a), Math.cos(a - door.a))) * r < door.w) continue;
        this.stone(u + Math.cos(a) * r, v + Math.sin(a) * r, h, size * 1.12, size * 0.62, size * 1.1, -a + Math.PI / 2);
      }
    }
  }
  /** A mortared wall from (u0, v0) to (u1, v1), height(t) along it. holes: [t0, t1, y0, y1]; stones are cut to fit around them. */
  masonry(u0, v0, u1, v1, height, col = GREY, th = 0.6, holes = []) {
    const l = Math.hypot(u1 - u0, v1 - v0), yaw = Math.atan2(-(v1 - v0), u1 - u0), rng = this.rng;
    for (let y = -0.7, any = true; any && y < 14;) {
      let h = rng.range(0.26, 0.4);
      for (const [, , lo, hi] of holes) for (const e of [lo, hi]) if (e > y + 0.02 && e < y + h + 0.12) h = e - y;
      any = false;
      let from = null; // behind the stones of a row runs one piece of mortar, or daylight would show in the joints
      const fill = (to) => { if (from != null && to > from) { const t = (from + to) / 2 / l; this.box(lerp(u0, u1, t), lerp(v0, v1, t), y - 0.02, to - from - 0.03, h + 0.02, th * 0.8, MORTAR, yaw); } from = null; };
      for (let d = 0, w = rng.range(0.2, 0.7); d < l - 0.04; w = rng.range(0.4, 0.85)) {
        const cut = holes.filter(([, , lo, hi]) => y + h > lo + 0.01 && y < hi - 0.01), inside = cut.find(([a, b]) => d >= a * l - 0.01 && d < b * l - 0.01);
        if (inside) { fill(d); d = inside[1] * l; any = true; continue; }
        const stop = Math.min(l, ...cut.filter(([a]) => a * l > d).map(([a]) => a * l));
        if (stop - d < w + 0.18) w = stop - d;
        const t = (d + w / 2) / l;
        if (y + h * 0.6 < height(t)) { this.box(lerp(u0, u1, t), lerp(v0, v1, t), y, w - 0.02, h - 0.015, th * rng.range(0.94, 1.08), this.tone(rng.pick(col), 0.8, 1.12), yaw); any = true; from ??= d; } else fill(d);
        d += w;
      }
      fill(l);
      y += h;
    }
  }
  /** Warm light at night: a halo in the air and a pool on the ground. */
  glow(u, y, v, size) { const [x, z] = this.n.at(u, v); this.lights.push([x, this.base + y, z, size, 0], [x, this.land.height(x, z) + 0.14, z, size * 3.4, 1]); }
  mesh() {
    const g = new THREE.Group(), n = this.n;
    if (this.b.count) {
      const m = new THREE.Mesh(this.b.build(), paintMaterial());
      m.castShadow = m.receiveShadow = true;
      m.position.set(n.x, this.base, n.z); m.rotation.y = n.yaw; m.scale.setScalar(n.s);
      g.add(m);
    }
    if (this.ms.length) g.add(wallMesh([this.ms, this.cols]));
    for (const e of this.extra) { const o = new THREE.Group(); o.position.set(n.x, this.base, n.z); o.rotation.y = n.yaw; o.scale.setScalar(n.s); o.add(e); g.add(o); }
    return g;
  }
}

/** Cloth on a line: hangs and flaps. aGlow is the length below the pegs. */
const cloth = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'cloth', {
  vPars: 'attribute float aGlow;',
  vBegin: 'vec2 fl = swayAt((modelMatrix*vec4(position, 1.0)).xz, position.x*3.0); transformed.z += aGlow*(fl.x + fl.y)*0.5; transformed.y += aGlow*abs(fl.x)*0.12;',
});
function flags(site, items) { // [u, y, v, w, h, colour]
  const b = new Builder({ aGlow: 1 });
  for (const [u, y, v, w, h, col] of items) {
    const n = 4; let prev;
    for (let i = 0; i <= n; i++) {
      const t = i / n, k = 1 + 0.12 * t, c = C(col).map((q) => q * (0.86 + 0.2 * (i % 2)));
      const L = b.vert([u - (w / 2) * k, y - h * t, v], [0, 0.3, 1], c, { aGlow: t * h }), R = b.vert([u + (w / 2) * k, y - h * t, v], [0, 0.3, 1], c, { aGlow: t * h });
      if (prev) b.quad(prev[0], L, R, prev[1]);
      prev = [L, R];
    }
  }
  const m = new THREE.Mesh(b.build(), cloth());
  m.castShadow = true;
  site.extra.push(m);
}

const BUILD = {
  well(s) {
    s.corbel(0, 0, [[0.1, 1.05], [0.36, 1.0], [0.62, 0.98]], 0.42, { h: 9, a: Math.PI / 2, w: 0.45 });
    s.lathe(0, 0, 0.28, [[0, 0.95], [0.01, 0.01]], C('#2d5a66'), 14);
    for (const u of [-0.75, 0.75]) s.stone(u, -0.7, 1.2, 0.34, 1.3, 0.34, 0);
    s.stone(0, -0.7, 2.0, 2.1, 0.26, 0.7, 0);
    s.stone(0, -0.75, 2.3, 1.2, 0.36, 0.5, 0);
    for (const [u, v] of [[-0.45, 1.5], [0.4, 1.7], [0, 2.4]]) s.stone(u, v, s.y(u, v) + 0.03, 0.8, 0.12, 0.55, s.rng.range(-0.3, 0.3), 1.1);
    s.box(0.95, 0.55, 0.72, 0.18, 0.2, 0.18, C('#d9dde0'));
    const cs = ['#d8342c', '#f2f0e6', '#2f6fb8', '#f0b428', '#3f9a5a', '#d86aa8', '#f2f0e6', '#7a4ab0'], rag = [];
    for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.7 + s.rng() * 1.3; rag.push([-1.9 + Math.cos(a) * q * 1.3, s.y(-2.6, -1.4) + s.rng.range(1.7, 2.7), -1.4 + Math.sin(a) * q, 0.09, s.rng.range(0.4, 0.75), cs[i % cs.length]]); }
    flags(s, rag);
  },
  orchard(s) {
    ['#e8e4d6', '#8fb4cc', '#e6c45a', '#b8cfa0'].forEach((h, i) => {
      const u = -7.4 + i * 1.25, v = -1.6 + (i % 2) * 0.12, y = s.y(u, v), c = C(h);
      for (const [a, b2] of [[-0.28, -0.22], [0.28, -0.22], [-0.28, 0.22], [0.28, 0.22]]) s.pole(u + a, v + b2, 0.3, 0.035);
      s.box(u, v, y + 0.28, 0.72, 0.36, 0.6, s.tone(c)); s.box(u, v, y + 0.66, 0.72, 0.3, 0.6, s.tone(c)); s.box(u, v, y + 0.96, 0.84, 0.08, 0.72, C('#8d9094'));
      s.box(u, v + 0.31, y + 0.31, 0.4, 0.05, 0.03, DARK);
    });
    for (const x of [-0.24, 0.24]) s.bar([2.6 + x, s.y(2.6, 1.9), 2.1], [2.6 + x * 0.6, 2.9, 1.0], 0.035, WOOD[1]); // picking ladder
    for (let k = 1; k < 8; k++) s.bar([2.6 - 0.23 + k * 0.01, k * 0.36, 2.1 - k * 0.137], [2.6 + 0.23 - k * 0.01, k * 0.36, 2.1 - k * 0.137], 0.025, WOOD[1], 4);
  },
  jetty(s) {
    const w = s.n.water - s.base + 0.5, L = 6.2;
    for (let u = -1.2; u < L; u += 0.34) s.box(u, s.rng.range(-0.04, 0.04), w, 0.3, 0.07, 1.5, s.tone(s.rng.pick(WOOD), 0.95, 1.25));
    for (const u of [0.6, 2.6, 4.4, 6.0]) for (const v of [-0.75, 0.75]) s.b.tube([[u, w - 2.2, v, 0.09], [u, w + (u > 5 ? 0.7 : 0.18), v, 0.085], [u, w + (u > 5 ? 0.72 : 0.2), v, 0.01]], 6, WOOD[2]);
    // the boat, tied up alongside
    const rows = [], n = 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(1.6, 5.4, t), wd = 0.68 * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.18)) ** 0.7;
      rows.push(Array.from({ length: 7 }, (_, j) => { const a = (j / 6) * Math.PI; return s.b.vert([x, w - 0.18 + 0.16 * (t - 0.4) ** 2 * 4 - Math.sin(a) * 0.5, 1.75 + Math.cos(a) * wd], [0, 0.4, Math.cos(a)], j === 0 || j === 6 ? WHITE : C('#2f6d5a')); }));
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) s.b.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    for (const x of [2.5, 3.6]) s.box(x, 1.75, w - 0.32, 0.26, 0.05, 1.15, WOOD[1]);
    s.bar([2, w - 0.2, 1.6], [4.6, w - 0.12, 1.95], 0.03, WOOD[1]);
    s.bar([5.2, w - 0.05, 1.7], [6.0, w + 0.55, 0.78], 0.018, C('#cfc4a4'), 4);
  },
  oldoak(s) {
    const bark = C('#5c5446');
    s.b.tube([[-4.4, 0.75, 0, 0.72], [-2.6, 0.62, 0.05, 0.6], [0, 0.55, -0.05, 0.5], [2.4, 0.62, 0.1, 0.4], [4.2, 0.95, 0.25, 0.2]], 10, (t) => bark.map((v) => v * (0.8 + 0.3 * t)));
    s.lathe(-4.75, 0, 0.9, [[-1.5, 0.3], [-1.1, 1.0], [0, 1.45], [0.9, 1.0], [1.3, 0.2]], C('#4c3a28'), 9, 0.7);
    for (let i = 0; i < 9; i++) { const a = i * 0.7; s.bar([-4.7, 0.9, 0], [-5.5 - s.rng() * 0.5, 0.9 + Math.sin(a) * 1.9, Math.cos(a) * 1.9], 0.09, C('#4a3b2a')); }
    for (const [x, y, z] of [[1.2, 1.9, -1.1], [2.6, 1.7, 1.3], [3.4, 2.5, -0.4], [0.2, 1.2, 1.4]]) s.bar([x - 0.9, 0.7, z * 0.2], [x, y, z], 0.1, bark);
    for (let i = 0; i < 12; i++) { const t = i / 12; s.lathe(lerp(-3.8, 2.4, t), 0.42 + s.rng() * 0.12, 0.62 + s.rng() * 0.3, [[0, 0.02], [0.03, 0.14], [0.07, 0.02]], C('#e0c08a'), 7); }
  },
  churns(s) {
    for (const u of [-1, 1]) s.box(u, 0, s.y(u, 0) - 0.2, 0.3, 0.9, 0.8, s.rng.pick(GREY));
    s.box(0, 0, 0.66, 2.7, 0.12, 0.95, WOOD[1]);
    [[-0.7, 0.05], [0.0, -0.1], [0.75, 0.08]].forEach(([u, v]) => s.lathe(u, v, 0.78, [[0, 0.24], [0.5, 0.25], [0.66, 0.15], [0.78, 0.17], [0.82, 0.18], [0.84, 0.01]], C('#b9c0c4'), 10));
    s.pole(-1.7, 0.4, 1.3); s.box(-1.7, 0.4, s.y(-1.7, 0.4) + 1.2, 0.36, 0.34, 0.5, C('#3f7f52'));
  },
  spring() {}, // stones and flowers only; the water is the brook that begins here
  pool(s) { // water lilies
    const w = s.n.water - s.base + 0.03, pad = C('#4f7d3a');
    for (const [u, v, n] of [[-3.6, 1.4, 6], [3.2, 2.0, 5], [4.4, -1.6, 4]]) for (let i = 0; i < n; i++) {
      const a = i * 2.4, q = 0.34 * Math.sqrt(i) * 1.5, x = u + Math.cos(a) * q, z = v + Math.sin(a) * q, r = s.rng.range(0.24, 0.42), cut = s.rng() * TAU, c = s.tone(pad, 0.85, 1.25);
      if (s.y(x, z) > w - 0.12) continue;
      for (let k = 0; k < 9; k++) { const p = cut + (k / 9) * 5.7, e = cut + ((k + 1) / 9) * 5.7; s.b.face([x, w, z], [x + Math.cos(e) * r, w + 0.015, z + Math.sin(e) * r], [x + Math.cos(p) * r, w + 0.015, z + Math.sin(p) * r], [x + Math.cos(p) * r, w + 0.015, z + Math.sin(p) * r], c); }
      if (i % 3 === 1) for (const [m, h, t] of [[8, 0.13, '#f6ece6'], [5, 0.2, '#f3cdd6']]) s.lathe(x, z, w, [[0.01, 0.03], [h, 0.02 * m], [h * 0.7, 0.01]], C(t), m, 0.5);
    }
  },
  clochan(s) {
    const dome = (R) => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [0.2 + t * R * 1.32, R * Math.sqrt(1 - t * t * 0.97)]; });
    s.corbel(-2.6, 0, dome(2.2), 0.62, { h: 1.35, a: Math.PI / 2, w: 0.5 });
    s.corbel(2.6, -1.2, dome(1.75), 0.58, { h: 1.2, a: 1.9, w: 0.48 });
    s.stone(-2.6, 2.25, 1.5, 1.5, 0.3, 0.6, 0); s.stone(2.0, 0.55, 1.35, 1.4, 0.28, 0.55, 0.3);
    s.lathe(-2.6, 0, 0, [[0, 1.75], [1.4, 1.6], [2.4, 0.7], [2.8, 0.1]], DARK, 10); s.lathe(2.6, -1.2, 0, [[0, 1.35], [1.1, 1.2], [1.9, 0.5], [2.2, 0.1]], DARK, 10);
  },
  turf(s) {
    const { u: [u0, u1], v: [v0, v1] } = s.n.pit, rng = s.rng, TOP = C('#634830'), LOW = C('#3d2c20'), DRY = C('#785940'), WET = C('#4c3423'), SOD = [0.5, 0.21, 0.23];
    const brim = (u, v) => s.n.brim(u, v) - s.base, a1 = 1.0, a2 = 1.75, y1 = -0.1, y2 = -0.72, floor = -1.36, foot = 2.9; // two steps down, a floor, and a ramp out at the right
    const brick = (u, v, y, yaw, col = DRY, tilt = 0) => s.box(u, v, y, SOD[2], SOD[1], SOD[0], s.tone(col, 0.78, 1.2), yaw, tilt);
    // the cut faces, sod by sod: every spade has left its mark
    const face = (ua, va, ub, vb, inU, inV, hi, lo, from, to, cut = () => 0) => {
      const l = Math.hypot(ub - ua, vb - va), n = Math.round(l / 0.34), yaw = Math.atan2(-(vb - va), ub - ua);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, u = lerp(ua, ub, t), v = lerp(va, vb, t), g = brim(u, v), back = cut(u, v), rows = 3, h = (hi - lo) / rows;
        for (let k = 0; k < rows; k++) { const out = rng.range(-0.035, 0.035) - 0.4 - back * (k ? 1 : 0); s.box(u + inU * out, v + inV * out, g + hi - (k + 1) * h, l / n - 0.025, h - 0.02, 0.8, s.tone(from.map((c, q) => lerp(c, to[q], k / (rows - 1))), 0.84, 1.16), yaw); }
      }
    };
    const plate = (p, col) => s.b.face(...p.map(([u, v, y]) => [u, brim(u, v) + y, v]), col);
    const end = u1 - 0.2;
    for (const [d, hi, lo, c1, c2, back] of [[a1, y1, y2, TOP, C('#543825')], [a2, y2, floor - 0.1, C('#4a3121'), LOW]]) {
      face(u0 + d, v0 + d, end, v0 + d, 0, 1, hi, lo, c1, c2, d === a2 ? (u) => (u > -1.2 && u < 2.4 ? 0.3 : 0) : undefined);
      face(end, v1 - d, u0 + d, v1 - d, 0, -1, hi, lo, c1, c2);
      face(u0 + d, v1 - d, u0 + d, v0 + d, 1, 0, hi, lo, c1, c2);
      // the step above each face
      const o = d === a1 ? 0.05 : a1 - 0.1, y = hi - 0.015, q = d - 0.5, c = s.tone(d === a1 ? C('#4a3827') : C('#5d432e'), 1, 1);
      plate([[u0 + o, v0 + q, y], [end, v0 + q, y], [end, v0 + o, y], [u0 + o, v0 + o, y]], c); plate([[u0 + o, v1 - o, y], [end, v1 - o, y], [end, v1 - q, y], [u0 + o, v1 - q, y]], c); plate([[u0 + o, v1 - q, y], [u0 + q, v1 - q, y], [u0 + q, v0 + q, y], [u0 + o, v0 + q, y]], c);
    }
    // the grass hangs over the edge in rags
    const rag = (u, v) => { const g = rng.range(0.85, 1.15), w = rng.range(0.3, 0.62), y = brim(u, v), green = [C('#34501d'), C('#3f5a22'), C('#4d5a2a'), C('#5b4a2c')][rng.int?.(0, 3) ?? Math.floor(rng() * 4)]; s.lathe(u, v, y - 0.22, [[0, w * 0.9], [0.16, w], [0.27, w * 0.72], [0.31, 0.02]], (i, k) => green.map((c) => c * g * (i ? 1 : 0.55) * (0.94 + 0.12 * (k % 2))), 7, 0.9); };
    for (let u = u0; u < u1; u += rng.range(0.45, 0.95)) { if (Math.abs(u - 1) > 0.5) rag(u, v0 + rng.range(-0.1, 0.3)); rag(u + 0.3, v1 - rng.range(-0.1, 0.3)); }
    for (let v = v0; v < v1; v += rng.range(0.5, 0.9)) rag(u0 + rng.range(-0.1, 0.3), v);
    // wet floor, brown bog water, and the trodden ramp
    const f0 = v0 + a2 - 0.6, f1 = v1 - a2 + 0.3, m = 7;
    plate([[u0 + 1.2, v1 - 1.2, floor], [foot, v1 - 1.2, floor], [foot, v0 + 1.2, floor], [u0 + 1.2, v0 + 1.2, floor]], C('#2c1f17'));
    for (let i = 0; i < m; i++) { const u = lerp(foot, u1 + 0.1, i / m), w = lerp(foot, u1 + 0.1, (i + 1) / m), y = (t) => lerp(floor, 0.03, (t - foot) / (u1 + 0.1 - foot)); plate([[u, f1, y(u)], [w, f1, y(w)], [w, f0, y(w)], [u, f0, y(u)]], s.tone(C('#5a412b'), 0.9, 1.1)); }
    const pool = Array.from({ length: 14 }, (_, i) => { const a = (-i / 14) * TAU, r = 0.72 + 0.45 * noise2(i * 0.9, 4); return [-2.3 + Math.cos(a) * 1.55 * r, -1.55 + Math.sin(a) * 0.8 * r]; });
    for (let i = 0; i < 14; i++) { const [p, q] = [pool[i], pool[(i + 1) % 14]]; s.b.tri(...[[-2.3, -1.55], p, q].map(([u, v]) => s.b.vert([u, brim(u, v) + floor + 0.03, v], [0, 1, 0], C('#56666c')))); }
    for (const v of [-1.62, -1.3]) s.b.face(...[[foot - 0.3, v + 0.29, floor + 0.05], [u1 - 0.3, v + 0.29, 0.08], [u1 - 0.3, v, 0.08], [foot - 0.3, v, floor + 0.05]].map(([u, w, y]) => [u, brim(u, w) + y, w]), s.tone(GREY[2], 0.9, 1.05)); // planks for the barrow
    // freshly cut turf laid out along the edge, wet and dark
    for (let r = 0; r < 2; r++) for (let u = -5.6 + r * 0.2; u < 4.4; u += 0.46) if (rng() > 0.08) brick(u, 2.05 + r * 0.66, s.y(u, 2.05 + r * 0.66) - 0.02, rng.range(-0.12, 0.12), WET);
    // the rick: a wall of dry turf, laid like bricks, rounded on top
    const L = 3.7, cu = -2.9, cv = 4.7, y0 = Math.min(s.y(cu - 1.8, cv), s.y(cu + 1.8, cv)) - 0.05;
    for (let c = 0; c < 8; c++) {
      const k = c < 5 ? c * 0.035 : 0.14 + (c - 4) ** 1.5 * 0.13, hw = 0.72 - k, hl = L / 2 - k, y = y0 + c * 0.215, n = Math.round((hl * 2) / 0.25);
      for (let i = 0; i < n; i++) for (const q of [-1, 1]) if (hw > 0.25 || q > 0) brick(cu - hl + ((i + (c % 2) * 0.5) / n) * hl * 2, cv + q * Math.max(0, hw - 0.25), y, rng.range(-0.05, 0.05));
      for (const q of [-1, 1]) for (let v = -hw + 0.2; v < hw - 0.05; v += 0.25) brick(cu + q * (hl - 0.22), cv + v, y, Math.PI / 2 + rng.range(-0.05, 0.05));
      s.box(cu, cv, y, hl * 2 - 0.3, 0.2, Math.max(0.1, hw * 2 - 0.3), LOW);
    }
    // footings: a few sods leaning together to dry in the wind
    for (const [u, v] of [[6.2, 3.5], [7.9, 4.6], [6.3, 5.6]]) { const y = s.y(u, v), o = rng.range(0, 3);
      for (const [n, r, h, tilt] of [[7, 0.42, 0, -0.62], [4, 0.2, 0.3, -0.5]]) for (let k = 0; k < n; k++) { const a = o + ((k + rng.range(-0.2, 0.2)) / n) * TAU; s.box(u + Math.cos(a) * r, v + Math.sin(a) * r, y + h - 0.04, 0.23, 0.5, 0.2, s.tone(DRY, 0.78, 1.2), Math.PI / 2 - a, tilt); }
      s.box(u, v, y + 0.68, 0.46, 0.18, 0.22, s.tone(DRY), o, 0.25); }
    // the spade, stuck into the top step, and a second one leaning in the pit
    const spade = (u, v, y, lean, yaw) => { const g = new Builder({ aGlow: 1 }), ash = C('#b08a58'), iron = C('#6f777c');
      g.tube([[0, 0.5, 0, 0.042], [0, 1.2, 0, 0.038], [0, 1.95, 0, 0.036]], 7, ash); g.tube([[-0.19, 1.97, 0, 0.04], [0, 1.98, 0, 0.045], [0.19, 1.97, 0, 0.04]], 6, ash);
      g.box(-0.13, 0.0, -0.018, 0.13, 0.46, 0.018, iron); g.box(-0.15, 0.44, -0.03, 0.15, 0.5, 0.03, C('#50565a')); g.tube([[0, 0.4, 0, 0.055], [0, 0.72, 0, 0.05]], 7, iron);
      const m = new THREE.Mesh(g.build(), paintMaterial()); m.castShadow = m.receiveShadow = true; m.position.set(u, y, v); m.rotation.set(lean, yaw, 0.08); m.scale.setScalar(1.15); s.extra.push(m); };
    spade(1.0, v0 + 0.55, brim(1, v0 + 0.55) - 0.33, -0.12, 0.25);
    // the turf barrow
    const U = 2.7, V = 4.45, yb = s.y(U, V), t = -0.38, R = (u, v) => [U + u * Math.cos(t) + v * Math.sin(t), V - u * Math.sin(t) + v * Math.cos(t)], at = (u, y, v) => { const [p, q] = R(u, v); return [p, yb + y, q]; }, blue = C('#3f6d86');
    s.b.tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return [...at(1.12 + Math.cos(a) * 0.3, 0.32 + Math.sin(a) * 0.3, 0), 0.055]; }), 6, C('#a8402c'));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.bar(at(1.12, 0.32, 0), at(1.12 + Math.cos(a) * 0.28, 0.32 + Math.sin(a) * 0.28, 0), 0.025, WOOD[1], 4); }
    for (const q of [-1, 1]) { s.bar(at(1.14, 0.32, q * 0.13), at(-1.35, 0.66, q * 0.36), 0.045, WOOD[1]); s.bar(at(-0.45, 0.52, q * 0.32), at(-0.55, 0, q * 0.36), 0.045, WOOD[2]); }
    s.box(...R(0.1, 0), yb + 0.5, 1.25, 0.06, 0.72, WOOD[0], t);
    for (const q of [-1, 1]) s.box(...R(0.1, q * 0.36), yb + 0.52, 1.25, 0.3, 0.05, blue, t); for (const q of [-0.52, 0.72]) s.box(...R(q, 0), yb + 0.52, 0.05, 0.34, 0.72, blue, t);
    for (let c = 0; c < 3; c++) for (let i = 0; i < 4 - c; i++) for (const q of c < 2 ? [-1, 1] : [0]) { const [p, v] = R(0.1 + (i - (3 - c) / 2) * 0.28, q * 0.17); s.box(p, v, yb + 0.56 + c * 0.2, 0.25, 0.2, c < 2 ? 0.34 : 0.5, s.tone(DRY), t + rng.range(-0.1, 0.1)); }
  },
  lookout(s) {
    for (const u of [-0.8, 0.8]) s.stone(u, 0, 0.2, 0.32, 0.5, 0.42, 0);
    s.box(0, 0, 0.46, 2.3, 0.1, 0.5, WOOD[1]); s.box(0, 0.26, 0.7, 2.3, 0.34, 0.07, WOOD[0], 0, 0.12);
    s.corbel(2.8, -0.9, [[0.15, 0.6], [0.42, 0.52], [0.68, 0.42], [0.92, 0.32], [1.15, 0.2], [1.36, 0.08]], 0.44);
  },
  tower(s) {
    const top = (p) => (t) => 5.6 + (noise2(t * 4 + p, p) - 0.5) * 5 - (p === 3 ? 2.2 * t : 0), w = 1.9;
    s.masonry(-w, w, w, w, top(1), GREY, 0.7, [[0.36, 0.64, -1, 2.1], [0.4, 0.6, 3.2, 4.2]]);
    s.masonry(-w, -w, w, -w, top(3), GREY, 0.7, [[0.42, 0.58, 3, 4]]);
    s.masonry(-w, -w, -w, w, top(6), GREY, 0.7); s.masonry(w, -w, w, w, top(3), GREY, 0.7, [[0.4, 0.6, 2.6, 3.6]]);
  },
  signpost(s) {
    s.pole(0, 0, 2.4, 0.08, WHITE);
    for (const [y, a, l] of [[2.0, 0.5, 1.2], [1.68, 2.9, 1.05], [1.36, -0.9, 0.9]]) {
      const c = Math.cos(a), d = Math.sin(a), P = (q, h) => [c * q, y + h, d * q];
      for (const o of [0.03, -0.03]) s.b.face(...[P(0.05, 0), P(l, 0), P(l, 0.24), P(0.05, 0.24)].map((p) => [p[0] - d * o, p[1], p[2] + c * o]), WHITE);
      for (const o of [0.03, -0.03]) s.b.tri(...[P(l, -0.03), P(l + 0.2, 0.12), P(l, 0.27)].map((p) => s.b.vert([p[0] - d * o, p[1], p[2] + c * o], [-d, 0.3, c], C('#2d2d2a'))));
    }
  },
  mill(s) {
    const roof = C('#5d5a50'), w = 2.4, H = 3.4;
    s.masonry(-3.6, 0.6 + w, 3.6, 0.6 + w, () => H, GREY, 0.5, [[0.42, 0.58, -1, 2.0], [0.16, 0.27, 1.0, 1.9], [0.74, 0.85, 1.0, 1.9]]);
    s.masonry(-3.6, 0.6 - w, 3.6, 0.6 - w, () => H, GREY, 0.5, [[0.2, 0.3, 1.6, 2.4]]);
    for (const u of [-3.6, 3.6]) s.masonry(u, 0.6 - w, u, 0.6 + w, (t) => H + 2.0 * (1 - Math.abs(t * 2 - 1)), GREY, 0.5, [[0.42, 0.58, 2.9, 3.7]]);
    s.box(0, 0.6, -0.8, 6.8, 4.1, 4.4, DARK);
    s.box(0, 0.6 + w + 0.02, 0, 1.05, 1.95, 0.12, C('#8a2f24'));
    for (const q of [-1, 1]) for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) { // slate by slate
      const t0 = k / 6, t1 = (k + 1.25) / 6, u = lerp(-4.0, 4.0, i / 9), v = (t) => 0.6 + q * lerp(w + 0.4, 0, t), y = (t) => lerp(H - 0.25, H + 2.15, t) + 0.08 * (1 - (t - t0) * 5);
      const f = [[u, y(t0), v(t0)], [u + 0.87, y(t0), v(t0)], [u + 0.87, y(Math.min(1, t1)), v(Math.min(1, t1))], [u, y(Math.min(1, t1)), v(Math.min(1, t1))]];
      s.b.face(...(q > 0 ? f : f.reverse()), s.tone(roof, 0.8, 1.2)); }
    s.b.tube([[-4.05, H + 2.2, 0.6, 0.14], [4.05, H + 2.2, 0.6, 0.14]], 6, C('#4d4a42'));
    for (const u of [-1.7, 1.75]) s.box(u, 0.6 + w + 0.05, 1.05, 0.6, 0.8, 0.2, C('#35424a'), 0, 0, 1);
    // the wheel turns in the stream behind the house
    const b = new Builder({ aGlow: 1 }), R = 2.35, c = WOOD[2], n = 14;
    for (const z of [-0.45, 0.45]) { b.tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * TAU; return [Math.cos(a) * R, Math.sin(a) * R, z, 0.075]; }), 5, c); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; b.tube([[0, 0, z, 0.07], [Math.cos(a) * R, Math.sin(a) * R, z, 0.05]], 4, WOOD[0]); } }
    for (let i = 0; i < n; i++) { const m = trs(0, 0, 0, 0, 0, (i / n) * TAU, 1), p = new THREE.Vector3(); b.box(R - 0.42, -0.04, -0.5, R + 0.22, 0.04, 0.5, s.tone(WOOD[1]), (q) => { p.set(...q).applyMatrix4(m); return [p.x, p.y, p.z]; }); }
    b.tube([[0, 0, -0.8, 0.13], [0, 0, 1.6, 0.13]], 7, c);
    const wheel = new THREE.Mesh(b.build(), paintMaterial());
    wheel.castShadow = wheel.receiveShadow = true;
    wheel.position.set(0, (s.n.water ?? s.base) - s.base + 1.75, 0.6 - w - 1.05);
    s.extra.push(wheel);
    s.move = (dt) => { wheel.rotation.z -= dt * 0.55; };
    s.lathe(4.1, 4.2, s.y(4.1, 4.2), [[0, 0.75], [0.26, 0.75], [0.27, 0.12], [0.28, 0.01]], C('#8d8c84'), 14); // a worn millstone
    for (const [u, v, h] of [[-2.7, 4.3, 0.55], [-3.2, 4.0, 0.6], [-2.9, 4.9, 0.5]]) s.lathe(u, v, s.y(u, v), [[0, 0.27], [h * 0.5, 0.33], [h, 0.2], [h + 0.1, 0.05], [h + 0.2, 0.1]], C('#b89c70'), 8, 0.2);
  },
  ridges(s) {
    s.pole(0.4, -0.6, 2.1, 0.06); s.bar([-0.55, 1.5, -0.6], [1.35, 1.55, -0.6], 0.05, WOOD[1]);
    s.lathe(0.4, -0.6, s.y(0.4, -0.6), [[0.75, 0.42], [1.2, 0.3], [1.62, 0.22], [1.66, 0.05]], C('#5a6f8c'), 9, 0.25);
    s.lathe(0.4, -0.6, s.y(0.4, -0.6), [[1.7, 0.08], [1.85, 0.22], [2.05, 0.21], [2.14, 0.1]], C('#d9b878'), 9);
    s.lathe(0.4, -0.6, s.y(0.4, -0.6), [[2.08, 0.46], [2.1, 0.22], [2.36, 0.18], [2.42, 0.02]], C('#5b4630'), 10);
    for (const u of [-0.5, 1.3]) s.box(u, -0.6, 1.28, 0.34, 0.34, 0.16, C('#5a6f8c'));
    for (let i = 0; i < 26; i++) { const u = s.rng.range(-7, 7), v = -4 + Math.floor(s.rng() * 6) * 1.5 + 0.2, r = s.rng.range(0.2, 0.38); if (Math.hypot(u - 0.4, v + 0.6) < 0.9) continue; // pumpkins between the ridges
      s.lathe(u, v, s.y(u, v), [[0, r * 0.5], [r * 0.4, r], [r * 1.05, r * 0.85], [r * 1.35, r * 0.2]], C(i % 4 ? '#e07a1c' : '#d8982c'), 8, 0.15); s.b.tube([[u, s.y(u, v) + r * 1.2, v, 0.04], [u + 0.05, s.y(u, v) + r * 1.75, v, 0.03]], 4, C('#5f7a2c')); }
  },
  swing(s) { // hangs from the oak's lowest branch
    const y = 4.2;
    for (const u of [-0.32, 0.32]) s.bar([u, y, 0], [u, 0.62, 0.0], 0.022, C('#b8a67c'), 4);
    s.box(0, 0, 0.56, 0.8, 0.07, 0.28, WOOD[1]);
    s.b.tube([[-1.9, y + 0.2, 0, 0.16], [0, y + 0.06, 0, 0.13], [1.0, y + 0.3, 0, 0.09]], 6, C('#5c5446'));
  },
  woodpile(s) {
    for (let k = 0; k < 6; k++) for (let i = 0; i < 9 - (k > 3 ? k - 3 : 0); i++) { const u = -1.45 + i * 0.33 + (k % 2) * 0.16 + (k > 3 ? (k - 3) * 0.16 : 0), y = 0.16 + k * 0.28, r = s.rng.range(0.13, 0.165); s.b.tube([[u, y, -0.45, r], [u, y, 0.45, r]], 7, s.tone(C('#6a5238'))); s.latheEnd(u, y, 0.455, r, C('#cda66c')); }
    s.lathe(2.9, 1.4, s.y(2.9, 1.4), [[0, 0.36], [0.5, 0.33], [0.51, 0.01]], C('#8a6a44'), 10); // chopping block with the axe in it
    s.bar([2.85, 0.6, 1.4], [3.5, 1.05, 1.5], 0.025, WOOD[1]); s.box(2.86, 1.4, 0.48, 0.1, 0.2, 0.26, C('#8f979c'));
    for (let i = 0; i < 7; i++) s.box(2.2 + s.rng() * 1.6, 2.0 + s.rng() * 0.8, s.y(2.6, 2.3), 0.34, 0.12, 0.13, s.tone(C('#c79c60')), s.rng() * 3);
  },
  hayrick(s) {
    s.lathe(0, 0, 0, [[-0.1, 1.35], [0.6, 1.62], [1.5, 1.6], [2.3, 1.15], [3.0, 0.5], [3.35, 0.05]], (i, k) => s.tone(HAY, 0.75 + (k % 3) * 0.08, 1.12), 16, 0.16);
    s.pole(0, 0, 3.7, 0.05); for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; s.bar([Math.cos(a) * 0.35, 3.1, Math.sin(a) * 0.35], [Math.cos(a) * 1.72, 1.3, Math.sin(a) * 1.72], 0.022, C('#a89468'), 4); s.stone(Math.cos(a) * 1.75, Math.sin(a) * 1.75, 1.15, 0.2, 0.28, 0.2); }
    s.bar([2.1, 0, 0.9], [1.4, 1.75, 0.55], 0.03, WOOD[1]);
  },
  toadstools() {},
  fairytree(s) {
    const v = 0.62, y = s.y(0, v) - 0.05;
    s.b.tube([[-0.5, y - 0.1, v, 0.16], [-0.42, y + 0.5, v - 0.08, 0.13], [0, y + 0.86, v - 0.14, 0.12], [0.42, y + 0.5, v - 0.08, 0.13], [0.5, y - 0.1, v, 0.16]], 7, C('#5b4b3a')); // roots around the door
    s.box(0, v - 0.05, y, 0.44, 0.64, 0.08, C('#b03a34')); s.box(0, v, y + 0.36, 0.13, 0.13, 0.05, C('#ffd98a'), 0, 0, 1.2);
    s.lathe(0.14, v + 0.02, y + 0.26, [[0, 0.02], [0.03, 0.035], [0.06, 0.01]], C('#e2c25a'), 6);
    for (let i = 0; i < 4; i++) s.stone(-0.1 + i * 0.09, v + 0.4 + i * 0.36, s.y(0, v + 0.4 + i * 0.36) + 0.02, 0.36 - i * 0.03, 0.08, 0.24, 0.3 * i, 1.25);
  },
  charcoal(s) {
    s.lathe(0, 0, 0, [[-0.4, 2.15], [0.3, 2.05], [0.9, 1.7], [1.4, 1.15], [1.75, 0.5], [1.85, 0.12]], (i, k) => s.tone(i < 1 ? C('#5a4a34') : C(k % 4 ? '#3c3228' : '#4e5a2c'), 0.8, 1.15), 18, 0.14);
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2; s.bar([Math.cos(a) * 2.25, 0, Math.sin(a) * 2.25], [Math.cos(a) * 1.2, 1.35, Math.sin(a) * 1.2], 0.045, C('#4d3d2c')); }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, q = 1.45; if (Math.abs(i - 4) < 2) continue; s.bar([-4.6 + Math.cos(a) * q, s.y(-4.6, 1.2) - 0.1, 1.2 + Math.sin(a) * q], [-4.6 - Math.cos(a) * 0.1, 2.6, 1.2 - Math.sin(a) * 0.1], 0.1, s.tone(C('#6a5a40'))); }
    s.lathe(-4.6, 1.2, 0, [[0, 1.3], [1.2, 0.75], [2.2, 0.2]], DARK, 10);
    s.bar([2.6, 0, 1.4], [2.9, 1.5, 0.9], 0.03, WOOD[1]); s.lathe(3.0, 2.2, s.y(3, 2.2), [[0, 0.3], [0.32, 0.4], [0.33, 0.3], [0.2, 0.05]], C('#a08050'), 10);
  },
  beacon(s) {
    s.corbel(0, 0, [[0.1, 1.0], [0.36, 0.92], [0.62, 0.8], [0.88, 0.62]], 0.46);
    s.lathe(0, 0, 0, [[0, 0.85], [0.9, 0.6], [1.0, 0.05]], GREY[3], 10);
    const iron = C('#3a3634');
    s.bar([0, 0.9, 0], [0, 2.3, 0], 0.06, iron);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; s.bar([Math.cos(a) * 0.14, 2.25, Math.sin(a) * 0.14], [Math.cos(a) * 0.46, 3.0, Math.sin(a) * 0.46], 0.025, iron, 4); }
    for (const [y, r] of [[2.55, 0.29], [2.98, 0.46]]) s.b.tube(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r, 0.028]; }), 4, iron);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; s.bar([Math.cos(a) * 0.26, 2.5, Math.sin(a) * 0.26], [-Math.cos(a) * 0.2, 2.95, -Math.sin(a) * 0.2], 0.06, C('#4a3322')); }
    for (let i = 0; i < 5; i++) { const a = i * 1.3; s.lathe(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 2.6, [[0, 0.13], [0.22, 0.17], [0.55 + (i % 3) * 0.13, 0.05], [0.72 + (i % 3) * 0.16, 0.01]], C(i % 2 ? '#ffb340' : '#ff7a2a'), 7, 0.4, 1.4); }
    s.glow(0, 3.0, 0, 2.2);
  },
  whalebone(s) {
    const c = C('#e4dcc4');
    for (const q of [-1, 1]) s.b.tube([[q * 2.75, -0.5, 0, 0.3], [q * 2.95, 1.3, 0.02, 0.29], [q * 2.7, 2.9, 0.03, 0.25], [q * 1.95, 4.3, 0.02, 0.2], [q * 0.95, 5.2, 0, 0.15], [q * -0.12, 5.6, q * 0.12, 0.09]], 9, (t) => c.map((v) => v * (0.82 + 0.2 * t)));
    for (let i = 0; i < 6; i++) s.stone((i % 2 ? 1 : -1) * (2.7 + s.rng.range(-0.3, 0.4)), s.rng.range(-0.6, 0.6), s.y(2.7, 0) + 0.1, 0.6, 0.36, 0.5);
    s.bar([-0.12, 5.45, 0], [-0.12, 4.75, 0], 0.015, C('#cfc4a4'), 4); s.lathe(-0.12, 0, 4.4, [[0, 0.17], [0.05, 0.16], [0.25, 0.1], [0.36, 0.03]], C('#b08d3c'), 9); // a ship's bell
  },
  crannog(s) {
    const w = (s.n.water ?? s.base) - s.base + 0.75, R = 4.1, rail = C('#6e5c44');
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; s.b.tube([[Math.cos(a) * R, w - 3.4, Math.sin(a) * R, 0.13], [Math.cos(a) * R * 1.01, w + (i % 3 ? 0.1 : 0.9), Math.sin(a) * R * 1.01, 0.11], [Math.cos(a) * R, w + (i % 3 ? 0.12 : 0.93), Math.sin(a) * R, 0.01]], 6, s.tone(rail)); }
    s.lathe(0, 0, w - 0.22, [[0, R + 0.1], [0.2, R + 0.14], [0.22, 0.05]], (i, k) => s.tone(WOOD[k % 3], 0.9, 1.2), 26);
    s.lathe(0, -0.3, w, [[0, 2.5], [1.5, 2.45], [1.55, 2.2]], (i, k) => s.tone(C(k % 2 ? '#8a7654' : '#77654a'), 0.88, 1.1), 24); // wattle
    s.lathe(0, -0.3, w, [[1.2, 3.25], [1.36, 3.2], [2.6, 2.1], [3.8, 1.0], [4.6, 0.3], [4.85, 0.04]], (i, k) => s.tone(C('#a08c5c'), 0.8 + (k % 3) * 0.06, 1.08), 22, 0.05);
    s.box(0, 2.16, w, 0.95, 1.5, 0.14, DARK); s.box(0.72, 2.14, w, 0.5, 1.45, 0.08, WOOD[1], -0.5);
    // the causeway, broken off where the shore is no longer reached
    for (let v = R; v < 15; v += 0.36) { if (s.y(0, v) > w - 0.05) break; s.box(s.rng.range(-0.05, 0.05), v, w - 0.1, 1.5, 0.08, 0.32, s.tone(s.rng.pick(WOOD), 0.95, 1.25)); if (Math.round((v - R) / 0.36) % 5 === 0) for (const u of [-0.75, 0.75]) s.b.tube([[u, w - 3, v, 0.09], [u, w + 0.35, v, 0.08], [u, w + 0.38, v, 0.01]], 6, rail); }
    s.b.tube([[3.2, w + 0.2, 1.9, 0.1], [3.1, w + 0.32, 0.2, 0.32], [2.9, w + 0.22, -1.5, 0.1]], 8, C('#5d4a34')); // a log boat, hauled out
  },
  bothy(s) {
    const W = C('#7d6a4c'), roof = C('#5d5230');
    for (let k = 0; k < 7; k++) for (const v of [-1.35, 1.35]) { if (v > 0 && k < 6) { s.bar([-2.1, 0.15 + k * 0.29, v], [-0.5, 0.15 + k * 0.29, v], 0.15, s.tone(W), 7); s.bar([0.5, 0.15 + k * 0.29, v], [2.1, 0.15 + k * 0.29, v], 0.15, s.tone(W), 7); } else s.bar([-2.1, 0.15 + k * 0.29, v], [2.1, 0.15 + k * 0.29, v], 0.15, s.tone(W), 7); }
    for (let k = 0; k < 11; k++) for (const u of [-1.95, 1.95]) { const h = 0.3 + k * 0.29, half = k < 7 ? 1.5 : 1.5 * (1 - (k - 6.4) / 4.8); s.bar([u, h, -half], [u, h, half], 0.15, s.tone(W), 7); }
    for (const q of [-1, 1]) for (let i = 0; i < 12; i++) { const u = -2.45 + i * 0.42, f = [[u, 1.85, q * 1.85], [u + 0.46, 1.85, q * 1.85], [u + 0.46, 3.55, 0], [u, 3.55, 0]]; s.b.face(...(q > 0 ? f : f.reverse()), s.tone(roof, 0.75, 1.2)); }
    s.b.tube([[-2.5, 3.56, 0, 0.13], [2.6, 3.56, 0, 0.13]], 6, C('#4c4430')); s.box(0, 0, 0, 3.7, 1.8, 2.5, DARK); s.box(0, 1.28, 0, 0.92, 1.8, 0.1, C('#4f7a5a')); s.box(1.3, 1.46, 1.0, 0.42, 0.4, 0.1, C('#d89a4c'), 0, 0, 1.2);
    s.corbel(2.45, -0.3, [[0.2, 0.42], [0.5, 0.42], [0.8, 0.4], [1.1, 0.4], [1.4, 0.38], [1.7, 0.36], [2.0, 0.36], [2.3, 0.34], [2.6, 0.34], [2.9, 0.32], [3.2, 0.32], [3.5, 0.3], [3.8, 0.3], [4.1, 0.3]], 0.36);
    for (const u of [3.2, 4.2]) { s.bar([u, 0, 1.5], [u, 0.95, 2.2], 0.045, WOOD[1]); s.bar([u, 0, 2.3], [u, 0.95, 1.6], 0.045, WOOD[1]); } s.bar([2.8, 0.74, 1.9], [4.7, 0.76, 1.92], 0.14, C('#8a6a44'), 8);
    for (let i = 0; i < 12; i++) s.box(3.0 + s.rng() * 1.8, 2.7 + s.rng() * 1.0, s.y(3.8, 3), 0.42, 0.14, 0.15, s.tone(C('#c79c60')), s.rng() * 3);
    s.glow(1.3, 1.2, 1.5, 0.9);
  },
  shelter(s) {
    for (const [u, v, h] of [[-3, -1.3, 1.7], [0, -1.3, 1.7], [3, -1.3, 1.7], [-3, 1.0, 2.5], [3, 1.0, 2.5]]) s.pole(u, v, h, 0.09);
    for (let k = 0; k < 6; k++) s.box(0, -1.32, 0.05 + k * 0.28, 6.2, 0.26, 0.07, s.tone(s.rng.pick(WOOD))); for (const u of [-3.05, 3.05]) for (let k = 0; k < 6; k++) s.box(u, -0.2 - k * 0.04, 0.05 + k * 0.28, 0.07, 0.26, 2.2, s.tone(s.rng.pick(WOOD)));
    for (let i = 0; i < 17; i++) { const u = -3.4 + i * 0.4; s.b.face([u, 2.62, 1.35], [u + 0.42, 2.62, 1.35], [u + 0.42, 1.74, -1.6], [u, 1.74, -1.6], s.tone(C('#7a7248'), 0.8, 1.15)); s.b.face([u, 1.68, -1.6], [u + 0.42, 1.68, -1.6], [u + 0.42, 2.56, 1.35], [u, 2.56, 1.35], s.tone(WOOD[2])); }
    s.box(0, 1.34, 2.5, 6.9, 0.14, 0.1, WOOD[2]); s.box(0, -0.6, -0.1, 5.8, 0.24, 1.3, s.tone(HAY));
    for (let i = 0; i < 10; i++) { const u = -2.3 + i * 0.5; s.bar([u, 0.7, -0.9], [u + 0.1, 1.35, -0.45], 0.025, WOOD[1], 4); } s.box(0, -0.86, 0.72, 4.8, 0.45, 0.36, HAY, 0, 0.3);
    s.stone(4.0, 2.2, s.y(4, 2.2) + 0.15, 0.7, 0.5, 0.6, 0.4, 1.3); s.box(4.0, 2.2, s.y(4, 2.2) + 0.36, 0.3, 0.24, 0.24, C('#f0e6e0'));
  },
  sledge(s) {
    for (const v of [-0.55, 0.55]) s.b.tube([[-1.5, 0.12, v, 0.06], [1.2, 0.1, v, 0.06], [1.7, 0.3, v, 0.055], [1.85, 0.62, v, 0.05]], 6, WOOD[2]);
    for (let u = -1.4; u < 1.3; u += 0.36) s.box(u, 0, 0.3, 0.3, 0.06, 1.4, s.tone(s.rng.pick(WOOD))); for (const u of [-1.1, 0, 1.0]) for (const v of [-0.55, 0.55]) s.box(u, v, 0.1, 0.09, 0.24, 0.09, WOOD[2]);
    s.box(-0.45, 0.02, 0.36, 1.5, 0.6, 1.1, s.tone(HAY), 0.04); s.box(-0.4, -0.05, 0.96, 1.3, 0.45, 0.95, s.tone(HAY), -0.06); s.lathe(-0.35, 0, 1.3, [[0.1, 0.6], [0.3, 0.45], [0.42, 0.1]], WHITE, 9, 0.4);
    s.bar([1.85, 0.6, -0.5], [2.9, 0.12, -0.15], 0.02, C('#b8a67c'), 4); s.bar([1.85, 0.6, 0.5], [2.9, 0.12, -0.15], 0.02, C('#b8a67c'), 4); s.bar([-1.7, 0, 0.9], [-1.3, 1.6, 0.5], 0.03, WOOD[1]);
  },
  cart(s) {
    s.box(0, 0, 0.72, 2.3, 0.1, 1.2, WOOD[1]);
    for (const v of [-0.6, 0.6]) { s.box(0, v, 0.8, 2.3, 0.42, 0.07, C('#2f5f86')); s.b.tube(Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * TAU; return [Math.cos(a) * 0.68 - 0.1, 0.68 + Math.sin(a) * 0.68, v * 1.3, 0.05]; }), 5, C('#a8402c')); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; s.bar([-0.1, 0.68, v * 1.3], [Math.cos(a) * 0.66 - 0.1, 0.68 + Math.sin(a) * 0.66, v * 1.3], 0.028, C('#a8402c'), 4); } s.bar([1.1, 0.74, v * 0.7], [3.0, 0.12, v * 0.6], 0.045, WOOD[2]); }
    s.box(-1.15, 0, 0.8, 0.07, 0.42, 1.2, C('#2f5f86')); s.bar([-0.1, 0.68, -0.85], [-0.1, 0.68, 0.85], 0.05, WOOD[2]);
    const load = s.n.load === 'apples' ? C('#c23a24') : s.n.load === 'turf' ? C('#4a3322') : HAY;
    for (let i = 0; i < 42; i++) { const u = s.rng.range(-0.95, 0.95), v = s.rng.range(-0.45, 0.45), r = s.n.load === 'apples' ? 0.12 : 0.2; s.lathe(u, v, 1.0 + (0.35 - Math.abs(u) * 0.2 - Math.abs(v) * 0.4) * s.rng(), [[0, r * 0.4], [r, r], [r * 2, r * 0.3]], s.tone(load, 0.75, 1.25), 6); }
  },
  chapel(s) {
    const w = 2.6, l = 3.6, H = 2.5, gable = (t) => H + 2.4 * (1 - Math.abs(t * 2 - 1)), worn = (p) => (t) => H + (noise2(t * 5 + p, p) - 0.6) * 2.2;
    s.masonry(l, -w, l, w, gable, GREY, 0.6, [[0.4, 0.6, 1.2, 3.3]]);
    s.masonry(-l, -w, -l, w, (t) => gable(t) * (t < 0.35 ? 0.72 : 0.98), GREY, 0.6, [[0.34, 0.66, -1, 2.1]]);
    s.masonry(-l, -w, l, -w, worn(2), GREY, 0.6, [[0.6, 0.7, 1.1, 2]]); s.masonry(-l, w, l, w, worn(8), GREY, 0.6, [[0.55, 0.64, 1.1, 2]]);
    // high cross
    const u = -7.2, v = 0.4, y = s.y(u, v), c = C('#a5a294');
    s.box(u, v, y - 0.2, 1.3, 0.5, 1.0, c); s.box(u, v, y + 0.3, 0.42, 2.9, 0.36, s.tone(c)); s.box(u, v, y + 2.15, 0.34, 0.42, 1.55, s.tone(c));
    s.b.tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * TAU; return [u, y + 2.36 + Math.cos(a) * 0.55, v + Math.sin(a) * 0.55, 0.1]; }), 6, c);
    for (const [a, b2, h, t] of [[-6.4, -3.4, 0.9, 0.1], [-5.2, -4.1, 0.7, -0.14], [-3.7, -4.7, 0.85, 0.05], [-1.6, -4.9, 0.6, -0.1], [-5.8, 4.2, 0.8, 0.12]]) { s.box(a, b2, s.y(a, b2) - 0.2, 0.55, h + 0.2, 0.14, s.tone(c, 0.75, 1), 1.2 + t, t); }
  },
  boatyard(s) {
    for (const u of [-1.6, 0.3, 2.2]) s.pole(u, -1.4, 2.0, 0.06);
    s.bar([-1.7, 1.95, -1.4], [2.3, 1.95, -1.4], 0.045, WOOD[1]);
    const net = []; for (let i = 0; i < 9; i++) net.push([-1.45 + i * 0.44, 1.92 - (i % 2) * 0.05, -1.38, 0.46, 1.25 + 0.25 * Math.sin(i), i % 2 ? '#3f7f78' : '#4f8f84']);
    flags(s, net);
    for (const [u, v, y] of [[-2.4, 0.8, 0], [-1.6, 1.1, 0], [-2.0, 0.9, 0.52]]) { // lobster pots
      const g = s.y(u, v) + y; s.box(u, v, g, 0.74, 0.07, 0.54, WOOD[1]);
      for (const q of [-0.34, 0, 0.34]) s.b.tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [u + q, g + 0.05 + Math.sin(a) * 0.44, v + Math.cos(a) * 0.26, 0.025]; }), 4, C('#c4a878'));
      for (const a of [0.5, 1.05, 1.57, 2.1, 2.64]) s.bar([u - 0.36, g + 0.05 + Math.sin(a) * 0.44, v + Math.cos(a) * 0.26], [u + 0.36, g + 0.05 + Math.sin(a) * 0.44, v + Math.cos(a) * 0.26], 0.015, C('#c4a878'), 4);
    }
    [['#e0522c', 0.8, 0.9], ['#f0c23a', 1.3, 1.3], ['#f2efe4', 0.5, 1.5], ['#e0522c', 2.4, 0.4]].forEach(([c, u, v]) => s.lathe(u, v, s.y(u, v), [[0, 0.05], [0.09, 0.19], [0.24, 0.21], [0.38, 0.05]], C(c), 9));
    for (let i = 0; i < 4; i++) s.b.tube(Array.from({ length: 17 }, (_, k) => { const a = (k / 16) * TAU; return [0.2 + Math.cos(a) * (0.42 - i * 0.05), s.y(0.2, 0.3) + 0.05 + i * 0.06, 0.2 + Math.sin(a) * (0.42 - i * 0.05), 0.035]; }), 4, C('#cdb98a'));
  },
  washing(s) {
    s.pole(-3, 0, 2.15, 0.06); s.pole(3, 0, 2.15, 0.06);
    s.bar([-3, 2.08, 0], [0, 1.88, 0], 0.012, WHITE, 3); s.bar([0, 1.88, 0], [3, 2.08, 0], 0.012, WHITE, 3);
    s.bar([0.5, 0, 0.25], [0.35, 1.9, 0], 0.03, WOOD[1]);
    flags(s, [[-2.3, 2.0, 0, 0.9, 1.15, '#f6f2e8'], [-1.25, 1.94, 0, 0.7, 0.62, '#c8504a'], [-0.45, 1.9, 0, 0.5, 0.9, '#4a78a8'], [0.75, 1.92, 0, 1.0, 1.2, '#f6f2e8'], [1.65, 1.97, 0, 0.42, 0.5, '#e2b84a'], [2.3, 2.02, 0, 0.6, 0.72, '#8ab0c4']]);
    s.lathe(-1.7, 1.0, s.y(-1.7, 1), [[0, 0.25], [0.3, 0.34], [0.31, 0.28], [0.12, 0.1]], C('#b89058'), 10);
  },
  garden(s) {
    s.wall([[0.4, 3], [-4.4, 3], [-4.4, -3], [4.4, -3], [4.4, 3], [1.9, 3]], { ...WALLS.round, h: 0.6, w: 0.5, step: 0.42 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const u = -3.3 + i * 0.86, v = -1.6 + r * 1.05, q = s.rng.range(0.2, 0.3); s.lathe(u, v, s.y(u, v), [[0, q * 0.6], [q * 0.5, q * 1.15], [q * 1.0, q * 0.8], [q * 1.25, q * 0.1]], C(['#5f9a4a', '#8a4a78', '#7ab04c', '#4f8a5a'][r]), 7, 0.5); }
    for (let i = 0; i < 4; i++) { const u = -1 + i * 1.15; for (const o of [-0.3, 0.3]) s.bar([u + o, 0, -2.5], [u, 1.9, -2.45], 0.022, WOOD[1], 4); s.lathe(u, -2.45, 0.1, [[0, 0.24], [1.0, 0.3], [1.7, 0.12]], C('#4f8a34'), 7, 0.7); }
  },
  wreck(s) {
    const c = C('#5a4c3e');
    s.b.tube([[-5.6, 0.9, 0, 0.16], [-4.8, 0.1, 0, 0.18], [0, -0.05, 0, 0.2], [4.2, 0.1, 0, 0.18], [5.2, 1.7, 0, 0.14], [5.5, 2.6, 0, 0.1]], 7, c);
    for (let i = 0; i < 9; i++) { const u = -4 + i * 1.02, w = 1.9 * Math.sin(Math.PI * (0.16 + i * 0.085)) ** 0.7; for (const q of [-1, 1]) { const h = 1.7 * (0.45 + 0.55 * noise2(i * 1.9, q + 3)); s.b.tube([[u, 0, 0, 0.1], [u, 0.12, q * w * 0.62, 0.1], [u + 0.05, 0.3 + h * 0.4, q * w * 0.98, 0.09], [u + 0.08, 0.2 + h, q * w * 1.02, 0.05]], 6, s.tone(c, 0.8, 1.25)); } }
    for (const [q, y] of [[1, 0.35], [1, 0.62], [-1, 0.4]]) s.bar([-3.6, y, q * 1.72], [2.2, y + 0.06, q * 1.9], 0.055, s.tone(c, 1, 1.3));
    s.bar([-1.6, 0.1, 3.4], [1.9, 0.16, 4.1], 0.1, c);
  },
  campfire(s) {
    s.b.tube([[-3.1, 0.24, 0.0, 0.24], [-2.2, 0.26, 0.5, 0.26], [-1.4, 0.24, 1.1, 0.2]], 8, C('#a89880')); s.b.tube([[0.4, 0.22, 2.3, 0.2], [2.5, 0.24, 1.6, 0.23]], 8, C('#a0907a'));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.bar([Math.cos(a) * 0.45, 0.02, Math.sin(a) * 0.45], [Math.cos(a) * 0.05, 0.5, Math.sin(a) * 0.05], 0.05, C('#4a3a2c')); }
    for (let i = 0; i < 7; i++) { const a = i * 0.9; s.lathe(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.08, [[0, 0.12], [0.16, 0.1], [0.45 + (i % 3) * 0.12, 0.01]], C(i % 2 ? '#ff9a2c' : '#ffcf4a'), 5, 0, 1.6); }
    s.bar([-0.8, 0, -0.5], [0, 1.25, 0], 0.03, WOOD[2]); s.bar([0.8, 0, -0.5], [0, 1.25, 0], 0.03, WOOD[2]); s.bar([0, 0, 0.9], [0, 1.25, 0], 0.03, WOOD[2]);
    s.lathe(0, 0, 0.62, [[0, 0.12], [0.1, 0.2], [0.26, 0.19], [0.27, 0.05]], DARK, 9); s.bar([0, 0.86, 0], [0, 1.22, 0], 0.012, DARK, 3);
  },
  stooks(s) {
    for (const [u, v] of s.n.solid) { const y = s.y(u, v); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + u, x = u + Math.cos(a) * 0.34, z = v + Math.sin(a) * 0.34, col = s.tone(STRAW, 0.8, 1.1);
      s.b.tube([[x + Math.cos(a) * 0.22, y, z + Math.sin(a) * 0.22, 0.2], [x, y + 0.62, z, 0.13], [u + Math.cos(a) * 0.13, y + 0.98, v + Math.sin(a) * 0.13, 0.2], [u + Math.cos(a) * 0.2, y + 1.3, v + Math.sin(a) * 0.2, 0.05]], 6, (t) => col.map((q) => q * (0.78 + 0.45 * t))); } }
  },
  roundtower(s) {
    const H = 13.5, R0 = 2.25, R1 = 1.6, n = 32;
    for (let k = 0; k < n; k++) { const y = -0.3 + (k / n) * H, r = lerp(R0, R1, k / n), m = 18; for (let i = 0; i < m; i++) { const a0 = ((i + (k % 2) * 0.5) / m) * TAU, a1 = ((i + 0.97 + (k % 2) * 0.5) / m) * TAU, mid = (a0 + a1) / 2, h = H / n - 0.015;
      const door = Math.abs(mid - Math.PI / 2) < 0.24 && y > 2.0 && y < 3.7, win = k > 27 && k < 31 && i % 4 === 1; const c = door || win ? DARK : s.tone(s.rng.pick(GREY), 0.85, 1.2), q = door || win ? r - 0.12 : r + s.rng.range(-0.02, 0.05);
      const P = (a, yy) => [Math.cos(a) * q, yy, Math.sin(a) * q], o = s.b, N = (a) => [Math.cos(a), 0, Math.sin(a)]; o.quad(o.vert(P(a1, y), N(a1), c), o.vert(P(a0, y), N(a0), c), o.vert(P(a0, y + h), N(a0), c), o.vert(P(a1, y + h), N(a1), c)); } }
    s.lathe(0, 0, 0, [[-0.4, R0 - 0.17], [H - 0.1, R1 - 0.17]], MORTAR, 24); // a solid core, so that nothing shines through the joints
    s.lathe(0, 0, H - 0.35, [[0, R1 + 0.02], [0.02, R1 + 0.18], [0.16, R1 + 0.16], [1.2, 0.95], [2.3, 0.35], [2.9, 0.02]], (i, k) => s.tone(C('#6f716b'), 0.85, 1.12), 18);
    s.bar([0.35, 0, 3.2], [0.3, 2.3, 2.1], 0.04, WOOD[1]); s.bar([-0.2, 0, 3.2], [-0.25, 2.3, 2.1], 0.04, WOOD[1]); for (let k = 1; k < 7; k++) s.bar([-0.21, k * 0.33, 3.2 - k * 0.158], [0.34, k * 0.33, 3.2 - k * 0.158], 0.025, WOOD[1], 4);
  },
  limekiln(s) {
    s.masonry(-3.2, 1.1, 3.2, 1.1, (t) => 3.0 - Math.abs(t - 0.5) * 1.2, GREY, 0.7, [[0.36, 0.64, -1, 1.5], [0.41, 0.59, 1.3, 1.95]]);
    s.masonry(-3.2, 1.1, -3.0, -2.6, (t) => 2.4 - t * 1.6, GREY, 0.6); s.masonry(3.2, 1.1, 3.0, -2.6, (t) => 2.4 - t * 1.6, GREY, 0.6);
    s.box(0, 0.5, -0.4, 3.0, 2.3, 0.6, DARK);
    s.lathe(0, -2.2, 0, [[-0.4, 3.0], [1.4, 2.7], [2.5, 1.8], [2.65, 1.1], [2.3, 0.9]], C('#6d8a34'), 14, 0.2);
  },
  haycocks(s) {
    s.n.solid.forEach(([u, v, r], j) => s.lathe(u, v, s.y(u, v), [[-0.1, r * 1.12], [0.4, r * 1.18], [1.0, r * 0.92], [1.5, r * 0.5], [1.85, 0.05]], (i, k) => s.tone(C(j % 2 ? '#a8a050' : '#b8a454'), 0.75 + (k % 3) * 0.1, 1.1), 13, 0.3));
    s.box(6.6, 3.2, s.y(6.6, 3.2) + 0.03, 1.7, 0.06, 0.07, WOOD[1], 0.5); s.bar([5.6, 0.05, 3.7], [6.6, 0.1, 3.2], 0.03, WOOD[1]); for (let k = 0; k < 9; k++) s.box(5.95 + k * 0.17 * 0.88, 3.52 - k * 0.09, s.y(6.6, 3.2) + 0.02, 0.03, 0.14, 0.03, WOOD[0]);
  },
  hencoop(s) {
    s.box(0, 0, 0.35, 1.7, 0.85, 1.15, C('#8a3b2c')); for (const [u, v] of [[-0.7, -0.45], [0.7, -0.45], [-0.7, 0.45], [0.7, 0.45]]) s.pole(u, v, 0.4, 0.05);
    for (const q of [-1, 1]) { const f = [[-1.0, 1.15, q * 0.78], [1.0, 1.15, q * 0.78], [1.0, 1.72, 0], [-1.0, 1.72, 0]]; s.b.face(...(q > 0 ? f : f.reverse()), C('#5d6a58')); }
    for (const u of [-0.85, 0.85]) s.b.tri(...[[u, 1.18, -0.57], [u, 1.18, 0.57], [u, 1.68, 0]].map((p) => s.b.vert(p, [Math.sign(u), 0, 0], C('#8a3b2c'))));
    s.box(0.3, 0.58, 0.45, 0.4, 0.5, 0.04, DARK); s.box(0.3, 1.0, 0.18, 0.36, 0.05, 1.05, WOOD[1], 0, 0.42);
    const hen = (u, v, a, c, peck) => { const y = s.y(u, v), f = [Math.cos(a), Math.sin(a)]; s.lathe(u, v, y, [[0.12, 0.05], [0.2, 0.17], [0.34, 0.17], [0.44, 0.06]], C(c), 8); const h = peck ? 0.14 : 0.52; s.b.tube([[u + f[0] * 0.08, y + 0.32, v + f[1] * 0.08, 0.09], [u + f[0] * 0.2, y + h, v + f[1] * 0.2, 0.065], [u + f[0] * 0.24, y + h + 0.05, v + f[1] * 0.24, 0.03]], 6, C(c)); s.box(u + f[0] * 0.2, v + f[1] * 0.2, y + h + 0.05, 0.06, 0.08, 0.06, C('#d02c1c'));
      s.b.tube([[u - f[0] * 0.1, y + 0.32, v - f[1] * 0.1, 0.09], [u - f[0] * 0.28, y + 0.52, v - f[1] * 0.28, 0.03]], 5, C(c).map((q) => q * 0.6)); };
    hen(1.6, 1.5, 0.4, '#a8542a', 1); hen(-0.8, 2.0, 2.6, '#efe9da', 0); hen(0.9, 2.7, 4.4, '#7a3a20', 1); hen(-1.9, 1.2, 1.2, '#c88a3c', 1); hen(2.3, 2.6, 5.4, '#efe9da', 0);
  },
  potatoes(s) {
    for (let r = 0; r < 5; r++) for (let i = 0; i < 13; i++) { const u = -5.6 + i * 0.93 + s.rng.range(-0.1, 0.1), v = -3 + r * 1.5, q = s.rng.range(0.24, 0.38); s.lathe(u, v, s.y(u, v), [[0, q * 0.8], [q * 0.6, q * 1.2], [q * 1.2, q * 0.7], [q * 1.5, 0.03]], C(i % 3 ? '#4f7a34' : '#6a8f3c'), 6, 0.9); }
    s.bar([5.6, 0, 3.4], [6.1, 1.2, 3.2], 0.03, WOOD[1]); s.lathe(6.5, 2.2, s.y(6.5, 2.2), [[0, 0.24], [0.34, 0.34], [0.35, 0.05]], C('#9c7a48'), 9);
  },
  church(s) {
    const w = 2.3, H = 3.0, roof = C('#55585c');
    s.masonry(-3.4, w, 4.8, w, () => H, GREY, 0.5, [[0.2, 0.28, 1.1, 2.5], [0.48, 0.56, 1.1, 2.5], [0.76, 0.84, 1.1, 2.5]]); s.masonry(-3.4, -w, 4.8, -w, () => H, GREY, 0.5, [[0.2, 0.28, 1.1, 2.5], [0.48, 0.56, 1.1, 2.5], [0.76, 0.84, 1.1, 2.5]]);
    s.masonry(4.8, -w, 4.8, w, (t) => H + 2.6 * (1 - Math.abs(t * 2 - 1)), GREY, 0.5, [[0.4, 0.6, 1.4, 3.6]]);
    for (const u of [-1.4, 0.86, 3.15]) for (const q of [-1, 1]) s.box(u, q * w, 1.1, 0.56, 1.5, 0.3, C('#e8b860'), 0, 0, 1.5);
    s.box(4.82, 0, 1.4, 0.3, 2.3, 0.85, C('#e89a50'), 0, 0, 1.5); s.box(0.7, 0, -0.5, 7.9, H + 0.4, 4.2, DARK);
    for (const q of [-1, 1]) { const f = [[-3.5, H - 0.2, q * (w + 0.5)], [5.2, H - 0.2, q * (w + 0.5)], [5.2, H + 2.8, 0], [-3.5, H + 2.8, 0]]; s.b.face(...(q > 0 ? f : f.reverse()), roof); }
    // tower with a small spire
    const t = 1.35, T = (h) => () => h; for (const q of [-1, 1]) { s.masonry(-5.2 - t, q * t, -5.2 + t, q * t, T(6.6), GREY, 0.5, [[0.38, 0.62, 4.6, 5.8]]); s.masonry(-5.2 + q * t, -t, -5.2 + q * t, t, T(6.6), GREY, 0.5, q < 0 ? [[0.32, 0.68, -1, 2.2], [0.38, 0.62, 4.6, 5.8]] : [[0.38, 0.62, 4.6, 5.8]]); }
    s.box(-5.2, 0, -0.5, 2.4, 6.6, 2.4, DARK); s.box(-5.2 - t, 0, 0, 0.12, 2.15, 0.95, C('#7a2f22')); s.box(-5.2 - t - 0.05, 0, 2.5, 0.2, 0.3, 0.3, C('#c88a3c'), 0, 0, 1.3); s.glow(-6.7, 2.6, 0, 1.2);
    s.lathe(-5.2, 0, 6.55, [[0, 2.15], [0.1, 2.1], [3.6, 0.06]], roof, 4); s.box(-5.2, 0, 10.0, 0.07, 1.0, 0.07, DARK); s.box(-5.2, 0, 10.55, 0.07, 0.07, 0.6, DARK);
  },
  snowman(s) {
    const S = C('#eef2f6'); for (const [y, r] of [[0.5, 0.62], [1.32, 0.44], [1.94, 0.3]]) s.lathe(0, 0, y, Array.from({ length: 8 }, (_, i) => { const a = (i / 7 - 0.5) * Math.PI; return [Math.sin(a) * r, Math.max(0.01, Math.cos(a) * r)]; }), S, 12, 0.08);
    s.b.tube([[0, 1.96, 0.28, 0.05], [0.04, 1.93, 0.62, 0.01]], 6, C('#e8762c')); for (const u of [-0.1, 0.1]) s.box(u, 0.27, 2.04, 0.06, 0.06, 0.06, DARK); for (const y of [1.15, 1.35, 1.52]) s.box(0, 0.43, y, 0.07, 0.07, 0.07, DARK);
    s.lathe(0, 0, 2.14, [[0, 0.4], [0.04, 0.4], [0.05, 0.25], [0.36, 0.23], [0.37, 0.01]], C('#2f2c30'), 10); s.lathe(0, 0, 1.64, [[0, 0.34], [0.07, 0.38], [0.15, 0.32]], C('#c0342a'), 12); s.box(0.26, 0.26, 1.2, 0.14, 0.5, 0.06, C('#c0342a'));
    s.bar([-0.4, 1.4, 0], [-1.15, 1.95, 0.1], 0.025, WOOD[2]); s.bar([0.4, 1.4, 0], [1.1, 1.75, 0.2], 0.025, WOOD[2]);
    for (const v of [0.35, 0.85]) { s.bar([1.3, 0.1, v], [2.7, 0.1, v], 0.035, C('#a03a2a')); s.bar([2.7, 0.1, v], [2.95, 0.36, v], 0.035, C('#a03a2a')); } for (let k = 0; k < 4; k++) s.box(1.95, 0.42 + k * 0.12, 0.3, 1.35, 0.04, 0.1, WOOD[1]);
  },
  lighttree(s) {
    const g = C('#2f5f38'); s.b.tube([[0, -0.2, 0, 0.16], [0, 1, 0, 0.13]], 7, WOOD[2]);
    for (let i = 0; i < 6; i++) { const y = 0.7 + i * 0.75, r = 1.75 - i * 0.27; s.lathe(0, 0, y, [[0, r], [0.12, r * 0.92], [1.05, r * 0.18]], (a, k) => s.tone(g, 0.7 + (k % 2) * 0.35, 1.1), 15, 0.35); }
    for (let i = 0; i < 46; i++) { const t = i / 46, y = 0.9 + t * 4.3, r = lerp(1.8, 0.3, t), a = i * 2.4; s.lathe(Math.cos(a) * r, Math.sin(a) * r, y, [[-0.1, 0.01], [0, 0.11], [0.1, 0.01]], C('#e8a040'), 5, 0, 1.3); }
    s.glow(0, 2.4, 0, 2.1);
    s.lathe(0, 0, 5.4, [[0, 0.02], [0.22, 0.24], [0.44, 0.02]], C('#e8a840'), 5, 0, 1.5);
  },
  hayrack(s) {
    for (const u of [-1.3, 1.3]) for (const q of [-1, 1]) s.bar([u, 0, q * 0.55], [u, 1.5, -q * 0.42], 0.05, WOOD[0]);
    for (const q of [-1, 1]) for (let i = 0; i < 11; i++) s.bar([-1.25 + i * 0.25, 0.72, q * 0.06], [-1.25 + i * 0.25, 1.45, q * 0.44], 0.022, WOOD[1], 4);
    s.b.tube([[-1.35, 1.2, 0, 0.3], [-0.5, 1.32, 0, 0.42], [0.5, 1.28, 0, 0.42], [1.35, 1.2, 0, 0.28]], 8, (t) => HAY.map((v) => v * (0.9 + 0.2 * Math.sin(t * 20))));
    for (let i = 0; i < 60; i++) { const a = s.rng() * TAU, r = s.rng() * 2.6; s.box(Math.cos(a) * r, Math.sin(a) * r * 0.8, s.y(Math.cos(a) * r, Math.sin(a) * r * 0.8) + 0.02, 0.34, 0.03, 0.05, s.tone(HAY, 0.8, 1.2), s.rng() * 3); }
  },
  byre(s) { // open stone shelter with a sod roof and straw inside
    s.masonry(-3.6, -1.8, 3.6, -1.8, () => 2.2, GREY, 0.6); s.masonry(-3.6, -1.8, -3.6, 1.6, (t) => 2.2 + t * 0.7, GREY, 0.6); s.masonry(3.6, -1.8, 3.6, 1.6, (t) => 2.2 + t * 0.7, GREY, 0.6);
    for (const u of [-3.3, -1.1, 1.1, 3.3]) s.pole(u, 1.55, 2.75, 0.09);
    s.b.face([-4.1, 2.95, 2.1], [4.1, 2.95, 2.1], [4.1, 2.2, -2.3], [-4.1, 2.2, -2.3], C('#7a7248')); s.box(0, 2.12, 2.72, 8.2, 0.22, 0.12, WOOD[2]);
    s.box(0, -0.1, -0.1, 6.6, 0.2, 3, s.tone(HAY, 0.9, 1)); s.box(-2.4, -0.9, 0.1, 1.3, 0.75, 0.9, HAY, 0.1); s.box(-2.2, -0.9, 0.85, 1.2, 0.6, 0.8, HAY.map((v) => v * 0.9), -0.15);
    s.box(1.1, 1.62, 2.1, 0.2, 0.32, 0.2, C('#c88a3c'), 0, 0, 1.3); s.glow(1.1, 2.2, 2.0, 1.1);
  },
  pond(s) { // clear ice with old cracks in it
    const b = new Builder({ aGlow: 1 }), y = Math.min(...[[-4, 0], [4, 0], [0, 3], [0, -3], [0, 0]].map((p) => s.y(...p))) + 0.16, n = 26, rows = [0, 0.55, 0.88, 1].map((q) => Array.from({ length: n + 1 }, (_, i) => {
      const a = ((i % n) / n) * TAU, r = 1 + (noise2(Math.cos(a) * 1.4 + 5, Math.sin(a) * 1.4 + 5) - 0.5) * 0.7, k = noise2(i * 0.9, q * 6);
      return b.vert([Math.cos(a) * 5.6 * r * q, y, Math.sin(a) * 3.9 * r * q], [0, 1, 0], C(q === 1 ? '#dfe8ee' : k > 0.6 ? '#a4c2d2' : '#7fa6bc'));
    }));
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) b.quad(rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]);
    for (const [x, z, a, l] of [[-2, 0.4, 0.3, 3.4], [0.6, 1.0, -0.9, 1.8], [1.4, -0.6, 0.7, 2.2], [-0.8, -0.9, 1.9, 1.5]]) { const c = Math.cos(a), d = Math.sin(a), w = 0.035; b.face([x - d * w, y + 0.015, z + c * w], [x + c * l, y + 0.015, z + d * l], [x + c * l * 0.98, y + 0.015, z + d * l - w], [x + d * w, y + 0.015, z - c * w], C('#e8f0f4')); }
    const m = new THREE.Mesh(b.build(), cloth());
    m.receiveShadow = true;
    s.extra.push(m);
  },
  lantern(s) { s.pole(0, 0, 1.9, 0.055, C('#3a3a3c')); s.bar([0, 1.88, 0], [0.42, 1.95, 0], 0.03, C('#3a3a3c')); s.box(0.42, 0, 1.52, 0.22, 0.32, 0.22, C('#c88a3c'), 0, 0, 1.3); s.glow(0.42, 1.68, 0, 1); s.lathe(0.42, 0, 1.84, [[0, 0.2], [0.16, 0.02]], C('#3a3a3c'), 4); },
  stile(s) { // stepping stones built through the wall
    for (const [v, y] of [[-0.85, 0.28], [-0.45, 0.6], [0, 0.92], [0.45, 0.6], [0.85, 0.28]]) s.stone(0, v, y, 1.15, 0.16, 0.5, 0, 1.2);
    for (const u of [-0.75, 0.75]) s.stone(u, 0, 0.75, 0.24, 1.6, 0.6, 0);
  },
};
Site.prototype.latheEnd = function (u, y, z, r, col) { const c = this.b.vert([u, y, z], [0, 0, 1], col), ring = Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * TAU; return this.b.vert([u + Math.cos(a) * r, y + Math.sin(a) * r, z], [0, 0, 1], col.map((v) => v * 0.8)); }); for (let i = 0; i < 7; i++) this.b.tri(c, ring[i], ring[i + 1]); };

export class Details {
  constructor(land) {
    this.group = new THREE.Group();
    this.moving = [];
    const lights = [];
    land.nooks.forEach((n, i) => {
      const s = new Site(n, land, makeRng(400 + i * 13));
      BUILD[n.kind](s);
      this.group.add(s.mesh());
      if (s.move) this.moving.push(s.move);
      lights.push(...s.lights);
    });
    if (lights.length) this.#lights(lights);
  }

  #lights(list) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(0, 4))), 4));
    g.setAttribute('aFlat', new THREE.InstancedBufferAttribute(new Float32Array(list.map((l) => l[4])), 1));
    g.instanceCount = list.length;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: G, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec4 aAt; attribute float aFlat; varying vec2 vP; varying float vK; uniform float uTime;
        void main(){ vP = position.xy; vK = mix(0.55, 0.34, aFlat)*(0.92 + 0.08*sin(uTime*5.0 + aAt.x*3.0)*sin(uTime*3.3 + aAt.z));
          vec4 mv = viewMatrix*vec4(aAt.xyz + aFlat*vec3(position.x, 0.0, position.y)*aAt.w, 1.0); mv.xy += (1.0 - aFlat)*position.xy*aAt.w; mv.z += (1.0 - aFlat)*0.4 + aFlat*0.25; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: 'varying vec2 vP; varying float vK; void main(){ float d = max(0.0, 1.0 - length(vP)); gl_FragColor = vec4(vec3(1.0, 0.60, 0.24)*d*d*vK*(0.12 + 0.88*uGrade.w), 1.0); }',
    }));
    m.frustumCulled = false;
    m.renderOrder = 6;
    this.group.add(m);
  }

  update(dt) { for (const m of this.moving) m(dt); }
}
