// Minimal mesh builder: collects vertices with colour and free extra attributes.
import * as THREE from 'three';
import { TAU } from '../core.js';

const tmp = new THREE.Color();

export class Builder {
  constructor(extra = {}) {
    this.p = []; this.n = []; this.c = []; this.i = [];
    this.extraSize = extra;
    this.extra = Object.fromEntries(Object.keys(extra).map((k) => [k, []]));
  }
  get count() { return this.p.length / 3; }
  vert(p, n, c, ex = {}) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.c.push(c[0], c[1], c[2]);
    for (const k in this.extra) {
      const v = ex[k] ?? new Array(this.extraSize[k]).fill(0);
      this.extra[k].push(...(Array.isArray(v) ? v : [v]));
    }
    return this.count - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  /** Flat-shaded quad from four points (counter-clockwise). */
  face(a, b, c, d, col, ex) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    const k = [a, b, c, d].map((q) => this.vert(q, n, col, ex));
    this.quad(...k);
  }

  /** Box between two corners, optionally transformed by m(point). */
  box(x0, y0, z0, x1, y1, z1, col, m = (p) => p, ex) {
    const P = (x, y, z) => m([x, y, z]);
    const a = P(x0, y0, z0), b = P(x1, y0, z0), c = P(x1, y1, z0), d = P(x0, y1, z0);
    const e = P(x0, y0, z1), f = P(x1, y0, z1), g = P(x1, y1, z1), h = P(x0, y1, z1);
    this.face(e, f, g, h, col, ex); this.face(b, a, d, c, col, ex);
    this.face(a, e, h, d, col, ex); this.face(f, b, c, g, col, ex);
    this.face(h, g, c, d, col, ex); this.face(a, b, f, e, col, ex);
  }

  /** Tapered tube along points [x,y,z,r]. */
  tube(pts, sides, col, ex) {
    const rings = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const ref = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const u = norm(cross(ref, t)), v = cross(t, u);
      const ring = [];
      const cc = typeof col === 'function' ? col(i / (pts.length - 1)) : col;
      for (let s = 0; s <= sides; s++) {
        const q = (s / sides) * TAU, cs = Math.cos(q), sn = Math.sin(q);
        const n = [u[0] * cs + v[0] * sn, u[1] * cs + v[1] * sn, u[2] * cs + v[2] * sn];
        const r = pts[i][3];
        ring.push(this.vert([pts[i][0] + n[0] * r, pts[i][1] + n[1] * r, pts[i][2] + n[2] * r], n, cc, ex));
      }
      rings.push(ring);
    }
    for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) {
      this.quad(rings[i][s], rings[i][s + 1], rings[i + 1][s + 1], rings[i + 1][s]);
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    for (const k in this.extra) g.setAttribute(k, new THREE.Float32BufferAttribute(this.extra[k], this.extraSize[k]));
    g.setIndex(this.i);
    return g;
  }
}

export const norm = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** sRGB hex to linear rgb array. */
export const rgb = (hex, k = 1) => { tmp.set(hex); return [tmp.r * k, tmp.g * k, tmp.b * k]; };
export const glsl = (hex) => { const c = rgb(hex); return `vec3(${c.map((v) => v.toFixed(5)).join(',')})`; };

/** InstancedMesh from a list of matrices (and optional colours). */
export function instanced(geo, mat, mats, colors) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
  m.count = mats.length;
  mats.forEach((q, i) => m.setMatrixAt(i, q));
  if (colors) colors.forEach((c, i) => m.setColorAt(i, tmp.setRGB(...c)));
  if (mats.length) m.computeBoundingSphere();
  return m;
}
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
export function trs(x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
}
