/**
 * Badges.js — 12 player badges with Bronze, Silver, Gold and Platinum tiers.
 * Kills, Survivor and ten other career stats. Badges show next to the player
 * on the home page, in Profile and on the Equipment tab.
 */
export const BADGE_TIERS = ['Unranked', 'Bronze', 'Silver', 'Gold', 'Platinum'];

export const BADGES = [
  { id: 'kills', name: 'Slayer', icon: '⚔', stat: 'kills', thresholds: [10, 50, 200, 1000], desc: 'Monsters killed' },
  { id: 'survivor', name: 'Survivor', icon: '☀', stat: 'survivorWins', thresholds: [1, 5, 20, 50], desc: 'Survivor matches won' },
  { id: 'builder', name: 'Builder', icon: '▤', stat: 'built', thresholds: [10, 50, 200, 1000], desc: 'Structures built' },
  { id: 'repairer', name: 'Fixer', icon: '⚒', stat: 'repairs', thresholds: [5, 25, 100, 500], desc: 'Structures repaired' },
  { id: 'scavenger', name: 'Scavenger', icon: '◆', stat: 'scraps', thresholds: [10, 50, 200, 1000], desc: 'Scrap piles collected' },
  { id: 'nights', name: 'Night Watch', icon: '☾', stat: 'nights', thresholds: [5, 25, 100, 500], desc: 'Nights survived' },
  { id: 'endless', name: 'Endless', icon: '∞', stat: 'bestEndless', thresholds: [5, 10, 20, 50], desc: 'Best Endless night' },
  { id: 'monster', name: 'Monster', icon: '☠', stat: 'monsterWins', thresholds: [1, 5, 15, 50], desc: 'Monster matches won' },
  { id: 'veteran', name: 'Veteran', icon: '★', stat: 'matches', thresholds: [5, 25, 100, 250], desc: 'Matches played' },
  { id: 'scholar', name: 'Scholar', icon: '⌬', stat: 'researchEarned', thresholds: [100000, 500000, 2000000, 10000000], desc: 'Research banked' },
  { id: 'engineer', name: 'Engineer', icon: '⚙', stat: 'upgrades', thresholds: [5, 25, 100, 500], desc: 'Structure upgrades' },
  { id: 'tycoon', name: 'Tycoon', icon: '¢', stat: 'cashEarned', thresholds: [1000, 10000, 100000, 1000000], desc: 'Cash earned' }
];

export const BADGE_COUNT = BADGES.length;

export function badgeTier(value, thresholds) {
  const v = Number(value) || 0;
  let tier = 0;
  for (const t of thresholds) if (v >= t) tier++;
  return tier;
}

export function badgeInfo(badge, stats = {}) {
  const value = Number(stats?.[badge.stat]) || 0;
  const tier = badgeTier(value, badge.thresholds);
  const next = badge.thresholds[Math.min(tier, badge.thresholds.length - 1)];
  const prev = tier > 0 ? badge.thresholds[tier - 1] : 0;
  const done = tier >= badge.thresholds.length;
  const pct = done ? 100 : Math.max(0, Math.min(100, ((value - prev) / Math.max(1, next - prev)) * 100));
  return {
    ...badge,
    value,
    tier,
    tierName: BADGE_TIERS[tier],
    next: done ? null : next,
    max: badge.thresholds[badge.thresholds.length - 1],
    pct
  };
}

export function badgeList(stats = {}) {
  return BADGES.map((b) => badgeInfo(b, stats));
}
