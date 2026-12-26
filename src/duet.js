// The first meeting with Bailey: one dog on guard shuts a gap, first against us, then for us. Two small steps, nobody
// is held up: who drives on with Pip instead, or skips it, simply has Bailey running along.
import { GUARD } from './sim/dog.js';

export class Duet {
  constructor(game) {
    this.game = game;
    const { land, mate } = game, l = (this.lure = land.level.lure);
    [mate.x, mate.z] = l.gap;
    mate.y = land.ground(mate.x, mate.z);
    mate.settle();
    mate.post = 1; mate.pose = 'lie'; mate.idle = 9;
    this.bailey = mate;
    this.home = [game.dog.x, game.dog.z];
    this.waits = true; // the dog not led stays where he is for now
    this.#to('look');
  }
  #to(step) { this.step = step; this.t = 0; }
  pushed() {}
  /** Sunshine on the place that is meant. */
  get spot() { const [x, z] = this.lure.gap; return this.step === 'shut' ? { x, z, r: 3.6 } : null; }

  /** Returns what to say and how far along we are, or null when it is over. */
  update(dt) {
    const { game, bailey, lure } = this, { dog, flock } = game, dogs = [game.dog, game.mate], gap = Math.hypot(bailey.x - lure.gap[0], bailey.z - lure.gap[1]);
    this.t += dt;
    if (this.step === 'look') {
      if (this.t > 0.6 && !this.seen) { this.seen = true; game.rig.glance = { s: bailey, t: 0 }; }
      if (dog === bailey) this.#to('aside');
      else if (this.t > 60 || Math.hypot(dog.x - this.home[0], dog.z - this.home[1]) > 40) return null; // would rather go on with Pip
    } else if (this.step === 'aside') {
      if (gap > GUARD && !flock.shut(dogs)) { flock.outing = true; this.#to('out'); }
    } else if (this.step === 'out') {
      const left = flock.sheep.filter((s) => s.inside).length;
      if ((left < 3 && this.t > 3) || this.t > 26) this.#to('shut');
    } else if (this.step === 'shut') {
      if (flock.shut(dogs)) { this.#to('done'); game.audio.chime(2); }
      else if (this.t > 90) return null;
    } else if (this.t > 6.5) return null;
    return { key: `duet-${this.step}`, n: { look: 0, aside: 1, out: 2, shut: 2, done: 3 }[this.step], over: this.step === 'done', face: this.step === 'look' };
  }

  /** Over or skipped: nobody stays behind on guard unless he has been set down on purpose. */
  end() { if (this.step !== 'done') this.bailey.guard = false; this.game.flock.outing = true; }
}
