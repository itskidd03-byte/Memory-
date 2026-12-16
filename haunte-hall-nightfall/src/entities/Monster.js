/**
 * Monster.js — AI (or player-controlled) monster.
 * Perception uses line of sight and real noise positions only: no
 * omniscience. Memory, target utility, door breaking, retreat and
 * abilities are all handled here.
 */
import { buildMonster, buildSurvivor } from '../core/Assets.js';
import { ABILITIES, ROOM_TRAITS, SURVIVORS, aiSurvivorTeam, hunterScale } from '../data/content.js';
import { clamp, damp, dist } from '../core/utils.js';
import { liveDefense, scoreRoom } from '../core/MonsterBrain.js';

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
    this.night = opts.night || 1;
    this.rig = buildMonster(def);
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
    this.doorScale = hs.doorDamage;
    this.attackCdMult = 1;
    this.feast = false;
    this.speed = 0;
    this.alive = true;
    this.state = this.isPlayer ? STATE.CONTROL : STATE.PATROL;
    this.target = null;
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
    this.revealedUntil = 0;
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
    if (this.disguised) {
      this.setDisguised(false);
      if (this.isPlayer) this.game.ui.toast('Your disguise broke!', 'bad');
    }
    const wasAtDoor = this.state === STATE.DOOR;
    const hotRoom = wasAtDoor ? this.doorRoom : null;
    this.hp -= amount;
    this.game.effects.spawnBurst(this.x, 1.2, this.z, '#8a2f26', 5, 1.7);
    this.hitFlash = 0.2;
    // Defence brain: remember which room hurts, and back off from a hot door.
    if (!this.isPlayer && this.brain && this.hp > 0) {
      const game = this.game;
      const room = hotRoom || (from ? game.world.roomAt(from.x, from.z) : null) || game.world.roomAt(this.x, this.z);
      if (room) {
        game.noteMonsterIntel(room, 'hurt', Math.max(1, Math.round(amount)));
        const avoided = (this.brain.avoid[room.id] || 0) > game.time;
        if (wasAtDoor && !avoided && this.def.id !== 'nightmare' && this.hp < this.maxHp * 0.62) {
          game.noteMonsterIntel(room, 'fail', 1);
          this.brain.avoid[room.id] = game.time + 26;
          this.doorRoom = null;
          this._attemptRoom = null;
          this.state = STATE.PATROL;
          this.patrolRoom = null;
          this.patrolGoal = null;
          this.path = null;
          this.repathTimer = 0;
          this.smashTarget = null;
        }
      }
    }
    if (from) {
      this.memory = { x: from.x, z: from.z, t: this.game.time, lost: false };
      this.state = this.state === STATE.PATROL || this.state === STATE.DOOR ? STATE.INVESTIGATE : this.state;
      this.path = null;
    } else if (source === 'survivor' || source === 'player') {
      const atk = this.game.player;
      this.memory = { x: atk?.x ?? this.x, z: atk?.z ?? this.z, t: this.game.time, lost: false };
    }
    if (this.hp <= 0) this.die();
  }

  applySlow(factor, duration) {
    if (this.pinned) return;
    this.slowFactor = Math.min(0.9, Math.max(this.slowFactor, factor));
    this.slowUntil = Math.max(this.slowUntil, this.game.time + duration);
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
    if (now > this.slowUntil) this.slowFactor = 0;
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.roarT = Math.max(0, this.roarT - dt);
    this.chargeT = Math.max(0, this.chargeT - dt);
    this.hitFlash = Math.max(0, (this.hitFlash || 0) - dt);
    this.repathTimer -= dt;
    this.footTimer -= dt;
    for (const k in this.abilityCd) this.abilityCd[k] = Math.max(0, this.abilityCd[k] - dt);
    this.stamina = Math.min(this.maxStamina, this.stamina + 9 * dt);

    if (this.isPlayer) {
      this._updateControlled(dt);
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
  }

  /* --------------------------- perception --------------------------- */
  _perceive() {
    const game = this.game;
    const candidates = game.allSurvivors().filter((s) => s.alive);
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
      const switched = this.target !== best;
      this.target = best;
      this.memory = { x: best.x, z: best.z, t: now, lost: false, room: best.room };
      this.state = dToState(best, this);
      if (switched) {
        this.path = null;
        this.repathTimer = 0;
        this.doorRoom = null;
      }
    } else if (this.target && (!this.target.alive || this.state === STATE.HUNT || this.state === STATE.ATTACK)) {
      // Lost sight: keep the memory for a while, then search.
      if (this.memory && now - this.memory.t > 9) this.memory = null;
      this.state = this.memory ? STATE.INVESTIGATE : STATE.PATROL;
    }
  }

  _decide() {
    const game = this.game;

    if (this.def.id !== 'nightmare' && !this.retreatUsed && this.hp < this.maxHp * 0.22) {
      this.retreatUsed = true;
      this.retreatT = 5.5;
      this.state = STATE.RETREAT;
      this.path = null;
      return;
    }

    if (this.state === STATE.RETREAT) return;

    if (this.target && this.target.alive) {
      // Use abilities with purpose.
      if (this.abilityReady('roar') && this.target && dist(this.target.x, this.target.z, this.x, this.z) < 12) this.useAbility('roar');
      if (this.abilityReady('charge') && this.target && dist(this.target.x, this.target.z, this.x, this.z) > 6) this.useAbility('charge');
      if (this.abilityReady('bloodhunt') && this.target.hp < 60) this.useAbility('bloodhunt');
      if (this.abilityReady('sabotage') && this.target.room && this.target.room.door.broken) this.useAbility('sabotage');
      if (this.abilityReady('darkness') && this.target.hp < 45) this.useAbility('darkness');
      return;
    }

    if (this.heard && game.time - this.heard.t < 6) {
      this.state = STATE.INVESTIGATE;
      if (!this.memory) this.memory = { x: this.heard.x, z: this.heard.z, t: this.heard.t, lost: false };
    } else if (this.state !== STATE.INVESTIGATE) {
      this.state = STATE.PATROL;
    }

    // Brain: inside a room with a broken door and no survivor in sight, wreck its defences.
    if (this.state !== STATE.RETREAT) {
      const here = game.world.roomAt(this.x, this.z);
      if (here && here.owner && here.door.broken) {
        const prey = this._pickSmashTarget(here);
        if (prey) {
          if (this.smashTarget !== prey) { this.smashTarget = prey; this.path = null; this.repathTimer = 0; }
          this.state = STATE.SMASH;
          return;
        }
      }
    }

    if (this.state === STATE.PATROL && !this.patrolGoal) {
      // Brain: pick the room that is worth attacking, using live defence and memory.
      this._pickAssaultRoom();
    }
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
        // walk to the door
        const goal = { x: room.door.approachX, z: room.door.approachZ };
        if (!this.path || this.repathTimer <= 0) {
          this.repathTimer = 0.8;
          this._repath(goal);
          if (!this.path) this._moveTowards(goal.x, goal.z, dt);
        } else {
          this._followPath(dt);
        }
        return;
      }
      this._attackDoor(room, dt);
      return;
    }

    if (this.state === STATE.ATTACK && this.target) {
      const d = dist(this.target.x, this.target.z, this.x, this.z);
      if (d > 2.1) { this.state = STATE.HUNT; this.path = null; }
      else { this._attackSurvivor(this.target, dt); return; }
    }

    if (this.state === STATE.HUNT && this.target) {
      const t = this.target;
      if (!t.alive) { this.target = null; this.state = STATE.PATROL; this.path = null; return; }
      const d = dist(t.x, t.z, this.x, this.z);
      if (d < 2.0) { this._attackSurvivor(t, dt); return; }

      const tRoom = this.game.world.roomAt(t.x, t.z);
      if (tRoom && !tRoom.door.broken) {
        // target is behind a closed door
        const dd = dist(tRoom.door.x, tRoom.door.z, this.x, this.z);
        if (dd < 2.3) { this.doorRoom = tRoom; this.state = STATE.DOOR; return; }
        if (!this.path || this.repathTimer <= 0) {
          this.repathTimer = 0.75;
          this._repath({ x: tRoom.door.approachX, z: tRoom.door.approachZ });
          if (!this.path) this._moveTowards(tRoom.door.approachX, tRoom.door.approachZ, dt);
        } else {
          this._followPath(dt);
        }
        // If we reached the door approach, switch to breaking.
        if (dist(tRoom.door.approachX, tRoom.door.approachZ, this.x, this.z) < 1.7) {
          this.doorRoom = tRoom;
          this.state = STATE.DOOR;
        }
        return;
      }

      if (!this.path || this.repathTimer <= 0) {
        this.repathTimer = 0.7;
        this._repath({ x: t.x, z: t.z });
        if (!this.path) this._moveTowards(t.x, t.z, dt);
      }
      this._followPath(dt);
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
    this.attackCd = 1.0;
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
    const dmg = this.def.stats.damage * (this.damageScale || 1) * (this.damageMult || 1);
    target.takeDamage(dmg, 'monster');
    this.damageDealt += dmg;
    this.game.audio.play('hit');
    this.game.emitNoise(this.x, this.z, 16, 'combat');
    if (!target.alive) {
      this.kills++;
      if (this.feast) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
      this.game.onSurvivorDied(target);
      this.target = null;
      this.state = STATE.PATROL;
      this.path = null;
    }
  }

  /* -------------------------- player control -------------------------- */
  _updateControlled(dt) {
    const input = this.game.input;
    if (!input) { this.rig.anim = 'idle'; return; }
    let dx = input.x, dz = input.z;
    const mag = Math.hypot(dx, dz);
    if (mag > 1) { dx /= mag; dz /= mag; }
    if (mag > 0.05) {
      const sprint = input.sprint && this.stamina > 1 && !this.disguised;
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
    const room = this.game.world.doorRoomNear(this.x, this.z, 3.2);
    if (room && !room.door.broken) {
      const shielded = room.door.shieldHp > 0;
      const broke = this.game.world.attackDoor(room, doorDmg);
      this.game.effects.spawnBurst(room.door.x, 1.1, room.door.z, shielded ? '#6fd6e8' : '#8a6a42', 10, 2.4);
      this.game.audio.play('doorHit');
      this.game.shake(0.22);
      this.game.emitNoise(this.x, this.z, 24, 'door');
      if (broke) {
        this.game.audio.play('doorBreak');
        this.game.onDoorBroken(room, this);
      }
      return;
    }
    for (const s of this.game.allSurvivors()) {
      if (!s.alive) continue;
      if (dist(s.x, s.z, this.x, this.z) < 2.2) {
        s.takeDamage(dmg, 'monster');
        this.game.audio.play('hit');
        this.damageDealt += dmg;
        if (!s.alive) {
          this.kills++;
          if (this.feast) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
          this.game.onSurvivorDied(s);
        }
        break;
      }
    }
  }

  die(silent = false) {
    this.pinned = false;
    this.bleedDps = 0;
    if (this.disguised) {
      this.disguised = false;
      if (this.disguiseRig) this.disguiseRig.group.visible = false;
    }
    this.alive = false;
    this.state = STATE.DEAD;
    this.rig.setAnim('dead');
    if (silent) {
      this.mesh.visible = false;
      this.game.effects.spawnBurst(this.x, 1.0, this.z, '#7fe0ff', 10, 2);
    } else {
      this.game.audio.play('death');
      this.game.effects.spawnBurst(this.x, 1.2, this.z, this.def.colors.glow, 22, 3.4);
      this.game.onMonsterKilled(this);
    }
    const remove = () => {
      if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
      if (this.disguiseRig?.group.parent) this.disguiseRig.group.parent.remove(this.disguiseRig.group);
    };
    setTimeout(remove, silent ? 60 : 2600);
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
