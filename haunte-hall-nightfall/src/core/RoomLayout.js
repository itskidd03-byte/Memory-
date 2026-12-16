/**
 * RoomLayout.js — pure slot math for bedrooms and Expansion Gear.
 * Expansion Gear doubles the room depth outward and doubles the number of
 * build spots. The original half keeps the same clean grid; the new half
 * mirrors it, so structures stay where they stand and new slots are roomy.
 */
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

/** Grid for a rectangle of one room half. */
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
 * Expansion slots for an enlarged room (depth already doubled).
 * Returns exactly 2× the base spots. The half next to the door comes first,
 * so its spots match the original room. The outer half comes second.
 */
export function expansionSlotPositions(room) {
  if (!room) return [];
  const cols = room.cols || 5;
  const rows = room.rows || 2;
  const w = room.maxX - room.minX;
  const halfD = (room.maxZ - room.minZ) / 2;
  if (w <= 0 || halfD <= 0) return [];
  const doorNearMax = room.door?.side === 'south'
    || (room.door && Math.abs(room.door.z - room.maxZ) < Math.abs(room.door.z - room.minZ));
  const halves = doorNearMax
    ? [{ z0: room.minZ + halfD }, { z0: room.minZ }]
    : [{ z0: room.minZ }, { z0: room.minZ + halfD }];
  const out = [];
  for (const h of halves) out.push(...gridIn(room.minX, h.z0, w, halfD, cols, rows));
  return out;
}
