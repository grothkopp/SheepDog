// Nobody walks through things, and dog and sheep not through each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land, circleOf } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { Flock } from '../src/sim/flock.js';
import { Dog } from '../src/sim/dog.js';
import { Gate } from '../src/world/gate.js';
import { makeRng } from '../src/core.js';

const at = (F, x, z) => Land.field(F, x, z, {}).d;
const LANDS = LEVELS.map((l) => new Land(l));

test('the open gate is solid and leaves the way in free', () => {
  for (const land of LANDS) {
    const g = land.goal;
    if (!g.leaf) continue;
    const [ax, az, bx, bz] = g.leaf;
    for (const t of [0.1, 0.5, 0.95]) for (const F of [land.sheepField, land.dogField]) assert.ok(at(F, ax + (bx - ax) * t, az + (bz - az) * t) < 0.1, `${land.level.id}: gate`);
    assert.ok(at(land.sheepField, ...g.gateMid) > 2, `${land.level.id}: way in`);
  }
});

test('a dog leaps over the shut gate', () => {
  const land = new Land(LEVELS[0]), g = land.goal, [x, z] = g.gateMid, dog = new Dog(land, x + g.out[0] * 5, z + g.out[1] * 5);
  const run = () => { dog.push(-g.out[0], -g.out[1], 6, 10, true); for (let t = 0; t < 1.5; t += 1 / 30) dog.update(1 / 30); return dog.events.splice(0); };
  assert.deepEqual(run(), []);
  Object.assign(dog, { x: x + g.out[0] * 5, z: z + g.out[1] * 5 });
  land.shutGate(true);
  assert.deepEqual(run(), ['hop']);
  land.shutGate(false);
  assert.ok(at(land.hopField, x, z) > 2);
});

test('standing stones, dolmens, boats and houses are solid', () => {
  for (const land of LANDS) {
    const lv = land.level, spots = [...(lv.stones || []).flatMap(circleOf), ...[...(lv.dolmens || []), ...(lv.boats || [])].map((q) => [q.x, q.z])];
    for (const h of land.houses) for (const a of [-1, 1]) for (const b of [-1, 1]) { const u = (a * h.w) / 2, v = (b * h.d) / 2, c = Math.cos(h.yaw || 0), s = Math.sin(h.yaw || 0); spots.push([h.x + u * c + v * s, h.z - u * s + v * c]); }
    for (const [x, z] of spots) for (const F of [land.sheepField, land.dogField]) assert.ok(at(F, x, z) < 0.35, `${lv.id}: ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('the dog never runs through a sheep', () => {
  for (const id of ['meadow-morning', 'cliffs-afternoon']) {
    const land = LANDS.find((l) => l.level.id === id), flock = new Flock(land, 3), dog = new Dog(land, ...land.level.dog), rng = makeRng(5);
    let inside = 0;
    for (let i = 0; i < 60 * 90; i++) {
      if (i % 70 === 0) { const s = rng.pick(flock.sheep), a = Math.atan2(s.z - dog.z, s.x - dog.x) + rng.range(-0.3, 0.3), v = rng.range(2, 11); dog.push(Math.cos(a), Math.sin(a), v, v * 2, true); }
      dog.update(1 / 60, flock); flock.update(1 / 60, dog);
      if (dog.air < 0.6 && flock.sheep.some((s) => Math.hypot(s.x - dog.x, s.z - dog.z) < 0.5)) inside++;
    }
    assert.ok(inside < 20, `${id}: ${inside} of 5400 moments`);
  }
});

test('a sheep right in the way is leapt over', () => {
  const land = LANDS[0], flock = new Flock(land, 3), dog = new Dog(land, 0, 40), s = flock.sheep[0];
  flock.sheep = [s]; flock.groups = [];
  Object.assign(s, { x: 7, z: 40, heading: Math.PI / 2, vx: 0, vz: 0 });
  dog.push(1, 0, 8, 16, true);
  for (let t = 0; t < 2; t += 1 / 60) dog.update(1 / 60, flock);
  assert.deepEqual(dog.events, ['over']);
  assert.ok(dog.x > 10 && Math.abs(dog.z - 40) < 0.6 && Math.hypot(s.x - 7, s.z - 40) < 0.5);
});

test('a sharp turn bends the dog for a while, a slight one hardly', () => {
  const bend = (deg) => { const dog = new Dog(LANDS[0], 0, 40), a = (deg * Math.PI) / 180; dog.push(1, 0, 8, 30, true); for (let i = 0; i < 60; i++) dog.update(1 / 60); dog.push(Math.cos(a), Math.sin(a), 8, 30, true); let n = 0, top = 0; for (let i = 0; i < 60; i++) { dog.update(1 / 60); top = Math.max(top, dog.turn); if (dog.turn > 0.5) n++; } return [top, n / 60]; };
  const [sharp, long] = bend(140), [slight] = bend(20);
  assert.ok(sharp > 0.85 && long > 0.3 && slight < 0.3, `${sharp} ${long} ${slight}`);
});

test('a frame without time leaves the dog as he is', () => {
  const dog = new Dog(LANDS[0], 0, 40), flock = new Flock(LANDS[0], 3);
  dog.push(1, 1, 8, 16, true); dog.update(1 / 60, flock); dog.update(0, flock); dog.update(1 / 60, flock);
  assert.ok(Number.isFinite(dog.heading + dog.turn + dog.x + dog.z));
});

test('the gate waits for the dogs, who sit down beside it, and then shuts', () => {
  for (const land of LANDS.filter((l) => l.goal.gateA)) for (const [u, v] of [[0, 3], [2, 5], [-1, -4], [0, 0], [3, 22]]) { // along the wall and out from it: in its way, inside the pen, further off
    const g = land.goal, [hx, hz] = g.hinge, L = Math.hypot(g.latch[0] - hx, g.latch[1] - hz), ax = (g.latch[0] - hx) / L, az = (g.latch[1] - hz) / L, b = new Gate(land);
    const dogs = [0, 1].map((k) => new Dog(land, g.gateMid[0] + ax * (u + k) + g.out[0] * v, g.gateMid[1] + az * (u + k) + g.out[1] * v)), id = `${land.level.id} from ${u},${v}`;
    dogs.forEach((d, k) => { d.x += 1e-3 * k; d.go(...land.bySide(k), false); });
    b.close();
    let t = 0;
    for (; t < 25 && !land._ajar; t += 1 / 30) {
      for (const d of dogs) d.update(1 / 30, null, true);
      dogs[0].apart(dogs[1]);
      const was = b.at[0];
      b.update(1 / 30, dogs);
      if (b.at[0] === was) continue;
      const cx = Math.cos(b.at[0]), cz = -Math.sin(b.at[0]);
      for (const d of dogs) { const s = Math.max(0, Math.min(L, (d.x - hx) * cx + (d.z - hz) * cz)); assert.ok(d.air > 0.7 || Math.hypot(d.x - hx - cx * s, d.z - hz - cz * s) > 0.55, `${id}: the gate goes through a dog after ${t.toFixed(1)} s`); }
    }
    assert.ok(t < 14, `${id}: stays open, dogs at ${dogs.map((d) => `${d.x.toFixed(1)},${d.z.toFixed(1)}`)}, gate ${g.hinge.map((n) => n.toFixed(1))}, spots ${land.bySide()} ${land.bySide(1)}`);
    for (const d of dogs) assert.ok(d.pose === 'sit' || d.speed > 0.3 || d.idle < 0.5, id);
    land.shutGate(false);
  }
});

test('running along a wall he follows it, running at it he leaps it once', () => {
  for (const id of ['meadow-morning', 'ceann-noon']) {
    const land = LANDS.find((l) => l.level.id === id);
    let flat = 0, over = 0, n = 0;
    for (const w of land.walls) if (w.kind !== 'gate') for (let k = 2; k < w.pts.length - 3; k += 9) for (const side of [1, -1]) {
      const [ax, az] = w.pts[k], [bx, bz] = w.pts[k + 1], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, nx = -tz * side, nz = tx * side;
      const run = (deg) => { const a = (deg * Math.PI) / 180, back = deg < 45 ? 2 : 6, dog = new Dog(land, ax - nx * back, az - nz * back); dog.push(tx * Math.cos(a) + nx * Math.sin(a), tz * Math.cos(a) + nz * Math.sin(a), 7, 16, true); for (let t = 0; t < 3.5; t += 1 / 30) dog.update(1 / 30, null); return dog.events.length; };
      if (at(land.dogField, ax - nx * 2, az - nz * 2) < 1 || at(land.dogField, ax - nx * 6, az - nz * 6) < 1) continue;
      n++;
      if (run(12) > 1) flat++;
      if (run(80) > 1) over++;
    }
    assert.ok(n > 30 && flat <= n * 0.05 && over <= n * 0.15, `${id}: of ${n} more than one leap ${flat} times along, ${over} times across`);
  }
});
