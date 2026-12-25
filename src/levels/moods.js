// Light and weather. A level blends from its first mood to its last as the flock comes home.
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
    dens: 0.0050, mistH: 7, mist: 0.7, hemi: '#b9c9d1', hemiG: '#5f7843', hemiI: 1.75, exp: 1.12, sat: 1.02, warm: -0.1,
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
};
