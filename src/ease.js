// Keeps the picture fluid on any phone, without anybody opening a menu. Eight steps from full
// to frugal: finer pixels go first, then grass, then fresh shadows. What a device settles on is
// remembered by the caller.
import { clamp, lerp } from './core.js';

// resolution, share of the grass, frames between fresh shadows
export const EASE = [[1, 1, 1], [0.88, 1, 2], [0.77, 1, 2], [0.77, 0.7, 2], [0.68, 0.7, 3], [0.6, 0.5, 3], [0.55, 0.35, 4], [0.5, 0.25, 6]];

export class Ease {
  constructor(step = 0) {
    this.step = clamp(Math.round(step) || 0, 0, EASE.length - 1);
    this.reset();
    this.good = 0;      // seconds of steady running at this step
    this.falls = 0;     // how often a finer step turned out too much
    this.low = 0;       // seconds in a row at the very last step and still not fluid
    this.from = null;   // step at which the device began to look capped at 30 pictures a second
    this.capped = false;
  }
  get now() { return EASE[this.step]; }
  reset() { this.dt = 1 / 52; this.t = 0; }

  /** Feed the time of every frame; true when the step has changed. */
  frame(dt) {
    if (dt > 0.2) return false; // a hiccup, not a trend
    this.dt = lerp(this.dt, dt, 0.08);
    this.low = this.step === EASE.length - 1 && this.dt > 1 / 45 ? this.low + dt : 0;
    if ((this.t += dt) < 2) return false;
    this.t = 0;
    const was = this.step, thirty = Math.abs(this.dt - 1 / 30) < 0.003; // a battery saver drops a frame now and then
    if (!thirty) { this.from = null; this.capped = false; }
    if (thirty && this.capped) return false;
    if (thirty && this.from != null && was >= this.from + 3) {
      // three steps and not a hair faster: the phone itself holds it at 30 (battery saver), so keep the beauty
      this.step = this.from;
      this.capped = true;
    } else if (this.dt > 1 / 48) {
      if (thirty && this.from == null) this.from = was;
      this.step = Math.min(EASE.length - 1, was + (this.dt > 1 / 26 ? 2 : 1));
      if (this.tried) this.falls++;
      this.tried = false;
      this.good = 0;
    } else if (this.dt < 1 / 57 && was > 0) {
      this.good += 2;
      if (this.good > 16 * 2 ** this.falls) { this.step--; this.good = 0; this.tried = true; }
    }
    if (this.step === was) return false;
    this.reset();
    return true;
  }
}
