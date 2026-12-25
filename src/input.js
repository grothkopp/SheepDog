// Touch, mouse and keyboard. One finger gives Pip a push, anywhere on the screen:
// he sets off that way at once and runs it out. Two fingers zoom and turn the view.
// Two other ways to steer stay in the settings: pointing at a spot, and a thumbstick.
import { clamp } from './core.js';
import { store } from './ui/store.js';

const REST = 450;  // ms without movement after which a finger no longer counts as part of a new gesture
const WAKE = 16;   // px it has to move to count again

export class Input {
  constructor(canvas, handlers) {
    this.on = handlers;
    this.p = new Map();  // fingers on the canvas: x, y, when they last moved, and whether they only rest there
    this.keys = new Set();
    this.point = null;   // current leading finger in normalised device coordinates
    this.stick = null;
    this.hand = null;    // finger pushing the dog: where it was and when
    this.flung = null;   // the same after lifting, until its last movement has been handed on
    const ndc = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) { this.turning = [e.clientX, e.clientY]; return; }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      const now = performance.now();
      // A phone can swallow the lifting of a finger (notifications, system gestures). The first finger of a new
      // touch is "primary", so whatever is still listed then is gone. A finger lying still, such as a thumb
      // holding the phone, does not turn a push into a pinch either.
      if (e.pointerType === 'touch' && e.isPrimary) this.p.clear();
      for (const f of this.p.values()) if (now - f.t > REST) { f.rest = true; f.rx = f.x; f.ry = f.y; }
      this.p.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now, rest: false });
      this.on.any();
      if (this.#active().length === 1) {
        this.#lead(e, ndc);
      } else {
        if (this.hand && now - this.down.t < 250) this.on.still(); // it was the start of a pinch
        this.#startPinch();
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.turning) { this.on.turn((e.clientX - this.turning[0]) * -0.005); this.turning = [e.clientX, e.clientY]; return; }
      const f = this.p.get(e.pointerId);
      if (!f) return;
      if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > 0.5) f.t = performance.now();
      f.x = e.clientX; f.y = e.clientY;
      if (f.rest) {
        if (Math.hypot(f.x - f.rx, f.y - f.ry) < WAKE) return;
        f.rest = false;
        if (this.#active().length >= 2) this.#startPinch(); else this.#lead(e, ndc);
        return;
      }
      if (this.pinch) {
        const q = this.#pinch();
        let da = q.a - this.pinch.a;
        if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
        this.on.zoom(this.pinch.d / Math.max(20, q.d));
        this.on.turn(da + (q.x - this.pinch.x) * -0.0028);
        this.pinch = q;
      } else if (this.hand) {
        const h = this.hand;
        const p = h.at.at(-1);
        h.len += Math.hypot(e.clientX - p[0], e.clientY - p[1]);
        h.at.push([e.clientX, e.clientY, e.timeStamp]);
        if (h.at.length > 40) h.at.shift();
        h.news = true;
      } else if (this.stick) {
        const R = innerHeight * 0.13, dx = (e.clientX - this.stick.x) / R, dy = (e.clientY - this.stick.y) / R, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l) / l;
        this.stick.dx = dx * k; this.stick.dy = dy * k;
      } else if (this.point) this.point = ndc(e);
    });
    const up = (e) => {
      this.turning = null;
      const f = this.p.get(e.pointerId);
      if (!f) return;
      this.p.delete(e.pointerId);
      if (f.rest) return;
      const left = this.#active().length;
      if (this.pinch) this.pinch = left < 2 ? null : this.#pinch();
      if (left) return;
      const tap = this.down && performance.now() - this.down.t < 260 && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 14 && !(this.hand?.len > 8);
      if (tap && (this.point || this.stick || this.hand)) this.on.tap(...ndc(e));
      const led = this.point || this.stick || this.hand;
      if (this.hand?.news) this.flung = this.hand; // a quick flick can be over before the next frame
      this.point = this.stick = this.hand = null;
      if (led) this.on.release(false);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('lostpointercapture', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.on.any(); this.on.zoom(Math.exp(clamp(e.deltaY, -60, 60) * 0.0022)); }, { passive: false });
    for (const g of ['gesturestart', 'touchmove']) document.addEventListener(g, (e) => { if (!e.target.closest?.('.album')) e.preventDefault(); }, { passive: false });
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      this.on.any();
      if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) this.on.bark(); }
      if (e.code === 'Escape' || e.code === 'KeyP') this.on.pause();
      if (e.code === 'KeyQ') this.on.turn(0.25);
      if (e.code === 'KeyE') this.on.turn(-0.25);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    const reset = () => { this.keys.clear(); this.p.clear(); this.turning = this.point = this.stick = this.hand = this.pinch = null; this.on.release(true); };
    addEventListener('blur', reset);
    addEventListener('pagehide', reset);
    document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  }

  #active() { return [...this.p.values()].filter((f) => !f.rest); }

  /** This finger steers from here on. */
  #lead(e, ndc) {
    this.point = this.stick = this.hand = this.pinch = null;
    this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (store.control === 'direct') this.hand = { at: [[e.clientX, e.clientY, e.timeStamp]], len: 0, u: 0, news: false };
    else if (store.control === 'stick' && e.pointerType !== 'mouse') this.stick = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    else this.point = ndc(e);
  }

  #startPinch() {
    this.point = this.stick = this.hand = null;
    this.on.release(true);
    this.pinch = this.#pinch();
  }

  #pinch() {
    const [a, b] = this.#active();
    return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2 };
  }

  /**
   * What the finger has done since the last call: direction on the screen, strength in screen heights per
   * second and length of the stroke. The direction is read over a good stretch of the way, further back the
   * slower the finger is, so a trembling hand still points one way.
   */
  stroke() {
    const h = this.hand || this.flung;
    this.flung = null;
    if (!h?.news) return null;
    h.news = false;
    const [x, y, t] = h.at.at(-1);
    const from = (ms, px) => { let a = h.at[0]; for (const q of h.at) { if (t - q[2] < ms && Math.hypot(x - q[0], y - q[1]) < px) break; a = q; } return a; };
    const a = from(320, 48), b = from(100, 1e4), dx = x - a[0], dy = y - a[1], l = Math.hypot(dx, dy);
    if (h.len < 6 || l < 5) return null;
    const v = Math.hypot(x - b[0], y - b[1]) / clamp(t - b[2], 16, 110) * 1000 / innerHeight;
    h.u = Math.max(v, h.u * Math.exp(-(t - (h.t ?? t)) / 300)); // the finger slows before it lifts, the push does not
    h.t = t;
    const first = !h.on;
    h.on = true;
    return { dx: dx / l, dy: dy / l, u: h.u, len: h.len, first, young: t - h.at[0][2] < 160 };
  }

  /** Screen-space direction from stick or keys, or null. */
  dir() {
    if (this.stick) { const { dx, dy } = this.stick; return Math.hypot(dx, dy) > 0.14 ? { x: dx, y: dy } : null; }
    const k = (...c) => c.some((q) => this.keys.has(q));
    const x = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0), y = (k('ArrowDown', 'KeyS') ? 1 : 0) - (k('ArrowUp', 'KeyW') ? 1 : 0);
    if (!x && !y) return null;
    const l = Math.hypot(x, y) * (k('ShiftLeft', 'ShiftRight') ? 3 : 1);
    return { x: x / l, y: y / l };
  }
}
