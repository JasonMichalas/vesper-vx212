// Multi-layer texture painter working in metres. Draws to colour, height and
// roughness/metal canvases with one call, then bakes height → normal map on the GPU.
import * as THREE from 'three';
import { rng, fbm } from '../core/util.js';

export class Painter {
  // rect: {x0,x1,y0,y1} in metres mapped to canvas (x right, y down)
  constructor(w, h, rect, { base = '#e6e4de', rough = 0.4, metal = 0 } = {}) {
    this.w = w; this.h = h; this.rect = rect;
    this.sx = w / (rect.x1 - rect.x0); this.sy = h / (rect.y1 - rect.y0);
    const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    this.cC = mk(); this.cH = mk(); this.cR = mk();
    this.C = this.cC.getContext('2d'); this.H = this.cH.getContext('2d'); this.R = this.cR.getContext('2d');
    this.all = [this.C, this.H, this.R];
    this.C.fillStyle = base; this.C.fillRect(0, 0, w, h);
    this.H.fillStyle = '#808080'; this.H.fillRect(0, 0, w, h);
    this.R.fillStyle = Painter.rm(rough, metal); this.R.fillRect(0, 0, w, h);
    for (const c of this.all) { c.setTransform(this.sx, 0, 0, this.sy, -rect.x0 * this.sx, -rect.y0 * this.sy); c.lineJoin = 'round'; c.lineCap = 'round'; }
    this.px = 1 / this.sx; // metres per pixel (x)
  }
  static rm(rough, metal = 0) { return `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`; }
  static gray(v) { const g = Math.round(v * 255); return `rgb(${g},${g},${g})`; }

  path(ctx, pts, close = true) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close) ctx.closePath();
  }
  // fill polygon on any of the layers
  fill(pts, { color, alpha = 1, rough, metal = 0, height, heightAlpha = 1, roughAlpha = 1, op } = {}) {
    if (color) { const c = this.C; c.save(); if (op) c.globalCompositeOperation = op; c.globalAlpha = alpha; c.fillStyle = color; this.path(c, pts); c.fill(); c.restore(); }
    if (rough !== undefined) { const c = this.R; c.save(); c.globalAlpha = roughAlpha; c.fillStyle = Painter.rm(rough, metal); this.path(c, pts); c.fill(); c.restore(); }
    if (height !== undefined) { const c = this.H; c.save(); c.globalAlpha = heightAlpha; c.fillStyle = Painter.gray(height); this.path(c, pts); c.fill(); c.restore(); }
  }
  stroke(pts, { color, alpha = 1, width = 0.006, rough, metal = 0, height, heightWidth, close = false, roughAlpha = 1, heightAlpha = 1, dash } = {}) {
    if (color) { const c = this.C; c.save(); c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = width; if (dash) c.setLineDash(dash); this.path(c, pts, close); c.stroke(); c.restore(); }
    if (rough !== undefined) { const c = this.R; c.save(); c.globalAlpha = roughAlpha; c.strokeStyle = Painter.rm(rough, metal); c.lineWidth = width; this.path(c, pts, close); c.stroke(); c.restore(); }
    if (height !== undefined) { const c = this.H; c.save(); c.globalAlpha = heightAlpha; c.strokeStyle = Painter.gray(height); c.lineWidth = heightWidth || width; this.path(c, pts, close); c.stroke(); c.restore(); }
  }
  // a recessed panel line with a soft grime halo
  seam(pts, { close = false, width = 0.007, depth = 0.12, grime = 0.3, color = '#2a2b2d' } = {}) {
    this.stroke(pts, { color: '#3a3832', alpha: grime * 0.22, width: width * 7, close });
    this.stroke(pts, { color: '#3a3832', alpha: grime * 0.35, width: width * 3, close });
    this.stroke(pts, { color, alpha: 0.82, width, close, rough: 0.75, roughAlpha: 0.8 });
    this.stroke(pts, { height: 0.5 - depth * 0.6, width: width * 2.6, close, heightAlpha: 0.55 });
    this.stroke(pts, { height: 0.5 - depth * 1.6, width: width * 1.15, close });
  }
  // rows of fasteners along a polyline, inset to the left by `inset`
  rivets(pts, { spacing = 0.05, r = 0.004, inset = 0, close = false, color = '#55565a', alpha = 0.55, raised = false } = {}) {
    const P = close ? [...pts, pts[0]] : pts;
    const dots = [];
    let carry = spacing * 0.5;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, ay] = P[i], [bx, by] = P[i + 1];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      const nx = -dy / len, ny = dx / len;
      let d = carry;
      while (d < len) { dots.push([ax + dx * d / len + nx * inset, ay + dy * d / len + ny * inset]); d += spacing; }
      carry = d - len;
    }
    const draw = (ctx, style, rad, a) => { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = style; ctx.beginPath(); for (const [x, y] of dots) { ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, 6.2832); } ctx.fill(); ctx.restore(); };
    draw(this.C, color, r, alpha);
    draw(this.H, Painter.gray(raised ? 0.62 : 0.4), r * 1.25, 0.9);
    draw(this.H, Painter.gray(raised ? 0.7 : 0.47), r * 0.55, 1);
    draw(this.R, Painter.rm(0.55, 0.5), r, 0.7);
  }
  // text, optionally stencil-cut and worn. (x,y) = centre, size = cap height in metres.
  text(str, x, y, size, { rot = 0, color = '#1d1e20', font = 'bold 100px "Arial Narrow", "Bahnschrift Condensed", Arial, sans-serif', stencil = true, alpha = 0.92, mirror = false, spacing = 0.06, wear = 0.25, seed = 1, stretch = 1 } = {}) {
    const tmp = document.createElement('canvas'), t = tmp.getContext('2d');
    t.font = font;
    const pxH = 100, adv = [...str].map(ch => t.measureText(ch).width + pxH * spacing), wpx = adv.reduce((a, b) => a + b, 0);
    tmp.width = Math.ceil(wpx + 20); tmp.height = 140;
    t.font = font; t.fillStyle = color; t.textBaseline = 'alphabetic';
    let cx = 10;
    [...str].forEach((ch, i) => { t.fillText(ch, cx, 112); cx += adv[i]; });
    t.globalCompositeOperation = 'destination-out';
    if (stencil) {
      cx = 10;
      [...str].forEach((ch, i) => { if (ch !== ' ' && ch !== '-' && ch !== '.' && ch !== '1' && ch !== 'I') { const m = cx + (adv[i] - pxH * spacing) / 2; t.fillRect(m - 1.8, 30, 3.6, 100); } cx += adv[i]; });
    }
    if (wear > 0) {
      const rnd = rng(seed * 7919 + str.length);
      t.globalAlpha = 1;
      const kk = size / 72, n = Math.min(6000, wear * 0.9 * (tmp.width * kk) * (100 * kk) / (0.012 * 0.012) * 0.06);
      for (let i = 0; i < n; i++) {
        const a = rnd() * tmp.width, b = 30 + rnd() * 90, r = (0.001 + rnd() * rnd() * 0.0045) / kk;
        t.beginPath(); t.ellipse(a, b, r * (1 + rnd() * 3), r, rnd() * 0.5, 0, 6.2832); t.fill();
      }
    }
    const k = size / 72; // cap height ≈ 72px of the 100px font
    const c = this.C; c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(rot); c.scale(k * stretch * (mirror ? -1 : 1), k);
    c.imageSmoothingQuality = 'high';
    c.drawImage(tmp, -tmp.width / 2, -76);
    c.restore();
    return wpx * k * stretch;
  }
  // tile a small noise canvas over a layer with a blend mode
  noise(layer, { scale = 1, alpha = 0.2, op = 'multiply', seed = 1, lo = 0.6, hi = 1, oct = 5, tint = [255, 255, 255], size = 256, stretch = [1, 1] } = {}) {
    const n = document.createElement('canvas'); n.width = n.height = size;
    const nx = n.getContext('2d'), img = nx.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      // tileable fbm
      const u = x / size, v = y / size, P = 6;
      const a = fbm(u * P, v * P, oct, seed), b = fbm((u - 1) * P, v * P, oct, seed), c2 = fbm(u * P, (v - 1) * P, oct, seed), d = fbm((u - 1) * P, (v - 1) * P, oct, seed);
      let f = a * (1 - u) * (1 - v) + b * u * (1 - v) + c2 * (1 - u) * v + d * u * v;
      f = Math.min(1, Math.max(0, (f - 0.5) * 2.2 + 0.5));
      const g = lo + (hi - lo) * f, i = (y * size + x) * 4;
      img.data[i] = tint[0] * g; img.data[i + 1] = tint[1] * g; img.data[i + 2] = tint[2] * g; img.data[i + 3] = 255;
    }
    nx.putImageData(img, 0, 0);
    const ctx = layer;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = op;
    ctx.scale(scale * stretch[0], scale * stretch[1]);
    ctx.fillStyle = ctx.createPattern(n, 'repeat');
    ctx.fillRect(0, 0, this.w / (scale * stretch[0]), this.h / (scale * stretch[1]));
    ctx.restore();
  }
  // finish: returns { map, normalMap, ormMap }
  bake(renderer, { normalStrength = 2.2, aniso = 16, alpha = false } = {}) {
    const mkTex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
    const map = mkTex(this.cC, true), orm = mkTex(this.cR, false), hT = mkTex(this.cH, false);
    hT.generateMipmaps = false; hT.minFilter = THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: aniso });
    const mat = new THREE.ShaderMaterial({
      uniforms: { h: { value: hT }, px: { value: new THREE.Vector2(1 / this.w, 1 / this.h) }, k: { value: normalStrength } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D h; uniform vec2 px; uniform float k; varying vec2 vUv;
        float H(vec2 o){ return texture2D(h, vUv + o*px).r; }
        void main(){
          float dx = (H(vec2(1,-1)) + 2.0*H(vec2(1,0)) + H(vec2(1,1))) - (H(vec2(-1,-1)) + 2.0*H(vec2(-1,0)) + H(vec2(-1,1)));
          float dy = (H(vec2(-1,1)) + 2.0*H(vec2(0,1)) + H(vec2(1,1))) - (H(vec2(-1,-1)) + 2.0*H(vec2(0,-1)) + H(vec2(1,-1)));
          vec3 n = normalize(vec3(-dx*k, -dy*k, 1.0));
          gl_FragColor = vec4(n*0.5+0.5, 1.0); }`,
      depthTest: false, depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), sc = new THREE.Scene(); sc.add(quad);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt); renderer.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(prev);
    hT.dispose(); mat.dispose();
    rt.texture.flipY = false;
    return { map, normalMap: rt.texture, ormMap: orm };
  }
}
