// Sky dome, sun and shadow light, and the blending between light moods.
import * as THREE from 'three';
import { G, shared, FOG_VERTEX_PARS, FOG_FRAGMENT_PARS } from '../gfx/globals.js';
import { MOODS } from '../levels/moods.js';
import { lerp, clamp } from '../core.js';

const COLORS = ['sun', 'sky', 'horizon', 'fog', 'fogSun', 'hemi', 'hemiG', 'sea'];
const parsed = Object.fromEntries(Object.entries(MOODS).map(([k, m]) => {
  const q = { rain: 0, flakes: 0, rainbow: 0, night: 0, ...m };
  for (const c of COLORS) q[c] = new THREE.Color(m[c]);
  return [k, q];
}));

export class Sky {
  constructor(quality) {
    this.quality = quality;
    this.group = new THREE.Group();
    this.uniforms = shared({
      uSkyCol: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uBow: { value: 0 }, uStars: { value: 0 },
    });
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, defines: { USE_FOG: 1 },
      vertexShader: /* glsl */ `${FOG_VERTEX_PARS}
        void main(){ vWPos = position; vec4 q = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = q.xyww; }`,
      fragmentShader: /* glsl */ `
        #include <common>
        ${FOG_FRAGMENT_PARS}
        uniform vec3 uSkyCol; uniform vec3 uHorizon; uniform float uBow; uniform float uStars;
        void main(){
          vec3 d = normalize(vWPos);
          float s = max(dot(d, uSunDir), 0.0);
          vec3 fogc = mix(uFogCol, uFogSun, pow(s, 6.0));
          float h = max(d.y, 0.0);
          vec3 col = mix(uHorizon, uSkyCol, pow(smoothstep(0.0, 0.62, h), 0.75));
          col = mix(col, uFogSun, pow(s, 5.0)*0.45*(1.0-h));
          // painted cloud banks, two layers drifting at different speeds
          vec2 q = d.xz/(h + 0.16);
          vec2 warp = (texture2D(uNoise, q*0.05).rg - 0.5)*0.30;
          float n = texture2D(uNoise, q*vec2(0.045,0.075) + warp*0.3 - uWind.xy*uTime*0.0011).r;
          float n2 = texture2D(uNoise, q*vec2(0.13,0.2) + warp - uWind.xy*uTime*0.0019).g;
          float n3 = texture2D(uNoise, q*0.42 + warp*2.0 - uWind.xy*uTime*0.002).b;
          float dens = n*0.58 + n2*0.28 + n3*0.14;
          float cov = mix(0.66, 0.30, uCloud.x);
          float cl = smoothstep(cov, cov + 0.20, dens);
          float lit = smoothstep(cov + 0.34, cov + 0.02, dens);
          vec3 cshade = mix(uSkyCol, uFogCol, 0.62)*0.98;
          vec3 clit = mix(uFogCol, uSunCol*0.42 + 0.42, 0.62);
          vec3 cc = mix(cshade, clit, lit*(0.75 + 0.25*s));
          col = mix(col, cc, cl*0.85*smoothstep(0.015, 0.16, h));
          // sun disc behind haze
          col += uSunCol*(smoothstep(0.9994, 0.9998, s)*0.9 + pow(s, 340.0)*0.25)*(1.0 - cl*0.8);
          if (uStars > 0.01) {
            vec2 sq = d.xz/(d.y + 0.35)*26.0; vec2 id = floor(sq);
            float r = fract(sin(dot(id, vec2(12.98, 78.23)))*43758.5);
            float tw = 0.6 + 0.4*sin(uTime*1.7 + r*60.0);
            col += step(0.90, r)*smoothstep(0.16, 0.02, length(fract(sq)-0.5))*tw*uStars*smoothstep(0.08, 0.4, h)*(1.0-cl);
          }
          if (uBow > 0.01) {
            float a = degrees(acos(clamp(dot(d, -uSunDir), -1.0, 1.0)));
            float t = (a - 39.6)/3.2;
            vec3 bow = clamp(vec3(1.0 - abs(t-0.95)*2.4, 1.0 - abs(t-0.56)*2.6, 1.0 - abs(t-0.18)*2.6), 0.0, 1.0);
            float t2 = (54.4 - a)/4.5;
            vec3 bow2 = clamp(vec3(1.0 - abs(t2-0.95)*2.4, 1.0 - abs(t2-0.56)*2.6, 1.0 - abs(t2-0.18)*2.6), 0.0, 1.0);
            col += (bow*0.30 + bow2*0.06)*uBow*smoothstep(-0.02, 0.10, d.y);
            col += smoothstep(40.0, 30.0, a)*0.035*uBow;
          }
          col = mix(col, fogc, smoothstep(0.10 + uFog.x*14.0, -0.01, d.y));
          gl_FragColor = vec4(col, 1.0);
          #ifdef TONE_MAPPING
            gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
          #endif
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 40, 24), m);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.group.add(this.dome);

    this.hemi = new THREE.HemisphereLight();
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.setScalar([1024, 1536, 2048][quality]);
    sh.bias = -0.0006;
    sh.normalBias = 0.05;
    sh.radius = 2.2;
    sh.camera.near = 1;
    sh.camera.far = 260;
    this.group.add(this.hemi, this.sun, this.sun.target);
    this.wind = 0.5;
    this.now = {};
  }

  /** Blend two moods, t from 0 to 1. */
  blend(a, b, t) {
    const A = parsed[a], B = parsed[b], n = this.now;
    for (const k in A) {
      if (COLORS.includes(k)) (n[k] ||= new THREE.Color()).lerpColors(A[k], B[k], t);
      else n[k] = lerp(A[k], B[k], t);
    }
    if (this.path) { n.az = lerp(this.path[0][0], this.path[1][0], t); n.el = lerp(this.path[0][1], this.path[1][1], t); } // the place knows best where its sun stands
    const az = (n.az * Math.PI) / 180, el = (n.el * Math.PI) / 180;
    // azimuth: 0 north (-z), 90 east (+x)
    G.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    G.uSunCol.value.copy(n.sun).multiplyScalar(n.sunI / 3);
    G.uFogCol.value.copy(n.fog);
    G.uFogSun.value.copy(n.fogSun);
    G.uFog.value.set(n.dens, n.mistH, n.mist, this.mistBase || 0);
    G.uCloud.value.set(n.cloud, n.shade);
    G.uGrade.value.set(n.exp, n.sat, n.warm, n.night);
    this.uniforms.uSkyCol.value.copy(n.sky);
    this.uniforms.uHorizon.value.copy(n.horizon);
    this.uniforms.uStars.value = n.stars;
    this.uniforms.uBow.value = n.rainbow * clamp(1 - n.rain * 0.4);
    this.sun.color.copy(n.sun);
    this.sun.intensity = n.sunI;
    this.hemi.color.copy(n.hemi);
    this.hemi.groundColor.copy(n.hemiG);
    this.hemi.intensity = n.hemiI;
    this.wind = n.wind;
  }

  /** Keep the shadow window centred on the action, snapped to texels so edges do not crawl. */
  follow(x, y, z, extent) {
    const c = this.sun.shadow.camera, e = Math.ceil(extent / 6) * 6;
    if (c.right !== e) { c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix(); }
    const texel = (2 * e) / this.sun.shadow.mapSize.x, d = G.uSunDir.value;
    const right = this._r || (this._r = new THREE.Vector3()), up = this._u || (this._u = new THREE.Vector3());
    right.set(0, 1, 0).cross(d).normalize();
    up.crossVectors(d, right);
    const p = this.sun.target.position.set(x, y, z);
    const a = p.dot(right), b = p.dot(up);
    p.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
    this.sun.position.copy(p).addScaledVector(d, 130);
    this.sun.target.updateMatrixWorld();
  }
}
