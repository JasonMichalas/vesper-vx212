// The beacon: an original lighthouse station bolted to a rock. Local frame: y up, base at y = 0.
import * as THREE from 'three';
import { box, cyl, put, merge, mesh } from '../../core/geo.js';
import { rng } from '../../core/util.js';

export const LAMP_Y = 73.5;

function uvs(g, su, sv) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv); return g; }
function strut(a, b, r, seg = 6) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}
// hull panel texture set: albedo, bump, roughness. One tile is 16 m.
function hullTextures(seed) {
  const S = 1024, r = rng(seed);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const ca = mk(), cb = mk(), cr = mk();
  const a = ca.getContext('2d'), b = cb.getContext('2d'), ro = cr.getContext('2d');
  a.fillStyle = '#cfc8b8'; a.fillRect(0, 0, S, S); b.fillStyle = '#808080'; b.fillRect(0, 0, S, S); ro.fillStyle = '#8a8a8a'; ro.fillRect(0, 0, S, S);
  const rows = 8, rh = S / rows;
  for (let j = 0; j < rows; j++) {
    let x = 0; const y = j * rh;
    while (x < S) {
      let w = (0.5 + 1.6 * r()) * rh; if (x + w > S - 30) w = S - x;
      const t = r(), v = 196 + 34 * r();
      let col = `rgb(${v + 6 | 0},${v | 0},${v - 14 | 0})`;
      if (t > 0.975) col = '#2c6a6c'; else if (t > 0.955) col = '#b5782a'; else if (t > 0.86) col = '#a9aca4';
      a.fillStyle = col; a.fillRect(x + 1, y + 1, w - 2, rh - 2);
      const hb = 118 + 26 * r() | 0; b.fillStyle = `rgb(${hb},${hb},${hb})`; b.fillRect(x + 2, y + 2, w - 4, rh - 4);
      const rr = 110 + 70 * r() | 0; ro.fillStyle = `rgb(${rr},${rr},${rr})`; ro.fillRect(x + 1, y + 1, w - 2, rh - 2);
      // seams
      a.strokeStyle = 'rgba(30,26,22,0.85)'; a.lineWidth = 1.6; a.strokeRect(x + 0.5, y + 0.5, w, rh);
      b.strokeStyle = '#303030'; b.lineWidth = 2.5; b.strokeRect(x + 0.5, y + 0.5, w, rh);
      // rivets
      for (let k = 8; k < w - 6; k += 14) for (const yy of [y + 7, y + rh - 7]) { a.fillStyle = 'rgba(60,52,44,0.7)'; a.beginPath(); a.arc(x + k, yy, 1.6, 0, 7); a.fill(); b.fillStyle = '#d8d8d8'; b.beginPath(); b.arc(x + k, yy, 2.2, 0, 7); b.fill(); }
      // inset hatch / vent
      if (r() > 0.86 && w > rh * 0.9) {
        const hw = rh * 0.34, hx = x + w * (0.2 + 0.5 * r()), hy = y + rh * 0.3;
        a.fillStyle = 'rgba(40,40,46,0.22)'; a.fillRect(hx, hy, hw, rh * 0.42); b.fillStyle = '#585858'; b.fillRect(hx, hy, hw, rh * 0.42);
        a.strokeStyle = 'rgba(20,20,20,0.8)'; a.strokeRect(hx, hy, hw, rh * 0.42);
        if (r() > 0.5) for (let s = 4; s < rh * 0.42 - 2; s += 6) { b.fillStyle = '#383838'; b.fillRect(hx + 3, hy + s, hw - 6, 2.5); a.fillStyle = 'rgba(10,10,10,0.6)'; a.fillRect(hx + 3, hy + s, hw - 6, 2); }
      }
      // hazard chevrons now and then
      if (r() > 0.94) { a.save(); a.beginPath(); a.rect(x + 3, y + rh - 20, w - 6, 14); a.clip(); for (let s = -20; s < w + 20; s += 18) { a.fillStyle = '#d99a1c'; a.beginPath(); a.moveTo(x + s, y + rh - 6); a.lineTo(x + s + 9, y + rh - 6); a.lineTo(x + s + 19, y + rh - 20); a.lineTo(x + s + 10, y + rh - 20); a.fill(); } a.restore(); }
      x += w;
    }
  }
  // grime: streaks running down, dust speckle, rust blooms
  for (let i = 0; i < 520; i++) {
    const x = r() * S, y = Math.floor(r() * rows) * rh + 2, l = 20 + 110 * r() * r(), w = 1 + 5 * r();
    const g = a.createLinearGradient(0, y, 0, y + l); const rust = r() > 0.7;
    g.addColorStop(0, rust ? 'rgba(120,58,24,0.42)' : 'rgba(34,28,22,0.36)'); g.addColorStop(1, 'rgba(40,30,20,0)');
    a.fillStyle = g; a.fillRect(x, y, w, l);
    const g2 = ro.createLinearGradient(0, y, 0, y + l); g2.addColorStop(0, 'rgba(235,235,235,0.6)'); g2.addColorStop(1, 'rgba(235,235,235,0)'); ro.fillStyle = g2; ro.fillRect(x, y, w, l);
  }
  for (let i = 0; i < 9000; i++) { const x = r() * S, y = r() * S, s = 0.5 + 1.6 * r(); a.fillStyle = r() > 0.5 ? 'rgba(20,16,12,0.16)' : 'rgba(255,250,240,0.1)'; a.fillRect(x, y, s, s); const v = 100 + 80 * r() | 0; b.fillStyle = `rgba(${v},${v},${v},0.3)`; b.fillRect(x, y, s, s); }
  for (let i = 0; i < 46; i++) { const x = r() * S, y = r() * S, R = 12 + 60 * r(); const g = a.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(90,60,36,0.26)'); g.addColorStop(1, 'rgba(90,60,36,0)'); a.fillStyle = g; a.fillRect(x - R, y - R, 2 * R, 2 * R); }
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(ca, true), bump: T(cb), rough: T(cr) };
}
function labelTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#17494f'; g.fillRect(0, 0, 2048, 256);
  g.fillStyle = '#c9a046'; g.fillRect(0, 0, 2048, 22); g.fillRect(0, 234, 2048, 22);
  g.fillStyle = '#e9e2d0'; g.font = '700 150px "Arial Narrow", Arial, sans-serif'; g.textBaseline = 'middle';
  for (let k = 0; k < 2; k++) { g.fillText('MERIDIAN LIGHT', 60 + k * 1024, 132, 720); g.fillStyle = '#c9a046'; g.fillText('L-7', 820 + k * 1024, 132, 170); g.fillStyle = '#e9e2d0'; }
  const r = rng(77); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(20,30,30,${0.1 + 0.3 * r()})`; const s = 1 + 5 * r(); g.fillRect(r() * 2048, r() * 256, s, s * (1 + 6 * r())); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function solarTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#0b1638'; g.fillRect(0, 0, 512, 512);
  const r = rng(5);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = r(); g.fillStyle = `rgb(${10 + 14 * v | 0},${22 + 26 * v | 0},${64 + 60 * v | 0})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
  g.strokeStyle = '#c8a24a'; g.lineWidth = 1.2; for (let i = 0; i <= 512; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); }
  g.lineWidth = 3; for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

export function buildLighthouse({ beamCol = [0.75, 1.0, 0.95] } = {}) {
  const g = new THREE.Group(); g.name = 'lighthouse';
  const r = rng(404);
  const ht = hullTextures(404);
  const std = (o) => { const m = new THREE.MeshStandardMaterial(o); m.defines = { IBL_DIFFUSE: '0.0' }; return m; };
  const hull = std({ map: ht.map, bumpMap: ht.bump, bumpScale: 2.2, roughnessMap: ht.rough, roughness: 1, metalness: 0.12, envMapIntensity: 0.55 });
  const steel = std({ color: 0x3a3d42, roughness: 0.55, metalness: 0.85, envMapIntensity: 0.7 });
  const dark = std({ color: 0x15171b, roughness: 0.7, metalness: 0.5, envMapIntensity: 0.5 });
  const brass = std({ color: 0xc49a3c, roughness: 0.32, metalness: 1, envMapIntensity: 0.9 });
  const copper = std({ color: 0x3f8f7c, roughness: 0.62, metalness: 0.35, envMapIntensity: 0.6, map: ht.rough });
  const concrete = std({ color: 0x77706a, roughness: 0.95, metalness: 0, bumpMap: ht.bump, bumpScale: 1.5, envMapIntensity: 0.2 });
  const orange = std({ color: 0xb9541c, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.5 });
  const H = [], ST = [], DK = [], BR = [], CU = [], CO = [], OR = [];
  const ring = (rad, y, n, fn) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; fn(Math.cos(a) * rad, Math.sin(a) * rad, a, i); } };
  const hcyl = (r0, r1, h, y, seg = 48) => { const c = new THREE.CylinderGeometry(r1, r0, h, seg, 1, true); uvs(c, Math.round(Math.PI * (r0 + r1) / 16) || 1, h / 16); c.translate(0, y + h / 2, 0); return c; };
  const disc = (rad, y, seg = 48, up = true) => { const c = new THREE.CircleGeometry(rad, seg); c.rotateX(up ? -Math.PI / 2 : Math.PI / 2); uvs(c, rad / 8, rad / 8); c.translate(0, y, 0); return c; };
  const railing = (rad, y, n, h = 1.15) => {
    ring(rad, y, n, (x, z) => ST.push(strut([x, y, z], [x, y + h, z], 0.045, 5)));
    for (const yy of [y + h, y + h * 0.55]) { const t = new THREE.TorusGeometry(rad, 0.04, 5, 64); t.rotateX(Math.PI / 2); t.translate(0, yy, 0); ST.push(t); }
  };

  // ---- foundation: stepped pad keyed into the rock ----
  CO.push(hcyl(27, 26, 9, -7, 14), disc(26, 2, 14), hcyl(21.5, 21, 1.4, 2, 14), disc(21, 3.4, 14));
  ring(24, 2, 14, (x, z, a) => { ST.push(cyl(0.5, 0.5, 0.9, { p: [x, 2.45, z] }, 8, 'y'), cyl(0.22, 0.22, 1.5, { p: [x, 2.9, z] }, 6, 'y')); });
  // ---- station drum: octagonal keeper's block ----
  H.push(hcyl(14.5, 13.6, 12, 3.4, 8), disc(13.6, 15.4, 8));
  H.push(hcyl(14.9, 14.9, 0.7, 3.4, 8), hcyl(14.0, 14.0, 0.6, 14.9, 8));
  railing(13.0, 15.4, 24);
  const win = [], winCool = [];
  // window bands on the drum faces
  for (let f = 0; f < 8; f++) {
    const a = (f + 0.5) / 8 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), rad = 13.05;
    for (let row = 0; row < 2; row++) for (let k = -2; k <= 2; k++) {
      if (r() < 0.25) continue;
      const y = 7.2 + row * 4.0, off = k * 1.9;
      const p = [ca * (rad + 0.02 - 0.04 * row) - sa * off, y, sa * (rad + 0.02 - 0.04 * row) + ca * off];
      const w = box(0.12, 1.5, 1.2, { p, r: [0, -a, 0] }); (r() < 0.2 ? winCool : win).push(w);
      DK.push(box(0.3, 1.8, 1.5, { p: [p[0] - ca * 0.12, y, p[2] - sa * 0.12], r: [0, -a, 0] }));
    }
  }
  // airlock porch with a lit frame, on +x
  H.push(box(5, 5.4, 5.6, { p: [16.5, 6.1, 0] })); DK.push(box(0.3, 3.8, 3, { p: [19.05, 5.5, 0] }));
  win.push(box(0.12, 0.25, 3.4, { p: [19.1, 7.7, 0] }), box(0.12, 3.8, 0.2, { p: [19.1, 5.5, 1.7] }), box(0.12, 3.8, 0.2, { p: [19.1, 5.5, -1.7] }));
  ST.push(box(6, 0.3, 6.6, { p: [16.5, 8.9, 0] }));
  // tank farm on -x: three horizontal tanks on cradles with pipe runs
  for (let i = 0; i < 3; i++) {
    const z = -7 + i * 7;
    const tk = new THREE.CapsuleGeometry(2.4, 8, 8, 20); tk.rotateZ(Math.PI / 2); uvs(tk, 1, 1); tk.translate(-20.5, 6.4, z); (i === 1 ? OR : H).push(tk);
    for (const x of [-23.5, -17.5]) { ST.push(box(0.5, 2.8, 5, { p: [x, 4.4, z] })); const b = new THREE.TorusGeometry(2.45, 0.12, 6, 28); b.rotateY(Math.PI / 2); b.translate(x, 6.4, z); ST.push(b); }
    ST.push(strut([-20.5, 8.8, z], [-20.5, 10.2, z], 0.25), strut([-20.5, 10.2, z], [-13.8, 10.2, z * 0.6], 0.25), cyl(0.5, 0.5, 0.5, { p: [-20.5, 9, z] }, 10, 'y'));
  }
  // roof plant on the station deck: housings, ducts, a dish farm and a stair
  for (let i = 0; i < 11; i++) {
    const a = 0.5 + i * 0.57, rad = 8.2 + 2.6 * r(), w = 1.2 + 2.2 * r(), h = 0.8 + 1.8 * r(), d = 1 + 1.6 * r();
    (i % 3 ? H : DK).push(box(w, h, d, { p: [Math.cos(a) * rad, 15.4 + h / 2, Math.sin(a) * rad], r: [0, -a + 0.3 * r(), 0] }));
    if (i % 2) ST.push(strut([Math.cos(a) * rad, 15.4 + h, Math.sin(a) * rad], [Math.cos(a + 0.5) * (rad - 1), 15.9 + h, Math.sin(a + 0.5) * (rad - 1)], 0.16, 6), cyl(0.35, 0.35, 0.7, { p: [Math.cos(a) * rad, 15.75 + h, Math.sin(a) * rad] }, 10, 'y'));
  }
  for (const [a, rad, sc] of [[1.2, 10.5, 1.5], [1.75, 11, 1.0], [5.2, 10.8, 1.2]]) {
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const d = new THREE.SphereGeometry(sc, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.45); d.scale(1, 0.5, 1); d.rotateX(Math.PI); d.rotateZ(0.6); d.rotateY(-a); d.translate(x, 18.2 + sc * 0.4, z); H.push(d);
    ST.push(strut([x, 15.4, z], [x, 18.2, z], 0.12, 6), cyl(0.5, 0.6, 0.5, { p: [x, 15.65, z] }, 8, 'y'));
  }
  // pipe belts around the drum and a stair up to the porch roof
  for (const y of [5.0, 12.6]) { const t = new THREE.TorusGeometry(14.9, 0.18, 6, 8); t.rotateX(Math.PI / 2); t.rotateY(Math.PI / 8); t.translate(0, y, 0); ST.push(t); }
  for (let i = 0; i < 14; i++) ST.push(box(1.6, 0.12, 0.5, { p: [20.5 + 0.0, 3.6 + i * 0.4, 3.6 + i * 0.45] }));
  ST.push(strut([21.2, 4.6, 3.6], [21.2, 10.0, 9.6], 0.05, 4), strut([19.8, 4.6, 3.6], [19.8, 10.0, 9.6], 0.05, 4));
  // painted bands under the gallery
  OR.push(hcyl(3.62, 3.56, 1.2, 60.2, 40));
  BR.push(hcyl(3.72, 3.7, 0.25, 59.7, 40), hcyl(3.58, 3.57, 0.25, 61.6, 40));
  // ---- tower shaft: stacked tapered rings with flanges and ribs ----
  const Y0 = 15.4, Y1 = 64, rAt = y => 5.4 - 1.9 * (y - Y0) / (Y1 - Y0);
  const segs = 8, sh = (Y1 - Y0) / segs;
  for (let i = 0; i < segs; i++) {
    const y = Y0 + i * sh;
    const c = new THREE.CylinderGeometry(rAt(y + sh), rAt(y), sh, 40, 1, true); uvs(c, 2, sh / 16); const uv = c.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) + i * 0.37); c.translate(0, y + sh / 2, 0);
    H.push(c);
    ST.push(cyl(rAt(y) + 0.28, rAt(y) + 0.28, 0.42, { p: [0, y, 0] }, 40, 'y'));
    ring(rAt(y) + 0.3, y, 20, (x, z) => ST.push(cyl(0.07, 0.07, 0.62, { p: [x, y, z] }, 5, 'y')));
  }
  ring(1, 0, 8, (x, z) => ST.push(strut([x * (rAt(Y0) + 0.12), Y0, z * (rAt(Y0) + 0.12)], [x * (rAt(Y1) + 0.12), Y1, z * (rAt(Y1) + 0.12)], 0.14, 4)));
  // name band
  const band = new THREE.CylinderGeometry(rAt(27.5) + 0.06, rAt(24.5) + 0.06, 3, 48, 1, true); band.translate(0, 26, 0);
  g.add(mesh(band, std({ map: labelTexture(), roughness: 0.55, metalness: 0.1, envMapIntensity: 0.5 })));
  // slit windows spiralling up the shaft
  for (let i = 0; i < 26; i++) {
    const y = 18 + i * 1.72, a = i * 0.83 + 0.4, rad = rAt(y) + 0.03; if (y > 24 && y < 28.2) continue;
    (i % 5 === 3 ? winCool : win).push(box(0.1, 1.0, 0.36, { p: [Math.cos(a) * rad, y, Math.sin(a) * rad], r: [0, -a, 0] }));
    DK.push(box(0.16, 1.25, 0.6, { p: [Math.cos(a) * (rad - 0.02), y, Math.sin(a) * (rad - 0.02)], r: [0, -a, 0] }));
  }
  // conduits and a caged ladder
  for (const a of [2.2, 2.42, 2.6]) ST.push(strut([Math.cos(a) * (rAt(Y0) + 0.35), Y0, Math.sin(a) * (rAt(Y0) + 0.35)], [Math.cos(a) * (rAt(Y1) + 0.35), Y1, Math.sin(a) * (rAt(Y1) + 0.35)], 0.16, 6));
  { const a = 4.1, ca = Math.cos(a), sa = Math.sin(a);
    for (const o of [-0.3, 0.3]) ST.push(strut([ca * (rAt(Y0) + 0.5) - sa * o, Y0, sa * (rAt(Y0) + 0.5) + ca * o], [ca * (rAt(Y1) + 0.5) - sa * o, Y1, sa * (rAt(Y1) + 0.5) + ca * o], 0.05, 4));
    for (let y = Y0 + 0.4; y < Y1; y += 0.42) { const rr = rAt(y) + 0.5; ST.push(strut([ca * rr - sa * -0.3, y, sa * rr + ca * -0.3], [ca * rr - sa * 0.3, y, sa * rr + ca * 0.3], 0.03, 3)); }
    for (let y = Y0 + 2; y < Y1; y += 1.6) { const rr = rAt(y) + 0.95; const t = new THREE.TorusGeometry(0.5, 0.03, 4, 14, Math.PI * 1.3); t.rotateX(Math.PI / 2); t.rotateY(-a + Math.PI * 0.35); t.translate(ca * rr, y, sa * rr); ST.push(t); } }
  // two service decks
  for (const y of [33.5, 49.5]) {
    const rr = rAt(y) + 2.6;
    ST.push(cyl(rr, rr, 0.22, { p: [0, y, 0] }, 32, 'y')); railing(rr - 0.1, y + 0.11, 20);
    ring(1, y, 10, (x, z) => ST.push(strut([x * (rAt(y - 2.4) + 0.1), y - 2.4, z * (rAt(y - 2.4) + 0.1)], [x * (rr - 0.2), y - 0.1, z * (rr - 0.2)], 0.07, 4)));
  }
  // ---- buttress legs: three lattice legs ----
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * Math.PI * 2 + 0.55, ca = Math.cos(a), sa = Math.sin(a);
    const P = (rad, y, o) => [ca * rad - sa * o, y, sa * rad + ca * o];
    const n = 9;
    for (const o of [-1.5, 1.5]) for (const lift of [0, 1]) {
      ST.push(strut(P(22.5 - lift * 3.4, 3.4, o), P(rAt(40 + lift * 4) + 0.2, 40 + lift * 4, o * 0.35), 0.22, 6));
    }
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const A = (t, lift, o) => { const rad = (22.5 - lift * 3.4) + (rAt(40 + lift * 4) + 0.2 - (22.5 - lift * 3.4)) * t, y = 3.4 + (40 + lift * 4 - 3.4) * t; return P(rad, y, o * (1 - 0.65 * t)); };
      ST.push(strut(A(t0, 0, -1.5), A(t1, 0, 1.5), 0.09, 4), strut(A(t0, 1, 1.5), A(t1, 1, -1.5), 0.09, 4));
      ST.push(strut(A(t0, 0, -1.5), A(t1, 1, -1.5), 0.09, 4), strut(A(t0, 0, 1.5), A(t1, 1, 1.5), 0.09, 4), strut(A(t1, 0, -1.5), A(t1, 0, 1.5), 0.08, 4), strut(A(t1, 1, -1.5), A(t1, 1, 1.5), 0.08, 4), strut(A(t1, 0, 1.5), A(t1, 1, 1.5), 0.08, 4), strut(A(t1, 0, -1.5), A(t1, 1, -1.5), 0.08, 4));
    }
    CO.push(box(6, 2.2, 6, { p: P(21.5, 3.2, 0), r: [0, -a, 0] }));
    // stay cables to rock anchors
    const a2 = a + Math.PI / 3, c2 = Math.cos(a2), s2 = Math.sin(a2);
    ST.push(strut([c2 * 3.8, 58, s2 * 3.8], [c2 * 58, -2, s2 * 58], 0.09, 5), strut([c2 * 4.6, 44, s2 * 4.6], [c2 * 58, -2, s2 * 58], 0.07, 5));
    CO.push(box(4.5, 7, 4.5, { p: [c2 * 58, -2.5, s2 * 58], r: [0.1, -a2, 0.08] })); ST.push(cyl(0.6, 0.6, 1.2, { p: [c2 * 58, 1.2, s2 * 58] }, 8, 'y'));
  }
  // ---- docking arm with a small lit pad, toward -z ----
  const padLights = [];
  { const y = 41, L = 36, a = -Math.PI / 2 + 0.25, ca = Math.cos(a), sa = Math.sin(a);
    const P = (d, yy, o) => [ca * d - sa * o, yy, sa * d + ca * o];
    for (const o of [-1.2, 1.2]) for (const yy of [y, y + 2.2]) ST.push(strut(P(4, yy, o), P(L, yy, o), 0.14, 5));
    for (let d = 4; d < L; d += 2.9) {
      ST.push(strut(P(d, y, -1.2), P(d + 2.9, y + 2.2, -1.2), 0.07, 4), strut(P(d, y, 1.2), P(d + 2.9, y + 2.2, 1.2), 0.07, 4), strut(P(d, y, -1.2), P(d + 2.9, y, 1.2), 0.07, 4), strut(P(d, y + 2.2, -1.2), P(d, y + 2.2, 1.2), 0.06, 4), strut(P(d, y, -1.2), P(d, y + 2.2, -1.2), 0.06, 4), strut(P(d, y, 1.2), P(d, y + 2.2, 1.2), 0.06, 4));
    }
    ST.push(strut(P(5, y + 2.2, 0), P(5, y + 14, 0).map((v, i) => i === 1 ? v : v * 0.6), 0.1, 5), strut(P(3.6, y + 16, 0), P(L - 4, y + 2.2, 0), 0.06, 4), strut(P(3.6, y + 16, 0), P(L * 0.5, y + 2.2, 0), 0.06, 4));
    const pc = P(L + 6, y + 0.4, 0);
    const pad = new THREE.CylinderGeometry(8, 7.2, 0.8, 6); uvs(pad, 2, 0.2); pad.translate(pc[0], pc[1], pc[2]); H.push(pad);
    const top = new THREE.CircleGeometry(7.9, 6); top.rotateX(-Math.PI / 2); top.rotateY(Math.PI / 6); top.translate(pc[0], pc[1] + 0.41, pc[2]); DK.push(top);
    const rg = new THREE.RingGeometry(4.6, 5.1, 40); rg.rotateX(-Math.PI / 2); rg.translate(pc[0], pc[1] + 0.43, pc[2]); OR.push(rg);
    OR.push(box(6, 0.02, 0.6, { p: [pc[0], pc[1] + 0.43, pc[2]] }), box(0.6, 0.02, 4, { p: [pc[0], pc[1] + 0.43, pc[2]] }));
    for (let i = 0; i < 12; i++) { const aa = i / 12 * Math.PI * 2; padLights.push([pc[0] + Math.cos(aa) * 7.2, pc[1] + 0.55, pc[2] + Math.sin(aa) * 7.2]); }
    for (let i = 0; i < 3; i++) { const aa = i / 3 * Math.PI * 2 + 0.5; ST.push(strut([pc[0] + Math.cos(aa) * 5, pc[1] - 0.4, pc[2] + Math.sin(aa) * 5], P(L - 2, y - 3.2, 0), 0.12, 5)); }
    ST.push(strut(P(L - 2, y - 3.2, 0), P(L - 2, y, 0), 0.14, 5));
  }
  // ---- solar wings on booms ----
  const solar = [];
  for (const sgn of [-1, 1]) {
    const y = 55.5, a = 0.9, ca = Math.cos(a) * sgn, sa = Math.sin(a) * sgn;
    ST.push(strut([ca * 3.6, y, sa * 3.6], [ca * 25, y, sa * 25], 0.16, 6));
    for (let k = 0; k < 3; k++) {
      const d = 8.5 + k * 6.2;
      const p = new THREE.BoxGeometry(5.6, 0.12, 9.5); uvs(p, 1, 1); p.rotateZ(0.5 * sgn); p.rotateY(-Math.atan2(sa, ca)); p.translate(ca * d, y, sa * d); solar.push(p);
      const fr = new THREE.BoxGeometry(5.8, 0.08, 9.7); fr.rotateZ(0.5 * sgn); fr.rotateY(-Math.atan2(sa, ca)); fr.translate(ca * d, y - 0.06, sa * d); ST.push(fr);
    }
  }
  const solarMat = std({ map: solarTexture(), roughness: 0.22, metalness: 0.6, envMapIntensity: 1.0 });
  // ---- gallery ----
  const GY = 64;
  ST.push(cyl(9.2, 8.6, 0.5, { p: [0, GY + 0.25, 0] }, 48, 'y')); H.push(hcyl(3.5, 6.2, 2.2, GY - 2.2, 40));
  ring(1, 0, 16, (x, z) => ST.push(strut([x * 4.1, GY - 2.6, z * 4.1], [x * 8.8, GY, z * 8.8], 0.1, 4)));
  railing(8.9, GY + 0.5, 32, 1.25);
  // ---- lamp room ----
  const LY = GY + 0.5;
  BR.push(cyl(6.3, 6.3, 1.5, { p: [0, LY + 0.75, 0] }, 48, 'y'), cyl(6.45, 6.45, 0.3, { p: [0, LY + 1.5, 0] }, 48, 'y'));
  H.push(hcyl(6.0, 6.0, 1.3, LY, 24));
  ring(6.05, 0, 16, (x, z) => DK.push(strut([x, LY + 1.5, z], [x, LY + 14.2, z], 0.11, 5)));
  for (const yy of [LY + 5.7, LY + 9.9]) { const t = new THREE.TorusGeometry(6.05, 0.09, 5, 64); t.rotateX(Math.PI / 2); t.translate(0, yy, 0); DK.push(t); }
  ring(6.05, 0, 16, (x, z, a, i) => { const a2 = (i + 1) / 16 * Math.PI * 2, x2 = Math.cos(a2) * 6.05, z2 = Math.sin(a2) * 6.05; for (const [y0, y1] of [[LY + 1.5, LY + 5.7], [LY + 9.9, LY + 14.2]]) DK.push(strut(i % 2 ? [x, y0, z] : [x2, y0, z2], i % 2 ? [x2, y1, z2] : [x, y1, z], 0.045, 4)); });
  BR.push(cyl(6.5, 6.5, 0.5, { p: [0, LY + 14.4, 0] }, 48, 'y'));
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbfeee6, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.06, envMapIntensity: 1.1, side: THREE.DoubleSide, depthWrite: false });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.0, 12.7, 16, 1, true), glassMat); glass.position.y = LY + 7.85; glass.renderOrder = 3; g.add(glass);
  // roof: verdigris cone with ribs, vent ball, mast
  const RY = LY + 14.65;
  { const c = new THREE.ConeGeometry(7.3, 6.2, 32, 1, true); uvs(c, 3, 1); c.translate(0, RY + 3.1, 0); CU.push(c); }
  ring(1, 0, 16, (x, z) => BR.push(strut([x * 7.3, RY + 0.02, z * 7.3], [x * 0.4, RY + 6.1, z * 0.4], 0.09, 4)));
  BR.push(cyl(7.4, 7.4, 0.25, { p: [0, RY, 0] }, 48, 'y'), put(new THREE.SphereGeometry(1.15, 20, 14), { p: [0, RY + 6.6, 0] }), cyl(0.5, 0.7, 1, { p: [0, RY + 5.9, 0] }, 12, 'y'));
  ST.push(strut([0, RY + 7.2, 0], [0, RY + 24, 0], 0.12, 6));
  for (const [yy, w] of [[RY + 12, 2.6], [RY + 16, 1.8], [RY + 20, 1.1]]) ST.push(strut([-w, yy, 0], [w, yy, 0], 0.05, 4), strut([0, yy, -w], [0, yy, w], 0.05, 4));
  { const d = new THREE.SphereGeometry(2.2, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.42); d.scale(1, 0.45, 1); d.rotateZ(-1.1); d.translate(3.4, RY + 9.4, 0.5); H.push(d); ST.push(strut([0, RY + 9, 0], [2.6, RY + 9.1, 0.4], 0.1, 5)); }
  // ---- optic: rotating lens drum ----
  const optic = new THREE.Group(); optic.position.y = LAMP_Y; g.add(optic);
  const O = [];
  for (const yy of [-3.3, 3.3]) { const t = new THREE.TorusGeometry(3.1, 0.16, 6, 48); t.rotateX(Math.PI / 2); t.translate(0, yy, 0); O.push(t); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; O.push(strut([Math.cos(a) * 3.1, -3.3, Math.sin(a) * 3.1], [Math.cos(a) * 3.1, 3.3, Math.sin(a) * 3.1], 0.09, 5)); }
  for (let k = 1; k <= 3; k++) { const t = new THREE.TorusGeometry(0.8 * k, 0.07, 5, 40); t.rotateY(Math.PI / 2); t.translate(3.12, 0, 0); O.push(t); const t2 = t.clone(); t2.translate(-6.24, 0, 0); O.push(t2); }
  O.push(cyl(1.2, 1.6, 2.4, { p: [0, -4.4, 0] }, 16, 'y'));
  optic.add(mesh(merge(O), brass, { cast: false }));
  // lens faces: bright only near the beam axis; back face is a dim reflector
  const lensMat = new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Vector3(...beamCol) }, k: { value: 1 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; uniform vec3 col; uniform float k;
      void main(){ float al = max(dot(normalize(vN), normalize(vV)), 0.0); vec2 c = vUv - 0.5; float rr = length(c) * 2.0;
        float rings = 0.6 + 0.4 * sin(rr * 46.0);
        float core = exp(-rr * rr * 5.0);
        vec3 e = col * (3.0 * rings + 26.0 * core) * (0.25 + 0.75 * pow(al, 3.0)) + col * 2600.0 * pow(al, 900.0) * (0.3 + core);
        gl_FragColor = vec4(e * k, 1.0); }`,
  });
  const lf = new THREE.Mesh(new THREE.CircleGeometry(2.7, 40), lensMat); lf.rotation.y = Math.PI / 2; lf.position.x = 3.14; optic.add(lf);
  const lb = new THREE.Mesh(new THREE.CircleGeometry(2.7, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(beamCol[0] * 1.6, beamCol[1] * 1.6, beamCol[2] * 1.6) })); lb.rotation.y = -Math.PI / 2; lb.position.x = -3.14; optic.add(lb);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(beamCol[0] * 60, beamCol[1] * 60, beamCol[2] * 60) })); optic.add(bulb);

  // ---- emissive bits ----
  const E = (list, col) => { if (!list.length) return null; const m = new THREE.Mesh(merge(list), new THREE.MeshBasicMaterial({ color: new THREE.Color(...col) })); g.add(m); return m; };
  E(win, [7.5, 4.2, 1.5]); E(winCool, [2.2, 5.0, 5.4]);
  const amber = padLights.map(p => put(new THREE.SphereGeometry(0.16, 8, 6), { p }));
  ring(8.9, 0, 8, (x, z) => amber.push(put(new THREE.SphereGeometry(0.13, 8, 6), { p: [x, GY + 1.95, z] })));
  for (const y of [33.5, 49.5]) ring(rAt(y) + 2.5, 0, 5, (x, z) => amber.push(put(new THREE.SphereGeometry(0.12, 8, 6), { p: [x, y + 1.5, z] })));
  E(amber, [30, 15, 3]);
  const red = [put(new THREE.SphereGeometry(0.32, 10, 8), { p: [0, RY + 24.2, 0] }), put(new THREE.SphereGeometry(0.2, 8, 6), { p: [2.6, RY + 12, 0] }), put(new THREE.SphereGeometry(0.2, 8, 6), { p: [-2.6, RY + 12, 0] })];
  for (let k = 0; k < 3; k++) { const a2 = k / 3 * Math.PI * 2 + 0.55 + Math.PI / 3; red.push(put(new THREE.SphereGeometry(0.22, 8, 6), { p: [Math.cos(a2) * 58, 2.1, Math.sin(a2) * 58] })); }
  const redMesh = E(red, [40, 2.5, 1.2]);
  // flood lamps washing the station drum and the shaft
  const floods = [];
  for (const [p, c, I, d] of [[[19.5, 11, 8], [1.0, 0.62, 0.3], 260, 60], [[-16, 17.5, -9], [0.55, 0.85, 1.0], 160, 55], [[0, LAMP_Y - 1, 0], beamCol, 520, 90]]) {
    const l = new THREE.PointLight(new THREE.Color(...c), I, d, 2); l.position.set(...p); g.add(l); floods.push(l);
  }
  E([put(new THREE.SphereGeometry(0.3, 8, 6), { p: [19.5, 11, 8] })], [50, 30, 12]); E([put(new THREE.SphereGeometry(0.3, 8, 6), { p: [-16, 17.5, -9] })], [18, 30, 40]);

  const add = (list, mat, cast = true) => { if (list.length) g.add(mesh(merge(list), mat, { cast })); };
  add(H, hull); add(ST, steel); add(DK, dark); add(BR, brass); add(CU, copper); add(CO, concrete); add(OR, orange); add(solar, solarMat);
  return { group: g, optic, lensMat, redMesh, glass, floods };
}
