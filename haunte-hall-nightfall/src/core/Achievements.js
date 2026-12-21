/**
 * Achievements.js — 107 achievements. Each one grants a permanent account
 * buff. Harder achievements (higher tier) give stronger buffs.
 * Titles: 1 Bronze, 2 Silver, 3 Gold, 4 Platinum.
 */
export const ACH_TIER_NAMES = ['', 'Bronze', 'Silver', 'Gold', 'Platinum'];

export const BUFF_LABELS = {
  melee: 'melee damage',
  hp: 'max health',
  stamina: 'max stamina',
  speed: 'move speed',
  turret: 'turret damage',
  trap: 'trap damage',
  door: 'door health',
  security: 'security range',
  cash: 'cash gain',
  scrap: 'scrap gain',
  research: 'research gain',
  power: 'less power use',
  bank: 'bank carry'
};

const PCT = { 1: 0.01, 2: 0.025, 3: 0.045, 4: 0.08 };
const FLAT = { 1: 3, 2: 6, 3: 10, 4: 16 };
const BANK = { 1: 0.005, 2: 0.01, 3: 0.02, 4: 0.03 };
const FLAT_KEYS = new Set(['hp', 'stamina']);

export function makeBuff(key, tier) {
  const table = key === 'bank' ? BANK : FLAT_KEYS.has(key) ? FLAT : PCT;
  return { [key]: table[Math.max(1, Math.min(4, tier))] };
}

export function buffText(buff = {}) {
  return Object.entries(buff).map(([key, value]) => {
    const label = BUFF_LABELS[key] || key;
    if (FLAT_KEYS.has(key)) return `+${Math.round(value)} ${label}`;
    let pct = value * 100;
    if (pct < 1 && pct > 0) pct = Math.max(1, Math.round(pct));
    return `+${Number(pct.toFixed(pct % 1 ? 1 : 0))}% ${label}`;
  }).join(', ');
}

const list = [];
function add(id, name, desc, stat, goal, tier, key, extra = null) {
  const buff = { ...makeBuff(key, tier), ...(extra ? makeBuff(extra.key, extra.tier ?? tier) : {}) };
  list.push({ id, name, desc, stat, goal, tier, buff });
}
function addSpecial(id, name, desc, tier, buff) {
  list.push({ id, name, desc, tier, buff, special: true });
}

/* ---- Monster kills: 8 ---- */
add('killer', 'Fight Back', 'Kill 1 monster.', 'kills', 1, 1, 'melee');
add('kills_10', 'Monster Hunter', 'Kill 10 monsters.', 'kills', 10, 1, 'melee');
add('kills_25', 'Pest Control', 'Kill 25 monsters.', 'kills', 25, 2, 'turret');
add('kills_50', 'Hall Sweeper', 'Kill 50 monsters.', 'kills', 50, 2, 'melee');
add('kills_100', 'Slayer', 'Kill 100 monsters.', 'kills', 100, 3, 'melee');
add('kills_250', 'Dreadbane', 'Kill 250 monsters.', 'kills', 250, 3, 'hp');
add('kills_500', 'Guardian of Blackwood', 'Kill 500 monsters.', 'kills', 500, 4, 'melee', { key: 'hp', tier: 3 });
add('kills_1000', 'Nightmare Breaker', 'Kill 1,000 monsters.', 'kills', 1000, 4, 'melee', { key: 'turret', tier: 4 });

/* ---- Survivor wins: 6 ---- */
add('full_match', 'Until Dawn', 'Survive every night of a match.', 'survivorWins', 1, 1, 'hp');
add('wins_3', 'Dawn Regular', 'Win 3 survivor matches.', 'survivorWins', 3, 1, 'stamina');
add('wins_10', 'Dorm Defender', 'Win 10 survivor matches.', 'survivorWins', 10, 2, 'door');
add('wins_25', 'Dawn Keeper', 'Win 25 survivor matches.', 'survivorWins', 25, 3, 'hp');
add('wins_50', 'Last Light', 'Win 50 survivor matches.', 'survivorWins', 50, 4, 'hp', { key: 'melee', tier: 3 });
add('wins_100', 'Legend of the Hall', 'Win 100 survivor matches.', 'survivorWins', 100, 4, 'melee', { key: 'hp', tier: 4 });

/* ---- Monster mode wins: 4 ---- */
add('monster_win', 'Nothing Survives', 'Win a match in monster mode.', 'monsterWins', 1, 1, 'melee');
add('monster_wins_3', 'Apex Hunter', 'Win 3 monster matches.', 'monsterWins', 3, 2, 'melee');
add('monster_wins_10', 'Dorm Terror', 'Win 10 monster matches.', 'monsterWins', 10, 3, 'melee', { key: 'speed', tier: 2 });
add('monster_wins_25', 'Endless Hunger', 'Win 25 monster matches.', 'monsterWins', 25, 4, 'melee', { key: 'hp', tier: 4 });

/* ---- Nights survived: 7 ---- */
add('first_night', 'One Night Only', 'Survive your first night.', 'nights', 1, 1, 'research');
add('nights_5', 'Five Nights In', 'Survive 5 nights.', 'nights', 5, 1, 'scrap');
add('nights_10', 'Seasoned', 'Survive 10 nights.', 'nights', 10, 2, 'cash');
add('nights_25', 'Long Haul', 'Survive 25 nights.', 'nights', 25, 2, 'stamina');
add('nights_50', 'Hall Resident', 'Survive 50 nights.', 'nights', 50, 3, 'hp');
add('nights_100', 'Century of Nights', 'Survive 100 nights.', 'nights', 100, 4, 'bank');
add('nights_200', 'Eternal Night', 'Survive 200 nights.', 'nights', 200, 4, 'hp', { key: 'door', tier: 4 });

/* ---- Best night: 4 ---- */
add('night_three', 'Deep Night', 'Reach night 3.', 'bestNight', 3, 1, 'door');
add('best_night_5', 'To the Final Night', 'Reach night 5.', 'bestNight', 5, 2, 'security');
add('best_night_10', 'Past Midnight', 'Reach night 10.', 'bestNight', 10, 3, 'hp');
add('best_night_20', 'Beyond Dawn', 'Reach night 20.', 'bestNight', 20, 4, 'turret');

/* ---- Endless: 7 ---- */
add('endless_5', 'No Final Dawn', 'Reach night 5 in Endless Run.', 'bestEndless', 5, 1, 'bank');
add('endless_10', 'Ten Nights Deep', 'Reach night 10 in Endless Run.', 'bestEndless', 10, 2, 'cash');
add('endless_20', 'Hall Walker', 'Reach night 20 in Endless Run.', 'bestEndless', 20, 3, 'research');
add('endless_30', 'Deep Endless', 'Reach night 30 in Endless Run.', 'bestEndless', 30, 3, 'turret');
add('endless_50', 'Fifty Nights', 'Reach night 50 in Endless Run.', 'bestEndless', 50, 4, 'trap');
add('endless_75', 'Night Eternal', 'Reach night 75 in Endless Run.', 'bestEndless', 75, 4, 'hp', { key: 'cash', tier: 4 });
add('endless_100', 'Endless Legend', 'Reach night 100 in Endless Run.', 'bestEndless', 100, 4, 'bank', { key: 'melee', tier: 4 });

/* ---- Structures built: 7 ---- */
add('built_1', 'First Nail', 'Build 1 structure.', 'built', 1, 1, 'turret');
add('builder', 'Hammer and Nail', 'Build 15 structures across matches.', 'built', 15, 1, 'turret');
add('built_50', 'Carpenter', 'Build 50 structures.', 'built', 50, 2, 'trap');
add('built_100', 'Dorm Engineer', 'Build 100 structures.', 'built', 100, 2, 'door');
add('built_250', 'Master Builder', 'Build 250 structures.', 'built', 250, 3, 'security');
add('built_500', 'Fortress Owner', 'Build 500 structures.', 'built', 500, 4, 'hp');
add('built_1000', 'Architect of the Hall', 'Build 1,000 structures.', 'built', 1000, 4, 'turret', { key: 'door', tier: 4 });

/* ---- Repairs: 6 ---- */
add('repairs_1', 'Quick Patch', 'Repair 1 structure.', 'repairs', 1, 1, 'door');
add('repair', 'Still Standing', 'Repair 10 structures.', 'repairs', 10, 1, 'door');
add('repairs_50', 'Handyman', 'Repair 50 structures.', 'repairs', 50, 2, 'power');
add('repairs_100', 'Maintenance Chief', 'Repair 100 structures.', 'repairs', 100, 2, 'stamina');
add('repairs_250', 'Built to Last', 'Repair 250 structures.', 'repairs', 250, 3, 'hp');
add('repairs_500', 'Unbreakable', 'Repair 500 structures.', 'repairs', 500, 4, 'door', { key: 'hp', tier: 3 });

/* ---- Scrap collected: 6 ---- */
add('scraps_1', 'Scrap Picker', 'Collect 1 scrap pile.', 'scraps', 1, 1, 'scrap');
add('scrapper', 'Scrap King', 'Collect 25 scrap piles.', 'scraps', 25, 1, 'scrap');
add('scraps_100', 'Scrap Trader', 'Collect 100 scrap piles.', 'scraps', 100, 2, 'cash');
add('scraps_250', 'Scrap Baron', 'Collect 250 scrap piles.', 'scraps', 250, 2, 'bank');
add('scraps_500', 'Scrap Empire', 'Collect 500 scrap piles.', 'scraps', 500, 3, 'scrap');
add('scraps_1000', 'Scrap Legend', 'Collect 1,000 scrap piles.', 'scraps', 1000, 4, 'cash', { key: 'bank', tier: 4 });

/* ---- Structure upgrades: 6 ---- */
add('upgrades_1', 'First Upgrade', 'Upgrade a structure once.', 'upgrades', 1, 1, 'turret');
add('upgrades_10', 'Tinkerer', 'Upgrade structures 10 times.', 'upgrades', 10, 1, 'trap');
add('upgrades_50', 'Refiner', 'Upgrade structures 50 times.', 'upgrades', 50, 2, 'power');
add('upgrades_100', 'Optimizer', 'Upgrade structures 100 times.', 'upgrades', 100, 2, 'security');
add('upgrades_250', 'Perfectionist', 'Upgrade structures 250 times.', 'upgrades', 250, 3, 'turret');
add('upgrades_500', 'Master Tinkerer', 'Upgrade structures 500 times.', 'upgrades', 500, 4, 'hp', { key: 'turret', tier: 4 });

/* ---- Research banked: 7 ---- */
add('research_100k', 'First Lab', 'Bank 100,000 research.', 'researchEarned', 100000, 1, 'research');
add('research_250k', 'Research Grant', 'Bank 250,000 research.', 'researchEarned', 250000, 1, 'bank');
add('research_500k', 'Scholar', 'Bank 500,000 research.', 'researchEarned', 500000, 2, 'research');
add('research_1m', 'Scientist', 'Bank 1,000,000 research.', 'researchEarned', 1000000, 2, 'cash');
add('research_2_5m', 'Professor', 'Bank 2,500,000 research.', 'researchEarned', 2500000, 3, 'research');
add('research_5m', 'Researcher', 'Bank 5,000,000 research.', 'researchEarned', 5000000, 4, 'bank');
add('research_10m', 'Research Legend', 'Bank 10,000,000 research.', 'researchEarned', 10000000, 4, 'research', { key: 'cash', tier: 4 });

/* ---- Cash earned: 6 ---- */
add('cash_1k', 'Pocket Money', 'Earn 1,000 cash.', 'cashEarned', 1000, 1, 'cash');
add('cash_5k', 'Payday', 'Earn 5,000 cash.', 'cashEarned', 5000, 1, 'cash');
add('cash_25k', 'Landlord', 'Earn 25,000 cash.', 'cashEarned', 25000, 2, 'bank');
add('cash_100k', 'Dorm Mogul', 'Earn 100,000 cash.', 'cashEarned', 100000, 2, 'cash');
add('cash_500k', 'Tycoon', 'Earn 500,000 cash.', 'cashEarned', 500000, 3, 'cash');
add('cash_1m', 'Fortune of the Hall', 'Earn 1,000,000 cash.', 'cashEarned', 1000000, 4, 'bank', { key: 'cash', tier: 4 });

/* ---- Time played: 5 ---- */
add('time_5m', 'Warm Up', 'Play for 5 minutes.', 'playSeconds', 300, 1, 'stamina');
add('time_30m', 'Settled In', 'Play for 30 minutes.', 'playSeconds', 1800, 1, 'speed');
add('time_1h', 'One Hour In', 'Play for 1 hour.', 'playSeconds', 3600, 2, 'hp');
add('time_3h', 'Devoted', 'Play for 3 hours.', 'playSeconds', 10800, 3, 'speed');
add('time_10h', 'Hall Veteran', 'Play for 10 hours.', 'playSeconds', 36000, 4, 'speed', { key: 'stamina', tier: 4 });

/* ---- Matches played: 5 ---- */
add('matches_1', 'First Run', 'Play 1 match.', 'matches', 1, 1, 'hp');
add('matches_5', 'Regular', 'Play 5 matches.', 'matches', 5, 1, 'stamina');
add('matches_25', 'Dorm Local', 'Play 25 matches.', 'matches', 25, 2, 'bank');
add('matches_100', 'Hall Regular', 'Play 100 matches.', 'matches', 100, 3, 'cash');
add('matches_250', 'Hall Legend', 'Play 250 matches.', 'matches', 250, 4, 'hp', { key: 'cash', tier: 3 });

/* ---- Flawless nights: 4 ---- */
add('untouched', 'Not a Scratch', 'Survive a night without damage.', 'flawlessNights', 1, 1, 'speed');
add('flawless_5', 'Untouchable', 'Survive 5 nights without damage.', 'flawlessNights', 5, 2, 'stamina');
add('flawless_15', 'Ghost in the Hall', 'Survive 15 nights without damage.', 'flawlessNights', 15, 3, 'hp');
add('flawless_50', 'Unseen', 'Survive 50 nights without damage.', 'flawlessNights', 50, 4, 'melee', { key: 'speed', tier: 4 });

/* ---- Skill slots bought: 6 ---- */
add('skills_1', 'First Skill', 'Unlock 1 skill tree slot.', 'skillsBought', 1, 1, 'research');
add('skills_5', 'Quick Learner', 'Unlock 5 skill tree slots.', 'skillsBought', 5, 1, 'speed');
add('skills_10', 'Specialist', 'Unlock 10 skill tree slots.', 'skillsBought', 10, 2, 'bank');
add('skills_20', 'Veteran', 'Unlock 20 skill tree slots.', 'skillsBought', 20, 2, 'power');
add('skills_40', 'Adept', 'Unlock 40 skill tree slots.', 'skillsBought', 40, 3, 'research');
add('skills_60', 'Skill Tree Master', 'Unlock all 120 skill tree slots.', 'skillsBought', 120, 4, 'hp', { key: 'research', tier: 4 });

/* ---- Turret-free nights: 4 ---- */
add('no_turret_1', 'Unplugged', 'Survive 1 night without building a turret. Traps are allowed.', 'noTurretNights', 1, 1, 'door');
add('no_turret_5', 'Trap Master', 'Survive 5 nights without building a turret. Traps are allowed.', 'noTurretNights', 5, 2, 'trap');
add('no_turret_10', 'No Turrets Needed', 'Survive 10 nights without building a single turret. Traps are allowed.', 'noTurretNights', 10, 3, 'hp', { key: 'trap', tier: 3 });
add('no_turret_runs', 'Genie\'s Favour', 'Survive 10 nights without a turret 10 times. Traps are allowed. Unlocks the Genie Bottle.', 'noTurretRuns', 10, 4, 'hp', { key: 'door', tier: 4 });

/* ---- Special event achievements: 9 ---- */
addSpecial('upgrader', 'Overengineered', 'Upgrade one structure to level 5.', 2, { turret: 0.025 });
addSpecial('chapel_win', 'Chapel Dawn', 'Survive every night in Mourning Chapel.', 3, { door: 0.045 });
addSpecial('hard_win', 'Hard Dawn', 'Win a survivor match on Hard difficulty.', 4, { hp: 16, melee: 0.04 });
addSpecial('challenge_win', 'Haunt Cleared', 'Complete any Haunt List challenge.', 3, { cash: 0.045 });
addSpecial('daily_run', 'Daily Routine', 'Complete a Daily Run.', 2, { research: 0.025 });
addSpecial('weekly_run', 'Weekly Haunt', 'Complete a Weekly Haunt.', 3, { scrap: 0.045 });
addSpecial('story_easy', 'Easy Story', 'Beat all 5 chapters with every survivor and Wayne in Story Mode on Easy difficulty.', 2, { research: 0.025 });
addSpecial('story_novice', 'Novice Story', 'Beat all 5 chapters with every survivor and Wayne in Story Mode on Novice difficulty. Also grants +20% permanent stats to all stats.', 3, { hp: 12, melee: 0.04 });
addSpecial('story_hell', 'Hell Story', 'Beat all 5 chapters with every survivor and Wayne in Story Mode on Hell difficulty. Unlocks Wayne\'s Revenge turret and pistol, and +1000% permanent stats to all stats.', 4, { hp: 16, melee: 0.08 });

// Platinum in the turret-free chain (ten 10-night runs) unlocks the Genie Bottle (3 free drops per run).
const genieAch = list.find((a) => a.id === 'no_turret_runs');
if (genieAch) genieAch.unlocks = 'genieBottle';

export const ACHIEVEMENTS = list.map((a) => ({
  ...a,
  tierName: ACH_TIER_NAMES[a.tier],
  buffText: buffText(a.buff)
}));

export const ACHIEVEMENT_COUNT = ACHIEVEMENTS.length;
