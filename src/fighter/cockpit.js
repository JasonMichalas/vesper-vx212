// Cockpit: sill frame, glass canopy, tub, seat, instrument panel, HUD and pilot.
import * as THREE from 'three';
import { yTop, canopyOutline, CANOPY } from './shape.js';
import { loft, put, merge, box, cyl, tube, rbox, mesh, M } from '../core/geo.js';
import { rng, TAU, lerp, clamp } from '../core/util.js';
import { buildPilot } from './pilot.js';

const N = 128;
const OUT = []; for (let i = 0; i < N; i++) OUT.push(canopyOutline(TAU * i / N));
const sillY = (x, z) => yTop(x, z) + 0.012;
const SILL = OUT.map(([x, z]) => sillY(x, z));
const Y_MEAN = SILL.reduce((a, b) => a + b, 0) / N;
// polar lookup of the outline about its centre
const PH = OUT.map(([x, z]) => Math.atan2(z, x - CANOPY.cx));
function outlineAt(phi) {
  // find segment whose polar angle brackets phi
  let best = 0, bd = 9;
  for (let i = 0; i < N; i++) { let d = Math.abs(Math.atan2(Math.sin(PH[i] - phi), Math.cos(PH[i] - phi))); if (d < bd) { bd = d; best = i; } }
  const j = (best + 1) % N, k = (best + N - 1) % N;
  const da = a => Math.atan2(Math.sin(a - phi), Math.cos(a - phi));
  const o = Math.sign(da(PH[j])) !== Math.sign(da(PH[best])) ? j : k;
  const a = Math.abs(da(PH[best])), b = Math.abs(da(PH[o])), f = a + b > 1e-9 ? a / (a + b) : 0;
  const r0 = Math.hypot(OUT[best][0] - CANOPY.cx, OUT[best][1]), r1 = Math.hypot(OUT[o][0] - CANOPY.cx, OUT[o][1]);
  return { r: lerp(r0, r1, f), y: lerp(SILL[best], SILL[o], f) };
}
const HD = x => 0.74 - 0.1 * clamp((x - 4.2) / 1.8) + 0.04 * clamp((4.2 - x) / 1.8);
// dome height at (x,z); returns null outside
export function domeY(x, z, inset = 0) {
  const dx = x - CANOPY.cx, r = Math.hypot(dx, z), o = outlineAt(Math.atan2(z, dx));
  const rho = r / (o.r - inset);
  if (rho > 1) return null;
  const w = rho * rho;
  return o.y * w + Y_MEAN * (1 - w) + HD(x) * Math.sqrt(Math.max(0, 1 - Math.pow(rho, 2.3))) - inset * 0.6;
}
function domeGeo(inset = 0, flip = false) {
  const rings = [], NR = 40;
  for (let k = 0; k <= NR; k++) {
    const rho = Math.sin((k / NR) * Math.PI / 2) * 0.9995 + 0.0005, ring = [];
    for (let i = 0; i < N; i++) {
      const s = rho * (1 - inset / Math.hypot(OUT[i][0] - CANOPY.cx, OUT[i][1]));
      const x = CANOPY.cx + (OUT[i][0] - CANOPY.cx) * s, z = OUT[i][1] * s, w = rho * rho;
      ring.push([x, SILL[i] * w + Y_MEAN * (1 - w) + HD(x) * Math.sqrt(Math.max(0, 1 - Math.pow(rho, 2.3))) - inset * 0.6, z]);
    }
    rings.push(ring);
  }
  return loft(rings, { closed: true, flip: !flip });
}
function arcAtX(x, inset, lift = 0) {
  const pts = [];
  for (let i = 0; i <= 60; i++) { const z = lerp(-0.7, 0.7, i / 60), y = domeY(x, z, inset); if (y !== null) pts.push([x, y + lift, z]); }
  return pts;
}

function displayTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), rnd = rng(404);
  g.fillStyle = '#050607'; g.fillRect(0, 0, 1024, 512);
  const panel = (x, y, w, h, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#04110f'; g.fillRect(x, y, w, h); g.translate(x, y); fn(w, h); g.restore(); g.strokeStyle = '#2b2e31'; g.lineWidth = 6; g.strokeRect(x, y, w, h); };
  // left: engine / systems
  panel(24, 60, 290, 300, (w, h) => {
    g.font = 'bold 17px Consolas, monospace'; g.fillStyle = '#58f0c0'; g.fillText('ENG  L      R', 14, 26);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) { const v = 0.35 + rnd() * 0.55; g.fillStyle = '#0c3b33'; g.fillRect(24 + k * 130 + i * 26, 44, 18, 150); g.fillStyle = v > 0.82 ? '#ffb02e' : '#3df2b4'; g.fillRect(24 + k * 130 + i * 26, 44 + 150 * (1 - v), 18, 150 * v); }
    g.fillStyle = '#58f0c0'; g.font = '15px Consolas, monospace';
    ['N1  88.4  88.1', 'EGT  612  608', 'FF  2.31  2.29', 'HYD  OK   OK', 'O2  97%   CAB 8.1'].forEach((s, i) => g.fillText(s, 14, 222 + i * 18));
  });
  // centre: attitude + nav
  panel(340, 30, 344, 360, (w, h) => {
    g.save(); g.translate(w / 2, h / 2); g.rotate(-0.12);
    g.fillStyle = '#1d5fa8'; g.fillRect(-300, -300, 600, 320); g.fillStyle = '#7a4a22'; g.fillRect(-300, 20, 600, 300);
    g.strokeStyle = '#f2f2f2'; g.lineWidth = 3; g.beginPath(); g.moveTo(-300, 20); g.lineTo(300, 20); g.stroke();
    g.lineWidth = 2; g.font = '14px Consolas, monospace'; g.fillStyle = '#f2f2f2';
    for (let i = -3; i <= 3; i++) if (i) { const y = 20 - i * 38, hw = i % 2 ? 26 : 48; g.beginPath(); g.moveTo(-hw, y); g.lineTo(hw, y); g.stroke(); g.fillText(String(Math.abs(i * 5)), hw + 6, y + 5); }
    g.restore();
    g.strokeStyle = '#ffd23c'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2 - 70, h / 2); g.lineTo(w / 2 - 24, h / 2); g.lineTo(w / 2, h / 2 + 16); g.lineTo(w / 2 + 24, h / 2); g.lineTo(w / 2 + 70, h / 2); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(8, 110, 58, 140); g.fillRect(w - 66, 110, 58, 140);
    g.fillStyle = '#58f0c0'; g.font = 'bold 18px Consolas, monospace'; g.fillText('412', 14, 186); g.fillText('31.2', w - 62, 186);
    g.font = '14px Consolas, monospace'; g.fillText('HDG 274   M 0.82   G 1.0', 60, h - 14);
  });
  // right: scope
  panel(710, 60, 290, 300, (w, h) => {
    g.strokeStyle = '#1f8f74'; g.lineWidth = 1.5;
    for (let r = 40; r <= 220; r += 45) { g.beginPath(); g.arc(w / 2, h - 20, r, Math.PI, TAU); g.stroke(); }
    for (let a = -60; a <= 60; a += 30) { g.beginPath(); g.moveTo(w / 2, h - 20); g.lineTo(w / 2 + Math.sin(a * Math.PI / 180) * 240, h - 20 - Math.cos(a * Math.PI / 180) * 240); g.stroke(); }
    const gr = g.createLinearGradient(w / 2, h - 20, w / 2 + 120, 40); gr.addColorStop(0, 'rgba(61,242,180,0.5)'); gr.addColorStop(1, 'rgba(61,242,180,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(w / 2, h - 20); g.arc(w / 2, h - 20, 240, -1.25, -0.95); g.closePath(); g.fill();
    for (let i = 0; i < 9; i++) { g.fillStyle = i < 2 ? '#ff5a3c' : '#eafff6'; const a = -2.6 + rnd() * 2.1, r = 60 + rnd() * 160; g.fillRect(w / 2 + Math.cos(a) * r, h - 20 + Math.sin(a) * r, 7, 7); }
    g.fillStyle = '#58f0c0'; g.font = '14px Consolas, monospace'; g.fillText('RNG 40   TRK 09', 12, 20);
  });
  // lower strip: warning lights and keys
  for (let i = 0; i < 26; i++) { const on = rnd() < 0.3; g.fillStyle = on ? (rnd() < 0.5 ? '#ffb02e' : '#3df2b4') : '#16191b'; g.fillRect(30 + i * 37.5, 420, 28, 16); g.fillStyle = on && rnd() < 0.3 ? '#ff4a30' : '#101214'; g.fillRect(30 + i * 37.5, 450, 28, 16); }
  for (let i = 0; i < 40; i++) { g.fillStyle = '#1b1e20'; g.fillRect(30 + i * 24.2, 482, 18, 14); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

function helmetTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), rnd = rng(77);
  g.fillStyle = '#e9e7e1'; g.fillRect(0, 0, 1024, 512);
  // centre stripe over the crown (u = 0.25 is forward in our mapping)
  const fwd = 512;
  g.fillStyle = '#c2451a'; g.fillRect(fwd - 46, 0, 92, 330); g.fillRect(fwd - 512 - 46, 0, 92, 330); g.fillRect(fwd + 512 - 46, 0, 92, 330);
  g.fillStyle = '#1c1d1f'; g.fillRect(fwd - 60, 0, 8, 330); g.fillRect(fwd + 52, 0, 8, 330);
  g.fillStyle = '#1c1d1f'; g.font = 'bold 64px "Arial Narrow", Arial'; g.textAlign = 'center';
  g.fillText('212', fwd + 200, 200); g.save(); g.translate(fwd - 200, 200); g.fillText('VX', 0, 0); g.restore();
  g.fillStyle = '#1c2a44'; g.beginPath(); g.arc(fwd + 256, 250, 26, 0, TAU); g.fill();
  for (let i = 0; i < 500; i++) { g.strokeStyle = `rgba(40,40,40,${0.05 + rnd() * 0.15})`; g.lineWidth = 0.6 + rnd(); const x = rnd() * 1024, y = rnd() * 512, a = rnd() * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * (4 + rnd() * 26), y + Math.sin(a) * (2 + rnd() * 8)); g.stroke(); }
  for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(90,88,84,${0.2 + rnd() * 0.4})`; g.beginPath(); g.ellipse(rnd() * 1024, rnd() * 512, 1 + rnd() * 4, 1 + rnd() * 2, rnd() * 3, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.wrapS = THREE.RepeatWrapping; return t;
}

export function build(renderer, api) {
  const g = new THREE.Group(); g.name = 'cockpit'; api.group.add(g);
  const dark = M.std(0x17181a, 0.55, 0.6), darkMatte = M.std(0x121315, 0.85, 0.1), frameMat = M.std(0x1d1f22, 0.38, 0.85);
  const fabric = M.std(0x2b2d2a, 0.95, 0), suit = M.std(0x4d5636, 0.9, 0), strap = M.std(0x8a8468, 0.85, 0);
  const steel = M.std(0xb9bcc0, 0.25, 1), yellow = M.std(0xd9a514, 0.6, 0), orange = M.std(0xc2451a, 0.5, 0);

  // --- sill + bows
  const sillPts = OUT.map(([x, z], i) => [x, SILL[i] + 0.018, z]);
  const frames = [tube(sillPts, 0.032, { seg: 256, radial: 10, closed: true })];
  frames.push(tube(arcAtX(5.42, 0.0, 0.004), 0.026, { seg: 80, radial: 8 }));           // windscreen bow
  frames.push(tube(arcAtX(3.28, 0.0, 0.004), 0.02, { seg: 80, radial: 8 }));            // aft bow
  // inner rail with bolts
  frames.push(tube(OUT.map(([x, z], i) => [CANOPY.cx + (x - CANOPY.cx) * 0.955, SILL[i] - 0.02, z * 0.955]), 0.014, { seg: 256, radial: 6, closed: true }));
  const bolts = [];
  for (let i = 0; i < N; i += 2) { const [x, z] = OUT[i]; bolts.push(put(new THREE.SphereGeometry(0.0085, 8, 6), { p: [x, SILL[i] + 0.047, z], s: [1, 0.55, 1] })); }
  g.add(mesh(merge(frames), frameMat), mesh(merge(bolts), steel));
  // --- glass: outer shell with transmission, thin inner shell for the double reflection
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xfff4e0, roughness: 0.015, metalness: 0, transmission: 1, thickness: 0.035, ior: 1.52, attenuationColor: new THREE.Color(0xd9b16a), attenuationDistance: 0.22,
    clearcoat: 0, specularIntensity: 1, envMapIntensity: 0.9, side: THREE.FrontSide, transparent: false,
  });
  const outer = mesh(domeGeo(0), glass, { cast: false, recv: false, name: 'canopyGlass' });
  const innerMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.018, envMapIntensity: 1.0, side: THREE.BackSide, depthWrite: false });
  const inner = mesh(domeGeo(0.022, true), innerMat, { cast: false, recv: false });
  inner.renderOrder = 2;
  g.add(outer, inner);

  // --- tub
  const floorY = Y_MEAN - 1.02, rings = [];
  for (const [s, dy] of [[0.985, 0.0], [0.95, -0.06], [0.93, -0.3], [0.9, -0.7], [0.84, -1.0]]) rings.push(OUT.map(([x, z], i) => [CANOPY.cx + (x - CANOPY.cx) * s, Math.max(floorY, SILL[i] + dy * 1.0), z * s]));
  rings.push(OUT.map(([x, z]) => [CANOPY.cx + (x - CANOPY.cx) * 0.02, floorY, z * 0.02]));
  g.add(mesh(loft(rings, { closed: true, flip: false }), new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide }), { cast: false }));

  // --- seat
  const sx = 3.42, seatY = Y_MEAN - 0.72, parts = [], cush = [], hs = [];
  parts.push(rbox(0.5, 0.12, 0.5, 0.03, { p: [sx + 0.3, seatY - 0.02, 0] }));
  parts.push(rbox(0.14, 1.12, 0.5, 0.03, { p: [sx - 0.12, seatY + 0.5, 0], r: [0, 0, 0.26] }));
  parts.push(rbox(0.1, 1.5, 0.08, 0.02, { p: [sx - 0.3, seatY + 0.5, 0.2], r: [0, 0, 0.26] }), rbox(0.1, 1.5, 0.08, 0.02, { p: [sx - 0.3, seatY + 0.5, -0.2], r: [0, 0, 0.26] }));
  parts.push(rbox(0.2, 0.3, 0.36, 0.05, { p: [sx - 0.33, seatY + 1.17, 0], r: [0, 0, 0.2] }));  // headrest box
  cush.push(rbox(0.44, 0.08, 0.44, 0.035, { p: [sx + 0.31, seatY + 0.07, 0] }), rbox(0.08, 0.72, 0.42, 0.035, { p: [sx - 0.03, seatY + 0.45, 0], r: [0, 0, 0.26] }));
  cush.push(rbox(0.07, 0.2, 0.26, 0.03, { p: [sx - 0.235, seatY + 1.16, 0], r: [0, 0, 0.2] }));
  hs.push(tube([[sx - 0.3, seatY + 1.34, -0.1], [sx - 0.22, seatY + 1.4, -0.06], [sx - 0.22, seatY + 1.4, 0.06], [sx - 0.3, seatY + 1.34, 0.1]], 0.014, { seg: 24, radial: 8 }));  // ejection loop
  hs.push(tube([[sx + 0.5, seatY + 0.06, -0.07], [sx + 0.56, seatY + 0.14, -0.04], [sx + 0.56, seatY + 0.14, 0.04], [sx + 0.5, seatY + 0.06, 0.07]], 0.012, { seg: 20, radial: 8 }));
  g.add(mesh(merge(parts), dark), mesh(merge(cush), fabric), mesh(merge(hs), yellow));

  // --- instrument panel, glare shield, consoles, stick, throttle
  const px = 5.02, py = Y_MEAN - 0.2;
  const disp = displayTexture();
  const panelMat = new THREE.MeshStandardMaterial({ map: disp, emissiveMap: disp, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.25, metalness: 0.1 });
  const pan = mesh(new THREE.PlaneGeometry(0.62, 0.31), panelMat, { cast: false }); pan.position.set(px, py, 0); pan.rotation.set(0, -Math.PI / 2, 0); pan.rotateX(-0.2);
  g.add(pan);
  const ip = [rbox(0.1, 0.42, 0.7, 0.02, { p: [px + 0.06, py, 0], r: [0, 0, 0.2] })];
  ip.push(rbox(0.34, 0.03, 0.7, 0.012, { p: [px + 0.06, py + 0.215, 0], r: [0, 0, -0.1] }));           // glare shield
  ip.push(rbox(1.5, 0.2, 0.16, 0.02, { p: [4.2, Y_MEAN - 0.4, 0.4] }), rbox(1.5, 0.2, 0.16, 0.02, { p: [4.2, Y_MEAN - 0.4, -0.4] }));   // side consoles
  ip.push(rbox(0.3, 0.5, 0.22, 0.02, { p: [4.9, Y_MEAN - 0.62, 0] }));                                  // centre pedestal
  g.add(mesh(merge(ip), darkMatte));
  // console switches and knobs
  const sw = [], rnd = rng(12);
  for (const sgn of [1, -1]) for (let i = 0; i < 26; i++) { const x = 3.6 + rnd() * 1.25, z = sgn * (0.34 + rnd() * 0.11); sw.push(rnd() < 0.5 ? cyl(0.008, 0.006, 0.03, { p: [x, Y_MEAN - 0.285, z] }, 8, 'y') : box(0.03, 0.012, 0.02, { p: [x, Y_MEAN - 0.293, z] })); }
  g.add(mesh(merge(sw), M.std(0x9a9da0, 0.4, 0.8), { cast: false }));
  // HUD combiner
  const hud = mesh(rbox(0.012, 0.2, 0.26, 0.004, { p: [px + 0.16, py + 0.34, 0], r: [0, 0, -0.5] }), new THREE.MeshPhysicalMaterial({ color: 0xb8ffd8, roughness: 0.02, transmission: 0.95, thickness: 0.01, ior: 1.5, envMapIntensity: 1.2 }), { cast: false });
  g.add(hud, mesh(merge([box(0.014, 0.2, 0.014, { p: [px + 0.13, py + 0.28, 0.135], r: [0, 0, -0.5] }), box(0.014, 0.2, 0.014, { p: [px + 0.13, py + 0.28, -0.135], r: [0, 0, -0.5] }), rbox(0.14, 0.04, 0.2, 0.012, { p: [px + 0.1, py + 0.245, 0] })]), dark));

  // --- pilot
  const pilot = buildPilot({ helmetMap: helmetTexture() }); pilot.position.set(sx + 0.2, seatY + 0.12, 0); pilot.rotation.z = 0.2; g.add(pilot);

  // cockpit glow from the displays
  const glow = new THREE.PointLight(0x6fffd0, 0.35, 2.2, 2); glow.position.set(px - 0.25, py + 0.02, 0); g.add(glow);
  return { update() {} };
}
