// The game tells one year: whoever plays the places in order never goes back in time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels/index.js';

test('the seasons follow each other', () => {
  const year = ['spring', 'summer', 'late', 'autumn', 'winter'], got = LEVELS.map((l) => year.indexOf(l.season));
  assert.ok(!got.includes(-1));
  assert.deepEqual(got, [...got].sort((a, b) => a - b));
  assert.deepEqual([...new Set(got)], [0, 1, 2, 3, 4], 'every season has its place');
});
