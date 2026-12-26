// The introduction: a hand shows it, then two swipes of one's own, then a run into the patch of sun.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lesson } from '../src/lesson.js';
import { Land } from '../src/world/land.js';
import { Dog } from '../src/sim/dog.js';
import { Flock } from '../src/sim/flock.js';
import { byId } from '../src/levels/index.js';

globalThis.innerWidth = 844; globalThis.innerHeight = 390;
const land = new Land(byId('meadow-morning'));

function start(direct = true) {
  const dog = new Dog(land, ...byId('meadow-morning').dog), flock = new Flock(land, 7), heard = [];
  const game = {
    dog, land, flock, moveHint: 'move', input: { hand: null }, audio: { chime: () => heard.push('chime'), bark() {} }, ui: { ghost: { at() {}, off() {} } },
    rig: { onGround: (x, y) => [x * 0.06, y * 0.1], project: (x, y, z) => ({ x: (x - dog.x) / 26, y: (dog.z - z) / 22 - 0.35, z: 0.5 }) },
  };
  const l = (game.lesson = new Lesson(game, direct)); let q;
  const run = (s, until) => { for (let t = 0; t < s; t += 1 / 30) { q = l.update(1 / 30); if (!q || until?.()) break; dog.update(1 / 30, flock); flock.update(1 / 30, dog); } return q; };
  return { l, dog, run, heard, push: (x, z, v = 6, far = 6) => { dog.push(x, z, v, far, true); l.pushed(x, z); } };
}

test('shown, tried, arrived', () => {
  const { l, dog, run, push, heard } = start(), x = dog.x;
  run(2.4);
  assert.equal(l.step, 'watch');
  assert.ok(dog.x > x + 3, 'Pip runs the way the hand swipes');
  run(6);
  assert.equal(l.step, 'try');
  push(-1, 0); run(1.5);
  assert.equal(l.step, 'more');
  push(1, 0); run(5);
  assert.equal(l.step, 'spot');
  assert.ok(Number.isFinite(land.goalDist(l.spot.x, l.spot.z)));
  for (let i = 0; i < 12 && l.step === 'spot'; i++) { const dx = l.spot.x - dog.x, dz = l.spot.z - dog.z, d = Math.hypot(dx, dz); push(dx / d, dz / d, 5, Math.max(2, d - 1)); run(1.5); }
  assert.equal(l.step, 'good');
  assert.deepEqual(heard, ['chime']);
  assert.equal(run(4), null, 'and then it is over');
});

test('somebody who swipes at once is not made to wait', () => {
  const { l, run, push } = start();
  run(0.2); push(0, -1); run(0.1);
  assert.equal(l.step, 'more');
});

test('the other ways to steer get the patch of sun as well', () => {
  const { l, dog, run } = start(false);
  assert.equal(run(1).key, 'move');
  dog.go(dog.x + 8, dog.z, false); run(8);
  assert.equal(l.step, 'spot');
});
