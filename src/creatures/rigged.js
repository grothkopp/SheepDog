// The modelled animals: loads a pack made by tools/animals.mjs and draws any number of them in one call per
// level of detail. Every animal has a row of bone matrices in a small texture; the vertex shader does the rest.
import * as THREE from 'three';
import { patch } from '../gfx/globals.js';

const BONE = 12; // numbers per bone matrix: three rows

/** Rotation and place to a 3×4 matrix, multiplied onto a parent's. */
function chain(out, o, par, p, qx, qy, qz, qw, x, y, z) {
  const a = 1 - 2 * (qy * qy + qz * qz), b = 2 * (qx * qy - qz * qw), c = 2 * (qx * qz + qy * qw);
  const d = 2 * (qx * qy + qz * qw), e = 1 - 2 * (qx * qx + qz * qz), f = 2 * (qy * qz - qx * qw);
  const g = 2 * (qx * qz - qy * qw), h = 2 * (qy * qz + qx * qw), i = 1 - 2 * (qx * qx + qy * qy);
  if (p < 0) { out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = x; out[o + 4] = d; out[o + 5] = e; out[o + 6] = f; out[o + 7] = y; out[o + 8] = g; out[o + 9] = h; out[o + 10] = i; out[o + 11] = z; return; }
  for (let r = 0; r < 3; r++) {
    const k = p + r * 4, A = par[k], B = par[k + 1], C = par[k + 2], w = o + r * 4;
    out[w] = A * a + B * d + C * g; out[w + 1] = A * b + B * e + C * h; out[w + 2] = A * c + B * f + C * i; out[w + 3] = A * x + B * y + C * z + par[k + 3];
  }
}

export class Pack {
  constructor(buffer, sheet) {
    const n = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))), base = 4 + n;
    Object.assign(this, head, { sheet, count: head.bones.length });
    const nb = this.count;
    this.quat = new Int16Array(buffer, base + head.quat, head.frames * nb * 4);
    this.place = new Int16Array(buffer, base + head.place, head.frames * head.moving.length * 3);
    this.slot = new Int16Array(nb).fill(-1);
    head.moving.forEach((b, i) => { this.slot[b] = i; });
    this.id = Object.fromEntries(head.bones.map((b, i) => [b.name, i]));
    this.inv = head.bones.map((b) => b.inv);
    this.shapes = head.lods.map((l) => {
      const g = new THREE.BufferGeometry(), at = (C, o, size, items, norm) => new THREE.BufferAttribute(new C(buffer, base + o, l.verts * items), size, norm);
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer, base + l.index, l.tris * 3), 1));
      g.setAttribute('position', at(Int16Array, l.position, 4, 4, true));
      g.setAttribute('normal', at(Int8Array, l.normal, 4, 4, true));
      g.setAttribute('uv', at(Uint16Array, l.uv, 2, 2, true));
      g.setAttribute('aBone', at(Uint8Array, l.bone, 4, 4, false));
      g.setAttribute('aWeight', at(Uint8Array, l.weight, 4, 4, true));
      return g;
    });
  }

  /** Adds a moment of an animation to a pose: Q four numbers, P three numbers per bone. phase 0…1. */
  sample(name, phase, w, Q, P) {
    const c = this.clips[name], nb = this.count, k = 1 / 32767, s = this.span * k, m = this.moving.length;
    const t = c.loop ? (phase - Math.floor(phase)) * c.n : Math.min(Math.max(phase, 0), 1) * (c.n - 1);
    const i = Math.min(Math.floor(t), c.n - 1), u = t - i, j = c.loop ? (i + 1) % c.n : Math.min(i + 1, c.n - 1);
    let a = (c.at + i) * nb * 4, b = (c.at + j) * nb * 4;
    for (let q = 0; q < nb * 4; q += 4, a += 4, b += 4) {
      const A = this.quat, dot = A[a] * A[b] + A[a + 1] * A[b + 1] + A[a + 2] * A[b + 2] + A[a + 3] * A[b + 3], v = dot < 0 ? -u : u;
      const x = A[a] * (1 - u) + A[b] * v, y = A[a + 1] * (1 - u) + A[b + 1] * v, z = A[a + 2] * (1 - u) + A[b + 2] * v, r = A[a + 3] * (1 - u) + A[b + 3] * v;
      const f = (Q[q] * x + Q[q + 1] * y + Q[q + 2] * z + Q[q + 3] * r < 0 ? -w : w) * k;
      Q[q] += x * f; Q[q + 1] += y * f; Q[q + 2] += z * f; Q[q + 3] += r * f;
    }
    const pa = (c.at + i) * m * 3, pb = (c.at + j) * m * 3;
    for (let q = 0; q < nb; q++) {
      const o = this.slot[q] * 3;
      for (let d = 0; d < 3; d++) P[q * 3 + d] += w * (o < 0 ? this.fixed[q * 3 + d] : (this.place[pa + o + d] * (1 - u) + this.place[pb + o + d] * u) * s);
    }
  }

  /**
   * Pose to world matrices W of the bones, and those times the inverse of the rest pose into out at o.
   * twist: extra turns on top of the animation, [bone, yaw, pitch] in the animal's own frame; children follow.
   */
  solve(Q, P, W, out, o, twist = null) {
    const nb = this.count;
    for (let b = 0; b < nb; b++) {
      const q = b * 4, l = 1 / (Math.hypot(Q[q], Q[q + 1], Q[q + 2], Q[q + 3]) || 1), p = this.bones[b].parent;
      chain(W, b * BONE, W, p < 0 ? -1 : p * BONE, Q[q] * l, Q[q + 1] * l, Q[q + 2] * l, Q[q + 3] * l, P[b * 3], P[b * 3 + 1], P[b * 3 + 2]);
      if (twist) for (const t of twist) if (t[0] === b) {
        const w = b * BONE, cy = Math.cos(t[1]), sy = Math.sin(t[1]), cz = Math.cos(t[2]), sz = Math.sin(t[2]);
        for (let c = 0; c < 3; c++) {
          const x = W[w + c], y = W[w + 4 + c], z = W[w + 8 + c], u = cz * x - sz * y;
          W[w + c] = cy * u + sy * z; W[w + 4 + c] = sz * x + cz * y; W[w + 8 + c] = cy * z - sy * u;
        }
      }
    }
    this.bind(W, out, o);
  }
  bind(W, out, o) {
    for (let b = 0; b < this.count; b++) {
      const I = this.inv[b], w = b * BONE;
      for (let r = 0; r < 3; r++) {
        const A = W[w + r * 4], B = W[w + r * 4 + 1], C = W[w + r * 4 + 2], D = W[w + r * 4 + 3], k = o + w + r * 4;
        out[k] = A * I[0] + B * I[1] + C * I[2]; out[k + 1] = A * I[4] + B * I[5] + C * I[6]; out[k + 2] = A * I[8] + B * I[9] + C * I[10]; out[k + 3] = A * I[12] + B * I[13] + C * I[14] + D;
      }
    }
  }

  /** All frames solved beforehand, for a flock that only mixes them. */
  bake() {
    if (this.baked) return this.baked;
    const nb = this.count, all = (this.baked = new Float32Array(this.frames * nb * BONE)), Q = new Float32Array(nb * 4), P = new Float32Array(nb * 3), W = new Float32Array(nb * BONE);
    for (const [name, c] of Object.entries(this.clips)) for (let f = 0; f < c.n; f++) { Q.fill(0); P.fill(0); this.sample(name, c.loop ? f / c.n : f / (c.n - 1), 1, Q, P); this.solve(Q, P, W, all, (c.at + f) * nb * BONE); }
    return all;
  }
  /** Mixes a moment of an animation into the matrices at o; clear on the first one. */
  mix(name, phase, w, out, o, clear) {
    const c = this.clips[name], n = this.count * BONE, B = this.baked;
    const t = c.loop ? (phase - Math.floor(phase)) * c.n : Math.min(Math.max(phase, 0), 1) * (c.n - 1), i = Math.min(Math.floor(t), c.n - 1), u = (t - i) * w, v = w - u;
    const a = (c.at + i) * n, b = (c.at + (c.loop ? (i + 1) % c.n : Math.min(i + 1, c.n - 1))) * n;
    if (clear) for (let k = 0; k < n; k++) out[o + k] = B[a + k] * v + B[b + k] * u;
    else for (let k = 0; k < n; k++) out[o + k] += B[a + k] * v + B[b + k] * u;
  }

  /** Lets some bones (a list) follow another animation by w, over what is already mixed at o. */
  over(name, phase, w, out, o, bones) {
    const c = this.clips[name], n = this.count * BONE, B = this.baked, t = (phase - Math.floor(phase)) * c.n, i = Math.min(Math.floor(t), c.n - 1), u = t - i;
    const a = (c.at + i) * n, b = (c.at + ((i + 1) % c.n)) * n;
    for (const q of bones) for (let k = q * BONE; k < (q + 1) * BONE; k++) out[o + k] += (B[a + k] * (1 - u) + B[b + k] * u - out[o + k]) * w;
  }
}

const VERT = /* glsl */ `
  attribute vec4 aBone; attribute vec4 aWeight; attribute vec4 iPos; attribute vec4 iMisc; attribute vec4 iTint;
  uniform highp sampler2D uBones; uniform float uSize;
  varying vec2 vSheet; varying vec4 vTint; varying vec3 vO; vec3 rp, rn;
  // iPos: x y z heading; iMisc: size row pitch roll; iTint: colour, coat
  void rig(){
    vec4 A = vec4(0.0), B = vec4(0.0), C = vec4(0.0);
    int row = int(iMisc.y + 0.5);
    for (int i = 0; i < 4; i++) {
      float w = aWeight[i];
      if (w == 0.0) continue;
      int b = int(aBone[i] + 0.5)*3;
      A += texelFetch(uBones, ivec2(b, row), 0)*w; B += texelFetch(uBones, ivec2(b + 1, row), 0)*w; C += texelFetch(uBones, ivec2(b + 2, row), 0)*w;
    }
    vec4 p = vec4(position.xyz*uSize, 1.0);
    rp = vec3(dot(A, p), dot(B, p), dot(C, p));
    rn = vec3(dot(A.xyz, normal), dot(B.xyz, normal), dot(C.xyz, normal));
    vO = rp; rp *= iMisc.x;
    float c = cos(iMisc.w), s = sin(iMisc.w);
    rp.yz = vec2(c*rp.y - s*rp.z, s*rp.y + c*rp.z); rn.yz = vec2(c*rn.y - s*rn.z, s*rn.y + c*rn.z);
    c = cos(iMisc.z); s = sin(iMisc.z);
    rp.xy = vec2(c*rp.x - s*rp.y, s*rp.x + c*rp.y); rn.xy = vec2(c*rn.x - s*rn.y, s*rn.x + c*rn.y);
    c = cos(iPos.w); s = sin(iPos.w);
    rp.xz = vec2(c*rp.x - s*rp.z, s*rp.x + c*rp.z); rn.xz = vec2(c*rn.x - s*rn.z, s*rn.x + c*rn.z);
    rp += iPos.xyz;
    vSheet = uv; vTint = iTint;
  }`;

/** Draws up to n animals. Rows of bone matrices are filled by the caller through .row(i). */
export class Crowd {
  constructor(pack, n, lods, { rim = 0.1, color = '', wrap = '0.42' } = {}) {
    this.pack = pack;
    this.wide = pack.count * BONE;
    this.bones = new Float32Array(this.wide * n);
    const tex = (this.tex = new THREE.DataTexture(this.bones, pack.count * 3, n, THREE.RGBAFormat, THREE.FloatType));
    this.group = new THREE.Group();
    const uniforms = { uBones: { value: tex }, uSheet: { value: pack.sheet }, uSize: { value: pack.size } };
    const m = patch(new THREE.MeshLambertMaterial(), `crowd${color.length}`, {
      uniforms, vPars: VERT, vNormal: 'rig(); objectNormal = normalize(rn);', vBegin: 'transformed = rp;',
      fPars: 'varying vec2 vSheet; varying vec4 vTint; varying vec3 vO; uniform sampler2D uSheet;',
      // three coats and the cut-out mask share a sheet
      fColor: /* glsl */ `
        vec2 cell = clamp(vSheet, 0.002, 0.998)*0.5, gx = dFdx(vSheet)*0.5, gy = dFdy(vSheet)*0.5;
        if (textureGrad(uSheet, cell + 0.5, gx, gy).r < 0.2) discard;
        float coat = floor(vTint.a + 0.5);
        diffuseColor.rgb = textureGrad(uSheet, cell + 0.5*vec2(mod(coat, 2.0), floor(coat*0.5)), gx, gy).rgb*vTint.rgb;
        ${color}`,
      fOut: `outgoingLight += uSunCol*${rim.toFixed(3)}*pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.4);`,
    });
    m.defines = { WRAP: wrap };
    m.side = THREE.DoubleSide;
    const depth = patch(new THREE.MeshDepthMaterial(), 'crowd-depth', { uniforms, vPars: VERT, vBegin: 'rig(); transformed = rp;' });
    this.lods = lods.map((l) => {
      const g = new THREE.InstancedBufferGeometry(), src = pack.shapes[l];
      g.index = src.index;
      for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
      const dyn = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
      const mesh = new THREE.Mesh(g, m), it = { g, mesh, n: 0, pos: dyn('iPos'), misc: dyn('iMisc'), tint: dyn('iTint') };
      mesh.customDepthMaterial = depth;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      return it;
    });
  }
  begin() { for (const l of this.lods) l.n = 0; this.rows = 0; }
  /** Next free row of matrices: its offset in .bones. */
  row() { return this.rows++ * this.wide; }
  add(lod, x, y, z, heading, size, pitch, roll, tint) {
    const l = this.lods[lod], i = l.n++;
    l.pos.setXYZW(i, x, y, z, heading); l.misc.setXYZW(i, size, this.rows - 1, pitch, roll); l.tint.setXYZW(i, tint[0], tint[1], tint[2], tint[3]);
  }
  end() {
    for (const l of this.lods) { l.g.instanceCount = l.n; l.mesh.visible = l.n > 0; if (l.n) l.pos.needsUpdate = l.misc.needsUpdate = l.tint.needsUpdate = true; }
    if (this.rows) this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); for (const l of this.lods) { l.g.dispose(); l.mesh.material.dispose(); l.mesh.customDepthMaterial.dispose(); } }
}

async function load(id) {
  const url = (ext) => new URL(`animals/${id}.${ext}`, document.baseURI).href;
  const [bin, sheet] = await Promise.all([
    fetch(url('bin')).then((r) => { if (!r.ok) throw new Error(`${id}: ${r.status}`); return r.arrayBuffer(); }),
    new THREE.TextureLoader().loadAsync(url('webp')),
  ]);
  sheet.flipY = false;
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 4;
  return new Pack(bin, sheet);
}

/** Both packs, or null: the game then draws the animals it makes itself. */
export async function loadAnimals() {
  try {
    const [dog, sheep] = await Promise.all([load('dog'), load('sheep')]);
    sheep.bake();
    return { dog, sheep };
  } catch (e) { console.info('Animals from code:', e.message); return null; }
}
