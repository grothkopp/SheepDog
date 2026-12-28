// The quality a device starts with, and when it is taken back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startQuality, stillToo, tooMuch } from '../src/device.js';
import { Ease } from '../src/ease.js';

const phone = (model, more) => startQuality({ model, coarse: true, cores: 4, ...more });

test('older iPhones start light, newer ones medium', () => {
  for (const m of ['iPhone11,8', 'iPhone12,1', 'iPhone12,8']) assert.equal(phone(m), 0, m);
  for (const m of ['iPhone13,2', 'iPhone14,6', 'iPhone17,2', 'iPhone19,2']) assert.equal(phone(m), 1, m);
});
test('without a known model it goes by the kind of device', () => {
  assert.equal(phone(undefined), 1);
  assert.equal(phone('', { cores: 2 }), 0);
  assert.equal(startQuality({ cores: 8 }), 2);
});
test('what proved too much is not tried again', () => {
  assert.equal(phone('iPhone14,5', { most: 0 }), 0);
  assert.equal(startQuality({ cores: 8, most: 1 }), 1);
});
test('taken back only when really slow, and never for a battery saver', () => {
  assert.equal(tooMuch({ low: 21, from: null }, 1), true);
  assert.equal(tooMuch({ low: 5, from: null }, 1), false);
  assert.equal(tooMuch({ low: 21, from: 2 }, 1), false);
  assert.equal(tooMuch({ low: 21, from: null }, 0), false);
});
test('a short slump does not count, a lasting one does', () => {
  const run = (e, hz, seconds) => { for (let i = 0; i < hz * seconds; i++) e.frame(1 / hz); return tooMuch(e, 1); };
  const hot = new Ease();
  assert.equal(run(hot, 40, 14), false);
  assert.ok(hot.step >= 5, 'it did fall far');
  assert.equal(run(hot, 60, 120), false, 'cooled down and climbed back');
  assert.ok(hot.step < 5);
  assert.equal(run(new Ease(), 40, 60), true);
});
test('after a week it may try again', () => {
  assert.equal(stillToo(0, 6 * 86400e3), true);
  assert.equal(stillToo(0, 8 * 86400e3), false);
});
