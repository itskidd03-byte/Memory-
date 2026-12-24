/**
 * Construction.js — placeable structures with build progress, health,
 * uncapped upgrades and per-structure behaviour (turrets, traps,
 * generators, cameras, stations, alarms).
 */
import * as THREE from 'three';
import { buildStructure } from '../core/Assets.js';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { STRUCTURES, buildCategory, tierMods, isTurretKind } from '../data/content.js';
import { modsForGame, selectedStructureCosmetic, applyStructureCosmetic } from '../core/Expansion.js';
import { clamp, doublingCost, pow2Amount, scaleBig, toBig } from '../core/utils.js';
import { Big } from '../core/BigNum.js';
import { armoryGunFor, helperShopBonus, helperModelKey, ARMORY_GUN_LEVEL } from '../core/Shop.js';
import { prestigeShopMult, prestigeMythicMult } from '../core/Prestige.js';
import { astraMods } from '../core/Astra.js';

// Library models that replace a code-built structure once loaded. They are
// requested on demand so the boot preload stays small.
const KIND_LIBRARY = {
  copperOre: 'lib:ore_stone_pile',
  goldOre: 'lib:gold_bar',
  crystalOre: 'lib:crystal_cluster',
  medStation: 'lib:medical_box',
  repairStation: 'lib:repair_bench'
};

/** Prestige multiplier for a structure; safe for plain test doubles without the method. */
function structureItemMult(st) {
  const def = st?.def;
  if (!def) return 1;
  const save = st?.game?.save;
  let mult = 1;
  if (def.shopItem) mult *= (save?.prestigeShopMult?.() ?? prestigeShopMult(save));
  if (def.rarity === 'mythic') mult *= prestigeMythicMult(save);
  return mult;
}

/** Permanent Astra turret/structure modifiers for a structure's game profile. */
function astraOf(st) {
  try { return astraMods(st?.game?.save); } catch { return astraMods(null); }
}

export class Structure {
  constructor(game, room, kind, slot, level = 1) {
    this.game = game;
    this.room = room;
    this.kind = kind;
    this.def = STRUCTURES[kind];
    this.behavior = this.def.behavior || kind;
    this.slot = slot;
    this.level = level;
    this.maxHp = this.def.hp * structureItemMult(this) * (1 + 0.5 * (level - 1)) * Math.max(1, astraOf(this).structureHpMult || 1);
    this.hp = this.maxHp;
    this.built = false;
    this.buildProgress = 0;
    this.dead = false;
    this.cooldown = Math.random() * 0.5;
    this.angle = 0;
    this.disabledUntil = 0;
    this.powerAccum = 0;
    this.charge = 0;
    this.researchStore = 0;
    this.powered = false;
    this.on = false;
    this.lastHealAt = -99;
    this.noiseTimer = 0;
    this.repairTimer = 0;
    this.fireT = 0;
    this.trapAnimT = 0;
    this._flash = null;
    this.structureType = 'structure';
    this.isHelper = this.def.kind === 'helper';
    if (this.isHelper) {
      this.x = slot.x;
      this.z = slot.z;
      this.homeX = slot.x;
      this.homeZ = slot.z;
      this.facing = 0;
      this.attackCd = 0;
      this._armoryTier = -1;
      this._moveT = 0;
      this._walkPhase = 0;
      this._helperPath = null;
      this._helperPathIdx = 0;
      this._helperRepathT = 0;
      this._helperGoal = null;
      this._patrolIdx = 0;
      this._patrolWait = 0;
    }

    this.group = buildStructure(kind, level);
    this.group.position.set(slot.x, 0, slot.z);
    this.group.rotation.y = this.isHelper ? 0 : (room.door.side === 'south' ? Math.PI : 0);
    this.group.scale.setScalar(0.5);
    this.extras = this.group.userData.extras || {};
    game.scene.add(this.group);
    this._applyCosmetic();

    slot.structure = this;
    room.structures.push(this);
    game.structures.push(this);
    // Barricades and alarms change the door maximum immediately.
    if (this.def.doorArmor && game.world) game.world.refreshDoor(room);
    this._requestLibraryModel();
  }

  /** Swap in the real library model when it arrives; the fallback stays until then. */
  _requestLibraryModel() {
    if (this.isHelper) {
      this._requestGearModels(this.armoryLevel());
      return;
    }
    const key = KIND_LIBRARY[this.kind];
    if (!key || ModelLibrary.has(key)) return;
    ModelLibrary.load(key).then((model) => {
      if (model && !this.dead && this.game.structures?.includes(this)) this.rebuild();
    }).catch(() => {});
  }

  /** Load the realistic helper figure, and the Armory LV 10+ gun, when they are not loaded yet. */
  _requestGearModels(armory = this.armoryLevel()) {
    const body = helperModelKey(this.kind === 'guardHelper' ? 'guard' : 'assault');
    const gun = armory >= ARMORY_GUN_LEVEL ? armoryGunFor(armory) : null;
    const keys = [body, gun?.model].filter((k) => k && !ModelLibrary.has(k));
    if (!keys.length) return;
    Promise.all(keys.map((k) => ModelLibrary.load(k).catch(() => null))).then((res) => {
      if (res.some(Boolean) && !this.dead && this.game.structures?.includes(this)) this.rebuild();
    }).catch(() => {});
  }

  get disabled() { return this.game.time < this.disabledUntil; }

  get maxLevel() { return this.def.upgrade ? Infinity : 1; }

  /** Prestige buff for store items, plus ascendant scaling for mythic items. */
  itemMult() { return structureItemMult(this); }

  /** Per-level effect values. UI and update() share these, so text is correct. */
  /** Turret and bed cosmetic skin. It only changes visuals, never stats. */
  _applyCosmetic() {
    const save = this.game?.save;
    if (!save) return;
    const kind = this.kind === 'bed' ? 'bed' : (isTurretKind(this.kind) && !this.def?.storyReward ? 'turret' : null);
    if (!kind) return;
    try {
      const cos = selectedStructureCosmetic(save, kind);
      if (cos) applyStructureCosmetic(this, cos);
    } catch { /* cosmetics must not block construction */ }
  }
  incomeAt(level = this.level) {
    const mult = structureItemMult(this);
    if (this.kind === 'bed') return (this.def.income || 0) * mult * level * (1 + (modsForGame(this.game).bedIncome || 0));
    if (this.kind === 'goldOre') return pow2Amount((this.def.income || 0) * mult, level);
    return (this.def.income || 0) * mult;
  }
  turretDamageAt(level = this.level) {
    const a = astraOf(this);
    const base = ((this.def.damage || 0) + (level - 1) * (this.def.damagePerLevel || 0)) * structureItemMult(this) * (1 + (modsForGame(this.game).turretDmg || 0));
    return Number.isFinite(base * a.turretDamageMult) ? base * a.turretDamageMult : 1e100;
  }
  turretFireRateAt(level = this.level) {
    const a = astraOf(this);
    const base = ((this.def.fireRate || 0) + (level - 1) * (this.def.fireRatePerLevel || 0)) * structureItemMult(this) * (1 + (modsForGame(this.game).turretRate || 0));
    return Number.isFinite(base * a.turretRateMult) ? base * a.turretRateMult : 1e6;
  }
  turretRangeAt(level = this.level) {
    const a = astraOf(this);
    const base = ((this.def.range || 0) + Math.max(0, level - 1) * (this.def.rangePerLevel || 0)) * structureItemMult(this) * (1 + (modsForGame(this.game).turretRange || 0));
    return Number.isFinite(base * a.turretRangeMult) ? base * a.turretRangeMult : 1e4;
  }
  /** Wayne's Revenge: each upgrade doubles damage. Range does not grow with level. */
  wayneRevengeDamageAt(level = this.level) {
    return (this.def.damage || 0) * 2 ** Math.max(0, level - 1);
  }
  /** Wayne's Revenge: each upgrade doubles fire rate. */
  wayneRevengeFireRateAt(level = this.level) {
    return (this.def.fireRate || 0) * 2 ** Math.max(0, level - 1);
  }
  goldAt(level = this.level) {
    return pow2Amount((this.def.gold || 0) * structureItemMult(this), level);
  }
  /** Cursed Station blood output per second. */
  bloodAt(level = this.level) {
    return ((this.def.blood || 0) + Math.max(0, level - 1) * (this.def.bloodPerLevel || 0)) * structureItemMult(this);
  }
  // Repair station: each level repairs more health per tick and ticks faster.
  repairAmountAt(level = this.level) {
    return ((this.def.repair || 0) + Math.max(0, level - 1) * (this.def.repairPerLevel || 0)) * structureItemMult(this);
  }
  repairIntervalAt(level = this.level) {
    const base = this.def.repairInterval || 1;
    const step = this.def.repairIntervalStep || 0;
    const min = this.def.repairMinInterval || 0.25;
    return Math.max(min, base - Math.max(0, level - 1) * step);
  }
  repairPerSecondAt(level = this.level) {
    return this.repairAmountAt(level) / this.repairIntervalAt(level);
  }
  // Research Station output doubles with every upgrade: 0.45, 0.9, 1.8...
  researchAt(level = this.level) {
    return pow2Amount((this.def.research || 0) * structureItemMult(this), level);
  }
  /** Academy passive research doubles with every upgrade: 0.1, 0.2, 0.4... */
  academyResearchAt(level = this.level) {
    return pow2Amount(0.1, level);
  }
  /** Health Station charge capacity and recharge speed. */
  healthCapAt(level = this.level) {
    return ((this.def.healCap || 75) + Math.max(0, level - 1) * (this.def.healCapPerLevel || 25)) * structureItemMult(this);
  }
  healthRateAt(level = this.level) {
    return ((this.def.healRate || 6) + Math.max(0, level - 1) * (this.def.healRatePerLevel || 2)) * structureItemMult(this);
  }
  /** Ore Mining Station mining speed and the cash it makes from each ore. */
  oreRateAt(level = this.level) {
    return ((this.def.oreRate || 0.28) + Math.max(0, level - 1) * (this.def.oreRatePerLevel || 0.16)) * structureItemMult(this);
  }
  oreCashRateAt(level = this.level) {
    return this.oreRateAt(level) * (this.def.oreCash || 20);
  }
  // Generator output doubles with every upgrade: electric 8, 16, 32, 64...
  // and scrap 0.5, 1, 2, 4... Values use Big past 2^40 so high levels never overflow.
  generatorPowerAt(level = this.level) {
    return pow2Amount((this.def.power || 0) * structureItemMult(this), level);
  }
  generatorScrapAt(level = this.level) {
    return pow2Amount((this.def.scrap || 0) * structureItemMult(this), level);
  }
  splashAt(level = this.level) {
    return ((this.def.splash || 0) + Math.max(0, level - 1) * (this.def.splashPerLevel || 0)) * structureItemMult(this);
  }
  bleedAt(level = this.level) {
    return ((this.def.bleed || 0) + Math.max(0, level - 1) * (this.def.bleedPerLevel || 0)) * structureItemMult(this);
  }
  trapDamageAt(level = this.level) {
    return ((this.def.damage || 0) + Math.max(0, level - 1) * (this.def.damagePerLevel ?? 6)) * structureItemMult(this);
  }
  burnAt(level = this.level) {
    return ((this.def.burn || 0) + Math.max(0, level - 1) * (this.def.burnPerLevel || 0)) * structureItemMult(this);
  }
  slowAt(level = this.level) {
    return ((this.def.slow || 0) + Math.max(0, level - 1) * (this.def.slowPerLevel || 0)) * structureItemMult(this);
  }
  turretSkillMult() { return (this.game.skillMult?.('turrets', 0.08) ?? 1) * (1 + (this.game.achievementBuff?.('turret') || 0)); }
  trapSkillMult() { return (this.game.skillMult?.('traps', 0.08) ?? 1) * (1 + (this.game.achievementBuff?.('trap') || 0)); }
  securityRangeMult() { return (this.game.skillMult?.('security', 0.10) ?? 1) * (1 + (this.game.achievementBuff?.('security') || 0)) * structureItemMult(this); }

  /** Tier perk bonuses for this structure. Empty for non-combat structures. */
  tierPerks() {
    if (this._tierPerks === undefined) {
      const cat = buildCategory(this.kind);
      const key = ['turrets', 'traps', 'security'].includes(cat) ? cat : null;
      this._tierPerks = key ? tierMods(key, this.def.tier || 'common') : {};
    }
    return this._tierPerks;
  }

  /** Traps mark what they hit at epic and legendary tiers. */
  _applyTrapMark(m, P = this.tierPerks()) {
    if (!m?.alive || !P) return;
    if (P.vuln) m.applyMark?.(P.vuln, P.markSlow || 0, this.game.time + 2.5);
    else if (P.markSlow) m.applySlow?.(P.markSlow, 1.0);
  }

  /** One turret hit plus tier perks: slow, blast splash and chain arcs. */
  _turretHit(target, baseDmg, source = 'turret') {
    if (!target?.alive) return;
    try { this.game.astraTurretStrike?.(target, baseDmg, this.room); } catch { /* Astra effects must not block turrets */ }
    const P = this.tierPerks();
    const from = { x: this.slot.x, z: this.slot.z };
    if (this.room?.wayneOwned) {
      target.takeDamage(baseDmg, source, from);
      target.applySlow?.(P.slow || 0.2, 1.0);
      return;
    }
    target.takeDamage(baseDmg, source, from);
    if (P.slow) target.applySlow?.(P.slow, 1.0);
    if (P.splash) {
      for (const m of [...this.game.monsters]) {
        if (m === target || !m.alive || m.isNode || m.isStoryWayne) continue;
        if (Math.hypot(m.x - target.x, m.z - target.z) > P.splash) continue;
        m.takeDamage(baseDmg * (P.splashFrac || 0.4), source, from);
        m.applySlow?.(P.slow || 0.2, 0.8);
      }
    }
    if (P.chain) {
      const others = [...this.game.monsters]
        .filter((m) => m !== target && m.alive && !m.isNode && !m.isStoryWayne)
        .sort((a, b) => Math.hypot(a.x - target.x, a.z - target.z) - Math.hypot(b.x - target.x, b.z - target.z));
      let left = P.chain;
      for (const m of others) {
        if (Math.hypot(m.x - target.x, m.z - target.z) > 7) break;
        m.takeDamage(baseDmg * 0.6, source, from);
        if (P.slow) m.applySlow?.(P.slow, 1.0);
        this.game.effects.tracer(target.x, 1.3, target.z, m.x, 1.3, m.z, '#8fe8ff');
        if (--left <= 0) break;
      }
    }
    // Mythic turrets are overcharged: a burning blast plus a long chain arc.
    if (this.def?.rarity === 'mythic') {
      for (const m of [...this.game.monsters]) {
        if (m === target || !m.alive || m.isNode || m.isStoryWayne) continue;
        const d = Math.hypot(m.x - target.x, m.z - target.z);
        if (d <= 4.5) {
          m.takeDamage(baseDmg * 0.65, source, from);
          m.applyBurn?.(baseDmg * 0.25, 4);
          if (m.applySlow) m.applySlow(0.35, 1.2);
        }
      }
      const chained = [...this.game.monsters]
        .filter((m) => m !== target && m.alive && !m.isNode && !m.isStoryWayne && Math.hypot(m.x - target.x, m.z - target.z) <= 10)
        .sort((a, b) => Math.hypot(a.x - target.x, a.z - target.z) - Math.hypot(b.x - target.x, b.z - target.z))
        .slice(0, 6);
      for (const m of chained) {
        m.takeDamage(baseDmg * 0.5, source, from);
        m.applyBurn?.(baseDmg * 0.2, 3);
        this.game.effects.tracer(target.x, 1.3, target.z, m.x, 1.3, m.z, '#ffe07a');
      }
    }
  }

  /** Reveal and mark one monster with this security device's tier perks. */
  _securityReveal(m, baseDuration, P = this.tierPerks()) {
    if (!m?.alive) return;
    const dur = (baseDuration || 0.5) * (P.reveal || 1);
    this.game.revealMonster(m, dur);
    if (P.outline) m.secOutlinedUntil = Math.max(m.secOutlinedUntil || 0, this.game.time + dur);
    if (P.markBonus || P.markSlow) m.applyMark?.(P.markBonus || 0, P.markSlow || 0, this.game.time + Math.max(dur, 1.2));
  }

  /** One security scan tick. Legendary devices also reveal every monster on the map. */
  _securityScan(range, baseDuration, P = this.tierPerks()) {
    let near = null, nd = Infinity;
    for (const m of this.game.monsters) {
      if (!m.alive || m.isNode || m.isStoryWayne) continue;
      const camRange = m.cameraRange ? m.cameraRange(range) : range;
      if (camRange <= 0) continue;
      const d = m.distTo(this.slot.x, this.slot.z);
      if (d < camRange) this._securityReveal(m, baseDuration, P);
      if (d < nd && d < range * 1.5) { nd = d; near = m; }
    }
    if (P.global) {
      for (const m of this.game.monsters) {
        if (!m.alive || (m.hiddenFromSecurity && m.hiddenFromSecurity())) continue;
        this._securityReveal(m, Math.max(baseDuration, 1.0), P);
      }
    }
    if (near) this.scanAngle = Math.atan2(near.x - this.slot.x, near.z - this.slot.z);
    return near;
  }

  /** Level of the player's built Armory. It buffs every hired helper. */
  armoryLevel() {
    const a = (this.game.structures || []).find((s) => s.kind === 'armory' && !s.dead && s.built && s.room?.owner === 'player');
    return a ? Math.max(1, a.level || 1) : 0;
  }

  /** The Armory changes helper attack and health. Armory LV 10+ guns add their own bonus. */
  helperDamageAt(_level = this.level, armory = null) {
    const a = armory === null ? this.armoryLevel() : armory;
    const gun = armoryGunFor(a);
    const gear = helperShopBonus(this.game?.save);
    const skill = this.game?.skillMult?.('guardTraining', 0.12) ?? 1;
    // Assault Team: each Wayne's Revenge conversion adds +2000% attack to every member.
    const assault = (this.kind === 'assaultHelper' || this.def?.id === 'assaultHelper') ? (this.game?.assaultTeamMult?.() ?? 1) : 1;
    return (this.def.damage || 0) * structureItemMult(this) * (1 + 0.3 * a) * (gun ? gun.damageMult : 1) * gear.damage * skill * assault;
  }

  helperMaxHpAt(_level = this.level, armory = null) {
    const a = armory === null ? this.armoryLevel() : armory;
    const gear = helperShopBonus(this.game?.save);
    const skill = this.game?.skillMult?.('guardTraining', 0.12) ?? 1;
    const astraHp = Math.max(1, astraOf(this).structureHpMult || 1);
    const assault = (this.kind === 'assaultHelper' || this.def?.id === 'assaultHelper') ? (this.game?.assaultTeamMult?.() ?? 1) : 1;
    return Math.round((this.def.hp || 100) * structureItemMult(this) * (1 + 0.3 * a) * gear.hp * skill * assault * astraHp);
  }

  /** Gun for the helper's Armory level, or null below Armory LV 10. */
  helperGunAt(armory = null) {
    const a = armory === null ? this.armoryLevel() : armory;
    return armoryGunFor(a);
  }

  /** Assault upgrades add fire rate and range. Defender upgrades add guard radius. */
  helperRateAt(level = this.level, armory = null) {
    const a = armory === null ? this.armoryLevel() : armory;
    const gun = armoryGunFor(a);
    const gear = helperShopBonus(this.game?.save);
    return ((this.def.fireRate || 1) + Math.max(0, level - 1) * (this.def.fireRatePerLevel || 0)) * structureItemMult(this) * (gun ? gun.rateMult : 1) * gear.rate;
  }

  helperRangeAt(level = this.level, armory = null) {
    const a = armory === null ? this.armoryLevel() : armory;
    const gun = armoryGunFor(a);
    return ((this.def.range || 2.6) + Math.max(0, level - 1) * (this.def.rangePerLevel || 0)) * structureItemMult(this) + (gun ? gun.rangeBonus : 0);
  }

  helperGuardRadiusAt(level = this.level) {
    return ((this.def.guardRadius || 4) + Math.max(0, level - 1) * (this.def.guardRadiusPerLevel || 0)) * structureItemMult(this);
  }

  helperHuntRadiusAt(level = this.level) {
    return ((this.def.huntRadius || 15) + Math.max(0, level - 1) * (this.def.huntRadiusPerLevel || 0)) * structureItemMult(this);
  }

  /** Short muzzle flash and recoil kick for turrets and fire traps. */
  _triggerFire(color = '#ffd27a') {
    this.fireT = 0.16;
    if (!this._flash) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
      this._flash = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), mat);
      this._flash.visible = false;
      this.group.add(this._flash);
    }
    const b = this.def?.behavior || this.kind;
    const dist = (b === 'railTurret' || b === 'longshotTurret' || b === 'heavyTurret') ? 1.15 : 0.95;
    this._flash.position.set(Math.sin(this.angle) * dist, b === 'missile' ? 1.35 : 1.32, Math.cos(this.angle) * dist);
    this._flash.material.color.set(color);
    this._flash.material.opacity = 0.95;
    this._flash.scale.setScalar(0.8);
    this._flash.visible = true;
    // Real light burst on the world at the muzzle (skipped on Low quality).
    const fx = this._flash.position.x, fz = this._flash.position.z;
    this.game.effects?.muzzleFlash?.(this.slot.x + fx, 1.35, this.slot.z + fz, color, b === 'missile' ? 1.3 : 0.8);
  }

  get upgradeCost() {
    if (!this.def.upgrade) return null;
    return doublingCost(this.def.upgrade, this.level);
  }

  /** Repairs cost scrap only. */
  get repairCost() {
    const missing = this.maxHp - this.hp;
    if (missing <= 0.5) return null;
    return { scrap: Math.max(2, Math.ceil(missing * 0.12)) };
  }

  update(dt) {
    if (this.dead) return;

    if (!this.built) {
      this.buildProgress += dt * (this.game.skillMult?.('builder', 0.08) ?? 1);
      const t = clamp(this.buildProgress / this.def.buildTime, 0, 1);
      this.group.scale.setScalar(0.5 + 0.5 * t);
      this.group.position.y = (1 - t) * 0.15;
      if (t >= 1) {
        this.built = true;
        this.group.position.y = 0;
        this.group.scale.setScalar(1);
        this.game.effects.spawnBurst(this.slot.x, 0.3, this.slot.z, '#c9a86a', 6, 1.4);
        this.game.onStructureBuilt?.(this);
      }
      return;
    }

    if (this.disabled) {
      // half-lit look while sabotaged
      return;
    }

    if (this.isHelper) { this._updateHelper(dt); return; }

    const now = this.game.time;
    const lvl = this.level;
    const def = this.def;

    // Turret firing animation and trap pulse.
    if (this.fireT > 0) {
      this.fireT = Math.max(0, this.fireT - dt);
      const k = this.fireT / 0.16;
      if (this._flash) {
        this._flash.visible = this.fireT > 0;
        this._flash.material.opacity = Math.min(0.95, k * 1.3);
        this._flash.scale.setScalar(0.7 + (1 - k) * 1.1);
      }
      if (this.extras.head) this.extras.head.rotation.x = -0.14 * k;
    } else {
      if (this._flash?.visible) this._flash.visible = false;
      if (this.extras.head && Math.abs(this.extras.head.rotation.x) > 0.001) this.extras.head.rotation.x = 0;
    }
    if (this.trapAnimT > 0) {
      this.trapAnimT = Math.max(0, this.trapAnimT - dt);
      const k = Math.sin((1 - this.trapAnimT / 0.3) * Math.PI);
      if (this.extras.spikes) this.extras.spikes.position.y = k * 0.22;
      if (this.extras.fireCore) this.extras.fireCore.scale.setScalar(1 + k * 0.6);
    }

    switch (this.behavior) {
      case 'turret':
      case 'heavyTurret': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        const target = this._findTarget(this.turretRangeAt(lvl) * (P.range || 1));
        if (this.extras.head) {
          if (target) {
            const want = Math.atan2(target.x - this.slot.x, target.z - this.slot.z);
            let diff = ((want - this.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            this.angle += clamp(diff, -4 * dt, 4 * dt);
          } else {
            this.angle += dt * 0.25;
          }
          this.extras.head.rotation.y = this.angle;
        }
        if (target && this.cooldown <= 0) {
          const cost = def.powerPerShot;
          if (this._power(cost)) {
            this.cooldown = 1 / (this.turretFireRateAt(lvl) * (P.rate || 1));
            const dmg = this.turretDamageAt(lvl) * (this.game.playerDamageMult?.(this.room) ?? 1) * this.turretSkillMult() * (P.dmg || 1);
            const mx = this.slot.x + Math.sin(this.angle) * 0.7;
            const mz = this.slot.z + Math.cos(this.angle) * 0.7;
            this._triggerFire('#ffd27a');
            this.game.effects.tracer(mx, 1.35, mz, target.x, target.hitY ?? 1.2, target.z, '#ffd27a');
            this.game.effects.spawnBurst(mx, 1.35, mz, '#ffcf7a', 4, 1.5);
            this._turretHit(target, dmg, 'turret');
            this.game.audio.play('turret', { volume: 0.75 });
            this.game.emitNoise(this.slot.x, this.slot.z, 20, 'turret');
          }
        }
        break;
      }
      case 'missile': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        const target = this._findTarget(this.turretRangeAt(lvl) * (P.range || 1));
        if (this.extras.head) {
          if (target) {
            const want = Math.atan2(target.x - this.slot.x, target.z - this.slot.z);
            let diff = ((want - this.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            this.angle += clamp(diff, -2.6 * dt, 2.6 * dt);
          } else {
            this.angle += dt * 0.18;
          }
          this.extras.head.rotation.y = this.angle;
        }
        if (target && this.cooldown <= 0 && this._power(def.powerPerShot)) {
          this.cooldown = 1 / (this.turretFireRateAt(lvl) * (P.rate || 1));
          const dmg = this.turretDamageAt(lvl) * (this.game.playerDamageMult?.(this.room) ?? 1) * this.turretSkillMult() * (P.dmg || 1);
          const splash = this.splashAt(lvl);
          const mx = this.slot.x + Math.sin(this.angle) * 0.8;
          const mz = this.slot.z + Math.cos(this.angle) * 0.8;
          this._triggerFire('#ffb45a');
          this.game.effects.tracer(mx, 1.5, mz, target.x, target.hitY ?? 1.2, target.z, '#ffb45a');
          this.game.effects.spawnBurst(target.x, 1.1, target.z, '#ffb45a', 16, 3.2);
          this.game.effects.spawnBurst(target.x, 0.7, target.z, '#ff5a2a', 10, 2.4);
          this.game.effects.muzzleFlash?.(target.x, 1.2, target.z, '#ffb45a', 2.2);
          this.game.effects.decal?.('scorch', target.x, target.z, 1.25, { opacity: 0.55, life: 18 });
          for (const m of [...this.game.monsters]) {
            if (!m.alive || m === target) continue;
            const d = Math.hypot(m.x - target.x, m.z - target.z);
            if (d > splash) continue;
            m.takeDamage(dmg * 0.7, 'missile', { x: this.slot.x, z: this.slot.z });
            m.applySlow?.(0.2, 0.6);
          }
          this._turretHit(target, dmg, 'missile');
          this.game.audio.play('turret', { volume: 1 });
          this.game.audio.play('doorBreak', { volume: 0.3 });
          this.game.emitNoise(this.slot.x, this.slot.z, 26, 'missile');
          this.game.shake?.(0.1);
        }
        break;
      }
      case 'impaler': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        const target = this._findTarget(this.turretRangeAt(lvl) * (P.range || 1));
        if (this.extras.head) {
          if (target) {
            const want = Math.atan2(target.x - this.slot.x, target.z - this.slot.z);
            let diff = ((want - this.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            this.angle += clamp(diff, -4 * dt, 4 * dt);
          } else {
            this.angle += dt * 0.2;
          }
          this.extras.head.rotation.y = this.angle;
        }
        if (target && this.cooldown <= 0 && this._power(def.powerPerShot)) {
          this.cooldown = 1 / (this.turretFireRateAt(lvl) * (P.rate || 1));
          const dmgMult = (this.game.playerDamageMult?.(this.room) ?? 1) * this.turretSkillMult();
          const dmg = this.turretDamageAt(lvl) * dmgMult * (P.dmg || 1);
          const mx = this.slot.x + Math.sin(this.angle) * 0.7;
          const mz = this.slot.z + Math.cos(this.angle) * 0.7;
          this._triggerFire('#9fe8ff');
          this.game.effects.tracer(mx, 1.35, mz, target.x, target.hitY ?? 1.2, target.z, '#9fe8ff');
          this.game.effects.spawnBurst(mx, 1.35, mz, '#c8f7ff', 6, 1.6);
          this.game.audio.play('impale', { volume: 0.85 });
          const wasPinned = target.impale?.(this.bleedAt(lvl) * dmgMult * (P.dmg || 1), this);
          if (wasPinned) this.game.ui.toast(`Impaler pinned ${target.name}. It bleeds out.`, 'good');
          this._turretHit(target, dmg, 'impaler');
          this.game.audio.play('turret', { volume: 0.5 });
          this.game.emitNoise(this.slot.x, this.slot.z, 18, 'impaler');
        }
        break;
      }
      case 'frostTurret': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        const target = this._findTarget(this.turretRangeAt(lvl) * (P.range || 1));
        if (this.extras.head) {
          if (target) {
            const want = Math.atan2(target.x - this.slot.x, target.z - this.slot.z);
            let diff = ((want - this.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            this.angle += clamp(diff, -4 * dt, 4 * dt);
          } else {
            this.angle += dt * 0.22;
          }
          this.extras.head.rotation.y = this.angle;
        }
        if (target && this.cooldown <= 0 && this._power(def.powerPerShot)) {
          this.cooldown = 1 / (this.turretFireRateAt(lvl) * (P.rate || 1));
          const dmg = this.turretDamageAt(lvl) * (this.game.playerDamageMult?.(this.room) ?? 1) * this.turretSkillMult() * (P.dmg || 1);
          const mx = this.slot.x + Math.sin(this.angle) * 0.75;
          const mz = this.slot.z + Math.cos(this.angle) * 0.75;
          this._triggerFire('#8fe8ff');
          this.game.effects.tracer(mx, 1.35, mz, target.x, target.hitY ?? 1.2, target.z, '#8fe8ff');
          this.game.effects.spawnBurst(mx, 1.35, mz, '#c8f7ff', 5, 1.6);
          target.applySlow?.(Math.min(0.92, this.slowAt(lvl) + (P.slowBonus || 0)), 1.2);
          this._turretHit(target, dmg, 'turret');
          this.game.audio.play('turret', { volume: 0.6 });
          this.game.emitNoise(this.slot.x, this.slot.z, 18, 'turret');
        }
        break;
      }
      case 'railTurret':
      case 'longshotTurret': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        const target = this._findTarget(this.turretRangeAt(lvl) * (P.range || 1));
        if (this.extras.head) {
          if (target) {
            const want = Math.atan2(target.x - this.slot.x, target.z - this.slot.z);
            let diff = ((want - this.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            this.angle += clamp(diff, -2.8 * dt, 2.8 * dt);
          } else {
            this.angle += dt * 0.15;
          }
          this.extras.head.rotation.y = this.angle;
        }
        if (target && this.cooldown <= 0 && this._power(def.powerPerShot)) {
          this.cooldown = 1 / (this.turretFireRateAt(lvl) * (P.rate || 1));
          const dmg = this.turretDamageAt(lvl) * (this.game.playerDamageMult?.(this.room) ?? 1) * this.turretSkillMult() * (P.dmg || 1);
          const mx = this.slot.x + Math.sin(this.angle) * 0.8;
          const mz = this.slot.z + Math.cos(this.angle) * 0.8;
          this._triggerFire('#c8a0ff');
          this.game.effects.tracer(mx, 1.4, mz, target.x, target.hitY ?? 1.2, target.z, '#c8a0ff');
          this.game.effects.spawnBurst(mx, 1.4, mz, '#e0d0ff', 6, 1.8);
          this._turretHit(target, dmg, 'turret');
          this.game.audio.play('turret', { volume: 1 });
          this.game.emitNoise(this.slot.x, this.slot.z, 24, 'turret');
          this.game.shake?.(0.06);
        }
        break;
      }
      // Wayne's Revenge: red lasers. Bosses and mini bosses take 10,000,000 damage; other zombies become ally NPCs.
      case 'wayneTurret': {
        this.cooldown -= dt;
        const target = this._wayneRevengeTarget(this.turretRangeAt(lvl));
        if (this.extras.head) {
          if (target) {
            const want = Math.atan2(target.x - this.slot.x, target.z - this.slot.z);
            const diff = ((want - this.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            this.angle += clamp(diff, -4 * dt, 4 * dt);
          } else {
            this.angle += dt * 0.3;
          }
          this.extras.head.rotation.y = this.angle;
        }
        if (target && this.cooldown <= 0) {
          const rate = Math.max(0.1, this.wayneRevengeFireRateAt ? this.wayneRevengeFireRateAt(lvl) : (Number(this.def?.fireRate) || 1.1) * 2 ** Math.max(0, lvl - 1));
          this.cooldown = 1 / rate;
          const dmg = this.wayneRevengeDamageAt ? this.wayneRevengeDamageAt(lvl) : (def.damage || 10000000) * 2 ** Math.max(0, lvl - 1);
          const mx = this.slot.x + Math.sin(this.angle) * 0.85;
          const mz = this.slot.z + Math.cos(this.angle) * 0.85;
          const tx = target.x, ty = target.hitY ?? 1.25, tz = target.z;
          this._triggerFire('#ff2a2a');
          this.game.effects?.tracer?.(mx, 1.45, mz, tx, ty, tz, '#ff2a2a');
          this.game.effects?.spawnBurst?.(mx, 1.45, mz, '#ff2a2a', 7, 1.8);
          if (this._wayneRevengeBoss(target)) {
            this.game.effects?.spawnBurst?.(tx, ty, tz, '#ff2a2a', 18, 3.0);
            target.takeDamage(dmg, 'turret', { x: this.slot.x, z: this.slot.z });
          } else if (this.game.convertEnemyToNpc) {
            this.game.effects?.spawnBurst?.(tx, ty, tz, '#8fe8ff', 12, 2.2);
            this.game.convertEnemyToNpc(target, 'turret');
          } else {
            target.takeDamage?.(dmg, 'turret', { x: this.slot.x, z: this.slot.z });
          }
          this.game.audio?.play?.('turret', { volume: 0.8 });
          this.game.emitNoise?.(this.slot.x, this.slot.z, 22, 'turret');
        }
        break;
      }
      case 'spikeTrap': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
          const reach = (def.range + lvl * 0.1) * (P.range || 1);
          const hit = this._trapTargets(this.slot.x, this.slot.z, reach);
          if (hit.length) {
            this.cooldown = def.interval * (P.interval || 1);
            const trapMult = (this.game.playerDamageMult?.(this.room) ?? 1) * this.trapSkillMult() * (P.dmg || 1);
            for (const m of hit) {
              m.takeDamage(this.trapDamageAt(lvl) * trapMult, this.room?.wayneOwned ? 'trap' : 'trap');
              m.applySlow?.(Math.min(0.9, 0.2 + (P.slowBonus || 0)), 0.45 * (P.duration || 1));
              this._applyTrapMark(m, P);
              this.game.effects.spawnBurst(m.x, 0.5, m.z, '#c9c2b4', 8, 2.0);
              this.game.effects.blood?.(m.x, 0.7, m.z, 5, null);
            }
            this.trapAnimT = 0.3;
            this.game.audio.play('hit', { volume: 0.65 });
            this.game.emitNoise(this.slot.x, this.slot.z, 12, 'trap');
          }
        }
        break;
      }
      case 'flameTrap':
      case 'plasmaTrap': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
          const reach = (def.range + lvl * 0.1) * (P.range || 1);
          const hit = this._trapTargets(this.slot.x, this.slot.z, reach);
          if (hit.length && this._power(def.powerPerTrigger)) {
            this.cooldown = def.interval * (P.interval || 1);
            const trapMult = (this.game.playerDamageMult?.(this.room) ?? 1) * this.trapSkillMult() * (P.dmg || 1);
            for (const m of hit) {
              m.takeDamage(this.trapDamageAt(lvl) * trapMult, 'trap');
              m.applyBurn?.(this.burnAt(lvl) * trapMult, 3.0 * (P.duration || 1));
              this._applyTrapMark(m, P);
              this.game.effects.spawnBurst(m.x, 0.9, m.z, '#ff8a3d', 10, 2.2);
              this.game.effects.spawnBurst(m.x, 0.5, m.z, '#ffd27a', 6, 1.7);
              if (Math.random() < 0.35) this.game.effects.decal?.('scorch', m.x, m.z, 0.8, { opacity: 0.42, life: 14 });
            }
            this._triggerFire('#ff8a3d');
            this.trapAnimT = 0.3;
            this.game.audio.play('turret', { volume: 0.35 });
            this.game.emitNoise(this.slot.x, this.slot.z, 16, 'trap');
          }
        }
        break;
      }
      case 'electricTrap':
      case 'arcTrap': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
          const reach = (def.range + lvl * 0.12) * (P.range || 1);
          const hit = this._trapTargets(this.slot.x, this.slot.z, reach);
          if (hit.length && this._power(def.powerPerTrigger)) {
            this.cooldown = def.interval * (P.interval || 1);
            const trapMult = (this.game.playerDamageMult?.(this.room) ?? 1) * this.trapSkillMult() * (P.dmg || 1);
            for (const m of hit) {
              m.takeDamage(this.trapDamageAt(lvl) * trapMult, 'trap');
              m.applySlow(Math.min(0.9, 0.35 + (P.slowBonus || 0)), 0.7 * (P.duration || 1));
              this._applyTrapMark(m, P);
              this.game.effects.spawnBurst(m.x, 0.9, m.z, '#9fe8ff', 10, 2.2);
            }
            this.game.audio.play('zap');
            for (const bolt of this.extras.animated || []) {
              if (bolt.material) bolt.material.emissiveIntensity = 2.6;
            }
            this.game.emitNoise(this.slot.x, this.slot.z, 12, 'trap');
          }
        }
        break;
      }
      case 'slowTrap': {
        const P = this.tierPerks();
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
          this.cooldown = 0.4;
          const reach = def.range * (P.range || 1);
          const slow = Math.min(0.92, this.slowAt(lvl) + (P.slowBonus || 0));
          const slowTargets = this._trapTargets(this.slot.x, this.slot.z, reach);
          for (const m of slowTargets) {
            if (!m.alive) continue;
            if (m.distTo(this.slot.x, this.slot.z) < reach) {
              m.applySlow(slow, 1.4 * (P.duration || 1));
              this._applyTrapMark(m, P);
              if (Math.random() < 0.25) this.game.effects.spawnBurst(m.x, 0.1, m.z, '#4a6a63', 2, 0.6);
            }
          }
        }
        break;
      }
      case 'generator': {
        const engineerBonus = this.game.mode === 'solo' && this.game.player?.def.id === 'theo' && this.room === this.game.playerRoom
          ? 1 + 0.2 * (this.game.save?.prestigeCharMult?.('theo') ?? 1) : 1;
        const roomEff = Number(this.room?.efficiency) || 1;
        const gain = scaleBig(this.generatorPowerAt(lvl), engineerBonus, roomEff, dt);
        this.powered = true;
        this.game.addResource('power', gain);
        if (!this.game.gladiator) {
          const scrapGain = scaleBig(this.generatorScrapAt(lvl), dt, roomEff);
          if (this.room.owner === 'player') this.game.addResource('scrap', scrapGain);
          else if (this.room.owner === 'bot' && this.room.ai) this.room.ai.scrap += scrapGain.toNumber();
        }
        this.powerAccum += gain.toNumber();
        this.noiseTimer -= dt;
        if (this.noiseTimer <= 0) {
          this.noiseTimer = 3.2;
          this.game.emitNoise(this.slot.x, this.slot.z, 8, 'generator');
        }
        if (this.extras.fan) this.extras.fan.rotation.z += dt * (9 + lvl * 2);
        break;
      }
      case 'motionSensor':
      case 'radarSensor': {
        const P = this.tierPerks();
        const range = (def.range + (lvl - 1) * (def.rangePerLevel || 0)) * this.securityRangeMult() * (P.range || 1);
        if (this._power(def.powerDrain * dt)) this._securityScan(range, 0.8, P);
        if (this.extras.head) this.extras.head.rotation.y += dt * 1.4;
        if (this.extras.lamp) this.extras.lamp.material.emissiveIntensity = 1.4 + Math.sin(this.game.time * 5) * 0.7;
        break;
      }
      case 'strobeLight': {
        const P = this.tierPerks();
        const range = (def.range + (lvl - 1) * (def.rangePerLevel || 0)) * this.securityRangeMult() * (P.range || 1);
        this.cooldown -= dt;
        if (this._power(def.powerDrain * dt) && this.cooldown <= 0) {
          this.cooldown = 0.35;
          const slow = Math.min(0.92, this.slowAt(lvl) + (P.slowBonus || 0));
          for (const m of this.game.monsters) {
            if (!m.alive) continue;
            const camRange = m.cameraRange ? m.cameraRange(range) : range;
            if (camRange > 0 && m.distTo(this.slot.x, this.slot.z) < camRange) {
              m.applySlow?.(slow, 0.55 * (P.duration || 1));
              this._securityReveal(m, 0.6, P);
            }
          }
          this._securityScan(range, 0.6, P);
        }
        if (this.extras.lamp) this.extras.lamp.material.emissiveIntensity = 1.8 + Math.abs(Math.sin(this.game.time * 6)) * 2.2;
        if (this.extras.spin) this.extras.spin.rotation.y += dt * 2.4;
        break;
      }
      case 'camera':
      case 'thermalCamera': {
        const P = this.tierPerks();
        const range = (def.range + (lvl - 1) * 2) * this.securityRangeMult() * (P.range || 1);
        if (this._power(def.powerDrain * dt)) this._securityScan(range, 0.5, P);
        if (this.extras.head) this.extras.head.rotation.y += dt * 0.6;
        break;
      }
      case 'diamondSwitch': {
        const target = this.on ? 0.55 : -0.55;
        if (this.extras.lever) {
          this.extras.lever.rotation.x += (target - this.extras.lever.rotation.x) * Math.min(1, dt * 10);
        }
        if (this.extras.gem?.material) {
          this.extras.gem.material.emissiveIntensity = this.on ? 2.2 + Math.sin(this.game.time * 4) * 0.4 : 0.35;
        }
        break;
      }
      case 'repairStation': {
        if (this._power(def.powerDrain * dt)) {
          this.repairTimer += dt;
          const interval = this.repairIntervalAt(lvl);
          if (this.repairTimer >= interval) {
            this.repairTimer -= interval;
            const amount = this.repairAmountAt(lvl);
            // Keep the door standing while monsters hit it.
            const door = this.room.door;
            if (door && !door.broken && door.hp < door.maxHp) {
              const before = door.hp;
              this.game.world.repairDoor(this.room, amount);
              const healed = door.hp - before;
              if (healed > 0.5) this.game.floatText?.(`+${Math.round(healed)}`, door.x, door.z, 'heal', { y: 2.0, maxLife: 1.0 });
            }
            // Also patch one damaged structure per tick.
            const t = this.room.structures.find((s) => !s.dead && s !== this && s.built && s.hp < s.maxHp);
            if (t) {
              const before = t.hp;
              t.hp = Math.min(t.maxHp, t.hp + amount);
              const healed = t.hp - before;
              if (healed > 0.5) this.game.floatText?.(`+${Math.round(healed)}`, this.slot.x, this.slot.z, 'heal', { y: 1.8, maxLife: 1.0 });
            }
          }
        }
        break;
      }
      case 'medStation': {
        if (this._power(def.powerDrain * dt)) {
          const heal = (def.heal + (lvl - 1) * 2.5) * dt;
          const r = this.room;
          const targets = this.game.allSurvivors().filter((s) => s.alive && s.x >= r.minX && s.x <= r.maxX && s.z >= r.minZ && s.z <= r.maxZ);
          for (const s of targets) s.heal(heal);
        }
        break;
      }
      case 'researchStation': {
        const researchBonus = this.game.mode === 'solo' && this.game.player?.def.id === 'kestrel' && this.room === this.game.playerRoom
          ? 1 + 0.25 * (this.game.save?.prestigeCharMult?.('kestrel') ?? 1) : 1;
        if (this.game.gladiator) {
          // Gladiator Research Station needs electric and stores points until collected. No storage cap.
          this.powered = this._power((def.powerDrain || 0.35) * dt);
          if (this.powered) {
            const roomEff = Number(this.room?.efficiency) || 1;
            const gain = scaleBig(this.researchAt(lvl), researchBonus, roomEff, dt);
            this.researchStore = toBig(this.researchStore).add(gain);
          }
        } else {
          this.powered = true;
          this.game.addResource('research', scaleBig(this.researchAt(lvl), researchBonus, dt));
        }
        break;
      }
      case 'healthStation': {
        // Charge restores over time while powered. USING the station spends charge to heal.
        this.powered = this._power((def.powerDrain || 0.25) * dt);
        const cap = this.healthCapAt(lvl);
        if (this.powered) this.charge = Math.min(cap, (this.charge || 0) + this.healthRateAt(lvl) * dt);
        if (this.extras.tank) {
          const k = cap > 0 ? clamp(this.charge / cap, 0.15, 1) : 0.15;
          this.extras.tank.scale.y = 0.25 + k * 0.85;
        }
        break;
      }
      case 'oreMiningStation': {
        // Mines ore and converts it straight into cash in the player's purse.
        this.powered = this._power((def.powerDrain || 0.2) * dt);
        if (this.powered) {
          const roomEff = Number(this.room?.efficiency) || 1;
                      const added = Math.max(0, this.game.addResource('cash', scaleBig(this.oreCashRateAt(lvl), roomEff, dt)));
          if (this.game.gladiator) this.game.gladiator.cashEarned = (this.game.gladiator.cashEarned || 0) + added;
        }
        if (this.extras.drill) this.extras.drill.rotation.y += dt * (this.powered ? 5.5 : 0.4);
        break;
      }
      case 'academy': {
        // A powered Academy opens the run-only upgrade screen and studies on its own.
        this.powered = this._power((def.powerDrain || 0.25) * dt);
        if (this.powered) {
          const roomEff = Number(this.room?.efficiency) || 1;
          this.game.addResource('research', scaleBig(this.academyResearchAt(lvl), roomEff, dt));
        }
        if (this.extras.crystal) {
          this.extras.crystal.rotation.y += dt * (this.powered ? 1.8 : 0.15);
          this.extras.crystal.position.y = 2.08 + Math.sin(this.game.time * 2.2) * 0.08;
        }
        break;
      }
      case 'alarm': {
        const P = this.tierPerks();
        const range = (def.range + (lvl - 1) * 1.5) * this.securityRangeMult() * (P.range || 1);
        let near = false, nearest = null, nd = Infinity;
        for (const m of this.game.monsters) {
          if (!m.alive) continue;
          const alarmRange = m.alarmRange ? m.alarmRange(range) : range;
          if (alarmRange <= 0) continue;
          const d = m.distTo(this.slot.x, this.slot.z);
          if (d < alarmRange) {
            near = true;
            this._securityReveal(m, 0.6, P);
            if (d < nd) { nd = d; nearest = m; }
          }
        }
        if (nearest) this.scanAngle = Math.atan2(nearest.x - this.slot.x, nearest.z - this.slot.z);
        if (P.global) this._securityScan(range, 0.8, P);
        if (!this.room.alarm && near) this.game.triggerAlarm(this.room);
        if (this.extras.dome) {
          this.extras.dome.material.emissiveIntensity = this.room.alarm ? 3.2 : 1.2;
          this.extras.dome.rotation.y += dt * (this.room.alarm ? 6 : 0.4);
        }
        break;
      }
      case 'copperOre':
      case 'silverOre':
      case 'goldOre':
      case 'crystalOre': {
        // Ores pay the player cash every second while they stand. Gold Ore also pays gold.
        if (this.game.mode === 'solo' && this.room.owner === 'player') {
          this.game.addResource('cash', scaleBig(this.incomeAt(lvl), dt));
          const goldRate = this.goldAt(lvl);
          if (goldRate) this.game.addResource('gold', scaleBig(goldRate, dt));
        }
        break;
      }
      case 'cursedStation': {
        // Wayne's campaign: a built Cursed Station makes blood for the EVOLVE shop.
        const rate = this.game.story?.isWayne ? this.bloodAt(lvl) * (Number(this.room?.efficiency) || 1) : 0;
        if (rate > 0) {
          this.powered = true;
          this._bloodAccum = (this._bloodAccum || 0) + rate * dt;
          if (this._bloodAccum >= 1) {
            const gain = Math.floor(this._bloodAccum);
            this._bloodAccum -= gain;
            this.game.addBlood?.(gain, false);
          }
        }
        if (this.extras.crystal) this.extras.crystal.rotation.y += dt * (rate > 0 ? 1.6 : 0.2);
        if (this.extras.blood) this.extras.blood.material.emissiveIntensity = 1.2 + Math.sin((this.game.time || 0) * 2.4) * 0.5;
        break;
      }
      case 'bed':
      case 'armory':
      default:
        break;
    }
  }

  /** Chosen toughest monsters for helpers to fight. opts.nodes lets the Assault Team target enemy Wayne's nodes. */
  _nearestMonster(x, z, radius, filter = null, opts = null) {
    let best = null, bd = radius;
    const nodes = Boolean(opts?.nodes) && !this.game.story?.isWayne;
    for (const m of this.game.monsters || []) {
      if (!m.alive || m.pinned) continue;
      const nodeTarget = nodes && m.isNode && m.team === 'wayne';
      if (!nodeTarget && !m.visibleToTurrets?.()) continue;
      if (filter && !filter(m)) continue;
      const d = m.distTo ? m.distTo(x, z) : Math.hypot(m.x - x, m.z - z);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  /** A monster counts as a hunter when it chases, attacks or breaks into a room. */
  _isHunterMonster(m) {
    if (!m || !m.alive) return false;
    if (m.target?.alive) return true;
    return ['hunt', 'attack', 'door', 'smash'].includes(m.state);
  }

  _assaultMode() { return this.game.helperMode === 'defend' ? 'defend' : 'hunt'; }

  /** A point just outside each owned room door where the Assault Team patrols the hall. */
  _ownedDoorPoints() {
    const world = this.game.world;
    const pts = [];
    for (const r of world?.rooms || []) {
      if (r.owner !== 'player' || !r.door) continue;
      const side = r.door.side;
      let ox = 0, oz = 0;
      if (side === 'south') oz = 1.8;
      else if (side === 'north') oz = -1.8;
      else if (side === 'east') ox = 1.8;
      else if (side === 'west') ox = -1.8;
      let p = { x: r.door.x + ox, z: r.door.z + oz };
      if (!ox && !oz && world.nearestOpen) p = world.nearestOpen(r.door.x, r.door.z);
      pts.push(p);
    }
    return pts;
  }

  /** Defender attacks any monster that comes close to it or the player. */
  _pickDefenderTarget() {
    const close = this._nearestMonster(this.x, this.z, 5.5);
    if (close) return close;
    const p = this.game.player;
    if (p?.alive) {
      const guard = this.helperGuardRadiusAt(this.level);
      return this._nearestMonster(p.x, p.z, Math.max(5.5, guard));
    }
    return null;
  }

  /** Assault Team: hunt mode tracks hunters, bosses, mini bosses and enemy Wayne's nodes anywhere; defend mode guards owned doors. */
  _pickAssaultTarget() {
    const nodeOpts = { nodes: true };
    if (this._assaultMode() === 'hunt') {
      return this._nearestMonster(this.x, this.z, Infinity, (m) => this._isHunterMonster(m), nodeOpts)
        || this._nearestMonster(this.x, this.z, Infinity, null, nodeOpts);
    }
    const doors = (this.game.world?.rooms || []).filter((r) => r.owner === 'player' && r.door).map((r) => r.door);
    const nodeAllowed = !this.game.story?.isWayne;
    let best = null, bd = Infinity;
    for (const m of this.game.monsters || []) {
      if (!m.alive || m.pinned) continue;
      const nodeTarget = nodeAllowed && m.isNode && m.team === 'wayne';
      if (!nodeTarget && !m.visibleToTurrets?.()) continue;
      const d = m.distTo ? m.distTo(this.x, this.z) : Math.hypot(m.x - this.x, m.z - this.z);
      const nearDoor = doors.some((d0) => Math.hypot(m.x - d0.x, m.z - d0.z) <= 8);
      if (d > 5.5 && !nearDoor) continue;
      const score = nearDoor ? d : d + 0.5;
      if (score < bd) { bd = score; best = m; }
    }
    return best;
  }

  /** Walk toward a point using the tile path when walls block the straight line. */
  _moveHelperTo(tx, tz, dt, speed, stopAt = 0) {
    const goalDist = Math.hypot(tx - this.x, tz - this.z);
    if (goalDist <= stopAt + 0.04) return;
    const world = this.game.world;
    if (!world?.path || (world.lineOfSight && world.lineOfSight(this.x, this.z, tx, tz))) {
      this._stepToward(tx, tz, dt, speed, stopAt);
      return;
    }
    this._helperRepathT = (this._helperRepathT || 0) - dt;
    const moved = !this._helperGoal || Math.hypot(this._helperGoal.x - tx, this._helperGoal.z - tz) > 1.5;
    if (!this._helperPath || moved || this._helperRepathT <= 0) {
      this._helperGoal = { x: tx, z: tz };
      this._helperRepathT = 1.1;
      this._helperPath = world.path({ x: this.x, z: this.z }, { x: tx, z: tz }, false);
      this._helperPathIdx = 0;
    }
    if (this._helperPath && this._helperPathIdx < this._helperPath.length) {
      const wp = this._helperPath[this._helperPathIdx];
      if (Math.hypot(wp.x - this.x, wp.z - this.z) < 0.45) { this._helperPathIdx++; return; }
      this._stepToward(wp.x, wp.z, dt, speed, 0.1);
    } else {
      this._stepToward(tx, tz, dt, speed, stopAt);
    }
  }

  /** Patrol the hall between owned room doors. */
  _helperPatrol(dt, speed) {
    const pts = this._ownedDoorPoints();
    if (!pts.length) {
      if (Math.hypot(this.x - this.homeX, this.z - this.homeZ) > 0.4) this._moveHelperTo(this.homeX, this.homeZ, dt, speed, 0.25);
      return;
    }
    const idx = Math.max(0, (this._patrolIdx || 0) % pts.length);
    const goal = pts[idx];
    if (Math.hypot(goal.x - this.x, goal.z - this.z) < 0.9) {
      this._patrolWait = (this._patrolWait || 0) - dt;
      if (this._patrolWait <= 0) {
        this._patrolIdx = (idx + 1) % pts.length;
        this._patrolWait = 0.7;
      }
      return;
    }
    this._moveHelperTo(goal.x, goal.z, dt, speed, 0.6);
  }

  _stepToward(tx, tz, dt, speed, stopAt = 0) {
    const dx = tx - this.x, dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    if (d <= stopAt + 0.03) return;
    this.facing = Math.atan2(dx, dz);
    const step = Math.min(d - stopAt, speed * dt);
    const res = this.game.world?.moveWithCollision
      ? this.game.world.moveWithCollision(this.x, this.z, (dx / d) * step, (dz / d) * step, 0.4, false)
      : { x: this.x + (dx / d) * step, z: this.z + (dz / d) * step };
    if (Number.isFinite(res?.x) && Number.isFinite(res?.z)) { this.x = res.x; this.z = res.z; }
    this._moveT = 0.18;
    this._walkPhase = (this._walkPhase || 0) + dt;
  }

  /** Defenders follow and guard the player. Assault Team hunts or patrols by the Armory order. */
  _updateHelper(dt) {
    const lvl = this.level;
    const armory = this.armoryLevel();
    if (this._armoryTier !== armory) {
      const prevMax = this.maxHp || 1;
      const ratio = Math.max(0, Math.min(1, (this.hp ?? prevMax) / prevMax));
      this._armoryTier = armory;
      this.maxHp = this.helperMaxHpAt(lvl, armory);
      this.hp = Math.max(1, Math.round(this.maxHp * ratio));
      this.rebuild(armory + 1);
      this.group.position.set(this.x, 0, this.z);
      this.group.rotation.y = this.facing;
      this._requestGearModels(armory);
    }
    this.attackCd = Math.max(0, (this.attackCd || 0) - dt);
    const isGuard = this.kind === 'guardHelper';
    const speed = this.def.speed || (isGuard ? 4.2 : 3.8);
    const range = this.helperRangeAt(lvl, armory);
    let target = null;
    if (isGuard) {
      const p = this.game.player;
      target = this._pickDefenderTarget();
      if (target) {
        const td = Math.hypot(target.x - this.x, target.z - this.z);
        if (td > range) this._moveHelperTo(target.x, target.z, dt, speed, Math.max(0.8, range - 0.6));
      } else {
        // Defenders guard the room they are placed in. They follow the player only inside that room.
        const sameRoom = p?.alive && (this.room?.contains?.(p.x, p.z) || this.game.world?.roomAt?.(p.x, p.z) === this.room);
        if (sameRoom && Math.hypot(this.x - p.x, this.z - p.z) > 1.9) {
          this._moveHelperTo(p.x, p.z, dt, speed, 1.6);
        } else if (Math.hypot(this.x - this.homeX, this.z - this.homeZ) > 0.6) {
          this._moveHelperTo(this.homeX, this.homeZ, dt, speed, 0.4);
        }
      }
    } else {
      target = this._pickAssaultTarget();
      if (target) {
        const td = Math.hypot(target.x - this.x, target.z - this.z);
        if (td > range) this._moveHelperTo(target.x, target.z, dt, speed, Math.max(0.8, range - 0.9));
      } else {
        this._helperPatrol(dt, speed);
      }
    }
    if (target) {
      const d = Math.hypot(target.x - this.x, target.z - this.z);
      if (d <= range + 0.4) {
        this.facing = Math.atan2(target.x - this.x, target.z - this.z);
        if (this.attackCd <= 0) {
          this.attackCd = 1 / this.helperRateAt(lvl, armory);
          const dmg = this.helperDamageAt(lvl, armory) * (this.game.playerDamageMult?.(this.room) ?? 1);
          target.takeDamage(dmg, isGuard ? 'helper' : 'assault', { x: this.x, z: this.z });
          this.game.effects.tracer(this.x, 1.15, this.z, target.x, target.hitY ?? 1.2, target.z, isGuard ? '#8fb4ff' : '#ff9a5c');
          this.game.audio.play('hit', { volume: 0.4 });
          this.game.emitNoise(this.x, this.z, 10, 'combat');
          this._attackT = 0.24;
        }
      }
    }
    this._attackT = Math.max(0, (this._attackT || 0.24) - dt);
    this._moveT = Math.max(0, (this._moveT || 0) - dt);
    const moving = this._moveT > 0;
    this.group.position.set(this.x, moving ? Math.abs(Math.sin(this.game.time * 10)) * 0.025 : 0, this.z);
    let diff = ((this.facing - this.group.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.group.rotation.y += diff * Math.min(1, dt * 10);
    this.extras?.helperRig?.update(dt, { moving, attacking: (this._attackT || 0) > 0.05, speed });
  }

  /** Enemy-Wayne rooms in survivor campaigns fire without draining the player's power. */
  _power(cost) {
    if (this.room?.wayneOwned && this.room.owner !== 'player') return true;
    return this.game.usePower(cost);
  }

  _trapTargets(x, z, reach) {
    if (this.room?.wayneOwned) return this.game.storyDefenseTargets?.(x, z, reach, this.room) || [];
    return this.game.monsters.filter((m) => m.alive && !m.isNode && !m.isStoryWayne && m.distTo(x, z) < reach);
  }

  /** Bosses and mini bosses, including story bosses and secret bosses. */
  _wayneRevengeBoss(m) {
    return Boolean(m && (m.isBoss || m.isMini || m.isSecretBoss || m.isStoryBoss));
  }

  /** Nearest attackable enemy for Wayne's Revenge. Ally NPCs, nodes and Wayne himself are ignored. */
  _wayneRevengeTarget(range) {
    let best = null, bd = Infinity;
    for (const m of this.game.monsters || []) {
      if (!m.alive || m.pinned || m.isNode || m.isStoryWayne || m.isWayneAlly || m.team === 'wayne') continue;
      if (typeof m.visibleToTurrets === 'function' && !m.visibleToTurrets()) continue;
      const d = m.distTo ? m.distTo(this.slot.x, this.slot.z) : Math.hypot(m.x - this.slot.x, m.z - this.slot.z);
      const reach = range * (m.turretRangeMult ?? 1);
      if (d < reach && d < bd) { bd = d; best = m; }
    }
    return best;
  }

  _findTarget(range) {
    if (this.room?.wayneOwned) return this.game.storyDefenseTarget?.(this.slot.x, this.slot.z, range, this.room) || null;
    let best = null, bd = Infinity;
    for (const m of this.game.monsters) {
      if (!m.alive || m.pinned || m.isNode || !m.visibleToTurrets()) continue;
      const d = m.distTo(this.slot.x, this.slot.z);
      // Turrets fire through walls: only range and stealth matter.
      const reach = range * (m.turretRangeMult ?? 1);
      if (d < reach && d < bd) {
        bd = d;
        best = m;
      }
    }
    return best;
  }

  damage(amount, source = 'monster', attacker = null) {
    if (this.dead) return;
    this.hp -= amount;
    this.game.effects.spawnBurst(this.slot.x, 0.6, this.slot.z, '#8a6a42', 5, 1.2);
    if (Math.random() < 0.3) this.game.effects.decal?.('scorch', this.slot.x, this.slot.z, 0.7, { opacity: 0.38, life: 16 });
    if (this.hp <= 0) this.destroy(attacker);
  }

  repair(amount) {
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const healed = this.hp - before;
    if (healed > 0.5) {
      this._repairAcc = (this._repairAcc || 0) + healed;
      const now = this.game.time || 0;
      if (now - (this._repairFloatAt ?? -9) > 0.7) {
        this._repairFloatAt = now;
        this.game.floatText?.(`+${Math.round(this._repairAcc)}`, this.slot.x, this.slot.z, 'heal', { y: 1.7, maxLife: 0.9 });
        this._repairAcc = 0;
      }
    }
  }

  upgrade(quiet = false) {
    if (this.dead || !this.def.upgrade || !this.built) return false;
    this.level++;
    this.maxHp = this.isHelper ? this.helperMaxHpAt(this.level) : this.def.hp * structureItemMult(this) * (1 + 0.5 * (this.level - 1)) * Math.max(1, astraOf(this).structureHpMult || 1);
    this.hp = this.maxHp;
    if (!quiet) this.rebuild();
    if (this.room.door) this.game.world.refreshDoor(this.room);
    this.game.checkWayneDiamond?.(this.room);
    return true;
  }

  rebuild(visualLevel = null) {
    this._flash = null;
    this.fireT = 0;
    this.trapAnimT = 0;
    const old = this.group;
    const pos = old.position.clone();
    const ry = old.rotation.y;
    old.removeFromParent();
    const i = this.game.tempObjects.indexOf(old);
    if (i >= 0) this.game.tempObjects.splice(i, 1);
    const buildLevel = visualLevel ?? (this.isHelper ? Math.max(1, (this._armoryTier >= 0 ? this._armoryTier : this.armoryLevel()) + 1) : this.level);
    this.group = buildStructure(this.kind, buildLevel);
    this.group.position.copy(pos);
    this.group.rotation.y = ry;
    this.group.scale.setScalar(1);
    // Taps find the structure through this reference, so set it again on the
    // new model (it was only set once, when the structure was first built).
    this.group.userData.structure = this;
    this.group.traverse((o) => { if (o.isMesh) o.castShadow = this.game.quality.shadows; });
    this.extras = this.group.userData.extras || {};
    this.game.scene.add(this.group);
    this.game.tempObjects.push(this.group);
    this._applyCosmetic();
  }

  destroy(attacker = null) {
    if (this.dead) return;
    this.dead = true;
    this.game.effects.spawnBurst(this.slot.x, 0.5, this.slot.z, '#7a5a3a', 18, 2.6);
    this.game.effects.spawnBurst(this.slot.x, 0.8, this.slot.z, '#e8a743', 8, 2);
    this.game.effects.muzzleFlash?.(this.slot.x, 0.8, this.slot.z, '#e8a743', 1.6);
    this.game.effects.decal?.('scorch', this.slot.x, this.slot.z, 1.2, { opacity: 0.55, life: 20 });
    this.group.removeFromParent();
    this.slot.structure = null;
    const i = this.room.structures.indexOf(this);
    if (i >= 0) this.room.structures.splice(i, 1);
    const j = this.game.structures.indexOf(this);
    if (j >= 0) this.game.structures.splice(j, 1);
    if (this.room.door) this.game.world.refreshDoor(this.room);
    this.game.audio.play('doorBreak', { volume: 0.4 });
    this.game.onStructureDestroyed?.(this, attacker);
  }

  salvage() {
    if (this.dead) return { cash: 0, scrap: 0, power: 0, ore: 0 };
    const refund = {
      cash: Math.round((this.def.cost.cash || 0) * 0.5 * this.level),
      scrap: Math.round((this.def.cost.scrap || 0) * 0.5 * this.level),
      power: Math.round((this.def.cost.power || 0) * 0.5 * this.level),
      ore: Math.round((this.def.cost.ore || 0) * 0.5 * this.level)
    };
    this.destroy();
    return refund;
  }
}

