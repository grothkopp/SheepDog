// Five slow airs, one per place, written for this game in a simple ABC-like notation:
// letter = pitch (lower case one octave up, ' and , shift octaves), number = length in eighths.
// Keys give the accidentals; chords are one per bar.
const KEYS = { D: 'FC', G: 'F', Edor: 'FC', Amix: 'FC', Bm: 'FC' };
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function parse(tune) {
  const sharp = KEYS[tune.key], out = [];
  let t = 0;
  for (const m of tune.notes.matchAll(/([a-gA-Gz])([,']*)(\d*)/g)) {
    const [, l, oct, len] = m, d = Number(len || 1), up = l.toUpperCase();
    if (l !== 'z') {
      let n = 60 + SEMI[up] + (sharp.includes(up) ? 1 : 0) + (l === up ? 0 : 12);
      for (const c of oct) n += c === "'" ? 12 : -12;
      out.push({ t, d, n });
    }
    t += d;
  }
  return { notes: out, length: t };
}

const TRIADS = { D: [38, 'M'], G: [43, 'M'], A: [45, 'M'], Em: [40, 'm'], Bm: [35, 'm'], C: [36, 'M'], Am: [45, 'm'], 'F#m': [42, 'm'], Asus: [45, 's'] };
export const chord = (name) => {
  const [root, q] = TRIADS[name];
  return { root, notes: q === 'M' ? [0, 7, 12, 16, 19] : q === 'm' ? [0, 7, 12, 15, 19] : [0, 7, 12, 14, 19] };
};

export const TUNES = {
  meadow: {
    key: 'D', bar: 6, unit: 0.43,
    notes: `A2 d2 e2 | f4 e2 | d2 B2 A2 | F4 A2 | B2 d2 B2 | A4 F2 | E2 F2 D2 | E6 |
      A2 d2 e2 | f4 a2 | g2 f2 e2 | d4 B2 | A2 F2 A2 | B2 e2 c2 | d6 | d4 z2 |
      a4 f2 | g2 f2 e2 | f4 d2 | B4 A2 | B2 d2 f2 | e4 d2 | B2 A2 F2 | E6 |
      a4 f2 | g2 f2 e2 | f2 e2 d2 | B4 d2 | A2 F2 A2 | B2 e2 c2 | d6 | d4 z2`,
    chords: 'D D G D G D Em A D Bm G G D Em D D D G D G G Em G A D G D G D A D D',
  },
  cliffs: {
    key: 'Edor', bar: 6, unit: 0.40,
    notes: `E2 G2 A2 | B4 A2 | B2 d2 e2 | B6 | A2 B2 d2 | A4 G2 | E2 D2 E2 | G6 |
      E2 G2 A2 | B4 d2 | e2 d2 B2 | A4 G2 | A2 B2 G2 | E2 D2 E2 | E6 | E4 z2 |
      e4 d2 | e2 f2 g2 | f2 e2 d2 | B6 | d4 B2 | A2 B2 d2 | B2 A2 G2 | A6 |
      e4 d2 | e2 f2 g2 | f2 d2 B2 | A4 G2 | A2 B2 G2 | E2 D2 E2 | E6 | E4 z2`,
    chords: 'Em Em G Em D D Em G Em Em C G D D Em Em Em Em D Bm G D G D Em C D D D D Em Em',
  },
  bridge: {
    key: 'G', bar: 6, unit: 0.41,
    notes: `D2 G2 A2 | B4 A2 | G2 A2 B2 | d4 B2 | c2 B2 A2 | B4 G2 | E2 G2 E2 | D6 |
      D2 G2 A2 | B4 d2 | e2 d2 B2 | d4 B2 | A2 G2 A2 | B2 A2 F2 | G6 | G4 z2 |
      d4 e2 | d2 B2 G2 | c4 d2 | B6 | e4 f2 | g2 e2 d2 | B2 A2 B2 | A6 |
      d4 e2 | d2 B2 G2 | c2 B2 A2 | B4 G2 | E2 G2 A2 | B2 A2 F2 | G6 | G4 z2`,
    chords: 'G G Em G C G C D G G C G Am D G G G G C G C Em G D G G Am Em C D G G',
  },
  strand: {
    key: 'Amix', bar: 8, unit: 0.40,
    notes: `E2 A2 B2 c2 | e6 d2 | c2 A2 B2 G2 | A6 z2 | E2 A2 B2 c2 | e4 f2 g2 | e2 c2 d2 B2 | A6 z2 |
      a4 g2 e2 | f4 e2 d2 | e2 c2 A2 B2 | G6 z2 | a4 g2 e2 | f2 g2 e2 d2 | c2 e2 B2 G2 | A6 z2`,
    chords: 'A A D A A D D A A D A G A D G A',
  },
  ceann: {
    key: 'G', bar: 6, unit: 0.43,
    notes: `d4 B2 | A2 B2 d2 | e4 d2 | B6 | G2 A2 B2 | d4 e2 | d2 B2 A2 | A6 |
      d4 B2 | A2 B2 d2 | e2 g2 e2 | d6 | B2 A2 G2 | E4 D2 | G2 A2 G2 | G4 z2 |
      g4 e2 | d2 e2 g2 | a4 g2 | e6 | g2 e2 d2 | B4 d2 | A2 B2 A2 | A6 |
      g4 e2 | d2 e2 g2 | b2 a2 g2 | e4 d2 | B2 d2 B2 | A4 G2 | G6 | G4 z2`,
    chords: 'G D C G G G Em D G D C G Em C D G C G D Em C G D D C G G C G D G G',
  },
  home: {
    key: 'Bm', bar: 6, unit: 0.46,
    notes: `F2 B2 c2 | d4 c2 | B2 A2 F2 | E4 F2 | A2 B2 A2 | F4 E2 | D2 E2 F2 | E6 |
      F2 B2 c2 | d4 e2 | f2 e2 d2 | A4 F2 | G2 B2 A2 | F2 E2 D2 | D6 | D4 z2 |
      f4 e2 | d2 e2 f2 | a4 f2 | e6 | d4 B2 | A2 B2 d2 | F2 A2 F2 | E6 |
      f4 e2 | d2 c2 B2 | A2 B2 d2 | F4 A2 | G2 B2 A2 | F2 E2 D2 | D6 | D4 z2`,
    chords: 'Bm Bm D A D D G A Bm Bm D D G D D D D G D A G D D A D G D D G A D D',
  },
};
