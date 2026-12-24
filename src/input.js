// Touch, mouse and keyboard. One finger swipes the way Pip shall run, two fingers zoom and turn the view.
// Two older ways to steer stay in the settings: pointing at a spot, and a thumbstick.
import { clamp } from './core.js';
import { store } from './ui/store.js';

export class Input {
  constructor(canvas, handlers) {
    this.on = handlers;
    this.p = new Map();
    this.keys = new Set();
    this.point = null;   // current leading finger in normalised device coordinates
    this.stick = null;
    this.stroke = null;  // the swipe being drawn
    const ndc = (e) => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) { this.turning = [e.clientX, e.clientY]; return; }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      this.p.set(e.pointerId, [e.clientX, e.clientY]);
      this.on.any();
      if (this.p.size === 1) {
        this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
        if (store.control === 'swipe') this.#begin(e);
        else if (store.control === 'stick' && e.pointerType !== 'mouse') this.stick = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        else this.point = ndc(e);
      } else {
        if (this.stroke) this.on.swipeCancel(performance.now() - this.down.t < 250);
        this.point = this.stick = this.stroke = null;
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
      } else if (this.stroke) this.#draw(e);
      else if (this.stick) {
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
      if (this.stroke?.on) { if (e.type === 'pointerup') this.#end(e); }
      else if (tap && (this.point || this.stick || this.stroke)) this.on.tap(...ndc(e));
      const led = this.point || this.stick || this.stroke;
      this.point = this.stick = this.stroke = null;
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
    addEventListener('blur', () => { this.keys.clear(); this.p.clear(); this.point = this.stick = this.stroke = null; this.on.release(true); });
  }

  // ---- swiping: every bit of finger travel is handed on as a bit of way, with its pace -------

  #begin(e) { this.stroke = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, t0: e.timeStamp, len: 0, v: 0, on: false, trace: [] }; }

  #draw(e) {
    const s = this.stroke, dx = e.clientX - s.x, dy = e.clientY - s.y, l = Math.hypot(dx, dy);
    if (l < (s.on ? 5 : 9)) return;
    const dt = Math.max(4, e.timeStamp - s.t) / 1000, v = l / dt / innerHeight; // pace in screen heights per second
    s.v = s.on ? s.v + (v - s.v) * clamp(dt / 0.07, 0.15, 0.7) : v;
    if (!s.on) { s.on = true; this.on.swipeStart(); }
    s.len += l;
    s.x = e.clientX; s.y = e.clientY; s.t = e.timeStamp;
    s.trace.push([s.x, s.y, s.t]);
    if (s.trace.length > 12) s.trace.shift();
    this.on.swipe(dx, dy, s.v, e.timeStamp - s.t0 < 300);
  }

  /** Lifting the finger in full swing lets Pip run on a little, unless it was a curve. */
  #end(e) {
    const s = this.stroke;
    if (e.timeStamp - s.t > 90) return;
    const a = s.trace.find((q) => e.timeStamp - q[2] < 110) || s.trace[0], dx = s.x - a[0], dy = s.y - a[1], l = Math.hypot(dx, dy);
    const [ux, uy] = l > 4 ? [dx / l, dy / l] : [(s.x - s.x0) / s.len, (s.y - s.y0) / s.len];
    this.on.swipeEnd(ux, uy, s.v, Math.hypot(s.x - s.x0, s.y - s.y0) / s.len);
  }

  #pinch() {
    const [a, b] = [...this.p.values()];
    return { d: Math.hypot(b[0] - a[0], b[1] - a[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2 };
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
