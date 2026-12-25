function isInvisibleToMonster(monster, s) {
  return Boolean(s) && Boolean(monster && monster.game) && (monster.game.time || 0) < (s.invisibleUntil || 0);
}

/**
 * Monster.js — AI (or player-controlled) monster.
 * Perception uses line of sight and real noise positions only: no
 * omniscience. Memory, target utility, door breaking, retreat and
 * abilities are all handled here.
 */
import { buildMonster, buildSurvivor } from '../core/Assets.js';
import { buildZombieRig, buildConvertedZombieRig } from './ZombieRig.js';
import { ABILITIES, ROOM_TRAITS, SURVIVORS, aiSurvivorTeam, hunterScale } from '../data/content.js';
import { clamp, damp, dist } from '../core/utils.js';
import { liveDefense, scoreRoom } from '../core/MonsterBrain.js';
import { modsForGame } from '../core/Expansion.js';
import { astraMods } from '../core/Astra.js';

const STATE = {
  PATROL: 'patrol', INVESTIGATE: 'investigate', HUNT: 'hunt',
  DOOR: 'door', ATTACK: 'attack', RETREAT: 'retreat', SMASH: 'smash', DEAD: 'dead', CONTROL: 'control', PINNED: 'pinned'
};

export class Monster {
  constructor(game, def, spawn, opts = {}) {
    this.game = game;
    this.isClone = Boolean(opts.clone);
    this.modelDef = def;
    this.def = this.isClone ? { ...def, id: 'clone', name: `${def.name} Clone`, abilities: [] } : def;
    this.name = this.def.name;
    this.isPlayer = Boolean(opts.playerControlled);
    this.isZombie = Boolean(opts.zombie);
    this.isBoss = Boolean(opts.boss);
    this.isConverted = Boolean(opts.converted);
    this.huntPlayer = Boolean(opts.huntPlayer);
    this.zombieKind = def.zombieKind || def.bossKind || null;
    this.waveTag = opts.waveTag || 0;
    this.convertedFrom = opts.convertedDef?.id || null;
    this.night = opts.night || 1;
    if (opts.zombie) {
      this.rig = opts.converted && opts.convertedDef ? buildConvertedZombieRig(opts.convertedDef) : buildZombieRig(def);
    } else {
      // Appearance variant (Gothic Expansion look) for hunters and the player monster.
      const look = !this.isClone && game?.save?.getLook ? game.save.getLook('monster', def.id) : null;
      this.rig = buildMonster(def, { look });
    }
    this.mesh = this.rig.group;
    this.mesh.position.set(spawn.x, 0, spawn.z);
    game.scene.add(this.mesh);
    if (this.isClone) {
      this.mesh.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map(ghostMaterial) : ghostMaterial(o.material);
      });
    }

    this.x = spawn.x;
    this.z = spawn.z;
    this.spawn = { ...spawn };
    this.radius = def.stats.radius;
    this.facing = Math.random() * Math.PI * 2;
    // AI hunters grow with the night and your built upgrades, up to safe caps.
    // Player-controlled monsters keep their own base stats.
    const hs = this.isPlayer ? { hp: 1, speed: 1, damage: 1, doorDamage: 1 }
      : (opts.scale || hunterScale(this.night, opts.power || 0));
    this.hunterScale = hs;
    this.maxHp = Math.round(def.stats.hp * hs.hp * (opts.hpMult || 1));
    this.hp = this.maxHp;
    this.speedBase = def.stats.speed * hs.speed * (opts.speedMult || 1);
    this.damageMult = opts.damageMult || 1;
    this.damageScale = hs.damage;
    this.doorScale = hs.doorDamage * (opts.doorMult || 1);
    this.attackCdMult = this.isBoss && this.zombieKind === 'stalker' ? 0.62 : this.isBoss && (this.zombieKind === 'brute' || this.zombieKind === 'abomination') ? 1.3 : 1;
    this.feast = false;
    this.speed = 0;
    this.alive = true;
    this.state = this.isPlayer ? STATE.CONTROL : STATE.PATROL;
    this.target = null;
    this.prey = null;
    this.memory = null;
    this.heard = null;
    this.path = null;
    this.pathIndex = 0;
    this.repathTimer = 0;
    this.perceiveTimer = 0;
    this.attackCd = 0;
    this.doorRoom = null;
    this.doorHitTimer = 0;
    this.abilityCd = {};
    this.slowUntil = 0;
    this.slowFactor = 0;
    this.pinned = false;
    this.pinnedBy = null;
    this.bleedDps = 0;
    this._bleedFx = 0;
    this.burnDps = 0;
    this.burnUntil = 0;
    this._burnFx = 0;
    this.revealedUntil = 0;
    this.secOutlinedUntil = 0;
    this.markedUntil = 0;
    this.markBonus = 0;
    this.stealthUntil = 0;
    this.undetectedBySecurity = false;
    this.cameraRangeMult = 1;
    this.alarmRangeMult = 1;
    this.noiseMult = 1;
    this.disguised = false;
    this.hasMimic = false;
    this.hasInfiltrator = false;
    this.disguiseRig = null;
    this.disguiseSpeed = 0.72;
    this.turretRangeMult = 1;
    this.cloneCount = 2;
    this.cloneLife = 24;
    this.life = opts.life || 0;
    this.cloneOwner = opts.owner || null;
    this.patrolRoom = null;
    this.patrolGoal = null;
    this.smashTarget = null;
    this.brain = this.isClone ? null : { avoid: {}, avoidTried: {} };
    this._attemptRoom = null;
    this.roarT = 0;
    this.chargeT = 0;
    this.specialCd = 2.2;
    this.summonCd = 5;
    this.dodgeCd = 0;
    this.auraUntil = 0;
    this.scentTimer = Math.random() * 0.45;
    this.soundTimer = 1.5 + Math.random() * 5;
    this.retreatT = 0;
    this.footTimer = 0;
    this.stamina = 100;
    this.maxStamina = 100;
    this.kills = 0;
    this.damageDealt = 0;
    this.lastAttacker = null;
    for (const a of this.def.abilities) this.abilityCd[a] = Math.random() * 3;
    if (this.isClone && opts.doorRoom) {
      this.doorRoom = opts.doorRoom;
      this.state = STATE.DOOR;
    }
    this.rig.setAnim('idle');
  }

  get hitY() { return 1.4; }

  distTo(x, z) { return dist(this.x, this.z, x, z); }

  visibleToTurrets() {
    if (!this.alive || this.disguised) return false;
    if (this.game.time < this.stealthUntil) return false;
    return true;
  }

  /** Shadow and a Mimic disguise hide from cameras and alarms. Turrets still see Shadow. */
  hiddenFromSecurity() {
    return this.disguised || this.undetectedBySecurity;
  }

  cameraRange(radius) {
    return this.hiddenFromSecurity() ? 0 : radius * this.cameraRangeMult;
  }

  alarmRange(radius) {
    return this.hiddenFromSecurity() ? 0 : radius * this.alarmRangeMult;
  }

  grow(scale) {
    this.mesh.scale.multiplyScalar(scale);
    this.radius *= Math.sqrt(scale);
    if (this.disguiseRig) this.disguiseRig.group.scale.multiplyScalar(scale);
  }

  /** Mimic: wear a survivor disguise. Cannot attack while disguised. */
  setDisguised(on) {
    const want = Boolean(on);
    if (want === this.disguised) return true;
    if (want && (!this.hasMimic || !this.alive || this.isClone)) return false;
    this.disguised = want;
    this.mesh.visible = !want;
    if (want) {
      if (!this.disguiseRig) {
        const pool = aiSurvivorTeam();
        const idx = (Math.floor(Math.abs(this.spawn.x * 7 + this.spawn.z * 13)) + (this.night || 1)) % pool.length;
        this.disguiseRig = buildSurvivor(pool[idx] || SURVIVORS[0], {});
        this.game.scene.add(this.disguiseRig.group);
      }
      this.disguiseRig.group.visible = true;
      this.path = null;
      this.attackCd = Math.max(this.attackCd, 0.5);
      if (this.isPlayer) this.game.ui.toast('Disguised as a survivor. Security, turrets and survivors ignore you. ATK drops it.', 'good');
    } else {
      if (this.disguiseRig) this.disguiseRig.group.visible = false;
      if (this.isPlayer) this.game.ui.toast('Disguise dropped. You are a monster again.', 'bad');
    }
    return true;
  }

  /** Infiltrator: spawn two fake clones that march to a door and hit it as a squad. */
  spawnClones() {
    if (!this.hasInfiltrator || this.isClone) return false;
    const game = this.game;
    // Clones hit the door the player is at, else the nearest closed door to the player.
    let room = this.doorRoom;
    if (!room || room.door.broken) {
      room = null;
      let bestD = 30;
      for (const r of game.world.rooms) {
        if (!r?.door || r.door.broken) continue;
        const d = Math.hypot(r.door.approachX - this.x, r.door.approachZ - this.z);
        if (d < bestD) { bestD = d; room = r; }
      }
      if (!room) room = this._bestRoom(true) || null;
    }
    const offsets = [[-1.15, 0.9], [1.15, 0.9], [0, -1.3], [0.9, -0.7]];
    const count = Math.max(1, Math.min(4, Math.round(this.cloneCount || 2)));
    for (let i = 0; i < count; i++) {
      const off = offsets[i % offsets.length];
      const p = game.world.moveWithCollision(this.x, this.z, off[0], off[1], this.radius, true);
      const clone = new Monster(game, this.modelDef || this.def, { x: p.x, z: p.z }, {
        night: this.night, clone: true, owner: this, doorRoom: room || null, scale: this.hunterScale,
        damageMult: (this.damageMult || 1) * 0.8, hpMult: 0.3, speedMult: 1.05, life: this.cloneLife || 24
      });
      clone.spawn = { ...this.spawn };
      game.monsters.push(clone);
      game.effects.spawnBurst(p.x, 1.0, p.z, '#7fe0ff', 14, 2.4);
    }
    game.audio.play('ability');
    const countWord = count === 2 ? 'Two' : count === 3 ? 'Three' : count === 4 ? 'Four' : 'A';
    game.ui.toast(`${countWord} fake clone${count === 1 ? '' : 's'} split off${room ? ` for ${room.name}` : ''}!`, 'bad');
    game.emitNoise(this.x, this.z, 14, 'ability');
    return true;
  }

  takeDamage(amount, source = 'unknown', from = null) {
    if (!this.alive) return;
    // The Stalker boss dodges some blows and slips sideways.
    if (this.isBoss && this.zombieKind === 'stalker' && this.dodgeCd <= 0 && amount > 0) {
      this.dodgeCd = 3.2;
      if (Math.random() < 0.45) {
        const side = Math.random() < 0.5 ? 1 : -1;
        const ang = this.facing + side * Math.PI * 0.5;
        const res = this.game.world.moveWithCollision(this.x, this.z, Math.sin(ang) * 1.8, Math.cos(ang) * 1.8, this.radius, true);
        this.x = res.x; this.z = res.z;
        this.path = null;
        this.game.effects?.spawnBurst?.(this.x, 1.0, this.z, '#5cff6a', 8, 2);
        return;
      }
    }
    if (this.rig?.onHit) this.rig.onHit();
    // Short body flinch so every hit reads clearly, even on rigs with a stiff hit pose.
    if (!this.isPlayer && !this.isClone) { this._flinchT = 0.24; this._flinchSide = -(this._flinchSide || -1); }
    // Expansion: research, legendary equipment and collection bonuses vs bosses and zombies.
    if (this.game && source !== 'unknown' && !this.isPlayer) {
      const mods = modsForGame(this.game);
      amount *= (mods.collectionMult || 1);
      if (this.isBoss || this.isMini || this.isSecretBoss) amount *= 1 + (mods.bossDamage || 0);
      if (this.isZombie) amount *= 1 + (mods.zombieDamage || 0);
      // Astra Wrath of the Abyss / Lord of the Apocalypse boss damage bonus.
      if (this.isBoss || this.isMini || this.isSecretBoss || this.isStoryBoss) {
        const a = astraMods(this.game.save);
        if (a.bossDamageMult > 1) amount = Number.isFinite(amount * a.bossDamageMult) ? amount * a.bossDamageMult : 1e100;
      }
    }
    // Mutation defenses: armored hides blunt weapon blows; resistant/cursed hide from turrets and traps.
    if (this.mutations?.length && !this.isPlayer) {
      const weapon = source === 'player' || source === 'coop' || source === 'ability' || source === 'survivor';
      if (weapon && this.mutations.includes('armored')) amount *= 0.75;
      if ((source === 'turret' || source === 'trap') && this.mutantTurretResist) amount *= 1 - this.mutantTurretResist;
    }
    if (this.markedUntil > this.game.time && this.markBonus > 0) {
      amount *= 1 + this.markBonus;
    } else if (this.markBonus) {
      this.markBonus = 0;
    }
    if (this.disguised) {
      this.setDisguised(false);
      if (this.isPlayer) this.game.ui.toast('Your disguise broke!', 'bad');
    }
    const wasAtDoor = this.state === STATE.DOOR;
    const hotRoom = wasAtDoor ? this.doorRoom : null;
    this.hp -= amount;
    this.game.effects.spawnBurst(this.x, 1.2, this.z, '#8a2f26', 5, 1.7);
    if (!this.isClone) {
      this.game.effects.blood?.(this.x, 1.15, this.z, Math.min(16, 6 + amount * 0.06),
        from ? { x: this.x - from.x, z: this.z - from.z } : null);
    }
    this.hitFlash = 0.2;
    // Floating damage number, throttled so multi-hit attacks stay readable.
    const gameRef = this.game;
    if (!this.isClone && !this.isPlayer && gameRef?.floatText && amount >= 0.5) {
      const now = gameRef.time || 0;
      if (!this._dmgFloatAt || now - this._dmgFloatAt > 0.09) {
        this._dmgFloatAt = now;
        const kind = (source === 'player' || source === 'coop' || source === 'ability' || source === 'survivor') ? 'hit'
          : source === 'turret' ? 'turret' : source === 'trap' ? 'trap' : 'enemy';
        const text = amount >= 10 ? `${Math.round(amount)}` : amount.toFixed(1);
        gameRef.floatText(text, this.x, this.z, kind, { y: 2.1 + Math.min(0.5, (this.scale || 1) * 0.25), maxLife: 0.85, rise: 1.3 });
      }
    }
    // Hit stop on heavy weapon blows: a very short slow-down for weight.
    if (!this.isPlayer && !this.isClone && (source === 'player' || source === 'coop') && (amount >= 18 || this.isBoss || this.isMini) && gameRef) {
      gameRef.hitStop = Math.max(gameRef.hitStop || 0, 0.045);
      if (gameRef.camFx) gameRef.camFx.kick = Math.max(gameRef.camFx.kick || 0, 0.35);
    }
    // Defence brain: remember which room hurts. Predators do not retreat from pain.
    if (!this.isPlayer && this.brain && this.hp > 0) {
      const game = this.game;
      const room = hotRoom || (from ? game.world.roomAt(from.x, from.z) : null) || game.world.roomAt(this.x, this.z);
      if (room) game.noteMonsterIntel(room, 'hurt', Math.max(1, Math.round(amount)));
    }
    if (from) {
      this.memory = { x: from.x, z: from.z, t: this.game.time, lost: false };
      if (!this.prey) this.state = this.state === STATE.PATROL || this.state === STATE.DOOR ? STATE.INVESTIGATE : this.state;
      this.path = null;
    } else if (source === 'survivor' || source === 'player') {
      const atk = this.game.player;
      this.memory = { x: atk?.x ?? this.x, z: atk?.z ?? this.z, t: this.game.time, lost: false };
    }
    if (this.hp <= 0 && !this.untargetable) this.die();
  }

  applySlow(factor, duration) {
    if (this.pinned) return;
    this.slowFactor = Math.min(0.9, Math.max(this.slowFactor, factor));
    this.slowUntil = Math.max(this.slowUntil, this.game.time + duration);
  }

  /** Burning damage over time from flame traps. */
  applyBurn(dps, duration) {
    if (!this.alive) return;
    this.burnDps = Math.max(this.burnDps || 0, Number(dps) || 0);
    this.burnUntil = Math.max(this.burnUntil || 0, this.game.time + duration);
  }

  /** Security mark: marked monsters take more damage and can be slowed. */
  applyMark(bonus = 0, slow = 0, until = 0) {
    if (!this.alive) return;
    if (bonus > 0) {
      const active = this.markedUntil > this.game.time ? this.markBonus : 0;
      this.markBonus = Math.max(active, bonus);
      this.markedUntil = Math.max(this.markedUntil || 0, until);
    }
    if (slow > 0 && until > this.game.time) this.applySlow(slow, Math.max(0.2, until - this.game.time));
  }

  /** Impaler harpoon: pin the monster in place. It cannot move or attack and bleeds out. */
  impale(dps = 0, source = null) {
    if (!this.alive || this.pinned) return false;
    if (this.disguised) this.setDisguised(false);
    this.pinned = true;
    this.pinnedBy = source || null;
    this.bleedDps = Math.max(0, Number(dps) || 0);
    this.speed = 0;
    this.path = null;
    this.target = null;
    this.doorRoom = null;
    this.state = STATE.PINNED;
    this.attackCd = Math.max(this.attackCd, 0.6);
    this._bleedFx = 0.2;
    this.rig.speed = 0;
    this.rig.setAnim('idle');
    this.game.effects.spawnBurst(this.x, 1.25, this.z, '#9fe8ff', 12, 2.4);
    this.game.effects.spawnBurst(this.x, 1.05, this.z, '#8a2f26', 8, 2.0);
    return true;
  }

  hear(x, z, radius) {
    if (!this.alive || this.isClone) return;
    const d = dist(x, z, this.x, this.z);
    const hearing = this.def.stats.hearing + radius * 0.25;
    if (d < hearing) {
      const confidence = 1 - d / hearing;
      if (!this.heard || this.heard.confidence < confidence) {
        this.heard = { x, z, t: this.game.time, confidence };
      }
    }
  }

  /* ----------------------------- update ----------------------------- */
  update(dt) {
    if (!this.alive) {
      this.rig.update(dt);
      return;
    }
    if (this.pinned) {
      // Pinned by an Impaler: no movement, no attacks, no abilities. Bleed out.
      this.speed = 0;
      this.hp -= this.bleedDps * dt;
      this.hitFlash = Math.max(0, (this.hitFlash || 0) - dt);
      this._bleedFx = (this._bleedFx || 0) - dt;
      if (this._bleedFx <= 0) {
        this._bleedFx = 0.6;
        this.game.effects.spawnBurst(this.x, 1.0, this.z, '#7a1f1a', 4, 1.6);
        this.game.effects.spawnBurst(this.x, 0.25, this.z, '#5a1512', 3, 1.0);
      }
      if (this.hp <= 0) { this.hp = 0; this.die(); return; }
      this.rig.speed = 0;
      this.rig.setAnim('idle');
      this.rig.update(dt);
      this._sync(dt);
      this.mesh.position.y = 0;
      return;
    }
    const now = this.game.time;
    if (this.stunUntil && now >= this.stunUntil) this.stunUntil = 0;
    if (this.stunUntil) {
      this.speed = 0;
      this.rig.speed = 0;
      this.rig.setAnim('idle');
      this.rig.update(dt);
      this._sync(dt);
      this.mesh.position.y = 0;
      return;
    }
    if (now > this.slowUntil) this.slowFactor = 0;
    if (this.burnDps > 0) {
      if (now < this.burnUntil) {
        this.hp -= this.burnDps * dt;
        this._burnFx = (this._burnFx || 0) - dt;
        if (this._burnFx <= 0) {
          this._burnFx = 0.35;
          this.game.effects.spawnBurst(this.x, 0.9, this.z, '#ff8a3d', 3, 1.4);
        }
        if (this.hp <= 0) { this.hp = 0; this.die(); return; }
      } else {
        this.burnDps = 0;
      }
    }
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.roarT = Math.max(0, this.roarT - dt);
    this.chargeT = Math.max(0, this.chargeT - dt);
    this.hitFlash = Math.max(0, (this.hitFlash || 0) - dt);
    this.repathTimer -= dt;
    this.footTimer -= dt;
    for (const k in this.abilityCd) this.abilityCd[k] = Math.max(0, this.abilityCd[k] - dt);
    this.stamina = Math.min(this.maxStamina, this.stamina + 9 * dt);

    if (this.isZombie && !this.isPlayer) this._updateZombieTimers(dt);

    if (this.isPlayer) {
      this._updateControlled(dt);
    } else if (this.isZombie) {
      this.scentTimer -= dt;
      if (this.scentTimer <= 0) {
        this.scentTimer = this.isConverted ? 0.42 : 0.55 + ((this._zid || 0) % 5) * 0.04;
        this._zombieDecide();
      }
      if (this.isBoss) this._updateBossAbilities(dt);
      this._updateAI(dt);
    } else if (this.isClone) {
      this.life -= dt;
      if (this.life <= 0) { this.die(true); return; }
      this.perceiveTimer -= dt;
      if (this.perceiveTimer <= 0) {
        this.perceiveTimer = 0.3;
        this._decideClone();
      }
      this._updateAI(dt);
    } else {
      this.perceiveTimer -= dt;
      if (this.perceiveTimer <= 0) {
        this.perceiveTimer = 0.28;
        this._perceive();
        this._decide();
      }
      this._updateAI(dt);
    }

    this.rig.speed = this.speed;
    this.rig.update(dt);
    this._sync(dt);

    this.mesh.position.y = Math.sin(now * 1.6 + this.x) * 0.005;
  }

  _sync(dt) {
    const k = damp(14, dt);
    this.mesh.position.x += (this.x - this.mesh.position.x) * k;
    this.mesh.position.z += (this.z - this.mesh.position.z) * k;
    let diff = ((this.facing - this.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.mesh.rotation.y += diff * damp(11, dt);
    if (this.disguised && this.disguiseRig) {
      const g = this.disguiseRig;
      g.group.visible = true;
      g.group.position.set(this.mesh.position.x, 0, this.mesh.position.z);
      g.group.rotation.y = this.mesh.rotation.y;
      g.speed = this.speed;
      g.setAnim(this.speed > 2.6 ? 'run' : this.speed > 0.15 ? 'walk' : 'idle');
      g.update(dt);
    }
    if (this._flinchT > 0) {
      this._flinchT = Math.max(0, this._flinchT - dt);
      const f = Math.sin((this._flinchT / 0.24) * Math.PI);
      this.mesh.rotation.x = f * 0.14;
      this.mesh.rotation.z = f * 0.06 * (this._flinchSide || 1);
    } else if (this.mesh.rotation.x || this.mesh.rotation.z) {
      this.mesh.rotation.x = 0;
      this.mesh.rotation.z = 0;
    }
  }

  /* ------------------------- prey selection ------------------------- */
  /** Living survivors inside the same room as this monster. */
  _survivorsInMyRoom(alive = null) {
    const game = this.game;
    const room = game.world?.roomAt?.(this.x, this.z);
    if (!room) return [];
    const list = alive || game.allSurvivors().filter((s) => s && s.alive);
    return list.filter((s) => s && s.alive && !isInvisibleToMonster(this, s) && game.world.roomAt(s.x, s.z) === room);
  }

  /** Lower cost means easier prey: weak or open door, low health, close and hidden. */
  _preyCost(s) {
    const game = this.game;
    const room = game.world?.roomAt?.(s.x, s.z) || s.room || null;
    const door = room?.door || null;
    let cost = 0;
    if (door) {
      if (door.diamond) cost += 1000;
      else if (!door.broken) {
        const frac = Math.max(0, Math.min(1, (door.hp ?? door.maxHp) / (door.maxHp || 1)));
        cost += 12 + frac * 28 + (door.shieldHp > 0 ? 14 : 0);
      }
    }
    const hpFrac = s.maxHp ? Math.max(0, s.hp) / s.maxHp : 0;
    cost += hpFrac * 24;
    if (s.hidden) cost += 5;
    if (s.sleeping) cost += 3;
    cost += dist(s.x, s.z, this.x, this.z) * 0.45;
    return cost;
  }

  /** Pick the easiest survivor from a list. One left means that one is the target. */
  _easiestSurvivor(candidates = null) {
    const list = (candidates || this.game.allSurvivors()).filter((s) => s && s.alive && !isInvisibleToMonster(this, s));
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    let best = list[0], bestCost = Infinity;
    for (const s of list) {
      const c = this._preyCost(s);
      if (c < bestCost) { bestCost = c; best = s; }
    }
    return best;
  }

  /** Keep the current prey until they die, then move to the next easiest survivor. */
  _pickPrey() {
    const alive = this.game.allSurvivors().filter((s) => s && s.alive && !isInvisibleToMonster(this, s));
    if (!alive.length) { this.prey = null; return null; }
    if (this.prey && this.prey.alive && !isInvisibleToMonster(this, this.prey)) return this.prey;
    this.prey = this._easiestSurvivor(alive);
    return this.prey;
  }

  /* --------------------------- perception --------------------------- */
  _perceive() {
    const game = this.game;
    const candidates = game.allSurvivors().filter((s) => s.alive && !isInvisibleToMonster(this, s));
    let best = null, bestScore = -Infinity;
    const now = game.time;

    for (const s of candidates) {
      const d = dist(s.x, s.z, this.x, this.z);
      let seen = false;
      if (d < this.def.stats.vision) {
        const hidden = s.hidden && d > 2.2;
        if (!hidden) {
          const dx = s.x - this.x;
          const dz = s.z - this.z;
          const angleTo = Math.atan2(dx, dz);
          let diff = Math.abs(((angleTo - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (diff < 1.15 || d < 3.4) {
            if (game.world.lineOfSight(this.x, this.z, s.x, s.z)) seen = true;
          }
        }
      }
      if (!seen) continue;
      const score = 100 - d * 2.4
        + (s.hp < 50 ? 35 : 0)
        + (s.isPlayer ? 22 : 0)
        + (s.room && s.room.door.hp < s.room.door.maxHp * 0.35 ? 18 : 0)
        + ((ROOM_TRAITS[s.room?.trait]?.threat ?? 1) - 1) * 40;
      if (score > bestScore) { bestScore = score; best = s; }
    }

    if (best) {
      // Do not stop hitting a door until it breaks, even when someone is visible elsewhere.
      const keepDoor = this.state === STATE.DOOR && this.doorRoom && !this.doorRoom.door.broken;
      const switched = this.target !== best;
      this.target = best;
      this.memory = { x: best.x, z: best.z, t: now, lost: false, room: best.room };
      if (!keepDoor) this.state = dToState(best, this);
      if (switched && !keepDoor) {
        this.path = null;
        this.repathTimer = 0;
        this.doorRoom = null;
      }
    } else if (this.prey && this.prey.alive && !isInvisibleToMonster(this, this.prey)) {
      // Predators keep the scent. No survivor in sight does not stop the hunt.
      const preyRoom = game.world?.roomAt?.(this.prey.x, this.prey.z) || null;
      const atPreyDoor = this.state === STATE.DOOR && this.doorRoom && preyRoom && this.doorRoom === preyRoom;
      this.target = this.prey;
      if (!atPreyDoor) {
        if (this.state === STATE.ATTACK || this.state === STATE.HUNT) this.state = STATE.HUNT;
        else if (this.state === STATE.PATROL || this.state === STATE.INVESTIGATE || this.state === STATE.SMASH || this.state === STATE.RETREAT) {
          this.state = STATE.HUNT;
          this.path = null;
          this.repathTimer = 0;
          this.patrolGoal = null;
          this.patrolRoom = null;
          this.smashTarget = null;
        }
        if (this.state === STATE.DOOR && this.doorRoom && this.doorRoom !== preyRoom) {
          this.doorRoom = null;
          this.state = STATE.HUNT;
          this.path = null;
          this.repathTimer = 0;
        }
      }
    } else if (this.target && (!this.target.alive || this.state === STATE.HUNT || this.state === STATE.ATTACK)) {
      // Lost sight: keep the memory for a while, then search.
      if (this.memory && now - this.memory.t > 9) this.memory = null;
      this.state = this.memory ? STATE.INVESTIGATE : STATE.PATROL;
    }
  }

  _decide() {
    const game = this.game;
    const alive = game.allSurvivors().filter((s) => s && s.alive && !isInvisibleToMonster(this, s));

    if (alive.length) {
      // A person in the same room is the target now. Otherwise keep or pick the easiest prey.
      const here = this._survivorsInMyRoom(alive);
      let prey;
      if (here.length && (!this.prey || !this.prey.alive || !here.includes(this.prey))) {
        prey = this._easiestSurvivor(here);
        this.prey = prey;
      } else {
        prey = this._pickPrey();
      }
      if (prey) {
        const switched = this.target !== prey;
        this.target = prey;
        this.memory = { x: prey.x, z: prey.z, t: game.time, lost: false, room: prey.room };
        // Predators keep hunting: never stop at a door, patrol or smash gear while prey lives.
        if (this.state === STATE.PATROL || this.state === STATE.INVESTIGATE || this.state === STATE.SMASH || this.state === STATE.RETREAT) {
          this.state = STATE.HUNT;
          this.path = null;
          this.repathTimer = 0;
          this.patrolGoal = null;
          this.patrolRoom = null;
          this.smashTarget = null;
        }
        if (switched && this.state !== STATE.DOOR) { this.path = null; this.repathTimer = 0; }
        const preyRoom = game.world?.roomAt?.(prey.x, prey.z) || null;
        // If prey left the room (or runs out into the hall), drop that door and chase.
        if (this.state === STATE.DOOR && this.doorRoom && this.doorRoom !== preyRoom && !this.doorRoom.door.broken) {
          this.doorRoom = null;
          this.state = STATE.HUNT;
          this.path = null;
          this.repathTimer = 0;
        }
        const d = dist(prey.x, prey.z, this.x, this.z);
        if (this.abilityReady('roar') && d < 12) this.useAbility('roar');
        if (this.abilityReady('charge') && d > 6) this.useAbility('charge');
        if (this.abilityReady('bloodhunt') && prey.hp < 60) this.useAbility('bloodhunt');
        if (this.abilityReady('sabotage') && preyRoom && preyRoom.door.broken) this.useAbility('sabotage');
        if (this.abilityReady('darkness') && prey.hp < 45) this.useAbility('darkness');
        return;
      }
    }

    // No living survivors left: patrol as a fallback.
    if (this.state === STATE.PATROL && !this.patrolGoal) this._pickAssaultRoom();
  }

  _intelFor(room) {
    const g = this.game;
    if (g.intelEntry) return g.intelEntry(room);
    return {};
  }

  /** Score every room and pick the best target: weak doors, weak defences, familiar wins. */
  _bestRoom(excludeBroken = false) {
    const game = this.game;
    const now = game.time;
    let best = null, bestScore = -Infinity;
    for (const room of game.world?.rooms || []) {
      if (!room?.door) continue;
      if (excludeBroken && room.door.broken) continue;
      const live = liveDefense(room);
      let s = scoreRoom(room, this._intelFor(room), {
        threat: live.threat, loot: live.loot, isPlayerRoom: room === game.playerRoom, night: this.night
      });
      if (this.brain && (this.brain.avoid[room.id] || 0) > now) s -= 30;
      if (s > bestScore) { bestScore = s; best = room; }
    }
    return best;
  }

  _pickAssaultRoom() {
    const room = this._bestRoom(true) || this._bestRoom(false);
    if (!room) {
      this.patrolRoom = null;
      this.patrolGoal = { x: this.spawn.x, z: this.spawn.z };
      return;
    }
    this.patrolRoom = room;
    this.patrolGoal = { x: room.door.approachX, z: room.door.approachZ };
    this.path = null;
    this.repathTimer = 0;
  }

  _pickSmashTarget(room) {
    const priority = { turret: 0, missile: 0, generator: 1, alarm: 2, repairStation: 3, camera: 3 };
    let best = null, bestScore = Infinity;
    for (const s of room.structures || []) {
      if (s.dead || !s.built || s.kind === 'bed') continue;
      const p = priority[s.kind] ?? 4;
      const d = dist(s.slot.x, s.slot.z, this.x, this.z);
      const score = p * 8 + d;
      if (score < bestScore) { bestScore = score; best = s; }
    }
    return best;
  }

  _decideClone() {
    const game = this.game;
    // Clones only fight when a survivor is close, otherwise they keep hitting the door.
    let best = null, bestD = 9;
    for (const s of game.allSurvivors()) {
      if (!s.alive) continue;
      const d = dist(s.x, s.z, this.x, this.z);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (best && (bestD < 2.6 || (this.state !== STATE.DOOR && game.world.lineOfSight(this.x, this.z, best.x, best.z)))) {
      this.target = best;
      this.memory = { x: best.x, z: best.z, t: game.time, lost: false };
      this.state = bestD < 2.1 ? STATE.ATTACK : STATE.HUNT;
      return;
    }
    this.target = null;
    if (this.doorRoom && !this.doorRoom.door.broken) { this.state = STATE.DOOR; return; }
    let next = null, nextD = 60;
    for (const room of game.world.rooms) {
      if (!room?.door || room.door.broken) continue;
      const bias = this.cloneOwner?.doorRoom === room ? -10 : 0;
      const d = dist(room.door.x, room.door.z, this.x, this.z) + bias;
      if (d < nextD) { nextD = d; next = room; }
    }
    if (next) { this.doorRoom = next; this.state = STATE.DOOR; this.path = null; this.repathTimer = 0; }
    else { this.state = STATE.PATROL; this.patrolGoal = null; }
  }

  /* --------------------------- zombie horde AI --------------------------- */
  _updateZombieTimers(dt) {
    this.dodgeCd = Math.max(0, (this.dodgeCd || 0) - dt);
    this.soundTimer -= dt;
    if (this.soundTimer <= 0) {
      this.soundTimer = 2.6 + Math.random() * 5.5;
      const p = this.game.player;
      const near = !p || dist(this.x, this.z, p.x, p.z) < 24;
      const now = this.game.time || 0;
      if (near && now - (this.game._zombieSoundAt || 0) > 0.32) {
        this.game._zombieSoundAt = now;
        const pitch = (this.def.pitch || 1) * (0.92 + Math.random() * 0.16);
        this.game.audio.play(this.isBoss ? 'bossGroan' : 'zombieGroan', { volume: this.isBoss ? 0.85 : 0.42, pitch });
      }
    }
  }

  /** Scent-driven hunting: zombies always follow the player, turn nearby NPCs, and flank. */
  _zombieDecide() {
    const game = this.game;
    const now = game.time;
    const player = !game.story?.isWayne && game.player?.alive ? game.player : null;
    const canSmellPlayer = player && !((player.invisibleUntil || 0) > now);
    const survivors = game.allSurvivors().filter((s) => s && s.alive && !isInvisibleToMonster(this, s));
    if (!survivors.length) {
      this.target = null; this.prey = null; this.memory = null;
      if (this.state !== STATE.PATROL) { this.state = STATE.PATROL; this.path = null; this.patrolGoal = null; this.doorRoom = null; }
      return;
    }

    let target = null;
    if (this.huntPlayer && player) {
      // Cursed hunters called by enemy Wayne ignore other prey and run straight at the player.
      target = player;
    } else if (this.isConverted) {
      // Intelligent zombie: hunts the nearest living target, NPC or player, and shares targets with nearby zombies.
      let bd = Infinity;
      for (const s of survivors) {
        let cost = dist(this.x, this.z, s.x, s.z);
        if (s.isPlayer) cost -= 1.5;
        if (s.hp < 50) cost -= 3;
        if (s.hidden) cost += 4;
        if (cost < bd) { bd = cost; target = s; }
      }
      if (!target) {
        for (const m of game.monsters) {
          if (m === this || !m.alive || !m.isZombie || !m.target?.alive) continue;
          if (dist(m.x, m.z, this.x, this.z) > 9) continue;
          target = m.target; break;
        }
      }
    } else if (this.isBoss && this.zombieKind === 'stalker') {
      // The Stalker isolates: prefers the isolated player or the weakest nearby target.
      target = canSmellPlayer ? player : null;
      let bd = 11;
      for (const s of survivors) {
        const dd = dist(this.x, this.z, s.x, s.z);
        if (dd < bd && !s.isPlayer) { bd = dd; target = s; }
      }
      if (!target) target = this._easiestSurvivor(survivors);
    } else if (this.isBoss) {
      // Brute, Abomination and Commander push straight for the player, else the nearest living survivor.
      target = canSmellPlayer ? player : null;
      if (!target) target = this._easiestSurvivor(survivors);
    } else {
      // Standard zombies smell the player anywhere. NPCs close by are turned first.
      let npc = null, nd = 7.5;
      for (const s of survivors) {
        if (s.isPlayer) continue;
        const dd = dist(this.x, this.z, s.x, s.z);
        if (dd < nd) { nd = dd; npc = s; }
      }
      if (npc) target = npc;
      else if (canSmellPlayer) target = player;
      else {
        // Vanished player: follow the last scent trail to the nearest NPC or the player's last spot.
        target = this._easiestSurvivor(survivors);
      }
    }
    if (!target) return;

    const switched = this.target !== target;
    this.target = target;
    this.prey = target;
    this.memory = { x: target.x, z: target.z, t: now, lost: false, room: target.room };
    const d = dist(this.x, this.z, target.x, target.z);
    const reach = 2.0 + Math.max(0, this.radius - 0.5) * 0.7;
    if (d <= reach) { this.state = STATE.ATTACK; return; }
    if (this.state === STATE.ATTACK) this.state = STATE.HUNT;
    if (this.state === STATE.PATROL || this.state === STATE.INVESTIGATE || this.state === STATE.RETREAT || this.state === STATE.SMASH) {
      this.state = STATE.HUNT; this.path = null; this.repathTimer = 0;
      this.patrolGoal = null; this.patrolRoom = null; this.smashTarget = null;
    }
    const tRoom = game.world.roomAt(target.x, target.z);
    // A zombie inside a closed room breaks its own door to get out.
    const myRoom = game.world.roomAt(this.x, this.z);
    if (myRoom && myRoom.door && !myRoom.door.broken && myRoom !== tRoom) {
      if (this.doorRoom !== myRoom || this.state !== STATE.DOOR) {
        this.doorRoom = myRoom; this.state = STATE.DOOR; this.path = null; this.repathTimer = 0;
      }
      return;
    }
    if (this.state === STATE.DOOR && this.doorRoom && this.doorRoom !== tRoom) {
      if (!this.doorRoom.door.broken) { this.doorRoom = null; this.state = STATE.HUNT; this.path = null; this.repathTimer = 0; }
    }
    if (switched && this.state !== STATE.DOOR) { this.path = null; this.repathTimer = 0; }
  }

  /** Commander aura: nearby zombies speed up, hit harder and are driven at the same target. */
  _commandAura() {
    const now = this.game.time;
    for (const m of this.game.monsters) {
      if (m === this || !m.alive || !m.isZombie || m.isBoss) continue;
      if (dist(m.x, m.z, this.x, this.z) > 15) continue;
      m.auraUntil = Math.max(m.auraUntil || 0, now + 2.6);
      if (this.target?.alive && m.target !== this.target && Math.random() < 0.6) {
        m.target = this.target;
        m.prey = this.target;
        m.memory = { x: this.target.x, z: this.target.z, t: now, lost: false, room: this.target.room };
        if (m.state === STATE.PATROL || m.state === STATE.INVESTIGATE || m.state === STATE.DOOR) {
          if (m.state !== STATE.DOOR || !m.doorRoom?.door?.broken) { m.state = STATE.HUNT; m.path = null; m.repathTimer = 0; m.doorRoom = null; }
        }
      }
    }
  }

  _knockback(target, power) {
    if (!target || !target.alive || !this.game.world?.moveWithCollision) return;
    const dx = target.x - this.x, dz = target.z - this.z;
    const d = Math.hypot(dx, dz) || 1;
    const res = this.game.world.moveWithCollision(target.x, target.z, (dx / d) * power, (dz / d) * power, target.radius || 0.38, false);
    target.x = res.x; target.z = res.z;
    target.mesh?.position?.set?.(target.x, 0, target.z);
    if (target.isPlayer) this.game.shake?.(0.35);
  }

  /** Boss area impact: damages and knocks back every nearby survivor and batters nearby doors and gear. */
  _bossSlam(radius, dmg, knock, gearMult = 0.5) {
    const game = this.game;
    for (const s of game.allSurvivors()) {
      if (!s.alive) continue;
      const dd = dist(this.x, this.z, s.x, s.z);
      if (dd > radius) continue;
      const falloff = 1 - 0.3 * (dd / radius);
      s.takeDamage(dmg * falloff, 'monster', this);
      this._knockback(s, knock * falloff);
    }
    for (const room of game.world?.rooms || []) {
      if (!room?.door || room.door.broken) continue;
      if (dist(room.door.x, room.door.z, this.x, this.z) < radius + 1.4) {
        const broke = game.world.attackDoor(room, dmg * gearMult);
        game.effects.spawnBurst(room.door.x, 1.1, room.door.z, '#8a6a42', 10, 2.2);
        if (broke) { game.audio.play('doorBreak'); game.onDoorBroken(room, this); }
      }
      for (const s of room.structures || []) {
        if (s.dead) continue;
        if (dist(s.slot.x, s.slot.z, this.x, this.z) < radius) s.damage?.(dmg * gearMult * 0.6, 'monster', this);
      }
    }
    game.shake(0.55);
    game.audio.play('bossSlam', { volume: 1 });
    game.effects.spawnBurst(this.x, 0.45, this.z, '#c8382f', 26, radius * 1.25);
    game.effects.spawnBurst(this.x, 0.3, this.z, this.def.colors.glow || '#ff8a1e', 16, radius);
  }

  _updateBossAbilities(dt) {
    const game = this.game;
    if (!this.target?.alive) return;
    const now = game.time;
    const boss = this.zombieKind;
    const d = dist(this.x, this.z, this.target.x, this.target.z);
    if (boss === 'commander') {
      this._commandAura();
      this.summonCd -= dt;
      if (this.summonCd <= 0) {
        this.summonCd = 14;
        const count = game.spawnBossReinforcements?.(this) || 0;
        if (count) game.audio.play('bossSummon', { volume: 0.9 });
      }
      return;
    }
    this.specialCd -= dt;
    if (this.specialCd > 0) return;
    const baseDmg = this.def.stats.damage * (this.damageScale || 1) * (this.damageMult || 1);
    if (boss === 'brute') {
      if (d < 4.4) {
        this.specialCd = 5.5;
        this.rig.setAnim('roar');
        this.rig.anim = 'roar';
        this._bossSlam(4.4, baseDmg * 1.25, 2.4, 0.55);
        game.audio.play('bossRoar', { volume: 0.85 });
      }
    } else if (boss === 'abomination') {
      if (d < 6.2) {
        this.specialCd = 6.2;
        this.rig.setAnim('roar');
        this.rig.anim = 'roar';
        this._bossSlam(6.2, baseDmg * 1.05, 4.2, 0.65);
        game.audio.play('bossRoar', { volume: 0.9 });
      }
    } else if (boss === 'stalker') {
      if (d > 3 && d < 13) {
        this.specialCd = 4.2;
        // Flank: burst sideways, then sprint in for quick hits.
        const side = Math.random() < 0.5 ? 1 : -1;
        const ang = Math.atan2(this.target.x - this.x, this.target.z - this.z) + side * 1.15;
        const res = game.world.moveWithCollision(this.x, this.z, Math.sin(ang) * 3.2, Math.cos(ang) * 3.2, this.radius, true);
        this.x = res.x; this.z = res.z;
        this.chargeT = 0.9;
        this.path = null; this.repathTimer = 0;
        game.effects.spawnBurst(this.x, 1.0, this.z, '#5cff6a', 12, 2.2);
      }
    }
  }

  abilityReady(name) {
    return (this.abilityCd[name] || 0) <= 0 && this.stamina >= (ABILITIES[name]?.cost || 0);
  }

  useAbility(name) {
    const ab = ABILITIES[name];
    if (this.isClone) return false;
    if (this.disguised && name !== 'disguise') {
      if (this.isPlayer) this.game.ui.toast('You can only use monster abilities as a monster. Disguise dropped.', 'bad');
      this.setDisguised(false);
      return false;
    }
    if (!ab || !this.abilityReady(name)) return false;
    this.abilityCd[name] = ab.cooldown;
    this.stamina -= ab.cost;
    this.game.audio.play('ability');
    this.game.onMonsterAbility(this, name);
    switch (name) {
      case 'roar':
        this.roarT = 1.2;
        this.rig.anim = 'roar';
        this.game.audio.play('roar', { volume: 1.2 });
        this.game.roarReveal(this);
        this.game.emitNoise(this.x, this.z, 26, 'roar');
        break;
      case 'charge':
        this.chargeT = 1.1;
        this.game.effects.spawnBurst(this.x, 0.4, this.z, '#c8382f', 8, 2);
        break;
      case 'darkness':
        this.game.darkness(this, 7);
        break;
      case 'sabotage':
        this.game.sabotage(this, 8);
        break;
      case 'bloodhunt':
        this.game.bloodHunt(this, 7);
        break;
      case 'ambush':
        this.stealthUntil = this.game.time + 5;
        this.game.toast(`${this.name} fades into the dark`, 'bad');
        break;
      case 'regen':
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.35);
        break;
      case 'disguise':
        return this.setDisguised(!this.disguised);
      case 'clones':
        return this.spawnClones();
      default:
        break;
    }
    return true;
  }

  /* ----------------------------- movement ----------------------------- */
  _moveTowards(x, z, dt, speedMult = 1) {
    const dx = x - this.x;
    const dz = z - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) { this.speed = 0; return; }
    let speed = this.speedBase * speedMult;
    if (this.auraUntil && this.game.time < this.auraUntil) speed *= 1.18;
    if (this.chargeT > 0) speed *= 2.4;
    if (this.slowFactor > 0) speed *= 1 - this.slowFactor;
    if (this.disguised) speed *= this.disguiseSpeed ?? 0.72;
    const step = speed * dt;
    const res = this.game.world.moveWithCollision(this.x, this.z, (dx / d) * step, (dz / d) * step, this.radius, true);
    this.x = res.x;
    this.z = res.z;
    this.speed = speed;
    const want = Math.atan2(dx, dz);
    let diff = ((want - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.facing += diff * damp(9, dt);
    this.rig.anim = speed > 2.2 ? 'run' : 'walk';

    if (this.footTimer <= 0) {
      this.footTimer = speed > 3 ? 0.42 : 0.72;
      this.game.audio.footstep(true);
      this.game.emitNoise(this.x, this.z, (this.disguised ? 1.5 : 5) * (this.noiseMult || 1), 'monsterStep');
    }
    if (res.hitDoor) {
      const room = this.game.world.doorRoomNear(this.x, this.z, 2.6);
      if (room && !room.door.broken) {
        this.doorRoom = room;
        this.state = STATE.DOOR;
        this.path = null;
      }
    }
  }

  _followPath(dt, speedMult = 1) {
    if (!this.path || this.pathIndex >= this.path.length) {
      this.speed = 0;
      return true;
    }
    const wp = this.path[this.pathIndex];
    if (dist(wp.x, wp.z, this.x, this.z) < 0.6) {
      this.pathIndex++;
      return false;
    }
    this._moveTowards(wp.x, wp.z, dt, speedMult);
    return false;
  }

  _repath(goal) {
    this.path = this.game.world.path({ x: this.x, z: this.z }, goal, true);
    this.pathIndex = 0;
    if (!this.path) {
      this.path = null;
      return false;
    }
    return true;
  }

  /* ------------------------------- AI ------------------------------- */
  _updateAI(dt) {
    const now = this.game.time;
    if (this.state === STATE.SMASH) {
      const s = this.smashTarget;
      if (!s || s.dead || !s.built) {
        this.smashTarget = null;
        this.state = STATE.INVESTIGATE;
        this.memory = null;
        this.path = null;
        return;
      }
      const sx = s.slot.x, sz = s.slot.z;
      const d = dist(sx, sz, this.x, this.z);
      if (d > 2.0) {
        if (!this.path || this.repathTimer <= 0) {
          this.repathTimer = 0.9;
          this._repath({ x: sx, z: sz });
        }
        if (this.path) this._followPath(dt, 1.05);
        else this._moveTowards(sx, sz, dt, 1.05);
        return;
      }
      this.speed = 0;
      this.facing = Math.atan2(sx - this.x, sz - this.z);
      this.rig.anim = 'attack';
      if (this.attackCd > 0) return;
      this.attackCd = 1.15;
      const dmg = this.def.stats.doorDamage * 0.55 * (this.doorScale || 1) * (this.damageMult || 1);
      s.damage(dmg, 'monster', this);
      this.game.audio.play('doorHit', { volume: 0.8 });
      this.game.effects.spawnBurst(sx, 0.95, sz, '#c8a06a', 8, 2);
      this.game.emitNoise(sx, sz, 16, 'combat');
      if (s.dead) {
        const room = s.room;
        if (room) this.game.noteMonsterIntel(room, 'smash', 1);
        this.smashTarget = null;
        this.state = STATE.INVESTIGATE;
        this.memory = null;
        this.path = null;
      }
      return;
    }

    if (this.state === STATE.RETREAT) {
      this.retreatT -= dt;
      if (this.path && this.pathIndex < this.path.length) {
        this._followPath(dt, 1.15);
      } else if (this.repathTimer <= 0) {
        this.repathTimer = 1.2;
        this._repath(this.spawn);
      }
      if (this.retreatT <= 0) {
        this.state = STATE.HUNT;
        this.path = null;
        this.retreatUsed = false;
      }
      return;
    }

    if (this.state === STATE.DOOR && this.doorRoom) {
      const room = this.doorRoom;
      if (room.door.broken) {
        this.doorRoom = null;
        this.state = this.target ? STATE.HUNT : STATE.INVESTIGATE;
        this.path = null;
        this.repathTimer = 0;
        return;
      }
      const d = dist(room.door.x, room.door.z, this.x, this.z);
      if (d > 3.2) {
        // Inside a closed room: walk straight at the door (rooms are open rectangles) and break out.
        if (this.isZombie && this.game.world.roomAt(this.x, this.z) === room) {
          this.path = null;
          this._moveTowards(room.door.x, room.door.z, dt);
          return;
        }
        // Outside: walk to the door approach, then break in.
        if (!this.path || this.repathTimer <= 0) {
          this.repathTimer = 0.8;
          this._repath({ x: room.door.approachX, z: room.door.approachZ });
          if (!this.path) this._moveTowards(room.door.approachX, room.door.approachZ, dt);
        } else {
          this._followPath(dt);
        }
        return;
      }
      this._attackDoor(room, dt);
      return;
    }

    const reach = 2.0 + Math.max(0, this.radius - 0.5) * 0.7;
    if (this.state === STATE.ATTACK && this.target) {
      const d = dist(this.target.x, this.target.z, this.x, this.z);
      if (d > reach + 0.15) { this.state = STATE.HUNT; this.path = null; }
      else { this._attackSurvivor(this.target, dt); return; }
    }

    if (this.state === STATE.HUNT && this.target) {
      const t = this.target;
      if (!t.alive) { this.target = null; this.prey = null; this.state = STATE.PATROL; this.path = null; this.patrolGoal = null; this.patrolRoom = null; return; }
      const d = dist(t.x, t.z, this.x, this.z);
      if (d < reach) { this._attackSurvivor(t, dt); return; }

      const tRoom = this.game.world.roomAt(t.x, t.z);
      if (tRoom && !tRoom.door.broken) {
        // target is behind a closed door
        const dd = dist(tRoom.door.x, tRoom.door.z, this.x, this.z);
        if (dd < 2.3) { this.doorRoom = tRoom; this.state = STATE.DOOR; return; }
        if (!this.path || this.repathTimer <= 0) {
          this.repathTimer = 0.75;
          this._repath({ x: tRoom.door.approachX, z: tRoom.door.approachZ });
          if (!this.path) this._moveTowards(tRoom.door.approachX, tRoom.door.approachZ, dt, 1.1);
        } else {
          this._followPath(dt, 1.1);
        }
        // If we reached the door approach, switch to breaking.
        if (dist(tRoom.door.approachX, tRoom.door.approachZ, this.x, this.z) < 1.7) {
          this.doorRoom = tRoom;
          this.state = STATE.DOOR;
        }
        return;
      }

      if (!this.path || this.repathTimer <= 0) {
        this.repathTimer = this.isZombie ? 1.0 + ((this._zid || 0) % 5) * 0.14 : 0.7;
        this._repath({ x: t.x, z: t.z });
        if (!this.path) this._moveTowards(t.x, t.z, dt, 1.1);
      }
      this._followPath(dt, 1.1);
      return;
    }

    if (this.state === STATE.INVESTIGATE && this.memory) {
      const mem = this.memory;
      const goal = { x: mem.x, z: mem.z };
      // If the memory points into a room with a closed door, break in.
      const memRoom = this.game.world.roomAt(goal.x, goal.z);
      if (memRoom && !memRoom.door.broken) {
        // Brain: do not walk back to a defended door it just backed away from.
        if (this.brain && (this.brain.avoid[memRoom.id] || 0) > now) {
          this.memory = null;
          this.state = STATE.PATROL;
          this.path = null;
          this.patrolGoal = null;
          return;
        }
        this.doorRoom = memRoom;
        this.state = STATE.DOOR;
        this.path = null;
        return;
      }
      if (dist(goal.x, goal.z, this.x, this.z) < 2.2) {
        // Look around, maybe attack a suspicious door.
        const room = this.game.world.roomAt(goal.x, goal.z);
        if (room && !room.door.broken && Math.random() < 0.7) {
          this.doorRoom = room;
          this.state = STATE.DOOR;
          return;
        }
        this.memory = null;
        this.state = STATE.PATROL;
        this.path = null;
        return;
      }
      if (!this.path || this.repathTimer <= 0) {
        this.repathTimer = 1.0;
        this._repath(goal);
        if (!this.path) {
          this.memory = null;
          this.state = STATE.PATROL;
          return;
        }
      }
      this._followPath(dt, 1.05);
      return;
    }

    // Patrol
    if (!this.patrolGoal) this._pickAssaultRoom();
    if (!this.path || this.repathTimer <= 0) {
      this.repathTimer = 1.4;
      this._repath(this.patrolGoal);
      if (!this.path) { this.patrolGoal = null; return; }
    }
    if (this._followPath(dt, 0.8)) {
      // Reached the chosen door: try it.
      if (this.patrolRoom && !this.patrolRoom.door.broken) {
        this.doorRoom = this.patrolRoom;
        this.state = STATE.DOOR;
      }
      this.patrolGoal = null;
      this.patrolRoom = null;
      this.path = null;
    }
    if (this.heard && now - this.heard.t < 6) {
      this.memory = { x: this.heard.x, z: this.heard.z, t: now, lost: false };
      this.state = STATE.INVESTIGATE;
      this.path = null;
    }
  }

  _attackDoor(room, dt) {
    this.speed = 0;
    this.facing = Math.atan2(room.door.x - this.x, room.door.z - this.z);
    this.rig.anim = 'attack';
    if (this.attackCd > 0) return;
    // Predators batter doors fast: about 9 hits for a base door.
    this.attackCd = 0.7;
    if (this._attemptRoom !== room) {
      this._attemptRoom = room;
      const e = this._intelFor(room);
      e.attempts = (e.attempts || 0) + 1;
    }
    const dmg = this.def.stats.doorDamage * (this.doorScale || 1) * (this.damageMult || 1) * (this.chargeT > 0 ? 1.8 : 1) * (this.isClone ? 0.5 : 1);
    const shielded = room.door.shieldHp > 0;
    const broke = this.game.world.attackDoor(room, dmg);
    this.game.audio.play('doorHit', { volume: 1 });
    this.game.effects.spawnBurst(room.door.x, 1.1, room.door.z, shielded ? '#6fd6e8' : '#8a6a42', 9, 2);
    if (!broke && !shielded && Math.random() < 0.22) {
      this.game.effects.decal?.('crack', room.door.x, room.door.z, 0.85, { opacity: 0.5, life: 16 });
    }
    this.game.emitNoise(room.door.x, room.door.z, 24, 'door');
    this.game.shake(0.16);
    if (broke) {
      this.game.audio.play('doorBreak');
      this.game.onDoorBroken(room, this);
      if (!this.isClone) this.game.noteMonsterIntel(room, 'break', 1);
      this._attemptRoom = null;
      this.patrolGoal = null;
      this.patrolRoom = null;
      if (!this.target) this.memory = { x: room.center.x, z: room.center.z, t: this.game.time, lost: false };
      this.state = this.target ? STATE.HUNT : STATE.INVESTIGATE;
      this.path = null;
      this.repathTimer = 0;
      this.doorRoom = null;
    }
  }

  _attackSurvivor(target, dt) {
    this.speed = 0;
    this.state = STATE.ATTACK;
    this.facing = Math.atan2(target.x - this.x, target.z - this.z);
    this.rig.anim = 'attack';
    if (this.attackCd > 0) return;
    this.attackCd = 1.05 * (this.attackCdMult || 1);
    let dmg = this.def.stats.damage * (this.damageScale || 1) * (this.damageMult || 1);
    if (this.auraUntil && this.game.time < this.auraUntil) dmg *= 1.15;
    const guard = target.isPlayer ? this.game.helperIntercept?.(target, dmg) : null;
    if (!guard) target.takeDamage(dmg, 'monster', this);
    this.damageDealt += dmg;
    this.game.audio.play(this.isZombie ? 'zombieBite' : 'hit');
    this.game.emitNoise(this.x, this.z, 16, 'combat');
    if (!target.alive) {
      this.kills++;
      if (this.feast) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
      this.game.onSurvivorDied(target, this);
      this.target = null;
      this.prey = null;
      this.patrolGoal = null;
      this.patrolRoom = null;
      this.path = null;
      this.repathTimer = 0;
      this.state = STATE.PATROL;
    }
  }

  /* -------------------------- player control -------------------------- */
  _updateControlled(dt) {
    const input = this.game.input;
    if (!input) { this.rig.anim = 'idle'; return; }
    const move = input.readMove ? input.readMove() : { x: input.x, z: input.z, sprint: input.sprint };
    let dx = move.x, dz = move.z;
    const mag = Math.hypot(dx, dz);
    if (mag > 1) { dx /= mag; dz /= mag; }
    if (mag > 0.05) {
      const sprint = (move.sprint || input.sprint) && this.stamina > 1 && !this.disguised;
      if (sprint) this.stamina = Math.max(0, this.stamina - 16 * dt);
      this._moveTowards(this.x + dx * 3, this.z + dz * 3, dt, sprint ? 1.5 : 1);
    } else {
      this.speed = 0;
      this.rig.anim = 'idle';
    }
  }

  playerAttack() {
    // A disguised Mimic cannot attack: pressing ATK drops the disguise instead.
    if (this.disguised) {
      this.attackCd = 0.6;
      this.setDisguised(false);
      this.game.emitNoise(this.x, this.z, 16, 'combat');
      this.game.ui.toast('You can only attack as a monster. Your disguise drops.', 'bad');
      return;
    }
    if (this.attackCd > 0) return;
    this.attackCd = 0.75 * (this.attackCdMult || 1);
    const dmg = this.def.stats.damage * (this.damageMult || 1);
    const doorDmg = this.def.stats.doorDamage * (this.damageMult || 1);
    this.rig.anim = 'attack';
    this.game.audio.play('roar', { volume: 0.35 });
    const world = this.game.world;
    const visible = (s) => !world.lineOfSightBlockingDoors || world.lineOfSightBlockingDoors(this.x, this.z, s.x, s.z);
    const survivors = this.game.allSurvivors().filter((s) => s && s.alive);
    const myRoom = world.roomAt?.(this.x, this.z) || null;
    const sameRoom = (s) => myRoom && world.roomAt?.(s.x, s.z) === myRoom;
    const canReach = (s) => {
      if (visible(s) || sameRoom(s)) return true;
      const sRoom = world.roomAt?.(s.x, s.z);
      return Boolean(sRoom?.door?.broken);
    };

    // Survivors in reach come first. A broken door must not block an attack on the NPC in that room.
    let target = null, td = 2.6;
    for (const s of survivors) {
      const d = dist(s.x, s.z, this.x, this.z);
      if (d > td || !canReach(s)) continue;
      target = s; td = d;
    }
    if (!target) {
      // Walk toward a survivor inside a room with a broken door, or one sharing this room.
      // Move in small collision-safe steps (no long teleports) and never chase hall survivors from afar.
      let best = null, bd = 12;
      for (const s of survivors) {
        const d = dist(s.x, s.z, this.x, this.z);
        if (d > bd) continue;
        const sRoom = world.roomAt?.(s.x, s.z);
        if (sRoom && sRoom !== myRoom && !sRoom.door?.broken) continue;
        if (!sRoom && (d > 4.5 || !visible(s))) continue;
        best = s; bd = d;
      }
      if (best) {
        this._stepTowardSurvivor(best, 1.5);
        if (dist(best.x, best.z, this.x, this.z) <= 2.6 && canReach(best)) target = best;
      }
    }
    if (target) {
      this.facing = Math.atan2(target.x - this.x, target.z - this.z);
      target.takeDamage(dmg, 'monster');
      this.game.audio.play('hit');
      this.damageDealt += dmg;
      if (!target.alive) {
        this.kills++;
        if (this.feast) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
        this.game.onSurvivorDied(target);
      }
      return;
    }

    const room = world.doorRoomNear(this.x, this.z, 3.2);
    if (room && !room.door.broken) {
      const shielded = room.door.shieldHp > 0;
      const broke = world.attackDoor(room, doorDmg);
      this.game.effects.spawnBurst(room.door.x, 1.1, room.door.z, shielded ? '#6fd6e8' : '#8a6a42', 10, 2.4);
      if (!broke && !shielded && Math.random() < 0.25) {
        this.game.effects.decal?.('crack', room.door.x, room.door.z, 0.9, { opacity: 0.5, life: 16 });
      }
      this.game.audio.play('doorHit');
      this.game.shake(0.22);
      this.game.emitNoise(this.x, this.z, 24, 'door');
      if (broke) {
        this.game.audio.play('doorBreak');
        this.game.onDoorBroken(room, this);
      }
    }
  }

  /** Walk toward a survivor in small collision-safe steps, following a path through broken doors. */
  _stepTowardSurvivor(target, budget = 1.5) {
    const world = this.game.world;
    if (!world?.moveWithCollision) return;
    let remaining = budget;
    let points = null;
    if (world.path && !(world.lineOfSightBlockingDoors?.(this.x, this.z, target.x, target.z) ?? true)) {
      points = world.path({ x: this.x, z: this.z }, { x: target.x, z: target.z }, true);
    }
    const goals = points && points.length ? points : [{ x: target.x, z: target.z }];
    for (const wp of goals) {
      while (remaining > 0.001) {
        const dx = wp.x - this.x, dz = wp.z - this.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.2) break;
        const step = Math.min(remaining, d, 0.25);
        const res = world.moveWithCollision(this.x, this.z, (dx / d) * step, (dz / d) * step, this.radius, true);
        const moved = Math.hypot(res.x - this.x, res.z - this.z);
        this.x = res.x; this.z = res.z;
        remaining -= step;
        if (moved < 0.02) { remaining = 0; break; }
        if (dist(wp.x, wp.z, this.x, this.z) < 0.2) break;
      }
      if (remaining <= 0.001) break;
    }
  }

  die(silent = false) {
    this.pinned = false;
    this.bleedDps = 0;
    this.burnDps = 0;
    if (this.disguised) {
      this.disguised = false;
      if (this.disguiseRig) this.disguiseRig.group.visible = false;
    }
    this.alive = false;
    this.state = STATE.DEAD;
    this._flinchT = 0;
    if (this.mesh?.rotation) { this.mesh.rotation.x = 0; this.mesh.rotation.z = 0; }
    this.rig.setAnim('dead');
    if (silent) {
      this.mesh.visible = false;
      this.game.effects.spawnBurst(this.x, 1.0, this.z, '#7fe0ff', 10, 2);
    } else {
      this.game.audio.play(this.isZombie ? 'zombieDeath' : 'death');
      this.game.effects.spawnBurst(this.x, 1.2, this.z, this.def.colors.glow, 22, 3.4);
      this.game.effects.blood?.(this.x, 1.0, this.z, 20, null);
      // Ground dust where the body lands, tied into the rig's fall animation.
      this.game.effects.spawnBurst?.(this.x, 0.14, this.z, '#6b6258', 10, 1.7);
      this.game.onMonsterKilled(this);
    }
    const remove = () => {
      if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
      if (this.disguiseRig?.group.parent) this.disguiseRig.group.parent.remove(this.disguiseRig.group);
    };
    if (silent || this.isClone) {
      // Clones and expiring fakes fade out. Real monsters leave a body on the floor.
      setTimeout(remove, silent ? 60 : 2600);
    } else {
      this.game.addCorpse?.(this);
    }
  }
}

/** Ghost look for fake clones: shared materials are cloned, not changed. */
function ghostMaterial(m) {
  const g = m.clone();
  g.transparent = true;
  g.opacity = 0.55;
  g.depthWrite = false;
  if (g.emissive) {
    g.emissive.set('#4fc8e8');
    g.emissiveIntensity = 0.9;
  }
  return g;
}

function dToState(target, monster) {
  const d = dist(monster.x, monster.z, target.x, target.z);
  return d < 2.1 ? STATE.ATTACK : STATE.HUNT;
}
