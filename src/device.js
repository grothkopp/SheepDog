// Which of the three picture qualities a device starts with. What it then really manages is measured
// while playing (ease.js), and whatever somebody picks in the menu always wins.

/**
 * model: like "iPhone17,2", only known in the app; Apple counts it up with every generation of chips.
 * most: the best quality that still ran smoothly here lately, null as long as nothing was too much.
 */
export function startQuality({ model = '', coarse = false, cores = 4, most = null } = {}) {
  const n = generation(model);
  if (n >= 16) return 1; // iPhone 15 Pro and newer manage medium; when one is slow it is hot or saving its battery
  return Math.min(guess(n, coarse, cores), most ?? 2);
}

const generation = (model) => Number(/^iPhone(\d+),/.exec(model)?.[1]) || 0;

/** A hot phone is no weak phone, so what was too much gets another chance after a week. */
export function stillToo(since, now = Date.now()) {
  return now - since < 7 * 86400e3;
}

function guess(n, coarse, cores) {
  if (n) return n <= 12 ? 0 : 1; // up to 12: A13 and older, that is iPhone 11 and SE of 2020
  if (!coarse) return 2;
  return cores >= 4 ? 1 : 0; // an iPhone never admits to more than 4 cores, so 4 is no sign of weakness
}

/** Even the last step of ease.js does not make it fluid, and not just for a moment: then the next simpler quality is due. */
export function tooMuch(ease, quality) {
  return quality > 0 && ease.low > 20 && ease.from == null; // from: looks like a battery saver at 30 pictures a second
}
