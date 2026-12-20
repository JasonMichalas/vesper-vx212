// Paint job for the airframe skin, drawn in planform metres (x → right, z → down).
import { Painter } from './painter.js';
import { rng, lerp, clamp, sstep, TAU } from '../core/util.js';
import { xLE, xTE, humpW, zEdge, canopyOutline, HALF_SPAN, NAC_Z, FIN_Z, GEAR, NOSE } from './shape.js';
import { UVR } from './body.js';

export const COL = {
  white: '#e9e8e4', orange: '#cc4712', orangeDark: '#9c3411', grey: '#7d8690', greyDark: '#5d6166',
  anti: '#121a2a', gold: '#b08a3c', primer: '#8b8d8c', metal: '#b4b7ba', ink: '#1c1d1f', yellow: '#d9a514', red: '#b3261c', navy: '#1c2a44',
};
const RECT = { x0: UVR.x0, x1: UVR.x1, y0: UVR.z0, y1: UVR.z1 };

const wingPt = (z, s) => { const le = xLE(z), te = xTE(z); return [le + (te - le) * s, z]; };
const fusPt = (x, r) => [x, r * humpW(x)];
function quad(map, u0, u1, v0, v1, n = 10) {
  const p = [];
  for (let i = 0; i <= n; i++) p.push(map(lerp(u0, u1, i / n), v0));
  for (let i = 1; i <= n; i++) p.push(map(u1, lerp(v0, v1, i / n)));
  for (let i = 1; i <= n; i++) p.push(map(lerp(u1, u0, i / n), v1));
  for (let i = 1; i < n; i++) p.push(map(u0, lerp(v1, v0, i / n)));
  return p;
}
function subdiv(u0, u1, v0, v1, minU, minV, rnd, out, depth = 0) {
  const du = u1 - u0, dv = v1 - v0;
  const canU = du > minU * 2, canV = dv > minV * 2;
  if ((!canU && !canV) || (depth > 1 && rnd() < 0.16)) { out.push([u0, u1, v0, v1]); return; }
  const splitU = canU && (!canV || du / minU > dv / minV * (0.6 + rnd() * 0.8));
  const f = 0.36 + rnd() * 0.28;
  if (splitU) { const m = u0 + du * f; subdiv(u0, m, v0, v1, minU, minV, rnd, out, depth + 1); subdiv(m, u1, v0, v1, minU, minV, rnd, out, depth + 1); }
  else { const m = v0 + dv * f; subdiv(u0, u1, v0, m, minU, minV, rnd, out, depth + 1); subdiv(u0, u1, m, v1, minU, minV, rnd, out, depth + 1); }
}
const mirrorZ = pts => pts.map(([x, z]) => [x, -z]);
const rectPts = (x, z, w, h, rot = 0) => { const c = Math.cos(rot), s = Math.sin(rot); return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]); };
const roundRect = (x, z, w, h, r, rot = 0) => {
  const p = [], c = Math.cos(rot), s = Math.sin(rot);
  const corners = [[w / 2 - r, -h / 2 + r, -Math.PI / 2], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI]];
  for (const [cx, cz, a0] of corners) for (let i = 0; i <= 5; i++) { const a = a0 + (Math.PI / 2) * i / 5; const a_ = cx + Math.cos(a) * r, b_ = cz + Math.sin(a) * r; p.push([x + a_ * c - b_ * s, z + a_ * s + b_ * c]); }
  return p;
};
export function canopyPoly(scale = 1, n = 96) {
  const p = [], [cx] = [4.25];
  for (let i = 0; i < n; i++) { const [x, z] = canopyOutline(TAU * i / n); p.push([cx + (x - cx) * scale, z * scale]); }
  return p;
}

function tint(rnd, base, amt = 0.035) {
  // small per-panel value / warmth shifts
  const v = (rnd() - 0.5) * 2 * amt, w = (rnd() - 0.5) * amt * 0.8;
  const c = parseInt(base.slice(1), 16), r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const f = x => Math.round(clamp(x / 255 + v, 0, 1) * 255);
  return `rgb(${f(r + w * 255)},${f(g)},${f(b - w * 255)})`;
}

function hatch(P, rnd, x, z, w, h, rot, { latches = true, label, flip = false } = {}) {
  const pts = roundRect(x, z, w, h, Math.min(w, h) * 0.18, rot);
  P.fill(pts, { color: tint(rnd, flip ? COL.grey : COL.white, 0.03), alpha: 0.9, rough: 0.36 + rnd() * 0.12 });
  P.seam(pts, { close: true, width: 0.006, depth: 0.16, grime: 0.5 });
  P.rivets(pts, { close: true, inset: 0.022, spacing: 0.06, r: 0.006, raised: false });
  if (latches) {
    const c = Math.cos(rot), s = Math.sin(rot);
    for (const k of [-0.3, 0.3]) {
      const lx = x + (k * w) * c - (h * 0.5 - 0.035) * -s * 0 - (-(h * 0.5 - 0.04)) * s, lz = z + (k * w) * s + (-(h * 0.5 - 0.04)) * c;
      const lp = rectPts(lx, lz, 0.05, 0.022, rot);
      P.fill(lp, { color: '#6c6f73', rough: 0.3, metal: 0.9, height: 0.42 });
    }
  }
}

export function paintTop(renderer, res = 4096) {
  const P = new Painter(res * 2, res, RECT, { base: COL.white, rough: 0.34 });
  const rnd = rng(20261);
  P.noise(P.C, { scale: 5, alpha: 0.5, op: 'multiply', seed: 3, lo: 0.9, hi: 1.0, tint: [255, 252, 246] });
  P.noise(P.R, { scale: 3, alpha: 0.45, op: 'source-over', seed: 9, lo: 0.2, hi: 0.62, tint: [0, 255, 0] });

  // ---- wing skin panels in (z, s) space, mirrored
  const wingPanels = []; subdiv(0.0, HALF_SPAN - 0.12, 0.035, 0.83, 0.42, 0.085, rng(11), wingPanels);
  const panelPolys = [];
  for (const [u0, u1, v0, v1] of wingPanels) {
    const pts = quad(wingPt, u0, u1, v0, v1, 8);
    panelPolys.push(pts, mirrorZ(pts));
  }
  // elevons + trailing edge strip
  for (const [a, b] of [[1.32, 2.75], [2.78, 4.15], [4.18, 5.45]]) { const pts = quad(wingPt, a, b, 0.845, 0.992, 8); panelPolys.push(pts, mirrorZ(pts)); }
  for (const pts of panelPolys) {
    P.fill(pts, { color: tint(rnd, COL.white, 0.04), alpha: 0.85, rough: 0.28 + rnd() * 0.16, roughAlpha: 0.6 });
  }
  // ---- fuselage panels in (x, r) space
  const fusPanels = []; subdiv(-8.5, 8.6, 0.1, 0.9, 0.46, 0.2, rng(23), fusPanels);
  const fusPolys = [];
  for (const [u0, u1, v0, v1] of fusPanels) { const pts = quad(fusPt, u0, u1, v0, v1, 8); fusPolys.push(pts, mirrorZ(pts)); }
  const spine = []; subdiv(-8.5, 8.6, -0.1, 0.1, 0.7, 1, rng(31), spine);
  for (const [u0, u1, v0, v1] of spine) fusPolys.push(quad(fusPt, u0, u1, v0, v1, 8));
  for (const pts of fusPolys) P.fill(pts, { color: tint(rnd, COL.white, 0.045), alpha: 0.92, rough: 0.26 + rnd() * 0.18, roughAlpha: 0.7 });

  // ---- colour blocking
  // burnt-orange leading edge band, wing and chine
  const bandW = z => { const az = Math.abs(z); return lerp(0.1, 0.46, sstep(0.55, 1.9, az)) * (1 - 0.35 * sstep(4.6, HALF_SPAN, az)); };
  const band = (sign, inner = 0, extra = 0) => {
    const a = [], b = [];
    for (let i = 0; i <= 120; i++) {
      const z = lerp(0.42, HALF_SPAN, i / 120), le = xLE(z);
      a.push([le + 0.02, z * sign]); b.push([le - (bandW(z) + extra) * (1 - inner), z * sign]);
    }
    return [...a, ...b.reverse()];
  };
  for (const sgn of [1, -1]) {
    P.fill(band(sgn), { color: COL.orange, alpha: 0.97, rough: 0.42 });
    // wing-tip block and trailing chevron
    P.fill(quad(wingPt, 5.2 * sgn, 5.75 * sgn, 0, 1, 10), { color: COL.orange, alpha: 0.97, rough: 0.42 });
    P.fill(quad(wingPt, 4.62 * sgn, 4.98 * sgn, 0.0, 0.84, 10), { color: COL.anti, alpha: 0.96, rough: 0.5 });
    P.fill(quad(wingPt, 4.5 * sgn, 4.535 * sgn, 0.0, 0.84, 10), { color: COL.gold, rough: 0.3, metal: 1 });
    // black pinstripe inside the band
    const pin = []; for (let i = 0; i <= 120; i++) { const z = lerp(0.6, 5.2, i / 120); pin.push([xLE(z) - bandW(z) - 0.035, z * sgn]); }
    P.stroke(pin, { color: COL.anti, width: 0.05, alpha: 0.95 }); P.stroke(pin.map(([x, z]) => [x - 0.045, z]), { color: COL.gold, width: 0.011, rough: 0.3, metal: 1 });
    // nacelle shoulder stripes
    P.fill(rectPts(-5.9, sgn * (NAC_Z + 0.83), 1.5, 0.09), { color: COL.orange, alpha: 0.95 });
    P.fill(rectPts(-5.9, sgn * (NAC_Z - 0.83), 1.5, 0.09), { color: COL.orange, alpha: 0.95 });
  }
  // dorsal spine stripe
  P.fill(quad(fusPt, -7.9, 1.9, -0.055, 0.055, 16), { color: COL.orange, alpha: 0.96, rough: 0.42 });
  P.fill(quad(fusPt, -7.9, 1.9, 0.06, 0.1, 16), { color: COL.anti, alpha: 0.95 });
  P.fill(quad(fusPt, -7.9, 1.9, -0.1, -0.06, 16), { color: COL.anti, alpha: 0.95 });
  P.fill(quad(fusPt, -7.9, 1.9, 0.108, 0.116, 16), { color: COL.gold, rough: 0.3, metal: 1 });
  P.fill(quad(fusPt, -7.9, 1.9, -0.116, -0.108, 16), { color: COL.gold, rough: 0.3, metal: 1 });
  // anti-glare panel ahead of the windscreen
  const ag = []; for (let i = 0; i <= 30; i++) { const x = lerp(6.0, 8.15, i / 30); ag.push([x, humpW(x) * 0.5 * (1 - sstep(7.3, 8.15, x) * 0.75)]); }
  const agPoly = [...ag, ...mirrorZ(ag).reverse()];
  P.fill(agPoly, { color: COL.anti, alpha: 0.97, rough: 0.82 });
  // canopy surround
  P.fill(canopyPoly(1.075), { color: COL.anti, alpha: 0.97, rough: 0.6 });
  P.stroke(canopyPoly(1.1), { color: COL.gold, width: 0.012, close: true, rough: 0.3, metal: 1 });
  // walkways (matte grey, gritty)
  for (const sgn of [1, -1]) {
    const wk = quad(fusPt, 1.3, 3.3, 0.7 * sgn, 0.85 * sgn, 10);
    P.fill(wk, { color: '#4a505a', alpha: 0.92, rough: 0.95 });
    P.stroke(wk, { color: COL.ink, width: 0.012, close: true, alpha: 0.8 });
  }

  // ---- panel lines + fasteners
  for (const pts of panelPolys) { P.seam(pts, { close: true, grime: 0.25 + rnd() * 0.5 }); P.rivets(pts, { close: true, inset: 0.024, spacing: 0.048, r: 0.0036 }); }
  for (const pts of fusPolys) { P.seam(pts, { close: true, grime: 0.25 + rnd() * 0.5 }); P.rivets(pts, { close: true, inset: 0.022, spacing: 0.042, r: 0.0036 }); }
  // control-surface gaps: deeper, wider
  for (const sgn of [1, -1]) {
    const hinge = []; for (let i = 0; i <= 60; i++) hinge.push(wingPt(lerp(1.32, 5.45, i / 60) * sgn, 0.84));
    P.seam(hinge, { width: 0.016, depth: 0.3, grime: 0.9 });
    for (const zc of [1.32, 2.765, 4.165, 5.45]) P.seam([wingPt(zc * sgn, 0.84), wingPt(zc * sgn, 1)], { width: 0.014, depth: 0.3, grime: 0.8 });
    // wing root joint
    const root = []; for (let i = 0; i <= 80; i++) root.push(fusPt(lerp(-8.4, 2.4, i / 80), 0.93 * sgn));
    P.seam(root, { width: 0.009, depth: 0.2, grime: 0.7 });
    P.rivets(root, { inset: 0.03, spacing: 0.045 }); P.rivets(root, { inset: -0.03, spacing: 0.045 });
  }
  P.seam(agPoly, { close: true, width: 0.005, depth: 0.08, grime: 0.2 });

  // ---- access hatches
  const hr = rng(77);
  const hatches = [[7.05, 0.26, 0.42, 0.2], [2.0, 0.42, 0.5, 0.26], [0.6, 0.5, 0.62, 0.3], [-0.9, 0.52, 0.4, 0.3], [-2.6, 0.5, 0.7, 0.28], [-4.6, 0.42, 0.5, 0.3], [-6.3, 0.34, 0.44, 0.22],
    [-1.5, 3.2, 0.7, 0.42], [-3.4, 3.9, 0.56, 0.34], [-2.9, 1.0, 0.5, 0.2], [-4.9, 4.6, 0.4, 0.26], [0.3, 1.5, 0.36, 0.22], [-5.6, 3.5, 0.6, 0.3], [-0.2, 2.3, 0.5, 0.26]];
  for (const [x, z, w, h] of hatches) for (const sgn of [1, -1]) hatch(P, hr, x, z * sgn, w, h, 0);
  // round fuel/service caps
  for (const [x, z, r] of [[-1.2, 0.95, 0.09], [-3.9, 2.9, 0.075], [1.4, 0.9, 0.06], [-5.3, 0.9, 0.07]]) for (const sgn of [1, -1]) {
    const c = []; for (let i = 0; i < 28; i++) c.push([x + Math.cos(TAU * i / 28) * r, z * sgn + Math.sin(TAU * i / 28) * r]);
    P.fill(c, { color: '#7c7f83', rough: 0.3, metal: 0.85, height: 0.44 });
    P.seam(c, { close: true, width: 0.005, depth: 0.2, grime: 0.8 });
    P.stroke(c.map(([a, b]) => [x + (a - x) * 1.45, z * sgn + (b - z * sgn) * 1.45]), { color: COL.red, width: 0.012, close: true, alpha: 0.85 });
    P.rivets(c.map(([a, b]) => [x + (a - x) * 0.72, z * sgn + (b - z * sgn) * 0.72]), { close: true, spacing: 0.04, r: 0.005 });
  }

  // ---- markings
  const T = (s, x, z, size, o = {}) => P.text(s, x, z, size, o);
  // big wing number (right wing), reads from behind/above
  T('212', -3.35, 3.35, 0.92, { rot: Math.PI / 2, color: '#2b2d31', wear: 0.5, seed: 4, stretch: 0.92 });
  // unit emblem (left wing): evening star over a horizon
  emblem(P, -3.3, -3.4, 0.62);
  T('VESPER', 2.5, 0.905 * humpW(2.5) + 0.18, 0.17, { color: COL.ink, wear: 0.3, seed: 2 });
  T('VESPER', 2.5, -(0.905 * humpW(2.5) + 0.18), 0.17, { color: COL.ink, wear: 0.3, seed: 3 });
  T('VX-212', -6.6, 0.0, 0.2, { color: COL.white, wear: 0.4, seed: 5 });
  for (const sgn of [1, -1]) {
    T('NO STEP', -6.75, sgn * 3.4, 0.11, { color: COL.red, wear: 0.35, seed: 6 + sgn });
    T('NO STEP', -7.0, sgn * 4.75, 0.09, { color: COL.red, wear: 0.35, seed: 9 + sgn });
    T('NO STEP', -0.3, sgn * 3.05, 0.09, { color: COL.ink, wear: 0.35, seed: 12 + sgn, rot: -0.98 * sgn });
    // rescue arrow + text near the canopy
    const ax = 5.55, az = sgn * 0.74;
    const ar = [[0, -0.2], [0.1, -0.02], [0.04, -0.02], [0.04, 0.2], [-0.04, 0.2], [-0.04, -0.02], [-0.1, -0.02]].map(([a, b]) => [ax + a, az - b * sgn * 0.9 + sgn * 0.02]);
    P.fill(ar, { color: COL.yellow, alpha: 0.95 }); P.stroke(ar, { color: COL.ink, width: 0.008, close: true });
    T('RESCUE', ax - 0.42, az + sgn * 0.02, 0.07, { color: COL.yellow, wear: 0.2, seed: 15 });
    // intake hazard chevrons on the wing ahead of each intake
    haz(P, 1.02, sgn * NAC_Z, 0.2, 1.36, 9);
    T('DANGER', 1.36, sgn * NAC_Z, 0.085, { color: COL.red, rot: Math.PI / 2, wear: 0.3, seed: 20 + sgn });
    T('INTAKE', 1.5, sgn * NAC_Z, 0.085, { color: COL.red, rot: Math.PI / 2, wear: 0.3, seed: 22 + sgn });
    // formation light strips
    for (const [x, z, w, h] of [[6.7, 0.47, 0.5, 0.05], [-5.2, 5.35, 0.7, 0.06], [-0.6, 1.05, 0.62, 0.055]]) {
      const fp = roundRect(x, sgn * z, w, h, 0.012);
      P.fill(fp, { color: '#c9cf9a', rough: 0.2, height: 0.58 }); P.stroke(fp, { color: '#3b3d3a', width: 0.008, close: true });
    }
    // walkway boundary dashes on the wing
    const wd = []; for (let i = 0; i <= 40; i++) wd.push(wingPt(sgn * lerp(1.4, 4.6, i / 40), 0.62));
    P.stroke(wd, { color: COL.ink, width: 0.012, alpha: 0.75, dash: [0.12, 0.08] });
    // tiny stencil data blocks next to hatches
    for (const [x, z] of [[2.0, 0.62], [0.6, 0.72], [-2.6, 0.74], [-1.5, 3.5], [-3.4, 4.16], [-5.6, 3.74], [7.05, 0.02], [-4.6, 0.65]]) microtext(P, hr, x - 0.2, sgn * z + (sgn > 0 ? 0 : -0.07), 0.42);
  }
  // nose data
  T('212', 7.55, 0, 0.1, { color: '#d8d6d0', wear: 0.2, seed: 30 });

  // ---- wear
  weather(P, rng(5150), { top: true });
  // heat staining and soot aft of the engines and between them
  for (const sgn of [1, -1]) for (let i = 0; i < 70; i++) {
    const z = sgn * (NAC_Z + (rnd() - 0.5) * 1.9), x0 = -5.6 - rnd() * 1.6, len = 0.7 + rnd() * 1.6;
    const g = P.C.createLinearGradient(x0, 0, x0 - len, 0);
    const warm = rnd() < 0.5;
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, warm ? 'rgba(94,58,30,0.16)' : 'rgba(26,24,24,0.2)'); g.addColorStop(1, 'rgba(18,17,18,0.3)');
    P.C.fillStyle = g; P.C.beginPath(); P.C.ellipse(x0 - len / 2, z, len / 2, 0.035 + rnd() * 0.11, 0, 0, TAU); P.C.fill();
  }
  for (let i = 0; i < 90; i++) {
    const z = (rnd() - 0.5) * 1.8, x0 = -6.4 - rnd() * 1.2, len = 0.5 + rnd() * 1.3;
    const g = P.C.createLinearGradient(x0, 0, x0 - len, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, rnd() < 0.4 ? 'rgba(70,48,30,0.2)' : 'rgba(15,15,16,0.26)');
    P.C.fillStyle = g; P.C.beginPath(); P.C.ellipse(x0 - len / 2, z, len / 2, 0.03 + rnd() * 0.09, 0, 0, TAU); P.C.fill();
  }
  // ---- cut-outs (alpha): cockpit opening
  P.C.save(); P.C.globalCompositeOperation = 'destination-out'; P.C.fillStyle = '#000'; P.C.globalAlpha = 1; P.path(P.C, canopyPoly(0.985)); P.C.fill(); P.C.restore();
  return P.bake(renderer, { normalStrength: 2.6 });
}

function emblem(P, x, z, r) {
  const c = P.C; c.save(); c.translate(x, z); c.rotate(-Math.PI / 2);
  c.globalAlpha = 0.93;
  c.fillStyle = COL.navy; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.strokeStyle = '#d8d6d0'; c.lineWidth = r * 0.07; c.beginPath(); c.arc(0, 0, r * 0.86, 0, TAU); c.stroke();
  // horizon arcs
  c.strokeStyle = COL.orange; c.lineWidth = r * 0.09;
  c.beginPath(); c.arc(0, r * 1.15, r * 1.05, Math.PI * 1.26, Math.PI * 1.74); c.stroke();
  c.lineWidth = r * 0.045; c.beginPath(); c.arc(0, r * 1.15, r * 0.86, Math.PI * 1.3, Math.PI * 1.7); c.stroke();
  // four-point star
  c.fillStyle = '#e8e4d8'; c.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = (i % 2 ? 0.1 : (i % 4 === 0 ? 0.56 : 0.3)) * r; c.lineTo(Math.cos(a) * rr, -r * 0.18 + Math.sin(a) * rr); }
  c.closePath(); c.fill();
  c.fillStyle = COL.orange; c.beginPath(); c.arc(r * 0.42, -r * 0.5, r * 0.06, 0, TAU); c.fill();
  // chips
  c.globalCompositeOperation = 'destination-out';
  const rnd = rng(99);
  for (let i = 0; i < 130; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, s = r * (0.004 + rnd() * rnd() * 0.035); c.beginPath(); c.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * (1 + rnd() * 2.5), s, rnd() * 3, 0, TAU); c.fill(); }
  c.restore();
}
function haz(P, x, z, w, h, n) {
  const c = P.C; c.save();
  c.beginPath(); c.rect(x - w / 2, z - h / 2, w, h); c.clip();
  c.fillStyle = COL.yellow; c.globalAlpha = 0.95; c.fillRect(x - w / 2, z - h / 2, w, h);
  c.strokeStyle = '#17181a'; c.lineWidth = h / n * 0.5;
  for (let i = -2; i <= n + 2; i++) { const zz = z - h / 2 + (i / n) * h; c.beginPath(); c.moveTo(x - w, zz - w); c.lineTo(x + w, zz + w); c.stroke(); }
  c.restore();
  P.stroke(rectPts(x, z, w, h), { color: '#17181a', width: 0.008, close: true });
}
function microtext(P, rnd, x, z, w) {
  const c = P.C; c.save(); c.fillStyle = COL.ink; c.globalAlpha = 0.78;
  for (let line = 0; line < 3; line++) {
    let cx = x; const end = x + w * (0.55 + rnd() * 0.45);
    while (cx < end) { const l = 0.012 + rnd() * 0.04; c.fillRect(cx, z + line * 0.024, l, 0.011); cx += l + 0.009; }
  }
  c.restore();
}

// chips, scuffs, streaks and grime shared by top and bottom
export function weather(P, rnd, { top = true } = {}) {
  const c = P.C;
  // paint chips along the leading edge showing primer then metal
  for (let i = 0; i < 1300; i++) {
    const sgn = rnd() < 0.5 ? 1 : -1, z = lerp(0.2, HALF_SPAN, Math.pow(rnd(), 0.8));
    const d = Math.pow(rnd(), 3.2) * 0.3, x = xLE(z) - d - 0.004, s = 0.0015 + rnd() * rnd() * rnd() * 0.012;
    const pts = []; const n = 6; const a0 = rnd() * 6;
    for (let k = 0; k < n; k++) { const a = a0 + TAU * k / n, rr = s * (0.5 + rnd()); pts.push([x + Math.cos(a) * rr * (1.4 + rnd() * 2), z * sgn + Math.sin(a) * rr]); }
    const metal = rnd() < 0.35;
    P.fill(pts, { color: metal ? COL.metal : COL.primer, alpha: 0.9, rough: metal ? 0.3 : 0.6, metal: metal ? 0.9 : 0, height: 0.46 });
  }
  // scattered chips at panel corners / random
  for (let i = 0; i < 1500; i++) {
    const x = lerp(-8.5, 8.6, rnd()), z = (rnd() - 0.5) * 11.4, s = 0.002 + rnd() * rnd() * 0.01;
    c.fillStyle = rnd() < 0.5 ? 'rgba(120,122,122,0.7)' : 'rgba(60,58,54,0.5)';
    c.beginPath(); c.ellipse(x, z, s * (1 + rnd() * 3), s, rnd() * 3, 0, TAU); c.fill();
  }
  // airflow grime streaks running aft
  for (let i = 0; i < 2400; i++) {
    const x0 = lerp(-8, 8.3, rnd()), z = (rnd() - 0.5) * 11.4, len = 0.15 + rnd() * rnd() * 1.6, wd = 0.004 + rnd() * 0.02;
    const dark = rnd() < 0.72;
    const g = c.createLinearGradient(x0, 0, x0 - len, 0);
    const a = 0.03 + rnd() * (top ? 0.1 : 0.14);
    g.addColorStop(0, dark ? `rgba(46,42,36,${a})` : `rgba(255,253,248,${a * 0.9})`); g.addColorStop(1, 'rgba(46,42,36,0)');
    c.fillStyle = g; c.beginPath(); c.ellipse(x0 - len / 2, z, len / 2, wd, 0, 0, TAU); c.fill();
  }
  // fine random scratches
  c.save(); c.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const x = lerp(-8.5, 8.6, rnd()), z = (rnd() - 0.5) * 11.4, len = 0.02 + rnd() * rnd() * 0.3, a = (rnd() - 0.5) * 0.9 + (rnd() < 0.15 ? 1.4 : 0);
    c.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(40,40,40,0.14)'; c.lineWidth = 0.0025 + rnd() * 0.003;
    c.beginPath(); c.moveTo(x, z); c.lineTo(x - Math.cos(a) * len, z + Math.sin(a) * len); c.stroke();
  }
  c.restore();
  // roughness breakup: smudges and matte patches
  const R = P.R;
  for (let i = 0; i < 900; i++) {
    const x = lerp(-8.5, 8.6, rnd()), z = (rnd() - 0.5) * 11.4, s = 0.03 + rnd() * rnd() * 0.5;
    R.fillStyle = `rgba(0,${Math.round((0.2 + rnd() * 0.6) * 255)},0,${0.06 + rnd() * 0.14})`;
    R.beginPath(); R.ellipse(x, z, s * (1.5 + rnd() * 3), s * 0.6, (rnd() - 0.5) * 0.5, 0, TAU); R.fill();
  }
  // large-scale grime, heavier toward the tail
  const g = c.createLinearGradient(9, 0, -9, 0);
  g.addColorStop(0, 'rgba(60,54,46,0)'); g.addColorStop(0.6, 'rgba(60,54,46,0.03)'); g.addColorStop(1, 'rgba(50,44,38,0.16)');
  c.fillStyle = g; c.fillRect(-9.3, -6, 18.6, 12);
  P.noise(P.C, { scale: 9, alpha: 0.35, op: 'multiply', seed: 21, lo: 0.84, hi: 1.0, tint: [255, 250, 240], stretch: [3, 1] });
  P.noise(P.C, { scale: 1.4, alpha: 0.3, op: 'multiply', seed: 5, lo: 0.9, hi: 1.0, stretch: [4, 1] });
  P.noise(P.H, { scale: 0.6, alpha: 0.05, op: 'source-over', seed: 8, lo: 0, hi: 1 });
}

export function paintBottom(renderer, res = 4096) {
  const P = new Painter(res * 2, res, RECT, { base: COL.grey, rough: 0.46 });
  const rnd = rng(8842);
  P.noise(P.C, { scale: 5, alpha: 0.5, op: 'multiply', seed: 13, lo: 0.88, hi: 1.0 });
  P.noise(P.R, { scale: 3, alpha: 0.45, op: 'source-over', seed: 19, lo: 0.3, hi: 0.7, tint: [0, 255, 0] });
  const panels = []; subdiv(0.0, HALF_SPAN - 0.12, 0.03, 0.83, 0.6, 0.12, rng(41), panels);
  const polys = [];
  for (const [u0, u1, v0, v1] of panels) { const pts = quad(wingPt, u0, u1, v0, v1, 8); polys.push(pts, mirrorZ(pts)); }
  for (const [a, b] of [[1.32, 2.75], [2.78, 4.15], [4.18, 5.45]]) { const pts = quad(wingPt, a, b, 0.845, 0.992, 8); polys.push(pts, mirrorZ(pts)); }
  const fp = []; subdiv(-8.5, 8.6, 0.0, 0.94, 0.7, 0.3, rng(43), fp);
  for (const [u0, u1, v0, v1] of fp) { const pts = quad((x, r) => [x, r * humpW(x) * 1.04], u0, u1, v0, v1, 8); polys.push(pts, mirrorZ(pts)); }
  for (const pts of polys) P.fill(pts, { color: tint(rnd, COL.grey, 0.04), alpha: 0.9, rough: 0.36 + rnd() * 0.2, roughAlpha: 0.7 });
  // orange wraps under the leading edge
  for (const sgn of [1, -1]) {
    const a = [], b = [];
    for (let i = 0; i <= 120; i++) { const z = lerp(0.42, HALF_SPAN, i / 120), le = xLE(z); a.push([le + 0.02, z * sgn]); b.push([le - lerp(0.06, 0.2, sstep(0.55, 1.9, z)), z * sgn]); }
    P.fill([...a, ...b.reverse()], { color: COL.orange, alpha: 0.97, rough: 0.42 });
    P.fill(quad(wingPt, 5.2 * sgn, 5.75 * sgn, 0, 1, 10), { color: COL.orange, alpha: 0.97, rough: 0.42 });
  }
  for (const pts of polys) { P.seam(pts, { close: true, grime: 0.4 + rnd() * 0.5, color: '#1c1d1f' }); P.rivets(pts, { close: true, inset: 0.028, spacing: 0.07, color: '#3c3e42' }); }
  for (const sgn of [1, -1]) {
    const hinge = []; for (let i = 0; i <= 60; i++) hinge.push(wingPt(lerp(1.32, 5.45, i / 60) * sgn, 0.84));
    P.seam(hinge, { width: 0.016, depth: 0.3, grime: 0.9 });
  }
  const hr = rng(771);
  for (const [x, z, w, h] of [[7.0, 0.2, 0.4, 0.2], [2.4, 0.6, 0.6, 0.3], [0.2, 0.6, 0.5, 0.36], [-5.0, 0.55, 0.7, 0.34], [-6.6, 0.4, 0.5, 0.26], [-0.6, 3.4, 0.6, 0.36], [-4.6, 4.2, 0.5, 0.3], [-5.4, 1.9, 0.9, 0.5], [0.1, 1.9, 0.5, 0.3]])
    for (const sgn of [1, -1]) hatch(P, hr, x, z * sgn, w, h, 0, { flip: true });
  // markings (mirrored so they read from below)
  const T = (s, x, z, size, o = {}) => P.text(s, x, z, size, { mirror: false, ...o });
  P.C.save();
  T('212', -3.4, -3.4, 0.95, { rot: Math.PI / 2, color: '#26282b', wear: 0.5, seed: 44, mirror: true });
  T('VX', -3.4, 3.4, 0.95, { rot: Math.PI / 2, color: '#26282b', wear: 0.5, seed: 45, mirror: true });
  P.C.restore();
  for (const sgn of [1, -1]) {
    T('JACK', -4.3, sgn * 2.6, 0.06, { color: COL.yellow, mirror: true, seed: 50 });
    for (const [x, z] of [[2.4, 0.84], [0.2, 0.86], [-5.0, 0.82], [-0.6, 3.66], [-4.6, 4.44]]) microtext(P, hr, x - 0.2, sgn * z + (sgn > 0 ? 0 : -0.07), 0.4);
    // hardpoint plates
    for (const [x, z] of [[-1.6, 3.9], [-3.2, 4.7]]) { const pp = roundRect(x, sgn * z, 0.9, 0.16, 0.03); P.fill(pp, { color: '#55585c', rough: 0.4, metal: 0.6, height: 0.56 }); P.seam(pp, { close: true }); P.rivets(pp, { close: true, inset: 0.02, spacing: 0.05 }); }
  }
  weather(P, rng(6160), { top: false });
  // oily streaks behind bays
  // ---- cut-outs: gear bays
  P.C.save(); P.C.globalCompositeOperation = 'destination-out'; P.C.fillStyle = '#000'; P.C.globalAlpha = 1;
  for (const b of bayRects()) { P.path(P.C, roundRect(b.x, b.z, b.w, b.h, 0.04)); P.C.fill(); }
  P.C.restore();
  return P.bake(renderer, { normalStrength: 2.6 });
}

export function bayRects() {
  return [
    { x: GEAR.nose.x - 0.35, z: 0, w: 1.75, h: 0.46, name: 'nose' },
    { x: GEAR.main.x - 0.55, z: GEAR.main.z, w: 2.5, h: 0.86, name: 'mainR' },
    { x: GEAR.main.x - 0.55, z: -GEAR.main.z, w: 2.5, h: 0.86, name: 'mainL' },
  ];
}
