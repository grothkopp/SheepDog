// Pip. Runs the way that was swiped, at the pace it was swiped. Can also be sent to a point:
// near means creep, far means run, and like a real collie the dog then swings around the flock instead of ploughing through it.
import { clamp, lerp, smooth, damp, angleDelta } from '../core.js';
import { Land } from '../world/land.js';

export const DOG = { creep: 1.7, trot: 5.2, run: 10.2 };

export class Dog {
  constructor(land, x, z, pace = 1) {
    this.land = land;
    this.pace = pace;
    Object.assign(this, { x, z, y: land.ground(x, z), vx: 0, vz: 0, heading: -Math.PI / 2, speed: 0, turn: 0, phase: 0 });
    this.target = null;      // {x, z}
    this.path = [];          // swiped way still ahead: {x, z, v}, v in m/s
    this.held = false;       // finger still down
    this.idle = 0;           // seconds without anything to do
    this.pose = 'stand';     // stand, lie, sit
    this.pressure = 0.4;
    this.hop = 0;            // 0..1 progress of a wall jump
    this.air = 0;
    this.swim = 0;
    this.barkT = 9;
    this.wag = 0;
    this.gaze = null;        // point of interest for the head
    this.events = [];
  }

  /** gain 0..1: how eager; derived from finger distance by the caller, or null for automatic. */
  go(x, z, held) {
    this.path.length = 0;
    this.target = { x, z };
    this.held = held;
    this.idle = 0;
  }
  /** Add a step (dx, dz in metres) to the end of the way, to be run at v m/s. */
  step(dx, dz, v) {
    const p = this.path, e = p.at(-1) || this, l = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(l / 1.2));
    if (!p.length) this.lagT = 0;
    for (let i = 1; i <= n; i++) p.push({ x: e.x + (dx * i) / n, z: e.z + (dz * i) / n, v });
    this.idle = 0;
  }
  halt() { this.path.length = 0; this.target = null; }
  release() { this.held = false; }
  bark() {
    if (this.barkT < 0.45) return false;
    this.barkT = 0;
    this.idle = Math.min(this.idle, 0.5);
    return true;
  }

  update(dt, flock, finished = false) {
    const land = this.land, o = this._o || (this._o = {});
    this.barkT += dt;
    let want = 0, dx = 0, dz = 0;
    if (this.path.length) [dx, dz, want] = this.#along(dt, flock);
    else if (this.target) {
      dx = this.target.x - this.x;
      dz = this.target.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.7) {
        if (!this.held) this.target = null;
      } else {
        want = this.pace * (d < 5 ? lerp(DOG.creep * 0.6, DOG.trot * 0.7, d / 5) : lerp(DOG.trot * 0.7, DOG.run, smooth(5, 17, d)));
        dx /= d; dz /= d;
        [dx, dz] = this.#outrun(dx, dz, d, flock);
      }
    }
    // stones, houses, cliffs: slide past them
    Land.field(land.dogField, this.x, this.z, o);
    if (want && o.d < 2.4) {
      const into = dx * o.gx + dz * o.gz, k = smooth(2.4, 0.6, o.d);
      if (into < 0) {
        dx -= o.gx * into * k; dz -= o.gz * into * k;
        // head-on: choose a side, otherwise it would stand and push
        if (into < -0.9) { const s = this.side || (this.side = Math.sin(this.x * 91 + this.z * 37) < 0 ? -1 : 1); dx += -o.gz * s * k * 0.8; dz += o.gx * s * k * 0.8; }
      }
      const l = Math.hypot(dx, dz);
      if (l > 0.01) { dx /= Math.max(l, 0.35); dz /= Math.max(l, 0.35); }
    } else this.side = 0;
    // caught in a corner although it wants to go on: walk round the outside, first one way, then the other
    if (want < 1 || !this.at || Math.hypot(this.x - this.at.x, this.z - this.at.z) > 0.8) { this.at = { x: this.x, z: this.z }; this.held0 = 0; } else this.held0 += dt;
    if (this.held0 > 0.8 && o.d < 2.4) { this.held0 = 0; this.skirt = 1.5; this.way = -(this.way || 1); }
    if (this.skirt > 0 && want) {
      this.skirt -= dt;
      const out = o.d < 1.2 ? 0.7 : 0.1, l = Math.hypot(1, out);
      dx = (o.gx * out - o.gz * this.way) / l; dz = (o.gz * out + o.gx * this.way) / l;
      want = Math.min(want, DOG.trot);
    } else this.skirt = 0;

    // water slows, but never stops, a collie
    const depth = land.water(this.x, this.z) - land.ground(this.x, this.z);
    this.swim = lerp(this.swim, depth > 0.25 ? 1 : 0, damp(6, dt));
    if (depth > 0.1) want *= 0.62;

    const acc = damp(this.path.length ? 7.5 : want > this.speed ? 4.2 : 6, dt); // nimble enough to run a drawn curve
    this.vx += (dx * want - this.vx) * acc;
    this.vz += (dz * want - this.vz) * acc;
    this.speed = Math.hypot(this.vx, this.vz);
    if (this.speed < 0.05 && !want) this.vx = this.vz = this.speed = 0;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    for (let k = 0; k < 2; k++) {
      Land.field(land.dogField, this.x, this.z, o);
      if (o.d >= 0.34) break;
      this.x += o.gx * (0.34 - o.d); this.z += o.gz * (0.34 - o.d);
    }

    // over walls and fences in one clean leap
    const wall = Land.field(land.hopField, this.x, this.z, o).d;
    if (this.hop <= 0 && wall < 0.95 && this.speed > 0.8 && this.vx * o.gx + this.vz * o.gz < -0.3) {
      this.hop = 0.001;
      const l = this.speed, v = Math.max(l, 5);
      this.vx *= v / l; this.vz *= v / l;
      this.events.push('hop');
    }
    if (this.hop > 0) {
      this.hop += dt * 1.9;
      const l = Math.hypot(this.vx, this.vz) || 1, v = Math.max(l, 5.2);
      this.vx *= v / l; this.vz *= v / l;
      this.air = Math.sin(Math.min(1, this.hop) * Math.PI) * 1.5;
      if (this.hop >= 1) {
        this.hop = 0;
        this.air = 0;
        if (wall < 0.3 && wall < 0.95) this.hop = 0.35; // landed on the wall: push off again
      }
    }

    if (this.speed > 0.15) {
      const h = Math.atan2(this.vz, this.vx), dh = angleDelta(this.heading, h);
      this.heading += dh * damp(4 + this.speed * 0.9, dt);
      this.turn = lerp(this.turn, clamp(dh * 1.4, -1, 1), damp(6, dt));
    } else this.turn = lerp(this.turn, 0, damp(5, dt));
    this.phase += dt * (1.5 + this.speed * 2.15) * (this.speed > 0.1 ? 1 : 0);
    const deck = land.ground(this.x, this.z);
    this.y = lerp(this.y, Math.max(deck, depth > 0.25 ? land.water(this.x, this.z) - 0.42 : -9), damp(18, dt));

    // rest: drop into the grass and let the sheep breathe
    this.idle = this.speed < 0.3 && !this.held ? this.idle + dt : 0;
    this.pose = finished ? (this.idle > 0.4 ? 'sit' : 'stand') : this.idle > 0.9 ? 'lie' : 'stand';
    const base = this.pose === 'lie' ? 0.10 : this.pose === 'sit' ? 0.05 : lerp(0.55, 1, smooth(1.5, 8.5, this.speed));
    this.pressure = lerp(this.pressure, base, damp(this.pose === 'lie' ? 1.1 : 4, dt));
    this.wag = lerp(this.wag, finished ? 1 : 0, damp(1.5, dt));
  }

  /** Follow the swiped way. Returns direction and speed. */
  #along(dt, flock) {
    const p = this.path, was = p.length;
    // tick off everything already reached; looking a few steps on lets a blocked stretch be cut short
    let near = 0, best = Infinity;
    for (let i = 0; i < Math.min(p.length, 7); i++) { const d = Math.hypot(p[i].x - this.x, p[i].z - this.z); if (d < best) { best = d; near = i; } }
    p.splice(0, near);
    while (p.length > (this.held ? 1 : 0) && Math.hypot(p[0].x - this.x, p[0].z - this.z) < 0.7) p.shift();
    if (p.length === 1 && this.held && best < 0.5) { this.lagT = 0; return [0, 0, 0]; } // caught up with the finger
    this.lagT = p.length < was ? 0 : (this.lagT || 0) + dt;
    if (!p.length || this.lagT > 2.2) { this.halt(); return [0, 0, 0]; }
    // aim a little ahead, further the faster he is
    let left = 0.4 + this.speed * 0.2, a = this, at = p[0];
    for (const q of p) { at = q; left -= Math.hypot(q.x - a.x, q.z - a.z); a = q; if (left <= 0) break; }
    let rest = Math.hypot(p[0].x - this.x, p[0].z - this.z);
    for (let i = 1; i < p.length && rest < 9; i++) rest += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
    const dx = at.x - this.x, dz = at.z - this.z, d = Math.hypot(dx, dz) || 1;
    let v = p[0].v;
    if (!this.held) v = Math.min(v, 1.4 + rest * 1.5); // runs out softly
    // a dash into the middle of the flock would scatter it: he checks his pace on the last metres
    for (const g of flock?.groups || []) {
      const cx = g.x - this.x, cz = g.z - this.z, cd = Math.hypot(cx, cz) || 1, into = (cx * dx + cz * dz) / (cd * d);
      if (g.n > 2 && into > 0.5) v = Math.min(v, lerp(DOG.trot * 0.85, DOG.run * 1.2, smooth(3, 13, cd - Math.min(g.r, 16))));
    }
    this.target = p.at(-1);
    return [dx / d, dz / d, v * this.pace];
  }

  /** Bend the way around bunches of sheep when the goal lies behind them. */
  #outrun(dx, dz, dist, flock) {
    if (!flock) return [dx, dz];
    let ox = dx, oz = dz, bestT = Infinity;
    for (const g of flock.groups) {
      if (g.n < 2 || g.r > 34) continue;
      const cx = g.x - this.x, cz = g.z - this.z, R = Math.min(g.r, 16) + 5;
      const t = cx * dx + cz * dz, off = cx * dz - cz * dx, cd = Math.hypot(cx, cz);
      const goalIn = Math.hypot(this.target.x - g.x, this.target.z - g.z) < R - 1.5;
      if (goalIn || t < 0 || t > dist + R * 0.4 || Math.abs(off) > R || t > bestT) continue;
      if (cd <= R) { // already close: glide along the edge
        const s = off >= 0 ? 1 : -1, k = smooth(R, R - 4, cd);
        const px = (-cz / cd) * s * -1, pz = (cx / cd) * s * -1;
        ox = px - (cx / cd) * k * 0.6; oz = pz - (cz / cd) * k * 0.6;
      } else { // aim for the tangent
        const a = Math.asin(clamp(R / cd)) * (off >= 0 ? -1 : 1), b = Math.atan2(cz, cx) + a * -1;
        const b2 = Math.atan2(cz, cx) + a;
        const pick = Math.cos(b) * dx + Math.sin(b) * dz > Math.cos(b2) * dx + Math.sin(b2) * dz ? b : b2;
        ox = Math.cos(pick); oz = Math.sin(pick);
      }
      bestT = t;
    }
    const l = Math.hypot(ox, oz) || 1;
    return [ox / l, oz / l];
  }
}
