// Roads have to make sense: each end leads to something, and no road runs through a wall, a house or a river.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { polyDist, inPoly } from '../src/core.js';

for (const level of LEVELS.filter((l) => l.time === 'noon')) test(`${level.place}: every path leads somewhere`, () => {
  const land = new Land(level), problems = [];
  const near = (x, z, list, r) => list.some((o) => Math.hypot(o.x - x, o.z - z) < r(o));
  land.paths.forEach((p, i) => {
    for (const [x, z] of [p.pts[0], p.pts[p.pts.length - 1]]) {
      const reached = !inPoly(level.bounds, x, z) || land.paths.some((q) => q !== p && polyDist(q.pts, x, z).d < 2.6)
        || near(x, z, land.houses, () => 6.5) || near(x, z, land.nooks, (n) => n.r * n.s + 1.5) || near(x, z, level.boats || [], () => 5)
        || Object.values(land.goals).some((g) => land.inGoal(x, z, 0, g)) || (level.fields || []).some((f) => (f.pts ? polyDist([...f.pts, f.pts[0]], x, z).d < 4 : Math.hypot(f.x - x, f.z - z) < f.r + 1))
        || near(x, z, land.nooks.filter((n) => n.kind === 'crannog'), () => 17) // its causeway comes ashore here
        || land.cover(x, z, 2) > 0.3;
      if (!reached) problems.push(`path ${i} ends in the middle of nowhere at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
    for (const [x, z] of p.pts) {
      if (!inPoly(level.bounds, x, z)) continue;
      const at = `path ${i} at ${x.toFixed(0)},${z.toFixed(0)}`, half = p.kind === 'foot' ? 0.6 : 1.5;
      const onBridge = land.bridges.some((b) => Math.hypot(x - b.x, z - b.z) < b.len / 2 + 2), stile = near(x, z, land.nooks.filter((n) => n.kind === 'stile'), () => 4);
      if (!stile) land.walls.forEach((w, k) => { if (w.kind !== 'gate' && polyDist(w.pts, x, z).d < half + 0.3) problems.push(`${at} runs into wall ${k}`); });
      if (near(x, z, land.houses, (h) => h.w / 2 + half - 0.3)) problems.push(`${at} runs into a house`);
      if (!onBridge && land.height(x, z) < land.water(x, z) + 0.08) problems.push(`${at} is under water`);
    }
  });
  assert.deepEqual(problems, []);
});
