/**
 * Player.js — the controllable survivor: movement, stamina, attack,
 * sleeping for income, hiding under the bed, and room claiming.
 */
import * as THREE from 'three';
import { buildSurvivor } from '../core/Assets.js';
import { clamp, damp } from '../core/utils.js';
import { WAYNE, SHAWN, TIFF, JESS } from '../data/content.js';

export class Player {
  constructor(game, def, spawn) {
    this.game = game;
    this.def = def;
    this.char = buildSurvivor(def, { flashlight: true });
    this.mesh = this.char.group;
    this.mesh.position.set(spawn.x, 0, spawn.z);
    game.scene.add(this.mesh);

    this.x = spawn.x;
    this.z = spawn.z;
    this.y = 0;
    this.radius = 0.42;
    this.facing = 0;
    this._isWayne = def.id === 'wayne';
    this.resourceMult = def.id === 'shawn' ? SHAWN.resourceMult : 1;
    this.damageMult = def.id === 'tiff' ? TIFF.damageMult : 1;
    this.doorShield = def.id === 'jess' ? JESS.shieldHp : 0;
    const wayneSpeed = this._isWayne ? WAYNE.speedMult : 1;
    this.moveSpeed = 3.4 * wayneSpeed;
    this.sprintSpeed = 5.6 * wayneSpeed;
    this.speed = 0;
    this.maxHp = this._isWayne ? WAYNE.hp : 100;
    this.hp = this.maxHp;
    this.stamina = 100;
    this.maxStamina = 100;
    this.hunger = 100;
    this.alive = true;
    this.sleeping = false;
    this.hidden = false;
    this.attacking = 0;
    this.attackCd = 0;
    this.attackDone = false;
    this.invuln = 0;
    this.footTimer = 0;
    this.room = null;
    this.bed = null;
    this.noiseMod = def.role === 'The Quiet One' ? 0.7 : this._isWayne ? WAYNE.noiseMult : 1;
    this.damageTakenThisNight = 0;
    this.kills = 0;
    this.torch = new THREE.PointLight('#ffdda8', 2.2, 13, 2);
    this.torch.position.set(0, 1.5, 0.4);
    this.mesh.add(this.torch);
    this.char.setAnim('idle');
  }

  get displayName() { return this.def.name; }
  get isPlayer() { return true; }

  contains() { return false; }

  nearBed() {
    const room = this.room?.owner === 'player' ? this.room : this.game.playerRoom;
    if (!room) return null;
    return room.structures.find((s) => s.kind === 'bed' && s.built && !s.dead) || null;
  }

  update(dt, input) {
    if (!this.alive) {
      this.char.setAnim('dead');
      this.char.update(dt);
      return;
    }
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);

    if (this.attacking > 0) {
      this.attacking -= dt;
      this.char.setAnim('attack');
      if (!this.attackDone && this.attacking < 0.22) {
        this.attackDone = true;
                  this.game.resolvePlayerAttack(this);
      }
    }

    if (this.sleeping) {
      this.char.setAnim('sleep');
      this.char.speed = 0;
      this.char.update(dt);
      this.stamina = Math.min(this.maxStamina, this.stamina + 18 * dt);
      this._syncMesh(dt);
      return;
    }

    if (this.hidden) {
      this.char.setAnim('hide');
      this.char.speed = 0;
      this.char.update(dt);
      this.stamina = Math.min(this.maxStamina, this.stamina + 16 * dt);
      this.hp = Math.min(this.maxHp, this.hp + 0.6 * dt);
      this._syncMesh(dt);
      return;
    }

    let dx = input.x;
    let dz = input.z;
    const mag = Math.hypot(dx, dz);
    if (mag > 1) { dx /= mag; dz /= mag; }
    const moving = mag > 0.08;
    const sprinting = input.sprint && moving && this.stamina > 2;
    const targetSpeed = sprinting ? this.sprintSpeed : this.moveSpeed;
    const slow = this.def.role === 'Runner' ? 1.15 : 1;
    const desired = moving ? targetSpeed * slow : 0;
    this.speed += (desired - this.speed) * damp(12, dt);
    if (this.speed < 0.02) this.speed = 0;

    if (this.attacking <= 0) this.char.setAnim(this.speed > 0.2 ? (sprinting ? 'run' : 'walk') : 'idle');

    if (moving) {
      const step = this.speed * dt;
      const res = this.game.world.moveWithCollision(this.x, this.z, dx * step, dz * step, this.radius, false);
      this.x = res.x;
      this.z = res.z;
      const wantFacing = Math.atan2(dx, dz);
      let diff = ((wantFacing - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      this.facing += diff * damp(14, dt);
      this.footTimer -= dt;
      const interval = sprinting ? 0.29 : 0.46;
      if (this.footTimer <= 0) {
        this.footTimer = interval;
        this.game.audio.footstep(false);
        this.game.emitNoise(this.x, this.z, (sprinting ? 11 : 6.5) * this.noiseMod, 'footstep');
      }
    }

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - 20 * dt);
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + (moving ? 8 : 15) * dt);
    }
    if (!this.game.coopGuest) {
      this.hunger = Math.max(0, this.hunger - dt * 0.12);
      if (this.hunger < 20 && !this._isWayne) this.hp = Math.max(0, this.hp - dt * 0.4);
    }

    this.char.speed = this.speed;
    this.char.update(dt);
    this._syncMesh(dt);
  }

  _syncMesh(dt) {
    const lerpK = damp(18, dt);
    this.mesh.position.x += (this.x - this.mesh.position.x) * lerpK;
    this.mesh.position.z += (this.z - this.mesh.position.z) * lerpK;
    this.mesh.position.y = 0;
    let diff = ((this.facing - this.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.mesh.rotation.y += diff * damp(14, dt);
  }

  attack() {
    if (this.attacking > 0 || this.attackCd > 0 || this.sleeping || this.hidden || !this.alive) return false;
    this.attacking = 0.42;
    this.attackCd = 0.55;
    this.attackDone = false;
    this.char.attackT = 0;
    this.game.emitNoise(this.x, this.z, 10, 'combat');
    return true;
  }

  takeDamage(amount, source = 'monster') {
    if (!this.alive || this.invuln > 0) return;
    const mult = this.def.role === 'Medic' ? 0.92 : 1;
    const dmg = amount * mult;
    this.hp -= dmg;
    this.damageTakenThisNight += dmg;
    this.invuln = 0.45;
    this.sleeping = false;
    this.game.audio.play('hurt', { volume: 0.9 });
    this.game.effects.spawnBurst(this.x, 1.1, this.z, '#c8382f', 7, 1.8);
    this.game.ui.flashDamage();
    this.game.shake(0.32);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
  }

  heal(amount) {
    if (!this.alive) return;
    const mult = this.def.role === 'Medic' ? 1.25 : 1;
    this.hp = Math.min(this.maxHp, this.hp + amount * mult);
  }

  die() {
    this.alive = false;
    this.sleeping = false;
    this.hidden = false;
    this.char.setAnim('dead');
    this.game.audio.play('death');
    this.game.onPlayerDied(this);
  }

  startSleep() {
    const bed = this.nearBed();
    const room = this.room?.owner === 'player' ? this.room : this.game.playerRoom;
    if (!room || room.owner !== 'player' || !bed) return false;
    this.room = room;
    this.sleeping = true;
    this.hidden = false;
    this.x = bed.slot.x;
    this.z = bed.slot.z;
    this.mesh.position.set(this.x, 0, this.z);
    // Lie along the bed with the head on the pillows. The bed model's pillow
    // end is its local +Z, half a turn from the model's own facing. Set
    // `facing` too, or _syncMesh turns the sleeper back to the old direction.
    const bedYaw = bed.group.rotation.y + Math.PI;
    this.facing = bedYaw;
    this.mesh.rotation.y = bedYaw;
    this.char.setAnim('sleep');
    this.game.tutorial?.event('sleep');
    return true;
  }

  wake() {
    if (!this.sleeping) return;
    this.sleeping = false;
    this.char.setAnim('idle');
  }

  toggleHide() {
    if (this.sleeping) this.wake();
    this.hidden = !this.hidden;
    this.char.setAnim(this.hidden ? 'hide' : 'idle');
    return this.hidden;
  }
}
