// Shared look of the whole game: every material goes through patch(), so wind, mist,
// drifting cloud shadows and colour grading are identical for grass, stone, sheep and sea.
import * as THREE from 'three';
import { makeNoiseTexture } from './textures.js';

export const G = {
  uTime: { value: 0 },
  uWindT: { value: 0 },                                // integrated wind time, never jumps
  uWind: { value: new THREE.Vector3(0.8, 0.6, 0.5) },  // dir x, dir z, strength
  uNoise: { value: null },
  uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3) },
  uSunCol: { value: new THREE.Color() },
  uFogCol: { value: new THREE.Color() },
  uFogSun: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector4(0.004, 3, 0.4, 0) }, // density, mist height, mist amount, mist base y
  uCloud: { value: new THREE.Vector2(0.5, 0.45) },      // cover, shadow strength
  uGrade: { value: new THREE.Vector4(1, 1.08, 0, 0) },  // exposure, saturation, warmth, night
  uFocus: { value: new THREE.Vector4(0, 0, 0, 40) },    // point the camera looks at, camera distance
  uWet: { value: 0 },
  uSnow: { value: 0 },
  uHero: { value: new THREE.Vector3(0, -999, 0) },      // the dog, so trees can thin out in front of it
  uSpot: { value: new THREE.Vector4(0, 0, 0, 0) },      // a patch of sunshine: x, z, brightness, how far the rest steps back
  uSpotBox: { value: new THREE.Vector4(0, 0, 1, 0) },   // its half width and depth, cos and sin of its turn
  uSpotR: { value: 1 },                                 // and its round edge
};

export function initGlobals() {
  G.uNoise.value = makeNoiseTexture();
}

export const COMMON = /* glsl */ `
uniform float uTime; uniform float uWindT; uniform vec3 uWind; uniform sampler2D uNoise;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec4 uFocus; uniform float uWet; uniform float uSnow;
float gustAt(vec2 p){
  vec2 q = p*0.0085 - uWind.xy*uWindT*0.02;
  float a = textureLod(uNoise, q, 0.0).r;
  float b = textureLod(uNoise, q*2.7 + 0.37, 0.0).g;
  return smoothstep(0.32, 0.78, a*0.68 + b*0.32);
}
vec2 swayAt(vec2 p, float phase){
  float g = gustAt(p);
  float s = sin(uWindT*1.9 + phase + p.x*0.35) + 0.5*sin(uWindT*3.7 + phase*2.3 + p.y*0.6);
  return uWind.xy * uWind.z * (0.18 + g*1.0 + s*(0.12 + 0.22*g));
}
`;

const FOG_VARY = 'varying vec3 vWPos;';
const FOG_FRAG = /* glsl */ `
varying vec3 vWPos;
uniform vec3 uFogCol; uniform vec3 uFogSun; uniform vec4 uFog; uniform vec2 uCloud; uniform vec4 uSpot; uniform vec4 uSpotBox; uniform float uSpotR;
${COMMON}
float cloudShade(vec2 p){
  vec2 q = p*0.0042 - uWind.xy*uTime*0.0035;
  float n = textureLod(uNoise, q, 1.0).b*0.7 + textureLod(uNoise, q*2.3+0.21, 1.0).r*0.3;
  return 1.0 - uCloud.y*smoothstep(0.62-uCloud.x*0.35, 0.8-uCloud.x*0.25, n);
}
vec3 spotLight(vec3 col, vec2 p){
  if (uSpot.z + uSpot.w < 0.005) return col;
  p -= uSpot.xy;
  p = vec2(p.x*uSpotBox.z - p.y*uSpotBox.w, p.x*uSpotBox.w + p.y*uSpotBox.z);
  float d = length(max(abs(p) - uSpotBox.xy, 0.0)) - uSpotR, e = 0.45 + uSpotR*0.06;
  float k = smoothstep(e, -e, d);
  return col*mix(vec3(1.0 - 0.34*uSpot.w), vec3(1.0) + vec3(0.95, 0.72, 0.5)*uSpot.z*(1.0 - 0.5*uSnow), k) + vec3(0.075, 0.058, 0.032)*k*uSpot.z;
}
vec3 applyFog(vec3 col, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v); vec3 dir = v/d;
  float f = 1.0 - exp(-pow(max(d - 26.0, 0.0)*uFog.x, 1.35)); // the air close by is clear
  // low mist that drifts through the hollows and off the cliffs
  float n = textureLod(uNoise, wp.xz*0.0065 + vec2(uTime*0.0022, uTime*0.0011), 0.0).r;
  float n2 = textureLod(uNoise, wp.xz*0.021 - vec2(uTime*0.0035, 0.0), 0.0).g;
  float h = max(wp.y - uFog.w, 0.0);
  float m = exp(-h/uFog.y) * uFog.z * smoothstep(0.25, 0.8, n*0.7+n2*0.3) * smoothstep(34.0, 120.0, d);
  f = 1.0 - (1.0-f)*(1.0-clamp(m,0.0,0.92));
  float s = pow(max(dot(dir, uSunDir), 0.0), 6.0);
  return mix(col, mix(uFogCol, uFogSun, s), f);
}
`;

const GRADE = /* glsl */ `
uniform vec4 uGrade;
vec3 CustomToneMapping(vec3 c){
  c *= uGrade.x;
  float l = dot(c, vec3(0.2126,0.7152,0.0722));
  c = max(mix(vec3(l), c, uGrade.y*1.13), 0.0);
  c *= vec3(1.0+uGrade.z*0.10, 1.0+uGrade.z*0.02, 1.0-uGrade.z*0.12);
  // soft shoulder: keeps meadows saturated, rolls off only the bright mist
  vec3 x = max(c - 0.5, 0.0);
  c = min(c, 0.5) + x/(1.0 + x*1.35);
  // deeper middle tones, as if painted on a dark ground
  float m = dot(c, vec3(0.3,0.59,0.11));
  c *= 1.0 + 0.30*smoothstep(0.10, 0.42, m)*(1.0 - smoothstep(0.42, 0.9, m)) - 0.17*(1.0 - smoothstep(0.02, 0.16, m));
  // lifted, slightly blue shadows, like wet air
  return c*0.985 + vec3(0.006,0.010,0.014)*(1.0-c);
}
`;

let chunksReady = false;
export function installChunks() {
  if (chunksReady) return;
  chunksReady = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = `#ifdef USE_FOG\n${FOG_VARY}\n#endif`;
  C.fog_vertex = /* glsl */ `#ifdef USE_FOG
    vWPos = (inverse(viewMatrix) * vec4(mvPosition.xyz, 1.0)).xyz;
  #endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG\n${FOG_FRAG}\n#endif`;
  C.fog_fragment = '';
  C.tonemapping_fragment = `#ifdef USE_FOG
    gl_FragColor.rgb = applyFog(spotLight(gl_FragColor.rgb, vWPos.xz), vWPos);
  #endif\n` + C.tonemapping_fragment;
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(
    /vec3 CustomToneMapping\([^}]*}/, GRADE);
  // wrapped diffuse, so forms stay soft and never go black
  C.lights_lambert_pars_fragment = C.lights_lambert_pars_fragment.replace(
    'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    /* glsl */ `float dotNL = saturate( (dot( geometryNormal, directLight.direction ) + WRAP) / (1.0+WRAP) );
    #ifdef USE_FOG
      dotNL *= cloudShade(vWPos.xz);
    #endif`);
  C.lights_lambert_pars_fragment = '#ifndef WRAP\n#define WRAP 0.25\n#endif\n' + C.lights_lambert_pars_fragment;
}

const settle = (k) => /* glsl */ `
  if (uSnow > 0.01) {
    float up = dot(normalize(vNormal), normalize((viewMatrix*vec4(0.0, 1.0, 0.0, 0.0)).xyz));
    float pw = texture2D(uNoise, vWPos.xz*0.23 + vWPos.y*0.11).b;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.94)*(0.86 + 0.2*pw), uSnow*${k.toFixed(2)}*smoothstep(0.22, 0.62, up + (pw - 0.5)*0.5));
  }`;

/**
 * Attach the shared uniforms and optional shader snippets to a built-in material.
 * hooks: { vPars, vNormal, vBegin, vProject, fPars, fColor, fNormal, fOut, uniforms, snow }
 * snow: how readily snow settles on what faces the sky.
 */
export function patch(material, key, hooks = {}) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, G, hooks.uniforms || {});
    let v = sh.vertexShader, f = sh.fragmentShader;
    const fogged = v.includes('#include <fog_pars_vertex>');
    v = v.replace('#include <common>', `#include <common>\n${COMMON}\n${hooks.vPars || ''}`);
    if (hooks.vNormal) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${hooks.vNormal}`);
    if (hooks.vBegin) v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${hooks.vBegin}`);
    if (hooks.vProject) v = v.replace('#include <project_vertex>', hooks.vProject);
    if (hooks.vEnd) v = v.replace(/}\s*$/, `${hooks.vEnd}\n}`);
    if (fogged) {
      f = f.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${hooks.fPars || ''}`);
    } else {
      f = f.replace('#include <common>', `#include <common>\n${hooks.fPars || ''}`);
    }
    if (hooks.snow) hooks = { ...hooks, fColor: (hooks.fColor || '') + settle(hooks.snow), snow: 0 };
    if (hooks.fColor) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${hooks.fColor}`);
    if (hooks.fNormal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${hooks.fNormal}`);
    if (hooks.fOut) f = f.replace('#include <opaque_fragment>', `${hooks.fOut}\n#include <opaque_fragment>`);
    sh.vertexShader = v;
    sh.fragmentShader = f;
  };
  return material;
}

/** Uniform block for hand-written ShaderMaterials that want the same mist and grading. */
export function shared(extra = {}) {
  return { ...G, ...extra };
}
export const FOG_VERTEX_PARS = `${FOG_VARY}\n${COMMON}`;
export const FOG_FRAGMENT_PARS = FOG_FRAG;
