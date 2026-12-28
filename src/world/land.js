// Turns a level description into landscape data: heights, ground cover, water levels,
// placed objects and distance fields for movement. Pure data, so tests can run it in node.
import { clamp, lerp, smooth, makeRng, noise2, fbm, ridged, polyDist, spline, inPoly, TAU } from '../core.js';
import { SEASONS, COVERS } from '../levels/seasons.js';
import { NOOKS } from './nooks.js';

export const SIZE = 384;            // metres covered by the data grids
export const HALF = SIZE / 2;
export const NAV_CELL = 0.5;
export const NAV_N = 600;           // 300 m of movement field
export const DIRT_N = SIZE * 2;    // worn-earth map, half-metre texels
export const PAINT_N = SIZE * 2;   // colour of the ground cover
/** Hex colour to roots of its linear values, 0..1: the form in which the maps store colour. */
const root = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return Math.sqrt(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); });
const NAV_HALF = (NAV_N * NAV_CELL) / 2;
const FAR = 6;                      // distances are clamped to this
const SEA_BLOCK = 0.22;             // sheep keep their feet dry above this height

export { noise2, fbm, ridged };

/** The stones of a circle: [x, z, height, fallen, angle]. */
export function circleOf(s) {
  const rng = makeRng(Math.round(Math.abs(s.x) * 31 + Math.abs(s.z) * 7) + s.n);
  return Array.from({ length: s.n }, (_, i) => { const a = (i / s.n) * TAU + 0.3; return [s.x + Math.cos(a) * s.r, s.z + Math.sin(a) * s.r, rng.range(1.0, 1.7), s.n > 4 && i === 2, a]; });
}

export class Land {
  constructor(level) {
    this.level = level;
    this.rng = makeRng(level.seed);
    this.rivers = (level.rivers || []).map((r) => {
      const on = ([ax, az], [bx, bz]) => { const l = Math.hypot(ax - bx, az - bz), far = Math.max(Math.abs(ax), Math.abs(az)) > HALF; return far && Math.max(Math.abs(ax), Math.abs(az)) < 500 ? [[ax + ((ax - bx) / l) * 230, az + ((az - bz) / l) * 230]] : []; }; // out of the map it runs on to the horizon
      const p = r.pts, n = p.length;
      return { bank: 7, ...r, pts: spline([...on(p[0], p[1]), ...p, ...on(p[n - 1], p[n - 2])], 2.5) };
    });
    this.paths = (level.paths || []).map((p) => ({ kind: 'cart', strength: 0.8, fade: [0, 0], ...p, pts: spline(p.pts, 2.5) }));
    this.walls = (level.walls || []).map((w) => ({ kind: 'wall', ...w, pts: w.straight ? w.pts : spline(w.pts, 1.6, w.closed) }));
    this.bridges = (level.bridges || []).map((b) => ({ width: 4.2, yaw: 0, ...b }));
    this.trees = [];
    this.rocks = [];
    this.shrubs = [];
    this.houses = (level.houses || []).map((h) => ({ w: 5, d: 9, kind: 'cottage', ...h }));
    // a place has several goals; the one of the day is open, the pens of the others are shut
    this.goals = Object.fromEntries(Object.entries(level.goals || { main: level.goal }).map(([k, g]) => [k, { ...g }]));
    this.goal = this.goals[level.to] || this.goals.main;
    for (const g of Object.values(this.goals)) this.#pen(g);
    // a pond lies as low as the lowest point of its rim
    this.lakes = [...(level.lakes || []), ...(level.ponds || []).map((p) => ({ deep: 1.1, ...p, pond: 1, y: Math.min(...Array.from({ length: 24 }, (_, i) => this.base(p.x + Math.cos(i / 24 * TAU) * p.rx * 1.25, p.z + Math.sin(i / 24 * TAU) * p.rz * 1.25))) - 0.25 }))];
    this.#riverLevels();
    this.#heights();
    this.#terraces();
    this.#fitBridges();
    this.#placeBridges();
    this.#nooks();
    this.#cover();
    this.#scatter();
    this.#paint();
    this.#fields();
  }

  // ---- heights -------------------------------------------------------------

  #pen(g) {
    if (g.type !== 'pen') return;
    // rectangle with a gate in the middle of one side
    const { x, z, w, d, yaw = 0, gate = 5, side = 's' } = g;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const T = (px, pz) => [x + px * c + pz * s, z - px * s + pz * c];
    const hw = w / 2, hd = d / 2, q = gate / 2;
    const corner = { nw: [-hw, -hd], ne: [hw, -hd], se: [hw, hd], sw: [-hw, hd] };
    g.poly = [corner.nw, corner.ne, corner.se, corner.sw].map((p) => T(...p));
    const sides = { n: ['nw', 'ne', 0, -1], e: ['ne', 'se', 1, 0], s: ['se', 'sw', 0, 1], w: ['sw', 'nw', -1, 0] };
    for (const [k, [a, b, nx, nz]] of Object.entries(sides)) {
      const A = corner[a], B = corner[b];
      if (k !== side) {
        this.walls.push({ kind: g.wall || 'fence', style: g.style, pts: [T(...A), T(...B)], straight: true });
      } else {
        const L = Math.hypot(B[0] - A[0], B[1] - A[1]), t0 = 0.5 - q / L, t1 = 0.5 + q / L;
        const M0 = [lerp(A[0], B[0], t0), lerp(A[1], B[1], t0)], M1 = [lerp(A[0], B[0], t1), lerp(A[1], B[1], t1)];
        this.walls.push({ kind: g.wall || 'fence', style: g.style, pts: [T(...A), T(...M0)], straight: true });
        this.walls.push({ kind: g.wall || 'fence', style: g.style, pts: [T(...M1), T(...B)], straight: true });
        g.gateA = T(...M0);
        g.gateB = T(...M1);
        
        g.gateMid = [(g.gateA[0] + g.gateB[0]) / 2, (g.gateA[1] + g.gateB[1]) / 2];
        g.out = [nx * c + nz * s, -nx * s + nz * c];
        // hung on the outside of the wall, so that it can fold back flat against it
        const off = g.wall === 'wall' ? 0.5 : 0.16, hx = g.gateA[0] + g.out[0] * off, hz = g.gateA[1] + g.out[1] * off, l = Math.hypot(M1[0] - M0[0], M1[1] - M0[1]) - 0.15;
        const ux = (g.gateB[0] - g.gateA[0]) / (l + 0.15), uz = (g.gateB[1] - g.gateA[1]) / (l + 0.15), f = 0.05, k = Math.sqrt(1 - f * f); // open: turned back by nearly half a circle
        g.hinge = [hx, hz]; g.latch = [hx + ux * (l + 0.15), hz + uz * (l + 0.15)];
        if (g !== this.goal) this.walls.push({ kind: 'gate', pts: [g.hinge, g.latch], straight: true });
        else g.leaf = [hx, hz, hx + (-ux * k + g.out[0] * f) * l, hz + (-uz * k + g.out[1] * f) * l];
      }
    }
  }

  base(x, z) {
    return this.level.ground(x, z);
  }

  #riverLevels() {
    for (const r of this.rivers) {
      const y = [];
      let prev = Infinity;
      const [ex, ez] = r.pts[r.pts.length - 1], low = this.lakes.find((l) => l.pond && Math.hypot((ex - l.x) / l.rx, (ez - l.z) / l.rz) < 1)?.y ?? 0.02; // a brook ends in its pond
      for (const [x, z] of r.pts) {
        prev = Math.max(low, Math.min(prev, this.base(x, z) - (r.depth ?? 0.7)));
        y.push(prev);
      }
      for (let k = 0; k < 3; k++) {
        const c = y.slice();
        for (let i = 1; i < y.length - 1; i++) y[i] = (c[i - 1] + c[i] * 2 + c[i + 1]) / 4;
      }
      r.y = y;
      let mx = -Infinity, Mx = Infinity, mz = -Infinity, Mz = Infinity;
      for (const [px, pz] of r.pts) { mx = Math.max(mx, px); Mx = Math.min(Mx, px); mz = Math.max(mz, pz); Mz = Math.min(Mz, pz); }
      r.box = [Mx - 45, mx + 45, Mz - 45, mz + 45];
    }
  }

  /** Full terrain height including river beds (slow, used to fill the grid and the far mesh). `wide`: broader beds for a coarse mesh that would miss them. */
  shape(x, z, wide = 0) {
    let h = lerp(this.base(x, z), -12, smooth(480, 590, Math.max(Math.abs(x), Math.abs(z))));
    const o = this._o || (this._o = {});
    for (const r of this.rivers) {
      if (x < r.box[0] || x > r.box[1] || z < r.box[2] || z > r.box[3]) continue;
      polyDist(r.pts, x, z, o);
      const hw = this.#halfWidth(r, x, z) + wide;
      if (o.d > hw + r.bank) continue;
      const wy = lerp(r.y[o.i], r.y[Math.min(o.i + 1, r.y.length - 1)], o.t);
      const target = o.d < hw ? wy - (r.bed ?? 0.85) * (1 - (o.d / hw) ** 2) : lerp(wy + 0.05, wy + 0.5, smooth(hw, hw + (r.ford ? 1 : 2), o.d));
      if (o.d < hw) h = Math.min(h, target);
      else if (h > wy - 2.5) h = lerp(Math.min(target, Math.max(h, wy + 0.1)), h, smooth(hw + 0.8, hw + r.bank, o.d));
    }
    for (const l of this.lakes) if (l.pond) {
      const d = this.#rim(l, x, z);
      if (d < 1) h = Math.min(h, l.y - l.deep * (1 - d * d));
      else if (d < 1.9) h = Math.min(h, lerp(l.y + 1.6 * (d - 1), h, smooth(1.05, 1.7, d)));
    }
    return h;
  }

  #halfWidth(r, x, z) { return (r.width / 2) * (0.85 + 0.45 * noise2(x * 0.09 + 3, z * 0.09)); }

  /** How far out in a pond: 0 in the middle, 1 at the water's edge, which is a little uneven. */
  #rim(l, x, z) { return Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) * (1.16 - 0.34 * noise2(x * 0.16 + 5, z * 0.16)); }

  #heights() {
    const H = (this.H = new Float32Array(SIZE * SIZE));
    const W = (this.W = new Float32Array(SIZE * SIZE).fill(0)); // water surface height, 0 = sea
    const o = {};
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const x = i + 0.5 - HALF, z = j + 0.5 - HALF, k = j * SIZE + i;
      H[k] = this.shape(x, z);
    }
    for (const r of this.rivers) {
      const R = r.width / 2 + (r.ford ? 2.8 : 5);
      for (let i = 0; i < r.pts.length; i++) {
        const [px, pz] = r.pts[i];
        this.#cells(px, pz, R, (k, x, z) => {
          polyDist(r.pts, x, z, o);
          if (o.d < R) W[k] = lerp(r.y[o.i], r.y[Math.min(o.i + 1, r.y.length - 1)], o.t);
        });
      }
    }
    for (const l of this.lakes) {
      this.#cells(l.x, l.z, Math.max(l.rx, l.rz) * 1.4, (k, x, z) => {
        if (Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) < (l.pond ? 1.3 : 1)) W[k] = l.pond ? Math.max(l.y, W[k] - 9 * (W[k] < l.y)) : l.y;
      });
    }
  }

  /** Every house stands on a small terrace, so that no door opens into the hillside. */
  #terraces() {
    for (const q of this.houses) {
      const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), a = q.w / 2 + 1.6, b = q.d / 2 + 0.6;
      let y = 0, n = 0;
      for (let u = -1; u <= 1; u += 0.5) for (let v = -1; v <= 1; v += 0.5) { y += this.height(q.x + u * a * c + v * b * s, q.z - u * a * s + v * b * c); n++; }
      y /= n;
      this.#cells(q.x, q.z, q.d / 2 + 8, (k, x, z) => {
        const dx = x - q.x, dz = z - q.z, u = Math.max(0, Math.abs(dx * c - dz * s) - a), v = Math.max(0, Math.abs(dx * s + dz * c) - b), f = smooth(4.5, 0.3, Math.hypot(u, v));
        if (f > 0 && this.H[k] > this.W[k] + 0.5) this.H[k] = Math.max(this.W[k] + 0.5, lerp(this.H[k], y, f));
      });
    }
  }

  #cells(cx, cz, R, fn) {
    const i0 = Math.max(0, Math.floor(cx - R + HALF)), i1 = Math.min(SIZE - 1, Math.ceil(cx + R + HALF));
    const j0 = Math.max(0, Math.floor(cz - R + HALF)), j1 = Math.min(SIZE - 1, Math.ceil(cz + R + HALF));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * SIZE + i, i + 0.5 - HALF, j + 0.5 - HALF);
  }

  static sample(A, x, z) {
    const fx = clamp(x + HALF - 0.5, 0, SIZE - 1.001), fz = clamp(z + HALF - 0.5, 0, SIZE - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * SIZE + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + SIZE] * (1 - u) + A[k + SIZE + 1] * u) * v;
  }

  /** Bare terrain height. */
  height(x, z) { return Land.sample(this.H, x, z); }

  /** Height to stand on, including bridge decks. */
  ground(x, z) {
    let h = this.height(x, z);
    for (const b of this.bridges) {
      const dx = x - b.x, dz = z - b.z;
      const u = dx * b.c + dz * b.s, v = -dx * b.s + dz * b.c; // u along, v across
      if (Math.abs(u) < b.len / 2 && Math.abs(v) < b.width / 2) h = Math.max(h, this.deck(b, u));
    }
    return h;
  }

  deck(b, u) {
    const t = u / (b.len / 2);
    return lerp(b.y0, b.y1, t * 0.5 + 0.5) + 0.35 * (1 - t * t);
  }

  water(x, z) { return Land.sample(this.W, x, z); }

  slope(x, z) {
    const a = this.height(x + 1, z) - this.height(x - 1, z), b = this.height(x, z + 1) - this.height(x, z - 1);
    return Math.hypot(a, b) / 2;
  }

  /**
   * The level says roughly where a bridge is and which way it points. Here it gets its place: in the middle of the water,
   * long enough that all four corners stand on the bank, also where the river passes at a slant, and with the road leading straight onto it.
   */
  #fitBridges() {
    for (const b of this.bridges) {
      b.c = Math.cos(b.yaw);
      b.s = Math.sin(b.yaw);
      let lo = Infinity, hi = -Infinity;
      for (let v = -b.width / 2; v <= b.width / 2 + 0.01; v += b.width / 8) for (let u = -14; u <= 14; u += 0.1) {
        const x = b.x + b.c * u - b.s * v, z = b.z + b.s * u + b.c * v;
        if (this.height(x, z) < this.water(x, z) + 0.02) { lo = Math.min(lo, u); hi = Math.max(hi, u); }
      }
      const rest = b.stone ? 2.4 : 1.5; // how far it lies on the bank
      b.x += (b.c * (lo + hi)) / 2;
      b.z += (b.s * (lo + hi)) / 2;
      b.len = hi - lo + 2 * rest;
      for (const p of this.paths) {
        if (polyDist(p.pts, b.x, b.z).d > 5) continue;
        p.pts = p.pts.map(([x, z]) => {
          const u = (x - b.x) * b.c + (z - b.z) * b.s, v = -(x - b.x) * b.s + (z - b.z) * b.c, k = Math.abs(v) < 8 ? v * smooth(b.len / 2 + 12, b.len / 2 + 2, Math.abs(u)) : 0;
          return [x + b.s * k, z - b.c * k];
        });
      }
    }
  }

  #placeBridges() {
    for (const b of this.bridges) {
      const e = b.len / 2, wy = this.water(b.x, b.z), run = 13;
      const end = (q) => {
        const X = (u) => b.x + b.c * u * q, Z = (u) => b.z + b.s * u * q;
        const y = Math.max(this.height(X(e), Z(e)), wy + (b.stone ? 1.7 : 0.7)), far = this.height(X(e + run), Z(e + run));
        // ramp the banks so the way onto the bridge is easy to walk
        this.#cells(X(e + run / 2), Z(e + run / 2), run, (k, x, z) => {
          const u = ((x - b.x) * b.c + (z - b.z) * b.s) * q - e, v = Math.abs(-(x - b.x) * b.s + (z - b.z) * b.c);
          if (u < -1.5 || u > run) return;
          let f = smooth(b.width / 2 + 11 + 5 * noise2(x * 0.15, z * 0.15), b.width / 2 + 0.6, v) * smooth(run, run - 4, u);
          for (const r of this.rivers) { // never into the water: a stream that meets the bridge at a slant would be dammed up
            const { d } = polyDist(r.pts, x, z), hw = this.#halfWidth(r, x, z);
            f *= smooth(hw + 0.2, hw + 2.4, d);
          }
          this.H[k] = lerp(this.H[k], lerp(y, far, smooth(0, run, u)) - 0.05, f);
        });
        return y;
      };
      b.y0 = end(-1);
      b.y1 = end(1);
    }
  }

  /** Small places with something of their own: level lists them, nooks.js knows their shape. */
  /** Digs the pit of a nook. n.brim(u, v) is the ground as it was, between the corners of the pit. */
  #dig(n) {
    const { u: [u0, u1], v: [v0, v1], deep, edge } = n.pit, [a, b, c, d] = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]].map((p) => this.height(...n.at(...p)));
    n.brim = (u, v) => { const s = (u - u0) / (u1 - u0), t = (v - v0) / (v1 - v0); return lerp(lerp(a, b, s), lerp(c, d, s), t); };
    const C = Math.cos(n.yaw), S = Math.sin(n.yaw);
    this.#cells(n.x, n.z, Math.hypot(Math.max(-u0, u1), Math.max(-v0, v1)) * n.s + 1, (k, x, z) => {
      const dx = (x - n.x) / n.s, dz = (z - n.z) / n.s, u = dx * C - dz * S, v = dx * S + dz * C, q = Math.min(u - u0, u1 - u, v - v0, v1 - v);
      if (q > 0) this.H[k] = n.brim(u, v) - deep * n.s * Math.min(1, q / edge);
    });
  }

  #nooks() {
    const lv = this.level, put = (x, z, u, v, r, u2 = u, v2 = v, c = 1, s = 0) => this.solids.push([x + u * c + v * s, z - u * s + v * c, r, x + u2 * c + v2 * s, z - u2 * s + v2 * c]);
    this.solids = [...(lv.solids || [])];
    for (const k of lv.stones || []) for (const [x, z, h, down] of circleOf(k)) if (down) put(x, z, 0, -h * 0.8, 0.45, 0, h * 0.8); else put(x, z, 0, 0, 0.6);
    for (const d of lv.dolmens || []) { const c = Math.cos(d.yaw) * d.s, s = Math.sin(d.yaw) * d.s; for (const v of [-0.9, 0.9]) put(d.x, d.z, -1.7, v, 0.9 * d.s, 1.7, v, c, s); put(d.x, d.z, -2.5, 1, 0.6 * d.s, 2.6, 1.1, c, s); }
    for (const k of ['donkey', 'farmer']) if (lv.life?.[k]) this.solids.push([...lv.life[k].slice(0, 2), k === 'donkey' ? 0.75 : 0.35]);
    for (const b of lv.boats || []) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); put(b.x, b.z, -2.2, 0, 0.75, 2.2, 0, c, s); put(b.x, b.z, -1.9, 1.25, 0.3, 1.9, 1.35, c, s); }
    this.nooks = (this.level.nooks || []).map((k) => {
      const n = { yaw: 0, s: 1, ...NOOKS[k.kind], ...k }, c = Math.cos(n.yaw) * n.s, s = Math.sin(n.yaw) * n.s;
      n.at = (u, v) => [n.x + u * c + v * s, n.z - u * s + v * c];
      if (n.wet) n.water = this.water(...n.at(...n.wet));
      if (n.pit) this.#dig(n);
      for (const q of n.solid || []) {
        const [ax, az] = n.at(q[0], q[1]);
        if (q.length === 3) this.solids.push([ax, az, q[2] * n.s]);
        else this.solids.push([ax, az, q[4] * n.s, ...n.at(q[2], q[3])]);
      }
      for (const w of n.walls || []) this.walls.push({ kind: 'wall', ...w, pts: w.straight ? w.pts.map((p) => n.at(...p)) : spline(w.pts.map((p) => n.at(...p)), 1.6, w.closed) });
      return n;
    });
  }

  // ---- ground cover ----------------------------------------------------------

  #cover() {
    // r dirt, g heather, b sand, a grass length
    const C = (this.C = new Uint8Array(SIZE * SIZE * 4));
    const lv = this.level, o = {};
    // worn earth lives in its own finer map, so wheel ruts stay crisp
    const D = (this.D = new Uint8Array(DIRT_N * DIRT_N));
    const wear = (cx, cz, R, fn) => {
      const q = DIRT_N / SIZE, i0 = Math.max(0, Math.floor((cx - R + HALF) * q)), i1 = Math.min(DIRT_N - 1, Math.ceil((cx + R + HALF) * q));
      const j0 = Math.max(0, Math.floor((cz - R + HALF) * q)), j1 = Math.min(DIRT_N - 1, Math.ceil((cz + R + HALF) * q));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const v = 255 * clamp(fn((i + 0.5) / q - HALF, (j + 0.5) / q - HALF)), k = j * DIRT_N + i;
        if (v > D[k]) D[k] = v;
      }
    };
    for (const p of this.paths) {
      p.pts.forEach(([px, pz], i) => {
        const near = p.pts.slice(Math.max(0, i - 2), i + 3), first = p.pts[0], last = p.pts[p.pts.length - 1];
        wear(px, pz, 3.4, (x, z) => {
          polyDist(near, x, z, o);
          const end = p.fade.reduce((a, f, k) => { const e = k ? last : first; return f ? a * smooth(f * 0.1, f, Math.hypot(x - e[0], z - e[1])) : a; }, 1);
          const fray = noise2(x * 0.35, z * 0.35), gone = smooth(0.18, 0.5, noise2(x * 0.09 + 7, z * 0.09));
          if (p.kind === 'foot') return p.strength * smooth(0.75 + fray * 0.8, 0.15, o.d) * (0.5 + 0.5 * gone) * end;
          const rut = smooth(0.62 + fray * 0.3, 0.1, Math.abs(o.d - 1.05));
          return end * p.strength * (rut * (0.55 + 0.45 * gone) + smooth(1.9, 0.6, o.d) * 0.22 * gone);
        });
      });
    }
    const worn = this.nooks.flatMap((n) => (n.worn || []).map(([u, v, r, q]) => { const [x, z] = n.at(u, v); return { x, z, r: r * n.s, s: q }; }));
    for (const d of [...(lv.dirt || []), ...worn]) {
      wear(d.x, d.z, d.r * 1.5, (x, z) => {
        const q = Math.hypot(x - d.x, z - d.z) + (noise2(x * 0.3, z * 0.3) - 0.5) * d.r * 0.9;
        return (d.s ?? 0.8) * smooth(d.r, d.r * 0.3, q);
      });
    }
    const rocky = lv.coast && !lv.sand; // nothing grows within reach of the waves
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const x = i + 0.5 - HALF, z = j + 0.5 - HALF, k = j * SIZE + i;
      const h = this.H[k], s = this.slope(x, z), wy = this.W[k];
      const wx = (noise2(x * 0.03 + 70, z * 0.03) - 0.5) * 60, wz = (noise2(x * 0.03, z * 0.03 + 70) - 0.5) * 60;
      let heather = lv.heather ? clamp(lv.heather(x + wx * 0.8, z + wz * 0.8)) : 0;
      heather *= smooth(0.42, 0.6, noise2(x * 0.07 + 9, z * 0.07) * 0.6 + noise2(x * 0.23, z * 0.23) * 0.4 + heather * 0.25);
      let sand = lv.sand ? clamp(lv.sand(x, z, h)) : rocky ? 0 : smooth(1.6, 0.5, h);
      // river shingle, only here and there on the inside of bends
      if (wy > 0.001 || this.rivers.length) {
        let shore = wy > 0 ? smooth(0.42, 0.1, h - wy) : 0;
        if (shore > 0) { // fades out where the river's reach ends, so that no steps show
          let n = 0;
          for (let b = -3; b <= 3; b += 3) for (let a = -3; a <= 3; a += 3) if (this.W[clamp(j + b, 0, SIZE - 1) * SIZE + clamp(i + a, 0, SIZE - 1)] > 0) n++;
          shore *= smooth(5, 9, n);
        }
        sand = Math.max(sand, shore * smooth(0.35, 0.6, noise2(x * 0.06 + 4, z * 0.06 + 40)));
      }
      const len = clamp(0.35 + 0.75 * (fbm(x * 0.045 + 50, z * 0.045, 3) - 0.25) * 1.5);
      const dirt = D[(j * 2) * DIRT_N + i * 2] / 255;
      C[k * 4] = 255 * dirt;
      C[k * 4 + 1] = 255 * heather;
      C[k * 4 + 2] = 255 * sand;
      C[k * 4 + 3] = 255 * clamp(len * (1 - dirt) * (1 - sand) * (1 - smooth(0.7, 1.1, s)) * smooth(0.0, 0.25, h - wy) * (rocky ? smooth(2.6, 4, h) : lv.bare ? 1 - lv.bare(x, z) : 1));
    }
  }

  /** Fine map for the shaders: r worn earth, g contact shade at the foot of things, b stones in the water. */
  near() {
    const N = DIRT_N, q = N / SIZE, out = new Uint8Array(N * N * 4);
    for (let k = 0; k < N * N; k++) out[k * 4] = this.D[k];
    const disc = (x, z, r, soft, c, v) => {
      const R = r + soft, i0 = Math.max(0, Math.floor((x - R + HALF) * q)), i1 = Math.min(N - 1, Math.ceil((x + R + HALF) * q));
      const j0 = Math.max(0, Math.floor((z - R + HALF) * q)), j1 = Math.min(N - 1, Math.ceil((z + R + HALF) * q));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot((i + 0.5) / q - HALF - x, (j + 0.5) / q - HALF - z), w = 255 * v * smooth(R, r * 0.8, d), k = (j * N + i) * 4 + c;
        if (w > out[k]) out[k] = w;
      }
    };
    for (const r of this.rocks) { disc(r.x, r.z, r.r, 0.5 + r.r * 0.35, 1, 0.85); if (r.wet) for (let k = 0; k < 5; k++) disc(r.x + r.fx * r.r * k * 0.75, r.z + r.fz * r.r * k * 0.75, r.r * (0.9 - k * 0.1), 0.55 + k * 0.12, 2, 1 - k * 0.19); } // with a wake
    for (const s of this.shrubs) if (!s.roof && (s.kind === 'gorse' || s.kind === 'heather')) disc(s.x, s.z, s.scale * 0.8, 0.8, 1, 0.75);
    for (const t of this.trees) disc(t.x, t.z, t.scale * 0.6, 1.6, 1, 0.7);
    for (const w of this.walls) for (let i = 0; i < w.pts.length - 1; i++) {
      const [ax, az] = w.pts[i], [bx, bz] = w.pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
      for (let k = 0; k < n; k++) disc(lerp(ax, bx, k / n), lerp(az, bz, k / n), w.kind !== 'wall' ? 0.1 : 0.45, w.kind !== 'wall' ? 0.5 : 0.7, 1, w.kind !== 'wall' ? 0.35 : 0.8);
    }
    return out;
  }

  cover(x, z, c) {
    const i = clamp(Math.floor(x + HALF), 0, SIZE - 1), j = clamp(Math.floor(z + HALF), 0, SIZE - 1);
    return this.C[(j * SIZE + i) * 4 + c] / 255;
  }

  /** How much a spot belongs to a field, 0..1. Fields are polygons or tilted ellipses. */
  #inField(f, x, z) {
    if (f.pts) {
      const d = polyDist([...f.pts, f.pts[0]], x, z, this._o).d * (inPoly(f.pts, x, z) ? 1 : -1);
      return smooth(-(f.soft ?? 0.6), f.soft ?? 0.6, d + (noise2(x * 0.3, z * 0.3) - 0.5) * (f.soft ?? 0.6) * 1.6);
    }
    const c = Math.cos(f.yaw || 0), s = Math.sin(f.yaw || 0), dx = x - f.x, dz = z - f.z, soft = f.soft ?? 0.45;
    const q = Math.hypot((dx * c - dz * s) / f.r, (dx * s + dz * c) / (f.rz ?? f.r));
    return smooth(1 + soft * 0.3, 1 - soft * 0.7, q + (noise2(x * 0.16 + f.x, z * 0.16) - 0.5) * soft * 1.7);
  }

  /** Colour, length and flowers of the turf: first what soil and water make of it, then what people did. */
  #paint() {
    const lv = this.level, Y = SEASONS[lv.season || 'summer'], N = PAINT_N;
    const P = (this.P = new Uint8Array(N * N * 4)), F = (this.F = new Uint8Array(SIZE * SIZE * 4));
    const kinds = { wet: root(Y.wet), dry: root(Y.dry), lawn: root(Y.lawn), long: root(Y.long) };
    const over = (k, c, a) => { // premultiplied, one layer over the other
      for (let i = 0; i < 3; i++) P[k + i] = P[k + i] * (1 - a) + 255 * c[i] * a;
      P[k + 3] = P[k + 3] * (1 - a) + 255 * a;
    };
    const length = (i, v, w) => { const k = i * 4, dirt = this.C[k] / 255; if (this.C[k + 3] > 6) this.C[k + 3] = lerp(this.C[k + 3], 255 * v * (1 - dirt), w); };
    const bloom = (i, col, share, flat = 0) => { const k = i * 4; for (let q = 0; q < 3; q++) F[k + q] = 255 * col[q]; F[k + 3] = Math.round(clamp(share) * 126) + (flat ? 129 : 0); };
    const flowers = Y.flowers.map((f) => f.col.map(root)), cell = 24;
    const mean = (x, z) => (this.height(x + 9, z) + this.height(x - 9, z) + this.height(x, z + 9) + this.height(x, z - 9)) / 4;
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const x = i + 0.5 - HALF, z = j + 0.5 - HALF, n = j * SIZE + i, h = this.H[n], wy = this.W[n];
      const big = noise2(x * 0.021 + 31, z * 0.021 + 9), mid = noise2(x * 0.062 + 5, z * 0.062 + 71), knoll = clamp((h - mean(x, z)) * 0.9, -1, 1);
      const bank = wy > 0.01 ? smooth(2.2, 0.5, h - wy) : 0;
      const wet = clamp(smooth(0.18, 0.6, -knoll + (mid - 0.5) * 0.9) + bank * smooth(0.35, 0.65, big));
      const dry = smooth(0.22, 0.62, knoll + (mid - 0.5) * 0.9);
      const lawn = smooth(0.60, 0.74, big * 0.7 + mid * 0.3) * (1 - wet), long = smooth(0.42, 0.28, big * 0.75 + mid * 0.25) * (1 - dry);
      const put = [['lawn', lawn * 0.6, 0.16], ['long', long * 0.62, 0.95], ['dry', dry * 0.6, 0.3], ['wet', wet * 0.55, 0.8]];
      for (const [k, a, len] of put) {
        if (a < 0.02) continue;
        for (let q = 0; q < 4; q++) over(((j * 2 + (q >> 1)) * N + i * 2 + (q & 1)) * 4, kinds[k], a);
        length(n, len, a * 1.4 > 1 ? 1 : a * 1.4);
      }
      // each patch of meadow has its own flower, many have none
      if (flowers.length) {
        let best = 1e9, id = 0;
        const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const u = cx + a, v = cz + b, px = (u + noise2(u * 7.3 + 100, v * 3.1 + 50)) * cell, pz = (v + noise2(u * 2.9 + 20, v * 8.7 + 80)) * cell, d = Math.hypot(px - x, pz - z);
          if (d < best) { best = d; id = Math.floor(noise2(u * 5.7 + 300, v * 6.1 + lv.seed) * 997); }
        }
        const pick = flowers[id % flowers.length], share = [0, 0.05, 0.12, 0.42, 0, 0.2, 0.08][id % 7] * smooth(cell * 0.75, cell * 0.2, best) * (0.4 + 0.6 * (1 - long * 0.7));
        bloom(n, pick[pick.length > 1 && mid > 0.5 ? 1 : 0], share);
      }
    }
    // fallen leaves lie under their own trees
    if (Y.litter) for (const t of this.trees) {
      const cols = Y.leaves[t.type];
      if (t.type === 'spruce' || !cols) continue;
      const R = { oak: 6.5, ash: 4.6, beech: 6.5, thorn: 3.4, birch: 3.4, rowan: 3.4 }[t.type] * t.scale, c = root(cols[Math.floor(t.tint * 97) % cols.length]);
      this.#around(t.x + R * 0.25, t.z, R * 1.15, N, (k, x, z) => { const d = Math.hypot(x - t.x - R * 0.25, z - t.z) / R + (noise2(x * 0.5, z * 0.5) - 0.5) * 0.7; over(k * 4, c, smooth(1.05, 0.2, d) * 0.62); });
      this.#around(t.x + R * 0.25, t.z, R * 1.3, SIZE, (k, x, z) => { const d = Math.hypot(x - t.x - R * 0.25, z - t.z) / R; if (d < 1.3) { bloom(k, c, smooth(1.35, 0.3, d) * 0.9, 1); length(k, 0.2, 0.6 * smooth(1.1, 0.5, d)); } });
    }
    const spots = this.nooks.flatMap((n) => (n.ground || []).map(([kind, u, v, r, rz = r, yaw = 0]) => { const [x, z] = n.at(u, v); return { kind, x, z, r: r * n.s, rz: rz * n.s, yaw: yaw + n.yaw }; }));
    for (const f of [...(lv.fields || []), ...spots]) {
      const V = { ...COVERS[f.kind], ...(Y[f.kind] ? { col: Y[f.kind] } : {}), ...f }, col = root(V.col), alt = V.col2 && root(V.col2), sx = Math.cos(f.along || 0), sz = Math.sin(f.along || 0);
      const xs = f.pts?.map((p) => p[0]), zs = f.pts?.map((p) => p[1]);
      const cx = f.pts ? (Math.min(...xs) + Math.max(...xs)) / 2 : f.x, cz = f.pts ? (Math.min(...zs) + Math.max(...zs)) / 2 : f.z;
      const R = f.pts ? Math.max(Math.max(...xs) - cx, Math.max(...zs) - cz) + 2 : Math.max(f.r, f.rz ?? f.r) * 1.6;
      this.#around(cx, cz, R, N, (k, x, z) => {
        const w = this.#inField(f, x, z);
        if (w < 0.02) return;
        const s = alt ? smooth(0.35, 0.65, Math.abs((((x * sz + z * sx) / V.stripe) % 1 + 1) % 1 * 2 - 1)) : 0;
        over(k * 4, alt ? col.map((v, q) => lerp(v, alt[q], s)) : col, w * V.a);
      });
      const bc = V.bloom && root(V.bloom[0]);
      this.#around(cx, cz, R, SIZE, (k, x, z) => {
        const w = this.#inField(f, x, z);
        if (w < 0.05) return;
        length(k, V.len, w);
        if (bc) bloom(k, bc, w * V.bloom[1]); else if (V.a > 0.7 || w > 0.6) F[k * 4 + 3] = 0;
      });
    }
  }

  /** Calls fn(index, x, z) for the cells of an n×n map around a point. */
  #around(cx, cz, R, n, fn) {
    const q = n / SIZE, lo = (v) => Math.max(0, Math.floor((v - R + HALF) * q)), hi = (v) => Math.min(n - 1, Math.ceil((v + R + HALF) * q));
    for (let j = lo(cz); j <= hi(cz); j++) for (let i = lo(cx); i <= hi(cx); i++) fn(j * n + i, (i + 0.5) / q - HALF, (j + 0.5) / q - HALF);
  }

  // ---- objects -----------------------------------------------------------------

  /** Is this spot free of water, paths, walls and the goal? */
  free(x, z, r = 1, { path = true, wall = 1 } = {}) {
    if (path && this.cover(x, z, 0) > 0.12) return false;
    if (this.height(x, z) < this.water(x, z) + 0.3) return false;
    if (this.slope(x, z) > 0.9) return false;
    if ((this.level.starts || [this.level.dog]).some((d) => Math.hypot(x - d[0], z - d[1]) < 6 + r)) return false; // a clear first look at Pip
    for (const g of Object.values(this.goals)) if (g.type === 'pen') {
      if (Math.hypot(x - g.x, z - g.z) < Math.hypot(g.w, g.d) / 2 + 1.5 + r) return false;
      const mx = g.gateMid[0] + g.out[0] * 9, mz = g.gateMid[1] + g.out[1] * 9;
      if (Math.hypot(x - mx, z - mz) < 9 + r) return false;
    }
    if (wall) for (const w of this.walls) {
      if (polyDist(w.pts, x, z, this._o).d < wall + r) return false;
    }
    for (const h of this.houses) if (Math.hypot(x - h.x, z - h.z) < 7 + r) return false;
    for (const b of this.bridges) if (Math.hypot(x - b.x, z - b.z) < b.len * 0.75 + r) return false;
    for (const n of this.nooks) if (Math.hypot(x - n.x, z - n.z) < n.r * n.s + r) return false;
    for (const f of this.level.fields || []) if (f.clear && this.#inField(f, x, z) > 0.1) return false;
    for (const s of this.level.keep || []) if (Math.hypot(x - s[0], z - s[1]) < s[2] + r) return false;
    return true;
  }

  #scatter() {
    const rng = this.rng, lv = this.level;
    const treeR = { oak: 3.4, ash: 2.6, thorn: 1.9, spruce: 2.2, birch: 1.9, rowan: 2, beech: 3.3, apple: 2.2 };
    const addTree = (t) => {
      const y = this.height(t.x, t.z);
      this.trees.push({ rot: rng() * TAU, scale: 1, tint: rng(), ...t, y });
    };
    for (const n of this.nooks) {
      for (const [type, u, v, scale = 1] of n.trees || []) { const [x, z] = n.at(u, v); addTree({ type, x, z, scale }); }
      for (const [u, v, r, sy = 0.75] of n.rocks || []) { const [x, z] = n.at(u, v); this.rocks.push({ x, z, y: this.height(x, z), r, sy, rot: rng() * TAU, v: rng.int(0, 3) }); }
      for (const [kind, u, v, scale = 1] of n.shrubs || []) { const [x, z] = n.at(u, v); this.shrubs.push({ kind, x, z, y: this.height(x, z), scale, rot: rng() * TAU, soft: 1 }); }
    }
    for (const t of lv.trees || []) {
      if (!t.n) { addTree(t); continue; }
      const types = [].concat(t.type);
      let tries = t.n * 14, n = 0;
      while (n < t.n && tries-- > 0) {
        const a = rng() * TAU, q = Math.sqrt(rng());
        const x = t.x + Math.cos(a) * q * t.rx, z = t.z + Math.sin(a) * q * (t.rz ?? t.rx);
        const type = rng.pick(types), sc = rng.range(0.75, 1.2) * (t.scale || 1);
        const gap = treeR[type] * sc * (t.gap || 1);
        if (!this.free(x, z, 1.2) || this.trees.some((q2) => Math.hypot(q2.x - x, q2.z - z) < gap + 1)) continue;
        addTree({ type, x, z, scale: sc });
        n++;
      }
    }
    for (const r of lv.rocks || []) {
      if (!r.n) {
        this.rocks.push({ rot: rng() * TAU, sy: 0.75, v: rng.int(0, 3), ...r, y: this.height(r.x, r.z) });
        if (r.r > 1.2) for (let k = 0, n = Math.round(r.r * 3); k < n; k++) { // rubble around the big ones, close in
          const a = rng() * TAU, s = rng.range(0.22, 0.6) * (0.6 + r.r * 0.22), d = r.r * 0.85 + s * rng.range(0.4, 1), x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d;
          this.rocks.push({ x, z, y: this.height(x, z), r: s, sy: rng.range(0.55, 0.95), rot: rng() * TAU, v: rng.int(0, 3) });
        }
        continue;
      }
      let tries = r.n * 8, n = 0;
      while (n < r.n && tries-- > 0) {
        const a = rng() * TAU, q = Math.sqrt(rng());
        const x = r.x + Math.cos(a) * q * r.rx, z = r.z + Math.sin(a) * q * (r.rz ?? r.rx);
        if (!this.free(x, z, 0.5, { wall: 2.2 })) continue; // no narrow gaps along walls
        this.rocks.push({ x, z, y: this.height(x, z), r: rng.range(...(r.size || [0.25, 0.9])), sy: rng.range(0.55, 0.95), rot: rng() * TAU, v: rng.int(0, 3) });
        n++;
      }
    }
    // stones along the banks and in the stream
    for (const r of this.rivers) {
      for (let i = 1; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        const l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l;
        const many = noise2(i * 0.21, r.width) > 0.55 ? 6 : 2; // riffles and quiet stretches
        for (let k = 0; k < many; k++) {
          if (rng() > 0.62) continue;
          const off = rng.sign() * (r.width / 2) * rng.range(0.55, 1.3);
          const x = ax + nx * off + rng.range(-1, 1), z = az + nz * off + rng.range(-1, 1);
          if (this.bridges.some((b) => Math.hypot(x - b.x, z - b.z) < b.len / 2 + 6)) continue; // keep the way over free
          if ((lv.fords || []).some((f) => Math.hypot(x - f[0], z - f[1]) < f[2] + 1)) continue;
          if (Math.abs(x) > HALF - 5 || Math.abs(z) > HALF - 5) continue;
          const g = this.height(x, z), wy = this.water(x, z), size = Math.max(rng.range(0.25, 0.95), Math.min(1.1, (wy - g) * 0.95));
          this.rocks.push({ x, z, y: Math.max(g, wy - size * 0.22), r: size, sy: 0.7, rot: rng() * TAU, v: rng.int(0, 3), wet: 1, fx: (bx - ax) / l, fz: (bz - az) / l });
        }
      }
    }
    // old thatch grown over with heather
    for (const h of this.houses) if (h.tone === 'heather') {
      const c = Math.cos(h.yaw || 0), s = Math.sin(h.yaw || 0), y = this.height(h.x, h.z);
      for (let k = 0; k < 64; k++) {
        const u = rng.range(-1, 1), v = rng.range(-1, 1) * (h.d / 2 + 0.1), px = u * (h.w / 2 + 0.2);
        this.shrubs.push({ kind: 'heather', x: h.x + px * c + v * s, z: h.z - px * s + v * c, y: y + 3.95 - Math.abs(u) * 1.75, scale: rng.range(0.28, 0.5), rot: rng() * TAU, soft: 1, roof: 1 });
      }
    }
    // hedge banks: bushes along the top of a low wall
    for (const w of this.walls) if (w.style === 'bank') for (let i = 0; i < w.pts.length; i++) for (let k = 0; k < 2; k++) {
      const [ax, az] = w.pts[i], [bx, bz] = w.pts[Math.min(i + 1, w.pts.length - 1)], x = lerp(ax, bx, k / 2) + rng.range(-0.25, 0.25), z = lerp(az, bz, k / 2) + rng.range(-0.25, 0.25);
      if (rng() < 0.1) continue;
      this.shrubs.push({ kind: 'hedge', x, z, y: this.height(x, z) + 0.35, scale: rng.range(0.62, 1.0), rot: rng() * TAU, soft: 1 });
    }
    // the mower and the sheep never reach the foot of a wall
    for (const w of this.walls) if (w.kind !== 'gate') for (let i = 0; i < w.pts.length - 1; i++) {
      const [ax, az] = w.pts[i], [bx, bz] = w.pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1;
      for (let d = rng() * 3; d < l; d += rng.range(0.8, 5)) {
        const q = rng.sign() * rng.range(0.45, 0.75), x = ax + ((bx - ax) * d - (bz - az) * q) / l, z = az + ((bz - az) * d + (bx - ax) * q) / l;
        if (this.cover(x, z, 2) < 0.2 && this.cover(x, z, 0) < 0.3) this.shrubs.push({ kind: rng() < 0.22 ? 'fern' : 'tussock', x, z, y: this.height(x, z), scale: rng.range(0.4, 0.85), rot: rng() * TAU });
      }
    }
    const tufts = { kind: 'tussock', x: 0, z: 0, rx: 145, n: 340 };
    for (const s of [...(lv.shrubs || []), tufts]) {
      let tries = s.n * 6, n = 0;
      while (n < s.n && tries-- > 0) {
        const a = rng() * TAU, q = Math.sqrt(rng());
        const x = s.x + Math.cos(a) * q * s.rx, z = s.z + Math.sin(a) * q * (s.rz ?? s.rx);
        if (!this.free(x, z, 0.7, { wall: 0.4 })) continue;
        if (s.kind === 'tussock' && this.cover(x, z, 2) > 0.2) continue;
        const scale = rng.range(0.6, 1.25) * (s.scale || 1);
        this.shrubs.push({ kind: s.kind, x, z, y: this.height(x, z), scale, rot: rng() * TAU });
        if (s.kind === 'gorse' || s.kind === 'heather') for (let k = rng.int(2, 5); k > 0; k--) { // grows in drifts
          const b = rng() * TAU, d = scale * rng.range(0.7, 1.7), u = x + Math.cos(b) * d, v = z + Math.sin(b) * d * 0.8;
          if (this.free(u, v, 0.4, { wall: 0.4 })) this.shrubs.push({ kind: s.kind, x: u, z: v, y: this.height(u, v), scale: scale * rng.range(0.4, 0.85), rot: rng() * TAU, soft: 1 });
        }
        n++;
      }
    }
  }

  // ---- movement fields -----------------------------------------------------------

  #fields() {
    const N = NAV_N, n = N * N, lv = this.level;
    const sheepMask = new Uint8Array(n), dogMask = new Uint8Array(n);
    const bound = lv.bounds;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * NAV_CELL - NAV_HALF, z = (j + 0.5) * NAV_CELL - NAV_HALF, k = j * N + i;
      const out = !inPoly(bound, x, z);
      const h = this.height(x, z), w = this.water(x, z);
      const steep = this.slope(x, z) > 1.05 && w < 0.03;
      let wet = h < Math.max(w + 0.02, SEA_BLOCK);
      let deep = h < -0.75 && w < 0.03;
      let steepS = steep;
      for (const b of this.bridges) {
        const dx = x - b.x, dz = z - b.z;
        if (Math.abs(dx * b.c + dz * b.s) < b.len / 2 + 0.5 && Math.abs(-dx * b.s + dz * b.c) < b.width / 2) wet = steepS = deep = false;
      }
      for (const q of this.rivers) if (q.ford && wet && h > w - 0.6 && polyDist(q.pts, x, z, this._o).d < q.width) wet = false; // a brook is no more than wet feet
      for (const f of lv.fords || []) if (Math.hypot(x - f[0], z - f[1]) < f[2]) wet = false;
      sheepMask[k] = out || wet || steepS ? 1 : 0;
      dogMask[k] = out || deep || steep ? 1 : 0;
    }
    const S = (this.sheepField = edt(sheepMask, N));
    const D = (this.dogField = edt(dogMask, N));
    const J = (this.hopField = new Float32Array(n).fill(FAR));

    const seg = (F, ax, az, bx, bz, r) => {
      const R = FAR + r;
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-6;
      this.#navCells(Math.min(ax, bx) - R, Math.max(ax, bx) + R, Math.min(az, bz) - R, Math.max(az, bz) + R, (k, x, z) => {
        const t = clamp(((x - ax) * dx + (z - az) * dz) / l2);
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t) - r;
        if (d < F[k]) F[k] = d;
      });
    };
    const circle = (F, x, z, r) => seg(F, x, z, x, z, r);

    for (const w of this.walls) {
      const r = w.kind === 'wall' ? 0.42 : 0.18;
      for (let i = 0; i < w.pts.length - 1; i++) {
        const [ax, az] = w.pts[i], [bx, bz] = w.pts[i + 1];
        seg(S, ax, az, bx, bz, r);
        seg(J, ax, az, bx, bz, r);
      }
    }
    for (const b of this.bridges) for (const s of [-1, 1]) {
      const o = b.width / 2 + (b.stone ? 0.12 : 0), ox = -b.s * s * o, oz = b.c * s * o, e = b.len / 2 + (b.stone ? 0.8 : 0);
      const A = [b.x - b.c * e + ox, b.z - b.s * e + oz], B = [b.x + b.c * e + ox, b.z + b.s * e + oz];
      seg(S, ...A, ...B, b.stone ? 0.3 : 0.15);
      seg(J, ...A, ...B, b.stone ? 0.3 : 0.1); // a dog simply jumps off
      // no pocket between the railing and the bank: a slanting line from its end to the water leads sheep onto the deck
      for (const q of [-1, 1]) {
        const C = q < 0 ? A : B, vx = (-b.c * q - b.s * s) * Math.SQRT1_2, vz = (-b.s * q + b.c * s) * Math.SQRT1_2;
        for (let l = 1; l < 7; l += 0.5) {
          const x = C[0] + vx * l, z = C[1] + vz * l;
          if (this.height(x, z) < this.water(x, z) + 0.02) { seg(S, ...C, x, z, 0.15); break; }
        }
      }
    }
    for (const t of this.trees) {
      const r = { oak: 0.75, ash: 0.45, thorn: 0.35, spruce: 0.4, birch: 0.25, rowan: 0.25, beech: 0.65, apple: 0.3 }[t.type] * t.scale;
      circle(S, t.x, t.z, r + 0.1);
      circle(D, t.x, t.z, r);
    }
    for (const r of this.rocks) {
      if (r.r < 0.32) continue;
      circle(S, r.x, r.z, r.r * 0.85);
      if (r.wet) circle(J, r.x, r.z, r.r * 0.5); // Pip hops over stones in the stream
      else circle(D, r.x, r.z, r.r * 0.75);
    }
    // no traps between neighbouring boulders
    const big = this.rocks.filter((r) => r.r > 0.9 && !r.wet);
    big.forEach((a, i) => { for (const b of big.slice(i + 1)) if (Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r + 1.4) for (const F of [S, D]) seg(F, a.x, a.z, b.x, b.z, Math.min(a.r, b.r) * 0.8); });
    for (const s of this.shrubs) if (s.kind === 'gorse' && !s.soft) { circle(S, s.x, s.z, s.scale * 0.75); circle(D, s.x, s.z, s.scale * 0.5); }
    for (const [x, z, r, x2 = x, z2 = z] of this.solids) { seg(S, x, z, x2, z2, r); seg(D, x, z, x2, z2, r); }
    for (const h of this.houses) {
      // two bodies side by side, so that the corners are filled as well
      const c = Math.cos(h.yaw || 0), s = Math.sin(h.yaw || 0), r = h.w / 4, e = h.d / 2 - r;
      for (const o of [-r, r]) {
        const A = [h.x - s * e + c * o, h.z - c * e - s * o], B = [h.x + s * e + c * o, h.z + c * e - s * o];
        seg(S, ...A, ...B, r + 0.45);
        seg(D, ...A, ...B, r + 0.3);
      }
    }
    // the open gate, folded back along the fence
    if (this.goal.leaf) for (const F of [S, D]) seg(F, ...this.goal.leaf, 0.22);
    this.#flow();
    // nooks between boulders that no sheep could leave again count as solid
    const nook = new Uint8Array(n);
    let any = false;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      if (S[k] < 0.4 || sheepMask[k]) continue;
      if (this.flow[Math.floor((j * NAV_CELL)) * this.flowN + Math.floor(i * NAV_CELL)] !== Infinity || this.#nearWay(i * NAV_CELL, j * NAV_CELL)) continue;
      nook[k] = 1; any = true;
    }
    if (any) { const E = edt(nook, N); for (let k = 0; k < n; k++) if (E[k] < S[k]) S[k] = E[k]; }
  }
  /** Is somebody here in the way of the gate as it swings shut, or still inside and about to come out? */
  byGate(x, z, r = 0.9) {
    const g = this.goal, [hx, hz] = g.hinge, l = Math.hypot(g.latch[0] - hx, g.latch[1] - hz), out = (x - hx) * g.out[0] + (z - hz) * g.out[1];
    return Math.hypot(x - hx, z - hz) < l + r && out > -1.6;
  }
  /** Where a dog can sit and watch it close: outside, beside the post it shuts against, k = 0 or 1 for the second dog. */
  bySide(k = 0) {
    const g = this.goal, [hx, hz] = g.hinge, l = Math.hypot(g.latch[0] - hx, g.latch[1] - hz), ux = (g.latch[0] - hx) / l, uz = (g.latch[1] - hz) / l, o = {};
    for (const [a, b] of [[1.7, 1.7], [1.7, 2.8], [0.6, 4], [-1, l + 1.5]]) { // along the wall, and away from it
      const x = g.latch[0] + ux * (a + 1.7 * k) + g.out[0] * (b + 0.7 * k), z = g.latch[1] + uz * (a + 1.7 * k) + g.out[1] * (b + 0.7 * k);
      if (Land.field(this.dogField, x, z, o).d > 0.7 && Land.field(this.hopField, x, z, o).d > 0.6 && !this.byGate(x, z, 1)) return [x, z];
    }
    return [0, 1].map((i) => g.gateMid[i] + g.out[i] * (l + 2 + k));
  }
  /** The gate of the goal is shut or open: the dog leaps over a shut one like over any fence. */
  shutGate(shut) {
    const g = this.goal, J = this.hopField;
    if (!g.gateA || shut === !!this._ajar) return;
    if (!shut) { for (const [k, d] of this._ajar) J[k] = d; this._ajar = null; return; }
    this._ajar = [];
    const [ax, az] = g.hinge, dx = g.latch[0] - ax, dz = g.latch[1] - az, l2 = dx * dx + dz * dz, R = FAR;
    this.#navCells(Math.min(ax, ax + dx) - R, Math.max(ax, ax + dx) + R, Math.min(az, az + dz) - R, Math.max(az, az + dz) + R, (k, x, z) => {
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - 0.18;
      if (d < J[k]) { this._ajar.push([k, J[k]]); J[k] = d; }
    });
  }
  #nearWay(x, z) {
    const N = this.flowN, i = Math.floor(x), j = Math.floor(z);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (this.flow[clamp(j + b, 0, N - 1) * N + clamp(i + a, 0, N - 1)] !== Infinity) return true;
    return false;
  }

  #navCells(x0, x1, z0, z1, fn) {
    const i0 = Math.max(0, Math.floor((x0 + NAV_HALF) / NAV_CELL)), i1 = Math.min(NAV_N - 1, Math.ceil((x1 + NAV_HALF) / NAV_CELL));
    const j0 = Math.max(0, Math.floor((z0 + NAV_HALF) / NAV_CELL)), j1 = Math.min(NAV_N - 1, Math.ceil((z1 + NAV_HALF) / NAV_CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      fn(j * NAV_N + i, (i + 0.5) * NAV_CELL - NAV_HALF, (j + 0.5) * NAV_CELL - NAV_HALF);
    }
  }

  /** Bilinear distance and gradient lookup. out = {d, gx, gz} */
  static field(F, x, z, out) {
    const fx = clamp((x + NAV_HALF) / NAV_CELL - 0.5, 0, NAV_N - 1.001), fz = clamp((z + NAV_HALF) / NAV_CELL - 0.5, 0, NAV_N - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NAV_N + i;
    const a = F[k], b = F[k + 1], c = F[k + NAV_N], d = F[k + NAV_N + 1];
    out.d = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    let gx = (b - a) * (1 - v) + (d - c) * v, gz = (c - a) * (1 - u) + (d - b) * u;
    const l = Math.hypot(gx, gz) || 1;
    out.gx = gx / l;
    out.gz = gz / l;
    return out;
  }

  /** Distance-to-goal field for sheep: used as a very light nudge and by the tests. */
  #flow() {
    const N = NAV_N / 2, cell = 1; // 1 m cells
    const cost = new Float32Array(N * N), dist = (this.flow = new Float32Array(N * N).fill(Infinity));
    const o = {};
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const d = Land.field(this.sheepField, i + 0.5 - NAV_HALF, j + 0.5 - NAV_HALF, o).d;
      cost[j * N + i] = d < 0.55 ? Infinity : 1 + 3 * smooth(3.5, 0.5, d);
    }
    const heap = new Heap();
    const [gx, gz] = [this.goal.x, this.goal.z];
    const s = Math.floor(gz + NAV_HALF) * N + Math.floor(gx + NAV_HALF);
    dist[s] = 0;
    heap.push(s, 0);
    while (heap.n) {
      const k = heap.pop(), dk = dist[k], ki = k % N, kj = (k / N) | 0;
      if (heap.key > dk + 0.001) continue; // stale entry (dist is float32)
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ki + di, b = kj + dj;
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const m = b * N + a;
        if (cost[m] === Infinity || (di && dj && (cost[kj * N + a] === Infinity || cost[b * N + ki] === Infinity))) continue;
        const nd = dk + cost[m] * (di && dj ? 1.414 : 1) * cell;
        if (nd < dist[m]) { dist[m] = nd; heap.push(m, nd); }
      }
    }
    this.flowN = N;
  }

  goalDist(x, z) {
    const N = this.flowN, i = clamp(Math.floor(x + NAV_HALF), 1, N - 2), j = clamp(Math.floor(z + NAV_HALF), 1, N - 2);
    return this.flow[j * N + i];
  }

  /** Unit direction of the walkable way to the goal, or null. */
  goalDir(x, z, out) {
    const N = this.flowN, i = clamp(Math.floor(x + NAV_HALF), 2, N - 3), j = clamp(Math.floor(z + NAV_HALF), 2, N - 3);
    const here = this.flow[j * N + i];
    let gx = 0, gz = 0;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const d = this.flow[(j + b) * N + i + a];
      if (d === Infinity || (!a && !b)) continue;
      const w = (here === Infinity ? 1000 : here) - d, l = Math.hypot(a, b);
      if (w > 0) { gx += (a / l) * w; gz += (b / l) * w; }
    }
    const l = Math.hypot(gx, gz);
    if (l < 1e-5) return null;
    out.x = gx / l;
    out.z = gz / l;
    return out;
  }

  inGoal(x, z, margin = 0, g = this.goal) {
    if (g.type === 'pen') {
      if (!inPoly(g.poly, x, z)) return false;
      return !margin || (x - g.gateMid[0]) * -g.out[0] + (z - g.gateMid[1]) * -g.out[1] > margin;
    }
    return Math.hypot(x - g.x, z - g.z) < g.r - margin;
  }
}

/** Euclidean distance to the nearest masked cell (metres, clamped, negative inside). */
function edt(mask, N) {
  const out = pass(mask, N, 1), inn = pass(mask, N, 0);
  for (let i = 0; i < out.length; i++) {
    const v = mask[i] ? -(Math.sqrt(inn[i]) - 0.5) : Math.sqrt(out[i]) - 0.5;
    out[i] = clamp(v * NAV_CELL, -FAR, FAR);
  }
  return out;
}
function pass(mask, N, want) {
  const INF = 1e8, g = new Float32Array(N * N);
  for (let i = 0; i < g.length; i++) g[i] = mask[i] === want ? 0 : INF;
  const f = new Float32Array(N), v = new Int32Array(N), z = new Float32Array(N + 1);
  const line = (off, st) => {
    for (let i = 0; i < N; i++) f[i] = g[off + i * st];
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < N; q++) {
      let s;
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < N; q++) {
      while (z[k + 1] < q) k++;
      g[off + q * st] = (q - v[k]) ** 2 + f[v[k]];
    }
  };
  for (let x = 0; x < N; x++) line(x, N);
  for (let y = 0; y < N; y++) line(y * N, 1);
  return g;
}

class Heap {
  constructor() { this.k = []; this.v = []; this.n = 0; this.key = 0; }
  push(v, key) {
    let i = this.n++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= key) break;
      this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p;
    }
    this.k[i] = key; this.v[i] = v;
  }
  pop() {
    const v = this.v[0];
    this.key = this.k[0];
    const key = this.k[--this.n], val = this.v[this.n];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= this.n) break;
      if (c + 1 < this.n && this.k[c + 1] < this.k[c]) c++;
      if (this.k[c] >= key) break;
      this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c;
    }
    this.k[i] = key; this.v[i] = val;
    return v;
  }
}
