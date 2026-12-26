// The flock. Each sheep has a mood between grazing and hurrying; pressure from the dog
// raises it, quiet lowers it. Driven sheep pull together and move as one body.
import { clamp, lerp, smooth, damp, angleDelta, makeRng, TAU } from '../core.js';
import { Land } from '../world/land.js';
import { GUARD } from './dog.js';

export const TUNE = {
  walk: 1.7, trot: 3.6, run: 6.2,
  calmDown: 0.30,         // per second, how fast worry fades
  linkDist: 7.5,          // sheep closer than this belong to the same bunch
};

export class Flock {
  constructor(land, seed = 1) {
    this.land = land;
    this.rng = makeRng(seed);
    this.sheep = [];
    this.home = 0;
    this.events = [];       // {type, sheep}, read by sound and UI each frame
    this.main = { x: 0, z: 0, r: 5, n: 0 };
    this.groupTimer = 0;
    this.time = 0;
    const o = {};
    for (const g of land.level.sheep) {
      for (let i = 0; i < g.n; i++) {
        let x, z, tries = 0;
        do {
          const a = this.rng() * TAU, q = Math.sqrt(this.rng()) * g.r;
          x = g.x + Math.cos(a) * q;
          z = g.z + Math.sin(a) * q;
        } while (tries++ < 80 && (Land.field(land.sheepField, x, z, o).d < 0.8 || !Number.isFinite(land.goalDist(x, z))
          || this.sheep.some((s) => Math.hypot(s.x - x, s.z - z) < 1.1)));
        this.#add(x, z);
      }
    }
    // a few lambs that keep to their mothers
    const lambs = Math.round(this.sheep.length * 0.16);
    for (let i = 0; i < lambs; i++) {
      const l = this.sheep[this.sheep.length - 1 - i * 3] ;
      if (!l || l.lamb) continue;
      let best = null, bd = 1e9;
      for (const s of this.sheep) {
        const d = Math.hypot(s.x - l.x, s.z - l.z);
        if (s !== l && !s.lamb && d < bd) { bd = d; best = s; }
      }
      if (!best || bd > 9) continue;
      l.lamb = true;
      l.mother = best;
      l.size = 0.58;
    }
    const l = land.level.lure;
    if (l) {
      for (const s of this.sheep) s.fed = s.inside = Math.hypot(s.x - l.to[0], s.z - l.to[1]) < l.field; // who starts there knows it already
      const rest = this.sheep.filter((s) => !s.fed).sort((p, q) => p.tone - q.tone); // a few with a mind of their own
      for (const s of rest.slice(0, Math.min(8, Math.round(rest.length * 0.3)))) s.wilful = true;
    }
    this.outing = false; // the ones inside may come out by themselves now
    this.#cluster();
  }

  #add(x, z) {
    const r = this.rng;
    this.sheep.push({
      id: this.sheep.length, x, z, y: this.land.ground(x, z), vx: 0, vz: 0, heading: r() * TAU, speed: 0,
      stress: 0, push: 0, pace: r.range(0.9, 1.1), size: r.range(0.92, 1.08), bold: r.range(0.8, 1.2),
      graze: 1, timer: r.range(0, 6), wx: 0, wz: 0, phase: r() * TAU, home: false, group: 0, stray: false,
      look: 0, lie: 0, lieWish: 0, hop: 0, hopV: 0, startle: 0, tone: r(), dark: r() < 0.3,
    });
  }

  /** Dog barks: a wide, short burst of attention. Settled sheep at home ignore it. */
  bark(dog) {
    for (const s of this.sheep) {
      if (s.home) { s.look = Math.max(s.look, 0.8); continue; }
      const d = Math.hypot(s.x - dog.x, s.z - dog.z);
      const f = smooth(26, 5, d);
      if (f <= 0) continue;
      s.stress = Math.min(1, s.stress + 0.6 * f);
      s.startle = Math.max(s.startle, f);
      if (d < 9 && this.rng() < 0.5 && s.hop <= 0) s.hopV = this.rng.range(1.6, 2.6);
    }
  }

  /** Bunches by proximity; the biggest one is "the flock", the rest are strays. */
  #cluster() {
    const S = this.sheep, n = S.length, link2 = TUNE.linkDist ** 2;
    const id = new Int32Array(n).fill(-1), groups = [];
    for (let i = 0; i < n; i++) {
      if (id[i] >= 0 || S[i].home) continue;
      const g = { x: 0, z: 0, n: 0, r: 0, m: [] }, stack = [i];
      id[i] = groups.length;
      while (stack.length) {
        const a = stack.pop();
        g.m.push(a);
        g.x += S[a].x; g.z += S[a].z;
        for (let b = 0; b < n; b++) {
          if (id[b] >= 0 || S[b].home) continue;
          if ((S[a].x - S[b].x) ** 2 + (S[a].z - S[b].z) ** 2 < link2) { id[b] = groups.length; stack.push(b); }
        }
      }
      g.n = g.m.length;
      g.x /= g.n; g.z /= g.n;
      for (const a of g.m) g.r = Math.max(g.r, Math.hypot(S[a].x - g.x, S[a].z - g.z));
      groups.push(g);
    }
    groups.sort((a, b) => b.n - a.n);
    // hysteresis: the old main flock stays main unless clearly outgrown
    if (this.groups?.length && groups.length > 1) {
      const k = groups.findIndex((g) => Math.hypot(g.x - this.main.x, g.z - this.main.z) < Math.max(6, g.r));
      if (k > 0 && groups[k].n > groups[0].n * 0.75) groups.unshift(...groups.splice(k, 1));
    }
    this.groups = groups;
    groups.forEach((g, gi) => {
      for (const a of g.m) {
        const s = S[a], stray = gi > 0;
        if (s.stray && !stray && this.time > 1) this.events.push({ type: 'join', sheep: s });
        s.stray = stray;
        s.group = gi;
      }
    });
    if (groups[0]) this.main = groups[0];
    else this.main = { x: this.land.goal.x, z: this.land.goal.z, r: 5, n: 0 };
  }

  /** dogs: one dog, or several; each sheep minds the one that bothers it most. */
  update(dt, dogs) {
    dogs = [].concat(dogs);
    this.time += dt;
    const S = this.sheep, land = this.land, n = S.length, goal = land.goal, rng = this.rng;
    this.groupTimer -= dt;
    if (this.groupTimer <= 0) { this.groupTimer = 0.35; this.#cluster(); }

    // the dog's presence: lying down it is almost furniture, running it fills the field
    const o = this._o || (this._o = {}), dir = this._d || (this._d = {});
    let homeCount = 0;
    this.peace = dogs.some((d) => d.pressure > 0.2) ? 0 : (this.peace || 0) + dt; // how long the dog has left them alone

    // positions once more in flat arrays: the pair loop below runs through them tens of thousands of times
    if (this.px?.length !== n) { this.px = new Float64Array(n); this.pz = new Float64Array(n); this.in = new Uint8Array(n); }
    const { px, pz, in: inside } = this;
    for (let i = 0; i < n; i++) { px[i] = S[i].x; pz[i] = S[i].z; inside[i] = S[i].home ? 1 : 0; }

    for (let i = 0; i < n; i++) {
      const s = S[i];
      let dog = null, dx = 0, dz = 0, dd = 0, press = 0, threat = -1;
      for (const q of dogs) {
        const ex = s.x - q.x, ez = s.z - q.z, d = Math.hypot(ex, ez) || 0.01, t = q.pressure * smooth((5 + 11 * q.pressure) * s.bold, 1.5, d);
        if (t > threat || (t === threat && d < dd)) { dog = q; dx = ex; dz = ez; dd = d; press = q.pressure; threat = t; }
      }
      if (s.home) threat *= 0.25;

      // neighbours: separation, shared motion, local centre, contagious alarm
      let cx = 0, cz = 0, cw = 0, ax = 0, az = 0, aw = 0, sx = 0, sz = 0, alarm = 0, near = 0, tight = false, hx0 = 0, hz0 = 0;
      const calm = 1 - clamp(s.stress * 1.6);
      const space = (s.lamb ? 0.95 : 1.28) + calm * 1.25;
      const x0 = s.x, z0 = s.z, in0 = s.home ? 1 : 0;
      for (let j = 0; j < n; j++) {
        if (j === i || inside[j] !== in0) continue;
        const ex = px[j] - x0, ez = pz[j] - z0, d2 = ex * ex + ez * ez;
        if (d2 > 676) continue; // 26 m is as far as a sheep cares
        const d = Math.sqrt(d2) || 0.01;
        const w = 1 / (4 + d);
        cx += px[j] * w; cz += pz[j] * w; cw += w;
        if (d > 6) continue;
        const b = S[j], body = 0.38 * (s.size + b.size) - d;
        if (body > 0) { const q = Math.min(body * 0.5, 1.6 * dt) / d; tight = true; hx0 -= ex * q; hz0 -= ez * q; } // two bodies never in one place
        if (d < space && s.mother !== b && b.mother !== s) {
          const k = (space - d) / space, q = k * k * (d < 1 ? 3 : 1.4) / d;
          sx -= ex * q; sz -= ez * q;
        }
        ax += b.vx; az += b.vz; aw++;
        near++;
        if (b.stress > alarm) alarm = b.stress;
      }
      if (tight) { s.x += hx0; s.z += hz0; }
      const want = Math.max(threat, near ? alarm * 0.93 - 0.07 : 0);
      if (want > s.stress) s.stress += (want - s.stress) * damp(3.2, dt);
      else s.stress = Math.max(0, s.stress - TUNE.calmDown * dt * (s.home ? 2.4 : 1) * (0.5 + s.stress));
      s.startle = Math.max(0, s.startle - dt * 1.4);

      const field = Land.field(land.sheepField, s.x, s.z, o), fd = o.d, gx = o.gx, gz = o.gz;
      let tx = 0, tz = 0, speed = 0;

      if (s.stress > 0.07) {
        // --- being driven ---
        s.lieWish = 0;
        let mx = cw ? cx / cw : s.x, mz = cw ? cz / cw : s.z;
        // lone sheep look further for company
        if (near < 2 && !s.home) {
          let best = null, bd = 60;
          for (const g of this.groups) {
            if (g.m.includes(i) && g.n < 4) continue;
            const d = Math.hypot(g.x - s.x, g.z - s.z);
            if (g.n >= 3 && d < bd) { bd = d; best = g; }
          }
          if (best) { mx = best.x; mz = best.z; }
        }
        const hx = mx - s.x, hz = mz - s.z, hd = Math.hypot(hx, hz) || 0.01;
        // flee as a body: half away from the dog myself, half where the whole bunch is pushed
        let fx = dx / dd, fz = dz / dd;
        const bx = mx - dog.x, bz = mz - dog.z, bd = Math.hypot(bx, bz) || 1;
        const share = 0.55 * smooth(3, 8, dd);
        fx = lerp(fx, bx / bd, share); fz = lerp(fz, bz / bd, share);
        const f = clamp(Math.max(threat * 1.9, s.stress * 0.75));
        tx = fx * f; tz = fz * f;
        // together
        s.eye = (s.eye ?? rng.range(0, 0.5)) - dt;
        if (s.eye <= 0) { s.eye = 0.5; s.cut = this.#walled(s.x, s.z, mx, mz); }
        const c = 0.5 * smooth(1.6, 8, hd) * (near < 2 ? 1.25 : 1) * (s.cut ? 0.12 : 1); // company behind a wall is no company
        tx += (hx / hd) * c; tz += (hz / hd) * c;
        if (aw) {
          const al = Math.hypot(ax, az) / aw;
          if (al > 0.2) { tx += (ax / aw / TUNE.trot) * 0.75; tz += (az / aw / TUNE.trot) * 0.75; }
        }
        // a light sense of the way: only helps when they already head roughly there
        if (!s.home && land.goalDir(s.x, s.z, dir)) {
          const l = Math.hypot(tx, tz) || 1, dot = (tx * dir.x + tz * dir.z) / l;
          const dg = land.goalDist(s.x, s.z), close = Math.max(smooth(30, 8, dg - (goal.r || 9)), this.#funnel(s));
          const g = smooth(-0.35, 0.7, dot) * (0.34 + 0.75 * close) + close * 0.25 * clamp(s.stress * 2);
          tx += dir.x * g; tz += dir.z * g;
        }
        if (land.level.lure && this.#tempted(s, dt, dogs, dir)) { tx = tx * 0.35 + dir.x * 1.3; tz = tz * 0.35 + dir.z * 1.3; }
        // cornered against a bank or a wall: after a moment it breaks out past the dog
        if (dd > 13 || !s.at || Math.hypot(s.x - s.at.x, s.z - s.at.z) > 0.9) { s.at = { x: s.x, z: s.z }; s.stuck = 0; } else s.stuck += dt;
        if (s.stuck > 2.2 && !(s.bolt > 0)) { s.bolts = (s.bolts || 0) + 1; s.bolt = s.bolts % 2 ? 1.6 : 2.6; s.stuck = 0; }
        if (s.bolt > 0) {
          s.bolt -= dt;
          const way = !s.home && land.goalDir(s.x, s.z, dir), out = s.bolts % 2 ? 0.5 : 1.3, on = s.bolts % 2 ? 1.1 : 0.25; // first along the way, then simply into the open
          tx = gx * out + (way ? dir.x : hx / hd) * on; tz = gz * out + (way ? dir.z : hz / hd) * on;
          s.stress = Math.max(s.stress, 0.3);
        }
        speed = s.stress < 0.45 ? lerp(TUNE.walk * 0.55, TUNE.trot, s.stress / 0.45) : lerp(TUNE.trot, TUNE.run, (s.stress - 0.45) / 0.55);
        speed *= s.pace * (1 + s.startle * 0.25);
        s.graze = Math.max(0, s.graze - dt * 3);
        s.look = lerp(s.look, 0, damp(2, dt));
        s.timer = rng.range(0.6, 3);
      } else {
        // --- left in peace: graze, amble, drift apart, sometimes lie down ---
        s.timer -= dt;
        if (s.timer <= 0) {
          const roll = rng();
          if (roll < 0.55) { // a few steps to fresher grass
            const a = s.heading + rng.range(-1.3, 1.3);
            s.wx = Math.cos(a); s.wz = Math.sin(a);
            const ex = (cw ? cx / cw : s.x) - s.x, ez = (cw ? cz / cw : s.z) - s.z, ed = Math.hypot(ex, ez);
            if (ed > 7) { s.wx = s.wx * 0.5 + ex / ed; s.wz = s.wz * 0.5 + ez / ed; }
            s.amble = rng.range(1.2, 3.4);
            s.lieWish = 0;
          } else if (roll < 0.62 && (s.home || this.peace > 25)) s.lieWish = 1;
          else if (roll > 0.88) s.look = 1; // head up, chewing
          s.timer = rng.range(2.5, 9) * (s.lieWish ? 3 : 1);
        }
        if (s.amble > 0) {
          s.amble -= dt;
          tx = s.wx; tz = s.wz;
          speed = 0.42;
        }
        if (s.lamb && s.mother) { // lambs trot back to mother, and hop for no reason
          const ex = s.mother.x - s.x, ez = s.mother.z - s.z, ed = Math.hypot(ex, ez);
          if (ed > 2.6) { tx = ex / ed; tz = ez / ed; speed = 1.5; }
          if (rng() < dt * 0.10 && s.hop <= 0) s.hopV = rng.range(2, 3);
        }
        if (this.outing && s.inside && !this.shut(dogs)) { // out through the gap, at an easy trot
          const l = land.level.lure, past = (s.x - l.gap[0]) * (l.out[0] - l.gap[0]) + (s.z - l.gap[1]) * (l.out[1] - l.gap[1]) > 0;
          const [ax, az] = past ? l.out : l.gap, ex = ax - s.x, ez = az - s.z, ed = Math.hypot(ex, ez) || 1;
          if (past && ed < 5) s.inside = false; else { tx = ex / ed; tz = ez / ed; speed = 2.1 * s.pace; s.lieWish = 0; }
        }
        if (s.home) { // settle around the middle of the pasture
          const ex = goal.x - s.x, ez = goal.z - s.z, ed = Math.hypot(ex, ez), R = goal.r ? goal.r * 0.7 : Math.min(goal.w, goal.d) * 0.36;
          if (ed > R) { tx = ex / ed; tz = ez / ed; speed = 0.9; s.lieWish = 0; }
        }
        // heads go up when the dog walks by: seen, not yet worried
        if (press > 0.25 && dd < 20 && rng() < dt * 1.4 * (s.bold < 1 ? 1.5 : 0.8)) { s.look = 1; if (s.lieWish && dd < 13) s.lieWish = 0; }
        s.look = Math.max(0, s.look - dt * 0.28);
        s.graze = lerp(s.graze, speed > 0.6 || s.look > 0.25 ? 0 : 1, damp(1.7, dt));
      }
      if (s.lamb && s.mother && s.stress > 0.07 && s.home === s.mother.home) {
        const ex = s.mother.x - s.x, ez = s.mother.z - s.z, ed = Math.hypot(ex, ez) || 1;
        const k = smooth(1.5, 7, ed);
        tx += (ex / ed) * k; tz += (ez / ed) * k;
        speed *= 1 + k * 0.25;
      }

      // separation works in every mood, gently when grazing
      const sepK = calm > 0.8 ? 0.55 : 1.35;
      tx += sx * sepK; tz += sz * sepK;
      if (calm > 0.8 && Math.hypot(sx, sz) > 0.12) speed = Math.max(speed, 0.4);

      // follow walls and banks instead of bumping into them
      if (fd < 1.7 && !s.home) {
        const into = tx * gx + tz * gz, k = smooth(1.7, 0.5, fd);
        if (into < 0) { tx -= gx * into * k * 1.05; tz -= gz * into * k * 1.05; }
        tx += gx * k * 0.28; tz += gz * k * 0.28;
      }

      // a dog on guard: they go round him, whether driven or grazing, without being afraid
      let gd = null, gn = 0, gm = 0;
      if (!s.home) for (const q of dogs) {
        if (q.post < 0.05) continue;
        const ex = s.x - q.x, ez = s.z - q.z, d = Math.hypot(ex, ez) || 0.01;
        if (d > GUARD) continue;
        const nx = ex / d, nz = ez / d, k = q.post * smooth(GUARD, GUARD - 2.5, d), into = tx * nx + tz * nz, out = q.post * smooth(GUARD - 0.5, GUARD * 0.5, d);
        if (into < 0) { tx -= nx * into * k * 1.05; tz -= nz * into * k * 1.05; }
        tx += nx * out * 0.6; tz += nz * out * 0.6;
        speed = Math.max(speed, out * 1.5);
        if (k > 0.5) { gd = q; gn = nx; gm = nz; }
      }

      const tl = Math.hypot(tx, tz);
      let vx = 0, vz = 0;
      if (tl > 0.02 && speed > 0) {
        const k = speed * Math.min(1, tl * 1.5 + 0.1) / tl;
        vx = tx * k; vz = tz * k;
      }
      // turn like an animal, not like a puck
      const acc = damp(s.stress > 0.07 ? 3.4 : 1.8, dt);
      s.vx += (vx - s.vx) * acc;
      s.vz += (vz - s.vz) * acc;
      if (gd) { const into = s.vx * gn + s.vz * gm; if (into < 0) { s.vx -= gn * into * 0.8; s.vz -= gm * into * 0.8; } }
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.speed = Math.hypot(s.vx, s.vz);
      if (s.speed > 0.12) {
        const h = Math.atan2(s.vz, s.vx), dh = angleDelta(s.heading, h);
        s.heading += dh * damp(2.5 + s.speed * 1.6, dt);
      }
      s.lie = lerp(s.lie, s.lieWish && s.speed < 0.15 ? 1 : 0, damp(1.2, dt));

      this.#contain(s, o);

      // little leaps
      if (s.hop > 0 || s.hopV > 0) {
        s.hop += s.hopV * dt;
        s.hopV -= 11 * dt;
        if (s.hop <= 0) { s.hop = 0; s.hopV = 0; }
      }
      s.y = land.ground(s.x, s.z);
      s.phase += s.speed * dt * (s.lamb ? 4.6 : 3.1);

      if (!s.home && land.inGoal(s.x, s.z, goal.type === 'pen' ? 1.3 : 0.5)) {
        s.home = true;
        s.stray = false;
        this.events.push({ type: 'home', sheep: s });
      }
      if (s.home) homeCount++;
      px[i] = s.x; pz[i] = s.z; inside[i] = s.home ? 1 : 0;
    }
    this.home = homeCount;
  }

  /** Where a wrong turning lies beside the way (level.lure) a few take it, each of them once, unless a dog lies on guard there. */
  #tempted(s, dt, dogs, out) {
    const l = this.land.level.lure;
    if (!s.wilful || s.home || s.fed) return false;
    const [x, z] = l.gap, d = Math.hypot(x - s.x, z - s.z), there = Math.hypot(l.to[0] - s.x, l.to[1] - s.z);
    if (there < Math.min(9, l.field * 0.55) || s.lured > 18) { s.fed = true; s.stress *= 0.4; return false; }
    if ((d > l.r && !(s.lured > 0 && d < l.r * 2)) || this.shut(dogs)) return false;
    if (!s.lured) this.events.push({ type: 'astray', sheep: s });
    s.lured = (s.lured || 0) + dt;
    const past = d < 3 || (s.x - x) * (l.to[0] - x) + (s.z - z) * (l.to[1] - z) > 0; // through the gap already
    const [ax, az] = past ? l.to : l.gap, e = Math.hypot(ax - s.x, az - s.z) || 1;
    out.x = (ax - s.x) / e; out.z = (az - s.z) / e;
    return true;
  }
  /** Does one of the dogs lie on guard in the gap? */
  shut(dogs) { const l = this.land.level.lure; return Boolean(l) && [].concat(dogs).some((q) => q.post > 0.4 && Math.hypot(q.x - l.gap[0], q.z - l.gap[1]) < GUARD - 1); }

  #walled(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8), o = this._w || (this._w = {});
    for (let i = 1; i < n; i++) if (Land.field(this.land.sheepField, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, o).d < 0.15) return true;
    return false;
  }

  /** Bridges draw sheep in like the gate does: once at the bridgehead, they know where to go. */
  #funnel(s) {
    let k = 0;
    for (const b of this.land.bridges) k = Math.max(k, smooth(b.len / 2 + 11, b.len / 2 + 3, Math.hypot(s.x - b.x, s.z - b.z)));
    return k;
  }

  #contain(s, o) {
    const land = this.land, g = land.goal;
    if (s.home) {
      // the pen keeps what it has: clamp to its inside even while the gate is open
      if (g.type === 'pen') {
        for (let i = 0; i < 4; i++) {
          const [ax, az] = g.poly[i], [bx, bz] = g.poly[(i + 1) % 4], l = Math.hypot(bx - ax, bz - az);
          const nx = -(bz - az) / l, nz = (bx - ax) / l, d = (s.x - ax) * nx + (s.z - az) * nz;
          if (d < 0.8) { s.x += nx * (0.8 - d); s.z += nz * (0.8 - d); }
        }
      } else {
        const ex = s.x - g.x, ez = s.z - g.z, d = Math.hypot(ex, ez);
        if (d > g.r - 0.4) { s.x = g.x + (ex / d) * (g.r - 0.4); s.z = g.z + (ez / d) * (g.r - 0.4); }
      }
    }
    for (let k = 0; k < 2; k++) {
      Land.field(land.sheepField, s.x, s.z, o);
      if (o.d >= 0.36) break;
      s.x += o.gx * (0.36 - o.d);
      s.z += o.gz * (0.36 - o.d);
      const into = s.vx * o.gx + s.vz * o.gz;
      if (into < 0) { s.vx -= o.gx * into; s.vz -= o.gz * into; }
    }
  }

  get strays() { return this.sheep.filter((s) => !s.home && s.stray); }
  get allHome() { return this.home === this.sheep.length; }
}
