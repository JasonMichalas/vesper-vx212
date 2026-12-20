// Shape of the hero fighter "VESPER" — an original blended delta.
// Axes: +x nose, +y up, +z right wing. Units: metres. Length 18 m.
// The airframe is a pair of height fields (top, bottom) over the planform, so the
// fuselage, chines and wing roots are one continuous compound-curved surface.
import { curve, clamp, sstep } from '../core/util.js';

export const NOSE = 9, TAIL = -8.7, HALF_SPAN = 5.75;
export const NAC_Z = 1.9;          // nacelle centreline
export const FIN_Z = 2.95;         // fin root

const leC = curve([[0, 9], [0.05, 8.86], [0.14, 8.5], [0.3, 7.78], [0.5, 6.7], [0.72, 5.4], [0.93, 4.1], [1.12, 3.05], [1.4, 2.15], [1.95, 1.1], [3.0, -0.72], [4.4, -3.1], [5.45, -4.9], [5.75, -5.45]]);
const teC = curve([[0, -8.7], [0.5, -8.66], [0.78, -8.45], [1.02, -7.85], [1.3, -7.62], [2.6, -7.5], [4.2, -7.15], [5.75, -6.72]]);
export const xLE = z => leC(Math.abs(z));
export const xTE = z => teC(Math.abs(z));

// planform half-width at station x (inverse of the leading edge), tabulated
const EDGE_N = 512, edgeTab = new Float32Array(EDGE_N + 1);
for (let i = 0; i <= EDGE_N; i++) {
  const x = TAIL + (NOSE - TAIL) * i / EDGE_N;
  let lo = 0, hi = HALF_SPAN;
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (leC(m) > x) lo = m; else hi = m; }
  edgeTab[i] = (lo + hi) / 2;
}
export function zEdge(x) {
  const f = clamp((x - TAIL) / (NOSE - TAIL)) * EDGE_N, i = Math.min(EDGE_N - 1, Math.floor(f));
  return edgeTab[i] + (edgeTab[i + 1] - edgeTab[i]) * (f - i);
}

const capW = curve([[-9, 0.5], [-7.6, 0.86], [-5, 1.14], [-1, 1.3], [2, 1.26], [4, 1.1], [6, 0.9], [9, 0.4]]);
const HtC = curve([[-9, 0.1], [-8, 0.26], [-6, 0.5], [-3, 0.74], [0, 0.93], [2.3, 1.03], [3.3, 1.0], [4.8, 0.86], [6.2, 0.66], [7.4, 0.44], [8.3, 0.22], [8.75, 0.09], [9, 0]]);
const HbC = curve([[-9, 0.08], [-7.6, 0.32], [-5, 0.54], [-1, 0.66], [3, 0.64], [5.8, 0.52], [7.4, 0.36], [8.3, 0.19], [8.75, 0.08], [9, 0]]);

export function humpW(x) { const e = zEdge(x) * 0.985, c = capW(x); const k = 0.12, h = clamp(0.5 + 0.5 * (c - e) / k); return e * h + c * (1 - h) - k * h * (1 - h); }
const fTop = r => r >= 1 ? 0 : Math.pow(1 - Math.pow(r, 2.3), 1.55);
const fBot = r => r >= 1 ? 0 : Math.pow(1 - Math.pow(r, 3.4), 1.7);
const naca = s => 5 * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s * s * s - 0.1036 * s * s * s * s);

export const yRef = (x, z) => -0.2 + 0.04 * Math.abs(z);

// half thickness of the wing/body lens at (x,z)
export function wingHalf(x, z) {
  const az = Math.abs(z), le = leC(az), te = teC(az), c = le - te;
  const s = clamp((le - x) / c);
  let t = Math.min(0.052 * c, 0.4);
  const tipR = 0.16;
  if (az > HALF_SPAN - tipR) { const q = (az - (HALF_SPAN - tipR)) / tipR; t *= Math.sqrt(Math.max(0, 1 - q * q)); }
  return t * naca(s);
}
// fairing hump under each nacelle
export function nacFair(x, z) {
  const r = Math.abs(Math.abs(z) - NAC_Z) / 0.98;
  if (r >= 1) return 0;
  const a = 0.52 * sstep(0.9, -1.0, x) * sstep(-8.0, -6.6, x);
  const g = 1 - r * r;
  return a * g * g;
}
export function yTop(x, z) {
  const az = Math.abs(z);
  return yRef(x, z) + wingHalf(x, z) + 1.2 * HtC(x) * fTop(az / humpW(x)) + nacFair(x, z);
}
export function yBot(x, z) {
  const az = Math.abs(z);
  return yRef(x, z) - wingHalf(x, z) * 0.85 - 1.12 * HbC(x) * fBot(az / (humpW(x) * 1.04));
}

// canopy outline (closed curve in plan), theta 0 = front
export const CANOPY = { cx: 4.25, ax: 1.8, b: 0.6 };
export function canopyOutline(th) {
  const c = Math.cos(th), s = Math.sin(th);
  const sp = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
  const x = CANOPY.cx + CANOPY.ax * sp(c, 0.92);
  const z = CANOPY.b * (1 - 0.2 * c) * sp(s, 0.8);
  return [x, z];
}
// signed "radius" of a point relative to the canopy outline (1 = on outline)
export function canopyR(x, z) {
  const c = (x - CANOPY.cx) / CANOPY.ax;
  if (Math.abs(c) >= 1) return 9;
  const half = CANOPY.b * (1 - 0.2 * c) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(c), 1 / 0.92 * 2)), 0.4);
  return half <= 0 ? 9 : Math.abs(z) / half;
}

// nacelle cross-section along its length: centre y, half width, half height, squareness
const nY = curve([[-8.9, 0.36], [-3, 0.36], [-0.6, 0.44], [0.75, 0.53]]);
const nW = curve([[-8.9, 0.47], [-8.2, 0.55], [-6.5, 0.63], [-2, 0.64], [0, 0.6], [0.75, 0.56]]);
const nH = curve([[-8.9, 0.47], [-8.2, 0.55], [-6.5, 0.63], [-2, 0.62], [0, 0.5], [0.75, 0.43]]);
const nP = curve([[-8.9, 2], [-3, 2], [-0.5, 2.6], [0.75, 3.6]]);
export const NAC = { x0: -8.9, x1: 0.75, y: nY, w: nW, h: nH, p: nP };

export const GEAR = { nose: { x: 5.35, z: 0 }, main: { x: -2.3, z: 2.55 }, groundY: -2.42 };
