// The packed dog and sheep: every animation the game asks for is there and stands on the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Pack } from '../src/creatures/rigged.js';
import { Collie } from '../src/creatures/collie.js';
import { Fold } from '../src/creatures/fold.js';
import { Flock } from '../src/sim/flock.js';
import { Dog } from '../src/sim/dog.js';
import { Land } from '../src/world/land.js';
import { byId } from '../src/levels/index.js';

const dir = new URL('../public/animals/', import.meta.url), skip = fs.existsSync(new URL('dog.bin', dir)) ? false : 'without the bought models';
const pack = (id) => { const b = fs.readFileSync(new URL(`${id}.bin`, dir)); return new Pack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), null); };

test('feet stay near the ground', { skip }, () => {
  for (const [id, feet, clips] of [['dog', ['foot_f.L', 'foot_b.R'], ['idle', 'walk', 'trot', 'creep', 'lie', 'sit']], ['sheep', ['hoof_f.L', 'hoof_b.R'], ['idle', 'eat', 'walk', 'trot', 'lie']]]) {
    const p = pack(id), n = p.count, W = new Float32Array(n * 12), out = new Float32Array(n * 12);
    for (const c of clips) {
      let low = 9;
      for (let f = 0; f < 1; f += 0.05) {
        const Q = new Float32Array(n * 4), P = new Float32Array(n * 3);
        p.sample(c, f, 1, Q, P); p.solve(Q, P, W, out, 0);
        for (const b of feet) low = Math.min(low, W[p.id[b] * 12 + 7]);
      }
      assert.ok(low > -0.03 && low < 0.1, `${id} ${c}: ${low}`);
    }
  }
});

test('dog and flock go through all their moods', { skip }, () => {
  const land = new Land(byId('meadow-morning')), dog = new Dog(land, ...byId('meadow-morning').dog), flock = new Flock(land, 5), pip = new Collie(dog, pack('dog')), sheep = pack('sheep');
  sheep.bake();
  const fold = new Fold(flock.sheep, sheep, 1), fine = (a) => a.every(Number.isFinite), seen = new Set();
  const step = (secs, f = () => {}) => { for (let t = 0; t < secs; t += 1 / 30) { f(t); dog.update(1 / 30, flock, false); flock.update(1 / 30, dog); dog.gaze = flock.main; pip.update(1 / 30, land); fold.update(null, 1 / 30); for (const k in pip.w) seen.add(k); } };
  step(4, (t) => { if (t < 0.05) dog.push(0, -1, 10, 25, true); });
  dog.bark(); flock.bark(dog);
  step(2);
  dog.halt(); step(60);
  flock.sheep.forEach((s, i) => { s.lieWish = i % 2; s.timer = 20; }); step(4);
  dog.hop = 0.01; step(0.9); dog.push(1, 0, 9, 20, true); step(0.8); dog.hop = 0.01; step(0.4); dog.swim = 1; step(0.2);
  for (const k of ['fast', 'down', 'lie', 'sleep', 'idle']) assert.ok(seen.has(k), k);
  assert.ok(fine(pip.crowd.bones) && fine(fold.crowd.bones));
  assert.equal(fold.crowd.rows, flock.sheep.length);
});

test('the dog stretches out in a leap and comes down on his forelegs', { skip }, () => {
  const land = new Land(byId('meadow-morning')), dog = new Dog(land, ...byId('meadow-morning').dog), p = pack('dog'), pip = new Collie(dog, p), feet = [];
  const at = (b, k) => pip.W[p.id[b] * 12 + k], low = (a) => Math.min(at(`foot_${a}.L`, 7), at(`foot_${a}.R`, 7)) + dog.air / 1.85;
  const step = () => { dog.update(1 / 60, null); pip.update(1 / 60, land); feet.push({ hop: dog.hop, landed: dog.landed, front: low('f'), hind: low('b'), ahead: at('foot_f.L', 3) - at('thigh_f.L', 3), behind: at('foot_b.L', 3) - at('thigh_b.L', 3) }); };
  dog.push(0, -1, 7, 25, true);
  for (let i = 0; i < 40; i++) step();
  dog.hop = 0.001; dog.high = 1.35; dog.gather = 1; feet.length = 0;
  for (let i = 0; i < 70; i++) step();
  const mid = feet.find((f) => f.hop > 0.5), down = feet.find((f) => f.hop > 0.5 && f.front < 0.05 || f.hop === 0);
  assert.ok(mid.ahead > 0.28 && mid.behind < -0.28, `stretched: ${mid.ahead} ${mid.behind}`);
  assert.ok(down.hind > down.front + 0.15, `forelegs first: ${down.front} ${down.hind}`);
  for (const f of feet) assert.ok(f.front > -0.02 && f.hind > -0.03, `into the ground: ${JSON.stringify(f)}`);
});
