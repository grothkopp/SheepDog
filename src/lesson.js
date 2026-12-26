// The first few minutes with Pip: a hand shows a swipe and he runs, then the player tries, then they go somewhere
// together. Nobody is held up: swiping goes straight on, and the whole thing can be skipped.
import { GO, LONG } from './ui/ghost.js';
import { Land } from './world/land.js';
import { smooth } from './core.js';

// places on the screen on purpose far apart, since anywhere will do
const SHOW = [{ from: [0.16, 0.66], by: [0.2, -0.02] }, { from: [0.86, 0.5], by: [-0.2, 0.05] }, { from: [0.4, 0.74], by: [0.16, -0.16] }, { from: [0.62, 0.36], by: [-0.17, 0.1] }];

export class Lesson {
  constructor(game, direct) {
    this.game = game;
    this.direct = direct;
    this.spot = null;
    this.n = 0;
    this.pushes = [];
    this.home = [game.dog.x, game.dog.z];
    this.#to(direct ? 'watch' : 'try');
  }
  #to(step) { this.step = step; this.t = 0; }

  /** The player has given Pip a push. */
  pushed(x, z) {
    const last = this.pushes.at(-1);
    this.pushes.push([x, z]);
    if (this.step === 'watch' || this.step === 'try') this.#to('more');
    else if (this.step === 'more' && this.t > 0.5 && (x * last[0] + z * last[1] < 0.6 || this.pushes.length > 3)) this.#to('run');
  }

  /** The hand on the glass, and Pip doing as it says. */
  #ghost(dt, wait, react = true) {
    const { ui, dog, rig } = this.game, was = this.g ?? -wait;
    this.g = was + dt;
    const s = SHOW[this.n % SHOW.length];
    ui.ghost.at(this.g, s.from, s.by);
    if (react && was < GO && this.g >= GO) { const [x, z] = rig.onGround(s.by[0] * innerWidth, s.by[1] * innerHeight, dog), l = Math.hypot(x, z); dog.push(x / l, z / l, 6.2, 7.5, true); }
    if (this.g > LONG + 0.9) { this.g = -wait; this.n++; }
  }

  /** Returns what to say and how far along we are, or null when it is over. */
  update(dt) {
    const { ui, dog, land, flock, audio, input } = this.game;
    this.t += dt;
    if (flock.home > 0) return null; // got there without us
    const busy = Boolean(input.hand?.on) || dog.speed > 0.6;
    if (this.step === 'watch') {
      this.#ghost(dt, 0.5);
      if (this.n >= 2) { this.#to('try'); this.g = undefined; ui.ghost.off(); }
    } else if (this.step === 'try' && this.direct) {
      if (this.t > 5) this.#ghost(dt, 2.4); // still unsure: once more
    } else if (this.step === 'try') {
      if (Math.hypot(dog.x - this.home[0], dog.z - this.home[1]) > 4) this.#to('run');
    } else {
      ui.ghost.off();
      if (this.step === 'more' && this.t > 14) this.#to('run');
      if (this.step === 'run' && (this.t > 1.6 && !busy || this.t > 4)) { this.spot = this.#place(); this.#to(this.spot ? 'spot' : 'good'); }
      if (this.step === 'spot') {
        const d = Math.hypot(dog.x - this.spot.x, dog.z - this.spot.z);
        this.in = d < this.spot.r ? (this.in || 0) + dt : 0;
        if (this.in > 0.35 && (dog.speed < 2.5 || this.in > 0.6)) { dog.halt(); dog.petted = 2; audio.chime(2); audio.bark(dog, true); this.spot = null; this.#to('good'); }
        else if (d > 34 || this.t > 45) { this.spot = this.#place(); this.t = 0; }
      }
      if (this.step === 'good' && this.t > 3) return null;
    }
    return { key: this.step === 'run' ? 'more' : this.step === 'try' && !this.direct ? this.game.moveHint : this.step, n: { watch: 0, try: 0, more: 1, run: 1, spot: 2, good: 3 }[this.step] };
  }

  /** Open grass in the picture, a short run away and not among the sheep. */
  #place() {
    const { dog, land, flock, rig } = this.game, o = {};
    let best = null, q = 0;
    for (let i = 0; i < 60; i++) {
      const a = i * 2.4, d = 12 + (i % 5) * 1.6, x = dog.x + Math.cos(a) * d, z = dog.z + Math.sin(a) * d;
      if (!Number.isFinite(land.goalDist(x, z)) || land.water(x, z) > land.ground(x, z)) continue;
      let clear = 9;
      for (let k = 1; k <= 8; k++) clear = Math.min(clear, Land.field(land.dogField, dog.x + ((x - dog.x) * k) / 8, dog.z + ((z - dog.z) * k) / 8, o).d);
      if (clear < 1.6 || land.slope(x, z) > 0.2) continue;
      for (let k = 0; k < 8; k++) { const px = x + Math.cos(k * 0.785) * 6, pz = z + Math.sin(k * 0.785) * 6; if (land.water(px, pz) > land.ground(px, pz)) clear = 0; }
      if (!clear) continue; // not on the bank
      const v = rig.project(x, land.ground(x, z), z), sheep = Math.min(...flock.sheep.map((s) => Math.hypot(s.x - x, s.z - z)));
      if (v.z > 1 || Math.abs(v.x) > 0.72 || v.y < -0.5 || v.y > 0.62) continue;
      const w = smooth(6, 16, sheep) * 2 + smooth(1.6, 4, clear) + Math.abs(v.x) * 0.6 + (v.y > -0.3 ? 0.4 : 0);
      if (w > q) { q = w; best = { x, z, r: 3.2 }; }
    }
    return best;
  }
}
