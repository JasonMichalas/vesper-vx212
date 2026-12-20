// Analytic HDR environments: one JS radiance function feeds both the PMREM
// reflection probe and the stochastic shadowed lights, so they always agree.
import * as THREE from 'three';

// softbox: { dir:[x,y,z], up:[x,y,z], w, h (tangent half sizes), L:[r,g,b], soft }
export function makeBox(b) {
  const c = new THREE.Vector3(...b.dir).normalize();
  const t1 = new THREE.Vector3().crossVectors(new THREE.Vector3(...(b.up || [0, 1, 0])), c).normalize();
  const t2 = new THREE.Vector3().crossVectors(c, t1).normalize();
  const omega = 4 * b.w * b.h; // small-angle solid angle
  return { ...b, c, t1, t2, omega, soft: b.soft ?? 0.15 };
}
export function boxRadiance(box, d, out) {
  const dc = d.dot(box.c);
  if (dc <= 0.05) return;
  const a = Math.abs(d.dot(box.t1) / dc) / box.w, b = Math.abs(d.dot(box.t2) / dc) / box.h;
  const s = box.soft, fa = 1 - THREE.MathUtils.smoothstep(a, 1 - s, 1 + s), fb = 1 - THREE.MathUtils.smoothstep(b, 1 - s, 1 + s);
  const k = fa * fb;
  if (k > 0) { out[0] += box.L[0] * k; out[1] += box.L[1] * k; out[2] += box.L[2] * k; }
}
// direction toward a random point of the softbox
export function boxSample(box, u, v, out) {
  return out.copy(box.c).addScaledVector(box.t1, (u * 2 - 1) * box.w).addScaledVector(box.t2, (v * 2 - 1) * box.h).normalize();
}

// radiance(dir:Vector3, out:[r,g,b]) → PMREM env texture
export function bakeEnv(renderer, radiance, w = 1024, h = 512) {
  const data = new Float32Array(w * h * 4), d = new THREE.Vector3(), o = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    const th = Math.PI * (y + 0.5) / h, st = Math.sin(th), ct = Math.cos(th);
    for (let x = 0; x < w; x++) {
      const ph = 2 * Math.PI * (x + 0.5) / w - Math.PI;
      // three.js equirect convention: u = atan2(z, x)/(2π)+0.5, v = asin(y)/π+0.5
      d.set(st * Math.cos(ph), -ct, st * Math.sin(ph));
      o[0] = o[1] = o[2] = 0; radiance(d, o);
      const i = (y * w + x) * 4; data[i] = o[0]; data[i + 1] = o[1]; data[i + 2] = o[2]; data[i + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(tex).texture;
  pm.dispose();
  return { env, equirect: tex };
}

export function shadowLight(size = 12, map = 2048, dist = 60) {
  const l = new THREE.DirectionalLight(0xffffff, 1);
  l.castShadow = true;
  l.shadow.mapSize.set(map, map);
  const c = l.shadow.camera; c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 1; c.far = dist * 2; c.updateProjectionMatrix();
  l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; l.shadow.radius = 1.5;
  l.userData.dist = dist;
  return l;
}
export function aimLight(l, dir, target) {
  l.position.copy(target).addScaledVector(dir, l.userData.dist);
  l.target.position.copy(target); l.target.updateMatrixWorld();
}
