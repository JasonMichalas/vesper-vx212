// Stage 3: the shipyard. The carrier HELIAD, half built, in an open-frame drydock
// inside an emission nebula: finished stern, bare ribs forward, weld arcs everywhere.
// The hero fighter runs down the finished deck, drops through the open hatch,
// threads the skeleton and leaves by the bow; the camera pulls back to show the yard.
// Stage time 0..16 s. View `shot` is the animated sequence; `sN` / `sN_M` = shot frozen at N.M s.
import * as THREE from 'three';
import { buildFighter } from '../fighter/index.js';
import { bakeEnv, shadowLight, aimLight } from '../core/env.js';
import { clamp, lerp, sstep, rng } from '../core/util.js';
import { makeNebula, nebulaRadiance, sunRadiance, SUN_DIR, SUN_E } from '../env/fleet/nebula.js';
import { makeMaterials, buildCarrier } from '../env/fleet/carrier.js';
import { YARD } from '../env/fleet/yard.js';
import { makeArcs, makeSparks, makeShafts, makeCones, weldOn, weldFlicker } from '../env/fleet/fx.js';
import { Bag, PAL } from '../env/fleet/kit.js';
import { box, cyl } from '../core/geo.js';
import { rod, GLOW } from '../env/fleet/greebles.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const CUT1 = 4.2 + 1 / 120, CUT2 = 8.8 + 1 / 120, CUT3 = 11.6 + 1 / 120, END = 16;
const NEB_GAIN = 1.0, AMB_GAIN = 1.6;

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,255,255,0.55)'); g.addColorStop(0.35, 'rgba(255,255,255,0.14)'); g.addColorStop(0.7, 'rgba(255,255,255,0.025)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.LinearSRGBColorSpace; return t;
}

// tug drone: 5 m work pod with manipulator arms, thruster quads and running lights (nose +x)
function droneBag(withPlate) {
  const b = new Bag(), { amber, graphite, slate, light, steelDark, ivory } = PAL;
  b.add(box(3.4, 1.5, 2.2), amber); b.add(box(1.2, 1.0, 1.8, { p: [1.9, 0.1, 0] }), graphite); b.add(box(0.1, 0.5, 1.3, { p: [2.52, 0.2, 0] }), [2, 9, 12], 'glow');
  b.add(box(2.2, 0.5, 2.5, { p: [-0.3, 0.95, 0] }), slate); b.add(box(1.0, 0.9, 1.6, { p: [-2.0, 0, 0] }), graphite);
  for (const x of [-1.4, 1.2]) for (const z of [-1.5, 1.5]) { b.add(cyl(0.34, 0.42, 0.9, { p: [x, 0.2, z] }, 8, 'y'), steelDark, 'steel'); b.add(box(0.5, 0.2, 0.5, { p: [x, 0.2, z * 0.86] }), slate); }
  for (const z of [-0.8, 0.8]) { b.add(rod([2.2, -0.5, z], [3.6, -1.5, z * 1.6], 0.09, 6), light); b.add(rod([3.6, -1.5, z * 1.6], [4.3, -2.6, z * 1.2], 0.07, 6), light); b.add(box(0.3, 0.3, 0.3, { p: [4.3, -2.7, z * 1.2] }), graphite); }
  b.add(new THREE.SphereGeometry(0.16, 8, 6).translate(0, 0.2, -1.9), GLOW.red, 'glow'); b.add(new THREE.SphereGeometry(0.16, 8, 6).translate(0, 0.2, 1.9), GLOW.green, 'glow');
  b.add(new THREE.SphereGeometry(0.14, 8, 6).translate(-1.2, 1.35, 0), GLOW.white, 'glow');
  for (const z of [-0.6, 0.6]) b.add(cyl(0.2, 0.2, 0.06, { p: [2.53, -0.35, z] }, 10, 'x'), [16, 18, 22], 'glow');
  b.add(rod([-0.6, 1.2, 0.6], [-0.9, 3.0, 0.6], 0.025, 4), light);
  if (withPlate) { b.add(box(9, 0.22, 6.4, { p: [4.2, -3.0, 0] }), ivory, 'hull'); b.add(box(8.4, 0.2, 5.8, { p: [4.2, -2.85, 0] }), [0.3, 0.32, 0.36], 'frame'); }
  return b;
}

export async function create({ renderer, W, H, q }) {
  const live=q.has('fly');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const camera = new THREE.PerspectiveCamera(30, W / H, 1, 40000);

  scene.add(makeNebula({ gain: NEB_GAIN }));
  const radiance = (d, o) => { nebulaRadiance(d, o, NEB_GAIN); sunRadiance(d, o); };
  const { env } = bakeEnv(renderer, radiance);
  scene.environment = env;

  // key: the star. fill: the nebula, one shadowed direction per sample.
  const sun = shadowLight(80, live ? 1536 : 3072, 700); scene.add(sun, sun.target);
  const amb = shadowLight(80, live ? 1024 : 1536, 700); scene.add(amb, amb.target);
  const sunDir = V(...SUN_DIR);
  const sT1 = V().crossVectors(sunDir, V(0, 1, 0)).normalize(), sT2 = V().crossVectors(sunDir, sT1).normalize();
  function setBox(l, size, dist) {
    const c = l.shadow.camera;
    if (c.right !== size || l.userData.dist !== dist) {
      c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 1; c.far = dist * 2; c.updateProjectionMatrix();
      l.userData.dist = dist;
      const texel = size * 2 / l.shadow.mapSize.x;
      l.shadow.normalBias = texel * 1.6; l.shadow.bias = -0.00012;
    }
  }

  if(live) amb.castShadow=false;
  const kit = makeMaterials(renderer, q);
  const carrier = await buildCarrier(renderer, q, kit);
  scene.add(carrier.group);
  const yard = carrier.yard || { welds: [], floods: [], lamps: [], beacons: [] };
  console.log('fleet stats ' + JSON.stringify(carrier.stats) + ' welds ' + yard.welds.length + ' floods ' + yard.floods.length);

  // ---- effects
  const welds = yard.welds;
  const arcs = makeArcs(welds), sparks = makeSparks(welds, { per: 26, W, H });
  const shafts = makeShafts({ sunDir: SUN_DIR, sunCol: SUN_E, XD: YARD.XD, X1: YARD.X1, hatch: YARD.HATCH });
  const cones = makeCones(yard.floods);
  if (!q.has('noarc')) scene.add(arcs); if (!q.has('nospark')) scene.add(sparks); if (q.has('cones')) scene.add(cones);
  if (!q.has('noshaft')) scene.add(shafts);

  const gtex = glowTexture();
  const sprite = (p, size, col) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gtex, color: new THREE.Color(...col), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true, fog: false })); s.position.set(...p); s.scale.setScalar(size); s.renderOrder = 5; scene.add(s); return s; };
  // beacons (steady nav lights and strobes)
  const beacons = carrier.extra?.beacons || [];
  const bSprites = beacons.map(b => sprite(b.p, 1, b.color));
  const bMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), kit.mats.glow, Math.max(1, beacons.length));
  { const m = new THREE.Matrix4(), c = new THREE.Color(); beacons.forEach((b, i) => { bMesh.setMatrixAt(i, m.compose(V(...b.p), new THREE.Quaternion(), V(b.size, b.size, b.size).multiplyScalar(0.5))); bMesh.setColorAt(i, c.setRGB(...b.color)); }); bMesh.frustumCulled = false; scene.add(bMesh); }
  // flood bank halos
  for (const f of yard.floods) sprite([f.p[0] + f.d[0] * 1.5, f.p[1] + f.d[1] * 1.5, f.p[2] + f.d[2] * 1.5], 34, [0.5, 0.62, 0.9]);

  // ---- drones
  const drnd = rng(515);
  const dGeo = [droneBag(false), droneBag(true)].map(b => { const g = new THREE.Group(); b.meshes(kit.mats, g); return g; });
  const droneDefs = [
    // inside the nave
    [[70, -9, -15], [-7, 0, 0], 1], [[160, -36, 13], [5, 0, 0], 0], [[230, -10, 14], [-4, 0.5, 0], 1], [[10, -40, -12], [6, 0, 0], 0], [[120, -6, 6], [0, -1.2, 0], 1],
    // over the hatch and the deck end
    [[-84, 30, 22], [0, -2.2, -0.6], 1], [[-40, 46, -30], [-5, -1, 2], 0], [[-10, 24, 40], [3, 0, -2], 1],
    // around the bow and the flanks
    [[372, 24, -46], [-4, -1, 2], 1], [[330, 64, 40], [-5, -2, -1], 0], [[430, -44, 20], [-6, 1, 0], 1], [[300, -70, -60], [4, 2, 1], 0], [[250, 40, -110], [-3, -2, 5], 1],
    [[90, 30, -120], [6, 0, 2], 0], [[-60, -30, 118], [5, 1, -1], 1], [[180, 90, 60], [-2, -4, -2], 0], [[-240, 60, -100], [7, -1, 2], 1], [[480, 80, -120], [-8, -3, 4], 0],
  ];
  const drones = droneDefs.map(([p, v, k]) => { const g = dGeo[k].clone(); g.scale.setScalar(1.5); scene.add(g); return { g, p, v, ph: drnd() * 6, yaw: Math.atan2(-v[2], v[0] || 1e-3) }; });

  // ---- local lights (no shadows): work lamps near the action, a few live arcs, fill floods
  const lampL = Array.from({ length: 6 }, () => { const l = new THREE.PointLight(new THREE.Color(0.82, 0.9, 1.0), 0, 60, 2); scene.add(l); return l; });
  const arcL = Array.from({ length: 5 }, () => { const l = new THREE.PointLight(new THREE.Color(0.6, 0.8, 1.0), 0, 70, 2); scene.add(l); return l; });
  [[-60, -150, 150, 0.9], [220, -150, 130, 0.9], [120, 30, 185, 0.6], [330, 120, -40, 0.5]].forEach(([x, y, z, k]) => { const l = new THREE.SpotLight(new THREE.Color(0.7, 0.82, 1.0), 120000 * k, 0, 0.55, 0.8, 2); l.position.set(x, y, z); l.target.position.set(x * 0.6, -20, 0); scene.add(l, l.target); });
  const nearCache = new Map();
  function nearestWelds(c, n) {
    const key = Math.round(c.x / 40) + ',' + Math.round(c.y / 40) + ',' + Math.round(c.z / 40);
    if (!nearCache.has(key)) { const cx = Math.round(c.x / 40) * 40, cy = Math.round(c.y / 40) * 40, cz = Math.round(c.z / 40) * 40; nearCache.set(key, welds.map((w, i) => [Math.hypot(w.p[0] - cx, w.p[1] - cy, w.p[2] - cz), i]).sort((a, b) => a[0] - b[0]).slice(0, n).map(e => welds[e[1]])); }
    return nearCache.get(key);
  }

  const fighter = await buildFighter(renderer, { texRes: +(q.get('tex') || 4096) });
  scene.add(fighter.group);
  const engLight = new THREE.PointLight(new THREE.Color(0.75, 0.85, 1.0), 0, 70, 2); engLight.position.set(-11.5, 0.2, 0); fighter.group.add(engLight);
  const engGlow = sprite([0, 0, 0], 9, [0.5, 0.7, 1.2]); scene.remove(engGlow); fighter.group.add(engGlow); engGlow.position.set(-10.6, 0.3, 0);

  const views = {
    wide: { pos: [1250, 260, -855], at: [0, -10, 0], fov: 34, fstop: 16, sh: [0, 0, 0, 620], near: 20, f: [520, 60, -200], roll: 0.22 },
    nave: { pos: [20, -21, -5], at: [200, -22, 0], fov: 46, fstop: 5.6, sh: [90, -20, 0, 130], f: [62, -22, 3], focus: 42 },
    hatch: { pos: [-215, 40, -78], at: [-95, -6, 0], fov: 36, fstop: 8, sh: [-90, 0, 0, 170], f: [-150, 14, 0] },
    weld: { pos: [148, -13.7, 27.6], at: [130, -15.5, 10], fov: 34, fstop: 2.8, sh: [150, -15, 0, 110], f: [110, -21, 3], focus: 5 },
    dock: { pos: [-330, 70, -340], at: [0, -10, 0], fov: 40, fstop: 11, sh: [0, 0, 0, 520], near: 5, f: [-150, 20, -120] },
    bow: { pos: [455, 18, -120], at: [300, -20, 0], fov: 38, fstop: 8, sh: [300, -10, 0, 200], f: [380, 0, -30] },
    top: { pos: [0, 700, 0.01], at: [0, 0, 0], fov: 50, fstop: 22, sh: [0, 0, 0, 620], f: [-240, 18, 0], near: 20 },
    side: { pos: [0, 30, -900], at: [0, -10, 0], fov: 44, fstop: 22, sh: [0, 0, 0, 620], near: 20, f: [-300, 40, -80] },
    shot: {}, s1: {}, s3: {}, s4: {}, s5_5: {}, s7: {}, s8_5: {}, s9_6: {}, s10_3: {}, s11: {}, s12: {}, s13: {}, s14_5: {}, s15_9: {},
  };

  // ---- the sequence ---------------------------------------------------------
  const F = V(), Fv = V(), cp = V(), ca = V(), tmp = V(), tgt = V(), foc = V(), o = [0, 0, 0];
  let shBox = [0, 0, 0, 500];
  const wob = (t, f, ph = 0) => Math.sin(t * f + ph) * 0.6 + Math.sin(t * f * 2.31 + ph * 1.7) * 0.4;
  function fighterAt(t, P) {
    let roll = 0, thr = 1; const gear = 0;
    if (t < CUT1) {            // A: down the finished deck, off the edge and down through the hatch
      const x = -408 + 76 * t, d = sstep(-150, -52, x);
      P.set(x, lerp(15, -21, d) + 0.4 * wob(t, 1.3), 2 + 1.0 * wob(t, 0.9, 2)); roll = 0.06 * wob(t, 1.1, 1); thr = 0.9;
    } else if (t < CUT2) {     // B: along the nave
      const s = t - CUT1; P.set(-72 + 60 * s, -22 + 1.6 * Math.sin(s * 1.1 + 0.5), 5.5 * Math.sin(s * 0.9 + 0.3)); roll = -0.32 * Math.cos(s * 0.9 + 0.3) + 0.04 * wob(s, 2.1); thr = 0.85;
    } else if (t < CUT3) {     // C: past the welder
      const s = t - CUT2; P.set(36 + 82 * s, -21 + 1.2 * Math.sin(s * 1.3), 3 - 4 * Math.sin(s * 1.0)); roll = 0.25 * Math.cos(s * 1.0); thr = 1;
    } else {                   // D: out through the bow, climbing away to port
      const s = t - CUT3, c = sstep(0.2, 3.2, s);
      P.set(252 + 88 * s + 10 * s * s, -20 + 54 * c * c + 30 * Math.max(0, s - 2.2), -70 * sstep(0.5, 3.4, s) - 40 * Math.max(0, s - 2.4)); roll = -0.75 * sstep(0.4, 1.6, s) * (1 - 0.55 * sstep(2.2, 3.6, s)); thr = 1;
    }
    return { roll, thr, gear };
  }
  const F2 = V();
  function fighterPose(t) {
    const cut = t < CUT1 ? CUT1 : t < CUT2 ? CUT2 : t < CUT3 ? CUT3 : 1e9, h = t + 0.02 < cut ? 0.02 : -0.02;
    fighterAt(t + h, F2); const r = fighterAt(t, F);
    Fv.copy(F2).sub(F).multiplyScalar(1 / h);
    return r;
  }
  function setCam(pos, at, fov, { roll = 0, fstop = 8, focus = null, near = 0.5 } = {}) {
    camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(at); if (roll) camera.rotateZ(roll);
    camera.fov = fov; camera.near = near; camera.far = 40000;
    camera.userData.lens = { fstop, focus: focus ?? pos.distanceTo(at), dofScale: 1 };
    camera.updateProjectionMatrix();
  }
  function shotUpdate(t) {
    t = clamp(t, 0, END);
    const { roll, thr, gear } = fighterPose(t);
    fighter.group.position.copy(F);
    const hv = Math.hypot(Fv.x, Fv.z);
    fighter.group.rotation.set(roll, Math.atan2(-Fv.z, Fv.x), Math.atan2(Fv.y, hv), 'YZX');
    stage.params.throttle = thr; stage.params.gear = gear;
    if (t < CUT1) {
      // A: crane on the port quarter; the deck simply stops, and the ship beyond is ribs
      const k = t / CUT1, e = sstep(0, 1, k);
      cp.set(lerp(-292, -196, e), lerp(58, 30, e), lerp(-96, -64, e));
      ca.set(lerp(-150, F.x + 26, sstep(0.0, 0.75, k)), lerp(-6, F.y - 4, sstep(0.2, 0.9, k)), 4);
      setCam(cp, ca, lerp(38, 33, e), { roll: -0.05, fstop: 8, focus: cp.distanceTo(F) });
      shBox = [-110, 0, 0, 190]; foc.set(-90, -8, 0);
    } else if (t < CUT2) {
      // B: chase down the nave, ribs and shafts streaming past
      const s = t - CUT1;
      cp.set(F.x - 27 + 1.2 * s, -19.5 + 0.6 * Math.sin(s * 0.8) + 0.08 * wob(s, 5.3), F.z * 0.35 - 3.5 + 0.1 * wob(s, 4.1, 1));
      ca.set(F.x + 30, F.y - 0.5, F.z * 0.6);
      setCam(cp, ca, 47, { roll: 0.05 * Math.sin(s * 0.9 + 0.3), fstop: 4, focus: cp.distanceTo(F) });
      shBox = [F.x + 45, -20, 0, 120]; foc.copy(F); foc.x += 25;
    } else if (t < CUT3) {
      // C: locked off on the starboard side deck beside a welder; whip pan as the fighter goes by
      const s = t - CUT2;
      cp.set(148, -13.7 + 0.02 * wob(s, 9), 27.6);
      const lead = F.x + 4 - 6 * sstep(1.0, 1.7, s);
      ca.set(lead, F.y + 0.5, F.z);
      setCam(cp, ca, lerp(32, 38, sstep(0.9, 1.7, s)), { roll: 0.02 * wob(s, 7, 1), fstop: 2.8, focus: cp.distanceTo(F) });
      shBox = [150, -15, 0, 115]; foc.set(146, -15, 20);
    } else {
      // D: the fighter bursts out of the bow past the lens; the camera keeps going, back and up, until the whole yard is in frame
      const s = t - CUT3, e = sstep(0.5, 4.4, s), d = 1180 * Math.pow(e, 1.35);
      cp.set(432 + 0.72 * d, 4 + 0.225 * d, -92 - 0.66 * d);
      const k = sstep(1.0, 2.4, s);
      ca.set(lerp(F.x, 20, k), lerp(F.y, -12, k), lerp(F.z, 0, k));
      setCam(cp, ca, lerp(40, 34, e), { roll: 0.24 * sstep(1.2, 4.2, s), fstop: lerp(5.6, 16, e), focus: lerp(cp.distanceTo(F), cp.length(), k), near: lerp(0.5, 20, e) });
      const sz = lerp(210, 620, sstep(0.9, 2.6, s)); shBox = [lerp(320, 0, sstep(0.9, 2.6, s)), -10, 0, sz]; foc.set(330, -15, 0);
    }
  }

  const _c = new THREE.Color();
  // Arrested approach to the finished stern. The main wheels touch at
  // t=3.45. Stop on the centreline, spool up and leave via the open bow.
  const fill=new THREE.PointLight(0xffc692,0,65,2);
  scene.add(fill);
  const contact=new THREE.Group();
  scene.add(contact);
  const smudge=glowTexture();
  for (const [x,z,r] of [[-2.3,-2.55,2],[-2.3,2.55,2],[5.35,0,1.55],[0,0,15]]){
    const patch=new THREE.Mesh(new THREE.PlaneGeometry(r*1.6,r),
      new THREE.MeshBasicMaterial({map:smudge,color:0x000000,transparent:true,depthWrite:false,opacity:r>3?0.76:1}));
    patch.rotation.x=-Math.PI/2; patch.position.set(x,0.055,z);patch.renderOrder=4;contact.add(patch);
  }
  function landing(t){
    const u=clamp(t/5.5), depart=Math.max(0,t-6.1);
    const x=-277-218*(1-u)**2+15*depart*depart;
    const descent=1-sstep(-495,-307,x), lift=sstep(0.9,2.85,depart);
    const y=2.44+descent*31+lift*13;
    const lateral=(stage.params.slide||0)*(1-sstep(2.1,3.8,t));
    F.set(x,y,lateral);
    fill.position.set(x+7,y+9,lateral+11);fill.intensity=390+160*sstep(2.2,3.8,t);
    contact.position.set(x,0,lateral);contact.visible=y<6;
    contact.children.forEach((m,i)=>m.material.opacity=(i===3?0.75:1)*(1-sstep(2.45,i===3?6:3,y)));
    const angle=0.075*descent+0.13*lift*(1-lift)*4;
    fighter.group.position.copy(F);
    fighter.group.rotation.set(-0.018*lateral,0,angle,'YZX');
    stage.params.gear=sstep(0,1.9,t)*(1-sstep(1.3,2.7,depart));
    stage.params.throttle=0.08+0.36*descent+0.92*sstep(5.65,6.65,t);
    const turn=sstep(0.1,6.6,t), yaw=0.89+2.06*turn+(stage.params.orbit||0);
    const distance=(32-10*sstep(0,3.5,t)+9*sstep(5,9,t))*(W/H<1?1.64:1);
    cp.set(x+Math.cos(yaw)*distance,y+1.9+7*(1-turn)+3*lift,lateral+Math.sin(yaw)*distance);
    ca.copy(F).addScaledVector(V(1,0,0),1.3+4*lift);
    setCam(cp,ca,35+5*sstep(5,9,t),{roll:-0.085*descent,fstop:5.6,focus:cp.distanceTo(F)});
    foc.copy(F); shBox=[x,0,0,49];
  }
  const stage = {
    scene, camera, views, fighter, carrier,
    look: { exposure: 1.0, bloom: 0.1, grain: 0.007, ca: 0.003, vignette: 0.5, contrast: 1.07, sat: 1.1, lift: [0.004, 0.0, 0.012], gain: [1.0, 1.0, 1.02] },
    params: { throttle: 0.6, gear: 0 }, tOff: 0,
    setParams(p) { Object.assign(stage.params, p); },
    setView(name) {
      stage.viewName = name; if(name==='landing'){stage.shot=false;stage.tOff=0;return;}
      const m = typeof name === 'string' && /^s(\d+)(?:_(\d+))?$/.exec(name);
      stage.shot = name === 'shot' || !!m; stage.tOff = m ? parseFloat(m[1] + '.' + (m[2] || '0')) : 0;
      if (stage.shot) return;
      const v = typeof name === 'string' ? views[name] : name;
      if (!v) throw new Error('no view ' + name);
      stage.params.throttle = 0.6; stage.params.gear = 0;
      camera.position.set(...v.pos); camera.up.set(0, 1, 0);
      if (name === 'top') camera.up.set(1, 0, 0);
      camera.lookAt(...v.at); if (v.roll) camera.rotateZ(v.roll); camera.fov = v.fov; camera.near = v.near || 0.5; camera.far = 40000;
      camera.userData.lens = { fstop: v.fstop ?? 8, focus: v.focus ?? camera.position.distanceTo(tmp.set(...v.at)), dofScale: v.dofScale ?? 1 };
      camera.updateProjectionMatrix();
      shBox = v.sh; foc.set(...v.at);
      fighter.group.position.set(...(v.f || [0, 30, 0])); fighter.group.rotation.set(0, 0, 0);
    },
    update(t0) {
      const t = t0 + stage.tOff;
      if(stage.viewName!=='landing'){contact.visible=false;fill.intensity=0;}
      if(stage.viewName==='landing') landing(stage.params.clock ?? t); else if(stage.shot) shotUpdate(t);
      fighter.throttle = stage.params.throttle; fighter.gear = stage.params.gear; fighter.update(t);
      engLight.intensity = 220 * stage.params.throttle; engGlow.scale.setScalar(2 + 5 * stage.params.throttle);
      arcs.material.uniforms.uT.value = t; sparks.material.uniforms.uT.value = t; shafts.material.uniforms.uT.value = t;
      // strobes
      beacons.forEach((b, i) => { const on = b.period ? (((t / b.period + b.phase) % 1) < 0.09 ? 1 : 0.02) : 0.8; bMesh.setColorAt(i, _c.setRGB(b.color[0] * on, b.color[1] * on, b.color[2] * on)); bSprites[i].scale.setScalar(b.size * (b.period ? 13 * on + 0.01 : 6)); });
      if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
      // drones drift on straight lines with a slow bob
      for (const d of drones) { d.g.position.set(d.p[0] + d.v[0] * t, d.p[1] + d.v[1] * t + 0.5 * Math.sin(t * 0.7 + d.ph), d.p[2] + d.v[2] * t); d.g.rotation.set(0.05 * Math.sin(t * 0.5 + d.ph), d.yaw + 0.1 * Math.sin(t * 0.3 + d.ph), 0.04 * Math.sin(t * 0.8 + d.ph), 'YXZ'); }
      // work lamps: the six nearest to the point of interest, faded by distance so none pops
      const L = yard.lamps.map(p => [Math.hypot(p[0] - foc.x, p[1] - foc.y, p[2] - foc.z), p]).sort((a, b) => a[0] - b[0]);
      lampL.forEach((l, i) => { const e = L[i]; if (!e) { l.intensity = 0; return; } l.position.set(...e[1]); l.intensity = 900 * (1 - sstep(45, 85, e[0])); });
      // live arcs
      const near = nearestWelds(foc, arcL.length);
      arcL.forEach((l, i) => { const w = near[i]; if (!w) { l.intensity = 0; return; } l.position.set(w.p[0] + w.n[0] * 0.6, w.p[1] + w.n[1] * 0.6, w.p[2] + w.n[2] * 0.6); l.intensity = 2600 * weldOn(w, t) * weldFlicker(w, t); });
    },
    jitter(i, n, u) {
      const size = shBox[3], dist = Math.max(500, size * 2.2);
      setBox(sun, size, dist); setBox(amb, size, dist);
      tgt.set(shBox[0], shBox[1], shBox[2]);
      // star: sample a ~1.4 deg disc for a soft penumbra
      const a = u[5] * Math.PI * 2, r = Math.sqrt(u[6]) * 0.012;
      tmp.copy(sunDir).addScaledVector(sT1, Math.cos(a) * r).addScaledVector(sT2, Math.sin(a) * r).normalize();
      sun.color.setRGB(...SUN_E); aimLight(sun, tmp, tgt);
      // nebula: one uniform direction per sample, coloured by the sky there, shadowed
      const z = 1 - 2 * u[7], sr = Math.sqrt(Math.max(0, 1 - z * z)), ph = 2 * Math.PI * ((u[5] * 7.13 + u[6] * 3.7) % 1);
      tmp.set(sr * Math.cos(ph), z, sr * Math.sin(ph));
      o[0] = o[1] = o[2] = 0; nebulaRadiance(tmp, o, NEB_GAIN);
      const k = 4 * Math.PI * AMB_GAIN; amb.color.setRGB(o[0] * k, o[1] * k, o[2] * k);
      aimLight(amb, tmp, tgt);
      shafts.material.uniforms.uOff.value = ((i + 0.5) / n + u[7]) % 1;
    },
  };
  stage.setView('wide');
  return stage;
}
