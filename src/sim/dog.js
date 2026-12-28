// Pip. Either given a push, which he runs out in that direction, or sent to a point:
// near means creep, far means run, and like a real collie the dog then swings around the flock instead of ploughing through it.
import { clamp, lerp, smooth, damp, angleDelta } from '../core.js';
import { Land } from '../world/land.js';

export const DOG = { creep: 1.7, trot: 5.2, run: 10.2 };
/** Sheep keep this far from a dog that is lying on guard, in metres. */
export const GUARD = 8.5;
/** A leap: seconds in the air and how high, over a wall and over a sheep. Before it he gathers himself for a moment. */
const FLY = { hop: { t: 0.74, high: 1.35 }, over: { t: 0.66, high: 1.32 } };
export const GATHER = 0.22;
const STEEP = 0.45; // he leaps a wall he runs at, and runs along one he only grazes: sine of the angle between them

export class Dog {
  constructor(land, x, z, pace = 1) {
    this.land = land;
    this.pace = pace;
    Object.assign(this, { x, z, y: land.ground(x, z), vx: 0, vz: 0, heading: -Math.PI / 2, speed: 0, turn: 0, phase: 0 });
    this.target = null;      // {x, z}
    this.run = null;         // a push still being run out: direction x, z, pace v in m/s, metres left, seconds since
    this.held = false;       // finger still down
    this.idle = 0;           // seconds without anything to do
    this.pose = 'stand';     // stand, lie, sit
    this.pressure = 0.4;
    this.hop = 0;            // 0..1 progress of a leap, from taking off to touching down
    this.gather = 0;         // 0..1 the moment before it, while the hind legs come under him
    this.landed = 9;         // seconds since the last one
    this.fly = { x: 1, z: 0, v: 5, t: FLY.hop.t };         // how it goes: direction x, z, pace v, seconds t
    this.air = 0;
    this.high = 1.5;         // how high the leap goes
    this.swim = 0;
    this.barkT = 9;
    this.guard = false;      // set down to keep the sheep off, until he is sent somewhere again
    this.post = 0;           // 0..1: how much he is doing that
    this.wag = 0;
    this.gaze = null;        // point of interest for the head
    this.events = [];
  }

  /** gain 0..1: how eager; derived from finger distance by the caller, or null for automatic. */
  go(x, z, held) {
    this.guard = false;
    this.run = null;
    this.target = { x, z };
    this.held = held;
    this.idle = 0;
  }
  release() { this.held = false; }
  halt() { this.run = this.target = null; }
  /** Lie down here and let no sheep past. */
  settle() { this.halt(); this.release(); this.guard = true; this.served = false; }
  /** A push from the player: off he goes at once, v m/s fast and `left` metres far. A new push replaces the old one. */
  push(x, z, v, left, first = false) {
    this.guard = false;
    const r = this.run, along = r ? r.x * x + r.z * z : -1, sharp = !r || this.vx * x + this.vz * z < 0;
    if (r && !first && along > 0) { // small changes of direction are mostly tremble and count little, real turns count fully
      const k = lerp(0.07, 0.6, smooth(0.985, 0.6, along));
      x = lerp(r.x, x, k); z = lerp(r.z, z, k);
      const l = Math.hypot(x, z); x /= l; z /= l;
    }
    this.run = { x, z, v, left, t: first || sharp ? 0 : this.run.t, live: 0 };
    this.target = null;
    this.idle = 0;
  }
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
    if (this.run) {
      const r = this.run;
      r.t += dt; r.live += dt;
      dx = r.x; dz = r.z;
      want = Math.min(r.v, 0.9 + r.left * 1.25); // eases out over the last metres
      if (r.live > 0.15) want = Math.min(want, this.#respect(dx, dz, flock));
      r.left -= Math.max(this.speed, want * 0.4) * dt; // a push against a rock is spent as well
      if (r.left < 0.2) this.run = null;
    }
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

    // a sheep in the way: a small step aside if that will do, a leap over its back if not
    if (flock && this.hop <= 0 && want > 1.2 && this.speed > 1) {
      const e = this.#ahead(flock, this.vx / this.speed, this.vz / this.speed);
      if (e.over) this.#leap('over', this.vx / this.speed, this.vz / this.speed, clamp(this.speed, 5, 8.5));
      else if (e.side && !(this.run?.live < 0.12)) {
        const k = e.side * 0.75, l = Math.hypot(1, k), x = dx;
        dx = (dx - dz * k) / l; dz = (dz + x * k) / l;
      }
    }

    // walls and fences: over them in one clean leap, or along them
    this.landed += dt;
    let ready = false;
    if (this.hop <= 0) {
      const w = this.#wall(dx, dz, want);
      if (w) { dx = w.x; dz = w.z; ready = w.ready; if (ready) want = clamp(want, 3.4, 7.6); }
    }
    this.gather = ready || this.hop > 0 ? Math.min(1, this.gather + dt / GATHER) : Math.max(0, this.gather - dt * 8);

    // water slows, but never stops, a collie
    const depth = land.water(this.x, this.z) - land.ground(this.x, this.z);
    this.swim = lerp(this.swim, depth > 0.25 ? 1 : 0, damp(6, dt));
    if (depth > 0.1) want *= 0.62;

    // a fresh push is answered at once, after that he runs with some weight and rounds off his turns
    const acc = damp(this.run ? lerp(15, 5.5, smooth(0.12, 0.45, this.run.t)) : want > this.speed ? 4.2 : 6, dt);
    if (this.hop > 0) { // nobody turns in the air
      const f = this.fly, k = damp(16, dt);
      this.vx += (f.x * f.v - this.vx) * k;
      this.vz += (f.z * f.v - this.vz) * k;
    } else {
      this.vx += (dx * want - this.vx) * acc;
      this.vz += (dz * want - this.vz) * acc;
    }
    this.speed = Math.hypot(this.vx, this.vz);
    if (this.speed < 0.05 && !want) this.vx = this.vz = this.speed = 0;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    for (let k = 0; k < 2; k++) {
      Land.field(land.dogField, this.x, this.z, o);
      if (o.d >= 0.34) break;
      this.x += o.gx * (0.34 - o.d); this.z += o.gz * (0.34 - o.d);
    }

    if (this.hop > 0) {
      this.hop += dt / this.fly.t;
      this.air = 4 * this.high * this.hop * Math.max(0, 1 - this.hop);
      if (this.hop >= 1) {
        this.hop = this.air = this.gather = this.landed = 0;
        if (flock && !this.twice && this.#under(flock)) { this.#leap('over', this.fly.x, this.fly.z, 5); this.events.pop(); this.twice = true; } // in the middle of the flock: once more
      }
    } else {
      Land.field(land.hopField, this.x, this.z, o);
      if (o.d < 0.3) { const k = Math.min(0.3 - o.d, 3 * dt); this.x += o.gx * k; this.z += o.gz * k; } // not into a wall either
      if (flock) this.#jostle(flock, dt);
    }

    if (this.speed > 0.15) {
      const h = Math.atan2(this.vz, this.vx), dh = angleDelta(this.heading, h);
      // the body comes round a little after the feet, never faster than a dog can turn
      const step = clamp(dh * damp((this.run?.t < 0.3 ? 9 : 4) + this.speed * 0.9, dt), -7.5 * dt, 7.5 * dt), bend = clamp(dh * 0.75 + (step / Math.max(dt, 1e-4)) * 0.07, -1, 1);
      this.heading += step;
      this.turn = lerp(this.turn, bend, damp(Math.abs(bend) > Math.abs(this.turn) || bend * this.turn < 0 ? 16 : 4, dt)); // bends at once, straightens slowly
    } else this.turn = lerp(this.turn, 0, damp(5, dt));
    this.phase += dt * (1.5 + this.speed * 2.15) * (this.speed > 0.1 ? 1 : 0);
    const deck = land.ground(this.x, this.z);
    this.y = lerp(this.y, Math.max(deck, depth > 0.25 ? land.water(this.x, this.z) - 0.42 : -9), damp(18, dt));

    // rest: drop into the grass and let the sheep breathe
    this.idle = this.speed < 0.3 && !this.held ? this.idle + dt : 0;
    this.pose = finished ? (this.idle > 0.4 ? 'sit' : 'stand') : this.idle > 0.9 ? 'lie' : 'stand';
    const base = this.pose === 'lie' ? 0.10 : this.pose === 'sit' ? 0.05 : lerp(0.55, 1, smooth(1.5, 8.5, this.speed));
    this.pressure = lerp(this.pressure, base, damp(this.pose === 'lie' ? 1.1 : 4, dt));
    this.post = lerp(this.post, this.guard && this.speed < 0.3 && !finished ? 1 : 0, damp(2.5, dt));
    this.wag = lerp(this.wag, finished ? 1 : 0, damp(1.5, dt));
  }

  #leap(kind, x, z, v) {
    this.hop = 0.001;
    this.high = FLY[kind].high;
    this.fly = { x, z, v, t: FLY[kind].t };
    this.twice = false;
    this.events.push(kind);
  }

  /**
   * A wall in direction dx, dz. He takes off so that the wall lies under the middle of the leap, steers a little more
   * squarely at it, and comes down where there is room. A wall he meets at a flat angle he follows instead.
   */
  #wall(dx, dz, want) {
    const l0 = Math.hypot(dx, dz);
    if (want < 0.6 || l0 < 0.05) return null;
    dx /= l0; dz /= l0;
    const { land } = this, o = this._w || (this._w = {}), T = FLY.hop.t, v = clamp(this.speed, 4.2, 7.6);
    const at = (F, s, x = dx, z = dz) => Land.field(F, this.x + x * s, this.z + z * s, o);
    const here = at(land.hopField, 0).d, far = v * (T / 2 + GATHER) + 0.6;
    if (here > far + 0.5) return null;
    const gx = o.gx, gz = o.gz, along = -(dx * gx + dz * gz), limit = this.landed < 2 ? 0.75 : STEEP;
    const stuck = this.held0 > 0.5 && here < 1.3 && along > 0.05, left = this.run ? this.run.left : this.target ? Math.hypot(this.target.x - this.x, this.target.z - this.z) : 0;
    let s = 0;
    while (s < far && at(land.hopField, s).d > 0.3 && Land.field(land.dogField, this.x + dx * s, this.z + dz * s, o).d > 0) s += 0.25;
    if (s < far && at(land.hopField, s).d <= 0.3 && (left > s + 0.4 || stuck)) {
      at(land.hopField, Math.max(0, s - 0.5));
      const nx = -o.gx, nz = -o.gz, into = dx * nx + dz * nz;
      if (into > limit || stuck) {
        const k = Math.max(0, 0.8 - into), l = Math.hypot(dx + nx * k, dz + nz * k), x = (dx + nx * k) / l, z = (dz + nz * k) / l;
        if (s > (v * T) / 2) return { x, z, ready: s < (v * T) / 2 + Math.max(this.speed, 2) * GATHER };
        // where to: not onto the next wall, a rock or a tree
        const pace = clamp(v, 3.4, Math.max(3.4, s / (0.25 * T)));
        let best = pace, room = -1;
        for (const q of [1, 0.85, 1.2, 0.7, 1.45]) {
          const u = pace * q, d = Math.min(at(land.hopField, u * T, x, z).d, at(land.dogField, u * T, x, z).d + 0.3);
          if (u * T < s + 0.8) continue;
          if (d > 0.75) { best = u; break; }
          if (d > room) { room = d; best = u; }
        }
        this.#leap('hop', x, z, best);
        return { x, z, ready: true };
      }
    }
    if (along <= 0 || here > 1.7) return null;
    const k = along * smooth(1.7, 0.8, here), x = dx + gx * k, z = dz + gz * k, l = Math.hypot(x, z) || 1; // along it
    return { x: (x / l) * l0, z: (z / l) * l0, ready: false };
  }

  /** What stands in the way in direction x, z: over = close enough in front to jump now, side = pass it to the right (1) or left (-1). */
  #ahead(flock, x, z) {
    const v = this.speed, far = 1.2 + v * 0.42, out = this._a || (this._a = {});
    let best = far;
    out.over = false; out.side = 0;
    for (const s of flock.sheep) {
      const ex = s.x - this.x, ez = s.z - this.z, a = ex * x + ez * z;
      if (a < 0.3 || a > best) continue;
      const lat = ez * x - ex * z, w = 0.55 + 0.45 * Math.abs(Math.sin(s.heading) * x - Math.cos(s.heading) * z) * s.size; // half as wide as it stands across
      if (Math.abs(lat) > w + 0.3) continue;
      best = a;
      const run = v - (s.vx * x + s.vz * z); // closing in at
      out.over = v > 3.6 && run > 1.5 && Math.abs(lat) < w && a < Math.max(1.3, run * 0.33);
      out.side = v > 4.5 && run > 2 && Math.abs(lat) < w * 0.6 ? 0 : lat > 0 ? -1 : 1; // fast and straight at it: over it goes
    }
    return out;
  }
  #under(flock) { return flock.sheep.some((s) => Math.hypot(s.x - this.x, s.z - this.z) < 0.7); }

  /** Dog and sheep do not walk through each other: the sheep steps aside, he gives way a little too. */
  #jostle(flock, dt) {
    const c = Math.cos(this.heading), n = Math.sin(this.heading), most = 6 * dt;
    for (const s of flock.sheep) {
      if (Math.abs(s.x - this.x) > 2 || Math.abs(s.z - this.z) > 2 || s.hop > 0.5) continue;
      const sc = Math.cos(s.heading), sn = Math.sin(s.heading), half = 0.42 * s.size;
      for (const o of [0.5, -0.4]) { // shoulders and hips
        const px = this.x + c * o, pz = this.z + n * o, u = clamp((px - s.x) * sc + (pz - s.z) * sn, -half, half);
        let ex = s.x + sc * u - px, ez = s.z + sn * u - pz, d = Math.hypot(ex, ez);
        const gap = 0.3 + 0.36 * s.size - d;
        if (gap <= 0) continue;
        if (d < 0.02) { ex = -n; ez = c; d = 1; }
        ex /= d; ez /= d;
        const q = Math.min(gap, most), mine = this.speed > 0.3 ? 0.35 : 0;
        s.x += ex * q * (1 - mine); s.z += ez * q * (1 - mine);
        this.x -= ex * q * mine; this.z -= ez * q * mine;
        const into = s.vx * ex + s.vz * ez;
        if (into < 0.8) { s.vx += ex * (0.8 - into) * 0.5; s.vz += ez * (0.8 - into) * 0.5; }
      }
    }
  }

  /** Two dogs do not stand in one place either; the other one makes room. */
  apart(q) {
    if (this.hop > 0 || q.hop > 0) return;
    const ex = q.x - this.x, ez = q.z - this.z, d = Math.hypot(ex, ez) || 0.01, k = Math.min(1.05 - d, 0.08);
    if (k > 0) { q.x += (ex / d) * k; q.z += (ez / d) * k; }
  }

  /** Running out a push he does not dash into the middle of the flock, which would scatter it, but checks his pace. */
  #respect(dx, dz, flock) {
    let v = Infinity;
    for (const g of flock?.groups || []) {
      const cx = g.x - this.x, cz = g.z - this.z, d = Math.hypot(cx, cz) || 1;
      if (g.n > 2 && (cx * dx + cz * dz) / d > 0.5) v = Math.min(v, lerp(DOG.trot * 0.8, DOG.run * 1.2, smooth(3, 13, d - Math.min(g.r, 16))));
    }
    return v;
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
