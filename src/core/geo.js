// Geometry helpers: lofts, placed primitives, merging.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// rings: array of arrays of [x,y,z]; all rings same length. closed: wrap around each ring.
// uvFn(i, j, ringCount, ptCount) optional → [u,v]
export function loft(rings, { closed = true, flip = false, uvFn } = {}) {
  const n = rings.length, m = rings[0].length, mm = closed ? m + 1 : m;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < mm; j++) {
    const p = rings[i][j % m]; pos.push(p[0], p[1], p[2]);
    const t = uvFn ? uvFn(i, j, n, mm) : [i / (n - 1), j / (mm - 1)]; uv.push(t[0], t[1]);
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < mm - 1; j++) {
    const a = i * mm + j, b = a + 1, c = a + mm, d = c + 1;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // weld the seam normals for closed lofts
  g.computeVertexNormals();
  if (closed) {
    const nr = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      const a = i * mm, b = a + mm - 1;
      const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
      nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
    }
  }
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
// place a geometry: returns a transformed clone
export function put(geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  const g = geo.clone();
  _m.compose(_p.set(...p), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(...(typeof s === 'number' ? [s, s, s] : s)));
  g.applyMatrix4(_m);
  return g;
}
export function merge(list) {
  const clean = list.filter(Boolean).map(g => { const c = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k); if (!c.attributes.uv) c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2)); return c; });
  return mergeGeometries(clean, false);
}
export const box = (w, h, d, o = {}) => put(new THREE.BoxGeometry(w, h, d), o);
// cylinder along +x by default (axis: 'x'|'y'|'z')
export function cyl(r0, r1, len, o = {}, seg = 24, axis = 'x', open = false) {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open);
  if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
  return put(g, o);
}
export function tube(points, radius, { seg = 64, radial = 10, closed = false } = {}) {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'centripetal');
  return new THREE.TubeGeometry(c, seg, radius, radial, closed);
}
// rounded box via bevelled extrude (x,y profile, depth along z), centred
export function rbox(w, h, d, r = 0.02, o = {}) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const b = Math.min(r * 0.6, d * 0.3);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return put(g, o);
}
export function mesh(geo, mat, { cast = true, recv = true, name } = {}) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; if (name) m.name = name; return m;
}
export const M = {
  std: (color, rough = 0.5, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }),
  phys: (o) => new THREE.MeshPhysicalMaterial(o),
};
