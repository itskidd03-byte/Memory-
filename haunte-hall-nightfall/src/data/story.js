/**
 * story.js — Story Mode rules, scaling, bosses, unlocks and save sanitising.
 * Ten survivor campaigns (5 chapters x 10 waves) unlock in a fixed order.
 * Completing Kestrel unlocks Wayne's ten-night cursed campaign.
 */
import { MONSTERS, SURVIVORS } from './content.js';
import { STORY_CAMPAIGNS } from './storyCampaigns.js';
import { HAUNTED_HUNTERS, STORY_CAMPAIGN_HUNTERS, STORY_FALLBACK_HUNTERS } from './hauntedLore.js';
import { defaultChapter6Save, sanitizeChapter6, chapter6Unlocked } from './chapter6.js';

export { STORY_CAMPAIGNS };
export { chapter6Unlocked };
export { HAUNTED_HUNTERS, STORY_CAMPAIGN_HUNTERS };
export const STORY_SURVIVORS = ['mara', 'ellis', 'ivo', 'sable', 'juno', 'theo', 'vera', 'bram', 'nia', 'kestrel'];
export const STORY_ORDER = [...STORY_SURVIVORS, 'wayne'];
export const STORY_COMPANIONS = ['shawn', 'tiff', 'jess'];
export const STORY_CHAPTERS = 5;
export const STORY_WAVES_PER_CHAPTER = 10;
export const STORY_TOTAL_WAVES = STORY_CHAPTERS * STORY_WAVES_PER_CHAPTER;
export const STORY_WAYNE_NIGHTS = 10;
export const STORY_PREP_SECONDS = 20;
export const STORY_ZOMBIE_STEP = 1.5;
export const STORY_DAMAGE_STEP = 1.2;
export const STORY_CHAPTER_MAPS = ['blackwood', 'hollowcreek', 'ashwood', 'chapel', 'blackwood'];
/** Fallback chapter pairs (used by Boss Rush, Expedition and Wayne's nights). */
export const STORY_CHAPTER_BOSSES = STORY_FALLBACK_HUNTERS.map((hid) => {
  const h = HAUNTED_HUNTERS[hid];
  return { mini: [`Echo of ${h.name}`, h.base, 'mini'], boss: [h.name, h.base, 'boss'] };
});
export const WAYNE_NODE_TITLES = ['First Cursed Node', 'Second Cursed Node', 'Third Cursed Node'];
export const STORY_ABILITY_IDS = ['guardian', 'convert'];
export const STORY_ABILITY_INFO = {
  guardian: { name: 'Guardian', cooldown: 45, desc: 'Jess shields Wayne and his cursed nodes from all damage for 8s.' },
  convert: { name: 'Convert', cooldown: 18, desc: 'Turn the nearest survivor NPC within 9 m into a cursed monster.' }
};

const cloneMonster = (id) => {
  const base = MONSTERS.find((m) => m.id === id) || MONSTERS[0];
  return JSON.parse(JSON.stringify(base));
};

/** Build one named mini-monster or boss definition from a base monster. */
export function makeStoryBoss(baseId, name, kind = 'boss', chapter = 1, extras = {}) {
  const def = cloneMonster(baseId);
  const isBoss = kind === 'boss';
  const hpMult = extras.hpMult ?? (isBoss ? 3.2 : 1.7);
  const dmgMult = extras.dmgMult ?? (isBoss ? 1.55 : 1.25);
  def.id = extras.hunterId ? `story_${baseId}_${extras.hunterId}_${kind}_${chapter}` : `story_${baseId}_${kind}_${chapter}`;
  def.name = name;
  def.role = isBoss ? 'Chapter Boss' : 'Mini-Monster';
  def.unlock = 1;
  def.storyKind = kind;
  def.storyChapter = chapter;
  def.isBoss = isBoss;
  def.isMini = !isBoss;
  def.desc = isBoss ? `${name} guards the end of chapter ${chapter}.` : `${name} hunts alongside the zombies at the end of chapter ${chapter}.`;
  def.stats = {
    ...def.stats,
    hp: Math.max(1, Math.round((def.stats.hp || 100) * hpMult)),
    damage: Math.max(1, Math.round((def.stats.damage || 10) * dmgMult)),
    doorDamage: Math.max(1, Math.round((def.stats.doorDamage || 15) * (isBoss ? 1.3 : 1.1))),
    scale: (def.stats.scale || 1) * (isBoss ? 1.16 : 1.04)
  };
  def.abilities = Array.isArray(def.abilities) ? def.abilities : [];
  def.colors = { ...(def.colors || {}), glow: extras.glow || (isBoss ? '#ff5a2a' : '#c78bff') };
  return def;
}

/** The hunter from Wayne's punishment roster assigned to a chapter. */
export function storyHunterFor(chapter = 1, campaignId = null) {
  const ch = Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(chapter) || 1)));
  const seq = campaignId ? STORY_CAMPAIGN_HUNTERS[campaignId] : null;
  const hid = seq ? seq[ch - 1] : STORY_FALLBACK_HUNTERS[ch - 1];
  return HAUNTED_HUNTERS[hid] || HAUNTED_HUNTERS.ellis;
}

/** A single named hunter boss for Boss Rush, with no chapter scaling or campaign link. */
export function storyHunterBoss(hunterId = 'ellis') {
  const hunter = HAUNTED_HUNTERS[hunterId] || HAUNTED_HUNTERS.ellis;
  const boss = makeStoryBoss(hunter.base, hunter.name, 'boss', 1, { hunterId: hunter.id });
  boss.hunterId = hunter.id;
  boss.hunts = hunter.target;
  boss.isHunter = true;
  boss.madeFrom = hunter.madeFrom;
  boss.desc = `${hunter.desc} It hunts ${hunter.target}. It was made from a civilian (${hunter.madeFrom}), not from ${hunter.target}.`;
  return { boss, hunter, hunterId: hunter.id };
}

/**
 * Mini-monster and boss definitions for one story chapter.
 * Each campaign chapter boss is a hunter from Wayne's punishment roster:
 * a civilian reshaped into the image of a coworker to find that coworker.
 * The real coworker is never turned into the monster.
 */
export function storyBossPair(chapter = 1, campaignId = null) {
  const ch = Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(chapter) || 1)));
  const hunter = storyHunterFor(ch, campaignId);
  const mini = makeStoryBoss(hunter.base, `Echo of ${hunter.name}`, 'mini', ch, { hunterId: hunter.id });
  const boss = makeStoryBoss(hunter.base, hunter.name, 'boss', ch, { hunterId: hunter.id });
  mini.hunterId = hunter.id; mini.hunts = hunter.target; mini.isHunterEcho = true;
  boss.hunterId = hunter.id; boss.hunts = hunter.target; boss.isHunter = true;
  boss.madeFrom = hunter.madeFrom;
  boss.desc = `${hunter.desc} It hunts ${hunter.target}. It was made from a civilian (${hunter.madeFrom}), not from ${hunter.target}.`;
  mini.desc = `A lesser echo of ${hunter.name}, shaped from a civilian to corner ${hunter.target}.`;
  if (ch > 1) {
    const mult = 1 + (ch - 1) * 0.35;
    for (const def of [mini, boss]) {
      def.stats.hp = Math.round(def.stats.hp * mult);
      def.stats.damage = Math.round(def.stats.damage * (1 + (ch - 1) * 0.18));
    }
  }
  return { mini, boss, hunter, hunterId: hunter.id };
}

export function storyCampaignDef(id) {
  return STORY_CAMPAIGNS[id] || null;
}

export function storySurvivorDef(id) {
  return SURVIVORS.find((s) => s.id === id) || STORY_CAMPAIGNS[id] || SURVIVORS[0];
}

/** Global wave number across a 50-wave survivor campaign (1..50). */
export function storyGlobalWave(chapter = 1, wave = 1) {
  const ch = Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(chapter) || 1)));
  const w = Math.max(1, Math.min(STORY_WAVES_PER_CHAPTER, Math.floor(Number(wave) || 1)));
  return (ch - 1) * STORY_WAVES_PER_CHAPTER + w;
}

/** The requested per-wave buff: health ×1.5 and damage ×1.2 every wave. */
export function storyWaveScale(globalWave = 1) {
  const g = Math.max(1, Math.floor(Number(globalWave) || 1));
  return { globalWave: g, hp: Math.pow(STORY_ZOMBIE_STEP, g - 1), damage: Math.pow(STORY_DAMAGE_STEP, g - 1) };
}

/** Selectable Story Mode difficulties. Hell is the classic per-wave scaling. */
export const STORY_DIFFICULTIES = {
  easy: { id: 'easy', name: 'Easy', desc: 'Enemies gain +25% health and damage at the start of each chapter. Wayne: every 2 nights. Reward: an achievement after every campaign is complete on Easy.' },
  novice: { id: 'novice', name: 'Novice', desc: 'Enemies gain +25% health and damage at wave 5 and wave 10 of each chapter (twice per chapter). Reward: an achievement and +20% permanent stats to all stats after every campaign is complete on Novice.' },
  hell: { id: 'hell', name: 'Hell', desc: 'Enemies gain +50% health and +20% damage every wave, the classic Story scaling. Reward: an achievement, the Wayne\'s Revenge mythic turret and pistol, and +1000% permanent stats to all stats after every campaign is complete on Hell.' }
};
export const STORY_DIFFICULTY_IDS = ['easy', 'novice', 'hell'];

/** Unknown or missing difficulty ids fall back to Hell (the old Story scaling). */
export function storyDifficultyId(id) {
  return STORY_DIFFICULTY_IDS.includes(id) ? id : 'hell';
}

/**
 * Enemy health and damage multiplier for one Story wave on the chosen difficulty.
 * Easy: +25% health and damage each chapter (Wayne: every 2 nights).
 * Novice: +25% health and damage on wave 5 and wave 10 of each chapter.
 * Hell: +50% health and +20% damage every wave (storyWaveScale).
 */
export function storyDifficultyScale(difficulty = 'hell', chapter = 1, wave = 1, globalWave = null, isWayne = false) {
  const diff = storyDifficultyId(difficulty);
  const ch = Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(chapter) || 1)));
  const w = Math.max(1, Math.min(STORY_WAVES_PER_CHAPTER, Math.floor(Number(wave) || 1)));
  const g = Math.max(1, Math.floor(Number(globalWave ?? (isWayne ? w : storyGlobalWave(ch, w))) || 1));
  if (diff === 'hell') {
    const s = storyWaveScale(g);
    return { difficulty: diff, globalWave: g, hp: s.hp, damage: s.damage };
  }
  // Novice steps on wave 5 and wave 10 of each chapter (w = 1..10).
  const steps = diff === 'easy' ? (isWayne ? Math.floor((w - 1) / 2) : ch - 1) : Math.floor(w / 5);
  const mult = Math.pow(1.25, steps);
  return { difficulty: diff, globalWave: g, hp: mult, damage: mult };
}

/** Count of campaigns fully beaten on one difficulty (0..11, Wayne included). */
export function storyDifficultyClearedCount(story, difficulty = 'hell') {
  const diff = storyDifficultyId(difficulty);
  return STORY_ORDER.filter((id) => Boolean(story?.campaigns?.[id]?.difficulties?.[diff])).length;
}

/** True only when all 5 chapters of every survivor campaign and Wayne's campaign are beaten on this difficulty. */
export function storyDifficultyCleared(story, difficulty = 'hell') {
  return storyDifficultyClearedCount(story, difficulty) >= STORY_ORDER.length;
}

/** Zombies spawn on every wave, including mini-monster and boss waves. */
export function storyZombieCount(chapter = 1, wave = 1, isWayne = false, night = 1) {
  if (isWayne) return Math.min(30, 4 + Math.max(1, Math.floor(Number(night) || 1)) * 2);
  const ch = Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(chapter) || 1)));
  const w = Math.max(1, Math.min(STORY_WAVES_PER_CHAPTER, Math.floor(Number(wave) || 1)));
  return Math.min(18, 3 + ch + Math.floor((w - 1) / 2));
}

/** Which named monsters join a survivor campaign wave. Wave 9 = mini, wave 10 = boss. */
export function storyWaveMonsters(chapter = 1, wave = 1, campaignId = null) {
  const ch = Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(chapter) || 1)));
  const w = Math.max(1, Math.min(STORY_WAVES_PER_CHAPTER, Math.floor(Number(wave) || 1)));
  const pair = storyBossPair(ch, campaignId);
  if (w === 9) return [{ def: pair.mini, kind: 'mini' }];
  if (w === 10) return [{ def: pair.boss, kind: 'boss' }];
  return [];
}

/** Wayne's ten-night roster: chapters are added one at a time and never removed. */
export function storyWayneMonsters(night = 1) {
  const n = Math.max(1, Math.min(STORY_WAYNE_NIGHTS, Math.floor(Number(night) || 1)));
  if (n <= 1) return [];
  const chapters = n >= 6 ? 5 : n - 1;
  const out = [];
  for (let c = 1; c <= chapters; c++) {
    const pair = storyBossPair(c);
    out.push({ def: pair.mini, kind: 'mini' }, { def: pair.boss, kind: 'boss' });
  }
  return out;
}

/** Node count: 1 on night 1, 2 on night 2, then 3 forever. */
export function storyNodeCountForWayneNight(night = 1) {
  const n = Math.max(1, Math.floor(Number(night) || 1));
  if (n <= 1) return 1;
  if (n === 2) return 2;
  return 3;
}

/** Enemy Wayne node count in survivor campaigns: chapter 1 = 1, chapter 2 = 2, then 3. */
export function storyNodeCountForChapter(chapter = 1) {
  const ch = Math.max(1, Math.floor(Number(chapter) || 1));
  if (ch <= 1) return 1;
  if (ch === 2) return 2;
  return 3;
}

/** How much of Wayne's life one destroyed node removes. One node on night 1 takes all of it. */
export function storyNodeShare(nodeCount = 1) {
  const n = Math.max(1, Math.floor(Number(nodeCount) || 1));
  return 1 / n;
}

/** Number of survivor raiders attacking Wayne's nodes on each night. */
export function storyRaiderCount(night = 1, alert = 0) {
  const n = Math.max(1, Math.floor(Number(night) || 1));
  const a = Math.max(0, Math.min(5, Math.floor(Number(alert) || 0)));
  return Math.min(8, 1 + Math.floor(n / 2) + Math.ceil(a / 2));
}

/** Alert gained after Wayne survives a night. Capped at 5. */
export function nextWayneAlert(alert = 0) {
  return Math.min(5, Math.max(0, Math.floor(Number(alert) || 0)) + 1);
}

/** Wave note shown when a survivor campaign wave ends. */
export function storyWaveNote(campaignId, chapter = 1, wave = 1) {
  const camp = STORY_CAMPAIGNS[campaignId];
  const ch = Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(chapter) || 1)));
  const w = Math.max(1, Math.min(STORY_WAVES_PER_CHAPTER, Math.floor(Number(wave) || 1)));
  if (!camp) return { title: 'Story note', text: '', chapterTitle: '', campaignName: '' };
  if (camp.isWayne) {
    const n = Math.max(1, Math.min(STORY_WAYNE_NIGHTS, Math.floor(Number(wave) || 1)));
    const night = camp.nights[n - 1];
    return {
      campaignId, campaignName: camp.name, chapterTitle: `Night ${n}: ${night.title}`,
      chapter: n, wave: 1, title: `Night ${n} — ${night.title}`,
      text: n >= STORY_WAYNE_NIGHTS ? night.reveal : night.clue,
      reveal: n >= STORY_WAYNE_NIGHTS ? night.reveal : '',
      chapterCompleted: n >= STORY_WAYNE_NIGHTS, campaignCompleted: n >= STORY_WAYNE_NIGHTS
    };
  }
  const c = camp.chapters[ch - 1];
  const clues = c.clues || [];
  if (w >= STORY_WAVES_PER_CHAPTER) {
    return {
      campaignId, campaignName: camp.name, chapterTitle: c.title, chapter: ch, wave: w,
      title: `Chapter ${ch} Revealed — ${c.title}`, text: c.reveal, reveal: c.reveal,
      chapterCompleted: true, campaignCompleted: ch >= STORY_CHAPTERS
    };
  }
  const clue = clues[(w - 1) % Math.max(1, clues.length)] || c.summary;
  if (w === 9) {
    const pair = storyBossPair(ch, campaignId);
    return {
      campaignId, campaignName: camp.name, chapterTitle: c.title, chapter: ch, wave: w,
      title: `${camp.name} · Chapter ${ch}, Wave 9 — Mini-Monster`,
      text: `${clues[clues.length - 1] || c.summary} A mini-monster joins the zombies: ${pair.mini.name} stalks the halls.`,
      reveal: '', chapterCompleted: false, campaignCompleted: false
    };
  }
  return {
    campaignId, campaignName: camp.name, chapterTitle: c.title, chapter: ch, wave: w,
    title: `${camp.name} · Chapter ${ch}, Wave ${w}`, text: clue, reveal: '',
    chapterCompleted: w >= STORY_WAVES_PER_CHAPTER, campaignCompleted: false
  };
}

/** Boss schedule note for HUD. */
export function storyBossForWave({ isWayne = false, chapter = 1, wave = 1, night = 1, campaignId = null } = {}) {
  if (isWayne) {
    const list = storyWayneMonsters(night);
    const bosses = list.filter((x) => x.kind === 'boss').map((x) => x.def);
    return bosses[0] || null;
  }
  return storyWaveMonsters(chapter, wave, campaignId).find((x) => x.kind === 'boss')?.def || null;
}

/* ============================== saved story progress ============================== */

const clampChapter = (v) => Math.max(1, Math.min(STORY_CHAPTERS, Math.floor(Number(v) || 1)));
const clampWave = (v) => Math.max(1, Math.min(STORY_WAVES_PER_CHAPTER, Math.floor(Number(v) || 1)));

function blankCampaign() {
  const chapters = {};
  for (let c = 1; c <= STORY_CHAPTERS; c++) chapters[c] = { chapter: c, cleared: 0, completed: false };
  return { completed: false, chapters, notesSeen: 0, bestWave: 0, difficulties: { easy: false, novice: false, hell: false } };
}

export function defaultStorySave() {
  const campaigns = {};
  for (const id of STORY_ORDER) campaigns[id] = blankCampaign();
  return {
    version: 1,
    current: null,
    difficulty: 'hell',
    rewards: { easy: false, novice: false, hell: false },
    campaigns,
    completedCampaigns: 0,
    discoveries: [],
    wayne: { claimedRooms: [], nodesBest: 0, alert: 0, conversions: 0, guardianUses: 0, conversionTier: 0 },
    companions: { shawn: false, tiff: false, jess: false },
    finalCompleted: false,
    chapter6: defaultChapter6Save(),
    lastNote: null
  };
}

/** Repair saved Story Mode progress. Unknown fields are dropped and values clamped. */
export function sanitizeStory(raw) {
  const base = defaultStorySave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = { ...base, version: 1 };
  const rawCampaigns = raw.campaigns && typeof raw.campaigns === 'object' ? raw.campaigns : {};
  for (const id of STORY_ORDER) {
    const r = rawCampaigns[id] && typeof rawCampaigns[id] === 'object' ? rawCampaigns[id] : {};
    const c = blankCampaign();
    c.completed = Boolean(r.completed);
    c.notesSeen = Math.max(0, Math.floor(Number(r.notesSeen) || 0));
    c.bestWave = Math.max(0, Math.floor(Number(r.bestWave) || 0));
    // Old saves did not store a difficulty: a campaign completed before difficulties existed counts as beaten on Hell.
    const hasDiff = Boolean(r.difficulties && typeof r.difficulties === 'object');
    const rd = hasDiff ? r.difficulties : {};
    c.difficulties = { easy: Boolean(rd.easy), novice: Boolean(rd.novice), hell: Boolean(rd.hell) || (c.completed && !hasDiff) };
    const rc = r.chapters && typeof r.chapters === 'object' ? r.chapters : {};
    for (let k = 1; k <= STORY_CHAPTERS; k++) {
      const ch = rc[k] && typeof rc[k] === 'object' ? rc[k] : {};
      c.chapters[k] = {
        chapter: k,
        cleared: Math.max(0, Math.min(STORY_WAVES_PER_CHAPTER, Math.floor(Number(ch.cleared) || 0))),
        completed: Boolean(ch.completed)
      };
    }
    out.campaigns[id] = c;
  }
  const disc = Array.isArray(raw.discoveries) ? raw.discoveries : [];
  out.discoveries = disc.filter((d) => d && typeof d === 'object' && STORY_CAMPAIGNS[d.campaignId] && typeof d.text === 'string')
    .slice(-600).map((d) => ({
      campaignId: d.campaignId,
      chapter: clampChapter(d.chapter),
      wave: clampWave(d.wave),
      title: String(d.title || '').slice(0, 120),
      text: String(d.text).slice(0, 500),
      at: Math.max(0, Number(d.at) || 0)
    }));
  const w = raw.wayne && typeof raw.wayne === 'object' ? raw.wayne : {};
  out.wayne = {
    claimedRooms: Array.isArray(w.claimedRooms) ? [...new Set(w.claimedRooms.filter((x) => Number.isInteger(x) && x >= 0 && x < 40))].slice(0, 12) : [],
    nodesBest: Math.max(0, Math.min(3, Math.floor(Number(w.nodesBest) || 0))),
    alert: Math.max(0, Math.min(5, Math.floor(Number(w.alert) || 0))),
    conversions: Math.max(0, Math.floor(Number(w.conversions) || 0)),
    guardianUses: Math.max(0, Math.floor(Number(w.guardianUses) || 0)),
    conversionTier: Math.max(0, Math.min(3, Math.floor(Number(w.conversionTier) || 0)))
  };
  const comp = raw.companions && typeof raw.companions === 'object' ? raw.companions : {};
  const wayneDone = Boolean(out.campaigns.wayne.completed);
  out.companions = {
    shawn: wayneDone && Boolean(comp.shawn),
    tiff: wayneDone && Boolean(comp.tiff),
    jess: wayneDone && Boolean(comp.jess)
  };
  out.finalCompleted = Boolean(out.finalCompleted || wayneDone);
  // Secret Chapter 6: progress is repaired, but completion and targets need Wayne's campaign done.
  out.chapter6 = sanitizeChapter6(raw.chapter6, wayneDone);
  out.difficulty = storyDifficultyId(raw.difficulty);
  const rw = raw.rewards && typeof raw.rewards === 'object' ? raw.rewards : {};
  out.rewards = { easy: Boolean(rw.easy), novice: Boolean(rw.novice), hell: Boolean(rw.hell) };
  if (raw.current && STORY_CAMPAIGNS[raw.current.campaignId]) {
    out.current = {
      campaignId: raw.current.campaignId,
      chapter: clampChapter(raw.current.chapter),
      wave: clampWave(raw.current.wave),
      difficulty: storyDifficultyId(raw.current.difficulty ?? out.difficulty)
    };
  }
  out.completedCampaigns = STORY_ORDER.filter((id) => out.campaigns[id].completed).length;
  out.lastNote = raw.lastNote && typeof raw.lastNote === 'object' ? {
    campaignId: STORY_CAMPAIGNS[raw.lastNote.campaignId] ? raw.lastNote.campaignId : null,
    title: String(raw.lastNote.title || '').slice(0, 140),
    text: String(raw.lastNote.text || '').slice(0, 600),
    chapter: clampChapter(raw.lastNote.chapter),
    wave: clampWave(raw.lastNote.wave)
  } : null;
  if (!out.lastNote?.campaignId) out.lastNote = null;
  return out;
}

/** Campaigns unlocked by strict sequential completion. Index 0 is always unlocked. */
export function storyUnlockedIds(story) {
  const out = [STORY_ORDER[0]];
  for (let i = 1; i < STORY_ORDER.length; i++) {
    const prev = STORY_ORDER[i - 1];
    if (story?.campaigns?.[prev]?.completed) out.push(STORY_ORDER[i]);
    else break;
  }
  return out;
}

export function storyCampaignUnlocked(story, id) {
  return storyUnlockedIds(story).includes(id);
}

export function storyRequiredPrevious(id) {
  const i = STORY_ORDER.indexOf(id);
  if (i <= 0) return null;
  return STORY_ORDER[i - 1];
}

/** A chapter is open when it is chapter 1 or the chapter before it is complete. */
export function storyChapterOpen(story, id, chapter) {
  if (!storyCampaignUnlocked(story, id)) return false;
  const ch = clampChapter(chapter);
  if (ch === 1) return true;
  const prog = story.campaigns?.[id];
  if (story?.campaigns?.[id]?.completed) return true;
  return Boolean(prog?.chapters?.[ch - 1]?.completed);
}

/** Chapters the player can pick for one campaign. */
export function storyOpenChapters(story, id) {
  const out = [];
  for (let c = 1; c <= STORY_CHAPTERS; c++) if (storyChapterOpen(story, id, c)) out.push(c);
  return out;
}

/** Companions unlock only after Wayne's full campaign is complete. */
export function storyCompanionsUnlocked(story) {
  const done = Boolean(story?.campaigns?.wayne?.completed);
  return STORY_COMPANIONS.filter((id) => done && Boolean(story?.companions?.[id]));
}

/** Choose the Story difficulty (Easy, Novice or Hell). */
export function storySetDifficulty(story, difficulty) {
  if (!story) return 'hell';
  const diff = storyDifficultyId(difficulty);
  story.difficulty = diff;
  if (story.current) story.current.difficulty = diff;
  return diff;
}

/** Choose a campaign/chapter/wave and difficulty and save it as the current story position. */
export function storyStartChapter(story, id, chapter = 1, wave = 1, difficulty = null) {
  if (!story || !STORY_CAMPAIGNS[id]) return null;
  const unlocked = storyUnlockedIds(story);
  if (!unlocked.includes(id)) return null;
  const ch = clampChapter(chapter);
  if (!storyChapterOpen(story, id, ch)) return null;
  const w = clampWave(wave);
  const diff = storyDifficultyId(difficulty ?? story.difficulty ?? 'hell');
  story.difficulty = diff;
  story.current = { campaignId: id, chapter: ch, wave: w, difficulty: diff };
  return { ...story.current };
}

/** Record one cleared story wave. Returns unlocks and the next position. */
export function storyRecordWave(story, id, chapter = 1, wave = 1, note = null, difficulty = null) {
  if (!story || !STORY_CAMPAIGNS[id] || !storyUnlockedIds(story).includes(id)) {
    return { ok: false, chapterCompleted: false, campaignCompleted: false, unlockedCampaign: null, companionsUnlocked: false, next: null };
  }
  const camp = STORY_CAMPAIGNS[id];
  const prog = story.campaigns[id];
  if (!prog.difficulties) prog.difficulties = { easy: false, novice: false, hell: false };
  const diff = storyDifficultyId(difficulty ?? story.difficulty ?? 'hell');
  const ch = clampChapter(chapter);
  const waveIn = clampWave(wave);
  let chapterCompleted = false, campaignCompleted = false, unlockedCampaign = null, companionsUnlocked = false;
  if (camp.isWayne) {
    const n = Math.max(1, Math.min(STORY_WAYNE_NIGHTS, Math.floor(Number(wave) || 1)));
    prog.bestWave = Math.max(prog.bestWave || 0, n);
    prog.chapters[1].cleared = Math.max(prog.chapters[1].cleared || 0, n);
    if (n >= STORY_WAYNE_NIGHTS) {
      chapterCompleted = true;
      campaignCompleted = true;
      prog.chapters[1].completed = true;
      prog.completed = true;
      story.companions = { shawn: true, tiff: true, jess: true };
      companionsUnlocked = true;
      story.finalCompleted = true;
    }
  } else {
    const cp = prog.chapters[ch];
    cp.cleared = Math.max(cp.cleared || 0, waveIn);
    prog.bestWave = Math.max(prog.bestWave || 0, storyGlobalWave(ch, waveIn));
    if (waveIn >= STORY_WAVES_PER_CHAPTER) {
      cp.completed = true;
      cp.cleared = STORY_WAVES_PER_CHAPTER;
      chapterCompleted = true;
      if (ch >= STORY_CHAPTERS) {
        campaignCompleted = true;
        prog.completed = true;
        const idx = STORY_ORDER.indexOf(id);
        unlockedCampaign = STORY_ORDER[idx + 1] || null;
      }
    }
  }
  if (note && note.text) {
    story.discoveries.push({
      campaignId: id, chapter: camp.isWayne ? 1 : ch, wave: waveIn,
      title: String(note.title || '').slice(0, 120), text: String(note.text).slice(0, 500), at: Date.now()
    });
    if (story.discoveries.length > 600) story.discoveries = story.discoveries.slice(-600);
    prog.notesSeen = (prog.notesSeen || 0) + 1;
    story.lastNote = { campaignId: id, title: String(note.title || ''), text: String(note.text || ''), chapter: camp.isWayne ? 1 : ch, wave: waveIn };
  }
  story.completedCampaigns = STORY_ORDER.filter((x) => story.campaigns[x].completed).length;
  if (campaignCompleted) prog.difficulties[diff] = true;
  let next = null;
  if (campaignCompleted) {
    if (unlockedCampaign) next = { campaignId: unlockedCampaign, chapter: 1, wave: 1, difficulty: diff };
    else next = null;
  } else if (camp.isWayne) {
    next = { campaignId: 'wayne', chapter: 1, wave: Math.min(STORY_WAYNE_NIGHTS, waveIn + 1), difficulty: diff };
  } else if (chapterCompleted) {
    next = { campaignId: id, chapter: Math.min(STORY_CHAPTERS, ch + 1), wave: 1, difficulty: diff };
  } else {
    next = { campaignId: id, chapter: ch, wave: Math.min(STORY_WAVES_PER_CHAPTER, waveIn + 1), difficulty: diff };
  }
  if (next) story.current = { ...next };
  else story.current = null;
  story.difficulty = diff;
  return { ok: true, chapterCompleted, campaignCompleted, unlockedCampaign, companionsUnlocked, next, difficulty: diff, note };
}

/** The saved position to continue, if any. */
export function storyContinueInfo(story) {
  const cur = story?.current;
  if (!cur || !STORY_CAMPAIGNS[cur.campaignId]) return null;
  if (!storyCampaignUnlocked(story, cur.campaignId)) return null;
  const camp = STORY_CAMPAIGNS[cur.campaignId];
  return {
    campaignId: cur.campaignId, name: camp.name,
    chapter: clampChapter(cur.chapter), wave: clampWave(cur.wave),
    difficulty: storyDifficultyId(cur.difficulty ?? story.difficulty),
    isWayne: Boolean(camp.isWayne)
  };
}

/** True only when every survivor campaign and Wayne's campaign are complete. */
export function storyAllComplete(story) {
  return STORY_ORDER.every((id) => Boolean(story?.campaigns?.[id]?.completed));
}

/** Wayne's blood shop for his own campaign: mutations and ability upgrades bought with blood. */
export const WAYNE_BLOOD_SHOP = [
  { id: 'claws', name: 'Long Claws', cost: 120, desc: '+20% weapon damage.' },
  { id: 'hide', name: 'Thick Hide', cost: 150, desc: 'Your cursed nodes gain +20% max health.' },
  { id: 'swift', name: 'Swift', cost: 120, desc: '+12% move speed.' },
  { id: 'softstep', name: 'Soft Step', cost: 150, desc: '+10% move speed and 25% quieter footsteps.' },
  { id: 'whet', name: 'Whet', cost: 150, desc: '+15% weapon damage and +8% move speed.' },
  { id: 'frenzy', name: 'Frenzy', cost: 150, desc: 'Your attacks come 25% faster.' },
  { id: 'tank', name: 'Tank', cost: 400, requires: 'hide', desc: 'Your nodes gain +25% max health and you deal +30% damage.' },
  { id: 'reaver', name: 'Reaver', cost: 400, requires: 'whet', desc: '+25% damage and your attacks come 15% faster.' },
  { id: 'feast', name: 'Feast', cost: 150, desc: 'Each raider you kill heals your cursed nodes by 12%.' },
  { id: 'ability:guardian', name: 'Guardian Charge', cost: 220, chain: 'guardian', repeat: true, desc: '+1 Guardian charge each night.' },
  { id: 'ability:convert', name: 'Blood Pact', cost: 180, chain: 'convert', repeat: true, desc: 'Convert cooldown -20%.' }
];

/** Offers for Wayne's EVOLVE shop. Repeatable ability upgrades are always shown. */
export function wayneBloodOffers(mutations = [], upgrades = {}) {
  const owned = new Set(mutations || []);
  const out = [];
  for (const m of WAYNE_BLOOD_SHOP) {
    if (m.repeat) {
      const extra = m.id === 'ability:guardian' ? (upgrades.guardianCharges || 0) : (upgrades.convertCd || 0);
      out.push({ id: m.id, name: m.name, desc: m.desc, cost: m.cost, tier: 2, chain: m.chain, repeat: true, level: extra + 1 });
      continue;
    }
    if (owned.has(m.id)) continue;
    if (m.requires && !owned.has(m.requires)) continue;
    out.push({ id: m.id, name: m.name, desc: m.desc, cost: m.cost, tier: m.requires ? 2 : 1, chain: m.chain || null });
  }
  return out;
}

/** Enemy Wayne's mutation order in survivor campaigns. He buys these with blood from cursed stations. */
export const WAYNE_AI_MUTATIONS = [
  { id: 'claws', name: 'Long Claws', cost: 120 },
  { id: 'hide', name: 'Thick Hide', cost: 150 },
  { id: 'whet', name: 'Whet', cost: 150 },
  { id: 'tank', name: 'Tank', cost: 400, requires: 'hide' },
  { id: 'reaver', name: 'Reaver', cost: 400, requires: 'whet' },
  { id: 'feast', name: 'Feast', cost: 150 }
];

export function storyCampaignSummary(story, id) {
  const camp = STORY_CAMPAIGNS[id];
  if (!camp) return null;
  const prog = story?.campaigns?.[id] || blankCampaign();
  const unlocked = storyCampaignUnlocked(story, id);
  const prev = storyRequiredPrevious(id);
  const active = story?.current?.campaignId === id ? story.current : null;
  const totalChapters = camp.isWayne ? 1 : STORY_CHAPTERS;
  const totalWaves = camp.isWayne ? STORY_WAYNE_NIGHTS : STORY_TOTAL_WAVES;
  let cleared = 0;
  if (camp.isWayne) cleared = Math.min(totalWaves, prog.chapters[1]?.cleared || 0);
  else for (let c = 1; c <= STORY_CHAPTERS; c++) cleared += Math.min(STORY_WAVES_PER_CHAPTER, prog.chapters[c]?.cleared || 0);
  return {
    id, name: camp.name, role: camp.role, perk: camp.perk, summary: camp.summary, backstory: camp.backstory,
    isWayne: Boolean(camp.isWayne), unlocked, completed: Boolean(prog.completed),
    difficulties: { ...(prog.difficulties || { easy: false, novice: false, hell: false }) },
    requiredPrevious: unlocked ? null : prev ? STORY_CAMPAIGNS[prev]?.name || prev : null,
    cleared, totalWaves, totalChapters, active,
    alert: Math.max(0, Math.min(5, Number(story?.wayne?.alert) || 0)),
    companions: storyCompanionsUnlocked(story),
    openChapters: storyOpenChapters(story, id), progress: prog
  };
}
