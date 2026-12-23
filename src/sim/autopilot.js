// A simple shepherd: gathers strays, then drives the flock home. Used by the tests to prove
// every level can be finished, and by the title screen to give the dog something to do.
import { Land } from '../world/land.js';

const o = {};
function clear(land, ax, az, bx, bz) {
  const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 0.7);
  for (let i = 1; i < n; i++) if (Land.field(land.sheepField, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, o).d < 0.6) return false;
  return true;
}

export function autopilot(dog, flock, land, mem = {}) {
  const left = flock.sheep.filter((s) => !s.home);
  if (!left.length) return dog.release();
  const main = flock.main, out = {};
  // farthest bunch that is not with the others; near ones first
  const strays = flock.groups.slice(1);
  let tgt = main, dest = null;
  const goalD = land.goalDist(main.x, main.z);
  if (strays.length) {
    let bd = Infinity, pick = null;
    for (const g of strays) {
      const d = Math.hypot(g.x - main.x, g.z - main.z) + (mem.pick && Math.hypot(g.x - mem.pick.x, g.z - mem.pick.z) < 8 ? -15 : 0);
      if (d < bd) { bd = d; pick = g; }
    }
    // take strays to the flock when they are not already on the way to the goal
    if (pick && !(land.goalDist(pick.x, pick.z) < goalD - 25 && main.n > 5)) { tgt = pick; dest = [main.x, main.z]; mem.pick = pick; }
  }
  // drive along the walkable way; from far apart use the flow field of the goal
  let dx, dz;
  if (dest && Math.hypot(dest[0] - tgt.x, dest[1] - tgt.z) < 45 && clear(land, tgt.x, tgt.z, ...dest)) {
    dx = dest[0] - tgt.x; dz = dest[1] - tgt.z;
  } else {
    // look a few steps ahead along the flow for a stable heading
    let x = tgt.x, z = tgt.z;
    if (!Number.isFinite(land.goalDist(x, z))) { const s = flock.sheep[tgt.m[0]]; x = s.x; z = s.z; }
    for (let k = 0; k < 7; k++) { if (!land.goalDir(x, z, out)) break; x += out.x; z += out.z; }
    dx = x - tgt.x; dz = z - tgt.z;
  }
  const l = Math.hypot(dx, dz) || 1;
  // swing round behind them first, then walk up on them
  const bx = dog.x - tgt.x, bz = dog.z - tgt.z, bl = Math.hypot(bx, bz) || 1;
  const behind = -(bx * dx + bz * dz) / (bl * l) > 0.8;
  // nobody moving? step closer, as anyone would
  if (!mem.at || Math.hypot(tgt.x - mem.at.x, tgt.z - mem.at.z) > 2) mem.at = { x: tgt.x, z: tgt.z, n: 0 };
  mem.at.n++;
  const back = (Math.min(tgt.r, 13) + (behind ? 0.5 : 5)) * (behind ? Math.max(0.35, 1 - Math.max(0, mem.at.n - 90) / 200) : 1);
  dog.go(tgt.x - (dx / l) * back, tgt.z - (dz / l) * back, true);
  return undefined;
}
