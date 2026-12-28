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

for (const level of LEVELS.filter((l) => l.time === 'noon' && l.bridges)) test(`${level.place}: bridges stand on both banks, square enough to the water, and the road leads straight onto them`, () => {
  const land = new Land(level), problems = [];
  for (const b of land.bridges) {
    const at = (u, v) => [b.x + b.c * u - b.s * v, b.z + b.s * u + b.c * v], name = `bridge at ${b.x.toFixed(0)},${b.z.toFixed(0)}`;
    for (const q of [-1, 1]) for (const v of [-b.width / 2, 0, b.width / 2]) {
      const [x, z] = at((q * b.len) / 2, v), h = land.height(x, z), gap = land.deck(b, (q * b.len) / 2) - h;
      if (h < land.water(x, z) + 0.2) problems.push(`${name}: corner ${q},${v} hangs over the water`);
      if (gap < 0 || gap > 0.3) problems.push(`${name}: corner ${q},${v} is ${gap.toFixed(2)} above the ground`);
    }
    for (let u = -b.len / 2; u <= b.len / 2; u += 0.5) for (const v of [-b.width / 2, 0, b.width / 2]) if (land.height(...at(u, v)) > land.deck(b, u)) problems.push(`${name}: the ground comes through at ${u},${v}`);
    if (b.len > 18) problems.push(`${name} is ${b.len.toFixed(1)} long, it crosses at too much of a slant`);
    const road = land.paths.find((p) => polyDist(p.pts, b.x, b.z).d < 1);
    if (!road) { problems.push(`${name}: no road`); continue; }
    for (const u of [-b.len / 2 - 2, -b.len / 2, 0, b.len / 2, b.len / 2 + 2]) if (polyDist(road.pts, ...at(u, 0)).d > 0.35) problems.push(`${name}: the road passes beside it at ${u.toFixed(0)}`);
  }
  assert.deepEqual(problems, []);
});
