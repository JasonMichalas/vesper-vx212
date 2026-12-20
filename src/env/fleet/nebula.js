// Shipyard backdrop: a violet / rose / teal emission nebula with dust lanes,
// a dense star field and one hard blue-white key star. A JS radiance function
// mirrors the large-scale colour for the reflection probe and the ambient light.
import * as THREE from 'three';

const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
export const SUN_DIR = norm([-0.34, 0.50, -0.80]);      // key star: high on the port quarter
export const SUN_E = [5.4, 5.9, 7.0];                    // cold white
export const NEB_A = norm([-0.75, -0.12, 0.65]);         // rose / violet heart of the nebula (starboard quarter)
export const NEB_B = norm([0.85, -0.15, 0.50]);          // teal reef (ahead, to starboard)
export const NEB_C = norm([-0.1, 0.55, -0.85]);          // violet veil around the key star

const FRAG = /* glsl */`
precision highp float;
varying vec3 vD;
uniform vec3 uS, uSunE, uA, uB, uC;
uniform float uGain;
float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
const mat3 ROT = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
float fbm(vec3 p, int oct){ float a = 0.5, s = 0.0, n = 0.0; for(int i = 0; i < 8; i++){ if(i >= oct) break; s += a * vn(p); n += a; a *= 0.5; p = ROT * p * 2.02 + vec3(17.1, 3.7, 9.2); } return s / n; }
float ridge(vec3 p, int oct){ float a = 0.5, s = 0.0, n = 0.0; for(int i = 0; i < 7; i++){ if(i >= oct) break; float v = 1.0 - abs(2.0 * vn(p) - 1.0); s += a * v * v; n += a; a *= 0.5; p = ROT * p * 2.1 + vec3(7.1, 13.7, 2.2); } return s / n; }
vec3 stars(vec3 d, float dens){
  vec3 col = vec3(0.0);
  for(int k = 0; k < 4; k++){
    float sc = 90.0 + 115.0 * float(k);
    vec3 p = d * sc, i = floor(p), f = fract(p);
    vec3 r = h33(i + float(k) * 71.0);
    float m = step(1.0 - (0.07 + 0.05 * float(k)) * dens, r.x);
    vec3 c = 0.25 + 0.5 * h33(i + 9.0);
    float dd = length(f - c);
    float b = pow(r.y, 6.0) * 3.0 + 0.04;
    vec3 tint = mix(vec3(1.0, 0.78, 0.6), vec3(0.62, 0.78, 1.0), r.z);
    col += m * b * tint * (smoothstep(0.10, 0.0, dd) + 0.25 * smoothstep(0.32, 0.0, dd) * step(0.8, r.y));
  }
  return col;
}
void main(){
  vec3 d = normalize(vD);
  // domain warp for wispy structure
  vec3 w = d * 1.6 + 0.55 * vec3(fbm(d * 2.1 + 1.3, 5), fbm(d * 2.1 + 7.7, 5), fbm(d * 2.1 + 15.1, 5));
  float body = fbm(w * 1.5 + 3.0, 7);                 // big emission clouds
  float fil = ridge(w * 2.6 + 11.0, 6);               // filaments and shock fronts
  float fine = fbm(w * 9.0 + 5.0, 6);
  float dust = fbm(w * 2.2 + vec3(40.0, 3.0, 9.0), 7);  // dark lanes
  float a = max(dot(d, uA), 0.0), b = max(dot(d, uB), 0.0), c = max(dot(d, uC), 0.0);
  float mA = smoothstep(0.05, 0.95, a), mB = smoothstep(0.15, 0.95, b), mC = smoothstep(0.2, 1.0, c);
  // emission terms
  float eRose = pow(smoothstep(0.34, 0.78, body + 0.22 * fil), 1.6) * (0.25 + 1.6 * mA * mA);
  float eViolet = smoothstep(0.30, 0.70, body * 0.6 + fine * 0.25 + 0.15) * (0.12 + 0.75 * mA + 0.5 * mC);
  float eTeal = pow(smoothstep(0.42, 0.85, fbm(w * 1.9 + 21.0, 6) + 0.3 * fil), 1.5) * (0.06 + 1.5 * mB * mB + 0.35 * mA);
  float rim = pow(smoothstep(0.55, 0.95, fil), 2.0) * smoothstep(0.42, 0.62, body) * (0.3 + 1.4 * mA + 0.8 * mB);
  vec3 col = vec3(0.0);
  col += vec3(1.00, 0.20, 0.36) * eRose * 0.50;
  col += vec3(0.36, 0.16, 0.85) * eViolet * 0.30;
  col += vec3(0.06, 0.62, 0.66) * eTeal * 0.42;
  col += vec3(1.0, 0.62, 0.50) * rim * 0.38;
  // bright core near the heart, where a cluster lights the gas
  float core = pow(a, 14.0);
  col += vec3(1.0, 0.55, 0.62) * core * (0.25 + 0.9 * body) * 0.9;
  // dust lanes absorb
  float lane = smoothstep(0.50, 0.68, dust) * (0.55 + 0.45 * mA);
  col *= 1.0 - 0.88 * lane;
  col += vec3(0.05, 0.016, 0.03) * lane * mA * fil;      // faint backlit edges on the dust
  // base sky
  col += vec3(0.006, 0.005, 0.016) + vec3(0.010, 0.006, 0.022) * fbm(d * 3.0 + 50.0, 4);
  // stars: fewer behind dust, denser near the heart; a young cluster in the core
  float dens = (1.0 - 0.8 * lane) * (0.8 + 0.9 * mA);
  col += stars(d, dens) * (1.0 - 0.6 * lane);
  col += stars(d * 0.37 + 2.0, 1.0) * vec3(0.8, 0.9, 1.0) * 5.0 * pow(a, 30.0);
  col *= uGain;
  // key star
  float sd = dot(d, uS);
  col += uSunE * (smoothstep(0.999955, 0.99998, sd) * 500.0 + pow(max(sd, 0.0), 6000.0) * 5.0 + pow(max(sd, 0.0), 300.0) * 0.06);
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeNebula({ gain = 1 } = {}) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uS: { value: new THREE.Vector3(...SUN_DIR) }, uSunE: { value: new THREE.Vector3(...SUN_E) }, uA: { value: new THREE.Vector3(...NEB_A) }, uB: { value: new THREE.Vector3(...NEB_B) }, uC: { value: new THREE.Vector3(...NEB_C) }, uGain: { value: gain } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: FRAG,
  });
  const dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  dome.frustumCulled = false; dome.renderOrder = -100; dome.name = 'nebula';
  return dome;
}

// Large-scale nebula radiance (no stars / filaments): used for the probe and the shadowed ambient light.
export function nebulaRadiance(d, o, gain = 1) {
  const a = Math.max(0, d.x * NEB_A[0] + d.y * NEB_A[1] + d.z * NEB_A[2]), b = Math.max(0, d.x * NEB_B[0] + d.y * NEB_B[1] + d.z * NEB_B[2]), c = Math.max(0, d.x * NEB_C[0] + d.y * NEB_C[1] + d.z * NEB_C[2]);
  const ka = a * a * (0.35 + 0.65 * a * a), kb = b * b, kc = c * c;
  o[0] += gain * (0.016 + 0.46 * ka + 0.02 * kb + 0.05 * kc);
  o[1] += gain * (0.014 + 0.13 * ka + 0.20 * kb + 0.03 * kc);
  o[2] += gain * (0.034 + 0.36 * ka + 0.23 * kb + 0.13 * kc);
}
export function sunRadiance(d, o, radiusDeg = 2.2) {
  const S = SUN_DIR, c = d.x * S[0] + d.y * S[1] + d.z * S[2];
  const r = radiusDeg * Math.PI / 180, cr = Math.cos(r), omega = 2 * Math.PI * (1 - cr);
  if (c > Math.cos(r * 1.5)) {
    const k = THREE.MathUtils.smoothstep(c, Math.cos(r * 1.5), Math.cos(r * 0.6)) / (omega * 1.15);
    o[0] += SUN_E[0] * k; o[1] += SUN_E[1] * k; o[2] += SUN_E[2] * k;
  }
}
