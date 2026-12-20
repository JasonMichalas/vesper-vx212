// Combat inside one of the film's environments: ?arena=spaceport|orbit|... (the game's launch act is the spaceport).
import { create as combat } from './combat.js';

const ARENAS = {
  spaceport: { mod: () => import('./spaceport.js'), view: 'wide', cfg: { takeoff: true, handoffY: 700, rocks: false, planet: false, floor: -2.4, center: [300, 320, 0], radius: 1700, start: [0, 0, 0] } },
};
export async function create(ctx) {
  const name = ctx.q.get('arena') || 'spaceport', a = ARENAS[name];
  const base = await (await a.mod()).create(ctx);
  if (base.setView) base.setView(a.view);
  return combat({ ...ctx, base, cfg: a.cfg });
}
