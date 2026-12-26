// One patch of sunshine for pointing at something: the goal at the start of a level, then Pip, and the place to run to
// in the first lesson. It lights whatever stands in it, and a faint shaft hangs in the air above.
import * as THREE from 'three';
import { G, shared, FOG_VERTEX_PARS } from './globals.js';
import { damp, lerp } from '../core.js';

const TALL = 34, N = 48;

export class Beam {
  constructor() {
    const p = [], up = [], ix = [];
    for (let i = 0; i <= N; i++) for (const k of [0, 1]) { const a = (i / N) * Math.PI * 2; p.push(Math.cos(a), k, Math.sin(a)); up.push(k); }
    for (let i = 0; i < N; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    this.uniforms = shared({ uFoot: { value: new THREE.Vector3() }, uWide: { value: new THREE.Vector2(1, 1) }, uGlow: { value: 0 } });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: /* glsl */ `
        ${FOG_VERTEX_PARS}
        uniform vec3 uFoot; uniform vec2 uWide; uniform vec4 uSpotBox; varying float vUp; varying vec3 vN; varying vec3 vAt;
        void main(){
          vUp = position.y;
          vec2 q = position.xz*uWide*mix(1.0, 0.8, vUp), n = normalize(position.xz/uWide);
          float c = uSpotBox.z, s = uSpotBox.w;
          vec3 lean = vec3(uSunDir.x, 0.0, uSunDir.z)*0.35;
          vAt = uFoot + vec3(q.x*c + q.y*s, vUp*${TALL.toFixed(1)} - 1.5, -q.x*s + q.y*c) + lean*vUp*${TALL.toFixed(1)};
          vN = vec3(n.x*c + n.y*s, 0.0, -n.x*s + n.y*c);
          vWPos = vAt;
          gl_Position = projectionMatrix*viewMatrix*vec4(vAt, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunCol; uniform sampler2D uNoise; uniform float uTime; uniform float uGlow; varying float vUp; varying vec3 vN; varying vec3 vAt;
        void main(){
          vec3 v = normalize(vAt - cameraPosition);
          float k = pow(abs(dot(normalize(vN.xz), normalize(v.xz))), 1.6);           // thin at the sides, so it has no edge
          k *= smoothstep(1.0, 0.15, vUp)*smoothstep(0.0, 0.08, vUp);
          float d = texture2D(uNoise, vec2(vAt.x + vAt.z, vAt.y*0.12)*0.035 + vec2(uTime*0.004, 0.0)).r;
          gl_FragColor = vec4(vec3(1.0, 0.93, 0.72)*k*(0.6 + 0.8*d)*uGlow*0.12, 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    this.k = 0; this.hush = 0;
  }

  /** Where the light falls: a box with round corners for a pen, a circle for open ground. */
  aim(x, y, z, { w = 0, d = 0, yaw = 0, r = 3 }) {
    G.uSpot.value.x = x; G.uSpot.value.y = z;
    G.uSpotBox.value.set(w / 2, d / 2, Math.cos(yaw), Math.sin(yaw));
    G.uSpotR.value = r;
    this.uniforms.uFoot.value.set(x, y, z);
    this.uniforms.uWide.value.set(w / 2 + r, d / 2 + r);
  }
  goal(g, y) { this.aim(g.x, y, g.z, g.type === 'pen' ? { w: g.w, d: g.d, yaw: g.yaw, r: 1.2 } : { r: g.r }); }

  /** want: how bright; hush: how far everything around it steps back. */
  update(dt, want, hush = 0, rate = 3) {
    this.k = lerp(this.k, want, damp(rate, dt));
    this.hush = lerp(this.hush, hush, damp(rate, dt));
    if (want === 0 && this.k < 0.01) this.k = 0;
    if (hush === 0 && this.hush < 0.01) this.hush = 0;
    G.uSpot.value.z = this.k; G.uSpot.value.w = this.hush;
    this.uniforms.uGlow.value = this.k;
    this.mesh.visible = this.k > 0;
  }
  off() { this.k = this.hush = 0; this.update(0, 0); }
}
