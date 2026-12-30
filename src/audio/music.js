// The songs: one playlist for the signpost and all levels. It runs on wherever the player goes, and it remembers the
// song and the place in it, so that the next visit goes on there. Between songs there is a while of nothing but wind,
// sea and sheep. Songs stream from public/music when they are due.

/** In playing order. key: the note the little harp chimes are built on, so that they fit the song. */
export const SONGS = [
  { id: 'mist', file: 'mist-over-the-green-hills.mp3', key: 45 }, // A major
  { id: 'dusk', file: 'cliffs-at-dusk.mp3', key: 41 },            // F major, D minor
  { id: 'fover', file: 'fover-the-meadow.mp3', key: 39 },         // E flat major
  { id: 'breeze', file: 'pale-sky-atlantic-breeze.mp3', key: 38 }, // D major
  { id: 'fiddle', file: 'the-fiddles-last-breath.mp3', key: 43 }, // E minor, G major
  { id: 'waltz', file: 'golden-headland-waltz.mp3', key: 38 },    // D major
  { id: 'snow', file: 'snowfall-at-dusk.mp3', key: 38 },          // B minor, D major
];
const SOFT = 7;   // seconds a song takes to come back when it goes on in the middle
const BACK = 2;   // and it goes on this much earlier, so nothing is lost in the fade
const url = (song) => new URL(`music/${song.file}`, globalThis.document?.baseURI ?? 'http://localhost/').href;
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';

export class Music {
  /**
   * Must be made inside a tap, except in the app: browsers on phones only let players start later that have been started by hand.
   * memory.tune is { id, at }, the song and the second it has got to; save() writes it down.
   */
  constructor(ctx, out, { memory = {}, save = () => {}, make = () => new window.Audio(), rest = () => 18 + Math.random() * 20 } = {}) {
    Object.assign(this, { ctx, memory, save, rest });
    const el = (this.el = make()), gain = (this.gain = ctx.createGain());
    el.preload = 'auto';
    gain.gain.value = 0;
    ctx.createMediaElementSource(el).connect(gain).connect(out);
    el.addEventListener('ended', () => { if (this.song) this.#over(); });
    el.addEventListener('error', () => { if (this.song) { this.song = null; this.failed = true; } });
    el.addEventListener('playing', () => { if (this.song) this.failed = false; });
    el.addEventListener('loadedmetadata', () => { if (this.song && this.from) this.#jump(); });
    el.src = SILENCE;
    el.play()?.catch?.(() => {});
    this.song = null;    // what is playing
    this.from = 0;       // where it has to go on, until it does
    this.on = true;      // volume above zero
    this.awake = true;   // page in view
    this.at = Math.max(0, SONGS.findIndex((s) => s.id === memory.tune?.id)); // its number in the list
    this.due = ctx.currentTime + 1.2; // when the next song begins
    this.kept = 0;
    this.quiet = 0;      // nothing swells up before that
  }
  get key() { return SONGS[this.at].key; }

  #jump() {
    const end = this.el.duration;
    if (Number.isFinite(end) && this.from > end - 12) this.from = 0; // only the last notes were left: from the top
    if (this.from) this.el.currentTime = this.from;
  }
  #over() {
    this.song = null;
    this.at = (this.at + 1) % SONGS.length;
    this.due = this.ctx.currentTime + this.rest();
    this.#keep(0);
  }
  #keep(at) {
    this.memory.tune = { id: SONGS[this.at].id, at: Math.round(at * 10) / 10 };
    this.kept = this.ctx.currentTime;
    this.save();
  }
  /** Write down where we are. */
  mark() { if (this.song && !this.from && !this.el.ended) this.#keep(this.el.currentTime); }

  #run(soft) {
    const g = this.gain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    if (soft) { g.setValueAtTime(0, t); this.swell = true; } else { this.swell = false; g.setTargetAtTime(1, t, 0.3); }
    this.el.play()?.catch?.(() => {});
  }

  /** Every frame. */
  update() {
    const now = this.ctx.currentTime, el = this.el;
    if (!this.on || !this.awake) return;
    if (!this.song && now >= Math.max(this.due, this.quiet)) {
      this.due = Infinity;
      this.song = SONGS[this.at];
      const m = this.memory.tune;
      this.from = m?.id === this.song.id && m.at > 5 ? Math.max(0, m.at - BACK) : 0;
      el.src = url(this.song);
      this.#run(this.from > 0);
    }
    if (!this.song) return;
    // a song that goes on somewhere in the middle comes in softly, but only once it is really there
    // (a server that cannot jump plays it from the top: then that has to do)
    if (this.swell && now >= this.quiet && !el.paused && el.currentTime > 0 && (!this.from || el.currentTime >= this.from - 0.5 || el.currentTime > 4)) {
      const g = this.gain.gain;
      this.swell = false; this.from = 0;
      g.cancelScheduledValues(now);
      g.setValueAtTime(0, now);
      g.linearRampToValueAtTime(1, now + SOFT);
    }
    if (now - this.kept > 5) this.mark();
  }

  /** Step back to `low` for a while, for the last notes of a level. No song begins or swells up meanwhile. */
  duck(sec, low) {
    const g = this.gain.gain, t = this.ctx.currentTime;
    this.quiet = t + sec;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(low, t, 0.35);
    g.setTargetAtTime(1, t + sec, 1.8);
  }
  /** A silent song need not run, and none plays while the page is hidden. Afterwards it goes on where it was. */
  set({ on = this.on, awake = this.awake }) {
    this.on = on; this.awake = awake;
    if (!this.song) return;
    if (!on || !awake) { if (!this.el.paused) { this.mark(); this.el.pause(); } } else if (this.el.paused && !this.el.ended) this.#run(true);
  }
}
