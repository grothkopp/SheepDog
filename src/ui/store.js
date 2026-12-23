// Settings, visited places and photos. Everything stays on the device.
const KEY = 'sheepdog.v1';
const base = { lang: (navigator.language || 'en').startsWith('de') ? 'de' : 'en', sound: true, music: true, control: 'finger', quality: null, ease: 0, done: {}, hints: {}, photos: {} };
let data;
try { data = { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { data = { ...base }; }
export const store = data;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode or full: play on without saving */ }
}
