// Everything standing on the apron: control tower, flood masts, sodium lamps, hangars,
// fuel trucks, containers, ground crew, cones, carts, distant lights and hills.
// Built at ground level y = 0; the group is lowered to the apron height.
import * as THREE from 'three';
import { box, cyl, rbox, merge, mesh, put, tube, loft, M } from '../../core/geo.js';
import { rng, TAU, clamp, lerp, fbm } from '../../core/util.js';

const SODIUM = [1.0, 0.52, 0.13], FLOOD = [1.0, 0.86, 0.66], TEAL = [0.2, 0.95, 0.8], BLUE = [0.12, 0.3, 1.0], RED = [1.0, 0.06, 0.03], WHITE = [1.0, 0.95, 0.85], AMBER = [1.0, 0.5, 0.05], GREEN = [0.15, 1.0, 0.3];

function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

export function buildProps(renderer, { gy, sun }) {
  const group = new THREE.Group(); group.position.y = gy;
  const R = rng(77);
  const lamps = [], fills = [], glow = [], anim = [];
  const addGlow = (p, c, size, k = 1, blink = 0, phase = 0) => glow.push({ p, c, size, k, blink, phase });

  // ---------- shared materials
  const concrete = M.std(0x6f6c68, 0.9), steelDark = M.std(0x1d2024, 0.55, 0.7), steel = M.std(0x7b8086, 0.42, 0.9), galv = M.std(0x8d9296, 0.6, 0.6);
  const yellow = M.std(0xd89a12, 0.55, 0.1), white = M.std(0xd8d6d0, 0.5, 0.1), orange = M.std(0xd4541a, 0.6), rubber = M.std(0x0c0c0d, 0.85), navy = M.std(0x1a2638, 0.5, 0.2), red = M.std(0xa82418, 0.5, 0.1);
  const glassDark = new THREE.MeshPhysicalMaterial({ color: 0x0a1418, roughness: 0.05, metalness: 0, clearcoat: 1, envMapIntensity: 1.4 });
  const emis = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] * k, c[1] * k, c[2] * k) });
  const emSodium = emis(SODIUM, 60), emFlood = emis(FLOOD, 90), emRed = emis(RED, 30), emAmber = emis(AMBER, 40), emWhite = emis(WHITE, 40);

  // ---------- control tower
  {
    const T = new THREE.Group(); T.position.set(-150, 0, -96); group.add(T);
    const prof = [[0, 7.2], [6, 5.6], [20, 4.4], [40, 4.0], [48, 4.6], [52, 7.5], [53.5, 8.6]];
    const rings = prof.map(([y, r]) => Array.from({ length: 8 }, (_, i) => { const a = TAU * (i + 0.5) / 8; return [Math.cos(a) * r, y, Math.sin(a) * r]; }));
    const shaftTex = canvasTex(512, 2048, (g, w, h) => {
      g.fillStyle = '#7d7a74'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 240},${0.02 + 0.04 * R()})`; g.fillRect(R() * w, R() * h, 2 + R() * 30, 20 + R() * 300); }
      g.strokeStyle = 'rgba(20,20,20,0.5)'; g.lineWidth = 2; for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      g.fillStyle = '#a3281a'; g.fillRect(0, h * 0.86, w, h * 0.035); g.fillRect(0, h * 0.14, w, h * 0.02);
    });
    const shaft = mesh(loft(rings, { closed: true, uvFn: (i, j, n, m) => [j / (m - 1) * 2, 1 - prof[i][0] / 54] }), new THREE.MeshStandardMaterial({ map: shaftTex, roughness: 0.85 }));
    T.add(shaft);
    // lit stair-well slit windows up the shaft
    const slits = []; for (let y = 5; y < 44; y += 3.2) slits.push(box(0.12, 1.6, 0.7, { p: [lerp(6.6, 4.15, clamp(y / 40)) + 0.05, y, 0] }));
    T.add(mesh(merge(slits), emis([1.0, 0.8, 0.45], 6), { cast: false }));
    // cab: outward-leaning glass band with a lit interior
    const cabTex = canvasTex(2048, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#103a3a'); gr.addColorStop(0.45, '#2fd0b0'); gr.addColorStop(0.75, '#e9b86a'); gr.addColorStop(1, '#1a1208'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) { const x = R() * w, wd = 14 + R() * 50, ht = 30 + R() * 60; g.fillStyle = `rgba(4,8,10,${0.75 + 0.2 * R()})`; g.fillRect(x, h - ht - 40, wd, ht + 40); if (R() < 0.6) { g.fillStyle = ['#7dffe0', '#ffd27a', '#ff7a4a', '#8fb4ff'][i % 4]; g.fillRect(x + 3, h - ht - 34, wd - 6, 8); } }
      for (let i = 0; i < 10; i++) { const x = R() * w; g.fillStyle = 'rgba(3,5,6,0.9)'; g.beginPath(); g.arc(x, h * 0.52, 11, 0, TAU); g.fill(); g.fillRect(x - 14, h * 0.56, 28, h * 0.4); }
      g.fillStyle = '#05080a'; for (let i = 0; i < 24; i++) g.fillRect(i * w / 24 - 4, 0, 8, h);
      g.fillRect(0, 0, w, 10); g.fillRect(0, h - 12, w, 12);
    });
    const cabR = [[54, 8.9], [58.4, 10.6]];
    const cab = loft(cabR.map(([y, r]) => Array.from({ length: 24 }, (_, i) => { const a = TAU * i / 24; return [Math.cos(a) * r, y, Math.sin(a) * r]; })), { closed: true, uvFn: (i, j, n, m) => [j / (m - 1), i] });
    T.add(mesh(cab, new THREE.MeshBasicMaterial({ map: cabTex, color: new THREE.Color(3.4, 3.4, 3.4), side: THREE.DoubleSide }), { cast: false }));
    T.add(mesh(merge([cyl(9.4, 9.4, 0.7, { p: [0, 53.7, 0] }, 24, 'y'), cyl(11.4, 10.2, 0.9, { p: [0, 58.9, 0] }, 24, 'y'), cyl(6, 3.2, 2.2, { p: [0, 60.4, 0] }, 16, 'y'), cyl(0.18, 0.1, 9, { p: [2, 66, 1] }, 6, 'y'), cyl(0.12, 0.06, 6, { p: [-2.4, 64.5, -1.5] }, 6, 'y'), cyl(0.1, 0.05, 5, { p: [0.5, 64, -3] }, 6, 'y')]), steelDark));
    const rail = []; for (let i = 0; i < 32; i++) { const a = TAU * i / 32; rail.push(box(0.06, 1.1, 0.06, { p: [Math.cos(a) * 9.3, 54.6, Math.sin(a) * 9.3] })); }
    rail.push(new THREE.TorusGeometry(9.3, 0.04, 4, 48).rotateX(Math.PI / 2).translate(0, 55.15, 0));
    T.add(mesh(merge(rail), galv));
    const dish = new THREE.Group(); dish.position.set(0, 62, 0); T.add(dish);
    dish.add(mesh(merge([box(5.2, 1.5, 0.2, { p: [0, 1.2, 0], r: [0.25, 0, 0] }), cyl(0.2, 0.2, 1.2, { p: [0, 0.3, 0] }, 8, 'y')]), M.std(0xb9b6ae, 0.5, 0.3)));
    anim.push(t => { dish.rotation.y = t * 1.3; });
    for (const [x, y, z] of [[2, 70.6, 1], [-2.4, 67.6, -1.5], [0, 61.7, 0]]) addGlow([-150 + x, y, -96 + z], RED, 3.2, 26, 0.5, y);
    addGlow([-150, 56.5, -96], TEAL, 30, 0.5);
    // tower base building
    const baseTex = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#0c0d0f'; g.fillRect(0, 0, w, h); for (let r = 0; r < 3; r++) for (let i = 0; i < 40; i++) { const lit = R() < 0.55; g.fillStyle = lit ? ['#ffcf7a', '#ffe2a8', '#9fe8ff', '#ffb45a'][Math.floor(R() * 4)] : '#14181c'; g.globalAlpha = lit ? 0.6 + 0.4 * R() : 1; g.fillRect(i * 25.6 + 4, 30 + r * 72, 17, 44); } g.globalAlpha = 1; });
    const bm = new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.8, emissiveMap: baseTex, emissive: new THREE.Color(2.2, 2.2, 2.2) });
    T.add(mesh(box(46, 11, 20, { p: [14, 5.5, 14] }), [bm, bm, concrete, concrete, bm, bm]));
  }

  // ---------- flood masts (lattice) with lamp banks and light cones
  const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { col: { value: new THREE.Color(1, 0.8, 0.55) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vH; void main(){ vH = uv.y; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 col; varying vec3 vN; varying vec3 vV; varying float vH; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float h = pow(vH, 2.4); gl_FragColor = vec4(col * f * h * 0.05, 1.0); }' });
  function mast(x, z, h, aim, key) {
    const parts = [], w0 = 1.5, w1 = 0.7, seg = Math.round(h / 2.4);
    for (let i = 0; i < seg; i++) {
      const y0 = i * h / seg, y1 = (i + 1) * h / seg, a = lerp(w0, w1, i / seg), b = lerp(w0, w1, (i + 1) / seg);
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push(put(new THREE.CylinderGeometry(0.06, 0.06, 1, 5).translate(0, 0.5, 0), { p: [sx * a, y0, sz * a], s: [1, Math.hypot(y1 - y0, b - a) * 1.02, 1], r: [sz * -(a - b) / (y1 - y0), 0, sx * (a - b) / (y1 - y0)] }));
      for (const s of [1, -1]) {
        const len = Math.hypot(2 * a, y1 - y0), ang = Math.atan2(y1 - y0, 2 * a);
        parts.push(box(len, 0.045, 0.045, { p: [0, (y0 + y1) / 2, s * a], r: [0, 0, (i % 2 ? 1 : -1) * ang] }), box(0.045, 0.045, len, { p: [s * a, (y0 + y1) / 2, 0], r: [(i % 2 ? 1 : -1) * ang, 0, 0] }));
      }
      parts.push(box(2 * b, 0.05, 0.05, { p: [0, y1, b] }), box(2 * b, 0.05, 0.05, { p: [0, y1, -b] }), box(0.05, 0.05, 2 * b, { p: [b, y1, 0] }), box(0.05, 0.05, 2 * b, { p: [-b, y1, 0] }));
    }
    parts.push(box(3.4, 0.12, 2.2, { p: [0, h + 0.1, 0] }), box(3.4, 1.0, 0.06, { p: [0, h + 0.6, 1.1] }), box(3.4, 1.0, 0.06, { p: [0, h + 0.6, -1.1] }));
    const g = new THREE.Group(); g.position.set(x, 0, z); g.add(mesh(merge(parts), galv));
    const bank = new THREE.Group(); bank.position.set(0, h + 1.6, 0); bank.lookAt(aim[0] - x, 0 - h * 0.2, aim[2] - z); g.add(bank);
    const housings = [], faces = [];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { const px = (c - 1.5) * 0.85, py = (r - 0.5) * 0.8; housings.push(box(0.7, 0.62, 0.4, { p: [px, py, -0.05] })); faces.push(box(0.58, 0.5, 0.04, { p: [px, py, 0.17] })); }
    housings.push(box(3.7, 0.1, 0.1, { p: [0, -0.85, -0.1] }), box(0.1, 1.7, 0.1, { p: [0, -0.9, -0.2] }));
    bank.add(mesh(merge(housings), steelDark), mesh(merge(faces), emFlood, { cast: false }));
    group.add(g);
    addGlow([x, h + 1.6, z], FLOOD, 16, 1.6); addGlow([x, h + 1.6, z], FLOOD, 60, 0.05);
    addGlow([x, h + 3.2, z], RED, 2.2, 22, 0.7, x);
    lamps.push({ p: [x + (aim[0] - x) * 0.55, gy + h, z + (aim[2] - z) * 0.55], c: FLOOD.map(v => v * (key ? 520 : 700)), r: 46 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(h * 0.62, h * 1.25, 40, 1, true), coneMat); cone.position.set(x + (aim[0] - x) * 0.3, h * 0.42, z + (aim[2] - z) * 0.3);
    cone.lookAt(x, h + 1.6, z); cone.rotateX(Math.PI / 2);
    return g;
  }
  mast(38, 40, 30, [0, 0, 0], true); mast(-34, -46, 30, [-8, 0, -6]); mast(46, -50, 30, [16, 0, -18]); mast(-110, -30, 34, [-90, 0, 0]); mast(-40, 70, 30, [-48, 0, 40]); mast(120, -60, 34, [90, 0, -20]);

  // ---------- sodium street lamps along the service road
  {
    const poles = [], heads = [], lens = [];
    const xs = [-132, -108, -84, -60, -36, -12, 12, 36, 60, 96, 132, 168];
    xs.forEach((x, i) => {
      const z = -34.5, h = 10.5;
      poles.push(cyl(0.16, 0.09, h, { p: [x, h / 2, z] }, 8, 'y'), tube([[x, h, z], [x, h + 0.9, z + 0.4], [x, h + 1.2, z + 1.6], [x, h + 1.15, z + 2.6]], 0.07, { seg: 10, radial: 6 }), cyl(0.3, 0.2, 0.5, { p: [x, 0.25, z] }, 8, 'y'));
      heads.push(rbox(0.5, 0.2, 1.1, 0.06, { p: [x, h + 1.12, z + 2.9] })); lens.push(box(0.36, 0.04, 0.8, { p: [x, h + 1.0, z + 2.9] }));
      addGlow([x, h + 0.98, z + 2.9], SODIUM, 5.5, 5); addGlow([x, h + 0.98, z + 2.9], SODIUM, 26, 0.12);
      if (i >= 2 && i <= 9) lamps.push({ p: [x, gy + h + 1, z + 2.9], c: SODIUM.map(v => v * 230) });
    });
    group.add(mesh(merge(poles), galv), mesh(merge(heads), steelDark), mesh(merge(lens), emSodium, { cast: false }));
  }

  // ---------- hangars
  {
    const wallTex = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#5c6066'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = x % 16 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.06)'; g.fillRect(x, 0, 4, h); } for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(30,20,12,${0.03 + 0.07 * R()})`; g.fillRect(R() * w, 0, 3 + R() * 14, h * R()); } g.fillStyle = '#b3541c'; g.fillRect(0, h * 0.82, w, h * 0.05); });
    wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    const wall = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.6, metalness: 0.5 });
    const inTex = canvasTex(1024, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff0c8'); gr.addColorStop(0.5, '#f2b25a'); gr.addColorStop(1, '#3a2410'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,255,240,0.9)'; g.fillRect(40 + i * 112, 28, 60, 10); }
      g.fillStyle = 'rgba(8,6,5,0.93)';
      g.beginPath(); g.moveTo(250, h); g.lineTo(300, h * 0.62); g.lineTo(470, h * 0.55); g.lineTo(700, h * 0.6); g.lineTo(790, h * 0.48); g.lineTo(820, h * 0.62); g.lineTo(770, h); g.fill();
      for (let i = 0; i < 14; i++) { const x = R() * w, hh = 40 + R() * 120; g.fillRect(x, h - hh, 12 + R() * 60, hh); }
      for (let i = 0; i < 7; i++) { const x = 60 + R() * (w - 120); g.beginPath(); g.arc(x, h - 62, 6, 0, TAU); g.fill(); g.fillRect(x - 6, h - 56, 12, 56); }
      for (let x = 0; x < w; x += w / 8) g.fillRect(x - 3, 0, 6, h);
    });
    const interior = new THREE.MeshBasicMaterial({ map: inTex, color: new THREE.Color(2.6, 2.6, 2.6) });
    const hang = (x, z, w, d, h, open) => {
      const G = new THREE.Group(); G.position.set(x, 0, z); group.add(G);
      const arch = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return [-Math.cos(a) * w / 2, h * 0.55 + Math.sin(a) * h * 0.45]; });
      const rings = [-d / 2, d / 2].map(zz => [[-w / 2, 0], ...arch, [w / 2, 0]].map(([px, py]) => [px, py, zz]));
      G.add(mesh(loft(rings, { closed: false, uvFn: (i, j, n, m) => [i * d / 30, j / (m - 1) * 2] }), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.55, metalness: 0.55, side: THREE.DoubleSide })));
      const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); arch.forEach(([px, py]) => sh.lineTo(px, py)); sh.lineTo(w / 2, 0);
      const hole = new THREE.Path(), dw = w * 0.76, dh = h * 0.62; hole.moveTo(-dw / 2, 0.02); hole.lineTo(-dw / 2, dh); hole.lineTo(dw / 2, dh); hole.lineTo(dw / 2, 0.02); if (open) sh.holes.push(hole);
      const front = new THREE.ShapeGeometry(sh); front.translate(0, 0, d / 2); G.add(mesh(front, wall));
      if (open) { const ip = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), interior); ip.position.set(0, dh / 2, d / 2 - 6); G.add(ip);
        lamps.push({ p: [x, gy + dh * 0.7, z + d / 2 + 4], c: [1.0, 0.72, 0.4].map(v => v * 900) }); addGlow([x, dh * 0.5, z + d / 2], [1.0, 0.7, 0.35], 70, 0.1); }
      const num = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshStandardMaterial({ map: canvasTex(256, 128, (g, cw, ch) => { g.clearRect(0, 0, cw, ch); g.fillStyle = '#e8e4da'; g.font = 'bold 110px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H' + Math.floor(1 + R() * 8), cw / 2, ch / 2); }), transparent: true, roughness: 0.6 }));
      num.position.set(0, h * 0.8, d / 2 + 0.05); G.add(num);
      for (const s of [-1, 1]) addGlow([x + s * w * 0.42, h * 0.72, z + d / 2 + 0.4], SODIUM, 4, 4);
      addGlow([x, h + 0.6, z], RED, 2, 20, 0.6, x);
    };
    hang(-70, -150, 64, 70, 24, true); hang(-2, -158, 60, 70, 22, false); hang(66, -150, 64, 70, 24, true); hang(-240, -130, 70, 80, 26, true); hang(150, -170, 70, 80, 26, false); hang(-330, -60, 70, 80, 26, false);
  }

  // ---------- containers
  {
    const tex = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.3)'); g.fillStyle = gr; g.fillRect(x, 0, 16, h); }
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 12, w, 12); g.fillStyle = 'rgba(255,255,255,0.85)'; g.font = 'bold 34px Arial'; g.fillText('VSPR', 30, 70); g.font = '20px Arial'; g.fillText('402 771 3', 30, 100);
      for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(60,30,10,${0.04 + 0.1 * R()})`; g.fillRect(R() * w, R() * h, 2 + R() * 10, 6 + R() * 50); } });
    const cols = [0xb5451b, 0x1f5a6e, 0x2d6a4a, 0xc9a227, 0x7b2d26, 0x30405a, 0x9aa0a6, 0x17a398];
    const places = [];
    const stack = (x, z, rot, nx, nz, maxH) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const hh = 1 + Math.floor(R() * maxH); for (let k = 0; k < hh; k++) places.push([x + Math.cos(rot) * i * 6.3 - Math.sin(rot) * j * 2.7, 1.3 + k * 2.6, z + Math.sin(rot) * i * 6.3 + Math.cos(rot) * j * 2.7, rot + (R() - 0.5) * 0.03]); } };
    stack(-66, -22, 0, 4, 3, 3); stack(-96, 8, 0.1, 3, 4, 4); stack(-58, 22, -0.2, 2, 2, 2); stack(96, -44, 0.05, 5, 3, 4); stack(-150, -40, 0, 6, 4, 4);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(6.06, 2.59, 2.44), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.35 }), places.length);
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), col = new THREE.Color();
    places.forEach((p, i) => { m4.compose(new THREE.Vector3(p[0], p[1], p[2]), qq.setFromEuler(new THREE.Euler(0, -p[3], 0)), new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHex(cols[Math.floor(R() * cols.length)]).multiplyScalar(0.7 + 0.5 * R())); });
    im.castShadow = im.receiveShadow = true; group.add(im);
  }

  // ---------- fuel trucks
  const wheelGeo = merge([new THREE.TorusGeometry(0.4, 0.17, 10, 22), cyl(0.3, 0.3, 0.3, {}, 14, 'z')]);
  function truck(x, z, rot, hue = 0xd8d6d0) {
    const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = rot; group.add(G);
    const tankTex = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#c9ced2'; g.fillRect(0, 0, w, h); g.fillStyle = '#c84a16'; g.fillRect(0, h * 0.42, w, h * 0.09); g.fillStyle = '#16202e'; g.fillRect(0, h * 0.52, w, h * 0.025);
      g.fillStyle = '#16202e'; g.font = 'bold 84px Arial'; g.fillText('FUEL 04', 120, h * 0.34); g.font = 'bold 30px Arial'; g.fillText('CRYO PROPELLANT - NO NAKED LIGHTS', 120, h * 0.68);
      g.save(); g.translate(700, h * 0.24); g.rotate(Math.PI / 4); g.fillStyle = '#d8a016'; g.fillRect(-46, -46, 92, 92); g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(-46, -46, 92, 92); g.restore(); g.fillStyle = '#111'; g.font = 'bold 50px Arial'; g.fillText('3', 688, h * 0.28);
      for (const xx of [60, 380, 700, 980]) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(xx, 0, 8, h); } });
    const tank = cyl(1.22, 1.22, 5.6, { p: [-1.3, 2.25, 0] }, 40, 'x');
    G.add(mesh(tank, new THREE.MeshStandardMaterial({ map: tankTex, roughness: 0.28, metalness: 0.85 })));
    G.add(mesh(merge([new THREE.SphereGeometry(1.22, 28, 14).scale(0.35, 1, 1).translate(-4.1, 2.25, 0), new THREE.SphereGeometry(1.22, 28, 14).scale(0.35, 1, 1).translate(1.5, 2.25, 0),
      box(5.2, 0.05, 0.7, { p: [-1.3, 3.5, 0] }), ...[-3.6, -2.4, -1.2, 0, 1.1].map(px => cyl(0.03, 0.03, 0.5, { p: [px, 3.74, 0.33] }, 5, 'y')), box(4.8, 0.04, 0.04, { p: [-1.25, 3.98, 0.33] }),
      cyl(0.32, 0.32, 0.18, { p: [-2.4, 3.56, 0] }, 14, 'y'), cyl(0.32, 0.32, 0.18, { p: [-0.2, 3.56, 0] }, 14, 'y')]), steel));
    G.add(mesh(merge([box(8.6, 0.3, 1.0, { p: [-0.4, 0.95, 0] }), box(6.2, 0.14, 2.3, { p: [-1.3, 1.05, 0] }), box(1.4, 0.9, 2.3, { p: [-3.6, 0.75, 0] }), cyl(0.5, 0.5, 0.36, { p: [-3.9, 1.4, 1.1] }, 16, 'z'),
      ...[[-0.2, 1.24], [-1.0, 1.24], [-2.0, 1.24]].map(([px, pz]) => cyl(0.05, 0.05, 1.1, { p: [px, 1.0, pz] }, 6, 'y')), box(2.3, 0.06, 0.06, { p: [-1.1, 1.5, 1.24] })]), steelDark));
    G.add(mesh(rbox(2.3, 2.1, 2.1, 0.25, { p: [3.35, 2.0, 0], r: [0, Math.PI / 2, 0] }), M.std(hue, 0.42, 0.2)));
    G.add(mesh(merge([box(0.05, 0.85, 1.9, { p: [4.43, 2.45, 0], r: [0, 0, -0.12] }), box(1.0, 0.7, 0.04, { p: [3.5, 2.5, 1.16] }), box(1.0, 0.7, 0.04, { p: [3.5, 2.5, -1.16] })]), glassDark));
    const wh = []; for (const px of [3.3, -2.3, -3.5]) for (const pz of [1.0, -1.0]) wh.push(put(wheelGeo, { p: [px, 0.57, pz] })); G.add(mesh(merge(wh), rubber));
    G.add(mesh(merge([box(0.05, 0.2, 0.34, { p: [4.45, 1.25, 0.75] }), box(0.05, 0.2, 0.34, { p: [4.45, 1.25, -0.75] })]), emWhite, { cast: false }));
    G.add(mesh(merge([box(0.05, 0.16, 0.3, { p: [-4.7, 1.2, 0.85] }), box(0.05, 0.16, 0.3, { p: [-4.7, 1.2, -0.85] })]), emRed, { cast: false }));
    G.add(mesh(cyl(0.1, 0.1, 0.16, { p: [3.3, 3.15, 0] }, 10, 'y'), emAmber, { cast: false }));
    return G;
  }
  const t1 = truck(9, -19.5, 0.08);
  const wp = (G, lx, ly, lz) => { const v = new THREE.Vector3(lx, ly, lz).applyEuler(G.rotation).add(G.position); return [v.x, v.y, v.z]; };
  addGlow(wp(t1, 3.3, 3.25, 0), AMBER, 3.2, 28, 2.2, 0); addGlow(wp(t1, -4.75, 1.2, 0.85), RED, 1.4, 6); addGlow(wp(t1, -4.75, 1.2, -0.85), RED, 1.4, 6);
  // fuel hose from the truck to the craft's left side
  group.add(mesh(tube([[6.3, 1.2, -18.2], [5.6, 0.12, -16.4], [3.2, 0.09, -12.5], [4.6, 0.09, -8], [1.5, 0.09, -5.2], [0.4, 0.5, -3.4], [0.1, 1.25, -2.6]], 0.075, { seg: 80, radial: 8 }), M.std(0x1a1a1c, 0.6)));
  // a second truck moving along the service road
  const t2 = truck(-200, -28, 0, 0xc9a227);
  const t2g = []; for (const [lx, ly, lz, c, s, k] of [[4.5, 1.25, 0.75, WHITE, 3.5, 14], [4.5, 1.25, -0.75, WHITE, 3.5, 14], [3.3, 3.25, 0, AMBER, 3.2, 28]]) { const o = { p: [0, 0, 0], c, size: s, k, blink: c === AMBER ? 2.2 : 0, phase: 0.3, l: [lx, ly, lz] }; glow.push(o); t2g.push(o); }
  anim.push(t => { t2.position.x = -150 + t * 7.5; });

  // ---------- ground power unit, cable, chocks, cones, tool cart, ladder
  {
    const G = new THREE.Group(); G.position.set(-3.5, 0, 9.5); G.rotation.y = 0.5; group.add(G);
    G.add(mesh(rbox(2.4, 1.15, 1.3, 0.08, { p: [0, 0.95, 0] }), yellow));
    G.add(mesh(merge([box(2.5, 0.1, 1.36, { p: [0, 0.35, 0] }), box(0.9, 0.5, 0.04, { p: [-0.5, 1.0, 0.67] }), box(1.4, 0.05, 0.05, { p: [1.9, 0.5, 0] }), ...[[0.8, 0.6], [0.8, -0.6], [-0.8, 0.6], [-0.8, -0.6]].map(([px, pz]) => cyl(0.24, 0.24, 0.16, { p: [px, 0.24, pz] }, 12, 'z'))]), steelDark));
    G.add(mesh(box(0.3, 0.16, 0.02, { p: [0.5, 1.2, 0.67] }), emis(GREEN, 5), { cast: false }));
    addGlow(wp(G, 0.5, 1.2, 0.7), GREEN, 0.9, 4);
    group.add(mesh(tube([[-3.1, 0.6, 8.7], [-2.6, 0.06, 7.6], [-0.8, 0.05, 6.4], [-1.6, 0.05, 4.4], [0.6, 0.05, 2.9], [1.3, 0.4, 1.6], [1.5, 1.05, 0.9]], 0.045, { seg: 70, radial: 7 }), M.std(0xc9641a, 0.6)));
    // chocks at the wheels
    const ch = []; for (const [cx, cz] of [[-1.85, 2.55], [-2.75, 2.55], [-1.85, -2.55], [-2.75, -2.55], [5.8, 0], [4.9, 0]]) ch.push(put(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 3).rotateX(Math.PI / 2), { p: [cx, 0.07, cz], s: [1.2, 1, 1] }));
    group.add(mesh(merge(ch), yellow));
    // traffic cones around the wing tips and nose
    const coneG = merge([new THREE.CylinderGeometry(0.035, 0.15, 0.62, 12).translate(0, 0.33, 0), box(0.38, 0.03, 0.38, { p: [0, 0.015, 0] })]);
    const band = new THREE.CylinderGeometry(0.075, 0.105, 0.16, 12).translate(0, 0.4, 0);
    const cp = [[11.5, 2.2], [11.5, -2.2], [-1, 8.2], [-6.5, 8.6], [-1, -8.2], [-6.5, -8.6], [-11, 3.6], [-11, -3.6], [14.5, 6.5], [17.5, 5.2], [3, 11.5]];
    const ci = new THREE.InstancedMesh(coneG, orange, cp.length), bi = new THREE.InstancedMesh(band, M.std(0xe8e6e0, 0.35), cp.length), mm = new THREE.Matrix4();
    cp.forEach((p, i) => { mm.makeRotationY(R() * 3).setPosition(p[0], 0, p[1]); ci.setMatrixAt(i, mm); bi.setMatrixAt(i, mm); }); ci.castShadow = bi.castShadow = true; ci.receiveShadow = true; group.add(ci, bi);
    // boarding ladder beside the cockpit
    const L = [], lx = 4.3, lz = 2.6;
    for (const s of [-0.28, 0.28]) L.push(box(0.05, 3.3, 0.05, { p: [lx + s, 1.5, lz + 0.55], r: [0.36, 0, 0] }));
    for (let i = 0; i < 9; i++) L.push(box(0.56, 0.035, 0.12, { p: [lx, 0.25 + i * 0.33, lz + 1.07 - i * 0.123] }));
    L.push(box(0.8, 0.05, 0.7, { p: [lx, 3.02, lz - 0.2] }), box(0.04, 0.9, 0.04, { p: [lx - 0.38, 3.5, lz - 0.5] }), box(0.04, 0.9, 0.04, { p: [lx + 0.38, 3.5, lz - 0.5] }), box(0.8, 0.04, 0.04, { p: [lx, 3.94, lz - 0.5] }), box(0.9, 0.06, 1.6, { p: [lx, 0.05, lz + 0.6] }));
    group.add(mesh(merge(L), M.std(0xc9a227, 0.5, 0.4)));
    // tool cart and crates near the tail
    const C = new THREE.Group(); C.position.set(-9.5, 0, 9.2); C.rotation.y = -0.4; group.add(C);
    C.add(mesh(rbox(1.3, 0.8, 0.7, 0.04, { p: [0, 0.75, 0] }), red), mesh(merge([box(1.34, 0.04, 0.74, { p: [0, 1.17, 0] }), ...[[0.5, 0.28], [0.5, -0.28], [-0.5, 0.28], [-0.5, -0.28]].map(([px, pz]) => cyl(0.08, 0.08, 0.05, { p: [px, 0.08, pz] }, 10, 'z')), box(0.4, 0.25, 0.3, { p: [0.2, 1.32, 0.05] }), box(1.1, 0.02, 0.02, { p: [0, 0.6, 0.36] }), box(1.1, 0.02, 0.02, { p: [0, 0.85, 0.36] })]), steelDark));
    group.add(mesh(merge([box(1.2, 0.8, 0.8, { p: [-12.2, 0.4, 10.4], r: [0, 0.3, 0] }), box(0.9, 0.6, 0.7, { p: [-12.1, 1.1, 10.4], r: [0, 0.5, 0] }), box(1.0, 0.7, 1.0, { p: [-13.6, 0.35, 9.3], r: [0, -0.2, 0] })]), navy));
  }

  // ---------- blast deflector fence behind the stand
  {
    const f = []; for (let i = 0; i < 15; i++) { const z = -12.6 + i * 1.8; f.push(box(0.1, 3.4, 0.1, { p: [-26.6, 1.6, z], r: [0, 0, -0.42] }), box(1.9, 0.08, 0.08, { p: [-25.4, 0.04, z] })); }
    for (let k = 0; k < 9; k++) f.push(box(0.03, 0.32, 27, { p: [-25.95 - k * 0.165, 0.3 + k * 0.37, 0], r: [0, 0, 0.08] }));
    group.add(mesh(merge(f), galv));
    const ch = []; for (let i = 0; i < 16; i++) ch.push(box(0.06, 0.5, 1.7, { p: [-27.4, 3.2, -12.6 + i * 1.7] }));
    group.add(mesh(merge(ch.filter((_, i) => i % 2 === 0)), red), mesh(merge(ch.filter((_, i) => i % 2 === 1)), white));
  }

  // ---------- ground crew
  const skin = M.std(0x8a5a44, 0.6), suit = M.std(0x2a3442, 0.75), vestO = M.std(0xe2571a, 0.55), vestY = M.std(0xc9d21a, 0.5), reflective = emis([0.9, 0.95, 1.0], 0.9), helm = M.std(0xe8e6e0, 0.35), boots = M.std(0x0e0e10, 0.6);
  const wandMat = emis(AMBER, 26);
  function person(x, z, rot, { vest = vestO, wands = false, pose = 0 } = {}) {
    const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = rot; group.add(G);
    const limb = (len, r0, r1, mat) => mesh(new THREE.CapsuleGeometry((r0 + r1) / 2, len - r0 - r1, 4, 10).translate(0, -len / 2, 0), mat);
    const legs = [-1, 1].map(s => { const l = new THREE.Group(); l.add(limb(0.46, 0.092, 0.075, suit)); const shin = limb(0.46, 0.072, 0.058, suit); shin.position.y = -0.43; shin.rotation.z = 0.06; l.add(shin); l.position.set(0, 0.9, s * 0.095); l.rotation.z = pose * s * 0.25; G.add(l); l.add(mesh(merge([rbox(0.28, 0.1, 0.115, 0.035, { p: [0.05, -0.855, 0] }), cyl(0.066, 0.07, 0.16, { p: [-0.02, -0.76, 0] }, 10, 'y')]), boots)); return l; });
    // torso lofted through hips, waist, chest, shoulders; vest and reflective bands follow the same section
    const sect = [[0.84, 0.1, 0.16], [0.95, 0.115, 0.175], [1.08, 0.1, 0.15], [1.3, 0.125, 0.185], [1.43, 0.115, 0.215], [1.5, 0.07, 0.11], [1.54, 0.05, 0.06]];
    const body = (rows, grow) => loft(rows.map(([y, dx, dz]) => Array.from({ length: 20 }, (_, i) => { const a = TAU * i / 20, sq = 0.82; const cx = Math.cos(a), sz = Math.sin(a); return [Math.sign(cx) * Math.pow(Math.abs(cx), sq) * (dx + grow) + 0.01, y, Math.sign(sz) * Math.pow(Math.abs(sz), sq) * (dz + grow)]; })), { closed: true });
    const at = y => { for (let i = 0; i < sect.length - 1; i++) if (y <= sect[i + 1][0]) { const k = (y - sect[i][0]) / (sect[i + 1][0] - sect[i][0]); return [y, lerp(sect[i][1], sect[i + 1][1], k), lerp(sect[i][2], sect[i + 1][2], k)]; } return sect[sect.length - 1]; };
    G.add(mesh(body(sect, 0), suit));
    G.add(mesh(body([at(1.0), at(1.08), at(1.2), at(1.3), at(1.43), at(1.47)], 0.012), vest));
    G.add(mesh(merge([body([at(1.12), at(1.17)], 0.018), body([at(1.27), at(1.32)], 0.018), box(0.02, 0.4, 0.035, { p: [0.14, 1.26, 0.07] }), box(0.02, 0.4, 0.035, { p: [0.14, 1.26, -0.07] })]), reflective, { cast: false }));
    G.add(mesh(merge([box(0.05, 0.035, 0.34, { p: [0.11, 0.98, 0] }), box(0.07, 0.1, 0.06, { p: [0.02, 0.96, 0.17] }), box(0.03, 0.09, 0.05, { p: [0.14, 1.36, 0.1] })]), boots));
    G.add(mesh(merge([new THREE.SphereGeometry(0.105, 16, 12).translate(0.01, 1.66, 0), cyl(0.05, 0.055, 0.1, { p: [0, 1.53, 0] }, 8, 'y')]), skin));
    G.add(mesh(merge([new THREE.SphereGeometry(0.125, 16, 10, 0, TAU, 0, Math.PI * 0.52).translate(0, 1.685, 0), box(0.1, 0.02, 0.2, { p: [0.12, 1.7, 0] })]), helm));
    G.add(mesh(merge([cyl(0.05, 0.05, 0.05, { p: [0, 1.66, 0.115] }, 10, 'z'), cyl(0.05, 0.05, 0.05, { p: [0, 1.66, -0.115] }, 10, 'z')]), red));
    const arms = [-1, 1].map(s => { const sh = new THREE.Group(); sh.position.set(0, 1.43, s * 0.24); G.add(sh); sh.add(limb(0.33, 0.066, 0.055, suit), mesh(new THREE.SphereGeometry(0.075, 10, 8).scale(1, 0.9, 1), vest));
      const fore = new THREE.Group(); fore.position.y = -0.3; fore.rotation.z = -0.22; sh.add(fore); sh.userData.fore = fore;
      fore.add(limb(0.3, 0.055, 0.042, suit), mesh(merge([new THREE.SphereGeometry(0.05, 8, 6).scale(0.8, 1.25, 1).translate(0, -0.34, 0), cyl(0.047, 0.05, 0.05, { p: [0, -0.275, 0] }, 8, 'y')]), boots));
      if (wands) fore.add(mesh(cyl(0.02, 0.032, 0.44, { p: [0, -0.62, 0] }, 10, 'y'), wandMat, { cast: false }), mesh(cyl(0.026, 0.026, 0.14, { p: [0, -0.36, 0] }, 8, 'y'), boots));
      sh.rotation.x = s * 0.12; return sh; });
    return { G, arms, legs };
  }
  const marshal = person(17.5, 0.6, Math.PI, { vest: vestY, wands: true });
  const wandGlow = [0, 1].map(() => { const o = { p: [0, 0, 0], c: AMBER, size: 1.5, k: 5, blink: 0, phase: 0 }; glow.push(o); return o; });
  const _v = new THREE.Vector3();
  anim.push(t => { // "hold" signal: both wands raised, crossing slowly overhead
    const s = Math.sin(t * 1.5) * 0.28;
    marshal.arms.forEach((a, i) => { const sd = i ? 1 : -1; a.rotation.set(sd * (2.55 + s), 0, 0.15); a.userData.fore.updateWorldMatrix(true, false); _v.set(0, -0.62, 0).applyMatrix4(a.userData.fore.matrixWorld); wandGlow[i].p = [_v.x, _v.y - gy, _v.z]; });
  });
  const c2 = person(7.2, -16.6, 2.4, {}); c2.arms[0].rotation.z = -0.9; c2.arms[1].rotation.z = -0.5;
  const c3 = person(-4.6, 8.2, -1.1, { vest: vestY }); c3.arms[1].rotation.z = -1.1;
  const c4 = person(3.0, 4.6, -1.9, {}); c4.arms[0].rotation.z = -2.6; c4.arms[1].rotation.z = -0.3;
  const walker = person(-14, 13, 0.2, { vest: vestY, pose: 1 });
  anim.push(t => { walker.G.position.x = -15 + t * 1.3; const ph = t * 5.2; walker.legs.forEach((l, i) => { l.rotation.z = Math.sin(ph + i * Math.PI) * 0.45; }); walker.arms.forEach((a, i) => { a.rotation.z = Math.sin(ph + (1 - i) * Math.PI) * 0.4; }); walker.G.position.y = Math.abs(Math.sin(ph)) * 0.025; });

  // ---------- taxiway and runway lights, distant town
  {
    for (let z = -90; z <= 90; z += 9) { addGlow([58.2, 0.25, z], BLUE, 1.1, 9); addGlow([82, 0.25, z], BLUE, 1.1, 9); }
    for (let z = -86; z <= 86; z += 7) addGlow([70, 0.06, z], GREEN, 0.7, 6);
    for (let x = -52; x <= 44; x += 8) if (Math.abs(x - 2) > 14) addGlow([x, 0.06, 0], GREEN, 0.6, 5);
    for (let i = 0; i < 70; i++) { const x = -900 + i * 30; addGlow([x, 0.4, -420], WHITE, 3, 10); addGlow([x, 0.4, -470], WHITE, 3, 10); if (i % 2 === 0) addGlow([x, 0.3, -445], WHITE, 2, 6); }
    for (let i = 0; i < 24; i++) addGlow([-930 - i * 22, 1 + i * 0.5, -445], WHITE, 5, 30, 1.2, -i * 0.045);
    for (let i = 0; i < 520; i++) { const a = R() * TAU, d = 1500 + R() * 5200; const c = [SODIUM, SODIUM, WHITE, [1.0, 0.75, 0.5], TEAL, RED, [0.6, 0.7, 1.0]][Math.floor(R() * 7)]; addGlow([Math.cos(a) * d, 2 + R() * 40 + (R() < 0.08 ? 60 + R() * 140 : 0), Math.sin(a) * d], c, 10 + R() * 16, 12 + R() * 30, R() < 0.06 ? 0.8 : 0, R() * 9); }
  }

  // ---------- distant hills and skyline silhouettes
  {
    const N = 360, pos = [], idx = [];
    for (let ring = 0; ring < 2; ring++) {
      const base = pos.length / 3, rad = ring ? 11000 : 7000;
      for (let i = 0; i <= N; i++) { const a = TAU * i / N, hgt = (ring ? 520 : 240) * Math.pow(fbm(Math.cos(a) * 2.2 + 5 + ring * 9, Math.sin(a) * 2.2 + 3, 5, 3 + ring), 1.6) * (0.4 + 0.6 * fbm(Math.cos(a) * 9, Math.sin(a) * 9 + ring * 4, 4, 7)) + 30;
        pos.push(Math.cos(a) * rad, -5, Math.sin(a) * rad, Math.cos(a) * rad, hgt, Math.sin(a) * rad); }
      for (let i = 0; i < N; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.028, 0.02, 0.034), side: THREE.DoubleSide, fog: false })));
    // skyline of far port buildings and cranes
    const b = []; for (let i = 0; i < 90; i++) { const a = R() * TAU, d = 900 + R() * 1600, w = 20 + R() * 90, hh = 8 + R() * R() * 70; b.push(box(w, hh, 20 + R() * 60, { p: [Math.cos(a) * d, hh / 2, Math.sin(a) * d], r: [0, R() * 3, 0] })); if (R() < 0.3) b.push(box(2.5, hh + 40 + R() * 40, 2.5, { p: [Math.cos(a) * d, (hh + 60) / 2, Math.sin(a) * d] })); }
    group.add(mesh(merge(b), M.std(0x1c1d22, 0.8), { cast: false }));
  }

  // ---------- glow sprites (halos for every lamp; real lens blur turns the far ones into bokeh)
  const NG = glow.length, gp = new Float32Array(NG * 3), gc = new Float32Array(NG * 3), gs = new Float32Array(NG * 3);
  const writeGlow = () => glow.forEach((o, i) => { gp.set(o.p, i * 3); gc.set([o.c[0] * o.k, o.c[1] * o.k, o.c[2] * o.k], i * 3); gs.set([o.size, o.blink, o.phase], i * 3); });
  writeGlow();
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('color', new THREE.BufferAttribute(gc, 3)); gg.setAttribute('info', new THREE.BufferAttribute(gs, 3));
  const glowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { time: { value: 0 }, viewH: { value: 1350 } },
    vertexShader: `attribute vec3 color; attribute vec3 info; uniform float time, viewH; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        float px = info.x * projectionMatrix[1][1] * viewH * 0.5 / max(-mv.z, 0.1); float k = 1.0;
        if (px < 3.0) { k = px * px / 9.0; px = 3.0; }
        float ph = fract(time * info.y + info.z);
        float b = info.y > 0.0 ? smoothstep(0.82, 0.9, ph) * (1.0 - smoothstep(0.96, 1.0, ph)) : 1.0;
        float fogK = exp(-pow(length(mv.xyz) * 0.00032, 2.0));
        vC = color * k * b * fogK; gl_PointSize = min(px, 420.0); }`,
    fragmentShader: 'varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; float a = pow(1.0 - r, 3.0) * 0.5 + smoothstep(0.22, 0.0, r) * 2.0; gl_FragColor = vec4(vC * a, 1.0); }' });
  const pts = new THREE.Points(gg, glowMat); pts.frustumCulled = false; pts.renderOrder = 50; group.add(pts);

  // lamp fills on the craft itself (no shadows): sodium from the service road
  fills.push({ p: [8, gy + 11, -31], c: SODIUM, i: 2600 }, { p: [-16, gy + 11, -31], c: SODIUM, i: 2200 });

  const t2v = new THREE.Vector3();
  return {
    group, lamps, fills, key: { p: [38, gy + 31.6, 40], c: FLOOD },
    update(t) {
      for (const f of anim) f(t);
      t2g.forEach(o => { t2v.set(...o.l).applyEuler(t2.rotation).add(t2.position); o.p = [t2v.x, t2v.y, t2v.z]; });
      writeGlow(); gg.attributes.position.needsUpdate = true; glowMat.uniforms.time.value = t;
    },
  };
}
