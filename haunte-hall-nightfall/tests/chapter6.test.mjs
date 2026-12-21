import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  CHAPTER6_ID, CHAPTER6_NUMBER, CHAPTER6_TITLE, CHAPTER6_UNLOCK_NOTICE, CHAPTER6_OBJECTIVE, CHAPTER6_COMPLETE,
  CHAPTER6_META, CHAPTER6_HERO_ORDER, CHAPTER6_HEROES, CHAPTER6_TARGETS, CHAPTER6_TARGET_IDS, CHAPTER6_CURSE,
  CHAPTER6_CUTSCENE, CHAPTER6_CUTSCENE_DURATION, CHAPTER6_TABLE_SEQUENCE, CHAPTER6_TABLE_SEQUENCE_DURATION,
  chapter6CurseBonuses, chapter6EnemyScale, chapter6HeroStats, defaultChapter6Save, sanitizeChapter6,
  chapter6Unlocked, chapter6Summary, chapter6SecureTarget, chapter6AllSecured, chapter6CanFinish, chapter6DragSlowdown
} from '../src/data/chapter6.js';
import { defaultStorySave, sanitizeStory } from '../src/data/story.js';
import {
  ANIM_STATES, ANIM_ALIASES, ANIM_PRIORITY, POSES, LOCOMOTION_STATES, resolveAnimName, locomotionState, hurtState,
  stateRig, CharacterAnimator
} from '../src/core/AnimationSystem.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* ============================== Chapter 6 data ============================== */

test('Chapter 6 identity, unlock notice, objective and ending text match the brief', () => {
  assert.equal(CHAPTER6_ID, 'chapter6');
  assert.equal(CHAPTER6_NUMBER, 6);
  assert.equal(CHAPTER6_TITLE, 'THE ONES WHO MADE HIM');
  assert.equal(CHAPTER6_UNLOCK_NOTICE, 'THE HUNT WAS NEVER OVER.');
  assert.equal(CHAPTER6_OBJECTIVE, 'BRING THEM ALL TO THE PLACE THAT MADE HIM.');
  assert.equal(CHAPTER6_COMPLETE.title, 'CHAPTER 6 COMPLETE');
  assert.equal(CHAPTER6_COMPLETE.name, 'THE ONES WHO MADE HIM');
  assert.equal(CHAPTER6_COMPLETE.badge, 'SECRET ENDING UNLOCKED');
  assert.ok(CHAPTER6_META.unlockText.toLowerCase().includes('wayne'));
});

test('Chapter 6 stays locked until Wayne completes his full cursed campaign', () => {
  const base = defaultStorySave();
  assert.equal(chapter6Unlocked(base), false);
  assert.equal(chapter6Summary(base).unlocked, false);
  assert.equal(chapter6Unlocked({ campaigns: { wayne: { completed: false } } }), false);
  assert.equal(chapter6Unlocked({ campaigns: { wayne: { completed: true } } }), true);
  assert.equal(chapter6Summary({ campaigns: { wayne: { completed: true } } }).unlocked, true);

  // A forged save cannot unlock or complete the chapter without Wayne's campaign.
  const forged = sanitizeChapter6({ completed: true, finalSeen: true, curses: 9, runs: 4 }, false);
  assert.equal(forged.completed, false);
  assert.equal(forged.finalSeen, false);
  assert.equal(forged.curses, 9);
  assert.equal(forged.runs, 4);
  // Curse stacks are permanent even before completion.
  const legal = sanitizeChapter6({ completed: true, finalSeen: true }, true);
  assert.equal(legal.completed, true);
  assert.equal(legal.finalSeen, true);
  // Garbage is repaired.
  const junk = sanitizeChapter6({ curses: -5, runs: 'x', targets: 'nope', lastHero: 'nobody' });
  assert.equal(junk.curses, 0);
  assert.equal(junk.runs, 0);
  assert.equal(junk.lastHero, null);
  assert.deepEqual(Object.keys(junk.targets).sort(), [...CHAPTER6_TARGET_IDS].sort());
  assert.ok(Object.values(junk.targets).every((v) => v === false));

  // The Story save carries and sanitizes the chapter 6 slice.
  const ss = defaultStorySave();
  assert.ok(ss.chapter6 && typeof ss.chapter6 === 'object');
  assert.equal(sanitizeStory(null).chapter6.completed, false);
  assert.equal(sanitizeStory({ campaigns: { wayne: { completed: false } }, chapter6: { completed: true } }).chapter6.completed, false);
  assert.equal(sanitizeStory({ campaigns: { wayne: { completed: true } }, chapter6: { completed: true, curses: 3 } }).chapter6.completed, true);
});

test('Chapter 6 offers four heroes with unique loadouts, abilities and dialogue', () => {
  assert.deepEqual(CHAPTER6_HERO_ORDER, ['wayne', 'tiff', 'jess', 'shawn']);
  const heroes = CHAPTER6_HERO_ORDER.map((id) => CHAPTER6_HEROES[id]);
  assert.ok(heroes.every(Boolean));
  const uniq = (arr) => new Set(arr).size === arr.length;
  assert.ok(uniq(heroes.map((h) => h.weaponId)), 'weapons must differ per hero');
  assert.ok(uniq(heroes.map((h) => h.special.id)), 'specials must differ per hero');
  assert.ok(uniq(heroes.map((h) => h.special.name)));
  assert.ok(uniq(heroes.map((h) => h.passive.id)), 'passives must differ per hero');
  assert.ok(uniq(heroes.map((h) => h.role)));
  assert.ok(uniq(heroes.map((h) => h.stats.hp)));
  for (const h of heroes) {
    assert.ok(h.name && h.title && h.tagline && h.bio && h.modelId && h.weaponName);
    assert.ok(h.dialogue.start.length >= 1 && h.dialogue.revive && h.dialogue.secured && h.dialogue.special);
    assert.ok(Array.isArray(h.dialogue.final) && h.dialogue.final.length === 2);
    assert.ok(h.special.name.length > 2 && h.special.desc.length > 10 && h.special.cooldown > 0);
    assert.ok(h.passive.name.length > 2 && h.passive.desc.length > 10);
  }
  // Final lines belong to Wayne's curse; the other three answer as a team.
  assert.ok(CHAPTER6_HEROES.wayne.dialogue.final[0].includes('monster'));
  assert.ok(CHAPTER6_HEROES.tiff.dialogue.final.join(' ').includes('Wayne'));
});

test('Chapter 6 has five targets, one distinct table sequence and unique dialogue each', () => {
  assert.equal(CHAPTER6_TARGETS.length, 5);
  assert.deepEqual(CHAPTER6_TARGET_IDS, ['bram', 'sable', 'ellis', 'theo', 'kestrel']);
  assert.equal(new Set(CHAPTER6_TARGETS.map((t) => t.name)).size, 5);
  assert.equal(new Set(CHAPTER6_TARGETS.map((t) => t.behavior)).size, 4, 'hide, flee, fight and surrender behaviors');
  for (const t of CHAPTER6_TARGETS) {
    assert.ok(['hide', 'flee', 'fight', 'surrender'].includes(t.behavior));
    assert.ok(t.id && t.name && t.role && t.title && t.crime && t.accent);
    assert.ok(t.hp > 100 && t.barricadeHp > 0 && t.guards >= 1);
    assert.ok(Array.isArray(t.taunt) && t.taunt.length >= 2);
    assert.ok(Array.isArray(t.plead) && t.plead.length >= 2);
    assert.ok(Array.isArray(t.dragged) && t.dragged.length >= 2);
    assert.ok(Array.isArray(t.table) && t.table.length >= 2);
    assert.ok(typeof t.secured === 'string' && t.secured.length > 10);
    assert.ok(t.portrait && t.modelId && t.tableColor);
  }
  const withTurret = CHAPTER6_TARGETS.filter((t) => t.turret).length;
  assert.ok(withTurret >= 2, 'some rooms have turrets');
  assert.ok(CHAPTER6_TARGETS.some((t) => t.traps >= 2), 'some rooms have several traps');
  assert.equal(new Set(CHAPTER6_TARGETS.map((t) => t.order)).size, 5);
});

test('Securing targets is tracked one table at a time and never early', () => {
  let state = defaultChapter6Save().targets;
  assert.equal(chapter6AllSecured(state), false);
  assert.equal(chapter6CanFinish(state), false);
  for (let i = 0; i < CHAPTER6_TARGET_IDS.length; i++) {
    const r = chapter6SecureTarget(state, CHAPTER6_TARGET_IDS[i]);
    state = r.targets;
    assert.equal(r.secured, i + 1);
    assert.equal(r.allSecured, i === CHAPTER6_TARGET_IDS.length - 1);
    assert.equal(chapter6AllSecured(state), i === CHAPTER6_TARGET_IDS.length - 1);
  }
  assert.equal(chapter6CanFinish(state), true);
  // Unknown ids never advance progress.
  const bogus = chapter6SecureTarget(state, 'nobody');
  assert.equal(bogus.secured, 0);
  assert.deepEqual(bogus.targets, state);
  const half = chapter6SecureTarget({}, 'bram');
  assert.equal(chapter6AllSecured(half.targets), false);
});

test('Every death permanently escalates the hunter and the hunt', () => {
  const b0 = chapter6CurseBonuses(0);
  assert.equal(b0.damageMult, 1);
  assert.equal(b0.hpMult, 1);
  assert.equal(b0.resist, 0);
  let prev = b0;
  for (let s = 1; s <= 30; s++) {
    const b = chapter6CurseBonuses(s);
    assert.ok(b.damageMult > prev.damageMult, 'damage grows with stacks');
    assert.ok(b.hpMult > prev.hpMult, 'health grows with stacks');
    assert.ok(b.resist >= prev.resist && b.resist <= CHAPTER6_CURSE.resistCap);
    assert.ok(b.staminaRegen >= prev.staminaRegen, 'recovery grows with stacks');
    assert.ok(b.meleeMult >= prev.meleeMult, 'melee grows with stacks');
    assert.ok(b.specialCooldownMult <= prev.specialCooldownMult && b.specialCooldownMult >= CHAPTER6_CURSE.specialCdFloor);
    assert.ok(b.specialPowerMult >= prev.specialPowerMult, 'specials grow with stacks');
    prev = b;
  }
  // Hero stats inherit the curse.
  for (const id of CHAPTER6_HERO_ORDER) {
    const s0 = chapter6HeroStats(id, 0);
    const s8 = chapter6HeroStats(id, 8);
    assert.ok(s8.maxHp > s0.maxHp);
    assert.ok(s8.damageMult > s0.damageMult);
    assert.ok(s8.armor > s0.armor);
    assert.ok(s8.specialCooldown < s0.specialCooldown);
    assert.ok(s8.specialPower > s0.specialPower);
    assert.ok(s8.staminaRegen > s0.staminaRegen);
    assert.ok(s8.armor <= 0.7);
  }
  // Wayne's passive grows faster than the others.
  const w0 = chapter6HeroStats('wayne', 0), w5 = chapter6HeroStats('wayne', 5);
  const t0 = chapter6HeroStats('tiff', 0), t5 = chapter6HeroStats('tiff', 5);
  assert.ok((w5.damageMult / w0.damageMult) > (t5.damageMult / t0.damageMult));
  // Tiff's Breaker passive boosts her melee more.
  assert.ok((t5.meleeMult / t0.meleeMult) > (w5.meleeMult / w0.meleeMult));
  // Unknown heroes fall back to Wayne.
  assert.equal(chapter6HeroStats('nobody', 0).heroId, 'wayne');
  // Enemies become more aggressive and tougher.
  const e0 = chapter6EnemyScale({ stacks: 0, captures: 0 });
  const e6 = chapter6EnemyScale({ stacks: 6, captures: 3 });
  assert.ok(e6.aggression > e0.aggression);
  assert.ok(e6.damageMult > e0.damageMult);
  assert.ok(e6.hpMult > e0.hpMult);
  assert.ok(e6.speedMult > e0.speedMult);
  // Dragging slows the hunter; Shawn drags fastest.
  assert.equal(chapter6DragSlowdown('wayne', { dragging: false }), 1);
  const slowW = chapter6DragSlowdown('wayne', { dragging: true });
  const slowS = chapter6DragSlowdown('shawn', { dragging: true });
  assert.ok(slowW < 1 && slowS < 1 && slowS > slowW);
  assert.ok(chapter6DragSlowdown('wayne', { dragging: true, injured: true }) < slowW);
});

test('The final cutscene plays only after all five captures and beats in the brief order', () => {
  const kinds = CHAPTER6_CUTSCENE.map((s) => s.kind);
  for (const need of ['silence', 'gather', 'tables', 'pulse', 'dust', 'shutdown', 'look', 'line', 'fade', 'title']) {
    assert.ok(kinds.includes(need), `cutscene missing ${need}`);
  }
  // Times are monotonic and inside the declared duration.
  for (let i = 1; i < CHAPTER6_CUTSCENE.length; i++) assert.ok(CHAPTER6_CUTSCENE[i].t > CHAPTER6_CUTSCENE[i - 1].t);
  assert.ok(CHAPTER6_CUTSCENE[CHAPTER6_CUTSCENE.length - 1].t < CHAPTER6_CUTSCENE_DURATION);
  // The two final lines, in order, with the pause between them.
  const lines = CHAPTER6_CUTSCENE.filter((s) => s.kind === 'line');
  assert.equal(lines.length, 2);
  assert.equal(lines[0].text, 'They made me a monster.');
  assert.equal(lines[1].text, 'Now they know what it feels like.');
  assert.ok(lines[1].t - lines[0].t >= 2.0, 'pause between the final lines');
  const iLine0 = kinds.indexOf('line');
  const iTitle = kinds.indexOf('title');
  const iFade = kinds.indexOf('fade');
  assert.ok(kinds.indexOf('dust') < iLine0 && kinds.indexOf('shutdown') < iLine0 && iLine0 < iFade && iFade < iTitle);
  // Table sequence beats.
  const tk = CHAPTER6_TABLE_SEQUENCE.map((s) => s.kind);
  for (const need of ['place', 'struggle', 'strap', 'activate', 'glow', 'curse', 'dust']) assert.ok(tk.includes(need), `table sequence missing ${need}`);
  assert.ok(CHAPTER6_TABLE_SEQUENCE[CHAPTER6_TABLE_SEQUENCE.length - 1].t < CHAPTER6_TABLE_SEQUENCE_DURATION);

  // Data-driven gating: the controller can only start the cutscene when all five are secured.
  const c6 = read('src/core/Chapter6.js');
  assert.ok(/if \(this\.phase === 'cutscene' \|\| !chapter6AllSecured\(this\._securedMap\(\)\)\) return;/.test(c6));
  assert.ok(c6.includes("chapter6AllSecured(this._securedMap()"));
});

test('Chapter 6 is wired as a standalone mode without changing other modes', () => {
  const game = read('src/core/Game.js');
  for (const needle of [
    'new Chapter6Mode(this', 'chapter6.setup()', 'chapter6.update(dt)', 'chapter6.interact()', 'chapter6.onPlayerAttack(p)',
    'chapter6.onPlayerDeath()', 'chapter6.useSpecial()', 'chapter6.updatePrompt()', 'chapter6.dispose()',
    'startChapter6(heroId', "opts.mode === 'chapter6'", 'chapter6Unlocked(this.save.data.story)'
  ]) assert.ok(game.includes(needle), `Game.js missing ${needle}`);
  // Existing modes still keep their own paths.
  assert.ok(game.includes('this.story = null;') && game.includes('this.gladiator = gladMode'));
  const html = read('index.html');
  for (const id of ['chapter6-hud', 'chapter6-fade', 'chapter6-dialogue', 'chapter6-cutscene', 'chapter6-complete', 'chapter6-unlock', 'chapter6-banner', 'story-chapter6', 'btn-c6-special']) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing #${id}`);
  }
  assert.ok(html.includes('/src/chapter6.css'));
  assert.ok(existsSync(new URL('../src/chapter6.css', import.meta.url)));
  const ui = read('src/ui/StoryUI.js');
  assert.ok(ui.includes('renderChapter6Panel'));
  const uiMain = read('src/ui/UI.js');
  assert.ok(uiMain.includes('installChapter6UI(this)'));
  const c6ui = read('src/ui/Chapter6UI.js');
  for (const needle of ['refreshChapter6Hud', 'chapter6Complete', 'chapter6Fade', 'chapter6Cutscene', 'chapter6Dialogue', 'bannerChapter6', 'SECRET ENDING UNLOCKED', 'CHAPTER6_UNLOCK_NOTICE']) {
    assert.ok(c6ui.includes(needle), `Chapter6UI.js missing ${needle}`);
  }
});

test('Chapter 6 controller covers rooms, dragging, tables, death/respawn and the bay', () => {
  const c6 = read('src/core/Chapter6.js');
  for (const method of [
    '_buildBay', '_buildBayDressing', '_makeTable', '_assignTargets', '_makeBarricade', '_makeTargetNpc', '_makeGuard',
    '_makeTrap', '_makeTurret', '_makeNote', '_spawnCompanions', '_updateRooms', '_alertRoom', '_breakBarricade',
    '_unlockDoor', '_updateNpcs', '_updateTraps', '_updateTurrets', '_updateDrag', '_grabTarget', '_releaseDrag',
    '_updateCompanions', '_placeOnTable', '_updateTables', '_finishTable', '_updateBayFx', '_startFinalCutscene',
    '_gatherForCutscene', '_updateCutscene', '_finishChapter6', 'onPlayerDeath', '_updateDeath', '_respawnPlayer',
    'interact', 'onPlayerAttack', '_damageNpc', '_downTarget', '_rescueTarget', 'useSpecial', 'updatePrompt', 'dispose'
  ]) assert.ok(new RegExp(`^  ${method}\\(`, 'm').test(c6), `Chapter6.js missing method ${method}`);
  // Dragging keeps the target out of walls and pulls them through doorways.
  assert.ok(c6.includes('moveWithCollision(npc.x, npc.z'));
  assert.ok(c6.includes('chapter6DragSlowdown(this.heroId'));
  assert.ok(c6.includes("npc.target?.dragged"));
  // Timed interactions and the table sequence freeze the hero in place.
  assert.ok(c6.includes('p.frozen = true') && c6.includes('p.lockAnim = true'));
  // The bay has a table for every target and cursed dressing.
  assert.ok(c6.includes('CHAPTER6_TARGETS.forEach'));
  assert.ok(c6.includes('spawnBurst'));
  assert.ok(c6.includes('cursePulse') && c6.includes('tableLock') && c6.includes('ash'));
  // Saving completion + replay.
  assert.ok(c6.includes('c6.completed = true') && c6.includes('c6.finalSeen = true'));
  assert.ok(c6.includes('g.save?.save?.()'));
});

test('Downed targets can be rescued by a living defender unless the hunter drags them away', () => {
  const c6 = read('src/core/Chapter6.js');
  // Defenders run to their downed target and spend 2.4 s pulling them back up.
  assert.ok(c6.includes("if (!npc.isTarget && npc.ownerTargetId)"));
  assert.ok(c6.includes("if (ward && ward.state === 'downed' && this.dragged !== ward)"));
  assert.ok(c6.includes('if (ward.rescueT >= 2.4) this._rescueTarget(ward);'));
  // A rescue restores 30% health and returns the target to their room behaviour.
  assert.ok(c6.includes('npc.hp = Math.max(1, Math.round(npc.maxHp * 0.3));'));
  assert.ok(c6.includes("behavior === 'fight'") && c6.includes("npc.state = 'attack'"));
  assert.ok(c6.includes("else if (behavior === 'flee')") && c6.includes("npc.state = 'cower'"));
  // Grabbing or dragging stops the rescue timer, and downed defenders cannot rescue.
  assert.ok(c6.includes('npc.rescueT = 0;') && c6.includes('npc._rescueWarned = false;'));
  assert.ok(c6.includes("g.state === 'alert' && dist(g.x, g.z, npc.x, npc.z) < 2.0"));
});

test('Chapter 6 audio and Player hooks exist', () => {
  const audio = read('src/systems/Audio.js');
  for (const cue of ['gunshot', 'swing', 'meleeHit', 'reloadClick', 'cursePulse', 'ash', 'drag', 'tableLock']) {
    assert.ok(audio.includes(`'${cue}'`) || audio.includes(`${cue}:`), `Audio.js missing cue ${cue}`);
  }
  const player = read('src/entities/Player.js');
  assert.ok(player.includes('this.frozen') && player.includes('this.lockAnim') && player.includes('this.dragSlow'));
  assert.ok(player.includes('_playAnimEvents'));
  assert.ok(player.includes("if (this.frozen || this.lockAnim) return false;"));
});

/* ============================== animation system ============================== */

test('Animation library maps every brief animation name to a real state and pose', () => {
  const states = Object.keys(ANIM_STATES);
  assert.ok(states.length >= 120, `expected a full library, got ${states.length}`);
  assert.ok(Object.keys(POSES).length >= 50, 'pose library is large enough');
  assert.ok(LOCOMOTION_STATES instanceof Set && LOCOMOTION_STATES.size >= 15);
  assert.ok(ANIM_PRIORITY.downed > ANIM_PRIORITY.action && ANIM_PRIORITY.death > ANIM_PRIORITY.downed && ANIM_PRIORITY.cinematic >= ANIM_PRIORITY.death);
  const aliases = Object.keys(ANIM_ALIASES);
  assert.ok(aliases.length >= 130, `expected every brief name, got ${aliases.length}`);
  for (const [name, target] of Object.entries(ANIM_ALIASES)) {
    const id = resolveAnimName(name);
    assert.ok(id && ANIM_STATES[id], `alias ${name} -> ${target} is not a valid state`);
    assert.ok(ANIM_STATES[id].pose == null || POSES[ANIM_STATES[id].pose], `state ${id} uses an unknown pose ${ANIM_STATES[id].pose}`);
  }
  // Every state's pose, rig and flags are valid.
  for (const [id, def] of Object.entries(ANIM_STATES)) {
    if (def.pose != null) assert.ok(POSES[def.pose], `state ${id} pose ${def.pose} missing`);
    if (def.clip) assert.ok(['idle', 'walk', 'run', 'grasp'].includes(def.clip), `state ${id} uses unknown clip ${def.clip}`);
    if (def.prio !== undefined) assert.ok(def.prio >= 0 && def.prio <= 5, `state ${id} prio out of range`);
    for (const f of def.flags || []) assert.equal(typeof f, 'string');
    for (const ev of def.events || []) assert.ok(ev.name && ev.at >= 0 && ev.at <= 1, `state ${id} has a bad event`);
  }
  // Every brief name resolves through the public resolver (aliases + state ids).
  const brief = [
    'idle_breathing', 'slow_walking', 'normal_walking', 'fast_walking', 'sprinting', 'running', 'running_while_injured', 'limping',
    'crawling_on_hands_and_knees', 'crawling_while_injured', 'crawling_away_from_enemies', 'jumping', 'jump_landing',
    'jumping_over_obstacles', 'falling', 'getting_back_up_after_falling', 'crouching', 'sneaking', 'hiding', 'turning_and_looking_around',
    'backpedaling', 'stumbling', 'sliding_into_cover',
    'drawing_a_firearm', 'raising_a_firearm', 'aiming', 'hip_firing', 'precision_shooting', 'shooting_while_moving',
    'shooting_while_crouched', 'shooting_while_injured', 'reloading', 'reloading_while_under_pressure', 'weapon_recoil',
    'shotgun_firing', 'rifle_firing', 'pistol_firing', 'melee_weapon_swinging', 'heavy_melee_swing', 'fast_melee_swing',
    'melee_weapon_blocking', 'melee_weapon_impact', 'melee_weapon_recovery', 'punching', 'kicking', 'grappling', 'enemy_grabbing_the_player',
    'breaking_free_from_a_grab', 'staggering_an_enemy', 'executing_a_finishing_attack',
    'getting_shot_in_the_arm', 'getting_shot_in_the_leg', 'getting_shot_in_the_torso', 'getting_shot_in_the_shoulder',
    'getting_shot_from_behind', 'taking_explosive_damage', 'being_knocked_backward', 'falling_from_an_explosion', 'staggering_from_damage',
    'pain_reaction', 'holding_an_injured_limb', 'limping_after_damage', 'collapsing', 'downed_state', 'crawling_while_downed',
    'final_death_animation', 'respawn_animation', 'reviving_another_character', 'being_revived',
    'explosion_shockwave_reaction', 'knockback_from_explosions', 'debris_impact_reaction', 'fire_damage_reaction', 'smoke_coughing',
    'shielding_the_face_from_an_explosion', 'falling_debris', 'door_breaching', 'breaking_barricades', 'opening_doors', 'locking_doors',
    'unlocking_doors', 'searching_containers', 'interacting_with_machinery', 'operating_medical_equipment', 'activating_generators',
    'repairing_defenses', 'setting_traps',
    'discovering_a_note', 'picking_up_an_old_manuscript', 'reading_a_note', 'reading_a_journal', 'examining_a_photograph',
    'examining_evidence', 'studying_a_clue', 'discovering_a_hidden_room', 'reacting_to_a_disturbing_discovery', 'turning_pages_in_the_lore_archive',
    'placing_collected_lore_on_a_table', 'discussing_clues_with_another_character', 'sitting_and_reading', 'sleeping_in_a_bed', 'waking_up',
    'nightmares', 'tossing_and_turning', 'sitting_up_suddenly_after_a_nightmare', 'talking_to_npcs', 'arguing', 'threatening', 'pleading',
    'crying', 'laughing', 'showing_fear', 'showing_anger', 'showing_exhaustion',
    'dragging_an_unconscious_character', 'dragging_an_injured_character', 'dragging_a_resisting_character', 'pulling_someone_by_the_arms',
    'carrying_someone_over_a_shoulder', 'struggling_while_being_dragged', 'trying_to_escape_restraints', 'being_strapped_to_a_medical_table',
    'restraining_someone', 'breaking_free_from_restraints', 'medical_examination', 'medical_table_activation', 'transformation_animation',
    'dust_disintegration', 'character_death_cinematic', 'group_victory_cinematic'
  ];
  for (const name of brief) {
    const id = resolveAnimName(name);
    assert.ok(id && ANIM_STATES[id], `brief animation ${name} has no state`);
  }
  assert.equal(resolveAnimName('definitely_not_an_animation'), null);
});

test('Animator blends locomotion, respects priority and blocks actions while dead', () => {
  const a = new CharacterAnimator();
  assert.equal(a.current(), 'idle');
  // Speed thresholds select slow walk, walk, fast walk, run and sprint.
  a.update(1 / 60, { speed: 0.6 });
  assert.equal(a.current(), 'walk_slow');
  a.update(1 / 60, { speed: 2.0 });
  assert.equal(a.current(), 'walk');
  a.update(1 / 60, { speed: 3.2 });
  assert.equal(a.current(), 'walk_fast');
  a.update(1 / 60, { speed: 4.4 });
  assert.equal(a.current(), 'run');
  a.update(1 / 60, { speed: 6.0, sprinting: true });
  assert.equal(a.current(), 'sprint');
  // Injured movement switches to limp / injured run.
  a.injured = true;
  a.update(1 / 60, { speed: 1.2 });
  assert.equal(a.current(), 'limp');
  a.update(1 / 60, { speed: 4.2, sprinting: true });
  assert.equal(a.current(), 'injured_run');
  a.injured = false;
  // Dragging forces drag states; GLBCharacter.setAnim keeps the drag flag across walk/idle calls.
  a.dragging = true;
  a.update(1 / 60, { speed: 2.0 });
  assert.ok(a.current().startsWith('drag'));
  {
    const assets = read('src/core/Assets.js');
    assert.ok(assets.includes('const drag = this.animator.dragging;'));
    assert.ok(assets.includes('if (drag) this.animator.dragging = true;'));
    // Emulate setAnim('walk'): setBase then restore the drag flag.
    const drag = a.dragging;
    a.setBase('walk');
    if (drag) a.dragging = true;
    a.update(1 / 60, { speed: 2.0 });
    assert.ok(a.current().startsWith('drag'));
  }
  a.setBase('idle');
  a.dragging = false;
  // Crouch and crawl flags.
  a.setBase('sneak');
  a.update(1 / 60, { speed: 1.0 });
  assert.equal(a.current(), 'sneak');
  a.releaseBase();
  a.crawling = true;
  a.update(1 / 60, { speed: 1.0 });
  assert.equal(a.current(), 'crawl');
  a.crawling = false;
  a.setBase('idle');
  assert.equal(a.current(), 'idle');

  // One-shot actions: priority, completion and events.
  assert.equal(a.trigger('swing_heavy'), true);
  assert.equal(a.current(), 'swing_heavy');
  const evs = [];
  for (let i = 0; i < 90; i++) evs.push(...a.update(1 / 60, { speed: 0 }));
  assert.ok(evs.includes('swing'), 'heavy swing emits a swing event');
  assert.equal(a.current(), 'idle', 'one-shot returns to locomotion');

  assert.equal(a.trigger('fire_shotgun'), true);
  const fevs = [];
  for (let i = 0; i < 90; i++) fevs.push(...a.update(1 / 60, { speed: 0 }));
  assert.ok(fevs.includes('fire'), 'shotgun emits a fire event');

  // Footstep events follow distance moved.
  a.setBase('walk');
  let steps = 0;
  for (let i = 0; i < 240; i++) steps += a.update(1 / 60, { speed: 2.0 }).filter((e) => e === 'footstep').length;
  assert.ok(steps >= 2, `walking should emit footsteps, got ${steps}`);

  // Manual base (hide / sleep / strapped) is protected from low-priority triggers.
  a.setBase('strapped', { force: true });
  assert.equal(a.current(), 'strapped');
  assert.equal(a.trigger('walk'), false);
  assert.equal(a.trigger('break_free', { force: true }), true);
  for (let i = 0; i < 80; i++) a.update(1 / 60, { speed: 0 });
  assert.equal(a.current(), 'strapped', 'returns to the strapped base after struggling');
  a.releaseBase();
  a.setBase('idle');
  assert.equal(a.current(), 'idle');

  // Downed and death states: downed is a locomotion state, death locks everything until reset.
  a.setBase('downed', { force: true });
  assert.equal(a.current(), 'downed');
  a.update(1 / 60, { speed: 0 });
  assert.equal(a.current(), 'downed');
  assert.ok(a.flags.includes('downed'));
  a.update(1 / 60, { speed: 1.0 });
  assert.equal(a.current(), 'crawl_downed', 'a downed character can only crawl');
  a.setBase('death', { force: true });
  assert.equal(a.isDead, true);
  assert.equal(a.current(), 'death');
  assert.equal(a.trigger('swing_light'), false);
  assert.equal(a.trigger('respawn'), false, 'dead characters cannot respawn without force');
  assert.equal(a.trigger('respawn', { force: true }), true);
  assert.equal(a.trigger('walk'), false, 'dead characters ignore locomotion until reset');
});

test('Damage reactions depend on hit direction and body part', () => {
  const front = hurtState({ dir: 0, part: 'arm' });
  const back = hurtState({ dir: Math.PI, part: 'torso' });
  const left = hurtState({ dir: -Math.PI / 2, part: 'leg' });
  const right = hurtState({ dir: Math.PI / 2, part: 'shoulder' });
  assert.equal(front.side, 'front');
  assert.equal(back.side, 'back');
  assert.equal(left.side, 'left');
  assert.equal(right.side, 'right');
  assert.ok(front.state.startsWith('hit_'));
  assert.equal(back.state, 'hit_back');
  assert.equal(front.state, 'hit_arm');
  assert.equal(left.state, 'hit_leg');
  assert.equal(right.state, 'hit_shoulder');
  assert.equal(front.part, 'arm');
  assert.equal(left.part, 'leg');
  assert.notEqual(front.state, back.state);
  // Back hits do not tell left from right, front hits react to the limb.
  assert.equal(hurtState({ dir: Math.PI, part: 'arm' }).state, 'hit_back');
  const a = new CharacterAnimator();
  const h1 = a.hurt(0, 'arm');
  assert.equal(a.current(), h1.state);
  assert.equal(a.hitSide, 'front');
  const a2 = new CharacterAnimator();
  const h2 = a2.hurt(Math.PI, 'leg');
  assert.equal(a2.hitSide, 'back');
  assert.notEqual(h1.state, h2.state);
  // A strapped character cannot be pulled out of the restraint by a low hit.
  const s = new CharacterAnimator();
  s.setBase('strapped', { force: true });
  s.hurt(0, 'torso');
  assert.equal(s.current(), 'strapped');
  // Overlays layer on locomotion without changing the base.
  const o = new CharacterAnimator();
  o.setBase('run');
  o.setOverlay('reload');
  o.update(1 / 60, { speed: 4.0 });
  assert.equal(o.base, 'run');
  assert.equal(o.current(), 'run');
  assert.ok(o.poseName());
  o.clearOverlay();
  o.setOverlay('aim');
  assert.ok(o.overlay);
  // Rig presets exist for lying/crawling states.
  assert.ok(stateRig(ANIM_STATES.downed).x < 0, 'downed rig tips the body back');
  assert.ok(stateRig(ANIM_STATES.crawl).x > 0, 'crawl rig tips the body forward onto hands and knees');
  assert.equal(stateRig(ANIM_STATES.strapped).x, 0, 'strapped is laid down by the table mesh, not the rig');
  assert.equal(locomotionState({ speed: 0 }), 'idle');
  assert.equal(locomotionState({ speed: 0, crouch: true }), 'crouch_idle');
  assert.equal(locomotionState({ speed: 0, injured: true }), 'idle_injured');
});
