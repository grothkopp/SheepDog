// Packs the bought dog and sheep models for the game: a few levels of detail, only the animations in use
// and one texture sheet each. The originals are not part of this repository, see LICENSE.md.
// node tools/animals.mjs <folder with dog/ and sheep/> → public/animals/   (needs ImageMagick)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const src = process.argv[2], out = new URL('../public/animals/', import.meta.url).pathname;
if (!src) { console.error('node tools/animals.mjs <folder with dog/ and sheep/>'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
await MeshoptSimplifier.ready;
const peak = (list) => { let m = 0; for (const v of list) m = Math.max(m, Math.abs(v)); return m; };
const FPS = 24; // what they were animated at

const ANIMALS = {
  dog: {
    file: 'dog/bordercollie_fbx.glb', prefix: 'Arm_Collie', lods: [14894, 7000, 3500], cell: 1024, foot: 'foot_f.L',
    drop: /eyelid|^eye|nose|Mouth\.|tongue_[234]|claws|Helper/,
    sheet: ['dog/texture/BorderCollie_Albedo_1.png', 'dog/texture/BorderCollie_Albedo_2.png', 'dog/texture/BorderCollie_Albedo_3.png'], ao: 'dog/texture/BorderCollie_AO.png',
    // name in the game: [name in the pack, loops]
    clips: {
      idle: ['Idle_1', 1], idle2: ['Idle_2', 1], idle3: ['Idle_3', 1], idle4: ['Idle_4', 1], idle6: ['Idle_6', 1], idle7: ['Idle_7', 1], scratch: ['Scratching', 1],
      walk: ['Walk_F_IP', 1], walkL: ['Walk_L_IP', 1], walkR: ['Walk_R_IP', 1], trot: ['Trot_F_IP', 1], trotL: ['Trot_L_IP', 1], trotR: ['Trot_R_IP', 1],
      run: ['Run_F_IP', 1], runL: ['Run_L_IP', 1], runR: ['Run_R_IP', 1], fast: ['RunFast_F_IP', 1], fastL: ['RunFast_L_IP', 1], fastR: ['RunFast_R_IP', 1],
      creep: ['Crouch_F_IP', 1], crouch: ['Crouch_Idle_loop_1', 1], bark: ['Bark', 0], jump: ['Jump_Run_IP', 0], spring: ['Jump_F_IP', 0], soar: ['JumpAir_Horiz', 0], swim: ['Swim_F_IP', 1], float: ['Swim_idle', 1],
      down: ['Lie_belly_start', 0], lie: ['Lie_belly_loop_1', 1], lie2: ['Lie_belly_loop_2', 1], sleep: ['Lie_belly_sleep', 1], up: ['Lie_belly_end', 0],
      sitDown: ['Sitting_start', 0], sit: ['Sitting_loop_1', 1], sit2: ['Sitting_loop_2', 1], sitUp: ['Sitting_end', 0],
    },
  },
  sheep: {
    file: 'sheep/sheep_fbx.glb', wool: 0.085, prefix: 'Arm_Sheep', lods: [3600, 1500, 700], cell: 1024, foot: 'hoof_f.L',
    drop: /Eyelid|^Eye|ear_2|tail_[34]|Helper/,
    sheet: ['sheep/texture/Sheep_Albedo1.png', 'sheep/texture/Sheep_Albedo2.png', 'sheep/texture/Sheep_Albedo3.png'], ao: 'sheep/texture/Sheep_AO.png', mask: 'sheep/texture/Sheep_Mask.png',
    clips: {
      idle: ['Idle_1', 1], idle2: ['Idle_2', 1], idle3: ['Idle_3', 1], idle5: ['Idle_5', 1], eat: ['Eat_loop', 1],
      walk: ['Walk_F_IP', 1], trot: ['Trot_F_IP', 1], run: ['Run_F_IP', 1], down: ['Lie_start', 0], lie: ['Lie_loop1', 1], lie2: ['Lie_loop2', 1], up: ['Lie_end', 0], leap: ['Jump_Place_IP', 0],
    },
  },
};

function glb(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const dv = new DataView(bin.buffer, bin.byteOffset), N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const T = { 5126: [Float32Array, 'getFloat32', 4], 5125: [Uint32Array, 'getUint32', 4], 5123: [Uint16Array, 'getUint16', 2], 5121: [Uint8Array, 'getUint8', 1] };
  const read = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], s = N[a.type], [C, get, size] = T[a.componentType], r = new C(a.count * s);
    const at = (v.byteOffset || 0) + (a.byteOffset || 0), step = v.byteStride || s * size;
    for (let k = 0; k < a.count; k++) for (let c = 0; c < s; c++) r[k * s + c] = dv[get](at + k * step + c * size, true);
    return r;
  };
  return { j, read };
}

// the models look along +z, animals in the game along +x
const FACE = new THREE.Matrix4().makeRotationY(Math.PI / 2);

for (const [id, A] of Object.entries(ANIMALS)) {
  const { j, read } = glb(`${src}/${A.file}`), skin = j.skins[0], parent = {};
  j.nodes.forEach((n, i) => (n.children || []).forEach((c) => { parent[c] = i; }));
  const nodes = j.nodes.map((n) => {
    const o = new THREE.Object3D();
    if (n.matrix) new THREE.Matrix4().fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale);
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  nodes.forEach((o, i) => parent[i] != null && nodes[parent[i]].add(o));
  const top = nodes.find((o, i) => parent[i] == null);

  // bones worth keeping, parents first
  const depth = (i) => (parent[i] == null ? 0 : 1 + depth(parent[i]));
  const root = j.nodes.findIndex((n) => /^Spine_base/.test(n.name)), keep = [root, ...skin.joints.filter((n) => n !== root && !A.drop.test(j.nodes[n].name))].sort((a, b) => depth(a) - depth(b)), slot = new Map(keep.map((n, i) => [n, i]));
  const up = (n) => { while (n != null && !slot.has(n)) n = parent[n]; return n == null ? -1 : slot.get(n); };
  const inv = read(skin.inverseBindMatrices);
  const bind = (n) => { const i = skin.joints.indexOf(n) * 16; return i < 0 ? new THREE.Matrix4().toArray() : [...inv.subarray(i, i + 16)].map((v) => +v.toFixed(6)); };
  const bones = keep.map((n) => ({ name: j.nodes[n].name.replace(/_\d+$/, ''), parent: up(parent[n]), inv: bind(n) }));
  const nb = bones.length, map = skin.joints.map(up).map((v) => Math.max(0, v));

  // animations: rotation and place of every bone relative to its parent
  const quats = [], places = [], clips = {};
  let frames = 0;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const [name, [from, loop]] of Object.entries(A.clips)) {
    const a = j.animations.find((x) => x.name === A.prefix + from);
    if (!a) throw new Error(`${id}: no animation ${from}`);
    const tracks = a.channels.map((c) => ({ node: nodes[c.target.node], path: c.target.path, t: read(a.samplers[c.sampler].input), v: read(a.samplers[c.sampler].output) }));
    const dur = Math.max(...tracks.map((k) => k.t.at(-1))), n = Math.round(dur * FPS) + (loop ? 0 : 1), foot = [];
    for (let f = 0; f < n; f++) {
      const t = f / FPS;
      for (const k of tracks) {
        let i = 0;
        while (i < k.t.length - 2 && k.t[i + 1] <= t) i++;
        const e = Math.min(i + 1, k.t.length - 1), u = e > i ? Math.min(1, Math.max(0, (t - k.t[i]) / (k.t[e] - k.t[i]))) : 0;
        if (k.path === 'rotation') k.node.quaternion.fromArray(k.v, i * 4).slerp(q.fromArray(k.v, e * 4), u);
        else if (k.path === 'translation') k.node.position.fromArray(k.v, i * 3).lerp(p.fromArray(k.v, e * 3), u);
      }
      top.updateMatrixWorld(true);
      keep.forEach((node, b) => {
        const w = nodes[node].matrixWorld, P = bones[b].parent;
        if (P < 0) M.multiplyMatrices(FACE, w); else M.copy(nodes[keep[P]].matrixWorld).invert().multiply(w);
        M.decompose(p, q, s);
        quats.push(q.x, q.y, q.z, q.w); places.push(p.x, p.y, p.z);
      });
      const g = nodes[keep[bones.findIndex((b) => b.name === A.foot)]].matrixWorld.elements;
      foot.push([g[14], g[13]]); // how far forward, how high
    }
    // where in the cycle the left front foot reaches furthest, and how fast the ground passes under it
    let lead = 0, pace = 0;
    if (loop) {
      const zs = foot.map((f) => f[0]), low = Math.min(...foot.map((f) => f[1])), v = [];
      lead = zs.indexOf(Math.max(...zs)) / n;
      for (let f = 0; f < n; f++) { const e = foot[(f + 1) % n], d = foot[f]; if (e[1] < low + 0.025 && d[1] < low + 0.025 && e[0] < d[0]) v.push((d[0] - e[0]) * FPS); }
      v.sort((x, y) => x - y);
      pace = v.length ? v[v.length >> 1] : 0;
    }
    clips[name] = { at: frames, n, loop, lead: +lead.toFixed(3), pace: +pace.toFixed(3) };
    frames += n;
  }
  // places hardly ever change: keep the fixed ones once
  const span = peak(places), moving = [], fixed = [];
  for (let b = 0; b < nb; b++) {
    let d = 0;
    for (let f = 0; f < frames; f++) for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(places[(f * nb + b) * 3 + c] - places[b * 3 + c]));
    if (d > 0.0015) moving.push(b);
    fixed.push(...places.slice(b * 3, b * 3 + 3).map((v) => +v.toFixed(5)));
  }
  const Q = Int16Array.from(quats, (v) => Math.round(v * 32767)), P = new Int16Array(frames * moving.length * 3);
  for (let f = 0; f < frames; f++) moving.forEach((b, m) => { for (let c = 0; c < 3; c++) P[(f * moving.length + m) * 3 + c] = Math.round((places[(f * nb + b) * 3 + c] / span) * 32767); });

  // the mesh in several levels of detail
  const prim = j.meshes[0].primitives[0], at = prim.attributes, pos = read(at.POSITION), nor = read(at.NORMAL), uv = read(at.TEXCOORD_0), jo = read(at.JOINTS_0), we = read(at.WEIGHTS_0), full = Uint32Array.from(read(prim.indices)), nv = pos.length / 3;
  const extra = new Float32Array(nv * 5);
  for (let i = 0; i < nv; i++) { extra.set(nor.subarray(i * 3, i * 3 + 3), i * 5); extra.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
  if (A.wool) { // a thicker fleece than the model has: the trunk grows along its normals, a little unevenly
    const thick = skin.joints.map((n) => (/^Spine|hip_1_f|hip_b/.test(j.nodes[n].name) ? 1 : /neck_01/.test(j.nodes[n].name) ? 0.6 : 0)), at0 = pos.slice(), key = (i) => `${Math.round(at0[i * 3] * 2e3)},${Math.round(at0[i * 3 + 1] * 2e3)},${Math.round(at0[i * 3 + 2] * 2e3)}`, mean = new Map();
    for (let i = 0; i < nv; i++) { const k = key(i), m = mean.get(k) || mean.set(k, [0, 0, 0]).get(k); for (let c = 0; c < 3; c++) m[c] += nor[i * 3 + c]; } // one direction per place, so that seams stay shut
    for (let i = 0; i < nv; i++) {
      let w = 0;
      for (let c = 0; c < 4; c++) w += we[i * 4 + c] * thick[jo[i * 4 + c]];
      const m = mean.get(key(i)), l = Math.hypot(...m) || 1, [x, y, z] = at0.subarray(i * 3, i * 3 + 3), lump = 0.8 + 0.35 * Math.sin(x * 38 + z * 17) * Math.sin(y * 41 + z * 9) * Math.sin(z * 36 - x * 11);
      for (let c = 0; c < 3; c++) pos[i * 3 + c] += (m[c] / l) * A.wool * w * w * lump;
    }
  }
  const R = peak(pos), chunks = [], lods = [];
  let size = 0;
  const put = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), o = size; chunks.push(b, Buffer.alloc((4 - (b.length % 4)) % 4)); size += Math.ceil(b.length / 4) * 4; return o; };
  for (const tris of A.lods) {
    const idx = tris * 3 >= full.length ? full : MeshoptSimplifier.simplifyWithAttributes(full, pos, 3, extra, 5, [0.25, 0.25, 0.25, 0.6, 0.6], null, tris * 3, 0.2, ['Permissive'])[0];
    const used = new Map(), ix = new Uint16Array(idx.length);
    idx.forEach((v, i) => { if (!used.has(v)) used.set(v, used.size); ix[i] = used.get(v); });
    const n = used.size, position = new Int16Array(n * 4), normal = new Int8Array(n * 4), tex = new Uint16Array(n * 2), bone = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
    for (const [v, i] of used) {
      for (let c = 0; c < 3; c++) { position[i * 4 + c] = Math.round((pos[v * 3 + c] / R) * 32767); normal[i * 4 + c] = Math.round(nor[v * 3 + c] * 127); }
      const u = uv[v * 2], w = 1 - uv[v * 2 + 1];
      tex[i * 2] = Math.round((u - Math.floor(u)) * 65535); tex[i * 2 + 1] = Math.round((w - Math.floor(w)) * 65535);
      const sum = {};
      for (let c = 0; c < 4; c++) if (we[v * 4 + c] > 0) sum[map[jo[v * 4 + c]]] = (sum[map[jo[v * 4 + c]]] || 0) + we[v * 4 + c];
      const top4 = Object.entries(sum).sort((x, y) => y[1] - x[1]), all = top4.reduce((x, y) => x + y[1], 0);
      let left = 255;
      top4.forEach(([b, x], c) => { const k = c === top4.length - 1 ? left : Math.round((x / all) * 255); bone[i * 4 + c] = b; weight[i * 4 + c] = k; left -= k; });
    }
    lods.push({ tris: ix.length / 3, verts: n, index: put(ix), position: put(position), normal: put(normal), uv: put(tex), bone: put(bone), weight: put(weight) });
  }
  const head = { bones, clips, frames, fps: FPS, span, moving, fixed, size: R, lods, quat: put(Q), place: put(P) };
  let json = JSON.stringify(head);
  json += ' '.repeat((4 - ((json.length + 4) % 4)) % 4);
  const len = Buffer.alloc(4); len.writeUInt32LE(json.length);
  fs.writeFileSync(`${out}${id}.bin`, Buffer.concat([len, Buffer.from(json, 'latin1'), ...chunks]));

  // three coats and the cut-out mask as one sheet
  const c = A.cell, im = (...a) => execFileSync('convert', a.map(String)), tmp = `/tmp/pack-${id}`;
  A.sheet.forEach((f, i) => im(`${src}/${f}`, '-alpha', 'off', '(', `${src}/${A.ao}`, '-colorspace', 'gray', '+level', '35%,100%', ')', '-compose', 'multiply', '-composite', '-colorspace', 'sRGB', '-resize', `${c}x${c}!`, '-depth', 8, `${tmp}${i}.png`));
  if (A.mask) im(`${src}/${A.mask}`, '-colorspace', 'gray', '-resize', `${c}x${c}!`, '-depth', 8, `${tmp}3.png`); else im(`${src}/${A.sheet[0]}`, '-alpha', 'extract', '-resize', `${c}x${c}!`, '-depth', 8, `${tmp}3.png`);
  im('(', `${tmp}0.png`, `${tmp}1.png`, '+append', ')', '(', `${tmp}2.png`, `${tmp}3.png`, '+append', ')', '-append', '-type', 'TrueColor', '-quality', 82, `${out}${id}.webp`);
  console.log(id, nb, 'bones', frames, 'frames', 'moving', moving.map((b) => bones[b].name).join(' '), lods.map((l) => `${l.tris}/${l.verts}`).join(' '), (fs.statSync(`${out}${id}.bin`).size / 1024) | 0, 'kB +', (fs.statSync(`${out}${id}.webp`).size / 1024) | 0, 'kB');
  console.log(Object.entries(clips).map(([k, v]) => `${k}:${v.n}${v.loop ? ` lead ${v.lead} pace ${v.pace}` : ''}`).join(' | '));
}
