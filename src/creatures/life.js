// Everything that lives here besides the flock: hares, seals, puffins, a donkey, the farmer,
// birds, butterflies, rain, and a red-sailed hooker out on the bay.
import * as THREE from 'three';
import { G, patch, shared, FOG_VERTEX_PARS, FOG_FRAGMENT_PARS } from '../gfx/globals.js';
import { Builder, rgb } from '../gfx/geo.js';
import { paintMaterial } from '../world/buildings.js';
import { Land } from '../world/land.js';
import { swellAt } from '../world/shore.js';
import { MOODS } from '../levels/moods.js';
import { SEASONS } from '../levels/seasons.js';
import { Herd, RIGS } from './herd.js';
import { SMALL } from './shade.js';
import * as Bodies from './bodies.js';
import { Birds, LOOKS, soar, updateSoar, Peckers, Swallows, Murmuration } from './birds.js';
import { makeRng, TAU, lerp, clamp, damp, angleDelta, smooth } from '../core.js';

const agent = (x, z, o = {}) => ({ x, y: 0, z, heading: 0, phase: 0, speed: 0, graze: 0, lie: 0, size: 1, hop: 0, look: 1, tint: [1, 1, 1, 0], ...o });

const SOFT = { shadow: false };

export class Life {
  constructor(world) {
    const { land, level } = world, L = level.life || {}, r = (this.r = makeRng(level.seed + 5));
    this.world = world;
    this.land = land;
    this.group = new THREE.Group();
    this.herds = [];
    this.birds = [];
    this.spots = [];   // things worth noticing: { kind, x, y, z }
    this.sounds = [];  // one-frame events for the audio
    const herd = (geo, list, rig, o) => { const h = new Herd(geo, list, RIGS[rig], o); this.herds.push(h); this.group.add(h.mesh); return h; };
    const note = (kind, a) => this.spots.push({ kind, a });

    this.hares = (level.hares || []).map(([x, z]) => agent(x, z, { heading: r() * TAU, state: 'sit', t: r() * 5, y: land.ground(x, z), size: 1.25, hx: x, hz: z }));
    if (this.hares.length) { herd(Bodies.hareBody(), this.hares, 'hare', SOFT); this.hares.forEach((h) => note('hare', h)); }

    if (L.donkey) { this.donkey = agent(...L.donkey, { heading: r() * TAU, graze: 1, y: land.ground(...L.donkey), t: 5 }); herd(Bodies.donkeyBody(), [this.donkey], 'donkey'); note('donkey', this.donkey); }
    if (L.fox) { this.fox = agent(...L.fox, { heading: 1.8, y: land.ground(...L.fox), t: 0, hx: L.fox[0], hz: L.fox[1], size: 1.15 }); herd(Bodies.foxBody(), [this.fox], 'fox', SOFT); note('fox', this.fox); }
    if (L.farmer) { this.farmer = agent(...L.farmer, { heading: Math.PI / 2, y: land.ground(...L.farmer), look: 0.7, size: 1.12 }); herd(Bodies.farmerBody(), [this.farmer], 'still'); }
    if (L.heron) {
      let [x, z] = L.heron;
      for (let k = 0; k < 60 && Math.abs(land.height(x, z) - land.water(x, z) + 0.12) > 0.1; k++) z += land.height(x, z) > land.water(x, z) ? 0.25 : -0.2;
      this.heron = agent(x, z, { y: land.height(x, z), heading: 0.6, size: 1.15, look: 0.5 }); herd(Bodies.heronBody(), [this.heron], 'still'); note('heron', this.heron);
    }
    if (L.seals) {
      this.seals = L.seals.map(([x, z]) => agent(x, z, { heading: r() * TAU, size: r.range(0.95, 1.2), look: 1, bob: r() * 9 }));
      herd(Bodies.sealBody(), this.seals, 'still');
      note('seal', this.seals[0]);
    }
    if (L.puffins && level.coast) {
      this.puffins = [];
      for (let k = 0; k < 4000 && this.puffins.length < L.puffins; k++) {
        const x = r.range(-70, 40), z = r.range(-116, 60), d = level.coast(x, z);
        if (d > 9 || d < 1 || land.slope(x, z) > 0.5 || land.height(x, z) < 12) continue;
        if (this.puffins.length > 2 && !this.puffins.some((p) => Math.hypot(p.x - x, p.z - z) < 9)) continue;
        this.puffins.push(agent(x, z, { y: land.height(x, z), heading: r() * TAU, size: r.range(1.5, 1.75), look: 1, t: r() * 5 }));
      }
      if (this.puffins.length) { herd(Bodies.puffinBody(), this.puffins, 'still', SOFT); note('puffin', this.puffins[0]); }
    }

    const flyers = (look, agents) => { const b = new Birds(LOOKS[look], agents); this.birds.push(b); this.group.add(b.mesh); return b; };
    if (L.gulls) {
      const c = level.coast, pts = [];
      for (let z = -120; z < 110; z += 12) for (let x = -120; x < 120; x += 6) if (c && Math.abs(c(x, z)) < 5) pts.push([x, z, Math.max(9, land.height(x + 4, z) + 7)]);
      this.gulls = soar(L.gulls, pts.length ? pts : [[0, 0, 22]], level.seed);
      flyers('gull', this.gulls);
      note('gull', this.gulls[0]);
    }
    if (L.crows) {
      const pts = [];
      for (let k = 0; k < 400 && pts.length < 7; k++) { const x = r.range(-120, 120), z = r.range(-105, 105); if (land.free(x, z, 4) && land.goalDist(x, z) < 1e6) pts.push([x, z]); }
      this.crows = new Peckers(L.crows, pts, land, { seed: 3, size: 1.25 });
      flyers('crow', this.crows.agents);
      note('crow', this.crows.agents[0]);
    }
    if (L.swallows) { this.swallows = new Swallows(L.swallows, land, level.seed); flyers('swallow', this.swallows.agents); }
    if (L.waders) {
      const pts = [];
      for (let k = 0; k < 4000 && pts.length < 6; k++) { const x = r.range(-60, 60), z = r.range(-60, 24), h = land.height(x, z); if (h > 0.05 && h < 0.4 && pts.every((p) => Math.hypot(p[0] - x, p[1] - z) > 18)) pts.push([x, z]); }
      if (pts.length > 1) { this.waders = new Peckers(L.waders, pts, land, { seed: 4, size: 0.8, spread: 3.5, shore: true }); flyers('wader', this.waders.agents); note('wader', this.waders.agents[0]); }
    }
    if (L.starlings) {
      this.murmur = new Murmuration(L.starlings, -14, land.height(-14, -80) + 27, -112);
      this.group.add(this.murmur.mesh);
      this.murmurSpot = { x: -14, y: 45, z: -112 };
      note('starling', this.murmurSpot);
    }
    if (L.boat) { this.boat = this.#hooker(); this.boat.position.set(L.boat[0], 0, L.boat[1]); this.group.add(this.boat); note('hooker', this.boat.position); }
    if (L.butterflies) this.#butterflies(L.butterflies);
    if (L.seeds) this.#seeds(L.seeds);
    this.#rain();
    this.#snow();
    this.#leaves();
    this.time = 0;
    /** Who gets a soft shadow of its own (shade.js) instead of a sharp one that jumps along with every hop. */
    this.walkers = [[this.hares, SMALL.hare], [this.fox && [this.fox], SMALL.fox], [this.puffins, SMALL.puffin], [this.crows?.agents, SMALL.bird], [this.waders?.agents, SMALL.bird]].flatMap(([list, k]) => (list || []).map((a) => ({ a, k })));
  }

  /** Galway hooker: black hull, tan sails. */
  #hooker() {
    const b = new Builder({ aGlow: 1 }), hull = rgb('#1b1d21'), deck = rgb('#8d6a45'), sail = rgb('#a5492e'), n = 14, rows = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(-5.5, 5.5, t), w = 1.75 * Math.sin(Math.PI * clamp(t * 0.9 + 0.1)) ** 0.6, top = 1.35 + 0.9 * (t - 0.45) ** 2 * 3;
      rows.push(Array.from({ length: 7 }, (_, j) => { const a = (j / 6) * Math.PI, z = Math.cos(a) * w, y = top - Math.sin(a) * (top + 0.6); return b.vert([x, y, z], [0, 0.2, Math.sign(z) || 0], j === 0 || j === 6 ? rgb('#e6dfcf') : hull); }));
    }
    for (let i = 0; i < n; i++) { for (let j = 0; j < 6; j++) b.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]); }
    b.box(-4.6, 1.0, -1.1, 4.4, 1.15, 1.1, deck);
    b.tube([[0.8, 1, 0, 0.13], [0.6, 11, 0, 0.07]], 6, deck);
    b.tube([[5, 2, 0, 0.09], [9, 2.9, 0, 0.05]], 5, deck);
    const cloth = (pts, bulge) => {
      const seg = 7, g = [];
      for (let i = 0; i <= seg; i++) { const row = []; for (let j = 0; j <= seg; j++) { const u = i / seg, v = j / seg; const q = [0, 1].map((c) => lerp(lerp(pts[0][c], pts[1][c], u), lerp(pts[3][c], pts[2][c], u), v)); row.push(b.vert([q[0], q[1], Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9 + 0.2) * bulge], [0.2, 0.1, 1], sail.map((c) => c * (0.82 + 0.3 * u)))); } g.push(row); }
      for (let i = 0; i < seg; i++) for (let j = 0; j < seg; j++) b.quad(g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]);
    };
    cloth([[-5.6, 2.2], [0.6, 2.2], [0.6, 8.4], [-3.4, 11.6]], 1.1);
    cloth([[1.0, 2.4], [5.1, 2.4], [0.8, 9.6], [0.8, 9.6]], 0.7);
    cloth([[4.4, 3.0], [8.8, 3.0], [0.8, 10.6], [0.8, 10.6]], 0.6);
    const m = new THREE.Mesh(b.build(), paintMaterial());
    m.scale.setScalar(1.25);
    const g = new THREE.Group();
    g.add(m);
    return g;
  }

  #butterflies(n) {
    const g = new THREE.InstancedBufferGeometry(), r = this.r, o = new Float32Array(n * 4).map(() => r());
    g.setAttribute('position', new THREE.Float32BufferAttribute([0.02, 0, 0, -0.02, 0, 0, 0.07, 0, 0.13, -0.02, 0, 0, -0.07, 0, 0.1, 0.07, 0, 0.13, 0.02, 0, 0, 0.07, 0, -0.13, -0.02, 0, 0, -0.02, 0, 0, 0.07, 0, -0.13, -0.07, 0, -0.1], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(12).fill([0, 1, 0]).flat(), 3));
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(o, 4));
    g.instanceCount = n;
    const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'butterfly', {
      uniforms: { tHeight: this.world.ground.uniforms.tHeight },
      vPars: 'attribute vec4 aOff; uniform sampler2D tHeight; varying vec3 vCol;',
      vBegin: /* glsl */ `
        float t = uTime*0.5 + aOff.w*50.0;
        vec2 b = aOff.xy + 0.012*vec2(sin(t*0.7 + aOff.z*9.0) + 0.5*sin(t*1.9), cos(t*0.6) + 0.5*cos(t*2.3 + aOff.z*5.0));
        vec2 gp = uFocus.xz + (fract(b - uFocus.xz/60.0 + 0.5) - 0.5)*60.0;
        float fl = sin(uTime*(13.0 + aOff.z*5.0) + aOff.w*30.0);
        vec3 p = position*1.25; p.y += abs(p.z)*fl*1.1; float a = t*1.3 + aOff.z*6.28; p.xz = mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
        transformed = p + vec3(gp.x, textureLod(tHeight, gp/384.0 + 0.5, 0.0).r + 0.75 + 0.35*sin(t*2.1) + 0.06*fl, gp.y);
        vCol = aOff.z < 0.4 ? vec3(0.92,0.90,0.80) : (aOff.z < 0.7 ? vec3(0.22,0.42,0.86) : vec3(0.90,0.42,0.08));`,
      fPars: 'varying vec3 vCol;', fColor: 'diffuseColor.rgb = vCol;',
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.flutter = mesh;
  }

  /** Dandelion clocks sailing by on the wind. */
  #seeds(n) {
    const g = new THREE.InstancedBufferGeometry(), r = this.r;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(n * 3).map(() => r()), 3));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: shared({ tHeight: this.world.ground.uniforms.tHeight }), transparent: true, depthWrite: false, defines: { USE_FOG: 1 },
      vertexShader: `${FOG_VERTEX_PARS}
        attribute vec3 aOff; uniform sampler2D tHeight; varying vec2 vP; varying float vA;
        void main(){
          float S = 56.0, t = uWindT;
          vec2 b = aOff.xy + uWind.xy*t*(0.035 + 0.02*aOff.z) + 0.02*vec2(sin(t*0.9 + aOff.z*40.0), cos(t*0.7 + aOff.x*40.0));
          vec2 q = fract(b - uFocus.xz/S + 0.5) - 0.5, gp = uFocus.xz + q*S;
          float y = textureLod(tHeight, gp/384.0 + 0.5, 0.0).r + 0.6 + 2.8*(0.5 + 0.5*sin(t*0.35 + aOff.z*50.0))*fract(aOff.z*7.0 + 0.2);
          vWPos = vec3(gp.x, y, gp.y); vP = position.xy;
          vA = smoothstep(0.5, 0.38, max(abs(q.x), abs(q.y)));
          vec4 mv = viewMatrix*vec4(vWPos, 1.0); mv.xy += position.xy*(0.055 + 0.04*aOff.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `#include <common>
        ${FOG_FRAGMENT_PARS}
        varying vec2 vP; varying float vA;
        void main(){ float d = length(vP), a = atan(vP.y, vP.x);
          float k = smoothstep(1.0, 0.75, d)*(0.35 + 0.65*step(0.2, sin(a*9.0)))*smoothstep(0.1, 0.5, d) + smoothstep(0.3, 0.1, d);
          gl_FragColor = vec4(mix(vec3(0.95, 0.95, 0.9)*(0.55 + 0.4*uSunCol), uFogCol, 0.15), k*vA*0.75);
          #include <colorspace_fragment>
        }`,
    });
    this.seeds = new THREE.Mesh(g, m);
    this.seeds.frustumCulled = false;
    this.seeds.renderOrder = 7;
    this.group.add(this.seeds);
  }

  #rain() {
    if (!this.world.level.moods.some((m) => MOODS[m].rain)) return;
    const n = 1500, g = new THREE.InstancedBufferGeometry(), r = this.r, o = new Float32Array(n * 3).map(() => r());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(o, 3));
    g.instanceCount = n;
    this.rainU = shared({ uRain: { value: 0 } });
    const m = new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: { USE_FOG: 1 },
      vertexShader: `${FOG_VERTEX_PARS}
        attribute vec3 aOff; varying float vA; varying float vN;
        void main(){
          vec3 S = vec3(52.0, 26.0, 52.0); vec3 fall = vec3(uWind.x*uWind.z*0.22, -1.0, uWind.y*uWind.z*0.22);
          vec3 c = vec3(uFocus.x, uFocus.y + 10.0, uFocus.z); c.xz += normalize(cameraPosition.xz - uFocus.xz)*8.0;
          vec3 p = c + (fract(aOff + fall*uTime*0.85*vec3(0.5,1.0,0.5)*(0.9+0.2*aOff.x) - c/S + 0.5) - 0.5)*S;
          vec4 mv = viewMatrix*vec4(p,1.0); vec4 tip = viewMatrix*vec4(p - fall*1.1, 1.0);
          vec2 d = normalize(tip.xy - mv.xy); vec4 q = mix(mv, tip, position.y); q.xy += vec2(-d.y, d.x)*position.x*0.013;
          vA = position.y; vN = smoothstep(4.0, 12.0, -mv.z); vWPos = p; gl_Position = projectionMatrix*q; }`,
      fragmentShader: `#include <common>
        ${FOG_FRAGMENT_PARS}
        varying float vA; varying float vN; uniform float uRain;
        void main(){ gl_FragColor = vec4(mix(uFogCol, vec3(1.0), 0.5), 0.34*uRain*vN*(1.0-vA));
          #include <colorspace_fragment>
        }`,
    });
    this.rain = new THREE.Mesh(g, m);
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 8;
    this.group.add(this.rain);
  }

  /** Slow, heavy flakes. */
  #snow() {
    if (!SEASONS[this.world.level.season]?.snow) return;
    const n = 900, r = this.r, g = this.#quads(n, 3, () => [r(), r(), r()]);
    this.snowU = shared({ uFall: { value: 0 } });
    const m = new THREE.ShaderMaterial({
      uniforms: this.snowU, transparent: true, depthWrite: false, defines: { USE_FOG: 1 },
      vertexShader: `${FOG_VERTEX_PARS}
        attribute vec3 aOff; varying vec2 vP; varying float vA; uniform float uFall;
        void main(){
          vec3 S = vec3(56.0, 24.0, 56.0), c = vec3(uFocus.x, uFocus.y + 9.0, uFocus.z); c.xz += normalize(cameraPosition.xz - uFocus.xz)*8.0;
          float sp = 0.75 + 0.5*aOff.x;
          vec3 o = vec3(uWind.x*uWindT*0.030, -uTime*0.052*sp, uWind.y*uWindT*0.030) + 0.012*vec3(sin(uTime*0.8 + aOff.y*40.0), 0.0, cos(uTime*0.7 + aOff.x*40.0));
          vec3 p = c + (fract(aOff + o - c/S + 0.5) - 0.5)*S;
          vec4 mv = viewMatrix*vec4(p, 1.0); vP = position.xy; mv.xy += position.xy*(0.045 + 0.05*aOff.z);
          vA = step(aOff.y, uFall*0.9 + 0.1)*smoothstep(3.0, 12.0, -mv.z)*smoothstep(0.0, 0.1, uFall); vWPos = p; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `#include <common>
        ${FOG_FRAGMENT_PARS}
        varying vec2 vP; varying float vA;
        void main(){ gl_FragColor = vec4(mix(uFogCol, vec3(1.0), 0.72), smoothstep(1.0, 0.25, length(vP))*vA*0.85);
          #include <colorspace_fragment>
        }`,
    });
    this.flakes = new THREE.Mesh(g, m);
    this.flakes.frustumCulled = false;
    this.flakes.renderOrder = 8;
    this.group.add(this.flakes);
  }

  #quads(n, size, fn) {
    const g = new THREE.InstancedBufferGeometry(), o = new Float32Array(n * size);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < n; i++) o.set(fn(i), i * size);
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(o, size));
    g.instanceCount = n;
    return g;
  }

  /** Leaves in autumn, petals in spring: every tree lets go of its own, and the wind carries them off. */
  #leaves() {
    const year = SEASONS[this.world.level.season], fall = year?.fall;
    if (!fall) return;
    const land = this.land, r = this.r, H = { oak: 5.6, beech: 5.6, ash: 4.8, birch: 4.8, thorn: 2.4, rowan: 3.9, apple: 3 }, R = { oak: 3.2, beech: 3.2, ash: 2, birch: 1.3, thorn: 1.8, rowan: 1.8, apple: 1.8 };
    const trees = land.trees.filter((t) => fall.types.includes(t.type)), n = Math.min(2600, trees.length * fall.per);
    if (!n) return;
    const cols = [], c = new THREE.Color();
    const g = this.#quads(n, 4, (i) => {
      const t = trees[i % trees.length], a = r() * TAU, q = Math.sqrt(r()) * R[t.type] * t.scale;
      c.set(r.pick(fall.cols || year.leaves[t.type])).multiplyScalar(r.range(0.8, 1.2));
      cols.push(c.r, c.g, c.b);
      return [t.x + Math.cos(a) * q, t.y + H[t.type] * t.scale * r.range(0.75, 1.1), t.z + Math.sin(a) * q, r()];
    });
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(cols), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(4).fill([0, 1, 0]).flat(), 3));
    const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'falling', {
      uniforms: { tHeight: this.world.ground.uniforms.tHeight, uDrift: { value: new THREE.Vector2(fall.drift, fall.size) } },
      vPars: 'attribute vec4 aOff; attribute vec3 aCol; varying vec3 vCol; varying vec2 vP; uniform sampler2D tHeight; uniform vec2 uDrift;',
      vBegin: /* glsl */ `
        float life = 9.0 + 7.0*fract(aOff.w*17.0), t = fract(aOff.w*31.0 + uTime/life), f = min(1.0, t*1.22);
        float ph = aOff.w*60.0 + uTime*(1.4 + aOff.w);
        vec2 q = aOff.xz + uWind.xy*uDrift.x*f*f*(0.45 + fract(aOff.w*7.0)) + vec2(sin(ph), cos(ph*0.8))*0.5*(1.0 - step(0.999, f));
        float gh = textureLod(tHeight, q/384.0 + 0.5, 0.0).r + 0.07, y = mix(aOff.y, gh, f*f*(1.6 - 0.6*f)) + 0.25*sin(ph*1.3)*(1.0 - f);
        // tumbling on the way down, flat once it has landed
        float a = f < 1.0 ? ph*1.2 : 0.15, b = aOff.w*50.0;
        float s = uDrift.y*(0.85 + uFocus.w*0.008)*smoothstep(0.0, 0.05, t)*smoothstep(1.0, 0.95, t);
        vec3 k = vec3(position.x, 0.0, position.y*0.62)*s;
        k = vec3(k.x*cos(a) , k.x*sin(a) , k.z); k.xz = mat2(cos(b), -sin(b), sin(b), cos(b))*k.xz;
        transformed = vec3(q.x, max(y, gh), q.y) + k; vCol = aCol; vP = position.xy;`,
      fPars: 'varying vec3 vCol; varying vec2 vP;',
      fColor: 'if (abs(vP.y) > 1.0 - vP.x*vP.x) discard; diffuseColor.rgb = vCol*(1.0 - 0.25*step(abs(vP.y), 0.12));',
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.falling = mesh;
  }

  update(dt, dog, flock, finished, eye) {
    this.time += dt;
    this.sounds.length = 0;
    const land = this.land, r = this.r, o = {};
    for (const h of this.hares) {
      const d = Math.hypot(h.x - dog.x, h.z - dog.z);
      h.t -= dt;
      if (h.state !== 'run' && d < 13 && dog.speed > 0.6) { h.state = 'run'; h.t = r.range(2.5, 4); h.away = Math.atan2(h.z - dog.z, h.x - dog.x) + r.range(-0.5, 0.5); }
      if (h.state === 'run') {
        const zig = Math.sin(this.time * 2.3 + h.hx) * 0.7;
        Land.field(land.dogField, h.x, h.z, o);
        const hop = Land.field(land.hopField, h.x, h.z, {});
        const f = o.d < hop.d ? o : hop;
        let want = h.away + zig;
        if (f.d < 3) want = Math.atan2(f.gz + Math.sin(want) * 0.6, f.gx + Math.cos(want) * 0.6);
        h.heading += angleDelta(h.heading, want) * damp(6, dt);
        h.speed = lerp(h.speed, h.t < 0 ? 0 : 7.5, damp(4, dt));
        if (h.t < 0 && h.speed < 0.4) { h.state = 'sit'; h.t = r.range(3, 8); }
      } else {
        h.speed = lerp(h.speed, h.state === 'hop' ? 1.3 : 0, damp(5, dt));
        if (h.t < 0) { h.state = r() < 0.45 ? 'hop' : 'sit'; h.t = h.state === 'hop' ? r.range(0.6, 1.6) : r.range(2, 7); h.heading += r.range(-1.4, 1.4); }
      }
      const nx = h.x + Math.cos(h.heading) * h.speed * dt, nz = h.z + Math.sin(h.heading) * h.speed * dt;
      if (Land.field(land.sheepField, nx, nz, o).d > 0.3) { h.x = nx; h.z = nz; } else h.heading += 2 * dt * 3;
      h.phase += h.speed * dt * 1.9 + (h.speed > 0.2 ? dt * 3 : 0);
      h.hop = Math.abs(Math.sin(h.phase)) * 0.055 * Math.min(4.5, h.speed);
      h.graze = lerp(h.graze, h.state === 'sit' && h.t > 2 && d > 18 ? 1 : 0, damp(3, dt));
      h.y = land.ground(h.x, h.z);
    }
    const k = this.donkey;
    if (k) { k.t -= dt; if (k.t < 0) { k.up = !k.up; k.t = r.range(4, 11); if (k.up && r() < 0.3) this.sounds.push({ type: 'donkey', a: k }); } k.graze = lerp(k.graze, k.up ? 0 : 1, damp(1.2, dt)); }
    const f = this.fox;
    if (f) { // trots its evening round, keeps its distance
      const a = this.time * 0.11, tx = f.hx + Math.cos(a) * 16, tz = f.hz + Math.sin(a * 2) * 9, near = Math.hypot(f.x - dog.x, f.z - dog.z) < 22;
      const want = near ? Math.atan2(f.z - dog.z, f.x - dog.x) : Math.atan2(tz - f.z, tx - f.x), sp = near ? 5 : Math.hypot(tx - f.x, tz - f.z) > 1 ? 1.6 : 0;
      f.heading += angleDelta(f.heading, want) * damp(3, dt); f.speed = lerp(f.speed, sp, damp(3, dt)); f.phase += f.speed * dt * 3.4;
      const nx = f.x + Math.cos(f.heading) * f.speed * dt, nz = f.z + Math.sin(f.heading) * f.speed * dt;
      if (Land.field(land.dogField, nx, nz, o).d > 0.5) { f.x = nx; f.z = nz; }
      f.y = land.ground(f.x, f.z);
    }
    for (const s of this.seals || []) {
      const h = land.height(s.x, s.z), t = this.time + s.bob;
      s.y = h > -0.15 ? h : -0.2 + swellAt(s.x, s.z, G.uTime.value) * 0.8 - smooth(0.75, 1, Math.sin(t * 0.13)) * 0.9;
      s.pitch = h > -0.15 ? 0 : 0.18;
      s.heading += Math.sin(t * 0.21) * dt * 0.12;
    }
    for (const p of this.puffins || []) { p.t -= dt; if (p.t < 0) { p.t = r.range(1, 6); p.heading += r.range(-0.9, 0.9); p.hopV = r() < 0.4 ? 1.6 : 0; } p.hop = Math.max(0, p.hop + (p.hopV || 0) * dt); p.hopV = p.hop > 0 ? p.hopV - 9 * dt : 0; }
    if (this.farmer) { this.farmer.heading = lerp(this.farmer.heading, Math.atan2(dog.z - this.farmer.z, dog.x - this.farmer.x), damp(1, dt)); }
    for (const g of this.gulls || []) {
      updateSoar(g, dt, this.time);
      let up = land.height(g.x, g.z) + 6;
      if (eye) up = Math.max(up, lerp(g.y, eye.y + 5, smooth(30, 13, Math.hypot(g.x - eye.x, g.z - eye.z)))); // over the camera, not right past it
      g.floor = lerp(g.floor ?? 0, Math.max(0, up - g.y), damp(1.2, dt)); g.y += g.floor;
    }
    for (const p of [this.crows, this.waders]) if (p) { p.update(dt, dog, flock); if (p.took) this.sounds.push({ type: 'flutter', a: p.agents[0], crow: p === this.crows }); }
    if (this.murmur) this.murmur.uniforms.uOn.value = smooth(0.35, 0.75, this.world.mood);
    if (this.boat) { const b = this.boat, c = this.world.level.coast;
      // tacks up and down the bay, well clear of the rocks
      const way = (this.tack ??= 1), nx = b.position.x + way * 30;
      if (Math.abs(nx) > 270 || (c && c(nx, b.position.z) > -14)) this.tack = -way;
      this.course = lerp(this.course ?? 0, this.tack > 0 ? 0 : Math.PI, damp(0.16, dt));
      b.position.x += Math.cos(this.course) * dt * 0.8; b.position.z -= Math.sin(this.course) * dt * 0.8 * this.tack;
      // rides the same swell the water shows
      const T = G.uTime.value, X = b.position.x, Z = b.position.z, y = (u) => swellAt(X + Math.cos(this.course) * u, Z - Math.sin(this.course) * u, T);
      b.rotation.set(Math.sin(this.time * 0.7) * 0.05 + 0.12, this.course, clamp((y(4) - y(-4)) / 8, -0.2, 0.2)); b.position.y = y(0) - 0.25; }
    if (this.rain) { const v = this.world.sky.now.rain; this.rainU.uRain.value = v; this.rain.visible = v > 0.02; }
    if (this.flakes) { const v = this.world.sky.now.flakes; this.snowU.uFall.value = v; this.flakes.visible = v > 0.02; }
    const dry = this.world.sky.now.rain < 0.3;
    if (this.flutter) this.flutter.visible = dry;
    if (this.seeds) this.seeds.visible = dry;
    if (this.swallows) this.swallows.update(dt, flock, this.time);
    for (const h of this.herds) h.update();
    for (const b of this.birds) b.sync();
    void finished; void G;
  }
}
