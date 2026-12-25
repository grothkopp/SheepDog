// Fingers on the canvas: a push must always stay a push, also when the browser forgets to report a lifted finger.
import test from 'node:test';
import assert from 'node:assert/strict';

const target = () => { const l = {}; return { l, addEventListener: (n, f) => { (l[n] ||= []).push(f); }, setPointerCapture() {}, send: (n, e) => (l[n] || []).forEach((f) => f(e)) }; };

async function setup(t) {
  const win = target(), doc = target(), canvas = target(), log = [];
  let now = 1000;
  Object.assign(globalThis, { innerWidth: 844, innerHeight: 390, addEventListener: win.addEventListener, document: doc });
  t.mock.method(performance, 'now', () => now);
  const { Input } = await import('../src/input.js');
  const on = Object.fromEntries(['any', 'still', 'release', 'zoom', 'turn', 'tap', 'bark', 'pause'].map((k) => [k, () => log.push(k)]));
  const input = new Input(canvas, on);
  const ev = (n, id, x, y, isPrimary) => canvas.send(n, { pointerId: id, pointerType: 'touch', isPrimary, button: 0, clientX: x, clientY: y, timeStamp: now });
  const f = {
    down: (id, x, y, primary = false) => ev('pointerdown', id, x, y, primary), move: (id, x, y) => ev('pointermove', id, x, y), up: (id, x, y) => ev('pointerup', id, x, y),
    wait: (ms) => { now += ms; },
    /** A quick stroke to the right; returns what the game gets of it. */
    push: (id, primary) => { log.length = 0; f.down(id, 300, 200, primary); for (let i = 1; i <= 6; i++) { now += 16; f.move(id, 300 + i * 20, 200); } const s = input.stroke(); f.up(id, 420, 200); return s; },
  };
  return { input, f, log, win, doc };
}
const isPush = (s, log) => { assert.ok(s, 'the stroke reaches the dog'); assert.ok(s.dx > 0.99); assert.ok(!log.includes('zoom') && !log.includes('turn'), 'the camera stays'); };

test('a push after a lost lift is still a push', async (t) => {
  const { f, log } = await setup(t);
  f.down(1, 100, 100, true); f.move(1, 140, 100); // never lifted
  f.wait(50);
  isPush(f.push(2, true), log);
  isPush(f.push(3, true), log);
});

test('the same when the browser itself still counts the lost finger', async (t) => {
  const { f, log } = await setup(t);
  f.down(1, 100, 100, true);
  f.wait(800);
  isPush(f.push(2, false), log);
  isPush(f.push(3, false), log);
});

test('a lost lift out of a pinch does not block pushing', async (t) => {
  const { f, log } = await setup(t);
  f.down(1, 100, 100, true); f.wait(40); f.down(2, 300, 100); f.wait(16); f.move(2, 340, 100); f.up(1, 100, 100);
  f.wait(800);
  isPush(f.push(3, false), log);
});

test('a resting thumb lets the other hand push', async (t) => {
  const { input, f, log } = await setup(t);
  f.down(1, 20, 300, true); f.wait(700); f.move(1, 23, 302);
  f.wait(700);
  isPush(f.push(2), log);
  for (let i = 1; i <= 6; i++) { f.wait(16); f.move(1, 23 + i * 20, 302); }
  isPush(input.stroke(), log); // and the thumb itself can push as well
  f.up(1, 143, 302);
  assert.equal(input.p.size, 0);
});

test('two fingers still zoom, also when the first one had been lying still', async (t) => {
  const { input, f, log } = await setup(t);
  f.down(1, 300, 200, true); f.wait(60); f.down(2, 400, 200); f.wait(16); f.move(2, 440, 200);
  assert.ok(log.includes('zoom')); assert.equal(input.stroke(), null);
  f.up(1, 300, 200); f.up(2, 440, 200);
  log.length = 0;
  f.down(3, 300, 200, true); f.wait(900); f.down(4, 400, 200);
  for (let i = 1; i <= 5; i++) { f.wait(16); f.move(3, 300 - i * 8, 200); f.move(4, 400 + i * 8, 200); }
  assert.ok(log.includes('zoom'));
  f.up(3, 260, 200); f.up(4, 440, 200);
  assert.equal(input.p.size, 0);
});

test('leaving the page forgets all fingers', async (t) => {
  const { input, f, doc } = await setup(t);
  f.down(1, 100, 100, true);
  doc.hidden = true; doc.send('visibilitychange', {});
  assert.equal(input.p.size, 0);
});
