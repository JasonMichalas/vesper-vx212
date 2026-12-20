// The shipyard: turns the carrier into a half-built hull (finished stern, patchy
// midships, bare ribs forward) and wraps it in an open-frame drydock with
// scaffolds, gantries, flood banks, cabins and stockpiles. Returns the weld
// sites, flood lights and work lamps for the stage to animate.
import * as THREE from 'three';
import { rng } from '../../core/util.js';
import { box, cyl } from '../../core/geo.js';
import { Bag, PAL, mul, strips, cap } from './kit.js';
import { HW, HD, hullRing } from './hull.js';
import { rod, GLOW as G } from './greebles.js';

export const YARD = { XD: -130, XS: 40, X1: 330, HATCH: [-120, -40], DOCK: { x0: -560, x1: 560, z: 190, y0: -130, y1: 150, w: 14 } };
const h3 = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

// which quads of the finished carrier survive
export function hullRule(q) {
  const { XD, XS } = YARD;
  if (q.slot === 'glow') return q.cx > -405 && q.maxX <= XD;      // engines are cold
  if (q.maxX <= XD + 0.01) return true;
  if (q.cx > XS || q.maxX - q.minX > 15 || q.cy > -0.45) return false;
  const f = (q.cx - XD) / (XS - XD), low = Math.min(1, Math.max(0, (-q.cy - 18) / 36));
  const sz = q.cz > 0 ? 1 : 0;
  const hh = 0.55 * h3(Math.floor(q.cx / 10), Math.floor(q.cy / 5), Math.floor(q.cz / 12)) + 0.45 * h3(Math.floor(q.cx / 30), Math.floor(q.cy / 16) + 7, sz);
  return hh > f * 1.2 - 0.42 * low + 0.06;
}

export function defineYardProtos(inst) {
  const def = (name, fn, opt = {}) => { const b = new Bag(); fn(b); inst.define(name, b); Object.assign(inst.protos[name], opt); };
  const { light, slate, graphite, amber, steel, steelDark, white } = PAL;
  // unit beam along +x (0..1), 1 x 1 section
  def('beam', b => b.add(box(1, 1, 1, { p: [0.5, 0, 0] }), white, 'frame'));
  // I-beam along +x (0..1), 1 tall, 0.6 wide
  def('ibeam', b => { b.add(box(1, 0.12, 0.6, { p: [0.5, 0.44, 0] }), white, 'frame'); b.add(box(1, 0.12, 0.6, { p: [0.5, -0.44, 0] }), white, 'frame'); b.add(box(1, 0.76, 0.1, { p: [0.5, 0, 0] }), white, 'frame'); });
  // truss panel: unit cube bay along +x, square-section members
  def('tp', b => {
    const r = 0.036, c = 0.5;
    for (const [y, z] of [[-c, -c], [-c, c], [c, -c], [c, c]]) b.add(rod([0, y, z], [1, y, z], r, 4), white, 'dock');
    b.add(rod([0, -c, -c], [0, c, -c], r * 0.7, 4), white, 'dock'); b.add(rod([0, -c, c], [0, c, c], r * 0.7, 4), white, 'dock');
    b.add(rod([0, -c, -c], [0, -c, c], r * 0.7, 4), white, 'dock'); b.add(rod([0, c, -c], [0, c, c], r * 0.7, 4), white, 'dock');
    b.add(rod([0, -c, -c], [1, c, -c], r * 0.6, 4), white, 'dock'); b.add(rod([0, c, c], [1, -c, c], r * 0.6, 4), white, 'dock');
    b.add(rod([0, c, -c], [1, c, c], r * 0.6, 4), white, 'dock'); b.add(rod([0, -c, c], [1, -c, -c], r * 0.6, 4), white, 'dock');
  });
  // scaffold bay: 4 m long (x), 3 m lift (y), 1.6 m deep (z 0..1.6, z = 0 against the work face)
  def('scaf', b => {
    const t = 0.045;
    for (const x of [0, 4]) for (const z of [0.1, 1.6]) b.add(rod([x, 0, z], [x, 3, z], t, 5), steel, 'steel');
    for (const z of [0.1, 1.6]) b.add(rod([0, 0, z], [4, 0, z], t, 5), steel, 'steel');
    for (const x of [0, 4]) b.add(rod([x, 0, 0.1], [x, 0, 1.6], t, 5), steel, 'steel');
    b.add(rod([0, 0, 1.6], [4, 3, 1.6], t * 0.8, 5), steel, 'steel');
    b.add(rod([0, 1.1, 1.6], [4, 1.1, 1.6], t * 0.8, 5), amber); b.add(rod([0, 0.55, 1.6], [4, 0.55, 1.6], t * 0.7, 5), steel, 'steel');
    b.add(box(3.96, 0.07, 1.3, { p: [2, 0.06, 0.85] }), [0.5, 0.42, 0.3]); b.add(box(3.96, 0.16, 0.03, { p: [2, 0.15, 1.56] }), [0.55, 0.5, 0.12]);
  });
  // flood bank: emits along +x; 3 m wide (z), 2 m tall
  def('flood', b => {
    b.add(box(0.5, 2.1, 3.1, { p: [-0.1, 0, 0] }), graphite); b.add(box(0.3, 0.3, 3.6, { p: [-0.5, 0, 0] }), slate); b.add(box(1.4, 0.24, 0.24, { p: [-1.1, 0, 0] }), slate);
    for (const y of [-0.52, 0.52]) for (const z of [-1.02, 0, 1.02]) { b.add(cyl(0.42, 0.42, 0.08, { p: [0.19, y, z] }, 12, 'x'), [22, 26, 34], 'glow'); b.add(cyl(0.48, 0.5, 0.2, { p: [0.12, y, z] }, 12, 'x', true), steelDark, 'steel'); }
    for (const z of [-1.6, 1.6]) b.add(box(0.7, 2.2, 0.06, { p: [0.2, 0, z] }), graphite);
    b.add(box(0.7, 0.06, 3.2, { p: [0.2, 1.08, 0] }), graphite);
  }, { noCast: true });
  // work lamp: caged bulb hanging from y = 0
  def('wlamp', b => { b.add(rod([0, 0, 0], [0, -1.4, 0], 0.025, 4), graphite); b.add(cyl(0.34, 0.1, 0.3, { p: [0, -1.5, 0] }, 8, 'y'), amber); b.add(new THREE.SphereGeometry(0.2, 8, 6).translate(0, -1.72, 0), [20, 22, 26], 'glow'); }, { noCast: true });
  // welding rig: cart with bottles and a mast lamp
  def('rig', b => { b.add(box(1.4, 0.5, 0.9, { p: [0, 0.35, 0] }), amber); for (const z of [-0.25, 0.25]) b.add(cyl(0.16, 0.16, 1.3, { p: [-0.4, 1.1, z] }, 8, 'y'), [0.55, 0.12, 0.08]); b.add(rod([0.5, 0.6, 0], [0.5, 2.6, 0], 0.03, 4), light); b.add(box(0.3, 0.2, 0.4, { p: [0.5, 2.7, 0] }), [18, 20, 24], 'glow'); });
}

export function buildYard({ inst, bag, atlas }) {
  const rnd = rng(4242);
  const R = (a, b) => a + (b - a) * rnd(), chance = p => rnd() < p, pick = a => a[Math.floor(rnd() * a.length)];
  const { XD, XS, X1, HATCH, DOCK } = YARD;
  const { ivory, light, slate, graphite, dark, amber, orange, teal, steel, steelDark, copper, white } = PAL;
  const oxide = [0.40, 0.085, 0.045], oxide2 = [0.30, 0.07, 0.05], zinc = [0.52, 0.47, 0.13], bare = [0.30, 0.32, 0.36], bareD = [0.16, 0.17, 0.2];
  const put = (n, p, r, s, c) => inst.put(n, p, r || [0, 0, 0], s ?? 1, c);
  const _x = new THREE.Vector3(1, 0, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  // stretch a unit-x prototype between two points
  function span(name, a, b, ty, tz, color, roll = 0) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length(); if (len < 1e-4) return;
    _q.setFromUnitVectors(_x, _d.normalize()); if (roll) _q.multiply(new THREE.Quaternion().setFromAxisAngle(_x, roll));
    inst.putM(name, _m.compose(_p.set(...a), _q, _s.set(len, ty, tz)).clone(), color);
  }
  // truss run: square truss of width w from a to b (axis-aligned runs)
  function truss(a, b, w, color) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length(), n = Math.max(1, Math.round(len / w)), l = len / n; _d.normalize();
    _q.setFromUnitVectors(_x, _d);
    for (let k = 0; k < n; k++) inst.putM('tp', _m.compose(_p.set(a[0] + _d.x * l * k, a[1] + _d.y * l * k, a[2] + _d.z * l * k), _q, _s.set(l, w, w)).clone(), color);
  }
  const welds = [], floods = [], lamps = [], beacons = [];
  const weld = (p, n, crew = false) => welds.push({ p, n, seed: rnd(), period: R(1.4, 4.2), duty: R(0.3, 0.62), crew });

  // ======================= the hull under construction =======================
  // closing bulkhead of the finished section
  bag.add(cap(hullRing(XD, -0.4), [1, 0, 0]), [0.78, 0.8, 0.84], 'wall');
  for (const y of [-8, -19, -30, -42]) for (let z = -52; z <= 52; z += 13) if (Math.abs(z) > 20 || y < -24) { if (Math.abs(z) < HW(XD) * (y < -24 ? 0.6 : 0.9)) put('bay', [XD + 0.25, y, z], [0, -Math.PI / 2, 0], 1.6); }
  put('boxU', [XD + 0.3, -16, 0], null, [0.5, 15, 36], graphite); put('boxU', [XD + 0.6, -15, 0], null, [0.2, 13, 33], [0.05, 0.055, 0.065]);
  for (const z of [-18.6, 18.6]) put('win', [XD + 0.65, -8.5, z], null, [0.2, 13.5, 0.35], mul(G.amber, 0.7));
  put('win', [XD + 0.65, -1.6, 0], null, [0.2, 0.3, 34], mul(G.white, 0.7));
  // deck edge: safety rail and amber lamps where the flight deck stops
  for (let z = -32; z < 32; z += 4) put('rail', [XD - 0.3, 0, z + 4], [0, Math.PI / 2, 0]);
  for (let z = -30; z <= 30; z += 10) { put('win', [XD - 0.6, 0.12, z], null, [0.5, 0.12, 0.5], G.amber); beacons.push({ p: [XD - 0.6, 0.5, z], color: G.amber, period: 1.2, phase: (z + 30) / 60, size: 0.35 }); }

  // ribs
  const ribFace = (x, t, o0, depth, col, only) => {
    const O = (xx, off) => hullRing(xx, off);
    const r = [O(x - t, o0), O(x + t, o0), O(x + t, o0 - depth), O(x - t, o0 - depth), O(x - t, o0)];
    for (let k = 0; k < 4; k++) bag.add(strips([r[k], r[k + 1]], { only, flip: false }), col, 'frame');
  };
  const xsRib = [];
  for (let x = XD + 10; x <= X1 + 1e-6; x += 10) {
    xsRib.push(x);
    const web = Math.round(x / 10) % 6 === 0, inHatch = x >= HATCH[0] && x <= HATCH[1];
    let only = null;
    if (x > 312) only = j => j >= 6 && j <= 8; else if (x > 284) only = j => j >= 4 && j <= 10; else if (inHatch) only = j => j !== 15;
    const col = x > 250 ? zinc : web ? oxide2 : mul(oxide, 0.85 + 0.3 * h3(x, 1, 2));
    ribFace(x, web ? 0.55 : 0.4, -0.25, web ? 7 : 3.2, col, only);
    // flanges (I-section look)
    ribFace(x, web ? 1.3 : 1.0, -0.2, 0.28, mul(col, 0.8), only);
    ribFace(x, web ? 1.1 : 0.8, -(web ? 7 : 3.2) - 0.1, 0.25, mul(col, 0.8), only);
  }
  // hatch coaming beams
  for (const s of [-1, 1]) span('ibeam', [HATCH[0] - 10, -1.2, s * 34], [HATCH[1] + 10, -1.2, s * 34], 2.4, 2.0, zinc);
  // stringers
  for (let i = 0; i < xsRib.length - 1; i++) {
    const x0 = xsRib[i], x1 = xsRib[i + 1], a = hullRing(x0, -1.4), b = hullRing(x1, -1.4);
    for (let j = 0; j < 16; j++) {
      if (x1 > 312 && (j < 7 || j > 8)) continue; if (x1 > 284 && (j < 4 || j > 11)) continue;
      if (x0 >= HATCH[0] - 1 && x1 <= HATCH[1] + 1 && (j === 0 || j === 15)) continue;
      if (x0 > 120 && chance((x0 - 120) / 500)) continue;
      span('beam', a[j], b[j], 0.55, 0.55, (j === 7 || j === 8) ? bareD : bare);
    }
    // deck girders between the rib tops (three lines), outside the hatch
    if (!(x0 >= HATCH[0] - 1 && x1 <= HATCH[1] + 1) && x1 <= 284) for (const z of [-22, 0, 22]) if (chance(0.9)) span('ibeam', [x0, -1.3, z], [x1, -1.3, z], 1.3, 0.9, bare);
  }
  // keel girder, laid well ahead of the ribs
  for (let x = XD; x < 396; x += 10) { const y = -HD(Math.min(x, 330)) + 1.6; const y1 = -HD(Math.min(x + 10, 330)) + 1.6; span('beam', [x, y, 0], [x + 10, y1, 0], 2.6, 4.2, bareD); if (x > 300) for (const s of [-1, 1]) span('beam', [x, y - 0.6, s * 9], [x + 10, y1 - 0.6, s * 9], 1.2, 1.4, zinc); }
  for (let x = 340; x < 396; x += 14) span('beam', [x, -HD(330) + 1, -12], [x, -HD(330) + 1, 12], 1.0, 1.0, zinc);
  beacons.push({ p: [397, -HD(330) + 3.2, 0], color: G.red, period: 1.5, phase: 0.1, size: 0.8 });

  // nave: tank-top floor, pillars, side decks
  const NZ = 24;                                   // half-width of the clear nave
  const floorY = x => -HD(x) + 3.2;
  for (let i = 0; i < xsRib.length - 1; i++) {
    const x0 = xsRib[i], xm = x0 + 5; if (xm > 300) break;
    const W = HW(xm), fy = floorY(xm);
    if (chance(xm < 150 ? 0.92 : 0.6)) bag.add(box(9.5, 0.3, W * 0.8, { p: [xm, fy, 0] }), [0.5, 0.52, 0.56], 'deck');
    // side decks at two levels
    for (const s of [-1, 1]) for (const [y, wy] of [[-15.6, W - 4.5], [-30.5, W * 0.86 - 3]]) {
      if (wy < NZ + 5 || -y > HD(xm) - 9) continue;
      const have = chance(xm < 100 ? 0.82 : xm < 220 ? 0.6 : 0.3);
      if (!have) continue;
      bag.add(box(9.6, 0.32, wy - NZ, { p: [xm, y, s * (NZ + wy) / 2] }), [0.62, 0.64, 0.68], 'deck');
      span('ibeam', [x0, y - 0.7, s * (NZ + 0.2)], [x0 + 10, y - 0.7, s * (NZ + 0.2)], 1.1, 0.7, zinc);
      // railings on the nave edge
      if (chance(0.85)) for (const dx of [0.5, 5]) put('rail', [x0 + dx, y + 0.16, s * (NZ + 0.5)]);
      // dressing
      const zz = () => s * R(NZ + 3.5, wy - 2);
      const kind = rnd();
      if (kind < 0.2) { put('tankV', [xm + R(-3, 3), y + 0.16, zz()], [0, R(0, 6), 0], R(0.9, 1.5), pick([ivory, amber, teal, light])); put('tankV', [xm + R(-3, 3), y + 0.16, zz()], null, R(0.8, 1.2), pick([ivory, orange])); }
      else if (kind < 0.45) { for (let k = 0; k < 3; k++) put('crate', [xm + R(-4, 4), y + 0.16, zz()], [0, R(0, 3), 0], R(0.8, 1.4), pick([ivory, amber, teal, orange, slate])); }
      else if (kind < 0.6) put('tank', [xm, y + 0.16, zz()], [0, chance(0.5) ? 0 : Math.PI / 2, 0], R(0.7, 1.0), pick([ivory, light, amber]));
      else if (kind < 0.72) { put('rig', [xm + R(-3, 3), y + 0.16, s * (NZ + 2.2)], [0, R(0, 6), 0]); }
      else if (kind < 0.8) put('hatch', [xm, y + 0.16, zz()], null, 1.2);
      if (chance(0.5)) put('crew', [xm + R(-4, 4), y + 0.16, s * R(NZ + 1.2, NZ + 5)], [0, R(0, 6.28), 0], 1, pick([ivory, [0.95, 0.42, 0.14], [0.95, 0.7, 0.15]]));
      if (chance(0.55)) { put('wlamp', [xm, y + 14.4 > -1.5 ? -2 : y + 14.4, s * (NZ + 4)], null, 1.6); lamps.push([xm, (y + 14.4 > -1.5 ? -2 : y + 14.4) - 2.7, s * (NZ + 4)]); }
      // welders at the deck edge, sparks falling into the nave
      if (chance(0.3)) { const wx = x0 + R(1, 9); put('crew', [wx, y + 0.16, s * (NZ + 0.9)], [0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0], 1, [0.95, 0.42, 0.14]); weld([wx, y + 1.0, s * (NZ - 0.1)], [R(-0.4, 0.4), -0.5, -s], true); }
    }
    // pillars and arcade beams along the nave
    if (Math.round(x0 / 10) % 2 === 0 && x0 < 280) for (const s of [-1, 1]) {
      if (x0 >= HATCH[0] && x0 <= HATCH[1] && false) continue;
      span('beam', [x0, fy, s * NZ], [x0, -2.2, s * NZ], 0.9, 0.9, bare);
      for (const y of [-15.6, -30.5]) if (-y < HD(x0) - 9) { span('beam', [x0, y - 0.4, s * NZ], [x0, y - 4.2, s * (NZ + 4)], 0.35, 0.35, bare); }
      if (chance(0.6)) { put('wlamp', [x0 + 0.8, -3.0, s * (NZ - 1.6)], null, 1.8); lamps.push([x0 + 0.8, -6.1, s * (NZ - 1.6)]); }
    }
  }
  // long service runs down the nave edges
  for (const s of [-1, 1]) {
    for (const [y, r, col, nm] of [[-17.2, 0.45, copper, 'pipeS'], [-17.0, 0.3, [0.75, 0.62, 0.1], 'pipeP'], [-32.2, 0.5, steel, 'pipeS'], [-3.4, 0.38, [0.1, 0.4, 0.45], 'pipeP']])
      for (let x = XD + 2; x < 250; x += 30) if (chance(0.85)) { span(nm, [x, y, s * (NZ + (nm === 'pipeP' ? 1.5 : 0.7))], [x + 29.4, y, s * (NZ + (nm === 'pipeP' ? 1.5 : 0.7))], r, r, col); }
  }
  // weld sites on the frame: inner rib edges (sparks fall inward) and the plating front (outward)
  for (let k = 0; k < 190; k++) {
    const x = pick(xsRib); if (x > 300) continue;
    const j = Math.floor(R(0, 16)), ring = hullRing(x, -4.2), p = ring[j], q = ring[(j + 1) % 16], f = rnd();
    const pos = [x + R(-0.6, 0.6), p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
    if (Math.abs(pos[2]) < 30 && pos[1] > -8 && x >= HATCH[0] && x <= HATCH[1]) continue;
    const n = new THREE.Vector3(R(-0.5, 0.5), -22 - pos[1], -pos[2]).normalize();
    weld(pos, [n.x, n.y, n.z]);
  }
  for (let k = 0; k < 120; k++) {
    const x = R(XD + 4, XS + 30), j = pick([0, 1, 1, 2, 5, 6, 8, 9, 12, 13, 13, 14]), ring = hullRing(x, 0.35), p = ring[j], q = ring[(j + 1) % 16], f = rnd();
    const pos = [x, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
    const n = new THREE.Vector3(R(-0.4, 0.4), pos[1] + 26, pos[2]).normalize();
    weld(pos, [n.x, n.y, n.z]);
  }

  // scaffolds against the belt, in blocks
  for (const s of [-1, 1]) for (let x = XD - 8; x < XS + 36; x += 4) {
    if (h3(Math.floor(x / 20), s, 5) < 0.38) continue;
    const z = HW(x + 2) + 0.9, top = h3(Math.floor(x / 20), s, 9) < 0.5 ? 0 : -6;
    for (let y = -24; y < top - 0.1; y += 3) {
      if (s > 0) put('scaf', [x, y, z]); else put('scaf', [x + 4, y, -z], [0, Math.PI, 0]);
      if (chance(0.06)) { put('crew', [x + 2, y + 0.1, s * (z + 0.7)], [0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0], 1, pick([ivory, [0.95, 0.42, 0.14]])); weld([x + 2, y + 1.1, s * (z - 0.5)], [R(-0.4, 0.4), R(-0.3, 0.3), s], true); }
      if (chance(0.05)) { put('wlamp', [x + 2, y + 3, s * (z + 0.9)], null, 1.0); }
    }
  }

  // ============================== the drydock ==============================
  const dk = [0.30, 0.33, 0.39], dk2 = [0.20, 0.22, 0.27], yel = [0.62, 0.47, 0.08];
  const { x0: DX0, x1: DX1, z: DZ, y0: DY0, y1: DY1, w: DW } = DOCK;
  for (const [y, z] of [[DY1, -DZ], [DY1, DZ], [DY0, -DZ], [DY0, DZ], [10, -DZ], [10, DZ]]) truss([DX0, y, z], [DX1, y, z], DW, dk);
  const portals = []; for (let x = DX0; x <= DX1 + 1; x += 140) portals.push(x);
  for (const x of portals) {
    truss([x, DY0 + DW / 2, -DZ], [x, DY1 - DW / 2, -DZ], DW, dk2); truss([x, DY0 + DW / 2, DZ], [x, DY1 - DW / 2, DZ], DW, dk2);
    truss([x, DY1, -DZ + DW / 2], [x, DY1, DZ - DW / 2], DW, dk2); truss([x, DY0, -DZ + DW / 2], [x, DY0, DZ - DW / 2], DW, dk2);
    // corner nodes
    for (const y of [DY0, DY1, 10]) for (const z of [-DZ, DZ]) put('boxU', [x, y - 9, z], null, [18, 18, 18], y === 10 ? yel : dk2);
    for (const z of [-DZ, DZ]) beacons.push({ p: [x, DY1 + 10, z], color: G.red, period: 2.4, phase: (x - DX0) / 1120, size: 1.3 }, { p: [x, DY0 - 10, z], color: z > 0 ? G.green : G.red, period: 0, phase: 0, size: 1.0 });
    // flood banks on the portal, aimed at the hull
    for (const [y, z] of [[DY1 - 9, -110], [DY1 - 9, -36], [DY1 - 9, 36], [DY1 - 9, 110], [70, -DZ + 9], [70, DZ - 9], [-70, -DZ + 9], [-70, DZ - 9], [DY0 + 9, -60], [DY0 + 9, 60]]) {
      if (Math.abs(x) > 500 && chance(0.5)) continue;
      const aim = new THREE.Vector3(x + R(-30, 30), -20, z * 0.15), p = new THREE.Vector3(x + (chance(0.5) ? 8 : -8), y, z), d = aim.sub(p).normalize();
      _q.setFromUnitVectors(_x, d); inst.putM('flood', _m.compose(p, _q, _s.set(3, 3, 3)).clone());
      floods.push({ p: [p.x, p.y, p.z], d: [d.x, d.y, d.z] });
    }
    // service arms from the mid rail to the hull, with a clamp pad
    if (x > -440 && x < 340) for (const s of [-1, 1]) {
      const zh = HW(Math.max(-400, Math.min(330, x))) + 2.5, yh = x > XS ? -18 : -10;
      truss([x, 10, s * (DZ - DW / 2)], [x, 10, s * (zh + 26)], 9, dk);
      span('beam', [x, 10, s * (zh + 27)], [x, yh, s * (zh + 3)], 3.2, 3.2, yel); span('beam', [x, 10, s * (zh + 27)], [x, yh - 18, s * (zh + 3)], 2.2, 2.2, yel);
      put('boxU', [x, yh - 5, s * (zh + 1.6)], null, [12, 10, 3.2], dk2); put('boxU', [x, yh - 24, s * (zh + 1.6)], null, [8, 8, 3.2], dk2);
      put('win', [x, 15.2, s * (zh + 40)], null, [6, 0.4, 0.4], G.amber);
      // a walkway cabin on the arm
      put('boxU', [x, 14.5, s * (zh + 60)], null, [10, 6, 16], light); for (const dx of [-5.1, 5.1]) for (let k = -2; k <= 2; k++) put('win', [x + dx, 18.2, s * (zh + 60) + k * 2.8], null, [0.15, 1.3, 1.9], mul(chance(0.6) ? G.warm : G.cyan, 0.8));
    }
  }
  // gantry bridges with trolleys and hanging loads
  const loads = [];
  for (const [x, zt, drop, kind] of [[-78, -30, 96, 'plate'], [104, 44, 118, 'rib'], [236, -10, 128, 'plate'], [318, 30, 150, 'rib'], [-300, 60, 60, 'crate']]) {
    truss([x, DY1 - 24, -DZ + DW / 2], [x, DY1 - 24, DZ - DW / 2], 10, yel);
    for (const s of [-1, 1]) put('boxU', [x, DY1 - 32, s * (DZ - 4)], null, [16, 18, 10], yel);
    put('boxU', [x, DY1 - 36, zt], null, [14, 7, 12], yel); put('boxU', [x + 7.1, DY1 - 34, zt], null, [0.3, 3, 8], dark); put('win', [x + 7.3, DY1 - 32.5, zt], null, [0.1, 1.6, 6.6], mul(G.warm, 0.9));
    const yb = DY1 - 36 - drop;
    for (const [dx, dz] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) span('pipeS', [x + dx, DY1 - 36, zt + dz], [x + dx * 0.9, yb + 1, zt + dz * 0.9], 0.07, 0.07, steelDark);
    put('boxU', [x, yb + 0.6, zt], null, [12, 0.8, 10], yel);
    if (kind === 'plate') { put('boxU', [x, yb - 0.2, zt], [0, 0.1, 0], [22, 0.5, 15], ivory); put('boxU', [x, yb - 0.5, zt], [0, 0.1, 0], [20.6, 0.3, 13.6], bare); }
    else if (kind === 'rib') { for (const dx of [-3, 3]) { const r = hullRing(280, -0.3); for (let j = 1; j < 5; j++) span('beam', [x + dx, yb - 2 + (r[j][1] + 6) * 0.6, zt - 14 + (r[j][2] - 40) * 0.6], [x + dx, yb - 2 + (r[j + 1][1] + 6) * 0.6, zt - 14 + (r[j + 1][2] - 40) * 0.6], 1.2, 2.4, zinc); } }
    else for (let k = 0; k < 4; k++) put('crate', [x + (k % 2 ? 2 : -2), yb - 2.2, zt + (k < 2 ? -2 : 2)], null, 1.9, pick([ivory, amber, teal]));
    loads.push([x, yb, zt]);
    beacons.push({ p: [x, yb + 1.6, zt + 6], color: G.amber, period: 0.9, phase: rnd(), size: 0.6 });
  }
  // stockpile platforms on the mid rails: plate stacks, crates, cranes, cabins
  for (const [x, s] of [[-420, -1], [-210, 1], [-70, -1], [70, 1], [210, -1], [350, 1], [490, -1], [-490, 1]]) {
    const z = s * (DZ - 30), y = 2;
    put('boxU', [x, y - 2, z], null, [84, 2, 46], dk); put('boxU', [x, y - 3.2, z], null, [80, 1.2, 42], dk2);
    for (let k = 0; k < 4; k++) { const px = x - 30 + k * 13, n = 3 + Math.floor(R(0, 7)); for (let i = 0; i < n; i++) put('boxU', [px + R(-0.3, 0.3), y + i * 0.62, z - s * 8 + R(-0.3, 0.3)], null, [11, 0.42, 16], i % 3 ? ivory : [0.72, 0.74, 0.78]); }
    for (let k = 0; k < 9; k++) put('crate', [x + R(8, 38), y, z + R(-16, 16)], [0, R(0, 3), 0], R(1.5, 3), pick([ivory, amber, teal, orange, slate]));
    put('crane', [x + 24, y, z - s * 14], [0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0], 1.6);
    for (let k = 0; k < 3; k++) put('tank', [x - 6 + k * 7, y, z + s * 14], [0, Math.PI / 2, 0], 1.6, pick([ivory, light, amber]));
    put('boxU', [x - 34, y, z + s * 12], null, [12, 7, 14], light); for (let k = -2; k <= 2; k++) put('win', [x - 34 + k * 2.2, y + 4.4, z + s * 12 - s * 7.05], null, [1.5, 1.4, 0.15], mul(chance(0.7) ? G.warm : G.cyan, 0.8));
    for (const dx of [-40, -14, 14, 40]) { put('lamp', [x + dx, y, z + s * 20], [0, s > 0 ? 0 : Math.PI, 0], 1.6); }
    for (let k = 0; k < 6; k++) put('crew', [x + R(-38, 38), y, z + R(-18, 18)], [0, R(0, 6.28), 0], 1, pick([ivory, [0.95, 0.42, 0.14], [0.95, 0.7, 0.15]]));
    for (let xx = x - 40; xx < x + 40; xx += 4) put('rail', [xx, y, z - s * 22.6]);
    if (chance(0.7)) weld([x + R(-30, 30), y + 1, z + R(-10, 10)], [R(-0.5, 0.5), 1, R(-0.5, 0.5)]);
  }
  // welds on the dock frame itself
  for (let k = 0; k < 40; k++) { const x = pick(portals) + R(-3, 3), onTop = chance(0.5); weld(onTop ? [x, DY1 - 7, R(-DZ, DZ)] : [x, R(DY0, DY1), pick([-1, 1]) * (DZ - 7)], onTop ? [R(-0.3, 0.3), -1, R(-0.3, 0.3)] : [R(-0.3, 0.3), R(-0.3, 0.3), 0]); }
  for (const w of welds) if (w.n[2] === 0 && Math.abs(w.p[2]) > 150) w.n[2] = -Math.sign(w.p[2]);

  return { welds, floods, lamps, beacons, loads };
}
