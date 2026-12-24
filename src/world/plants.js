// Trees, shrubs and ferns. Crowns are clouds of camera-facing leaf cards that share the
// normals of a few big blobs, which gives the soft, hand-painted volume.
import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { Builder, rgb, instanced, trs, norm } from '../gfx/geo.js';
import { makeFoliageTexture } from '../gfx/textures.js';
import { makeRng, TAU, lerp } from '../core.js';

const CARD_VPARS = 'attribute vec4 aCard; varying float vShade; uniform float uLean;';
const CARD_BEGIN = /* glsl */ `
  vec4 wp0 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp0 = instanceMatrix * wp0;
    float iscale = length(instanceMatrix[1].xyz);
  #else
    float iscale = 1.0;
  #endif
  float ph = aCard.w*40.0;
  #ifdef UPRIGHT
  // the whole bush leans as one: cards that swing past each other would swap places and blink
  vec2 sw = swayAt(instanceMatrix[3].xz, 0.0);
  #else
  vec2 sw = swayAt(wp0.xz, ph*0.13);
  #endif
  float up = max(transformed.y, 0.0);
  wp0.xz += sw*(0.05 + 0.035*up)*iscale;
  wp0.y += sin(uWindT*3.1 + ph)*0.035*uWind.z*iscale;
  #ifdef UPRIGHT
  float roll = (aCard.w - 0.5)*1.3 +
  #else
  float roll = aCard.w*6.283 +
  #endif
    (sw.x + sin(uWindT*2.6 + ph)*0.35*uWind.z)*0.22;
  vec2 cr = mat2(cos(roll), -sin(roll), sin(roll), cos(roll))*aCard.xy*aCard.z*iscale;
  vShade = fract(aCard.w*7.0);`;
const CARD_PROJECT = /* glsl */ `
  vec4 mvPosition = viewMatrix * modelMatrix * wp0;
  mvPosition.xy += cr;
  mvPosition.z += 0.25*iscale;
  gl_Position = projectionMatrix * mvPosition;`;
const heroFade = (near, far) => /* glsl */ `
  { vec3 hv = uHero - cameraPosition; float ht = dot(vWPos - cameraPosition, hv)/dot(hv,hv);
    float hd = length(vWPos - cameraPosition - hv*ht);
    float keep = max(smoothstep(${near.toFixed(1)}, ${far.toFixed(1)}, hd), smoothstep(0.90, 0.99, ht));
    float dith = fract(52.9829189*fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (keep < dith*0.92) discard; }`;

const HERO_FADE = heroFade(2, 6.5), LOW_FADE = heroFade(0.4, 1.3); // low bushes only right in front of the dog

// smooth cut-outs need alpha for the coverage, but must not make the canvas itself see-through
const KEEP_ALPHA = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

let mats;
function materials() {
  if (mats) return mats;
  const card = (kind, key, extra) => {
    const map = makeFoliageTexture(kind), low = kind === 'gorse' || kind === 'heather';
    const m = patch(new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, alphaToCoverage: true, ...KEEP_ALPHA, vertexColors: true, side: THREE.DoubleSide }), key, {
      vPars: CARD_VPARS, vBegin: CARD_BEGIN, vProject: CARD_PROJECT,
      fPars: 'varying float vShade; uniform vec3 uHero;',
      fColor: (low ? LOW_FADE : HERO_FADE) + (extra || ''),
      fNormal: 'normal = normalize(vNormal);',
    });
    m.defines = { WRAP: '0.45' };
    if (low) m.defines.UPRIGHT = '';
    const d = patch(new THREE.MeshDepthMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide }), `${key}-depth`, {
      vPars: CARD_VPARS, vBegin: CARD_BEGIN, vProject: CARD_PROJECT,
    });
    if (m.defines.UPRIGHT === '') d.defines = { UPRIGHT: '' };
    return { m, d };
  };
  const leafy = 'diffuseColor.rgb *= 0.86 + 0.28*vShade;';
  mats = {
    leaf: card('leaf', 'card-leaf', leafy),
    needle: card('needle', 'card-needle', leafy),
    gorse: card('gorse', 'card-gorse', 'diffuseColor.rgb *= 0.92;'),
    heather: card('heather', 'card-heather', 'diffuseColor.rgb *= 0.98;'),
    wood: patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'wood', {
      vBegin: /* glsl */ `
        #ifdef USE_INSTANCING
          vec2 ip = instanceMatrix[3].xz;
        #else
          vec2 ip = vec2(0.0);
        #endif
        transformed.xz += swayAt(ip, 0.0)*0.010*transformed.y*transformed.y*0.3;`,
      fPars: 'uniform vec3 uHero;',
      fColor: `${HERO_FADE}
        float bk = texture2D(uNoise, vec2(atan(vWPos.x, vWPos.z)*3.0 + vWPos.x*0.7, vWPos.y*0.16 + vWPos.z*0.3)).b;
        diffuseColor.rgb *= 0.62 + 0.75*bk;`,
    }),
    frond: patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'frond', {
      vPars: 'attribute float aTip;',
      vBegin: /* glsl */ `
        vec4 wp0 = instanceMatrix*vec4(position,1.0);
        vec2 sw = swayAt(wp0.xz, position.x*5.0);
        transformed.xz += sw*aTip*aTip*0.34;`,
      fNormal: 'normal = normalize(vNormal);',
    }),
  };
  return mats;
}

/** Adds one crown blob of leaf cards. */
function blob(b, rng, [cx, cy, cz], [rx, ry, rz], n, size, col, crown, shadeLow = 0.5) {
  for (let i = 0; i < n; i++) {
    const u = 1 - 2 * ((i + 0.5) / n), a = i * 2.39996 + rng() * 0.7;
    const y = u * 0.92 + 0.06, s = Math.sqrt(Math.max(0, 1 - y * y));
    const d = [Math.cos(a) * s, y, Math.sin(a) * s], k = rng.range(0.72, 1);
    const p = [cx + d[0] * rx * k, cy + d[1] * ry * k, cz + d[2] * rz * k];
    const cn = norm([p[0] - crown[0], (p[1] - crown[1]) * 1.2, p[2] - crown[2]]);
    const nn = norm([d[0] * 0.65 + cn[0] * 0.5, d[1] * 0.65 + cn[1] * 0.5 + 0.18, d[2] * 0.65 + cn[2] * 0.5]);
    const light = lerp(shadeLow, 1.12, (d[1] * 0.5 + 0.5) * 0.65 + 0.35 * (cn[1] * 0.5 + 0.5)) * rng.range(0.9, 1.1);
    const c = col.map((v) => v * light), w = rng(), sz = size * rng.range(0.78, 1.2);
    const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x2, y2]) => b.vert(p, nn, c, {
      uv: [x2 * 0.5 + 0.5, y2 * 0.5 + 0.5], aCard: [x2 * 0.5, y2 * 0.5, sz, w],
    }));
    b.quad(...v);
  }
}

function makeTree(type, seed) {
  const rng = makeRng(seed), wood = new Builder(), leaf = new Builder({ uv: 2, aCard: 4 });
  const bark = rgb({ oak: '#5c5446', ash: '#6f675a', thorn: '#5a4d42', spruce: '#54402f', birch: '#c9c6ba' }[type]);
  const dark = bark.map((v) => v * 0.55);
  const branch = (from, to, r0, r1, sides = 6) => {
    const pts = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, w = Math.sin(t * Math.PI) * 0.22;
      pts.push([lerp(from[0], to[0], t) + rng.range(-w, w), lerp(from[1], to[1], t) + w * 0.4, lerp(from[2], to[2], t) + rng.range(-w, w), lerp(r0, r1, t)]);
    }
    wood.tube(pts, sides, (t) => (t < 0.2 ? dark : bark));
  };
  const trunk = (h, r, bend = 0, flare = 1.7) => {
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      pts.push([bend * t * t + rng.range(-0.06, 0.06) * r * 3, h * t - 0.25, rng.range(-0.06, 0.06) * r * 3, r * (1 + (flare - 1) * (1 - t) ** 5) * (1 - t * 0.35)]);
    }
    wood.tube(pts, 9, (t) => (type === 'birch' && rng() < 0.35 ? dark : t < 0.12 ? dark : bark));
    return [bend, h - 0.25, 0];
  };
  if (type === 'oak') {
    const col = rgb('#5b9022'), top = trunk(2.9, 0.62, 0.25, 2.1), crown = [0.2, 5.4, 0];
    for (let i = 0; i < 6; i++) { // roots
      const a = (i / 6) * TAU + rng() * 0.6, l = rng.range(1.2, 2);
      wood.tube([[Math.cos(a) * 0.4, 0.55, Math.sin(a) * 0.4, 0.28], [Math.cos(a) * l * 0.6, 0.16, Math.sin(a) * l * 0.6, 0.18], [Math.cos(a) * l, -0.12, Math.sin(a) * l, 0.06]], 5, bark);
    }
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rng.range(-0.3, 0.3), q = i % 2 ? 2.7 : 2.1;
      const c = [Math.cos(a) * q, rng.range(4.1, 5.4), Math.sin(a) * q], r = rng.range(1.35, 1.8);
      branch(top, [c[0], c[1] - 0.3, c[2]], 0.32, 0.09);
      blob(leaf, rng, c, [r, r * 0.78, r], 17, 1.55, col, crown);
    }
    blob(leaf, rng, [0.2, 6.5, 0], [2.1, 1.35, 2.1], 30, 1.6, col, crown, 0.7);
    blob(leaf, rng, [0.3, 5.2, 0], [2.3, 1.2, 2.3], 14, 2.1, col.map((v) => v * 0.55), crown);
  } else if (type === 'ash') {
    const col = rgb('#69a02a'), top = trunk(2.6, 0.32, 0.15), crown = [0, 4.6, 0];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + rng.range(-0.4, 0.4), c = [Math.cos(a) * 1.25, rng.range(3.3, 4.6), Math.sin(a) * 1.25], r = rng.range(1.0, 1.35);
      branch(top, c, 0.16, 0.05, 5);
      blob(leaf, rng, c, [r, r * 0.9, r], 11, 1.35, col, crown);
    }
    blob(leaf, rng, [0.1, 5.7, 0], [1.35, 1.3, 1.35], 19, 1.35, col, crown, 0.7);
  } else if (type === 'thorn') {
    // hawthorn, combed eastwards by the Atlantic wind
    const col = rgb('#5f8a2a'), top = trunk(1.7, 0.2, 0.75), crown = [1.7, 2.2, 0];
    for (let i = 0; i < 5; i++) {
      const t = i / 4, c = [0.55 + t * 2.3, 2.35 + t * 0.55 + rng.range(-0.15, 0.2), rng.range(-0.75, 0.75)], r = lerp(0.8, 1.02, Math.sin(t * Math.PI)) * (t > 0.8 ? 0.75 : 1);
      branch(top, c, 0.12, 0.04, 5);
      blob(leaf, rng, c, [r * 1.25, r * 0.6, r], 14, 0.98, col, crown, 0.45);
    }
  } else if (type === 'birch') {
    const col = rgb('#7fa53c'), top = trunk(4.4, 0.17, 0.2, 1.4), crown = [0.2, 4.6, 0];
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, c = [Math.cos(a) * 0.85 + 0.2, 2.9 + i * 0.55, Math.sin(a) * 0.85];
      branch([0.1, c[1] - 0.5, 0], c, 0.07, 0.03, 4);
      blob(leaf, rng, c, [0.85, 0.75, 0.85], 9, 1.0, col, crown);
    }
    void top;
  } else {
    const col = rgb('#3f7336');
    trunk(6.6, 0.24, 0, 1.4);
    for (let i = 0; i < 8; i++) {
      const t = i / 7, y = 1.5 + t * 5.3, r = lerp(1.75, 0.25, t ** 0.9);
      const n = Math.max(5, Math.round(13 * (1 - t * 0.6)));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + i * 0.7, p = [Math.cos(a) * r * 0.72, y + rng.range(-0.12, 0.12), Math.sin(a) * r * 0.72];
        const nn = norm([Math.cos(a), 0.55, Math.sin(a)]), l = rng.range(0.75, 1.1) * lerp(0.75, 1.1, t), w = rng.range(-0.06, 0.06);
        const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x2, y2]) => leaf.vert(p, nn, col.map((q) => q * l), {
          uv: [x2 * 0.5 + 0.5, y2 * 0.5 + 0.5], aCard: [x2 * 0.5, y2 * 0.4, Math.max(0.9, r * 1.25), w],
        }));
        leaf.quad(...v);
      }
    }
  }
  return { wood: wood.build(), leaf: leaf.build() };
}

function makeShrub(kind, seed) {
  const rng = makeRng(seed), b = new Builder({ uv: 2, aCard: 4 });
  const white = [1, 1, 1], crown = [0, 0, 0];
  if (kind === 'gorse') {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7, r = rng.range(0.5, 0.72);
      blob(b, rng, [Math.cos(a) * 0.55 * (i ? 1 : 0), rng.range(0.4, 0.7), Math.sin(a) * 0.55 * (i ? 1 : 0)], [r, r * 0.9, r], 9, 0.95, white, crown, 0.4);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.9, r = rng.range(0.45, 0.7);
      blob(b, rng, [Math.cos(a) * 0.7 * (i ? 1 : 0), 0.22, Math.sin(a) * 0.7 * (i ? 1 : 0)], [r, r * 0.55, r], 8, 0.8, white, crown, 0.5);
    }
  }
  return b.build();
}

/** Ferns, marram grass and reeds: arching ribbons around a centre. */
function makeRosette({ n, len, width, droop, stiff, from, to, seed }) {
  const rng = makeRng(seed), b = new Builder({ aTip: 1 }), c0 = rgb(from), c1 = rgb(to);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rng.range(-0.3, 0.3), l = len * rng.range(0.7, 1.15), r0 = rng.range(0, 0.12);
    const lean = rng.range(0.5, 1) * droop, cs = Math.cos(a), sn = Math.sin(a), seg = 3;
    let prev;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, out = r0 + l * lean * t ** 1.4, y = l * stiff * (t - lean * 0.45 * t * t), w = width * (k === seg ? 0.02 : Math.sin(0.35 + t * 2.5));
      const c = c0.map((v, q) => lerp(v, c1[q], t)), nn = norm([cs * 0.4, 1, sn * 0.4]);
      const L = b.vert([cs * out - sn * w, y, sn * out + cs * w], nn, c, { aTip: t }), R = b.vert([cs * out + sn * w, y, sn * out - cs * w], nn, c, { aTip: t });
      if (prev) b.quad(prev[0], prev[1], R, L);
      prev = [L, R];
    }
  }
  return b.build();
}

/** One batch per 80 m tile, so plants outside the view and the shadow window cost nothing. */
function tiles(list) {
  const m = new Map();
  for (const t of list) {
    const k = `${Math.floor(t.x / 80)}:${Math.floor(t.z / 80)}`;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(t);
  }
  return m;
}

const cache = new Map();
const cached = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

export class Plants {
  constructor(land) {
    this.group = new THREE.Group();
    const M = materials(), rng = makeRng(99);
    const bucket = new Map();
    for (const t of land.trees) {
      const v = t.type === 'oak' || t.type === 'ash' ? rng.int(0, 1) : 0, k = `${t.type}:${v}`;
      if (!bucket.has(k)) bucket.set(k, []);
      bucket.get(k).push(t);
    }
    for (const [k, list] of bucket) {
      const [type, v] = k.split(':');
      const g = cached(`tree-${k}`, () => makeTree(type, 100 + Number(v) * 7 + type.length));
      const ms = list.map((t) => trs(t.x, t.y - 0.1, t.z, 0, type === 'thorn' ? rng.range(-0.35, 0.35) : t.rot, 0, t.scale, t.scale * rng.range(0.9, 1.12), t.scale));
      const cols = list.map((t) => { const l = 0.82 + t.tint * 0.4; return [l * (0.9 + ((t.tint * 7) % 1) * 0.3), l, l * 0.92]; });
      const lm = type === 'spruce' ? M.needle : M.leaf;
      const index = new Map(list.map((t, i) => [t, i]));
      for (const part of tiles(list).values()) {
        const ids = part.map((t) => index.get(t));
        const wood = instanced(g.wood, M.wood, ids.map((i) => ms[i])), leaves = instanced(g.leaf, lm.m, ids.map((i) => ms[i]), ids.map((i) => cols[i]));
        leaves.customDepthMaterial = lm.d;
        leaves.boundingSphere.radius += 2;
        wood.castShadow = leaves.castShadow = wood.receiveShadow = true; // crowns shade themselves through their normals
        this.group.add(wood, leaves);
      }
    }
    const shrubs = (kind, geo, mat, depth, y = 0) => {
      const list = land.shrubs.filter((s) => s.kind === kind);
      if (!list.length) return;
      for (const part of tiles(list).values()) {
        const m = instanced(geo, mat, part.map((s) => trs(s.x, s.y + y, s.z, 0, s.rot, 0, s.scale)),
          part.map(() => { const l = rng.range(0.85, 1.15); return [l, l, l]; }));
        if (depth) m.customDepthMaterial = depth;
        m.castShadow = Boolean(depth);
        // a card would take one shadow value for all of it and flash as the shadow map moves
        m.receiveShadow = !depth;
        m.boundingSphere.radius += 1.5;
        this.group.add(m);
      }
    };
    shrubs('gorse', cached('gorse', () => makeShrub('gorse', 1)), M.gorse.m, M.gorse.d);
    shrubs('heather', cached('heather', () => makeShrub('heather', 2)), M.heather.m, M.heather.d);
    shrubs('tussock', cached('tussock', () => makeRosette({ n: 19, len: 0.72, width: 0.028, droop: 0.75, stiff: 1, from: '#4c7a22', to: '#a9c354', seed: 6 })), M.frond, null);
    shrubs('fern', cached('fern', () => makeRosette({ n: 13, len: 1.0, width: 0.1, droop: 0.9, stiff: 0.95, from: '#3c6a22', to: '#7fae3c', seed: 3 })), M.frond, null);
    shrubs('marram', cached('marram', () => makeRosette({ n: 26, len: 1.0, width: 0.022, droop: 0.55, stiff: 1, from: '#74824a', to: '#cdc583', seed: 4 })), M.frond, null);
    shrubs('reed', cached('reed', () => makeRosette({ n: 20, len: 1.5, width: 0.026, droop: 0.2, stiff: 1, from: '#5c7038', to: '#a9a860', seed: 5 })), M.frond, null);
  }
}
export { materials as plantMaterials };
