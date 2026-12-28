// A calm follow camera: keeps dog and flock in frame, looks a little ahead, never jerks.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth } from './core.js';
import { G } from './gfx/globals.js';

export class Rig {
  constructor(aspect) {
    this.cam = new THREE.PerspectiveCamera(36, aspect, 0.5, 2300);
    this.focus = new THREE.Vector3();
    this.yaw = 0; this.yawWish = 0;
    this.dist = 34; this.zoom = 1;
    this.pitch = 0.5; this.pitchWish = null;
    this.glance = null; // {x, z, t}: a short look over to a stray
    this.drift = 0;
    this.shift = 0;
    this.ray = new THREE.Raycaster();
    this.v = new THREE.Vector3();
  }

  /** Opening of a level: rest on the goal, then fly over the land to the dog. */
  show(goal, gap) {
    this.k = 0;
    this.tour = { ...goal, t: 0, hold: 3.1, fly: clamp(2.4 + gap / 42, 3.2, 6.5) };
  }
  /** Somebody cannot wait. */
  hurry() {
    const o = this.tour;
    if (!o || o.fast) return;
    o.fast = true;
    const k = clamp((o.t - o.hold) / o.fly);
    o.fly = Math.min(o.fly, 1.5); o.hold = 0; o.t = k * o.fly;
  }

  #fly(dt, land) {
    const o = this.tour, cam = this.cam, yaw = this.yaw;
    o.t += dt;
    if (o.t >= o.hold + o.fly) { this.tour = null; return; }
    const k = smooth(0, 1, clamp((o.t - o.hold) / o.fly)), D = o.size * (1.12 - 0.12 * smooth(0, o.hold || 1, o.t)), y = land.ground(o.x, o.z), p = 0.46;
    const from = this.a ||= new THREE.Vector3(), look = this.b ||= new THREE.Vector3();
    from.set(o.x + Math.sin(yaw) * Math.cos(p) * D, y + Math.sin(p) * D, o.z + Math.cos(yaw) * Math.cos(p) * D);
    from.y = Math.max(from.y, land.ground(from.x, from.z) + 5);
    look.set(o.x + Math.sin(yaw) * D * 0.09, y + 1, o.z + Math.cos(yaw) * D * 0.09); // a little high in the picture, the name stands below
    const span = from.distanceTo(cam.position);
    cam.position.lerpVectors(from, cam.position, k);
    cam.position.y += Math.sin(k * Math.PI) * Math.min(26, span * 0.13);
    cam.position.y = Math.max(cam.position.y, land.ground(cam.position.x, cam.position.z) + 5);
    look.lerp(this.v, k);
    cam.lookAt(look);
    const f = G.uFocus.value, d = lerp(D, f.w, k);
    f.set(lerp(o.x, f.x, k), look.y, lerp(o.z, f.z, k), d);
    this.k = k;
  }

  /** Over to the other dog, who may be far away: sets off gently instead of with a jerk. */
  fetch() { this.soft = 0; }

  snap(x, y, z) { this.focus.set(x, y, z); this.first = true; }

  update(dt, { dog, flock, land, calm = 0, led = false, title = false, done = false }) {
    let x = dog.x, z = dog.z, spread = 0;
    const m = flock.main, d = Math.hypot(m.x - x, m.z - z);
    if (m.n && !done) {
      const w = 0.42 * smooth(46, 22, d);
      x = lerp(x, m.x, w); z = lerp(z, m.z, w);
      spread = Math.min(d, 34) * smooth(48, 30, d) + Math.min(m.r, 15) * 0.7;
    }
    let apart = 0; // a big pen: far enough back for the dog at its gate to stay in the picture
    if (done) { const c = flock.sheep, n = c.length, mx = c.reduce((a, s) => a + s.x, 0) / n, mz = c.reduce((a, s) => a + s.z, 0) / n; apart = clamp(Math.hypot(mx - dog.x, mz - dog.z) - 9, 0, 12); x = lerp(dog.x, mx, 0.56 - apart * 0.03); z = lerp(dog.z, mz, 0.56 - apart * 0.03); }
    // looking ahead would pull the picture along under the finger, so led by hand he is seen to move first
    this.ahead = lerp(this.ahead ?? 0.35, led ? 0 : 0.35, damp(led ? 12 : 1.5, dt));
    x += dog.vx * this.ahead; z += dog.vz * this.ahead;
    if (this.glance) {
      const g = this.glance;
      g.t += dt;
      const k = smooth(0, 0.9, g.t) * smooth(3.6, 2.7, g.t);
      x = lerp(x, g.s.x, k); z = lerp(z, g.s.z, k);
      if (g.t > 3.6) this.glance = null;
    }
    this.soft = Math.min(1, (this.soft ?? 1) + dt * 0.8);
    const f = this.first ? 1 : damp((this.glance ? 3.2 : 1.1 + this.ahead * 2.3) * smooth(0, 1, this.soft), dt);
    this.focus.x += (x - this.focus.x) * f;
    this.focus.z += (z - this.focus.z) * f;
    this.focus.y += (land.ground(this.focus.x, this.focus.z) - this.focus.y) * (this.first ? 1 : damp(1.4, dt));
    const want = (title ? 25 : done ? 27 + apart * 1.2 : clamp(24 + spread * 0.5, 24, 45)) * this.zoom * (this.near ?? 1);
    // step back a little when dog or bunch come near the edge of the picture
    let over = 0;
    if (!this.first && !title && !done && !this.glance) {
      const see = (px, pz, e) => { const v = this.project(px, land.ground(px, pz) + 0.4, pz); over = Math.max(over, Math.abs(v.x) / (0.84 * e), -v.y / (0.74 * e), v.y / (0.8 * e)); };
      see(dog.x + dog.vx * 0.5, dog.z + dog.vz * 0.5, 1);
      if (m.n && d < 40) see(m.x, m.z, lerp(1, 1.4, smooth(28, 40, d)));
    }
    this.fit = lerp(this.fit || 1, clamp((this.fit || 1) * (over > 1 ? Math.min(over, 1.5) : over > 0.86 ? 1 : 0.8), 1, 1.45), damp(over > 1 ? 2.2 : 0.35, dt));
    this.dist += (want * this.fit - this.dist) * (this.first ? 1 : damp(over > 1 ? 2 : 0.9, dt));
    this.drift = lerp(this.drift, title ? 1 : done ? 0.8 : calm, damp(0.5, dt));
    this.t = (this.t || 0) + dt;
    if (this.first) { this.drift = title ? 1 : 0; this.pitch = title ? 0.27 : 0.5; this.fit = 1; }
    this.yaw += (this.yawWish - this.yaw) * damp(6, dt);
    const yaw = this.yaw + Math.sin(this.t * 0.07) * 0.24 * this.drift;
    const base = 0.50 + (this.zoom - 1) * 0.16;
    this.pitch = lerp(this.pitch, lerp(base, title ? 0.27 : 0.33, this.drift), damp(0.7, dt));
    this.first = false;

    const c = Math.cos(this.pitch), D = this.dist, F = this.focus, cam = this.cam;
    cam.position.set(F.x + Math.sin(yaw) * c * D, F.y + Math.sin(this.pitch) * D, F.z + Math.cos(yaw) * c * D);
    // stay above hills and roofs
    const g = land.ground(cam.position.x, cam.position.z) + 4.5;
    this.lift = lerp(this.lift || 0, Math.max(0, g - cam.position.y), damp(2.5, dt));
    cam.position.y += this.lift;
    this.end = lerp(this.end || 0, done ? 1 : 0, damp(0.5, dt));
    const ahead = D * lerp(lerp(0.25, 0.55, this.drift), 0.03, this.end);
    this.v.set(F.x - Math.sin(yaw) * ahead, F.y + lerp(lerp(0.8, 2.6, this.drift), 1.2, this.end), F.z - Math.cos(yaw) * ahead);
    cam.lookAt(this.v);
    this.shift = lerp(this.shift, title ? 1 : 0, damp(1.5, dt));
    const W = 1000, H = W / cam.aspect;
    if (this.shift > 0.002) cam.setViewOffset(W, H, W * 0.15 * this.shift, 0, W, H); else if (cam.view?.enabled) cam.clearViewOffset();
    cam.updateMatrixWorld();
    this.realYaw = yaw;
    G.uFocus.value.set(F.x - Math.sin(yaw) * D * 0.14, F.y, F.z - Math.cos(yaw) * D * 0.14, D);
    if (this.tour) { this.#fly(dt, land); cam.updateMatrixWorld(); }
  }

  /** Turns finger travel on the screen into the way on the ground that looks the same beside the dog. */
  onGround(dx, dy, dog) {
    const c = this.cam.position, ex = dog.x - c.x, ey = dog.y - c.y, ez = dog.z - c.z, d = Math.hypot(ex, ey, ez);
    const k = (2 * d * Math.tan((this.cam.fov * Math.PI) / 360)) / innerHeight, up = Math.max(0.42, -ey / d), s = Math.sin(this.realYaw || 0), q = Math.cos(this.realYaw || 0);
    const x = dx * k, y = (dy * k) / up;
    return [x * q + y * s, -x * s + y * q];
  }

  /** Where on the ground does this screen point lie? */
  pick(nx, ny, land, out) {
    this.ray.setFromCamera({ x: nx, y: ny }, this.cam);
    const { origin: o, direction: d } = this.ray.ray;
    let t = 4, step = 1.5;
    for (let i = 0; i < 160; i++) {
      const x = o.x + d.x * t, z = o.z + d.z * t, h = o.y + d.y * t - Math.max(land.ground(x, z), land.water(x, z));
      if (h < 0) { if (step < 0.1) break; t -= step; step *= 0.4; continue; }
      t += Math.max(step, 0.05);
      if (t > 150) break;
    }
    t = Math.min(t, 150);
    out.x = o.x + d.x * t; out.z = o.z + d.z * t;
    return out;
  }

  project(x, y, z) {
    this.v.set(x, y, z).project(this.cam);
    return this.v;
  }
}
