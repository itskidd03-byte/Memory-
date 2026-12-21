/**
 * GladiatorFighter.js — arena NPCs for Gladiator mode.
 * They share the combat target interface used by player attacks (x, z, alive,
 * takeDamage, distTo, applyBurn, applySlow) so melee, guns, abilities and
 * projectiles hit them with no duplicated combat code. Each fighter enters
 * through the enemy gate, tracks the player inside the arena, strafes, dodges
 * and uses its own melee or ranged attack with armor, health and death animation.
 */
import * as THREE from 'three';
import { clamp } from '../core/utils.js';
import { ARENA, gladiatorWaveScale } from '../data/gladiator.js';

const _tmpColor = new THREE.Color();

function mat(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, ...extra });
}

function add(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

/** Build a distinctive low-poly fighter for one enemy definition. */
export function buildGladiatorMesh(def, champion = false) {
  const C = def.colors || {};
  const armor = mat(C.armor || '#5a2a2e');
  const armorDark = mat(C.cloth || '#2a1418');
  const trim = mat(C.trim || '#c9a24a', { emissive: C.trim || '#c9a24a', emissiveIntensity: 0.22 });
  const skin = mat(C.skin || '#b98763');
  const metal = mat(C.metal || '#8d949c');
  const dark = mat('#1a171a');
  const glow = new THREE.MeshBasicMaterial({ color: C.glow || '#ff7a45' });
  const boot = mat('#231c1d');
  const g = new THREE.Group();
  g.name = `gladiator-${def.id}`;
  const parts = {};
  const type = def.mesh || def.id;

  // Legs with pivot groups for a walk cycle.
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(-0.16, 0.78, 0);
  legR.position.set(0.16, 0.78, 0);
  for (const [leg, side] of [[legL, -1], [legR, 1]]) {
    add(leg, new THREE.BoxGeometry(0.21, 0.58, 0.24), armorDark, 0, -0.29, 0);
    add(leg, new THREE.BoxGeometry(0.23, 0.2, 0.27), metal, 0, -0.52, 0.02);
    add(leg, new THREE.BoxGeometry(0.24, 0.14, 0.34), boot, 0, -0.69, 0.05);
    if (champion) add(leg, new THREE.BoxGeometry(0.25, 0.06, 0.12), trim, 0, -0.37, 0.1);
    void side;
  }
  g.add(legL, legR);
  parts.legL = legL; parts.legR = legR;

  const body = new THREE.Group();
  g.add(body);
  parts.body = body;

  // Waist / tassets / robe.
  if (type === 'pyromancer') {
    add(body, new THREE.ConeGeometry(0.47, 1.18, 8), armorDark, 0, 0.76, 0);
    add(body, new THREE.CylinderGeometry(0.3, 0.48, 0.26, 8, 1, true), armor, 0, 0.55, 0);
  } else {
    add(body, new THREE.BoxGeometry(0.54, 0.26, 0.36), armorDark, 0, 0.82, 0);
    for (const [sx, sy] of [[-0.19, 0.05], [0.19, 0.05], [0, 0.02]]) {
      add(body, new THREE.BoxGeometry(0.18, 0.36, 0.06), armor, sx, 0.64 + sy, 0.19);
      add(body, new THREE.BoxGeometry(0.18, 0.36, 0.06), armor, sx, 0.64 + sy, -0.19);
    }
    add(body, new THREE.BoxGeometry(0.58, 0.08, 0.4), trim, 0, 0.92, 0);
  }

  const bulk = type === 'brute' ? 1.22 : type === 'duelist' ? 0.9 : 1;
  add(body, new THREE.BoxGeometry(0.52 * bulk, 0.54, 0.32 * bulk), armor, 0, 1.18, 0);
  add(body, new THREE.BoxGeometry(0.56 * bulk, 0.16, 0.35 * bulk), trim, 0, 1.4, 0);
  if (type === 'brute' || champion) {
    add(body, new THREE.BoxGeometry(0.9 * bulk, 0.22, 0.46), armor, 0, 1.46, 0);
    for (const sx of [-1, 1]) {
      add(body, new THREE.ConeGeometry(0.14, 0.3, 5), metal, sx * 0.48 * bulk, 1.6, 0, 0, 0, sx * -0.4);
    }
  }
  if (type === 'legionnaire' || type === 'spearman') {
    add(body, new THREE.BoxGeometry(0.34, 0.12, 0.3), trim, 0.36, 1.42, 0);
  }

  // Head and distinct helmet.
  const head = new THREE.Group();
  head.position.set(0, 1.68, 0);
  body.add(head);
  if (type === 'pyromancer' || type === 'crossbow') {
    add(head, new THREE.SphereGeometry(0.2, 7, 6), armorDark, 0, 0, 0);
    add(head, new THREE.ConeGeometry(0.3, 0.42, 7), armorDark, 0, 0.17, -0.02);
    add(head, new THREE.BoxGeometry(0.26, 0.09, 0.12), dark, 0, -0.01, 0.17);
    add(head, new THREE.SphereGeometry(0.035, 5, 4), glow, -0.08, 0.0, 0.2);
    add(head, new THREE.SphereGeometry(0.035, 5, 4), glow, 0.08, 0.0, 0.2);
  } else {
    add(head, new THREE.SphereGeometry(0.2, 7, 6), skin, 0, 0, 0);
    add(head, new THREE.BoxGeometry(0.42, 0.26, 0.42), metal, 0, 0.08, 0);
    add(head, new THREE.BoxGeometry(0.3, 0.14, 0.1), dark, 0, 0.0, 0.2);
    for (const sx of [-1, 1]) add(head, new THREE.BoxGeometry(0.07, 0.07, 0.04), glow, sx * 0.08, 0.02, 0.255);
    const crestColor = type === 'duelist' ? armorDark : armor;
    add(head, new THREE.BoxGeometry(0.09, 0.22, 0.48), crestColor, 0, 0.28, -0.02);
    if (type === 'legionnaire') add(head, new THREE.BoxGeometry(0.11, 0.16, 0.55), trim, 0, 0.38, -0.02);
    if (type === 'duelist') {
      add(head, new THREE.BoxGeometry(0.06, 0.36, 0.62), trim, 0, 0.34, -0.08);
      add(head, new THREE.BoxGeometry(0.06, 0.3, 0.58), trim, -0.14, 0.32, -0.08);
    }
  }
  if (champion) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(head, new THREE.ConeGeometry(0.05, 0.25, 4), mat('#ffd76a', { emissive: '#ffb02e', emissiveIntensity: 0.7 }), Math.cos(a) * 0.15, 0.3, Math.sin(a) * 0.15);
    }
    const aura = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 5, 18), new THREE.MeshBasicMaterial({ color: '#ffca5a', transparent: true, opacity: 0.65 }));
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.06;
    g.add(aura);
    parts.aura = aura;
  }
  parts.head = head;

  // Arms and weapons.
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  armL.position.set(-0.36 * bulk, 1.38, 0);
  armR.position.set(0.36 * bulk, 1.38, 0);
  body.add(armL, armR);
  for (const [arm, side] of [[armL, -1], [armR, 1]]) {
    add(arm, new THREE.BoxGeometry(0.18, 0.42, 0.2), armorDark, 0, -0.2, 0);
    add(arm, new THREE.BoxGeometry(0.2, 0.18, 0.22), metal, 0, -0.42, 0);
    if (type === 'brute' || champion) add(arm, new THREE.BoxGeometry(0.28, 0.16, 0.3), armor, 0, 0.02, 0);
    void side;
  }
  parts.armL = armL; parts.armR = armR;

  if (type === 'legionnaire') {
    // Tower shield on the left arm.
    const shield = new THREE.Group();
    shield.position.set(-0.17, -0.38, 0.16);
    add(shield, new THREE.BoxGeometry(0.1, 0.98, 0.68), armor, 0, 0, 0);
    add(shield, new THREE.BoxGeometry(0.12, 0.86, 0.1), trim, 0.01, 0, 0);
    add(shield, new THREE.BoxGeometry(0.12, 0.12, 0.56), trim, 0.01, 0.28, 0);
    add(shield, new THREE.CylinderGeometry(0.14, 0.14, 0.06, 8), trim, 0.07, 0, 0, 0, 0, Math.PI / 2);
    armL.add(shield);
    // Short sword.
    add(armR, new THREE.CylinderGeometry(0.035, 0.04, 0.24, 5), dark, 0, -0.52, 0.1);
    add(armR, new THREE.BoxGeometry(0.1, 0.76, 0.045), metal, 0, -0.88, 0.16, 0.16, 0, 0);
    add(armR, new THREE.BoxGeometry(0.26, 0.06, 0.08), trim, 0, -0.56, 0.1);
    parts.weapon = armR;
  } else if (type === 'duelist') {
    for (const arm of [armL, armR]) {
      add(arm, new THREE.CylinderGeometry(0.03, 0.035, 0.2, 5), dark, 0, -0.5, 0.08);
      const blade = add(arm, new THREE.BoxGeometry(0.075, 0.7, 0.035), metal, 0, -0.86, 0.17, 0.2, 0, 0);
      add(arm, new THREE.BoxGeometry(0.035, 0.6, 0.02), glow, 0.02, -0.86, 0.185, 0.2, 0, 0);
      blade.userData.blade = true;
    }
    parts.weapon = armR;
  } else if (type === 'brute') {
    add(armR, new THREE.CylinderGeometry(0.05, 0.065, 1.25, 6), dark, 0, -0.55, 0.18, 0.28, 0, 0);
    add(armR, new THREE.BoxGeometry(0.52, 0.42, 0.44), metal, 0, -1.12, 0.52);
    add(armR, new THREE.BoxGeometry(0.58, 0.1, 0.48), trim, 0, -1.12, 0.52);
    for (const sx of [-0.25, 0.25]) add(armR, new THREE.ConeGeometry(0.08, 0.24, 4), metal, sx, -1.12, 0.54, 0, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    parts.weapon = armR;
  } else if (type === 'spearman') {
    add(armR, new THREE.CylinderGeometry(0.032, 0.04, 2.55, 6), dark, 0, -0.7, 0.18, 0.2, 0, 0);
    add(armR, new THREE.ConeGeometry(0.12, 0.42, 4), metal, 0, 0.76, -0.08, 0.2, 0, 0);
    add(armR, new THREE.BoxGeometry(0.18, 0.07, 0.07), trim, 0, 0.42, 0.04);
    parts.weapon = armR;
  } else if (type === 'crossbow') {
    // Crossbow held forward.
    const bow = new THREE.Group();
    bow.position.set(0, -0.38, 0.3);
    add(bow, new THREE.BoxGeometry(0.12, 0.12, 0.78), dark, 0, 0, 0.12);
    add(bow, new THREE.BoxGeometry(0.86, 0.07, 0.09), metal, 0, 0, 0.42);
    add(bow, new THREE.BoxGeometry(0.16, 0.12, 0.1), trim, 0, 0, 0.3);
    add(bow, new THREE.BoxGeometry(0.035, 0.035, 0.72), glow, 0, 0.015, 0.44);
    armR.add(bow);
    armL.rotation.x = -0.9;
    parts.bow = bow;
    parts.weapon = armR;
    // Quiver on the back.
    add(body, new THREE.CylinderGeometry(0.11, 0.09, 0.62, 6), armorDark, -0.16, 1.26, -0.25, 0.25, 0, 0.2);
    for (let i = 0; i < 3; i++) add(body, new THREE.BoxGeometry(0.035, 0.3, 0.035), trim, -0.25 + i * 0.08, 1.6, -0.34, 0.25, 0, 0.2);
  } else if (type === 'pyromancer') {
    add(armR, new THREE.CylinderGeometry(0.04, 0.055, 1.8, 6), dark, 0, -0.35, 0.14);
    add(armR, new THREE.TorusGeometry(0.16, 0.045, 5, 10), trim, 0, 0.58, 0.14, Math.PI / 2, 0, 0);
    const orb = add(armR, new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshBasicMaterial({ color: C.glow || '#ff7a3d' }), 0, 0.62, 0.14);
    parts.orb = orb;
    parts.weapon = armR;
    add(body, new THREE.BoxGeometry(0.58, 0.5, 0.08), armor, 0, 1.2, -0.2);
  }

  if (champion) {
    add(body, new THREE.BoxGeometry(0.14, 0.5, 0.08), mat('#ffd76a', { emissive: '#ffb02e', emissiveIntensity: 0.5 }), 0, 0.8, 0.22);
  }
  g.userData.parts = parts;
  return { group: g, parts };
}

export class GladiatorFighter {
  constructor(game, def, spawn, opts = {}) {
    this.game = game;
    this.def = def;
    this.modelDef = def;
    this.name = opts.champion ? `Champion ${def.name}` : def.name;
    this.wave = Math.max(1, Math.floor(Number(opts.wave) || 1));
    this.variant = opts.variant || 'standard';
    this.isGladiator = true;
    this.isChampion = Boolean(opts.champion);
    this.isClone = false;
    this.isPlayer = false;
    this.waveTag = this.wave;
    this.alive = true;
    this.state = 'enter';
    this._enterStage = 0;
    const scale = gladiatorWaveScale(this.wave);
    const champHp = this.isChampion ? 1.75 : 1;
    const champDmg = this.isChampion ? 1.25 : 1;
    this.maxHp = Math.round((def.hp || 90) * scale.hp * champHp);
    this.hp = this.maxHp;
    this.armor = clamp((def.armor || 0) + scale.armor + (this.isChampion ? 0.08 : 0), 0, 0.68);
    this.damage = (def.damage || 12) * scale.damage * champDmg;
    this.speed = (def.speed || 3.1) * scale.speed * (this.isChampion ? 0.94 : 1);
    this.attackRange = def.attackRange || 2.1;
    this.attackCooldown = def.attackCooldown || 1.3;
    this.windupTime = def.windup || 0.35;
    this.radius = 0.46 * (def.scale || 1) * (this.isChampion ? 1.08 : 1);
    this.x = spawn.x;
    this.z = spawn.z;
    this.y = 0;
    this.hitY = 1.2;
    this.facing = Math.PI;
    this.attackCd = 0.5 + Math.random() * 0.7;
    this.windup = 0;
    this._struck = false;
    this.dodgeChance = clamp(def.dodgeChance || 0, 0, 1);
    this.dodgeCd = 0.4 + Math.random() * 1.2;
    this._dodgeT = 0;
    this._dodgeDir = 1;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this._strafeT = 1 + Math.random() * 1.6;
    this._moveSpeedNow = 0;
    this._walkPhase = Math.random() * 6.28;
    this._hurtT = 0;
    this.slowUntil = 0;
    this.slowFactor = 0;
    this.stunUntil = 0;
    this.burnUntil = 0;
    this.burnDps = 0;
    this._burnFx = 0;
    this.projectiles = [];
    this.deathT = 0;
    this._deadTime = 0;
    this.rig = { deadT: 0, update: (dt) => this._updateDead(dt) };

    const built = buildGladiatorMesh(def, this.isChampion);
    this.mesh = built.group;
    this.parts = built.parts;
    this.weapon = built.parts.weapon || null;
    this.mesh.position.set(this.x, 0, this.z);
    this.mesh.rotation.y = this.facing;
    this.mesh.scale.setScalar((def.scale || 1) * (this.isChampion ? 1.1 : 1));
    this._baseScale = this.mesh.scale.x;
    this.game.scene.add(this.mesh);
  }

  distTo(x, z) { return Math.hypot(this.x - x, this.z - z); }
  visibleToTurrets() { return this.alive; }
  applyMark() {}
  applySlow(factor, duration) {
    if (!this.alive) return;
    const f = clamp(Number(factor) || 0, 0, 0.92);
    if (f >= this.slowFactor || this.game.time >= this.slowUntil) this.slowFactor = f;
    this.slowUntil = Math.max(this.slowUntil || 0, this.game.time + Math.max(0.1, Number(duration) || 1));
  }
  applyBurn(dps, duration) {
    if (!this.alive) return;
    this.burnDps = Math.max(this.burnDps || 0, Number(dps) || 0);
    this.burnUntil = Math.max(this.burnUntil || 0, this.game.time + Math.max(0.2, Number(duration) || 2));
  }

  takeDamage(amount, source = 'player', from = null) {
    if (!this.alive) return;
    const base = Math.max(0, Number(amount) || 0);
    if (!base) return;
    // Agility dodge: sometimes sidestep a player hit and avoid its damage.
    if (source === 'player' && this.dodgeCd <= 0 && this._dodgeT <= 0 && Math.random() < this.dodgeChance * 0.55) {
      this.dodgeCd = this.def.dodgeCooldown || 2.4;
      this._dodgeT = 0.24;
      this._dodgeDir = Math.random() < 0.5 ? -1 : 1;
      this.game.effects?.spawnBurst?.(this.x, 1.0, this.z, '#d8dde0', 4, 1.1);
      return;
    }
    const real = base * (1 - this.armor);
    this.hp -= real;
    this._hurtT = 0.16;
    if (this.state === 'enter') this.state = 'engage';
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(source, from);
    }
  }

  die(source = 'player', from = null) {
    if (!this.alive) return;
    this.alive = false;
    this.deathT = 0;
    this.rig.deadT = 0;
    this.windup = 0;
    this._clearProjectiles();
    this.game.effects?.spawnBurst?.(this.x, 1.0, this.z, this.def.colors?.glow || '#ff7a45', 14, 2.4);
    this.game.effects?.blood?.(this.x, 1.0, this.z, 10, null);
    this.game.audio?.play?.('hit', { volume: 0.7 });
    this.rig.update = (dt) => this._updateDead(dt);
    this.game.addCorpse?.(this);
    this.game.onMonsterKilled?.(this);
    void source; void from;
  }

  _updateDead(dt) {
    if (this.rig.deadT >= 1) return;
    this._deadTime += dt;
    const t = Math.min(1, this._deadTime / 0.85);
    this.rig.deadT = t;
    const ease = 1 - (1 - t) * (1 - t);
    this.mesh.rotation.x = -1.42 * ease;
    this.mesh.position.y = -0.18 * ease;
    if (this.parts.armL) this.parts.armL.rotation.x = -1.0 * ease;
    if (this.parts.armR) this.parts.armR.rotation.x = -0.8 * ease;
    if (this.parts.aura) this.parts.aura.visible = false;
  }

  _clearProjectiles() {
    for (const p of this.projectiles) {
      p.mesh?.removeFromParent?.();
    }
    this.projectiles = [];
  }

  _spawnProjectile(targetX, targetZ) {
    const isFire = this.def.projectile === 'fire';
    const color = isFire ? '#ff8a3d' : (this.def.colors?.glow || '#9fc8ff');
    let mesh;
    if (isFire) {
      mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.23, 1),
        new THREE.MeshBasicMaterial({ color: '#ff9a3d' })
      );
    } else {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.09, 0.7),
        new THREE.MeshBasicMaterial({ color })
      );
    }
    const ox = this.x + Math.sin(this.facing) * 0.7;
    const oz = this.z + Math.cos(this.facing) * 0.7;
    const oy = 1.28;
    mesh.position.set(ox, oy, oz);
    const dx = targetX - ox, dz = targetZ - oz;
    const d = Math.hypot(dx, dz) || 1;
    const speed = this.def.projectileSpeed || 15;
    const vx = (dx / d) * speed, vz = (dz / d) * speed;
    if (!isFire) mesh.rotation.y = Math.atan2(vx, vz);
    this.game.scene.add(mesh);
    this.game.tempObjects?.push?.(mesh);
    this.projectiles.push({
      x: ox, y: oy, z: oz, vx, vz, mesh, life: 2.4,
      damage: this.damage, splash: this.def.splash || 0, type: this.def.projectile || 'bolt'
    });
    this.game.effects?.spawnBurst?.(ox, oy, oz, color, 5, 1.2);
    this.game.audio?.play?.('hit', { volume: 0.35 });
  }

  _updateProjectiles(dt) {
    if (!this.projectiles.length) return;
    const player = this.game.player;
    const world = this.game.world;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y + Math.sin(p.life * 18) * 0.04, p.z);
      if (p.type === 'fire') p.mesh.rotation.x += dt * 6;
      let hit = false;
      if (player?.alive && Math.hypot(player.x - p.x, player.z - p.z) < 0.72 && world.isInArena(player.x, player.z)) hit = true;
      if (hit) {
        if (p.splash) {
          this.game.effects?.spawnBurst?.(p.x, 1.0, p.z, '#ff8a3d', 18, p.splash + 1.2);
          this.game.effects?.spawnBurst?.(p.x, 1.0, p.z, '#ffd27a', 10, 1.4);
          const near = Math.hypot(player.x - p.x, player.z - p.z) <= p.splash + 0.6;
          if (near) this.game.damagePlayer?.(p.damage * (1 - Math.min(0.5, Math.hypot(player.x - p.x, player.z - p.z) / (p.splash + 1.2)) * 0.5), 'gladiator');
          this.game.shake?.(0.14);
        } else {
          this.game.damagePlayer?.(p.damage, 'gladiator');
          this.game.effects?.spawnBurst?.(p.x, p.y, p.z, '#ffd27a', 6, 1.2);
        }
        this.game.audio?.play?.('hit', { volume: 0.55 });
        hit = true;
      }
      const outside = world.collides?.(p.x, p.z, 0.15, true) && !world.isInArena?.(p.x, p.z);
      if (hit || p.life <= 0 || outside) {
        p.mesh.removeFromParent();
        this.projectiles.splice(i, 1);
      }
    }
  }

  /** Try to move by (vx, vz) with separation from other gladiators. */
  _move(vx, vz, dt) {
    const world = this.game.world;
    // Soft separation so three enemies do not stand in one spot.
    let sx = 0, sz = 0;
    for (const o of this.game.monsters || []) {
      if (o === this || !o.alive || !o.isGladiator) continue;
      const dx = this.x - o.x, dz = this.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 1.45) {
        const push = (1.45 - d) / 1.45;
        sx += (dx / d) * push;
        sz += (dz / d) * push;
      }
    }
    const mx = vx + sx * 2.1, mz = vz + sz * 2.1;
    const res = world.moveWithCollision(this.x, this.z, mx * dt, mz * dt, this.radius, true);
    let moved = Math.hypot(res.x - this.x, res.z - this.z);
    if (moved < (Math.hypot(mx, mz) * dt) * 0.25 && Math.hypot(mx, mz) > 0.2) {
      // Slide around a wall or doorway.
      const sideX = -mz, sideZ = mx;
      const side = world.moveWithCollision(this.x, this.z, sideX * dt * 0.85, sideZ * dt * 0.85, this.radius, true);
      if (Math.hypot(side.x - this.x, side.z - this.z) > moved) { this.x = side.x; this.z = side.z; moved = Math.hypot(side.x - this.x, side.z - this.z); }
    } else { this.x = res.x; this.z = res.z; }
    this._moveSpeedNow = dt > 0 ? moved / dt : 0;
    return moved;
  }

  _face(dx, dz, dt, snap = false) {
    if (Math.abs(dx) + Math.abs(dz) < 0.0001) return;
    const want = Math.atan2(dx, dz);
    let diff = ((want - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.facing += diff * (snap ? 1 : Math.min(1, dt * 10));
  }

  _animate(dt) {
    const moving = this._moveSpeedNow > 0.35;
    if (moving) this._walkPhase += dt * (5.5 + Math.min(6, this._moveSpeedNow * 1.4));
    const swing = moving ? Math.sin(this._walkPhase) * 0.62 : 0;
    if (this.parts.legL) this.parts.legL.rotation.x = swing;
    if (this.parts.legR) this.parts.legR.rotation.x = -swing;
    if (this.parts.armL && this.def.mesh !== 'crossbow') this.parts.armL.rotation.x = -swing * 0.55;
    if (this.parts.armR) {
      // Wind-up raises the weapon arm; otherwise it answers the stride.
      const w = this.windup > 0 ? clamp(1 - this.windup / Math.max(0.05, this.windupTime), 0, 1) : 0;
      this.parts.armR.rotation.x = -swing * 0.45 - (this.windup > 0 ? 0.5 + w * 1.25 : 0);
    }
    if (this.parts.body) {
      this.parts.body.position.y = moving ? Math.abs(Math.sin(this._walkPhase * 2)) * 0.045 : Math.sin(this.game.time * 2 + this._walkPhase) * 0.018;
      this.parts.body.rotation.x = this.windup > 0 ? 0.12 : 0;
    }
    if (this.parts.orb) {
      const s = 1 + Math.sin(this.game.time * 6 + this._walkPhase) * 0.12;
      this.parts.orb.scale.setScalar(s);
    }
    if (this.parts.aura) this.parts.aura.rotation.z += dt * 1.6;
    // Brief hit flash by lifting the model slightly and nudging scale.
    if (this._hurtT > 0) {
      this._hurtT = Math.max(0, this._hurtT - dt);
      const k = 1 + Math.sin((this._hurtT / 0.16) * Math.PI) * 0.07;
      this.mesh.scale.setScalar(this._baseScale * k);
    } else if (Math.abs(this.mesh.scale.x - this._baseScale) > 0.001) {
      this.mesh.scale.setScalar(this._baseScale);
    }
  }

  update(dt) {
    this._updateProjectiles(dt);
    if (!this.alive) return;
    const t = this.game.time || 0;
    const world = this.game.world;
    const player = this.game.player;

    // Damage-over-time from fire perks and traps.
    if (this.burnUntil > t && this.burnDps > 0) {
      this.hp -= this.burnDps * dt;
      this._burnFx -= dt;
      if (this._burnFx <= 0) {
        this._burnFx = 0.25;
        this.game.effects?.spawnBurst?.(this.x, 1.0, this.z, '#ff8a3d', 3, 0.8);
      }
      if (this.hp <= 0) { this.hp = 0; this.die('burn', null); return; }
    } else if (this.burnUntil > 0) {
      this.burnUntil = 0; this.burnDps = 0;
    }
    if (this.stunUntil > t) {
      this._moveSpeedNow = 0;
      this.windup = 0;
      this._animate(dt);
      this.mesh.position.set(this.x, 0, this.z);
      this.mesh.rotation.y = this.facing;
      return;
    }

    // --- Enter through the enemy gate.
    if (this.state === 'enter') {
      const tx = this._enterStage === 0 ? 72.4 : 67.6;
      const tz = ARENA.centerZ;
      const dx = tx - this.x, dz = tz - this.z;
      const d = Math.hypot(dx, dz);
      const speed = this.speed * (this._enterStage === 0 ? 1.15 : 1.05);
      if (d > 0.35) {
        this._face(dx, dz, dt);
        this._move((dx / d) * speed, (dz / d) * speed, dt);
      } else if (this._enterStage === 0) {
        this._enterStage = 1;
      }
      if ((this._enterStage === 1 && this.x < 70.2) || (world.isInArena(this.x, this.z) && this.x < 69.5)) {
        this.state = 'engage';
      }
      this._animate(dt);
      this.mesh.position.set(this.x, 0, this.z);
      let yaw = ((this.facing - this.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      this.mesh.rotation.y += yaw * Math.min(1, dt * 9);
      return;
    }

    // --- Engage the player.
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this._strafeT -= dt;
    if (this._strafeT <= 0) {
      this._strafeT = 1.1 + Math.random() * 1.8;
      if (Math.random() < 0.65) this.strafeDir *= -1;
    }
    this._dodgeT = Math.max(0, this._dodgeT - dt);

    const playerInArena = Boolean(player?.alive && world.isInArena(player.x, player.z));
    let dx = 0, dz = 0, dist = Infinity;
    if (player?.alive) {
      dx = player.x - this.x;
      dz = player.z - this.z;
      dist = Math.hypot(dx, dz);
    }
    const isRanged = this.def.style === 'ranged';
    let speedMult = 1;
    if (t < this.slowUntil) speedMult *= 1 - clamp(this.slowFactor, 0, 0.92);

    // When the player is in their room, wait inside the arena near the west gate.
    if (!playerInArena) {
      const holdX = 33.5 + (this.isChampion ? 0 : 1.6) * this.strafeDir;
      const holdZ = ARENA.centerZ + (this.def.id.charCodeAt(0) % 5 - 2) * 1.6;
      const hx = holdX - this.x, hz = holdZ - this.z;
      const hd = Math.hypot(hx, hz);
      if (hd > 1.0) {
        this._face(hx, hz, dt);
        this._move((hx / hd) * this.speed * 0.8 * speedMult, (hz / hd) * this.speed * 0.8 * speedMult, dt);
      } else {
        this._face(25 - this.x, ARENA.centerZ - this.z, dt);
        this._move(0, 0, dt);
      }
      this.windup = 0;
      this._animate(dt);
      this.mesh.position.set(this.x, 0, this.z);
      this.mesh.rotation.y += (((this.facing - this.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 8);
      return;
    }

    const ux = dist > 0.001 ? dx / dist : 0;
    const uz = dist > 0.001 ? dz / dist : 1;
    const perpX = -uz * this.strafeDir, perpZ = ux * this.strafeDir;

    // Proactive dodge: sidestep when crowded, more often for duelists.
    if (this._dodgeT <= 0 && this.dodgeCd <= 0 && dist < (isRanged ? 5.5 : 3.2) && this.dodgeChance > 0) {
      this.dodgeCd = this.def.dodgeCooldown || 2.4;
      this._dodgeT = 0.24 + this.dodgeChance * 0.12;
      this._dodgeDir = Math.random() < 0.5 ? -1 : 1;
    }

    let vx = 0, vz = 0;
    if (this._dodgeT > 0) {
      vx += perpX * this._dodgeDir * 7.2 * speedMult;
      vz += perpZ * this._dodgeDir * 7.2 * speedMult;
      // Slight retreat while dodging.
      vx -= ux * 1.4 * speedMult; vz -= uz * 1.4 * speedMult;
    } else if (this.windup > 0) {
      // Plant during wind-up (small slide toward target for melee).
      if (!isRanged) { vx += ux * 0.45 * speedMult; vz += uz * 0.45 * speedMult; }
    } else if (isRanged) {
      const desired = this.attackRange * 0.7;
      if (dist < desired - 2.2) {
        vx -= ux * this.speed * speedMult;
        vz -= uz * this.speed * speedMult;
      } else if (dist > desired + 1.2) {
        vx += ux * this.speed * speedMult;
        vz += uz * this.speed * speedMult;
      }
      vx += perpX * this.speed * 0.42 * this.def.strafe * speedMult;
      vz += perpZ * this.speed * 0.42 * this.def.strafe * speedMult;
    } else {
      if (dist > this.attackRange - 0.2) {
        vx += ux * this.speed * speedMult;
        vz += uz * this.speed * speedMult;
      } else {
        // Circle at the edge of reach, then dart back in.
        vx += perpX * this.speed * 0.62 * this.def.strafe * speedMult;
        vz += perpZ * this.speed * 0.62 * this.def.strafe * speedMult;
      }
    }

    // Keep inside the arena; never chase into the player's quarter.
    const nextX = this.x + vx * dt, nextZ = this.z + vz * dt;
    if (!world.isInArena(nextX, nextZ)) {
      const cx = ARENA.centerX - this.x, cz = ARENA.centerZ - this.z;
      const cd = Math.hypot(cx, cz) || 1;
      vx = (vx + (cx / cd) * 5) * 0.7;
      vz = (vz + (cz / cd) * 5) * 0.7;
    }
    this._face(dx, dz, dt);
    this._move(vx, vz, dt);

    // --- Attack timing.
    if (this.windup > 0) {
      this.windup -= dt;
      if (this.windup <= 0 && !this._struck) {
        this._struck = true;
        if (isRanged) {
          if (player?.alive) {
            const lead = player.speed ? 0.18 : 0;
            const aimX = player.x + Math.sin(player.facing || 0) * 0 + (player.x - this.x) * lead * 0;
            this._spawnProjectile(aimX, player.z);
          }
        } else if (player?.alive && world.isInArena(player.x, player.z)) {
          const reach = this.attackRange + 0.75;
          if (dist <= reach) {
            this.game.damagePlayer?.(this.damage, 'gladiator');
            this.game.effects?.tracer?.(this.x, 1.25, this.z, player.x, 1.2, player.z, this.def.colors?.glow || '#ff8a5c');
          }
        }
        this.windup = 0;
      }
    } else if (this.attackCd <= 0 && player?.alive) {
      if (isRanged && dist <= this.attackRange) {
        this.windup = this.windupTime;
        this._struck = false;
        this.attackCd = this.attackCooldown;
      } else if (!isRanged && dist <= this.attackRange) {
        this.windup = this.windupTime;
        this._struck = false;
        this.attackCd = this.attackCooldown;
      }
    }

    this._animate(dt);
    this.mesh.position.set(this.x, 0, this.z);
    let yaw = ((this.facing - this.mesh.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.mesh.rotation.y += yaw * Math.min(1, dt * 9);
  }

  dispose() {
    this._clearProjectiles();
    this.mesh?.removeFromParent?.();
  }
}
