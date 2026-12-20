// Playable space combat: the fighter against waves of drones in the debris belt of a shattered,
// glowing moon. Bolts, destructible orbiting asteroids, layered explosions.
// State advances with step(dt, input) from the game loop.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFighter } from '../fighter/index.js';
import { bakeEnv, shadowLight, aimLight } from '../core/env.js';
import { merge } from '../core/geo.js';
import { clamp, lerp } from '../core/util.js';

const SUN = new THREE.Vector3(0.32, 0.24, -0.92).normalize();
const PLANET = new THREE.Vector3(0.75, 0.18, -0.64).normalize();
const N3 = `
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * n3(p); p = p * 2.02 + 11.0; a *= 0.5; } return s; }`;
const CAP_TUR = [[-60, 40, 30], [-60, 40, -30], [20, 40, 0], [100, 48, 24], [100, 48, -24], [-190, 34, 0], [-20, -22, 70], [-20, -22, -70], [60, -22, 90], [60, -22, -90]];
const CAP_SPH = [[-230, 0, 0, 62], [-110, 10, 0, 62], [10, 4, 0, 62], [120, 6, 0, 52], [225, 0, 0, 42], [-60, -6, 92, 46], [-60, -6, -92, 46]];
const MOON_R = 5000, ARENA = 2300, OC = new THREE.Vector3(0, 520, 0), PCEN = new THREE.Vector3(0, -5200, 0);
let RAND = Math.random;
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rnd = (a = 1, b) => b === undefined ? RAND() * a : a + RAND() * (b - a);
const rdir = v => { const z = rnd(-1, 1), a = rnd(Math.PI * 2), r = Math.sqrt(1 - z * z); return v.set(r * Math.cos(a), z, r * Math.sin(a)); };

export async function create({ renderer, W, H, q, base = null, cfg = {} }) {
  // base: an existing environment stage (spaceport, city, ...) to fight inside; otherwise the built-in orbit arena
  const scene = base ? base.scene : new THREE.Scene();
  const camera = base ? base.camera : new THREE.PerspectiveCamera(48, W / H, 0.5, 20000);
  const bg = base ? new THREE.Scene() : scene;   // built-in sky/lights go here (unused when a base stage supplies its own)
  const HAS_PLANET = !base || !!cfg.planet, C0 = cfg.center ? new THREE.Vector3(...cfg.center) : new THREE.Vector3(0, 520, 0), ARENA_R = cfg.radius || 2300, FLOOR = cfg.floor ?? -1e9, START = new THREE.Vector3(...(cfg.start || [-1250, 420, 300]));
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3();

  // ---- backdrop: stars, nebula and an Earth-like planet with a ray-marched atmosphere, all in one dome shader
  const PC = new THREE.Vector3(0, -5200, 0), PR = 5000, AR = 5300;
  const domeU = { SUN: { value: SUN }, uCam: { value: new THREE.Vector3() }, PC: { value: PC }, uT: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(15000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: domeU,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 SUN, uCam, PC; uniform float uT; varying vec3 vD; ${N3}
      const float PR = 5000.0, AR = 5300.0;
      vec2 rs(vec3 o, vec3 d, float r){ vec3 oc = o - PC; float b = dot(oc, d), c = dot(oc, oc) - r * r, h = b * b - c; if (h < 0.0) return vec2(1e9, -1e9); h = sqrt(h); return vec2(-b - h, -b + h); }
      void main(){ vec3 d = normalize(vD);
        // deep space
        float n = fbm3(d * 2.2), n2 = fbm3(d * 4.5 + 7.0), band = exp(-pow(dot(d, normalize(vec3(0.3, 0.5, 0.8))) * 2.4, 2.0));
        vec3 c = vec3(0.003, 0.005, 0.012) + vec3(0.02, 0.15, 0.2) * pow(n, 3.0) * 1.4 + vec3(0.32, 0.03, 0.24) * pow(n2, 4.0) * band * 3.0 + vec3(0.25, 0.1, 0.02) * pow(max(n - n2 + 0.35, 0.0), 5.0) * 1.5;
        vec3 sp = d * 240.0; vec3 id = floor(sp); float st = step(0.991, h3(id)); float tw = h3(id + 3.0);
        c += st * (1.0 - smoothstep(0.0, 0.45, length(fract(sp) - 0.5))) * mix(vec3(1.4, 1.0, 0.7), vec3(0.6, 0.9, 1.6), tw) * (0.5 + 3.0 * tw * tw);
        float s = max(dot(d, SUN), 0.0); c += vec3(120.0, 95.0, 65.0) * smoothstep(0.99985, 0.9999, s) + vec3(2.0, 1.3, 0.8) * pow(s, 1500.0) + vec3(0.3, 0.16, 0.08) * pow(s, 40.0);
        vec2 tp = rs(uCam, d, PR), ta = rs(uCam, d, AR); bool hit = tp.x > 0.0 && tp.x < 1e8;
        vec3 col = c;
        if (hit) { vec3 p = uCam + d * tp.x, nn = normalize(p - PC); float l = dot(nn, SUN);
          vec3 m = vec3(nn.y, nn.z, nn.x); float h = fbm3(m * 3.2 + 5.0) + 0.12 * fbm3(m * 11.0); float land = smoothstep(0.52, 0.55, h);
          vec3 ocean = mix(vec3(0.006, 0.04, 0.14), vec3(0.02, 0.2, 0.32), smoothstep(0.35, 0.52, h) + 0.2 * fbm3(m * 25.0));
          vec3 terr = mix(vec3(0.1, 0.22, 0.07), vec3(0.45, 0.34, 0.18), smoothstep(0.55, 0.72, h)); float ice = smoothstep(0.8, 0.93, abs(m.y)); terr = mix(terr, vec3(0.9, 0.95, 1.0), ice); ocean = mix(ocean, vec3(0.8, 0.9, 1.0), ice * 0.7);
          vec3 alb = mix(ocean, terr, land); float dl = max(l, 0.0);
          vec3 sc2 = alb * dl * 1.9; vec3 hv = normalize(SUN - d); sc2 += vec3(1.5, 1.0, 0.6) * pow(max(dot(nn, hv), 0.0), 260.0) * (1.0 - land) * 14.0 * step(0.0, l);
          float cl = smoothstep(0.52, 0.78, fbm3(m * 6.5 + vec3(uT * 0.004, 0.0, 0.0)) + 0.3 * fbm3(m * 22.0)); cl *= 1.0 - 0.7 * ice * 0.0;
          vec3 cc = mix(vec3(1.0, 0.82, 0.7), vec3(1.0), smoothstep(0.0, 0.5, l)) * (dl * 1.9 + 0.01);
          sc2 = mix(sc2, cc, cl * 0.92);
          float nl = 1.0 - smoothstep(-0.02, 0.1, l); float city = pow(fbm3(m * 70.0), 3.0) * smoothstep(0.5, 0.68, fbm3(m * 14.0));
          sc2 += nl * land * city * vec3(5.0, 2.9, 1.0) * (1.0 - cl * 0.85) * 1.6;
          sc2 += nl * (1.0 - land) * pow(fbm3(m * 5.0 + 40.0), 6.0) * vec3(0.02, 0.05, 0.03) * 0.0;
          col = sc2; }
        // atmosphere: single scattering along the view ray
        if (ta.y > 0.0) { float t0 = max(ta.x, 0.0), t1 = hit ? tp.x : ta.y, seg = (t1 - t0) / 12.0; vec3 sc = vec3(0.0); float od = 0.0;
          for (int i = 0; i < 12; i++) { vec3 q = uCam + d * (t0 + (float(i) + 0.5) * seg); float h = (length(q - PC) - PR) / (AR - PR), dens = exp(-h * 4.2); od += dens * seg;
            float mu = dot(normalize(q - PC), SUN), vis = smoothstep(-0.28, 0.22, mu);
            vec3 sunCol = mix(vec3(1.6, 0.28, 0.07), vec3(1.15, 1.05, 0.95), smoothstep(-0.02, 0.45, mu)) * vis;
            float ph = 1.0 + 9.0 * pow(max(dot(d, SUN), 0.0), 8.0);
            sc += vec3(0.14, 0.38, 1.0) * sunCol * dens * seg * ph * 0.0028; }
          vec3 tr = exp(-od * vec3(0.0042, 0.0062, 0.011)); col = col * tr + sc; }
        gl_FragColor = vec4(col, 1.0); }`,
  }));
  dome.renderOrder = -10; dome.frustumCulled = false; bg.add(dome);
  const moonU = domeU;

  // ---- light
  const radiance = (d, o) => { const dx = d[0] ?? d.x, dy = d[1] ?? d.y, dz = d[2] ?? d.z, s = Math.max(0, dx * SUN.x + dy * SUN.y + dz * SUN.z);
    o[0] += 0.03 + 0.05 * Math.max(0, -dy) + (s > 0.9985 ? 220 : 0) + 0.5 * Math.pow(s, 20); o[1] += 0.05 + 0.02 * Math.max(0, -dy) + (s > 0.9985 ? 180 : 0) + 0.35 * Math.pow(s, 20); o[2] += 0.09 + 0.12 * Math.max(0, dy) + (s > 0.9985 ? 130 : 0) + 0.25 * Math.pow(s, 20); };
  bg.environment = bakeEnv(renderer, radiance).env;
  const sun = shadowLight(13, 2048); sun.color.setRGB(6.2, 5.0, 3.7); bg.add(sun, sun.target);
  bg.add(new THREE.HemisphereLight(new THREE.Color(0.14, 0.3, 0.6), new THREE.Color(0.2, 0.45, 0.9), 0.55));
  const flashL = new THREE.PointLight(0xffa050, 0, 900, 1.6); scene.add(flashL);

  // ---- asteroids in orbit around the moon
  const NA = cfg.rocks === false ? 0 : (cfg.nRocks || 150);
  let rockG = new THREE.IcosahedronGeometry(1, 14); rockG.deleteAttribute('normal'); rockG.deleteAttribute('uv'); rockG = mergeVertices(rockG);
  { const p = rockG.attributes.position, sn = (x, y, z) => Math.sin(x) * Math.sin(y + 1.7) * Math.sin(z + 0.4); for (let i = 0; i < p.count; i++) { v1.fromBufferAttribute(p, i);
      let k = 1 + 0.26 * sn(v1.x * 2.3, v1.y * 2.1, v1.z * 2.5) + 0.14 * sn(v1.x * 5.1, v1.y * 4.7 + 2, v1.z * 5.3) + 0.07 * Math.abs(sn(v1.x * 11, v1.y * 10, v1.z * 12)) + 0.035 * sn(v1.x * 23, v1.y * 21, v1.z * 25);
      // craters: dents around a few fixed directions
      for (const c of [[0.6, 0.5, 0.62, 0.38], [-0.7, 0.2, 0.68, 0.3], [0.1, -0.9, 0.42, 0.34], [-0.3, 0.1, -0.95, 0.28], [0.9, -0.3, -0.3, 0.26]]) { const dd = v1.x * c[0] + v1.y * c[1] + v1.z * c[2]; const a = Math.max(0, (dd / Math.hypot(c[0], c[1], c[2]) - (1 - c[3] * 0.5)) / (c[3] * 0.5)); k -= 0.09 * Math.sin(a * Math.PI) * 1.0 - (a > 0.85 ? 0.03 : 0); }
      v1.multiplyScalar(k); p.setXYZ(i, v1.x, v1.y, v1.z); } rockG.computeVertexNormals(); }
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.0 });
  rockMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLP; ${N3}`).replace('#include <color_fragment>', `#include <color_fragment>
      float rn = fbm3(vLP * 2.2), rm = fbm3(vLP * 9.0 + 5.0); diffuseColor.rgb *= 0.35 + 1.15 * rn; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 0.9, 0.7), smoothstep(0.45, 0.7, rm) * 0.6);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.035, 0.04), smoothstep(0.55, 0.8, fbm3(vLP * 4.0 + 20.0)) * 0.7);`);
  };
  const ICE = cfg.ice || null;
  const shapes = (ICE ? ICE.geos : [rockG]).map((geo,i,all)=>{
    const mesh=new THREE.InstancedMesh(geo.clone(),ICE ? ICE.mat : rockMat,Math.ceil((NA-i)/all.length));
    mesh.castShadow=mesh.receiveShadow=true; mesh.frustumCulled=false;
    if(ICE) mesh.geometry.setAttribute('aInst',new THREE.InstancedBufferAttribute(new Float32Array(mesh.count*4),4));
    scene.add(mesh);
    return mesh;
  });
  const A = []; const col = new THREE.Color();
  for (let i = 0; i < NA; i++) { const big = i < 12, r = (big ? rnd(34, 62) : rnd(5, 22)) * (cfg.rockScale || 1), a = cfg.orbit ? rnd(cfg.orbit[0], cfg.orbit[1]) : rnd(430, 1500);
    A.push({ r, a, th: rnd(Math.PI * 2), w: (rnd() < 0.85 ? 1 : -1) * 26 / Math.sqrt(a) / 10, tilt: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-0.35, 0.35), 0, rnd(-0.35, 0.35))), sc: new THREE.Vector3(r * rnd(0.75, 1.25), r * rnd(0.7, 1.1), r * rnd(0.75, 1.25)), ax: rdir(new THREE.Vector3()).clone(), spin: rnd(0.05, 0.5), hp: Math.ceil(r / 5), dead: 0, pos: new THREE.Vector3() });
    const rock=A[i], mesh=shapes[i%shapes.length], slot=Math.floor(i/shapes.length);
    rock.mesh=mesh; rock.index=slot;
    const t=rnd();
    mesh.setColorAt(slot,ICE ? col.setRGB(1,1,1) : col.setRGB(lerp(0.16,0.3,t),lerp(0.13,0.22,t),lerp(0.12,0.2,t)));
    if(ICE) {
      mesh.geometry.attributes.aInst.setXYZW(slot,rnd(400),rnd(400),rnd(400),r);
      rock.w*=0.46*Math.sqrt(16/(r+8));
      rock.spin=rnd(0.12,0.6)*(rnd()<0.5 ? -1 : 1);
    }
  }

  // ---- enemy drones (instanced): dark bladed hull, magenta core
  const NE = 20;
  const hullG = merge([new THREE.ConeGeometry(2.4, 15, 6).rotateZ(-Math.PI / 2), new THREE.ConeGeometry(2.4, 5, 6).rotateZ(Math.PI / 2).translate(-10, 0, 0),
    ...[0, 1, 2].map(i => new THREE.BoxGeometry(9, 0.35, 5).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, -0.9, 0)).translate(-3, 0, 5.5).rotateX(i * Math.PI * 2 / 3 + 0.5)),
    ...[0, 1, 2].map(i => new THREE.BoxGeometry(7, 0.7, 0.7).translate(1, 0, 8.3).rotateX(i * Math.PI * 2 / 3 + 0.5))]);
  const drones = new THREE.InstancedMesh(hullG, new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.35, metalness: 0.9 }), NE); drones.castShadow = true; drones.frustumCulled = false; scene.add(drones);
  const coreG = merge([new THREE.SphereGeometry(1.5, 12, 8).translate(-11.5, 0, 0), new THREE.SphereGeometry(0.7, 8, 6).translate(4.5, 1.5, 0), ...[0, 1, 2].map(i => new THREE.BoxGeometry(5, 0.25, 0.25).translate(1, 0, 8.75).rotateX(i * Math.PI * 2 / 3 + 0.5))]);
  const cores = new THREE.InstancedMesh(coreG, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 0.5, 5), toneMapped: false }), NE); cores.frustumCulled = false; scene.add(cores);
  const E = Array.from({ length: NE }, () => ({ alive: false, pos: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), hp: 0, cool: 0, mode: 0, timer: 0, aim: new THREE.Vector3(), hit: 0 }));


  // ---- raiders (enemy fighters) and wingmen: forward-swept blade wings, twin cannons, twin engines
  const fighterGeo = () => { const M = new THREE.Matrix4();
    return merge([new THREE.ConeGeometry(1.25, 9, 8).rotateZ(-Math.PI / 2).translate(3, 0, 0), new THREE.CylinderGeometry(1.55, 1.25, 9, 8).rotateZ(Math.PI / 2).translate(-5, 0, 0),
      new THREE.BoxGeometry(2.8, 0.9, 1.5).translate(-0.6, 1.0, 0), new THREE.BoxGeometry(3, 2.6, 0.14).translate(-8.2, 1.7, 0),
      ...[-1, 1].map(sd => new THREE.BoxGeometry(6.5, 0.2, 8).rotateY(sd * 0.55).rotateX(sd * 0.16).translate(-2.2, -0.2, sd * 5.2)),
      ...[-1, 1].map(sd => new THREE.BoxGeometry(7, 0.42, 0.42).translate(0.4, -0.2, sd * 9.4)),
      ...[-1, 1].map(sd => new THREE.CylinderGeometry(0.95, 1.2, 1.8, 10).rotateZ(Math.PI / 2).translate(-9.6, 0, sd * 1.25))]); };
  const fighterCoreGeo = () => merge([...[-1, 1].map(sd => new THREE.SphereGeometry(0.85, 10, 8).translate(-10.4, 0, sd * 1.25)), ...[-1, 1].map(sd => new THREE.SphereGeometry(0.45, 8, 6).translate(3.9, -0.2, sd * 9.4)), new THREE.SphereGeometry(0.5, 8, 6).translate(0.8, 1.1, 0)]);
  const raidG = fighterGeo(), raidMat = new THREE.MeshStandardMaterial({ color: 0x77727e, emissive: 0x2a0b14, roughness: 0.34, metalness: 0.7 });
  const raiders = new THREE.InstancedMesh(raidG, raidMat, NE); raiders.castShadow = true; raiders.frustumCulled = false; scene.add(raiders);
  const raidCores = new THREE.InstancedMesh(fighterCoreGeo(), new THREE.MeshBasicMaterial({ color: new THREE.Color(10, 0.7, 0.5), toneMapped: false }), NE); raidCores.frustumCulled = false; scene.add(raidCores);
  const NAL = cfg.allies || 0;
  const allyMesh = new THREE.InstancedMesh(fighterGeo(), new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.32, metalness: 0.7 }), Math.max(1, NAL)); allyMesh.castShadow = true; allyMesh.frustumCulled = false; scene.add(allyMesh);
  const allyCores = new THREE.InstancedMesh(fighterCoreGeo(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 4, 9), toneMapped: false }), Math.max(1, NAL)); allyCores.frustumCulled = false; scene.add(allyCores);
  const AL = Array.from({ length: NAL }, () => ({ alive: false, pos: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), cool: 0, burst: 0, mode: 0, timer: 0, aim: new THREE.Vector3(), tgt: -1 }));

  // ---- capital ship: a long armoured wedge with a bridge tower, side pylons, engine block and deck turrets
  const capG = (() => { const R2 = mulberry(77), parts = [];
    parts.push(new THREE.BoxGeometry(400, 42, 112).translate(-20, 0, 0));
    parts.push(new THREE.ConeGeometry(1, 1, 4).rotateZ(-Math.PI / 2).rotateX(Math.PI / 4).scale(190, 0.33 * 80, 80).translate(260, 0, 0));
    parts.push(new THREE.BoxGeometry(300, 16, 84).translate(-30, 29, 0)); parts.push(new THREE.BoxGeometry(150, 12, 60).translate(80, 41, 0));
    parts.push(new THREE.BoxGeometry(54, 54, 34).translate(-130, 70, 0)); parts.push(new THREE.BoxGeometry(34, 22, 52).translate(-132, 108, 0)); parts.push(new THREE.BoxGeometry(10, 36, 10).translate(-140, 138, 14)); parts.push(new THREE.BoxGeometry(10, 26, 10).translate(-140, 133, -14));
    for (const sd of [-1, 1]) { parts.push(new THREE.BoxGeometry(190, 12, 80).rotateX(sd * 0.1).translate(-60, -6, sd * 92)); parts.push(new THREE.BoxGeometry(60, 30, 26).translate(30, -6, sd * 124)); parts.push(new THREE.BoxGeometry(14, 60, 70).translate(-175, 8, sd * 108)); }
    parts.push(new THREE.BoxGeometry(64, 76, 170).translate(-238, 0, 0));
    for (const [y, z] of [[22, 52], [22, -52], [-22, 52], [-22, -52]]) parts.push(new THREE.CylinderGeometry(24, 30, 34, 16).rotateZ(Math.PI / 2).translate(-284, y, z));
    for (let i = 0; i < 150; i++) { const sx = 6 + R2() * 20, sy = 2 + R2() * 10, sz = 6 + R2() * 18, x = -250 + R2() * 470, side = R2() < 0.5 ? 1 : -1; parts.push(new THREE.BoxGeometry(sx, sy, sz).translate(x, 37 + sy / 2 + (x > 0 ? 6 : 0), (R2() - 0.5) * 70)); parts.push(new THREE.BoxGeometry(sx * 0.8, 6 + R2() * 12, sz * 0.8).translate(x, -21 - 3, side * (20 + R2() * 36))); }
    for (const t of CAP_TUR) { parts.push(new THREE.SphereGeometry(7.5, 10, 8).translate(t[0], t[1] + 2, t[2])); parts.push(new THREE.CylinderGeometry(1.1, 1.4, 17, 6).rotateZ(Math.PI / 2).translate(t[0] + 11, t[1] + 4, t[2] - 2)); parts.push(new THREE.CylinderGeometry(1.1, 1.4, 17, 6).rotateZ(Math.PI / 2).translate(t[0] + 11, t[1] + 4, t[2] + 2)); }
    return merge(parts); })();
  const capMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b0, roughness: 0.46, metalness: 0.75 });
  capMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLP; ${N3}\nfloat ln(float x, float w){ float f = abs(fract(x) - 0.5); return smoothstep(0.5 - w, 0.5, f); }`).replace('#include <color_fragment>', `#include <color_fragment>
      float pn = fbm3(vLP * 0.05), pf = fbm3(vLP * 0.4 + 3.0);
      float pl = max(max(ln(vLP.x / 22.0, 0.03), ln(vLP.z / 18.0, 0.03)), ln(vLP.y / 14.0, 0.02));
      diffuseColor.rgb *= 0.55 + 0.8 * pn; diffuseColor.rgb *= 1.0 - 0.55 * pl; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.14, 0.12), smoothstep(0.62, 0.72, fbm3(vLP * 0.03 + 9.0)) * 0.8); diffuseColor.rgb *= 0.8 + 0.4 * pf;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 g = floor(vec3(vLP.x / 5.0, vLP.y / 4.0, vLP.z / 5.0)); float h = fract(sin(dot(g, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float win = step(0.86, h) * step(0.3, fract(vLP.x / 5.0)) * step(fract(vLP.x / 5.0), 0.7) * step(0.3, fract(vLP.y / 4.0)) * step(fract(vLP.y / 4.0), 0.6);
        totalEmissiveRadiance += mix(vec3(2.4, 1.5, 0.7), vec3(0.8, 1.6, 2.6), step(0.93, h)) * win * 1.3; }`);
  };
  const capMesh = new THREE.Mesh(capG, capMat); capMesh.castShadow = true; capMesh.receiveShadow = true; capMesh.frustumCulled = false; capMesh.visible = false; scene.add(capMesh);
  const CAP = { alive: false, hp: 0, max: 1, pos: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), quat: new THREE.Quaternion(), speed: 12, dying: 0, tcool: CAP_TUR.map(() => rnd(1, 3)), sph: CAP_SPH.map(() => new THREE.Vector3()), lamp: 0 };

  // ---- bolts
  const NB = 700;
  const boltG = new THREE.CylinderGeometry(0.15, 0.15, 13, 6).rotateZ(Math.PI / 2);
  const bolts = new THREE.InstancedMesh(boltG, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), NB); bolts.frustumCulled = false; scene.add(bolts);
  const B = Array.from({ length: NB }, () => ({ life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), mine: true }));
  const cMine = new THREE.Color(1.5, 9, 12), cFoe = new THREE.Color(14, 2.2, 1.0);
  for (let i = 0; i < NB; i++) bolts.setColorAt(i, cMine);
  let bi = 0; const shoot = (p, d, speed, mine) => { const b = B[bi]; bolts.setColorAt(bi, mine ? cMine : cFoe); bi = (bi + 1) % NB; b.life = mine ? 2.2 : 4; b.pos.copy(p); b.vel.copy(d).multiplyScalar(speed); b.mine = mine; bolts.instanceColor.needsUpdate = true; };

  // ---- particles: fire, sparks, flashes (additive points)
  const NP = 14000, pPos = new Float32Array(NP * 3), pCol = new Float32Array(NP * 3), pSize = new Float32Array(NP), pVel = new Float32Array(NP * 3), pLife = new Float32Array(NP), pMax = new Float32Array(NP), pS0 = new Float32Array(NP), pBase = new Float32Array(NP * 3), pKind = new Uint8Array(NP);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pg.setAttribute('aCol', new THREE.BufferAttribute(pCol, 3)); pg.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
  const partU = { uScale: { value: 1000 } };
  const parts = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: partU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 aCol; attribute float aSize; uniform float uScale; varying vec3 vC; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); if (aSize<=0.0) {gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;} gl_PointSize = min(520.0, aSize * uScale / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = exp(-d * d * 3.5) * (1.0 - d * d); gl_FragColor = vec4(vC * a, 1.0); }' }));
  parts.frustumCulled = false; parts.renderOrder = 5; scene.add(parts);
  let pi = 0, particleCount = 0; const FIRE = 0, SPARK = 1, FLASH = 2, SMOKE = 3;
  const emit = (kind, p, vx, vy, vz, life, size, r, g, b) => { const i = pi; particleCount=Math.max(particleCount,i+1); pi = (pi + 1) % NP; pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z; pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz; pLife[i] = pMax[i] = life; pS0[i] = size; pBase[i * 3] = r; pBase[i * 3 + 1] = g; pBase[i * 3 + 2] = b; pKind[i] = kind; };

  // ---- debris chunks and shockwave rings
  const ND = 420, chunkG = ICE ? ICE.geos[1].clone() : new THREE.TetrahedronGeometry(1, 1);
  if (ICE) {
    const seeds=new Float32Array(ND*4);
    for(let i=0;i<ND;i++) seeds.set([i*37%397,i*73%383,i*101%379,6],i*4);
    chunkG.setAttribute('aInst',new THREE.InstancedBufferAttribute(seeds,4));
  }
  const chunks = new THREE.InstancedMesh(chunkG, ICE ? ICE.mat : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.3 }), ND); chunks.frustumCulled = false; chunks.castShadow = false; chunks.count=0; scene.add(chunks);
  const D = Array.from({ length: ND }, (_,id) => ({ id, life: 0, tint: new THREE.Color(), pos: new THREE.Vector3(), vel: new THREE.Vector3(), ax: new THREE.Vector3(1, 0, 0), ang: 0, w: 0, s: 1 })); let di = 0;
  for (let i = 0; i < ND; i++) chunks.setColorAt(i, col.setRGB(0.3, 0.26, 0.24));
  const NR = 8, rings = Array.from({ length: NR }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.visible = false; m.frustumCulled = false; scene.add(m); return { m, life: 0, max: 1, size: 1, c: new THREE.Color() }; }); let ri = 0;

  const S = { pos: START.clone(), yaw: cfg.yaw ?? (cfg.takeoff ? 0 : -0.2), pitch: 0, roll: 0, speed: 110, score: 0, wave: 0, kills: 0, shield: 100, over: false, started: false, boost: 0, shake: 0, flash: 0, heat: 0, cool: 0, gun: 1, left: 0, events: [], waveT: 2.5, warn: false, hurt: 0, dead: false };
  let cinFov = 34, cinFst = 2.8, cinFocus = 0; const cinUp = new THREE.Vector3(0, 1, 0); const plumeL = new THREE.PointLight(0xff8a40, 0, 160, 1.7); scene.add(plumeL);
  const lookT = new THREE.Vector3(), fwd = new THREE.Vector3(1, 0, 0), upv = new THREE.Vector3(), camPos = S.pos.clone().add(new THREE.Vector3(-40, 9, 0)), look = new THREE.Vector3(), prev = new THREE.Vector3();
  const fighter = await buildFighter(renderer, { texRes: +(q.get('tex') || 4096) });
  const ship = new THREE.Group(); scene.add(ship);

  // ---- raiders and wingmen use the real VX-212 airframe (shared geometry and textures); raiders in a dark livery
  const instancedFleet = q.has('fly') && !!q.get('lite');
  raiders.visible = raidCores.visible = allyMesh.visible = allyCores.visible = instancedFleet && !cfg.takeoff;
  const makeCraft = (dark) => { const g = fighter.group.clone(true); g.visible = false;
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; if (dark) { const tint = m => { const c = m.clone(); if (c.color && c.color.setRGB) c.color.setRGB(0.2, 0.2, 0.25); if (c.emissive && c.emissive.setRGB) c.emissive.setRGB(0.05, 0.0, 0.01); return c; }; o.material = Array.isArray(o.material) ? o.material.map(tint) : tint(o.material); } } });
    scene.add(g); return g; };
  const g0 = fighter.gear, t0 = fighter.throttle; fighter.gear = 0; fighter.throttle = 0.85; fighter.update(0);
  const raidObj = instancedFleet ? [] : Array.from({ length: NE }, () => makeCraft(true)), allyObj = instancedFleet ? [] : Array.from({ length: NAL }, () => makeCraft(false));
  fighter.gear = g0; fighter.throttle = t0; fighter.update(0);
  const placeCraft = (obj, p, dir, bank, sc) => { obj.visible = true; obj.position.copy(p); q1.setFromUnitVectors(X, dir); q1.multiply(new THREE.Quaternion().setFromAxisAngle(X, bank)); obj.quaternion.copy(q1); obj.scale.setScalar(sc); };

  // one explosion = flash + fireball + sparks + embers + shockwave + debris + light + camera kick
  const originFX=new THREE.Vector3(), drift=new THREE.Vector3();
  // Break the moving ice into a few large plates and a halo of small chips.
  // All fragments inherit orbital motion so the burst travels with the rock.
  function shatter(a, dt) {
    const radius=a.r, p=a.pos, size=Math.sqrt(radius);
    drift.subVectors(p,a.old).divideScalar(Math.max(dt,0.001));
    for(let i=0;i<32;i++){
      const d=D[di]; di=(di+1)%ND;
      rdir(d.ax); rdir(d.vel);
      const plate=i<9;
      d.pos.copy(p).addScaledVector(d.vel,radius*rnd(0.18,0.72));
      d.vel.multiplyScalar(size*(plate ? rnd(3,6) : rnd(6,13))).add(drift);
      d.life=rnd(1.65,3.4); d.ang=rnd(Math.PI*2); d.w=rnd(-3,3);
      d.s=radius*(plate ? rnd(0.21,0.42) : rnd(0.045,0.17));
      d.flat=rnd(0.25,0.65); d.long=rnd(0.85,1.55);
      d.tint.setRGB(0.6,0.82,1).multiplyScalar(rnd(0.65,1.2));
    }
    for(let i=0;i<94;i++){
      const dust=i<20;
      rdir(v1); v2.copy(p).addScaledVector(v1,radius*rnd(0.35,0.95));
      v1.multiplyScalar(size*(dust ? rnd(2,6) : rnd(7,24))).add(drift);
      if(dust) emit(SMOKE,v2,v1.x,v1.y,v1.z,rnd(0.65,1.5),radius*rnd(0.45,0.9),0.11,0.23,0.33);
      else emit(SPARK,v2,v1.x,v1.y,v1.z,rnd(0.5,1.5),size*rnd(0.16,0.34),1.2,2.4,3.8);
    }
    emit(FLASH,p,drift.x,drift.y,drift.z,0.42,radius*2.7,0.65,1.25,1.8);
    impact(p,clamp(radius/9,0.9,4.2),true);
  }
  function impact(p,s,ice){
    const dist=p.distanceTo(camera.position), strength=clamp(s*45/(dist+60));
    S.shake=Math.min(0.7,S.shake+strength*0.52);
    S.flash=Math.max(S.flash,strength);
    flashL.color.setHex(ice ? 0x96deff : 0xffa050);
    flashL.position.copy(p); flashL.intensity=(ice ? 3600 : 8100)*s;
    S.events.push(['boom',clamp(s/3,0.2,1)*clamp(600/(dist+100))]);
  }
  function boom(position, s, energy) {
    const p=originFX.copy(position);
    emit(FLASH, p, 0, 0, 0, 0.32, s * 13, 3.2, 2.4, 1.6); emit(FLASH, p, 0, 0, 0, 0.7, s * 30, energy ? 1.6 : 1.2, energy ? 0.3 : 0.6, energy ? 1.4 : 0.25);
    for (let i = 0; i < 29; i++) { rdir(v1).multiplyScalar(s * rnd(3, 34)); emit(FIRE, v2.copy(p).addScaledVector(v1, 0.105), v1.x, v1.y, v1.z, rnd(0.5, 1.7), s * rnd(1.8, 4.6), 3.7, 1.35, 0.32); }
    for (let i = 0; i < 26; i++) { rdir(v1).multiplyScalar(s * rnd(2, 16)); emit(SMOKE, p, v1.x, v1.y, v1.z, rnd(1.4, 3.2), s * rnd(3, 6), 0.5, 0.2, 0.09); }
    for (let i = 0; i < 96; i++) { rdir(v1).multiplyScalar(s * rnd(20, 112)); const e = energy && i % 2; emit(SPARK, p, v1.x, v1.y, v1.z, rnd(0.4, 1.9), rnd(0.5, 1.3) * Math.sqrt(s), e ? 10 : 12, e ? 1.2 : 6.5, e ? 8 : 1.8); }
    const r = rings[ri]; ri = (ri + 1) % NR; r.life = r.max = 0.75; r.size = s * 24; r.m.position.copy(p); r.m.visible = true; r.c.setRGB(energy ? 2.2 : 4, energy ? 2.0 : 2.0, energy ? 2.6 : 0.8);
    const n = Math.round(10 + s * 5); for (let i = 0; i < n; i++) { const d = D[di]; di = (di + 1) % ND; d.tint.setRGB(0.32,0.29,0.27); d.flat=0.7; d.long=1.2; d.life = rnd(2.5, 5); d.pos.copy(p); rdir(d.vel).multiplyScalar(s * rnd(12, 80)); rdir(d.ax); d.ang = 0; d.w = rnd(2, 9); d.s = s * rnd(0.35, 1.5); }
    impact(p,s,false);
  }
  const sparks = (p, n, r, g, b, sp = 60) => { for (let i = 0; i < n; i++) { rdir(v1).multiplyScalar(rnd(sp * 0.2, sp)); emit(SPARK, p, v1.x, v1.y, v1.z, rnd(0.2, 0.6), rnd(0.4, 0.9), r, g, b); } };
  function spawnWave() {
    S.wave++; const n = Math.min(NE, 2 + S.wave * 2); let k = 0;
    for (const e of E) { if (k >= n) break; if (e.alive) continue; k++; e.alive = true; e.kind = cfg.noDrones || (cfg.raiders !== false && S.wave >= 2 && k % 2 === 0) ? 1 : 0; e.hp = cfg.belt ? 2+Math.min(3,Math.floor(S.wave/3)) : (e.kind ? 4 : 3) + Math.floor(S.wave / 3); e.cool = rnd(1, 3); e.mode = 0; e.timer = 0; e.hit = 0;
      do { rdir(e.pos).multiplyScalar(rnd(900, 1500)); e.pos.y = Math.abs(e.pos.y) * 0.45; e.pos.add(C0); e.pos.y = Math.max(e.pos.y, FLOOR + 60); } while (e.pos.distanceTo(S.pos) < 650);
      // Give a new pilot an immediate firing opportunity on a clear approach.
      if (cfg.belt && S.wave===1 && k===1 && !stage.auto) {
        for (const range of [680,520,380,270]) {
          v1.copy(S.pos).addScaledVector(fwd,range).addScaledVector(Y,range*0.055);
          if (!trace(S.pos,v1,10)) { e.pos.copy(v1); break; }
        }
      }
      e.dir.copy(S.pos).sub(e.pos).normalize(); }
    if (cfg.capital !== false && S.wave % 4 === 3) spawnCap(); S.left = E.filter(e => e.alive).length; S.events.push(['wave', S.wave]);
  }
  const segHit = (a, b, c, r) => { v1.copy(b).sub(a); const l2 = v1.lengthSq() || 1, t = clamp(v2.copy(c).sub(a).dot(v1) / l2); return v2.copy(a).addScaledVector(v1, t).distanceToSquared(c) < r * r; };

  // ---- solid rocks: nothing flies through ice. Craft are pushed out of any rock, AI steers around rocks ahead,
  // and nobody fires through one.
  // Match ice to the rendered instances. Index the stationary belt by X/Z
  // so even very dense fields only cost a few nearby checks per bolt.
  const RK = A.slice(), grid = new Map(), orbiters = [];
  const matrix = new THREE.Matrix4(), normal = new THREE.Vector3(), delta = new THREE.Vector3();
  const vp = new THREE.Vector3(), vq = new THREE.Vector3(), avoidV = new THREE.Vector3(), vn = new THREE.Vector3();
  const cell = x => Math.floor(x / 96);
  const bounds = mesh => {
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    return mesh.geometry.boundingSphere;
  };
  for (const a of A) {
    const sphere = bounds(a.mesh);
    a.body = (sphere.radius + sphere.center.length()) * Math.max(a.sc.x, a.sc.y, a.sc.z);
    a.old = new THREE.Vector3();
  }
  for (const mesh of cfg.solids || []) {
    const ball = bounds(mesh);
    RK.push({ pos: mesh.position, body: ball.radius + ball.center.length() });
  }
  for (const mesh of [...(cfg.belt || []), ...(cfg.satellites?.children || [])]) {
    const ball = bounds(mesh);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const body = ball.radius * matrix.getMaxScaleOnAxis();
      if (body < 1.5) continue; // fine ice spray
      const pos = ball.center.clone().applyMatrix4(matrix);
      const a = { pos, body };
      if (mesh.parent === cfg.satellites) {
        a.local = pos.clone(); orbiters.push(a); continue;
      }
      for (let x = cell(pos.x-body); x <= cell(pos.x+body); x++)
        for (let z = cell(pos.z-body); z <= cell(pos.z+body); z++) {
          const key = x*65536+z;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(a);
        }
    }
  }
  const nearby = (p, q, pad, visit) => {
    for (const a of RK) if (!(a.dead > 0)) visit(a);
    if (cfg.satellites && cfg.satellites.position.distanceToSquared(p) < (600+p.distanceTo(q))**2)
      for (const a of orbiters) visit(a);
    const x1 = cell(Math.max(p.x,q.x)+pad), z1 = cell(Math.max(p.z,q.z)+pad);
    for (let x=cell(Math.min(p.x,q.x)-pad); x<=x1; x++)
      for (let z=cell(Math.min(p.z,q.z)-pad); z<=z1; z++) {
        const list = grid.get(x*65536+z);
        if (list) for (const a of list) visit(a);
      }
  };
  // First sphere entry in relative motion, including a fast boost or a moving rock.
  // Refine bullet contacts against the spinning mesh. The conservative
  // sphere remains useful for steering, but the bolt must reach the ice.
  const hitMesh=new THREE.Mesh(rockG,rockMat), ray=new THREE.Raycaster(), contacts=[];
  const relativeStart=new THREE.Vector3();
  const surfaceTime=(a,p,q)=>{
    a.mesh.getMatrixAt(a.index,hitMesh.matrixWorld);
    hitMesh.geometry=a.mesh.geometry;
    relativeStart.subVectors(p,a.old).add(a.pos);
    ray.ray.origin.copy(relativeStart);
    ray.ray.direction.subVectors(q,relativeStart);
    ray.far=ray.ray.direction.length();
    if(ray.far<1e-6) return 2;
    ray.ray.direction.normalize();
    contacts.length=0; hitMesh.raycast(ray,contacts);
    let first=2;
    for(const c of contacts) first=Math.min(first,c.distance/ray.far);
    return first;
  };
  const trace = (p, q, rad, moving=false) => {
    let hit = null, t = 2;
    nearby(p,q,rad,a => {
      const start = moving && a.old ? a.old : a.pos;
      vp.subVectors(p,start); vq.subVectors(q,a.pos).sub(vp);
      const c = vp.lengthSq() - (a.body+rad)**2, b = vp.dot(vq);
      if (moving && rad===0 && a.mesh) {
        if (c>0 && (b>=0 || b*b<vq.lengthSq()*c)) return;
        const u=surfaceTime(a,p,q);
        if(u<t){hit=a;t=u;}
        return;
      }
      if (c <= 0) { if (!rad || b < 0) { hit=a; t=0; } return; }
      if (b >= 0) return;
      const d = vq.lengthSq(), disc = b*b-d*c;
      if (disc < 0) return;
      const u = c / (-b + Math.sqrt(disc));
      if (u <= 1 && u < t) { hit=a; t=u; }
    });
    return hit && { rock:hit, t };
  };
  const rockPush = (pos, rad, out) => {
    let n=0;
    for (let pass=0; pass<(out ? 32 : 5); pass++) {
      const before=n;
      nearby(pos,pos,rad,a => {
        const R=a.body+rad;
        vp.subVectors(pos,a.pos);
        if (vp.lengthSq() >= R*R) return;
        if (!vp.lengthSq()) vp.copy(Y);
        vp.normalize(); pos.copy(a.pos).addScaledVector(vp,R+0.02);
        if (out) out.copy(vp);
        n++;
      });
      if (n===before) break;
    }
    // A closing wedge may have no room left. Recover along the belt normal.
    if (out && n) {
      const side=pos.y>=0 ? 1 : -1;
      for (let i=0;i<12;i++) {
        const y=pos.y;
        nearby(pos,pos,rad,a=>{
          const R=a.body+rad;
          if (pos.distanceToSquared(a.pos)>=R*R) return;
          const h=Math.sqrt(Math.max(0,R*R-(pos.x-a.pos.x)**2-(pos.z-a.pos.z)**2));
          pos.y=a.pos.y+side*(h+0.03);
          out.subVectors(pos,a.pos).normalize();
        });
        if (pos.y===y) break;
      }
    }
    return n;
  };
  const avoidRocks = (pos, dir, rad, look, out) => {
    out.set(0,0,0);
    delta.copy(pos).addScaledVector(dir,look);
    nearby(pos,delta,rad+12,a => {
      vp.subVectors(a.pos,pos);
      const s=vp.dot(dir), R=a.body+rad+12;
      if (s<0 || s>look+a.body) return;
      vq.copy(dir).multiplyScalar(s).sub(vp);
      const l=vq.length();
      if (l>=R) return;
      if (l<0.01) vq.copy(Y); else vq.divideScalar(l);
      out.addScaledVector(vq,(1-s/(look+a.body))*(1.2-l/R)*2.2);
    });
    return out;
  };
  const blocked = (p,q) => !!trace(p,q,0);
  const lead = new THREE.Vector3(), muzzle = new THREE.Vector3(), sight = new THREE.Vector3();
  const intercept = (e, origin, speed) => {
    const velocity = (e.mode ? 150 : 118)*(e.kind ? 1.12 : 1);
    lead.subVectors(e.pos,origin);
    const b=velocity*lead.dot(e.dir), k=speed*speed-velocity*velocity;
    const time=(b+Math.sqrt(b*b+k*lead.lengthSq()))/k;
    return lead.copy(e.pos).addScaledVector(e.dir,velocity*time);
  };

  const spawnCap = (pos, dir, hp) => {
    CAP.alive = true; CAP.dying = 0; CAP.hp = CAP.max = hp || cfg.capHp || 140; capMesh.visible = true;
    if (pos) CAP.pos.copy(pos); else { rdir(CAP.pos); CAP.pos.y *= 0.2; CAP.pos.normalize().multiplyScalar(1000).add(S.pos); CAP.pos.y = clamp(CAP.pos.y, FLOOR + 160, 9e9); }
    if (dir) CAP.dir.copy(dir).normalize(); else CAP.dir.set(-CAP.pos.z + S.pos.z, 0, CAP.pos.x - S.pos.x).normalize();
    CAP.tcool = CAP_TUR.map(() => rnd(1, 3)); S.events.push(['cap', 1]);
  };
  const spawnEnemy = (kind, pos, dir) => { const e = E.find(x => !x.alive); if (!e) return null; e.alive = true; e.kind = kind; e.hp = cfg.tough ? (kind ? 7 : 5) : (kind ? 4 : 3); e.cool = rnd(1, 3); e.mode = 0; e.timer = 0; e.hit = 0; e.burst = 0; e.pos.copy(pos); e.dir.copy(dir).normalize(); e.aim.copy(S.pos); return e; };
  const spawnAlly = (pos, dir) => { const a = AL.find(x => !x.alive); if (!a) return null; a.alive = true; a.cool = rnd(0.5, 1.5); a.mode = 0; a.timer = 0; a.burst = 0; a.pos.copy(pos); a.dir.copy(dir).normalize(); a.aim.copy(pos); return a; };
  const capHit = (p, a, b) => { for (let i = 0; i < CAP.sph.length; i++) if (segHit(a, b, CAP.sph[i], CAP_SPH[i][3])) return i + 1; return 0; };
  const hurt = d => { if (S.over || S.grace > 0 || cfg.god) return; S.shield = Math.max(0, S.shield - d); S.hurt = 1; S.shake = Math.min(1.6, S.shake + 0.5); S.events.push(['hurt', 1]); sparks(S.pos, 30, 4, 9, 12, 90);
    if (S.shield === 0) { S.over = S.dead = true; ship.visible = false; boom(S.pos, 3.2, false); boom(v3.copy(S.pos).addScaledVector(fwd, 8), 2, true); S.events.push(['over', 0]); } };

  const cam = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), fov: 38, lens: null };
  const applyCam = () => { camera.position.copy(cam.pos); camera.quaternion.copy(cam.quat); camera.up.copy(cam.up); camera.fov = cam.fov; camera.userData.lens = cam.lens; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); };
  // Ship-local frame: X is the nose, Y is the canopy, Z is starboard.
  // Keep the decorative bank separate so a held turn stays in one plane.
  const attitude = new THREE.Quaternion().setFromAxisAngle(Y, S.yaw);
  const localRate = new THREE.Vector3(), correction = new THREE.Quaternion();
  const pointToward = (direction, maxAngle) => {
    correction.setFromUnitVectors(fwd, direction);
    const angle = 2*Math.acos(clamp(correction.w,-1,1));
    if (angle>maxAngle) correction.slerp(q1.identity(),1-maxAngle/angle);
    attitude.premultiply(correction).normalize();
    fwd.copy(X).applyQuaternion(attitude);
  };
  const stage = {
    scene, camera, views: { chase: {} }, state: S, fighter, enemies: E,
    look: { exposure: 1.05, bloom: 0.2, grain: cfg.belt ? 0.007 : 0.02, ca: cfg.belt ? 0.004 : 0.016, vignette: 0.55, contrast: 1.14, sat: 1.28, lift: [0, 0.012, 0.03], gain: [1.04, 1.0, 0.95] },
    setView() {}, setParams() {},
    reset() { S.t = 0;
      pi=particleCount=di=0; pLife.fill(0); pSize.fill(0); flashL.intensity=0;
      for(const d of D) d.life=0;
      for(const ring of rings) ring.m.visible=false;
      S.turn=0; S.lift=0; S.bump=-1; S.lock=null; S.cool=0; S.events.length=0; S.shown=false; S.sight=sight; if (cfg.seed) RAND = mulberry(cfg.seed); for (const e of E) e.alive = false; for (const a of AL) a.alive = false; CAP.alive = false; CAP.dying = 0; capMesh.visible = false; Object.assign(S, { grace: cfg.takeoff ? 0 : 5, t0: 0, shotId: -1, yaw: cfg.yaw ?? (cfg.takeoff ? 0 : -0.2), pitch: 0, roll: 0, speed: cfg.takeoff ? 0 : 110, score: 0, wave: 0, kills: 0, shield: 100, over: false, dead: false, boost: 0, shake: 0, flash: 0, waveT: 2, left: 0, hurt: 0 }); attitude.setFromAxisAngle(Y,S.yaw); S.spin=0; S.pos.copy(START); S.phase = cfg.takeoff ? 'takeoff' : 'fly'; S.gear = cfg.takeoff ? 1 : 0; camPos.copy(S.pos).add(v1.set(-40, 9, 0)); ship.visible = true; for (const e of E) e.alive = false; for (const b of B) b.life = 0; for (const a of A) { a.dead = 0; a.hp = Math.ceil(a.r / (cfg.belt ? 8 : 5)); } },
    step(dt, inp) { S.grace = Math.max(0, (S.grace || 0) - dt);
      S.t = (S.t || 0) + dt;
      if (S.over) inp = { x: 0, y: 0, boost: false, fire: false };

      if (stage.auto && !S.over) { // film autopilot: hunt the best-aligned enemy, else the capital ship; fire when lined up
        let best = null, bs = -9; for (const e of E) if (e.alive) { v1.copy(e.pos).sub(S.pos); const d = v1.length(); const sc = v1.divideScalar(d).dot(fwd) * 2 - d / 900 + (e.kind ? 0.2 : 0); if (sc > bs) { bs = sc; best = e; } }
        let tp = null, td = 0; if (best) { td = best.pos.distanceTo(S.pos); tp = v2.copy(best.pos).addScaledVector(best.dir, (best.mode ? 150 : 125) * td / 900); } else if (CAP.alive) { td = CAP.pos.distanceTo(S.pos); tp = v2.copy(CAP.pos).add(v3.set(0, 18, 0).applyQuaternion(CAP.quat).addScaledVector(CAP.dir, 40 * Math.sin(S.t * 0.7))); }
        if (tp) { avoidRocks(S.pos, fwd, 9, 340, avoidV); if (avoidV.lengthSq() > 0) { v3.copy(tp).sub(S.pos); const L = v3.length(); v3.normalize().addScaledVector(avoidV, 1.3).normalize(); tp.copy(S.pos).addScaledVector(v3, L); } }
        if (tp) { const d = v3.copy(tp).sub(S.pos); const dd = d.length(); let dy = Math.atan2(-d.z, d.x) - S.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const wp = Math.asin(clamp(d.y / dd, -1, 1));
          inp = { x: -clamp(dy * 2.4, -1, 1), y: clamp(wp, -0.9, 0.9), boost: dd > 1100, fire: d.normalize().dot(fwd) > (best ? 0.992 : 0.996) && dd < (best ? 800 : 1000) && !blocked(S.pos, tp) };
          if (CAP.alive && !best && dd < 120) inp.y = 0.5; }
        else inp = { x: -0.3, y: 0, boost: false, fire: false };
        if (S.pos.y > C0.y + 220) inp.y = Math.min(inp.y, -0.35); else if (S.pos.y < C0.y - 140) inp.y = Math.max(inp.y, 0.35);
        if (S.pos.distanceTo(C0) > ARENA_R * 0.85) { const w = Math.atan2(S.pos.z - C0.z, C0.x - S.pos.x) - S.yaw; inp.x = -clamp(Math.atan2(Math.sin(w), Math.cos(w)) * 2, -1, 1); }
      }
      if (S.phase === 'takeoff') {   // scripted roll-out, rotation and climb; the player gets the stick at 90 m
        S.t0 = (S.t0 || 0) + dt; inp = { x: 0, y: 0, boost: false, fire: false };
        S.speed = Math.min(130, S.speed + (S.t0 > 1.5 ? 24 : 0) * dt); S.pitch = lerp(S.pitch, S.speed > 62 ? (S.pos.y - START.y > 40 ? 0.66 : 0.28) : 0, 1 - Math.exp(-dt * 2.2));
        if (S.speed < 62) S.pos.y = START.y; if (S.pos.y > (cfg.handoffY || 90)) S.phase = 'fly';
      }
      S.gear = lerp(S.gear ?? 0, S.phase === 'takeoff' && S.pos.y - START.y < 14 ? 1 : 0, 1 - Math.exp(-dt * 1.4));
      // ---- asteroids
      for (let i = 0; i < NA; i++) { const a = A[i];
        if (a.dead > 0) { a.dead -= dt; if (a.dead <= 0) { a.hp = Math.ceil(a.r / (cfg.belt ? 8 : 5)); a.dead = 0; } }
        a.old.copy(a.pos); a.th += a.w * dt; a.pos.set(Math.cos(a.th) * a.a, 0, Math.sin(a.th) * a.a).applyQuaternion(a.tilt).add(cfg.orbit ? C0 : OC);
        if (S.t <= dt) a.old.copy(a.pos);
        q1.setFromAxisAngle(a.ax, a.th * 8 * a.spin + i); m4.compose(a.pos, q1, a.dead > 0 ? zero : a.sc); a.mesh.setMatrixAt(a.index,m4);
      }
      for (const mesh of shapes) mesh.instanceMatrix.needsUpdate=true;
      for (const a of orbiters) a.pos.copy(a.local).applyQuaternion(cfg.satellites.quaternion).add(cfg.satellites.position);
      // ---- player
      const k = 1 - Math.exp(-dt * 4.5);
      const manual = !!cfg.belt && !stage.auto;
      const steer = clamp(inp.x,-1,1);
      S.warn = S.phase !== 'takeoff' && (S.pos.distanceTo(C0)>ARENA_R || S.pos.y<FLOOR+40);
      if (manual) {
        const rise = clamp(inp.y,-1,1), spin = clamp(inp.roll || 0,-1,1);
        const smooth = (old,goal) => lerp(old||0,goal,1-Math.exp(-dt*(!goal ? 24 : old*goal<0 ? 17 : 10)));
        S.turn=smooth(S.turn,steer);
        S.lift=smooth(S.lift,rise);
        S.spin=smooth(S.spin,spin);
        const sensitivity=clamp(inp.sensitivity ?? 0.64,0.35,1);
        const rate=sensitivity*(inp.brake ? 2.45 : 2.05)/Math.max(1,Math.hypot(S.turn,S.lift));
        localRate.set(3.35*sensitivity*S.spin,-rate*S.turn,rate*S.lift);
        const omega=localRate.length();
        if (omega>1e-7) attitude.multiply(q1.setFromAxisAngle(localRate.divideScalar(omega),omega*dt)).normalize();
        fwd.copy(X).applyQuaternion(attitude);
        if (S.warn && !steer && !rise && !spin && omega<0.05) {
          pointToward(v1.subVectors(C0,S.pos).normalize(),dt*1.35);
        }
        S.roll=lerp(S.roll,-0.55*S.turn,1-Math.exp(-dt*7));
        ship.quaternion.copy(attitude).multiply(q1.setFromAxisAngle(X,S.roll));
        S.yaw=Math.atan2(-fwd.z,fwd.x);
        S.pitch=Math.asin(clamp(fwd.y,-1,1));
      } else {
        S.roll=lerp(S.roll,-steer*1.15,k); S.yaw-=steer*dt*1.15;
        if (S.phase!=='takeoff') S.pitch=clamp(lerp(S.pitch,inp.y,1-Math.exp(-dt*3)),-1.2,1.2);
        if (S.warn) {
          const dy=Math.atan2(S.pos.z-C0.z,C0.x-S.pos.x)-S.yaw;
          S.yaw+=clamp(Math.atan2(Math.sin(dy),Math.cos(dy)),-1,1)*dt*1.6;
          S.pitch=lerp(S.pitch,clamp((C0.y-S.pos.y)/500,-0.5,0.5),dt*2);
        }
        attitude.setFromAxisAngle(Y,S.yaw).multiply(q1.setFromAxisAngle(Z,S.pitch));
        fwd.copy(X).applyQuaternion(attitude);
        ship.quaternion.copy(attitude).multiply(q1.setFromAxisAngle(X,S.roll));
      }
      const braking=manual && inp.brake;
      const cruise=manual ? (inp.fire ? 82 : 106) : 125;
      if(S.phase!=='takeoff') S.speed=lerp(S.speed,S.over ? 0 : braking ? 32 : inp.boost ? 230 : cruise,1-Math.exp(-dt*(braking ? 5 : 1.8)));
      S.boost=lerp(S.boost,inp.boost && !braking ? 1 : 0,k);
      prev.copy(S.pos); S.pos.addScaledVector(fwd, S.speed * dt);
      if (S.phase !== 'takeoff' && !S.over) {
        const hit = trace(prev,S.pos,10,true);
        if (hit) {
          const a=hit.rock;
          normal.copy(a.old || a.pos).lerp(a.pos,hit.t);
          vn.copy(prev).lerp(S.pos,hit.t).sub(normal).normalize();
          delta.subVectors(S.pos,a.pos);
          delta.addScaledVector(vn,Math.max(0,a.body+10.06-delta.dot(vn)));
          S.pos.copy(a.pos).add(delta);
        }
        if (rockPush(S.pos,10,vn) || hit) {
          // Bank along the surface. Head-on impacts deflect upward.
          normal.copy(fwd).addScaledVector(vn,Math.max(0,-fwd.dot(vn)));
          if (normal.lengthSq()<0.025) normal.copy(Y).addScaledVector(vn,-vn.y);
          normal.normalize().addScaledVector(vn,0.35).normalize();
          if (manual) {
            pointToward(normal,dt*2.9);
            ship.quaternion.copy(attitude).multiply(q1.setFromAxisAngle(X,S.roll));
          } else {
            const dy=Math.atan2(-normal.z,normal.x)-S.yaw;
            S.yaw+=clamp(Math.atan2(Math.sin(dy),Math.cos(dy)),-1,1)*dt*3.4;
            S.pitch=lerp(S.pitch,Math.asin(clamp(normal.y,-0.95,0.95)),1-Math.exp(-dt*4));
          }
          S.speed=Math.max(36,S.speed*Math.exp(-dt*6));
          if (S.t-S.bump>1) { S.bump=S.t; hurt(6); sparks(S.pos,16,9,6,3,70); S.events.push(['bump',1]); }
        }
      }
      // Keep the pilot outside the moving cruiser's hull and nacelles.
      if (manual && CAP.alive && S.pos.distanceToSquared(CAP.pos)<380*380) {
        for (let i=0;i<CAP.sph.length;i++) {
          const hull=CAP.sph[i], clearance=CAP_SPH[i][3]+13;
          vn.subVectors(S.pos,hull);
          if(vn.lengthSq()>=clearance*clearance) continue;
          if(vn.lengthSq()<1e-8)vn.copy(Y);
          vn.normalize();
          S.pos.copy(hull).addScaledVector(vn,clearance);
          normal.copy(fwd).addScaledVector(vn,Math.max(0,-fwd.dot(vn))+.55).normalize();
          pointToward(normal,dt*2.7);
          ship.quaternion.copy(attitude).multiply(q1.setFromAxisAngle(X,S.roll));
          S.speed=Math.max(32,S.speed*Math.exp(-dt*7));
        }
      }
      ship.position.copy(S.pos);
      if (!S.over) S.shield = Math.min(100, S.shield + dt * 2.5);
      if (!S.over && HAS_PLANET && S.pos.distanceTo(PCEN) < MOON_R + 14) hurt(1000); if (S.phase !== 'takeoff' && S.pos.y < FLOOR + 6) { S.pos.y = FLOOR + 6; S.pitch = Math.max(S.pitch, 0.2); if (!S.over) hurt(20 * dt + 0.4); }
      // Hold a visible target through small steering corrections, then lead
      // from each alternating muzzle instead of the centre of the hull.
      const speed = 1050 + S.speed;
      let target=null, best=manual ? 0.961 : 0.978;
      for (const e of E) if (e.alive) {
        v1.subVectors(e.pos,S.pos);
        const d=v1.length();
        if (d>1400 || d<1) continue;
        const score=v1.dot(fwd)/d + (S.lock===e ? 0.009 : 0) - d*0.000002;
        if (score>best && !blocked(S.pos,e.pos) && !blocked(S.pos,intercept(e,S.pos,speed))) {
          best=score; target=e;
        }
      }
      S.lock=target;
      sight.copy(S.pos).addScaledVector(fwd,450);
      S.cool=inp.fire ? S.cool-dt : Math.max(0,S.cool-dt);
      if (inp.fire && S.cool<=0 && !S.over) {
        S.cool=0.072+Math.max(-0.04,S.cool);
        S.gun=-S.gun;
        muzzle.set(5,-0.4,3.4*S.gun).applyQuaternion(ship.quaternion).add(S.pos);
        v3.copy(target ? intercept(target,muzzle,speed) : sight).sub(muzzle).normalize();
        shoot(muzzle,v3,speed,true);
        emit(FLASH,muzzle,fwd.x*S.speed,fwd.y*S.speed,fwd.z*S.speed,0.06,5,2,8,10);
        S.events.push(['shot',1]);
      }
      // ---- drones
      let alive = 0;
      for (let i = 0; i < NE; i++) { const e = E[i];
        if (!e.alive) { m4.compose(zero, q1.identity(), zero); drones.setMatrixAt(i, m4); cores.setMatrixAt(i, m4); raiders.setMatrixAt(i, m4); raidCores.setMatrixAt(i, m4); continue; }
        alive++; const dist = e.pos.distanceTo(S.pos); e.timer -= dt; e.cool -= dt; e.hit = Math.max(0, e.hit - dt * 4);
        if (e.mode === 0 && dist < 170) { e.mode = 1; e.timer = rnd(2, 3.5); rdir(e.aim).multiplyScalar(700).add(e.pos); }
        if (e.mode === 1 && e.timer <= 0) e.mode = 0;
        if (e.mode === 0) e.aim.copy(S.pos).addScaledVector(fwd, S.speed * dist / 420);
        // steer: toward aim, away from the moon and big rocks
        v1.copy(e.aim).sub(e.pos).normalize(); const md = HAS_PLANET ? e.pos.distanceTo(PCEN) : 1e9; if (e.pos.y < FLOOR + 90) v1.y += 0.8; if (md < MOON_R + 260) v1.addScaledVector(v2.copy(e.pos).sub(PCEN).normalize(), (MOON_R + 260 - md) / 90).normalize();
        avoidRocks(e.pos, e.dir, 10, 280, avoidV); if (avoidV.lengthSq() > 0) v1.addScaledVector(avoidV, 1.6).normalize(); const ang = Math.acos(clamp(v1.dot(e.dir), -1, 1)); if (ang > 1e-3) e.dir.lerp(v1, Math.min(1, (1.25 + S.wave * 0.04 + (e.kind ? 0.6 : 0)) * dt / ang)).normalize();
        e.pos.addScaledVector(e.dir, (e.mode ? 150 : 118) * (e.kind ? 1.12 : 1) * dt); rockPush(e.pos, 10);
        if (e.mode === 0 && !S.over && dist < 850 && ang < 0.1 && e.cool <= 0 && !blocked(e.pos, S.pos)) { e.cool = e.burst > 0 ? 0.14 : rnd(1.1, 2.2); e.burst = e.burst > 0 ? e.burst - 1 : (manual ? 2 : 3);
          v2.copy(S.pos).addScaledVector(fwd, S.speed * dist / 360).sub(e.pos).normalize().addScaledVector(rdir(v3), 0.018).normalize(); if (e.kind) { for (const sd of [-1, 1]) { v1.set(2, 0, sd * 9).applyQuaternion(q1.setFromUnitVectors(X, e.dir)); shoot(v3.copy(e.pos).add(v1), v2, 380, false); } } else shoot(v3.copy(e.pos).addScaledVector(e.dir, 9), v2, 360, false); S.events.push(['eshot', clamp(500 / (dist + 50))]); }
        q1.setFromUnitVectors(X, e.dir); if (e.kind) { m4.compose(e.pos, q1, one); raiders.setMatrixAt(i, m4); raidCores.setMatrixAt(i, m4); m4.compose(zero, q1.identity(), zero); drones.setMatrixAt(i, m4); cores.setMatrixAt(i, m4); } else { m4.compose(e.pos, q1, one); drones.setMatrixAt(i, m4); cores.setMatrixAt(i, m4); m4.compose(zero, q1.identity(), zero); raiders.setMatrixAt(i, m4); raidCores.setMatrixAt(i, m4); }
        if (RAND() < dt * 40) emit(FIRE, v2.copy(e.pos).addScaledVector(e.dir, -12), 0, 0, 0, 0.35, 2.2, 5, 0.4, 3); }
      drones.instanceMatrix.needsUpdate = cores.instanceMatrix.needsUpdate = raiders.instanceMatrix.needsUpdate = raidCores.instanceMatrix.needsUpdate = true;
      if (S.started && !S.over && alive === 0) { S.waveT -= dt; if (S.waveT <= 0) { spawnWave(); S.waveT = 3.5; } } S.left = alive;

      // ---- wingmen: hunt the nearest enemy, jink, fire; otherwise form up on the player
      for (let i = 0; i < NAL; i++) { const a = AL[i];
        if (!a.alive) { m4.compose(zero, q1.identity(), zero); allyMesh.setMatrixAt(i, m4); allyCores.setMatrixAt(i, m4); continue; }
        a.timer -= dt; a.cool -= dt; let tg = null, bd = 1e9; for (const e of E) if (e.alive) { const d = e.pos.distanceTo(a.pos); if (d < bd) { bd = d; tg = e; } }
        if (tg) { if (a.mode === 0 && bd < 120) { a.mode = 1; a.timer = rnd(1.2, 2.4); rdir(a.aim).multiplyScalar(500).add(a.pos); } if (a.mode === 1 && a.timer <= 0) a.mode = 0; if (a.mode === 0) a.aim.copy(tg.pos).addScaledVector(tg.dir, 130 * bd / 800); }
        else if (CAP.alive) { v1.copy(CAP.pos).sub(a.pos); a.aim.copy(CAP.pos).add(v2.set(Math.sin(S.t + i * 2) * 140, 40 + Math.cos(S.t * 0.7 + i) * 60, Math.cos(S.t + i * 2) * 140)); bd = v1.length(); }
        else a.aim.copy(S.pos).addScaledVector(fwd, 150).add(v2.set(i * 40 - 40, 15 * (i % 2 ? 1 : -1), i * 30));
        v1.copy(a.aim).sub(a.pos).normalize(); avoidRocks(a.pos, a.dir, 10, 280, avoidV); if (avoidV.lengthSq() > 0) v1.addScaledVector(avoidV, 1.6).normalize(); const ang = Math.acos(clamp(v1.dot(a.dir), -1, 1)); if (ang > 1e-3) a.dir.lerp(v1, Math.min(1, 2.1 * dt / ang)).normalize();
        a.pos.addScaledVector(a.dir, (tg || CAP.alive ? 168 : 130) * dt); rockPush(a.pos, 10);
        if ((tg || CAP.alive) && a.mode === 0 && ang < 0.08 && bd < 750 && a.cool <= 0 && !(tg && blocked(a.pos, tg.pos))) { a.cool = a.burst > 0 ? 0.09 : rnd(0.5, 1.1); a.burst = a.burst > 0 ? a.burst - 1 : 4; for (const sd of [-1, 1]) { v1.set(3, 0, sd * 9.4).applyQuaternion(q1.setFromUnitVectors(X, a.dir)); v2.copy(a.dir).addScaledVector(rdir(v3), 0.012).normalize(); shoot(v3.copy(a.pos).add(v1), v2, 900, true); } }
        q1.setFromUnitVectors(X, a.dir); const rl = -clamp(v1.set(0, 0, 0).copy(a.aim).sub(a.pos).cross(a.dir).y * 0.0016, -1, 1); q1.multiply(v1.set(0, 0, 0) && new THREE.Quaternion().setFromAxisAngle(X, rl * 1.4 + Math.sin(S.t * 1.3 + i) * 0.25));
        m4.compose(a.pos, q1, one); allyMesh.setMatrixAt(i, m4); allyCores.setMatrixAt(i, m4);
        if (RAND() < dt * 40) emit(FIRE, v2.copy(a.pos).addScaledVector(a.dir, -11), 0, 0, 0, 0.3, 2.0, 0.6, 2.2, 6); }
      if (NAL) allyMesh.instanceMatrix.needsUpdate = allyCores.instanceMatrix.needsUpdate = true;
      // ---- capital ship: drifts, bristles with turrets, burns and breaks apart when its hull is gone
      if (CAP.alive || CAP.dying > 0) {
        CAP.pos.addScaledVector(CAP.dir, CAP.speed * dt * (CAP.dying > 0 ? 0.3 : 1)); v1.set(0, 0, 0); q1.setFromUnitVectors(X, CAP.dir); CAP.quat.copy(q1); capMesh.position.copy(CAP.pos); capMesh.quaternion.copy(CAP.quat);
        for (let i = 0; i < CAP_SPH.length; i++) CAP.sph[i].set(CAP_SPH[i][0], CAP_SPH[i][1], CAP_SPH[i][2]).applyQuaternion(CAP.quat).add(CAP.pos);
        if (CAP.pos.distanceTo(C0) > ARENA_R * 0.9) { v1.copy(C0).sub(CAP.pos); v1.y = 0; CAP.dir.lerp(v1.normalize(), dt * 0.15).normalize(); }
        for (const sd of [[-300, 22, 52], [-300, 22, -52], [-300, -22, 52], [-300, -22, -52]]) { v1.set(sd[0], sd[1], sd[2]).applyQuaternion(CAP.quat).add(CAP.pos); emit(FLASH, v1, 0, 0, 0, 0.05, 54, 0.45 * (CAP.alive ? 1 : 0.3), 1.0 * (CAP.alive ? 1 : 0.3), 4.2 * (CAP.alive ? 1 : 0.3)); if (RAND() < dt * 14) emit(FIRE, v1, -CAP.dir.x * 60, -CAP.dir.y * 60, -CAP.dir.z * 60, 0.7, 14, 0.4, 1.0, 3.4); }
        if (CAP.alive) {
          for (let i = 0; i < CAP_TUR.length; i++) { CAP.tcool[i] -= dt; v1.set(CAP_TUR[i][0] + 14, CAP_TUR[i][1] + 4, CAP_TUR[i][2]).applyQuaternion(CAP.quat).add(CAP.pos); const d = v1.distanceTo(S.pos);
            if (CAP.tcool[i] <= 0 && d < 1150 && !S.over) { CAP.tcool[i] = rnd(0.9, 2.2); v2.copy(S.pos).addScaledVector(fwd, S.speed * d / 520).sub(v1).normalize().addScaledVector(rdir(v3), 0.03).normalize(); shoot(v1, v2, 520, false); emit(FLASH, v1, 0, 0, 0, 0.12, 14, 10, 2.5, 1.2); S.events.push(['eshot', clamp(600 / (d + 80))]); } }
          if (CAP.hp < CAP.max * 0.6 && RAND() < dt * 10) { v1.set(rnd(-250, 230), rnd(-10, 40), rnd(-70, 70)).applyQuaternion(CAP.quat).add(CAP.pos); emit(SMOKE, v1, 0, 0, 0, 2.2, 28, 0.35, 0.3, 0.28); emit(FIRE, v1, 0, 6, 0, 0.5, 9, 6, 1.6, 0.3); }
          if (CAP.hp <= 0) { CAP.alive = false; CAP.dying = 2.8; S.score += 2500; S.kills++; S.events.push(['capdie', 1]); }
        } else {
          CAP.dying -= dt; if (RAND() < dt * 11) { v1.set(rnd(-270, 270), rnd(-20, 60), rnd(-90, 90)).applyQuaternion(CAP.quat).add(CAP.pos); boom(v1, rnd(1.6, 3.6), RAND() < 0.4); }
          if (CAP.dying <= 0) { capMesh.visible = false; boom(CAP.pos, 9, true); for (let k = 0; k < 4; k++) boom(v1.copy(CAP.pos).add(v2.set(rnd(-160, 160), rnd(-40, 40), rnd(-60, 60)).applyQuaternion(CAP.quat)), 4.5, RAND() < 0.5); }
        } }

      for (let i = 0; i < raidObj.length; i++) { const e = E[i], o = raidObj[i]; if (e.alive && e.kind) placeCraft(o, e.pos, e.dir, Math.sin(S.t * 1.7 + i * 2) * 0.6, 1.0); else o.visible = false; }
      for (let i = 0; i < allyObj.length; i++) { const a = AL[i], o = allyObj[i]; if (a.alive) placeCraft(o, a.pos, a.dir, Math.sin(S.t * 1.3 + i) * 0.5, 1.0); else o.visible = false; }
      // ---- bolts
      for (let i = 0; i < NB; i++) { const b = B[i]; if (b.life <= 0) { m4.compose(zero, q1.identity(), zero); bolts.setMatrixAt(i, m4); continue; }
        b.life -= dt; v3.copy(b.pos); b.pos.addScaledVector(b.vel, dt); let gone = (HAS_PLANET && b.pos.distanceTo(PCEN) < MOON_R) || b.pos.y < FLOOR;
        const cover = !gone && trace(v3,b.pos,0,true);
        if (cover) b.pos.lerpVectors(v3,b.pos,cover.t);
        if (gone) sparks(b.pos, 8, 9, 4, 1);
        if (!gone && b.mine && CAP.alive && capHit(b.pos, v3, b.pos)) { gone = true; CAP.hp--; sparks(b.pos, 12, 10, 5, 2, 90); emit(FLASH, b.pos, 0, 0, 0, 0.1, 10, 9, 5, 2); S.events.push(['hit', 1]); if (RAND() < 0.12) boom(b.pos, 0.9, false); }
        else if (!gone && b.mine) { for (const e of E) if (e.alive && segHit(v3, b.pos, e.pos, e.kind ? 9 : 11)) { gone = true; e.hp--; e.hit = 1; sparks(b.pos, 22, 10, 2, 8, 110); S.events.push(['hit', 1]);
            if (e.hp <= 0) { e.alive = false; S.kills++; S.score += 100 * S.wave; boom(e.pos, 2.3, true); } break; } }
        else if (!gone && !S.over && segHit(v3, b.pos, S.pos, 6.5)) { gone = true; hurt(manual ? 6 : 9); }
        if (!gone && cover) {
          const a=cover.rock;
          gone=true;
          if (a.mesh && ICE) {
            normal.subVectors(b.pos,a.pos).normalize();
            drift.subVectors(a.pos,a.old).divideScalar(Math.max(dt,0.001));
            for(let n=0;n<11;n++){
              rdir(v1).multiplyScalar(rnd(4,19)).addScaledVector(normal,rnd(20,36)).add(drift);
              emit(SPARK,b.pos,v1.x,v1.y,v1.z,rnd(0.28,0.78),rnd(0.48,1.3),1.6,3.8,5.5);
            }
            emit(SMOKE,b.pos,drift.x,drift.y,drift.z,0.5,4.2,0.48,0.78,1.1);
          } else sparks(b.pos,8,9,6,3,70);
          if (b.mine && a.hp && --a.hp<=0) {
            a.dead=30; S.score+=10*Math.ceil(a.r/5); shatter(a,dt);
            a.mesh.setMatrixAt(a.index,m4.makeScale(0,0,0));
          }
        }
        if (gone) b.life = 0;
        q1.setFromUnitVectors(X, v1.copy(b.vel).normalize()); m4.compose(b.pos, q1, b.life > 0 ? one : zero); bolts.setMatrixAt(i, m4); }
      bolts.instanceMatrix.needsUpdate = true;
      // ---- particles
      pg.setDrawRange(0,particleCount);
      for (let i = 0; i < particleCount; i++) { if (pLife[i] <= 0) { if (pSize[i] !== 0) pSize[i] = 0; continue; }
        pLife[i] -= dt; const kk = Math.max(0, pLife[i] / pMax[i]), j = i * 3, kind = pKind[i], drag = Math.exp(-dt * (kind === SPARK ? 1.1 : 2.6));
        pPos[j] += pVel[j] * dt; pPos[j + 1] += pVel[j + 1] * dt; pPos[j + 2] += pVel[j + 2] * dt; pVel[j] *= drag; pVel[j + 1] *= drag; pVel[j + 2] *= drag;
        let I = kk, gk = 1, bk = 1, sz = pS0[i];
        if (kind === FIRE) { I = kk * kk; gk = 0.25 + 0.75 * kk; bk = kk * kk; sz *= 1 + (1 - kk) * 1.7; } else if (kind === FLASH) { I = kk * kk; sz *= 1.2 - 0.2 * kk; } else if (kind === SMOKE) { I = Math.sin(kk * Math.PI) * 0.55; sz *= 1 + (1 - kk) * 2.5; } else { I = Math.min(1, kk * 3); }
        pCol[j] = pBase[j] * I; pCol[j + 1] = pBase[j + 1] * I * gk; pCol[j + 2] = pBase[j + 2] * I * bk; pSize[i] = pLife[i] > 0 ? sz : 0; }
      pg.attributes.position.needsUpdate = pg.attributes.aCol.needsUpdate = pg.attributes.aSize.needsUpdate = true;
      // Pack active shards so empty pool slots cost no vertex processing.
      chunks.count=0;
      for (const d of D) {
        if (d.life<=0) continue;
        d.life-=dt;
        if(d.life<=0) continue;
        d.pos.addScaledVector(d.vel,dt); d.ang+=d.w*dt;
        q1.setFromAxisAngle(d.ax,d.ang);
        const u=clamp(d.life/0.85), size=d.s*u*u*(3-2*u);
        m4.compose(d.pos,q1,v1.set(size,size*d.flat,size*d.long));
        chunks.setMatrixAt(chunks.count,m4);
        if (ICE) chunkG.attributes.aInst.setXYZW(chunks.count,d.id*37%397,d.id*73%383,d.id*101%379,Math.max(1,d.s));
        chunks.setColorAt(chunks.count++,d.tint);
      }
      if (ICE) chunkG.attributes.aInst.needsUpdate=true;
      chunks.instanceColor.needsUpdate=true;
      chunks.instanceMatrix.needsUpdate=true;
      for (const r of rings) { if (!r.m.visible) continue; r.life -= dt; const kk = 1 - r.life / r.max; if (r.life <= 0) { r.m.visible = false; continue; } r.m.scale.setScalar(r.size * (0.08 + Math.pow(kk, 0.55))); r.m.material.color.copy(r.c).multiplyScalar((1 - kk) * (1 - kk)); }
      flashL.intensity *= Math.exp(-dt * 9); S.shake *= Math.exp(-dt * 3.5); S.flash *= Math.exp(-dt * 5); S.hurt *= Math.exp(-dt * 3);
      // ---- chase camera
      if (manual) upv.copy(Y).applyAxisAngle(X,S.roll*0.19).applyQuaternion(attitude);
      else upv.copy(Y).applyQuaternion(ship.quaternion).lerp(Y,0.55).normalize();
      look.copy(S.pos).addScaledVector(fwd, -((manual && W>H ? 36 : 30) + S.boost * 7)).addScaledVector(upv, manual && W>H ? 7 : 4.6);
      const directed = !!stage.direct; const cinema = directed || (S.phase === 'takeoff' && cfg.takeoff);   // opening shot: trackside, then a swinging chase
      if (!cinema) { if (S.t<=dt) camPos.copy(look);
        else camPos.add(delta.subVectors(S.pos,prev)).lerp(look,1-Math.exp(-dt*(manual ? 14 : 11)));
        const wall=trace(S.pos,camPos,2);
        if (wall) camPos.lerpVectors(S.pos,camPos,Math.max(0,wall.t-0.01));
         } else if (directed) { const r = stage.direct(S, { E, AL, CAP, fwd, ship }); camPos.copy(r.pos); rockPush(camPos, 22); lookT.copy(r.at); cinFov = r.fov; cinFst = r.fstop; cinFocus = r.focus || 0; cinUp.copy(r.up || Y); } else {
        // Follow in runway coordinates so speed changes never pull the camera
        // through the fighter. Ease from a low front quarter to the engines.
        const k = S.t0 || 0;
        const ease = (a,b) => { const u=clamp((k-a)/(b-a)); return u*u*(3-2*u); };
        const sweep = ease(0,6.8), climb = ease(4.1,10.5), wide = ease(8,14);
        const angle = 0.53 + 2.31*sweep + 0.24*wide;
        const radius = 36 - 3*Math.sin(Math.PI*sweep) - 6*climb + 13*wide;
        const trail = Math.sin(S.pitch)*radius*0.78;
        camPos.set(S.pos.x+Math.cos(angle)*radius,
          Math.max(-1.6,S.pos.y-1.25+4.8*sweep+4*climb-trail),
          S.pos.z+Math.sin(angle)*radius);
        lookT.copy(S.pos).addScaledVector(fwd,0.6+3*wide);
        cinUp.copy(Y); cinFocus=camPos.distanceTo(S.pos);
        cinFov=36+11*Math.sin(Math.PI*sweep)+4*climb; cinFst=3.2;
      }
      // takeoff effects: engine glow on the wet apron, burner sparks, wheel spray
      if (cinema && !directed && S.speed > 1 && !S.over) {
        plumeL.position.copy(S.pos).addScaledVector(fwd, -13); plumeL.intensity = 14000 * Math.min(1, (S.t0 || 0) / 3);
        const n = Math.min(8, Math.round(dt * 260));
        for (let i = 0; i < n; i++) { v3.set(-10, 0.1, (i % 2 ? 1 : -1) * 1.45).applyQuaternion(ship.quaternion).add(S.pos); rdir(v1).multiplyScalar(7); v1.addScaledVector(fwd, -(S.speed * 0.5 + rnd(10, 70)));
          emit(SPARK, v3, v1.x, v1.y, v1.z, rnd(0.4, 1.2), rnd(0.35, 0.9), 12, 5, 1.2); if (i % 3 === 0) emit(FIRE, v3, v1.x * 0.2, v1.y * 0.2, v1.z * 0.2, rnd(0.2, 0.45), rnd(2.2, 3.5), 6, 2, 0.5); }
        if (S.pos.y - START.y < 4 && S.speed > 8) for (let i = 0; i < 4; i++) { v3.set(-3, -2.3, (i % 2 ? 1 : -1) * 1.1).applyQuaternion(ship.quaternion).add(S.pos); rdir(v1).multiplyScalar(5); v1.y = Math.abs(v1.y) * 1.2 + 2; v1.addScaledVector(fwd, -S.speed * 0.25);
          emit(SMOKE, v3, v1.x, v1.y, v1.z, rnd(0.9, 1.8), rnd(6, 11), 0.9, 0.62, 0.58); }
      } else plumeL.intensity = 0;
      camera.position.copy(camPos).add(v1.set(Math.sin(S.t*21),Math.sin(S.t*26),Math.cos(S.t*18)).multiplyScalar(S.shake * (manual ? 0.055 : 0.22))); camera.up.copy(cinema ? cinUp : upv); camera.lookAt(cinema ? lookT : look.copy(S.pos).addScaledVector(fwd, 34).addScaledVector(upv, 0.6));
      camera.fov = cinema ? cinFov : 38 + S.boost * 10; camera.userData.lens = cinema ? { fstop: cinFst, focus: cinFocus || camera.position.distanceTo(S.pos), dofScale: 1.0 } : { fstop: 2.4, focus: camera.position.distanceTo(S.pos), dofScale: 1.0 }; camera.updateProjectionMatrix();
      for (const r of rings) if (r.m.visible) r.m.quaternion.copy(camera.quaternion);
      cam.pos.copy(camera.position); cam.quat.copy(camera.quaternion); cam.up.copy(camera.up); cam.fov = camera.fov; cam.lens = camera.userData.lens;
      dome.position.copy(camera.position); domeU.uCam.value.copy(camera.position); partU.uScale.value = H / (2 * Math.tan(camera.fov * Math.PI / 360));
      stage.look.bloom = (manual ? 0.103 : 0.2) + S.flash * 0.06; stage.look.exposure = (manual ? 0.93 : 1.0) + S.flash * 0.06;
    },
    begin(t, info) { applyCam(); if (base && base.begin) base.begin(t, info); applyCam(); },
    update(t) { domeU.uT.value = t; if (base) base.update(t); fighter.throttle = (S.phase === 'takeoff' ? 0.35 + 0.65 * Math.min(1, (S.t0 || 0) / 4) : 0.5 + 0.5 * S.boost); fighter.gear = S.gear ?? 0; fighter.update(t); if (base) applyCam(); },
    jitter(i, n, u) { if (base) base.jitter && base.jitter(i, n, u); else aimLight(sun, SUN, v1.copy(S.pos)); },
    boom,
  };
  stage.api = { spawnEnemy, spawnAlly, spawnCap, E, AL, CAP, boom, rnd, rockPush, blocked };
  stage.attach = () => { ship.add(fighter.group); fighter.group.position.set(0, 0, 0); fighter.group.rotation.set(0, 0, 0); };
  stage.attach(); S.phase = cfg.takeoff ? 'takeoff' : 'fly'; S.gear = cfg.takeoff ? 1 : 0; if (cfg.takeoff) S.speed = 0;
  stage.step(0.016, { x: 0, y: 0 });
  return stage;
}
