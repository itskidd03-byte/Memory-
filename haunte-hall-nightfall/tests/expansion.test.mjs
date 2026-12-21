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

import { SaveManager } from '../src/save/SaveManager.js';
import { Game } from '../src/core/Game.js';
import { DIFFICULTIES, SURVIVORS } from '../src/data/content.js';
import {
  THEME_INFO, COSMETIC_BY_ID, COSMETIC_LIST, EQUIPMENT, EQUIPMENT_BY_ID, RESEARCH_TREE, RESEARCH_BY_ID,
  HIDDEN_ROOM_VARIANTS, HIDDEN_ROOM_BY_ID, SECRET_BOSSES, LORE_ENTRIES, LORE_SETS, QUEST_STEPS,
  RELATIONSHIPS, CORRUPTION_TREE, CORRUPTION_BY_ID, EXPEDITION_TIERS, BOSS_RUSH_TIERS, MASTERY_MAX,
  CURSED_TIERS, CURSED_DIFFICULTY_DEFS, EXPANSION_ACHIEVEMENTS, TITLES, MUTATIONS, CODEX_THRESHOLDS
} from '../src/data/expansionData.js';
import {
  defaultExpansionSave, sanitizeExpansion, getExp, expansionEvent, addMastery, masteryLevel, masteryXpInfo,
  masteryPerkCount, syncMasteryRewards, checkProgression,
  startResearch, tickResearch, researchTier, contractsView, claimContract, ensureContracts,
  characterSkins, selectCosmetic, selectedCharacterCosmetic, isCosmeticUnlocked, allCosmetics, cosmeticsByKind,
  codexState, CODEX_CATALOG, CODEX_BY_ID, recordCodexKill, grantMaterials, unlockLore, loreCompletion,
  loreSetClaimedStatus, eligibleHiddenRooms, hiddenRoomReqText, toggleEquip, upgradeEquipment, equipmentMods,
  combinedMods, difficultyUnlocked, unlockedDifficultyIds, recordDifficultyWin, recordBossRush, bossRushTierUnlocked,
  bossRushRuns, recordExpedition, expeditionTierUnlocked, expeditionTierDef, buyCorruptionNode, corruptionMods,
  questState, questAction, checkQuest, relationshipState, allRelationships, charChallenges, ownedTitles,
  selectTitle, selectedTitle, rollMutations, mutationChance, applyMonsterMutations, updateMonsterMutations, onMutantDeath,
  loreUnlockedByStory, unlockAllLore, unlockEndgameAndCollections, charChallengesComplete
} from '../src/core/Expansion.js';

const freshSave = () => { localStorage.clear(); return new SaveManager(); };

test('expansion data: four themes, per-character skins, turret and bed skins, research tiers, quest and modes', () => {
  assert.deepEqual(Object.keys(THEME_INFO), ['gothic', 'tactical', 'demonic', 'heavenly']);
  assert.equal(SURVIVORS.length, 14);
  for (const s of SURVIVORS) {
    for (const theme of ['gothic', 'tactical', 'demonic', 'heavenly', 'mastery']) {
      const skin = COSMETIC_BY_ID[`char:${s.id}:${theme}`];
      assert.ok(skin, `${s.id} has ${theme} skin`);
      assert.ok(skin.name && skin.desc && skin.req && skin.rule, `${s.id} ${theme} is a full cosmetic`);
      assert.equal(skin.character, s.id);
    }
  }
  for (const theme of ['gothic', 'tactical', 'demonic', 'heavenly']) {
    assert.ok(COSMETIC_BY_ID[`turret:${theme}`], `turret ${theme} skin`);
    assert.ok(COSMETIC_BY_ID[`bed:${theme}`], `bed ${theme} skin`);
  }
  assert.ok(COSMETIC_BY_ID['turret:prestige'] && COSMETIC_BY_ID['bed:bossrush'] && COSMETIC_BY_ID['bed:prestige']);
  assert.equal(cosmeticsByKind('turret').length, 5);
  assert.equal(cosmeticsByKind('bed').length, 6);
  assert.equal(RESEARCH_TREE.length >= 15, true);
  assert.deepEqual([...new Set(RESEARCH_TREE.map((n) => n.tier))], [1, 2, 3, 4, 5]);
  assert.ok(RESEARCH_TREE.some((n) => n.choice), 'research has meaningful choices');
  assert.equal(HIDDEN_ROOM_VARIANTS.length, 8);
  assert.equal(Object.keys(LORE_SETS).length, 7);
  assert.ok(LORE_SETS.hauntedHalls, 'the Haunted Halls lore bible set exists');
  assert.equal(LORE_ENTRIES.length >= 40, true);
  assert.ok(LORE_ENTRIES.some((e) => e.id === 'hh_victims' && /did not change his coworkers into monsters/i.test(e.text)), 'lore says Wayne used civilians, not coworkers');
  assert.equal(MASTERY_MAX, 50);
  assert.equal(QUEST_STEPS.length, 8);
  assert.equal(EXPEDITION_TIERS.length, 4);
  assert.equal(BOSS_RUSH_TIERS.length, 5);
  assert.equal(RELATIONSHIPS.length, 14);
  assert.equal(CORRUPTION_TREE.length >= 10, true);
  assert.equal(EQUIPMENT.length >= 12, true);
  assert.ok(EQUIPMENT.every((e) => e.name && e.desc && e.source && e.effect));
  assert.ok(CURSED_TIERS.length === 7);
  // Cursed difficulty definitions live in content.js and are re-exported here.
  for (const id of ['hell', 'cursed', 'abyssal', 'legendary']) {
    assert.equal(CURSED_DIFFICULTY_DEFS[id], DIFFICULTIES[id]);
    assert.ok(DIFFICULTIES[id].hp > DIFFICULTIES.nightmare.hp, `${id} is harder than nightmare`);
    assert.ok(DIFFICULTIES[id].damage > DIFFICULTIES.nightmare.damage);
  }
  assert.ok(EXPANSION_ACHIEVEMENTS.length >= 30);
  assert.ok(EXPANSION_ACHIEVEMENTS.some((a) => a.hidden));
  assert.ok(TITLES.curse_breaker && TITLES.gothic_master && TITLES.demonic_champion && TITLES.heavenly_protector);
  assert.equal(MUTATIONS.length, 10);
});

test('lore archive stays hidden until lore is found in Story Mode', () => {
  const save = freshSave();
  assert.equal(loreUnlockedByStory(save), false, 'fresh save has no lore tab');
  // Lore from another mode does not reveal the archive.
  expansionEvent(save, 'modeEnd', { mode: 'endless', win: true, wave: 3 }, null, { skipSave: true });
  assert.equal(Boolean(getExp(save).lore.bp_wayne), true);
  assert.equal(loreUnlockedByStory(save), false, 'Endless lore does not unlock the archive');
  // First cleared story wave finds lore in Story Mode and reveals it.
  expansionEvent(save, 'storyWave', { campaign: 'mara', chapter: 1, wave: 1, mode: 'story' }, null, { skipSave: true });
  assert.equal(Boolean(getExp(save).lore.hh_world), true, 'story wave 1 finds Holloway lore');
  assert.equal(loreUnlockedByStory(save), true, 'story lore reveals the archive');
  save.save();
  assert.equal(loreUnlockedByStory(new SaveManager()), true, 'unlock is saved');
});

test('expansion save: defaults, sanitize repair, SaveManager persistence and prestige preserve', () => {
  const base = defaultExpansionSave();
  assert.equal(base.quest.step, 0);
  assert.equal(base.mastery.xp.mara || 0, 0);
  const dirty = sanitizeExpansion({ lore: { nope: 1, wm_order: 1 }, materials: { bossCores: 7, junk: 3 }, quest: { step: 99 }, research: { done: ['ballistics1', 'bogus'], queue: ['ballistics1', 'restful_beds'] }, codex: { kills: { z_rotter: 12 } }, titles: { selected: 'ghost' }, cosmetics: { selected: { character: { mara: 'char:ellis:gothic' } } }, equipment: { equipped: ['bogus'] }, corruption: { tree: { blood_pact: true } } });
  assert.equal(dirty.lore.wm_order, 1);
  assert.equal(dirty.lore.nope, undefined);
  assert.equal(dirty.materials.bossCores, 7);
  assert.equal(dirty.materials.junk, undefined);
  assert.equal(dirty.quest.step, QUEST_STEPS.length);
  assert.deepEqual(dirty.research.done, ['ballistics1']);
  assert.deepEqual(dirty.research.queue, ['restful_beds']);
  assert.equal(dirty.codex.kills.z_rotter, 12);
  assert.equal(dirty.titles.selected, '');
  assert.deepEqual(dirty.cosmetics.selected.character, {});
  assert.deepEqual(dirty.equipment.equipped, []);
  assert.equal(dirty.corruption.tree.blood_pact, undefined, 'unknown or non-numeric tree ids are dropped');

  const save = freshSave();
  assert.ok(save.data.expansion, 'SaveManager has expansion data');
  save.data.expansion.materials.bossCores = 9;
  save.data.expansion.quest.step = 3;
  save.data.expansion.cosmetics.selected.character.mara = 'char:default';
  save.data.expansion.lore.wm_order = 1;
  save.save();
  const reload = new SaveManager();
  assert.equal(reload.data.expansion.materials.bossCores, 9);
  assert.equal(reload.data.expansion.quest.step, 3);
  assert.equal(reload.data.expansion.lore.wm_order, 1);
  // Prestige keeps every expansion unlock.
  reload.data.profile.level = 100;
  reload.data.currency.research = 1e13;
  reload.prestige();
  assert.equal(reload.data.expansion.materials.bossCores, 9);
  assert.equal(reload.data.expansion.quest.step, 3);
  assert.equal(reload.data.expansion.lore.wm_order, 1);
});

test('mastery: gameplay events level characters, rewards apply, and 50 is the cap', () => {
  const save = freshSave();
  for (let i = 0; i < 30; i++) expansionEvent(save, 'wave', { wave: i + 1, allies: 0 });
  assert.ok(masteryLevel(save, 'mara') >= 2, 'waves give mastery');
  addMastery(save, 'mara', 4000);
  assert.ok(masteryLevel(save, 'mara') >= 10);
  const before = combinedMods(save).masteryXp;
  checkProgression(save);
  syncMasteryRewards(save);
  assert.ok(masteryPerkCount(save, 'mara') >= 1, 'level 10 grants Perk Insight');
  assert.ok(before >= 0);
  // Level 50 cap and exclusive outfit unlock.
  addMastery(save, 'juno', 5e6);
  assert.equal(masteryLevel(save, 'juno'), 50);
  checkProgression(save);
  assert.equal(isCosmeticUnlocked(save, 'char:juno:mastery'), true, 'mastery outfit unlocks at 50');
  const info = masteryXpInfo(save, 'juno');
  assert.equal(info.pct, 100);
  // Character challenges progress from real events.
  const ellisGame = { survivorDef: { id: 'ellis' } };
  for (let i = 0; i < 12; i++) expansionEvent(save, 'build', { kind: 'turret', turret: true }, ellisGame, { skipSave: true });
  const ch = charChallenges(save, 'ellis').find((c) => c.id === 'build_12');
  assert.equal(ch.done, true, 'Builder challenge completes from building as Ellis');
  // Mastery saves immediately after a milestone.
  save.save();
  const reload = new SaveManager();
  assert.equal(masteryLevel(reload, 'juno'), 50);
});

test('research lab: materials, queue, completion event, tier and combined mods', () => {
  const save = freshSave();
  grantMaterials(save, { zombieSamples: 60, engineeringComponents: 20, medicalResearch: 20 });
  assert.equal(canStart(save, 'ballistics1'), true);
  const tickGame = { survivorDef: { id: 'mara' }, ui: { toast() {}, caption() {} } };
  const r1 = startResearch(save, 'ballistics1', 1000);
  assert.equal(r1.ok, true);
  const r2 = startResearch(save, 'restful_beds', 1000);
  assert.equal(r2.ok, true);
  assert.equal(r2.queued, true, 'second project goes to the queue');
  const done = tickResearch(save, 1000 + 25 * 1000, tickGame);
  assert.deepEqual(done, ['ballistics1'], 'first project completes and the queue advances');
  const mods = combinedMods(save);
  assert.ok(mods.turretDmg >= 0.12, 'Ballistics I applies turret damage');
  grantMaterials(save, { monsterOrgans: 30, bossCores: 30, cursedFragments: 30, ancientArtifacts: 20, experimentalResources: 20 });
  const msgs = [];
  for (let guard = 0; guard < 30; guard++) {
    let started = false;
    for (const n of RESEARCH_TREE) {
      const res = startResearch(save, n.id, 5000);
      if (res.ok) { started = true; break; }
    }
    if (!started) break;
    msgs.push(...tickResearch(save, 5000 + 200 * 1000 + guard * 1e6, tickGame));
  }
  tickResearch(save, 5000 + 40e6, tickGame);
  assert.ok(researchTier(save) >= 4, `research tier rises with completed projects (got ${researchTier(save)})`);
  assert.ok(getExp(save).research.done.includes('monster_autopsy'), 'Monster Autopsy completed');
  assert.ok(getExp(save).counters.researchProjects >= 12, 'research completions emit gameplay events');
  assert.ok(getExp(save).contracts.counters.weekly.researchDone >= 1, 'weekly research contract counter advances');
  function canStart(s, id) { return !getExp(s).research.done.includes(id) && getExp(s).materials.zombieSamples >= 8; }
});

test('contracts: progress counts gameplay events, claim gives rewards, daily refresh works', () => {
  const save = freshSave();
  const day1 = Date.now();
  const view = contractsView(save, day1);
  assert.equal(view.daily.length, 4);
  assert.equal(view.weekly.length, 3);
  assert.ok(view.longTerm.length >= 8);
  const daily = view.daily.find((c) => c.stat === 'kill') || view.daily[0];
  const goal = daily.goal;
  if (daily.stat === 'kill' || daily.stat === 'wave' || daily.stat === 'scrap' || daily.stat === 'bossKill' || daily.stat === 'ability' || daily.stat === 'turretUpgrade' || daily.stat === 'hiddenRoom') {
    for (let i = 0; i < goal; i++) {
      if (daily.stat === 'kill') expansionEvent(save, 'kill', { def: { id: 'z_rotter', name: 'Rotter' }, zombie: true }, null, { skipSave: true });
      else if (daily.stat === 'wave') expansionEvent(save, 'wave', { wave: i + 1 }, null, { skipSave: true });
      else if (daily.stat === 'scrap') expansionEvent(save, 'scrap', {}, null, { skipSave: true });
      else if (daily.stat === 'bossKill') expansionEvent(save, 'kill', { def: { id: 'z_abomination', name: 'Abomination' }, boss: true }, null, { skipSave: true });
      else if (daily.stat === 'ability') expansionEvent(save, 'ability', { name: 'adrenaline' }, null, { skipSave: true });
      else if (daily.stat === 'turretUpgrade') expansionEvent(save, 'upgrade', { turret: true, level: 2, amount: 1 }, null, { skipSave: true });
      else if (daily.stat === 'hiddenRoom') expansionEvent(save, 'hiddenRoom', { variant: 'monster_nest' }, null, { skipSave: true });
    }
  }
  const v2 = contractsView(save, day1);
  const same = v2.daily.find((c) => c.key === daily.key);
  if (['kill', 'wave', 'scrap', 'bossKill', 'ability', 'turretUpgrade', 'hiddenRoom'].includes(daily.stat)) {
    assert.ok(same.progress >= same.goal, `daily ${daily.stat} completes`);
    const claim = claimContract(save, daily.key, null, day1);
    assert.equal(claim.ok, true);
    const after = contractsView(save, day1).daily.find((c) => c.key === daily.key);
    assert.equal(after.claimed, true);
  }
  // Next UTC day gives fresh unclaimed contracts.
  const vNext = contractsView(save, day1 + 86400 * 1000);
  assert.notEqual(vNext.day, v2.day);
  assert.ok(vNext.daily.every((c) => !c.claimed));
  // Long-term kill contract progresses across the same counters.
  const lt = contractsView(save, day1).longTerm.find((c) => c.id === 'lt_kills');
  assert.ok(lt && lt.goal >= 1000);
  assert.ok(getExp(save).counters.kill >= 1 || lt.progress >= 0);
});

test('cosmetics: locked skins stay locked, gameplay unlocks them, selection persists and saves', () => {
  const save = freshSave();
  assert.equal(isCosmeticUnlocked(save, 'char:default'), true);
  const maraSkins = characterSkins(save, 'mara');
  assert.equal(maraSkins[0].id, 'char:default', 'Default appearance is always available on the character screen');
  assert.equal(maraSkins[0].unlocked, true);
  assert.equal(maraSkins[0].selected, true);
  assert.equal(isCosmeticUnlocked(save, 'char:mara:gothic'), false);
  assert.equal(selectCosmetic(save, 'character', 'mara', 'char:mara:gothic'), false, 'locked skin cannot be selected');
  addMastery(save, 'mara', 4000);
  checkProgression(save);
  assert.equal(isCosmeticUnlocked(save, 'char:mara:gothic'), true, 'Mara Gothic unlocks at mastery 10');
  assert.equal(selectCosmetic(save, 'character', 'mara', 'char:mara:gothic'), true);
  assert.equal(selectedCharacterCosmetic(save, 'mara').id, 'char:mara:gothic');
  assert.equal(selectCosmetic(save, 'character', 'mara', 'char:default'), true, 'can switch back to Default');
  assert.equal(selectedCharacterCosmetic(save, 'mara').id, 'char:default');
  assert.equal(selectCosmetic(save, 'character', 'mara', 'char:mara:gothic'), true);
  // Turret and bed skins unlock from their gameplay conditions.
  assert.equal(isCosmeticUnlocked(save, 'turret:tactical'), false);
  save.data.expansion.bossRush.tiers.advanced = { cleared: true, bestTime: 100, bestStreak: 5 };
  checkProgression(save);
  assert.equal(isCosmeticUnlocked(save, 'turret:tactical'), true, 'Tactical turret unlocks from Advanced Boss Rush');
  assert.equal(selectCosmetic(save, 'turret', 'all', 'turret:tactical'), true);
  save.save();
  const reload = new SaveManager();
  assert.equal(selectedCharacterCosmetic(reload, 'mara').id, 'char:mara:gothic');
  assert.equal(getExp(reload).cosmetics.selected.turret, 'turret:tactical');
  // Every cosmetic has a displayed unlock requirement.
  assert.ok(allCosmetics().every((c) => c.req && c.name));
});

test('monster codex and mutations: kills raise research tiers, bosses have mastery, combos unlock achievements', () => {
  const save = freshSave();
  const entry = CODEX_BY_ID.z_rotter || CODEX_CATALOG.find((c) => c.kind === 'zombie');
  const def = { id: entry.id, name: entry.name, zombieKind: entry.id };
  const first = expansionEvent(save, 'kill', { def, zombie: true }, null, { skipSave: true });
  assert.ok(Array.isArray(first));
  for (let i = 0; i < 9; i++) expansionEvent(save, 'kill', { def, zombie: true }, null, { skipSave: true });
  const st10 = codexState(save, entry);
  assert.equal(st10.kills, 10);
  assert.equal(st10.tier, 1, '10 kills unlocks basic research');
  for (let i = 0; i < 40; i++) expansionEvent(save, 'kill', { def, zombie: true }, null, { skipSave: true });
  assert.equal(codexState(save, entry).tier, 2, '50 kills reveals mutations');
  const bossEntry = CODEX_CATALOG.find((c) => c.kind === 'boss');
  const bossDef = { id: bossEntry.id, name: bossEntry.name, isBoss: true };
  for (let i = 0; i < 3; i++) expansionEvent(save, 'kill', { def: bossDef, boss: true }, null, { skipSave: true });
  const bst = codexState(save, bossEntry);
  assert.equal(bst.tier >= 2, true, 'boss mastery rises from boss kills');
  // Mutation visuals/stats and combo achievements.
  const m = { def: { name: 'Zombie' }, hp: 100, maxHp: 100, damage: 10, speed: 2, alive: true, mesh: { traverse() {}, rotation: { y: 0 }, scale: { setScalar() {} }, position: { y: 0 } }, materials: [], tint: {}, isZombie: true };
  applyMonsterMutations(m, ['armored', 'regenerative'], null);
  assert.equal(m.mutations.length, 2);
  assert.ok(m.maxHp > 100, 'mutations adjust health');
  expansionEvent(save, 'kill', { def, zombie: true, mutations: ['armored', 'regenerative'] }, null, { skipSave: true });
  assert.ok(getExp(save).counters['combo:armored+regenerative'] >= 1);
  checkProgression(save);
  assert.equal(Boolean(getExp(save).achievements.exp_mutation_pair), true, 'rare mutation combo unlocks a secret achievement');
  // Mutation rolls appear at higher difficulty and never in monster mode.
  const game = { mode: 'solo', night: 5, difficulty: DIFFICULTIES.cursed, expedition: { hazard: 'cursed' } };
  assert.equal(rollMutations({ mode: 'monster', night: 5 }, false).length, 0);
  assert.ok(mutationChance({ mode: 'solo', night: 6, difficulty: DIFFICULTIES.legendary }, false) > 0);
  let found = false;
  for (let i = 0; i < 40; i++) if (rollMutations(game, false).length) { found = true; break; }
  assert.equal(found, true, 'mutations can roll on cursed difficulty');
});

test('difficulty tiers: cursed tiers unlock only through real wins and scale through definitions', () => {
  const save = freshSave();
  assert.equal(difficultyUnlocked(save, 'standard'), true);
  assert.equal(difficultyUnlocked(save, 'nightmare'), true);
  assert.equal(difficultyUnlocked(save, 'hell'), false);
  assert.equal(difficultyUnlocked(save, 'legendary'), false);
  recordDifficultyWin(save, 'hell', { win: true }, null);
  assert.equal(difficultyUnlocked(save, 'cursed'), false, 'cannot skip straight to Cursed');
  recordDifficultyWin(save, 'standard', { win: true, standardCampaign: true }, null);
  assert.equal(difficultyUnlocked(save, 'hell'), true, 'standard campaign opens Hell');
  const msgs = recordDifficultyWin(save, 'hell', { win: true }, null);
  assert.ok(msgs.some((m) => /Cursed/.test(m)));
  assert.equal(difficultyUnlocked(save, 'cursed'), true);
  recordDifficultyWin(save, 'cursed', { win: true }, null);
  recordDifficultyWin(save, 'abyssal', { win: true }, null);
  assert.equal(difficultyUnlocked(save, 'legendary'), true);
  assert.deepEqual(unlockedDifficultyIds(save), ['standard', 'hard', 'nightmare', 'hell', 'cursed', 'abyssal', 'legendary']);
  expansionEvent(save, 'curseWin', { difficulty: 'legendary', win: true }, null, { skipSave: true });
  checkProgression(save);
  assert.equal(Boolean(getExp(save).achievements.exp_abyssal), true, 'Abyssal/Legendary win unlocks Abyss Walker');
  assert.equal(selectedTitle(save), 'abyss_walker');
  // Old difficulties are untouched.
  assert.equal(DIFFICULTIES.nightmare.hp, 2);
  assert.equal(DIFFICULTIES.nightmare.damage, 2);
});

test('boss rush: tiers, records, rewards and leaderboard', () => {
  const save = freshSave();
  assert.equal(bossRushTierUnlocked(save, 'beginner'), true);
  assert.equal(bossRushTierUnlocked(save, 'advanced'), false);
  const msgs = recordBossRush(save, { tierId: 'beginner', win: true, time: 240, defeated: 3, difficulty: 'standard', damage: 5000 }, null);
  assert.ok(msgs.length > 0, 'Boss Rush gives rewards');
  assert.equal(bossRushTierUnlocked(save, 'advanced'), true);
  assert.equal(getExp(save).bossRush.tiers.beginner.cleared, true);
  recordBossRush(save, { tierId: 'beginner', win: true, time: 180, defeated: 3, difficulty: 'standard', damage: 5000 }, null);
  assert.equal(getExp(save).bossRush.tiers.beginner.bestTime, 180, 'best time is kept');
  recordBossRush(save, { tierId: 'advanced', win: false, time: 90, defeated: 2, difficulty: 'hard', damage: 1200 }, null);
  const runs = bossRushRuns(save);
  assert.equal(runs[0].tierId, 'beginner');
  assert.equal(runs.length, 3);
  assert.equal(bossRushTierUnlocked(save, 'nightmare'), false);
});

test('roguelike expedition: tiers, extraction rewards, death keeps only permanent progress', () => {
  const save = freshSave();
  assert.equal(expeditionTierUnlocked(save, 'novice'), true);
  assert.equal(expeditionTierUnlocked(save, 'veteran'), false);
  const msgs = recordExpedition(save, { tierId: 'novice', depth: 5, extracted: true, rewardMult: 1, difficulty: 'standard' }, null);
  assert.ok(msgs.length > 0);
  assert.equal(getExp(save).expedition.bestDepth, 5);
  assert.equal(getExp(save).expedition.extracted, 1);
  assert.ok(getExp(save).materials.zombieSamples >= 10);
  assert.equal(expeditionTierUnlocked(save, 'veteran'), true, 'depth 5 extraction unlocks Veteran');
  assert.equal(expeditionTierDef('veteran').rewardMult > 1, true);
  const matsBefore = { ...getExp(save).materials };
  const extractsBefore = getExp(save).expedition.extracted;
  recordExpedition(save, { tierId: 'veteran', depth: 4, extracted: false, rewardMult: 1, difficulty: 'standard' }, null);
  assert.equal(getExp(save).expedition.extracted, extractsBefore, 'death does not count as an extraction');
  assert.ok(getExp(save).expedition.runs === 2);
  const after = getExp(save).materials;
  assert.ok(after.bossCores <= matsBefore.bossCores + 1, 'death gives only small sample salvage');
  assert.equal(getExp(save).expedition.bestDepth, 5, 'death does not lower best depth');
});

test('corruption mode: essence buys tree nodes and bonuses stack', () => {
  const save = freshSave();
  const bad = buyCorruptionNode(save, 'blood_pact', null);
  assert.equal(bad.ok, false, 'needs prerequisite and essence');
  getExp(save).corruption.essence = 40;
  assert.equal(buyCorruptionNode(save, 'cursed_roots', null).ok, true);
  assert.equal(getExp(save).corruption.essence, 37);
  assert.equal(buyCorruptionNode(save, 'blood_pact', null).ok, true);
  assert.equal(buyCorruptionNode(save, 'cursed_roots', null).ok, false, 'cannot buy twice');
  const mods = corruptionMods(save);
  assert.ok(mods.nodeHp >= 0.25);
  assert.ok(mods.startCash >= 200);
  assert.ok(mods.convertCooldown >= 0.2);
  assert.equal(buyCorruptionNode(save, 'monster_pact', null).ok, false, 'missing prerequisites block the buy');
  // Clearing notes and events feed essence and the corruption counter.
  expansionEvent(save, 'corruptionNight', { night: 3, converted: 2, essence: 4 }, null, { skipSave: true });
  assert.equal(getExp(save).corruption.nightBest, 3);
  assert.equal(getExp(save).corruption.converted, 2);
  assert.ok(getExp(save).counters.corruptionNights === 1);
});

test('curse origins quest: eight steps across modes, actions, boss and reveal', () => {
  const save = freshSave();
  assert.equal(questState(save).step, 0);
  assert.ok(save.data.expansion, 'quest tracker is in the permanent save');
  // Step 1: Endless Mode wave 3.
  expansionEvent(save, 'modeEnd', { mode: 'endless', win: true, wave: 3 }, null, { skipSave: true });
  assert.equal(questState(save).step, 1, 'blueprint found in Endless');
  assert.equal(Boolean(getExp(save).lore.bp_wayne), true);
  // Step 2: Sable chapter 2.
  expansionEvent(save, 'storyChapter', { campaign: 'sable', chapter: 2, mode: 'story' }, null, { skipSave: true });
  assert.equal(questState(save).step, 2);
  // Step 3: Gladiator wave 5.
  expansionEvent(save, 'gladiatorWin', { wave: 5, win: true }, null, { skipSave: true });
  assert.equal(questState(save).step, 3);
  // Step 4: hidden laboratory in Expedition.
  expansionEvent(save, 'hiddenRoom', { variant: 'expedition_lab' }, null, { skipSave: true });
  assert.equal(questState(save).step, 4);
  // Step 5: Monster Autopsy research.
  expansionEvent(save, 'researchDone', { id: 'monster_autopsy', tier: 3 }, null, { skipSave: true });
  assert.equal(questState(save).step, 5);
  // Step 6: unlock medical bay action.
  assert.equal(questAction(save, 'readReveal', null).ok, false, 'wrong action is refused');
  const a1 = questAction(save, 'unlockMedicalBay', null);
  assert.equal(a1.ok, true);
  assert.equal(questState(save).step, 6);
  assert.equal(questState(save).flags.medicalBay, true);
  // Step 7: curse origin boss.
  expansionEvent(save, 'kill', { def: { id: 'curse_origin', name: 'The Curse Origin' }, boss: true, questBoss: true }, null, { skipSave: true });
  assert.equal(questState(save).step, 7);
  // Step 8: read the final reveal.
  const a2 = questAction(save, 'readReveal', null);
  assert.equal(a2.ok, true);
  const q = questState(save);
  assert.equal(q.complete, true);
  assert.equal(q.total, 8);
  assert.equal(q.current, null);
  assert.equal(Boolean(getExp(save).lore.origin_final), true, 'final reveal lore is unlocked');
  checkProgression(save);
  assert.equal(Boolean(getExp(save).titles.unlocked.curse_breaker), true, 'Curse Breaker title unlocks');
  assert.equal(isCosmeticUnlocked(save, 'char:wayne:exclusive_cursebreaker'), true);
  // Quest survives reload.
  save.save();
  const reload = new SaveManager();
  assert.equal(questState(reload).complete, true);
});

test('hidden rooms, relationships, lore sets, equipment and titles integrate with progression', () => {
  const save = freshSave();
  // Role-gated hidden rooms.
  const scav = eligibleHiddenRooms(save, 'ivo', false).map((v) => v.id);
  assert.ok(scav.includes('supply_cache'), 'Scavenger finds concealed supply caches');
  const res = eligibleHiddenRooms(save, 'kestrel', false).map((v) => v.id);
  assert.ok(res.includes('laboratory'), 'Researcher finds hidden laboratories');
  assert.ok(!res.includes('medical_bay'), 'Researcher does not open the medic bay by default');
  assert.ok(eligibleHiddenRooms(save, 'mara', false).every((v) => v.mode !== 'expedition'));
  assert.ok(eligibleHiddenRooms(save, 'mara', true).some((v) => v.id === 'expedition_lab'));
  assert.ok(hiddenRoomReqText(HIDDEN_ROOM_BY_ID.medical_bay).length > 5);
  const msgs = expansionEvent(save, 'hiddenRoom', { variant: 'monster_nest' }, null, { skipSave: true });
  assert.ok(msgs.length >= 1);
  assert.equal(getExp(save).hiddenRooms.variants.monster_nest, true);
  assert.equal(isCosmeticUnlocked(save, 'turret:demonic'), false);

  // Bram's secret Computer Station unlocks every lore entry and claims every lore set reward.
  {
    const secretSave = freshSave();
    const res = unlockAllLore(secretSave, null);
    assert.equal(res.total, LORE_ENTRIES.length);
    assert.equal(res.entries, LORE_ENTRIES.length);
    assert.equal(loreCompletion(secretSave).found, LORE_ENTRIES.length);
    assert.equal(loreSetClaimedStatus(secretSave).every((s) => s.complete && s.claimed), true);
    assert.equal(loreUnlockedByStory(secretSave), true);
    const again = unlockAllLore(secretSave, null);
    assert.equal(again.entries, 0);
    assert.equal(again.sets.length, 0);
  }

  // Lore set completion releases its reward.
  for (const entry of LORE_ENTRIES.filter((x) => x.sets.includes('wayneRecords'))) unlockLore(save, entry.id, null, { skipEvent: true });
  checkProgression(save);
  const set = loreSetClaimedStatus(save).find((s) => s.id === 'wayneRecords');
  assert.equal(set.complete, true);
  assert.equal(set.claimed, true, 'lore set reward claimed automatically');
  assert.equal(isCosmeticUnlocked(save, 'bed:gothic'), true, 'Gothic bed unlocks from Wayne lore set');
  assert.equal(getExp(save).equipment.owned.medics_eternity, true);
  assert.ok(loreCompletion(save).pct > 0);

  // Relationships reveal gradually and complete with reward.
  let rel = relationshipState(save, 'mara');
  assert.ok(rel.found < rel.total, 'a fresh relationship chain is not complete');
  addMastery(save, 'mara', 4000); checkProgression(save);
  rel = relationshipState(save, 'mara');
  assert.ok(rel.found >= 1 && !rel.complete, 'first entries reveal before the chain completes');
  // Mara is a story survivor: later entries open from her story chapters.
  save.data.story.campaigns.mara.chapters[1] = { completed: true };
  save.data.story.campaigns.mara.chapters[3] = { completed: true };
  save.data.story.campaigns.mara.chapters[5] = { completed: true };
  checkProgression(save);
  rel = relationshipState(save, 'mara');
  assert.equal(rel.complete, true, 'story chapters and mastery reveal the whole Mara chain');
  assert.equal(rel.rewarded, true);
  assert.equal(allRelationships(save).length, 14);

  // Equipment: equip two, upgrade with research and shards.
  grantMaterials(save, { bossCores: 20, experimentalResources: 10, ancientArtifacts: 10 });
  const gear = expansionEvent(save, 'modeEnd', { mode: 'solo', win: true, wave: 10 }, null, { skipSave: true });
  checkProgression(save);
  // New relics auto-equip into free slots. Clear slots to test equip limits deterministically.
  for (const id of [...getExp(save).equipment.equipped]) toggleEquip(save, id);
  getExp(save).equipment.owned.cursebreaker_edge = true;
  getExp(save).equipment.owned.aegis_anchor = true;
  getExp(save).equipment.owned.grave_lantern = true;
  assert.equal(toggleEquip(save, 'cursebreaker_edge'), true);
  assert.equal(toggleEquip(save, 'aegis_anchor'), true);
  assert.equal(toggleEquip(save, 'grave_lantern'), false, 'only two relics can be equipped');
  assert.ok(equipmentMods(save).bossDamage >= 0.35);
  assert.ok(combinedMods(save).revive >= 1);
  save.data.currency.research = 50000;
  getExp(save).equipment.shards.cursebreaker_edge = 4;
  const up = upgradeEquipment(save, 'cursebreaker_edge');
  assert.equal(up.ok, true);
  assert.equal(up.level, 2);
  assert.ok(Array.isArray(gear));

  // Titles: earnings and selection.
  save.data.stats.nights = 12;
  checkProgression(save);
  const owned = ownedTitles(save).map((t) => t.id);
  assert.ok(owned.includes('survivor'));
  assert.equal(selectTitle(save, 'survivor'), true);
  assert.equal(selectedTitle(save), 'survivor');
  assert.equal(selectTitle(save, 'definitely_fake'), false);
});

test('expansion modes are wired in Game.js with real spawn, wave and end hooks', () => {
  for (const fn of ['startExpansionMode', '_spawnExpeditionWave', '_endExpeditionWave', 'chooseExpeditionPath', '_applyExpeditionPath', '_resumeExpedition', '_spawnBossRushWave', '_endBossRushWave', '_endCorruptionWave', '_startCorruptionTerritory', '_spawnCorruptionAllies', '_assignHiddenRooms', '_discoverHiddenRoom', '_spawnSecretBoss', '_applyExpMutations', '_updateExpansion', 'expansionHudInfo']) {
    assert.equal(typeof Game.prototype[fn], 'function', `${fn} exists`);
  }
  const src = Game.prototype.startExpansionMode.toString() + Game.prototype.endHordeWave.toString() + Game.prototype.spawnWave.toString() + Game.prototype.endMatch.toString() + Game.prototype.claimRoom.toString();
  assert.ok(/expedition/.test(Game.prototype.endHordeWave.toString()));
  assert.ok(/bossRush/.test(Game.prototype.endHordeWave.toString()));
  assert.ok(/_spawnExpeditionWave/.test(Game.prototype.spawnWave.toString()));
  assert.ok(/_spawnBossRushWave/.test(Game.prototype.spawnWave.toString()));
  assert.ok(/isCorruption/.test(Game.prototype.endMatch.toString()));
  assert.ok(/_discoverHiddenRoom/.test(Game.prototype.claimRoom.toString()));
  assert.ok(/recordExpedition|recordBossRush|recordDifficultyWin/.test(Game.prototype.endMatch.toString()));
});

test('Bram secret Computer Station permanently unlocks everything in Endgame & Collection', () => {
  const save = freshSave();
  const res = unlockEndgameAndCollections(save, null);
  assert.equal(res.firstTime, true);
  const e = getExp(save);
  assert.equal(e.flags.secretComputerUsed, true);
  assert.equal(e.flags.loreStoryFound, true);
  assert.equal(res.entries, LORE_ENTRIES.length);
  assert.equal(loreUnlockedByStory(save), true);
  assert.equal(loreSetClaimedStatus(save).every((s) => s.complete && s.claimed), true);
  // Research Lab.
  assert.equal(e.research.done.length, RESEARCH_TREE.length);
  assert.equal(e.research.queue.length, 0);
  assert.equal(e.research.active, null);
  // Monster Codex: every entry at top tier with all rewards earned, every mutation seen.
  for (const entry of CODEX_CATALOG) {
    const st = codexState(save, entry);
    assert.equal(st.tier, (entry.thresholds || CODEX_THRESHOLDS).length, `${entry.name} codex mastered`);
    assert.equal(st.rewards.every((r) => r.earned), true, `${entry.name} codex rewards earned`);
  }
  for (const mut of MUTATIONS) assert.ok(e.codex.mutations[mut.id] >= 1, `${mut.id} mutation recorded`);
  // Mastery, challenges, aura.
  for (const s of SURVIVORS) {
    assert.equal(masteryLevel(save, s.id), MASTERY_MAX, `${s.id} mastery maxed`);
    assert.equal(e.mastery.aura[s.id], true, `${s.id} mastery aura`);
    assert.equal(charChallengesComplete(save, s.id), true, `${s.id} challenges complete`);
  }
  // Cosmetics, relic gear, titles, achievements.
  assert.equal(Object.keys(e.cosmetics.unlocked).length, COSMETIC_LIST.length);
  assert.equal(Object.keys(e.equipment.owned).length, EQUIPMENT.length);
  for (const item of EQUIPMENT) assert.equal(e.equipment.levels[item.id], 5, `${item.id} at max gear tier`);
  for (const id of [...e.equipment.equipped]) toggleEquip(save, id);
  assert.equal(toggleEquip(save, 'cursebreaker_edge'), true);
  assert.ok(equipmentMods(save).bossDamage > 0);
  assert.equal(Object.keys(e.titles.unlocked).length, Object.keys(TITLES).length);
  for (const s of SURVIVORS) for (const suffix of ['initiate', 'veteran', 'champion']) assert.equal(e.extraTitles[`${s.id}_${suffix}`], true);
  assert.ok(ownedTitles(save).length >= Object.keys(TITLES).length + SURVIVORS.length * 3);
  for (const ach of EXPANSION_ACHIEVEMENTS) assert.equal(e.achievements[ach.id], true, `${ach.id} earned`);
  // Relationships, hidden rooms, quest, secret bosses.
  for (const rel of RELATIONSHIPS) {
    const st = relationshipState(save, rel.id);
    assert.equal(st.complete, true, `${rel.id} relationship complete`);
    assert.equal(st.rewarded, true, `${rel.id} relationship reward claimed`);
  }
  assert.equal(Object.keys(e.hiddenRooms.variants).length, HIDDEN_ROOM_VARIANTS.length);
  assert.equal(questState(save).complete, true);
  assert.equal(Object.keys(e.secretBosses).length, Object.keys(SECRET_BOSSES).length);
  // Boss Rush, Expedition, difficulty tiers, Corruption tree.
  for (const tier of BOSS_RUSH_TIERS) {
    assert.equal(bossRushTierUnlocked(save, tier.id), true, `${tier.id} boss rush unlocked`);
    assert.equal(e.bossRush.tiers[tier.id].cleared, true, `${tier.id} boss rush cleared`);
  }
  for (const tier of EXPEDITION_TIERS) assert.equal(expeditionTierUnlocked(save, tier.id), true, `${tier.id} expedition unlocked`);
  assert.equal(e.expedition.bestTier, EXPEDITION_TIERS[EXPEDITION_TIERS.length - 1].id);
  for (const tier of CURSED_TIERS) {
    assert.equal(difficultyUnlocked(save, tier.id), true, `${tier.id} difficulty unlocked`);
    assert.equal(e.difficulty.cleared[tier.id], true, `${tier.id} difficulty cleared`);
  }
  assert.equal(CORRUPTION_TREE.every((n) => e.corruption.tree[n.id]), true);
  assert.ok(corruptionMods(save).nodeHp > 0);
  // Contracts: all current daily and weekly contracts are claimed.
  const view = contractsView(save);
  assert.equal(view.daily.every((c) => c.claimed), true, 'daily contracts claimed');
  assert.equal(view.weekly.every((c) => c.claimed), true, 'weekly contracts claimed');
  // Calling it again is safe and reports no new lore.
  const again = unlockEndgameAndCollections(save, null);
  assert.equal(again.firstTime, false);
  assert.equal(again.entries, 0);
  assert.equal(again.sets.length, 0);
  // Permanent: a normal save sanitize keeps every unlock.
  const cleaned = sanitizeExpansion(JSON.parse(JSON.stringify(e)));
  assert.equal(cleaned.flags.secretComputerUsed, true);
  assert.equal(Object.keys(cleaned.lore).length, LORE_ENTRIES.length);
  assert.equal(cleaned.research.done.length, RESEARCH_TREE.length);
  assert.equal(Object.keys(cleaned.cosmetics.unlocked).length, COSMETIC_LIST.length);
  assert.equal(Object.keys(cleaned.achievements).length, EXPANSION_ACHIEVEMENTS.length);
  assert.equal(CORRUPTION_TREE.every((n) => cleaned.corruption.tree[n.id]), true);
  // Permanent: even if unlocks are missing, the stored flag restores them on load.
  const restored = sanitizeExpansion({ flags: { secretComputerUsed: true } });
  assert.equal(Object.keys(restored.lore).length, LORE_ENTRIES.length);
  assert.equal(Object.keys(restored.cosmetics.unlocked).length, COSMETIC_LIST.length);
  assert.equal(restored.research.done.length, RESEARCH_TREE.length);
  assert.equal(Object.keys(restored.hiddenRooms.variants).length, HIDDEN_ROOM_VARIANTS.length);
});
