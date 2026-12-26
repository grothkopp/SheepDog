// A second look at the land: does everything in it make sense? Water has to come from somewhere and go somewhere,
// every house can be reached, and boats lie by the water.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { polyDist } from '../src/core.js';

for (const level of LEVELS.filter((l) => l.time === 'noon')) test(`${level.place}: nothing stands or ends where it makes no sense`, () => {
  const land = new Land(level), problems = [], o = {};
  const wet = (x, z) => land.height(x, z) < Math.max(0, land.water(x, z)) - 0.05;
  const round = (x, z, r, fn) => Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2).some((a) => fn(x + Math.cos(a) * r, z + Math.sin(a) * r));
  land.rivers.forEach((r, i) => {
    for (const [x, z] of [r.pts[0], r.pts.at(-1)]) {
      const far = Math.max(Math.abs(x), Math.abs(z)) > 192; // runs on beyond the map
      const spring = land.nooks.some((n) => n.kind === 'spring' && Math.hypot(n.x - x, n.z - z) < 4);
      const mouth = land.lakes.some((l) => Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) < 1.25) || land.height(x, z) < 0.3;
      const joins = land.rivers.some((q) => q !== r && polyDist(q.pts, x, z).d < q.width);
      if (!far && !spring && !mouth && !joins) problems.push(`river ${i} just stops at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  });
  // no stream is pinched or dammed up, not even under a bridge, and none flows uphill
  land.rivers.forEach((r, i) => {
    for (let k = 1; k < r.pts.length - 1; k++) {
      const [x, z] = r.pts[k], [ax, az] = r.pts[k - 1], [bx, bz] = r.pts[k + 1], l = Math.hypot(bx - ax, bz - az), reach = r.width * (r.ford ? 1 : 0.75);
      if (Math.max(Math.abs(x), Math.abs(z)) > 180) continue;
      const side = (q) => { let s = 0; while (s < reach && land.height(x - (q * (bz - az) * s) / l, z + (q * (bx - ax) * s) / l) < r.y[k]) s += 0.2; return s; };
      if (side(1) + side(-1) < r.width * 0.75) problems.push(`river ${i} is pinched at ${x.toFixed(0)},${z.toFixed(0)}`);
      if (r.y[k + 1] > r.y[k] + 0.01) problems.push(`river ${i} flows uphill at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  });
  for (const h of land.houses) {
    const c = Math.cos(h.yaw || 0), s = Math.sin(h.yaw || 0), u = h.w / 2 + 1.5;
    const open = [1, -1].some((k) => { const x = h.x + k * u * c, z = h.z - k * u * s; return Number.isFinite(land.goalDist(x, z)) || round(x, z, 1.5, (a, b) => Number.isFinite(land.goalDist(a, b)) && Land.field(land.sheepField, a, b, o).d > 0.3); });
    if (!open) problems.push(`nobody gets to the house at ${h.x},${h.z}`);
    if (Math.min(...land.paths.map((p) => polyDist(p.pts, h.x, h.z).d)) > 16) problems.push(`no path to the house at ${h.x},${h.z}`);
    if (land.slope(h.x, h.z) > 0.25) problems.push(`the house at ${h.x},${h.z} stands on a slope`);
  }
  for (const b of level.boats || []) if (![1, 3, 5, 7, 9, 11].some((r) => round(b.x, b.z, r, wet))) problems.push(`a boat far from the water at ${b.x},${b.z}`);
  assert.deepEqual(problems, []);
});
