// Pilot figure: pressure suit, survival vest, harness, helmet with gold visor and mask.
import * as THREE from 'three';
import { loft, put, merge, cyl, tube, rbox, mesh, M } from '../core/geo.js';
import { TAU, lerp } from '../core/util.js';

export function buildPilot({ helmetMap }) {
  const pilot = new THREE.Group();
  const suitMat = M.std(0xb4511c, 0.82, 0), vestMat = M.std(0x16223a, 0.75, 0), glove = M.std(0x161718, 0.7, 0), boot = M.std(0x101112, 0.6, 0);
  const steel = M.std(0xb9bcc0, 0.25, 1), strap = M.std(0x9a9274, 0.85, 0), orange = M.std(0xc2451a, 0.5, 0), dark = M.std(0x17181a, 0.55, 0.6);
  const ell = (y, d, w, xo = 0) => { const r = []; for (let i = 0; i < 28; i++) { const a = TAU * i / 28; r.push([xo + Math.cos(a) * d * (Math.cos(a) > 0 ? 1.08 : 0.92), y, Math.sin(a) * w]); } return r; };
  const torso = loft([ell(-0.04, 0.02, 0.03), ell(0, 0.12, 0.185), ell(0.1, 0.118, 0.175), ell(0.2, 0.108, 0.16), ell(0.3, 0.122, 0.178, 0.01), ell(0.4, 0.13, 0.2, 0.012), ell(0.47, 0.118, 0.212, 0.005), ell(0.52, 0.09, 0.15), ell(0.555, 0.066, 0.07), ell(0.62, 0.06, 0.06)], { closed: true, flip: true });
  pilot.add(mesh(torso, suitMat));
  // survival vest with chest pack, regulator and buckle
  const vest = loft([ell(0.19, 0.116, 0.168), ell(0.3, 0.131, 0.186, 0.01), ell(0.4, 0.139, 0.208, 0.012), ell(0.455, 0.128, 0.2, 0.006)], { closed: true, flip: true });
  pilot.add(mesh(vest, vestMat));
  pilot.add(mesh(merge([rbox(0.06, 0.1, 0.13, 0.015, { p: [0.15, 0.3, -0.07] }), rbox(0.05, 0.07, 0.07, 0.012, { p: [0.15, 0.33, 0.09] }), rbox(0.03, 0.05, 0.09, 0.01, { p: [0.14, 0.2, 0] })]), vestMat));
  pilot.add(mesh(merge([cyl(0.028, 0.028, 0.03, { p: [0.165, 0.4, 0.045] }, 16, 'x'), cyl(0.036, 0.036, 0.018, { p: [0.156, 0.245, 0] }, 16, 'x'), rbox(0.012, 0.02, 0.05, 0.004, { p: [0.184, 0.3, -0.07] })]), steel));
  // limbs as jointed tapered segments
  const limb = (pts, r0, r1, mat) => {
    const gs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const A = new THREE.Vector3(...pts[i]), B = new THREE.Vector3(...pts[i + 1]), d = B.clone().sub(A), L = d.length();
      const ra = lerp(r0, r1, i / (pts.length - 1)), rb = lerp(r0, r1, (i + 1) / (pts.length - 1));
      const c = new THREE.CylinderGeometry(rb, ra, L, 14, 1); c.translate(0, L / 2, 0);
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); c.translate(A.x, A.y, A.z);
      gs.push(c, new THREE.SphereGeometry(ra * 1.04, 12, 10).translate(A.x, A.y, A.z));
      if (i === pts.length - 2) gs.push(new THREE.SphereGeometry(rb * 1.04, 12, 10).translate(B.x, B.y, B.z));
    }
    return mesh(merge(gs), mat);
  };
  // right hand on the side stick (z > 0), left hand on the throttle (z < 0)
  pilot.add(limb([[0.0, 0.46, 0.215], [0.1, 0.25, 0.29], [0.36, 0.2, 0.27]], 0.072, 0.045, suitMat));
  pilot.add(limb([[0.0, 0.46, -0.215], [0.08, 0.24, -0.3], [0.34, 0.2, -0.33]], 0.072, 0.045, suitMat));
  pilot.add(mesh(merge([put(new THREE.SphereGeometry(0.05, 14, 10), { p: [0.41, 0.2, 0.27], s: [1.35, 0.9, 1] }), put(new THREE.SphereGeometry(0.05, 14, 10), { p: [0.39, 0.2, -0.33], s: [1.35, 0.9, 1] }),
    cyl(0.048, 0.05, 0.05, { p: [0.34, 0.2, 0.27] }, 14, 'x'), cyl(0.048, 0.05, 0.05, { p: [0.32, 0.2, -0.33] }, 14, 'x')]), glove));
  for (const sgn of [1, -1]) {
    pilot.add(limb([[0.02, 0.0, sgn * 0.1], [0.42, 0.08, sgn * 0.13], [0.72, -0.3, sgn * 0.12]], 0.092, 0.058, suitMat));
    pilot.add(mesh(rbox(0.26, 0.09, 0.1, 0.03, { p: [0.8, -0.36, sgn * 0.12], r: [0, 0, 0.5] }), boot));
    pilot.add(mesh(new THREE.TorusGeometry(0.068, 0.012, 6, 20).rotateY(Math.PI / 2).rotateZ(-0.9).translate(0.6, -0.14, sgn * 0.125), strap));
  }
  pilot.add(mesh(merge([cyl(0.02, 0.024, 0.16, { p: [0.4, 0.12, 0.27] }, 12, 'y'), rbox(0.1, 0.05, 0.05, 0.015, { p: [0.38, 0.14, -0.33] })]), dark));
  // harness
  const hn = [];
  for (const sgn of [1, -1]) {
    hn.push(tube([[-0.11, 0.5, sgn * 0.11], [0.02, 0.535, sgn * 0.115], [0.135, 0.42, sgn * 0.1], [0.15, 0.3, sgn * 0.07], [0.14, 0.12, sgn * 0.03]], 0.02, { seg: 40, radial: 6 }));
    hn.push(tube([[0.1, 0.06, sgn * 0.2], [0.14, 0.08, sgn * 0.1], [0.145, 0.1, 0]], 0.02, { seg: 16, radial: 6 }));
  }
  pilot.add(mesh(merge(hn), strap));
  pilot.add(mesh(merge([cyl(0.04, 0.04, 0.03, { p: [0.16, 0.1, 0] }, 18, 'x'), rbox(0.02, 0.035, 0.05, 0.006, { p: [0.03, 0.53, 0.115] }), rbox(0.02, 0.035, 0.05, 0.006, { p: [0.03, 0.53, -0.115] })]), steel));
  // helmet
  const head = new THREE.Group(); head.position.set(0.02, 0.76, 0); head.rotation.z = -0.16; pilot.add(head);
  head.add(mesh(cyl(0.105, 0.112, 0.05, { p: [-0.005, -0.165, 0] }, 32, 'y'), steel));
  head.add(mesh(new THREE.TorusGeometry(0.112, 0.008, 8, 36).rotateX(Math.PI / 2).translate(-0.005, -0.145, 0), orange));
  const shell = { roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.1 };
  const hel = new THREE.SphereGeometry(0.155, 56, 40); hel.scale(1.1, 1.03, 0.98);
  const helmet = mesh(hel, new THREE.MeshPhysicalMaterial({ map: helmetMap, ...shell })); helmet.rotation.y = Math.PI; head.add(helmet);
  const brow = new THREE.SphereGeometry(0.162, 40, 10, -Math.PI * 0.46, Math.PI * 0.92, Math.PI * 0.2, Math.PI * 0.13); brow.scale(1.1, 1.03, 0.98); brow.rotateY(Math.PI);
  head.add(mesh(brow, new THREE.MeshPhysicalMaterial({ color: 0xe9e7e1, side: THREE.DoubleSide, ...shell })));
  const vis = new THREE.SphereGeometry(0.159, 48, 20, -Math.PI * 0.43, Math.PI * 0.86, Math.PI * 0.32, Math.PI * 0.27); vis.scale(1.1, 1.03, 0.98); vis.rotateY(Math.PI);
  head.add(mesh(vis, new THREE.MeshPhysicalMaterial({ color: 0xc98a2c, roughness: 0.05, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, side: THREE.DoubleSide })));
  head.add(mesh(merge([
    put(new THREE.SphereGeometry(0.072, 24, 16), { p: [0.128, -0.085, 0], s: [0.95, 0.85, 1.05] }),
    cyl(0.03, 0.038, 0.05, { p: [0.19, -0.1, 0] }, 18, 'x'), cyl(0.02, 0.02, 0.03, { p: [0.15, -0.1, 0.07] }, 12, 'z'), cyl(0.02, 0.02, 0.03, { p: [0.15, -0.1, -0.07] }, 12, 'z'),
    cyl(0.03, 0.03, 0.022, { p: [0.01, 0.02, 0.153] }, 16, 'z'), cyl(0.03, 0.03, 0.022, { p: [0.01, 0.02, -0.153] }, 16, 'z'),
    tube([[0.06, -0.06, 0.14], [0.1, -0.1, 0.1], [0.13, -0.11, 0.06]], 0.012, { seg: 12, radial: 6 }), tube([[0.06, -0.06, -0.14], [0.1, -0.1, -0.1], [0.13, -0.11, -0.06]], 0.012, { seg: 12, radial: 6 }),
  ]), M.std(0x1b1c1e, 0.55, 0.2)));
  head.add(mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 18).rotateY(Math.PI / 2).translate(0.216, -0.1, 0), steel));
  // ribbed oxygen hose from the mask to the chest regulator
  const hose = tube([[0.215, 0.655, 0.0], [0.25, 0.56, 0.03], [0.23, 0.47, 0.05], [0.185, 0.41, 0.047]], 0.022, { seg: 80, radial: 10 });
  const p = hose.attributes.position, nrm = hose.attributes.normal, uvA = hose.attributes.uv;
  for (let i = 0; i < p.count; i++) { const k = 0.003 * Math.sin(uvA.getX(i) * 150); p.setXYZ(i, p.getX(i) + nrm.getX(i) * k, p.getY(i) + nrm.getY(i) * k, p.getZ(i) + nrm.getZ(i) * k); }
  hose.computeVertexNormals();
  pilot.add(mesh(hose, M.std(0x1a1b1c, 0.65, 0)));
  return pilot;
}
