// Twin canted fins with painted markings and a rudder line.
import * as THREE from 'three';
import { FIN_Z, yTop } from './shape.js';
import { Painter } from './painter.js';
import { COL } from './paint_body.js';
import { rng, lerp, TAU } from '../core/util.js';
import { mesh, merge, cyl, put, M } from '../core/geo.js';

const H = 2.55, CANT = 0.4;
const LE = h => lerp(-4.5, -7.05, Math.pow(h / H, 0.92));     // swept leading edge
const TE = h => lerp(-8.05, -8.35, h / H);
const RECT = { x0: -8.5, x1: -4.3, y0: 0, y1: 2.7 };

function paintFin(renderer, mirror, seed) {
  const P = new Painter(2048, 2048, RECT, { base: COL.white, rough: 0.34 });
  const rnd = rng(seed), Y = h => RECT.y1 - h - 0.05; // canvas y for height h (up = up)
  P.noise(P.C, { scale: 4, alpha: 0.5, op: 'multiply', seed, lo: 0.9, hi: 1 });
  P.noise(P.R, { scale: 3, alpha: 0.45, op: 'source-over', seed: seed + 2, lo: 0.2, hi: 0.6, tint: [0, 255, 0] });
  const pt = (h, s) => [lerp(LE(h), TE(h), s), Y(h)];
  const quad = (h0, h1, s0, s1) => { const p = []; for (let i = 0; i <= 8; i++) p.push(pt(lerp(h0, h1, i / 8), s0)); for (let i = 8; i >= 0; i--) p.push(pt(lerp(h0, h1, i / 8), s1)); return p; };
  const hs = [0, 0.55, 1.1, 1.65, 2.15, H], ss = [0, 0.3, 0.68, 1], polys = [];
  for (let i = 0; i < hs.length - 1; i++) for (let j = 0; j < ss.length - 1; j++) polys.push(quad(hs[i], hs[i + 1], ss[j], ss[j + 1]));
  for (const p of polys) P.fill(p, { color: `rgb(${224 + rnd() * 10 | 0},${222 + rnd() * 10 | 0},${216 + rnd() * 10 | 0})`, alpha: 0.9, rough: 0.26 + rnd() * 0.18, roughAlpha: 0.7 });
  // orange cap, leading-edge band, pinstripe
  P.fill(quad(2.15, H + 0.1, -0.05, 1.05), { color: COL.orange, rough: 0.42 });
  P.fill(quad(0, 2.15, -0.05, 0.085), { color: COL.orange, rough: 0.42 });
  P.fill(quad(2.07, 2.11, 0, 1), { color: COL.ink });
  for (const p of polys) { P.seam(p, { close: true, grime: 0.3 + rnd() * 0.5 }); P.rivets(p, { close: true, inset: 0.026, spacing: 0.06 }); }
  { const hinge = []; for (let i = 0; i <= 20; i++) hinge.push(pt(lerp(0.12, 2.1, i / 20), 0.68)); P.seam(hinge, { width: 0.014, depth: 0.3, grime: 0.9 }); }
  const T = (s, x, y, size, o = {}) => P.text(s, x, y, size, { mirror, ...o });
  T('212', -6.95, Y(1.08), 0.46, { color: '#26282b', wear: 0.4, seed: seed + 3 });
  T('VX', -6.75, Y(1.68), 0.24, { color: '#26282b', wear: 0.4, seed: seed + 4 });
  T('VESPER SQN', -6.75, Y(0.62), 0.07, { color: COL.ink, wear: 0.3, seed: seed + 5 });
  // small emblem disc
  { const c = P.C, x = -5.75, y = Y(0.5), r = 0.16; c.save(); c.globalAlpha = 0.93; c.fillStyle = COL.navy; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.strokeStyle = '#d8d6d0'; c.lineWidth = r * 0.08; c.beginPath(); c.arc(x, y, r * 0.85, 0, TAU); c.stroke(); c.fillStyle = '#e8e4d8'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = (i % 2 ? 0.12 : (i % 4 === 0 ? 0.62 : 0.34)) * r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.fill(); c.restore(); }
  // formation strip
  { const p = quad(0.3, 0.36, 0.2, 0.55); P.fill(p, { color: '#c9cf9a', rough: 0.2, height: 0.58 }); P.stroke(p, { color: '#3b3d3a', width: 0.008, close: true }); }
  // wear
  for (let i = 0; i < 600; i++) { const h = rnd() * H, d = Math.pow(rnd(), 3) * 0.25, s = 0.002 + rnd() * rnd() * 0.01, x = LE(h) - d - 0.01, y = Y(h); const pts = []; for (let k = 0; k < 6; k++) { const a = TAU * k / 6; pts.push([x + Math.cos(a) * s * (1 + rnd() * 2), y + Math.sin(a) * s]); } const m = rnd() < 0.35; P.fill(pts, { color: m ? COL.metal : COL.primer, rough: m ? 0.3 : 0.6, metal: m ? 0.9 : 0, height: 0.46 }); }
  for (let i = 0; i < 500; i++) { const x0 = lerp(-8.3, -4.6, rnd()), y = rnd() * 2.7, len = 0.1 + rnd() * rnd(); const gr = P.C.createLinearGradient(x0, 0, x0 - len, 0); gr.addColorStop(0, `rgba(46,42,36,${0.04 + rnd() * 0.1})`); gr.addColorStop(1, 'rgba(46,42,36,0)'); P.C.fillStyle = gr; P.C.beginPath(); P.C.ellipse(x0 - len / 2, y, len / 2, 0.004 + rnd() * 0.016, 0, 0, TAU); P.C.fill(); }
  P.noise(P.C, { scale: 5, alpha: 0.3, op: 'multiply', seed: seed + 9, lo: 0.86, hi: 1, stretch: [3, 1] });
  return P.bake(renderer, { normalStrength: 2.4 });
}

function finGeometry() {
  // two faces (groups 0: +z face, 1: -z face) sharing the rounded leading edge
  const NH = 28, NS = 36, pos = [], uv = [], idxA = [], idxB = [];
  const naca = s => 5 * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s * s * s - 0.1036 * s * s * s * s);
  const vid = (f, i, j) => f * (NH + 1) * (NS + 1) + i * (NS + 1) + j;
  for (const f of [0, 1]) for (let i = 0; i <= NH; i++) {
    const h = H * i / NH, capK = i === NH ? 0.0 : (h > H - 0.05 ? 0.6 : 1), t = lerp(0.2, 0.07, h / H) * capK;
    for (let j = 0; j <= NS; j++) {
      const s = Math.pow(j / NS, 1.7), x = lerp(LE(h), TE(h), s), th = t * naca(s) + (j === 0 ? 0 : 0);
      pos.push(x, h - 0.18, (f === 0 ? 1 : -1) * th);
      uv.push((x - RECT.x0) / (RECT.x1 - RECT.x0), (RECT.y1 - h - 0.05 - RECT.y0) / (RECT.y1 - RECT.y0));
    }
  }
  for (let i = 0; i < NH; i++) for (let j = 0; j < NS; j++) {
    let a = vid(0, i, j), b = vid(0, i, j + 1), c = vid(0, i + 1, j), d = vid(0, i + 1, j + 1);
    idxA.push(a, c, b, b, c, d);
    a = vid(1, i, j); b = vid(1, i, j + 1); c = vid(1, i + 1, j); d = vid(1, i + 1, j + 1);
    idxB.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...idxA, ...idxB]); g.addGroup(0, idxA.length, 0); g.addGroup(idxA.length, idxB.length, 1);
  g.computeVertexNormals();
  // weld normals along the leading edge and tip so the edge reads rounded
  const n = g.attributes.normal;
  const weld = (a, b) => { const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); };
  for (let i = 0; i <= NH; i++) weld(vid(0, i, 0), vid(1, i, 0));
  for (let j = 0; j <= NS; j++) weld(vid(0, NH, j), vid(1, NH, j));
  return g;
}

export function build(renderer, api) {
  const g = new THREE.Group(); g.name = 'fins'; api.group.add(g);
  const geo = finGeometry();
  const mat = t => new THREE.MeshPhysicalMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.ormMap, metalnessMap: t.ormMap, roughness: 1, metalness: 1, clearcoat: 0.5, clearcoatRoughness: 0.14 });
  const tA = paintFin(renderer, false, 610), tB = paintFin(renderer, true, 620);
  const lights = [];
  for (const side of [1, -1]) {
    const f = mesh(geo, [mat(tA), mat(tB)]);
    f.position.set(0, yTop(-6.2, side * FIN_Z) + 0.02, side * FIN_Z);
    f.rotation.x = side * CANT;
    g.add(f);
    // root fairing and tip light
    const fair = mesh(merge([put(new THREE.SphereGeometry(1, 20, 12), { p: [-6.3, yTop(-6.3, side * FIN_Z) + 0.01, side * FIN_Z], s: [1.9, 0.07, 0.14] })]), M.std(0xdedcd6, 0.4, 0)); g.add(fair);
    const tip = new THREE.Vector3(TE(H) + 0.02, H - 0.3, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), side * CANT).add(f.position);
    const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const l = mesh(new THREE.SphereGeometry(0.035, 12, 10), lm, { cast: false, recv: false }); l.position.copy(tip); g.add(l); lights.push(lm);
    g.add(mesh(cyl(0.012, 0.004, 0.3, { p: [tip.x - 0.12, tip.y + 0.06, tip.z] }, 8), M.std(0x222325, 0.5, 0.6)));
  }
  return { update(t) { const on = (t % 1.4) < 0.07 ? 1 : 0; for (const m of lights) m.color.setRGB(0.4 + on * 60, 0.4 + on * 60, 0.4 + on * 60); } };
}
