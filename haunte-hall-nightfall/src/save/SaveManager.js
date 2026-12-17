/**
 * Persistent profile: account XP, levels, unlocks, achievements, settings.
 * Local saves are validated and repaired. Cloud save is a clearly marked stub.
 */
import { ACHIEVEMENTS, SURVIVORS, MONSTERS, DIFFICULTIES } from '../data/content.js';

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
    reduceMotion: prefersReducedMotion(),
    music: 0.55,
    sfx: 0.8,
    invertY: false,
    haptics: true,
    leftHanded: false,
    bigHud: false,
    captions: true,
    controller: true,
    showFps: false,
    usageStats: false,
    difficulty: 'standard',
    keys: { interact: 'KeyE', attack: 'Space', build: 'KeyB', hide: 'KeyH', pause: 'Escape' }
  };
}

function defaults() {
  return {
    version: VERSION,
    profile: { name: 'Survivor', xp: 0, level: 1 },
    currency: { echoes: 0 },
    unlocks: { survivors: ['mara', 'ellis', 'ivo'], monsters: ['stalker', 'brute'] },
    selected: { survivor: 'mara', monster: 'stalker', map: 'blackwood' },
    stats: {
      matches: 0, wins: 0, losses: 0, monsterWins: 0, nights: 0, kills: 0,
      built: 0, repairs: 0, scraps: 0, bestNight: 0, bestEndless: 0, playSeconds: 0
    },
    achievements: {},
    settings: defaultSettings(),
    reports: [],
    daily: { date: '', best: 0 },
    weekly: { week: '', best: 0, scenarioId: '' },
    raidLayout: null,
    tutorialDone: false,
    monsterGuideDone: false,
    challenges: {},
    createdAt: Date.now()
  };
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
  out.unlocks = {
    survivors: Array.isArray(raw.unlocks?.survivors) ? raw.unlocks.survivors.filter((id) => SURVIVORS.some((s) => s.id === id)) : base.unlocks.survivors,
    monsters: Array.isArray(raw.unlocks?.monsters) ? raw.unlocks.monsters.filter((id) => MONSTERS.some((m) => m.id === id)) : base.unlocks.monsters
  };
  out.stats = { ...base.stats, ...(raw.stats || {}) };
  out.achievements = raw.achievements && typeof raw.achievements === 'object' ? raw.achievements : {};
  out.settings = { ...base.settings, ...(raw.settings || {}) };
  out.settings.keys = { ...base.settings.keys, ...(raw.settings?.keys || {}) };
  out.settings.usageStats = Boolean(raw.settings?.usageStats);
  if (!DIFFICULTIES[out.settings.difficulty]) out.settings.difficulty = 'standard';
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

  achievement(id) {
    if (!ACHIEVEMENTS.some((a) => a.id === id)) return null;
    if (this.data.achievements[id]) return null;
    this.data.achievements[id] = Date.now();
    // Achievements give account XP, never match power.
    this.data.profile.xp += 75;
    this.data.profile.level = levelFromXp(this.data.profile.xp);
    this.refreshUnlocks();
    this.markDirty();
    const a = ACHIEVEMENTS.find((x) => x.id === id);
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
    this.data = sanitize(parsed);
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
