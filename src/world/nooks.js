// Shapes of the small, one-of-a-kind places. Pure data in their own metres (u to the right, v towards the front),
// so the movement fields know them in tests too. What stands there is drawn in details.js.
//   wet     [u, v]: a point in the water, whose level the builder needs
//   r       space kept free of random stones and shrubs
//   solid   [u, v, r] or [u, v, u2, v2, r]: nobody walks through
//   worn    [u, v, r, strength]: trodden earth
//   pit     { u, v, deep, edge }: ground dug away between u[0]..u[1] and v[0]..v[1], sloping over `edge` metres; its walls are built in details.js
//   smoke   [u, v, height]: where it rises from
//   ground  [cover, u, v, r, rz, yaw]: see COVERS in levels/seasons.js
//   rocks   [u, v, r, sy], trees [type, u, v, scale], shrubs [kind, u, v, scale]
//   walls   { pts, kind, style }
const ring = (n, r, fn) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return fn(Math.cos(a) * r, Math.sin(a) * r, i); });

export const NOOKS = {
  // ---- spring meadow
  well: { // holy well under a hawthorn hung with ribbons
    r: 6, solid: [[0, 0, 1.3], [-2.6, -1.4, 0.5]], worn: [[0, 2.4, 2.4, 0.7]],
    trees: [['thorn', -2.6, -1.4, 1.15]],
    rocks: [[1.9, -1.1, 0.5, 0.8], [1.4, -1.8, 0.75, 0.9], [0.2, -2.1, 0.6, 1], [-1.2, -1.9, 0.5, 0.8], [2.2, 0.2, 0.36, 0.7]],
    shrubs: [['fern', 1.9, -2.2, 0.9], ['fern', -1.1, -2.6, 0.8], ['primrose', 2.7, 0.9, 1.2], ['primrose', -2.0, 1.2, 1.1], ['primrose', 3.1, -0.6, 1], ['iris', 1.3, 1.6, 0.7]],
    ground: [['bluebell', -1, -3, 7, 4.5]],
  },
  orchard: { // apple trees and beehives
    r: 11, solid: [[2.6, 1.9, 0.4], [-7.6, -1.6, -3.6, -1.6, 0.6]], worn: [[-5.6, 0, 2, 0.4]],
    trees: [['apple', -5.5, -6.2, 1], ['apple', 0.2, -5.4, 1.1], ['apple', 5.8, -6.4, 0.9], ['apple', 2.6, 0.6, 1.05], ['apple', 7.4, 0.2, 0.85], ['apple', -1.6, 5.4, 0.95], ['apple', 5.2, 6.2, 1.1]],
    shrubs: [['daffodil', -7.6, 2.6, 1], ['daffodil', -6.2, 3.4, 1.1], ['daffodil', -7.0, 4.2, 0.9], ['daffodil', 1.0, -2.2, 1], ['daffodil', 5.0, -2.8, 0.9]],
    ground: [['daisy', 1, 0, 10, 8.5]],
  },
  jetty: { // a plank jetty and a rowing boat, along +u into the water
    r: 5, wet: [4, 0], solid: [[-1, 0, 6, 0, 0.75], [2.2, 1.75, 5, 1.75, 0.6]], worn: [[-3, 0, 2.2, 0.8]], shrubs: [['iris', -1.4, 2.2, 1], ['iris', -0.8, 3.1, 1.1], ['iris', -0.7, -2.6, 1], ['reed', 0.1, 4.2, 0.9], ['reed', 0.2, -3.7, 0.9], ['iris', -1.6, -3.3, 0.8]],
    ground: [['rushes', 0, 4, 4, 3], ['rushes', 0, -4, 4, 3]],
  },
  oldoak: { // a giant blown down long ago, still growing
    r: 6.5, solid: [[-3.6, 0, 3.4, 0.6, 0.7], [-4.6, 0, 1.4]],
    rocks: [[-5.6, 1.6, 0.4, 0.7]], shrubs: [['fern', -2.6, 1.5, 1], ['fern', -0.6, -1.3, 0.9], ['fern', 1.6, 1.6, 1.1], ['fern', -5.8, -1.6, 1.1], ['primrose', 0.6, 1.5, 1], ['primrose', 3.4, 2.0, 1.1], ['foxglove', -4.4, 2.4, 0.8]],
    ground: [['bluebell', 1, 0, 8, 5]],
  },
  churns: { r: 3, solid: [[-1.1, 0, 1.1, 0, 0.6]], worn: [[0, 1.6, 1.6, 0.6]], shrubs: [['daffodil', -2, 0.4, 1], ['daffodil', 2.1, -0.2, 1]] },
  spring: { // a rill rising between mossy stones, watercress and flags
    r: 5, solid: [], rocks: [[0, 0, 0.9, 0.9], [1.1, 0.5, 0.6, 0.7], [-1, 0.4, 0.7, 0.8], [0.4, -0.9, 0.6, 1], [1.7, 1.7, 0.3, 0.6], [-1.3, 1.6, 0.26, 0.6]],
    shrubs: [['iris', -1.9, 2.3, 0.9], ['iris', 2.1, 2.9, 1], ['fern', -1.8, -0.8, 0.9], ['primrose', 2.2, 0.6, 1]], ground: [['rushes', 0.2, 4, 4, 5]],
  },
  pool: { // where the brook comes to rest: reeds, yellow flags and water lilies
    r: 11, wet: [0, 0], rocks: [[-8.6, 1.6, 0.8, 0.6], [-9.3, 3, 0.45, 0.6], [7.4, 4.2, 0.6, 0.6]], ground: [['rushes', 0, 0, 12, 9]],
    shrubs: [...[[-7.6, -3], [-6.8, -4.1], [-8.2, -1.8], [7.7, -2.6], [8.4, -1.4], [6.8, -3.9], [8.6, 0.2]].map(([u, v], i) => ['reed', u, v, 0.8 + (i % 3) * 0.14]), ...[[-5.2, 5], [-4, 5.6], [-6.2, 4.3], [4.6, 5.4], [5.6, 4.9], [-5.4, -5.2], [9, 1.6]].map(([u, v], i) => ['iris', u, v, 0.9 + (i % 3) * 0.12])],
  },
  fairytree: { // a lone old hawthorn nobody would dare to cut, with a small door between its roots
    r: 5, solid: [[0, 0, 1.0]], trees: [['thorn', 0, 0, 1.5]], rocks: [[1.9, 0.4, 0.4, 0.8], [-1.6, -1.2, 0.5, 0.9], [0.8, -1.8, 0.34, 0.8]],
    shrubs: [...ring(12, 3.6, (u, v, i) => ['toadstool', u + Math.sin(i * 5) * 0.3, v + Math.cos(i * 7) * 0.3, 0.6 + (i % 3) * 0.16]), ['primrose', 1.5, 1.4, 1], ['primrose', -1.4, 1.3, 1.1], ['foxglove', -1.9, 0.1, 0.8]],
    ground: [['bluebell', 0, -2.4, 6, 3]],
  },
  charcoal: { // a charcoal burner's clearing: the smoking mound and a hut of poles and sods
    r: 6, smoke: [0, 0, 1.9], solid: [[0, 0, 2.0], [-4.6, 1.2, 1.5], [2.7, 1.3, 3.0, 2.2, 0.35]], worn: [[0, 0, 4.2, 0.9], [-3, 3, 1.8, 0.5]], shrubs: [['fern', -6.2, 0.2, 1], ['fern', -5.4, 3.0, 0.9], ['foxglove', -6, 2.2, 0.9]],
  },
  // ---- summer cliffs
  beacon: { // iron fire basket for the boats, on a cairn at the outermost point
    r: 3.5, solid: [[0, 0, 1.1]], worn: [[0, 2, 1.6, 0.5]], ground: [['thrift', 0, 0, 7, 5]], shrubs: [['thrift', 1.7, 0.9, 1.1], ['thrift', -1.6, 1.0, 1], ['thrift', -1.2, -1.6, 1.2]],
  },
  clochan: { // two dry stone beehive huts
    r: 8, solid: [[-2.6, 0, 2.5], [2.6, -1.2, 2.0], [0, -0.6, 0.8]], worn: [[-2.2, 3.4, 2, 0.6], [2.4, 1.8, 1.6, 0.5]],
    walls: [{ pts: [[-6.6, 3.2], [-7, -1.2], [-4.6, -4.8], [0.4, -5.2], [4.6, -4.6], [6.4, -1.4], [6, 2.4]], style: 'slab', h: 0.7 }],
    shrubs: [['foxglove', -5.4, -2.6, 1], ['foxglove', -4.7, -3.2, 0.9], ['foxglove', 4.8, -2.8, 1.1], ['fern', 0.1, -3.4, 1], ['foxglove', 5.2, 1.4, 0.8]], ground: [['daisy', 0, 4.6, 5, 3]],
  },
  turf: { // turf cutting: a stepped pit in the bog, a ramp out of it, the turf stacked beside it
    r: 11, pit: { u: [-6.2, 7.6], v: [-4.6, 1.6], deep: 2.0, edge: 2.4 },
    solid: [[-4.6, -3, 6, -3, 1.6], [-4.6, 0, 6, 0, 1.6], [-4.3, 4.7, -1.5, 4.7, 0.75], [1.7, 4.15, 3.7, 4.8, 0.5], [6.2, 3.5, 0.6], [7.9, 4.6, 0.6], [6.3, 5.6, 0.6]], worn: [[0.4, 6.6, 2.6, 0.7], [0.8, 3.4, 2.2, 0.6], [8.6, -1.4, 2.2, 0.6]],
    ground: [['peat', 0.7, -1.5, 7.9, 4.2], ['heath', -0.5, 5.0, 8.5, 3.4]], shrubs: [['cotton', -7.6, 0.6, 1.1], ['cotton', -8.4, 1.8, 1], ['cotton', -6.9, 6.4, 1], ['cotton', 2.6, 8.2, 1.2], ['cotton', 4.0, 8.6, 1], ['cotton', 10.2, 1.2, 1], ['cotton', -9, -2, 1.1], ['heather', 9.2, -5.0, 0.9], ['heather', -8, -5.6, 1]],
  },
  lookout: { // a bench, a cairn and a lot of sea
    r: 4, solid: [[-0.8, 0, 0.8, 0, 0.5], [2.8, -0.9, 0.9]], worn: [[0, 1.2, 1.8, 0.7]], ground: [['thrift', -1, 0, 8, 5]],
    shrubs: [['thrift', -2.1, 0.6, 1.2], ['thrift', -2.7, -0.7, 1], ['thrift', 1.7, 1.5, 1.1], ['thrift', 4.2, 0.5, 1.2], ['thrift', 0.7, -1.7, 1]],
  },
  tower: { // roofless signal tower
    r: 7, solid: [[-1.6, -1.6, 1.6, -1.6, 1], [-1.6, 1.6, 1.6, 1.6, 1], [-1.6, -1.6, -1.6, 1.6, 1], [1.6, -1.6, 1.6, 1.6, 1]], worn: [[0, 4, 2, 0.5]],
    rocks: [[3.9, 1.4, 0.7, 0.7], [4.4, -0.2, 0.5, 0.8], [3.4, 2.7, 0.45, 0.7], [-3.7, -2.4, 0.6, 0.7], [4.9, 2.6, 0.35, 0.7], [-4.3, 0.8, 0.4, 0.8], [2.2, 3.9, 0.3, 0.7]], shrubs: [['foxglove', 3.3, -2.9, 1], ['fern', -3.4, 1.8, 0.9], ['thistle', 4.9, 1.2, 1]],
  },
  signpost: { r: 1.5, solid: [[0, 0, 0.25]], worn: [], shrubs: [['foxglove', 0.7, -0.5, 0.7]] },
  // ---- autumn valley
  mill: { // water mill, the wheel on the -v side
    r: 8, wet: [0, -3], solid: [[-1.6, 0.6, 1.6, 0.6, 2.7], [-3, -1.4, 3, -1.4, 0.6], [-3, 2.6, 3, 2.6, 0.6], [-2, -2.8, 2, -2.8, 0.7], [4.1, 4.2, 0.75], [-2.9, 4.4, 0.6]], worn: [[0, 5.6, 3.4, 0.8]], rocks: [[3.9, 2.6, 0.42, 0.45], [4.6, 3.2, 0.38, 0.4]], shrubs: [['fern', -4.6, 1.6, 1], ['fern', -4.2, 2.6, 0.8]],
  },
  ridges: { // potato ridges and a scarecrow
    r: 9, solid: [[0.4, -0.6, 0.3]], ground: [['ridges', 0, 0, 8, 5.4]], walls: [{ kind: 'fence', style: 'wire', pts: [[-9, 6.4], [-9.4, -6.2], [9.2, -6.6], [9, 6.2], [2.2, 6.6]], straight: true }], worn: [[-0.4, 6.4, 1.8, 0.5]],
  },
  swing: { r: 0.1, solid: [[-0.35, 0, 0.35, 0, 0.2]] },
  woodpile: { r: 4, solid: [[-1.4, 0, 1.4, 0, 0.55], [2.9, 1.4, 0.5]], worn: [[1.6, 1.8, 2.2, 0.6]] },
  hayrick: { r: 4.5, solid: [[0, 0, 1.7]], worn: [[0, 2.2, 2, 0.4]], ground: [['stubble', 0, 0, 4.2, 4]] },
  toadstools: { r: 4, solid: [], shrubs: ring(11, 2.3, (u, v, i) => ['toadstool', u + Math.sin(i * 7) * 0.25, v + Math.cos(i * 5) * 0.25, 0.8 + (i % 3) * 0.25]), ground: [['lawn', 0, 0, 2.2, 2]] },
  cart: { r: 3, solid: [[-1, 0, 1, 0, 0.8]], worn: [] },
  crannog: { // a round house on piles in the lough, as people here lived two thousand years ago; the causeway comes from the +v side
    r: 6, wet: [0, 0], solid: [[0, 8, 0, 14.6, 0.8]],
  },
  bothy: { // the woodcutter's hut, with a saw-horse and split logs
    r: 6.5, smoke: [2.45, -0.3, 4.4], solid: [[-1.1, 0, 1.1, 0, 1.7], [3.0, 1.9, 4.5, 1.9, 0.6], [3.4, 3.2, 4.4, 3.2, 0.5]], worn: [[0, 3, 2.6, 0.7]], shrubs: [['fern', -3.6, 0.6, 1], ['fern', -3.2, -1.6, 1.1], ['toadstool', 2.6, -2.2, 1], ['toadstool', 2.2, -2.7, 0.8]], ground: [['fallen', 0, 0, 7, 6]],
  },
  // ---- the strand at high summer
  whalebone: { // the jaw of a whale, set up as an arch over the path (the way through is along v)
    r: 5, solid: [[-2.7, 0, 0.45], [2.7, 0, 0.45]], worn: [[0, 0, 2.2, 0.5]], ground: [['shell', 0, 0, 4, 2]], shrubs: [['thrift', -3.6, 0.7, 1.1], ['thrift', 3.7, -0.4, 1], ['marram', 3.8, 1.2, 1], ['marram', -3.9, -1, 1.1]],
  },
  chapel: { // roofless chapel with a high cross and old graves
    r: 11, solid: [[-3.6, -2.6, 3.6, -2.6, 0.5], [-3.6, 2.6, 3.6, 2.6, 0.5], [3.6, -2.6, 3.6, 2.6, 0.5], [-3.6, -2.6, -3.6, -1.7, 0.4], [-3.6, 2.6, -3.6, 1.7, 0.4], [-7.2, 0.4, 0.8], [-6.4, -3.4, -1.6, -4.9, 0.45], [-5.8, 4.2, 0.45]],
    worn: [[-5, 0.2, 1.8, 0.6]], ground: [['daisy', -4, 5, 5.5, 3], ['lawn', 0, 0, 3.4, 2.4]],
    walls: [{ pts: [[-10.4, -3.4], [-8, -6.6], [-1, -7.4], [6.4, -6.4], [8.6, -1], [7.6, 5.2]], style: 'tumble' }],
    rocks: [[4.7, 1.4, 0.4, 0.7], [4.9, -1.6, 0.34, 0.7]], shrubs: [['montbretia', 5.4, 2.6, 1], ['montbretia', 6.1, 1.8, 1.1], ['fern', 4.6, -3.7, 0.8]],
  },
  boatyard: { // lobster pots, floats and nets hung out to dry
    r: 5, solid: [[-1.6, -1.4, 2.2, -1.4, 0.4], [-2.2, 1.0, 0.9], [0.4, 0.6, 1.4, 1.2, 0.4], [2.4, 0.4, 0.3]], ground: [['shell', 0, 0.6, 3.4, 2.4]],
  },
  washing: { r: 4.5, solid: [[-3, 0, 3, 0, 0.25], [-1.7, 1, 0.4]], ground: [['mown', 0, 0, 4.6, 3]] },
  garden: { // cabbages, beans and hollyhocks behind a little wall
    r: 6, solid: [[-4.4, -3, 4.4, -3, 0.4], [-4.4, 3, 0.4, 3, 0.4], [-4.4, -3, -4.4, 3, 0.4], [4.4, -3, 4.4, 3, 0.4], [1.9, 3, 4.4, 3, 0.4], [-3.4, -1.2, 3.4, -1.2, 1.4], [-3.4, 1.2, 3.4, 1.2, 1.4]], ground: [['plough', 0, 0, 3.8, 2.7]],
    shrubs: [['foxglove', -3.7, -2.3, 1], ['foxglove', -3.0, -2.4, 1.1], ['foxglove', -2.2, -2.3, 0.95], ['montbretia', 3.6, 2.2, 0.8], ['montbretia', 3.7, 1.2, 0.8], ['poppy', 5.2, 0.4, 1], ['poppy', 5.3, -1.2, 1.1]],
  },
  wreck: { // ribs of an old hooker in the sand
    r: 7, solid: [[-5, 0, 4.4, 0, 0.9], [-3.6, 1.7, 3.2, 1.8, 0.3], [-3.6, -1.7, 3.2, -1.8, 0.3]],
  },
  campfire: { r: 4, solid: [[0, 0, 0.8], [-2.2, 0.4, 0.6], [1.4, 1.9, 0.6]], rocks: ring(8, 0.75, (u, v, i) => [u, v, 0.2 + (i % 3) * 0.035, 0.8]) },
  // ---- harvest on the headland
  stooks: { r: 10, solid: [[-5.4, -2.4, 0.7], [-1, -3.4, 0.7], [3.8, -2.6, 0.7], [-3.2, 1.6, 0.7], [1.8, 1.2, 0.7], [6.6, 1.4, 0.7], [-6.4, 5, 0.7], [-0.4, 5.4, 0.7]], ground: [['stubble', 0, 1, 11, 8]], shrubs: [['poppy', 8.6, 5.4, 1], ['poppy', -8.6, 0.6, 1.1], ['poppy', -8.2, -4.4, 1], ['poppy', 7.8, -4.8, 1]] },
  roundtower: { r: 7, solid: [[0, 0, 2.6], [0.1, 2.9, 0.5], [-4.4, 2.6, 0.4], [-5.4, 1.2, 0.4], [-4.8, 4.2, 0.4]], worn: [[0, 3.8, 1.8, 0.6]], rocks: [[-4.4, 2.6, 0.3, 1.5], [-5.4, 1.2, 0.3, 1.3], [-4.8, 4.2, 0.3, 1.4]], ground: [['daisy', -3, 3.4, 6, 4]], shrubs: [['fern', 2.6, -1.6, 0.8]] },
  limekiln: { r: 5.5, solid: [[-1.6, -0.8, 1.6, -0.8, 1.9], [-3.1, -2.4, 3.1, -2.4, 0.5], [-3.4, 1.1, -2.3, 1.1, 0.5], [2.3, 1.1, 3.4, 1.1, 0.5]], worn: [[0, 2.8, 2.2, 0.7]], shrubs: [['fern', -3.4, 1, 1], ['fern', 3.4, 0.6, 0.9], ['foxglove', -3.6, -0.6, 1], ['montbretia', 3.9, 1.6, 1], ['montbretia', 4.4, 0.7, 1.1]] },
  haycocks: { r: 8, solid: [[-4.6, -1.8, 1], [0.4, -3.2, 1.15], [4.8, -0.6, 1], [-1.4, 2.6, 1.05]], ground: [['hay', 0, 0, 10, 7]] },
  hencoop: { r: 3.5, solid: [[-0.8, 0, 0.8, 0, 0.75], [-1.4, 1.6, 0.5], [1.6, 2.1, 0.9]], worn: [[0, 1.8, 2.2, 0.8]] },
  potatoes: { r: 7, solid: [[6.5, 2.2, 0.4], [5.8, 3.3, 0.25]], ground: [['ridges', 0, 0, 6.4, 4]], walls: [{ pts: [[-7.6, 5], [-7.8, -4.8], [7.4, -5.2], [7.8, 4.6]], style: 'slab', h: 0.75, straight: true }] },
  shelter: { // lean-to for bad nights, with a hay rack and a salt stone
    r: 6, solid: [[-2.6, -0.4, 2.6, -0.4, 1.1], [4, 2.25, 0.45]], worn: [[0, 2.4, 2.8, 0.7]], shrubs: [['fern', -4.4, 0.4, 1], ['montbretia', 4.3, 0.9, 1.1], ['montbretia', 4.7, 0.1, 0.9]],
  },
  // ---- winter at home
  sledge: { r: 3, solid: [[-0.8, 0, 2.0, 0, 0.7]], worn: [[0, 1.6, 1.8, 0.5]] }, // hay is brought out on runners
  church: { r: 9, solid: [[-2.6, 0, 3.4, 0, 2.7], [-5.4, 0, 1.6]], worn: [[-7.6, 0, 2.4, 0.6]], walls: [{ pts: [[-10.6, 2.6], [-9.6, 6.6], [0, 7.4], [7.6, 6.4], [8.8, 0], [7.6, -6.2], [-0.6, -7.2], [-9.4, -6.4], [-10.6, -2.6]], style: 'neat', h: 0.8 }], trees: [['spruce', 5.6, 4.6, 0.75]], rocks: [] },
  snowman: { r: 3.5, solid: [[0, 0, 0.8], [2.0, 0.6, 0.5], [2.95, 0.6, 0.3]] },
  lighttree: { r: 4, solid: [[0, 0, 1.8]], worn: [[0, 0, 3, 0.3]] },
  hayrack: { r: 4, solid: [[-1.3, 0, 1.3, 0, 0.6]], worn: [[0, 0, 3.4, 0.85]] },
  byre: { r: 7, solid: [[-3.2, -1.1, 3.2, -1.1, 0.95], [-3.2, 0.9, 3.2, 0.9, 0.95]], worn: [[0, 3.4, 3, 0.7]], walls: [{ pts: [[-4.4, 1.6], [-5, 6.4], [-1.8, 7]], style: 'round' }, { pts: [[2.4, 7], [5.2, 6.2], [4.4, 1.6]], style: 'round' }] },
  pond: { r: 7.5, solid: [], ground: [['ice', 0, 0, 6, 4.2]], shrubs: [['reed', -5.4, 1.4, 0.9], ['reed', -5.6, 0.2, 1], ['reed', -4.6, 2.8, 0.8], ['reed', 5.2, -2, 0.9], ['reed', 4.4, -3, 0.9]], rocks: [[5.9, 1.4, 0.5, 0.6], [4.9, 2.9, 0.36, 0.6]] },
  lantern: { r: 1, solid: [[0, 0, 0.2]] },
  stile: { r: 0.1, solid: [[-0.4, -0.75, 0.4, -0.75, 0.35], [-0.4, 0.75, 0.4, 0.75, 0.35]] },
};
