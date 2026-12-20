// The gate: an ancient machine in deep space. Concentric rings of ornate dark
// bronze and iridescent metal counter-rotate round a caged core; they align, arcs
// jump between them, the core ignites and opens into a tunnel of light, and the
// fighter dives through into a transit of flowing cyan, magenta and white.
import * as THREE from 'three';
import { buildFighter } from '../fighter/index.js';
import { bakeEnv, shadowLight, aimLight } from '../core/env.js';
import { clamp, sstep, TAU } from '../core/util.js';
import { panelA, panelB, limb, moulding, band } from '../env/ring/tiles.js';
import { gilded, plain, U } from '../env/ring/materials.js';
import { buildMech } from '../env/ring/mech.js';
import { buildCore } from '../env/ring/volume.js';
import { buildSky } from '../env/ring/sky.js';
import { buildArcs, buildTunnel } from '../env/ring/energy.js';

const T_DIVE = 9.6, T_TRANSIT = 12.3;

export async function create({ renderer, W, H, q }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.5, 9000);
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const KEY = v(-0.55, 0.5, -0.67).normalize(), KEYB = v(0.7, -0.3, -0.65).normalize(); // direction toward the distant sun

  // ---------- analytic environments ----------
  const neb = (d, o, K = KEY) => {
    const a = Math.atan2(d.y, d.x), b1 = 0.5 + 0.5 * Math.sin(a * 2 + d.z * 3 + 1), b2 = 0.5 + 0.5 * Math.sin(a * 3 - d.z * 4 + 4);
    o[0] += 0.012 + 0.04 * b2 * b2 * b2; o[1] += 0.02 + 0.05 * b1 * b1; o[2] += 0.05 + 0.22 * b1 * b1 + 0.08 * b2 * b2 * b2;
    const k = d.dot(K); if (k > 0) { const s = Math.pow(k, 60) * 26 + Math.pow(k, 6) * 0.6; o[0] += s; o[1] += s * 0.9; o[2] += s * 0.76; }
    // long cool strip and a magenta kicker so curved bronze always has a streak to catch
    const st = Math.exp(-Math.pow((d.y + 0.25) * 9, 2)) * (0.5 + 0.5 * d.x); o[0] += st * 0.2; o[1] += st * 1.1; o[2] += st * 1.5;
    const mg = Math.pow(Math.max(0, d.dot(v(0.7, -0.5, 0.5).normalize())), 12); o[0] += mg * 0.3; o[1] += mg * 0.02; o[2] += mg * 0.2;
  };
  const envSpace = (glow) => bakeEnv(renderer, (d, o) => { neb(d, o); const g = Math.pow(Math.max(0, d.z), 30) * glow + Math.pow(Math.max(0, d.z), 3) * glow * 0.03; o[0] += g * 0.7; o[1] += g * 0.92; o[2] += g; }).env;
  const envA = envSpace(2), envC = envSpace(10), envB = bakeEnv(renderer, (d, o) => neb(d, o, KEYB)).env;
  const envT = bakeEnv(renderer, (d, o) => {
    const a = Math.atan2(d.y, d.x), w = 1 - sstep(0.75, 0.97, Math.abs(d.z));
    const r1 = Math.pow(Math.abs(Math.sin(a * 1.5 + d.z * 2.2)), 14), r2 = Math.pow(Math.abs(Math.sin(a * 2.5 - d.z * 3 + 1.1)), 22), r3 = Math.pow(Math.abs(Math.sin(a * 1.0 + 2.2 + d.z)), 40);
    o[0] += w * (0.01 + 18 * r2 + 28 * r3); o[1] += w * (0.04 + 12 * r1 + 1.2 * r2 + 28 * r3); o[2] += w * (0.3 + 18 * r1 + 12 * r2 + 32 * r3);
    if (d.z > 0) { const g = Math.pow(d.z, 14) * 30; o[0] += g * 0.85; o[1] += g * 0.93; o[2] += g; }
  }).env;
  const envMech = bakeEnv(renderer, neb).env;
  scene.environment = envA;

  // ---------- materials: dark bronze, black machinery, iridescent metal ----------
  const texRes = +(q.get('rtex') || 2048);
  const po = { relief: 3.2, size: 43, soften: 2, aoR: 12, aoK: 6 };
  const tA = panelA(texRes).bake(po), tB = panelB(texRes / 2).bake(po), tBand = band(texRes).bake({ relief: 1.2, size: 52, soften: 1, aoR: 6 });
  const tL = limb(texRes / 2).bake({ relief: 0.6, size: 12, aoR: 5 }), tM = moulding(1024).bake({ relief: 1.6, size: 9, aoR: 6 });
  const DS = { side: THREE.DoubleSide }, BR = new THREE.Color(0.5, 0.3, 0.17), BK = new THREE.Color(0.17, 0.12, 0.09);
  const irid = { iridescence: 1, iridescenceIOR: 2.1, iridescenceThicknessRange: [240, 620] };
  const M = {
    panel: gilded(tA, { env: envMech, detail: 0.05, detailScale: 9, extra: { ...DS, metalness: 0.85, color: BR } }),
    mould: gilded(tM, { env: envMech, detail: 0.06, detailScale: 3, extra: { ...DS, metalness: 0.85, color: BK } }),
    band: gilded(tBand, { env: envMech, detail: 0.06, detailScale: 3, extra: { ...DS, metalness: 0.9, color: new THREE.Color(0.3, 0.19, 0.12) } }),
    limb: gilded(tL, { env: envMech, detail: 0.06, detailScale: 3, physical: true, extra: { ...DS, metalness: 0.9, color: new THREE.Color(0.6, 0.5, 0.42), ...irid } }),
    pale: plain(new THREE.Color(0.62, 0.52, 0.44), 0.22, 1, { env: envMech, envI: 1.2, physical: true, extra: { ...DS, ...irid } }),
    bronze: plain(new THREE.Color(0.1, 0.065, 0.045), 0.42, 0.9, { env: envMech, extra: DS }),
    lapis: plain(new THREE.Color(0.004, 0.03, 0.06), 0.2, 0, { env: envMech, envI: 1.3, glow: 9, extra: DS }),
    oxblood: plain(new THREE.Color(0.05, 0.004, 0.03), 0.2, 0, { env: envMech, envI: 1.3, glow: 9, extra: DS }),
    teal: plain(new THREE.Color(0.004, 0.05, 0.06), 0.2, 0, { env: envMech, envI: 1.3, glow: 9, extra: DS }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 5, 7), fog: false }),
  };

  // ---------- gate ----------
  const align = t => 1 - sstep(2.5, 8.6, t);
  const mech = buildMech(M, align); scene.add(mech.root);
  const core = buildCore({ env: envMech, tex: tB }); scene.add(core.group);
  const arcs = buildArcs(44); scene.add(arcs.mesh);
  const sky = buildSky(); scene.add(sky.mesh);
  const tunnel = buildTunnel(); scene.add(tunnel.group);
  const portal = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.ShaderMaterial({
    uniforms: { K: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float K; varying vec2 vU; void main(){ float r = length(vU), a = atan(vU.y, vU.x); float g = smoothstep(1.0, 0.0, r); float sw = pow(0.5 + 0.5 * sin(a * 3.0 + r * 16.0 + 6.0 * g), 3.0), sw2 = pow(0.5 + 0.5 * sin(a * 5.0 - r * 23.0), 6.0); vec3 c = vec3(0.05, 0.5, 1.0) * sw * 5.0 * g + vec3(1.0, 0.1, 0.7) * sw2 * 6.0 * g * (1.0 - g) + vec3(0.9, 0.95, 1.0) * (pow(g, 6.0) * 3.0 * (0.75 + 0.25 * sin(a * 40.0 + sin(a * 7.0) * 3.0)) + pow(g, 14.0) * 30.0 + g * 0.4); gl_FragColor = vec4(c * K, 1.0); }',
  })); portal.renderOrder = 15; scene.add(portal);

  // ---------- lights ----------
  const coreLight = new THREE.PointLight(new THREE.Color(0.7, 0.88, 1.0), 0, 0, 1);
  coreLight.castShadow = true; coreLight.shadow.mapSize.set(1024, 1024); coreLight.shadow.camera.near = 24; coreLight.shadow.camera.far = 2400;
  coreLight.shadow.bias = -0.0006; coreLight.shadow.normalBias = 0.6; coreLight.shadow.radius = 1.5;
  scene.add(coreLight);
  const key = shadowLight(13, 2048, 80); scene.add(key, key.target);
  const kick = new THREE.DirectionalLight(0xffffff, 1); scene.add(kick, kick.target); // unshadowed colour kicker

  // ---------- fighter ----------
  const fighter = await buildFighter(renderer, { texRes: +(q.get('tex') || 4096) });
  scene.add(fighter.group);
  const fx = v(), fy = v(), fz = v(), fm = new THREE.Matrix4(), qr = new THREE.Quaternion(), XA = v(1, 0, 0);
  const pose = (p, fwd, up, roll = 0) => {
    fx.copy(fwd).normalize(); fz.crossVectors(fx, up).normalize(); fy.crossVectors(fz, fx);
    fm.makeBasis(fx, fy, fz); fighter.group.quaternion.setFromRotationMatrix(fm);
    if (roll) fighter.group.quaternion.multiply(qr.setFromAxisAngle(XA, roll));
    fighter.group.position.copy(p);
  };

  // ---------- timeline ----------
  const P = v(), D = v(), A = v(), tmp = v(), UPY = v(0, 1, 0), UPB = v(0, 0.3, -1);
  const lens = (fov, fstop, focus, dofScale = 1) => { camera.fov = fov; camera.userData.lens = { fstop, focus, dofScale }; };
  const look = { exposure: 1, bloom: 0.1, grain: 0.022, ca: 0.003, vignette: 0.5, contrast: 1.08, sat: 1.1, lift: [0.0, 0.004, 0.014], gain: [1.0, 1.0, 1.02] };
  const hand = (t, k) => tmp.set(Math.sin(t * 2.3) + 0.5 * Math.sin(t * 5.1 + 1), Math.sin(t * 1.9 + 2) + 0.5 * Math.sin(t * 4.3), 0).multiplyScalar(k);
  const beats = [
    { // A: approach. Fighter in the foreground, the gate turning slowly ahead, misaligned
      t0: 0, t1: 4.8, env: envA,
      run(t) {
        const u = t / 4.8;
        P.set(30 - 30 * u, -150 + 20 * u, -2900 + 110 * t); D.set(-0.07, 0.05, 1); pose(P, D, UPY, 0.35 - 0.3 * u);
        camera.position.set(P.x - 8.5 + 3 * u, P.y + 6.5 - 1.5 * u, P.z - 42 + 6 * u).add(hand(t, 0.12)); camera.up.set(-0.08, 1, 0);
        A.set(70, -20, 0); camera.lookAt(A);
        lens(42 - 4 * u, 8, camera.position.distanceTo(P)); camera.near = 1;
        look.exposure = 1.05;
      },
    },
    { // B: among the rings as they align; arcs jump the gaps, the core kindles behind
      t0: 4.8, t1: T_DIVE, env: envB, key: KEYB, envI: 0.75,
      run(t) {
        const u = (t - 4.8) / (T_DIVE - 4.8), e = sstep(0, 1, u);
        camera.position.set(250 + 30 * e, -420 + 40 * e, -120 + 30 * e); camera.up.set(0.25, 0.2, -1); A.set(150 - 20 * e, -120, 0); camera.lookAt(A);
        lens(30 - 3 * e, 4, 300); camera.near = 2;
        camera.updateMatrixWorld();
        const fp = (w, o) => camera.localToWorld(o.set(20 - 34 * w, -15 + 22 * w, -(24 + 42 * w * w)));
        fp(u, P); fp(u + 0.02, D).sub(P); pose(P, D, UPB.set(0.1, 0.1, -1), 0.7 - 0.9 * u);
        lens(30 - 3 * e, 8, camera.position.distanceTo(P) + 6, 0.6);
        look.exposure = 1.0;
      },
    },
    { // C: the dive. Rings locked concentric, the core opens, the fighter goes in
      t0: T_DIVE, t1: T_TRANSIT, env: envC,
      run(t) {
        const s = t - T_DIVE, u = s / (T_TRANSIT - T_DIVE), z = -620 + 150 * s + 34 * s * s;
        P.set(8 * (1 - u), -6 * (1 - u), z); D.set(-0.01, 0.01, 1); pose(P, D, UPY, 0.5 * Math.sin(u * 3.0) * (1 - u));
        camera.position.set(P.x + 7 - 5 * u, P.y + 4.6 - 2 * u, P.z - 46 + 14 * u).add(hand(t, 0.2 + 0.5 * u)); camera.up.set(0.05 - 0.2 * u, 1, 0);
        A.set(P.x * 0.5, P.y + 1.5, P.z + 60); camera.lookAt(A);
        lens(34 + 10 * u, 5.6, camera.position.distanceTo(P)); camera.near = 1;
        look.exposure = 0.9 - 0.3 * sstep(0.3, 0.8, u) + 6 * sstep(0.95, 1, u);
      },
    },
    { // D: transit. Close on the hull and canopy with the light pouring over them
      t0: T_TRANSIT, t1: 16.01, env: envT,
      run(t) {
        const s = t - T_TRANSIT, u = s / (16 - T_TRANSIT), e = sstep(0, 1, u);
        P.set(0.8 * Math.sin(t * 1.3), 0.6 * Math.sin(t * 1.7 + 1), 0); D.set(0.01 * Math.sin(t * 0.9), 0.012 * Math.sin(t * 1.1), 1); pose(P, D, UPY, 0.16 * Math.sin(t * 0.8) + 0.3 * e);
        const a = 0.95 - 0.8 * e, r = 15.5 - 3.5 * e;
        camera.position.set(P.x + Math.sin(a) * r, P.y + 2.6 + 1.6 * e, P.z + 5.5 + Math.cos(a) * r).add(hand(t, 0.07)); camera.up.set(0.06, 1, 0);
        A.set(P.x, P.y + 0.7, P.z + 3.6 - 1.5 * e); camera.lookAt(A);
        lens(30, 6.3, camera.position.distanceTo(A), 0.35); camera.near = 0.3;
        look.exposure = 0.85 + 4 * (1 - sstep(0, 0.06, u));
      },
    },
  ];
  const views = {
    shot: {},
    s01: { t: 1 }, s03: { t: 3.6 }, s05: { t: 5.4 }, s07: { t: 7.4 }, s09: { t: 9.2 }, s10: { t: 10.3 }, s11: { t: 11.5 }, s12: { t: 12.1 }, s13: { t: 13 }, s14: { t: 14.4 }, s15: { t: 15.7 },
    s08: { t: 8.4 }, s095: { t: 9.5 }, s097: { t: 9.75 }, s122: { t: 12.22 }, s124: { t: 12.4 }, s126: { t: 12.6 }, s04: { t: 4.7 }, s049: { t: 4.9 },
    wide: { t: 6.5, pos: [-520, -380, -1250], at: [0, 20, 0], up: [0, 1, 0], fov: 50, fstop: 8, focus: 1300 },
    front: { t: 9.3, pos: [-60, -40, -900], at: [0, 0, 0], up: [0, 1, 0], fov: 62, fstop: 8, focus: 900 },
    core: { t: 8.6, pos: [-250, -170, -150], at: [10, 10, 0], up: [0, 0, 1], fov: 34, fstop: 5.6, focus: 300 },
    gears: { t: 8, pos: [250, -330, 90], at: [300, -120, 0], up: [0, 0, 1], fov: 30, fstop: 4, focus: 230 },
    outer: { t: 7, pos: [520, -330, -140], at: [690, -150, 0], up: [0, 0, -1], fov: 34, fstop: 5.6, focus: 260 },
    transit: { t: 14 }, fighter: { t: 2.5, rel: [16, 5, -24], fov: 30, fstop: 4 },
  };
  let view = 'shot';
  const e3 = new THREE.Euler();
  const stage = {
    scene, camera, views, fighter, look,
    params: { throttle: 0.85, gear: 0 },
    setParams(p) { Object.assign(stage.params, p); },
    setView(name) { if (!views[name]) throw new Error('no view ' + name); view = name; },
    update(t) {
      const vw = views[view], tt = clamp(view === 'shot' ? t : (vw.t ?? 0) + t, 0, 16);
      const b = beats.find(b => tt >= b.t0 && tt < b.t1) || beats[beats.length - 1];
      b.run(tt); scene.environment = b.env;
      const transit = tt >= T_TRANSIT, charge = sstep(1.5, 8.6, tt), ignite = sstep(7.6, 9.6, tt), open = sstep(T_DIVE, T_TRANSIT - 0.4, tt);
      if (vw.pos) { camera.position.set(...vw.pos); camera.up.set(...(vw.up || [0, 1, 0])); camera.lookAt(...vw.at); lens(vw.fov, vw.fstop, vw.focus ?? 200); camera.near = 1; }
      if (vw.rel) { camera.position.copy(fighter.group.position).add(tmp.set(...vw.rel)); camera.up.set(0, 1, 0); camera.lookAt(fighter.group.position); lens(vw.fov, vw.fstop, camera.position.distanceTo(fighter.group.position)); camera.near = 0.5; }
      camera.updateProjectionMatrix();
      // gate
      mech.root.visible = core.group.visible = arcs.mesh.visible = sky.mesh.visible = portal.visible = !transit; tunnel.group.visible = transit;
      U.charge.value = transit ? 0 : 0.1 + 0.7 * charge + 0.5 * ignite; U.eTime.value = tt;
      U.goboLo.value = 0.25; U.goboHi.value = 2.0;
      if (!transit) {
        mech.update(tt); core.update(tt * (1 + 2 * ignite)); arcs.update(tt, charge, ignite);
        core.starU.K.value = (0.004 + 0.3 * charge * charge + 1.2 * ignite) * (1 - 0.8 * open); core.shellU.I0.value = (0.02 + 1.1 * ignite) * (1 - 0.6 * open); core.dustK.value = 0.1 + ignite;
        const cs = Math.max(0.001, 1 - sstep(0.1, 0.75, open)); core.cageA.scale.setScalar(cs); core.cageB.scale.setScalar(Math.max(0.001, 1 - sstep(0, 0.6, open))); core.star.scale.setScalar(1 - 0.85 * open);
        core.cageA.visible = core.cageB.visible = open < 0.75;
        portal.material.uniforms.K.value = open * open; portal.scale.setScalar(20 + 100 * open); portal.position.set(0, 0, 0); portal.lookAt(camera.position);
        coreLight.intensity = 40 * charge + 2600 * ignite + 1500 * open; coreLight.color.setRGB(0.7, 0.88, 1.0);
        key.color.setRGB(2.6, 2.3, 1.95).multiplyScalar(b.key ? 0.6 : 1); aimLight(key, b.key || KEY, fighter.group.position);
        kick.color.setRGB(0.04 + 0.1 * charge, 0.02, 0.08 + 0.14 * charge); kick.position.set(700, -500, 500); kick.target.position.set(0, 0, 0); kick.target.updateMatrixWorld();
        scene.environmentRotation.set(0, 0, 0); scene.environmentIntensity = b.envI || 1;
      } else {
        tunnel.update(tt); tunnel.group.position.copy(fighter.group.position); scene.environmentIntensity = 0.5;
        // light pours past: the reflection probe spins round the hull, two coloured keys sweep
        scene.environmentRotation.copy(e3.set(0, 0, tt * 1.7 + 0.6 * Math.sin(tt * 3.1)));
        const a1 = tt * 2.3, pulse = 0.6 + 0.4 * Math.sin(tt * 7.0);
        key.color.setRGB(0.2 * pulse, 2.6 * pulse, 4.4 * pulse); aimLight(key, tmp.set(Math.cos(a1), Math.sin(a1), 0.35).normalize(), fighter.group.position);
        kick.color.setRGB(3.4, 0.2, 2.3).multiplyScalar(0.6 + 0.4 * Math.sin(tt * 5.3 + 2)); kick.position.set(-Math.cos(a1 * 0.7 + 1) * 50, -Math.sin(a1 * 0.7 + 1) * 50, 10).add(fighter.group.position); kick.target.position.copy(fighter.group.position); kick.target.updateMatrixWorld();
        coreLight.intensity = 900; coreLight.color.setRGB(0.9, 0.95, 1.0);
      }
      fighter.throttle = stage.params.throttle; fighter.gear = stage.params.gear; fighter.update(tt);
      stage._transit = transit;
    },
    jitter(i, n, u) {
      const z = 1 - 2 * u[5], r = Math.sqrt(Math.max(0, 1 - z * z)) * 9 * Math.cbrt(u[7]), ph = TAU * u[6];
      if (stage._transit) coreLight.position.set(fighter.group.position.x + r, fighter.group.position.y + r * 0.5, fighter.group.position.z + 260);
      else coreLight.position.set(r * Math.cos(ph), r * Math.sin(ph), z * 9 * Math.cbrt(u[7]));
      core.jitter((i * 0.618034) % 1);
    },
  };

  // ---------- reflection probe for the machinery, captured from the charged gate ----------
  const probe = (pos, hide, size = 256) => {
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(2, 8000, rt); cc.position.copy(pos);
    hide.forEach(o => { o.visible = false; }); cc.update(renderer, scene); hide.forEach(o => { o.visible = true; });
    const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(rt.texture).texture; pm.dispose(); rt.dispose(); return env;
  };
  view = 's07'; stage.update(0); stage.jitter(0, 1, [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]); scene.updateMatrixWorld(true);
  const pMech = probe(v(260, -200, -60), [fighter.group, core.shells, core.dust, core.halo]);
  renderer.setRenderTarget(null);
  // real probe on the small iridescent parts; analytic strips (clean streaks) on the big faces
  for (const k of ['pale', 'limb', 'lapis', 'oxblood', 'teal']) M[k].envMap = pMech;
  view = 'shot'; stage.update(0);
  return stage;
}
