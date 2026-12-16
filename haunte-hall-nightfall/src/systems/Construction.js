/**
 * Construction.js — placeable structures with build progress, health,
 * uncapped upgrades and per-structure behaviour (turrets, traps,
 * generators, cameras, stations, alarms).
 */
import * as THREE from 'three';
import { buildStructure } from '../core/Assets.js';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { STRUCTURES } from '../data/content.js';
import { clamp, doublingCost, CURRENCY_CAP } from '../core/utils.js';

// Library models that replace a code-built structure once loaded. They are
// requested on demand so the boot preload stays small.
const KIND_LIBRARY = {
  copperOre: 'lib:ore_stone_pile',
  goldOre: 'lib:gold_bar',
  crystalOre: 'lib:crystal_cluster',
  medStation: 'lib:medical_box',
  repairStation: 'lib:repair_bench'
};

export class Structure {
  constructor(game, room, kind, slot, level = 1) {
    this.game = game;
    this.room = room;
    this.kind = kind;
    this.def = STRUCTURES[kind];
    this.slot = slot;
    this.level = level;
    this.maxHp = this.def.hp * (1 + 0.5 * (level - 1));
    this.hp = this.maxHp;
    this.built = false;
    this.buildProgress = 0;
    this.dead = false;
    this.cooldown = Math.random() * 0.5;
    this.angle = 0;
    this.disabledUntil = 0;
    this.powerAccum = 0;
    this.noiseTimer = 0;
    this.repairTimer = 0;
    this.structureType = 'structure';

    this.group = buildStructure(kind, level);
    this.group.position.set(slot.x, 0, slot.z);
    this.group.rotation.y = room.door.side === 'south' ? Math.PI : 0;
    this.group.scale.setScalar(0.5);
    this.extras = this.group.userData.extras || {};
    game.scene.add(this.group);

    slot.structure = this;
    room.structures.push(this);
    game.structures.push(this);
    // Barricades and alarms change the door maximum immediately.
    if (this.def.doorArmor && game.world) game.world.refreshDoor(room);
    this._requestLibraryModel();
  }

  /** Swap in the real library model when it arrives; the fallback stays until then. */
  _requestLibraryModel() {
    const key = KIND_LIBRARY[this.kind];
    if (!key || ModelLibrary.has(key)) return;
    ModelLibrary.load(key).then((model) => {
      if (model && !this.dead && this.game.structures?.includes(this)) this.rebuild();
    }).catch(() => {});
  }

  get disabled() { return this.game.time < this.disabledUntil; }

  get maxLevel() { return this.def.upgrade ? Infinity : 1; }

  /** Per-level effect values. UI and update() share these, so text is correct. */
  incomeAt(level = this.level) {
    if (this.kind === 'bed') return (this.def.income || 0) * level;
    if (this.kind === 'goldOre') return (this.def.income || 0) * 2 ** Math.max(0, level - 1);
    return this.def.income || 0;
  }
  turretDamageAt(level = this.level) {
    return (this.def.damage || 0) + (level - 1) * (this.def.damagePerLevel || 0);
  }
  turretFireRateAt(level = this.level) {
    return (this.def.fireRate || 0) + (level - 1) * (this.def.fireRatePerLevel || 0);
  }
  turretRangeAt(level = this.level) {
    return (this.def.range || 0) + Math.max(0, level - 1) * (this.def.rangePerLevel || 0);
  }
  goldAt(level = this.level) {
    return (this.def.gold || 0) * 2 ** Math.max(0, level - 1);
  }
  // Repair station: each level repairs more health per tick and ticks faster.
  repairAmountAt(level = this.level) {
    return (this.def.repair || 0) + Math.max(0, level - 1) * (this.def.repairPerLevel || 0);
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
  // Generator output doubles with every upgrade: electric 8, 16, 32, 64...
  // and scrap 0.5, 1, 2, 4...
  generatorPowerAt(level = this.level) {
    return (this.def.power || 0) * 2 ** Math.max(0, level - 1);
  }
  generatorScrapAt(level = this.level) {
    return (this.def.scrap || 0) * 2 ** Math.max(0, level - 1);
  }
  splashAt(level = this.level) {
    return (this.def.splash || 0) + Math.max(0, level - 1) * (this.def.splashPerLevel || 0);
  }
  bleedAt(level = this.level) {
    return (this.def.bleed || 0) + Math.max(0, level - 1) * (this.def.bleedPerLevel || 0);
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
      this.buildProgress += dt;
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

    const now = this.game.time;
    const lvl = this.level;
    const def = this.def;

    switch (this.kind) {
      case 'turret': {
        this.cooldown -= dt;
        const target = this._findTarget(this.turretRangeAt(lvl));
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
          if (this.game.usePower(cost)) {
            this.cooldown = 1 / this.turretFireRateAt(lvl);
            const dmg = this.turretDamageAt(lvl) * (this.game.playerDamageMult?.(this.room) ?? 1);
            const mx = this.slot.x + Math.sin(this.angle) * 0.7;
            const mz = this.slot.z + Math.cos(this.angle) * 0.7;
            this.game.effects.tracer(mx, 1.35, mz, target.x, target.hitY ?? 1.2, target.z, '#ffd27a');
            this.game.effects.spawnBurst(mx, 1.35, mz, '#ffcf7a', 4, 1.5);
            target.takeDamage(dmg, 'turret', { x: this.slot.x, z: this.slot.z });
            this.game.audio.play('turret', { volume: 0.75 });
            this.game.emitNoise(this.slot.x, this.slot.z, 20, 'turret');
          }
        }
        break;
      }
      case 'missile': {
        this.cooldown -= dt;
        const target = this._findTarget(this.turretRangeAt(lvl));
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
        if (target && this.cooldown <= 0 && this.game.usePower(def.powerPerShot)) {
          this.cooldown = 1 / this.turretFireRateAt(lvl);
          const dmg = this.turretDamageAt(lvl) * (this.game.playerDamageMult?.(this.room) ?? 1);
          const splash = this.splashAt(lvl);
          const mx = this.slot.x + Math.sin(this.angle) * 0.8;
          const mz = this.slot.z + Math.cos(this.angle) * 0.8;
          this.game.effects.tracer(mx, 1.5, mz, target.x, target.hitY ?? 1.2, target.z, '#ffb45a');
          this.game.effects.spawnBurst(target.x, 1.1, target.z, '#ffb45a', 16, 3.2);
          this.game.effects.spawnBurst(target.x, 0.7, target.z, '#ff5a2a', 10, 2.4);
          for (const m of [...this.game.monsters]) {
            if (!m.alive) continue;
            const d = Math.hypot(m.x - target.x, m.z - target.z);
            if (d > splash) continue;
            m.takeDamage(dmg * (m === target ? 1 : 0.7), 'missile', { x: this.slot.x, z: this.slot.z });
            m.applySlow?.(0.2, 0.6);
          }
          this.game.audio.play('turret', { volume: 1 });
          this.game.audio.play('doorBreak', { volume: 0.3 });
          this.game.emitNoise(this.slot.x, this.slot.z, 26, 'missile');
          this.game.shake?.(0.1);
        }
        break;
      }
      case 'impaler': {
        this.cooldown -= dt;
        const target = this._findTarget(this.turretRangeAt(lvl));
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
        if (target && this.cooldown <= 0 && this.game.usePower(def.powerPerShot)) {
          this.cooldown = 1 / this.turretFireRateAt(lvl);
          const dmgMult = this.game.playerDamageMult?.(this.room) ?? 1;
          const dmg = this.turretDamageAt(lvl) * dmgMult;
          const mx = this.slot.x + Math.sin(this.angle) * 0.7;
          const mz = this.slot.z + Math.cos(this.angle) * 0.7;
          this.game.effects.tracer(mx, 1.35, mz, target.x, target.hitY ?? 1.2, target.z, '#9fe8ff');
          this.game.effects.spawnBurst(mx, 1.35, mz, '#c8f7ff', 6, 1.6);
          this.game.audio.play('impale', { volume: 0.85 });
          const wasPinned = target.impale?.(this.bleedAt(lvl) * dmgMult, this);
          if (wasPinned) this.game.ui.toast(`Impaler pinned ${target.name}. It bleeds out.`, 'good');
          target.takeDamage(dmg, 'impaler', { x: this.slot.x, z: this.slot.z });
          this.game.audio.play('turret', { volume: 0.5 });
          this.game.emitNoise(this.slot.x, this.slot.z, 18, 'impaler');
        }
        break;
      }
      case 'electricTrap': {
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
          const hit = this.game.monsters.filter((m) => m.alive && m.distTo(this.slot.x, this.slot.z) < def.range + lvl * 0.12);
          if (hit.length && this.game.usePower(def.powerPerTrigger)) {
            this.cooldown = def.interval;
            const trapMult = this.game.playerDamageMult?.(this.room) ?? 1;
            for (const m of hit) {
              m.takeDamage((def.damage + (lvl - 1) * 6) * trapMult, 'trap');
              m.applySlow(0.35, 0.7);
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
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
          this.cooldown = 0.4;
          for (const m of this.game.monsters) {
            if (!m.alive) continue;
            if (m.distTo(this.slot.x, this.slot.z) < def.range) {
              m.applySlow(Math.min(0.85, def.slow + (lvl - 1) * 0.04), 1.4);
              if (Math.random() < 0.25) this.game.effects.spawnBurst(m.x, 0.1, m.z, '#4a6a63', 2, 0.6);
            }
          }
        }
        break;
      }
      case 'generator': {
        const engineerBonus = this.game.mode === 'solo' && this.game.player?.def.id === 'theo' && this.room === this.game.playerRoom ? 1.2 : 1;
        const gain = this.generatorPowerAt(lvl) * engineerBonus * dt;
        this.game.addResource('power', gain);
        const scrapGain = this.generatorScrapAt(lvl) * dt;
        if (this.room.owner === 'player') this.game.addResource('scrap', scrapGain);
        else if (this.room.owner === 'bot' && this.room.ai) this.room.ai.scrap += scrapGain;
        this.powerAccum += gain;
        this.noiseTimer -= dt;
        if (this.noiseTimer <= 0) {
          this.noiseTimer = 3.2;
          this.game.emitNoise(this.slot.x, this.slot.z, 8, 'generator');
        }
        if (this.extras.fan) this.extras.fan.rotation.z += dt * (9 + lvl * 2);
        break;
      }
      case 'camera': {
        const range = def.range + (lvl - 1) * 2;
        if (this.game.usePower(def.powerDrain * dt)) {
          for (const m of this.game.monsters) {
            if (!m.alive) continue;
            // Shadow and a Mimic disguise are invisible to cameras.
            const camRange = m.cameraRange ? m.cameraRange(range) : range;
            if (camRange > 0 && m.distTo(this.slot.x, this.slot.z) < camRange) this.game.revealMonster(m, 0.5);
          }
        }
        if (this.extras.head) this.extras.head.rotation.y += dt * 0.6;
        break;
      }
      case 'repairStation': {
        if (this.game.usePower(def.powerDrain * dt)) {
          this.repairTimer += dt;
          const interval = this.repairIntervalAt(lvl);
          if (this.repairTimer >= interval) {
            this.repairTimer -= interval;
            const amount = this.repairAmountAt(lvl);
            // Keep the door standing while monsters hit it.
            const door = this.room.door;
            if (door && !door.broken && door.hp < door.maxHp) {
              this.game.world.repairDoor(this.room, amount);
            }
            // Also patch one damaged structure per tick.
            const t = this.room.structures.find((s) => !s.dead && s !== this && s.built && s.hp < s.maxHp);
            if (t) t.hp = Math.min(t.maxHp, t.hp + amount);
          }
        }
        break;
      }
      case 'medStation': {
        if (this.game.usePower(def.powerDrain * dt)) {
          const heal = (def.heal + (lvl - 1) * 2.5) * dt;
          const r = this.room;
          const targets = this.game.allSurvivors().filter((s) => s.alive && s.x >= r.minX && s.x <= r.maxX && s.z >= r.minZ && s.z <= r.maxZ);
          for (const s of targets) s.heal(heal);
        }
        break;
      }
      case 'researchStation': {
        const researchBonus = this.game.mode === 'solo' && this.game.player?.def.id === 'kestrel' && this.room === this.game.playerRoom ? 1.25 : 1;
        this.game.addResource('research', (def.research + (lvl - 1) * 0.35) * researchBonus * dt);
        break;
      }
      case 'alarm': {
        if (!this.room.alarm) {
          const range = def.range + (lvl - 1) * 1.5;
          const near = this.game.monsters.some((m) => {
            if (!m.alive) return false;
            const alarmRange = m.alarmRange ? m.alarmRange(range) : range;
            return alarmRange > 0 && m.distTo(this.slot.x, this.slot.z) < alarmRange;
          });
          if (near) this.game.triggerAlarm(this.room);
        }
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
          this.game.addResource('cash', this.incomeAt(lvl) * dt);
          const goldRate = this.goldAt(lvl);
          if (goldRate) this.game.addResource('gold', goldRate * dt);
        }
        break;
      }
      case 'bed':
      default:
        break;
    }
  }

  _findTarget(range) {
    let best = null, bd = Infinity;
    for (const m of this.game.monsters) {
      if (!m.alive || m.pinned || !m.visibleToTurrets()) continue;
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
    if (this.hp <= 0) this.destroy(attacker);
  }

  repair(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  upgrade() {
    if (this.dead || !this.def.upgrade || !this.built) return false;
    this.level++;
    this.maxHp = this.def.hp * (1 + 0.5 * (this.level - 1));
    this.hp = this.maxHp;
    this.rebuild();
    if (this.room.door) this.game.world.refreshDoor(this.room);
    return true;
  }

  rebuild() {
    const old = this.group;
    const pos = old.position.clone();
    const ry = old.rotation.y;
    old.removeFromParent();
    const i = this.game.tempObjects.indexOf(old);
    if (i >= 0) this.game.tempObjects.splice(i, 1);
    this.group = buildStructure(this.kind, this.level);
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
  }

  destroy(attacker = null) {
    if (this.dead) return;
    this.dead = true;
    this.game.effects.spawnBurst(this.slot.x, 0.5, this.slot.z, '#7a5a3a', 18, 2.6);
    this.game.effects.spawnBurst(this.slot.x, 0.8, this.slot.z, '#e8a743', 8, 2);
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
    if (this.dead) return { cash: 0, scrap: 0, power: 0 };
    const refund = {
      cash: Math.round((this.def.cost.cash || 0) * 0.5 * this.level),
      scrap: Math.round((this.def.cost.scrap || 0) * 0.5 * this.level),
      power: Math.round((this.def.cost.power || 0) * 0.5 * this.level)
    };
    this.destroy();
    return refund;
  }
}

export const STRUCTURE_POWER_CAP = CURRENCY_CAP;
