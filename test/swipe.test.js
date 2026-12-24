// Steering by swiping: Pip runs the drawn way, at the drawn pace, and a flock can be brought home like that.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Land } from '../src/world/land.js';
import { LEVELS } from '../src/levels/index.js';
import { Flock } from '../src/sim/flock.js';
import { Dog } from '../src/sim/dog.js';
import { autopilot } from '../src/sim/autopilot.js';

const DT = 1 / 30, open = () => { const land = new Land(LEVELS[0]); return [land, new Dog(land, 0, 40)]; };

for (const v of [3, 6, 11]) test(`runs a half circle at ${v} m/s`, () => {
  const [, dog] = open(), R = 8, x = dog.x, z = dog.z;
  let px = x, pz = z;
  for (let i = 1; i <= 40; i++) { const a = (i / 40) * Math.PI, nx = x + R - R * Math.cos(a), nz = z - R * Math.sin(a); dog.step(nx - px, nz - pz, v); px = nx; pz = nz; }
  let off = 0, top = 0, t = 0;
  for (; dog.path.length && t < 30; t += DT) { dog.update(DT, null); top = Math.max(top, dog.speed); off = Math.max(off, Math.abs(Math.hypot(dog.x - x - R, dog.z - z) - R)); }
  assert.ok(off < 1.3, `leaves the curve by ${off.toFixed(2)} m`);
  assert.ok(Math.hypot(dog.x - px, dog.z - pz) < 1.2, 'arrives where the swipe ended');
  assert.ok(top > v * 0.85 && top < v * 1.1, `top speed ${top.toFixed(1)}`);
});

test('slow finger: he keeps to it and waits for more', () => {
  const [, dog] = open(), x = dog.x;
  dog.held = true;
  for (let t = 0; t < 3; t += DT) { dog.step(2 * DT, 0, 2); dog.update(DT, null); }
  assert.ok(dog.x - x > 4.5, `came ${(dog.x - x).toFixed(1)} m`);
  dog.release();
  for (let t = 0; t < 4; t += DT) dog.update(DT, null);
  assert.equal(dog.path.length, 0);
  assert.equal(dog.pose, 'lie');
});

test('a way into a wall of stone ends by itself', () => {
  const land = new Land(LEVELS[0]), t = land.trees[0], dog = new Dog(land, t.x - 5, t.z);
  dog.step(5, 0, 6);
  for (let s = 0; s < 8; s += DT) dog.update(DT, null);
  assert.equal(dog.path.length, 0);
});

// Swipes as a person would: about one a second, in a curve around the sheep where they are in the way.
for (const level of LEVELS.slice(0, 2)) test(`${level.id} can be finished by swiping`, () => {
  const land = new Land(level), flock = new Flock(land, Number(process.env.SEED || 5)), dog = new Dog(land, ...level.dog), mem = {}, ask = new Dog(land, 0, 0);
  let t = 0, next = 0;
  for (; t < 900 && !flock.allHome; t += DT) {
    Object.assign(ask, { x: dog.x, z: dog.z });
    autopilot(ask, flock, land, mem);
    if (t >= next && ask.target) {
      next = t + 0.9;
      dog.halt();
      const m = flock.groups.reduce((a, g) => (Math.hypot(g.x - ask.target.x, g.z - ask.target.z) < Math.hypot(a.x - ask.target.x, a.z - ask.target.z) ? g : a), flock.groups[0]);
      let x = dog.x, z = dog.z;
      const far = Math.hypot(ask.target.x - x, ask.target.z - z), v = far > 12 ? 9 : far > 4 ? 5 : 2.2;
      for (let i = 0, left = Math.min(far, 18); left > 0 && i < 20; i++, left--) {
        let dx = ask.target.x - x, dz = ask.target.z - z;
        const l = Math.hypot(dx, dz) || 1, bx = x - m.x, bz = z - m.z, b = Math.hypot(bx, bz) || 1, keep = Math.min(m.r, 13) + 4.5;
        if (l < 0.5) break;
        dx /= l; dz /= l;
        const into = -(dx * bx + dz * bz) / b;
        if (b < keep + 1.5 && into > 0 && l > keep) { const s = Math.sign(bx * dz - bz * dx) || 1; dx = (-bz / b) * s + (bx / b) * 0.3; dz = (bx / b) * s + (bz / b) * 0.3; }
        dog.step(dx, dz, v); x += dx; z += dz;
      }
    }
    dog.update(DT, flock);
    flock.update(DT, dog);
  }
  console.log(`  ${level.id}: ${flock.home}/${flock.sheep.length} home after ${t.toFixed(0)} s of swiping`);
  assert.ok(flock.allHome, `only ${flock.home} of ${flock.sheep.length} came home`);
});
