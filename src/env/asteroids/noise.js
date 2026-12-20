// Deterministic 3D noise for building rock shapes on the CPU.
import { rng } from '../../core/util.js';

export function makeNoise(seed = 1) {
  const r = rng(seed), P = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const G = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, 0, -1, 1, -1, 1, 0, 0, -1, -1];
  const gd = (h, x, y, z) => { const k = (h & 15) * 3; return G[k] * x + G[k + 1] * y + G[k + 2] * z; };
  // gradient noise, roughly [-1, 1]
  function n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10), w = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
    const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    const a = gd(P[AA], xf, yf, zf), b = gd(P[BA], xf - 1, yf, zf), c = gd(P[AB], xf, yf - 1, zf), d = gd(P[BB], xf - 1, yf - 1, zf);
    const e = gd(P[AA + 1], xf, yf, zf - 1), f = gd(P[BA + 1], xf - 1, yf, zf - 1), g = gd(P[AB + 1], xf, yf - 1, zf - 1), h = gd(P[BB + 1], xf - 1, yf - 1, zf - 1);
    const l1 = a + (b - a) * u, l2 = c + (d - c) * u, l3 = e + (f - e) * u, l4 = g + (h - g) * u;
    const m1 = l1 + (l2 - l1) * v, m2 = l3 + (l4 - l3) * v;
    return (m1 + (m2 - m1) * w) * 1.05;
  }
  function fbm(x, y, z, oct = 4, lac = 2.03, gain = 0.5) {
    let a = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * n3(x, y, z); n += a; a *= gain; x = x * lac + 17.3; y = y * lac + 9.1; z = z * lac + 4.7; }
    return s / n;
  }
  // ridged multifractal, [0, 1]
  function ridged(x, y, z, oct = 4, lac = 2.07, gain = 0.5) {
    let a = 1, s = 0, n = 0, prev = 1;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(n3(x, y, z)); v *= v;
      s += a * v * prev; n += a; prev = v; a *= gain; x = x * lac + 31.7; y = y * lac + 5.3; z = z * lac + 11.9;
    }
    return s / n;
  }
  // cellular: writes F1, F2 and the id of the nearest cell into out
  const out = [0, 0, 0];
  function worley(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let f1 = 9, f2 = 9, id = 0;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j, cz = zi + k;
      const h = P[P[P[cx & 255] + (cy & 255)] + (cz & 255)], h2 = P[h + 71], h3 = P[h2 + 113];
      const dx = cx + h / 255 - x, dy = cy + h2 / 255 - y, dz = cz + h3 / 255 - z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < f1) { f2 = f1; f1 = d; id = h; } else if (d < f2) f2 = d;
    }
    out[0] = Math.sqrt(f1); out[1] = Math.sqrt(f2); out[2] = id / 255;
    return out;
  }
  return { n3, fbm, ridged, worley };
}
