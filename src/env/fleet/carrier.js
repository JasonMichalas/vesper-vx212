// Assembles the carrier: materials, static hull, instanced greebles, markings.
import * as THREE from 'three';
import { plated, Inst, PAL } from './kit.js';
import { hullTile, deckTile, greebleTile, macroGrid, markAtlas } from './textures.js';
import { buildHull } from './hull.js';
import { YARD, hullRule, defineYardProtos, buildYard } from './yard.js';

function cullMarks(g, maxX) {
  const P = g.attributes.position.array, keep = [];
  for (let t = 0; t < P.length / 9; t++) if (Math.max(P[t * 9], P[t * 9 + 3], P[t * 9 + 6]) <= maxX) keep.push(t);
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) { const n = a.itemSize * 3, arr = new Float32Array(keep.length * n); keep.forEach((t, i) => arr.set(a.array.subarray(t * n, t * n + n), i * n)); out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize)); }
  return out;
}

export function makeMaterials(renderer, q) {
  const res = +(q?.get('ftex') || 2048);
  const hullT = hullTile(renderer, res), deckT = deckTile(renderer, res), grbT = greebleTile(renderer, 1024);
  const macro = macroGrid(77), macroPlain = macroGrid(91, { accents: false });
  const atlas = markAtlas(+(q?.get("atlas") || 4096));
  const mats = {
    hull: plated(hullT, { tile: 32, macro, macroK: 0.8 }),
    wall: plated(hullT, { tile: 32, macro, macroK: 0.32 }),
    frame: plated(grbT, { tile: 4, macro: macroPlain, macroK: 0.3, extra: { side: THREE.DoubleSide } }),
    dock: plated(grbT, { tile: 6, macro: macroPlain, macroK: 0.4, extra: { side: THREE.DoubleSide } }),
    deck: plated(deckT, { tile: 16, macro: macroPlain, macroK: 0.45 }),
    paint: plated(grbT, { tile: 4, macro: macroPlain, macroK: 0.35 }),
    steel: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.34, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    mark: new THREE.MeshStandardMaterial({ defines: { STANDARD: '', IBL_DIFFUSE: '0.05' }, map: atlas.tex, vertexColors: true, transparent: true, alphaTest: 0.04, depthWrite: false, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  };
  return { mats, atlas, tex: { hullT, deckT, grbT, macro } };
}

export async function buildCarrier(renderer, q, kit) {
  const group = new THREE.Group(); group.name = 'carrier';
  const { mats, atlas } = kit;
  const hull = buildHull({ deckX1: YARD.XD });
  hull.cull(hullRule);
  mats.hull.side = THREE.DoubleSide; mats.wall.side = THREE.DoubleSide;
  const inst = new Inst();
  let extra = null, yard = null;
  if (!q?.has('nogreeble')) {
    const { defineProtos } = await import('./greebles.js');
    const { layout } = await import('./layout.js');
    defineProtos(inst);
    inst.filter = m => m.elements[12] <= YARD.XD - 0.4;
    extra = layout({ inst, hull, atlas });
    inst.filter = null;
    extra.marks = cullMarks(extra.marks, YARD.XD);
    extra.beacons = extra.beacons.filter(b => b.p[0] <= YARD.XD && b.p[0] > -405);
    defineYardProtos(inst);
    yard = buildYard({ inst, bag: hull, atlas });
    extra.beacons.push(...yard.beacons);
  }
  hull.meshes(mats, group);
  inst.build(mats, group);
  if (extra?.marks) { const m = new THREE.Mesh(extra.marks, mats.mark); m.receiveShadow = true; m.renderOrder = 2; m.name = 'marks'; group.add(m); }
  const stats = { staticTris: hull.tris(), ...inst.count() };
  return { group, mats, stats, extra, yard };
}
