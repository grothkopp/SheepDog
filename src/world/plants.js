// Trees, shrubs and ferns. Crowns are clouds of camera-facing leaf cards that share the
// normals of a few big blobs, which gives the soft, hand-painted volume.
import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { Builder, rgb, instanced, trs, norm } from '../gfx/geo.js';
import { makeFoliageTexture } from '../gfx/textures.js';
import { makeRng, TAU, lerp } from '../core.js';
import { SEASONS } from '../levels/seasons.js';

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
const cards = new Map();
function materials(year) {
  const card = (kind, key, extra, look) => {
    if (cards.has(key)) return cards.get(key);
    const map = makeFoliageTexture(kind, look), low = kind === 'gorse' || kind === 'heather' || kind === 'hedge';
    const m = patch(new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, alphaToCoverage: true, ...KEEP_ALPHA, vertexColors: true, side: THREE.DoubleSide }), key, {
      vPars: CARD_VPARS, vBegin: CARD_BEGIN, vProject: CARD_PROJECT,
      fPars: 'varying float vShade; uniform vec3 uHero;',
      fColor: (low ? LOW_FADE : HERO_FADE) + (extra || ''),
      fNormal: 'normal = normalize(vNormal);', snow: kind === 'twig' ? 0.5 : 0.85,
    });
    m.defines = { WRAP: '0.45' };
    if (low) m.defines.UPRIGHT = '';
    const d = patch(new THREE.MeshDepthMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide }), `${key}-depth`, {
      vPars: CARD_VPARS, vBegin: CARD_BEGIN, vProject: CARD_PROJECT,
    });
    if (m.defines.UPRIGHT === '') d.defines = { UPRIGHT: '' };
    const made = { m, d };
    cards.set(key, made);
    return made;
  };
  const leafy = 'diffuseColor.rgb *= 0.86 + 0.28*vShade;';
  mats ||= {
    leaf: card('leaf', 'card-leaf', leafy),
    needle: card('needle', 'card-needle', leafy),
    twig: card('twig', 'card-twig', leafy),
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
        diffuseColor.rgb *= 0.62 + 0.75*bk;`, snow: 0.9,
    }),
    frond: patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'frond', {
      vPars: 'attribute float aTip;',
      vBegin: /* glsl */ `
        vec4 wp0 = instanceMatrix*vec4(position,1.0);
        vec2 sw = swayAt(wp0.xz, position.x*5.0);
        transformed.xz += sw*aTip*aTip*0.34;`,
      fNormal: 'normal = normalize(vNormal);', snow: 0.45,
    }),
  };
  return {
    ...mats,
    gorse: card('gorse', `card-gorse${year.gorse}`, 'diffuseColor.rgb *= 0.92;', year.gorse),
    heather: card('heather', `card-heather-${year.heather}`, 'diffuseColor.rgb *= 0.98;', year.heather),
    hedge: card('hedge', `card-hedge-${year.hedge}`, leafy, year.hedge),
  };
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

function makeTree(type, seed, fruit) {
  const rng = makeRng(seed), wood = new Builder(), leaf = new Builder({ uv: 2, aCard: 4 });
  const bark = rgb({ oak: '#5c5446', ash: '#6f675a', thorn: '#5a4d42', spruce: '#54402f', birch: '#c9c6ba', rowan: '#77706a', beech: '#8b8a84', apple: '#66584a' }[type]);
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
  if (type === 'oak' || type === 'beech') {
    const col = [1, 1, 1], top = trunk(2.9, 0.62, 0.25, 2.1), crown = [0.2, 5.4, 0];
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
  } else if (type === 'ash' || type === 'rowan' || type === 'apple') {
    const col = [1, 1, 1], low = type === 'apple' ? 0.62 : type === 'rowan' ? 0.8 : 1, top = trunk(2.6 * low, 0.32 * low, 0.15), crown = [0, 4.6 * low, 0];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + rng.range(-0.4, 0.4), c = [Math.cos(a) * 1.25, rng.range(3.3, 4.6) * low, Math.sin(a) * 1.25], r = rng.range(1.0, 1.35) * (low < 1 ? 0.85 : 1);
      branch(top, c, 0.16, 0.05, 5);
      blob(leaf, rng, c, [r, r * 0.9, r], 11, 1.35, col, crown);
    }
    blob(leaf, rng, [0.1, 5.7 * low, 0], [1.35, 1.3 * low, 1.35], 19, 1.35, col, crown, 0.7);
  } else if (type === 'thorn') {
    // hawthorn, combed eastwards by the Atlantic wind
    const col = [1, 1, 1], top = trunk(1.7, 0.2, 0.75), crown = [1.7, 2.2, 0];
    for (let i = 0; i < 5; i++) {
      const t = i / 4, c = [0.55 + t * 2.3, 2.35 + t * 0.55 + rng.range(-0.15, 0.2), rng.range(-0.75, 0.75)], r = lerp(0.8, 1.02, Math.sin(t * Math.PI)) * (t > 0.8 ? 0.75 : 1);
      branch(top, c, 0.12, 0.04, 5);
      blob(leaf, rng, c, [r * 1.25, r * 0.6, r], 14, 0.98, col, crown, 0.45);
    }
  } else if (type === 'birch') {
    const col = [1, 1, 1], top = trunk(4.4, 0.17, 0.2, 1.4), crown = [0.2, 4.6, 0];
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, c = [Math.cos(a) * 0.85 + 0.2, 2.9 + i * 0.55, Math.sin(a) * 0.85];
      branch([0.1, c[1] - 0.5, 0], c, 0.07, 0.03, 4);
      blob(leaf, rng, c, [0.85, 0.75, 0.85], 9, 1.0, col, crown);
    }
    void top;
  } else {
    const col = [1, 1, 1];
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
  if (fruit) for (let i = 0; i < (type === 'rowan' ? 46 : 26); i++) {
    const a = i * 2.4, u = rng.range(-0.3, 0.9), q = Math.sqrt(1 - u * u), k = type === 'rowan' ? [0.1, 3.9, 2.3, 1.7] : [0.1, 3.0, 2.3, 1.3], c = rgb(fruit), r = type === 'rowan' ? 0.16 : 0.12;
    const p = [k[0] + Math.cos(a) * q * k[2], k[1] + u * k[3], Math.sin(a) * q * k[2]];
    wood.tube([[p[0], p[1] - r, p[2], 0.02], [p[0], p[1], p[2], r], [p[0], p[1] + r, p[2], 0.02]], 5, c);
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

/** Flowers and other small plants big enough to have a shape of their own. */
const BLOOMS = {
  foxglove: { n: 3, h: 1.35, stem: '#5a7a34', leaf: 7, leafCol: '#5c8038', tops: 9, along: 0.55, r: 0.085, col: ['#c04a94', '#d978b4', '#e8a8cc'] },
  daffodil: { n: 7, h: 0.5, stem: '#5a8a2c', leaf: 9, leafCol: '#5f9434', tops: 1, r: 0.1, col: ['#ffd91c', '#ffec70'] },
  iris: { n: 5, h: 0.95, stem: '#4c7a34', leaf: 14, leafCol: '#4f8038', tops: 2, along: 0.12, r: 0.12, col: ['#f4c81c', '#ffe04a'] },
  thistle: { n: 4, h: 0.95, stem: '#6a7c54', leaf: 8, leafCol: '#74886a', tops: 1, r: 0.09, col: ['#a050a8', '#b468bc'] },
  poppy: { n: 6, h: 0.6, stem: '#6a8a3c', leaf: 5, leafCol: '#6c8c44', tops: 1, r: 0.1, col: ['#e02c14', '#f04a22'] },
  montbretia: { n: 9, h: 0.75, stem: '#8a6a2c', leaf: 14, leafCol: '#6c9a34', tops: 4, along: 0.3, r: 0.06, col: ['#f06a14', '#ff8a1c'] },
  thrift: { n: 16, h: 0.26, stem: '#6a8450', leaf: 12, leafCol: '#5f7c48', tops: 1, r: 0.055, col: ['#f284b4', '#f8a8cc'], wide: 0.34 },
  primrose: { n: 10, h: 0.18, stem: '#7aa040', leaf: 9, leafCol: '#5c8c34', tops: 1, r: 0.055, col: ['#f8f0a0', '#fff6c0'], wide: 0.22 },
  cotton: { n: 9, h: 0.55, stem: '#8a8a50', leaf: 8, leafCol: '#84864a', tops: 1, r: 0.07, col: ['#ffffff', '#f4f2ea'], wide: 0.3 },
  toadstool: { n: 4, h: 0.26, stem: '#efe6d2', leaf: 0, tops: 1, r: 0.13, col: ['#c8281c', '#d8402a'], wide: 0.4, cap: 1 },
  dock: { n: 5, h: 1.0, stem: '#7a4a28', leaf: 6, leafCol: '#6c7c34', tops: 8, along: 0.5, r: 0.05, col: ['#8a3c1c', '#a04c24'] },
};
function makeBloom({ n, h, stem, leaf, leafCol, tops, along = 0, r, col, wide = 0.16, cap, seed = 5 }) {
  const rng = makeRng(seed + n * 7), b = new Builder({ aTip: 1 }), sc = rgb(stem), lc = rgb(leafCol || stem);
  for (let i = 0; i < leaf; i++) {
    const a = (i / leaf) * TAU + rng(), l = h * rng.range(0.4, 0.75), cs = Math.cos(a), sn = Math.sin(a), w = 0.03 + h * 0.018, o = wide * 0.4;
    const k = rng.range(0.8, 1.15), nn = norm([cs * 0.4, 1, sn * 0.4]), P = (d, y, s, t) => b.vert([cs * d - sn * w * s, y, sn * d + cs * w * s], nn, lc.map((v) => v * k * (0.7 + 0.5 * t)), { aTip: t });
    const p = [P(o, 0, 1, 0), P(o, 0, -1, 0), P(o + l * 0.35, l * 0.62, -1, 0.6), P(o + l * 0.35, l * 0.62, 1, 0.6), P(o + l * 0.75, l * 0.7, 0, 1)];
    b.quad(p[0], p[1], p[2], p[3]); b.tri(p[3], p[2], p[4]);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = wide * Math.sqrt((i + 0.3) / n), H = h * rng.range(0.72, 1.08), lean = rng.range(0.05, 0.16) * h * (cap ? 0 : 1);
    const at = (t) => [Math.cos(a) * (d + lean * t * t), H * t, Math.sin(a) * (d + lean * t * t)];
    const w = cap ? 0.035 : 0.012, p0 = at(0), p1 = at(1), nn = [0, 1, 0];
    b.quad(b.vert([p0[0] - w, 0, p0[2]], nn, sc, { aTip: 0 }), b.vert([p0[0] + w, 0, p0[2]], nn, sc, { aTip: 0 }), b.vert([p1[0] + w, p1[1], p1[2]], nn, sc, { aTip: 1 }), b.vert([p1[0] - w, p1[1], p1[2]], nn, sc, { aTip: 1 }));
    for (let k = 0; k < tops; k++) { // a little six-sided gem for every blossom
      const t = 1 - (tops > 1 ? (k / (tops - 1)) * along : 0), c = at(t), q = r * (1 - (tops > 2 ? (1 - k / tops) * 0.45 : 0)) * rng.range(0.85, 1.15), cc = rgb(rng.pick(col)), tw = rng() * TAU, side = tops > 2 ? q * 0.7 : 0;
      const m = [c[0] + Math.cos(tw) * side, c[1], c[2] + Math.sin(tw) * side], ring = [];
      const top = b.vert([m[0], m[1] + q * (cap ? 0.75 : 0.55), m[2]], [0, 1, 0], cc.map((v) => v * 1.1), { aTip: t }), low = b.vert([m[0], m[1] - q * (cap ? 0.05 : 0.8), m[2]], [0, -0.4, 0], cc.map((v) => v * 0.55), { aTip: t });
      for (let s = 0; s < 5; s++) { const z = tw + (s / 5) * TAU; ring.push(b.vert([m[0] + Math.cos(z) * q, m[1], m[2] + Math.sin(z) * q], norm([Math.cos(z), 0.5, Math.sin(z)]), cc.map((v) => v * 0.9), { aTip: t })); }
      for (let s = 0; s < 5; s++) { const e = (s + 1) % 5; b.tri(top, ring[e], ring[s]); b.tri(low, ring[s], ring[e]); }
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
    const year = SEASONS[land.level.season || 'summer'], M = materials(year), rng = makeRng(99);
    const bucket = new Map();
    for (const t of land.trees) {
      const v = t.type === 'oak' || t.type === 'ash' || t.type === 'beech' ? rng.int(0, 1) : 0, k = `${t.type}:${v}`;
      if (!bucket.has(k)) bucket.set(k, []);
      bucket.get(k).push(t);
    }
    for (const [k, list] of bucket) {
      const [type, v] = k.split(':'), fruit = year.litter && { rowan: '#d8301c', apple: '#c8402a' }[type];
      const tones = (year.leaves[type] || year.leaves.ash).map((h) => rgb(h));
      const g = cached(`tree-${k}-${fruit}`, () => makeTree(type, 100 + Number(v) * 7 + type.length, fruit));
      const ms = list.map((t) => trs(t.x, t.y - 0.1, t.z, 0, type === 'thorn' ? rng.range(-0.35, 0.35) : t.rot, 0, t.scale, t.scale * rng.range(0.9, 1.12), t.scale));
      const cols = list.map((t) => { const l = 0.82 + t.tint * 0.4, c = tones[Math.floor(t.tint * 97) % tones.length]; return [c[0] * l * (0.9 + ((t.tint * 7) % 1) * 0.3), c[1] * l, c[2] * l * 0.92]; });
      const lm = type === 'spruce' ? M.needle : year.bare?.includes(type) ? M.twig : M.leaf;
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
    shrubs('hedge', cached('hedge', () => makeShrub('gorse', 7)), M.hedge.m, M.hedge.d);
    shrubs('heather', cached('heather', () => makeShrub('heather', 2)), M.heather.m, M.heather.d);
    shrubs('tussock', cached(`tussock${year.tussock}`, () => makeRosette({ n: 19, len: 0.72, width: 0.028, droop: 0.75, stiff: 1, from: year.tussock[0], to: year.tussock[1], seed: 6 })), M.frond, null);
    shrubs('fern', cached(`fern${year.fern}`, () => makeRosette({ n: 13, len: 1.0, width: 0.1, droop: 0.9, stiff: 0.95, from: year.fern[0], to: year.fern[1], seed: 3 })), M.frond, null);
    shrubs('marram', cached('marram', () => makeRosette({ n: 26, len: 1.0, width: 0.022, droop: 0.55, stiff: 1, from: '#74824a', to: '#cdc583', seed: 4 })), M.frond, null);
    shrubs('reed', cached('reed', () => makeRosette({ n: 20, len: 1.5, width: 0.026, droop: 0.2, stiff: 1, from: '#5c7038', to: '#a9a860', seed: 5 })), M.frond, null);
    for (const kind of Object.keys(BLOOMS)) shrubs(kind, cached(kind, () => makeBloom(BLOOMS[kind])), M.frond, null);
  }
}
export { materials as plantMaterials };
