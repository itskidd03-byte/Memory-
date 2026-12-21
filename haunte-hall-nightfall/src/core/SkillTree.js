/**
 * SkillTree.js — permanent home-screen upgrades bought with research points.
 * 21 branches, 10 slots each (210 slots). Each slot costs 100,000 research.
 */
import { MYTHIC_ABILITIES } from './Prestige.js';

export const SKILL_COST = 100000;
export const SKILL_SLOTS = 10;

export const SKILL_BRANCHES = [
  { id: 'vitality', name: 'Vitality', icon: '♥', desc: '+10 max health per rank. Wayne stays at 1 health.' },
  { id: 'endurance', name: 'Endurance', icon: '⚡', desc: '+10 max stamina per rank.' },
  { id: 'strength', name: 'Strength', icon: '⚔', desc: '+10% melee damage per rank.' },
  { id: 'agility', name: 'Agility', icon: '»', desc: '+3% move and sprint speed per rank.' },
  { id: 'fortification', name: 'Fortification', icon: '▤', desc: '+8% door health per rank.' },
  { id: 'turrets', name: 'Turrets', icon: '⌖', desc: '+8% turret damage per rank.' },
  { id: 'traps', name: 'Traps', icon: '✹', desc: '+8% trap damage per rank.' },
  { id: 'security', name: 'Security', icon: '◉', desc: '+10% camera, sensor, strobe and alarm range per rank.' },
  { id: 'industry', name: 'Industry', icon: '¢', desc: '+8% cash gain per rank.' },
  { id: 'research', name: 'Research', icon: '⌬', desc: '+10% research gain per rank.' },
  { id: 'scavenging', name: 'Scavenging', icon: '◆', desc: '+8% scrap gain per rank.' },
  { id: 'banking', name: 'Bank', icon: '▣', desc: 'Keep 5% more of all currency from your last run per rank. Rank 1 gives 5%; rank 10 caps at 50%.' },
  { id: 'armor', name: 'Armor', icon: '🛡', desc: '+2% damage reduction per rank. Caps at 20% from this branch.' },
  { id: 'firearms', name: 'Firearms', icon: '➤', desc: '+10% gun damage per rank.' },
  { id: 'precision', name: 'Precision', icon: '✦', desc: '+4% chance per rank to deal double damage with melee and guns.' },
  { id: 'guardTraining', name: 'Guard Training', icon: '⛨', desc: '+12% Defender and Assault Team damage and health per rank.' },
  { id: 'builder', name: 'Quick Hands', icon: '⚒', desc: '+8% build speed per rank.' },
  { id: 'adrenaline', name: 'Adrenaline', icon: '⚡', desc: 'Ability. Rank 1 unlocks ADRENALINE (key 1): +40% speed and +50% damage for 6s. Each rank adds 0.5s. Cooldown 45s.' },
  { id: 'fieldMedic', name: 'Field Medic', icon: '✚', desc: 'Ability. Rank 1 unlocks FIELD MEDIC (key 2): heal 30 health. Each rank adds 8 health. Cooldown 40s.' },
  { id: 'flashbang', name: 'Flashbang', icon: '◉', desc: 'Ability. Rank 1 unlocks FLASHBANG (key 3): stun monsters within 5m for 2.5s. Each rank adds 0.5m range and 0.25s. Cooldown 50s.' },
  { id: 'secondWind', name: 'Second Wind', icon: '♥', desc: 'Passive ability. Survive a killing blow once per run at 25% health. Each rank adds 1 use.' }
];

/** Survivor abilities: skill tree unlocks plus 10 abilities bought with echoes in SHOP. */
export const SKILL_ABILITY_IDS = ['adrenaline', 'fieldMedic', 'flashbang'];
export const SHOP_ABILITY_IDS = [
  'vanish', 'undying', 'evict', 'blink', 'shockwave',
  'berserk', 'timeFreeze', 'repairSurge', 'payday', 'scavenger'
];
export const SURVIVOR_ABILITY_INFO = {
  adrenaline: { name: 'Adrenaline', skill: 'adrenaline', cooldown: 45 },
  fieldMedic: { name: 'Field Medic', skill: 'fieldMedic', cooldown: 40 },
  flashbang: { name: 'Flashbang', skill: 'flashbang', cooldown: 50 },
  vanish: { name: 'Vanish', shopItem: 'abilityVanish', cooldown: 55, desc: 'Become invisible to monsters for 10s. They cannot see or hear you.' },
  undying: { name: 'Immortality', shopItem: 'abilityUndying', cooldown: 70, desc: 'Take no damage for 8s.' },
  evict: { name: 'Steal Room', shopItem: 'abilityEvict', cooldown: 90, desc: 'Take a nearby NPC room and throw its NPCs out into the hall.' },
  blink: { name: 'Blink', shopItem: 'abilityBlink', cooldown: 25, desc: 'Teleport 9 m forward.' },
  shockwave: { name: 'Shockwave', shopItem: 'abilityShockwave', cooldown: 40, desc: 'Damage and stun monsters within 6.5 m.' },
  berserk: { name: 'Berserk', shopItem: 'abilityBerserk', cooldown: 50, desc: 'Double melee and gun damage for 12s.' },
  timeFreeze: { name: 'Time Freeze', shopItem: 'abilityTimeFreeze', cooldown: 75, desc: 'Slow all monsters by 85% for 6s.' },
  repairSurge: { name: 'Repair Surge', shopItem: 'abilityRepairSurge', cooldown: 60, desc: 'Heal 60 health and fully repair your doors and structures.' },
  payday: { name: 'Payday', shopItem: 'abilityPayday', cooldown: 60, desc: 'Gain a cash and scrap windfall that grows with the night.' },
  scavenger: { name: 'Scavenger', shopItem: 'abilityScavenger', cooldown: 45, desc: 'Collect every scrap pile on the map at once.' },
  guardian: { name: 'Guardian', cooldown: 45, storyOnly: true, desc: 'Wayne only. Jess shields Wayne and his cursed nodes from all damage for 8s.' },
  convert: { name: 'Convert', cooldown: 18, storyOnly: true, desc: 'Wayne only. Turn the nearest survivor NPC within 9 m into a cursed monster.' }
};

// Prestige mythic abilities join the survivor ability list once unlocked.
for (const [id, info] of Object.entries(MYTHIC_ABILITIES)) {
  SURVIVOR_ABILITY_INFO[id] = { ...info, mythic: true, prestigeReq: info.prestigeReq };
}

export const MYTHIC_ABILITY_IDS = Object.keys(MYTHIC_ABILITIES);
export const SURVIVOR_ABILITY_IDS = Object.keys(SURVIVOR_ABILITY_INFO);

export const SKILL_TOTAL_SLOTS = SKILL_BRANCHES.length * SKILL_SLOTS;
/** Prestige level that turns skill tree ranks into permanent base stats. Each prestige after can buy the tree again. */
export const SKILL_KEEP_PRESTIGE = 4;
/** Upper bound for permanent base ranks per branch. */
export const SKILL_BASE_MAX = 9999;

export function sanitizeSkillTree(raw) {
  const out = {};
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const b of SKILL_BRANCHES) {
    const n = Math.floor(Number(src[b.id]) || 0);
    out[b.id] = Math.max(0, Math.min(SKILL_SLOTS, n));
  }
  return out;
}

export function skillCount(skillTree, id) {
  if (!SKILL_BRANCHES.some((b) => b.id === id)) return 0;
  const n = Math.floor(Number(skillTree?.[id]) || 0);
  return Math.max(0, Math.min(SKILL_SLOTS, n));
}

export function totalSkillSlots(skillTree) {
  return SKILL_BRANCHES.reduce((sum, b) => sum + skillCount(skillTree, b.id), 0);
}

/** Repair permanent skill base ranks kept from Prestige 4+ skill trees. */
export function sanitizeSkillBase(raw) {
  const out = {};
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const b of SKILL_BRANCHES) {
    const n = Math.floor(Number(src[b.id]) || 0);
    out[b.id] = Math.max(0, Math.min(SKILL_BASE_MAX, n));
  }
  return out;
}

export function skillBaseCount(skillBase, id) {
  if (!SKILL_BRANCHES.some((b) => b.id === id)) return 0;
  const n = Math.floor(Number(skillBase?.[id]) || 0);
  return Math.max(0, Math.min(SKILL_BASE_MAX, n));
}

/** Add one prestige's skill tree ranks onto the permanent base. Returns the base and ranks added. */
export function mergeSkillBase(currentBase, tree) {
  const base = sanitizeSkillBase(currentBase);
  const ranks = sanitizeSkillTree(tree);
  let added = 0;
  for (const b of SKILL_BRANCHES) {
    if (!ranks[b.id]) continue;
    base[b.id] = Math.min(SKILL_BASE_MAX, base[b.id] + ranks[b.id]);
    added += ranks[b.id];
  }
  return { base, added };
}
