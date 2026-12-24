// Settings, visited places and photos. Everything stays on the device.
const KEY = 'sheepdog.v1';
const base = { lang: (navigator.language || 'en').startsWith('de') ? 'de' : 'en', sound: true, music: true, control: 'swipe', quality: null, ease: 0, done: {}, hints: {}, photos: {} };
let data;
try { data = { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { data = { ...base }; }
if (data.v !== 2) { data.v = 2; data.control = 'swipe'; } // steering by swiping replaced the pointing finger as the standard
export const store = data;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode or full: play on without saving */ }
}
