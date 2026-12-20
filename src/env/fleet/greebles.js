// Greeble prototypes for the carrier deck. Each is a small coloured Bag with
// 'paint' (textured painted metal), 'steel' (bare metal) and 'glow' (HDR) slots,
// base at y = 0, front towards +x, sizes in metres.
import * as THREE from 'three';
import { box, cyl, put } from '../../core/geo.js';
import { Bag, PAL, solid, M4 } from './kit.js';

const sph = (r, o = {}, ws = 14, hs = 9) => put(new THREE.SphereGeometry(r, ws, hs), o);
const torus = (R, r, o = {}, seg = 20, tub = 6, arc = Math.PI * 2) => put(new THREE.TorusGeometry(R, r, tub, seg, arc), o);
const flat = (R, r, o = {}, seg = 20) => { const g = new THREE.TorusGeometry(R, r, 6, seg); g.rotateX(Math.PI / 2); return put(g, o); }; // ring lying in the xz plane
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
export function rod(a, b, r = 0.05, seg = 6, r2 = r) {
  _a.set(...a); _b.set(...b); const d = _b.clone().sub(_a), len = d.length();
  const g = new THREE.CylinderGeometry(r2, r, len, seg, 1, false);
  _q.setFromUnitVectors(_up, d.normalize()); g.applyQuaternion(_q); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}
const G = { warm: [16, 10.5, 5.0], white: [14, 15, 17], cyan: [2.5, 13, 16], amber: [18, 9, 1.2], red: [16, 1.0, 0.5], green: [1.2, 14, 3.5], blue: [3, 7, 22] };
export const GLOW = G;
const { ivory, bone, light, slate, graphite, dark, teal, orange, amber, navy, red, steel, steelDark, brass, copper, gun, white } = PAL;

export function defineProtos(inst) {
  const def = (name, fn, opt = {}) => { const b = new Bag(); fn(b); inst.define(name, b); Object.assign(inst.protos[name], opt); };

  // ---- generic unit pieces (scaled per instance) ----
  def('boxU', b => b.add(box(1, 1, 1, { p: [0, 0.5, 0] }), white));
  def('boxS', b => b.add(box(1, 1, 1, { p: [0, 0.5, 0] }), white, 'steel'));
  def('win', b => b.add(box(1, 1, 1), white, 'glow'), { noCast: true });
  def('pipeS', b => b.add(cyl(1, 1, 1, { p: [0.5, 0, 0] }, 10, 'x', true), white, 'steel'));
  def('pipeP', b => b.add(cyl(1, 1, 1, { p: [0.5, 0, 0] }, 10, 'x', true), white, 'paint'));
  def('flange', b => { b.add(cyl(1.5, 1.5, 0.36, {}, 12, 'x'), steel, 'steel'); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832; b.add(cyl(0.13, 0.13, 0.5, { p: [0, Math.cos(a) * 1.27, Math.sin(a) * 1.27] }, 5, 'x'), steelDark, 'steel'); } });
  const elbow = slot => b => { const g = new THREE.TorusGeometry(2, 1, 8, 8, Math.PI / 2); g.translate(0, -2, 0); b.add(g, white, slot); };
  def('elbowS', elbow('steel')); def('elbowP', elbow('paint'));
  def('jointS', b => b.add(sph(1.28, {}, 10, 7), white, 'steel'));
  def('jointP', b => b.add(sph(1.28, {}, 10, 7), white, 'paint'));
  def('saddle', b => { b.add(box(0.5, 1, 0.7, { p: [0, 0.5, 0] }), graphite); b.add(box(0.7, 0.12, 1.1, { p: [0, 0.06, 0] }), graphite); b.add(box(0.36, 0.14, 1.0, { p: [0, 1.0, 0] }), steelDark, 'steel'); });
  def('valve', b => {
    b.add(sph(0.52, {}, 10, 7), steelDark, 'steel'); b.add(cyl(0.2, 0.2, 0.7, { p: [0, 0.6, 0] }, 8, 'y'), steelDark, 'steel');
    b.add(flat(0.5, 0.06, { p: [0, 0.95, 0] }, 14), white); for (let k = 0; k < 3; k++) b.add(box(1.0, 0.05, 0.07, { p: [0, 0.95, 0], r: [0, k * 1.047, 0] }), white);
  });
  def('tray', b => {
    b.add(box(1, 0.06, 0.6, { p: [0.5, 0.03, 0] }), graphite); b.add(box(1, 0.16, 0.04, { p: [0.5, 0.08, 0.3] }), graphite); b.add(box(1, 0.16, 0.04, { p: [0.5, 0.08, -0.3] }), graphite);
    b.add(cyl(0.055, 0.055, 1, { p: [0.5, 0.12, -0.16] }, 5, 'x', true), orange); b.add(cyl(0.07, 0.07, 1, { p: [0.5, 0.13, 0.0] }, 5, 'x', true), dark); b.add(cyl(0.045, 0.045, 1, { p: [0.5, 0.11, 0.14] }, 5, 'x', true), teal); b.add(cyl(0.04, 0.04, 1, { p: [0.5, 0.1, 0.22] }, 5, 'x', true), bone);
  }, { noCast: true });

  // ---- heavy twin turret ----
  def('turret', b => {
    b.add(cyl(4.4, 4.4, 0.9, { p: [0, 0.45, 0] }, 12, 'y'), slate); b.add(cyl(4.46, 4.46, 0.2, { p: [0, 0.72, 0] }, 12, 'y'), orange);
    const fp = [[-3.6, -2.7], [2.2, -2.7], [3.9, -1.5], [3.9, 1.5], [2.2, 2.7], [-3.6, 2.7]];
    b.add(solid(fp.map(([x, z]) => [x, 0.9, z]), fp.map(([x, z]) => [x * 0.8 - 0.35, 3.6, z * 0.72])), ivory);
    b.add(box(1.3, 1.7, 4.4, { p: [3.5, 2.05, 0] }), gun);
    for (const z of [-1.05, 1.05]) {
      const e = 0.11, c = Math.cos(e), s = Math.sin(e), P = l => [3.6 + l * c, 2.15 + l * s, z];
      b.add(rod(P(0), P(9.2), 0.36, 10, 0.3), gun, 'steel'); b.add(rod(P(0.3), P(2.6), 0.56, 10), slate);
      b.add(rod(P(8.6), P(9.6), 0.46, 10), gun, 'steel'); b.add(rod(P(4.6), P(5.0), 0.44, 10), steelDark, 'steel');
    }
    b.add(box(0.9, 0.8, 6.6, { p: [-0.4, 3.15, 0] }), slate); for (const z of [-3.35, 3.35]) b.add(cyl(0.3, 0.3, 0.12, { p: [0.08, 3.15, z] }, 8, 'x'), [0.2, 0.9, 1.4], 'glow');
    b.add(box(1.8, 1.7, 3.8, { p: [-4.1, 1.85, 0] }), slate); b.add(box(1.9, 0.14, 4.0, { p: [-4.1, 2.75, 0] }), graphite);
    b.add(cyl(0.62, 0.62, 0.16, { p: [-1.7, 3.66, -0.9] }, 10, 'y'), light); b.add(flat(0.36, 0.04, { p: [-1.7, 3.8, -0.9] }, 10), steel, 'steel');
    b.add(box(1.0, 0.9, 1.0, { p: [-1.5, 4.05, 1.0] }), light); b.add(cyl(0.3, 0.3, 0.3, { p: [-0.9, 4.1, 1.0] }, 8, 'x'), dark, 'steel');
    b.add(rod([-2.9, 3.5, 1.9], [-3.2, 7.4, 1.9], 0.04, 4, 0.02), steel, 'steel'); b.add(rod([-2.9, 3.5, -1.9], [-3.1, 6.2, -1.9], 0.04, 4, 0.02), steel, 'steel');
    b.add(sph(0.13, { p: [-1.5, 4.62, 1.0] }, 6, 4), G.red, 'glow');
    for (let k = 0; k < 5; k++) b.add(box(0.05, 0.05, 0.5, { p: [-2.4 + k * 0.01, 1.3 + k * 0.42, 2.62 - k * 0.11] }), steel, 'steel');
  });
  // ---- point-defence mount ----
  def('pd', b => {
    b.add(cyl(1.25, 1.05, 1.0, { p: [0, 0.5, 0] }, 10, 'y'), slate); b.add(cyl(1.3, 1.3, 0.14, { p: [0, 0.07, 0] }, 10, 'y'), amber);
    b.add(box(1.7, 1.9, 1.5, { p: [0, 1.95, 0] }), ivory); b.add(cyl(0.8, 0.8, 2.3, { p: [0.1, 2.0, 0] }, 10, 'z'), light);
    b.add(cyl(0.24, 0.3, 1.2, { p: [1.3, 2.1, 0] }, 8, 'x'), gun, 'steel');
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832; b.add(cyl(0.05, 0.05, 2.5, { p: [2.4, 2.1 + Math.cos(a) * 0.15, Math.sin(a) * 0.15] }, 5, 'x'), gun, 'steel'); }
    b.add(cyl(0.2, 0.2, 0.1, { p: [3.6, 2.1, 0] }, 8, 'x'), gun, 'steel');
    b.add(cyl(0.45, 0.6, 0.5, { p: [-0.15, 3.1, 0] }, 8, 'y'), light); b.add(sph(0.72, { p: [-0.15, 3.75, 0] }, 12, 8), ivory);
    b.add(box(0.9, 0.9, 0.7, { p: [-0.3, 1.6, 1.15] }), graphite);
  });
  // ---- radar dome ----
  def('dome', b => {
    b.add(cyl(2.4, 2.4, 0.5, { p: [0, 0.25, 0] }, 8, 'y'), slate); b.add(cyl(1.7, 1.3, 1.7, { p: [0, 1.35, 0] }, 8, 'y'), light);
    b.add(cyl(2.7, 2.7, 0.16, { p: [0, 2.25, 0] }, 12, 'y'), graphite);
    const ico = new THREE.IcosahedronGeometry(3.0, 1); ico.computeVertexNormals(); b.add(put(ico, { p: [0, 4.75, 0] }), ivory);
    b.add(cyl(3.03, 3.03, 0.3, { p: [0, 4.0, 0] }, 20, 'y', true), teal);
    b.add(flat(2.62, 0.04, { p: [0, 3.3, 0] }, 16), amber); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; b.add(rod([Math.cos(a) * 2.62, 2.3, Math.sin(a) * 2.62], [Math.cos(a) * 2.62, 3.3, Math.sin(a) * 2.62], 0.03, 4), light); }
    b.add(sph(0.12, { p: [0, 7.8, 0] }, 6, 4), G.red, 'glow');
  });
  def('domeS', b => { // small sat-com dome
    b.add(cyl(0.7, 0.9, 0.9, { p: [0, 0.45, 0] }, 8, 'y'), light); b.add(sph(1.1, { p: [0, 1.7, 0] }, 12, 8), ivory); b.add(cyl(1.12, 1.12, 0.14, { p: [0, 1.25, 0] }, 12, 'y', true), orange);
  });
  // ---- dish antenna ----
  def('dish', b => {
    b.add(cyl(1.0, 0.7, 1.6, { p: [0, 0.8, 0] }, 8, 'y'), slate); b.add(box(0.5, 1.6, 2.6, { p: [0, 2.3, 0] }), light);
    const pts = []; for (let i = 0; i <= 8; i++) { const r = 2.7 * i / 8; pts.push(new THREE.Vector2(r, r * r * 0.11)); } for (let i = 8; i >= 0; i--) { const r = 2.7 * i / 8; pts.push(new THREE.Vector2(r, r * r * 0.11 - 0.1)); }
    const d = new Bag();
    d.add(new THREE.LatheGeometry(pts, 20), ivory);
    for (let k = 0; k < 3; k++) { const a = k / 3 * 6.2832 + 0.5; d.add(rod([2.2 * Math.cos(a), 0.53, 2.2 * Math.sin(a)], [0, 2.3, 0], 0.04, 4), steel, 'steel'); }
    d.add(put(new THREE.ConeGeometry(0.25, 0.5, 8), { p: [0, 2.3, 0], r: [Math.PI, 0, 0] }), orange);
    b.addBag(d, M4([0.5, 3.0, 0], [0, 0, -1.0]));
  });
  // ---- lattice mast ----
  def('mast', b => {
    const H = 22, leg = (y) => 1.5 - 1.0 * y / H, cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (const [sx, sz] of cs) b.add(rod([sx * leg(0), 0, sz * leg(0)], [sx * leg(H), H, sz * leg(H)], 0.11, 5, 0.07), light);
    for (let k = 0; k < 6; k++) { const y0 = k * H / 6, y1 = (k + 1) * H / 6; for (let c = 0; c < 4; c++) { const a = cs[c], d = cs[(c + 1) % 4]; b.add(rod([a[0] * leg(y0), y0, a[1] * leg(y0)], [d[0] * leg(y1), y1, d[1] * leg(y1)], 0.05, 4), light); b.add(rod([a[0] * leg(y1), y1, a[1] * leg(y1)], [d[0] * leg(y1), y1, d[1] * leg(y1)], 0.045, 4), light); } }
    b.add(box(3.4, 0.14, 3.4, { p: [0, 0.07, 0] }), slate);
    for (const y of [9, 16]) { b.add(box(3.2, 0.12, 3.2, { p: [0, y, 0] }), graphite); b.add(flat(1.9, 0.035, { p: [0, y + 1.0, 0] }, 4), amber); }
    b.add(box(0.25, 0.25, 8.4, { p: [0, 18.2, 0] }), light); b.add(box(5.6, 0.2, 0.2, { p: [0, 14.2, 0] }), light);
    for (const z of [-4, -2.2, 2.2, 4]) b.add(rod([0, 18.2, z], [0, 20.6 + Math.abs(z) * 0.2, z], 0.035, 4, 0.015), steel, 'steel');
    b.add(sph(0.6, { p: [2.6, 14.9, 0] }, 8, 6), ivory); b.add(box(0.9, 1.5, 0.3, { p: [-2.6, 15.1, 0] }), graphite);
    b.add(cyl(0.5, 0.5, 1.4, { p: [0, H + 0.7, 0] }, 8, 'y'), ivory); b.add(rod([0, H + 1.4, 0], [0, H + 6, 0], 0.05, 4, 0.02), steel, 'steel');
    b.add(sph(0.16, { p: [0, H + 6.05, 0] }, 6, 4), G.red, 'glow');
    for (const z of [-4.2, 4.2]) b.add(sph(0.11, { p: [0, 18.45, z] }, 6, 4), G.white, 'glow');
    b.add(box(1.6, 0.5, 0.2, { p: [0.75, 11.5, 0] }), orange);
  });
  def('whip', b => { b.add(cyl(0.16, 0.22, 0.5, { p: [0, 0.25, 0] }, 6, 'y'), slate); b.add(rod([0, 0.5, 0], [0.15, 7, 0], 0.045, 4, 0.012), steel, 'steel'); });
  // ---- hatch with hand-wheel ----
  def('hatch', b => {
    b.add(box(2.4, 0.3, 2.4, { p: [0, 0.15, 0] }), slate); b.add(box(2.0, 0.16, 2.0, { p: [0, 0.38, 0] }), ivory);
    for (const [x, z, w, d] of [[0, 1.0, 2.0, 0.14], [0, -1.0, 2.0, 0.14], [1.0, 0, 0.14, 2.0], [-1.0, 0, 0.14, 2.0]]) b.add(box(w, 0.17, d, { p: [x, 0.385, z] }), amber);
    for (const z of [-0.6, 0.6]) b.add(cyl(0.09, 0.09, 0.5, { p: [-1.08, 0.42, z] }, 6, 'z'), steelDark, 'steel');
    b.add(flat(0.34, 0.04, { p: [0.1, 0.62, 0] }, 12), steel, 'steel'); b.add(cyl(0.07, 0.07, 0.22, { p: [0.1, 0.54, 0] }, 6, 'y'), steel, 'steel');
    for (let k = 0; k < 3; k++) b.add(box(0.68, 0.035, 0.05, { p: [0.1, 0.62, 0], r: [0, k * 1.047, 0] }), steel, 'steel');
  }, { noCast: false });
  // ---- louvred vent ----
  def('vent', b => {
    b.add(solid([[-1.1, 0, -0.7], [1.1, 0, -0.7], [1.1, 0, 0.7], [-1.1, 0, 0.7]], [[-1.1, 1.5, -0.7], [1.1, 1.1, -0.7], [1.1, 1.1, 0.7], [-1.1, 1.5, 0.7]]), light);
    b.add(box(0.06, 0.8, 1.2, { p: [1.11, 0.55, 0] }), dark);
    for (let k = 0; k < 6; k++) b.add(box(0.16, 0.03, 1.24, { p: [1.16, 0.22 + k * 0.14, 0], r: [0, 0, -0.5] }), steel, 'steel');
    b.add(box(2.3, 0.08, 1.5, { p: [0, 0.04, 0] }), graphite);
  });
  // ---- fan / chiller unit ----
  def('fan', b => {
    b.add(box(3, 1.1, 3, { p: [0, 0.55, 0] }), light); b.add(box(3.1, 0.12, 3.1, { p: [0, 0.06, 0] }), graphite);
    b.add(cyl(1.25, 1.25, 0.5, { p: [0, 1.35, 0] }, 16, 'y', true), steel, 'steel'); b.add(cyl(1.2, 1.2, 0.05, { p: [0, 1.14, 0] }, 16, 'y'), dark);
    b.add(cyl(0.3, 0.3, 0.4, { p: [0, 1.3, 0] }, 8, 'y'), steelDark, 'steel');
    for (let k = 0; k < 7; k++) b.add(box(1.1, 0.03, 0.34, { p: [Math.cos(k * 0.898) * 0.68, 1.34, -Math.sin(k * 0.898) * 0.68], r: [0.4, k * 0.898, 0] }), steelDark, 'steel');
    for (const r of [0.5, 0.9]) b.add(flat(r, 0.025, { p: [0, 1.6, 0] }, 14), steel, 'steel');
    for (let k = 0; k < 4; k++) b.add(box(2.5, 0.03, 0.04, { p: [0, 1.6, 0], r: [0, k * 0.785, 0] }), steel, 'steel');
    for (let k = 0; k < 9; k++) b.add(box(0.05, 0.7, 0.24, { p: [-1.52, 0.6, -1.2 + k * 0.3] }), graphite);
    b.add(box(0.7, 0.5, 0.08, { p: [0.8, 0.6, 1.52] }), orange);
  });
  // ---- radiator fins ----
  def('fins', b => { b.add(box(3.2, 0.3, 1.3, { p: [0, 0.15, 0] }), graphite); for (let k = 0; k < 14; k++) b.add(box(0.07, 1.5, 1.2, { p: [-1.5 + k * 0.23, 1.05, 0] }), k % 5 === 0 ? copper : steel, 'steel'); b.add(cyl(0.12, 0.12, 3.3, { p: [0, 1.0, 0.68] }, 6, 'x'), copper, 'steel'); });
  // ---- pressure tank on cradles ----
  def('tank', b => {
    b.add(cyl(1.3, 1.3, 5.6, { p: [0, 1.75, 0] }, 16, 'x', true), white);
    for (const s of [-1, 1]) b.add(sph(1.3, { p: [s * 2.8, 1.75, 0], s: [0.55, 1, 1] }, 16, 8), white);
    b.add(cyl(1.315, 1.315, 0.9, { p: [0.6, 1.75, 0] }, 16, 'x', true), [0.85, 0.2, 0.06]);
    for (const x of [-1.9, 1.9]) { b.add(box(0.5, 1.2, 2.3, { p: [x, 0.6, 0] }), graphite); b.add(cyl(1.34, 1.34, 0.16, { p: [x, 1.75, 0] }, 16, 'x', true), steelDark, 'steel'); }
    b.add(cyl(0.3, 0.3, 0.5, { p: [-0.9, 3.2, 0] }, 8, 'y'), steel, 'steel'); b.add(flat(0.3, 0.035, { p: [-0.9, 3.55, 0] }, 10), red);
    b.add(rod([-0.9, 3.3, 0], [-0.9, 3.3, 1.5], 0.09, 6), steel, 'steel'); b.add(rod([-0.9, 3.3, 1.5], [-0.9, 0, 1.5], 0.09, 6), steel, 'steel');
    b.add(box(0.9, 0.5, 0.04, { p: [1.6, 1.9, 1.3] }), dark);
  });
  def('tankV', b => { // vertical bottle
    b.add(cyl(0.9, 0.9, 3.2, { p: [0, 1.9, 0] }, 12, 'y', true), white); b.add(sph(0.9, { p: [0, 3.5, 0], s: [1, 0.6, 1] }, 12, 6), white); b.add(cyl(1.0, 1.0, 0.3, { p: [0, 0.15, 0] }, 12, 'y'), graphite);
    b.add(cyl(0.915, 0.915, 0.35, { p: [0, 2.6, 0] }, 12, 'y', true), steelDark, 'steel'); b.add(cyl(0.12, 0.12, 0.5, { p: [0, 4.2, 0] }, 6, 'y'), steel, 'steel');
  });
  // ---- cargo container ----
  def('crate', b => {
    b.add(box(6, 2.5, 2.4, { p: [0, 1.3, 0] }), white);
    for (let k = 0; k < 14; k++) for (const z of [-1.22, 1.22]) b.add(box(0.14, 2.2, 0.07, { p: [-2.7 + k * 0.415, 1.3, z] }), white);
    for (const [x, z] of [[-2.95, -1.15], [-2.95, 1.15], [2.95, -1.15], [2.95, 1.15]]) b.add(box(0.2, 2.6, 0.2, { p: [x, 1.3, z] }), graphite);
    for (const z of [-0.55, 0.55]) b.add(rod([3.03, 0.2, z], [3.03, 2.4, z], 0.035, 4), steel, 'steel');
    b.add(box(6.1, 0.12, 2.5, { p: [0, 0.06, 0] }), graphite);
  });
  // ---- railing, 4 m ----
  def('rail', b => {
    for (const x of [0, 2]) b.add(rod([x, 0, 0], [x, 1.1, 0], 0.035, 5), light);
    b.add(rod([0, 1.1, 0], [4, 1.1, 0], 0.045, 5), amber); b.add(rod([0, 0.6, 0], [4, 0.6, 0], 0.03, 4), light); b.add(box(4, 0.14, 0.025, { p: [2, 0.07, 0] }), slate);
  }, { noCast: false });
  // ---- lamp post ----
  def('lamp', b => {
    b.add(cyl(0.16, 0.2, 0.4, { p: [0, 0.2, 0] }, 6, 'y'), graphite); b.add(rod([0, 0.4, 0], [0, 5.2, 0], 0.075, 6, 0.055), light); b.add(rod([0, 5.2, 0], [0, 5.5, -1.3], 0.05, 5), light);
    b.add(box(0.5, 0.16, 0.95, { p: [0, 5.52, -1.3] }), graphite); b.add(box(0.4, 0.05, 0.8, { p: [0, 5.42, -1.3] }), G.warm, 'glow');
  });
  def('puck', b => { b.add(cyl(0.26, 0.3, 0.07, { p: [0, 0.035, 0] }, 10, 'y'), steelDark, 'steel'); }, { noCast: true });
  def('lens', b => { b.add(cyl(0.15, 0.17, 0.09, { p: [0, 0.045, 0] }, 8, 'y'), white, 'glow'); }, { noCast: true });
  def('bulb', b => { b.add(sph(1, {}, 8, 6), white, 'glow'); }, { noCast: true });
  // ---- ladder, 3 m ----
  def('ladder', b => { for (const z of [-0.25, 0.25]) b.add(rod([0, 0, z], [0, 3, z], 0.03, 4), steel, 'steel'); for (let k = 0; k < 9; k++) b.add(rod([0, 0.2 + k * 0.33, -0.25], [0, 0.2 + k * 0.33, 0.25], 0.02, 4), steel, 'steel'); }, { noCast: true });
  // ---- suited crew figure ----
  def('crew', b => {
    for (const z of [-0.12, 0.12]) { b.add(rod([0, 0.1, z], [0, 0.92, z], 0.085, 8, 0.11), white); b.add(box(0.3, 0.12, 0.15, { p: [0.04, 0.06, z] }), graphite); }
    b.add(cyl(0.2, 0.25, 0.6, { p: [0, 1.22, 0] }, 10, 'y'), white); b.add(sph(0.25, { p: [0, 1.5, 0], s: [0.85, 0.5, 1.1] }, 10, 6), white); b.add(sph(0.2, { p: [0, 0.93, 0], s: [0.9, 0.6, 1.1] }, 10, 6), white);
    b.add(box(0.24, 0.62, 0.4, { p: [-0.27, 1.3, 0] }), light); b.add(box(0.26, 0.14, 0.42, { p: [-0.27, 1.5, 0] }), graphite);
    for (const z of [-0.3, 0.3]) { b.add(rod([0, 1.5, z], [0.06, 1.15, z * 1.12], 0.07, 8), white); b.add(rod([0.06, 1.15, z * 1.12], [0.16, 0.88, z * 1.05], 0.06, 8), white); b.add(sph(0.075, { p: [0.17, 0.85, z * 1.05] }, 6, 4), graphite); }
    b.add(sph(0.2, { p: [0.02, 1.78, 0] }, 12, 9), [0.9, 0.9, 0.88]); b.add(sph(0.165, { p: [0.075, 1.785, 0], s: [0.85, 0.8, 0.95] }, 10, 7), [0.5, 0.36, 0.14], 'steel');
    b.add(cyl(0.252, 0.252, 0.09, { p: [0, 1.02, 0] }, 10, 'y'), graphite); b.add(cyl(0.2, 0.2, 0.06, { p: [0.02, 1.6, 0] }, 10, 'y'), graphite);
  });
  // ---- deck tractor ----
  def('tug', b => {
    b.add(solid([[-2, 0.35, -0.95], [2, 0.35, -0.95], [2, 0.35, 0.95], [-2, 0.35, 0.95]], [[-1.9, 1.1, -0.9], [1.5, 0.95, -0.9], [1.5, 0.95, 0.9], [-1.9, 1.1, 0.9]]), white);
    for (const x of [-1.3, 1.3]) for (const z of [-0.95, 0.95]) b.add(cyl(0.42, 0.42, 0.34, { p: [x, 0.42, z] }, 10, 'z'), dark);
    b.add(box(0.7, 0.5, 1.2, { p: [-0.6, 1.3, 0] }), graphite); b.add(rod([-1.7, 1.1, -0.7], [-1.7, 1.9, -0.7], 0.03, 4), steel, 'steel'); b.add(box(0.14, 0.12, 0.3, { p: [-1.7, 1.95, -0.7] }), G.amber, 'glow');
    b.add(rod([2, 0.5, 0], [3.4, 0.4, 0], 0.05, 5), steel, 'steel'); b.add(box(0.06, 0.2, 0.5, { p: [2.02, 0.75, -0.55] }), G.white, 'glow'); b.add(box(0.06, 0.2, 0.5, { p: [2.02, 0.75, 0.55] }), G.white, 'glow');
  });
  // ---- parked utility shuttle (own design) ----
  def('shuttle', b => {
    const ring = (x, w, h, y) => [[x, y + h, -w * 0.55], [x, y + h, w * 0.55], [x, y + h * 0.35, w], [x, y - h * 0.5, w], [x, y - h, w * 0.6], [x, y - h, -w * 0.6], [x, y - h * 0.5, -w], [x, y + h * 0.35, -w]];
    const st = [[-5.2, 1.5, 1.0, 1.9], [-3, 2.0, 1.25, 1.95], [1.5, 1.9, 1.2, 1.9], [4.2, 1.2, 0.8, 1.7], [5.8, 0.35, 0.3, 1.45]].map(a => ring(...a));
    b.add(solid(st[0], st[1]), white); for (let i = 1; i < 4; i++) b.add(solid(st[i], st[i + 1]), white);
    b.add(solid([[2.2, 3.12, -0.9], [3.9, 2.52, -0.6], [3.9, 2.52, 0.6], [2.2, 3.12, 0.9]], [[2.2, 2.7, -1.3], [4.3, 2.2, -0.8], [4.3, 2.2, 0.8], [2.2, 2.7, 1.3]]), [0.02, 0.03, 0.05], 'steel');
    for (const s of [-1, 1]) {
      b.add(solid([[-4.6, 1.6, s * 1.6], [-0.5, 1.6, s * 1.9], [-0.5, 1.9, s * 1.9], [-4.6, 1.9, s * 1.6]], [[-4.9, 1.9, s * 4.6], [-3.1, 1.9, s * 4.6], [-3.1, 2.05, s * 4.6], [-4.9, 2.05, s * 4.6]]), white);
      b.add(solid([[-5.0, 2.8, s * 0.9], [-3.0, 2.8, s * 0.9], [-3.0, 2.8, s * 1.1], [-5.0, 2.8, s * 1.1]], [[-5.6, 5.0, s * 1.7], [-4.6, 5.0, s * 1.7], [-4.6, 5.0, s * 1.8], [-5.6, 5.0, s * 1.8]]), [0.85, 0.2, 0.06]);
      b.add(cyl(0.62, 0.5, 1.4, { p: [-5.7, 1.9, s * 0.85] }, 10, 'x', true), gun, 'steel'); b.add(cyl(0.45, 0.45, 0.1, { p: [-5.2, 1.9, s * 0.85] }, 10, 'x'), [0.3, 0.5, 0.9], 'glow');
      for (const x of [-3.2, 2.4]) { b.add(rod([x, 1.0, s * 1.1], [x, 0.14, s * 1.4], 0.07, 5), steel, 'steel'); b.add(box(1.5, 0.12, 0.3, { p: [x, 0.07, s * 1.4] }), graphite); }
      b.add(sph(0.08, { p: [-4.0, 2.08, s * 4.6] }, 5, 4), s > 0 ? G.green : G.red, 'glow');
    }
    b.add(box(3.4, 0.03, 4.02, { p: [-1.2, 2.56, 0] }), [0.85, 0.2, 0.06]);
  });
  // ---- jet blast deflector ----
  def('jbd', b => {
    const a = 0.9, c = Math.cos(a), s = Math.sin(a);
    b.add(put(box(4.6, 0.22, 7.6), { p: [-c * 2.3, s * 2.3 + 0.1, 0], r: [0, 0, -a] }), slate);
    for (const z of [-3.4, 3.4]) b.add(put(box(4.6, 0.24, 0.5), { p: [-c * 2.3, s * 2.3 + 0.11, z], r: [0, 0, -a] }), amber);
    for (const z of [-2.6, 0, 2.6]) b.add(rod([-1.0, 0.05, z], [-c * 3.4 - 0.2, s * 3.4, z], 0.09, 6), steel, 'steel');
    b.add(box(0.5, 0.12, 7.8, { p: [0.1, 0.06, 0] }), graphite);
  });
  // ---- missile cell door ----
  def('cell', b => {
    b.add(box(1.8, 0.24, 1.8, { p: [0, 0.12, 0] }), slate); b.add(box(1.5, 0.12, 1.5, { p: [0, 0.3, 0] }), white);
    b.add(cyl(0.07, 0.07, 1.4, { p: [-0.78, 0.33, 0] }, 5, 'z'), steelDark, 'steel'); b.add(box(0.3, 0.05, 0.3, { p: [0.4, 0.37, 0] }), graphite);
  }, { noCast: true });
  // ---- searchlight ----
  def('spot', b => {
    b.add(cyl(0.3, 0.4, 0.6, { p: [0, 0.3, 0] }, 8, 'y'), slate); for (const z of [-0.55, 0.55]) b.add(box(0.14, 1.0, 0.08, { p: [0, 1.0, z] }), light);
    b.add(put(cyl(0.48, 0.42, 0.9, {}, 10, 'x'), { p: [0, 1.3, 0], r: [0, 0, -0.3] }), graphite); b.add(put(cyl(0.4, 0.4, 0.06, { p: [0.47, 0, 0] }, 10, 'x'), { p: [0, 1.3, 0], r: [0, 0, -0.3] }), G.white, 'glow');
  });
  // ---- deck crane ----
  def('crane', b => {
    b.add(cyl(2.0, 2.3, 1.6, { p: [0, 0.8, 0] }, 10, 'y'), slate); b.add(cyl(2.36, 2.36, 0.22, { p: [0, 0.2, 0] }, 10, 'y'), amber);
    b.add(box(4.2, 2.6, 3.2, { p: [-0.6, 2.9, 0] }), ivory); b.add(box(1.5, 1.5, 1.4, { p: [1.6, 3.2, 1.2] }), light); b.add(box(0.06, 0.8, 1.1, { p: [2.36, 3.35, 1.2] }), [3, 5, 6], 'glow');
    b.add(box(2.4, 1.8, 3.0, { p: [-3.2, 2.6, 0] }), graphite);
    const L = 21, e = 0.42, c = Math.cos(e), s = Math.sin(e), P = (l, dy, dz) => [0.8 + l * c - dy * s, 4.0 + l * s + dy * c, dz];
    for (const [dy, dz] of [[0.5, 0.6], [0.5, -0.6], [-0.5, 0.6], [-0.5, -0.6]]) b.add(rod(P(0, dy, dz), P(L, dy * 0.4, dz * 0.4), 0.09, 5), amber);
    for (let k = 0; k < 9; k++) { const l0 = k * L / 9, l1 = (k + 1) * L / 9, f0 = 1 - 0.6 * k / 9, f1 = 1 - 0.6 * (k + 1) / 9, sg = k % 2 ? 1 : -1;
      b.add(rod(P(l0, 0.5 * f0, 0.6 * f0 * sg), P(l1, 0.5 * f1, -0.6 * f1 * sg), 0.045, 4), amber); b.add(rod(P(l0, -0.5 * f0, 0.6 * f0 * sg), P(l1, -0.5 * f1, -0.6 * f1 * sg), 0.045, 4), amber);
      b.add(rod(P(l0, 0.5 * f0 * sg, 0.6 * f0), P(l1, -0.5 * f1 * sg, 0.6 * f1), 0.045, 4), amber); b.add(rod(P(l0, 0.5 * f0 * sg, -0.6 * f0), P(l1, -0.5 * f1 * sg, -0.6 * f1), 0.045, 4), amber); }
    const tip = P(L, 0, 0); b.add(rod(tip, [tip[0], 3.2, 0], 0.03, 4), steelDark, 'steel'); b.add(box(0.5, 0.7, 0.4, { p: [tip[0], 2.9, 0] }), amber);
    b.add(rod([-1.5, 4.2, 0], [-1.0, 9.5, 0], 0.12, 5), light); b.add(rod([-1.0, 9.5, 0], P(L * 0.8, 0.3, 0), 0.03, 4), steelDark, 'steel'); b.add(rod([-1.0, 9.5, 0], [-4.2, 3.5, 0], 0.03, 4), steelDark, 'steel');
    b.add(sph(0.14, { p: [tip[0], tip[1] + 0.4, 0] }, 6, 4), G.red, 'glow');
  });
  // ---- truss segment, 4 m along x (for outriggers and gantries) ----
  def('truss', b => {
    for (const [y, z] of [[0, -0.5], [0, 0.5], [1, -0.5], [1, 0.5]]) b.add(rod([0, y, z], [4, y, z], 0.06, 4), light);
    for (const z of [-0.5, 0.5]) { b.add(rod([0, 0, z], [2, 1, z], 0.04, 4), light); b.add(rod([2, 1, z], [4, 0, z], 0.04, 4), light); }
    for (const y of [0, 1]) { b.add(rod([0, y, -0.5], [2, y, 0.5], 0.04, 4), light); b.add(rod([2, y, 0.5], [4, y, -0.5], 0.04, 4), light); }
  });
  // ---- bollard / tie-down cleat ----
  def('bollard', b => { b.add(cyl(0.2, 0.24, 0.55, { p: [0, 0.275, 0] }, 8, 'y'), amber); b.add(cyl(0.3, 0.3, 0.1, { p: [0, 0.6, 0] }, 8, 'y'), graphite); }, { noCast: true });
  // ---- window frame block: recessed bay with a lit pane (for walls facing -z by default, pane normal -z) ----
  def('bay', b => {
    b.add(box(3.0, 2.0, 0.3, { p: [0, 0, 0] }), graphite);
    for (const x of [-0.95, 0, 0.95]) b.add(box(0.8, 1.2, 0.34, { p: [x, 0.05, 0] }), white, 'glow');
    b.add(box(3.2, 0.14, 0.5, { p: [0, 1.05, 0] }), light); b.add(box(3.2, 0.14, 0.5, { p: [0, -1.05, 0] }), light);
    for (const x of [-1.55, -0.475, 0.475, 1.55]) b.add(box(0.12, 2.0, 0.44, { p: [x, 0, 0] }), light);
  }, { noCast: true });
  // ---- hangar rib frame: half portal, 1 unit wide (scaled) ----
  def('rib', b => { b.add(box(1, 1, 1, { p: [0, 0.5, 0] }), white); });
}
