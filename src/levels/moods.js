// Light and weather. A level blends from its first mood to its last as the flock comes home.
// Where the sun stands (az, el) can be overruled by the level, see days.js.
export const MOODS = {
  mist: { // early morning, dew, fog in the hollows
    az: 112, el: 21, sun: '#ffe2b0', sunI: 2.7, sky: '#86aebf', horizon: '#e2e4d6', fog: '#ccd9d0', fogSun: '#ffeec6',
    dens: 0.0034, mistH: 4.5, mist: 0.75, hemi: '#d2dedd', hemiG: '#6f8a3c', hemiI: 1.3, exp: 0.98, sat: 1.07, warm: 0.15,
    cloud: 0.5, shade: 0.25, sea: '#31555c', wind: 0.35, stars: 0,
  },
  morning: { // mist has lifted, everything glows green
    az: 128, el: 40, sun: '#fff0d2', sunI: 2.9, sky: '#5f9fd0', horizon: '#c7dde2', fog: '#a9c6cf', fogSun: '#fbf0d8',
    dens: 0.0026, mistH: 3, mist: 0.35, hemi: '#cfe0e4', hemiG: '#7d9a3e', hemiI: 1.2, exp: 0.98, sat: 1.11, warm: 0.1,
    cloud: 0.45, shade: 0.42, sea: '#24505c', wind: 0.55, stars: 0,
  },
  sea: { // noon on the cliffs, bright Atlantic cloud and salty haze
    az: 215, el: 48, sun: '#fff6e4', sunI: 2.9, sky: '#7599ae', horizon: '#cad5d8', fog: '#b0c1c6', fogSun: '#eef3ee',
    dens: 0.0030, mistH: 6, mist: 0.75, hemi: '#c6d6de', hemiG: '#66823c', hemiI: 1.2, exp: 0.97, sat: 1.10, warm: 0,
    cloud: 0.78, shade: 0.45, sea: '#1e3f43', wind: 0.85, stars: 0,
  },
  shower: { // soft rain, silver light
    az: 208, el: 38, sun: '#dfe8ea', sunI: 1.15, sky: '#7d929e', horizon: '#b4c1c4', fog: '#9fb0b4', fogSun: '#c5cdca',
    dens: 0.0050, mistH: 7, mist: 0.7, hemi: '#b9c9d1', hemiG: '#5f7843', hemiI: 1.75, exp: 1.18, sat: 1.02, warm: -0.1,
    cloud: 0.95, shade: 0.3, sea: '#33515a', wind: 0.9, rain: 1, stars: 0,
  },
  after: { // sun after rain, rainbow
    az: 204, el: 24, sun: '#ffe7b8', sunI: 3.1, sky: '#5e93b8', horizon: '#d5dccf', fog: '#b0c4c4', fogSun: '#ffeabf',
    dens: 0.0030, mistH: 4, mist: 0.55, hemi: '#bdd3e2', hemiG: '#728c3f', hemiI: 1.1, exp: 1.0, sat: 1.15, warm: 0.2,
    cloud: 0.6, shade: 0.4, sea: '#27505a', wind: 0.5, rainbow: 1, stars: 0,
  },
  golden: { // late sun over the strand
    az: 292, el: 19, sun: '#ffd49a', sunI: 3.3, sky: '#6d9cc0', horizon: '#f0d9b4', fog: '#cfc4ac', fogSun: '#ffdf9e',
    dens: 0.0020, mistH: 4, mist: 0.3, hemi: '#bccfe0', hemiG: '#8a8a4a', hemiI: 1.05, exp: 1.12, sat: 1.12, warm: 0.35,
    cloud: 0.4, shade: 0.3, sea: '#24433f', wind: 0.45, stars: 0,
  },
  sunset: {
    az: 298, el: 13, sun: '#ffbd7a', sunI: 3.7, sky: '#6d8fbd', horizon: '#fbd0a0', fog: '#d8b8a2', fogSun: '#ffca86',
    dens: 0.0018, mistH: 5, mist: 0.35, hemi: '#b9c6e2', hemiG: '#8c8a50', hemiI: 1.35, exp: 1.18, sat: 1.11, warm: 0.35,
    cloud: 0.45, shade: 0.2, sea: '#2a4548', wind: 0.35, stars: 0.05,
  },
  dusk: { // blue hour, warm windows
    az: 303, el: 13, sun: '#f4a88c', sunI: 2.1, sky: '#3d5690', horizon: '#e8a99c', fog: '#8f96b4', fogSun: '#f2b096',
    dens: 0.0022, mistH: 5, mist: 0.5, hemi: '#a3b4ea', hemiG: '#66754c', hemiI: 2.2, exp: 1.32, sat: 1.07, warm: 0.05,
    cloud: 0.35, shade: 0.1, sea: '#2b4460', wind: 0.25, stars: 0.6, night: 1,
  },
  frost: { // low winter sun on fresh snow, a few flakes in the air
    az: 236, el: 22, sun: '#ffdeac', sunI: 3.5, sky: '#6f9cc6', horizon: '#f3e2cc', fog: '#c9d3da', fogSun: '#ffe8c4',
    dens: 0.0028, mistH: 5, mist: 0.4, hemi: '#b2cbe6', hemiG: '#7f909c', hemiI: 0.95, exp: 1.04, sat: 1.05, warm: 0.12,
    cloud: 0.5, shade: 0.28, sea: '#22434f', wind: 0.3, flakes: 0.4, stars: 0,
  },
  snowdusk: { // blue hour over the snow, light in every window
    az: 246, el: 14, sun: '#f4b48a', sunI: 2.1, sky: '#34508c', horizon: '#e3a698', fog: '#8494b4', fogSun: '#f2b698',
    dens: 0.0026, mistH: 5, mist: 0.45, hemi: '#86aede', hemiG: '#5c7088', hemiI: 1.25, exp: 1.02, sat: 0.95, warm: 0,
    cloud: 0.4, shade: 0.12, sea: '#1f3a55', wind: 0.2, flakes: 1, stars: 0.6, night: 1,
  },
  drizzle: { // October: a last thin rain with the sun already behind it
    az: 214, el: 32, sun: '#ffdca6', sunI: 2.3, sky: '#7f9cae', horizon: '#dcd5c0', fog: '#bcc0b4', fogSun: '#f6dcae',
    dens: 0.0032, mistH: 5, mist: 0.6, hemi: '#c4ced0', hemiG: '#80783e', hemiI: 1.4, exp: 1.08, sat: 1.03, warm: 0.15,
    cloud: 0.7, shade: 0.3, sea: '#33515a', wind: 0.75, rain: 0.55, stars: 0,
  },
  october: { // rainbow, wet gold on every tree
    az: 208, el: 23, sun: '#ffdca0', sunI: 3.4, sky: '#5c93bc', horizon: '#e4dcc4', fog: '#c0c4b4', fogSun: '#ffe4ae',
    dens: 0.0024, mistH: 4, mist: 0.4, hemi: '#bcd2e0', hemiG: '#8c8240', hemiI: 1.1, exp: 1.04, sat: 1.05, warm: 0.22,
    cloud: 0.5, shade: 0.35, sea: '#27505a', wind: 0.5, rainbow: 1, stars: 0,
  },
  // ---- more hours of the day
  leaflight: { // clear after the shower, the late sun slants through young leaves
    az: 262, el: 26, sun: '#ffe6a4', sunI: 3.3, sky: '#6aa2c4', horizon: '#e2e6c4', fog: '#bccca8', fogSun: '#fdf0b0',
    dens: 0.0030, mistH: 5, mist: 0.6, hemi: '#c2d8d4', hemiG: '#809c3a', hemiI: 1.1, exp: 1.04, sat: 1.1, warm: 0.28,
    cloud: 0.35, shade: 0.3, sea: '#27505a', wind: 0.35, stars: 0,
  },
  seafog: { // fog has come up over the edge in the night
    az: 104, el: 18, sun: '#f6ecd6', sunI: 1.7, sky: '#93a8b2', horizon: '#d3d9d6', fog: '#c0cac9', fogSun: '#f4ead2',
    dens: 0.0105, mistH: 10, mist: 0.95, hemi: '#cbd6da', hemiG: '#6d8446', hemiI: 1.65, exp: 1.02, sat: 0.98, warm: 0.02,
    cloud: 0.85, shade: 0.2, sea: '#3a565a', wind: 0.4, stars: 0,
  },
  squall: { // a wall of cloud over the sea, the wind pulls at everything
    az: 268, el: 26, sun: '#e6e4d6', sunI: 2.1, sky: '#4f6470', horizon: '#a8b4b4', fog: '#8c9ca0', fogSun: '#d8d8c8',
    dens: 0.0044, mistH: 6, mist: 0.6, hemi: '#a8bac4', hemiG: '#566c3e', hemiI: 1.75, exp: 1.14, sat: 1.05, warm: -0.12,
    cloud: 1, shade: 0.45, sea: '#1c3438', wind: 1.15, rain: 0.35, stars: 0,
  },
  lowsun: { // it has blown over, the sun looks in under the cloud
    az: 284, el: 13, sun: '#ffc87e', sunI: 3.7, sky: '#58809e', horizon: '#f6d2a0', fog: '#c4b8a4', fogSun: '#ffd492',
    dens: 0.0022, mistH: 6, mist: 0.5, hemi: '#aebfd4', hemiG: '#7e823e', hemiI: 1.25, exp: 1.12, sat: 1.1, warm: 0.3,
    cloud: 0.62, shade: 0.3, sea: '#22403f', wind: 0.75, stars: 0,
  },
  pearl: { // first light, the wet sand shines like the inside of a shell
    az: 72, el: 13, sun: '#ffd2b4', sunI: 2.6, sky: '#8fa9c0', horizon: '#f2d8cc', fog: '#d2cccb', fogSun: '#ffdcc0',
    dens: 0.0040, mistH: 5, mist: 0.75, hemi: '#cdd2e0', hemiG: '#8a8c66', hemiI: 1.8, exp: 1.2, sat: 1.0, warm: 0.14,
    cloud: 0.5, shade: 0.2, sea: '#4a6268', wind: 0.2, stars: 0,
  },
  haze: { // the morning grows warm, the islands swim
    az: 96, el: 32, sun: '#fff0d0', sunI: 3.0, sky: '#83aac2', horizon: '#dfe0d4', fog: '#c4cecb', fogSun: '#fbf2da',
    dens: 0.0030, mistH: 5, mist: 0.5, hemi: '#cadae2', hemiG: '#80904c', hemiI: 1.25, exp: 1.0, sat: 1.08, warm: 0.12,
    cloud: 0.42, shade: 0.3, sea: '#2f5358', wind: 0.35, stars: 0,
  },
  summer: { // the one hot day of the year, still with an Atlantic underneath
    az: 200, el: 54, sun: '#fff4da', sunI: 3.2, sky: '#5c96bc', horizon: '#cfdcdc', fog: '#b4c6ca', fogSun: '#f8f2dc',
    dens: 0.0021, mistH: 4, mist: 0.3, hemi: '#cadce6', hemiG: '#80924a', hemiI: 1.2, exp: 0.97, sat: 1.12, warm: 0.1,
    cloud: 0.5, shade: 0.42, sea: '#234a4e', wind: 0.55, stars: 0,
  },
  harvestmist: { // cobwebs in the stubble, a red sun over the hill
    az: 98, el: 14, sun: '#ffc48a', sunI: 3.4, sky: '#8aa6b8', horizon: '#f0d6b0', fog: '#e6d8b8', fogSun: '#ffd89c',
    dens: 0.0046, mistH: 7, mist: 0.95, hemi: '#d4dadc', hemiG: '#9a9c4c', hemiI: 1.95, exp: 1.22, sat: 1.06, warm: 0.3,
    cloud: 0.35, shade: 0.2, sea: '#40585a', wind: 0.2, stars: 0,
  },
  harvest: { // dry wind over the corn
    az: 130, el: 36, sun: '#ffe9bc', sunI: 3.2, sky: '#6499bc', horizon: '#dcdcc4', fog: '#bec8b8', fogSun: '#fceec4',
    dens: 0.0026, mistH: 5, mist: 0.4, hemi: '#c6d6dc', hemiG: '#8a9040', hemiI: 1.15, exp: 1.0, sat: 1.1, warm: 0.2,
    cloud: 0.45, shade: 0.4, sea: '#26484c', wind: 0.6, stars: 0,
  },
  heat: { // the air stands over the fields, clouds pile up
    az: 206, el: 48, sun: '#fff0c8', sunI: 3.4, sky: '#6d96ae', horizon: '#e0d8bc', fog: '#c6c4ac', fogSun: '#fdf0c8',
    dens: 0.0032, mistH: 6, mist: 0.45, hemi: '#cfd8d8', hemiG: '#94903e', hemiI: 1.2, exp: 1.0, sat: 1.08, warm: 0.26,
    cloud: 0.62, shade: 0.38, sea: '#2a4a4c', wind: 0.25, stars: 0,
  },
  thunder: { // slate-blue sky behind sunlit fields; the storm passes out at sea
    az: 262, el: 34, sun: '#ffe2a8', sunI: 3.9, sky: '#465a70', horizon: '#8e9aa4', fog: '#8c98a0', fogSun: '#f0dcb0',
    dens: 0.0028, mistH: 5, mist: 0.4, hemi: '#9fb0c0', hemiG: '#7c8036', hemiI: 1.3, exp: 1.12, sat: 1.12, warm: 0.2,
    cloud: 0.95, shade: 0.35, sea: '#1a3036', wind: 0.9, stars: 0,
  },
  valleyfog: { // October fog fills the valley, only the crowns look out
    az: 102, el: 13, sun: '#ffdcae', sunI: 2.0, sky: '#9fb0b8', horizon: '#e4dccc', fog: '#cfccbe', fogSun: '#ffe4b8',
    dens: 0.0088, mistH: 9, mist: 1, hemi: '#ccd2d2', hemiG: '#80783e', hemiI: 1.55, exp: 1.06, sat: 1.0, warm: 0.16,
    cloud: 0.55, shade: 0.15, sea: '#4a6066', wind: 0.12, stars: 0,
  },
  octgold: { // it lifts, and every tree is a lamp
    az: 124, el: 26, sun: '#ffdf9c', sunI: 3.4, sky: '#6b9ec2', horizon: '#ece0c4', fog: '#ccc8b0', fogSun: '#ffe8b4',
    dens: 0.0032, mistH: 5, mist: 0.65, hemi: '#c0d2dc', hemiG: '#8c8240', hemiI: 1.15, exp: 1.02, sat: 1.07, warm: 0.24,
    cloud: 0.35, shade: 0.28, sea: '#2c525c', wind: 0.3, stars: 0,
  },
  gale: { // the leaves are flying
    az: 258, el: 24, sun: '#ffe0b0', sunI: 3.0, sky: '#6a8496', horizon: '#cfc8b4', fog: '#aeaea2', fogSun: '#f2dcb0',
    dens: 0.0030, mistH: 4, mist: 0.4, hemi: '#b8c4c8', hemiG: '#7c7238', hemiI: 1.6, exp: 1.14, sat: 1.05, warm: 0.12,
    cloud: 0.85, shade: 0.45, sea: '#2c4850', wind: 1.15, stars: 0,
  },
  ember: { // the last red light between the beeches
    az: 276, el: 11, sun: '#ffa860', sunI: 3.8, sky: '#5f7aa4', horizon: '#fbbd84', fog: '#cfa48c', fogSun: '#ffb870',
    dens: 0.0026, mistH: 6, mist: 0.6, hemi: '#b0b8d4', hemiG: '#806a3c', hemiI: 1.35, exp: 1.14, sat: 1.08, warm: 0.34,
    cloud: 0.4, shade: 0.2, sea: '#33465a', wind: 0.4, stars: 0.05,
  },
  icedawn: { // rose and blue, the snow still in shadow
    az: 122, el: 12, sun: '#ffb89a', sunI: 2.6, sky: '#5a7cae', horizon: '#f2c6bc', fog: '#a9b4cc', fogSun: '#ffcdb4',
    dens: 0.0034, mistH: 6, mist: 0.65, hemi: '#93b0e0', hemiG: '#74849c', hemiI: 1.15, exp: 1.0, sat: 1.0, warm: 0.06,
    cloud: 0.35, shade: 0.12, sea: '#2b4a5e', wind: 0.12, flakes: 0, stars: 0.12, night: 0.35,
  },
  snowfall: { // it snows and snows, and everything goes quiet
    az: 190, el: 24, sun: '#e8ecee', sunI: 1.2, sky: '#a3b0ba', horizon: '#ccd4d8', fog: '#bcc7cd', fogSun: '#dfe3e2',
    dens: 0.0084, mistH: 9, mist: 0.6, hemi: '#c0cedb', hemiG: '#8a969e', hemiI: 1.45, exp: 0.96, sat: 0.96, warm: -0.06,
    cloud: 1, shade: 0.1, sea: '#3a5058', wind: 0.4, flakes: 1, stars: 0, night: 0.25,
  },
};
