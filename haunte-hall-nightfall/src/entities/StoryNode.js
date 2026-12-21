/**
 * StoryNode.js — Wayne's cursed life nodes and his playable-antagonist figure.
 * Nodes can only be hurt by a survivor's own attack. Turrets, traps, explosions
 * and Wayne himself can never damage them.
 */
import * as THREE from 'three';
import { buildSurvivor } from '../core/Assets.js';
import { modsForGame } from '../core/Expansion.js';
import { SURVIVORS } from '../data/content.js';

const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
const nodeGeo = new THREE.OctahedronGeometry(0.42, 0);
const ringGeo = new THREE.TorusGeometry(0.72, 0.045, 6, 20);

export class StoryNode {
  constructor(game, opts = {}) {
    this.game = game;
    this.isNode = true;
    this.isStoryNode = true;
    this.isClone = false;
    this.isZombie = false;
    this.isBoss = false;
    this.isMini = false;
    this.isConverted = false;
    this.team = opts.team || 'wayne';
    this.ownerTeam = this.team;
    this.index = Number(opts.index) || 0;
    this.label = opts.label || 'Cursed Node';
    this.waveTag = Number(opts.waveTag) || 0;
    this.x = opts.x || 0;
    this.z = opts.z || 0;
    this.y = 0;
    this.radius = 0.55;
    this.hitY = 1.2;
    this.maxHp = Math.max(1, Math.round(Number(opts.hp) || 240));
    this.hp = this.maxHp;
    this.alive = true;
    this.state = 'node';
    this.name = this.label;
    this.def = { id: 'cursed_node', name: this.label, colors: { glow: '#b06bff' }, stats: { hp: this.maxHp, speed: 0, damage: 0 } };
    this.rig = { deadT: 0, update: () => {}, setAnim: () => {}, onHit: () => {} };
    this.mesh = new THREE.Group();
    this.mesh.position.set(this.x, 0, this.z);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#2a1740', emissive: '#a45cff', emissiveIntensity: 2.2, roughness: 0.35, metalness: 0.2
    });
    const core = new THREE.Mesh(nodeGeo, coreMat);
    core.position.y = 1.15;
    core.castShadow = true;
    this.core = core;
    this.mesh.add(core);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#7fd6ff', emissive: '#5fb6ff', emissiveIntensity: 1.8, roughness: 0.3, transparent: true, opacity: 0.85
    });
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 1.15;
      ring.rotation.x = i === 0 ? Math.PI / 2 : 0.5;
      ring.rotation.y = i === 0 ? 0 : Math.PI / 2;
      this.mesh.add(ring);
      if (!this.rings) this.rings = [];
      this.rings.push(ring);
    }
    // Ground mark so the player can spot the node in the dark.
    const base = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.9, 24),
      new THREE.MeshBasicMaterial({ color: this.team === 'wayne' ? '#c98bff' : '#ff6a3d', transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.04;
    this.mesh.add(base);
    this.base = base;
    this._pulse = Math.random() * 6;
    game.scene.add(this.mesh);
  }

  distTo(x, z) { return Math.hypot(this.x - x, this.z - z); }

  /** Turrets must never see or damage a cursed node. */
  visibleToTurrets() { return false; }
  hiddenFromSecurity() { return true; }
  cameraRange() { return 0; }
  alarmRange() { return 0; }

  applySlow() {}
  applyBurn() {}
  applyMark() {}
  impale() { return false; }
  hear() {}

  takeDamage(amount, source = 'unknown', from = null) {
    if (!this.alive) return 0;
    const dmg = Math.max(0, Number(amount) || 0);
    if (!dmg) return 0;
    // Only a direct survivor, player or Assault Team hit can hurt a node.
    const allowed = source === 'player' || source === 'coop' || source === 'survivor' || source === 'assault';
    const ownWayne = Boolean(this.game?.story?.isWayne) && this.team === 'wayne';
    if (!allowed || (ownWayne && (source === 'player' || source === 'coop'))) {
      this.game?.effects?.spawnBurst?.(this.x, 1.15, this.z, '#8fd8ff', 5, 1.2);
      return 0;
    }
    // Jess's Guardian state shields Wayne's nodes as well as Wayne himself.
    if (this.team === 'wayne' && (this.game?.story?.guardianUntil || 0) > (this.game?.time || 0)) {
      this.game?.effects?.spawnBurst?.(this.x, 1.2, this.z, '#ffd76a', 10, 2);
      return 0;
    }
    const nodeMult = 1 + clampNum(modsForGame(this.game).nodeDamage || 0, 0, 2);
    const finalDmg = dmg * (ownWayne ? 1 : nodeMult);
    this.hp = Math.max(0, this.hp - finalDmg);
    this.game?.effects?.spawnBurst?.(this.x, 1.15, this.z, '#c98bff', 6, 1.8);
    this._hitT = 0.18;
    if (this.hp <= 0) {
      this.alive = false;
      this.mesh.visible = false;
      this.mesh.removeFromParent?.();
      this.game?.effects?.spawnBurst?.(this.x, 1.2, this.z, '#ff5a3a', 26, 3.4);
      this.game?.effects?.spawnBurst?.(this.x, 0.5, this.z, '#c98bff', 18, 2.6);
      this.game?.shake?.(0.5);
      this.game?.audio?.play?.('doorBreak', { volume: 0.8 });
      this.game?.onStoryNodeDestroyed?.(this);
    }
    return dmg;
  }

  update(dt) {
    if (!this.alive) return;
    this._pulse += dt * 2.2;
    this.core.rotation.y += dt * 1.3;
    this.core.position.y = 1.15 + Math.sin(this._pulse) * 0.12;
    if (this.rings) for (let i = 0; i < this.rings.length; i++) {
      this.rings[i].rotation.z += dt * (i === 0 ? 1.1 : -1.4);
      this.rings[i].position.y = this.core.position.y;
    }
    this.base.material.opacity = 0.4 + Math.sin(this._pulse * 0.7) * 0.2;
    if (this._hitT > 0) {
      this._hitT = Math.max(0, this._hitT - dt);
      this.core.scale.setScalar(1 + this._hitT * 2.4);
    } else this.core.scale.setScalar(1);
  }
}

/** Enemy Wayne in a survivor campaign. He cannot be hurt directly: destroy his nodes. */
export class StoryWayne {
  constructor(game, opts = {}) {
    this.game = game;
    this.isStoryWayne = true;
    this.isNode = false;
    this.isClone = false;
    this.isZombie = false;
    this.isBoss = true;
    this.isMini = false;
    this.isConverted = false;
    this.team = 'wayne';
    this.isPlayer = false;
    this.untargetable = true;
    this.nodesTotal = Math.max(1, Number(opts.nodesTotal) || 1);
    this.nodesAlive = this.nodesTotal;
    this.maxHp = 100 * this.nodesTotal;
    this.hp = this.maxHp;
    this.waveTag = Number(opts.waveTag) || 0;
    this.x = opts.x || 0;
    this.z = opts.z || 0;
    this.y = 0;
    this.radius = 0.62;
    this.hitY = 1.5;
    this.alive = true;
    this.state = 'guard';
    // Wayne appears as his actual character (the real Wayne, not a monster). He is just an enemy.
    const def = SURVIVORS.find((s) => s.id === 'wayne') || { id: 'wayne', name: 'Wayne', role: 'Cursed', skin: '#d8c4b0', hair: '#2a2420', shirt: '#2f3542', pants: '#1f222b', accent: '#8fe8ff' };
    this.modelDef = def;
    this.def = { id: 'story_wayne', name: 'Wayne', colors: { glow: '#8fe8ff' } };
    this.rig = buildSurvivor(def);
    this.mesh = this.rig.group;
    this.mesh.position.set(this.x, 0, this.z);
    this.rig.setAnim('idle');
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.05, 6, 24),
      new THREE.MeshStandardMaterial({ color: '#8fe8ff', emissive: '#5fb6ff', emissiveIntensity: 2, transparent: true, opacity: 0.7 })
    );
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.25;
    this.mesh.add(aura);
    this.aura = aura;
    this.damage = Math.max(6, Number(opts.damage) || 12);
    this._pulseCd = 1.5;
    this._immuneToastAt = -99;
    this.name = 'Wayne';
    game.scene.add(this.mesh);
  }

  distTo(x, z) { return Math.hypot(this.x - x, this.z - z); }
  visibleToTurrets() { return false; }
  hiddenFromSecurity() { return true; }
  cameraRange() { return 0; }
  alarmRange() { return 0; }
  hear() {}

  /** Hitting Wayne himself does nothing. Only his cursed nodes can hurt him. */
  takeDamage(amount, source = 'unknown') {
    if (!this.alive) return 0;
    const now = this.game?.time || 0;
    this.game?.effects?.spawnBurst?.(this.x, 1.3, this.z, '#8fe8ff', 5, 1.2);
    if (now - this._immuneToastAt > 1.4) {
      this._immuneToastAt = now;
      this.game?.ui?.toast?.('Wayne is immune. Destroy his cursed nodes to hurt him.', 'bad');
      this.game?.caption?.('Wayne is immune to direct attacks');
    }
    return 0;
  }

  update(dt) {
    if (!this.alive) return;
    this.aura.rotation.z += dt * 1.4;
    this.rig.update?.(dt);
    // Enemy Wayne pulses cursed damage at the player near his claimed room.
    const game = this.game;
    const p = game?.player;
    this._pulseCd -= dt;
    if (this._pulseCd <= 0 && game?.phase === 'night' && p?.alive) {
      const d = Math.hypot(p.x - this.x, p.z - this.z);
      if (d < 8 && (d < 2.5 || game.world?.lineOfSight?.(this.x, this.z, p.x, p.z))) {
        this._pulseCd = 2.6;
        game.effects?.spawnBurst?.(p.x, 1.1, p.z, '#8fe8ff', 12, 2.2);
        game.effects?.tracer?.(this.x, 1.3, this.z, p.x, 1.2, p.z, '#8fe8ff');
        game.damagePlayer?.(this.damage, 'wayne');
        game.caption?.('Wayne curses you');
      }
    }
  }
}
