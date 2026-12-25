// Everything built from stone: boulders, dry stone walls, dolmens, standing stones.
import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { Builder, rgb, instanced, trs, glsl } from '../gfx/geo.js';
import { makeRng, noise2, TAU, lerp } from '../core.js';

let mats, rockGeos, stoneGeo;

function stoneMaterials() {
  mats ||= {
    rock: patch(new THREE.MeshLambertMaterial({ color: '#8b8d86' }), 'rock', {
      vPars: 'varying vec3 vWN;',
      vEnd: `vWN = normalize(mat3(modelMatrix)*
        #ifdef USE_INSTANCING
          mat3(instanceMatrix)*
        #endif
        normal);`,
      fPars: 'varying vec3 vWN;', snow: 1,
      fColor: /* glsl */ `
        vec3 q = vWPos;
        float a = texture2D(uNoise, q.xz*0.11 + q.y*0.13).r, b = texture2D(uNoise, vec2(q.x+q.z, q.y*1.7)*0.21).g, c = texture2D(uNoise, q.xz*0.5 + q.y*0.4).b;
        vec3 col = mix(${glsl('#434a48')}, ${glsl('#8f9086')}, a*0.6 + b*0.5) * (0.62 + 0.6*c);
        // pale lichen, and moss wherever rain can sit
        col = mix(col, ${glsl('#c5c6a8')}, smoothstep(0.68, 0.78, c)*0.45);
        float moss = smoothstep(0.15, 0.62, vWN.y + (b-0.5)*0.9 + (a-0.5)*0.8);
        col = mix(col, mix(${glsl('#466a22')}, ${glsl('#7f9a37')}, c), moss*0.85);
        diffuseColor.rgb = col*(1.0 - uWet*0.15);`,
    }),
    wall: patch(new THREE.MeshLambertMaterial({ color: '#ffffff' }), 'wallstone', {
      vPars: 'varying vec3 vWN;',
      vEnd: 'vWN = normalize(mat3(instanceMatrix)*normal);',
      fPars: 'varying vec3 vWN;', snow: 1,
      fColor: /* glsl */ `
        vec3 q = vWPos;
        float a = texture2D(uNoise, q.xz*0.16 + q.y*0.3).g, c = texture2D(uNoise, q.xz*0.7 + q.y*0.9).b;
        diffuseColor.rgb *= 0.66 + 0.6*c;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(${glsl('#4b6a26')}, ${glsl('#8b9d44')}, c), smoothstep(0.25, 0.85, vWN.y*0.62 + a*0.75)*0.75);
        diffuseColor.rgb *= 1.0 - uWet*0.15;`,
    }),
  };
  return mats;
}

/** Boulder: icosphere pushed around by noise, with a few planar cuts for hard facets. */
export function makeRock(seed, detail = 3) {
  const g = new THREE.IcosahedronGeometry(1, detail), rng = makeRng(seed), p = g.attributes.position;
  const cuts = Array.from({ length: 9 }, () => {
    const v = new THREE.Vector3(rng.range(-1, 1), rng.range(-0.4, 1), rng.range(-1, 1)).normalize();
    return [v, rng.range(0.66, 0.92)];
  });
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise2(v.x * 1.8 + seed, v.y * 1.8 + v.z * 1.3) - 0.5 + (noise2(v.x * 5 + seed, v.z * 5 + v.y * 4) - 0.5) * 0.3;
    v.multiplyScalar(1 + n * 0.42);
    for (const [c, d] of cuts) { const e = v.dot(c) - d; if (e > 0) v.addScaledVector(c, -e * 0.85); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // merge by position for semi-smooth normals
  const map = new Map(), idx = [], pos = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(map.get(k));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  out.computeVertexNormals();
  return out;
}

const geos = () => (rockGeos ||= [1, 2, 3].flatMap((d) => [1, 2, 3, 4].map((s) => makeRock(s * 13, d)))); // pebbles, stones, boulders

function wallStone() {
  if (stoneGeo) return stoneGeo;
  const b = new Builder(), rng = makeRng(3), c = {};
  const m = (p) => {
    const k = p.join();
    c[k] ||= p.map((v) => v * rng.range(0.66, 1.06) + rng.range(-0.07, 0.07));
    return c[k];
  };
  b.box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [1, 1, 1], m);
  stoneGeo = b.build();
  // light it as if the edges were worn round
  const P = stoneGeo.attributes.position, N = stoneGeo.attributes.normal, p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    n.fromBufferAttribute(N, i).addScaledVector(p.fromBufferAttribute(P, i).normalize(), 0.9).normalize();
    N.setXYZ(i, n.x, n.y, n.z);
  }
  return stoneGeo;
}

const TONES = ['#8f9189', '#7b7d77', '#a19d8e', '#6d706c', '#96907f'].map((h) => rgb(h));

/** Every townland builds its walls differently. */
export const WALLS = {
  dry: { h: 0.95, w: 0.62 },
  tumble: { h: 0.72, w: 0.8, cope: false, wild: 1.9, dips: 0.75 },      // half fallen, stones lying about
  slab: { h: 1.15, w: 0.3, rows: 1, step: 0.42, cope: false, wild: 0.8, tint: '#b4b4ac' }, // single upright stones, light shines through
  round: { h: 0.85, w: 0.78, rows: 2, step: 0.62, cope: false, wild: 1.5, tint: '#a59c88' }, // field boulders
  neat: { h: 1.1, w: 0.56, cope: 'flat', wild: 0.35, tint: '#e6e2d6' },  // whitewashed at the farm
  cashel: { h: 1.3, w: 1.0, rows: 4, cope: false, wild: 0.8, dips: 0.35, tint: '#9a9a90' }, // ring forts: thick and very old
  bank: { h: 0.5, w: 1.0, rows: 2, step: 0.6, cope: false, wild: 1.6 },
};

/** Matrices for a stone wall along a polyline. */
export function wallStones(pts, heightAt, rng, { h = 0.95, w = 0.62, cope = true, rows = 3, step = 0.5, wild = 1, dips = 0, tint } = {}, ms = [], cols = []) {
  let acc = 0, next = 0;
  const tone = tint ? rgb(tint).map((v) => v / 0.32) : [1, 1, 1], put = (s) => cols.push(rng.pick(TONES).map((v, i) => v * s * tone[i]));
  const q1 = 0.16 * wild;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(-(bz - az), bx - ax), nx = Math.sin(yaw), nz = Math.cos(yaw);
    while (next < acc + l) {
      const t = (next - acc) / l, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = heightAt(x, z);
      const fallen = dips * Math.max(0, noise2(next * 0.16 + ax, 7.7) - 0.45) * 2.2;
      const hh = h * (0.9 + 0.25 * noise2(next * 0.13, ax * 0.1)) * Math.max(0.25, 1 - fallen), ch = h / rows, n = Math.max(1, Math.round((hh / h) * rows));
      for (let k = 0; k < n; k++) {
        const q = rng.range(-0.16, 0.16), taper = 1 - k * 0.36 / rows, o = q + (k % 2) * step * 0.48;
        ms.push(trs(x + Math.cos(yaw) * o, y + ch * (k + 0.42), z - Math.sin(yaw) * o,
          rng.range(-0.14, 0.14) * wild + (rng() < 0.5 ? Math.PI : 0), yaw + rng.range(-0.18, 0.18) * wild, rng.range(-q1, q1), step * rng.range(1, 1.56) * (rows === 1 ? 0.95 : 1), ch * rng.range(1.05, rows === 1 ? 1.2 : 1.5), w * taper * rng.range(0.95, 1.12)));
        put(rng.range(0.62, 1.12) * (rows === 1 ? 0.95 : 0.66 + (k * 0.45) / rows));
      }
      if (fallen > 0.25 && rng() < 0.75) { // what has come down lies at the foot
        const d = rng.sign() * rng.range(0.7, 1.5), s = rng.range(0.28, 0.5), u = x + nx * d, v = z + nz * d;
        ms.push(trs(u, heightAt(u, v) + s * 0.2, v, rng() * TAU, rng() * TAU, rng() * TAU, s, s * 0.7, s * 0.8));
        put(rng.range(0.7, 1));
      }
      if (cope === 'flat') { ms.push(trs(x, y + hh + 0.05, z, 0, yaw, 0, step * 1.25, 0.16, w * 1.25)); put(1.15); }
      else if (cope) for (const o of [0, 0.25]) { // upright copes leaning on each other
        ms.push(trs(x + Math.cos(yaw) * o, y + hh + 0.08, z - Math.sin(yaw) * o, rng.range(-0.08, 0.08), yaw, 0.3 + rng.range(-0.34, 0.34), rng.range(0.16, 0.3), rng.range(0.26, 0.5), w * rng.range(0.72, 0.95)));
        put(rng.range(0.95, 1.2));
      }
      next += step;
    }
    acc += l;
  }
  return [ms, cols];
}

export function wallMesh([ms, cols]) {
  const g = new THREE.Group(), N = 260; // about 26 m of wall per piece, so the rest can be skipped
  for (let i = 0; i < ms.length; i += N) {
    const m = instanced(wallStone(), stoneMaterials().wall, ms.slice(i, i + N), cols.slice(i, i + N));
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

export class Stones {
  constructor(land) {
    this.group = new THREE.Group();
    const M = stoneMaterials(), rng = makeRng(31), sets = Array.from({ length: 12 }, () => []);
    const put = (v, ...a) => sets[v].push(trs(...a));
    const near = new Map(); // small stones go in 70 m tiles, two shapes each
    for (const r of land.rocks) {
      const big = r.r > 1.3, tile = big ? -1 : (Math.floor(r.x / 70) + 9) * 20 + Math.floor(r.z / 70) + 9;
      const v = big ? (r.v ?? 0) + 8 : (tile + (r.v ?? 0) % 2) % 4 + (r.r > 0.62 ? 4 : 0), m = trs( r.x, r.y + r.r * (r.wet ? 0.1 : 0.16), r.z, rng.range(-0.15, 0.15), r.rot, rng.range(-0.15, 0.15), r.r * 1.05, r.r * r.sy, r.r * rng.range(0.85, 1.15));
      if (big) sets[v].push(m); else { const k = tile * 12 + v; if (!near.has(k)) near.set(k, [v, []]); near.get(k)[1].push(m); }
    }
    for (const s of land.level.stones || []) {
      for (let i = 0; i < s.n; i++) { // stone circle, one of them fallen
        const a = (i / s.n) * TAU + 0.3, x = s.x + Math.cos(a) * s.r, z = s.z + Math.sin(a) * s.r, h = rng.range(1.0, 1.7), down = s.n > 4 && i === 2;
        put((i % 4) + 8, x, land.height(x, z) + (down ? 0.2 : h * 0.72), z, down ? 1.5 : rng.range(-0.1, 0.1), -a, rng.range(-0.12, 0.12), 0.52, h, 0.34);
      }
    }
    for (const d of land.level.dolmens || []) {
      const y = land.height(d.x, d.z), s = d.s, c = Math.cos(d.yaw), n = Math.sin(d.yaw);
      const P = (v, px, py, pz, rx, ry, rz, sx, sy, sz) => put(v + 8, d.x + (px * c + pz * n) * s, y + py * s, d.z + (-px * n + pz * c) * s, rx, d.yaw + ry, rz, sx * s, sy * s, sz * s);
      P(0, -1.5, 0.8, 0.2, 0, 0.3, 0.12, 0.5, 1.25, 0.8);
      P(1, 1.5, 0.85, 0.1, 0, -0.2, -0.12, 0.5, 1.35, 0.85);
      P(2, 0, 0.7, -1.4, 0.1, 0, 0, 1.4, 1.1, 0.45);
      P(3, 0.05, 2.05, 0.0, 0.10, 0.1, 0.05, 2.7, 0.55, 2.0);
      P(1, -2.5, 0.2, 1.0, 0, 1, 0, 0.6, 0.5, 0.6);
      P(2, 2.6, 0.2, 1.1, 0, 2, 0, 0.7, 0.5, 0.5);
    }
    for (const [v, ms] of [...sets.entries(), ...near.values()]) {
      if (!ms.length) continue;
      const m = instanced(geos()[v], M.rock, ms);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    }
    for (const w of land.walls) if (w.kind === 'wall') this.group.add(wallMesh(wallStones(w.pts, (x, z) => land.height(x, z), rng, { ...WALLS[w.style || 'dry'], ...(w.h ? { h: w.h } : {}) })));
  }
}
export { stoneMaterials };
