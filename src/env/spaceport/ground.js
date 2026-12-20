// Wet apron: procedural concrete slabs with tar joints, stains, puddles and painted
// markings, a planar reflection of the whole scene, and pools of lamp light.
import * as THREE from 'three';
import { TAU } from '../../core/util.js';

export const MARK = { x0: -70, z0: -90, size: 180 }; // world square covered by the markings canvas

function markings(renderer) {
  const N = 4096, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), k = N / MARK.size;
  const X = x => (x - MARK.x0) * k, Z = z => (z - MARK.z0) * k;
  g.lineCap = 'butt'; g.lineJoin = 'round';
  const Y = '#e3a51a', Wt = '#d9d6cc', R = '#c2321c';
  const line = (pts, w, col, dash) => { g.strokeStyle = col; g.lineWidth = w * k; g.setLineDash((dash || []).map(d => d * k)); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.stroke(); g.setLineDash([]); };
  const arc = (cx, cz, r, a0, a1, w, col) => { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.arc(X(cx), Z(cz), r * k, a0, a1); g.stroke(); };
  // lead-in line: black-edged yellow centreline through the stand, curving onto the taxiway
  for (const [w, col] of [[0.5, '#0c0c0c'], [0.22, Y]]) {
    line([[-52, 0], [44, 0]], w, col); arc(44, 26, 26, -Math.PI / 2, 0, w, col); line([[70, 26], [70, 90]], w, col);
    arc(44, -26, 26, 0, Math.PI / 2, w, col); line([[70, -26], [70, -90]], w, col);
  }
  // taxiway edge: double yellow, and dashed far edge
  line([[58, -90], [58, 90]], 0.15, Y); line([[58.45, -90], [58.45, 90]], 0.15, Y);
  line([[82, -90], [82, 90]], 0.15, Y, [3, 3]);
  // stand box and safety zone (red, hatched)
  line([[-16, -13], [22, -13], [22, 13], [-16, 13], [-16, -13]], 0.2, R);
  g.save(); g.beginPath(); g.rect(X(-16), Z(13), 38 * k, 4 * k); g.rect(X(-16), Z(-17), 38 * k, 4 * k); g.clip();
  for (let x = -40; x < 40; x += 1.6) line([[x, -18], [x + 5, 18]], 0.22, R); g.restore();
  // nose-wheel stop bar and stop marks with labels
  line([[5.35, -2.2], [5.35, 2.2]], 0.3, Y);
  g.fillStyle = Y; g.font = `bold ${1.5 * k}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const txt = (s, x, z, rot, size, col = Y) => { g.save(); g.translate(X(x), Z(z)); g.rotate(rot); g.fillStyle = col; g.font = `bold ${size * k}px Arial`; g.fillText(s, 0, 0); g.restore(); };
  txt('STOP', 7.4, 3.6, Math.PI / 2, 1.1); txt('S7', 30, 0, Math.PI / 2, 4.6); txt('S7', -30, 6, Math.PI / 2, 3);
  txt('NO PARKING', 3, 15, 0, 1.25, Wt); txt('NO PARKING', 3, -15, 0, 1.25, Wt);
  txt('MAX SPAN 14 M', -8, -11.6, 0, 0.7, Wt); txt('FUEL', 6, -20.5, 0, 1.4, Wt);
  // service road: white edges, dashed centre, zebra crossing
  line([[-70, -24], [56, -24]], 0.15, Wt); line([[-70, -32], [56, -32]], 0.15, Wt); line([[-70, -28], [56, -28]], 0.15, Wt, [2, 4]);
  for (let z = -31.4; z < -24.2; z += 1.2) line([[-22, z], [-18, z]], 0.6, Wt);
  // equipment parking bays
  for (let i = 0; i < 6; i++) line([[-44 + i * 5, -22], [-44 + i * 5, -15], [-39 + i * 5, -15]], 0.12, Wt);
  // second stand further along (empty), circle helipad style marker
  arc(-48, 40, 9, 0, TAU, 0.35, Y); txt('H', -48, 40, Math.PI / 2, 9, Wt); line([[-70, 40], [-57, 40]], 0.22, Y);
  // wear: scuff the paint
  g.globalCompositeOperation = 'destination-out';
  let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26000; i++) { g.globalAlpha = 0.25 + 0.6 * r(); const x = r() * N, y = r() * N, w = 1 + r() * 5; g.fillRect(x, y, w, 1 + r() * 2.5); }
  for (let i = 0; i < 160; i++) { g.globalAlpha = 0.12; g.fillRect(r() * N, r() * N, 30 + r() * 260, 2 + r() * 7); } // tyre scrubs
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function makeGround(renderer, { y, W, H, lamps }) {
  const NL = lamps.length;
  const reflRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const uni = {
    reflTex: { value: reflRT.texture }, reflM: { value: new THREE.Matrix4() }, markTex: { value: markings(renderer) },
    markRect: { value: new THREE.Vector3(MARK.x0, MARK.z0, MARK.size) },
    lampP: { value: lamps.map(l => new THREE.Vector4(l.p[0], l.p[1], l.p[2], l.r || 0)) }, lampC: { value: lamps.map(l => new THREE.Vector3(...l.c)) },
    wetK: { value: 1 },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = 'uniform mat4 reflM; varying vec3 vWp; varying vec4 vRefl;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vRefl = reflM * vec4(vWp, 1.0);');
    sh.fragmentShader = `uniform sampler2D reflTex, markTex; uniform vec3 markRect; uniform vec4 lampP[${NL}]; uniform vec3 lampC[${NL}]; uniform float wetK;
      varying vec3 vWp; varying vec4 vRefl;
      float gh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float gn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }
      float gf(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*gn(p); p = p*2.03 + 17.3; a *= 0.5; } return s / 0.97; }
      float gPud; vec3 gNw; float gRough;
      ` + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 w = vWp.xz; float dist = length(cameraPosition - vWp); float lodK = smoothstep(260.0, 60.0, dist);
        vec2 sl = w / 7.5 + 0.5, sf = abs(fract(sl) - 0.5);
        float jw = 0.004 + dist * 0.00006; float joint = smoothstep(0.5 - jw * 2.0, 0.5 - jw, max(sf.x, sf.y)) * lodK;
        float slab = gh(floor(sl));
        float n1 = gf(w * 0.33), n2 = gf(w * 2.7), n3 = gf(w * 0.055 + 3.0), n4 = gn(w * 23.0);
        vec3 conc = mix(vec3(0.1, 0.105, 0.115), vec3(0.2, 0.2, 0.195), n1) * (0.82 + 0.34 * slab);
        conc *= 0.78 + 0.3 * n2 + 0.16 * n4 * lodK;
        conc = mix(conc, vec3(0.035, 0.032, 0.03), smoothstep(0.6, 0.82, gf(w * vec2(0.07, 0.7) + 11.0)) * 0.55);     // rubber and oil along the travel direction
        conc = mix(conc, conc * vec3(0.72, 0.6, 0.45), smoothstep(0.66, 0.8, gf(w * 0.5 + 40.0)) * 0.5);               // rust-water stains
        vec2 muv = (w - markRect.xy) / markRect.z; vec4 mk = vec4(0.0);
        if (muv.x > 0.0 && muv.x < 1.0 && muv.y > 0.0 && muv.y < 1.0) mk = texture2D(markTex, muv);
        float paint = mk.a * (0.72 + 0.28 * n2);
        vec3 alb = mix(conc, mk.rgb * (0.7 + 0.3 * n1), paint);
        alb = mix(alb, vec3(0.02), joint * 0.9);
        // water: thin film everywhere, standing puddles in the low spots (slab edges sag, joints hold water)
        float low = n3 * 0.62 + gf(w * 0.16 + 7.0) * 0.48 + joint * 0.08 - paint * 0.03;
        gPud = smoothstep(0.6, 0.635, low) * wetK;
        float damp = mix(0.55, 1.0, smoothstep(0.35, 0.6, low)) * wetK;
        alb *= mix(1.0, 0.42, damp); alb = mix(alb, alb * 0.55, gPud);
        gRough = mix(mix(0.85, 0.3 + 0.28 * n2 + 0.12 * n4, damp), 0.012, gPud);
        // bumps: fine grain on damp concrete, glass-flat puddles with a slow breeze ripple
        float e = 0.06; vec2 gr = vec2(gf((w + vec2(e, 0.0)) * 2.7) - n2, gf((w + vec2(0.0, e)) * 2.7) - n2) / e;
        vec2 rip = vec2(gn(w * 9.0 + 3.0) - 0.5, gn(w * 9.0 + 71.0) - 0.5) * 0.012;
        gNw = normalize(vec3(-mix(gr * 0.035 * lodK, rip * 0.4, gPud), 1.0).xzy);
        diffuseColor.rgb = alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNw, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 V = normalize(cameraPosition - vWp);
          float F = 0.022 + 0.978 * pow(1.0 - clamp(dot(V, gNw), 0.0, 1.0), 5.0);
          vec2 ruv = vRefl.xy / vRefl.w + gNw.xz * vec2(0.35, 0.6);
          // rough film smears reflections into long vertical streaks; puddles stay mirror sharp
          float sp = gRough * 0.11, lod = gRough * 8.5; vec3 refl = vec3(0.0); float ws = 0.0;
          for (int i = -3; i <= 3; i++) { float fi = float(i) / 3.0, wgt = 1.0 - 0.6 * abs(fi); refl += wgt * textureLod(reflTex, ruv + vec2(fi * sp * 0.12, fi * sp), lod).rgb; ws += wgt; }
          refl /= ws;
          float k = mix(0.42 * (1.0 - gRough * 0.8), 1.0, gPud);
          reflectedLight.indirectSpecular += refl * F * k;
          vec3 E = vec3(0.0);
          for (int i = 0; i < ${NL}; i++) { vec3 d = lampP[i].xyz - vWp; float d2 = dot(d, d) + 1.0; float c = d.y / sqrt(d2);
            float cone = lampP[i].w > 0.0 ? smoothstep(lampP[i].w * 1.25, lampP[i].w * 0.4, length(d.xz)) : 1.0;
            E += lampC[i] * c * c * cone / d2; }
          reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * E; }`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; mesh.receiveShadow = true;

  // mirror camera (same construction as a planar reflector)
  const vcam = new THREE.PerspectiveCamera(), rot = new THREE.Matrix4(), n = new THREE.Vector3(0, 1, 0), o = new THREE.Vector3(0, y, 0);
  const v = new THREE.Vector3(), look = new THREE.Vector3(), tgt = new THREE.Vector3();
  function setMirror(camera) {
    rot.extractRotation(camera.matrixWorld);
    v.subVectors(o, camera.position).reflect(n).negate().add(o);
    look.set(0, 0, -1).applyMatrix4(rot).add(camera.position);
    tgt.subVectors(o, look).reflect(n).negate().add(o);
    vcam.position.copy(v); vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); vcam.lookAt(tgt);
    vcam.near = camera.near; vcam.far = camera.far; vcam.fov = camera.fov; vcam.aspect = camera.aspect; vcam.updateMatrixWorld(true);
    vcam.projectionMatrix.copy(camera.projectionMatrix); vcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    uni.reflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    return vcam;
  }
  return { mesh, mat, reflRT, uni, vcam, setMirror };
}
