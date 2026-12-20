// Dusk sky with ray-marched volumetric cumulus.
// The clouds are marched once per frame into a camera-projected target (they are far
// away, so every lens / motion sample of that frame can share it); a low-res equirect
// bake of the same sky feeds the reflection probe and anything outside that target.
import * as THREE from 'three';

export const SKY_GLSL = /* glsl */`
uniform vec3 sunDir; uniform float cloudTime, jitSeed;
const float BASE = 1150.0, TOP = 4300.0;
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<3;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= 0.5; } return s / 0.875; }
float fbm5(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.07 + 3.7; a *= 0.5; } return s / 0.96875; }
vec3 skyBase(vec3 d){
  float y = max(d.y, 0.0);
  float mu = dot(normalize(d.xz + 1e-5), normalize(sunDir.xz));
  float a = pow(0.5 + 0.5 * mu, 2.2);
  vec3 zen = vec3(0.012, 0.03, 0.11), mid = vec3(0.075, 0.06, 0.19);
  vec3 hzSun = vec3(0.8, 0.26, 0.06), hzAnti = vec3(0.14, 0.085, 0.17);
  vec3 c = mix(zen, mid, exp(-y * 3.2));
  c = mix(c, mix(hzAnti, hzSun, a), exp(-y * mix(9.0, 8.5, a)));
  c += vec3(0.5, 0.1, 0.2) * exp(-y * 3.0) * a * 0.35;            // magenta band above the glow
  float sd = max(dot(normalize(d), sunDir), 0.0);
  c += vec3(1.8, 0.6, 0.16) * pow(sd, 90.0) + vec3(0.16, 0.05, 0.03) * pow(sd, 8.0);
  if (d.y < 0.0) c = mix(c, vec3(0.09, 0.075, 0.1), smoothstep(0.0, -0.12, d.y)); // below the horizon: dim ground haze
  return c;
}
float cloudDensity(vec3 p, bool cheap){
  float h = (p.y - BASE) / (TOP - BASE);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = p + vec3(cloudTime * 9.0, 0.0, cloudTime * 4.0);
  float cov = fbm3(vec3(q.xz * 0.00016, 1.7));                        // where the towers stand
  float tall = fbm3(vec3(q.xz * 0.00023 + 31.0, 5.0));                // how tall each one grows
  float topH = mix(0.28, 1.0, smoothstep(0.35, 0.75, tall));
  float prof = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(topH * 0.55, topH, h));
  float base = fbm3(q * 0.00062 + vec3(0.0, cloudTime * 0.02, 0.0));
  float d = (base * 0.6 + cov * 0.78) * prof - 0.74;
  if (d < -0.12) return 0.0;
  if (!cheap) d -= (1.0 - fbm5(q * 0.0026)) * 0.3 * (0.4 + 0.6 * h);   // billow erosion
  else d -= 0.13;
  return clamp(d * 6.0, 0.0, 1.0);
}
// returns colour in rgb, transmittance in a
vec4 marchSky(vec3 ro, vec3 rd, float jitter){
  vec3 sky = skyBase(rd);
  vec4 res = vec4(sky, 1.0);
  if (rd.y < 0.012) return res;
  float t0 = (BASE - ro.y) / rd.y, t1 = (TOP - ro.y) / rd.y;
  t1 = min(t1, 90000.0);
  if (t0 >= t1) return res;
  const int N = 88;
  float dt = (t1 - t0) / float(N), t = t0 + dt * jitter;
  vec3 sunCol = vec3(2.9, 0.95, 0.3);
  float sd = dot(rd, sunDir);
  float phase = mix(0.0796 * (1.0 - 0.36) / pow(1.36 - 1.2 * sd, 1.5), 0.0796 * (1.0 - 0.04) / pow(1.04 + 0.4 * sd, 1.5), 0.45) * 12.566; phase = min(phase, 1.7);
  vec3 col = vec3(0.0); float T = 1.0;
  for (int i = 0; i < N; i++) {
    vec3 p = ro + rd * t;
    float d = cloudDensity(p, false);
    if (d > 0.002) {
      float od = 0.0, ls = 90.0;
      vec3 lp = p;
      for (int j = 0; j < 6; j++) { lp += sunDir * ls; od += cloudDensity(lp, true) * ls; ls *= 1.7; }
      float sunT = exp(-od * 0.045) * 0.96 + exp(-od * 0.005) * 0.04;
      float h = (p.y - BASE) / (TOP - BASE);
      vec3 amb = mix(vec3(0.055, 0.028, 0.055), vec3(0.03, 0.04, 0.11), h);
      vec3 L = sunCol * sunT * phase * (0.3 + 0.7 * (1.0 - exp(-d * 2.2))) + amb;
      float a = 1.0 - exp(-d * dt * 0.045);
      // distance haze: far clouds melt into the horizon glow
      float fogK = 1.0 - exp(-t * 0.000028);
      L = mix(L, sky * 1.05, fogK);
      col += T * a * L; T *= 1.0 - a;
      if (T < 0.01) break;
    }
    t += dt;
  }
  // thin high cirrus streaks catching the last light
  float ct = (9000.0 - ro.y) / rd.y; vec3 cp = ro + rd * ct;
  float ci = fbm5(vec3(cp.x * 0.00006 + 3.0, cp.z * 0.00025, 9.0)); ci = smoothstep(0.52, 0.8, ci) * exp(-ct * 0.000012) * smoothstep(0.012, 0.1, rd.y);
  vec3 cirr = mix(vec3(0.5, 0.2, 0.24), vec3(1.0, 0.45, 0.2), pow(0.5 + 0.5 * dot(normalize(rd.xz), normalize(sunDir.xz)), 2.0));
  vec3 behind = mix(sky, cirr, ci * 0.55);
  return vec4(col + behind * T, T);
}`;

const FSQ = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function makeSky(renderer, { sunDir, W, H }) {
  const sun = new THREE.Vector3(...sunDir).normalize();
  const shared = { sunDir: { value: sun }, cloudTime: { value: 0 }, jitSeed: { value: 0 } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };

  // --- equirect bake (full sphere), used for the reflection probe and as fallback
  const equiRT = new THREE.WebGLRenderTarget(1536, 768, { ...hdr, wrapS: THREE.RepeatWrapping });
  const equiMat = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, uniforms: { ...shared },
    fragmentShader: SKY_GLSL + `varying vec2 vUv; void main(){ float ph = (vUv.x - 0.5) * 6.2831853, th = (vUv.y - 0.5) * 3.14159265;
      vec3 d = vec3(cos(th) * cos(ph), sin(th), cos(th) * sin(ph));
      gl_FragColor = marchSky(vec3(0.0, 2.0, 0.0), d, hash13(vec3(gl_FragCoord.xy, 1.0))); }` });
  const bakeEqui = () => { const prev = renderer.getRenderTarget(); quad.material = equiMat; renderer.setRenderTarget(equiRT); renderer.render(qs, qc); renderer.setRenderTarget(prev); };

  // --- camera-projected cloud targets (main view and mirror view)
  const MARGIN = 1.22;
  const viewMat = new THREE.ShaderMaterial({ vertexShader: FSQ, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneFactor, blendAlpha: 0.25,
    uniforms: { ...shared, invVP: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() } },
    fragmentShader: SKY_GLSL + `uniform mat4 invVP; uniform vec3 camPos; varying vec2 vUv;
      void main(){ vec4 a = invVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 rd = normalize(a.xyz / a.w - camPos);
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + jitSeed * 5.588, vec2(0.06711056, 0.00583715))));
        gl_FragColor = marchSky(vec3(0.0, 2.0, 0.0), rd, j); }` });
  const mkView = (scale) => ({ rt: new THREE.WebGLRenderTarget(Math.round(W * scale), Math.round(H * scale), hdr), vp: new THREE.Matrix4(), cam: new THREE.PerspectiveCamera() });
  const main = mkView(0.8), mirror = mkView(0.4);
  const _inv = new THREE.Matrix4();
  function renderView(v, camera) {
    const c = v.cam; c.copy(camera, false);
    c.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * MARGIN));
    c.near = 1; c.far = 1e5; c.updateProjectionMatrix();
    c.position.copy(camera.position); c.quaternion.copy(camera.quaternion); c.updateMatrixWorld(true);
    v.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    viewMat.uniforms.invVP.value.copy(_inv.copy(v.vp).invert()); viewMat.uniforms.camPos.value.copy(c.position);
    const prev = renderer.getRenderTarget(), ac = renderer.autoClear; quad.material = viewMat; renderer.setRenderTarget(v.rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.autoClear = false;
    for (let i = 0; i < 4; i++) { shared.jitSeed.value = i; renderer.render(qs, qc); }   // four jittered marches averaged: no banding
    renderer.autoClear = ac; renderer.setRenderTarget(prev);
  }

  // --- dome
  const domeMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...shared, viewTex: { value: main.rt.texture }, VP0: { value: main.vp }, equi: { value: equiRT.texture }, useView: { value: 1 }, sunK: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D viewTex, equi; uniform mat4 VP0; uniform float useView, sunK; uniform vec3 sunDir; varying vec3 vD;
      void main(){ vec3 d = normalize(vD);
        vec2 e = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5);
        vec4 c = texture2D(equi, e);
        if (useView > 0.5) { vec4 q = VP0 * vec4(d, 0.0); vec2 uv = q.xy / q.w * 0.5 + 0.5;
          float k = q.w > 0.0 ? smoothstep(0.0, 0.03, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y))) : 0.0;
          if (k > 0.0) c = mix(c, texture2D(viewTex, uv), k); }
        // the sun itself: a small soft disc, dimmed by the cloud in front of it
        float sd = dot(d, sunDir);
        c.rgb += vec3(260.0, 105.0, 30.0) * smoothstep(0.99990, 0.99997, sd) * c.a * sunK * smoothstep(-0.005, 0.01, d.y);
        gl_FragColor = vec4(c.rgb, 1.0); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), domeMat);
  dome.scale.setScalar(5000); dome.frustumCulled = false; dome.renderOrder = -100;
  dome.onBeforeRender = () => {};

  // JS mirror of skyBase for sampling the ambient light
  const sxz = new THREE.Vector2(sun.x, sun.z).normalize();
  const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  function jsSky(d, o) {
    const y = Math.max(d.y, 0), l = Math.hypot(d.x, d.z) || 1e-5, mu = (d.x * sxz.x + d.z * sxz.y) / l, a = Math.pow(0.5 + 0.5 * mu, 2.2);
    let c = mix3([0.012, 0.03, 0.11], [0.075, 0.06, 0.19], Math.exp(-y * 3.2));
    c = mix3(c, mix3([0.14, 0.085, 0.17], [0.8, 0.26, 0.06], a), Math.exp(-y * (9 - 0.5 * a)));
    const m = Math.exp(-y * 3) * a * 0.35; c[0] += 0.85 * m; c[1] += 0.2 * m; c[2] += 0.32 * m;
    // clouds overhead scatter some warm light down
    c[0] += 0.05; c[1] += 0.035; c[2] += 0.045;
    o[0] += c[0]; o[1] += c[1]; o[2] += c[2];
  }
  return { dome, domeMat, main, mirror, renderView, bakeEqui, equiRT, shared, sun, jsSky,
    useMain() { domeMat.uniforms.viewTex.value = main.rt.texture; domeMat.uniforms.VP0.value = main.vp; },
    useMirror() { domeMat.uniforms.viewTex.value = mirror.rt.texture; domeMat.uniforms.VP0.value = mirror.vp; } };
}
