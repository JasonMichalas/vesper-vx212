// The playable fight inside the ice-ring scene: same lighting, dust, glitter, flare and ice as the film shot,
// with the player's fighter, hostile drones, shootable ice bergs and the explosion system on top.
import { create as combat } from './combat.js';
import { create as ice } from './asteroids.js';
export async function create(ctx) {
  const base = await ice(ctx);
  base.external = true;
  const st = await combat({ ...ctx, base, cfg: { rocks: true, noDrones: true, allies: 2, capital: false, ice: base.ice, belt: base.belt, satellites: base.tumGroup, solids: base.heroes.map(h => h.mesh), orbit: [330, 1100], planet: false, floor: -1e9, center: [-450, 26, -700], radius: 1300, start: [-450, 185, -560], yaw: Math.PI / 2 } });
  const u = st.update; st.update = t => { base.focus.copy(st.state.pos); u(t); };
  return st;
}
