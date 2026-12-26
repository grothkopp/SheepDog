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
    // fetching one after another from the edge of a big flock can go on for ever: after a while drive on with the rest
    const t = (mem.t = (mem.t || 0) + 1);
    if (!mem.best || strays.length < mem.best.n || Math.abs(main.n - mem.best.m) > 6) mem.best = { n: strays.length, m: main.n, t };
    if (t - mem.best.t > 30 * 60 && main.n > 5) { mem.on = t + 30 * 25; mem.best = null; }
    if (pick && !(mem.on > t) && !(land.goalDist(pick.x, pick.z) < goalD - 25 && main.n > 5)) { tgt = pick; dest = [main.x, main.z]; mem.pick = pick; }
  }
  drive(dog, tgt, dest, flock, land, mem);
  return undefined;
}

/** Walk up behind a bunch and push it towards dest, or along the way to the goal. */
function drive(dog, tgt, dest, flock, land, mem) {
  const out = {};
  let dx, dz;
  // drive along the walkable way; from far apart use the flow field of the goal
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
  const ax = tgt.x - (dx / l) * back, az = tgt.z - (dz / l) * back;
  // running to and fro in a corner, such as inside a ruin: take the open way out before trying again
  if (!mem.din || Math.hypot(dog.x - mem.din.x, dog.z - mem.din.z) > 7 || Math.hypot(ax - dog.x, az - dog.z) < 6) mem.din = { x: dog.x, z: dog.z, n: 0 };
  if (++mem.din.n > 200) {
    let x = dog.x, z = dog.z;
    for (let k = 0; k < 4; k++) { if (!land.goalDir(x, z, out)) break; x += out.x; z += out.z; }
    if (x === dog.x && z === dog.z) { const a = Math.floor(mem.din.n / 50) * 2.4; x += Math.cos(a) * 3; z += Math.sin(a) * 3; } // no way for sheep in here: try all sides
    dog.go(x + (x - dog.x), z + (z - dog.z), true);
    return;
  }
  dog.go(ax, az, true);
}

/** The second dog: fetches small bunches the player is not looking after, and otherwise stays close. */
export function helper(dog, flock, land, lead, mem) {
  mem.t = (mem.t || 0) + 1;
  const small = flock.groups.filter((g) => g.n <= 8), big = flock.groups.filter((g) => g.n > 8);
  let pick = null, bd = Infinity;
  if (big.length) for (const g of small) {
    if (Math.hypot(g.x - lead.x, g.z - lead.z) < 13 + g.r) continue; // that one is taken
    if (mem.skip && mem.t < mem.skip.t && Math.hypot(g.x - mem.skip.x, g.z - mem.skip.z) < 9) continue;
    const d = Math.hypot(g.x - dog.x, g.z - dog.z) - (mem.last && Math.hypot(g.x - mem.last.x, g.z - mem.last.z) < 8 ? 25 : 0);
    if (d < bd) { bd = d; pick = g; }
  }
  if (pick) {
    if (!mem.last || Math.hypot(pick.x - mem.last.x, pick.z - mem.last.z) > 3) { mem.last = { x: pick.x, z: pick.z }; mem.since = mem.t; }
    if (mem.t - mem.since > 60 * 14) { mem.skip = { x: pick.x, z: pick.z, t: mem.t + 60 * 40 }; mem.since = mem.t; } // no luck there, try later
    const to = big.reduce((a, b) => (Math.hypot(a.x - pick.x, a.z - pick.z) < Math.hypot(b.x - pick.x, b.z - pick.z) ? a : b));
    drive(dog, pick, [to.x, to.z], flock, land, mem);
    return;
  }
  mem.last = null;
  // nothing to do: lie down near the other dog, on the side away from the flock
  const m = flock.main, d = Math.hypot(lead.x - dog.x, lead.z - dog.z), ax = lead.x - m.x, az = lead.z - m.z, l = Math.hypot(ax, az) || 1;
  if (d > 30 || (mem.come && d > 12)) { mem.come = true; dog.go(lead.x + (ax / l) * 7 - (az / l) * 5, lead.z + (az / l) * 7 + (ax / l) * 5, true); }
  else { mem.come = false; dog.release(); dog.target = null; }
}
