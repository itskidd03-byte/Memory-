/**
 * Nav.js — tile grid navigation for the dorm.
 * Collision and line of sight use the same grid, so AI can never see
 * or walk through walls. Paths are smoothed to avoid blocky movement.
 */
import { TILE } from '../core/Assets.js';

export const idx = (x, z, w) => z * w + x;

export function solidTile(grid, tx, tz) {
  if (tx < 0 || tz < 0 || tx >= grid.w || tz >= grid.h) return true;
  return grid.solid[idx(tx, tz, grid.w)] === 1;
}

export function solidAtWorld(grid, x, z) {
  return solidTile(grid, Math.floor(x / TILE), Math.floor(z / TILE));
}

/** Line of sight between two world points, blocked by solid tiles. */
export function lineOfSight(grid, ax, az, bx, bz, extraBlock = null) {
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.001) return true;
  const steps = Math.ceil(len / 0.45);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + dx * t;
    const z = az + dz * t;
    const tx = Math.floor(x / TILE);
    const tz = Math.floor(z / TILE);
    if (solidTile(grid, tx, tz)) return false;
    if (extraBlock && extraBlock(tx, tz)) return false;
  }
  return true;
}

/** Find the closest walkable tile to a world position. */
export function nearestOpenTile(grid, x, z, isBlocked = null) {
  let tx = Math.floor(x / TILE);
  let tz = Math.floor(z / TILE);
  if (!solidTile(grid, tx, tz) && !(isBlocked && isBlocked(tx, tz))) return { tx, tz };
  for (let r = 1; r <= 8; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = tx + dx, nz = tz + dz;
        if (solidTile(grid, nx, nz)) continue;
        if (isBlocked && isBlocked(nx, nz)) continue;
        return { tx: nx, tz: nz };
      }
    }
  }
  return null;
}

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]
];

/**
 * A* on the tile grid. Returns a smoothed list of world waypoints,
 * or null when the goal is unreachable.
 */
export function findPath(grid, from, to, isBlocked, maxNodes = 6000) {
  const sx = Math.floor(from.x / TILE);
  const sz = Math.floor(from.z / TILE);
  const gx = Math.floor(to.x / TILE);
  const gz = Math.floor(to.z / TILE);
  if (sx === gx && sz === gz) return [{ x: to.x, z: to.z }];

  const blocked = (tx, tz) => solidTile(grid, tx, tz) || (isBlocked ? isBlocked(tx, tz) : false);
  let start = { tx: sx, tz: sz };
  if (blocked(sx, sz)) {
    const near = nearestOpenTile(grid, from.x, from.z, isBlocked);
    if (!near) return null;
    start = near;
  }
  let goal = { tx: gx, tz: gz };
  if (blocked(gx, gz)) {
    const near = nearestOpenTile(grid, to.x, to.z, isBlocked);
    if (!near) return null;
    goal = near;
  }

  const w = grid.w;
  const size = grid.w * grid.h;
  const gScore = new Float32Array(size).fill(Infinity);
  const fScore = new Float32Array(size).fill(Infinity);
  const came = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const open = [];
  const startI = idx(start.tx, start.tz, w);
  const goalI = idx(goal.tx, goal.tz, w);
  gScore[startI] = 0;
  fScore[startI] = Math.hypot(goal.tx - start.tx, goal.tz - start.tz);
  open.push({ i: startI, x: start.tx, z: start.tz, f: fScore[startI] });

  let expanded = 0;
  while (open.length && expanded < maxNodes) {
    // linear pop is fine for our grid sizes (< 3000 tiles)
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[best].f) best = i;
    const cur = open.splice(best, 1)[0];
    if (cur.i === goalI) return rebuild(came, cur.i, w, to);
    if (closed[cur.i]) continue;
    closed[cur.i] = 1;
    expanded++;
    for (const [dx, dz, cost] of DIRS) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (blocked(nx, nz)) continue;
      if (dx !== 0 && dz !== 0) {
        if (blocked(cur.x + dx, cur.z) || blocked(cur.x, cur.z + dz)) continue;
      }
      const ni = idx(nx, nz, w);
      if (closed[ni]) continue;
      const ng = gScore[cur.i] + cost;
      if (ng < gScore[ni]) {
        came[ni] = cur.i;
        gScore[ni] = ng;
        const h = Math.hypot(goal.tx - nx, goal.tz - nz);
        fScore[ni] = ng + h;
        open.push({ i: ni, x: nx, z: nz, f: fScore[ni] });
      }
    }
  }
  return null;
}

function rebuild(came, endI, w, exactGoal) {
  const path = [];
  let cur = endI;
  let guard = 0;
  while (cur !== -1 && guard++ < 5000) {
    const tx = cur % w;
    const tz = Math.floor(cur / w);
    path.push({ x: (tx + 0.5) * TILE, z: (tz + 0.5) * TILE, tx, tz });
    cur = came[cur];
  }
  path.reverse();
  if (path.length) path[path.length - 1] = { ...path[path.length - 1], x: exactGoal.x, z: exactGoal.z };
  return smooth(path);
}

/** Drop duplicate waypoints. The A* path is already corner-safe. */
function smooth(path) {
  const out = [];
  for (const p of path) {
    const last = out[out.length - 1];
    if (last && last.tx === p.tx && last.tz === p.tz && p !== path[path.length - 1]) continue;
    out.push(p);
  }
  return out.length ? out : path;
}
