import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

import {
  clamp, lerp, doublingCost, fmt, fmtTime, makeRng, seedFromString, circleRectOverlap, CURRENCY_CAP
} from '../src/core/utils.js';
import {
  STRUCTURES, BUILD_ORDER, MAPS, MONSTERS, SURVIVORS, WAYNE, SHAWN, TIFF, JESS, MUTATIONS, MUTATION_CHAINS, ABILITIES,
  CHAIN_UPGRADES, chainUpgradeCost, BLOOD_REWARD, DOOR_UPGRADE, doorUpgradeCost,
  hunterScale, HUNTER_SCALE, survivorAllowedInMode, aiSurvivorTeam,
  STANDARD_SURVIVOR_IDS, SCENARIOS
} from '../src/data/content.js';
import { Game } from '../src/core/Game.js';
import { SaveManager } from '../src/save/SaveManager.js';
import { Telemetry } from '../src/core/Telemetry.js';
import { Player } from '../src/entities/Player.js';
import { Monster } from '../src/entities/Monster.js';
import { World } from '../src/world/MapBuilder.js';
import { scoreRoom, pickAssaultRoom, liveDefense } from '../src/core/MonsterBrain.js';
import { expansionSlotPositions, slotGridPositions } from '../src/core/RoomLayout.js';
import { Audio, SOUNDTRACK } from '../src/systems/Audio.js';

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
  assert.equal(fmt(1500), '1.5k');
  assert.equal(fmt(2.5e6), '2.5m');
  assert.equal(fmt(3.2e9), '3.2b');
  assert.equal(fmt(CURRENCY_CAP), '999.0t');
  assert.equal(CURRENCY_CAP, 999e12);
  assert.equal(fmtTime(65), '1:05');
  assert.equal(fmtTime(9), '9s');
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
  assert.equal(Object.keys(STRUCTURES).length, 18);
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

test('four maps have distinct layouts', () => {
  assert.equal(MAPS.length, 4);
  const byId = Object.fromEntries(MAPS.map((m) => [m.id, m]));
  assert.equal(byId.blackwood.layout.ring, false);
  assert.equal(byId.blackwood.layout.banks, 1);
  assert.equal(byId.hollowcreek.layout.ring, true);
  assert.equal(byId.hollowcreek.layout.banks, 1);
  assert.equal(byId.ashwood.layout.ring, true);
  assert.equal(byId.ashwood.layout.banks, 2);
  assert.ok(byId.hollowcreek.sizePool.includes('small'));
  assert.ok(byId.ashwood.sizePool.includes('grand'));
  // New chapel map: ring halls, five nights, and The Warden in its pool.
  assert.equal(byId.chapel.layout.ring, true);
  assert.equal(byId.chapel.nights, 5);
  assert.equal(byId.chapel.difficulty, 3);
  assert.ok(byId.chapel.monsterPool.includes('warden'));
  assert.equal(byId.chapel.monsterPool[byId.chapel.monsterPool.length - 1], 'nightmare');
  assert.ok(byId.chapel.sizePool.every((s) => ['small', 'medium', 'wide', 'large'].includes(s)));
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

test('players can change the song forward and backward through the playlist', () => {
  const lastKey = SOUNDTRACK[SOUNDTRACK.length - 1].key;
  assert.equal(SOUNDTRACK.length, 23);
  assert.equal(new Set(SOUNDTRACK.map((t) => t.key)).size, 23);
  assert.equal(new Set(SOUNDTRACK.map((t) => t.title)).size, 23);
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
