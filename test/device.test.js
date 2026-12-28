// The quality a device starts with, and when it is taken back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startQuality, tooMuch } from '../src/device.js';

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
  assert.equal(tooMuch({ step: 5, from: null }, 1), true);
  assert.equal(tooMuch({ step: 4, from: null }, 1), false);
  assert.equal(tooMuch({ step: 5, from: 2 }, 1), false);
  assert.equal(tooMuch({ step: 7, from: null }, 0), false);
});
