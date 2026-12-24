// Touch, mouse and keyboard. One finger leads Pip like a trackpad leads a pointer:
// wherever it moves on the screen, he moves the same way at the same moment. Two fingers zoom and turn.
// Two other ways to steer stay in the settings: pointing at a spot, and a thumbstick.
import { clamp } from './core.js';
import { store } from './ui/store.js';

export class Input {
  constructor(canvas, handlers) {
    this.on = handlers;
    this.p = new Map();
    this.keys = new Set();
    this.point = null;   // current leading finger in normalised device coordinates
    this.stick = null;
    this.hand = null;    // finger leading the dog: its place, and the travel not yet handed on
    const ndc = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) { this.turning = [e.clientX, e.clientY]; return; }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      this.p.set(e.pointerId, [e.clientX, e.clientY]);
      this.on.any();
      if (this.p.size === 1) {
        this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
        if (store.control === 'direct') this.hand = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        else if (store.control === 'stick' && e.pointerType !== 'mouse') this.stick = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        else this.point = ndc(e);
      } else {
        this.point = this.stick = this.hand = null;
        this.on.release(true);
        this.pinch = this.#pinch();
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.turning) { this.on.turn((e.clientX - this.turning[0]) * -0.005); this.turning = [e.clientX, e.clientY]; return; }
      if (!this.p.has(e.pointerId)) return;
      this.p.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.p.size >= 2 && this.pinch) {
        const q = this.#pinch();
        let da = q.a - this.pinch.a;
        if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
        this.on.zoom(this.pinch.d / Math.max(20, q.d));
        this.on.turn(da + (q.x - this.pinch.x) * -0.0028);
        this.pinch = q;
      } else if (this.hand) {
        const h = this.hand;
        h.dx += e.clientX - h.x; h.dy += e.clientY - h.y; h.x = e.clientX; h.y = e.clientY;
      } else if (this.stick) {
        const R = innerHeight * 0.13, dx = (e.clientX - this.stick.x) / R, dy = (e.clientY - this.stick.y) / R, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l) / l;
        this.stick.dx = dx * k; this.stick.dy = dy * k;
      } else if (this.point) this.point = ndc(e);
    });
    const up = (e) => {
      this.turning = null;
      if (!this.p.delete(e.pointerId)) return;
      if (this.p.size < 2) this.pinch = null;
      if (this.p.size) return;
      const tap = this.down && performance.now() - this.down.t < 260 && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 14;
      if (tap && (this.point || this.stick || this.hand)) this.on.tap(...ndc(e));
      const led = this.point || this.stick || this.hand;
      this.point = this.stick = this.hand = null;
      if (led) this.on.release(false);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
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
    addEventListener('blur', () => { this.keys.clear(); this.p.clear(); this.point = this.stick = this.hand = null; this.on.release(true); });
  }

  #pinch() {
    const [a, b] = [...this.p.values()];
    return { d: Math.hypot(b[0] - a[0], b[1] - a[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2 };
  }

  /** Finger travel in pixels since the last call, and which way it is pushing against the rim of the screen. */
  travel() {
    const h = this.hand, out = [h.dx, h.dy], rim = 0.06 * innerHeight;
    if (h.dx || h.dy) h.last = out;
    h.dx = h.dy = 0;
    const [x, y] = h.last || out, side = (at, size, d) => (at < rim && d < 0) || (at > size - rim && d > 0);
    return { dx: out[0], dy: out[1], rim: Math.abs(x) > Math.abs(y) ? side(h.x, innerWidth, x) : side(h.y, innerHeight, y) };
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
