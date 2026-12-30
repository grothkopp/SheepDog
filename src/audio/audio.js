// The soundscape is synthesised: wind that follows the visible gusts, swell, brook, rain,
// birdsong, bleating. The dogs' barks, the flute and the songs (see music.js) are recordings. Should the songs be missing, a
// harp and a low whistle play airs of their own that fill out as the flock gathers.
import { clamp, lerp, smooth, damp, makeRng } from '../core.js';
import { TUNES, parse, chord } from './tunes.js';
import { Music } from './music.js';

const mtof = (n) => 440 * 2 ** ((n - 69) / 12);
/** Songs are mastered loud; this puts them behind wind, sea and sheep. */
const SONG_GAIN = 0.34;
const HOME_GAIN = 0.72; // the flute at the end, a little in front of them
const rnd = makeRng((Date.now() & 0xffff) + 1);
/** Short recordings: real barks, and the solo flute of "Pale Sky Atlantic Breeze". */
const CLIPS = {
  pip1: 'sound/pip-1.mp3', bailey1: 'sound/bailey-1.mp3', bailey2: 'sound/bailey-2.mp3',
  home: 'music/clips/home.mp3', callPip: 'music/clips/call-pip.mp3', callBailey: 'music/clips/call-bailey.mp3',
};
const VOICES = { pip: ['pip1'], bailey: ['bailey1', 'bailey2'] };
const CALL_KEY = 38; // the flute plays in D

export class Audio {
  constructor(shelf) {
    this.ready = false;
    this.volume = { sound: 1, music: 1 };
    this.shelf = shelf; // where the playlist remembers how far it has got
    this.level = null;
    this.next = {};
    this.near = { x: 0, z: 0, yaw: 0 };
  }

  /** Must be called from a tap, except in the app. */
  start(ctx) {
    if (this.ready) { this.ctx.resume?.(); return; }
    // only Safari knows this. The app starts to play by itself, so it stays quiet when the ringer is off; on the web
    // somebody has tapped, and there it plays all the same
    try { navigator.audioSession.type = window.sheepdogModel ? 'ambient' : 'playback'; } catch { /* other browsers */ }
    const c = (this.ctx = ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }));
    c.resume?.();
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.master.gain.linearRampToValueAtTime(0.9, c.currentTime + 2.5);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    this.master.connect(comp).connect(c.destination);
    const bus = (v) => { const g = c.createGain(); g.gain.value = v; g.connect(this.master); return g; };
    this.amb = bus(1); this.sfx = bus(1); this.mus = bus(0.8); this.songs = bus(0);
    if (!ctx) { this.music = new Music(c, this.songs, this.shelf); }

    // open-air reverb: a long, dark tail
    const len = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len; lp += ((rnd() * 2 - 1) - lp) * lerp(0.55, 0.06, t); d[i] = lp * (1 - t) ** 2.6 * (i < 900 ? i / 900 : 1); }
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vg = c.createGain();
    vg.gain.value = 1.4;
    this.verb.connect(vg).connect(this.master);
    this.air = c.createGain(); // the echo of effects follows their slider too
    this.air.connect(this.verb);

    this.noise = this.#noiseBuffer(6);
    this.#beds();
    this.strings = new Map();
    this.ready = true;
    this.#load();
    this.setVolume(this.volume);
  }

  setVolume(v) {
    Object.assign(this.volume, v);
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.amb.gain.setTargetAtTime(this.volume.sound, t, 0.2);
    this.sfx.gain.setTargetAtTime(this.volume.sound, t, 0.2);
    this.air.gain.setTargetAtTime(this.volume.sound, t, 0.2);
    this.mus.gain.setTargetAtTime(this.volume.music * 0.8, t, 0.2);
    this.songs.gain.setTargetAtTime(this.volume.music * SONG_GAIN, t, 0.08);
    this.music?.set({ on: this.volume.music > 0.001 });
  }
  suspend() { this.music?.set({ awake: false }); this.ctx?.suspend?.(); }
  resume() { this.ctx?.resume?.(); this.music?.set({ awake: true }); }
  get recorded() { return Boolean(this.music && !this.music.failed); }

  #noiseBuffer(sec) {
    const c = this.ctx, n = Math.floor(sec * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch), fade = Math.floor(c.sampleRate * 0.5);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; }
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * Math.sqrt(k) + d[n - fade + i] * Math.sqrt(1 - k); }
    }
    b.loopEnd = sec - 0.5;
    return b;
  }

  #bed(type, freq, q, rate = 1) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; s.loopEnd = 5.5; s.playbackRate.value = rate;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.amb);
    s.start(0, rnd() * 5);
    return { f, g };
  }
  #beds() {
    this.wind = this.#bed('bandpass', 260, 0.6, 0.7);
    this.whistle = this.#bed('bandpass', 620, 5, 0.9);
    this.rustle = this.#bed('highpass', 3200, 0.3, 1);
    this.sea1 = this.#bed('lowpass', 420, 0.3, 0.6);
    this.sea2 = this.#bed('bandpass', 1500, 0.4, 0.85);
    this.brook = this.#bed('bandpass', 760, 0.8, 1.2);
    this.brook2 = this.#bed('bandpass', 2300, 1.2, 1.1);
    this.rain = this.#bed('highpass', 2400, 0.2, 1.3);
    this.hooves = this.#bed('bandpass', 190, 0.7, 0.8);
  }

  // ---- positions ----------------------------------------------------------------

  /** Output node for a sound at a place: distance, stereo position and air. */
  #at(x, z, gain, { ref = 22, wet = 0.25, air = true } = {}) {
    const c = this.ctx, dx = x - this.near.x, dz = z - this.near.z, d = Math.hypot(dx, dz), k = ref / (ref + d);
    const g = c.createGain(), p = c.createStereoPanner(), w = c.createGain();
    g.gain.value = gain * k * k * 1.6;
    const side = dx * Math.cos(this.near.yaw) - dz * Math.sin(this.near.yaw);
    p.pan.value = clamp(side / 26, -0.85, 0.85);
    w.gain.value = wet * (0.4 + (1 - k));
    let out = g;
    if (air) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lerp(1200, 14000, k * k); g.connect(f); out = f; }
    out.connect(p);
    p.connect(this.sfx);
    p.connect(w).connect(this.air);
    return g;
  }

  // ---- voices -------------------------------------------------------------------

  /** A bleat: buzzing source with the typical fast wobble, through two moving formants. */
  baa(s, loud = 1, len) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime + rnd() * 0.05, lamb = s.lamb, f0 = lamb ? 480 + s.tone * 150 : 175 + s.tone * 105, d = len || (lamb ? 0.42 : 0.62) + rnd() * 0.42;
    const out = this.#at(s.x, s.z, 0.24 * loud * (lamb ? 0.7 : 1), { ref: 30 });
    const o = c.createOscillator(), o2 = c.createOscillator(), vib = c.createOscillator(), vg = c.createGain(), trem = c.createGain(), tg = c.createGain(), env = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square';
    for (const q of [o, o2]) { q.frequency.setValueAtTime(f0 * 0.86, t); q.frequency.linearRampToValueAtTime(f0 * 1.06, t + d * 0.18); q.frequency.linearRampToValueAtTime(f0 * 0.88, t + d); }
    vib.frequency.setValueAtTime(8.5 + s.tone * 3, t); vib.frequency.linearRampToValueAtTime(6.8, t + d);
    vg.gain.value = f0 * 0.045; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    trem.gain.value = 0.62; tg.gain.value = 0.38; vib.connect(tg).connect(trem.gain);
    const mix = c.createGain(), g2 = c.createGain();
    mix.gain.value = 0.5; g2.gain.value = 0.22;
    o.connect(mix); o2.connect(g2).connect(mix);
    const br = c.createBufferSource(), bg = c.createGain();
    br.buffer = this.noise; bg.gain.value = 0.16; br.connect(bg).connect(mix);
    const k = lamb ? 1.35 : 1;
    for (const [a, b, q, g] of [[430, 720, 5, 1], [1250, 1750, 7, 0.75], [2700, 2500, 6, 0.28]]) {
      const f = c.createBiquadFilter(), fg = c.createGain();
      f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(a * k, t); f.frequency.linearRampToValueAtTime(b * k, t + d * 0.25); f.frequency.linearRampToValueAtTime(a * k * 1.15, t + d);
      fg.gain.value = g * 2.2; mix.connect(f).connect(fg).connect(trem);
    }
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(1, t + 0.06); env.gain.setValueAtTime(1, t + d * 0.62); env.gain.exponentialRampToValueAtTime(0.001, t + d);
    trem.connect(env).connect(out);
    for (const n of [o, o2, vib]) { n.start(t); n.stop(t + d + 0.05); }
    br.start(t, rnd() * 4); br.stop(t + d + 0.05);
  }

  /** The old ewe that leads the others wears a small bell. */
  bell(s, k) {
    const t = this.ctx.currentTime, out = this.#at(s.x, s.z, 0.07 * k, { ref: 26, wet: 0.5 });
    const f = 742 * (1 + (rnd() - 0.5) * 0.006);
    for (const [r, g, d] of [[1, 1, 0.5], [1.51, 0.5, 0.32], [2.36, 0.42, 0.22], [3.9, 0.2, 0.09]]) {
      const o = this.ctx.createOscillator(), e = this.ctx.createGain();
      o.frequency.value = f * r;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * 0.5, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0005, t + d);
      o.connect(e).connect(out); o.start(t); o.stop(t + d + 0.02);
    }
  }

  /** Recordings, see CLIPS. A missing one only leaves its place silent. */
  #load() {
    this.clips = {};
    for (const [name, file] of Object.entries(CLIPS)) {
      fetch(new URL(file, globalThis.document?.baseURI ?? 'http://localhost/')).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((b) => this.ctx.decodeAudioData(b)).then((b) => { this.clips[name] = b; }).catch(() => {});
    }
  }
  #clip(name, out, { t = this.ctx.currentTime, rate = 1, gain = 1 } = {}) {
    const b = this.clips?.[name];
    if (!b) return false;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g).connect(out);
    s.start(t);
    return true;
  }

  /** Two barks at the flock, or a single quiet one as a greeting. Never quite the same twice. */
  bark(dog, soft = false) {
    if (!this.ready) return;
    const out = this.#at(dog.x, dog.z, soft ? 0.2 : 0.42, { wet: soft ? 0.25 : 0.4, ref: 40 }), t = this.ctx.currentTime, own = VOICES[dog.who] || VOICES.pip;
    const say = (at, gain, k) => this.#clip(rnd.pick(own), out, { t: at, gain, rate: k * (0.965 + rnd() * 0.07) });
    if (soft) { say(t, 1, 1.05); return; }
    say(t, 0.85, 1.01);
    say(t + 0.33 + rnd() * 0.07, 1, 0.985);
  }

  /** The other dog takes over: a short call on the flute, one for each of them, in the key of the song that is playing. */
  call(dog) {
    if (!this.ready) return;
    const k = this.music?.song ? (((this.music.key - CALL_KEY + 6) % 12) + 12) % 12 - 6 : 0;
    this.#clip(dog.who === 'bailey' ? 'callBailey' : 'callPip', this.sfx, { rate: 2 ** (k / 12), gain: 0.5 });
  }

  #puff(out, t, d, freq, q, gain, type = 'bandpass') {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + d * 0.25); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    s.connect(f).connect(g).connect(out);
    s.start(t, rnd() * 5); s.stop(t + d + 0.02);
  }
  splash(x, z, k = 1) { if (this.ready) { const o = this.#at(x, z, 0.5 * k), t = this.ctx.currentTime; this.#puff(o, t, 0.32, 900 + rnd() * 700, 0.6, 0.6); this.#puff(o, t + 0.03, 0.2, 3000, 0.5, 0.25); } }
  thud(x, z) { if (this.ready) this.#puff(this.#at(x, z, 0.8), this.ctx.currentTime, 0.16, 240, 0.8, 0.8); }

  #tone(out, t, f0, f1, d, g, type = 'sine') {
    const c = this.ctx, o = c.createOscillator(), e = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + Math.min(0.02, d * 0.3)); e.gain.setValueAtTime(g, t + d * 0.6); e.gain.linearRampToValueAtTime(0, t + d);
    o.connect(e).connect(out);
    o.start(t); o.stop(t + d + 0.01);
    return o;
  }

  /** The shepherd's whistle: off you go. */
  shepherd() {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime + 0.1, out = this.#at(this.near.x + 14, this.near.z + 26, 0.20, { wet: 1, ref: 60 });
    for (const [o, a, b, d] of [[0, 1500, 2350, 0.28], [0.34, 2350, 1750, 0.42]]) { this.#tone(out, t + o, a, b, d, 0.5); this.#puff(out, t + o, d, (a + b) / 2, 9, 0.35); }
  }

  bird(kind, x, z) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime + 0.05;
    if (kind === 'lark') {
      const o = this.#at(x, z, 0.05, { wet: 0.7, ref: 45 });
      let q = t;
      const n = 22 + Math.floor(rnd() * 22);
      let base = 3000 + rnd() * 900;
      for (let i = 0; i < n; i++) { if (rnd() < 0.18) base = 2700 + rnd() * 1800; const d = 0.045 + rnd() * 0.05; this.#tone(o, q, base * (0.9 + rnd() * 0.25), base * (0.95 + rnd() * 0.35), d, 0.5 + rnd() * 0.4); q += d + 0.012 + rnd() * 0.03; }
    } else if (kind === 'robin') {
      const o = this.#at(x, z, 0.075, { wet: 0.7, ref: 32 });
      let q = t;
      for (let i = 0; i < 6 + rnd() * 6; i++) { const f = 2300 + rnd() * 2400, d = 0.06 + rnd() * 0.16; this.#tone(o, q, f, f * (0.72 + rnd() * 0.6), d, 0.6); q += d + 0.02 + rnd() * 0.09; }
    } else if (kind === 'cuckoo') {
      const o = this.#at(x, z, 0.16, { wet: 1.2, ref: 60 });
      for (let i = 0; i < 2 + Math.floor(rnd() * 3); i++) { this.#tone(o, t + i * 1.25, 665, 655, 0.17, 0.55); this.#tone(o, t + i * 1.25 + 0.36, 545, 528, 0.27, 0.55); }
    } else if (kind === 'curlew') {
      const o = this.#at(x, z, 0.11, { wet: 1, ref: 50 });
      let q = t;
      for (let i = 0; i < 3; i++) { this.#tone(o, q, 950 + i * 60, 1650 + i * 130, 0.42 - i * 0.05, 0.5); q += 0.48 - i * 0.06; }
      for (let i = 0; i < 9; i++) { this.#tone(o, q, 1750, 2150, 0.075, 0.45 * (1 - i / 11)); q += 0.095; }
    } else if (kind === 'gull') {
      const o = this.#at(x, z, 0.10, { wet: 0.9, ref: 45 });
      const n = 2 + Math.floor(rnd() * 4), k = 0.9 + rnd() * 0.25;
      let q = t;
      for (let i = 0; i < n; i++) {
        const d = i ? 0.24 : 0.5, f = c.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 1900 * k; f.Q.value = 1.6; f.connect(o);
        const s = this.#tone(f, q, 780 * k, 1240 * k, d * 0.35, 0.9, 'sawtooth'); void s;
        this.#tone(f, q + d * 0.33, 1240 * k, 820 * k, d * 0.65, 0.9, 'sawtooth');
        q += d + 0.09;
      }
    } else if (kind === 'crow') {
      const o = this.#at(x, z, 0.12, { wet: 0.7, ref: 40 });
      for (let i = 0; i < 2 + rnd() * 2; i++) { const q = t + i * 0.42, f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 1.4; f.connect(o); this.#tone(f, q, 520, 400, 0.25, 0.8, 'sawtooth'); this.#puff(f, q, 0.25, 1300, 1, 1.2); }
    } else if (kind === 'wader') {
      const o = this.#at(x, z, 0.08, { wet: 0.7, ref: 35 });
      for (let i = 0; i < 5; i++) this.#tone(o, t + i * 0.13, 3100, 2500, 0.08, 0.5);
    } else if (kind === 'starling') {
      const o = this.#at(x, z, 0.035, { wet: 0.6, ref: 60 });
      let q = t;
      for (let i = 0; i < 26; i++) { const f = 2000 + rnd() * 3200; this.#tone(o, q, f, f * (0.6 + rnd() * 0.9), 0.05 + rnd() * 0.08, 0.5, rnd() < 0.3 ? 'triangle' : 'sine'); q += rnd() * 0.09; }
    } else if (kind === 'donkey') {
      const o = this.#at(x, z, 0.12, { wet: 0.8, ref: 35 });
      for (let i = 0; i < 4; i++) for (const [a, b, off, d] of [[620, 760, 0, 0.36], [240, 210, 0.42, 0.42]]) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = off ? 700 : 1400; f.Q.value = 1.2; f.connect(o); this.#tone(f, t + i * 0.95 + off, a, b, d, 0.7 * (1 - i * 0.15), 'sawtooth'); }
    }
  }

  // ---- music ------------------------------------------------------------------------

  /** Plucked string by Karplus-Strong, one buffer per third, retuned by playback rate. */
  #string(n) {
    const key = Math.round(n / 3) * 3;
    if (!this.strings.has(key)) {
      const c = this.ctx, sr = c.sampleRate, f = mtof(key), len = Math.floor(sr * (key < 55 ? 4.2 : 3)), b = c.createBuffer(1, len, sr), d = b.getChannelData(0);
      const N = sr / f, L = Math.ceil(N - 0.48), fr = L - (N - 0.48), /* loop delay is L - fr + 0.48 samples */ line = new Float32Array(L + 2);
      let lp = 0;
      for (let i = 0; i < L; i++) { lp += ((rnd() * 2 - 1) - lp) * 0.42; line[i] = lp; }
      const pick = Math.floor(L * 0.28), ex = line.slice();
      for (let i = 0; i < L; i++) line[i] = ex[i] - ex[(i + pick) % L] * 0.7; // pluck position
      let p = 0, prev = 0;
      const decay = 0.9985 - clamp((key - 50) / 50) * 0.006;
      for (let i = 0; i < len; i++) {
        const a = line[p], q = line[(p + 1) % L], v = a + (q - a) * fr;
        const y = (v * 0.52 + prev * 0.48) * decay;
        prev = v;
        line[p] = y;
        d[i] = y * Math.min(1, i / 40) * Math.min(1, (len - i) / (sr * 0.4));
        p = (p + 1) % L;
      }
      this.strings.set(key, b);
    }
    return [this.strings.get(key), 2 ** ((n - key) / 12)];
  }
  harp(n, t, g = 0.4, pan = 0) {
    const c = this.ctx, [b, rate] = this.#string(n), s = c.createBufferSource(), e = c.createGain(), p = c.createStereoPanner(), w = c.createGain();
    s.buffer = b; s.playbackRate.value = rate; e.gain.value = g; p.pan.value = pan; w.gain.value = 0.55;
    s.connect(e).connect(p); p.connect(this.mus); p.connect(w).connect(this.musVerb());
    s.start(t);
  }
  musVerb() {
    if (!this._mv) { this._mv = this.ctx.createGain(); this._mv.connect(this.verb); }
    this._mv.gain.value = this.volume.music * 0.8;
    return this._mv;
  }
  /** Low whistle: breathy sine with overtones, a cut before long notes, late vibrato. */
  whistleNote(n, t, d, g, slide) {
    const c = this.ctx, f = mtof(n), e = c.createGain(), w = c.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.07); e.gain.linearRampToValueAtTime(g * 0.8, t + d * 0.7); e.gain.linearRampToValueAtTime(0, t + d + 0.05);
    const v = c.createOscillator(), vg = c.createGain();
    v.frequency.value = 4.8; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(d > 0.9 ? f * 0.006 : 0, t + Math.min(d, 1)); v.connect(vg);
    for (const [k, a] of [[1, 0.8], [2, 0.16], [3, 0.05]]) {
      const o = c.createOscillator(), og = c.createGain();
      o.frequency.setValueAtTime(f * k * (slide ? 0.945 : 1), t); o.frequency.linearRampToValueAtTime(f * k, t + (slide ? 0.13 : 0.001));
      og.gain.value = a; vg.connect(o.frequency); o.connect(og).connect(e); o.start(t); o.stop(t + d + 0.08);
    }
    this.#puff(e, t, d, f * 2, 3, 0.10);
    v.start(t); v.stop(t + d + 0.08);
    w.gain.value = 0.9;
    e.connect(this.mus); e.connect(w).connect(this.musVerb());
  }
  pad(notes, t, d, g) {
    const c = this.ctx, e = c.createGain(), f = c.createBiquadFilter(), w = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = 0.3;
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + d * 0.45); e.gain.linearRampToValueAtTime(0, t + d * 1.35);
    for (const n of notes) for (const det of [-4, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + d * 1.4); }
    f.connect(e); w.gain.value = 0.8;
    e.connect(this.mus); e.connect(w).connect(this.musVerb());
  }

  setLevel(level, land) {
    this.level = level;
    this.land = land;
    const tn = TUNES[level.place];
    this.tune = { ...tn, ...parse(tn), chords: tn.chords.split(' ') };
    this.play = null;
    this.restUntil = this.ready ? this.ctx.currentTime + 5 : 0;
    this.gather = 0;
  }

  #music(now, gather) {
    const T = this.tune;
    if (!T || this.volume.music < 0.01) return;
    this.gather = lerp(this.gather, gather, 0.02);
    if (!this.play) {
      if (now < this.restUntil) return;
      this.play = { t0: now + 0.3, i: 0, bar: 0, round: (this.play?.round || 0) };
    }
    const P = this.play, u = T.unit, ahead = now + 0.5;
    while (P.bar < T.chords.length && P.t0 + P.bar * T.bar * u < ahead) {
      const t = P.t0 + P.bar * T.bar * u, ch = chord(T.chords[P.bar]), full = this.gather;
      // left hand: rolling broken chord, never twice the same
      this.harp(ch.root, t, 0.30, -0.15);
      const pat = T.bar === 6 ? [1, 2, 3, 4, 2] : [1, 2, 3, 4, 3, 2, 1];
      pat.forEach((k, j) => { if (rnd() < 0.55 + full * 0.35) this.harp(ch.root + ch.notes[k], t + (j + 1) * u + rnd() * 0.02, 0.13 + rnd() * 0.06, 0.12); });
      if (full > 0.45) this.pad([ch.root + 12, ch.root + ch.notes[1] + 12, ch.root + ch.notes[3]], t, T.bar * u, 0.018 * smooth(0.45, 0.9, full));
      P.bar++;
    }
    while (P.i < T.notes.length && P.t0 + T.notes[P.i].t * u < ahead) {
      const n = T.notes[P.i], t = P.t0 + n.t * u + rnd() * 0.015, d = n.d * u;
      this.harp(n.n, t, 0.34 + (n.t % T.bar === 0 ? 0.07 : 0), 0.05);
      if (n.d >= 4 && rnd() < 0.4) this.harp(n.n + 12, t + u, 0.09, 0.25);
      if (this.gather > 0.55) {
        const g = 0.075 * smooth(0.55, 0.85, this.gather);
        if (n.d >= 4 && rnd() < 0.6) { this.whistleNote(n.n + 2, t, 0.05, g * 0.8, false); this.whistleNote(n.n, t + 0.055, d * 0.94, g, false); } else this.whistleNote(n.n, t, d * 0.96, g, n.d >= 4);
      }
      P.i++;
    }
    if (P.bar >= T.chords.length && now > P.t0 + T.length * u + 2) { this.play = null; this.restUntil = now + 14 + rnd() * 16; }
  }

  /** A few notes of welcome when a stray finds the flock, or a sheep comes home. */
  chime(step = 0) {
    if (!this.ready || !this.tune) return;
    const t = this.ctx.currentTime + 0.02, root = this.recorded ? this.music.key : chord(this.tune.chords[Math.max(0, (this.play?.bar || 1) - 1)] || 'D').root;
    const n = root + 24 + [0, 7, 12, 16, 19, 24][step % 6];
    this.harp(n, t, 0.16, 0.2);
  }
  /** All home: the song makes room for the flute, then comes back. */
  finale() {
    if (!this.ready) return;
    this.play = null;
    if (this.#clip('home', this.mus, { t: this.ctx.currentTime + 1.1, gain: HOME_GAIN })) { this.music?.duck(8.4, 0); this.restUntil = this.ctx.currentTime + 14; return; }
    const t = this.ctx.currentTime + 0.9, root = this.recorded ? this.music.key - 12 : chord(this.tune.chords.at(-1)).root;
    if (this.recorded) this.music.duck(6, 0.3);
    this.restUntil = t + 12;
    [0, 7, 12, 16, 19, 24, 28, 31, 36].forEach((k, i) => this.harp(root + k, t + i * 0.13, 0.3 - i * 0.015, (i - 4) * 0.08));
    this.pad([root + 12, root + 19, root + 28], t, 4.5, 0.03);
  }

  // ---- every frame ----------------------------------------------------------------------

  /** Songs go on in the pause menu, where the game itself stands still. */
  tickMusic() { if (this.ready && this.ctx.state !== 'suspended') this.music?.update(); }

  update(dt, s) {
    if (!this.ready || this.ctx.state === 'suspended') return;
    const { focus, yaw, flock, dog, gust, mood, life, playing } = s, now = this.ctx.currentTime, L = this.land;
    this.near.x = focus.x; this.near.z = focus.z; this.near.yaw = yaw;
    const set = (p, v, tc = 0.25) => p.setTargetAtTime(v, now, tc);
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 0.1) {
      this.tick = 0;
      const w = mood.wind;
      set(this.wind.g.gain, 0.055 + w * 0.10 + gust * 0.20 * w); set(this.wind.f.frequency, 190 + gust * 260 + w * 90, 0.5);
      set(this.whistle.g.gain, gust * gust * w * 0.05); set(this.whistle.f.frequency, 480 + gust * 420, 0.7);
      set(this.rustle.g.gain, 0.010 + gust * 0.055 * (0.4 + w));
      // the sea breathes in long swells
      let shore = 0;
      if (this.level.coast) shore = 1 - clamp((this.level.coast(focus.x, focus.z) + 6) / 110);
      const sw = 0.5 + 0.5 * Math.sin(now * 0.72 + Math.sin(now * 0.13) * 2), hiss = Math.max(0, Math.sin(now * 0.72 - 0.9 + Math.sin(now * 0.13) * 2));
      set(this.sea1.g.gain, shore * (0.12 + 0.27 * sw), 0.5); set(this.sea2.g.gain, shore * shore * 0.15 * hiss * hiss, 0.4);
      let r = 0;
      for (const v of L.rivers) for (let i = 0; i < v.pts.length; i += 2) { const d = Math.hypot(v.pts[i][0] - focus.x, v.pts[i][1] - focus.z); r = Math.max(r, 1 - d / 58); }
      this.brookNear = r;
      set(this.brook.g.gain, r * r * 0.26); set(this.brook2.g.gain, r * r * 0.06);
      set(this.rain.g.gain, (mood.rain || 0) * 0.11, 0.8);
      const mv = flock.sheep.reduce((a, q) => a + Math.max(0, q.speed - 0.8), 0) / flock.sheep.length;
      set(this.hooves.g.gain, clamp(mv * 0.075, 0, 0.2)); set(this.hooves.f.frequency, 160 + mv * 25);
    }
    const every = (k, a, b) => { this.next[k] ??= rnd() * b; this.next[k] -= dt; if (this.next[k] > 0) return false; this.next[k] = a + rnd() * (b - a); return true; };
    if (this.brookNear > 0.3 && every('bubble', 0.05, 0.4)) { const o = this.#at(focus.x + rnd() * 20 - 10, focus.z, 0.035 * this.brookNear, { wet: 0.1 }), f = 380 + rnd() * 900; this.#tone(o, now, f, f * 1.7, 0.05 + rnd() * 0.05, 0.6); }

    // sheep talk: a little while grazing, more while walking
    const busy = flock.sheep.filter((q) => q.stress > 0.15 && !q.home).length;
    if (every('baa', busy > 2 ? 0.9 : 3.5, busy > 2 ? 3.2 : 10)) {
      const near = flock.sheep.filter((q) => Math.hypot(q.x - focus.x, q.z - focus.z) < 48), q = near.length && rnd.pick(near);
      if (q) { this.baa(q, busy ? 0.9 : 0.7); q.look = 1; if (q.lamb && q.mother && rnd() < 0.7) setTimeout(() => this.baa(q.mother, 0.7), 900); }
    }
    // grass being cropped, close by, when nobody is in a hurry
    if (every('crop', 0.16, busy ? 1.4 : 0.55)) {
      const q = rnd.pick(flock.sheep), d = Math.hypot(q.x - focus.x, q.z - focus.z);
      if (d < 26 && q.graze > 0.7 && !(q.lie > 0.5)) for (let i = 0; i < 2; i++) this.#puff(this.#at(q.x, q.z, 0.055, { wet: 0.05 }), now + i * (0.09 + rnd() * 0.05), 0.045 + rnd() * 0.03, 1900 + rnd() * 1700, 1.1, 0.5);
    }
    const ewe = flock.sheep[0];
    if (ewe.speed > 0.25 && every('bell', ewe.speed > 1.5 ? 0.24 : 0.5, ewe.speed > 1.5 ? 0.7 : 1.9)) this.bell(ewe, 0.5 + rnd() * 0.5);
    // strays call now and then, so ears can find them too
    const lost = flock.strays;
    if (playing && lost.length && every('stray', 7, 15)) { const q = rnd.pick(lost); this.baa(q, 1.6, 0.95); q.look = 1; }
    if (dog.speed > 1 && every('paw', 0.12, 0.24)) this.#puff(this.#at(dog.x, dog.z, 0.12), now, 0.07, dog.swim > 0.5 ? 1100 : 500 + rnd() * 500, 0.7, 0.4 * clamp(dog.speed / 8));
    if (dog.swim > 0.5 && dog.speed > 0.5 && every('swim', 0.22, 0.45)) this.splash(dog.x, dog.z, 0.35);
    if (dog.pose === 'lie' && every('pant', 0.36, 0.44)) this.#puff(this.#at(dog.x, dog.z, 0.05), now, 0.17, 1500 + rnd() * 300, 1.2, 0.25);

    const X = focus.x + (rnd() * 90 - 45), Z = focus.z - rnd() * 60, cfg = this.level.life || {}, dry = (mood.rain || 0) < 0.4;
    if (cfg.larks && dry && mood.night < 0.4 && every('lark', 5, 18)) this.bird('lark', X, Z);
    if (dry && every('robin', 6, 20) && L.trees.length > 20) this.bird('robin', X, Z);
    if (this.level.place === 'meadow' && every('cuckoo', 22, 55)) this.bird('cuckoo', X - 30, Z - 30);
    if ((this.level.coast || this.level.place === 'bridge') && every('curlew', 24, 60)) this.bird('curlew', X, Z - 20);
    if (life.gulls && every('gull', 7, 22)) { const g = rnd.pick(life.gulls); this.bird('gull', g.x, g.z); }
    if (life.crows && every('crow', 14, 40)) { const g = life.crows.agents[0]; this.bird('crow', g.x, g.z); }
    if (life.murmur && life.murmur.uniforms.uOn.value > 0.5 && every('starling', 2, 6)) this.bird('starling', -14, -100);
    for (const e of life.sounds) {
      if (e.type === 'donkey') this.bird('donkey', e.a.x, e.a.z);
      if (e.type === 'flutter') { const o = this.#at(e.a.x, e.a.z, 0.4); for (let i = 0; i < 9; i++) this.#puff(o, now + i * 0.055 + rnd() * 0.03, 0.05, 700 + rnd() * 500, 0.8, 0.35); this.bird(e.crow ? 'crow' : 'wader', e.a.x, e.a.z); }
    }
    const main = flock.main, total = flock.sheep.length - flock.home;
    const gathered = total ? clamp((main.n / flock.sheep.length + flock.home / flock.sheep.length - 0.25) / 0.65) * smooth(26, 11, main.r / Math.sqrt(Math.max(1, main.n / 14))) : 1;
    if (!this.recorded) this.#music(now, playing ? Math.max(0.1, gathered) : 0.5);
  }
}
