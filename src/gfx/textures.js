// All textures are painted here in code: tiling noise, brush strokes, leaves, blossoms.
import * as THREE from 'three';
import { makeRng, clamp, TAU } from '../core.js';

/** 256px tiling fbm noise, four independent channels, contrast-normalised. */
export function makeNoiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const rng = makeRng(77);
  for (let c = 0; c < 4; c++) {
    const acc = new Float32Array(size * size);
    let amp = 1;
    for (let cells = c === 3 ? 32 : 4 + c; cells <= 128; cells *= 2) {
      const g = new Float32Array(cells * cells).map(() => rng());
      for (let y = 0; y < size; y++) {
        const fy = (y / size) * cells, y0 = Math.floor(fy), ty = fy - y0, v = ty * ty * (3 - 2 * ty);
        const y1 = (y0 + 1) % cells;
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * cells, x0 = Math.floor(fx), tx = fx - x0, u = tx * tx * (3 - 2 * tx);
          const x1 = (x0 + 1) % cells;
          const a = g[y0 * cells + x0], b = g[y0 * cells + x1], d = g[y1 * cells + x0], e = g[y1 * cells + x1];
          acc[y * size + x] += amp * (a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v);
        }
      }
      amp *= 0.5;
    }
    let mn = Infinity, mx = -Infinity;
    for (const v of acc) { if (v < mn) mn = v; if (v > mx) mx = v; }
    for (let i = 0; i < acc.length; i++) data[i * 4 + c] = ((acc[i] - mn) / (mx - mn)) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, repeat = false, srgb = false) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Tiling greyscale brush strokes; gives the ground its painted feel. */
export function makeBrushTexture(size = 512) {
  const [c, g] = canvas(size);
  const rng = makeRng(5);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);
  g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const x = rng() * size, y = rng() * size;
    const big = 1 - i / 2600;
    const w = 3 + 16 * big * rng(), len = 10 + 46 * big * rng();
    const a = -0.5 + rng.range(-0.55, 0.55);
    const v = Math.floor(rng.range(70, 190));
    g.strokeStyle = `rgba(${v},${v},${v},${0.10 + rng() * 0.2})`;
    g.lineWidth = w;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len, bend = rng.range(-8, 8);
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const px = x + ox, py = y + oy;
      if (px < -90 || px > size + 90 || py < -90 || py > size + 90) continue;
      g.beginPath();
      g.moveTo(px - dx / 2, py - dy / 2);
      g.quadraticCurveTo(px + bend, py + bend, px + dx / 2, py + dy / 2);
      g.stroke();
    }
  }
  return toTexture(c, true);
}

function leaf(g, x, y, len, wid, a, fill) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(0, -len / 2);
  g.quadraticCurveTo(wid, 0, 0, len / 2);
  g.quadraticCurveTo(-wid, 0, 0, -len / 2);
  g.fill();
  g.restore();
}

/**
 * A clump of foliage for one card. RGB is brightness (tinted per tree), alpha is the cut-out.
 * kinds: leaf, needle, twig, gorse, heather, hedge. `look` is what the season makes of it.
 */
export function makeFoliageTexture(kind, look, size = 256) {
  const [c, g] = canvas(size);
  const rng = makeRng({ leaf: 11, needle: 12, gorse: 13, heather: 14, twig: 15, hedge: 16 }[kind]);
  const R = size / 2;
  const grey = (v) => { const k = Math.floor(clamp(v, 0, 255)); return `rgb(${k},${k},${k})`; };
  if (kind === 'leaf') {
    for (let i = 0; i < 150; i++) {
      const t = i / 150, a = rng() * TAU, r = R * 0.76 * Math.sqrt(rng()) * (1.05 - 0.35 * t);
      leaf(g, R + Math.cos(a) * r, R + Math.sin(a) * r, rng.range(28, 46), rng.range(9, 16),
        a + Math.PI / 2 + rng.range(-0.9, 0.9), grey(130 + 100 * t + rng.range(-22, 22)));
    }
  } else if (kind === 'needle') {
    for (let i = 0; i < 230; i++) {
      const t = i / 230, y = rng.range(-1, 1), w = 1 - Math.abs(y) * 0.6;
      const x = rng.range(-1, 1) * w;
      leaf(g, R + x * R * 0.8, R + y * R * 0.5 + Math.abs(x) * 26, rng.range(26, 44), 4.5,
        x * 1.0 + rng.range(-0.35, 0.35), grey(120 + 100 * t + rng.range(-20, 20)));
    }
  } else if (kind === 'twig') {
    // bare winter branches, forking outwards
    g.lineCap = 'round';
    const fork = (x, y, a, l, w) => {
      const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l;
      g.strokeStyle = grey(rng.range(120, 215)); g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + X) / 2 + rng.range(-6, 6), (y + Y) / 2 + rng.range(-6, 6), X, Y); g.stroke();
      if (w > 1.9) for (let k = 0; k < 3; k++) { const t = rng.range(0.35, 1); fork(x + (X - x) * t, y + (Y - y) * t, a + rng.range(-0.95, 0.95), l * rng.range(0.55, 0.85), w * 0.66); }
    };
    for (let i = 0; i < 5; i++) fork(R + rng.range(-14, 14), R + rng.range(-14, 14), (i / 5) * TAU + rng.range(-0.4, 0.4), R * 0.42, 6.5);
  } else if (kind === 'hedge') {
    const tone = { spring: ['#4f8228', '#6a9c34', '#3a6a22', '#86ae44'], fuchsia: ['#3f6c28', '#558234', '#2f5a22', '#4a7630'], autumn: ['#8a5a24', '#a8742c', '#6c6424', '#c08a34'], winter: ['#5a4838', '#6c5644', '#4a3a30', '#7a6450'] }[look] || ['#3f7024', '#58882c', '#2f5a1e', '#6f9a38'];
    for (let i = 0; i < 170; i++) {
      const a = rng() * TAU, r = R * 0.78 * Math.sqrt(rng());
      leaf(g, R + Math.cos(a) * r, R + Math.sin(a) * r, look === 'winter' ? rng.range(26, 44) : rng.range(18, 30), look === 'winter' ? 2.2 : rng.range(6, 11), rng() * TAU, rng.pick(tone));
    }
    const drops = { fuchsia: ['#d8243c', '#b41c4c', '#e84860'], autumn: ['#c8281c', '#a81c1c'], winter: ['#c02a20'], spring: ['#fbf6ee', '#ffffff'] }[look] || ['#f4eee4'];
    for (let i = 0; i < (look === 'fuchsia' ? 34 : 38); i++) { const a = rng() * TAU, r = R * 0.74 * Math.sqrt(rng()); g.fillStyle = rng.pick(drops); g.beginPath(); g.ellipse(R + Math.cos(a) * r, R + Math.sin(a) * r, 3.6, look === 'fuchsia' ? 7.5 : 3.8, 0, 0, TAU); g.fill(); }
  } else {
    // upright sprigs: dark green below, blossom packed along the upper part
    const gorse = kind === 'gorse', blossom = gorse ? ['#f2ae14', '#ffc62a', '#d98f0a', '#ffd84e'] : {
      green: ['#5c6c34', '#6e7a3e', '#4c5c2c', '#80864a'], bud: ['#7c6a5c', '#a07a90', '#6a6a3c', '#b48cac'], faded: ['#9a6a5c', '#b08470', '#7c5248', '#c09a80'], brown: ['#7a5444', '#8c6450', '#64443a', '#9c7860'],
    }[look] || ['#a45fa6', '#c387c2', '#8d4d93', '#d7a3d2'];
    const share = gorse ? look ?? 1 : 1;
    const green = gorse ? ['#2c4a1c', '#3a5c24', '#223c16'] : ['#46552c', '#57523a', '#3a4a28'];
    const sprigs = gorse ? 34 : 40;
    for (let i = 0; i < sprigs; i++) {
      const t = i / sprigs, lean = rng.range(-1, 1), base = R + lean * R * 0.35, foot = R * (1.62 + 0.25 * t), len = R * rng.range(0.75, 1.3) * (1 - Math.abs(lean) * 0.3);
      const at = (k) => [base + lean * R * 0.55 * k, size - foot + len * k]; // rows run bottom to top in the texture
      for (let k = 0; k < 1; k += 0.09) { const [x, y] = at(k); leaf(g, x, y, rng.range(16, 28), 4, rng.range(-1.1, 1.1), rng.pick(green)); }
      const from = rng.range(0.42, 0.72);
      for (let k = from; k < 1; k += gorse ? 0.055 : 0.045) {
        const [x, y] = at(k), w = (1.15 - k) * (gorse ? 11 : 9);
        for (const o of [-1, 1]) {
          if (share < 1 && rng() > share) continue;
          g.fillStyle = rng.pick(blossom);
          g.beginPath();
          g.ellipse(x + o * w * rng.range(0.3, 1), y + rng.range(-3, 3), gorse ? rng.range(4, 7) : rng.range(3, 5), gorse ? rng.range(4, 8) : rng.range(4, 7), o * 0.7, 0, TAU);
          g.fill();
        }
      }
    }
  }
  // bleed colour into transparent pixels so mipmaps do not get dark rims
  const img = g.getImageData(0, 0, size, size), d = img.data;
  let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) { d[i] = r / n; d[i + 1] = gg / n; d[i + 2] = b / n; }
  }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), size, size, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Tiling sea foam. r: the white lace between bubbles, torn open here and there, g: soft patches. */
export function makeFoamTexture(size = 256) {
  const rng = makeRng(41), data = new Uint8Array(size * size * 4);
  const web = (cells) => { // cell walls: where the two nearest seeds are equally far away
    const s = Float32Array.from({ length: cells * cells * 2 }, () => rng()), out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const wx = Math.sin((y / size) * TAU * 3) * 0.16 + Math.sin(((x + 2 * y) / size) * TAU * 2) * 0.12, wy = Math.sin((x / size) * TAU * 4 + 1) * 0.16;
      const u = (x / size) * cells + wx, v = (y / size) * cells + wy, i = Math.floor(u), j = Math.floor(v);
      let a = 9, b = 9;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        const k = (((j + q + cells) % cells) * cells + ((i + p + cells) % cells)) * 2, d = Math.hypot(i + p + s[k] - u, j + q + s[k + 1] - v);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      out[y * size + x] = b - a;
    }
    return out;
  };
  const soft = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, () => rng());
    return (x, y) => { const u = (x / size) * cells, v = (y / size) * cells, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), G = (p, q) => g[((j + q) % cells) * cells + ((i + p) % cells)]; return (G(0, 0) * (1 - s) + G(1, 0) * s) * (1 - t) + (G(0, 1) * (1 - s) + G(1, 1) * s) * t; };
  };
  const A = web(7), B = web(17), P = soft(4), Q = soft(9), R = soft(23);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = y * size + x, patch = P(x, y) * 0.5 + Q(x, y) * 0.32 + R(x, y) * 0.18, wide = 0.10 + 0.34 * clamp((patch - 0.35) * 2.6);
    const lace = Math.max(1 - A[k] / wide, (1 - B[k] / (wide * 1.1)) * 0.75) * clamp((patch - 0.22) * 3.4);
    data[k * 4] = 255 * clamp(lace); data[k * 4 + 1] = 255 * clamp((patch - 0.2) / 0.6); data[k * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Soft round sprite for smoke, spray, dust. */
export function makePuffTexture(size = 64) {
  const [c, g] = canvas(size);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return toTexture(c);
}
