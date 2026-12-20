// Assembles the hero fighter. Everything is generated in code.
import * as THREE from 'three';
import { buildBodyGeometry } from './body.js';
import { paintTop, paintBottom } from './paint_body.js';
import { rng } from '../core/util.js';

// tiling micro-detail: breaks up roughness and tone so close-ups never look flat
let microTex;
function micro() {
  if (microTex) return microTex;
  const n = 256, d = new Uint8Array(n * n * 4), r = rng(4242);
  for (let i = 0; i < n * n; i++) { d[i * 4] = 255 * r(); d[i * 4 + 1] = 255 * r(); d[i * 4 + 2] = 255 * r(); d[i * 4 + 3] = 255; }
  // blur once for a softer grain, keep one sharp channel
  const b = new Uint8Array(d);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const c of [0, 1]) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += d[(((y + j + n) % n) * n + ((x + i + n) % n)) * 4 + c]; b[(y * n + x) * 4 + c] = s / 9; }
  microTex = new THREE.DataTexture(b, n, n, THREE.RGBAFormat); microTex.wrapS = microTex.wrapT = THREE.RepeatWrapping; microTex.minFilter = THREE.LinearMipmapLinearFilter; microTex.magFilter = THREE.LinearFilter; microTex.generateMipmaps = true; microTex.anisotropy = 8; microTex.needsUpdate = true;
  return microTex;
}
export function addMicro(mat, scale = [520, 340]) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.microTex = { value: micro() }; sh.uniforms.microScale = { value: new THREE.Vector2(...scale) };
    sh.fragmentShader = 'uniform sampler2D microTex; uniform vec2 microScale;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef USE_MAP
        vec3 mcA = texture2D(microTex, vMapUv * microScale).rgb, mcB = texture2D(microTex, vMapUv * microScale * 0.23 + 0.37).rgb;
        roughnessFactor = clamp(roughnessFactor * (0.74 + 0.3 * mcA.r + 0.26 * mcB.g), 0.045, 1.0);
        diffuseColor.rgb *= 0.95 + 0.06 * mcB.r + 0.04 * mcA.g;
        #endif`);
  };
  mat.customProgramCacheKey = () => 'micro';
  return mat;
}

export function skinMaterial(tex, extra = {}) {
  return addMicro(new THREE.MeshPhysicalMaterial({
    map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.ormMap, metalnessMap: tex.ormMap,
    roughness: 1, metalness: 1, clearcoat: 0.55, clearcoatRoughness: 0.14, normalScale: new THREE.Vector2(1, 1),
    alphaTest: 0.5, ...extra,
  }));
}

// One fighter per page: every stage gets the same instance (its textures are large), and
// whichever scene is on screen holds it.
let shared = null;
export const sharedFighter = () => shared;
export async function buildFighter(renderer, opts = {}) {
  if (!shared) shared = await buildFighterOnce(renderer, opts);
  return shared;
}
async function buildFighterOnce(renderer, { texRes = 4096, parts = {} } = {}) {
  // ?tex=2048 caps the hull texture size on every stage (for low GPU memory)
  const params = new URLSearchParams(location.search);
  const cap = +(params.get('tex') ?? (['fly', 'stage', 'capture'].some(k => params.has(k)) ? 0 : 1024)); if (cap) texRes = Math.min(texRes, cap);
  const group = new THREE.Group(); group.name = 'fighter';
  const top = paintTop(renderer, texRes), bottom = paintBottom(renderer, texRes);
  const body = new THREE.Mesh(buildBodyGeometry(), [skinMaterial(top), skinMaterial(bottom, { clearcoat: 0.12, normalScale: new THREE.Vector2(0.7, 0.7) })]);
  body.castShadow = body.receiveShadow = true;
  group.add(body);
  const api = { group, body, throttle: 0.3, gear: 1, update() {} };
  const mods = [];
  for (const name of ['cockpit', 'engines', 'fins', 'gear', 'details']) {
    if (parts[name] === false) continue;
    const m = await import(`./${name}.js`); mods.push(m.build(renderer, api));
  }
  api.update = (t, s = {}) => { for (const m of mods) if (m && m.update) m.update(t, { throttle: api.throttle, gear: api.gear, ...s }); };
  return api;
}
