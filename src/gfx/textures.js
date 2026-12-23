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
 * kinds: leaf, needle, gorse, heather
 */
export function makeFoliageTexture(kind, size = 256) {
  const [c, g] = canvas(size);
  const rng = makeRng({ leaf: 11, needle: 12, gorse: 13, heather: 14 }[kind]);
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
  } else {
    const blossom = kind === 'gorse' ? ['#ffd21f', '#ffc400', '#ffe45c'] : ['#b873ae', '#d096c4', '#a4609c'];
    const green = kind === 'gorse' ? ['#2f4a1e', '#3d5c25', '#274018'] : ['#4c5432', '#5c5238', '#42502e'];
    for (let i = 0; i < 210; i++) {
      const a = rng() * TAU, r = R * 0.74 * Math.sqrt(rng());
      leaf(g, R + Math.cos(a) * r, R + Math.sin(a) * r, rng.range(26, 46), 5, a + Math.PI / 2 + rng.range(-0.5, 0.5), rng.pick(green));
    }
    for (let i = 0; i < 170; i++) {
      const a = rng() * TAU, r = R * 0.84 * Math.sqrt(rng());
      const x = R + Math.cos(a) * r, y = R + Math.sin(a) * r;
      g.fillStyle = rng.pick(blossom);
      g.beginPath();
      g.ellipse(x, y, rng.range(4, 8), rng.range(6, 12), a + Math.PI / 2, 0, TAU);
      g.fill();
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
