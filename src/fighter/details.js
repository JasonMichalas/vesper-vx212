// Small parts: pitot probe, vanes, antennas, lights, static wicks, thruster ports, pylons.
import * as THREE from 'three';
import { xTE, xLE, yTop, yBot, HALF_SPAN, NOSE } from './shape.js';
import { put, merge, box, cyl, rbox, mesh, M } from '../core/geo.js';
import { lerp, TAU } from '../core/util.js';

function blade(len, h, th, sweep) {
  // swept antenna blade: extruded quad with rounded edges
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len - sweep * 0.55, h); s.lineTo(len - sweep - len * 0.38, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: th * 0.45, bevelSize: th * 0.45, bevelSegments: 2 });
  g.translate(-len / 2, 0, -th / 2); return g;
}

export function build(renderer, api) {
  const g = new THREE.Group(); g.name = 'details'; api.group.add(g);
  const steel = M.std(0xb9bcc0, 0.22, 1), dark = M.std(0x202123, 0.5, 0.7), white = M.std(0xdedcd6, 0.42, 0), grey = M.std(0x858a90, 0.46, 0), orange = M.std(0xc2451a, 0.45, 0);
  const st = [], dk = [], wh = [], gy = [], og = [];
  // pitot probe with a stepped collar
  st.push(cyl(0.03, 0.012, 1.25, { p: [NOSE + 0.5, yTop(NOSE - 0.1, 0) - 0.02, 0] }, 16), cyl(0.012, 0.004, 0.3, { p: [NOSE + 1.27, yTop(NOSE - 0.1, 0) - 0.02, 0] }, 12));
  dk.push(cyl(0.04, 0.034, 0.1, { p: [NOSE - 0.04, yTop(NOSE - 0.1, 0) - 0.02, 0] }, 16));
  // angle-of-attack vanes and temperature probe on the forebody
  for (const s of [1, -1]) {
    const x = 7.2, z = s * 0.34, y = yTop(x, z);
    st.push(put(blade(0.16, 0.05, 0.006, 0.08), { p: [x, y + 0.035, z + s * 0.03], r: [s * 1.1, 0, 0] }), cyl(0.018, 0.018, 0.025, { p: [x, y + 0.01, z] }, 12, 'y'));
    dk.push(cyl(0.012, 0.012, 0.09, { p: [6.3, yTop(6.3, s * 0.5) + 0.04, s * 0.5] }, 8, 'y'));
  }
  // antennas: dorsal blades, ventral blades, GPS dome
  wh.push(put(blade(0.42, 0.34, 0.016, 0.2), { p: [1.5, yTop(1.5, 0) - 0.02, 0] }));
  wh.push(put(blade(0.3, 0.22, 0.014, 0.15), { p: [-3.2, yTop(-3.2, 0) - 0.02, 0] }));
  gy.push(put(blade(0.4, 0.3, 0.016, 0.2), { p: [3.0, yBot(3.0, 0) + 0.02, 0], r: [Math.PI, 0, 0] }), put(blade(0.3, 0.2, 0.014, 0.15), { p: [-4.2, yBot(-4.2, 0) + 0.02, 0], r: [Math.PI, 0, 0] }));
  wh.push(put(new THREE.SphereGeometry(0.09, 20, 10, 0, TAU, 0, Math.PI / 2), { p: [0.2, yTop(0.2, 0) - 0.01, 0], s: [1.6, 0.5, 1] }));
  // static wicks on the trailing edges
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const z = s * lerp(1.7, 5.4, i / 6), x = xTE(z); dk.push(cyl(0.006, 0.003, 0.26, { p: [x - 0.12, yTop(x + 0.02, z) - 0.005, z] }, 6)); }
  // reaction-control thruster quads beside the nose and at the wing tips
  const rcs = (x, y, z, ry) => { dk.push(put(new THREE.CylinderGeometry(0.03, 0.045, 0.05, 14, 1, true), { p: [x, y, z], r: [0, 0, ry] })); st.push(put(new THREE.CylinderGeometry(0.047, 0.05, 0.012, 14), { p: [x, y, z], r: [0, 0, ry] })); };
  for (const s of [1, -1]) {
    for (const dx of [0, 0.13, 0.26]) rcs(7.9 - dx, yTop(7.9 - dx, s * 0.12) + 0.012, s * 0.12, 0);
    for (const dx of [0, 0.14]) rcs(-6.0 - dx, yTop(-6.0 - dx, s * 5.3) + 0.012, s * 5.3, 0);
    for (const dx of [0, 0.14]) rcs(-6.0 - dx, yBot(-6.0 - dx, s * 5.3) - 0.012, s * 5.3, Math.PI);
  }
  // under-wing pylons and actuator canoes
  for (const s of [1, -1]) {
    for (const [x, z] of [[-1.6, 3.9], [-3.2, 4.7]]) { const y = yBot(x, s * z); gy.push(put(new THREE.SphereGeometry(1, 20, 12), { p: [x, y - 0.03, s * z], s: [0.75, 0.13, 0.04] })); dk.push(rbox(0.8, 0.03, 0.05, 0.012, { p: [x - 0.03, y - 0.165, s * z] })); }
    for (const z of [2.0, 3.45, 4.8]) { const x = xTE(s * z) + 0.75; gy.push(put(new THREE.SphereGeometry(1, 16, 10), { p: [x, yBot(x, s * z) - 0.015, s * z], s: [0.62, 0.075, 0.07] })); }
    // wing-tip rails
    og.push(cyl(0.035, 0.03, 1.5, { p: [lerp(xLE(HALF_SPAN), xTE(HALF_SPAN), 0.5) + 0.1, yTop(-6, s * HALF_SPAN) + 0.0, s * (HALF_SPAN + 0.02)] }, 14));
    og.push(put(new THREE.SphereGeometry(0.035, 12, 8), { p: [lerp(xLE(HALF_SPAN), xTE(HALF_SPAN), 0.5) + 0.85, yTop(-6, s * HALF_SPAN), s * (HALF_SPAN + 0.02)], s: [3, 1, 1] }));
  }
  // tail sting between the nozzles
  wh.push(cyl(0.07, 0.03, 0.7, { p: [-8.95, yTop(-8.5, 0) - 0.07, 0] }, 14));
  g.add(mesh(merge(st), steel), mesh(merge(dk), dark), mesh(merge(wh), white), mesh(merge(gy), grey), mesh(merge(og), orange));

  // lights: nav (red left / green right), strobes, beacon — emissive spheres under small glass caps
  const lights = [];
  const lamp = (p, color, kind, r = 0.03) => {
    const m = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const s = mesh(new THREE.SphereGeometry(r, 12, 10), m, { cast: false, recv: false }); s.position.set(...p); g.add(s);
    const cap = mesh(new THREE.SphereGeometry(r * 1.7, 14, 10), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.05, thickness: 0.01, ior: 1.45 }), { cast: false, recv: false }); cap.position.set(...p); cap.scale.set(1.5, 0.8, 1); g.add(cap);
    lights.push({ m, color: new THREE.Color(color), kind });
  };
  const tipX = lerp(xLE(HALF_SPAN), xTE(HALF_SPAN), 0.12);
  lamp([tipX, yTop(tipX - 0.2, HALF_SPAN - 0.1) + 0.02, HALF_SPAN - 0.06], 0x20ff50, 'nav');
  lamp([tipX, yTop(tipX - 0.2, HALF_SPAN - 0.1) + 0.02, -(HALF_SPAN - 0.06)], 0xff2010, 'nav');
  lamp([-1.2, yTop(-1.2, 0) + 0.015, 0], 0xff2a18, 'beacon', 0.035);
  lamp([1.0, yBot(1.0, 0) - 0.02, 0], 0xff2a18, 'beacon', 0.035);
  lamp([-8.4, yTop(-8.4, 0) + 0.02, 0], 0xffffff, 'strobe', 0.028);
  return {
    update(t) {
      for (const l of lights) {
        let k = 6;
        if (l.kind === 'beacon') k = 0.3 + 30 * Math.pow(Math.max(0, Math.sin(t * TAU / 1.1)), 12);
        if (l.kind === 'strobe') k = ((t % 1.4) < 0.06 || ((t + 0.18) % 1.4) < 0.06) ? 80 : 0.2;
        l.m.color.copy(l.color).multiplyScalar(k);
      }
    },
  };
}
