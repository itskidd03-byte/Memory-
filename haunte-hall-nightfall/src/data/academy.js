/**
 * Academy.js — character upgrades, paid with run research points.
 * Upgrades are bought at a built, powered Academy structure in the current run.
 * Costs double each level. Run levels reset when a new run starts.
 * At Prestige 3 and above, run levels are added to a permanent base at run end,
 * and each new run can buy Academy levels again on top of that base.
 * 10% of unspent run research is banked into the profile, or 100% at Prestige 6+.
 */
import { clamp, bigToPlain, toBig } from '../core/utils.js';
import { Big } from '../core/BigNum.js';

export const ACADEMY_UPGRADES = [
  {
    id: 'health', name: 'HEALTH', icon: '♥', maxLevel: Infinity,
    desc: 'Increase maximum health for this run.',
    perLevel: 15, unit: 'max health',
    baseCost: 20, requires: null,
    nextText: (lv) => `+15 max health (total +${(lv + 1) * 15})`
  },
  {
    id: 'armor', name: 'ARMOR', icon: '◆', maxLevel: Infinity,
    desc: 'Increase damage resistance for this run. Enemies still hit hard at high waves.',
    perLevel: 0.03, unit: 'damage resistance',
    baseCost: 28, requires: { id: 'health', level: 2 },
    nextText: (lv) => `+3% damage resistance (total +${Math.round((lv + 1) * 3)}%)`
  },
  {
    id: 'weaponDamage', name: 'WEAPON DAMAGE', icon: '⚔', maxLevel: Infinity,
    desc: 'Increase melee and gun damage for this run.',
    perLevel: 0.08, unit: 'weapon damage',
    baseCost: 32, requires: null,
    nextText: (lv) => `+8% weapon damage (total +${Math.round((lv + 1) * 8)}%)`
  },
  {
    id: 'fireRate', name: 'FIRE RATE', icon: '⚡', maxLevel: Infinity,
    desc: 'Attack faster for this run. Each weapon keeps its own minimum attack time.',
    perLevel: 0.04, unit: 'fire rate',
    baseCost: 36, requires: { id: 'weaponDamage', level: 2 },
    nextText: (lv) => `+4% fire rate (total +${Math.round((lv + 1) * 4)}%)`
  },
  {
    id: 'weaponRange', name: 'WEAPON RANGE', icon: '⌁', maxLevel: Infinity,
    desc: 'Increase melee reach, gun range and targeting distance for this run.',
    perLevel: 0.06, unit: 'weapon range',
    baseCost: 40, requires: { id: 'fireRate', level: 2 },
    nextText: (lv) => `+6% weapon range (total +${Math.round((lv + 1) * 6)}%)`
  }
];

export const ACADEMY_BY_ID = Object.fromEntries(ACADEMY_UPGRADES.map((u) => [u.id, u]));

/** Minimum attack time limits keep Academy fire rate from breaking weapon balance. */
export const FIRE_RATE_MIN_FACTOR = 0.62;
export const FIRE_RATE_MIN_SECONDS = 0.12;
export const ACADEMY_ARMOR_CAP = 0.8;
/** Prestige level that unlocks permanent Academy base stats. */
export const ACADEMY_KEEP_PRESTIGE = 3;
/** Academy levels stack with no limit. Kept for save compatibility. */
export const ACADEMY_BASE_MAX = Infinity;
/** Prestige level that keeps all unspent run research at run end. */
export const RESEARCH_FULL_KEEP_PRESTIGE = 6;
/** Share of unspent run research that is banked into the profile at run end. */
export const RUN_RESEARCH_KEEP = 0.10;

export function sanitizeAcademy(raw) {
  const out = {};
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const u of ACADEMY_UPGRADES) {
    const n = Math.floor(Number(src[u.id]) || 0);
    out[u.id] = Number.isFinite(n) ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, n)) : 0;
  }
  return out;
}

/** Repair permanent Academy base levels. These are saved on the profile. */
export function sanitizeAcademyBase(raw) {
  const out = {};
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  for (const u of ACADEMY_UPGRADES) {
    const n = Math.floor(Number(src[u.id]) || 0);
    out[u.id] = Number.isFinite(n) ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, n)) : 0;
  }
  return out;
}

/** Read one permanent base level. Missing or invalid values count as zero. */
export function academyBaseLevel(state, id) {
  const def = ACADEMY_BY_ID[id];
  if (!def) return 0;
  const tree = state?.academyBase || {};
  const n = Math.floor(Number(tree[id]) || 0);
  return Number.isFinite(n) ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, n)) : 0;
}

/** Add one run's Academy levels onto the permanent base. Returns the base and levels added. */
export function mergeAcademyBase(currentBase, runLevels) {
  const base = sanitizeAcademyBase(currentBase);
  const run = sanitizeAcademy(runLevels);
  let added = 0;
  for (const u of ACADEMY_UPGRADES) {
    if (!run[u.id]) continue;
    base[u.id] = Math.min(Number.MAX_SAFE_INTEGER, base[u.id] + run[u.id]);
    added += run[u.id];
  }
  return { base, added };
}

/** Share kept from a run: 100% at Prestige 6 and above, otherwise 10%. */
export function runResearchKeep(prestigeLevel = 0) {
  const level = Math.max(0, Math.floor(Number(prestigeLevel) || 0));
  return level >= RESEARCH_FULL_KEEP_PRESTIGE ? 1 : RUN_RESEARCH_KEEP;
}

/** Research points kept from a run, rounded down. Keeps exact Big digits. */
export function runResearchBanked(runResearch, prestigeLevel = 0) {
  let b;
  try { b = Big.from(runResearch ?? 0); } catch { b = Big.zero; }
  if (b.sign < 0) b = Big.zero;
  const keepFull = runResearchKeep(prestigeLevel) >= 1;
  const out = keepFull ? b.floor() : b.floor().divNum(10, 0).floor();
  return bigToPlain(out.sign < 0 ? Big.zero : out);
}

/** Read one run's Academy levels. Accepts a run state or a plain levels object. */
export function academyLevel(state, id) {
  const def = ACADEMY_BY_ID[id];
  if (!def) return 0;
  const tree = state?.academyLevels || state?.academy || state || {};
  const n = Math.floor(Number(tree[id]) || 0);
  return Number.isFinite(n) ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, n)) : 0;
}

/** Research cost to buy the next level when the current level is `level`. Doubles each level. */
export function academyCost(id, level = 0) {
  const def = ACADEMY_BY_ID[id];
  if (!def) return 0;
  const n = Math.max(0, Math.floor(Number(level) || 0));
  return bigToPlain(Big.from(def.baseCost || 0).mul(Big.pow2(n)).round());
}

/** Returns null when unlocked, or { id, name, level, have } when a prerequisite is missing. */
export function academyLock(state, id) {
  const def = ACADEMY_BY_ID[id];
  if (!def) return { locked: true, reason: 'Unknown upgrade', id: '', name: '', level: 0, have: 0 };
  const have = academyLevel(state, def.id);
  if (have >= def.maxLevel) return null;
  if (def.requires) {
    const need = def.requires;
    const req = ACADEMY_BY_ID[need.id];
    const got = academyLevel(state, need.id);
    if (got < need.level) {
      return {
        locked: true,
        id: need.id, name: req?.name || need.id, level: need.level, have: got,
        reason: `Requires ${req?.name || need.id} LV ${need.level} (you have LV ${got})`
      };
    }
  }
  return null;
}

export function academyUpgradeInfo(state, id) {
  const def = ACADEMY_BY_ID[id];
  if (!def) return null;
  const level = academyLevel(state, id);
  const baseLevel = academyBaseLevel(state, id);
  const totalLevel = baseLevel + level;
  const maxed = Number.isFinite(def.maxLevel) && level >= def.maxLevel;
  const lock = maxed ? null : academyLock(state, id);
  const costBig = maxed ? Big.zero : Big.from(def.baseCost || 0).mul(Big.pow2(level)).round();
  const cost = maxed ? 0 : bigToPlain(costBig);
  const researchBig = toBig(state?.research).floor();
  const research = bigToPlain(researchBig);
  const locked = Boolean(lock?.locked);
  const canBuy = !maxed && !locked && researchBig.cmp(costBig) >= 0;
  const fmtVal = (lv) => {
    const value = lv * def.perLevel;
    if (def.unit === 'damage resistance' || def.unit === 'weapon damage' || def.unit === 'fire rate' || def.unit === 'weapon range') {
      return `+${Math.round(value * 100)}%`;
    }
    return `+${Math.round(value)}`;
  };
  return {
    ...def, level, baseLevel, totalLevel, maxed, locked, lock, cost, costBig, canBuy,
    currentValue: fmtVal(totalLevel),
    nextValue: maxed ? null : fmtVal(totalLevel + 1),
    nextText: maxed ? 'MAX LEVEL' : def.nextText(totalLevel),
    afford: researchBig.cmp(costBig) >= 0
  };
}

export function canBuyAcademyUpgrade(state, id) {
  return Boolean(academyUpgradeInfo(state, id)?.canBuy);
}

/** Spend run research on the next Academy level for this run. Returns true when bought. */
export function buyAcademyUpgrade(state, id) {
  if (!state || !canBuyAcademyUpgrade(state, id)) return false;
  const info = academyUpgradeInfo(state, id);
  if (!state.academyLevels) state.academyLevels = sanitizeAcademy(state.academy || {});
  const left = toBig(state.research).floor().sub(toBig(info.cost)).floor();
  state.research = bigToPlain(left.sign < 0 ? Big.zero : left);
  state.academyLevels[id] = info.level + 1;
  state.addStat?.('academyUpgrades', 1);
  state.addStat?.('skillsBought', 1);
  state.markDirty?.();
  return true;
}

/** Total Academy bonuses: run levels plus permanent base levels. Missing levels count as zero. */
export function academyBonuses(state) {
  const run = (id) => academyLevel(state, id);
  const base = (id) => academyBaseLevel(state, id);
  const runHealth = run('health'), runArmor = run('armor'), runDmg = run('weaponDamage'), runRate = run('fireRate'), runRange = run('weaponRange');
  const health = runHealth + base('health');
  const armor = runArmor + base('armor');
  const dmg = runDmg + base('weaponDamage');
  const rate = runRate + base('fireRate');
  const range = runRange + base('weaponRange');
  const total = health + armor + dmg + rate + range;
  return {
    health, armor, damage: dmg, fireRate: rate, range,
    runTotalLevel: runHealth + runArmor + runDmg + runRate + runRange,
    baseTotalLevel: total - (runHealth + runArmor + runDmg + runRate + runRange),
    totalLevel: total,
    maxHpBonus: health * 15,
    armorBonus: armor * 0.03,
    damageMult: 1 + dmg * 0.08,
    fireRateMult: 1 + rate * 0.04,
    rangeMult: 1 + range * 0.06
  };
}

/** Player-facing current character stats with run Academy bonuses and without match-only buffs. */
export function academyCharacterStats(state, weapon = null) {
  const b = academyBonuses(state);
  const vit = Math.max(0, state?.skillLevel?.('vitality') || 0);
  const armorSkill = Math.max(0, state?.skillLevel?.('armor') || 0);
  const maxHp = 100 + vit * 10 + b.maxHpBonus;
  const totalArmor = Math.min(ACADEMY_ARMOR_CAP, armorSkill * 0.02 + b.armorBonus);
  const baseDmg = weapon ? (weapon.kind === 'gun' ? (weapon.damage || 1) * 12 : (weapon.damage || 1) * 14) : 14;
  const baseRange = weapon ? (weapon.kind === 'gun' ? (weapon.range || 12) : (weapon.reach || 2.4)) : null;
  return {
    maxHp, armor: totalArmor,
    damageMult: b.damageMult, fireRateMult: b.fireRateMult, rangeMult: b.rangeMult,
    weaponName: weapon?.name || 'Equipped weapon',
    weaponDamage: baseDmg * b.damageMult,
    weaponRange: baseRange !== null ? baseRange * b.rangeMult : null,
    bonuses: b
  };
}
