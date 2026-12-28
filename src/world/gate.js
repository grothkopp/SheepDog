// The gate of the day: stands open until everybody is in, then swings shut, and waits for anyone in its way.
import { damp, TAU } from '../core.js';

export class Gate {
  constructor(land) {
    const g = land.goal, [A, B] = [g.hinge, g.latch], L = Math.hypot(B[0] - A[0], B[1] - A[1]) - 0.15, y = land.height(...A);
    const to = (x, z) => [Math.atan2(-(z - A[1]), x - A[0]), Math.atan2(land.height(x, z) - y, L)]; // direction, and tilt with the ground
    this.land = land;
    this.shut = to(...B);
    this.open = to(g.leaf[2], g.leaf[3]);
    const side = Math.sign((B[0] - A[0]) * g.out[1] - (B[1] - A[1]) * g.out[0]) || 1;
    while ((this.open[0] - this.shut[0]) * -side < 0) this.open[0] -= side * TAU; // it swings outwards, never through the pen
    this.at = [...this.open];
    this.target = this.open;
    this.v = 1;
  }
  close() { this.target = this.shut; this.v = 0; }
  update(dt, dogs) {
    const { at, target: to, land } = this, left = Math.abs(to[0] - at[0]);
    if (to === this.shut && left > 0.03 && dogs.some((d) => land.byGate(d.x, d.z))) { this.v = 0; return; }
    this.v = Math.min(1, this.v + dt * 1.2); // sets off gently
    for (const i of [0, 1]) at[i] += (to[i] - at[i]) * damp(1.6 * this.v, dt);
    if (to === this.shut && left < 0.25) land.shutGate(true);
  }
}
