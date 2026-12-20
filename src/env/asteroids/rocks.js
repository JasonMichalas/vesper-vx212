// Asteroids: displaced icospheres (lumps, cells, ridges, strata, craters, fracture planes, cleaves)
// and a triplanar rock material driven by a generated detail texture.
import * as THREE from 'three';
import { rng, clamp, sstep, lerp } from '../../core/util.js';
import { makeNoise } from './noise.js';

// ---------- indexed icosphere ----------
const icoCache = {};
export function icosphere(level) {
  if (icoCache[level]) return icoCache[level];
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1];
  for (let i = 0; i < v.length; i += 3) { const l = Math.hypot(v[i], v[i + 1], v[i + 2]); v[i] /= l; v[i + 1] /= l; v[i + 2] /= l; }
  let f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  for (let l = 0; l < level; l++) {
    const cache = new Map(), nf = [];
    const mid = (a, b) => {
      const k = a < b ? a * 4194304 + b : b * 4194304 + a;
      let m = cache.get(k); if (m !== undefined) return m;
      const x = v[a * 3] + v[b * 3], y = v[a * 3 + 1] + v[b * 3 + 1], z = v[a * 3 + 2] + v[b * 3 + 2], L = Math.hypot(x, y, z);
      m = v.length / 3; v.push(x / L, y / L, z / L); cache.set(k, m); return m;
    };
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i], b = f[i + 1], c = f[i + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      nf.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    f = nf;
  }
  return (icoCache[level] = { dirs: new Float32Array(v), index: new Uint32Array(f) });
}

const rdir = r => { const z = 1 - 2 * r(), a = 2 * Math.PI * r(), s = Math.sqrt(Math.max(0, 1 - z * z)); return [s * Math.cos(a), z, s * Math.sin(a)]; };

// ---------- rock shape ----------
// Returns { shape(dx,dy,dz) -> r (unit scale), attrs } ; attrs = [cavity, strataTone, fresh]
export function rockShape(o) {
  const { seed = 1, lumps = 0.26, cells = 0.1, ridge = 0.07, fine = 0.012, craters = 6, planes = 5, cleaves = 3, strata = 11, strataAmp = 0.014, craterMax = 0.42, plateau = null, elong = 0 } = o;
  const N = makeNoise(seed), r = rng(seed * 7919 + 13);
  const off = [r() * 40, r() * 40, r() * 40];
  const cr = [];
  for (let i = 0; i < craters; i++) { const d = rdir(r), a = 0.07 + (craterMax - 0.07) * Math.pow(r(), 2.6); cr.push([d[0], d[1], d[2], a, a * (0.22 + 0.14 * r())]); }
  const pl = [];
  for (let i = 0; i < planes; i++) { const d = rdir(r); pl.push([d[0], d[1], d[2], 0.7 + 0.24 * r()]); }
  if (plateau) pl.push([plateau.dir[0], plateau.dir[1], plateau.dir[2], plateau.h, 1]);
  const cl = [];
  for (let i = 0; i < cleaves; i++) { const d = rdir(r); cl.push([d[0], d[1], d[2], (r() - 0.5) * 0.9, 0.006 + 0.012 * r(), 0.03 + 0.05 * r()]); }
  const sa = rdir(r), el = rdir(r);
  const attrs = [0, 0, 0];
  const hsh = i => { const x = Math.sin(i * 127.1 + seed * 3.7) * 43758.5453; return x - Math.floor(x); };
  function shape(dx, dy, dz) {
    const x = dx * 1.15 + off[0], y = dy * 1.15 + off[1], z = dz * 1.15 + off[2];
    // warp the lookup direction a little so features do not follow the sphere
    const wx = N.n3(x * 1.7 + 5.2, y * 1.7, z * 1.7) * 0.16, wy = N.n3(x * 1.7, y * 1.7 + 9.4, z * 1.7) * 0.16, wz = N.n3(x * 1.7, y * 1.7, z * 1.7 + 3.3) * 0.16;
    const qx = x + wx, qy = y + wy, qz = z + wz;
    let R = 1 + lumps * N.fbm(qx, qy, qz, 4);
    if (elong) { const e = dx * el[0] + dy * el[1] + dz * el[2]; R *= 1 + elong * (e * e - 0.33); }
    let cav = 0, fresh = 0;
    // chunky cellular blocks with seams between them
    const w = N.worley(qx * 2.3, qy * 2.3, qz * 2.3);
    R += cells * (w[0] - 0.55) + cells * 0.5 * (w[2] - 0.5);
    const seam = 1 - sstep(0, 0.09, w[1] - w[0]);
    R -= 0.022 * seam; cav += 0.5 * seam;
    const w2 = N.worley(qx * 6.1 + 3, qy * 6.1, qz * 6.1);
    R += cells * 0.28 * (w2[0] - 0.5); const seam2 = 1 - sstep(0, 0.1, w2[1] - w2[0]); R -= 0.007 * seam2; cav += 0.25 * seam2;
    // ridged detail
    const rd = N.ridged(qx * 3.4, qy * 3.4, qz * 3.4, 5);
    R += ridge * (rd - 0.45);
    cav += 0.5 * clamp(0.4 - rd);
    R += fine * N.fbm(x * 21, y * 21, z * 21, 3) + fine * 0.3 * N.n3(x * 67, y * 67, z * 67);
    // strata: stacked ledges along one axis
    const sh = (dx * sa[0] + dy * sa[1] + dz * sa[2]) * R * strata + 0.9 * N.n3(x * 1.3, y * 1.3, z * 1.3);
    const li = Math.floor(sh), lf = sh - li, bl = sstep(0, 0.16, lf);
    R += strataAmp * (lerp(hsh(li - 1), hsh(li), bl) - 0.5) * 2;
    cav += 0.35 * (1 - sstep(0, 0.1, Math.min(lf, 1 - lf) * 2)) * 0.5;
    let tone = lerp(hsh(li + 40.5), hsh(li + 41.5), bl);
    // craters with raised, slightly irregular rims
    for (let i = 0; i < cr.length; i++) {
      const c = cr[i], dt = dx * c[0] + dy * c[1] + dz * c[2];
      if (dt < 0.2) continue;
      let u = Math.acos(Math.min(1, dt)) / c[3];
      if (u > 2.2) continue;
      u *= 1 + 0.14 * N.n3(x * 4 + i, y * 4, z * 4);
      const dep = c[4];
      if (u < 1) { R += dep * (u * u - 1) * (0.9 + 0.1 * u); cav += 0.55 * (1 - u * u); }
      R += 0.3 * dep * Math.exp(-(u - 1) * (u - 1) / 0.035) * (u < 1 ? 0.6 : 1);
      if (u > 1) R += 0.05 * dep * Math.exp(-(u - 1) * 2.5) * N.n3(x * 13, y * 13, z * 13); // ejecta roughness
    }
    // cleaves: narrow deep cracks along warped planes
    for (let i = 0; i < cl.length; i++) {
      const c = cl[i];
      const g = dx * c[0] + dy * c[1] + dz * c[2] - c[3] + 0.11 * N.fbm(x * 2.2 + i * 3, y * 2.2, z * 2.2, 3);
      const e = Math.exp(-(g * g) / (c[4] * c[4]));
      R -= c[5] * e; cav += 0.9 * e;
    }
    // fracture planes: flat cut faces
    for (let i = 0; i < pl.length; i++) {
      const p = pl[i], dn = dx * p[0] + dy * p[1] + dz * p[2];
      if (dn <= 0.05) continue;
      const h = p[3] * (p[4] ? 1 + 0.004 * N.fbm(x * 9, y * 9, z * 9, 3) : 1 + 0.016 * N.fbm(x * 7 + i, y * 7, z * 7, 3) + 0.01 * (hsh(Math.floor(sh) + i * 9) - 0.5));
      const tc = h / dn;
      if (tc < R) { fresh = Math.max(fresh, sstep(0, 0.03, R - tc)); cav *= 1 - sstep(0, 0.04, R - tc) * 0.8; R = tc; }
    }
    attrs[0] = cav; attrs[1] = tone; attrs[2] = fresh;
    return R;
  }
  return { shape, attrs };
}

// Build one rock geometry. radius in metres; scale stretches it into an ellipsoid.
export function buildRock(o) {
  const { level = 5, radius = 1, scale = [1, 1, 1] } = o;
  const ico = icosphere(level), n = ico.dirs.length / 3, dirs = ico.dirs, index = ico.index;
  const { shape, attrs } = rockShape(o);
  const pos = new Float32Array(n * 3), rk = new Float32Array(n * 3), rad = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dx = dirs[i * 3], dy = dirs[i * 3 + 1], dz = dirs[i * 3 + 2];
    const R = shape(dx, dy, dz); rad[i] = R;
    rk[i * 3] = attrs[0]; rk[i * 3 + 1] = attrs[1]; rk[i * 3 + 2] = attrs[2];
  }
  // concavity at two scales from repeated neighbour averaging of the radius
  const cnt = new Float32Array(n);
  for (let i = 0; i < index.length; i += 3) { cnt[index[i]] += 2; cnt[index[i + 1]] += 2; cnt[index[i + 2]] += 2; }
  let cur = rad.slice(), tmp = new Float32Array(n);
  const smooth = iters => {
    for (let k = 0; k < iters; k++) {
      tmp.fill(0);
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i], b = index[i + 1], c = index[i + 2];
        tmp[a] += cur[b] + cur[c]; tmp[b] += cur[a] + cur[c]; tmp[c] += cur[a] + cur[b];
      }
      for (let i = 0; i < n; i++) tmp[i] /= cnt[i];
      const s = cur; cur = tmp; tmp = s;
    }
  };
  const it1 = Math.max(1, level - 2), it2 = Math.max(2, (level - 1) * 4);
  smooth(it1); const s1 = cur.slice(); smooth(it2);
  for (let i = 0; i < n; i++) {
    const c1 = clamp((s1[i] - rad[i]) * 60), c2 = clamp((cur[i] - rad[i]) * 14);
    const ao = clamp(1 - 0.55 * c1 - 0.6 * c2 - 0.45 * clamp(rk[i * 3]));
    rk[i * 3] = ao;
    pos[i * 3] = dirs[i * 3] * rad[i] * radius * scale[0]; pos[i * 3 + 1] = dirs[i * 3 + 1] * rad[i] * radius * scale[1]; pos[i * 3 + 2] = dirs[i * 3 + 2] * rad[i] * radius * scale[2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('rk', new THREE.BufferAttribute(rk, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere(); g.computeBoundingBox();
  // surface point (local) along a direction
  const surface = d => { const l = Math.hypot(d[0], d[1], d[2]), x = d[0] / l, y = d[1] / l, z = d[2] / l; const R = shape(x, y, z) * radius; return new THREE.Vector3(x * R * scale[0], y * R * scale[1], z * R * scale[2]); };
  return { geometry: g, surface };
}

// ---------- detail texture: RG normal, B height, A crack mask (tileable) ----------
let detailTex;
export function rockDetailTexture(renderer, size = 1024) {
  if (detailTex) return detailTex;
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { px: { value: 1 / size } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      precision highp float; varying vec2 vUv; uniform float px;
      vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
        float a = h21(mod(i, per)), b = h21(mod(i + vec2(1,0), per)), c = h21(mod(i + vec2(0,1), per)), d = h21(mod(i + vec2(1,1), per));
        return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
      float fbm(vec2 p, float per){ float a = .5, s = 0.; for(int i=0;i<6;i++){ s += a * vn(p, per); p = p*2. + 7.3; per *= 2.; a *= .5; } return s; }
      float rdg(vec2 p, float per){ float a = .5, s = 0., pr = 1.; for(int i=0;i<7;i++){ float v = 1. - abs(2.*vn(p, per) - 1.); v *= v; s += a*v*pr; pr = v; p = p*2. + 3.1; per *= 2.; a *= .55; } return s; }
      vec3 wor(vec2 p, float per){ vec2 i = floor(p); float f1 = 9., f2 = 9., id = 0.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c = i + vec2(x,y); vec2 h = h22(mod(c, per) + 0.5); float d = length(c + h - p); if(d < f1){ f2 = f1; f1 = d; id = h.x; } else if(d < f2) f2 = d; }
        return vec3(f1, f2, id); }
      vec2 H(vec2 uv){
        vec2 p = uv * 8.;
        vec2 wp = p + 0.45 * vec2(fbm(p + 3.1, 8.), fbm(p + 11.7, 8.)) + 0.08 * vec2(fbm(p*4. + 1.3, 32.), fbm(p*4. + 5.9, 32.));
        float h = rdg(wp, 8.) * 0.62 + fbm(p * 2., 16.) * 0.2;
        vec3 w = wor(wp, 8.); float c1 = 1. - smoothstep(0.0, 0.075, w.y - w.x);
        vec3 w2 = wor(wp * 3., 24.); float c2 = 1. - smoothstep(0.0, 0.07, w2.y - w2.x);
        vec3 w4 = wor(wp * 9., 72.); float c4 = 1. - smoothstep(0.0, 0.1, w4.y - w4.x);
        float cm = smoothstep(0.38, 0.62, fbm(p * 0.5 + 9.1, 4.));                  // cracks come and go
        h += (w.z - 0.5) * 0.2 + (w2.z - 0.5) * 0.1 + (w4.z - 0.5) * 0.035;      // fractured blocks at three sizes
        c1 *= 0.35 + 0.65 * cm; c2 *= 0.2 + 0.8 * cm; c4 *= cm;
        h -= c1 * 0.2 + c2 * 0.12 + c4 * 0.05;
        vec3 w3 = wor(p * 5. + 2.7, 40.); float rr = 0.12 + 0.3 * w3.z, x = w3.x / rr;   // pits
        float gate = step(0.45, fract(w3.z * 7.3));
        h += gate * (x < 1. ? (x*x - 1.) * 0.2 * rr / 0.3 : 0.0) + gate * 0.05 * exp(-(x-1.)*(x-1.)/0.03) * rr / 0.3;
        h += (vn(p * 32., 256.) - 0.5) * 0.05 + (vn(p * 96., 768.) - 0.5) * 0.03;
        return vec2(h, max(c1, max(c2 * 0.75, c4 * 0.35)));
      }
      void main(){
        vec2 a = H(vUv); float e = px;
        float hx = H(vUv + vec2(e, 0.)).x - H(vUv - vec2(e, 0.)).x, hy = H(vUv + vec2(0., e)).x - H(vUv - vec2(0., e)).x;
        vec3 n = normalize(vec3(-hx, -hy, 2. * e * 26.));
        gl_FragColor = vec4(n.xy * 0.5 + 0.5, clamp(a.x * 0.9 + 0.25, 0., 1.), a.y);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(prev);
  rt.texture.anisotropy = 8;
  mat.dispose(); quad.geometry.dispose();
  return (detailTex = rt.texture);
}

// ---------- tileable 3D noise volume (RGBA: two fbm, billow, fine) ----------
let volTex;
export function noiseVolume(size = 64) {
  if (volTex) return volTex;
  const r = rng(90210), data = new Uint8Array(size * size * size * 4);
  const lat = (per) => { const a = new Float32Array(per * per * per); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const samp = (a, per, x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const x0 = xi % per, x1 = (xi + 1) % per, y0 = (yi % per) * per, y1 = ((yi + 1) % per) * per, z0 = (zi % per) * per * per, z1 = ((zi + 1) % per) * per * per;
    const a00 = a[x0 + y0 + z0] + (a[x1 + y0 + z0] - a[x0 + y0 + z0]) * u, a10 = a[x0 + y1 + z0] + (a[x1 + y1 + z0] - a[x0 + y1 + z0]) * u;
    const a01 = a[x0 + y0 + z1] + (a[x1 + y0 + z1] - a[x0 + y0 + z1]) * u, a11 = a[x0 + y1 + z1] + (a[x1 + y1 + z1] - a[x0 + y1 + z1]) * u;
    const b0 = a00 + (a10 - a00) * v, b1 = a01 + (a11 - a01) * v; return b0 + (b1 - b0) * w;
  };
  const sets = [0, 1, 2].map(() => [4, 8, 16, 32].map(p => lat(p)));
  const pers = [4, 8, 16, 32];
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (z * size * size + y * size + x) * 4;
    for (let c = 0; c < 3; c++) {
      let s = 0, a = 0.5, nrm = 0;
      for (let o = 0; o < 4; o++) { let v = samp(sets[c][o], pers[o], x * pers[o] / size, y * pers[o] / size, z * pers[o] / size); if (c === 2) v = 1 - Math.abs(2 * v - 1); s += a * v; nrm += a; a *= 0.5; }
      data[i + c] = clamp((s / nrm - 0.5) * 1.7 + 0.5) * 255;
    }
    data[i + 3] = 255 * samp(sets[0][3], 32, x * 32 / size + 0.5, y * 32 / size + 0.5, z * 32 / size + 0.5);
  }
  const t = new THREE.Data3DTexture(data, size, size, size);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (volTex = t);
}

// ---------- material ----------
export function rockMaterial(renderer, { inst = [0, 0, 0, 1], env = 0.22, tint = [1, 1, 1] } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: env });
  m.defines = { IBL_DIFFUSE: '0.0' };
  const U = { rkTex: { value: rockDetailTexture(renderer) }, rkVol: { value: noiseVolume() }, uInst: { value: new THREE.Vector4(...inst) }, rkTint: { value: new THREE.Vector3(...tint) } };
  m.userData.U = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `attribute vec3 rk;
      #ifdef USE_INSTANCING
      attribute vec4 aInst;
      #endif
      uniform vec4 uInst; varying vec3 vRP; varying vec3 vRN; varying vec3 vRK; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;
      ` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 rin = uInst;
      mat3 rm = mat3(modelViewMatrix);
      #ifdef USE_INSTANCING
      rin = aInst; rm = rm * mat3(instanceMatrix);
      #endif
      vRP = position * rin.w + rin.xyz; vRN = normal; vRK = rk;
      rm[0] = normalize(rm[0]); rm[1] = normalize(rm[1]); rm[2] = normalize(rm[2]);
      vM0 = rm[0]; vM1 = rm[1]; vM2 = rm[2];`);
    sh.fragmentShader = `uniform sampler2D rkTex; uniform highp sampler3D rkVol; uniform vec3 rkTint;
      varying vec3 vRP; varying vec3 vRN; varying vec3 vRK; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;
      // one triplanar layer: returns height (x), crack (y); adds the object-space normal offset to nacc
      vec2 rkLayer(vec3 p, vec3 w, vec3 sg, float k, inout vec3 nacc){
        vec4 tx = texture2D(rkTex, vec2(-sg.x * p.z, p.y));
        vec4 ty = texture2D(rkTex, vec2(sg.y * p.x, -p.z));
        vec4 tz = texture2D(rkTex, vec2(sg.z * p.x, p.y));
        vec2 nx = tx.xy * 2. - 1., ny = ty.xy * 2. - 1., nz = tz.xy * 2. - 1.;
        nacc += k * (w.x * vec3(0., nx.y, -sg.x * nx.x) + w.y * vec3(sg.y * ny.x, 0., -ny.y) + w.z * vec3(sg.z * nz.x, nz.y, 0.));
        return w.x * tx.zw + w.y * ty.zw + w.z * tz.zw;
      }
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `
        vec3 rN = normalize(vRN);
        vec3 rW = pow(abs(rN), vec3(5.0)); rW /= (rW.x + rW.y + rW.z);
        vec3 rS = sign(rN);
        vec3 rAcc = vec3(0.0);
        float rDist = length(vViewPosition);
        vec2 l0 = rkLayer(vRP / 230.0 + 0.37, rW, rS, 0.55, rAcc);
        vec2 l1 = rkLayer(vRP / 47.0, rW, rS, 0.9, rAcc);
        vec2 l2 = rkLayer(vRP / 9.3 + 0.21, rW, rS, 1.25, rAcc);
        float rFade = 1.0 - smoothstep(80.0, 500.0, rDist);
        vec2 l3 = rkLayer(vRP / 1.9 + 0.63, rW, rS, 1.2 * rFade, rAcc);
        float rFade2 = 1.0 - smoothstep(12.0, 70.0, rDist);
        vec2 l4 = rkLayer(vRP / 0.37 + 0.11, rW, rS, 0.9 * rFade2, rAcc);
        l3 = mix(l3, 0.6 * l3 + 0.4 * l4, rFade2);
        vec4 rLo = texture(rkVol, vRP / 640.0 + 0.13), rMd = texture(rkVol, vRP / 95.0);
        float rAO = vRK.r, rSt = vRK.g, rFr = vRK.b;
        float hh = l0.x * 0.3 + l1.x * 0.35 + l2.x * 0.25 + l3.x * 0.1;
        float crack = max(max(l0.y, l1.y), max(l2.y * 0.8, l3.y * 0.6 * rFade));
        // mineral palette: charcoal basalt, iron rust, ochre, slate violet
        float sel = clamp(rSt * 0.62 + rLo.r * 0.5 + (l0.x - 0.5) * 0.3 - 0.06, 0.0, 1.0);
        vec3 cA = vec3(0.060, 0.052, 0.052), cB = vec3(0.235, 0.092, 0.050), cC = vec3(0.300, 0.200, 0.110), cD = vec3(0.105, 0.098, 0.150);
        vec3 rc = mix(cA, cD, smoothstep(0.12, 0.34, sel));
        rc = mix(rc, cB, smoothstep(0.36, 0.56, sel));
        rc = mix(rc, cC, smoothstep(0.62, 0.86, sel));
        rc = mix(rc, cA * 1.3, smoothstep(0.55, 0.8, rMd.g) * 0.6);
        // fresh fracture faces: paler, cooler, slightly glossy
        vec3 cF = mix(vec3(0.30, 0.31, 0.34), vec3(0.42, 0.33, 0.25), rLo.g);
        rc = mix(rc, cF * (0.6 + 0.8 * l1.x) * (0.7 + 0.6 * rMd.a), rFr * (0.3 + 0.4 * rLo.b));
        // fine dust settles in the low ground
        float dust = smoothstep(0.62, 0.3, hh) * (1.0 - rFr * 0.6) * smoothstep(0.25, 0.6, rMd.r + rAO * 0.3);
        rc = mix(rc, vec3(0.30, 0.22, 0.16), dust * 0.32);
        rc *= 0.42 + 1.16 * hh; rc *= 0.7 + 0.6 * l3.x;
        rc *= mix(1.0, 0.16, crack);
        // ore: copper-gold flecks along seams, teal oxide beside them
        float ore = 0.3 * smoothstep(0.7, 0.78, rMd.b) * smoothstep(0.35, 0.7, l2.y + l1.y * 0.6) * (0.3 + 0.7 * rFr);
        float oxide = smoothstep(0.6, 0.72, rMd.b) * smoothstep(0.5, 0.75, l2.x) * (1.0 - ore);
        rc = mix(rc, vec3(0.10, 0.22, 0.21), oxide * 0.22);
        rc = mix(rc, vec3(0.95, 0.62, 0.30), ore);
        rc *= 0.38 + 0.62 * rAO;
        diffuseColor.rgb = rc * rkTint;
      `)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(0.96 - 0.16 * rFr * l1.x - 0.5 * ore - 0.12 * hh + 0.1 * dust, 0.3, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ore;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 rNo = normalize(rN + rAcc * 1.05);
        normal = normalize(mat3(vM0, vM1, vM2) * rNo);
      `)
      .replace('#include <aomap_fragment>', `
        float rOcc = (0.35 + 0.65 * rAO) * mix(1.0, 0.3, crack);
        reflectedLight.indirectDiffuse *= rOcc; reflectedLight.indirectSpecular *= rOcc * rOcc;
      `);
  };
  m.customProgramCacheKey = () => 'rock4';
  return m;
}

// ---------- instanced rock fields ----------
// items: [{ p:[x,y,z], s, q:Quaternion|null }]
export function instancedRocks(geo, mat, items, r, { cast = false, recv = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler();
  const inst = new Float32Array(items.length * 4);
  items.forEach((it, i) => {
    q.setFromEuler(e.set(r() * 6.283, r() * 6.283, r() * 6.283));
    const sq = it.sq || [1, 1, 1];
    m.compose(p.set(...it.p), q, s.set(it.s, it.s, it.s)); im.setMatrixAt(i, m);
    inst[i * 4] = r() * 400; inst[i * 4 + 1] = r() * 400; inst[i * 4 + 2] = r() * 400; inst[i * 4 + 3] = it.s;
  });
  im.geometry = geo.clone();
  im.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = cast; im.receiveShadow = recv; im.frustumCulled = false;
  return im;
}

// ---------- ice ----------
// Same geometry and triplanar detail as the rock, shaded as ice: frosted rime on rough faces,
// clear blue ice on fracture faces with dispersive refraction of the surroundings, light
// transmitted through thin edges (blue where thick), white internal fractures and sun glints.
export function iceMaterial(renderer, { inst = [0, 0, 0, 1], sunDir, sunCol, env = 1.0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, envMapIntensity: env });
  m.defines = { IBL_DIFFUSE: '0.0' };
  const U = { rkTex: { value: rockDetailTexture(renderer) }, rkVol: { value: noiseVolume() }, uInst: { value: new THREE.Vector4(...inst) },
    iceSun: { value: sunDir.clone() }, iceSunCol: { value: new THREE.Vector3(...sunCol) }, iceGain: { value: 1 } };
  m.userData.U = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `attribute vec3 rk;
      #ifdef USE_INSTANCING
      attribute vec4 aInst;
      #endif
      uniform vec4 uInst; varying vec3 vRP; varying vec3 vRN; varying vec3 vRK; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2; varying float vThick; varying float vVar;
      ` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 rin = uInst;
      mat3 rm = mat3(modelViewMatrix);
      #ifdef USE_INSTANCING
      rin = aInst; rm = rm * mat3(instanceMatrix);
      #endif
      vRP = position * rin.w + rin.xyz; vRN = normal; vRK = rk;
      float pl = length(position);
      vThick = rin.w * pl * 2.0; vVar = fract(sin(dot(rin.xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      rm[0] = normalize(rm[0]); rm[1] = normalize(rm[1]); rm[2] = normalize(rm[2]);
      vM0 = rm[0]; vM1 = rm[1]; vM2 = rm[2];`);
    sh.fragmentShader = `uniform sampler2D rkTex; uniform highp sampler3D rkVol; uniform vec3 iceSun; uniform vec3 iceSunCol; uniform float iceGain;
      varying vec3 vRP; varying vec3 vRN; varying vec3 vRK; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2; varying float vThick; varying float vVar;
      vec2 rkLayer(vec3 p, vec3 w, vec3 sg, float k, inout vec3 nacc){
        vec4 tx = texture2D(rkTex, vec2(-sg.x * p.z, p.y));
        vec4 ty = texture2D(rkTex, vec2(sg.y * p.x, -p.z));
        vec4 tz = texture2D(rkTex, vec2(sg.z * p.x, p.y));
        vec2 nx = tx.xy * 2. - 1., ny = ty.xy * 2. - 1., nz = tz.xy * 2. - 1.;
        nacc += k * (w.x * vec3(0., nx.y, -sg.x * nx.x) + w.y * vec3(sg.y * ny.x, 0., -ny.y) + w.z * vec3(sg.z * nz.x, nz.y, 0.));
        return w.x * tx.zw + w.y * ty.zw + w.z * tz.zw;
      }
      float ih31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `
        vec3 rN = normalize(vRN);
        // loose pieces are faceted like broken crystal
        float small = 1.0 - smoothstep(6.0, 40.0, vThick);
        vec3 fN = normalize(cross(dFdx(vRP), dFdy(vRP))); if(dot(fN, rN) < 0.0) fN = -fN;
        rN = normalize(mix(rN, fN, 0.8 * small));
        vec3 rW = pow(abs(rN), vec3(5.0)); rW /= (rW.x + rW.y + rW.z);
        vec3 rS = sign(rN);
        vec3 rAcc = vec3(0.0), rAccF = vec3(0.0);
        float rDist = length(vViewPosition);
        vec2 l0 = rkLayer(vRP / 190.0 + 0.37, rW, rS, 0.5, rAcc);
        vec2 l1 = rkLayer(vRP / 41.0, rW, rS, 0.8, rAcc);
        vec2 l2 = rkLayer(vRP / 8.3 + 0.21, rW, rS, 1.0, rAcc);
        float rFade = 1.0 - smoothstep(80.0, 500.0, rDist);
        vec2 l3 = rkLayer(vRP / 1.7 + 0.63, rW, rS, 1.0 * rFade, rAccF);
        float rFade2 = 1.0 - smoothstep(10.0, 60.0, rDist);
        vec2 l4 = rkLayer(vRP / 0.33 + 0.11, rW, rS, 0.8 * rFade2, rAccF);
        vec4 rLo = texture(rkVol, vRP / 520.0 + 0.13), rMd = texture(rkVol, vRP / 61.0), rHi = texture(rkVol, vRP / 7.0 + 0.4);
        float rAO = vRK.r, rSt = vRK.g, rFr = vRK.b;
        float hh = l0.x * 0.25 + l1.x * 0.35 + l2.x * 0.25 + l3.x * 0.15;
        float crack = max(max(l0.y, l1.y), max(l2.y * 0.85, l3.y * 0.6 * rFade));
        // rime: frost clings to rough, old surfaces; fracture faces and scoured patches are clear ice
        float frost = clamp((1.0 - rFr * 0.9) * smoothstep(0.38, 0.62, hh * 0.7 + rMd.r * 0.45 + rSt * 0.15) + 0.6 * smoothstep(0.62, 0.8, rLo.r), 0.0, 1.0);
        frost = max(frost, 0.85 * smoothstep(0.55, 0.75, rHi.g) * (1.0 - rFr * 0.7));
        // loose pieces: some are snowballs, some clear shards
        frost = clamp(frost + small * (smoothstep(0.25, 0.5, vVar) * 0.8 - 0.15) + small * 0.35 * (l2.x - 0.4), 0.0, 1.0);
        float clearIce = 1.0 - frost;
        // strata of denser blue ice
        vec3 body = mix(vec3(0.30, 0.58, 0.80), vec3(0.62, 0.84, 0.93), smoothstep(0.3, 0.7, rSt * 0.7 + rLo.g * 0.5));
        vec3 snow = mix(vec3(0.78, 0.88, 0.96), vec3(0.97, 0.98, 1.0), l2.x) * (0.8 + 0.25 * l3.x);
        snow = mix(snow, vec3(0.62, 0.52, 0.42), smoothstep(0.68, 0.86, rMd.b) * 0.35);       // a little rock dust in the rime
        // internal fractures and bubble veils read white inside the clear ice
        float veil = clamp(crack * 0.9 + smoothstep(0.6, 0.85, rHi.r) * 0.5 + smoothstep(0.55, 0.8, rMd.a) * 0.3, 0.0, 1.0);
        vec3 rc = mix(body * 0.5, snow, frost);
        rc = mix(rc, vec3(0.8, 0.9, 0.96), veil * clearIce * 0.45);
        rc *= 0.45 + 0.55 * rAO;
        // Mineral seams in the ice follow the rock as it turns.
        float sediment = smoothstep(0.48,0.75,rLo.b*0.52+rMd.g*0.32+rSt*0.16);
        float stone = smoothstep(0.57,0.84,vVar)*smoothstep(0.12,0.85,sediment+0.32*(1.0-rAO));
        vec3 basalt = mix(vec3(0.046,0.052,0.066),vec3(0.24,0.176,0.128),rMd.a);
        rc = mix(rc,basalt*(0.6+0.64*hh)*rAO,stone*0.88);
        rc *= 1.0-0.28*crack*sediment;
        clearIce *= 1.0-stone;
        frost = max(frost,stone);
        diffuseColor.rgb = rc;
      `)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(mix(0.07 + 0.22 * l3.x + 0.3 * veil, 0.62 + 0.3 * l2.x, frost), 0.05, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = 0.0;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 rNo = normalize(rN + rAcc * mix(0.35, 0.7, frost) + rAccF * mix(0.3, 0.9, frost));
        normal = normalize(mat3(vM0, vM1, vM2) * rNo);
      `)
      .replace('#include <aomap_fragment>', `
        float rOcc = 0.4 + 0.6 * rAO;
        reflectedLight.indirectSpecular *= rOcc;
        vec3 Nw = inverseTransformDirection(normal, viewMatrix), Vw = inverseTransformDirection(geometryViewDir, viewMatrix);
        float ndv = clamp(dot(Nw, Vw), 0.0, 1.0);
        float thick = max(vThick * (0.06 + 0.94 * ndv), 0.02) * (0.55 + 0.9 * rMd.g);
        vec3 sig = vec3(0.20, 0.06, 0.03);
        vec3 Tr = exp(-sig * thick), TrH = exp(-sig * thick * 0.45);
        // light carried through the body from behind
        float back = pow(clamp(dot(Vw, -normalize(iceSun + Nw * 0.4)), 0.0, 1.0), 2.5);
        float wrap = clamp(0.5 - 0.5 * dot(Nw, iceSun), 0.0, 1.0);
        vec3 sss = iceSunCol * Tr * (2.2 * back + 0.16 * wrap) * mix(1.0, 0.45, frost) * (0.6 + 0.8 * veil);
        sss += iceSunCol * vec3(0.18, 0.42, 0.70) * 0.07 * (0.25 + 0.75 * wrap) * rOcc;   // light lost inside comes back out blue
        // what lies beyond, refracted through clear ice, split a little by wavelength
        vec3 refr = vec3(0.0);
        #ifdef ENVMAP_TYPE_CUBE_UV
        float rr = roughnessFactor * 0.6 + 0.04;
        vec3 rd0 = refract(-Vw, Nw, 1.0 / 1.26), rd1 = refract(-Vw, Nw, 1.0 / 1.31), rd2 = refract(-Vw, Nw, 1.0 / 1.37);
        refr = vec3(textureCubeUV(envMap, envMapRotation * rd0, rr).r, textureCubeUV(envMap, envMapRotation * rd1, rr).g, textureCubeUV(envMap, envMapRotation * rd2, rr).b);
        #endif
        float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
        vec3 through = refr * TrH * clearIce * (1.0 - fres) * (1.0 - 0.6 * veil) * rOcc * 0.7;
        // glints: tiny facets that happen to mirror the sun, tinted like a prism
        float gFade = 1.0 - smoothstep(30.0, 220.0, rDist);
        vec3 gp = floor(vRP * mix(9.0, 34.0, rFade2)); float gh = ih31(gp);
        vec3 gn = normalize(Nw + (vec3(ih31(gp + 3.1), ih31(gp + 7.7), ih31(gp + 11.3)) - 0.5) * 1.1);
        float gl = pow(max(dot(reflect(-Vw, gn), iceSun), 0.0), 300.0) * step(0.72, gh) * gFade;
        vec3 hue = 0.6 + 0.4 * cos(6.2832 * (gh * 9.0 + vec3(0.0, 0.33, 0.67)));
        reflectedLight.indirectSpecular += (sss + through + iceSunCol * hue * gl * 9.0 * (1.0-stone)) * iceGain;
      `);
  };
  m.customProgramCacheKey = () => 'ice4';
  return m;
}
