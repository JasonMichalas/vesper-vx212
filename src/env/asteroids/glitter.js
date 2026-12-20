// Ring glitter: hundreds of thousands of small ice crystals in the ring sheet, wrapped around
// the camera. Each has a fixed random facet, so it flashes when that facet mirrors the sun
// toward the lens; the rest of the time it is a faint forward-scattering speck.
import * as THREE from 'three';
import { rng } from '../../core/util.js';

export function makeGlitter({ atmos, count = 260000, box = 1600, sigma = 14, seed = 77 }) {
  const r = rng(seed), pos = new Float32Array(count * 3), rnd = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = r() * box; pos[i * 3 + 2] = r() * box;
    pos[i * 3 + 1] = (r() + r() + r() + r() - 2) * 1.73 * sigma * (r() < 0.12 ? 3.2 : 1);
    rnd[i * 4] = r(); rnd[i * 4 + 1] = r(); rnd[i * 4 + 2] = r(); rnd[i * 4 + 3] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...atmos.U, box: { value: box }, gain: { value: 1 } },
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `
      attribute vec4 rnd; uniform float box; uniform vec3 lens; uniform float gain;
      varying vec3 vCol; varying float vSoft;
      ${atmos.COMMON}
      void main(){
        vec3 p = position;
        p.xz = cameraPosition.xz + mod(p.xz - cameraPosition.xz + box * 0.5, box) - box * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float z = -mv.z;
        gl_Position = projectionMatrix * mv;
        float size = 0.05 + 0.75 * pow(rnd.w, 6.0);
        float px = size * lens.z / max(z, 0.1);
        float coc = abs(1.0 / max(z, 0.2) - 1.0 / lens.y) * lens.x * lens.z * 0.9;
        float ps = max(px + coc, 1.25);
        vec3 V = normalize(cameraPosition - p);
        float cs = dot(-V, sunDir);
        vec3 n = normalize(rnd.xyz - 0.5);
        vec3 hv = normalize(sunDir + V);
        float gl = pow(abs(dot(n, hv)), 260.0);
        vec3 hue = 0.62 + 0.38 * cos(6.2832 * (rnd.x * 5.0 + dot(n, V) * 3.0 + vec3(0.0, 0.33, 0.67)));
        vec3 lit = sunCol * (vec3(0.75, 0.9, 1.0) * (0.03 + 0.5 * hg(cs, 0.75) * 12.566) + hue * gl * 26.0) * sunVis(p);
        lit += vec3(0.02, 0.03, 0.045);
        float fade = smoothstep(box * 0.5, box * 0.36, length(p.xz - cameraPosition.xz)) * smoothstep(2.0, 7.0, z);
        vCol = lit * fade * gain * 0.5 * (px * px) / (ps * ps);
        vSoft = ps;
        gl_PointSize = min(ps, 90.0);
      }`,
    fragmentShader: `varying vec3 vCol; varying float vSoft;
      void main(){ vec2 c = gl_PointCoord * 2.0 - 1.0; float r2 = dot(c, c); if(r2 > 1.0) discard;
        float a = vSoft > 3.0 ? smoothstep(1.0, 0.7, r2) * (0.75 + 0.35 * r2) : exp(-r2 * 2.5);
        gl_FragColor = vec4(vCol * a, 1.0); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 790;
  return { points: pts, mat };
}
