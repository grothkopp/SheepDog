// The game: one loop, one world at a time.
import * as THREE from 'three';
import { G } from './gfx/globals.js';
import { World } from './world/world.js';
import { Flock } from './sim/flock.js';
import { Dog } from './sim/dog.js';
import { autopilot, helper } from './sim/autopilot.js';
import { Pip } from './creatures/pip.js';
import { Herd, RIGS } from './creatures/herd.js';
import { sheepBody } from './creatures/bodies.js';
import { Life } from './creatures/life.js';
import { Audio } from './audio/audio.js';
import { Rig } from './camera.js';
import { Input } from './input.js';
import { UI } from './ui/ui.js';
import { Ease } from './ease.js';
import { store, save } from './ui/store.js';
import { LEVELS, byId } from './levels/index.js';
import { clamp, damp, lerp, smooth, noise2 } from './core.js';

const PIXELS = [1.0, 1.5, 2.0]; // device pixel ratio caps per quality
const MOVE = { swipe: 'swipe', finger: 'move', stick: 'stick' };
const REACH = 1.2; // Pip runs a little further than the finger did
const FACE = { dark: [0.035, 0.032, 0.03], light: [0.72, 0.62, 0.48] };

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    const params = new URLSearchParams(location.search);
    this.debug = params.has('debug');
    this.showTour = params.has('tour');
    if (this.debug) { this.G = G; this.snapshot = (kind) => this.#photo(kind, this.life.spots.find((s) => s.kind === kind)?.a); }
    const coarse = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4;
    this.quality = store.quality ?? (params.has('q') ? Number(params.get('q')) : coarse ? (cores >= 6 ? 1 : 0) : 2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.ease = new Ease(this.debug ? 0 : store.ease);
    this.scale = this.ease.now[0]; // dynamic resolution
    this.rig = new Rig(innerWidth / innerHeight);
    this.audio = new Audio();
    this.state = 'title';
    this.time = 0;
    this.pickAt = { x: 0, z: 0 };
    this.ui = new UI({
      play: (id) => this.play(id), pause: () => this.pause(), resume: () => this.resume(), restart: () => this.play(this.world.level.id, false), map: () => this.toTitle(),
      stay: () => { this.ui.show('play'); this.state = 'play'; this.staying = true; }, bark: () => this.bark(), settings: () => this.settings(), quality: () => this.quality,
      halt: (v) => { this.halted = v; }, lookAtStray: () => this.lookAtStray(),
    });
    this.input = new Input(canvas, {
      any: () => { this.ui.wake(); this.rig.hurry(); if (this.state === 'play') this.ui.dismissCard(); this.unlock(); }, release: () => this.dog?.release(), tap: (x, y) => this.tap(x, y), bark: () => this.bark(),
      swipeStart: () => { if (this.#free()) { this.dog.halt(); this.dog.held = true; this.way = 0; } },
      swipe: (dx, dy, v, young) => this.#swipe(dx, dy, v, young),
      swipeEnd: (ux, uy, v, straight) => this.#swing(ux, uy, v, straight),
      swipeCancel: (young) => { if (young && this.#free()) this.dog.halt(); },
      pause: () => (this.state === 'pause' ? this.resume() : this.pause()),
      zoom: (k) => { if (this.state === 'play') { this.rig.zoom = clamp(this.rig.zoom * k, 0.55, this.mate ? 2.3 : 1.8); this.once('zoom'); } },
      turn: (a) => { if (this.state === 'play') this.rig.yawWish += a; },
    });
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.audio.suspend(); if (this.state === 'play' && !this.debug) this.pause(); } else this.audio.resume(); });
    addEventListener('pointerdown', () => this.unlock(), { capture: true });
    this.ring = this.#ring();
    this.trail = this.#trail();
    this.settings();
    this.resize();
  }

  unlock() { this.audio.start(); this.audio.resume(); }

  settings() {
    this.audio.setVolume({ sound: store.sound ? 1 : 0, music: store.music ? 1 : 0 });
    if (store.quality != null && store.quality !== this.quality) {
      this.quality = store.quality;
      this.ease = new Ease(store.ease = 0);
      this.scale = 1;
      this.reloadOnResume = true;
      this.resize();
    }
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, PIXELS[this.quality]) * this.scale);
    this.renderer.setSize(w, h, false);
    this.rig.cam.aspect = w / h;
    this.rig.near = clamp(h / 390, 0.84, 1); // a little closer on small phones
    this.rig.cam.fov = 36;
    this.rig.cam.updateProjectionMatrix();
  }

  // ---- levels ------------------------------------------------------------------------------

  load(id) {
    if (this.world) { this.world.dispose(); this.world = null; }
    const level = byId(id), w = (this.world = new World(level, this.quality));
    this.land = w.land;
    this.dog = new Dog(this.land, ...level.dog);
    this.flock = new Flock(this.land, Math.floor(Math.random() * 1e6));
    this.pip = new Pip(this.dog);
    w.scene.add(this.pip.group);
    // on the big headland a second dog comes along
    this.mate = level.mate ? new Dog(this.land, ...level.mate, 0.82) : null;
    this.bailey = this.mate && new Pip(this.mate, '#6b3a1e');
    if (this.bailey) w.scene.add(this.bailey.group);
    this.help = {};
    for (const s of this.flock.sheep) s.tint = [...(s.dark ? FACE.dark : FACE.light), s.mark];
    this.herd = new Herd(sheepBody([0.082, 0.07, 0.06][this.quality]), this.flock.sheep, RIGS.sheep, { sheep: true });
    this.herdFar = new Herd(sheepBody([0.12, 0.105, 0.095][this.quality]), this.flock.sheep, RIGS.sheep, { sheep: true });
    w.scene.add(this.herd.mesh, this.herdFar.mesh, this.ring, this.trail);
    w.ground.setDensity(this.ease.now[1]);
    this.life = new Life(w);
    w.scene.add(this.life.group);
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
    this.rig.snap(this.dog.x, this.land.ground(this.dog.x, this.dog.z), this.dog.z - 5);
    this.hintT = 0;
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
    await new Promise((r) => setTimeout(r, 420));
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
    this.ui.arrive(this.world.level);
    if (tour) { // first the place they all have to go to, then over to Pip
      const g = this.land.goal;
      this.rig.show({ x: g.x, z: g.z, size: g.type === 'pen' ? Math.max(g.w, g.d) * 1.8 : g.r * 2.35 }, Math.hypot(g.x - this.dog.x, g.z - this.dog.z));
      this.#touring();
    } else setTimeout(() => this.audio.shepherd('go'), 900);
  }

  #fullscreen() {
    if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }

  pause() { if (this.state !== 'play' || this.busy) return; this.state = 'pause'; this.halted = true; this.dog.release(); this.ui.show('pause'); }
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
    this.once('bark');
  }

  tap(nx, ny) {
    if (!this.#free()) return;
    if (store.control === 'swipe') this.dog.halt(); // like putting a finger on a rolling ball
    // a tap on the resting dog is a pat on the head
    if (this.mate) {
      const m = this.mate, q = this.rig.project(m.x, m.y + 0.7, m.z);
      if (q.z < 1 && Math.hypot((q.x - nx) * innerWidth, (q.y - ny) * innerHeight) < 84) { this.swapDogs(); return; }
    }
    const d = this.dog, v = this.rig.project(d.x, d.y + 0.7, d.z);
    if (d.speed < 0.5 && Math.hypot((v.x - nx) * innerWidth, (v.y - ny) * innerHeight) < 90) {
      d.target = null;
      d.petted = 2.6;
      this.audio.bark(d, true);
      navigator.vibrate?.(12);
      if (!store.photos.pip) this.#photo('pip', { x: d.x, y: d.y, z: d.z });
    }
  }

  /** The player takes over the other dog, the first one helps out from here on. */
  swapDogs() {
    [this.dog, this.mate] = [this.mate, this.dog];
    this.dog.pace = 1; this.mate.pace = 0.82;
    for (const d of [this.dog, this.mate]) { d.halt(); d.release(); d.idle = 0; }
    this.help = {};
    this.audio.bark(this.dog, true);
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

  #ring() {
    const n = 40, g = new THREE.BufferGeometry(), idx = [];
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
    const r = this.ring, t = this.dog.target, on = t && !this.dog.path.length && this.state === 'play' && (this.dog.held || this.dog.speed > 0.4);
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

  /** The swiped way, lying in the grass until Pip has run it. */
  #trail() {
    const n = 90, g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 8).fill(1), 4));
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fffbe6', transparent: true, opacity: 0, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return mesh;
  }
  #drawTrail(dt) {
    const r = this.trail, d = this.dog, P = d.path, on = P.length > 1 && this.state === 'play';
    r.material.opacity = lerp(r.material.opacity, on ? 0.62 : 0, damp(on ? 12 : 7, dt));
    r.visible = r.material.opacity > 0.01;
    if (!r.visible || !on) return;
    const pos = r.geometry.attributes.position, col = r.geometry.attributes.color, n = Math.min(P.length + 1, 90), w = 0.0032 * this.rig.dist;
    const at = (i) => (i <= 0 ? d : P[Math.min(i, n - 1) - 1]);
    for (let i = 0; i < n; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz) || 1;
      const x = i && i < n - 1 ? (a.x + b.x * 2 + c.x) / 4 : b.x, z = i && i < n - 1 ? (a.z + b.z * 2 + c.z) / 4 : b.z, k = i / (n - 1), e = w * (1.25 - 0.8 * k);
      const y = Math.max(this.land.ground(x, z), this.land.water(x, z)) + 0.22;
      pos.setXYZ(i * 2, x - (dz / l) * e, y, z + (dx / l) * e); pos.setXYZ(i * 2 + 1, x + (dz / l) * e, y, z - (dx / l) * e);
      const o = smooth(0, 2, i) * (1 - 0.75 * k); col.setW(i * 2, o); col.setW(i * 2 + 1, o);
    }
    r.geometry.setDrawRange(0, (n - 1) * 6);
    pos.needsUpdate = col.needsUpdate = true;
  }

  #steer() {
    const d = this.dog, i = this.input, yaw = this.rig.realYaw || 0;
    if (i.stroke) { if (!i.stroke.on && performance.now() - i.down.t > 220) d.halt(); return; }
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

  #swipe(dx, dy, pace, young) {
    if (!this.#free()) return;
    const d = this.dog, [x, z] = this.rig.onGround(dx, dy, d), l = Math.hypot(dx, dy);
    d.held = true;
    const v = this.#pace(pace * (1 + 0.35 * (Math.abs(dy) / l))); // up and down there is less room to swing
    if (young) for (const p of d.path) p.v = Math.max(p.v, v); // the finger needs a moment to get going, a flick is meant as a whole
    if (d.path.length < 70) d.step(x * REACH, z * REACH, v);
    this.way = (this.way || 0) + Math.hypot(x, z);
    if (this.way > 9) this.once('swipe');
  }
  /** Finger pace in screen heights per second to metres per second: stalk, trot, run. */
  #pace(u) { return u < 1 ? lerp(1.5, 5.4, smooth(0.15, 1, u)) : lerp(5.4, 11.2, smooth(1, 2.8, u)); }

  #swing(ux, uy, pace, straight) {
    if (!this.#free() || !this.dog.path.length) return;
    const far = Math.min(15, (this.way || 0) * 0.75) * smooth(0.8, 3, pace) * smooth(0.86, 0.97, straight);
    if (far < 1) return;
    const [x, z] = this.rig.onGround(ux, uy, this.dog), l = Math.hypot(x, z) || 1;
    this.dog.step((x / l) * far, (z / l) * far, this.#pace(pace));
  }

  #touring() {
    this.touring = Boolean(this.rig.tour);
    this.ui.root.classList.toggle('is-tour', this.touring);
    if (!this.touring) { this.ui.dismissCard(); this.audio.shepherd('go'); }
  }

  // ---- frame ---------------------------------------------------------------------------------

  frame(dtReal) {
    if (!this.world || this.busy) return;
    const dt = Math.min(dtReal, 0.05);
    if (!this.halted) this.step(dt);
    this.#render(dt);
    if (!this.debug && this.ease.frame(dtReal)) this.#eased();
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
      const front = Math.max(...flock.sheep.map((s) => s.z));
      if (dog.z > front + 8) dog.go(flock.sheep.reduce((a, s) => a + s.x, 0) / flock.sheep.length, front + 4.5, false);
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
    if (mate && !this.finished) { helper(mate, flock, land, dog, this.help); mate.gaze = flock.strays[0] || flock.main; }
    for (let i = 0; i < steps; i++) { dog.update(dt / steps, flock, this.finished); mate?.update(dt / steps, flock, this.finished); flock.update(dt / steps, dogs); }
    for (const q of [].concat(dogs)) for (const e of q.events.splice(0)) if (e === 'hop') { if (q === dog) this.once('hop'); setTimeout(() => this.audio.thud(q.x, q.z), 480); }
    if (dog.swim > 0.6 && !this.wasSwim) this.audio.splash(dog.x, dog.z);
    this.wasSwim = dog.swim > 0.4;

    // tracks in the grass
    if (dog.speed > 0.4 && !dog.air) world.ground.stamp(dog.x, dog.z, 60 * dt * 6);
    if (mate && mate.speed > 0.4 && !mate.air) world.ground.stamp(mate.x, mate.z, 60 * dt * 6);
    for (const s of flock.sheep) if (s.speed > 0.3) world.ground.stamp(s.x, s.z, 60 * dt * 3.4);

    for (const e of flock.events.splice(0)) {
      if (!playing) continue;
      if (e.type === 'join') { if (this.time - (this.lastJoin || 0) > 1.2) { this.lastJoin = this.time; this.audio.chime(3); this.audio.baa(e.sheep, 0.9); } }
      if (e.type === 'home') { if (this.time - (this.lastHome || 0) > 0.22) { this.lastHome = this.time; this.audio.chime(this.homeSteps++); if (Math.random() < 0.3) this.audio.baa(e.sheep, 0.8); } }
    }

    // the weather follows the flock home
    const far = flock.sheep.reduce((a, s) => a + (s.home ? 0 : Math.min(this.start, Number.isFinite(land.goalDist(s.x, s.z)) ? land.goalDist(s.x, s.z) : this.start)), 0) / flock.sheep.length;
    this.progress = Math.max(this.progress, clamp(1 - far / this.start));
    const wish = playing || this.state === 'done' ? clamp(this.progress * 1.25 + Math.min(0.22, this.played / 900)) : 0.8;
    this.mood = this.state === 'title' ? 0.8 : lerp(this.mood, wish, damp(0.12, dt));
    world.setMood(this.mood);

    rig.update(dt, { dog, flock, land, title: this.state === 'title', done: this.state === 'done', calm: playing && dog.idle > 11 ? smooth(11, 20, dog.idle) : 0 });
    if (this.touring) {
      const g = land.goal, q = rig.tour && (rig.k || 0) < 0.6 && rig.project(g.x, land.ground(g.x, g.z), g.z);
      this.ui.pinAt(q && q.z < 1 ? q : null);
      if (!rig.tour) this.#touring();
    }
    G.uHero.value.set(dog.x, rig.tour ? -999 : dog.y + 0.6, dog.z);
    world.update(dt);
    this.pip.update(dt, land);
    this.bailey?.update(dt, land);
    const near = [34, 40, 44][this.quality];
    this.herd.update(rig.cam, 0, near);
    this.herdFar.update(rig.cam, near);
    this.life.update(dt, dog, flock, this.finished);
    this.#drawRing(dt);
    this.#drawTrail(dt);

    const w = G.uWindT.value, F = rig.focus;
    const gust = smooth(0.32, 0.78, noise2(F.x * 0.04 - w * 0.09, F.z * 0.04 - w * 0.06) * 0.7 + noise2(w * 0.3, 7) * 0.3);
    this.audio.update(dt, { focus: F, yaw: rig.realYaw, flock, dog, gust, mood: world.sky.now, life: this.life, playing });

    if (playing) {
      this.#hud(dt);
      this.#hints(dt);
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
    this.ui.frame(dt, { home: flock.home, total: flock.sheep.length, strays: list, goal: { b: this.#bearing(gx, gz), d: Math.hypot(gx - dog.x, gz - dog.z) } });
  }

  /** Help appears only when somebody seems to need it, and only once. */
  #hints(dt) {
    const swipes = store.control === 'swipe', h = store.hints, { dog, flock, land } = this, m = flock.main;
    this.hintT += dt;
    let key = null;
    const near = Math.hypot(m.x - dog.x, m.z - dog.z) - m.r, t = this.played;
    // run off without them, and not yet used to the compass
    const alone = Math.min(...flock.groups.map((g) => Math.hypot(g.x - dog.x, g.z - dog.z) - g.r));
    if (alone < 14) this.met = true;
    this.awayT = this.met && alone > 32 && alone < Infinity && (h.lost || 0) < 3 && !this.finished ? (this.awayT || 0) + dt : 0;
    if (!this.finished && t > (swipes && !h.swipe ? 1 : 6)) {
      if (this.mate && !h.mate && (h.swipe || !swipes)) { key = 'mate'; if (t > 17) this.once('mate'); }
      else if (swipes ? !h.swipe : !h.move || (t < 9 && !h.push)) key = MOVE[store.control];
      else if (swipes && !h.arc && this.hintT > 3) { key = 'arc'; if (this.hintT > 11) { this.once('arc'); this.hintT = 0; } }
      else if (!h.push) { key = 'push'; if (m.n && near < 6 && flock.sheep.filter((s) => s.stress > 0.2).length > 3) { this.pushT = (this.pushT || 0) + dt; if (this.pushT > 5) { this.once('push'); this.hintT = 0; } } }
      else if (!swipes && !h.speed) { key = this.hintT > 4 ? 'speed' : null; if (this.hintT > 11) { this.once('speed'); this.hintT = 0; } }
      else if (!h.rest) { key = this.hintT > 9 ? 'rest' : null; if (this.hintT > 18 || (key && dog.pose === 'lie')) { this.once('rest'); this.hintT = 0; } }
      else if (!h.pen && m.n > 3 && land.goalDist(m.x, m.z) < 34) { key = 'pen'; this.penT = (this.penT || 0) + dt; if (this.penT > 7) this.once('pen'); }
      else if (!h.stray && flock.home > 0 && flock.strays.some((s) => Math.hypot(s.x - dog.x, s.z - dog.z) > 26) && m.n < 5) { key = 'stray'; this.strayT = (this.strayT || 0) + dt; if (this.strayT > 9) this.once('stray'); }
      else if (!h.bark && t > 80 && this.hintT > 20) { key = 'bark'; if (this.hintT > 28) { this.once('bark'); this.hintT = 0; } }
      else if (!h.zoom && t > 120 && this.hintT > 25 && matchMedia('(pointer: coarse)').matches) { key = 'zoom'; if (this.hintT > 33) this.once('zoom'); }
    }
    if (this.awayT > 2.5) { key = 'lost'; this.wasLost = true; } else if (this.wasLost) { this.wasLost = false; store.hints.lost = (h.lost || 0) + 1; save(); }
    this.ui.hint(key);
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
    this.herdFar.mesh.visible = false;
    this.renderer.shadowMap.needsUpdate = true;
    const r = this.renderer, W = 480, H = 320, cam = (this.photoCam ||= new THREE.PerspectiveCamera(30, W / H, 0.2, 2300));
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
    const keep = G.uFocus.value.clone(), pr = r.getPixelRatio(), k = Math.min(1, (innerWidth * pr) / W, (innerHeight * pr) / H);
    G.uFocus.value.set(a ? a.x : best.x, 0, a ? a.z : best.z, dist);
    if (a && dist < 20) this.world.sky.follow(a.x, a.y, a.z, 24);
    const hero = G.uHero.value.y; G.uHero.value.y = -999;
    this.ring.visible = this.trail.visible = false;
    const fog = G.uFog.value.clone(); // a clearer view for the picture
    if (a && dist < 20) { G.uFog.value.x *= 0.5; G.uFog.value.z *= 0.2; }
    r.setViewport(0, 0, (W * k) / pr, (H * k) / pr);
    r.setScissor(0, 0, (W * k) / pr, (H * k) / pr);
    r.setScissorTest(true);
    r.render(this.world.scene, cam);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').drawImage(this.canvas, 0, this.canvas.height - H * k, W * k, H * k, 0, 0, W, H);
    r.setScissorTest(false);
    r.setViewport(0, 0, innerWidth, innerHeight);
    G.uFocus.value.copy(keep);
    G.uHero.value.y = hero;
    G.uFog.value.copy(fog);
    const src = c.toDataURL('image/jpeg', 0.82);
    store.photos[kind] = { src, at: this.world.level.id };
    save();
    this.ui.photo(kind, src);
    this.shotCool = 12;
  }

  #finish(level) {
    this.finished = true;
    // Pip sits down by the gate, or in front of the flock where there is none
    const g = this.land.goal, S = this.flock.sheep, mid = (k) => S.reduce((q, s) => q + s[k], 0) / S.length;
    const [mx, mz, off] = g.type === 'pen' ? [...g.gateMid, 3.2] : [mid('x'), Math.max(...S.map((s) => s.z)), 5], [ox, oz] = g.out || [0, 1];
    this.dog.go(mx + ox * off, mz + oz * off, false);
    if (this.mate) this.mate.go(mx + ox * off + 2.2, mz + oz * off + 0.6, false);
    if (this.mate) this.mate.gaze = { ...this.dog, up: 0.3 };
    store.done[level.id] = (store.done[level.id] || 0) + 1;
    save();
    this.world.buildings.closeGate();
    this.ui.hint(null);
    this.audio.finale();
    setTimeout(() => this.audio.shepherd('done'), 500);
    const i = LEVELS.indexOf(level), next = LEVELS[i + 1]?.id;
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
    this.renderer.render(this.world.scene, this.rig.cam);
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
