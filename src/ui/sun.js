// Three little drawings of the sun over the land, one for each time of day. Every line is laid down like a brush
// stroke: it swells, thins out and never quite meets its own beginning. The colour is washed in beside the lines.
import { makeRng, lerp } from '../core.js';

const f = (v) => v.toFixed(1);

/** A stroke along points, thin at both ends, a little unsteady. */
function brush(r, pts, w) {
  const L = [], R = [], n = pts.length;
  pts.forEach(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(n - 1, i + 1)], l = Math.hypot(bx - ax, by - ay) || 1, t = i / (n - 1);
    const h = w * (0.22 + 0.78 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) ** 0.6) * r.range(0.82, 1.18) * 0.5, nx = -(by - ay) / l, ny = (bx - ax) / l;
    L.push([x + nx * h, y + ny * h]);
    R.unshift([x - nx * h, y - ny * h]);
  });
  const p = [...L, ...R], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = mid(p[p.length - 1], p[0]);
  return `M${f(s[0])} ${f(s[1])}${p.map((q, i) => { const m = mid(q, p[(i + 1) % p.length]); return `Q${f(q[0])} ${f(q[1])} ${f(m[0])} ${f(m[1])}`; }).join('')}Z`;
}
const line = (r, a, b, w, bow = 0, n = 6) => brush(r, Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = Math.sin(t * Math.PI) * bow; return [lerp(a[0], b[0], t) + r.range(-0.25, 0.25) - (b[1] - a[1]) * k, lerp(a[1], b[1], t) + r.range(-0.25, 0.25) + (b[0] - a[0]) * k]; }), w);

// where the sun stands, how big it is, and the height of the land under it
const SKY = {
  morning: { x: 21, y: 27, r: 8.4, wash: '#f6b84a', glow: '#f7c9b4', land: (x) => 30 - 4.2 * Math.exp(-(((x - 45) / 11) ** 2)) + 1.2 * Math.sin(x * 0.16), seed: 5 },
  noon: { x: 33, y: 16, r: 7.2, wash: '#f7c325', glow: '#fbe7a0', land: (x) => 36 - 2.6 * Math.exp(-(((x - 16) / 10) ** 2)) + 0.7 * Math.sin(x * 0.2 + 1), seed: 11 },
  afternoon: { x: 42, y: 26.5, r: 9.2, wash: '#ee7d32', glow: '#f3b08a', land: () => 30.5, seed: 8 },
};

/** `painted` drawings are in colour, the others still pencil. `small` shows just the sun and the line under it. */
export function sunDrawing(time, painted, small = false) {
  const S = SKY[time], r = makeRng(S.seed), ink = [], up = (x, y) => y < S.land(x) - 0.6;
  // the disc, one and a bit turns of the wrist; only what stands above the land
  const from = time === 'noon' ? -2.2 : null, disc = [];
  if (from !== null) for (let i = 0; i <= 26; i++) { const a = from + (i / 26) * 6.75, q = S.r * (1 + 0.05 * Math.sin(a * 2 + 1) + i * 0.0022); disc.push([S.x + Math.cos(a) * q, S.y + Math.sin(a) * q * 0.97]); }
  else for (let i = 0; i <= 30; i++) { const a = Math.PI * 0.72 + (i / 30) * Math.PI * 1.6, q = S.r * (1 + 0.045 * Math.sin(a * 2)), p = [S.x + Math.cos(a) * q, S.y + Math.sin(a) * q]; if (up(...p)) disc.push(p); }
  ink.push(brush(r, disc, 1.9));
  // rays of uneven length
  const n = time === 'noon' ? 11 : 13;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r.range(-0.1, 0.1) + 0.2, d = S.r + r.range(2.2, 3), e = d + (i % 2 ? r.range(2.4, 3.4) : r.range(4, 5.6)), A = [S.x + Math.cos(a) * d, S.y + Math.sin(a) * d], B = [S.x + Math.cos(a) * e, S.y + Math.sin(a) * e];
    if (up(...A) && up(...B)) ink.push(line(r, A, B, 1.7, r.range(-0.08, 0.08), 3));
  }
  // the land, or in the afternoon the sea with the light lying on it
  if (time === 'afternoon') {
    ink.push(line(r, [5, 31], [59, 30.4], 1.8, 0.004, 12));
    for (const [x, y, l] of [[34, 34, 15], [38, 37.2, 9], [14, 34.4, 8], [22, 37.6, 6]]) ink.push(line(r, [x, y], [x + l, y - 0.3], 1.4, -0.05, 5));
  } else {
    ink.push(brush(r, Array.from({ length: 19 }, (_, i) => { const x = 4 + i * 3.1; return [x, S.land(x) + r.range(-0.3, 0.3)]; }), 2));
    for (const x of time === 'morning' ? [10, 13, 52, 55.5] : [12, 46, 49.5, 53]) ink.push(line(r, [x, S.land(x) + 0.6], [x + r.range(-1, 1.6), S.land(x) - 3], 1.2, 0.12, 3)); // tufts of grass
  }
  if (time === 'noon') ink.push(brush(r, [[47, 13], [49, 10.8], [51.5, 12], [53.5, 9.4], [56.6, 11], [58, 13.4]], 1.5)); // a small cloud
  if (time === 'morning') for (const [x, y] of [[44, 13], [51, 9.5]]) ink.push(brush(r, [[x - 3, y - 1.2], [x - 1.4, y - 1.8], [x, y], [x + 1.6, y - 2], [x + 3.2, y - 1.4]], 1.2)); // two early birds
  // colour, put on quickly: beside the line rather than up to it
  const blob = (x, y, q, k = 0.05) => `M${Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2, s = q * (1 + k * Math.sin(a * 3 + S.seed) + k * Math.sin(a * 4)); return `${f(x + Math.cos(a) * s)} ${f(Math.min(y + Math.sin(a) * s, S.land(x + Math.cos(a) * s) + 0.4))}`; }).join('L')}Z`;
  const wash = painted ? `<path d="${blob(S.x - 0.5, S.y + 0.4, S.r + 5.2, 0.06)}" fill="${S.glow}" opacity=".55"/><path d="${blob(S.x + 0.9, S.y + 0.7, S.r * 0.98)}" fill="${S.wash}"/>` : '';
  return `<svg viewBox="${small ? { morning: '3 6 38 32', noon: '14 5 38 32', afternoon: '24 6 38 32' }[time] : '0 0 64 41'}" aria-hidden="true">${wash}<path d="${ink.join('')}" fill="currentColor"/></svg>`;
}
