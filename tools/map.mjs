// Draws a top-down debug map of a level: node tools/map.mjs <level> <out.ppm>; shows the flocks and ways of the whole day
import { writeFileSync } from 'node:fs';
import { Land } from '../src/world/land.js';
import { LEVELS, byId } from '../src/levels/index.js';

const [id, out] = process.argv.slice(2);
const L = new Land(byId(id)), N = 600, buf = Buffer.alloc(N * N * 3), o = {};
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = i / 2 - 150, z = j / 2 - 150, h = L.height(x, z), w = L.water(x, z);
  const lit = 0.75 + (L.height(x + 1, z) - L.height(x - 1, z)) * 0.35;
  let c = [70 + h * 3, 130 + h * 2, 60];
  if (L.cover(x, z, 1) > 0.4) c = [150, 90, 150];
  if (L.cover(x, z, 2) > 0.4) c = [210, 190, 130];
  if (L.cover(x, z, 0) > 0.3) c = [140, 110, 70];
  if (h < w) c = [50, 100, 160];
  const d = Land.field(L.sheepField, x, z, o).d;
  if (d < 0.5) c = c.map((v) => v * 0.45);
  if (Number.isFinite(L.goalDist(x, z)) && Math.floor(L.goalDist(x, z)) % 10 === 0 && d > 0.5) c = c.map((v) => v + 30);
  if (L.inGoal(x, z)) c = [250, 230, 90];
  c.forEach((v, k) => { buf[(j * N + i) * 3 + k] = Math.max(0, Math.min(255, v * lit)); });
}
const dot = (x, z, r, col) => {
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
    const i = Math.round((x + 150) * 2) + a, j = Math.round((z + 150) * 2) + b;
    if (i >= 0 && j >= 0 && i < N && j < N) col.forEach((v, k) => { buf[(j * N + i) * 3 + k] = v; });
  }
};
LEVELS.filter((l) => l.place === byId(id).place).forEach((l, i) => {
  const col = [[255, 170, 200], [255, 255, 255], [255, 150, 40]][i];
  for (const s of l.sheep) dot(s.x, s.z, 4, col);
  dot(...l.dog, 3, [255, 40, 40]);
  l.way.slice(1).forEach(([x, z], k) => { const [u, v] = l.way[k]; for (let t = 0; t < 1; t += 0.02) dot(u + (x - u) * t, v + (z - v) * t, 0, col); });
});
writeFileSync(out, Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), buf]));
