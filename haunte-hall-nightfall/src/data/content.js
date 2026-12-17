/**
 * Static game content: survivors, monsters, structures, maps, achievements.
 * All numbers are tuning values and live here so balance is easy to change.
 */
import { doublingCost } from '../core/utils.js';

export const SURVIVORS = [
  { id: 'mara', name: 'Mara Vance', role: 'Night Porter', desc: 'Knows every shortcut in the dorm. Keeps calm when the lights fail.', skin: '#c99b76', hair: '#2c2320', shirt: '#6a4b3a', pants: '#2d2f38', accent: '#e8a743', unlock: 1, perk: 'Start with +50 cash' },
  { id: 'ellis', name: 'Ellis Crane', role: 'Builder', desc: 'Carpenter who barricaded his own house for a year. Doors hold longer for him.', skin: '#e0b18d', hair: '#8a5a36', shirt: '#4b5c45', pants: '#3a3630', accent: '#c7d18b', unlock: 1, perk: 'Doors +10% health' },
  { id: 'ivo', name: 'Ivo Renn', role: 'Scavenger', desc: 'Finds scrap where nobody else looks. Never comes back empty handed.', skin: '#8a5c3f', hair: '#1d1614', shirt: '#5b4632', pants: '#33353c', accent: '#b6c3cc', unlock: 1, perk: 'Scrap piles give +25%' },
  { id: 'sable', name: 'Sable Okafor', role: 'Medic', desc: 'Field nurse. Patches people up in the dark without a word.', skin: '#6f4a33', hair: '#141110', shirt: '#c9c4bb', pants: '#2b3138', accent: '#8fd6b8', unlock: 2, perk: 'Heals 25% faster' },
  { id: 'juno', name: 'Juno Pike', role: 'Fighter', desc: 'Ex-security. Hits harder with whatever is in her hand.', skin: '#d9a982', hair: '#a83f32', shirt: '#3a3f4a', pants: '#25272d', accent: '#d6554a', unlock: 3, perk: '+30% melee damage' },
  { id: 'theo', name: 'Theo Marsh', role: 'Engineer', desc: 'Keeps the generators alive. Understands what the wiring wants.', skin: '#b98a63', hair: '#4a3a2c', shirt: '#3f5a63', pants: '#2c3039', accent: '#7fd0e8', unlock: 3, perk: 'Generators +20% power' },
  { id: 'vera', name: 'Vera Lys', role: 'The Quiet One', desc: 'Moves without sound. Survived the last dorm alone.', skin: '#dcc0ab', hair: '#c7c2b8', shirt: '#3b3a44', pants: '#24242b', accent: '#b8a0ff', unlock: 4, perk: 'Footsteps 30% quieter' },
  { id: 'bram', name: 'Bram Coyle', role: 'Leader', desc: 'Keeps the group together. Survivors near him work faster.', skin: '#a97652', hair: '#3a2a20', shirt: '#5a4232', pants: '#30323a', accent: '#e8cf8d', unlock: 5, perk: 'Nearby survivors build faster' },
  { id: 'nia', name: 'Nia Sol', role: 'Runner', desc: 'Fast, light, and always first to the scrap pile.', skin: '#7d5238', hair: '#221a16', shirt: '#6b4455', pants: '#33303c', accent: '#e88fa8', unlock: 6, perk: '+15% sprint speed' },
  { id: 'kestrel', name: 'Kestrel Vane', role: 'Researcher', desc: 'Collects the dorm\'s old records. Every night teaches her something.', skin: '#cfa07f', hair: '#5b4a3a', shirt: '#46485c', pants: '#2c2b33', accent: '#b8a0ff', unlock: 8, perk: 'Research +25%' },
  { id: 'wayne', name: 'Wayne', role: 'Cursed', desc: 'Every step Wayne takes rings through the hall. One hit is all it takes.', skin: '#d8c4b0', hair: '#2a2420', shirt: '#2f3542', pants: '#1f222b', accent: '#8fe8ff', unlock: 1, perk: 'Louder footsteps · Only 1 health', curses: ['Louder footsteps', 'Only 1 health'], modes: ['solo', 'endless'] },
  { id: 'shawn', name: 'Shawn', role: 'Broker', desc: 'Turns every find into a better deal. Nothing in the dorm goes to waste.', skin: '#b98763', hair: '#2e2119', shirt: '#3b4a5c', pants: '#242a33', accent: '#f0c96a', unlock: 1, perk: '2× cash, scrap, electric, gold and research' },
  { id: 'tiff', name: 'Tiff', role: 'Bruiser', desc: 'Fights twice as hard as anyone else in the dorm.', skin: '#d7a98a', hair: '#5a2e2a', shirt: '#5a2f38', pants: '#26242b', accent: '#ff7a5c', unlock: 1, perk: '2× all damage' },
  { id: 'jess', name: 'Jess', role: 'Guardian', desc: 'Raises a shield over her door. Monsters must break it before the door takes damage.', skin: '#c28f6d', hair: '#1f1a18', shirt: '#324b45', pants: '#26302e', accent: '#6fd6e8', unlock: 1, perk: 'Door shield: 300 health before the door' }
];

/** The ten original survivors. They share the default leaderboard class. */
export const STANDARD_SURVIVOR_IDS = ['mara', 'ellis', 'ivo', 'sable', 'juno', 'theo', 'vera', 'bram', 'nia', 'kestrel'];

/** Wayne's hidden stats. His card shows only his curses, never these bonuses. */
export const WAYNE = { hp: 1, speedMult: 2, noiseMult: 2 };
/** Shawn doubles every resource gain. */
export const SHAWN = { resourceMult: 2 };
/** Tiff doubles all damage from the player side. */
export const TIFF = { damageMult: 2 };
/** Jess starts with a shield over her door that absorbs damage first. */
export const JESS = { shieldHp: 300 };

/** Can this survivor be picked as the player in this mode? Wayne is solo/endless only. */
export function survivorAllowedInMode(id, mode = 'solo', opts = {}) {
  const def = SURVIVORS.find((s) => s.id === id);
  if (!def) return false;
  if (!def.modes) return true;
  if (opts.coop) return false;
  return def.modes.includes(mode);
}

/** Survivors that can be AI bots, co-op partners or monster disguises. */
export function aiSurvivorTeam() {
  return SURVIVORS.filter((s) => !s.modes);
}

export const MONSTERS = [
  {
    id: 'stalker', name: 'The Stalker', role: 'Tracker', unlock: 1,
    desc: 'Tall and thin. It follows the sound of your feet and remembers your door.',
    colors: { body: '#262b36', dark: '#0b0d13', eyes: '#cfe9ff', glow: '#7fb4ff' },
    stats: { hp: 160, speed: 2.9, damage: 12, doorDamage: 18, vision: 15, hearing: 22, radius: 0.5, scale: 1.06 },
    abilities: ['roar', 'bloodhunt'], ai: 'tracker'
  },
  {
    id: 'brute', name: 'The Brute', role: 'Breaker', unlock: 1,
    desc: 'Slow and enormous. Doors are just wood to it.',
    colors: { body: '#33211b', dark: '#120b09', eyes: '#ff8a3d', glow: '#ff5a1e' },
    stats: { hp: 320, speed: 1.9, damage: 24, doorDamage: 48, vision: 11, hearing: 16, radius: 0.78, scale: 1.3 },
    abilities: ['roar', 'charge'], ai: 'breaker'
  },
  {
    id: 'phantom', name: 'The Phantom', role: 'Phaser', unlock: 3,
    desc: 'Flickers through walls. Traps barely touch it.',
    colors: { body: '#2a2340', dark: '#100b1c', eyes: '#d2a8ff', glow: '#9a5cff' },
    stats: { hp: 140, speed: 2.5, damage: 14, doorDamage: 12, vision: 17, hearing: 20, radius: 0.5, scale: 1.04 },
    abilities: ['darkness', 'ambush'], ai: 'phaser'
  },
  {
    id: 'screamer', name: 'The Screamer', role: 'Saboteur', unlock: 5,
    desc: 'Its scream kills power and cameras in the room.',
    colors: { body: '#2e2433', dark: '#110c14', eyes: '#ff6b6b', glow: '#ff2f2f' },
    stats: { hp: 190, speed: 3.1, damage: 10, doorDamage: 22, vision: 14, hearing: 26, radius: 0.52, scale: 1.08 },
    abilities: ['sabotage', 'roar'], ai: 'saboteur'
  },
  {
    id: 'butcher', name: 'The Butcher', role: 'Hunter', unlock: 8,
    desc: 'Grows hungrier as the night goes on. Its cuts will not close.',
    colors: { body: '#2c1817', dark: '#0e0707', eyes: '#ff3a26', glow: '#ff2414' },
    stats: { hp: 260, speed: 2.7, damage: 20, doorDamage: 26, vision: 16, hearing: 18, radius: 0.62, scale: 1.15 },
    abilities: ['bloodhunt', 'roar'], ai: 'hunter'
  },
  {
    id: 'nightmare', name: 'The Nightmare', role: 'Boss', unlock: 12,
    desc: 'A horned executioner with a rusted blade. It arrives on the final night.',
    colors: { body: '#1b0f1b', dark: '#070407', eyes: '#ff1e1e', glow: '#ff1010' },
    stats: { hp: 620, speed: 2.4, damage: 30, doorDamage: 46, vision: 20, hearing: 30, radius: 0.9, scale: 1.55 },
    abilities: ['roar', 'darkness', 'sabotage', 'charge'], ai: 'boss'
  },
  {
    id: 'warden', name: 'The Warden', role: 'Jailer', unlock: 10,
    desc: 'A gaunt keeper with a ring of keys. It hears every lock and tears through gear to reach you.',
    colors: { body: '#2b3028', dark: '#0b0d0a', eyes: '#ffe07a', glow: '#e8a93a' },
    stats: { hp: 210, speed: 2.65, damage: 16, doorDamage: 34, vision: 14, hearing: 26, radius: 0.56, scale: 1.1 },
    abilities: ['roar', 'sabotage', 'charge'], ai: 'warden'
  }
];

/** Abilities used by monsters (AI and player-controlled). */
export const ABILITIES = {
  roar: { name: 'Roar', desc: 'Reveals survivors nearby for 6s', cooldown: 18, cost: 15 },
  charge: { name: 'Charge', desc: 'Rush ahead and smash what you hit', cooldown: 10, cost: 20 },
  darkness: { name: 'Darkness', desc: 'Cut light and vision around you', cooldown: 22, cost: 20 },
  sabotage: { name: 'Sabotage', desc: 'Disable structures in the room', cooldown: 20, cost: 18 },
  bloodhunt: { name: 'Blood Hunt', desc: 'See injured survivors through walls', cooldown: 24, cost: 12 },
  ambush: { name: 'Ambush', desc: 'Go unseen for 5s', cooldown: 16, cost: 14 },
  regen: { name: 'Regenerate', desc: 'Heal over time', cooldown: 26, cost: 25 },
  disguise: { name: 'Disguise', desc: 'Wear a survivor disguise, or drop it', cooldown: 3, cost: 0 },
  clones: { name: 'Clones', desc: 'Spawn two fake clones that run to the nearest door and hit it with you', cooldown: 26, cost: 30 }
};

export const STRUCTURES = {
  bed: {
    id: 'bed', name: 'Bed', icon: '▭', kind: 'income', slots: 1,
    desc: 'Sleep to earn cash. Each upgrade adds +5 cash/s.',
    cost: { cash: 100 }, buildTime: 2.0, hp: 60,
    upgrade: { cash: 180 }, income: 5
  },
  barricade: {
    id: 'barricade', name: 'Barricade', icon: '▥', kind: 'door', slots: 1,
    desc: 'Adds armour to the door of this room.',
    cost: { cash: 90 }, buildTime: 1.5, hp: 150,
    upgrade: { cash: 110 }, doorArmor: 50
  },
  turret: {
    id: 'turret', name: 'Gun Turret', icon: '⌖', kind: 'defense', slots: 1,
    desc: 'Automatic gun. Fires through walls. Needs electric from a generator. Each upgrade adds damage, fire rate and range.',
    cost: { cash: 250 }, buildTime: 3.0, hp: 120,
    upgrade: { cash: 220 }, damage: 9, damagePerLevel: 5.5, fireRate: 1.8, fireRatePerLevel: 0.18, range: 8.5, rangePerLevel: 0.8, powerPerShot: 0.7
  },
  missile: {
    id: 'missile', name: 'Missile Battery', icon: '➤', kind: 'defense', slots: 1,
    desc: 'Long-range rockets with splash damage. Fires through walls. Needs electric from a generator. Each upgrade adds damage, blast radius, fire rate and range.',
    cost: { cash: 800 }, buildTime: 3.6, hp: 150,
    upgrade: { cash: 680 }, damage: 55, damagePerLevel: 22, fireRate: 0.45, fireRatePerLevel: 0.03, range: 13, rangePerLevel: 0.9, splash: 2.6, splashPerLevel: 0.15, powerPerShot: 2.2
  },
  impaler: {
    id: 'impaler', name: 'Impaler', icon: '✹', kind: 'defense', slots: 1, onlyFor: 'wayne',
    desc: 'Wayne\'s secret. Fires a harpoon through walls. It pins a monster in place and bleeds it to death. Needs electric from a generator. Each upgrade adds damage, bleed, fire rate and range.',
    cost: { cash: 600 }, buildTime: 3.2, hp: 140,
    upgrade: { cash: 500 }, damage: 30, damagePerLevel: 15, bleed: 10, bleedPerLevel: 6, fireRate: 0.7, fireRatePerLevel: 0.07, range: 10, rangePerLevel: 0.8, powerPerShot: 1.2
  },
  electricTrap: {
    id: 'electricTrap', name: 'Electric Trap', icon: '⚡', kind: 'defense', slots: 1,
    desc: 'Shocks anything that steps on it. Needs power.',
    cost: { cash: 180 }, buildTime: 2.2, hp: 90,
    upgrade: { cash: 160 }, damage: 14, range: 2.8, interval: 1.2, powerPerTrigger: 0.8
  },
  slowTrap: {
    id: 'slowTrap', name: 'Slow Trap', icon: '◎', kind: 'defense', slots: 1,
    desc: 'Sticky floor. Slows monsters that cross it.',
    cost: { cash: 140 }, buildTime: 1.8, hp: 80,
    upgrade: { cash: 120 }, slow: 0.45, range: 2.8
  },
  generator: {
    id: 'generator', name: 'Generator', icon: '⚙', kind: 'power', slots: 1,
    desc: 'Makes +8 electric/s and +0.5 scrap/s at level 1. Each upgrade doubles both. Loud, so monsters hear it.',
    cost: { cash: 300 }, buildTime: 3.5, hp: 100,
    upgrade: { cash: 260 }, power: 8, scrap: 0.5
  },
  copperOre: {
    id: 'copperOre', name: 'Copper Ore', icon: '◆', kind: 'income', slots: 1,
    desc: 'Gives 8 cash/s. Costs electric only. Cheapest ore to start with.',
    cost: { power: 510 }, buildTime: 2.4, hp: 160, income: 8
  },
  silverOre: {
    id: 'silverOre', name: 'Silver Ore', icon: '◇', kind: 'income', slots: 1,
    desc: 'Gives 40 cash/s. Costs electric only. Five times the cash of Copper Ore for twice the electric.',
    cost: { power: 1020 }, buildTime: 2.8, hp: 200, income: 40
  },
  goldOre: {
    id: 'goldOre', name: 'Gold Ore', icon: '✦', kind: 'income', slots: 1,
    desc: 'Gives 200 cash/s and 1 gold/s at level 1. Costs electric only. Each upgrade doubles its cash and gold output. Gold and electric upgrade doors past level 6.',
    cost: { power: 2040 }, upgrade: { cash: 1600 }, buildTime: 3.2, hp: 240, income: 200, gold: 1
  },
  crystalOre: {
    id: 'crystalOre', name: 'Crystal Ore', icon: '❖', kind: 'income', slots: 1,
    desc: 'Gives 1200 cash/s. Costs electric only. The best cash per electric in the game.',
    cost: { power: 4080 }, buildTime: 3.6, hp: 300, income: 1200
  },
  camera: {
    id: 'camera', name: 'Security Camera', icon: '◉', kind: 'utility', slots: 1,
    desc: 'Shows nearby monsters on the minimap.',
    cost: { cash: 200 }, buildTime: 2.0, hp: 40,
    upgrade: { cash: 170 }, range: 16, powerDrain: 0.25
  },
  repairStation: {
    id: 'repairStation', name: 'Repair Station', icon: '✚', kind: 'utility', slots: 1,
    desc: 'Repairs this room\'s door while monsters hit it, and fixes damaged structures. Each upgrade repairs more health and repairs faster. Upgrades cost scrap only.',
    cost: { cash: 250 }, buildTime: 3.0, hp: 90,
    upgrade: { scrap: 40 }, repair: 6, repairPerLevel: 4, repairInterval: 1.0, repairIntervalStep: 0.1, repairMinInterval: 0.25, powerDrain: 0.3
  },
  medStation: {
    id: 'medStation', name: 'Medical Station', icon: '♥', kind: 'utility', slots: 1,
    desc: 'Heals you while you stay in the room.',
    cost: { cash: 340 }, buildTime: 3.0, hp: 80,
    upgrade: { cash: 280 }, heal: 4, powerDrain: 0.35
  },
  researchStation: {
    id: 'researchStation', name: 'Research Station', icon: '⌬', kind: 'utility', slots: 1,
    desc: 'Makes research for upgrades and unlocks.',
    cost: { cash: 300 }, buildTime: 3.0, hp: 70,
    upgrade: { cash: 240 }, research: 0.45
  },
  alarm: {
    id: 'alarm', name: 'Alarm System', icon: '◈', kind: 'utility', slots: 1,
    desc: 'Warns when a monster comes near the door. Adds door armour.',
    cost: { cash: 160 }, buildTime: 1.6, hp: 50,
    upgrade: { cash: 140 }, range: 11, doorArmor: 25
  },
  expand: {
    id: 'expand', name: 'Expansion Gear', icon: '⤢', kind: 'utility', slots: 1,
    desc: 'Doubles your room size and build spots (12 → 24). One per room. Lasts for the match.',
    cost: { cash: 10000 }, buildTime: 4.0, hp: 100
  }
};

export const BUILD_ORDER = ['bed', 'barricade', 'turret', 'missile', 'impaler', 'generator', 'copperOre', 'silverOre', 'goldOre', 'crystalOre', 'electricTrap', 'slowTrap', 'camera', 'alarm', 'repairStation', 'medStation', 'researchStation', 'expand'];

/** Room size variants. The smallest has 10 build spots; the biggest has 16. */
export const ROOM_SIZES = [
  { id: 'small', cols: 5, rows: 2, w: 6, d: 4 },   // 10 spots
  { id: 'medium', cols: 4, rows: 3, w: 5, d: 5 },  // 12 spots
  { id: 'wide', cols: 6, rows: 2, w: 7, d: 4 },    // 12 spots
  { id: 'large', cols: 7, rows: 2, w: 8, d: 4 },   // 14 spots
  { id: 'tall', cols: 5, rows: 3, w: 6, d: 5 },    // 15 spots
  { id: 'grand', cols: 4, rows: 4, w: 5, d: 6 }    // 16 spots
];

/** Door upgrade is part of the room, not a build slot. Levels 1-6 cost cash only; level 7 and up cost gold and electric. */
export const DOOR_UPGRADE = {
  cost: { cash: 160 },
  cashLevels: 6,
  lateCost: { gold: 10, power: 1200 },
  hp: 150,
  names: ['Wooden Door', 'Reinforced Wood', 'Steel Door', 'Electrified Steel', 'Automated Security']
};

/** Cost to upgrade a door from its current level. Level 6 -> 7 switches to gold and electric. */
export function doorUpgradeCost(level) {
  if (level < DOOR_UPGRADE.cashLevels) return doublingCost(DOOR_UPGRADE.cost, level);
  return doublingCost(DOOR_UPGRADE.lateCost, level - DOOR_UPGRADE.cashLevels + 1);
}

/** Door tier name for any level. Levels past 5 use Fortified Door Mk numbers. */
export function doorTierName(level) {
  const names = DOOR_UPGRADE.names;
  return level <= names.length ? names[level - 1] : `Fortified Door Mk ${level - names.length + 1}`;
}

export const MAPS = [
  {
    id: 'blackwood', name: 'Blackwood Dormitory', tagline: 'Balanced starter map',
    desc: 'One long central hall with rooms on both sides. Cafeteria at the west end, security office at the east end.',
    roomsPerSide: 6, difficulty: 1,
    layout: { ring: false, banks: 1 },
    palette: { floor: '#4e473d', floor2: '#443d34', wall: '#332f28', wallTop: '#423c33', fog: '#0b0b0e', light: '#ffca7a' },
    nights: 4, monsterPool: ['stalker', 'brute', 'stalker', 'nightmare']
  },
  {
    id: 'hollowcreek', name: 'Hollow Creek Hospital', tagline: 'Ring halls, small wards',
    desc: 'Small wards line the central hall. Back halls run behind the wards and join the cafeteria to the electrical room, so monsters can circle around you.',
    roomsPerSide: 8, difficulty: 2,
    layout: { ring: true, banks: 1 },
    sizePool: ['small', 'small', 'medium', 'small', 'medium', 'wide', 'small', 'tall'],
    palette: { floor: '#4a5658', floor2: '#414c4e', wall: '#2f3a3c', wallTop: '#3d494b', fog: '#080c0d', light: '#b9e3e8' },
    nights: 4, monsterPool: ['stalker', 'phantom', 'brute', 'nightmare']
  },
  {
    id: 'ashwood', name: 'Ashwood Academy', tagline: 'Twin-wing campus, big rooms',
    desc: 'Two banks of classrooms split by a middle spine hall. Back halls run north and south, so there are more routes around the dorm. Many rooms are large.',
    roomsPerSide: 10, difficulty: 3,
    layout: { ring: true, banks: 2 },
    sizePool: ['large', 'wide', 'large', 'tall', 'grand', 'medium', 'large', 'grand', 'tall', 'wide'],
    palette: { floor: '#50443f', floor2: '#463b37', wall: '#352b2c', wallTop: '#44383a', fog: '#0b0809', light: '#ffb58a' },
    nights: 5, monsterPool: ['stalker', 'screamer', 'butcher', 'brute', 'nightmare']
  },
  {
    id: 'chapel', name: 'Mourning Chapel', tagline: 'Stone nave, tight cells, ringing bells',
    desc: 'A stone chapel wing with a ring of back halls behind small cells. Quiet floors carry every footstep, and The Warden walks the cloister.',
    roomsPerSide: 7, difficulty: 3,
    layout: { ring: true, banks: 1 },
    sizePool: ['medium', 'small', 'wide', 'medium', 'large', 'medium', 'small'],
    palette: { floor: '#3f4448', floor2: '#383d41', wall: '#2a2e33', wallTop: '#3a3f45', fog: '#07090b', light: '#d9c99a' },
    nights: 5, monsterPool: ['stalker', 'phantom', 'warden', 'screamer', 'nightmare']
  }
];

export const ACHIEVEMENTS = [
  { id: 'first_night', name: 'One Night Only', desc: 'Survive your first night.' },
  { id: 'full_match', name: 'Until Dawn', desc: 'Survive every night of a match.' },
  { id: 'builder', name: 'Hammer and Nail', desc: 'Build 15 structures across matches.' },
  { id: 'upgrader', name: 'Overengineered', desc: 'Upgrade one structure to level 5.' },
  { id: 'repair', name: 'Still Standing', desc: 'Repair 10 structures.' },
  { id: 'killer', name: 'Fight Back', desc: 'Kill a monster.' },
  { id: 'monster_win', name: 'Nothing Survives', desc: 'Win a match in monster mode.' },
  { id: 'night_three', name: 'Deep Night', desc: 'Reach night 3.' },
  { id: 'scrapper', name: 'Scrap King', desc: 'Collect 25 scrap piles.' },
  { id: 'untouched', name: 'Not a Scratch', desc: 'Survive a night without damage.' },
  { id: 'endless_5', name: 'No Final Dawn', desc: 'Reach night 5 in Endless Run.' },
  { id: 'endless_10', name: 'Ten Nights Deep', desc: 'Reach night 10 in Endless Run.' },
  { id: 'endless_20', name: 'Hall Walker', desc: 'Reach night 20 in Endless Run.' }
];

export const ROOM_TRAITS = {
  normal: { name: 'Standard', desc: '' },
  rich: { name: 'Rich Room', desc: 'Sleep income +25%.', income: 1.25 },
  quiet: { name: 'Quiet Room', desc: 'Monsters look here less often.', threat: 0.75 },
  cursed: { name: 'Cursed Room', desc: 'Door health -20%, but sleep income +15%.', income: 1.15, door: 0.8, threat: 1.25 }
};

/** Night modifiers for late Endless nights. */
export const MUTATORS = [
  { id: 'blackout', name: 'Blackout', desc: 'The hall lights fail. Your torch still works.' },
  { id: 'fog', name: 'Thick Fog', desc: 'You can see much less of the hall.' },
  { id: 'rush', name: 'Blood Rush', desc: 'Monsters move 25% faster. One extra monster.' },
  { id: 'horde', name: 'Horde', desc: 'Two extra monsters, but they have 25% less health.' }
];

/** Hunter scaling: each night makes AI hunters tougher, and your built
 *  upgrades add a small, capped boost. Caps keep every hunter beatable. */
export const HUNTER_SCALE = {
  hpNight: 0.18, hpLateNight: 0.06, hpPower: 0.013, hpMax: 5.0,
  speedNight: 0.045, speedMaxNight: 12, speedPower: 0.004, speedMax: 1.45,
  damageNight: 0.08, damageLateNight: 0.03, damagePower: 0.012, damageMax: 2.0,
  doorNight: 0.05, doorLateNight: 0.02, doorPower: 0.012, doorMax: 2.5,
  powerCap: 30
};

/** Multipliers for an AI hunter at a night with a given player build power.
 *  power is the sum of levels of built structures in the player's room. */
export function hunterScale(night = 1, power = 0) {
  const S = HUNTER_SCALE;
  const n = Math.max(0, (Number(night) || 1) - 1);
  const p = Math.max(0, Math.min(S.powerCap, Number(power) || 0));
  const late = Math.max(0, n - 15);
  const cap = (v, max) => Math.min(max, Math.max(1, v));
  return {
    hp: cap((1 + S.hpNight * Math.min(n, 20) + S.hpLateNight * Math.max(0, n - 20)) * (1 + S.hpPower * p), S.hpMax),
    speed: cap((1 + S.speedNight * Math.min(n, S.speedMaxNight)) * (1 + S.speedPower * p), S.speedMax),
    damage: cap((1 + S.damageNight * Math.min(n, 15) + S.damageLateNight * late) * (1 + S.damagePower * p), S.damageMax),
    doorDamage: cap((1 + S.doorNight * Math.min(n, 15) + S.doorLateNight * late) * (1 + S.doorPower * p), S.doorMax)
  };
}

/** Difficulty choices for survivor matches. */
export const DIFFICULTIES = {
  story: { id: 'story', name: 'Story', desc: 'Easier nights. Monsters have less health and hit softer. More preparation time. XP -20%.', hp: 0.8, damage: 0.75, prep: 1.25, xp: 0.8 },
  standard: { id: 'standard', name: 'Standard', desc: 'The intended Haunte Hall experience.', hp: 1, damage: 1, prep: 1, xp: 1 },
  hard: { id: 'hard', name: 'Hard', desc: 'Monsters have more health and hit harder. Less preparation time. XP +25%.', hp: 1.25, damage: 1.25, prep: 0.85, xp: 1.25 }
};

/** Fixed challenge setups ("Haunt List") built from the current maps, monsters and mutators. */
export const SCENARIOS = [
  { id: 'blackout', name: 'Blackout Dorm', mode: 'solo', mapId: 'blackwood', survivorId: 'ellis', nights: 3, mutator: 'blackout', desc: 'Three nights with the lights out. Your torch is all you have.' },
  { id: 'fog', name: 'Hospital Fog', mode: 'solo', mapId: 'hollowcreek', survivorId: 'ivo', nights: 3, mutator: 'fog', desc: 'Three nights in Hollow Creek. Thick fog hides the long halls.' },
  { id: 'horde', name: 'The Horde', mode: 'solo', mapId: 'blackwood', survivorId: 'mara', nights: 4, mutator: 'horde', desc: 'Four nights. Two extra monsters each night, with less health.' },
  { id: 'rush', name: 'Blood Rush', mode: 'solo', mapId: 'ashwood', survivorId: 'ellis', nights: 3, mutator: 'rush', desc: 'Three nights in Ashwood. Monsters move faster and there is one more.' },
  { id: 'broke', name: 'Empty Pockets', mode: 'solo', mapId: 'blackwood', survivorId: 'ivo', nights: 3, startResources: { cash: 150, scrap: 0 }, desc: 'You start with 150 cash and no scrap. Make every scrap pile count.' },
  { id: 'no_power', name: 'No Power', mode: 'solo', mapId: 'blackwood', survivorId: 'mara', nights: 3, banned: ['generator', 'turret', 'electricTrap'], desc: 'Turrets, electric traps and generators are banned. Hold the doors with steel and barricades.' },
  { id: 'long_hunt', name: 'Four Minute Hunt', mode: 'monster', mapId: 'blackwood', monsterId: 'brute', timer: 240, desc: 'Play as The Brute. Kill all four survivors in 4 minutes.' },
  { id: 'chapel_vigil', name: 'Chapel Vigil', mode: 'solo', mapId: 'chapel', survivorId: 'sable', nights: 4, mutator: 'fog', desc: 'Four nights in the Mourning Chapel. Thick fog fills the stone halls while The Warden listens.' }
];

/** Blood won in monster mode. Survivors give a lot more than doors and equipment. */
export const BLOOD_REWARD = { door: 60, structure: 30, survivor: 500 };

/** Mutation chains for monster mode. Tier 2 unlocks after its tier 1 is owned. */
export const MUTATION_CHAINS = {
  tank: { name: 'Tank Chain' },
  shadow: { name: 'Shadow Chain' },
  mimic: { name: 'Mimic Chain' },
  infiltrator: { name: 'Infiltrator Chain' },
  reaver: { name: 'Reaver Chain' }
};

/** Mutations cost blood. Tier 2 opens a chain that can be upgraded again and again. */
export const MUTATIONS = [
  // Tank chain: strength and health.
  { id: 'hide', name: 'Thick Hide', chain: 'tank', tier: 1, cost: 150, desc: '+30% max health and heal to full. Opens the Tank chain.', apply: (m) => { m.maxHp = Math.round(m.maxHp * 1.3); m.hp = m.maxHp; } },
  { id: 'tank', name: 'Tank', chain: 'tank', tier: 2, requires: 'hide', cost: 400, desc: 'Strength +40% (more damage) and max health +40%. Body grows larger. Opens repeatable Tank upgrades.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.4; m.maxHp = Math.round(m.maxHp * 1.4); m.hp = m.maxHp; m.grow?.(1.12); } },
  // Shadow chain: hide from security, turrets still target you.
  { id: 'shade', name: 'Shade', chain: 'shadow', tier: 1, cost: 150, desc: 'Cameras spot you at half their range and alarms react at half range. Opens the Shadow chain.', apply: (m) => { m.cameraRangeMult = Math.min(m.cameraRangeMult ?? 1, 0.5); m.alarmRangeMult = Math.min(m.alarmRangeMult ?? 1, 0.5); } },
  { id: 'shadow', name: 'Shadow', chain: 'shadow', tier: 2, requires: 'shade', cost: 400, desc: 'Security cameras and alarms cannot see you. Turrets still target you. Opens repeatable Shadow upgrades.', apply: (m) => { m.undetectedBySecurity = true; } },
  // Mimic chain: disguise as a survivor and walk to the door.
  { id: 'softstep', name: 'Soft Step', chain: 'mimic', tier: 1, cost: 150, desc: 'Move 10% faster and footsteps make 25% less noise. Opens the Mimic chain.', apply: (m) => { m.speedBase *= 1.1; m.noiseMult = (m.noiseMult || 1) * 0.75; } },
  { id: 'mimic', name: 'Mimic', chain: 'mimic', tier: 2, requires: 'softstep', cost: 400, desc: 'Unlocks DISGUISE: walk as a survivor. Cameras, alarms, turrets and survivors ignore you. ATK drops the disguise; you can only attack as a monster. Opens repeatable Mimic upgrades.', apply: (m) => { m.hasMimic = true; } },
  // Infiltrator chain: fake clones attack a door as a squad.
  { id: 'frenzy', name: 'Frenzy', chain: 'infiltrator', tier: 1, cost: 150, desc: 'Attacks come 25% faster. Opens the Infiltrator chain.', apply: (m) => { m.attackCdMult = (m.attackCdMult || 1) * 0.75; } },
  { id: 'infiltrator', name: 'Infiltrator', chain: 'infiltrator', tier: 2, requires: 'frenzy', cost: 400, desc: 'Unlocks CLONES: spawn two fake clones that run to the nearest door and hit it as a squad. Opens repeatable Infiltrator upgrades.', apply: (m) => { m.hasInfiltrator = true; } },
  // Reaver chain: raw damage and faster attacks.
  { id: 'whet', name: 'Whet', chain: 'reaver', tier: 1, cost: 150, desc: '+15% damage and +8% move speed. Opens the Reaver chain.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.15; m.speedBase *= 1.08; } },
  { id: 'reaver', name: 'Reaver', chain: 'reaver', tier: 2, requires: 'whet', cost: 400, desc: '+25% damage and attacks come 15% faster. Body grows larger. Opens repeatable Reaver upgrades.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.25; m.attackCdMult = (m.attackCdMult || 1) * 0.85; m.grow?.(1.08); } },
  // Standalone mutations.
  { id: 'claws', name: 'Long Claws', chain: null, tier: 1, cost: 120, desc: '+20% damage.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.2; } },
  { id: 'swift', name: 'Swift', chain: null, tier: 1, cost: 120, desc: '+12% move speed.', apply: (m) => { m.speedBase *= 1.12; } },
  { id: 'feast', name: 'Feast', chain: null, tier: 1, cost: 150, desc: 'Heal 25% max health on each kill.', apply: (m) => { m.feast = true; } }
];

/** Repeatable chain upgrades after tier 2. Each purchase costs more blood than the last. */
export const CHAIN_UPGRADES = {
  tank: { name: 'Tank', baseCost: 450, desc: '+25% strength and max health. Body grows larger.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.25; m.maxHp = Math.round(m.maxHp * 1.25); m.hp = m.maxHp; m.grow?.(1.06); } },
  shadow: { name: 'Shadow', baseCost: 450, desc: 'Turrets spot you 12% closer. They still target you.', apply: (m) => { m.turretRangeMult = Math.max(0.35, (m.turretRangeMult ?? 1) * 0.88); } },
  mimic: { name: 'Mimic', baseCost: 450, desc: 'Move faster while disguised (+0.07x) and +10% damage.', apply: (m) => { m.disguiseSpeed = Math.min(1, (m.disguiseSpeed ?? 0.72) + 0.07); m.damageMult = (m.damageMult || 1) * 1.1; } },
  infiltrator: { name: 'Infiltrator', baseCost: 450, desc: '+1 clone per cast (max 4) and clones live 6 s longer.', apply: (m) => { m.cloneCount = Math.min(4, (m.cloneCount || 2) + 1); m.cloneLife = (m.cloneLife || 24) + 6; } },
  reaver: { name: 'Reaver', baseCost: 450, desc: '+18% damage and attacks come 8% faster. Body grows larger.', apply: (m) => { m.damageMult = (m.damageMult || 1) * 1.18; m.attackCdMult = (m.attackCdMult || 1) * 0.92; m.grow?.(1.04); } }
};

/** Blood cost for the next repeat upgrade of a chain. extra = upgrades already bought. */
export function chainUpgradeCost(chain, extra = 0) {
  const up = CHAIN_UPGRADES[chain];
  if (!up) return 0;
  return Math.round(up.baseCost * Math.pow(1.75, Math.max(0, extra)));
}

/** Extra abilities added by tier 2 mutations. */
export const MUTATION_ABILITIES = { mimic: 'disguise', infiltrator: 'clones' };

export const QUALITY = {
  low: { label: 'Low', pixelRatio: 1, shadows: false, particles: 60, fog: 0.026, lights: 2 },
  medium: { label: 'Medium', pixelRatio: 1.4, shadows: false, particles: 140, fog: 0.014, lights: 4 },
  high: { label: 'High', pixelRatio: 2, shadows: true, particles: 260, fog: 0.016, lights: 6 }
};

export const CHARACTER_COLORS = [
  '#c99b76', '#e0b18d', '#8a5c3f', '#6f4a33', '#d9a982', '#b98a63',
  '#dcc0ab', '#a97652', '#7d5238', '#cfa07f', '#d8c4b0'
];
