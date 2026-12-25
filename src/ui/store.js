// Settings, visited places and photos. Everything stays on the device.
const KEY = 'sheepdog.v1';
const base = { lang: (navigator.language || 'en').startsWith('de') ? 'de' : 'en', sound: 0.7, music: 0.7, control: 'direct', quality: null, ease: 0, done: {}, hints: {}, photos: {} };
let data;
try { data = { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { data = { ...base }; }
if (data.v !== 3) { data.v = 3; data.control = 'direct'; } // leading Pip directly replaced the earlier ways to steer
if (data.pic !== 1) { data.pic = 1; data.ease = 0; } // the steps now mean finer pictures than before, so measure again
for (const k of ['sound', 'music']) if (typeof data[k] !== 'number') data[k] = data[k] === false ? 0 : base[k]; // used to be on or off
export const store = data;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode or full: play on without saving */ }
}
