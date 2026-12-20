// Sky beyond the ring: stars, faint nebula, and the eclipse — a dark disc with
// a streaming corona, a pink chromosphere and a diamond-ring flash.
import * as THREE from 'three';

export const SUN = new THREE.Vector3(0.035, 0.06, 1).normalize();
export const DISC = 0.07; // angular radius of the eclipsing body, radians
export const DIAMOND_PHI = 2.25; // position angle of the diamond on the limb

export const ECLIPSE_GLSL = /* glsl */`
uniform vec3 sunDir; uniform float discR, diaPhi, diaK, time, ecl;
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h13(i), h13(i+vec3(1,0,0)), f.x), mix(h13(i+vec3(0,1,0)), h13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i+vec3(0,0,1)), h13(i+vec3(1,0,1)), f.x), mix(h13(i+vec3(0,1,1)), h13(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*vn(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
vec3 starField(vec3 d){
  vec3 col = vec3(0.0);
  for(int l=0;l<2;l++){
    float K = l==0 ? 260.0 : 110.0; vec3 p = d*K, c = floor(p), h = h33(c + float(l)*17.0);
    vec3 sp = c + 0.2 + 0.6*h; float dist = length(p - sp);
    float b = pow(h.x, 9.0) * (l==0 ? 9.0 : 22.0);
    vec3 tint = mix(vec3(0.6,0.75,1.0), vec3(1.0,0.8,0.55), h.y*h.y);
    col += tint * b * exp(-dist*dist*(l==0 ? 160.0 : 420.0));
  }
  return col;
}
vec3 skyColor(vec3 d){
  vec3 Rv = normalize(cross(vec3(0.0,1.0,0.0), sunDir)), Uv = cross(sunDir, Rv);
  float cz = dot(d, sunDir), x = dot(d, Rv), y = dot(d, Uv);
  float ang = acos(clamp(cz, -1.0, 1.0)), q = ang / discR, phi = atan(y, x);
  // deep sky
  float nb = fbm3(d*2.2 + 3.0), nb2 = fbm3(d*5.0 - 9.0);
  vec3 col = vec3(0.004,0.007,0.016) + vec3(0.012,0.02,0.06)*smoothstep(0.42,0.8,nb) + vec3(0.04,0.008,0.03)*smoothstep(0.5,0.85,nb2)*nb;
  if (ecl < 0.5) { float n3 = fbm3(d*1.3 + vec3(2.0, 9.0, 4.0)), n4 = fbm3(d*3.1 + n3*2.0); col += vec3(0.01,0.05,0.16)*smoothstep(0.35,0.75,n3)*(0.4+n4) + vec3(0.14,0.012,0.09)*smoothstep(0.5,0.8,n4)*smoothstep(0.3,0.7,n3) + vec3(0.0,0.05,0.06)*smoothstep(0.55,0.9,nb2); col += starField(d); return col; }
  col += starField(d) * (0.35 + 0.65*smoothstep(1.2, 4.0, q));
  if (cz > 0.0) {
    // corona: fine streamers sheared outward plus a few long plumes
    float qs = max(q, 1.0), lr = log(qs);
    float st = fbm3(vec3(cos(phi)*5.0, sin(phi)*5.0, lr*1.3)) * 0.6 + fbm3(vec3(cos(phi)*17.0, sin(phi)*17.0, lr*3.0 + 4.0)) * 0.4;
    float fine = fbm3(vec3(cos(phi)*46.0, sin(phi)*46.0, lr*1.2 + 2.0));
    float plume = pow(0.5 + 0.5*cos(2.0*(phi - 0.5)), 3.0) + 0.6*pow(0.5 + 0.5*cos(3.0*(phi + 0.9)), 6.0);
    float cor = pow(qs, -4.4) * (0.45 + 2.4*st*st) * (0.45 + 1.1*fine) + pow(qs, -2.3) * 0.12 * plume * (0.3 + st) * (0.5 + fine);
    cor *= smoothstep(0.985, 1.03, q);
    vec3 cc = mix(vec3(1.0, 0.92, 0.84), vec3(0.42, 0.6, 1.0), smoothstep(1.0, 3.2, q));
    col += cc * cor * 5.0;
    col += vec3(0.25,0.4,1.0) * 0.025 * exp(-q*0.5);
    // chromosphere and prominences
    float pr = fbm3(vec3(cos(phi)*9.0, sin(phi)*9.0, 1.7));
    float ch = smoothstep(0.985, 1.0, q) * exp(-(q-1.0) * (60.0 - 46.0*smoothstep(0.55,0.8,pr)));
    col += vec3(1.0, 0.16, 0.3) * ch * 22.0;
    col += vec3(1.0, 0.9, 0.8) * 40.0 * smoothstep(0.99, 1.0, q) * exp(-(q - 1.0) * 55.0);
    // diamond ring: bead of bare photosphere, thin arc of beads either side
    vec2 dp = vec2(cos(diaPhi), sin(diaPhi)) * 1.004, pq = vec2(x, y) / (sin(discR)) ;
    float dd = length(pq - dp);
    float dph = atan(sin(phi - diaPhi), cos(phi - diaPhi));
    float arcB = exp(-dph*dph*26.0) * smoothstep(0.012, 0.0, abs(q - 1.006)) * (0.4 + 0.6*vn(vec3(phi*70.0, 0.0, 0.0)));
    float spike = exp(-dd*3.2) * (pow(abs(cos(3.0*atan(pq.y-dp.y, pq.x-dp.x) + 0.4)), 40.0));
    col += diaK * vec3(1.0, 0.95, 0.86) * (1400.0*exp(-dd*dd*900.0) + 60.0*exp(-dd*dd*70.0) + 2.0*exp(-dd*6.0) + 90.0*arcB + 14.0*spike);
    // the disc: nearly black, faint warm ring-shine on its face
    if (q < 1.0) {
      float mu = sqrt(1.0 - q*q);
      vec3 sn = normalize(vec3(x, y, 0.0) / sin(discR) + vec3(0.0, 0.0, mu));
      float alb = 0.5 + 0.5*fbm3(sn*3.0 + 11.0) - 0.35*smoothstep(0.5,0.7,fbm3(sn*7.0));
      vec3 face = vec3(0.055, 0.03, 0.012) * alb * (0.25 + 0.75*mu) + vec3(0.01,0.02,0.05) * pow(1.0-mu, 3.0);
      col = mix(col, face, smoothstep(1.0, 0.985, q));
    }
  }
  return col;
}`;

export function buildSky() {
  const uniforms = { sunDir: { value: SUN }, ecl: { value: 0 }, discR: { value: DISC }, diaPhi: { value: DIAMOND_PHI }, diaK: { value: 1 }, time: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
    fragmentShader: ECLIPSE_GLSL + 'varying vec3 vD; void main(){ gl_FragColor = vec4(skyColor(normalize(vD)), 1.0); }',
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat); mesh.frustumCulled = false; mesh.renderOrder = -100;
  return { mesh, uniforms };
}
// JS approximation of the sky for the analytic environment bake
export function skyRadiance(d, o) {
  const cz = d.dot(SUN), ang = Math.acos(Math.min(1, Math.max(-1, cz))), q = ang / DISC;
  o[0] += 0.008; o[1] += 0.012; o[2] += 0.03;
  if (q > 1) { const c = 16 * Math.pow(q, -3.2) + 0.25 * Math.exp(-q * 0.4); const k = Math.min(1, (q - 1) / 2.2); o[0] += c * (1 - 0.58 * k); o[1] += c * (0.92 - 0.3 * k); o[2] += c * (0.84 + 0.16 * k); }
}
