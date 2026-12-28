// The six places: land, water, buildings, plants and where a flock can be brought to (goals). What happens there
// in the course of a day is in days.js. Coordinates are metres, -z is north.
import { smooth, lerp, clamp, polyDist, spline } from '../core.js';
import { fbm, ridged, noise2 } from '../world/land.js';
import { TIMES, DAYS } from './days.js';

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
/** Sea stack: a pillar the waves have cut off, grass on its head. `low` ones are skerries, awash in every swell. */
const stack = (x, z, cx, cz, r, top) => {
  const a = Math.atan2(z - cz, x - cx), e = r * (1 + 0.22 * Math.sin(a * 3 + cx) + 0.12 * Math.sin(a * 5 + cz)) - Math.hypot(x - cx, z - cz) + (noise2(x * 0.3, z * 0.3) - 0.5) * 2;
  return lerp(-7, top + (noise2(x * 0.16, z * 0.16) - 0.5) * top * 0.35, smooth(-3.5, 0.8, e));
};
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Part of a circle, angles in degrees, 0 is east and 90 south. */
const arc = (x, z, r, a0, a1, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });

const meadow = {
  id: 'meadow', season: 'spring', seed: 11,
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
  rivers: [{ width: 9, pts: [[95, -330], [70, -230], [92, -170], [62, -125], [78, -92], [50, -66], [40, -38], [58, -12], [64, 14], [42, 38], [36, 64], [52, 96], [44, 140], [60, 200], [50, 330]] },
    { width: 2.8, bank: 3, depth: 0.45, bed: 0.4, ford: true, pts: [[-3, -118], [2, -115.5], [6, -111], [5, -105], [9.5, -100], [16, -98], [18.5, -93], [16, -88], [16.5, -84]] }], // a brook from its spring down to the pond
  ponds: [{ x: 17, z: -82.5, rx: 8, rz: 5.8 }],
  // the road to the pen, a branch to the farm and its field, a trodden way to the holy well and one to the jetty
  paths: [
    { pts: [[-14, 160], [-4, 130], [2, 84], [4, 50], [-2, 16], [2, -14], [12, -30], [16, -38], [15.5, -43]] },
    { pts: [[2, -14], [-7, -32], [-11, -50], [-19, -64], [-31, -74]], strength: 0.7 },
    { pts: [[-31, -74], [-42, -69], [-49, -60]], strength: 0.55 },
    { pts: [[-1.6, 14], [-18, 12], [-34.5, 19], [-46, 24], [-55, 29]], kind: 'foot' },
    { pts: [[3.6, 56], [16, 59], [29, 62]], kind: 'foot' },
    { pts: [[-1, 8], [16, 10], [36, 9], [52, 4], [62, 1], [78, -3], [90, -6], [100, -8]], strength: 0.7 }, // over the river to the fairy ring
    { pts: [[-46, 24], [-54, 36], [-64, 46], [-76, 53], [-88, 60]], strength: 0.65 },                    // into the wood
    { pts: [[-87, 59.4], [-97, 63], [-104, 70], [-108.5, 76]], kind: 'foot' }, // to the charcoal burner
  ],
  dirt: [{ x: 15, z: -47, r: 9, s: 0.55 }, { x: -31, z: -76, r: 6, s: 0.7 }],
  bridges: [{ x: 62.5, z: 1, yaw: -0.23, width: 5.2, stone: true }],
  walls: [
    { pts: arc(114, -9, 22, -148, 152, 22), style: 'bank' },
    { pts: [[-22, 128], [-30, 92], [-26, 66], [-36, 44], [-34, 26]], style: 'tumble' },
    { pts: [[-36, 12], [-44, -14], [-62, -30], [-66, -62], [-50, -96], [-54, -130]], style: 'bank' },
  ],
  houses: [{ x: -38, z: -82, yaw: -0.7, w: 4.8, d: 9.5, smoke: true, tone: 'white' }],
  nooks: [
    { kind: 'well', x: -59, z: 30, yaw: 1.7 }, { kind: 'jetty', x: 31, z: 62, yaw: 0.05 }, { kind: 'orchard', x: -12, z: -88, yaw: 0.15 },
    { kind: 'oldoak', x: 32, z: -6, yaw: 0.5 }, { kind: 'churns', x: 7, z: 97, yaw: -1.5 }, { kind: 'spring', x: -4, z: -118.4, yaw: 1.2 }, { kind: 'pool', x: 17, z: -82.5, yaw: 0 },
    { kind: 'fairytree', x: 118, z: -10, yaw: -1.3 }, { kind: 'charcoal', x: -112, z: 74, yaw: 1.9 },
  ],
  fields: [
    { kind: 'plough', pts: [[-59, -38], [-46, -34], [-44, -56], [-57, -62]], along: 0.2, clear: true },
    { kind: 'bluebell', x: -56, z: 58, r: 13, rz: 34, soft: 0.8 }, { kind: 'daffodil', x: -12, z: 90, r: 10, rz: 5, yaw: 0.4 },
    { kind: 'daisy', x: -18, z: 27, r: 9, rz: 7 }, { kind: 'buttercup', x: 30, z: -82, r: 15, rz: 9, yaw: 0.5 }, { kind: 'rushes', x: 47, z: 20, r: 5, rz: 12, yaw: -0.5 },
    { kind: 'mown', x: -26, z: -68, r: 8, rz: 5, along: 0.6 },
    { kind: 'daisy', x: 114, z: -9, r: 17, rz: 16 }, { kind: 'lawn', x: -99, z: 66, r: 17, rz: 14, yaw: 0.4 }, { kind: 'bluebell', x: -122, z: 50, r: 12, rz: 20 }, { kind: 'buttercup', x: 88, z: 24, r: 12, rz: 8, yaw: 0.3 },
  ],
  goals: {
    pen: { type: 'pen', x: 15, z: -47, w: 21, d: 16, yaw: 0.12, gate: 6, side: 's' },
    ring: { type: 'zone', x: 114, z: -9, r: 19, gateMid: [94, -7], out: [-1, 0.1] },
    glade: { type: 'zone', x: -100, z: 66, r: 18, gateMid: [-82, 57], out: [0.85, -0.5] },
  },
  trees: [
    { type: 'oak', x: -21, z: 0, scale: 1.35 },
    { type: 'oak', x: 26, z: 82, scale: 0.9 },
    { type: ['ash', 'ash', 'oak', 'birch', 'spruce'], x: -78, z: 40, rx: 36, rz: 62, n: 95, gap: 0.82 },
    { type: ['spruce', 'spruce', 'ash'], x: -96, z: -50, rx: 26, rz: 52, n: 55, gap: 0.85 },
    { type: ['ash', 'oak'], x: 98, z: 62, rx: 28, rz: 46, n: 45, gap: 0.85 },
    { type: ['ash', 'birch'], x: 108, z: -60, rx: 20, rz: 60, n: 34, gap: 0.9 },
    { type: ['oak', 'ash', 'spruce'], x: -126, z: 78, rx: 7, rz: 26, n: 16, gap: 0.8 }, { type: ['ash', 'oak'], x: -100, z: 98, rx: 24, rz: 8, n: 16, gap: 0.8 },
    { type: ['ash', 'spruce'], x: 20, z: -165, rx: 55, rz: 10, n: 34, gap: 0.85 },
    { type: 'thorn', x: 24, z: -100, scale: 1.1 }, { type: 'thorn', x: -42, z: -4, scale: 1 }, { type: 'thorn', x: -60, z: -26, scale: 1.15 }, { type: 'birch', x: -26, z: -40, scale: 1.1 }, { type: 'birch', x: -23, z: -42.5, scale: 0.85 },
  ],
  rocks: [
    { x: -9, z: -24, r: 3.1, sy: 1.25, v: 1 }, { x: -12.5, z: -21.5, r: 1.5 }, { x: -6, z: -21, r: 1.1 },
    { x: -52, z: 2, r: 2.4, sy: 1.1 }, { x: -55, z: 7, r: 1.4 }, { x: -48, z: 6, r: 1 },
    { x: -9, z: -22, rx: 9, n: 10 }, { x: -50, z: 5, rx: 12, n: 12 }, { x: 10, z: 0, rx: 100, n: 26, size: [0.2, 0.7] },
    { x: 40, z: -110, rx: 20, n: 8, size: [0.5, 1.5] },
    { x: 27, z: 22, r: 1.9, sy: 0.9 }, { x: -24, z: 38, r: 1.2 }, { x: 62, z: -22, r: 2.6, sy: 1 },
  ],
  shrubs: [
    { kind: 'gorse', x: 78, z: -30, rx: 22, rz: 40, n: 20 }, { kind: 'gorse', x: -30, z: -115, rx: 18, n: 9 },
    { kind: 'heather', x: -52, z: 6, rx: 13, n: 14 }, { kind: 'gorse', x: -8, z: -22, rx: 8, n: 5 },
    { kind: 'heather', x: 88, z: 0, rx: 22, rz: 50, n: 24 },
    { kind: 'primrose', x: 27, z: 23, rx: 4, n: 9 }, { kind: 'fern', x: 28, z: 21, rx: 3.5, n: 4 }, { kind: 'gorse', x: 64, z: -23, rx: 7, n: 5 },
    { kind: 'daffodil', x: -13, z: 90, rx: 9, rz: 4, n: 16 }, { kind: 'daffodil', x: -31, z: -68, rx: 6, rz: 3, n: 8 }, { kind: 'primrose', x: -44, z: -16, rx: 6, rz: 18, n: 16 }, { kind: 'iris', x: 47, z: 22, rx: 5, rz: 12, n: 14 }, { kind: 'foxglove', x: -44, z: 52, rx: 8, rz: 26, n: 12 },
    { kind: 'fern', x: -40, z: 40, rx: 12, rz: 50, n: 40 }, { kind: 'fern', x: 70, z: 60, rx: 14, rz: 30, n: 20 },
  ],
  keep: [[-2, 50, 18], [2, 66, 8], [-35, 19, 5], [114, -9, 20], [90, -5, 9], [40, 8, 8], [-54, 35, 7], [-66, 47, 8], [-78, 54, 8], [-100, 66, 18]],
  bounds: box(-134, 140, -118, 108),
  hares: [[-10, -70], [24, 10], [-22, 60], [70, 20]],
  life: { gulls: 0, crows: 7, larks: 2, swallows: 5, seeds: 46, butterflies: 14 },
};

const cliffs = {
  id: 'cliffs', season: 'summer', seed: 23,
  coast: coastline([[-70, 400], [-58, 180], [-62, 110], [-70, 60], [-60, 22], [-45, 0], [-48, -20], [-72, -34], [-112, -40], [-138, -62], [-124, -96], [-78, -112], [-20, -116], [20, -122], [60, -138], [90, -190], [110, -300], [90, -480]], 1),
  ground(x, z) {
    let h = 21 + (fbm(x * 0.012 + 8, z * 0.012, 3) - 0.5) * 9 + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 1.2;
    h -= smooth(60, -70, x) * 2.5;
    h += smooth(58, 210, x + z * 0.12) * (18 + 60 * ridged(x * 0.008, z * 0.008 + 3, 5));   // mountain flank in the east
    h = cliff(this.coast(x, z), h, x, z);
    h = Math.max(h, stack(x, z, -92, 2, 7.5, 17), stack(x, z, -106, 14, 4, 9), stack(x, z, -84, 22, 3.2, 1.3), stack(x, z, -98, 92, 5, 12), stack(x, z, -88, 104, 3, 1.1), stack(x, z, 2, -146, 6, 14), stack(x, z, 16, -152, 3, 1.2));
    const isle = (cx, cz, r, a) => a * smooth(r, r * 0.15, Math.hypot(x - cx, (z - cz) * 1.3) + rough(x, z) * 2);
    h = Math.max(h, -7 + isle(-250, -330, 90, 34) + isle(-130, -430, 60, 22) + isle(-320, -120, 40, 16));
    h = Math.max(h, -8 + smooth(150, 480, x * 0.9 - z * 0.6 - 60) * 190 * ridged(x * 0.0044 + 2, z * 0.0044, 5) * smooth(90, 260, -z));
    return h;
  },
  heather: (x, z) => smooth(46, 70, x) * 1.0 + smooth(10, 3, Math.hypot(x + 30, z - 70)) * 0.5,
  rivers: [{ width: 7, pts: [[340, -112], [230, -62], [170, -30], [120, -14], [92, 4], [70, 0], [58, 16], [40, 26], [30, 44], [14, 58], [6, 80], [-10, 102], [-34, 120], [-66, 125]], bank: 6, depth: 0.8 }],
  // the road to the ring fort, a branch to the turf bank; footpaths to the huts, the tower, the dolmen and the lookout
  paths: [
    { pts: [[134, 96], [96, 74], [66, 58], [44, 44], [33, 32], [20, 24], [6, 6], [-3, -16], [-6, -26], [-8, -36]], fade: [0, 9] },
    { pts: [[20, 24], [36, 13], [46, -6], [52, -26], [56, -38]], strength: 0.6 },
    { pts: [[52, -26], [47, -46], [42, -66], [40, -84]], kind: 'foot' },
    { pts: [[6, 6], [-4, 8.5], [-13, 8], [-22, 16], [-35, 30], [-46, 38], [-54, 39.5], [-60, 40]], kind: 'foot' },
    { pts: [[74, 62.5], [66, 76], [60, 85]], kind: 'foot' },
    { pts: [[40, -84], [26, -93], [4, -98], [-24, -97], [-52, -89], [-76, -79], [-92, -73], [-108, -72], [-118, -73.4]], kind: 'foot' }, // behind the ring to the beacon on the headland
    { pts: [[-4, 8.5], [-14, 24], [-20, 44], [-25, 62], [-25.7, 75]], strength: 0.55 },                        // to the sheepfold
  ],
  dirt: [{ x: -14, z: 7, r: 5, s: 0.7 }],
  bridges: [{ x: 35.5, z: 35.5, yaw: 0.86, width: 4.6 }],
  walls: [
    { pts: [[-7, -19], [-22, -22], [-36, -38], [-34, -62], [-18, -78], [6, -82], [26, -72], [34, -50], [28, -30], [14, -19], [2, -17.5]], style: 'cashel' },
    { pts: [[-48, 100], [-43, 84], [-41, 70]], style: 'slab' }, { pts: [[-44, 55], [-46, 40], [-40, 10], [-41, -20]], style: 'slab' },
  ],
  nooks: [
    { kind: 'turf', x: 61, z: -45, yaw: -0.5 }, { kind: 'tower', x: 40, z: -91 }, { kind: 'lookout', x: -62.5, z: 40, yaw: -1.57 }, { kind: 'stile', x: -45.7, z: 38, yaw: 1.5 },
    { kind: 'clochan', x: 59, z: 91, yaw: 3.0 }, { kind: 'signpost', x: 25.5, z: 18, yaw: 0.4 }, { kind: 'beacon', x: -121, z: -74, yaw: 1.2 },
  ],
  fields: [
    { kind: 'thrift', x: -60, z: 74, r: 6, rz: 24, yaw: 0.1 }, { kind: 'thrift', x: -48, z: -12, r: 5, rz: 9 }, { kind: 'squill', x: -26, z: -98, r: 26, rz: 8, yaw: 0.1 },
    { kind: 'buttercup', x: -12, z: -60, r: 13, rz: 8, yaw: 0.4 }, { kind: 'daisy', x: -20, z: 44, r: 10, rz: 14, yaw: 0.5 }, { kind: 'rushes', x: 1, z: 78, r: 5, rz: 13, yaw: -0.6 },
    { kind: 'heath', x: 66, z: -38, r: 17, rz: 24 }, { kind: 'lawn', x: -14, z: 4, r: 9, rz: 8 }, { kind: 'clover', x: 14, z: -4, r: 9, rz: 6, yaw: 0.6 },
    { kind: 'thrift', x: -110, z: -88, r: 20, rz: 7, yaw: 0.35 }, { kind: 'lawn', x: -106, z: -70, r: 17, rz: 13 }, { kind: 'daisy', x: -74, z: -60, r: 12, rz: 8 },
  ],
  goals: {
    fold: { type: 'pen', x: -25, z: 81, w: 23, d: 18, yaw: 0.08, gate: 6.5, side: 'n', wall: 'wall', style: 'cashel' },
    fort: { type: 'zone', x: -2, z: -50, r: 23, gateMid: [-2.5, -18.5], out: [0, 1] },
    head: { type: 'zone', x: -106, z: -72, r: 20, gateMid: [-84, -76], out: [1, 0] },
  },
  trees: [
    { type: 'oak', x: 18, z: -36, scale: 1.05 },
    { type: 'thorn', x: 52, z: 58 }, { type: 'thorn', x: 66, z: -22, scale: 0.9 }, { type: 'thorn', x: -2, z: 70, scale: 1.1 },
    { type: 'thorn', x: 70, z: 20, rx: 26, rz: 70, n: 9 },
  ],
  dolmens: [{ x: -14, z: 3, yaw: 0.4, s: 1.25 }],
  solids: [[-14, 1, 2.6]],
  rocks: [
    { x: -14, z: 3, rx: 9, n: 14, size: [0.2, 0.7] }, { x: 34, z: -4, r: 1.7 }, { x: 32, z: -2, r: 1.1 }, { x: 36, z: -1, r: 0.9 },
    { x: -34, z: 96, r: 2.6, sy: 1.1 }, { x: -30, z: 99, r: 1.6 }, { x: 70, z: 0, rx: 40, rz: 110, n: 50, size: [0.4, 1.8] },
    { x: 0, z: 0, rx: 60, rz: 90, n: 18, size: [0.2, 0.6] },
    { x: 12, z: 30, r: 2.1, sy: 0.9 }, { x: -29, z: 16, r: 1.8, sy: 1.3 }, { x: 14, z: 56, r: 1.5 }, { x: 50, z: 26, r: 2.4, sy: 1.1 },
  ],
  shrubs: [
    { kind: 'gorse', x: 32, z: -4, rx: 6, n: 7 }, { kind: 'gorse', x: -36, z: 90, rx: 10, rz: 26, n: 16 },
    { kind: 'gorse', x: 60, z: 70, rx: 18, n: 10 }, { kind: 'heather', x: 72, z: 0, rx: 24, rz: 90, n: 85, scale: 1.1 },
    { kind: 'gorse', x: 66, z: -78, rx: 12, rz: 14, n: 9 }, { kind: 'heather', x: 44, z: 72, rx: 14, n: 16 },
    { kind: 'foxglove', x: 12, z: 29, rx: 4, n: 7 }, { kind: 'thrift', x: -60, z: 72, rx: 6, rz: 24, n: 34 }, { kind: 'thrift', x: -48, z: -12, rx: 4, rz: 8, n: 12 }, { kind: 'cotton', x: 66, z: -36, rx: 14, rz: 22, n: 40 }, { kind: 'iris', x: 0, z: 78, rx: 8, rz: 14, n: 16 }, { kind: 'thistle', x: 30, z: -8, rx: 9, n: 9 }, { kind: 'gorse', x: 51, z: 27, rx: 6, n: 5 }, { kind: 'fern', x: 14, z: 57, rx: 3, n: 5 }, { kind: 'fern', x: 30, z: 60, rx: 24, n: 14 },
  ],
  keep: [[-2, -18, 10], [-14, 3, 4], [35, 35, 9], [-42, 62, 7], [-106, -72, 16], [-20, 50, 7]],
  bounds: box(-144, 92, -126, 116),
  hares: [[50, -40], [-20, 40], [70, 80]],
  life: { gulls: 16, crows: 0, larks: 1, puffins: 9, seeds: 24, butterflies: 8, boat: [-150, -190] },
};

const bridge = {
  id: 'bridge', season: 'autumn', seed: 37,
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
  // the road over the bridge to the pen; branches to the farmhouse, the mill, the old house and the boat on the lough, and west into the wood
  paths: [
    { pts: [[32, 160], [20, 128], [14, 92], [2, 66], [4, 42], [1, 24], [0, 8], [-4, -12], [-16, -34], [-26, -52], [-30, -64], [-30.5, -70]] },
    { pts: [[-19, -40], [-15, -52], [-13, -62], [-12, -71]], strength: 0.7 },
    { pts: [[-7, -18], [-16, -14], [-24, -10], [-30, -7.6]], strength: 0.7 },
    { pts: [[-4, -12], [10, -22], [28, -27], [44, -27], [57, -29]], strength: 0.6 },
    { pts: [[47, -27], [62, -23], [80, -25], [98, -29]], strength: 0.6 }, // on to the water meadow
    { pts: [[50, -27.6], [47, -44], [49, -62], [53, -76], [57, -82], [60.5, -83.8]], kind: 'foot' }, // down to the boat
    { pts: [[80, -25], [87, -38], [94, -50], [98.5, -60], [100, -66.5]], kind: 'foot' }, // to the causeway of the crannog
    { pts: [[9, 80], [24, 68], [38, 58], [52, 51], [64, 45]], strength: 0.5 }, // to the stubble field
    { pts: [[2, 66], [-20, 60], [-40, 60], [-66, 66], [-90, 74], [-140, 88]], strength: 0.6 },
    { pts: [[-12, -71], [-12, -80], [-6, -88], [-3, -92]], kind: 'foot' },
  ],
  dirt: [{ x: -30, z: -73, r: 9, s: 0.5 }, { x: -11.5, z: -70, r: 5, s: 0.7 }, { x: 0.5, z: 26, r: 5, s: 0.7 }, { x: -1, z: 4, r: 4, s: 0.7 }, { x: 58, z: -29, r: 3.5, s: 0.6 }],
  bridges: [{ x: 0.5, z: 15.5, yaw: Math.PI / 2 + 0.05, width: 5.4, stone: true }],
  walls: [
    { pts: [[-80, 40], [-50, 34], [-30, 32], [-12, 34]], style: 'round' }, { pts: [[14, 34], [34, 32], [62, 26], [86, 34]], style: 'round' },
    { pts: [[-60, -26], [-56, -56], [-64, -92]], style: 'tumble' }, { pts: [[8, -46], [6, -76], [14, -100], [40, -108]] },
    { pts: [[60, 60], [44, 78], [48, 104]], style: 'bank' },
  ],
  nooks: [
    { kind: 'mill', x: -30, z: -2, yaw: 3.05 }, { kind: 'ridges', x: -3, z: -99, s: 0.95 }, { kind: 'woodpile', x: 0.5, z: -64, yaw: 1.3 }, { kind: 'hayrick', x: -54, z: -80 },
    { kind: 'cart', x: -5, z: -57, yaw: 0.6, load: 'apples' }, { kind: 'swing', x: -22.4, z: 54 }, { kind: 'toadstools', x: -56, z: 74 },
    { kind: 'crannog', x: 97, z: -82, yaw: 0.2 }, { kind: 'bothy', x: -133, z: 74, yaw: 0.9 },
  ],
  boats: [{ x: 62, z: -84.5, yaw: -0.75 }],
  fields: [
    { kind: 'stubble', x: 76, z: 42, r: 12, rz: 7, yaw: 0.2, along: 0.3, clear: true }, { kind: 'rushes', x: -52, z: 14, r: 15, rz: 4, yaw: -0.25 }, { kind: 'rushes', x: 44, z: 18, r: 13, rz: 4, yaw: 0.4 },
    { kind: 'heath', x: -78, z: -48, r: 14, rz: 28 }, { kind: 'lawn', x: -34, z: -48, r: 12, rz: 8, yaw: 0.5 }, { kind: 'long', x: 28, z: -78, r: 11, rz: 18 }, { kind: 'lawn', x: 24, z: 76, r: 12, rz: 9 },
    { kind: 'clover', x: 116, z: -30, r: 17, rz: 14, yaw: 0.2 }, { kind: 'rushes', x: 112, z: -56, r: 22, rz: 5 }, { kind: 'fallen', x: -120, z: 86, r: 18, rz: 15 }, { kind: 'long', x: -98, z: -10, r: 10, rz: 6 },
  ],
  houses: [{ x: -7, z: -72, yaw: 0.2, w: 5, d: 10, door: 1, smoke: true, tone: 'white' }, { x: 60, z: -34, yaw: 1.2, w: 4.4, d: 8, smoke: false, tone: 'stone' }],
  goals: {
    lough: { type: 'zone', x: 117, z: -30, r: 21, gateMid: [96, -28], out: [-1, 0] },
    farm: { type: 'pen', x: -30, z: -75, w: 28, d: 22, yaw: 0.1, gate: 7, side: 's', wall: 'wall', style: 'round' },
    glade: { type: 'zone', x: -120, z: 86, r: 21, gateMid: [-99, 77], out: [0.95, -0.3] },
  },
  trees: [
    { type: 'ash', x: 4, z: -80, scale: 1.2 }, { type: 'oak', x: -26, z: 54, scale: 1.2 }, { type: 'birch', x: 24, z: 4, rx: 8, rz: 5, n: 5 },
    { type: 'beech', x: -40, z: 68, scale: 1 }, { type: 'beech', x: 33, z: 86, scale: 1.1 }, { type: 'beech', x: 30, z: 40, scale: 0.85 }, { type: 'beech', x: 20, z: -44, scale: 0.95 }, { type: 'apple', x: -1, z: -78, scale: 0.9 }, { type: 'apple', x: -2, z: -84, scale: 1 },
    { type: 'rowan', x: -46, z: 37, scale: 1.1 }, { type: 'rowan', x: -16, z: 30, scale: 0.95 }, { type: 'rowan', x: 50, z: 25, scale: 1.05 }, { type: 'rowan', x: -52, z: -44, scale: 1.1 }, { type: 'rowan', x: 11, z: -56, scale: 1 }, { type: 'rowan', x: -44, z: -18, scale: 0.9 },
    { type: ['beech', 'oak', 'birch', 'ash'], x: -92, z: 64, rx: 26, rz: 30, n: 42, gap: 0.85 }, { type: ['beech', 'birch', 'ash'], x: 92, z: 80, rx: 30, rz: 36, n: 46, gap: 0.85 },
    { type: ['oak', 'beech'], x: -128, z: 104, rx: 16, rz: 6, n: 7 }, { type: ['beech', 'oak'], x: -140, z: 60, rx: 5, rz: 16, n: 6 }, { type: ['birch', 'rowan'], x: -108, z: 48, rx: 14, rz: 8, n: 8 },
    { type: ['birch'], x: 130, z: -8, rx: 12, rz: 6, n: 7 },
    { type: ['spruce'], x: -104, z: -60, rx: 26, rz: 44, n: 52, gap: 0.8 }, { type: ['birch', 'ash'], x: 74, z: -70, rx: 18, rz: 10, n: 12 },
  ],
  stones: [{ x: 34, z: -66, n: 7, r: 7 }],
  rocks: [{ x: 0, z: 30, rx: 90, rz: 80, n: 40, size: [0.2, 0.9] }, { x: -44, z: -40, r: 2, sy: 1 }, { x: 70, z: 50, r: 2.4 },
    { x: 14, z: 38, r: 1.4 }, { x: 9, z: -35, r: 2, sy: 1.3 }, { x: 36, z: -46, r: 2.2 }],
  shrubs: [
    { kind: 'gorse', x: 40, z: 42, rx: 26, rz: 8, n: 14 }, { kind: 'gorse', x: -70, z: 26, rx: 20, rz: 8, n: 10 }, { kind: 'heather', x: -76, z: -40, rx: 22, rz: 40, n: 36 },
    { kind: 'fern', x: -86, z: 50, rx: 26, rz: 26, n: 40 }, { kind: 'fern', x: 80, z: 60, rx: 24, rz: 26, n: 34 }, { kind: 'reed', x: 86, z: -82, rx: 34, rz: 26, n: 40 },
    { kind: 'heather', x: 40, z: -110, rx: 30, rz: 12, n: 20 },
    { kind: 'fern', x: 9, z: -35, rx: 4, n: 6 }, { kind: 'dock', x: -40, z: 16, rx: 26, rz: 4, n: 22 }, { kind: 'dock', x: 46, z: 20, rx: 16, rz: 4, n: 14 }, { kind: 'heather', x: 36, z: -47, rx: 5, n: 6 }, { kind: 'toadstool', x: 24, z: 3, rx: 7, rz: 4, n: 8 }, { kind: 'toadstool', x: -82, z: 62, rx: 14, rz: 18, n: 12 }, { kind: 'thistle', x: -34, z: -38, rx: 14, n: 9 },
  ],
  keep: [[-30, -8, 7], [0, 62, 14], [34, -66, 8], [0, 15, 13], [-28, -58, 8], [117, -30, 18], [86, -26, 8], [-120, 86, 20], [-96, 77, 9], [-78, 69, 8]],
  bounds: box(-144, 142, -114, 112),
  hares: [[30, -50], [-40, -30], [50, 66]],
  life: { gulls: 0, crows: 6, larks: 1, heron: [-14, 8], donkey: [22, -78], farmer: [-19, -61] },
};

const strand = {
  id: 'strand', season: 'summer', seed: 53,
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
    h = Math.max(h, isle, spit, stack(x, z, 50, -40, 5, 1.5), stack(x, z, 60, -47, 2.6, 0.9)); // the seals have a rock of their own
    const far = (cx, cz, r, a, q) => a * smooth(r, r * 0.1, Math.hypot(x - cx, (z - cz) * 1.6)) * (0.35 + 0.9 * ridged(x * 0.009 + q, z * 0.009, 4));
    return Math.max(h, -6 + far(-190, -400, 170, 90, 1) + far(150, -470, 150, 70, 5) + far(330, -250, 90, 46, 9) + far(-360, -160, 80, 40, 3));
  },
  heather: (x, z) => smooth(80, 120, z) * 0.6 + smooth(12, 4, Math.hypot(x - 14, z + 100)) * 0.7,
  sand: (x, z, h) => smooth(2.7, 1.7, h + (noise2(x * 0.12, z * 0.12) - 0.5) * 1.6) * smooth(11, 13, Math.hypot(x - 54, z + 43)),
  bare: (x, z) => smooth(13, 11, Math.hypot(x - 54, z + 43)),
  // the road runs out onto the sand; a branch to the cottage, from there down to the boats; over the bar to the chapel
  paths: [
    { pts: [[42, 164], [30, 130], [24, 96], [6, 70], [2, 44], [-2, 28], [-3, 2]], fade: [0, 12] },
    { pts: [[6, 70], [18, 75.5], [30, 77.5], [42, 75.5]], strength: 0.65 },
    { pts: [[42, 74], [40, 58], [37, 40], [34.5, 22.5]], kind: 'foot' },
    { pts: [[1.6, 43], [-12, 35], [-23, 24], [-28, 15]], kind: 'foot' },
    { pts: [[3, 54], [-16, 59], [-36, 73], [-52, 86], [-60, 96], [-61.5, 104]], strength: 0.65 }, // to the fold behind the dunes
    { pts: [[38.5, 49], [56, 50], [76, 45], [93, 44], [104, 45]], strength: 0.5 },                // through the whalebone arch
    { pts: [[-4, -54], [-7, -68], [-5, -84], [1, -97], [4, -101.6]], kind: 'foot', fade: [6, 0] },
  ],
  dirt: [{ x: 42, z: 75.5, r: 4, s: 0.7 }],
  walls: [
    { pts: [[-116, 80], [-92, 84], [-74, 90]], style: 'slab' }, { pts: [[-46, 92], [-30, 88], [-8, 92]], style: 'slab' }, { pts: [[27, 89.5], [44, 86], [80, 92]], style: 'round' },
  ],
  nooks: [
    { kind: 'chapel', x: 10, z: -102, yaw: 0.05 }, { kind: 'boatyard', x: 31, z: 19, yaw: -0.3 }, { kind: 'washing', x: 55, z: 65, yaw: 0.3 }, { kind: 'garden', x: 57, z: 79, yaw: 0.12 },
    { kind: 'wreck', x: -44, z: -3, yaw: 0.45 }, { kind: 'campfire', x: -30, z: 10, yaw: 0.4 },
    { kind: 'whalebone', x: 95, z: 44, yaw: 1.55 },
  ],
  fields: [
    { kind: 'poppy', x: -34, z: 70, r: 15, rz: 8, yaw: 0.15 }, { kind: 'clover', x: 20, z: 50, r: 9, rz: 6, yaw: -0.4 }, { kind: 'buttercup', x: -66, z: 42, r: 13, rz: 8, yaw: 0.3 }, { kind: 'daisy', x: 56, z: 40, r: 10, rz: 8 },
    { kind: 'mown', x: 26, z: 66, r: 10, rz: 5, along: 0.5, yaw: 0.2 }, { kind: 'shell', x: 14, z: 3, r: 5, rz: 2, yaw: 0.2 }, { kind: 'shell', x: -14, z: -20, r: 3, rz: 5 }, { kind: 'long', x: -84, z: 64, r: 14, rz: 12 },
    { kind: 'thrift', x: -26, z: -84, r: 9, rz: 13, yaw: -0.3 }, { kind: 'squill', x: 24, z: -84, r: 8, rz: 10 },
    { kind: 'clover', x: 116, z: 48, r: 17, rz: 14 }, { kind: 'rushes', x: 134, z: 62, r: 9, rz: 5, yaw: 0.4 }, { kind: 'daisy', x: -96, z: 40, r: 11, rz: 8 }, { kind: 'lawn', x: -58, z: 84, r: 11, rz: 9 },
  ],
  houses: [{ x: 46, z: 74, yaw: 0.35, w: 4.8, d: 9.5, smoke: true, tone: 'white' }],
  goals: {
    dunes: { type: 'zone', x: 117, z: 48, r: 19, gateMid: [97, 45], out: [-1, 0] },
    isle: { type: 'zone', x: -6, z: -90, r: 26 },
    fold: { type: 'pen', x: -62, z: 114, w: 28, d: 20, yaw: 0.06, gate: 7, side: 'n', wall: 'wall', style: 'slab' },
  },
  trees: [{ type: 'thorn', x: 24, z: -96, scale: 1.15 }, { type: 'thorn', x: -30, z: 78, scale: 1 }, { type: 'thorn', x: 60, z: 96, rx: 40, rz: 8, n: 8 }, { type: 'thorn', x: -70, z: 100, rx: 30, rz: 8, n: 6 }],
  boats: [{ x: 38, z: 9.5, yaw: 0.45 }],
  solids: [[38, 18, 1.6]],
  rocks: [
    { x: 70, z: 0, rx: 34, rz: 18, n: 30, size: [0.4, 1.6] }, { x: -80, z: 6, rx: 26, rz: 16, n: 24, size: [0.4, 1.6] }, { x: -10, z: -96, rx: 40, rz: 30, n: 26, size: [0.3, 1.2] },
    { x: 6, z: 70, rx: 90, rz: 26, n: 14, size: [0.2, 0.7] },
    { x: -24, z: 46, r: 1.8, sy: 1.2 }, { x: 60, z: 40, r: 2.3, sy: 1 },
  ],
  shrubs: [
    { kind: 'marram', x: 0, z: 36, rx: 100, rz: 14, n: 150 }, { kind: 'marram', x: -6, z: -90, rx: 40, rz: 32, n: 60 },
    { kind: 'gorse', x: 70, z: 70, rx: 24, rz: 16, n: 14 }, { kind: 'gorse', x: -64, z: 70, rx: 20, rz: 12, n: 12 }, { kind: 'heather', x: -22, z: -106, rx: 9, n: 10 },
    { kind: 'poppy', x: -34, z: 70, rx: 15, rz: 7, n: 60 }, { kind: 'montbretia', x: -44, z: 87, rx: 22, rz: 3, n: 18 }, { kind: 'montbretia', x: 40, z: 81, rx: 4, rz: 3, n: 5 }, { kind: 'thrift', x: -28, z: -84, rx: 9, rz: 14, n: 26 }, { kind: 'thistle', x: 58, z: 42, rx: 6, n: 8 }, { kind: 'fern', x: -24, z: 45, rx: 4, n: 6 },
  ],
  keep: [[4, 60, 14], [-3, 20, 12], [-4, -48, 9], [-6, -84, 8], [-60, 90, 11], [-40, 74, 8], [116, 48, 15], [94, 45, 9], [70, 46, 8]],
  bounds: box(-120, 142, -132, 130),
  hares: [[-60, 60], [70, 78]],
  life: { gulls: 12, crows: 0, larks: 1, seals: [[48.5, -41], [51.5, -39], [50.5, -42.5], [84, -58]], waders: 14, boat: [70, -130], butterflies: 0 },
};

/** Six cottages' worth of fields on a headland. */
const ceann = {
  id: 'ceann', season: 'late', seed: 97,
  coast: coastline([[-88, 420], [-92, 160], [-84, 100], [-90, 52], [-80, 12], [-72, -28], [-46, -58], [-28, -80], [-16, -122], [4, -146], [40, -150], [72, -134], [110, -152], [170, -230], [200, -420]], 1),
  ground(x, z) {
    let h = 19 + (fbm(x * 0.011 + 41, z * 0.011, 3) - 0.5) * 8 + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 0.9;
    h += smooth(-40, -120, z) * 3 - smooth(-20, -80, x) * 2 + smooth(82, 220, x) * (14 + 62 * ridged(x * 0.007 + 9, z * 0.007, 5));
    h = cliff(this.coast(x, z), h, x, z);
    h = Math.max(h, stack(x, z, -114, 6, 7, 15), stack(x, z, -104, -8, 3.4, 1.4), stack(x, z, -74, -78, 6, 13), stack(x, z, -84, -66, 3, 1.1), stack(x, z, -116, 74, 4, 8), stack(x, z, 30, -174, 5.5, 12));
    const isle = (cx, cz, r, a) => a * smooth(r, r * 0.15, Math.hypot(x - cx, (z - cz) * 1.3) + rough(x, z) * 2);
    h = Math.max(h, -7 + isle(-170, -330, 70, 26) + isle(-90, -390, 36, 14) + isle(-310, -100, 60, 20));
    return Math.max(h, -8 + smooth(150, 480, x * 0.9 - z * 0.6 - 60) * 180 * ridged(x * 0.0045 + 11, z * 0.0045, 5) * smooth(90, 270, -z));
  },
  heather: (x, z) => smooth(74, 100, x) * 0.9 + smooth(-64, -82, x) * 0.6,
  rivers: [{ width: 6.5, bank: 6, depth: 0.8, pts: [[210, -110], [150, -88], [104, -66], [84, -36], [71, -6], [58, 20], [45, 46], [26, 74], [8, 98], [-6, 124], [-26, 180], [-60, 330]] }],
  // crossroads between the fields: the road out to the old tree, west to the lime kiln, east over the plank bridge to the round tower
  paths: [
    { pts: [[-62, 168], [-38, 126], [-30, 104], [-22, 70], [-8, 36], [2, 8], [10, -24], [20, -56], [27, -82], [30, -94]], fade: [0, 9] },
    { pts: [[-71, 36], [-40, 24], [2, 8], [36, -1], [54, -9], [64, -7.8], [71, -6], [78, -4.2], [84, -6], [88.5, -13]], strength: 0.7 },
    { pts: [[-26, 92], [-6, 88.6], [6, 88], [14, 90], [21, 91.6], [29, 91], [46, 89], [61, 86.5]], strength: 0.6 },
    { pts: [[-32, 108], [-42, 107], [-52, 105.5], [-60, 104]], strength: 0.7 },
    { pts: [[87, -12.6], [89.5, -23], [92.5, -32], [99, -36.5]], kind: 'foot' },
    { pts: [[34, 90], [37, 95], [40, 100]], strength: 0.5 },
    { pts: [[79, -4.2], [88, -1.5], [97, 2], [107, 4]], strength: 0.65 }, // up to the hill fold
  ],
  dirt: [{ x: 2, z: 8, r: 6, s: 0.55 }, { x: -56, z: 105, r: 6, s: 0.6 }, { x: 62, z: 86.5, r: 4, s: 0.6 }, { x: 28, z: -80, r: 5, s: 0.5 }],
  bridges: [{ x: 71, z: -6, yaw: 0.25, width: 4.6 }, { x: 14, z: 90, yaw: 0.25, width: 4.4 }],
  walls: [
    { pts: [[-17, 38], [-12, 22], [-38, 33], [-64, 41], [-68, 62], [-56, 82], [-34, 80], [-27, 64]] },
    { pts: [[8, 27], [12, 14], [42, 9], [44, 22], [34, 44], [16, 64], [-3, 62], [0, 46]], style: 'slab' },
    { pts: [[-4, -14], [-8, -2], [-36, 12], [-61, 18], [-59, -6], [-42, -28], [-14, -42], [2, -34]], style: 'round' },
    { pts: [[18, -22], [14, -6], [32, -10]], style: 'bank' }, { pts: [[44, -14], [52, -17], [57, -32], [53, -52], [36, -60], [26, -47]], style: 'bank' }, // open to the road, so nobody stays behind
    { pts: [[20, -84], [10, -96], [6, -114], [14, -130], [32, -137], [50, -130], [59, -113], [54, -95], [38, -84]], style: 'cashel' },
  ],
  nooks: [
    { kind: 'limekiln', x: -76, z: 37, yaw: 1.4 }, { kind: 'roundtower', x: 93, z: -14, yaw: -1.4 }, { kind: 'haycocks', x: 58, z: -75, yaw: 0.3 }, { kind: 'stooks', x: 42, z: 104, yaw: 0.2, s: 0.9 },
    { kind: 'hencoop', x: -67, z: 103, yaw: 0.8 }, { kind: 'potatoes', x: 76, z: 98, yaw: 0.2 }, { kind: 'cart', x: 29, z: 95, yaw: 0.5 }, { kind: 'shelter', x: 112, z: 28, yaw: -1.5 },
  ],
  fields: [ // every field has its own crop, like a patchwork quilt
    { kind: 'clover', x: -46, z: 62, r: 15, rz: 13 }, { kind: 'hay', pts: [[10, 25], [13, 15], [41, 11], [42, 22], [33, 43], [16, 62], [-1, 60], [2, 46]], along: 0.7 },
    { kind: 'long', pts: [[-9, -4], [-36, 10], [-59, 16], [-57, -6], [-41, -26], [-24, -36]], soft: 3 }, { kind: 'stubble', pts: [[16, -8], [40, -14], [50, -19], [55, -32], [51, -50], [37, -58], [27, -46], [22, -28]], along: 0.25, soft: 1 },
    { kind: 'corn', pts: [[52, 68], [58, 53], [72, 47], [76, 62], [66, 74]], clear: true }, { kind: 'daisy', x: -12, z: -60, r: 14, rz: 8, yaw: 0.4 }, { kind: 'thrift', x: -72, z: 76, r: 5, rz: 16 }, { kind: 'rushes', x: 54, z: 34, r: 4, rz: 13, yaw: -0.5 },
  ],
  houses: [
    { x: -58, z: 100, yaw: 1.1, w: 4.8, d: 9.5, smoke: true, tone: 'heather' }, { x: -44, z: 112, yaw: 1.5, w: 4.6, d: 8.5, smoke: true, tone: 'heather' },
    { x: 66, z: 84, yaw: 0.5, w: 4.6, d: 8.5, smoke: true, tone: 'heather' }, { x: 103, z: -38, yaw: -0.3, w: 4.4, d: 8, smoke: false, tone: 'heather' },
  ],
  goals: {
    hill: { type: 'pen', x: 121, z: 5, w: 30, d: 24, yaw: -0.05, gate: 7, side: 'w', wall: 'wall', style: 'round' },
    field: { type: 'zone', x: -48, z: 60, r: 17, gateMid: [-24, 52], out: [1, 0.1] },
    tree: { type: 'zone', x: 32, z: -111, r: 23, gateMid: [29, -84], out: [-0.25, 0.97] },
  },
  stones: [{ x: -52, z: -44, n: 7, r: 5 }, { x: 88, z: 24, n: 9, r: 6.5 }], dolmens: [{ x: 82, z: 54, yaw: 0.7, s: 1.35 }, { x: -66, z: -20, yaw: 2, s: 0.9 }],
  solids: [[82, 52, 2.7], [-66, -21.5, 1.9]],
  trees: [
    { type: 'oak', x: 36, z: -120, scale: 1.1 }, { type: 'thorn', x: -50, z: 56 }, { type: 'ash', x: 24, z: 52, scale: 0.95 }, { type: 'thorn', x: 48, z: -26 }, { type: 'thorn', x: -30, z: -2, scale: 0.9 },
    { type: ['ash', 'thorn', 'birch'], x: 98, z: 80, rx: 20, rz: 30, n: 20 }, { type: 'thorn', x: 98, z: -80, rx: 20, rz: 30, n: 8 },
  ],
  rocks: [
    { x: 92, z: -40, rx: 24, rz: 70, n: 44, size: [0.4, 1.8] }, { x: -10, z: 10, rx: 70, rz: 90, n: 20, size: [0.2, 0.6] },
    { x: -36, z: 60, r: 1.9 }, { x: 84, z: 15, r: 2.4, sy: 1.1 }, { x: 46, z: 74, r: 1.8 }, { x: 4, z: -66, r: 2.2, sy: 1.1 }, { x: 6.8, z: -67.5, r: 1.4 }, { x: 46, z: -102, r: 1.7 },
  ],
  shrubs: [
    { kind: 'heather', x: 92, z: -20, rx: 18, rz: 80, n: 74, scale: 1.15 }, { kind: 'gorse', x: 88, z: 10, rx: 16, rz: 80, n: 24 }, { kind: 'gorse', x: -80, z: 60, rx: 10, rz: 60, n: 20 }, { kind: 'heather', x: -76, z: 30, rx: 10, rz: 80, n: 34 },
    { kind: 'heather', x: 40, z: 78, rx: 22, rz: 12, n: 18 }, { kind: 'montbretia', x: -36, z: 92, rx: 8, rz: 5, n: 12 }, { kind: 'montbretia', x: 12, z: 4, rx: 5, rz: 3, n: 6 }, { kind: 'poppy', x: 62, z: 62, rx: 12, rz: 13, n: 16 }, { kind: 'thistle', x: -40, z: -14, rx: 14, n: 10 }, { kind: 'gorse', x: -34, z: -54, rx: 12, rz: 7, n: 9 }, { kind: 'heather', x: 5, z: -67, rx: 6, n: 9 },
    { kind: 'fern', x: -36, z: 61, rx: 3, n: 5 }, { kind: 'gorse', x: 45, z: -103, rx: 5, n: 4 }, { kind: 'fern', x: 72, z: 50, rx: 14, rz: 40, n: 24 },
  ],
  keep: [[2, 8, 9], [-23, 50, 9], [4, 36, 9], [-2, -24, 9], [22, -34, 9], [29, -80, 9], [71, -5, 9], [14, 90, 9], [-30, 100, 8], [-20, 52, 8], [95, 1, 9]],
  bounds: box(-94, 144, -142, 122),
  hares: [[54, 100], [2, -72], [-70, 30]],
  life: { gulls: 16, crows: 5, larks: 2, swallows: 6, seeds: 36, puffins: 7, donkey: [80, 30], boat: [-150, -200], butterflies: 8, farmer: [-46, 98] },
};

const home = {
  id: 'home', season: 'winter', seed: 71,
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
  // everything leads home: the road between the fields, the lane to the byre, the bridge to the neighbour, the path to the church and the light
  paths: [
    { pts: [[16, 164], [10, 126], [8, 90], [6, 62], [4, 38], [2, 14], [0, -10], [-6, -34], [-16, -56], [-24, -68], [-26, -78]] },
    { pts: [[8.5, 96], [3, 103], [-9, 108], [-15, 114], [-15.4, 119]], strength: 0.6 }, // to the winter fold
    { pts: [[4, 26], [-24, 24], [-46, 27], [-61, 28]], strength: 0.65 }, { pts: [[3, 20], [28, 18], [58, 22], [73, 24], [80, 18], [81, 9.5]], strength: 0.65 },
    { pts: [[-6, -34], [8, -46], [22, -60], [31, -76], [31, -91], [33.5, -98], [38, -98]], strength: 0.55 },
    { pts: [[-16, -56], [-30, -58], [-43, -61], [-45, -70]], strength: 0.7 }, { pts: [[-43, -61], [-50, -57], [-56, -52]], strength: 0.6 },
    { pts: [[-13, -49], [-7, -60], [-4, -74], [4, -84], [5, -91]], strength: 0.55 }, { pts: [[-46, -64], [-64, -62], [-90, -68], [-118, -72]], kind: 'foot' },
  ],
  dirt: [{ x: -26, z: -84, r: 12, s: 0.5 }, { x: 3, z: 22, r: 6, s: 0.5 }, { x: -46, z: -68, r: 6, s: 0.6 }, { x: 5, z: -91, r: 3.5, s: 0.6 }],
  bridges: [{ x: 59, z: 21.5, yaw: 0.12, width: 4.4 }],
  walls: [
    { pts: [[-4, 32], [-22, 31], [-52, 37], [-60, 60], [-54, 86], [-30, 92], [-2, 88]] }, { pts: [[-2, 88], [-1, 72]] }, { pts: [[-3, 54], [-4, 32]] },
    { pts: [[12, 88], [30, 92], [46, 84], [44, 60], [46, 32], [28, 28], [10, 30]], style: 'round' }, { pts: [[12, 88], [13, 74]], style: 'round' }, { pts: [[12, 56], [10, 30]], style: 'round' },
    { pts: [[-7, 14], [-26, 16], [-52, 20], [-60, 2], [-54, -22], [-34, -28], [-14, -24]], style: 'tumble' }, { pts: [[-14, -24], [-11, -14]], style: 'tumble' }, { pts: [[-8, 2], [-7, 14]], style: 'tumble' },
    { pts: [[10, 12], [28, 10], [50, 12], [62, -10], [58, -34], [36, -42], [10, -34]], style: 'slab' }, { pts: [[10, 12], [8, 0]], style: 'slab' }, { pts: [[6, -16], [8, -28], [10, -34]], style: 'slab' },
    { pts: [[14, -62], [22, -80], [16, -108]], style: 'neat' },
  ],
  nooks: [
    { kind: 'byre', x: -67, z: 28, yaw: 1.57 }, { kind: 'church', x: 46, z: -98 }, { kind: 'snowman', x: -37, z: -53, yaw: 0.6 }, { kind: 'lighttree', x: 3, z: -62 },
    { kind: 'hayrack', x: -40, z: 6, yaw: 0.4 }, { kind: 'pond', x: 49, z: -66, yaw: 0.3 },
    { kind: 'lantern', x: -9.5, z: -33, yaw: 0.2 }, { kind: 'lantern', x: -19.5, z: -53, yaw: 0.1 }, { kind: 'lantern', x: -16.5, z: -73.5, yaw: 3 }, { kind: 'lantern', x: 29.5, z: -97, yaw: 0.3 }, { kind: 'lantern', x: 51, z: 17, yaw: 0.2 },
    { kind: 'lantern', x: 7, z: 112, yaw: 0.6 }, { kind: 'sledge', x: 20, z: 116, yaw: 0.7 },
  ],
  houses: [
    { x: -50, z: -72, yaw: 0.35, w: 5, d: 10.5, smoke: true, tone: 'white' }, { x: -58, z: -48, yaw: 1.3, w: 4.6, d: 9, smoke: true, tone: 'stone' },
    { x: 0, z: -92, yaw: -0.4, w: 4.6, d: 9, smoke: true, tone: 'ochre' }, { x: 84, z: 6, yaw: 0.5, w: 4.4, d: 8, smoke: false, tone: 'stone' },
  ],
  lighthouse: [-122, -72],
  goals: {
    light: { type: 'zone', x: -110, z: -76, r: 23, gateMid: [-86, -72], out: [1, 0.1] },
    fold: { type: 'pen', x: -15, z: 130, w: 36, d: 26, yaw: 0.05, gate: 9, side: 'n', wall: 'wall', style: 'round' },
    home: { type: 'pen', x: -26, z: -89, w: 34, d: 27, yaw: 0.04, gate: 7.5, side: 's', wall: 'wall', style: 'neat' },
  },
  stones: [{ x: -66, z: 74, n: 8, r: 6 }], dolmens: [{ x: 72, z: -64, yaw: 1, s: 1.2 }],
  solids: [[72, -66, 2.4], [-122, -72, 3]],
  trees: [
    { type: 'ash', x: -36, z: -64, scale: 1.05 }, { type: 'spruce', x: 31, z: -55, scale: 1.1 }, { type: 'spruce', x: -62, z: -64, scale: 1.2 }, { type: 'spruce', x: -65, z: -60, scale: 0.9 }, { type: 'spruce', x: 60, z: -88, scale: 1.1 }, { type: 'spruce', x: 57, z: -106, scale: 1.3 }, { type: 'oak', x: 28, z: 52, scale: 1 }, { type: 'thorn', x: -30, z: 60 }, { type: 'thorn', x: 26, z: -14 },
    { type: ['spruce', 'spruce', 'birch'], x: 92, z: 74, rx: 20, rz: 40, n: 26 }, { type: ['ash', 'spruce'], x: 104, z: -30, rx: 16, rz: 44, n: 30 },
  ],
  rocks: [{ x: 90, z: -50, rx: 24, rz: 60, n: 36, size: [0.4, 1.8] }, { x: -10, z: 10, rx: 70, rz: 90, n: 22, size: [0.2, 0.6] },
    { x: 24, z: -46, r: 2.2, sy: 1.1 }],
  shrubs: [
    { kind: 'gorse', x: -72, z: 20, rx: 9, rz: 60, n: 26 }, { kind: 'heather', x: -70, z: 0, rx: 10, rz: 70, n: 34 }, { kind: 'heather', x: 84, z: -20, rx: 18, rz: 70, n: 60, scale: 1.1 },
    { kind: 'gorse', x: 74, z: 60, rx: 14, rz: 30, n: 14 }, { kind: 'gorse', x: 24, z: -46, rx: 5, n: 5 }, { kind: 'fern', x: 66, z: 40, rx: 14, rz: 50, n: 24 },
  ],
  keep: [[2, 20, 9], [-20, -62, 9], [-66, 74, 8], [-1, 63, 9], [12, 65, 9], [-10, -6, 9], [7, -8, 9], [-88, -70, 10], [6, 100, 9]],
  bounds: box(-146, 100, -140, 146),
  hares: [[30, -110], [-20, 104]],
  life: { gulls: 5, crows: 0, starlings: 420, boat: [-190, -60], butterflies: 0, farmer: [-12, -70], fox: [58, 96], donkey: [-34, 44] },
};

/** The year in order: spring, two summers by the sea, harvest, autumn, winter. test/year.test.js keeps it that way. */
export const PLACES = [meadow, cliffs, strand, ceann, bridge, home];
/** Eighteen levels: every place in the morning, at noon and in the afternoon, each time with a way of its own. */
export const LEVELS = PLACES.flatMap((p) => TIMES.map((time) => {
  const day = DAYS[p.id][time], days = Object.values(DAYS[p.id]);
  return {
    ...p, ...day, walls: [...(p.walls || []), ...(day.shut || [])], id: `${p.id}-${time}`, place: p.id, time, goal: p.goals[day.to], life: { ...p.life, ...day.life },
    starts: days.map((d) => d.dog), // kept clear at all times, so that the place looks the same the whole day
  };
}));
export const byId = (id) => LEVELS.find((l) => l.id === id);
