// Shipyard effects, all pure functions of time:
//  - weld arcs (instanced HDR billboards that stutter on and off)
//  - spark showers (instanced velocity-aligned streaks, ballistic, no gravity)
//  - sun shafts through the ribs (stochastic view-aligned slices, integrated by the sample accumulation)
//  - flood-light cones
import * as THREE from 'three';
import { rng } from '../../core/util.js';

const HASH = 'float h1(float n){ return fract(sin(n) * 43758.5453); }\n';
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const iattr = (g, name, arr, n) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(arr), n));

// same on/off rule as the shaders, for the few arcs that carry a real light
export const weldOn = (w, t) => { const f = t / w.period + w.seed; return (f - Math.floor(f)) < w.duty ? 1 : 0; };
export const weldFlicker = (w, t) => { const s = Math.sin((Math.floor(t * 90) + w.seed * 31.7) * 12.9898) * 43758.5453; return 0.35 + 0.65 * (s - Math.floor(s)); };

export function makeArcs(welds) {
  const g = quad(), n = welds.length, pos = [], par = [];
  for (const w of welds) { pos.push(...w.p); par.push(w.seed, w.period, w.duty, w.size || 1); }
  iattr(g, 'iPos', pos, 3); iattr(g, 'iPar', par, 4); g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uT: { value: 0 }, uGain: { value: 1 } },
    vertexShader: HASH + `attribute vec3 iPos; attribute vec4 iPar; uniform float uT; varying vec2 vUv; varying float vI;
      void main(){
        float on = step(fract(uT / iPar.y + iPar.x), iPar.z);
        float fl = 0.35 + 0.65 * h1((floor(uT * 90.0) + iPar.x * 31.7) * 12.9898);
        vI = on * fl; vUv = position.xy;
        vec4 mv = viewMatrix * vec4(iPos, 1.0);
        float size = iPar.w * (1.6 + 1.6 * fl) + 0.0035 * -mv.z;      // keep a pixel or two at any distance
        mv.xy += position.xy * size * step(0.01, vI);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uGain; varying vec2 vUv; varying float vI;
      void main(){ float r = length(vUv); if (r > 1.0) discard;
        float core = exp(-r * r * 220.0) * 60.0 + exp(-r * 14.0) * 2.2 + pow(max(1.0 - r, 0.0), 3.0) * 0.12;
        float streak = exp(-abs(vUv.y) * 60.0) * exp(-abs(vUv.x) * 3.5) * 1.4;
        gl_FragColor = vec4(vec3(0.55, 0.78, 1.0) * (core + streak) * vI * uGain + vec3(1.0, 0.5, 0.2) * exp(-r * 9.0) * 0.5 * vI * uGain, 1.0); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6; m.name = 'arcs';
  return m;
}

export function makeSparks(welds, { per = 30, W = 1080, H = 1350 } = {}) {
  const rnd = rng(99);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const pos = [], dir = [], par = [], rn = [];
  let n = 0;
  for (const w of welds) { const k = Math.round(per * (w.sparks ?? 1)); for (let i = 0; i < k; i++) { pos.push(...w.p); dir.push(...w.n); par.push(w.seed, w.period, w.duty, w.speed || 1); rn.push(rnd(), rnd(), rnd(), rnd()); n++; } }
  iattr(g, 'sPos', pos, 3); iattr(g, 'sDir', dir, 3); iattr(g, 'sPar', par, 4); iattr(g, 'sRnd', rn, 4); g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) }, uGain: { value: 1 } },
    vertexShader: HASH + `attribute vec3 sPos; attribute vec3 sDir; attribute vec4 sPar; attribute vec4 sRnd;
      uniform float uT; uniform vec2 uRes; varying vec3 vCol; varying float vY;
      vec3 at(vec3 v, float a){ float k = 0.9; return sPos + v * (1.0 - exp(-k * a)) / k; }
      void main(){
        float life = mix(0.55, 1.7, sRnd.x), ph = sRnd.y;
        float n = floor(uT / life - ph), tb = (n + ph) * life, age = uT - tb;
        float on = step(fract(tb / sPar.y + sPar.x), sPar.z);
        vec3 r = vec3(h1(n * 1.7 + sRnd.z * 91.0), h1(n * 2.3 + sRnd.w * 57.0), h1(n * 3.1 + sRnd.x * 13.0)) - 0.5;
        float sp = mix(2.5, 17.0, pow(h1(n * 0.7 + sRnd.z * 7.0), 1.6)) * sPar.w;
        vec3 v = normalize(normalize(sDir) + r * 1.5) * sp;
        vec3 head = at(v, age), tail = at(v, max(age - 0.05, 0.0));
        vec4 ch = projectionMatrix * viewMatrix * vec4(head, 1.0), ct = projectionMatrix * viewMatrix * vec4(tail, 1.0);
        vec2 d = (ch.xy / ch.w - ct.xy / ct.w) * uRes; float dl = length(d); d = dl > 1e-4 ? d / dl : vec2(1.0, 0.0);
        vec4 c = mix(ct, ch, position.x);
        float wpx = 0.022 * projectionMatrix[1][1] / max(c.w, 0.05) * uRes.y * 0.5 * mix(0.6, 1.6, sRnd.w);
        float used = max(wpx, 0.8);
        c.xy += vec2(-d.y, d.x) * position.y * used / uRes * 2.0 * c.w;
        float k = age / life, fade = pow(1.0 - k, 1.4) * on * min(wpx / used, 1.0) * step(0.0, min(ch.w, ct.w) - 0.05);
        vCol = mix(vec3(1.0, 0.78, 0.45) * 26.0, vec3(1.0, 0.22, 0.03) * 7.0, smoothstep(0.0, 0.7, k)) * fade * (0.5 + 0.5 * position.x);
        vY = position.y;
        gl_Position = c;
      }`,
    fragmentShader: `uniform float uGain; varying vec3 vCol; varying float vY; void main(){ gl_FragColor = vec4(vCol * uGain * (1.0 - vY * vY), 1.0); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 7; m.name = 'sparks';
  return m;
}

// Sun shafts: N view-aligned slices at stratified depths; each sample of the accumulation shifts them (uOff),
// so 32 samples integrate a 600-step volume. The light function is analytic: the ribs and the missing plates.
export function makeShafts({ sunDir, sunCol, XD, X1, hatch, slices = 18, d0 = 4, d1 = 1100 }) {
  const g = new THREE.BufferGeometry(), p = [], idx = [];
  for (let k = 0; k < slices; k++) { p.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: {
      uT: { value: 0 }, uOff: { value: 0.5 }, uD0: { value: d0 }, uR: { value: Math.pow(d1 / d0, 1 / slices) }, uK: { value: 1 },
      uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() },
      uS: { value: new THREE.Vector3(...sunDir) }, uCol: { value: new THREE.Vector3(...sunCol) }, uX: { value: new THREE.Vector4(XD, X1, hatch[0], hatch[1]) },
    },
    vertexShader: `uniform mat4 uInvProj, uCamW; uniform float uOff, uD0, uR; varying vec3 vW; varying float vDd;
      void main(){
        float d = uD0 * pow(uR, position.z + uOff);
        vec4 v = uInvProj * vec4(position.xy, 0.0, 1.0); v.xyz /= v.w;
        vec3 ray = v.xyz / -v.z, vp = ray * d;
        vW = (uCamW * vec4(vp, 1.0)).xyz; vDd = d * log(uR) * length(ray);
        gl_Position = projectionMatrix * vec4(vp, 1.0);
      }`,
    fragmentShader: `uniform vec3 uS, uCol; uniform vec4 uX; uniform float uT, uK; varying vec3 vW; varying float vDd;
      float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
      float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float hullW(float x){ return mix(77.0, 34.0, smoothstep(0.0, 330.0, x)); }
      float hullD(float x){ return mix(60.0, 30.0, smoothstep(60.0, 330.0, x)); }
      void main(){
        vec3 p = vW;
        // walk towards the sun until we leave the hull envelope: through the open top (y = 0) or the port side
        float W = hullW(p.x), tY = -p.y / uS.y, tZ = (-W - p.z) / uS.z, tin = min(tY, tZ);
        if (tin <= 0.0) discard;
        vec3 q = p + uS * tin;
        bool top = tY < tZ;
        float W2 = hullW(q.x);
        if (q.x < uX.x - 2.0 || q.x > uX.y + 2.0) discard;
        if (top ? abs(q.z) > W2 - 6.0 : q.y < -hullD(q.x)) discard;
        // ribs every 10 m, and plate cells between them
        float fx = fract(q.x / 10.0 + 0.5), rib = smoothstep(0.03, 0.12, abs(fx - 0.5) * 2.0);   // rib sits at fx = 0.5
        float other = top ? q.z : q.y * 1.3 + 100.0;
        vec2 cell = vec2(floor(q.x / 10.0), floor(other / 9.0));
        float fo = fract(other / 9.0), strg = smoothstep(0.0, 0.1, fo) * smoothstep(1.0, 0.9, fo);
        float thr = mix(0.80, 0.30, smoothstep(uX.x, 140.0, q.x));
        float open = step(thr, h2(cell + 17.0)) * strg;
        if (top && q.x > uX.z && q.x < uX.w && abs(q.z) < 33.0) open = 1.0;                       // the open hatch: one solid block of light
        float L = open * rib;
        if (L <= 0.0) discard;
        float dust = 0.45 + 1.1 * vn(p * 0.045 + vec3(uT * 0.02, 0.0, uT * 0.013)) * vn(p * 0.17 + 9.0);
        vec3 vd = normalize(p - cameraPosition); float g = dot(vd, uS);
        float phase = 0.30 + 1.9 * pow(max(g, 0.0), 4.0) + 0.25 * g * g;
        float fall = exp(-tin / 120.0) * smoothstep(0.0, 5.0, tin);
        gl_FragColor = vec4(uCol * (L * dust * phase * fall * vDd * uK * 0.0011), 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 3; m.name = 'shafts';
  m.onBeforeRender = (r, s, cam) => { mat.uniforms.uInvProj.value.copy(cam.projectionMatrixInverse); mat.uniforms.uCamW.value.copy(cam.matrixWorld); };
  return m;
}

export function makeCones(floods, { len = 150, rad = 26, color = [0.55, 0.68, 1.0], gain = 0.02 } = {}) {
  const g = new THREE.ConeGeometry(1, 1, 24, 1, true); g.rotateZ(Math.PI / 2); g.translate(0.5, 0, 0);     // apex at origin, opens along +x
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uCol: { value: new THREE.Vector3(...color) }, uGain: { value: gain } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vL;
      void main(){ vL = position.x; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uGain; varying vec3 vN; varying vec3 vV; varying float vL;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); float a = f * pow(1.0 - vL, 2.2) * smoothstep(0.0, 0.03, vL); gl_FragColor = vec4(uCol * a * uGain, 1.0); }`,
  });
  const im = new THREE.InstancedMesh(g, mat, floods.length);
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0), d = new THREE.Vector3(), p = new THREE.Vector3(), s = new THREE.Vector3(len, rad, rad);
  floods.forEach((f, i) => { q.setFromUnitVectors(X, d.set(...f.d)); im.setMatrixAt(i, m.compose(p.set(...f.p), q, s)); });
  im.frustumCulled = false; im.renderOrder = 4; im.name = 'cones';
  return im;
}
