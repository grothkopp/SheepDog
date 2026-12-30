// The game: one loop, one world at a time.
import * as THREE from 'three';
import { G } from './gfx/globals.js';
import { World } from './world/world.js';
import { Land } from './world/land.js';
import { Flock } from './sim/flock.js';
import { Dog, GUARD } from './sim/dog.js';
import { autopilot, helper } from './sim/autopilot.js';
import { Pip } from './creatures/pip.js';
import { Collie } from './creatures/collie.js';
import { Fold, Woolly } from './creatures/fold.js';
import { Shades } from './creatures/shade.js';
import { loadAnimals } from './creatures/rigged.js';
import { Life } from './creatures/life.js';
import { Audio } from './audio/audio.js';
import { Rig } from './camera.js';
import { Input } from './input.js';
import { Prints } from './creatures/prints.js';
import { Lesson } from './lesson.js';
import { Duet } from './duet.js';
import { UI } from './ui/ui.js';
import { Beam } from './gfx/beam.js';
import { Screen } from './gfx/screen.js';
import { Ease } from './ease.js';
import { startQuality, stillToo, tooMuch } from './device.js';
import { store, save } from './ui/store.js';
import { LEVELS, byId } from './levels/index.js';
import { clamp, damp, lerp, smooth, noise2 } from './core.js';

const PIXELS = [1.25, 2, 3]; // drawn pixels per point, at most, before ease.js takes some away; the display gets all it has
/** Position of a volume slider to loudness: 0.7 is how it was mixed. */
const loudness = (v) => (v / 0.7) ** 2;
const TWICE = 280; // ms within which a second tap belongs to the first
const MOVE = { direct: 'nudge', finger: 'move', stick: 'stick' };

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    const params = new URLSearchParams(location.search);
    this.debug = params.has('debug');
    this.showTour = params.has('tour');
    this.showLesson = params.has('lesson');
    if (this.debug) { this.G = G; this.snapshot = (kind) => this.#photo(kind, this.life.spots.find((s) => s.kind === kind)?.a); }
    this.asked = params.has('q') ? Number(params.get('q')) : null;
    this.quality = this.#wanted();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.screen = new Screen(this.renderer); // smooths the edges and brings the picture to full size
    this.ease = new Ease(this.debug ? 0 : store.ease);
    this.scale = this.ease.now[0]; // dynamic resolution
    this.rig = new Rig(innerWidth / innerHeight);
    this.audio = new Audio({ memory: store, save });
    addEventListener('pagehide', () => this.audio.music?.mark());
    this.state = 'title';
    this.time = 0;
    this.pickAt = { x: 0, z: 0 };
    this.ui = new UI({
      play: (id) => this.play(id), pause: () => this.pause(), resume: () => this.resume(), restart: () => this.play(this.world.level.id, false), map: () => this.toTitle(),
      stay: () => { this.ui.show('play'); this.state = 'play'; this.staying = true; }, swap: () => { if (this.#free() && this.mate) this.swapDogs(); }, settings: () => this.settings(), quality: () => this.quality, picture: () => ({ ...this.screen.size, fps: Math.round(1 / this.ease.dt) }),
      halt: (v) => { this.halted = v; }, listen: () => this.flock && this.audio.baa({ ...this.flock.sheep[0], x: this.audio.near.x + 4, z: this.audio.near.z - 4 }, 0.9), lookAtStray: () => this.lookAtStray(),
      skip: () => this.#taught(), lesson: () => { store.lesson = store.duet = 0; save(); this.play(LEVELS.find((l) => l.tutorial).id, false); },
    });
    this.input = new Input(canvas, {
      any: () => { this.ui.wake(); this.rig.hurry(); if (this.state === 'play') this.ui.dismissCard(); this.unlock(); }, release: () => this.dog?.release(), still: () => this.dog?.halt(), tap: (x, y) => this.tap(x, y), bark: () => this.bark(),
      pause: () => (this.state === 'pause' ? this.resume() : this.pause()),
      zoom: (k) => { if (this.state === 'play') { this.rig.zoom = clamp(this.rig.zoom * k, 0.55, this.mate ? 2.3 : 1.8); this.once('zoom'); } },
      turn: (a) => { if (this.state === 'play') this.rig.yawWish += a; },
    });
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.audio.suspend(); if (this.state === 'play' && !this.debug) this.pause(); } else this.audio.resume(); });
    for (const e of ['pointerdown', 'pointerup']) addEventListener(e, () => this.unlock(), { capture: true }); // a finger counts as a tap only when it is lifted
    this.ring = this.#ring();
    this.fences = [this.#ring(96), this.#ring(96)]; // how far a dog on guard keeps the sheep away
    this.beam = new Beam();
    this.settings();
    this.resize();
  }

  unlock() { this.audio.start(); this.audio.resume(); }

  settings() {
    this.audio.setVolume({ sound: loudness(store.sound), music: loudness(store.music) });
    if (this.#requality()) this.reloadOnResume = true;
  }

  /** Picked in the menu, or else what suits the device. */
  #wanted() {
    return store.quality ?? this.asked ?? startQuality({ model: window.sheepdogModel, coarse: matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency, most: stillToo(store.since) ? store.most : null });
  }
  #requality() {
    const q = this.#wanted();
    if (q === this.quality) return false;
    this.quality = q;
    this.ease = new Ease(store.ease = 0);
    this.scale = 1;
    this.resize();
    return true;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    const full = Math.min(devicePixelRatio || 1, 3);
    this.screen.setSize(w, h, this.quality ? full : Math.min(full, 2), Math.min(full, PIXELS[this.quality]) * this.scale, this.quality ? 4 : 2);
    this.rig.cam.aspect = w / h;
    this.rig.near = clamp(h / 390, 0.84, 1); // a little closer on small phones
    this.rig.cam.fov = 36;
    this.rig.cam.updateProjectionMatrix();
  }

  // ---- levels ------------------------------------------------------------------------------

  load(id) {
    this.#requality(); // the last level may have shown that this one should be simpler
    if (this.world) { for (const a of [this.pip, this.bailey, this.herd]) a?.crowd?.dispose(); this.shades.dispose(); this.prints?.dispose(); this.world.dispose(); this.world = null; }
    const level = byId(id), w = (this.world = new World(level, this.quality));
    this.land = w.land;
    this.dog = new Dog(this.land, ...level.dog);
    this.flock = new Flock(this.land, Math.floor(Math.random() * 1e6));
    const packs = this.animals, collie = (sim, bailey) => (packs ? new Collie(sim, packs.dog, bailey ? 1 : 0, this.quality ? 0 : 1) : new Pip(sim, bailey ? '#6b3a1e' : undefined));
    this.pip = collie(this.dog, false);
    w.scene.add(this.pip.group);
    // on the big headland a second dog comes along
    this.mate = level.mate ? new Dog(this.land, ...level.mate, 0.82) : null;
    this.dog.who = 'pip';
    if (this.mate) this.mate.who = 'bailey';
    this.bailey = this.mate && collie(this.mate, true);
    if (this.bailey) w.scene.add(this.bailey.group);
    this.help = {};
    this.herd = packs ? new Fold(this.flock.sheep, packs.sheep, this.quality) : new Woolly(this.flock.sheep, this.quality);
    for (const v of [this.pip, this.bailey, this.herd]) v?.group.traverse((o) => { o.castShadow = false; }); // they have soft shadows of their own
    w.scene.add(this.herd.group, this.ring, ...this.fences, this.beam.mesh);
    this.pack = this.mate ? [this.dog, this.mate] : [this.dog];
    this.ui.pair(Boolean(this.mate));
    this.beam.off();
    w.ground.setDensity(this.ease.now[1]);
    this.life = new Life(w);
    this.shades = new Shades(this.land, this.mate ? [this.dog, this.mate] : [this.dog], this.flock.sheep, this.life.walkers);
    w.scene.add(this.life.group, this.shades.group);
    this.prints = w.ground.snow ? new Prints(this.land, w.ground, this.pack, this.flock.sheep, this.quality) : null;
    if (this.prints) w.scene.add(this.prints.group);
    this.audio.setLevel(level, this.land);
    this.progress = 0;
    this.mood = 0;
    this.finished = false;
    this.staying = false;
    this.homeSteps = 0;
    this.start = Math.max(1, ...this.flock.sheep.map((s) => { const d = this.land.goalDist(s.x, s.z); return Number.isFinite(d) ? d : 0; }));
    this.rig.zoom = 1;
    this.rig.yaw = this.rig.yawWish = level.yaw || 0;
    this.rig.glance = this.rig.tour = null;
    this.rig.dist = 40;
    this.rig.snap(this.dog.x - Math.sin(this.rig.yaw) * 5, this.land.ground(this.dog.x, this.dog.z), this.dog.z - Math.cos(this.rig.yaw) * 5);
    this.lesson = null;
    this.ui.teach(null);
    this.hintT = this.astray = 0;
    this.met = false;
    this.awayT = 0;
    this.played = 0;
    this.pilot = {};
    this.photoT = {};
    this.shotCool = 13;
  }

  async #swap(id, then) {
    if (this.busy) return;
    this.busy = true;
    this.ui.setVeil(true);
    const pause = new Promise((r) => setTimeout(r, 420));
    this.animals = await (this.packs ||= loadAnimals());
    await pause;
    this.load(id);
    this.#render(0.016);        // compile shaders behind the veil
    await new Promise((r) => setTimeout(r, 60));
    then();
    this.busy = false;
    this.ui.setVeil(false);
  }

  async toTitle() {
    const id = LEVELS.find((l) => !store.done[l.id])?.id || LEVELS[Math.floor(Math.random() * LEVELS.length)].id;
    await this.#swap(id, () => { this.state = 'title'; this.halted = false; this.ui.show('title'); });
    if (window.sheepdogModel) this.unlock(); // the app may play sound before anybody has touched the screen, a browser may not
  }

  play(id, tour = !this.debug || this.showTour) {
    this.unlock();
    this.#fullscreen();
    return this.#swap(id, () => this.#begin(tour));
  }
  #begin(tour) {
    this.state = 'play';
    this.halted = false;
    this.reloadOnResume = false;
    this.ui.show('play');
    this.ui.lastCount = '';
    this.ui.arrive(this.world.level, tour);
    if (this.world.level.tutorial && !store.lesson && (!this.debug || this.showLesson)) { this.lesson = new Lesson(this, store.control === 'direct'); if (!tour) this.ui.dismissCard(); }
    if (this.world.level.duet && !store.duet && (!this.debug || this.showLesson)) { this.lesson = new Duet(this); if (!tour) this.ui.dismissCard(); }
    if (tour) { // first the place they all have to go to, then over to Pip
      const g = this.land.goal;
      this.rig.show({ x: g.x, z: g.z, size: g.type === 'pen' ? Math.max(g.w, g.d) * 1.8 : g.r * 2.35 }, Math.hypot(g.x - this.dog.x, g.z - this.dog.z));
      this.#touring();
    } else setTimeout(() => this.audio.shepherd(), 900);
  }

  #fullscreen() {
    if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }

  pause() { if (this.state !== 'play' || this.busy) return; this.state = 'pause'; this.halted = true; this.dog.halt(); this.dog.release(); this.ui.show('pause'); }
  resume() {
    if (this.state !== 'pause') return;
    if (this.reloadOnResume) { this.play(this.world.level.id); return; }
    this.state = 'play'; this.halted = false; this.ui.show('play');
  }

  // ---- commands --------------------------------------------------------------------------

  bark() {
    if (this.state !== 'play' || this.halted) return;
    this.ui.wake();
    if (!this.dog.bark()) return;
    this.flock.bark(this.dog);
    this.audio.bark(this.dog);
    this.once('tap');
  }

  /**
   * One tap barks, two set the dog down on guard. A tap on the other dog takes him over, one on the resting dog is a pat.
   * Where there is only one dog nobody has to wait for a second tap.
   */
  tap(nx, ny) {
    if (!this.#free()) return;
    if (!this.mate) { this.#tapped(nx, ny); return; }
    const now = performance.now(), twice = now - (this.tapT ?? -1e4) < TWICE;
    clearTimeout(this.tapping);
    this.tapT = twice ? -1e4 : now;
    if (twice) { this.post(); return; }
    if (this.#at(this.mate, nx, ny) < 70) { this.swapDogs(); return; }
    const world = this.world;
    this.tapping = setTimeout(() => { if (this.world === world && this.#free()) this.#tapped(nx, ny); }, TWICE);
  }
  /** How far from a dog is this place on the screen, in points? */
  #at(d, nx, ny) { const v = this.rig.project(d.x, d.y + 0.7, d.z); return v.z < 1 ? Math.hypot((v.x - nx) * innerWidth, (v.y - ny) * innerHeight) : Infinity; }
  #tapped(nx, ny) {
    const d = this.dog;
    if (d.speed < 0.5 && this.#at(d, nx, ny) < 90) { // a pat on the head
      d.target = null;
      d.petted = 2.6;
      this.audio.bark(d, true);
      navigator.vibrate?.(12);
      if (!store.photos.pip) this.#photo('pip', { x: d.x, y: d.y, z: d.z });
    } else this.bark();
  }

  /** Down he goes and keeps the sheep off. The player goes on with the other one, unless he is on guard as well. */
  post() {
    if (!this.mate) return;
    this.dog.settle();
    this.once('post');
    if (!this.mate.guard) this.swapDogs(); else { this.audio.bark(this.dog, true); navigator.vibrate?.(12); }
  }

  /** The player takes over the other dog. The first one runs along and helps, or stays on guard if he has been set down. */
  swapDogs() {
    [this.dog, this.mate] = [this.mate, this.dog];
    this.dog.pace = 1; this.mate.pace = 0.82;
    for (const d of [this.dog, this.mate]) { d.halt(); d.release(); d.idle = d.guard ? d.idle : 0; }
    this.help = {};
    this.audio.call(this.dog);
    this.rig.fetch();
    navigator.vibrate?.(12);
    this.once('mate');
  }

  lookAtStray() {
    const s = this.#strayList().sort((a, b) => Number(a.seen) - Number(b.seen) || a.d - b.d)[0];
    const g = this.land.goal, at = s ? s.s : { x: g.x, z: g.z };
    this.rig.glance = { s: at, t: 0 };
    if (s) { s.s.look = 1; this.audio.baa(s.s, 1.6, 0.9); }
  }

  once(key) { if (!store.hints[key]) { store.hints[key] = 1; save(); } }

  #ring(n = 40) {
    const g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ color: '#fffbe6', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.userData.r = 1;
    return mesh;
  }
  #drawRing(dt) {
    const r = this.ring, t = this.dog.target, on = t && this.state === 'play' && (this.dog.held || this.dog.speed > 0.4);
    r.material.opacity = lerp(r.material.opacity, on ? 0.34 : 0, damp(on ? 9 : 4, dt));
    r.visible = r.material.opacity > 0.01;
    if (!r.visible || !t) return;
    const p = r.geometry.attributes.position, n = p.count / 2, R = 0.62 + 0.06 * Math.sin(this.time * 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (const [k, q] of [[0, R], [1, R + 0.09]]) { const x = t.x + c * q, z = t.z + s * q; p.setXYZ(i * 2 + k, x, Math.max(this.land.ground(x, z), this.land.water(x, z)) + 0.09, z); }
    }
    p.needsUpdate = true;
  }

  /** A faint line in the grass around a dog on guard: when he lies down there, and when sheep come up to him. */
  #drawFence(dt, r, d) {
    const u = r.userData, R = GUARD - 1.3, m = r.material;
    u.t = d?.guard && d.post > 0.5 ? (u.t || 0) + dt : 0;
    const near = u.t && this.flock.sheep.some((s) => !s.home && Math.hypot(s.x - d.x, s.z - d.z) < GUARD + 1);
    const on = u.t && this.state === 'play' && !this.finished && (u.t < 3.5 || near);
    m.opacity = lerp(m.opacity, on ? (u.t < 3.5 ? 0.42 : 0.24) : 0, damp(d?.guard ? 2.2 : 6, dt));
    r.visible = m.opacity > 0.01;
    if (!r.visible || !d?.guard || (u.x === d.x && u.z === d.z)) return;
    u.x = d.x; u.z = d.z;
    const p = r.geometry.attributes.position, n = p.count / 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (const [k, q] of [[0, R], [1, R + 0.16]]) { const x = d.x + c * q, z = d.z + s * q; p.setXYZ(i * 2 + k, x, Math.max(this.land.ground(x, z), this.land.water(x, z)) + 0.12, z); }
    }
    p.needsUpdate = true;
  }

  /** The dog not led: on guard until his work is done, or running along and fetching stragglers. */
  #second(dt) {
    const { mate, dog, flock, land } = this, away = Math.hypot(mate.x - dog.x, mate.z - dog.z);
    if (this.lesson?.waits && !mate.guard) { mate.halt(); mate.release(); mate.gaze = dog; return; }
    if (mate.guard) {
      const near = flock.sheep.reduce((a, s) => { const d = s.home ? Infinity : Math.hypot(s.x - mate.x, s.z - mate.z); return d < a.d ? { d, x: s.x, z: s.z } : a; }, { d: Infinity });
      mate.gaze = near.d < 30 ? near : dog;
      if (near.d < 20) mate.served = true;
      // they are all past him and gone: he comes along by himself, so that nobody is forgotten
      this.doneT = mate.served && !this.lesson && near.d > 50 && away > 55 ? (this.doneT || 0) + dt : 0;
      if (this.doneT > 10) mate.guard = false;
      return;
    }
    helper(mate, flock, land, dog, this.help);
    mate.gaze = flock.strays[0] || flock.main;
    // held up far behind: turns up again a little outside the picture
    this.behindT = away > 55 && !this.help.last ? (this.behindT || 0) + dt : 0;
    if (this.behindT > 11) { this.behindT = 0; this.#unseen(mate, dog.x, dog.z); }
  }
  /** Puts a dog nobody can see to another place near x, z that nobody can see. */
  #unseen(m, x, z) {
    const o = {}, hidden = (px, pz) => { const q = this.rig.project(px, this.land.ground(px, pz) + 0.5, pz); return Math.abs(q.x) > 1.1 || Math.abs(q.y) > 1.1 || q.z > 1; };
    if (!hidden(m.x, m.z)) return;
    for (let i = 0; i < 48; i++) {
      const a = i * 2.4, r = 20 + (i % 4) * 6, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!hidden(px, pz) || Land.field(this.land.dogField, px, pz, o).d < 1 || this.land.water(px, pz) > this.land.ground(px, pz)) continue;
      if (this.flock.sheep.some((s) => Math.hypot(s.x - px, s.z - pz) < 9)) continue;
      m.x = px; m.z = pz; m.y = this.land.ground(px, pz);
      return;
    }
  }

  #steer() {
    const d = this.dog, i = this.input, yaw = this.rig.realYaw || 0;
    if (store.control === 'direct') this.#push();
    if (i.hand) return;
    if (i.point) {
      this.rig.pick(...i.point, this.land, this.pickAt);
      d.go(this.pickAt.x, this.pickAt.z, true);
      this.once('move');
      return;
    }
    this.ui.stickAt(i.stick);
    const q = i.dir();
    if (q) {
      const l = Math.hypot(q.x, q.y), reach = lerp(1.8, 18, l * l), c = Math.cos(yaw), s = Math.sin(yaw);
      const wx = q.x * c + q.y * s, wz = -q.x * s + q.y * c;
      d.go(d.x + (wx / l) * reach, d.z + (wz / l) * reach, true);
      this.byDir = true;
      this.once('move');
    } else if (this.byDir) { this.byDir = false; d.target = null; d.release(); }
  }

  /** Is Pip listening? Not while the opening flight is on. */
  #free() { return this.state === 'play' && !this.halted && !this.rig.tour; }

  /**
   * The finger gives Pip a push. He follows it at once and then keeps running that way: a gentle one is a few
   * steps at a walk, a strong one a long run. As long as the finger moves it goes on steering him.
   */
  #push() {
    const d = this.dog, i = this.input, s = i.stroke();
    if (!s) {
      if (i.hand && !i.hand.on && performance.now() - i.down.t > 260) d.halt(); // a finger put down and kept still holds him, a tap does not
      return;
    }
    const [x, z] = this.rig.onGround(s.dx, s.dy, d), l = Math.hypot(x, z) || 1, u = s.u * (1 + 0.35 * Math.abs(s.dy)); // less room to swing up and down
    let v = u < 1 ? lerp(1.6, 5.6, smooth(0.1, 1, u)) : lerp(5.6, 11.5, smooth(1, 3, u));
    const r = d.run, same = r && (r.x * x + r.z * z) / l > 0.5;
    if (same && s.young) v = Math.max(v, r.v); // the next stroke in the same direction does not slow him before it is under way
    const far = (u < 1 ? lerp(2, 9, smooth(0.1, 1, u)) : lerp(9, 30, smooth(1, 3, u))) * lerp(0.55, 1, smooth(15, 0.35 * innerHeight, s.len));
    d.push(x / l, z / l, v, far, s.first);
    if (s.first) this.lesson?.pushed(x / l, z / l);
    d.held = false;
    if (s.first) { this.nudges = (this.nudges || 0) + 1; if (this.nudges > 2) this.once('nudge'); }
  }

  #touring() {
    this.touring = Boolean(this.rig.tour);
    this.ui.root.classList.toggle('is-tour', this.touring);
    if (!this.touring) { this.ui.dismissCard(); this.audio.shepherd(); }
  }

  /** Sunshine on the goal until the camera sets off, then for a moment on Pip where it arrives. */
  #shine(dt) {
    const { rig, beam, dog, land } = this, o = rig.tour;
    if (o && o.t < o.hold) { this.lit = 'goal'; beam.goal(land.goal, land.ground(o.x, o.z)); beam.update(dt, o.t > 0.25 ? 1 : 0, o.t > 0.25 ? 1 : 0, 2.6); return; }
    if (o && (rig.k < 0.72 || o.fast && rig.k < 0.5)) { beam.update(dt, 0, 0, 5); return; }
    if (o) { this.lit = 'dog'; this.litT = 0; } else if (this.lit === 'dog' && (this.litT += dt) > 1.7) this.lit = null;
    const at = this.lesson?.spot;
    if (this.lit === 'dog' && !at) { beam.aim(dog.x, land.ground(dog.x, dog.z), dog.z, { r: 2.6 }); beam.update(dt, 1, 0.55, 3.2); }
    else if (at && this.lit !== 'dog') { beam.aim(at.x, land.ground(at.x, at.z), at.z, { r: at.r }); beam.update(dt, 1, 0.5, 2.4); }
    else beam.update(dt, 0, 0, 1.9);
  }

  // ---- frame ---------------------------------------------------------------------------------

  frame(dtReal) {
    if (!this.world || this.busy) return;
    const dt = Math.min(dtReal, 0.05);
    if (!this.halted) this.step(dt);
    this.audio.tickMusic();
    this.#render(dt);
    if (this.debug) return;
    if (this.ease.frame(dtReal)) this.#eased();
    if (store.quality == null && this.asked == null && tooMuch(this.ease, this.quality)) {
      this.ease.low = 0;
      store.most = this.quality - 1; // from the next level on
      store.since = Date.now();
      save();
    }
  }

  step(dt) {
    this.time += dt;
    const { dog, flock, land, world, rig } = this, level = world.level, playing = this.state === 'play' && !rig.tour;
    if (playing) { this.played += dt; this.#steer(); }
    if (this.state === 'title') { // Pip works quietly on his own behind the signpost
      if (Math.sin(this.time * 0.16) > -0.2) autopilot(dog, flock, land, this.pilot); else { dog.target = null; dog.release(); }
      if (dog.target) { const dx = dog.target.x - dog.x, dz = dog.target.z - dog.z, l = Math.hypot(dx, dz); if (l > 4.5) { dog.target.x = dog.x + (dx / l) * 4.5; dog.target.z = dog.z + (dz / l) * 4.5; } }
    }
    if (this.finished && land.goal.type === 'zone' && !dog.target) { // stays with the flock as it wanders off to graze
      const [ax, az] = this.#before(4.5), s = Math.sin(rig.yaw), c = Math.cos(rig.yaw);
      if ((dog.x - ax) * s + (dog.z - az) * c > 3.5) dog.go(ax, az, false);
    }
    dog.petted = Math.max(0, (dog.petted || 0) - dt);
    // what is Pip looking at?
    if (dog.petted > 0) dog.gaze = { x: rig.cam.position.x, z: rig.cam.position.z, up: 0.9 };
    else if (this.finished) dog.gaze = { x: rig.cam.position.x, z: rig.cam.position.z, up: 0.5 };
    else {
      const stray = flock.strays.sort((a, b) => Math.hypot(a.x - dog.x, a.z - dog.z) - Math.hypot(b.x - dog.x, b.z - dog.z))[0];
      dog.gaze = stray && Math.sin(this.time * 0.35) > 0 ? stray : flock.main;
    }
    const steps = dt > 0.034 ? 2 : 1;
    const mate = this.mate, dogs = mate ? [dog, mate] : dog;
    if (mate && !this.finished) this.#second(dt);
    for (let i = 0; i < steps; i++) { dog.update(dt / steps, flock, this.finished); mate?.update(dt / steps, flock, this.finished); if (mate) dog.apart(mate); flock.update(dt / steps, dogs); }
    for (const q of [].concat(dogs)) for (const e of q.events.splice(0)) { if (q === dog && e === 'hop') this.once('hop'); setTimeout(() => this.audio.thud(q.x, q.z), 700); }
    if (dog.swim > 0.6 && !this.wasSwim) this.audio.splash(dog.x, dog.z);
    this.wasSwim = dog.swim > 0.4;

    // tracks in the grass
    if (dog.speed > 0.4 && !dog.air) world.ground.stamp(dog.x, dog.z, 60 * dt * 6);
    if (mate && mate.speed > 0.4 && !mate.air) world.ground.stamp(mate.x, mate.z, 60 * dt * 6);
    for (const s of flock.sheep) if (s.speed > 0.3) world.ground.stamp(s.x, s.z, 60 * dt * 3.4);

    for (const e of flock.events.splice(0)) {
      if (!playing) continue;
      if (e.type === 'join') { if (this.time - (this.lastJoin || 0) > 1.2) { this.lastJoin = this.time; this.audio.chime(3); this.audio.baa(e.sheep, 0.9); } }
      if (e.type === 'astray') this.astray ||= 13; // time to say what a guard is good for
      if (e.type === 'home') { if (this.time - (this.lastHome || 0) > 0.22) { this.lastHome = this.time; this.audio.chime(this.homeSteps++); if (Math.random() < 0.3) this.audio.baa(e.sheep, 0.8); } }
    }

    // the weather follows the flock home
    const far = flock.sheep.reduce((a, s) => a + (s.home ? 0 : Math.min(this.start, Number.isFinite(land.goalDist(s.x, s.z)) ? land.goalDist(s.x, s.z) : this.start)), 0) / flock.sheep.length;
    this.progress = Math.max(this.progress, clamp(1 - far / this.start));
    const wish = playing || this.state === 'done' ? clamp(this.progress * 1.25 + Math.min(0.22, this.played / 900)) : 0.8;
    this.mood = this.state === 'title' ? 0.8 : lerp(this.mood, wish, damp(0.12, dt));
    world.setMood(this.mood);

    rig.update(dt, { dog, flock, land, led: Boolean(dog.run && dog.run.t < 0.5), title: this.state === 'title', done: this.state === 'done', calm: playing && dog.idle > 11 ? smooth(11, 20, dog.idle) : 0 });
    if (this.touring) {
      const g = land.goal, q = rig.tour && (rig.k || 0) < 0.6 && rig.project(g.x, land.ground(g.x, g.z), g.z);
      this.ui.pinAt(q && q.z < 1 ? q : null);
      if (!rig.tour) this.#touring();
    }
    this.#shine(dt);
    G.uHero.value.set(dog.x, rig.tour ? -999 : dog.y + 0.6, dog.z);
    world.update(dt, this.pack);
    this.pip.update(dt, land);
    this.bailey?.update(dt, land);
    this.herd.update(rig.cam, dt);
    this.shades.update(rig.cam, dt, world.sky.now);
    this.prints?.update();
    this.life.update(dt, dog, flock, this.finished, rig.cam.position);
    this.#drawRing(dt);
    this.fences.forEach((r, i) => this.#drawFence(dt, r, this.pack[i]));

    const w = G.uWindT.value, F = rig.focus;
    const gust = smooth(0.32, 0.78, noise2(F.x * 0.04 - w * 0.09, F.z * 0.04 - w * 0.06) * 0.7 + noise2(w * 0.3, 7) * 0.3);
    this.audio.update(dt, { focus: F, yaw: rig.realYaw, flock, dog, gust, mood: world.sky.now, life: this.life, playing });

    if (playing) {
      this.#hud(dt);
      if (this.lesson) this.#teach(dt); else this.#hints(dt);
      this.#notice(dt);
      if (!this.finished && flock.allHome) this.#finish(level);
    }
  }

  #strayList() {
    const { flock, rig, dog } = this, out = [];
    for (const g of flock.groups.slice(1)) {
      const s = flock.sheep[g.m[0]], v = rig.project(g.x, s.y + 0.6, g.z);
      out.push({ s, x: g.x, z: g.z, n: g.n, d: Math.hypot(g.x - dog.x, g.z - dog.z), seen: Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.92 && v.z < 1, b: this.#bearing(g.x, g.z) });
    }
    return out;
  }
  #bearing(x, z) { return Math.atan2(x - this.dog.x, -(z - this.dog.z)) + (this.rig.realYaw || 0); }

  #hud(dt) {
    const { flock, land, dog } = this, g = land.goal, list = this.#strayList(), m = flock.main;
    // when Pip has run off alone the flock itself belongs on the compass too
    if (m.n) { const d = Math.hypot(m.x - dog.x, m.z - dog.z); if (d > 24) { const v = this.rig.project(m.x, dog.y, m.z); list.push({ s: m, n: m.n, d, seen: Math.abs(v.x) < 1 && Math.abs(v.y) < 1, b: this.#bearing(m.x, m.z) }); } }
    const [gx, gz] = g.gateMid || [g.x, g.z];
    const m2 = this.mate;
    if (m2) { const v = this.rig.project(m2.x, m2.y + 0.5, m2.z), seen = Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.94 && v.z < 1; this.ui.mate({ who: m2.who, guard: m2.guard, b: seen ? null : this.#bearing(m2.x, m2.z) }); }
    this.ui.frame(dt, { home: flock.home, total: flock.sheep.length, strays: list, goal: { b: this.#bearing(gx, gz), d: Math.hypot(gx - dog.x, gz - dog.z) } });
  }

  get moveHint() { return MOVE[store.control]; }
  #teach(dt) {
    this.hintT = 0;
    const q = this.lesson.update(dt);
    if (q) this.ui.teach(q); else this.#taught();
  }
  #taught() {
    const duet = this.lesson instanceof Duet;
    this.lesson?.end?.();
    this.lesson = null;
    if (duet) { store.duet = store.hints.mate = store.hints.post = 1; save(); this.ui.teach(null); return; }
    store.lesson = 1;
    for (const k of ['nudge', 'hold', 'move', 'speed']) store.hints[k] = 1;
    save();
    this.ui.teach(null);
  }

  /** Help appears only when somebody seems to need it, and only once. */
  #hints(dt) {
    const push = store.control === 'direct', h = store.hints, { dog, flock, land } = this, m = flock.main;
    this.hintT += dt;
    let key = null;
    const near = Math.hypot(m.x - dog.x, m.z - dog.z) - m.r, t = this.played;
    // run off without them, and not yet used to the compass
    const alone = Math.min(...flock.groups.map((g) => Math.min(...this.pack.map((d) => Math.hypot(g.x - d.x, g.z - d.z))) - g.r));
    if (alone < 14) this.met = true;
    this.awayT = this.met && alone > 32 && alone < Infinity && (h.lost || 0) < 3 && !this.finished ? (this.awayT || 0) + dt : 0;
    if (!this.finished && t > (push && !h.nudge ? 1 : 6)) {
      if (this.mate && !h.mate && (h.nudge || !push)) { key = 'mate'; if ((this.mateT = (this.mateT || 0) + dt) > 11) { this.once('mate'); this.hintT = 0; } }
      else if (this.mate && !h.post && this.astray > 0) { key = 'post'; this.astray -= dt; if (this.astray <= 0) this.once('post'); }
      else if (push ? !h.nudge : !h.move || (t < 9 && !h.push)) key = MOVE[store.control];
      else if (push && !h.hold && this.hintT > 3) { key = 'hold'; if (this.hintT > 11) { this.once('hold'); this.hintT = 0; } }
      else if (!h.push) { key = 'push'; if (m.n && near < 6 && flock.sheep.filter((s) => s.stress > 0.2).length > 3) { this.pushT = (this.pushT || 0) + dt; if (this.pushT > 5) { this.once('push'); this.hintT = 0; } } }
      else if (!push && !h.speed) { key = this.hintT > 4 ? 'speed' : null; if (this.hintT > 11) { this.once('speed'); this.hintT = 0; } }
      else if (!h.rest) { key = this.hintT > 9 ? 'rest' : null; if (this.hintT > 18 || (key && dog.pose === 'lie')) { this.once('rest'); this.hintT = 0; } }
      else if (!h.pen && m.n > 3 && land.goalDist(m.x, m.z) < 34) { key = 'pen'; this.penT = (this.penT || 0) + dt; if (this.penT > 7) this.once('pen'); }
      else if (!h.stray && flock.home > 0 && flock.strays.some((s) => Math.hypot(s.x - dog.x, s.z - dog.z) > 26) && m.n < 5) { key = 'stray'; this.strayT = (this.strayT || 0) + dt; if (this.strayT > 9) this.once('stray'); }
      else if (!h.tap && t > 80 && this.hintT > 20) { key = 'bark'; if (this.hintT > 28) { this.once('tap'); this.hintT = 0; } }
      else if (!h.zoom && t > 120 && this.hintT > 25 && matchMedia('(pointer: coarse)').matches) { key = 'zoom'; if (this.hintT > 33) this.once('zoom'); }
    }
    if (this.awayT > 2.5) { key = 'lost'; this.wasLost = true; } else if (this.wasLost) { this.wasLost = false; store.hints.lost = (h.lost || 0) + 1; save(); }
    this.ui.hint(key);
    if (key === 'nudge') this.ui.ghost.at(((this.ghostT = (this.ghostT || 0) + dt) % 3.2) - 0.4, [0.4, 0.6], [0.2, -0.02]); else if (this.ghostT) { this.ghostT = 0; this.ui.ghost.off(); }
  }

  /** Meeting an animal for the first time takes a photo for the album. */
  #notice(dt) {
    this.shotCool -= dt;
    this.noticeT = (this.noticeT || 0) + dt;
    if (this.noticeT < 0.25 || this.shotCool > 0) return;
    const step = this.noticeT;
    this.noticeT = 0;
    const big = { hooker: 230, starling: 170, gull: 60 };
    const spots = [...this.life.spots];
    if (this.world.sky.now.rainbow > 0.75) spots.push({ kind: 'rainbow', a: null });
    for (const { kind, a } of spots) {
      if (store.photos[kind]) continue;
      if (a?.air) continue; // still flying
      if (kind === 'starling' && this.life.murmur.uniforms.uOn.value < 0.9) continue;
      let ok = !a;
      if (a) {
        const d = Math.hypot(a.x - this.dog.x, a.z - this.dog.z), v = this.rig.project(a.x, a.y + 0.3, a.z);
        ok = d < (big[kind] || 34) && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.85 && v.z < 1;
      }
      this.photoT[kind] = ok ? (this.photoT[kind] || 0) + step : 0;
      if (this.photoT[kind] > 1.3) { this.#photo(kind, a); break; }
    }
  }

  #photo(kind, a) {
    this.herd.update(); // everybody back into the picture
    this.renderer.shadowMap.needsUpdate = true;
    const W = 480, H = 320, cam = (this.photoCam ||= new THREE.PerspectiveCamera(30, W / H, 0.2, 2300));
    const dist = { hare: 4.2, puffin: 3.2, crow: 4.5, wader: 2.6, heron: 6, seal: 6.5, fox: 6, donkey: 7.5, gull: 5, hooker: 46, starling: 95, pip: 4.4 }[kind] || 6;
    const h = this.land.height.bind(this.land), sun = G.uSunDir.value, best = new THREE.Vector3();
    if (kind === 'rainbow') {
      best.set(this.dog.x + sun.x * 20, 0, this.dog.z + sun.z * 20);
      best.y = Math.max(h(best.x, best.z), 0) + 9;
      cam.position.copy(best);
      cam.fov = 62;
      cam.lookAt(best.x - sun.x * 60, best.y + 12, best.z - sun.z * 60);
    } else {
      cam.fov = 30;
      let q = -1, free = 0;
      for (let i = 0; i < 16; i++) { // walk around it and take the spot with sun in the back and a free view
        const an = (i / 16) * Math.PI * 2, x = a.x + Math.cos(an) * dist, z = a.z + Math.sin(an) * dist, low = kind === 'gull' ? 0.9 : dist * 0.2;
        const y = Math.max(a.y + low, h(x, z) + 0.7, 0.5);
        let mid = 1; // nothing in between?
        for (let k = 1; k < 8 && mid; k++) if (h(lerp(x, a.x, k / 8), lerp(z, a.z, k / 8)) > lerp(y, a.y, k / 8) + 0.2) mid = 0;
        const face = a.heading != null ? Math.cos(an - a.heading - 0.95) : 0;
        const v = mid * 3 + (Math.cos(an) * sun.x + Math.sin(an) * sun.z) * 0.8 + face * 0.9 - Math.abs(y - a.y) * (kind === 'gull' ? 1 : 0.08);
        if (v > q) { q = v; best.set(x, y, z); free = mid; }
      }
      if (!free) { this.photoT[kind] = -6; return; } // no picture is better than one of a rock
      cam.position.copy(best);
      cam.lookAt(a.x, a.y + ({ heron: 0.75, donkey: 0.95, hooker: 5, pip: 0.6, hare: 0.28, puffin: 0.35, fox: 0.4, seal: 0.35 }[kind] ?? 0), a.z);
    }
    cam.updateProjectionMatrix();
    const keep = G.uFocus.value.clone();
    G.uFocus.value.set(a ? a.x : best.x, 0, a ? a.z : best.z, dist);
    if (a && dist < 20) this.world.sky.follow(a.x, a.y, a.z, 24);
    const hero = G.uHero.value.y; G.uHero.value.y = -999;
    const spot = G.uSpot.value.clone(); G.uSpot.value.set(0, 0, 0, 0); this.beam.mesh.visible = false;
    this.ring.visible = false;
    const fog = G.uFog.value.clone(); // a clearer view for the picture
    if (a && dist < 20) { G.uFog.value.x *= 0.5; G.uFog.value.z *= 0.2; }
    const c = this.screen.photo(this.world.scene, cam, W, H);
    G.uFocus.value.copy(keep);
    G.uHero.value.y = hero;
    G.uSpot.value.copy(spot); this.beam.mesh.visible = spot.z > 0;
    G.uFog.value.copy(fog);
    const src = c.toDataURL('image/jpeg', 0.82);
    store.photos[kind] = { src, at: this.world.level.place };
    save();
    this.ui.photo(kind, src);
    this.shotCool = 12;
  }

  /** The spot in front of the flock, seen from where the player looks. */
  #before(off) {
    const S = this.flock.sheep, s = Math.sin(this.rig.yaw), c = Math.cos(this.rig.yaw), mean = (k) => S.reduce((q, a) => q + a[k], 0) / S.length;
    const x = mean('x'), z = mean('z'), front = Math.max(...S.map((a) => (a.x - x) * s + (a.z - z) * c)) + off;
    return [x + s * front, z + c * front];
  }

  #finish(level) {
    this.finished = true;
    // Pip sits down beside the gate, out of its way, or in front of the flock where there is none
    const g = this.land.goal, pen = g.type === 'pen', [x, z] = pen ? this.land.bySide() : this.#before(5);
    this.dog.go(x, z, false);
    for (const d of this.pack) d.guard = false;
    if (this.mate && Math.hypot(this.mate.x - x, this.mate.z - z) > 40) this.#unseen(this.mate, x, z);
    if (this.mate) this.mate.go(...(pen ? this.land.bySide(1) : [x + 2.2 * Math.cos(this.rig.yaw), z - 2.2 * Math.sin(this.rig.yaw)]), false);
    if (this.mate) this.mate.gaze = { ...this.dog, up: 0.3 };
    store.done[level.id] = (store.done[level.id] || 0) + 1;
    save();
    this.world.buildings.closeGate();
    this.ui.hint(null);
    this.audio.finale();
    const i = LEVELS.indexOf(level), next = LEVELS[i + 1];
    setTimeout(() => {
      if (this.world.level !== level || !this.finished || this.state !== 'play') return;
      this.state = 'done';
      this.ui.finish(level, this.flock.sheep.length, next);
    }, 3200);
  }

  #render() {
    const F = this.rig.focus, sky = this.world.sky;
    sky.follow(G.uFocus.value.x, F.y, G.uFocus.value.z, clamp(this.rig.dist * 1.25, 30, 66));
    // on phones the shadows are drawn anew every other frame
    this.tick = (this.tick || 0) + 1;
    this.renderer.shadowMap.autoUpdate = this.debug;
    if (this.tick % Math.max(this.quality > 1 ? 1 : 2, this.ease.now[2]) === 0) this.renderer.shadowMap.needsUpdate = true;
    this.screen.render(this.world.scene, this.rig.cam);
  }

  /** Resolution, grass and shadows follow what the device can do, see ease.js. */
  #eased() {
    const [scale, grass] = this.ease.now;
    if (scale !== this.scale) { this.scale = scale; this.resize(); }
    this.world?.ground.setDensity(grass);
    store.ease = this.ease.step;
    save();
  }
}
