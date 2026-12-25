// Steering by pushes: Pip sets off at once, runs on by himself, and a flock can be brought home like that.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { Flock } from '../src/sim/flock.js';
import { Dog } from '../src/sim/dog.js';
import { autopilot } from '../src/sim/autopilot.js';

const DT = 1 / 30;

const run = (dog, s, each) => { for (let t = 0; t < s - 1e-9; t += DT) { each?.(t); dog.update(DT, null); } };

test('a push is followed at once and then run out by itself', () => {
  const dog = new Dog(new Land(LEVELS[0]), 0, 40), x = dog.x;
  dog.push(1, 0, 8, 15, true); run(dog, 0.15);
  assert.ok(dog.vx > 6, `only ${dog.vx.toFixed(1)} m/s after 0.15 s`);
  run(dog, 5);
  assert.ok(Math.abs(dog.x - x - 15) < 1.5, `ran ${(dog.x - x).toFixed(1)} m of 15`);
  assert.equal(dog.pose, 'lie');
});

test('a push the other way turns him round, a halt stops him', () => {
  const dog = new Dog(new Land(LEVELS[0]), 0, 40);
  dog.push(1, 0, 10, 25, true); run(dog, 0.8);
  dog.push(-1, 0, 10, 25, true); run(dog, 0.3);
  assert.ok(dog.vx < -5, `${dog.vx.toFixed(1)} m/s`);
  dog.halt(); run(dog, 0.7);
  assert.ok(dog.speed < 0.4);
});

test('a trembling finger gives a straight run', () => {
  const dog = new Dog(new Land(LEVELS[0]), 0, 40);
  let lo = 0, hi = 0;
  run(dog, 1.5, (t) => { const a = Math.sin(t * 97) * 0.35; dog.push(Math.cos(a), Math.sin(a), 6, 9, !t); if (dog.speed > 1) { const h = Math.atan2(dog.vz, dog.vx); lo = Math.min(lo, h); hi = Math.max(hi, h); } });
  assert.ok(hi - lo < 0.2, `heading swings by ${((hi - lo) * 57).toFixed(0)} degrees`);
});

test('leaps a wall in one go, even if he is stopped halfway', () => {
  const land = new Land(LEVELS[0]), w = land.walls[0].pts, k = Math.floor(w.length / 2), [ax, az] = w[k], [bx, bz] = w[k + 1], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
  const dog = new Dog(land, ax - nx * 4, az - nz * 4), side = () => (dog.x - ax) * nx + (dog.z - az) * nz;
  for (let s = 0; s < 2; s += DT) { if (!s) dog.push(nx, nz, 6, 20, true); if (dog.events.length) dog.halt(); dog.update(DT, null); }
  assert.deepEqual([dog.events.length, dog.air], [1, 0]);
  assert.ok(side() > 0.5, `ended ${side().toFixed(1)} m past the wall`);
});

test('never gets into a tree', () => {
  const land = new Land(LEVELS[0]), t = land.trees[0], dog = new Dog(land, t.x - 5, t.z), o = {};
  for (let s = 0; s < 4; s += DT) { dog.push(1, 0, 11, 20); dog.update(DT, null); assert.ok(Land.field(land.dogField, dog.x, dog.z, o).d > 0.1); }
});

// A push about every second, around the sheep where they are in the way.
for (const level of LEVELS.filter((l) => ['meadow-morning', 'cliffs-afternoon', 'bridge-noon'].includes(l.id))) test(`${level.id} can be finished by pushes`, () => {
  const land = new Land(level), flock = new Flock(land, Number(process.env.SEED || 5)), dog = new Dog(land, ...level.dog), mem = {}, ask = new Dog(land, 0, 0);
  let t = 0, next = 0;
  for (; t < 900 && !flock.allHome; t += DT) {
    Object.assign(ask, { x: dog.x, z: dog.z });
    autopilot(ask, flock, land, mem);
    const q = ask.target, near = (g) => Math.hypot(g.x - q.x, g.z - q.z), m = flock.groups.reduce((a, g) => (near(g) < near(a) ? g : a));
    let dx = q.x - dog.x, dz = q.z - dog.z;
    const l = Math.hypot(dx, dz) || 1, bx = dog.x - m.x, bz = dog.z - m.z, b = Math.hypot(bx, bz) || 1, keep = Math.min(m.r, 13) + 4.5;
    dx /= l; dz /= l;
    if (b < keep + 1.5 && dx * bx + dz * bz < 0 && l > keep) { const s = Math.sign(bx * dz - bz * dx) || 1; dx = (-bz / b) * s + (bx / b) * 0.3; dz = (bx / b) * s + (bz / b) * 0.3; }
    if (t >= next) { next = t + 0.9; if (l < 0.7) dog.halt(); else dog.push(dx, dz, l > 12 ? 10 : l > 4 ? 6 : 2.2, Math.min(l, 14), true); }
    dog.update(DT, flock);
    flock.update(DT, dog);
  }
  console.log(`  ${level.id}: ${flock.home}/${flock.sheep.length} home after ${t.toFixed(0)} s of pushes`);
  assert.ok(flock.allHome, `only ${flock.home} of ${flock.sheep.length} came home`);
});
