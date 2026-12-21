/**
 * MonsterBrain.js — pure helpers for monster AI that learns a player's defenses.
 * Monsters score each room by door health, live defenses and what they remember
 * from earlier attacks (failed assaults, broken doors, smashed structures).
 */

export const DEFENSE_THREAT = {
  turret: 3, missile: 4.5, impaler: 4.5, electricTrap: 2, slowTrap: 1.2, alarm: 1,
  barricade: 0.8, repairStation: 2, medStation: 0.6, camera: 0.5, expand: 0.5,
  heavyTurret: 4, longshotTurret: 4.5, arcTrap: 2.5, plasmaTrap: 2.5,
  thermalCamera: 0.7, radarSensor: 0.7, guardHelper: 3, assaultHelper: 3.5, armory: 1,
  motionSensor: 0.6, strobeLight: 1.5, camera: 0.5, alarm: 1
};

const LOOT_KINDS = ['generator', 'copperOre', 'silverOre', 'goldOre', 'crystalOre'];

/** Live defence value of a room from its built structures. */
export function liveDefense(room) {
  let threat = 0, loot = 0, count = 0;
  for (const s of room?.structures || []) {
    if (s.dead || !s.built) continue;
    count++;
    threat += DEFENSE_THREAT[s.kind] || DEFENSE_THREAT[s.def?.behavior] || 0;
    if (LOOT_KINDS.includes(s.kind)) loot += 1.4;
  }
  return { threat, loot, count };
}

/** Higher score = a room the monster more wants to attack next. */
export function scoreRoom(room, intel = {}, ctx = {}) {
  const door = room?.door || {};
  const maxHp = door.maxHp || 1;
  const frac = Math.max(0, Math.min(1, (door.hp ?? maxHp) / maxHp));
  let score = 10;
  score += (1 - frac) * 14;                          // weak or damaged door
  if (door.broken) score += 18;                      // open way in
  score += Math.min(10, (intel.breaks || 0) * 3.5);  // doors it broke before
  score += Math.min(5, (intel.smash || 0) * 1.8);    // defences it smashed before
  score -= Math.min(12, intel.threat || 0);          // pain remembered there
  score -= Math.min(12, (intel.fails || 0) * 1.1);   // failed assaults
  score -= Math.min(14, (ctx.threat || 0) * 1.5);    // live turrets, traps, alarms
  score += Math.min(4, ctx.loot || 0);               // generators and ores are juicy
  if (ctx.isPlayerRoom) score += 2.5;                // it knows where you live
  if (room?.owner && room.owner !== 'player') score += 1.5;
  if (room?.trait === 'rich') score += 1;
  if (room?.trait === 'quiet' && room?.owner !== 'player') score -= 1.5;
  score += ((ctx.random || Math.random)() - 0.5) * 4;
  return score;
}

/** Pick the best room to walk to and try. */
export function pickAssaultRoom(rooms, intelFor, ctx = {}) {
  let best = null, bestScore = -Infinity;
  for (const room of rooms || []) {
    if (!room?.door) continue;
    const live = liveDefense(room);
    const s = scoreRoom(room, intelFor(room), {
      ...ctx,
      threat: live.threat,
      loot: live.loot
    });
    if (s > bestScore) { bestScore = s; best = room; }
  }
  return best;
}
