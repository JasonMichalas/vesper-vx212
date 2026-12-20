// Canvas-painted tiling textures for the carrier: hull plating, flight-deck
// non-skid, a generic greeble panel tile, the 4 m macro colour grid and the
// marking atlas (numbers, words, chevrons, hazard stripes).
import * as THREE from 'three';
import { Painter } from '../../fighter/painter.js';
import { rng } from '../../core/util.js';

const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const inset = (r, d) => [[r[0][0] + d, r[0][1] + d], [r[1][0] - d, r[1][1] + d], [r[2][0] - d, r[2][1] - d], [r[3][0] + d, r[3][1] - d]];
function repeat(t) { for (const k of ['map', 'normalMap', 'ormMap']) { t[k].wrapS = t[k].wrapT = THREE.RepeatWrapping; t[k].needsUpdate = true; } return t; }

// recursive panel subdivision of a rect, guaranteed seams on the outer rect
function subdiv(x0, y0, x1, y1, min, rnd, out, depth = 0) {
  const w = x1 - x0, h = y1 - y0;
  const canX = w >= min * 2 - 1e-6, canY = h >= min * 2 - 1e-6;
  if ((!canX && !canY) || (depth > 1 && rnd() < 0.3)) { out.push([x0, y0, x1, y1]); return; }
  const splitX = canX && (!canY || (w > h ? rnd() < 0.8 : rnd() < 0.25));
  if (splitX) { const n = Math.round(w / min), k = Math.max(1, Math.min(n - 1, Math.round(n * (0.3 + 0.4 * rnd())))); const xm = x0 + k * min; subdiv(x0, y0, xm, y1, min, rnd, out, depth + 1); subdiv(xm, y0, x1, y1, min, rnd, out, depth + 1); }
  else { const n = Math.round(h / min), k = Math.max(1, Math.min(n - 1, Math.round(n * (0.3 + 0.4 * rnd())))); const ym = y0 + k * min; subdiv(x0, y0, x1, ym, min, rnd, out, depth + 1); subdiv(x0, ym, x1, y1, min, rnd, out, depth + 1); }
}

// ---- hull plating: 32 m tile -----------------------------------------------
export function hullTile(renderer, res = 2048) {
  const T = 32, P = new Painter(res, res, { x0: 0, x1: T, y0: 0, y1: T }, { base: '#dcd8cc', rough: 0.5, metal: 0.15 });
  const rnd = rng(4101);
  P.noise(P.C, { scale: 4, alpha: 0.5, op: 'multiply', seed: 5, lo: 0.86, hi: 1.0, tint: [255, 251, 244] });
  P.noise(P.R, { scale: 2, alpha: 0.5, op: 'source-over', seed: 6, lo: 0.3, hi: 0.72, tint: [0, 255, 0] });
  const panels = [];
  for (let cy = 0; cy < T; cy += 4) for (let cx = 0; cx < T; cx += 8) subdiv(cx, cy, cx + 8, cy + 4, 1, rnd, panels);
  for (const [x0, y0, x1, y1] of panels) {
    const r = R(x0, y0, x1, y1), v = rnd();
    const l = 214 + Math.floor(rnd() * 24), warm = rnd() * 8;
    let col = `rgb(${l + warm | 0},${l + warm * 0.5 | 0},${l - 6})`, rough = 0.38 + rnd() * 0.26, metal = 0.1;
    if (v < 0.05) { const g = 130 + rnd() * 40 | 0; col = `rgb(${g - 8},${g},${g + 12})`; rough = 0.5; }       // slate plate
    else if (v < 0.08) { col = '#8f9499'; rough = 0.34; metal = 0.85; }                                          // bare metal replacement plate
    P.fill(r, { color: col, alpha: 0.92, rough, metal, roughAlpha: 0.85, height: 0.5 + (rnd() - 0.5) * 0.10 });
  }
  // vertical grime streaks and scuffs
  for (let i = 0; i < 900; i++) {
    const x = rnd() * T, y = rnd() * T, l = 0.3 + rnd() * rnd() * 4, w = 0.02 + rnd() * 0.10;
    P.C.fillStyle = rnd() < 0.7 ? `rgba(52,46,38,${0.03 + rnd() * 0.07})` : `rgba(250,248,240,${0.04 + rnd() * 0.06})`;
    P.C.fillRect(x, y, w, l);
  }
  for (const [x0, y0, x1, y1] of panels) {
    const r = R(x0, y0, x1, y1);
    P.seam(r, { close: true, width: 0.035, depth: 0.2, grime: 0.5 + rnd() * 0.7 });
    if ((x1 - x0) >= 1 && (y1 - y0) >= 1) P.rivets(inset(r, 0.11), { close: true, spacing: 0.26, r: 0.022, color: '#4a4b4e', alpha: 0.6 });
    // chipped paint at a corner
    if (rnd() < 0.5) for (let k = 0; k < 14; k++) { const cx = (rnd() < 0.5 ? x0 : x1) + (rnd() - 0.5) * 0.3, cy = y0 + rnd() * (y1 - y0), s = 0.015 + rnd() * 0.05; P.fill(R(cx - s, cy - s, cx + s, cy + s * (0.5 + rnd())), { color: '#55504a', alpha: 0.75, rough: 0.5, metal: 0.7 }); }
  }
  // details inside larger panels: hatches, louvres, stencils, hazard corners
  const big = panels.filter(p => p[2] - p[0] >= 2 && p[3] - p[1] >= 2);
  const words = ['NO STEP', 'VENT', 'H2 PURGE', 'ACCESS 27-B', 'LIFT POINT', 'RCS', 'COOLANT', 'DO NOT PAINT', 'FRAME 114', 'GROUND HERE'];
  for (const [x0, y0, x1, y1] of big) {
    const v = rnd(), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (v < 0.3) {
      const w = 0.9 + rnd() * 0.6, h = 0.6 + rnd() * 0.5, hp = R(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);
      P.fill(hp, { color: rnd() < 0.3 ? '#c8611f' : '#d2cec2', rough: 0.42, height: 0.56 }); P.seam(hp, { close: true, width: 0.03, depth: 0.3, grime: 1 }); P.rivets(inset(hp, 0.08), { close: true, spacing: 0.14, r: 0.02, color: '#333' });
      P.fill(R(cx - 0.12, cy - 0.04, cx + 0.12, cy + 0.04), { color: '#2a2b2d', rough: 0.3, metal: 1, height: 0.42 });
    } else if (v < 0.5) {
      const n = 5 + Math.floor(rnd() * 5), w = 1.1;
      for (let i = 0; i < n; i++) { const yy = cy - n * 0.07 + i * 0.14; const lp = R(cx - w / 2, yy, cx + w / 2, yy + 0.07); P.fill(lp, { color: '#131415', rough: 0.85, height: 0.22 }); P.stroke(lp, { height: 0.64, width: 0.02, close: true, heightAlpha: 0.7 }); }
    } else if (v < 0.75) {
      P.text(words[Math.floor(rnd() * words.length)], cx, cy, 0.16 + rnd() * 0.08, { color: rnd() < 0.25 ? '#a83a16' : '#2a2c30', alpha: 0.8, wear: 0.4, seed: cx * 7 + cy });
    } else if (v < 0.85) {
      // hazard corner
      P.C.save(); P.path(P.C, R(x0 + 0.1, y0 + 0.1, x0 + 1.3, y0 + 0.34)); P.C.clip();
      for (let i = -2; i < 12; i++) { P.C.fillStyle = i % 2 ? '#d9a514' : '#1d1e20'; P.C.beginPath(); P.C.moveTo(x0 + i * 0.16, y0 + 0.1); P.C.lineTo(x0 + i * 0.16 + 0.16, y0 + 0.1); P.C.lineTo(x0 + i * 0.16 + 0.4, y0 + 0.34); P.C.lineTo(x0 + i * 0.16 + 0.24, y0 + 0.34); P.C.fill(); }
      P.C.restore();
    }
  }
  P.noise(P.C, { scale: 1, alpha: 0.22, op: 'multiply', seed: 12, lo: 0.7, hi: 1.0, oct: 6 });
  P.noise(P.H, { scale: 0.5, alpha: 0.06, op: 'source-over', seed: 13, lo: 0.3, hi: 0.7, oct: 4 });
  return repeat(P.bake(renderer, { normalStrength: 2.6 }));
}

// ---- flight deck non-skid: 16 m tile ----------------------------------------
export function deckTile(renderer, res = 2048) {
  const T = 16, P = new Painter(res, res, { x0: 0, x1: T, y0: 0, y1: T }, { base: '#4a5058', rough: 0.86, metal: 0.0 });
  const rnd = rng(8802);
  P.noise(P.C, { scale: 3, alpha: 0.6, op: 'multiply', seed: 21, lo: 0.74, hi: 1.0, tint: [250, 252, 255] });
  P.noise(P.C, { scale: 0.25, alpha: 0.35, op: 'multiply', seed: 22, lo: 0.72, hi: 1.0, oct: 3 });
  P.noise(P.H, { scale: 0.2, alpha: 0.30, op: 'source-over', seed: 23, lo: 0.2, hi: 0.8, oct: 3 });
  P.noise(P.R, { scale: 1.5, alpha: 0.5, op: 'source-over', seed: 24, lo: 0.55, hi: 0.95, tint: [0, 255, 0] });
  const plates = [];
  for (let y = 0; y < T; y += 2) for (let x = (y / 2) % 2 ? -2 : 0; x < T; x += 4) plates.push(R(x, y, x + 4, y + 2));
  for (const r of plates) {
    const g = 62 + Math.floor(rnd() * 26);
    P.fill(r, { color: `rgb(${g},${g + 5},${g + 13})`, alpha: 0.55, rough: 0.74 + rnd() * 0.2, roughAlpha: 0.6 });
  }
  // rubber and scorch streaks along the landing direction (x)
  for (let i = 0; i < 260; i++) {
    const x = rnd() * T, y = rnd() * T, l = 1 + rnd() * 9, w = 0.04 + rnd() * 0.22;
    P.C.fillStyle = `rgba(14,14,16,${0.05 + rnd() * 0.10})`; P.C.fillRect(x, y, l, w); P.C.fillRect(x - T, y, l, w);
    P.R.fillStyle = `rgba(0,${150 + rnd() * 60 | 0},0,0.25)`; P.R.fillRect(x, y, l, w); P.R.fillRect(x - T, y, l, w);
  }
  for (let i = 0; i < 120; i++) { const x = rnd() * T, y = rnd() * T, l = 0.2 + rnd() * 1.6; P.C.fillStyle = `rgba(190,196,205,${0.05 + rnd() * 0.10})`; P.C.fillRect(x, y, l, 0.012 + rnd() * 0.02); }
  for (const r of plates) { P.seam(r, { close: true, width: 0.028, depth: 0.3, grime: 0.9, color: '#16171a' }); P.rivets(inset(r, 0.09), { close: true, spacing: 0.33, r: 0.02, color: '#22252a', alpha: 0.7 }); }
  // tie-down pads on a 2 m grid, offset from the seams
  for (let y = 1; y < T; y += 2) for (let x = 1; x < T; x += 2) {
    const c = [], c2 = []; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; c.push([x + Math.cos(a) * 0.14, y + Math.sin(a) * 0.14]); c2.push([x + Math.cos(a) * 0.095, y + Math.sin(a) * 0.095]); }
    P.fill(c, { color: '#8a8f96', rough: 0.35, metal: 0.9, height: 0.56 }); P.fill(c2, { color: '#0c0d0f', rough: 0.8, metal: 0, height: 0.2 });
    P.stroke([[x - 0.09, y], [x + 0.09, y]], { color: '#7c8188', width: 0.022, rough: 0.35, metal: 0.9, height: 0.5 }); P.stroke([[x, y - 0.09], [x, y + 0.09]], { color: '#7c8188', width: 0.022, rough: 0.35, metal: 0.9, height: 0.5 });
  }
  // oil / coolant stains
  for (let i = 0; i < 26; i++) { const x = rnd() * T, y = rnd() * T, r0 = 0.15 + rnd() * 0.6; const g = P.C.createRadialGradient(x, y, 0, x, y, r0); g.addColorStop(0, 'rgba(10,10,12,0.38)'); g.addColorStop(1, 'rgba(10,10,12,0)'); P.C.fillStyle = g; P.C.fillRect(x - r0, y - r0, 2 * r0, 2 * r0); P.R.fillStyle = `rgba(0,90,0,0.35)`; P.R.beginPath(); P.R.arc(x, y, r0 * 0.6, 0, 6.3); P.R.fill(); }
  return repeat(P.bake(renderer, { normalStrength: 2.2 }));
}

// ---- generic greeble panel: 4 m tile, neutral so vertex colours tint it -------
export function greebleTile(renderer, res = 1024) {
  const T = 4, P = new Painter(res, res, { x0: 0, x1: T, y0: 0, y1: T }, { base: '#e2e2e0', rough: 0.5, metal: 0.25 });
  const rnd = rng(5150);
  P.noise(P.C, { scale: 2, alpha: 0.5, op: 'multiply', seed: 41, lo: 0.82, hi: 1.0 });
  P.noise(P.R, { scale: 1, alpha: 0.5, op: 'source-over', seed: 42, lo: 0.3, hi: 0.7, tint: [0, 255, 0] });
  const panels = []; subdiv(0, 0, T, T, 0.5, rnd, panels);
  for (const [x0, y0, x1, y1] of panels) { const g = 200 + Math.floor(rnd() * 50); P.fill(R(x0, y0, x1, y1), { color: `rgb(${g},${g},${g})`, alpha: 0.8, rough: 0.36 + rnd() * 0.3, metal: 0.25, roughAlpha: 0.8, height: 0.5 + (rnd() - 0.5) * 0.1 }); }
  for (let i = 0; i < 300; i++) { const x = rnd() * T, y = rnd() * T, l = 0.1 + rnd() * 0.9; P.C.fillStyle = `rgba(40,36,30,${0.03 + rnd() * 0.08})`; P.C.fillRect(x, y, 0.01 + rnd() * 0.04, l); }
  for (const [x0, y0, x1, y1] of panels) {
    const r = R(x0, y0, x1, y1);
    P.seam(r, { close: true, width: 0.014, depth: 0.22, grime: 0.8 });
    P.rivets(inset(r, 0.05), { close: true, spacing: 0.125, r: 0.011, color: '#444', alpha: 0.6 });
    if (rnd() < 0.22 && x1 - x0 >= 1) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; for (let i = 0; i < 5; i++) { const lp = R(cx - 0.3, cy - 0.2 + i * 0.08, cx + 0.3, cy - 0.16 + i * 0.08); P.fill(lp, { color: '#18191b', rough: 0.85, height: 0.25 }); } }
  }
  return repeat(P.bake(renderer, { normalStrength: 2.0 }));
}

// ---- macro colour grid: one texel = one 4 m plate group ----------------------
export function macroGrid(seed = 77, { accents = true } = {}) {
  const n = 256, d = new Uint8Array(n * n * 4), rnd = rng(seed);
  const set = (x, y, c) => { const i = (((y % n) + n) % n * n + ((x % n) + n) % n) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const g = 208 + rnd() * 47, w = rnd() * 8; set(x, y, [Math.min(255, g + w), g, g - w * 1.2]); }
  const blocks = (count, col, maxW, maxH, jitter = 14) => { for (let i = 0; i < count; i++) { const x = rnd() * n | 0, y = rnd() * n | 0, w = 1 + (rnd() * maxW | 0), h = 1 + (rnd() * maxH | 0); const j = (rnd() - 0.5) * jitter; for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) set(x + a, y + b, col.map(v => Math.max(0, Math.min(255, v + j)))); } };
  blocks(1700, [184, 190, 200], 3, 2);          // cool light grey
  blocks(650, [122, 136, 156], 3, 1);          // slate blue
  blocks(180, [70, 78, 92], 2, 1);              // dark plates
  if (accents) { blocks(150, [214, 96, 44], 2, 1, 8); blocks(90, [30, 138, 142], 3, 1, 8); blocks(40, [226, 170, 40], 1, 1, 6); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

// ---- marking atlas -----------------------------------------------------------
// Returns { tex, uv: { name: [u0, v0, u1, v1, aspect] } }
export function markAtlas(res = 4096) {
  const cv = document.createElement('canvas'); cv.width = cv.height = res;
  const c = cv.getContext('2d'), uv = {}, k = res / 4096, rnd = rng(606);
  c.scale(k, k);
  const reg = (name, x, y, w, h) => { uv[name] = [x / 4096, y / 4096, (x + w) / 4096, (y + h) / 4096, w / h]; };
  const FONT = '"Bahnschrift Condensed", "Arial Narrow", "Bahnschrift", Arial, sans-serif';
  c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
  // solid paint strip
  c.fillRect(8, 8, 496, 112); reg('solid', 24, 24, 464, 80);
  // digits 0-9: 280 x 400 each
  c.font = `bold 420px ${FONT}`; c.textAlign = 'center';
  for (let i = 0; i < 10; i++) { const x = 20 + (i % 10) * 300, y = 160; c.fillText(String(i), x + 140, y + 350); reg('d' + i, x, y + 40, 280, 320); }
  // stencil bridges through the digits
  c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 10; i++) c.fillRect(20 + i * 300 + 132, 190, 16, 340); c.globalCompositeOperation = 'source-over';
  // words
  const words = [['HELIAD', 620, 380], ['CVS 27', 620, 380], ['JET BLAST', 620, 200], ['NO STEP', 620, 200], ['ELEV', 620, 200], ['BAY', 620, 200], ['CAUTION', 620, 200], ['FOUL LINE', 620, 200], ['PORT', 620, 200], ['STBD', 620, 200], ['LOX', 620, 200], ['FUEL', 620, 200], ['ARM', 620, 200], ['RESCUE', 620, 200], ['KEEP CLEAR', 620, 200], ['HOLD', 620, 200]];
  let wx = 20, wy = 620, rowH = 0;
  for (const [w, , h] of words) {
    c.font = `bold ${h}px ${FONT}`; c.textAlign = 'left';
    const tw = c.measureText(w).width + 20;
    if (wx + tw > 4070) { wx = 20; wy += rowH + 30; rowH = 0; }
    rowH = Math.max(rowH, h);
    c.fillText(w, wx + 10, wy + h * 0.86);
    reg(w, wx, wy + h * 0.10, tw, h * 0.80);
    wx += tw + 30;
  }
  if (wy + rowH > 2290) console.warn('markAtlas: words overflow', wy + rowH);
  // shapes row
  const sy = 2300;
  // arrow
  c.beginPath(); c.moveTo(40, sy + 190); c.lineTo(200, sy + 10); c.lineTo(360, sy + 190); c.lineTo(250, sy + 190); c.lineTo(250, sy + 390); c.lineTo(150, sy + 390); c.lineTo(150, sy + 190); c.closePath(); c.fill(); reg('arrow', 30, sy, 340, 400);
  // chevron
  c.beginPath(); c.moveTo(420, sy + 390); c.lineTo(620, sy + 10); c.lineTo(820, sy + 390); c.lineTo(700, sy + 390); c.lineTo(620, sy + 230); c.lineTo(540, sy + 390); c.closePath(); c.fill(); reg('chevron', 410, sy, 420, 400);
  // ring with cross (landing spot)
  c.lineWidth = 44; c.strokeStyle = '#fff'; c.beginPath(); c.arc(1300, sy + 420, 380, 0, 6.2832); c.stroke();
  c.lineWidth = 26; c.beginPath(); c.arc(1300, sy + 420, 250, 0, 6.2832); c.stroke();
  c.fillRect(1300 - 13, sy + 20, 26, 180); c.fillRect(1300 - 13, sy + 640, 26, 180); c.fillRect(900, sy + 407, 180, 26); c.fillRect(1520, sy + 407, 180, 26);
  reg('spot', 880, sy, 840, 840);
  // box outline with corner ticks
  c.lineWidth = 36; c.strokeRect(1800 + 18, sy + 18, 800 - 36, 560 - 36); reg('frame', 1800, sy, 800, 560);
  // emblem: ring, wing chevrons and a star point (original unit mark)
  const ex = 3100, ey = sy + 420; c.lineWidth = 38; c.beginPath(); c.arc(ex, ey, 380, 0, 6.2832); c.stroke();
  c.beginPath(); c.moveTo(ex - 300, ey + 120); c.lineTo(ex, ey - 250); c.lineTo(ex + 300, ey + 120); c.lineTo(ex + 190, ey + 120); c.lineTo(ex, ey - 110); c.lineTo(ex - 190, ey + 120); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(ex - 150, ey + 230); c.lineTo(ex, ey + 30); c.lineTo(ex + 150, ey + 230); c.lineTo(ex + 80, ey + 230); c.lineTo(ex, ey + 130); c.lineTo(ex - 80, ey + 230); c.closePath(); c.fill();
  reg('emblem', ex - 420, sy, 840, 840);
  // hazard stripes (coloured): yellow / black
  const hx = 20, hy = 3200, hw = 1024, hh = 256;
  c.save(); c.beginPath(); c.rect(hx, hy, hw, hh); c.clip(); c.fillStyle = '#e3a81c'; c.fillRect(hx, hy, hw, hh); c.fillStyle = '#16171a';
  for (let i = -2; i < 10; i++) { c.beginPath(); c.moveTo(hx + i * 256, hy + hh); c.lineTo(hx + i * 256 + 128, hy + hh); c.lineTo(hx + i * 256 + 128 + hh, hy); c.lineTo(hx + i * 256 + hh, hy); c.closePath(); c.fill(); }
  c.restore(); reg('hazard', hx, hy, hw, hh);
  // red / white stripes
  const rx = 1100; c.save(); c.beginPath(); c.rect(rx, hy, hw, hh); c.clip(); c.fillStyle = '#e8e6df'; c.fillRect(rx, hy, hw, hh); c.fillStyle = '#b3261c';
  for (let i = -2; i < 10; i++) { c.beginPath(); c.moveTo(rx + i * 256, hy + hh); c.lineTo(rx + i * 256 + 128, hy + hh); c.lineTo(rx + i * 256 + 128 + hh, hy); c.lineTo(rx + i * 256 + hh, hy); c.closePath(); c.fill(); }
  c.restore(); reg('redwhite', rx, hy, hw, hh);
  // large solid paint block for bars and lines (sampled at 80 px/m)
  c.fillStyle = '#fff'; c.fillRect(20, 3500, 2040, 576); reg('block', 40, 3520, 2000, 536);
  // dashed ladder (distance ticks)
  c.fillStyle = '#fff'; for (let i = 0; i < 8; i++) c.fillRect(2200 + i * 128, hy, 64, 256); reg('ticks', 2200, hy, 1024, 256);
  // wear: chips and scratches eat the paint
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 30000; i++) { const x = rnd() * res, y = rnd() * res, r = (0.5 + rnd() * rnd() * rnd() * 6) * k; c.globalAlpha = 0.35 + rnd() * 0.65; c.beginPath(); c.ellipse(x, y, r * (1 + rnd() * 5), r, rnd() * 0.3, 0, 6.2832); c.fill(); }
  for (let i = 0; i < 1400; i++) { const x = rnd() * res, y = rnd() * res; c.globalAlpha = 0.25 + rnd() * 0.3; c.fillRect(x, y, (40 + rnd() * 500) * k, (1 + rnd() * 3) * k); }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16; tex.flipY = false; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return { tex, uv };
}
