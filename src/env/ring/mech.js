// The concentric mechanisms around the core: gimbals, gear annuli, tilted great
// rings carrying enamel globes, armatures, a fixed stator with buttresses.
// Everything is built around a local Y axis; the root maps Y to the ring's z axis.
import * as THREE from 'three';
import { merge, put, box, cyl } from '../../core/geo.js';
import { TAU } from '../../core/util.js';

// hard-edged lathe around Y from strips [[r0,y0,v0],[r1,y1,v1]]; u repeats uRep times
function lathe(strips, segs, uRep = 1) {
  const pos = [], uv = [], idx = [];
  for (const [[r0, y0, v0], [r1, y1, v1]] of strips) {
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = i / segs * TAU, c = Math.cos(a), s = Math.sin(a);
      pos.push(r0 * c, y0, r0 * s, r1 * c, y1, r1 * s); uv.push(uRep * i / segs, v0, uRep * i / segs, v1);
    }
    for (let i = 0; i < segs; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; };

// an ornate ring: rectangular section (radial t, axial w) with lips; all four faces carry the limb tile
function ring(M, { R, w, t, lip, segs = 192, innerMat, rows = 1 }) {
  const ri = R - t / 2, ro = R + t / 2, h = w / 2, b = lip ?? Math.min(w, t) * 0.09, g = new THREE.Group();
  const nO = Math.max(4, Math.round(TAU * ro / (w - 6 * b))), nS = Math.max(4, Math.round(TAU * R / (t - 2 * b)));
  const faces = lathe([
    [[ro, h - 3 * b, 0], [ro, -h + 3 * b, 1]], [[ri, -h + 3 * b, 0], [ri, h - 3 * b, 1]],
  ], segs, nO);
  const sides = lathe([[[ri + b, h, 0], [ro - b, h, 1]], [[ro - b, -h, 0], [ri + b, -h, 1]]], segs, nS);
  const lipsS = [];
  for (const sy of [1, -1]) for (const [rr, sr] of [[ro, 1], [ri, -1]]) {
    const pts = [[rr - sr * b, sy * h], [rr + sr * b * 0.2, sy * h], [rr + sr * b, sy * (h - b)], [rr + sr * b, sy * (h - 2.2 * b)], [rr, sy * (h - 3 * b)]];
    for (let i = 0; i < pts.length - 1; i++) { const A = pts[i], B = pts[i + 1]; lipsS.push(sy * sr > 0 ? [[A[0], A[1], 0.02], [B[0], B[1], 0.03]] : [[B[0], B[1], 0.02], [A[0], A[1], 0.03]]); }
  }
  // outer face and sides carry the bold 4:1 band; the inner face keeps the fine graduated limb
  const fw = w - 6 * b, sw = t - 2 * b, n4o = Math.max(2, Math.round(TAU * ro / (4 * fw))), n4s = Math.max(2, Math.round(TAU * R / (4 * sw)));
  const outer = lathe([[[ro, h - 3 * b, 0], [ro, -h + 3 * b, 1]]], segs, n4o), inner = lathe([[[ri, -h + 3 * b, 0], [ri, h - 3 * b, rows]]], segs, nO * rows);
  const sides4 = lathe([[[ri + b, h, 0], [ro - b, h, 1]], [[ro - b, -h, 0], [ri + b, -h, 1]]], segs, n4s);
  g.add(mk(outer, M.band), mk(inner, innerMat || M.limb), mk(sides4, M.band), mk(lathe(lipsS, segs, 8), M.pale));
  // bosses on the rosettes of the band
  if (fw > 5) g.add(instanced(new THREE.SphereGeometry(fw * 0.2, 12, 8), M.pale, around(n4o * 2, a => xf(Math.cos(a) * (ro - fw * 0.06), 0, -Math.sin(a) * (ro - fw * 0.06)))));
  if (sw > 5) g.add(instanced(new THREE.SphereGeometry(sw * 0.2, 12, 8), M.pale, [...around(n4s * 2, a => xf(Math.cos(a) * R, h - sw * 0.06, -Math.sin(a) * R)), ...around(n4s * 2, a => xf(Math.cos(a) * R, -h + sw * 0.06, -Math.sin(a) * R))]));
  g.userData = { ri, ro, h };
  return g;
}
function instanced(geo, mat, mats) {
  const m = new THREE.InstancedMesh(geo, mat, mats.length); mats.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
const around = (n, fn) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; out.push(fn(a, i).clone()); } return out; };
const xf = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rz = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')), _s.set(sx, sy, sz));

function teeth(g, M, { R, n, len, w, dir = 1, mat }) {
  const tw = TAU * R / n * 0.56;
  const tooth = new THREE.BoxGeometry(len, w, tw, 2, 1, 1); // radial along x
  const p = tooth.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * dir; if (x > 0) { p.setZ(i, p.getZ(i) * 0.42); p.setY(i, p.getY(i) * 0.86); } else if (x === 0) p.setZ(i, p.getZ(i) * 0.82); } // involute-ish taper toward the tip
  tooth.computeVertexNormals();
  g.add(instanced(tooth, mat || M.pale, around(n, a => xf(Math.cos(a) * (R + dir * len / 2), 0, -Math.sin(a) * (R + dir * len / 2), a))));
}
// scalloped lace along a ring edge: touching arches with a bead at each crown, in the ring plane
function lace(g, M, { R, y = 0, size = 4, dir = 1, mat, tube = 0.11 }) {
  const n = Math.round(Math.PI * R / size), ra = Math.PI * R / n;
  const a = new THREE.TorusGeometry(ra, ra * tube, 5, 10, Math.PI); a.rotateX(Math.PI / 2); a.rotateY(Math.PI / 2); if (dir < 0) a.rotateZ(Math.PI);
  const one = merge([a, put(new THREE.SphereGeometry(ra * 0.2, 8, 6), { p: [dir * ra * 1.12, 0, 0] }), put(new THREE.SphereGeometry(ra * 0.14, 6, 4), { p: [0, 0, ra] })]);
  one.translate(R, 0, 0);
  g.add(instanced(one, mat || M.pale, around(n, a2 => xf(0, y, 0, a2))));
}
function finials(g, M, { R, n, len, r, dir = 1, y = 0, mat, off = 0 }) {
  const pts = [[r, 0], [r, len * 0.06], [r * 0.55, len * 0.1], [r * 0.5, len * 0.4], [r * 0.85, len * 0.44], [r * 0.85, len * 0.5], [r * 0.35, len * 0.56], [0.03, len]].map(p => new THREE.Vector2(p[0], p[1]));
  const c = new THREE.LatheGeometry(pts, 8); c.rotateZ(-dir * Math.PI / 2); c.translate(R, 0, 0);
  g.add(instanced(c, mat || M.pale, around(n, a => xf(0, y, 0, a + off))));
}
// a thin companion hoop held off the ring by rungs
function rail(g, M, { R, off, y = 0, n, tube = 0.9, mat }) {
  const t = new THREE.TorusGeometry(R + off, tube, 6, 200); t.rotateX(Math.PI / 2); t.translate(0, y, 0); g.add(mk(t, mat || M.pale));
  const rung = cyl(tube * 0.6, tube * 0.6, Math.abs(off), { p: [R + off / 2, y, 0] }, 6);
  g.add(instanced(rung, mat || M.pale, around(n, a => xf(0, 0, 0, a))));
}
function studs(g, M, { R, n, r, y = 0, mat, off = 0 }) {
  g.add(instanced(new THREE.SphereGeometry(r, 12, 8), mat || M.pale, around(n, a => xf(Math.cos(a + off) * R, y, -Math.sin(a + off) * R))));
}
function globe(M, r, enamel) {
  const g = new THREE.Group();
  g.add(mk(new THREE.SphereGeometry(r, 40, 28), enamel));
  const band = new THREE.TorusGeometry(r * 1.02, r * 0.055, 8, 48);
  g.add(mk(merge([put(band, { r: [Math.PI / 2, 0, 0] }), band, put(band, { r: [0, Math.PI / 2, 0] }), put(new THREE.TorusGeometry(r * 1.45, r * 0.04, 6, 64), { r: [Math.PI / 2 - 0.35, 0, 0.2] }),
    put(new THREE.SphereGeometry(r * 0.2, 12, 8), { p: [0, r * 1.08, 0] }), put(new THREE.SphereGeometry(r * 0.2, 12, 8), { p: [0, -r * 1.08, 0] })]), M.pale));
  return g;
}
// lattice truss along +x from x0 to x1, depth d (y), width wz
function truss(x0, x1, d, wz, r = 0.9) {
  const L = x1 - x0, parts = [], n = Math.max(2, Math.round(L / (d * 1.6)));
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) parts.push(cyl(r, r, L, { p: [(x0 + x1) / 2, sy * d / 2, sz * wz / 2] }, 8));
  for (let i = 0; i < n; i++) {
    const xa = x0 + L * i / n, xb = x0 + L * (i + 1) / n, len = Math.hypot(xb - xa, d), ang = Math.atan2(d, xb - xa) * (i % 2 ? -1 : 1);
    for (const sz of [-1, 1]) parts.push(cyl(r * 0.6, r * 0.6, len, { p: [(xa + xb) / 2, 0, sz * wz / 2], r: [0, 0, ang] }, 6));
    parts.push(box(r * 1.6, d + r * 2, wz + r * 2, { p: [xa, 0, 0] }));
  }
  parts.push(box(r * 1.6, d + r * 2, wz + r * 2, { p: [x1, 0, 0] }));
  return merge(parts);
}

export function buildMech(M, k = () => 1) {
  const root = new THREE.Group(); root.rotation.x = Math.PI / 2; // local Y → world Z
  const anim = [];

  // ---- gimbals ----
  const gim = [];
  const mkGimbal = (R, pivotAxis) => {
    const g = new THREE.Group(), r = ring(M, { R, w: 13, t: 8.5 });
    g.add(r);
    lace(g, M, { R: R + 4.6, y: 6.5, size: 5 }); lace(g, M, { R: R + 4.6, y: -6.5, size: 5 }); lace(g, M, { R: R - 4.6, y: 0, size: 5, dir: -1 });
    // pivot bearings to the next ring out, along pivotAxis ('x' or 'z')
    const hub = merge([cyl(2.2, 2.2, 34, { p: [R + 15, 0, 0] }, 12), cyl(5, 5, 5, { p: [R + 6.5, 0, 0] }, 16), cyl(4, 5.5, 4, { p: [R + 29, 0, 0] }, 16), put(new THREE.SphereGeometry(3.4, 14, 10), { p: [R + 12, 0, 0] })]);
    const hubs = merge([hub, put(hub, { r: [0, Math.PI, 0] })]);
    if (pivotAxis === 'z') hubs.rotateY(Math.PI / 2);
    g.add(mk(hubs, M.bronze));
    return g;
  };
  const g3 = mkGimbal(196, 'x'), g2 = mkGimbal(156, 'z'), g1 = mkGimbal(118, 'x');
  root.add(g3); g3.add(g2); g2.add(g1);
  anim.push(t => { const a = k(t); g3.rotation.x = (0.55 + 0.085 * t) * a; g2.rotation.z = (0.95 - 0.12 * t) * a; g1.rotation.x = (0.35 + 0.17 * t) * a; g3.rotation.y = 0.12 * t; g2.rotation.y = -0.3 * t; g1.rotation.y = 0.5 * t; });

  // ---- S1 stator with an armillary cage ----
  const s1 = ring(M, { R: 236, w: 20, t: 12 }); root.add(s1);
  studs(s1, M, { R: 243.5, n: 36, r: 1.6 }); lace(s1, M, { R: 242.5, y: 10, size: 4 }); lace(s1, M, { R: 242.5, y: -10, size: 4 }); finials(s1, M, { R: 229.5, n: 24, len: 16, r: 1.6, dir: -1 });
  {
    const parts = [], Rc = 268, la = 0.98;
    for (let i = 0; i < 8; i++) { const g = new THREE.TorusGeometry(Rc, 2.6, 8, 40, la * 2); g.rotateZ(-la); g.rotateY(i / 8 * TAU + 0.2); parts.push(g); }
    const cr = Rc * Math.cos(la), cy = Rc * Math.sin(la);
    for (const sy of [-1, 1]) parts.push(put(new THREE.TorusGeometry(cr, 4.2, 8, 96), { r: [Math.PI / 2, 0, 0], p: [0, sy * cy, 0] }), put(new THREE.TorusGeometry(cr - 9, 1.6, 6, 96), { r: [Math.PI / 2, 0, 0], p: [0, sy * cy, 0] }));
    const cage = mk(merge(parts), M.mould); root.add(cage);
    const beads = []; for (let i = 0; i < 8; i++) for (const sy of [-1, 1]) { const a = i / 8 * TAU + 0.2; beads.push(xf(Math.cos(a) * cr, sy * cy, -Math.sin(a) * cr)); beads.push(xf(Math.cos(a) * Rc, 0, -Math.sin(a) * Rc, 0, 1.5, 1.5, 1.5)); }
    root.add(instanced(new THREE.SphereGeometry(6, 16, 12), M.lapis, beads));
  }

  // ---- gear train ----
  const gearA = ring(M, { R: 292, w: 9, t: 26, lip: 1.0 }); teeth(gearA, M, { R: 304.5, n: 240, len: 4.2, w: 8, dir: 1 }); studs(gearA, M, { R: 292, n: 28, r: 1.5, y: 4.6 }); studs(gearA, M, { R: 292, n: 28, r: 1.5, y: -4.6 });
  const gearB = ring(M, { R: 362, w: 9, t: 30, lip: 1.0 }); teeth(gearB, M, { R: 347.5, n: 276, len: 4.2, w: 8, dir: -1 }); studs(gearB, M, { R: 362, n: 32, r: 1.6, y: 4.6, mat: M.lapis }); studs(gearB, M, { R: 362, n: 32, r: 1.6, y: -4.6, mat: M.lapis });

  lace(gearA, M, { R: 278.5, size: 5, dir: -1 }); rail(gearB, M, { R: 377, off: 13, n: 66, tube: 0.8 }); lace(gearB, M, { R: 390.5, size: 4.5 });
  root.add(gearA, gearB);
  const carrier = ring(M, { R: 326, w: 5, t: 6, lip: 0.5, segs: 128 }); carrier.position.y = -9; root.add(carrier);
  const pinions = [];
  {
    // spoked pinion: toothed rim, six spokes, domed hub with an enamel cap
    const rimT = new THREE.TorusGeometry(15.2, 2.1, 8, 48); rimT.rotateX(Math.PI / 2); rimT.scale(1, 1.7, 1);
    const tooth = new THREE.BoxGeometry(3.6, 6.6, 2.5, 2, 1, 1); { const p = tooth.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) p.setZ(i, p.getZ(i) * 0.45); }
    const pg = merge([rimT, cyl(5, 5, 9, {}, 20, 'y'), cyl(2.2, 2.2, 22, {}, 12, 'y'), put(new THREE.SphereGeometry(4.2, 16, 10), { p: [0, 4.5, 0], s: [1, 0.6, 1] }), put(new THREE.SphereGeometry(4.2, 16, 10), { p: [0, -4.5, 0], s: [1, 0.6, 1] }),
      ...Array.from({ length: 6 }, (_, i) => cyl(1.5, 1.1, 10.5, { p: [Math.cos(i / 6 * TAU) * 9.6, 0, -Math.sin(i / 6 * TAU) * 9.6], r: [0, i / 6 * TAU, 0] }, 8)),
      ...Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return put(tooth, { p: [Math.cos(a) * 18.6, 0, -Math.sin(a) * 18.6], r: [0, a, 0] }); })]);
    const caps = merge([put(new THREE.SphereGeometry(2.4, 14, 10), { p: [0, 11.5, 0] }), put(new THREE.SphereGeometry(2.4, 14, 10), { p: [0, -11.5, 0] })]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.3, p = new THREE.Group(); p.add(mk(pg, i % 2 ? M.bronze : M.pale), mk(caps, i % 2 ? M.lapis : M.oxblood)); p.position.set(Math.cos(a) * 326, 0, -Math.sin(a) * 326); root.add(p); pinions.push(p); }
  }
  anim.push(t => { gearA.rotation.y = 0.045 * t; gearB.rotation.y = -0.036 * t; pinions.forEach((p, i) => { p.rotation.y = -1.1 * t + i; }); });

  // ---- tilted great rings with globes ----
  const tilted = (R, tilt, prec0, precRate, spinRate, globes) => {
    const prec = new THREE.Group(), tl = new THREE.Group(), sp = new THREE.Group(); prec.add(tl); tl.add(sp); tl.rotation.z = tilt;
    const r = ring(M, { R, w: 15, t: 10 }); sp.add(r); teeth(sp, M, { R: R + 5, n: Math.round(R / 3.2), len: 4.5, w: 6, dir: 1, mat: M.bronze });
    lace(sp, M, { R: R + 5, y: 7.5, size: 4.5 }); lace(sp, M, { R: R + 5, y: -7.5, size: 4.5 }); rail(sp, M, { R: R - 5, off: -11, n: Math.round(R / 5), tube: 0.8 }); lace(sp, M, { R: R - 16.5, size: 4.5, dir: -1 });
    finials(sp, M, { R: R + 9, n: 16, len: 34, r: 2.4, off: 0.1 }); finials(sp, M, { R: R + 9, n: 48, len: 13, r: 1.3 });
    globes.forEach(([a, rad, mat], i) => {
      const gl = globe(M, rad, M[mat]); gl.position.set(Math.cos(a) * (R + rad * 1.9), 0, -Math.sin(a) * (R + rad * 1.9)); gl.rotation.z = 0.4; sp.add(gl);
      sp.add(mk(cyl(1.6, 1.6, rad * 0.9, { p: [Math.cos(a) * (R + rad * 0.45 + 5), 0, -Math.sin(a) * (R + rad * 0.45 + 5)], r: [0, a, 0] }, 10), M.bronze));
      anim.push(t => { gl.rotation.y = 0.2 * t + i; });
    });
    root.add(prec);
    anim.push(t => { prec.rotation.y = prec0 + precRate * t; sp.rotation.y = spinRate * t; tl.rotation.z = tilt * k(t); });
    return sp;
  };
  tilted(438, -0.46, 0.6, -0.021, 0.05, [[0.4, 15, 'lapis'], [3.3, 10, 'oxblood']]);
  tilted(512, 0.31, 2.2, 0.016, -0.034, [[1.2, 19, 'oxblood'], [3.0, 12, 'teal'], [5.0, 14, 'lapis']]);

  // ---- outer stator S3 with buttresses to the wall and lanterns ----
  const s3 = ring(M, { R: 604, w: 30, t: 18, segs: 256 }); root.add(s3);
  studs(s3, M, { R: 614.5, n: 80, r: 2.2 }); lace(s3, M, { R: 613, y: 15, size: 6 }); lace(s3, M, { R: 613, y: -15, size: 6 }); rail(s3, M, { R: 594, off: -22, n: 120, tube: 1.1 }); lace(s3, M, { R: 571, size: 5.5, dir: -1 });
  finials(s3, M, { R: 613, n: 24, len: 42, r: 3, off: 0.05, y: 0 }); teeth(s3, M, { R: 594, n: 160, len: 5, w: 12, dir: -1, mat: M.bronze });
  {
    const tr = truss(614, 668, 18, 12, 1.5), arch = [];
    for (const sy of [-1, 1]) { const g = new THREE.TorusGeometry(150, 2.2, 6, 24, 0.9); g.rotateZ(sy > 0 ? Math.PI - 0.9 : Math.PI); g.translate(826, sy * 150, 0); }
    const one = merge([tr, ...arch, put(new THREE.SphereGeometry(7, 16, 12), { p: [614, 0, 0] })]);
    s3.add(instanced(one, M.mould, around(12, a => xf(0, 0, 0, a + TAU / 24))));
    const lant = new THREE.InstancedMesh(new THREE.SphereGeometry(2.6, 10, 8), M.lamp, 48); lant.frustumCulled = false;
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; lant.setMatrixAt(i, xf(Math.cos(a) * 604, (i % 2 ? 1 : -1) * 17.5, -Math.sin(a) * 604)); }
    s3.add(lant);
  }

  // ---- the great outer ring: ornate panels curved into its inner face ----
  const outer = ring(M, { R: 728, w: 150, t: 56, segs: 320, innerMat: M.panel, rows: 3, lip: 5 }); root.add(outer);
  lace(outer, M, { R: 757, y: 75, size: 9 }); lace(outer, M, { R: 757, y: -75, size: 9 }); finials(outer, M, { R: 756, n: 36, len: 90, r: 6 }); finials(outer, M, { R: 756, n: 36, len: 40, r: 3.5, off: TAU / 72 });
  rail(outer, M, { R: 700, off: -26, n: 144, tube: 1.6, y: 60 }); rail(outer, M, { R: 700, off: -26, n: 144, tube: 1.6, y: -60 });
  anim.push(t => { outer.rotation.y = 0.012 * t; s3.rotation.y = -0.02 * t; });

  // ---- sweeping armatures ----
  const arms = new THREE.Group(); root.add(arms);
  {
    const one = merge([truss(250, 585, 9, 7, 0.8), put(new THREE.SphereGeometry(9, 16, 12), { p: [590, 0, 0] }), cyl(5, 5, 14, { p: [420, 0, 0] }, 14), cyl(6.5, 6.5, 4, { p: [420, 0, 0] }, 14), put(new THREE.TorusGeometry(46, 1.6, 6, 40, 1.6), { p: [545, 0, 0], r: [0, 0, -0.8] })]);
    const up = instanced(one, M.pale, around(3, a => xf(0, 52, 0, a))), dn = instanced(one, M.pale, around(3, a => xf(0, -52, 0, a + TAU / 6)));
    arms.add(up, dn);
    const hubs = ring(M, { R: 250, w: 6, t: 6, lip: 0.5, segs: 128 }); hubs.position.y = 52; const hubs2 = ring(M, { R: 250, w: 6, t: 6, lip: 0.5, segs: 128 }); hubs2.position.y = -52; arms.add(hubs, hubs2);
    arms.add(instanced(new THREE.SphereGeometry(9.5, 24, 16), M.oxblood, [...around(3, a => xf(Math.cos(a) * 590, 52, -Math.sin(a) * 590)), ...around(3, a => xf(Math.cos(a + TAU / 6) * 590, -52, -Math.sin(a + TAU / 6) * 590))]));
  }
  anim.push(t => { arms.rotation.y = 0.4 + 0.028 * t; });

  return { root, update(t) { for (const f of anim) f(t); } };
}
