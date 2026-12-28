// The leap of a dog. None of the bought jumps stretches out, so it is made from the gallop, which is a leap itself:
// the hind legs push off, he flies with the forelegs reaching ahead and the hind legs trailing, the forelegs touch
// down first and give way under his weight, and the hind legs swing in below him.
import { lerp, clamp, smooth, angleDelta } from '../core.js';

const FRAMES = 12, DIP = 0.3, LOW = 0.2; // frames in one stride of the gallop; seconds until a landing is absorbed; lowest height of the shoulders
// directions of the bones at full stretch, in degrees from straight down, forwards positive
const REACH = [['hip_f', 58], ['thigh_f', 34], ['leg_f', 80], ['shin_f', 66]], TRAIL = [['hip_b', -66], ['thigh_b', -42], ['leg_b', -88], ['shin_b', -78]];
const NEXT = { hip_f: 'thigh_f', thigh_f: 'leg_f', leg_f: 'shin_f', shin_f: 'foot_f', hip_b: 'thigh_b', thigh_b: 'leg_b', leg_b: 'shin_b', shin_b: 'foot_b' };

/** Which moment of the stride belongs to which moment of the leap, in frames of the fast gallop. */
export const stride = ({ hop, gather }) => (hop <= 0 ? lerp(4, 7.2, gather)
  : hop < 0.16 ? lerp(7.2, 10.5, hop / 0.16)
  : hop < 0.9 ? lerp(10.5, 12.9, (hop - 0.16) / 0.74) : lerp(12.9, 13.6, (hop - 0.9) / 0.1)) / FRAMES;

export class Leap {
  constructor(pack) {
    const n = pack.count, id = pack.id;
    this.below = pack.bones.map((_, b) => { const l = []; for (let q = b; q < n; q++) { let p = q; while (p > b) p = pack.bones[p].parent; if (p === b) l.push(q); } return l; });
    this.sides = ['.L', '.R'].map((s) => ({ reach: REACH.map(([b, a]) => [id[b + s], id[NEXT[b] + s], a]), trail: TRAIL.map(([b, a]) => [id[b + s], id[NEXT[b] + s], a]) }));
    this.neck = id.neck;
  }

  /** Works on the solved bones W; size: metres per unit of the model. */
  pose(W, { hop, gather, landed, air }, size) {
    const up = hop > 0, l = up ? 0 : clamp(landed / DIP), after = !up && landed < DIP;
    if (!up && !after && gather <= 0) return;
    // nose up to take off, nose down to come down
    const pitch = up ? 0.42 * smooth(-0.1, 0.14, hop) - 0.78 * smooth(0.2, 0.98, hop) : after ? -0.36 * (1 - smooth(0, 1, l)) : 0.14 * smooth(0.4, 1, gather);
    // crouched before, and again when his weight comes down on the forelegs
    const sink = up ? 0.05 * (1 - smooth(0, 0.1, hop)) : after ? 0.045 * Math.sin(Math.PI * Math.sqrt(l)) : 0.05 * smooth(0, 0.8, gather);
    const reach = up ? smooth(0.08, 0.34, hop) * (1 - smooth(0.74, 0.96, hop)) : 0, trail = up ? smooth(0.03, 0.2, hop) * (1 - 0.6 * smooth(0.8, 1, hop)) : after ? 0.4 * (1 - smooth(0, 0.35, l)) : 0;
    this.sides.forEach((s, i) => {
      const apart = i ? 5 : -5; // never both legs exactly alike
      if (reach > 0) for (const [b, c, a] of s.reach) this.#aim(W, b, c, a + apart, reach);
      if (trail > 0) for (const [b, c, a] of s.trail) this.#aim(W, b, c, a + apart, trail);
    });
    this.#turn(W, 0, pitch, up || after ? lerp(-0.12, 0.08, up ? hop : 1) : -0.2, 0.34);
    this.#turn(W, this.neck, -pitch * 0.55); // the eyes stay on where he is going
    const floor = 0.022 - air / size, chest = Math.min(...this.sides.map((s) => W[s.reach[1][0] * 12 + 7])) - sink - floor;
    const down = sink - Math.max(0, LOW - chest); // as deep as the forelegs can fold, not deeper
    for (let k = 7; k < W.length; k += 12) W[k] -= down;
    for (const s of this.sides) { this.#stand(W, s.reach, floor, -1); this.#stand(W, s.trail, floor, 1); }
  }

  /** Turns a bone and all that hangs on it, nose up positive, about its joint or the point x, y. */
  #turn(W, b, a, x = W[b * 12 + 3], y = W[b * 12 + 7]) {
    const c = Math.cos(a), s = Math.sin(a);
    for (const q of this.below[b]) {
      const w = q * 12;
      for (let i = 0; i < 4; i++) {
        const X = W[w + i] - (i === 3 ? x : 0), Y = W[w + 4 + i] - (i === 3 ? y : 0);
        W[w + i] = c * X - s * Y + (i === 3 ? x : 0); W[w + 4 + i] = s * X + c * Y + (i === 3 ? y : 0);
      }
    }
  }
  #aim(W, b, next, degrees, k) {
    const now = Math.atan2(W[next * 12 + 3] - W[b * 12 + 3], W[b * 12 + 7] - W[next * 12 + 7]);
    this.#turn(W, b, angleDelta(now, degrees * Math.PI / 180) * k);
  }
  /** A foot that would sink into the ground: the leg gives way until it stands on it. side: the way the upper joint bends. */
  #stand(W, leg, floor, side) {
    const [, [a, b], [, c], [, f]] = leg, X = (q) => W[q * 12 + 3], Y = (q) => W[q * 12 + 7], low = floor - Y(f);
    if (low <= 0) return;
    const p = Math.hypot(X(b) - X(a), Y(b) - Y(a)), q = Math.hypot(X(c) - X(b), Y(c) - Y(b)), dx = X(c) - X(a), dy = Y(c) + low - Y(a);
    const d = clamp(Math.hypot(dx, dy), Math.abs(p - q) + 0.01, p + q - 0.001), to = Math.atan2(dx, -dy);
    const bend = Math.acos(clamp((p * p + d * d - q * q) / (2 * p * d), -1, 1)), cx = X(a) + Math.sin(to) * d, cy = Y(a) - Math.cos(to) * d;
    this.#aim(W, a, b, (to + side * bend) * 180 / Math.PI, 1);
    this.#turn(W, b, angleDelta(Math.atan2(X(c) - X(b), Y(b) - Y(c)), Math.atan2(cx - X(b), Y(b) - cy)));
  }
}
