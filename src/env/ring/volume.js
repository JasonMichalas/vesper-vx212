// The core: a small star inside two counter-rotating fretwork shells. The shells'
// openings (CAGE_GLSL) shape both the light on the walls and the shafts in the air.
// Shafts are additive nested shells, depth-tested, re-spaced every sample so the
// accumulation integrates them into a smooth volume.
import * as THREE from 'three';
import { U, CAGE_GLSL, plain, gilded, C } from './materials.js';
import { rng, TAU } from '../../core/util.js';

export function buildCore({ env, tex }) {
  const group = new THREE.Group();
  const starU = { time: { value: 0 }, K: { value: 1 } };
  const star = new THREE.Mesh(new THREE.SphereGeometry(21, 48, 32), new THREE.ShaderMaterial({
    uniforms: starU, fog: false,
    vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vV; void main(){ vP = position; vec4 wp = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float time, K; varying vec3 vN; varying vec3 vP; varying vec3 vV;
      float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h13(i), h13(i+vec3(1,0,0)), f.x), mix(h13(i+vec3(0,1,0)), h13(i+vec3(1,1,0)), f.x), f.y), mix(mix(h13(i+vec3(0,0,1)), h13(i+vec3(1,0,1)), f.x), mix(h13(i+vec3(0,1,1)), h13(i+vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){ float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
        float g = vn(vP*0.5 + time*0.3) * 0.6 + vn(vP*1.3 - time*0.5) * 0.4;
        vec3 c = mix(vec3(0.25, 0.7, 1.0), vec3(1.0, 0.97, 1.0), smoothstep(0.2, 0.7, g)) * (0.5 + 0.9*g) * (0.55 + 0.45*mu);
        gl_FragColor = vec4(c * 160.0 * K, 1.0); }`,
  }));
  group.add(star);
  // soft halo card (bloom alone falls off too quickly at this scale)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { K: starU.K },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv*2.0-1.0; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy * 520.0; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float K; varying vec2 vUv; void main(){ float r = length(vUv); float g = exp(-r*r*40.0)*1.2 + exp(-r*7.0)*0.1; g *= smoothstep(1.0, 0.6, r); gl_FragColor = vec4(vec3(0.5,0.8,1.0)*g*1.4*K, 1.0); }',
  }));
  halo.frustumCulled = false; halo.renderOrder = 20; group.add(halo);

  // fretwork cages (double skin for a sense of thickness)
  const mkCage = (r, fn, color, textured) => {
    const g = new THREE.Group();
    for (const k of [1, 1.035]) {
      const m = textured ? gilded(tex, { env, envI: 1.2, detail: 0.05, detailScale: 3, extra: { side: THREE.DoubleSide, color: new THREE.Color(0.5, 0.33, 0.2) } }) : plain(color, 0.3, 1, { env, envI: 1.2, gobo: false, extra: { side: THREE.DoubleSide } });
      const base = m.onBeforeCompile;
      m.onBeforeCompile = sh => {
        base(sh);
        sh.vertexShader = 'varying vec3 vLDir;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLDir = normalize(position);');
        sh.fragmentShader = 'varying vec3 vLDir;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n if (${fn}(normalize(vLDir)) > 0.5) discard;`);
      };
      m.customProgramCacheKey = () => 'cage' + fn;
      const sg = new THREE.SphereGeometry(r * k, 96, 64); { const uv = sg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 18, uv.getY(i) * 5); }
      const s = new THREE.Mesh(sg, m); s.castShadow = false; s.receiveShadow = false; g.add(s);
    }
    group.add(g); return g;
  };
  const cageB = mkCage(41, 'holeB', C.pale, true), cageA = mkCage(55, 'holeA', new THREE.Color(0.3, 0.17, 0.08), false);

  // light shafts
  const NS = 18, RA = 60, RB = 790;
  const shellU = { I0: { value: 0.9 }, dlnr: { value: Math.log(RB / RA) / NS }, cageA: U.cageA, cageB: U.cageB, base: { value: 0.02 } };
  const shells = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({
    uniforms: shellU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: CAGE_GLSL + `uniform float I0, dlnr, base; varying vec3 vW;
      void main(){ float r = length(vW); vec3 d = vW / r, v = normalize(cameraPosition - vW);
        float path = 1.0 / max(abs(dot(d, v)), 0.16);
        float g = gobo(d);
        float L = I0 * (60.0 / r) * dlnr * path * (base + g) * exp(-r * 0.0012);
        gl_FragColor = vec4(mix(vec3(0.3, 0.75, 1.0), vec3(1.0, 0.3, 0.85), smoothstep(250.0, 700.0, r)) * L, 1.0); }`,
  }), NS);
  shells.frustumCulled = false; shells.renderOrder = 10; group.add(shells);
  const _m = new THREE.Matrix4();
  const setShells = j => { for (let k = 0; k < NS; k++) { const r = RA * Math.pow(RB / RA, (k + j) / NS); shells.setMatrixAt(k, _m.makeScale(r, r, r)); } shells.instanceMatrix.needsUpdate = true; };
  setShells(0.5);

  // dust motes
  const ND = 14000, R = rng(31), pos = new Float32Array(ND * 3), seed = new Float32Array(ND);
  for (let i = 0; i < ND; i++) { const a = R() * TAU, rr = 80 + 700 * Math.sqrt(R()), z = (R() * 2 - 1) * 600; pos[i * 3] = Math.cos(a) * rr; pos[i * 3 + 1] = Math.sin(a) * rr; pos[i * 3 + 2] = z; seed[i] = R(); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const dustU = { time: { value: 0 }, cageA: U.cageA, cageB: U.cageB, H: { value: 1350 } };
  const dustK = { value: 1 }; dustU.K = dustK;
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    uniforms: dustU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: CAGE_GLSL + `attribute float seed; uniform float time, H, K; varying float vB;
      void main(){ vec3 p = position + vec3(sin(time*0.2 + seed*40.0), cos(time*0.17 + seed*70.0), sin(time*0.13 + seed*90.0)) * 6.0;
        vec4 mv = viewMatrix * vec4(p, 1.0); float dist = -mv.z; float r = length(p);
        float px = (0.35 + seed) * 0.9 * H / max(dist, 1.0) / 0.55;
        gl_PointSize = clamp(px, 1.2, 9.0);
        vB = K * (0.25 + gobo(p / r)) * (400.0 / r) * min(1.0, px / 1.2) * (0.5 + 0.5*sin(time*2.0 + seed*200.0)) * smoothstep(3.0, 20.0, dist);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying float vB; void main(){ vec2 c = gl_PointCoord*2.0-1.0; float a = smoothstep(1.0, 0.3, length(c)); gl_FragColor = vec4(vec3(0.5,0.85,1.0) * vB * a * 0.6, 1.0); }',
  }));
  dust.frustumCulled = false; dust.renderOrder = 11; group.add(dust);

  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4();
  return {
    group, star, shells, dust, halo, shellU, starU, cageA, cageB, dustK,
    update(t) {
      e.set(0.5 + 0.05 * t, 0.3 + 0.09 * t, 0.2, 'YXZ'); qa.setFromEuler(e); cageA.quaternion.copy(qa);
      e.set(1.1 - 0.07 * t, 2.0 - 0.06 * t, 0.7 + 0.03 * t, 'XYZ'); qb.setFromEuler(e); cageB.quaternion.copy(qb);
      U.cageA.value.setFromMatrix4(m4.makeRotationFromQuaternion(qa)).transpose();
      U.cageB.value.setFromMatrix4(m4.makeRotationFromQuaternion(qb)).transpose();
      starU.time.value = t; dustU.time.value = t;
    },
    jitter(j) { setShells(j); },
  };
}
