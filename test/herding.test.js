// Plays every level with the autopilot and checks the herding rules on the way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { Flock } from '../src/sim/flock.js';
import { Dog } from '../src/sim/dog.js';
import { autopilot } from '../src/sim/autopilot.js';

const DT = 1 / 30;

for (const level of LEVELS) {
  if (process.env.LEVEL && ![level.id, level.place, level.time].includes(process.env.LEVEL)) continue;
  test(`${level.id} can be finished`, () => {
    const land = new Land(level), flock = new Flock(land, Number(process.env.SEED || 5)), dog = new Dog(land, ...level.dog), mem = {}, o = {};
    assert.equal(flock.sheep.length, level.sheep.reduce((a, g) => a + g.n, 0));
    let t = 0;
    for (; t < 900 && !flock.allHome; t += DT) {
      autopilot(dog, flock, land, mem);
      dog.update(DT, flock);
      flock.update(DT, dog);
      if (Math.round(t / DT) % 30 === 0) for (const s of flock.sheep) {
        assert.ok(Number.isFinite(s.x + s.z), 'position stays finite');
        assert.ok(Land.field(land.sheepField, s.x, s.z, o).d > 0.1, `sheep ${s.id} left the walkable area at ${s.x.toFixed(1)},${s.z.toFixed(1)}`);
      }
      if (process.env.TRACE && Math.round(t / DT) % 600 === 0) {
        console.log(t.toFixed(0), 'home', flock.home, 'groups', flock.groups.map((g) => `${g.n}@${g.x.toFixed(0)},${g.z.toFixed(0)}`).join(' '), 'dog', dog.x.toFixed(0), dog.z.toFixed(0));
      }
    }
    console.log(`  ${level.id}: ${flock.home}/${flock.sheep.length} home after ${t.toFixed(0)} s`);
    assert.ok(flock.allHome, `only ${flock.home} of ${flock.sheep.length} came home`);
  });
}

test('sheep settle and graze when the dog lies down', () => {
  const land = new Land(LEVELS[0]), flock = new Flock(land, 3), dog = new Dog(land, 0, 60);
  for (let i = 0; i < 90; i++) { dog.go(flock.main.x, flock.main.z + 6, true); dog.update(DT, flock); flock.update(DT, dog); }
  assert.ok(flock.sheep.some((s) => s.stress > 0.2), 'the dog makes them move');
  dog.release(); dog.target = null;
  for (let i = 0; i < 30 * 15; i++) { dog.update(DT, flock); flock.update(DT, dog); }
  assert.equal(dog.pose, 'lie');
  assert.ok(flock.sheep.every((s) => s.stress < 0.1), 'everybody is calm again');
  assert.ok(flock.sheep.filter((s) => s.graze > 0.5).length > flock.sheep.length / 2, 'most are grazing');
});
