// Birds in the air: an even pace, soft turns, and leaning into the bend. The gulls once shook to and fro at 40 m/s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { soar, updateSoar } from '../src/creatures/birds.js';
import { angleDelta } from '../src/core.js';

test('gulls sail along calmly', () => {
  const gulls = soar(16, [[0, 0, 20], [60, 30, 24]], 5), dt = 1 / 30;
  let into = 0, out = 0;
  for (let t = 0; t < 90; t += dt) for (const g of gulls) {
    const { x, z, heading, bank } = g;
    updateSoar(g, dt, t);
    if (t < 1) continue;
    const v = Math.hypot(g.x - x, g.z - z) / dt, turn = angleDelta(heading, g.heading) / dt;
    assert.ok(v > 1 && v < 8, `${v.toFixed(1)} m/s`);
    assert.ok(Math.abs(turn) < 1.5, `turns ${turn.toFixed(2)} rad/s`);
    assert.ok(Math.abs(g.bank - bank) / dt < 1.5, 'no jerky rolling');
    if (Math.abs(turn) > 0.15 && Math.abs(bank) > 0.15) { if (turn * bank > 0) into++; else out++; }
  }
  assert.ok(into > out * 20, `leans into the bend (${into} to ${out})`);
});
