// What the sea needs to know about the land: how far to the waterline, beach or rock, open or
// sheltered, how deep. And the swell itself for things that float. Pure data, so node can test it.
import { clamp, smooth, makeRng } from '../core.js';
import { SIZE, HALF } from './land.js';

const N = SIZE;

/** Four long swells out of the west: direction, length and height in metres, speed. */
export const SWELL = [
  [0.72, 0.69, 47, 0.62], [0.93, 0.37, 29, 0.36], [0.42, 0.91, 18.5, 0.21], [0.98, -0.2, 11, 0.12],
].map(([x, z, len, amp]) => { const l = Math.hypot(x, z), k = (Math.PI * 2) / len; return { x: x / l, z: z / l, k, amp, w: Math.sqrt(9.81 * k) * 0.8 }; });

/** Height of the open sea; boats and seals ride on it. Without the gusty differences of the shader. */
export const swellAt = (x, z, t) => SWELL.reduce((h, s) => h + s.amp * 0.9 * Math.sin((s.x * x + s.z * z) * s.k - s.w * t), 0);

/**
 * One cell per metre: r distance to the waterline (negative up the beach), g rock 1 or sand 0,
 * b how open to the swell, a height of the bed.
 */
export function shoreMap(H) {
  const near = new Int32Array(N * N).fill(-1), D = new Float32Array(N * N).fill(1e9);
  const steep = new Float32Array(N * N), wet = (k) => H[k] < 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, a = Math.min(i + 1, N - 1), b = Math.min(j + 1, N - 1);
    if (wet(k) === wet(j * N + a) && wet(k) === wet(b * N + i)) continue;
    near[k] = k; D[k] = 0;
    let top = -9;
    for (let q = -7; q <= 7; q++) for (let p = -7; p <= 7; p++) top = Math.max(top, H[clamp(j + q, 0, N - 1) * N + clamp(i + p, 0, N - 1)]);
    steep[k] = smooth(2.2, 5, top);
  }
  // two sweeps hand the nearest piece of shore from cell to cell
  const ask = (k, i, j, q) => {
    const s = near[q];
    if (s < 0) return;
    const d = Math.hypot((s % N) - i, Math.floor(s / N) - j);
    if (d < D[k]) { D[k] = d; near[k] = s; }
  };
  for (let round = 0; round < 2; round++) {
    for (let j = 1; j < N; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; ask(k, i, j, k - 1); ask(k, i, j, k - N); ask(k, i, j, k - N - 1); ask(k, i, j, k - N + 1); }
    for (let j = N - 2; j >= 0; j--) for (let i = N - 2; i > 0; i--) { const k = j * N + i; ask(k, i, j, k + 1); ask(k, i, j, k + N); ask(k, i, j, k + N + 1); ask(k, i, j, k + N - 1); }
  }
  let dist = new Float32Array(N * N), rock = new Float32Array(N * N), open = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) {
    dist[k] = Math.min(D[k], 90) * (wet(k) ? 1 : -1);
    rock[k] = near[k] < 0 ? 0 : steep[near[k]];
    let hid = 0;
    if (D[k] < 60) { // walk back to where the swell comes from
      const i = k % N, j = Math.floor(k / N);
      for (let s = 4; s < 90; s += 6) { const a = Math.round(i - s * 0.76), b = Math.round(j - s * 0.65); if (a < 0 || b < 0) break; if (H[b * N + a] > 0) hid += s < 14 ? 0 : 1; }
    }
    open[k] = 1 - 0.45 * clamp(hid / 6);
  }
  dist = blur(dist, 2); rock = blur(rock, 3); open = blur(open, 7);
  // swells run ashore on the weather side and only creep round to the lee; in the middle of a
  // bay, where the nearest shore changes sides, no breaker can be born
  const calm = new Float32Array(N * N).fill(1);
  for (let k = N * 2; k < N * (N - 2); k++) {
    if (dist[k] > 60) continue;
    const gx = (dist[k + 2] - dist[k - 2]) / 4, gz = (dist[k + N * 2] - dist[k - N * 2]) / 4, l = Math.hypot(gx, gz);
    calm[k] = (dist[k] > 5 ? smooth(0.35, 0.85, l) : 1) * (0.3 + 0.7 * smooth(-0.75, 0.45, -(gx * 0.72 + gz * 0.69) / (l || 1)));
  }
  const soft = blur(calm, 3);
  for (let k = 0; k < N * N; k++) open[k] *= Math.min(1, soft[k] * 1.15);
  const out = new Float32Array(N * N * 4);
  for (let k = 0; k < N * N; k++) { out[k * 4] = dist[k]; out[k * 4 + 1] = rock[k]; out[k * 4 + 2] = open[k]; out[k * 4 + 3] = H[k]; }
  return out;
}

function blur(A, r) {
  for (let pass = 0; pass < 4; pass++) {
    const B = new Float32Array(A.length), step = pass % 2 ? N : 1, line = pass % 2 ? 1 : N;
    for (let l = 0; l < N; l++) {
      const at = (i) => A[l * line + clamp(i, 0, N - 1) * step];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < N; i++) { B[l * line + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
    A = B;
  }
  return A;
}

/** Places where the swell hits rock and throws up spray, at least `gap` metres apart. */
export function sprayPoints(M, gap = 8, most = 90) {
  const list = [], rng = makeRng(31);
  for (let j = 6; j < N - 6; j++) for (let i = 6; i < N - 6; i++) {
    const k = (j * N + i) * 4;
    if (M[k] > 0.2 && M[k] < 1.6 && M[k + 1] > 0.8 && M[k + 2] > 0.6) {
      const gx = M[k + 4] - M[k - 4], gz = M[k + N * 4] - M[k - N * 4], l = Math.hypot(gx, gz) || 1;
      list.push([i + 0.5 - HALF, j + 0.5 - HALF, gx / l, gz / l]);
    }
  }
  const out = [];
  while (list.length && out.length < most) {
    const [p] = list.splice(Math.floor(rng() * list.length), 1);
    if (out.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > gap)) out.push(p);
  }
  return out;
}
