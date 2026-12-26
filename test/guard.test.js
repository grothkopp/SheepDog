// The dog left on guard: sheep go round him, and a gap he lies in stays shut until he is led away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { Flock } from '../src/sim/flock.js';
import { Dog, GUARD } from '../src/sim/dog.js';
import { autopilot } from '../src/sim/autopilot.js';

const DT = 1 / 30;

for (const level of LEVELS.filter((l) => l.guard)) test(`${level.id}: Bailey keeps the field shut, and opens it at the end`, () => {
  const land = new Land(level), flock = new Flock(land, Number(process.env.SEED || 5)), pip = new Dog(land, ...level.dog), bailey = new Dog(land, ...level.mate), mem = {};
  const inside = new Set(flock.sheep.filter((s) => s.fed)), { to, field } = level.lure;
  assert.ok(inside.size > 5 && inside.size < flock.sheep.length / 2);
  bailey.guard = true;
  let shut = true, near = Infinity, t = 0;
  for (; t < 900 && !flock.allHome; t += DT) {
    // the shepherd leaves those in the field alone until all others are home, then takes Bailey aside
    let seen = flock;
    if (shut) { const groups = flock.groups.filter((g) => !g.m.every((i) => inside.has(flock.sheep[i]))); seen = { sheep: flock.sheep, groups, main: groups[0] || flock.main }; }
    autopilot(pip, seen, land, mem);
    if (shut && flock.sheep.every((s) => s.home || inside.has(s))) { shut = false; bailey.guard = false; bailey.push(-0.5, -0.86, 4, 9, true); }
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
  const level = LEVELS.find((l) => l.guard), land = new Land(level), flock = new Flock(land, 5), { gap, to } = level.lure, far = { x: 0, z: 99, pressure: 0.1, post: 0 };
  const s = flock.sheep.find((q) => !q.fed && q.tone < 0.3);
  const visit = (sec) => { let best = 99; for (let t = 0; t < sec; t += DT) { s.stress = 0.5; flock.update(DT, far); best = Math.min(best, Math.hypot(s.x - to[0], s.z - to[1])); if (s.fed) break; } return best; };
  s.x = gap[0]; s.z = gap[1] + 9;
  visit(16);
  assert.ok(s.fed, 'has been to the field');
  s.x = gap[0]; s.z = gap[1] + 9; s.lured = 0;
  assert.ok(visit(0.5) > 20);
});
