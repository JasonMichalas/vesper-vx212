// Lens flare for the sun and the beacon lamp: glow, anamorphic streak, iris spikes, ghosts.
// Visibility is read from the depth pre-pass so rocks and structures occlude the flare.
import * as THREE from 'three';

export function makeFlare({ scene, depthTex, W, H }) {
  // kind: 0 glow, 1 streak, 2 ghost, 3 ring, 4 spikes
  const E = [];
  const add = (src, kind, axis, size, asp, I, col) => E.push({ src, kind, axis, size, asp, I, col });
  // sun (src 0)
  add(0, 0, 0, 0.55, 1, 0.5, [1.0, 0.7, 0.4]); add(0, 0, 0, 0.16, 1, 1.6, [1.0, 0.85, 0.65]);
  add(0, 4, 0, 0.75, 1, 0.55, [1.0, 0.8, 0.55]); add(0, 1, 0, 1.5, 0.035, 0.5, [1.0, 0.6, 0.35]);
  add(0, 3, 0, 0.42, 1, 0.05, [1.0, 0.6, 0.4]);
  for (const [ax, s, I, c] of [[0.45, 0.05, 0.05, [0.4, 0.9, 0.7]], [0.8, 0.09, 0.04, [0.9, 0.5, 0.3]], [1.25, 0.035, 0.07, [0.5, 0.7, 1.0]], [1.6, 0.14, 0.03, [0.9, 0.7, 0.4]], [1.95, 0.07, 0.04, [0.5, 1.0, 0.8]], [2.3, 0.2, 0.02, [0.7, 0.5, 1.0]]]) add(0, 2, ax, s, 1, I, c);
  // lamp (src 1)
  add(1, 0, 0, 0.9, 1, 0.55, [0.6, 1.0, 0.93]); add(1, 0, 0, 0.22, 1, 2.2, [0.85, 1.0, 0.97]);
  add(1, 4, 0, 1.1, 1, 0.9, [0.7, 1.0, 0.95]); add(1, 1, 0, 2.6, 0.022, 1.1, [0.45, 0.85, 1.0]); add(1, 1, 0, 1.2, 0.05, 0.5, [0.7, 1.0, 0.95]);
  add(1, 3, 0, 0.5, 1, 0.07, [0.5, 1.0, 0.85]);
  for (const [ax, s, I, c] of [[0.35, 0.04, 0.06, [0.5, 1.0, 0.9]], [0.7, 0.11, 0.035, [0.3, 0.7, 1.0]], [1.2, 0.05, 0.06, [1.0, 0.7, 0.5]], [1.55, 0.17, 0.03, [0.4, 1.0, 0.8]], [1.9, 0.06, 0.05, [0.9, 0.6, 1.0]], [2.4, 0.26, 0.02, [0.5, 0.9, 1.0]]]) add(1, 2, ax, s, 1, I, c);
  const n = E.length, base = new THREE.PlaneGeometry(2, 2);
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position);
  const a0 = new Float32Array(n * 4), a1 = new Float32Array(n * 4), a2 = new Float32Array(n * 2);
  E.forEach((e, i) => { a0.set([e.axis, e.size, e.asp, e.I], i * 4); a1.set([e.col[0], e.col[1], e.col[2], e.kind], i * 4); a2.set([e.src, i * 0.37], i * 2); });
  g.setAttribute('a0', new THREE.InstancedBufferAttribute(a0, 4)); g.setAttribute('a1', new THREE.InstancedBufferAttribute(a1, 4)); g.setAttribute('a2', new THREE.InstancedBufferAttribute(a2, 2));
  g.instanceCount = n;
  const U = {
    tDepth: { value: depthTex }, srcPos: { value: [new THREE.Vector4(), new THREE.Vector4()] }, srcI: { value: new THREE.Vector2(1, 0) },
    asp: { value: W / H }, res: { value: new THREE.Vector2(W, H) }, nearFar: { value: new THREE.Vector2(1, 60000) }, gain: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `
      attribute vec4 a0; attribute vec4 a1; attribute vec2 a2;
      uniform sampler2D tDepth; uniform vec4 srcPos[2]; uniform vec2 srcI; uniform float asp; uniform vec2 res; uniform vec2 nearFar; uniform float gain;
      varying vec2 vQ; varying vec4 vCol; varying float vI;
      float lin(float d){ float n = nearFar.x, f = nearFar.y; return n * f / (f - d * (f - n)); }
      void main(){
        int s = int(a2.x + 0.5);
        vec4 sp = s == 0 ? srcPos[0] : srcPos[1];
        vec4 cp = sp.w > 0.5 ? projectionMatrix * viewMatrix * vec4(sp.xyz, 1.0) : projectionMatrix * vec4(mat3(viewMatrix) * sp.xyz, 0.0);
        float I = (s == 0 ? srcI.x : srcI.y) * a0.w * gain;
        vec2 ndc = cp.xy / max(cp.w, 1e-4);
        float vis = 0.0;
        if(cp.w > 0.0){
          float sd = sp.w > 0.5 ? cp.w : 1e9;
          for(int i = 0; i < 9; i++){
            float fi = float(i); vec2 o = i == 0 ? vec2(0.0) : vec2(cos(fi * 0.785), sin(fi * 0.785)) * (i > 4 ? 5.0 : 2.5) / res;
            vec2 uv = ndc * 0.5 + 0.5 + o;
            float dz = texture2D(tDepth, clamp(uv, 0.001, 0.999)).x;
            float zl = dz > 0.999999 ? 1e9 : lin(dz);
            vis += (sp.w > 0.5 ? step(sd - 12.0, zl) : step(1e8, zl)) / 9.0;
          }
          vec2 e = smoothstep(vec2(1.25), vec2(0.9), abs(ndc)); vis *= e.x * e.y;
        }
        vI = I * vis; vCol = a1;
        vec2 c = ndc * (1.0 - a0.x);
        vec2 q = position.xy; vQ = q;
        vec2 sz = vec2(a0.y / asp, a0.y * a0.z);
        gl_Position = vI > 1e-5 ? vec4(c + q * sz, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vQ; varying vec4 vCol; varying float vI;
      void main(){
        float r = length(vQ); int k = int(vCol.a + 0.5); float v = 0.0;
        if(k == 0){ v = exp(-r * r * 9.0) + 0.35 * exp(-r * 3.2) * (1.0 - smoothstep(0.7, 1.0, r)); }
        else if(k == 1){ v = exp(-abs(vQ.y) * 7.0) * exp(-vQ.x * vQ.x * 6.0) * (1.0 - smoothstep(0.75, 1.0, abs(vQ.x))) * (1.0 - smoothstep(0.6, 1.0, abs(vQ.y))); }
        else if(k == 2){ float a = atan(vQ.y, vQ.x); float seg = 0.8976; float poly = cos(seg * 0.5) / cos(mod(a, seg) - seg * 0.5); float rr = r / (0.82 * poly);
          v = (1.0 - smoothstep(0.92, 1.0, rr)) * (0.45 + 0.55 * smoothstep(0.5, 1.0, rr)); }
        else if(k == 3){ v = exp(-(r - 0.8) * (r - 0.8) * 160.0); }
        else { float a = atan(vQ.y, vQ.x); float sp = pow(abs(cos(a * 7.0 + 0.4)), 60.0) + 0.5 * pow(abs(cos(a * 3.5 + 1.1)), 240.0);
          v = sp * exp(-r * 4.5) * (1.0 - smoothstep(0.6, 1.0, r)); }
        gl_FragColor = vec4(vCol.rgb * v * vI, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 1000;
  scene.add(mesh);
  return { mesh, U };
}
