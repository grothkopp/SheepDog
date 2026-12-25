// The way onto the display. The world is drawn with smoothed edges into a picture of its own,
// often smaller than the display, and one cheap pass brings it up to full size: a bicubic
// enlargement that also sharpens where there is room for it, so fewer pixels look like more.
import * as THREE from 'three';

/** A smoothed picture that already carries the grading, exactly as the canvas itself would. */
function picture(w, h, samples) {
  const t = new THREE.WebGLRenderTarget(w, h, { samples, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  t.texture.colorSpace = THREE.SRGBColorSpace;
  t.texture.internalFormat = 'RGBA8'; // finished colours are stored as they are
  t.isXRRenderTarget = true;          // three.js grades only pictures meant for a display
  return t;
}

export class Screen {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera();
    this.u = { tPic: { value: null }, uPx: { value: new THREE.Vector2() }, uCrisp: { value: 0.3 } };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tPic; uniform vec2 uPx; uniform float uCrisp; varying vec2 vUv;
        vec3 at(vec2 q){ return textureLod(tPic, q*uPx, 0.0).rgb; }
        void main(){
          vec2 q = vUv/uPx, c = floor(q - 0.5) + 0.5, f = q - c;
          // Catmull-Rom in five reads, the corners hardly matter
          vec2 w0 = f*(-0.5 + f*(1.0 - 0.5*f)), w1 = 1.0 + f*f*(-2.5 + 1.5*f), w2 = f*(0.5 + f*(2.0 - 1.5*f)), w3 = f*f*(-0.5 + 0.5*f);
          vec2 w = w1 + w2, m = c + w2/w, a = c - 1.0, b = c + 2.0;
          vec3 up = at(vec2(m.x, a.y)), left = at(vec2(a.x, m.y)), mid = at(m), right = at(vec2(b.x, m.y)), down = at(vec2(m.x, b.y));
          float k0 = w.x*w0.y, k1 = w0.x*w.y, k2 = w.x*w.y, k3 = w3.x*w.y, k4 = w.x*w3.y;
          vec3 col = (up*k0 + left*k1 + mid*k2 + right*k3 + down*k4)/(k0 + k1 + k2 + k3 + k4);
          // sharpen by what the surroundings allow: no halos on bright mist or black sheepdogs
          vec3 n = at(q - vec2(0.0, 1.0)), s = at(q + vec2(0.0, 1.0)), e = at(q + vec2(1.0, 0.0)), o = at(q - vec2(1.0, 0.0));
          vec3 lo = min(mid, min(min(n, s), min(e, o))), hi = max(mid, max(max(n, s), max(e, o)));
          vec3 room = sqrt(clamp(min(lo, 1.0 - hi)/max(hi, 0.004), 0.0, 1.0));
          col += (col - (n + s + e + o)*0.25)*room*uCrisp;
          gl_FragColor = vec4(clamp(col, lo - 0.05*room, hi + 0.05*room), 1.0);
        }`,
    }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** w, h: size on the page; out: device pixels per point of the canvas; draw: of the picture. */
  setSize(w, h, out, draw, samples) {
    this.renderer.setPixelRatio(out);
    this.renderer.setSize(w, h, false);
    const W = Math.round(w * draw), H = Math.round(h * draw);
    if (this.pic && this.pic.samples === samples) this.pic.setSize(W, H);
    else { this.pic?.dispose(); this.pic = picture(W, H, samples); }
    this.u.tPic.value = this.pic.texture;
    this.u.uPx.value.set(1 / W, 1 / H);
    this.u.uCrisp.value = draw < out * 0.97 ? 1.1 : 0.45;
  }

  render(scene, cam) {
    const r = this.renderer;
    r.setRenderTarget(this.pic);
    r.render(scene, cam);
    r.setRenderTarget(null);
    const auto = r.shadowMap.needsUpdate; // the pass below must not use up a wish for fresh shadows
    r.render(this.scene, this.cam);
    r.shadowMap.needsUpdate = auto;
  }

  /** A photograph of any size, as a canvas. */
  photo(scene, cam, W, H) {
    const r = this.renderer, t = picture(W, H, 4), px = new Uint8Array(W * H * 4), c = document.createElement('canvas');
    r.setRenderTarget(t);
    r.render(scene, cam);
    r.readRenderTargetPixels(t, 0, 0, W, H, px);
    r.setRenderTarget(null);
    t.dispose();
    c.width = W; c.height = H;
    const g = c.getContext('2d'), img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    g.putImageData(img, 0, 0);
    return c;
  }

  get size() { const c = this.renderer.domElement; return { w: this.pic.width, h: this.pic.height, W: c.width, H: c.height }; }
}
