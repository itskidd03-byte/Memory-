/**
 * LocalLeaderboard.js — on-device leaderboard that works with no internet.
 * It stores one row per local player name with the same categories as the
 * global board. Local rows are records for this device only; they are never
 * shown as verified global scores.
 */
import { Big } from './BigNum.js';

export const LOCAL_BOARD_SLOT = 'hauntehall.localboard.v1';
export const LOCAL_BOARD_VERSION = 1;

/** Categories ranked on both the local and the global board. */
export const BOARD_CATEGORIES = ['overall', 'cash', 'scrap', 'gold', 'electric', 'lifetime', 'research', 'night', 'kills', 'bosses', 'playtime', 'prestige'];
/** Categories stored as Big currency totals. */
export const BIG_STAT_KEYS = ['cash', 'scrap', 'gold', 'electric', 'lifetime', 'research'];
/** Categories counted up across runs. */
export const ADD_STAT_KEYS = ['cash', 'scrap', 'gold', 'electric', 'lifetime', 'research', 'kills', 'bosses', 'playtime'];
/** Categories kept as the best value. */
export const MAX_STAT_KEYS = ['night', 'prestige'];
/** Server category id -> profile stats field. */
export const CATEGORY_STAT_FIELD = {
  cash: 'cash', scrap: 'scrap', gold: 'gold', electric: 'electric', lifetime: 'lifetime', research: 'research',
  night: 'highestNight', kills: 'monstersKilled', bosses: 'bossesKilled',
  playtime: 'playSeconds', prestige: 'prestige'
};

export function emptyStats() {
  return {
    cash: '0', scrap: '0', gold: '0', electric: '0', lifetime: '0', research: '0',
    highestNight: 0, monstersKilled: 0, bossesKilled: 0, playSeconds: 0, prestige: 0
  };
}

/** Repair one stats object from untrusted storage. */
export function sanitizeStats(raw) {
  const out = emptyStats();
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const key of BIG_STAT_KEYS) {
    let v;
    try { v = Big.from(src[key] ?? 0); } catch { v = Big.zero; }
    out[key] = v.sign < 0 ? '0' : v.toStorage();
  }
  for (const key of ['highestNight', 'monstersKilled', 'bossesKilled', 'playSeconds', 'prestige']) {
    const n = Math.floor(Number(src[key]) || 0);
    out[key] = Math.max(0, Number.isFinite(n) ? n : 0);
  }
  return out;
}

/** Add one run summary to a stats object. Returns the new stats object. */
export function addStats(base, summary = {}) {
  const cur = sanitizeStats(base);
  const next = { ...cur };
  const get = (key) => Big.from(cur[key] ?? 0);
  const add = (key, value) => {
    let v;
    try { v = Big.from(value ?? 0); } catch { v = Big.zero; }
    if (v.sign < 0) v = Big.zero;
    return get(key).add(v).toStorage();
  };
  next.cash = add('cash', summary.cash);
  next.scrap = add('scrap', summary.scrap);
  next.gold = add('gold', summary.gold);
  next.electric = add('electric', summary.electric ?? summary.power);
  next.research = add('research', summary.research);
  next.lifetime = add('lifetime', Big.from(summary.cash ?? 0).add(summary.scrap ?? 0).add(summary.gold ?? 0).add(summary.electric ?? summary.power ?? 0));
  next.monstersKilled = cur.monstersKilled + Math.max(0, Math.floor(Number(summary.kills) || 0));
  next.bossesKilled = cur.bossesKilled + Math.max(0, Math.floor(Number(summary.bossKills) || 0));
  next.playSeconds = cur.playSeconds + Math.max(0, Math.floor(Number(summary.playSeconds) || 0));
  next.highestNight = Math.max(cur.highestNight, Math.max(0, Math.floor(Number(summary.nights) || 0)));
  next.prestige = Math.max(cur.prestige, Math.max(0, Math.floor(Number(summary.prestige) || 0)));
  return next;
}

/** Score value (as a string for currencies, number for counts) for one category. */
export function categoryScore(stats, category) {
  const field = CATEGORY_STAT_FIELD[category];
  if (!field) return null;
  const s = stats || {};
  if (BIG_STAT_KEYS.includes(field)) return Big.from(s[field] ?? 0).toStorage();
  return Math.max(0, Math.floor(Number(s[field]) || 0));
}

export function compareCategory(category, a, b) {
  const field = CATEGORY_STAT_FIELD[category];
  if (!field) return 0;
  if (BIG_STAT_KEYS.includes(field)) return Big.compare(a?.[field] ?? 0, b?.[field] ?? 0);
  return (Number(a?.[field]) || 0) - (Number(b?.[field]) || 0);
}

function loadRaw(storage) {
  try {
    const raw = storage?.getItem?.(LOCAL_BOARD_SLOT);
    if (!raw) return { v: LOCAL_BOARD_VERSION, players: {} };
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !data.players || typeof data.players !== 'object') {
      return { v: LOCAL_BOARD_VERSION, players: {} };
    }
    return data;
  } catch {
    return { v: LOCAL_BOARD_VERSION, players: {} };
  }
}

function saveRaw(storage, data) {
  try { storage?.setItem?.(LOCAL_BOARD_SLOT, JSON.stringify(data)); return true; } catch { return false; }
}

function cleanName(name) {
  const n = String(name || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return n || 'Survivor';
}

export function loadLocalBoard(storage = globalThis.localStorage) {
  const raw = loadRaw(storage);
  const players = {};
  for (const [key, row] of Object.entries(raw.players || {})) {
    if (!row || typeof row !== 'object') continue;
    players[key] = {
      name: cleanName(row.name),
      character: String(row.character || 'mara').slice(0, 24),
      updatedAt: Number(row.updatedAt) || 0,
      stats: sanitizeStats(row.stats),
      ranks: row.ranks && typeof row.ranks === 'object' ? row.ranks : {}
    };
  }
  return { v: LOCAL_BOARD_VERSION, players };
}

/**
 * Add one finished run to the local board. Works offline. `summary` uses the
 * same shape as the global run summary: { name, character, cash, scrap, gold,
 * electric, research, nights, kills, bossKills, playSeconds, prestige, verified }.
 */
export function recordLocalRun(summary = {}, storage = globalThis.localStorage) {
  const data = loadLocalBoard(storage);
  const name = cleanName(summary.name);
  const key = name.toLowerCase();
  const prev = data.players[key] || { name, character: 'mara', updatedAt: 0, stats: emptyStats(), ranks: {} };
  const stats = addStats(prev.stats, summary);
  data.players[key] = {
    name: prev.name || name,
    character: String(summary.character || prev.character || 'mara').slice(0, 24),
    updatedAt: Date.now(),
    stats,
    ranks: prev.ranks || {}
  };
  saveRaw(storage, data);
  return data.players[key];
}

function entriesFor(data, category) {
  const field = CATEGORY_STAT_FIELD[category];
  if (!field) return [];
  const rows = Object.values(data.players || {});
  rows.sort((a, b) => {
    const d = compareCategory(category, b.stats, a.stats);
    if (d !== 0) return d;
    return String(a.name).localeCompare(String(b.name));
  });
  return rows;
}

/** Ranked list (best first) for one category, with local rank movement. */
export function localBoardTop(category = 'cash', limit = 100, opts = {}) {
  const storage = opts.storage === undefined ? globalThis.localStorage : opts.storage;
  const data = loadLocalBoard(storage);
  const rows = entriesFor(data, category);
  const you = String(opts.you || '').toLowerCase();
  let changed = false;
  const out = rows.map((row, i) => {
    const rank = i + 1;
    const prev = row.ranks?.[category];
    let movement = null;
    if (prev && typeof prev === 'object') {
      if (prev.rank !== rank) {
        movement = prev.rank - rank;
        row.ranks[category] = { rank, prevRank: prev.rank, at: Date.now() };
        changed = true;
      } else if (prev.prevRank) {
        movement = prev.prevRank - rank;
      }
    } else {
      row.ranks[category] = { rank, prevRank: null, at: Date.now() };
      changed = true;
    }
    return {
      rank,
      username: row.name,
      character: row.character,
      score: categoryScore(row.stats, category),
      movement,
      verified: false,
      legacy: false,
      local: true,
      you: Boolean(you) && row.name.toLowerCase() === you,
      stats: row.stats
    };
  });
  if (changed) saveRaw(storage, data);
  const top = out.slice(0, Math.max(1, Math.min(100, Math.floor(Number(limit) || 100))));
  const me = you ? out.find((r) => r.you) || null : null;
  return { top, me, total: out.length };
}

/**
 * Overall local ranking: every player is ranked in each of the 11 scored
 * categories, then gets 1000 * (players - rank + 1) / players points per
 * category (the same formula as the global overall board).
 */
export function localBoardOverall(limit = 100, opts = {}) {
  const storage = opts.storage === undefined ? globalThis.localStorage : opts.storage;
  const data = loadLocalBoard(storage);
  const you = String(opts.you || '').toLowerCase();
  const rows = Object.values(data.players || {});
  const n = rows.length;
  const scored = ['cash', 'scrap', 'gold', 'electric', 'lifetime', 'research', 'night', 'kills', 'bosses', 'playtime', 'prestige'];
  const points = new Map();
  for (const row of rows) points.set(row, 0);
  if (n > 0) {
    for (const cat of scored) {
      const ranked = entriesFor(data, cat);
      ranked.forEach((row, i) => {
        points.set(row, points.get(row) + Math.round(1000 * (n - (i + 1) + 1) / n));
      });
    }
  }
  const sorted = rows.slice().sort((a, b) => {
    const d = (points.get(b) || 0) - (points.get(a) || 0);
    if (d !== 0) return d;
    return String(a.name).localeCompare(String(b.name));
  });
  let changed = false;
  const out = sorted.map((row, i) => {
    const rank = i + 1;
    const prev = row.ranks?.overall;
    let movement = null;
    if (prev && typeof prev === 'object') {
      if (prev.rank !== rank) {
        movement = prev.rank - rank;
        row.ranks.overall = { rank, prevRank: prev.rank, at: Date.now() };
        changed = true;
      } else if (prev.prevRank) {
        movement = prev.prevRank - rank;
      }
    } else {
      row.ranks.overall = { rank, prevRank: null, at: Date.now() };
      changed = true;
    }
    return {
      rank,
      username: row.name,
      character: row.character,
      score: String(points.get(row) || 0),
      movement,
      verified: false,
      legacy: false,
      local: true,
      you: Boolean(you) && row.name.toLowerCase() === you,
      stats: row.stats
    };
  });
  if (changed) saveRaw(storage, data);
  const top = out.slice(0, Math.max(1, Math.min(100, Math.floor(Number(limit) || 100))));
  const me = you ? out.find((r) => r.you) || null : null;
  return { top, me, total: out.length };
}

/** Remove one local player row by name (used by tests and profile reset). */
export function removeLocalPlayer(name, storage = globalThis.localStorage) {
  const data = loadLocalBoard(storage);
  const key = cleanName(name).toLowerCase();
  if (!data.players[key]) return false;
  delete data.players[key];
  saveRaw(storage, data);
  return true;
}
