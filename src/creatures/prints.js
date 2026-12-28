// Tracks in the snow: every step of the dogs and the sheep leaves its print, paws or cloven hooves, and it stays.
// One small quad holds the prints of one stride; the oldest ones fade when there are too many. The trodden snow
// between them is the ground's own trail, see ground.js.
import * as THREE from 'three';
import { shared, FOG_VERTEX_PARS, FOG_FRAGMENT_PARS } from '../gfx/globals.js';
import { GROUND } from '../world/ground.js';
import { angleDelta } from '../core.js';

// metres from one stamp to the next at a walk and at a run, and from which pace he runs
const DOG = { walk: 0.62, run: 1.7, from: 3.6, kind: 0 }, SHEEP = { walk: 0.6, run: 1.15, from: 2.4, kind: 2 };

export class Prints {
  constructor(land, ground, dogs, sheep, quality) {
    this.land = land;
    this.list = [...dogs.map((a) => ({ a, k: DOG, set: 0 })), ...sheep.map((a) => ({ a, k: SHEEP, set: 1 }))].map((e) => ({ ...e, x: e.a.x, z: e.a.z, d: Math.random() * 0.6 }));
    this.group = new THREE.Group();
    this.sets = [1200, [3000, 6000, 9000][quality]].map((n) => this.#set(n, ground)); // the few of the dogs are not washed out by the many of the sheep
  }

  #set(n, ground) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    const dyn = (k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; };
    const at = dyn('iAt'), how = dyn('iHow'), head = { value: 0 };
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...ground.uniforms, ...shared({ uHead: head, uCount: { value: n } }) }, defines: { USE_FOG: 1 }, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      // twice source times destination: one half leaves the snow as it is, less darkens it, more brightens it
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */ `
        ${FOG_VERTEX_PARS}
        ${GROUND}
        uniform float uHead; uniform float uCount;
        attribute vec4 iAt; attribute vec4 iHow;
        varying vec2 vP; varying vec2 vSun; varying float vK; flat varying int vKind;
        // iAt: x y z heading; iHow: slope x, slope z, kind, size
        void main(){
          float age = mod(uHead - float(gl_InstanceID) - 1.0 + uCount, uCount)/uCount, far = length(iAt.xz - uFocus.xz);
          float dirt = textureLod(tDirt, iAt.xz/LAND + 0.5, 0.0).r;
          vK = smoothstep(0.22, 0.6, snowCover(iAt.xz, dirt, 0.0))*smoothstep(1.0, 0.85, age)*smoothstep(95.0, 60.0, far);
          vKind = int(iHow.z + 0.5);
          vP = position.xz*vec2(vKind == 1 ? 0.95 : 0.5, 0.34)*step(0.01, vK);
          float c = cos(iAt.w), s = sin(iAt.w);
          vec2 q = vec2(c*vP.x - s*vP.y, s*vP.x + c*vP.y)*iHow.w, u = normalize(uSunDir.xz + 1e-4);
          vSun = vec2(c*u.x + s*u.y, -s*u.x + c*u.y)*0.028;
          vWPos = vec3(iAt.x + q.x, iAt.y + dot(iHow.xy, q) + 0.035, iAt.z + q.y);
          gl_Position = projectionMatrix*viewMatrix*vec4(vWPos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        ${FOG_FRAGMENT_PARS}
        varying vec2 vP; varying vec2 vSun; varying float vK; flat varying int vKind;
        float spot(vec2 p, vec2 r){ return 1.0 - smoothstep(0.62, 1.12, length(p/r)); }
        float paw(vec2 p){ return max(spot(p, vec2(0.075, 0.082)), 0.8*max(spot(p - vec2(0.105, 0.0), vec2(0.045, 0.05)), max(spot(p - vec2(0.075, 0.07), vec2(0.042)), spot(p - vec2(0.075, -0.07), vec2(0.042))))); }
        float hoof(vec2 p){ return max(spot(p - vec2(0.0, 0.036), vec2(0.085, 0.034)), spot(p + vec2(0.0, 0.036), vec2(0.085, 0.034))); }
        float prints(vec2 p){
          if (vKind == 0) return max(paw(p - vec2(0.17, 0.10)), paw(p - vec2(-0.17, -0.10)));
          if (vKind == 1) return max(max(paw(p - vec2(0.68, 0.10)), paw(p - vec2(0.40, -0.09))), max(paw(p - vec2(-0.28, 0.11)), paw(p - vec2(-0.52, -0.08)))); // all four of a gallop
          return max(hoof(p - vec2(0.16, 0.12)), hoof(p - vec2(-0.16, -0.12)));
        }
        void main(){
          float pit = prints(vP), lit = max(prints(vP + vSun) - pit, 0.0); // the edge that looks towards the sun shines
          vec3 col = mix(vec3(0.5), vec3(0.30, 0.335, 0.39), pit) + lit*0.07;
          float k = vK*(applyFog(vec3(1.0), vWPos).g - applyFog(vec3(0.0), vWPos).g);
          gl_FragColor = vec4(mix(vec3(0.5), col, k), 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = -4; // under the shadows
    this.group.add(mesh);
    return { n, at, how, head, g, next: 0 };
  }

  update() {
    const { land } = this;
    for (const s of this.sets) { s.at.clearUpdateRanges(); s.how.clearUpdateRanges(); }
    for (const e of this.list) {
      const { a, k } = e, moved = Math.hypot(a.x - e.x, a.z - e.z);
      e.x = a.x; e.z = a.z;
      if (moved > 3) continue; // put somewhere else
      if (a.air > 0.05 || a.hop > 0.02) { e.d = 9; continue; } // where he comes down there is a print at once
      if (moved < 1e-4) continue;
      const run = a.speed > k.from;
      if ((e.d += moved) < (run ? k.run : k.walk)) continue;
      e.d = 0;
      const y = land.height(a.x, a.z);
      if (y < land.water(a.x, a.z) + 0.05 || land.ground(a.x, a.z) > y + 0.02) continue; // in the water, on a bridge
      const s = this.sets[e.set], i = s.next, way = Math.atan2(a.vz, a.vx), r = 0.8;
      const heading = Math.abs(angleDelta(a.heading, way)) < 0.8 ? way : a.heading;
      s.at.setXYZW(i, a.x, y, a.z, heading);
      s.how.setXYZW(i, (land.height(a.x + r, a.z) - land.height(a.x - r, a.z)) / (2 * r), (land.height(a.x, a.z + r) - land.height(a.x, a.z - r)) / (2 * r), k.kind || (run ? 1 : 0), a.size || 1);
      for (const b of [s.at, s.how]) { b.addUpdateRange(i * 4, 4); b.needsUpdate = true; }
      s.next = (i + 1) % s.n;
      s.head.value = s.next;
      s.g.instanceCount = Math.min(s.n, Math.max(s.g.instanceCount, i + 1));
    }
  }
  dispose() { for (const m of this.group.children) { m.geometry.dispose(); m.material.dispose(); } }
}
