// Settings, visited places and photos. Everything stays on the device.
const KEY = 'sheepdog.v1';
const device = (navigator.language || 'en').toLowerCase().startsWith('de') ? 'de' : 'en'; // German on a German device, English on every other
const base = { lang: device, sound: 0.7, music: 0.7, control: 'direct', quality: null, most: null, since: 0, ease: 0, done: {}, hints: {}, photos: {} };
let data;
try { data = { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { data = { ...base }; }
if (data.v !== 3) { data.v = 3; data.control = 'direct'; } // leading Pip directly replaced the earlier ways to steer
if (data.pic !== 2) { data.pic = 2; data.ease = 0; data.most = null; } // simpler graphics used to come far too soon, so measure again
if (data.tongue === undefined) data.tongue = data.lang === device ? null : data.lang; // the language picked by hand, if any
data.lang = data.tongue || device;
for (const k of ['sound', 'music']) if (typeof data[k] !== 'number') data[k] = data[k] === false ? 0 : base[k]; // used to be on or off
if (!data.day) { // each place used to be one level; what was finished there counts for the time of day it became
  data.day = 1;
  for (const [place, time] of [['meadow', 'morning'], ['cliffs', 'noon'], ['strand', 'noon'], ['ceann', 'afternoon'], ['bridge', 'noon'], ['home', 'afternoon']]) if (data.done[place]) data.done[`${place}-${time}`] = data.done[place];
}
export const store = data;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode or full: play on without saving */ }
}
