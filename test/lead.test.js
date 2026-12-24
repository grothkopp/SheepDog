// Leading Pip by hand: he moves with the finger at once, stops with it, and a flock can be brought home like that.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { Flock } from '../src/sim/flock.js';
import { Dog } from '../src/sim/dog.js';
import { autopilot } from '../src/sim/autopilot.js';

const DT = 1 / 30;

test('answers within a tenth of a second and stops as quickly', () => {
  const dog = new Dog(new Land(LEVELS[0]), 0, 40), run = (s) => { for (let t = 0; t < s - 1e-9; t += DT) dog.update(DT, null); };
  dog.lead = { x: 8, z: 0 }; run(0.1);
  assert.ok(dog.vx > 6.5, `right at ${dog.vx.toFixed(1)} m/s`);
  dog.lead = { x: 0, z: -8 }; run(0.1);
  assert.ok(dog.vz < -6.5 && dog.vx < 1.5, 'turns at once');
  dog.halt(); run(0.6);
  assert.ok(dog.speed < 0.4, `still ${dog.speed.toFixed(1)} m/s`);
  run(2);
  assert.equal(dog.pose, 'lie');
});

test('leaps a wall in one go, even if the finger stops halfway', () => {
  const land = new Land(LEVELS[0]), w = land.walls[0].pts, k = Math.floor(w.length / 2), [ax, az] = w[k], [bx, bz] = w[k + 1], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
  const dog = new Dog(land, ax - nx * 4, az - nz * 4), side = () => (dog.x - ax) * nx + (dog.z - az) * nz;
  for (let s = 0; s < 2; s += DT) { dog.lead = dog.events.length ? null : { x: nx * 6, z: nz * 6 }; dog.update(DT, null); }
  assert.deepEqual([dog.events.length, dog.air], [1, 0]);
  assert.ok(side() > 0.5, `ended ${side().toFixed(1)} m past the wall`);
});

test('never gets into a tree', () => {
  const land = new Land(LEVELS[0]), t = land.trees[0], dog = new Dog(land, t.x - 5, t.z), o = {};
  for (let s = 0; s < 4; s += DT) { dog.lead = { x: 12, z: 0 }; dog.update(DT, null); assert.ok(Land.field(land.dogField, dog.x, dog.z, o).d > 0.1); }
});

// Strokes of a second with a short lift in between, in a curve around the sheep where they are in the way.
for (const level of LEVELS.slice(0, 3)) test(`${level.id} can be finished by hand`, () => {
  const land = new Land(level), flock = new Flock(land, Number(process.env.SEED || 5)), dog = new Dog(land, ...level.dog), mem = {}, ask = new Dog(land, 0, 0);
  let t = 0;
  for (; t < 900 && !flock.allHome; t += DT) {
    Object.assign(ask, { x: dog.x, z: dog.z });
    autopilot(ask, flock, land, mem);
    const q = ask.target, near = (g) => Math.hypot(g.x - q.x, g.z - q.z), m = flock.groups.reduce((a, g) => (near(g) < near(a) ? g : a));
    let dx = q.x - dog.x, dz = q.z - dog.z;
    const l = Math.hypot(dx, dz) || 1, bx = dog.x - m.x, bz = dog.z - m.z, b = Math.hypot(bx, bz) || 1, keep = Math.min(m.r, 13) + 4.5;
    dx /= l; dz /= l;
    if (b < keep + 1.5 && dx * bx + dz * bz < 0 && l > keep) { const s = Math.sign(bx * dz - bz * dx) || 1; dx = (-bz / b) * s + (bx / b) * 0.3; dz = (bx / b) * s + (bz / b) * 0.3; }
    const v = t % 1.3 > 1 || l < 0.7 ? 0 : l > 12 ? 11 : l > 4 ? 6 : 2.5;
    dog.lead = { x: dx * v, z: dz * v };
    dog.update(DT, flock);
    flock.update(DT, dog);
  }
  console.log(`  ${level.id}: ${flock.home}/${flock.sheep.length} home after ${t.toFixed(0)} s by hand`);
  assert.ok(flock.allHome, `only ${flock.home} of ${flock.sheep.length} came home`);
});
