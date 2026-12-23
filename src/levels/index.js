// The six places. Coordinates are metres, the camera looks towards -z (north).
import { smooth, lerp, clamp, polyDist, spline } from '../core.js';
import { fbm, ridged, noise2 } from '../world/land.js';

/** Signed distance to a coast line: positive on land. `flip` chooses the land side. */
const coastline = (pts, flip = 1) => {
  const p = spline(pts, 6), o = {};
  return (x, z) => {
    polyDist(p, x, z, o);
    return o.d * o.side * flip;
  };
};
const rough = (x, z) => (fbm(x * 0.06, z * 0.06, 3) - 0.5) * 9;

/** Sheer Atlantic cliff: grass right up to the edge, then straight down. */
const cliff = (d, land, x, z) => {
  const e = d + rough(x, z) + (noise2(x * 0.3, z * 0.3) - 0.5) * 2;
  const lip = land + smooth(14, 0, e) * 0.6;
  const s = smooth(-5.5, 0.5, e);
  return lerp(-7, lip, s * 0.86 + 0.14 * smooth(-1.5, 1.2, e));
};
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

const meadow = {
  id: 'meadow', seed: 11, yaw: 0, moods: ['mist', 'morning'], flock: 22, tutorial: true,
  ground(x, z) {
    const r = Math.hypot(x, z * 0.9);
    let h = 11 + (fbm(x * 0.013 + 4, z * 0.013, 3) - 0.5) * 8 + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 1.3;
    h += smooth(60, 130, -x - z * 0.15) * 7;                                // wooded rise in the west
    const m = smooth(120, 420, r + z * -0.35);
    h += m * (16 + 120 * ridged(x * 0.0042 + 1.7, z * 0.0042 + 0.4, 5) * smooth(170, 460, -z + Math.abs(x) * 0.25));
    return h;
  },
  heather: (x, z) => smooth(105, 190, Math.hypot(x, z)) * 0.9 + smooth(14, 4, Math.hypot(x + 62, z - 18)) * 0.6,
  sand: () => 0,
  rivers: [{ width: 9, pts: [[95, -330], [70, -230], [92, -170], [62, -125], [78, -92], [50, -66], [40, -38], [58, -12], [64, 14], [42, 38], [36, 64], [52, 96], [44, 140], [60, 200], [50, 330]] }],
  paths: [
    { pts: [[-4, 130], [2, 84], [4, 50], [-2, 16], [2, -14], [12, -30], [16, -34]] },
    { pts: [[2, -14], [-10, -42], [-14, -80], [-34, -130], [-30, -180]], strength: 0.6 },
    { pts: [[-2, 16], [-26, 10], [-50, 24]], strength: 0.45 },
  ],
  dirt: [{ x: 15, z: -47, r: 9, s: 0.55 }],
  walls: [
    { pts: [[-22, 128], [-30, 92], [-26, 66], [-36, 44], [-34, 26]] },
    { pts: [[-36, 12], [-44, -14], [-62, -30], [-66, -62], [-50, -96], [-54, -130]] },
  ],
  goal: { type: 'pen', x: 15, z: -47, w: 21, d: 16, yaw: 0.12, gate: 6, side: 's' },
  trees: [
    { type: 'oak', x: -21, z: 0, scale: 1.35 },
    { type: 'oak', x: 26, z: 82, scale: 0.9 },
    { type: ['ash', 'ash', 'oak', 'birch', 'spruce'], x: -78, z: 40, rx: 36, rz: 62, n: 95, gap: 0.82 },
    { type: ['spruce', 'spruce', 'ash'], x: -96, z: -50, rx: 26, rz: 52, n: 55, gap: 0.85 },
    { type: ['ash', 'oak'], x: 98, z: 62, rx: 28, rz: 46, n: 45, gap: 0.85 },
    { type: ['ash', 'birch'], x: 108, z: -60, rx: 20, rz: 60, n: 34, gap: 0.9 },
    { type: ['ash', 'spruce'], x: 20, z: -165, rx: 55, rz: 10, n: 34, gap: 0.85 },
    { type: 'thorn', x: -12, z: -100, scale: 1.1 },
  ],
  rocks: [
    { x: -9, z: -24, r: 3.1, sy: 1.25, v: 1 }, { x: -12.5, z: -21.5, r: 1.5 }, { x: -6, z: -21, r: 1.1 },
    { x: -52, z: 2, r: 2.4, sy: 1.1 }, { x: -55, z: 7, r: 1.4 }, { x: -48, z: 6, r: 1 },
    { x: -9, z: -22, rx: 9, n: 10 }, { x: -50, z: 5, rx: 12, n: 12 }, { x: 10, z: 0, rx: 100, n: 26, size: [0.2, 0.7] },
    { x: 40, z: -110, rx: 20, n: 8, size: [0.5, 1.5] },
    { x: 27, z: 22, r: 1.9, sy: 0.9 }, { x: 29.6, z: 20.4, r: 1.2 }, { x: -24, z: 34, r: 1.6 }, { x: 62, z: -22, r: 2.6, sy: 1 },
  ],
  shrubs: [
    { kind: 'gorse', x: 78, z: -30, rx: 22, rz: 40, n: 20 }, { kind: 'gorse', x: -30, z: -115, rx: 18, n: 9 },
    { kind: 'heather', x: -52, z: 6, rx: 13, n: 14 }, { kind: 'heather', x: -8, z: -22, rx: 9, n: 8 },
    { kind: 'heather', x: 88, z: 0, rx: 22, rz: 50, n: 24 },
    { kind: 'heather', x: 27, z: 21, rx: 5, n: 7 }, { kind: 'gorse', x: 64, z: -23, rx: 7, n: 5 }, { kind: 'gorse', x: -26, z: 35, rx: 4, n: 3 },
    { kind: 'fern', x: -40, z: 40, rx: 12, rz: 50, n: 40 }, { kind: 'fern', x: 70, z: 60, rx: 14, rz: 30, n: 20 },
  ],
  keep: [[-2, 50, 18], [2, 66, 8]],
  bounds: box(-66, 92, -118, 104),
  sheep: [{ x: -4, z: 47, n: 22, r: 13 }],
  dog: [5, 70],
  hares: [[-10, -70], [24, 10], [-22, 60], [70, 20]],
  life: { gulls: 0, crows: 7, larks: 2, swallows: 5, seeds: 46, butterflies: 14 },
};

const cliffs = {
  id: 'cliffs', seed: 23, yaw: 0, moods: ['sea', 'sea'], flock: 36,
  coast: coastline([[-70, 400], [-58, 180], [-62, 110], [-70, 60], [-60, 22], [-45, 0], [-48, -20], [-72, -34], [-112, -40], [-138, -62], [-124, -96], [-78, -112], [-20, -116], [20, -122], [60, -138], [90, -190], [110, -300], [90, -480]], 1),
  ground(x, z) {
    let h = 21 + (fbm(x * 0.012 + 8, z * 0.012, 3) - 0.5) * 9 + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 1.2;
    h -= smooth(60, -70, x) * 2.5;
    h += smooth(58, 210, x + z * 0.12) * (18 + 60 * ridged(x * 0.008, z * 0.008 + 3, 5));   // mountain flank in the east
    h = cliff(this.coast(x, z), h, x, z);
    const isle = (cx, cz, r, a) => a * smooth(r, r * 0.15, Math.hypot(x - cx, (z - cz) * 1.3) + rough(x, z) * 2);
    h = Math.max(h, -7 + isle(-250, -330, 90, 34) + isle(-130, -430, 60, 22) + isle(-320, -120, 40, 16));
    h = Math.max(h, -8 + smooth(150, 480, x * 0.9 - z * 0.6 - 60) * 190 * ridged(x * 0.0044 + 2, z * 0.0044, 5) * smooth(90, 260, -z));
    return h;
  },
  heather: (x, z) => smooth(46, 70, x) * 1.0 + smooth(10, 3, Math.hypot(x + 30, z - 70)) * 0.5,
  rivers: [{ width: 7, pts: [[170, -30], [120, -14], [92, 4], [70, 0], [58, 16], [40, 26], [30, 44], [14, 58], [6, 80], [-10, 102], [-34, 120], [-66, 125]], bank: 6, depth: 0.8 }],
  paths: [
    { pts: [[96, 74], [66, 58], [44, 44], [33, 32], [20, 24], [6, 6], [-6, -20], [-10, -40]] },
    { pts: [[20, 24], [40, 6], [44, -24], [30, -52]], strength: 0.55 },
    { pts: [[6, 6], [-16, 14], [-30, 30], [-34, 60]], strength: 0.4 },
  ],
  dirt: [{ x: -14, z: 7, r: 5, s: 0.7 }],
  bridges: [{ x: 35.5, z: 35.5, yaw: 0.86, len: 13, width: 4.6 }],
  walls: [
    { pts: [[-7, -19], [-22, -22], [-36, -38], [-34, -62], [-18, -78], [6, -82], [26, -72], [34, -50], [28, -30], [14, -19], [2, -17.5]] },
    { pts: [[-48, 100], [-40, 70], [-46, 40], [-40, 10], [-41, -20]] },
  ],
  goal: { type: 'zone', x: -2, z: -50, r: 23, gateMid: [-2.5, -18.5], out: [0, 1] },
  trees: [
    { type: 'oak', x: 18, z: -36, scale: 1.05 },
    { type: 'thorn', x: 52, z: 58 }, { type: 'thorn', x: 66, z: -22, scale: 0.9 }, { type: 'thorn', x: -28, z: 84, scale: 1.1 },
    { type: 'thorn', x: 70, z: 20, rx: 26, rz: 70, n: 9 },
  ],
  dolmens: [{ x: -14, z: 3, yaw: 0.4, s: 1.25 }],
  solids: [[-14, 1, 2.6]],
  rocks: [
    { x: -14, z: 3, rx: 9, n: 14, size: [0.2, 0.7] }, { x: 34, z: -4, r: 1.7 }, { x: 32, z: -2, r: 1.1 }, { x: 36, z: -1, r: 0.9 },
    { x: -34, z: 96, r: 2.6, sy: 1.1 }, { x: -30, z: 99, r: 1.6 }, { x: 70, z: 0, rx: 40, rz: 110, n: 50, size: [0.4, 1.8] },
    { x: 0, z: 0, rx: 60, rz: 90, n: 18, size: [0.2, 0.6] },
    { x: 24, z: 28, r: 2.1, sy: 0.9 }, { x: 26.8, z: 26.6, r: 1.3 }, { x: -26, z: 22, r: 1.8 }, { x: 14, z: 56, r: 1.5 }, { x: 50, z: 26, r: 2.4, sy: 1.1 },
  ],
  shrubs: [
    { kind: 'gorse', x: 32, z: -4, rx: 6, n: 7 }, { kind: 'gorse', x: -36, z: 90, rx: 10, rz: 26, n: 16 },
    { kind: 'gorse', x: 60, z: 70, rx: 18, n: 10 }, { kind: 'heather', x: 72, z: 0, rx: 24, rz: 90, n: 85, scale: 1.1 },
    { kind: 'gorse', x: 62, z: -60, rx: 14, rz: 30, n: 10 }, { kind: 'heather', x: 44, z: 72, rx: 14, n: 16 },
    { kind: 'heather', x: 25, z: 28, rx: 5, n: 7 }, { kind: 'heather', x: -26, z: 23, rx: 5, n: 6 }, { kind: 'gorse', x: 51, z: 27, rx: 6, n: 5 }, { kind: 'heather', x: 14, z: 57, rx: 4, n: 5 },  { kind: 'fern', x: 30, z: 60, rx: 24, n: 14 },
  ],
  keep: [[-2, -18, 10], [-14, 3, 4]],
  bounds: box(-80, 88, -122, 112),
  sheep: [
    { x: -10, z: 14, n: 9, r: 7 }, { x: 22, z: 2, n: 8, r: 8 }, { x: 44, z: -14, n: 4, r: 5 }, { x: -30, z: 48, n: 6, r: 7 },
    { x: 6, z: 36, n: 7, r: 7 }, { x: 58, z: 60, n: 1, r: 1 }, { x: -22, z: -6, n: 1, r: 1 },
  ],
  dog: [62, 66],
  hares: [[50, -40], [-20, 40], [70, 80]],
  life: { gulls: 16, crows: 0, larks: 1, puffins: 9, seeds: 24, butterflies: 8, boat: [-150, -190] },
};

const bridge = {
  id: 'bridge', seed: 37, yaw: 0, moods: ['shower', 'after'], flock: 44,
  ground(x, z) {
    const valley = Math.abs(z - 8 - 10 * Math.sin(x * 0.03));
    let h = 7.5 + smooth(4, 70, valley) * 6 + (fbm(x * 0.014 + 1, z * 0.014 + 6, 3) - 0.5) * 7 + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 1.1;
    h += smooth(85, 180, -x) * 12;
    h += smooth(110, 420, -z) * (12 + 150 * ridged(x * 0.0040 + 6.2, z * 0.0040 + 2.1, 5) * smooth(150, 430, -z));
    // the lough in the north-east
    const l = Math.hypot((x - 92) / 46, (z + 96) / 30) + (noise2(x * 0.05, z * 0.05) - 0.5) * 0.35;
    h = lerp(5.2, h, smooth(0.75, 1.25, l));
    return h;
  },
  lakes: [{ x: 92, z: -96, rx: 62, rz: 44, y: 6.4 }],
  heather: (x, z) => smooth(60, 120, -x) * 0.85 + smooth(120, 190, -z) * 0.8,
  sand: () => 0,
  rivers: [{ width: 10.5, bank: 9, depth: 1.0, pts: [[-330, -40], [-200, -10], [-130, 14], [-92, 2], [-60, -8], [-30, 6], [0, 16], [30, 14], [58, 2], [90, 6], [130, 26], [200, 40], [330, 60]] }],
  paths: [
    { pts: [[20, 128], [14, 92], [2, 66], [4, 42], [1, 24], [0, 8], [-4, -12], [-16, -34], [-26, -52], [-30, -62]] },
    { pts: [[-4, -12], [16, -30], [40, -44], [50, -80], [40, -130]], strength: 0.55 },
    { pts: [[2, 66], [-40, 60], [-90, 74]], strength: 0.5 },
  ],
  dirt: [{ x: -30, z: -73, r: 9, s: 0.5 }, { x: -10, z: -66, r: 5, s: 0.7 }, { x: 0.5, z: 26, r: 5, s: 0.7 }, { x: -1, z: 4, r: 4, s: 0.7 }],
  bridges: [{ x: 0.5, z: 15.5, yaw: Math.PI / 2 + 0.05, len: 17, width: 5.4, stone: true }],
  walls: [
    { pts: [[-80, 40], [-50, 34], [-30, 32], [-12, 34]] }, { pts: [[14, 34], [34, 32], [62, 26], [86, 34]] },
    { pts: [[-60, -26], [-56, -56], [-64, -92]] }, { pts: [[8, -46], [6, -76], [14, -100], [40, -108]] },
    { pts: [[60, 60], [44, 78], [48, 104]] },
  ],
  houses: [{ x: -7, z: -72, yaw: 0.2, w: 5, d: 10, door: 1, smoke: true, tone: 'white' }, { x: 60, z: -34, yaw: 1.2, w: 4.4, d: 8, smoke: false, tone: 'stone' }],
  goal: { type: 'pen', x: -30, z: -74, w: 24, d: 18, yaw: 0.1, gate: 6.5, side: 's', wall: 'wall' },
  trees: [
    { type: 'ash', x: 4, z: -80, scale: 1.2 }, { type: 'oak', x: -26, z: 54, scale: 1.2 }, { type: 'birch', x: 24, z: 4, rx: 8, rz: 5, n: 4 },
    { type: ['ash', 'oak', 'birch'], x: -92, z: 64, rx: 26, rz: 30, n: 42, gap: 0.85 }, { type: ['ash', 'birch'], x: 92, z: 80, rx: 30, rz: 36, n: 46, gap: 0.85 },
    { type: ['spruce'], x: -104, z: -60, rx: 26, rz: 44, n: 52, gap: 0.8 }, { type: ['birch', 'ash'], x: 74, z: -70, rx: 18, rz: 10, n: 12 },
  ],
  stones: [{ x: 34, z: -66, n: 7, r: 7 }],
  rocks: [{ x: 0, z: 30, rx: 90, rz: 80, n: 40, size: [0.2, 0.9] }, { x: -44, z: -40, r: 2, sy: 1 }, { x: 70, z: 50, r: 2.4 },
    { x: -20, z: 40, r: 1.7 }, { x: -22.6, z: 41.4, r: 1.2 }, { x: 14, z: 36, r: 1.4 }, { x: 8, z: -34, r: 2, sy: 0.9 }, { x: 52, z: -40, r: 2.2 }],
  shrubs: [
    { kind: 'gorse', x: 40, z: 42, rx: 26, rz: 8, n: 14 }, { kind: 'gorse', x: -70, z: 26, rx: 20, rz: 8, n: 10 }, { kind: 'heather', x: -76, z: -40, rx: 22, rz: 40, n: 36 },
    { kind: 'fern', x: -86, z: 50, rx: 26, rz: 26, n: 40 }, { kind: 'fern', x: 80, z: 60, rx: 24, rz: 26, n: 34 }, { kind: 'reed', x: 86, z: -82, rx: 34, rz: 26, n: 40 },
    { kind: 'heather', x: 40, z: -110, rx: 30, rz: 12, n: 20 },
    { kind: 'heather', x: -21, z: 41, rx: 5, n: 7 }, { kind: 'gorse', x: 9, z: -35, rx: 5, n: 4 }, { kind: 'heather', x: 52, z: -41, rx: 6, n: 7 }, { kind: 'heather', x: 14, z: 37, rx: 4, n: 4 },
  ],
  keep: [[0, 62, 14], [34, -66, 8], [0, 15, 13], [-28, -58, 8]],
  bounds: box(-92, 96, -112, 108),
  sheep: [{ x: -4, z: 64, n: 20, r: 12 }, { x: 34, z: 56, n: 10, r: 8 }, { x: -44, z: 50, n: 9, r: 7 }, { x: 30, z: -24, n: 5, r: 5 }],
  dog: [12, 82],
  hares: [[30, -50], [-40, -30], [50, 66]],
  life: { gulls: 0, crows: 6, larks: 1, swallows: 6, seeds: 30, heron: [-14, 8], donkey: [22, -88], butterflies: 6, farmer: [-19, -61] },
};

const strand = {
  id: 'strand', seed: 53, yaw: 0, moods: ['golden', 'sunset'], flock: 55,
  coast: coastline([[-420, 60], [-200, 34], [-120, 18], [-70, 26], [-30, 14], [10, 16], [50, 26], [90, 14], [150, 30], [260, 20], [420, 40]], 1),
  ground(x, z) {
    const d = this.coast(x, z);
    const dunes = 3.4 + smooth(4, 60, d) * 5 + (fbm(x * 0.03 + 3, z * 0.03, 3) - 0.5) * 7 * smooth(0, 24, d) + (fbm(x * 0.08, z * 0.08, 2) - 0.5) * 1.6;
    let h = lerp(-5, dunes, smooth(-78, 16, d + rough(x, z) * 0.6) ** 0.9);
    h += smooth(110, 420, z) * 60 * ridged(x * 0.005, z * 0.005, 4);
    // the island, and the sand bar that joins it at low tide
    const i = Math.hypot((x + 6) / 1.25, z + 92) + rough(x, z) * 0.7;
    const isle = lerp(-5, 6.5 + (fbm(x * 0.03, z * 0.03 + 7, 3) - 0.5) * 5, smooth(46, 26, i));
    const bar = Math.abs(x + 2 - 9 * Math.sin(z * 0.045)) + (noise2(x * 0.07, z * 0.07) - 0.5) * 5;
    const spit = lerp(-4, 0.95 + (noise2(x * 0.05, z * 0.05) - 0.5) * 0.4, smooth(30, 9, bar)) - smooth(30, 60, z) * 20 - smooth(-88, -112, z) * 20;
    h = Math.max(h, isle, spit);
    const far = (cx, cz, r, a, q) => a * smooth(r, r * 0.1, Math.hypot(x - cx, (z - cz) * 1.6)) * (0.35 + 0.9 * ridged(x * 0.009 + q, z * 0.009, 4));
    return Math.max(h, -6 + far(-190, -400, 170, 90, 1) + far(150, -470, 150, 70, 5) + far(330, -250, 90, 46, 9) + far(-360, -160, 80, 40, 3));
  },
  heather: (x, z) => smooth(80, 120, z) * 0.6 + smooth(12, 4, Math.hypot(x - 14, z + 100)) * 0.7,
  sand: (x, z, h) => smooth(2.7, 1.7, h + (noise2(x * 0.12, z * 0.12) - 0.5) * 1.6),
  paths: [
    { pts: [[30, 130], [24, 96], [6, 70], [2, 44], [-2, 28]] }, { pts: [[6, 70], [-40, 74], [-90, 60]], strength: 0.5 },
    { pts: [[-4, -52], [-8, -70], [-10, -86]], strength: 0.45, ruts: false },
  ],
  walls: [
    { pts: [[-92, 84], [-60, 92], [-30, 88], [-8, 92]] }, { pts: [[14, 92], [42, 86], [80, 92]] },
    { pts: [[-22, -100], [-14, -110], [4, -112], [14, -104]] },
  ],
  houses: [{ x: 46, z: 74, yaw: 0.9, w: 4.8, d: 9.5, smoke: true, tone: 'white' }],
  goal: { type: 'zone', x: -6, z: -90, r: 26 },
  trees: [{ type: 'thorn', x: 12, z: -88, scale: 1.15 }, { type: 'thorn', x: -30, z: 78, scale: 1 }, { type: 'thorn', x: 60, z: 96, rx: 40, rz: 8, n: 8 }, { type: 'thorn', x: -70, z: 100, rx: 30, rz: 8, n: 6 }],
  stones: [{ x: -20, z: -84, n: 1, r: 0 }],
  boats: [{ x: 38, z: 18, yaw: 0.7 }],
  solids: [[38, 18, 1.6]],
  rocks: [
    { x: 70, z: 0, rx: 34, rz: 18, n: 30, size: [0.4, 1.6] }, { x: -80, z: 6, rx: 26, rz: 16, n: 24, size: [0.4, 1.6] }, { x: -10, z: -96, rx: 40, rz: 30, n: 26, size: [0.3, 1.2] },
    { x: 6, z: 70, rx: 90, rz: 26, n: 14, size: [0.2, 0.7] },
    { x: -24, z: 44, r: 1.8 }, { x: 22, z: 60, r: 1.6 }, { x: 60, z: 40, r: 2.3, sy: 1 },
  ],
  shrubs: [
    { kind: 'marram', x: 0, z: 36, rx: 100, rz: 14, n: 150 }, { kind: 'marram', x: -6, z: -90, rx: 40, rz: 32, n: 60 },
    { kind: 'gorse', x: 70, z: 70, rx: 24, rz: 16, n: 14 }, { kind: 'gorse', x: -64, z: 70, rx: 20, rz: 12, n: 12 }, { kind: 'heather', x: 14, z: -102, rx: 10, n: 12 },
    { kind: 'heather', x: 22, z: 61, rx: 5, n: 6 }, { kind: 'heather', x: 60, z: 41, rx: 6, n: 8 }, { kind: 'heather', x: -24, z: 45, rx: 4, n: 5 },
  ],
  keep: [[4, 60, 14], [-3, 20, 12], [-4, -48, 9], [-6, -84, 8]],
  bounds: box(-104, 100, -132, 104),
  sheep: [{ x: 0, z: 62, n: 20, r: 12 }, { x: -46, z: 52, n: 14, r: 9 }, { x: 40, z: 46, n: 12, r: 8 }, { x: -24, z: 22, n: 6, r: 6 }, { x: 68, z: 60, n: 3, r: 3 }],
  dog: [16, 84],
  hares: [[-60, 60], [70, 78]],
  life: { gulls: 12, crows: 0, larks: 1, seals: [[64, -18], [67, -14], [-62, -20], [60, -22]], waders: 14, boat: [70, -130], butterflies: 0 },
};

/** The big one: six cottages' worth of fields on a headland, and a second dog to help. */
const ceann = {
  id: 'ceann', seed: 97, yaw: 0, moods: ['sea', 'golden'], flock: 150, mate: [-30, 100],
  coast: coastline([[-88, 420], [-92, 160], [-84, 100], [-90, 52], [-80, 12], [-72, -28], [-46, -58], [-28, -80], [-16, -122], [4, -146], [40, -150], [72, -134], [110, -152], [170, -230], [200, -420]], 1),
  ground(x, z) {
    let h = 19 + (fbm(x * 0.011 + 41, z * 0.011, 3) - 0.5) * 8 + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 0.9;
    h += smooth(-40, -120, z) * 3 - smooth(-20, -80, x) * 2 + smooth(82, 220, x) * (14 + 62 * ridged(x * 0.007 + 9, z * 0.007, 5));
    h = cliff(this.coast(x, z), h, x, z);
    const isle = (cx, cz, r, a) => a * smooth(r, r * 0.15, Math.hypot(x - cx, (z - cz) * 1.3) + rough(x, z) * 2);
    h = Math.max(h, -7 + isle(-170, -330, 70, 26) + isle(-90, -390, 36, 14) + isle(-310, -100, 60, 20));
    return Math.max(h, -8 + smooth(150, 480, x * 0.9 - z * 0.6 - 60) * 180 * ridged(x * 0.0045 + 11, z * 0.0045, 5) * smooth(90, 270, -z));
  },
  heather: (x, z) => smooth(74, 100, x) * 0.9 + smooth(-64, -82, x) * 0.6,
  rivers: [{ width: 6.5, bank: 6, depth: 0.8, pts: [[210, -110], [150, -88], [104, -66], [84, -36], [71, -6], [58, 20], [45, 46], [26, 74], [8, 98], [-6, 124], [-26, 180], [-60, 330]] }],
  paths: [
    { pts: [[-38, 126], [-30, 104], [-22, 70], [-8, 36], [2, 8], [10, -24], [20, -56], [27, -82]] },
    { pts: [[-76, 36], [-40, 24], [2, 8], [36, 0], [71, -7], [104, -16]], strength: 0.7 },
    { pts: [[-26, 92], [14, 90], [44, 88], [74, 64]], strength: 0.5 },
  ],
  dirt: [{ x: 2, z: 8, r: 6, s: 0.55 }, { x: -52, z: 98, r: 7, s: 0.55 }, { x: 28, z: -80, r: 5, s: 0.5 }],
  bridges: [{ x: 70.5, z: -5, yaw: -0.24, len: 12, width: 4.6 }, { x: 14, z: 90, yaw: 0, len: 13, width: 4.4 }],
  walls: [
    { pts: [[-17, 38], [-12, 22], [-38, 33], [-64, 41], [-68, 62], [-56, 82], [-34, 80], [-27, 64]] },
    { pts: [[8, 27], [12, 14], [42, 9], [44, 22], [34, 44], [16, 64], [-3, 62], [0, 46]] },
    { pts: [[-4, -14], [-8, -2], [-36, 12], [-61, 18], [-59, -6], [-42, -28], [-14, -42], [2, -34]] },
    { pts: [[18, -22], [14, -6], [40, -12], [58, -16], [64, -34], [57, -54], [36, -60], [26, -47]] },
    { pts: [[20, -84], [10, -96], [6, -114], [14, -130], [32, -137], [50, -130], [59, -113], [54, -95], [38, -84]] },
  ],
  houses: [
    { x: -58, z: 100, yaw: 1.1, w: 4.8, d: 9.5, smoke: true, tone: 'heather' }, { x: -44, z: 112, yaw: 1.5, w: 4.6, d: 8.5, smoke: true, tone: 'heather' },
    { x: 66, z: 84, yaw: 0.5, w: 4.6, d: 8.5, smoke: true, tone: 'heather' }, { x: 92, z: -40, yaw: -0.5, w: 4.4, d: 8, smoke: false, tone: 'heather' },
  ],
  goal: { type: 'zone', x: 32, z: -111, r: 23, gateMid: [29, -84], out: [-0.25, 0.97] },
  stones: [{ x: -52, z: -44, n: 7, r: 5 }, { x: 88, z: 24, n: 9, r: 6.5 }], dolmens: [{ x: 82, z: 54, yaw: 0.7, s: 1.35 }, { x: -66, z: -20, yaw: 2, s: 0.9 }],
  solids: [[82, 52, 2.7], [-66, -21.5, 1.9]],
  trees: [
    { type: 'oak', x: 36, z: -120, scale: 1.1 }, { type: 'thorn', x: -50, z: 56 }, { type: 'ash', x: 24, z: 52, scale: 0.95 }, { type: 'thorn', x: 48, z: -26 }, { type: 'thorn', x: -30, z: -2, scale: 0.9 },
    { type: ['ash', 'thorn', 'birch'], x: 98, z: 80, rx: 20, rz: 30, n: 20 }, { type: 'thorn', x: 98, z: -80, rx: 20, rz: 30, n: 8 },
  ],
  rocks: [
    { x: 92, z: -40, rx: 24, rz: 70, n: 44, size: [0.4, 1.8] }, { x: -10, z: 10, rx: 70, rz: 90, n: 20, size: [0.2, 0.6] },
    { x: -36, z: 60, r: 1.9 }, { x: 36, z: -34, r: 2.1, sy: 1 }, { x: 88, z: 2, r: 2.4, sy: 1.1 }, { x: 46, z: 74, r: 1.8 }, { x: 4, z: -66, r: 2.2, sy: 1.1 }, { x: 6.8, z: -67.5, r: 1.4 }, { x: 46, z: -102, r: 1.7 },
  ],
  shrubs: [
    { kind: 'heather', x: 92, z: -20, rx: 18, rz: 80, n: 74, scale: 1.15 }, { kind: 'gorse', x: 88, z: 10, rx: 16, rz: 80, n: 24 }, { kind: 'gorse', x: -80, z: 60, rx: 10, rz: 60, n: 20 }, { kind: 'heather', x: -76, z: 30, rx: 10, rz: 80, n: 34 },
    { kind: 'heather', x: 40, z: 78, rx: 22, rz: 12, n: 18 }, { kind: 'gorse', x: 30, z: 98, rx: 14, rz: 10, n: 9 }, { kind: 'gorse', x: -34, z: -54, rx: 12, rz: 7, n: 9 }, { kind: 'heather', x: 5, z: -67, rx: 6, n: 9 },
    { kind: 'heather', x: -36, z: 61, rx: 4, n: 5 }, { kind: 'heather', x: 36, z: -35, rx: 5, n: 7 }, { kind: 'gorse', x: 45, z: -103, rx: 5, n: 4 }, { kind: 'fern', x: 72, z: 50, rx: 14, rz: 40, n: 24 },
  ],
  keep: [[2, 8, 9], [-23, 50, 9], [4, 36, 9], [-2, -24, 9], [22, -34, 9], [29, -80, 9], [71, -5, 9], [14, 90, 9], [-30, 100, 8]],
  bounds: box(-94, 104, -142, 114),
  sheep: [{ x: -44, z: 58, n: 32, r: 14 }, { x: 22, z: 32, n: 34, r: 14 }, { x: -34, z: -8, n: 34, r: 15 }, { x: 42, z: -34, n: 30, r: 13 }, { x: 88, z: 40, n: 10, r: 7 }, { x: -10, z: 82, n: 5, r: 4 }, { x: 14, z: -70, n: 3, r: 3 }, { x: 94, z: -22, n: 2, r: 2 }],
  dog: [-22, 104],
  hares: [[54, 100], [2, -72], [-70, 30]],
  life: { gulls: 16, crows: 5, larks: 2, swallows: 6, seeds: 36, puffins: 7, donkey: [60, 60], boat: [-150, -200], butterflies: 8, farmer: [-46, 98] },
};

const home = {
  id: 'home', seed: 71, yaw: 0, moods: ['sunset', 'dusk'], flock: 80,
  coast: coastline([[-76, 420], [-84, 160], [-88, 90], [-80, 44], [-68, 14], [-74, -14], [-108, -28], [-142, -44], [-150, -78], [-116, -108], [-66, -124], [-30, -142], [30, -150], [80, -176], [130, -260], [150, -420]], 1),
  ground(x, z) {
    let h = 17 + (fbm(x * 0.011 + 21, z * 0.011, 3) - 0.5) * 7 + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 0.9;
    h += smooth(-20, -120, z) * 2 + smooth(75, 220, x) * (14 + 60 * ridged(x * 0.007 + 4, z * 0.007, 5));
    h = cliff(this.coast(x, z), h, x, z);
    const isle = (cx, cz, r, a) => a * smooth(r, r * 0.15, Math.hypot(x - cx, (z - cz) * 1.3) + rough(x, z) * 2);
    h = Math.max(h, -7 + isle(-230, -300, 70, 28) + isle(-300, -60, 60, 20));
    return Math.max(h, -8 + smooth(150, 480, x * 0.8 - z * 0.7 - 60) * 170 * ridged(x * 0.0046 + 7, z * 0.0046, 5) * smooth(100, 280, -z));
  },
  heather: (x, z) => smooth(66, 96, x) * 0.9 + smooth(-62, -78, x) * 0.5,
  rivers: [{ width: 6.5, bank: 6, depth: 0.8, pts: [[200, -120], [140, -96], [104, -70], [84, -40], [74, -10], [60, 16], [54, 44], [62, 76], [50, 110], [58, 170], [40, 330]] }],
  paths: [
    { pts: [[10, 126], [8, 90], [6, 62], [4, 38], [2, 14], [0, -10], [-6, -34], [-16, -56], [-22, -70]] },
    { pts: [[4, 26], [-24, 24], [-54, 30], [-72, 44]], strength: 0.65 }, { pts: [[3, 20], [28, 18], [58, 22], [92, 34]], strength: 0.65 },
    { pts: [[-6, -34], [20, -52], [36, -84], [30, -120]], strength: 0.45 },
  ],
  dirt: [{ x: -26, z: -84, r: 12, s: 0.5 }, { x: 3, z: 22, r: 6, s: 0.5 }, { x: -48, z: -68, r: 6, s: 0.6 }],
  bridges: [{ x: 59, z: 21.5, yaw: 0.12, len: 12, width: 4.4 }],
  walls: [
    { pts: [[-4, 32], [-22, 31], [-52, 37], [-60, 60], [-54, 86], [-30, 92], [-2, 88]] }, { pts: [[-2, 88], [-1, 72]] }, { pts: [[-3, 54], [-4, 32]] },
    { pts: [[12, 88], [30, 92], [46, 84], [44, 60], [46, 32], [28, 28], [10, 30]] }, { pts: [[12, 88], [13, 74]] }, { pts: [[12, 56], [10, 30]] },
    { pts: [[-7, 14], [-26, 16], [-52, 20], [-60, 2], [-54, -22], [-34, -28], [-14, -24]] }, { pts: [[-14, -24], [-11, -14]] }, { pts: [[-8, 2], [-7, 14]] },
    { pts: [[10, 12], [28, 10], [50, 12], [62, -10], [58, -34], [36, -42], [10, -34]] }, { pts: [[10, 12], [8, 0]] }, { pts: [[6, -16], [8, -28], [10, -34]] },
    { pts: [[14, -62], [22, -80], [16, -108]] },
  ],
  houses: [
    { x: -50, z: -72, yaw: 0.35, w: 5, d: 10.5, smoke: true, tone: 'white' }, { x: -58, z: -48, yaw: 1.3, w: 4.6, d: 9, smoke: true, tone: 'stone' },
    { x: 0, z: -92, yaw: -0.4, w: 4.6, d: 9, smoke: true, tone: 'ochre' }, { x: 84, z: 6, yaw: 0.5, w: 4.4, d: 8, smoke: false, tone: 'stone' },
  ],
  lighthouse: [-122, -72],
  goal: { type: 'pen', x: -24, z: -88, w: 30, d: 24, yaw: 0.06, gate: 7, side: 's', wall: 'wall' },
  stones: [{ x: -66, z: 74, n: 8, r: 6 }], dolmens: [{ x: 72, z: -64, yaw: 1, s: 1.2 }],
  solids: [[72, -66, 2.4], [-122, -72, 3]],
  trees: [
    { type: 'ash', x: -36, z: -64, scale: 1.05 }, { type: 'thorn', x: 30, z: -58 }, { type: 'oak', x: 28, z: 52, scale: 1 }, { type: 'thorn', x: -30, z: 60 }, { type: 'thorn', x: 26, z: -14 },
    { type: ['ash', 'thorn', 'birch'], x: 92, z: 74, rx: 20, rz: 40, n: 26 }, { type: ['ash', 'spruce'], x: 104, z: -30, rx: 16, rz: 44, n: 30 },
  ],
  rocks: [{ x: 90, z: -50, rx: 24, rz: 60, n: 36, size: [0.4, 1.8] }, { x: -10, z: 10, rx: 70, rz: 90, n: 22, size: [0.2, 0.6] },
    { x: 44, z: 20, r: 2, sy: 0.95 }, { x: 46.6, z: 21.5, r: 1.3 }, { x: -44, z: 24, r: 1.8 }, { x: 24, z: -46, r: 2.2, sy: 1.1 }],
  shrubs: [
    { kind: 'gorse', x: -72, z: 20, rx: 9, rz: 60, n: 26 }, { kind: 'heather', x: -70, z: 0, rx: 10, rz: 70, n: 34 }, { kind: 'heather', x: 84, z: -20, rx: 18, rz: 70, n: 60, scale: 1.1 },
    { kind: 'gorse', x: 74, z: 60, rx: 14, rz: 30, n: 14 }, { kind: 'gorse', x: 34, z: -100, rx: 12, n: 8 },
    { kind: 'heather', x: 45, z: 21, rx: 6, n: 9 }, { kind: 'heather', x: -44, z: 25, rx: 5, n: 7 }, { kind: 'heather', x: 24, z: -47, rx: 6, n: 8 }, { kind: 'fern', x: 66, z: 40, rx: 14, rz: 50, n: 24 },
  ],
  keep: [[2, 20, 9], [-20, -62, 9], [-66, 74, 8], [-1, 63, 9], [12, 65, 9], [-10, -6, 9], [7, -8, 9]],
  bounds: box(-96, 96, -136, 108),
  sheep: [{ x: -28, z: 66, n: 24, r: 13 }, { x: 28, z: 66, n: 18, r: 11 }, { x: -34, z: -4, n: 18, r: 11 }, { x: 32, z: -14, n: 18, r: 11 }, { x: 70, z: 44, n: 2, r: 2 }],
  dog: [6, 104],
  hares: [[30, -110], [-20, 104]],
  life: { gulls: 5, crows: 0, starlings: 420, swallows: 4, seeds: 36, boat: [-190, -60], butterflies: 0, farmer: [-12, -70], fox: [40, -96], donkey: [-34, 44] },
};

export const LEVELS = [meadow, cliffs, bridge, strand, ceann, home];
export const byId = (id) => LEVELS.find((l) => l.id === id);
export { clamp };
