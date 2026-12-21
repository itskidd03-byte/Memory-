/**
 * RoomLayout.js — pure slot math for bedrooms and Expansion Gear, plus
 * helpers for rooms that share a wall.
 * Each Expansion Gear adds one outer bay behind the room, repeating the same
 * clean grid. The bay next to the door comes first, so built structures stay
 * where they stand and new slots match the old spacing.
 */
export const MAX_EXPANSIONS = 3;
const TILE_SIZE = 2;

const SLOT_X = {
  4: [0.14, 0.38, 0.62, 0.86],
  5: [0.11, 0.305, 0.5, 0.695, 0.89],
  6: [0.09, 0.254, 0.418, 0.582, 0.746, 0.91],
  7: [0.075, 0.217, 0.358, 0.5, 0.642, 0.783, 0.925]
};
const SLOT_Z = {
  2: [0.3, 0.7],
  3: [0.21, 0.5, 0.79],
  4: [0.16, 0.387, 0.613, 0.84]
};

/** Grid for a rectangle of one room band. */
function gridIn(x0, z0, w, d, cols, rows) {
  const xs = SLOT_X[cols] || SLOT_X[5];
  const zs = SLOT_Z[rows] || SLOT_Z[2];
  const out = [];
  for (const fz of zs) {
    for (const fx of xs) out.push({ x: x0 + w * fx, z: z0 + d * fz });
  }
  return out;
}

/** Base build spots for a room, matching MapBuilder's layout. */
export function slotGridPositions(room) {
  if (!room) return [];
  const w = room.maxX - room.minX;
  const d = room.maxZ - room.minZ;
  return gridIn(room.minX, room.minZ, w, d, room.cols || 5, room.rows || 2);
}

/**
 * Expansion slots for an enlarged room. Returns one band of spots per bay:
 * base spots × (1 + number of expansions). The band next to the door comes
 * first, so its spots match the original room. Outer bays come after it.
 */
export function expansionSlotPositions(room) {
  if (!room) return [];
  const cols = room.cols || 5;
  const rows = room.rows || 2;
  const w = room.maxX - room.minX;
  const totalD = room.maxZ - room.minZ;
  if (w <= 0 || totalD <= 0) return [];
  const bandD = room.depthTiles
    ? room.depthTiles * TILE_SIZE
    : totalD / Math.max(2, 1 + (Number(room.expandLevel) || 1));
  if (bandD <= 0) return [];
  const bands = Math.max(1, Math.round(totalD / bandD));
  const doorNearMax = room.door?.side === 'south'
    || (room.door && Math.abs(room.door.z - room.maxZ) < Math.abs(room.door.z - room.minZ));
  const out = [];
  for (let i = 0; i < bands; i++) {
    const z0 = doorNearMax ? room.maxZ - (i + 1) * bandD : room.minZ + i * bandD;
    out.push(...gridIn(room.minX, z0, w, bandD, cols, rows));
  }
  return out;
}

/** True when two rooms sit side by side and share a wall (one wall tile between them). */
export function roomsTouchWalls(a, b) {
  if (!a || !b || a === b) return false;
  if (![a.x0, a.x1, a.z0, a.z1, b.x0, b.x1, b.z0, b.z1].every(Number.isFinite)) return false;
  const overlap = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  if (overlap < 0) return false;
  return b.x0 === a.x1 + 2 || a.x0 === b.x1 + 2;
}

/** The wall tile between two touching rooms, plus its middle row. */
export function adjoiningWallTile(a, b) {
  if (!roomsTouchWalls(a, b)) return null;
  const left = b.x0 === a.x1 + 2 ? a : b;
  const right = left === a ? b : a;
  const tx = left.x1 + 1;
  const tz = Math.floor((Math.max(left.z0, right.z0) + Math.min(left.z1, right.z1)) / 2);
  return { tx, tz };
}

/**
 * The two corners of the original room band that are furthest from the door.
 * Expansion bays sit behind the room, so these corners never move.
 */
export function originalBackCornerSlots(room) {
  if (!room) return [];
  const cols = room.cols || 5;
  const rows = room.rows || 2;
  const w = room.maxX - room.minX;
  const totalD = room.maxZ - room.minZ;
  if (!(w > 0) || !(totalD > 0)) return [];
  const bandD = room.depthTiles
    ? room.depthTiles * TILE_SIZE
    : totalD / Math.max(2, 1 + (Number(room.expandLevel) || 1));
  if (!(bandD > 0)) return [];
  const doorNearMax = room.door?.side === 'south'
    || (room.door && Math.abs(room.door.z - room.maxZ) < Math.abs(room.door.z - room.minZ));
  const bandZ0 = doorNearMax ? room.maxZ - bandD : room.minZ;
  const xs = SLOT_X[cols] || SLOT_X[5];
  const zs = SLOT_Z[rows] || SLOT_Z[2];
  const zf = doorNearMax ? zs[0] : zs[zs.length - 1];
  const z = bandZ0 + bandD * zf;
  return [
    { x: room.minX + w * xs[0], z },
    { x: room.minX + w * xs[xs.length - 1], z }
  ];
}

/** The four corner build spots of a room, using the outer corners so expansion bays count. */
export function roomCornerSlots(room) {
  const slots = Array.isArray(room?.slots) && room.slots.length ? room.slots : slotGridPositions(room);
  if (!slots || slots.length < 4) return [];
  const xs = slots.map((s) => s.x), zs = slots.map((s) => s.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const near = (tx, tz) => {
    let best = null, bd = Infinity;
    for (const s of slots) {
      const d = (s.x - tx) ** 2 + (s.z - tz) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  };
  const out = [];
  for (const [x, z] of [[minX, minZ], [minX, maxZ], [maxX, minZ], [maxX, maxZ]]) {
    const s = near(x, z);
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/**
 * Corner spots of every room band: the base room and each expansion bay.
 * A Health Station placed in a corner before the room was expanded still counts.
 */
export function roomBandCornerSlots(room) {
  const slots = Array.isArray(room?.slots) && room.slots.length ? room.slots : slotGridPositions(room);
  if (!slots || slots.length < 4) return [];
  const perBand = Math.max(4, Math.round((Number(room?.cols) || 5) * (Number(room?.rows) || 2)));
  if (!perBand || slots.length % perBand !== 0) return roomCornerSlots(room);
  const out = [];
  for (let start = 0; start < slots.length; start += perBand) {
    const band = slots.slice(start, start + perBand);
    if (band.length < 4) break;
    const xs = band.map((s) => s.x), zs = band.map((s) => s.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    for (const [tx, tz] of [[minX, minZ], [minX, maxZ], [maxX, minZ], [maxX, maxZ]]) {
      let best = null, bd = Infinity;
      for (const s of band) {
        const d = (s.x - tx) ** 2 + (s.z - tz) ** 2;
        if (d < bd) { bd = d; best = s; }
      }
      if (best && !out.includes(best)) out.push(best);
    }
  }
  return out;
}

/**
 * Bram's secret computer setup: a built level-1 Health Station in a room corner
 * (the room or any expansion bay) and a built level-1 Solar Crown in the same
 * room. Any level-up breaks it.
 */
export function hasBramComputerSetup(room) {
  if (!room?.structures) return false;
  const corners = roomBandCornerSlots(room);
  if (!corners.length) return false;
  const live = room.structures.filter((s) => s && s.built && !s.dead && s.slot);
  const inCorner = (s) => corners.some((c) => c === s.slot || (Math.abs(c.x - s.slot.x) < 0.6 && Math.abs(c.z - s.slot.z) < 0.6));
  const station = live.find((s) => s.kind === 'healthStation' && Math.max(1, Number(s.level) || 1) === 1 && inCorner(s));
  if (!station) return false;
  return live.some((s) => s.kind === 'mythicSolarCrown' && Math.max(1, Number(s.level) || 1) === 1);
}

/** True when a built camera and motion sensor sit in the two original back corners. */
export function hasSecurityCorners(room) {
  const corners = originalBackCornerSlots(room);
  if (corners.length !== 2 || !room?.structures) return false;
  const at = (kind, p) => room.structures.some((s) => s
    && s.kind === kind && s.built && !s.dead && s.slot
    && Math.abs(s.slot.x - p.x) < 0.6 && Math.abs(s.slot.z - p.z) < 0.6);
  return (at('camera', corners[0]) && at('motionSensor', corners[1]))
    || (at('motionSensor', corners[0]) && at('camera', corners[1]));
}
