import test from 'node:test';
import assert from 'node:assert/strict';

import { Big } from '../src/core/BigNum.js';
import { Wallet } from '../src/core/Wallet.js';
import { SaveManager } from '../src/save/SaveManager.js';
import { Game } from '../src/core/Game.js';
import { Player } from '../src/entities/Player.js';
import { Structure } from '../src/systems/Construction.js';
import { SURVIVORS } from '../src/data/content.js';
import {
  ASTRA_TREES, ASTRA_ABILITIES, ASTRA_BY_ID, ASTRA_TIER_COSTS, ASTRA_CURRENCY_PER_POINT,
  sanitizeAstra, mergeAstra, astraMods, astraStatus, astraPointsBig, astraPointsForCurrency,
  astraCurrencyCost, recordAstraKill, grantAstraPoints, defaultAstraSave
} from '../src/core/Astra.js';

function memoryStorage() {
  const mem = new Map();
  return {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    clear: () => mem.clear()
  };
}

function withSave(fn) {
  const prev = globalThis.localStorage;
  globalThis.localStorage = memoryStorage();
  try { return fn(); } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
}

function freshSave() {
  globalThis.localStorage = memoryStorage();
  return new SaveManager();
}

function ownAll(save, tree) {
  if (!save.data.astra) save.data.astra = defaultAstraSave();
  save.data.astra.owned[tree] = ASTRA_TREES[tree].map((d) => d.id);
}

test('Astra has two independent 15-tier trees with exact costs and names', () => {
  assert.equal(ASTRA_TREES.heavenly.length, 15);
  assert.equal(ASTRA_TREES.demonic.length, 15);
  assert.equal(ASTRA_ABILITIES.length, 30);
  assert.deepEqual(ASTRA_TIER_COSTS.slice(0, 5), [1e6, 5e6, 25e6, 1e8, 5e8]);
  assert.deepEqual(ASTRA_TIER_COSTS.slice(5, 10), [1e9, 5e9, 25e9, 1e11, 5e11]);
  assert.deepEqual(ASTRA_TIER_COSTS.slice(10), [1e12, 1e13, 1e14, 5e14, 999e12]);
  assert.equal(ASTRA_TIER_COSTS[14], 999e12);
  for (const tree of ['heavenly', 'demonic']) {
    ASTRA_TREES[tree].forEach((def, i) => {
      assert.equal(def.tree, tree);
      assert.equal(def.tier, i + 1);
      assert.equal(def.cost, ASTRA_TIER_COSTS[i], `${def.name} exact cost`);
      assert.ok(def.desc.length > 20 && def.effect.length > 5);
      assert.ok(def.mods && typeof def.mods === 'object');
      assert.ok(ASTRA_BY_ID[def.id]);
      assert.ok(!/duration|expires in|timed/i.test(def.desc.replace(/never expires/gi, '')), 'permanent wording only');
    });
  }
  assert.equal(ASTRA_BY_ID.theCreator.name, 'THE CREATOR');
  assert.equal(ASTRA_BY_ID.theDevilHimself.name, 'THE DEVIL HIMSELF');
  assert.deepEqual(ASTRA_TREES.heavenly.map((d) => d.name), [
    'Divine Immortality', 'Celestial Fury', 'Infinite Arsenal', 'Godspeed', "Heaven's Dominion",
    'Divine Resurrection', 'Radiant Singularity', 'Holy Overlord', 'Eternal Fortress', 'Seraphic Annihilation',
    'Infinite Creation', 'Judgment of Heaven', 'Ascendant Reality', 'Absolute Divinity', 'THE CREATOR'
  ]);
  assert.deepEqual(ASTRA_TREES.demonic.map((d) => d.name), [
    'Bloodbound Immortality', 'Hellfire Arsenal', 'Demon Speed', 'Soul Harvest', 'Infernal Dominion',
    'Army of the Damned', 'Apocalypse Engine', 'Wrath of the Abyss', 'Devourer of Worlds', "Hell's Eternal Fortress",
    'Unholy Singularity', 'Demon Overlord', 'Reality Corruption', 'Lord of the Apocalypse', 'THE DEVIL HIMSELF'
  ]);
});

test('Astra conversion uses exact Big numbers: 10 Googol research = 1 Astra Point', () => {
  withSave(() => {
    const save = freshSave();
    const googol = Big.from('1e100');
    assert.equal(astraPointsForCurrency(googol).toNumber(), 0, '1 Googol = 0.1 AP, floors to 0');
    assert.equal(astraPointsForCurrency(Big.from('1e101')).toNumber(), 1, '10 Googol = 1 AP');
    assert.equal(Big.compare(astraCurrencyCost(1), ASTRA_CURRENCY_PER_POINT), 0);
    assert.equal(astraCurrencyCost(1).toStorage(), '1e101');

    // Exact conversion past the safe integer range and far beyond Googol.
    save.data.currency.research = Big.from('1e150').toStorage();
    const gained = save.convertResearchToAstra();
    assert.equal(gained.toStorage(), '1e49');
    assert.equal(save.astraPointsBig.toStorage(), '1e49');
    assert.equal(save.researchBig.toStorage(), '0');
    assert.equal(Big.compare(astraCurrencyCost(gained), Big.from('1e150')), 0);
    const massive = astraPointsForCurrency(Big.from('1e100000'));
    assert.equal(massive.toStorage(), '1e99899', 'huge research converts without giant digit strings');

    // Buy a set number of Astra Points and leave the remainder intact.
    save.data.currency.research = Big.from('350e100').toStorage(); // 3.5e102 = 35 AP
    const five = save.buyAstraPoints(5);
    assert.equal(five.toNumber(), 5);
    assert.equal(Big.compare(save.researchBig, Big.from('300e100')), 0);
    assert.equal(save.buyAstraPoints(999).sign, 0, 'cannot buy with too little research');
    assert.equal(Big.compare(save.researchBig, Big.from('300e100')), 0, 'failed purchase changes nothing');
    save.data.currency.research = Big.from('199e100').toStorage(); // 19.9 AP -> 19 AP
    const max = save.convertResearchToAstra();
    assert.equal(max.toNumber(), 19);
    assert.equal(Big.compare(save.researchBig, Big.from('9e100')), 0, 'leftover below 10 Googol stays');
  });
});

test('Astra statuses: AVAILABLE, LOCKED and OWNED with tier gating', () => {
  withSave(() => {
    const save = freshSave();
    assert.equal(astraStatus(save, 'divineImmortality'), 'AVAILABLE');
    assert.equal(astraStatus(save, 'celestialFury'), 'LOCKED');
    assert.equal(astraStatus(save, 'bloodboundImmortality'), 'AVAILABLE');
    assert.equal(astraStatus(save, 'hellfireArsenal'), 'LOCKED');
    assert.equal(save.buyAstraAbility('celestialFury'), false, 'locked tier cannot be bought');
    assert.equal(save.buyAstraAbility('divineImmortality'), false, 'needs points');
    save.addAstraPoints(1e6);
    assert.equal(save.buyAstraAbility('divineImmortality'), true);
    assert.equal(astraStatus(save, 'divineImmortality'), 'OWNED');
    assert.equal(save.astraPointsBig.toStorage(), '0');
    assert.equal(save.buyAstraAbility('divineImmortality'), false, 'duplicate purchase blocked');
    assert.equal(save.astraHas('divineImmortality'), true);
    assert.equal(astraStatus(save, 'celestialFury'), 'AVAILABLE');
    assert.equal(astraStatus(save, 'infiniteArsenal'), 'LOCKED');
    // Demonic tree stays independent: Tier 2 still locked until Demonic Tier 1 is owned.
    save.addAstraPoints(6e6);
    assert.equal(save.buyAstraAbility('hellfireArsenal'), false);
    assert.equal(save.buyAstraAbility('bloodboundImmortality'), true);
    assert.equal(save.buyAstraAbility('hellfireArsenal'), true);
    assert.equal(save.astraPointsBig.toStorage(), '0');
  });
});

test('all 30 Astra abilities can be bought once each, in order, and deduct exact points', () => {
  withSave(() => {
    const save = freshSave();
    for (const tree of ['heavenly', 'demonic']) {
      for (const def of ASTRA_TREES[tree]) {
        save.addAstraPoints(Big.from(def.cost));
        const before = save.astraPointsBig;
        assert.equal(save.buyAstraAbility(def.id), true, `${def.name} purchasable`);
        assert.equal(Big.compare(before.sub(astraPointsBig(save)), Big.from(def.cost)), 0, `${def.name} exact price`);
        assert.equal(save.astraHas(def.id), true);
        assert.equal(save.buyAstraAbility(def.id), false, `${def.name} cannot be bought twice`);
        assert.equal(save.astraPointsBig.sign, 0);
      }
      assert.equal(save.astraOwned(tree).length, 15);
    }
    assert.equal(save.astraOwned().length, 30);
    const mods = astraMods(save);
    assert.equal(mods.totalOwned, 30);
    assert.equal(mods.ownedHeavenly, 15);
    assert.equal(mods.ownedDemonic, 15);
  });
});

test('every Astra ability gives its own real permanent modifier', () => {
  const check = (id, fn) => {
    const save = { data: { astra: { points: '0', kills: '0', owned: { heavenly: [], demonic: [] } } } };
    save.data.astra.owned[ASTRA_BY_ID[id].tree].push(id);
    const m = astraMods(save);
    fn(m, id);
  };
  const expect = {
    divineImmortality: (m) => { assert.ok(m.hpMult >= 100); assert.ok(m.regenFrac >= 0.05); assert.equal(m.immuneNormal, true); },
    celestialFury: (m) => assert.ok(m.damageMult >= 1000),
    infiniteArsenal: (m) => { assert.ok(m.fireRateMult >= 10); assert.ok(m.damageMult >= 10); },
    godspeed: (m) => { assert.ok(m.speedMult >= 3); assert.ok(m.fireRateMult >= 3); },
    heavensDominion: (m) => { assert.ok(m.turretDamageMult >= 100); assert.ok(m.turretRangeMult >= 3); assert.ok(m.turretRateMult >= 5); assert.ok(m.structureHpMult >= 100); },
    divineResurrection: (m) => assert.equal(m.autoRevive, true),
    radiantSingularity: (m) => { assert.equal(m.aoeOnHit, true); assert.ok(m.explosionRadius >= 9); assert.ok(m.explosionMult >= 50); },
    holyOverlord: (m) => assert.ok(m.resourceMult >= 100),
    eternalFortress: (m) => { assert.ok(m.damageTakenMult <= 0.1); assert.equal(m.immuneNormal, true); assert.ok(m.armorAdd > 0); },
    seraphicAnnihilation: (m) => { assert.equal(m.chainUnlimited, true); assert.equal(m.aoeOnHit, true); assert.ok(m.explosionRadius >= 14); },
    infiniteCreation: (m) => { for (const k of ['cash', 'scrap', 'power', 'gold', 'research']) assert.ok(m.passiveResources[k] > 0); },
    judgmentOfHeaven: (m) => assert.equal(m.judgment, true),
    ascendantReality: (m) => { assert.equal(m.allMult, 1000); assert.ok(m.damageMult >= 1000); assert.ok(m.hpMult >= 1000); assert.ok(m.resourceMult >= 1000); assert.ok(m.turretDamageMult >= 1000); },
    absoluteDivinity: (m) => { assert.equal(m.immuneAllNormal, true); assert.equal(m.contactKill, true); },
    theCreator: (m) => { assert.equal(m.allMult, 1e6); assert.ok(m.damageMult >= 1e6); assert.equal(m.battlefieldAnnihilation, true); assert.equal(m.contactKill, true); assert.ok(m.passiveResources.cash > 0); },
    bloodboundImmortality: (m) => { assert.ok(m.hpMult >= 50); assert.ok(m.lifesteal >= 0.25); assert.ok(m.regenFrac >= 0.03); assert.ok(m.killDamageScaling > 0); },
    hellfireArsenal: (m) => { assert.ok(m.damageMult >= 100); assert.ok(m.fireRateMult >= 5); assert.equal(m.aoeOnHit, true); },
    demonSpeed: (m) => { assert.ok(m.speedMult >= 4); assert.ok(m.fireRateMult >= 4); },
    soulHarvest: (m) => { assert.equal(m.soulHarvest, true); assert.ok(m.killAstraFlat >= 1); },
    infernalDominion: (m) => { assert.ok(m.turretDamageMult >= 500); assert.ok(m.turretLifesteal > 0); },
    armyOfTheDamned: (m) => assert.ok(m.allies >= 5),
    apocalypseEngine: (m) => { assert.equal(m.aoeOnHit, true); assert.equal(m.chainUnlimited, true); assert.ok(m.explosionRadius >= 11); },
    wrathOfTheAbyss: (m) => { assert.ok(m.damageMult >= 100); assert.ok(m.bossDamageMult >= 100); },
    devourerOfWorlds: (m) => assert.equal(m.killScalingUncapped, true),
    hellsEternalFortress: (m) => { assert.ok(m.damageTakenMult <= 0.1); assert.equal(m.statusImmune, true); assert.ok(m.regenFrac >= 0.05); },
    unholySingularity: (m) => assert.equal(m.singularity, true),
    demonOverlord: (m) => assert.ok(m.resourceMult >= 10000),
    realityCorruption: (m) => { assert.equal(m.allMult, 10000); assert.ok(m.damageMult >= 10000); assert.ok(m.resourceMult >= 10000); },
    lordOfTheApocalypse: (m) => { assert.equal(m.immuneAllNormal, true); assert.ok(m.bossDamageMult >= 1000); assert.equal(m.battlefieldAnnihilation, true); },
    theDevilHimself: (m) => { assert.equal(m.allMult, 1e6); assert.ok(m.damageMult >= 1e6); assert.equal(m.battlefieldAnnihilation, true); assert.ok(m.bossDamageMult >= 100); }
  };
  assert.equal(Object.keys(expect).length, 30);
  for (const id of Object.keys(expect)) check(id, expect[id]);
});

test('Heavenly and Demonic abilities stack together and stay finite', () => {
  const save = { data: { astra: { points: '0', kills: '0', owned: { heavenly: [], demonic: [] } } } };
  ownAll(save, 'heavenly');
  ownAll(save, 'demonic');
  const m = astraMods(save);
  assert.equal(m.totalOwned, 30);
  // All four global multipliers stack: 1,000 x 1,000,000 x 10,000 x 1,000,000.
  assert.equal(m.allMult, 1e19);
  assert.ok(m.damageMult > 1e25 && Number.isFinite(m.damageMult));
  assert.ok(m.damageMult <= 1e100, 'multiplier is capped to prevent overflow');
  assert.ok(m.hpMult > 1e20 && Number.isFinite(m.hpMult));
  assert.ok(m.resourceMult > 1e24 && Number.isFinite(m.resourceMult));
  assert.ok(m.turretDamageMult > 1e22 && Number.isFinite(m.turretDamageMult));
  assert.ok(m.damageTakenMult >= 0 && m.damageTakenMult <= 1);
  assert.ok(m.lifesteal >= 0.5);
  assert.ok(m.immuneAllNormal && m.immuneNormal && m.contactKill && m.autoRevive && m.judgment && m.singularity);
  assert.equal(m.allies, 5);
  for (const v of [m.hpMult, m.damageMult, m.resourceMult, m.turretDamageMult, m.speedMult, m.fireRateMult, m.structureHpMult]) {
    assert.ok(Number.isFinite(v) && v >= 0, 'no NaN, Infinity or negative multipliers');
  }
  // Cross-stack of damageTakenMult: 0.1 x 0.1.
  assert.ok(Math.abs(m.damageTakenMult - 0.01) < 1e-12);
});

test('Astra purchases persist locally, through prestige, and through cloud/save merge', () => {
  withSave(() => {
    const save = freshSave();
    save.addAstraPoints(2e6 + 1e101);
    assert.equal(save.buyAstraAbility('divineImmortality'), true);
    assert.equal(save.astraHas('divineImmortality'), true);
    save.data.currency.research = Big.from('2e13').toStorage();
    // Prestige requires 10 trillion research and must keep every Astra ability and point.
    const pointsBefore = save.astraPointsBig.toStorage();
    assert.equal(save.prestige(), true);
    assert.equal(save.astraHas('divineImmortality'), true, 'prestige keeps owned Astra ability');
    assert.equal(save.astraPointsBig.toStorage(), pointsBefore, 'prestige keeps Astra Points');

    // Local reload keeps everything from the same storage.
    save.save();
    const second = new SaveManager();
    assert.equal(second.astraHas('divineImmortality'), true);
    assert.equal(second.astraPointsBig.toStorage(), pointsBefore);

    // Import / cloud sync merges owned abilities and never drops them.
    const incoming = JSON.parse(JSON.stringify(save.data));
    incoming.astra = { points: '5000000', owned: { heavenly: ['celestialFury'], demonic: ['bloodboundImmortality'] }, kills: '0' };
    save.importJSON(JSON.stringify(incoming));
    assert.equal(save.astraHas('divineImmortality'), true, 'existing owned ability survives import');
    assert.equal(save.astraHas('celestialFury'), true, 'incoming owned ability is kept');
    assert.equal(save.astraHas('bloodboundImmortality'), true);
    assert.ok(Big.compare(save.astraPointsBig, Big.from('5000000')) >= 0, 'merge keeps the higher balance');
    const merged = mergeAstra(
      { points: '10', owned: { heavenly: ['divineImmortality'], demonic: [] }, kills: '3' },
      { points: '20', owned: { heavenly: ['divineImmortality', 'celestialFury'], demonic: ['bloodboundImmortality'] }, kills: '5' }
    );
    assert.deepEqual(merged.owned.heavenly, ['divineImmortality', 'celestialFury']);
    assert.deepEqual(merged.owned.demonic, ['bloodboundImmortality']);
    assert.equal(merged.points, '20');
    assert.equal(merged.kills, '5');
    // Sanitize repairs bad data without losing valid purchases.
    const clean = sanitizeAstra({
      points: 'not-a-number', kills: '-5',
      owned: { heavenly: ['divineImmortality', 'divineImmortality', 'nonsense', 'celestialFury'], demonic: ['theDevilHimself'] }
    });
    assert.equal(clean.points, '0');
    assert.equal(clean.kills, '0');
    assert.deepEqual(clean.owned.heavenly, ['divineImmortality', 'celestialFury']);
    assert.deepEqual(clean.owned.demonic, ['theDevilHimself']);
    // Big values survive storage round-trip.
    const big = freshSave();
    big.data.astra = sanitizeAstra({ points: '123456789012345678901234567890', owned: { heavenly: [], demonic: [] }, kills: '999999999999' });
    assert.equal(big.astraPointsBig.toStorage(), '123456789012345678901234567890');
  });
});

test('Soul Harvest and Devourer of Worlds reward and scale with kills', () => {
  const save = { data: { astra: { points: '0', kills: '0', owned: { heavenly: [], demonic: ['bloodboundImmortality'] } } } };
  // Bloodbound alone: kills count but no AP are harvested.
  recordAstraKill(save, {});
  assert.equal(save.data.astra.kills, '1');
  assert.equal(astraPointsBig(save).toStorage(), '0');
  const dmg1 = astraMods(save).damageMult;
  for (let i = 0; i < 99; i++) recordAstraKill(save, {});
  const dmg100 = astraMods(save).damageMult;
  assert.ok(dmg100 > dmg1, 'Bloodbound damage grows with kills');

  // Add Soul Harvest + Devourer of Worlds: kills give AP, resources and health scaling.
  save.data.astra.owned.demonic.push('soulHarvest', 'devourerOfWorlds');
  const res = recordAstraKill(save, { boss: true });
  assert.ok(res.points.sign > 0, 'Soul Harvest gives Astra Points per kill');
  assert.ok(astraPointsBig(save).sign > 0);
  assert.ok(res.resourceMult > 1);
  const m = astraMods(save);
  assert.ok(m.hpMult > 50, 'Devourer scales health from kills');
  assert.ok(m.resourceMult > 1, 'Devourer scales resources from kills');
  // Huge kill counts stay finite, not Infinity or NaN.
  save.data.astra.kills = Big.from('9'.repeat(40)).toStorage();
  const huge = astraMods(save);
  assert.ok(Number.isFinite(huge.damageMult) && huge.damageMult <= 1e100);
  // grant helper floors negatives and fractions.
  const tiny = { data: { astra: defaultAstraSave() } };
  assert.equal(grantAstraPoints(tiny, -5).sign, 0);
  assert.equal(grantAstraPoints(tiny, 0).sign, 0);
  assert.equal(grantAstraPoints(tiny, '3.9').toNumber(), 3);
});

test('Game resource gain, turret stats and damage multiply with owned Astra abilities', () => {
  withSave(() => {
    const baseRng = () => {
      const save = new SaveManager();
      const g = Object.create(Game.prototype);
      g.save = save;
      g.mode = 'solo';
      g.survivorDef = { id: 'mara' };
      g.player = { def: { id: 'mara' } };
      g.playerRoom = { id: 'room' };
      g.coopGuest = false;
      g.resources = new Wallet({ cash: 0, scrap: 0, power: 0, gold: 0, ore: 0, research: 0 });
      g.matchStats = { earned: {} };
      g.monsters = [];
      g.effects = { spawnBurst() {}, tracer() {} };
      g.audio = { play() {} };
      g.ui = { toast() {} };
      g.floatText = () => {};
      g.hasPlayerSurvivor = () => false;
      return g;
    };
    const plain = baseRng();
    const baseCashMult = plain.resourceGainMult('cash');
    plain.addResource('cash', 10);
    assert.equal(plain.resources.getBig('cash').toNumber(), 10);

    const soloSave = new SaveManager();
    soloSave.data.astra.owned.heavenly.push('holyOverlord');
    const withHoly = baseRng();
    withHoly.save = soloSave;
    assert.ok(withHoly.resourceGainMult('cash') >= baseCashMult * 100);
    withHoly.addResource('cash', 10);
    assert.equal(withHoly.resources.getBig('cash').toNumber(), 1000);

    const overSave = new SaveManager();
    overSave.data.astra.owned.demonic.push('demonOverlord');
    const withOver = baseRng();
    withOver.save = overSave;
    withOver.addResource('research', 2);
    assert.equal(withOver.resources.getBig('research').toNumber(), 20000);

    // playerDamageMult includes Astra damage; room gating still holds.
    const combatSave = new SaveManager();
    combatSave.data.astra.owned.heavenly.push('celestialFury');
    const combat = baseRng();
    combat.save = combatSave;
    assert.ok(combat.playerDamageMult() >= 1000);
    assert.ok(combat.playerDamageMult(combat.playerRoom) >= 1000);
    assert.equal(combat.playerDamageMult({ id: 'other-room' }), 1);

    // Turret damage/range/fire rate and structure HP with Heaven's Dominion.
    const turretSave = new SaveManager();
    turretSave.data.astra.owned.heavenly.push('heavensDominion');
    const mkSt = (save) => ({
      def: { damage: 10, fireRate: 2, range: 8, hp: 100 }, level: 1, game: { save }, room: { owner: 'player' },
      turretDamageAt: Structure.prototype.turretDamageAt,
      turretFireRateAt: Structure.prototype.turretFireRateAt,
      turretRangeAt: Structure.prototype.turretRangeAt
    });
    const stBase = mkSt(new SaveManager());
    const stAstra = mkSt(turretSave);
    assert.ok(stAstra.turretDamageAt() >= stBase.turretDamageAt() * 100);
    assert.ok(stAstra.turretFireRateAt() >= stBase.turretFireRateAt() * 5);
    assert.ok(stAstra.turretRangeAt() >= stBase.turretRangeAt() * 3);
  });
});

test('Player receives Astra stats, immunity, regeneration and automatic resurrection', () => {
  withSave(() => {
    const save = new SaveManager();
    const scene = { add() {} };
    const mkGame = () => ({
      scene, save, coopGuest: false, time: 0, mode: 'solo',
      audio: { play() {} }, effects: { spawnBurst() {} },
      ui: { flashDamage() {}, toast() {} }, shake() {}, onPlayerDied() {}
    });
    const def = SURVIVORS.find((s) => s.id === 'mara');
    const plain = new Player(mkGame(), def, { x: 0, z: 0 });
    const baseHp = plain.maxHp;

    // Divine Immortality: health x100, immune to ordinary damage.
    save.data.astra.owned.heavenly.push('divineImmortality');
    const divine = new Player(mkGame(), def, { x: 0, z: 0 });
    assert.ok(divine.maxHp >= baseHp * 100);
    assert.equal(divine.astraImmuneNormal, true);
    divine.takeDamage(999999, 'monster', null);
    assert.equal(divine.hp, divine.maxHp, 'ordinary damage is ignored');

    // Bloodbound + Godspeed: lifesteal, speed, damage and attack rate.
    save.data.astra.owned.heavenly.push('celestialFury', 'infiniteArsenal', 'godspeed');
    save.data.astra.owned.demonic.push('bloodboundImmortality', 'demonSpeed');
    const strong = new Player(mkGame(), def, { x: 0, z: 0 });
    assert.ok(strong.damageMult > baseHp && Number.isFinite(strong.damageMult));
    assert.ok(strong.moveSpeed > plain.moveSpeed * 10, 'Godspeed + Demon Speed stack');
    assert.ok(strong.astraFireRateMult >= 30, 'Infinite Arsenal + Godspeed + Demon Speed stack');
    assert.ok(strong.astraLifesteal >= 0.25);
    assert.ok(strong.maxHp >= baseHp * 100 * 50);

    // Divine Resurrection: fatal blow restores full health and keeps the player alive.
    const rSave = new SaveManager();
    rSave.data.astra.owned.heavenly.push('divineResurrection');
    const rGame = mkGame();
    rGame.save = rSave;
    const revived = new Player(rGame, def, { x: 0, z: 0 });
    let died = 0;
    rGame.onPlayerDied = () => { died++; };
    revived.hp = 1;
    revived.takeDamage(500, 'monster', { isBoss: true });
    assert.equal(revived.alive, true);
    assert.equal(revived.hp, revived.maxHp, 'resurrected at full health');
    assert.equal(died, 0);
    // The ability is permanent, so a second fatal hit also revives.
    revived.hp = 1;
    revived.invuln = 0;
    revived.takeDamage(500, 'boss', { isBoss: true });
    assert.equal(revived.alive, true);
    assert.equal(revived.hp, revived.maxHp);
  });
});

test('Game passive Astra effects: creation, judgment, contact kill, allies, singularity, annihilation', () => {
  withSave(() => {
    const save = new SaveManager();
    const g = Object.create(Game.prototype);
    g.save = save;
    g.mode = 'solo';
    g.coopGuest = false;
    g.time = 0;
    g.survivorDef = { id: 'mara' };
    g.playerRoom = { id: 'room' };
    g.player = { alive: true, x: 0, z: 0, maxHp: 100, hp: 10, def: { id: 'mara' } };
    g.resources = new Wallet({ cash: 0, scrap: 0, power: 0, gold: 0, ore: 0, research: 0 });
    g.matchStats = { earned: {} };
    g.effects = { spawnBurst() {}, tracer() {} };
    g.audio = { play() {} };
    g.ui = { toast() {} };
    g.floatText = () => {};
    g.caption = () => {};
    g.hasPlayerSurvivor = () => false;
    g.monsters = [];
    const mkMonster = (x, z, hp, boss = false) => ({
      alive: true, x, z, hp, isBoss: boss, name: 'Test',
      takeDamage(a) { this.hp -= a; if (this.hp <= 0) this.alive = false; }
    });

    // Infinite Creation generates resources every second through addResource.
    save.data.astra.owned.heavenly.push('infiniteCreation');
    g.updateAstra(1);
    assert.ok(g.resources.getBig('cash').toNumber() >= 1e9);
    assert.ok(g.resources.getBig('research').toNumber() >= 1e9);
    assert.ok(g.resources.getBig('gold').toNumber() >= 1e6);
    // Regeneration from Bloodbound? Not owned yet; Eternal Fortress regeneration test:
    save.data.astra.owned.heavenly.push('eternalFortress');
    save.data.astra.owned.demonic.push('bloodboundImmortality');
    g.player.hp = 10;
    g.updateAstra(1);
    assert.ok(g.player.hp > 10, 'permanent regeneration heals the player');

    // Army of the Damned spawns permanent replenished allies.
    save.data.astra.owned.demonic.push('armyOfTheDamned');
    g.monsters = [mkMonster(3, 0, 1e9)];
    g.updateAstra(1);
    assert.equal(g.astraAllies.length, 5);
    const allyDmg = g.monsters[0].hp;
    assert.ok(allyDmg < 1e9, 'allies attack nearby enemies');

    // Absolute Divinity kills standard enemies on contact and ignores ordinary damage.
    save.data.astra.owned.heavenly.push('absoluteDivinity');
    const normal = mkMonster(1, 0, 50, false);
    g.monsters = [normal];
    g._astraContactT = 0;
    g.updateAstra(0.25);
    assert.equal(normal.alive, false, 'contact annihilates standard enemy');

    // Judgment of Heaven strikes every enemy on the field (normal dies, boss takes heavy damage).
    save.data.astra.owned.heavenly.push('judgmentOfHeaven');
    const n2 = mkMonster(40, 40, 100, false);
    const boss = mkMonster(50, 50, 1e12, true);
    g.monsters = [n2, boss];
    g._astraJudgmentT = 0;
    g.updateAstra(0.1);
    assert.equal(n2.alive, false);
    assert.ok(boss.hp < 1e12 && boss.alive, 'boss survives one strike but takes heavy damage');

    // Unholy Singularity annihilates normals and pulls/heavily damages bosses.
    save.data.astra.owned.demonic.push('unholySingularity');
    const n3 = mkMonster(10, 0, 100, false);
    const boss2 = mkMonster(12, 0, 1e12, true);
    g.monsters = [n3, boss2];
    g._astraSingularityT = 0;
    g.updateAstra(0.1);
    assert.equal(n3.alive, false);
    assert.ok(boss2.hp < 1e12 && boss2.alive);

    // Every attack becomes battlefield-wide annihilation with THE CREATOR / THE DEVIL HIMSELF.
    save.data.astra.owned.heavenly.push('theCreator');
    save.data.astra.owned.demonic.push('theDevilHimself');
    const farNormal = mkMonster(80, 80, 1e9, false);
    const farBoss = mkMonster(90, 90, 1e12, true);
    g.monsters = [farNormal, farBoss];
    g.applyAstraOnHit({ x: 70, z: 70 }, 100, { x: 0, z: 0 });
    assert.equal(farNormal.alive, false, 'battlefield annihilation kills normals anywhere');
    assert.ok(farBoss.hp < 1e12, 'battlefield annihilation hits bosses');
  });
});
