// Soft shadows for the dogs and the flock. The shadow map is redrawn only every few pictures on a phone and
// shows every leg, which looks nervous under a running animal. These are plain soft ovals that glide along with
// the body, stretched away from the sun, and new in every picture.
import * as THREE from 'three';
import { shared, FOG_VERTEX_PARS, FOG_FRAGMENT_PARS } from '../gfx/globals.js';
import { damp, lerp } from '../core.js';

const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere(), at = new THREE.Vector3();
const DOG = { half: 0.86, wide: 0.36, high: 0.62 }, SHEEP = { half: 0.80, wide: 0.46, high: 0.74 };

export class Shades {
  constructor(land, dogs, sheep) {
    this.land = land;
    this.list = [...dogs.map((a) => ({ a, k: DOG })), ...sheep.map((a) => ({ a, k: SHEEP }))].map((e) => ({ ...e, lie: 0, gx: 0, gz: 0, fresh: true }));
    const n = this.list.length, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    const dyn = (k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; };
    this.place = dyn('iPlace'); this.shape = dyn('iShape'); this.ground = dyn('iGround');
    this.dark = { value: 0.5 };
    const m = new THREE.ShaderMaterial({
      uniforms: shared({ uDark: this.dark }), defines: { USE_FOG: 1 }, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      // multiplies what is already there, so grass, path and snow keep their colour
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */ `
        ${FOG_VERTEX_PARS}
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
          gl_Position = projectionMatrix*viewMatrix*vec4(vWPos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${FOG_FRAGMENT_PARS}
        uniform float uDark;
        varying vec2 vP; varying vec2 vA; varying vec2 vB; varying float vK;
        void main(){
          vec2 ab = vB - vA;
          float t = clamp(dot(vP - vA, ab)/max(dot(ab, ab), 1e-4), 0.0, 1.0), d = length(vP - vA - ab*t);
          float k = (1.0 - smoothstep(0.2, 1.3, d))*mix(1.0, 0.62, t)*vK*uDark;
          if (k < 0.004) discard;
          k *= mix(0.6, 1.0, clamp(1.0 - (1.0 - cloudShade(vWPos.xz))/max(uCloud.y, 0.01), 0.0, 1.0)); // paler where a cloud already shades
          k *= applyFog(vec3(1.0), vWPos).g - applyFog(vec3(0.0), vWPos).g;
          gl_FragColor = vec4(1.0 - k*vec3(1.0, 0.88, 0.76), 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1; // before water, mist and flakes
  }

  /** sky: the light as it is now, for how dark a shadow is at all. */
  update(cam, dt, sky) {
    const { land } = this;
    this.dark.value = 1.12 * (sky.sunI / (sky.sunI + sky.hemiI));
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let i = 0;
    for (const e of this.list) {
      const { a, k } = e;
      const down = k === DOG ? (a.pose === 'lie' && a.speed < 0.3 ? 1 : 0) : a.lie;
      e.lie = e.fresh ? down : lerp(e.lie, down, damp(4, dt));
      if (!frustum.intersectsSphere(ball.set(at.set(a.x, a.y, a.z), 3))) { e.fresh = true; continue; }
      const r = 0.9, q = e.fresh ? 1 : damp(10, dt);
      e.gx += ((land.ground(a.x + r, a.z) - land.ground(a.x - r, a.z)) / (2 * r) - e.gx) * q;
      e.gz += ((land.ground(a.x, a.z + r) - land.ground(a.x, a.z - r)) / (2 * r) - e.gz) * q;
      e.fresh = false;
      const size = a.size || 1, up = (a.air || 0) + (a.hop > 0 && k === SHEEP ? a.hop * 0.7 : 0);
      this.place.setXYZW(i, a.x, land.ground(a.x, a.z), a.z, a.heading);
      this.shape.setXYZW(i, k.half * size, k.wide * size * (1 + e.lie * 0.15), k.high * size * (1 - e.lie * 0.55), (1 - (a.swim || 0)) / (1 + up * 0.5));
      this.ground.setXYZW(i, e.gx, e.gz, up * 0.4, 0); // in a leap it stays closer than it really would
      i++;
    }
    this.mesh.geometry.instanceCount = i;
    this.mesh.visible = i > 0;
    this.place.needsUpdate = this.shape.needsUpdate = this.ground.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
