/**
 * Gladiator mode data: arena geometry constants, wave rules, six NPC fighters,
 * room expansion tiers, starting bonus and rewards. Pure data so tests can read it.
 */

export const GLADIATOR_MAP = {
  id: 'arena', name: 'The Crimson Colosseum', desc: 'A stone dome arena with a player quarter and an enemy quarter on opposite sides.',
  difficulty: 3, roomsPerSide: 1, nights: 20,
  palette: { fog: '#240a0c', floor: '#2a2326', floor2: '#3a2a2e', wall: '#3d3438', trim: '#6a2830', accent: '#d8a13a' },
  monsterPool: []
};

export const STANDARD_MAX_WAVES = 20;
export const GLADIATOR_PREP_SECONDS = 5;

/** Arena world layout. The arena is a circle at the center; rooms sit on opposite sides. */
export const ARENA = {
  centerX: 48, centerZ: 48, radius: 22, floorRadius: 21.6,
  gateHalf: 1.8,
  playerMinX: 14, playerMaxX: 25, roomHalf: 5,
  enemyMinX: 71, enemyMaxX: 82,
  playerSpawn: { x: 21, z: 48 },
  enemySpawn: { x: 77, z: 48 },
  gateWest: { x: 25, z: 48 }, gateEast: { x: 71, z: 48 },
  arenaWest: { x: 30, z: 48 }, arenaEast: { x: 66, z: 48 }
};

export const GLADIATOR_VARIANTS = {
  standard: { id: 'standard', name: 'STANDARD GLADIATOR', desc: 'Fight through 20 waves. Wave 1-4: one enemy. Wave 5-9: two. Wave 10-20: three. Enemies grow stronger every wave.' },
  endless: { id: 'endless', name: 'ENDLESS GLADIATOR', desc: 'Fight until you fall. Wave 1-4: one enemy. Wave 5-9: two. Wave 10 onward: three. Records save to your profile.' }
};

/** Number of simultaneous NPCs for a wave. */
export function gladiatorWaveCount(wave, variant = 'standard') {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  if (w <= 4) return 1;
  if (w <= 9) return 2;
  return 3;
}

/** Enemy scaling for a wave. Health and damage rise faster after wave 10. */
export function gladiatorWaveScale(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  const after = Math.max(0, w - 10);
  const hp = 1 + 0.15 * (w - 1) + 0.012 * (w - 1) ** 2 + 0.015 * after ** 2;
  const damage = 1 + 0.085 * (w - 1) + 0.006 * (w - 1) ** 2 + 0.008 * after ** 2;
  const armor = Math.min(0.42, 0.012 * (w - 1));
  const speed = Math.min(1.38, 1 + 0.0075 * (w - 1));
  return { hp, damage, armor, speed };
}

/** Wave clear reward: cash, research and ore. Every fifth wave gives a milestone bonus. */
export function gladiatorWaveReward(wave, variant = 'standard') {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  const milestone = w % 5 === 0;
  const cash = 80 + w * 22 + (milestone ? 150 + w * 10 : 0);
  const research = 8 + w * 3 + (milestone ? 20 : 0);
  const ore = 4 + Math.floor(w * 0.7) + (milestone ? 4 : 0);
  return { cash, research, ore, milestone };
}

/** Reward for each defeated gladiator. */
export function gladiatorKillReward(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return { cash: 18 + w * 4, research: 2 + Math.floor(w / 2), ore: w % 2 === 0 ? 1 : 0 };
}

/** Six enemy archetypes: different looks, weapons, melee/ranged styles and dodge habits. */
export const GLADIATOR_ENEMIES = [
  {
    id: 'legionnaire', name: 'Iron Legionnaire', role: 'Melee', style: 'melee',
    desc: 'Shield and short sword. Steady pressure with a quick sidestep.',
    hp: 92, damage: 13, armor: 0.12, speed: 3.3, attackRange: 2.15, attackCooldown: 1.25,
    windup: 0.34, dodgeChance: 0.2, dodgeCooldown: 2.8, strafe: 0.55, scale: 1.0,
    colors: { armor: '#6a2a2e', trim: '#c9a24a', cloth: '#3a1418', skin: '#b98763', glow: '#ff7a45', metal: '#8d949c' },
    mesh: 'legionnaire'
  },
  {
    id: 'duelist', name: 'Crimson Duelist', role: 'Melee', style: 'melee',
    desc: 'Fast twin blades. Dodges often and strikes in quick pairs.',
    hp: 72, damage: 10, armor: 0.04, speed: 4.35, attackRange: 1.95, attackCooldown: 0.8,
    windup: 0.22, dodgeChance: 0.55, dodgeCooldown: 1.9, strafe: 1.0, scale: 0.94,
    colors: { armor: '#7a1f2a', trim: '#e8c86a', cloth: '#2a0f14', skin: '#c99b76', glow: '#ff4a4a', metal: '#d8dde0' },
    mesh: 'duelist'
  },
  {
    id: 'brute', name: 'Dome Brute', role: 'Melee', style: 'brute',
    desc: 'Heavy armor and a great maul. Slow, but one hit hurts.',
    hp: 190, damage: 24, armor: 0.26, speed: 2.4, attackRange: 2.5, attackCooldown: 1.75,
    windup: 0.55, dodgeChance: 0, dodgeCooldown: 4, strafe: 0.15, scale: 1.28,
    colors: { armor: '#3d3338', trim: '#9a6a2a', cloth: '#1e1416', skin: '#9a6f52', glow: '#ff9a3d', metal: '#6a7178' },
    mesh: 'brute'
  },
  {
    id: 'spearman', name: 'Arena Spearman', role: 'Melee', style: 'spear',
    desc: 'Very long reach. Keeps you at the tip of a spear.',
    hp: 110, damage: 15, armor: 0.1, speed: 3.15, attackRange: 3.25, attackCooldown: 1.45,
    windup: 0.38, dodgeChance: 0.25, dodgeCooldown: 2.6, strafe: 0.65, scale: 1.02,
    colors: { armor: '#4a3a2a', trim: '#c9a24a', cloth: '#2c2016', skin: '#b98763', glow: '#ffb347', metal: '#aab4c0' },
    mesh: 'spearman'
  },
  {
    id: 'crossbow', name: 'Dome Crossbowman', role: 'Ranged', style: 'ranged',
    desc: 'Fires iron bolts from range and retreats when you get close.',
    hp: 78, damage: 12, armor: 0.06, speed: 3.0, attackRange: 13, attackCooldown: 2.0,
    windup: 0.5, dodgeChance: 0.3, dodgeCooldown: 2.5, strafe: 0.9, scale: 0.98,
    projectile: 'bolt', projectileSpeed: 17,
    colors: { armor: '#3a3a4a', trim: '#b8a0ff', cloth: '#1c1c26', skin: '#b98763', glow: '#9fc8ff', metal: '#8d949c' },
    mesh: 'crossbow'
  },
  {
    id: 'pyromancer', name: 'Ash Pyromancer', role: 'Ranged', style: 'ranged',
    desc: 'Hurls burning ash orbs that explode on impact.',
    hp: 84, damage: 15, armor: 0.05, speed: 2.9, attackRange: 11, attackCooldown: 2.4,
    windup: 0.62, dodgeChance: 0.35, dodgeCooldown: 2.4, strafe: 1.0, scale: 1.0,
    projectile: 'fire', projectileSpeed: 13, splash: 1.7,
    colors: { armor: '#4a1c18', trim: '#ff8a3d', cloth: '#24100d', skin: '#7a5a48', glow: '#ff6a2a', metal: '#5a3a2a' },
    mesh: 'pyromancer'
  }
];

export const GLADIATOR_ENEMY_BY_ID = Object.fromEntries(GLADIATOR_ENEMIES.map((e) => [e.id, e]));

const EARLY_POOL = ['legionnaire', 'duelist'];
const MID_POOL = ['legionnaire', 'duelist', 'crossbow', 'spearman'];
const LATE_POOL = ['legionnaire', 'duelist', 'brute', 'spearman', 'crossbow', 'pyromancer'];

/** Enemy pool grows with the wave. Wave 10 always includes at least one ranged fighter. */
export function gladiatorEnemyPool(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  if (w <= 1) return ['legionnaire'];
  if (w <= 3) return EARLY_POOL;
  if (w <= 5) return ['legionnaire', 'duelist', 'crossbow'];
  if (w <= 9) return MID_POOL;
  return LATE_POOL;
}

/** Pick enemy definitions for one wave. Every champion wave adds one elite enemy. */
export function pickGladiatorDefs(wave, count, variant = 'standard') {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  const n = Math.max(1, Math.floor(Number(count) || gladiatorWaveCount(w, variant)));
  const pool = gladiatorEnemyPool(w);
  const out = [];
  const baseOffset = (w * 3 + (variant === 'endless' ? 1 : 0)) % pool.length;
  // High waves replace later slots with tougher archetypes, but keep a mix.
  for (let i = 0; i < n; i++) {
    let id = pool[(baseOffset + i) % pool.length];
    if (w >= 10 && i === 0) id = ['brute', 'pyromancer', 'crossbow'][w % 3];
    if (w >= 10 && i === 1) id = (id === 'brute' || id === 'crossbow') ? 'crossbow' : 'spearman';
    if (w >= 12 && i === 2) id = ['brute', 'pyromancer', 'crossbow', 'duelist'][(w + 1) % 4];
    out.push(GLADIATOR_ENEMY_BY_ID[id] || GLADIATOR_ENEMIES[0]);
  }
  return out;
}

/** Enemy room grows more visible props and red light as waves are cleared. */
export function gladiatorEnemyRoomTier(highestWave) {
  const w = Math.max(1, Math.floor(Number(highestWave) || 1));
  return Math.max(1, Math.min(4, 1 + Math.floor(w / 5)));
}

/** Fixed slot positions per room tier. New slots append outward. Existing slots never move. */
const SLOT_GROUPS = [
  [[21.0, 44.6], [21.0, 51.4], [18.0, 45.2], [18.0, 50.8], [15.2, 48]],
  [[19.2, 43.1], [19.2, 52.9], [15.4, 44.8], [15.4, 51.2], [12.4, 48], [12.4, 45.2]],
  [[17.0, 41.4], [17.0, 54.6], [13.2, 43.2], [9.4, 48], [12.4, 51.2], [9.6, 44.6], [9.6, 51.4]],
  [[15.0, 39.4], [15.0, 56.6], [11.2, 41.2], [11.2, 54.8], [7.4, 44.4], [7.4, 51.6], [4.4, 48], [7.4, 48]]
];

/** Room expansion tiers. Each tier widens the 3D room, adds slots, storage and production efficiency. */
export const GLADIATOR_ROOM_LEVELS = [
  {
    level: 0, name: 'Stone Cell', minX: 14, maxX: 25, minZ: 43, maxZ: 53,
    storage: 80, efficiency: 1.0, incomeMult: 1.0, slots: SLOT_GROUPS[0],
    unlocks: ['healthStation', 'oreMiningStation', 'generator'],
    cost: null, benefit: 'Base room. Health Station, Ore Mining Station and Generator.'
  },
  {
    level: 1, name: 'Training Hall', minX: 10, maxX: 25, minZ: 41, maxZ: 55,
    storage: 220, efficiency: 1.15, incomeMult: 1.1, slots: [...SLOT_GROUPS[0], ...SLOT_GROUPS[1]],
    unlocks: ['researchStation'],
    cost: { cash: 420, ore: 10 }, benefit: '+6 build slots, unlocks Research Station, +140 ore storage, +15% production.'
  },
  {
    level: 2, name: 'War Quarters', minX: 6, maxX: 25, minZ: 39, maxZ: 57,
    storage: 520, efficiency: 1.32, incomeMult: 1.2, slots: [...SLOT_GROUPS[0], ...SLOT_GROUPS[1], ...SLOT_GROUPS[2]],
    unlocks: ['academy'],
    cost: { cash: 1200, ore: 36 }, benefit: '+7 build slots, unlocks the Academy, +300 ore storage, +32% production.'
  },
  {
    level: 3, name: 'Grand Ludus', minX: 2, maxX: 25, minZ: 37, maxZ: 59,
    storage: 1200, efficiency: 1.55, incomeMult: 1.35, slots: [...SLOT_GROUPS[0], ...SLOT_GROUPS[1], ...SLOT_GROUPS[2], ...SLOT_GROUPS[3]],
    unlocks: [],
    cost: { cash: 3200, ore: 110 }, benefit: '+8 build slots, +680 ore storage, +55% production.'
  }
];

export function gladiatorRoomDef(level = 0) {
  const lv = Math.max(0, Math.min(GLADIATOR_ROOM_LEVELS.length - 1, Math.floor(Number(level) || 0)));
  return GLADIATOR_ROOM_LEVELS[lv];
}

export function gladiatorRoomCost(level = 0) {
  const cur = gladiatorRoomDef(level);
  return GLADIATOR_ROOM_LEVELS.find((r) => r.level === cur.level + 1)?.cost || null;
}

export const GLADIATOR_STRUCTURES = ['healthStation', 'oreMiningStation', 'generator', 'researchStation', 'academy'];

/** Structures available in Gladiator mode. Higher room tiers unlock Research Station and Academy. */
export function gladiatorCanBuild(kind, roomLevel = 0) {
  if (!GLADIATOR_STRUCTURES.includes(kind)) return false;
  if (GLADIATOR_STRUCTURES.indexOf(kind) < 3) return true;
  const lv = gladiatorRoomDef(roomLevel).level;
  return GLADIATOR_ROOM_LEVELS.some((r) => r.level <= lv && r.unlocks.includes(kind));
}

export function gladiatorStructureLock(kind, roomLevel = 0) {
  if (!GLADIATOR_STRUCTURES.includes(kind)) return 'Not buildable in Gladiator mode';
  if (gladiatorCanBuild(kind, roomLevel)) return null;
  const lv = gladiatorRoomDef(roomLevel).level;
  const need = GLADIATOR_ROOM_LEVELS.find((r) => r.level > lv && r.unlocks.includes(kind));
  return need ? `Expand room to ${need.name}: ${need.cost.cash} cash + ${need.cost.ore} ore` : 'Locked';
}

/** Starting cash: 500 base plus 25% of existing bank savings. Bank savings are not drained. */
export function gladiatorStartBonus(save) {
  const base = 500;
  let bank = 0;
  try {
    const carry = save?.carryCurrency?.();
    bank = Math.max(0, Math.floor(Number(carry?.cash) || 0));
  } catch { bank = 0; }
  const pct = 0.25;
  const bankBonus = Math.min(5000, Math.floor(bank * pct));
  return {
    base, bank, pct, bankBonus, total: base + bankBonus,
    note: `Starting cash: ${base} base + ${bankBonus} bank bonus (${Math.round(pct * 100)}% of ${bank} saved cash; savings stay in the bank)`
  };
}

export const GLADIATOR_DEFAULT_SAVE = {
  version: 1,
  roomLevel: 0,
  ore: 0,
  enemyRoomTier: 1,
  structures: [],
  highestWave: 0,
  standardBest: 0,
  endlessBest: 0,
  totalKills: 0,
  totalRuns: 0,
  wins: 0,
  cashEarned: 0,
  researchEarned: 0,
  oreEarned: 0,
  generatorCapacity: 0,
  pendingResearch: 0,
  lastBonus: null,
  lastVariant: 'standard',
  records: {
    standard: { bestWave: 0, kills: 0, cashEarned: 0, runs: 0, wins: 0 },
    endless: { bestWave: 0, kills: 0, cashEarned: 0, runs: 0, wins: 0 }
  }
};
