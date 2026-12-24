/**
 * Astra.js — permanent endgame progression: Heavenly and Demonic trees.
 *
 * Every ability is a one-time permanent purchase spent with Astra Points (AP).
 * 10 Googol (10 × 10^100) research converts into 1 Astra Point.
 * Owned abilities are stored in the profile and never expire, reset or drop.
 */
import { Big } from './BigNum.js';

/** Exact Astra Point cost per tier (tier 1..15). */
export const ASTRA_TIER_COSTS = [
  1e6, 5e6, 25e6, 1e8, 5e8,
  1e9, 5e9, 25e9, 1e11, 5e11,
  1e12, 1e13, 1e14, 5e14, 999e12
];

/** 10 Googol = 1 Astra Point (1 Googol = 0.1 AP). */
export const ASTRA_CURRENCY_PER_POINT_TEXT = '1e101';
export const ASTRA_CURRENCY_PER_POINT = Big.from(ASTRA_CURRENCY_PER_POINT_TEXT);

const MAX_MOD = 1e100;

function capMult(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n > MAX_MOD) return MAX_MOD;
  return n < 0 ? 0 : n;
}

function mulMult(a, b) {
  return capMult(capMult(a) * capMult(b));
}

function addSafe(a, b) {
  const n = Number(a) + Number(b);
  return Number.isFinite(n) ? Math.min(MAX_MOD, Math.max(0, n)) : MAX_MOD;
}

/** Multiply two modifier sets, so Heavenly and Demonic abilities stack. */
function stackMods(base, src) {
  for (const key of ['hpMult', 'damageMult', 'resourceMult', 'turretDamageMult', 'turretRateMult', 'turretRangeMult', 'structureHpMult', 'speedMult', 'fireRateMult', 'bossDamageMult']) {
    base[key] = mulMult(base[key], src[key] ?? 1);
  }
  base.regenFrac = addSafe(base.regenFrac, src.regenFrac || 0);
  base.armorAdd = addSafe(base.armorAdd, src.armorAdd || 0);
  base.damageTakenMult = mulMult(base.damageTakenMult, src.damageTakenMult ?? 1);
  base.lifesteal = addSafe(base.lifesteal, src.lifesteal || 0);
  base.turretLifesteal = addSafe(base.turretLifesteal, src.turretLifesteal || 0);
  base.explosionRadius = Math.max(base.explosionRadius, src.explosionRadius || 0);
  base.explosionMult = Math.max(base.explosionMult, src.explosionMult || 0);
  base.allies = Math.max(base.allies, src.allies || 0);
  base.killDamageScaling = addSafe(base.killDamageScaling, src.killDamageScaling || 0);
  base.killAstraFlat = addSafe(base.killAstraFlat, src.killAstraFlat || 0);
  base.allMult = mulMult(base.allMult, src.allMult ?? 1);
  base.aoeOnHit = base.aoeOnHit || Boolean(src.aoeOnHit);
  base.chainUnlimited = base.chainUnlimited || Boolean(src.chainUnlimited);
  base.immuneNormal = base.immuneNormal || Boolean(src.immuneNormal);
  base.immuneAllNormal = base.immuneAllNormal || Boolean(src.immuneAllNormal);
  base.contactKill = base.contactKill || Boolean(src.contactKill);
  base.autoRevive = base.autoRevive || Boolean(src.autoRevive);
  base.battlefieldAnnihilation = base.battlefieldAnnihilation || Boolean(src.battlefieldAnnihilation);
  base.judgment = base.judgment || Boolean(src.judgment);
  base.singularity = base.singularity || Boolean(src.singularity);
  base.statusImmune = base.statusImmune || Boolean(src.statusImmune);
  base.soulHarvest = base.soulHarvest || Boolean(src.soulHarvest);
  base.killScalingUncapped = base.killScalingUncapped || Boolean(src.killScalingUncapped);
  if (src.passiveResources) {
    for (const key of ['cash', 'scrap', 'power', 'gold', 'research']) {
      base.passiveResources[key] += Math.max(0, Number(src.passiveResources[key]) || 0);
    }
  }
  return base;
}

function emptyMods() {
  return {
    hpMult: 1, damageMult: 1, resourceMult: 1,
    turretDamageMult: 1, turretRateMult: 1, turretRangeMult: 1, structureHpMult: 1,
    speedMult: 1, fireRateMult: 1, regenFrac: 0, armorAdd: 0, damageTakenMult: 1,
    lifesteal: 0, bossDamageMult: 1,
    explosionRadius: 0, explosionMult: 0, aoeOnHit: false, chainUnlimited: false,
    immuneNormal: false, immuneAllNormal: false, contactKill: false, autoRevive: false,
    battlefieldAnnihilation: false, judgment: false, singularity: false,
    allies: 0, soulHarvest: false, killAstraFlat: 0, statusImmune: false,
    turretLifesteal: 0, killDamageScaling: 0, killScalingUncapped: false,
    passiveResources: { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 },
    allMult: 1,
    ownedHeavenly: 0, ownedDemonic: 0, totalOwned: 0
  };
}

/** Ability definitions. `mods` is a patch merged into the aggregated modifier set. */
export const ASTRA_TREES = {
  heavenly: [
    {
      id: 'divineImmortality', tier: 1, name: 'Divine Immortality', icon: '✧',
      desc: 'Your body becomes a vessel of eternal light. Health is multiplied by 100, you regenerate 5% health every second, and ordinary enemy damage is permanently ignored.',
      effect: '+100× max health · 5%/s regeneration · immune to ordinary enemy damage',
      mods: { hpMult: 100, regenFrac: 0.05, immuneNormal: true }
    },
    {
      id: 'celestialFury', tier: 2, name: 'Celestial Fury', icon: '⚡',
      desc: 'Heavenly fire pours through every weapon, turret and melee strike. All damage is permanently multiplied by 1,000.',
      effect: '+1,000× all damage (weapons, turrets, melee)',
      mods: { damageMult: 1000 }
    },
    {
      id: 'infiniteArsenal', tier: 3, name: 'Infinite Arsenal', icon: '∞',
      desc: 'Your weapons never empty. Ammunition is unlimited, reloads are instant, and firing speed rises by 10×.',
      effect: 'Unlimited ammo · instant reload · +10× fire rate · +10× damage',
      mods: { fireRateMult: 10, damageMult: 10 }
    },
    {
      id: 'godspeed', tier: 4, name: 'Godspeed', icon: '➤',
      desc: 'Time bends around you. Movement speed rises by 3× and attack speed rises by 3× for the rest of your existence.',
      effect: '+3× movement speed · +3× attack speed',
      mods: { speedMult: 3, fireRateMult: 3 }
    },
    {
      id: 'heavensDominion', tier: 5, name: "Heaven's Dominion", icon: '♜',
      desc: 'Every turret, trap and defensive structure answers to Heaven. Turrets gain 100× damage, 3× range, 5× fire rate, and all structures gain 100× health.',
      effect: 'Turrets: +100× damage · +3× range · +5× fire rate · structures +100× health',
      mods: { turretDamageMult: 100, turretRangeMult: 3, turretRateMult: 5, structureHpMult: 100 }
    },
    {
      id: 'divineResurrection', tier: 6, name: 'Divine Resurrection', icon: '✝',
      desc: 'Death no longer holds you. When a fatal blow lands, you rise again at full health and keep all combat progress.',
      effect: 'Automatic resurrection at full health · permanent',
      mods: { autoRevive: true }
    },
    {
      id: 'radiantSingularity', tier: 7, name: 'Radiant Singularity', icon: '✺',
      desc: 'Each attack detonates a radiant energy explosion that destroys surrounding enemies for 50× the hit damage.',
      effect: 'Every hit releases a 9m explosion for 50× damage',
      mods: { aoeOnHit: true, explosionRadius: 9, explosionMult: 50 }
    },
    {
      id: 'holyOverlord', tier: 8, name: 'Holy Overlord', icon: '♛',
      desc: 'All earned resources and progression rewards are permanently multiplied by 100.',
      effect: '+100× all earned resources and rewards',
      mods: { resourceMult: 100 }
    },
    {
      id: 'eternalFortress', tier: 9, name: 'Eternal Fortress', icon: '⛨',
      desc: 'A fortress of divine armor surrounds you. Incoming damage is cut to 10% and normal enemies can never harm you.',
      effect: '-90% damage taken · immune to normal enemies',
      mods: { damageTakenMult: 0.1, armorAdd: 0.5, immuneNormal: true }
    },
    {
      id: 'seraphicAnnihilation', tier: 10, name: 'Seraphic Annihilation', icon: '✦',
      desc: 'Your attacks gain enormous splash damage and chain without limit through every nearby enemy for full hit damage.',
      effect: 'Unlimited chain splash · 14m radius · 100% splash damage',
      mods: { chainUnlimited: true, aoeOnHit: true, explosionRadius: 14, explosionMult: 1 }
    },
    {
      id: 'infiniteCreation', tier: 11, name: 'Infinite Creation', icon: '❂',
      desc: 'Creation flows from you without end. You permanently generate massive amounts of cash, scrap, electricity, research and gold every second.',
      effect: 'Permanently generates 1B cash, scrap, electricity and research per second, plus 1M gold per second',
      mods: {
        passiveResources: { cash: 1e9, scrap: 1e9, power: 1e9, gold: 1e6, research: 1e9 }
      }
    },
    {
      id: 'judgmentOfHeaven', tier: 12, name: 'Judgment of Heaven', icon: '☀',
      desc: 'A passive divine strike crashes down every few seconds on every enemy on the battlefield. Normal enemies are annihilated and bosses take massive damage.',
      effect: 'Periodic battlefield-wide divine strike · destroys normal enemies · heavy boss damage',
      mods: { judgment: true }
    },
    {
      id: 'ascendantReality', tier: 13, name: 'Ascendant Reality', icon: '◈',
      desc: 'You rewrite reality itself. All character stats, weapon damage, turret damage and resource production are permanently multiplied by 1,000.',
      effect: '+1,000× all stats, damage, turret damage and resources',
      mods: { allMult: 1000 }
    },
    {
      id: 'absoluteDivinity', tier: 14, name: 'Absolute Divinity', icon: '✹',
      desc: 'You become untouchable light. All ordinary enemy damage is ignored and standard enemies are eliminated the moment they touch you.',
      effect: 'Immune to ordinary enemies · instantly kills standard enemies on contact',
      mods: { immuneAllNormal: true, contactKill: true }
    },
    {
      id: 'theCreator', tier: 15, name: 'THE CREATOR', icon: '✵',
      desc: 'Ultimate heavenly form. Gain 1,000,000× all damage, health, resource generation and progression bonuses. Every attack becomes a battlefield-wide divine annihilation event that overwhelms normal enemies and bosses alike.',
      effect: '+1,000,000× all damage, health, resources and progression · every attack annihilates the battlefield',
      mods: {
        allMult: 1e6, immuneAllNormal: true, contactKill: true,
        battlefieldAnnihilation: true, regenFrac: 0.25, passiveResources: { cash: 1e12, scrap: 1e12, power: 1e12, gold: 1e9, research: 1e12 }
      }
    }
  ],
  demonic: [
    {
      id: 'bloodboundImmortality', tier: 1, name: 'Bloodbound Immortality', icon: '♥',
      desc: 'Blood keeps you alive. Health is multiplied by 50, every hit steals 25% life, you regenerate 3% health every second, and your damage grows with your kill count without limit.',
      effect: '+50× max health · 25% lifesteal · 3%/s regeneration · damage grows with kills',
      mods: { hpMult: 50, lifesteal: 0.25, regenFrac: 0.03, killDamageScaling: 0.001 }
    },
    {
      id: 'hellfireArsenal', tier: 2, name: 'Hellfire Arsenal', icon: '🔥',
      desc: 'Every weapon burns with hellfire. Guns and melee gain 100× damage, 5× fire rate, infinite ammunition and 20× explosion damage.',
      effect: '+100× damage · 5× fire rate · infinite ammo · 5m explosions for 20× damage',
      mods: { damageMult: 100, fireRateMult: 5, aoeOnHit: true, explosionRadius: 5, explosionMult: 20 }
    },
    {
      id: 'demonSpeed', tier: 3, name: 'Demon Speed', icon: '⚡',
      desc: 'Demonic speed floods your limbs. Movement and attack speed are permanently multiplied by 4×.',
      effect: '+4× movement speed · +4× attack and execution speed',
      mods: { speedMult: 4, fireRateMult: 4 }
    },
    {
      id: 'soulHarvest', tier: 4, name: 'Soul Harvest', icon: '☠',
      desc: 'Every enemy you kill yields bonus resources, Astra Points and permanent progression rewards.',
      effect: 'Every kill grants +1 Astra Point (× resource multipliers), 5× bonus cash and research',
      mods: { soulHarvest: true, killAstraFlat: 1 }
    },
    {
      id: 'infernalDominion', tier: 5, name: 'Infernal Dominion', icon: '♜',
      desc: 'Turrets and defenses become demonic engines. They gain 500× damage, heal you through lifesteal, and detonate demonic explosions on every hit.',
      effect: 'Turrets +500× damage · lifesteal from turret kills · 6m demonic explosions',
      mods: { turretDamageMult: 500, turretLifesteal: 0.1, aoeOnHit: true, explosionRadius: 6, explosionMult: 10 }
    },
    {
      id: 'armyOfTheDamned', tier: 6, name: 'Army of the Damned', icon: '⚔',
      desc: 'Five permanent demonic allies rise to fight beside you. They never expire and are continuously replenished if destroyed.',
      effect: '5 permanent demonic combat allies',
      mods: { allies: 5 }
    },
    {
      id: 'apocalypseEngine', tier: 7, name: 'Apocalypse Engine', icon: '✹',
      desc: 'Every attack ignites enormous chain explosions and area damage across the battlefield.',
      effect: 'Every hit triggers an 11m chain explosion for 100× damage',
      mods: { aoeOnHit: true, chainUnlimited: true, explosionRadius: 11, explosionMult: 100 }
    },
    {
      id: 'wrathOfTheAbyss', tier: 8, name: 'Wrath of the Abyss', icon: '😈',
      desc: 'All your damage is permanently multiplied by 100×, with an overwhelming 100× bonus against bosses.',
      effect: '+100× all damage · +100× damage vs bosses',
      mods: { damageMult: 100, bossDamageMult: 100 }
    },
    {
      id: 'devourerOfWorlds', tier: 9, name: 'Devourer of Worlds', icon: '🜏',
      desc: 'Every kill feeds you permanently. Damage, health and resource multipliers grow with your kill count, with no practical endgame cap.',
      effect: 'Kills permanently scale damage, health and resources (uncapped)',
      mods: { killScalingUncapped: true, killDamageScaling: 0.002 }
    },
    {
      id: 'hellsEternalFortress', tier: 10, name: "Hell's Eternal Fortress", icon: '⛨',
      desc: 'Demonic armor and eternal regeneration protect you. Damage taken is cut to 10%, status effects are ignored and you regenerate 5% health every second.',
      effect: '-90% damage taken · immune to status effects · 5%/s regeneration',
      mods: { damageTakenMult: 0.1, statusImmune: true, regenFrac: 0.05, immuneNormal: true }
    },
    {
      id: 'unholySingularity', tier: 11, name: 'Unholy Singularity', icon: '◉',
      desc: 'A passive implosion pulls enemies in every few seconds. Normal enemies are annihilated instantly and bosses take devastating damage.',
      effect: 'Periodic implosion · annihilates normal enemies · heavy boss damage',
      mods: { singularity: true }
    },
    {
      id: 'demonOverlord', tier: 12, name: 'Demon Overlord', icon: '♛',
      desc: 'All currency and resource generation is permanently multiplied by 10,000×.',
      effect: '+10,000× all currency and resources',
      mods: { resourceMult: 10000 }
    },
    {
      id: 'realityCorruption', tier: 13, name: 'Reality Corruption', icon: '◈',
      desc: 'Reality rots in your presence. All character, weapon, turret and research bonuses are permanently multiplied by 10,000.',
      effect: '+10,000× all character, weapon, turret and research bonuses',
      mods: { allMult: 10000 }
    },
    {
      id: 'lordOfTheApocalypse', tier: 14, name: 'Lord of the Apocalypse', icon: '☄',
      desc: 'You become the end of all things. Ordinary enemies cannot harm you, bosses take 1,000× extra damage, and every attack unleashes battlefield-wide demonic destruction.',
      effect: 'Immune to ordinary enemies · +1,000× boss damage · battlefield-wide destruction on every attack',
      mods: { immuneAllNormal: true, bossDamageMult: 1000, battlefieldAnnihilation: true }
    },
    {
      id: 'theDevilHimself', tier: 15, name: 'THE DEVIL HIMSELF', icon: '👹',
      desc: 'Ultimate demonic form. Gain 1,000,000× damage, health, resource production and progression bonuses. Every attack becomes a massive apocalyptic event: normal enemies are annihilated and bosses suffer devastating damage.',
      effect: '+1,000,000× all damage, health, resources and progression · every attack is a battlefield apocalypse',
      mods: {
        allMult: 1e6, immuneAllNormal: true, contactKill: true, battlefieldAnnihilation: true,
        bossDamageMult: 100, regenFrac: 0.25, lifesteal: 0.25,
        passiveResources: { cash: 1e12, scrap: 1e12, power: 1e12, gold: 1e9, research: 1e12 }
      }
    }
  ]
};

/** Flat ability list and lookup map, with exact tier costs attached. */
export const ASTRA_ABILITIES = [];
export const ASTRA_BY_ID = {};
for (const tree of ['heavenly', 'demonic']) {
  ASTRA_TREES[tree].forEach((def, index) => {
    const ability = { ...def, tree, cost: ASTRA_TIER_COSTS[index] };
    ASTRA_TREES[tree][index] = ability;
    ASTRA_ABILITIES.push(ability);
    ASTRA_BY_ID[ability.id] = ability;
  });
}

export const ASTRA_TREE_IDS = ['heavenly', 'demonic'];

export function defaultAstraSave() {
  return { points: '0', owned: { heavenly: [], demonic: [] }, kills: '0' };
}

function bigStorage(raw) {
  let b;
  try { b = Big.from(raw ?? 0).floor(); } catch { b = Big.zero; }
  if (b.sign < 0) b = Big.zero;
  return b.toStorage();
}

/** Repair the Astra save block. Purchased abilities are merged, never dropped. */
export function sanitizeAstra(raw) {
  const base = defaultAstraSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const owned = raw.owned && typeof raw.owned === 'object' ? raw.owned : {};
  for (const tree of ASTRA_TREE_IDS) {
    const list = Array.isArray(owned[tree]) ? owned[tree] : [];
    const valid = [];
    for (const id of list) {
      if (ASTRA_BY_ID[id]?.tree === tree && !valid.includes(id)) valid.push(id);
    }
    // Keep tier order so the tree reads cleanly.
    valid.sort((a, b) => ASTRA_BY_ID[a].tier - ASTRA_BY_ID[b].tier);
    base.owned[tree] = valid;
  }
  base.points = bigStorage(raw.points);
  base.kills = bigStorage(raw.kills);
  return base;
}

/** Merge two Astra save blocks without losing any purchase. Used during cloud/local sync. */
export function mergeAstra(a, b) {
  const x = sanitizeAstra(a);
  const y = sanitizeAstra(b);
  const out = defaultAstraSave();
  for (const tree of ASTRA_TREE_IDS) {
    const set = new Set([...x.owned[tree], ...y.owned[tree]]);
    out.owned[tree] = [...set].sort((p, q) => ASTRA_BY_ID[p].tier - ASTRA_BY_ID[q].tier);
  }
  out.points = bigStorage(Big.max(Big.from(x.points), Big.from(y.points)));
  out.kills = bigStorage(Big.max(Big.from(x.kills), Big.from(y.kills)));
  return out;
}

export function astraData(save) {
  if (save?.data?.astra) return save.data.astra;
  if (save?.astra) return save.astra;
  return defaultAstraSave();
}

export function astraPointsBig(save) {
  try {
    const b = Big.from(astraData(save)?.points ?? 0).floor();
    return b.sign < 0 ? Big.zero : b;
  } catch { return Big.zero; }
}

export function astraKillsBig(save) {
  try {
    const b = Big.from(astraData(save)?.kills ?? 0).floor();
    return b.sign < 0 ? Big.zero : b;
  } catch { return Big.zero; }
}

export function astraOwned(save, tree) {
  if (tree && ASTRA_TREE_IDS.includes(tree)) return astraData(save)?.owned?.[tree] || [];
  return [...(astraData(save)?.owned?.heavenly || []), ...(astraData(save)?.owned?.demonic || [])];
}

/** Ability ownership: OWNED, LOCKED (earlier tier not owned) or AVAILABLE. */
export function astraStatus(save, id) {
  const def = ASTRA_BY_ID[id];
  if (!def) return 'LOCKED';
  const owned = astraOwned(save, def.tree);
  if (owned.includes(id)) return 'OWNED';
  if (def.tier === 1) return 'AVAILABLE';
  const prev = ASTRA_TREES[def.tree][def.tier - 2];
  return prev && owned.includes(prev.id) ? 'AVAILABLE' : 'LOCKED';
}

export function astraCostBig(id) {
  const def = ASTRA_BY_ID[id];
  return Big.from(def ? def.cost : 0);
}

export function canBuyAstra(save, id) {
  const def = ASTRA_BY_ID[id];
  if (!def) return false;
  if (astraStatus(save, id) !== 'AVAILABLE') return false;
  return astraPointsBig(save).cmp(astraCostBig(id)) >= 0;
}

/** Astra Points gained by converting existing currency: floor(currency / 10^101). */
export function astraPointsForCurrency(currency) {
  let b;
  try { b = Big.from(currency); } catch { b = Big.zero; }
  if (b.sign <= 0 || b.isZero()) return Big.zero;
  // Exact floor division by 10^101 using Big's mantissa and exponent fields.
  const exp = b.e - 101;
  if (exp >= 0) {
    if (exp > 200000) return Big.zero;
    return new Big(b.n * (10n ** BigInt(exp)), 0);
  }
  const k = -exp;
  if (k > 200000) return Big.zero;
  const q = b.n / (10n ** BigInt(k));
  return q > 0n ? new Big(q, 0) : Big.zero;
}

/** Research needed to buy a whole number of Astra Points. */
export function astraCurrencyCost(points) {
  let p;
  try { p = Big.from(points).floor(); } catch { p = Big.zero; }
  if (p.sign <= 0) return Big.zero;
  return p.mul(ASTRA_CURRENCY_PER_POINT);
}

const modsCache = new WeakMap();

/** Aggregated permanent modifiers from every owned Heavenly and Demonic ability. */
export function astraMods(save) {
  const data = astraData(save);
  const key = `${(data?.owned?.heavenly || []).join(',')}|${(data?.owned?.demonic || []).join(',')}|${data?.kills || 0}`;
  if (save && typeof save === 'object') {
    const hit = modsCache.get(save);
    if (hit && hit.key === key) return hit.mods;
  }
  const m = emptyMods();
  for (const tree of ASTRA_TREE_IDS) {
    for (const id of data?.owned?.[tree] || []) {
      const def = ASTRA_BY_ID[id];
      if (!def || !def.mods) continue;
      stackMods(m, def.mods);
      if (tree === 'heavenly') m.ownedHeavenly++;
      else m.ownedDemonic++;
    }
  }
  m.totalOwned = m.ownedHeavenly + m.ownedDemonic;
  // Kill-based scaling: Bloodbound and Devourer of Worlds, uncapped for practical play.
  if (m.killDamageScaling > 0) {
    let kills = 0;
    try { kills = Big.from(data?.kills ?? 0).toNumber() || 0; } catch { kills = 0; }
    if (!Number.isFinite(kills) || kills < 0) kills = 0;
    kills = Math.min(kills, 1e15);
    const scale = 1 + kills * m.killDamageScaling;
    m.damageMult = mulMult(m.damageMult, scale);
    m.hpMult = mulMult(m.hpMult, scale);
    m.resourceMult = mulMult(m.resourceMult, scale);
    if (m.killScalingUncapped) m.turretDamageMult = mulMult(m.turretDamageMult, scale);
  }
  // Ascendant Reality / Reality Corruption / ultimate forms multiply all core outputs.
  if (m.allMult > 1) {
    m.damageMult = mulMult(m.damageMult, m.allMult);
    m.hpMult = mulMult(m.hpMult, m.allMult);
    m.resourceMult = mulMult(m.resourceMult, m.allMult);
    m.turretDamageMult = mulMult(m.turretDamageMult, m.allMult);
  }
  m.damageTakenMult = Math.max(0, Math.min(1, m.damageTakenMult));
  if (save && typeof save === 'object') modsCache.set(save, { key, mods: m });
  return m;
}

/** Add Astra Points to the profile. Accepts any Big-able value; returns the rounded gain. */
export function grantAstraPoints(save, amount) {
  const data = save?.data?.astra;
  if (!data) return Big.zero;
  let gain;
  try { gain = Big.from(amount).floor(); } catch { gain = Big.zero; }
  if (gain.sign <= 0) return Big.zero;
  data.points = astraPointsBig(save).add(gain).toStorage();
  return gain;
}

/** Award a kill to the Astra progression: count it and apply Soul Harvest rewards. */
export function recordAstraKill(save, opts = {}) {
  const data = save?.data?.astra;
  if (!data) return { points: Big.zero, resourceMult: 1 };
  const kills = astraKillsBig(save).add(1);
  data.kills = kills.toStorage();
  const m = astraMods(save);
  let points = Big.zero;
  if (m.soulHarvest && m.killAstraFlat > 0) {
    // Resources multiply the harvested Astra Points, but at least 1 AP is always granted.
    let mult = m.resourceMult;
    if (!Number.isFinite(mult) || mult < 1) mult = 1;
    const base = Big.from(m.killAstraFlat).floor();
    points = base.mulNum(Math.min(mult, 1e9)).floor();
    if (points.sign <= 0) points = base;
    grantAstraPoints(save, points);
  }
  return {
    points,
    resourceMult: m.soulHarvest ? (opts.boss ? 25 : 5) : 1
  };
}
