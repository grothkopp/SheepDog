// Sea, streams and loughs. Hand-written shaders that still use the shared mist and grading.
import * as THREE from 'three';
import { shared, FOG_VERTEX_PARS, FOG_FRAGMENT_PARS } from '../gfx/globals.js';
import { glsl } from '../gfx/geo.js';
import { SIZE } from './land.js';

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

export class Water {
  constructor(land, ground, sky) {
    this.group = new THREE.Group();
    this.uniforms = shared({
      tDirt: ground.uniforms.tDirt, tHeight: ground.uniforms.tHeight, tBrush: ground.uniforms.tBrush,
      uSea: { value: new THREE.Color() }, uSkyCol: sky.uniforms.uSkyCol, uHorizon: sky.uniforms.uHorizon,
    });
    if (land.level.coast) this.#sea();
    for (const r of land.rivers) this.#river(land, r);
    for (const l of land.level.lakes || []) this.#lake(l);
  }

  #material(vertex, fragment) {
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, fog: false,
      defines: { USE_FOG: 1 },
      vertexShader: `${FOG_VERTEX_PARS}\n${vertex}`,
      fragmentShader: `${PARS}\n${FOG_FRAGMENT_PARS}\n${fragment}`,
    });
    return m;
  }

  #sea() {
    const g = new THREE.PlaneGeometry(2, 2, 90, 90).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const w = (t) => 150 * t + 1500 * t ** 5;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, w(p.getX(i)), 0, w(p.getZ(i)));
    const m = this.#material(/* glsl */ `
      void main(){
        vec3 q = position;
        float a = smoothstep(500.0, 60.0, length(q.xz));
        q.y += a*(0.13*sin(q.x*0.16 + q.z*0.27 + uTime*0.9) + 0.09*sin(q.x*-0.23 + q.z*0.17 + uTime*1.2));
        vWPos = q; gl_Position = projectionMatrix*viewMatrix*vec4(q,1.0);
      }`, /* glsl */ `
      void main(){
        vec2 p = vWPos.xz; float t = uTime;
        float d = distance(cameraPosition, vWPos);
        float inl = inLand(p);
        float depth = mix(7.0, vWPos.y - bed(p), inl);
        float n1 = texture2D(uNoise, p*0.020 + vec2(t*0.010, t*0.006)).r;
        float n2 = texture2D(uNoise, p*0.055 - vec2(t*0.012, -t*0.016)).g;
        float n3 = texture2D(uNoise, p*0.17 + vec2(-t*0.03, t*0.02)).b;
        float fade = smoothstep(260.0, 20.0, d);
        vec3 N = normalize(vec3((n1-0.5)*0.16 + (n2-0.5)*0.34*fade, 1.0, (n2-0.5)*0.22*fade + (n3-0.5)*0.42*fade));
        vec3 V = normalize(cameraPosition - vWPos);
        float fr = 0.03 + 0.97*pow(1.0 - max(dot(N,V),0.0), 5.0);
        vec3 shallow = mix(uSea*1.6, ${glsl('#5fb5a5')}, 0.55);
        vec3 col = mix(shallow, uSea, smoothstep(0.2, 4.5, depth));
        col *= 0.88 + 0.24*n1;
        col *= mix(0.72, 1.0, cloudShade(p));
        col = mix(col, skyMirror(reflect(-V,N)), clamp(fr, 0.0, 0.52));
        // dark cat's paws where gusts touch the water
        col *= 1.0 - 0.16*gustAt(p*0.6)*uWind.z;
        // sun glitter
        vec3 H = normalize(V + uSunDir);
        float gl = pow(max(dot(N,H),0.0), 160.0)*2.2 + smoothstep(0.80,0.95,n3*0.6+n2*0.4)*pow(max(dot(normalize(vec3(N.x*0.4,1.0,N.z*0.4)),H),0.0), 14.0)*0.8;
        col += uSunCol*gl*0.35;
        // long swells rolling to the shore, broken into brush strokes
        float br = texture2D(tBrush, p*0.06 + vec2(t*0.01, 0.0)).r;
        float wave = sin(depth*2.3 + t*0.75 + n1*5.0);
        float foam = smoothstep(1.7, 0.1, depth)*smoothstep(0.25, 0.8, wave*0.5 + 0.35 + (br-0.5)*1.3);
        foam = max(foam, smoothstep(0.34, 0.05, depth + (br-0.5)*0.3 + 0.10*sin(t*0.75 + n1*6.0)));
        foam = max(foam, smoothstep(0.71, 0.80, n2*0.55 + br*0.5)*0.35*fade*smoothstep(0.3,0.9,uWind.z));
        foam *= inl;
        col = mix(col, ${glsl('#eef4ee')}*(0.55 + 0.45*uSunCol), clamp(foam, 0.0, 0.92));
        float alpha = max(mix(0.45, 0.97, smoothstep(0.0, 1.6, depth)), foam);
        alpha *= smoothstep(-0.02, 0.10, depth);
        gl_FragColor = vec4(col, alpha);
        ${OUT}
      }`);
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    this.group.add(mesh);
  }

  #river(land, r) {
    const n = r.pts.length, pos = [], uv = [], idx = [];
    let along = 0;
    for (let i = 0; i < n; i++) {
      const [x, z] = r.pts[i], a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(n - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
      const drop = Math.max(0, r.y[Math.max(0, i - 1)] - r.y[Math.min(n - 1, i + 1)]) / 5;
      if (i) along += Math.hypot(x - r.pts[i - 1][0], z - r.pts[i - 1][1]);
      for (const s of [-1, 0, 1]) {
        const w = s * (r.width / 2) * 1.5;
        pos.push(x + nx * w, r.y[i], z + nz * w);
        uv.push(s * 1.5, along, Math.min(1, drop * 4));
      }
      if (i < n - 1) for (const o of [0, 1]) { const k = i * 3 + o; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(uv, 3));
    g.setIndex(idx);
    const m = this.#material(/* glsl */ `
      attribute vec3 aFlow; varying vec3 vFlow;
      void main(){ vFlow = aFlow; vWPos = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`, /* glsl */ `
      varying vec3 vFlow;
      void main(){
        vec2 p = vWPos.xz; float t = uTime;
        float depth = vWPos.y - bed(p);
        float ac = vFlow.x, al = vFlow.y, steep = vFlow.z;
        float sp = 1.0 + steep*2.0;
        float wob = texture2D(uNoise, vec2(ac*0.10, al*0.012 - t*0.012)).r;
        float s1 = texture2D(tBrush, vec2(ac*0.55 + wob*0.35, al*0.030 - t*0.085*sp)).r;
        float s2 = texture2D(tBrush, vec2(ac*0.9 - wob*0.4 + 0.3, al*0.055 - t*0.15*sp)).r;
        s1 = smoothstep(0.34, 0.66, s1); s2 = smoothstep(0.34, 0.66, s2);
        vec3 N = normalize(vec3((s1-0.5)*0.45, 1.0, (s2-0.5)*0.45));
        vec3 V = normalize(cameraPosition - vWPos);
        float fr = 0.04 + 0.96*pow(1.0 - max(dot(N,V),0.0), 5.0);
        vec3 col = mix(${glsl('#5f8a78')}, ${glsl('#1f4a56')}, smoothstep(0.10, 0.80, depth));
        col *= 0.60 + 0.80*s1;
        col = mix(col, skyMirror(reflect(-V,N)), clamp(fr*0.85 + 0.10, 0.0, 0.75));
        vec3 H = normalize(V + uSunDir);
        col += uSunCol*pow(max(dot(N,H),0.0), 60.0)*0.35;
        col *= mix(0.72, 1.0, cloudShade(p));
        // white water: threads in the current, collars at the bank and around stones
        float foam = smoothstep(0.70, 0.90, s1*0.55 + s2*0.45)*0.6;
        foam = max(foam, smoothstep(0.30 + steep*0.5, 0.04, depth + (s2-0.5)*0.26)*0.85);
        float ring = texture2D(tDirt, (p + vec2(s2 - 0.5, s1 - 0.5)*0.45)/${SIZE.toFixed(1)} + 0.5).b;
        foam = max(foam, smoothstep(0.12, 0.62, ring)*(0.25 + 0.75*smoothstep(0.25, 0.7, s2*0.6 + s1*0.4)));
        foam = max(foam, steep*smoothstep(0.42, 0.62, s2*0.6+s1*0.4));
        col = mix(col, ${glsl('#eaf3f0')}*(0.5 + 0.42*uSunCol), foam);
        float alpha = max(mix(0.40, 0.94, smoothstep(0.0, 0.7, depth)), foam) * smoothstep(0.0, 0.08, depth);
        gl_FragColor = vec4(col, max(alpha, steep*0.9*step(0.0, depth)));
        ${OUT}
      }`);
    m.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    this.group.add(mesh);
  }

  #lake(l) {
    const g = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(l.rx, 1, l.rz).translate(l.x, l.y, l.z);
    const m = this.#material(/* glsl */ `
      void main(){ vWPos = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`, /* glsl */ `
      void main(){
        vec2 p = vWPos.xz; float t = uTime;
        float depth = vWPos.y - bed(p);
        float n1 = texture2D(uNoise, p*vec2(0.02,0.05) + t*0.006).r, n2 = texture2D(uNoise, p*vec2(0.05,0.14) - t*0.012).g;
        vec3 N = normalize(vec3((n1-0.5)*0.12, 1.0, (n2-0.5)*0.22));
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 col = mix(${glsl('#46706a')}, ${glsl('#1e4a62')}, smoothstep(0.0, 1.0, depth));
        float fr = pow(1.0 - max(dot(N,V),0.0), 3.0);
        col = mix(col, skyMirror(reflect(-V,N))*0.92, clamp(0.25 + fr, 0.0, 0.85));
        float glint = smoothstep(0.62, 0.72, n1*0.5 + n2*0.5)*0.16;
        col += glint*uSunCol;
        float edge = smoothstep(0.14, 0.03, depth + 0.03*sin(t + n1*9.0));
        col = mix(col, ${glsl('#e6efe9')}*0.8, edge*0.5);
        gl_FragColor = vec4(col, mix(0.5, 0.95, smoothstep(0.0, 0.5, depth))*smoothstep(0.0, 0.05, depth));
        ${OUT}
      }`);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    this.group.add(mesh);
  }
}
