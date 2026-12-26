// The little map of a place, drawn from its own land data, with the three ways of the day on it.
import { TIMES, DAYS } from '../levels/days.js';
import { smooth, clamp, spline } from '../core.js';

const S = 150, CELLS = 150; // metres from the middle to the edge, cells across
/** One ink for each time of day; the rows beside the map wear the same. */
export const INK = { morning: '#c8506e', noon: '#c98a00', afternoon: '#7a4a9c' };
const cache = new Map();

/** Land and sea with a little light from the north-west, as a data URL. */
function relief(place) {
  if (cache.has(place.id)) return cache.get(place.id);
  const c = document.createElement('canvas'), n = CELLS, H = new Float32Array((n + 1) * (n + 1)), snow = place.season === 'winter';
  c.width = c.height = n;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H[j * (n + 1) + i] = place.ground((i / n) * 2 * S - S, (j / n) * 2 * S - S);
  const g = c.getContext('2d'), img = g.createImageData(n, n), land = snow ? [236, 238, 236] : place.season === 'autumn' ? [226, 208, 166] : [217, 222, 178];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * (n + 1) + i, h = H[k], light = clamp((H[k + 1] - h + H[k + n + 1] - h) * 0.07, -0.16, 0.1), q = (j * n + i) * 4, shore = smooth(-5, 0, h);
    const col = h < 0.2 ? [140 + 34 * shore, 172 + 24 * shore, 180 + 20 * shore] : land.map((v) => v * (1 + light - 0.0016 * Math.min(60, h)));
    img.data.set([...col, 255], q);
  }
  g.putImageData(img, 0, 0);
  const url = c.toDataURL();
  cache.set(place.id, url);
  return url;
}

const line = (pts) => pts.map(([x, z], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${z.toFixed(1)}`).join('');

export function drawMap(place) {
  const day = DAYS[place.id], ink = '#4a4a3c';
  const rivers = (place.rivers || []).map((r) => `<path d="${line(spline(r.pts, 6))}" stroke="#7fa9b4" stroke-width="${Math.max(3, r.width)}" stroke-linejoin="round"/>`).join('')
    + [...(place.lakes || []), ...(place.ponds || [])].map((l) => `<ellipse cx="${l.x}" cy="${l.z}" rx="${l.rx * 0.8}" ry="${l.rz * 0.8}" fill="#8db4bd"/>`).join('');
  const roads = (place.paths || []).filter((p) => p.kind !== 'foot').map((p) => `<path d="${line(spline(p.pts, 6))}" stroke="#a08a5c" stroke-width="2.2" stroke-dasharray="5 3"/>`).join('');
  const walls = (place.walls || []).map((w) => `<path d="${line(w.pts)}" stroke="${ink}" stroke-width="1.5" opacity=".55"/>`).join('');
  const woods = (place.trees || []).filter((t) => t.n > 12).map((t) => Array.from({ length: Math.min(16, Math.round(t.n / 3)) }, (_, i) => { // sunflower spread
    const a = i * 2.4, q = Math.sqrt((i + 0.5) / Math.min(16, Math.round(t.n / 3))) * 0.85, x = t.x + Math.cos(a) * q * t.rx, z = t.z + Math.sin(a) * q * (t.rz ?? t.rx);
    return `<path d="M${x.toFixed(1)} ${(z + 5).toFixed(1)}v-4" stroke="${ink}" stroke-width="1.2"/><circle cx="${x.toFixed(1)}" cy="${(z - 2).toFixed(1)}" r="4.2" fill="${place.season === 'autumn' ? '#c98a4a' : '#8aa262'}" opacity=".8"/>`;
  }).join('')).join('');
  const houses = (place.houses || []).map((h) => `<path d="M${h.x - 5} ${h.z + 4}v-6l5-4 5 4v6z" fill="#fbf9ef" stroke="${ink}" stroke-width="1.3"/>`).join('');
  const ways = TIMES.map((t) => {
    const p = spline(day[t].way, 4), [ex, ez] = p[p.length - 1], [bx, bz] = p[Math.max(0, p.length - 3)], a = (Math.atan2(ez - bz, ex - bx) * 180) / Math.PI, [sx, sz] = p[0];
    return `<path d="${line(p)}" stroke="#fdfbf2" stroke-width="8.5" opacity=".75"/><path d="${line(p)}" stroke="${INK[t]}" stroke-width="4.4"/><circle cx="${sx}" cy="${sz}" r="6" fill="#fdfbf2" stroke="${INK[t]}" stroke-width="3.4"/><path d="M-9 -8L4 0L-9 8" stroke="${INK[t]}" stroke-width="4.6" transform="translate(${ex.toFixed(1)} ${ez.toFixed(1)}) rotate(${a.toFixed(0)})"/>`;
  }).join('');
  return `<svg viewBox="-150 -146 300 292" aria-hidden="true"><image href="${relief(place)}" x="${-S}" y="${-S}" width="${2 * S}" height="${2 * S}" preserveAspectRatio="none"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">${rivers}${roads}${walls}${woods}${houses}${ways}</g></svg>`;
}
