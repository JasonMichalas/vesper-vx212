// Airframe skin: one welded mesh, top and bottom groups sharing leading-edge vertices.
import * as THREE from 'three';
import { xLE, xTE, yTop, yBot, HALF_SPAN, NAC_Z } from './shape.js';

export const UVR = { x0: -9.3, x1: 9.3, z0: -6, z1: 6 };   // planform → uv
export const uvOf = (x, z) => [(x - UVR.x0) / (UVR.x1 - UVR.x0), (z - UVR.z0) / (UVR.z1 - UVR.z0)];

function stations() {
  // spanwise stations, denser on the fuselage, chines and nacelles
  const out = [];
  const dens = z => 1 + 5.5 * Math.exp(-z * z / 1.2) + 2.5 * Math.exp(-Math.pow((z - NAC_Z) / 0.7, 2)) + 5 * Math.exp(-Math.pow((z - HALF_SPAN) / 0.22, 2));
  const N = 4000; let acc = 0; const cum = [0];
  for (let i = 1; i <= N; i++) { const z = HALF_SPAN * (i - 0.5) / N; acc += dens(z); cum.push(acc); }
  const M = 150;
  let k = 0;
  for (let j = 0; j <= M; j++) {
    const target = acc * j / M;
    while (k < N && cum[k + 1] < target) k++;
    const f = k >= N ? 0 : (target - cum[k]) / (cum[k + 1] - cum[k]);
    out.push(HALF_SPAN * Math.min(N, k + f) / N);
  }
  out[0] = 0; out[M] = HALF_SPAN;
  const full = [];
  for (let j = M; j > 0; j--) full.push(-out[j]);
  for (let j = 0; j <= M; j++) full.push(out[j]);
  return full;
}

export function buildBodyGeometry() {
  const zs = stations(), NZ = zs.length, NC = 240;
  const pos = [], uv = [], idx = [];
  const sOf = i => { const u = i / NC; const a = 0.5 * (1 - Math.cos(Math.PI * u)); return 0.55 * a + 0.45 * u * u * (3 - 2 * u) * 1 + 0 * u; };
  const topI = (i, j) => j * (NC + 1) + i;
  const nTop = NZ * (NC + 1);
  const botI = (i, j) => i === 0 ? topI(0, j) : nTop + j * NC + (i - 1);
  for (let j = 0; j < NZ; j++) {
    const z = zs[j], le = xLE(z), te = xTE(z);
    for (let i = 0; i <= NC; i++) {
      const x = le + (te - le) * sOf(i);
      pos.push(x, yTop(x, z), z); uv.push(...uvOf(x, z));
    }
  }
  for (let j = 0; j < NZ; j++) {
    const z = zs[j], le = xLE(z), te = xTE(z);
    for (let i = 1; i <= NC; i++) {
      const x = le + (te - le) * sOf(i);
      pos.push(x, yBot(x, z), z); uv.push(...uvOf(x, z));
    }
  }
  const topIdx = [], botIdx = [];
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NC; i++) {
    const a = topI(i, j), b = topI(i + 1, j), c = topI(i + 1, j + 1), d = topI(i, j + 1);
    topIdx.push(a, b, d, b, c, d);
    const e = botI(i, j), f = botI(i + 1, j), g = botI(i + 1, j + 1), h = botI(i, j + 1);
    botIdx.push(e, h, f, f, h, g);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...topIdx, ...botIdx]);
  g.addGroup(0, topIdx.length, 0);
  g.addGroup(topIdx.length, botIdx.length, 1);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
