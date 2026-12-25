// The song desk without a loudspeaker: does the right song play at the right time?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Music, SONGS, PLAN, planFor } from '../src/audio/music.js';
import { LEVELS } from '../src/levels/index.js';

class Player extends EventTarget { paused = true; ended = false; src = ''; play() { this.paused = false; this.ended = false; return Promise.resolve(); } pause() { this.paused = true; } finish() { this.paused = true; this.ended = true; this.dispatchEvent(new Event('ended')); } }
const desk = () => {
  const param = () => ({ value: 0, cancelScheduledValues() {}, setTargetAtTime(v) { this.value = v; } });
  const ctx = { currentTime: 0, createGain: () => ({ gain: param(), connect: (n) => n }), createMediaElementSource: () => ({ connect: (n) => n }) };
  const m = new Music(ctx, {}, () => new Player(), () => 20);
  return { m, pass: (s) => { for (let t = 0; t < s; t += 0.25) { ctx.currentTime += 0.25; m.update(); } } };
};
const heard = (m) => m.decks.filter((d) => d.song && !d.el.paused).map((d) => d.song);

test('every level has a song, and every song a file', () => {
  for (const l of LEVELS) assert.ok(planFor(l.id)?.length, l.id);
  for (const list of Object.values(PLAN)) for (const s of list) assert.ok(fs.existsSync(new URL(`../public/music/${SONGS[s].file}`, import.meta.url)), s);
});
test('the song goes on from the title into the first level', () => {
  const { m, pass } = desk();
  m.scene('title'); pass(5);
  const deck = m.deck;
  m.scene('meadow-morning'); pass(5);
  assert.equal(m.deck, deck); assert.deepEqual(heard(m), ['mist']);
});
test('another place fades over to its own song, then only that one plays', () => {
  const { m, pass } = desk();
  m.scene('meadow-morning'); pass(5); m.scene('cliffs-noon'); pass(2);
  assert.deepEqual(heard(m).sort(), ['dusk', 'mist']);
  pass(8);
  assert.deepEqual(heard(m), ['dusk']);
});
test('after a song there is quiet, then the next one', () => {
  const { m, pass } = desk();
  m.scene('cliffs-noon'); pass(5); m.deck.el.finish(); pass(15);
  assert.deepEqual(heard(m), []);
  pass(8);
  assert.deepEqual(heard(m), ['mist']);
});
test('volume zero and a hidden page stop the song, both undone let it go on', () => {
  const { m, pass } = desk();
  m.scene('cliffs-noon'); pass(5);
  m.set({ on: false }); assert.deepEqual(heard(m), []);
  m.set({ awake: false }); m.set({ on: true }); assert.deepEqual(heard(m), []);
  m.set({ awake: true }); assert.deepEqual(heard(m), ['dusk']);
});
test('hurrying through places leaves no song hanging', () => {
  const { m, pass } = desk();
  for (const p of ['title', 'cliffs-noon', 'meadow-noon', 'home-noon', 'bridge-morning']) { m.scene(p); pass(1); }
  pass(12);
  assert.deepEqual(heard(m), ['mist']);
});
