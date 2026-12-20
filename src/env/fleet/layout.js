// Places every greeble instance on the carrier and builds the deck markings.
import * as THREE from 'three';
import { rng } from '../../core/util.js';
import { PAL, mul, M4 } from './kit.js';
import { HW, HD, deckHalf, GAL, CIT, POD, ISLAND, SPONSONS, hullRing } from './hull.js';
import { GLOW as G } from './greebles.js';

export function layout({ inst, atlas }) {
  const rnd = rng(2707);
  const R = (a, b) => a + (b - a) * rnd();
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const chance = p => rnd() < p;
  const put = (n, p, r, s, c) => inst.put(n, p, r || [0, 0, 0], s ?? 1, c);
  const { ivory, bone, light, slate, graphite, dark, teal, orange, amber, navy, red, steel, steelDark, brass, copper, white } = PAL;
  const paintCols = [ivory, ivory, light, slate, teal, orange, amber, [0.5, 0.52, 0.55]];
  const metalCols = [steel, steel, steelDark, brass, copper];
  const crewCols = [ivory, ivory, [0.95, 0.42, 0.14], [0.95, 0.7, 0.15], [0.75, 0.8, 0.85]];
  const beacons = [];   // { p:[x,y,z], color, period, phase, size } animated by the stage

  // ---- pipes ---------------------------------------------------------------
  const _x = new THREE.Vector3(1, 0, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function pipe(a, b, r, color, painted = false) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length(); if (len < 1e-4) return;
    _q.setFromUnitVectors(_x, _d.normalize());
    inst.putM(painted ? 'pipeP' : 'pipeS', _m.compose(_p.set(...a), _q, _s.set(len, r, r)).clone(), color);
  }
  function flangeAt(a, b, t, r) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); _q.setFromUnitVectors(_x, _d);
    inst.putM('flange', _m.compose(_p.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t), _q, _s.set(r, r, r)).clone());
  }
  // polyline pipe with ball joints, flanges and saddles under horizontal spans; ground = y of the support surface
  function pipeRun(pts, r, color, { painted = false, ground = 0, saddles = true, flanges = true } = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      pipe(a, b, r, color, painted);
      if (i > 0) put(painted ? 'jointP' : 'jointS', a, null, r, color);
      const horiz = Math.abs(b[1] - a[1]) < 0.05 * len;
      if (flanges && len > 3) { flangeAt(a, b, 0.5 / len, r); flangeAt(a, b, 1 - 0.5 / len, r); if (len > 9) flangeAt(a, b, 0.5, r); }
      if (saddles && horiz && a[1] - ground > r + 0.15) {
        const n = Math.max(1, Math.round(len / 4)), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
        for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; put('saddle', [a[0] + (b[0] - a[0]) * t, ground, a[2] + (b[2] - a[2]) * t], [0, yaw, 0], [1, a[1] - ground - r * 0.9, Math.max(0.6, r / 0.3)]); }
      }
    }
  }

  // ---- markings ------------------------------------------------------------
  const mk = { pos: [], nor: [], uv: [], col: [] };
  const MW = [0.80, 0.80, 0.76], MY = [0.85, 0.52, 0.06], MR = [0.62, 0.05, 0.03], MC = [0.1, 0.6, 0.66], MK = [0.03, 0.03, 0.035];
  function quad(name, o, u, v, color = MW, tile = null) {
    if (name === 'solid') return solid(o, u, v, color);
    const r = atlas.uv[name]; if (!r) throw new Error('no mark ' + name);
    let [u0, v0, u1, v1] = r; if (tile) { u1 = u0 + (u1 - u0) * tile; }
    rawQuad(o, u, v, color, u0, v0, u1, v1);
  }
  function rawQuad(o, u, v, color, u0, v0, u1, v1) {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(...u), new THREE.Vector3(...v)).normalize();
    const c = (su, sv) => [o[0] + su * u[0] + sv * v[0], o[1] + su * u[1] + sv * v[1], o[2] + su * u[2] + sv * v[2]];
    const P = [c(-1, -1), c(1, -1), c(1, 1), c(-1, -1), c(1, 1), c(-1, 1)], T = [[u0, v1], [u1, v1], [u1, v0], [u0, v1], [u1, v0], [u0, v0]];
    for (let i = 0; i < 6; i++) { mk.pos.push(...P[i]); mk.nor.push(n.x, n.y, n.z); mk.uv.push(...T[i]); mk.col.push(...color); }
  }
  // solid paint: split into pieces and map each to a random window of the worn paint block at constant texel density
  const mrnd = rng(99);
  function solid(o, u, v, color) {
    const B = atlas.uv.block, PXM = 80 / 4096, lu = Math.hypot(...u) * 2, lv = Math.hypot(...v) * 2, bw = B[2] - B[0], bh = B[3] - B[1];
    const nu = Math.ceil(lu * PXM / bw), nv = Math.ceil(lv * PXM / bh);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const su = (2 * i + 1) / nu - 1, sv = (2 * j + 1) / nv - 1, w = lu / nu * PXM, h = lv / nv * PXM;
      const u0 = B[0] + mrnd() * (bw - w), v0 = B[1] + mrnd() * (bh - h);
      rawQuad([o[0] + su * u[0] + sv * v[0], o[1] + su * u[1] + sv * v[1], o[2] + su * u[2] + sv * v[2]], u.map(a => a / nu), v.map(a => a / nv), color, u0, v0, u0 + w, v0 + h);
    }
  }
  // flat on a deck at height y: w across (z), h along (x), text reads when flying towards +x
  const deckMark = (name, x, z, w, h, color, rot = 0, y = 0.03) => quad(name, [x, y, z], [Math.sin(rot) * w / 2, 0, Math.cos(rot) * w / 2], [Math.cos(rot) * h / 2, 0, -Math.sin(rot) * h / 2], color);
  const deckText = (name, x, z, h, color, rot = 0, y = 0.03) => deckMark(name, x, z, h * atlas.uv[name][4], h, color, rot, y);
  function lineX(x0, x1, z, w, color, y = 0.03, step = 8) { for (let x = x0; x < x1 - 1e-6; x += step) { const e = Math.min(x1, x + step); quad('solid', [(x + e) / 2, y, z], [0, 0, w / 2], [(e - x) / 2, 0, 0], color); } }
  function lineZ(z0, z1, x, w, color, y = 0.03, step = 8) { for (let z = z0; z < z1 - 1e-6; z += step) { const e = Math.min(z1, z + step); quad('solid', [x, y, (z + e) / 2], [0, 0, (e - z) / 2], [w / 2, 0, 0], color); } }
  function stripeX(name, x0, x1, z, w, y = 0.03) { const step = w * 4; for (let x = x0; x < x1 - 1e-6; x += step) { const e = Math.min(x1, x + step); quad(name, [(x + e) / 2, y, z], [(e - x) / 2, 0, 0], [0, 0, -w / 2], white, (e - x) / step); } }
  function stripeZ(name, z0, z1, x, w, y = 0.03) { const step = w * 4; for (let z = z0; z < z1 - 1e-6; z += step) { const e = Math.min(z1, z + step); quad(name, [x, y, (z + e) / 2], [0, 0, (e - z) / 2], [w / 2, 0, 0], white, (e - z) / step); } }
  // striped band from a to b (3D) with half-width vector wv (perpendicular, in the surface)
  function stripe3(name, a, b, wv) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), w = 2 * Math.hypot(...wv), step = w * 4;
    for (let l = 0; l < len - 1e-6; l += step) { const e = Math.min(len, l + step), m = (l + e) / 2 / len, h = (e - l) / 2 / len; quad(name, [a[0] + d[0] * m, a[1] + d[1] * m, a[2] + d[2] * m], [d[0] * h, d[1] * h, d[2] * h], wv, white, (e - l) / step); }
  }
  function frame(name, x0, x1, z0, z1, w, y = 0.03) { stripeX(name, x0, x1, z0 + w / 2, w, y); stripeX(name, x0, x1, z1 - w / 2, w, y); stripeZ(name, z0 + w, z1 - w, x0 + w / 2, w, y); stripeZ(name, z0 + w, z1 - w, x1 - w / 2, w, y); }
  // on a vertical wall facing -x (aft): u = +z... reading from aft: right = +z? looking +x, right is +z
  const aftMark = (name, x, y, z, h, color, w = null) => quad(name, [x, y, z], [0, 0, (w ?? h * atlas.uv[name][4]) / 2], [0, h / 2, 0], color);
  // on a wall facing -z (seen from port, looking +z): right = -x ... for the starboard gallery inner wall
  const wallMark = (name, x, y, z, h, sd, color, tilt = 0, w = null) => { const hw = (w ?? h * atlas.uv[name][4]) / 2; quad(name, [x, y, z], [-sd * hw, 0, 0], [0, Math.cos(tilt) * h / 2, sd * Math.sin(tilt) * h / 2], color); };

  // =========================================================================
  // FLIGHT DECK
  // =========================================================================
  // centreline, edges, foul lines
  for (let x = -366; x < 52; x += 20) lineX(x, x + 12, 0, 0.9, MW);
  lineX(-388, 58, -29.2, 0.5, MY); lineX(-388, 58, 29.2, 0.5, MY);
  stripeX('redwhite', -330, 40, -25.6, 0.7); stripeX('redwhite', -330, 40, 25.6, 0.7);
  // threshold piano keys and the big number
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) deckMark('solid', -377, s * (3.5 + k * 3.6), 2.2, 16, MW);
  lineZ(-29, 29, -389.5, 1.6, MW);
  deckText('d2', -346, -6.2, 15, MW); deckText('d7', -346, 6.2, 15, MW);
  // touchdown zone bars and aiming blocks
  for (const [x, n] of [[-318, 3], [-294, 2], [-270, 1]]) for (const s of [-1, 1]) for (let k = 0; k < n; k++) deckMark('solid', x, s * (10 + k * 2.6), 1.6, 12, MW);
  for (const s of [-1, 1]) deckMark('solid', -236, s * 11.5, 5, 22, MW);
  // landing spots on the flanks
  const spots = [[-236, 19.5, 1], [-150, -19.5, 2], [-64, 19.5, 3], [-198, -19.5, 4], [-108, 19.5, 5], [-22, -19.5, 6]];
  for (const [x, z, n] of spots) { deckMark('spot', x, z, 11, 11, MY); deckText('d' + n, x - 8.5, z, 2.6, MY); }
  // elevators
  const elev = [[-296, -276, 4, 24], [-182, -160, -24, -4], [-92, -70, 4, 24]];
  for (const [x0, x1, z0, z1] of elev) { frame('hazard', x0, x1, z0, z1, 0.8); deckText('ELEV', x0 - 2.2, (z0 + z1) / 2, 1.5, MY); lineX(x0 + 1.5, x1 - 1.5, (z0 + z1) / 2, 0.12, MK); }
  // launch tracks running into the hangar
  for (const z of [-7.5, 7.5]) {
    lineX(-120, 150, z - 0.9, 0.22, MY); lineX(-120, 150, z + 0.9, 0.22, MY);
    for (let x = -120; x < 150; x += 12) { put('boxS', [x + 6, 0, z], null, [12, 0.07, 0.5], mul(steelDark, 0.6)); put('boxS', [x + 6, 0, z - 0.33], null, [12, 0.11, 0.07], steel); put('boxS', [x + 6, 0, z + 0.33], null, [12, 0.11, 0.07], steel); }
    for (let x = -112; x < 56; x += 24) deckMark('arrow', x, z, 1.6, 2.6, MY, 0);
    put('boxU', [-121.5, 0, z], null, [3, 0.5, 2.2], slate); put('boxU', [-121.5, 0.5, z], null, [1.6, 0.35, 1.2], amber);
  }
  // approach chevrons to the mouth and the hold bar
  for (let k = 0; k < 6; k++) deckMark('chevron', 6 + k * 8, 0, 9 - k * 0.5, 5, k % 2 ? MW : MY, 0);
  stripeZ('hazard', -20, 20, 57.5, 1.4);
  deckText('KEEP CLEAR', 50.5, 0, 1.6, MW); deckText('HOLD', -14, 0, 3.2, MW);
  deckText('HELIAD', -50, 0, 5.5, [0.5, 0.52, 0.52]);
  deckMark('emblem', -260, 0, 13, 13, [0.42, 0.45, 0.47]);
  deckText('JET BLAST', -128, 0, 1.6, MY); deckText('FOUL LINE', -300, 23.8, 1.0, MR); deckText('FOUL LINE', -200, -23.8, 1.0, MR);
  for (const x of [-340, -250, -160, -70, 10]) { deckText('PORT', x, -27.6, 0.9, MW); deckText('STBD', x, 27.6, 0.9, MW); deckMark('ticks', x + 12, -27.6, 6, 0.7, MW, Math.PI / 2); deckMark('ticks', x + 12, 27.6, 6, 0.7, MW, Math.PI / 2); }
  // deck lights: centreline (cyan-white), edges (amber), threshold (green), hold bar (red)
  for (let x = -384; x <= 56; x += 8) { put('puck', [x, 0, 0]); put('lens', [x, 0.02, 0], null, 1, mul(G.cyan, 0.55)); }
  for (let x = -388; x <= 58; x += 8) for (const s of [-1, 1]) { put('puck', [x, 0, s * 30.6]); put('lens', [x, 0.02, s * 30.6], null, 1, mul(G.amber, 0.7)); }
  for (let z = -27; z <= 27; z += 3) { put('puck', [-391, 0, z]); put('lens', [-391, 0.02, z], null, 1.3, mul(G.green, 0.8)); }
  for (let z = -18; z <= 18; z += 2) { put('puck', [56.4, 0, z]); put('lens', [56.4, 0.02, z], null, 1, mul(G.red, 0.8)); }
  for (const [x, z] of spots) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; put('lens', [x + Math.cos(a) * 6.2, 0.01, z + Math.sin(a) * 6.2], null, 0.7, mul(G.white, 0.3)); }
  // arrestor gear across the deck
  for (const x of [-338, -322, -306]) {
    pipe([x, 0.14, -23], [x, 0.14, 23], 0.035, steelDark);
    for (const s of [-1, 1]) { put('boxU', [x, 0, s * 23.6], null, [2.2, 0.6, 1.4], slate); put('boxS', [x, 0.6, s * 23.6], null, [0.9, 0.5, 0.9], steelDark); stripeX('hazard', x - 1.3, x + 1.3, s * 22.4, 0.3); }
  }
  // blast deflectors behind the launch tracks
  for (const z of [-7.5, 7.5]) put('jbd', [-126, 0, z]);
  // parked shuttles, tractors, crew and cargo on the flanks
  const parked = [[-236, 19.5, 0.25], [-64, 19.5, -0.3], [-198, -19.5, 3.0], [-22, -19.5, 3.3]];
  for (const [x, z, yaw] of parked) {
    put('shuttle', [x, 0, z], [0, yaw, 0], 1, pick([ivory, ivory, light]));
    put('tug', [x + 9, 0, z + R(-3, 3)], [0, R(0, 6.28), 0], 1, pick([amber, amber, ivory]));
    for (let k = 0; k < 3; k++) put('crew', [x + R(-7, 8), 0, z + R(-5, 5)], [0, R(0, 6.28), 0], 1, pick(crewCols));
  }
  for (const [x, z] of [[-286, 14], [-171, -14], [-81, 14]]) {
    for (let k = 0; k < 3; k++) put('crate', [x + R(-5, 5), 0, z + R(-6, 6)], [0, pick([0, Math.PI / 2]), 0], 1, pick(paintCols));
    put('tug', [x + R(-9, 9), 0, z + R(-4, 4)], [0, R(0, 6.28), 0], 1, amber);
    for (let k = 0; k < 2; k++) put('crew', [x + R(-8, 8), 0, z + R(-8, 8)], [0, R(0, 6.28), 0], 1, pick(crewCols));
  }
  // bollards and cable trays along the gallery foot
  for (const s of [-1, 1]) {
    for (let x = -380; x < 56; x += 6) put('bollard', [x, 0, s * 31.8]);
    for (let x = -384; x < 56; x += 16) put('tray', [x, 0, s * 32.55], null, [16, 1, 0.7]);
  }

  // =========================================================================
  // GALLERIES
  // =========================================================================
  const tilt = Math.atan2(GAL.ztop - GAL.zin, GAL.h);
  function pipeFarm(D) {
    const n = Math.max(2, Math.floor(D / 1.15)); let manifold = chance(0.6);
    for (let i = 0; i < n; i++) {
      const z = 0.6 + i * (D - 1) / n + R(-0.15, 0.15), r = R(0.16, 0.44), h = R(0.55, 1.7), painted = chance(0.45), col = painted ? pick(paintCols) : pick(metalCols);
      const v = rnd();
      if (v < 0.2) pipeRun([[0, h, z], [R(4, 6), h, z], [R(4, 6), h + 1.6, z], [R(9, 11), h + 1.6, z], [R(9, 11), h, z], [15, h, z]].sort((a, b) => a[0] - b[0]), r, col, { painted });
      else if (v < 0.4) { const xe = R(8, 13); pipeRun([[0, h, z], [xe, h, z], [xe, 0, z]], r, col, { painted }); put('flange', [xe, 0.1, z], [0, 0, Math.PI / 2], r * 1.2); }
      else pipeRun([[0, h, z], [15, h, z]], r, col, { painted });
      if (chance(0.3)) put('valve', [R(2, 13), h + r * 0.4, z], null, Math.max(0.6, r / 0.3), pick([red, amber, teal]));
    }
    if (manifold) { const x = R(1, 3), h = 2.6; pipeRun([[x, 0, 0.3], [x, h, 0.3], [x, h, D - 0.3], [x, 0, D - 0.3]], 0.3, pick(paintCols), { painted: true, saddles: false }); }
  }
  function tankFarm(D) {
    const rows = Math.max(1, Math.floor(D / 3.6)), col = pick([white, white, mul(orange, 1.2), light]);
    for (let i = 0; i < rows; i++) for (const x of [3.6, 11]) if (chance(0.85)) put('tank', [x, 0, 1.7 + i * 3.5], null, 1, col);
    if (D - rows * 3.5 > 1.6) for (let x = 1.2; x < 15; x += 2.3) put('tankV', [x, 0, D - 1.0], null, R(0.8, 1.0), pick([white, teal, amber]));
    pipeRun([[0.3, 3.3, 0.4], [0.3, 3.3, D - 0.4]], 0.14, steel, { saddles: false }); pipeRun([[7.3, 0.4, 0.4], [7.3, 0.4, D - 0.4]], 0.22, copper, {});
  }
  function hatchField(D) {
    for (let x = 1.8; x < 15; x += 3.4) for (let z = 1.6; z < D - 1; z += 3.4) {
      const v = rnd();
      if (v < 0.45) put('hatch', [x, 0, z], [0, pick([0, 1.57, 3.14, 4.71]), 0]);
      else if (v < 0.65) put('vent', [x, 0, z], [0, pick([0, 1.57, 3.14, 4.71]), 0]);
      else if (v < 0.8) put('fan', [x, 0, z], null, 0.95);
      else if (v < 0.9) put('fins', [x, 0, z], [0, pick([0, 1.57]), 0]);
    }
  }
  function machinery(D) {
    let x = 0.5;
    while (x < 13) {
      const w = R(2.2, 5), d = Math.min(D - 0.6, R(2.5, 6)), h = R(1.2, 4.2), z = R(0.3, Math.max(0.4, D - d - 0.3)) + d / 2, col = pick([ivory, ivory, light, slate, bone]);
      put('boxU', [x + w / 2, 0, z], null, [w, h, d], col);
      put('boxU', [x + w / 2, h, z], null, [w + 0.2, 0.14, d + 0.2], graphite);
      const v = rnd();
      if (v < 0.3 && w > 3 && d > 3) put('fan', [x + w / 2, h + 0.14, z], null, Math.min(w, d) / 3.3);
      else if (v < 0.5) put('boxU', [x + w / 2, h + 0.14, z], null, [w * 0.5, R(0.6, 1.4), d * 0.5], pick(paintCols));
      else if (v < 0.65) put('domeS', [x + w / 2, h + 0.14, z], null, R(0.7, 1.1));
      else if (v < 0.8) put('whip', [x + w / 2, h + 0.14, z]);
      if (chance(0.5)) put('ladder', [x + w / 2, 0, z - d / 2 - 0.06], [0, Math.PI / 2, 0], [1, Math.min(1.4, h / 3), 1]);
      if (chance(0.5)) put('win', [x + w / 2, h * 0.6, z - d / 2 - 0.03], null, [R(0.6, 1.4), 0.35, 0.06], mul(pick([G.warm, G.cyan, G.amber]), 0.35));
      // filler in the remaining depth
      if (D - d > 2.2 && chance(0.7)) { const z2 = z > D / 2 ? R(0.8, z - d / 2 - 1) : R(z + d / 2 + 1, D - 0.8); put(pick(['vent', 'fins', 'hatch', 'tankV']), [x + w / 2, 0, z2], [0, pick([0, 1.57]), 0]); }
      x += w + R(0.4, 1.2);
    }
    pipeRun([[0, R(0.3, 0.6), D - 0.25], [15, R(0.3, 0.6), D - 0.25]].map(p => [p[0], 0.5, p[2]]), 0.2, pick(metalCols), {});
  }
  function cellField(D) {
    const d = Math.min(D - 0.8, 9.2), nz = Math.floor(d / 2.05);
    put('boxU', [7.5, 0, 0.4 + d / 2], null, [13.4, 0.5, d + 0.4], slate);
    for (let i = 0; i < 6; i++) for (let j = 0; j < nz; j++) put('cell', [2.4 + i * 2.05, 0.5, 1.4 + j * 2.05], null, 1, chance(0.12) ? orange : chance(0.2) ? light : ivory);
    for (const x of [0.6, 14.4]) put('boxU', [x, 0, 0.4 + d / 2], null, [0.5, 1.1, d], amber);
    if (D - d > 3) hatchField.call(null, 0) || pipeRun([[0, 0.7, D - 0.6], [15, 0.7, D - 0.6]], 0.3, pick(paintCols), { painted: true });
  }
  function crateYard(D) {
    for (let x = 3.2; x < 14; x += 6.6) for (let z = 1.5; z < D - 1.2; z += 2.9) {
      if (chance(0.2)) continue; const c = pick(paintCols);
      put('crate', [x + R(-0.2, 0.2), 0, z], null, 1, c); if (chance(0.4)) put('crate', [x + R(-0.3, 0.3), 2.6, z], null, 1, pick(paintCols));
    }
  }
  const modules = [pipeFarm, pipeFarm, tankFarm, hatchField, machinery, machinery, cellField, crateYard];
  const outerSeq = ['turret', 'dome', 'pd2', 'mast', 'dish', 'pd2', 'turret', 'domeS3', 'crane', 'dish', 'mast', 'turret', 'dome', 'pd2'];
  for (const sd of [1, -1]) {
    let last = null, oi = sd > 0 ? 0 : 5;
    for (let x = GAL.x0 + 2; x < GAL.x1 - 14; x += 16) {
      const xm = x + 7.5, depth = deckHalf(xm) - 2.5 - GAL.ztop;
      const onIsland = sd > 0 && x + 15 > ISLAND.x0 - 2 && x < ISLAND.x1 + 2;
      // frame: local +x along the ship for starboard, reversed for port; local +z outward
      inst.push(sd > 0 ? M4([x, GAL.h, GAL.ztop]) : M4([x + 15, GAL.h, -GAL.ztop], [0, Math.PI, 0]));
      // inner lane: railing, lamp, walkway dressing
      for (let k = 0; k < 4; k++) put('rail', [k * 4 - 0.5, 0.25, 0.35]);
      if (((x - GAL.x0) / 16 | 0) % 2 === 0) put('lamp', [7.5, 0.25, 0.7]);
      if (chance(0.5)) put('crew', [R(1, 14), 0, R(1.2, 2.4)], [0, R(0, 6.28), 0], 1, pick(crewCols));
      if (chance(0.5)) put('hatch', [R(2, 13), 0, 2.2], [0, pick([0, 1.57]), 0], 0.8);
      put('tray', [-0.5, 0, 3.15], null, [16, 1, 0.8]);
      const outerD = 8.5, eqD = depth - 3.6 - outerD;
      if (!onIsland) {
        // equipment lane
        if (eqD > 2.2) { let m; do { m = pick(modules); } while (m === last); last = m; inst.push(M4([0, 0, 3.7])); m(eqD); inst.pop(); }
        // outer lane: the big silhouettes
        const zo = depth - outerD / 2, item = outerSeq[oi++ % outerSeq.length], yawOut = sd > 0 ? Math.PI / 2 : Math.PI / 2;
        if (item === 'turret') { put('boxU', [7.5, 0, zo], null, [10.5, 0.6, 8.6], slate); put('turret', [7.5, 0.6, zo], [0, -yawOut + R(-0.7, 0.7), 0]); }
        else if (item === 'dome') { put('dome', [7.5, 0, zo], [0, R(0, 6), 0], R(0.9, 1.15)); put('whip', [1.5, 0, zo + 2]); put('fan', [13, 0, zo], null, 0.9); }
        else if (item === 'pd2') { for (const xx of [3.5, 11.5]) { put('boxU', [xx, 0, zo], null, [3.4, 1.2, 3.4], slate); put('pd', [xx, 1.2, zo], [0, -yawOut + R(-0.9, 0.9), 0]); } put('crate', [7.5, 0, zo - 2.5], null, 0.6, pick(paintCols)); }
        else if (item === 'mast') { put('mast', [7.5, 0, zo], [0, R(0, 1.5), 0], R(0.9, 1.2)); beacons.push({ local: inst.top.clone(), p: [7.5, 28, zo], color: G.red, period: 2.2, phase: R(0, 1), size: 0.45 }); put('boxU', [2, 0, zo], null, [2.4, 2.2, 3], light); put('dish', [12.5, 0, zo], [0, R(0, 6), 0], 0.7); }
        else if (item === 'dish') { put('dish', [5, 0, zo], [0, R(0, 6), 0], R(1.0, 1.3)); put('domeS', [11.5, 0, zo + 1], null, 1.3); put('fins', [11.5, 0, zo - 2.6]); }
        else if (item === 'domeS3') { for (let k = 0; k < 3; k++) put('domeS', [2.5 + k * 5, 0, zo + R(-1.5, 1.5)], null, R(1.0, 1.7)); put('whip', [14, 0, zo]); }
        else if (item === 'crane') { put('crane', [7.5, 0, zo], [0, R(-0.6, 0.6) + Math.PI / 2, 0], 1); }
        // outer edge railing
        for (let k = 0; k < 4; k++) put('rail', [k * 4 - 0.5, 0, depth - 0.3]);
      }
      inst.pop();
      // inner wall (faces the runway): lit bays, guide strips, numbers
      const zw = sd * (GAL.zin + (GAL.ztop - GAL.zin) * 0.52), yaw = sd > 0 ? 0 : Math.PI, idx = Math.round((x - GAL.x0) / 16);
      put('bay', [x + 4, GAL.h * 0.52, zw - sd * 0.02], [tilt, yaw, 0], 1, mul(pick([G.warm, G.warm, G.cyan, [9, 9, 8]]), chance(0.8) ? R(0.25, 0.6) : 0.02));
      if (chance(0.7)) put('bay', [x + 11.5, GAL.h * 0.52, zw - sd * 0.02], [tilt, yaw, 0], 1, mul(pick([G.warm, G.warm, G.amber]), chance(0.7) ? R(0.2, 0.5) : 0.02));
      else { const s = String(idx).padStart(2, '0'); wallMark('d' + s[0], x + 11.5 - sd * 1.1, 3.1, zw - sd * 0.12, 2.4, sd, MK, tilt); wallMark('d' + s[1], x + 11.5 + sd * 1.1, 3.1, zw - sd * 0.12, 2.4, sd, MK, tilt); }
      put('win', [x + 8, 5.05, sd * (GAL.zin + (GAL.ztop - GAL.zin) * 0.84 - 0.1)], [tilt, yaw, 0], [5.5, 0.16, 0.1], mul(sd > 0 ? G.cyan : G.amber, 0.5));
      // wall pipes along the kick band
      pipe([x, 1.25, sd * (GAL.zin + 0.2)], [x + 16, 1.25, sd * (GAL.zin + 0.2)], 0.16, sd > 0 ? copper : steel);
      pipe([x, 1.65, sd * (GAL.zin + 0.42)], [x + 16, 1.65, sd * (GAL.zin + 0.42)], 0.1, orange, true);
      put('boxU', [x + 0.2, 0.9, sd * (GAL.zin + 0.25)], null, [0.5, 1.1, 0.7], graphite);
    }
  }

  // ---- island tower dressing -------------------------------------------------
  {
    const zi = 41.5; // face towards the runway (-z)
    for (let x = -172; x <= -150; x += 2.6) put('win', [x, 23.2, zi + 0.6 * (23.2 - 17) / 10 - 0.02], null, [2.1, 1.9, 0.12], mul(G.white, R(0.35, 0.6)));
    for (let z = 44; z <= 56; z += 2.6) put('win', [-173.3, 23.2, z], null, [0.12, 1.9, 2.1], mul(G.white, R(0.3, 0.55)));
    for (let x = -174; x <= -146; x += 3.4) if (chance(0.7)) put('win', [x, 11.5, 43.1], null, [1.5, 0.8, 0.12], mul(G.warm, R(0.2, 0.5)));
    put('mast', [-162, 37, 50.5], null, 0.8); beacons.push({ p: [-162, 37 + 28 * 0.8 + 0.3, 50.5], color: G.red, period: 1.6, phase: 0.2, size: 0.5 });
    put('dome', [-152, 28.2, 51], null, 0.55); put('dish', [-171, 28.2, 54], [0, 2.4, 0], 0.8); put('pd', [-146, 17, 50], [0, 0.4, 0]);
    put('spot', [-176, 17.2, 44], [0, 2.6, 0], 1.4); put('spot', [-142, 17.2, 44], [0, 0.5, 0], 1.4);
    for (let k = 0; k < 7; k++) put('rail', [-176 + k * 4, 17, 41.9]);
    aftMark('d2', -177.45, 12.5, 48, 5.5, MK); aftMark('d7', -177.45, 12.5, 53.4, 5.5, MK);
    wallMark('emblem', -144, 22.5, 41.68, 4.2, 1, [0.75, 0.3, 0.08]);
    for (let y = 8; y < 27; y += 3) put('ladder', [-139.9, y, 47], null, 1);
    pipeRun([[-178.4, 7, 45], [-178.4, 16, 45]], 0.25, copper, { saddles: false }); pipeRun([[-178.4, 7, 46.2], [-178.4, 15, 46.2]], 0.18, steel, { saddles: false });
  }

  // =========================================================================
  // CITADEL
  // =========================================================================
  // mouth frame and lights
  for (const s of [-1, 1]) {
    put('boxU', [59.2, 0, s * 21.6], null, [2.4, 17.2, 3.6], slate);
    put('boxU', [58.4, 0, s * 21.6], null, [1.0, 16.4, 1.6], graphite);
    put('win', [57.86, 8, s * 21.6], null, [0.12, 14.5, 0.5], mul(G.white, 0.8));
    put('win', [59.6, 8, s * 19.75], null, [0.5, 15, 0.14], mul(G.warm, 0.9));
    stripe3('hazard', [57.98, 0.2, s * 23.0], [57.98, 15.5, s * 23.0], [0, 0, -0.45]);
    for (let y = 3; y < 16; y += 3.2) put('win', [57.86, y, s * 20.6], null, [0.12, 0.5, 0.5], mul(s > 0 ? G.green : G.red, 0.9));
  }
  put('boxU', [59.2, 15.6, 0], null, [2.4, 2.6, 46.8], slate);
  put('win', [59.6, 15.75, 0], null, [0.5, 0.14, 39.2], mul(G.warm, 0.9));
  for (let z = -18; z <= 18; z += 4) put('win', [57.95, 16.9, z], null, [0.12, 0.6, 1.8], mul(G.cyan, 0.7));
  aftMark('HELIAD', 59.94, 19.1, 0, 1.5, MK);
  // aft face of the side blocks: big numbers, emblem, bays
  aftMark('d2', 59.94, 10.5, -43.5, 9, MK); aftMark('d7', 59.94, 10.5, -35, 9, MK);
  aftMark('emblem', 59.94, 10.5, 40, 9.5, [0.7, 0.26, 0.07]);
  for (const s of [-1, 1]) {
    for (let z = 26; z <= 54; z += 4) { if (z > 31 && z < 49) continue; put('bay', [59.9, 4.2, s * z], [0, Math.PI / 2, 0], 1, mul(G.warm, chance(0.8) ? R(0.25, 0.55) : 0.02)); }
    for (let z = 26; z <= 50; z += 4) put('bay', [59.9, 17.3, s * z], [0, Math.PI / 2, 0], [1, 0.7, 1], mul(pick([G.warm, G.cyan]), chance(0.75) ? R(0.2, 0.5) : 0.02));
    pipeRun([[59.6, 0.3, s * 25], [59.6, 19.4, s * 25]], 0.3, s > 0 ? copper : steel, { saddles: false });
    pipeRun([[59.7, 0.3, s * 57], [59.7, 14, s * 57], [59.7, 14, s * 30]], 0.22, steelDark, { saddles: false });
  }
  // facade structure: buttress fins, balcony, parapets and dark window bands
  for (const s of [-1, 1]) {
    for (const z of [31.6, 48.6, 56.5]) { put('boxU', [58.9, 0, s * z], null, [2.6, z > 50 ? 13 : 19.6, 1.3], slate); put('win', [57.55, z > 50 ? 12.4 : 18.9, s * z], null, [0.12, 0.5, 0.9], mul(G.amber, 0.8)); }
    put('boxU', [58.3, 15.3, s * 40.5], null, [3.6, 0.36, 33], graphite); for (let z = 24; z < 57; z += 4) put('rail', [56.6, 15.66, s * z + (s > 0 ? 0 : 4)], [0, -Math.PI / 2, 0]);
    put('boxU', [58.3, 14.4, s * 40.5], null, [1.2, 0.9, 30], slate);
  }
  put('boxU', [70.4, CIT.h1, 0], null, [0.8, 1.3, 114], graphite);
  for (const y of [30, 34.5]) { const f = (y - CIT.h1) / 13, xa = 86 + 4 * f, zs = 38 - 5 * f;
    put('boxU', [xa + 0.02, y - 0.85, 0], null, [0.3, 1.7, 64], dark); for (const s of [-1, 1]) put('boxU', [136, y - 0.85, s * (zs - 0.02)], null, [86, 1.7, 0.3], dark); }
  for (let z = -32; z <= 32; z += 8) put('boxU', [87.5, CIT.h1, z], [0, 0, -Math.atan(4 / 13)], [1.4, 13.4, 1.0], light);
  { const y = 45.6, f = (y - 39) / 11; put('boxU', [128 + 3 * f + 0.05, y - 1.6, 0], null, [0.3, 3.2, 42.4], dark); for (const s of [-1, 1]) put('boxU', [150, y - 1.6, s * (24 - 3 * f - 0.05)], null, [41, 3.2, 0.3], dark); }
  // planar search radar on the tower, catwalks
  put('boxU', [150, 68.5, 0], null, [5, 3, 5], slate); put('boxU', [150, 73.5, 0], [0.12, 0.5, 0], [1.0, 7, 17], [0.2, 0.22, 0.26]); put('boxU', [150.6, 74.2, 0], [0.12, 0.5, 0], [0.3, 5.6, 15.6], mul(copper, 0.7));
  // hangar interior
  for (let x = 66; x < CIT.back; x += 9) {
    for (const s of [-1, 1]) { put('boxU', [x, 0, s * 19.3], null, [1.2, 16, 1.4], slate); put('win', [x + 4.5, 12.6, s * 19.86], null, [5, 0.3, 0.1], mul(G.warm, 1.0)); put('win', [x + 4.5, 0.25, s * 19.8], null, [6, 0.14, 0.12], mul(G.amber, 0.7));
      if (chance(0.6)) put('bay', [x + 4.5, 6, s * 19.85], [0, s > 0 ? 0 : Math.PI, 0], [1.3, 1.3, 1], mul(pick([G.warm, G.cyan, G.white]), R(0.3, 0.7))); }
    put('boxU', [x, 14.9, 0], null, [1.2, 1.1, 40], slate);
    for (const z of [-11, 0, 11]) put('win', [x + 4.5, 15.9, z], null, [6.5, 0.12, 0.9], mul(G.warm, 1.5));
  }
  for (const [x, z, yaw] of [[104, -11.5, 0.2], [136, 12, 3.3], [150, -12, 0.1]]) put('shuttle', [x, 0, z], [0, yaw, 0], 1, ivory);
  for (let k = 0; k < 8; k++) put('crate', [R(80, 165), 0, pick([-17, 17]) + R(-1, 1)], null, 1, pick(paintCols));
  for (let k = 0; k < 10; k++) put('crew', [R(70, 165), 0, R(-16, 16)], [0, R(0, 6.28), 0], 1, pick(crewCols));
  // back wall: door with hazard frame and lit panels
  { const xb = CIT.back - 0.06;
    stripe3('hazard', [xb, 0.6, -14], [xb, 0.6, 14], [0, 0.6, 0]); stripe3('hazard', [xb, 12.6, -14], [xb, 12.6, 14], [0, 0.6, 0]);
    aftMark('BAY', xb, 8.5, -5, 3.2, MW); aftMark('d2', xb, 8.5, 5, 3.2, MW);
    for (let z = -17; z <= 17; z += 3.4) put('win', [xb - 0.1, 14.3, z], null, [0.1, 0.7, 2.6], mul(G.white, 1.2));
    for (const z of [-16.5, 16.5]) for (let y = 2; y < 12; y += 2.4) put('win', [xb - 0.1, y, z], null, [0.1, 1.4, 1.8], mul(G.warm, R(0.3, 0.9)));
  }
  // tier windows
  const winRow = (x0, x1, y, zf, n, col, k0, k1, w = 1.5, h = 0.9) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (chance(0.82)) put('win', [x0 + (x1 - x0) * t, y, zf(t)], null, null, mul(col, R(k0, k1))); } };
  // T2 (x 86..190, z +-38, y 26..39, insets 4/10/5)
  for (const y of [30, 34.5]) {
    const f = (y - CIT.h1) / 13, xa = 86 + 4 * f - 0.05, zs = 38 - 5 * f + 0.05;
    for (let z = -30; z <= 30; z += 2.4) if (chance(0.8)) put('win', [xa, y, z], null, [0.14, 1.0, 1.6], mul(pick([G.warm, G.warm, G.cyan]), R(0.25, 0.6)));
    for (const s of [-1, 1]) for (let x = 96; x <= 176; x += 2.6) if (chance(0.72)) put('win', [x, y, s * zs], null, [1.7, 1.0, 0.14], mul(pick([G.warm, G.warm, G.cyan]), R(0.2, 0.55)));
  }
  // T3 bridge band (x 128..178, z +-24, y 39..50, insets 3/8/3)
  { const y = 45.6, f = (y - 39) / 11, xa = 128 + 3 * f - 0.06, zs = 24 - 3 * f + 0.06, xf = 178 - 8 * f + 0.06;
    for (let z = -19.5; z <= 19.5; z += 2.6) put('win', [xa, y, z], null, [0.16, 2.2, 2.2], mul(G.white, R(0.55, 0.8)));
    for (const s of [-1, 1]) for (let x = 132; x <= 168; x += 2.6) put('win', [x, y, s * zs], null, [2.2, 2.2, 0.16], mul(G.white, R(0.5, 0.75)));
    for (let z = -17; z <= 17; z += 2.6) put('win', [xf, y, z], null, [0.16, 2.2, 2.2], mul(G.white, R(0.5, 0.7)));
    for (const yy of [41.2]) for (let z = -20; z <= 20; z += 3) if (chance(0.7)) put('win', [128 + 3 * (yy - 39) / 11 - 0.05, yy, z], null, [0.14, 0.7, 1.2], mul(G.warm, R(0.2, 0.5)));
  }
  // flank towers
  for (let y = 29; y < 46; y += 3.2) { const f = (y - 26) / 21; for (let z = -45; z <= -33; z += 2.4) if (chance(0.75)) put('win', [96 + 3 * f - 0.05, y, z + 1.0 * f], null, [0.14, 1.0, 1.5], mul(pick([G.warm, G.cyan]), R(0.2, 0.55))); for (let x = 101; x <= 134; x += 2.6) if (chance(0.6)) put('win', [x, y, -47 + 3 * f - 0.05], null, [1.6, 1.0, 0.14], mul(G.warm, R(0.2, 0.5))); }
  for (let z = 32; z <= 43; z += 2.4) put('win', [104 + 2 * 0.5 - 0.05, 31, z], null, [0.14, 1.1, 1.5], mul(G.warm, R(0.25, 0.55)));
  // roofs: scatter big and small items, avoiding higher tiers
  const roofItems = (x0, x1, z0, z1, y, n, avoid) => {
    for (let i = 0; i < n; i++) {
      const x = R(x0, x1), z = R(z0, z1); if (avoid && avoid(x, z)) continue;
      const v = rnd();
      if (v < 0.14) put('dome', [x, y, z], [0, R(0, 6), 0], R(0.6, 1.0));
      else if (v < 0.26) put('dish', [x, y, z], [0, R(0, 6), 0], R(0.7, 1.2));
      else if (v < 0.38) put('pd', [x, y, z], [0, R(0, 6), 0]);
      else if (v < 0.5) put('fan', [x, y, z], null, R(0.8, 1.2));
      else if (v < 0.6) put('domeS', [x, y, z], null, R(0.9, 1.6));
      else if (v < 0.7) put('whip', [x, y, z]);
      else if (v < 0.8) put('fins', [x, y, z], [0, pick([0, 1.57]), 0]);
      else if (v < 0.9) { const w = R(2, 5), d = R(2, 5), h = R(1, 3); put('boxU', [x, y, z], null, [w, h, d], pick([ivory, light, slate])); put('boxU', [x, y + h, z], null, [w + 0.2, 0.12, d + 0.2], graphite); }
      else put('vent', [x, y, z], [0, pick([0, 1.57, 3.14]), 0]);
    }
  };
  const inT2 = (x, z) => x > 82 && x < 194 && Math.abs(z) < 41, inFlank = (x, z) => (x > 93 && x < 143 && z < -27) || (x > 101 && x < 139 && z > 27);
  roofItems(72, 198, -56, 56, CIT.h1, 150, (x, z) => inT2(x, z) || inFlank(x, z) || Math.abs(z) > deckHalf(x) - 9);
  roofItems(92, 178, -31, 31, 39, 60, (x, z) => x > 124 && x < 182 && Math.abs(z) < 27);
  roofItems(132, 170, -21, 21, 51.6, 26, (x, z) => x > 141 && x < 167 && Math.abs(z) < 10.5);
  put('mast', [153, 68.5, 0], null, 1.25); beacons.push({ p: [153, 68.5 + 28 * 1.25 + 0.3, 0], color: G.red, period: 2.0, phase: 0, size: 0.7 });
  put('dome', [116, 49, -38.5], null, 1.15); put('mast', [118, 36, 37.5], [0, 0.6, 0], 0.75);
  put('dish', [186, 39, 0], [0, 0, 0], 2.2);
  for (const s of [-1, 1]) { put('turret', [78, CIT.h1, s * 38], [0, Math.PI + s * 0.5, 0], 1.25); put('spot', [72, CIT.h1, s * 24], [0, Math.PI, 0], 1.8); }
  // railings along the roof edges facing aft
  for (let z = -56; z < 56; z += 4) put('rail', [70.6, CIT.h1, z], [0, -Math.PI / 2, 0]);
  for (let z = -32; z < 32; z += 4) put('rail', [90.4, 39, z], [0, -Math.PI / 2, 0]);
  // pipes down the glacis and big vertical trunks on the side walls
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const z = s * (8 + k * 9); pipe([200.2, CIT.h1 - 0.6, z], [238, 3.1, z], R(0.25, 0.5), pick(metalCols)); }

  // =========================================================================
  // BOW DECK
  // =========================================================================
  put('boxU', [272, 0, 0], null, [15, 1.6, 15], slate); put('turret', [272, 1.6, 0], null, 1.7);
  put('boxU', [300, 0, 0], null, [13, 0.8, 13], slate); put('turret', [300, 0.8, 0], null, 1.45);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) put('cell', [258 + i * 2.1, 0, s * (18 + j * 2.1)], null, 1, chance(0.15) ? orange : ivory);
    put('pd', [290, 0, s * 19], [0, -s * 0.9, 0]); put('domeS', [312, 0, s * 12], null, 1.4); put('whip', [322, 0, s * 9]);
    for (let x = 254; x < 326; x += 4) put('rail', [x, 0, s * (deckHalf(x + 2) - 1.6)]);
    pipeRun([[254, 0.5, s * 13], [318, 0.5, s * 13]], 0.3, s > 0 ? copper : steel, {});
    pipeRun([[254, 0.9, s * 14.2], [300, 0.9, s * 14.2], [300, 0.9, s * 22]], 0.2, orange, { painted: true });
  }
  for (let k = 0; k < 14; k++) put(pick(['hatch', 'vent', 'fan', 'fins', 'bollard']), [R(256, 324), 0, R(-1, 1) * (deckHalf(300) - 6)], [0, pick([0, 1.57]), 0]);

  // =========================================================================
  // HULL SIDES, PODS
  // =========================================================================
  for (const sd of [1, -1]) {
    // belt windows in two rows, following the hull
    for (let x = -388; x < 322; x += 3.2) {
      const W = HW(x), yaw = -sd * Math.atan((HW(x + 1) - HW(x - 1)) / 2);
      for (const y of [-8.2, -10.6]) if (chance(0.5)) put('win', [x, y, sd * (W + 0.04)], [0, yaw, 0], [1.5, 0.75, 0.1], mul(pick([G.warm, G.warm, G.warm, G.cyan, G.white]), R(0.12, 0.42)));
    }
    // groove: pipes and guide lights
    for (let x = -396; x < 320; x += 18) {
      const a = [x, 0, sd * (HW(x) - 3.2)], b = [x + 18, 0, sd * (HW(x + 18) - 3.2)];
      pipe([a[0], -16.6, a[2]], [b[0], -16.6, b[2]], 0.55, copper); pipe([a[0], -18.3, a[2] + sd * 0.2], [b[0], -18.3, b[2] + sd * 0.2], 0.4, steel); pipe([a[0], -20.2, a[2]], [b[0], -20.2, b[2]], 0.7, steelDark);
      put('boxU', [x, -21.8, sd * (HW(x) - 2.6)], null, [1.2, 6.6, 2.6], slate);
      put('win', [x + 9, -15.6, sd * (HW(x + 9) - 3.9)], [0, -sd * Math.atan((HW(x + 10) - HW(x + 8)) / 2), 0], [6, 0.25, 0.1], mul(G.cyan, 0.5));
    }
    // bilge ribs
    for (let x = -390; x < 322; x += 12) {
      const r = hullRing(x), p5 = r[5], p6 = r[6], dz = p5[2] - p6[2], dy = p5[1] - p6[1], len = Math.hypot(dz, dy);
      put('boxU', [x, p6[1], sd * p6[2]], [sd * Math.atan2(dz, dy), 0, 0], [1.6, len, 2.2], mul(white, 0.5));
    }
    // sponsons
    for (const x of SPONSONS) { const z = sd * (HW(x) + 2.2); put('pd', [x - 6, -5, z], [0, -sd * Math.PI / 2, 0], 1.3); put('pd', [x + 6, -5, z], [0, -sd * Math.PI / 2, 0], 1.3); put('domeS', [x, -5, z], null, 1.2);
      for (let k = -3; k < 3; k++) put('win', [x + k * 3.4 + 1.7, -9.5, sd * (HW(x) + 7 - 2.5 * 0.5 + 0.05)], null, [2.2, 0.8, 0.1], mul(G.warm, R(0.2, 0.5))); }
    // pods: windows, radiators, nav lights
    for (let x = -396; x < -250; x += 3.4) if (chance(0.5)) put('win', [x, POD.y + 1, sd * (POD.z + POD.rz * 0.966 + 0.03)], null, [1.6, 0.7, 0.12], mul(G.warm, R(0.15, 0.45)));
    for (let x = -390; x < -300; x += 9) put('fins', [x, POD.y + POD.ry - 0.4, sd * POD.z], null, [2.2, 1.6, 3]);
    put('dome', [-270, POD.y + POD.ry * 0.9, sd * POD.z], null, 0.8);
    beacons.push({ p: [-214, POD.y, sd * POD.z], color: sd > 0 ? G.green : G.red, period: 0, phase: 0, size: 0.9 });
    beacons.push({ p: [-300, POD.y, sd * (POD.z + POD.rz + 0.5)], color: sd > 0 ? G.green : G.red, period: 0, phase: 0, size: 0.7 });
    beacons.push({ p: [429, -9, sd * 20.4], color: sd > 0 ? G.green : G.red, period: 0, phase: 0, size: 0.8 });
    beacons.push({ p: [-398, 0.8, sd * 31.5], color: G.white, period: 1.2, phase: sd > 0 ? 0 : 0.5, size: 0.6 });
    beacons.push({ p: [100, -6, sd * (HW(100) + 0.6)], color: sd > 0 ? G.green : G.red, period: 0, phase: 0, size: 0.6 });
  }
  beacons.push({ p: [210, -84.5, 0], color: G.white, period: 1.4, phase: 0.3, size: 0.9 });
  // hull name and number on the flanks (upper belt)
  for (const sd of [1, -1]) {
    const side = (name, x, y, h) => { const hw = h * atlas.uv[name][4] / 2, dW = (HW(x + 1) - HW(x - 1)) / 2, k = 1 / Math.hypot(1, dW); quad(name, [x, y, sd * (HW(x) + 0.3)], [sd * hw * k, 0, hw * dW * k], [0, h / 2, 0], MK); };
    side('HELIAD', -230, -10, 7); side('CVS 27', 276, -9.6, 5);
  }

  // ---- marks geometry
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(mk.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(mk.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(mk.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(mk.col, 3));
  // resolve beacon positions given in a local frame
  for (const b of beacons) if (b.local) { const v = new THREE.Vector3(...b.p).applyMatrix4(b.local); b.p = [v.x, v.y, v.z]; delete b.local; }
  return { marks: g, beacons };
}
