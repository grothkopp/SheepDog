// Pretend phones: does the picture settle where it should?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ease, EASE } from '../src/ease.js';

/** cost: milliseconds a frame needs at full beauty; the display shows it at the next tick of its clock. */
const play = (cost, { seconds = 120, start = 0, hz = 60, cap = 0 } = {}) => {
  const e = new Ease(start), beat = 1000 / hz;
  let last = 0, changes = 0;
  for (let t = 0; t < seconds;) {
    const [scale, grass, shadows] = e.now, need = cost * (0.2 + 0.5 * scale * scale + 0.15 * grass + 0.15 / shadows);
    const dt = Math.max(cap ? 1000 / cap : 0, Math.ceil(need / beat - 1e-6) * beat) / 1000;
    t += dt;
    if (e.frame(dt)) { changes++; last = dt; }
  }
  return { e, changes, last };
};

test('a strong phone keeps everything', () => assert.equal(play(9).e.step, 0));
test('a middling phone gives up a little and runs smoothly', () => {
  const { e } = play(20);
  assert.ok(e.step > 0 && e.step < EASE.length - 1, `settled on ${e.step}`);
});
test('it does not flicker between two steps', () => assert.ok(play(20, { seconds: 600 }).changes < 16));
test('a weak phone gets there within seconds', () => assert.ok(play(60, { seconds: 14 }).e.step >= 5));
test('a battery saver at 30 pictures a second costs no beauty', () => assert.equal(play(9, { cap: 30 }).e.step, 0));
test('a phone that has cooled down climbs again', () => assert.ok(play(9, { start: 5, seconds: 240 }).e.step === 0));
test('fast displays count as smooth', () => assert.equal(play(6, { hz: 120 }).e.step, 0));
