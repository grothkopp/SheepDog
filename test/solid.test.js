// Nobody walks through things, and dog and sheep not through each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land, circleOf } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { Flock } from '../src/sim/flock.js';
import { Dog } from '../src/sim/dog.js';
import { makeRng } from '../src/core.js';

const at = (F, x, z) => Land.field(F, x, z, {}).d;
const LANDS = LEVELS.map((l) => new Land(l));

test('the open gate is solid and leaves the way in free', () => {
  for (const land of LANDS) {
    const g = land.goal;
    if (!g.leaf) continue;
    const [ax, az, bx, bz] = g.leaf;
    for (const t of [0.1, 0.5, 0.95]) for (const F of [land.sheepField, land.dogField]) assert.ok(at(F, ax + (bx - ax) * t, az + (bz - az) * t) < 0.1, `${land.level.id}: gate`);
    assert.ok(at(land.sheepField, ...g.gateMid) > 2, `${land.level.id}: way in`);
  }
});

test('a dog leaps over the shut gate', () => {
  const land = new Land(LEVELS[0]), g = land.goal, [x, z] = g.gateMid, dog = new Dog(land, x + g.out[0] * 5, z + g.out[1] * 5);
  const run = () => { dog.push(-g.out[0], -g.out[1], 6, 10, true); for (let t = 0; t < 1.5; t += 1 / 30) dog.update(1 / 30); return dog.events.splice(0); };
  assert.deepEqual(run(), []);
  Object.assign(dog, { x: x + g.out[0] * 5, z: z + g.out[1] * 5 });
  land.shutGate(true);
  assert.deepEqual(run(), ['hop']);
  land.shutGate(false);
  assert.ok(at(land.hopField, x, z) > 2);
});

test('standing stones, dolmens, boats and houses are solid', () => {
  for (const land of LANDS) {
    const lv = land.level, spots = [...(lv.stones || []).flatMap(circleOf), ...[...(lv.dolmens || []), ...(lv.boats || [])].map((q) => [q.x, q.z])];
    for (const h of land.houses) for (const a of [-1, 1]) for (const b of [-1, 1]) { const u = (a * h.w) / 2, v = (b * h.d) / 2, c = Math.cos(h.yaw || 0), s = Math.sin(h.yaw || 0); spots.push([h.x + u * c + v * s, h.z - u * s + v * c]); }
    for (const [x, z] of spots) for (const F of [land.sheepField, land.dogField]) assert.ok(at(F, x, z) < 0.35, `${lv.id}: ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('the dog never runs through a sheep', () => {
  for (const id of ['meadow-morning', 'cliffs-afternoon']) {
    const land = LANDS.find((l) => l.level.id === id), flock = new Flock(land, 3), dog = new Dog(land, ...land.level.dog), rng = makeRng(5);
    let inside = 0;
    for (let i = 0; i < 60 * 90; i++) {
      if (i % 70 === 0) { const s = rng.pick(flock.sheep), a = Math.atan2(s.z - dog.z, s.x - dog.x) + rng.range(-0.3, 0.3), v = rng.range(2, 11); dog.push(Math.cos(a), Math.sin(a), v, v * 2, true); }
      dog.update(1 / 60, flock); flock.update(1 / 60, dog);
      if (dog.air < 0.6 && flock.sheep.some((s) => Math.hypot(s.x - dog.x, s.z - dog.z) < 0.5)) inside++;
    }
    assert.ok(inside < 20, `${id}: ${inside} of 5400 moments`);
  }
});

test('a sheep right in the way is leapt over', () => {
  const land = LANDS[0], flock = new Flock(land, 3), dog = new Dog(land, 0, 40), s = flock.sheep[0];
  flock.sheep = [s]; flock.groups = [];
  Object.assign(s, { x: 7, z: 40, heading: Math.PI / 2, vx: 0, vz: 0 });
  dog.push(1, 0, 8, 16, true);
  for (let t = 0; t < 2; t += 1 / 60) dog.update(1 / 60, flock);
  assert.deepEqual(dog.events, ['over']);
  assert.ok(dog.x > 10 && Math.abs(dog.z - 40) < 0.6 && Math.hypot(s.x - 7, s.z - 40) < 0.5);
});

test('a sharp turn bends the dog for a while, a slight one hardly', () => {
  const bend = (deg) => { const dog = new Dog(LANDS[0], 0, 40), a = (deg * Math.PI) / 180; dog.push(1, 0, 8, 30, true); for (let i = 0; i < 60; i++) dog.update(1 / 60); dog.push(Math.cos(a), Math.sin(a), 8, 30, true); let n = 0, top = 0; for (let i = 0; i < 60; i++) { dog.update(1 / 60); top = Math.max(top, dog.turn); if (dog.turn > 0.5) n++; } return [top, n / 60]; };
  const [sharp, long] = bend(140), [slight] = bend(20);
  assert.ok(sharp > 0.85 && long > 0.3 && slight < 0.3, `${sharp} ${long} ${slight}`);
});

test('a frame without time leaves the dog as he is', () => {
  const dog = new Dog(LANDS[0], 0, 40), flock = new Flock(LANDS[0], 3);
  dog.push(1, 1, 8, 16, true); dog.update(1 / 60, flock); dog.update(0, flock); dog.update(1 / 60, flock);
  assert.ok(Number.isFinite(dog.heading + dog.turn + dog.x + dog.z));
});
