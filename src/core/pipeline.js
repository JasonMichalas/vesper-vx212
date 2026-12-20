// Accumulation renderer: every frame is the average of N jittered renders.
// Each sample jitters the sub-pixel position (anti-aliasing), the lens position
// (real depth of field with real bokeh), the time (motion blur), and the lights
// (soft shadows, shadowed sky light). Then bloom, flare, tone map, grain.
import * as THREE from 'three';
import { halton, TAU } from './util.js';

// Diffuse sky light is supplied by a stochastic shadowed light per sample, so the
// unshadowed IBL diffuse term is turned down to a small residual fill.
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(
  'iblIrradiance += getIBLIrradiance( geometryNormal );',
  'iblIrradiance += getIBLIrradiance( geometryNormal ) * IBL_DIFFUSE;');
THREE.ShaderChunk.common = '#ifndef IBL_DIFFUSE\n#define IBL_DIFFUSE 0.22\n#endif\n#ifndef DIRECT_SPEC\n#define DIRECT_SPEC 0.0\n#endif\n' + THREE.ShaderChunk.common;
// Lights are sampled as many discrete directions per frame, which would stipple glossy
// highlights. Lights therefore give shadowed diffuse only; all specular comes from the
// environment probe, which contains the same softboxes / sun.
THREE.ShaderChunk.lights_physical_pars_fragment = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('clearcoatSpecularDirect += ccIrradiance *', 'clearcoatSpecularDirect += DIRECT_SPEC * ccIrradiance *')
  .replace('reflectedLight.directSpecular += irradiance * specularBRDF', 'reflectedLight.directSpecular += DIRECT_SPEC * irradiance * specularBRDF');

const FSQ_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function fsPass(frag, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
}

export class Pipeline {
  constructor(renderer, w, h) {
    this.r = renderer; this.w = w; this.h = h;
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false };
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, { ...hdr, depthBuffer: true, samples: 4 });
    this.accRT = new THREE.WebGLRenderTarget(w, h, { ...hdr, type: THREE.FloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.mips = [];
    let mw = w, mh = h;
    for (let i = 0; i < 7; i++) {
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1);
      this.mips.push({ d: new THREE.WebGLRenderTarget(mw, mh, hdr), u: new THREE.WebGLRenderTarget(mw, mh, hdr) });
    }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qscene = new THREE.Scene(); this.qscene.add(this.quad);
    this.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.addMat = fsPass(`uniform sampler2D tex; uniform float k; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tex, vUv).rgb; c = min(c, vec3(4000.0)); gl_FragColor = vec4(c * k, k); }`,
      { tex: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });

    this.downMat = fsPass(`uniform sampler2D tex; uniform vec2 px; uniform float first; varying vec2 vUv;
      vec3 S(vec2 o){ vec3 c = texture2D(tex, vUv + o * px).rgb; if(first > 0.5){ float l = max(c.r, max(c.g, c.b)); c *= 1.0 / (1.0 + l * 0.02); } return c; }
      void main(){
        vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0,0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2));
        vec3 j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
        vec3 o = e*0.125 + (a+c+g+i)*0.03125 + (b+d+f+h)*0.0625 + (j+k+l+m)*0.125;
        gl_FragColor = vec4(o,1.0); }`, { tex: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });

    this.upMat = fsPass(`uniform sampler2D tex; uniform sampler2D base; uniform vec2 px; uniform float mixK; varying vec2 vUv;
      void main(){ vec3 s = vec3(0.0);
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w = (x==0?2.0:1.0)*(y==0?2.0:1.0); s += w * texture2D(tex, vUv + vec2(x,y)*px).rgb; }
        s /= 16.0; gl_FragColor = vec4(mix(texture2D(base, vUv).rgb, s, mixK), 1.0); }`,
      { tex: { value: null }, base: { value: null }, px: { value: new THREE.Vector2() }, mixK: { value: 0.6 } });

    this.finalMat = fsPass(`
      uniform sampler2D tex; uniform sampler2D bloom; uniform vec2 res; uniform float exposure, bloomK, grain, ca, vignette, seed, contrast, sat;
      uniform vec3 lift, gain;
      varying vec2 vUv;
      vec3 RRTAndODTFit(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
      vec3 aces(vec3 c){
        const mat3 I = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
        const mat3 O = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
        c = I * c; c = RRTAndODTFit(c); return clamp(O * c, 0.0, 1.0); }
      float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      vec3 fetch(vec2 uv){ return texture2D(tex, uv).rgb * (1.0 - bloomK) + texture2D(bloom, uv).rgb * bloomK; }
      void main(){
        vec2 d = vUv - 0.5; float r2 = dot(d, d);
        vec2 off = d * r2 * ca;
        vec3 c = vec3(fetch(vUv - off).r, fetch(vUv).g, fetch(vUv + off).b);
        c *= exposure;
        c *= mix(1.0, smoothstep(0.95, 0.15, r2 * 1.35), vignette);
        c = aces(c * 1.05);
        c = pow(c, vec3(1.0/2.2));
        float l = dot(c, vec3(0.2126,0.7152,0.0722));
        c = mix(vec3(l), c, sat);
        c = (c - 0.5) * contrast + 0.5;
        c = c * gain + lift * (1.0 - c);
        float g = hash(gl_FragCoord.xy + seed * 91.7) + hash(gl_FragCoord.xy * 1.37 + seed * 13.1) - 1.0;
        c += g * grain * (0.35 + 0.65 * (1.0 - l));
        c += (hash(gl_FragCoord.xy * 0.7 + 3.3) - 0.5) / 255.0;
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`, {
      tex: { value: null }, bloom: { value: null }, res: { value: new THREE.Vector2(w, h) },
      exposure: { value: 1 }, bloomK: { value: 0.06 }, grain: { value: 0.022 }, ca: { value: 0.012 }, vignette: { value: 0.55 },
      seed: { value: 0 }, contrast: { value: 1.04 }, sat: { value: 1.04 },
      lift: { value: new THREE.Vector3(0, 0, 0) }, gain: { value: new THREE.Vector3(1, 1, 1) },
    });
    this._proj = new THREE.Matrix4();
    this._pos = new THREE.Vector3();
    this._right = new THREE.Vector3(); this._up = new THREE.Vector3();
  }

  _blit(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.qscene, this.qcam);
  }

  // stage: { scene, camera, update(t), jitter(i, n, u) }, look: per-shot grade.
  render(stage, t, { samples = 32, dt = 1 / 60, shutter = 0.5, frame = 0 } = {}) {
    // optional once-per-frame hook (e.g. to render a cloud layer or probes at the frame's centre time)
    if (stage.begin) stage.begin(t, { samples, frame, pipeline: this });
    const r = this.r, cam = stage.camera, n = samples;
    r.setRenderTarget(this.accRT); r.setClearColor(0x000000, 0); r.clear();
    r.autoClear = true;
    this.addMat.uniforms.k.value = 1 / n;
    this.addMat.uniforms.tex.value = this.sceneRT.texture;
    for (let i = 0; i < n; i++) {
      const idx = i + 1 + (stage.still ? 0 : frame * 0); // fixed pattern: no flicker between frames
      const u = [halton(idx, 2), halton(idx, 3), halton(idx, 5), halton(idx, 7), halton(idx, 11), halton(idx, 13), halton(idx, 17), halton(idx, 19)];
      const ts = n > 1 ? t + (u[2] - 0.5) * shutter * dt : t;
      stage.update(ts);
      if (stage.jitter) stage.jitter(i, n, u);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
      this._proj.copy(cam.projectionMatrix);
      this._pos.copy(cam.position);
      // lens sample on a slightly rounded 7-blade aperture
      const lens = cam.userData.lens || {};
      const focal = (0.030 / 2) / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
      const ap = (focal / (2 * (lens.fstop || 8))) * (lens.dofScale ?? 1);
      let lx = 0, ly = 0;
      if (n > 1 && ap > 0) {
        const a = u[3] * TAU, blades = 7, seg = TAU / blades;
        const poly = Math.cos(seg / 2) / Math.cos(((a % seg) + seg) % seg - seg / 2);
        const rad = Math.sqrt(u[4]) * (0.55 + 0.45 * poly) * ap;
        lx = Math.cos(a) * rad; ly = Math.sin(a) * rad;
      }
      const focus = lens.focus || 10;
      const e = cam.projectionMatrix.elements;
      if (n > 1) {
        e[8] += (u[0] - 0.5) * 2 / this.w - e[0] * lx / focus;
        e[9] += (u[1] - 0.5) * 2 / this.h - e[5] * ly / focus;
      }
      this._right.setFromMatrixColumn(cam.matrixWorld, 0); this._up.setFromMatrixColumn(cam.matrixWorld, 1);
      cam.position.addScaledVector(this._right, lx).addScaledVector(this._up, ly);
      cam.updateMatrixWorld(true);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      r.setRenderTarget(this.sceneRT);
      r.render(stage.scene, cam);
      cam.position.copy(this._pos); cam.projectionMatrix.copy(this._proj);
      r.autoClear = false;
      this._blit(this.addMat, this.accRT);
      r.autoClear = true;
    }
    // bloom chain
    let src = this.accRT.texture, sw = this.w, sh = this.h;
    for (let i = 0; i < this.mips.length; i++) {
      const m = this.mips[i];
      this.downMat.uniforms.tex.value = src; this.downMat.uniforms.px.value.set(1 / sw, 1 / sh);
      this.downMat.uniforms.first.value = i === 0 ? 1 : 0;
      this._blit(this.downMat, m.d);
      src = m.d.texture; sw = m.d.width; sh = m.d.height;
    }
    let up = this.mips[this.mips.length - 1].d;
    for (let i = this.mips.length - 2; i >= 0; i--) {
      const m = this.mips[i];
      this.upMat.uniforms.tex.value = up.texture; this.upMat.uniforms.base.value = m.d.texture;
      this.upMat.uniforms.px.value.set(1 / up.width, 1 / up.height);
      this._blit(this.upMat, m.u);
      up = m.u;
    }
    const fu = this.finalMat.uniforms, look = stage.look || {};
    fu.tex.value = this.accRT.texture; fu.bloom.value = up.texture;
    fu.exposure.value = look.exposure ?? 1; fu.bloomK.value = look.bloom ?? 0.06;
    fu.grain.value = look.grain ?? 0.022; fu.ca.value = look.ca ?? 0.012; fu.vignette.value = look.vignette ?? 0.55;
    fu.contrast.value = look.contrast ?? 1.04; fu.sat.value = look.sat ?? 1.04;
    fu.lift.value.fromArray(look.lift || [0, 0, 0]); fu.gain.value.fromArray(look.gain || [1, 1, 1]);
    fu.seed.value = frame % 997;
    this._blit(this.finalMat, null);
  }
}
