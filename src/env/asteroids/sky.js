// Backdrop: stars, nebula, belt glow, sun disc and a ringed gas giant. Also the matching
// analytic radiance used for the reflection probe and the shadowed sky light.
import * as THREE from 'three';
import { noiseVolume } from './rocks.js';

export function makeSky({ sunDir, planetDir, beltN }) {
  const U = {
    sunDir: { value: sunDir.clone() }, planetDir: { value: planetDir.clone() }, beltN: { value: beltN.clone() },
    vol: { value: noiseVolume() }, starSoft: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `
      precision highp float; precision highp sampler3D;
      varying vec3 vD; uniform vec3 sunDir, planetDir, beltN; uniform sampler3D vol; uniform float starSoft;
      float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      vec3 stars(vec3 d, float sc, float thr){
        vec3 p = d * sc, c = floor(p); vec3 acc = vec3(0.0);
        float h = h31(c);
        if(h > thr){
          vec3 o = vec3(h31(c + 7.1), h31(c + 13.7), h31(c + 23.3));
          vec3 sd = normalize(c + 0.2 + 0.6 * o);
          float a = length(cross(d, sd)) * sc;
          float b = (h - thr) / (1.0 - thr); b = b * b * b;
          vec3 col = mix(vec3(1.0, 0.72, 0.5), vec3(0.6, 0.78, 1.0), h31(c + 3.3));
          acc = col * (0.4 + 22.0 * b) * exp(-a * a * 900.0 / (starSoft * starSoft)) / (starSoft * starSoft * starSoft);
        }
        return acc;
      }
      void main(){
        vec3 d = normalize(vD);
        vec3 col = vec3(0.0025, 0.003, 0.007);
        // nebula: violet and teal clouds, densest along the belt plane
        float bl = abs(dot(d, beltN));
        vec4 n1 = texture(vol, d * 0.9 + 0.31), n2 = texture(vol, d * 2.3 + n1.rgb * 0.25), n3 = texture(vol, d * 6.1 + 0.7);
        float cl = smoothstep(0.42, 0.9, n1.r * 0.6 + n2.g * 0.35 + n3.r * 0.15);
        float cl2 = smoothstep(0.45, 0.95, n1.g * 0.55 + n2.b * 0.4 + n3.g * 0.1);
        float band = exp(-bl * bl * 9.0);
        col += vec3(0.085, 0.022, 0.11) * cl * (0.35 + 0.65 * band) * 1.1;
        col += vec3(0.008, 0.06, 0.075) * cl2 * (0.4 + 0.6 * band) * 1.2;
        col += vec3(0.05, 0.03, 0.02) * band * (0.25 + 0.6 * n2.r) * 0.35;
        float dark = smoothstep(0.5, 0.75, n2.r * 0.7 + n3.b * 0.3); col *= 1.0 - 0.6 * dark * band;
        // stars
        vec3 st = stars(d, 90.0, 0.90) + stars(d, 210.0, 0.93) * 0.6 + stars(d, 420.0, 0.95) * 0.35;
        col += st * 0.5 * (1.0 - 0.5 * dark * band);
        // sun
        float sc = dot(d, sunDir);
        float ang = acos(clamp(sc, -1.0, 1.0));
        col += vec3(1.0, 0.72, 0.42) * (900.0 * smoothstep(0.0125, 0.0105, ang) + 0.22 * exp(-ang * 9.0) + 0.02 * exp(-ang * 2.2));
        // ringed giant (planet centre at distance 1, radius rp)
        float rp = 0.215; vec3 pc = planetDir;
        vec3 ax = normalize(vec3(0.32, 0.9, 0.28));
        float b = dot(d, pc), disc = b * b - (1.0 - rp * rp);
        float tS = 1e9; vec3 pcol = vec3(0.0); float pa = 0.0;
        if(disc > 0.0){
          tS = b - sqrt(disc);
          vec3 n = normalize(d * tS - pc);
          float lat = dot(n, ax);
          vec3 q = n * 3.0; float tb = texture(vol, vec3(lat * 2.1, 0.3, 0.7) + 0.02 * texture(vol, q * 0.7).rgb).r;
          float bands = 0.5 + 0.5 * sin(lat * 17.0 + 5.0 * tb + 2.0 * texture(vol, q * 0.35 + vec3(0.0, lat * 1.5, 0.0)).g);
          vec3 a1 = vec3(0.80, 0.36, 0.20), a2 = vec3(0.10, 0.40, 0.48), a3 = vec3(0.95, 0.78, 0.55);
          vec3 alb = mix(a1, a3, bands); alb = mix(alb, a2, smoothstep(0.45, 0.75, tb) * 0.6); alb = mix(vec3(dot(alb, vec3(0.33))), alb, 0.75);
          float ndl = dot(n, sunDir);
          float lit = smoothstep(-0.08, 0.35, ndl) * (0.25 + 0.75 * max(ndl, 0.0));
          float rim = pow(1.0 - max(dot(n, -d), 0.0), 3.0);
          pcol = alb * lit * 0.5 * vec3(1.0, 0.8, 0.6) + vec3(0.25, 0.5, 0.75) * rim * (0.03 + 0.5 * smoothstep(-0.2, 0.4, ndl));
          pa = 1.0;
        }
        float dn = dot(d, ax), tR = dot(pc, ax) / dn;
        vec3 rq = d * tR - pc; float rr = length(rq) / rp;
        float ringA = 0.0; vec3 ringC = vec3(0.0);
        if(tR > 0.0 && rr > 1.35 && rr < 2.45){
          float g = texture(vol, vec3(rr * 1.9, 0.5, 0.5)).r, g2 = texture(vol, vec3(rr * 7.3, 0.2, 0.8)).g;
          float dens = smoothstep(1.35, 1.42, rr) * smoothstep(2.45, 2.3, rr) * (0.25 + 0.75 * smoothstep(0.3, 0.7, g)) * (0.55 + 0.45 * g2);
          dens *= 1.0 - 0.85 * smoothstep(0.03, 0.0, abs(rr - 1.95));
          // planet shadow on the ring
          float sb = dot(rq, sunDir), sd2 = dot(rq, rq) - sb * sb;
          float shd = (sb < 0.0 && sd2 < rp * rp) ? 0.06 : 1.0;
          ringC = mix(vec3(0.75, 0.6, 0.45), vec3(0.45, 0.6, 0.65), g2) * shd * 0.42; ringA = dens * 0.85;
        }
        vec3 pl = ringC; float al = ringA;
        if(pa > 0.5){ pl = (tR > 0.0 && tR < tS) ? mix(pcol, ringC, ringA) : pcol; al = 1.0; }
        col = mix(col, pl, al);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  // ambient radiance without the sun: used for the shadowed sky light
  const ambient = (d, o) => {
    const bl = Math.abs(d.dot(beltN)), band = Math.exp(-bl * bl * 5);
    const ts = Math.max(0, d.dot(sunDir)), tp = Math.max(0, d.dot(planetDir));
    o[0] += 0.04 + 0.05 * band + 0.2 * ts * ts * ts + 0.1 * Math.pow(tp, 4);
    o[1] += 0.07 + 0.06 * band + 0.1 * ts * ts * ts + 0.14 * Math.pow(tp, 4);
    o[2] += 0.16 + 0.12 * band + 0.05 * ts * ts * ts + 0.17 * Math.pow(tp, 4);
  };
  return { mesh, ambient, U };
}
