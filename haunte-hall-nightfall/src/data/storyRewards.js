/**
 * storyRewards.js — Hell Story reward items: Wayne's Revenge turret and pistol.
 * This file has no imports so content.js can load the items without a cycle.
 * The Hell reward is granted after every campaign, including Wayne's, is
 * beaten on Hell difficulty, or at once when Bram's secret Computer Station is used.
 */
export const WAYNE_REVENGE_TURRET_ID = 'waynesRevenge';
export const WAYNE_REVENGE_GUN_ID = 'waynesRevengePistol';
export const WAYNE_REVENGE_TURRET_DAMAGE = 10000000;
export const WAYNE_REVENGE_GUN_DAMAGE = 500000000;
export const WAYNE_REVENGE_COLOR = '#ff2a2a';

/** Mythic turret: red laser, 10,000,000 damage to bosses and mini bosses only; other zombies become ally NPCs. Each upgrade doubles damage and fire rate; range stays the same. */
export const STORY_REWARD_TURRETS = {
  [WAYNE_REVENGE_TURRET_ID]: {
    id: WAYNE_REVENGE_TURRET_ID,
    name: "Wayne's Revenge",
    icon: '☠',
    kind: 'defense',
    slots: 1,
    behavior: 'wayneTurret',
    modelKind: 'waynesRevenge',
    rarity: 'mythic',
    tier: 'legendary',
    tierName: 'Legendary',
    storyReward: 'hell',
    desc: "Mythic gothic demonic turret. Shoots red lasers. Level 1 deals 10,000,000 damage to bosses and mini bosses only. Each upgrade doubles damage and fire rate. Range stays the same. Any other zombie it hits becomes a friendly NPC: the NPC claims a free room and builds, or fights zombies when all rooms are claimed. Needs no electric. Hell Story reward or unlocked by Bram's Computer Station.",
    cost: { cash: 0 },
    upgrade: { cash: 0 },
    buildTime: 1.2,
    hp: 900,
    damage: WAYNE_REVENGE_TURRET_DAMAGE,
    damagePerLevel: 0,
    fireRate: 1.1,
    fireRatePerLevel: 0,
    range: 28,
    rangePerLevel: 0,
    powerPerShot: 0,
    color: WAYNE_REVENGE_COLOR
  }
};

/** Mythic pistol: homing bullets, 500,000,000 damage to bosses and mini bosses, converts other zombies. */
export const STORY_REWARD_WEAPONS = [
  {
    id: WAYNE_REVENGE_GUN_ID,
    name: "Wayne's Revenge Pistol",
    icon: '☠',
    kind: 'gun',
    rarity: 'mythic',
    tier: 'legendary',
    storyReward: 'hell',
    desc: "Mythic gothic demonic pistol. Every bullet finds the nearest enemy. Bosses and mini bosses take 500,000,000 damage. Other zombies are converted into friendly NPCs that claim rooms and build, or fight when all rooms are claimed. Hell Story reward or unlocked by Bram's Computer Station.",
    damage: 1,
    flatDamage: WAYNE_REVENGE_GUN_DAMAGE,
    range: 999,
    rangePerLevel: 0,
    cooldown: 0.42,
    cooldownPerLevel: 0,
    swing: 0.16,
    pellets: 1,
    cone: Math.PI,
    power: 0,
    homing: true,
    convert: true,
    color: WAYNE_REVENGE_COLOR
  }
];
