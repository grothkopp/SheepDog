// Draws many animals of one kind in a single call. The walk cycle, grazing, resting and
// little hops are all bent in the vertex shader from a few numbers per animal.
import * as THREE from 'three';
import { patch } from '../gfx/globals.js';
import { glsl } from '../gfx/geo.js';

const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere(), centre = new THREE.Vector3(), WHITE = [1, 1, 1, 0];

const RIG = /* glsl */ `
  attribute vec2 aPart; attribute vec4 iPos; attribute vec4 iAct; attribute vec4 iMisc; attribute vec4 iTint;
  uniform vec4 uNeck; uniform vec4 uHip; uniform vec4 uGait;
  mat2 r2(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
  // iPos: x y z heading; iAct: phase speed graze lie; iMisc: size hop pitch look
  void rig(inout vec3 p, inout vec3 n){
    float part = aPart.x, w = aPart.y;
    float ph = iAct.x, sp = iAct.y, gz = iAct.z, lie = iAct.w;
    float run = smoothstep(0.55, 1.0, sp), mv = smoothstep(0.02, 0.18, sp);
    if (part > 1.5) {
      float front = part < 3.5 ? 1.0 : 0.0;
      float left = (part == 2.0 || part == 4.0) ? 1.0 : 0.0;
      float o = mix(abs(front - left)*3.1416, (1.0-front)*2.6 + left*0.6, run);
      float s = sin(ph*uGait.z + o), c = cos(ph*uGait.z + o);
      vec2 hip = front > 0.5 ? uHip.xy : uHip.zw;
      float amp = mv*mix(0.42, 0.85, sp)*uGait.x;
      float down = clamp((hip.y - p.y)/hip.y, 0.0, 1.0);
      vec2 q = p.xy - hip;
      // resting: legs fold under the belly
      float a = amp*s*w - lie*w*(front > 0.5 ? 1.25 : -1.25);
      q.y += max(c, 0.0)*amp*0.30*down*w;
      q = r2(-a)*q; n.xy = r2(-a)*n.xy;
      q.y *= 1.0 - lie*0.25;
      p.xy = q + hip;
    } else if (part > 0.5) {
      float nib = sin(uTime*5.0 + iPos.x*7.0)*0.06*gz;
      float a = -gz*uNeck.z + nib + sin(ph*uGait.z*2.0)*0.06*mv + run*0.10 - iMisc.w*0.0;
      vec2 q = p.xy - uNeck.xy;
      q = r2(-a*w)*q; n.xy = r2(-a*w)*n.xy;
      p.xy = q + uNeck.xy + vec2(gz*uNeck.w*w, 0.0);
      float yaw = (iMisc.w)*sin(uTime*0.6 + iPos.z*3.0)*0.7*(1.0-gz)*w;
      p.xz = vec2(uNeck.x,0.0) + r2(yaw)*(p.xz - vec2(uNeck.x,0.0));
    }
    float bob = mv*(abs(sin(ph*uGait.z))*0.05*(0.5+sp) );
    p.y += bob*uGait.y;
    float rock = run*sin(ph*uGait.z + 0.8)*0.13;
    p.xy = r2(-rock - iMisc.z - iMisc.y*0.12)*p.xy; n.xy = r2(-rock - iMisc.z)*n.xy;
    p.y -= lie*uHip.y*0.62;
    p.y *= 1.0 + 0.012*sin(uTime*1.7 + iPos.z*5.0);
    p *= iMisc.x; p.y += iMisc.y;
    float ca = cos(iPos.w), sa = sin(iPos.w);
    p.xz = mat2(ca, sa, -sa, ca)*p.xz; n.xz = mat2(ca, sa, -sa, ca)*n.xz;
    p += iPos.xyz;
  }`;

export class Herd {
  /**
   * agents: objects with x,y,z,heading,phase,speed,graze,lie,size,hop,look and optional tint [r,g,b,mark]
   * rig: { neck:[x,y,angle,shift], hip:[fx,fy,hx,hy], gait:[amp,bob,rate], top }
   */
  constructor(geometry, agents, rig, { sheep = false, shadow = true } = {}) {
    this.agents = agents;
    this.top = rig.top || 5;
    const g = new THREE.InstancedBufferGeometry(), n = agents.length;
    g.index = geometry.index;
    for (const k of ['position', 'normal', 'color', 'aPart']) g.setAttribute(k, geometry.attributes[k]);
    const dyn = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.pos = dyn('iPos'); this.act = dyn('iAct'); this.misc = dyn('iMisc'); this.tint = dyn('iTint');
    g.instanceCount = n;
    const uniforms = {
      uNeck: { value: new THREE.Vector4(...rig.neck) }, uHip: { value: new THREE.Vector4(...rig.hip) }, uGait: { value: new THREE.Vector4(...rig.gait, 0) },
    };
    const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), sheep ? 'herd-sheep' : 'herd', {
      uniforms, vPars: `${RIG}\nvarying vec4 vTint; varying vec3 vO; vec3 rp, rn;`,
      vNormal: 'rp = position; rn = normal; vO = position; vTint = iTint; rig(rp, rn); objectNormal = normalize(rn);',
      vBegin: 'transformed = rp;',
      fPars: 'varying vec4 vTint; varying vec3 vO;',
      fColor: sheep ? /* glsl */ `
        float skin = smoothstep(1.15, 1.6, vColor.b);
        diffuseColor.rgb = min(vColor.rgb, vec3(0.86, 0.80, 0.68));
        {
          // the farmer's paint mark, sprayed on the rump
          vec3 mk = vTint.w < 0.5 ? ${glsl('#3f6fae')} : (vTint.w < 1.5 ? ${glsl('#b8403a')} : ${glsl('#3f8f62')});
          float d = length((vO - vec3(-0.30, 0.95, 0.10))*vec3(1.0, 0.7, 1.0));
          float sp = texture2D(uNoise, vO.xz*3.0).b;
          diffuseColor.rgb = mix(diffuseColor.rgb, mk, smoothstep(0.22, 0.12, d + (sp-0.5)*0.12)*0.62);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb*(0.75 + 0.35*smoothstep(0.0, 0.5, vO.y)), skin);` : 'diffuseColor.rgb *= vTint.rgb;',
      fOut: sheep ? 'outgoingLight += uSunCol*vec3(0.10,0.095,0.08)*pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.5);' : '',
    });
    m.defines = { WRAP: '0.42' };
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    if (shadow) {
      this.mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial(), 'herd-depth', {
        uniforms, vPars: `${RIG}\nvec3 rp, rn;`, vBegin: 'rp = position; rn = vec3(0.0,1.0,0.0); rig(rp, rn); transformed = rp;',
      });
    }
    this.update();
  }

  /** With a camera, animals out of view (and too far out to cast a shadow into it) are left out; so are those outside from…to metres. */
  update(cam, from = 0, to = Infinity) {
    const { pos, act, misc, tint } = this;
    if (cam) frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let i = 0;
    for (const a of this.agents) {
      if (cam && !frustum.intersectsSphere(ball.set(centre.set(a.x, a.y, a.z), 7))) continue;
      if (cam) { const d = centre.distanceTo(cam.position); if (d < from || d >= to) continue; }
      tint.setXYZW(i, ...(a.tint || WHITE));
      pos.setXYZW(i, a.x, a.y, a.z, a.heading);
      act.setXYZW(i, a.phase || 0, Math.min(1, (a.speed || 0) / this.top), a.graze || 0, a.lie || 0);
      misc.setXYZW(i, a.size || 1, a.hop || 0, a.pitch || 0, a.look || 0);
      i++;
    }
    this.mesh.geometry.instanceCount = i;
    this.mesh.visible = i > 0;
    tint.needsUpdate = pos.needsUpdate = act.needsUpdate = misc.needsUpdate = true;
  }
}

export const RIGS = {
  sheep: { neck: [0.4, 0.74, 1.12, 0.03], hip: [0.29, 0.5, -0.33, 0.5], gait: [1, 1, 1], top: 6 },
  hare: { neck: [0.12, 0.22, 0.6, 0], hip: [0.1, 0.14, -0.14, 0.15], gait: [1.2, 1.4, 1], top: 6 },
  fox: { neck: [0.22, 0.4, 0.9, 0], hip: [0.18, 0.32, -0.24, 0.32], gait: [1, 0.6, 1], top: 5 },
  donkey: { neck: [0.45, 1.0, 1.25, 0.05], hip: [0.4, 0.78, -0.46, 0.78], gait: [0.7, 1, 1], top: 5 },
  still: { neck: [0.0, 0.3, 0.5, 0], hip: [0, 0.1, 0, 0.1], gait: [0, 0, 1], top: 5 },
};
