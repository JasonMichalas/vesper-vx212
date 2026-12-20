// Backdrop for the ice rings: a banded gas giant with storms and ring shadows, the far ring
// plane with its bands and gaps, stars and a small hard sun. Everything is analytic and is
// traced from the real camera position, so it shifts correctly as the camera travels.
import * as THREE from 'three';
import { noiseVolume } from './rocks.js';

// shared GLSL: optical depth of the far rings as a function of radius in planet radii
export const RING_GLSL = `
  float ringOp(float r){
    if(r < 1.3 || r > 3.45) return 0.0;
    float v = texture(vol, vec3(r * 2.3, 0.37, 0.61)).r * 0.55 + texture(vol, vec3(r * 9.7, 0.11, 0.23)).g * 0.32 + texture(vol, vec3(r * 41.0, 0.7, 0.4)).b * 0.2;
    float o = smoothstep(0.3, 0.68, v);
    o *= smoothstep(1.3, 1.42, r) * smoothstep(3.45, 3.25, r);
    o *= 1.0 - 0.93 * smoothstep(0.045, 0.012, abs(r - 2.08));
    o *= 1.0 - 0.8 * smoothstep(0.02, 0.004, abs(r - 2.56));
    o *= 0.55 + 0.45 * smoothstep(1.5, 1.9, r);
    return o;
  }`;

export function makeGiant({ sunDir, sunCol, pC, pR, pSun = sunDir }) {
  const U = {
    sunDir: { value: sunDir.clone() }, pSun: { value: pSun.clone() }, sunCol: { value: new THREE.Vector3(...sunCol) }, pC: { value: pC.clone() }, pR: { value: pR },
    vol: { value: noiseVolume() }, starSoft: { value: 1 }, nearFade: { value: new THREE.Vector2(1500, 5200) },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `
      precision highp float; precision highp sampler3D;
      varying vec3 vD; uniform vec3 sunDir, sunCol, pC, pSun; uniform float pR, starSoft; uniform vec2 nearFade; uniform sampler3D vol;
      ${RING_GLSL}
      float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      vec3 stars(vec3 d, float sc, float thr){
        vec3 p = d * sc, c = floor(p); vec3 acc = vec3(0.0);
        float h = h31(c);
        if(h > thr){
          vec3 o = vec3(h31(c + 7.1), h31(c + 13.7), h31(c + 23.3));
          vec3 sd = normalize(c + 0.2 + 0.6 * o);
          float a = length(cross(d, sd)) * sc;
          float b = (h - thr) / (1.0 - thr); b = b * b * b;
          vec3 col = mix(vec3(1.0, 0.75, 0.55), vec3(0.6, 0.8, 1.0), h31(c + 3.3));
          acc = col * (0.4 + 22.0 * b) * exp(-a * a * 900.0 / (starSoft * starSoft)) / (starSoft * starSoft * starSoft);
        }
        return acc;
      }
      void main(){
        vec3 d = normalize(vD), ro = cameraPosition;
        // deep blue space with a faint milky band
        vec4 n1 = texture(vol, d * 0.9 + 0.31), n2 = texture(vol, d * 2.6 + n1.rgb * 0.25);
        float mw = exp(-pow(dot(d, normalize(vec3(0.35, 0.8, 0.5))), 2.0) * 7.0);
        vec3 col = vec3(0.0015, 0.003, 0.008) + vec3(0.004, 0.012, 0.03) * mw * (0.4 + 1.2 * n2.r) + vec3(0.012, 0.006, 0.02) * mw * smoothstep(0.5, 0.9, n1.g);
        vec3 st = stars(d, 90.0, 0.90) + stars(d, 210.0, 0.93) * 0.6 + stars(d, 420.0, 0.95) * 0.35;
        col += st * 0.45 * (0.6 + 0.8 * mw);
        // sun: small hard disc with a tight corona
        float ang = acos(clamp(dot(d, sunDir), -1.0, 1.0));
        col += sunCol * (220.0 * smoothstep(0.0085, 0.007, ang) + 0.035 * exp(-ang * 14.0) + 0.004 * exp(-ang * 3.0));
        // ---- the giant ----
        vec3 oc = ro - pC; float b = dot(oc, d), c = dot(oc, oc) - pR * pR, disc = b * b - c;
        float tS = 1e12; float limb = 0.0;
        if(disc > 0.0 && b < 0.0){
          tS = -b - sqrt(disc);
          vec3 P = ro + d * tS, n = normalize(P - pC);
          vec2 fb = normalize(-pC.xz); float lat = n.y, lon = atan(n.x * fb.y - n.z * fb.x, n.x * fb.x + n.z * fb.y);
          // turbulent zonal bands
          vec3 q = vec3(lon * 0.6, lat * 3.0, 0.0);
          vec4 t1 = texture(vol, vec3(lon * 0.35 + lat * 0.4, lat * 1.3, 0.21)), t2 = texture(vol, vec3(lon * 1.7, lat * 6.0 + t1.r * 0.35, 0.63)), t3 = texture(vol, vec3(lon * 6.0 + t2.g, lat * 21.0, 0.4));
          float sh = lat * 11.0 + 1.3 * (t1.r - 0.5) + 0.55 * (t2.g - 0.5) * (1.0 + 2.0 * smoothstep(0.3, 0.0, abs(fract(lat * 5.5) - 0.5)));
          float bands = 0.5 + 0.5 * sin(sh * 3.14159);
          float fine = 0.5 + 0.5 * sin(sh * 7.3 + 4.0 * t2.r);
          vec3 amber = vec3(0.86, 0.47, 0.16), cream = vec3(0.97, 0.86, 0.66), rust = vec3(0.50, 0.19, 0.08), storm = vec3(0.13, 0.27, 0.50), pale = vec3(0.62, 0.75, 0.86);
          vec3 alb = mix(amber, cream, smoothstep(0.25, 0.75, bands));
          alb = mix(alb, rust, smoothstep(0.62, 0.9, fine) * (1.0 - bands) * 0.75);
          // storm-blue belts toward the poles and in two mid-latitude belts, with white streamers
          float blue = smoothstep(0.52, 0.78, abs(lat)) + 0.85 * smoothstep(0.07, 0.0, abs(lat + 0.27) - 0.05) + 0.6 * smoothstep(0.05, 0.0, abs(lat - 0.36) - 0.03);
          alb = mix(alb, mix(storm, pale, smoothstep(0.45, 0.8, t2.b + 0.3 * t3.r)), clamp(blue, 0.0, 1.0) * (0.65 + 0.35 * t1.g));
          alb *= 0.82 + 0.36 * t3.g;
          // a great oval storm
          vec2 sv = vec2((lon + 0.35) * 2.6, (lat + 0.27) * 7.5); float sr = length(sv);
          float swirl = texture(vol, vec3(sv * 0.6 + vec2(cos(sr * 5.0), sin(sr * 5.0)) * 0.12, 0.8)).r;
          alb = mix(alb, mix(vec3(0.95, 0.9, 0.82), storm * 1.3, swirl), smoothstep(1.0, 0.72, sr) * 0.9);
          float ndl = dot(n, pSun), ndv = max(dot(n, -d), 0.0);
          float lit = smoothstep(-0.12, 0.3, ndl) * (0.18 + 0.82 * max(ndl, 0.0));
          // ring shadow: trace from the cloud tops toward the sun through the ring plane
          float tq = -(P.y) / pSun.y; float rs = 1.0;
          if(tq > 0.0){ vec3 Q = P + pSun * tq - pC; float rr = length(Q) / pR; rs = 1.0 - 0.8 * ringOp(rr); }
          vec3 pc = alb * sunCol * 0.105 * lit * rs * pow(ndv, 0.32);
          pc += alb * vec3(0.02, 0.03, 0.055) * (1.0 - lit);                               // ring-shine on the night side
          limb = pow(1.0 - ndv, 3.5);
          pc += vec3(0.35, 0.6, 1.0) * limb * (0.012 + 0.55 * smoothstep(-0.25, 0.35, ndl));
          col = pc;
        } else {
          // thin glow just outside the limb
          float dd = sqrt(max(c - b * b, 0.0)) / pR;
          if(b < 0.0 && disc <= 0.0){ vec3 cp = ro + d * (-b); float nl = dot(normalize(cp - pC), pSun); col += vec3(0.3, 0.55, 1.0) * exp(-(dd - 1.0) * 140.0) * 0.25 * smoothstep(-0.3, 0.3, nl); }
        }
        // ---- far ring plane (y = 0) ----
        float tR = -ro.y / d.y;
        if(tR > 0.0 && tR < tS){
          vec3 Q = ro + d * tR - pC; float rr = length(Q) / pR;
          float op = ringOp(rr);
          float fine = 0.6 + 0.8 * texture(vol, vec3(rr * 190.0, 0.3, 0.9)).r;
          float al = 1.0 - exp(-op * fine * 0.5 / max(abs(d.y), 0.012));
          float cs = dot(d, sunDir);
          float same = step(0.0, ro.y * sunDir.y);
          float g = 0.72; float fwd = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cs, 1.5) * 0.08;
          vec3 rc = sunCol * vec3(0.86, 0.93, 1.0) * (0.035 + 0.05 * (0.5 + 0.5 * cs) + fwd) * mix(0.25 + 0.75 * exp(-op * 2.0), 1.0, same);
          rc *= mix(vec3(1.0, 0.9, 0.78), vec3(0.8, 0.92, 1.0), texture(vol, vec3(rr * 5.3, 0.6, 0.2)).g);
          // the planet's shadow across the rings
          float sb = dot(Q, pSun); float sd2 = dot(Q, Q) - sb * sb;
          rc *= 1.0 - 0.96 * step(sb, 0.0) * smoothstep(pR * 1.01, pR * 0.985, sqrt(sd2));
          al *= smoothstep(nearFade.x, nearFade.y, tR);
          col = mix(col, rc, al);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  // ambient radiance (no sun) seen from the origin: planet-shine, ring glow at the horizon, blue space
  const n = new THREE.Vector3();
  const ambient = (d, o) => {
    const b = -pC.dot(d), disc = b * b - (pC.lengthSq() - pR * pR);
    let r = 0.012, g = 0.022, bl = 0.055;
    if (disc > 0 && b < 0) {
      const t = -b - Math.sqrt(disc); n.copy(d).multiplyScalar(t).sub(pC).normalize();
      const ndl = n.dot(pSun), lit = THREE.MathUtils.smoothstep(ndl, -0.12, 0.3) * (0.18 + 0.82 * Math.max(ndl, 0));
      const k = 0.2 * sunCol[0] * lit, bands = 0.5 + 0.5 * Math.sin(n.y * 34);
      r = 0.9 * k + 0.012; g = (0.58 + 0.2 * bands) * k + 0.018; bl = (0.3 + 0.25 * bands) * k + 0.03;
    }
    const hz = Math.exp(-(d.y * d.y) / 0.012), ts = Math.max(0, d.dot(sunDir));
    const gl = hz * (0.1 + 0.9 * ts * ts * ts * ts);
    o[0] += r + 0.55 * gl; o[1] += g + 0.62 * gl; o[2] += bl + 0.7 * gl;
  };
  return { mesh, ambient, U };
}
