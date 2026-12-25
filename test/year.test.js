// The game tells one year: whoever plays the levels in order never goes back in time, and the herd keeps growing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, PLACES } from '../src/levels/index.js';
import { TIMES } from '../src/levels/days.js';
import { Land } from '../src/world/land.js';
import { Flock } from '../src/sim/flock.js';
import { T } from '../src/ui/text.js';

const size = (l) => l.sheep.reduce((n, g) => n + g.n, 0);

test('the seasons follow each other', () => {
  const year = ['spring', 'summer', 'late', 'autumn', 'winter'], got = LEVELS.map((l) => year.indexOf(l.season));
  assert.ok(!got.includes(-1));
  assert.deepEqual(got, [...got].sort((a, b) => a - b));
  assert.deepEqual([...new Set(got)], [0, 1, 2, 3, 4], 'every season has its place');
});
test('every place has a morning, a noon and an afternoon, each to another goal', () => {
  assert.deepEqual(LEVELS.map((l) => l.id), PLACES.flatMap((p) => TIMES.map((t) => `${p.id}-${t}`)));
  for (const p of PLACES) assert.equal(new Set(LEVELS.filter((l) => l.place === p.id).map((l) => l.goal)).size, 3, p.id);
  for (const t of Object.values(T)) for (const l of LEVELS) assert.ok(t.goal[l.id], l.id);
});
test('the herd grows from level to level', () => {
  const n = LEVELS.map(size);
  for (let i = 1; i < n.length; i++) assert.ok(n[i] > n[i - 1], `${LEVELS[i].id}: ${n[i]} after ${n[i - 1]}`);
});
test('dogs and sheep start on open, dry ground', () => {
  for (const l of LEVELS) {
    const land = new Land(l);
    for (const [x, z] of [l.dog, l.mate, ...new Flock(land, 5).sheep.map((s) => [s.x, s.z])].filter(Boolean)) {
      const y = land.height(x, z);
      assert.ok(y > 0.3 && y > land.water(x, z) + 0.1 && land.slope(x, z) < 0.9, `${l.id} ${x},${z}`);
      for (const t of land.trees) assert.ok(Math.hypot(t.x - x, t.z - z) > 0.4, `${l.id} ${x},${z} stands in a tree`);
    }
  }
});
