/**
 * Persistent profile: account XP, levels, unlocks, achievements, settings.
 * Local saves are validated and repaired. Cloud save is a clearly marked stub.
 */
import { ACHIEVEMENTS, SURVIVORS, MONSTERS, DIFFICULTIES, MELEE_WEAPONS, ALL_PLAYER_WEAPONS } from '../data/content.js';
import { sanitizeSkillTree, sanitizeSkillBase, skillCount, skillBaseCount, mergeSkillBase, SKILL_COST, SKILL_SLOTS, SKILL_BRANCHES, SKILL_KEEP_PRESTIGE } from '../core/SkillTree.js';
import { SHOP_ITEMS, SHOP_BY_ID, RESEARCH_PER_ECHO } from '../core/Shop.js';
import { sanitizeControlLayout } from '../core/ControlLayout.js';
import { lookFor } from '../data/gothicLooks.js';
import { validThemeId } from '../world/MapThemes.js';
import { sanitizeAcademyBase, runResearchBanked, ACADEMY_KEEP_PRESTIGE } from '../data/academy.js';
import { BUFF_LABELS } from '../core/Achievements.js';
import { BADGES } from '../core/Badges.js';
import { GLADIATOR_DEFAULT_SAVE, GLADIATOR_STRUCTURES, GLADIATOR_ROOM_LEVELS, gladiatorStartBonus } from '../data/gladiator.js';
import { defaultStorySave, sanitizeStory, storyDifficultyCleared } from '../data/story.js';
import { defaultExpansionSave, sanitizeExpansion } from '../core/Expansion.js';
import { SURVIVOR_ABILITY_IDS } from '../core/SkillTree.js';
import { Big } from '../core/BigNum.js';
import { productionDoublers, doublerCost as doublerCostFor, MAX_PRODUCTION_DOUBLERS } from '../core/Multipliers.js';
import {
  defaultAstraSave, sanitizeAstra, mergeAstra, astraPointsBig as astraPointsOf, astraKillsBig as astraKillsOf,
  astraOwned as astraOwnedList, astraStatus as astraStatusOf, canBuyAstra, astraCostBig, astraCurrencyCost,
  astraPointsForCurrency, grantAstraPoints, ASTRA_BY_ID
} from '../core/Astra.js';
import {
  PRESTIGE_COST, PRESTIGE_ABILITY_MAX, sanitizePrestige, prestigeShopMult, prestigeCharMult,
  prestigeMoneyMult, prestigeDamageMult, prestigeDurationMult, prestigeCooldownMult,
  abilityUpgradeLevel, prestigeUpgradeCost
} from '../core/Prestige.js';

/** Story difficulty reward multipliers: Novice +20%, Hell +1000% permanent stats. */
const STORY_NOVICE_STAT_MULT = 1.2;
const STORY_HELL_STAT_MULT = 11;

/** Repair saved Gladiator base and records. Unknown fields are dropped. */
function sanitizeGladiator(raw) {
  const base = JSON.parse(JSON.stringify(GLADIATOR_DEFAULT_SAVE));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = { ...base, ...raw };
  out.roomLevel = Math.max(0, Math.min(GLADIATOR_ROOM_LEVELS.length - 1, Math.floor(Number(raw.roomLevel) || 0)));
  const maxSlots = GLADIATOR_ROOM_LEVELS[out.roomLevel].slots.length;
  const seen = new Set();
  out.structures = [];
  for (const s of Array.isArray(raw.structures) ? raw.structures.slice(0, 40) : []) {
    if (!s || !GLADIATOR_STRUCTURES.includes(s.kind)) continue;
    const slot = Math.floor(Number(s.slot));
    if (!Number.isFinite(slot) || slot < 0 || slot >= maxSlots || seen.has(slot)) continue;
    seen.add(slot);
    out.structures.push({
      kind: s.kind, slot, level: Math.max(1, Math.floor(Number(s.level) || 1)),
      built: s.built !== false
    });
  }
  for (const key of ['ore', 'highestWave', 'standardBest', 'endlessBest', 'totalKills', 'totalRuns', 'wins', 'cashEarned', 'researchEarned', 'oreEarned']) {
    out[key] = Math.max(0, Math.floor(Number(raw[key]) || 0));
  }
  out.generatorCapacity = bigPlain(raw.generatorCapacity);
  out.pendingResearch = bigPlain(raw.pendingResearch);
  out.enemyRoomTier = Math.max(1, Math.min(4, Math.floor(Number(raw.enemyRoomTier) || 1)));
  out.lastVariant = raw.lastVariant === 'endless' ? 'endless' : 'standard';
  out.records = { ...base.records };
  for (const variant of ['standard', 'endless']) {
    const r = raw.records?.[variant] || {};
    out.records[variant] = {
      bestWave: Math.max(0, Math.floor(Number(r.bestWave) || 0)),
      kills: Math.max(0, Math.floor(Number(r.kills) || 0)),
      cashEarned: Math.max(0, Math.floor(Number(r.cashEarned) || 0)),
      runs: Math.max(0, Math.floor(Number(r.runs) || 0)),
      wins: Math.max(0, Math.floor(Number(r.wins) || 0))
    };
  }
  const lb = raw.lastBonus && typeof raw.lastBonus === 'object' ? raw.lastBonus : null;
  out.lastBonus = lb ? {
    base: Math.max(0, Math.floor(Number(lb.base) || 0)),
    bank: Math.max(0, Math.floor(Number(lb.bank) || 0)),
    bankBonus: Math.max(0, Math.floor(Number(lb.bankBonus) || 0)),
    total: Math.max(0, Math.floor(Number(lb.total) || 0)),
    pct: Math.max(0, Number(lb.pct) || 0),
    at: Math.max(0, Number(lb.at) || 0)
  } : null;
  return out;
}

const BADGE_STAT_KEYS = BADGES.map((b) => b.stat);
const BADGE_MAX_STATS = new Set(['bestEndless']);

function cleanBadgeStats(raw) {
  const out = {};
  for (const key of BADGE_STAT_KEYS) out[key] = Math.max(0, Number(raw?.[key]) || 0);
  return out;
}

const KEY = 'hauntehall.save.v1';
const BACKUP_KEY = `${KEY}.bak`;
const VERSION = 2;

export function xpForLevel(level) {
  // Smooth curve: level 2 at 250 XP, level 100 at ~1.1M XP.
  return Math.round(200 * Math.pow(level - 1, 1.42) + 50 * (level - 1));
}

export function levelFromXp(xp) {
  let level = 1;
  while (level < 100 && xp >= xpForLevel(level + 1)) level++;
  return level;
}

function lowEndDevice() {
  if (typeof navigator === 'undefined') return false;
  const mem = navigator.deviceMemory;
  const cores = navigator.hardwareConcurrency;
  return (typeof mem === 'number' && mem <= 2) || (typeof cores === 'number' && cores <= 2);
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function defaultSettings() {
  return {
    // Weak phones start on Low so the first match stays smooth. Players can change it in Settings.
    quality: lowEndDevice() ? 'low' : 'medium',
    exposure: 1.0,
    postFx: true,
    reduceMotion: prefersReducedMotion(),
    music: 0.55,
    musicMuted: false,
    sfx: 0.8,
    invertY: false,
    haptics: true,
    leftHanded: false,
    bigHud: false,
    highContrast: false,
    captions: true,
    controller: true,
    showFps: false,
    showMinimap: true,
    helperMode: 'hunt',
    orientation: 'landscape',
    usageStats: false,
    difficulty: 'standard',
    mapTheme: 'classic',
    controlLayout: null,
    keys: { interact: 'KeyE', attack: 'Space', build: 'KeyB', hide: 'KeyH', pause: 'Escape' }
  };
}

function defaults() {
  return {
    version: VERSION,
    profile: { name: 'Survivor', xp: 0, level: 1 },
    currency: { echoes: 0, research: 0 },
    skillTree: sanitizeSkillTree({}),
    skillBase: sanitizeSkillBase({}),
    gladiator: sanitizeGladiator({}),
    story: defaultStorySave(),
    expansion: defaultExpansionSave(),
    astra: defaultAstraSave(),
    shop: { owned: [], counts: {} },
    prestige: sanitizePrestige({}),
    academyBase: sanitizeAcademyBase({}),
    lastRun: { cash: 0, scrap: 0, power: 0, gold: 0 },
    production: { doublers: 0 },
    career: null,
    unlocks: { survivors: ['mara', 'ellis', 'ivo'], monsters: ['stalker', 'brute'], special: [] },
    selected: { survivor: 'mara', monster: 'stalker', map: 'blackwood', weapon: 'pipe', looks: { survivor: {}, monster: {} } },
    stats: {
      matches: 0, wins: 0, losses: 0, survivorWins: 0, monsterWins: 0, nights: 0, kills: 0,
      built: 0, upgrades: 0, repairs: 0, scraps: 0, bestNight: 0, bestEndless: 0, playSeconds: 0,
      flawlessNights: 0, skillsBought: 0, researchEarned: 0, cashEarned: 0,
      noTurretNights: 0, noTurretRuns: 0, gladiatorRuns: 0, gladiatorWins: 0,
      bestGladiator: 0, gladiatorKills: 0, academyUpgrades: 0
    },
    achievements: {},
    badgeStats: cleanBadgeStats({}),
    settings: defaultSettings(),
    reports: [],
    daily: { date: '', best: 0 },
    weekly: { week: '', best: 0, scenarioId: '' },
    raidLayout: null,
    continueRun: null,
    storyRun: null,
    tutorialDone: false,
    monsterGuideDone: false,
    challenges: {},
    createdAt: Date.now()
  };
}

/** Number when the value fits a safe integer, else lossless storage text. */
function bigPlain(value) {
  let b;
  try { b = Big.from(value ?? 0); } catch { b = Big.zero; }
  if (b.sign < 0) b = Big.zero;
  const n = b.toNumber();
  return Number.isSafeInteger(n) ? n : b.toStorage();
}

/** Lossless storage string for a Big-able currency value. */
function bigStorage(_raw, value) {
  let b;
  try { b = Big.from(value ?? 0); } catch { b = Big.zero; }
  return b.sign < 0 ? '0' : b.toStorage();
}
function bigAdd(a, b) {
  let x, y;
  try { x = Big.from(a ?? 0); } catch { x = Big.zero; }
  try { y = Big.from(b ?? 0); } catch { y = Big.zero; }
  if (x.sign < 0) x = Big.zero;
  if (y.sign < 0) y = Big.zero;
  return x.add(y).toStorage();
}
const CAREER_BIG_KEYS = ['cash', 'scrap', 'gold', 'electric', 'research'];
/** Repair the lifetime career block. Missing fields fall back to seeded lifetime values. */
function sanitizeCareer(raw, fallback = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  const out = {};
  for (const key of CAREER_BIG_KEYS) {
    let v;
    try { v = Big.from(src ? (src[key] ?? 0) : (fallback[key] ?? 0)); } catch { v = Big.zero; }
    out[key] = v.sign < 0 ? '0' : v.toStorage();
  }
  for (const key of ['highestNight', 'kills', 'bossesKilled', 'playSeconds', 'highestPrestige']) {
    const n = Math.floor(Number(src ? src[key] : fallback[key]) || 0);
    out[key] = Math.max(0, Number.isFinite(n) ? n : 0);
  }
  return out;
}

function sanitize(raw) {
  const base = defaults();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = { ...base, ...raw };
  out.version = VERSION;
  out.profile = { ...base.profile, ...(raw.profile || {}) };
  out.profile.xp = Math.max(0, Number(out.profile.xp) || 0);
  out.profile.level = Math.max(1, Math.min(100, levelFromXp(out.profile.xp)));
  out.currency = { ...base.currency, ...(raw.currency || {}) };
  out.currency.echoes = Math.max(0, Number(out.currency.echoes) || 0);
  out.currency.research = bigStorage(raw.currency?.research, raw.currency?.research ?? 0);
  out.skillTree = sanitizeSkillTree(raw.skillTree);
  // Academy run levels are never loaded from the profile. Only Prestige 3+ keeps a base.
  delete out.academy;
  out.gladiator = sanitizeGladiator(raw.gladiator);
  out.prestige = sanitizePrestige(raw.prestige);
  out.story = sanitizeStory(raw.story);
  out.expansion = sanitizeExpansion(raw.expansion);
  out.astra = sanitizeAstra(raw.astra);
  // Pending Gladiator research survives an app close: bank it on load.
  if (out.gladiator.pendingResearch > 0) {
    out.currency.research = bigAdd(out.currency.research, runResearchBanked(out.gladiator.pendingResearch, out.prestige.level));
    out.gladiator.pendingResearch = 0;
  }
  const rawShop = raw.shop && typeof raw.shop === 'object' ? raw.shop : {};
  const ownedRaw = Array.isArray(rawShop.owned) ? rawShop.owned : [];
  const countsRaw = rawShop.counts && typeof rawShop.counts === 'object' ? rawShop.counts : {};
  const shopOwnedList = [];
  const shopCounts = {};
  for (const item of SHOP_ITEMS) {
    const legacy = ownedRaw.includes(item.id) ? 1 : 0;
    let n = Math.floor(Number(countsRaw[item.id]) || 0);
    if (n < legacy) n = legacy;
    n = Math.max(0, Math.min(item.max || 1, n));
    if (n > 0) {
      shopOwnedList.push(item.id);
      shopCounts[item.id] = n;
    }
  }
  out.shop = { owned: shopOwnedList, counts: shopCounts };
  out.academyBase = out.prestige.level >= ACADEMY_KEEP_PRESTIGE ? sanitizeAcademyBase(raw.academyBase) : sanitizeAcademyBase({});
  // Permanent skill base ranks only exist from Prestige 4 and above.
  out.skillBase = out.prestige.level >= SKILL_KEEP_PRESTIGE ? sanitizeSkillBase(raw.skillBase) : sanitizeSkillBase({});
  out.lastRun = {
    cash: bigPlain(raw.lastRun?.cash),
    scrap: bigPlain(raw.lastRun?.scrap),
    power: bigPlain(raw.lastRun?.power),
    gold: bigPlain(raw.lastRun?.gold)
  };
  out.unlocks = {
    survivors: Array.isArray(raw.unlocks?.survivors) ? raw.unlocks.survivors.filter((id) => SURVIVORS.some((s) => s.id === id)) : base.unlocks.survivors,
    monsters: Array.isArray(raw.unlocks?.monsters) ? raw.unlocks.monsters.filter((id) => MONSTERS.some((m) => m.id === id)) : base.unlocks.monsters,
    special: []
  };
  out.stats = { ...base.stats, ...(raw.stats || {}) };
  if (raw.stats && raw.stats.survivorWins === undefined) out.stats.survivorWins = Number(raw.stats.wins) || 0;
  out.achievements = raw.achievements && typeof raw.achievements === 'object' ? raw.achievements : {};
  // Story difficulty rewards: all campaigns (Wayne included) on Easy/Novice/Hell. Bram's Computer Station grants all three rewards.
  const bramGrant = Boolean(out.expansion?.flags?.secretComputerUsed);
  if (bramGrant || storyDifficultyCleared(out.story, 'hell')) out.achievements.story_hell = out.achievements.story_hell || 1;
  if (bramGrant || storyDifficultyCleared(out.story, 'novice')) out.achievements.story_novice = out.achievements.story_novice || 1;
  if (bramGrant || storyDifficultyCleared(out.story, 'easy')) out.achievements.story_easy = out.achievements.story_easy || 1;
  out.badgeStats = cleanBadgeStats(raw.badgeStats);
  out.production = { doublers: productionDoublers({ production: raw.production || {} }) };
  {
    const saved = out.badgeStats || {};
    const cur = out.stats || {};
    const seed = {
      cash: (Number(saved.cashEarned) || 0) + (Number(cur.cashEarned) || 0),
      research: (Number(saved.researchEarned) || 0) + (Number(cur.researchEarned) || 0),
      kills: (Number(saved.kills) || 0) + (Number(cur.kills) || 0),
      playSeconds: (Number(saved.playSeconds) || 0) + (Number(cur.playSeconds) || 0),
      highestNight: Math.max(Number(saved.bestNight) || 0, Number(cur.bestNight) || 0, Number(saved.bestEndless) || 0, Number(cur.bestEndless) || 0),
      highestPrestige: Math.max(0, Math.floor(Number(out.prestige?.level) || 0))
    };
    out.career = sanitizeCareer(raw.career, seed);
    // The exact research balance is never more than lifetime research earned.
    // Use it as a floor so old saves capped at 9Qa lift to their real balance.
    try {
      if (Big.compare(out.currency.research ?? 0, out.career.research) > 0) {
        out.career.research = bigStorage(null, out.currency.research);
      }
    } catch { /* keep the stored lifetime total */ }
  }
  out.continueRun = raw.continueRun && typeof raw.continueRun === 'object' && !Array.isArray(raw.continueRun)
    && raw.continueRun.v === 1 && raw.continueRun.opts && typeof raw.continueRun.opts.mapId === 'string'
    ? raw.continueRun : null;
  // Saved Story base: rooms, structures, traps, security, guards and converted allies of the campaign in progress.
  out.storyRun = raw.storyRun && typeof raw.storyRun === 'object' && !Array.isArray(raw.storyRun)
    && raw.storyRun.v === 1 && raw.storyRun.opts && raw.storyRun.opts.mode === 'story'
    && typeof raw.storyRun.opts.mapId === 'string' && typeof raw.storyRun.opts.storyCampaign === 'string'
    ? raw.storyRun : null;
  // The Genie Bottle belongs to the Platinum turret-free achievement (ten 10-night runs).
  if (out.achievements.no_turret_runs) out.unlocks.special.push('genieBottle');
  out.settings = { ...base.settings, ...(raw.settings || {}) };
  out.settings.keys = { ...base.settings.keys, ...(raw.settings?.keys || {}) };
  out.settings.usageStats = Boolean(raw.settings?.usageStats);
  out.settings.musicMuted = Boolean(raw.settings?.musicMuted);
  out.settings.showMinimap = out.settings.showMinimap !== false;
  out.settings.highContrast = Boolean(raw.settings?.highContrast);
  out.settings.helperMode = out.settings.helperMode === 'defend' ? 'defend' : 'hunt';
  out.settings.controlLayout = sanitizeControlLayout(raw.settings?.controlLayout);
  if (!DIFFICULTIES[out.settings.difficulty]) out.settings.difficulty = 'standard';
  if (!['portrait', 'landscape'].includes(out.settings.orientation)) out.settings.orientation = 'landscape';
  if (!validThemeId(out.settings.mapTheme)) out.settings.mapTheme = 'classic';
  out.reports = Array.isArray(raw.reports) ? raw.reports.slice(-20) : [];
  out.daily = { ...base.daily, ...(raw.daily || {}) };
  out.weekly = { ...base.weekly, ...(raw.weekly || {}) };
  out.tutorialDone = Boolean(raw.tutorialDone);
  out.monsterGuideDone = Boolean(raw.monsterGuideDone);
  out.challenges = raw.challenges && typeof raw.challenges === 'object' && !Array.isArray(raw.challenges) ? raw.challenges : {};
  out.raidLayout = raw.raidLayout && typeof raw.raidLayout === 'object' && Array.isArray(raw.raidLayout.rooms) ? raw.raidLayout : null;
  out.selected = { ...base.selected, ...(raw.selected || {}) };
  // Repair selections whose content was removed or is still locked.
  if (!SURVIVORS.some((s) => s.id === out.selected.survivor)) out.selected.survivor = 'mara';
  if (!MONSTERS.some((m) => m.id === out.selected.monster)) out.selected.monster = 'stalker';
  if (typeof out.selected.map !== 'string') out.selected.map = 'blackwood';
  // Appearance variants (gothic looks): keep only real look ids per character.
  const rawLooks = raw.selected?.looks || {};
  out.selected.looks = { survivor: {}, monster: {} };
  for (const kind of ['survivor', 'monster']) {
    const map = rawLooks[kind];
    if (!map || typeof map !== 'object' || Array.isArray(map)) continue;
    for (const charId of Object.keys(map)) {
      if (lookFor(map[charId])) out.selected.looks[kind][charId] = map[charId];
    }
  }
  const storyHellUnlocked = Boolean(out.expansion?.flags?.secretComputerUsed) || storyDifficultyCleared(out.story, 'hell');
  const chosenWeapon = ALL_PLAYER_WEAPONS.find((w) => w.id === out.selected.weapon);
  if (!chosenWeapon
    || (chosenWeapon.shopItem && !out.shop.owned.includes(chosenWeapon.shopItem))
    || (chosenWeapon.prestigeReq && out.prestige.level < chosenWeapon.prestigeReq)
    || (chosenWeapon.storyReward === 'hell' && !storyHellUnlocked)) out.selected.weapon = 'pipe';
  return out;
}

export class SaveManager {
  constructor() {
    this.data = defaults();
    this.cloud = { status: 'pending', message: 'Cloud save needs a server. Local save is active.' };
    this._dirty = false;
    this._flushTimer = 0;
    this.saveFailed = false;
    this.restoredFromBackup = false;
    this.load();
    // Keep difficulty reward flags in sync with loaded progress without a toast.
    try { this.syncStoryDifficultyRewards(); } catch { /* reward sync must not block load */ }
  }

  /** Read one save slot. Bad JSON or a non-object is reported as corrupt. */
  _read(key) {
    let txt = null;
    try {
      txt = localStorage.getItem(key);
    } catch {
      return { missing: true };
    }
    if (!txt) return { missing: true };
    try {
      const parsed = JSON.parse(txt);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { corrupt: true };
      return { data: sanitize(parsed) };
    } catch {
      return { corrupt: true };
    }
  }

  load() {
    const primary = this._read(KEY);
    if (primary.data) {
      this.data = primary.data;
      this.refreshUnlocks();
      return this.data;
    }
    if (primary.corrupt) this.backupCorrupt(KEY);
    const backup = this._read(BACKUP_KEY);
    if (backup.data) {
      console.warn('Main save was missing or bad. Restored the backup save.');
      this.data = backup.data;
      this.refreshUnlocks();
      this.restoredFromBackup = true;
      this.save();
      return this.data;
    }
    if (backup.corrupt) this.backupCorrupt(BACKUP_KEY);
    this.data = defaults();
    this.refreshUnlocks();
    return this.data;
  }

  backupCorrupt(key = KEY) {
    try {
      const txt = localStorage.getItem(key);
      if (txt) localStorage.setItem(`${key}.corrupt`, txt.slice(0, 20000));
    } catch { /* storage may be full */ }
  }

  _writeBackup(json) {
    try {
      localStorage.setItem(BACKUP_KEY, json);
    } catch { /* the main save is already safe */ }
  }

  save() {
    this.data.version = VERSION;
    this.data.profile.level = levelFromXp(this.data.profile.xp);
    const json = JSON.stringify(this.data);
    try {
      localStorage.setItem(KEY, json);
      this._writeBackup(json);
      this._dirty = false;
      this.saveFailed = false;
      return true;
    } catch (err) {
      // Storage may be full. Drop the backup copy and try the main save once more.
      try {
        localStorage.removeItem(BACKUP_KEY);
        localStorage.setItem(KEY, json);
        this._dirty = false;
        this.saveFailed = false;
        return true;
      } catch (err2) {
        console.warn('Could not write save.', err2 || err);
        this.saveFailed = true;
        return false;
      }
    }
  }

  tick(dt) {
    if (!this._dirty) return;
    this._flushTimer += dt;
    if (this._flushTimer > 2) { this._flushTimer = 0; this.save(); }
  }

  markDirty() { this._dirty = true; }

  get level() { return this.data.profile.level; }
  get xp() { return this.data.profile.xp; }
  get settings() { return this.data.settings; }
  get stats() { return this.data.stats; }
  get achievements() { return this.data.achievements; }

  /** Career stats for badges: saved across prestiges plus current-run stats. bestEndless is a max. */
  badgeStats() {
    const saved = this.data.badgeStats || {};
    const current = this.data.stats || {};
    const out = {};
    for (const key of BADGE_STAT_KEYS) {
      const a = Math.max(0, Number(saved[key]) || 0);
      const b = Math.max(0, Number(current[key]) || 0);
      out[key] = BADGE_MAX_STATS.has(key) ? Math.max(a, b) : a + b;
    }
    return out;
  }

  xpToNext() {
    if (this.level >= 100) return 0;
    return xpForLevel(this.level + 1) - this.xp;
  }

  /** Next locked survivor or monster, with the XP still needed to reach it. */
  nextUnlock() {
    const lvl = this.level;
    const all = [
      ...SURVIVORS.map((s) => ({ id: s.id, name: s.name, kind: 'survivor', unlock: s.unlock })),
      ...MONSTERS.map((m) => ({ id: m.id, name: m.name, kind: 'monster', unlock: m.unlock }))
    ].filter((x) => x.unlock > lvl);
    if (!all.length) return null;
    const level = Math.min(...all.map((x) => x.unlock));
    return { level, items: all.filter((x) => x.unlock === level), xp: Math.max(0, xpForLevel(level) - this.xp) };
  }

  addXp(amount) {
    const before = this.level;
    this.data.profile.xp += Math.max(0, Math.round(amount));
    this.data.profile.level = levelFromXp(this.data.profile.xp);
    const leveled = this.data.profile.level > before;
    this.refreshUnlocks();
    this.markDirty();
    return { leveled, level: this.data.profile.level };
  }

  addEchoes(amount) {
    this.data.currency.echoes = Math.max(0, (this.data.currency.echoes || 0) + amount);
    this.markDirty();
  }

  get research() { return Math.max(0, Number(this.researchBig.toNumber()) || 0); }

  /** Exact research balance as a Big value (keeps digits above 2^53). */
  get researchBig() {
    let b;
    try { b = Big.from(this.data.currency?.research ?? 0); } catch { b = Big.zero; }
    return b.sign < 0 ? Big.zero : b;
  }

  setResearchBig(value) {
    const b = Big.from(value);
    const next = b.sign < 0 ? Big.zero : b;
    this.data.currency.research = next.toStorage();
    // The research balance is never more than lifetime research. Lift the exact lifetime floor.
    const career = this.career;
    if (Big.compare(next, Big.from(career.research || 0)) > 0) {
      career.research = next.toStorage();
      this.data.career = career;
    }
    this.markDirty();
  }

  addResearch(amount) {
    let gain;
    try { gain = Big.from(amount).round(); } catch { gain = Big.zero; }
    if (gain.sign <= 0 || gain.isZero()) return 0;
    this.data.currency.research = this.researchBig.add(gain).toStorage();
    // Exact lifetime research: count every point ever banked or granted, even after it is spent or reset by prestige.
    const career = this.career;
    career.research = Big.from(career.research || 0).add(gain).toStorage();
    this.data.career = career;
    const asNum = gain.toNumber();
    // Badge stats stay in safe-number range. The exact lifetime total lives in career.research.
    const stat = Number.isSafeInteger(asNum) && asNum > 0 ? asNum : Number.MAX_SAFE_INTEGER;
    this.addStat('researchEarned', stat);
    this.markDirty();
    return stat;
  }

  /** Permanent x2 production doublers: 0..MAX_PRODUCTION_DOUBLERS. */
  get doublers() { return productionDoublers(this); }
  /** Echo cost of the next x2 production doubler, or null at the maximum. */
  doublerCost() { return doublerCostFor(this); }
  canBuyDoubler() { const cost = this.doublerCost(); return cost !== null && this.echoes >= cost; }
  /** Buy one permanent x2 doubler with echoes. Each one doubles all currency production. */
  buyDoubler() {
    if (!this.canBuyDoubler()) return false;
    const cost = this.doublerCost();
    if (!this.data.production) this.data.production = { doublers: 0 };
    this.data.currency.echoes = this.echoes - cost;
    this.data.production.doublers = Math.min(MAX_PRODUCTION_DOUBLERS, this.doublers + 1);
    this.markDirty();
    return true;
  }

  /** Lifetime career totals for the leaderboards (never reset by prestige). */
  get career() { return sanitizeCareer(this.data.career, {}); }

  careerStats() {
    const c = this.career;
    const lifetime = Big.from(c.cash).add(c.scrap).add(c.gold).add(c.electric);
    return {
      ...c,
      lifetime: lifetime.isZero() ? '0' : lifetime.toStorage(),
      highestPrestige: Math.max(c.highestPrestige, this.prestigeLevel)
    };
  }

  /** Add one finished run to the lifetime career totals. */
  addCareer(summary = {}) {
    const cur = this.career;
    const addBig = (a, b) => {
      let v;
      try { v = Big.from(b ?? 0); } catch { v = Big.zero; }
      if (v.sign < 0) v = Big.zero;
      return Big.from(a || 0).add(v).toStorage();
    };
    const next = {
      cash: addBig(cur.cash, summary.cash),
      scrap: addBig(cur.scrap, summary.scrap),
      gold: addBig(cur.gold, summary.gold),
      electric: addBig(cur.electric, summary.electric ?? summary.power),
      research: addBig(cur.research, summary.research),
      highestNight: Math.max(cur.highestNight, Math.floor(Number(summary.nights ?? summary.highestNight) || 0)),
      kills: cur.kills + Math.max(0, Math.floor(Number(summary.kills) || 0)),
      bossesKilled: cur.bossesKilled + Math.max(0, Math.floor(Number(summary.bossKills) || 0)),
      playSeconds: cur.playSeconds + Math.max(0, Math.floor(Number(summary.playSeconds) || 0)),
      highestPrestige: Math.max(cur.highestPrestige, Math.floor(Number(summary.prestige ?? summary.highestPrestige) || 0), this.prestigeLevel)
    };
    this.data.career = next;
    this.markDirty();
    return next;
  }

  /** Current skill tree rank for this prestige cycle (0..10). */
  skillTreeLevel(id) { return skillCount(this.data.skillTree, id); }

  /** Permanent base rank kept from Prestige 4+ skill trees. */
  skillBaseLevel(id) { return skillBaseCount(this.data.skillBase, id); }

  /** Total skill rank used for stats: permanent base plus the current skill tree. */
  skillLevel(id) { return this.skillBaseLevel(id) + this.skillTreeLevel(id); }

  /** Gladiator starting cash calculation. It never removes bank savings. */
  gladiatorStartBonus() { return gladiatorStartBonus(this); }

  /** Multiplier from a skill branch: 1 + level * perLevel. */
  skillMultiplier(id, perLevel) {
    return 1 + this.skillLevel(id) * perLevel;
  }

  skillSlotsTotal() {
    return SKILL_BRANCHES.reduce((sum, b) => sum + this.skillTreeLevel(b.id), 0);
  }

  skillBaseSlotsTotal() {
    return SKILL_BRANCHES.reduce((sum, b) => sum + this.skillBaseLevel(b.id), 0);
  }

  canUpgradeSkill(id) {
    return SKILL_BRANCHES.some((b) => b.id === id) && this.researchBig.cmp(SKILL_COST) >= 0;
  }

  /** Spend 100,000 research on the next slot of one branch. */
  upgradeSkill(id) {
    if (!this.canUpgradeSkill(id)) return false;
    this.data.skillTree[id] = this.skillTreeLevel(id) + 1;
    this.data.currency.research = this.researchBig.sub(SKILL_COST).toStorage();
    this.addStat('skillsBought', 1);
    this.checkAchievements();
    this.markDirty();
    return true;
  }

  get echoes() { return Math.max(0, Math.floor(Number(this.data.currency?.echoes) || 0)); }

  /** How many times a shop item is owned. Repeatable helpers count up to their max. */
  shopCount(id) {
    const item = SHOP_BY_ID[id];
    if (!item) return 0;
    const max = item.max || 1;
    const raw = Math.floor(Number(this.data.shop?.counts?.[id]) || 0);
    const legacy = this.data.shop?.owned?.includes(id) ? 1 : 0;
    return Math.max(0, Math.min(max, Math.max(raw, legacy)));
  }

  shopOwned(id) { return this.shopCount(id) > 0; }

  weaponOwned(weapon) {
    if (!weapon) return false;
    if (weapon.storyReward === 'hell') return this.storyHellUnlocked();
    if (weapon.prestigeReq) return this.prestigeLevel >= weapon.prestigeReq;
    return !weapon.shopItem || this.shopOwned(weapon.shopItem);
  }

  /* ------------------------ story difficulty rewards ------------------------ */

  /** True when Bram's Computer Station has been used: it grants every Story difficulty reward. */
  storyBramGranted() {
    return Boolean(this.data.expansion?.flags?.secretComputerUsed);
  }

  /** Easy Story reward: all campaigns including Wayne beaten on Easy, or Bram's Computer Station used. */
  storyEasyEarned() {
    return this.storyBramGranted() || storyDifficultyCleared(this.data.story, 'easy');
  }

  /** Novice Story reward: all campaigns including Wayne beaten on Novice, or Bram's Computer Station used. */
  storyNoviceEarned() {
    return this.storyBramGranted() || storyDifficultyCleared(this.data.story, 'novice');
  }

  /** Hell Story reward: all campaigns including Wayne beaten on Hell, or Bram's Computer Station used. */
  storyHellUnlocked() {
    return this.storyBramGranted() || storyDifficultyCleared(this.data.story, 'hell');
  }

  /**
   * Permanent stat multiplier for every character from Story difficulty rewards.
   * Buffs stack: Novice ×1.2 (+20%) and Hell ×11 (+1000%), so both give ×13.2.
   * Bram's Computer Station grants both.
   */
  storyStatMult() {
    let mult = 1;
    if (this.storyNoviceEarned()) mult *= STORY_NOVICE_STAT_MULT;
    if (this.storyHellUnlocked()) mult *= STORY_HELL_STAT_MULT;
    return mult;
  }

  /**
   * Grant Story difficulty achievements and rewards for finished difficulties.
   * Returns toast messages for new rewards. Safe to call many times.
   */
  syncStoryDifficultyRewards() {
    const msgs = [];
    const st = this.data.story;
    if (!st || typeof st !== 'object') return msgs;
    if (!st.rewards || typeof st.rewards !== 'object') st.rewards = { easy: false, novice: false, hell: false };
    const tiers = [
      ['easy', 'story_easy', this.storyEasyEarned(), null],
      ['novice', 'story_novice', this.storyNoviceEarned(), 'NOVICE REWARD: +20% permanent stats to all stats.'],
      ['hell', 'story_hell', this.storyHellUnlocked(), "HELL REWARD: Wayne's Revenge turret and pistol, and +1000% permanent stats to all stats. Story stat buffs stack (Novice +20% and Hell +1000% together give +1020%)."]
    ];
    let changed = false;
    for (const [tier, achId, earned, rewardMsg] of tiers) {
      if (!earned) continue;
      if (!this.data.achievements[achId]) {
        const got = this.achievement(achId);
        if (got) { msgs.push(`Achievement: ${got.name}`); changed = true; }
      }
      if (!st.rewards[tier]) {
        st.rewards[tier] = true;
        changed = true;
        if (rewardMsg) msgs.push(rewardMsg);
      }
    }
    if (changed) this.markDirty();
    return msgs;
  }

  /* ---------------------------- prestige ---------------------------- */

  get prestigeLevel() { return Math.max(0, Math.floor(Number(this.data.prestige?.level) || 0)); }

  /** True when the player has enough research for the next prestige. */
  canPrestige() { return this.research >= PRESTIGE_COST; }

  /**
   * Spend 10 trillion research and reset all normal progression.
   * Prestige level, ability mastery, unlocked mythic rewards, achievements and
   * badge progress remain. Normal stats reset after their badge progress is kept.
   */
  /**
   * Prestige 4 and above keeps skill tree ranks as permanent base stats before
   * the tree resets. Every later prestige can buy all ranks again on top of it.
   * Story progress, Story difficulty rewards (Hell buff), lore and rewards stay.
   */
  prestige() {
    if (!this.canPrestige()) return false;
    const old = this.data;
    const nextLevel = this.prestigeLevel + 1;
    const nextPrestige = sanitizePrestige({
      level: nextLevel,
      abilities: JSON.parse(JSON.stringify(old.prestige?.abilities || {}))
    });
    const mergedSkills = nextLevel >= SKILL_KEEP_PRESTIGE
      ? mergeSkillBase(old.skillBase, old.skillTree)
      : { base: sanitizeSkillBase({}), added: 0 };
    this.data = sanitize({
      prestige: nextPrestige,
      skillBase: mergedSkills.base,
      settings: old.settings,
      profile: { name: old.profile?.name || 'Survivor' },
      tutorialDone: old.tutorialDone,
      monsterGuideDone: old.monsterGuideDone,
      createdAt: old.createdAt,
      achievements: JSON.parse(JSON.stringify(old.achievements || {})),
      badgeStats: this.badgeStats(),
      production: JSON.parse(JSON.stringify(old.production || { doublers: 0 })),
      career: { ...(old.career || {}), highestPrestige: Math.max(Number(old.career?.highestPrestige) || 0, nextLevel) },
      story: JSON.parse(JSON.stringify(old.story || defaultStorySave())),
      expansion: JSON.parse(JSON.stringify(old.expansion || defaultExpansionSave())),
      // Astra purchases and points are permanent: prestige never resets them.
      astra: JSON.parse(JSON.stringify(old.astra || defaultAstraSave())),
      academyBase: JSON.parse(JSON.stringify(old.academyBase || {}))
    });
    this.refreshUnlocks();
    this.markDirty();
    this.save();
    return true;
  }

  prestigeShopMult() { return prestigeShopMult(this); }
  prestigeCharMult(survivorId) { return prestigeCharMult(this, survivorId); }
  prestigeMoneyMult() { return prestigeMoneyMult(this); }
  prestigeDamageMult(survivorId) { return prestigeDamageMult(this, survivorId); }
  prestigeDurationMult(abilityId) { return prestigeDurationMult(this, abilityId); }
  prestigeCooldownMult(abilityId) { return prestigeCooldownMult(this, abilityId); }

  prestigeAbilityLevel(abilityId, kind) { return abilityUpgradeLevel(this, abilityId, kind); }

  prestigeAbilityCost(abilityId, kind) {
    return prestigeUpgradeCost(this.prestigeAbilityLevel(abilityId, kind));
  }

  canUpgradePrestigeAbility(abilityId, kind) {
    if (!SURVIVOR_ABILITY_IDS.includes(abilityId)) return false;
    if (kind !== 'duration' && kind !== 'cooldown') return false;
    if (this.prestigeAbilityLevel(abilityId, kind) >= PRESTIGE_ABILITY_MAX) return false;
    return this.echoes >= this.prestigeAbilityCost(abilityId, kind);
  }

  /** Spend echoes on one permanent ability duration or cooldown level. */
  buyPrestigeAbilityUpgrade(abilityId, kind) {
    if (!this.canUpgradePrestigeAbility(abilityId, kind)) return false;
    const cost = this.prestigeAbilityCost(abilityId, kind);
    this.data.currency.echoes = this.echoes - cost;
    if (!this.data.prestige) this.data.prestige = sanitizePrestige({});
    if (!this.data.prestige.abilities) this.data.prestige.abilities = {};
    const tracks = this.data.prestige.abilities[abilityId] || { duration: 0, cooldown: 0 };
    tracks[kind] = Math.min(PRESTIGE_ABILITY_MAX, (Number(tracks[kind]) || 0) + 1);
    this.data.prestige.abilities[abilityId] = tracks;
    this.markDirty();
    return true;
  }

  canBuyShopItem(id) {
    const item = SHOP_BY_ID[id];
    if (!item) return false;
    const max = item.max || 1;
    return this.shopCount(id) < max && this.echoes >= item.cost;
  }

  /** Convert research points into echoes. Rounds down to whole 100s of research. */
  convertResearchToEchoes(researchAmount) {
    const want = Math.max(0, Math.floor(Number(researchAmount) || 0));
    const rate = Big.from(RESEARCH_PER_ECHO);
    const curve = this.researchBig;
    const maxSpend = curve.div(rate, 0).floor().mul(rate);
    const wantSpend = Big.from(Math.floor(want / RESEARCH_PER_ECHO) * RESEARCH_PER_ECHO);
    const spend = Big.min(wantSpend, maxSpend);
    if (spend.cmp(rate) < 0) return 0;
    const gain = spend.div(rate, 0).floor().toNumber();
    this.data.currency.research = curve.sub(spend).toStorage();
    this.data.currency.echoes = this.echoes + Math.max(0, Math.floor(Number(gain) || 0));
    this.markDirty();
    return Math.max(0, Math.floor(Number(gain) || 0));
  }

  /* ------------------------ Astra endgame progression ------------------------ */

  get astraPointsBig() { return astraPointsOf(this); }
  get astraKillsBig() { return astraKillsOf(this); }

  astraOwned(tree) { return astraOwnedList(this, tree); }

  astraHas(id) {
    const def = ASTRA_BY_ID[id];
    return Boolean(def && this.astraOwned(def.tree).includes(id));
  }

  astraStatus(id) { return astraStatusOf(this, id); }

  canBuyAstraAbility(id) { return canBuyAstra(this, id); }

  /** Permanently buy one Astra ability. Cannot buy twice, and never goes negative. */
  buyAstraAbility(id) {
    if (!this.canBuyAstraAbility(id)) return false;
    const def = ASTRA_BY_ID[id];
    const cost = astraCostBig(id);
    const next = this.astraPointsBig.sub(cost);
    if (next.sign < 0) return false;
    if (!this.data.astra) this.data.astra = defaultAstraSave();
    this.data.astra.points = next.toStorage();
    if (!this.data.astra.owned[def.tree].includes(id)) this.data.astra.owned[def.tree].push(id);
    this.addStat('skillsBought', 1);
    this.markDirty();
    this.save();
    return true;
  }

  /** Buy a whole number of Astra Points with research: 10 Googol research = 1 AP. */
  buyAstraPoints(points) {
    const gain = astraPointsForCurrency(astraCurrencyCost(points));
    if (gain.sign <= 0) return Big.zero;
    const cost = astraCurrencyCost(gain);
    if (this.researchBig.cmp(cost) < 0) return Big.zero;
    this.data.currency.research = this.researchBig.sub(cost).toStorage();
    grantAstraPoints(this, gain);
    this.addStat('skillsBought', 1);
    this.markDirty();
    return gain;
  }

  /** Convert as much research as possible into Astra Points. Leftover below 10 Googol stays. */
  convertResearchToAstra() {
    const gain = astraPointsForCurrency(this.researchBig);
    if (gain.sign <= 0) return Big.zero;
    const cost = astraCurrencyCost(gain);
    if (this.researchBig.cmp(cost) < 0) return Big.zero;
    this.data.currency.research = this.researchBig.sub(cost).toStorage();
    grantAstraPoints(this, gain);
    this.addStat('skillsBought', 1);
    this.markDirty();
    return gain;
  }

  addAstraPoints(amount) {
    const gain = grantAstraPoints(this, amount);
    if (gain.sign > 0) this.markDirty();
    return gain;
  }

  /** Spend echoes on one shop item or one more helper hire. */
  buyShopItem(id) {
    if (!this.canBuyShopItem(id)) return false;
    const item = SHOP_BY_ID[id];
    this.data.currency.echoes = this.echoes - item.cost;
    if (!this.data.shop) this.data.shop = { owned: [], counts: {} };
    if (!this.data.shop.counts) this.data.shop.counts = {};
    const next = this.shopCount(id) + 1;
    this.data.shop.counts[id] = next;
    if (!this.data.shop.owned.includes(id)) this.data.shop.owned.push(id);
    this.markDirty();
    return true;
  }

  setLastRun(resources = {}) {
    this.data.lastRun = {
      cash: bigPlain(resources.cash),
      scrap: bigPlain(resources.scrap),
      power: bigPlain(resources.power),
      gold: bigPlain(resources.gold)
    };
    this.markDirty();
  }

  /** Currency kept from the last run: 5% per Bank slot (0% to 50%). Keeps exact Big digits. */
  carryCurrency() {
    const pct = Math.min(0.5, 0.05 * this.skillLevel('banking') + this.achievementBuff('bank'));
    const last = this.data.lastRun || {};
    const keep = (v) => {
      let b;
      try { b = Big.from(v ?? 0); } catch { b = Big.zero; }
      if (b.sign <= 0 || !(pct > 0)) return 0;
      return bigPlain(b.mul(Big.from(pct)).floor());
    };
    return {
      pct,
      cash: keep(last.cash),
      scrap: keep(last.scrap),
      power: keep(last.power),
      gold: keep(last.gold)
    };
  }

  refreshUnlocks() {
    const lvl = this.level;
    const surv = new Set([
      ...SURVIVORS.filter((s) => s.unlock <= lvl).map((s) => s.id),
      ...this.data.unlocks.survivors
    ]);
    const mons = new Set([
      ...MONSTERS.filter((m) => m.unlock <= lvl).map((m) => m.id),
      ...this.data.unlocks.monsters
    ]);
    this.data.unlocks.survivors = [...surv];
    this.data.unlocks.monsters = [...mons];
  }

  isUnlocked(kind, id) {
    const list = kind === 'survivor' ? this.data.unlocks.survivors : this.data.unlocks.monsters;
    return list.includes(id);
  }

  /** True once a special unlock such as the Genie Bottle is earned. */
  specialUnlocked(id) {
    return Array.isArray(this.data.unlocks.special) && this.data.unlocks.special.includes(id);
  }

  unlock(kind, id) {
    const key = kind === 'survivor' ? 'survivors' : 'monsters';
    if (!this.data.unlocks[key].includes(id)) {
      this.data.unlocks[key].push(id);
      this.markDirty();
      return true;
    }
    return false;
  }

  select(kind, id) {
    if (kind === 'survivor') this.data.selected.survivor = id;
    if (kind === 'monster') this.data.selected.monster = id;
    if (kind === 'map') this.data.selected.map = id;
    this.markDirty();
  }

  /** Save an appearance variant for a survivor or monster. Pass 'default' or null to clear it. */
  setLook(kind, charId, lookId) {
    const k = kind === 'monster' ? 'monster' : 'survivor';
    if (!this.data.selected.looks) this.data.selected.looks = { survivor: {}, monster: {} };
    if (!this.data.selected.looks[k]) this.data.selected.looks[k] = {};
    if (lookFor(lookId)) this.data.selected.looks[k][charId] = lookId;
    else delete this.data.selected.looks[k][charId];
    this.markDirty();
  }

  getLook(kind, charId) {
    const k = kind === 'monster' ? 'monster' : 'survivor';
    const id = this.data.selected?.looks?.[k]?.[charId];
    return lookFor(id) ? id : null;
  }

  /** Choose the visual map skin (see MapThemes.js); 'classic' keeps default rooms. */
  setMapTheme(id) {
    this.data.settings.mapTheme = validThemeId(id) ? id : 'classic';
    this.markDirty();
  }

  /** Total active buff value from unlocked achievements for one key. */
  achievementBuff(key) {
    let sum = 0;
    for (const a of ACHIEVEMENTS) {
      if (!this.data.achievements[a.id] || !a.buff) continue;
      sum += Number(a.buff[key]) || 0;
    }
    return sum;
  }

  /** Aggregated active achievement buffs for display. */
  achievementBuffs() {
    const out = [];
    for (const key of Object.keys(BUFF_LABELS)) {
      const value = this.achievementBuff(key);
      if (value > 0) out.push({ key, label: BUFF_LABELS[key], value });
    }
    return out;
  }

  /** Unlock every stat-based achievement whose goal is met. Returns new ones. */
  checkAchievements() {
    const unlocked = [];
    for (const a of ACHIEVEMENTS) {
      if (!a.stat || a.special || this.data.achievements[a.id]) continue;
      if ((Number(this.data.stats?.[a.stat]) || 0) >= a.goal) {
        const got = this.achievement(a.id);
        if (got) unlocked.push(got);
      }
    }
    return unlocked;
  }

  achievement(id) {
    if (!ACHIEVEMENTS.some((a) => a.id === id)) return null;
    if (this.data.achievements[id]) return null;
    this.data.achievements[id] = Date.now();
    // Achievements give account XP and a permanent buff.
    this.data.profile.xp += 75;
    this.data.profile.level = levelFromXp(this.data.profile.xp);
    this.refreshUnlocks();
    this.markDirty();
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (a?.unlocks && !this.data.unlocks.special.includes(a.unlocks)) {
      this.data.unlocks.special.push(a.unlocks);
      this.markDirty();
    }
    return a;
  }

  achievementList() {
    return ACHIEVEMENTS.map((a) => ({ ...a, unlocked: Boolean(this.data.achievements[a.id]) }));
  }

  addStat(key, value = 1) {
    this.data.stats[key] = (this.data.stats[key] || 0) + value;
    this.markDirty();
  }

  /** Local balance data: the last 20 runs, capped to keep the save small. */
  addReport(report) {
    this.data.reports = [...(this.data.reports || []), report].slice(-20);
    this.markDirty();
  }

  exportJSON() {
    return JSON.stringify(this.data, null, 1);
  }

  importJSON(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid save file');
    const prevAstra = sanitizeAstra(this.data?.astra);
    this.data = sanitize(parsed);
    // Purchased Astra abilities can never be lost during a save import or sync.
    this.data.astra = mergeAstra(prevAstra, this.data.astra);
    this.save();
    this.refreshUnlocks();
    return this.data;
  }

  setSetting(key, value) {
    this.data.settings[key] = value;
    this.markDirty();
  }

  async syncCloud() {
    return this.cloud;
  }
}
