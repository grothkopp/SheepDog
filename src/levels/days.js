// A day at each of the six places. Morning, noon and afternoon each have a flock, a way and a goal of their own.
//   to      which of the place's goals is open this time
//   yaw     where the camera looks, so that the way leads into the picture: 0 north, PI/2 west, -PI/2 east
//   sun     [azimuth, height] in degrees at the start and at the end; east in the morning, west in the afternoon
//   moods   light and weather, see moods.js: from the first to the last as the flock comes in
//   way     the way drawn on the little map: from the flock to the goal
//   sheep   groups { x, z, n, r }; the flocks grow from one level to the next (test/year.test.js)
//   mate    where the second dog starts
//   lure    a wrong turning beside the way: some sheep near its gap run in to `to`, unless a dog lies on guard there. Who starts within `field` of it stays put
//   duet    the introduction to the two dogs happens here; the sheep in the field then leave by `out`
//   shut    fences put up for this time only
//   life    what is different from the place's own animals
export const TIMES = ['morning', 'noon', 'afternoon'];

export const DAYS = {
  // ---- spring: from the lane to the pen, over the river to the fairy ring, through the wood to the clearing
  meadow: {
    morning: {
      to: 'pen', yaw: 0, moods: ['mist', 'morning'], sun: [[112, 21], [128, 40]], tutorial: true,
      sheep: [{ x: -4, z: 47, n: 16, r: 12 }], dog: [5, 70], way: [[-4, 47], [-1, 15], [4, -16], [15, -34], [15, -47]],
    },
    noon: {
      to: 'ring', yaw: -1.5, moods: ['shower', 'after'], sun: [[218, 40], [236, 25]],
      sheep: [{ x: 9, z: 12, n: 15, r: 9 }, { x: 28, z: -26, n: 5, r: 4 }], dog: [-14, 23], way: [[9, 12], [28, 10], [50, 5], [62, 1], [88, -6], [114, -9]],
    },
    afternoon: {
      to: 'glade', yaw: 2.53, moods: ['leaflight', 'leaflight'], sun: [[256, 34], [270, 20]],
      sheep: [{ x: 4, z: -74, n: 14, r: 9 }, { x: 24, z: -20, n: 5, r: 4 }, { x: -38, z: -20, n: 5, r: 5 }], dog: [27, -94], way: [[4, -74], [-4, -30], [-20, 6], [-36, 19], [-54, 36], [-76, 53], [-100, 66]],
    },
  },
  // ---- summer on the cliffs: along the edge to the sheepfold, into the ring fort, out to the headland
  cliffs: {
    morning: {
      to: 'fold', yaw: -2.7, moods: ['seafog', 'sea'], sun: [[104, 18], [122, 38]],
      sheep: [{ x: -88, z: -76, n: 15, r: 10 }, { x: -60, z: -56, n: 5, r: 5 }, { x: -24, z: -2, n: 5, r: 5 }, { x: -30, z: 34, n: 3, r: 3 }], dog: [-112, -84],
      way: [[-88, -76], [-62, -56], [-44, -30], [-30, -4], [-27, 34], [-24, 81]],
    },
    noon: {
      to: 'fort', yaw: 0, moods: ['sea', 'sea'], sun: [[205, 50], [215, 48]],
      sheep: [
        { x: -10, z: 14, n: 7, r: 7 }, { x: 22, z: 2, n: 7, r: 8 }, { x: 44, z: -14, n: 4, r: 5 }, { x: -30, z: 48, n: 6, r: 7 },
        { x: 6, z: 36, n: 6, r: 7 }, { x: 58, z: 60, n: 1, r: 1 }, { x: -22, z: -6, n: 1, r: 1 },
      ],
      dog: [62, 66], way: [[58, 60], [35, 35], [14, 16], [-2, -16], [-2, -50]],
    },
    afternoon: {
      to: 'head', yaw: 1.5, moods: ['squall', 'lowsun'], sun: [[268, 26], [284, 13]],
      sheep: [{ x: 56, z: -66, n: 16, r: 9 }, { x: 22, z: -98, n: 9, r: 7 }, { x: 24, z: 0, n: 7, r: 6 }, { x: -58, z: -94, n: 5, r: 5 }], dog: [77, -64], life: { gulls: 22, boat: [-190, -120] },
      way: [[56, -66], [34, -92], [2, -98], [-40, -93], [-76, -79], [-106, -72]],
    },
  },
  // ---- summer on the strand: along the beach, over to the island at low tide, and back before the water comes
  strand: {
    morning: {
      to: 'dunes', yaw: -1.6, moods: ['pearl', 'haze'], sun: [[72, 13], [92, 30]],
      sheep: [{ x: -74, z: 40, n: 16, r: 10 }, { x: -28, z: 18, n: 8, r: 6 }, { x: 8, z: 62, n: 10, r: 8 }, { x: 56, z: 34, n: 8, r: 6 }], dog: [-104, 46],
      way: [[-74, 40], [-28, 30], [14, 34], [56, 42], [95, 45], [117, 48]],
    },
    noon: {
      to: 'isle', yaw: 0, moods: ['haze', 'summer'], sun: [[178, 56], [214, 48]],
      sheep: [{ x: 0, z: 62, n: 18, r: 12 }, { x: -46, z: 52, n: 12, r: 9 }, { x: 40, z: 46, n: 10, r: 8 }, { x: -24, z: 22, n: 5, r: 6 }, { x: 68, z: 60, n: 3, r: 3 }],
      dog: [16, 84], way: [[7, 62], [6, 28], [4, 0], [3, -40], [2, -86]],
    },
    afternoon: {
      to: 'fold', yaw: 2.88, moods: ['golden', 'sunset'], sun: [[262, 21], [276, 12]],
      sheep: [{ x: -8, z: -92, n: 26, r: 15 }, { x: 16, z: -84, n: 6, r: 5 }, { x: -2, z: -30, n: 8, r: 6 }, { x: -58, z: 36, n: 8, r: 7 }, { x: 34, z: 34, n: 6, r: 5 }], dog: [-14, -119],
      way: [[-14, -90], [-9, -40], [-10, 10], [-22, 52], [-46, 80], [-61, 100], [-62, 114]],
    },
  },
  // ---- harvest: up to the hill fold, back to the clover, out to the old tree. From here on Bailey helps.
  ceann: {
    morning: {
      to: 'hill', yaw: -1.46, moods: ['harvestmist', 'harvest'], sun: [[74, 20], [118, 36]],
      mate: [-66, 24], duet: true, lure: { gap: [38, -12], r: 15, to: [40, -30], field: 21, out: [46, 1] },
      shut: [{ kind: 'fence', pts: [[18, -22], [19.5, -34], [26, -47]] }], // the field opens to the road in the afternoon only
      sheep: [{ x: -34, z: -8, n: 20, r: 12 }, { x: 22, z: 32, n: 16, r: 11 }, { x: 42, z: -34, n: 14, r: 9 }, { x: -12, z: 56, n: 6, r: 5 }, { x: 104, z: -20, n: 4, r: 3 }], dog: [-61, 28],
      way: [[-34, -8], [2, 8], [36, 0], [70, -5], [94, 1], [121, 5]],
    },
    noon: {
      to: 'field', yaw: 1.6, moods: ['harvest', 'heat'], sun: [[178, 50], [212, 46]], mate: [100, 44], lure: { gap: [37, 95], r: 15, to: [36, 108], field: 10 }, life: { farmer: [20, 96] },
      sheep: [{ x: 84, z: 70, n: 14, r: 7 }, { x: 88, z: 36, n: 12, r: 7 }, { x: 22, z: 32, n: 20, r: 12 }, { x: -4, z: 98, n: 8, r: 6 }, { x: 40, z: -34, n: 10, r: 8 }, { x: 95, z: -28, n: 4, r: 3 }], dog: [99, 52],
      way: [[86, 54], [62, 86], [28, 90], [0, 88], [-22, 66], [-48, 60]],
    },
    afternoon: {
      to: 'tree', yaw: 0, moods: ['thunder', 'golden'], sun: [[262, 34], [288, 18]], mate: [-30, 100], lure: { gap: [21, -34], r: 15, to: [40, -35], field: 20 },
      sheep: [{ x: -44, z: 58, n: 14, r: 11 }, { x: 22, z: 32, n: 16, r: 11 }, { x: -34, z: -8, n: 16, r: 12 }, { x: 42, z: -34, n: 14, r: 10 }, { x: 88, z: 40, n: 6, r: 5 }, { x: -10, z: 82, n: 5, r: 4 }, { x: 14, z: -70, n: 5, r: 4 }],
      dog: [-22, 104], way: [[-24, 76], [-8, 36], [2, 8], [12, -30], [28, -84], [32, -111]],
    },
  },
  // ---- autumn: down the valley to the water meadow, over the bridge to the farm, into the beech wood
  bridge: {
    morning: {
      to: 'lough', yaw: -1.55, moods: ['valleyfog', 'octgold'], sun: [[102, 13], [124, 26]], mate: [-97, -18], lure: { gap: [-15, -41], r: 16, to: [-7, -61], field: 10 },
      sheep: [{ x: -74, z: -20, n: 32, r: 14 }, { x: -36, z: -36, n: 14, r: 9 }, { x: 28, z: -62, n: 12, r: 8 }, { x: 72, z: -50, n: 8, r: 6 }, { x: -44, z: -102, n: 6, r: 5 }, { x: 6, z: 62, n: 12, r: 7 }], dog: [-97, -26],
      way: [[-74, -20], [-34, -28], [4, -24], [46, -27], [80, -25], [117, -30]],
    },
    noon: {
      to: 'farm', yaw: 0, moods: ['drizzle', 'october'], sun: [[200, 34], [208, 24]], mate: [18, 86], lure: { gap: [-13, -43], r: 14, to: [-7, -61], field: 10 },
      sheep: [{ x: -4, z: 64, n: 38, r: 15 }, { x: 34, z: 56, n: 20, r: 10 }, { x: -44, z: 50, n: 18, r: 9 }, { x: 30, z: -24, n: 7, r: 6 }, { x: -72, z: 24, n: 6, r: 5 }, { x: 82, z: 62, n: 4, r: 3 }],
      dog: [12, 82], way: [[-4, 64], [2, 36], [0, 6], [-10, -26], [-28, -60], [-30, -75]],
    },
    afternoon: {
      to: 'glade', yaw: 1.7, moods: ['gale', 'ember'], sun: [[258, 24], [276, 11]], mate: [106, 60], lure: { gap: [8, 76], r: 21, to: [18, 104], field: 14 }, life: { crows: 12 },
      sheep: [{ x: 70, z: 50, n: 34, r: 14 }, { x: 20, z: 54, n: 18, r: 11 }, { x: 62, z: 96, n: 14, r: 9 }, { x: -20, z: 84, n: 12, r: 9 }, { x: -52, z: 48, n: 9, r: 8 }, { x: 14, z: -26, n: 16, r: 8 }], dog: [102, 52],
      way: [[70, 50], [28, 54], [-10, 62], [-46, 62], [-88, 74], [-120, 86]],
    },
  },
  // ---- winter: to the light on the headland, down to the winter fold, and home for the night
  home: {
    morning: {
      to: 'light', yaw: 1.47, moods: ['icedawn', 'frost'], sun: [[122, 12], [140, 20]], mate: [82, -62], lure: { gap: [-1, -36], r: 22, to: [-1, -6], field: 12 },
      sheep: [{ x: 60, z: -54, n: 38, r: 14 }, { x: 18, z: -118, n: 24, r: 11 }, { x: -26, z: -40, n: 18, r: 9 }, { x: -52, z: -104, n: 20, r: 9 }, { x: -84, z: -46, n: 14, r: 8 }], dog: [80, -54],
      life: { starlings: 0, fox: null, boat: [-200, -20] }, way: [[60, -54], [16, -54], [-20, -58], [-56, -62], [-86, -72], [-110, -76]],
    },
    noon: {
      to: 'fold', yaw: -2.8, moods: ['snowfall', 'snowfall'], sun: [[176, 24], [204, 22]], mate: [-122, -88], lure: { gap: [-10, -6], r: 13, to: [-32, -5], field: 20 },
      sheep: [{ x: -96, z: -80, n: 40, r: 14 }, { x: 0, z: -116, n: 26, r: 11 }, { x: 40, z: -70, n: 20, r: 9 }, { x: -34, z: -4, n: 22, r: 12 }, { x: 32, z: -14, n: 22, r: 12 }], dog: [-116, -92],
      life: { starlings: 0, fox: null, gulls: 0, farmer: [6, 114] }, way: [[-96, -80], [-54, -62], [-16, -54], [0, -8], [6, 50], [6, 96], [-14, 112], [-15, 130]],
    },
    afternoon: {
      to: 'home', yaw: 0, moods: ['frost', 'snowdusk'], sun: [[236, 22], [250, 13]], mate: [0, 107], lure: { gap: [-10, -6], r: 13, to: [-32, -5], field: 20 },
      sheep: [{ x: -28, z: 66, n: 42, r: 16 }, { x: 28, z: 66, n: 32, r: 13 }, { x: -34, z: -4, n: 32, r: 14 }, { x: 32, z: -14, n: 32, r: 14 }, { x: -40, z: 104, n: 9, r: 6 }, { x: 70, z: 44, n: 3, r: 2 }],
      dog: [6, 104], way: [[4, 88], [4, 38], [0, -10], [-14, -52], [-26, -76], [-26, -89]],
    },
  },
};
