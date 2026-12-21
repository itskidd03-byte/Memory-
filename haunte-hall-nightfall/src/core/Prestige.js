/**
 * Prestige.js — permanent prestige progression, ability mastery and the five
 * mythic reward sets (one ability, one weapon and one turret per set).
 * This module has no imports so content, save, combat and UI can share it.
 */

/** Research needed for one prestige. 10 trillion. */
export const PRESTIGE_COST = 10_000_000_000_000;
/** Base-stat and character buff per prestige level. */
export const PRESTIGE_STEP = 0.10;
/** Highest level for one ability duration or cooldown upgrade track. */
export const PRESTIGE_ABILITY_MAX = 10;
/** Echo cost of the first ability upgrade. Later levels cost more. */
export const PRESTIGE_UPGRADE_BASE_COST = 1200;
export const PRESTIGE_UPGRADE_COST_GROWTH = 1.6;
/** Highest prestige that unlocks a new mythic set. Higher prestiges keep store, stat, damage and money growth. */
export const PRESTIGE_REWARD_CAP = 5;

export const PRESTIGE_WEAPON_IDS = ['mythicSoulReaver', 'mythicNebulaRepeater', 'mythicDragonfall', 'mythicAbyssRequiem', 'mythicGenesisEdge'];
export const PRESTIGE_TURRET_IDS = ['mythicAetherSpire', 'mythicVoidBastion', 'mythicSolarCrown', 'mythicAbyssObelisk', 'mythicGenesisNexus'];
export const PRESTIGE_ABILITY_IDS = ['mythicSoulNova', 'mythicChronoDominion', 'mythicBloodAscension', 'mythicAbyssalCollapse', 'mythicGenesisMiracle'];

export const MYTHIC_ABILITIES = {
  mythicSoulNova: {
    id: 'mythicSoulNova', name: 'Soul Nova', icon: '✺', cooldown: 80, rarity: 'mythic', mythic: true, prestigeReq: 1,
    desc: 'Mythic ability. Blasts every monster within 18 m for heavy damage, stuns them for 4s and restores 35% of your health.'
  },
  mythicChronoDominion: {
    id: 'mythicChronoDominion', name: 'Chrono Dominion', icon: '◷', cooldown: 100, rarity: 'mythic', mythic: true, prestigeReq: 2,
    desc: 'Mythic ability. Freezes every monster for 6s, slows them by 98% for 10s and cuts other ability cooldowns by 15s.'
  },
  mythicBloodAscension: {
    id: 'mythicBloodAscension', name: 'Blood Ascension', icon: '✹', cooldown: 110, rarity: 'mythic', mythic: true, prestigeReq: 3,
    desc: 'Mythic ability. Quadruples all your damage for 15s and makes you invulnerable for 5s.'
  },
  mythicAbyssalCollapse: {
    id: 'mythicAbyssalCollapse', name: 'Abyssal Collapse', icon: '◈', cooldown: 120, rarity: 'mythic', mythic: true, prestigeReq: 4,
    desc: 'Mythic ability. Pulls every monster within 22 m toward you, deals huge damage, stuns them for 4s and marks them for +100% damage.'
  },
  mythicGenesisMiracle: {
    id: 'mythicGenesisMiracle', name: 'Genesis Miracle', icon: '✦', cooldown: 140, rarity: 'mythic', mythic: true, prestigeReq: 5,
    desc: 'Mythic ability. Fully heals you, repairs every door and structure, grants invulnerability for 6s and burns all monsters for massive damage.'
  }
};

export const MYTHIC_WEAPONS = {
  mythicSoulReaver: {
    id: 'mythicSoulReaver', name: 'Soul Reaver', icon: '⚔', kind: 'melee', tier: 'legendary', rarity: 'mythic', prestigeReq: 1,
    desc: 'Mythic melee weapon. A soul-drinking blade with colossal damage and wide reach.',
    damage: 28, reach: 4.2, cooldown: 0.22, swing: 0.18, color: '#8fe8ff'
  },
  mythicNebulaRepeater: {
    id: 'mythicNebulaRepeater', name: 'Nebula Repeater', icon: '✦', kind: 'gun', tier: 'legendary', rarity: 'mythic', prestigeReq: 2,
    desc: 'Mythic gun. Fires a triple star-bolt spread with crushing damage at long range.',
    damage: 30, range: 34, cooldown: 0.12, swing: 0.08, pellets: 3, cone: 0.34, color: '#b8a0ff'
  },
  mythicDragonfall: {
    id: 'mythicDragonfall', name: 'Dragonfall Greatsword', icon: '⚒', kind: 'melee', tier: 'legendary', rarity: 'mythic', prestigeReq: 3,
    desc: 'Mythic melee weapon. A molten greatsword that falls with dragonfire.',
    damage: 36, reach: 4.5, cooldown: 0.30, swing: 0.22, color: '#ff6a3d'
  },
  mythicAbyssRequiem: {
    id: 'mythicAbyssRequiem', name: 'Abyss Requiem', icon: '➤', kind: 'gun', tier: 'legendary', rarity: 'mythic', prestigeReq: 4,
    desc: 'Mythic gun. Unleashes a five-shot abyssal barrage that tears through the dark.',
    damage: 42, range: 38, cooldown: 0.20, swing: 0.10, pellets: 5, cone: 0.42, color: '#7a5aff'
  },
  mythicGenesisEdge: {
    id: 'mythicGenesisEdge', name: 'Genesis Edge', icon: '☀', kind: 'melee', tier: 'legendary', rarity: 'mythic', prestigeReq: 5,
    desc: 'Mythic melee weapon. A blinding world-edge blade with godlike power.',
    damage: 50, reach: 4.8, cooldown: 0.24, swing: 0.16, color: '#ffe07a'
  }
};

const MYTHIC_TURRET_BASE = [
  {
    id: 'mythicAetherSpire', name: 'Aether Spire', icon: '✹', behavior: 'railTurret', modelKind: 'mythicAetherSpire',
    desc: 'Mythic turret. A crystal rail spire that pierces every monster with overwhelming arcane shots.',
    cash: 120000, hp: 900, dmg: 900, dpl: 350, rate: 1.2, rpl: 0.08, range: 30, rgpl: 1.5, power: 2.0, tier: 1
  },
  {
    id: 'mythicVoidBastion', name: 'Void Bastion', icon: '➹', behavior: 'missile', modelKind: 'mythicVoidBastion',
    desc: 'Mythic turret. Launches void warheads with a huge blast that shreds whole packs.',
    cash: 250000, hp: 1100, dmg: 1400, dpl: 500, rate: 0.9, rpl: 0.06, range: 26, rgpl: 1.4, power: 3.0, splash: 5.0, splashPl: 0.3, tier: 2
  },
  {
    id: 'mythicSolarCrown', name: 'Solar Crown', icon: '☀', behavior: 'heavyTurret', modelKind: 'mythicSolarCrown',
    desc: 'Mythic turret. A blazing crown of cannons that fires a relentless storm of solar rounds.',
    cash: 500000, hp: 1300, dmg: 1200, dpl: 450, rate: 2.4, rpl: 0.15, range: 20, rgpl: 1.2, power: 2.4, tier: 3
  },
  {
    id: 'mythicAbyssObelisk', name: 'Abyss Obelisk', icon: '❖', behavior: 'frostTurret', modelKind: 'mythicAbyssObelisk',
    desc: 'Mythic turret. An obsidian obelisk that freezes monsters almost solid with abyssal bolts.',
    cash: 900000, hp: 1500, dmg: 1800, dpl: 650, rate: 1.4, rpl: 0.08, range: 28, rgpl: 1.4, power: 2.8, slow: 0.75, slowPl: 0.02, tier: 4
  },
  {
    id: 'mythicGenesisNexus', name: 'Genesis Nexus', icon: '✺', behavior: 'missile', modelKind: 'mythicGenesisNexus',
    desc: 'Mythic turret. A radiant nexus that rains world-ending starfire across the whole hall.',
    cash: 2000000, hp: 1900, dmg: 3600, dpl: 1200, rate: 1.0, rpl: 0.06, range: 34, rgpl: 1.6, power: 4.0, splash: 6.5, splashPl: 0.35, tier: 5
  }
];

export const MYTHIC_TURRETS = Object.fromEntries(MYTHIC_TURRET_BASE.map((t) => [t.id, {
  id: t.id, name: t.name, icon: t.icon, kind: 'defense', slots: 1, behavior: t.behavior, modelKind: t.modelKind,
  rarity: 'mythic', mythic: true, prestigeReq: t.tier, tier: 'legendary', desc: t.desc,
  cost: { cash: t.cash }, buildTime: 3.2, hp: t.hp, upgrade: { cash: Math.round(t.cash * 0.85) },
  damage: t.dmg, damagePerLevel: t.dpl, fireRate: t.rate, fireRatePerLevel: t.rpl,
  range: t.range, rangePerLevel: t.rgpl, powerPerShot: t.power,
  ...(t.slow !== undefined ? { slow: t.slow, slowPerLevel: t.slowPl } : {}),
  ...(t.splash !== undefined ? { splash: t.splash, splashPerLevel: t.splashPl } : {})
}]));

/** Five mythic sets, one for each of the first five prestige levels. */
export const PRESTIGE_MYTHIC_SETS = [
  { tier: 1, name: 'Soulbound Ascension', color: '#8fe8ff', ability: MYTHIC_ABILITIES.mythicSoulNova, weapon: MYTHIC_WEAPONS.mythicSoulReaver, turret: MYTHIC_TURRETS.mythicAetherSpire },
  { tier: 2, name: 'Astral Dominion', color: '#b8a0ff', ability: MYTHIC_ABILITIES.mythicChronoDominion, weapon: MYTHIC_WEAPONS.mythicNebulaRepeater, turret: MYTHIC_TURRETS.mythicVoidBastion },
  { tier: 3, name: 'Crimson Apotheosis', color: '#ff6a3d', ability: MYTHIC_ABILITIES.mythicBloodAscension, weapon: MYTHIC_WEAPONS.mythicDragonfall, turret: MYTHIC_TURRETS.mythicSolarCrown },
  { tier: 4, name: 'Abyssal Sovereignty', color: '#7a5aff', ability: MYTHIC_ABILITIES.mythicAbyssalCollapse, weapon: MYTHIC_WEAPONS.mythicAbyssRequiem, turret: MYTHIC_TURRETS.mythicAbyssObelisk },
  { tier: 5, name: 'Genesis Eternal', color: '#ffe07a', ability: MYTHIC_ABILITIES.mythicGenesisMiracle, weapon: MYTHIC_WEAPONS.mythicGenesisEdge, turret: MYTHIC_TURRETS.mythicGenesisNexus }
];

function cleanNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Repair the saved prestige block. Unknown fields are dropped. */
export function sanitizePrestige(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const level = Math.max(0, Math.min(9999, Math.floor(cleanNumber(src.level, 0))));
  const abilities = {};
  const rawAbilities = src.abilities && typeof src.abilities === 'object' && !Array.isArray(src.abilities) ? src.abilities : {};
  for (const [id, tracks] of Object.entries(rawAbilities)) {
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id) || !tracks || typeof tracks !== 'object') continue;
    const duration = Math.max(0, Math.min(PRESTIGE_ABILITY_MAX, Math.floor(cleanNumber(tracks.duration, 0))));
    const cooldown = Math.max(0, Math.min(PRESTIGE_ABILITY_MAX, Math.floor(cleanNumber(tracks.cooldown, 0))));
    if (duration || cooldown) abilities[id] = { duration, cooldown };
  }
  return { level, abilities };
}

/** Read the raw prestige object from a SaveManager, save data, or plain save. */
export function prestigeData(source) {
  if (!source) return { level: 0, abilities: {} };
  if (source.data?.prestige) return source.data.prestige;
  if (source.prestige && typeof source.prestige === 'object') return source.prestige;
  if (typeof source.level === 'number' && source.abilities !== undefined) return source;
  return { level: typeof source.prestigeLevel === 'number' ? source.prestigeLevel : 0, abilities: source.prestigeAbilities || {} };
}

export function prestigeLevel(source) {
  return Math.max(0, Math.floor(cleanNumber(prestigeData(source).level, 0)));
}

/** Store items gain +10% base stats per prestige level, including Prestige 6+. */
export function prestigeShopMult(source) {
  return 1 + PRESTIGE_STEP * prestigeLevel(source);
}

/** Characters gain +10% stats and perks per prestige. Wayne loses 10% instead. */
export function prestigeCharMult(source, survivorId) {
  const level = prestigeLevel(source);
  if (survivorId === 'wayne') return Math.max(0.1, 1 - PRESTIGE_STEP * level);
  return 1 + PRESTIGE_STEP * level;
}

/** Prestige 6+ money gain: cash, gold, electric and scrap gain +10% per extra prestige, for every character. */
export function prestigeMoneyMult(source) {
  const extra = Math.max(0, prestigeLevel(source) - PRESTIGE_REWARD_CAP);
  return 1 + PRESTIGE_STEP * extra;
}

/** Prestige 6+ base damage: +10% per extra prestige. Wayne loses damage through charMult instead. */
export function prestigeDamageMult(source, survivorId) {
  if (survivorId === 'wayne') return 1;
  return prestigeMoneyMult(source);
}

/** Mythic rewards stop scaling after the five sets. Later prestiges buff base stats, damage and money. */
export function prestigeMythicMult() {
  return 1;
}

export function abilityUpgradeLevel(source, abilityId, kind) {
  const tracks = prestigeData(source).abilities?.[abilityId];
  return Math.max(0, Math.min(PRESTIGE_ABILITY_MAX, Math.floor(cleanNumber(tracks?.[kind], 0))));
}

/** Duration (or potency for instant abilities) multiplier from mastery. */
export function prestigeDurationMult(source, abilityId) {
  return 1 + 0.10 * abilityUpgradeLevel(source, abilityId, 'duration');
}

/** Cooldown multiplier from mastery: -5% per level, down to 50% at level 10. */
export function prestigeCooldownMult(source, abilityId) {
  return Math.max(0.25, 1 - 0.05 * abilityUpgradeLevel(source, abilityId, 'cooldown'));
}

/** Echo cost for the next level of one ability mastery track. */
export function prestigeUpgradeCost(level) {
  return Math.round(PRESTIGE_UPGRADE_BASE_COST * Math.pow(PRESTIGE_UPGRADE_COST_GROWTH, Math.max(0, Math.floor(cleanNumber(level, 0)))));
}

/** The mythic set unlocked by one of the first five prestige levels. Later levels cycle the display only. */
export function mythicSetForPrestige(level) {
  const n = Math.max(1, Math.floor(cleanNumber(level, 1)));
  const set = PRESTIGE_MYTHIC_SETS[(n - 1) % PRESTIGE_MYTHIC_SETS.length];
  const cycle = Math.floor((n - 1) / PRESTIGE_MYTHIC_SETS.length);
  return { ...set, prestige: n, cycle, ascendant: cycle > 0 };
}

/** True when a mythic item with prestigeReq is unlocked at this prestige level. */
export function prestigeUnlocked(source, requirement = 1) {
  return prestigeLevel(source) >= Math.max(0, Math.floor(cleanNumber(requirement, 1)));
}
