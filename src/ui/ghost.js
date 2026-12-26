// A drawn hand that shows a swipe on the glass: it comes down, sweeps along and leaves a brush stroke behind.
import { clamp, smooth } from '../core.js';

const HAND = 'M15 9.5C14.6 3.4 22.8 3 23 9.2L23.4 25.500C24.300 21.900 30.800 22.300 30.900 26.400C32.400 23.200 38 24.300 37.800 28.200C39.600 26 44 27.200 43.800 31.200L43.300 41.500C42.800 51.800 37.800 57.300 29.300 57.200C21.500 57.100 18.300 53.800 15.200 48.700L7.300 36.300C4.600 31.700 10 28 13.100 32.200L15.700 35.600Z';
export const LONG = 1.75, GO = 0.52; // seconds of one showing, and the moment the dog would hear it

export class Ghost {
  constructor() {
    const box = (this.el = document.createElement('div'));
    box.className = 'ghost';
    box.innerHTML = `<svg aria-hidden="true"><path class="stroke"/><circle r="0"/><g><path d="${HAND}" fill="#fbf9ee" stroke="#22332d" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M31 27.500l.2 7M37.700 29.500l-.1 5.800M23.500 26l.2 8.500" fill="none" stroke="#22332d" stroke-width="1.800" stroke-linecap="round"/></g></svg>`;
    const s = box.firstChild;
    [this.stroke, this.press, this.hand] = s.children;
  }

  /** t: seconds since the start; from, by: in shares of the screen. */
  at(t, from, by) {
    const W = innerWidth, H = innerHeight, on = t >= 0 && t < LONG;
    this.el.classList.toggle('on', on);
    if (!on) return;
    const k = smooth(0.42, 0.92, t), x0 = from[0] * W, y0 = from[1] * H, dx = by[0] * W, dy = by[1] * H, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    const p = (u) => { const b = Math.sin(u * Math.PI) * l * 0.07; return [x0 + dx * u + nx * b, y0 + dy * u + ny * b]; };
    const lift = smooth(1.02, 1.5, t), show = smooth(0, 0.3, t) * (1 - lift), size = H / 390, near = 1 + 0.16 * (1 - smooth(0.05, 0.38, t)) + 0.14 * lift, [x, y] = p(k);
    // the stroke swells towards the finger
    const a = [], b = [], n = 14, tail = smooth(1.05, LONG, t);
    for (let i = 0; i <= n; i++) { const u = (tail + (1 - tail) * (i / n)) * k, [px, py] = p(u), w = (0.8 + 6.5 * (i / n) ** 0.8 * (1 + 0.12 * Math.sin(u * 23))) * size; a.push(`${(px + nx * w).toFixed(1)} ${(py + ny * w).toFixed(1)}`); b.unshift(`${(px - nx * w).toFixed(1)} ${(py - ny * w).toFixed(1)}`); }
    this.stroke.setAttribute('d', k > 0.01 ? `M${a.join('L')}L${b.join('L')}Z` : '');
    this.stroke.style.opacity = 0.85 * (1 - tail);
    const ring = clamp((t - 0.34) / 0.5);
    this.press.setAttribute('cx', x0); this.press.setAttribute('cy', y0); this.press.setAttribute('r', (6 + 22 * ring) * size);
    this.press.style.opacity = ring > 0 ? 0.7 * (1 - ring) : 0;
    this.hand.setAttribute('transform', `translate(${x} ${y}) scale(${1.35 * size * near}) rotate(-14) translate(-19 -6)`);
    this.hand.style.opacity = show;
  }
  off() { this.el.classList.remove('on'); }
}
