// Cottages, fences, gates, bridges, the lighthouse and boats.
import * as THREE from 'three';
import { G, patch } from '../gfx/globals.js';
import { Builder, rgb, trs } from '../gfx/geo.js';
import { makePuffTexture } from '../gfx/textures.js';
import { makeRng, lerp, noise2, TAU, damp } from '../core.js';
import { wallStones, wallMesh } from './stone.js';

let paint;
/** Vertex-coloured material with painterly mottling; aGlow lights up at night. */
export function paintMaterial() {
  paint ||= patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'paint', {
    snow: 1,
    vPars: 'attribute float aGlow; varying float vGlow;', vBegin: 'vGlow = aGlow;',
    fPars: 'varying float vGlow; uniform vec4 uGradeN;',
    fColor: /* glsl */ `
      float mt = texture2D(uNoise, vWPos.xz*0.35 + vWPos.y*0.42).b*0.6 + texture2D(uNoise, vec2(vWPos.x+vWPos.z, vWPos.y*3.0)*0.12).g*0.4;
      diffuseColor.rgb *= 0.72 + 0.56*mt;`,
    fOut: 'outgoingLight += vec3(1.0,0.56,0.20)*vGlow*uGradeN.w*(1.7+0.15*sin(uTime*2.3+vWPos.x));',
    uniforms: { uGradeN: G.uGrade },
  });
  return paint;
}
const mesh = (b) => {
  const m = new THREE.Mesh(b.build(), paintMaterial());
  m.castShadow = m.receiveShadow = true;
  return m;
};

function cottage(h, land, rng) {
  const b = new Builder({ aGlow: 1 });
  const wall = { white: rgb('#e9e5d8'), stone: rgb('#8f8e84'), heather: rgb('#85847a'), ochre: rgb('#dcb877') }[h.tone || 'white'];
  const base = rgb('#6c6a62'), roof = h.tone === 'stone' ? rgb('#5d6f3a') : h.tone === 'heather' ? rgb('#4f5630') : rgb('#a98f57');
  const w = h.w / 2, d = h.d / 2, H = 2.1, ridge = 3.9, seg = 10;
  b.box(-w - 0.06, -1.2, -d - 0.06, w + 0.06, 0.3, d + 0.06, base);
  b.box(-w, 0.3, -d, w, H, d, wall);
  // field stones showing in the rough walls
  if (h.tone === 'stone' || h.tone === 'heather') for (const [nx, nz, half] of [[1, 0, d], [-1, 0, d], [0, 1, w], [0, -1, w]]) {
    for (let y = -0.1, row = 0; y < H - 0.12; row++) {
      const t = rng.range(0.24, 0.36);
      for (let u = -half + rng.range(0, 0.2); u < half - 0.15;) {
        const l = Math.min(rng.range(0.3, 0.75), half - u), c = rgb(rng.pick(['#8d8c82', '#6f716b', '#a09c8c', '#5f635e', '#8a8672'])).map((v) => v * rng.range(0.8, 1.1)), g = 0.02, e = rng.range(0.03, 0.08);
        const [x0, x1] = nx ? [nx * w, nx * (w + e)].sort((p, q) => p - q) : [u + g, u + l - g], [z0, z1] = nz ? [nz * d, nz * (d + e)].sort((p, q) => p - q) : [u + g, u + l - g];
        b.box(x0, y + g, z0, x1, Math.min(H, y + t) - g, z1, c);
        u += l;
      }
      y += t;
    }
  }
  // gable ends
  for (const s of [-1, 1]) {
    const n = [0, 0, s];
    const v = [[-w, H, s * d], [w, H, s * d], [0, ridge - 0.12, s * d]].map((p) => b.vert(p, n, wall));
    if (s > 0) b.tri(...v); else b.tri(v[1], v[0], v[2]);
  }
  // thatch: thick, slightly sagging, rounded over the ridge
  const prof = [[-w - 0.42, H - 0.42], [-w - 0.45, H - 0.12], [-w * 0.5, lerp(H, ridge, 0.54) + 0.16], [-0.35, ridge + 0.12], [0, ridge + 0.22], [0.35, ridge + 0.12], [w * 0.5, lerp(H, ridge, 0.54) + 0.16], [w + 0.45, H - 0.12], [w + 0.42, H - 0.42]];
  const rows = [];
  for (let i = 0; i <= seg; i++) {
    const z = lerp(-d - 0.35, d + 0.35, i / seg), sag = -0.12 * Math.sin((i / seg) * Math.PI);
    rows.push(prof.map(([x, y], k) => {
      const nx = k < 4 ? -0.6 : k > 4 ? 0.6 : 0, wob = (noise2(i * 0.9 + h.x, k * 1.7) - 0.5) * 0.1;
      const tone = (k === 0 || k === 8 ? 0.55 : 1) * (0.88 + 0.24 * noise2(i * 1.3, k * 0.9 + h.z)) * (k === 4 ? 1.12 : 1);
      return b.vert([x, y + sag + wob, z], [nx, 0.8, 0], roof.map((v) => v * tone));
    }));
  }
  for (let i = 0; i < seg; i++) for (let k = 0; k < prof.length - 1; k++) b.quad(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
  for (const [r, s] of [[rows[0], -1], [rows[seg], 1]]) {
    const c = b.vert([0, H, s * (d + 0.33)], [0, 0, s], roof.map((v) => v * 0.85));
    for (let k = 0; k < r.length - 1; k++) b.tri(r[k], r[k + 1], c);
  }
  // chimneys, windows, the half door
  for (const s of h.tone === 'stone' || h.tone === 'heather' ? [1] : [-1, 1]) {
    b.box(-0.38, ridge - 0.3, s * (d - 0.5) - 0.32, 0.38, ridge + 0.95, s * (d - 0.5) + 0.32, wall);
    b.box(-0.46, ridge + 0.95, s * (d - 0.5) - 0.4, 0.46, ridge + 1.08, s * (d - 0.5) + 0.4, base);
    b.tube([[0, ridge + 1.0, s * (d - 0.5), 0.13], [0, ridge + 1.35, s * (d - 0.5), 0.11]], 7, rgb('#a8593a'));
  }
  const paintCol = rgb(rng.pick(['#b3382e', '#2f6d5a', '#2d5f93']));
  for (const s of [-1, 1]) {
    const X = s * (w + 0.02);
    const pane = (z, y0, y1, hw) => {
      b.box(X - 0.05, y0 - 0.08, z - hw - 0.08, X + 0.05, y1 + 0.08, z + hw + 0.08, rgb('#f3efe4'));
      b.box(X - 0.06, y0, z - hw, X + 0.065, y1, z + hw, rgb('#35424a'), undefined, { aGlow: 1 });
      b.box(X - 0.07, (y0 + y1) / 2 - 0.03, z - hw, X + 0.08, (y0 + y1) / 2 + 0.03, z + hw, rgb('#f3efe4'));
      b.box(X - 0.07, y0, z - 0.03, X + 0.08, y1, z + 0.03, rgb('#f3efe4'));
    };
    pane(-d * 0.55, 0.85, 1.6, 0.34);
    pane(d * 0.55, 0.85, 1.6, 0.34);
    b.box(X - 0.06, 0.1, -0.52, X + 0.06, 1.95, 0.52, rgb('#f3efe4'));
    b.box(X - 0.07, 0.1, -0.44, X + 0.09, 0.98, 0.44, paintCol);
    b.box(X - 0.07, 1.02, -0.44, X + 0.08, 1.88, 0.44, paintCol.map((v) => v * 0.85));
  }
  const m = mesh(b), y = Math.min(...[[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => {
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    return land.height(h.x + x * c + z * s, h.z - x * s + z * c);
  }));
  m.position.set(h.x, y + 0.15, h.z);
  m.rotation.y = h.yaw;
  return m;
}

export class Buildings {
  constructor(land) {
    this.group = new THREE.Group();
    this.land = land;
    const rng = makeRng(17), lv = land.level;
    this.smokes = [];
    for (const h of land.houses) {
      const m = cottage(h, land, rng);
      this.group.add(m);
      if (h.smoke) {
        const e = h.d / 2 - 0.5;
        this.smokes.push([h.x + Math.sin(h.yaw) * e, m.position.y + 5.3, h.z + Math.cos(h.yaw) * e]);
      }
    }
    this.#fences(rng);
    for (const b of land.bridges) this.#bridge(b, rng);
    if (lv.lighthouse) this.#lighthouse(...lv.lighthouse);
    for (const b of lv.boats || []) this.#currach(b);
    for (const n of land.nooks) if (n.smoke) { const [x, z] = n.at(n.smoke[0], n.smoke[1]); this.smokes.push([x, land.height(n.x, n.z) + n.smoke[2], z]); }
    if (this.smokes.length) this.#smoke();
  }

  #fences(rng) {
    const land = this.land, b = new Builder({ aGlow: 1 });
    const wood = ['#6b4f34', '#7a5b3c', '#5c452f'].map((h) => rgb(h));
    const rail = (ax, ay, az, bx, by, bz, t = 0.055) => {
      const l = Math.hypot(bx - ax, bz - az), m = trs(ax, ay, az, 0, Math.atan2(-(bz - az), bx - ax), 0, 1), v = new THREE.Vector3(), dy = by - ay, c = rng.pick(wood);
      b.box(-0.12, -t, -0.035, l + 0.12, t, 0.035, c, (p) => { v.set(p[0], p[1] + (dy * p[0]) / l, p[2]).applyMatrix4(m); return [v.x, v.y, v.z]; });
    };
    const post = (x, z, h = 1.25, r = 0.085) => {
      const y = land.height(x, z);
      b.tube([[x, y - 0.3, z, r], [x + rng.range(-0.03, 0.03), y + h, z + rng.range(-0.03, 0.03), r * 0.9], [x, y + h + 0.03, z, 0.01]], 6, rng.pick(wood));
    };
    for (const w of land.walls) {
      if (w.kind !== 'fence') continue;
      for (let i = 0; i < w.pts.length - 1; i++) {
        const [ax, az] = w.pts[i], [bx, bz] = w.pts[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.1));
        for (let k = 0; k <= n; k++) {
          const x = lerp(ax, bx, k / n), z = lerp(az, bz, k / n);
          post(x, z);
          if (k < n) {
            const x2 = lerp(ax, bx, (k + 1) / n), z2 = lerp(az, bz, (k + 1) / n), y = land.height(x, z), y2 = land.height(x2, z2);
            for (const q of [0.35, 0.72, 1.06]) if (w.style === 'wire') rail(x, y + q, z, x2, y2 + q, z2, 0.012); else rail(x, y + q + rng.range(-0.03, 0.03), z, x2, y2 + q + rng.range(-0.03, 0.03), z2);
          }
        }
      }
    }
    if (b.count) this.group.add(mesh(b));

    for (const g of Object.values(land.goals)) if (g.gateA) this.#gate(g, wood);
  }

  /** The gate of the day swings shut once everybody is in; those of the other pens are shut already. */
  #gate(g, wood) {
    const land = this.land;
    const [A, B] = [g.hinge, g.latch], L = Math.hypot(B[0] - A[0], B[1] - A[1]) - 0.15, gb = new Builder({ aGlow: 1 });
    const c = rgb('#8a6a45');
    for (const y of [0.3, 0.55, 0.8, 1.08]) gb.box(0.1, y - 0.045, -0.03, L, y + 0.045, 0.03, c);
    for (const x of [0.1, L / 2, L - 0.08]) gb.box(x, 0.22, -0.045, x + 0.09, 1.16, 0.045, c);
    gb.box(0, 0, 0, 0.001, 0.001, 0.001, c);
    const diag = 0.09;
    gb.face([0.15, 0.3, 0.05], [0.15 + diag, 0.3, 0.05], [L / 2, 1.08, 0.05], [L / 2 - diag, 1.08, 0.05], c);
    const gate = mesh(gb);
    const y = land.height(...A), to = (x, z) => [Math.atan2(-(z - A[1]), x - A[0]), Math.atan2(land.height(x, z) - y, L)]; // direction, and tilt with the ground
    gate.position.set(A[0], y, A[1]);
    gate.rotation.order = 'YZX';
    const shut = to(...B);
    if (g === land.goal) {
      const open = to(g.leaf[2], g.leaf[3]), side = Math.sign((B[0] - A[0]) * g.out[1] - (B[1] - A[1]) * g.out[0]) || 1;
      while ((open[0] - shut[0]) * -side < 0) open[0] -= side * TAU; // it swings outwards, never through the pen
      Object.assign(this, { gate, gateShut: shut, gateOpen: open, gateTarget: open });
      [gate.rotation.y, gate.rotation.z] = open;
    } else [gate.rotation.y, gate.rotation.z] = shut;
    this.group.add(gate);
    const pb = new Builder({ aGlow: 1 });
    for (const [x, z] of [A, B]) { const y = land.height(x, z); pb.tube([[x, y - 0.3, z, 0.14], [x, y + 1.5, z, 0.13], [x, y + 1.56, z, 0.01]], 7, wood[0]); }
    this.group.add(mesh(pb));
  }

  closeGate() { if (this.gate) { this.gateTarget = this.gateShut; this.land.shutGate(true); } }
  openGate() { if (this.gate) { this.gateTarget = this.gateOpen; this.land.shutGate(false); } }

  #bridge(b, rng) {
    const land = this.land, e = b.len / 2, w = b.width / 2;
    const at = (u, v, y) => [b.x + b.c * u - b.s * v, y, b.z + b.s * u + b.c * v];
    const B = new Builder({ aGlow: 1 });
    if (b.stone) {
      const cs = ['#8b897d', '#9b9789', '#7a7a72'].map((h) => rgb(h)), n = 22;
      const wy = land.water(b.x, b.z), arch = (u) => {
        const r = e * 0.62, t = u / r;
        return Math.abs(t) >= 1 ? wy - 1.6 : wy - 0.4 + Math.sqrt(1 - t * t) * (land.deck(b, 0) - wy - 0.15);
      };
      for (let i = 0; i < n; i++) {
        const u0 = lerp(-e, e, i / n), u1 = lerp(-e, e, (i + 1) / n), y0 = land.deck(b, u0), y1 = land.deck(b, u1);
        B.face(at(u0, w, y0), at(u1, w, y1), at(u1, -w, y1), at(u0, -w, y0), rgb('#7d7150').map((v) => v * rng.range(0.9, 1.1)));
        for (const s of [-1, 1]) {
          const ks = 3;
          for (let k = 0; k < ks; k++) {
            const lo0 = arch(u0), lo1 = arch(u1), q0 = k / ks, q1 = (k + 1) / ks;
            const f = [at(u0, s * (w + 0.35), lerp(lo0, y0, q0)), at(u1, s * (w + 0.35), lerp(lo1, y1, q0)), at(u1, s * (w + 0.35), lerp(lo1, y1, q1)), at(u0, s * (w + 0.35), lerp(lo0, y0, q1))];
            B.face(...(s > 0 ? f : f.reverse()), rng.pick(cs).map((v) => v * rng.range(0.8, 1.05)));
          }
        }
        B.face(at(u0, -w, arch(u0)), at(u1, -w, arch(u1)), at(u1, w, arch(u1)), at(u0, w, arch(u0)), cs[2].map((v) => v * 0.5));
      }
      this.group.add(mesh(B));
      const ms = [], cols = [];
      for (const s of [-1, 1]) {
        const p0 = at(-e - 0.8, s * (w + 0.1), 0), p1 = at(e + 0.8, s * (w + 0.1), 0);
        wallStones([[p0[0], p0[2]], [p1[0], p1[2]]], (x, z) => {
          const u = (x - b.x) * b.c + (z - b.z) * b.s;
          return land.deck(b, Math.max(-e, Math.min(e, u))) - 0.08;
        }, rng, { h: 0.7, w: 0.42 }, ms, cols);
      }
      this.group.add(wallMesh([ms, cols]));
      return;
    }
    const wood = ['#75583a', '#86684a', '#64492f'].map((h) => rgb(h)), n = Math.round(b.len / 0.42);
    for (let i = 0; i < n; i++) {
      const u0 = lerp(-e, e, i / n) + 0.02, u1 = lerp(-e, e, (i + 1) / n) - 0.03, y = land.deck(b, (u0 + u1) / 2), o = rng.range(-0.08, 0.08), c = rng.pick(wood);
      const A = at(u0, -w + o, y), D = at(u1, -w + o, y), E = at(u1, w + o, y), F = at(u0, w + o, y), dn = (p) => [p[0], p[1] - 0.12, p[2]];
      B.face(F, E, D, A, c); B.face(dn(F), dn(E), E, F, c); B.face(A, D, dn(D), dn(A), c); B.face(D, E, dn(E), dn(D), c); B.face(F, A, dn(A), dn(F), c);
    }
    for (const q of [-1, 1]) { // a footing of stone on either bank, for the beams to lie on
      const cs = ['#8b897d', '#9b9789', '#7a7a72'].map((h) => rgb(h)), y = land.deck(b, e * q) - 0.13, k = 6;
      for (let i = 0; i < k; i++) {
        const v0 = lerp(-w - 0.3, w + 0.3, i / k), v1 = lerp(-w - 0.3, w + 0.3, (i + 1) / k) - 0.03, a = q * e - 0.75, z = q * e + rng.range(0.1, 0.24), c = rng.pick(cs).map((n) => n * rng.range(0.85, 1.05));
        const T = y - rng.range(0, 0.04), L = y - 1.5, [u0, u1] = [Math.min(a, z), Math.max(a, z)];
        const top = [at(u0, v1, T), at(u1, v1, T), at(u1, v0, T), at(u0, v0, T)], low = [at(u0, v1, L), at(u1, v1, L), at(u1, v0, L), at(u0, v0, L)];
        B.face(...top, c);
        for (let j = 0; j < 4; j++) B.face(low[j], low[(j + 1) % 4], top[(j + 1) % 4], top[j], c.map((n) => n * 0.85));
      }
    }
    for (const s of [-1, 1]) {
      B.tube([at(-e, s * w * 0.7, land.deck(b, -e) - 0.3), at(0, s * w * 0.7, land.deck(b, 0) - 0.3), at(e, s * w * 0.7, land.deck(b, e) - 0.3)].map((p) => [...p, 0.16]), 6, wood[2]);
      const np = 5;
      for (let i = 0; i <= np; i++) {
        const u = lerp(-e + 0.2, e - 0.2, i / np), y = land.deck(b, u), p = at(u, s * w, y);
        B.tube([[p[0], y - 0.5, p[2], 0.09], [p[0], y + 1.15, p[2], 0.08], [p[0], y + 1.18, p[2], 0.01]], 6, wood[2]);
      }
      for (const q of [0.55, 1.02]) {
        const pts = [];
        for (let i = 0; i <= 6; i++) { const u = lerp(-e + 0.1, e - 0.1, i / 6); pts.push([...at(u, s * w, land.deck(b, u) + q), 0.055]); }
        B.tube(pts, 5, wood[1]);
      }
    }
    this.group.add(mesh(B));
  }

  #lighthouse(x, z) {
    const b = new Builder({ aGlow: 1 }), y = this.land.height(x, z), white = rgb('#efece2'), red = rgb('#b8412f');
    const sec = [[0, 2.3], [3.2, 2.05], [6.4, 1.8], [9.6, 1.55], [11.5, 1.45]];
    for (let i = 0; i < sec.length - 1; i++) b.tube([[x, y + sec[i][0] - (i ? 0 : 1), z, sec[i][1]], [x, y + sec[i + 1][0], z, sec[i + 1][1]]], 18, i === 1 || i === 3 ? red : white);
    b.tube([[x, y + 11.5, z, 1.45], [x, y + 11.6, z, 2.0], [x, y + 11.85, z, 2.0], [x, y + 11.9, z, 1.0]], 18, rgb('#4a4d4e'));
    b.tube([[x, y + 11.9, z, 0.95], [x, y + 13.4, z, 0.95]], 12, rgb('#f8e8b8'), { aGlow: 2.5 });
    b.tube([[x, y + 13.4, z, 1.25], [x, y + 14.3, z, 0.3], [x, y + 14.7, z, 0.05]], 12, red);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; b.tube([[x + Math.cos(a) * 1.9, y + 11.8, z + Math.sin(a) * 1.9, 0.04], [x + Math.cos(a) * 1.9, y + 12.7, z + Math.sin(a) * 1.9, 0.04]], 4, white); }
    b.tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return [x + Math.cos(a) * 1.9, y + 12.7, z + Math.sin(a) * 1.9, 0.04]; }), 4, white);
    b.box(x + 1.9, y - 0.2, z - 0.5, x + 2.32, y + 1.9, z + 0.5, rgb('#2f5b6d'));
    this.group.add(mesh(b));
    // two soft light beams
    const g = new THREE.BufferGeometry(), pos = [], al = [], idx = [];
    for (const s of [0, Math.PI]) {
      const o = pos.length / 3;
      for (const [d, w] of [[1, 0.5], [75, 9]]) for (const v of [-1, 0, 1]) { pos.push(Math.cos(s) * d, v * w * 0.35, Math.sin(s) * d); al.push(d > 9 ? 0 : v ? 0 : 1); }
      idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(al, 1));
    g.setIndex(idx);
    this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uGrade: G.uGrade }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aA; varying float vA; void main(){ vA=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(vec3(1.0,0.86,0.58)*vA*vA*0.42*uGrade.w,1.0); }',
    }));
    this.beam.position.set(x, y + 12.6, z);
    this.beam.renderOrder = 6;
    this.beam.frustumCulled = false;
    this.group.add(this.beam);
  }

  /** Upturned currach on the strand, tarred black as they are in Connemara. */
  #currach(q) {
    const b = new Builder({ aGlow: 1 }), n = 12, tar = rgb('#4b5257'), rib = rgb('#8d6d48'), rows = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(-2.7, 2.7, t), w = 0.62 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.55, k = 0.62 + (t > 0.8 ? -(t - 0.8) * 1.6 : 0);
      rows.push(Array.from({ length: 9 }, (_, j) => { const a = (j / 8) * Math.PI; return b.vert([x, Math.sin(a) * k + 0.1, Math.cos(a) * w], [0, Math.sin(a), Math.cos(a)], j === 0 || j === 8 ? rib : tar.map((v) => v * (0.62 + 0.75 * Math.sin(a) ** 2) * (i % 2 ? 0.8 : 1.12))); }));
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) b.quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
    for (const e of [0, 8]) b.tube(rows.map((_, i) => { const t = i / n, w = 0.64 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.55; return [lerp(-2.7, 2.7, t), 0.12, e ? -w : w, 0.05]; }), 5, rib); // gunwales
    b.tube([[-2.6, 0.62, 0, 0.03], [0, 0.75, 0, 0.035], [1.6, 0.73, 0, 0.03]], 5, rib); // keel
    for (const v of [1.1, 1.35]) { b.tube([[-2, 0.1, v, 0.035], [1.1, 0.12, v + 0.1, 0.035]], 5, rib); b.box(1.1, 0.06, v + 0.03, 2.1, 0.1, v + 0.19, rib); } // the oars
    const m = mesh(b);
    m.position.set(q.x, this.land.height(q.x, q.z), q.z);
    const L = this.land, up = new THREE.Vector3(L.height(q.x - 1, q.z) - L.height(q.x + 1, q.z), 2, L.height(q.x, q.z - 1) - L.height(q.x, q.z + 1)).normalize(); // lies as the ground lies
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, q.yaw, 0.03)));
    this.group.add(m);
  }

  #smoke() {
    const per = 14, n = per * this.smokes.length, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const o = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const s = this.smokes[Math.floor(i / per)]; o.set([...s, (i % per) / per], i * 4); }
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...G, map: { value: makePuffTexture() } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec4 aO; varying vec2 vU; varying float vA; uniform float uTime; uniform vec3 uWind;
        void main(){ float t = fract(aO.w + uTime*0.055); vU = position.xy+0.5;
          vec3 p = aO.xyz + vec3(uWind.x, 0.0, uWind.y)*uWind.z*t*t*11.0 + vec3(sin(t*9.0+aO.w*30.0)*0.35*t, t*6.5, cos(t*7.0+aO.w*20.0)*0.3*t);
          vec4 mv = viewMatrix*vec4(p,1.0); mv.xy += position.xy*(0.6 + t*3.4); vA = smoothstep(0.0,0.08,t)*(1.0-t)*(1.0-t)*0.42; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `varying vec2 vU; varying float vA; uniform sampler2D map; uniform vec3 uFogCol; uniform vec3 uSunCol;
        void main(){ gl_FragColor = vec4(mix(uFogCol, uSunCol*0.5+0.35, 0.35), texture2D(map, vU).a*vA);
          #include <colorspace_fragment>
        }`,
    });
    const mesh2 = new THREE.Mesh(g, m);
    mesh2.frustumCulled = false;
    mesh2.renderOrder = 5;
    this.group.add(mesh2);
  }

  update(dt) {
    if (this.gate) for (const [i, k] of ['y', 'z'].entries()) this.gate.rotation[k] += (this.gateTarget[i] - this.gate.rotation[k]) * damp(1.6, dt);
    if (this.beam) this.beam.rotation.y -= dt * 0.35;
  }
}
