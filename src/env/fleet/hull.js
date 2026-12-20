// Carrier HELIAD (CVS 27): the big static shapes. Bow +x, deck plane y = 0,
// starboard +z. 830 m from the engine bells to the prong tips.
import * as THREE from 'three';
import { curve } from '../../core/util.js';
import { box, cyl } from '../../core/geo.js';
import { Bag, PAL, mul, strips, cap, solid, block, geoFromParts } from './kit.js';

export const HW = curve([[-400, 58], [-340, 70], [-200, 78], [0, 76], [120, 68], [220, 54], [300, 40], [330, 34]]);   // hull half-beam
export const HD = curve([[-400, 40], [-300, 52], [-100, 60], [100, 56], [250, 42], [330, 30]]);                       // hull depth
export const deckHalf = x => HW(x) - 8;
export const DECK = { x0: -394, x1: 172, half: 33 };
export const GAL = { x0: -384, x1: 60, zin: 33, ztop: 35.5, h: 6 };
export const CIT = { x0: 60, x1: 200, mouthHalf: 20, mouthH: 16, h1: 26, back: 172 };
export const POD = { z: 116, y: -22, x0: -432, x1: -212, rz: 19, ry: 14 };
export const ISLAND = { x0: -178, x1: -138 };

export function hullRing(x, off = 0) {
  const W = HW(x) + off, D = HD(x) + off, wd = HW(x) - 8 + off * 0.5;
  const s = [[wd, -0.5 + off * 0.8], [W, -6], [W, -14], [W - 4, -15.2], [W - 4, -21.8], [W, -23], [W * 0.9, -(23 + (D - 23) * 0.45)], [W * 0.42, -D]];
  const ring = s.map(([z, y]) => [x, y, z]);
  for (let i = s.length - 1; i >= 0; i--) ring.push([x, s[i][1], -s[i][0]]);
  return ring;
}
// segment index helpers for hullRing (16 points; segment j joins j and j+1)
export const SEG = { chineS: 0, beltS: 1, grooveS: [2, 3, 4], lowS: 5, bilgeS: 6, keel: 7, bilgeP: 8, lowP: 9, grooveP: [10, 11, 12], beltP: 13, chineP: 14, top: 15 };

const podScale = curve([[-432, 0.74], [-408, 1], [-290, 1], [-245, 0.72], [-212, 0.2]]);
export function podRing(x, side, off = 0) {
  const s = podScale(x), n = 12, out = [];
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) / n * Math.PI * 2;
    out.push([x, POD.y + Math.sin(a) * (POD.ry * s + off), side * POD.z + Math.cos(a) * (POD.rz * s + off)]);
  }
  return out;
}

export function buildHull({ deckX1 = DECK.x1 } = {}) {
  const B = new Bag();
  const H = (g, c = PAL.white, slot = 'hull') => B.add(g, c, slot);
  const HW_ = (g, c = PAL.white) => B.add(g, c, 'wall');
  const ivory = PAL.white, slate = mul(PAL.white, 0.42), dark = [0.12, 0.13, 0.15], mid = [0.62, 0.66, 0.72];

  // ---- main hull
  const xs = []; for (let x = -400; x <= 330; x += 10) xs.push(x);
  const rings = xs.map(x => hullRing(x));
  const segCol = j => (j === 0 || j === 14) ? ivory : (j === 1 || j === 13) ? ivory : ((j >= 2 && j <= 4) || (j >= 10 && j <= 12)) ? dark : (j === 5 || j === 9) ? mid : (j === 6 || j === 8) ? slate : j === 7 ? dark : slate;
  for (let j = 0; j < 16; j++) H(strips(rings, { only: k => k === j }), segCol(j));
  H(cap(rings[0], [-1, 0, 0]), slate); H(cap(rings[rings.length - 1], [1, 0, 0]), mid);
  // accent bands wrapped around belt and chine
  const band = (x0, x1, col, segs = [0, 1, 13, 14], off = 0.12) => {
    const st = []; for (let x = x0; x <= x1 + 1e-6; x += (x1 - x0) / 4) st.push(hullRing(x, off));
    H(strips(st, { only: k => segs.includes(k) }), col, 'hull');
  };
  const teal = [0.05, 0.36, 0.40], orange = [0.80, 0.20, 0.045], navy = [0.045, 0.085, 0.18];
  band(-352, -338, navy); band(-334, -330, orange);
  band(-118, -96, teal, [1, 13]); band(-92, -89, orange, [1, 13]);
  band(214, 236, navy); band(240, 244, orange);
  band(60, 64, orange, [0, 14]);
  band(-300, 290, [0.35, 0.37, 0.4], [5, 9], 0.05);

  // ---- flight deck slab (runs into the hangar)
  B.add(box(deckX1 - DECK.x0, 1, DECK.half * 2, { p: [(DECK.x0 + deckX1) / 2, -0.5, 0] }), PAL.white, 'deck');
  // stern round-down lip
  H(solid([[-394, 0, -DECK.half], [-394, 0, DECK.half], [-394, -1, DECK.half], [-394, -1, -DECK.half]], [[-401, -3, -DECK.half + 2], [-401, -3, DECK.half - 2], [-401, -4.5, DECK.half - 2], [-401, -4.5, -DECK.half + 2]]), mid);

  // ---- side galleries
  for (const sd of [1, -1]) {
    const st = [];
    for (let x = GAL.x0; x <= GAL.x1 + 1e-6; x += (GAL.x1 - GAL.x0) / 37) { const wd = deckHalf(x); st.push([[x, 0, sd * GAL.zin], [x, GAL.h, sd * GAL.ztop], [x, GAL.h, sd * (wd - 2.5)], [x, -0.4, sd * (wd + 0.2)]]); }
    H(strips(st, { only: k => k === 0 }), [0.80, 0.82, 0.85]);       // inner wall
    H(strips(st, { only: k => k === 1 }), [0.46, 0.49, 0.54]);       // walkway top
    H(strips(st, { only: k => k === 2 }), ivory);                    // outer slope
    H(cap(st[0], [-1, 0, 0]), mid);
    // dark kick band and a coloured coaming along the inner wall
    const kick = [], coam = [];
    for (let x = GAL.x0; x <= GAL.x1 + 1e-6; x += (GAL.x1 - GAL.x0) / 8) {
      kick.push([[x, 0, sd * (GAL.zin - 0.12)], [x, 0.9, sd * (GAL.zin - 0.12 + 0.375)]]);
      coam.push([[x, 5.2, sd * (GAL.zin - 0.14 + 2.17)], [x, 6.25, sd * (GAL.ztop - 0.2)], [x, 6.25, sd * (GAL.ztop + 0.5)]]);
    }
    H(strips(kick, { closed: false, out: [0, 0.3, -sd] }), dark);
    H(strips(coam, { closed: false, out: [0, 0.3, -sd] }), sd > 0 ? [0.05, 0.36, 0.40] : orange);
  }

  // ---- citadel
  for (const sd of [1, -1]) {
    const ring = (x, top) => { const wd = deckHalf(x); return [[x, 0, sd * CIT.mouthHalf], [x, top, sd * CIT.mouthHalf], [x, top, sd * (wd - 6)], [x, -0.4, sd * (wd + 0.5)]]; };
    const st = [ring(60, 20), ring(70, CIT.h1), ring(200, CIT.h1)];
    HW_(strips(st), ivory); HW_(cap(st[0], [-1, 0, 0]), ivory); HW_(cap(st[2], [1, 0, 0]), ivory);
  }
  // roof slab over the mouth, with the raked brow
  HW_(solid([[60, CIT.mouthH, -20], [60, 20, -20], [70, CIT.h1, -20], [200, CIT.h1, -20], [200, CIT.mouthH, -20]], [[60, CIT.mouthH, 20], [60, 20, 20], [70, CIT.h1, 20], [200, CIT.h1, 20], [200, CIT.mouthH, 20]]), ivory);
  // hangar back wall and inner liner (dark)
  HW_(box(2, CIT.mouthH, 40, { p: [CIT.back + 1, CIT.mouthH / 2, 0] }), [0.3, 0.31, 0.33]);
  // glacis down to the bow deck
  { const r = (x, top) => { const wd = deckHalf(x); return [[x, -0.4, -(wd + 0.5)], [x, top, -(wd - 6)], [x, top, (wd - 6)], [x, -0.4, (wd + 0.5)]]; };
    HW_(solid(r(200, CIT.h1), r(238, 2.5)), ivory); }
  // upper tiers
  HW_(block(86, 190, -38, 38, CIT.h1, 39, [4, 10, 5, 5]), ivory);
  HW_(block(128, 178, -24, 24, 39, 50, [3, 8, 3, 3]), ivory);
  HW_(block(127, 176, -25, 25, 50, 51.6, [0.4, 4, 0.4, 0.4]), [0.2, 0.21, 0.24]);
  HW_(block(144, 164, -8, 8, 51.6, 67, [2, 4, 2, 2]), ivory);
  HW_(block(146, 160, -6.5, 6.5, 67, 68.5, 0.3), orange);
  // asymmetric flank towers
  HW_(block(96, 140, -47, -30, CIT.h1, 47, [3, 5, 3, 2]), ivory);
  HW_(block(100, 132, -45, -32, 47, 49, 0.5), navy);
  HW_(block(104, 136, 30, 45, CIT.h1, 36, [2, 4, 2, 3]), ivory);
  // fore deck plate
  { const st = []; for (let x = 238; x <= 330; x += 23) { const wd = deckHalf(x) - 1; st.push([[x, 0, -wd], [x, 0, wd], [x, -0.5, wd + 0.5], [x, -0.5, -wd - 0.5]]); }
    HW_(strips(st), [0.5, 0.53, 0.58]); }
  HW_(block(246, 252, -30, 30, 0, 4.5, [2.5, 0.3, 3, 3]), ivory); // breakwater

  // ---- island (pri-fly) on the starboard gallery
  HW_(block(ISLAND.x0, ISLAND.x1, 42, 61, GAL.h, 17, [2, 5, 1.5, 2]), ivory);
  HW_(block(-174, -146, 41.5, 58, 17, 27, [1, 5, 0.6, 2.5]), ivory);
  HW_(block(-175, -148, 40.6, 58.5, 27, 28.2, [0.3, 3, 0.3, 0.3]), [0.2, 0.21, 0.24]);
  HW_(block(-168, -156, 46, 55, 28.2, 36, [1.5, 3, 1.5, 1.5]), ivory);
  HW_(block(-167, -158, 46.6, 54.4, 36, 37, 0.2), [0.05, 0.36, 0.40]);

  // ---- bow prongs and the sensor throat between them
  for (const sd of [1, -1]) {
    const pr = x => { const k = (x - 286) / (428 - 286), zc = sd * (25 - 5 * k), hw = 13 - 9.5 * k, yt = -0.8 - 6.5 * k * k, yb = -31 + 18 * k, ch = 2.2 * (1 - k * 0.6);
      return [[x, yt, zc - hw + ch], [x, yt, zc + hw - ch], [x, yt - ch, zc + hw], [x, yb + ch, zc + hw], [x, yb, zc + hw - ch], [x, yb, zc - hw + ch], [x, yb + ch, zc - hw], [x, yt - ch, zc - hw]]; };
    const a = [286, 320, 360, 398].map(pr), b = [398, 414, 428].map(pr);
    H(strips(a), ivory); H(strips(b), orange); H(cap(b[2], [1, 0, 0]), dark); H(cap(a[0], [-1, 0, 0]), slate);
    // navy flash
    H(strips([340, 352].map(x => pr(x).map(p => [p[0], p[1], p[2] + Math.sign(p[2] - sd * 22) * 0.1])), { only: k => k !== 0 && k !== 4 && k !== 5 }), navy);
  }
  H(block(330, 352, -9, 9, -24, -6, [0, 10, 2, 2]), slate);
  B.add(cyl(5.2, 6.4, 3, { p: [352, -15, 0] }, 24, 'x'), PAL.gun, 'steel');
  B.add(cyl(4.6, 4.6, 0.3, { p: [353.6, -15, 0] }, 24, 'x'), [0.3 * 14, 0.8 * 14, 1.0 * 14], 'glow');

  // ---- engine pods on swept pylons
  for (const sd of [1, -1]) {
    const pxs = [-432, -420, -408, -380, -350, -320, -290, -268, -245, -228, -212];
    const pr = pxs.map(x => podRing(x, sd));
    H(strips(pr, { only: k => k < 6 }), ivory); H(strips(pr, { only: k => k >= 6 }), mid);
    H(cap(pr[0], [-1, 0, 0]), dark); H(cap(pr[pr.length - 1], [1, 0, 0]), orange);
    const bandP = (x0, x1, col) => H(strips([x0, (x0 + x1) / 2, x1].map(x => podRing(x, sd, 0.12))), col);
    bandP(-300, -292, navy); bandP(-288, -285, orange); bandP(-406, -398, [0.2, 0.21, 0.24]);
    // pylon: hexagonal slab swept aft
    const root = z => [[-374, -13, z], [-282, -13, z], [-272, -17.5, z], [-282, -22, z], [-374, -22, z], [-384, -17.5, z]];
    const tip = z => [[-386, -17, z], [-306, -17, z], [-298, -20.5, z], [-306, -24, z], [-386, -24, z], [-394, -20.5, z]];
    H(solid(root(sd * 66), tip(sd * 101)), ivory);
    // nozzles: three per pod
    for (const [dy, dz] of [[5.5, 0], [-4, 6.5], [-4, -6.5]]) {
      B.add(cyl(4.9, 4.0, 7, { p: [-435.5, POD.y + dy, sd * POD.z + dz] }, 20, 'x', true), PAL.gun, 'steel');
      B.add(cyl(3.9, 3.9, 0.3, { p: [-433.2, POD.y + dy, sd * POD.z + dz] }, 20, 'x'), [8, 16, 30], 'glow');
    }
  }
  // main engine block at the stern
  H(block(-416, -400, -40, 40, -44, -9, [0, 0, 3, 3]).rotateX(0), slate);
  for (const [y, z] of [[-18, -22], [-18, 22], [-34, -22], [-34, 22], [-26, 0]]) {
    const r = z === 0 ? 5.5 : 7.4;
    B.add(cyl(r + 1.4, r, 9, { p: [-420.5, y, z] }, 24, 'x', true), PAL.gun, 'steel');
    B.add(cyl(r - 0.1, r - 0.1, 0.3, { p: [-418, y, z] }, 24, 'x'), [8, 16, 30], 'glow');
  }

  // ---- ventral keel blade and belly bay
  H(solid([[120, -50, -3], [270, -40, -3], [250, -78, -1.2], [170, -84, -1.2]], [[120, -50, 3], [270, -40, 3], [250, -78, 1.2], [170, -84, 1.2]]), slate);
  H(block(-260, -60, -26, 26, -56, -70, [10, 16, 6, 6]), dark);

  // ---- belt sponsons (gun galleries)
  for (const x of [-300, -205, -40, 132]) for (const sd of [1, -1]) {
    const W = HW(x);
    const z0 = sd > 0 ? W - 2 : -(W + 7), z1 = sd > 0 ? W + 7 : -(W - 2);
    H(block(x - 15, x + 15, z0, z1, -13.5, -5, sd > 0 ? [5, 5, 0, 2.5] : [5, 5, 2.5, 0]), ivory);
  }
  return B;
}

// positions of the sponson tops for the layout module
export const SPONSONS = [-300, -205, -40, 132];
