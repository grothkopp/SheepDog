// Small math + random helpers shared by simulation and graphics (no three.js here).

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent smoothing factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const TAU = Math.PI * 2;
export const angleDelta = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

/** Deterministic random generator (mulberry32). */
export function makeRng(seed) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(r.range(a, b + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}

const hash2 = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Value noise in 0..1. */
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y);
    n += a;
    const nx = x * 1.6 + y * 1.2 + 17.3;
    y = -x * 1.2 + y * 1.6 + 9.1;
    x = nx;
    a *= 0.5;
  }
  return s / n;
}

/** Ridged noise, for mountains. */
export function ridged(x, y, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(noise2(x, y) * 2 - 1);
    s += a * r * r;
    n += a;
    const nx = x * 1.6 + y * 1.2 + 31.7;
    y = -x * 1.2 + y * 1.6 + 5.3;
    x = nx;
    a *= 0.5;
  }
  return s / n;
}

/** Closest point on a polyline. Returns distance, arc fraction and signed side. */
export function polyDist(pts, x, z, out = {}) {
  let best = Infinity, bi = 0, bt = 0, side = 1;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1];
    const dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const ex = x - ax - dx * t, ez = z - az - dz * t;
    const d = ex * ex + ez * ez;
    if (d < best) {
      best = d; bi = i; bt = t;
      side = dx * ez - dz * ex >= 0 ? 1 : -1;
    }
  }
  out.d = Math.sqrt(best);
  out.i = bi;
  out.t = bt;
  out.f = (bi + bt) / (pts.length - 1);
  out.side = side;
  return out;
}

/** Catmull-Rom resampling of control points to an evenly spaced polyline. */
export function spline(ctrl, step = 2, closed = false) {
  const n = ctrl.length;
  const P = (i) => (closed ? ctrl[(i + n) % n] : ctrl[clamp(i, 0, n - 1)]);
  const raw = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let k = 0; k < 16; k++) {
      const t = k / 16, t2 = t * t, t3 = t2 * t;
      const q = [0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t
        + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2
        + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3));
      raw.push(q);
    }
  }
  raw.push([...P(closed ? 0 : n - 1)]);
  const out = [raw[0]];
  let acc = 0;
  for (let i = 1; i < raw.length; i++) {
    let [ax, az] = raw[i - 1];
    const [bx, bz] = raw[i];
    let len = Math.hypot(bx - ax, bz - az);
    while (acc + len >= step) {
      const t = (step - acc) / len;
      ax += (bx - ax) * t; az += (bz - az) * t;
      out.push([ax, az]);
      len = Math.hypot(bx - ax, bz - az);
      acc = 0;
    }
    acc += len;
  }
  if (acc > step * 0.3) out.push(raw[raw.length - 1]);
  return out;
}

export function inPoly(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
