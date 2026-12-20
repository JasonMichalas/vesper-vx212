// Spaceport at dusk: the fighter on a wet apron under towering cumulus.
import * as THREE from 'three';
import { buildFighter } from '../fighter/index.js';
import { GEAR } from '../fighter/shape.js';
import { shadowLight, aimLight } from '../core/env.js';
import { clamp, lerp, sstep, TAU } from '../core/util.js';
import { makeSky } from '../env/spaceport/sky.js';
import { makeGround } from '../env/spaceport/ground.js';
import { buildProps } from '../env/spaceport/props.js';

export async function create({ renderer, W, H, q }) {
  const scene = new THREE.Scene();
  const live = q.has('fly') && !!q.get('lite');
  const gy = GEAR.groundY;
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.2, 20000);
  const SUN = [-0.80, 0.085, -0.59];
  const sky = makeSky(renderer, { sunDir: SUN, W: live ? W*0.75 : W, H: live ? H*0.75 : H });
  scene.add(sky.dome);
  scene.fog = new THREE.FogExp2(new THREE.Color(0.1, 0.06, 0.08), 0.00042);

  const props = buildProps(renderer, { gy, sun: sky.sun });
  scene.add(props.group);
  const ground = makeGround(renderer, { y: gy, W: live ? Math.ceil(W/2) : W, H: live ? Math.ceil(H/2) : H, lamps: props.lamps });
  scene.add(ground.mesh);

  const fighter = await buildFighter(renderer, { texRes: +(q.get('tex') || 4096) });
  scene.add(fighter.group);

  // reflection probe: the sky plus a dark ground and the brightest lamps
  if (live) sky.equiRT.setSize(3072,1536);
  sky.bakeEqui();
  if (live) sky.domeMat.uniforms.useView.value=0;
  {
    const es = new THREE.Scene();
    const d = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { equi: { value: sky.equiRT.texture }, sunDir: { value: sky.sun } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D equi; uniform vec3 sunDir; varying vec3 vD; void main(){ vec3 d = normalize(vD);
        vec3 c = texture2D(equi, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(d.y) / 3.14159265 + 0.5)).rgb;
        c += vec3(60.0, 24.0, 8.0) * smoothstep(0.9993, 0.9998, dot(d, sunDir));
        if (d.y < 0.0) c = mix(vec3(0.035, 0.03, 0.036), c * 0.25, exp(d.y * 9.0));       // wet ground seen from above: dark, with a hint of sky
        gl_FragColor = vec4(c, 1.0); }` }));
    es.add(d);
    for (const l of props.lamps) { const m = new THREE.Mesh(new THREE.SphereGeometry(1.2 + (l.r ? 2 : 0), 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.c[0], l.c[1], l.c[2]).multiplyScalar(0.02) })); m.position.set(l.p[0], l.p[1] - gy, l.p[2]); es.add(m); }
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 1, 2000).texture; pm.dispose();
  }

  // lights: low sun (soft-edged), shadowed sky light, a few lamp fills on the craft
  const sunL = shadowLight(46, live ? 2048 : 4096, 260); sunL.color.setRGB(3.2, 1.25, 0.45); scene.add(sunL, sunL.target);
  const skyL = shadowLight(40, live ? 1024 : 2048, 120); scene.add(skyL, skyL.target);
  // flood mast key: warm, soft (the lamp bank is 3.4 m wide), from camera-right
  const keyL = shadowLight(22, live ? 1024 : 2048, 60); keyL.color.setRGB(props.key.c[0] * 2.4, props.key.c[1] * 2.4, props.key.c[2] * 2.4); scene.add(keyL, keyL.target);
  const keyP = new THREE.Vector3(...props.key.p);
  for (const l of props.fills) { const p = new THREE.PointLight(new THREE.Color(...l.c), l.i, l.d || 0, 2); p.position.set(...l.p); scene.add(p); }

  const views = {
    shot: {},
    wide: { pos: [31, 0.2, 24], at: [-2, 2.2, -1], fov: 34, fstop: 8 },
    low: { pos: [24, -2.1, 9.5], at: [0, -0.4, 0], fov: 30, fstop: 5.6 },
    hero: { pos: [25, 3.2, 21.5], at: [-0.3, -0.6, 0], fov: 30, fstop: 8 },
    tower: { pos: [46, 1.0, 34], at: [-40, 16, -30], fov: 30, fstop: 8 },
    crew: { pos: [22.5, -0.9, 6.5], at: [12, -1.0, 0.5], fov: 30, fstop: 2.8 },
    cockpit: { pos: [10.2, 2.2, 5.6], at: [4.0, 0.75, 0.1], fov: 26, fstop: 2.8 },
    rear: { pos: [-22, 1.5, 12], at: [-2, 0.3, 0], fov: 32, fstop: 5.6 },
    sky: { pos: [30, 0, 20], at: [-60, 45, -50], fov: 50, fstop: 16 },
    top: { pos: [0.01, 140, 0], at: [0, 0, 0], fov: 50, fstop: 16 },
  };
  if (live) { skyL.castShadow=false; keyL.castShadow=false; }
  const origin = new THREE.Vector3(0, -0.5, 0), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), o = [0, 0, 0];
  const sunT1 = new THREE.Vector3().crossVectors(sky.sun, new THREE.Vector3(0, 1, 0)).normalize(), sunT2 = new THREE.Vector3().crossVectors(sunT1, sky.sun);
  // the sequence: three set-ups cut together (times in seconds)
  const ease = x => x * x * (3 - 2 * x);
  const SHOTS = [
    { t0: 0, t1: 5.5, p0: [30, -2.05, 12.5], p1: [22.5, -1.9, 9.2], a0: [0, 0.2, 0], a1: [0, -0.2, 0], fov: 30, fstop: 4 },          // low dolly-in across the wet apron
    { t0: 5.5, t1: 10.5, p0: [27.5, -0.75, 4.2], p1: [26.6, -0.6, 2.2], a0: [14, -0.75, 0.6], a1: [10, -0.5, 0.4], fov: 17, fstop: 2.8, focus: 9.5 }, // long lens: marshal's wands, craft soft behind
    { t0: 10.5, t1: 16, p0: [33, 0.4, 25], p1: [36, 6.5, 27], a0: [-3, 2.0, -1], a1: [-5, 5.5, -3], fov: 36, fstop: 8 },           // crane up: tower, clouds, engines spooling
  ];
  function shot(t) {
    const s = SHOTS.find(k => t < k.t1) || SHOTS[SHOTS.length - 1], k = ease(clamp((t - s.t0) / (s.t1 - s.t0)) * 0.9 + 0.05);
    camera.position.set(lerp(s.p0[0], s.p1[0], k), lerp(s.p0[1], s.p1[1], k), lerp(s.p0[2], s.p1[2], k)); camera.up.set(0, 1, 0);
    tmp2.set(lerp(s.a0[0], s.a1[0], k), lerp(s.a0[1], s.a1[1], k), lerp(s.a0[2], s.a1[2], k)); camera.lookAt(tmp2);
    camera.fov = s.fov; camera.userData.lens = { fstop: s.fstop, focus: s.focus ?? camera.position.distanceTo(tmp2), dofScale: 1 }; camera.updateProjectionMatrix();
    stage.params.throttle = 0.5 * sstep(10.5, 15.5, t); stage.params.gear = 1;
  }
  const stage = {
    scene, camera, views, fighter,
    look: { exposure: 0.95, bloom: 0.07, grain: 0.022, ca: 0.012, vignette: 0.55, contrast: 1.07, sat: 1.12, lift: [0.0, 0.008, 0.028], gain: [1.02, 1.0, 0.98] },
    params: { throttle: 0.0, gear: 1 }, view: 'wide',
    setParams(p) { Object.assign(stage.params, p); },
    setView(name) {
      stage.view = name; if (name === 'shot') return;
      const v = views[name]; if (!v) throw new Error('no view ' + name);
      stage.params = { throttle: 0.0, gear: 1, ...(v.params || {}) };
      camera.position.set(...v.pos); camera.up.set(0, 1, 0); if (name === 'top') camera.up.set(1, 0, 0);
      camera.lookAt(...v.at); camera.fov = v.fov;
      camera.userData.lens = { fstop: v.fstop ?? 8, focus: v.focus ?? camera.position.distanceTo(tmp.set(...v.at)), dofScale: v.dofScale ?? 1 };
      camera.updateProjectionMatrix();
    },
    begin(t) {
      stage.update(t); camera.updateMatrixWorld(true);
      if (live) return; // sample the baked sky in both views
      sky.shared.cloudTime.value = t;
      sky.renderView(sky.main, camera);
      sky.renderView(sky.mirror, ground.setMirror(camera));
    },
    update(t) {
      if (stage.view === 'shot') shot(t);
      fighter.throttle = stage.params.throttle; fighter.gear = stage.params.gear; fighter.update(t);
      props.update(t);
    },
    jitter(i, n, u) {
      // sun: sample a hazy disc about 1.6 degrees across
      const a = u[5] * TAU, r = Math.sqrt(u[6]) * 0.014;
      aimLight(sunL, tmp.copy(sky.sun).addScaledVector(sunT1, Math.cos(a) * r).addScaledVector(sunT2, Math.sin(a) * r).normalize(), origin);
      // sky: cosine-weighted hemisphere sample, coloured by the sky in that direction
      const ph = TAU * ((u[5] * 5.13 + u[7]) % 1), st = Math.sqrt(u[7]), ct = Math.sqrt(1 - u[7]);
      tmp.set(st * Math.cos(ph), Math.max(ct, 0.03), st * Math.sin(ph)).normalize();
      o[0] = o[1] = o[2] = 0; sky.jsSky(tmp, o);
      skyL.color.setRGB(o[0] * Math.PI, o[1] * Math.PI, o[2] * Math.PI);   // pdf = cos/pi, light is applied as E = L * cos, so weight is pi
      aimLight(skyL, tmp, origin);
      tmp.copy(keyP); tmp.x += (u[6] - 0.5) * 3.4; tmp.y += (u[5] - 0.5) * 1.6; tmp.z += (u[7] - 0.5) * 2;
      aimLight(keyL, tmp.sub(origin).normalize(), origin);
      if (live && camera.position.y>=65) return;
      // planar reflection for the wet ground
      camera.updateMatrixWorld(true);
      const vc = ground.setMirror(camera);
      ground.mesh.visible = false; sky.useMirror();
      const prev = renderer.getRenderTarget(); renderer.setRenderTarget(ground.reflRT); renderer.render(scene, vc); renderer.setRenderTarget(prev);
      ground.mesh.visible = true; sky.useMain();
    },
  };
  stage.setView('wide');
  return stage;
}
