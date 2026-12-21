/**
 * horde.js — ENDLESS: ZOMBIE HORDE data and pure rules.
 * Zombie variants, zombie bosses, wave count, cumulative wave scaling,
 * boss wave schedule and converted-NPC zombie definitions.
 */

export const HORDE_MODE_NAME = 'ENDLESS: ZOMBIE HORDE';
export const HORDE_MODE_DESC = 'Survive endless escalating zombie hordes alongside the original Haunted Halls monsters. Every wave grows stronger. Bosses emerge. Dead NPCs become intelligent undead. There is no escape and no time limit. Survive as long as you can.';
export const HORDE_PREP_SECONDS = 10;
export const HORDE_MAX_ZOMBIES = 50;
export const HORDE_ZOMBIE_STEP = 5;
export const HORDE_DIFFICULTY_STEP = 0.10;

/** Zombies spawned by a wave: 5, 10, ... up to 50. Wave 11+ stays at 50. */
export function hordeZombieCount(wave = 1) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return Math.min(HORDE_MAX_ZOMBIES, w * HORDE_ZOMBIE_STEP);
}

/** Cumulative health and attack damage multiplier: +10% each wave (1.1^(wave-1)). */
export function hordeScale(wave = 1) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return Math.pow(1 + HORDE_DIFFICULTY_STEP, w - 1);
}

/** Wave 5, 10, 15, 20, 25 ... spawn a boss. After wave 20 the four bosses rotate. */
export function hordeBossForWave(wave = 1) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  if (w < 5 || w % 5 !== 0) return null;
  const index = Math.floor(w / 5) - 1;
  return ZOMBIE_BOSSES[index % ZOMBIE_BOSSES.length];
}

/** Which wave a boss type first appears, for UI and tests. */
export function hordeBossRotation(wave = 25) {
  const boss = hordeBossForWave(wave);
  if (!boss) return null;
  return { boss, cycle: Math.floor(Math.floor(wave / 5) / ZOMBIE_BOSSES.length) + 1 };
}

const zombie = (o) => ({
  kind: 'zombie',
  ai: 'zombie',
  abilities: [],
  ...o
});

/** 10 visually and mechanically distinct zombie variants. */
export const ZOMBIE_TYPES = [
  zombie({
    id: 'z_rotter', zombieKind: 'rotter', name: 'Rotting Civilian', variant: 1,
    desc: 'A bloated office worker in a torn suit. Slow, stubborn and always hungry.',
    colors: { body: '#6e7d58', dark: '#2a2c24', shirt: '#4a5060', pants: '#33343a', blood: '#5e1414', eyes: '#d6ff8f', glow: '#8fbf4a' },
    stats: { hp: 60, speed: 2.0, damage: 8, doorDamage: 16, vision: 14, hearing: 22, radius: 0.42, scale: 0.98 },
    pitch: 0.82
  }),
  zombie({
    id: 'z_orderly', zombieKind: 'orderly', name: 'Bloodied Orderly', variant: 2,
    desc: 'A hospital orderly soaked in old blood. Its scrubs are stiff with gore.',
    colors: { body: '#a9b6a4', dark: '#2f3a38', shirt: '#bfd2c8', pants: '#5d7d78', blood: '#7a1512', eyes: '#f2ffc4', glow: '#b6e06a' },
    stats: { hp: 72, speed: 2.15, damage: 9, doorDamage: 16, vision: 15, hearing: 22, radius: 0.42, scale: 0.99 },
    pitch: 0.96
  }),
  zombie({
    id: 'z_guard', zombieKind: 'guard', name: 'Armored Security Zombie', variant: 3,
    desc: 'A campus guard in cracked riot armour. Plates turn aside weak blows.',
    colors: { body: '#7b8672', dark: '#181c20', shirt: '#2c333b', pants: '#1d2126', armor: '#3f4952', blood: '#64100f', eyes: '#ffe27a', glow: '#e8a93a' },
    stats: { hp: 115, speed: 1.8, damage: 12, doorDamage: 24, vision: 14, hearing: 20, radius: 0.48, scale: 1.05 },
    pitch: 0.86
  }),
  zombie({
    id: 'z_crawler', zombieKind: 'crawler', name: 'Crawling Undead', variant: 4,
    desc: 'It drags itself on shattered arms. Low to the ground and hard to see in the dark.',
    colors: { body: '#80886a', dark: '#24221c', shirt: '#5b5446', pants: '#2e2c28', blood: '#6b1212', eyes: '#e6ffad', glow: '#9fd65a' },
    stats: { hp: 44, speed: 1.65, damage: 7, doorDamage: 10, vision: 11, hearing: 24, radius: 0.38, scale: 0.72 },
    pitch: 1.28
  }),
  zombie({
    id: 'z_heavy', zombieKind: 'heavy', name: 'Heavy Mutated Zombie', variant: 5,
    desc: 'A mountain of swollen muscle. It breaks doors and bones with equal ease.',
    colors: { body: '#6a7560', dark: '#252119', shirt: '#3b3b30', pants: '#28271f', blood: '#701313', eyes: '#ffd36a', glow: '#d68f3a' },
    stats: { hp: 190, speed: 1.5, damage: 19, doorDamage: 38, vision: 11, hearing: 16, radius: 0.68, scale: 1.3 },
    pitch: 0.6
  }),
  zombie({
    id: 'z_feral', zombieKind: 'feral', name: 'Fast Feral Zombie', variant: 6,
    desc: 'Lean and screaming. It sprints down the halls and slashes with long claws.',
    colors: { body: '#92977a', dark: '#2b2420', shirt: '#6b3a30', pants: '#312a26', blood: '#7d1414', eyes: '#ff8a6a', glow: '#ff4a2f' },
    stats: { hp: 55, speed: 3.45, damage: 10, doorDamage: 14, vision: 16, hearing: 28, radius: 0.4, scale: 1.0 },
    pitch: 1.32
  }),
  zombie({
    id: 'z_burned', zombieKind: 'burned', name: 'Burned Zombie', variant: 7,
    desc: 'Charred black from the fire that killed it. Embers still glow in its cracks.',
    colors: { body: '#2a2420', dark: '#120d0b', shirt: '#1e1a17', pants: '#151210', blood: '#4a1810', eyes: '#ffb347', glow: '#ff7a1e', ember: '#ff6a2a' },
    stats: { hp: 78, speed: 2.0, damage: 10, doorDamage: 18, vision: 13, hearing: 20, radius: 0.43, scale: 1.0 },
    pitch: 0.9
  }),
  zombie({
    id: 'z_toxic', zombieKind: 'toxic', name: 'Toxic Infected Zombie', variant: 8,
    desc: 'Green pustules pulse across its skin. Every step leaks a sickly glow.',
    colors: { body: '#7f9b6a', dark: '#1d2b1a', shirt: '#3f5a3a', pants: '#263322', blood: '#3f6a17', eyes: '#b6ff5a', glow: '#7dff3a', pustule: '#b7ff42' },
    stats: { hp: 88, speed: 1.9, damage: 11, doorDamage: 20, vision: 14, hearing: 22, radius: 0.45, scale: 1.04 },
    pitch: 1.05
  }),
  zombie({
    id: 'z_ancient', zombieKind: 'ancient', name: 'Ancient Undead', variant: 9,
    desc: 'Dusty bandages and dried bone. Something very old walks inside it.',
    colors: { body: '#b0a58a', dark: '#2b251c', shirt: '#c2b593', pants: '#7d7259', blood: '#571b14', eyes: '#d8f0ff', glow: '#7fd0ff' },
    stats: { hp: 125, speed: 1.75, damage: 14, doorDamage: 26, vision: 15, hearing: 22, radius: 0.46, scale: 1.1 },
    pitch: 0.7
  }),
  zombie({
    id: 'z_cursed', zombieKind: 'cursed', name: 'Cursed Gothic Zombie', variant: 10,
    desc: 'A tattered noble wrapped in a funeral cloak. A cold violet light burns in its chest.',
    colors: { body: '#8a7f9a', dark: '#16101f', shirt: '#2a1b3a', pants: '#1a1324', blood: '#5c1230', eyes: '#e2a8ff', glow: '#a35cff' },
    stats: { hp: 102, speed: 2.3, damage: 13, doorDamage: 20, vision: 16, hearing: 24, radius: 0.45, scale: 1.08 },
    pitch: 0.88
  })
];

/** Four zombie bosses, exclusive to Zombie Horde mode. */
export const ZOMBIE_BOSSES = [
  {
    id: 'z_brute', kind: 'zombie', ai: 'zombie', boss: true, bossKind: 'brute', zombieKind: 'brute',
    name: 'The Brute', role: 'Zombie Boss', title: 'BOSS 1 — THE BRUTE',
    desc: 'A massive mutated zombie. Slow, with heavy melee blows, an area impact slam and knockback.',
    colors: { body: '#65705a', dark: '#1e2118', shirt: '#34382c', pants: '#23261e', blood: '#6e1212', eyes: '#ffcf5a', glow: '#ff8a1e' },
    stats: { hp: 900, speed: 1.45, damage: 32, doorDamage: 78, vision: 16, hearing: 24, radius: 0.95, scale: 1.75 },
    abilities: [], pitch: 0.48
  },
  {
    id: 'z_stalker', kind: 'zombie', ai: 'zombie', boss: true, bossKind: 'stalker', zombieKind: 'stalker',
    name: 'The Stalker', role: 'Zombie Boss', title: 'BOSS 2 — THE STALKER',
    desc: 'A fast intelligent zombie. It flanks, dodges and hunts down isolated targets.',
    colors: { body: '#747b6c', dark: '#1c1f1b', shirt: '#3d2a2c', pants: '#25201f', blood: '#791313', eyes: '#9dff8a', glow: '#5cff6a' },
    stats: { hp: 620, speed: 3.9, damage: 23, doorDamage: 36, vision: 22, hearing: 34, radius: 0.56, scale: 1.28 },
    abilities: [], pitch: 1.34
  },
  {
    id: 'z_abomination', kind: 'zombie', ai: 'zombie', boss: true, bossKind: 'abomination', zombieKind: 'abomination',
    name: 'The Abomination', role: 'Zombie Boss', title: 'BOSS 3 — THE ABOMINATION',
    desc: 'A huge grotesque undead. Wide-area strikes, heavy knockback and a deadly close-range presence.',
    colors: { body: '#5f6d52', dark: '#191d15', shirt: '#3d2a22', pants: '#231d17', blood: '#701010', eyes: '#ff5a3a', glow: '#ff2f1e', pustule: '#c8ff4a' },
    stats: { hp: 1650, speed: 1.3, damage: 42, doorDamage: 88, vision: 15, hearing: 26, radius: 1.18, scale: 2.05 },
    abilities: [], pitch: 0.4
  },
  {
    id: 'z_commander', kind: 'zombie', ai: 'zombie', boss: true, bossKind: 'commander', zombieKind: 'commander',
    name: 'The Commander', role: 'Zombie Boss', title: 'BOSS 4 — THE COMMANDER',
    desc: 'An intelligent armoured undead. It drives nearby zombies at you and calls reinforcements.',
    colors: { body: '#78806c', dark: '#15181c', shirt: '#2b3138', pants: '#1c2025', armor: '#4c5660', blood: '#65100f', eyes: '#ffd86a', glow: '#ffb02e' },
    stats: { hp: 1050, speed: 2.2, damage: 27, doorDamage: 54, vision: 20, hearing: 30, radius: 0.8, scale: 1.48 },
    abilities: [], pitch: 0.74
  }
];

export const ALL_ZOMBIE_DEFS = [...ZOMBIE_TYPES, ...ZOMBIE_BOSSES];

export function zombieDefById(id) {
  return ALL_ZOMBIE_DEFS.find((z) => z.id === id) || ZOMBIE_TYPES[0];
}

/** Pick `count` zombie types for a wave, cycling all 10 looks so every wave mixes variants. */
export function pickZombieDefs(wave = 1, count = 0) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const offset = (Math.max(1, Math.floor(Number(wave) || 1)) - 1) * 3;
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(ZOMBIE_TYPES[(i + offset) % ZOMBIE_TYPES.length]);
  }
  return out;
}

/** A fallen NPC becomes an intelligent zombie that keeps its own look. */
export function convertedZombieDef(survivorDef, scale = 1) {
  const s = Math.max(0.1, Number(scale) || 1);
  const name = survivorDef?.name || 'Survivor';
  return {
    id: `zconv_${survivorDef?.id || 'npc'}`,
    kind: 'zombie', ai: 'zombie', zombieKind: 'converted', converted: true,
    name: `${name} Turned`, baseName: name, survivorId: survivorDef?.id || null,
    desc: `${name} died and came back as an intelligent zombie.`,
    colors: { body: '#6e7d58', dark: '#1f2418', eyes: '#d6ff8f', glow: '#8fbf4a' },
    stats: {
      hp: Math.round(110 * s), speed: 2.55, damage: Math.round(15 * s), doorDamage: Math.round(22 * s),
      vision: 17, hearing: 26, radius: 0.42, scale: 1
    },
    abilities: [], pitch: 0.92
  };
}

/** Remaining wave zombies for the HUD. */
export function hordeWaveStatus(monsters = [], wave = 1) {
  let zombies = 0, bosses = 0, originals = 0;
  for (const m of monsters || []) {
    if (!m || !m.alive || m.waveTag !== wave) continue;
    if (m.isBoss) bosses++;
    else if (m.isZombie) zombies++;
    else originals++;
  }
  return { zombies, bosses, originals, total: zombies + bosses + originals };
}
