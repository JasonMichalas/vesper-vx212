// The ice rings: the fighter skims through the rings of a banded gas giant. Stage time t = 0..16 s.
//   A  0.0 -  5.0  wide: the ring sheet running out to the giant, ring shadows on its cloud tops, fighter skimming away
//   B  5.0 - 10.8  chase: the fighter banks left through the gap between a tumbling berg and a second berg, turning sunward
//   C 10.8 - 16.0  long-lens profile with the giant behind; the fighter rolls away toward the planet at the end
import * as THREE from 'three';
import { buildFighter } from '../fighter/index.js';
import { bakeEnv, shadowLight, aimLight, makeBox, boxRadiance } from '../core/env.js';
import { rng, clamp, sstep, lerp } from '../core/util.js';
import { buildRock, iceMaterial, instancedRocks } from '../env/asteroids/rocks.js';
import { makeGiant } from '../env/asteroids/giant.js';
import { makeAtmos } from '../env/asteroids/dust.js';
import { makeFlare } from '../env/asteroids/flare.js';
import { makeGlitter } from '../env/asteroids/glitter.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TA = 5.0, TB = 10.8, TC = 16, TY = 8.85;

export async function create({ renderer, W, H, q }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const camera = new THREE.PerspectiveCamera(30, W / H, 1, 60000);

  // the ring plane is y = 0; the giant sits toward -z; the sun is 62 degrees to its left, 9 degrees below the plane
  const sunDir = V3(-0.928, 0.156, 0.338).normalize(), pSun = V3(-0.92, -0.21, 0.335).normalize();
  const PR = 3.0e5, pC = V3(0, 0, -2.2 * PR);
  const SUN = [7.0, 6.3, 5.2];

  // ---- sky + probe ----
  const sky = makeGiant({ sunDir, sunCol: SUN, pC, pR: PR, pSun });
  scene.add(sky.mesh);
  const sunBox = makeBox({ dir: sunDir.toArray(), w: 0.045, h: 0.045, L: SUN.map(v => v / (4 * 0.045 * 0.045)), soft: 0.3 });
  const radiance = (d, o) => { sky.ambient(d, o); boxRadiance(sunBox, d, o); };
  scene.environment = bakeEnv(renderer, radiance).env;

  const sun = shadowLight(420, q.get('lite') ? 2048 : 4096, 1500); sun.color.setRGB(...SUN); scene.add(sun, sun.target);
  const skyL = shadowLight(420, q.get('lite') ? 1024 : 2048, 1500); scene.add(skyL, skyL.target);

  // ---- fighter ----
  const fighter = await buildFighter(renderer, { texRes: +(q.get('tex') || 4096) });
  scene.add(fighter.group);

  // ---- paths ----
  const bCurve = new THREE.CatmullRomCurve3([V3(-40, 28, -460), V3(-60, 30, -620), V3(-110, 34, -770), V3(-210, 38, -890), V3(-345, 37, -1000), V3(-500, 34, -1035), V3(-650, 32, -1005), V3(-790, 32, -930)], false, 'centripetal');
  bCurve.arcLengthDivisions = 800; bCurve.getLengths();
  const hC = V3(-0.94, 0, -0.34).normalize(), lC = V3(hC.z, 0, -hC.x), C0 = V3(-900, 33, -1150);
  const fpos = (t, o) => {
    if (t < TA) {
      const s = t / TA;
      o.set(lerp(-10, -40, s) + 9 * Math.sin(s * 3.1416) * Math.sin(t * 1.1 + 0.4), lerp(31, 28, s) + 2.5 * Math.sin(s * 3.1416) * Math.sin(t * 1.3), lerp(390, -460, s));
    } else if (t < TB) {
      bCurve.getPointAt(clamp((t - TA) / (TB - TA) * 0.86, 0, 1), o);
    } else {
      const tau = t - TB, pe = Math.max(0, tau - 3.5);
      o.copy(C0).addScaledVector(hC, 165 * tau).addScaledVector(lC, 7 * Math.sin(tau * 0.8 + 0.3) - 30 * pe * pe);
      o.y += 2.5 * Math.sin(tau * 1.1) + 6 * pe * pe;
    }
    return o;
  };
  const fa = V3(), fb = V3(), fc = V3(), ff = V3(), fr = V3(), fu = V3(), fm = new THREE.Matrix4(), upRef = V3(0, 1, 0);
  const placeFighter = (t) => {
    const e = 0.05;
    const beat = t < TA ? 0 : t < TB ? 1 : 2, lo = [0, 0, TB][beat], hi = [TB, TB, TC][beat] - 1e-4;
    fpos(Math.max(lo, t - e), fa); fpos(Math.min(hi, t + e), fb); fpos(t, fc);
    ff.copy(fb).sub(fa).normalize();
    const e2b = 0.25; fpos(clamp(t - e2b, lo, hi), fa); fpos(clamp(t + e2b, lo, hi), fb);
    const acc = fa.add(fb).addScaledVector(fc, -2).multiplyScalar(1 / (e2b * e2b));
    fr.copy(ff).cross(upRef).normalize(); fu.copy(fr).cross(ff).normalize();
    let bank = Math.atan2(acc.dot(fr), 9.8 * 2.6);
    if (beat === 2) bank += 0.16 + 0.05 * Math.sin(t * 1.7);       // show a little of the top to the camera
    bank = clamp(bank, -1.3, 1.3);
    const ub = fu.clone().multiplyScalar(Math.cos(bank)).addScaledVector(fr, Math.sin(bank));
    const rb = ff.clone().cross(ub).normalize();
    fm.makeBasis(ff, ub, rb);
    fighter.group.quaternion.setFromRotationMatrix(fm);
    fighter.group.position.copy(fc);
  };
  const cp = V3(), ct = V3(), cu = V3(), cl = V3();
  const shotCam = (t, cam) => {
    let fov, fstop, focus;
    if (t < TA) {
      const k = sstep(0, TA, t);
      cp.set(lerp(34, 22, k), lerp(60, 50, k), 300 - 62 * t);
      ct.copy(cp).add(V3(-0.275, lerp(-0.19, -0.13, k), -0.96).multiplyScalar(1000)); cu.set(0.025, 1, 0);
      fov = lerp(38, 35, k); fstop = 5.6; focus = cp.distanceTo(fpos(t, fa));
    } else if (t < TB) {
      const tau = t - TA, k = tau / (TB - TA);
      fpos(t - 0.27, cp); fpos(t - 0.37, fa); fpos(t + 0.2, ct);
      cl.copy(cp).sub(fa).normalize(); cl.set(cl.z, 0, -cl.x);          // left of travel
      cp.y += 5.5 - 1.5 * k; cp.addScaledVector(cl, -7 + 3 * k);
      cp.x += 0.3 * Math.sin(tau * 2.1); cp.y += 0.25 * Math.sin(tau * 2.9 + 1);
      ct.y += 2.5; ct.addScaledVector(cl, 5);
      cu.set(0, 1, 0).addScaledVector(cl, 0.16 * sstep(0.15, 0.5, k) * (1 - sstep(0.85, 1, k)));
      fov = 36; fstop = 4; focus = cp.distanceTo(fpos(t, fa));
    } else {
      const tau = t - TB, k = tau / (TC - TB), tl = Math.min(tau, 3.5) + 0.35 * Math.max(0, tau - 3.5);
      fpos(t, ct);
      cp.copy(C0).addScaledVector(hC, 165 * tl - 6 + 3 * k).addScaledVector(lC, 62 - 14 * k);
      cp.y += 6 - 2 * k + 0.3 * Math.sin(tau * 2.3); cp.addScaledVector(hC, 0.4 * Math.sin(tau * 1.7));
      ct.addScaledVector(hC, -1 - 3 * k * k); ct.y += 1.5;
      cu.set(0, 1, 0).addScaledVector(hC, -0.035);
      focus = cp.distanceTo(fpos(t, fa)); fov = clamp(2 * Math.atan(18 / focus) * 57.3, 12, 32); fstop = 4;
    }
    cam.position.copy(cp); cam.up.copy(cu).normalize(); cam.lookAt(ct); cam.fov = fov;
    cam.userData.lens = { fstop, focus, dofScale: 1 };
    cam.updateProjectionMatrix();
  };

  // ---- hero bergs ----
  // Each icosphere subdivision quadruples triangle count, repeated across
  // thousands of instances. Keep the hero silhouettes at higher detail.
  if (q.has("fly") && q.get("lite")) skyL.castShadow=false;
  const budget = q.has('fly') && q.get('lite') ? 1 : 0;
  const heroes = [];
  const mkIce = (seed) => iceMaterial(renderer, { inst: [seed * 37.1 % 300, seed * 11.3 % 300, seed * 5.7 % 300, 1], sunDir, sunCol: SUN });
  const addHero = (o) => {
    const rock = buildRock({ craters: 3, planes: 12, cleaves: 7, strata: 11, strataAmp: 0.03, lumps: 0.3, craterMax: 0.3, ...o, level: Math.max(5,o.level-budget) });
    const mesh = new THREE.Mesh(rock.geometry, mkIce(o.seed));
    mesh.position.set(...o.pos); if (o.rot) mesh.rotation.set(...o.rot);
    mesh.castShadow = mesh.receiveShadow = true; mesh.updateMatrixWorld();
    scene.add(mesh);
    const h = { ...o, mesh, rock, c: V3(...o.pos), rs: o.radius * Math.min(...(o.scale || [1, 1, 1])) };
    heroes.push(h); return h;
  };
  // the gap: Y is where the fighter threads it
  const Yp = fpos(TY, V3()), Yh = fpos(TY + 0.05, V3()).sub(fpos(TY - 0.05, V3())).normalize(), Yl = V3(Yh.z, 0, -Yh.x);
  const tumC = (t, o) => o.copy(Yp).addScaledVector(Yl, 232 + 35 * (t - TY)).setY(-38 + 3 * (t - TY));
  const tumAxis = V3(0.35, 0.5, 0.79).normalize();
  const tum = addHero({ seed: 11, level: 7, radius: 150, scale: [1.25, 0.8, 0.95], pos: tumC(TY, V3()).toArray(), planes: 14, cleaves: 9 });
  const s1c = Yp.clone().addScaledVector(Yl, -178).addScaledVector(Yh, 25).setY(4);
  addHero({ seed: 23, level: 7, radius: 100, scale: [0.95, 1.2, 0.9], pos: s1c.toArray(), rot: [0.3, 0.8, 0.2] });
  addHero({ seed: 31, level: 6, radius: 160, scale: [0.9, 1.1, 1.2], pos: [330, -20, -900], rot: [1, 0.2, 0.5] });
  addHero({ seed: 47, level: 6, radius: 130, scale: [1.3, 0.8, 1], pos: [-900, 10, -500], rot: [0.2, 2, 0.4] });
  addHero({ seed: 59, level: 6, radius: 220, scale: [1, 0.9, 1.2], pos: [250, 30, -1900], rot: [0.7, 1, 0.1] });
  addHero({ seed: 67, level: 6, radius: 180, scale: [1.2, 0.8, 1], pos: [-1500, -10, -1720], rot: [2, 1, 0.3] });
  addHero({ seed: 71, level: 6, radius: 140, scale: [1, 1.1, 0.9], pos: [-1020, 0, -1830], rot: [0.5, 0.3, 1.3] });
  addHero({ seed: 83, level: 5, radius: 260, scale: [1.1, 0.8, 1], pos: [-520, -30, -2500], rot: [1.5, 0.3, 0.3] });

  // ---- instanced ice ----
  const R = rng(20262);
  const variants = (level, n, seed, o = {}) => Array.from({ length: n }, (_, i) => buildRock({ seed: seed + i * 13, level: Math.max(0,level-budget), radius: 1, scale: [1 + 0.7 * R(), 0.55 + 0.35 * R(), 0.7 + 0.4 * R()], craters: level > 3 ? 2 : 0, planes: 9 + Math.floor(R() * 6), cleaves: 4, strata: 7, lumps: 0.28, cells: 0.12, ...o }).geometry);
  const vMid = variants(4, 3, 301), vSm = variants(3, 4, 401), vPb = variants(2, 4, 501, { cleaves: 2, fine: 0 }), vTy = variants(1, 3, 601, { cleaves: 1, fine: 0, planes: 6 });
  const instMat = iceMaterial(renderer, { sunDir, sunCol: SUN });
  const corridor = [], sight = [];
  for (let t = 0; t <= TC; t += 0.05) {
    const tt = Math.min(t, TC - 1e-3), fp = fpos(tt, V3()).clone();
    corridor.push({ p: fp, r: 11 }); shotCam(tt, camera); corridor.push({ p: camera.position.clone(), r: t < TA ? 26 : 5 });
    sight.push({ a: camera.position.clone(), b: fp });
    if (t >= TA - 0.5 && t <= TB + 1) corridor.push({ p: tumC(t, V3()).clone(), r: 150 * 1.3 });
  }
  const _ab = V3(), _ap = V3();
  const segClear = (p, a, b, rad) => { _ab.copy(b).sub(a); const tt = clamp(_ap.copy(p).sub(a).dot(_ab) / _ab.lengthSq()); return _ap.copy(a).addScaledVector(_ab, tt).distanceToSquared(p) < rad * rad; };
  const blocked = (p, s) => {
    for (const h of heroes) if (p.distanceTo(h.c) < h.radius * 1.3 + s) return true;
    for (const c of corridor) if (p.distanceToSquared(c.p) < (c.r + s * 1.3) ** 2) return true;
    if (s > 0.5) for (const g of sight) if (segClear(p, g.a, g.b, 4 + s * 1.5)) return true;
    return false;
  };
  const mk = v => v.map(() => []);
  const sets = { mid: mk(vMid), sm: mk(vSm), smf: mk(vSm), pb: mk(vPb), pbf: mk(vPb), ty: mk(vTy) };
  const pick = a => a[Math.floor(R() * a.length)];
  const push = (p, s, near) => {
    if (blocked(p, s)) return;
    const arr = s > 14 ? sets.mid : s > 1.5 ? (near ? sets.sm : sets.smf) : s > 0.45 ? (near ? sets.pb : sets.pbf) : sets.ty;
    pick(arr).push({ p: p.toArray(), s });
  };
  const gy = (sig) => (R() + R() + R() + R() - 2) * 1.73 * sig;
  // the sheet: boulders out to several kilometres, denser in lanes
  for (let i = 0; i < 9000; i++) {
    const rad = 3600 * Math.sqrt(R()), a = R() * 6.283;
    const p = V3(-450 + Math.cos(a) * rad, 0, -700 + Math.sin(a) * rad);
    const lane = 0.5 + 0.5 * Math.sin(p.x * 0.004 + p.z * 0.0017 + 1.3);
    if (R() > 0.3 + 0.7 * lane) continue;
    const s = 1.6 + 48 * Math.pow(R(), 6);
    p.y = gy(10 + s * 0.3);
    push(p, s, false);
  }
  // shards, boulders and crumbs along the flight and camera corridors
  for (let i = 0; i < 15000; i++) {
    const c = corridor[Math.floor(R() * corridor.length)];
    if (c.r > 100) continue;
    const a = R() * 6.283, rad = 6 + 420 * Math.pow(R(), 1.9);
    const s = 0.08 + 9 * Math.pow(R(), 6);
    push(V3(c.p.x + Math.cos(a) * rad, gy(8), c.p.z + Math.sin(a) * rad), s, rad < 180);
  }
  // debris shed around the big bergs
  for (const h of heroes) {
    if (h === tum) continue;
    const n = Math.round(60 + h.radius * 0.5);
    for (let i = 0; i < n; i++) {
      const z = 1 - 2 * R(), a = R() * 6.283, s = Math.sqrt(1 - z * z), rad = h.radius * (1.25 + 1.6 * R() * R());
      push(V3(h.c.x + s * Math.cos(a) * rad, h.c.y + z * rad * 0.5, h.c.z + s * Math.sin(a) * rad), 0.4 + 12 * Math.pow(R(), 5), true);
    }
  }
  let nInst = 0;
  const belt = [];
  const addSet = (geos, lists, cast) => geos.forEach((g,i) => {
    // Partition the belt so Three.js can cull whole groups behind the pilot.
    const groups = new Map();
    for (const item of lists[i]) {
      const key = budget ? Math.floor(item.p[0]/800)*100+Math.floor(item.p[2]/800) : 0;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(item);
    }
    for (const items of groups.values()) {
      const mesh=instancedRocks(g,instMat,items,R,{cast});
      mesh.frustumCulled=!!budget;
      scene.add(mesh); belt.push(mesh); nInst+=items.length;
    }
  });
  addSet(vMid, sets.mid, true); addSet(vSm, sets.sm, true); addSet(vSm, sets.smf, false); addSet(vPb, sets.pb, true); addSet(vPb, sets.pbf, false); addSet(vTy, sets.ty, false);
  // a ring of fragments that travels and turns with the tumbling berg
  const tumGroup = new THREE.Group(); scene.add(tumGroup);
  {
    const lists = mk(vPb), lists2 = mk(vSm);
    for (let i = 0; i < 420; i++) {
      const z = 1 - 2 * R(), a = R() * 6.283, s = Math.sqrt(1 - z * z), rad = 150 * (1.12 + 0.9 * R() * R());
      const sz = 0.3 + 7 * Math.pow(R(), 4);
      pick(sz > 1.5 ? lists2 : lists).push({ p: [s * Math.cos(a) * rad * 1.2, z * rad * 0.75, s * Math.sin(a) * rad], s: sz });
    }
    vPb.forEach((g, i) => { if (lists[i].length) tumGroup.add(instancedRocks(g, instMat, lists[i], R, { cast: true })); });
    vSm.forEach((g, i) => { if (lists2[i].length) tumGroup.add(instancedRocks(g, instMat, lists2[i], R, { cast: true })); });
  }

  // ---- ring dust, glitter, flare ----
  const sph = heroes.map(h => [h.c.x, h.c.y, h.c.z, h.rs * 0.84]);
  const atmos = makeAtmos({
    renderer, scene, W, H, sunDir, sunCol: SUN, spheres: sph,
    streams: [
      { c: [0, 0, 0], axis: [0.94, 0, 0.34], normal: [0, 1, 0], thick: 16, width: 60000, dens: 7e-4, amp: 5, wave: 420, phase: 0.3 },
      { c: [-300, 4, -700], axis: [0.9, 0, 0.44], normal: [0.03, 1, 0.02], thick: 9, width: 420, dens: 3e-4, amp: 8, wave: 300, phase: 1.7 },
      { c: [-1100, -3, -1300], axis: [0.96, 0, 0.28], normal: [-0.02, 1, 0.03], thick: 10, width: 380, dens: 3e-4, amp: 7, wave: 260, phase: 4.0 },
    ],
    belt: V3(0, 1, 0),
    lamp: { pos: V3(0, -1e6, 0), half: 0.02, r0: 1, range: 1, I: 0, col: [0, 0, 0] },
  });
  atmos.U.haze.value = 6e-6; atmos.U.sunCol.value.multiplyScalar(0.55); atmos.U.belt.value.w = 60; atmos.U.ambCol.value.set(0.012, 0.02, 0.036);
  const glitter = makeGlitter({ atmos }); glitter.mat.uniforms.gain.value = 0.25; scene.add(glitter.points);
  const flare = makeFlare({ scene, depthTex: atmos.depthTex, W, H });
  flare.U.srcPos.value[0].set(sunDir.x, sunDir.y, sunDir.z, 0);
  flare.U.srcPos.value[1].set(0, -1e6, 0, 1);
  flare.U.srcI.value.set(0.8, 0);
  atmos.hooks.push(cam => { flare.U.nearFar.value.set(cam.near, cam.far); cam.getWorldDirection(tmp); flare.U.srcI.value.x = 0.8 * sstep(0.55, 0.8, tmp.dot(sunDir)); });
  atmos.refresh();
  if (q.get('nohaze')) atmos.hazeMesh.visible = false; if (q.get('nomotes')) atmos.motes.visible = false; if (q.get('noglit')) glitter.points.visible = false; if (q.get('noflare')) flare.mesh.visible = false; if (q.get('nosky')) sky.mesh.visible = false;

  const sH = V3(sunDir.x, 0, sunDir.z).normalize();
  const views = {
    wide: { t: 2.4 }, gap: { t: 8.6 }, turn: { t: 10.2 }, profile: { t: 12.8 }, away: { t: 15.4 },
    berg: { pos: [s1c.x - sH.x * 290 + 60, 46, s1c.z - sH.z * 290 + 40], at: [s1c.x, 10, s1c.z], fov: 34, fstop: 8, sh: [s1c.x, 0, s1c.z, 220], t: 6 },
    ice: { pos: [-14, 13, -92], at: [-52, 2, -150], fov: 30, fstop: 5.6, sh: [-40, 0, -130, 120], t: 9 },
    planet: { pos: [200, 2600, 900], at: [-900, 0, -9000], fov: 44, fstop: 11, sh: [0, 0, -500, 900], t: 6 },
    sunward: { pos: [-560, 44, -1010], at: [-560 - 928, 44 - 20, -1010 + 338], fov: 40, fstop: 5.6, sh: [-700, 0, -960, 300], t: 9.6 },
    shot: {},
  };
  const tmp = V3(), o3 = [0, 0, 0], shC = V3(), tq = new THREE.Quaternion();
  const setShadow = (x, y, z, size) => {
    shC.set(x, y, z);
    for (const l of [sun, skyL]) { const sc = l.shadow.camera; sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.updateProjectionMatrix(); }
    sun.shadow.normalBias = size * 0.0014; skyL.shadow.normalBias = size * 0.0028;
  };
  const setCam = v => {
    camera.position.set(...v.pos); camera.up.set(0, 1, 0); camera.lookAt(...v.at); camera.fov = v.fov;
    camera.userData.lens = { fstop: v.fstop ?? 8, focus: v.focus ?? camera.position.distanceTo(tmp.set(...v.at)), dofScale: v.dofScale ?? 1 };
    camera.updateProjectionMatrix();
    if (v.sh) setShadow(...v.sh);
  };
  const stage = {
    scene, camera, views, fighter, atmos, flare, sky, heroes, belt, tumGroup, external: false, focus: V3(0, 30, -700), ice: { geos: vMid, mat: instMat },
    look: { exposure: 1.0, bloom: 0.08, grain: 0.02, ca: 0.012, vignette: 0.45, contrast: 1.06, sat: 1.08, lift: [0, 0, 0], gain: [1, 1, 1] },
    params: {},
    setParams(p) { Object.assign(stage.params, p); },
    setView(name) {
      const v = views[name]; if (!v) throw new Error('no view ' + name);
      stage.view = name; stage.vt = v.t;
      if (v.pos) setCam(v);
    },
    update(t0) {
      if (stage.external) {                      // game mode: the player owns the camera and the fighter; the world just lives
        const f = stage.focus; setShadow(f.x, 0, f.z, 320);
        tumC(TY, tum.mesh.position); tq.setFromAxisAngle(tumAxis, 0.6 + 0.05 * t0); tum.mesh.quaternion.copy(tq);
        tumGroup.position.copy(tum.mesh.position); tumGroup.quaternion.copy(tq);
        atmos.U.sph.value[0].set(tum.mesh.position.x, tum.mesh.position.y, tum.mesh.position.z, tum.rs * 0.84);
        atmos.U.uT.value = t0; return;
      }
      const v = views[stage.view];
      // views with a time and no position are stills taken from the shot at that time (plus the capture's --t as an offset)
      const anim = !v.pos;
      const t = clamp((stage.view === 'shot' ? 0 : (v.t ?? 0)) + t0, 0, TC - 1e-3);
      if (anim) {
        shotCam(Math.min(t + 0.02, TC - 1e-3), camera); camera.getWorldDirection(tmp); const d0 = tmp.clone();
        shotCam(t, camera); camera.getWorldDirection(tmp);
        const cut = (t < TA && t + 0.02 >= TA) || (t < TB && t + 0.02 >= TB);
        sky.U.starSoft.value = Math.min(1 + (cut ? 0 : d0.angleTo(tmp) / 0.02) * 2.5, 2.2);
        fpos(t, tmp);
        if (t < TA) setShadow(tmp.x, 0, tmp.z - 120, 420); else setShadow(tmp.x, 0, tmp.z, 300);
      }
      placeFighter(t);
      fighter.throttle = t < TA ? 0.8 : t < TB ? 0.95 : (t > TB + 3.4 ? 1 : 0.8); fighter.gear = 0; fighter.update(t);
      // the tumbling berg
      tumC(t, tum.mesh.position); tq.setFromAxisAngle(tumAxis, 0.6 + 0.2 * t); tum.mesh.quaternion.copy(tq);
      tumGroup.position.copy(tum.mesh.position); tumGroup.quaternion.copy(tq);
      atmos.U.sph.value[0].set(tum.mesh.position.x, tum.mesh.position.y, tum.mesh.position.z, tum.rs * 0.84);
      atmos.U.uT.value = t;
    },
    jitter(i, n, u) {
      const a = u[5] * 6.283, r = Math.sqrt(u[6]) * 0.008;
      tmp.copy(sunDir); tmp.x += Math.cos(a) * r; tmp.y += Math.sin(a) * r; tmp.normalize();
      aimLight(sun, tmp, shC);
      const z = 1 - 2 * u[7], rr = Math.sqrt(Math.max(0, 1 - z * z)), ph = 6.283 * ((u[5] * 7.13 + u[4]) % 1);
      tmp.set(rr * Math.cos(ph), z, rr * Math.sin(ph));
      o3[0] = o3[1] = o3[2] = 0; sky.ambient(tmp, o3);
      skyL.color.setRGB(o3[0] * 4 * Math.PI, o3[1] * 4 * Math.PI, o3[2] * 4 * Math.PI);
      aimLight(skyL, tmp, shC);
      atmos.U.jit.value = u[4];
    },
  };
  console.log('ice rings: instances', nInst);
  stage.setView('shot');
  return stage;
}
