import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

import {
  clamp, lerp, doublingCost, fmt, fmtTime, makeRng, seedFromString, circleRectOverlap
} from '../src/core/utils.js';
import { Big } from '../src/core/BigNum.js';
import { Wallet } from '../src/core/Wallet.js';
import {
  STRUCTURES, BUILD_ORDER, MAPS, MONSTERS, SURVIVORS, WAYNE, SHAWN, TIFF, JESS, MUTATIONS, MUTATION_CHAINS, ABILITIES,
  CHAIN_UPGRADES, chainUpgradeCost, BLOOD_REWARD, DOOR_UPGRADE, doorUpgradeCost, isBasicBotBuild,
  hunterScale, HUNTER_SCALE, killBuff, KILL_BUFF, NIGHTMARE_KILL_BUFF, DIFFICULTIES, MELEE_WEAPONS, survivorAllowedInMode, aiSurvivorTeam,
  STANDARD_SURVIVOR_IDS, SCENARIOS, ACHIEVEMENTS
} from '../src/data/content.js';
import { Game } from '../src/core/Game.js';
import { SaveManager } from '../src/save/SaveManager.js';
import { Telemetry } from '../src/core/Telemetry.js';
import { Player, buildMeleeWeaponMesh, buildGunMesh, IMPORTED_WEAPON_KEYS, IMPORTED_GUN_KEYS } from '../src/entities/Player.js';
import { Monster } from '../src/entities/Monster.js';
import { World } from '../src/world/MapBuilder.js';
import { scoreRoom, pickAssaultRoom, liveDefense } from '../src/core/MonsterBrain.js';
import { expansionSlotPositions, slotGridPositions, roomsTouchWalls, adjoiningWallTile, originalBackCornerSlots, hasSecurityCorners, roomCornerSlots, roomBandCornerSlots, hasBramComputerSetup, MAX_EXPANSIONS } from '../src/core/RoomLayout.js';
import { Structure } from '../src/systems/Construction.js';
import { Audio, SOUNDTRACK } from '../src/systems/Audio.js';
import { sanitizeControlLayout, clampControlCenter, CONTROL_IDS } from '../src/core/ControlLayout.js';
import { SurvivorAI, PERSONALITIES } from '../src/entities/SurvivorAI.js';
import { SKILL_BRANCHES, SKILL_COST, SKILL_SLOTS, SKILL_TOTAL_SLOTS, SKILL_KEEP_PRESTIGE, sanitizeSkillTree, sanitizeSkillBase, mergeSkillBase, SURVIVOR_ABILITY_INFO, SKILL_ABILITY_IDS, SHOP_ABILITY_IDS } from '../src/core/SkillTree.js';
import { BADGES, BADGE_TIERS, badgeList, badgeTier } from '../src/core/Badges.js';
import { SHOP_ITEMS, SHOP_BY_ID, SHOP_CATEGORIES, RESEARCH_PER_ECHO, helpersHired, ARMORY_GUN_LEVEL, HELPER_GUNS, HELPER_ARMOR_MODEL, HELPER_MODELS, helperModelKey, armoryGunFor, shopImageFor, helperShopBonus } from '../src/core/Shop.js';
import { ModelLibrary } from '../src/core/ModelLibrary.js';
import {
  PRESTIGE_COST, PRESTIGE_ABILITY_MAX, PRESTIGE_MYTHIC_SETS, PRESTIGE_REWARD_CAP, prestigeShopMult, prestigeCharMult,
  prestigeMoneyMult, prestigeDamageMult, prestigeMythicMult, prestigeDurationMult, prestigeCooldownMult,
  prestigeUpgradeCost, mythicSetForPrestige, sanitizePrestige
} from '../src/core/Prestige.js';
import { UPDATE_MANIFEST_URL, isNewerVersion, resolveUpdateParts, checkForUpdate } from '../src/core/Updater.js';
import * as content from '../src/data/content.js';
import { ACADEMY_UPGRADES, ACADEMY_BY_ID, ACADEMY_ARMOR_CAP, ACADEMY_KEEP_PRESTIGE, RESEARCH_FULL_KEEP_PRESTIGE, FIRE_RATE_MIN_FACTOR, FIRE_RATE_MIN_SECONDS, sanitizeAcademy, sanitizeAcademyBase, academyLevel, academyBaseLevel, academyCost, academyLock, academyBonuses, canBuyAcademyUpgrade, buyAcademyUpgrade, mergeAcademyBase, runResearchBanked, runResearchKeep } from '../src/data/academy.js';
import { GLADIATOR_STRUCTURES, GLADIATOR_ROOM_LEVELS, STANDARD_MAX_WAVES, GLADIATOR_VARIANTS, ARENA, gladiatorWaveCount, gladiatorWaveScale, gladiatorWaveReward, gladiatorKillReward, gladiatorCanBuild, gladiatorStructureLock, gladiatorRoomDef, gladiatorRoomCost, gladiatorEnemyRoomTier, gladiatorStartBonus, GLADIATOR_DEFAULT_SAVE, pickGladiatorDefs } from '../src/data/gladiator.js';


test('clamp and lerp stay in range', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
  assert.equal(lerp(0, 10, 0.25), 2.5);
});

test('doublingCost doubles each level', () => {
  const base = { cash: 100, scrap: 10 };
  assert.deepEqual(doublingCost(base, 1), { cash: 100, scrap: 10 });
  assert.deepEqual(doublingCost(base, 2), { cash: 200, scrap: 20 });
  assert.deepEqual(doublingCost(base, 3), { cash: 400, scrap: 40 });
  assert.deepEqual(doublingCost(base, 0), { cash: 100, scrap: 10 });
});

test('format helpers', () => {
  assert.equal(fmt(999), '999');
  assert.equal(fmt(1500), '1,500');
  assert.equal(fmt(250000), '250,000');
  assert.equal(fmt(2.5e6), '2.5 million');
  assert.equal(fmt(3.2e9), '3.2 billion');
  assert.equal(fmt(Big.from('1e100')), 'one googol');
  assert.equal(fmt(Big.from('1.5e100')), '1.5 googol');
  assert.equal(fmt(Big.from('1e200')), 'one googol googol');
  assert.equal(fmt(Big.from('1e300')), 'one googol googol googol');
  assert.equal(fmtTime(65), '1:05');
  assert.equal(fmtTime(9), '9s');
});

test('shared resources have no cap and keep growing past Googol', () => {
  const g = Object.assign(Object.create(Game.prototype), {
    save: { addStat() {}, data: {} },
    resources: new Wallet({ cash: 0, scrap: 0, power: 0, gold: 0, ore: 0, research: 0 }),
    matchStats: { earned: {} }, resourceGainMult: () => 1
  });
  const oldCap = Big.from('999999999999e100').add(1000000);
  g.resources.set('cash', oldCap);
  g.addResource('cash', 1000);
  assert.equal(Big.compare(g.resources.getBig('cash'), oldCap.add(1000)), 0, 'cash passes the old cap');
  g.resources.set('research', Big.from('9'.repeat(120)));
  g.addResource('research', 5);
  assert.equal(Big.compare(g.resources.getBig('research'), Big.from('9'.repeat(120)).add(5)), 0, 'research keeps every digit');
  g.resources.set('gold', Big.from('1e250'));
  g.addResource('gold', 1);
  assert.equal(Big.compare(g.resources.getBig('gold'), Big.from('1e250').add(1)), 0, 'gold keeps building past Googol');
  g.resources.set('scrap', Big.from('1e400'));
  g.addResource('scrap', 2);
  assert.equal(Big.compare(g.resources.getBig('scrap'), Big.from('1e400').add(2)), 0, 'scrap has no upper limit');
  assert.equal(g.addResource('scrap', 1), 1, 'a small gain still credits to a huge exact balance');
  assert.ok(g.resources.text('scrap').startsWith('1.000000000000000000'));
});

test('seeded rng is stable and in range', () => {
  const a = makeRng(seedFromString('ashwood'));
  const b = makeRng(seedFromString('ashwood'));
  for (let i = 0; i < 20; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
  assert.notEqual(seedFromString('ashwood'), seedFromString('blackwood'));
});

test('circleRectOverlap detects hits', () => {
  assert.equal(circleRectOverlap(0, 0, 1, -0.5, -0.5, 0.5, 0.5), true);
  assert.equal(circleRectOverlap(3, 0, 1, -0.5, -0.5, 0.5, 0.5), false);
});

test('structure list has the missile battery', () => {
  assert.equal(Object.keys(STRUCTURES).length, 211);
  const missile = STRUCTURES.missile;
  assert.ok(missile);
  assert.equal(missile.kind, 'defense');
  assert.equal(missile.cost.cash, 800);
  assert.equal(missile.cost.scrap, undefined);
  assert.equal(missile.upgrade.cash, 680);
  assert.equal(missile.upgrade.scrap, undefined);
  assert.equal(missile.damage, 55);
  assert.equal(missile.fireRate, 0.45);
  assert.equal(missile.range, 13);
  assert.ok(missile.rangePerLevel > 0);
  assert.equal(missile.splash, 2.6);
  assert.ok(BUILD_ORDER.includes('missile'));
});

test('scrap is only used for repairs and Repair Station upgrades', () => {
  for (const [id, def] of Object.entries(STRUCTURES)) {
    if (id === 'repairStation') {
      assert.equal(def.cost.scrap || 0, 0);
      assert.ok(def.upgrade.scrap > 0);
      assert.equal(def.upgrade.cash || 0, 0);
      continue;
    }
    assert.equal(def.cost.scrap || 0, 0, `${id} build uses scrap`);
    assert.equal(def.upgrade?.scrap || 0, 0, `${id} upgrade uses scrap`);
  }
  // Turrets and the Impaler cost money only and gain range at every level.
  for (const id of ['turret', 'missile', 'impaler']) {
    const def = STRUCTURES[id];
    assert.ok(def.cost.cash > 0 && !def.cost.scrap);
    assert.ok(def.upgrade.cash > 0 && !def.upgrade.scrap);
    assert.ok(def.rangePerLevel > 0);
    assert.ok(def.range + def.rangePerLevel > def.range);
  }
  assert.equal(STRUCTURES.turret.cost.cash, 250);
});

test('door upgrades cost cash to level 6, then gold and electric', () => {
  for (let lvl = 1; lvl <= 5; lvl++) {
    const c = doorUpgradeCost(lvl);
    assert.ok(c.cash > 0);
    assert.equal(c.gold || 0, 0);
    assert.equal(c.power || 0, 0);
    assert.equal(c.scrap || 0, 0);
  }
  assert.deepEqual(doorUpgradeCost(1), { cash: 160 });
  assert.deepEqual(doorUpgradeCost(5), { cash: 2560 });
  assert.deepEqual(doorUpgradeCost(6), { gold: 10, power: 1200 });
  assert.deepEqual(doorUpgradeCost(7), { gold: 20, power: 2400 });
  assert.equal(DOOR_UPGRADE.cashLevels, 6);
  assert.equal(STRUCTURES.goldOre.gold, 1);
  assert.deepEqual(STRUCTURES.goldOre.upgrade, { cash: 1600 });
  assert.deepEqual(doublingCost(STRUCTURES.goldOre.upgrade, 2), { cash: 3200 });
});

test('repair station heals more door health faster at higher levels', () => {
  const def = STRUCTURES.repairStation;
  const perSecond = (lvl) => (def.repair + (lvl - 1) * def.repairPerLevel)
    / Math.max(def.repairMinInterval, def.repairInterval - (lvl - 1) * def.repairIntervalStep);
  assert.ok(perSecond(2) > perSecond(1));
  assert.ok(perSecond(5) > perSecond(2));
  assert.ok(def.repairInterval > def.repairMinInterval);
});

test('five maps: the four classic layouts stay first and Hollowwick Crypt uses the gallery layout', () => {
  assert.equal(MAPS.length, 5);
  assert.deepEqual(MAPS.slice(0, 4).map((m) => m.id), ['blackwood', 'hollowcreek', 'ashwood', 'chapel']);
  const byId = Object.fromEntries(MAPS.map((m) => [m.id, m]));
  assert.equal(byId.blackwood.layout.ring, false);
  assert.equal(byId.blackwood.layout.banks, 1);
  assert.equal(byId.hollowcreek.layout.ring, true);
  assert.equal(byId.hollowcreek.layout.banks, 1);
  assert.equal(byId.ashwood.layout.ring, true);
  assert.equal(byId.ashwood.layout.banks, 2);
  assert.ok(byId.hollowcreek.sizePool.includes('small'));
  assert.ok(byId.ashwood.sizePool.includes('grand'));
  // New chapel map: ring halls, ten nights, and The Warden in its pool.
  assert.equal(byId.chapel.layout.ring, true);
  assert.equal(byId.chapel.nights, 10);
  assert.equal(byId.chapel.difficulty, 3);
  assert.ok(byId.chapel.monsterPool.includes('warden'));
  for (const map of MAPS) {
    assert.equal(map.nights, 10, `${map.id} has 10 nights`);
    assert.equal(map.monsterPool.length, 10, `${map.id} pool covers 10 nights`);
    assert.equal(map.monsterPool[map.monsterPool.length - 1], 'nightmare');
    assert.equal(map.monsterPool.slice(0, -1).includes('nightmare'), false, `${map.id} boss arrives on the final night`);
  }
  assert.ok(byId.chapel.sizePool.every((s) => ['small', 'medium', 'wide', 'large'].includes(s)));
  // Hollowwick Crypt: twin-gallery style, 12 rooms (4 north + 4 inner + 4 outer), ten nights.
  assert.equal(byId.crypt.layout.ring, false);
  assert.equal(byId.crypt.layout.banks, 1);
  assert.equal(byId.crypt.layout.style, 'gallery');
  assert.equal(byId.crypt.roomsPerSide, 4);
  assert.equal(byId.crypt.roomCount, 12);
  assert.equal(byId.crypt.roomCount, byId.blackwood.roomsPerSide * 2);
  assert.equal(byId.crypt.difficulty, 3);
  assert.ok(byId.crypt.monsterPool.includes('warden'));
  for (const key of ['collision', 'nav', 'spawns', 'enemies', 'objectives']) {
    assert.equal(key in byId.crypt.layout, false, `crypt layout must not carry ${key}`);
  }
});

test('monster roster is complete', () => {
  assert.equal(MONSTERS.length, 7);
  const ids = MONSTERS.map((m) => m.id);
  for (const id of ['stalker', 'brute', 'phantom', 'screamer', 'butcher', 'nightmare', 'warden']) {
    assert.ok(ids.includes(id), id);
  }
  const warden = MONSTERS.find((m) => m.id === 'warden');
  assert.equal(warden.unlock, 10);
  for (const a of warden.abilities) assert.ok(ABILITIES[a], `missing ability ${a}`);
  assert.ok(warden.stats.doorDamage > 0 && warden.stats.hp > 0 && warden.stats.hearing > 0);
});

test('generator output and ore costs scale together', () => {
  const gen = STRUCTURES.generator;
  assert.equal(gen.power, 8);
  assert.equal(gen.scrap, 0.5);
  // Level 1..5 output doubles each level.
  for (let lvl = 1; lvl <= 5; lvl++) {
    assert.equal(gen.power * 2 ** (lvl - 1), 8 * 2 ** (lvl - 1));
    assert.equal(gen.scrap * 2 ** (lvl - 1), 0.5 * 2 ** (lvl - 1));
  }
  // Ore costs double each tier (510, 1020, 2040, 4080 electric).
  const ores = ['copperOre', 'silverOre', 'goldOre', 'crystalOre'].map((id) => STRUCTURES[id]);
  assert.deepEqual(ores.map((o) => o.cost.power), [510, 1020, 2040, 4080]);
  assert.deepEqual(ores.map((o) => o.income), [8, 40, 200, 1200]);
  // Each tier pays back faster per unit of electric than the one before.
  const payback = ores.map((o) => o.cost.power / o.income);
  for (let i = 1; i < payback.length; i++) assert.ok(payback[i] < payback[i - 1]);
  // First ore is reachable in one 70 s prep with a level-1 generator.
  assert.ok(ores[0].cost.power <= 66 * gen.power);
  // All ores cost electric only.
  for (const o of ores) {
    assert.equal(o.cost.cash || 0, 0);
    assert.equal(o.cost.scrap || 0, 0);
  }
});

test('expansion gear costs 10k cash, doubles the room and makes 2x build spots', () => {
  const ex = STRUCTURES.expand;
  assert.ok(ex);
  assert.deepEqual(ex.cost, { cash: 10000 });
  assert.equal(ex.upgrade, undefined);
  assert.equal(BUILD_ORDER[BUILD_ORDER.length - 1], 'expand');
  // Every room size ends with exactly 2x spots, split cleanly over both halves.
  const sizes = [[5, 2], [4, 3], [6, 2], [7, 2], [5, 3], [4, 4]];
  for (const [cols, rows] of sizes) {
    const base = cols * rows;
    const original = { minX: 0, maxX: 10, minZ: 20, maxZ: 30, cols, rows, door: { side: 'north', x: 4, z: 19 } };
    const before = slotGridPositions(original);
    assert.equal(before.length, base);
    // Bottom rooms grow south (maxZ doubles), top rooms grow north (minZ halves).
    const grown = { ...original, minZ: 10, maxZ: 30, door: { side: 'north', x: 4, z: 9 } };
    const spots = expansionSlotPositions(grown);
    assert.equal(spots.length, base * 2);
    for (const p of spots) {
      assert.ok(p.x > grown.minX && p.x < grown.maxX && p.z > grown.minZ && p.z < grown.maxZ);
    }
    // Original half keeps exactly the old clean positions.
    for (const p of before) {
      assert.ok(spots.some((s) => Math.abs(s.x - p.x) < 1e-9 && Math.abs(s.z - p.z) < 1e-9));
    }
    const inOldHalf = spots.filter((p) => p.z >= original.minZ && p.z <= original.maxZ);
    const inNewHalf = spots.filter((p) => p.z < original.minZ);
    assert.equal(inOldHalf.length, base);
    assert.equal(inNewHalf.length, base);
    // Top rooms mirror the same rule and keep the door half first.
    const topBefore = { ...original, door: { side: 'south', x: 4, z: 31 } };
    const topGrown = { ...topBefore, minZ: 10, maxZ: 30 };
    const topSpots = expansionSlotPositions(topGrown);
    assert.equal(topSpots.length, base * 2);
    for (const p of slotGridPositions(topBefore)) {
      assert.ok(topSpots.some((s) => Math.abs(s.x - p.x) < 1e-9 && Math.abs(s.z - p.z) < 1e-9));
    }
  }
});

test('hunter scales with night and player upgrades, with beatable caps', () => {
  assert.deepEqual(hunterScale(1, 0), { hp: 1, speed: 1, damage: 1, doorDamage: 1 });
  const early = hunterScale(2, 0);
  const mid = hunterScale(6, 20);
  const late = hunterScale(20, 30);
  assert.ok(mid.hp > early.hp && mid.damage > early.damage && mid.speed > early.speed && mid.doorDamage > early.doorDamage);
  assert.ok(late.hp > mid.hp && late.damage >= mid.damage);
  // Player upgrades add a real boost at the same night.
  const bare = hunterScale(4, 0);
  const built = hunterScale(4, 20);
  for (const k of ['hp', 'speed', 'damage', 'doorDamage']) assert.ok(built[k] > bare[k], k);
  // Caps hold even on extreme Endless nights and fully built rooms.
  const maxed = hunterScale(999, 999);
  assert.equal(maxed.hp, HUNTER_SCALE.hpMax);
  assert.equal(maxed.speed, HUNTER_SCALE.speedMax);
  assert.equal(maxed.damage, HUNTER_SCALE.damageMax);
  assert.equal(maxed.doorDamage, HUNTER_SCALE.doorMax);
  assert.ok(maxed.hp <= 5 && maxed.speed <= 1.45 && maxed.damage <= 2 && maxed.doorDamage <= 2.5);
  // Scaling never drops below base values, even with bad input.
  const low = hunterScale(0, -50);
  for (const k of ['hp', 'speed', 'damage', 'doorDamage']) assert.equal(low[k], 1, k);
});

test('mutation chains unlock tier 2 after tier 1', () => {
  const byId = Object.fromEntries(MUTATIONS.map((m) => [m.id, m]));
  assert.equal(MUTATION_CHAINS.tank.name, 'Tank Chain');
  assert.equal(byId.tank.requires, 'hide');
  assert.equal(byId.shadow.requires, 'shade');
  assert.equal(byId.mimic.requires, 'softstep');
  assert.equal(byId.infiltrator.requires, 'frenzy');
  for (const m of MUTATIONS) {
    if (m.tier === 2) assert.ok(m.requires && byId[m.requires]?.chain === m.chain);
    else assert.equal(m.requires, undefined);
  }
  // Tank: +40% strength and health on top of Thick Hide.
  const m = { maxHp: 100, hp: 100, damageMult: 1, speedBase: 3, attackCdMult: 1, grow(s) { this.scale = s; } };
  byId.hide.apply(m); byId.tank.apply(m);
  assert.equal(m.maxHp, Math.round(130 * 1.4)); assert.equal(m.hp, m.maxHp);
  assert.equal(Math.round(m.damageMult * 100) / 100, 1.4); assert.equal(m.scale, 1.12);
  // Shadow: cameras and alarms ignore it; turrets still target it (no turret flag is set).
  const sh = { maxHp: 100, hp: 100 };
  byId.shade.apply(sh); byId.shadow.apply(sh);
  assert.equal(sh.undetectedBySecurity, true);
  assert.equal(sh.cameraRangeMult, 0.5);
  assert.equal(sh.turretHidden, undefined);
  // Mimic and Infiltrator unlock their abilities.
  const mm = { maxHp: 100, hp: 100, speedBase: 3 };
  byId.softstep.apply(mm); byId.mimic.apply(mm); byId.infiltrator.apply(mm);
  assert.equal(mm.hasMimic, true); assert.equal(mm.hasInfiltrator, true);
  assert.ok(ABILITIES.disguise && ABILITIES.clones);
  // Every mutation costs blood; survivors give a lot more than doors and gear.
  for (const x of MUTATIONS) assert.ok(x.cost > 0, x.id);
  assert.ok(BLOOD_REWARD.survivor > BLOOD_REWARD.door * 5);
  assert.ok(BLOOD_REWARD.door > BLOOD_REWARD.structure);
  // Chains upgrade again and again; each step costs more blood but adds power.
  assert.ok(chainUpgradeCost('tank', 1) > chainUpgradeCost('tank', 0));
  const beforeHp = m.maxHp, beforeDmg = m.damageMult;
  CHAIN_UPGRADES.tank.apply(m);
  CHAIN_UPGRADES.tank.apply(m);
  assert.ok(m.maxHp > beforeHp && m.damageMult > beforeDmg);
  const sh2 = { ...sh, turretRangeMult: 1 };
  CHAIN_UPGRADES.shadow.apply(sh2);
  assert.ok(sh2.turretRangeMult < 1 && sh2.turretRangeMult >= 0.35);
  assert.equal(sh2.undetectedBySecurity, true);
  const mm2 = { ...mm };
  CHAIN_UPGRADES.infiltrator.apply(mm2);
  CHAIN_UPGRADES.infiltrator.apply(mm2);
  assert.equal(mm2.cloneCount, 4);
  assert.equal(mm2.cloneLife, 24 + 12);
  // Reaver chain: Whet opens it, Reaver adds damage and faster attacks, repeats scale.
  assert.equal(byId.reaver.requires, 'whet');
  assert.equal(MUTATION_CHAINS.reaver.name, 'Reaver Chain');
  assert.ok(CHAIN_UPGRADES.reaver && chainUpgradeCost('reaver', 0) === 450);
  const rv = { maxHp: 100, hp: 100, damageMult: 1, speedBase: 3, attackCdMult: 1, grow(s) { this.scale = s; } };
  byId.whet.apply(rv); byId.reaver.apply(rv);
  assert.ok(Math.abs(rv.damageMult - 1.15 * 1.25) < 1e-9);
  assert.ok(Math.abs(rv.attackCdMult - 0.85) < 1e-9);
  assert.ok(Math.abs(rv.speedBase - 3 * 1.08) < 1e-9);
  assert.equal(rv.scale, 1.08);
  const dmgBefore = rv.damageMult, cdBefore = rv.attackCdMult;
  CHAIN_UPGRADES.reaver.apply(rv);
  assert.ok(rv.damageMult > dmgBefore && rv.attackCdMult < cdBefore);
});

test('monster brain picks weak rooms and remembers defended ones', () => {
  const mk = (id, hp, owner = 'bot', trait = 'normal') => ({ id, name: id, owner, trait, door: { hp, maxHp: 100, broken: false }, structures: [] });
  const intel = {};
  const intelFor = (r) => intel[r.id] || {};
  const rand = () => 0.5;
  const rooms = [mk('strong', 100), mk('weak', 20), mk('player', 100, 'player')];
  assert.equal(pickAssaultRoom(rooms, intelFor, { random: rand }).id, 'weak');
  const defended = mk('defended', 100, 'player');
  defended.structures = [{ kind: 'turret', built: true, dead: false }, { kind: 'missile', built: true, dead: false }, { kind: 'electricTrap', built: true, dead: false }];
  assert.ok(scoreRoom(defended, {}, { threat: liveDefense(defended).threat, random: rand }) < scoreRoom(mk('open', 100), {}, { random: rand }));
  const room = mk('r', 100);
  const fresh = scoreRoom(room, {}, { random: rand });
  assert.ok(scoreRoom(room, { fails: 2, threat: 6 }, { random: rand }) < fresh);
  assert.ok(scoreRoom(room, { breaks: 2 }, { random: rand }) > fresh);
});

test('monsters hunt the easiest survivor first, break in and finish the last one', () => {
  const roomA = { id: 'a', owner: 'bot', door: { hp: 100, maxHp: 100, broken: false }, structures: [{ kind: 'turret', built: true, dead: false, slot: { x: 20, z: 0 } }] };
  const roomB = { id: 'b', owner: 'bot', door: { hp: 20, maxHp: 100, broken: false }, structures: [] };
  const playerRoom = { id: 'p', owner: 'player', door: { hp: 100, maxHp: 100, broken: false }, structures: [] };
  const roomAt = (x, z) => {
    if (x >= 10 && x <= 30 && z >= -5 && z <= 5) return roomA;
    if (x >= 40 && x <= 70 && z >= -5 && z <= 5) return roomB;
    if (x >= 90 && x <= 120 && z >= -5 && z <= 5) return playerRoom;
    return null;
  };
  const mk = (name, x, z, hp = 100) => ({ name, alive: true, x, z, hp, maxHp: 100, room: null, hidden: false, sleeping: false });
  const weak = mk('Weak', 50, 0, 80);
  const other = mk('Other', 20, 0, 100);
  const player = mk('Player', 100, 0, 50);
  const survivors = [other, weak, player];
  const game = { time: 10, allSurvivors: () => survivors.filter((s) => s.alive), world: { roomAt } };
  const fake = {
    game, x: 45, z: 0, hp: 8, maxHp: 100, state: 'patrol', target: null, prey: null,
    path: {}, repathTimer: 0.5, patrolGoal: {}, patrolRoom: {}, smashTarget: {}, memory: null,
    _preyCost: Monster.prototype._preyCost,
    _easiestSurvivor: Monster.prototype._easiestSurvivor,
    _pickPrey: Monster.prototype._pickPrey,
    _survivorsInMyRoom: Monster.prototype._survivorsInMyRoom,
    _decide: Monster.prototype._decide,
    abilityReady: () => false,
    useAbility: () => false
  };
  // Weak door and lower health make the first target.
  assert.equal(fake._pickPrey(), weak);
  fake._decide();
  assert.equal(fake.target, weak);
  assert.equal(fake.state, 'hunt');
  // Low health does not make a predator retreat.
  assert.notEqual(fake.state, 'retreat');
  // After a kill, move on to the next easiest survivor until the last one.
  weak.alive = false;
  fake._decide();
  assert.equal(fake.target, other);
  other.alive = false;
  fake._decide();
  assert.equal(fake.target, player);
  // A person in the room is attacked before the old prey elsewhere.
  const intruder = mk('Intruder', 25, 0, 100);
  survivors.push(intruder);
  fake.x = 20; fake.z = 0;
  fake.prey = player;
  fake._decide();
  assert.equal(fake.target, intruder);
  assert.equal(fake.prey, intruder);
  assert.notEqual(fake.state, 'smash');
  // When prey leaves the room for the hall, drop the old door and chase.
  fake.state = 'door'; fake.doorRoom = roomA; fake.prey = intruder; fake.target = intruder;
  intruder.x = 80; intruder.z = 0;
  fake._decide();
  assert.equal(fake.target, intruder);
  assert.equal(fake.state, 'hunt');
  assert.equal(fake.doorRoom, null);
  // No door cower or retreat remains in the AI source.
  const src = readFileSync(new URL('../src/entities/Monster.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('this.state = STATE.RETREAT'));
  assert.ok(!src.includes('this.brain.avoid[room.id] ='));
  assert.ok(src.includes('_easiestSurvivor') && src.includes('_survivorsInMyRoom'));
  // Survivor bots stop repairing a door while a monster is hitting it.
  const aiSrc = readFileSync(new URL('../src/entities/SurvivorAI.js', import.meta.url), 'utf8');
  assert.ok(aiSrc.includes('monsterAtDoor') && aiSrc.includes('!door.broken && !monsterAtDoor'));
});

test('settings update button checks the live update file and native updater is wired', async () => {
  assert.equal(isNewerVersion('1.6.5', '1.6.4'), true);
  assert.equal(isNewerVersion('1.10.0', '1.9.9'), true);
  assert.equal(isNewerVersion('1.6.5', '1.6.5'), false);
  assert.equal(isNewerVersion('1.6.4', '1.6.5'), false);
  const manifest = { version: '1.6.6', versionCode: 35, sha256: 'a'.repeat(64), parts: ['updates/a.part00'] };
  const okFetch = async () => ({ ok: true, status: 200, json: async () => manifest });
  const res = await checkForUpdate({ currentVersion: '1.6.5', currentCode: 34, fetchImpl: okFetch });
  assert.equal(res.ok, true);
  assert.equal(res.newer, true);
  assert.equal(res.manifest.version, '1.6.6');
  assert.equal((await checkForUpdate({ currentVersion: '1.6.6', currentCode: 35, fetchImpl: okFetch })).newer, false);
  assert.equal((await checkForUpdate({ currentVersion: '1.6.6', fetchImpl: okFetch })).newer, false);
  assert.equal((await checkForUpdate({ currentVersion: '1.6.5', fetchImpl: okFetch })).newer, true);
  assert.equal((await checkForUpdate({ currentVersion: '1.6.5', fetchImpl: async () => ({ ok: false, status: 503 }) })).ok, false);
  assert.equal((await checkForUpdate({ currentVersion: '1.6.5', fetchImpl: async () => { throw new Error('offline'); } })).ok, false);
  assert.deepEqual(resolveUpdateParts(manifest, UPDATE_MANIFEST_URL), ['https://itskidd03-byte.github.io/Memory-/updates/a.part00']);
  assert.ok(UPDATE_MANIFEST_URL.endsWith('/update.json'));
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  assert.ok(ui.includes('id="set-update"') && ui.includes('UPDATE TO LATEST VERSION') && ui.includes('runUpdate()'));
  const plugin = readFileSync(new URL('../android/app/src/main/java/com/hauntehall/nightfall/AppUpdaterPlugin.java', import.meta.url), 'utf8');
  assert.ok(plugin.includes('downloadAndInstall') && plugin.includes('canRequestPackageInstalls') && plugin.includes('SHA-256'));
  const main = readFileSync(new URL('../android/app/src/main/java/com/hauntehall/nightfall/MainActivity.java', import.meta.url), 'utf8');
  assert.ok(main.includes('registerPlugin(AppUpdaterPlugin.class)'));
  const manifestXml = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.ok(manifestXml.includes('REQUEST_INSTALL_PACKAGES'));
  const sw = readFileSync(new URL('../src/sw.template.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("url.pathname.endsWith('/update.json')"));
  assert.ok(existsSync(new URL('../scripts/publish-update.mjs', import.meta.url)));
});

test('service worker and site keep the page fresh after a deploy', () => {
  const sw = readFileSync(new URL('../src/sw.template.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("fetch(req, { cache: 'no-cache' })"), 'fresh page from the network');
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("updateViaCache: 'none'"), 'worker script is not read from the HTTP cache');
  assert.ok(main.includes("addEventListener('controllerchange'"), 'open page reloads when a new worker takes over');
  const worker = readFileSync(new URL('../site/worker.js', import.meta.url), 'utf8');
  assert.ok(worker.includes("url.pathname === '/index.html'"), 'site sends a no-cache header for the page');
  assert.ok(worker.includes('no-store'));
});

test('Wayne is level 1, shows only curses, and is solo/endless only', () => {
  const wayne = SURVIVORS.find((s) => s.id === 'wayne');
  assert.ok(wayne);
  assert.equal(SURVIVORS.length, 14);
  assert.equal(wayne.unlock, 1);
  assert.deepEqual(wayne.curses, ['Louder footsteps', 'Only 1 health']);
  assert.deepEqual(wayne.modes, ['solo', 'endless']);
  // The card text must not announce his hidden speed, Diamond Door or Impaler.
  assert.ok(!/speed|diamond|impaler|turret/i.test(`${wayne.desc} ${wayne.perk} ${wayne.curses.join(' ')}`));
  assert.deepEqual(WAYNE, { hp: 1, speedMult: 2, noiseMult: 2 });
  assert.equal(survivorAllowedInMode('wayne', 'solo'), true);
  assert.equal(survivorAllowedInMode('wayne', 'endless'), true);
  assert.equal(survivorAllowedInMode('wayne', 'solo', { coop: true }), false);
  assert.equal(survivorAllowedInMode('wayne', 'endless', { coop: true }), false);
  assert.equal(survivorAllowedInMode('wayne', 'monster'), false);
  assert.equal(survivorAllowedInMode('mara', 'monster'), true);
  assert.ok(!aiSurvivorTeam().some((s) => s.id === 'wayne'));
  assert.equal(aiSurvivorTeam().length, 13);
  // The Impaler is Wayne's secret structure and sits before Expansion Gear.
  const imp = STRUCTURES.impaler;
  assert.ok(imp);
  assert.equal(imp.onlyFor, 'wayne');
  assert.equal(imp.kind, 'defense');
  assert.ok(BUILD_ORDER.includes('impaler'));
  assert.ok(BUILD_ORDER.indexOf('impaler') < BUILD_ORDER.indexOf('expand'));
  assert.equal(BUILD_ORDER[BUILD_ORDER.length - 1], 'expand');
  assert.ok(imp.bleed > 0 && imp.bleedPerLevel > 0 && imp.rangePerLevel > 0);
});

test('Wayne has 1 health, 2x speed, loud footsteps, and healing cannot pass 1', () => {
  const scene = { add() {} };
  const makeGame = () => ({
    scene, coopGuest: false,
    audio: { play() {} },
    effects: { spawnBurst() {} },
    ui: { flashDamage() {} },
    shake() {},
    onPlayerDied() {}
  });
  const wayneDef = SURVIVORS.find((s) => s.id === 'wayne');
  const w = new Player(makeGame(), wayneDef, { x: 0, z: 0 });
  assert.equal(w.maxHp, 1);
  assert.equal(w.hp, 1);
  assert.ok(Math.abs(w.moveSpeed - 6.8) < 1e-9);
  assert.ok(Math.abs(w.sprintSpeed - 11.2) < 1e-9);
  assert.equal(w.noiseMod, 2);
  w.heal(50);
  assert.equal(w.hp, 1);
  w.takeDamage(10, 'test');
  assert.equal(w.alive, false);
  const mara = new Player(makeGame(), SURVIVORS[0], { x: 0, z: 0 });
  assert.equal(mara.maxHp, 100);
  assert.equal(mara.moveSpeed, 3.4);
  assert.equal(mara.noiseMod, 1);
});

test('shawn, tiff and jess join the survivor roster with their perks', () => {
  const byId = Object.fromEntries(SURVIVORS.map((s) => [s.id, s]));
  for (const id of ['shawn', 'tiff', 'jess']) {
    assert.ok(byId[id], id);
    assert.equal(byId[id].unlock, 1);
    assert.ok(byId[id].perk && byId[id].perk.length > 0);
    assert.equal(survivorAllowedInMode(id, 'solo'), true);
    assert.equal(survivorAllowedInMode(id, 'endless'), true);
    assert.ok(aiSurvivorTeam().some((s) => s.id === id));
  }
  assert.match(byId.shawn.perk, /2×.*cash.*scrap.*electric.*gold.*research/i);
  assert.equal(SHAWN.resourceMult, 2);
  assert.equal(TIFF.damageMult, 2);
  assert.equal(JESS.shieldHp, 300);
});

test('Shawn doubles all resource gains and Tiff doubles all player damage', () => {
  const scene = { add() {} };
  const makeGame = () => ({
    scene, coopGuest: false,
    audio: { play() {} }, effects: { spawnBurst() {} },
    ui: { flashDamage() {} }, shake() {}, onPlayerDied() {}
  });
  const shawnDef = SURVIVORS.find((s) => s.id === 'shawn');
  const tiffDef = SURVIVORS.find((s) => s.id === 'tiff');
  const jessDef = SURVIVORS.find((s) => s.id === 'jess');
  const maraDef = SURVIVORS.find((s) => s.id === 'mara');
  const shawnPlayer = new Player(makeGame(), shawnDef, { x: 0, z: 0 });
  const tiffPlayer = new Player(makeGame(), tiffDef, { x: 0, z: 0 });
  const jessPlayer = new Player(makeGame(), jessDef, { x: 0, z: 0 });
  const maraPlayer = new Player(makeGame(), maraDef, { x: 0, z: 0 });
  assert.equal(shawnPlayer.resourceMult, 2);
  assert.equal(tiffPlayer.damageMult, 2);
  assert.equal(jessPlayer.doorShield, 300);
  assert.equal(maraPlayer.resourceMult, 1);
  assert.equal(maraPlayer.damageMult, 1);
  assert.equal(maraPlayer.doorShield, 0);

  const mkGame = (id, mode = 'solo') => ({
    mode, survivorDef: { id }, player: { def: { id } }, coopPlayers: [],
    playerRoom: { id: 'shared' },
    resources: { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 },
    hasPlayerSurvivor: Game.prototype.hasPlayerSurvivor,
    resourceGainMult: Game.prototype.resourceGainMult,
    playerDamageMult: Game.prototype.playerDamageMult,
    addResource: Game.prototype.addResource
  });
  const sg = mkGame('shawn');
  for (const k of ['cash', 'scrap', 'power', 'gold', 'research']) sg.addResource(k, 10);
  assert.deepEqual(sg.resources, { cash: 20, scrap: 20, power: 20, gold: 20, research: 20 });
  const monsterShawn = mkGame('shawn', 'monster');
  monsterShawn.addResource('cash', 10);
  assert.equal(monsterShawn.resources.cash, 10);
  const plain = mkGame('mara');
  plain.addResource('cash', 10);
  assert.equal(plain.resources.cash, 10);

  const tg = mkGame('tiff');
  assert.equal(tg.playerDamageMult(tg.playerRoom), 2);
  assert.equal(tg.playerDamageMult({ id: 'other' }), 1);
  assert.equal(mkGame('tiff', 'monster').playerDamageMult(), 1);

  // Tiff's melee hit is doubled; another survivor's is not.
  const hits = [];
  const fake = {
    coopGuest: false, audio: { play() {} }, emitNoise() {},
    effects: { spawnBurst() {}, tracer() {} },
    monsters: [{ alive: true, x: 0, z: 1, takeDamage(d) { hits.push(d); } }],
    player: tiffPlayer
  };
  const tiffAttack = { x: 0, z: 0, facing: 0, def: tiffPlayer.def, damageMult: tiffPlayer.damageMult };
  Game.prototype.resolvePlayerAttack.call(fake, tiffAttack);
  assert.equal(hits[0], 28);
  const otherHits = [];
  fake.monsters = [{ alive: true, x: 0, z: 1, takeDamage(d) { otherHits.push(d); } }];
  Game.prototype.resolvePlayerAttack.call(fake, { x: 0, z: 0, facing: 0, def: maraPlayer.def, damageMult: maraPlayer.damageMult });
  assert.equal(otherHits[0], 14);
});

test('lightning adds its wash to the current room light and leaves the night base alone', () => {
  const g = {
    time: 0, darkUntil: 0, scene: { fog: { density: 1 } }, quality: { fog: 0.01 }, mutator: null, phase: 'prep', expedition: null,
    world: { hemi: { intensity: 0 }, ambientLight: { intensity: 0 }, lightningFlash: 0 }
  };
  Game.prototype.updateDarkness.call(g);
  assert.equal(g.world.hemi.intensity, 1.35);
  assert.equal(g.world.ambientLight.intensity, 0.55);
  // At night the dark base is 0.4 / 0.15; a flash of 0.5 adds wash on top of it.
  g.time = 10; g.darkUntil = 20; g.world.lightningFlash = 0.5;
  Game.prototype.updateDarkness.call(g);
  assert.ok(Math.abs(g.world.hemi.intensity - (0.4 + 0.5 * 1.6)) < 1e-9);
  assert.ok(Math.abs(g.world.ambientLight.intensity - (0.15 + 0.5 * 0.6)) < 1e-9);
  // When the flash ends the room returns to the dark base, not the bright default.
  g.world.lightningFlash = 0;
  Game.prototype.updateDarkness.call(g);
  assert.equal(g.world.hemi.intensity, 0.4);
  assert.equal(g.world.ambientLight.intensity, 0.15);
});

test('the first guide claim step runs after playerRoom is set, so the toast gives the next step', () => {
  const toasts = [];
  let roomAtEvent = null;
  const game = {
    mode: 'solo', survivorDef: { id: 'mara' }, player: null, coopPlayers: [], playerRoom: null,
    world: { refreshDoor() {}, rooms: [] }, save: null,
    tutorial: { event(id) { if (id === 'claim') roomAtEvent = game.playerRoom; } },
    audio: { play() {} }, effects: { spawnBurst() {} },
    ui: { toast(text) { toasts.push(text); }, openBuild() {} },
    hasPlayerSurvivor() { return false; },
    claimRoom: Game.prototype.claimRoom
  };
  const room = {
    name: 'Room 1', owner: null, center: { x: 0, z: 0 }, slots: [], structures: [],
    door: { hp: 0, maxHp: 240, level: 1, broken: false, hits: 0 }
  };
  assert.equal(game.claimRoom(room, 'player', false), true);
  assert.equal(room.owner, 'player');
  assert.equal(roomAtEvent, room);
  assert.equal(game.playerRoom, room);
  assert.equal(toasts.length, 1);
});

test('Jess gets a door shield that must break before the door takes damage', () => {
  const refreshed = [];
  const world = { refreshDoor(room) { refreshed.push(room); } };
  const game = {
    mode: 'solo', survivorDef: { id: 'jess' }, player: null, coopPlayers: [], playerRoom: null,
    world, tutorial: { event() {} }, audio: { play() {} }, effects: { spawnBurst() {} },
    ui: { toast() {}, openBuild() {} },
    hasPlayerSurvivor: Game.prototype.hasPlayerSurvivor,
    claimRoom: Game.prototype.claimRoom
  };
  const room = {
    name: 'Room 1', owner: null, center: { x: 0, z: 0 }, slots: [], structures: [],
    door: { hp: 0, maxHp: 240, level: 1, broken: false, hits: 0 }
  };
  assert.equal(game.claimRoom(room, 'player', false), true);
  assert.equal(refreshed.length, 1);
  assert.equal(room.door.shieldHp, JESS.shieldHp);
  assert.equal(room.door.shieldMax, JESS.shieldHp);
  assert.equal(room.door.hp, room.door.maxHp);

  // Other survivors do not get a shield.
  game.survivorDef = { id: 'mara' };
  const maraRoom = {
    name: 'Room 2', owner: null, center: { x: 0, z: 0 }, slots: [], structures: [],
    door: { hp: 0, maxHp: 240, level: 1, broken: false, hits: 0 }
  };
  game.claimRoom(maraRoom, 'player', false);
  assert.equal(maraRoom.door.shieldHp, undefined);

  const emptyWorld = {};
  const d = room.door;
  assert.equal(World.prototype.attackDoor.call(emptyWorld, room, 100), false);
  assert.equal(d.hp, 240);
  assert.equal(d.shieldHp, 200);
  assert.equal(d.broken, false);
  assert.equal(World.prototype.attackDoor.call(emptyWorld, room, 250), false);
  assert.equal(d.hp, 240);
  assert.equal(d.shieldHp, 0);
  assert.equal(d.broken, false);
  assert.equal(World.prototype.attackDoor.call(emptyWorld, room, 50), false);
  assert.equal(d.hp, 190);
  assert.equal(d.shieldHp, 0);
});

test('Diamond Door ignores all damage and the Impaler pins and bleeds a monster', () => {
  const world = {};
  const room = { door: { diamond: true, hp: 240, maxHp: 240, broken: false, hits: 0, level: 1 } };
  assert.equal(World.prototype.attackDoor.call(world, room, 9999), false);
  assert.equal(room.door.hp, 240);
  assert.equal(room.door.maxHp, 240);
  assert.equal(room.door.broken, false);
  assert.equal(room.door.hits, 0);

  const bursts = [];
  const monster = {
    alive: true, pinned: false, bleedDps: 0, disguised: false, state: 'patrol',
    hp: 30, x: 2, z: 3, speed: 2, path: {}, target: {}, doorRoom: {}, attackCd: 0,
    _bleedFx: 0.2, mesh: { position: { y: 1 } },
    rig: { speed: 0, setAnim() {}, update() {} },
    game: { effects: { spawnBurst: (...args) => bursts.push(args) }, audio: { play() {} } },
    _sync() {}, died: false, die() { this.died = true; this.alive = false; }
  };
  assert.equal(Monster.prototype.impale.call(monster, 10, null), true);
  assert.equal(monster.pinned, true);
  assert.equal(monster.state, 'pinned');
  assert.equal(monster.bleedDps, 10);
  assert.equal(monster.speed, 0);
  assert.equal(monster.target, null);
  Monster.prototype.update.call(monster, 1);
  assert.equal(monster.alive, true);
  assert.equal(monster.hp, 20);
  assert.equal(monster.died, false);
  Monster.prototype.update.call(monster, 1);
  assert.equal(monster.hp, 10);
  Monster.prototype.update.call(monster, 1);
  assert.equal(monster.hp, 0);
  assert.equal(monster.died, true);
  assert.ok(bursts.length >= 2);
});

test('Wayne Diamond Door stays normal until a built Repair Station reaches level 3', () => {
  const refreshed = [];
  const world = { refreshDoor(room) { refreshed.push(room); } };
  const game = {
    survivorDef: { id: 'wayne' }, player: null, coopPlayers: [], playerRoom: null,
    world, tutorial: { event() {} }, audio: { play() {} }, effects: { spawnBurst() {} },
    ui: { toast() {}, openBuild() {} },
    hasPlayerSurvivor: Game.prototype.hasPlayerSurvivor,
    claimRoom: Game.prototype.claimRoom,
    checkWayneDiamond: Game.prototype.checkWayneDiamond,
    applyWayneDiamond: Game.prototype.applyWayneDiamond
  };
  const slot = { x: 0, z: 0, structure: null };
  const room = {
    name: 'Room 1', owner: null, center: { x: 0, z: 0 }, slots: [slot], structures: [],
    door: { hp: 100, maxHp: 240, level: 1, broken: false, hits: 0 }
  };
  assert.equal(game.claimRoom(room, 'player', false), true);
  assert.ok(!room.door.diamond);
  assert.equal(refreshed.length, 1);

  const station = { kind: 'repairStation', level: 1, built: true, dead: false, slot };
  slot.structure = station;
  room.structures.push(station);
  assert.equal(game.checkWayneDiamond(room), false);
  station.level = 2;
  assert.equal(game.checkWayneDiamond(room), false);
  assert.ok(!room.door.diamond);
  station.built = false;
  assert.equal(game.checkWayneDiamond(room), false);
  station.built = true;
  station.level = 3;
  assert.equal(game.checkWayneDiamond(room), true);
  assert.equal(room.door.diamond, true);
  assert.equal(room.door.broken, false);
  assert.equal(refreshed.length, 2);

  // The unlock is permanent: upgrading the Repair Station past level 3,
  // dropping its level or removing it never takes the Diamond Door away.
  for (const level of [4, 5, 1]) {
    station.level = level;
    assert.equal(game.checkWayneDiamond(room), false);
    assert.equal(room.door.diamond, true);
  }
  station.dead = true;
  room.structures = [];
  assert.equal(game.checkWayneDiamond(room), false);
  assert.equal(room.door.diamond, true);
  // Even if a door somehow loses the flag, the latch puts it back without a station.
  room.door.diamond = false;
  assert.equal(game.checkWayneDiamond(room), true);
  assert.equal(room.door.diamond, true);

  // Another survivor never unlocks Wayne's Diamond Door.
  game.survivorDef = { id: 'mara' };
  const maraRoom = {
    owner: 'player', door: { hp: 100, maxHp: 240, level: 1, broken: false },
    structures: [{ kind: 'repairStation', level: 3, built: true, dead: false }]
  };
  game.playerRoom = maraRoom;
  assert.equal(game.checkWayneDiamond(maraRoom), false);
  assert.ok(!maraRoom.door.diamond);
});

test('Toggle Switch unlocks after Prestige 1 and a built LV 3 Repair Station, then toggles Diamond Doors for any character and online', () => {
  const def = STRUCTURES.diamondSwitch;
  assert.ok(def);
  assert.equal(def.prestigeReq, 1);
  assert.equal(def.cost.scrap || 0, 0);
  assert.ok(BUILD_ORDER.includes('diamondSwitch'));
  assert.equal(content.buildCategory('diamondSwitch'), 'structures');

  const save = { data: { prestige: { level: 0, abilities: {} } } };
  const stationSlot = { x: 0, z: 0, structure: null };
  const switchSlot = { x: 1, z: 0, structure: null };
  const r1 = {
    name: 'R1', owner: 'player', center: { x: 0, z: 0 }, slots: [stationSlot, switchSlot], structures: [],
    door: { hp: 100, maxHp: 100, level: 1, broken: false }
  };
  const r2 = {
    name: 'R2', owner: 'player', center: { x: 8, z: 0 }, slots: [], structures: [],
    door: { hp: 100, maxHp: 100, level: 1, broken: false }
  };
  const botRoom = {
    name: 'Bot room', owner: 'bot', center: { x: 16, z: 0 }, slots: [], structures: [],
    door: { hp: 100, maxHp: 100, level: 1, broken: false, diamond: false }
  };
  const adjoining = { a: r1, b: r2, level: 1, broken: false, diamond: false };
  const world = {
    rooms: [r1, r2, botRoom], adjoiningDoors: [adjoining],
    refreshDoor() {}, _doorVisual() {}
  };
  const toasts = [];
  const game = {
    save, bannedBuilds: new Set(), survivorDef: { id: 'mara' }, player: null, coopPlayers: [],
    playerRoom: r1, world, structures: [], mode: 'solo', coopGuest: false, selectedStructure: null,
    ui: { toast(m) { toasts.push(m); }, refreshStructure() {} }, audio: { play() {} },
    canBuildKind: Game.prototype.canBuildKind,
    hasRepairBenchLv3: Game.prototype.hasRepairBenchLv3,
    hasActiveDiamondSwitch: Game.prototype.hasActiveDiamondSwitch,
    diamondDoorActive: Game.prototype.diamondDoorActive,
    refreshDiamondDoors: Game.prototype.refreshDiamondDoors,
    setDiamondSwitch: Game.prototype.setDiamondSwitch,
    toggleSelectedSwitch: Game.prototype.toggleSelectedSwitch
  };

  // Not visible before Prestige 1, even with a LV 3 Repair Station.
  const station = { kind: 'repairStation', level: 3, built: true, dead: false, slot: stationSlot };
  stationSlot.structure = station;
  r1.structures.push(station);
  assert.equal(game.canBuildKind('diamondSwitch'), false);
  save.data.prestige.level = 1;
  station.level = 2;
  assert.equal(game.canBuildKind('diamondSwitch'), false, 'needs a LV 3 Repair Station');
  station.level = 3;
  station.built = false;
  assert.equal(game.canBuildKind('diamondSwitch'), false, 'needs a built Repair Station');
  station.built = true;
  station.dead = true;
  assert.equal(game.canBuildKind('diamondSwitch'), false, 'broken Repair Station does not count');
  station.dead = false;
  assert.equal(game.canBuildKind('diamondSwitch'), true);
  // A bot room's Repair Station never unlocks the player's Toggle Switch.
  const botStation = { kind: 'repairStation', level: 3, built: true, dead: false, slot: {} };
  botRoom.structures.push(botStation);
  r1.structures = r1.structures.filter((s) => s !== station);
  assert.equal(game.canBuildKind('diamondSwitch'), false);
  r1.structures.push(station);

  const sw = { kind: 'diamondSwitch', built: false, dead: false, on: false, room: r1, slot: switchSlot };
  switchSlot.structure = sw;
  r1.structures.push(sw);
  game.structures.push(sw);
  game.selectedStructure = sw;
  assert.equal(game.setDiamondSwitch(sw, true), false, 'an unfinished switch does nothing');
  assert.ok(!r1.door.diamond && !r2.door.diamond && !adjoining.diamond);
  sw.built = true;
  assert.equal(game.setDiamondSwitch(sw, true), true);
  assert.equal(sw.on, true);
  assert.equal(r1.door.diamond, true);
  assert.equal(r2.door.diamond, true);
  assert.equal(adjoining.diamond, true);
  assert.equal(botRoom.door.diamond, false, 'bot doors stay normal');
  assert.equal(sw.level, undefined, 'toggle switch has no upgrade track');

  // Works in every mode for another character too.
  for (const mode of ['solo', 'monster']) {
    game.mode = mode;
    game.survivorDef = { id: 'ellis' };
    assert.equal(game.toggleSelectedSwitch(), false);
    assert.equal(sw.on, false);
    assert.ok(!r1.door.diamond && !r2.door.diamond && !adjoining.diamond);
    assert.equal(game.toggleSelectedSwitch(), true);
    assert.equal(sw.on, true);
    assert.equal(r1.door.diamond, true);
    assert.equal(adjoining.diamond, true);
  }

  // Wayne's permanent latch stays even when the switch is turned off.
  game.wayneDiamondUnlocked = true;
  assert.equal(game.setDiamondSwitch(sw, false), false);
  assert.equal(r1.door.diamond, true);
  assert.equal(adjoining.diamond, true);
  game.wayneDiamondUnlocked = false;
  game.refreshDiamondDoors();
  assert.ok(!r1.door.diamond && !r2.door.diamond && !adjoining.diamond);

  // Online guest: toggling sends a command to the host instead of editing the shared dorm.
  sw.on = false;
  let sent = null;
  const guest = {
    ...game, mode: 'solo', coopGuest: true,
    coopCommand(act, data) { sent = { act, data }; },
    setDiamondSwitch: Game.prototype.setDiamondSwitch,
    toggleSelectedSwitch: Game.prototype.toggleSelectedSwitch
  };
  guest.selectedStructure = sw;
  assert.equal(guest.toggleSelectedSwitch(), true);
  assert.deepEqual(sent, { act: 'toggleSwitch', data: { slot: 1, on: 1 } });
  assert.equal(sw.on, false, 'guest waits for the host snapshot');

  // Host applies the guest's toggle command.
  let hostOn = null;
  const host = {
    coopPlayers: [{ alive: true }], mode: 'solo', state: 'playing',
    _coopPartnerFor() { return { name: 'Guest' }; },
    _coopStructAt() { return sw; },
    setDiamondSwitch(s, on) { hostOn = on; s.on = on; return on; },
    applyCoopCommand: Game.prototype.applyCoopCommand
  };
  sw.built = true;
  host.applyCoopCommand({ act: 'toggleSwitch', slot: 1, on: 1 }, {});
  assert.equal(hostOn, true);

  // The host ignores toggle commands for a broken or unfinished switch.
  let toggles = 0;
  const guardedHost = {
    ...host,
    setDiamondSwitch(s, on) { toggles++; s.on = on; return on; }
  };
  sw.built = false;
  guardedHost.applyCoopCommand({ act: 'toggleSwitch', slot: 1, on: 1 }, {});
  sw.built = true;
  sw.dead = true;
  guardedHost.applyCoopCommand({ act: 'toggleSwitch', slot: 1, on: 0 }, {});
  assert.equal(toggles, 0);
  sw.dead = false;
  guardedHost.applyCoopCommand({ act: 'toggleSwitch', slot: 1, on: 0 }, {});
  assert.equal(toggles, 1);
});

test('each monster kill makes that monster slightly stronger when it respawns', () => {
  assert.deepEqual(killBuff(0), { hp: 1, speed: 1, damage: 1 });
  assert.deepEqual(killBuff(-3), { hp: 1, speed: 1, damage: 1 });
  const one = killBuff(1);
  assert.deepEqual(one, { hp: 1 + KILL_BUFF.hp, speed: 1 + KILL_BUFF.speed, damage: 1 + KILL_BUFF.damage });
  assert.ok(one.hp > 1 && one.hp < 1.1);
  assert.ok(one.speed > 1 && one.speed < 1.05);
  assert.ok(one.damage > 1 && one.damage < 1.1);
  const two = killBuff(2);
  assert.ok(two.hp > one.hp && two.speed > one.speed && two.damage > one.damage);
  assert.deepEqual(killBuff(KILL_BUFF.maxKills), killBuff(999));
  assert.ok(killBuff(KILL_BUFF.maxKills).hp < 1.6);

  // Nightmare: 2× monster health and damage, and +15% health and damage per death, uncapped.
  assert.equal(DIFFICULTIES.nightmare.hp, 2);
  assert.equal(DIFFICULTIES.nightmare.damage, 2);
  assert.deepEqual(killBuff(0, NIGHTMARE_KILL_BUFF), { hp: 1, speed: 1, damage: 1 });
  const nmOne = killBuff(1, NIGHTMARE_KILL_BUFF);
  assert.ok(Math.abs(nmOne.hp - 1.15) < 1e-9);
  assert.ok(Math.abs(nmOne.damage - 1.15) < 1e-9);
  assert.equal(nmOne.speed, 1);
  const nmTen = killBuff(10, NIGHTMARE_KILL_BUFF);
  assert.ok(Math.abs(nmTen.hp - 2.5) < 1e-9 && Math.abs(nmTen.damage - 2.5) < 1e-9);
  assert.ok(nmTen.hp > killBuff(10).hp);
  const gameSrc = readFileSync(new URL('../src/core/Game.js', import.meta.url), 'utf8');
  assert.ok(gameSrc.includes("this.difficulty?.id === 'nightmare'") && gameSrc.includes('killBuff(killed, NIGHTMARE_KILL_BUFF)'));

  const stats = { kills: 0 };
  const gained = [];
  const game = {
    mode: 'solo', matchStats: stats, monsterKillBuffs: {},
    save: { addStat() {}, achievement() { return null; } },
    ui: { toast() {} }, addResource(kind, amount) { gained.push([kind, amount]); },
    caption() {},
    onMonsterKilled: Game.prototype.onMonsterKilled
  };
  const brute = { name: 'The Brute', def: { id: 'brute' }, modelDef: { id: 'brute' }, isClone: false };
  game.onMonsterKilled(brute);
  assert.equal(stats.kills, 1);
  assert.equal(game.monsterKillBuffs.brute, 1);
  assert.deepEqual(gained[0], ['cash', 60]);
  game.onMonsterKilled(brute);
  assert.equal(game.monsterKillBuffs.brute, 2);
  game.onMonsterKilled({ name: 'Clone', def: { id: 'clone' }, modelDef: { id: 'brute' }, isClone: true });
  assert.equal(game.monsterKillBuffs.brute, 2);
  assert.equal(stats.kills, 2);
});

test('skill tree has 21 branches, 210 slots and costs 100,000 research per slot', () => {
  assert.equal(SKILL_BRANCHES.length, 21);
  assert.equal(SKILL_SLOTS, 10);
  assert.equal(SKILL_TOTAL_SLOTS, 210);
  assert.equal(SKILL_COST, 100000);
  assert.equal(new Set(SKILL_BRANCHES.map((b) => b.id)).size, 21);
  assert.ok(SKILL_BRANCHES.some((b) => b.id === 'banking'));
  for (const id of ['armor', 'firearms', 'precision', 'guardTraining', 'builder', 'adrenaline', 'fieldMedic', 'flashbang', 'secondWind']) {
    assert.ok(SKILL_BRANCHES.some((b) => b.id === id), id);
  }
  const clean = sanitizeSkillTree({ vitality: 99, strength: -4, banking: 2.9, bogus: 5 });
  assert.equal(clean.vitality, 99, 'ranks above 10 stay saved');
  assert.equal(clean.strength, 0);
  assert.equal(clean.banking, 2);
  assert.equal(clean.bogus, undefined);

  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    assert.equal(save.research, 0);
    assert.equal(save.canUpgradeSkill('vitality'), false);
    assert.equal(save.upgradeSkill('vitality'), false);
    save.addResearch(250000);
    assert.equal(save.research, 250000);
    assert.equal(save.canUpgradeSkill('vitality'), true);
    assert.equal(save.upgradeSkill('vitality'), true);
    assert.equal(save.research, 150000);
    assert.equal(save.skillLevel('vitality'), 1);
    assert.ok(Math.abs(save.skillMultiplier('vitality', 0.1) - 1.1) < 1e-9);
    assert.equal(save.upgradeSkill('vitality'), true);
    assert.equal(save.upgradeSkill('vitality'), false);
    assert.equal(save.upgradeSkill('not-a-branch'), false);
    // 210 slots in total can be bought (2 vitality ranks are already owned).
    save.addResearch(SKILL_COST * 300);
    let bought = 0;
    for (const b of SKILL_BRANCHES) {
      while (save.skillLevel(b.id) < SKILL_SLOTS && save.upgradeSkill(b.id)) bought++;
    }
    assert.equal(bought, 208);
    assert.equal(save.skillSlotsTotal(), 210);
    // Ranks keep stacking past the old 10-rank limit.
    save.addResearch(SKILL_COST);
    assert.equal(save.upgradeSkill('agility'), true);
    assert.equal(save.skillTreeLevel('agility'), SKILL_SLOTS + 1);
    assert.equal(save.skillSlotsTotal(), 211);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('Bank keeps 5% of last run currency per slot and saves research', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.setLastRun({ cash: 1000, scrap: 200, power: 100, gold: 100 });
    assert.deepEqual(save.carryCurrency(), { pct: 0, cash: 0, scrap: 0, power: 0, gold: 0 });
    save.addResearch(SKILL_COST);
    assert.equal(save.upgradeSkill('banking'), true);
    const carry = save.carryCurrency();
    assert.equal(carry.pct, 0.05);
    assert.deepEqual([carry.cash, carry.scrap, carry.power, carry.gold], [50, 10, 5, 5]);
    save.addResearch(SKILL_COST);
    assert.equal(save.upgradeSkill('banking'), true);
    assert.equal(save.carryCurrency().pct, 0.10);
    assert.equal(save.carryCurrency().cash, 100);
    assert.equal(save.addResearch(1234.9), 1235);
    assert.equal(save.data.selected.weapon, 'pipe');
    save.data.selected.weapon = 'machete';
    save.save();
    const reloaded = new SaveManager();
    assert.equal(reloaded.data.selected.weapon, 'machete');
    assert.equal(reloaded.skillLevel('banking'), 2);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('new turrets, traps and security systems are in the build list', () => {
  for (const id of ['frostTurret', 'railTurret', 'spikeTrap', 'flameTrap', 'motionSensor', 'strobeLight']) {
    const def = STRUCTURES[id];
    assert.ok(def, id);
    assert.ok(def.cost.cash > 0);
    assert.ok(def.desc.length > 0);
    assert.ok(BUILD_ORDER.includes(id), id);
    assert.equal(def.cost.scrap || 0, 0);
    assert.equal(def.upgrade.scrap || 0, 0);
  }
  assert.ok(STRUCTURES.frostTurret.slow > 0 && STRUCTURES.frostTurret.rangePerLevel > 0);
  assert.ok(STRUCTURES.railTurret.damage > STRUCTURES.turret.damage);
  assert.ok(STRUCTURES.spikeTrap.damage > 0 && STRUCTURES.spikeTrap.powerPerTrigger === 0);
  assert.ok(STRUCTURES.flameTrap.burn > 0);
  assert.ok(STRUCTURES.motionSensor.range > STRUCTURES.camera.range);
  assert.ok(STRUCTURES.strobeLight.slow > 0);
  assert.equal(MELEE_WEAPONS.length, 50);
  assert.deepEqual(MELEE_WEAPONS.slice(0, 5).map((w) => w.id), ['pipe', 'machete', 'fireAxe', 'sledge', 'runeBlade']);
  assert.ok(MELEE_WEAPONS[2].damage > MELEE_WEAPONS[0].damage);
});

test('AI room glow is grey unclaimed, blue claimed and red when the owner is dead', () => {
  const world = { roomGlowState: World.prototype.roomGlowState };
  const room = { owner: null, ai: null };
  assert.equal(world.roomGlowState(room), 'unclaimed');
  room.owner = 'bot'; room.ai = { alive: true };
  assert.equal(world.roomGlowState(room), 'claimed');
  room.ai.alive = false;
  assert.equal(world.roomGlowState(room), 'dead');
  room.owner = 'player'; room.ai = null;
  assert.equal(world.roomGlowState(room), 'claimed');
});

test('players can change the song forward and backward through the playlist', () => {
  const lastKey = SOUNDTRACK[SOUNDTRACK.length - 1].key;
  assert.equal(SOUNDTRACK.length, 29);
  assert.equal(new Set(SOUNDTRACK.map((t) => t.key)).size, 29);
  assert.equal(new Set(SOUNDTRACK.map((t) => t.title)).size, 29);
  for (const title of ['Borrowed Frame', 'Smiling Through the Cracks', 'Tears in Parentheses', 'Learning the Way', 'Stone Cold Sober', 'Trouble Looks Divine']) {
    assert.ok(SOUNDTRACK.some((t) => t.title === title), `missing soundtrack title ${title}`);
  }
  assert.equal(SOUNDTRACK.filter((t) => t.title === 'Put the Page Between').length, 1);
  for (const track of SOUNDTRACK) {
    assert.ok(existsSync(new URL(`../public/audio/${track.key}.mp3`, import.meta.url)), `missing audio file for ${track.key}`);
  }
  for (const title of ["I Ain't Tripping", "I'd Kill For Her", "Kingdom of Pain", "Peace", 'Damage Was Done']) {
    assert.ok(SOUNDTRACK.some((t) => t.title === title), `missing soundtrack title ${title}`);
  }
  const audio = new Audio({});
  const picked = [];
  audio.onTrackChange = (key) => { audio.currentTrack = key; picked.push(key); };
  audio._startTrack = audio.onTrackChange;
  audio.currentTrack = 'menu';
  assert.equal(audio.currentTrackTitle, 'Under These Streetlights');
  assert.equal(audio.changeTrack(1), 'prep');
  assert.equal(audio.currentTrackTitle, 'Closed My Eyes');
  audio.currentTrack = lastKey;
  assert.equal(audio.changeTrack(1), 'menu');
  assert.equal(audio.changeTrack(-1), lastKey);
  assert.deepEqual(picked, ['prep', 'menu', lastKey]);
  // With no current song, NEXT starts at the first track and PREV at the last.
  audio.currentTrack = null;
  assert.equal(audio.changeTrack(1), 'menu');
  audio.currentTrack = null;
  assert.equal(audio.changeTrack(-1), lastKey);
});

test('standard leaderboard group lists only the ten original survivors', () => {
  assert.equal(STANDARD_SURVIVOR_IDS.length, 10);
  assert.equal(new Set(STANDARD_SURVIVOR_IDS).size, 10);
  for (const id of STANDARD_SURVIVOR_IDS) assert.ok(SURVIVORS.some((s) => s.id === id), id);
  for (const id of ['shawn', 'tiff', 'jess', 'wayne']) assert.ok(!STANDARD_SURVIVOR_IDS.includes(id), id);
});

test('weekly Haunt is stable within an ISO week and rotates each week', () => {
  const thisWeek = Game.prototype.weeklyInfo.call({}, new Date('2026-12-17T12:00:00Z'));
  const sameWeek = Game.prototype.weeklyInfo.call({}, new Date('2026-12-20T23:59:00Z'));
  const nextWeek = Game.prototype.weeklyInfo.call({}, new Date('2026-12-24T12:00:00Z'));
  assert.equal(thisWeek.week, '2026-W51');
  assert.deepEqual(thisWeek, sameWeek);
  assert.equal(thisWeek.scenarioId, 'blackout');
  assert.equal(nextWeek.week, '2026-W52');
  assert.equal(nextWeek.scenarioId, 'fog');
  assert.notEqual(nextWeek.scenarioId, thisWeek.scenarioId);
  const solo = SCENARIOS.filter((sc) => sc.mode === 'solo');
  assert.equal(solo.length, 7);
  for (const w of [thisWeek, nextWeek]) {
    const def = SCENARIOS.find((sc) => sc.id === w.scenarioId);
    assert.ok(def);
    assert.equal(def.mode, 'solo');
    assert.equal(w.name, def.name);
    assert.equal(w.mapId, def.mapId);
    assert.equal(w.survivorId, def.survivorId);
    assert.equal(w.nights, def.nights);
  }
  const fake = { weeklyInfo: Game.prototype.weeklyInfo, startMatch(opts) { this.opts = opts; } };
  Game.prototype.startWeekly.call(fake);
  assert.equal(fake.opts.mode, 'solo');
  assert.equal(fake.opts.weekly, true);
  assert.ok(SCENARIOS.some((sc) => sc.id === fake.opts.scenarioId && sc.mode === 'solo'));
});

test('save defaults keep usage reports off and store weekly best', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    const save = new SaveManager();
    assert.equal(save.settings.usageStats, false);
    assert.deepEqual(save.data.weekly, { week: '', best: 0, scenarioId: '' });
    save.importJSON(JSON.stringify({
      settings: { usageStats: true },
      weekly: { week: '2026-W51', best: 4, scenarioId: 'horde' }
    }));
    assert.equal(save.settings.usageStats, true);
    assert.deepEqual(save.data.weekly, { week: '2026-W51', best: 4, scenarioId: 'horde' });
  } finally {
    delete globalThis.localStorage;
  }
});

test('telemetry sends nothing until opted in, then batches only clean events', async () => {
  const sent = [];
  const game = {
    save: { settings: { usageStats: false } },
    online: { sendStats: async (events, meta) => { sent.push({ events, meta }); return { ok: true }; } }
  };
  const telemetry = new Telemetry(game);
  telemetry.track('run_start', { mode: 'solo' });
  await telemetry.flush();
  assert.equal(telemetry.queue.length, 0);
  assert.equal(sent.length, 0);

  game.save.settings.usageStats = true;
  telemetry.track('not_an_event', { mode: 'solo' });
  telemetry.track('run_start', { mode: 'solo', nested: { bad: true }, list: [1, 2] });
  telemetry.track('run_end', { mode: 'endless', nights: 7, win: false });
  assert.equal(telemetry.queue.length, 2);
  assert.deepEqual(telemetry.queue[0], { name: 'run_start', detail: { mode: 'solo' } });
  await telemetry.flush();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].events.length, 2);
  assert.equal(sent[0].events[1].name, 'run_end');
  assert.equal(sent[0].events[1].detail.nights, 7);
  assert.equal(sent[0].meta.appVersion, 'dev');
  assert.ok(['web', 'android'].includes(sent[0].meta.platform));
  assert.equal(telemetry.queue.length, 0);

  game.save.settings.usageStats = false;
  telemetry.track('open', {});
  assert.equal(telemetry.queue.length, 0);
  if (telemetry._timer) clearTimeout(telemetry._timer);
});

test('co-op guest saves own rewards and posts own Endless board row', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  const save = new SaveManager();
  const submitted = [];
  let shown = null;
  let finished = 0;
  const fake = {
    state: 'playing',
    save,
    runToken: 'tok-guest-1',
    audio: { play() {}, setTension() {} },
    guestView: { finish() { finished++; }, _guestDef: { id: 'ellis' } },
    online: {
      you: { id: 'pguest' }, room: { status: 'ended' },
      submitRun(run) { submitted.push(run); return Promise.resolve({ ok: true }); }
    },
    ui: { showResults(data) { shown = data; } }
  };
  Game.prototype.endCoopGuest.call(fake, {
    v: 3, mapId: 'blackwood', night: 3, maxNights: 5, kills: 2, win: true, ended: true,
    endless: true, daily: null, elapsed: 60, cash: 420, door: { hp: 120 }, xp: 420, echoes: 100,
    host: { name: 'Host' }, guests: [{ id: 'pguest', name: 'Guest', survivorId: 'ellis' }]
  });
  assert.equal(fake.state, 'ending');
  assert.equal(finished, 1);
  assert.equal(save.data.stats.matches, 1);
  assert.equal(save.data.stats.wins, 1);
  assert.equal(save.data.stats.nights, 2);
  assert.ok(save.data.profile.xp >= 420);
  assert.ok(save.data.currency.echoes >= 100);
  assert.ok(save.data.achievements.first_night);
  assert.ok(save.data.achievements.killer);
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].board, 'endless');
  assert.equal(submitted[0].nights, 2);
  assert.equal(submitted[0].score, 2);
  assert.equal(submitted[0].survivorId, 'ellis');
  assert.equal(submitted[0].runToken, 'tok-guest-1');
  assert.equal(fake.runToken, null);
  assert.equal(shown.title, 'DAWN BREAKS');
  assert.ok(shown.rewards.some((r) => r.includes('Co-op rewards saved on your device')));
  delete globalThis.localStorage;
});

test('account score uses lifetime regular-mode cash and research across prestiges and current prestige level', async () => {
  const fakeSave = {
    data: { stats: { cashEarned: 450, researchEarned: 120 }, badgeStats: { cashEarned: 9000, researchEarned: 2100 }, prestige: { level: 3 } },
    stats: { cashEarned: 450, researchEarned: 120 },
    prestigeLevel: 3,
    badgeStats() {
      return {
        cashEarned: this.data.badgeStats.cashEarned + this.data.stats.cashEarned,
        researchEarned: this.data.badgeStats.researchEarned + this.data.stats.researchEarned
      };
    }
  };
  const sent = [];
  const game = {
    save: fakeSave,
    accountProgress() { return Game.prototype.accountProgress.call(this); },
    online: {
      account: { token: 't'.repeat(64) },
      syncAccount(progress) { sent.push(progress); return Promise.resolve(progress); }
    }
  };
  assert.deepEqual(Game.prototype.accountProgress.call(game), { cash: 9450, research: 2220, prestige: 3 });
  assert.deepEqual(await Game.prototype.syncAccountProgress.call(game), { cash: 9450, research: 2220, prestige: 3 });
  assert.deepEqual(sent, [{ cash: 9450, research: 2220, prestige: 3 }]);

  // Logged out and offline are soft no-ops.
  game.online.account = null;
  assert.equal(await Game.prototype.syncAccountProgress.call(game), null);
  game.online.account = { token: 't'.repeat(64) };
  game.online.syncAccount = async () => { throw new Error('offline'); };
  assert.equal(await Game.prototype.syncAccountProgress.call(game), null);
});

test('online room guests start their own separate game in their own room', () => {
  const notes = [];
  const fake = {
    state: 'menu',
    save: { data: { selected: { survivor: 'wayne' } }, settings: { difficulty: 'hard' } },
    online: { isHost: false, room: { code: 'ABC234', mode: 'endless', mapId: 'chapel' } },
    ui: { toast(text) { notes.push(text); } },
    startMatch(opts) { this.opts = opts; this.state = 'playing'; }
  };
  const game = { ...fake, startMatch: fake.startMatch };
  assert.equal(Game.prototype.startOnlineGuestGame.call(game, { startedAt: 111 }), true);
  assert.equal(game.opts.mode, 'endless');
  assert.equal(game.opts.mapId, 'chapel');
  assert.equal(game.opts.survivorId, 'wayne');
  assert.equal(game.opts.onlineOwn, true);
  assert.equal(game.opts.coop, undefined);
  assert.match(notes.at(-1), /own game and your own room/i);
  // Returning to the menu does not restart the same host session automatically.
  game.state = 'menu';
  assert.equal(Game.prototype.startOnlineGuestGame.call(game, { startedAt: 111 }), false);
  // A newer host start starts a fresh own game.
  assert.equal(Game.prototype.startOnlineGuestGame.call(game, { startedAt: 222 }), true);
  // A host closing the online room does not stop an own game in progress.
  game.state = 'playing';
  let quit = 0;
  game.quitMatch = () => { quit++; };
  game.online.notice = 'The host closed the room.';
  Game.prototype.handleOnlineState.call(game, null, 'closed');
  assert.equal(quit, 0);
  assert.equal(game.state, 'playing');
  assert.match(notes.at(-1), /own game continues offline/i);
  // The host ending the session keeps the guest's own run going too.
  Game.prototype.handleOnlineState.call(game, { ended: true }, 'ended');
  assert.equal(game.state, 'playing');
  assert.equal(quit, 0);
});

test('touch control layout is cleaned, clamped to the screen and saved', () => {
  assert.equal(sanitizeControlLayout(null), null);
  assert.equal(sanitizeControlLayout({ nope: { x: 0.5, y: 0.5 } }), null);
  const clean = sanitizeControlLayout({
    joystick: { x: 0.5, y: -2 },
    attack: { x: '0.25', y: 0.75 },
    build: { x: 'bad', y: 0.2 },
    bogus: { x: 0.1, y: 0.1 }
  });
  assert.deepEqual(clean, { joystick: { x: 0.5, y: 0 }, attack: { x: 0.25, y: 0.75 } });
  assert.deepEqual(Object.keys(CONTROL_IDS).sort(), ['attack', 'joystick']);

  // A control centre never leaves its whole button on screen.
  assert.deepEqual(clampControlCenter(0, 0, 100, 60, 400, 800), { x: 50, y: 30 });
  assert.deepEqual(clampControlCenter(500, 900, 100, 60, 400, 800), { x: 350, y: 770 });

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    const save = new SaveManager();
    assert.equal(save.settings.musicMuted, false);
    assert.equal(save.settings.controlLayout, null);
    save.importJSON(JSON.stringify({
      settings: {
        musicMuted: true,
        controlLayout: { joystick: { x: 2, y: 0.4 }, attack: { x: 0.3, y: 0.2 }, junk: { x: 0.1, y: 0.1 } }
      }
    }));
    assert.equal(save.settings.musicMuted, true);
    assert.deepEqual(save.settings.controlLayout, { joystick: { x: 1, y: 0.4 }, attack: { x: 0.3, y: 0.2 } });
  } finally {
    delete globalThis.localStorage;
  }
});

test('music mute silences the music bus and stream but leaves effects on', () => {
  const a = new Audio({ music: 0.5, musicMuted: false });
  const musicBus = { gain: { value: 0.25 } };
  const sfxBus = { gain: { value: 0.8 } };
  a.musicBus = musicBus;
  a.sfxBus = sfxBus;
  a.musicEl = { muted: false, volume: 0.2 };
  a.currentTrack = 'night';
  a.trackVolume = 1;
  a.setMusicMuted(true);
  assert.equal(a.musicMuted, true);
  assert.equal(musicBus.gain.value, 0);
  assert.equal(a.musicEl.muted, true);
  assert.equal(sfxBus.gain.value, 0.8);
  // Changing the volume while muted keeps silence.
  a.setMusicVolume(0.8);
  assert.equal(musicBus.gain.value, 0);
  assert.equal(a.musicEl.muted, true);
  a.setMusicMuted(false);
  assert.equal(musicBus.gain.value, 0.4);
  assert.equal(a.musicEl.muted, false);
});

test('AI brain plans basic items in order, upgrades key structures and fighters hold the room', () => {
  const mk = (structures, traits = PERSONALITIES.Builder, cash = 1000) => Object.assign(
    Object.create(SurvivorAI.prototype),
    { room: { structures, center: { x: 0, z: 0 }, slots: [] }, traits, cash, scrap: 100, game: { structures: [], world: { rooms: [] } } }
  );
  const bed = { kind: 'bed', built: true, dead: false };
  const turretS = { kind: 'turret', built: true, dead: false };
  // Basic items only: bed first, then a gun turret, generator, gold node, research table, more turret types and defence.
  const early = SurvivorAI.prototype._buildPlanList.call(mk([bed]));
  assert.deepEqual(early.slice(0, 5).map((p) => p.id), ['turret', 'generator', 'goldOre', 'researchStation', 'frostTurret']);
  assert.ok(early.every((p) => isBasicBotBuild(p.id)), 'only basic build items');
  const planned = early.map((p) => p.id);
  for (const k of ['frostTurret', 'railTurret', 'missile', 'heavyTurret', 'longshotTurret']) {
    assert.ok(planned.includes(k), `plans ${k}`);
  }
  assert.ok(!early.some((p) => ['godTurret', 'waynesRevenge', 'plasmaCannon', 'wayneTurret'].includes(p.id)));
  assert.equal(SurvivorAI.prototype._buildPlanList.call(mk([bed, turretS, turretS, { kind: 'generator', dead: false }]))[0].id, 'goldOre');
  assert.equal(SurvivorAI.prototype._buildPlanList.call(mk([bed, turretS, turretS, { kind: 'generator', dead: false }, { kind: 'goldOre', dead: false }]))[0].id, 'researchStation');
  const allTurrets = ['turret', 'frostTurret', 'railTurret', 'missile', 'heavyTurret', 'longshotTurret'].map((kind) => ({ kind, dead: false }));
  assert.equal(SurvivorAI.prototype._buildPlanList.call(mk([bed, ...allTurrets, { kind: 'generator', dead: false }, { kind: 'goldOre', dead: false }, { kind: 'researchStation', dead: false }]))[0].id, 'turret', 'a second gun turret comes after every turret type');

  // Saves for the first plan: the generator costs 300, so 100 is not enough.
  const oneTurret = [bed, { kind: 'turret', built: true, dead: false }];
  const plan = SurvivorAI.prototype._nextBuild.call(mk(oneTurret, PERSONALITIES.Builder, 300));
  assert.equal(plan.id, 'generator');
  assert.equal(SurvivorAI.prototype._nextBuild.call(mk(oneTurret, PERSONALITIES.Builder, 100)), null);
  // Another room's ore node does not block this room's gold node; a room that already has ore skips it.
  const oreMk = mk([bed, turretS, turretS, { kind: 'generator', dead: false }], PERSONALITIES.Builder, 300);
  oreMk.game.structures.push({ kind: 'copperOre', dead: false });
  assert.equal(SurvivorAI.prototype._nextBuild.call(oreMk).id, 'goldOre');
  const roomOreMk = mk([bed, turretS, turretS, { kind: 'generator', dead: false }, { kind: 'copperOre', dead: false }], PERSONALITIES.Builder, 300);
  assert.equal(SurvivorAI.prototype._nextBuild.call(roomOreMk).id, 'researchStation');

  // Rich survivors upgrade key structures they can pay for, then the rest.
  const upgradeCost = { cash: 220 };
  const turret = {
    kind: 'turret', built: true, dead: false, def: { upgrade: upgradeCost }, upgradeCost,
    upgrade() { return true; }
  };
  const up = SurvivorAI.prototype._nextUpgrade.call(mk([bed, turret], PERSONALITIES.Builder, 500));
  assert.equal(up.structure, turret);
  assert.equal(SurvivorAI.prototype._nextUpgrade.call(mk([bed, turret], PERSONALITIES.Builder, 200)), null);
  const goldCost = { cash: 1600 };
  const goldOre = { kind: 'goldOre', built: true, dead: false, def: { upgrade: goldCost }, upgradeCost: goldCost, upgrade() { return true; } };
  assert.equal(SurvivorAI.prototype._nextUpgrade.call(mk([bed, goldOre], PERSONALITIES.Builder, 2000)).structure, goldOre);
  // A turret upgrade comes before a cheaper bed upgrade.
  const cheapBed = { kind: 'bed', built: true, dead: false, def: { upgrade: { cash: 100 } }, upgradeCost: { cash: 100 }, upgrade() { return true; } };
  assert.equal(SurvivorAI.prototype._nextUpgrade.call(mk([cheapBed, turret], PERSONALITIES.Builder, 500)).structure, turret);
  // Bot door upgrades cost cash only and stop before gold and power levels.
  assert.equal(typeof Game.prototype.upgradeDoorForBot, 'function');

  // A Fighter holds the door; a Coward runs.
  const near = { monster: { x: 4, z: 0 }, dist: 4 };
  const fighter = { traits: PERSONALITIES.Fighter, hp: 100, maxHp: 100, room: { center: { x: 0, z: 0 } } };
  assert.equal(SurvivorAI.prototype._shouldFight.call(fighter, near), true);
  assert.equal(SurvivorAI.prototype._shouldFight.call({ ...fighter, hp: 20 }, near), false);
  assert.equal(SurvivorAI.prototype._shouldFight.call({ ...fighter, traits: PERSONALITIES.Coward }, near), false);
  // A survivor with no room fights monsters from the hall.
  const homeless = { traits: PERSONALITIES.Coward, hp: 100, maxHp: 100, room: null, game: { mode: 'solo' } };
  assert.equal(SurvivorAI.prototype._shouldFight.call(homeless, near), true);
  assert.equal(SurvivorAI.prototype._shouldFight.call({ ...homeless, game: { mode: 'monster' } }, near), false, 'hunter mode keeps the old flee rule');
});

test('there are 107 achievements with unique ids and stronger buffs for harder tiers', () => {
  assert.equal(ACHIEVEMENTS.length, 107);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, 107);
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.name && a.desc && a.buffText, a.id);
    assert.ok(a.tier >= 1 && a.tier <= 4, a.id);
    assert.ok(Object.keys(a.buff).length > 0, a.id);
  }
  const easy = ACHIEVEMENTS.find((a) => a.id === 'killer');
  const hard = ACHIEVEMENTS.find((a) => a.id === 'kills_1000');
  assert.equal(easy.tier, 1);
  assert.equal(hard.tier, 4);
  assert.ok(hard.buff.melee > easy.buff.melee * 4);
  assert.ok(hard.buffText.includes('melee damage'));
  assert.ok(ACHIEVEMENTS.some((a) => a.id === 'survivor' || false) === false);
  assert.ok(ACHIEVEMENTS.find((a) => a.id === 'full_match'));
  assert.equal(ACHIEVEMENTS.filter((a) => a.special).length, 9);

  const mem = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    assert.equal(save.achievementBuff('melee'), 0);
    assert.deepEqual(save.checkAchievements(), []);
    save.addStat('kills', 10);
    const unlocked = save.checkAchievements();
    assert.deepEqual(unlocked.map((a) => a.id).sort(), ['killer', 'kills_10']);
    assert.ok(save.achievementBuff('melee') > 0.01);
    assert.ok(!save.checkAchievements().length);
    save.achievement('hard_win');
    assert.equal(save.achievementBuff('hp'), 16);
    const buffs = save.achievementBuffs();
    assert.ok(buffs.some((b) => b.key === 'melee'));
    assert.ok(!save.data.achievements.kills_1000);
    save.addStat('kills', 990);
    assert.ok(save.checkAchievements().some((a) => a.id === 'kills_1000'));
    assert.ok(save.achievementBuff('melee') >= 0.1);
    // Skill purchases count toward skill achievements.
    save.addResearch(SKILL_COST);
    assert.equal(save.upgradeSkill('vitality'), true);
    assert.ok(save.stats.skillsBought >= 1);
    assert.ok(save.stats.researchEarned >= SKILL_COST);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('achievement buffs apply to player stats, gains, power use and bank', () => {
  const mem = new Map();
  const prev = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.achievement('hard_win'); // +16 hp, +4% melee
    save.achievement('time_3h'); // +4.5% move speed
    save.achievement('time_5m'); // +3 stamina
    save.achievement('cash_1k'); // +1% cash
    save.achievement('cash_5k'); // +1% cash
    save.achievement('repairs_50'); // +2.5% less power use
    const game = {
      scene: { add() {} }, save, coopGuest: false,
      audio: { play() {} }, effects: { spawnBurst() {} }, ui: { flashDamage() {} },
      shake() {}, onPlayerDied() {}
    };
    const p = new Player(game, SURVIVORS[0], { x: 0, z: 0 });
    assert.equal(p.maxHp, 116);
    assert.equal(p.hp, 116);
    assert.equal(p.maxStamina, 103);
    assert.ok(Math.abs(p.moveSpeed - 3.4 * 1.045) < 1e-9);

    const g = {
      save, resources: { cash: 10, scrap: 10, power: 100, gold: 0, research: 10 },
      hasPlayerSurvivor: () => false,
      skillLevel: (id) => save.skillLevel(id),
      achievementBuff: (key) => save.achievementBuff(key),
      resourceGainMult: Game.prototype.resourceGainMult,
      addResource: Game.prototype.addResource,
      usePower: Game.prototype.usePower
    };
    assert.ok(Math.abs(g.resourceGainMult('cash') - 1.02) < 1e-9);
    assert.equal(g.usePower(100), true);
    assert.ok(Math.abs(g.resources.power - 2.5) < 1e-9);
    g.addResource('cash', 100);
    assert.equal(g.resources.cash, 112);
    assert.ok(Math.abs(save.stats.cashEarned - 102) < 1e-9);

    save.setLastRun({ cash: 10000, scrap: 1000, power: 1000, gold: 1000 });
    save.achievement('endless_5'); // +0.5% bank carry
    const carry = save.carryCurrency();
    assert.ok(Math.abs(carry.pct - 0.005) < 1e-9);
    assert.equal(carry.cash, 50);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('badges cover kills, survivor and ten more with Bronze to Platinum tiers', () => {
  assert.equal(BADGES.length, 12);
  assert.deepEqual(BADGE_TIERS, ['Unranked', 'Bronze', 'Silver', 'Gold', 'Platinum']);
  assert.ok(BADGES.some((b) => b.id === 'kills'));
  assert.ok(BADGES.some((b) => b.id === 'survivor'));
  assert.equal(new Set(BADGES.map((b) => b.id)).size, 12);
  for (const b of BADGES) assert.equal(b.thresholds.length, 4, b.id);
  assert.equal(badgeTier(0, [10, 20, 30, 40]), 0);
  assert.equal(badgeTier(10, [10, 20, 30, 40]), 1);
  assert.equal(badgeTier(20, [10, 20, 30, 40]), 2);
  assert.equal(badgeTier(30, [10, 20, 30, 40]), 3);
  assert.equal(badgeTier(99, [10, 20, 30, 40]), 4);
  const list = badgeList({ kills: 60, survivorWins: 1, built: 0 });
  assert.equal(list.find((b) => b.id === 'kills').tierName, 'Silver');
  assert.equal(list.find((b) => b.id === 'survivor').tierName, 'Bronze');
  assert.equal(list.find((b) => b.id === 'builder').tierName, 'Unranked');
  assert.equal(list.find((b) => b.id === 'kills').next, 200);
});

test('home page has skill tree, equipment and shop tabs that open the skill screen', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="home-skill"'));
  assert.ok(html.includes('data-open-skill="upgrades"'));
  assert.ok(html.includes('data-open-skill="shop"'));
  assert.ok(html.includes('data-skill-tab="upgrades"'));
  assert.ok(html.includes('data-skill-tab="equipment"'));
  assert.ok(html.includes('data-skill-tab="shop"'));
  assert.ok(html.includes('id="skill-screen"'));
  assert.ok(html.includes('id="skill-tree"'));
  assert.ok(html.includes('id="skill-equipment"'));
  assert.ok(html.includes('id="skill-weapons"'));
  assert.ok(html.includes('id="skill-shop"'));
  assert.ok(html.includes('id="home-badges"'));
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.skill-node'));
  assert.ok(css.includes('.skill-chain'));
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  assert.ok(ui.includes('renderShop'));
  assert.ok(ui.includes('openSkillTree'));
});

test('orientation setting saves portrait or landscape and sanitizes bad values', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    const save = new SaveManager();
    assert.equal(save.settings.orientation, 'landscape');
    save.setSetting('orientation', 'portrait');
    assert.equal(save.settings.orientation, 'portrait');
    assert.equal(new SaveManager().settings.orientation, 'landscape');
    save.importJSON(JSON.stringify({ settings: { orientation: 'portrait' } }));
    assert.equal(save.settings.orientation, 'portrait');
    save.importJSON(JSON.stringify({ settings: { orientation: 'sideways' } }));
    assert.equal(save.settings.orientation, 'landscape');
  } finally {
    delete globalThis.localStorage;
  }
});

test('profile tab shows account and base stats, with login or create account when logged out', () => {
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  const accountStart = ui.indexOf('_profileAccountHtml() {');
  const accountEnd = ui.indexOf('_bindProfileAccount() {', accountStart);
  assert.ok(accountStart > 0 && accountEnd > accountStart);
  const accountHtml = ui.slice(accountStart, accountEnd);
  assert.ok(accountHtml.includes('<h4>ACCOUNT</h4>'));
  assert.ok(accountHtml.includes('Signed in as'));
  assert.ok(accountHtml.includes('Money made'));
  assert.ok(accountHtml.includes('Research points'));
  assert.ok(accountHtml.includes('id="btn-profile-sync"'));
  assert.ok(accountHtml.includes('id="btn-profile-logout"'));
  assert.ok(accountHtml.includes('id="profile-account-username"'));
  assert.ok(accountHtml.includes('id="profile-account-password"'));
  assert.ok(accountHtml.includes('id="btn-profile-login"'));
  assert.ok(accountHtml.includes('id="btn-profile-register"'));
  const openStart = ui.indexOf('openProfile() {');
  const openEnd = ui.indexOf('\n  openAchievements() {', openStart);
  assert.ok(openStart > 0 && openEnd > openStart);
  const openBody = ui.slice(openStart, openEnd);
  assert.ok(openBody.includes('this._profileAccountHtml()'));
  assert.ok(openBody.includes('<h4>BASE STATS</h4>'));
  assert.ok(openBody.includes('this._bindProfileAccount();'));
});

test('the current version is shown at the bottom and matches Android and web builds', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const ver = pkg.version;
  assert.match(ver, /^\d+\.\d+\.\d+$/);
  const gradle = readFileSync(new URL('../android/app/build.gradle', import.meta.url), 'utf8');
  assert.match(gradle, /versionCode\s+\d+/);
  assert.ok(Number((gradle.match(/versionCode\s+(\d+)/) || [])[1]) >= 78);
  assert.ok(gradle.includes(`versionName "${ver}"`));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="hud-version"'));
  assert.ok(html.includes('id="hud-vol"'));
  assert.ok(html.includes('id="menu-version"'));
  assert.ok(html.includes(`v${ver}`));
  assert.ok(html.includes(`HAUNTE HALL v${ver}`));
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  assert.ok(ui.includes('refreshVersionFooter'));
  assert.ok(ui.includes('button[data-orientation]'));
  assert.ok(ui.includes('data-orientation="portrait"'));
  assert.ok(ui.includes('data-orientation="landscape"'));
  const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.ok(manifest.includes('android:screenOrientation="unspecified"'));
  const plugin = readFileSync(new URL('../android/app/src/main/java/com/hauntehall/nightfall/AppOrientationPlugin.java', import.meta.url), 'utf8');
  assert.ok(plugin.includes('SCREEN_ORIENTATION_SENSOR_PORTRAIT') && plugin.includes('SCREEN_ORIENTATION_SENSOR_LANDSCAPE'));
});

test('main menu is grouped into sections, adapts to phone screens and scrolls from the top', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(css.includes('-webkit-text-size-adjust: 100%'));
  assert.ok(css.includes('justify-content: center; align-items: flex-start; overflow-y: auto;'));
  assert.ok(css.includes('@media (max-width: 860px)'));
  assert.ok(css.includes('@media (orientation: portrait) and (max-width: 600px)'));
  assert.ok(css.includes('@media (max-height: 620px)'));
  assert.ok(css.includes('.panel') && css.includes('margin: auto; flex: 0 0 auto;'));
  for (const id of ['btn-story', 'btn-expedition', 'btn-bossrush', 'btn-corruption', 'btn-online', 'home-skill', 'btn-daily', 'btn-haunt', 'btn-lore', 'btn-exp-achievements', 'btn-profile', 'btn-settings', 'btn-help']) {
    assert.ok(html.includes(`id="${id}"`), `menu keeps #${id}`);
  }
  for (const section of ['PLAY', 'PROGRESS', 'ENDGAME &amp; COLLECTION']) {
    assert.ok(html.includes(`>${section}</h2>`), `menu has the ${section} section`);
  }
  assert.ok(!html.includes('id="btn-skills"'), 'duplicate Skill Tree button is removed');
});

test('touch controls can only be dragged inside the settings editor', () => {
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  assert.ok(ui.includes("if (!this.game.editingControls || !this._layoutDraft || e.target?.closest?.('#layout-bar')) return;"));
  assert.ok(ui.includes("if (!this.game.editingControls || !this._layoutDraft || !drag || e.pointerId !== drag.id) return;"));
  assert.ok(ui.includes('this._cancelLayoutDrag?.();'));
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('body.layout-editing #hud'));
});

test('every Research Station upgrade doubles its research output', () => {
  const fake = { def: STRUCTURES.researchStation, level: 1 };
  const base = Structure.prototype.researchAt.call(fake, 1);
  assert.ok(base > 0);
  assert.equal(Structure.prototype.researchAt.call(fake, 2), base * 2);
  assert.equal(Structure.prototype.researchAt.call(fake, 3), base * 4);
  assert.equal(Structure.prototype.researchAt.call(fake, 4), base * 8);
  assert.match(STRUCTURES.researchStation.desc, /doubles/i);
});

test('powered structures spend player power once and enemy-Wayne rooms do not freeze', () => {
  let spent = 0;
  const game = { usePower(cost) { spent += cost; return true; } };
  const normal = { room: { owner: 'player', wayneOwned: false }, game };
  assert.equal(Structure.prototype._power.call(normal, 1.5), true);
  assert.equal(spent, 1.5, 'normal rooms drain power through game.usePower');
  const allyRoom = { room: { owner: 'player', wayneOwned: true }, game };
  assert.equal(Structure.prototype._power.call(allyRoom, 1), true);
  assert.equal(spent, 2.5, 'player-owned Wayne rooms still use player power');
  const enemyWayne = { room: { owner: 'ai', wayneOwned: true }, game };
  assert.equal(Structure.prototype._power.call(enemyWayne, 2), true);
  assert.equal(spent, 2.5, 'enemy Wayne rooms fire without draining player power');
});

test('quitting or dying banks the kept share of run research points once', () => {
  let added = 0, saves = 0;
  const save = { addResearch(n) { added += n; return n; }, save() { saves++; } };
  const base = {
    mode: 'solo', state: 'playing', coopGuest: false, online: null, coop: true, paused: false,
    resources: { research: 128.8 }, _researchBanked: false, save,
    bankRunResearch: Game.prototype.bankRunResearch,
    keepAcademyBase() { return 0; },
    cleanup() {}, ui: { toast() {}, showMenu() {} },
    audio: { stopAmbient() {}, playMusic() {} }
  };
  const quit = { ...base, quitMatch: Game.prototype.quitMatch };
  quit.quitMatch(true);
  assert.equal(added, 12, 'keeps 10% of 128 run research');
  assert.equal(quit.resources.research, 0);
  assert.equal(saves, 1);
  // Calling again in the same match does not bank the points twice.
  quit.state = 'ending';
  quit.quitMatch(true);
  assert.equal(added, 12);

  added = 0;
  const dead = {
    ...base, _researchBanked: false, resources: { research: 79.9 }, player: { alive: true },
    state: 'playing',
    world: { rooms: [{ owner: 'player' }, { owner: 'bot' }] },
    audio: { play() {}, setTension() {} }, ui: { toast() {} },
    endMatch() {},
    onPlayerDied: Game.prototype.onPlayerDied
  };
  const origTimeout = globalThis.setTimeout;
  globalThis.setTimeout = () => 0;
  try { dead.onPlayerDied(dead.player); } finally { globalThis.setTimeout = origTimeout; }
  assert.equal(added, 7, 'keeps 10% of 79 run research');
  assert.equal(dead.resources.research, 0);
  assert.equal(dead.world.rooms[0].ownerDead, true);
  assert.equal(dead.world.rooms[1].ownerDead, undefined);

  // Prestige 6 and above keeps all unspent run research.
  added = 0;
  const full = {
    ...base, _researchBanked: false, resources: { research: 128.8 },
    save: { ...save, data: { prestige: { level: 6 } } }
  };
  assert.equal(full.bankRunResearch(), 128, 'keeps 100% of 128 run research at Prestige 6');
  assert.equal(full.resources.research, 0);
});

test('Gladiator pending research survives a full reload and banks at run end', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.data.currency.research = 10;
    save.data.gladiator.pendingResearch = 37;
    save.save();
    const again = new SaveManager();
    assert.equal(again.research, 13, 'pending research banks 10% on load');
    assert.equal(again.data.gladiator.pendingResearch, 0);

    let saves = 0;
    const fake = {
      gladiator: { variant: 'standard' }, playerRoom: null, night: 1,
      resources: { ore: 0, research: 42 }, matchStats: { nights: 0 },
      save: { data: { gladiator: {} }, markDirty() {}, save() { saves++; } },
      _saveGladiatorProgress: Game.prototype._saveGladiatorProgress
    };
    fake._saveGladiatorProgress();
    assert.equal(fake.save.data.gladiator.pendingResearch, 42, 'mid-run save stores pending research');
    assert.ok(saves >= 1, 'mid-run save flushes to storage');

    let banked = 0;
    const g = {
      mode: 'solo', gladiator: { variant: 'standard' }, coopGuest: false,
      resources: { research: 128.8 }, _researchBanked: false,
      save: {
        data: { gladiator: { pendingResearch: 12 }, currency: { research: 0 } },
        addResearch(n) { banked += n; this.data.currency.research += n; return n; },
        save() { saves++; }
      },
      bankRunResearch: Game.prototype.bankRunResearch
    };
    assert.equal(g.bankRunResearch(), 12, 'run end banks 10% of run research');
    assert.equal(banked, 12);
    assert.equal(g.resources.research, 0);
    assert.equal(g.save.data.gladiator.pendingResearch, 0, 'run end clears pending research');
    assert.equal(g.save.data.currency.research, 12, 'run end banks research once');
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('expansion can repeat up to 3 bays and keeps the old spots', () => {
  assert.equal(MAX_EXPANSIONS, 3);
  const base = { minX: 0, maxX: 10, minZ: 20, maxZ: 30, depthTiles: 5, cols: 5, rows: 2, door: { side: 'north', x: 4, z: 19 } };
  const before = slotGridPositions(base);
  const grown = { ...base, minZ: -10, maxZ: 30, expandLevel: 3, door: { side: 'north', x: 4, z: -11 } };
  const spots = expansionSlotPositions(grown);
  assert.equal(spots.length, before.length * 4);
  for (const p of before) {
    assert.ok(spots.some((s) => Math.abs(s.x - p.x) < 1e-9 && Math.abs(s.z - p.z) < 1e-9));
  }
  // Three outer bands sit behind the original door band.
  const outer = spots.filter((p) => p.z < 20);
  assert.equal(outer.length, before.length * 3);
  assert.ok(outer.some((p) => p.z < 10));
  const world = {
    rooms: [],
    expandRoomGeometry(room) {
      room.z0 -= room.depthTiles;
      room.minZ = room.z0 * 2;
      room.maxZ = (room.z1 + 1) * 2;
      return true;
    }
  };
  const room = { minX: 0, maxX: 10, z0: 20, z1: 24, minZ: 40, maxZ: 50, depthTiles: 5, cols: 5, rows: 2, slots: before, structures: [], door: { side: 'north', x: 4, z: 19 } };
  const game = { world, ui: { toast() {}, initMinimap() {} }, effects: { spawnBurst() {} }, audio: { play() {} }, expandRoom: Game.prototype.expandRoom };
  assert.equal(game.expandRoom(room, true), before.length);
  assert.equal(room.expandLevel, 1);
  assert.equal(game.expandRoom(room, true), before.length);
  assert.equal(game.expandRoom(room, true), before.length);
  assert.equal(room.expandLevel, 3);
  assert.equal(room.slots.length, before.length * 4);
  assert.equal(game.expandRoom(room, true), 0);
  assert.equal(room.expandLevel, 3);
});

test('an owned room turns red when its owner dies, and AI stays dead', () => {
  const world = { roomGlowState: World.prototype.roomGlowState };
  assert.equal(world.roomGlowState({ owner: 'player', ownerDead: true }), 'dead');
  const bot = { owner: 'bot', ai: { alive: true } };
  const deadBot = { name: 'Sable', alive: true, _deathHandled: false };
  const room = { owner: 'bot', ai: deadBot, structures: [] };
  const game = {
    mode: 'monster', monsterPlayer: {}, world: { rooms: [bot, room] }, aiSurvivors: [deadBot],
    matchStats: { survivorKills: 0 }, tutorial: { event() {} }, ui: { toast() {} }, caption() {},
    audio: { play() {} }, addBlood() { return 0; }, endMatch() {},
    onSurvivorDied: Game.prototype.onSurvivorDied
  };
  game.onSurvivorDied(deadBot);
  assert.equal(room.ownerDead, true);
  assert.equal(world.roomGlowState(room), 'dead');
  assert.equal(game.matchStats.survivorKills, 1);
  assert.equal(game.aiSurvivors.every((s) => !s.alive), true);
});

test('rebuilding a broken door pays to restore a base Wooden Door', () => {
  const refreshed = [];
  const world = {
    refreshDoor(room) { refreshed.push(room); room.door.maxHp = 100 * room.door.level; },
    repairDoor: World.prototype.repairDoor
  };
  const leaf = { rotation: { set() {} }, position: { y: 1 } };
  const room = { door: { level: 3, broken: true, hp: 0, maxHp: 300, open: 1, diamond: false, leaf } };
  let spent = 0;
  const game = {
    playerRoom: room, resources: { scrap: 40 }, coopGuest: false,
    spend(cost) { spent += cost.scrap; return true; },
    world, audio: { play() {} }, matchStats: { repairs: 0 },
    save: { addStat() {} }, checkRepairAchievement() {},
    ui: { toast() {} }, repairDoor: Game.prototype.repairDoor
  };
  game.repairDoor(room);
  assert.equal(spent, Math.max(4, Math.ceil(300 * 0.06)));
  assert.equal(room.door.level, 1);
  assert.equal(room.door.broken, false);
  assert.equal(room.door.hp, room.door.maxHp);
  assert.equal(room.door.maxHp, 100);
  assert.equal(refreshed.length, 1);
});

test('claiming a room that touches an owned room adds a connecting door', () => {
  const a = { x0: 1, x1: 3, z0: 2, z1: 8 };
  const b = { x0: 5, x1: 7, z0: 3, z1: 7 };
  const c = { x0: 9, x1: 11, z0: 3, z1: 7 };
  const far = { x0: 15, x1: 17, z0: 3, z1: 7 };
  assert.equal(roomsTouchWalls(a, b), true);
  assert.equal(roomsTouchWalls(a, c), false);
  assert.equal(roomsTouchWalls(a, far), false);
  assert.deepEqual(adjoiningWallTile(a, b), { tx: 4, tz: 5 });
  assert.deepEqual(adjoiningWallTile(b, a), { tx: 4, tz: 5 });
  assert.equal(adjoiningWallTile(a, far), null);

  const added = [];
  const world = {
    rooms: [a, b, c, far], refreshDoor() {},
    addAdjoiningDoor(r1, r2) { added.push([r1, r2]); return { a: r1, b: r2 }; }
  };
  const game = {
    survivorDef: { id: 'mara' }, player: { x: 2, z: 5 }, playerRoom: a, coopPlayers: [],
    world, save: {}, tutorial: { event() {} }, audio: { play() {} }, effects: { spawnBurst() {} },
    ui: { toast() {}, openBuild() {} },
    hasPlayerSurvivor() { return false; },
    claimRoom: Game.prototype.claimRoom
  };
  a.owner = 'player';
  a.door = { hp: 100, maxHp: 100, level: 1, broken: false };
  b.name = 'Room B'; b.door = { hp: 120, maxHp: 120, level: 1, broken: false }; b.slots = []; b.structures = []; b.center = { x: 12, z: 10 };
  c.name = 'Room C'; c.door = { hp: 120, maxHp: 120, level: 1, broken: false }; c.slots = []; c.structures = []; c.center = { x: 20, z: 10 };
  assert.equal(game.claimRoom(b, 'player', false), true);
  assert.equal(added.length, 1);
  assert.equal(added[0][0], a);
  assert.equal(added[0][1], b);
  assert.equal(b.owner, 'player');
  // A room that does not touch an owned wall gets no connecting door.
  far.x0 = 15; far.name = 'Far'; far.door = { hp: 120, maxHp: 120, level: 1, broken: false }; far.slots = []; far.structures = []; far.center = { x: 32, z: 10 };
  assert.equal(game.claimRoom(far, 'player', false), true);
  assert.equal(added.length, 1);
});

test('one camera and motion sensor pair unlocks claims in every owned room and dead rooms', () => {
  const a = {
    name: 'Room A', owner: 'player', cols: 5, rows: 2, depthTiles: 4, expandLevel: 0,
    minX: 2, maxX: 14, minZ: 2, maxZ: 10, x0: 1, x1: 6, z0: 1, z1: 5,
    door: { side: 'south', z: 10, x: 8, hp: 100, maxHp: 100, level: 1, broken: false }, structures: [], slots: [], center: { x: 8, z: 6 }
  };
  const b = { name: 'Room B', owner: null, x0: 8, x1: 13, z0: 1, z1: 5, slots: [], structures: [] };
  const c = {
    name: 'Room C', owner: 'player', x0: 15, x1: 20, z0: 1, z1: 5, structures: [], slots: [],
    door: { side: 'south', z: 10, x: 36, hp: 100, maxHp: 100, level: 1, broken: false }, center: { x: 35, z: 6 }
  };
  const corners = originalBackCornerSlots(a);
  assert.equal(corners.length, 2);
  assert.ok(Math.abs(corners[0].z - 4.4) < 1e-6);
  assert.ok(corners[1].z - corners[0].z < 1e-6);
  // Expanding adds bays away from the door, so the original corners do not move.
  a.expandLevel = 1; a.minZ = -6;
  assert.deepEqual(originalBackCornerSlots(a), corners);
  const wallAB = adjoiningWallTile(a, b);
  const wallCB = adjoiningWallTile(c, b);
  const world = { rooms: [a, b, c], refreshDoor() {}, addAdjoiningDoor(r1, r2) { return { a: r1, b: r2 }; } };
  const game = {
    survivorDef: { id: 'mara' }, player: { x: (wallAB.tx + 0.5) * 2, z: (wallAB.tz + 0.5) * 2 }, playerRoom: a, coopPlayers: [],
    world, save: {}, tutorial: { event() {} }, audio: { play() {} }, effects: { spawnBurst() {} },
    ui: { toast() {}, openBuild() {} }, _securityUnlocked: false,
    hasPlayerSurvivor() { return false; },
    securityUnlocked: Game.prototype.securityUnlocked,
    adjacentClaimTarget: Game.prototype.adjacentClaimTarget,
    touchingClaimTarget: Game.prototype.touchingClaimTarget,
    claimRoom: Game.prototype.claimRoom
  };
  assert.equal(game.touchingClaimTarget(a), null);
  // Both in one corner does not count.
  a.structures.push(
    { kind: 'camera', built: true, dead: false, slot: { ...corners[0] } },
    { kind: 'motionSensor', built: true, dead: false, slot: { ...corners[0] } }
  );
  assert.equal(hasSecurityCorners(a), false);
  assert.equal(game.securityUnlocked(), false);
  // One camera and one motion sensor in opposite corners unlocks claims.
  a.structures.length = 0;
  a.structures.push(
    { kind: 'camera', built: true, dead: false, slot: { ...corners[0] } },
    { kind: 'motionSensor', built: true, dead: false, slot: { ...corners[1] } }
  );
  assert.equal(hasSecurityCorners(a), true);
  assert.equal(game.securityUnlocked(), true);
  assert.equal(game.touchingClaimTarget(a), b);
  // Another owned room with no cameras can now claim at will from its wall.
  game.player.x = (wallCB.tx + 0.5) * 2; game.player.z = (wallCB.tz + 0.5) * 2;
  assert.equal(game.touchingClaimTarget(c), b);
  // The unlock stays after the camera and sensor are removed.
  a.structures.length = 0;
  assert.equal(game.securityUnlocked(), true);
  assert.equal(game.touchingClaimTarget(c), b);
  // Dead owners' rooms can be taken over once the secret is unlocked.
  const dead = {
    name: 'Dead Room', owner: 'bot', ownerDead: true, ai: { name: 'Ivo' }, x0: 30, x1: 35, z0: 1, z1: 5,
    door: { hp: 100, maxHp: 100, level: 1, broken: true }, slots: [], structures: [], center: { x: 66, z: 12 }
  };
  world.rooms.push(dead);
  assert.equal(game.claimRoom(dead, 'player', false), true);
  assert.equal(dead.owner, 'player');
  assert.equal(dead.ownerDead, false);
  assert.equal(dead.ai, null);
  assert.equal(dead.door.broken, false);
  // Without the unlock, dead rooms stay blocked and adjoining claims stay locked.
  const locked = { ...game, _securityUnlocked: false, world: { ...world, rooms: [a, b, c, dead] }, playerRoom: a };
  a.structures.length = 0;
  dead.owner = 'bot'; dead.ownerDead = true;
  const blocked = { name: 'Still Dead', owner: 'bot', ownerDead: true, ai: { name: 'Ivo' }, x0: 38, x1: 42, z0: 1, z1: 5, door: { hp: 100, maxHp: 100, level: 1, broken: false }, slots: [], structures: [], center: { x: 80, z: 12 } };
  locked.world.rooms.push(blocked);
  assert.equal(locked.securityUnlocked(), false);
  assert.equal(locked.touchingClaimTarget(a), null);
  assert.equal(locked.claimRoom(blocked, 'player', false), false);
  assert.equal(blocked.owner, 'bot');
  // Swapped kinds across the two corners still unlock.
  a.structures.push(
    { kind: 'motionSensor', built: true, dead: false, slot: { ...corners[0] } },
    { kind: 'camera', built: true, dead: false, slot: { ...corners[1] } }
  );
  assert.equal(hasSecurityCorners(a), true);
  // North-facing doors use the other back row.
  const north = { cols: 5, rows: 2, depthTiles: 4, minX: 2, maxX: 14, minZ: 2, maxZ: 10, door: { side: 'north', z: 2 } };
  assert.ok(Math.abs(originalBackCornerSlots(north)[0].z - (2 + 8 * 0.7)) < 1e-6);
});

test('Bram secret: corner Health Station plus level-1 Solar Crown unlocks the Computer Station and a level-up removes it', () => {
  const slots = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) slots.push({ x: 2 + c * 2.4, z: 2 + r * 4, structure: null });
  const room = { name: 'R', owner: 'player', cols: 5, rows: 2, minX: 2, maxX: 14, minZ: 2, maxZ: 10, door: { side: 'south', z: 10 }, slots, structures: [] };
  const corners = roomCornerSlots(room);
  assert.equal(corners.length, 4);
  const station = { kind: 'healthStation', built: true, dead: false, level: 1, slot: corners[0] };
  const crown = { kind: 'mythicSolarCrown', built: true, dead: false, level: 1, slot: slots[2] };
  corners[0].structure = station; slots[2].structure = crown;
  room.structures.push(station, crown);
  assert.equal(hasBramComputerSetup(room), true);
  // Both structures must be level 1.
  station.level = 2;
  assert.equal(hasBramComputerSetup(room), false);
  station.level = 1; crown.level = 2;
  assert.equal(hasBramComputerSetup(room), false);
  crown.level = 1;
  // The Health Station must sit in a room corner.
  station.slot = slots[3];
  assert.equal(hasBramComputerSetup(room), false);
  station.slot = corners[3];
  assert.equal(hasBramComputerSetup(room), true);
  // The Solar Crown must be in the same room.
  assert.equal(hasBramComputerSetup({ ...room, structures: [station] }), false);
  // Bram only: the Computer Station appears while both are level 1 and vanishes on any level-up.
  const game = {
    survivorDef: { id: 'bram' }, mode: 'solo', coopGuest: false, playerRoom: room,
    world: { rooms: [room] }, structures: [], tempObjects: [], selectedStructure: null,
    scene: { add() {} }, quality: { shadows: false }, ui: { toast() {} },
    _removeSecretComputer: Game.prototype._removeSecretComputer,
    bramSecretRoom: Game.prototype.bramSecretRoom,
    syncSecretComputer: Game.prototype.syncSecretComputer
  };
  assert.equal(game.bramSecretRoom(), room);
  const comp = game.syncSecretComputer();
  assert.ok(comp && comp.kind === 'computerStation' && comp.built && comp.level === 1);
  assert.equal(room.slots.some((s) => s.structure === comp), true);
  crown.level = 2;
  game.syncSecretComputer();
  assert.equal(game.structures.some((s) => s.kind === 'computerStation' && !s.dead), false, 'level-up removes the Computer Station');
  assert.equal(room.structures.some((s) => s.kind === 'computerStation'), false);
  assert.equal(room.slots.some((s) => s.structure?.kind === 'computerStation'), false);
  game.survivorDef.id = 'mara';
  crown.level = 1;
  assert.equal(game.bramSecretRoom(), null, 'only Bram sees the secret');
  game.survivorDef.id = 'bram';
  // Expanded room: a Health Station in the near-door bay corner still counts.
  const bayRoom = { ...room, expandLevel: 1, minZ: -6, maxZ: 10, structures: [] };
  bayRoom.slots = expansionSlotPositions(bayRoom).map((p) => ({ x: p.x, z: p.z, structure: null }));
  assert.equal(bayRoom.slots.length, slots.length * 2);
  const bandCorners = roomBandCornerSlots(bayRoom);
  assert.equal(bandCorners.length, 8);
  const bayStationSlot = bayRoom.slots[0];
  const bayCrownSlot = bayRoom.slots[bayRoom.slots.length - 1];
  const bayStation = { kind: 'healthStation', built: true, dead: false, level: 1, slot: bayStationSlot };
  const bayCrown = { kind: 'mythicSolarCrown', built: true, dead: false, level: 1, slot: bayCrownSlot };
  bayStationSlot.structure = bayStation; bayCrownSlot.structure = bayCrown;
  bayRoom.structures.push(bayStation, bayCrown);
  assert.equal(hasBramComputerSetup(bayRoom), true);
  // A middle bay slot is not a corner.
  bayStationSlot.structure = null;
  bayStation.slot = bayRoom.slots[1];
  bayRoom.slots[1].structure = bayStation;
  assert.equal(hasBramComputerSetup(bayRoom), false);
  // The full room still gets the Computer Station, placed at the room center.
  bayStation.slot = bayStationSlot; bayStationSlot.structure = bayStation;
  bayRoom.center = { x: 8, z: 2 };
  for (const sl of bayRoom.slots) if (!sl.structure) sl.structure = { kind: 'wall', built: true, dead: false, level: 1, slot: sl };
  const bayGame = {
    survivorDef: { id: 'bram' }, mode: 'solo', coopGuest: false, playerRoom: bayRoom,
    world: { rooms: [bayRoom] }, structures: [], tempObjects: [], selectedStructure: null,
    scene: { add() {} }, quality: { shadows: false }, ui: { toast() {} },
    _removeSecretComputer: Game.prototype._removeSecretComputer,
    bramSecretRoom: Game.prototype.bramSecretRoom,
    syncSecretComputer: Game.prototype.syncSecretComputer
  };
  const bayComp = bayGame.syncSecretComputer();
  assert.ok(bayComp && bayComp.kind === 'computerStation');
  assert.equal(bayComp.slot.x, 8);
  assert.equal(bayComp.slot.z, 2);
  assert.equal(bayRoom.slots.some((s) => s.structure === bayComp), false, 'a full room keeps its build spots');
  bayStation.level = 2;
  bayGame.syncSecretComputer();
  assert.equal(bayGame.structures.some((s) => s.kind === 'computerStation' && !s.dead), false);
});

test('Wayne Diamond Door covers every owned room entrance and connecting door', () => {
  const refreshed = [];
  const adjoining = [{ a: null, b: null, level: 1, broken: false, diamond: false }];
  const world = {
    rooms: [], adjoiningDoors: adjoining, refreshDoor(room) { refreshed.push(room); },
    _doorVisual() { refreshed.push('adjoining'); }
  };
  const r1 = { name: 'R1', owner: 'player', door: { hp: 100, maxHp: 100, level: 1, broken: false }, slots: [], structures: [], center: { x: 0, z: 0 } };
  const r2 = { name: 'R2', owner: 'player', door: { hp: 100, maxHp: 100, level: 1, broken: false }, slots: [], structures: [], center: { x: 8, z: 0 } };
  r1.structures.push({ kind: 'repairStation', level: 3, built: true, dead: false, slot: {} });
  world.rooms.push(r1, r2);
  adjoining[0].a = r1; adjoining[0].b = r2;
  const game = {
    mode: 'solo', survivorDef: { id: 'wayne' }, player: null, coopPlayers: [], playerRoom: r1, world,
    audio: { play() {} }, effects: { spawnBurst() {} }, ui: { toast() {}, openBuild() {} },
    hasPlayerSurvivor() { return false; },
    checkWayneDiamond: Game.prototype.checkWayneDiamond,
    applyWayneDiamond: Game.prototype.applyWayneDiamond,
    claimRoom: Game.prototype.claimRoom
  };
  assert.equal(game.checkWayneDiamond(r2), true);
  assert.equal(r1.door.diamond, true);
  assert.equal(r2.door.diamond, true);
  assert.equal(adjoining[0].diamond, true);
  // A new room claimed later also gets the Diamond Door.
  const r3 = { name: 'R3', owner: null, door: { hp: 100, maxHp: 100, level: 1, broken: false }, slots: [], structures: [], center: { x: 16, z: 0 } };
  world.rooms.push(r3);
  assert.equal(game.claimRoom(r3, 'player', false), true);
  assert.equal(r3.door.diamond, true);
});

test('shop sells weapons and better structures with echoes and unlocks helpers', () => {
  assert.ok(SHOP_ITEMS.length >= 70);
  assert.equal(SHOP_ITEMS.filter((it) => it.category === 'weapons').length, 47);
  assert.equal(SHOP_ITEMS.filter((it) => it.category === 'guns').length, 20);
  assert.equal(SHOP_ITEMS.filter((it) => it.category === 'armor').length, 7);
  assert.equal(SHOP_ITEMS.filter((it) => it.category === 'turrets').length, 57);
  assert.equal(SHOP_ITEMS.filter((it) => it.category === 'traps').length, 57);
  assert.equal(SHOP_ITEMS.filter((it) => it.category === 'security').length, 57);
  assert.equal(SHOP_ITEMS.filter((it) => it.category === 'helpers').length, 9);
  // Every shop category has common, uncommon, rare, epic and legendary items.
  // Legendaries cost 100,000+ echoes. Every item shows a tier name.
  for (const cat of ['weapons', 'guns', 'armor', 'turrets', 'traps', 'security', 'helpers']) {
    const items = SHOP_ITEMS.filter((it) => it.category === cat);
    for (const tier of ['common', 'uncommon', 'rare', 'epic', 'legendary']) {
      assert.ok(items.some((it) => it.tier === tier), `${cat} ${tier}`);
    }
    for (const it of items) assert.ok(it.tierName && content.SHOP_TIERS[it.tier] === it.tierName, `${it.id} tier name`);
    const legend = items.filter((it) => it.tier === 'legendary');
    assert.ok(legend.some((it) => it.cost >= 100000), `${cat} legendary cost`);
  }
  assert.equal(SHOP_BY_ID.heavyTurret.category, 'turrets');
  assert.equal(SHOP_BY_ID.arcTrap.category, 'traps');
  assert.equal(SHOP_BY_ID.radarSensor.category, 'security');
  assert.equal(SHOP_BY_ID.guardHelper.category, 'helpers');
  assert.equal(SHOP_BY_ID.assaultHelper.category, 'helpers');
  assert.equal(STRUCTURES.heavyTurret.shopItem, 'heavyTurret');
  assert.equal(STRUCTURES.armory.shopItem, undefined);
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    assert.equal(save.echoes, 0);
    assert.equal(save.canBuyShopItem('heavyTurret'), false);
    save.addEchoes(2000);
    assert.equal(save.buyShopItem('heavyTurret'), true);
    assert.equal(save.echoes, 1400);
    assert.equal(save.shopOwned('heavyTurret'), true);
    assert.equal(save.buyShopItem('heavyTurret'), false);
    assert.equal(save.buyShopItem('unknown'), false);
    // A locked shop weapon cannot be equipped or kept as selected.
    save.importJSON(JSON.stringify({ selected: { weapon: 'sledge' } }));
    assert.equal(save.data.selected.weapon, 'pipe');
    save.addEchoes(600);
    assert.equal(save.buyShopItem('sledge'), true);
    save.data.selected.weapon = 'sledge';
    save.save();
    assert.equal(new SaveManager().data.selected.weapon, 'sledge');
    save.addEchoes(600);
    assert.equal(save.buyShopItem('heavyTurret'), true);
    const game = {
      save, bannedBuilds: new Set(), survivorDef: { id: 'mara' },
      canBuildKind: Game.prototype.canBuildKind
    };
    assert.equal(game.canBuildKind('heavyTurret'), true);
    assert.equal(game.canBuildKind('arcTrap'), false);
    assert.equal(game.canBuildKind('longshotTurret'), false);
    assert.equal(game.canBuildKind('armory'), false);
    assert.equal(game.canBuildKind('guardHelper'), false);
    save.addEchoes(800);
    assert.equal(save.buyShopItem('guardHelper'), true);
    assert.equal(save.shopOwned('guardHelper'), true);
    assert.equal(helpersHired(save.data.shop.owned), true);
    assert.equal(game.canBuildKind('guardHelper'), true);
    assert.equal(game.canBuildKind('armory'), true);
    assert.equal(game.canBuildKind('assaultHelper'), false);
    // Assault Team members are bought one at a time, up to 5.
    assert.equal(save.shopCount('assaultHelper'), 0);
    save.addEchoes(1000 * 5);
    for (let i = 1; i <= 5; i++) {
      assert.equal(save.buyShopItem('assaultHelper'), true);
      assert.equal(save.shopCount('assaultHelper'), i);
    }
    assert.equal(save.echoes, 0);
    assert.equal(save.buyShopItem('assaultHelper'), false);
    assert.equal(save.shopCount('assaultHelper'), 5);
    assert.equal(save.shopOwned('assaultHelper'), true);
    assert.equal(game.canBuildKind('assaultHelper'), true);
    // Old saves with one owned assault hire load as one member, and counts cap at 5.
    save.importJSON(JSON.stringify({ shop: { owned: ['assaultHelper'] } }));
    assert.equal(save.shopCount('assaultHelper'), 1);
    save.importJSON(JSON.stringify({ shop: { owned: ['assaultHelper'], counts: { assaultHelper: 99 } } }));
    assert.equal(save.shopCount('assaultHelper'), 5);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('research points convert to echoes at 1,000,000 research per echo', () => {
  assert.equal(RESEARCH_PER_ECHO, 1000000);
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.addResearch(2500000);
    assert.equal(save.convertResearchToEchoes(50), 0);
    assert.equal(save.convertResearchToEchoes(2500000), 2);
    assert.equal(save.research, 500000);
    assert.equal(save.echoes, 2);
    assert.equal(save.convertResearchToEchoes(999999999), 0);
    assert.equal(save.research, 500000);
    save.addResearch(500000);
    assert.equal(save.convertResearchToEchoes(1000000), 1);
    assert.equal(save.research, 0);
    assert.equal(save.echoes, 3);
    assert.equal(save.convertResearchToEchoes(1000000), 0);
    save.save();
    const reloaded = new SaveManager();
    assert.equal(reloaded.echoes, 3);
    const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
    assert.ok(ui.includes('convertResearchToEchoes'));
    assert.ok(ui.includes('CONVERT ALL'));
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('helper upgrades add radius, fire rate and range, armory adds health and damage', () => {
  const base = {
    level: 1, game: { structures: [] },
    armoryLevel: Structure.prototype.armoryLevel,
    helperDamageAt: Structure.prototype.helperDamageAt,
    helperMaxHpAt: Structure.prototype.helperMaxHpAt,
    helperRateAt: Structure.prototype.helperRateAt,
    helperRangeAt: Structure.prototype.helperRangeAt,
    helperGuardRadiusAt: Structure.prototype.helperGuardRadiusAt,
    helperHuntRadiusAt: Structure.prototype.helperHuntRadiusAt
  };
  const guard = { ...base, kind: 'guardHelper', def: STRUCTURES.guardHelper };
  const assault = { ...base, kind: 'assaultHelper', def: STRUCTURES.assaultHelper, game: { structures: [], assaultConversions: 0, assaultTeamMult: Game.prototype.assaultTeamMult } };
  assert.equal(guard.armoryLevel(), 0);
  // Defender upgrades expand guard radius only.
  assert.ok(guard.helperGuardRadiusAt(3) > guard.helperGuardRadiusAt(1));
  assert.equal(guard.helperDamageAt(1), guard.helperDamageAt(3));
  assert.equal(guard.helperMaxHpAt(1), guard.helperMaxHpAt(3));
  assert.equal(guard.helperRateAt(3), guard.helperRateAt(1));
  // Assault upgrades add fire rate and range only.
  assert.ok(assault.helperRateAt(2) > assault.helperRateAt(1));
  assert.ok(assault.helperRangeAt(2) > assault.helperRangeAt(1));
  assert.ok(assault.helperHuntRadiusAt(2) > assault.helperHuntRadiusAt(1));
  assert.equal(assault.helperDamageAt(1), assault.helperDamageAt(3));
  assert.equal(assault.helperMaxHpAt(1), assault.helperMaxHpAt(3));
  // Each Wayne's Revenge conversion adds +2000% attack and health to the Assault Team only.
  const dmg0 = assault.helperDamageAt(1), hp0 = assault.helperMaxHpAt(1), guardDmg0 = guard.helperDamageAt(1);
  assault.game.assaultConversions = 1;
  assert.ok(Math.abs(assault.helperDamageAt(1) - dmg0 * 21) < 1e-6);
  assert.equal(assault.helperMaxHpAt(1), hp0 * 21);
  assert.equal(guard.helperDamageAt(1), guardDmg0, 'Defenders keep their normal damage');
  assault.game.assaultConversions = 2;
  assert.ok(Math.abs(assault.helperDamageAt(1) - dmg0 * 41) < 1e-6);
  assert.equal(assault.helperMaxHpAt(1), hp0 * 41);
  assault.game.assaultConversions = 0;
  // Armory levels add attack and health.
  const baseDmg = guard.helperDamageAt(1), baseHp = guard.helperMaxHpAt(1);
  guard.game.structures.push({ kind: 'armory', level: 2, built: true, dead: false, room: { owner: 'player' } });
  assert.equal(guard.armoryLevel(), 2);
  assert.ok(guard.helperDamageAt(1) > baseDmg);
  assert.ok(guard.helperMaxHpAt(1) > baseHp);
  assert.ok(guard.helperDamageAt(1, 3) > guard.helperDamageAt(1, 2));
  assert.equal(guard.helperDamageAt(2), guard.helperDamageAt(1));
  guard.game.structures[0].built = false;
  assert.equal(guard.armoryLevel(), 0);

  const save = { shopCount: (id) => (id === 'assaultHelper' ? 5 : 1), shopOwned: () => true };
  const game = {
    survivorDef: { id: 'mara' }, structures: [{ kind: 'guardHelper', dead: false }, { kind: 'guardHelper', dead: false }],
    save, ui: { toast() {} },
    structureLimit: Game.prototype.structureLimit,
    helperRoomLimit: Game.prototype.helperRoomLimit,
    createStructure: Game.prototype.createStructure
  };
  assert.equal(game.structureLimit('guardHelper'), Infinity);
  assert.equal(game.structureLimit('assaultHelper'), 5);
  assert.equal(game.structureLimit('armory'), 1);
  // Two Defenders are allowed in each room; a third in the same room is blocked.
  const guardRoom = { owner: 'player', structures: [{ kind: 'guardHelper', dead: false }, { kind: 'guardHelper', dead: false }] };
  assert.equal(game.createStructure(guardRoom, 'guardHelper', { structure: null }, 'player'), null);
  assert.match(game.helperRoomLimit(guardRoom, 'guardHelper'), /2 Defenders/);
  const fullRoom = { owner: 'player', structures: Array.from({ length: 5 }, () => ({ kind: 'assaultHelper', dead: false })) };
  assert.match(game.helperRoomLimit(fullRoom, 'guardHelper'), /5 helpers/);
  game.structures.push({ kind: 'armory', dead: false });
  assert.equal(game.createStructure({ owner: 'player' }, 'armory', { structure: null }, 'player'), null);
  game.structures.push(...Array.from({ length: 5 }, () => ({ kind: 'assaultHelper', dead: false })));
  assert.equal(game.createStructure({ owner: 'player' }, 'assaultHelper', { structure: null }, 'player'), null);
});

test('Armory LV 10+ gives helpers pack body armor and pistol, SMG, assault rifle, LMG', () => {
  assert.equal(ARMORY_GUN_LEVEL, 10);
  assert.equal(armoryGunFor(0), null);
  assert.equal(armoryGunFor(9), null);
  assert.equal(armoryGunFor(10).name, 'Pistol');
  assert.equal(armoryGunFor(12).name, 'SMG');
  assert.equal(armoryGunFor(14).name, 'Assault Rifle');
  assert.equal(armoryGunFor(16).name, 'LMG');
  assert.equal(armoryGunFor(40).name, 'LMG');
  const armor = ModelLibrary.entry(HELPER_ARMOR_MODEL);
  assert.ok(armor && existsSync(`public/assets/models/${armor.path}`), 'body armor fallback model exists in packs library');
  // Defenders and Assault Team use real animated human figures.
  assert.equal(helperModelKey('guard'), HELPER_MODELS.guard);
  assert.equal(helperModelKey('assault'), HELPER_MODELS.assault);
  assert.notEqual(HELPER_MODELS.guard, HELPER_MODELS.assault, 'Defenders and Assault Team use different figures');
  for (const key of [HELPER_MODELS.guard, HELPER_MODELS.assault]) {
    const entry = ModelLibrary.entry(key);
    assert.ok(entry && existsSync(`public/assets/models/${entry.path}`), `helper figure ${key} exists`);
  }
  for (const gun of HELPER_GUNS) {
    const entry = ModelLibrary.entry(gun.model);
    assert.ok(entry && existsSync(`public/assets/models/${entry.path}`), `${gun.name} model exists in packs library`);
  }
  const game = { structures: [] };
  const h = {
    kind: 'assaultHelper', def: STRUCTURES.assaultHelper, level: 2, game,
    armoryLevel: Structure.prototype.armoryLevel,
    helperGunAt: Structure.prototype.helperGunAt,
    helperDamageAt: Structure.prototype.helperDamageAt,
    helperRateAt: Structure.prototype.helperRateAt,
    helperRangeAt: Structure.prototype.helperRangeAt
  };
  assert.equal(h.helperGunAt(), null);
  const dmg9 = h.helperDamageAt(2, 9), rate10 = h.helperRateAt(2, 10), range9 = h.helperRangeAt(2, 9);
  game.structures.push({ kind: 'armory', level: 10, built: true, dead: false, room: { owner: 'player' } });
  assert.equal(h.helperGunAt().name, 'Pistol');
  assert.ok(h.helperDamageAt(2) > dmg9, 'pistol adds damage');
  assert.equal(h.helperRateAt(2), rate10);
  assert.ok(h.helperRangeAt(2) > range9, 'pistol adds range');
  game.structures[0].level = 12;
  assert.ok(h.helperRateAt(2) > rate10, 'SMG adds fire rate');
  const assets = readFileSync(new URL('../src/core/Assets.js', import.meta.url), 'utf8');
  assert.ok(assets.includes('HELPER_ARMOR_MODEL') && assets.includes('armoryGunFor'));
  assert.ok(assets.includes('class HelperRig') && assets.includes('helperModelKey'), 'helpers use the animated human rig');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('btn-mode-hunt') && html.includes('btn-mode-defend'));
  // Armory order buttons must not use data-mode, or the menu mode picker opens mid-match.
  assert.ok(!/id="btn-mode-(hunt|defend)"[^>]*data-mode/.test(html));
  const uiSrc = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  assert.ok(uiSrc.includes("querySelectorAll('.menu-item[data-mode]')"));
});

test('Armory order switches between hunt and defend, saves, and syncs in co-op', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    assert.equal(save.settings.helperMode, 'hunt');
    const toasts = [];
    let refreshed = 0;
    const game = {
      helperMode: 'hunt', save, coopGuest: false,
      audio: { play() {} }, ui: { toast(m) { toasts.push(m); }, refreshStructure() { refreshed++; } },
      setHelperMode: Game.prototype.setHelperMode
    };
    game.setHelperMode('defend');
    assert.equal(game.helperMode, 'defend');
    assert.equal(save.settings.helperMode, 'defend');
    assert.equal(refreshed, 1);
    assert.match(toasts.at(-1), /DEFEND/);
    assert.equal(new SaveManager().settings.helperMode, 'defend');
    game.setHelperMode('bogus');
    assert.equal(game.helperMode, 'hunt');
    assert.equal(save.settings.helperMode, 'hunt');
    let sent = null;
    const guest = { coopGuest: true, save: null, ui: null, coopCommand(act, data) { sent = { act, data }; }, setHelperMode: Game.prototype.setHelperMode };
    guest.setHelperMode('defend');
    assert.equal(sent.act, 'helperMode');
    assert.equal(sent.data.mode, 'defend');
    save.importJSON(JSON.stringify({ settings: { helperMode: 'nope' } }));
    assert.equal(save.settings.helperMode, 'hunt');
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('helpers think on their own: close monsters, hunters and owned doors', () => {
  const mk = (x, z, extra = {}) => ({
    alive: true, pinned: false, x, z, state: 'patrol', target: null,
    visibleToTurrets() { return true; },
    distTo(px, pz) { return Math.hypot(this.x - px, this.z - pz); },
    ...extra
  });
  const room = { owner: 'player', door: { x: 20, z: 0, side: 'south' } };
  const base = {
    kind: 'assaultHelper', def: STRUCTURES.assaultHelper, level: 1, x: 0, z: 0,
    _nearestMonster: Structure.prototype._nearestMonster,
    _isHunterMonster: Structure.prototype._isHunterMonster,
    _assaultMode: Structure.prototype._assaultMode,
    _pickDefenderTarget: Structure.prototype._pickDefenderTarget,
    _pickAssaultTarget: Structure.prototype._pickAssaultTarget,
    helperGuardRadiusAt: Structure.prototype.helperGuardRadiusAt
  };
  const nearWalker = mk(2, 0);
  const farHunter = mk(60, 0, { state: 'hunt', target: { alive: true } });
  const doorMonster = mk(24, 0);
  const farAway = mk(8, 0);
  const close = mk(1, 0);
  const game = {
    player: { x: 0, z: 0, alive: true }, helperMode: 'hunt', structures: [],
    world: { rooms: [room], path() { return null; }, lineOfSight() { return true; } },
    monsters: [nearWalker, farHunter, doorMonster, farAway]
  };
  const assault = { ...base, game };
  // Hunt order: track the far hunter before a closer, non-hunting monster.
  assert.equal(assault._pickAssaultTarget(), farHunter);
  game.monsters = [nearWalker, doorMonster, farAway];
  assert.equal(assault._pickAssaultTarget(), nearWalker);
  // Defend order: guard anything near an owned door, and anything close.
  game.helperMode = 'defend';
  game.monsters = [farAway, doorMonster];
  assert.equal(assault._pickAssaultTarget(), doorMonster);
  game.monsters.push(close);
  assert.equal(assault._pickAssaultTarget(), close);
  // Defender attacks a monster close to itself even outside its guard radius (4 m).
  game.monsters = [mk(4.5, 0)];
  const defender = { ...base, kind: 'guardHelper', def: STRUCTURES.guardHelper, game };
  assert.equal(defender._pickDefenderTarget(), game.monsters[0]);
  game.monsters = [mk(8, 0)];
  assert.equal(defender._pickDefenderTarget(), null);
  // Default order without a saved setting is hunt.
  game.helperMode = undefined;
  assert.equal(assault._assaultMode(), 'hunt');
});

test('shop sells 20 new weapons, 20 new turrets and 20 new traps that work in game', () => {
  const weapons = SHOP_ITEMS.filter((it) => it.category === 'weapons' && it.id !== 'sledge' && it.id !== 'runeBlade');
  const turrets = SHOP_ITEMS.filter((it) => it.category === 'turrets' && it.id !== 'heavyTurret' && it.id !== 'longshotTurret');
  const traps = SHOP_ITEMS.filter((it) => it.category === 'traps' && it.id !== 'arcTrap' && it.id !== 'plasmaTrap');
  assert.equal(weapons.length, 45);
  assert.equal(turrets.length, 55);
  assert.equal(traps.length, 55);
  const ids = new Set();
  for (const item of [...weapons, ...turrets, ...traps]) {
    assert.ok(!ids.has(item.id), `duplicate shop id ${item.id}`);
    ids.add(item.id);
    assert.ok(item.cost > 0 && item.name && item.desc, item.id);
  }
  // Every new weapon is a real melee weapon with a shop item.
  for (const item of weapons) {
    const w = MELEE_WEAPONS.find((x) => x.id === item.id);
    assert.ok(w && w.shopItem === item.id, item.id);
    assert.ok(w.damage > 0 && w.reach > 0 && w.cooldown > 0 && w.color, item.id);
  }
  const { isTurretKind, isTrapKind } = content;
  for (const item of turrets) {
    const d = STRUCTURES[item.id];
    assert.ok(d && d.shopItem === item.id && d.shopCost === item.cost, item.id);
    assert.equal(isTurretKind(item.id), true, item.id);
    assert.equal(isTrapKind(item.id), false, item.id);
    assert.ok(BUILD_ORDER.includes(item.id), item.id);
    assert.ok(d.cost.cash > 0 && d.damage > 0 && d.fireRate > 0 && d.range > 0 && d.powerPerShot > 0, item.id);
  }
  for (const item of traps) {
    const d = STRUCTURES[item.id];
    assert.ok(d && d.shopItem === item.id && d.shopCost === item.cost, item.id);
    assert.equal(isTrapKind(item.id), true, item.id);
    assert.equal(isTurretKind(item.id), false, item.id);
    assert.ok(BUILD_ORDER.includes(item.id), item.id);
    assert.ok(d.cost.cash > 0 && d.range > 0, item.id);
    if (d.behavior === 'slowTrap') assert.ok(d.slow > 0, item.id);
    else assert.ok(d.damage > 0 && d.interval > 0, item.id);
  }
  // Shop unlock makes each new structure buildable, and not before.
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    const game = { save, bannedBuilds: new Set(), canBuildKind: Game.prototype.canBuildKind };
    const sample = turrets[0].id, trap = traps[0].id;
    assert.equal(game.canBuildKind(sample), false);
    assert.equal(game.canBuildKind(trap), false);
    save.addEchoes(turrets[0].cost + traps[0].cost);
    assert.equal(save.buyShopItem(sample), true);
    assert.equal(save.buyShopItem(trap), true);
    assert.equal(game.canBuildKind(sample), true);
    assert.equal(game.canBuildKind(trap), true);
    // A bought weapon can be equipped and saved.
    const wItem = weapons[0];
    save.addEchoes(wItem.cost);
    assert.equal(save.buyShopItem(wItem.id), true);
    save.data.selected.weapon = wItem.id;
    save.save();
    assert.equal(new SaveManager().data.selected.weapon, wItem.id);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
  // Turret and trap behavior uses the shared defense code. Every generated structure has a visual family.
  const assets = readFileSync(new URL('../src/core/Assets.js', import.meta.url), 'utf8');
  for (const item of [...turrets, ...traps]) {
    const d = STRUCTURES[item.id];
    assert.ok(d.modelKind || assets.includes(`${item.id}:`), `model for ${item.id}`);
  }
  const construction = readFileSync(new URL('../src/systems/Construction.js', import.meta.url), 'utf8');
  assert.ok(construction.includes('switch (this.behavior)'));
});

test('every shop melee weapon has its own visible model', () => {
  const sig = (g) => g.children.map((m) => {
    const nums = Object.values(m.geometry.parameters || {}).filter((v) => typeof v === 'number').map((v) => Number(v).toFixed(2)).join(',');
    return `${m.geometry.type}[${nums}]@${m.position.toArray().map((v) => v.toFixed(2)).join(',')}:${m.material.color?.getHexString?.() || ''}`;
  }).join('|');
  const shopWeapons = MELEE_WEAPONS.filter((w) => w.shopCost);
  assert.equal(shopWeapons.length, 45);
  const seen = new Map();
  for (const w of shopWeapons) {
    const shape = sig(buildMeleeWeaponMesh(w));
    assert.ok(shape.length > 0, w.id);
    assert.ok(!seen.has(shape), `${w.id} uses the same model as ${seen.get(shape)}`);
    seen.set(shape, w.id);
  }
  // No weapon in the game falls back to the plain pipe look.
  const pipeShape = sig(buildMeleeWeaponMesh(MELEE_WEAPONS[0]));
  for (const w of MELEE_WEAPONS) {
    if (w.id !== 'pipe') assert.notEqual(sig(buildMeleeWeaponMesh(w)), pipeShape, w.id);
  }
  assert.equal(new Set(MELEE_WEAPONS.map((w) => sig(buildMeleeWeaponMesh(w)))).size, MELEE_WEAPONS.length);
});

test('every gun has a gun kind and its own gun model', () => {
  const sig = (g) => g.children.map((m) => {
    const nums = Object.values(m.geometry.parameters || {}).filter((v) => typeof v === 'number').map((v) => Number(v).toFixed(2)).join(',');
    return `${m.geometry.type}[${nums}]@${m.position.toArray().map((v) => v.toFixed(2)).join(',')}:${m.material.color?.getHexString?.() || ''}`;
  }).join('|');
  assert.equal(content.GUNS.length, 20);
  const seen = new Map();
  for (const g of content.GUNS) {
    assert.equal(g.kind, 'gun', g.id);
    const shape = sig(buildGunMesh(g));
    assert.ok(shape.length > 0, g.id);
    assert.ok(!seen.has(shape), `${g.id} uses the same gun model as ${seen.get(shape)}`);
    seen.set(shape, g.id);
    assert.notEqual(shape, sig(buildMeleeWeaponMesh(g)), `${g.id} must not use a melee model`);
  }
  for (const w of MELEE_WEAPONS) assert.equal(w.kind, 'melee', w.id);
});

test('only imported CC0 models in use ship, and every one has a file', () => {
  const keys = [
    ...Object.values(IMPORTED_WEAPON_KEYS),
    ...HELPER_GUNS.map((g) => g.model).filter((k) => k.startsWith('mw:')),
    ...Object.values(IMPORTED_GUN_KEYS).filter((k) => k.startsWith('mw:')),
    'mw:turret_gun', 'mw:turret_cannon', 'mw:turret_laser', 'mw:turret_long', 'mw:turret_gear',
    'mw:prop_barrel', 'mw:prop_bookcase', 'mw:prop_candelabrum', 'mw:prop_chair', 'mw:prop_chest',
    'mw:prop_crate', 'mw:prop_first_aid', 'mw:prop_plant', 'mw:prop_table'
  ];
  const registered = ModelLibrary.list().filter((e) => e.key.startsWith('mw:')).map((e) => e.key).sort();
  assert.deepEqual(registered, [...new Set(keys)].sort(), 'imported model registry matches the used set');
  for (const key of registered) {
    const entry = ModelLibrary.entry(key);
    assert.ok(existsSync(`public/assets/models/${entry.path}`), `missing file for ${key}`);
  }
  const files = readdirSync('public/assets/models/imported').filter((f) => f.endsWith('.glb'));
  assert.equal(files.length, registered.length, 'imported folder holds only models in use');
  const manifest = JSON.parse(readFileSync('public/assets/models/imported/manifest.json', 'utf8'));
  assert.equal(manifest.count, registered.length);
  assert.ok(manifest.assets.every((a) => a.id && a.license === 'CC0 1.0 Universal'));
  for (const item of SHOP_ITEMS) {
    const img = shopImageFor(item);
    if (!img) continue;
    assert.ok(existsSync(`public${img}`), `shop preview missing: ${img}`);
  }
  const previews = readdirSync('public/assets/ui/imported').filter((f) => f.endsWith('.webp'));
  const referenced = new Set(SHOP_ITEMS.map(shopImageFor).filter(Boolean).map((u) => u.split('/').pop()));
  assert.deepEqual(previews.sort(), [...referenced].sort(), 'preview folder holds only images in use');
  assert.ok(shopImageFor(SHOP_BY_ID.sledge), 'sledge shop preview is mapped');
});

test('adjoining room unlock stays secret in help and docs', () => {
  for (const file of ['../src/ui/UI.js', '../index.html', '../README.md']) {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.ok(!/back corner/i.test(text), file);
    assert.ok(!/adjoining claim locked/i.test(text), file);
  }
});

test('minimap can be hidden in Settings and stays saved', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    const save = new SaveManager();
    assert.equal(save.settings.showMinimap, true);
    save.setSetting('showMinimap', false);
    save.save();
    assert.equal(new SaveManager().settings.showMinimap, false);
    save.importJSON(JSON.stringify({ settings: { showMinimap: false } }));
    assert.equal(save.settings.showMinimap, false);
    save.importJSON(JSON.stringify({ settings: { showMinimap: true } }));
    assert.equal(save.settings.showMinimap, true);
  } finally {
    delete globalThis.localStorage;
  }
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  assert.ok(ui.includes('id="set-minimap"'));
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('body.hide-minimap #minimap'));
});

test('player monster can attack survivors inside a room after the door breaks', () => {
  const make = ({ broken = true, blocked = false } = {}) => {
    const hits = [], sounds = [];
    let doorHits = 0;
    const survivor = { x: 25, z: 45, hp: 100, alive: true, takeDamage(d) { this.hp -= d; hits.push(d); } };
    const room = { door: { x: 25, z: 51, broken, shieldHp: 0 }, name: 'Room 101' };
    const world = {
      doorRoomNear: () => (room.door.broken ? null : room),
      roomAt: (x, z) => (z <= 51 ? room : null),
      attackDoor: () => { doorHits++; return false; },
      lineOfSightBlockingDoors: () => !blocked,
      moveWithCollision: (x, z, dx, dz) => ({ x: x + dx, z: z + dz })
    };
    const game = {
      world, allSurvivors: () => [survivor],
      audio: { play: (n) => sounds.push(n) },
      effects: { spawnBurst() {} },
      emitNoise() {}, shake() {}, onDoorBroken() {}, onSurvivorDied() {}
    };
    const m = {
      disguised: false, attackCd: 0, attackCdMult: 1, def: { stats: { damage: 12, doorDamage: 18 } },
      damageMult: 1, x: 25, z: 52.35, radius: 0.5, facing: 0, rig: { anim: '' },
      game, damageDealt: 0, kills: 0, playerAttack: Monster.prototype.playerAttack,
      _stepTowardSurvivor: Monster.prototype._stepTowardSurvivor
    };
    return { m, survivor, room, hits, sounds, doorHits: () => doorHits };
  };
  // Through a broken door: walk in with small steps and hit the NPC. One attack cannot teleport 10 m.
  const open = make();
  open.m.playerAttack();
  assert.ok(open.m.z >= 50.8, 'one attack only steps a short distance');
  let guard = 0;
  while (!open.hits.length && guard++ < 8) { open.m.attackCd = 0; open.m.playerAttack(); }
  assert.equal(open.hits.length, 1);
  assert.equal(open.hits[0], 12);
  assert.ok(open.m.z < 50.5);
  assert.ok(Math.abs(open.survivor.z - open.m.z) <= 2.6);
  assert.ok(open.sounds.includes('hit'));
  // An intact door still blocks the NPC behind it.
  const shut = make({ broken: false, blocked: true });
  shut.m.playerAttack();
  assert.equal(shut.hits.length, 0);
  assert.equal(shut.doorHits(), 1);
});

test('difficulty tiers have separate monster scaling and Game passes it to spawns', () => {
  const d = DIFFICULTIES;
  assert.ok(d.story.hp < d.standard.hp && d.standard.hp < d.hard.hp && d.hard.hp < d.nightmare.hp);
  assert.ok(d.story.damage < d.standard.damage && d.standard.damage < d.hard.damage && d.hard.damage < d.nightmare.damage);
  assert.ok(d.story.speed < d.standard.speed && d.standard.speed < d.hard.speed && d.hard.speed < d.nightmare.speed);
  assert.ok(d.story.door < d.standard.door && d.standard.door < d.hard.door && d.hard.door < d.nightmare.door);
  assert.ok(d.story.prep > d.standard.prep && d.standard.prep > d.hard.prep && d.hard.prep > d.nightmare.prep);
  assert.ok(d.story.count < d.hard.count && d.hard.count < d.nightmare.count);
  assert.equal(d.nightmare.hp, 2);
  assert.equal(d.nightmare.damage, 2);
  const gameSrc = readFileSync(new URL('../src/core/Game.js', import.meta.url), 'utf8');
  assert.ok(gameSrc.includes('(this.difficulty.speed || 1)'));
  assert.ok(gameSrc.includes('const doorMult = this.difficulty.door || 1;'));
  assert.ok(gameSrc.includes('count += this.difficulty.count || 0;'));
  assert.ok(gameSrc.includes('doorMult,'));
  const monsterSrc = readFileSync(new URL('../src/entities/Monster.js', import.meta.url), 'utf8');
  assert.ok(monsterSrc.includes('hs.doorDamage * (opts.doorMult || 1)'));
});

test('turret-free nights unlock Bronze to Platinum achievements and the Genie Bottle', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const ids = ['no_turret_1', 'no_turret_5', 'no_turret_10', 'no_turret_runs'];
    assert.deepEqual(ids.map((id) => ACHIEVEMENTS.find((a) => a.id === id).tier), [1, 2, 3, 4]);
    assert.equal(ACHIEVEMENTS.find((a) => a.id === 'no_turret_10').unlocks, undefined);
    assert.equal(ACHIEVEMENTS.find((a) => a.id === 'no_turret_runs').unlocks, 'genieBottle');
    assert.match(ACHIEVEMENTS.find((a) => a.id === 'no_turret_runs').desc, /turret/i);
    const save = new SaveManager();
    assert.equal(save.specialUnlocked('genieBottle'), false);
    assert.equal(save.stats.noTurretNights, 0);
    save.addStat('noTurretNights', 1);
    assert.deepEqual(save.checkAchievements().map((a) => a.id), ['no_turret_1']);
    save.addStat('noTurretNights', 4);
    assert.deepEqual(save.checkAchievements().map((a) => a.id), ['no_turret_5']);
    assert.equal(save.specialUnlocked('genieBottle'), false);
    save.addStat('noTurretNights', 5);
    assert.deepEqual(save.checkAchievements().map((a) => a.id), ['no_turret_10']);
    assert.equal(save.specialUnlocked('genieBottle'), false);
    save.addStat('noTurretRuns', 10);
    assert.deepEqual(save.checkAchievements().map((a) => a.id), ['no_turret_runs']);
    assert.equal(save.specialUnlocked('genieBottle'), true);
    save.save();
    const loaded = new SaveManager();
    assert.equal(loaded.specialUnlocked('genieBottle'), true);
    // Only the Platinum turret-free achievement grants the Genie Bottle.
    loaded.importJSON(JSON.stringify({ achievements: { no_turret_10: 1 }, stats: { noTurretNights: 10 } }));
    assert.equal(loaded.specialUnlocked('genieBottle'), false);
    loaded.importJSON(JSON.stringify({ achievements: { no_turret_runs: 1 }, stats: { noTurretRuns: 10 } }));
    assert.equal(loaded.specialUnlocked('genieBottle'), true);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('only nights with no player turret count, and traps do not block it', () => {
  const added = [];
  const save = { addStat: (k, v = 1) => added.push([k, v]) };
  const base = {
    mode: 'solo', coopGuest: false, endless: false, maxNights: 10, night: 4,
    matchStats: { turretBuilt: false, noTurretNights: 0 }, save,
    recordTurretFreeNight: Game.prototype.recordTurretFreeNight
  };
  assert.equal(base.recordTurretFreeNight(), 1);
  assert.equal(base.matchStats.noTurretNights, 1);
  assert.deepEqual(added, [['noTurretNights', 1]]);
  // A run with a turret never counts.
  const withTurret = { ...base, matchStats: { turretBuilt: true, noTurretNights: 0 } };
  assert.equal(withTurret.recordTurretFreeNight(), 0);
  assert.equal(withTurret.matchStats.noTurretNights, 0);
  // Finishing night 10 of a 10-night run adds one turret-free run.
  const final = { ...base, night: 10, matchStats: { turretBuilt: false, noTurretNights: 0 } };
  added.length = 0;
  assert.equal(final.recordTurretFreeNight(), 1);
  assert.deepEqual(added, [['noTurretNights', 1], ['noTurretRuns', 1]]);
  // Endless does not add a 10-night run.
  const endless = { ...base, endless: true, night: 10 };
  added.length = 0;
  endless.recordTurretFreeNight();
  assert.deepEqual(added, [['noTurretNights', 1]]);
  // Monster mode never counts.
  const monster = { ...base, mode: 'monster' };
  assert.equal(monster.recordTurretFreeNight(), 0);
  const src = readFileSync(new URL('../src/core/Game.js', import.meta.url), 'utf8');
  assert.ok(src.includes("room.owner === 'player' && isTurretKind(kind)"));
  assert.ok(src.includes('this.recordTurretFreeNight();'));
});

test('Genie Bottle gives 3 free random drops per run: weapon, trap, ore or structure', () => {
  const toasts = [];
  const built = [];
  const resources = [];
  let sound = 0;
  let bursts = 0;
  const mkGame = (overrides = {}) => ({
    mode: 'solo', state: 'playing', genieUses: 3,
    player: { alive: true, x: 1, z: 2, weaponDef: MELEE_WEAPONS[0], _buildWeaponMesh() {}, _loadImportedWeapon() {} },
    playerRoom: { center: { x: 1, z: 2 }, slots: [{ x: 1, z: 2, structure: null }, { x: 2, z: 2, structure: null }] },
    bannedBuilds: new Set(),
    save: { specialUnlocked: (id) => id === 'genieBottle' },
    ui: { toast: (t, type) => toasts.push([t, type]) },
    audio: { play: () => { sound++; } },
    effects: { spawnBurst: () => { bursts++; } },
    addResource: (k, v) => resources.push([k, v]),
    canBuildKind: () => true,
    createStructure: (room, kind, slot, payer) => {
      assert.equal(payer.spend({ cash: 9999 }), true);
      slot.structure = { kind };
      built.push(kind);
      return { def: STRUCTURES[kind] };
    },
    useGenieBottle: Game.prototype.useGenieBottle,
    ...overrides
  });
  const seq = (values) => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };
  const prevRandom = Math.random;
  try {
    Math.random = seq([0, 0]);
    const g = mkGame();
    assert.equal(g.useGenieBottle(), true);
    assert.equal(g.genieUses, 2);
    assert.equal(g.player.weaponDef.id, MELEE_WEAPONS[0].id);
    assert.ok(sound > 0 && bursts > 0);
    assert.match(toasts.at(-1)[0], /Genie drop/);
    Math.random = seq([0.3, 0]);
    assert.equal(g.useGenieBottle(), true);
    assert.ok(content.isTrapKind(built.at(-1)));
    Math.random = seq([0.6, 0]);
    assert.equal(g.useGenieBottle(), true);
    assert.ok(content.ORE_KINDS.includes(built.at(-1)));
    assert.equal(g.genieUses, 0);
    assert.equal(g.useGenieBottle(), false);
    assert.match(toasts.at(-1)[0], /empty/i);
    Math.random = seq([0.9, 0]);
    const g2 = mkGame();
    assert.equal(g2.useGenieBottle(), true);
    assert.ok(['generator', 'barricade', 'bed', 'repairStation', 'medStation', 'researchStation', ...content.SECURITY_KINDS, ...content.GUARD_KINDS].includes(built.at(-1)));
    Math.random = seq([0.6, 0]);
    const g3 = mkGame({ playerRoom: { center: { x: 0, z: 0 }, slots: [{ x: 0, z: 0, structure: { kind: 'bed' } }] } });
    assert.equal(g3.useGenieBottle(), true);
    assert.ok(resources.some(([k, v]) => k === 'cash' && v > 0));
    const locked = mkGame({ save: { specialUnlocked: () => false } });
    assert.equal(locked.useGenieBottle(), false);
    assert.equal(locked.genieUses, 3);
  } finally {
    Math.random = prevRandom;
  }
});

test('build menu groups structures into Room, Turrets, Traps, Ore, Security and Guard tabs', () => {
  assert.deepEqual(content.BUILD_CATEGORIES.map((c) => c.id), ['structures', 'turrets', 'traps', 'ores', 'security', 'guard']);
  assert.equal(content.buildCategory('bed'), 'structures');
  assert.equal(content.buildCategory('barricade'), 'structures');
  assert.equal(content.buildCategory('generator'), 'structures');
  assert.equal(content.buildCategory('expand'), 'structures');
  assert.equal(content.buildCategory('turret'), 'turrets');
  assert.equal(content.buildCategory('missile'), 'turrets');
  assert.equal(content.buildCategory('heavyTurret'), 'turrets');
  assert.equal(content.buildCategory('impaler'), 'turrets');
  assert.equal(content.buildCategory('spikeTrap'), 'traps');
  assert.equal(content.buildCategory('arcTrap'), 'traps');
  assert.equal(content.buildCategory('copperOre'), 'ores');
  assert.equal(content.buildCategory('goldOre'), 'ores');
  assert.equal(content.buildCategory('camera'), 'security');
  assert.equal(content.buildCategory('radarSensor'), 'security');
  assert.equal(content.buildCategory('alarm'), 'security');
  assert.equal(content.buildCategory('guardHelper'), 'guard');
  assert.equal(content.buildCategory('assaultHelper'), 'guard');
  assert.equal(content.buildCategory('armory'), 'guard');
  for (const id of BUILD_ORDER) assert.ok(content.BUILD_CATEGORIES.some((c) => c.id === content.buildCategory(id)), id);
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    const game = { save, bannedBuilds: new Set(), survivorDef: { id: 'mara' }, canBuildKind: Game.prototype.canBuildKind };
    const guardUnlocked = () => content.GUARD_KINDS.some((id) => game.canBuildKind(id));
    assert.equal(guardUnlocked(), false);
    save.addEchoes(800);
    assert.equal(save.buyShopItem('guardHelper'), true);
    assert.equal(guardUnlocked(), true);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  assert.ok(ui.includes('BUILD_CATEGORIES.map'));
  assert.ok(ui.includes('buildCategory(id) !== this._buildCat'));
  assert.ok(ui.includes("if (this._buildCat === 'structures') addItem(doorDef"));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="build-tabs"'));
  assert.ok(html.includes('id="btn-genie"'));
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.build-tabs') && css.includes('.build-tab.active'));
});

test('guns, armor kits, helper gear and survivor abilities work', () => {
  assert.equal(content.ALL_PLAYER_WEAPONS.length, content.MELEE_WEAPONS.length + content.GUNS.length + content.MYTHIC_WEAPON_LIST.length + content.STORY_REWARD_WEAPON_LIST.length);
  assert.equal(content.MYTHIC_WEAPON_LIST.length, 5);
  assert.ok(content.GUNS.every((g) => g.range > 0 && g.damage > 0 && SHOP_BY_ID[g.shopItem]?.category === 'guns'));
  for (const kit of content.ARMOR_KITS) {
    const item = SHOP_BY_ID[kit.shopItem];
    assert.ok(item && item.category === 'armor' && item.cost === kit.shopCost, kit.id);
  }
  assert.equal(content.armorReductionFor((id) => id === 'armorBasic' || id === 'armorRare'), 0.18);
  assert.equal(content.armorReductionFor(() => true), Math.min(content.MAX_ARMOR_REDUCTION, 0.62));
  const gear = SHOP_ITEMS.find((i) => i.kind === 'helperUpgrade');
  assert.ok(gear);
  const bonus = helperShopBonus({ shopOwned: (id) => id === gear.id });
  assert.ok(bonus.damage > 1 || bonus.hp > 1 || bonus.rate > 1);
  let healed = 0;
  const g = {
    mode: 'solo', coopGuest: false, time: 10,
    skillLevel: (id) => ({ adrenaline: 1, fieldMedic: 2, flashbang: 1 }[id] || 0),
    player: { alive: true, adrenalineUntil: 0, heal(n) { healed += n; } },
    monsters: [{ alive: true, x: 1, z: 0, stunUntil: 0, applySlow() {} }],
    effects: { spawnBurst() {} }, audio: { play() {} }, ui: { toast() {} },
    survivorAbilities: Game.prototype.survivorAbilities,
    useSurvivorAbility: Game.prototype.useSurvivorAbility
  };
  assert.deepEqual(g.survivorAbilities(), ['adrenaline', 'fieldMedic', 'flashbang']);
  assert.equal(g.useSurvivorAbility('adrenaline'), true);
  assert.ok(g.player.adrenalineUntil > 10);
  assert.equal(g.useSurvivorAbility('adrenaline'), false);
  assert.equal(g.useSurvivorAbility('fieldMedic'), true);
  assert.equal(healed, 38);
  assert.equal(g.useSurvivorAbility('flashbang'), true);
  assert.ok(g.monsters[0].stunUntil > 10);
});

test('50 new security items, 30 new turrets, 30 new traps and 20 new melee weapons are complete', () => {
  const sec = content.SECURITY_KINDS.filter((id) => SHOP_BY_ID[id]?.category === 'security');
  assert.equal(sec.length, 57);
  for (const id of sec) {
    const d = STRUCTURES[id];
    const item = SHOP_BY_ID[id];
    const raw = d.behavior || id;
    const b = raw === 'thermalCamera' ? 'camera' : raw === 'radarSensor' ? 'motionSensor' : raw;
    assert.ok(['camera', 'motionSensor', 'strobeLight', 'alarm'].includes(b), id);
    assert.equal(content.buildCategory(id), 'security', id);
    assert.ok(BUILD_ORDER.includes(id), id);
    assert.ok(d.range > 0 && d.modelKind && item.tier, id);
    if (b === 'strobeLight') assert.ok(d.slow > 0, id);
  }
  const newTurrets = SHOP_ITEMS.filter((it) => it.category === 'turrets');
  const newTraps = SHOP_ITEMS.filter((it) => it.category === 'traps');
  const newMelee = SHOP_ITEMS.filter((it) => it.category === 'weapons');
  assert.equal(newTurrets.length, 57);
  assert.equal(newTraps.length, 57);
  assert.equal(newMelee.length, 47);
  assert.equal(SHOP_ITEMS.filter((it) => it.category === 'guns').length, 20);
  // Every tier exists from common to legendary.
  assert.deepEqual(Object.keys(content.SHOP_TIERS), ['common', 'uncommon', 'rare', 'epic', 'legendary']);
  assert.equal(content.shopTierForCost(500), 'common');
  assert.equal(content.shopTierForCost(2000), 'uncommon');
  assert.equal(content.shopTierForCost(4000), 'rare');
  assert.equal(content.shopTierForCost(50000), 'epic');
  assert.equal(content.shopTierForCost(100000), 'legendary');
});

test('tier perks scale from common to legendary for security, turrets, traps and weapons', () => {
  const s0 = content.tierMods('security', 'common');
  const s1 = content.tierMods('security', 'uncommon');
  const s2 = content.tierMods('security', 'rare');
  const s3 = content.tierMods('security', 'epic');
  const s4 = content.tierMods('security', 'legendary');
  assert.equal(s0.outline, undefined);
  assert.equal(s1.outline, true);
  assert.ok(s1.range > s0.range);
  assert.ok(s2.markBonus > 0);
  assert.ok(s3.markBonus > s2.markBonus && s3.reveal > s2.reveal);
  assert.equal(s4.global, true);
  assert.ok(s4.markBonus > s3.markBonus);
  assert.ok(content.tierPerkInfo('security', 'uncommon').desc.includes('red outline'));
  assert.ok(content.tierPerkInfo('security', 'common').desc.includes('red area'));
  // Guns use the weapon perk table.
  assert.deepEqual(content.tierMods('guns', 'legendary'), content.tierMods('weapons', 'legendary'));
  assert.ok(content.tierMods('weapons', 'legendary').dmg > content.tierMods('weapons', 'common').dmg);
  assert.ok(content.tierMods('weapons', 'legendary').lifesteal > 0);
  for (const cat of ['turrets', 'traps']) {
    let prev = 0;
    for (const tier of content.TIER_ORDER) {
      const m = content.tierMods(cat, tier);
      assert.ok(m.dmg > prev, `${cat} ${tier} damage`);
      prev = m.dmg;
    }
  }
  assert.ok(content.tierMods('turrets', 'legendary').chain > 0);
  assert.ok(content.tierMods('traps', 'legendary').vuln > 0);
  // Each category has its own 5 unique perk names and texts.
  const allPerkNames = [];
  for (const cat of ['weapons', 'turrets', 'traps', 'security']) {
    const list = content.TIER_PERKS[cat];
    assert.equal(list.length, 5, `${cat} perk count`);
    assert.deepEqual(list.map((p) => p.tier), content.TIER_ORDER, `${cat} perk tiers`);
    assert.equal(new Set(list.map((p) => p.name)).size, 5, `${cat} perk names are unique`);
    assert.equal(new Set(list.map((p) => p.desc)).size, 5, `${cat} perk texts are unique`);
    allPerkNames.push(...list.map((p) => p.name));
  }
  assert.equal(new Set(allPerkNames).size, 20, 'every category has its own perk names');
  // Every weapon has a tier, and its in-match perk matches its shop tier.
  for (const w of content.ALL_PLAYER_WEAPONS) {
    assert.ok(content.TIER_ORDER.includes(w.tier), `${w.id} has a tier`);
    const item = w.shopItem ? SHOP_BY_ID[w.shopItem] : null;
    if (item) assert.equal(item.tier, w.tier, `${w.id} tier matches the shop`);
  }
  for (const item of SHOP_ITEMS.filter((it) => ['weapons', 'guns', 'turrets', 'traps', 'security'].includes(it.category))) {
    assert.ok(item.perkName && item.perkDesc, item.id);
    assert.equal(item.perkTierName, item.tierName, item.id);
  }
  // Structures resolve the right tier perk table.
  const mk = (kind) => ({ kind, def: STRUCTURES[kind], _tierPerks: undefined });
  assert.equal(Structure.prototype.tierPerks.call(mk('thermalCamera')).outline, undefined);
  assert.equal(Structure.prototype.tierPerks.call(mk('nightWatchCam')).outline, true);
  assert.equal(Structure.prototype.tierPerks.call(mk('sentinelArray')).global, true);
  assert.ok(Structure.prototype.tierPerks.call(mk('pocketSentry')).dmg > 1);
  // Security marks make monsters take more damage and slow down.
  const target = {
    alive: true, game: { time: 5 }, markedUntil: 0, markBonus: 0, slowFactor: 0, slowUntil: 0,
    applySlow(factor, duration) { this.slowFactor = Math.max(this.slowFactor, factor); this.slowUntil = Math.max(this.slowUntil, this.game.time + duration); }
  };
  Monster.prototype.applyMark.call(target, 0.3, 0.2, 8);
  assert.equal(target.markBonus, 0.3);
  assert.equal(target.markedUntil, 8);
  assert.equal(target.slowFactor, 0.2);
  assert.ok(target.slowUntil > 5);
});

test('legendary melee weapons splatter nearby monsters and heal the player', () => {
  const mk = (x, z) => ({
    alive: true, hp: 1000, maxHp: 1000, x, z, burn: 0,
    takeDamage(d) { this.hp -= d; },
    applyBurn(d) { this.burn += d; }
  });
  const target = mk(0, 2);
  const near = mk(0, 4.35);
  const far = mk(0, 8);
  const player = {
    x: 0, z: 0, facing: 0, hp: 50, maxHp: 100, def: { role: 'Night Porter' }, damageMult: 1,
    weaponDef: { id: 'obsidianCleaver', damage: 3.4, reach: 3.4, tier: 'legendary' }
  };
  const fake = {
    coopGuest: false, save: {}, monsters: [target, near, far], player,
    audio: { play() {} }, emitNoise() {}, shake() {},
    effects: { spawnBurst() {}, tracer() {} }
  };
  Game.prototype.resolvePlayerAttack.call(fake, player);
  assert.ok(target.hp < 1000, 'primary target is hit');
  assert.ok(near.hp < 1000, 'nearby monster takes splash damage');
  assert.equal(far.hp, 1000, 'far monster is not hit');
  assert.ok(near.burn > 0, 'splash applies bleed');
  assert.ok(player.hp > 50, 'lifesteal heals the player');
  // A common weapon has no splash.
  const target2 = mk(0, 2);
  const near2 = mk(0, 4.35);
  const commonPlayer = { ...player, hp: 50, weaponDef: { id: 'pocketKnife', damage: 1.1, reach: 2.3, tier: 'common' } };
  fake.monsters = [target2, near2];
  fake.player = commonPlayer;
  Game.prototype.resolvePlayerAttack.call(fake, commonPlayer);
  assert.ok(target2.hp < 1000);
  assert.equal(near2.hp, 1000, 'common weapon has no splash');
  assert.equal(commonPlayer.hp, 50);
});

test('prep time gets shorter each night down to 3 seconds', async () => {
  const { prepTimeForNight } = await import('../src/core/Game.js');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map((n) => prepTimeForNight(n)), [70, 60, 50, 40, 30, 20, 10, 3, 3, 3]);
  assert.equal(prepTimeForNight(2, 0.75), 45);
  assert.equal(prepTimeForNight(15, 1.25), 3);
});

test('a night is cleared when every real monster is dead and clones do not block it', () => {
  const g = Object.create(Game.prototype);
  g.monsters = [{ alive: false }, { alive: true }];
  assert.equal(g.nightCleared(), false);
  g.monsters = [{ alive: false }, { alive: true, isClone: true }];
  assert.equal(g.nightCleared(), true);
  g.monsters = [{ alive: false }];
  assert.equal(g.nightCleared(), true);
  g.monsters = [];
  assert.equal(g.nightCleared(), false);
});

test('bulk upgrade x10, x100 and MAX spends each level cost and rebuilds once', () => {
  const s = {
    kind: 'bed', level: 1, built: true, dead: false, def: { upgrade: { cash: 10 } }, slot: { x: 0, z: 0 },
    get upgradeCost() { return doublingCost(this.def.upgrade, this.level); },
    upgrade(quiet) { if (this.dead || !this.built) return false; this.level++; s.quietCalls.push(quiet); return true; }
  };
  s.quietCalls = [];
  let rebuilds = 0;
  s.rebuild = () => { rebuilds++; };
  const stats = [];
  const game = {
    coopGuest: false, selectedStructure: s, resources: { cash: 70, scrap: 0, power: 0, gold: 0, research: 0 },
    audio: { play() {} },
    ui: { toast() {}, refreshStructure() {} },
    save: { data: { achievements: { upgrader: true } }, addStat(k, v) { stats.push([k, v]); }, achievement() { return null; } },
    canAfford: Game.prototype.canAfford, spend: Game.prototype.spend, upgradeSelected: Game.prototype.upgradeSelected,
    _checkAchievements() {}, _toastAchievement() {}, showRangeCircle() {}
  };
  game.upgradeSelected('max');
  assert.equal(s.level, 4, '10 + 20 + 40 cash buys three levels');
  assert.equal(game.resources.cash, 0);
  assert.equal(rebuilds, 1, 'bulk upgrade rebuilds the model once');
  assert.deepEqual(stats, [['upgrades', 3]]);
  assert.ok(s.quietCalls.every(Boolean));

  // x10 stops when the next level is too expensive.
  s.level = 1; rebuilds = 0; stats.length = 0;
  game.resources.cash = 20000;
  game.upgradeSelected(10);
  assert.equal(s.level, 11);
  assert.equal(game.resources.cash, 20000 - 10230);
  assert.equal(rebuilds, 1);

  // x100 is capped by what the player can afford.
  s.level = 1; rebuilds = 0; stats.length = 0;
  game.resources.cash = 50;
  game.upgradeSelected(100);
  assert.equal(s.level, 3);
  assert.equal(game.resources.cash, 20);
  assert.equal(rebuilds, 1);

  // No resources: nothing changes.
  s.level = 1; rebuilds = 0; stats.length = 0;
  game.resources.cash = 1;
  game.upgradeSelected(10);
  assert.equal(s.level, 1);
  assert.equal(rebuilds, 0);
});

test('dead monsters leave a body on the floor and real deaths are not removed on a timer', () => {
  const corpses = [];
  const set = [];
  const realTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => { set.push(ms); return 0; };
  try {
    const rig = { anim: '', deadT: 0, setAnim(n) { this.anim = n; } };
    const monster = Object.create(Monster.prototype);
    Object.assign(monster, {
      pinned: false, bleedDps: 0, burnDps: 0, disguised: false, alive: true, state: 'patrol',
      x: 1, z: 2, def: { colors: { glow: '#fff' } }, rig,
      mesh: { parent: { remove() {} }, visible: true, traverse() {} },
      game: {
        effects: { spawnBurst() {}, blood() {} }, audio: { play() {} },
        onMonsterKilled() {}, addCorpse(m) { corpses.push(m); }
      }
    });
    monster.die();
    assert.equal(monster.alive, false);
    assert.equal(rig.anim, 'dead');
    assert.equal(corpses.length, 1);
    assert.equal(set.length, 0, 'real monster bodies stay on the floor');
    assert.ok(monster.mesh.visible);
  } finally {
    globalThis.setTimeout = realTimeout;
  }
});

test('endless runs cap dead bodies so old corpses do not slow the scene', () => {
  const removed = [];
  const game = { endless: true, horde: false, corpses: [] };
  for (let i = 0; i < 30; i++) {
    Game.prototype.addCorpse.call(game, { id: i, mesh: { removeFromParent() { removed.push(i); } } });
  }
  assert.equal(game.corpses.length, 12);
  assert.deepEqual(removed, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  // Horde waves stay at the larger pile of 24 bodies.
  const horde = { endless: false, horde: true, corpses: [] };
  for (let i = 0; i < 30; i++) Game.prototype.addCorpse.call(horde, { id: i, mesh: { removeFromParent() {} } });
  assert.equal(horde.corpses.length, 24);
  // Solo keeps its bodies for the night: only 10 nights, so the pile stays small.
  const solo = { endless: false, horde: false, corpses: [] };
  for (let i = 0; i < 5; i++) Game.prototype.addCorpse.call(solo, { id: i, mesh: { removeFromParent() {} } });
  assert.equal(solo.corpses.length, 5);
});

test('vents are placeable structures capped at two and teleport between rooms', () => {
  assert.ok(STRUCTURES.vent);
  assert.equal(content.buildCategory('vent'), 'structures');
  assert.ok(BUILD_ORDER.includes('vent'));
  assert.ok(BUILD_ORDER.indexOf('vent') < BUILD_ORDER.indexOf('expand'));
  assert.equal(Game.prototype.structureLimit.call({ save: { shopCount: () => 1 } }, 'vent'), 2);
  const roomA = { name: 'Room A', structures: [] };
  const roomB = { name: 'Room B', structures: [] };
  const ventA = { kind: 'vent', built: true, dead: false, room: roomA, slot: { x: 2, z: 2 } };
  const ventB = { kind: 'vent', built: true, dead: false, room: roomB, slot: { x: 9, z: 9 } };
  roomA.structures.push(ventA);
  roomB.structures.push(ventB);
  const p = { x: 2, z: 2, mesh: { position: { set() {} } }, sleeping: false, hidden: false };
  let synced = 0;
  const g = {
    player: p, mode: 'solo',
    world: { rooms: [roomA, roomB], nearestOpen: (x, z) => ({ x, z }) },
    effects: { spawnBurst() {} }, audio: { play() {} }, ui: { toast() {} },
    syncPlayerRoom() { synced++; },
    otherVent: Game.prototype.otherVent, useVent: Game.prototype.useVent
  };
  assert.equal(g.useVent(ventA), true);
  assert.equal(p.x, 9);
  assert.equal(p.z, 9.9);
  assert.equal(synced, 1);
  roomB.structures = [];
  assert.equal(g.useVent(ventA), false, 'one vent cannot teleport');
});

test('hall door lock toggles on owned rooms and blocks movement only while locked', () => {
  const room = { name: 'Room 1', owner: 'player', door: { locked: false, broken: false } };
  let visuals = 0, toasts = 0;
  const g = {
    mode: 'solo', coopGuest: false,
    world: { _doorVisual() { visuals++; } }, audio: { play() {} }, ui: { toast() { toasts++; } },
    activeOwnedRoom: () => room, toggleDoorLock: Game.prototype.toggleDoorLock
  };
  assert.equal(g.toggleDoorLock(), true);
  assert.equal(room.door.locked, true);
  assert.equal(g.toggleDoorLock(), false);
  room.door.broken = true;
  assert.equal(g.toggleDoorLock(), false);
  assert.equal(room.door.locked, false);
  assert.ok(visuals >= 2 && toasts >= 2);
  const w = Object.create(World.prototype);
  w.W = 10;
  w.grid = { solid: new Array(100).fill(0) };
  w.doorMap = new Map([[1 * 10 + 1, room]]);
  room.door.broken = false;
  room.door.locked = true;
  assert.equal(w.collides(4.2, 3, 0.42, false), true, 'locked door blocks the player');
  assert.equal(w.collides(1, 3, 0.42, false), false);
  room.door.locked = false;
  assert.equal(w.collides(4.2, 3, 0.42, false), false, 'unlocked door lets the player pass');
  room.door.locked = true;
  room.door.broken = true;
  assert.equal(w.doorLocked(1, 1), false, 'a broken door cannot stay locked');
});

test('shop sells 10 active abilities including invisibility, steal room and immortality', () => {
  const abilities = SHOP_ITEMS.filter((it) => it.category === 'abilities');
  assert.equal(abilities.length, 10);
  assert.ok(SHOP_CATEGORIES.some((c) => c.id === 'abilities'));
  assert.equal(SHOP_ABILITY_IDS.length, 10);
  for (const id of SKILL_ABILITY_IDS) assert.ok(SURVIVOR_ABILITY_INFO[id] && !SURVIVOR_ABILITY_INFO[id].shopItem);
  for (const id of SHOP_ABILITY_IDS) {
    const info = SURVIVOR_ABILITY_INFO[id];
    assert.ok(info && info.shopItem && info.cooldown > 0, id);
    const item = SHOP_BY_ID[info.shopItem];
    assert.ok(item && item.category === 'abilities' && item.cost > 0, id);
  }
  for (const name of ['Vanish', 'Steal Room', 'Immortality']) {
    assert.ok(abilities.some((it) => it.name === name), name);
  }
});

test('owned shop abilities work in a solo match and invisibility hides the player', () => {
  const owned = new Set(SHOP_ABILITY_IDS.map((id) => SURVIVOR_ABILITY_INFO[id].shopItem));
  const resources = { cash: 0, scrap: 0, power: 0, gold: 0, research: 0 };
  const p = {
    alive: true, x: 0, z: 0, facing: Math.PI / 2, hp: 40, stamina: 50, hunger: 80,
    invisibleUntil: 0, invincibleUntil: 0, berserkUntil: 0,
    heal(n) { this.hp += n; },
    mesh: { position: { set(x, y, z) { p.x = x; p.z = z; } } }
  };
  const monster = {
    alive: true, x: 2, z: 0, hp: 100, stunUntil: 0, applied: [],
    applySlow(f, t) { this.applied.push([f, t]); }, takeDamage(d) { this.hp -= d; }
  };
  const scrap = [{ taken: false, mesh: { visible: true }, x: 1, z: 1, amount: 5 }, { taken: true, amount: 99 }];
  const room = {
    owner: 'player', structures: [{ dead: false, hp: 10, maxHp: 100 }],
    door: { broken: false, hp: 50, maxHp: 100, diamond: false }
  };
  const world = {
    rooms: [room], scrap, nearestOpen: (x, z) => ({ x, z }),
    repairDoor() { room.door.broken = false; }
  };
  let evicted = 0;
  const g = {
    mode: 'solo', coopGuest: false, time: 10, night: 2, resources, survivorAbilityCd: {},
    save: { shopOwned: (id) => owned.has(id) }, skillLevel: () => 0,
    player: p, monsters: [monster], world,
    effects: { spawnBurst() {} }, audio: { play() {} }, ui: { toast() {} },
    addResource(k, v) { resources[k] = (resources[k] || 0) + v; },
    stealRoom() { evicted++; return true; },
    survivorAbilities: Game.prototype.survivorAbilities,
    useSurvivorAbility: Game.prototype.useSurvivorAbility
  };
  assert.equal(g.survivorAbilities().length, 10);
  for (const id of SHOP_ABILITY_IDS) {
    g.survivorAbilityCd = {};
    if (id === 'shockwave') { p.x = 0; p.z = 0; }
    assert.equal(g.useSurvivorAbility(id), true, id);
  }
  assert.equal(p.invisibleUntil, 20);
  assert.equal(p.invincibleUntil, 18);
  assert.equal(p.berserkUntil, 22);
  assert.equal(evicted, 1);
  p.x = 0; p.z = 0; g.survivorAbilityCd = {};
  assert.equal(g.useSurvivorAbility('blink'), true);
  assert.equal(p.x, 9);
  assert.ok(Math.abs(p.z) < 1e-9);
  assert.ok(monster.hp < 100 && monster.stunUntil > 10 && monster.applied.length >= 2);
  assert.ok(resources.cash > 0 && resources.scrap > 0);
  assert.equal(scrap[0].taken, true);
  assert.equal(room.structures[0].hp, 100);
  assert.equal(room.door.hp, 100);
  const ghost = { alive: true, invuln: 0, invincibleUntil: 20, hp: 50, game: { time: 12 } };
  Player.prototype.takeDamage.call(ghost, 25);
  assert.equal(ghost.hp, 50, 'Immortality blocks all damage');
  const visible = { alive: true, invisibleUntil: 0, hp: 100, maxHp: 100, x: 0, z: 0, hidden: false, sleeping: false };
  const hidden = { alive: true, invisibleUntil: 50, hp: 100, maxHp: 100, x: 1, z: 0, hidden: false, sleeping: false };
  const m = { game: { time: 10, allSurvivors: () => [hidden, visible] } };
  assert.equal(Monster.prototype._easiestSurvivor.call(m, null), visible, 'monsters skip an invisible survivor');
});

test('continue snapshot survives a save reload', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    assert.equal(save.data.continueRun, null);
    const snap = { v: 1, opts: { mapId: 'blackwood', mode: 'endless', survivorId: 'mara', difficulty: 'standard' }, night: 4, phase: 'night', timer: 42, rooms: [] };
    save.data.continueRun = snap;
    save.save();
    const again = new SaveManager();
    assert.equal(again.data.continueRun.night, 4);
    assert.equal(again.data.continueRun.opts.mode, 'endless');
    const bad = new SaveManager();
    bad.importJSON(JSON.stringify({ continueRun: { v: 99 } }));
    assert.equal(bad.data.continueRun, null);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('HUD has circular minimap click-to-enlarge, sidebar toasts under health and bulk upgrade buttons', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  const vitals = html.slice(html.indexOf('<div class="vitals">'), html.indexOf('<div class="night-panel">'));
  assert.ok(vitals.includes('id="toasts"'), 'toasts sit in the vitals sidebar under health');
  assert.equal((html.match(/id="toasts"/g) || []).length, 1);
  assert.match(css, /#minimap\s*\{[^}]*border-radius:\s*50%/);
  const gothic = readFileSync(new URL('../src/gothic.css', import.meta.url), 'utf8');
  assert.match(gothic, /#minimap\.map-open\s*\{/);
  assert.ok(ui.includes("$('minimap').classList.toggle('map-open')"));
  assert.match(ui, /this\.upgradeBulk/);
  for (const bulk of ['1', '10', '100', 'max']) assert.ok(html.includes(`data-bulk="${bulk}"`), `bulk ${bulk}`);
});

/* ---------------- ENDLESS: ZOMBIE HORDE ---------------- */
import {
  ZOMBIE_TYPES, ZOMBIE_BOSSES, HORDE_MODE_NAME, HORDE_MODE_DESC, HORDE_PREP_SECONDS, HORDE_MAX_ZOMBIES,
  hordeZombieCount, hordeScale, hordeBossForWave, hordeWaveStatus, pickZombieDefs, convertedZombieDef, zombieDefById
} from '../src/data/horde.js';

test('zombie horde: wave spawn counts are 5, 10, ... and cap at 50 from wave 10 onward', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(hordeZombieCount), [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
  for (const w of [11, 12, 20, 51, 500]) assert.equal(hordeZombieCount(w), HORDE_MAX_ZOMBIES);
  assert.equal(hordeZombieCount(0), 5);
});

test('zombie horde: cumulative +10% health and attack scaling each wave', () => {
  assert.equal(hordeScale(1), 1);
  assert.ok(Math.abs(hordeScale(2) - 1.1) < 1e-9);
  assert.ok(Math.abs(hordeScale(3) - 1.21) < 1e-9);
  assert.ok(Math.abs(hordeScale(4) - 1.331) < 1e-9);
  assert.ok(Math.abs(hordeScale(5) - 1.4641) < 1e-9);
  assert.ok(Math.abs(hordeScale(10) - 2.357947691) < 1e-6);
  assert.ok(hordeScale(20) > hordeScale(10));
});

test('zombie horde: bosses arrive at wave 5, 10, 15, 20 and rotate after wave 20', () => {
  assert.equal(hordeBossForWave(1), null);
  assert.equal(hordeBossForWave(4), null);
  assert.equal(hordeBossForWave(5).id, 'z_brute');
  assert.equal(hordeBossForWave(10).id, 'z_stalker');
  assert.equal(hordeBossForWave(15).id, 'z_abomination');
  assert.equal(hordeBossForWave(20).id, 'z_commander');
  assert.equal(hordeBossForWave(6), null);
  assert.equal(hordeBossForWave(25).id, 'z_brute');
  assert.equal(hordeBossForWave(30).id, 'z_stalker');
  assert.equal(hordeBossForWave(35).id, 'z_abomination');
  assert.equal(hordeBossForWave(40).id, 'z_commander');
  assert.equal(ZOMBIE_BOSSES.length, 4);
  assert.equal(new Set(ZOMBIE_BOSSES.map((b) => b.id)).size, 4);
});

test('zombie horde: 10 visually and statistically distinct zombie variants', () => {
  assert.equal(ZOMBIE_TYPES.length, 10);
  assert.equal(new Set(ZOMBIE_TYPES.map((z) => z.id)).size, 10);
  assert.equal(new Set(ZOMBIE_TYPES.map((z) => z.zombieKind)).size, 10);
  assert.equal(new Set(ZOMBIE_TYPES.map((z) => z.colors.body)).size, 10);
  assert.equal(new Set(ZOMBIE_TYPES.map((z) => z.colors.shirt)).size, 10);
  for (const z of ZOMBIE_TYPES) {
    assert.equal(z.kind, 'zombie');
    assert.ok(z.stats.hp > 0 && z.stats.damage > 0 && z.stats.doorDamage > 0 && z.stats.speed > 0);
    assert.ok(z.name.length > 3);
    assert.ok(Array.isArray(z.abilities) && z.abilities.length === 0);
  }
  // every wave mixes several looks
  for (const w of [1, 2, 5, 11]) {
    const defs = pickZombieDefs(w, hordeZombieCount(w));
    assert.equal(defs.length, hordeZombieCount(w));
    assert.ok(new Set(defs.map((d) => d.id)).size >= 5);
  }
  const w2 = pickZombieDefs(2, 10);
  assert.equal(new Set(w2.map((d) => d.id)).size, 10);
});

test('zombie horde: bosses use their own base stats and converted NPCs keep identity without counting as wave spawns', () => {
  const brute = zombieDefById('z_brute');
  const abom = zombieDefById('z_abomination');
  assert.ok(brute.stats.hp >= 800 && brute.stats.damage >= 25 && brute.stats.speed <= 2);
  assert.ok(abom.stats.hp > brute.stats.hp && abom.stats.damage > brute.stats.damage);
  const def = convertedZombieDef({ id: 'mara', name: 'Mara' }, hordeScale(3));
  assert.equal(def.name, 'Mara Turned');
  assert.equal(def.zombieKind, 'converted');
  assert.equal(def.survivorId, 'mara');
  assert.equal(def.stats.hp, Math.round(110 * 1.21));
  assert.equal(def.stats.damage, Math.round(15 * 1.21));
  const status = hordeWaveStatus([
    { alive: true, waveTag: 2, isZombie: true },
    { alive: true, waveTag: 2, isZombie: true, isBoss: true },
    { alive: true, waveTag: 2, isZombie: false },
    { alive: true, waveTag: 0, isZombie: true, isConverted: true },
    { alive: false, waveTag: 2, isZombie: true }
  ], 2);
  assert.deepEqual(status, { zombies: 1, bosses: 1, originals: 1, total: 3 });
  assert.equal(HORDE_PREP_SECONDS, 10);
  assert.equal(HORDE_MODE_NAME, 'ENDLESS: ZOMBIE HORDE');
  assert.ok(HORDE_MODE_DESC.startsWith('Survive endless escalating zombie hordes'));
});

test('zombie horde: mode select, HUD panel and horde audio are wired into the game', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const game = readFileSync(new URL('../src/core/Game.js', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  const audio = readFileSync(new URL('../src/systems/Audio.js', import.meta.url), 'utf8');
  const monster = readFileSync(new URL('../src/entities/Monster.js', import.meta.url), 'utf8');
  assert.ok(html.includes('data-mode="horde"') && html.includes('ENDLESS: ZOMBIE HORDE'));
  assert.ok(html.includes('id="horde-hud"') && html.includes('horde-prep-count') && html.includes('horde-mult'));
  assert.ok(html.includes('data-mode="endless"'), 'original Endless mode stays available');
  assert.ok(game.includes('_updateHorde') && game.includes('_spawnHordeWave') && game.includes('_convertFallenNpc') && game.includes('endHordeWave'));
  assert.ok(ui.includes('refreshHordeHud') && ui.includes('HORDE_MODE_DESC'));
  for (const s of ['zombieGroan', 'zombieBite', 'zombieDeath', 'zombieTurn', 'bossRoar', 'bossSlam', 'bossSummon']) assert.ok(audio.includes(`case '${s}'`));
  assert.ok(monster.includes('_zombieDecide') && monster.includes('_bossSlam') && monster.includes('_updateBossAbilities'));
});

test('radial action menu holds the remaining HUD actions while USE, ATTACK, the joystick and the minimap stay visible', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/gothic.css', import.meta.url), 'utf8');
  // One round hub, one wheel, and a click-outside backdrop.
  assert.ok(html.includes('id="radial-hub"') && html.includes('id="radial-wheel"') && html.includes('id="radial-backdrop"'));
  // The permanent controls stay on the screen, and the minimap shows small on the HUD.
  assert.ok(html.includes('id="btn-attack"') && html.includes('id="joystick"') && html.includes('id="stick"'));
  assert.ok(html.includes('class="act" id="btn-interact"'), 'USE button is on screen with ATTACK');
  assert.match(css, /#minimap\s*\{[^}]*display:\s*block/);
  // Every remaining HUD button still exists as the hidden event source, so no feature is lost.
  const sources = html.slice(html.indexOf('id="action-sources"'));
  for (const id of ['btn-build', 'btn-evolve', 'btn-genie', 'btn-hide', 'abilities', 'door-widget', 'btn-repair-door', 'btn-lock-door', 'btn-mute-hud', 'btn-pause', 'btn-fullscreen']) {
    assert.ok(sources.includes(`id="${id}"`), `missing action source #${id}`);
  }
  assert.ok(!sources.includes('id="btn-interact"'), 'USE stays on screen, not in the wheel sources');
  assert.ok(html.includes('class="act" id="btn-attack"'), 'ATTACK button is unchanged in size and style');
  // The wheel reuses the old callbacks and auto-closes on select and on outside taps.
  for (const call of ["$('btn-build')?.click()", "$('btn-hide')?.click()", "$('btn-evolve')?.click()", "$('btn-genie')?.click()", "$('btn-repair-door')?.click()", "$('btn-lock-door')?.click()", "$('btn-pause')?.click()", "$('btn-fullscreen')?.click()", "$('btn-mute-hud')?.click()"]) {
    assert.ok(ui.includes(call), `radial menu must call ${call}`);
  }
  assert.ok(!ui.includes("{ key: 'use'"), 'USE is not repeated in the wheel');
  assert.ok(ui.includes('closeRadial()') && ui.includes("classList.toggle('map-open')"));
  assert.ok(ui.includes('radialBackdrop?.addEventListener(\'pointerdown\''));
  assert.ok(ui.includes('this.game.useSurvivorAbility(name)') && ui.includes('this.game.useMonsterAbility(name)'));
  // Opening the wheel never pauses the game.
  const openBody = ui.slice(ui.indexOf('openRadial() {'), ui.indexOf('closeRadial() {'));
  assert.ok(!openBody.includes('setPaused') && !openBody.includes('paused = true'));
  // No new gameplay actions: the wheel only lists existing controls.
  assert.ok(!ui.includes('RADIAL_INVENTORY') && !ui.includes('radial-shop'));
  // Visual rules exist and the old floating HUD buttons are hidden inside the wheel.
  for (const rule of ['.radial-sources', '.radial-menu', '.radial-hub', '.radial-item', '.radial-backdrop', '.radial-slot.radial-hidden']) assert.ok(css.includes(rule));
});

test('gladiator waves follow 1, 1, 1, 1, 2, 2, 2, 2, 2, 3 and keep 3 in endless', () => {
  for (const variant of ['standard', 'endless']) {
    assert.deepEqual([1, 2, 3, 4].map((w) => gladiatorWaveCount(w, variant)), [1, 1, 1, 1]);
    assert.deepEqual([5, 6, 7, 8, 9].map((w) => gladiatorWaveCount(w, variant)), [2, 2, 2, 2, 2]);
    assert.deepEqual([10, 11, 25, 50, 99].map((w) => gladiatorWaveCount(w, variant)), [3, 3, 3, 3, 3]);
  }
  assert.equal(STANDARD_MAX_WAVES, 20);
  // Scaling rises every wave and accelerates after wave 10.
  const a = gladiatorWaveScale(5), b = gladiatorWaveScale(10), c = gladiatorWaveScale(20);
  assert.ok(b.hp > a.hp && c.hp > b.hp);
  assert.ok(b.damage > a.damage && c.damage > b.damage);
  assert.ok(c.armor > a.armor && c.armor <= 0.42);
  assert.ok(gladiatorWaveReward(10, 'standard').cash > gladiatorWaveReward(1, 'standard').cash);
  assert.ok(gladiatorWaveReward(10, 'standard').research > gladiatorWaveReward(9, 'standard').research);
  assert.ok(gladiatorWaveReward(5).milestone && !gladiatorWaveReward(4).milestone);
  assert.ok(gladiatorKillReward(5).cash > gladiatorKillReward(1).cash);
  const defs = pickGladiatorDefs(10, 3, 'standard');
  assert.equal(defs.length, 3);
  assert.ok(defs.some((d) => d.style === 'ranged'), 'wave 10 includes a ranged enemy');
  assert.equal(new Set(defs.map((d) => d.id)).size, 3, 'wave 10 picks three different enemies');
  assert.equal(pickGladiatorDefs(1, 1, 'standard').length, 1);
});

test('gladiator room tiers add visible build space, storage and production', () => {
  assert.equal(GLADIATOR_ROOM_LEVELS.length, 4);
  assert.deepEqual(GLADIATOR_STRUCTURES, ['healthStation', 'oreMiningStation', 'generator', 'researchStation', 'academy']);
  let prevSlots = 0, prevStorage = 0, prevEff = 0;
  for (const r of GLADIATOR_ROOM_LEVELS) {
    assert.ok(r.slots.length > prevSlots, 'more slots each tier');
    assert.ok(r.storage > prevStorage, 'more storage each tier');
    assert.ok(r.efficiency > prevEff, 'more production each tier');
    // Existing slot objects never move: every earlier coordinate stays the same.
    for (let i = 0; i < prevSlots; i++) assert.deepEqual(r.slots[i], GLADIATOR_ROOM_LEVELS[r.level - 1].slots[i]);
    prevSlots = r.slots.length; prevStorage = r.storage; prevEff = r.efficiency;
  }
  assert.ok(gladiatorRoomCost(0).cash > 0 && gladiatorRoomCost(0).ore > 0);
  assert.equal(gladiatorRoomCost(3), null);
  assert.equal(gladiatorRoomDef(99).level, 3);
  // Unlock path: base stations at level 0, Research Station at 1, Academy at 2.
  assert.equal(gladiatorCanBuild('healthStation', 0), true);
  assert.equal(gladiatorCanBuild('oreMiningStation', 0), true);
  assert.equal(gladiatorCanBuild('generator', 0), true);
  assert.equal(gladiatorCanBuild('researchStation', 0), false);
  assert.equal(gladiatorCanBuild('researchStation', 1), true);
  assert.equal(gladiatorCanBuild('academy', 0), false);
  assert.equal(gladiatorCanBuild('academy', 1), false);
  assert.equal(gladiatorCanBuild('academy', 2), true);
  assert.equal(gladiatorCanBuild('researchStation', 3), true, 'unlocks stay open after more expansions');
  assert.equal(gladiatorCanBuild('academy', 3), true, 'academy stays open after more expansions');
  assert.equal(gladiatorCanBuild('turret', 3), false);
  assert.ok(gladiatorStructureLock('academy', 0));
  assert.equal(gladiatorStructureLock('academy', 2), null);
  // New structures are real, fully upgradeable structures with scrap-free costs.
  for (const id of ['healthStation', 'oreMiningStation', 'academy']) {
    const def = STRUCTURES[id];
    assert.ok(def && def.cost.cash > 0 && def.upgrade.cash > 0, id);
    assert.equal(def.cost.scrap || 0, 0, id);
    assert.equal(def.upgrade.scrap || 0, 0, id);
    assert.ok(BUILD_ORDER.includes(id), id);
    assert.equal(content.buildCategory(id), 'structures');
  }
  // Arena rooms sit on opposite sides of a large circular arena.
  assert.ok(ARENA.radius >= 20);
  assert.equal(GLADIATOR_ROOM_LEVELS[0].maxX < ARENA.centerX - ARENA.radius + 5, true);
  assert.ok(GLADIATOR_ROOM_LEVELS[0].minX < ARENA.centerX && GLADIATOR_ROOM_LEVELS[0].maxX < ARENA.centerX);
  assert.ok(ARENA.enemyMinX > ARENA.centerX);
  assert.equal(gladiatorEnemyRoomTier(1), 1);
  assert.equal(gladiatorEnemyRoomTier(6), 2);
  assert.equal(gladiatorEnemyRoomTier(20), 4);
  assert.equal(gladiatorEnemyRoomTier(999), 4);
});

test('gladiator starting cash adds 25% of bank savings without draining them', () => {
  let carried = 0, drainCalls = 0;
  const save = {
    carryCurrency() { return { cash: carried, scrap: 500, power: 50, gold: 5, pct: 0.5, drain() { drainCalls++; } }; },
    drain() { drainCalls++; }
  };
  const base = gladiatorStartBonus(save);
  assert.equal(base.base, 500);
  assert.equal(base.total, 500);
  carried = 8000;
  const b = gladiatorStartBonus(save);
  assert.equal(b.bank, 8000);
  assert.equal(b.bankBonus, 2000);
  assert.equal(b.total, 2500);
  assert.equal(drainCalls, 0, 'starting bonus must not drain the bank');
  assert.ok(b.note.includes('500 base') && b.note.includes('2000 bank bonus'));
  carried = 100000;
  assert.equal(gladiatorStartBonus(save).bankBonus, 5000, 'bank bonus caps at 5000');
});

test('Academy upgrades double in cost, are run-only and reset on a new run', () => {
  assert.deepEqual(ACADEMY_UPGRADES.map((u) => u.id), ['health', 'armor', 'weaponDamage', 'fireRate', 'weaponRange']);
  for (const u of ACADEMY_UPGRADES) {
    assert.equal(u.maxLevel, Infinity, `${u.id} has no level cap`);
    for (let lv = 0; lv < 12; lv++) {
      assert.equal(Big.from(academyCost(u.id, lv + 1)).cmp(Big.from(academyCost(u.id, lv)).mulNum(2)), 0, `${u.id} cost doubles each level`);
    }
  }
  assert.deepEqual(sanitizeAcademy({ health: 999, armor: -3, nope: 5 }), { health: 999, armor: 0, weaponDamage: 0, fireRate: 0, weaponRange: 0 });
  // Academy structure upgrades double in cost and passive research like other structures.
  assert.deepEqual(doublingCost(STRUCTURES.academy.upgrade, 1), { cash: 320 });
  assert.deepEqual(doublingCost(STRUCTURES.academy.upgrade, 2), { cash: 640 });
  const fake = { def: STRUCTURES.academy, level: 1 };
  const baseRate = Structure.prototype.academyResearchAt.call(fake, 1);
  assert.ok(baseRate > 0);
  assert.equal(Structure.prototype.academyResearchAt.call(fake, 2), baseRate * 2);
  assert.equal(Structure.prototype.academyResearchAt.call(fake, 3), baseRate * 4);
  assert.match(STRUCTURES.academy.desc, /run-only/i);
  assert.match(STRUCTURES.academy.desc, /double/i);

  const run = { academyLevels: sanitizeAcademy({}), research: 0 };
  assert.equal(academyLevel(run, 'health'), 0);
  assert.ok(academyLock(run, 'armor'), 'armor needs health LV 2');
  assert.ok(academyLock(run, 'fireRate'), 'fire rate needs weapon damage LV 2');
  assert.ok(academyLock(run, 'weaponRange'), 'range needs fire rate LV 2');
  assert.equal(canBuyAcademyUpgrade(run, 'health'), false, 'no run research yet');
  assert.equal(buyAcademyUpgrade(run, 'health'), false);
  assert.equal(run.research, 0, 'cannot overspend run research');
  run.research = 500;
  const cost = academyCost('health', 0);
  assert.equal(buyAcademyUpgrade(run, 'health'), true);
  assert.equal(academyLevel(run, 'health'), 1);
  assert.equal(run.research, 500 - cost);
  assert.equal(buyAcademyUpgrade(run, 'armor'), false, 'armor still locked at health LV 1');
  assert.equal(academyLevel(run, 'armor'), 0);
  run.research = 100000;
  assert.equal(buyAcademyUpgrade(run, 'health'), true);
  assert.equal(academyLevel(run, 'health'), 2);
  assert.equal(buyAcademyUpgrade(run, 'armor'), true);
  assert.equal(academyLevel(run, 'armor'), 1);
  assert.equal(buyAcademyUpgrade(run, 'weaponDamage'), true);
  assert.equal(buyAcademyUpgrade(run, 'weaponDamage'), true);
  assert.equal(buyAcademyUpgrade(run, 'fireRate'), true);
  assert.equal(academyLevel(run, 'fireRate'), 1);
  run.research = 1e13;
  for (let i = 0; i < 30; i++) assert.equal(buyAcademyUpgrade(run, 'health'), true);
  assert.equal(academyLevel(run, 'health'), 32, 'academy levels keep stacking past the old cap');
  const bonus = academyBonuses(run);
  assert.ok(bonus.maxHpBonus > 150, 'academy health bonus keeps growing');
  assert.ok(bonus.armorBonus >= 0.03);
  assert.ok(bonus.damageMult > 1 && bonus.fireRateMult > 1 && bonus.rangeMult >= 1);
  assert.ok(bonus.armorBonus < ACADEMY_ARMOR_CAP, 'armor stays below the hard cap');
  assert.ok(FIRE_RATE_MIN_FACTOR > 0.5 && FIRE_RATE_MIN_SECONDS >= 0.1, 'fire rate limits exist');

  // A new run starts with no Academy levels or bonuses.
  const nextRun = { academyLevels: sanitizeAcademy({}), research: 0 };
  assert.equal(academyLevel(nextRun, 'health'), 0);
  assert.equal(academyBonuses(nextRun).maxHpBonus, 0);

  // SaveManager never stores Academy levels; profile research stays separate.
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.data.currency.research = 500;
    save.save();
    const again = new SaveManager();
    assert.equal(again.data.academy, undefined);
    assert.equal(again.academyLevel, undefined);
    assert.equal(again.research, 500);
    assert.equal(again.data.gladiator.highestWave, 0);
    assert.deepEqual(again.data.gladiator.records.standard, { bestWave: 0, kills: 0, cashEarned: 0, runs: 0, wins: 0 });
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('Prestige 3 Academy base stats stack each run and each run can buy again', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    // Run 1 at Prestige 3: buy health LV 3 and armor LV 1 in the run.
    const save = new SaveManager();
    save.data.prestige = sanitizePrestige({ level: 3, abilities: {} });
    const game = {
      mode: 'solo', coopGuest: false, save, academyLevels: sanitizeAcademy({ health: 3, armor: 1 }),
      academyBase: sanitizeAcademyBase({}), _academyKept: false,
      keepAcademyBase: Game.prototype.keepAcademyBase
    };
    assert.equal(game.keepAcademyBase(), 4);
    assert.equal(academyBaseLevel(save.data, 'health'), 3);
    assert.equal(academyBaseLevel(save.data, 'armor'), 1);
    assert.equal(game.keepAcademyBase(), 0, 'levels are kept only once per run');

    // Base survives a reload at Prestige 3.
    save.save();
    const reload = new SaveManager();
    assert.equal(academyBaseLevel(reload.data, 'health'), 3);
    assert.equal(academyBaseLevel(reload.data, 'armor'), 1);

    // Run 2 starts with fresh run levels, can buy Academy again, and stacks on the base.
    const run2 = { academyLevels: sanitizeAcademy({}), academyBase: reload.data.academyBase, research: 0 };
    assert.equal(academyLevel(run2, 'health'), 0, 'run levels reset');
    assert.ok(academyLock(run2, 'armor'), 'prerequisites are bought again each run');
    run2.research = 100000;
    assert.equal(buyAcademyUpgrade(run2, 'health'), true);
    const stacked = academyBonuses(run2);
    assert.equal(stacked.maxHpBonus, (3 + 1) * 15, 'base and new run level add together');
    assert.equal(stacked.baseTotalLevel, 4);
    assert.equal(stacked.runTotalLevel, 1);

    const merged = mergeAcademyBase(reload.data.academyBase, { health: 1 });
    assert.equal(merged.added, 1);
    assert.equal(academyBaseLevel({ academyBase: merged.base }, 'health'), 4);

    // Below Prestige 3 the base is not kept and not loaded.
    const lowSave = new SaveManager();
    lowSave.data.prestige = sanitizePrestige({ level: 2, abilities: {} });
    const lowGame = {
      mode: 'solo', coopGuest: false, save: lowSave, academyLevels: sanitizeAcademy({ health: 2 }),
      _academyKept: false, keepAcademyBase: Game.prototype.keepAcademyBase
    };
    assert.equal(lowGame.keepAcademyBase(), 0);
    assert.equal(academyBaseLevel(lowSave.data, 'health'), 3, 'run levels are not added below Prestige 3');
    lowSave.data.academyBase = sanitizeAcademyBase({ health: 5 });
    lowSave.save();
    const lowReload = new SaveManager();
    assert.equal(academyBaseLevel(lowReload.data, 'health'), 0, 'base is dropped below Prestige 3');

    // Prestige keeps the base.
    reload.data.currency.research = PRESTIGE_COST;
    assert.equal(reload.canPrestige(), true);
    reload.prestige();
    assert.equal(reload.prestigeLevel, 4);
    assert.equal(academyBaseLevel(reload.data, 'health'), 3, 'base survives later prestige');
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('run research keeps 10% and echoes are 10% of run XP', () => {
  assert.equal(ACADEMY_KEEP_PRESTIGE, 3);
  assert.equal(RESEARCH_FULL_KEEP_PRESTIGE, 6);
  assert.equal(runResearchKeep(5), 0.1);
  assert.equal(runResearchKeep(6), 1);
  assert.equal(runResearchBanked(0), 0);
  assert.equal(runResearchBanked(9.9), 0);
  assert.equal(runResearchBanked(10), 1);
  assert.equal(runResearchBanked(527.8), 52);
  assert.equal(runResearchBanked(527.8, 5), 52);
  assert.equal(runResearchBanked(527.8, 6), 527);
  const game = readFileSync(new URL('../src/core/Game.js', import.meta.url), 'utf8');
  assert.match(game, /const ECHO_XP_SHARE = 0\.10;/);
  assert.ok(!/Math\.round\(xp \* 0\.25\)/.test(game), 'old 25% echo payout is gone');
});

test('gladiator and Academy UI are wired into the page and source', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
  const game = readFileSync(new URL('../src/core/Game.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/gothic.css', import.meta.url), 'utf8');
  for (const needle of ['data-mode="gladiator"', 'data-mode="gladiator-endless"', 'id="gladiator-hud"', 'id="academy-screen"', 'id="res-ore"', 'id="btn-struct-academy"']) {
    assert.ok(html.includes(needle), `index.html missing ${needle}`);
  }
  assert.ok(!html.includes('id="btn-academy"'), 'Academy must not be on the main menu');
  assert.ok(!ui.includes("$('btn-academy')"), 'UI must not bind a main-menu Academy button');
  for (const needle of ['openAcademy()', 'renderAcademy()', 'confirmAcademyUpgrade()', 'refreshGladiatorHud(st)', '_addGladiatorExpandCard', 'gladiatorStructureLock']) {
    assert.ok(ui.includes(needle), `UI.js missing ${needle}`);
  }
  for (const needle of ['new ArenaWorld', 'new GladiatorFighter', 'expandGladiatorRoom()', '_updateGladiator(dt)', '_startGladiatorWave()', '_endGladiatorWave()', 'applyAcademyToPlayer()', 'buyAcademyUpgrade(', '_saveGladiatorProgress()']) {
    assert.ok(game.includes(needle), `Game.js missing ${needle}`);
  }
  assert.ok(css.includes('.academy-card') && css.includes('.gladiator-hud'));
  // Gladiator mode does not overwrite regular map selection, and expand stays last in build order.
  assert.ok(game.includes('if (!this.gladiator) this.save.select'));
  assert.equal(BUILD_ORDER[BUILD_ORDER.length - 1], 'expand');
});

test('restored Solo and raid structures can be found by taps', () => {
  const makeRoom = (name) => ({
    name, owner: 'player', ownerIsPlayer: true, ownerDead: false, trait: '',
    structures: [], expandLevel: 0, expanded: false,
    door: { side: 'north', level: 1, bonus: 1, diamond: false, maxHp: 100, hp: 100, broken: false, locked: false },
    slots: [{ x: 54, z: 54, structure: null }, { x: 57, z: 54, structure: null }]
  });
  const makeGame = (rooms, extra = {}) => ({
    mode: 'solo', coopGuest: false,
    world: { rooms, refreshDoor() {}, _doorVisual() {}, _doorShieldVisual() {}, addAdjoiningDoor() {}, start: { x: 0, z: 0 } },
    player: { x: 0, z: 0, facing: 0, hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, hunger: 100 },
    resources: { cash: 0, scrap: 0, power: 0, research: 0, gold: 0, ore: 0 },
    matchStats: {}, blood: 0, genieUses: 0, night: 1, maxNights: 10, time: 0, horde: false,
    phase: 'prep', timer: 0, phaseLen: 1, survivorAbilityCd: {}, wayneDiamondUnlocked: false,
    scene: { add() {} }, structures: [], tempObjects: [], quality: { shadows: false },
    expandRoom() {}, startNight() {}, applyWayneDiamond() {}, syncPlayerRoom() {},
    survivorAbilities() { return []; },
    ui: { toast() {}, initMinimap() {}, setAbilities() {} },
    ...extra
  });
  // Same lookup as handleTap: start at a mesh and walk up the parents.
  const tapTarget = (st) => {
    let mesh = null;
    st.group.traverse((o) => { if (!mesh && o.isMesh) mesh = o; });
    let o = mesh;
    while (o && !o.userData.structure) o = o.parent;
    return o?.userData?.structure || null;
  };

  // Solo continue: a saved bed and Academy come back from the snapshot.
  const room = makeRoom('Dorm');
  const solo = makeGame([room], { save: { data: { raidLayout: null } } });
  const ok = Game.prototype.restoreContinue.call(solo, {
    rooms: [{ i: 0, structures: [{ kind: 'bed', slot: 0, level: 1, built: true }, { kind: 'academy', slot: 1, level: 1, built: true }], door: {} }],
    playerRoomIndex: 0, player: {}, resources: {}, phase: 'prep', night: 5, timer: 1
  });
  assert.equal(ok, true);
  assert.equal(room.structures.length, 2);
  for (const st of room.structures) {
    assert.equal(st.group.userData.structure, st, `restored ${st.kind} must be tappable`);
    assert.equal(tapTarget(st), st, `a tap on a ${st.kind} mesh must find the structure`);
  }

  // A saved Toggle Switch comes back ON and restores the Diamond Doors on load.
  const switchRoom = makeRoom('Switch room');
  const swGame = makeGame([switchRoom], {
    save: { data: { raidLayout: null } },
    hasActiveDiamondSwitch: Game.prototype.hasActiveDiamondSwitch,
    diamondDoorActive: Game.prototype.diamondDoorActive,
    refreshDiamondDoors: Game.prototype.refreshDiamondDoors
  });
  const okSwitch = Game.prototype.restoreContinue.call(swGame, {
    rooms: [{ i: 0, structures: [{ kind: 'diamondSwitch', slot: 1, level: 1, built: true, on: true }], door: {} }],
    playerRoomIndex: 0, player: {}, resources: {}, phase: 'prep', night: 5, timer: 1
  });
  assert.equal(okSwitch, true);
  const restoredSwitch = switchRoom.structures.find((s) => s.kind === 'diamondSwitch');
  assert.ok(restoredSwitch && restoredSwitch.on === true, 'saved Toggle Switch stays ON after continue');
  assert.equal(switchRoom.door.diamond, true, 'Diamond Doors come back with the saved switch');

  // Raid layout: bot-room structures are restored too and must stay tappable.
  const raidRoom = makeRoom('Kitchen');
  const raid = makeGame([raidRoom], { save: { data: { raidLayout: { rooms: [{ name: 'Kitchen', trait: '', door: { level: 2 }, expanded: false, expandLevel: 0, structures: [{ kind: 'bed', slot: 0, level: 2, built: true }] }] } } } });
  Game.prototype.restoreRaidLayout.call(raid);
  assert.equal(raidRoom.structures.length, 1);
  const rs = raidRoom.structures[0];
  assert.equal(rs.group.userData.structure, rs, 'restored raid structure must be tappable');
  assert.equal(tapTarget(rs), rs, 'a tap on a raid structure mesh must find the structure');
});

test('prestige costs 10 trillion research and gives +10% per level (Wayne -10%)', () => {
  assert.equal(PRESTIGE_COST, 10_000_000_000_000);
  assert.equal(PRESTIGE_MYTHIC_SETS.length, 5);
  for (const set of PRESTIGE_MYTHIC_SETS) {
    assert.equal(set.ability.rarity, 'mythic');
    assert.equal(set.weapon.rarity, 'mythic');
    assert.equal(set.turret.rarity, 'mythic');
    assert.equal(set.ability.mythic, true);
    assert.ok(set.ability.desc.length > 20 && set.weapon.desc.length > 20 && set.turret.desc.length > 20);
  }
  assert.equal(sanitizePrestige({ level: -4 }).level, 0);
  assert.equal(sanitizePrestige({ level: 3, abilities: { adrenaline: { duration: 99, cooldown: -2 } } }).abilities.adrenaline.duration, PRESTIGE_ABILITY_MAX);
  assert.equal(sanitizePrestige({ level: 3, abilities: { adrenaline: { duration: 99, cooldown: -2 } } }).abilities.adrenaline.cooldown, 0);

  const p0 = { data: { prestige: { level: 0, abilities: {} } } };
  const p1 = { data: { prestige: { level: 1, abilities: {} } } };
  const p2 = { data: { prestige: { level: 2, abilities: {} } } };
  assert.equal(prestigeShopMult(p0), 1);
  assert.ok(Math.abs(prestigeShopMult(p1) - 1.1) < 1e-9);
  assert.ok(Math.abs(prestigeShopMult(p2) - 1.2) < 1e-9);
  assert.ok(Math.abs(prestigeCharMult(p1, 'mara') - 1.1) < 1e-9);
  assert.ok(Math.abs(prestigeCharMult(p1, 'wayne') - 0.9) < 1e-9);
  assert.ok(Math.abs(prestigeCharMult(p2, 'wayne') - 0.8) < 1e-9);
  assert.equal(prestigeCharMult({ data: { prestige: { level: 99 } } }, 'wayne'), 0.1);

  const mastered = { data: { prestige: { level: 1, abilities: { adrenaline: { duration: 2, cooldown: 4 } } } } };
  assert.ok(Math.abs(prestigeDurationMult(mastered, 'adrenaline') - 1.2) < 1e-9);
  assert.ok(Math.abs(prestigeCooldownMult(mastered, 'adrenaline') - 0.8) < 1e-9);
  assert.equal(prestigeUpgradeCost(0), 1200);
  assert.ok(prestigeUpgradeCost(4) > prestigeUpgradeCost(0));
  assert.equal(mythicSetForPrestige(1).ability.id, 'mythicSoulNova');
  assert.equal(mythicSetForPrestige(6).ascendant, true);
});

test('prestige resets all normal progress, keeps prestige mastery, and unlocks mythic rewards', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    assert.equal(save.prestigeLevel, 0);
    assert.equal(save.canPrestige(), false);
    assert.equal(save.prestige(), false);
    const relay = content.ALL_PLAYER_WEAPONS.find((w) => w.id === 'mythicSoulReaver');
    assert.equal(save.weaponOwned(relay), false);

    save.addResearch(PRESTIGE_COST + 100000);
    save.addEchoes(1000000);
    assert.equal(save.upgradeSkill('vitality'), true);
    assert.equal(save.buyShopItem('sledge'), true);
    save.data.selected.weapon = 'sledge';
    save.data.selected.survivor = 'ellis';
    save.addStat('matches', 7);
    save.data.stats.bestEndless = 8;
    save.data.achievements.killer = Date.now();
    save.data.continueRun = { v: 1, opts: { mapId: 'blackwood' } };
    save.setLastRun({ cash: 9999, scrap: 100, power: 100, gold: 10 });
    assert.equal(save.canPrestige(), true);
    assert.equal(save.prestige(), true);
    assert.equal(save.prestigeLevel, 1);
    assert.equal(save.research, 0);
    assert.equal(save.echoes, 0);
    assert.deepEqual(save.data.shop.owned, []);
    assert.equal(save.skillLevel('vitality'), 0);
    assert.equal(save.data.selected.weapon, 'pipe');
    assert.equal(save.data.selected.survivor, 'mara');
    assert.equal(save.stats.matches, 0);
    assert.equal(save.stats.bestEndless, 0, 'normal stats reset');
    assert.ok(save.data.achievements.killer, 'achievements stay');
    assert.equal(save.data.badgeStats.matches, 7, 'badge progress stays');
    assert.equal(save.data.badgeStats.bestEndless, 8);
    assert.equal(save.badgeStats().matches, 7);
    assert.equal(save.badgeStats().bestEndless, 8);
    save.addStat('matches', 2);
    save.data.stats.bestEndless = 4;
    assert.equal(save.badgeStats().matches, 9, 'new stats add to kept badge progress');
    assert.equal(save.badgeStats().bestEndless, 8, 'best Endless stays the higher value');
    assert.equal(save.data.continueRun, null);
    assert.equal(save.data.lastRun.cash, 0);
    assert.equal(save.weaponOwned(relay), true);
    assert.equal(content.ALL_PLAYER_WEAPONS.find((w) => w.id === 'mythicNebulaRepeater') && save.weaponOwned(content.ALL_PLAYER_WEAPONS.find((w) => w.id === 'mythicNebulaRepeater')), false);
    assert.equal(save.data.settings.music, 0.55, 'settings stay');

    // Mastery upgrades cost echoes, persist, and improve duration and cooldown.
    save.addEchoes(prestigeUpgradeCost(0) * 6);
    assert.equal(save.buyPrestigeAbilityUpgrade('adrenaline', 'duration'), true);
    assert.equal(save.buyPrestigeAbilityUpgrade('adrenaline', 'cooldown'), true);
    assert.equal(save.prestigeAbilityLevel('adrenaline', 'duration'), 1);
    assert.equal(save.prestigeAbilityLevel('adrenaline', 'cooldown'), 1);
    assert.ok(Math.abs(prestigeDurationMult(save, 'adrenaline') - 1.1) < 1e-9);
    assert.ok(Math.abs(prestigeCooldownMult(save, 'adrenaline') - 0.95) < 1e-9);
    assert.equal(save.buyPrestigeAbilityUpgrade('adrenaline', 'duration'), true);

    // Second prestige: normal progress resets again, mastery and both mythic sets stay.
    save.addEchoes(5000);
    assert.equal(save.buyShopItem('sledge'), true);
    save.addResearch(PRESTIGE_COST + 100000);
    assert.equal(save.upgradeSkill('strength'), true);
    save.data.selected.weapon = 'mythicSoulReaver';
    save.data.selected.weapon = 'sledge';
    save.addStat('kills', 42);
    assert.equal(save.prestige(), true);
    assert.equal(save.prestigeLevel, 2);
    assert.equal(save.prestigeAbilityLevel('adrenaline', 'duration'), 2);
    assert.equal(save.prestigeAbilityLevel('adrenaline', 'cooldown'), 1);
    assert.equal(save.data.selected.weapon, 'pipe');
    assert.equal(save.shopOwned('sledge'), false);
    assert.equal(save.skillLevel('strength'), 0);
    assert.equal(save.stats.kills, 0);
    assert.equal(save.stats.matches, 0);
    assert.ok(save.data.achievements.killer, 'achievements stay after another prestige');
    assert.equal(save.badgeStats().kills, 42);
    assert.equal(save.badgeStats().matches, 9, 'badge progress adds up across prestiges');
    const nebula = content.ALL_PLAYER_WEAPONS.find((w) => w.id === 'mythicNebulaRepeater');
    assert.equal(save.weaponOwned(relay), true);
    assert.equal(save.weaponOwned(nebula), true);
    assert.equal(save.canPrestige(), false);

    save.save();
    const loaded = new SaveManager();
    assert.equal(loaded.prestigeLevel, 2);
    assert.equal(loaded.prestigeAbilityLevel('adrenaline', 'duration'), 2);
    assert.equal(loaded.weaponOwned(nebula), true);
    assert.equal(loaded.data.settings.music, 0.55);
    assert.ok(loaded.data.achievements.killer);
    assert.equal(loaded.badgeStats().kills, 42);
    assert.equal(loaded.badgeStats().matches, 9);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('prestige buffs characters, Wayne gets weaker, and store structures get stronger', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.data.prestige.level = 1;
    const scene = { add() {} };
    const makeGame = () => ({
      scene, save, coopGuest: false,
      audio: { play() {} }, effects: { spawnBurst() {} },
      ui: { flashDamage() {} }, shake() {}, onPlayerDied() {}
    });
    const def = (id) => SURVIVORS.find((s) => s.id === id);
    const mara = new Player(makeGame(), def('mara'), { x: 0, z: 0 });
    const wayne = new Player(makeGame(), def('wayne'), { x: 0, z: 0 });
    const tiff = new Player(makeGame(), def('tiff'), { x: 0, z: 0 });
    assert.equal(mara.maxHp, 110);
    assert.ok(Math.abs(mara.maxStamina - 110) < 1e-9);
    assert.ok(Math.abs(mara.moveSpeed - 3.4) < 1e-9, 'prestige does not raise walk speed');
    // Prestige never changes movement speed at any level.
    for (const level of [2, 15, 30]) {
      save.data.prestige.level = level;
      const sameSpeed = new Player(makeGame(), def('mara'), { x: 0, z: 0 });
      assert.ok(Math.abs(sameSpeed.moveSpeed - 3.4) < 1e-9, `prestige ${level} keeps base walk speed`);
      assert.ok(Math.abs(sameSpeed.sprintSpeed - 5.6) < 1e-9, `prestige ${level} keeps base sprint speed`);
    }
    save.data.prestige.level = 1;
    assert.equal(wayne.maxHp, 1);
    assert.ok(Math.abs(wayne.moveSpeed - 3.4 * 2) < 1e-9, 'prestige does not slow Wayne on foot');
    assert.ok(Math.abs(wayne.maxStamina - 90) < 1e-9);
    assert.ok(Math.abs(tiff.damageMult - 2.2) < 1e-9);
    assert.ok(Math.abs(mara.armor - 0) < 1e-9);

    const struct = { kind: 'heavyTurret', def: STRUCTURES.heavyTurret, game: { save } };
    assert.ok(Math.abs(Structure.prototype.turretDamageAt.call(struct, 1) - 34 * 1.1) < 1e-9);
    assert.ok(Math.abs(Structure.prototype.turretRangeAt.call(struct, 1) - 11 * 1.1) < 1e-9);
    struct.kind = 'guardHelper';
    struct.def = STRUCTURES.guardHelper;
    const baseHelper = Structure.prototype.helperDamageAt.call(struct, 1, 0);
    save.data.prestige.level = 0;
    const plainHelper = Structure.prototype.helperDamageAt.call(struct, 1, 0);
    assert.ok(baseHelper > plainHelper);
    assert.ok(Math.abs(baseHelper / plainHelper - 1.1) < 1e-9);
    // Store abilities also gain the prestige store buff; skill abilities do not.
    const g = {
      mode: 'solo', coopGuest: false, time: 10, night: 2,
      save, skillLevel: (id) => (id === 'adrenaline' ? 1 : 0),
      survivorAbilityCd: {}, player: { alive: true, x: 0, z: 0, adrenalineUntil: 0 },
      ui: { toast() {} }, audio: { play() {} }, effects: { spawnBurst() {} },
      survivorAbilities: Game.prototype.survivorAbilities,
      useSurvivorAbility: Game.prototype.useSurvivorAbility,
      abilityCooldown: Game.prototype.abilityCooldown
    };
    save.data.prestige.level = 1;
    g.survivorAbilityCd = {};
    assert.equal(g.useSurvivorAbility('adrenaline'), true);
    assert.ok(Math.abs((g.player.adrenalineUntil - 10) - 6) < 1e-9, 'skill ability has no store buff');
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('mythic abilities are unlocked by prestige, specialized, and scale with mastery', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.data.prestige.level = 5;
    const mkMonster = (x, z) => ({
      alive: true, x, z, hp: 100000, maxHp: 100000, stunUntil: 0,
      mesh: { position: { x, y: 0, z, set(nx, ny, nz) { this.x = nx; this.z = nz; } } },
      takeDamage(d) { this.hp -= d; }, applySlow() {}, applyMark() {}, applyBurn() {}
    });
    const room = { owner: 'player', structures: [{ dead: false, hp: 10, maxHp: 100 }], door: { broken: false, hp: 50, maxHp: 100, diamond: false } };
    const world = { rooms: [room], scrap: [], repairDoor() { room.door.broken = false; }, _doorVisual() {} };
    const monster = mkMonster(5, 0);
    const p = {
      alive: true, x: 0, z: 0, facing: 0, maxHp: 100, hp: 20,
      heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
    };
    const g = {
      mode: 'solo', coopGuest: false, time: 10, night: 3, save,
      skillLevel: () => 0, player: p, monsters: [monster], world,
      effects: { spawnBurst() {}, tracer() {} }, audio: { play() {} }, ui: { toast() {} },
      survivorAbilityCd: {}, addResource() {},
      survivorAbilities: Game.prototype.survivorAbilities,
      useSurvivorAbility: Game.prototype.useSurvivorAbility,
      abilityCooldown: Game.prototype.abilityCooldown
    };
    const ids = g.survivorAbilities().filter((id) => id.startsWith('mythic'));
    assert.deepEqual(ids, ['mythicSoulNova', 'mythicChronoDominion', 'mythicBloodAscension', 'mythicAbyssalCollapse', 'mythicGenesisMiracle']);

    // Soul Nova: area damage, stun, and 35% heal.
    assert.equal(g.useSurvivorAbility('mythicSoulNova'), true);
    assert.ok(monster.hp < 100000 && monster.stunUntil > 10);
    assert.equal(p.hp, 55);
    assert.equal(g.useSurvivorAbility('mythicSoulNova'), false, 'cooldown blocks repeat use');

    // Chrono Dominion: stun/slow every monster and reduce other cooldowns.
    g.survivorAbilityCd = { adrenaline: 60 };
    assert.equal(g.useSurvivorAbility('mythicChronoDominion'), true);
    assert.ok(monster.stunUntil > 15);
    assert.ok(g.survivorAbilityCd.adrenaline <= 45, 'other cooldowns drop by 15s');

    // Blood Ascension: 4x damage and invulnerability.
    assert.equal(g.useSurvivorAbility('mythicBloodAscension'), true);
    assert.equal(p.ascensionMult, 4);
    assert.ok(p.ascensionUntil > 20 && p.invincibleUntil > 10);

    // Abyssal Collapse: pulls a monster toward the player, damages and marks it.
    monster.x = 10; monster.z = 0; monster.hp = 100000;
    assert.equal(g.useSurvivorAbility('mythicAbyssalCollapse'), true);
    assert.ok(monster.x < 10 && monster.x > 0, 'monster pulled toward player');
    assert.ok(monster.hp < 100000);

    // Genesis Miracle: full heal, full repair, and heavy damage to every monster.
    p.hp = 10; room.structures[0].hp = 5; room.door.hp = 10; monster.hp = 100000;
    assert.equal(g.useSurvivorAbility('mythicGenesisMiracle'), true);
    assert.equal(p.hp, 100);
    assert.equal(room.structures[0].hp, 100);
    assert.equal(room.door.hp, 100);
    assert.ok(monster.hp < 100000);

    // Mastery upgrades increase duration and reduce cooldown.
    save.addEchoes(1000000);
    assert.equal(save.buyPrestigeAbilityUpgrade('mythicSoulNova', 'duration'), true);
    assert.equal(save.buyPrestigeAbilityUpgrade('mythicSoulNova', 'cooldown'), true);
    assert.equal(g.abilityCooldown('mythicSoulNova'), 80 * 0.95);
    p.hp = 20; monster.hp = 100000; g.survivorAbilityCd = {};
    assert.equal(g.useSurvivorAbility('mythicSoulNova'), true);
    assert.equal(p.hp, 55, '35% of max health is unchanged by duration mastery');
    assert.ok(Math.abs((g.survivorAbilityCd.mythicSoulNova - 10) - 80 * 0.95) < 1e-9);

    // Level gating: only Soul Nova exists at prestige 1.
    save.data.prestige.level = 1;
    assert.deepEqual(g.survivorAbilities().filter((id) => id.startsWith('mythic')), ['mythicSoulNova']);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('mythic weapons and turrets use custom models and unlock by prestige', () => {
  const sig = (g) => g.children.map((m) => `${m.geometry.type}[${Object.values(m.geometry.parameters || {}).filter((v) => typeof v === 'number').map((v) => Number(v).toFixed(2)).join(',')}]@${m.position.toArray().map((v) => v.toFixed(2)).join(',')}`).join('|');
  const shapes = new Set();
  for (const w of content.MYTHIC_WEAPON_LIST) {
    const model = w.kind === 'gun' ? buildGunMesh(w) : buildMeleeWeaponMesh(w);
    const shape = sig(model);
    assert.ok(shape.length > 0, w.id);
    assert.ok(!shapes.has(shape), `${w.id} has its own mythic model`);
    shapes.add(shape);
  }
  assert.equal(shapes.size, 5);
  const assets = readFileSync(new URL('../src/core/Assets.js', import.meta.url), 'utf8');
  for (const id of ['mythicAetherSpire', 'mythicVoidBastion', 'mythicSolarCrown', 'mythicAbyssObelisk', 'mythicGenesisNexus']) {
    assert.ok(assets.includes(`case '${id}'`), `custom model for ${id}`);
    assert.ok(content.BUILD_ORDER.includes(id), `${id} in build menu`);
    assert.ok(content.isTurretKind(id), `${id} is a turret`);
    assert.equal(STRUCTURES[id].rarity, 'mythic');
  }
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.data.prestige.level = 1;
    const game = { save, bannedBuilds: new Set(), survivorDef: { id: 'mara' }, canBuildKind: Game.prototype.canBuildKind };
    assert.equal(game.canBuildKind('mythicAetherSpire'), true);
    assert.equal(game.canBuildKind('mythicVoidBastion'), false);
    save.data.prestige.level = 2;
    assert.equal(game.canBuildKind('mythicVoidBastion'), true);
    assert.equal(save.weaponOwned(content.MYTHIC_WEAPON_LIST.find((w) => w.id === 'mythicNebulaRepeater')), true);

    // Saved mythic weapon stays equipped after reload when the prestige requirement is met.
    save.data.selected.weapon = 'mythicNebulaRepeater';
    save.save();
    assert.equal(new SaveManager().data.selected.weapon, 'mythicNebulaRepeater');
    save.data.prestige.level = 1;
    save.data.selected.weapon = 'mythicNebulaRepeater';
    assert.equal(sanitizePrestige(save.data.prestige).level, 1);
    // The UI hides the PRESTIGE LAB until the first prestige and labels mythic rewards.
    const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
    assert.ok(ui.includes('prestigeLevel(s) >= 1') && ui.includes('PRESTIGE LAB'));
    assert.ok(ui.includes('MYTHIC REWARDS') && ui.includes('ABILITY MASTERY'));
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('Prestige 6+ keeps store bonuses and gives base stats, base damage and money gain, not new mythics', () => {
  const p = (level) => ({ data: { prestige: { level, abilities: {} } } });
  assert.equal(PRESTIGE_REWARD_CAP, 5);
  assert.equal(prestigeShopMult(p(5)), 1.5);
  assert.ok(Math.abs(prestigeShopMult(p(6)) - 1.6) < 1e-9, 'store bonus continues at Prestige 6');
  assert.ok(Math.abs(prestigeShopMult(p(20)) - 3) < 1e-9, 'store bonus keeps growing after Prestige 6');
  assert.equal(prestigeMythicMult(p(6)), 1);
  assert.equal(prestigeMythicMult(p(20)), 1);
  assert.equal(prestigeMoneyMult(p(5)), 1);
  assert.ok(Math.abs(prestigeMoneyMult(p(6)) - 1.1) < 1e-9);
  assert.ok(Math.abs(prestigeMoneyMult(p(8)) - 1.3) < 1e-9);
  assert.equal(prestigeCharMult(p(6), 'mara'), 1.6);
  assert.ok(Math.abs(prestigeCharMult(p(6), 'wayne') - 0.4) < 1e-9);
  assert.ok(Math.abs(prestigeDamageMult(p(6), 'mara') - 1.1) < 1e-9);
  assert.equal(prestigeDamageMult(p(6), 'wayne'), 1, 'Wayne loses damage through charMult');
  assert.equal(prestigeDamageMult(p(20), 'wayne'), 1);

  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    save.data.prestige.level = 6;
    const scene = { add() {} };
    const makeGame = () => ({
      scene, save, coopGuest: false,
      audio: { play() {} }, effects: { spawnBurst() {} },
      ui: { flashDamage() {} }, shake() {}, onPlayerDied() {}
    });
    const def = (id) => SURVIVORS.find((s) => s.id === id);
    const mara = new Player(makeGame(), def('mara'), { x: 0, z: 0 });
    const tiff = new Player(makeGame(), def('tiff'), { x: 0, z: 0 });
    const wayne = new Player(makeGame(), def('wayne'), { x: 0, z: 0 });
    assert.equal(mara.maxHp, 160);
    assert.ok(Math.abs(mara.maxStamina - 160) < 1e-9);
    assert.ok(Math.abs(mara.moveSpeed - 3.4) < 1e-9, 'prestige 6 does not change walk speed');
    assert.ok(Math.abs(mara.damageMult - 1.6 * 1.1) < 1e-9);
    assert.ok(Math.abs(mara.resourceMult - 1.6 * 1.1) < 1e-9);
    assert.ok(Math.abs(tiff.damageMult - 2 * 1.6 * 1.1) < 1e-9);
    assert.equal(wayne.maxHp, 1);
    assert.ok(Math.abs(wayne.moveSpeed - 3.4 * 2) < 1e-9, 'prestige 6 does not change Wayne foot speed');
    assert.ok(Math.abs(wayne.maxStamina - 40) < 1e-9);
    assert.ok(Math.abs(wayne.damageMult - 0.4) < 1e-9);
    assert.ok(Math.abs(wayne.resourceMult - 0.4 * 1.1) < 1e-9, 'Wayne still gets the money bonus');

    const mkResGame = (id) => ({
      save, mode: 'solo', survivorDef: { id }, player: null, coopPlayers: [],
      resources: { cash: 0, scrap: 0, power: 0, gold: 0, research: 0, ore: 0 },
      hasPlayerSurvivor: Game.prototype.hasPlayerSurvivor,
      resourceGainMult: Game.prototype.resourceGainMult,
      addResource: Game.prototype.addResource
    });
    for (const id of ['mara', 'wayne']) {
      const g = mkResGame(id);
      for (const key of ['cash', 'gold', 'power', 'scrap']) assert.ok(Math.abs(g.resourceGainMult(key) - 1.1) < 1e-9, `${id} ${key}`);
      assert.equal(g.resourceGainMult('research'), 1);
      assert.equal(g.resourceGainMult('ore'), 1);
      for (const key of ['cash', 'gold', 'power', 'scrap', 'research', 'ore']) g.addResource(key, 100);
      assert.ok(Math.abs(g.resources.cash - 110) < 1e-9);
      assert.ok(Math.abs(g.resources.gold - 110) < 1e-9);
      assert.ok(Math.abs(g.resources.power - 110) < 1e-9);
      assert.ok(Math.abs(g.resources.scrap - 110) < 1e-9);
      assert.equal(g.resources.research, 100);
      assert.equal(g.resources.ore, 100);
    }

    // Store buffs keep growing after Prestige 5; new mythic rewards stop at Prestige 5.
    const heavy = { kind: 'heavyTurret', def: STRUCTURES.heavyTurret, game: { save } };
    assert.ok(Math.abs(Structure.prototype.turretDamageAt.call(heavy, 1) - 34 * 1.6) < 1e-9);
    const mythic = { kind: 'mythicAetherSpire', def: STRUCTURES.mythicAetherSpire, game: { save } };
    assert.ok(Math.abs(Structure.prototype.turretDamageAt.call(mythic, 1) - 900) < 1e-9);
    assert.ok(Math.abs(save.prestigeMoneyMult() - 1.1) < 1e-9);
    assert.ok(Math.abs(save.prestigeDamageMult('mara') - 1.1) < 1e-9);
    assert.equal(save.prestigeDamageMult('wayne'), 1);

    const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
    assert.ok(ui.includes('Prestige 6+') && ui.includes('STORE ITEMS') && ui.includes('BASE DAMAGE · P6+') && ui.includes('MONEY GAIN · P6+'));
    assert.ok(ui.includes('Store items, character stats, base damage and money gain keep growing'));
    assert.ok(ui.includes('achievements and badges stay'));
    assert.ok(!ui.includes('Store item buff is capped') && !ui.includes('STORE ITEMS · MAX P5'));
    assert.ok(!ui.includes('Mythic Ascendant bonus') && !ui.includes('Ascendant cycle'));
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('Prestige 4 turns skill tree ranks into permanent base stats and the tree can be bought again', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    assert.equal(SKILL_KEEP_PRESTIGE, 4);
    assert.deepEqual(sanitizeSkillBase({ vitality: 3, junk: 9 }).junk, undefined);
    const merged = mergeSkillBase({ vitality: 2 }, { vitality: 10, strength: 3 });
    assert.equal(merged.base.vitality, 12);
    assert.equal(merged.base.strength, 3);
    assert.equal(merged.added, 13);

    const save = new SaveManager();
    save.data.prestige = sanitizePrestige({ level: 2, abilities: {} });
    save.addResearch(SKILL_COST * 100 + PRESTIGE_COST);
    assert.equal(save.upgradeSkill('vitality'), true);
    // Prestige 3 does not keep skill tree ranks yet.
    save.data.currency.research = PRESTIGE_COST;
    assert.equal(save.prestige(), true);
    assert.equal(save.prestigeLevel, 3);
    assert.equal(save.skillBaseLevel('vitality'), 0);
    assert.equal(save.skillLevel('vitality'), 0, 'below Prestige 4 the skill tree resets and drops its ranks');

    // At Prestige 3 buy vitality x2, strength x1 and banking x1, then take the 4th prestige.
    save.addResearch(SKILL_COST * 4 + PRESTIGE_COST);
    assert.equal(save.upgradeSkill('vitality'), true);
    assert.equal(save.upgradeSkill('vitality'), true);
    assert.equal(save.upgradeSkill('strength'), true);
    assert.equal(save.upgradeSkill('banking'), true);
    assert.equal(save.skillTreeLevel('vitality'), 2);
    assert.equal(save.prestige(), true);
    assert.equal(save.prestigeLevel, 4);
    assert.equal(save.skillTreeLevel('vitality'), 0, 'tree resets so it can be done again');
    assert.equal(save.skillBaseLevel('vitality'), 2, 'previous tree ranks become permanent base');
    assert.equal(save.skillBaseLevel('strength'), 1);
    assert.equal(save.skillBaseLevel('banking'), 1);
    assert.equal(save.skillLevel('vitality'), 2, 'permanent base buffs still apply');
    assert.ok(Math.abs(save.skillMultiplier('strength', 0.10) - 1.10) < 1e-9);
    assert.equal(save.skillBaseSlotsTotal(), 4);

    // The new cycle can buy the same branch again on top of the base.
    save.addResearch(SKILL_COST * 12);
    assert.equal(save.upgradeSkill('vitality'), true);
    assert.equal(save.skillTreeLevel('vitality'), 1);
    assert.equal(save.skillLevel('vitality'), 3);
    assert.ok(Math.abs(save.skillMultiplier('vitality', 0.10) - 1.30) < 1e-9);
    for (let i = 0; i < 9; i++) assert.equal(save.upgradeSkill('vitality'), true);
    assert.equal(save.skillTreeLevel('vitality'), SKILL_SLOTS);
    assert.equal(save.skillLevel('vitality'), SKILL_SLOTS + 2);
    assert.equal(save.canUpgradeSkill('vitality'), true, 'ranks keep stacking past 10');
    assert.equal(save.upgradeSkill('vitality'), true);
    assert.equal(save.skillTreeLevel('vitality'), SKILL_SLOTS + 1);
    assert.equal(save.skillLevel('vitality'), SKILL_SLOTS + 3);

    // Save reload keeps base and current tree.
    save.save();
    const reload = new SaveManager();
    assert.equal(reload.skillBaseLevel('vitality'), 2);
    assert.equal(reload.skillTreeLevel('vitality'), SKILL_SLOTS + 1);
    assert.equal(reload.skillLevel('vitality'), SKILL_SLOTS + 3);

    // Next prestige adds the finished cycle onto the base again and resets the tree.
    reload.data.currency.research = PRESTIGE_COST;
    assert.equal(reload.prestige(), true);
    assert.equal(reload.prestigeLevel, 5);
    assert.equal(reload.skillBaseLevel('vitality'), SKILL_SLOTS + 3);
    assert.equal(reload.skillTreeLevel('vitality'), 0);
    assert.equal(reload.skillLevel('vitality'), SKILL_SLOTS + 3);

    // Below Prestige 4 a saved skill base is dropped.
    const low = new SaveManager();
    low.data.prestige = sanitizePrestige({ level: 3, abilities: {} });
    low.data.skillBase = sanitizeSkillBase({ vitality: 7 });
    low.save();
    assert.equal(new SaveManager().skillBaseLevel('vitality'), 0);

    const ui = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
    assert.ok(ui.includes('PERMANENT BASE · PRESTIGE'));
    assert.ok(ui.includes('permanent skill base'));
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('prestige keeps the Hell completion buff, Story rewards, Story progress and lore', () => {
  const prev = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    const save = new SaveManager();
    for (const camp of Object.values(save.data.story.campaigns)) {
      camp.completed = true;
      camp.difficulties.hell = true;
      for (const ch of Object.values(camp.chapters)) { ch.completed = true; ch.cleared = 10; }
    }
    save.data.story.current = { campaignId: 'mara', chapter: 2, wave: 3, difficulty: 'hell' };
    save.data.story.discoveries.push({ campaignId: 'mara', chapter: 1, wave: 2, title: 'Note', text: 'Found it', at: 1 });
    save.data.expansion.lore.wm_order = 1;
    save.data.expansion.materials.bossCores = 4;
    const msgs = save.syncStoryDifficultyRewards();
    assert.ok(msgs.some((m) => /HELL REWARD/.test(m)));
    assert.equal(save.storyHellUnlocked(), true);
    assert.ok(Math.abs(save.storyStatMult() - 11) < 1e-9, 'Hell reward gives +1000% permanent stats');
    assert.equal(save.data.story.rewards.hell, true);
    assert.ok(save.data.achievements.story_hell);
    const hellWeapon = content.ALL_PLAYER_WEAPONS.find((w) => w.storyReward === 'hell');
    assert.ok(hellWeapon && save.weaponOwned(hellWeapon));

    save.data.currency.research = PRESTIGE_COST;
    assert.equal(save.prestige(), true);
    assert.equal(save.prestigeLevel, 1);
    assert.equal(save.research, 0, 'research resets on prestige');
    assert.equal(save.storyHellUnlocked(), true, 'Hell completion stays after prestige');
    assert.ok(Math.abs(save.storyStatMult() - 11) < 1e-9, 'Hell stat buff stays after prestige');
    assert.equal(save.data.story.rewards.hell, true, 'Hell reward flag stays');
    assert.ok(save.data.achievements.story_hell, 'Hell achievement stays');
    assert.ok(hellWeapon && save.weaponOwned(hellWeapon), 'Hell weapons stay unlocked after prestige');
    assert.deepEqual(save.data.story.current, { campaignId: 'mara', chapter: 2, wave: 3, difficulty: 'hell' }, 'Story progress stays');
    assert.equal(save.data.story.campaigns.mara.completed, true);
    assert.equal(save.data.story.campaigns.ellis.difficulties.hell, true);
    assert.equal(save.data.story.discoveries.length, 1);
    assert.equal(save.data.expansion.lore.wm_order, 1, 'lore stays after prestige');
    assert.equal(save.data.expansion.materials.bossCores, 4);

    save.save();
    const reload = new SaveManager();
    assert.equal(reload.storyHellUnlocked(), true);
    assert.ok(Math.abs(reload.storyStatMult() - 11) < 1e-9);
    assert.equal(reload.data.story.rewards.hell, true);
    assert.equal(reload.data.story.current.chapter, 2);
    assert.equal(reload.data.expansion.lore.wm_order, 1);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('resources, costs, rates and upgrade levels stack with no cap', () => {
  // Upgrade costs keep doubling past the safe-integer limit.
  const c100 = doublingCost({ cash: 10 }, 100);
  assert.equal(typeof c100.cash, 'string', 'high costs use lossless storage text');
  assert.equal(Big.from(c100.cash).cmp(Big.from(10).mul(Big.pow2(99))), 0);
  assert.equal(Big.from(academyCost('health', 100)).cmp(Big.from(academyCost('health', 99)).mulNum(2)), 0);

  // Generator, research and Academy rates use Big past level 40 and 1024.
  const gen = { def: STRUCTURES.generator, level: 1200 };
  const power = Structure.prototype.generatorPowerAt.call(gen);
  assert.equal(Big.from(power).cmp(Big.from(8).mul(Big.pow2(1199))), 0, 'generator electric keeps doubling');
  const scrap = Structure.prototype.generatorScrapAt.call(gen);
  assert.ok(Big.from(scrap).sign > 0, 'generator scrap is still positive');
  const station = { def: STRUCTURES.researchStation, level: 1025 };
  assert.ok(Big.from(Structure.prototype.researchAt.call(station)).sign > 0, 'research rate stays positive');
  assert.equal(Structure.prototype.researchStorageAt, undefined, 'gladiator research station has no storage cap');

  // Huge run resources add, compare and spend without a cap.
  const wallet = new Wallet();
  const g = {
    resources: wallet, save: { addStat() {}, markDirty() {} }, matchStats: { earned: {} }, gladiator: null,
    addResource: Game.prototype.addResource, canAfford: Game.prototype.canAfford, spend: Game.prototype.spend
  };
  const huge = '9000000000000000000000000000000';
  g.addResource('cash', huge);
  g.addResource('scrap', huge);
  g.addResource('power', huge);
  g.addResource('research', huge);
  assert.equal(wallet.text('cash'), huge);
  assert.equal(wallet.text('research'), huge);
  g.addResource('cash', huge);
  assert.equal(wallet.text('cash'), Big.from(huge).mulNum(2).toStorage());
  assert.equal(g.canAfford({ cash: huge, scrap: huge, power: huge }), true);
  assert.equal(g.spend({ cash: huge, scrap: huge, power: huge }), true);
  assert.equal(wallet.text('cash'), huge);
});
