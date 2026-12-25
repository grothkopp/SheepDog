// The sea's map of the coast and the swell that boats ride on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land, SIZE, HALF } from '../src/world/land.js';
import { byId } from '../src/levels/index.js';
import { shoreMap, sprayPoints, swellAt } from '../src/world/shore.js';

const map = (id) => { const land = new Land(byId(`${id}-noon`)), M = shoreMap(land.H); return { land, M, at: (x, z) => M.subarray((Math.floor(z + HALF) * SIZE + Math.floor(x + HALF)) * 4).subarray(0, 4) }; };

test('water has positive, land negative distance to the shore', () => {
  const { land, M } = map('strand');
  for (let k = 0; k < SIZE * SIZE; k += 97) if (Math.abs(M[k * 4]) > 4) assert.equal(M[k * 4] > 0, land.H[k] < 0, `cell ${k}`);
});
test('the strand is sand, the cliffs are rock, and only rock throws up spray', () => {
  const s = map('strand'), c = map('cliffs');
  assert.ok(s.at(-20, -4)[1] < 0.3, `sand ${s.at(-20, -4)[1]}`);
  assert.ok(c.at(-70, 50)[1] > 0.8, `rock ${c.at(-70, 50)[1]}`);
  const p = sprayPoints(c.M);
  assert.ok(p.length > 25);
  for (const [x, z] of p) assert.ok(c.at(x, z)[1] > 0.5);
});
test('the dry sand bar stays above the highest run-up', () => {
  const { land } = map('strand');
  let dry = 0;
  for (let z = -50; z < -10; z += 2) { let top = -9; for (let x = -30; x < 30; x++) top = Math.max(top, land.height(x, z)); if (top > 0.6) dry++; }
  assert.ok(dry >= 18, `${dry} of 20`);
});
test('the swell stays within what a hooker can take', () => {
  for (let t = 0; t < 60; t += 0.7) assert.ok(Math.abs(swellAt(12, -80, t)) < 1.3);
});
