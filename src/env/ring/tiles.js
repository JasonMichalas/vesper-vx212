// Engraved gilded tiles for the golden ring, painted on canvas in three layers
// (colour, height, rough/metal) and baked in float: smooth bevels, cavity
// occlusion, patina in the recesses and a physical-slope normal map.
import * as THREE from 'three';
import { rng, fbm, TAU } from '../../core/util.js';

export const GOLD = '#ffcc78', GOLD_PALE = '#ffe2a8', GOLD_DEEP = '#f2b05a', ROSE = '#f7a070', BRONZE = '#6a4420', PATINA = '#3a2a1a';
export const LAPIS = '#07185e', OXBLOOD = '#6a0a12', TEAL = '#06494e', IVORY = '#efe2c4';
const rm = (rough, metal = 1) => `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
const gray = v => { const g = Math.round(Math.min(1, Math.max(0, v)) * 255); return `rgb(${g},${g},${g})`; };

export class Tile {
  // px: canvas width in pixels; w,h: extent in tile units (x right, y down)
  constructor(px, { w = 1, h = 1, base = GOLD, rough = 0.3, metal = 1 } = {}) {
    this.px = px; this.py = Math.round(px * h / w); this.w = w; this.h = h;
    const mk = () => { const c = document.createElement('canvas'); c.width = this.px; c.height = this.py; return c; };
    this.cC = mk(); this.cH = mk(); this.cR = mk();
    this.C = this.cC.getContext('2d'); this.H = this.cH.getContext('2d', { willReadFrequently: true }); this.R = this.cR.getContext('2d');
    this.C.fillStyle = base; this.C.fillRect(0, 0, this.px, this.py);
    this.H.fillStyle = gray(0.5); this.H.fillRect(0, 0, this.px, this.py);
    this.R.fillStyle = rm(rough, metal); this.R.fillRect(0, 0, this.px, this.py);
    const s = px / w;
    for (const c of [this.C, this.H, this.R]) { c.setTransform(s, 0, 0, s, 0, 0); c.lineJoin = 'round'; c.lineCap = 'round'; }
  }
  _do(build, o, width) {
    const run = (ctx, style, alpha, wd) => {
      ctx.save(); ctx.globalAlpha = alpha; if (o.op) ctx.globalCompositeOperation = o.op;
      if (o.clip) { ctx.beginPath(); o.clip(ctx); ctx.clip(); }
      ctx.beginPath(); build(ctx);
      if (width) { ctx.strokeStyle = style; ctx.lineWidth = wd; if (o.cap) ctx.lineCap = o.cap; ctx.stroke(); } else { ctx.fillStyle = style; ctx.fill(o.rule || 'nonzero'); }
      ctx.restore();
    };
    if (o.color) run(this.C, o.color, o.alpha ?? 1, width);
    if (o.h !== undefined) run(this.H, gray(o.h), o.hAlpha ?? 1, width ? (o.hWidth || width) : 0);
    if (o.rough !== undefined) run(this.R, rm(o.rough, o.metal ?? 1), o.rAlpha ?? 1, width);
  }
  fill(build, o) { this._do(build, o, 0); return this; }
  stroke(build, width, o) { this._do(build, o, width); return this; }
  // raised moulding: dark groove either side, polished crown
  mould(build, width, { h = 0.7, color = GOLD_PALE, groove = 1.9, clip } = {}) {
    this.stroke(build, width * groove, { color: PATINA, alpha: 0.75, h: 0.36, rough: 0.62, metal: 0.8, clip });
    this.stroke(build, width, { color, h, rough: 0.2, clip });
    this.stroke(build, width * 0.38, { h: h + 0.07, clip });
  }
  engrave(build, width, { depth = 0.14, alpha = 0.7, clip } = {}) {
    this.stroke(build, width, { color: BRONZE, alpha, h: 0.5 - depth, hAlpha: 0.9, rough: 0.55, rAlpha: 0.8, clip });
  }
  // cloisonne enamel cell with a raised gold wire
  inlay(build, color, { wire = 0.006, rough = 0.2, h = 0.45, clip } = {}) {
    this.fill(build, { color, h, rough, metal: 0, clip });
    if (wire) this.mould(build, wire, { h: 0.68, groove: 1.4, clip });
  }
  dome(x, y, r, { h0 = 0.5, h1 = 0.85, color, rough, metal = 1 } = {}) {
    const g = this.H.createRadialGradient(x, y, 0, x, y, r);
    for (let i = 0; i <= 8; i++) { const t = i / 8; g.addColorStop(t, gray(h0 + (h1 - h0) * Math.sqrt(1 - t * t))); }
    this.H.save(); this.H.fillStyle = g; this.H.beginPath(); this.H.arc(x, y, r, 0, TAU); this.H.fill(); this.H.restore();
    if (color) this.fill(circ(x, y, r), { color });
    if (rough !== undefined) this.fill(circ(x, y, r), { rough, metal });
  }
  bead(x, y, r) {
    this.fill(circ(x, y, r * 1.35), { color: PATINA, alpha: 0.7, h: 0.38, rough: 0.6, metal: 0.8 });
    this.dome(x, y, r, { h0: 0.5, h1: 0.86, color: GOLD_PALE, rough: 0.16 });
  }
  // relief: metres of height for the full 0..1 grey range; size: metres covered by the tile width
  bake({ relief = 0.3, size = 10, soften = 1, aoR = 9, aoK = 5, cavity = [0.5, 0.26, 0.12], cavK = 0.9, aniso = 16, wear = 0.5, grime = 1 } = {}) {
    const W = this.px, Hh = this.py, N = W * Hh;
    const hd = this.H.getImageData(0, 0, W, Hh).data, h = new Float32Array(N);
    for (let i = 0; i < N; i++) h[i] = hd[i * 4] / 255;
    const hs = blur(h, W, Hh, soften, 2), wide = blur(hs, W, Hh, aoR, 2);
    const ci = this.C.getImageData(0, 0, W, Hh), ri = this.R.getImageData(0, 0, W, Hh), cd = ci.data, rd = ri.data;
    const nrm = new Uint8Array(N * 4), k = relief / (2 * size / W);
    for (let y = 0; y < Hh; y++) {
      const ym = ((y + Hh - 1) % Hh) * W, yp = ((y + 1) % Hh) * W, y0 = y * W;
      for (let x = 0; x < W; x++) {
        const i = y0 + x, xm = (x + W - 1) % W, xp = (x + 1) % W, j = i * 4;
        const dx = (hs[y0 + xp] - hs[y0 + xm]) * k, dy = (hs[yp + x] - hs[ym + x]) * k, il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        nrm[j] = (-dx * il * 0.5 + 0.5) * 255; nrm[j + 1] = (-dy * il * 0.5 + 0.5) * 255; nrm[j + 2] = (il * 0.5 + 0.5) * 255; nrm[j + 3] = 255;
        const d = (wide[i] - hs[i]) * aoK, cav = d > 0 ? Math.min(1, d) : 0, ridge = d < 0 ? Math.min(1, -d) : 0;
        const slope = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 0.5);
        rd[j] = 255 * (1 - 0.8 * cav) * (1 - 0.25 * slope);
        const met = rd[j + 2] / 255, g = cav * cavK * grime * (0.35 + 0.65 * met);
        cd[j] *= 1 - g * (1 - cavity[0]); cd[j + 1] *= 1 - g * (1 - cavity[1]); cd[j + 2] *= 1 - g * (1 - cavity[2]);
        rd[j + 1] = Math.min(255, Math.max(10, rd[j + 1] + cav * 90 * grime * met - ridge * 70 * wear * met));
      }
    }
    this.C.putImageData(ci, 0, 0); this.R.putImageData(ri, 0, 0);
    const tex = (src, srgb) => { const t = src instanceof Uint8Array ? new THREE.DataTexture(src, W, Hh, THREE.RGBAFormat) : new THREE.CanvasTexture(src); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    return { map: tex(this.cC, true), normalMap: tex(nrm, false), ormMap: tex(this.cR, false) };
  }
}
// separable wrap-around box blur, `it` iterations
function blur(src, W, H, r, it = 2) {
  r = Math.max(0, Math.round(r)); if (!r) return src.slice();
  let a = src.slice(), b = new Float32Array(src.length);
  const inv = 1 / (2 * r + 1);
  for (let n = 0; n < it; n++) {
    for (let y = 0; y < H; y++) { const o = y * W; let s = 0; for (let x = -r; x <= r; x++) s += a[o + ((x + W) % W)]; for (let x = 0; x < W; x++) { b[o + x] = s * inv; s += a[o + ((x + r + 1) % W)] - a[o + ((x - r + W) % W)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[((y + H) % H) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = s * inv; s += b[((y + r + 1) % H) * W + x] - b[((y - r + H) % H) * W + x]; } }
  }
  return a;
}

// ---- path builders ----
export const circ = (x, y, r) => c => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); };
export const arc = (x, y, r, a0, a1) => c => { c.moveTo(x + r * Math.cos(a0), y + r * Math.sin(a0)); c.arc(x, y, r, a0, a1); };
export const annulus = (x, y, r0, r1) => c => { c.moveTo(x + r1, y); c.arc(x, y, r1, 0, TAU); c.moveTo(x + r0, y); c.arc(x, y, r0, 0, TAU, true); };
export const rr = (x, y, w, h, r = 0) => c => { c.roundRect(x, y, w, h, r); };
export const poly = (pts, close = true) => c => { c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); if (close) c.closePath(); };
export const line = (x0, y0, x1, y1) => c => { c.moveTo(x0, y0); c.lineTo(x1, y1); };
export const leaf = (x, y, a, len, wid) => c => {
  const tx = x + Math.cos(a) * len, ty = y + Math.sin(a) * len, mx = x + Math.cos(a) * len * 0.45, my = y + Math.sin(a) * len * 0.45, px = -Math.sin(a) * wid, py = Math.cos(a) * wid;
  c.moveTo(x, y); c.quadraticCurveTo(mx + px, my + py, tx, ty); c.quadraticCurveTo(mx - px, my - py, x, y);
};
export const spiral = (x, y, a0, r0, r1, turns, dir = 1) => c => {
  const n = Math.ceil(28 * turns);
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + dir * t * turns * TAU, r = r0 + (r1 - r0) * t; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
};
export const wave = (x0, y0, x1, y1, amp, n, ph = 0, seg = 16) => c => {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, m = Math.ceil(n * seg);
  for (let i = 0; i <= m; i++) { const t = i / m, s = Math.sin(t * n * TAU + ph) * amp; const px = x0 + dx * t + nx * s, py = y0 + dy * t + ny * s; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
};
export const star = (x, y, r0, r1, n, a0 = 0) => c => { for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, r = i % 2 ? r1 : r0; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.closePath(); };
const all4 = fn => { for (let i = 0; i < 4; i++) fn(i * Math.PI / 2, i); };
const rot = (cx, cy, a, x, y) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)];

function frame(T, { beads = true } = {}) {
  T.stroke(rr(0.0, 0.0, 1, 1, 0), 0.05, { color: BRONZE, h: 0.4, rough: 0.55, metal: 0.9 });
  T.mould(rr(0.045, 0.045, 0.91, 0.91, 0.05), 0.014);
  T.stroke(rr(0.075, 0.075, 0.85, 0.85, 0.04), 0.026, { color: GOLD_DEEP, h: 0.46, rough: 0.42 });
  if (beads) {
    const n = 34, a = 0.075, b = 0.925;
    for (let i = 0; i < n; i++) { const t = a + (b - a) * (i + 0.5) / n; T.bead(t, a, 0.0075); T.bead(t, b, 0.0075); T.bead(a, t, 0.0075); T.bead(b, t, 0.0075); }
  }
  T.mould(rr(0.105, 0.105, 0.79, 0.79, 0.03), 0.009);
}

// A: sun rosette — recessed diapered field, enamelled medallion, corner fans and scrolls
export function panelA(px = 2048) {
  const T = new Tile(px, { rough: 0.3 });
  frame(T);
  const field = rr(0.115, 0.115, 0.77, 0.77, 0.026);
  T.fill(field, { color: GOLD_DEEP, h: 0.43, rough: 0.46 });
  for (let i = -20; i <= 40; i++) { const o = i * 0.05; T.engrave(line(o, 0, o + 1, 1), 0.0028, { clip: field, depth: 0.08 }); T.engrave(line(o, 1, o + 1, 0), 0.0028, { clip: field, depth: 0.08 }); }
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { const x = 0.025 + i * 0.05 + (j % 2) * 0.025, y = 0.025 + j * 0.025; if (x > 0.13 && x < 0.87 && y > 0.13 && y < 0.87) T.dome(x, y, 0.0042, { h0: 0.43, h1: 0.6, color: GOLD_PALE, rough: 0.2 }); }
  // corner fans
  all4((a) => {
    const [cx, cy] = rot(0.5, 0.5, a, 0.115, 0.115);
    for (let i = 0; i < 7; i++) { const a0 = a + i * (Math.PI / 2) / 7, a1 = a0 + (Math.PI / 2) / 7; T.fill(c => { c.moveTo(cx, cy); c.arc(cx, cy, 0.17, a0, a1); c.closePath(); }, { color: i % 2 ? GOLD : GOLD_PALE, h: i % 2 ? 0.52 : 0.6, rough: i % 2 ? 0.4 : 0.18, clip: field }); }
    T.mould(arc(cx, cy, 0.17, a, a + Math.PI / 2), 0.008, { clip: field });
    T.inlay(c => { c.moveTo(cx, cy); c.arc(cx, cy, 0.062, a, a + Math.PI / 2); c.closePath(); }, OXBLOOD, { clip: field, wire: 0.006 });
    // scroll pairs
    const [sx, sy] = rot(0.5, 0.5, a, 0.33, 0.2), [tx, ty] = rot(0.5, 0.5, a, 0.2, 0.33);
    T.mould(spiral(sx, sy, a + 2.4, 0.004, 0.05, 1.6, 1), 0.006, { h: 0.66 });
    T.mould(spiral(tx, ty, a - 0.8, 0.004, 0.05, 1.6, -1), 0.006, { h: 0.66 });
    T.bead(sx, sy, 0.008); T.bead(tx, ty, 0.008);
    // midline cartouche
    const [mx, my] = rot(0.5, 0.5, a, 0.5, 0.165);
    T.inlay(star(mx, my, 0.045, 0.02, 4, a), TEAL, { wire: 0.005 });
    T.bead(mx, my, 0.008);
    const [lx, ly] = rot(0.5, 0.5, a, 0.41, 0.165), [rx, ry] = rot(0.5, 0.5, a, 0.59, 0.165);
    T.mould(spiral(lx, ly, a, 0.003, 0.028, 1.3, 1), 0.0045, { h: 0.64 }); T.mould(spiral(rx, ry, a + Math.PI, 0.003, 0.028, 1.3, -1), 0.0045, { h: 0.64 });
  });
  // medallion
  T.fill(circ(0.5, 0.5, 0.315), { color: PATINA, h: 0.36, rough: 0.6, metal: 0.8 });
  T.fill(circ(0.5, 0.5, 0.3), { color: GOLD, h: 0.58, rough: 0.24 });
  T.inlay(annulus(0.5, 0.5, 0.245, 0.285), LAPIS, { wire: 0.006 });
  for (let i = 0; i < 32; i++) { const a = i * TAU / 32; T.fill(star(0.5 + Math.cos(a) * 0.265, 0.5 + Math.sin(a) * 0.265, 0.01, 0.004, 4, a), { color: GOLD_PALE, h: 0.66, rough: 0.2 }); }
  for (let i = 0; i < 48; i++) { const a = i * TAU / 48; T.bead(0.5 + Math.cos(a) * 0.228, 0.5 + Math.sin(a) * 0.228, 0.0062); }
  T.fill(circ(0.5, 0.5, 0.215), { color: GOLD_DEEP, h: 0.47, rough: 0.44 });
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16, x = 0.5 + Math.cos(a) * 0.085, y = 0.5 + Math.sin(a) * 0.085;
    if (i % 2) T.inlay(leaf(x, y, a, 0.125, 0.034), OXBLOOD, { wire: 0.0045 });
    else { T.fill(leaf(x, y, a, 0.128, 0.04), { color: GOLD_PALE, h: 0.68, rough: 0.18 }); T.engrave(line(x + Math.cos(a) * 0.015, y + Math.sin(a) * 0.015, x + Math.cos(a) * 0.105, y + Math.sin(a) * 0.105), 0.003); }
  }
  T.mould(circ(0.5, 0.5, 0.215), 0.007); T.mould(circ(0.5, 0.5, 0.088), 0.008);
  T.fill(circ(0.5, 0.5, 0.08), { color: GOLD, h: 0.56, rough: 0.3 });
  for (let i = 0; i < 24; i++) { const a = i * TAU / 24; T.engrave(line(0.5 + Math.cos(a) * 0.03, 0.5 + Math.sin(a) * 0.03, 0.5 + Math.cos(a) * 0.075, 0.5 + Math.sin(a) * 0.075), 0.003); }
  return T;
}

// B: star lattice — interlaced eight-point strapwork with enamel cells
export function panelB(px = 2048) {
  const T = new Tile(px, { rough: 0.32 });
  frame(T, { beads: false });
  // guilloche in the frame band
  all4((a) => {
    const p0 = rot(0.5, 0.5, a, 0.1, 0.075), p1 = rot(0.5, 0.5, a, 0.9, 0.075);
    T.mould(wave(p0[0], p0[1], p1[0], p1[1], 0.011, 16, 0), 0.0045, { h: 0.66, groove: 1.5 });
    T.mould(wave(p0[0], p0[1], p1[0], p1[1], 0.011, 16, Math.PI), 0.0045, { h: 0.66, groove: 1.5 });
    for (let i = 0; i < 32; i++) { const t = (i + 0.5) / 32; T.dome(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, 0.0045, { h0: 0.46, h1: 0.7, color: i % 2 ? LAPIS : GOLD_PALE, rough: 0.2, metal: i % 2 ? 0 : 1 }); }
  });
  const field = rr(0.115, 0.115, 0.77, 0.77, 0.026);
  T.fill(field, { color: BRONZE, h: 0.4, rough: 0.56, metal: 0.9 });
  const n = 3, s = 0.77 / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = 0.115 + (i + 0.5) * s, y = 0.115 + (j + 0.5) * s, r = s * 0.5;
    const big = (i + j) % 2 === 0;
    T.fill(star(x, y, r * 0.98, r * 0.74, 8, Math.PI / 8), { color: GOLD, h: 0.56, rough: 0.3, clip: field });
    T.inlay(star(x, y, r * 0.8, r * 0.6, 8, Math.PI / 8), big ? LAPIS : TEAL, { wire: 0.006, clip: field });
    T.fill(star(x, y, r * 0.52, r * 0.3, 8, 0), { color: GOLD_PALE, h: 0.66, rough: 0.18 });
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + Math.PI / 8; T.dome(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66, 0.006, { h0: 0.46, h1: 0.7, color: IVORY, rough: 0.3, metal: 0 }); }
    T.inlay(circ(x, y, r * 0.2), big ? OXBLOOD : LAPIS, { wire: 0.005 });
    T.bead(x, y, 0.011);
    T.mould(star(x, y, r * 0.98, r * 0.74, 8, Math.PI / 8), 0.005, { clip: field, h: 0.68 });
  }
  // lozenges between stars
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = 0.115 + i * s, y = 0.115 + j * s;
    T.fill(star(x, y, s * 0.2, s * 0.2 * 0.7, 4, 0), { color: GOLD_DEEP, h: 0.54, rough: 0.36, clip: field });
    T.mould(circ(x, y, s * 0.075), 0.0045, { clip: field });
    T.inlay(circ(x, y, s * 0.05), OXBLOOD, { wire: 0, clip: field });
  }
  return T;
}

// C: radiant fan — rays from a low sun, enamel arc, bead arcs, scrolls above
export function panelC(px = 2048) {
  const T = new Tile(px, { rough: 0.3 });
  frame(T);
  const field = rr(0.115, 0.115, 0.77, 0.77, 0.026);
  T.fill(field, { color: GOLD_DEEP, h: 0.44, rough: 0.44 });
  const cx = 0.5, cy = 0.885, N = 26;
  for (let i = 0; i < N; i++) {
    const a0 = Math.PI + i * Math.PI / N, a1 = a0 + Math.PI / N, long = i % 2 === 0;
    T.fill(c => { c.moveTo(cx, cy); c.arc(cx, cy, long ? 0.66 : 0.5, a0, a1); c.closePath(); }, { color: long ? GOLD_PALE : GOLD, h: long ? 0.64 : 0.54, rough: long ? 0.16 : 0.42, clip: field });
    T.engrave(line(cx, cy, cx + Math.cos(a0) * 0.7, cy + Math.sin(a0) * 0.7), 0.0032, { clip: field });
  }
  T.inlay(c => { c.arc(cx, cy, 0.36, Math.PI, TAU); c.arc(cx, cy, 0.31, TAU, Math.PI, true); c.closePath(); }, LAPIS, { clip: field, wire: 0.006 });
  for (let i = 0; i < 21; i++) { const a = Math.PI + (i + 0.5) * Math.PI / 21; T.fill(star(cx + Math.cos(a) * 0.335, cy + Math.sin(a) * 0.335, 0.012, 0.005, 4, a), { color: GOLD_PALE, h: 0.66, rough: 0.2 }); }
  for (let i = 0; i < 30; i++) { const a = Math.PI + (i + 0.5) * Math.PI / 30; T.bead(cx + Math.cos(a) * 0.285, cy + Math.sin(a) * 0.285, 0.0065); }
  T.fill(c => { c.moveTo(cx, cy); c.arc(cx, cy, 0.2, Math.PI, TAU); c.closePath(); }, { color: GOLD, h: 0.6, rough: 0.24, clip: field });
  T.inlay(c => { c.moveTo(cx, cy); c.arc(cx, cy, 0.13, Math.PI, TAU); c.closePath(); }, OXBLOOD, { clip: field, wire: 0.007 });
  T.mould(arc(cx, cy, 0.2, Math.PI, TAU), 0.008, { clip: field });
  T.mould(arc(cx, cy, 0.5, Math.PI, TAU), 0.006, { clip: field });
  for (const sx of [-1, 1]) {
    T.mould(spiral(0.5 + sx * 0.27, 0.2, sx > 0 ? 0.6 : 2.5, 0.004, 0.06, 1.7, sx), 0.006, { h: 0.66 });
    T.bead(0.5 + sx * 0.27, 0.2, 0.009);
    T.inlay(leaf(0.5 + sx * 0.2, 0.155, Math.PI / 2 - sx * 1.2, 0.07, 0.022), TEAL, { wire: 0.004 });
  }
  T.inlay(star(0.5, 0.165, 0.035, 0.014, 8, 0), LAPIS, { wire: 0.004 }); T.bead(0.5, 0.165, 0.008);
  return T;
}

// Frieze: the macro hero strip on the rib crowns. x across (5 m), y along, periodic in y.
export function frieze(px = 4096) {
  const T = new Tile(px, { rough: 0.3 });
  const R = rng(77);
  // matted (punched) ground
  T.fill(rr(0, 0, 1, 1), { color: GOLD, h: 0.46, rough: 0.42 });
  for (let i = 0; i < 26000; i++) { const x = R(), y = R(); if ((x > 0.105 && x < 0.235) || (x > 0.765 && x < 0.895) || (x > 0.275 && x < 0.725)) T.fill(circ(x, y, 0.0011 + R() * 0.0009), { h: 0.37, hAlpha: 0.8, color: BRONZE, alpha: 0.22 }); }
  for (const m of [0, 1]) {
    const X = x => m ? 1 - x : x;
    // lip, rope, groove
    T.fill(rr(Math.min(X(0), X(0.04)), 0, 0.04, 1), { color: GOLD_PALE, h: 0.74, rough: 0.16 });
    T.fill(rr(Math.min(X(0.04), X(0.052)), 0, 0.012, 1), { color: PATINA, h: 0.34, rough: 0.6, metal: 0.8 });
    T.fill(rr(Math.min(X(0.052), X(0.088)), 0, 0.036, 1), { color: GOLD, h: 0.6, rough: 0.26 });
    for (let i = -2; i < 52; i++) { const y = i / 50; T.engrave(line(X(0.052), y, X(0.088), y + 0.03), 0.0045, { depth: 0.2, clip: rr(Math.min(X(0.052), X(0.088)), 0, 0.036, 1) }); }
    T.fill(rr(Math.min(X(0.088), X(0.1)), 0, 0.012, 1), { color: PATINA, h: 0.34, rough: 0.6, metal: 0.8 });
    // vine band 0.105..0.235
    const vx = X(0.17), sgn = m ? -1 : 1;
    T.mould(wave(vx, 0, vx, 1, 0.03 * sgn, 4, 0, 24), 0.0065, { h: 0.7 });
    for (let i = 0; i < 8; i++) {
      const y = (i + 0.5) / 8, side = (i % 2 ? 1 : -1) * sgn, bx = vx + side * 0.012;
      T.mould(spiral(bx - side * 0.004, y, i % 2 ? 0 : Math.PI, 0.002, 0.026, 1.5, side), 0.004, { h: 0.66, groove: 1.5 });
      T.inlay(leaf(vx - side * 0.03, y - 0.03, Math.PI / 2 + side * 0.5, 0.045, 0.013), i % 4 < 2 ? TEAL : OXBLOOD, { wire: 0.003 });
      T.bead(bx - side * 0.004, y, 0.0048);
    }
    // inner rule + beads 0.24..0.27
    T.mould(line(X(0.24), 0, X(0.24), 1), 0.006, { h: 0.7 });
    for (let i = 0; i < 40; i++) T.bead(X(0.256), (i + 0.5) / 40, 0.0085);
    T.mould(line(X(0.272), 0, X(0.272), 1), 0.006, { h: 0.7 });
  }
  // centre band: cross-hatched ground, three-strand interlace, enamel eyes, cabochon seats
  const band = rr(0.278, 0, 0.444, 1);
  for (let i = -40; i < 120; i++) { const o = i * 0.0125; T.engrave(line(0.27, o, 0.73, o + 0.46), 0.0016, { clip: band, depth: 0.07, alpha: 0.4 }); T.engrave(line(0.73, o, 0.27, o + 0.46), 0.0016, { clip: band, depth: 0.07, alpha: 0.4 }); }
  const P = 4; // periods along the tile
  for (let i = 0; i < P * 2; i++) {
    const y = (i + 0.5) / (P * 2);
    // eyes between the two outer strands
    T.inlay(c => { c.moveTo(0.5, y - 0.058); c.quadraticCurveTo(0.5 + 0.2, y, 0.5, y + 0.058); c.quadraticCurveTo(0.5 - 0.2, y, 0.5, y - 0.058); }, i % 2 ? LAPIS : '#0a2a7a', { wire: 0, h: 0.42, clip: band });
  }
  for (const ph of [0, Math.PI]) {
    T.stroke(wave(0.5, 0, 0.5, 1, 0.17, P, ph, 32), 0.034, { color: PATINA, alpha: 0.8, h: 0.36, rough: 0.6, metal: 0.8, clip: band });
    T.stroke(wave(0.5, 0, 0.5, 1, 0.17, P, ph, 32), 0.024, { color: GOLD_PALE, h: 0.72, rough: 0.17, clip: band });
    T.stroke(wave(0.5, 0, 0.5, 1, 0.17, P, ph, 32), 0.0035, { color: BRONZE, alpha: 0.7, h: 0.6, clip: band });
  }
  T.stroke(wave(0.5, 0, 0.5, 1, 0.07, P * 2, Math.PI / 2, 24), 0.011, { color: ROSE, h: 0.66, rough: 0.22, clip: band });
  for (let i = 0; i < P * 2; i++) {
    const y = (i + 0.5) / (P * 2), y2 = i / (P * 2);
    // stars in the eyes
    T.fill(star(0.5, y, 0.02, 0.007, 8, 0), { color: GOLD_PALE, h: 0.7, rough: 0.16 });
    for (const sx of [-1, 1]) { T.fill(star(0.5 + sx * 0.05, y, 0.008, 0.003, 4, 0), { color: GOLD_PALE, h: 0.66, rough: 0.2 }); T.bead(0.5 + sx * 0.19, y, 0.0075); }
    // cabochon seat at the crossings
    T.fill(circ(0.5, y2, 0.036), { color: PATINA, h: 0.36, rough: 0.6, metal: 0.8 });
    T.fill(circ(0.5, y2, 0.032), { color: GOLD_PALE, h: 0.76, rough: 0.16 });
    for (let k = 0; k < 16; k++) { const a = k * TAU / 16; T.engrave(line(0.5 + Math.cos(a) * 0.022, y2 + Math.sin(a) * 0.022, 0.5 + Math.cos(a) * 0.031, y2 + Math.sin(a) * 0.031), 0.0028, { depth: 0.2 }); if (y2 === 0) T.engrave(line(0.5 + Math.cos(a) * 0.022, 1 + Math.sin(a) * 0.022, 0.5 + Math.cos(a) * 0.031, 1 + Math.sin(a) * 0.031), 0.0028, { depth: 0.2 }); }
    for (const yy of y2 === 0 ? [0, 1] : [y2]) { if (yy) { T.fill(circ(0.5, yy, 0.036), { color: PATINA, h: 0.36, rough: 0.6, metal: 0.8 }); T.fill(circ(0.5, yy, 0.032), { color: GOLD_PALE, h: 0.76, rough: 0.16 }); } T.dome(0.5, yy, 0.021, { h0: 0.6, h1: 0.98, color: i % 2 ? OXBLOOD : '#0d3fa0', rough: 0.12, metal: 0 }); }
    // rivets flanking
    for (const sx of [-1, 1]) for (const yy of y2 === 0 ? [0, 1] : [y2]) T.bead(0.5 + sx * 0.2, yy, 0.006);
  }
  return T;
}

// Limb band for the mechanism rings: graduated scale, glyphs, enamel band with stars. x along (periodic), y across.
export function limb(px = 2048) {
  const T = new Tile(px, { rough: 0.3 });
  const R = rng(1234);
  T.fill(rr(0, 0, 1, 1), { color: GOLD, h: 0.5, rough: 0.32 });
  for (const y of [0.03, 0.97]) { T.fill(rr(0, y - 0.03, 1, 0.06), { color: GOLD_PALE, h: 0.72, rough: 0.16 }); }
  for (const y of [0.085, 0.915]) { T.fill(rr(0, y - 0.022, 1, 0.044), { color: PATINA, h: 0.36, rough: 0.6, metal: 0.8 }); for (let i = 0; i < 40; i++) T.bead((i + 0.5) / 40, y, 0.0105); }
  // enamel band with stars
  T.inlay(rr(-0.1, 0.13, 1.2, 0.2), LAPIS, { wire: 0.008 });
  for (let i = 0; i < 10; i++) { const x = (i + 0.5) / 10; T.fill(star(x, 0.23, 0.036, 0.013, 8, 0), { color: GOLD_PALE, h: 0.68, rough: 0.18 }); T.fill(star(x + 0.05, 0.23, 0.014, 0.005, 4, 0), { color: GOLD_PALE, h: 0.64, rough: 0.2 }); T.dome(x, 0.23, 0.008, { h0: 0.6, h1: 0.8, color: OXBLOOD, rough: 0.2, metal: 0 }); }
  // graduated scale
  T.fill(rr(0, 0.36, 1, 0.3), { color: GOLD_DEEP, h: 0.45, rough: 0.46 });
  for (let i = 0; i < 100; i++) { const x = (i + 0.5) / 100, L = i % 10 === 0 ? 0.16 : i % 5 === 0 ? 0.11 : 0.065; T.engrave(line(x, 0.37, x, 0.37 + L), i % 5 === 0 ? 0.0042 : 0.0026, { depth: 0.22, alpha: 0.9 }); }
  for (let i = 0; i < 10; i++) { // abstract numerals: arcs, bars and dots
    const x = (i + 0.5) / 10 + 0.048, y = 0.59;
    for (let k = 0; k < 3; k++) {
      const gx = x - 0.022 + k * 0.02, t = Math.floor(R() * 4);
      if (t === 0) T.mould(line(gx, y - 0.035, gx, y + 0.035), 0.004, { h: 0.66, groove: 1.4 });
      else if (t === 1) T.mould(arc(gx, y, 0.012, R() * 3, R() * 3 + 3.5), 0.004, { h: 0.66, groove: 1.4 });
      else if (t === 2) { T.bead(gx, y - 0.02, 0.005); T.bead(gx, y + 0.02, 0.005); }
      else T.mould(poly([[gx - 0.008, y + 0.03], [gx, y - 0.03], [gx + 0.008, y + 0.03]], false), 0.0035, { h: 0.66, groove: 1.4 });
    }
  }
  T.mould(line(0, 0.345, 1, 0.345), 0.008); T.mould(line(0, 0.675, 1, 0.675), 0.008);
  // lower band: oxblood lozenges and scroll pairs
  for (let i = 0; i < 10; i++) {
    const x = i / 10;
    for (const xx of i === 0 ? [0, 1] : [x]) { T.inlay(star(xx, 0.785, 0.045, 0.024, 4, 0), OXBLOOD, { wire: 0.005 }); T.bead(xx, 0.785, 0.008); }
    T.mould(spiral(x + 0.035, 0.785, Math.PI, 0.003, 0.03, 1.4, 1), 0.0045, { h: 0.64, groove: 1.4 });
    T.mould(spiral(x + 0.065, 0.785, 0, 0.003, 0.03, 1.4, -1), 0.0045, { h: 0.64, groove: 1.4 });
    T.inlay(circ(x + 0.05, 0.785, 0.009), TEAL, { wire: 0.003 });
  }
  return T;
}

// Band for the mechanism rings, 4:1. Big enamel cartouches that still read when the ring is small in frame.
export function band(px = 2048) {
  const T = new Tile(px, { w: 4, h: 1, rough: 0.28 });
  T.fill(rr(0, 0, 4, 1), { color: GOLD, h: 0.5, rough: 0.3 });
  for (const y0 of [0, 0.9]) {
    T.fill(rr(0, y0, 4, 0.1), { color: GOLD_PALE, h: 0.7, rough: 0.16 });
    for (let i = -2; i < 82; i++) T.engrave(line(i * 0.05, y0, i * 0.05 + 0.07, y0 + 0.1), 0.012, { depth: 0.22, clip: rr(0, y0, 4, 0.1) });
  }
  for (const y of [0.125, 0.875]) T.fill(rr(0, y - 0.022, 4, 0.044), { color: PATINA, h: 0.34, rough: 0.6, metal: 0.8 });
  const cart = (x0, col, kind) => {
    T.fill(rr(x0 - 0.03, 0.17, 1.56, 0.66, 0.33), { color: PATINA, h: 0.36, rough: 0.6, metal: 0.8 });
    T.inlay(rr(x0, 0.2, 1.5, 0.6, 0.3), col, { wire: 0.03 });
    if (kind === 0) for (let i = 0; i < 3; i++) { const x = x0 + 0.33 + i * 0.42; T.fill(star(x, 0.5, 0.15, 0.055, 8, 0), { color: GOLD_PALE, h: 0.7, rough: 0.16 }); T.dome(x, 0.5, 0.035, { h0: 0.7, h1: 0.9, color: OXBLOOD, rough: 0.2, metal: 0 }); if (i < 2) T.bead(x + 0.21, 0.5, 0.025); }
    else {
      T.mould(wave(x0 + 0.2, 0.5, x0 + 1.3, 0.5, 0.11, 2.5, 0, 20), 0.03, { h: 0.7, groove: 1.5 }); T.mould(wave(x0 + 0.2, 0.5, x0 + 1.3, 0.5, 0.11, 2.5, Math.PI, 20), 0.03, { h: 0.7, groove: 1.5 });
      for (let i = 0; i < 5; i++) T.bead(x0 + 0.31 + i * 0.22, 0.5, 0.028);
    }
  };
  cart(0.25, LAPIS, 0); cart(2.25, TEAL, 1);
  for (const x of [0, 2, 4]) {
    T.fill(circ(x, 0.5, 0.36), { color: PATINA, h: 0.36, rough: 0.6, metal: 0.8 }); T.fill(circ(x, 0.5, 0.33), { color: GOLD, h: 0.6, rough: 0.24 });
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12; T.fill(leaf(x + Math.cos(a) * 0.14, 0.5 + Math.sin(a) * 0.14, a, 0.17, 0.05), { color: k % 2 ? GOLD_PALE : ROSE, h: 0.7, rough: 0.18 }); }
    T.mould(circ(x, 0.5, 0.33), 0.025); T.mould(circ(x, 0.5, 0.13), 0.02);
  }
  return T;
}

// Moulding for ribs: gadroons, darts and a fluted run. x along (periodic), y across the profile.
export function moulding(px = 1024) {
  const T = new Tile(px, { rough: 0.28 });
  T.fill(rr(0, 0, 1, 1), { color: GOLD, h: 0.5, rough: 0.3 });
  for (const [y0, y1] of [[0.04, 0.3], [0.7, 0.96]]) {
    T.fill(rr(0, y0, 1, y1 - y0), { color: BRONZE, h: 0.38, rough: 0.55, metal: 0.9 });
    for (let i = 0; i < 8; i++) {
      const x = (i + 0.5) / 8, ym = (y0 + y1) / 2, hh = (y1 - y0) * 0.44;
      T.fill(c => c.ellipse(x, ym, 0.042, hh, 0, 0, TAU), { color: GOLD_PALE, h: 0.72, rough: 0.16 });
      T.fill(c => c.ellipse(x, ym, 0.02, hh * 0.6, 0, 0, TAU), { h: 0.82, hAlpha: 0.8 });
      for (const xx of i === 0 ? [0, 1] : [i / 8]) T.fill(poly([[xx - 0.012, y0 + 0.01], [xx + 0.012, y0 + 0.01], [xx, y1 - 0.01]]), { color: GOLD, h: 0.62, rough: 0.24 });
    }
  }
  T.mould(line(0, 0.33, 1, 0.33), 0.016); T.mould(line(0, 0.67, 1, 0.67), 0.016);
  T.fill(rr(0, 0.37, 1, 0.26), { color: GOLD_DEEP, h: 0.47, rough: 0.42 });
  for (let i = 0; i < 16; i++) { const x = (i + 0.5) / 16; T.fill(rr(x - 0.018, 0.385, 0.036, 0.23, 0.018), { color: i % 4 === 0 ? LAPIS : PATINA, h: 0.36, rough: i % 4 === 0 ? 0.2 : 0.6, metal: i % 4 === 0 ? 0 : 0.8 }); }
  for (const y of [0.02, 0.98]) T.fill(rr(0, y - 0.02, 1, 0.04), { color: GOLD_PALE, h: 0.7, rough: 0.18 });
  return T;
}

// tiling micro detail: hammered dimples and hairline scratches (xy normal in rg, roughness and tone in b,a)
export function microTexture(n = 512) {
  const h = new Float32Array(n * n), R = rng(909);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, P = 24;
    const f = (a, b) => fbm(a * P, b * P, 4, 5);
    h[y * n + x] = f(u, v) * (1 - u) * (1 - v) + f(u - 1, v) * u * (1 - v) + f(u, v - 1) * (1 - u) * v + f(u - 1, v - 1) * u * v;
  }
  for (let i = 0; i < 500; i++) { // scratches
    let x = R() * n, y = R() * n; const a = R() * TAU, L = 20 + R() * 120, d = 0.04 + R() * 0.08;
    for (let s = 0; s < L; s++) { const xi = ((x | 0) + n) % n, yi = ((y | 0) + n) % n; h[yi * n + xi] -= d; x += Math.cos(a); y += Math.sin(a); }
  }
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, dx = (h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]) * 6, dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * 6, il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    d[i * 4] = (-dx * il * 0.5 + 0.5) * 255; d[i * 4 + 1] = (-dy * il * 0.5 + 0.5) * 255; d[i * 4 + 2] = Math.min(255, Math.max(0, h[i] * 255)); d[i * 4 + 3] = 255 * R();
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
