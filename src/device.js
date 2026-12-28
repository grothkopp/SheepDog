// Which of the three picture qualities a device starts with. What it then really manages is measured
// while playing (ease.js), and whatever somebody picks in the menu always wins.

/**
 * model: like "iPhone17,2", only known in the app; Apple counts it up with every generation of chips.
 * most: the best quality that still ran smoothly here lately, null as long as nothing was too much.
 */
export function startQuality({ model = '', coarse = false, cores = 4, most = null } = {}) {
  return Math.min(guess(model, coarse, cores), most ?? 2);
}

/** A hot phone is no weak phone, so what was too much gets another chance after a week. */
export function stillToo(since, now = Date.now()) {
  return now - since < 7 * 86400e3;
}

function guess(model, coarse, cores) {
  const n = Number(/^iPhone(\d+),/.exec(model)?.[1]);
  if (n) return n <= 12 ? 0 : 1; // up to 12: A13 and older, that is iPhone 11 and SE of 2020
  if (!coarse) return 2;
  return cores >= 4 ? 1 : 0; // an iPhone never admits to more than 4 cores, so 4 is no sign of weakness
}

/**
 * It only runs far down the steps of ease.js, and not just for a moment: then the next simpler quality
 * looks better than this one in crumbs.
 */
export function tooMuch(ease, quality) {
  return quality > 0 && ease.low > 20 && ease.from == null; // from: looks like a battery saver at 30 pictures a second
}
