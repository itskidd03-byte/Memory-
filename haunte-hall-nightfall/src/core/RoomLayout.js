/**
 * RoomLayout.js — pure slot math for Expansion Gear (5× build spots).
 * The room walls stay the same; the floor grid becomes 10 columns × rows.
 */
export function expansionSlotPositions(room, base = room?.slots?.length || 0) {
  const total = base * 5;
  if (!room || !total) return [];
  const cols = 10;
  const rows = Math.ceil(total / cols) + 1;
  const w = room.maxX - room.minX;
  const d = room.maxZ - room.minZ;
  const mx = Math.min(0.85, w * 0.09);
  const mz = Math.min(0.85, d * 0.09);
  const door = room.door || { x: (room.minX + room.maxX) / 2, z: room.minZ };
  const slots = [];
  for (let j = 0; j < rows && slots.length < total; j++) {
    for (let i = 0; i < cols && slots.length < total; i++) {
      const x = room.minX + mx + (w - mx * 2) * ((i + 0.5) / cols);
      const z = room.minZ + mz + (d - mz * 2) * ((j + 0.5) / rows);
      // Keep the doorway approach clear.
      if (Math.abs(x - door.x) < 1.25 && Math.abs(z - door.z) < 1.6) continue;
      slots.push({ x, z });
    }
  }
  return slots;
}
