// Birds: gulls that soar, crows and waders that peck, start up and land again,
// and a starling murmuration that lives entirely on the GPU.
import * as THREE from 'three';
import { G, patch, shared, FOG_VERTEX_PARS, FOG_FRAGMENT_PARS } from '../gfx/globals.js';
import { Builder, rgb } from '../gfx/geo.js';
import { makeRng, TAU, lerp, damp, angleDelta, clamp } from '../core.js';

function birdGeometry({ body, wing, tip, beak, len = 0.42, span = 0.62, chord = 0.17, leg = '#3a3530' }) {
  const b = new Builder({ aWing: 1 }), B = rgb(body), W = rgb(wing), T = rgb(tip);
  b.tube([[-len * 0.62, 0.0, 0, 0.012], [-len * 0.3, 0, 0, 0.045], [len * 0.1, 0, 0, 0.07], [len * 0.42, 0.02, 0, 0.05], [len * 0.55, 0.03, 0, 0.04], [len * 0.64, 0.03, 0, 0.012]], 7, B);
  b.tube([[len * 0.62, 0.03, 0, 0.013], [len * 0.82, 0.015, 0, 0.004]], 4, rgb(beak));
  b.face([-len * 0.5, 0.01, -0.02], [-len * 0.95, 0.01, -0.07], [-len * 0.95, 0.01, 0.07], [-len * 0.5, 0.01, 0.02], B);
  for (const s of [-1, 1]) {
    const pt = (x, z, w, c) => b.vert([x, 0.03, z * s], [0, 1, 0], c, { aWing: [w * s] });
    const a = pt(len * 0.28, 0.04, 0.05, W), c = pt(-chord * 0.6, 0.04, 0.05, W), d = pt(len * 0.32, span * 0.45, 0.5, W), e = pt(-chord * 0.55, span * 0.45, 0.5, W), f = pt(-chord * 0.35, span, 1, T), g = pt(len * 0.05, span * 0.9, 0.92, T);
    b.quad(a, c, e, d); b.quad(d, e, f, g);
  }
  // legs, only out while standing (aWing 3 marks them)
  for (const s of [-1, 1]) {
    const c = rgb(leg), v = (x, y, z) => b.vert([x, y, z], [0, 0.4, s], c, { aWing: [3] });
    b.quad(v(-0.008, 0, s * 0.032), v(0.008, 0, s * 0.032), v(0.008, -len * 0.48, s * 0.036), v(-0.008, -len * 0.48, s * 0.036));
    b.quad(v(-0.015, -len * 0.48, s * 0.02), v(0.05, -len * 0.48, s * 0.02), v(0.05, -len * 0.48, s * 0.055), v(-0.015, -len * 0.48, s * 0.055));
  }
  return b.build();
}

// iAct: phase and depth of the wing beat, bank (above zero the right wing is down), folded
const RIG = /* glsl */ `attribute float aWing; attribute vec4 iPos; attribute vec4 iAct; attribute float iSize;`;
const BEGIN = /* glsl */ `
  { vec3 p = position; float leg = step(2.0, aWing), w = abs(aWing)*(1.0 - leg), sd = sign(aWing); float fold = iAct.w;
    float a = sin(iAct.x - w*0.9)*iAct.y;
    p.y += w*w*0.10 + a*w*0.42;
    p.z = mix(p.z*(1.0 - abs(a)*0.12*w), sd*(0.075 - 0.03*w)*step(0.01, w), fold); p.x = mix(p.x, p.x - w*0.22, fold); p.y = mix(p.y, 0.045 - w*0.03, fold*step(0.01, w));
    if (leg > 0.5) p *= fold; else {
      p.yz *= 1.0 + 0.35*fold*(1.0 - step(0.01, w));
      float tilt = fold*(0.55 - 1.15*smoothstep(0.55, 0.95, sin(uTime*1.4 + iPos.w*0.7 + iSize*40.0))), ct = cos(tilt), st = sin(tilt);
      p.xy = mat2(ct, st, -st, ct)*p.xy;
    }
    p.y += fold*0.11;
    float cb = cos(iAct.z), sb = sin(iAct.z); p.yz = mat2(cb, sb, -sb, cb)*p.yz;
    p *= iSize; float ca = cos(iPos.w), sa = sin(iPos.w); p.xz = mat2(ca, sa, -sa, ca)*p.xz;
    transformed = p + iPos.xyz; }`;

let mat;

export class Birds {
  constructor(look, agents) {
    this.agents = agents;
    const base = birdGeometry(look), g = new THREE.InstancedBufferGeometry(), n = agents.length;
    g.index = base.index;
    for (const k of ['position', 'normal', 'color', 'aWing']) g.setAttribute(k, base.attributes[k]);
    const dyn = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.pos = dyn('iPos', 4); this.act = dyn('iAct', 4);
    const size = dyn('iSize', 1);
    agents.forEach((a, i) => size.setX(i, a.size));
    g.instanceCount = n;
    mat ||= patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'bird', { vPars: RIG, vBegin: BEGIN });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }
  sync() {
    this.agents.forEach((a, i) => {
      this.pos.setXYZW(i, a.x, a.y, a.z, a.heading);
      this.act.setXYZW(i, a.phase, a.flap, a.bank, a.fold);
    });
    this.pos.needsUpdate = this.act.needsUpdate = true;
  }
}

export const LOOKS = {
  gull: { body: '#f6f5f0', wing: '#c3cad0', tip: '#3b3f45', beak: '#e8b030', len: 0.5, span: 0.85, chord: 0.17 },
  crow: { body: '#17181c', wing: '#1d1f25', tip: '#101116', beak: '#22242a', len: 0.46, span: 0.6, chord: 0.24 },
  swallow: { body: '#1a2440', wing: '#1f2b4a', tip: '#141a2c', beak: '#22242a', len: 0.34, span: 0.5, chord: 0.1 },
  wader: { body: '#ece7dc', wing: '#a39a8a', tip: '#5a534a', beak: '#26241f', leg: '#26241f', len: 0.34, span: 0.42, chord: 0.13 },
};

/**
 * Gulls ride the updraught along the cliffs: an even, unhurried pace whatever the circle, slower against the wind,
 * long glides and now and then a few deep wing beats.
 */
export function soar(n, spots, seed) {
  const r = makeRng(seed);
  return Array.from({ length: n }, () => {
    const s = r.pick(spots);
    return { cx: s[0] + r.range(-14, 14), cz: s[1] + r.range(-14, 14), h: s[2] + r.range(-4, 9), R: r.range(12, 28), way: r.sign(), v: r.range(3, 4.4), a: r() * TAU, x: 0, y: 0, z: 0, heading: 0, phase: r() * 9, phase0: r() * 9, flap: 0, bank: 0, fold: 0, size: r.range(1.1, 1.4), t: r.range(0, 14), kind: 'soar', e: r.range(0.6, 1) };
  });
}
export function updateSoar(a, dt, time) {
  const s = Math.sin(a.a), c = Math.cos(a.a), R = a.R * (1 + 0.12 * Math.sin(time * 0.05 + a.phase0)), W = G.uWind.value;
  const against = -(Math.cos(a.heading) * W.x + Math.sin(a.heading) * W.y); // hangs in the wind, slips away with it
  a.pace = lerp(a.pace ?? a.v, a.v * (1 - 0.3 * against) * (a.t < 0 ? 1.12 : 1), damp(0.6, dt));
  a.a += (a.way * a.pace * dt) / Math.max(4, R * Math.hypot(s, c * a.e));
  const x = a.cx + c * R + Math.sin(time * 0.045 + a.phase0) * 9, z = a.cz + s * R * a.e, dx = x - a.x, dz = z - a.z;
  if (a.fresh !== false) { a.fresh = false; a.heading = Math.atan2(c * a.e * a.way, -s * a.way); } else if (dt > 0 && Math.hypot(dx, dz) > 1e-4) {
    const turn = angleDelta(a.heading, Math.atan2(dz, dx));
    a.heading += turn * damp(4, dt);
    a.bank = lerp(a.bank, clamp((turn * damp(4, dt) * 3) / dt, -0.6, 0.6) + Math.sin(time * 0.8 + a.phase0 * 3) * 0.07, damp(1.2, dt)); // leans into the bend, rocks a little
  }
  a.x = x; a.z = z;
  a.y = a.h + Math.sin(a.a * 2 + a.R) * 1.8 + Math.sin(time * 0.31 + a.phase0) * 0.5;
  a.t -= dt;
  if (a.t < -2.6) a.t = 6 + ((a.R * 7) % 9);
  a.flap = lerp(a.flap, a.t < 0 ? 0.75 : 0.03, damp(1.6, dt));
  a.phase += dt * 6;
}

/** Swallows: they skim the grass around the flock for the flies the sheep stir up. */
export class Swallows {
  constructor(n, land, seed) {
    const r = makeRng(seed);
    this.land = land;
    this.at = null;
    this.agents = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, heading: 0, phase: r() * 9, flap: 0, bank: 0, fold: 0, size: r.range(0.95, 1.15), s: r() * 100, w: r.range(0.24, 0.34) * r.sign(), R: r.range(9, 17) }));
  }
  update(dt, flock, time) {
    const m = flock.main, c = (this.at ||= { x: m.x, z: m.z });
    c.x += (m.x - c.x) * damp(0.35, dt); c.z += (m.z - c.z) * damp(0.35, dt);
    for (const a of this.agents) {
      const t = time * a.w + a.s, x = c.x + Math.sin(t) * a.R + Math.sin(t * 2.3 + a.s) * 5, z = c.z + Math.sin(t * 2 + a.s) * a.R * 0.6 + Math.cos(t * 0.7) * 6;
      const up = 0.5 + 0.5 * Math.sin(t * 1.3 + a.s * 2), y = Math.max(this.land.ground(x, z), this.land.water(x, z)) + 1.1 + up * up * 5;
      if (Math.hypot(x - a.x, z - a.z) > 4) { a.x = x; a.z = z; a.y = y; }
      const h = Math.atan2(z - a.z, x - a.x), turn = angleDelta(a.heading, h);
      a.bank = lerp(a.bank, clamp((turn / Math.max(dt, 0.001)) * 0.45, -1, 1), damp(5, dt));
      a.flap = lerp(a.flap, y > a.y + 0.004 ? 1 : 0.08, damp(4, dt)); // beats to climb, glides down
      a.heading = h; a.x = x; a.z = z;
      a.y = lerp(a.y, y, damp(6, dt));
      a.phase += dt * 15;
    }
  }
}

/** Ground birds: peck, walk, take off together when someone comes close. */
export class Peckers {
  constructor(n, spots, land, { seed = 1, size = 1.1, spread = 5, shore = false } = {}) {
    this.r = makeRng(seed);
    this.land = land;
    this.spots = spots;
    this.spot = 0;
    this.shore = shore;
    this.spread = spread;
    this.up = false;
    this.agents = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, heading: this.r() * TAU, phase: this.r() * 9, flap: 0, bank: 0, fold: 1, size: size * this.r.range(0.9, 1.1), t: this.r() * 3, air: 0, ox: 0, oz: 0, sp: 0 }));
    for (const a of this.agents) { this.#place(a); a.x = a.tx; a.z = a.tz; a.y = land.ground(a.x, a.z) + 0.1; }
    this.took = false;
  }
  #place(a) {
    const [x, z] = this.spots[this.spot];
    a.tx = x; a.tz = z;
    for (let k = 0; k < 12; k++) { // land on something dry
      const q = Math.sqrt(this.r()) * this.spread, w = this.r() * TAU, u = x + Math.cos(w) * q * (this.shore ? 2 : 1), v = z + Math.sin(w) * q * (this.shore ? 0.5 : 1);
      if (this.land.height(u, v) > this.land.water(u, v) + 0.03) { a.tx = u; a.tz = v; break; }
    }
  }
  update(dt, dog, flock) {
    const [sx, sz] = this.spots[this.spot], r = this.r;
    const scare = Math.hypot(dog.x - sx, dog.z - sz) < 11 || flock.sheep.some((s) => s.stress > 0.3 && Math.hypot(s.x - sx, s.z - sz) < 6);
    this.took = false;
    if (scare && !this.agents.some((a) => a.air > 0)) {
      this.spot = (this.spot + 1 + Math.floor(r() * (this.spots.length - 1))) % this.spots.length;
      for (const a of this.agents) { this.#place(a); a.air = 1; a.delay = r() * 0.6; a.fx = a.x; a.fz = a.z; a.fy = a.y; a.p = 0; a.dur = 5 + r() * 2 + Math.hypot(a.tx - a.x, a.tz - a.z) / 9; a.side = r.range(-9, 9); a.top = r.range(7, 12); }
      this.took = true;
    }
    for (const a of this.agents) {
      a.phase += dt * (a.air ? 10 : 4);
      if (a.air) {
        if ((a.delay -= dt) > 0) continue;
        a.p = Math.min(1, a.p + dt / a.dur);
        const p = a.p, e = p * p * (3 - 2 * p), nx = -(a.tz - a.fz), nz = a.tx - a.fx, l = Math.hypot(nx, nz) || 1, w = Math.sin(p * Math.PI);
        const x = lerp(a.fx, a.tx, e) + (nx / l) * a.side * w, z = lerp(a.fz, a.tz, e) + (nz / l) * a.side * w, h = Math.atan2(z - a.z, x - a.x);
        a.bank = clamp(angleDelta(a.heading, h) * 5, -0.7, 0.7);
        if (Math.hypot(x - a.x, z - a.z) > 0.001) a.heading = h;
        a.x = x; a.z = z;
        a.y = lerp(a.fy, this.land.ground(a.tx, a.tz) + 0.1, e) + a.top * Math.min(1, w * 1.5);
        a.fold = 0;
        a.flap = lerp(a.flap, p > 0.86 ? 0.4 : 1, damp(5, dt));
        if (a.p >= 1) { a.air = 0; a.fold = 1; a.flap = 0; a.bank = 0; }
      } else {
        a.t -= dt;
        if (a.t < 0) { a.t = r.range(0.5, 3); a.sp = r() < 0.5 ? r.range(0.3, this.shore ? 1.8 : 0.7) : 0; a.heading += r.range(-1.2, 1.2); if (Math.hypot(a.x - sx, a.z - sz) > this.spread) a.heading = Math.atan2(sz - a.z, sx - a.x); }
        const x = a.x + Math.cos(a.heading) * a.sp * dt, z = a.z + Math.sin(a.heading) * a.sp * dt, y = this.land.height(x, z);
        if (y > this.land.water(x, z) - 0.05) { a.x = x; a.z = z; } else a.heading += 2;
        a.y = this.land.ground(a.x, a.z) + 0.10 * a.size + (a.sp ? Math.abs(Math.sin(a.phase * 3)) * 0.02 : 0);
      }
    }
  }
}

/** Hundreds of starlings folding and stretching over the village at dusk. */
export class Murmuration {
  constructor(n, x, y, z) {
    const g = new THREE.InstancedBufferGeometry(), r = makeRng(8), off = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([0.16, 0, 0, -0.10, 0, 0.05, -0.10, 0, -0.05, 0.03, 0, 0, -0.06, 0.0, 0.24, -0.07, 0, 0.02, 0.03, 0, 0, -0.07, 0, -0.02, -0.06, 0, -0.24], 3));
    for (let i = 0; i < n; i++) { const a = r() * TAU, u = r() * 2 - 1, q = Math.cbrt(r()), s = Math.sqrt(1 - u * u); off.set([Math.cos(a) * s * q, u * q, Math.sin(a) * s * q, r()], i * 4); }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    g.instanceCount = n;
    this.uniforms = shared({ uC: { value: new THREE.Vector3(x, y, z) }, uOn: { value: 0 } });
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.DoubleSide, defines: { USE_FOG: 1 },
      vertexShader: `${FOG_VERTEX_PARS}
        attribute vec4 aOff; uniform vec3 uC; uniform float uOn;
        vec3 at(float t){
          vec3 c = vec3(sin(t*0.23)*30.0 + sin(t*0.11)*14.0, sin(t*0.37)*5.0 + sin(t*0.19+1.0)*4.0, cos(t*0.17)*20.0);
          vec3 o = aOff.xyz; float tw = 1.6*sin(t*0.31 + o.y*2.2) + o.x*1.2*sin(t*0.21);
          o.xz = mat2(cos(tw),-sin(tw),sin(tw),cos(tw))*o.xz;
          float st = 0.5+0.5*sin(t*0.43 + o.x*1.6);
          o *= vec3(9.0 + 12.0*st, 3.0 + 5.0*(1.0-st) + 2.0*sin(o.x*3.0 + t*0.9), 7.0 + 5.0*sin(t*0.29));
          o += 0.7*sin(vec3(t*1.7, t*1.3, t*1.9) + aOff.w*40.0);
          return uC + c + o; }
        void main(){
          float t = uTime - aOff.w*0.35; vec3 p = at(t), v = at(t+0.12) - p; float a = atan(v.z, v.x);
          vec3 q = position*1.9*uOn; q.y += abs(q.z)*sin(uTime*24.0 + aOff.w*50.0)*0.8;
          q.xz = mat2(cos(a), sin(a), -sin(a), cos(a))*q.xz;
          vWPos = p + q; gl_Position = projectionMatrix*viewMatrix*vec4(vWPos,1.0); }`,
      fragmentShader: `#include <common>
        ${FOG_FRAGMENT_PARS}
        void main(){ gl_FragColor = vec4(applyFog(vec3(0.022,0.020,0.028), vWPos), 1.0);
          #ifdef TONE_MAPPING
            gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
          #endif
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
  }
}
