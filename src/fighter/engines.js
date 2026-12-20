// Twin engine nacelles: lofted cowl, intake with lip, vanes and fan, variable
// nozzle petals, afterburner glow and a shock-diamond plume.
import * as THREE from 'three';
import { NAC, NAC_Z, yTop } from './shape.js';
import { Painter } from './painter.js';
import { COL } from './paint_body.js';
import { loft, put, merge, box, cyl, rbox, mesh, M } from '../core/geo.js';
import { rng, TAU, lerp, clamp, sstep } from '../core/util.js';

const SEG = 72;
const CIRC = 4.0; // texture height in metres (around)
function ring(x, scale = 1, dy = 0) {
  const w = NAC.w(x) * scale, h = NAC.h(x) * scale, p = NAC.p(x), yc = NAC.y(x) + dy, out = [];
  for (let j = 0; j < SEG; j++) {
    const a = TAU * j / SEG - Math.PI / 2; // start at the bottom so the seam hides in the wing
    const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), -1 / p);
    out.push([x, yc + s * k * h, c * k * w]);
  }
  return out;
}

function paintNacelle(renderer, side) {
  const P = new Painter(4096, 2048, { x0: NAC.x0, x1: NAC.x1, y0: 0, y1: CIRC }, { base: COL.white, rough: 0.34 });
  const rnd = rng(900 + side);
  P.noise(P.C, { scale: 4, alpha: 0.5, op: 'multiply', seed: 31, lo: 0.9, hi: 1 });
  P.noise(P.R, { scale: 3, alpha: 0.45, op: 'source-over', seed: 33, lo: 0.2, hi: 0.6, tint: [0, 255, 0] });
  const R = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // panels
  const xs = [NAC.x1, 0.2, -0.9, -2.2, -3.6, -5.0, -6.2, -7.15], polys = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const n = 4 + Math.floor(rnd() * 3), off = rnd() * 0.5;
    for (let k = 0; k < n; k++) polys.push(R(xs[i + 1], xs[i], off + CIRC * k / n, off + CIRC * (k + 1) / n), R(xs[i + 1], xs[i], off + CIRC * (k - n) / n, off + CIRC * (k + 1 - n) / n));
  }
  for (const p of polys) P.fill(p, { color: `rgb(${226 + rnd() * 10 | 0},${224 + rnd() * 10 | 0},${218 + rnd() * 10 | 0})`, alpha: 0.9, rough: 0.26 + rnd() * 0.18, roughAlpha: 0.7 });
  // colour: orange intake band, orange ring, black pinstripes
  P.fill(R(0.36, NAC.x1 - 0.06, 0, CIRC), { color: COL.orange, rough: 0.42 });
  P.fill(R(0.3, 0.335, 0, CIRC), { color: COL.ink });
  P.fill(R(-6.35, -6.05, 0, CIRC), { color: COL.orange, rough: 0.42 });
  P.fill(R(-6.0, -5.965, 0, CIRC), { color: COL.ink }); P.fill(R(-6.435, -6.4, 0, CIRC), { color: COL.ink });
  // polished intake lip
  P.fill(R(NAC.x1 - 0.07, NAC.x1, 0, CIRC), { color: '#c7cacd', rough: 0.18, metal: 1 });
  // hot section: bare heat-tinted metal aft
  const g = P.C.createLinearGradient(-7.15, 0, NAC.x0, 0);
  g.addColorStop(0, '#8d8a84'); g.addColorStop(0.25, '#7b6a52'); g.addColorStop(0.5, '#5c4a5c'); g.addColorStop(0.72, '#3f4a66'); g.addColorStop(1, '#2a2725');
  P.C.fillStyle = g; P.C.fillRect(NAC.x0, 0, -7.15 - NAC.x0, CIRC);
  P.R.fillStyle = Painter.rm(0.36, 1); P.R.fillRect(NAC.x0, 0, -7.15 - NAC.x0, CIRC);
  for (let i = 0; i < 500; i++) { const x = lerp(NAC.x0, -7.15, rnd()), y = rnd() * CIRC, l = 0.1 + rnd() * 0.6; P.C.fillStyle = `rgba(${rnd() < 0.5 ? '20,18,18' : '120,90,60'},${0.05 + rnd() * 0.12})`; P.C.fillRect(x - l, y, l, 0.006 + rnd() * 0.03); }
  for (let k = 0; k < 20; k++) { const y = CIRC * k / 20; P.seam([[NAC.x0, y], [-7.15, y]], { width: 0.006, depth: 0.2, grime: 0.6 }); P.rivets([[NAC.x0 + 0.05, y + 0.03], [-7.2, y + 0.03]], { spacing: 0.07, color: '#222' }); }
  for (const x of [-7.15, -7.9, -8.5]) { P.seam([[x, 0], [x, CIRC]], { width: 0.009, depth: 0.25, grime: 0.9 }); P.rivets([[x + 0.03, 0], [x + 0.03, CIRC]], { spacing: 0.045, color: '#222' }); }
  for (const p of polys) { P.seam(p, { close: true, grime: 0.3 + rnd() * 0.5 }); P.rivets(p, { close: true, inset: 0.026, spacing: 0.06 }); }
  // louvres (cooling grilles) on the upper shoulders
  for (const yc of [CIRC * 0.36, CIRC * 0.64]) for (let i = 0; i < 9; i++) {
    const x = -3.0 - i * 0.085; const lp = [[x, yc - 0.16], [x + 0.045, yc - 0.16], [x + 0.045, yc + 0.16], [x, yc + 0.16]];
    P.fill(lp, { color: '#141516', rough: 0.8, height: 0.2 }); P.stroke(lp, { height: 0.66, width: 0.008, close: true, heightAlpha: 0.7 });
  }
  // hatches + caps
  for (const [x, y, w, h] of [[-1.5, CIRC * 0.5, 0.6, 0.3], [-4.3, CIRC * 0.42, 0.5, 0.34], [-0.3, CIRC * 0.62, 0.3, 0.2], [-5.5, CIRC * 0.6, 0.36, 0.24]]) {
    const hp = [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
    P.fill(hp, { color: `rgb(${222 + rnd() * 12 | 0},${220 + rnd() * 12 | 0},${214 + rnd() * 12 | 0})`, rough: 0.4 }); P.seam(hp, { close: true, depth: 0.16, grime: 0.6 }); P.rivets(hp, { close: true, inset: 0.022, spacing: 0.05 });
  }
  // markings (top of nacelle is y = CIRC/2; text reads with nose to the right from the outboard side)
  const out = side > 0 ? CIRC * 0.69 : CIRC * 0.31, mir = side < 0;
  const T = (s, x, y, size, o = {}) => P.text(s, x, y, size, { mirror: side > 0, rot: side > 0 ? 0 : Math.PI, ...o });
  T('VESPER', -1.9, out, 0.2, { color: COL.ink, wear: 0.35, seed: 3 + side });
  T('VX-212', -4.2, out, 0.13, { color: COL.ink, wear: 0.35, seed: 5 + side });
  T('DANGER  JET BLAST', -6.75, CIRC * 0.5, 0.075, { color: COL.red, wear: 0.3, seed: 7 });
  T('NO PUSH', -3.2, CIRC * 0.5 + 0.34 * (side > 0 ? 1 : -1), 0.06, { color: COL.red, wear: 0.3, seed: 9 });
  // red turbine warning line
  P.fill(R(-5.02, -4.985, 0, CIRC), { color: COL.red, alpha: 0.85 });
  // hazard chevrons behind the lip
  { const c = P.C; c.save(); c.beginPath(); c.rect(0.12, 0, 0.15, CIRC); c.clip(); c.fillStyle = COL.yellow; c.fillRect(0.12, 0, 0.15, CIRC); c.strokeStyle = '#17181a'; c.lineWidth = 0.05; for (let y = -0.4; y < CIRC + 0.4; y += 0.14) { c.beginPath(); c.moveTo(0.05, y); c.lineTo(0.34, y + 0.29); c.stroke(); } c.restore(); }
  // wear: chips at the lip, streaks aft, soot at the tail
  for (let i = 0; i < 700; i++) { const x = NAC.x1 - 0.07 - Math.pow(rnd(), 3) * 0.5, y = rnd() * CIRC, s = 0.002 + rnd() * rnd() * 0.012; const pts = []; for (let k = 0; k < 6; k++) { const a = TAU * k / 6; pts.push([x + Math.cos(a) * s * (1 + rnd() * 2), y + Math.sin(a) * s * (0.5 + rnd())]); } const m = rnd() < 0.4; P.fill(pts, { color: m ? COL.metal : COL.primer, rough: m ? 0.3 : 0.6, metal: m ? 0.9 : 0, height: 0.46 }); }
  for (let i = 0; i < 900; i++) { const x0 = lerp(NAC.x0, NAC.x1, rnd()), y = rnd() * CIRC, len = 0.15 + rnd() * rnd() * 1.4; const gr = P.C.createLinearGradient(x0, 0, x0 - len, 0); gr.addColorStop(0, `rgba(46,42,36,${0.04 + rnd() * 0.12})`); gr.addColorStop(1, 'rgba(46,42,36,0)'); P.C.fillStyle = gr; P.C.beginPath(); P.C.ellipse(x0 - len / 2, y, len / 2, 0.004 + rnd() * 0.02, 0, 0, TAU); P.C.fill(); }
  const sg = P.C.createLinearGradient(-6.4, 0, -7.3, 0); sg.addColorStop(0, 'rgba(30,26,22,0)'); sg.addColorStop(1, 'rgba(30,26,22,0.5)'); P.C.fillStyle = sg; P.C.fillRect(-7.3, 0, 0.9, CIRC);
  P.noise(P.C, { scale: 6, alpha: 0.3, op: 'multiply', seed: 41 + side, lo: 0.86, hi: 1, stretch: [3, 1] });
  return P.bake(renderer, { normalStrength: 2.6 });
}

function petalGeo(len, w0, w1, th) {
  // tapered curved plate, hinge at origin, extending along -x; heat-tinted toward the tip
  const nx = 10, nz = 8, pos = [], col = [], idx = [];
  const tintAt = u => { const a = [0.62, 0.56, 0.48], b = [0.42, 0.33, 0.44], c = [0.2, 0.26, 0.42], d = [0.09, 0.085, 0.085]; const k = u * 3, i = Math.min(2, Math.floor(k)), f = k - i, A = [a, b, c, d][i], B = [a, b, c, d][i + 1]; return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f]; };
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const u = i / nx, v = j / nz - 0.5, w = lerp(w0, w1, u);
      const rib = Math.abs(v) < 0.14 ? 0.006 : 0, edge = Math.abs(v) > 0.44 ? -th * 0.6 : 0;
      const y = (side > 0 ? th + rib + edge : 0) - v * v * w * 0.35;
      pos.push(-u * len, y, v * w);
      const t = tintAt(u), sh = Math.abs(v) > 0.44 ? 0.55 : 1; col.push(t[0] * sh, t[1] * sh, t[2] * sh);
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = base + i * (nz + 1) + j, b = a + 1, c = a + nz + 1, d = c + 1; if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function burnerTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  const rg = g.createRadialGradient(256, 256, 10, 256, 256, 256);
  rg.addColorStop(0, '#fff6e0'); rg.addColorStop(0.25, '#ffc070'); rg.addColorStop(0.55, '#e0531a'); rg.addColorStop(0.85, '#5a1206'); rg.addColorStop(1, '#120302');
  g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(10,4,2,0.85)'; g.lineWidth = 9;
  for (const r of [70, 128, 190]) { g.beginPath(); g.arc(256, 256, r, 0, TAU); g.stroke(); }
  g.lineWidth = 7; for (let i = 0; i < 16; i++) { const a = TAU * i / 16; g.beginPath(); g.moveTo(256 + Math.cos(a) * 60, 256 + Math.sin(a) * 60); g.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250); g.stroke(); }
  g.fillStyle = '#0c0504'; g.beginPath(); g.arc(256, 256, 44, 0, TAU); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const PLUME_VERT = `uniform float shell; varying vec3 vP; varying vec3 vN; varying vec3 vV; varying float vU;
  void main(){
    vec3 p = position; float u = clamp(-p.x, 0.0, 1.0); vU = u;
    // tapering jet with a slight bulge at each shock cell
    float r = mix(1.0, 0.34, u) * (1.0 + 0.1 * cos(u * 6.2832 * 5.2 + 3.1416) * exp(-u * 3.0));
    p.yz *= r;
    vP = p; vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const PLUME_FRAG = `uniform float thr, time, shell; varying vec3 vP; varying vec3 vN; varying vec3 vV; varying float vU;
  void main(){
    float u = vU;
    float facing = abs(dot(normalize(vN), normalize(vV)));
    float rim = pow(facing, mix(1.2, 2.6, shell));
    // shock diamonds: bright cells that fade down the jet
    float cell = 0.5 + 0.5 * cos(u * 6.2832 * 5.2);
    float dia = pow(cell, 4.0) * exp(-u * 3.6) * smoothstep(0.0, 0.05, u);
    float fall = pow(1.0 - u, 2.2) * smoothstep(0.0, mix(0.14, 0.03, shell), u);
    float fl = 0.92 + 0.08 * sin(time * 71.0 + u * 30.0) * sin(time * 113.0);
    vec3 halo = vec3(0.16, 0.3, 1.0);                 // outer shell: blue-violet
    vec3 core = mix(vec3(0.5, 0.7, 1.0), vec3(1.0, 0.5, 0.18), smoothstep(0.25, 1.0, u));
    vec3 c = mix(halo * 0.55, core * 1.1, shell) * fall + vec3(1.0, 0.86, 0.7) * dia * (0.6 + 1.6 * shell);
    float k = smoothstep(0.25, 1.0, thr);
    gl_FragColor = vec4(c * rim * fl * k * k * 1.15, 1.0);
  }`;

export function build(renderer, api) {
  const g = new THREE.Group(); g.name = 'engines'; api.group.add(g);
  const xs = []; for (let i = 0; i <= 90; i++) xs.push(lerp(NAC.x1 - 0.1, NAC.x0, i / 90));
  const nozzles = [];
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.36, metalness: 1, side: THREE.DoubleSide });
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x1a1817, roughness: 0.6, metalness: 0.9, side: THREE.DoubleSide, emissive: 0xff6a1e, emissiveIntensity: 0 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: burnerTexture() });
  const ductMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.5, metalness: 0.9, side: THREE.DoubleSide });
  const fanMat = M.std(0x6f7377, 0.32, 1), lipMat = M.std(0xc9ccd0, 0.16, 1);
  const linerTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ffb060'); gr.addColorStop(0.3, '#c8400e'); gr.addColorStop(0.7, '#3a0c04'); gr.addColorStop(1, '#000000'); x.fillStyle = gr; x.fillRect(0, 0, 64, 256); x.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 16; i++) x.fillRect(i * 4, 0, 1, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const NP = 18, PL = 0.86;
  const pg = petalGeo(PL, TAU * 0.5 / NP * 0.9, TAU * 0.36 / NP * 0.86, 0.02);
  const ig = petalGeo(PL * 0.92, TAU * 0.43 / NP * 1.2, TAU * 0.34 / NP * 1.2, 0.012);

  for (const side of [1, -1]) {
    const eg = new THREE.Group(); eg.position.z = side * NAC_Z; g.add(eg);
    const tex = paintNacelle(renderer, side);
    // cowl with a rolled lip at the intake
    const rings = [];
    rings.push(ring(NAC.x1 - 0.34, 0.9), ring(NAC.x1 - 0.1, 0.905), ring(NAC.x1 - 0.035, 0.925), ring(NAC.x1 - 0.008, 0.955), ring(NAC.x1, 0.978), ring(NAC.x1 - 0.012, 0.995), ring(NAC.x1 - 0.05, 1.0));
    for (const x of xs) rings.push(ring(x));
    const uvFn = (i, j, n, m) => { const x = rings[i][0][0]; return [(x - NAC.x0) / (NAC.x1 - NAC.x0), (side > 0 ? j / (m - 1) : 1 - j / (m - 1))]; };
    const cowl = mesh(loft(rings, { closed: true, flip: true, uvFn }), new THREE.MeshPhysicalMaterial({ map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.ormMap, metalnessMap: tex.ormMap, roughness: 1, metalness: 1, clearcoat: 0.5, clearcoatRoughness: 0.14 }));
    eg.add(cowl);
    // intake duct, vanes, fan
    const duct = [ring(NAC.x1 - 0.3, 0.9), ring(NAC.x1 - 1.2, 0.86), ring(NAC.x1 - 2.3, 0.8)];
    eg.add(mesh(loft(duct, { closed: true, flip: false }), ductMat, { cast: false }));
    const fx = NAC.x1 - 2.2, fy = NAC.y(fx), fr = NAC.w(fx) * 0.8, fan = [];
    for (let i = 0; i < 26; i++) fan.push(put(new THREE.BoxGeometry(0.012, fr * 0.72, 0.11), { p: [0, fr * 0.6, 0], r: [0, 0.6, 0] }).applyMatrix4(new THREE.Matrix4().makeRotationX(TAU * i / 26)));
    fan.push(put(new THREE.SphereGeometry(fr * 0.3, 20, 14), { s: [1.5, 1, 1] }), cyl(fr, fr, 0.02, { p: [-0.12, 0, 0] }, 40));
    const fanM = mesh(merge(fan), fanMat, { cast: false }); fanM.position.set(fx, fy, 0); eg.add(fanM);
    const vx = NAC.x1 - 0.55, vy = NAC.y(vx), vh = NAC.h(vx) * 0.9, vw = NAC.w(vx) * 0.9, vanes = [];
    for (const k of [-0.5, 0, 0.5]) vanes.push(rbox(0.5, vh * 1.8 * Math.sqrt(1 - k * k * 0.9), 0.012, 0.004, { p: [vx - 0.1, vy, k * vw] }));
    vanes.push(rbox(0.4, 0.016, vw * 1.9, 0.005, { p: [vx - 0.12, vy, 0] }));
    eg.add(mesh(merge(vanes), M.std(0x3a3c3f, 0.35, 0.9)));
    // boundary-layer diverter and splitter plate under the intake
    const wy = yTop(NAC.x1 - 0.4, side * NAC_Z);
    eg.add(mesh(merge([rbox(1.0, 0.02, 1.0, 0.006, { p: [NAC.x1 - 0.2, NAC.y(NAC.x1) - NAC.h(NAC.x1) - 0.012, 0] }), rbox(0.9, Math.max(0.03, NAC.y(NAC.x1) - NAC.h(NAC.x1) - wy), 0.28, 0.01, { p: [NAC.x1 - 0.55, (NAC.y(NAC.x1) - NAC.h(NAC.x1) + wy) / 2 - 0.01, 0] })]), M.std(0xd9d7d1, 0.4, 0.1)));
    // nozzle
    const nx = NAC.x0 + 0.02, ny = NAC.y(nx), r0 = NAC.w(nx);
    const hingeRing = mesh(new THREE.TorusGeometry(r0 - 0.005, 0.026, 10, 48).rotateY(Math.PI / 2), M.std(0x34312f, 0.4, 1)); hingeRing.position.set(nx, ny, 0); eg.add(hingeRing);
    const outerP = new THREE.InstancedMesh(pg, petalMat, NP), innerP = new THREE.InstancedMesh(ig, innerMat, NP);
    outerP.castShadow = innerP.castShadow = true; outerP.receiveShadow = true;
    eg.add(outerP, innerP);
    // liner, flame holder, turbine face
    const linerMat = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.55, metalness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: linerTex, emissiveIntensity: 0 });
    const liner = mesh(cyl(r0 * 0.86, r0 * 0.9, 1.3, { p: [nx + 0.65, ny, 0] }, 40, 'x', true), linerMat, { cast: false });
    const fh = [];
    for (const rr of [0.2, 0.3]) fh.push(new THREE.TorusGeometry(rr, 0.014, 6, 40).rotateY(Math.PI / 2).translate(nx + 0.75, ny, 0));
    for (let i = 0; i < 12; i++) fh.push(put(new THREE.BoxGeometry(0.02, 0.36, 0.014), { p: [0, 0.2, 0] }).applyMatrix4(new THREE.Matrix4().makeRotationX(TAU * i / 12)).translate(nx + 0.75, ny, 0));
    fh.push(put(new THREE.ConeGeometry(0.13, 0.4, 20), { p: [nx + 1.0, ny, 0], r: [0, 0, Math.PI / 2] }));
    const holder = mesh(merge(fh), new THREE.MeshStandardMaterial({ color: 0x241f1c, roughness: 0.5, metalness: 1, emissive: 0xff7a2a, emissiveIntensity: 0 }), { cast: false });
    const back = mesh(new THREE.CircleGeometry(r0 * 0.88, 40).rotateY(-Math.PI / 2), glowMat.clone(), { cast: false, recv: false }); back.position.set(nx + 1.3, ny, 0);
    eg.add(liner, holder, back);
    // plume shells
    const shells = [];
    for (const [k, sh] of [[1, 0], [0.62, 0.5], [0.32, 1]]) {
      const geo = new THREE.CylinderGeometry(1, 1, 1, 40, 32, true); geo.rotateZ(Math.PI / 2); geo.translate(-0.5, 0, 0);
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: PLUME_VERT, fragmentShader: PLUME_FRAG, uniforms: { thr: { value: 0 }, time: { value: 0 }, len: { value: 1 }, shell: { value: sh } }, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide }));
      m.userData.k = k; m.position.set(nx - PL * 0.9, ny, 0); m.frustumCulled = false; eg.add(m); shells.push(m);
    }
    const light = new THREE.PointLight(0xff9a50, 0, 9, 2); light.position.set(nx - 1.2, ny, 0); eg.add(light);
    nozzles.push({ outerP, innerP, nx, ny, r0, innerMat, linerMat, holder, back, shells, light });
  }
  const dm = new THREE.Object3D();
  function update(t, { throttle = 0.3 } = {}) {
    const thr = clamp(throttle), open = sstep(0.55, 1, thr) * 0.75 + (1 - sstep(0, 0.5, thr)) * 0.25;
    for (const n of nozzles) {
      const rExit = n.r0 * lerp(0.6, 0.98, open);
      const ang = Math.asin(clamp((n.r0 - rExit) / PL, -1, 1));
      for (let i = 0; i < NP; i++) {
        const a = TAU * i / NP;
        for (const [im, rr, extra] of [[n.outerP, n.r0 + 0.004, 0], [n.innerP, n.r0 - 0.035, 0.02]]) {
          dm.position.set(n.nx, n.ny, 0); dm.rotation.set(0, 0, 0); dm.updateMatrix();
          const m = new THREE.Matrix4().makeRotationX(a + (im === n.innerP ? TAU / NP / 2 : 0));
          const loc = new THREE.Matrix4().makeTranslation(0, rr, 0).multiply(new THREE.Matrix4().makeRotationZ(ang + extra));
          im.setMatrixAt(i, dm.matrix.clone().multiply(m).multiply(loc));
        }
      }
      n.outerP.instanceMatrix.needsUpdate = true; n.innerP.instanceMatrix.needsUpdate = true;
      const heat = thr * thr;
      n.innerMat.emissiveIntensity = heat * 0.04; n.linerMat.emissiveIntensity = 0.1 + heat * 3.0;
      n.holder.material.emissiveIntensity = 0.15 + heat * 3.5;
      n.back.material.color.setScalar(0.03 + heat * 1.5);
      for (const s of n.shells) {
        const L = (1.2 + 5.2 * thr) * (0.75 + 0.25 * s.userData.k), R = rExit * s.userData.k * 0.96;
        s.scale.set(L, R, R); s.material.uniforms.thr.value = thr; s.material.uniforms.time.value = t; s.material.uniforms.len.value = 1;
      }
      n.light.intensity = heat * 25;
    }
  }
  update(0, { throttle: api.throttle });
  return { update };
}
