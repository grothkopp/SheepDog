// The flock as modelled sheep: every one mixes its own animations from what it is up to.
import { Crowd } from './rigged.js';
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core.js';
import { Herd, RIGS } from './herd.js';
import { sheepBody } from './bodies.js';

const SIZE = 1.34, GAITS = ['walk', 'trot', 'run'], PACE = { walk: 0.71, trot: 2.05, run: 4.1 }, NAMES = ['idle', 'idle2', 'idle3', 'idle5', 'eat', 'walk', 'trot', 'run', 'down', 'lie', 'lie2', 'up', 'leap'];
const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere(), at = new THREE.Vector3();

export class Fold {
  constructor(sheep, pack, quality) {
    this.pack = pack;
    this.sheep = sheep;
    this.crowd = new Crowd(pack, sheep.length, quality ? [0, 1, 2] : [1, 1, 2], { rim: 0.09 });
    this.group = this.crowd.group;
    this.nose = ['neck_01', 'neck_02', 'head', 'mouth', 'ear_1.L', 'ear_1.R'].map((n) => pack.id[n]);
    this.reach = [[0, 34], [20, 46], [30, 62]][quality]; // up to where each level of detail is used, in metres
    this.view = sheep.map((s, i) => {
      const v = 0.94 + s.tone * 0.12, brown = i > 0 && s.tone < 0.035; // now and then a brown one
      return { w: new Float32Array(NAMES.length), want: new Float32Array(NAMES.length), cycle: s.tone * 7, t: s.tone * 50, rest: 0, restT: 9, idle: s.id % 4, tint: brown ? [1.15, 1.05, 0.95, 2] : [1.8 * v, 1.76 * v, 1.62 * v, s.dark ? 1 : 0], fresh: true, nib: 0 };
    });
  }

  /** Without a camera everybody is drawn, for the photo album. */
  update(cam, dt = 0) {
    const { pack, crowd, view } = this, clips = pack.clips, k = damp(7, dt);
    if (cam) frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    crowd.begin();
    this.sheep.forEach((s, i) => {
      const v = view[i], want = v.want, size = SIZE * s.size, sp = s.speed / size * SIZE;
      v.t += dt; v.restT += dt;
      want.fill(0);
      // resting: down once, then stay; up again when it is time, or at once when driven
      const lie = s.lieWish && s.speed < 0.15 ? 1 : 0;
      if (lie !== v.rest) { v.rest = lie; v.restT = v.fresh ? 9 : 0; }
      const move = smooth(0.12, 0.45, sp);
      if (s.hop > 0.02) want[12] = 1;
      else {
        if (move > 0) {
          let g = sp > PACE.trot ? 1 : 0;
          const u = smooth(0.3, 0.75, (sp - PACE[GAITS[g]]) / (PACE[GAITS[g + 1]] - PACE[GAITS[g]]));
          want[5 + g] = move * (1 - u);
          want[6 + g] = move * u;
        }
        const still = 1 - move;
        if (v.rest) want[v.restT < 1.45 ? 8 : v.t % 31 > 17 ? 10 : 9] = still;
        else if (v.restT < 1.4 && !v.fresh && s.stress < 0.07) want[11] = still;
        else { const eat = smooth(0.3, 0.7, s.graze); want[4] = still * eat; want[v.t % 19 > 11 ? v.idle : 0] += still * (1 - eat); }
      }
      let sum = 0, rate = 0, moving = 0;
      const w = v.w;
      for (let a = 0; a < w.length; a++) {
        w[a] = v.fresh ? want[a] : w[a] + (want[a] - w[a]) * k;
        if (w[a] < 0.02) { if (!want[a]) w[a] = 0; continue; }
        sum += w[a];
        const name = NAMES[a], pace = PACE[name];
        if (pace) { rate += w[a] * sp / (pace * clips[name].n / 24); moving += w[a]; }
      }
      v.fresh = false;
      if (moving > 0) v.cycle += dt * Math.min(rate / moving, 3.6);

      // out of view, and too far out to cast a shadow into it
      if (cam && !frustum.intersectsSphere(ball.set(at.set(s.x, s.y, s.z), 7))) return;
      const o = crowd.row();
      let first = true;
      for (let a = 0; a < w.length; a++) {
        if (w[a] < 0.02) continue;
        const name = NAMES[a], c = clips[name];
        const phase = PACE[name] ? v.cycle + c.lead : name === 'leap' ? lerp(9, 27, clamp(0.5 - s.hopV / 6)) / (c.n - 1) : c.loop ? (v.t * 24) / c.n : (v.restT * 24) / (c.n - 1);
        pack.mix(name, phase, w[a] / sum, crowd.bones, o, first);
        first = false;
      }
      v.nib += ((move > 0 && s.hop <= 0.02 ? s.graze * smooth(1.1, 0.7, sp) : 0) - v.nib) * k; // a few steps with the nose still in the grass
      const nib = v.nib * (w[5] / sum);
      if (nib > 0.02) pack.over('eat', (v.t * 24) / clips.eat.n, nib, crowd.bones, o, this.nose);
      const d = cam ? at.distanceTo(cam.position) : 0;
      crowd.add(d < this.reach[0] ? 0 : d < this.reach[1] ? 1 : 2, s.x, s.y + s.hop * 0.7, s.z, s.heading, size, 0, 0, v.tint);
    });
    crowd.end();
  }
}

/** The same flock with the bodies made in code, for a copy of the game without the bought models. */
export class Woolly {
  constructor(sheep, quality) {
    for (const s of sheep) s.tint = s.dark ? [0.035, 0.032, 0.03, 0] : [0.72, 0.62, 0.48, 0];
    this.near = [34, 40, 44][quality];
    this.herds = [[0.082, 0.07, 0.06], [0.12, 0.105, 0.095]].map((cell) => new Herd(sheepBody(cell[quality]), sheep, RIGS.sheep, { sheep: true }));
    this.group = new THREE.Group();
    this.group.add(...this.herds.map((h) => h.mesh));
  }
  update(cam) {
    if (cam) { this.herds[0].update(cam, 0, this.near); this.herds[1].update(cam, this.near); return; }
    this.herds[0].update();
    this.herds[1].mesh.visible = false;
  }
}
