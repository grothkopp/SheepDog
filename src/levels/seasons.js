// The year on the island. Each landscape has its own season: grass, leaves, flowers, what drifts in the air.
// Colours only, no three.js, so the landscape data can use them too.

/** A flower for the ground map: colour, and whether it lies flat (fallen leaves). */
const flower = (...col) => ({ col });

export const SEASONS = {
  spring: {
    grass: ['#2f6118', '#5d8f26', '#8aa836', '#1e4c1f'],
    wet: '#23512b', dry: '#8f9a3c', lawn: '#64a030', long: '#577f2a',
    leaves: { oak: ['#7f9f2c', '#6f9a28'], ash: ['#7fae34', '#8fb43c', '#6fa22c'], thorn: ['#e4e8cc', '#d4deb4', '#eceee0'], birch: ['#9cc04a', '#8cb440'], spruce: ['#3f7336'], apple: ['#d9b3b8', '#e8cfcf', '#dfb9c4'] },
    blossom: ['thorn', 'apple'], fall: { types: ['thorn', 'apple'], cols: ['#fff6f4', '#fbdfe6', '#ffffff'], per: 14, size: 0.09, drift: 13 },
    fern: ['#3f7424', '#86b83e'], tussock: ['#4c7a22', '#a9c354'], heather: 'green', gorse: 1, hedge: 'spring',
    flowers: [flower('#fbfaf2'), flower('#ffe14a'), flower('#fbfaf2', '#ffe14a'), flower('#f6efae'), flower('#c9b4ec')],
  },
  summer: {
    grass: ['#2f5c16', '#5b8420', '#82962c', '#1f4a1c'],
    wet: '#22492a', dry: '#98933c', lawn: '#5f9628', long: '#6d7a30',
    leaves: { oak: ['#5b9022'], ash: ['#69a02a'], thorn: ['#5f8a2a'], birch: ['#7fa53c'], spruce: ['#3f7336'], apple: ['#629030'] },
    fern: ['#3c6a22', '#7fae3c'], tussock: ['#4c7a22', '#a9c354'], heather: 'bud', gorse: 1, hedge: 'summer',
    flowers: [flower('#fbfaf2'), flower('#ffd93b'), flower('#e3a6d6'), flower('#fbfaf2', '#ffd93b'), flower('#8fa8ee')],
  },
  late: { // harvest time, heather in full bloom
    grass: ['#37591a', '#6b8424', '#9c9634', '#294a1c'],
    wet: '#2a4c28', dry: '#ab9a48', lawn: '#6c9630', long: '#8c8038',
    leaves: { oak: ['#5a8424', '#6a8826'], ash: ['#7a9a2c', '#6c942a'], thorn: ['#6a8430', '#7a7c30'], birch: ['#96a43c', '#8a9e3a'], spruce: ['#3c6c34'], apple: ['#6c8c30'] },
    fern: ['#4c6c24', '#9aa040'], tussock: ['#6a7c2c', '#c4b85a'], heather: 'full', gorse: 0.6, hedge: 'fuchsia',
    flowers: [flower('#fbfaf2'), flower('#d98ad0'), flower('#f0c030'), flower('#8a6fd0'), flower('#fbfaf2', '#d98ad0')],
  },
  autumn: {
    grass: ['#46581c', '#73802a', '#a08a36', '#33481e'],
    wet: '#3a4a26', dry: '#a88a46', lawn: '#7a8a30', long: '#96793a',
    leaves: { oak: ['#b0702a', '#c08432', '#a35c24'], ash: ['#d9a632', '#e0b840', '#c99028'], thorn: ['#a8482a', '#b8602c'], birch: ['#e6bc3c', '#f0cc4c', '#d8a030'], spruce: ['#3a6a34'], rowan: ['#c8442a', '#d8602c'], beech: ['#d2682a', '#c4501f', '#dd8a34'], apple: ['#b89a38', '#a8882e'] },
    fall: { types: ['oak', 'ash', 'birch', 'rowan', 'beech', 'thorn'], per: 16, size: 0.17, drift: 17 }, litter: 1,
    fern: ['#7a4218', '#c98a3c'], tussock: ['#7c742e', '#d0b060'], heather: 'faded', gorse: 0.35, hedge: 'autumn',
    flowers: [flower('#f3ead2'), flower('#e0a838'), flower('#a884c0')],
  },
  winter: {
    grass: ['#4a5a2c', '#6e7440', '#8a8050', '#3a4a2c'],
    wet: '#465030', dry: '#8a7c50', lawn: '#707c44', long: '#94845a', snow: 1,
    leaves: { oak: ['#7a5a3a', '#6c5038'], ash: ['#6e6256'], thorn: ['#5e4c44'], birch: ['#7a5a50'], spruce: ['#33603a'], rowan: ['#6e5a4c'], beech: ['#8a5a34'], apple: ['#6a584c'] },
    bare: ['oak', 'ash', 'thorn', 'birch', 'rowan', 'apple'],
    fern: ['#6a4526', '#a07446'], tussock: ['#8c7e4c', '#dccf98'], heather: 'brown', gorse: 0.25, hedge: 'winter',
    flowers: [],
  },
};

/** Ground of small areas and fields: tint, how strongly, length of the grass, flowers [colour, share], stripes in metres. */
export const COVERS = {
  bluebell: { col: '#4a5a90', a: 0.32, len: 0.75, bloom: ['#6a6ae0', 1] },
  daffodil: { col: '#7c9a30', a: 0.3, len: 0.6, bloom: ['#ffe23c', 0.8] },
  buttercup: { col: '#a8a020', a: 0.5, len: 0.8, bloom: ['#ffd21e', 1] },
  daisy: { col: '#6fa040', a: 0.45, len: 0.25, bloom: ['#ffffff', 1] },
  clover: { col: '#4c7a30', a: 0.55, len: 0.35, bloom: ['#d58ac4', 0.85] },
  thrift: { col: '#8a7a50', a: 0.4, len: 0.3, bloom: ['#f08cb8', 1] },
  squill: { col: '#5a7a50', a: 0.4, len: 0.25, bloom: ['#6f8cf0', 0.9] },
  poppy: { col: '#8c8a34', a: 0.4, len: 0.85, bloom: ['#e0341c', 0.75] },
  corn: { col: '#b8984c', a: 0.92, len: 1, tall: 1 },
  stubble: { col: '#a8985c', a: 0.85, len: 0.3, stripe: 1.6, col2: '#8a7c48' },
  hay: { col: '#86a040', a: 0.8, len: 0.18, stripe: 3.4, col2: '#a8a650' },
  mown: { col: '#6da234', a: 0.75, len: 0.12, stripe: 3, col2: '#83b444' },
  ridges: { col: '#5c4630', a: 0.92, len: 0.2, stripe: 1.5, col2: '#4a6a24' },
  plough: { col: '#54402c', a: 0.95, len: 0, stripe: 1.1, col2: '#6e5436' },
  rushes: { col: '#33502c', a: 0.65, len: 1, bloom: ['#e8c62a', 0.25] },
  heath: { col: '#6e6838', a: 0.7, len: 0.35 },
  peat: { col: '#33261c', a: 0.94, len: 0 },
  gravel: { col: '#a09a84', a: 0.85, len: 0 },
  lawn: { col: '#5f9a30', a: 0.6, len: 0.1 },
  long: { col: '#6d7a30', a: 0.5, len: 1 },
  shell: { col: '#e4dccb', a: 0.85, len: 0 },
  fallen: { col: '#a8602a', a: 0.6, len: 0.2 },
  ice: { col: '#9fb8c4', a: 0.95, len: 0 },
};
