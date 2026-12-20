// Gold, enamel and patina materials for the ring. All of them take real specular
// from the core light (DIRECT_SPEC on), a moving light pattern cast by the core's
// fretwork cages (same function drives the light shafts), and a tiling micro detail.
import * as THREE from 'three';
import { microTexture } from './tiles.js';

// shared uniforms: world→cage rotation of the two fretwork shells, pattern strength
export const U = {
  cageA: { value: new THREE.Matrix3() }, cageB: { value: new THREE.Matrix3() },
  goboLo: { value: 0.2 }, goboHi: { value: 2.0 },
  microTex: { value: null }, charge: { value: 0 }, eTime: { value: 0 },
};

export const CAGE_GLSL = /* glsl */`
uniform mat3 cageA, cageB;
float holeA(vec3 d){
  float lat = asin(clamp(d.y, -1.0, 1.0)), lon = atan(d.z, d.x);
  float pole = smoothstep(1.2, 1.24, abs(lat));
  vec2 g = vec2(lon * (24.0 / 6.2831853), lat * (13.0 / 3.14159265) + 0.5);
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 c = fract(g) - 0.5;
  float sr = 0.36 + 0.09 * cos(4.0 * atan(c.y, c.x));
  float h = smoothstep(sr + 0.025, sr - 0.025, length(c)) * smoothstep(1.16, 1.12, abs(lat));
  return max(h, pole);
}
float holeB(vec3 d){
  float lat = asin(clamp(d.y, -1.0, 1.0)), lon = atan(d.z, d.x);
  float pole = smoothstep(1.02, 1.08, abs(lat));
  float s = abs(fract(lon * (9.0 / 6.2831853)) - 0.5);
  float slot = smoothstep(0.2, 0.14, s) * smoothstep(0.98, 0.86, abs(lat)) * smoothstep(0.1, 0.17, abs(lat));
  vec2 c = vec2((fract(lon * (9.0 / 6.2831853) + 0.5) - 0.5) * (6.2831853 / 9.0), lat);
  float win = smoothstep(0.15, 0.115, length(c));
  return max(max(slot, win), pole);
}
float gobo(vec3 d){ return holeA(cageA * d) * holeB(cageB * d); }
`;

let micro;
function patch(mat, { detail = 0, detailScale = 40, gobo = true, worldVar = 0, glow = 0 } = {}) {
  if (!micro) micro = U.microTex.value = microTexture();
  mat.defines = { ...(mat.defines || {}), DIRECT_SPEC: '1.0' };
  const uDetail = { value: detail }, uScale = { value: detailScale }, uVar = { value: worldVar }, uGlow = { value: glow };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { cageA: U.cageA, cageB: U.cageB, goboLo: U.goboLo, goboHi: U.goboHi, microTex: U.microTex, detailK: uDetail, detailScale: uScale, worldVar: uVar, charge: U.charge, eTime: U.eTime, eGlow: uGlow });
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        #endif
        vWPos = (modelMatrix * wp).xyz; }`);
    let lf = THREE.ShaderChunk.lights_fragment_begin;
    if (gobo) lf = lf.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= mix(goboLo, goboHi, gobo(normalize(vWPos)));');
    sh.fragmentShader = `varying vec3 vWPos; uniform sampler2D microTex; uniform float detailK, detailScale, goboLo, goboHi, worldVar, charge, eTime, eGlow;
      float rh(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float rn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(rh(i), rh(i+vec3(1,0,0)), f.x), mix(rh(i+vec3(0,1,0)), rh(i+vec3(1,1,0)), f.x), f.y), mix(mix(rh(i+vec3(0,0,1)), rh(i+vec3(1,0,1)), f.x), mix(rh(i+vec3(0,1,1)), rh(i+vec3(1,1,1)), f.x), f.y), f.z); }
` + CAGE_GLSL + sh.fragmentShader
      .replace('#include <lights_fragment_begin>', lf)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float rr = length(vWPos.xy);
          float ph = atan(vWPos.y, vWPos.x) * 5.0 + rr * 0.03 - eTime * 2.2;
          float pulse = 0.03 + 0.97 * pow(0.5 + 0.5 * sin(ph), 16.0);
          vec3 ec = mix(vec3(0.03, 0.75, 1.0), vec3(1.0, 0.06, 0.7), smoothstep(0.6, 0.95, sin(rr * 0.017 + eTime * 0.5 + atan(vWPos.y, vWPos.x))));
          float inl = eGlow;
          #ifdef USE_METALNESSMAP
          inl += (1.0 - texture2D(metalnessMap, vMetalnessMapUv).b) * 1.0;
          #endif
          totalEmissiveRadiance += ec * inl * charge * pulse; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef USE_NORMALMAP
        vec4 mcr = texture2D(microTex, vNormalMapUv * detailScale), mcr2 = texture2D(microTex, vNormalMapUv * detailScale * 0.17 + 0.31);
        roughnessFactor = clamp(roughnessFactor * (0.72 + 0.34 * mcr.b + 0.3 * mcr2.b), 0.1, 1.0);
        diffuseColor.rgb *= 0.9 + 0.12 * mcr2.b + 0.06 * mcr.a;
        #endif
        if (worldVar > 0.0) { float wv = rn(vWPos * 0.011) * 0.55 + rn(vWPos * 0.043) * 0.3 + rn(vWPos * 0.21) * 0.15;
          roughnessFactor = clamp(roughnessFactor * (1.0 + worldVar * (wv - 0.45) * 1.6), 0.08, 1.0);
          diffuseColor.rgb *= 1.0 + worldVar * (wv - 0.5) * 0.9; }`)
      .replace('#include <normal_fragment_maps>', `
        #ifdef USE_NORMALMAP_TANGENTSPACE
        vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
        vec2 dN = (texture2D(microTex, vNormalMapUv * detailScale).xy * 2.0 - 1.0) + 0.6 * (texture2D(microTex, vNormalMapUv * detailScale * 4.3).xy * 2.0 - 1.0);
        mapN.xy += dN * detailK;
        mapN.xy *= normalScale;
        normal = normalize( tbn * mapN );
        #endif`);
  };
  mat.customProgramCacheKey = () => 'ring' + (gobo ? 'g' : 'n');
  mat.userData.ringPatch = { detail, detailScale, gobo, worldVar };
  return mat;
}

// textured gilded surface. tex = {map, normalMap, ormMap}
export function gilded(tex, { env, envI = 1, detail = 0.1, detailScale = 40, normal = 1, worldVar = 0, physical = false, extra = {} } = {}) {
  return patch(new (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
    map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.ormMap, metalnessMap: tex.ormMap, aoMap: tex.ormMap, aoMapIntensity: 1,
    roughness: 1, metalness: 0.9, envMap: env || null, envMapIntensity: envI, normalScale: new THREE.Vector2(normal, normal), ...extra,
  }), { detail, detailScale, worldVar });
}
// plain metal / enamel with only the micro detail (needs uvs)
export function plain(color, rough, metal, { env, envI = 1, detail = 0.12, detailScale = 30, extra = {}, gobo = true, physical = false, worldVar = 0, glow = 0 } = {}) {
  if (!micro) micro = U.microTex.value = microTexture();
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat); flat.needsUpdate = true;
  const M = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  return patch(new M({ color, roughness: rough, metalness: metal, normalMap: flat, envMap: env || null, envMapIntensity: envI, ...extra }), { detail, detailScale, gobo, worldVar, glow });
}
export const C = {
  gold: new THREE.Color(1.0, 0.62, 0.22), pale: new THREE.Color(1.0, 0.78, 0.42), rose: new THREE.Color(0.95, 0.45, 0.25),
  bronze: new THREE.Color(0.22, 0.11, 0.04), lapis: new THREE.Color(0.006, 0.02, 0.2), oxblood: new THREE.Color(0.22, 0.006, 0.012), teal: new THREE.Color(0.004, 0.09, 0.1),
};
