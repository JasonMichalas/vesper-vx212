// Neutral studio stage for judging the hero fighter on its own.
import * as THREE from 'three';
import { buildFighter } from '../fighter/index.js';
import { GEAR } from '../fighter/shape.js';
import { makeBox, boxRadiance, boxSample, bakeEnv, shadowLight, aimLight } from '../core/env.js';

export async function create({ renderer, W, H, q }) {
  const scene = new THREE.Scene();
  const BG = new THREE.Color(0.012, 0.02, 0.026);
  scene.background = BG;
  scene.fog = new THREE.Fog(new THREE.Color(0.014, 0.045, 0.056), 60, 165);
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 500);

  // softboxes: warm key (front-left high), cool overhead fill, teal rim from behind, warm low kicker, long strip for sheen
  const key = makeBox({ dir: [0.55, 0.62, 0.56], w: 0.22, h: 0.15, L: [46, 39, 30], soft: 0.2 });
  const fill = makeBox({ dir: [-0.15, 1, -0.1], up: [1, 0, 0], w: 0.9, h: 0.6, L: [0.6, 0.78, 1.0], soft: 0.3 });
  const rim = makeBox({ dir: [-0.8, 0.32, -0.52], w: 0.32, h: 0.5, L: [2.2, 7.5, 9.5], soft: 0.25 });
  const kick = makeBox({ dir: [-0.5, 0.12, 0.86], w: 0.5, h: 0.1, L: [4.2, 2.2, 1.1], soft: 0.4 });
  const strip = makeBox({ dir: [0.2, 0.2, -1], w: 1.4, h: 0.06, L: [2.0, 3.4, 4.2], soft: 0.3 });
  const boxes = [key, fill, rim, kick, strip];
  const ambient = (d, o) => {
    const up = d.y, hz = Math.exp(-Math.abs(up) * 3.5);
    const g = up > 0 ? 0.03 + 0.05 * hz : 0.075 + 0.02 * hz;
    o[0] += g * 0.8; o[1] += g; o[2] += g * 1.18;
  };
  const radiance = (d, o) => { ambient(d, o); for (const b of boxes) boxRadiance(b, d, o); };
  const { env } = bakeEnv(renderer, radiance);
  scene.environment = env;

  const lights = boxes.map((b, i) => {
    const l = shadowLight(11.5, i === 0 ? 4096 : 2048);
    l.color.setRGB(b.L[0] * b.omega, b.L[1] * b.omega, b.L[2] * b.omega); l.intensity = 1;
    scene.add(l, l.target); return l;
  });
  const sky = shadowLight(11.5, 2048); scene.add(sky, sky.target);

  // backdrop: soft teal horizon glow fading to black, with a warm bloom low behind the craft
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD; void main(){ vec3 d = normalize(vD); float h = exp(-abs(d.y) * 5.0);
      vec3 c = vec3(0.012, 0.02, 0.026) + vec3(0.004, 0.03, 0.036) * h;
      c += vec3(0.09, 0.035, 0.012) * h * pow(max(0.0, dot(normalize(d.xz), normalize(vec2(-0.6, -0.8)))), 6.0);
      gl_FragColor = vec4(c, 1.0); }`,
  }));
  dome.renderOrder = -10; scene.add(dome);
  const groundY = GEAR.groundY;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(160, 96), new THREE.MeshStandardMaterial({ color: 0x5a5d61, roughness: 1, metalness: 0, envMapIntensity: 0.12 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = groundY; floor.receiveShadow = true;
  scene.add(floor);

  const fighter = await buildFighter(renderer, { texRes: +(q.get('tex') || 4096) });
  scene.add(fighter.group);

  const views = {
    orbit: {},
    hero: { pos: [25, 5.2, 21.5], at: [-0.3, -0.9, 0], fov: 30, fstop: 8 },
    cockpit: { pos: [9.6, 3.2, 5.2], at: [4.0, 0.75, 0.1], fov: 30, fstop: 4 },
    nose: { pos: [11.6, 0.4, 2.6], at: [6.6, 0.0, 0.0], fov: 26, fstop: 4 },
    engine: { pos: [-13.2, 2.0, 4.6], at: [-7.6, 0.35, 1.3], fov: 26, fstop: 4, params: { throttle: 0.95 } },
    gear: { pos: [7.4, -1.5, 5.4], at: [2.2, -1.2, 0.6], fov: 34, fstop: 4 },
    top: { pos: [0.01, 30, 0], at: [0, 0, 0], fov: 30, fstop: 16 },
    side: { pos: [0, 0.6, 30], at: [0, -0.3, 0], fov: 32, fstop: 16 },
    plume: { pos: [-11.5, 0.6, 9.5], at: [-10.3, 0.3, 1.9], fov: 30, fstop: 5.6, params: { throttle: 1 } },
    rear: { pos: [-16, 5.5, -10], at: [-1, 0, 0], fov: 28, fstop: 8 },
    wing: { pos: [-1.5, 3.2, 8.6], at: [-3.3, 0.1, 3.3], fov: 30, fstop: 4 },
    tail: { pos: [-11.5, 3.6, -9.2], at: [-5.2, 0.7, -3.0], fov: 30, fstop: 4 },
    front: { pos: [13.5, -0.9, 5.2], at: [5.2, -0.5, 0.4], fov: 28, fstop: 4 },
    under: { pos: [9, -2.0, -8], at: [0, -0.6, 0], fov: 40, fstop: 8 },
  };
  const origin = new THREE.Vector3(0, -0.5, 0), tmp = new THREE.Vector3(), o = [0, 0, 0];
  const stage = {
    scene, camera, views, fighter, still: true,
    look: { exposure: 1.0, bloom: 0.05, grain: 0.02, ca: 0.01, vignette: 0.5 },
    params: { throttle: 0.35, gear: 1 },
    setParams(p) { Object.assign(stage.params, p); },
    setView(name) {
      stage.orbit = name === 'orbit'; if (stage.orbit) return;
      const v = typeof name === 'string' ? views[name] : name;
      if (!v) throw new Error('no view ' + name);
      stage.params = { throttle: 0.35, gear: 1, ...(v.params || {}) };
      camera.position.set(...v.pos); camera.up.set(0, 1, 0);
      if (name === 'top') camera.up.set(1, 0, 0);
      camera.lookAt(...v.at); camera.fov = v.fov;
      camera.userData.lens = { fstop: v.fstop ?? 8, focus: v.focus ?? camera.position.distanceTo(tmp.set(...v.at)), dofScale: v.dofScale ?? 1 };
      camera.updateProjectionMatrix();
    },
    update(t) {
      if (stage.orbit) {
        // slow rig move around the craft: gear retracts, throttle comes up
        const a = 0.75 + t * 0.22, r = 40 - 3 * Math.sin(t * 0.3);
        camera.position.set(Math.cos(a) * r, 4.2 + 1.6 * Math.sin(t * 0.25), Math.sin(a) * r); camera.up.set(0, 1, 0); camera.lookAt(-0.3, -0.7, 0);
        camera.fov = 30; camera.userData.lens = { fstop: 5.6, focus: r, dofScale: 1 }; camera.updateProjectionMatrix();
        stage.params.throttle = 0.3 + 0.7 * Math.min(1, Math.max(0, (t - 1) / 2.5)); stage.params.gear = 1 - Math.min(1, Math.max(0, (t - 0.5) / 3));
      }
      fighter.throttle = stage.params.throttle; fighter.gear = stage.params.gear; fighter.update(t);
    },
    jitter(i, n, u) {
      boxes.forEach((b, k) => aimLight(lights[k], boxSample(b, (u[5] + k * 0.37) % 1, (u[6] + k * 0.61) % 1, tmp), origin));
      // ambient: uniform sphere sample, shadowed
      const z = 1 - 2 * u[7], r = Math.sqrt(Math.max(0, 1 - z * z)), ph = 2 * Math.PI * ((u[5] * 7.13 + u[4]) % 1);
      tmp.set(r * Math.cos(ph), z, r * Math.sin(ph)).normalize();
      o[0] = o[1] = o[2] = 0; ambient(tmp, o);
      sky.color.setRGB(o[0] * 4 * Math.PI, o[1] * 4 * Math.PI, o[2] * 4 * Math.PI);
      aimLight(sky, tmp, origin);
    },
  };
  stage.setView('hero');
  return stage;
}
