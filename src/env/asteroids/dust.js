// Dust and light in the field: a depth pre-pass, a ray-marched haze with dust streams,
// shadow shafts from the big rocks, the lighthouse beam as a marched cone, and lit dust motes.
import * as THREE from 'three';
import { rng } from '../../core/util.js';
import { noiseVolume } from './rocks.js';

export const NS = 8, NSTR = 3;

// GLSL shared by the haze and the motes: density field, rock shadows, beam.
const COMMON = `
  #define NS ${NS}
  #define NSTR ${NSTR}
  uniform highp sampler3D vol;
  uniform vec4 sph[NS];
  uniform vec3 sunDir; uniform vec3 sunCol;
  uniform vec4 stC[NSTR]; uniform vec4 stA[NSTR]; uniform vec4 stN[NSTR]; uniform vec4 stP[NSTR];
  uniform float uT; uniform float haze;
  uniform vec3 lampPos; uniform vec3 beamDir; uniform vec4 beamP; // tan(half angle), lamp radius, range, intensity
  uniform vec3 beamCol;
  float sunVis(vec3 p){
    float v = 1.0;
    for(int i = 0; i < NS; i++){
      vec3 c = sph[i].xyz - p; float b = dot(c, sunDir);
      if(b > 0.0){ float d2 = dot(c, c) - b * b, r2 = sph[i].w * sph[i].w; v *= smoothstep(r2 * 0.74, r2 * 1.06, d2); }
    }
    return v;
  }
  float lampVis(vec3 p){
    vec3 d = p - lampPos; float len = length(d); d /= len; float v = 1.0;
    for(int i = 0; i < NS; i++){
      vec3 c = sph[i].xyz - lampPos; float b = dot(c, d);
      if(b > 0.0 && b < len){ float d2 = dot(c, c) - b * b, r2 = sph[i].w * sph[i].w; v *= smoothstep(r2 * 0.8, r2 * 1.02, d2); }
    }
    return v;
  }
  // dust density (extinction per metre): thin haze thickest in the belt plane, plus ribbon streams
  uniform vec4 belt; // normal xyz, half thickness
  float densBase(vec3 p){
    vec4 n0 = texture(vol, p / 1300.0 + vec3(0.0, uT * 0.0012, 0.0));
    float h = dot(p, belt.xyz) / belt.w;
    return haze * (0.25 + 2.2 * exp(-h * h) * smoothstep(0.25, 0.8, n0.r + 0.25 * n0.b));
  }
  float densStream(int k, vec3 p){
    vec3 fl = stA[k].xyz;
    vec3 q = p - stC[k].xyz;
    float a = dot(q, fl), n = dot(q, stN[k].xyz);
    vec3 wv = cross(fl, stN[k].xyz); float w = dot(q, wv);
    vec4 n0 = texture(vol, vec3(a / 2600.0 - uT * 0.004, w / 700.0, 0.37 + float(k) * 0.31));
    n += stP[k].x * sin(a / stP[k].y + w / (stP[k].y * 0.7) + stP[k].z) + stP[k].x * 0.9 * (n0.g - 0.5) * 2.0;
    float th = stC[k].w * (0.45 + 1.1 * n0.b), wd = stA[k].w;
    float s = exp(-n * n / (th * th)) * exp(-w * w / (wd * wd));
    // filaments stretched along the flow
    vec4 n1 = texture(vol, vec3(a / 1700.0 - uT * 0.007, w / 190.0, n / 150.0) + float(k) * 0.23);
    vec4 n2 = texture(vol, vec3(a / 420.0 - uT * 0.02, w / 46.0, n / 40.0) + 0.5);
    float fil = smoothstep(0.42, 0.8, n1.r * 0.75 + n1.b * 0.4);
    return stN[k].w * s * (0.1 + 1.7 * fil * (0.45 + 1.1 * n2.g));
  }
  float dens(vec3 p){ float d = densBase(p); for(int k = 0; k < NSTR; k++) d += densStream(k, p); return d; }
  float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
  float phaseSun(float c){ return 0.5 * hg(c, 0.8) + 0.3 * hg(c, 0.25) + 0.2 * hg(c, -0.3); }
  // beam irradiance at p (no shadow)
  float beamAt(vec3 p){
    float s0 = beamP.y / beamP.x;
    vec3 q = p - (lampPos - beamDir * s0); float s = dot(q, beamDir);
    if(s < s0 * 0.98 || s > s0 + beamP.z) return 0.0;
    float rad = length(q - beamDir * s), rr = rad / (s * beamP.x);
    float prof = exp(-rr * rr * 1.6) * (1.0 - smoothstep(1.5, 1.9, rr));
    float fall = (s0 / s); fall = fall * mix(fall, 1.0, 0.45);
    return beamP.w * prof * fall * (1.0 - smoothstep(0.8, 1.0, (s - s0) / beamP.z));
  }
`;

export function makeAtmos({ renderer, scene, W, H, sunDir, sunCol, spheres, streams, lamp, belt }) {
  const depthTex = new THREE.DepthTexture(W, H, THREE.FloatType);
  const depthRT = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, depthTexture: depthTex, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  const v4 = n => Array.from({ length: n }, () => new THREE.Vector4());
  const U = {
    vol: { value: noiseVolume() }, tDepth: { value: depthTex },
    sph: { value: v4(NS) }, sunDir: { value: sunDir.clone() }, sunCol: { value: new THREE.Vector3(...sunCol) },
    stC: { value: v4(NSTR) }, stA: { value: v4(NSTR) }, stN: { value: v4(NSTR) }, stP: { value: v4(NSTR) },
    uT: { value: 0 }, haze: { value: 1.2e-5 }, belt: { value: new THREE.Vector4(0, 1, 0, 320) },
    lampPos: { value: lamp.pos.clone() }, beamDir: { value: new THREE.Vector3(1, 0, 0) }, beamP: { value: new THREE.Vector4(Math.tan(lamp.half), lamp.r0, lamp.range, lamp.I) },
    beamCol: { value: new THREE.Vector3(...lamp.col) },
    invProj: { value: new THREE.Matrix4() }, camW: { value: new THREE.Matrix4() }, nearFar: { value: new THREE.Vector2(1, 60000) },
    jit: { value: 0 }, ambCol: { value: new THREE.Vector3(0.006, 0.014, 0.03) }, res: { value: new THREE.Vector2(W, H) },
    lens: { value: new THREE.Vector3(0.007, 50, 2500) }, // aperture radius, focus distance, pixels per unit tan
  };
  U.belt.value.set(belt.x, belt.y, belt.z, 320);
  spheres.forEach((s, i) => { if (i < NS) U.sph.value[i].set(s[0], s[1], s[2], s[3]); });
  for (let i = spheres.length; i < NS; i++) U.sph.value[i].set(0, -1e6, 0, 1);
  streams.forEach((s, i) => {
    const a = new THREE.Vector3(...s.axis).normalize(), n = new THREE.Vector3(...s.normal);
    n.addScaledVector(a, -n.dot(a)).normalize();
    U.stC.value[i].set(s.c[0], s.c[1], s.c[2], s.thick); U.stA.value[i].set(a.x, a.y, a.z, s.width);
    U.stN.value[i].set(n.x, n.y, n.z, s.dens); U.stP.value[i].set(s.amp, s.wave, s.phase || 0, 0);
  });

  // ---- haze: full-screen march, drawn after everything else ----
  const hazeMat = new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      precision highp float; varying vec2 vUv;
      uniform sampler2D tDepth; uniform mat4 invProj; uniform mat4 camW; uniform vec2 nearFar; uniform float jit; uniform vec3 ambCol;
      ${COMMON}
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){
        float dz = texture2D(tDepth, vUv).x;
        vec4 ndc = vec4(vUv * 2.0 - 1.0, dz * 2.0 - 1.0, 1.0);
        vec4 vp = invProj * ndc; vp /= vp.w;
        vec3 ro = camW[3].xyz;
        vec3 wp = (camW * vec4(vp.xyz, 1.0)).xyz;
        vec3 rd = wp - ro; float dist = length(rd); rd /= dist;
        bool skyPix = dz > 0.999999;
        float tmax = skyPix ? 7000.0 : min(dist, 7000.0);
        float j = fract(ign(gl_FragCoord.xy) + jit);
        float cs = dot(rd, sunDir), ph = phaseSun(cs);
        vec3 L = vec3(0.0); float T = 1.0;
        // thin haze: a few jittered steps
        const int N = 7;
        for(int i = 0; i < N; i++){
          float x = (float(i) + j) / float(N);
          float t = tmax * x * x, dt = tmax * 2.0 * x / float(N);
          vec3 p = ro + rd * t;
          float d = densBase(p);
          vec3 S = d * (sunCol * ph * sunVis(p) + ambCol);
          float e = exp(-d * dt);
          L += T * S * (1.0 - e) / max(d, 1e-9);
          T *= e;
        }
        // ribbons: integrate each across its own slab where the ray crosses it
        float tk[NSTR]; float tauk[NSTR]; vec3 Lk[NSTR];
        for(int k = 0; k < NSTR; k++){
          tk[k] = 1e9; tauk[k] = 0.0; Lk[k] = vec3(0.0);
          float dn = dot(rd, stN[k].xyz);
          float t0 = -dot(ro - stC[k].xyz, stN[k].xyz) / (abs(dn) < 1e-4 ? 1e-4 : dn);
          float hw = min(2.1 * (stC[k].w * 1.3 + stP[k].x * 1.6) / max(abs(dn), 0.02), 2600.0);
          float a = max(t0 - hw, 0.0), b = min(t0 + hw, tmax);
          if(b > a){
            const int M = 7; float dt = (b - a) / float(M); float tau = 0.0; vec3 acc = vec3(0.0);
            for(int i = 0; i < M; i++){
              float t = a + (float(i) + fract(j + 0.618 * float(k + 1))) * dt;
              vec3 p = ro + rd * t;
              float d = densStream(k, p);
              if(d > 1e-7){
                float e = exp(-d * dt);
                acc += exp(-tau) * (sunCol * ph * sunVis(p) + ambCol) * (1.0 - e);
                tau += d * dt;
              }
            }
            tk[k] = clamp(t0, a, b); tauk[k] = tau; Lk[k] = acc;
          }
        }
        float Ts = 1.0;
        for(int k = 0; k < NSTR; k++){
          float att = exp(-haze * 0.8 * min(tk[k], tmax));
          for(int m = 0; m < NSTR; m++) if(m != k && tk[m] < tk[k]) att *= exp(-tauk[m]);
          L += Lk[k] * att; Ts *= exp(-tauk[k]);
        }
        T *= Ts;
        // beam: analytic ray / cone interval, marched separately
        float s0 = beamP.y / beamP.x, tanO = beamP.x * 1.9;
        float c2 = 1.0 / (1.0 + tanO * tanO);
        vec3 av = lampPos - beamDir * s0, co = ro - av;
        float db = dot(rd, beamDir), cb = dot(co, beamDir);
        float qa = db * db - c2, qb = 2.0 * (db * cb - dot(rd, co) * c2), qc = cb * cb - dot(co, co) * c2;
        float disc = qb * qb - 4.0 * qa * qc;
        float ta = 0.0, tb = -1.0;
        if(abs(qa) > 1e-7){
          if(qa < 0.0){ if(disc > 0.0){ float sq = sqrt(disc); ta = (-qb + sq) / (2.0 * qa); tb = (-qb - sq) / (2.0 * qa); } }
          else { if(disc > 0.0){ float sq = sqrt(disc); float t1 = (-qb - sq) / (2.0 * qa), t2 = (-qb + sq) / (2.0 * qa); if(db > 0.0){ ta = t2; tb = 1e9; } else { ta = -1e9; tb = t1; } } else { ta = -1e9; tb = 1e9; } }
        }
        // clip to the lit length of the beam and to the view ray
        float sA = s0, sB = s0 + beamP.z;
        if(abs(db) > 1e-6){ float u1 = (sA - cb) / db, u2 = (sB - cb) / db; ta = max(ta, min(u1, u2)); tb = min(tb, max(u1, u2)); }
        else if(cb < sA || cb > sB) tb = -1.0;
        ta = max(ta, 0.0); tb = min(tb, skyPix ? 30000.0 : dist);
        vec3 LB = vec3(0.0);
        if(tb > ta){
          const int NB = 12; float dtb = (tb - ta) / float(NB);
          float phb = 0.55 * hg(db, 0.6) + 0.45 * hg(db, -0.2);
          // transmittance from the camera to the beam, roughly
          for(int i = 0; i < NB; i++){
            float t = ta + (float(i) + fract(j + 0.37)) * dtb;
            vec3 p = ro + rd * t;
            float bi = beamAt(p);
            if(bi > 0.0){
              float d = dens(p) + 1.0e-3 * (0.35 + 1.3 * texture(vol, p / 90.0 + vec3(uT * 0.02, 0.0, 0.0)).r);
              LB += d * bi * lampVis(p) * dtb;
            }
          }
          LB *= beamCol * phb * exp(-haze * 1.2 * ta);
        }
        gl_FragColor = vec4(L + LB, T);
      }`,
  });
  const hazeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), hazeMat);
  hazeMesh.frustumCulled = false; hazeMesh.renderOrder = 900;
  scene.add(hazeMesh);

  // ---- motes: a wrapping box of fine dust around the camera ----
  const NP = 70000, BOX = 360;
  const r = rng(555), pos = new Float32Array(NP * 3), rnd = new Float32Array(NP * 4);
  for (let i = 0; i < NP; i++) { pos[i * 3] = r() * BOX; pos[i * 3 + 1] = r() * BOX; pos[i * 3 + 2] = r() * BOX; rnd[i * 4] = r(); rnd[i * 4 + 1] = r(); rnd[i * 4 + 2] = r(); rnd[i * 4 + 3] = r(); }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('rnd', new THREE.BufferAttribute(rnd, 4));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { ...U, box: { value: BOX }, gain: { value: 1 } }, transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `
      attribute vec4 rnd; uniform float box; uniform vec3 lens; uniform vec3 ambCol; uniform float gain;
      varying vec3 vCol; varying float vSoft;
      ${COMMON}
      void main(){
        vec3 drift = normalize(stA[0].xyz) * (4.0 + 5.0 * rnd.x) + (rnd.yzw - 0.5) * 1.6;
        vec3 p = position + drift * uT;
        p = cameraPosition + mod(p - cameraPosition + box * 0.5, box) - box * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float z = -mv.z;
        gl_Position = projectionMatrix * mv;
        float size = 0.012 + 0.05 * rnd.y * rnd.y * rnd.y;          // metres
        float px = size * lens.z / max(z, 0.1);
        float coc = abs(1.0 / max(z, 0.2) - 1.0 / lens.y) * lens.x * lens.z * 0.9;  // blur radius in pixels
        float ps = max(px + coc, 1.3);
        float d = dens(p);
        float dn = clamp(d / (haze * 12.0), 0.12, 4.0);
        float cs = dot(normalize(p - cameraPosition), sunDir);
        vec3 lit = sunCol * (phaseSun(cs) * 9.0 + 0.25) * sunVis(p) + ambCol * 2.0;
        float bi = beamAt(p); if(bi > 0.0) lit += beamCol * bi * lampVis(p) * 0.6;
        float fadeEdge = smoothstep(box * 0.5, box * 0.38, length(p - cameraPosition)) * smoothstep(1.5, 5.0, z);
        float tw = 0.6 + 0.8 * rnd.w;
        vCol = lit * dn * tw * fadeEdge * gain * (px * px) / (ps * ps) * 0.9;
        vSoft = ps;
        gl_PointSize = ps;
      }`,
    fragmentShader: `varying vec3 vCol; varying float vSoft;
      void main(){ vec2 c = gl_PointCoord * 2.0 - 1.0; float r2 = dot(c, c); if(r2 > 1.0) discard;
        float a = vSoft > 3.0 ? smoothstep(1.0, 0.75, r2) * (0.8 + 0.3 * r2) : exp(-r2 * 2.5);
        gl_FragColor = vec4(vCol * a, 1.0); }`,
  });
  const motes = new THREE.Points(pg, moteMat); motes.frustumCulled = false; motes.renderOrder = 800;
  scene.add(motes);

  // ---- depth pre-pass ----
  let hide = [], busy = false;
  const refresh = () => {
    hide = [];
    scene.traverse(o => {
      if (o.isPoints || o.isLine || o.isSprite) { hide.push(o); return; }
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.some(m => m.transparent || m.depthWrite === false || m.userData.noDepth)) hide.push(o);
    });
  };
  scene.onBeforeRender = (rdr, sc, cam) => {
    if (busy) return; busy = true;
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    const au = rdr.shadowMap.autoUpdate, prev = rdr.getRenderTarget(), bg = sc.background, env = sc.environment;
    rdr.shadowMap.autoUpdate = false; sc.overrideMaterial = depthMat; sc.background = null;
    rdr.setRenderTarget(depthRT); rdr.clear(); rdr.render(sc, cam);
    rdr.setRenderTarget(prev);
    sc.overrideMaterial = null; sc.background = bg; rdr.shadowMap.autoUpdate = au;
    hide.forEach((o, i) => { o.visible = vis[i]; });
    U.invProj.value.copy(cam.projectionMatrixInverse); U.camW.value.copy(cam.matrixWorld); U.nearFar.value.set(cam.near, cam.far);
    const lens = cam.userData.lens || {}, tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const focal = 0.015 / tanH;
    U.lens.value.set((focal / (2 * (lens.fstop || 8))) * (lens.dofScale ?? 1), lens.focus || 50, H / (2 * tanH));
    for (const h of api.hooks) h(cam);
    busy = false;
  };
  const api = { U, refresh, hazeMesh, motes, depthTex, moteMat, hazeMat, COMMON, hooks: [] };
  return api;
}
