/**
 * expansionData.js — static content for the permanent endgame expansion.
 * Everything here is unlocked through gameplay and stored in save.expansion.
 */
import { SURVIVORS, MONSTERS, DIFFICULTIES } from './content.js';
import { STORY_SURVIVORS, STORY_CHAPTERS, STORY_ORDER } from './story.js';
import { HAUNTED_LORE, HAUNTED_LORE_SETS } from './hauntedLore.js';

export const EXPANSION_VERSION = 1;

/* ------------------------------ materials ------------------------------ */
export const MATERIALS = {
  zombieSamples: { id: 'zombieSamples', name: 'Zombie Samples', icon: 'Z', tier: 1, desc: 'Tissue from common undead.' },
  monsterOrgans: { id: 'monsterOrgans', name: 'Monster Organs', icon: 'O', tier: 2, desc: 'Organs from the original monsters.' },
  bossCores: { id: 'bossCores', name: 'Boss Cores', icon: 'B', tier: 3, desc: 'Cores torn from bosses and mini-bosses.' },
  cursedFragments: { id: 'cursedFragments', name: 'Cursed Fragments', icon: 'C', tier: 3, desc: 'Shards of Wayne\'s curse.' },
  engineeringComponents: { id: 'engineeringComponents', name: 'Engineering Components', icon: 'E', tier: 2, desc: 'Gears, relays and machine parts.' },
  medicalResearch: { id: 'medicalResearch', name: 'Medical Research', icon: 'M', tier: 2, desc: 'Clinical records and samples from the medical bay.' },
  ancientArtifacts: { id: 'ancientArtifacts', name: 'Ancient Artifacts', icon: 'A', tier: 4, desc: 'Relics found in hidden rooms and deep expeditions.' },
  experimentalResources: { id: 'experimentalResources', name: 'Experimental Resources', icon: 'X', tier: 5, desc: 'Rare unstable material from legendary research.' }
};
export const MATERIAL_KEYS = Object.keys(MATERIALS);

/* ------------------------- permanent lore archive ------------------------ */
export const LORE_CATEGORIES = [
  { id: 'medical', name: 'Medical Records' },
  { id: 'diary', name: 'Survivor Diaries' },
  { id: 'audio', name: 'Audio Recordings' },
  { id: 'blueprint', name: 'Engineering Blueprints' },
  { id: 'letter', name: 'Hidden Letters' },
  { id: 'photo', name: 'Photographs' },
  { id: 'report', name: 'Research Reports' },
  { id: 'cursed', name: 'Cursed Documents' },
  { id: 'origin', name: 'Monster Origin Records' },
  { id: 'journal', name: 'Wayne\'s Personal Journal' },
  { id: 'evidence', name: 'Evidence from the Medical Bay' },
  { id: 'haunted', name: 'Haunted Halls' }
];

export const LORE_ENTRIES = HAUNTED_LORE;

export const LORE_BY_ID = Object.fromEntries(LORE_ENTRIES.map((e) => [e.id, e]));
export const LORE_SETS = HAUNTED_LORE_SETS;

/* --------------------------- permanent Research Lab --------------------------- */
export const RESEARCH_TIER_NAMES = ['', 'Field Lab I', 'Field Lab II', 'Field Lab III', 'Field Lab IV', 'Legendary Lab'];
export const RESEARCH_TREE = [
  { id: 'ballistics1', name: 'Ballistics I', tier: 1, desc: 'Turret damage +12%.', effect: { turretDmg: 0.12 }, cost: { zombieSamples: 8, engineeringComponents: 2 }, seconds: 20 },
  { id: 'restful_beds', name: 'Restful Beds', tier: 1, desc: 'Bed income +20%.', effect: { bedIncome: 0.20 }, cost: { zombieSamples: 8, medicalResearch: 2 }, seconds: 20 },
  { id: 'field_training', name: 'Field Training', tier: 1, desc: 'Character mastery XP +15%.', effect: { masteryXp: 0.15 }, cost: { zombieSamples: 10 }, seconds: 18 },
  { id: 'sample_analysis', name: 'Sample Analysis', tier: 1, desc: 'Research materials from kills +15%.', effect: { materialGain: 0.15 }, cost: { zombieSamples: 12, medicalResearch: 2 }, seconds: 24 },
  { id: 'weakness_scan', name: 'Weakness Scanner', tier: 2, desc: 'Player and turret damage against zombies +15%.', effect: { zombieDamage: 0.15 }, requires: ['sample_analysis'], cost: { monsterOrgans: 6, medicalResearch: 3 }, seconds: 35 },
  { id: 'reinforced_plating', name: 'Reinforced Plating', tier: 2, desc: 'Damage you take from monsters -10%.', effect: { playerResist: 0.10 }, requires: ['ballistics1'], cost: { monsterOrgans: 6, engineeringComponents: 3 }, seconds: 35 },
  { id: 'turret_optics', name: 'Turret Optics', tier: 2, desc: 'Turret range +12% and fire rate +8%.', effect: { turretRange: 0.12, turretRate: 0.08 }, requires: ['ballistics1'], cost: { monsterOrgans: 6, engineeringComponents: 4 }, seconds: 35 },
  { id: 'secret_scanner', name: 'Secret Room Scanner', tier: 2, desc: 'Reveals secret rooms in the Researcher role and opens labs. Also unlocks the Curse Origins medical bay.', effect: { secretScanner: true }, requires: ['sample_analysis'], cost: { monsterOrgans: 8, cursedFragments: 2 }, seconds: 40 },
  { id: 'cursed_ballistics', name: 'Cursed Ballistics', tier: 3, desc: 'Turret damage +15% and cursed node damage +20%.', effect: { turretDmg: 0.15, nodeDamage: 0.20 }, requires: ['weakness_scan', 'turret_optics'], cost: { bossCores: 2, cursedFragments: 6, engineeringComponents: 6 }, seconds: 55 },
  { id: 'restful_wards', name: 'Restful Wards', tier: 3, desc: 'Bed income +25% and each cleared wave heals you for 8.', effect: { bedIncome: 0.25, waveHeal: 8 }, requires: ['restful_beds'], cost: { bossCores: 2, medicalResearch: 6 }, seconds: 55 },
  { id: 'monster_autopsy', name: 'Monster Autopsy', tier: 3, desc: 'Monster and boss materials +25%.', effect: { materialGain: 0.25 }, requires: ['sample_analysis'], cost: { monsterOrgans: 15, bossCores: 2 }, seconds: 55 },
  { id: 'elite_variants', name: 'Elite Variants', tier: 3, desc: 'Unlocks monster mutations in every mode and adds +15% rare material drops.', effect: { eliteVariants: true, materialGain: 0.15 }, requires: ['weakness_scan'], cost: { bossCores: 3, engineeringComponents: 8, experimentalResources: 1 }, seconds: 60 },
  { id: 'cursed_node_tech', name: 'Cursed Node Technology', tier: 4, choice: 'curse_focus', desc: 'Choice: nodes gain +35% health and Convert cooldown is 25% shorter.', effect: { nodeHp: 0.35, convertCooldown: 0.25 }, requires: ['cursed_ballistics'], cost: { bossCores: 5, cursedFragments: 12, ancientArtifacts: 2 }, seconds: 80 },
  { id: 'warden_aegis', name: 'Warden Aegis', tier: 4, choice: 'curse_focus', desc: 'Choice: damage you take -15% and doors gain +25% health.', effect: { playerResist: 0.15, doorHp: 0.25 }, requires: ['restful_wards'], cost: { bossCores: 5, medicalResearch: 10, ancientArtifacts: 2 }, seconds: 80 },
  { id: 'turret_modifiers', name: 'Turret Modifiers', tier: 4, choice: 'weapon_focus', desc: 'Choice: turret damage +25% and fire rate +12%.', effect: { turretDmg: 0.25, turretRate: 0.12 }, requires: ['cursed_ballistics'], cost: { bossCores: 5, engineeringComponents: 14, ancientArtifacts: 2 }, seconds: 80 },
  { id: 'bed_sanctuary', name: 'Bed Sanctuary', tier: 4, choice: 'weapon_focus', desc: 'Choice: bed income +40% and wave healing +12.', effect: { bedIncome: 0.40, waveHeal: 12 }, requires: ['restful_wards'], cost: { bossCores: 5, medicalResearch: 12, ancientArtifacts: 2 }, seconds: 80 },
  { id: 'legendary_research', name: 'Legendary Research', tier: 5, desc: 'All research materials +30%, mastery XP +15%, and elite research drops are doubled.', effect: { materialGain: 0.30, masteryXp: 0.15, legendaryResearch: true }, requires: ['monster_autopsy', 'elite_variants'], cost: { bossCores: 8, ancientArtifacts: 6, experimentalResources: 4 }, seconds: 120 }
];
export const RESEARCH_BY_ID = Object.fromEntries(RESEARCH_TREE.map((n) => [n.id, n]));

/* ----------------------------- Monster Codex ----------------------------- */
export const CODEX_THRESHOLDS = [10, 50, 100, 250];
export const CODEX_TIER_NAMES = ['Unknown', 'Basic Research', 'Mutations', 'Weakness Data', 'Mastered'];
export const CODEX_BOSS_THRESHOLDS = [1, 3, 5, 10];

const MUTATION_DATA = [
  { id: 'armored', name: 'Armored', color: '#8e98a8', desc: 'Plated hide turns aside 25% of weapon damage.', hp: 1.2, speed: 0.92, damage: 1.0 },
  { id: 'fast', name: 'Fast', color: '#7fe0ff', desc: 'Moves 35% faster and closes distance quickly.', hp: 0.9, speed: 1.35, damage: 1.0 },
  { id: 'regenerative', name: 'Regenerative', color: '#7dff8a', desc: 'Heals 2.5% of maximum health every second.', hp: 1.1, speed: 1.0, damage: 1.0 },
  { id: 'explosive', name: 'Explosive', color: '#ff8a3d', desc: 'Bursts on death, hurting nearby players and structures.', hp: 1.0, speed: 1.0, damage: 1.05 },
  { id: 'venomous', name: 'Venomous', color: '#b7ff42', desc: 'Leaves toxic bursts near its target and deals 15% more damage.', hp: 1.05, speed: 1.0, damage: 1.15 },
  { id: 'cursed', name: 'Cursed', color: '#b35cff', desc: 'Resists turret damage by 20% and hits doors harder.', hp: 1.15, speed: 1.0, damage: 1.1, door: 1.3, turretResist: 0.2 },
  { id: 'teleporting', name: 'Teleporting', color: '#c8a0ff', desc: 'Blinks short distances toward its prey every few seconds.', hp: 1.0, speed: 1.0, damage: 1.0 },
  { id: 'resistant', name: 'Resistant', color: '#e8cf8d', desc: 'Takes 30% less damage from turrets and traps.', hp: 1.1, speed: 1.0, damage: 1.0, turretResist: 0.3 },
  { id: 'berserker', name: 'Berserker', color: '#ff4a4a', desc: 'Doubles its attack speed when below half health.', hp: 1.0, speed: 1.05, damage: 1.15 },
  { id: 'tactical', name: 'Tactical', color: '#d1b45a', desc: 'Targets doors with +35% door damage and moves in pairs.', hp: 1.05, speed: 1.05, damage: 1.05, door: 1.35 }
];
export const MUTATIONS = MUTATION_DATA;
export const MUTATION_BY_ID = Object.fromEntries(MUTATION_DATA.map((m) => [m.id, m]));

/* --------------------------- Character Mastery --------------------------- */
export const MASTERY_MAX = 50;
export const MASTERY_REWARDS = [
  { level: 5, type: 'title', name: 'Initiate', desc: 'A character title.' },
  { level: 10, type: 'perk', name: 'Perk Insight I', desc: 'Character perk strength +5%.' },
  { level: 15, type: 'materials', amount: 6, name: 'Field Cache', desc: 'Research materials for this character\'s role.' },
  { level: 20, type: 'perk', name: 'Perk Insight II', desc: 'Character perk strength +5%.' },
  { level: 25, type: 'materials', amount: 8, name: 'Veteran Cache', desc: 'Rare research materials.' },
  { level: 30, type: 'effect', name: 'Mastery Aura', desc: 'A permanent visual aura on this character.' },
  { level: 35, type: 'perk', name: 'Perk Insight III', desc: 'Character perk strength +5%.' },
  { level: 40, type: 'title', name: 'Veteran', desc: 'A veteran character title.' },
  { level: 45, type: 'materials', amount: 12, name: 'Master Cache', desc: 'Rare research materials.' },
  { level: 50, type: 'cosmetic', name: 'Mastery Outfit', desc: 'The exclusive mastery outfit.' }
];

const CHALLENGE_SETS = {
  Builder: [
    { id: 'build_12', desc: 'Construct 12 structures.', stat: 'build', goal: 12 },
    { id: 'upgrade_10', desc: 'Upgrade structures 10 times.', stat: 'upgrade', goal: 10 },
    { id: 'repair_5', desc: 'Repair 5 structures.', stat: 'repair', goal: 5 },
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 }
  ],
  Fighter: [
    { id: 'kills_60', desc: 'Defeat 60 enemies in direct combat.', stat: 'kill', goal: 60 },
    { id: 'bosses_5', desc: 'Defeat 5 bosses or mini-bosses.', stat: 'bossKill', goal: 5 },
    { id: 'ability_5', desc: 'Use your survivor ability 5 times.', stat: 'ability', goal: 5 },
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 }
  ],
  Scavenger: [
    { id: 'scrap_30', desc: 'Collect 30 scrap piles.', stat: 'scrap', goal: 30 },
    { id: 'lore_5', desc: 'Discover 5 lore entries.', stat: 'lore', goal: 5 },
    { id: 'build_10', desc: 'Construct 10 structures.', stat: 'build', goal: 10 },
    { id: 'waves_20', desc: 'Survive 20 waves.', stat: 'wave', goal: 20 }
  ],
  Medic: [
    { id: 'heal_10', desc: 'Heal yourself or a survivor 10 times.', stat: 'heal', goal: 10 },
    { id: 'med_2', desc: 'Build 2 Health Stations.', stat: 'kind:medStation', goal: 2 },
    { id: 'lore_8', desc: 'Discover 8 lore entries.', stat: 'lore', goal: 8 },
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 }
  ],
  Researcher: [
    { id: 'lore_12', desc: 'Discover 12 lore entries.', stat: 'lore', goal: 12 },
    { id: 'research_4', desc: 'Complete 4 Research Lab projects.', stat: 'researchDone', goal: 4 },
    { id: 'bosses_3', desc: 'Defeat 3 bosses.', stat: 'bossKill', goal: 3 },
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 }
  ],
  Engineer: [
    { id: 'turret_6', desc: 'Build 6 turrets.', stat: 'turret', goal: 6 },
    { id: 'turret_upgrade_6', desc: 'Upgrade turrets 6 times.', stat: 'turretUpgrade', goal: 6 },
    { id: 'repair_5', desc: 'Repair 5 structures.', stat: 'repair', goal: 5 },
    { id: 'waves_20', desc: 'Survive 20 waves.', stat: 'wave', goal: 20 }
  ],
  'The Quiet One': [
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 },
    { id: 'lore_5', desc: 'Discover 5 lore entries.', stat: 'lore', goal: 5 },
    { id: 'bosses_3', desc: 'Defeat 3 bosses.', stat: 'bossKill', goal: 3 },
    { id: 'hidden_2', desc: 'Discover 2 hidden rooms.', stat: 'hiddenRoom', goal: 2 }
  ],
  Leader: [
    { id: 'ally_waves_15', desc: 'Survive 15 waves with an NPC ally alive.', stat: 'allyWave', goal: 15 },
    { id: 'build_10', desc: 'Construct 10 structures.', stat: 'build', goal: 10 },
    { id: 'heal_5', desc: 'Heal 5 times.', stat: 'heal', goal: 5 },
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 }
  ],
  Runner: [
    { id: 'scrap_30', desc: 'Collect 30 scrap piles.', stat: 'scrap', goal: 30 },
    { id: 'waves_30', desc: 'Survive 30 waves.', stat: 'wave', goal: 30 },
    { id: 'bosses_3', desc: 'Defeat 3 bosses.', stat: 'bossKill', goal: 3 },
    { id: 'hidden_2', desc: 'Discover 2 hidden rooms.', stat: 'hiddenRoom', goal: 2 }
  ],
  'Nighter Porter': [
    { id: 'claim_3', desc: 'Claim 3 rooms in one campaign playthrough.', stat: 'claim', goal: 3 },
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 },
    { id: 'lore_5', desc: 'Discover 5 lore entries.', stat: 'lore', goal: 5 },
    { id: 'build_8', desc: 'Construct 8 structures.', stat: 'build', goal: 8 }
  ],
  Cursed: [
    { id: 'nodes_10', desc: 'Destroy or defend 10 cursed nodes.', stat: 'node', goal: 10 },
    { id: 'convert_5', desc: 'Convert 5 survivors into monsters.', stat: 'convert', goal: 5 },
    { id: 'guardian_5', desc: 'Use the Guardian ability 5 times.', stat: 'guardian', goal: 5 },
    { id: 'waves_10', desc: 'Survive 10 waves or nights.', stat: 'wave', goal: 10 }
  ],
  Broker: [
    { id: 'waves_20', desc: 'Survive 20 waves.', stat: 'wave', goal: 20 },
    { id: 'lore_5', desc: 'Discover 5 lore entries.', stat: 'lore', goal: 5 },
    { id: 'bosses_3', desc: 'Defeat 3 bosses.', stat: 'bossKill', goal: 3 },
    { id: 'build_8', desc: 'Construct 8 structures.', stat: 'build', goal: 8 }
  ],
  Bruiser: [
    { id: 'kills_60', desc: 'Defeat 60 enemies in direct combat.', stat: 'kill', goal: 60 },
    { id: 'bosses_4', desc: 'Defeat 4 bosses or mini-bosses.', stat: 'bossKill', goal: 4 },
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 },
    { id: 'ability_3', desc: 'Use your survivor ability 3 times.', stat: 'ability', goal: 3 }
  ],
  Guardian: [
    { id: 'guardian_5', desc: 'Use the Guardian ability 5 times.', stat: 'guardian', goal: 5 },
    { id: 'waves_25', desc: 'Survive 25 waves.', stat: 'wave', goal: 25 },
    { id: 'bosses_4', desc: 'Defeat 4 bosses.', stat: 'bossKill', goal: 4 },
    { id: 'lore_8', desc: 'Discover 8 lore entries.', stat: 'lore', goal: 8 }
  ]
};
export function challengesFor(id) {
  const s = SURVIVORS.find((x) => x.id === id);
  return CHALLENGE_SETS[s?.role] || CHALLENGE_SETS.Fighter;
}

/* ------------------------------- Titles ------------------------------- */
export const TITLES = {
  survivor: { id: 'survivor', name: 'Survivor', desc: 'Complete a full 10-night match.', cond: { stat: 'nights', min: 10 } },
  monster_hunter: { id: 'monster_hunter', name: 'Monster Hunter', desc: 'Defeat 100 enemies.', cond: { codexKills: 100 } },
  engineer: { id: 'engineer', name: 'Engineer', desc: 'Complete 3 Research Lab projects.', cond: { researchDone: 3 } },
  researcher: { id: 'researcher', name: 'Researcher', desc: 'Complete 6 Research Lab projects.', cond: { researchDone: 6 } },
  curse_breaker: { id: 'curse_breaker', name: 'Curse Breaker', desc: 'Complete the Curse Origins quest.', cond: { questDone: true } },
  waynes_ally: { id: 'waynes_ally', name: 'Wayne\'s Ally', desc: 'Complete Wayne\'s cursed campaign.', cond: { storyCampaign: 'wayne' } },
  waynes_enemy: { id: 'waynes_enemy', name: 'Wayne\'s Enemy', desc: 'Banish enemy Wayne by destroying every cursed node.', cond: { counter: 'wayneBanish', min: 1 } },
  guardian: { id: 'guardian', name: 'Guardian', desc: 'Use the Guardian ability 10 times.', cond: { counter: 'guardian', min: 10 } },
  master_builder: { id: 'master_builder', name: 'Master Builder', desc: 'Build 100 structures.', cond: { stat: 'built', min: 100 } },
  endless_survivor: { id: 'endless_survivor', name: 'Endless Survivor', desc: 'Reach Wave 25 in Endless or Zombie Horde.', cond: { stat: 'bestEndless', min: 25 } },
  boss_slayer: { id: 'boss_slayer', name: 'Boss Slayer', desc: 'Defeat 25 bosses.', cond: { counter: 'bossKills', min: 25 } },
  gothic_master: { id: 'gothic_master', name: 'Gothic Master', desc: 'Own 5 Gothic character skins.', cond: { themeOwned: { theme: 'gothic', min: 5 } } },
  tactical_specialist: { id: 'tactical_specialist', name: 'Tactical Specialist', desc: 'Own 3 Tactical skins.', cond: { themeOwned: { theme: 'tactical', min: 3 } } },
  demonic_champion: { id: 'demonic_champion', name: 'Demonic Champion', desc: 'Complete Wayne\'s campaign and survive Corruption Night 5.', cond: { all: [{ storyCampaign: 'wayne' }, { corruptionNight: 5 }] } },
  heavenly_protector: { id: 'heavenly_protector', name: 'Heavenly Protector', desc: 'Complete every Guardian challenge.', cond: { charChallenges: 'jess' } },
  lore_keeper: { id: 'lore_keeper', name: 'Lore Keeper', desc: 'Discover 30 Lore Archive entries.', cond: { loreTotal: 30 } },
  secret_hunter: { id: 'secret_hunter', name: 'Secret Hunter', desc: 'Discover every hidden room variant.', cond: { hiddenVariants: 8 } },
  hall_legend: { id: 'hall_legend', name: 'Hall Legend', desc: 'Reach mastery 50 with any character.', cond: { masteryMax: 50 }, hidden: true },
  abyss_walker: { id: 'abyss_walker', name: 'Abyss Walker', desc: 'Win a match on Abyssal difficulty.', cond: { curseWin: 'abyssal' }, hidden: true },
  cursed_sovereign: { id: 'cursed_sovereign', name: 'Cursed Sovereign', desc: 'Win a match on Legendary difficulty.', cond: { curseWin: 'legendary' }, hidden: true },
  expedition_veteran: { id: 'expedition_veteran', name: 'Expedition Veteran', desc: 'Extract from Roguelike Expedition at depth 8.', cond: { expeditionDepth: 8 }, hidden: true },
  boss_rush_legend: { id: 'boss_rush_legend', name: 'Boss Rush Legend', desc: 'Clear Cursed Boss Rush.', cond: { bossRushTier: 'cursed' }, hidden: true },
  contract_keeper: { id: 'contract_keeper', name: 'Contract Keeper', desc: 'Claim 15 contracts.', cond: { counter: 'contractsClaimed', min: 15 }, hidden: true }
};

export const EXPANSION_ACHIEVEMENTS = [
  { id: 'exp_survivor', name: 'Survivor', desc: 'Win a full standard 10-night match.', cond: { stat: 'survivorWins', min: 1 } },
  { id: 'exp_monster_hunter', name: 'Monster Hunter', desc: 'Reach 100 Codex kills.', cond: { codexKills: 100 }, title: 'monster_hunter' },
  { id: 'exp_engineer', name: 'Engineer', desc: 'Complete 3 Research Lab projects.', cond: { researchDone: 3 }, title: 'engineer' },
  { id: 'exp_researcher', name: 'Researcher', desc: 'Complete 6 Research Lab projects.', cond: { researchDone: 6 }, title: 'researcher' },
  { id: 'exp_curse_breaker', name: 'Curse Breaker', desc: 'Complete the Curse Origins quest.', cond: { questDone: true }, title: 'curse_breaker' },
  { id: 'exp_waynes_ally', name: 'Wayne\'s Ally', desc: 'Complete Wayne\'s cursed campaign.', cond: { storyCampaign: 'wayne' }, title: 'waynes_ally' },
  { id: 'exp_waynes_enemy', name: 'Wayne\'s Enemy', desc: 'Banish enemy Wayne in Story Mode.', cond: { counter: 'wayneBanish', min: 1 }, title: 'waynes_enemy' },
  { id: 'exp_guardian', name: 'Guardian', desc: 'Complete every Guardian challenge.', cond: { charChallenges: 'jess' }, title: 'guardian' },
  { id: 'exp_master_builder', name: 'Master Builder', desc: 'Build 100 structures.', cond: { stat: 'built', min: 100 }, title: 'master_builder' },
  { id: 'exp_endless', name: 'Endless Survivor', desc: 'Reach Wave 25 in Endless or Zombie Horde.', cond: { stat: 'bestEndless', min: 25 }, title: 'endless_survivor' },
  { id: 'exp_boss_slayer', name: 'Boss Slayer', desc: 'Defeat 25 bosses.', cond: { counter: 'bossKills', min: 25 }, title: 'boss_slayer' },
  { id: 'exp_gothic_master', name: 'Gothic Master', desc: 'Own 5 Gothic character skins.', cond: { themeOwned: { theme: 'gothic', min: 5 } }, title: 'gothic_master' },
  { id: 'exp_tactical', name: 'Tactical Specialist', desc: 'Own 3 Tactical skins.', cond: { themeOwned: { theme: 'tactical', min: 3 } }, title: 'tactical_specialist' },
  { id: 'exp_demonic', name: 'Demonic Champion', desc: 'Complete Wayne\'s campaign and survive Corruption Night 5.', cond: { all: [{ storyCampaign: 'wayne' }, { corruptionNight: 5 }] }, title: 'demonic_champion' },
  { id: 'exp_heavenly', name: 'Heavenly Protector', desc: 'Complete every Guardian challenge.', cond: { charChallenges: 'jess' }, title: 'heavenly_protector' },
  { id: 'exp_lore_keeper', name: 'Lore Keeper', desc: 'Discover 30 lore entries.', cond: { loreTotal: 30 }, title: 'lore_keeper' },
  { id: 'exp_secret_hunter', name: 'Secret Hunter', desc: 'Discover all 8 hidden room variants.', cond: { hiddenVariants: 8 }, title: 'secret_hunter' },
  { id: 'exp_all_lore', name: 'Archive Complete', desc: 'Complete the entire Lore Archive and all lore sets.', cond: { allLoreSets: true }, hidden: true },
  { id: 'exp_all_lore_entries', name: 'Every Page', desc: 'Discover every Lore Archive entry.', cond: { allLore: true }, hidden: true },
  { id: 'exp_all_secret_bosses', name: 'Secret Breaker', desc: 'Defeat all 4 secret bosses.', cond: { secretBosses: 4 }, title: 'secret_hunter', hidden: true },
  { id: 'exp_mutation_pair', name: 'Armoured Regeneration', desc: 'Defeat an Armored Regenerative monster.', cond: { counter: 'combo:armored+regenerative', min: 1 }, hidden: true },
  { id: 'exp_mutation_boom', name: 'Short Fuse', desc: 'Defeat a Fast Explosive monster.', cond: { counter: 'combo:fast+explosive', min: 1 }, hidden: true },
  { id: 'exp_mutation_blink', name: 'Now You See It', desc: 'Defeat a Cursed Teleporting boss.', cond: { counter: 'combo:cursed+teleporting', min: 1 }, hidden: true },
  { id: 'exp_mutation_wall', name: 'Unbreakable', desc: 'Defeat a Regenerative Resistant monster.', cond: { counter: 'combo:regenerative+resistant', min: 1 }, hidden: true },
  { id: 'exp_nightmare_rush', name: 'Nightmare Runner', desc: 'Clear Nightmare Boss Rush.', cond: { bossRushTier: 'nightmare' }, title: 'boss_rush_legend', hidden: true },
  { id: 'exp_expedition', name: 'Deep Extractor', desc: 'Extract from Roguelike Expedition at depth 8.', cond: { expeditionDepth: 8 }, title: 'expedition_veteran', hidden: true },
  { id: 'exp_corruption', name: 'Cursed Territory', desc: 'Survive Corruption Night 10.', cond: { corruptionNight: 10 }, hidden: true },
  { id: 'exp_abyssal', name: 'Abyss Walker', desc: 'Win on Abyssal or Legendary difficulty.', cond: { any: [{ curseWin: 'abyssal' }, { curseWin: 'legendary' }] }, title: 'abyss_walker', hidden: true },
  { id: 'exp_all_campaigns', name: 'Every Survivor', desc: 'Complete every survivor campaign and Wayne\'s campaign.', cond: { allCampaigns: true }, hidden: true },
  { id: 'exp_prestige10', name: 'Eternal Return', desc: 'Reach Prestige 10.', cond: { prestige: 10 }, hidden: true },
  { id: 'exp_mastery50', name: 'Hall Legend', desc: 'Reach mastery 50 with any character.', cond: { masteryMax: 50 }, title: 'hall_legend', hidden: true },
  { id: 'exp_all_mastery', name: 'Everyone\'s Story', desc: 'Unlock every character mastery track (level 5 with every character).', cond: { allMastery: 5 }, hidden: true },
  { id: 'exp_lab_master', name: 'Legendary Lab', desc: 'Reach Research Lab tier 5.', cond: { researchTier: 5 }, hidden: true },
  { id: 'exp_contracts', name: 'Contract Keeper', desc: 'Claim 15 contracts.', cond: { counter: 'contractsClaimed', min: 15 }, title: 'contract_keeper', hidden: true }
];

/* ------------------------------ Cosmetics ------------------------------ */
export const THEME_INFO = {
  gothic: { id: 'gothic', name: 'Gothic', desc: 'Black steel, dark metal, gothic symbols and crimson detail.', glow: '#c8382f', metal: '#1c1c24', trim: '#b3121e' },
  tactical: { id: 'tactical', name: 'Tactical', desc: 'Reinforced military gear, utility markings and combat-ready cloth.', glow: '#d1b45a', metal: '#3b4a3a', trim: '#a9c46c' },
  demonic: { id: 'demonic', name: 'Demonic', desc: 'Horns, corrupted armor, burning red effects and cursed symbols.', glow: '#ff5a2a', metal: '#2a0f14', trim: '#ff3b1f' },
  heavenly: { id: 'heavenly', name: 'Heavenly', desc: 'White and gold armor, angelic symbols and radiant light.', glow: '#ffd76a', metal: '#e8e2d2', trim: '#fff1b8' }
};
const ROLE_LOOK = {
  Builder: 'Reinforced work apron with a riveted shoulder guard.',
  Fighter: 'Sparring harness and a short armored coat.',
  Scavenger: 'Layered field scarf, tool belt and patched sleeves.',
  Medic: 'Field coat with a lit medical sigil on the chest.',
  Researcher: 'Long lab coat with a shoulder lamp and record satchel.',
  Engineer: 'Tool harness, welding visor and insulated gloves.',
  'The Quiet One': 'Deep hood and wrapped sleeves with silent-sole boots.',
  Leader: 'High collar coat and a long command sash.',
  Runner: 'Light flight vest, fitted leggings and a runner\'s satchel.',
  'Nighter Porter': 'Key-ring coat with brass buttons and a porter\'s cap.',
  Cursed: 'Torn high-collar coat over a cold blue diamond sigil.',
  Broker: 'Tailored trade coat with gold-trimmed cuffs and ledger chains.',
  Bruiser: 'Heavy padded vest, taped knuckles and a torn mantle.',
  Guardian: 'Round guard shield harness and a bright ward cloak.'
};
const EXTRA_SKINS = [
  { id: 'char:mara:exclusive_prestige', character: 'mara', theme: 'exclusive', name: 'Mara — Veteran Porter', desc: 'A sovereign night uniform in black, gold and crimson. The keys on her coat glow with prestige light.', rule: { prestige: 10 }, req: 'Reach Prestige 10.', colors: { shirt: '#1a1620', pants: '#0e0d12', accent: '#ffd76a', hair: '#241b18' }, overlay: 'prestige' },
  { id: 'char:kestrel:exclusive_lab', character: 'kestrel', theme: 'exclusive', name: 'Kestrel — Archive Lab Coat', desc: 'A white-gold lab coat with an orbiting lore halo. Her records are finally complete.', rule: { loreSet: 'monsterExperiments' }, req: 'Complete The Monster Experiments lore set.', colors: { shirt: '#efe7d8', pants: '#b9a77c', accent: '#ffd76a', hair: '#4a3a30' }, overlay: 'heavenly' },
  { id: 'char:wayne:exclusive_cursebreaker', character: 'wayne', theme: 'exclusive', name: 'Wayne — Cursebreaker', desc: 'Cracked black armor with a sky-blue node heart. The curse serves him now.', rule: { questDone: true }, req: 'Complete the Curse Origins quest.', colors: { shirt: '#141a24', pants: '#0b0d12', accent: '#8fe8ff', hair: '#1c1a1c', skin: '#cfd7e2' }, overlay: 'prestige' },
  { id: 'char:wayne:exclusive_cursed', character: 'wayne', theme: 'exclusive', name: 'Wayne — Cursed Sovereign', desc: 'A horned mantle over a Crimson Court uniform. He rules the hall that kept him.', rule: { bossRushTier: 'cursed' }, req: 'Complete Cursed Boss Rush.', colors: { shirt: '#2a0a12', pants: '#15070b', accent: '#ff8a3d', hair: '#1a0c0d', skin: '#d8c4d0' }, overlay: 'demonic' },
  { id: 'char:jess:exclusive_aegis', character: 'jess', theme: 'exclusive', name: 'Jess — Legendary Aegis', desc: 'Radiant plate with a double halo and a shield crest that burns like dawn.', rule: { curseWin: 'legendary' }, req: 'Win any survivor match on Legendary difficulty.', colors: { shirt: '#f4eedf', pants: '#cbb98a', accent: '#fff1b8', hair: '#e8dcc0' }, overlay: 'heavenly' }
];
const COSMETICS = [
  { id: 'char:default', kind: 'character', character: 'all', theme: 'default', name: 'Default Appearance', desc: 'The original Blackwood look.', rule: { always: true }, req: 'Unlocked from the start.', colors: {}, overlay: 'none' }
];
for (const s of SURVIVORS) {
  const id = s.id;
  const roleLook = ROLE_LOOK[s.role] || 'A tailored field outfit.';
  const mk = (theme, name, desc, rule, req, colors, overlay) => COSMETICS.push({ id: `char:${id}:${theme}`, kind: 'character', character: id, theme, name: `${s.name} — ${name}`, desc, rule, req, colors, overlay });
  mk('gothic', 'Gothic', `${roleLook} Reworked in black steel with crimson trim and a gothic crest.`, { any: [{ mastery: { char: id, min: 10 } }, ...(id === 'mara' ? [{ storyCampaign: 'mara' }] : []), ...(id === 'wayne' ? [{ loreSet: 'wayneRecords' }] : []), ...(id === 'ellis' ? [{ storyChapter: { campaign: 'ellis', chapter: 3 } }] : []), ...(id === 'ivo' ? [{ storyChapter: { campaign: 'ivo', chapter: 4 } }] : [])] }, id === 'mara' ? 'Complete Mara Vance\'s campaign (or reach Mara mastery 10).' : id === 'wayne' ? 'Complete Wayne\'s Medical Records lore set (or reach Wayne mastery 10).' : id === 'ellis' ? 'Complete Ellis Chapter 3 (or reach Ellis mastery 10).' : id === 'ivo' ? 'Complete Ivo Chapter 4 (or reach Ivo mastery 10).' : `Reach ${s.name} mastery 10.`, { shirt: '#191922', pants: '#101016', accent: '#c8382f', hair: '#18141a', metal: '#2a2a34', trim: '#b3121e' }, 'gothic');
  mk('tactical', 'Tactical', `${roleLook} Rebuilt as reinforced military gear with utility markings.`, id === 'juno' ? { gladiatorWave: 10 } : id === 'kestrel' ? { researchTier: 5 } : { mastery: { char: id, min: 20 } }, id === 'juno' ? 'Reach Gladiator best Wave 10.' : id === 'kestrel' ? 'Reach Research Lab tier 5.' : `Reach ${s.name} mastery 20.`, { shirt: '#3b4a3a', pants: '#2a2f2a', accent: '#d1b45a', metal: '#4c5a48', trim: '#a9c46c' }, 'tactical');
  mk('demonic', 'Demonic', `${roleLook} Corrupted by black-crimson fire, horns and burning symbols.`, id === 'wayne' ? { storyCampaign: 'wayne' } : id === 'mara' ? { corruptionNight: 3 } : { mastery: { char: id, min: 30 } }, id === 'wayne' ? 'Complete Wayne\'s cursed campaign.' : id === 'mara' ? 'Survive Corruption Night 3.' : `Reach ${s.name} mastery 30.`, { shirt: '#2a0f14', pants: '#170b0d', accent: '#ff5a2a', hair: '#160d0c', metal: '#3a1418', trim: '#ff3b1f' }, 'demonic');
  mk('heavenly', 'Heavenly', `${roleLook} Reforged in white and gold with angelic symbols and radiant light.`, id === 'jess' ? { charChallenges: 'jess' } : id === 'kestrel' ? { allLore: true } : id === 'sable' ? { mastery: { char: 'sable', min: 25 } } : { mastery: { char: id, min: 35 } }, id === 'jess' ? 'Complete every Guardian challenge.' : id === 'kestrel' ? 'Complete every Lore Archive entry.' : id === 'sable' ? 'Reach Sable mastery 25.' : `Reach ${s.name} mastery 35.`, { shirt: '#ebe4d4', pants: '#c8b98e', accent: '#ffd76a', hair: '#e2d6b8', metal: '#fff6dd', trim: '#fff1b8' }, 'heavenly');
  COSMETICS.push({ id: `char:${id}:mastery`, kind: 'character', character: id, theme: 'mastery', name: `${s.name} — Mastery Outfit`, desc: `The exclusive level 50 mastery outfit for ${s.name}. Black, gold and ${s.accent} with a personal sigil.`, rule: { mastery: { char: id, min: 50 } }, req: `Reach ${s.name} mastery 50.`, colors: { shirt: '#14121b', pants: '#0c0b10', accent: s.accent, hair: s.hair, metal: '#d8b25a', trim: s.accent }, overlay: 'mastery' });
}
for (const x of EXTRA_SKINS) COSMETICS.push({ ...x, kind: 'character' });
const STRUCTURE_SKINS = [
  ['gothic', 'Gothic', 'Black steel housing, gothic engravings and crimson energy.', { allSurvivorCampaigns: true }, 'Complete all ten survivor campaigns.', 'bed:gothic', 'Gothic Bed', 'Black iron frame, dark wood and gothic carvings.', { loreSet: 'wayneRecords' }, 'Complete Wayne\'s Medical Records lore set.'],
  ['tactical', 'Tactical', 'Military housing, reinforced armor plates and utility markings.', { bossRushTier: 'advanced' }, 'Clear Advanced Boss Rush.', 'bed:tactical', 'Tactical Bed', 'Reinforced steel frame with military sleeping gear and utility webbing.', { gladiatorWave: 10 }, 'Reach Gladiator best Wave 10.'],
  ['demonic', 'Demonic', 'Corrupted metal with burning runes and cursed symbols.', { secretBosses: 4 }, 'Defeat all four secret bosses.', 'bed:demonic', 'Demonic Bed', 'Corrupted frame with cursed energy and burning diamond symbols.', { corruptionNight: 10 }, 'Survive Corruption Night 10.'],
  ['heavenly', 'Heavenly', 'White and gold housing with radiant energy and celestial markings.', { allLoreSets: true }, 'Complete every Lore Archive set.', 'bed:heavenly', 'Heavenly Bed', 'White and gold frame with radiant cloth and celestial motifs.', { charChallenges: 'jess' }, 'Complete every Guardian challenge.']
];
for (const [id, name, desc, rule, req, bid, bname, brule, breq] of STRUCTURE_SKINS) {
  COSMETICS.push({ id: `turret:${id}`, kind: 'turret', character: 'all', theme: id, name: `${name} Turret`, desc, rule, req, colors: { metal: THEME_INFO[id].metal, trim: THEME_INFO[id].trim, glow: THEME_INFO[id].glow }, overlay: id });
  COSMETICS.push({ id: bid, kind: 'bed', character: 'all', theme: id, name: bname, desc, rule: brule, req: breq, colors: { metal: THEME_INFO[id].metal, trim: THEME_INFO[id].trim, glow: THEME_INFO[id].glow }, overlay: id });
}
COSMETICS.push({ id: 'turret:prestige', kind: 'turret', character: 'all', theme: 'exclusive', name: 'Prestige Turret', desc: 'A black-gold turret with a rotating star core. Raised to prestige level 10.', rule: { counter: 'turretLevel10', min: 1 }, req: 'Raise any turret to level 10.', colors: { metal: '#1a1a22', trim: '#ffd76a', glow: '#ffe07a' }, overlay: 'prestige' });
COSMETICS.push({ id: 'bed:bossrush', kind: 'bed', character: 'all', theme: 'exclusive', name: 'Boss Slayer Bed', desc: 'A horned trophy bed wrapped in boss-core light. Earned in Nightmare Boss Rush.', rule: { bossRushTier: 'nightmare' }, req: 'Complete Nightmare Boss Rush.', colors: { metal: '#241820', trim: '#c8382f', glow: '#ff5a2a' }, overlay: 'demonic' });
COSMETICS.push({ id: 'bed:prestige', kind: 'bed', character: 'all', theme: 'exclusive', name: 'Prestige Bed', desc: 'A sovereign bed in black and gold. Earned by prestiging a turret to level 10.', rule: { counter: 'turretLevel10', min: 1 }, req: 'Raise any turret to level 10.', colors: { metal: '#191922', trim: '#ffd76a', glow: '#ffe07a' }, overlay: 'prestige' });
export const COSMETIC_LIST = COSMETICS;
export const COSMETIC_BY_ID = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));

/* ------------------------- Legendary equipment ------------------------- */
export const EQUIPMENT_CATEGORIES = ['weapon', 'turret', 'defensive', 'character', 'cursed', 'medical', 'engineering'];
export const EQUIPMENT = [
  { id: 'cursebreaker_edge', name: 'Cursebreaker Edge', category: 'weapon', rarity: 'legendary', icon: '⚔', desc: 'A blade folded around a broken node shard. Deals +35% damage to bosses, mini-bosses and secret bosses.', effect: { bossDamage: 0.35 }, source: 'Boss drops and Cursed Boss Rush' },
  { id: 'grave_lantern', name: 'Gravekeeper\'s Lantern', category: 'engineering', rarity: 'rare', icon: '✦', desc: 'Reveals secret rooms to any character and adds +15% lore-related mastery XP.', effect: { secretRadar: true, masteryXp: 0.15 }, source: 'Hidden rooms and Boss Rush' },
  { id: 'aegis_anchor', name: 'Aegis Anchor', category: 'defensive', rarity: 'legendary', icon: '⛨', desc: 'Door health +35% and survives one fatal blow per match.', effect: { doorHp: 0.35, revive: 1 }, source: 'Nightmare Boss Rush and guardian rooms' },
  { id: 'medics_eternity', name: 'Medic\'s Eternity', category: 'medical', rarity: 'rare', icon: '✚', desc: 'Restores 2 health per second when out of combat and each cleared wave heals +15.', effect: { regen: 2, waveHeal: 15 }, source: 'Wayne\'s Medical Records and expedition labs' },
  { id: 'engineers_constant', name: 'Engineer\'s Constant', category: 'engineering', rarity: 'legendary', icon: '⚙', desc: 'Turrets deal +22% damage and fire 12% faster. Opens sealed engine rooms.', effect: { turretDmg: 0.22, turretRate: 0.12, opensEngineRoom: true }, source: 'Engineer hidden rooms and Research Lab' },
  { id: 'brokers_ledger', name: 'Broker\'s Ledger', category: 'character', rarity: 'rare', icon: '▤', desc: 'All resources +25% and start each match with +300 cash.', effect: { resourceGain: 0.25, startCash: 300 }, source: 'Expedition extraction and bosses' },
  { id: 'wardens_key', name: 'Warden\'s Key', category: 'defensive', rarity: 'rare', icon: '⚿', desc: 'Doors gain +25% health and a 250-point shield on claim.', effect: { doorHp: 0.25, doorShield: 250 }, source: 'Boss drops and Gladiator waves' },
  { id: 'researchers_prism', name: 'Researcher\'s Prism', category: 'engineering', rarity: 'rare', icon: '◈', desc: 'Research gained +30% and research materials +20%.', effect: { researchGain: 0.30, materialGain: 0.20 }, source: 'Monster Experiments lore set and Codex bosses' },
  { id: 'void_compass', name: 'Void Compass', category: 'cursed', rarity: 'legendary', icon: '✧', desc: 'Convert cooldown -25% and cursed nodes take +30% damage from your attacks.', effect: { convertCooldown: 0.25, nodeDamage: 0.30 }, source: 'Cursed Boss Rush and secret bosses' },
  { id: 'tactical_beacon', name: 'Tactical Beacon', category: 'character', rarity: 'legendary', icon: '⌖', desc: 'Survive one fatal blow per match and boost allied strikes by 25%.', effect: { revive: 1, allyDamage: 0.25 }, source: 'Cursed difficulty and Tactical contracts' },
  { id: 'abyssal_core', name: 'Abyssal Core', category: 'cursed', rarity: 'legendary', icon: '●', desc: 'Turrets +15% damage, incoming damage -12% and XP +20%.', effect: { turretDmg: 0.15, playerResist: 0.12, xpGain: 0.20 }, source: 'Abyssal or Legendary difficulty and secret bosses' },
  { id: 'heavenly_crown', name: 'Heavenly Crown', category: 'character', rarity: 'legendary', icon: '♛', desc: 'Each cleared wave heals +20, mastery XP +20% and Guardian gains +1 charge.', effect: { waveHeal: 20, masteryXp: 0.20, guardianCharges: 1 }, source: 'Guardian\'s History and Heavenly contracts' },
  { id: 'plague_heart', name: 'Plague Heart', category: 'cursed', rarity: 'rare', icon: '♥', desc: 'Damage against zombies +25% and mutation material drops +25%.', effect: { zombieDamage: 0.25, materialGain: 0.25 }, source: 'Monster Nest and expedition bosses' },
  { id: 'tinkerers_brace', name: 'Tinkerer\'s Brace', category: 'engineering', rarity: 'rare', icon: '⚒', desc: 'Turrets +12% damage and fire rate. Research Lab projects finish 20% faster.', effect: { turretDmg: 0.12, turretRate: 0.12, researchSpeed: 0.20 }, source: 'Research milestones and hidden rooms' }
];
export const EQUIPMENT_BY_ID = Object.fromEntries(EQUIPMENT.map((e) => [e.id, e]));
export const EQUIPMENT_UPGRADE_MAX = 5;
export const EQUIPMENT_COLLECTION_BONUS = [{ count: 4, mult: 1.05, text: '4 items: +5% damage and resources' }, { count: 8, mult: 1.1, text: '8 items: +10% damage and resources' }, { count: 12, mult: 1.18, text: '12 items: +18% damage and resources' }];

/* ------------------------------- Contracts ------------------------------- */
export const DAILY_CONTRACT_POOL = [
  { id: 'kill_zombies', name: 'Clear the Halls', stat: 'kill', goal: [15, 25, 35], desc: 'Defeat {goal} enemies.', reward: { xp: 180, research: 400, materials: { zombieSamples: 4, monsterOrgans: 2 } } },
  { id: 'clear_wave', name: 'Hold the Line', stat: 'wave', goal: [2, 3, 4], desc: 'Clear {goal} waves in any mode.', reward: { xp: 160, research: 350, materials: { zombieSamples: 3, engineeringComponents: 2 } } },
  { id: 'collect_scrap', name: 'Scrap Run', stat: 'scrap', goal: [5, 8, 10], desc: 'Collect {goal} scrap piles.', reward: { xp: 140, research: 300, materials: { engineeringComponents: 3 } } },
  { id: 'upgrade_turret', name: 'Tune the Guns', stat: 'turretUpgrade', goal: [2, 3, 4], desc: 'Upgrade turrets {goal} times.', reward: { xp: 170, research: 380, materials: { engineeringComponents: 4 } } },
  { id: 'mini_boss', name: 'Break a Champion', stat: 'bossKill', goal: [1, 1, 2], desc: 'Defeat {goal} boss or mini-boss.', reward: { xp: 220, research: 500, materials: { bossCores: 1, monsterOrgans: 3 } } },
  { id: 'discover_room', name: 'Secret Seeker', stat: 'hiddenRoom', goal: [1, 1, 1], desc: 'Discover {goal} hidden room.', reward: { xp: 240, research: 550, materials: { ancientArtifacts: 1 } } },
  { id: 'character_challenge', name: 'Personal Trial', stat: 'challenge', goal: [1, 1, 2], desc: 'Complete {goal} character challenge.', reward: { xp: 260, mastery: 80, research: 600, materials: { experimentalResources: 1 } } },
  { id: 'use_ability', name: 'Trust Your Perk', stat: 'ability', goal: [2, 3, 4], desc: 'Use a survivor ability {goal} times.', reward: { xp: 150, research: 320, materials: { medicalResearch: 2 } } }
];
export const WEEKLY_CONTRACT_POOL = [
  { id: 'wk_boss', name: 'Weekly Boss Hunt', stat: 'bossKill', goal: [5, 7, 9], desc: 'Defeat {goal} bosses or mini-bosses.', reward: { xp: 900, research: 2200, materials: { bossCores: 3, experimentalResources: 2 }, mastery: 250 } },
  { id: 'wk_chapter', name: 'Chapter Run', stat: 'chapter', goal: [1, 2, 2], desc: 'Complete {goal} Story chapters.', reward: { xp: 850, research: 2000, materials: { medicalResearch: 5, ancientArtifacts: 2 }, mastery: 220 } },
  { id: 'wk_endless', name: 'Deep Endless', stat: 'endlessHigh', goal: [10, 15, 20], desc: 'Reach Wave {goal} in Endless or Zombie Horde.', reward: { xp: 1000, research: 2400, materials: { zombieSamples: 10, experimentalResources: 2 }, mastery: 260 } },
  { id: 'wk_gladiator', name: 'Colosseum Champion', stat: 'gladiatorWin', goal: [2, 3, 4], desc: 'Win {goal} Gladiator waves.', reward: { xp: 880, research: 2100, materials: { bossCores: 2, ancientArtifacts: 2 }, mastery: 230 } },
  { id: 'wk_research', name: 'Lab Milestone', stat: 'researchDone', goal: [1, 1, 2], desc: 'Complete {goal} Research Lab projects.', reward: { xp: 820, research: 2600, materials: { experimentalResources: 3, medicalResearch: 5 }, mastery: 240 } },
  { id: 'wk_materials', name: 'Rare Harvest', stat: 'rareMaterials', goal: [4, 6, 8], desc: 'Collect {goal} boss cores, cursed fragments or artifacts.', reward: { xp: 780, research: 1900, materials: { bossCores: 2, cursedFragments: 4 }, mastery: 200 } }
];
export const CONTRACT_BUNDLES = {
  common: { zombieSamples: 4, engineeringComponents: 2 },
  rare: { monsterOrgans: 4, medicalResearch: 3, bossCores: 1 }
};

/* --------------------------- Cursed difficulty --------------------------- */
export const CURSED_TIERS = [
  { id: 'standard', name: 'Normal', order: 1, desc: 'Standard balance. No extra curse.', req: null },
  { id: 'hard', name: 'Hard', order: 2, desc: 'One extra monster, stronger enemies and less prep time.', req: null },
  { id: 'nightmare', name: 'Nightmare', order: 3, desc: 'Two extra monsters and escalating kill strength.', req: null },
  { id: 'hell', name: 'Hell', order: 4, desc: '3× health, 2.6× damage, +3 monsters and scarce starting cash.', req: 'Win a full standard campaign (10 nights) in Solo Survival.', base: 'standard' },
  { id: 'cursed', name: 'Cursed', order: 5, desc: '4.2× health, 3.4× damage, +4 monsters, more mutants and half resources.', req: 'Win a match on Hell difficulty.', base: 'hell' },
  { id: 'abyssal', name: 'Abyssal', order: 6, desc: '6× health, 4.5× damage, +5 monsters and severe resource scarcity.', req: 'Win a match on Cursed difficulty.', base: 'cursed' },
  { id: 'legendary', name: 'Legendary', order: 7, desc: '8.5× health, 6× damage, +6 monsters, elite leaders and legendary rewards.', req: 'Win a match on Abyssal difficulty.', base: 'abyssal' }
];
export const CURSED_DIFFICULTY_ORDER = CURSED_TIERS.map((d) => d.id);
/* Cursed difficulty definitions live in content.DIFFICULTIES and are re-exported here. */
export const CURSED_DIFFICULTY_DEFS = {
  hell: DIFFICULTIES.hell, cursed: DIFFICULTIES.cursed, abyssal: DIFFICULTIES.abyssal, legendary: DIFFICULTIES.legendary
};

/* ------------------------ Secret rooms & bosses ------------------------ */
export const HIDDEN_ROOM_VARIANTS = [
  { id: 'supply_cache', name: 'Concealed Supply Cache', mode: 'any', req: { roles: ['Scavenger'], equipment: 'grave_lantern' }, reqText: 'Scavenger character or Gravekeeper\'s Lantern equipped.', desc: 'A tucked-away stash of rare parts and rations.', reward: { materials: { engineeringComponents: 6, experimentalResources: 1 }, cash: 300 }, rare: true },
  { id: 'laboratory', name: 'Hidden Laboratory', mode: 'any', req: { roles: ['Researcher'], research: 'secret_scanner' }, reqText: 'Researcher character or Secret Room Scanner research.', desc: 'An abandoned lab with intact notes and experimental fluid.', reward: { materials: { experimentalResources: 2, medicalResearch: 6 }, research: 300 }, lore: 'audio_call' },
  { id: 'sealed_engine', name: 'Sealed Engine', mode: 'any', req: { roles: ['Engineer'], equipment: 'engineers_constant' }, reqText: 'Engineer character or Engineer\'s Constant equipped.', desc: 'A mechanical vault that opens only for an engineer.', reward: { materials: { engineeringComponents: 8, ancientArtifacts: 1 }, equipmentChance: 1 }, boss: 'sealed_engineer', lore: 'bp_vault' },
  { id: 'medical_bay', name: 'Medical Bay', mode: 'any', req: { roles: ['Medic'], research: 'restful_wards' }, reqText: 'Medic character or Restful Wards research.', desc: 'A sealed ward with a still-warm operating table.', reward: { materials: { medicalResearch: 8, cursedFragments: 2 } }, boss: 'medical_terror', lore: 'curse_rite' },
  { id: 'quiet_passage', name: 'Quiet Passage', mode: 'any', req: { roles: ['The Quiet One'], mastery: 15 }, reqText: 'Vera (The Quiet One) or any character at mastery 15.', desc: 'A narrow passage behind the walls with a single relic.', reward: { materials: { ancientArtifacts: 2, cursedFragments: 2 }, cash: 450 }, rare: true },
  { id: 'monster_nest', name: 'Monster Nest', mode: 'any', req: {}, reqText: 'Open to any character. A hard fight.', desc: 'A warm organic chamber guarded by a mutated mini-boss.', reward: { materials: { monsterOrgans: 8, bossCores: 1 } }, boss: 'nest_matron', lore: 'origin_nest' },
  { id: 'curse_altar', name: 'Curse Altar', mode: 'any', req: { researchTier: 3 }, reqText: 'Reach Research Lab tier 3.', desc: 'A black diamond altar with a choir of trapped voices.', reward: { materials: { cursedFragments: 8, ancientArtifacts: 2 }, equipmentChance: 1 }, boss: 'choir_warden', lore: 'ev_legacy' },
  { id: 'expedition_lab', name: 'Expedition Laboratory', mode: 'expedition', req: {}, reqText: 'Open only in Roguelike Expedition. Choose the Hidden Laboratory path.', desc: 'A hidden lab below the dorm. Choosing it advances the Curse Origins quest.', reward: { materials: { experimentalResources: 3, ancientArtifacts: 2 }, research: 500 }, lore: 'bp_medicalbay' }
];
export const HIDDEN_ROOM_BY_ID = Object.fromEntries(HIDDEN_ROOM_VARIANTS.map((v) => [v.id, v]));
export const SECRET_BOSSES = {
  sealed_engineer: { id: 'sealed_engineer', name: 'The Sealed Engineer', base: 'warden', hpMult: 5.5, damageMult: 1.6, scale: 1.35, title: 'SECRET BOSS — SEALED ENGINEER', desc: 'A brass-bound keeper welded into his own machine.', reward: { bossCores: 2, engineeringComponents: 8, ancientArtifacts: 2 } },
  medical_terror: { id: 'medical_terror', name: 'The Medical Terror', base: 'brute', hpMult: 6.5, damageMult: 1.8, scale: 1.45, title: 'SECRET BOSS — MEDICAL TERROR', desc: 'Patient Zero, still strapped to a broken operating table.', reward: { bossCores: 2, medicalResearch: 10, cursedFragments: 3 } },
  nest_matron: { id: 'nest_matron', name: 'The Nest Matron', base: 'butcher', hpMult: 4.5, damageMult: 1.5, scale: 1.3, title: 'CHAMBERS MINI-BOSS — NEST MATRON', desc: 'The mother of the sacs in the Monster Nest.', reward: { bossCores: 1, monsterOrgans: 10, experimentalResources: 1 } },
  choir_warden: { id: 'choir_warden', name: 'The Choir Warden', base: 'screamer', hpMult: 7.5, damageMult: 1.9, scale: 1.4, title: 'SECRET BOSS — CHOIR WARDEN', desc: 'It sings with every voice the hall has kept.', reward: { bossCores: 3, cursedFragments: 8, ancientArtifacts: 3 } },
  curse_origin: { id: 'curse_origin', name: 'The Curse Origin', base: 'nightmare', hpMult: 11, damageMult: 2.2, scale: 1.6, title: 'FINAL SECRET BOSS — THE CURSE ORIGIN', desc: 'The first thing the medical bay ever kept.', reward: { bossCores: 5, cursedFragments: 12, ancientArtifacts: 5, experimentalResources: 4 } }
};
export const EXPEDITION_PATHS = [
  { id: 'assault', name: 'Assault Room', desc: 'Fight straight through. Gain +250 cash and +40 scrap, and the next wave has +1 enemy.', effect: { cash: 250, scrap: 40, enemyDelta: 1 } },
  { id: 'laboratory', name: 'Hidden Laboratory', desc: 'Find the hidden lab. Advances the Curse Origins quest, grants research and materials.', effect: { hiddenRoom: 'expedition_lab', research: 140, material: 'experimentalResources' } },
  { id: 'vault', name: 'Relic Vault', desc: 'Open a vault. Gain one temporary expedition upgrade and an artifact.', effect: { upgrade: true, material: 'ancientArtifacts' } },
  { id: 'rest', name: 'Rest Site', desc: 'Patch up. Heal 35% health and give each built Bed +1 free upgrade level.', effect: { heal: 0.35, cash: 120, bedUpgrade: 1 } },
  { id: 'elite', name: 'Elite Chamber', desc: 'A harder room with a mutated boss, but double extraction rewards.', effect: { elite: true, rewardMult: 2 } }
];
export const EXPEDITION_TIERS = [
  { id: 'novice', index: 0, name: 'Novice Expedition', desc: 'Depth 5 extraction milestone unlocks Veteran. Rewards: common research materials.', req: null, hpMult: 1.0, rewardMult: 1, colors: '#8fd6b8' },
  { id: 'veteran', index: 1, name: 'Veteran Expedition', desc: 'Depth 5 or deeper. More bosses and better materials.', req: { expeditionDepth: 5 }, hpMult: 1.45, rewardMult: 1.5, colors: '#7fb4ff' },
  { id: 'nightmare', index: 2, name: 'Nightmare Expedition', desc: 'Depth 7 or deeper. Dense hazards and rare drops.', req: { expeditionDepth: 7 }, hpMult: 2.0, rewardMult: 2.2, colors: '#b8a0ff' },
  { id: 'cursed', index: 3, name: 'Cursed Expedition', desc: 'Depth 8 or deeper. Every room is a boss or elite pack.', req: { expeditionDepth: 8 }, hpMult: 2.8, rewardMult: 3.0, colors: '#ff7a5c' }
];
export const EXPEDITION_UPGRADES = [
  { id: 'sharpened', name: 'Sharpened Edge', desc: '+25% player damage for this expedition.', apply: (game) => { if (game.player) game.player.damageMult *= 1.25; } },
  { id: 'vital', name: 'Vital Tonic', desc: '+30 maximum health and heal 30 for this expedition.', apply: (game) => { if (game.player) { game.player.maxHp += 30; game.player.hp = Math.min(game.player.maxHp, game.player.hp + 30); } } },
  { id: 'swift', name: 'Swift Boots', desc: '+15% move speed for this expedition.', apply: (game) => { if (game.player) { game.player.moveSpeed *= 1.15; game.player.sprintSpeed *= 1.15; } } },
  { id: 'turret_core', name: 'Turret Core', desc: 'Turrets +30% damage and faster fire for this expedition.', apply: (game) => { game.expRunMods = game.expRunMods || {}; game.expRunMods.turretDmg = (game.expRunMods.turretDmg || 0) + 0.30; game.expRunMods.turretRate = (game.expRunMods.turretRate || 0) + 0.15; } },
  { id: 'scavenger', name: 'Scavenger Kit', desc: '+200 cash and +50 scrap for this expedition.', apply: (game) => { game.addResource('cash', 200); game.addResource('scrap', 50); } },
  { id: 'ward', name: 'Ward Charm', desc: 'Take 15% less damage for this expedition.', apply: (game) => { game.expRunMods = game.expRunMods || {}; game.expRunMods.playerResist = (game.expRunMods.playerResist || 0) + 0.15; } }
];
export const EXPEDITION_EVENTS = [
  { id: 'whisper', title: 'Whispering Hall', text: 'The walls whisper a number. You write it down.', outcome: { lore: true, research: 80 } },
  { id: 'cache', title: 'Dusty Cache', text: 'A locker opens with a sigh.', outcome: { cash: 220, scrap: 30 } },
  { id: 'fountain', title: 'Cold Fountain', text: 'The water is clean. You drink.', outcome: { heal: 0.25 } },
  { id: 'trap', title: 'Pressure Plate', text: 'The floor clicks. You leap clear just in time.', outcome: { damage: 12, material: 'medicalResearch' } }
];
export const EXPEDITION_HAZARDS = [
  { id: 'fog', name: 'Thick Fog', desc: 'Visibility is shorter in this room.' },
  { id: 'rush', name: 'Unstable Floor', desc: 'Enemies move 15% faster in this room.' },
  { id: 'cursed', name: 'Cursed Air', desc: 'More mutants appear in this room.' }
];

/* ----------------------------- Boss Rush ----------------------------- */
export const BOSS_RUSH_TIERS = [
  { id: 'beginner', name: 'Beginner Boss Rush', bosses: 3, bossesPerWave: 1, hpMult: 1.0, req: null, desc: '3 bosses. No ordinary waves.' },
  { id: 'advanced', name: 'Advanced Boss Rush', bosses: 5, bossesPerWave: 1, hpMult: 1.45, req: 'beginner', desc: '5 bosses with stronger variants.' },
  { id: 'nightmare', name: 'Nightmare Boss Rush', bosses: 7, bossesPerWave: 2, hpMult: 2.0, req: 'advanced', desc: '7 encounters with boss packs.' },
  { id: 'cursed', name: 'Cursed Boss Rush', bosses: 10, bossesPerWave: 2, hpMult: 2.8, req: 'nightmare', desc: '10 cursed encounters. Unlocks Demonic turret rewards.' },
  { id: 'endless', name: 'Endless Boss Rush', bosses: Infinity, bossesPerWave: 3, hpMult: 3.5, req: 'cursed', desc: 'Boss packs forever. Leaderboard tracks consecutive bosses.' }
];

/* --------------------------- Curse Origins quest --------------------------- */
export const QUEST_STEPS = [
  { id: 'blueprint', title: 'Find Wayne\'s original blueprint', desc: 'Reach Wave 3 and end a run in Endless Mode.', mode: 'Endless Mode', unlock: { event: 'modeEnd', mode: 'endless', minWave: 3 }, lore: 'bp_wayne' },
  { id: 'medical', title: 'Recover medical evidence in Story Mode', desc: 'Complete Sable Okafor\'s Chapter 2 in Story Mode.', mode: 'Story Mode', unlock: { event: 'storyChapter', campaign: 'sable', chapter: 2 }, lore: 'ev_medbay' },
  { id: 'gladiator', title: 'Defeat a cursed mini-boss in Gladiator Mode', desc: 'Win any Gladiator wave 5 or higher.', mode: 'Gladiator Mode', unlock: { event: 'gladiatorWin', minWave: 5 } },
  { id: 'lab', title: 'Find a hidden laboratory in Roguelike Expedition', desc: 'Choose the Hidden Laboratory path in Roguelike Expedition at depth 2 or deeper.', mode: 'Roguelike Expedition', unlock: { event: 'hiddenRoom', variant: 'expedition_lab' } },
  { id: 'research', title: 'Complete a secret monster research chain', desc: 'Complete the Monster Autopsy research in the Research Lab.', mode: 'Research Lab', unlock: { event: 'researchDone', id: 'monster_autopsy' } },
  { id: 'medbay', title: 'Unlock the original medical bay', desc: 'Use the quest tracker button once the research chain is complete.', mode: 'Quest Tracker', unlock: { event: 'questAction', action: 'unlockMedicalBay' }, action: 'unlockMedicalBay', actionLabel: 'UNLOCK MEDICAL BAY' },
  { id: 'boss', title: 'Fight the hidden curse-origin boss', desc: 'Enter the original medical bay from the quest tracker and defeat The Curse Origin.', mode: 'Boss Rush · Secret Boss', unlock: { event: 'bossKill', questBoss: true }, action: 'startCurseOrigin', actionLabel: 'ENTER ORIGINAL MEDICAL BAY' },
  { id: 'reveal', title: 'Unlock the final lore reveal', desc: 'Read the final revelation in the quest tracker.', mode: 'Lore Archive', unlock: { event: 'questAction', action: 'readReveal' }, action: 'readReveal', actionLabel: 'READ FINAL REVEAL', lore: 'origin_final' }
];

/* ------------------------- Character relationship web ------------------------- */
const RELATION_BLUEPRINTS = {
  mara: { ally: 'Ellis Crane', hidden: 'Theo Marsh', enemy: 'Director Harrow', secret: 'Mara kept the key to Ward One and chose not to use it.' },
  ellis: { ally: 'Mara Vance', hidden: 'Bram Coyle', enemy: 'Engineer Voss', secret: 'Ellis was paid in cursed stone to seal the medical bay.' },
  ivo: { ally: 'Nia Sol', hidden: 'Kestrel Vane', enemy: 'Orderly Cole', secret: 'Ivo sold Wayne\'s sealed note without reading it.' },
  sable: { ally: 'Jess', hidden: 'Kestrel Vane', enemy: 'Dr. Elian Pena', secret: 'Sable signed Wayne\'s admission form under a false name.' },
  juno: { ally: 'Bram Coyle', hidden: 'Mara Vance', enemy: 'Director Harrow', secret: 'Juno saw two men carry Wayne, but only one set of footsteps.' },
  theo: { ally: 'Ellis Crane', hidden: 'Wayne', enemy: 'Engineer Voss', secret: 'Theo heard Wayne beg for a priest, and a voice answer from the wall.' },
  vera: { ally: 'Sable Okafor', hidden: 'Theo Marsh', enemy: 'Dr. Elian Pena', secret: 'Vera counted fourteen steps behind the medical bay door.' },
  bram: { ally: 'Juno Pike', hidden: 'Mara Vance', enemy: 'Director Harrow', secret: 'Bram abstained from the vote to open Wayne\'s door.' },
  nia: { ally: 'Ivo Renn', hidden: 'Jess', enemy: 'Orderly Cole', secret: 'Nia carried a message that said only "tomorrow".' },
  kestrel: { ally: 'Sable Okafor', hidden: 'Wayne', enemy: 'Dr. Elian Pena', secret: 'Kestrel keeps Wayne\'s empty file as proof of a removed page.' },
  wayne: { ally: 'Theo Marsh', hidden: 'Jess', enemy: 'Director Harrow', secret: 'Wayne remembers who knocked on his door, and who walked past.' },
  shawn: { ally: 'Wayne', hidden: 'Tiff', enemy: 'Bram Coyle', secret: 'Shawn was locked in confinement for protecting Wayne. He hires civilians for Wayne to convert and never betrayed him.' },
  tiff: { ally: 'Wayne', hidden: 'Jess', enemy: 'Director Harrow', secret: 'Tiff still fights for Wayne after Bram locked her in confinement for protecting him.' },
  jess: { ally: 'Wayne', hidden: 'Shawn', enemy: 'Director Harrow', secret: 'Jess gives Wayne\'s cursed nodes her Guardian shield and never betrayed him.' }
};
export const RELATIONSHIPS = STORY_ORDER.concat(['shawn', 'tiff', 'jess']).filter((id, i, a) => a.indexOf(id) === i).map((id) => {
  const b = RELATION_BLUEPRINTS[id] || { ally: 'Mara Vance', hidden: 'Theo Marsh', enemy: 'Director Harrow', secret: 'Their file is still sealed.' };
  const complete = STORY_SURVIVORS.includes(id);
  return {
    id, name: SURVIVORS.find((s) => s.id === id)?.name || id,
    entries: [
      { id: 'ally', label: 'Known Ally', text: `Trusted ally: ${b.ally}. They have watched each other\'s doors.`, unlock: { mastery: { char: id, min: 3 } }, req: 'Reach mastery 3 with this character.' },
      { id: 'enemy', label: 'Personal Enemy', text: `Opposed by ${b.enemy}. Their orders never included opening Ward One.`, unlock: complete ? { storyChapter: { campaign: id, chapter: 1 } } : { mastery: { char: id, min: 8 } }, req: complete ? 'Complete Chapter 1 of their Story campaign.' : 'Reach mastery 8 with this character.' },
      { id: 'hidden', label: 'Hidden Ally', text: `Secret tie: ${b.hidden}. One small act of help was never spoken aloud.`, unlock: complete ? { storyChapter: { campaign: id, chapter: 3 } } : { mastery: { char: id, min: 15 } }, req: complete ? 'Complete Chapter 3 of their Story campaign.' : 'Reach mastery 15 with this character.' },
      { id: 'secret', label: 'Secret', text: b.secret, unlock: complete ? { storyChapter: { campaign: id, chapter: 5 } } : { mastery: { char: id, min: 25 } }, req: complete ? 'Complete Chapter 5 of their Story campaign.' : 'Reach mastery 25 with this character.' }
    ],
    reward: { skin: `char:${id}:gothic`, title: 'survivor', mastery: 120 }
  };
});
export const RELATIONSHIP_BY_ID = Object.fromEntries(RELATIONSHIPS.map((r) => [r.id, r]));

/* --------------------------- Corruption tree --------------------------- */
export const CORRUPTION_TREE = [
  { id: 'cursed_roots', name: 'Cursed Roots', cost: 3, requires: [], desc: 'Nodes gain +25% health and start with +200 cash.', effect: { nodeHp: 0.25, startCash: 200 } },
  { id: 'blood_pact', name: 'Blood Pact', cost: 4, requires: ['cursed_roots'], desc: 'Convert cooldown -20%.', effect: { convertCooldown: 0.20 } },
  { id: 'iron_faith', name: 'Iron Faith', cost: 5, requires: ['cursed_roots'], desc: 'Guardian gains +1 charge each night.', effect: { guardianCharges: 1 } },
  { id: 'abyssal_turrets', name: 'Cursed Turrets', cost: 6, requires: ['blood_pact'], desc: 'Turrets in Wayne-owned rooms deal +25% damage.', effect: { turretDmg: 0.25 } },
  { id: 'horde_call', name: 'Horde Call', cost: 7, requires: ['cursed_roots'], desc: 'One fewer raider assaults your nodes each night.', effect: { raiderDelta: -1 } },
  { id: 'fleshforge', name: 'Fleshforge', cost: 8, requires: ['blood_pact'], desc: 'Converted allies gain +30% health and +25% damage.', effect: { allyHp: 0.30, allyDamage: 0.25 } },
  { id: 'dark_tithe', name: 'Dark Tithe', cost: 9, requires: ['abyssal_turrets'], desc: 'Wave rewards give +50% cash and scrap.', effect: { waveGain: 0.50 } },
  { id: 'deep_nodes', name: 'Deep Nodes', cost: 10, requires: ['iron_faith'], desc: 'Nodes gain another +40% health.', effect: { nodeHp: 0.40 } },
  { id: 'monster_pact', name: 'Monster Pact', cost: 12, requires: ['fleshforge', 'deep_nodes'], desc: 'Unlocks a stronger conversion pool: bosses convert at half health.', effect: { convertTier: 1 } },
  { id: 'nightmare_garden', name: 'Nightmare Garden', cost: 14, requires: ['dark_tithe'], desc: 'Cursed fragments and boss cores drop +50% in Corruption Mode.', effect: { materialGain: 0.50 } },
  { id: 'eternal_curse', name: 'Eternal Curse', cost: 18, requires: ['monster_pact', 'nightmare_garden'], desc: 'Essence gain +25% and nodes gain +25% health.', effect: { essenceGain: 0.25, nodeHp: 0.25 } }
];
export const CORRUPTION_BY_ID = Object.fromEntries(CORRUPTION_TREE.map((n) => [n.id, n]));

export const EXPANSION_PREP = { bossRush: 4, expedition: 5, corruption: 14 };
export const EXPEDITION_DEFAULT_DEPTH = 8;
export const BOSS_RUSH_BOSS_ORDER = ['ellis', 'ivo', 'sable', 'juno', 'theo', 'vera', 'nia', 'kestrel', 'shawn', 'tiff'];
