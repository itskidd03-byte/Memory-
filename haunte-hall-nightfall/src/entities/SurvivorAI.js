/**
 * SurvivorAI.js — independent survivors with personality-weighted
 * utility decisions. They claim bedrooms, sleep for money, build and
 * repair, scavenge, flee, hide and help each other.
 */
import { buildSurvivor } from '../core/Assets.js';
import { STRUCTURES, ROOM_TRAITS } from '../data/content.js';
import { clamp, damp, dist } from '../core/utils.js';

export const PERSONALITIES = {
  Builder: { build: 3.0, repair: 2.6, sleep: 1.2, fight: 0.4, flee: 1.0, scavenge: 1.0, gadget: 1.0 },
  Engineer: { build: 1.8, repair: 1.6, sleep: 1.4, fight: 0.5, flee: 1.2, scavenge: 1.2, gadget: 3.2 },
  Fighter: { build: 1.0, repair: 0.8, sleep: 1.0, fight: 3.2, flee: 0.5, scavenge: 0.8, gadget: 0.8 },
  Coward: { build: 1.2, repair: 1.6, sleep: 2.0, fight: 0.1, flee: 3.6, scavenge: 0.9, gadget: 0.9 },
  Medic: { build: 1.0, repair: 1.4, sleep: 1.2, fight: 0.5, flee: 1.6, scavenge: 1.0, gadget: 1.6, heal: 3.0 },
  Scavenger: { build: 1.2, repair: 1.0, sleep: 0.9, fight: 0.7, flee: 1.4, scavenge: 3.2, gadget: 1.2 },
  Leader: { build: 2.0, repair: 2.2, sleep: 1.2, fight: 1.4, flee: 1.2, scavenge: 1.2, gadget: 1.6 }
};

export const PERSONALITY_LIST = ['Builder', 'Engineer', 'Fighter', 'Coward', 'Medic', 'Scavenger', 'Leader'];

export class SurvivorAI {
  constructor(game, def, spawn, personality) {
    this.game = game;
    this.def = def;
    this.name = def.name;
    this.personality = personality;
    this.traits = PERSONALITIES[personality] || PERSONALITIES.Builder;
    this.char = buildSurvivor(def);
    this.mesh = this.char.group;
    this.mesh.position.set(spawn.x, 0, spawn.z);
    game.scene.add(this.mesh);

    this.x = spawn.x;
    this.z = spawn.z;
    this.radius = 0.38;
    this.facing = Math.random() * Math.PI * 2;
    this.speed = 0;
    this.maxSpeed = 2.6 + (personality === 'Fighter' ? 0.2 : 0) + (def.role === 'Runner' ? 0.4 : 0);
    this.hp = 100;
    this.maxHp = 100;
    this.stamina = 100;
    this.hunger = 100;
    this.cash = 300;
    this.scrap = 40;
    this.alive = true;
    this.room = null;
    this.state = 'seekRoom';
    this.stateTimer = 0;
    this.thinkTimer = Math.random() * 0.5;
    this.path = null;
    this.pathIndex = 0;
    this.goal = null;
    this.repathTimer = 0;
    this.attackCd = 0;
    this.hidden = false;
    this.sleeping = false;
    this.busy = 0;
    this.noiseTimer = Math.random();
    this.footTimer = 0;
    this.helpCd = 0;
    this.danger = null;
    this.buildNoise = 0;
    this.char.setAnim('idle');
    this.spawn = { ...spawn };
  }

  get isPlayer() { return false; }

  contains(x, z) { return Math.abs(x - this.x) < 0.5 && Math.abs(z - this.z) < 0.5; }

  get nearestMonster() {
    let best = null, bd = 1e9;
    for (const m of this.game.monsters) {
      if (!m.alive || m.disguised) continue;
      const d = (m.x - this.x) ** 2 + (m.z - this.z) ** 2;
      if (d < bd) { bd = d; best = m; }
    }
    return best ? { monster: best, dist: Math.sqrt(bd) } : null;
  }

  update(dt) {
    if (!this.alive) {
      this.char.setAnim('dead');
      this.char.update(dt);
      this._sync(dt);
      return;
    }
    this.stateTimer += dt;
    this.thinkTimer -= dt;
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.helpCd = Math.max(0, this.helpCd - dt);
    this.hunger = Math.max(0, this.hunger - dt * 0.08);
    if (this.hunger <= 0) this.hp = Math.max(0, this.hp - dt * 0.5);

    const near = this.nearestMonster;
    const threatRange = this.traits.flee > 2 ? 15 : 9;
    const seesMonster = near && near.dist < threatRange &&
      (near.dist < 5 || this.game.world.lineOfSight(this.x, this.z, near.monster.x, near.monster.z));
    this.danger = seesMonster ? near.monster : null;

    const fleeing = this.state === 'flee' || this.state === 'hide' || this.state === 'hideAtRoom';
    if (this.danger && !fleeing) {
      this._startFlee();
    }
    if (this.state === 'flee' || this.state === 'hide') {
      this._updateFlee(dt);
      this.char.speed = this.speed;
      this.char.update(dt);
      this._sync(dt);
      return;
    }

    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.6 + Math.random() * 0.4;
      this._think();
    }

    if (this.sleeping) {
      const bed = this.room?.structures.find((s) => s.kind === 'bed' && s.built && !s.dead);
      if (bed) this.cash += bed.incomeAt() * 0.75 * dt * (ROOM_TRAITS[this.room?.trait]?.income || 1);
      this.char.setAnim('sleep');
      this.char.speed = 0;
      this.char.update(dt);
      this._sync(dt);
      if (this.stateTimer > 9) {
        this.sleeping = false;
        this.state = 'idle';
      }
      return;
    }

    if (this.busy > 0) {
      this.busy -= dt;
      this.char.setAnim(this.busyKind || 'build');
      this.char.speed = 0;
      this.char.update(dt);
      this._sync(dt);
      if (this.buildNoise > 0) {
        this.buildNoise -= dt;
        if (this.buildNoise <= 0) this.game.emitNoise(this.x, this.z, 12, 'building');
      }
      if (this.busy <= 0) this._finishBusy?.();
      return;
    }

    if (this.state === 'fight') {
      this._updateFight(dt);
    } else {
      this._followPath(dt);
    }

    this.char.setAnim(this.speed > 0.2 ? 'walk' : 'idle');
    this.char.speed = this.speed;
    this.char.update(dt);
    this._sync(dt);
  }

  /* ------------------------------ think ------------------------------ */
  _think() {
    const game = this.game;

    // 1. A safe room is the first goal.
    if (!this.room) {
      this._seekRoom();
      return;
    }

    // 2. Repair the door when it is damaged (they live behind it).
    if (this.room.door.hp < this.room.door.maxHp * 0.55 && this.cash > 60 && this.state !== 'repairDoor') {
      this._repairDoor();
      return;
    }

    // 3. Medic helps wounded neighbours.
    if (this.traits.heal && this.helpCd <= 0) {
      const hurt = game.aiSurvivors.find((s) => s !== this && s.alive && s.hp < 55 && dist(s.x, s.z, this.x, this.z) < 7);
      if (hurt) {
        this._moveTo(hurt.x, hurt.z, 'help');
        this.helpCd = 8;
        return;
      }
    }

    // 4. Build something useful in the room.
    const plan = this._nextBuild();
    if (plan && this.cash >= plan.cost.cash && this.scrap >= plan.cost.scrap) {
      const slot = this.room.slots.find((s) => !s.structure);
      if (slot) {
        this._moveTo(this.room.center.x, this.room.center.z, 'build', () => {
          if (game.buildForBot(this, this.room, plan.id)) {
            // The Leader's presence speeds up nearby survivors.
            const leaderNear = game.mode === 'solo' && game.player?.def.id === 'bram'
              && dist(game.player.x, game.player.z, this.x, this.z) < 7;
            this.busy = plan.buildTime * (leaderNear ? 0.85 : 1);
            this.busyKind = 'build';
            this.buildNoise = 1.5;
            this.stateTimer = 0;
          }
        });
        return;
      }
    }

    // 5. Scavenge nearby scrap if it is worth the risk.
    if (this.traits.scavenge >= 1.2 && this.cash < 700) {
      const pile = this._nearestScrap(26);
      if (pile) {
        this._moveTo(pile.x, pile.z, 'scavenge', () => {
          game.collectScrapForBot(this, pile);
        });
        return;
      }
    }

    // 6. Sleep for money in the bed.
    const bed = this.room.structures.find((s) => s.kind === 'bed' && s.built && !s.dead);
    if (bed && this.state !== 'sleep') {
      this._moveTo(bed.slot.x, bed.slot.z, 'sleep', () => {
        this._startSleep(bed);
      });
      return;
    }

    // 7. Default: wait by the bed / patrol the room.
    if (this.state !== 'idle') return;
    const wander = { x: this.room.center.x + (Math.random() - 0.5) * 2.5, z: this.room.center.z + (Math.random() - 0.5) * 2.5 };
    this._moveTo(wander.x, wander.z, 'idle');
  }

  _seekRoom() {
    const game = this.game;
    const free = game.world.rooms.filter((r) => !r.owner);
    if (!free.length) {
      this._moveTo(this.spawn.x, this.spawn.z, 'idle');
      return;
    }
    let best = null, bd = 1e9;
    for (const r of free) {
      const d = dist(r.center.x, r.center.z, this.x, this.z);
      if (d < bd) { bd = d; best = r; }
    }
    this._moveTo(best.center.x, best.center.z, 'claimRoom', () => {
      if (!best.owner) {
        game.claimRoom(best, this);
        this.room = best;
        this.state = 'idle';
      } else {
        this.thinkTimer = 0.2;
      }
    });
  }

  _nextBuild() {
    const room = this.room;
    if (!room) return null;
    const has = (kind) => room.structures.some((s) => s.kind === kind && !s.dead);
    const levels = (kind) => room.structures.filter((s) => s.kind === kind && !s.dead);
    const t = this.traits;
    if (!has('bed')) return { id: 'bed', cost: STRUCTURES.bed.cost, buildTime: 1.6 };
    if (t.gadget > 2 && !has('generator') && this.cash > 280) return { id: 'generator', cost: STRUCTURES.generator.cost, buildTime: 2 };
    if (!has('barricade') && this.cash > 120) return { id: 'barricade', cost: STRUCTURES.barricade.cost, buildTime: 1.4 };
    if (!has('turret') && this.cash > 240) return { id: 'turret', cost: STRUCTURES.turret.cost, buildTime: 2 };
    if (t.build > 2 && levels('barricade').length < 2 && this.cash > 200) return { id: 'barricade', cost: STRUCTURES.barricade.cost, buildTime: 1.4 };
    if (!has('alarm') && this.cash > 180) return { id: 'alarm', cost: STRUCTURES.alarm.cost, buildTime: 1.4 };
    if (!has('slowTrap') && this.cash > 240) return { id: 'electricTrap', cost: STRUCTURES.electricTrap.cost, buildTime: 1.8 };
    if (!has('medStation') && this.cash > 380) return { id: 'medStation', cost: STRUCTURES.medStation.cost, buildTime: 2 };
    if (levels('turret').length < 2 && this.cash > 320) return { id: 'turret', cost: STRUCTURES.turret.cost, buildTime: 2 };
    return null;
  }

  _repairDoor() {
    const game = this.game;
    game.repairDoorForBot(this, this.room);
    this.state = 'repairDoor';
    this.busy = 1.8;
    this.busyKind = 'repair';
    this.buildNoise = 1.2;
  }

  _nearestScrap(maxDist) {
    let best = null, bd = maxDist * maxDist;
    for (const s of this.game.world.scrap) {
      if (s.taken) continue;
      const d = dist(s.x, s.z, this.x, this.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  _updateFight(dt) {
    const monster = this.danger || this.game.monsters.find((m) => m.alive && dist(m.x, m.z, this.x, this.z) < 4);
    if (!monster) { this.state = 'idle'; return; }
    const d = dist(monster.x, monster.z, this.x, this.z);
    if (d > 1.6) {
      this._moveTo(monster.x, monster.z, 'fight');
    } else {
      this.speed = 0;
      const want = Math.atan2(monster.x - this.x, monster.z - this.z);
      this.facing = want;
      this.char.setAnim('attack');
      if (this.attackCd <= 0) {
        this.attackCd = 1.1;
        monster.takeDamage(7 + (this.personality === 'Fighter' ? 5 : 0), 'survivor');
      }
    }
  }

  _startFlee() {
    const monster = this.danger;
    this.sleeping = false;
    this.busy = 0;
    this.state = 'flee';
    this.stateTimer = 0;
    const room = this.room;
    if (room && monster) {
      // run away from the monster, toward the room when it makes sense
      const awayRoom = room;
      const dRoom = dist(awayRoom.center.x, awayRoom.center.z, monster.x, monster.z);
      if (dRoom > 6) {
        this._moveTo(awayRoom.center.x, awayRoom.center.z, 'hideAtRoom', () => {
          this._startHide();
        });
        return;
      }
    }
    const target = this.game.world.nearestOpen(this.x + (Math.random() - 0.5) * 10, this.z + (Math.random() - 0.5) * 10);
    this._moveTo(target.x, target.z, 'flee');
    this.state = 'flee';
  }

  _startHide() {
    this.hidden = true;
    this.sleeping = false;
    this.state = 'hide';
    this.stateTimer = 0;
    this.char.setAnim('hide');
  }

  _updateFlee(dt) {
    const monster = this.nearestMonster;
    if (this.state === 'hide') {
      this.speed = 0;
      this.char.setAnim('hide');
      if (!monster || monster.dist > 6 || this.stateTimer > 7) {
        this.hidden = false;
        this.state = 'idle';
        this.stateTimer = 0;
        this.thinkTimer = 0;
      }
      return;
    }
    if (!monster || monster.dist > 13) {
      this.state = 'hide';
      this.stateTimer = 0;
      if (this.room) this._startHide();
      else this.state = 'idle';
      return;
    }
    // Keep moving away.
    this.repathTimer -= dt;
    if (!this.path || this.repathTimer <= 0) {
      this.repathTimer = 0.9;
      const away = Math.atan2(this.x - monster.monster.x, this.z - monster.monster.z);
      const gx = clamp(this.x + Math.sin(away) * 9, 3, (this.game.world.W - 2) * 2 - 3);
      const gz = clamp(this.z + Math.cos(away) * 9, 3, (this.game.world.H - 2) * 2 - 3);
      const open = this.game.world.nearestOpen(gx, gz);
      this.path = this.game.world.path({ x: this.x, z: this.z }, open, false);
      this.pathIndex = 0;
    }
    this._followPath(dt, 1.25);
  }

  _moveTo(x, z, state, onArrive) {
    if (this.state !== state || !this.goal || dist(this.goal.x, this.goal.z, x, z) > 1.2) {
      this.state = state;
      this.stateTimer = 0;
      this.goal = { x, z };
      this.onArrive = onArrive || null;
      this.repathTimer = 0;
    }
  }

  _followPath(dt, speedMult = 1) {
    this.repathTimer -= dt;
    if (this.goal && (!this.path || this.repathTimer <= 0)) {
      this.repathTimer = 0.9;
      this.path = this.game.world.path({ x: this.x, z: this.z }, this.goal, false);
      this.pathIndex = 0;
      if (!this.path) {
        this.goal = null;
        this.path = null;
        this.thinkTimer = 0.4;
        return;
      }
    }
    if (!this.path || this.pathIndex >= this.path.length) {
      this.speed = 0;
      if (this.goal) {
        const cb = this.onArrive;
        this.goal = null;
        this.onArrive = null;
        this.path = null;
        this.state = 'idle';
        if (cb) cb();
      }
      return;
    }
    const target = this.path[this.pathIndex];
    const dx = target.x - this.x;
    const dz = target.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.45) {
      this.pathIndex++;
      return;
    }
    const step = this.maxSpeed * speedMult * dt;
    const px = this.x, pz = this.z;
    const res = this.game.world.moveWithCollision(this.x, this.z, (dx / d) * step, (dz / d) * step, this.radius, false);
    this.x = res.x;
    this.z = res.z;
    if (Math.abs(res.x - px) < 0.0001 && Math.abs(res.z - pz) < 0.0001 && d > 1.5) {
      // stuck against geometry: force a repath next frame
      this.path = null;
      this.repathTimer = 0;
    }
    this.speed = this.maxSpeed * speedMult;
    const want = Math.atan2(dx, dz);
    let diff = ((want - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.facing += diff * damp(12, dt);

    this.footTimer -= dt;
    if (this.footTimer <= 0) {
      this.footTimer = 0.55;
      this.game.emitNoise(this.x, this.z, 6, 'footstep');
    }
  }

  _startSleep(bed) {
    this.sleeping = true;
    this.x = bed.slot.x;
    this.z = bed.slot.z;
    this.mesh.position.set(this.x, 0, this.z);
    this.facing = bed.group.rotation.y + Math.PI;
    this.mesh.rotation.y = this.facing;
    this.state = 'sleep';
    this.stateTimer = 0;
    this.char.setAnim('sleep');
  }

  _sync(dt) {
    const k = damp(16, dt);
    this.mesh.position.x += (this.x - this.mesh.position.x) * k;
    this.mesh.position.z += (this.z - this.mesh.position.z) * k;
    let diff = ((this.facing - this.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.mesh.rotation.y += diff * damp(12, dt);
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this.hidden = false;
    this.sleeping = false;
    this.busy = 0;
    this.game.effects.spawnBurst(this.x, 1.1, this.z, '#c8382f', 5, 1.6);
    if (this.hp <= 0) this.die();
  }

  heal(amount) {
    if (this.alive) this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  die() {
    this.alive = false;
    this.hp = 0;
    this.sleeping = false;
    this.hidden = false;
    this.char.setAnim('dead');
    this.game.audio.play('death', { volume: 0.6 });
    this.game.onSurvivorDied(this);
  }

  spend(cost) {
    if (this.cash < (cost.cash || 0) || this.scrap < (cost.scrap || 0)) return false;
    this.cash -= cost.cash || 0;
    this.scrap -= cost.scrap || 0;
    return true;
  }
}
