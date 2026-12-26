// Sea, streams and loughs. Hand-written shaders that still use the shared mist and grading.
import * as THREE from 'three';
import { shared, FOG_VERTEX_PARS, FOG_FRAGMENT_PARS } from '../gfx/globals.js';
import { glsl } from '../gfx/geo.js';
import { makeRng, smooth } from '../core.js';
import { makeFoamTexture, makePuffTexture } from '../gfx/textures.js';
import { SIZE, HALF } from './land.js';
import { SWELL, shoreMap, sprayPoints } from './shore.js';

const PARS = /* glsl */ `
uniform sampler2D tHeight; uniform sampler2D tBrush; uniform sampler2D tDirt; uniform vec3 uSea; uniform vec3 uSkyCol; uniform vec3 uHorizon;
#include <common>
float bed(vec2 p){ return textureLod(tHeight, p/${SIZE.toFixed(1)} + 0.5, 0.0).r; }
float inLand(vec2 p){ vec2 u = abs(p)/${SIZE.toFixed(1)}; return step(max(u.x,u.y), 0.497); }
vec3 skyMirror(vec3 r){ return mix(uHorizon, uSkyCol, smoothstep(0.02, 0.6, r.y)); }
`;
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

let foam, puff;
/** Shared by water and spray: the same swell everywhere, the same breaker at the same moment. */
const WAVES = /* glsl */ `
uniform sampler2D tShore;
const float SURF_L = 15.0; // metres from breaker to breaker
const float SURF_T = 6.4;  // seconds
vec4 shoreAt(vec2 p){
  vec2 u = p/${SIZE.toFixed(1)};
  return mix(textureLod(tShore, u + 0.5, 0.0), vec4(70.0, 0.0, 1.0, -9.0), smoothstep(0.455, 0.497, max(abs(u.x), abs(u.y))));
}
float surfPhase(vec2 p, float d){ return d/SURF_L + uTime/SURF_T + textureLod(uNoise, p*0.0045, 0.0).r*1.7; }
float surfSize(vec2 p, float id){ return 0.45 + 1.0*textureLod(uNoise, p*0.011 + vec2(id*0.371, id*0.617), 0.0).b; }
/** Offset of the surface at p; h gets the crest height that drives colour and white caps. */
vec3 seaAt(vec2 p, vec4 S, out float h){
  float d = S.r, sand = 1.0 - S.g;
  float sets = 0.55 + 0.95*textureLod(uNoise, p*0.0032 - vec2(0.72, 0.69)*uTime*0.004, 0.0).g;
  float a = sets*mix(0.4, 1.0, S.b)*mix(mix(0.03, 0.55, S.g), 1.0, smoothstep(4.0, 46.0, d));
  vec3 o = vec3(0.0); vec2 dir; float ph;
${SWELL.map((s) => `  dir = vec2(${s.x.toFixed(4)}, ${s.z.toFixed(4)}); ph = dot(dir, p)*${s.k.toFixed(5)} - uTime*${s.w.toFixed(4)}; o.y += ${s.amp.toFixed(3)}*sin(ph); o.xz += dir*${(s.amp * 0.85).toFixed(3)}*cos(ph);`).join('\n')}
  o *= a; h = o.y;
  float u, id; ph = surfPhase(p, d); u = fract(ph); id = floor(ph);
  float w = u > 0.82 ? smoothstep(0.82, 1.0, u)*surfSize(p, id + 1.0) : exp(-u*4.2)*smoothstep(0.82, 0.5, u)*surfSize(p, id);
  float grow = smoothstep(40.0, 16.0, d)*mix(0.40, 1.0, smoothstep(0.0, 13.0, d))*smoothstep(-13.0, -1.0, d);
  o.y += S.b*grow*(w*1.7 - 0.22)*mix(0.8, 1.0, sand);
  h += w*grow*sand*S.b*0.6;
  return o;
}
`;

export class Water {
  constructor(land, ground, sky, quality) {
    this.group = new THREE.Group();
    this.uniforms = shared({
      tDirt: ground.uniforms.tDirt, tHeight: ground.uniforms.tHeight, tBrush: ground.uniforms.tBrush,
      uSea: { value: new THREE.Color() }, uSkyCol: sky.uniforms.uSkyCol, uHorizon: sky.uniforms.uHorizon,
    });
    if (land.level.coast) this.#sea(land, quality);
    for (const r of land.rivers) this.#river(land, r);
    for (const l of land.lakes) this.#lake(l);
  }

  #material(vertex, fragment) {
    const mist = FOG_FRAGMENT_PARS.replace('uFog.z *', 'uFog.z*0.45 *'); // wind keeps the mist off the water
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, fog: false,
      defines: { USE_FOG: 1 },
      vertexShader: `${FOG_VERTEX_PARS}\n${vertex}`,
      fragmentShader: `${PARS}\n${mist}\n${fragment}`,
    });
    return m;
  }

  /** The open Atlantic: long swells from the west that steepen and break on sand and burst on rock. */
  #sea(land, quality) {
    const M = shoreMap(land.H), h = new Uint16Array(M.length);
    for (let i = 0; i < M.length; i++) h[i] = THREE.DataUtils.toHalfFloat(M[i]);
    const t = new THREE.DataTexture(h, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.uniforms.tShore = { value: t };
    this.uniforms.tFoam = { value: (foam ||= makeFoamTexture()) };

    // fine water in the middle, coarse towards the horizon, none under the land
    const n = [150, 220, 270][quality], w = (u) => 176 * u + 1500 * u ** 9;
    const pos = new Float32Array((n + 1) ** 2 * 3), dry = new Uint8Array((n + 1) ** 2), idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const k = j * (n + 1) + i, x = w((i / n) * 2 - 1), z = w((j / n) * 2 - 1);
      pos[k * 3] = x; pos[k * 3 + 2] = z;
      if (Math.max(Math.abs(x), Math.abs(z)) < HALF - 1) dry[k] = M[(Math.floor(z + HALF) * SIZE + Math.floor(x + HALF)) * 4] < -13 ? 1 : 0;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * (n + 1) + i;
      if (!(dry[k] && dry[k + 1] && dry[k + n + 1] && dry[k + n + 2])) idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = this.#material(/* glsl */ `
      ${WAVES}
      varying vec4 vSea; varying vec3 vN; varying vec2 vP;
      void main(){
        vec2 p = position.xz; vec3 a, b, c;
        vec4 S = shoreAt(p);
        float far = smoothstep(900.0, 260.0, length(p));
        a = seaAt(p, S, vSea.x); float hb, hc;
        const float E = 0.9;
        b = seaAt(p + vec2(E, 0.0), shoreAt(p + vec2(E, 0.0)), hb);
        c = seaAt(p + vec2(0.0, E), shoreAt(p + vec2(0.0, E)), hc);
        vN = normalize(cross(c + vec3(0.0, 0.0, E) - a, b + vec3(E, 0.0, 0.0) - a));
        vec3 q = vec3(p.x, 0.0, p.y) + a*far;
        vP = p; vSea.y = a.y; vSea.z = far; vSea.w = S.r;
        vWPos = q; gl_Position = projectionMatrix*viewMatrix*vec4(q, 1.0);
      }`, /* glsl */ `
      ${WAVES}
      uniform sampler2D tFoam;
      varying vec4 vSea; varying vec3 vN; varying vec2 vP;
      void main(){
        vec2 p = vP; float t = uTime;
        vec4 S = shoreAt(p);
        float sea = S.r, rock = S.g, open = S.b, dist = distance(cameraPosition, vWPos);
        float depth = vWPos.y - S.a, near = smoothstep(230.0, 30.0, dist);
        if (depth < 0.0) discard;
        // ripples and chop on top of the big shapes
        vec2 wd = uWind.xy;
        float n1 = texture2D(uNoise, p*0.045 - wd*t*0.035).r - 0.5;
        // two sizes turned against each other, or the pattern would repeat every nine metres
        vec2 pr = vec2(p.x*0.80 - p.y*0.60, p.x*0.60 + p.y*0.80);
        float n2 = texture2D(uNoise, p.yx*0.107 + wd.yx*t*0.055).g*0.45*(0.4 + 0.6*near) + texture2D(uNoise, pr*0.031 - wd.yx*t*0.028).a*0.85 - 0.5;
        float n3 = texture2D(uNoise, p*0.33 - wd*t*0.10).b - 0.5;
        vec3 N = normalize(normalize(vN) + vec3(n1*0.30 + n2*0.42 + n3*0.75*near, 0.0, n2*0.34 - n1*0.26 + n3*0.6*near)*mix(0.4, 0.8, near));
        vec3 V = normalize(cameraPosition - vWPos);

        // cold, heavy water: slate in the troughs, bottle green where light falls through a crest
        float crest = vSea.x;
        vec3 deep = uSea*(0.72 + 0.35*n1 + 0.30*smoothstep(-0.6, 0.8, crest));
        float thin = smoothstep(0.15, 1.15, crest + n2*0.5);
        vec3 glass = mix(uSea, ${glsl('#5d8f7c')}, 0.75);
        vec3 col = mix(deep, glass, thin*(0.30 + 0.45*max(dot(-V.xz, normalize(uSunDir.xz)), 0.0)));
        // over sand the surf stirs it up
        vec3 silt = mix(${glsl('#5f7a6c')}, ${glsl('#8f8f74')}, smoothstep(1.3, 0.1, depth));
        col = mix(col, silt, smoothstep(3.4, 0.3, depth)*(1.0 - rock)*0.8);

        float fr = 0.03 + 0.97*pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N), sky = skyMirror(vec3(R.x, abs(R.y), R.z));
        sky = mix(vec3(dot(sky, vec3(0.30, 0.55, 0.15))), sky, 0.28)*0.84; // more cloud than blue up there
        col = mix(col, sky, clamp(fr, 0.0, 0.46));
        float sunny = cloudShade(p);
        col *= mix(0.70, 1.0, sunny);
        col *= 1.0 - 0.20*gustAt(p*0.8)*uWind.z;
        vec3 H = normalize(V + uSunDir);
        col += uSunCol*pow(max(dot(N, H), 0.0), 90.0)*0.32;

        // the front of a breaker: steep, dark at the foot, light shining through below the lip
        float ph = surfPhase(p, sea), u = fract(ph), id = floor(ph), sand = 1.0 - rock;
        float late = u > 0.82 ? 1.0 : 0.0, big = surfSize(p, id + late)*mix(0.6, 1.0, open);
        float behind = u*SURF_L, ahead = (1.0 - u)*SURF_L;
        float face = smoothstep(3.4, 1.6, ahead)*sand*smoothstep(0.18, 0.45, open)*smoothstep(34.0, 20.0, sea)*smoothstep(-1.0, 4.0, sea)*smoothstep(0.5, 1.0, big);
        col = mix(col, mix(uSea*0.55, ${glsl('#6fa08a')}*(0.35 + 0.5*uSunCol), smoothstep(2.9, 0.7, ahead + n3)), face*0.85);

        // ---- foam ----
        float lace = texture2D(tFoam, p*0.060 + wd*t*0.010 + n1*0.05).r;
        float fine = texture2D(tFoam, p.yx*0.155 - wd*t*0.014 + n2*0.04).r;
        float blot = texture2D(tFoam, p*0.021 + wd*t*0.006).g;
        float web = max(lace, fine*0.85);
        // white horses out at sea, with long streaks torn off by the wind
        float cap = smoothstep(0.62, 1.15, crest + (blot - 0.5)*1.5 + n2*0.5)*smoothstep(4.0, 20.0, sea);
        float foam = cap*smoothstep(0.15, 0.55, web + cap*0.5 + n3*0.6);
        vec2 st = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
        float streak = texture2D(tFoam, vec2(st.x*0.021 - t*0.012, st.y*0.052 + n1*0.05)).r;
        foam = max(foam, streak*smoothstep(0.45, 0.75, blot + n1*0.4)*mix(0.14, 0.32, near)*smoothstep(3.0, 26.0, sea));

        // breakers on sand: a white lip, a tumbling roller, lace drawn out behind
        float broke = smoothstep(23.0, 13.0, sea - (big - 0.8)*12.0 + n1*8.0)*sand*smoothstep(0.18, 0.45, open);
        float roll = max(smoothstep(2.9 + n2*2.5, 0.8, behind), smoothstep(1.5, 0.5, ahead + n3*1.2));
        foam = max(foam, broke*roll*smoothstep(0.05, 0.5, 0.45 + n3*1.6 + fine*0.5 + big*0.2));
        foam = max(foam, broke*exp(-behind*0.17)*smoothstep(0.12, 0.62, web + exp(-behind*0.45)*0.5)*0.88);
        float lip = smoothstep(36.0, 22.0, sea)*sand*smoothstep(0.18, 0.45, open)*smoothstep(1.3, 0.2, abs(min(behind, ahead*1.6) - 0.2))*smoothstep(0.62, 0.95, big + n1*0.9);
        foam = max(foam, lip*0.9);
        // the last thin sheet on the beach has a bright, frayed edge
        foam = max(foam, sand*smoothstep(0.17, 0.02, depth + n3*0.12)*smoothstep(9.0, 1.0, sea)*0.9);
        foam = max(foam, sand*smoothstep(6.0, 0.0, sea)*smoothstep(0.30, 0.75, web)*0.55);

        // rock: every swell surges up and drains off in white webs
        float hit = max(exp(-u*3.2), smoothstep(0.90, 1.0, u))*big;
        float reach = 3.0 + 9.0*hit + n1*6.0;
        foam = max(foam, rock*smoothstep(reach, reach*0.25, sea)*smoothstep(0.08, 0.60, web + hit*0.8 - sea*0.035));
        foam = max(foam, rock*smoothstep(17.0, 3.0, sea + n1*9.0)*lace*0.75);
        foam = clamp(foam, 0.0, 1.0);

        vec3 white = ${glsl('#e3e9e6')}*(0.42 + 0.50*uSunCol)*mix(0.78, 1.0, sunny)*(0.86 + 0.30*clamp(N.x*uSunDir.x + N.z*uSunDir.z + 0.35, 0.0, 1.0));
        col = mix(col, white, foam*0.94);
        float alpha = max(mix(0.35, 0.985, smoothstep(0.0, 1.5, depth + rock*2.0)), foam);
        alpha *= smoothstep(0.0, 0.07, depth);
        gl_FragColor = vec4(col, alpha);
        ${OUT}
      }`);
    m.depthWrite = true; // so that a near swell hides the one behind it
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    this.group.add(mesh);
    this.#spray(sprayPoints(M, 7, [40, 80, 110][quality]), [7, 10, 12][quality]);
  }

  /** Bursts of white water where a swell meets rock, timed by the very wave that arrives there. */
  #spray(points, each) {
    if (!points.length) return;
    const g = new THREE.InstancedBufferGeometry(), n = points.length * each;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4), rng = makeRng(8);
    points.forEach((p, i) => { for (let k = 0; k < each; k++) { A.set(p, (i * each + k) * 4); B.set([rng(), rng(), rng(), rng()], (i * each + k) * 4); } });
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(A, 4));
    g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(B, 4));
    g.instanceCount = n;
    this.uniforms.tPuff = { value: (puff ||= makePuffTexture()) };
    const m = this.#material(/* glsl */ `
      ${WAVES}
      attribute vec4 aAt; attribute vec4 aRnd; varying vec3 vPuff; varying vec2 vSeed;
      void main(){
        vec2 p = aAt.xy; vec4 S = shoreAt(p);
        float ph = surfPhase(p, S.r), age = (fract(ph) - aRnd.x*0.05)*SURF_T, big = surfSize(p, floor(ph))*S.b;
        float power = smoothstep(0.50, 1.10, big), life = 1.5 + 1.3*aRnd.y;
        float k = age/life, on = step(0.0, age)*step(k, 1.0)*step(0.02, power);
        float up = (3.0 + 9.5*aRnd.z)*(0.45 + 0.75*power);
        vec2 side = vec2(-aAt.w, aAt.z);
        vec3 q = vec3(p.x, -0.4, p.y);
        q.xz += side*(aRnd.w - 0.5)*(2.5 + 11.0*k) + aAt.zw*(0.6 + 1.6*aRnd.y)*age + uWind.xy*uWind.z*age*age*0.9;
        q.y += up*age - 3.6*age*age;
        float size = (0.5 + 2.3*sqrt(max(k, 0.0)))*(0.6 + 0.7*aRnd.w)*(0.6 + 0.6*power)*on;
        vec4 mv = viewMatrix*vec4(q, 1.0);
        // a jet at first, drawn out along its flight, then a veil
        float c = cos((aRnd.x - 0.5)*0.9), s = sin((aRnd.x - 0.5)*0.9), draw = smoothstep(0.55, 0.0, k);
        mv.xy += mat2(c, s, -s, c)*position.xy*vec2(1.0 - 0.3*draw, 1.0 + 0.7*draw)*size;
        vPuff = vec3(position.xy*0.5 + 0.5, on*smoothstep(1.0, 0.2, k)*(0.55 + 0.35*power)*smoothstep(8.0, 26.0, -mv.z)); vSeed = aRnd.xy;
        vWPos = q; gl_Position = projectionMatrix*mv;
      }`, /* glsl */ `
      uniform sampler2D tPuff; varying vec3 vPuff; varying vec2 vSeed;
      void main(){
        float a = texture2D(tPuff, vPuff.xy).a, r = texture2D(uNoise, vPuff.xy*vec2(0.42, 0.24) + vSeed*7.0).b*0.65 + texture2D(uNoise, vPuff.xy*vec2(1.1, 0.7) + vSeed.yx*5.0).r*0.35;
        a = vPuff.z*smoothstep(0.0, 0.3, a)*smoothstep(0.52, 0.78, r + a*0.36);
        if (a < 0.01) discard;
        a = min(a, 0.95);
        gl_FragColor = vec4(${glsl('#e8edea')}*(0.45 + 0.52*uSunCol)*mix(0.8, 1.0, cloudShade(vWPos.xz)), a);
        ${OUT}
      }`);
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    this.group.add(mesh);
  }

  #river(land, r) {
    const n = r.pts.length, pos = [], uv = [], idx = [];
    // The pattern drifts by the time the water needs to a place, not by the distance: were its speed simply higher on
    // steep stretches, the pattern would be squeezed more and more where they begin and end, and finally run uphill.
    let along = 0;
    for (let i = 0; i < n; i++) {
      const [x, z] = r.pts[i], a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(n - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
      const drop = Math.max(0, r.y[Math.max(0, i - 1)] - r.y[Math.min(n - 1, i + 1)]) / 5;
      if (i) along += Math.hypot(x - r.pts[i - 1][0], z - r.pts[i - 1][1]) / (1 + Math.min(1, drop * 4) * 2);
      const still = Math.min(1, ...land.lakes.filter((l) => l.pond).map((l) => smooth(0.72, 0.98, Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz)))) * smooth(540, 440, Math.max(Math.abs(x), Math.abs(z))); // loses itself in a pond, or in the haze far away
      for (const s of [-1, 0, 1]) {
        const w = s * (r.width / 2) * (r.ford ? 2.1 : 1.5);
        pos.push(x + nx * w, r.y[i], z + nz * w);
        uv.push(s * 1.5, along, Math.min(1, drop * 4), still);
      }
      if (i < n - 1) for (const o of [0, 1]) { const k = i * 3 + o; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); }
    }
    const brook = r.ford, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(uv, 4));
    g.setIndex(idx);
    const m = this.#material(/* glsl */ `
      attribute vec4 aFlow; varying vec4 vFlow;
      void main(){ vFlow = aFlow; vWPos = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`, /* glsl */ `
      varying vec4 vFlow;
      void main(){
        vec2 p = vWPos.xz; float t = uTime*${brook ? '1.5' : '1.0'};
        float depth = (vWPos.y - bed(p))*${brook ? '2.2' : '1.0'};
        depth = mix(0.9*(1.0 - vFlow.x*vFlow.x*0.5), depth, inLand(p)); // beyond the map the bed is only guessed
        float ac = vFlow.x, al = vFlow.y*${brook ? '2.4' : '1.0'}, steep = vFlow.z;
        float wob = texture2D(uNoise, vec2(ac*0.10, al*0.012 - t*0.012)).r;
        float s1 = texture2D(tBrush, vec2(ac*0.55 + wob*0.35, al*0.030 - t*0.085)).r;
        float s2 = texture2D(tBrush, vec2(ac*0.9 - wob*0.4 + 0.3, al*0.055 - t*0.15)).r;
        s1 = smoothstep(0.34, 0.66, s1); s2 = smoothstep(0.34, 0.66, s2);
        vec3 N = normalize(vec3((s1-0.5)*0.45, 1.0, (s2-0.5)*0.45));
        vec3 V = normalize(cameraPosition - vWPos);
        float fr = 0.04 + 0.96*pow(1.0 - max(dot(N,V),0.0), 5.0);
        vec3 col = mix(${glsl('#5f8a78')}, ${glsl('#1f4a56')}, smoothstep(0.10, 0.80, depth));
        col *= 0.60 + 0.80*s1;
        col = mix(col, skyMirror(reflect(-V,N)), clamp(fr*0.85 + 0.10, 0.0, ${brook ? '0.45' : '0.75'}));
        vec3 H = normalize(V + uSunDir);
        col += uSunCol*pow(max(dot(N,H),0.0), 60.0)*0.35;
        col *= mix(0.72, 1.0, cloudShade(p));
        ${brook ? `// clear and shallow: pebbles show through, light runs over them in a bright net
        float peb = texture2D(tBrush, p*0.62 + (s1 - 0.5)*0.05).r, net = texture2D(uNoise, p*0.24 + vec2(t*0.03, -t*0.022)).g - texture2D(uNoise, p.yx*0.21 - vec2(t*0.026, t*0.018)).r;
        vec3 stones = mix(${glsl('#4d5236')}, ${glsl('#b3a57c')}, smoothstep(0.3, 0.7, peb))*(0.55 + 0.35*uSunCol);
        col = mix(col, stones, smoothstep(0.75, 0.15, depth)*0.5*(1.0 - fr));
        col += uSunCol*smoothstep(0.075, 0.0, abs(net))*0.16*cloudShade(p)*smoothstep(0.05, 0.3, depth);` : ''}
        // white water: threads in the current, collars at the bank and around stones
        float foam = smoothstep(0.70, 0.90, s1*0.55 + s2*0.45)*${brook ? '0.26' : '0.6'};
        foam = max(foam, smoothstep(0.30 + steep*0.5, 0.04, depth + (s2-0.5)*0.26)*${brook ? '0.26' : '0.85'});
        float ring = texture2D(tDirt, (p + vec2(s2 - 0.5, s1 - 0.5)*0.45)/${SIZE.toFixed(1)} + 0.5).b;
        foam = max(foam, smoothstep(0.12, 0.62, ring)*(0.25 + 0.75*smoothstep(0.25, 0.7, s2*0.6 + s1*0.4)));
        foam = max(foam, steep*smoothstep(0.42, 0.62, s2*0.6+s1*0.4));
        col = mix(col, ${glsl('#eaf3f0')}*(0.5 + 0.42*uSunCol), foam);
        float alpha = max(mix(0.40, 0.94, smoothstep(0.0, 0.7, depth)), foam) * smoothstep(0.0, 0.08, depth);
        gl_FragColor = vec4(col, max(alpha, steep*0.9*step(0.0, depth))*vFlow.w);
        ${OUT}
      }`);
    m.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    this.group.add(mesh);
  }

  #lake(l) {
    const g = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(l.rx * (l.pond ? 1.12 : 1), 1, l.rz * (l.pond ? 1.12 : 1)).translate(l.x, l.y, l.z);
    const m = this.#material(/* glsl */ `
      void main(){ vWPos = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`, /* glsl */ `
      void main(){
        vec2 p = vWPos.xz; float t = uTime;
        float depth = vWPos.y - bed(p);
        float n1 = texture2D(uNoise, p*vec2(0.02,0.05) + t*0.006).r, n2 = texture2D(uNoise, p*vec2(0.05,0.14) - t*0.012).g;
        vec3 N = normalize(vec3((n1-0.5)*0.12, 1.0, (n2-0.5)*0.22));
        ${l.pond ? `// now and then a fish or a drop sends out a ring
        for (int i = 0; i < 2; i++) {
          vec2 q = p*0.24 + float(i)*vec2(0.5, 0.37), id = floor(q); float h = fract(sin(dot(id + float(i)*7.0, vec2(12.99, 78.23)))*43758.5), a = fract(t*0.11 + h*9.0)*2.4 + 9.0*step(0.45, fract(h*31.0 + floor(t*0.11 + h*9.0)*0.37));
          vec2 d = (fract(q) - 0.5 - (vec2(h, fract(h*17.0)) - 0.5)*0.3)/0.24; float l = length(d), w = sin((l - a)*13.0)*smoothstep(0.42, 0.0, abs(l - a))*smoothstep(1.7, 0.2, a);
          N = normalize(N + vec3(d.x, 0.0, d.y)/max(l, 0.05)*w*0.22);
        }` : ''}
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 col = mix(${glsl(l.pond ? '#6a7446' : '#46706a')}, ${glsl(l.pond ? '#1d4446' : '#1e4a62')}, smoothstep(0.0, ${l.pond ? '0.7' : '1.0'}, depth));
        float fr = pow(1.0 - max(dot(N,V),0.0), 3.0);
        col = mix(col, skyMirror(reflect(-V,N))*0.92, clamp(${l.pond ? '0.14 + fr*0.8' : '0.25 + fr'}, 0.0, 0.85)*${l.pond ? 'smoothstep(-0.15, 0.55, depth + n2*0.25 - 0.1)' : '1.0'});
        float glint = smoothstep(0.62, 0.72, n1*0.5 + n2*0.5)*0.16;
        col += glint*uSunCol;
        float edge = smoothstep(0.14, 0.03, depth + 0.03*sin(t + n1*9.0));
        col = mix(col, ${glsl('#e6efe9')}*0.8, edge*${l.pond ? '0.12' : '0.5'});
        gl_FragColor = vec4(col, mix(0.5, 0.95, smoothstep(0.0, 0.5, depth))*smoothstep(0.0, 0.05, depth));
        ${OUT}
      }`);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    this.group.add(mesh);
  }
}
