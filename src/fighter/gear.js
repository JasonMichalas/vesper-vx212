// Landing gear: bays, doors, oleo struts, torque links, wheels. gear: 1 = down, 0 = up.
import * as THREE from 'three';
import { GEAR, yBot, yTop } from './shape.js';
import { bayRects } from './paint_body.js';
import { put, merge, box, cyl, rbox, tube, mesh, M, loft } from '../core/geo.js';
import { clamp, sstep, TAU } from '../core/util.js';

function wheelGeo(r, w) {
  // tyre: lathe profile with rounded shoulders and tread grooves
  const prof = [], n = 40;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (i / n - 0.5), sx = Math.sin(a), cx = Math.cos(a);
    const sq = Math.pow(Math.abs(cx), 0.45);
    let rr = r - (1 - sq) * r * 0.36;
    const xx = sx * w / 2;
    const groove = Math.abs(sx) < 0.75 ? Math.max(0, Math.cos(sx * 4.2 * Math.PI)) : 0;
    rr -= groove > 0.9 ? 0.008 : 0;
    prof.push(new THREE.Vector2(rr, xx));
  }
  const tyre = new THREE.LatheGeometry(prof, 56); tyre.rotateX(Math.PI / 2);
  const hubP = [[0.001, w * 0.2], [r * 0.2, w * 0.22], [r * 0.25, w * 0.12], [r * 0.5, w * 0.1], [r * 0.56, w * 0.26], [r * 0.64, w * 0.3], [r * 0.66, w * 0.2]].map(p => new THREE.Vector2(...p));
  const hubA = new THREE.LatheGeometry(hubP, 40); hubA.rotateX(Math.PI / 2);
  const hubB = hubA.clone().rotateY(Math.PI);
  const bolts = [];
  for (let i = 0; i < 8; i++) for (const s of [1, -1]) bolts.push(cyl(0.012, 0.012, 0.02, { p: [Math.cos(TAU * i / 8) * r * 0.36, Math.sin(TAU * i / 8) * r * 0.36, s * w * 0.12] }, 6, 'z'));
  return { tyre, hub: merge([hubA, hubB, ...bolts]) };
}

export function build(renderer, api) {
  const g = new THREE.Group(); g.name = 'gear'; api.group.add(g);
  const rubber = M.std(0x151516, 0.88, 0), hubMat = M.std(0xc9cbcc, 0.35, 0.9), strutMat = M.std(0xd6d4ce, 0.42, 0.2), chrome = M.std(0xe6e8ea, 0.08, 1), dark = M.std(0x2a2c2e, 0.5, 0.8);
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x6f7445, roughness: 0.7, metalness: 0.1, side: THREE.DoubleSide });
  const doorOut = M.std(0x858a90, 0.46, 0), doorIn = M.std(0x6f7445, 0.7, 0.1), hose = M.std(0x121212, 0.6, 0.3);
  const units = [];
  for (const b of bayRects()) {
    const isNose = b.name === 'nose';
    const yb0 = yBot(b.x, b.z); let top = 9; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) top = Math.min(top, yTop(b.x + (i / 6 - 0.5) * b.w, b.z + (j / 6 - 0.5) * b.h));
    const depth = isNose ? 0.55 : Math.min(0.42, top - yb0 - 0.06);
    const yb = yBot(b.x, b.z);
    // bay walls follow the curved skin at the opening; flat ceiling
    const per = [], NPER = 16;
    for (let i = 0; i < NPER; i++) per.push([b.x - b.w / 2 + b.w * i / NPER, b.z - b.h / 2]);
    for (let i = 0; i < NPER; i++) per.push([b.x + b.w / 2, b.z - b.h / 2 + b.h * i / NPER]);
    for (let i = 0; i < NPER; i++) per.push([b.x + b.w / 2 - b.w * i / NPER, b.z + b.h / 2]);
    for (let i = 0; i < NPER; i++) per.push([b.x - b.w / 2, b.z + b.h / 2 - b.h * i / NPER]);
    const ceil = yb + depth;
    const wall = loft([per.map(([x, z]) => [x, yBot(x, z) - 0.004, z]), per.map(([x, z]) => [x, ceil, z]), per.map(([x, z]) => [b.x + (x - b.x) * 0.01, ceil, b.z + (z - b.z) * 0.01])], { closed: true });
    g.add(mesh(wall, bayMat, { cast: false }));
    const ribs = [];
    for (let i = 0; i < 6; i++) ribs.push(box(0.03, 0.07, b.h * 0.98, { p: [b.x - b.w / 2 + (i + 0.5) * b.w / 6, ceil - 0.035, b.z] }));
    ribs.push(tube([[b.x - b.w / 2, ceil - 0.06, b.z + b.h * 0.3], [b.x, ceil - 0.09, b.z + b.h * 0.35], [b.x + b.w / 2, ceil - 0.06, b.z + b.h * 0.3]], 0.015, { seg: 20, radial: 6 }));
    g.add(mesh(merge(ribs), M.std(0x5c6038, 0.7, 0.1), { cast: false }));
    // doors: two clamshell halves hinged on the long edges
    const doors = [];
    for (const s of [1, -1]) {
      const pivot = new THREE.Group(); pivot.position.set(b.x, yBot(b.x, b.z + s * b.h / 2), b.z + s * b.h / 2); g.add(pivot);
      const d = new THREE.Group(); pivot.add(d);
      const dg = rbox(b.w * 0.99, 0.022, b.h / 2 * 0.98, 0.008, { p: [0, 0, -s * b.h / 4] });
      d.add(mesh(dg, doorOut), mesh(put(dg, { p: [0, 0.014, 0], s: [0.96, 0.6, 0.94] }), doorIn));
      const stiff = []; for (let i = 0; i < 5; i++) stiff.push(box(0.03, 0.03, b.h / 2 * 0.8, { p: [-b.w / 2 + (i + 0.5) * b.w / 5, 0.03, -s * b.h / 4] }));
      d.add(mesh(merge(stiff), doorIn));
      doors.push({ pivot, s });
    }
    // leg
    const hingeX = isNose ? b.x + 0.35 : b.x + 0.55, hingeY = yb + depth * 0.6;
    const leg = new THREE.Group(); leg.position.set(hingeX, hingeY, b.z); g.add(leg);
    const r = isNose ? 0.27 : 0.4, w = isNose ? 0.15 : 0.3, len = hingeY - (GEAR.groundY + r);
    const parts = [], chromeParts = [], darkParts = [];
    parts.push(cyl(0.062, 0.07, len * 0.55, { p: [0, -len * 0.275, 0] }, 20, 'y'));
    chromeParts.push(cyl(0.04, 0.04, len * 0.5, { p: [0, -len * 0.74, 0] }, 20, 'y'));
    parts.push(cyl(0.075, 0.075, 0.07, { p: [0, -len * 0.55, 0] }, 20, 'y'), cyl(0.05, 0.05, isNose ? 0.5 : 0.36, { p: [0, 0, 0] }, 16, 'z'));
    // torque links
    darkParts.push(rbox(0.03, len * 0.26, 0.07, 0.01, { p: [-0.1, -len * 0.66, 0], r: [0, 0, 0.5] }), rbox(0.03, len * 0.26, 0.07, 0.01, { p: [-0.1, -len * 0.86, 0], r: [0, 0, -0.5] }));
    darkParts.push(cyl(0.016, 0.016, 0.1, { p: [-0.16, -len * 0.76, 0] }, 10, 'z'));
    // drag brace
    parts.push(cyl(0.028, 0.028, len * 0.75, { p: [isNose ? 0.3 : -0.32, -len * 0.3, 0], r: [0, 0, isNose ? 0.82 : -0.82] }, 12, 'y'));
    // brake line
    darkParts.push(tube([[0.05, -0.05, 0.06], [0.08, -len * 0.4, 0.08], [0.06, -len * 0.7, 0.07], [0.04, -len * 0.98, 0.09]], 0.008, { seg: 30, radial: 6 }));
    const wg = wheelGeo(r, w);
    const wheels = new THREE.Group(); wheels.position.set(0, -len, 0); leg.add(wheels);
    if (isNose) {
      parts.push(cyl(0.035, 0.035, 0.44, { p: [0, -len, 0] }, 14, 'z'));
      for (const s of [1, -1]) { const tw = new THREE.Group(); tw.position.z = s * 0.17; tw.add(mesh(wg.tyre, rubber), mesh(wg.hub, hubMat)); wheels.add(tw); }
      // landing light
      darkParts.push(cyl(0.06, 0.05, 0.07, { p: [0.09, -len * 0.42, 0] }, 16, 'x'));
      const lamp = mesh(new THREE.CircleGeometry(0.052, 20).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(40, 38, 32) }), { cast: false, recv: false }); lamp.position.set(0.127, -len * 0.42, 0); leg.add(lamp);
    } else {
      const s = Math.sign(b.z);
      parts.push(cyl(0.04, 0.04, 0.3, { p: [0, -len, s * 0.1] }, 14, 'z'));
      darkParts.push(cyl(r * 0.5, r * 0.5, 0.06, { p: [0, -len, s * 0.04] }, 24, 'z')); // brake pack
      const tw = new THREE.Group(); tw.position.z = s * 0.24; tw.add(mesh(wg.tyre, rubber), mesh(wg.hub, hubMat)); wheels.add(tw);
    }
    leg.add(mesh(merge(parts), strutMat), mesh(merge(chromeParts), chrome), mesh(merge(darkParts), dark));
    units.push({ leg, doors, isNose });
  }
  function update(t, { gear = 1 } = {}) {
    const k = clamp(gear);
    g.visible = true;
    for (const u of units) {
      const legK = sstep(0.15, 1, k), doorK = sstep(0, 0.35, k);
      u.leg.rotation.z = (1 - legK) * (u.isNose ? 1.5 : -1.5);
      u.leg.visible = k > 0.02;
      for (const d of u.doors) d.pivot.rotation.x = -d.s * doorK * 1.45;
    }
  }
  update(0, { gear: api.gear });
  return { update };
}
