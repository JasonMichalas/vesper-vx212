// Fleet kit: palette, coloured geometry bags, instancing manager and the
// world-projected "plated" material shared by the carrier and its escorts.
import * as THREE from 'three';

export const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const PAL = {
  white: [1, 1, 1],
  ivory: lin('#e4e0d4'), bone: lin('#c9c5b8'), light: lin('#aab0b6'), slate: lin('#5c6a7a'), blueGrey: lin('#3d4c60'),
  graphite: lin('#2b2f36'), dark: lin('#15171a'), black: lin('#08090a'),
  teal: lin('#128f93'), tealDark: lin('#0c5258'), orange: lin('#d8571d'), amber: lin('#e7a416'), navy: lin('#182a4a'), red: lin('#b3221a'),
  steel: lin('#aeb4ba'), steelDark: lin('#5e646b'), brass: lin('#c2954a'), copper: lin('#b5673d'), gun: lin('#3a3e45'),
};

// ---- coloured geometry bag -------------------------------------------------
const _nm = new THREE.Matrix3(), _v = new THREE.Vector3();
function xfArrays(pos, nor, m) {
  const p = new Float32Array(pos.length), n = new Float32Array(nor.length);
  _nm.getNormalMatrix(m);
  for (let i = 0; i < pos.length; i += 3) {
    _v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m); p[i] = _v.x; p[i + 1] = _v.y; p[i + 2] = _v.z;
    _v.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(_nm).normalize(); n[i] = _v.x; n[i + 1] = _v.y; n[i + 2] = _v.z;
  }
  return [p, n];
}
export class Bag {
  constructor() { this.slots = {}; }
  // geo: BufferGeometry; color: [r,g,b] linear; slot: material slot name; m: optional Matrix4
  add(geo, color = PAL.white, slot = 'paint', m) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    let pos = g.attributes.position.array, nor = g.attributes.normal.array;
    if (m) [pos, nor] = xfArrays(pos, nor, m);
    (this.slots[slot] ||= []).push({ pos, nor, color, tint: null });
    return this;
  }
  // merge another bag in, transformed, optionally recoloured by multiplying
  addBag(bag, m, tint) {
    for (const [slot, list] of Object.entries(bag.slots)) for (const it of list) {
      let pos = it.pos, nor = it.nor;
      if (m) [pos, nor] = xfArrays(pos, nor, m);
      const c = tint ? [it.color[0] * tint[0], it.color[1] * tint[1], it.color[2] * tint[2]] : it.color;
      (this.slots[slot] ||= []).push({ pos, nor, color: c });
    }
    return this;
  }
  // drop geometry: fn({slot, cx, cy, cz, minX, maxX}) is asked once per quad (pair of triangles); return false to remove
  cull(fn) {
    for (const [slot, list] of Object.entries(this.slots)) for (const it of list) {
      const p = it.pos, keepP = [], keepN = [];
      for (let o = 0; o < p.length; o += 18) {
        const n = Math.min(18, p.length - o); let cx = 0, cy = 0, cz = 0, mn = 1e9, mx = -1e9;
        for (let i = 0; i < n; i += 3) { cx += p[o + i]; cy += p[o + i + 1]; cz += p[o + i + 2]; mn = Math.min(mn, p[o + i]); mx = Math.max(mx, p[o + i]); }
        const k = 3 / n;
        if (fn({ slot, cx: cx * k, cy: cy * k, cz: cz * k, minX: mn, maxX: mx })) for (let i = 0; i < n; i++) { keepP.push(p[o + i]); keepN.push(it.nor[o + i]); }
      }
      it.pos = new Float32Array(keepP); it.nor = new Float32Array(keepN);
    }
    return this;
  }
  tris(slot) { let n = 0; for (const s of slot ? [slot] : Object.keys(this.slots)) for (const it of this.slots[s] || []) n += it.pos.length / 9; return n; }
  build(slot) {
    const list = this.slots[slot]; if (!list || !list.length) return null;
    let n = 0; for (const it of list) n += it.pos.length;
    const pos = new Float32Array(n), nor = new Float32Array(n), col = new Float32Array(n);
    let o = 0;
    for (const it of list) {
      pos.set(it.pos, o); nor.set(it.nor, o);
      const c = it.color; for (let i = 0; i < it.pos.length; i += 3) { col[o + i] = c[0]; col[o + i + 1] = c[1]; col[o + i + 2] = c[2]; }
      o += it.pos.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  // add every slot to a group as meshes
  meshes(mats, group, { cast = true, recv = true } = {}) {
    for (const slot of Object.keys(this.slots)) {
      const g = this.build(slot); if (!g) continue;
      const m = new THREE.Mesh(g, mats[slot]); m.name = 'static_' + slot;
      m.castShadow = cast && slot !== 'glow'; m.receiveShadow = recv && slot !== 'glow';
      group.add(m);
    }
  }
}

// ---- matrix helper ---------------------------------------------------------
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export function M4(p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  return new THREE.Matrix4().compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(s[0], s[1], s[2]));
}

// ---- instancing manager ----------------------------------------------------
export class Inst {
  constructor() { this.protos = {}; this.stack = [new THREE.Matrix4()]; }
  define(name, bag) { this.protos[name] = { bag, mats: [], cols: [], tinted: false }; return this; }
  push(m) { this.stack.push(new THREE.Matrix4().multiplyMatrices(this.stack[this.stack.length - 1], m)); }
  pop() { this.stack.pop(); }
  get top() { return this.stack[this.stack.length - 1]; }
  // place a prototype: p position, r euler (YXZ), s scale (number or [x,y,z]), color tint
  put(name, p, r, s, color) {
    const pr = this.protos[name]; if (!pr) throw new Error('no proto ' + name);
    const m = new THREE.Matrix4().multiplyMatrices(this.top, M4(p, r, s)); if (this.filter && !this.filter(m)) return;
    pr.mats.push(m);
    pr.cols.push(color || PAL.white); if (color) pr.tinted = true;
  }
  putM(name, m, color) {
    const pr = this.protos[name]; if (!pr) throw new Error('no proto ' + name);
    const mm = new THREE.Matrix4().multiplyMatrices(this.top, m); if (this.filter && !this.filter(mm)) return;
    pr.mats.push(mm); pr.cols.push(color || PAL.white); if (color) pr.tinted = true;
  }
  count() { let n = 0, t = 0; for (const pr of Object.values(this.protos)) { n += pr.mats.length; t += pr.mats.length * pr.bag.tris(); } return { instances: n, tris: t }; }
  build(mats, group) {
    const c = new THREE.Color();
    for (const [name, pr] of Object.entries(this.protos)) {
      if (!pr.mats.length) continue;
      for (const slot of Object.keys(pr.bag.slots)) {
        const g = pr.bag.build(slot); if (!g) continue;
        const im = new THREE.InstancedMesh(g, mats[slot], pr.mats.length);
        im.name = name + '_' + slot;
        for (let i = 0; i < pr.mats.length; i++) { im.setMatrixAt(i, pr.mats[i]); if (pr.tinted) im.setColorAt(i, c.setRGB(...pr.cols[i])); }
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.castShadow = slot !== 'glow' && !pr.noCast; im.receiveShadow = slot !== 'glow';
        im.computeBoundingSphere(); im.computeBoundingBox();
        group.add(im);
      }
    }
  }
}

// ---- world-projected plated material --------------------------------------
// UVs come from world position along the dominant normal axis, so every box,
// loft and instanced greeble gets the same texel density with no UV work, and
// a low-res "macro" texture adds per-plate colour variation at 4 m cells.
export function plated(tex, { tile = 32, macro = null, macroK = 1, color = 0xffffff, normalScale = 1, envI = 1, roughMul = 1, extra = {} } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.ormMap, metalnessMap: tex.ormMap, roughness: roughMul, metalness: 1, vertexColors: true, color, envMapIntensity: envI, ...extra });
  m.defines = { ...(m.defines || {}), IBL_DIFFUSE: '0.05' };
  m.normalScale.set(normalScale, normalScale);
  m.onBeforeCompile = sh => {
    sh.uniforms.uTile = { value: 1 / tile }; sh.uniforms.macroTex = { value: macro }; sh.uniforms.macroK = { value: macro ? macroK : 0 };
    sh.vertexShader = 'uniform float uTile; varying vec2 vMacroUv;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec4 wp = vec4(position, 1.0); vec3 wn = normal;
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
      #endif
      wp = modelMatrix * wp; wn = normalize(mat3(modelMatrix) * wn);
      vec3 an = abs(wn);
      vec2 puv = (an.y >= an.x * 0.999 && an.y >= an.z * 0.999) ? wp.xz : (an.x > an.z ? wp.zy : wp.xy);
      vMacroUv = (puv + vec2(512.0, 384.0)) / 1024.0;
      puv *= uTile;
      vMapUv = puv; vNormalMapUv = puv; vRoughnessMapUv = puv; vMetalnessMapUv = puv; }`);
    sh.fragmentShader = 'uniform sampler2D macroTex; uniform float macroK; varying vec2 vMacroUv;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= mix(vec3(1.0), texture2D(macroTex, vMacroUv).rgb, macroK);`);
  };
  m.customProgramCacheKey = () => 'plated';
  return m;
}

// ---- lofts with hard edges across, smooth along ----------------------------
// rings: array (stations) of arrays of [x,y,z]; returns non-indexed geometry.
export function strips(rings, { closed = true, flip = null, only = null, out = null } = {}) {
  const n = rings.length, m = rings[0].length, segs = closed ? m : m - 1;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
  const stripN = (j, i) => {
    const j1 = (j + 1) % m, i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
    A.set(...rings[i1][j]).add(C.set(...rings[i1][j1])).sub(B.set(...rings[i0][j])).sub(C.set(...rings[i0][j1]));
    B.set(...rings[i][j1]).sub(C.set(...rings[i][j]));
    return N.crossVectors(A, B);
  };
  if (flip === null && out) { const mid = Math.floor((n - 1) / 2); flip = stripN(0, mid).dot(new THREE.Vector3(...out)) < 0; }
  if (flip === null) {
    // orient away from the centroid (majority vote over the strips)
    const cen = new THREE.Vector3(); let cnt = 0;
    for (const r of rings) for (const p of r) { cen.x += p[0]; cen.y += p[1]; cen.z += p[2]; cnt++; }
    cen.multiplyScalar(1 / cnt);
    let vote = 0; const mid = Math.floor((n - 1) / 2), P = new THREE.Vector3();
    for (let j = 0; j < segs; j++) { const nn = stripN(j, mid).clone(); P.set(...rings[mid][j]).add(C.set(...rings[mid][(j + 1) % m])).multiplyScalar(0.5).sub(cen); vote += nn.dot(P); }
    flip = vote < 0;
  }
  const pos = [], nor = [];
  for (let j = 0; j < segs; j++) {
    if (only && !only(j)) continue;
    const j1 = (j + 1) % m;
    const ns = [];
    for (let i = 0; i < n; i++) {
      stripN(j, i); if (flip) N.negate();
      if (N.lengthSq() < 1e-12) N.set(0, 1, 0); N.normalize(); ns.push([N.x, N.y, N.z]);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = rings[i][j], b = rings[i][j1], c = rings[i + 1][j], d = rings[i + 1][j1];
      const tri = flip ? [[a, i], [b, i], [c, i + 1], [b, i], [d, i + 1], [c, i + 1]] : [[a, i], [c, i + 1], [b, i], [b, i], [c, i + 1], [d, i + 1]];
      for (const [p, k] of tri) { pos.push(p[0], p[1], p[2]); nor.push(ns[k][0], ns[k][1], ns[k][2]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
// flat cap for a planar ring of [x,y,z]; `out` = rough outward direction
export function cap(ring, out = [0, 1, 0]) {
  const o = new THREE.Vector3(...ring[0]), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 1; i < ring.length - 1; i++) { a.set(...ring[i]).sub(o); b.set(...ring[i + 1]).sub(o); n.add(new THREE.Vector3().crossVectors(a, b)); }
  n.normalize();
  const u = new THREE.Vector3(1, 0, 0); if (Math.abs(n.x) > 0.9) u.set(0, 1, 0);
  u.sub(n.clone().multiplyScalar(u.dot(n))).normalize(); const v = new THREE.Vector3().crossVectors(n, u);
  const pts2 = ring.map(p => { a.set(...p); return new THREE.Vector2(a.dot(u), a.dot(v)); });
  const tris = THREE.ShapeUtils.triangulateShape(pts2, []);
  if (n.dot(new THREE.Vector3(...out)) < 0) n.negate();
  const pos = [], nor = [], c = new THREE.Vector3();
  for (const t of tris) {
    a.set(...ring[t[1]]).sub(o.set(...ring[t[0]])); b.set(...ring[t[2]]).sub(o);
    const idx = c.crossVectors(a, b).dot(n) < 0 ? [t[0], t[2], t[1]] : t;
    for (const k of idx) { pos.push(...ring[k]); nor.push(n.x, n.y, n.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
// prism between two parallel-ish polygons given as [z,y] profiles at x0 and x1 (hard edges), with end caps
export function prismX(x0, prof0, x1, prof1, { caps = true } = {}) {
  const r0 = prof0.map(([z, y]) => [x0, y, z]), r1 = prof1.map(([z, y]) => [x1, y, z]);
  const parts = [strips([r0, r1])];
  if (caps) parts.push(cap(r0, [x0 < x1 ? -1 : 1, 0, 0]), cap(r1, [x0 < x1 ? 1 : -1, 0, 0]));
  return parts;
}
export function geoFromParts(parts) {
  let n = 0; for (const g of parts) n += g.attributes.position.count * 3;
  const pos = new Float32Array(n), nor = new Float32Array(n); let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

// closed solid between two rings of [x,y,z] (hard edges) with flat end caps
export function solid(r0, r1) {
  const c0 = [0, 0, 0], c1 = [0, 0, 0];
  for (const p of r0) for (let k = 0; k < 3; k++) c0[k] += p[k] / r0.length;
  for (const p of r1) for (let k = 0; k < 3; k++) c1[k] += p[k] / r1.length;
  const d = [c0[0] - c1[0], c0[1] - c1[1], c0[2] - c1[2]];
  return geoFromParts([strips([r0, r1]), cap(r0, d), cap(r1, [-d[0], -d[1], -d[2]])]);
}
// truncated-pyramid block: base rectangle x0..x1, z0..z1 at y0, top at y1 inset by ins = [x0, x1, z0, z1] (or a number)
export function block(x0, x1, z0, z1, y0, y1, ins = 0) {
  const i = typeof ins === 'number' ? [ins, ins, ins, ins] : ins;
  const b = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]];
  const t = [[x0 + i[0], y1, z0 + i[2]], [x1 - i[1], y1, z0 + i[2]], [x1 - i[1], y1, z1 - i[3]], [x0 + i[0], y1, z1 - i[3]]];
  return solid(b, t);
}
