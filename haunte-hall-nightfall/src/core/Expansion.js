/**
 * Expansion.js — permanent endgame rules and save state.
 * Lore Archive, Research Lab, Monster Codex, mastery, contracts, cosmetics,
 * legendary equipment, hidden rooms, Curse Origins, relationships, Boss Rush,
 * Corruption progression, Roguelike Expedition and cursed difficulty tiers.
 */
import * as THREE from 'three';
import { SURVIVORS, MONSTERS, STANDARD_SURVIVOR_IDS, isTurretKind } from '../data/content.js';
import { STORY_SURVIVORS, STORY_ORDER, STORY_CHAPTERS, storyBossPair } from '../data/story.js';
import { ZOMBIE_TYPES, ZOMBIE_BOSSES } from '../data/horde.js';
import * as D from '../data/expansionData.js';
import { applyAttire, applyStructureAttire, removeAttire } from './Attire.js';
import { Big, formatBig } from './BigNum.js';
import { toBig } from './utils.js';

const CLONE = (o) => JSON.parse(JSON.stringify(o));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const INT = (v) => Math.max(0, Math.floor(num(v, 0)));
const ALL_CHARS = SURVIVORS.map((s) => s.id);
const LORE_IDS = new Set(D.LORE_ENTRIES.map((e) => e.id));
const SET_IDS = new Set(Object.keys(D.LORE_SETS));
const SKIN_IDS = new Set(D.COSMETIC_LIST.map((c) => c.id));
const EQUIP_IDS = new Set(D.EQUIPMENT.map((e) => e.id));
const RESEARCH_IDS = new Set(D.RESEARCH_TREE.map((n) => n.id));
const MUTATION_IDS = new Set(D.MUTATIONS.map((m) => m.id));
const TITLE_IDS = new Set(Object.keys(D.TITLES));
const HIDDEN_IDS = new Set(D.HIDDEN_ROOM_VARIANTS.map((v) => v.id));
const SECRET_BOSS_IDS = new Set(Object.keys(D.SECRET_BOSSES));
const BOSS_RUSH_IDS = new Set(D.BOSS_RUSH_TIERS.map((t) => t.id));
const EXPEDITION_IDS = new Set(D.EXPEDITION_TIERS.map((t) => t.id));
const DIFFICULTY_IDS = new Set(D.CURSED_TIERS.map((t) => t.id));
const ACH_IDS = new Set(D.EXPANSION_ACHIEVEMENTS.map((a) => a.id));

export function defaultExpansionSave() {
  const materials = {};
  for (const k of D.MATERIAL_KEYS) materials[k] = 0;
  return {
    lore: {}, loreSetsClaimed: {}, materials,
    research: { done: [], queue: [], active: null },
    codex: { kills: {}, mutations: {} },
    mastery: { xp: {}, claimed: {}, challenges: {}, aura: {} },
    contracts: { dailyKey: '', weeklyKey: '', daily: null, weekly: null, counters: { daily: {}, weekly: {}, lifetime: {} }, claimed: {} },
    cosmetics: { unlocked: {}, selected: { character: {}, turret: 'default', bed: 'default' } },
    quest: { step: 0, done: [], flags: {} },
    relationships: { unlocked: {}, rewarded: {} },
    hiddenRooms: { variants: {}, count: 0 },
    equipment: { owned: {}, equipped: [], levels: {}, shards: {} },
    achievements: {}, titles: { unlocked: {}, selected: '' }, extraTitles: {},
    expedition: { bestDepth: 0, extracted: 0, runs: 0, bestTier: 'novice' },
    corruption: { nightBest: 0, essence: 0, tree: {}, converted: 0, rooms: 0, runs: 0 },
    bossRush: { tiers: {}, bestStreak: 0, runs: [] },
    difficulty: { unlocked: {}, cleared: {} },
    secretBosses: {},
    counters: {}, flags: {}
  };
}

function sanitizeNumMap(raw, keys = null, int = true) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (keys && !keys.has(k)) continue;
    out[k] = int ? INT(v) : Math.max(0, num(v));
  }
  return out;
}
function sanitizeBoolMap(raw, keys = null) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (keys && !keys.has(k)) continue;
    if (v) out[k] = true;
  }
  return out;
}
function sanitizeList(raw, keys) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x) => keys.has(x)))];
}

/** Repair saved expansion progress. Unknown fields and bad ids are dropped. */
export function sanitizeExpansion(raw) {
  const base = defaultExpansionSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = base;
  out.lore = {};
  for (const id of LORE_IDS) if (raw.lore?.[id]) out.lore[id] = Math.max(0, num(raw.lore[id], 1)) || 1;
  for (const id of SET_IDS) if (raw.loreSetsClaimed?.[id]) out.loreSetsClaimed[id] = true;
  out.materials = {};
  for (const k of D.MATERIAL_KEYS) out.materials[k] = INT(raw.materials?.[k]);
  const r = raw.research || {};
  out.research.done = sanitizeList(r.done, RESEARCH_IDS);
  out.research.queue = sanitizeList(r.queue, RESEARCH_IDS).filter((id) => !out.research.done.includes(id)).slice(0, 3);
  if (r.active && RESEARCH_IDS.has(r.active.id) && !out.research.done.includes(r.active.id) && !out.research.queue.includes(r.active.id)) {
    out.research.active = { id: r.active.id, endsAt: Math.max(0, num(r.active.endsAt, 0)) };
  }
  out.codex.kills = sanitizeNumMap(raw.codex?.kills);
  out.codex.mutations = sanitizeNumMap(raw.codex?.mutations, MUTATION_IDS);
  out.mastery.xp = sanitizeNumMap(raw.mastery?.xp, new Set(ALL_CHARS), false);
  out.mastery.claimed = {};
  for (const id of ALL_CHARS) {
    const arr = Array.isArray(raw.mastery?.claimed?.[id]) ? raw.mastery.claimed[id] : [];
    const levels = [...new Set(arr.map((l) => Math.floor(num(l, 0))).filter((l) => l >= 1 && l <= D.MASTERY_MAX))].sort((a, b) => a - b);
    if (levels.length) out.mastery.claimed[id] = levels;
  }
  out.mastery.challenges = {};
  for (const id of ALL_CHARS) {
    const src = raw.mastery?.challenges?.[id];
    if (!src || typeof src !== 'object') continue;
    const valid = new Set(D.challengesFor(id).map((c) => c.id));
    const got = Object.keys(src).filter((k) => src[k] && valid.has(k));
    if (got.length) out.mastery.challenges[id] = Object.fromEntries(got.map((k) => [k, true]));
  }
  out.mastery.aura = sanitizeBoolMap(raw.mastery?.aura, new Set(ALL_CHARS));
  const c = raw.contracts || {};
  out.contracts.dailyKey = typeof c.dailyKey === 'string' ? c.dailyKey.slice(0, 40) : '';
  out.contracts.weeklyKey = typeof c.weeklyKey === 'string' ? c.weeklyKey.slice(0, 40) : '';
  out.contracts.daily = Array.isArray(c.daily) ? c.daily.filter((x) => x && typeof x.key === 'string' && typeof x.stat === 'string').slice(0, 6) : null;
  out.contracts.weekly = Array.isArray(c.weekly) ? c.weekly.filter((x) => x && typeof x.key === 'string' && typeof x.stat === 'string').slice(0, 5) : null;
  for (const scope of ['daily', 'weekly', 'lifetime']) out.contracts.counters[scope] = sanitizeNumMap(c.counters?.[scope]);
  out.contracts.claimed = sanitizeBoolMap(c.claimed);
  const cos = raw.cosmetics || {};
  out.cosmetics.unlocked = sanitizeBoolMap(cos.unlocked, SKIN_IDS);
  for (const id of SKIN_IDS) {
    const skin = D.COSMETIC_BY_ID[id];
    if (skin && (skin.rule?.always || id === 'char:default')) out.cosmetics.unlocked[id] = true;
  }
  const sel = cos.selected || {};
  out.cosmetics.selected.character = {};
  for (const [charId, skinId] of Object.entries(sel.character && typeof sel.character === 'object' ? sel.character : {})) {
    const skin = D.COSMETIC_BY_ID[skinId];
    if (!skin || skin.kind !== 'character' || skin.character !== charId) continue;
    if (out.cosmetics.unlocked[skinId]) out.cosmetics.selected.character[charId] = skinId;
  }
  const ts = D.COSMETIC_BY_ID[sel.turret];
  out.cosmetics.selected.turret = ts && ts.kind === 'turret' && out.cosmetics.unlocked[ts.id] ? ts.id : 'default';
  const bs = D.COSMETIC_BY_ID[sel.bed];
  out.cosmetics.selected.bed = bs && bs.kind === 'bed' && out.cosmetics.unlocked[bs.id] ? bs.id : 'default';
  const q = raw.quest || {};
  out.quest.step = Math.max(0, Math.min(D.QUEST_STEPS.length, Math.floor(num(q.step, 0))));
  out.quest.done = Array.isArray(q.done) ? [...new Set(q.done.filter((x) => typeof x === 'string'))].slice(0, D.QUEST_STEPS.length) : [];
  out.quest.flags = sanitizeBoolMap(q.flags);
  const rel = raw.relationships || {};
  out.relationships.unlocked = {};
  for (const relDef of D.RELATIONSHIPS) {
    const src = rel.unlocked?.[relDef.id];
    if (src && typeof src === 'object') {
      const valid = new Set(relDef.entries.map((e) => e.id));
      const got = Object.keys(src).filter((k) => src[k] && valid.has(k));
      if (got.length) out.relationships.unlocked[relDef.id] = Object.fromEntries(got.map((k) => [k, true]));
    }
  }
  out.relationships.rewarded = sanitizeBoolMap(rel.rewarded, new Set(D.RELATIONSHIPS.map((x) => x.id)));
  out.hiddenRooms.variants = sanitizeBoolMap(raw.hiddenRooms?.variants, HIDDEN_IDS);
  out.hiddenRooms.count = INT(raw.hiddenRooms?.count);
  const eq = raw.equipment || {};
  out.equipment.owned = sanitizeBoolMap(eq.owned, EQUIP_IDS);
  out.equipment.equipped = sanitizeList(eq.equipped, EQUIP_IDS).filter((id) => out.equipment.owned[id]).slice(0, 2);
  out.equipment.levels = sanitizeNumMap(eq.levels, EQUIP_IDS);
  for (const id of Object.keys(out.equipment.levels)) out.equipment.levels[id] = Math.max(1, out.equipment.levels[id] || 1);
  out.equipment.shards = sanitizeNumMap(eq.shards, EQUIP_IDS);
  out.achievements = sanitizeBoolMap(raw.achievements, ACH_IDS);
  out.titles.unlocked = sanitizeBoolMap(raw.titles?.unlocked);
  out.extraTitles = sanitizeBoolMap(raw.extraTitles);
  if (typeof raw.titles?.selected === 'string' && (out.titles.unlocked[raw.titles.selected] || out.extraTitles[raw.titles.selected])) out.titles.selected = raw.titles.selected;
  out.expedition.bestDepth = INT(raw.expedition?.bestDepth);
  out.expedition.extracted = INT(raw.expedition?.extracted);
  out.expedition.runs = INT(raw.expedition?.runs);
  out.expedition.bestTier = EXPEDITION_IDS.has(raw.expedition?.bestTier) ? raw.expedition.bestTier : 'novice';
  out.corruption.nightBest = INT(raw.corruption?.nightBest);
  out.corruption.essence = INT(raw.corruption?.essence);
  const rawTree = raw.corruption?.tree && typeof raw.corruption.tree === 'object' ? raw.corruption.tree : {};
  const cleanTree = {};
  // Keep only known nodes whose prerequisites are also present, in tree order.
  for (const node of D.CORRUPTION_TREE) {
    if (!rawTree[node.id]) continue;
    if ((node.requires || []).every((r) => cleanTree[r])) cleanTree[node.id] = true;
  }
  out.corruption.tree = cleanTree;
  out.corruption.converted = INT(raw.corruption?.converted);
  out.corruption.rooms = INT(raw.corruption?.rooms);
  out.corruption.runs = INT(raw.corruption?.runs);
  out.bossRush.bestStreak = INT(raw.bossRush?.bestStreak);
  out.bossRush.tiers = {};
  for (const tier of BOSS_RUSH_IDS) {
    const src = raw.bossRush?.tiers?.[tier];
    if (!src || typeof src !== 'object') continue;
    out.bossRush.tiers[tier] = { cleared: Boolean(src.cleared), bestTime: Math.max(0, num(src.bestTime, 0)), bestStreak: INT(src.bestStreak) };
  }
  out.bossRush.runs = (Array.isArray(raw.bossRush?.runs) ? raw.bossRush.runs : []).filter((r) => r && BOSS_RUSH_IDS.has(r.tierId)).slice(0, 15).map((r) => ({
    tierId: r.tierId, win: Boolean(r.win), time: Math.max(0, num(r.time, 0)), streak: INT(r.streak),
    difficulty: DIFFICULTY_IDS.has(r.difficulty) ? r.difficulty : 'standard', damage: Math.max(0, num(r.damage, 0)), at: Math.max(0, num(r.at, 0))
  }));
  out.difficulty.unlocked = sanitizeBoolMap(raw.difficulty?.unlocked, DIFFICULTY_IDS);
  out.difficulty.cleared = sanitizeBoolMap(raw.difficulty?.cleared, DIFFICULTY_IDS);
  out.secretBosses = sanitizeBoolMap(raw.secretBosses, SECRET_BOSS_IDS);
  out.counters = sanitizeNumMap(raw.counters);
  out.flags = sanitizeBoolMap(raw.flags);
  // Bram's Computer Station unlock is permanent: re-apply every unlock on load.
  if (raw.flags?.secretComputerUsed) fillSecretUnlocks(out);
  // Make sure rule-based cosmetic unlocks already earned are recorded.
  applyRuleCosmetic(saveLike(out), { unlockCosmetic });
  for (const [charId, skinId] of Object.entries(out.cosmetics.selected.character)) if (!out.cosmetics.unlocked[skinId]) delete out.cosmetics.selected.character[charId];
  return out;
}

/** Wrap sanitized expansion in a tiny save-like object for pure rule checks. */
function saveLike(expansion) {
  return { data: { expansion, story: null, stats: {}, prestige: {}, gladiator: {}, selected: { survivor: 'mara' } } };
}

function ensure(save) {
  const d = dataOf(save);
  if (!d) return null;
  if (!d.expansion || typeof d.expansion !== 'object') d.expansion = defaultExpansionSave();
  const e = d.expansion;
  const base = defaultExpansionSave();
  for (const k of Object.keys(base)) if (e[k] === undefined || e[k] === null) e[k] = base[k];
  for (const k of ['materials']) for (const mk of D.MATERIAL_KEYS) e.materials[mk] = INT(e.materials[mk]);
  if (!e.research) e.research = base.research;
  if (!Array.isArray(e.research.done)) e.research.done = [];
  if (!Array.isArray(e.research.queue)) e.research.queue = [];
  if (!e.codex) e.codex = base.codex;
  if (!e.codex.kills) e.codex.kills = {};
  if (!e.codex.mutations) e.codex.mutations = {};
  if (!e.mastery) e.mastery = base.mastery;
  for (const k of ['xp', 'claimed', 'challenges', 'aura']) if (!e.mastery[k]) e.mastery[k] = {};
  if (!e.contracts) e.contracts = base.contracts;
  if (!e.contracts.counters) e.contracts.counters = { daily: {}, weekly: {}, lifetime: {} };
  for (const s of ['daily', 'weekly', 'lifetime']) if (!e.contracts.counters[s]) e.contracts.counters[s] = {};
  if (!e.contracts.claimed) e.contracts.claimed = {};
  if (!e.cosmetics) e.cosmetics = base.cosmetics;
  if (!e.cosmetics.unlocked) e.cosmetics.unlocked = {};
  if (!e.cosmetics.selected) e.cosmetics.selected = { character: {}, turret: 'default', bed: 'default' };
  if (!e.cosmetics.selected.character) e.cosmetics.selected.character = {};
  if (!e.quest) e.quest = base.quest;
  if (!e.quest.flags) e.quest.flags = {};
  if (!e.relationships) e.relationships = base.relationships;
  if (!e.relationships.unlocked) e.relationships.unlocked = {};
  if (!e.relationships.rewarded) e.relationships.rewarded = {};
  if (!e.hiddenRooms) e.hiddenRooms = base.hiddenRooms;
  if (!e.hiddenRooms.variants) e.hiddenRooms.variants = {};
  if (!e.equipment) e.equipment = base.equipment;
  for (const k of ['owned', 'levels', 'shards']) if (!e.equipment[k]) e.equipment[k] = {};
  if (!Array.isArray(e.equipment.equipped)) e.equipment.equipped = [];
  if (!e.titles) e.titles = base.titles;
  if (!e.titles.unlocked) e.titles.unlocked = {};
  if (!e.extraTitles) e.extraTitles = {};
  if (!e.expedition) e.expedition = base.expedition;
  if (!e.corruption) e.corruption = base.corruption;
  if (!e.corruption.tree) e.corruption.tree = {};
  if (!e.bossRush) e.bossRush = base.bossRush;
  if (!e.bossRush.tiers) e.bossRush.tiers = {};
  if (!Array.isArray(e.bossRush.runs)) e.bossRush.runs = [];
  if (!e.difficulty) e.difficulty = base.difficulty;
  if (!e.difficulty.unlocked) e.difficulty.unlocked = {};
  if (!e.difficulty.cleared) e.difficulty.cleared = {};
  if (!e.secretBosses) e.secretBosses = {};
  if (!e.counters) e.counters = {};
  if (!e.flags) e.flags = {};
  if (!e.lore) e.lore = {};
  if (!e.achievements) e.achievements = {};
  return e;
}
export function getExp(save) { return ensure(save); }
function dataOf(save) { return save && save.data ? save.data : save; }
function persist(save) {
  try {
    if (save && typeof save.save === 'function') save.save();
    else if (save && typeof save.markDirty === 'function') save.markDirty();
  } catch { /* storage can fail; the in-memory state stays valid */ }
}
function notify(game, text, type = 'good') {
  if (!text) return;
  try { game?.ui?.toast?.(text, type); } catch { /* UI may not be ready */ }
}
function currentChar(save, game, opts = {}) {
  const d = dataOf(save);
  return opts.character || game?.survivorDef?.id || (game?.story?.isCorruption ? 'wayne' : (d.selected?.survivor || 'mara'));
}

/* ============================== tiny helpers ============================== */
export function chapterDone(save, campaignId, chapter) {
  const st = dataOf(save)?.story;
  return Boolean(st?.campaigns?.[campaignId]?.chapters?.[chapter]?.completed);
}
export function campaignDone(save, campaignId) {
  return Boolean(dataOf(save)?.story?.campaigns?.[campaignId]?.completed);
}
export function completedCampaigns(save) {
  return STORY_ORDER.filter((id) => campaignDone(save, id));
}
export function loreCount(save) { return Object.keys(getExp(save).lore).length; }
export function loreSetDiscovered(save, setId) {
  const e = getExp(save);
  const entries = D.LORE_ENTRIES.filter((x) => x.sets.includes(setId));
  return entries.length > 0 && entries.every((x) => Boolean(e.lore[x.id]));
}
export function loreSetClaimedStatus(save) {
  const e = getExp(save);
  return Object.keys(D.LORE_SETS).map((id) => {
    const entries = D.LORE_ENTRIES.filter((x) => x.sets.includes(id));
    const found = entries.filter((x) => e.lore[x.id]).length;
    return { ...D.LORE_SETS[id], total: entries.length, found, complete: entries.length > 0 && found === entries.length, claimed: Boolean(e.loreSetsClaimed[id]) };
  });
}
export function loreCompletion(save) {
  const total = D.LORE_ENTRIES.length;
  const found = loreCount(save);
  return { found, total, pct: total ? Math.round((found / total) * 100) : 0 };
}
export function relicCount(save) { return Object.keys(getExp(save).loreSetsClaimed).length; }
export function hiddenVariantsFound(save) { return Object.keys(getExp(save).hiddenRooms.variants).length; }
export function secretBossCount(save) { return Object.keys(getExp(save).secretBosses).length; }

/* ============================== mastery ============================== */
export function masteryXpForLevel(level) {
  const l = Math.max(1, Math.min(D.MASTERY_MAX, Math.floor(num(level, 1))));
  const n = l - 1;
  return Math.round(70 * Math.pow(n, 1.45) + 30 * n);
}
export function masteryLevelFromXp(xp) {
  const x = Math.max(0, num(xp, 0));
  let l = 1;
  while (l < D.MASTERY_MAX && x >= masteryXpForLevel(l + 1)) l++;
  return l;
}
export function masteryLevel(save, charId) {
  return masteryLevelFromXp(getExp(save).mastery.xp[charId] || 0);
}
export function masteryXpInfo(save, charId) {
  const xp = Math.max(0, num(getExp(save).mastery.xp[charId], 0));
  const level = masteryLevelFromXp(xp);
  const cur = masteryXpForLevel(level);
  const next = level >= D.MASTERY_MAX ? cur : masteryXpForLevel(level + 1);
  return { level, xp, cur, next, need: Math.max(0, next - xp), pct: level >= D.MASTERY_MAX ? 100 : Math.round(((xp - cur) / Math.max(1, next - cur)) * 100) };
}
export function masteryPerkCount(save, charId) {
  const claimed = new Set(getExp(save).mastery.claimed[charId] || []);
  return D.MASTERY_REWARDS.filter((r) => r.type === 'perk' && claimed.has(r.level)).length;
}
export function roleMaterialFor(charId) {
  const role = SURVIVORS.find((s) => s.id === charId)?.role || 'Fighter';
  if (role === 'Medic') return 'medicalResearch';
  if (role === 'Engineer' || role === 'Builder') return 'engineeringComponents';
  if (role === 'Researcher') return 'experimentalResources';
  if (role === 'Cursed') return 'cursedFragments';
  if (role === 'Scavenger' || role === 'Runner') return 'ancientArtifacts';
  return 'monsterOrgans';
}
export function masteryTitleIds(charId) {
  const s = SURVIVORS.find((x) => x.id === charId);
  if (!s) return [];
  return [`${charId}_initiate`, `${charId}_veteran`, `${charId}_champion`];
}
export function titleDisplayName(id) {
  if (D.TITLES[id]) return D.TITLES[id].name;
  const m = /^([a-z]+)_(initiate|veteran|champion)$/.exec(id || '');
  if (m) {
    const s = SURVIVORS.find((x) => x.id === m[1]);
    if (s) return `${s.name} ${m[2][0].toUpperCase()}${m[2].slice(1)}`;
  }
  return id || '';
}
function unlockTitle(save, id, game) {
  const e = getExp(save);
  if (!id) return null;
  const known = TITLE_IDS.has(id) || /^[a-z]+_(initiate|veteran|champion)$/.test(id);
  if (!known) return null;
  const map = TITLE_IDS.has(id) ? e.titles.unlocked : (e.extraTitles || (e.extraTitles = {}));
  if (!map || map[id]) return null;
  map[id] = true;
  if (!e.titles.selected) e.titles.selected = id;
  const name = titleDisplayName(id);
  notify(game, `Title unlocked: ${name}`, 'good');
  return name;
}
export function selectedTitle(save) {
  const e = getExp(save);
  return e.titles.selected && titleOwned(save, e.titles.selected) ? e.titles.selected : '';
}
export function titleOwned(save, id) {
  const e = getExp(save);
  return Boolean(e.titles.unlocked[id] || e.extraTitles[id]);
}
export function selectTitle(save, id) {
  const e = getExp(save);
  if (!id) { e.titles.selected = ''; persist(save); return true; }
  if (!titleOwned(save, id)) return false;
  e.titles.selected = id; persist(save); return true;
}
export function ownedTitles(save) {
  const e = getExp(save);
  return Object.keys(D.TITLES).filter((id) => e.titles.unlocked[id]).map((id) => ({ id, ...D.TITLES[id], unlocked: true }))
    .concat(Object.keys(e.extraTitles).filter((id) => e.extraTitles[id]).map((id) => ({ id, name: titleDisplayName(id), desc: 'Character mastery title.', unlocked: true })));
}
export function lockedTitles(save) {
  const e = getExp(save);
  return Object.values(D.TITLES).filter((t) => !e.titles.unlocked[t.id]).map((t) => ({ ...t, unlocked: false }));
}

function applyMasteryReward(save, charId, level, game, messages) {
  const e = getExp(save);
  const reward = D.MASTERY_REWARDS.find((r) => r.level === level);
  if (!reward) return;
  const claimed = e.mastery.claimed[charId] || (e.mastery.claimed[charId] = []);
  if (claimed.includes(level)) return;
  claimed.push(level);
  const s = SURVIVORS.find((x) => x.id === charId);
  const name = s?.name || charId;
  if (reward.type === 'title') {
    const id = `${charId}_${String(reward.name).toLowerCase()}`;
    unlockTitle(save, id, game);
    messages.push(`${name} title: ${titleDisplayName(id)}`);
  } else if (reward.type === 'materials') {
    const mat = roleMaterialFor(charId);
    grantMaterials(save, { [mat]: reward.amount }, game, messages, { quiet: true });
  } else if (reward.type === 'cosmetic') {
    const id = `char:${charId}:mastery`;
    if (unlockCosmetic(save, id, game)) messages.push(`Cosmetic unlocked: ${D.COSMETIC_BY_ID[id]?.name || id}`);
  } else if (reward.type === 'effect') {
    e.mastery.aura[charId] = true;
    messages.push(`${name}: Mastery Aura unlocked`);
  } else if (reward.type === 'perk') {
    messages.push(`${name}: ${reward.name} (+5% perk)`);
  }
}
export function addMastery(save, charId, amount, game = null, opts = {}) {
  if (!charId || !ALL_CHARS.includes(charId)) return { leveled: false, level: 1, messages: [] };
  const e = getExp(save);
  const gain = Math.max(0, num(amount, 0)) * (opts.noBoost ? 1 : (1 + (combinedMods(save).masteryXp || 0)));
  const before = masteryLevelFromXp(e.mastery.xp[charId] || 0);
  e.mastery.xp[charId] = Math.max(0, num(e.mastery.xp[charId], 0) + gain);
  const after = masteryLevelFromXp(e.mastery.xp[charId]);
  const messages = [];
  if (after > before) {
    for (const r of D.MASTERY_REWARDS) if (r.level > before && r.level <= after) applyMasteryReward(save, charId, r.level, game, messages);
    for (const m of messages) notify(game, m, 'good');
    const s = SURVIVORS.find((x) => x.id === charId);
    if (game?.ui?.caption) game.ui.caption(`${s?.name || charId} mastery ${after}`);
  }
  return { leveled: after > before, level: after, messages };
}
/* Mastery rewards are also applied for saved XP that had not been claimed yet. */
export function syncMasteryRewards(save, game = null) {
  const e = getExp(save);
  const messages = [];
  for (const charId of ALL_CHARS) {
    const lvl = masteryLevel(save, charId);
    const claimed = new Set(e.mastery.claimed[charId] || []);
    for (const r of D.MASTERY_REWARDS) if (r.level <= lvl && !claimed.has(r.level)) applyMasteryReward(save, charId, r.level, game, messages);
  }
  return messages;
}

/* Character challenges */
export function challengeProgress(save, charId, ch) {
  const e = getExp(save);
  const key = `char:${charId}:${ch.stat}`;
  return Math.min(ch.goal, INT(e.counters[key]));
}
export function challengeDone(save, charId, challengeId) {
  return Boolean(getExp(save).mastery.challenges[charId]?.[challengeId]);
}
export function charChallenges(save, charId) {
  return D.challengesFor(charId).map((ch) => ({ ...ch, progress: challengeProgress(save, charId, ch), done: challengeDone(save, charId, ch.id) }));
}
export function charChallengesComplete(save, charId) {
  const list = D.challengesFor(charId);
  return list.length > 0 && list.every((ch) => challengeDone(save, charId, ch.id));
}
export function checkChallenges(save, charId, game = null) {
  const e = getExp(save);
  const done = e.mastery.challenges[charId] || (e.mastery.challenges[charId] = {});
  const messages = [];
  for (const ch of D.challengesFor(charId)) {
    if (done[ch.id]) continue;
    if (challengeProgress(save, charId, ch) < ch.goal) continue;
    done[ch.id] = true;
    const res = addMastery(save, charId, 150, game, { noBoost: true });
    grantMaterials(save, { [roleMaterialFor(charId)]: 2, experimentalResources: 1 }, game, messages, { quiet: true });
    bumpCounter(e, 'challenge', 1);
    messages.push(`${SURVIVORS.find((s) => s.id === charId)?.name || charId} challenge complete: ${ch.desc}`);
    if (charChallengesComplete(save, charId)) {
      const titleId = `${charId}_champion`;
      if (unlockTitle(save, titleId, game)) messages.push(`Title unlocked: ${titleDisplayName(titleId)}`);
      messages.push(`All ${SURVIVORS.find((s) => s.id === charId)?.name || charId} challenges complete`);
    }
    for (const m of messages) notify(game, m, 'good');
  }
  return messages;
}

/* ============================== progression checks ============================== */
function researchTierCache(save, e = null) {
  const exp = e || getExp(save);
  const done = new Set(exp.research.done);
  let tier = 0;
  for (let t = 1; t <= 5; t++) {
    const has = D.RESEARCH_TREE.some((n) => n.tier === t && done.has(n.id));
    if (!has) break;
    tier = t;
  }
  return tier;
}
export function researchTier(save) { return researchTierCache(save); }
export function researchDone(save) { return getExp(save).research.done.length; }
export function maxMasteryLevel(save) {
  return ALL_CHARS.reduce((m, id) => Math.max(m, masteryLevel(save, id)), 0);
}
export function maxGladiatorWave(save) {
  const g = dataOf(save)?.gladiator || {};
  return Math.max(INT(g.standardBest), INT(g.endlessBest), INT(g.highestWave));
}
export function bestEndlessWave(save) {
  const e = getExp(save);
  return Math.max(INT(dataOf(save)?.stats?.bestEndless), INT(e.counters.bestEndless) || 0);
}

export function conditionMet(save, cond, depth = 0) {
  if (!cond || depth > 8) return false;
  const d = dataOf(save);
  const e = ensure(save);
  if (!e) return false;
  if (cond.always) return true;
  if (cond.all) return cond.all.every((c) => conditionMet(save, c, depth + 1));
  if (cond.any) return cond.any.some((c) => conditionMet(save, c, depth + 1));
  if (cond.not) return !conditionMet(save, cond.not, depth + 1);
  if (cond.storyCampaign) return campaignDone(save, cond.storyCampaign);
  if (cond.storyChapter) return chapterDone(save, cond.storyChapter.campaign, cond.storyChapter.chapter);
  if (cond.allSurvivorCampaigns) return STORY_SURVIVORS.every((id) => campaignDone(save, id));
  if (cond.allCampaigns) return STORY_ORDER.every((id) => campaignDone(save, id));
  if (cond.mastery) {
    const c = cond.mastery;
    if (c.char) return masteryLevel(save, c.char) >= (c.min || 1);
    return maxMasteryLevel(save) >= (c.min || 1);
  }
  if (cond.masteryMax != null) return maxMasteryLevel(save) >= cond.masteryMax;
  if (cond.allMastery != null) return ALL_CHARS.every((id) => masteryLevel(save, id) >= cond.allMastery);
  if (cond.gladiatorWave != null) return maxGladiatorWave(save) >= cond.gladiatorWave;
  if (cond.researchTier != null) return researchTierCache(save, e) >= cond.researchTier;
  if (cond.researchDone != null) return e.research.done.length >= cond.researchDone;
  if (cond.bossRushTier) return Boolean(e.bossRush.tiers?.[cond.bossRushTier]?.cleared);
  if (cond.corruptionNight != null) return INT(e.corruption.nightBest) >= cond.corruptionNight;
  if (cond.curseWin) return Boolean(e.difficulty.cleared?.[cond.curseWin]);
  if (cond.secretBosses != null) return secretBossCount(save) >= cond.secretBosses;
  if (cond.charChallenges) return charChallengesComplete(save, cond.charChallenges);
  if (cond.allLore) return loreCount(save) >= D.LORE_ENTRIES.length;
  if (cond.allLoreSets) return Object.keys(D.LORE_SETS).every((id) => loreSetDiscovered(save, id));
  if (cond.loreSet) return loreSetDiscovered(save, cond.loreSet);
  if (cond.loreTotal != null) return loreCount(save) >= cond.loreTotal;
  if (cond.counter) {
    const key = typeof cond.counter === 'string' ? cond.counter : cond.counter.id;
    const need = cond.min ?? (typeof cond.counter === 'object' ? cond.counter.min : 1) ?? 1;
    return INT(e.counters[key]) >= need;
  }
  if (cond.stat) return num(d.stats?.[cond.stat], 0) >= (cond.min ?? 1);
  if (cond.prestige != null) return INT(d.prestige?.level) >= cond.prestige;
  if (cond.codexKills != null) return Object.values(e.codex.kills || {}).reduce((a, b) => a + INT(b), 0) >= cond.codexKills;
  if (cond.codexEntry) {
    const src = e.codex.kills?.[cond.codexEntry.id] || 0;
    return src >= cond.codexEntry.min;
  }
  if (cond.questDone) return INT(e.quest.step) >= D.QUEST_STEPS.length;
  if (cond.hiddenVariants != null) return hiddenVariantsFound(save) >= cond.hiddenVariants;
  if (cond.expeditionDepth != null) return INT(e.expedition.bestDepth) >= cond.expeditionDepth;
  if (cond.themeOwned) {
    const count = D.COSMETIC_LIST.filter((c) => c.kind === 'character' && c.character !== 'all' && c.theme === cond.themeOwned.theme && e.cosmetics.unlocked[c.id]).length;
    return count >= cond.themeOwned.min;
  }
  if (cond.equipCount != null) return Object.keys(e.equipment.owned || {}).filter((id) => e.equipment.owned[id]).length >= cond.equipCount;
  if (cond.title) return titleOwned(save, cond.title);
  if (cond.flag) return Boolean(e.flags[cond.flag]);
  return false;
}

/** Unlock every cosmetic whose rule is now met. Returns unlocked cosmetic objects. */
export function checkCosmeticUnlocks(save, game = null, opts = {}) {
  const e = getExp(save);
  const out = [];
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const skin of D.COSMETIC_LIST) {
      if (e.cosmetics.unlocked[skin.id] || skin.id === 'char:default') continue;
      if (!conditionMet(save, skin.rule)) continue;
      e.cosmetics.unlocked[skin.id] = true;
      out.push(skin);
      changed = true;
    }
    if (!changed) break;
  }
  if (!opts.silent && out.length) for (const skin of out) notify(game, `Cosmetic unlocked: ${skin.name}`, 'good');
  return out;
}
/** Backwards-compatible helper used by the sanitizer. */
function applyRuleCosmetic(save, hooks) {
  const e = save?.data?.expansion;
  if (!e) return;
  try {
    for (const skin of D.COSMETIC_LIST) {
      if (e.cosmetics.unlocked[skin.id] || skin.id === 'char:default') continue;
      if (conditionMet(save, skin.rule)) hooks.unlockCosmetic(save, skin.id, null);
    }
  } catch { /* sanitising must never throw */ }
}
export function checkTitles(save) {
  const e = getExp(save);
  const out = [];
  for (const t of Object.values(D.TITLES)) {
    if (e.titles.unlocked[t.id]) continue;
    if (!conditionMet(save, t.cond)) continue;
    e.titles.unlocked[t.id] = true;
    if (!e.titles.selected) e.titles.selected = t.id;
    out.push(t);
  }
  return out;
}
export function checkExpansionAchievements(save) {
  const e = getExp(save);
  const out = [];
  for (const a of D.EXPANSION_ACHIEVEMENTS) {
    if (e.achievements[a.id]) continue;
    if (!conditionMet(save, a.cond)) continue;
    e.achievements[a.id] = Date.now();
    out.push(a);
  }
  return out;
}
export function checkProgression(save, game = null, opts = {}) {
  const messages = [];
  const skins = checkCosmeticUnlocks(save, opts.silent ? null : game);
  for (const s of skins) messages.push(`Cosmetic unlocked: ${s.name}`);
  const titles = checkTitles(save);
  for (const t of titles) { messages.push(`Title unlocked: ${t.name}`); if (!opts.silent) notify(game, `Title unlocked: ${t.name}`, 'good'); }
  const achs = checkExpansionAchievements(save);
  for (const a of achs) {
    messages.push(`Achievement: ${a.name}`);
    if (!opts.silent) notify(game, `Achievement: ${a.name}`, 'good');
    if (a.title && unlockTitle(save, a.title, game)) messages.push(`Title unlocked: ${titleDisplayName(a.title)}`);
  }
  const rel = checkRelationships(save, game, { silent: opts.silent });
  messages.push(...rel);
  return messages;
}

/* ============================== lore archive ============================== */
function unlockCosmetic(save, id, game) {
  if (!SKIN_IDS.has(id)) return null;
  const e = getExp(save);
  if (e.cosmetics.unlocked[id]) return null;
  e.cosmetics.unlocked[id] = true;
  return D.COSMETIC_BY_ID[id]?.name || id;
}
export function isCosmeticUnlocked(save, id) {
  if (id === 'char:default') return true;
  return Boolean(getExp(save).cosmetics.unlocked[id]);
}
export function grantMaterials(save, bundle, game = null, messages = [], opts = {}) {
  const e = getExp(save);
  if (!bundle || typeof bundle !== 'object') return messages;
  const extra = opts.noBoost ? 0 : (combinedMods(save).materialGain || 0);
  const mult = 1 + Math.min(3, extra);
  const parts = [];
  for (const [key, amount] of Object.entries(bundle)) {
    if (!D.MATERIALS[key]) continue;
    const n = Math.max(0, Math.round(num(amount, 0) * mult));
    if (!n) continue;
    e.materials[key] = INT(e.materials[key]) + n;
    parts.push(`+${n} ${D.MATERIALS[key].name}`);
    if (['bossCores', 'cursedFragments', 'ancientArtifacts', 'experimentalResources'].includes(key)) bumpContract(save, 'rareMaterials', n, game);
  }
  if (parts.length) {
    const text = parts.join(', ');
    messages.push(text);
    if (!opts.quiet) notify(game, `Materials: ${text}`, 'good');
  }
  return messages;
}
const STORY_LORE_EVENTS = new Set(['storyWave', 'storyChapter', 'storyCampaign', 'guardianUse']);

/** The Lore Archive stays hidden until the player finds lore in Story Mode. */
export function loreUnlockedByStory(save) {
  const e = getExp(save);
  if (!e) return false;
  if (e.flags?.loreStoryFound) return true;
  return D.LORE_ENTRIES.some((x) => e.lore[x.id] && STORY_LORE_EVENTS.has(x.unlock?.event));
}

export function unlockLore(save, id, game = null, opts = {}) {
  const e = getExp(save);
  const entry = D.LORE_BY_ID[id];
  if (!entry || e.lore[id]) return false;
  e.lore[id] = Date.now();
  if (STORY_LORE_EVENTS.has(entry.unlock?.event)) e.flags.loreStoryFound = true;
  const messages = [];
  messages.push(`Lore discovered: ${entry.name}`);
  if (!opts.quiet) {
    notify(game, `Lore discovered: ${entry.name} (${entry.category})`, 'good');
    game?.ui?.caption?.(`Lore: ${entry.name}`);
    // Show the collectible page once the player is back in the menu or archive.
    game?.ui?.queueLoreCollectible?.(entry.id);
  }
  // Set completion rewards.
  for (const setId of entry.sets) {
    if (e.loreSetsClaimed[setId]) continue;
    if (!loreSetDiscovered(save, setId)) continue;
    e.loreSetsClaimed[setId] = true;
    const set = D.LORE_SETS[setId];
    messages.push(`Lore set complete: ${set.name}`);
    if (!opts.quiet) notify(game, `Lore set complete: ${set.name} — ${set.unlock}`, 'good');
    applyReward(save, { ...(set.reward || {}), materials: set.reward?.materials }, game, messages, { quiet: true });
  }
  addMastery(save, currentChar(save, game), 25, game, { noBoost: true });
  bumpCounter(e, 'loreEntries', 1);
  if (!opts.skipEvent) {
    const ch = currentChar(save, game);
    bumpCharCounter(e, ch, 'lore', 1);
  }
  persist(save);
  return true;
}
/** Secret reward: unlock every lore entry and claim every lore set reward. */
export function unlockAllLore(save, game = null) {
  const e = getExp(save);
  if (!e) return { entries: 0, sets: [], total: 0, messages: [] };
  let entries = 0;
  for (const entry of D.LORE_ENTRIES) {
    if (e.lore[entry.id]) continue;
    if (unlockLore(save, entry.id, game, { quiet: true })) entries++;
  }
  const sets = [];
  for (const [setId, set] of Object.entries(D.LORE_SETS)) {
    if (e.loreSetsClaimed[setId]) continue;
    if (!loreSetDiscovered(save, setId)) continue;
    e.loreSetsClaimed[setId] = true;
    sets.push(set.name);
    applyReward(save, { ...(set.reward || {}) }, game, [], { quiet: true });
  }
  const messages = checkProgression(save, null, { silent: true });
  persist(save);
  return { entries, sets, total: D.LORE_ENTRIES.length, messages };
}

/**
 * Fill every Endgame & Collection unlock directly on a raw expansion object.
 * Pure: writes only to `e`. Used by Bram's Computer Station reward and by
 * sanitizeExpansion on every load so the unlock stays permanent.
 */
function fillSecretUnlocks(e) {
  e.flags.secretComputerUsed = true;
  e.flags.loreStoryFound = true;
  for (const entry of D.LORE_ENTRIES) if (!e.lore[entry.id]) e.lore[entry.id] = 1;
  for (const setId of SET_IDS) e.loreSetsClaimed[setId] = true;
  const done = new Set(e.research.done || []);
  for (const node of D.RESEARCH_TREE) done.add(node.id);
  e.research.done = [...done];
  e.research.queue = [];
  e.research.active = null;
  for (const entry of CODEX_CATALOG) {
    const thresholds = entry.thresholds || D.CODEX_THRESHOLDS;
    const max = thresholds[thresholds.length - 1] || 1;
    e.codex.kills[entry.id] = Math.max(INT(e.codex.kills[entry.id]), max);
    thresholds.forEach((_, i) => { e.flags[`codex:${entry.id}:${i + 1}`] = true; });
  }
  for (const mut of D.MUTATIONS) e.codex.mutations[mut.id] = Math.max(1, INT(e.codex.mutations[mut.id]));
  for (const k of D.MATERIAL_KEYS) e.materials[k] = Math.max(INT(e.materials[k]), 9999);
  for (const charId of ALL_CHARS) {
    e.mastery.xp[charId] = Math.max(num(e.mastery.xp[charId], 0), masteryXpForLevel(D.MASTERY_MAX));
    e.mastery.claimed[charId] = D.MASTERY_REWARDS.map((r) => r.level);
    e.mastery.aura[charId] = true;
    e.mastery.challenges[charId] = Object.fromEntries(D.challengesFor(charId).map((c) => [c.id, true]));
  }
  for (const skin of D.COSMETIC_LIST) e.cosmetics.unlocked[skin.id] = true;
  for (const item of D.EQUIPMENT) {
    e.equipment.owned[item.id] = true;
    e.equipment.levels[item.id] = D.EQUIPMENT_UPGRADE_MAX;
    e.equipment.shards[item.id] = Math.max(INT(e.equipment.shards[item.id]), 99);
  }
  for (const id of TITLE_IDS) e.titles.unlocked[id] = true;
  for (const charId of ALL_CHARS) for (const id of masteryTitleIds(charId)) e.extraTitles[id] = true;
  for (const ach of D.EXPANSION_ACHIEVEMENTS) {
    e.achievements[ach.id] = true;
    if (ach.title) e.titles.unlocked[ach.title] = true;
  }
  if (!e.titles.selected) e.titles.selected = Object.keys(D.TITLES)[0] || '';
  for (const rel of D.RELATIONSHIPS) {
    e.relationships.unlocked[rel.id] = Object.fromEntries(rel.entries.map((en) => [en.id, true]));
    e.relationships.rewarded[rel.id] = true;
  }
  for (const v of D.HIDDEN_ROOM_VARIANTS) e.hiddenRooms.variants[v.id] = true;
  e.hiddenRooms.count = Math.max(INT(e.hiddenRooms.count), D.HIDDEN_ROOM_VARIANTS.length);
  e.quest.step = D.QUEST_STEPS.length;
  e.quest.done = D.QUEST_STEPS.map((s) => s.id);
  for (const step of D.QUEST_STEPS) {
    e.flags[`quest:${step.id}`] = true;
    if (step.lore && !e.lore[step.lore]) e.lore[step.lore] = 1;
  }
  e.flags.questComplete = true;
  if (!e.quest.flags) e.quest.flags = {};
  e.quest.flags.medicalBay = true;
  for (const id of SECRET_BOSS_IDS) e.secretBosses[id] = true;
  let bestStreak = INT(e.bossRush.bestStreak);
  for (const tier of D.BOSS_RUSH_TIERS) {
    const prev = e.bossRush.tiers[tier.id] || {};
    const streak = Math.max(8, INT(prev.bestStreak), Number.isFinite(tier.bosses) ? tier.bosses : 0);
    e.bossRush.tiers[tier.id] = { cleared: true, bestTime: prev.bestTime > 0 ? prev.bestTime : 60, bestStreak: streak };
    bestStreak = Math.max(bestStreak, streak);
  }
  e.bossRush.bestStreak = bestStreak;
  e.expedition.bestTier = D.EXPEDITION_TIERS[D.EXPEDITION_TIERS.length - 1].id;
  e.expedition.bestDepth = Math.max(INT(e.expedition.bestDepth), 10);
  e.expedition.extracted = Math.max(INT(e.expedition.extracted), 1);
  for (const id of DIFFICULTY_IDS) { e.difficulty.unlocked[id] = true; e.difficulty.cleared[id] = true; }
  for (const node of D.CORRUPTION_TREE) e.corruption.tree[node.id] = true;
  e.corruption.nightBest = Math.max(INT(e.corruption.nightBest), 10);
  e.corruption.essence = Math.max(INT(e.corruption.essence), 9999);
  // Fill every contract counter so all current and long-term contracts are complete.
  if (!e.contracts.counters) e.contracts.counters = { daily: {}, weekly: {}, lifetime: {} };
  const stats = ['kill', 'wave', 'scrap', 'turretUpgrade', 'bossKill', 'hiddenRoom', 'challenge', 'ability', 'chapter', 'endlessHigh', 'gladiatorWin', 'researchDone', 'rareMaterials'];
  for (const scope of ['daily', 'weekly', 'lifetime']) {
    if (!e.contracts.counters[scope]) e.contracts.counters[scope] = {};
    for (const stat of stats) e.contracts.counters[scope][stat] = 9999;
  }
  e.contracts.counters.lifetime.kill = 10000;
  e.contracts.counters.lifetime.bossKills = Math.max(100, INT(e.contracts.counters.lifetime.bossKills));
  if (!e.counters) e.counters = {};
  e.counters.bossKills = Math.max(100, INT(e.counters.bossKills));
  e.counters.contractsClaimed = Math.max(9999, INT(e.counters.contractsClaimed));
  e.counters.mutationsSeen = Math.max(D.MUTATIONS.length, INT(e.counters.mutationsSeen));
  e.counters.hiddenRooms = Math.max(D.HIDDEN_ROOM_VARIANTS.length, INT(e.counters.hiddenRooms));
  return e;
}

/** Bram's Computer Station reward: permanently unlock everything in Endgame & Collection. */
export function unlockEndgameAndCollections(save, game = null) {
  const e = getExp(save);
  if (!e) return { entries: 0, sets: [], total: 0, firstTime: false, claimed: 0, messages: [] };
  const wasSecret = Boolean(e.flags.secretComputerUsed);
  const lore = unlockAllLore(save, game);
  fillSecretUnlocks(e);
  // Claim every current daily, weekly and long-term contract that is now complete.
  let claimed = 0;
  try {
    ensureContracts(save);
    for (let pass = 0; pass < 2; pass++) {
      const view = contractsView(save);
      for (const ct of [...view.daily, ...view.weekly, ...view.longTerm]) {
        if (ct.claimed) continue;
        if (claimContract(save, ct.key, null).ok) claimed++;
      }
    }
  } catch { /* Contract claims must not block the unlock. */ }
  const messages = checkProgression(save, null, { silent: true });
  persist(save);
  return {
    entries: lore.entries, sets: lore.sets, total: lore.total, firstTime: !wasSecret, claimed, messages,
    research: e.research.done.length, codex: Object.keys(e.codex.kills).length,
    cosmetics: Object.keys(e.cosmetics.unlocked).length, equipment: Object.keys(e.equipment.owned).length,
    titles: Object.keys(e.titles.unlocked).length + Object.keys(e.extraTitles).length,
    achievements: Object.keys(e.achievements).length
  };
}
export function matchUnlock(unlock, type, p = {}) {
  if (!unlock || unlock.event !== type) return false;
  if (unlock.campaign != null && unlock.campaign !== p.campaign) return false;
  if (unlock.chapter != null && INT(unlock.chapter) !== INT(p.chapter)) return false;
  if (unlock.minChapter != null && INT(p.chapter) < INT(unlock.minChapter)) return false;
  if (unlock.wave != null && INT(unlock.wave) !== INT(p.wave)) return false;
  if (unlock.minWave != null && INT(p.wave) < INT(unlock.minWave)) return false;
  if (unlock.mode != null && unlock.mode !== p.mode) return false;
  if (unlock.minDepth != null && INT(p.depth) < INT(unlock.minDepth)) return false;
  if (unlock.minNight != null && INT(p.night) < INT(unlock.minNight)) return false;
  if (unlock.variant != null) {
    const list = Array.isArray(unlock.variant) ? unlock.variant : [unlock.variant];
    if (!list.includes(p.variant)) return false;
  }
  if (unlock.id != null && unlock.id !== p.id) return false;
  if (unlock.group != null && unlock.group !== p.group) return false;
  if (unlock.min != null && num(p.amount ?? p.count ?? 1, 1) < num(unlock.min, 1)) return false;
  if (unlock.action != null && unlock.action !== p.action) return false;
  if (unlock.difficulty != null && unlock.difficulty !== p.difficulty) return false;
  if (unlock.win && !p.win) return false;
  if (unlock.questBoss != null && Boolean(p.questBoss) !== Boolean(unlock.questBoss)) return false;
  if (unlock.tier != null) {
    if (type === 'codexTier') { if (INT(p.tier) < INT(unlock.tier)) return false; }
    else if (unlock.tier !== p.tier) return false;
  }
  if (unlock.minTier != null && INT(p.tier) < INT(unlock.minTier)) return false;
  if (unlock.survivor != null && unlock.survivor !== p.survivor) return false;
  return true;
}
export function checkLoreForEvents(save, events, game = null) {
  const e = getExp(save);
  const out = [];
  for (const entry of D.LORE_ENTRIES) {
    if (e.lore[entry.id]) continue;
    if (!events.some(({ type, payload }) => matchUnlock(entry.unlock, type, payload || {}))) continue;
    if (unlockLore(save, entry.id, game)) out.push(entry);
  }
  return out;
}

/* ============================== research lab ============================== */
export function labMods(save) {
  const out = { turretDmg: 0, turretRate: 0, turretRange: 0, bedIncome: 0, masteryXp: 0, materialGain: 0, zombieDamage: 0, playerResist: 0, waveHeal: 0, nodeDamage: 0, nodeHp: 0, convertCooldown: 0, doorHp: 0, secretScanner: false, eliteVariants: false, legendaryResearch: false };
  const e = getExp(save);
  if (!e) return out;
  for (const id of e.research.done) {
    const node = D.RESEARCH_BY_ID[id];
    if (!node) continue;
    for (const [k, v] of Object.entries(node.effect || {})) {
      if (typeof v === 'number') out[k] = (out[k] || 0) + v;
      else if (v) out[k] = true;
    }
  }
  return out;
}
export function researchQueueState(save, now = Date.now()) {
  const e = getExp(save);
  const active = e.research.active;
  let remaining = 0;
  if (active) remaining = Math.max(0, Math.ceil((active.endsAt - now) / 1000));
  return { active: active ? { ...active, remaining, total: D.RESEARCH_BY_ID[active.id]?.seconds || 1, pct: active ? Math.max(0, Math.min(100, Math.round(100 * (1 - remaining / Math.max(1, D.RESEARCH_BY_ID[active.id]?.seconds || 1))))) : 0 } : null, queue: [...e.research.queue], done: [...e.research.done] };
}
export function canStartResearch(save, id, now = Date.now()) {
  const e = getExp(save);
  const node = D.RESEARCH_BY_ID[id];
  if (!node) return { ok: false, reason: 'Unknown project.' };
  if (e.research.done.includes(id)) return { ok: false, reason: 'Already complete.' };
  if (e.research.active?.id === id || e.research.queue.includes(id)) return { ok: false, reason: 'Already queued.' };
  if (e.research.queue.length >= 3) return { ok: false, reason: 'Queue is full (3 projects).' };
  if (node.choice) {
    const clash = D.RESEARCH_TREE.find((n) => n.choice === node.choice && n.id !== id && (e.research.done.includes(n.id) || e.research.active?.id === n.id || e.research.queue.includes(n.id)));
    if (clash) return { ok: false, reason: `Locked by choice: ${clash.name}.` };
  }
  for (const req of node.requires || []) {
    if (!e.research.done.includes(req)) return { ok: false, reason: `Needs ${D.RESEARCH_BY_ID[req]?.name || req}.` };
  }
  for (const [mat, need] of Object.entries(node.cost || {})) {
    if (INT(e.materials[mat]) < need) return { ok: false, reason: `Needs ${need} ${D.MATERIALS[mat]?.name || mat}.` };
  }
  return { ok: true, reason: '' };
}
export function startResearch(save, id, now = Date.now()) {
  const e = getExp(save);
  const check = canStartResearch(save, id, now);
  if (!check.ok) return check;
  const node = D.RESEARCH_BY_ID[id];
  for (const [mat, need] of Object.entries(node.cost || {})) e.materials[mat] = INT(e.materials[mat]) - need;
  const mods = combinedMods(save);
  const speed = 1 + Math.min(0.8, mods.researchSpeed || 0) + (e.equipment?.owned?.tinkerers_brace && e.equipment.equipped.includes('tinkerers_brace') ? 0 : 0);
  const secs = Math.max(1, Math.round(node.seconds / speed));
  if (!e.research.active) e.research.active = { id, endsAt: now + secs * 1000 };
  else e.research.queue.push(id);
  persist(save);
  return { ok: true, started: !e.research.queue.includes(id), queued: e.research.queue.includes(id) };
}
export function tickResearch(save, now = Date.now(), game = null) {
  const e = getExp(save);
  const completed = [];
  let guard = 0;
  while (e.research.active && now >= num(e.research.active.endsAt, 0) && guard++ < 8) {
    const id = e.research.active.id;
    e.research.active = null;
    if (RESEARCH_IDS.has(id) && !e.research.done.includes(id)) {
      e.research.done.push(id);
      completed.push(id);
      const node = D.RESEARCH_BY_ID[id];
      const msgs = [];
      grantMaterials(save, { experimentalResources: 1, [roleMaterialFor(currentChar(save, game))]: 2 }, game, msgs, { quiet: true });
      addMastery(save, currentChar(save, game), 45, game, { noBoost: true });
      notify(game, `Research complete: ${node.name}. ${node.desc}`, 'good');
      game?.ui?.caption?.(`Research complete: ${node.name}`);
      persist(save);
      if (game) expansionEvent(save, 'researchDone', { id, tier: node.tier }, game, { character: currentChar(save, game), skipTick: true });
    }
    if (!e.research.active && e.research.queue.length) {
      const next = e.research.queue.shift();
      const node = D.RESEARCH_BY_ID[next];
      if (node) {
        const speed = 1 + Math.min(0.8, combinedMods(save).researchSpeed || 0);
        e.research.active = { id: next, endsAt: now + Math.max(1, Math.round(node.seconds / speed)) * 1000 };
      }
    }
  }
  return completed;
}

/* ============================== contracts ============================== */
function contractSeed(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function pickContracts(pool, seed, count) {
  const picked = [];
  const used = new Set();
  for (let i = 0; i < count && i < pool.length; i++) {
    let idx = (seed + i * 7919 + ((seed >> (i * 3 + 1)) & 255)) % pool.length;
    let guard = 0;
    while (used.has(idx) && guard++ < pool.length) idx = (idx + 1) % pool.length;
    used.add(idx);
    picked.push(pool[idx]);
  }
  return picked;
}
export function dayKey(now = Date.now()) { const d = new Date(now); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`; }
export function weekKey(now = Date.now()) {
  const d = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate()));
  const dayNum = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const year = d.getUTCFullYear(); const start = Date.UTC(year, 0, 1);
  const week = Math.ceil((((d.getTime() - start) / 86400000) + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}
function buildContracts(pool, keyPrefix, periodKey) {
  const seed = contractSeed(keyPrefix + periodKey);
  return pickContracts(pool, seed, keyPrefix === 'd' ? 4 : 3).map((t, i) => {
    const variant = (seed + i) % (t.goal?.length || 1);
    const goal = t.goal?.[variant] ?? 1;
    return {
      key: `${keyPrefix}:${periodKey}:${t.id}`, id: t.id, scope: keyPrefix === 'd' ? 'daily' : 'weekly', name: t.name, stat: t.stat, goal,
      desc: String(t.desc || '').replace('{goal}', String(goal)), reward: CLONE(t.reward || {})
    };
  });
}
export function ensureContracts(save, now = Date.now()) {
  const e = getExp(save);
  const c = e.contracts;
  const dk = dayKey(now), wk = weekKey(now);
  let changed = false;
  if (c.dailyKey !== dk || !Array.isArray(c.daily) || !c.daily.length) {
    c.dailyKey = dk; c.daily = buildContracts(D.DAILY_CONTRACT_POOL, 'd', dk); c.counters.daily = {}; changed = true;
  }
  if (c.weeklyKey !== wk || !Array.isArray(c.weekly) || !c.weekly.length) {
    c.weeklyKey = wk; c.weekly = buildContracts(D.WEEKLY_CONTRACT_POOL, 'w', wk); c.counters.weekly = {}; changed = true;
  }
  if (changed) persist(save);
  return c;
}
const MAX_COUNTER_STATS = new Set(['endlessHigh']);
function bumpCounter(e, stat, amount = 1) {
  e.counters[stat] = INT(e.counters[stat]) + amount;
}
function bumpCharCounter(e, charId, stat, amount = 1) {
  const key = `char:${charId}:${stat}`;
  e.counters[key] = INT(e.counters[key]) + amount;
}
function bumpLifetime(e, stat, amount = 1) {
  const c = e.contracts.counters;
  c.lifetime[stat] = INT(c.lifetime[stat]) + amount;
}
export function bumpContract(save, stat, amount = 1, game = null) {
  const e = getExp(save);
  const c = ensureContracts(save);
  const val = num(amount, 0);
  if (!stat || !val) return;
  if (MAX_COUNTER_STATS.has(stat)) {
    c.counters.weekly[stat] = Math.max(INT(c.counters.weekly[stat]), val);
    c.counters.lifetime[stat] = Math.max(INT(c.counters.lifetime[stat]), val);
  } else {
    c.counters.weekly[stat] = INT(c.counters.weekly[stat]) + val;
    c.counters.lifetime[stat] = INT(c.counters.lifetime[stat]) + val;
  }
  c.counters.daily[stat] = INT(c.counters.daily[stat]) + val;
}
export function dailyProgress(save, contract, now = Date.now()) {
  ensureContracts(save, now);
  const e = getExp(save);
  const src = e.contracts.counters.daily[contract.stat] || 0;
  return Math.min(contract.goal, MAX_COUNTER_STATS.has(contract.stat) ? Math.max(src, 0) : src);
}
export function weeklyProgress(save, contract, now = Date.now()) {
  ensureContracts(save, now);
  const e = getExp(save);
  const src = e.contracts.counters.weekly[contract.stat] || 0;
  return Math.min(contract.goal, MAX_COUNTER_STATS.has(contract.stat) ? Math.max(src, 0) : src);
}
function longTermDefs() {
  const rep = (save) => completedCampaigns(save).length;
  const diffCount = (save) => D.CURSED_TIERS.filter((t) => getExp(save).difficulty.cleared[t.id]).length;
  return [
    { id: 'lt_kills', name: 'Ten Thousand Dead', desc: 'Defeat 10,000 enemies across all modes.', progress: (s) => INT(getExp(s).contracts.counters.lifetime.kill), goal: 10000, reward: { xp: 2500, research: 6000, materials: { bossCores: 4, experimentalResources: 4 }, title: 'monster_hunter' } },
    { id: 'lt_bosses', name: 'Hundred Crowns', desc: 'Defeat 100 bosses or mini-bosses.', progress: (s) => INT(getExp(s).contracts.counters.lifetime.bossKills), goal: 100, reward: { xp: 3000, research: 8000, materials: { bossCores: 8, experimentalResources: 5 }, equipment: 'cursebreaker_edge' } },
    { id: 'lt_campaigns', name: 'Every Story Told', desc: 'Complete every character campaign, including Wayne\'s ten nights.', progress: rep, goal: STORY_ORDER.length, reward: { xp: 4000, research: 10000, materials: { ancientArtifacts: 5, experimentalResources: 6 }, title: 'waynes_ally', cosmetic: 'char:wayne:gothic' } },
    { id: 'lt_prestige', name: 'Eternal Return', desc: 'Reach Prestige 10.', progress: (s) => INT(dataOf(s)?.prestige?.level), goal: 10, reward: { xp: 5000, research: 15000, materials: { experimentalResources: 8 }, title: 'hall_legend' } },
    { id: 'lt_mastery', name: 'All Tracks Open', desc: 'Unlock all 14 character mastery tracks (reach level 5 with every character).', progress: (s) => ALL_CHARS.filter((id) => masteryLevel(s, id) >= 5).length, goal: ALL_CHARS.length, reward: { xp: 3000, research: 8000, materials: { experimentalResources: 6 }, title: 'survivor' } },
    { id: 'lt_secret_rooms', name: 'Every Hidden Door', desc: 'Discover every secret room variant.', progress: (s) => hiddenVariantsFound(s), goal: D.HIDDEN_ROOM_VARIANTS.length, reward: { xp: 2500, research: 7000, materials: { ancientArtifacts: 8 }, title: 'secret_hunter' } },
    { id: 'lt_lore', name: 'The Whole Archive', desc: 'Complete the entire Lore Archive.', progress: (s) => loreCount(s), goal: D.LORE_ENTRIES.length, reward: { xp: 4000, research: 12000, materials: { experimentalResources: 8 }, title: 'lore_keeper', cosmetic: 'char:kestrel:exclusive_lab' } },
    { id: 'lt_secret_bosses', name: 'All Secrets Slain', desc: 'Defeat all four secret bosses.', progress: (s) => secretBossCount(s), goal: 4, reward: { xp: 3500, research: 9000, materials: { bossCores: 6, cursedFragments: 10 }, equipment: 'abyssal_core' } },
    { id: 'lt_difficulty', name: 'Every Tier Conquered', desc: 'Clear all seven difficulty tiers: Normal, Hard, Nightmare, Hell, Cursed, Abyssal and Legendary.', progress: diffCount, goal: D.CURSED_TIERS.length, reward: { xp: 5000, research: 16000, materials: { experimentalResources: 10, ancientArtifacts: 6 }, title: 'cursed_sovereign' } }
  ];
}
export function contractsView(save, now = Date.now()) {
  const e = getExp(save);
  const c = ensureContracts(save, now);
  const daily = c.daily.map((ct) => ({ ...ct, progress: dailyProgress(save, ct, now), claimed: Boolean(c.claimed[ct.key]) }));
  const weekly = c.weekly.map((ct) => ({ ...ct, progress: weeklyProgress(save, ct, now), claimed: Boolean(c.claimed[ct.key]) }));
  const longTerm = longTermDefs().map((ct) => ({ ...ct, key: `lt:${ct.id}`, scope: 'long', progress: Math.min(ct.goal, Math.max(0, ct.progress(save))), claimed: Boolean(c.claimed[`lt:${ct.id}`]) }));
  return { daily, weekly, longTerm, day: c.dailyKey, week: c.weeklyKey };
}
export function claimContract(save, key, game = null, now = Date.now()) {
  const view = contractsView(save, now);
  const all = [...view.daily, ...view.weekly, ...view.longTerm];
  const ct = all.find((x) => x.key === key);
  if (!ct || ct.claimed || ct.progress < ct.goal) return { ok: false, reason: !ct ? 'Unknown contract.' : ct.claimed ? 'Already claimed.' : 'Contract not complete yet.' };
  const e = getExp(save);
  e.contracts.claimed[key] = true;
  bumpCounter(e, 'contractsClaimed', 1);
  addMastery(save, currentChar(save, game), 60, game, { noBoost: true });
  const messages = [];
  applyReward(save, ct.reward, game, messages);
  checkProgression(save, game);
  persist(save);
  return { ok: true, messages };
}

/* ============================== rewards & equipment ============================== */
export function applyReward(save, reward, game = null, messages = [], opts = {}) {
  if (!reward) return messages;
  const e = getExp(save);
  const d = dataOf(save);
  if (reward.xp) {
    const gain = Math.round(reward.xp * (1 + (combinedMods(save).xpGain || 0)));
    if (typeof save.addXp === 'function') save.addXp(gain); else d.profile.xp = INT(d.profile.xp) + gain;
    messages.push(`+${gain} XP`);
  }
  if (reward.research) {
    const gain = Math.round(reward.research * (1 + (combinedMods(save).researchGain || 0)));
    if (typeof save.addResearch === 'function') save.addResearch(gain); else d.currency.research = INT(d.currency.research) + gain;
    messages.push(`+${gain} research`);
  }
  if (reward.materials) grantMaterials(save, reward.materials, game, messages, { quiet: true });
  if (reward.mastery) {
    const res = addMastery(save, currentChar(save, game), reward.mastery, game, { noBoost: true });
    messages.push(`+${reward.mastery} ${SURVIVORS.find((s) => s.id === currentChar(save, game))?.name || ''} mastery`);
  }
  if (reward.title) { const t = unlockTitle(save, reward.title, game); if (t) messages.push(`Title: ${t}`); }
  if (reward.cosmetic) { const c = unlockCosmetic(save, reward.cosmetic, game); if (c) { messages.push(`Cosmetic: ${c}`); notify(game, `Cosmetic unlocked: ${c}`, 'good'); } }
  if (reward.equipment) {
    const items = Array.isArray(reward.equipment) ? reward.equipment : [reward.equipment];
    for (const id of items) { const m = grantEquipment(save, id, game); if (m) messages.push(m); }
  }
  if (reward.cosmetics) {
    for (const id of reward.cosmetics) { const c = unlockCosmetic(save, id, game); if (c) { messages.push(`Cosmetic: ${c}`); notify(game, `Cosmetic unlocked: ${c}`, 'good'); } }
  }
  if (!opts.silent) save.markDirty?.();
  return messages;
}
export function equipmentMods(save) {
  const out = {
    bossDamage: 0, secretRadar: false, masteryXp: 0, doorHp: 0, revive: 0, regen: 0, waveHeal: 0,
    turretDmg: 0, turretRate: 0, resourceGain: 0, startCash: 0, doorShield: 0, researchGain: 0,
    materialGain: 0, convertCooldown: 0, nodeDamage: 0, allyDamage: 0, playerResist: 0, xpGain: 0,
    guardianCharges: 0, zombieDamage: 0, researchSpeed: 0, collectionMult: 1, equipCount: 0, opensEngineRoom: false
  };
  const e = getExp(save);
  if (!e) return out;
  for (const id of e.equipment.equipped) {
    const item = D.EQUIPMENT_BY_ID[id];
    if (!item || !e.equipment.owned[id]) continue;
    const lvl = Math.max(1, INT(e.equipment.levels[id]) || 1);
    const scale = 1 + (lvl - 1) * 0.25;
    for (const [k, v] of Object.entries(item.effect || {})) {
      if (typeof v === 'number') out[k] = (out[k] || 0) + v * scale;
      else if (v) out[k] = true;
    }
  }
  out.equipCount = Object.keys(e.equipment.owned).filter((id) => e.equipment.owned[id]).length;
  for (const b of D.EQUIPMENT_COLLECTION_BONUS) if (out.equipCount >= b.count) out.collectionMult = b.mult;
  if (out.opensEngineRoom) { /* unlocks sealed engine discovery via hidden room eligibility */ }
  return out;
}
export function combinedMods(save, opts = {}) {
  const empty = {
    startCash: 0, resourceGain: 0, turretDmg: 0, turretRate: 0, turretRange: 0, bedIncome: 0, playerResist: 0,
    zombieDamage: 0, bossDamage: 0, materialGain: 0, researchGain: 0, masteryXp: 0, xpGain: 0, waveHeal: 0,
    regen: 0, revive: 0, doorHp: 0, doorShield: 0, convertCooldown: 0, nodeDamage: 0, guardianCharges: 0,
    nodeHp: 0, allyDamage: 0, allyHp: 0, allyStrike: 0, researchSpeed: 0,
    collectionMult: 1, secretScanner: false, eliteVariants: false, legendaryResearch: false,
    secretRadar: false, essenceGain: 0, raiderDelta: 0, waveGain: 0, convertTier: 0
  };
  if (!getExp(save)) return empty;
  const lab = labMods(save);
  const eq = equipmentMods(save);
  const out = { ...empty };
  const addNum = (key, v) => { if (typeof v === 'number' && Number.isFinite(v)) out[key] = (out[key] || 0) + v; };
  for (const key of ['turretDmg', 'turretRate', 'turretRange', 'bedIncome', 'masteryXp', 'materialGain', 'zombieDamage', 'playerResist', 'waveHeal', 'nodeDamage', 'nodeHp', 'convertCooldown', 'doorHp']) addNum(key, lab[key] || 0);
  out.secretScanner = Boolean(lab.secretScanner);
  out.eliteVariants = Boolean(lab.eliteVariants);
  out.legendaryResearch = Boolean(lab.legendaryResearch);
  for (const [k, v] of Object.entries(eq)) {
    if (k === 'collectionMult' || k === 'equipCount') continue;
    if (typeof v === 'number') addNum(k, v);
    else if (v === true) out[k] = true;
  }
  out.allyStrike = (eq.allyDamage || 0);
  out.collectionMult = eq.collectionMult || 1;
  if (opts.corruption) {
    const cor = corruptionMods(save);
    for (const [k, v] of Object.entries(cor)) addNum(k, v);
  }
  return out;
}
export function modsForGame(game) {
  const base = game?.expMods || combinedMods(game?.save, { corruption: Boolean(game?.story?.isCorruption) });
  const run = game?.expRunMods || {};
  const out = { ...base };
  for (const [k, v] of Object.entries(run)) {
    if (typeof v === 'number') out[k] = (out[k] || 0) + v;
    else if (v) out[k] = true;
  }
  return out;
}
export function grantEquipment(save, id, game = null) {
  const e = getExp(save);
  const item = D.EQUIPMENT_BY_ID[id];
  if (!item) return '';
  if (e.equipment.owned[id]) {
    e.equipment.shards[id] = INT(e.equipment.shards[id]) + 1;
    notify(game, `Duplicate ${item.name} converted to 1 upgrade shard.`, 'good');
    return `${item.name} shard +1`;
  }
  e.equipment.owned[id] = true;
  e.equipment.levels[id] = Math.max(1, INT(e.equipment.levels[id]) || 1);
  if (e.equipment.equipped.length < 2) e.equipment.equipped.push(id);
  notify(game, `Legendary equipment found: ${item.name}! ${item.desc}`, 'good');
  return `Equipment: ${item.name}`;
}
export function equipmentDrop(save, source = 'boss', game = null, opts = {}) {
  const e = getExp(save);
  const pool = D.EQUIPMENT.filter((it) => {
    if (opts.cursed && it.category !== 'cursed' && it.category !== 'character') return false;
    if (source === 'research' && it.category !== 'engineering' && it.category !== 'medical') return false;
    return true;
  });
  const weights = pool.map((it) => (it.rarity === 'legendary' ? 1 : 2));
  let total = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  let pick = pool[pool.length - 1];
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) { pick = pool[i]; break; } }
  return grantEquipment(save, pick.id, game);
}
export function upgradeEquipment(save, id) {
  const e = getExp(save);
  const item = D.EQUIPMENT_BY_ID[id];
  if (!item || !e.equipment.owned[id]) return { ok: false, reason: 'Item not owned.' };
  const lvl = Math.max(1, INT(e.equipment.levels[id]) || 1);
  const costBig = Big.from(2500).mul(Big.from(lvl));
  const needShards = lvl;
  const cur = toBig(dataOf(save).currency?.research);
  if (cur.cmp(costBig) < 0) return { ok: false, reason: `Needs ${formatBig(costBig)} research.` };
  if (INT(e.equipment.shards[id]) < needShards) return { ok: false, reason: `Needs ${needShards} ${item.name} shard${needShards > 1 ? 's' : ''}.` };
  dataOf(save).currency.research = cur.sub(costBig).toStorage();
  e.equipment.shards[id] -= needShards;
  e.equipment.levels[id] = lvl + 1;
  persist(save);
  return { ok: true, level: lvl + 1 };
}
export function toggleEquip(save, id) {
  const e = getExp(save);
  if (!e.equipment.owned[id] || !EQUIP_IDS.has(id)) return false;
  const i = e.equipment.equipped.indexOf(id);
  if (i >= 0) e.equipment.equipped.splice(i, 1);
  else if (e.equipment.equipped.length < 2) e.equipment.equipped.push(id);
  else return false;
  persist(save);
  return true;
}

/* ============================== Monster Codex ============================== */
export function zombieResearchTier(kills) {
  let tier = 0;
  for (const n of D.CODEX_THRESHOLDS) if (kills >= n) tier++;
  return tier;
}
export function bossResearchTier(kills) {
  let tier = 0;
  for (const n of D.CODEX_BOSS_THRESHOLDS) if (kills >= n) tier++;
  return tier;
}
export function codexCatalog() {
  const out = [];
  const weak = { z_rotter: 'Fire and head strikes', z_orderly: 'Fire and blades', z_guard: 'Armor-piercing hits', z_crawler: 'Melee sweeps', z_heavy: 'Bleed and turrets', z_feral: 'Traps and chokepoints', z_burned: 'Water and blast damage', z_toxic: 'Long range', z_ancient: 'Holy light', z_cursed: 'Cursed nodes and explosions' };
  for (const z of ZOMBIE_TYPES) out.push({ id: z.id, name: z.name, kind: 'zombie', group: 'zombie', desc: z.desc, origin: 'Former Blackwood resident', hp: z.stats.hp, damage: z.stats.damage, weakness: weak[z.id] || 'Fire', abilities: 'Shambling bite', drops: 'Zombie Samples', thresholds: D.CODEX_THRESHOLDS });
  for (const m of MONSTERS) out.push({ id: m.id, name: m.name, kind: 'monster', group: 'monster', desc: m.desc, origin: 'Original Haunted Halls creature', hp: m.stats.hp, damage: m.stats.damage, weakness: m.id === 'phantom' ? 'Light and area attacks' : m.id === 'brute' ? 'Bleed and kiting' : m.id === 'screamer' ? 'Silence it first' : 'Direct combat and turrets', abilities: (m.abilities || []).join(', ') || 'Basic attack', drops: 'Monster Organs, Boss Cores', thresholds: D.CODEX_THRESHOLDS, boss: m.id === 'nightmare' });
  for (const z of ZOMBIE_BOSSES) out.push({ id: z.id, name: z.name, kind: 'boss', group: 'zombie', desc: z.desc, origin: 'Zombie Horde boss', hp: z.stats.hp, damage: z.stats.damage, weakness: z.id === 'z_abomination' ? 'Kill adds and burn it' : 'Bleed, marks and traps', abilities: z.desc, drops: 'Boss Cores, Cursed Fragments', thresholds: D.CODEX_BOSS_THRESHOLDS, boss: true });
  for (let ch = 1; ch <= STORY_CHAPTERS; ch++) {
    const pair = storyBossPair(ch);
    for (const [key, def] of [['mini', pair.mini], ['boss', pair.boss]]) {
      out.push({ id: def.id, name: def.name, kind: 'boss', group: 'monster', desc: def.desc, origin: `Story chapter ${ch} ${key === 'boss' ? 'boss' : 'mini-monster'}`, hp: def.stats.hp, damage: def.stats.damage, weakness: 'Direct combat, marks and turrets', abilities: (def.abilities || []).join(', ') || def.role, drops: 'Boss Cores, Cursed Fragments', thresholds: D.CODEX_BOSS_THRESHOLDS, boss: true, chapter: ch, storyKind: key });
    }
  }
  for (const b of Object.values(D.SECRET_BOSSES)) out.push({ id: b.id, name: b.name, kind: 'secret', group: 'monster', desc: b.desc, origin: 'Hidden room or Curse Origins quest', hp: Math.round((MONSTERS.find((m) => m.id === b.base)?.stats.hp || 200) * b.hpMult), damage: Math.round((MONSTERS.find((m) => m.id === b.base)?.stats.damage || 15) * b.damageMult), weakness: 'Burst damage and kiting', abilities: 'Secret boss abilities', drops: 'Boss Cores, Ancient Artifacts, rare equipment', thresholds: D.CODEX_BOSS_THRESHOLDS, boss: true });
  return out;
}
export const CODEX_CATALOG = codexCatalog();
export const CODEX_BY_ID = Object.fromEntries(CODEX_CATALOG.map((c) => [c.id, c]));
export function codexState(save, entry) {
  const e = getExp(save);
  const kills = INT(e.codex.kills?.[entry.id]);
  const thresholds = entry.thresholds || D.CODEX_THRESHOLDS;
  let tier = 0; for (const n of thresholds) if (kills >= n) tier++;
  const next = thresholds[tier] ?? null;
  const prev = tier > 0 ? thresholds[tier - 1] : 0;
  return { kills, tier, tierName: D.CODEX_TIER_NAMES[Math.min(tier, 4)], next, pct: next ? Math.round(Math.min(1, Math.max(0, (kills - prev) / Math.max(1, next - prev))) * 100) : 100, rewards: codexRewardsFor(save, entry) };
}
export function codexRewardsFor(save, entry) {
  const e = getExp(save);
  const bounds = entry.thresholds || D.CODEX_THRESHOLDS;
  return bounds.map((n, i) => ({
    threshold: n, tier: i + 1,
    label: entry.boss ? `Boss Mastery ${i + 1}` : D.CODEX_TIER_NAMES[i + 1] || `Research ${i + 1}`,
    desc: entry.boss ? ['Core sample + trophy progress', 'Extra boss core + equipment chance', 'Rare equipment drop', 'Exclusive trophy and title'][i] : ['Basic research and samples', 'Reveals mutations', 'Advanced weakness info', 'Unique mastery reward'][i],
    earned: Boolean(e.flags[`codex:${entry.id}:${i + 1}`])
  }));
}
export function recordCodexKill(save, def, opts = {}, game = null) {
  const e = getExp(save);
  if (!def?.id) return { tiers: [], messages: [] };
  const entry = CODEX_BY_ID[def.id];
  const boss = Boolean(opts.boss || entry?.boss || def.isBoss);
  const id = def.id;
  const before = codexState(save, entry || { id, thresholds: boss ? D.CODEX_BOSS_THRESHOLDS : D.CODEX_THRESHOLDS }).tier;
  e.codex.kills[id] = INT(e.codex.kills[id]) + 1;
  const thresholds = entry?.thresholds || (boss ? D.CODEX_BOSS_THRESHOLDS : D.CODEX_THRESHOLDS);
  let tier = 0; for (const n of thresholds) if (e.codex.kills[id] >= n) tier++;
  const messages = [];
  const tiers = [];
  for (let t = before + 1; t <= tier; t++) {
    e.flags[`codex:${id}:${t}`] = true;
    tiers.push({ id, tier: t, boss, group: entry?.group || (def.zombieKind ? 'zombie' : 'monster') });
    if (boss) {
      grantMaterials(save, { bossCores: t >= 3 ? 2 : 1, experimentalResources: t >= 3 ? 1 : 0 }, game, messages, { quiet: true });
      if (t === 2) { const m = equipmentDrop(save, 'boss', game); if (m) messages.push(m); }
      if (t === 4) { const m = equipmentDrop(save, 'boss', game); if (m) messages.push(m); bumpCounter(e, 'bossMasteryRewards', 1); }
    } else {
      grantMaterials(save, { zombieSamples: t >= 3 ? 6 : 3, monsterOrgans: entry?.group === 'zombie' ? 0 : 3, experimentalResources: t >= 3 ? 1 : 0 }, game, messages, { quiet: true });
      if (t === 4) { const m = equipmentDrop(save, 'research', game); if (m) messages.push(m); }
    }
    notify(game, `${entry?.name || def.name}: Codex ${boss ? `boss mastery ${t}` : `research tier ${t}`} unlocked!`, 'good');
  }
  // Mutations encountered.
  for (const mut of opts.mutations || []) {
    if (!MUTATION_IDS.has(mut)) continue;
    if (!e.codex.mutations[mut]) { e.codex.mutations[mut] = 0; bumpCounter(e, 'mutationsSeen', 1); }
    e.codex.mutations[mut] += 1;
  }
  return { tiers, messages, kills: e.codex.kills[id], tier };
}
export function mutationComboKeys(mutations = []) {
  const list = [...new Set(mutations)].filter((m) => MUTATION_IDS.has(m)).sort();
  const out = [];
  if (list.length >= 2) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) out.push(`${list[i]}+${list[j]}`);
  return out;
}

/* Monster mutation behaviour helpers (visual and runtime). */
export function applyMonsterMutations(monster, types, game = null) {
  const muts = [...new Set((types || []).filter((m) => MUTATION_IDS.has(m)))];
  if (!muts.length || !monster) return monster;
  monster.mutations = muts;
  let hp = 1, speed = 1, dmg = 1, door = 1, turretResist = 0;
  for (const id of muts) {
    const m = D.MUTATION_BY_ID[id];
    hp *= m.hp || 1; speed *= m.speed || 1; dmg *= m.damage || 1; door *= m.door || 1; turretResist += m.turretResist || 0;
  }
  monster.maxHp = Math.round(monster.maxHp * hp);
  monster.hp = monster.maxHp;
  monster.speedBase *= speed;
  monster.damageMult = (monster.damageMult || 1) * dmg;
  monster.doorScale = (monster.doorScale || 1) * door;
  monster.mutantTurretResist = Math.min(0.6, turretResist);
  monster.isMutant = true;
  monster._mutRegenFx = 0;
  monster._mutTeleT = 2.5 + Math.random() * 2;
  monster._mutVenomT = 2.2 + Math.random() * 1.5;
  monster._mutBerserk = false;
  // Visual: tint materials toward the mutation colours and scale slightly.
  let tint = null;
  try {
    tint = new THREE.Color(D.MUTATION_BY_ID[muts[0]].color);
    for (const id of muts.slice(1)) tint.lerp(new THREE.Color(D.MUTATION_BY_ID[id].color), 0.5);
  } catch { /* three is always available in the browser */ }
  if (tint) {
    monster.mesh.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of mats) {
        if (!mat || !mat.color || mat.userData?.baseMutColor) continue;
        mat.userData = mat.userData || {};
        mat.userData.baseMutColor = mat.color.getHexString();
        mat.color.lerp(tint, 0.32);
        if (mat.emissive) mat.emissive.lerp(tint, 0.18);
      }
    });
  }
  try { monster.mesh.scale.multiplyScalar(1 + 0.06 * muts.length); } catch { /* ignore */ }
  if (game?.effects) game.effects.spawnBurst?.(monster.x, 1.0, monster.z, D.MUTATION_BY_ID[muts[0]].color, 12, 2.2);
  return monster;
}
export function mutantNames(mutations = []) {
  return mutations.map((m) => D.MUTATION_BY_ID[m]?.name || m).join(' ');
}
export function mutationChance(game, isBoss = false) {
  if (!game) return 0;
  const mods = modsForGame(game);
  const diff = game.difficulty?.id || 'standard';
  const tierBoost = { standard: 0, hard: 0.05, nightmare: 0.1, hell: 0.16, cursed: 0.22, abyssal: 0.3, legendary: 0.38 }[diff] || 0;
  const wave = INT(game.night) || 1;
  let chance = 0.08 + Math.min(0.2, wave * 0.012) + tierBoost;
  if (mods.eliteVariants) chance += 0.15;
  if (game.mode === 'monster' || game.gladiator) chance = 0;
  if (isBoss) chance += 0.2 + Math.max(0, tierBoost);
  if (game.expedition?.hazard === 'cursed') chance += 0.25;
  return Math.min(0.9, chance);
}
export function rollMutations(game, isBoss = false) {
  if (!game || !game.mode || game.mode === 'monster' || game.gladiator) return [];
  const diff = game.difficulty?.id || 'standard';
  const strong = ['cursed', 'abyssal', 'legendary'].includes(diff) || ['nightmare', 'cursed', 'endless'].includes(game.bossRush?.tierId);
  const chance = mutationChance(game, isBoss);
  if (Math.random() >= chance) return [];
  const pool = [...D.MUTATIONS];
  const count = isBoss ? 2 : (strong && Math.random() < 0.35 ? 2 : 1);
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < 12) {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick && !out.includes(pick.id)) out.push(pick.id);
  }
  return out;
}
export function updateMonsterMutations(monster, dt, game) {
  if (!monster?.alive || !monster.mutations?.length) return;
  const muts = monster.mutations;
  if (muts.includes('regenerative') && monster.hp < monster.maxHp) {
    monster.hp = Math.min(monster.maxHp, monster.hp + monster.maxHp * 0.025 * dt);
    monster._mutRegenFx = (monster._mutRegenFx || 0) - dt;
    if (monster._mutRegenFx <= 0) { monster._mutRegenFx = 1.1; game.effects?.spawnBurst?.(monster.x, 1.1, monster.z, '#7dff8a', 3, 1.3); }
  }
  if (muts.includes('teleporting')) {
    monster._mutTeleT = (monster._mutTeleT ?? 3) - dt;
    if (monster._mutTeleT <= 0) {
      monster._mutTeleT = 4.2 + Math.random() * 1.4;
      const target = monster.target?.alive ? monster.target : (monster.game?.player?.alive ? monster.game.player : null);
      if (target) {
        const ang = Math.random() * Math.PI * 2;
        const dest = game.world?.nearestOpen?.(target.x + Math.sin(ang) * 4.5, target.z + Math.cos(ang) * 4.5);
        if (dest && !game.world?.solidAt?.(dest.x, dest.z)) {
          game.effects?.spawnBurst?.(monster.x, 1.0, monster.z, '#c8a0ff', 10, 2);
          monster.x = dest.x; monster.z = dest.z;
          monster.mesh?.position?.set(dest.x, 0, dest.z);
          monster.path = null; monster.repathTimer = 0;
          game.effects?.spawnBurst?.(dest.x, 1.0, dest.z, '#c8a0ff', 12, 2.2);
          game.audio?.play?.('ability', { volume: 0.35 });
        }
      }
    }
  }
  if (muts.includes('berserker') && !monster._mutBerserk && monster.hp <= monster.maxHp * 0.5) {
    monster._mutBerserk = true;
    monster.speedBase *= 1.25;
    monster.attackCdMult *= 0.5;
    game.effects?.spawnBurst?.(monster.x, 1.2, monster.z, '#ff4a4a', 14, 2.4);
    game.audio?.play?.('roar', { volume: 0.3 });
  }
  if (muts.includes('venomous')) {
    monster._mutVenomT = (monster._mutVenomT ?? 2) - dt;
    if (monster._mutVenomT <= 0) {
      monster._mutVenomT = 2.8 + Math.random();
      const p = game.player;
      if (p?.alive && Math.hypot(p.x - monster.x, p.z - monster.z) < 3.6) {
        game.effects?.spawnBurst?.(p.x, 1.0, p.z, '#b7ff42', 10, 2);
        p.takeDamage(6 + (game.night || 1) * 1.1, 'monster');
        if (game.ui?.caption) game.ui.caption('Venomous burst');
      }
    }
  }
  if (muts.includes('explosiveTicker')) { /* handled on death */ }
}
export function onMutantDeath(monster, game) {
  if (!monster || !monster.mutations?.includes('explosive') || monster._exploded) return;
  monster._exploded = true;
  const x = monster.x, z = monster.z;
  const radius = 4.2;
  game.effects?.spawnBurst?.(x, 1.1, z, '#ff8a3d', 26, 3.8);
  game.effects?.spawnBurst?.(x, 0.6, z, '#ffd27a', 18, 2.8);
  game.audio?.play?.('roar', { volume: 0.45 });
  game.shake?.(0.3);
  const p = game.player;
  if (p?.alive && Math.hypot(p.x - x, p.z - z) < radius) p.takeDamage(16 + (game.night || 1) * 2.2, 'monster');
  for (const s of game.structures || []) {
    if (!s || s.dead || !s.slot) continue;
    if (Math.hypot(s.slot.x - x, s.slot.z - z) < radius) s.damage?.(14 + (game.night || 1) * 2, 'monster');
  }
  if (game.ui?.caption) game.ui.caption('Explosive death');
}

/* ============================== cosmetics ============================== */
export function characterSkins(save, charId) {
  const e = getExp(save);
  const selId = e.cosmetics.selected.character[charId] || 'char:default';
  // Every character can always choose the Default appearance.
  const base = { ...D.COSMETIC_BY_ID['char:default'], character: charId, unlocked: true, selected: selId === 'char:default' };
  return [base, ...D.COSMETIC_LIST.filter((c) => c.kind === 'character' && c.character === charId).map((c) => ({ ...c, unlocked: isCosmeticUnlocked(save, c.id), selected: selId === c.id }))];
}
export function allCosmetics() {
  return D.COSMETIC_LIST.map((c) => ({ ...c }));
}
export function cosmeticsByKind(kind) {
  return D.COSMETIC_LIST.filter((c) => c.kind === kind && c.character === 'all' && c.id !== 'char:default');
}
export function selectedCharacterCosmetic(save, charId) {
  const e = getExp(save);
  const id = e.cosmetics.selected.character[charId];
  const cos = D.COSMETIC_BY_ID[id];
  if (cos && cos.kind === 'character' && isCosmeticUnlocked(save, id) && cos.character === charId) return cos;
  return D.COSMETIC_BY_ID['char:default'];
}
export function selectedStructureCosmetic(save, kind) {
  const e = getExp(save);
  const id = kind === 'bed' ? e.cosmetics.selected.bed : e.cosmetics.selected.turret;
  const cos = D.COSMETIC_BY_ID[id];
  if (cos && cos.kind === kind && cos.character === 'all' && isCosmeticUnlocked(save, id)) return cos;
  return null;
}
export function selectCosmetic(save, kind, owner, cosmeticId) {
  const e = getExp(save);
  const cos = D.COSMETIC_BY_ID[cosmeticId];
  if (!cos || cos.kind !== kind) return false;
  if (kind === 'character') {
    const id = cosmeticId === 'char:default' ? 'char:default' : cosmeticId;
    if (id !== 'char:default' && cos.character !== owner) return false;
    if (id !== 'char:default' && !isCosmeticUnlocked(save, id)) return false;
    if (id === 'char:default') delete e.cosmetics.selected.character[owner];
    else e.cosmetics.selected.character[owner] = id;
  } else {
    if (cos.character !== 'all') return false;
    if (!isCosmeticUnlocked(save, cosmeticId)) return false;
    if (kind === 'turret') e.cosmetics.selected.turret = cosmeticId;
    else if (kind === 'bed') e.cosmetics.selected.bed = cosmeticId;
    else return false;
  }
  persist(save);
  return true;
}
export function characterBuildDef(save, def) {
  const cos = selectedCharacterCosmetic(save, def.id);
  if (!cos || cos.theme === 'default') return def;
  return { ...def, ...(cos.colors || {}), baseDef: def };
}
function cosmeticShellColor(cos, original) {
  if (!cos || !cos.colors) return original;
  return cos.colors[original] || original;
}
/** Apply a theme to the actual character mesh: tint materials, then dress the figure. */
export function applyCharacterCosmetic(mesh, charId, cos, opts = {}) {
  if (!mesh) return;
  // Remove old cosmetic-only parts first (attire groups, rings, auras).
  removeAttire(mesh);
  // Every survivor's basic belt, scarf and pack show on the default look only;
  // themed outfits bring their own gear and must not have base kit poking through.
  const baseGear = mesh.getObjectByName ? mesh.getObjectByName('bodyDetail') : null;
  if (baseGear) baseGear.visible = true;
  if (!cos || cos.theme === 'default' || cos.id === 'char:default') return;
  if (baseGear) baseGear.visible = false;
  const overlay = cos.overlay || cos.theme;
  const c = cos.colors || {};
  const glow = c.accent || D.THEME_INFO[cos.theme]?.glow || '#ffd76a';
  // Tint the base figure gently toward the theme, keeping the base colours cached.
  mesh.traverse((o) => {
    if (!o.isMesh || o.userData?.cosmeticPart) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!mat || !mat.color) continue;
      if (!mat.userData) mat.userData = {};
      if (!mat.userData.expBaseColor) mat.userData.expBaseColor = mat.color.getHex();
      mat.color.setHex(mat.userData.expBaseColor);
      if (overlay === 'gothic' || overlay === 'demonic') mat.color.multiplyScalar(overlay === 'demonic' ? 0.74 : 0.82);
      else if (overlay === 'tactical') mat.color.lerp(new THREE.Color(c.metal || '#3b4a3a'), 0.22);
      else if (overlay === 'heavenly') mat.color.lerp(new THREE.Color(c.trim || '#fff1b8'), 0.26);
      else if (overlay === 'mastery' || overlay === 'prestige') mat.color.lerp(new THREE.Color(c.metal || '#d8b25a'), 0.22);
      if (mat.emissive) {
        if (!mat.userData.expBaseEmissive) mat.userData.expBaseEmissive = mat.emissive.getHex();
        mat.emissive.setHex(mat.userData.expBaseEmissive);
        if (overlay === 'demonic') mat.emissive.lerp(new THREE.Color(glow), 0.25);
        if (overlay === 'heavenly') mat.emissive.lerp(new THREE.Color(glow), 0.18);
      }
    }
  });
  // Real garments: coat, plate, pouches, cape, halo... built from cached cloth textures.
  const root = applyAttire(mesh, charId, cos, opts);
  // Soft theme light ring on the floor under the figure.
  const ringMat = new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 20), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  ring.renderOrder = 2;
  ring.castShadow = false;
  ring.userData.cosmeticPart = true;
  mesh.add(ring);
  if (opts.aura) {
    const aura = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 5, 18), new THREE.MeshBasicMaterial({ color: glow }));
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 1.15;
    aura.castShadow = false;
    aura.userData.cosmeticPart = true;
    mesh.add(aura);
  }
  return root;
}

/** Apply a turret or bed cosmetic to a built structure; never changes stats. */
export function applyStructureCosmetic(struct, cos) {
  if (!struct?.group) return;
  // Remove old skin parts wherever they were attached (group, rotating head).
  removeAttire(struct.group);
  if (!cos || cos.theme === 'default' || !cos.overlay) return;
  const c = cos.colors || {};
  const overlay = cos.overlay;
  const tint = new THREE.Color(c.metal || D.THEME_INFO[overlay]?.metal || '#1b1b22');
  const glow = c.glow || D.THEME_INFO[overlay]?.glow || '#c8382f';
  struct.group.traverse((o) => {
    if (!o.isMesh || o.userData?.cosmeticPart) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!mat || !mat.color) continue;
      if (!mat.userData) mat.userData = {};
      if (mat.userData.expBaseColor == null) mat.userData.expBaseColor = mat.color.getHex();
      mat.color.setHex(mat.userData.expBaseColor);
      if (overlay === 'gothic' || overlay === 'demonic') mat.color.lerp(tint, 0.55).multiplyScalar(overlay === 'demonic' ? 0.78 : 0.85);
      else if (overlay === 'tactical') mat.color.lerp(tint, 0.45);
      else if (overlay === 'heavenly') mat.color.lerp(tint, 0.55);
      else if (overlay === 'prestige') mat.color.lerp(tint, 0.42);
      if (mat.emissive) {
        if (mat.userData.expBaseEmissive == null) mat.userData.expBaseEmissive = mat.emissive.getHex();
        mat.emissive.setHex(mat.userData.expBaseEmissive);
        if (overlay === 'demonic' || overlay === 'heavenly' || overlay === 'gothic') mat.emissive.lerp(new THREE.Color(glow), 0.28);
      }
    }
  });
  // Real skin pieces: plinth and head armor for turrets, blankets and drapes for beds.
  return applyStructureAttire(struct, cos);
}

/* ============================== hidden rooms ============================== */
export function hiddenRoomEligible(save, variant, survivorId, isExpedition = false, mods = null) {
  if (!variant) return false;
  if (variant.mode === 'expedition' && !isExpedition) return false;
  if (variant.mode === 'any' && isExpedition) return true;
  const req = variant.req || {};
  const e = getExp(save);
  const m = mods || combinedMods(save);
  const s = SURVIVORS.find((x) => x.id === survivorId);
  const keys = Object.keys(req);
  if (!keys.length) return true;
  if ((m.secretScanner || m.secretRadar) && variant.id !== 'expedition_lab') return true;
  if (req.roles && s && req.roles.includes(s.role)) return true;
  if (req.equipment && e.equipment.equipped.includes(req.equipment) && e.equipment.owned[req.equipment]) return true;
  if (req.research && e.research.done.includes(req.research)) return true;
  if (req.mastery != null && masteryLevel(save, survivorId) >= req.mastery) return true;
  if (req.researchTier != null && researchTierCache(save, e) >= req.researchTier) return true;
  return false;
}
export function eligibleHiddenRooms(save, survivorId, isExpedition = false, mods = null) {
  return D.HIDDEN_ROOM_VARIANTS.filter((v) => hiddenRoomEligible(save, v, survivorId, isExpedition, mods));
}
export function hiddenRoomReqText(variant) {
  return variant?.reqText || 'Open to any character.';
}

/* ============================== relationships ============================== */
export function relationshipState(save, id) {
  const e = getExp(save);
  const def = D.RELATIONSHIP_BY_ID[id];
  if (!def) return null;
  const unlocked = e.relationships.unlocked[id] || {};
  const entries = def.entries.map((en) => ({ ...en, unlocked: Boolean(unlocked[en.id]) }));
  const found = entries.filter((en) => en.unlocked).length;
  return { ...def, entries, found, total: entries.length, complete: found === entries.length, rewarded: Boolean(e.relationships.rewarded[id]) };
}
export function allRelationships(save) {
  return D.RELATIONSHIPS.map((r) => relationshipState(save, r.id));
}
export function checkRelationships(save, game = null, opts = {}) {
  const e = getExp(save);
  const messages = [];
  for (const def of D.RELATIONSHIPS) {
    const unlocked = e.relationships.unlocked[def.id] || (e.relationships.unlocked[def.id] = {});
    for (const en of def.entries) {
      if (unlocked[en.id] || !conditionMet(save, en.unlock)) continue;
      unlocked[en.id] = true;
      const text = `${def.name}: ${en.label} revealed — ${en.text}`;
      messages.push(text);
      if (!opts.silent) { notify(game, `${def.name}: ${en.label} revealed in the Relationship Web.`, 'good'); game?.ui?.caption?.(`${def.name}: ${en.label}`); }
    }
    if (def.entries.every((en) => unlocked[en.id]) && !e.relationships.rewarded[def.id]) {
      e.relationships.rewarded[def.id] = true;
      const reward = def.reward || {};
      if (reward.skin) { const c = unlockCosmetic(save, reward.skin, game); if (c) messages.push(`Cosmetic: ${c}`); }
      if (reward.mastery) addMastery(save, def.id, reward.mastery, game, { noBoost: true });
      messages.push(`${def.name}'s relationship chain complete.`);
      if (!opts.silent) notify(game, `${def.name}: relationship chain complete!`, 'good');
    }
  }
  return messages;
}

/* ============================== Curse Origins quest ============================== */
export function questState(save) {
  const e = getExp(save);
  const step = Math.max(0, Math.min(D.QUEST_STEPS.length, INT(e.quest.step)));
  return {
    step, total: D.QUEST_STEPS.length, done: D.QUEST_STEPS.slice(0, step), current: D.QUEST_STEPS[step] || null,
    complete: step >= D.QUEST_STEPS.length, flags: { ...e.quest.flags }
  };
}
export function checkQuest(save, events, game = null) {
  const e = getExp(save);
  const messages = [];
  let guard = 0;
  while (INT(e.quest.step) < D.QUEST_STEPS.length && guard++ < 10) {
    const idx = INT(e.quest.step);
    const step = D.QUEST_STEPS[idx];
    if (!step) break;
    // Tracker-button steps advance from the quest tracker; event steps (including the Curse Origin boss) advance from gameplay events.
    if (step.action && step.unlock?.event === 'questAction') break;
    if (!events.some(({ type, payload }) => matchUnlock(step.unlock, type, payload || {}))) break;
    advanceQuest(save, idx, game, messages);
  }
  return messages;
}
function advanceQuest(save, idx, game, messages) {
  const e = getExp(save);
  const step = D.QUEST_STEPS[idx];
  if (!step || INT(e.quest.step) !== idx) return;
  e.quest.step = idx + 1;
  if (!e.quest.done.includes(step.id)) e.quest.done.push(step.id);
  e.flags[`quest:${step.id}`] = true;
  messages.push(`Curse Origins step ${idx + 1} complete: ${step.title}`);
  notify(game, `Curse Origins step ${idx + 1}/${D.QUEST_STEPS.length} complete: ${step.title}`, 'good');
  addMastery(save, currentChar(save, game), 120, game, { noBoost: true });
  if (step.lore) unlockLore(save, step.lore, game, { skipEvent: true });
  if (idx === D.QUEST_STEPS.length - 1) { e.flags.questComplete = true; messages.push('Curse Origins quest complete!'); notify(game, 'Curse Origins quest complete! The final truth is in the Lore Archive.', 'good'); }
  persist(save);
}
export function questAction(save, action, game = null) {
  const e = getExp(save);
  const idx = INT(e.quest.step);
  const step = D.QUEST_STEPS[idx];
  if (!step || step.action !== action) return { ok: false, reason: 'That quest action is not available yet.' };
  const messages = [];
  if (action === 'unlockMedicalBay') {
    e.quest.flags.medicalBay = true;
    messages.push('Original medical bay unlocked. The Curse Origin waits inside.');
    advanceQuest(save, idx, game, messages);
    expansionEvent(save, 'questAction', { action }, game, { skipQuestCheck: true });
  } else if (action === 'readReveal') {
    messages.push('Final lore reveal unlocked in the Lore Archive.');
    advanceQuest(save, idx, game, messages);
  } else {
    return { ok: false, reason: 'That quest action is not available yet.' };
  }
  checkProgression(save, game);
  persist(save);
  return { ok: true, messages };
}

/* ============================== Boss Rush, difficulty, expedition, corruption ============================== */
export function bossRushTierDef(id) { return D.BOSS_RUSH_TIERS.find((t) => t.id === id) || D.BOSS_RUSH_TIERS[0]; }
export function bossRushTierUnlocked(save, id) {
  const tier = D.BOSS_RUSH_TIERS.find((t) => t.id === id);
  if (!tier) return false;
  if (!tier.req) return true;
  return Boolean(getExp(save).bossRush.tiers?.[tier.req]?.cleared);
}
export function recordBossRush(save, info, game = null) {
  const e = getExp(save);
  const tier = bossRushTierDef(info.tierId);
  const entry = e.bossRush.tiers[tier.id] || (e.bossRush.tiers[tier.id] = { cleared: false, bestTime: 0, bestStreak: 0 });
  const messages = [];
  if (info.win) {
    entry.cleared = true;
    entry.bestTime = entry.bestTime > 0 ? Math.min(entry.bestTime, info.time) : info.time;
    if (tier.id !== 'endless') {
      const idx = D.BOSS_RUSH_TIERS.findIndex((t) => t.id === tier.id);
      const next = D.BOSS_RUSH_TIERS[idx + 1];
      if (next) { entry.unlockedNext = next.id; }
    }
    const listedBosses = Number.isFinite(tier.bosses) ? tier.bosses : Math.max(1, INT(info.defeated) || 1);
    const reward = { xp: 350 * listedBosses + (tier.id === 'endless' ? 500 : 0), research: 1400 * listedBosses, materials: { bossCores: tier.id === 'cursed' ? 5 : tier.id === 'nightmare' ? 3 : 2, experimentalResources: tier.id === 'cursed' || tier.id === 'nightmare' ? 2 : 1, ancientArtifacts: tier.id === 'cursed' ? 2 : 0 }, mastery: 180 + 40 * listedBosses + (info.win ? 160 : 0) };
    applyReward(save, reward, game, messages);
    if (tier.id === 'advanced' || tier.id === 'nightmare') { const m = equipmentDrop(save, tier.id === 'nightmare' ? 'boss' : 'hidden', game); if (m) messages.push(m); }
    bumpCounter(e, 'bossRushClears', 1);
  }
  entry.bestStreak = Math.max(entry.bestStreak || 0, INT(info.defeated));
  e.bossRush.bestStreak = Math.max(INT(e.bossRush.bestStreak), INT(info.defeated));
  e.bossRush.runs.push({ tierId: tier.id, win: Boolean(info.win), time: Math.max(0, Math.round(info.time || 0)), streak: INT(info.defeated), difficulty: info.difficulty || 'standard', damage: Math.round(info.damage || 0), at: Date.now() });
  const tierOrder = Object.fromEntries(D.BOSS_RUSH_TIERS.map((t, i) => [t.id, i]));
  e.bossRush.runs.sort((a, b) => (Number(b.win) - Number(a.win)) || (tierOrder[b.tierId] - tierOrder[a.tierId]) || (b.streak - a.streak) || (a.time - b.time));
  e.bossRush.runs = e.bossRush.runs.slice(0, 15);
  persist(save);
  return messages;
}
export function bossRushRuns(save) { return [...getExp(save).bossRush.runs]; }

export function difficultyDef(id) {
  return D.CURSED_DIFFICULTY_DEFS[id] || null;
}
export function difficultyUnlocked(save, id) {
  if (!DIFFICULTY_IDS.has(id)) return false;
  if (['standard', 'hard', 'nightmare'].includes(id)) return true;
  return Boolean(getExp(save).difficulty.unlocked[id]);
}
export function unlockedDifficultyIds(save) {
  return D.CURSED_TIERS.map((t) => t.id).filter((id) => difficultyUnlocked(save, id));
}
export function recordDifficultyWin(save, difficultyId, opts = {}, game = null) {
  const e = getExp(save);
  const messages = [];
  if (!opts.win) { persist(save); return messages; }
  if (!DIFFICULTY_IDS.has(difficultyId)) return messages;
  // A locked difficulty cannot record a win (real matches validate the tier at start).
  if (!difficultyUnlocked(save, difficultyId)) return messages;
  e.difficulty.cleared[difficultyId] = true;
  const unlock = (id, text) => {
    if (!D.CURSED_DIFFICULTY_DEFS[id] || e.difficulty.unlocked[id]) return;
    e.difficulty.unlocked[id] = true;
    messages.push(`Difficulty unlocked: ${D.CURSED_DIFFICULTY_DEFS[id].name}`);
    notify(game, `New cursed difficulty unlocked: ${D.CURSED_DIFFICULTY_DEFS[id].name}`, 'good');
  };
  // Complete the standard 10-night campaign to open Hell.
  if (opts.standardCampaign) unlock('hell');
  if (difficultyId === 'hell') unlock('cursed');
  if (difficultyId === 'cursed') unlock('abyssal');
  if (difficultyId === 'abyssal') unlock('legendary');
  if (difficultyId !== 'standard') bumpCounter(e, `difficultyWin:${difficultyId}`, 1);
  persist(save);
  return messages;
}

export function expeditionTierDef(id) { return D.EXPEDITION_TIERS.find((t) => t.id === id) || D.EXPEDITION_TIERS[0]; }
export function expeditionTierUnlocked(save, id) {
  const tier = D.EXPEDITION_TIERS.find((t) => t.id === id);
  if (!tier) return false;
  return !tier.req || conditionMet(save, tier.req);
}
export function recordExpedition(save, info, game = null) {
  const e = getExp(save);
  const tier = expeditionTierDef(info.tierId);
  e.expedition.runs = INT(e.expedition.runs) + 1;
  const messages = [];
  e.expedition.bestDepth = Math.max(INT(e.expedition.bestDepth), INT(info.depth));
  if (info.extracted) {
    e.expedition.extracted = INT(e.expedition.extracted) + 1;
    const tiersOrder = Object.fromEntries(D.EXPEDITION_TIERS.map((t, i) => [t.id, i]));
    if ((tiersOrder[tier.id] || 0) >= (tiersOrder[e.expedition.bestTier] || 0)) e.expedition.bestTier = tier.id;
    const depth = Math.max(1, INT(info.depth));
    const rewardMult = (Number(info.rewardMult) || 1) * tier.rewardMult;
    const mats = {
      zombieSamples: Math.round(2 * depth * rewardMult),
      monsterOrgans: Math.round(1.5 * depth * rewardMult),
      bossCores: Math.round((depth >= 3 ? 1 + Math.floor(depth / 3) : 0) * rewardMult),
      engineeringComponents: Math.round(1.5 * depth * rewardMult),
      medicalResearch: Math.round(1 * depth * rewardMult),
      ancientArtifacts: depth >= 2 ? Math.round((depth / 3) * rewardMult) : 0,
      experimentalResources: depth >= 4 ? Math.round((depth / 4) * rewardMult) : 0,
      cursedFragments: (info.difficulty && ['cursed', 'abyssal', 'legendary'].includes(info.difficulty)) ? Math.round(depth) : 0
    };
    grantMaterials(save, mats, game, messages);
    const reward = { xp: 260 * depth * rewardMult, research: 320 * depth * rewardMult, mastery: 110 * depth };
    applyReward(save, reward, game, messages);
    if (depth >= 3) { const m = equipmentDrop(save, 'hidden', game); if (m) messages.push(m); }
    bumpCounter(e, 'expeditionExtracts', 1);
    bumpContract(save, 'expeditionExtract', 1, game);
  } else {
    // Death keeps permanent research, lore and mastery already earned, but not temporary loot.
    grantMaterials(save, { zombieSamples: Math.round(INT(info.depth) * 0.5) }, game, messages, { quiet: true });
  }
  persist(save);
  return messages;
}
export function corruptionMods(save) {
  const e = getExp(save);
  const out = { nodeHp: 0, startCash: 0, convertCooldown: 0, guardianCharges: 0, turretDmg: 0, raiderDelta: 0, allyHp: 0, allyDamage: 0, waveGain: 0, convertTier: 0, materialGain: 0, essenceGain: 0 };
  for (const node of D.CORRUPTION_TREE) {
    if (!e.corruption.tree[node.id]) continue;
    for (const [k, v] of Object.entries(node.effect || {})) if (typeof v === 'number') out[k] = (out[k] || 0) + v;
  }
  return out;
}
export function buyCorruptionNode(save, id, game = null) {
  const e = getExp(save);
  const node = D.CORRUPTION_BY_ID[id];
  if (!node) return { ok: false, reason: 'Unknown curse.' };
  if (e.corruption.tree[id]) return { ok: false, reason: 'Already unlocked.' };
  for (const req of node.requires || []) if (!e.corruption.tree[req]) return { ok: false, reason: `Needs ${D.CORRUPTION_BY_ID[req]?.name || req}.` };
  if (INT(e.corruption.essence) < node.cost) return { ok: false, reason: `Needs ${node.cost} essence.` };
  e.corruption.essence -= node.cost;
  e.corruption.tree[id] = true;
  notify(game, `Corruption unlocked: ${node.name}. ${node.desc}`, 'good');
  persist(save);
  return { ok: true, node };
}

/* ============================== event dispatcher ============================== */
function derivedEvents(type, payload) {
  const list = [{ type, payload }];
  if (type === 'kill' && (payload.boss || payload.mini)) {
    list.push({ type: 'bossKill', payload: { ...payload, amount: 1 } });
  }
  if (type === 'kill' && payload.mini && !payload.boss) {
    list.push({ type: 'bossKill', payload: { ...payload, amount: 1 } });
  }
  return list;
}
export function expansionEvent(save, type, payload = {}, game = null, opts = {}) {
  if (!save || !type) return [];
  const e = ensure(save);
  if (!e) return [];
  const d = dataOf(save);
  const ch = currentChar(save, game, opts);
  const mods = combinedMods(save, { corruption: Boolean(game?.story?.isCorruption) });
  const msgs = [];
  const p = payload || {};
  const amount = Math.max(1, INT(p.amount ?? p.count ?? 1));
  const events = derivedEvents(type, p);
  let mastery = 0;
  let checkFull = type !== 'kill';

  const addChar = (stat, n = amount) => bumpCharCounter(e, ch, stat, n);
  const addCounter = (stat, n = amount) => bumpCounter(e, stat, n);
  const addMasteryLater = (n) => { mastery += n; };

  switch (type) {
    case 'kill': {
      const boss = Boolean(p.boss || p.mini);
      addCounter('kill', amount);
      bumpContract(save, 'kill', amount, game);
      addChar('kill', amount);
      addMasteryLater(boss ? 70 : 2);
      if (boss) {
        addCounter('bossKills', 1);
        bumpContract(save, 'bossKill', 1, game);
        addChar('bossKill', 1);
        addMasteryLater(50);
        checkFull = true;
      }
      if (p.boss && p.mutations?.length >= 2) addCounter('mutantBossKills', 1);
      if (p.secretBossId) {
        if (SECRET_BOSS_IDS.has(p.secretBossId) && !e.secretBosses[p.secretBossId]) {
          e.secretBosses[p.secretBossId] = true;
          msgs.push(`Secret boss defeated: ${D.SECRET_BOSSES[p.secretBossId].name}`);
          notify(game, `Secret boss defeated: ${D.SECRET_BOSSES[p.secretBossId].name}!`, 'good');
          grantMaterials(save, D.SECRET_BOSSES[p.secretBossId].reward, game, msgs, { quiet: true });
          addMasteryLater(80);
          checkFull = true;
        }
      }
      if (p.questBoss) {
        addCounter('curseOriginDefeated', 1);
        checkFull = true;
      }
      if (p.mutations?.length) {
        for (const key of mutationComboKeys(p.mutations)) addCounter(`combo:${key}`, 1);
        addCounter(`mutantKills:${p.mutations[0]}`, 1);
        checkFull = checkFull || p.mutations.length >= 2;
      }
      if (p.zombie) addChar('zombieKill', amount);
      if (p.direct) addChar('directKill', amount);
      break;
    }
    case 'wave': {
      addCounter('waves', amount);
      bumpContract(save, 'wave', amount, game);
      addChar('wave', amount);
      if (p.allies > 0) addChar('allyWave', amount);
      addMasteryLater(14);
      if (p.wave > INT(e.counters.bestWave)) e.counters.bestWave = INT(p.wave);
      checkFull = true;
      break;
    }
    case 'storyWave': {
      addChar('wave', 1);
      bumpContract(save, 'wave', 1, game);
      addCounter('waves', 1);
      if (p.wave === 1 || p.wave === 5 || p.wave === 10) checkFull = true;
      break;
    }
    case 'storyChapter': {
      addCounter('chapters', 1);
      bumpContract(save, 'chapter', 1, game);
      addChar('wave', 0);
      addMasteryLater(220);
      checkFull = true;
      break;
    }
    case 'storyCampaign': {
      addMasteryLater(350);
      checkFull = true;
      break;
    }
    case 'heal': {
      addCounter('heals', amount);
      addChar('heal', amount);
      addMasteryLater(3);
      break;
    }
    case 'ability': {
      addCounter('abilities', 1);
      addChar('ability', 1);
      bumpContract(save, 'ability', 1, game);
      if (p.name === 'guardian') { addCounter('guardian', 1); addChar('guardian', 1); }
      if (p.name === 'convert') { addCounter('convert', 1); addChar('convert', 1); }
      addMasteryLater(6);
      break;
    }
    case 'guardianUse': {
      addCounter('guardian', 1);
      addChar('guardian', 1);
      addChar('ability', 1);
      addCounter('abilities', 1);
      addMasteryLater(8);
      checkFull = true;
      break;
    }
    case 'build': {
      addCounter('builds', 1);
      addChar('build', 1);
      if (p.turret) { addCounter('turretsBuilt', 1); addChar('turret', 1); }
      if (p.kind) addChar(`kind:${p.kind}`, 1);
      addMasteryLater(3);
      break;
    }
    case 'upgrade': {
      const n = Math.max(1, INT(p.amount ?? 1));
      addCounter('upgrades', n);
      addChar('upgrade', n);
      if (p.turret) { addCounter('turretUpgrades', n); addChar('turretUpgrade', n); bumpContract(save, 'turretUpgrade', n, game); }
      if (p.turret && INT(p.level) >= 10) {
        addCounter('turretLevel10', 1);
        const shardRes = applyReward(save, { xp: 250, research: 500, materials: { engineeringComponents: 4 } }, game, msgs, { silent: true });
        void shardRes;
        notify(game, 'Turret reached Prestige level 10! Prestige turret and bed skins are unlocked.', 'good');
        checkFull = true;
      }
      addMasteryLater(3);
      break;
    }
    case 'repair': {
      addCounter('repairs', 1);
      addChar('repair', 1);
      addMasteryLater(2);
      break;
    }
    case 'scrap': {
      addCounter('scraps', 1);
      addChar('scrap', 1);
      bumpContract(save, 'scrap', 1, game);
      addMasteryLater(2);
      break;
    }
    case 'claim': {
      addCounter('claims', 1);
      addChar('claim', 1);
      if (p.variant === 'wayneOwned') addCounter('corruptionRooms', 1);
      addMasteryLater(6);
      break;
    }
    case 'lore': {
      // Lore itself is handled by unlockLore; this keeps counters and challenge progress in one place.
      addChar('lore', 1);
      break;
    }
    case 'hiddenRoom': {
      addCounter('hiddenRoomsFound', 1);
      addChar('hiddenRoom', 1);
      bumpContract(save, 'hiddenRoom', 1, game);
      addMasteryLater(60);
      if (p.variant && HIDDEN_IDS.has(p.variant)) {
        if (!e.hiddenRooms.variants[p.variant]) {
          e.hiddenRooms.variants[p.variant] = true; e.hiddenRooms.count = INT(e.hiddenRooms.count) + 1;
          msgs.push(`Hidden room discovered: ${D.HIDDEN_ROOM_BY_ID[p.variant]?.name || p.variant}`);
        }
      }
      checkFull = true;
      break;
    }
    case 'researchDone': {
      addCounter('researchProjects', 1);
      bumpContract(save, 'researchDone', 1, game);
      addMasteryLater(45);
      checkFull = true;
      break;
    }
    case 'gladiatorWin': {
      addCounter('gladiatorWins', 1);
      if (INT(p.wave) >= 10) addCounter('gladiatorHighWins', 1);
      bumpContract(save, 'gladiatorWin', 1, game);
      addMasteryLater(20);
      checkFull = true;
      break;
    }
    case 'modeEnd': {
      const mode = p.mode || '';
      if (mode === 'endless' || mode === 'horde') {
        const wave = INT(p.wave);
        e.counters.bestEndless = Math.max(INT(e.counters.bestEndless), wave);
        bumpContract(save, 'endlessHigh', wave, game);
        e.contracts.counters.lifetime.endlessHigh = Math.max(INT(e.contracts.counters.lifetime.endlessHigh), wave);
      }
      if (p.win && mode === 'gladiator') { /* gladiatorRun win is tracked per wave in Game */ }
      addMasteryLater(p.win ? 80 : 25);
      checkFull = true;
      break;
    }
    case 'expeditionExtract': {
      addCounter('expeditionExtracts', 1);
      addMasteryLater(40 * Math.max(1, INT(p.depth)));
      bumpContract(save, 'expeditionExtract', 1, game);
      checkFull = true;
      break;
    }
    case 'corruptionNight': {
      const n = INT(p.night);
      e.corruption.nightBest = Math.max(INT(e.corruption.nightBest), n);
      addCounter('corruptionNights', 1);
      addChar('wave', 1);
      addMasteryLater(50 + n * 6);
      if (p.converted) { e.corruption.converted = INT(e.corruption.converted) + INT(p.converted); addCounter('conversions', INT(p.converted)); }
      checkFull = true;
      break;
    }
    case 'bossRushClear': {
      addCounter('bossRushClears', 1);
      addMasteryLater(160);
      checkFull = true;
      break;
    }
    case 'curseWin': {
      if (p.difficulty && DIFFICULTY_IDS.has(p.difficulty)) e.difficulty.cleared[p.difficulty] = true;
      addCounter('curseWins', 1);
      addCounter(`difficultyWins:${p.difficulty || 'standard'}`, 1);
      addMasteryLater(120);
      checkFull = true;
      break;
    }
    case 'contractClaim': {
      addCounter('contractsClaimed', 1);
      addMasteryLater(60);
      checkFull = true;
      break;
    }
    case 'wayneBanish': {
      addCounter('wayneBanish', 1);
      addMasteryLater(100);
      checkFull = true;
      break;
    }
    case 'questAction': {
      checkFull = true;
      break;
    }
    case 'nodeDestroyed': {
      addCounter('nodesDestroyed', 1);
      addChar('node', 1);
      addMasteryLater(15);
      if (game?.story?.isCorruption || game?.story?.isWayne) grantMaterials(save, { cursedFragments: 1 }, game, msgs, { quiet: true });
      break;
    }
    case 'nodeDefended': {
      addChar('node', 1);
      break;
    }
    case 'secretBoss': {
      addCounter('secretBossKills', 1);
      checkFull = true;
      break;
    }
    case 'learnKit': {
      checkFull = true;
      break;
    }
    default: break;
  }

  // Mastery gain for events that carry it.
  if (mastery > 0) {
    const res = addMastery(save, ch, mastery, game, { noBoost: true });
    if (res.leveled) checkFull = true;
  }

  // Codex kills (records boss mastery and mutations).
  if (type === 'kill' && p.def) {
    const codex = recordCodexKill(save, p.def, { boss: p.boss || p.mini, mutations: p.mutations || [] }, game);
    for (const tier of codex.tiers) events.push({ type: 'codexTier', payload: tier });
    if (p.mutations?.length) events.push({ type: 'codexMutation', payload: { amount: Object.keys(e.codex.mutations).length, mutations: p.mutations } });
    msgs.push(...codex.messages);
  }
  if (type === 'codexMutation' || type === 'codexTier') {
    // handled below by the event list
  }

  // Lore discoveries from this event.
  if (!opts.skipLore && events.some((ev) => ev.type !== 'kill' && ev.type !== 'wave')) {
    const found = checkLoreForEvents(save, events, game);
    if (found.length) checkFull = true;
    // Also allow wave/campaign events to carry lore.
  } else if (!opts.skipLore && type === 'kill' && events.length > 1) {
    checkLoreForEvents(save, events, game);
  }

  // Curse Origins progression.
  if (!opts.skipQuestCheck) {
    const qm = checkQuest(save, events, game);
    if (qm.length) { msgs.push(...qm); checkFull = true; }
  }

  // Challenge progress and progression checks.
  if (type !== 'kill' || p.boss || p.mini) {
    const cm = checkChallenges(save, ch, game);
    if (cm.length) { msgs.push(...cm); checkFull = true; }
  }
  if (checkFull) {
    const pm = checkProgression(save, game);
    msgs.push(...pm);
  } else {
    // Cheap checks for mastery/counters that can complete a challenge or title on kills.
    const cm = checkChallenges(save, ch, game);
    if (cm.length) { msgs.push(...cm); checkProgression(save, game); }
  }

  if (!opts.skipSave) {
    if (checkFull || type !== 'kill' || amount > 1) persist(save);
    else save.markDirty?.();
  }
  return msgs;
}
