// The dog left on guard: sheep go round him, and a gap he lies in stays shut until he is led away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { Flock } from '../src/sim/flock.js';
import { Dog, GUARD } from '../src/sim/dog.js';
import { autopilot } from '../src/sim/autopilot.js';

const DT = 1 / 30;

for (const level of LEVELS.filter((l) => l.duet)) test(`${level.id}: Bailey keeps the field shut, and opens it at the end`, () => {
  const land = new Land(level), flock = new Flock(land, Number(process.env.SEED || 5)), pip = new Dog(land, ...level.dog), bailey = new Dog(land, ...level.lure.gap), mem = {};
  const inside = new Set(flock.sheep.filter((s) => s.fed)), { to, field } = level.lure;
  assert.ok(inside.size > 5 && inside.size < flock.sheep.length / 2);
  bailey.settle();
  let shut = true, near = Infinity, t = 0;
  for (; t < 900 && !flock.allHome; t += DT) {
    // the shepherd leaves those in the field alone until all others are home, then takes Bailey aside
    let seen = flock;
    if (shut) { const groups = flock.groups.filter((g) => !g.m.every((i) => inside.has(flock.sheep[i]))); seen = { sheep: flock.sheep, groups, main: groups[0] || flock.main }; }
    autopilot(pip, seen, land, mem);
    if (shut && flock.sheep.every((s) => s.home || inside.has(s))) { shut = false; bailey.push(-0.5, -0.86, 4, 9, true); }
    pip.update(DT, flock); bailey.update(DT, flock); pip.apart(bailey);
    flock.update(DT, [pip, bailey]);
    if (shut && t > 4) for (const s of flock.sheep) {
      near = Math.min(near, Math.hypot(s.x - bailey.x, s.z - bailey.z));
      assert.ok(inside.has(s) || Math.hypot(s.x - to[0], s.z - to[1]) > field * 0.75, `sheep ${s.id} slipped into the field`);
    }
  }
  assert.ok(near > GUARD * 0.65, `${near.toFixed(1)} m from Bailey`);
  assert.ok(!shut && flock.allHome, `${flock.home} of ${flock.sheep.length} home`);
});

test('without a guard some of them slip in, and none a second time', () => {
  const level = LEVELS.find((l) => l.duet), land = new Land(level), flock = new Flock(land, 5), { gap, to } = level.lure, far = { x: 0, z: 99, pressure: 0.1, post: 0 };
  const s = flock.sheep.find((q) => q.wilful);
  const visit = (sec) => { let best = 99; for (let t = 0; t < sec; t += DT) { s.stress = 0.5; flock.update(DT, far); best = Math.min(best, Math.hypot(s.x - to[0], s.z - to[1])); if (s.fed) break; } return best; };
  s.x = gap[0]; s.z = gap[1] + 9;
  visit(16);
  assert.ok(s.fed, 'has been to the field');
  s.x = gap[0]; s.z = gap[1] + 9; s.lured = 0;
  assert.ok(visit(0.5) > 20);
});

test('wherever there are two dogs, a guard is of use somewhere on the way, and only a few sheep go astray without one', () => {
  for (const level of LEVELS) {
    assert.equal(Boolean(level.mate), Boolean(level.lure), level.id);
    if (!level.lure) continue;
    const land = new Land(level), flock = new Flock(land, 5), { gap, to } = level.lure, dog = new Dog(land, ...gap), o = {};
    for (const [x, z] of [gap, to]) assert.ok(Number.isFinite(land.goalDist(x, z)) && Land.field(land.sheepField, x, z, o).d > 1, `${level.id}: sheep can stand at ${x},${z}`);
    assert.ok(flock.sheep.filter((s) => s.wilful).length <= 8, level.id);
    dog.settle();
    for (let t = 0; t < 3; t += DT) dog.update(DT, flock);
    assert.ok(flock.shut(dog) && dog.pose === 'lie', `${level.id}: the gap can be shut`);
    dog.push(1, 0, 3, 3, true);
    for (let t = 0; t < 1; t += DT) dog.update(DT, flock);
    assert.ok(!dog.guard && !flock.shut(dog), `${level.id}: and opened again`);
  }
});

test('let out, the sheep in the field leave by themselves', () => {
  const level = LEVELS.find((l) => l.duet), land = new Land(level), flock = new Flock(land, 5), away = { x: 60, z: -60, pressure: 0.1, post: 0 }, n = flock.sheep.filter((s) => s.inside).length;
  for (let t = 0; t < 10; t += DT) flock.update(DT, away);
  assert.equal(flock.sheep.filter((s) => s.inside).length, n);
  flock.outing = true;
  for (let t = 0; t < 26; t += DT) flock.update(DT, away);
  assert.ok(flock.sheep.filter((s) => s.inside).length < 3);
});
