import test from 'node:test';
import assert from 'node:assert/strict';

// Small in-memory storage so SaveManager can save and reload during the test.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
  clear: () => { mem.clear(); },
  key: (i) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; }
};

import {
  STORY_CAMPAIGNS, STORY_SURVIVORS, STORY_ORDER, STORY_COMPANIONS, STORY_CHAPTERS, HAUNTED_HUNTERS, STORY_CAMPAIGN_HUNTERS,
  STORY_WAVES_PER_CHAPTER, STORY_TOTAL_WAVES, STORY_WAYNE_NIGHTS, STORY_ABILITY_INFO,
  defaultStorySave, sanitizeStory, storyUnlockedIds, storyCampaignUnlocked, storyRequiredPrevious,
  storyChapterOpen, storyOpenChapters, storyStartChapter, storyRecordWave, storyContinueInfo,
  storyWaveNote, storyGlobalWave, storyWaveScale, storyZombieCount, storyWaveMonsters,
  storyWayneMonsters, storyNodeCountForWayneNight, storyNodeCountForChapter, storyNodeShare,
  storyRaiderCount, nextWayneAlert, storyBossPair, storyCampaignSummary, storyAllComplete,
  storyCompanionsUnlocked, wayneBloodOffers, WAYNE_AI_MUTATIONS,
  STORY_DIFFICULTIES, STORY_DIFFICULTY_IDS, storyDifficultyId, storyDifficultyScale,
  storyDifficultyCleared, storyDifficultyClearedCount, storySetDifficulty
} from '../src/data/story.js';
import { Game } from '../src/core/Game.js';
import { STRUCTURES, SURVIVORS, ORE_KINDS, BUILD_ORDER, ALL_PLAYER_WEAPONS, isTurretKind, isBasicBotBuild } from '../src/data/content.js';
import { WAYNE_REVENGE_TURRET_ID, WAYNE_REVENGE_GUN_ID, WAYNE_REVENGE_TURRET_DAMAGE, WAYNE_REVENGE_GUN_DAMAGE } from '../src/data/storyRewards.js';
import { Monster } from '../src/entities/Monster.js';
import { SaveManager } from '../src/save/SaveManager.js';
import { StoryNode, StoryWayne } from '../src/entities/StoryNode.js';
import { Player, buildGunMesh } from '../src/entities/Player.js';
import { SurvivorAI, PERSONALITIES } from '../src/entities/SurvivorAI.js';
import { Structure } from '../src/systems/Construction.js';
import { buildStructure } from '../src/core/Assets.js';
import { SURVIVOR_ABILITY_INFO } from '../src/core/SkillTree.js';

const noFx = () => ({ spawnBurst() {}, tracer() {}, blood() {} });

test('story: eleven campaigns in the exact unlock order with full narrative data', () => {
  assert.deepEqual(STORY_SURVIVORS, ['mara', 'ellis', 'ivo', 'sable', 'juno', 'theo', 'vera', 'bram', 'nia', 'kestrel']);
  assert.deepEqual(STORY_ORDER, [...STORY_SURVIVORS, 'wayne']);
  assert.equal(STORY_CHAPTERS, 5);
  assert.equal(STORY_WAVES_PER_CHAPTER, 10);
  assert.equal(STORY_TOTAL_WAVES, 50);
  assert.equal(STORY_WAYNE_NIGHTS, 10);
  for (const id of STORY_SURVIVORS) {
    const camp = STORY_CAMPAIGNS[id];
    assert.ok(camp, `${id} campaign exists`);
    assert.equal(camp.chapters.length, 5, `${id} has 5 chapters`);
    assert.ok(camp.summary && camp.backstory && camp.perk && camp.role, `${id} has summary, backstory, perk, role`);
    for (const ch of camp.chapters) {
      assert.ok(ch.title && ch.summary && ch.reveal, `${id} chapter has title, summary, reveal`);
      assert.equal(ch.clues.length, 4);
      assert.ok(ch.clues.every((c) => typeof c === 'string' && c.length > 10));
    }
  }
  const wayne = STORY_CAMPAIGNS.wayne;
  assert.equal(wayne.isWayne, true);
  assert.equal(wayne.nights.length, 10);
  for (const n of wayne.nights) assert.ok(n.title && n.clue && n.reveal);
  assert.deepEqual(Object.keys(wayne.companions), ['shawn', 'tiff', 'jess']);
  assert.deepEqual(STORY_COMPANIONS, ['shawn', 'tiff', 'jess']);
});

test('story: only Mara starts unlocked and full 50-wave completion unlocks the next campaign', () => {
  const story = defaultStorySave();
  assert.deepEqual(storyUnlockedIds(story), ['mara']);
  assert.equal(storyRequiredPrevious('ellis'), 'mara');
  assert.equal(storyRequiredPrevious('wayne'), 'kestrel');
  assert.equal(storyRequiredPrevious('mara'), null);
  assert.equal(storyStartChapter(story, 'ellis', 1, 1), null);
  assert.equal(storyStartChapter(story, 'wayne', 1, 1), null);
  assert.deepEqual(storyStartChapter(story, 'mara', 1, 1), { campaignId: 'mara', chapter: 1, wave: 1, difficulty: 'hell' });
  // Chapter 1 complete does not unlock Ellis and chapter 2 is now open.
  let res;
  for (let w = 1; w <= 10; w++) res = storyRecordWave(story, 'mara', 1, w, storyWaveNote('mara', 1, w));
  assert.equal(res.chapterCompleted, true);
  assert.equal(res.campaignCompleted, false);
  assert.equal(storyCampaignUnlocked(story, 'ellis'), false);
  assert.equal(storyChapterOpen(story, 'mara', 2), true);
  assert.equal(storyChapterOpen(story, 'mara', 3), false);
  assert.deepEqual(storyOpenChapters(story, 'mara'), [1, 2]);
  // Waves 1-4 of chapter 5 still do not unlock Ellis; wave 10 does.
  for (let c = 2; c <= 4; c++) for (let w = 1; w <= 10; w++) storyRecordWave(story, 'mara', c, w, storyWaveNote('mara', c, w));
  for (let w = 1; w <= 4; w++) storyRecordWave(story, 'mara', 5, w, storyWaveNote('mara', 5, w));
  assert.equal(storyCampaignUnlocked(story, 'ellis'), false);
  for (let w = 5; w <= 10; w++) res = storyRecordWave(story, 'mara', 5, w, storyWaveNote('mara', 5, w));
  assert.equal(res.campaignCompleted, true);
  assert.equal(res.chapterCompleted, true);
  assert.equal(res.unlockedCampaign, 'ellis');
  assert.deepEqual(storyUnlockedIds(story), ['mara', 'ellis']);
  assert.deepEqual(res.next, { campaignId: 'ellis', chapter: 1, wave: 1, difficulty: 'hell' });
  assert.deepEqual(story.current, { campaignId: 'ellis', chapter: 1, wave: 1, difficulty: 'hell' });
  assert.deepEqual(storyContinueInfo(story), { campaignId: 'ellis', name: 'Ellis Crane', chapter: 1, wave: 1, difficulty: 'hell', isWayne: false });
  assert.equal(story.completedCampaigns, 1);
});

test('story: completing all ten survivor campaigns unlocks Wayne; his completion unlocks Shawn, Tiff and Jess', () => {
  const story = defaultStorySave();
  for (let i = 0; i < STORY_SURVIVORS.length; i++) {
    const id = STORY_SURVIVORS[i];
    assert.deepEqual(storyUnlockedIds(story), STORY_ORDER.slice(0, i + 1), `${id} is unlocked in order`);
    for (let c = 1; c <= 5; c++) for (let w = 1; w <= 10; w++) storyRecordWave(story, id, c, w, storyWaveNote(id, c, w));
    assert.equal(story.campaigns[id].completed, true);
  }
  assert.deepEqual(storyUnlockedIds(story), STORY_ORDER);
  assert.equal(storyCampaignUnlocked(story, 'wayne'), true);
  assert.deepEqual(storyCompanionsUnlocked(story), []);
  assert.deepEqual(story.companions, { shawn: false, tiff: false, jess: false });
  // Wayne has 10 nights, not 50 waves. Night 9 does not complete him.
  for (let n = 1; n <= 9; n++) {
    const r = storyRecordWave(story, 'wayne', 1, n, storyWaveNote('wayne', 1, n));
    assert.equal(r.campaignCompleted, false);
    assert.equal(r.chapterCompleted, false);
    assert.deepEqual(r.next, { campaignId: 'wayne', chapter: 1, wave: n + 1, difficulty: 'hell' });
  }
  assert.equal(story.companions.shawn, false);
  const fin = storyRecordWave(story, 'wayne', 1, 10, storyWaveNote('wayne', 1, 10));
  assert.equal(fin.campaignCompleted, true);
  assert.equal(fin.companionsUnlocked, true);
  assert.equal(fin.next, null);
  assert.equal(story.current, null);
  assert.equal(story.finalCompleted, true);
  assert.deepEqual(storyCompanionsUnlocked(story), ['shawn', 'tiff', 'jess']);
  assert.equal(storyAllComplete(story), true);
  assert.equal(storyContinueInfo(story), null);
  assert.equal(storyRecordWave(story, 'wayne', 1, 10, storyWaveNote('wayne', 1, 10)).campaignCompleted, true);
});

test('story: wave notes show clues on waves 1-8, a mini-monster hint on 9 and the chapter reveal on 10', () => {
  const camp = STORY_CAMPAIGNS.ivo;
  const clueTexts = new Set();
  for (let w = 1; w <= 8; w++) {
    const n = storyWaveNote('ivo', 2, w);
    assert.equal(n.chapterCompleted, false);
    assert.equal(n.campaignCompleted, false);
    assert.ok(camp.chapters[1].clues.includes(n.text), `wave ${w} shows a chapter clue`);
    clueTexts.add(n.text);
  }
  assert.equal(clueTexts.size, 4);
  const nine = storyWaveNote('ivo', 2, 9);
  assert.match(nine.text, /mini-monster/i);
  assert.equal(nine.chapterCompleted, false);
  assert.ok(nine.text.includes(storyBossPair(2, 'ivo').mini.name), 'the hint names the campaign hunter echo');
  const ten = storyWaveNote('ivo', 2, 10);
  assert.equal(ten.text, camp.chapters[1].reveal);
  assert.equal(ten.chapterCompleted, true);
  assert.equal(ten.campaignCompleted, false);
  const last = storyWaveNote('kestrel', 5, 10);
  assert.equal(last.campaignCompleted, true);
  const n5 = storyWaveNote('wayne', 1, 5);
  assert.equal(n5.text, STORY_CAMPAIGNS.wayne.nights[4].clue);
  const n10 = storyWaveNote('wayne', 1, 10);
  assert.equal(n10.text, STORY_CAMPAIGNS.wayne.nights[9].reveal);
  assert.equal(n10.campaignCompleted, true);
});

test('story: every chapter boss is a hunter from Wayne\'s punishment roster, made from a civilian', () => {
  const seen = new Set();
  for (const id of STORY_SURVIVORS) {
    assert.equal(STORY_CAMPAIGN_HUNTERS[id].length, STORY_CHAPTERS);
    for (let c = 1; c <= STORY_CHAPTERS; c++) {
      const pair = storyBossPair(c, id);
      const hunter = HAUNTED_HUNTERS[pair.hunterId];
      assert.ok(hunter, `${id} chapter ${c} has a hunter`);
      assert.equal(pair.boss.name, hunter.name);
      assert.equal(pair.boss.isHunter, true);
      assert.equal(pair.boss.hunts, hunter.target);
      assert.match(pair.boss.desc, /made from a civilian/i);
      assert.ok(pair.boss.desc.includes(`not from ${hunter.target}`), 'the real coworker is not the monster');
      assert.ok(pair.boss.id.includes('boss') && pair.mini.id.includes('mini'));
      assert.ok(pair.boss.stats.hp > pair.mini.stats.hp);
      seen.add(pair.hunterId);
    }
    // Chapter 5 boss is the hunter shaped like this survivor.
    assert.equal(storyBossPair(5, id).hunterId, id);
  }
  for (const id of Object.keys(HAUNTED_HUNTERS)) assert.ok(seen.has(id), `${id} hunter appears as a story boss`);
  assert.equal(seen.size, 13, 'all 13 hunters appear in Story Mode');
  const final = storyWaveMonsters(5, 10, 'mara')[0];
  assert.equal(final.kind, 'boss');
  assert.equal(final.def.name, HAUNTED_HUNTERS.mara.name);
  assert.equal(final.def.hunts, 'Mara Vance');
});

test('story: wave scaling is +50% health and +20% damage every wave', () => {
  assert.deepEqual(storyWaveScale(1), { globalWave: 1, hp: 1, damage: 1 });
  assert.deepEqual(storyWaveScale(2), { globalWave: 2, hp: 1.5, damage: 1.2 });
  const s3 = storyWaveScale(3);
  assert.ok(Math.abs(s3.hp - 2.25) < 1e-9);
  assert.ok(Math.abs(s3.damage - 1.44) < 1e-9);
  const s50 = storyWaveScale(50);
  assert.ok(Math.abs(s50.hp - Math.pow(1.5, 49)) < 1e-6);
  assert.ok(Math.abs(s50.damage - Math.pow(1.2, 49)) < 1e-6);
  assert.equal(storyGlobalWave(1, 1), 1);
  assert.equal(storyGlobalWave(1, 10), 10);
  assert.equal(storyGlobalWave(2, 1), 11);
  assert.equal(storyGlobalWave(5, 10), 50);
  assert.equal(storyGlobalWave(99, 99), 50);
});

test('story: zombies spawn every wave; wave 9 adds a mini-monster and wave 10 adds a chapter boss', () => {
  for (let c = 1; c <= 5; c++) {
    const pair = storyBossPair(c);
    assert.ok(pair.mini.id.includes('mini'));
    assert.ok(pair.boss.id.includes('boss'));
    assert.ok(pair.boss.stats.hp > pair.mini.stats.hp);
    for (let w = 1; w <= 10; w++) {
      assert.ok(storyZombieCount(c, w) >= 1, 'zombies on every wave');
      const mons = storyWaveMonsters(c, w);
      if (w <= 8) assert.equal(mons.length, 0);
      if (w === 9) { assert.equal(mons.length, 1); assert.equal(mons[0].kind, 'mini'); assert.equal(mons[0].def.id, pair.mini.id); }
      if (w === 10) { assert.equal(mons.length, 1); assert.equal(mons[0].kind, 'boss'); assert.equal(mons[0].def.id, pair.boss.id); }
    }
  }
  assert.ok(storyZombieCount(5, 10) >= storyZombieCount(1, 1));
  assert.ok(storyZombieCount(1, 1, true, 1) >= 4);
});

test('story: Wayne night roster grows and never removes earlier bosses', () => {
  assert.equal(storyWayneMonsters(1).length, 0);
  assert.equal(storyWayneMonsters(2).length, 2);
  assert.equal(storyWayneMonsters(3).length, 4);
  assert.equal(storyWayneMonsters(4).length, 6);
  assert.equal(storyWayneMonsters(5).length, 8);
  for (let n = 6; n <= 10; n++) {
    const list = storyWayneMonsters(n);
    assert.equal(list.length, 10, `night ${n} has all 5 mini-monsters and 5 bosses`);
    assert.equal(list.filter((x) => x.kind === 'mini').length, 5);
    assert.equal(list.filter((x) => x.kind === 'boss').length, 5);
  }
  for (let n = 2; n <= 10; n++) {
    const prev = storyWayneMonsters(n - 1).map((x) => x.def.id);
    const cur = storyWayneMonsters(n).map((x) => x.def.id);
    for (const id of prev) assert.ok(cur.includes(id), `night ${n} keeps ${id}`);
  }
  const unique = new Set(Array.from({ length: 10 }, (_, i) => storyWayneMonsters(i + 1)).flat().map((x) => x.def.id));
  assert.equal(unique.size, 10, 'ten distinct story boss definitions');
});

test('story: cursed node rules — 1 / 2 / 3 by night, alert grows after survival, raiders hunt nodes', () => {
  assert.equal(storyNodeCountForWayneNight(1), 1);
  assert.equal(storyNodeCountForWayneNight(2), 2);
  assert.equal(storyNodeCountForWayneNight(3), 3);
  assert.equal(storyNodeCountForWayneNight(9), 3);
  assert.equal(storyNodeShare(1), 1);
  assert.equal(storyNodeShare(2), 0.5);
  assert.equal(storyNodeShare(3), 1 / 3);
  assert.equal(storyNodeCountForChapter(1), 1);
  assert.equal(storyNodeCountForChapter(2), 2);
  assert.equal(storyNodeCountForChapter(5), 3);
  assert.equal(nextWayneAlert(0), 1);
  assert.equal(nextWayneAlert(4), 5);
  assert.equal(nextWayneAlert(5), 5);
  assert.ok(storyRaiderCount(1, 0) >= 1);
  assert.ok(storyRaiderCount(10, 5) <= 8);
  assert.ok(storyRaiderCount(5, 2) >= storyRaiderCount(1, 0));
});

test('story: save sanitising keeps progress, wayne records and discoveries, and blocks early companions', () => {
  const story = defaultStorySave();
  story.current = { campaignId: 'mara', chapter: 2, wave: 4 };
  story.campaigns.mara.chapters[2] = { chapter: 2, cleared: 3, completed: false };
  story.campaigns.mara.chapters[1] = { chapter: 1, cleared: 10, completed: true };
  story.wayne = { claimedRooms: [2, 2, 99, -1, 5], nodesBest: 3, alert: 4, conversions: 7, guardianUses: 2, conversionTier: 1 };
  story.discoveries.push({ campaignId: 'mara', chapter: 2, wave: 1, title: 'T', text: 'A clue', at: 5 });
  story.companions.shawn = true; // invalid before Wayne is complete
  story.current.chapter = 99;
  const clean = sanitizeStory(story);
  assert.equal(clean.current.chapter, 5);
  assert.equal(clean.current.wave, 4);
  assert.equal(clean.campaigns.mara.chapters[2].cleared, 3);
  assert.deepEqual(clean.wayne.claimedRooms, [2, 5]);
  assert.equal(clean.wayne.nodesBest, 3);
  assert.equal(clean.wayne.alert, 4);
  assert.equal(clean.wayne.conversions, 7);
  assert.equal(clean.discoveries.length, 1);
  assert.equal(clean.discoveries[0].text, 'A clue');
  assert.equal(clean.companions.shawn, false, 'companions stay locked before Wayne is complete');
  clean.campaigns.wayne.completed = true;
  clean.companions.shawn = true;
  clean.companions.tiff = true;
  const kept = sanitizeStory(clean);
  assert.equal(kept.companions.shawn, true);
  assert.equal(kept.companions.tiff, true);
  assert.equal(kept.finalCompleted, true);
  // Garbage is replaced by a valid default.
  assert.deepEqual(sanitizeStory(null), defaultStorySave());
  assert.deepEqual(sanitizeStory({ campaigns: 'bad', current: { campaignId: 'nope' } }).current, null);
  const sum = storyCampaignSummary(clean, 'mara');
  assert.equal(sum.unlocked, true);
  assert.equal(sum.cleared, 13);
  assert.equal(sum.totalWaves, 50);
});

test('story: SaveManager stores story progress and reloads it', () => {
  const save = new SaveManager();
  save.data.story.current = { campaignId: 'mara', chapter: 1, wave: 2 };
  save.data.story.campaigns.mara.chapters[1].cleared = 1;
  save.data.story.wayne.alert = 2;
  save.data.story.discoveries.push({ campaignId: 'mara', chapter: 1, wave: 1, title: 'Note', text: 'Fact', at: 1 });
  save.save();
  const again = new SaveManager();
  assert.deepEqual(again.data.story.current, { campaignId: 'mara', chapter: 1, wave: 2, difficulty: 'hell' });
  assert.equal(again.data.story.campaigns.mara.chapters[1].cleared, 1);
  assert.equal(again.data.story.wayne.alert, 2);
  assert.equal(again.data.story.discoveries.length, 1);
  const raw = JSON.parse(JSON.stringify(save.data));
  raw.story = { current: { campaignId: 'kestrel', chapter: 3, wave: 7 }, companions: { shawn: true }, wayne: { alert: 99 } };
  const clean = sanitizeStory(raw.story);
  assert.equal(clean.current.campaignId, 'kestrel');
  assert.equal(clean.wayne.alert, 5);
  assert.equal(clean.companions.shawn, false);
});

test('story: generator, research station and ore buildings are limited to one per run', () => {
  assert.equal(ORE_KINDS.length >= 2, true);
  const game = {
    survivorDef: { id: 'mara' }, structures: [{ kind: 'generator', dead: false }], bannedBuilds: new Set(),
    save: { shopCount: () => 1, shopOwned: () => true },
    ui: { toast() {} },
    structureLimit: Game.prototype.structureLimit,
    helperRoomLimit: Game.prototype.helperRoomLimit,
    canBuildKind: Game.prototype.canBuildKind,
    createStructure: Game.prototype.createStructure
  };
  assert.equal(game.structureLimit('generator'), 1);
  assert.equal(game.structureLimit('researchStation'), 1);
  for (const k of ORE_KINDS) assert.equal(game.structureLimit(k), 1);
  assert.equal(game.structureLimit('guardHelper'), Infinity);
  assert.equal(game.createStructure({ owner: 'player' }, 'generator', { structure: null }, 'player'), null);
  game.structures.push({ kind: 'researchStation', dead: false });
  assert.equal(game.createStructure({ owner: 'player' }, 'researchStation', { structure: null }, 'player'), null);
  // A different ore building is blocked when any ore building is already placed.
  const oreGame = { ...game, structures: [{ kind: ORE_KINDS[0], dead: false }] };
  assert.equal(oreGame.structureLimit(ORE_KINDS[1]), 1);
  assert.equal(oreGame.createStructure({ owner: 'player' }, ORE_KINDS[1], { structure: null }, 'player'), null);
});

test('story: cursed nodes ignore turrets, Wayne himself and guardian-shielded hits; survivors hurt nodes', () => {
  const calls = [];
  let guardianUntil = 0;
  const game = {
    time: 10, story: { isWayne: true, guardianUntil }, effects: noFx(), audio: { play() {} }, shake() {}, caption() {},
    onStoryNodeDestroyed: (n) => calls.push(n.label)
  };
  const makeNode = (team = 'wayne') => {
    const n = Object.create(StoryNode.prototype);
    Object.assign(n, { game, alive: true, hp: 100, maxHp: 100, x: 0, z: 0, label: 'Node', team, index: 0, isNode: true, mesh: { visible: true, removeFromParent() {} }, core: { scale: { setScalar() {} } } });
    return n;
  };
  const own = makeNode('wayne');
  assert.equal(own.visibleToTurrets(), false);
  assert.equal(own.takeDamage(50, 'turret'), 0, 'turrets cannot hurt nodes');
  assert.equal(own.takeDamage(50, 'trap'), 0, 'traps cannot hurt nodes');
  assert.equal(own.takeDamage(50, 'ability'), 0, 'abilities cannot hurt nodes');
  assert.equal(own.takeDamage(50, 'player'), 0, 'Wayne cannot hurt his own nodes');
  assert.equal(own.hp, 100);
  game.time = 20;
  game.story.guardianUntil = 28; // guardian active
  assert.equal(own.takeDamage(50, 'survivor'), 0, 'guardian blocks raider attacks');
  assert.equal(own.hp, 100);
  game.time = 30;
  game.story.guardianUntil = 0;
  assert.equal(own.takeDamage(60, 'survivor'), 60, 'raiders hurt the node');
  assert.equal(own.hp, 40);
  assert.equal(own.takeDamage(40, 'survivor'), 40, 'node destroyed');
  assert.equal(own.alive, false);
  assert.deepEqual(calls, ['Node']);
  // In a survivor campaign the player can hurt enemy Wayne's nodes.
  const enemyNode = makeNode('wayne');
  enemyNode.game = { ...game, story: { isWayne: false, guardianUntil: 0 } };
  assert.equal(enemyNode.takeDamage(70, 'player'), 70);
  assert.equal(enemyNode.hp, 30);
  // Direct damage to player Wayne is ignored; the player's life is in his nodes.
  const player = { alive: true, invuln: 0, hp: 50, x: 0, z: 0, game: { story: { isWayne: true }, effects: noFx() } };
  Player.prototype.takeDamage.call(player, 40, 'monster');
  assert.equal(player.hp, 50);
  // Enemy Wayne is immune to direct hits.
  const w = Object.create(StoryWayne.prototype);
  Object.assign(w, { alive: true, x: 0, z: 0, hp: 300, maxHp: 300, _immuneToastAt: -99, damage: 12, _pulseCd: 2, aura: { rotation: { z: 0 } }, rig: {}, game: { time: 5, effects: noFx(), ui: { toast() {} }, caption() {} } });
  assert.equal(w.visibleToTurrets(), false);
  assert.equal(w.takeDamage(500, 'player'), 0);
  assert.equal(w.hp, 300);
});

test('story: ability data for Wayne is wired and guardian has 2 charges, 8s immunity, convert has a cooldown', () => {
  assert.ok(SURVIVOR_ABILITY_INFO.guardian && SURVIVOR_ABILITY_INFO.convert);
  assert.equal(SURVIVOR_ABILITY_INFO.guardian.cooldown, 45);
  assert.equal(SURVIVOR_ABILITY_INFO.convert.cooldown, 18);
  assert.equal(STORY_ABILITY_INFO.guardian.name, 'Guardian');
  assert.equal(STORY_ABILITY_INFO.convert.name, 'Convert');
  assert.equal(typeof Game.prototype.useSurvivorAbility, 'function');
  assert.equal(typeof Game.prototype.onStoryNodeDestroyed, 'function');
  assert.equal(typeof Game.prototype.resumeStoryNote, 'function');
  assert.equal(typeof Game.prototype.storyDefenseTarget, 'function');
  assert.equal(typeof Game.prototype._spawnStoryWave, 'function');
});

test('story: Wayne blood shop sells mutations and repeatable ability upgrades, and the Cursed Station is Wayne-only', () => {
  const first = wayneBloodOffers([], {});
  assert.ok(first.some((o) => o.id === 'claws' && o.cost === 120));
  assert.ok(first.some((o) => o.id === 'ability:guardian' && o.repeat && o.cost === 220));
  assert.ok(first.some((o) => o.id === 'ability:convert' && o.repeat && o.cost === 180));
  assert.ok(!first.some((o) => o.id === 'tank'), 'Tank needs Thick Hide first');
  const afterHide = wayneBloodOffers(['hide'], { guardianCharges: 2, convertCd: 1 });
  assert.ok(!afterHide.some((o) => o.id === 'hide'));
  assert.ok(afterHide.some((o) => o.id === 'tank' && o.cost === 400));
  assert.equal(afterHide.find((o) => o.id === 'ability:guardian').level, 3);
  assert.equal(afterHide.find((o) => o.id === 'ability:convert').cost, 180);
  assert.ok(WAYNE_AI_MUTATIONS.some((m) => m.id === 'claws'));
  assert.equal(STRUCTURES.cursedStation.onlyFor, 'wayne');
  assert.ok(STRUCTURES.cursedStation.blood > 0);
  assert.ok(BUILD_ORDER.includes('cursedStation'));
  assert.equal(BUILD_ORDER[BUILD_ORDER.length - 1], 'expand');
});

test('story: Wayne earns blood in his campaign and buys mutations and ability upgrades from EVOLVE', () => {
  const calls = [];
  const player = {
    alive: true, x: 0, z: 0, hp: 1, maxHp: 1, damageMult: 1, moveSpeed: 6.8, sprintSpeed: 11.2,
    attackCdMult: 1, noiseMod: 2, feast: false, char: { setAnim() {} }
  };
  const node = { alive: true, hp: 100, maxHp: 100 };
  const game = Object.create(Game.prototype);
  Object.assign(game, {
    mode: 'solo', coopGuest: false, blood: 0, matchStats: { blood: 0 }, mutations: [], pendingMutation: false,
    story: { isWayne: true, nodes: [node], guardianCharges: 2, guardianUntil: 0, wayneUpgrades: { nodeHp: 0, guardianCharges: 0, convertCd: 0 } },
    player, save: null, tutorial: { event() {} },
    effects: noFx(), audio: { play() {} }, ui: { toast: (t) => calls.push(t), showMutation() {}, hideMutation() {}, setAbilities() {} }
  });
  assert.equal(game.addBlood(200, false), 200);
  assert.equal(game.blood, 200);
  // Not Wayne's campaign: solo survivors earn no blood.
  const mara = Object.assign(Object.create(Game.prototype), { mode: 'solo', blood: 0, matchStats: { blood: 0 }, ui: { toast() {} } });
  assert.equal(mara.addBlood(50, false), 0);
  // Buy Thick Hide with blood: cursed nodes gain max health and the blood is gone.
  assert.equal(game.chooseMutation('hide'), true);
  assert.equal(game.blood, 50);
  assert.deepEqual(game.mutations, ['hide']);
  assert.equal(node.maxHp, 120);
  assert.equal(node.hp, 120);
  assert.equal(game.chooseMutation('claws'), false, 'not enough blood');
  game.blood = 500;
  assert.equal(game.chooseMutation('ability:guardian'), true);
  assert.equal(game.story.guardianCharges, 3);
  assert.equal(game.story.wayneUpgrades.guardianCharges, 1);
  assert.equal(game.blood, 280);
  assert.equal(game.chooseMutation('frenzy'), true);
  assert.ok(Math.abs(player.attackCdMult - 0.75) < 1e-9);
  assert.equal(game.chooseMutation('claws'), true);
  assert.ok(Math.abs(player.damageMult - 1.2) < 1e-9);
});

test('story: enemy Wayne turns blood from cursed stations into mutations, hall traps and hunters', () => {
  const calls = [];
  const wayne = { alive: true, x: 0, z: 0, damage: 10, baseDamage: 10 };
  const station = { kind: 'cursedStation', built: true, dead: false };
  const ai = { entity: wayne, room: { structures: [station, { ...station }] }, blood: 0, mutations: [], traps: [], stations: 2, stats: { maxHp: 100, hp: 100, damageMult: 1, attackCdMult: 1, feast: false } };
  const game = Object.create(Game.prototype);
  Object.assign(game, {
    story: { isWayne: false, chapter: 2, wave: 10, nodes: [], claimedRoom: null, ai },
    phase: 'night', time: 5, night: 10, player: { alive: true, x: 0, z: 0 },
    monsters: [], tempObjects: [], effects: noFx(), ui: { toast: (t) => calls.push(t) }, caption() {},
    damagePlayer(amount) { this.hit = amount; }
  });
  // Bought mutations raise Wayne's pulse damage and hunter strength.
  ai.blood = 400;
  assert.ok(game._storyWayneAiBuyMutation(ai));
  assert.deepEqual(ai.mutations, ['claws']);
  assert.equal(ai.blood, 280);
  assert.ok(Math.abs(wayne.damage - 12) < 1e-9, 'pulse damage grows with the mutation');
  assert.ok(game._storyWayneAiBuyMutation(ai));
  assert.deepEqual(ai.mutations, ['claws', 'hide']);
  assert.equal(ai.stats.maxHp, 130);
  assert.equal(ai.blood, 130);
  assert.equal(game._storyWayneAiBuyMutation(ai), null, 'tank and whet cost more than 130 blood');
  // Cursed stations make blood during the night: 0.4 base + 2 * 1.6 per station = 3.6/s.
  ai.thinkCd = 99; ai.summonCd = 99; ai.trapCd = 99;
  game._updateStoryWayneAi(2);
  assert.ok(Math.abs(ai.blood - (130 + 7.2)) < 1e-6);
  // Prep phase makes no hunters or traps.
  game.phase = 'prep';
  ai.summonCd = 0; ai.trapCd = 0;
  game._updateStoryWayneAi(0.1);
  assert.equal(ai.traps.length, 0);
  // A hall trap hurts the player when stepped on and re-arms later.
  game.phase = 'night';
  ai.traps.push({ x: 0.5, z: 0, alive: true, readyAt: 0, mesh: null });
  game.player.x = 0.2; game.player.z = 0;
  ai.thinkCd = 99; ai.summonCd = 99; ai.trapCd = 99;
  game._updateStoryWayneAi(0.1);
  assert.ok(game.hit > 0, 'trap deals damage');
  assert.ok(ai.traps[0].readyAt > 5, 'trap re-arms later');
  // Traps are removed when Wayne is banished or the wave ends.
  game._storyWayneAiClear();
  assert.equal(game.story.ai, null);
  assert.equal(ai.traps.length, 0);
});

test('story: cursed hunters called by enemy Wayne target the player, not nearby NPCs', () => {
  const player = { alive: true, isPlayer: true, x: 8, z: 0 };
  const npc = { alive: true, x: 1, z: 0 };
  const mk = (huntPlayer) => {
    const m = Object.create(Monster.prototype);
    Object.assign(m, {
      huntPlayer, isConverted: false, isBoss: false, zombieKind: null, x: 0, z: 0, radius: 0.5,
      state: 'patrol', target: null, prey: null, memory: null,
      game: { time: 1, story: { isWayne: false }, player, monsters: [], allSurvivors: () => [player, npc], world: { roomAt: () => null } }
    });
    return m;
  };
  const hunter = mk(true);
  Monster.prototype._zombieDecide.call(hunter);
  assert.equal(hunter.target, player);
  assert.equal(hunter.state, 'hunt');
  const normal = mk(false);
  Monster.prototype._zombieDecide.call(normal);
  assert.equal(normal.target, npc, 'a normal zombie turns the nearby NPC first');
});

/** Clear every campaign including Wayne on one difficulty. */
function clearStoryOn(story, difficulty) {
  for (const id of STORY_ORDER) {
    if (STORY_CAMPAIGNS[id].isWayne) {
      for (let n = 1; n <= STORY_WAYNE_NIGHTS; n++) storyRecordWave(story, id, 1, n, null, difficulty);
    } else {
      for (let c = 1; c <= STORY_CHAPTERS; c++) for (let w = 1; w <= STORY_WAVES_PER_CHAPTER; w++) storyRecordWave(story, id, c, w, null, difficulty);
    }
  }
}

test('story: Easy, Novice and Hell difficulties have the requested scaling', () => {
  assert.deepEqual(STORY_DIFFICULTY_IDS, ['easy', 'novice', 'hell']);
  assert.equal(STORY_DIFFICULTIES.easy.name, 'Easy');
  assert.equal(STORY_DIFFICULTIES.novice.name, 'Novice');
  assert.equal(STORY_DIFFICULTIES.hell.name, 'Hell');
  assert.equal(storyDifficultyId('bogus'), 'hell');
  assert.equal(storyDifficultyId(undefined), 'hell');
  assert.equal(defaultStorySave().difficulty, 'hell');
  // Easy: +25% health and damage at the start of each chapter.
  for (let ch = 1; ch <= 5; ch++) {
    const want = Math.pow(1.25, ch - 1);
    for (const w of [1, 5, 10]) {
      const s = storyDifficultyScale('easy', ch, w);
      assert.ok(Math.abs(s.hp - want) < 1e-12, `easy ch ${ch} w ${w} hp`);
      assert.ok(Math.abs(s.damage - want) < 1e-12, `easy ch ${ch} w ${w} damage`);
    }
  }
  // Easy for Wayne: +25% every 2 nights.
  assert.ok(Math.abs(storyDifficultyScale('easy', 1, 1, null, true).hp - 1) < 1e-12);
  assert.ok(Math.abs(storyDifficultyScale('easy', 1, 2, null, true).hp - 1) < 1e-12);
  assert.ok(Math.abs(storyDifficultyScale('easy', 1, 3, null, true).hp - 1.25) < 1e-12);
  assert.ok(Math.abs(storyDifficultyScale('easy', 1, 10, null, true).hp - Math.pow(1.25, 4)) < 1e-12);
  // Novice: +25% health and damage at wave 5 and wave 10 of every chapter (twice per chapter).
  for (let ch = 1; ch <= 5; ch++) {
    for (const w of [1, 2, 3, 4, 6, 7, 8, 9]) {
      const s = storyDifficultyScale('novice', ch, w);
      const want = w <= 4 ? 1 : 1.25;
      assert.ok(Math.abs(s.hp - want) < 1e-12, `novice ch ${ch} w ${w} hp`);
      assert.ok(Math.abs(s.damage - want) < 1e-12, `novice ch ${ch} w ${w} damage`);
      assert.equal(s.hp, s.damage);
    }
    const w5 = storyDifficultyScale('novice', ch, 5);
    assert.ok(Math.abs(w5.hp - 1.25) < 1e-12, `novice ch ${ch} wave 5`);
    assert.ok(Math.abs(w5.damage - 1.25) < 1e-12);
    const w10 = storyDifficultyScale('novice', ch, 10);
    assert.ok(Math.abs(w10.hp - 1.5625) < 1e-12, `novice ch ${ch} wave 10`);
    assert.ok(Math.abs(w10.damage - 1.5625) < 1e-12);
  }
  assert.ok(Math.abs(storyDifficultyScale('novice', 1, 1, null, true).hp - 1) < 1e-12);
  assert.ok(Math.abs(storyDifficultyScale('novice', 1, 5, null, true).hp - 1.25) < 1e-12);
  assert.ok(Math.abs(storyDifficultyScale('novice', 1, 10, null, true).hp - 1.5625) < 1e-12);
  // Hell: the classic scaling, +50% health and +20% damage every wave.
  const hell = storyDifficultyScale('hell', 2, 3);
  const classic = storyWaveScale(storyGlobalWave(2, 3));
  assert.equal(hell.globalWave, 13);
  assert.equal(hell.hp, classic.hp);
  assert.equal(hell.damage, classic.damage);
  assert.equal(hell.hp, Math.pow(1.5, 12));
  assert.equal(hell.damage, Math.pow(1.2, 12));
  const wayneHell = storyDifficultyScale('hell', 1, 4, 4, true);
  assert.equal(wayneHell.hp, Math.pow(1.5, 3));
  assert.equal(wayneHell.damage, Math.pow(1.2, 3));
});

test('story: difficulty selection, per-difficulty clears and old full clears count as Hell', () => {
  const story = defaultStorySave();
  assert.deepEqual(storyStartChapter(story, 'mara', 1, 1, 'easy'), { campaignId: 'mara', chapter: 1, wave: 1, difficulty: 'easy' });
  assert.equal(story.difficulty, 'easy');
  assert.equal(storyContinueInfo(story).difficulty, 'easy');
  assert.equal(storySetDifficulty(story, 'novice'), 'novice');
  assert.equal(story.difficulty, 'novice');
  assert.equal(story.current.difficulty, 'novice');
  assert.equal(storySetDifficulty(story, 'nope'), 'hell');
  // A clear records only the difficulty it was played on.
  for (let c = 1; c <= STORY_CHAPTERS; c++) for (let w = 1; w <= STORY_WAVES_PER_CHAPTER; w++) storyRecordWave(story, 'mara', c, w, null, 'easy');
  assert.deepEqual(story.campaigns.mara.difficulties, { easy: true, novice: false, hell: false });
  assert.equal(storyDifficultyClearedCount(story, 'easy'), 1);
  assert.equal(storyDifficultyCleared(story, 'easy'), false, 'one campaign is not all eleven');
  // Partial progress on other difficulties does not mark the campaign.
  assert.equal(story.campaigns.ellis.difficulties.hell, false);
  clearStoryOn(story, 'easy');
  assert.equal(storyDifficultyCleared(story, 'easy'), true);
  assert.equal(storyDifficultyCleared(story, 'novice'), false);
  assert.equal(storyDifficultyCleared(story, 'hell'), false);
  clearStoryOn(story, 'novice');
  assert.equal(storyDifficultyCleared(story, 'novice'), true);
  clearStoryOn(story, 'hell');
  assert.equal(storyDifficultyCleared(story, 'hell'), true);
  assert.equal(storyDifficultyClearedCount(story, 'hell'), STORY_ORDER.length);
  // Old saves: a campaign completed before difficulties existed counts as beaten on Hell.
  const migrated = sanitizeStory({ campaigns: { mara: { completed: true }, ellis: { completed: false } }, current: { campaignId: 'ellis', chapter: 2, wave: 3 } });
  assert.deepEqual(migrated.campaigns.mara.difficulties, { easy: false, novice: false, hell: true });
  assert.deepEqual(migrated.campaigns.ellis.difficulties, { easy: false, novice: false, hell: false });
  assert.equal(migrated.current.difficulty, 'hell');
  assert.equal(migrated.difficulty, 'hell');
  assert.equal(storyDifficultyCleared(migrated, 'hell'), false, 'only full 11-campaign clears count');
});

test('story: Easy, Novice and Hell rewards, permanent stat buffs and Bram\'s Computer Station grant', () => {
  mem.clear();
  const save = new SaveManager();
  assert.equal(save.storyStatMult(), 1);
  assert.equal(save.storyHellUnlocked(), false);
  const pistol = ALL_PLAYER_WEAPONS.find((w) => w.id === WAYNE_REVENGE_GUN_ID);
  const saveAny = (s) => { s.save(); return new SaveManager(); };
  // Easy: achievement only, no stat buff.
  clearStoryOn(save.data.story, 'easy');
  let msgs = save.syncStoryDifficultyRewards();
  assert.ok(save.data.achievements.story_easy);
  assert.ok(!save.data.achievements.story_novice && !save.data.achievements.story_hell);
  assert.ok(msgs.some((m) => /Easy Story/.test(m)));
  assert.equal(save.storyStatMult(), 1);
  assert.equal(save.weaponOwned(pistol), false);
  assert.equal(Game.prototype.canBuildKind.call({ save, survivorDef: { id: 'mara' }, bannedBuilds: new Set() }, WAYNE_REVENGE_TURRET_ID), false);
  // Novice: achievement and +20% permanent stats to all stats.
  clearStoryOn(save.data.story, 'novice');
  msgs = save.syncStoryDifficultyRewards();
  assert.ok(save.data.achievements.story_novice);
  assert.ok(!save.data.achievements.story_hell);
  assert.ok(msgs.some((m) => /Novice/.test(m)) && msgs.some((m) => /20%/.test(m)));
  assert.ok(Math.abs(save.storyStatMult() - 1.2) < 1e-12);
  const novGame = { save, hasPlayerSurvivor: () => false, resourceGainMult: Game.prototype.resourceGainMult };
  assert.ok(Math.abs(Game.prototype.resourceGainMult.call(novGame, 'cash') - 1.2) < 1e-12);
  assert.equal(save.weaponOwned(pistol), false);
  // The Novice buff survives a save and reload.
  let reloaded = saveAny(save);
  assert.ok(reloaded.data.achievements.story_novice);
  assert.ok(Math.abs(reloaded.storyStatMult() - 1.2) < 1e-12);
  // Hell: achievement, Wayne's Revenge turret and pistol, +1000% stats. The Novice and Hell buffs stack: 1.2 × 11 = 13.2.
  clearStoryOn(save.data.story, 'hell');
  msgs = save.syncStoryDifficultyRewards();
  assert.ok(save.data.achievements.story_hell);
  assert.ok(msgs.some((m) => /Hell/.test(m)) && msgs.some((m) => /Wayne's Revenge/.test(m)) && msgs.some((m) => /1000%/.test(m)));
  assert.equal(save.storyHellUnlocked(), true);
  assert.ok(Math.abs(save.storyStatMult() - 13.2) < 1e-12, 'Novice +20% and Hell +1000% stack');
  assert.equal(save.weaponOwned(pistol), true);
  assert.equal(Game.prototype.canBuildKind.call({ save, survivorDef: { id: 'mara' }, bannedBuilds: new Set() }, WAYNE_REVENGE_TURRET_ID), true);
  const hellGame = { save, hasPlayerSurvivor: () => false, resourceGainMult: Game.prototype.resourceGainMult };
  assert.ok(Math.abs(Game.prototype.resourceGainMult.call(hellGame, 'cash') - 13.2) < 1e-12);
  // The pistol stays equipped after reload; it is reset when it is not unlocked.
  save.data.selected.weapon = WAYNE_REVENGE_GUN_ID;
  reloaded = saveAny(save);
  assert.equal(reloaded.data.selected.weapon, WAYNE_REVENGE_GUN_ID);
  assert.ok(reloaded.data.achievements.story_hell);
  assert.ok(Math.abs(reloaded.storyStatMult() - 13.2) < 1e-12);
  // A fresh save cannot equip the pistol or build the turret.
  mem.clear();
  const fresh = new SaveManager();
  fresh.data.selected.weapon = WAYNE_REVENGE_GUN_ID;
  const clean = saveAny(fresh);
  assert.equal(clean.data.selected.weapon, 'pipe');
  assert.equal(clean.data.story.campaigns.mara.difficulties.hell, false);
  // Hell alone gives ×11 (no Novice buff), and Novice alone gives ×1.2.
  clearStoryOn(clean.data.story, 'hell');
  clean.syncStoryDifficultyRewards();
  assert.equal(clean.storyStatMult(), 11);
  assert.equal(clean.data.story.campaigns.mara.difficulties.novice, false);
  mem.clear();
  const noviceSave = new SaveManager();
  clearStoryOn(noviceSave.data.story, 'novice');
  noviceSave.syncStoryDifficultyRewards();
  assert.ok(Math.abs(noviceSave.storyStatMult() - 1.2) < 1e-12);
  assert.ok(!noviceSave.data.achievements.story_easy && !noviceSave.data.achievements.story_hell);
  // Bram's Computer Station grants every Story reward at once (Easy, Novice and Hell), even with no Story clears.
  mem.clear();
  const fresh2 = new SaveManager();
  fresh2.data.expansion.flags.secretComputerUsed = true;
  const bram = saveAny(fresh2);
  assert.equal(bram.data.story.campaigns.wayne.difficulties.hell, false);
  assert.equal(bram.storyEasyEarned(), true);
  assert.equal(bram.storyNoviceEarned(), true);
  assert.equal(bram.storyHellUnlocked(), true);
  assert.ok(bram.data.achievements.story_easy && bram.data.achievements.story_novice && bram.data.achievements.story_hell);
  assert.ok(Math.abs(bram.storyStatMult() - 13.2) < 1e-12, 'Bram grants the stacked Novice and Hell buffs');
  assert.equal(bram.weaponOwned(pistol), true);
  // Every character can build Wayne's Revenge and carry its pistol.
  for (const s of SURVIVORS) {
    assert.equal(Game.prototype.canBuildKind.call({ save: bram, survivorDef: s, bannedBuilds: new Set() }, WAYNE_REVENGE_TURRET_ID), true, `${s.id} can build Wayne's Revenge`);
    assert.equal(bram.weaponOwned(pistol), true, `${s.id} can use the pistol`);
  }
  for (const campaignId of STORY_ORDER) {
    assert.equal(Game.prototype.canBuildKind.call({ save: bram, survivorDef: { id: campaignId }, bannedBuilds: new Set() }, WAYNE_REVENGE_TURRET_ID), true, `${campaignId} can build Wayne's Revenge`);
  }
  // Using Bram's Computer Station in a match sets the flag first: the next sync grants all three achievements and toasts.
  delete bram.data.achievements.story_easy;
  delete bram.data.achievements.story_novice;
  delete bram.data.achievements.story_hell;
  bram.data.story.rewards = { easy: false, novice: false, hell: false };
  const bramMsgs = bram.syncStoryDifficultyRewards();
  assert.ok(bramMsgs.some((m) => /Easy Story/.test(m)));
  assert.ok(bramMsgs.some((m) => /Novice Story/.test(m)) && bramMsgs.some((m) => /20%/.test(m)));
  assert.ok(bramMsgs.some((m) => /Hell Story/.test(m)) && bramMsgs.some((m) => /Wayne's Revenge/.test(m)) && bramMsgs.some((m) => /1000%/.test(m)));
  assert.deepEqual(bram.data.story.rewards, { easy: true, novice: true, hell: true });
});

test('story: the stacked Novice and Hell stat buffs never change foot speed', () => {
  mem.clear();
  const mk = (useBram) => {
    const save = useBram ? new SaveManager() : new SaveManager();
    if (useBram) save.data.expansion.flags.secretComputerUsed = true;
    const game = {
      scene: { add() {} }, save, coopGuest: false,
      audio: { play() {} }, effects: { spawnBurst() {} }, ui: { flashDamage() {} },
      shake() {}, onPlayerDied() {}
    };
    return new Player(game, SURVIVORS.find((s) => s.id === 'mara'), { x: 0, z: 0 });
  };
  const plain = mk(false);
  const buffed = mk(true);
  assert.ok(Math.abs(buffed.storyMult - 13.2) < 1e-12, 'Hell and Novice buffs are active');
  assert.equal(buffed.moveSpeed, plain.moveSpeed, 'stat buffs do not change walk speed');
  assert.equal(buffed.sprintSpeed, plain.sprintSpeed, 'stat buffs do not change sprint speed');
  assert.ok(Math.abs(buffed.moveSpeed - 3.4) < 1e-9);
  assert.ok(buffed.maxHp > plain.maxHp, 'health still gets the stat buff');
  assert.ok(buffed.damageMult > plain.damageMult, 'damage still gets the stat buff');
});

test('story: Wayne\'s Revenge turret and pistol definitions and models', () => {
  const turret = STRUCTURES[WAYNE_REVENGE_TURRET_ID];
  assert.ok(turret);
  assert.equal(turret.name, "Wayne's Revenge");
  assert.equal(turret.behavior, 'wayneTurret');
  assert.equal(turret.modelKind, 'waynesRevenge');
  assert.equal(turret.rarity, 'mythic');
  assert.equal(turret.tier, 'legendary');
  assert.equal(turret.storyReward, 'hell');
  assert.equal(turret.damage, 10000000);
  assert.equal(turret.damage, WAYNE_REVENGE_TURRET_DAMAGE);
  assert.equal(turret.fireRate, 1.1);
  assert.equal(turret.range, 28);
  assert.equal(turret.rangePerLevel, 0, 'upgrades do not add range');
  assert.equal(turret.powerPerShot, 0);
  // Upgrade scaling: doubling damage and fire rate, flat range.
  const calc = Object.create(Structure.prototype);
  Object.assign(calc, { def: turret, level: 1, game: {} });
  assert.equal(calc.wayneRevengeDamageAt(1), 10000000);
  assert.equal(calc.wayneRevengeDamageAt(2), 20000000);
  assert.equal(calc.wayneRevengeDamageAt(3), 40000000);
  assert.ok(Math.abs(calc.wayneRevengeFireRateAt(1) - 1.1) < 1e-9);
  assert.ok(Math.abs(calc.wayneRevengeFireRateAt(2) - 2.2) < 1e-9);
  assert.ok(Math.abs(calc.wayneRevengeFireRateAt(3) - 4.4) < 1e-9);
  assert.equal(calc.turretRangeAt(1), 28);
  assert.equal(calc.turretRangeAt(6), 28);
  assert.equal(isTurretKind(WAYNE_REVENGE_TURRET_ID), true);
  assert.ok(BUILD_ORDER.includes(WAYNE_REVENGE_TURRET_ID));
  assert.ok(BUILD_ORDER.indexOf(WAYNE_REVENGE_TURRET_ID) < BUILD_ORDER.indexOf('expand'));
  assert.equal(BUILD_ORDER[BUILD_ORDER.length - 1], 'expand');
  const gun = ALL_PLAYER_WEAPONS.find((w) => w.id === WAYNE_REVENGE_GUN_ID);
  assert.ok(gun);
  assert.equal(gun.name, "Wayne's Revenge Pistol");
  assert.equal(gun.kind, 'gun');
  assert.equal(gun.rarity, 'mythic');
  assert.equal(gun.storyReward, 'hell');
  assert.equal(gun.flatDamage, 500000000);
  assert.equal(gun.flatDamage, WAYNE_REVENGE_GUN_DAMAGE);
  assert.equal(gun.homing, true);
  assert.equal(gun.convert, true);
  assert.ok(gun.range >= 100 && gun.damage > 0 && gun.cooldown > 0);
  // Models build without errors: gothic demonic turret with a rotating head and a demonic pistol.
  const group = buildStructure(WAYNE_REVENGE_TURRET_ID, 1);
  assert.ok(group && group.children.length > 0);
  assert.ok(group.userData.extras?.head, 'turret has an aiming head');
  const gunMesh = buildGunMesh(gun);
  assert.ok(gunMesh && gunMesh.children.length > 0);
});

test('story: Wayne\'s Revenge turret converts normal zombies and doubles damage and fire rate per upgrade', () => {
  const converted = [];
  const bossHits = [];
  const otherHits = [];
  const mkTarget = (extra) => ({
    alive: true, hitY: 1.2, visibleToTurrets: () => true,
    distTo(x, z) { return Math.hypot(this.x - x, this.z - z); },
    takeDamage(d, src) { (this.isBoss || this.isMini ? bossHits : otherHits).push([d, src]); },
    ...extra
  });
  const ally = mkTarget({ isWayneAlly: true, team: 'wayne', x: 0, z: 0.5, isZombie: false });
  const node = mkTarget({ isNode: true, team: 'wayne', x: 0, z: 0.6, isZombie: false });
  const zombie = mkTarget({ isZombie: true, isConverted: false, team: 'monster', x: 0, z: -3, name: 'Shambler' });
  const mini = mkTarget({ isMini: true, isZombie: false, team: 'monster', x: 4, z: 0 });
  const boss = mkTarget({ isBoss: true, isStoryBoss: true, isZombie: false, team: 'monster', x: 0, z: 6 });
  const st = Object.create(Structure.prototype);
  Object.assign(st, {
    dead: false, built: true, isHelper: false, def: STRUCTURES[WAYNE_REVENGE_TURRET_ID], behavior: 'wayneTurret', level: 1,
    slot: { x: 0, z: 0 }, room: {}, cooldown: 0, angle: 0, fireT: 0, trapAnimT: 0,
    extras: { head: { rotation: { x: 0, y: 0 } } },
    turretRangeAt() { return 28; },
    _triggerFire() {},
    game: {
      time: 5, monsters: [ally, node, zombie, mini, boss],
      convertEnemyToNpc(target, src) { converted.push([target, src]); this.monsters = this.monsters.filter((m) => m !== target); return {}; },
      effects: noFx(), audio: { play() {} }, emitNoise() {}
    }
  });
  // Nearest valid target is the zombie: it converts. Allies and nodes are ignored.
  Structure.prototype.update.call(st, 0.1);
  assert.deepEqual(converted.map(([t]) => t), [zombie]);
  assert.equal(converted[0][1], 'turret');
  assert.equal(otherHits.length, 0);
  assert.equal(bossHits.length, 0);
  // Next shot: the mini boss is nearest and takes exactly 10,000,000 from the turret.
  st.cooldown = 0;
  Structure.prototype.update.call(st, 0.1);
  assert.deepEqual(bossHits, [[10000000, 'turret']]);
  assert.ok(Math.abs(st.cooldown - 1 / 1.1) < 1e-9, 'level 1 fire rate is 1.1 /s');
  // Level 2 doubles damage and fire rate. Range stays the same.
  st.cooldown = 0; st.level = 2;
  Structure.prototype.update.call(st, 0.1);
  assert.deepEqual(bossHits, [[10000000, 'turret'], [20000000, 'turret']]);
  assert.ok(Math.abs(st.cooldown - 1 / 2.2) < 1e-9, 'level 2 fire rate is 2.2 /s');
  // Level 5 is 16x damage (160,000,000) and 16x fire rate (17.6 /s).
  st.cooldown = 0; st.level = 5;
  Structure.prototype.update.call(st, 0.1);
  assert.deepEqual(bossHits, [[10000000, 'turret'], [20000000, 'turret'], [160000000, 'turret']]);
  assert.ok(Math.abs(st.cooldown - 1 / 17.6) < 1e-9, 'level 5 fire rate is 17.6 /s');
  assert.equal(st.turretRangeAt(), 28, 'range stays the same at every level');
  assert.equal(converted.length, 1);
});

test('story: Wayne\'s Revenge Pistol homes, converts zombies and deals 500,000,000 to bosses', () => {
  const converted = [];
  const bossHits = [];
  const tracers = [];
  const ally = { alive: true, isWayneAlly: true, team: 'wayne', x: 0, z: 2, isZombie: true, takeDamage() { bossHits.push('ally'); } };
  const zombie = { alive: true, isZombie: true, isBoss: false, isMini: false, team: 'monster', x: 0, z: -5, name: 'Shambler' };
  const boss = { alive: true, isZombie: false, isBoss: true, isMini: false, isStoryBoss: true, team: 'monster', x: 12, z: 8, hp: 900000000, maxHp: 900000000, hitY: 2,
    takeDamage(d) { bossHits.push(d); this.hp -= d; } };
  const gun = ALL_PLAYER_WEAPONS.find((w) => w.id === WAYNE_REVENGE_GUN_ID);
  const player = { alive: true, x: 0, z: 0, facing: 0, weaponDef: gun, damageMult: 1, shopStatMult: 1 };
  const game = Object.create(Game.prototype);
  Object.assign(game, {
    player, time: 10, mode: 'endless', monsters: [ally, zombie, boss], aiSurvivors: [], save: null, story: null,
    effects: { ...noFx(), tracer(...args) { tracers.push(args); } },
    audio: { play() {} }, emitNoise() {}, shake() {},
    convertEnemyToNpc(target, source) { converted.push([target, source]); target.alive = false; this.monsters = this.monsters.filter((m) => m !== target); return {}; }
  });
  // The nearest valid enemy is behind the player, so only a homing bullet can hit it: the zombie converts.
  Game.prototype.resolvePlayerAttack.call(game, player);
  assert.deepEqual(converted.map(([t]) => t), [zombie]);
  assert.equal(converted[0][1], 'gun');
  assert.equal(bossHits.length, 0);
  assert.ok(tracers.some((t) => t[6] === '#ff2a2a'));
  // Next shot: the boss is the nearest valid enemy and takes exactly 500,000,000.
  Game.prototype.resolvePlayerAttack.call(game, player);
  assert.deepEqual(bossHits, [500000000]);
  assert.equal(boss.hp, 400000000);
  // The Corruption ally is never targeted or damaged.
  assert.ok(!converted.some(([t]) => t === ally));
  assert.ok(!bossHits.includes('ally'));
});

test('story: converted zombies become ally NPCs that claim free rooms or fight zombies', () => {
  const removed = { hit: false };
  const zombie = { alive: true, name: 'Shambler', isZombie: true, x: 3, z: 4, mesh: { visible: true, removeFromParent() { removed.hit = true; } } };
  const boss = { alive: true, isBoss: true, isZombie: false, x: 1, z: 1 };
  const toasts = [];
  const game = {
    scene: { add() {} }, time: 4, night: 2, phase: 'night', monsters: [zombie, boss], aiSurvivors: [], tempObjects: [],
    world: { rooms: [], nearestOpen: (x, z) => ({ x, z }) }, effects: noFx(), audio: { play() {} },
    ui: { toast: (t) => toasts.push(t) }, story: null, save: null, player: null,
    convertEnemyToNpc: Game.prototype.convertEnemyToNpc
  };
  assert.equal(game.convertEnemyToNpc(boss), null, 'bosses never convert');
  const bot = game.convertEnemyToNpc(zombie);
  assert.ok(bot && bot.wayneConverted === true);
  assert.equal(bot.ally, undefined);
  assert.equal(zombie.alive, false);
  assert.equal(removed.hit, true);
  assert.deepEqual(game.monsters, [boss]);
  assert.equal(game.aiSurvivors.length, 1);
  assert.equal(game.aiSurvivors[0], bot);
  assert.equal(bot.waveTag, 0, 'converted allies never count as wave raiders');
  assert.ok(toasts.some((t) => /ally NPC/.test(t)));
  // Converted NPCs fight zombies on sight, even without a room.
  assert.equal(SurvivorAI.prototype._shouldFight.call({ wayneConverted: true, hp: 100, maxHp: 160, traits: {} }, { monster: { x: 5, z: 0 }, dist: 12 }), true);
  // They ignore Corruption allies and Wayne himself, but they can attack enemy Wayne's nodes.
  const mkGame = (rooms, isWayne = false) => ({
    monsters: [
      { alive: true, isNode: true, team: 'wayne', x: 0, z: 0 },
      { alive: true, isWayneAlly: true, team: 'wayne', x: 0, z: 1 },
      { alive: true, isZombie: true, x: 0, z: 3, takeDamage() {} }
    ],
    story: { isWayne },
    world: { rooms, roomAt: () => null }, player: { alive: true, x: 0, z: 0 }, emitNoise() {}
  });
  const base = {
    wayneConverted: true, x: 0, z: 2, state: 'idle', room: null, spawn: { x: 0, z: 2 }, fought: null, sought: false,
    _startFight(m) { this.fought = m; this.state = 'fight'; },
    _seekRoom() { this.sought = true; }
  };
  const noRoom = Object.assign(Object.create(SurvivorAI.prototype), base, { game: mkGame([{ owner: 'player', slots: [] }]) });
  const near = Object.getOwnPropertyDescriptor(SurvivorAI.prototype, 'nearestMonster').get.call(noRoom);
  assert.equal(near.monster.isZombie, true, 'converted NPC ignores Wayne-side allies and picks the zombie');
  // Enemy Wayne's cursed nodes are valid targets for converted NPCs.
  const nodeOnly = Object.assign(Object.create(SurvivorAI.prototype), base, {
    game: { monsters: [{ alive: true, isNode: true, team: 'wayne', x: 0, z: 0 }], story: { isWayne: false }, emitNoise() {} }
  });
  const nodeNear = Object.getOwnPropertyDescriptor(SurvivorAI.prototype, 'nearestMonster').get.call(nodeOnly);
  assert.equal(nodeNear.monster.isNode, true, 'converted NPC can target enemy Wayne nodes');
  // In Wayne's own campaign the nodes belong to the player, so converted NPCs never hit them.
  nodeOnly.game.story = { isWayne: true };
  assert.equal(Object.getOwnPropertyDescriptor(SurvivorAI.prototype, 'nearestMonster').get.call(nodeOnly), null);
  // All rooms claimed: the converted NPC hunts the nearest zombie.
  noRoom._think();
  assert.equal(noRoom.state, 'fight');
  assert.equal(noRoom.fought.isZombie, true);
  // Free room exists: the converted NPC seeks and claims it instead of fighting.
  const freeRoom = Object.assign(Object.create(SurvivorAI.prototype), base, { game: mkGame([{ owner: null, slots: [{}, {}] }, { owner: 'player', slots: [] }]) });
  freeRoom._think();
  assert.equal(freeRoom.sought, true);
  assert.equal(freeRoom.fought, null);
});

test('story: converted NPCs never flee, claim their own room, build defences and fight zombies, bosses and mini bosses in any mode', () => {
  const mkBot = (monsters, rooms, extra = {}) => Object.assign(Object.create(SurvivorAI.prototype), {
    alive: true, state: 'idle', thinkTimer: 999, attackCd: 0, helpCd: 0, hunger: 100, hp: 140, maxHp: 160,
    traits: PERSONALITIES.Fighter, x: 0, z: 0, spawn: { x: 0, z: 0 }, room: null, raider: false, wayneConverted: true,
    sleeping: false, busy: 0, danger: null, speed: 0, fled: false, fought: null,
    char: { setAnim() {}, update() {}, speed: 0 },
    _sync() {}, _followPath() {}, _updateFight() {}, _think() { this.thought = true; }, _seekRoom() { this.sought = true; },
    _startFight(m) { this.fought = m; this.state = 'fight'; },
    _startFlee() { this.fled = true; },
    game: { mode: 'endless', world: { rooms, lineOfSight: () => true, scrap: [], path() { return null; } }, monsters },
    ...extra
  });
  const zombie = { alive: true, isZombie: true, x: 25, z: 0, name: 'Shambler' };
  const boss = { alive: true, isBoss: true, x: 10, z: 0, name: 'Nightmare' };
  const mini = { alive: true, isMini: true, x: 12, z: 0, name: 'Hound' };
  const freeRoom = { owner: null, slots: [{}, {}, {}, {}, {}, {}], center: { x: 0, z: 0 }, trait: 'normal', door: { hp: 100, maxHp: 100 }, structures: [] };
  // A far zombie must not make a converted NPC run away: it keeps its post and builds.
  const builder = mkBot([zombie], [{ ...freeRoom }, { owner: 'player', slots: [] }]);
  SurvivorAI.prototype.update.call(builder, 0.016);
  assert.equal(builder.fled, false);
  assert.equal(builder.state, 'idle');
  // Zombies, bosses and mini bosses near the NPC are fought on the NPC team.
  for (const enemy of [zombie, boss, mini]) {
    const close = { ...enemy, x: 6, z: 0 };
    const b = mkBot([close], [{ owner: 'player', slots: [] }]);
    SurvivorAI.prototype.update.call(b, 0.016);
    assert.equal(b.state, 'fight', `fights ${enemy.name}`);
    assert.equal(b.fought, close);
    assert.equal(b.fled, false);
  }
  // When every room is claimed, the converted NPC hunts the nearest enemy even far away.
  const hunter = mkBot([zombie], [{ owner: 'player', slots: [] }]);
  SurvivorAI.prototype.update.call(hunter, 0.016);
  assert.equal(hunter.state, 'fight');
  assert.equal(hunter.fought, zombie);
  // It claims a free room as its own room on your side.
  const room = { ...freeRoom, slots: [{}, {}, {}, {}, {}, {}], structures: [] };
  const claimer = mkBot([], [room], {
    cash: 450, scrap: 80,
    _seekRoom: SurvivorAI.prototype._seekRoom,
    _moveTo(x, z, state, cb) { cb?.(); },
  });
  claimer.game.claimRoom = (r, bot) => { r.owner = 'bot'; r.ai = bot; };
  claimer._seekRoom();
  assert.equal(room.owner, 'bot');
  assert.equal(claimer.room, room);
  // In that room it builds basic items in order: bed, turret, generator, gold ore, research table, more turret types, then simple defence.
  claimer.room = room;
  claimer.cash = 20000;
  claimer.scrap = 80;
  const kinds = [];
  for (let i = 0; i < 12; i++) {
    const plan = claimer._nextBuild();
    if (!plan) break;
    kinds.push(plan.id);
    room.structures.push({ kind: plan.id, built: true, dead: false, slot: { x: 0, z: 0 } });
  }
  assert.equal(kinds[0], 'bed');
  assert.equal(kinds[1], 'turret');
  assert.equal(kinds[2], 'generator');
  assert.equal(kinds[3], 'goldOre');
  assert.equal(kinds[4], 'researchStation');
  assert.ok(kinds.indexOf('turret') < kinds.indexOf('generator'), 'the gun turret comes before the generator');
  assert.ok(kinds.indexOf('generator') < kinds.indexOf('goldOre'), 'generator comes before the gold ore node');
  assert.ok(kinds.indexOf('goldOre') < kinds.indexOf('researchStation'), 'gold ore comes before the research table');
  for (const k of ['frostTurret', 'railTurret', 'missile', 'heavyTurret', 'longshotTurret']) {
    assert.ok(kinds.includes(k), `NPC places ${k}`);
  }
  assert.ok(kinds.indexOf('researchStation') < kinds.indexOf('barricade'), 'research table comes before simple defence');
  assert.ok(kinds.every((k) => isBasicBotBuild(k)), 'converted AI builds basic items only');
  assert.ok(!kinds.some((k) => ['godTurret', 'waynesRevenge', 'plasmaCannon', 'wayneTurret'].includes(k)));
  // The Assault Team helper can also build basic items only, including more turret types.
  const botGame = { createStructure: Game.prototype.createStructure, ui: { toast() {} }, structures: [] };
  assert.equal(Game.prototype.buildForBot.call(botGame, {}, room, 'godTurret'), null);
  assert.equal(Game.prototype.buildForBot.call(botGame, {}, room, 'waynesRevenge'), null);
  assert.equal(isBasicBotBuild('railTurret'), true);
  assert.equal(isBasicBotBuild('missile'), true);
  assert.equal(isBasicBotBuild('heavyTurret'), true);
  assert.equal(isBasicBotBuild('longshotTurret'), true);
  assert.equal(isBasicBotBuild('plasmaCannon'), false);
  // Converted NPCs always gather scrap for defences, even with a low-scavenge personality.
  const pile = { x: 2, z: 0 };
  const scav = mkBot([], [room], {
    room, cash: 50, scrap: 0, goalState: null,
    _think: SurvivorAI.prototype._think,
    _nextBuild: () => null, _nextUpgrade: () => null,
    _moveTo(x, z, state) { this.goalState = state; this.goal = { x, z }; }
  });
  scav.game.world.scrap = [pile];
  scav._think();
  assert.equal(scav.goalState, 'scavenge');
  assert.deepEqual(scav.goal, { x: 2, z: 0 });
});

test('story: Assault Team and converted NPCs gain +2000% attack and health per conversion, attack Wayne nodes and prioritize door upgrades', () => {
  // Stacking multiplier: 0 converts = x1, 1 = x21, 2 = x41 (+2000% per convert).
  assert.equal(Game.prototype.assaultTeamMult.call({ assaultConversions: 0 }), 1);
  assert.equal(Game.prototype.assaultTeamMult.call({ assaultConversions: 1 }), 21);
  assert.equal(Game.prototype.assaultTeamMult.call({ assaultConversions: 2 }), 41);

  // Two conversions: both converted NPCs reach 160 * 41 health, and the hired Assault Team gets the same buff.
  const z1 = { alive: true, name: 'Shambler', isZombie: true, x: 3, z: 4, mesh: { visible: true, removeFromParent() {} } };
  const z2 = { alive: true, name: 'Stalker', isZombie: true, x: 5, z: 4, mesh: { visible: true, removeFromParent() {} } };
  const helper = { kind: 'assaultHelper', built: true, dead: false, level: 1, def: STRUCTURES.assaultHelper, hp: 130, maxHp: 130,
    helperMaxHpAt: Structure.prototype.helperMaxHpAt, armoryLevel: Structure.prototype.armoryLevel };
  const game = {
    scene: { add() {} }, time: 4, night: 2, phase: 'night', monsters: [z1, z2], aiSurvivors: [], tempObjects: [],
    world: { rooms: [], nearestOpen: (x, z) => ({ x, z }) }, effects: noFx(), audio: { play() {} },
    ui: { toast() {} }, story: null, save: null, player: null, structures: [helper], assaultConversions: 0,
    convertEnemyToNpc: Game.prototype.convertEnemyToNpc,
    assaultTeamMult: Game.prototype.assaultTeamMult,
    refreshAssaultTeam: Game.prototype.refreshAssaultTeam
  };
  helper.game = game;
  const b1 = game.convertEnemyToNpc(z1, 'turret');
  assert.equal(game.assaultConversions, 1);
  assert.equal(b1.maxHp, 160 * 21);
  assert.equal(b1.hp, 160 * 21);
  assert.equal(helper.maxHp, 130 * 21);
  const b2 = game.convertEnemyToNpc(z2, 'gun');
  assert.equal(game.assaultConversions, 2);
  assert.equal(b2.maxHp, 160 * 41);
  assert.equal(b1.maxHp, 160 * 41, 'earlier converted allies also get the new buff');
  assert.equal(b1.hp, 160 * 41);
  assert.equal(helper.maxHp, 130 * 41);
  assert.equal(helper.hp, 130 * 41);

  // Converted NPC attack damage scales with the Assault Team buff and can hit Wayne's nodes.
  const hits = [];
  const nodeSpy = { alive: true, isNode: true, team: 'wayne', x: 0, z: 1,
    distTo(x, z) { return Math.hypot(this.x - x, this.z - z); }, takeDamage(d, s) { hits.push([d, s]); } };
  const bot = Object.assign(Object.create(SurvivorAI.prototype), {
    wayneConverted: true, alive: true, personality: 'Builder', hp: 100, maxHp: 100, x: 0, z: 0,
    state: 'fight', attackCd: 0, danger: nodeSpy, goal: null, path: null, speed: 0, facing: 0,
    char: { setAnim() {} },
    game: { monsters: [nodeSpy], story: { isWayne: false }, assaultConversions: 2,
      assaultTeamMult: Game.prototype.assaultTeamMult, emitNoise() {}, effects: noFx() }
  });
  SurvivorAI.prototype._updateFight.call(bot, 0.016);
  assert.deepEqual(hits, [[7 * 41, 'survivor']], 'converted NPC hits the Wayne node with +4000% attack at two converts');

  // Real node takes Assault Team hits, but not Defender hits.
  const node = new StoryNode({
    scene: { add() {} }, time: 1, effects: noFx(), audio: { play() {} }, story: { isWayne: false },
    expMods: {}, expRunMods: {}, onStoryNodeDestroyed() {}
  }, { x: 0, z: 1, hp: 5000, team: 'wayne' });
  assert.equal(node.takeDamage(100, 'assault'), 100);
  assert.equal(node.hp, 4900);
  assert.equal(node.takeDamage(100, 'helper'), 0, 'Defenders cannot hurt cursed nodes');

  // Hired Assault Team helpers pick enemy Wayne's nodes, bosses and mini bosses; never own nodes in Wayne's campaign.
  const assist = {
    x: 0, z: 0, kind: 'assaultHelper',
    game: { helperMode: 'hunt', story: { isWayne: false }, world: { rooms: [] }, monsters: [nodeSpy] },
    _assaultMode: Structure.prototype._assaultMode, _isHunterMonster: Structure.prototype._isHunterMonster,
    _nearestMonster: Structure.prototype._nearestMonster, _pickAssaultTarget: Structure.prototype._pickAssaultTarget
  };
  assert.equal(Structure.prototype._pickAssaultTarget.call(assist), nodeSpy);
  assist.game.story = { isWayne: true };
  assert.equal(Structure.prototype._pickAssaultTarget.call(assist), null, "Wayne's own campaign nodes are never attacked");

  // AI priority: upgrade the door before turrets, generator and the gold ore node.
  const room = {
    owner: 'bot', slots: [{}, {}, {}], center: { x: 0, z: 0 }, structures: [{ kind: 'bed', built: true, dead: false }],
    door: { level: 1, hp: 100, maxHp: 100, broken: false, diamond: false }
  };
  const planner = Object.assign(Object.create(SurvivorAI.prototype), {
    room, cash: 500, scrap: 100, traits: PERSONALITIES.Builder, state: 'idle', wayneConverted: false,
    _buildPlanList: SurvivorAI.prototype._buildPlanList,
    _moveTo(x, z, state, cb) { this.plannedState = state; cb?.(); }, _seekRoom() {}
  });
  planner.game = {
    phase: 'prep', monsters: [], world: { rooms: [room], scrap: [], path: () => null }, story: null,
    upgradeDoorForBot: Game.prototype.upgradeDoorForBot,
    effects: noFx()
  };
  planner.game.world.upgradeDoor = (r) => { r.door.level++; return true; };
  SurvivorAI.prototype._think.call(planner);
  assert.equal(planner.plannedState, 'upgradeDoor');
  assert.equal(room.door.level, 2, 'the bot upgrades its door first');
  assert.equal(planner.cash, 340, 'the bot pays the door upgrade cost');
  assert.equal(room.structures.length, 1, 'no turret, generator or gold ore before the door upgrade');
  // Bots pay cash only: doors that cost gold and power are left for the player.
  assert.equal(Game.prototype.upgradeDoorForBot.call({ world: { upgradeDoor: () => true } }, { spend: () => true }, { owner: 'bot', door: { level: 6, broken: false } }), false);
});

test('story: converted NPCs stay in their room, sleep for cash and take only scrap inside the room', () => {
  const bed = { kind: 'bed', built: true, dead: false, slot: { x: 1, z: 1 }, incomeAt: () => 5 };
  const room = {
    owner: 'bot', center: { x: 0, z: 0 }, trait: 'normal',
    contains: (x, z) => Math.abs(x) < 3 && Math.abs(z) < 2.5,
    slots: [{ x: 1, z: 1, structure: bed }], structures: [bed],
    door: { level: 6, hp: 100, maxHp: 100, broken: false, diamond: false }
  };
  const makeBot = (cash, scrap, scrapPiles) => Object.assign(Object.create(SurvivorAI.prototype), {
    room, alive: true, state: 'idle', wayneConverted: true, traits: PERSONALITIES.Builder,
    x: 0, z: 0, cash, scrap, sleeping: false, busy: 0, hp: 160, maxHp: 160,
    goalState: null, goal: null,
    _think: SurvivorAI.prototype._think, _nextBuild: () => null, _nextUpgrade: () => null,
    _nearestScrapInRoom: SurvivorAI.prototype._nearestScrapInRoom,
    _moveTo(x, z, state) { this.goalState = state; this.goal = { x, z }; },
    game: { phase: 'prep', monsters: [], world: { rooms: [room], scrap: scrapPiles, path: () => null }, story: null }
  });
  // Scrap in the hall must not pull a converted NPC out of its room: it goes to bed to earn cash instead.
  const hallPile = { x: 12, z: 0, taken: false, amount: 20 };
  const b1 = makeBot(50, 0, [hallPile]);
  b1._think();
  assert.equal(b1.goalState, 'sleep', 'converted NPC waits in bed for cash, not hall scrap');
  assert.equal(hallPile.taken, false);
  // Scrap inside the room is still collected.
  const roomPile = { x: 1, z: 0, taken: false, amount: 20 };
  const b2 = makeBot(50, 0, [roomPile]);
  b2._think();
  assert.equal(b2.goalState, 'scavenge');
  assert.deepEqual(b2.goal, { x: 1, z: 0 });
});

test('story: NPCs claim dead owners\' rooms and raid a claimed room in prep', () => {
  // An NPC can take over a dead owner's room without the security room.
  const toasts = [];
  const deadRoom = {
    name: 'Room 2', owner: 'bot', ownerDead: true, ai: { name: 'Ivo' }, wayneOwned: false,
    structures: [], slots: [], center: { x: 4, z: 0 },
    door: { level: 2, broken: true, locked: true, hp: 0, maxHp: 300, diamond: false, x: 4, z: 3 }
  };
  const fake = {
    world: { rooms: [deadRoom], refreshDoor(r) { r.door.maxHp = 300; }, addAdjoiningDoor() {} },
    audio: { play() {} }, effects: noFx(), ui: { toast: (t) => toasts.push(t), openBuild() {} },
    tutorial: null, save: null, matchStats: {}, playerRoom: null, player: null, coopPlayers: [],
    hasPlayerSurvivor: () => false,
    securityUnlocked: () => false
  };
  const bot = Object.assign(Object.create(SurvivorAI.prototype), {
    alive: true, name: 'Rook', wayneConverted: false, hostile: false, raidRoom: null, raidOwner: null, room: null, cash: 0
  });
  assert.equal(Game.prototype.claimRoom.call(fake, deadRoom, bot), true);
  assert.equal(deadRoom.owner, 'bot');
  assert.equal(deadRoom.ai, bot);
  assert.equal(deadRoom.ownerDead, false);
  assert.equal(deadRoom.door.broken, false);
  assert.equal(deadRoom.door.locked, false);
  assert.ok(toasts.some((t) => /took over Room 2/.test(t)));
  // The player still needs the security room to take a dead room.
  deadRoom.owner = 'bot'; deadRoom.ownerDead = true; deadRoom.ai = null;
  assert.equal(Game.prototype.claimRoom.call(fake, deadRoom, 'player', false), false);
  fake.securityUnlocked = () => true;
  assert.equal(Game.prototype.claimRoom.call(fake, deadRoom, 'player', false), true);
  assert.equal(fake.playerRoom, deadRoom);

  // A survivor with no room picks a claimed room in prep, breaks its door, kills the owner and claims it.
  const owner = {
    alive: true, name: 'Otto', hp: 30, x: 2, z: 1,
    takeDamage(d) { this.hp -= d; if (this.hp <= 0) { this.alive = false; this.game.onSurvivorDied(this, this); } }
  };
  const target = {
    name: 'Room 7', owner: 'bot', ai: owner, ownerDead: false, wayneOwned: false, center: { x: 2, z: 1 },
    structures: [], slots: [], contains: () => true,
    door: { x: 2, z: 3, approachX: 2, approachZ: 4, hp: 40, maxHp: 300, broken: false, diamond: false, level: 1, locked: false }
  };
  const player = { alive: true, hp: 50, maxHp: 100, x: 3, z: 1, hits: 0, takeDamage(d, s, from) { this.hp -= d; this.hits++; this.lastHit = [d, s, from]; if (this.hp <= 0) this.alive = false; } };
  const game = {
    phase: 'prep', mode: 'solo', player,
    world: {
      rooms: [target],
      attackDoor(r, dmg) { const d = r.door; d.hp -= dmg; if (d.hp <= 0) { d.hp = 0; d.broken = true; return true; } return false; },
      lineOfSight: () => true, path: () => null,
      moveWithCollision(x, z, dx, dz) { return { x: x + dx, z: z + dz }; }
    },
    effects: noFx(), audio: { play() {} }, ui: { toast() {} }, emitNoise() {},
    claimRoom(room, actor) { if (room.owner && !room.ownerDead) return false; room.owner = 'bot'; room.ai = actor; room.ownerDead = false; return true; },
    onDoorBroken() {},
    onSurvivorDied(who) { who.alive = false; if (who === owner) target.ownerDead = true; }
  };
  owner.game = game;
  const raider = Object.assign(Object.create(SurvivorAI.prototype), {
    game, name: 'Rook', x: 2, z: 5, facing: 0, radius: 0.38, maxSpeed: 2.6, speed: 0, alive: true, hp: 100, maxHp: 100,
    attackCd: 0, footTimer: 0, personality: 'Fighter', traits: PERSONALITIES.Fighter, wayneConverted: false,
    hostile: false, raidRoom: null, raidOwner: null, room: null, spawn: { x: 2, z: 5 }, state: 'idle', thinkTimer: 0,
    char: { setAnim() {} },
    _startRaid: SurvivorAI.prototype._startRaid, _updateRaid: SurvivorAI.prototype._updateRaid,
    _walkRaid: SurvivorAI.prototype._walkRaid, _claimRaidRoom: SurvivorAI.prototype._claimRaidRoom,
    _pickRaidRoom: SurvivorAI.prototype._pickRaidRoom, _roomOwnerEntity: SurvivorAI.prototype._roomOwnerEntity,
    _endRaid: SurvivorAI.prototype._endRaid, _tryRaid: SurvivorAI.prototype._tryRaid,
    _canClaim: SurvivorAI.prototype._canClaim
  });
  assert.equal(raider._tryRaid(game), true);
  assert.equal(raider.state, 'raidDoor');
  assert.equal(raider.raidRoom, target);
  assert.equal(raider.hostile, false, 'an NPC room raid is not hostile to the player');
  for (let i = 0; i < 120 && !raider.room; i++) {
    raider.attackCd = 0;
    raider._updateRaid(0.05);
  }
  assert.equal(target.door.broken, true, 'the raider breaks the door');
  assert.equal(owner.alive, false, 'the raider kills the owner');
  assert.equal(target.ownerDead || target.ai === raider, true);
  assert.equal(target.owner, 'bot');
  assert.equal(target.ai, raider, 'the raider claims the room');
  assert.equal(raider.room, target);
  assert.equal(raider.state, 'idle');

  // At night the same raider stops and fights monsters from the hall instead.
  target.owner = 'bot'; target.ai = owner; target.ownerDead = false; owner.alive = true; raider.room = null;
  raider._startRaid(target);
  game.phase = 'night';
  raider._updateRaid(0.05);
  assert.equal(raider.state, 'idle');
  assert.equal(raider.raidRoom, null);

  // A raid on the player's room makes that NPC hostile, and converted allies never pick the player's room.
  const playerRoom = {
    name: 'Your room', owner: 'player', ownerDead: false, wayneOwned: false, center: { x: 0, z: 0 }, slots: [], structures: [],
    door: { x: 0, z: 2, hp: 100, maxHp: 100, broken: false, diamond: false }
  };
  game.phase = 'prep';
  game.world.rooms = [playerRoom];
  const rival = Object.assign(Object.create(SurvivorAI.prototype), { ...raider, x: 0, z: 4, room: null, raidRoom: null, hostile: false });
  assert.equal(rival._tryRaid(game), true);
  assert.equal(rival.hostile, true, 'the player can fight back');
  assert.equal(Game.prototype._playerTargetableNpc.call({ story: null }, rival), true);
  assert.equal(Game.prototype._playerTargetableNpc.call({ story: null }, { alive: true, wayneConverted: true, hostile: true }), false);
  assert.equal(Game.prototype._playerTargetableNpc.call({ story: null }, { alive: true, hostile: false }), false);
  const ally = Object.assign(Object.create(SurvivorAI.prototype), { ...raider, x: 0, z: 4, room: null, raidRoom: null, hostile: false, wayneConverted: true });
  assert.equal(ally._pickRaidRoom(), null, 'converted allies never raid the player\'s room');
});

test('story: full run snapshot saves base layout, structures, levels, traps, security, guards and converted allies', () => {
  const mkSlot = (x, z) => ({ x, z, structure: null });
  const s0 = mkSlot(0, 0), s1 = mkSlot(1, 0), s2 = mkSlot(2, 0), s3 = mkSlot(3, 0);
  const st = (kind, level, slot, on = false) => ({ kind, level, built: true, dead: false, hp: 50, buildProgress: 1, on, slot });
  const structures = [st('turret', 4, s0), st('guardHelper', 3, s1), st('electricTrap', 2, s2), st('camera', 1, s3, true)];
  for (const s of structures) s.slot.structure = s;
  const playerRoom = {
    owner: 'player', expandLevel: 0, slots: [s0, s1, s2, s3], structures,
    door: { level: 3, hp: 77, maxHp: 120, broken: false, locked: true, diamond: false, bonus: 1.2, shieldHp: 0, shieldMax: 0 }
  };
  const botSlot = mkSlot(0, 0);
  const bed = st('bed', 2, botSlot);
  const botRoom = {
    owner: 'bot', expandLevel: 0, slots: [botSlot], structures: [bed],
    door: { level: 1, hp: 60, maxHp: 60, broken: false, locked: false, diamond: false, bonus: 1, shieldHp: 0, shieldMax: 0 }
  };
  const bot = { alive: true, wayneConverted: true, def: { id: 'mara' }, personality: 'Builder', name: 'Converted Shambler', x: 2, z: 3, cash: 120, scrap: 30, hp: 160, maxHp: 160, room: botRoom };
  const fake = {
    state: 'playing', mode: 'solo', coopGuest: false, coop: false,
    story: { id: 'mara', chapter: 2, wave: 3, difficulty: 'hell', isCorruption: false, isWayne: false, storyPaused: false, converted: 2, alert: 0, guardianCharges: 2, wayneUpgrades: {} },
    player: { alive: true, x: 1, z: 2, facing: 0.5, hp: 88, stamina: 70, hunger: 60 },
    world: { rooms: [playerRoom, botRoom] }, mapDef: { id: 'blackwood' }, survivorDef: { id: 'mara' },
    difficulty: { id: 'standard' }, horde: false, endless: true, night: 3, maxNights: 50,
    phase: 'night', timer: 12, phaseLen: 90, time: 44,
    resources: { cash: 1234, scrap: 56, power: 78, research: 9, gold: 2, ore: 0 },
    blood: 0, matchStats: { built: 5 }, monsterKillBuffs: {}, genieUses: 0, survivorAbilityCd: {},
    wayneDiamondUnlocked: false, assaultConversions: 2, playerRoom,
    aiSurvivors: [bot], save: { data: {}, save() { this.saved = true; } },
    _storyRunEligible: Game.prototype._storyRunEligible,
    _runSnapshotRooms: Game.prototype._runSnapshotRooms,
    _buildRunSnapshot: Game.prototype._buildRunSnapshot,
    _saveStoryRun: Game.prototype._saveStoryRun
  };
  assert.equal(Game.prototype._saveStoryRun.call(fake, true), true);
  const snap = fake.save.data.storyRun;
  assert.equal(snap.v, 1);
  assert.equal(snap.opts.mode, 'story');
  assert.equal(snap.opts.storyCampaign, 'mara');
  assert.equal(snap.opts.storyChapter, 2);
  assert.equal(snap.opts.storyWave, 3);
  assert.equal(snap.night, 3);
  assert.equal(snap.phase, 'prep');
  assert.equal(snap.timer, 20);
  assert.equal(snap.rooms.length, 2);
  const pr = snap.rooms[0], br = snap.rooms[1];
  assert.equal(pr.owner, 'player');
  assert.deepEqual(pr.structures.map((s) => [s.kind, s.level, s.slot]), [['turret', 4, 0], ['guardHelper', 3, 1], ['electricTrap', 2, 2], ['camera', 1, 3]]);
  assert.equal(pr.structures[3].on, true);
  assert.equal(pr.door.level, 3);
  assert.equal(pr.door.locked, true);
  assert.equal(pr.door.bonus, 1.2);
  assert.equal(br.owner, 'bot');
  assert.deepEqual(br.structures.map((s) => [s.kind, s.level, s.slot]), [['bed', 2, 0]]);
  assert.equal(snap.bots.length, 1);
  assert.equal(snap.bots[0].room, 1);
  assert.equal(snap.bots[0].def, 'mara');
  assert.equal(snap.story.converted, 2);
  assert.equal(snap.story.assaultConversions, 2);
  assert.equal(snap.resources.cash, 1234);
  // The story snapshot survives a save reload, and a non-story snapshot is rejected in that slot.
  const save = new SaveManager();
  save.data.storyRun = snap;
  save.save();
  const again = new SaveManager();
  assert.equal(again.data.storyRun.opts.storyCampaign, 'mara');
  assert.equal(again.data.storyRun.rooms[0].structures[0].level, 4);
  again.data.storyRun = { v: 1, opts: { mode: 'solo', mapId: 'blackwood' } };
  again.save();
  assert.equal(new SaveManager().data.storyRun, null);
});

test('story: Continue restores base rooms, structure levels and slots, doors, converted allies and buffs', () => {
  const mkRoom = () => ({
    name: 'Room', owner: null, ownerIsPlayer: false, ownerDead: false, trait: '', structures: [], expandLevel: 0, expanded: false,
    door: { side: 'north', level: 1, bonus: 1, diamond: false, maxHp: 100, hp: 100, broken: false, locked: false },
    slots: [{ x: 10, z: 10, structure: null }, { x: 11, z: 10, structure: null }, { x: 12, z: 10, structure: null }, { x: 13, z: 10, structure: null }]
  });
  const rooms = [mkRoom(), mkRoom(), mkRoom()];
  const game = {
    mode: 'solo', coopGuest: false,
    story: { id: 'mara', chapter: 2, wave: 3, difficulty: 'hell', isCorruption: false, isWayne: false, converted: 0, alert: 0, guardianCharges: 2, wayneUpgrades: {} },
    world: { rooms, refreshDoor() {}, _doorVisual() {}, _doorShieldVisual() {}, addAdjoiningDoor() {}, start: { x: 0, z: 0 }, nearestOpen: (x, z) => ({ x, z }) },
    player: { x: 0, z: 0, facing: 0, hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, hunger: 100 },
    resources: { cash: 0, scrap: 0, power: 0, research: 0, gold: 0, ore: 0 },
    matchStats: {}, blood: 0, genieUses: 0, night: 1, maxNights: 50, time: 0, horde: true, endless: true,
    phase: 'night', timer: 5, phaseLen: 90, hordePrep: false, survivorAbilityCd: {}, wayneDiamondUnlocked: false,
    scene: { add() {} }, structures: [], tempObjects: [], aiSurvivors: [], quality: { shadows: false },
    expandRoom() {}, startNight() {}, applyWayneDiamond() {}, syncPlayerRoom() {},
    survivorAbilities() { return []; }, ui: { toast() {}, initMinimap() {}, setAbilities() {} },
    save: { data: {} }, assaultConversions: 0,
    assaultTeamMult: Game.prototype.assaultTeamMult,
    refreshAssaultTeam: Game.prototype.refreshAssaultTeam,
    _restoreStoryRun: Game.prototype._restoreStoryRun
  };
  const snap = {
    v: 1, night: 3, maxNights: 50, phase: 'night', timer: 4, phaseLen: 90, assaultConversions: 2,
    resources: { cash: 900, scrap: 70, power: 150, research: 12, gold: 3, ore: 0 },
    playerRoomIndex: 0, player: { x: 10.5, z: 12, facing: 1, hp: 70, stamina: 80, hunger: 90 },
    story: { campaignId: 'mara', chapter: 2, wave: 3, difficulty: 'hell', converted: 2, assaultConversions: 2, alert: 0, guardianCharges: 2, wayneUpgrades: {} },
    bots: [{ def: 'mara', personality: 'Builder', name: 'Converted Shambler', x: 30, z: 30, cash: 120, scrap: 30, hp: 160, maxHp: 160, wayneConverted: true, room: 1 }],
    rooms: [
      { i: 0, owner: 'player', expandLevel: 0, door: { level: 2, hp: 88, maxHp: 150, broken: false, locked: false, diamond: false, bonus: 1, shieldHp: 0, shieldMax: 0 },
        structures: [{ kind: 'turret', level: 4, slot: 2, built: true, hp: 100, on: false }, { kind: 'guardHelper', level: 3, slot: 1, built: true, hp: 80, on: false }, { kind: 'electricTrap', level: 2, slot: 0, built: true, hp: 50, on: false }, { kind: 'camera', level: 1, slot: 3, built: true, hp: 30, on: true }] },
      { i: 1, owner: 'bot', expandLevel: 0, door: { level: 1, hp: 100, maxHp: 100, broken: false, locked: false, diamond: false, bonus: 1, shieldHp: 0, shieldMax: 0 },
        structures: [{ kind: 'bed', level: 2, slot: 0, built: true, hp: 60, on: false }] }
    ]
  };
  const ok = Game.prototype.restoreContinue.call(game, snap);
  assert.equal(ok, true);
  const [r0, r1] = rooms;
  assert.equal(r0.owner, 'player');
  assert.equal(r0.door.level, 2);
  assert.deepEqual(r0.structures.map((s) => [s.kind, s.level, r0.slots.indexOf(s.slot)]), [['turret', 4, 2], ['guardHelper', 3, 1], ['electricTrap', 2, 0], ['camera', 1, 3]]);
  assert.equal(r1.owner, 'bot');
  assert.deepEqual(r1.structures.map((s) => [s.kind, s.level]), [['bed', 2]]);
  assert.equal(game.phase, 'prep');
  assert.equal(game.timer, 20);
  assert.equal(game.night, 3);
  assert.equal(game.resources.cash, 900);
  assert.equal(game.player.x, 10.5);
  // Converted ally comes back, claims its saved room again, and the Assault Team buff stacks as before.
  Game.prototype._restoreStoryRun.call(game, snap);
  assert.equal(game.story.converted, 2);
  assert.equal(game.assaultConversions, 2);
  assert.equal(game.aiSurvivors.length, 1);
  const ally = game.aiSurvivors[0];
  assert.equal(ally.wayneConverted, true);
  assert.equal(ally.name, 'Converted Shambler');
  assert.equal(ally.room, r1);
  assert.equal(r1.ai, ally);
  assert.equal(ally.maxHp, 160 * 41);
});
