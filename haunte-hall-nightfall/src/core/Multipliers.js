/**
 * Multipliers.js — currency multipliers. Every currency gain goes through one
 * multiplicative stack:
 *
 *   total = character × permanent production doublers × prestige money bonus × (story / skills in Game)
 *
 * Characters get a permanent multiplier from CHARACTER_MULTIPLIERS. Shawn has
 * x2 to every currency (cash, scrap, gold, electric and research). New
 * characters only need a new table entry, for example { all: 3 } or
 * { cash: 2, scrap: 4 }.
 *
 * The x2 production doubler is a permanent upgrade bought with echoes. Each
 * purchase doubles all currency production again: x2, x4, x8, x16 …
 * Multipliers multiply; they never add.
 */
import { formatBig } from './BigNum.js';

/** Permanent character currency multipliers. "electric" is the UI name for power. */
export const CHARACTER_MULTIPLIERS = {
  default: { all: 1 },
  shawn: { all: 2 }
};

/** Resource keys that count as currency generation. */
export const CURRENCY_RESOURCE_KEYS = ['cash', 'scrap', 'power', 'gold', 'research'];

/** Highest number of x2 production doublers a player can own. */
export const MAX_PRODUCTION_DOUBLERS = 20;
/** Echo cost of the first doubler. Each next one costs DOUBLER_COST_GROWTH times more. */
export const DOUBLER_BASE_COST = 1000;
export const DOUBLER_COST_GROWTH = 3;

/** UI aliases so "electric" and "power" both map to the same currency. */
export const CURRENCY_ALIASES = { electric: 'power', power: 'power' };

export function normalizeCurrencyKey(key) {
  const k = String(key || '').toLowerCase();
  return CURRENCY_ALIASES[k] || k;
}

function rawSave(save) { return save?.data && typeof save.data === 'object' ? save.data : (save || {}); }

/** Read a per-currency multiplier from a character entry: { all, cash, scrap, electric, gold, research }. */
function entryMult(entry, key) {
  if (!entry || typeof entry !== 'object') return 1;
  const k = normalizeCurrencyKey(key);
  const v = entry[k] ?? entry[k === 'power' ? 'electric' : k] ?? entry.all ?? 1;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/**
 * Permanent character multiplier for one currency key (or 'all').
 * Future characters can add a table entry and/or a per-save override in
 * save.data.characterMultipliers[characterId].
 */
export function characterCurrencyMult(survivorId, key = 'all', save = null) {
  const id = String(survivorId || '');
  const base = id ? CHARACTER_MULTIPLIERS[id] : null;
  const custom = id ? (rawSave(save).characterMultipliers?.[id] || null) : null;
  return entryMult(base, key) * entryMult(custom, key);
}

/** Number of permanent x2 production doublers owned (0..MAX_PRODUCTION_DOUBLERS). */
export function productionDoublers(save) {
  const src = rawSave(save);
  const raw = src.production ?? save?.production ?? src;
  const n = Math.floor(Number(raw?.doublers) || 0);
  return Math.max(0, Math.min(MAX_PRODUCTION_DOUBLERS, Number.isFinite(n) ? n : 0));
}

/** Multiplier from the permanent x2 doublers: 2^doublers. */
export function doublerMult(save) {
  return Math.pow(2, productionDoublers(save));
}

/** Echo cost of the next x2 production doubler, or null at the maximum. */
export function doublerCost(save) {
  const n = productionDoublers(save);
  if (n >= MAX_PRODUCTION_DOUBLERS) return null;
  return Math.round(DOUBLER_BASE_COST * Math.pow(DOUBLER_COST_GROWTH, n));
}

/**
 * The multiplicative currency stack for one resource key. Prestige 6+ money
 * gain and story/skill bonuses are applied by Game.resourceGainMult on top,
 * exactly once each.
 */
export function currencyMultiplier(save, survivorId, key = 'cash') {
  const k = normalizeCurrencyKey(key);
  if (!CURRENCY_RESOURCE_KEYS.includes(k)) return 1;
  return characterCurrencyMult(survivorId, k, save) * doublerMult(save);
}

/** True when a survivor has a permanent currency multiplier above 1. */
export function hasCharacterMultiplier(survivorId, save = null) {
  return CURRENCY_RESOURCE_KEYS.some((k) => characterCurrencyMult(survivorId, k, save) > 1);
}

/** Breakdown of the currency stack for profile and HUD labels. */
export function multiplierBreakdown(save, survivorId) {
  const character = characterCurrencyMult(survivorId, 'cash', save);
  const doublers = doublerMult(save);
  const total = character * doublers;
  return {
    survivorId: survivorId || '',
    character,
    doublers,
    doublerLevel: productionDoublers(save),
    total
  };
}

/** Short label such as "x2", "x4" or "x2.09M". */
export function multiplierLabel(total) {
  const n = Number(total) || 1;
  if (n < 1000) {
    const s = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
    return `x${s}`;
  }
  return `x${formatBig(n)}`;
}

/** Full multiplier label for a save and survivor, e.g. "x8". */
export function currentMultiplierLabel(save, survivorId) {
  return multiplierLabel(multiplierBreakdown(save, survivorId).total);
}

/** One-line explanation for the profile screen. */
export function multiplierSummaryText(save, survivorId) {
  const b = multiplierBreakdown(save, survivorId);
  const parts = [];
  const name = String(survivorId || '').toLowerCase();
  if (b.character !== 1) parts.push(`${name ? name[0].toUpperCase() + name.slice(1) : 'Character'} x${b.character}`);
  if (b.doublerLevel > 0) parts.push(`x2 doublers x${b.doublerLevel} (x${formatBig(b.doublers)})`);
  if (!parts.length) parts.push('no bonus yet');
  return `${multiplierLabel(b.total)} (${parts.join(' · ')})`;
}
