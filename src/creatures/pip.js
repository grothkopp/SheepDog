// Pip the border collie: a sculpted, skinned model with a procedural gait.
import * as THREE from 'three';
import { sculpt, skinned } from './sdf.js';
import { patch } from '../gfx/globals.js';
import { rgb } from '../gfx/geo.js';
import { lerp, damp, clamp, smooth, noise2, angleDelta } from '../core.js';

const COAL = '#1d1c20', WHITE = '#f3efe6';
// name: [parent, pivot]
const BONES = {
  body: [null, [0, 0.5, 0]],
  chest: ['body', [0.05, 0.5, 0]],
  neck: ['chest', [0.3, 0.56, 0]],
  head: ['neck', [0.44, 0.72, 0]],
  earL: ['head', [0.47, 0.84, 0.06]],
  earR: ['head', [0.47, 0.84, -0.06]],
  jaw: ['head', [0.55, 0.74, 0]],
  tail1: ['body', [-0.4, 0.52, 0]],
  tail2: ['tail1', [-0.6, 0.4, 0]],
  fl1: ['chest', [0.22, 0.42, 0.09]], fl2: ['fl1', [0.19, 0.23, 0.09]],
  fr1: ['chest', [0.22, 0.42, -0.09]], fr2: ['fr1', [0.19, 0.23, -0.09]],
  hl1: ['body', [-0.27, 0.42, 0.09]], hl2: ['hl1', [-0.22, 0.25, 0.095]], hl3: ['hl2', [-0.36, 0.16, 0.095]],
  hr1: ['body', [-0.27, 0.42, -0.09]], hr2: ['hr1', [-0.22, 0.25, -0.095]], hr3: ['hr2', [-0.36, 0.16, -0.095]],
};
const NAMES = Object.keys(BONES), ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));

function buildGeometry(BLACK) {
  const B = (bone, a, b, ra, rb, col = BLACK, k = 0.05, extra = {}) => ({ a, b, ra, rb, bone: ID[bone], col, k, ...extra });
  const E = (bone, a, r, col = BLACK, k = 0.06, extra = {}) => ({ a, r, bone: ID[bone], col, k, ...extra });
  const prims = [
    E('body', [-0.27, 0.5, 0], [0.17, 0.145, 0.12]),
    B('body', [-0.25, 0.5, 0], [0.12, 0.5, 0], 0.125, 0.14, BLACK, 0.06, { blend: 0.25 }),
    E('chest', [0.17, 0.49, 0], [0.19, 0.18, 0.135], BLACK, 0.06, { blend: 0.25 }),
    E('chest', [0.29, 0.47, 0], [0.115, 0.165, 0.115], WHITE, 0.05, { fluff: 2 }),
    B('neck', [0.27, 0.56, 0], [0.43, 0.72, 0], 0.135, 0.105, WHITE, 0.06, { blend: 0.14, fluff: 1.8 }),
    E('head', [0.495, 0.79, 0], [0.108, 0.092, 0.094], BLACK, 0.03),
    B('head', [0.55, 0.768, 0], [0.70, 0.746, 0], 0.054, 0.031, WHITE, 0.028),
    B('jaw', [0.56, 0.736, 0], [0.675, 0.715, 0], 0.032, 0.020, WHITE, 0.012, { blend: 0.02 }),
    B('earL', [0.455, 0.845, 0.062], [0.44, 0.905, 0.088], 0.045, 0.031, BLACK, 0.02, { blend: 0.03, fluff: 0.4 }),
    B('earL', [0.44, 0.905, 0.088], [0.495, 0.89, 0.115], 0.03, 0.014, BLACK, 0.015, { fluff: 0.4 }),
    B('earR', [0.455, 0.845, -0.062], [0.44, 0.905, -0.088], 0.045, 0.031, BLACK, 0.02, { blend: 0.03, fluff: 0.4 }),
    B('earR', [0.44, 0.905, -0.088], [0.495, 0.89, -0.115], 0.03, 0.014, BLACK, 0.015, { fluff: 0.4 }),
    B('tail1', [-0.4, 0.51, 0], [-0.6, 0.4, 0], 0.052, 0.078, BLACK, 0.04, { fluff: 2 }),
    B('tail2', [-0.6, 0.4, 0], [-0.8, 0.34, 0], 0.082, 0.034, BLACK, 0.04, { fluff: 2 }),
  ];
  for (const s of ['l', 'r']) {
    const z = s === 'l' ? 1 : -1, F = `f${s}`, H = `h${s}`;
    prims.push(
      B(`${F}1`, [0.21, 0.42, 0.085 * z], [0.19, 0.24, 0.09 * z], 0.068, 0.042, BLACK, 0.03),
      B(`${F}2`, [0.19, 0.23, 0.09 * z], [0.205, 0.05, 0.09 * z], 0.037, 0.028, WHITE, 0.02),
      B(`${F}2`, [0.21, 0.032, 0.09 * z], [0.245, 0.028, 0.09 * z], 0.032, 0.028, WHITE, 0.02),
      B(`${H}1`, [-0.27, 0.42, 0.08 * z], [-0.23, 0.27, 0.09 * z], 0.095, 0.06, BLACK, 0.03),
      B(`${H}2`, [-0.23, 0.25, 0.095 * z], [-0.35, 0.165, 0.095 * z], 0.048, 0.032, BLACK, 0.02),
      B(`${H}3`, [-0.36, 0.16, 0.095 * z], [-0.335, 0.045, 0.095 * z], 0.03, 0.026, WHITE, 0.015),
      B(`${H}3`, [-0.33, 0.032, 0.095 * z], [-0.29, 0.028, 0.095 * z], 0.032, 0.027, WHITE, 0.02),
    );
  }
  const bl = rgb(BLACK), wh = rgb(WHITE);
  const g = sculpt(prims, {
    cell: 0.0215, fluff: 0.010, fluffScale: 30,
    paint: ([x, y, z], c, p) => {
      const n = noise2(x * 30, y * 30 + z * 22) - 0.5, name = NAMES[p.bone];
      let w = c === p.rgb && p.col === WHITE ? 1 : 0;
      if (name === 'head') w = Math.abs(z) < 0.011 + Math.max(0, x - 0.55) * 0.62 + n * 0.006 || (y < 0.733 && x > 0.5) ? 1 : 0; // blaze
      if (name === 'neck' || name === 'chest') w = x + (0.62 - y) * -0.1 > 0.30 + n * 0.05 || y < 0.40 + n * 0.05 ? 1 : 0;
      if (name === 'neck' && y > 0.70 + n * 0.04 && x < 0.46) w = 0;
      if (name === 'body') w = y < 0.385 + n * 0.03 ? 1 : 0;
      if (name === 'tail2') w = x < -0.70 + n * 0.04 ? 1 : 0;
      const o = (w ? wh : bl).map((v) => v * (0.85 + n * 0.5));
      return o;
    },
    balls: [
      { p: [0.722, 0.762, 0], r: 0.0165, col: '#0b0a0b', bone: ID.head }, { p: [0.728, 0.757, 0.009], r: 0.0115, col: '#0b0a0b', bone: ID.head }, { p: [0.728, 0.757, -0.009], r: 0.0115, col: '#0b0a0b', bone: ID.head },
      { p: [0.576, 0.811, 0.051], r: 0.0205, col: '#3a1d0a', bone: ID.head }, { p: [0.576, 0.811, -0.051], r: 0.0205, col: '#3a1d0a', bone: ID.head },
      { p: [0.585, 0.812, 0.0555], r: 0.0148, col: '#080606', bone: ID.head }, { p: [0.585, 0.812, -0.0555], r: 0.0148, col: '#080606', bone: ID.head },
      { p: [0.594, 0.820, 0.0645], r: 0.0055, col: '#ffffff', bone: ID.head }, { p: [0.594, 0.820, -0.0645], r: 0.0055, col: '#ffffff', bone: ID.head },
    ],
  });
  return skinned(g);
}

const shapes = {};

export class Pip {
  constructor(sim, coat = COAL) {
    this.sim = sim;
    this.group = new THREE.Group();
    const shape = (shapes[coat] ||= buildGeometry(coat));
    this.bones = {};
    const list = [];
    for (const n of NAMES) {
      const [parent, p] = BONES[n], b = new THREE.Bone();
      b.rotation.order = 'YZX';
      const q = parent ? BONES[parent][1] : [0, 0, 0];
      b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (parent) this.bones[parent].add(b);
      this.bones[n] = b;
      list.push(b);
    }
    this.rest = this.bones.body.position.clone();
    const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'pip', {
      fOut: 'outgoingLight += (uSunCol*0.10 + 0.02)*pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.2);',
    });
    m.defines = { WRAP: '0.4' };
    this.mesh = new THREE.SkinnedMesh(shape, m);
    this.mesh.add(this.bones.body);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.scale.setScalar(1.42); // a touch larger than life, he is the hero
    this.group.add(this.mesh);
    this.k = { lie: 0, sit: 0, move: 0, run: 0, creep: 0, air: 0 };
    this.t = 0;
    this.blink = 0;
    this.look = 0;
    this.lookY = 0;
    this.pitch = 0;
  }

  update(dt, land) {
    const s = this.sim, k = this.k, b = this.bones, d = (key, v, r) => { k[key] += (v - k[key]) * damp(r, dt); };
    this.t += dt;
    const t = this.t, sp = s.speed;
    d('lie', s.pose === 'lie' && sp < 0.3 ? 1 : 0, sp > 0.3 ? 11 : 4);
    d('sit', s.pose === 'sit' && sp < 0.3 ? 1 : 0, 4);
    d('move', smooth(0.05, 0.9, sp), 10);
    d('run', smooth(5.2, 7.8, sp), 6);
    d('creep', sp > 0.1 ? smooth(3.4, 1.2, sp) : 0, 4);
    d('air', s.hop > 0 ? 1 : 0, 14);
    const { lie, sit, move, run, creep, air } = k, ph = s.phase, still = 1 - move;

    // slope under the dog
    const c = Math.cos(s.heading), n = Math.sin(s.heading), r = 0.5;
    const pf = (land.ground(s.x + c * r, s.z + n * r) - land.ground(s.x - c * r, s.z - n * r)) / (2 * r);
    this.pitch = lerp(this.pitch, clamp(Math.atan(pf), -0.6, 0.6), damp(8, dt));
    this.group.position.set(s.x, s.y + s.air, s.z);
    this.group.rotation.set(0, -s.heading, 0);
    const jump = air ? (0.5 - s.hop) * 1.1 * air : 0;
    this.mesh.rotation.z = this.pitch + jump;
    this.mesh.rotation.x = -s.turn * 0.16 * run;

    // --- trunk ---
    const bounce = Math.abs(Math.sin(ph)) * 0.028 * move * (1 - run) + Math.sin(ph * 1.0 + 1.2) * 0.05 * run;
    b.body.position.set(this.rest.x, this.rest.y + bounce - lie * 0.335 - sit * 0.10 - creep * 0.075, 0);
    b.body.rotation.set(0, -s.turn * 0.15, sit * 0.62 + Math.sin(ph + 0.3) * 0.13 * run);
    b.chest.rotation.set(0, s.turn * -0.25, -Math.sin(ph + 0.9) * 0.20 * run - sit * 0.10);

    // --- legs: trot pairs diagonals, gallop pairs front and back ---
    const leg = (up, lo, off, front, side) => {
      const trot = off, gallop = (front ? 0 : 2.7) + side * 0.55;
      const a = ph + lerp(trot, gallop, run), amp = lerp(0.50, 0.95, run) * move * lerp(1, 0.75, creep);
      const swing = Math.sin(a) * amp, lift = Math.max(0, Math.cos(a)) * amp;
      b[up].rotation.z = swing + (front ? 0.30 : -0.10) * creep;
      b[lo].rotation.z = front ? -lift * 1.25 - 0.42 * creep : lift * 0.55 + 0.12 * creep;
      return [swing, lift];
    };
    const legs = [['fl', 0, 1, 0], ['fr', Math.PI, 1, 1], ['hl', Math.PI, 0, 0], ['hr', 0, 0, 1]];
    for (const [q, off, front, side] of legs) {
      const [, lift] = leg(`${q}1`, `${q}2`, off, front, side);
      const u = b[`${q}1`].rotation, l = b[`${q}2`].rotation;
      if (front) {
        // sphinx pose; sitting keeps the front legs straight down
        u.z = lerp(u.z, 1.18, lie); l.z = lerp(l.z, 0.42, lie);
        u.z += -sit * 0.52;
        u.z += air * (s.hop < 0.5 ? 0.9 : 0.5); l.z -= air * (s.hop < 0.5 ? 1.3 : 0.2);
        b[`${q}1`].position.y = BONES[`${q}1`][1][1] - 0.5 - lie * -0.02;
      } else {
        const f = b[`${q}3`].rotation;
        f.z = -lift * 0.9 - 0.1 * creep;
        u.z = lerp(u.z, 1.15, lie); l.z = lerp(l.z, -1.05, lie); f.z = lerp(f.z, 1.35, lie);
        u.z += sit * 0.55; l.z += -sit * 1.05; f.z += sit * 0.32;
        u.z -= air * 0.8; l.z += air * 0.3;
        u.y = (side ? 1 : -1) * 0.25 * lie;
      }
    }

    // --- head: eyes on the sheep, or on you ---
    let yaw = 0, up = 0;
    if (s.gaze) {
      yaw = clamp(angleDelta(s.heading, Math.atan2(s.gaze.z - s.z, s.gaze.x - s.x)), -1.25, 1.25);
      up = s.gaze.up || 0;
    }
    this.look = lerp(this.look, yaw * (1 - run * 0.8), damp(3, dt));
    this.lookY = lerp(this.lookY, up, damp(3, dt));
    const pant = Math.sin(t * 9) * 0.5 + 0.5, breath = Math.sin(t * 2.1);
    b.neck.rotation.set(0, -this.look * 0.45, -0.95 * creep * 0.75 - 0.20 * run + 0.12 * lie + 0.05 * breath * still + Math.sin(ph * 2) * 0.05 * move - sit * 0.22 - air * 0.2);
    const bark = s.barkT < 0.34 ? Math.sin((s.barkT / 0.34) * Math.PI) : 0;
    b.head.rotation.set(-this.look * 0.18 * still, -this.look * 0.55, 0.72 * creep * 0.75 + 0.16 * run + bark * 0.38 + this.lookY * 0.45 + sit * -0.2 - this.pitch * 0.5);
    b.neck.rotation.z += bark * 0.14;
    b.jaw.rotation.z = -bark * 0.55 - (0.05 + 0.10 * pant) * (still * 0.7 + run) * (1 - creep);
    const alert = Math.max(creep, bark) * 0.28, tw = Math.sin(t * 0.9) > 0.985 ? 0.4 : 0;
    b.earL.rotation.set(0.1 - tw, 0, -alert + run * 0.75 + Math.sin(ph) * 0.18 * run);
    b.earR.rotation.set(-0.1, 0, -alert + run * 0.75 + Math.cos(ph) * 0.18 * run);

    // --- tail: low while working, happy when it is done ---
    const wag = s.wag + (s.petted > 0 ? 1 : 0), w = Math.sin(t * (6 + wag * 6)) * (0.10 + 0.62 * clamp(wag)) * (0.35 + still);
    b.tail1.rotation.set(0, w, 0.32 * (creep + (1 - clamp(wag)) * 0.35) - 0.55 * run - 0.65 * clamp(wag) * (1 - lie * 0.6) - lie * 0.28 - sit * 0.62);
    b.tail2.rotation.set(0, w * 0.8 + Math.sin(ph) * 0.12 * move, 0.12 * creep - 0.12 * run - 0.42 * clamp(wag));
  }
}
