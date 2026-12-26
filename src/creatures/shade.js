// Soft shadows for everything that moves on the ground: dogs, flock, hares, fox, puffins, birds on foot. The shadow map is redrawn only every few pictures on a phone and
// shows every leg, which looks nervous under a running animal. These are plain soft ovals that glide along with
// the body, stretched away from the sun, and new in every picture.
import * as THREE from 'three';
import { shared, FOG_VERTEX_PARS, FOG_FRAGMENT_PARS } from '../gfx/globals.js';
import { damp, lerp, smooth } from '../core.js';

const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere(), at = new THREE.Vector3();
// `calm`: hops do not touch the shadow, it glides along on the ground; `bird`: it fades as soon as the bird takes off
export const SMALL = {
  hare: { half: 0.30, wide: 0.15, high: 0.26, calm: true }, fox: { half: 0.52, wide: 0.14, high: 0.42, calm: true },
  puffin: { half: 0.13, wide: 0.11, high: 0.32, calm: true }, bird: { half: 0.2, wide: 0.08, high: 0.12, calm: true, bird: true },
};
const DOG = { half: 0.86, wide: 0.36, high: 0.62 }, SHEEP = { half: 0.80, wide: 0.46, high: 0.74 };

export class Shades {
  /** others: { a, k } with a kind of SMALL. */
  constructor(land, dogs, sheep, others = []) {
    this.land = land;
    this.list = [...dogs.map((a) => ({ a, k: DOG })), ...sheep.map((a) => ({ a, k: SHEEP })), ...others].map((e) => ({ ...e, lie: 0, gx: 0, gz: 0, fresh: true }));
    const n = this.list.length, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    const dyn = (k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; };
    this.place = dyn('iPlace'); this.shape = dyn('iShape'); this.ground = dyn('iGround');
    this.dark = { value: 0.5 };
    // Shadows that overlap must not add up. So they are first gathered in the alpha channel of the picture, where
    // the darkest one wins, and then laid over the ground once: wipe, gather, lay.
    const pass = (n, blend) => new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...shared({ uDark: this.dark }) }, lights: true,
      defines: { USE_FOG: 1, PASS: n }, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: THREE.CustomBlending, ...blend,
      vertexShader: /* glsl */ `
        ${FOG_VERTEX_PARS}
        #include <shadowmap_pars_vertex>
        attribute vec4 iPlace; attribute vec4 iShape; attribute vec4 iGround;
        varying vec2 vP; varying vec2 vA; varying vec2 vB; varying float vK;
        // iPlace: x y z heading; iShape: half length, half width, height, strength; iGround: slope x, slope z, height above ground
        void main(){
          vec2 away = -uSunDir.xz/max(uSunDir.y, 0.42);
          vec2 a = away*iGround.z, b = away*(iGround.z + iShape.z);
          vec2 p = (a + b)*0.5 + position.xz*(length(b - a)*0.5 + iShape.x*1.35 + 0.1);
          vWPos = vec3(iPlace.x + p.x, iPlace.y + dot(iGround.xy, p) + 0.05, iPlace.z + p.y);
          float c = cos(iPlace.w), s = sin(iPlace.w);
          mat2 T = mat2(c/iShape.x, -s/iShape.y, s/iShape.x, c/iShape.y); // into a frame where the body is a round disc
          vP = T*p; vA = T*a; vB = T*b; vK = iShape.w;
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
            vDirectionalShadowCoord[0] = directionalShadowMatrix[0]*vec4(vWPos + vec3(0.0, 0.08, 0.0), 1.0);
          #endif
          gl_Position = projectionMatrix*viewMatrix*vec4(vWPos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <packing>
        ${FOG_FRAGMENT_PARS}
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>
        uniform float uDark;
        varying vec2 vP; varying vec2 vA; varying vec2 vB; varying float vK;
        void main(){
          #if PASS != 1
            gl_FragColor = vec4(0.0, 0.03, 0.07, 1.0); // a breath of sky in the shade
          #else
          vec2 ab = vB - vA;
          float t = clamp(dot(vP - vA, ab)/max(dot(ab, ab), 1e-4), 0.0, 1.0), d = length(vP - vA - ab*t);
          float k = (1.0 - smoothstep(0.2, 1.3, d))*mix(1.0, 0.62, t)*vK*uDark;
          if (k < 0.004) discard;
          k *= mix(0.5, 1.0, clamp(1.0 - (1.0 - cloudShade(vWPos.xz))/max(uCloud.y, 0.01), 0.0, 1.0)); // paler where a cloud already shades
          k *= getShadowMask(); // and none at all in the shadow of a tree or a wall
          k *= applyFog(vec3(1.0), vWPos).g - applyFog(vec3(0.0), vWPos).g;
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - k);
          #endif
        }`,
    });
    const keep = { blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor }, reset = { blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor };
    this.geometry = g;
    this.group = new THREE.Group();
    [
      pass(0, { ...keep, ...reset }),
      pass(1, { ...keep, blendEquation: THREE.AddEquation, blendEquationAlpha: THREE.MinEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }),
      pass(2, { blendSrc: THREE.OneMinusDstAlphaFactor, blendDst: THREE.DstAlphaFactor, ...reset }),
    ].forEach((m, i) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = i - 3; // before water, mist and flakes
      this.group.add(mesh);
    });
  }

  /** sky: the light as it is now, for how dark a shadow is at all. */
  update(cam, dt, sky) {
    const { land } = this;
    this.dark.value = 0.68 * (sky.sunI / (sky.sunI + sky.hemiI));
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let i = 0;
    for (const e of this.list) {
      const { a, k } = e;
      const down = k === DOG ? (a.pose === 'lie' && a.speed < 0.3 ? 1 : 0) : a.lie || 0;
      e.lie = e.fresh ? down : lerp(e.lie, down, damp(4, dt));
      if (!frustum.intersectsSphere(ball.set(at.set(a.x, a.y, a.z), 3))) { e.fresh = true; continue; }
      const alight = k.bird ? smooth(1.6, 0.25, a.y - land.ground(a.x, a.z)) : 1; // from high up a bird has no shadow to speak of
      if (!alight) { e.fresh = true; continue; }
      const r = 0.9, q = e.fresh ? 1 : damp(10, dt);
      e.gx += ((land.ground(a.x + r, a.z) - land.ground(a.x - r, a.z)) / (2 * r) - e.gx) * q;
      e.gz += ((land.ground(a.x, a.z + r) - land.ground(a.x, a.z - r)) / (2 * r) - e.gz) * q;
      e.fresh = false;
      const size = a.size || 1, up = k.calm ? 0 : (a.air || 0) + (a.hop > 0 && k === SHEEP ? a.hop * 0.7 : 0);
      this.place.setXYZW(i, a.x, land.ground(a.x, a.z), a.z, a.heading);
      this.shape.setXYZW(i, k.half * size, k.wide * size * (1 + e.lie * 0.15), k.high * size * (1 - e.lie * 0.55), alight * (1 - (a.swim || 0)) / (1 + up * 0.5));
      this.ground.setXYZW(i, e.gx, e.gz, up * 0.4, 0); // in a leap it stays closer than it really would
      i++;
    }
    this.geometry.instanceCount = i;
    this.group.visible = i > 0;
    this.place.needsUpdate = this.shape.needsUpdate = this.ground.needsUpdate = true;
  }
  dispose() { this.geometry.dispose(); for (const m of this.group.children) m.material.dispose(); }
}
