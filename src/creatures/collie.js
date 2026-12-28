// Pip and Bailey as modelled dogs. The simulation says where, how fast and in which mood; here the matching
// animations are chosen and mixed, and head, jaw and tail get their own life on top.
import * as THREE from 'three';
import { Crowd } from './rigged.js';
import { lerp, damp, clamp, smooth, angleDelta } from '../core.js';

const SIZE = 1.85;
// gait: the pace it was animated at in m/s (at this size) and its length in seconds
const GAITS = ['walk', 'trot', 'run', 'fast'], PACE = { creep: 0.9, walk: 1.2, trot: 3.5, run: 5.6, fast: 8.6 };
// from which pace to which he changes from one gait into the next; he likes to run
const CHANGE = [[1.4, 2.3], [2.8, 3.8], [6.0, 7.8]];
// the leap: which frames of the animation are run-up, flight and touching down
const LEAP = { jump: [4, 9.5, 31, 36.5], spring: [3, 8, 31, 36] };
const PASTIME = ['idle2', 'idle7', 'idle3', 'idle2', 'idle6', 'idle7', 'idle4', 'scratch'];

export class Collie {
  constructor(sim, pack, coat = 0, detail = 0) {
    this.sim = sim;
    this.pack = pack;
    this.crowd = new Crowd(pack, 1, [detail], { rim: 0.12 });
    this.group = new THREE.Group();
    this.group.add(this.crowd.group);
    const n = pack.count;
    this.Q = new Float32Array(n * 4); this.P = new Float32Array(n * 3); this.W = new Float32Array(n * 12);
    this.w = { idle: 1 };        // weights of the animations as they are now
    this.tint = [coat ? 1.1 : 0.98, coat ? 1.08 : 1.03, coat ? 1.06 : 1.14, coat];
    Object.assign(this, { t: Math.random() * 9, cycle: 0, rest: 'stand', restT: 0, past: 'idle', pastT: 0, look: 0, lookY: 0, pitch: 0, turn: 0, beat: 0 });
    const id = pack.id;
    this.neck = id.neck; this.head = id.head; this.jaw = id.mouth; this.tail = [id.Tail_01, id.Tail_02, id.Tail_03, id.Tail_04];
  }

  update(dt, land) {
    const s = this.sim, sp = s.speed, clips = this.pack.clips, want = {};
    this.t += dt; this.restT += dt; this.pastT += dt;
    this.turn = lerp(this.turn, s.turn, damp(14, dt)); // which way, and how sharply, he is curving

    // --- which animations, and how much of each ---
    const swim = smooth(0.35, 0.8, s.swim), hop = s.hop > 0 || s.gather > 0 || s.landed < 0.2 ? 1 : 0, move = smooth(0.08, 0.5, sp);
    let quick = s.run?.t < 0.35 ? 18 : 9; // out of the blocks at once
    const pose = sp > 0.3 || swim > 0.5 ? 'stand' : s.pose;
    if (pose !== this.rest) { this.rest = pose; this.restT = 0; this.past = 'idle'; this.pastT = 0; }
    if (hop) {
      if (s.gather > 0 && !this.leap) this.leap = sp > 3 ? 'jump' : 'spring'; // at a run, or from a walk
      const high = s.hop > 0 ? Math.sin(Math.min(1, s.hop) * Math.PI) ** 2 * 0.55 : 0; // legs tucked up over the wall
      this.leap ||= 'jump';
      this.cycle = 0.79; // he touches down in this step of the gallop
      want[this.leap] = 1 - high; want.soar = high; quick = 20;
    }
    else {
      this.leap = null;
      const dry = 1 - swim;
      if (swim > 0) { want.swim = swim * move; want.float = swim * (1 - move); }
      if (move > 0) {
        // slow and near sheep he stalks, otherwise he simply walks
        const g = s.gaze, near = g && g.x != null && !s.petted ? smooth(24, 13, Math.hypot(g.x - s.x, g.z - s.z) - (g.r || 0)) : 0, stalk = near * smooth(3.0, 2.2, sp);
        const aim = s.run ? Math.max(sp, 0.75 * Math.min(s.run.v, 0.9 + s.run.left * 1.25)) : sp; // sent off fast, he gallops from the first step
        let i = 0;
        while (i < 2 && aim > CHANGE[i][1]) i++;
        const u = smooth(CHANGE[i][0], CHANGE[i][1], aim);
        for (const [g2, k] of [[GAITS[i], 1 - u], [GAITS[i + 1], u]]) {
          if (k < 0.01) continue;
          const v = k * move * dry * (1 - stalk), side = clamp(Math.abs(this.turn) * 1.3);
          want[g2] = (want[g2] || 0) + v * (1 - side);
          if (side > 0.02) want[g2 + (this.turn > 0 ? 'R' : 'L')] = v * side;
        }
        if (stalk > 0.01) want.creep = stalk * move * dry;
      }
      const still = (1 - move) * dry;
      if (still > 0.01) want[this.#resting(clips)] = still;
      if (pose !== 'stand') quick = 6;
    }
    const w = this.w, k = damp(quick, dt);
    let sum = 0;
    for (const n in want) w[n] ??= 0;
    for (const n in w) { w[n] += ((want[n] || 0) - w[n]) * k; if (w[n] < 0.004 && !want[n]) delete w[n]; else sum += w[n]; }

    // --- all gaits share one cycle, so that the feet stay together when one turns into another ---
    let rate = 0, moving = 0;
    for (const n in w) { const base = n.replace(/[LR]$/, ''); if (PACE[base]) { rate += w[n] * sp / (PACE[base] * clips[n].n / 24); moving += w[n]; } }
    if (moving > 0) this.cycle += dt * clamp(rate / moving, 0.5 + 0.9 * clamp((w.run || 0) + (w.fast || 0)), 3.4);

    const { Q, P, W } = this;
    Q.fill(0); P.fill(0);
    for (const n in w) this.pack.sample(n, this.#phase(n, clips[n]), w[n] / sum, Q, P);

    // --- head: eyes on the sheep, or on you ---
    const lying = (w.lie || 0) + (w.lie2 || 0) + (w.down || 0) + (w.sleep || 0), busy = clamp((w.scratch || 0) + (w.idle3 || 0) + (w.idle4 || 0) + (w.idle6 || 0) + (w.sleep || 0) + hop);
    let yaw = 0, up = 0;
    if (s.gaze) { yaw = clamp(angleDelta(s.heading, Math.atan2(s.gaze.z - s.z, s.gaze.x - s.x)), -1.25, 1.25); up = s.gaze.up || 0; }
    const run = smooth(4.5, 7.5, sp);
    this.look = lerp(this.look, yaw * (1 - run * 0.75) * (1 - busy), damp(3, dt));
    this.lookY = lerp(this.lookY, up * (1 - busy), damp(3, dt));
    this.beat += dt * 5.6; // an easy, contented wag, not quite once a second
    const bark = s.barkT < 0.34 ? Math.sin((s.barkT / 0.34) * Math.PI) : 0, wag = clamp(s.wag + (s.petted > 0 ? 1 : 0)), beat = Math.sin(this.beat) * wag * 0.4;
    const twist = [
      [this.neck, -this.look * 0.42 - this.turn * 0.14 * move,  bark * 0.16 + this.lookY * 0.16],
      [this.head, -this.look * 0.5 - this.turn * 0.12 * move,  bark * 0.3 + this.lookY * 0.28],
      [this.jaw, 0, -bark * 0.5],
      ...this.tail.map((b, i) => [b, beat * [0.6, 0.5, 0.4, 0.3][i], -wag * (1 - lying * 0.8) * [0.5, 0.12, 0.1, 0.1][i]]),
    ];
    this.pack.solve(Q, P, W, this.crowd.bones, 0, twist);

    // --- place, with the slope under the dog ---
    const c = Math.cos(s.heading), n = Math.sin(s.heading), r = 0.55;
    const slope = Math.atan((land.ground(s.x + c * r, s.z + n * r) - land.ground(s.x - c * r, s.z - n * r)) / (2 * r));
    this.pitch = lerp(this.pitch, clamp(slope, -0.6, 0.6) * (1 - swim), damp(8, dt));
    this.crowd.begin();
    this.crowd.row();
    this.crowd.add(0, s.x, s.y + s.air - swim * 0.2, s.z, s.heading, SIZE, this.pitch, this.turn * 0.17 * smooth(3, 7.5, sp), this.tint);
    this.crowd.end();
  }

  /** Standing about, lying or sitting: goes down once, then stays, and falls asleep if nobody calls. */
  #resting(clips) {
    const end = (n) => clips[n].n / 24;
    if (this.rest === 'lie') return this.restT < end('down') / 1.35 ? 'down' : this.restT > 45 && !this.sim.guard ? 'sleep' : this.restT % 23 > 15 ? 'lie2' : 'lie';
    if (this.rest === 'sit') return this.restT < end('sitDown') / 1.2 ? 'sitDown' : this.restT % 17 > 9 ? 'sit2' : 'sit';
    if (this.pastT > end(this.past)) { this.pastT = 0; this.past = this.past === 'idle' ? PASTIME[Math.floor(Math.random() * PASTIME.length)] : 'idle'; }
    return this.past;
  }
  #phase(n, c) {
    const base = n.replace(/[LR]$/, '');
    if (PACE[base]) return this.cycle + c.lead;
    if (LEAP[n]) {
      const { hop, gather, landed } = this.sim, [a, b, d, e] = LEAP[n];
      return (hop > 0 ? lerp(b, d, Math.min(1, hop)) : landed < 0.5 ? Math.min(e, d + landed * 24) : lerp(a, b, gather || 0)) / (c.n - 1);
    }
    if (n === 'soar') return this.sim.hop;
    if (n === 'down') return (this.restT * 24 * 1.35) / (c.n - 1);
    if (n === 'sitDown') return (this.restT * 24 * 1.2) / (c.n - 1);
    if (n === this.past) return (this.pastT * 24) / c.n;
    return (this.t * 24 * (n === 'swim' ? 1.25 : 1)) / c.n;
  }
}
