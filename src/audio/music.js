// The songs. Two players take turns, so one song can fade into the next; between songs there is
// a while of nothing but wind, sea and sheep. Songs stream from public/music when they are due.

/** key: the note the little harp chimes are built on, so that they fit the song. */
export const SONGS = {
  mist: { file: 'mist-over-the-green-hills.mp3', key: 45 }, // A major
  dusk: { file: 'cliffs-at-dusk.mp3', key: 41 },            // F major, D minor
};
/**
 * What plays where: under the name of a level (meadow-noon), of its place (meadow) or of its time of day (noon),
 * whichever is found first. The first song belongs to it, the others take over after it.
 */
export const PLAN = {
  title: ['mist', 'dusk'], morning: ['mist', 'dusk'], noon: ['mist', 'dusk'], afternoon: ['dusk', 'mist'],
  'cliffs-noon': ['dusk', 'mist'], 'strand-noon': ['dusk', 'mist'], 'home-noon': ['dusk', 'mist'],
};
export const planFor = (name) => { const [place, time] = name.split('-'); return PLAN[name] || PLAN[place] || PLAN[time]; };
const FADE = 3.5;
const url = (song) => new URL(`music/${SONGS[song].file}`, globalThis.document?.baseURI ?? 'http://localhost/').href;
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';

export class Music {
  /** Must be made inside a tap: phones only let players start later that have been started by hand. */
  constructor(ctx, out, make = () => new window.Audio(), rest = () => 18 + Math.random() * 20) {
    this.ctx = ctx;
    this.rest = rest;
    this.decks = [0, 1].map(() => {
      const el = make(), gain = ctx.createGain();
      el.preload = 'auto';
      gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain).connect(out);
      const deck = { el, gain, song: null };
      el.addEventListener('ended', () => { if (deck === this.deck && deck.song) this.#over(); });
      el.addEventListener('error', () => { if (deck.song) { deck.song = null; this.failed = true; } });
      el.addEventListener('playing', () => { if (deck.song) this.failed = false; });
      el.src = SILENCE;
      el.play()?.catch?.(() => {});
      return deck;
    });
    this.deck = this.decks[0];
    this.list = null;
    this.on = true;      // volume above zero
    this.awake = true;   // page in view
    this.due = Infinity; // when the next song begins
  }
  get song() { return this.deck.song; }
  get key() { return SONGS[this.song || this.list?.[0] || 'mist'].key; }

  /** Go to a place: its own song starts, unless it is already playing. */
  scene(name) {
    const list = planFor(name) || PLAN.title;
    if (this.list === list) return;
    this.list = list;
    if (this.song === list[0]) return;
    this.#start(list[0], this.song ? 0.4 : 1.2);
  }

  #start(song, wait = 0) {
    this.next = song;
    this.due = this.ctx.currentTime + wait;
  }
  #over() {
    const i = this.list.indexOf(this.deck.song);
    this.deck.song = null;
    this.#start(this.list[(i + 1) % this.list.length], this.rest());
  }
  #fade(deck, to, sec) {
    const g = deck.gain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, sec / 3);
  }
  #run(deck) { if (deck.song && this.on && this.awake && deck.el.paused && !deck.el.ended) deck.el.play()?.catch?.(() => {}); }

  /** Every frame. */
  update() {
    const now = this.ctx.currentTime;
    if (this.on && this.awake && now >= this.due) {
      this.due = Infinity;
      const old = this.deck, deck = this.decks[old === this.decks[0] ? 1 : 0];
      if (old.song) { this.#fade(old, 0, FADE); old.stop = now + FADE * 1.6; }
      this.deck = deck;
      deck.song = this.next;
      deck.stop = 0;
      deck.el.src = url(this.next);
      this.#fade(deck, 1, FADE);
      this.#run(deck);
    }
    for (const d of this.decks) if (d.stop && now > d.stop) { d.stop = 0; d.song = null; d.el.pause(); }
  }

  /** Step back for a moment, for the last notes of a level. */
  duck(sec) {
    const g = this.deck.gain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.3, t, 0.4);
    g.setTargetAtTime(1, t + sec, 1.6);
  }
  /** Silent songs need not run, and none plays while the page is hidden. */
  set({ on = this.on, awake = this.awake }) {
    this.on = on; this.awake = awake;
    for (const d of this.decks) if (on && awake) { if (!d.stop) this.#run(d); } else d.el.pause();
  }
}
