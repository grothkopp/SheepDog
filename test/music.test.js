// The song desk without a loudspeaker: one playlist that knows where it left off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Music, SONGS } from '../src/audio/music.js';

class Player extends EventTarget {
  paused = true; ended = false; currentTime = 0; duration = 200; #src = '';
  get src() { return this.#src; }
  set src(v) { this.#src = v; this.currentTime = 0; this.ended = false; this.paused = true; if (!v.startsWith('data')) queueMicrotask(() => this.dispatchEvent(new Event('loadedmetadata'))); }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  pass(s) { if (this.paused || this.ended || this.src.startsWith('data')) return; this.currentTime += s; if (this.currentTime >= this.duration) { this.ended = this.paused = true; this.dispatchEvent(new Event('ended')); } }
}
const desk = (memory = {}) => {
  const gain = { value: 0, cancelScheduledValues() {}, setValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; }, linearRampToValueAtTime(v, t) { this.ramp = t - ctx.currentTime; this.value = v; } };
  const ctx = { currentTime: 0, createGain: () => ({ gain, connect: (n) => n }), createMediaElementSource: () => ({ connect: (n) => n }) };
  let saved = null;
  const m = new Music(ctx, {}, { memory, save: () => { saved = structuredClone(memory); }, make: () => new Player(), rest: () => 20 });
  return { m, gain, memory, saved: () => saved, pass: async (s) => { for (let t = 0; t < s; t += 0.25) { ctx.currentTime += 0.25; m.update(); await null; m.el.pass(0.25); } } };
};
const heard = (m) => (m.song && !m.el.paused ? m.song.id : null);

test('every song has a file, and no file is left out', () => {
  const files = fs.readdirSync(new URL('../public/music', import.meta.url)).filter((f) => f.endsWith('.mp3')).sort();
  assert.deepEqual(SONGS.map((s) => s.file).sort(), files);
});
test('all songs come round in order, with a quiet while in between', async () => {
  const { m, pass } = desk(), order = [];
  for (let i = 0; i <= SONGS.length; i++) { await pass(10); order.push(heard(m)); m.el.currentTime = 199; await pass(5); assert.equal(heard(m), null); await pass(11); assert.equal(heard(m), null); }
  assert.deepEqual(order, [...SONGS.map((s) => s.id), SONGS[0].id]);
});
test('the next visit goes on where the last one stopped, and softly', async () => {
  const a = desk();
  a.m.at = 3; await a.pass(80);
  const { tune } = a.saved();
  assert.equal(tune.id, SONGS[3].id); assert.ok(tune.at > 70 && tune.at < 80, `${tune.at}`);
  const b = desk({ tune });
  await b.pass(1.5);
  assert.equal(heard(b.m), SONGS[3].id);
  assert.ok(Math.abs(b.m.el.currentTime - tune.at) < 3, `${b.m.el.currentTime}`);
  assert.ok(b.gain.ramp >= 5, 'fades in slowly');
});
test('stopping in the quiet between two songs goes on with the next one', async () => {
  const a = desk(); await a.pass(3); a.m.el.currentTime = 199.5; await a.pass(3);
  assert.deepEqual(a.saved().tune, { id: SONGS[1].id, at: 0 });
});
test('volume zero and a hidden page stop the song, both undone let it go on in the same place', async () => {
  const { m, pass, gain } = desk();
  await pass(30); const at = m.el.currentTime;
  m.set({ on: false }); assert.equal(heard(m), null);
  m.set({ awake: false }); m.set({ on: true }); assert.equal(heard(m), null); await pass(5);
  gain.ramp = 0; m.set({ awake: true }); await pass(1);
  assert.equal(heard(m), SONGS[0].id); assert.ok(m.el.currentTime - at < 1.5); assert.ok(gain.ramp >= 5);
});
test('the flute at the end has the stage to itself', async () => {
  const { m, pass, gain } = desk();
  await pass(5); m.el.currentTime = 199; m.duck(8, 0); m.due = 0; await pass(2);
  assert.equal(heard(m), null); m.due = 0; await pass(4); assert.equal(heard(m), null, 'no new song meanwhile');
  await pass(3); assert.equal(heard(m), SONGS[1].id); assert.equal(gain.value, 1);
});
test('a memory of a song that no longer exists does no harm', async () => {
  const { m, pass } = desk({ tune: { id: 'gone', at: 90 } });
  await pass(3); assert.equal(heard(m), SONGS[0].id); assert.ok(m.el.currentTime < 3);
});
