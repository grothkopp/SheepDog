// Sculpts animals from soft blobs: a signed distance field meshed with surface nets.
// Every vertex remembers which body part it came from, so the parts can be animated.
import * as THREE from 'three';
import { noise2, clamp, lerp } from '../core.js';
import { rgb } from '../gfx/geo.js';

/**
 * prims: { a, b?, ra, rb?, r?:[x,y,z], bone, col, k }  capsule from a to b, or ellipsoid when r is given.
 * opts: { cell, fluff, fluffScale, paint(p, col, prim), balls: [{p, r, col, bone}] }
 */
export function sculpt(prims, opts = {}) {
  const { cell = 0.04, fluff = 0, fluffScale = 9, paint, balls = [] } = opts;
  const P = prims.map((p) => ({ k: 0.05, ...p, rgb: Array.isArray(p.col) ? p.col : rgb(p.col), rb: p.rb ?? p.ra }));
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of P) for (const q of [p.a, p.b || p.a]) for (let i = 0; i < 3; i++) {
    const r = p.r ? p.r[i] : Math.max(p.ra, p.rb);
    lo[i] = Math.min(lo[i], q[i] - r - cell * 2);
    hi[i] = Math.max(hi[i], q[i] + r + cell * 2);
  }
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const dist = (p, x, y, z) => {
    if (p.r) {
      const ex = (x - p.a[0]) / p.r[0], ey = (y - p.a[1]) / p.r[1], ez = (z - p.a[2]) / p.r[2];
      const l = Math.hypot(ex, ey, ez), g = Math.hypot(ex / p.r[0], ey / p.r[1], ez / p.r[2]) || 1e-6;
      return (l * (l - 1)) / g;
    }
    const b = p.b || p.a, bx = b[0] - p.a[0], by = b[1] - p.a[1], bz = b[2] - p.a[2], px = x - p.a[0], py = y - p.a[1], pz = z - p.a[2];
    const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1));
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(p.ra, p.rb, t);
  };
  const f = (x, y, z) => {
    let d = 1e9;
    for (const p of P) {
      let e = dist(p, x, y, z);
      if (p.fluff !== 0 && fluff) {
        const m = fluff * (p.fluff ?? 1);
        e -= m * (noise2(x * fluffScale + z * 3.1, y * fluffScale + z * fluffScale) - 0.45) * 2;
      }
      const h = clamp(0.5 + (0.5 * (d - e)) / p.k);
      d = d === 1e9 ? e : lerp(d, e, h) - p.k * h * (1 - h);
    }
    return d;
  };
  const [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);

  const vid = new Int32Array(V.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0;
    const edge = (a, b, ax, ay, az, dx, dy, dz) => {
      if (a < 0 !== b < 0) { const t = a / (a - b); x += ax + dx * t; y += ay + dy * t; z += az + dz * t; c++; }
    };
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => V[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]);
    edge(v[0], v[1], 0, 0, 0, 1, 0, 0); edge(v[2], v[3], 0, 1, 0, 1, 0, 0); edge(v[4], v[5], 0, 0, 1, 1, 0, 0); edge(v[6], v[7], 0, 1, 1, 1, 0, 0);
    edge(v[0], v[2], 0, 0, 0, 0, 1, 0); edge(v[1], v[3], 1, 0, 0, 0, 1, 0); edge(v[4], v[6], 0, 0, 1, 0, 1, 0); edge(v[5], v[7], 1, 0, 1, 0, 1, 0);
    edge(v[0], v[4], 0, 0, 0, 0, 0, 1); edge(v[1], v[5], 1, 0, 0, 0, 0, 1); edge(v[2], v[6], 0, 1, 0, 0, 0, 1); edge(v[3], v[7], 1, 1, 0, 0, 0, 1);
    if (!c) continue;
    vid[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = V[at(i, j, k)] < 0;
    if (a !== V[at(i + 1, j, k)] < 0) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !a);
    if (a !== V[at(i, j + 1, k)] < 0) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !a);
    if (a !== V[at(i, j, k + 1)] < 0) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !a);
  }

  const count = pos.length / 3, nor = [], col = [], b0 = [], b1 = [], w0 = [];
  const e = cell * 0.5;
  for (let q = 0; q < count; q++) {
    const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...g) || 1;
    nor.push(g[0] / l, g[1] / l, g[2] / l);
    // colour and skin weights from the nearest parts
    let A = null, B = null, da = 1e9, db = 1e9;
    for (const p of P) {
      const d = dist(p, x, y, z);
      if (d < da) { if (A && A.bone !== p.bone) { B = A; db = da; } A = p; da = d; } else if (d < db && p.bone !== A.bone) { B = p; db = d; }
    }
    const s = B ? clamp(0.5 + (0.5 * (db - da)) / (A.blend ?? 0.07)) : 1;
    b0.push(A.bone); b1.push(B ? B.bone : A.bone); w0.push(s);
    let c = A.rgb;
    if (paint) c = paint([x, y, z], c, A) || c;
    col.push(...c);
  }
  for (const s of balls) {
    const g = new THREE.IcosahedronGeometry(s.r, 1), gp = g.attributes.position, o = pos.length / 3, c = rgb(s.col);
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i);
      pos.push(s.p[0] + x, s.p[1] + y, s.p[2] + z);
      nor.push(x / s.r, y / s.r, z / s.r);
      col.push(...c); b0.push(s.bone); b1.push(s.bone); w0.push(1);
      idx.push(o + i);
    }
  }
  const g = new THREE.BufferGeometry(), total = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.userData = { b0, b1, w0, total };
  return g;
}

/** Bones as real skinning attributes, for the dog. */
export function skinned(g) {
  const { b0, b1, w0, total } = g.userData, si = new Uint16Array(total * 4), sw = new Float32Array(total * 4);
  for (let i = 0; i < total; i++) {
    si[i * 4] = b0[i]; si[i * 4 + 1] = b1[i];
    sw[i * 4] = w0[i]; sw[i * 4 + 1] = 1 - w0[i];
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}

/** Part id and weight as plain attributes, for instanced herds. */
export function parted(g) {
  const { b0, b1, w0, total } = g.userData, a = new Float32Array(total * 2);
  for (let i = 0; i < total; i++) {
    // limbs win over body; the weight says how much they do
    const limb = b0[i] ? b0[i] : b1[i];
    a[i * 2] = limb;
    a[i * 2 + 1] = b0[i] ? w0[i] : 1 - w0[i];
  }
  g.setAttribute('aPart', new THREE.BufferAttribute(a, 2));
  return g;
}
