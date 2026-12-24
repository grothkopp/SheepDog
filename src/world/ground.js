// Terrain mesh and the wrapping grass field. Both share one GLSL ground colour,
// so blades grow out of the paint instead of sitting on top of it.
import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { glsl } from '../gfx/geo.js';
import { makeBrushTexture } from '../gfx/textures.js';
import { makeRng } from '../core.js';
import { SIZE, HALF, DIRT_N } from './land.js';

const TRAIL_N = 512, TRAIL_SIZE = 300;

const GROUND = /* glsl */ `
uniform sampler2D tCover; uniform sampler2D tBrush; uniform sampler2D tDirt; uniform sampler2D tTrail; uniform vec3 uHero;
const float LAND = ${SIZE.toFixed(1)};
vec4 coverAt(vec2 p){
  vec4 c = textureLod(tCover, p/LAND + 0.5, 0.0);
  float edge = smoothstep(${(HALF - 14).toFixed(1)}, ${(HALF - 1).toFixed(1)}, max(abs(p.x), abs(p.y)));
  return mix(c, vec4(0.0, c.g, 0.0, 0.35), edge); // beyond the map there is only hill and heather
}
float trailAt(vec2 p){
  vec2 u = p/${TRAIL_SIZE.toFixed(1)} + 0.5;
  return textureLod(tTrail, u, 0.0).r * step(max(abs(u.x-0.5),abs(u.y-0.5)), 0.5);
}
vec3 meadow(vec2 p, vec4 c){
  float n = textureLod(uNoise, p*0.0052, 0.0).r;
  float n2 = textureLod(uNoise, p*0.021 + 0.3, 0.0).g;
  float n3 = textureLod(uNoise, p*0.083, 0.0).b;
  vec3 g = mix(${glsl('#2f5c16')}, ${glsl('#5b8420')}, smoothstep(0.28, 0.72, n*0.5 + n2*0.5));
  g = mix(g, ${glsl('#82962c')}, smoothstep(0.52, 0.82, n2*0.6 + n3*0.4)*0.42);
  g = mix(g, ${glsl('#1f4a1c')}, smoothstep(0.52, 0.85, 1.0-n3*0.6-n*0.4)*0.75);
  // moorland: bronze and moss, with the heather bloom only in drifts
  vec3 moor = mix(${glsl('#5d6a2c')}, ${glsl('#75572f')}, smoothstep(0.35, 0.65, n3));
  moor = mix(moor, ${glsl('#8a4f86')}, smoothstep(0.52, 0.72, n2*0.55 + n3*0.45)*0.6);
  g = mix(g, moor, c.g*0.72);
  g *= 1.0 + 0.42*smoothstep(4.2, 0.4, length(p - uHero.xz))*step(-100.0, uHero.y); // a touch of light around the dark dog
  return g;
}
`;

function halfTexture(data, n) {
  const h = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) h[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const t = new THREE.DataTexture(h, n, n, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

let brush;

export class Ground {
  constructor(land, quality) {
    this.group = new THREE.Group();
    this.land = land;
    brush ||= makeBrushTexture();
    const cover = new THREE.DataTexture(land.C, SIZE, SIZE, THREE.RGBAFormat);
    cover.minFilter = cover.magFilter = THREE.LinearFilter;
    cover.needsUpdate = true;
    this.trail = new Uint8Array(TRAIL_N * TRAIL_N);
    this.trailTex = new THREE.DataTexture(this.trail, TRAIL_N, TRAIL_N, THREE.RedFormat);
    this.trailTex.minFilter = this.trailTex.magFilter = THREE.LinearFilter;
    this.trailTex.needsUpdate = true;
    this.trailRow = 0;
    const dirt = new THREE.DataTexture(land.near(), DIRT_N, DIRT_N, THREE.RGBAFormat);
    dirt.minFilter = dirt.magFilter = THREE.LinearFilter;
    dirt.needsUpdate = true;
    this.uniforms = {
      tDirt: { value: dirt }, tCover: { value: cover }, tBrush: { value: brush }, tTrail: { value: this.trailTex },
      tHeight: { value: halfTexture(land.H, SIZE) }, tWater: { value: halfTexture(land.W, SIZE) },
      uDew: { value: 0 },
    };
    this.#terrain(quality);
    this.#grass(quality);
  }

  #terrain(quality) {
    const land = this.land, n = quality > 0 ? 288 : 216;
    const a = 165, b = 435; // fine mesh in the middle, coarse towards the mountains
    const warp = (t) => a * t + b * t ** 5;
    const T = 8, P = new Float32Array((n + 1) ** 2 * 3), idx = [], tiles = Array.from({ length: T * T }, () => []);
    const inside = (v) => Math.abs(v) < HALF - 2;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = warp((i / n) * 2 - 1), z = warp((j / n) * 2 - 1), k = (j * (n + 1) + i) * 3;
      P[k] = x; P[k + 2] = z;
      P[k + 1] = inside(x) && inside(z) ? land.height(x, z) : land.shape(x, z);
      if (i < n && j < n) {
        const q = j * (n + 1) + i;
        const tri = [q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2];
        idx.push(...tri);
        tiles[Math.floor((j / n) * T) * T + Math.floor((i / n) * T)].push(...tri);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = patch(new THREE.MeshLambertMaterial(), 'terrain', {
      uniforms: this.uniforms,
      vPars: 'varying vec3 vWN;',
      vNormal: 'vWN = normal;',
      fPars: /* glsl */ `
        varying vec3 vWN; uniform float uDew; uniform sampler2D tHeight; uniform sampler2D tWater;
        ${GROUND}`,
      fColor: /* glsl */ `
        vec2 p = vWPos.xz;
        float b1 = texture2D(tBrush, p*0.052).r - 0.5, b2 = texture2D(tBrush, p.yx*0.17).r - 0.5, b3 = texture2D(tBrush, p*0.47).r - 0.5;
        vec4 c = coverAt(p + vec2(b1, b2)*2.6);
        vec3 col = meadow(p + vec2(b2, b1)*7.0, c);
        col *= 1.0 + b1*0.55 + b2*0.5 + b3*0.30;
        // worn earth
        vec3 earth = mix(${glsl('#6a5c36')}, ${glsl('#8f8350')}, b2+0.5) * (1.0 + b3*0.5);
        float dr = texture2D(tDirt, (p + vec2(b2, b3)*0.55)/LAND + 0.5).r;
        float shade = texture2D(tDirt, (p + vec2(b3, b2)*0.35)/LAND + 0.5).g;
        float dirt = smoothstep(0.16, 0.75, dr + b2*0.34*dr + b3*0.4*dr);
        col = mix(col, earth, dirt*0.58);
        // sand and shingle, dark and shiny when wet
        float wy = textureLod(tWater, p/LAND + 0.5, 0.0).r;
        float above = vWPos.y - wy;
        vec3 sand = mix(${glsl('#c4ab7c')}, ${glsl('#e0cda0')}, b1+0.5) * (1.0 + b3*0.16 + b2*0.14);
        float ripple = sin((p.y + b1*5.0)*3.2 + p.x*0.4);
        sand *= 1.0 + ripple*0.035;
        sand *= mix(0.60, 1.0, smoothstep(0.05, 0.75 + b1*0.5, above));
        col = mix(col, sand, smoothstep(0.3, 0.6, c.b + b2*0.35));
        // earthy lip along the water
        float bank = smoothstep(0.55, 0.12, above + b2*0.3) * step(0.01, wy);
        col = mix(col, ${glsl('#5d5236')}*(1.0+b3*0.6), bank*0.75*(1.0-c.b));
        // rock on everything steep: level beds of sandstone, dark joints, moss on the ledges
        float ty = vWPos.y + (textureLod(uNoise, p*0.012, 0.0).r - 0.5)*7.0, along = p.x*0.8 + p.y*0.6;
        float st = textureLod(uNoise, vec2(along*0.010, ty*0.085), 0.0).g;
        float bed = texture2D(tBrush, vec2(along*0.035, ty*0.21)).r - 0.5;
        float joint = texture2D(uNoise, vec2((p.x - p.y)*0.11, ty*0.016)).b;
        float ledge = fract(ty*0.42 + st*1.6);
        vec3 rock = mix(${glsl('#5a5d5a')}, ${glsl('#a39c88')}, clamp(st*0.9 + bed*1.6, 0.0, 1.0));
        rock *= 0.80 + 0.5*smoothstep(0.0, 0.5, ledge) - 0.34*smoothstep(0.16, 0.0, ledge) + bed*0.7;
        rock *= mix(0.62, 1.0, smoothstep(0.24, 0.42, joint));
        rock = mix(rock, ${glsl('#5f7a35')}, smoothstep(0.70, 0.95, ledge + (b1 + b2)*0.8)*0.6*smoothstep(3.0, 9.0, vWPos.y));
        float steep = smoothstep(0.80, 0.66, vWN.y + (b1+b2)*0.16 + (st-0.5)*0.12);
        col = mix(col, rock, steep);
        col *= mix(1.0, 0.55, smoothstep(0.8, 0.0, vWPos.y)*steep);
        // paths trodden by the flock: silver dew is wiped off, long grass lies flat
        float tr = trailAt(p);
        float dew = uDew * (1.0-steep) * (1.0-dirt) * (0.55+b3);
        col = mix(col, ${glsl('#b9cfae')}, dew*0.16*(1.0-tr));
        col *= 1.0 - tr*(0.10 + 0.10*uDew);
        col *= 1.0 + gustAt(p)*0.10*(1.0-steep)*(1.0-dirt) - uWet*0.12;
        col *= mix(vec3(1.0), vec3(0.42, 0.50, 0.46), shade); // things stand in the grass, not on it
        diffuseColor.rgb = col;`,
    });
    // one set of vertices, drawn in tiles so that whatever lies behind the camera costs nothing
    const v = new THREE.Vector3();
    for (const list of tiles) {
      const part = new THREE.BufferGeometry(), box = new THREE.Box3();
      part.setAttribute('position', g.attributes.position);
      part.setAttribute('normal', g.attributes.normal);
      part.setIndex(list);
      for (const i of list) box.expandByPoint(v.fromArray(P, i * 3));
      part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(part, m);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  #grass(quality) {
    const rng = makeRng(9);
    // one tuft: a handful of triangular blades
    const pos = [], tip = [];
    for (let b = 0; b < 5; b++) {
      const a = rng() * 6.283, r = rng() * 0.16, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const d = rng() * 6.283, w = 0.035 + rng() * 0.02, h = 0.55 + rng() * 0.45, lean = 0.12 + rng() * 0.22;
      const cx = Math.cos(d) * w, cz = Math.sin(d) * w;
      pos.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
      tip.push(0, 0, 1);
    }
    const layer = (count, patchSize, scale, seed) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
      const r = makeRng(seed), off = new Float32Array(count * 4);
      const cells = Math.ceil(Math.sqrt(count));
      for (let i = 0; i < count; i++) {
        off[i * 4] = ((i % cells) + r()) / cells;
        off[i * 4 + 1] = (Math.floor(i / cells) + r()) / cells;
        off[i * 4 + 2] = r();
        off[i * 4 + 3] = r();
      }
      g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
      g.instanceCount = count;
      const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), `grass`, {
        uniforms: { ...this.uniforms, uPatch: { value: new THREE.Vector2(patchSize, scale) } },
        vPars: /* glsl */ `
          attribute vec4 aOff; attribute float aTip; varying vec3 vCol; varying float vTip;
          uniform vec2 uPatch; uniform sampler2D tHeight; uniform sampler2D tWater; uniform float uDew;
          ${GROUND}
          vec2 gP;`,
        vNormal: /* glsl */ `
          gP = uFocus.xz + (fract(aOff.xy - uFocus.xz/uPatch.x + 0.5) - 0.5)*uPatch.x;
          vec2 huv = gP/LAND + 0.5; float e = 1.0/LAND;
          float gh = textureLod(tHeight, huv, 0.0).r;
          objectNormal = normalize(vec3(textureLod(tHeight, huv-vec2(e,0.),0.).r - textureLod(tHeight, huv+vec2(e,0.),0.).r, 2.0,
            textureLod(tHeight, huv-vec2(0.,e),0.).r - textureLod(tHeight, huv+vec2(0.,e),0.).r));`,
        vBegin: /* glsl */ `
          vec4 cv = coverAt(gP);
          float edge = smoothstep(0.5, 0.36, length(gP - uFocus.xz)/uPatch.x);
          float len = cv.a * smoothstep(0.05, 0.4, cv.a - aOff.z*0.42) * edge;
          float tr = trailAt(gP);
          float sz = uPatch.y*(0.55 + 0.8*aOff.w)*len;
          float ca = cos(aOff.z*40.0), sa = sin(aOff.z*40.0);
          transformed = position; transformed.xz = mat2(ca,-sa,sa,ca)*transformed.xz;
          // keep blades about a pixel wide when the camera is far away
          transformed.xz *= sz*(0.9 + uFocus.w*0.012); transformed.y *= sz*(1.0 - tr*0.72);
          vec2 sw = swayAt(gP, aOff.w*6.0);
          transformed.xz += sw*aTip*0.42*sz + aTip*tr*sz*vec2(ca,sa)*0.4;
          transformed += vec3(gP.x, gh - 0.02, gP.y);
          vec3 gc = meadow(gP, cv);
          float g01 = gustAt(gP);
          vCol = gc*(0.95 + 0.28*aOff.w + 0.22*g01);
          vCol *= 1.0 - 0.45*textureLod(tDirt, gP/LAND + 0.5, 0.0).g;
          vCol = mix(vCol, ${glsl('#c5dcb8')}, uDew*0.20*(1.0-tr)*aTip);
          vTip = aTip;`,
        fPars: 'varying vec3 vCol; varying float vTip;',
        fColor: 'diffuseColor.rgb = vCol*mix(0.82, 1.42, vTip);',
        fNormal: `normal = normalize(vNormal);`,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    const q = [0.45, 0.8, 1.2][quality];
    this.grass = [layer(Math.floor(15000 * q), 58, 0.62, 1), layer(Math.floor(15000 * q), 132, 0.85, 2)];
    this.#flowers(Math.floor(4200 * q));
  }

  #flowers(count) {
    const g = new THREE.InstancedBufferGeometry();
    // small six-sided blossom, tilted a little
    const pos = [0, 0, 0], idx = [];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; pos.push(Math.cos(a), 0, Math.sin(a)); idx.push(0, ((i + 1) % 6) + 1, i + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    const r = makeRng(4), off = new Float32Array(count * 4).map(() => r());
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    g.instanceCount = count;
    const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'flowers', {
      uniforms: this.uniforms,
      vPars: /* glsl */ `attribute vec4 aOff; varying vec3 vCol; varying float vMid; uniform sampler2D tHeight;
        ${GROUND}`,
      vBegin: /* glsl */ `
        vec2 gP = uFocus.xz + (fract(aOff.xy - uFocus.xz/84.0 + 0.5) - 0.5)*84.0;
        vec4 cv = coverAt(gP);
        float kind = textureLod(uNoise, gP*0.019 + 0.6, 0.0).r;
        float drift = textureLod(uNoise, gP*0.035 + 0.1, 0.0).b;
        float on = step(0.60 - aOff.z*0.10, drift) * step(0.25, cv.a) * smoothstep(0.5, 0.4, length(gP-uFocus.xz)/84.0) * (1.0 - step(0.3, cv.g));
        float s = on*(0.05 + 0.05*aOff.w)*(0.8 + uFocus.w*0.012);
        vec2 sw = swayAt(gP, aOff.w*6.0)*0.16;
        transformed = position*s; transformed.y += position.x*s*0.5;
        transformed += vec3(gP.x + sw.x, textureLod(tHeight, gP/LAND+0.5, 0.0).r + 0.20 + 0.16*aOff.w, gP.y + sw.y);
        vCol = kind < 0.44 ? ${glsl('#fbfaf2')} : (kind < 0.60 ? ${glsl('#ffd93b')} : ${glsl('#e3a6d6')});
        vMid = length(position.xz);`,
      fPars: 'varying vec3 vCol; varying float vMid;',
      fColor: `diffuseColor.rgb = mix(${glsl('#f2c230')}, vCol, smoothstep(0.25, 0.4, vMid));`,
      fNormal: 'normal = normalize(vNormal);',
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    this.flowers = mesh;
    this.group.add(mesh);
  }

  /** Something walked here. */
  stamp(x, z, amount) {
    const i = Math.floor((x / TRAIL_SIZE + 0.5) * TRAIL_N), j = Math.floor((z / TRAIL_SIZE + 0.5) * TRAIL_N);
    if (i < 1 || j < 1 || i > TRAIL_N - 2 || j > TRAIL_N - 2) return;
    const T = this.trail, k = j * TRAIL_N + i;
    T[k] = Math.min(255, T[k] + amount);
    for (const o of [-1, 1, -TRAIL_N, TRAIL_N]) T[k + o] = Math.min(210, Math.max(T[k + o], T[k + o] + amount * 0.45));
  }

  update(dt) {
    // the grass stands up again, a few rows per frame
    this.acc = (this.acc || 0) + dt;
    if (this.acc < 0.066) return;
    this.acc = 0;
    const T = this.trail, rows = 32;
    for (let r = 0; r < rows; r++) {
      const o = this.trailRow * TRAIL_N;
      for (let i = o; i < o + TRAIL_N; i++) if (T[i]) T[i] -= T[i] > 90 ? 3 : 1;
      this.trailRow = (this.trailRow + 1) % TRAIL_N;
    }
    this.trailTex.needsUpdate = true;
  }

  setDensity(f) {
    for (const g of [...this.grass, this.flowers]) {
      g.userData.max ??= g.geometry.instanceCount;
      g.geometry.instanceCount = Math.floor(g.userData.max * f);
    }
  }
}
