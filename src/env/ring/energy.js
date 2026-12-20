// Energy for the gate: arcs that jump between rings (camera-facing ribbons whose
// shape is a pure function of a per-arc seed), the transit tunnel, and streaks.
import * as THREE from 'three';
import { TAU } from '../../core/util.js';

const hash = (a, b) => { let n = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

export function buildArcs(N = 40) {
  const SEG = 56, tt = [], side = [], idx = [];
  for (let i = 0; i <= SEG; i++) { tt.push(i / SEG, i / SEG); side.push(-1, 1); if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((SEG + 1) * 6), 3));
  g.setAttribute('tt', new THREE.Float32BufferAttribute(tt, 1)); g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx);
  const p0 = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), p1 = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3), prm = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  g.setAttribute('p0', p0); g.setAttribute('p1', p1); g.setAttribute('prm', prm); g.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `attribute float tt, side; attribute vec3 p0, p1; attribute vec4 prm; varying float vS; varying float vK; varying float vHue; varying float vT;
      float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
      float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(h1(i), h1(i+1.0), f) - 0.5; }
      vec3 path(float t){ vec3 ax = normalize(p1 - p0), u = normalize(cross(ax, vec3(0.31, 0.52, 0.8))), w = cross(ax, u); float s = prm.x * 97.0;
        float e = sin(3.14159 * t);
        return mix(p0, p1, t) + (u * (n1(t*5.0 + s) + 0.4*n1(t*17.0 + s*1.7) + 0.15*n1(t*53.0 + s*0.3)) + w * (n1(t*5.0 + s + 40.0) + 0.4*n1(t*17.0 + s*2.3 + 9.0) + 0.15*n1(t*53.0 + s + 3.0))) * prm.y * e * 2.0; }
      void main(){ vec3 p = path(tt), q = path(tt + 0.01); vec3 tg = normalize(q - p), vd = normalize(cameraPosition - p), sd = normalize(cross(tg, vd));
        float wd = prm.z * (0.6 + 0.4 * sin(3.14159 * tt));
        vS = side; vK = prm.w; vHue = prm.x; vT = tt;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + sd * side * wd, 1.0); }`,
    fragmentShader: `varying float vS; varying float vK; varying float vHue; varying float vT;
      void main(){ float s = vS * vS; vec3 tint = mix(vec3(0.05, 0.7, 1.0), vec3(1.0, 0.12, 0.8), step(0.6, fract(vHue * 7.3)));
        vec3 c = vec3(1.0, 0.97, 1.0) * 120.0 * exp(-s * 60.0) + tint * 14.0 * exp(-s * 5.0) * (1.0 - s);
        gl_FragColor = vec4(c * vK, 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 12;
  // radii pairs the arcs bridge (in the gate plane)
  const gaps = [[60, 112], [124, 150], [162, 190], [202, 230], [244, 278], [310, 345], [380, 430], [446, 504], [520, 592], [616, 698]];
  return {
    mesh,
    update(t, charge, ignite) {
      for (let i = 0; i < N; i++) {
        const rate = 7 + 9 * hash(i, 1), f = Math.floor(t * rate + hash(i, 2) * 10), h = hash(i * 131 + 7, f), h2 = hash(i * 17 + 3, f), h3 = hash(i * 29 + 11, f);
        const on = h < (charge * charge * 0.75 + ignite * 0.2) ? 1 : 0;
        const gp = gaps[(i + Math.floor(h3 * 3)) % gaps.length], a = h2 * TAU, a2 = a + (h - 0.5) * 0.25, z = (h3 - 0.5) * 10;
        p0.setXYZ(i, Math.cos(a) * gp[0], Math.sin(a) * gp[0], z); p1.setXYZ(i, Math.cos(a2) * gp[1], Math.sin(a2) * gp[1], -z);
        const len = gp[1] - gp[0];
        prm.setXYZW(i, h2 + i, len * 0.16, 1.1 + len * 0.012, on * (0.5 + 0.8 * h3) * (0.4 + 0.6 * charge));
      }
      p0.needsUpdate = p1.needsUpdate = prm.needsUpdate = true;
    },
  };
}

// transit tunnel: flowing iridescent streaks and caustic ribbons on the inside of a long tube
export function buildTunnel() {
  const U = { time: { value: 0 }, K: { value: 1 } };
  const geo = new THREE.CylinderGeometry(1, 1, 1, 96, 64, true); geo.rotateX(Math.PI / 2);
  const tube = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: false, uniforms: U, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, K; varying vec3 vP;
      float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h13(i), h13(i+vec3(1,0,0)), f.x), mix(h13(i+vec3(0,1,0)), h13(i+vec3(1,1,0)), f.x), f.y), mix(mix(h13(i+vec3(0,0,1)), h13(i+vec3(1,0,1)), f.x), mix(h13(i+vec3(0,1,1)), h13(i+vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){ float a = atan(vP.y, vP.x), z = vP.z * 4200.0; vec2 cs = vec2(cos(a), sin(a));
        float fl = z * 0.0035 + time * 2.6;
        float big = vn(vec3(cs * 1.6, fl * 0.22)) * 0.6 + vn(vec3(cs * 3.7 + 5.0, fl * 0.4)) * 0.4;
        float fine = vn(vec3(cs * 19.0, fl * 0.5 + 3.0)), hair = vn(vec3(cs * 61.0, fl * 0.25));
        float tw = a * 2.0 + big * 7.0 + fl * 0.35;
        float rib = pow(abs(sin(tw)), 18.0) + 0.6 * pow(abs(sin(tw * 1.7 + 1.3 + fine * 2.0)), 30.0);
        float p = big * 1.25 + 0.12 * sin(fl * 0.3 + a);
        vec3 col = mix(vec3(0.002, 0.008, 0.07), vec3(0.0, 0.3, 0.9), smoothstep(0.34, 0.56, p));
        col = mix(col, vec3(0.9, 0.05, 0.65), smoothstep(0.54, 0.7, p));
        col = mix(col, vec3(1.0, 0.9, 1.0), smoothstep(0.74, 0.92, p));
        float I = 0.1 + 1.6 * pow(fine, 4.0) + 3.0 * pow(hair, 8.0) + 3.0 * rib * (0.2 + big);
        col = col * I + vec3(0.5, 0.85, 1.0) * rib * rib * 1.5;
        col = mix(col, vec3(7.0, 8.0, 9.0), 1.0 - exp(-max(z, 0.0) / 1300.0));   // white-hot ahead
        col = mix(col, vec3(0.25, 0.06, 0.8), 1.0 - exp(-max(-z - 200.0, 0.0) / 600.0));   // violet haze far behind
        gl_FragColor = vec4(col * K, 1.0); }`,
  }));
  tube.scale.set(64, 64, 4200); tube.frustumCulled = false; tube.renderOrder = -50;
  const end = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 70, 90), fog: false })); end.position.z = 2000;
  // streaks rushing past
  const NS = 420, streak = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1), fog: false, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), NS);
  streak.frustumCulled = false; streak.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NS * 3), 3);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  for (let i = 0; i < NS; i++) { const k = hash(i, 5) > 0.6; const c = k ? [5, 0.5, 4] : hash(i, 6) > 0.5 ? [0.3, 3.5, 6] : [5, 5, 6]; streak.instanceColor.setXYZ(i, c[0], c[1], c[2]); }
  const back = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.06, 0.8), fog: false })); back.position.z = -2090;
  const group = new THREE.Group(); group.add(tube, end, back, streak);
  return {
    group, U,
    update(t) {
      U.time.value = t;
      for (let i = 0; i < NS; i++) {
        const a = hash(i, 1) * TAU, r = 5 + 52 * Math.sqrt(hash(i, 2)), sp = 380 + 500 * hash(i, 3), L = 700;
        const z = ((hash(i, 4) * L - sp * t) % L + L) % L - L * 0.55;
        M.compose(P.set(Math.cos(a) * r, Math.sin(a) * r, z), q, S.set(1 + r * 0.03, 1 + r * 0.03, 10 + 26 * hash(i, 7))); streak.setMatrixAt(i, M);
      }
      streak.instanceMatrix.needsUpdate = true;
    },
  };
}
