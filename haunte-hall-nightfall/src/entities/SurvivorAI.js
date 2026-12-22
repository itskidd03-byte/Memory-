/**
 * SurvivorAI.js — independent survivors with personality-weighted
 * utility decisions. They claim bedrooms, sleep for money, build and
 * repair, scavenge, flee, hide and help each other.
 */
import { buildSurvivor } from '../core/Assets.js';
import { STRUCTURES, ROOM_TRAITS, ORE_KINDS, BOT_TURRET_KINDS, isBasicBotBuild, isTurretKind, doorUpgradeCost } from '../data/content.js';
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
    this.raider = false;
    // Hostile NPCs tried to take the player's room. The player can fight back.
    this.hostile = false;
    this.raidRoom = null;
    this.raidOwner = null;
    this._raidPath = null;
  }

  get isPlayer() { return false; }

  contains(x, z) { return Math.abs(x - this.x) < 0.5 && Math.abs(z - this.z) < 0.5; }

  get nearestMonster() {
    let best = null, bd = 1e9;
    // Wayne's story raiders hunt the cursed nodes first, across the whole dorm.
    if (this.raider && this.game.story?.isWayne) {
      for (const m of this.game.monsters) {
        if (!m.alive || !m.isNode || m.team !== 'wayne') continue;
        const d = (m.x - this.x) ** 2 + (m.z - this.z) ** 2;
        if (d < bd) { bd = d; best = m; }
      }
      if (best) return { monster: best, dist: Math.sqrt(bd) };
    }
    bd = 1e9;
    for (const m of this.game.monsters) {
      if (!m.alive || m.disguised) continue;
      // Converted NPCs are allies: they skip Corruption allies and Wayne himself.
      // They may attack enemy Wayne's nodes in a survivor campaign, plus bosses and mini bosses.
      if (this.wayneConverted) {
        if (m.isWayneAlly) continue;
        if (m.isNode) {
          if (this.game.story?.isWayne || m.team !== 'wayne') continue;
        } else if (m.team === 'wayne') continue;
      }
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
    const eager = this.raider || this.wayneConverted;
    const threatRange = eager ? Infinity : (this.traits.flee > 2 ? 15 : 9);
    const seesMonster = near && near.dist < threatRange &&
      (eager || near.dist < 5 || this.game.world.lineOfSight(this.x, this.z, near.monster.x, near.monster.z));
    this.danger = seesMonster ? near.monster : null;

    const fleeing = this.state === 'flee' || this.state === 'hide' || this.state === 'hideAtRoom';
    if (this.danger && !fleeing && this.state !== 'fight') {
      // Brave survivors hold the door for their room; the others run and hide. Raiders always attack.
      if (this.wayneConverted) {
        // Converted NPCs never run. They fight enemies near them, or hunt anywhere when every room is claimed.
        const hunt = !(this.game.world?.rooms || []).some((r) => !r.owner);
        if (hunt || this._shouldFight(near)) this._startFight(near.monster);
      } else if (this.raider || this._shouldFight(near)) this._startFight(near.monster);
      else this._startFlee();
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
      // Converted NPCs stay in bed until they can afford the next build or upgrade.
      const stay = this.wayneConverted && this.stateTimer > 9 && this.stateTimer < 18 && (this._nextBuild() || this._nextUpgrade());
      if (this.stateTimer > 9 && !stay) {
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
      if (this.busy <= 0) {
        if (this.state === 'repairDoor') this.state = 'idle';
        const cb = this._finishBusy;
        this._finishBusy = null;
        cb?.();
      }
      return;
    }

    if (this.state === 'fight') {
      this._updateFight(dt);
    } else if (this.state === 'raidDoor' || this.state === 'killOwner') {
      this._updateRaid(dt);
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

    // 0. Hold the line while a monster is still close. Brave survivors fight on.
    if (this.state === 'fight') {
      const near = this.nearestMonster;
      const huntAll = this.wayneConverted && !(game.world?.rooms || []).some((r) => this._canClaim(r));
      const hold = this.wayneConverted ? (huntAll || (near && near.dist < 20)) : (near && near.dist < 8);
      if (hold && this.hp > this.maxHp * 0.25) return;
      this.state = 'idle';
    }
    // A raid runs in _updateRaid; think must not replace it.
    if (this.state === 'raidDoor' || this.state === 'killOwner') return;

    const claimable = (game.world?.rooms || []).some((r) => this._canClaim(r));

    // Converted NPCs: claim a free room and build. When every room is claimed, they hunt zombies.
    if (this.wayneConverted && !claimable) {
      if (!this.room && this._tryRaid(game)) return;
      const near = this.nearestMonster;
      if (near) { this._startFight(near.monster); return; }
      if (!this.room) { if (this.state !== 'idle') this.state = 'idle'; return; }
    }

    // 1. A safe room is the first goal. A dead owner's room is free to take.
    if (!this.room) {
      if (claimable) { this._seekRoom(); return; }
      // Every room is claimed: raid one in prep, or fight monsters in the hall at night.
      if (this._tryRaid(game)) return;
      if (game.mode === 'monster') { this._moveTo(this.spawn.x, this.spawn.z, 'idle'); return; }
      const near = this.nearestMonster;
      if (near) { this._startFight(near.monster); return; }
      if (this.state !== 'idle') this.state = 'idle';
      return;
    }

    // 2. Repair the door when it is damaged (they live behind it).
    const door = this.room.door;
    const repairAt = game.phase === 'night' ? 0.78 : 0.55;
    // You cannot patch a door while a monster is bashing it.
    const monsterAtDoor = (game.monsters || []).some((m) => m && m.alive && !m.disguised &&
      ((m.doorRoom === this.room && (m.state === 'door' || m.state === 'hunt')) || dist(m.x, m.z, door.x, door.z) < 4));
    if (door.hp < door.maxHp * repairAt && !door.broken && !monsterAtDoor) {
      const missing = door.maxHp - door.hp;
      const scrapNeeded = Math.max(3, Math.ceil(missing * 0.05));
      if (this.scrap >= scrapNeeded && this.state !== 'repairDoor') {
        this._repairDoor();
        return;
      }
    }

    // 3. Upgrade the door before building turrets, generator or the gold ore node.
    const doorCost = doorUpgradeCost(door.level || 1);
    if (!door.broken && !door.diamond && doorCost && !doorCost.gold && !doorCost.power
      && this.cash >= (doorCost.cash || 0) && game.upgradeDoorForBot && this.state !== 'upgradeDoor') {
      this._moveTo(this.room.center.x, this.room.center.z, 'upgradeDoor', () => {
        if (game.upgradeDoorForBot(this, this.room)) {
          this.busy = 1.2;
          this.busyKind = 'build';
          this.buildNoise = 1.0;
          this.stateTimer = 0;
        }
      });
      return;
    }

    // 4. Medic helps wounded neighbours.
    if (this.traits.heal && this.helpCd <= 0) {
      const hurt = game.aiSurvivors.find((s) => s !== this && s.alive && s.hp < 55 && dist(s.x, s.z, this.x, this.z) < 7);
      if (hurt) {
        this._moveTo(hurt.x, hurt.z, 'help');
        this.helpCd = 8;
        return;
      }
    }

    // 4. Build something useful in the room, then upgrade when rich.
    const slot = this.room.slots.find((s) => !s.structure);
    if (slot) {
      const plan = this._nextBuild();
      if (plan) {
        this._moveTo(this.room.center.x, this.room.center.z, 'build', () => {
          if (game.buildForBot(this, this.room, plan.id)) {
            // The Leader's presence speeds up nearby survivors. Prestige improves Bram's perk.
            const leaderNear = game.mode === 'solo' && game.player?.def.id === 'bram'
              && dist(game.player.x, game.player.z, this.x, this.z) < 7;
            const bramMult = leaderNear && game.survivorDef?.id === 'bram'
              ? (game.save?.prestigeCharMult?.('bram') ?? 1) : 1;
            this.busy = plan.buildTime * (leaderNear ? Math.max(0.35, 1 - 0.15 * bramMult) : 1);
            this.busyKind = 'build';
            this.buildNoise = 1.5;
            this.stateTimer = 0;
          }
        });
        return;
      }
    }
    const upgrade = this._nextUpgrade();
    if (upgrade) {
      this._moveTo(this.room.center.x, this.room.center.z, 'upgrade', () => {
        const s = upgrade.structure;
        if (!s.dead && s.built && s.upgradeCost && this.spend(s.upgradeCost)) {
          s.upgrade();
          this.busy = 1.3;
          this.busyKind = 'build';
          this.buildNoise = 1.1;
          this.stateTimer = 0;
        }
      });
      return;
    }

    // 5. Scavenge nearby scrap if it is worth the risk. Converted NPCs only pick up scrap inside their own room, so they never leave to walk the hall.
    if ((this.traits.scavenge >= 1.2 || this.wayneConverted) && this.cash < 700) {
      const pile = this.wayneConverted ? this._nearestScrapInRoom() : this._nearestScrap(26);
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

  /** A room is free when it has no owner or its owner is dead. */
  _canClaim(r) {
    if (!r || r.wayneOwned || r.owner === 'wayne') return false;
    if (!r.owner) return true;
    if (r.ownerDead) return true;
    return r.owner === 'bot' && Boolean(r.ai) && r.ai.alive === false;
  }

  _seekRoom() {
    const game = this.game;
    const free = (game.world?.rooms || []).filter((r) => this._canClaim(r));
    if (!free.length) {
      this._moveTo(this.spawn.x, this.spawn.z, 'idle');
      return;
    }
    // Pick a room with room to build and good traits, not just the closest one.
    const t = this.traits;
    let best = null, bestScore = 1e9;
    for (const r of free) {
      const d = dist(r.center.x, r.center.z, this.x, this.z);
      const spaces = r.slots?.length || 12;
      let score = d - (t.build > 2 ? spaces * 0.35 : 0);
      if (r.trait === 'rich') score -= 4;
      if (r.trait === 'quiet') score -= 5;
      if (r.trait === 'cursed') score += 5;
      if (r.ownerDead) score -= 3; // lived-in rooms have walls and defences already
      if (score < bestScore) { bestScore = score; best = r; }
    }
    this._moveTo(best.center.x, best.center.z, 'claimRoom', () => {
      if (this._canClaim(best)) {
        game.claimRoom(best, this);
        if (best.ai === this) {
          this.room = best;
          this.hostile = false;
          this.state = 'idle';
        } else {
          this.thinkTimer = 0.2;
        }
      } else {
        this.thinkTimer = 0.2;
      }
    });
  }

  /** Ordered wish list for the room: bed, gun turret, generator, gold node, research table, more turret types, then defence. */
  _buildPlanList() {
    const room = this.room;
    if (!room) return [];
    const live = room.structures.filter((s) => !s.dead);
    const has = (kind) => live.some((s) => s.kind === kind);
    const count = (kind) => live.filter((s) => s.kind === kind).length;
    const t = this.traits;
    const plans = [];
    const add = (id) => {
      if (!isBasicBotBuild(id)) return;
      plans.push({ id, cost: STRUCTURES[id].cost, buildTime: STRUCTURES[id].buildTime });
    };
    if (!has('bed')) { add('bed'); return plans; }
    // Core survival kit: a gun, power, a gold node and a research table.
    if (count('turret') < 1) add('turret');
    if (!has('generator')) add('generator');
    if (!has('goldOre')) add('goldOre');
    if (!has('researchStation')) add('researchStation');
    // More turret types, then a second gun turret.
    for (const kind of BOT_TURRET_KINDS) if (kind !== 'turret' && !has(kind)) add(kind);
    if (count('turret') < 2) add('turret');
    // Simple defence and comfort.
    if (count('barricade') < 2) add('barricade');
    if (!has('alarm')) add('alarm');
    if (!has('slowTrap')) add('slowTrap');
    if (!has('electricTrap')) add('electricTrap');
    if (!has('repairStation')) add('repairStation');
    if ((t.heal || t.sleep >= 1.8) && !has('medStation')) add('medStation');
    return plans;
  }

  /** Save for the first wish-list item. Never skip ahead to a cheaper item. */
  _nextBuild() {
    const plans = this._buildPlanList();
    for (const p of plans) {
      if (p.id === 'goldOre') {
        // One ore node per room: skip the gold node when this room has another ore node.
        const taken = (this.room?.structures || []).some((s) => s && !s.dead && ORE_KINDS.includes(s.kind));
        if (taken) continue;
      }
      const cost = p.cost || {};
      return this.cash >= (cost.cash || 0) && this.scrap >= (cost.scrap || 0) ? p : null;
    }
    return null;
  }

  /** Raise every built basic structure the survivor can pay for. Turrets go first. */
  _nextUpgrade() {
    const room = this.room;
    if (!room) return null;
    const built = (room.structures || []).filter((s) => s && !s.dead && s.built && s.def?.upgrade
      && typeof s.upgrade === 'function' && !s.upgradeCost?.gold && !s.upgradeCost?.power
      && this.cash >= (s.upgradeCost.cash || 0) && this.scrap >= (s.upgradeCost.scrap || 0));
    if (!built.length) return null;
    const rank = (s) => {
      if (isTurretKind(s.kind)) return 0;
      if (s.kind === 'generator') return 1;
      if (ORE_KINDS.includes(s.kind)) return 2;
      if (s.kind === 'researchStation') return 3;
      if (s.kind === 'bed') return 4;
      return 5;
    };
    built.sort((a, b) => rank(a) - rank(b) || (a.upgradeCost.cash || 0) - (b.upgradeCost.cash || 0));
    const pick = built[0];
    return { structure: pick, cost: pick.upgradeCost };
  }

  /** Brave personalities fight for their room; others run. A survivor with no room fights from the hall. */
  _shouldFight(near) {
    if (!near || !near.monster) return false;
    // Converted NPCs fight zombies on sight, even without a room.
    if (this.wayneConverted) return near.dist < 20 && this.hp > this.maxHp * 0.15;
    const t = this.traits;
    if (!this.room) return this.game?.mode !== 'monster' && near.dist < 20 && this.hp > this.maxHp * 0.15;
    if (t.fight < 1.4) return false;
    if (this.hp < this.maxHp * 0.3) return false;
    const room = this.room;
    const m = near.monster;
    if (!room) return false;
    const atRoom = dist(m.x, m.z, room.center.x, room.center.z) < 7.5;
    const onMe = near.dist < 3;
    return (atRoom || onMe) && near.dist < 6.5;
  }

  /* ------------------------------ room raids ------------------------------ */
  /** The living owner of a room: the player or the NPC that owns it. */
  _roomOwnerEntity(room) {
    if (!room) return null;
    if (room.owner === 'player') return this.game.player?.alive ? this.game.player : null;
    if (room.owner === 'bot' && room.ai?.alive) return room.ai;
    return null;
  }

  /** Pick a claimed room to take. Converted allies never turn on the player's rooms. */
  _pickRaidRoom() {
    const game = this.game;
    const rooms = game.world?.rooms || [];
    let best = null, bestScore = -Infinity;
    for (const r of rooms) {
      if (!r || !r.door || r.owner === 'wayne' || r.wayneOwned) continue;
      if (!r.owner || r.ownerDead) continue;
      if (r === this.room) continue;
      if (r.door.diamond) continue;
      if (this.wayneConverted && r.owner === 'player') continue;
      const owner = this._roomOwnerEntity(r);
      if (!owner) continue;
      const d = dist(r.door.x, r.door.z, this.x, this.z);
      const hp = Math.max(1, Number(r.door.hp) || 0), max = Math.max(1, Number(r.door.maxHp) || hp);
      const weak = 1 - Math.max(0, Math.min(1, hp / max));
      const npcBias = r.owner === 'bot' ? 4 : 0; // weaker neighbours before the player's home
      const score = npcBias - d * 0.12 + weak * 6;
      if (score > bestScore) { bestScore = score; best = r; }
    }
    return best;
  }

  /** During prep, a survivor with no room tries to break in and take a claimed one. */
  _tryRaid(game) {
    if (!game || game.phase !== 'prep') return false;
    const room = this._pickRaidRoom();
    if (!room) return false;
    this._startRaid(room);
    return true;
  }

  _startRaid(room) {
    this.raidRoom = room;
    this.raidOwner = null;
    this.state = 'raidDoor';
    this.stateTimer = 0;
    this.sleeping = false;
    this.hidden = false;
    this.busy = 0;
    this.goal = null;
    this.path = null;
    this._raidPath = null;
    this._raidRepath = 0;
    this.hostile = room.owner === 'player';
    if (room.owner === 'player') {
      this.game.ui?.toast?.(`${this.name} wants your room. Hold the door!`, 'bad');
      this.game.caption?.(`${this.name} is breaking into ${room.name || 'your room'}`);
    }
  }

  _endRaid() {
    this.raidRoom = null;
    this.raidOwner = null;
    this._raidPath = null;
    this.hostile = false;
  }

  /** Walk toward a raid point without changing the raid state. */
  _walkRaid(tx, tz, dt, speedMult = 1) {
    const world = this.game.world;
    if (!world) return;
    this._raidRepath = (this._raidRepath || 0) - dt;
    let gx = tx, gz = tz;
    const los = world.lineOfSight ? world.lineOfSight(this.x, this.z, tx, tz) : true;
    if (!los) {
      if (!this._raidPath || this._raidRepath <= 0) {
        this._raidRepath = 0.7;
        this._raidPath = world.path ? world.path({ x: this.x, z: this.z }, { x: tx, z: tz }, false) : null;
        this._raidPathIdx = 0;
      }
      if (this._raidPath && this._raidPath.length) {
        let wp = this._raidPath[this._raidPathIdx];
        while (wp && dist(this.x, this.z, wp.x, wp.z) < 0.45 && this._raidPathIdx < this._raidPath.length - 1) {
          this._raidPathIdx++;
          wp = this._raidPath[this._raidPathIdx];
        }
        if (wp) { gx = wp.x; gz = wp.z; }
      }
    } else {
      this._raidPath = null;
    }
    const dx = gx - this.x, dz = gz - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) { this.speed = 0; return; }
    const step = Math.min(this.maxSpeed * speedMult * dt, d);
    const res = world.moveWithCollision
      ? world.moveWithCollision(this.x, this.z, (dx / d) * step, (dz / d) * step, this.radius, false)
      : { x: this.x + (dx / d) * step, z: this.z + (dz / d) * step };
    this.x = res.x;
    this.z = res.z;
    this.speed = this.maxSpeed * speedMult;
    const want = Math.atan2(dx, dz);
    const diff = ((want - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.facing += diff * damp(12, dt);
    this.footTimer -= dt;
    if (this.footTimer <= 0) {
      this.footTimer = 0.55;
      this.game.emitNoise?.(this.x, this.z, 6, 'footstep');
    }
  }

  _claimRaidRoom(dt, room) {
    const game = this.game;
    const c = room.center || { x: room.door.x, z: room.door.z };
    this._walkRaid(c.x, c.z, dt, 1.0);
    if (dist(this.x, this.z, c.x, c.z) > 1.6) return;
    game.claimRoom?.(room, this);
    if (room.ai === this) {
      this.room = room;
      this.state = 'idle';
    } else {
      this.state = 'idle';
      this.thinkTimer = 0.2;
    }
    this._endRaid();
  }

  /** Prep raid: break the door, then fight the owner until the room is free to claim. */
  _updateRaid(dt) {
    const game = this.game;
    const room = this.raidRoom;
    if (!room || !room.door) { this._endRaid(); this.state = 'idle'; return; }
    // Night falls (or the mode has no prep): stop the raid and fight monsters from the hall.
    const phase = game.phase;
    if (phase && phase !== 'prep') {
      this._endRaid();
      this.state = 'idle';
      this.thinkTimer = 0.2;
      return;
    }
    if (!room.owner) { this._endRaid(); this.state = 'idle'; this.thinkTimer = 0.2; return; }
    const door = room.door;
    const owner = this._roomOwnerEntity(room);
    if (!owner) { this._claimRaidRoom(dt, room); return; }
    if (this.state === 'raidDoor') {
      if (door.broken) {
        this.state = 'killOwner';
        this.raidOwner = owner;
        this._raidPath = null;
        this._raidRepath = 0;
        return;
      }
      // Stand at the hall side of the door before hitting it.
      const ax = Number.isFinite(door.approachX) ? door.approachX : door.x;
      const az = Number.isFinite(door.approachZ) ? door.approachZ : door.z;
      if (dist(this.x, this.z, ax, az) >= 1.3) {
        this._walkRaid(ax, az, dt, 1.4);
        return;
      }
      this.speed = 0;
      this.facing = Math.atan2(door.x - this.x, door.z - this.z);
      this.char.setAnim('attack');
      if (this.attackCd > 0) return;
      this.attackCd = 1.0;
      const dmg = 14 + (this.personality === 'Fighter' ? 6 : 0);
      const broke = game.world.attackDoor?.(room, dmg) ?? false;
      game.audio?.play?.('doorHit', { volume: 0.8 });
      game.effects?.spawnBurst?.(door.x, 1.1, door.z, '#8a6a42', 8, 2);
      game.emitNoise?.(door.x, door.z, 22, 'door');
      game.shake?.(0.08);
      if (broke) {
        game.audio?.play?.('doorBreak');
        game.onDoorBroken?.(room, null);
        this.state = 'killOwner';
        this.raidOwner = owner;
        this._raidPath = null;
        this._raidRepath = 0;
      }
      return;
    }
    if (this.state === 'killOwner') {
      this.raidOwner = owner;
      if (dist(this.x, this.z, owner.x, owner.z) > 1.9) {
        this._walkRaid(owner.x, owner.z, dt, 1.4);
        return;
      }
      this.speed = 0;
      this.facing = Math.atan2(owner.x - this.x, owner.z - this.z);
      this.char.setAnim('attack');
      if (this.attackCd > 0) return;
      this.attackCd = 1.05;
      const dmg = 9 + (this.personality === 'Fighter' ? 5 : 0);
      game.effects?.spawnBurst?.(owner.x, 1.1, owner.z, '#c8382f', 6, 1.6);
      game.emitNoise?.(this.x, this.z, 12, 'combat');
      game.audio?.play?.('hit', { volume: 0.5 });
      owner.takeDamage?.(dmg, 'survivor', this);
    }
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

  /** Nearest scrap pile inside this NPC's own room. Converted NPCs never chase scrap in the hall. */
  _nearestScrapInRoom() {
    const room = this.room;
    if (!room || !room.center) return null;
    let best = null, bd = Infinity;
    for (const s of this.game.world.scrap || []) {
      if (s.taken) continue;
      const inside = typeof room.contains === 'function'
        ? room.contains(s.x, s.z)
        : dist(s.x, s.z, room.center.x, room.center.z) < 4.5;
      if (!inside) continue;
      const d = dist(s.x, s.z, this.x, this.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  _startFight(monster) {
    this.sleeping = false;
    this.hidden = false;
    this.busy = 0;
    this.raidRoom = null;
    this.raidOwner = null;
    this.hostile = false;
    this._raidPath = null;
    this.state = 'fight';
    this.stateTimer = 0;
    this.goal = null;
    this.path = null;
    this.repathTimer = 0;
    this.fightTarget = monster || null;
  }

  _updateFight(dt) {
    const wayneHome = Boolean(this.game.story?.isWayne);
    let live = this.game.monsters.filter((m) => {
      if (!m.alive || m.disguised || m.isStoryWayne) return false;
      if (!this.wayneConverted) return true;
      if (m.isWayneAlly) return false;
      // Converted NPCs attack enemy Wayne's nodes, bosses and mini bosses, but never Wayne himself.
      if (m.isNode) return m.team === 'wayne' && !wayneHome;
      return m.team !== 'wayne';
    });
    if (this.raider && this.game.story?.isWayne) {
      const nodes = live.filter((m) => m.isNode && m.team === 'wayne');
      if (nodes.length) live = nodes;
    }
    let monster = this.fightTarget && this.fightTarget.alive && live.includes(this.fightTarget) ? this.fightTarget : null;
    if (!monster) monster = this.danger && this.danger.alive ? this.danger : null;
    if (monster?.isStoryWayne) monster = null;
    if (!monster) {
      let bd = 49;
      for (const m of live) {
        const d = dist(m.x, m.z, this.x, this.z);
        if (d < bd) { bd = d; monster = m; }
      }
    }
    if (!monster || this.hp < this.maxHp * 0.25) {
      this.state = 'idle';
      this.goal = null;
      this.path = null;
      this.fightTarget = null;
      this.thinkTimer = 0.2;
      return;
    }
    const d = dist(monster.x, monster.z, this.x, this.z);
    if (d > 1.7) {
      if (!this.goal || dist(this.goal.x, this.goal.z, monster.x, monster.z) > 1.2) {
        this.goal = { x: monster.x, z: monster.z };
        this.onArrive = null;
        this.path = null;
        this.repathTimer = 0;
      }
      this._followPath(dt, 1.08);
    } else {
      this.speed = 0;
      this.facing = Math.atan2(monster.x - this.x, monster.z - this.z);
      this.char.setAnim('attack');
      if (this.attackCd <= 0) {
        this.attackCd = 1.1;
        // Converted NPCs are the Assault Team: +2000% attack for every Wayne's Revenge conversion.
        const assaultMult = this.wayneConverted ? (this.game.assaultTeamMult?.() ?? 1 + 20 * (this.game.assaultConversions || 0)) : 1;
        const dmg = (7 + (this.personality === 'Fighter' ? 5 : 0)) * assaultMult;
        monster.takeDamage(dmg, 'survivor', { x: this.x, z: this.z });
        this.game.emitNoise?.(this.x, this.z, 8, 'combat');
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

  takeDamage(amount, source = 'monster', attacker = null) {
    if (!this.alive) return;
    this.hp -= amount;
    this._killer = attacker || null;
    this.hidden = false;
    this.sleeping = false;
    this.busy = 0;
    this.game.effects.spawnBurst(this.x, 1.1, this.z, '#c8382f', 5, 1.6);
    this.game.effects.blood?.(this.x, 1.0, this.z, 9, null);
    if (this.hp <= 0) this.die();
  }

  heal(amount) {
    if (this.alive) this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  die(killer = null) {
    if (this._died) return;
    this._died = true;
    this.alive = false;
    this.hp = 0;
    this.sleeping = false;
    this.hidden = false;
    this.char.setAnim('dead');
    this.game.audio.play('death', { volume: 0.6 });
    this.game.onSurvivorDied(this, killer || this._killer || null);
  }

  spend(cost) {
    if (this.cash < (cost.cash || 0) || this.scrap < (cost.scrap || 0)) return false;
    this.cash -= cost.cash || 0;
    this.scrap -= cost.scrap || 0;
    return true;
  }
}
