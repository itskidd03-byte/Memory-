/**
 * ZombieRig.js — 3D models for the 10 zombie variants, the four zombie bosses
 * and converted NPC zombies. Each zombie kind loads its own skinned GLB model
 * (creatures/zombie_<kind>.glb, built by scripts/build-enemy-models.mjs) with
 * baked idle/walk/run/attack/roar/die clips. The code-built rig below stays as
 * an instant fallback while the model loads or if it is missing.
 */
import * as THREE from 'three';
import { mat, mesh, BOX, CYL, CONE, SPH, TORUS, buildSurvivor } from '../core/Assets.js';
import { ModelLibrary } from '../core/ModelLibrary.js';
import { clamp, damp, lerp } from '../core/utils.js';

const SHAPE = {
  rotter:     { torsoW: 0.34, torsoH: 0.6, headR: 0.21, hunch: 0.44, armLen: 1.0, legLen: 1.0, shoulderW: 0.25, limp: 0.55, twitch: 0.5 },
  orderly:    { torsoW: 0.33, torsoH: 0.62, headR: 0.2, hunch: 0.36, armLen: 1.0, legLen: 1.0, shoulderW: 0.24, limp: 0.35, twitch: 0.3 },
  guard:      { torsoW: 0.4, torsoH: 0.64, headR: 0.2, hunch: 0.22, armLen: 1.0, legLen: 1.0, shoulderW: 0.3, limp: 0.15, twitch: 0.15 },
  crawler:    { torsoW: 0.3, torsoH: 0.56, headR: 0.2, hunch: 1.32, armLen: 1.25, legLen: 0.72, shoulderW: 0.22, limp: 0.1, twitch: 0.8 },
  heavy:      { torsoW: 0.56, torsoH: 0.68, headR: 0.18, hunch: 0.32, armLen: 1.15, legLen: 0.95, shoulderW: 0.42, limp: 0.2, twitch: 0.1 },
  feral:      { torsoW: 0.28, torsoH: 0.6, headR: 0.19, hunch: 0.62, armLen: 1.25, legLen: 1.04, shoulderW: 0.22, limp: 0.05, twitch: 0.7 },
  burned:     { torsoW: 0.33, torsoH: 0.6, headR: 0.2, hunch: 0.4, armLen: 1.0, legLen: 1.0, shoulderW: 0.24, limp: 0.4, twitch: 0.35 },
  toxic:      { torsoW: 0.42, torsoH: 0.62, headR: 0.21, hunch: 0.34, armLen: 1.0, legLen: 0.98, shoulderW: 0.3, limp: 0.3, twitch: 0.5 },
  ancient:    { torsoW: 0.31, torsoH: 0.64, headR: 0.19, hunch: 0.3, armLen: 1.05, legLen: 1.02, shoulderW: 0.24, limp: 0.3, twitch: 0.25 },
  cursed:     { torsoW: 0.32, torsoH: 0.66, headR: 0.2, hunch: 0.2, armLen: 1.08, legLen: 1.06, shoulderW: 0.26, limp: 0.1, twitch: 0.3 },
  brute:      { torsoW: 0.66, torsoH: 0.74, headR: 0.17, hunch: 0.28, armLen: 1.2, legLen: 0.92, shoulderW: 0.52, limp: 0.15, twitch: 0.05 },
  stalker:    { torsoW: 0.27, torsoH: 0.66, headR: 0.18, hunch: 0.46, armLen: 1.35, legLen: 1.12, shoulderW: 0.22, limp: 0.02, twitch: 0.4 },
  abomination:{ torsoW: 0.78, torsoH: 0.78, headR: 0.2, hunch: 0.3, armLen: 1.15, legLen: 0.88, shoulderW: 0.6, limp: 0.18, twitch: 0.08 },
  commander:  { torsoW: 0.4, torsoH: 0.68, headR: 0.2, hunch: 0.14, armLen: 1.05, legLen: 1.04, shoulderW: 0.32, limp: 0.02, twitch: 0.06 },
  converted:  { torsoW: 0.33, torsoH: 0.62, headR: 0.2, hunch: 0.36, armLen: 1.0, legLen: 1.0, shoulderW: 0.24, limp: 0.25, twitch: 0.45 }
};

export class ZombieRig {
  constructor(def) {
    this.def = def;
    this.kind = def.zombieKind || def.bossKind || 'rotter';
    this.shape = SHAPE[this.kind] || SHAPE.rotter;
    this.group = new THREE.Group();
    this.parts = {};
    this.phase = Math.random() * 6;
    this.anim = 'idle';
    this.speed = 0;
    this.attackT = 0;
    this.deadT = 0;
    this.hitT = 0;
    this._t = Math.random() * 10;
    this._build();
    this.group.scale.setScalar(def.stats?.scale || 1);
    this.group.userData.kind = 'zombie';
    this.glb = null;
    this.mixer = null;
    this.actions = {};
    this._glbAction = null;
    this._glbState = null;
    this._glbAttackT = 0;
    this._disposed = false;
    this._attachModel();
  }

  /** Load this kind's skinned GLB and swap it in over the fallback rig. */
  _attachModel() {
    if (typeof document === 'undefined') return;
    const key = `zombie:${this.kind}`;
    if (!ModelLibrary.entry(key)) return;
    ModelLibrary.load(key).then((model) => {
      if (!model || this._disposed) return;
      const clips = ModelLibrary.entry(key)?.clips || [];
      this.glb = new THREE.Group();
      this.glb.name = 'zombieModel';
      this.glb.add(model);
      this.mixer = clips.length ? new THREE.AnimationMixer(model) : null;
      if (this.mixer) {
        for (const clip of clips) {
          const act = this.mixer.clipAction(clip);
          this.actions[clip.name] = act;
          const canon = String(clip.name || '').toLowerCase();
          if (canon && !this.actions[canon]) this.actions[canon] = act;
        }
      }
      this.group.add(this.glb);
      if (this.parts.root) this.parts.root.visible = false;
      this._glbState = null;
      this._glbAction = null;
    }).catch(() => {});
  }

  _glbPlay(name, timeScale, once) {
    const a = this.actions[name];
    if (!a) return false;
    a.timeScale = timeScale;
    if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    else { a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; }
    a.reset().play();
    if (this._glbAction && this._glbAction !== a) a.crossFadeFrom(this._glbAction, once ? 0.08 : 0.16, false);
    this._glbAction = a;
    return true;
  }

  _updateGLB(dt) {
    this.hitT = Math.max(0, this.hitT - dt * 3.4);
    const t = this.anim;
    const moving = this.speed > 0.1 && (t === 'walk' || t === 'run');
    let want = 'idle';
    let ts = 1;
    let once = false;
    if (t === 'dead') { want = 'die'; ts = 1.1; once = true; }
    else if (t === 'attack') { want = 'attack'; ts = 1.3; once = true; }
    else if (t === 'roar') { want = 'roar'; ts = 1; once = true; }
    else if (t === 'run') { want = 'run'; ts = Math.max(0.85, Math.min(1.45, 0.8 + this.speed * 0.12)); }
    else if (t === 'walk') { want = 'walk'; ts = Math.max(0.7, Math.min(1.35, 0.75 + this.speed * 0.14)); }
    if (!this.actions[want]) want = 'idle';
    const state = `${want}|${once}`;
    if (this._glbState !== state) {
      this._glbState = state;
      this._glbPlay(want, ts, once);
      if (want === 'attack') this._glbAttackT = 0;
    } else if (!once && this.actions[want]) {
      this.actions[want].timeScale = ts;
    }
    if (this.mixer) this.mixer.update(dt);
    // Attacks return to locomotion once the strike clip has played, like the fallback rig.
    if (want === 'attack') {
      this._glbAttackT += dt;
      const dur = this.actions.attack?.getClip?.()?.duration || 0.8;
      if (this._glbAttackT > dur / 1.3) this.anim = moving ? 'walk' : 'idle';
    }
    this.glb.rotation.x = this.hitT > 0 ? -0.2 * this.hitT : 0;
  }

  _build() {
    const c = this.def.colors || {};
    const k = this.kind;
    const S = this.shape;
    const skin = mat(c.body || '#6e7d58', { emissive: c.dark || '#1e2218', emissiveIntensity: 0.35 });
    const cloth = mat(c.shirt || c.dark || '#33343a', { emissive: c.dark || '#15151a', emissiveIntensity: 0.3 });
    const dark = mat(c.dark || '#1e2118');
    const pants = mat(c.pants || '#2a2a2c');
    const blood = mat(c.blood || '#6b1414', { emissive: '#2a0606', emissiveIntensity: 0.5 });
    const bone = mat('#cfc3a8', { emissive: '#2a2418', emissiveIntensity: 0.35 });
    const eyeMat = mat(c.eyes || '#d6ff8f', { emissive: c.eyes || '#d6ff8f', emissiveIntensity: 3.2 });
    const glowMat = mat(c.glow || '#8fbf4a', { emissive: c.glow || '#8fbf4a', emissiveIntensity: 2.2 });
    this.mats = { skin, cloth, dark, pants, blood, bone, eyeMat, glowMat };

    const root = new THREE.Group();
    this.group.add(root);
    this.parts.root = root;

    // ---- body ----
    const hipY = 0.78 * S.legLen;
    const spine = new THREE.Group();
    spine.position.set(0, hipY + 0.04, 0);
    root.add(spine);
    this.parts.spine = spine;

    const torsoR = S.torsoW * 0.5;
    const torso = mesh(CYL(torsoR * 0.82, torsoR, S.torsoH, 6), (k === 'burned' ? dark : skin), 0, S.torsoH * 0.5, 0);
    torso.scale.z = 0.72;
    spine.add(torso);
    // shirt / chest clothing
    if (k !== 'burned' && k !== 'crawler') {
      const shirt = mesh(CYL(torsoR * 0.9, torsoR * 1.06, S.torsoH * 0.58, 6), cloth, 0, S.torsoH * 0.6, 0);
      shirt.scale.z = 0.76;
      spine.add(shirt);
      // torn hem
      const hem = mesh(BOX(torsoR * 1.1, 0.14, 0.06), cloth, torsoR * 0.3, S.torsoH * 0.24, torsoR * 0.62);
      hem.rotation.z = 0.2;
      spine.add(hem);
    }
    // hips / trousers
    const pelvis = mesh(BOX(torsoR * 1.5, 0.2, torsoR * 0.95), pants, 0, 0.02, 0);
    spine.add(pelvis);
    if (k !== 'crawler' && k !== 'heavy' && k !== 'abomination') {
      const belt = mesh(BOX(torsoR * 1.55, 0.06, torsoR * 1.0), dark, 0, 0.12, 0);
      spine.add(belt);
    }

    // ---- head ----
    const head = new THREE.Group();
    head.position.set(0, S.torsoH + 0.13, 0.04);
    spine.add(head);
    this.parts.head = head;
    const skull = mesh(SPH(S.headR, 6, 5), (k === 'burned' ? dark : skin), 0, 0.02, 0.02);
    skull.scale.set(0.88, 1.08, 0.94);
    head.add(skull);
    const jaw = mesh(BOX(S.headR * 0.9, 0.08, S.headR * 0.7), dark, 0, -S.headR * 0.52, S.headR * 0.45);
    head.add(jaw);
    this.parts.jaw = jaw;
    const eyeY = 0.03;
    const eyeZ = S.headR * 0.86;
    const eyeL = mesh(SPH(0.036, 4, 3), eyeMat, -S.headR * 0.38, eyeY, eyeZ);
    const eyeR = mesh(SPH(0.036, 4, 3), eyeMat, S.headR * 0.38, eyeY, eyeZ);
    head.add(eyeL, eyeR);

    // ---- arms ----
    const makeArm = (side, len = 1, thick = 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (S.shoulderW + torsoR * 0.1), S.torsoH * 0.82, 0);
      spine.add(shoulder);
      const upLen = 0.42 * S.armLen * len;
      const upper = mesh(CYL(0.07 * thick, 0.085 * thick, upLen, 5), (k === 'burned' ? dark : skin), 0, -upLen * 0.5, 0);
      shoulder.add(upper);
      if (k === 'orderly' || k === 'guard' || k === 'commander') {
        const sleeve = mesh(CYL(0.088 * thick, 0.092 * thick, upLen * 0.55, 5), cloth, 0, -upLen * 0.25, 0);
        shoulder.add(sleeve);
      }
      const elbow = new THREE.Group();
      elbow.position.y = -upLen;
      shoulder.add(elbow);
      const foreLen = 0.44 * S.armLen * len;
      const fore = mesh(CYL(0.052 * thick, 0.07 * thick, foreLen, 5), (k === 'burned' ? dark : skin), 0, -foreLen * 0.5, 0);
      elbow.add(fore);
      const hand = new THREE.Group();
      hand.position.y = -foreLen;
      elbow.add(hand);
      const palm = mesh(BOX(0.11 * thick, 0.13 * thick, 0.08 * thick), (k === 'burned' ? dark : blood), 0, -0.03, 0.01);
      hand.add(palm);
      for (let i = 0; i < 3; i++) {
        const claw = mesh(CONE(0.022 * thick, 0.16 * thick, 4), bone, (i - 1) * 0.042 * thick, -0.14 * thick, 0.03);
        claw.rotation.x = Math.PI;
        hand.add(claw);
      }
      return { shoulder, elbow, hand };
    };
    this.parts.armL = makeArm(-1, (k === 'heavy' || k === 'brute' || k === 'abomination') ? 1.08 : 1, (k === 'heavy' || k === 'brute' || k === 'abomination') ? 1.5 : 1);
    this.parts.armR = makeArm(1, (k === 'heavy' || k === 'brute' || k === 'abomination') ? 1.08 : 1, (k === 'heavy' || k === 'brute' || k === 'abomination') ? 1.5 : 1);

    // ---- legs ----
    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * torsoR * 0.55, hipY, 0);
      root.add(hip);
      const thighLen = 0.42 * S.legLen;
      const shinLen = 0.4 * S.legLen;
      const thigh = mesh(CYL(0.085, 0.11, thighLen, 5), pants, 0, -thighLen * 0.5, 0);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -thighLen;
      hip.add(knee);
      const shin = mesh(CYL(0.055, 0.08, shinLen, 5), (k === 'burned' || k === 'crawler' || k === 'orderly' ? dark : pants), 0, -shinLen * 0.5, 0.02);
      knee.add(shin);
      const foot = mesh(BOX(0.13, 0.07, 0.25), dark, 0, -shinLen - 0.02, 0.07);
      knee.add(foot);
      return { hip, knee };
    };
    this.parts.legL = makeLeg(-1);
    this.parts.legR = makeLeg(1);

    // ---- per-variant silhouette, clothing and damage ----
    if (k === 'rotter') {
      // torn office suit, loose tie and one hanging sleeve.
      const lapelL = mesh(BOX(0.1, 0.34, 0.04), dark, -0.1, 0.42, torsoR * 0.72);
      lapelL.rotation.z = -0.22;
      const lapelR = mesh(BOX(0.1, 0.28, 0.04), dark, 0.1, 0.42, torsoR * 0.72);
      lapelR.rotation.z = 0.22;
      const tie = mesh(BOX(0.055, 0.34, 0.03), mat('#7a2a2a'), 0, 0.36, torsoR * 0.78);
      spine.add(lapelL, lapelR, tie);
      const wound = mesh(BOX(0.16, 0.2, 0.05), blood, -torsoR * 0.5, 0.34, torsoR * 0.5);
      wound.rotation.z = 0.3;
      spine.add(wound);
      const sleeve = mesh(CYL(0.07, 0.06, 0.2, 5), cloth, 0, -0.5, -0.02);
      this.parts.armL.elbow.add(sleeve);
    } else if (k === 'orderly') {
      // scrubs, surgical mask hanging loose, blood apron and gloves.
      const mask = mesh(BOX(S.headR * 0.95, 0.13, 0.06), mat('#e6e9de'), 0, -S.headR * 0.4, S.headR * 0.86);
      head.add(mask);
      const apron = mesh(BOX(torsoR * 1.35, S.torsoH * 0.78, 0.05), mat('#9aa89e'), 0, 0.26, torsoR * 0.76);
      spine.add(apron);
      const gore = mesh(BOX(torsoR * 0.9, 0.26, 0.04), blood, 0.04, 0.2, torsoR * 0.82);
      gore.rotation.z = -0.15;
      spine.add(gore);
      for (const arm of [this.parts.armL, this.parts.armR]) {
        const glove = mesh(CYL(0.075, 0.07, 0.14, 5), blood, 0, -0.33, 0);
        arm.elbow.add(glove);
      }
    } else if (k === 'guard') {
      // cracked riot armour, helmet and visor.
      const armorMat = mat(c.armor || '#3f4952', { emissive: '#11151a', emissiveIntensity: 0.4 });
      const vest = mesh(BOX(torsoR * 1.6, S.torsoH * 0.62, 0.16), armorMat, 0, 0.44, torsoR * 0.42);
      const back = mesh(BOX(torsoR * 1.5, S.torsoH * 0.56, 0.12), armorMat, 0, 0.44, -torsoR * 0.5);
      spine.add(vest, back);
      for (const side of [-1, 1]) {
        const pauldron = mesh(BOX(0.24, 0.15, 0.26), armorMat, side * (S.shoulderW + 0.06), S.torsoH * 0.82 + 0.05, 0);
        pauldron.rotation.z = side * 0.18;
        spine.add(pauldron);
      }
      const helmet = mesh(SPH(S.headR * 1.02, 6, 4), armorMat, 0, 0.1, 0);
      helmet.scale.set(0.98, 0.8, 1.0);
      const visor = mesh(BOX(S.headR * 1.3, 0.09, 0.06), mat('#141a1f', { emissive: c.glow || '#e8a93a', emissiveIntensity: 0.4 }), 0, 0.06, S.headR * 0.9);
      head.add(helmet, visor);
      const crack = mesh(BOX(0.04, 0.2, 0.02), dark, torsoR * 0.45, 0.5, torsoR * 0.68);
      crack.rotation.z = 0.6;
      spine.add(crack);
    } else if (k === 'crawler') {
      // dragging legs, long clawing arms, broken neck and exposed ribs.
      for (const side of [-1, 1]) {
        const rib = mesh(BOX(0.17, 0.03, 0.04), bone, side * 0.1, 0.36 + (side > 0 ? 0.07 : 0), torsoR * 0.7);
        rib.rotation.z = side * 0.35;
        spine.add(rib);
      }
      const gash = mesh(BOX(0.22, 0.05, 0.05), blood, 0, 0.2, torsoR * 0.72);
      spine.add(gash);
      head.rotation.z = 0.35;
      this.parts.armL.shoulder.scale.set(1.15, 1.22, 1.15);
      this.parts.armR.shoulder.scale.set(1.15, 1.22, 1.15);
    } else if (k === 'heavy') {
      // swollen torso, tumours, giant fists and a metal collar.
      for (const arm of [this.parts.armL, this.parts.armR]) {
        const fist = mesh(SPH(0.17, 5, 4), skin, 0, -0.1, 0.02);
        arm.hand.add(fist);
      }
      const collar = mesh(TORUS(0.22, 0.06, 8), dark, 0, S.torsoH * 0.92, 0);
      collar.rotation.x = Math.PI / 2;
      spine.add(collar);
      for (let i = 0; i < 4; i++) {
        const t = mesh(SPH(0.1 + (i % 2) * 0.04, 5, 4), blood, (i - 1.5) * 0.13, 0.48 - (i % 2) * 0.16, -torsoR * 0.72);
        spine.add(t);
      }
      const belly = mesh(SPH(torsoR * 0.86, 6, 4), skin, 0, 0.22, torsoR * 0.34);
      belly.scale.set(1.05, 0.85, 0.8);
      spine.add(belly);
    } else if (k === 'feral') {
      // lean frame, long claws, spine spikes and bared teeth.
      for (let i = 0; i < 4; i++) {
        const spike = mesh(CONE(0.045, 0.2 + i * 0.02, 4), bone, 0, 0.2 + i * 0.13, -torsoR * 0.78);
        spike.rotation.x = -0.75;
        spine.add(spike);
      }
      for (const tx of [-0.08, -0.03, 0.03, 0.08]) {
        const tooth = mesh(CONE(0.018, 0.08, 4), bone, tx, -0.03, S.headR * 0.92);
        tooth.rotation.x = Math.PI;
        head.add(tooth);
      }
      for (const arm of [this.parts.armL, this.parts.armR]) {
        const claw = mesh(CONE(0.04, 0.34, 4), bone, 0, -0.2, 0.04);
        claw.rotation.x = Math.PI;
        arm.hand.add(claw);
      }
      const rag = mesh(BOX(torsoR * 0.8, 0.2, 0.04), blood, 0, 0.34, torsoR * 0.72);
      rag.rotation.z = 0.25;
      spine.add(rag);
    } else if (k === 'burned') {
      // charred flesh, glowing ember cracks and scorched shirt scraps.
      const ember = mat(c.ember || '#ff6a2a', { emissive: c.ember || '#ff6a2a', emissiveIntensity: 2.4 });
      for (let i = 0; i < 4; i++) {
        const crack = mesh(BOX(0.035, 0.16 + (i % 2) * 0.06, 0.02), ember, (i - 1.5) * 0.09, 0.34 + (i % 2) * 0.08, torsoR * 0.7);
        crack.rotation.z = (i % 2 ? 0.5 : -0.4);
        spine.add(crack);
      }
      const crackHead = mesh(BOX(0.03, 0.12, 0.02), ember, 0.07, 0.05, S.headR * 0.86);
      crackHead.rotation.z = 0.4;
      head.add(crackHead);
      const scrap = mesh(BOX(torsoR * 0.9, 0.18, 0.05), cloth, -torsoR * 0.25, 0.42, torsoR * 0.66);
      scrap.rotation.z = -0.2;
      spine.add(scrap);
      for (const arm of [this.parts.armL, this.parts.armR]) {
        const burn = mesh(BOX(0.05, 0.18, 0.02), ember, 0, -0.22, 0.06);
        arm.elbow.add(burn);
      }
    } else if (k === 'toxic') {
      // bloated belly, glowing pustules and torn hazmat hood.
      const pustule = mat(c.pustule || '#b7ff42', { emissive: c.glow || '#7dff3a', emissiveIntensity: 2.2 });
      const belly = mesh(SPH(torsoR * 0.95, 6, 4), skin, 0, 0.24, torsoR * 0.36);
      belly.scale.set(1.08, 0.95, 0.82);
      spine.add(belly);
      const spots = [[-0.2, 0.48, 0.72], [0.18, 0.42, 0.74], [0.05, 0.24, 0.95], [-0.16, 0.16, 0.8], [0.24, 0.54, 0.5], [0, 0.62, 0.5]];
      for (const [x, y, z] of spots) {
        const p = mesh(SPH(0.06, 4, 3), pustule, x * torsoR * 2, y, z * torsoR);
        spine.add(p);
      }
      const hood = mesh(CONE(0.24, 0.3, 6), cloth, 0, 0.16, -0.02);
      hood.rotation.x = -0.2;
      head.add(hood);
      const mask = mesh(BOX(S.headR * 1.0, 0.14, 0.09), dark, 0, -S.headR * 0.36, S.headR * 0.86);
      head.add(mask);
    } else if (k === 'ancient') {
      // wrapped bandages, exposed ribs and a tattered kilt.
      const wrap = mat(c.shirt || '#c2b593', { emissive: c.dark || '#2b251c', emissiveIntensity: 0.3 });
      for (let i = 0; i < 4; i++) {
        const band = mesh(BOX(torsoR * 1.9, 0.09, torsoR * 1.35), wrap, (i % 2 ? 0.02 : -0.02), 0.14 + i * 0.14, 0);
        band.rotation.z = (i % 2 ? 0.08 : -0.08);
        spine.add(band);
      }
      for (const side of [-1, 1]) {
        const rib = mesh(BOX(0.18, 0.028, 0.05), bone, side * 0.08, 0.44, torsoR * 0.74);
        rib.rotation.z = side * 0.4;
        spine.add(rib);
      }
      const kilt = mesh(BOX(torsoR * 1.7, 0.34, torsoR * 1.1), cloth, 0, -0.16, 0);
      spine.add(kilt);
      for (let i = 0; i < 3; i++) {
        const band = mesh(BOX(S.headR * 1.5, 0.06, S.headR * 1.5), wrap, 0, 0.02 + i * 0.08, 0.02);
        band.rotation.z = i % 2 ? 0.3 : -0.25;
        head.add(band);
      }
      const forearmWrap = mesh(CYL(0.07, 0.065, 0.26, 5), wrap, 0, -0.18, 0);
      this.parts.armL.elbow.add(forearmWrap);
    } else if (k === 'cursed') {
      // gothic funeral cloak, high collar, crown and a glowing violet chest core.
      const cloak = mesh(CYL(0.2, 0.56, 0.95, 7), cloth, 0, -0.05, -0.08);
      cloak.scale.z = 0.72;
      spine.add(cloak);
      const collar = mesh(CYL(0.26, 0.2, 0.22, 7), dark, 0, S.torsoH + 0.02, -0.02);
      collar.rotation.x = -0.18;
      spine.add(collar);
      const core = mesh(SPH(0.085, 5, 4), glowMat, 0, 0.44, torsoR * 0.78);
      spine.add(core);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const horn = mesh(CONE(0.028, 0.22, 4), bone, Math.cos(a) * S.headR * 0.78, 0.2 + Math.sin(a) * 0.04, Math.sin(a) * S.headR * 0.7);
        horn.rotation.z = Math.cos(a) * 0.3;
        horn.rotation.x = -Math.sin(a) * 0.3;
        head.add(horn);
      }
      for (const arm of [this.parts.armL, this.parts.armR]) {
        const claw = mesh(CONE(0.03, 0.26, 4), bone, 0, -0.18, 0.03);
        claw.rotation.x = Math.PI;
        arm.hand.add(claw);
      }
    } else if (k === 'brute') {
      // massive mutated boss: armour plates, huge fists, bone spikes and chains.
      const plate = mat(c.shirt || '#34382c', { emissive: '#11130e', emissiveIntensity: 0.35 });
      const chest = mesh(BOX(S.torsoW * 0.95, S.torsoH * 0.5, 0.22), plate, 0, 0.46, S.torsoW * 0.3);
      spine.add(chest);
      for (const side of [-1, 1]) {
        const pauldron = mesh(SPH(0.24, 5, 4), dark, side * (S.shoulderW + 0.05), S.torsoH * 0.86, 0);
        pauldron.scale.set(1.15, 0.8, 1.1);
        spine.add(pauldron);
        const spike = mesh(CONE(0.07, 0.34, 4), bone, side * (S.shoulderW + 0.08), S.torsoH * 0.86 + 0.22, 0);
        spike.rotation.z = -side * 0.35;
        spine.add(spike);
        const fist = mesh(SPH(0.22, 5, 4), skin, 0, -0.12, 0.02);
        this.parts[side < 0 ? 'armL' : 'armR'].hand.add(fist);
      }
      for (let i = 0; i < 4; i++) {
        const spike = mesh(CONE(0.055, 0.3 + (i % 2) * 0.1, 4), bone, (i - 1.5) * 0.16, 0.62, -S.torsoW * 0.42);
        spine.add(spike);
      }
      const scar = mesh(BOX(0.05, 0.36, 0.03), blood, 0.14, 0.4, S.torsoW * 0.44);
      scar.rotation.z = 0.5;
      spine.add(scar);
      const helm = mesh(BOX(S.headR * 1.7, 0.12, S.headR * 1.5), plate, 0, S.headR * 0.62, 0);
      head.add(helm);
      const hornL = mesh(CONE(0.05, 0.26, 4), bone, -S.headR * 0.7, S.headR * 0.7, 0.02);
      hornL.rotation.z = 0.7;
      const hornR = hornL.clone(); hornR.position.x = S.headR * 0.7; hornR.rotation.z = -0.7;
      head.add(hornL, hornR);
    } else if (k === 'stalker') {
      // lean fast boss with hood crest, twin arm blades and glowing veins.
      const hood = mesh(CONE(0.24, 0.42, 6), cloth, 0, 0.16, -0.08);
      hood.rotation.x = -0.55;
      head.add(hood);
      for (let i = 0; i < 5; i++) {
        const spike = mesh(CONE(0.035, 0.26, 4), bone, 0, 0.16 + i * 0.12, -S.torsoW * 0.5 - i * 0.02);
        spike.rotation.x = -0.9;
        spine.add(spike);
      }
      for (const arm of [this.parts.armL, this.parts.armR]) {
        const blade = mesh(BOX(0.045, 0.5, 0.12), mat('#9fb0a4', { emissive: c.glow || '#5cff6a', emissiveIntensity: 0.9 }), 0, -0.32, 0.12);
        blade.rotation.x = 0.25;
        arm.hand.add(blade);
      }
      const vein = mesh(BOX(0.03, 0.34, 0.02), glowMat, -0.12, 0.4, S.torsoW * 0.52);
      vein.rotation.z = 0.3;
      spine.add(vein);
      const mask = mesh(BOX(S.headR * 0.95, 0.1, 0.08), dark, 0, -S.headR * 0.42, S.headR * 0.86);
      head.add(mask);
    } else if (k === 'abomination') {
      // grotesque giant: extra arms, bulging belly, tumours, extra heads and pustules.
      const pustule = mat(c.pustule || '#c8ff4a', { emissive: '#9cff2e', emissiveIntensity: 2.1 });
      const belly = mesh(SPH(S.torsoW * 0.68, 6, 5), skin, 0, 0.26, S.torsoW * 0.24);
      belly.scale.set(1.1, 1.05, 0.95);
      spine.add(belly);
      const extraArms = [];
      for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * (S.shoulderW + 0.04), S.torsoH * 0.52, -0.06);
        shoulder.rotation.z = side * 0.5;
        spine.add(shoulder);
        const up = mesh(CYL(0.07, 0.085, 0.36, 5), skin, 0, -0.18, 0);
        shoulder.add(up);
        const elbow = new THREE.Group();
        elbow.position.y = -0.36;
        shoulder.add(elbow);
        const fore = mesh(CYL(0.055, 0.075, 0.4, 5), skin, 0, -0.2, 0);
        elbow.add(fore);
        const hand = mesh(BOX(0.12, 0.14, 0.1), blood, 0, -0.42, 0);
        elbow.add(hand);
        extraArms.push({ shoulder, elbow });
      }
      this.parts.extraArms = extraArms;
      for (let i = 0; i < 6; i++) {
        const t = mesh(SPH(0.09 + (i % 2) * 0.05, 4, 3), i % 2 ? blood : skin, (i - 2.5) * 0.16, 0.5 - (i % 3) * 0.14, -S.torsoW * 0.46);
        spine.add(t);
      }
      for (const [x, y, z] of [[-0.24, 0.56, 0.7], [0.22, 0.46, 0.78], [0.02, 0.3, 0.92], [-0.3, 0.3, 0.55], [0.3, 0.66, 0.5], [0.06, 0.7, 0.44]]) {
        spine.add(mesh(SPH(0.075, 4, 3), pustule, x * S.torsoW * 1.4, y, z * S.torsoW));
      }
      const head2 = new THREE.Group();
      head2.position.set(S.torsoW * 0.42, S.torsoH * 0.86, 0.06);
      spine.add(head2);
      const skull2 = mesh(SPH(S.headR * 0.72, 5, 4), skin, 0, 0, 0);
      head2.add(skull2);
      head2.add(mesh(SPH(0.03, 4, 3), eyeMat, S.headR * 0.2, 0.02, S.headR * 0.6));
      head2.add(mesh(SPH(0.03, 4, 3), eyeMat, -S.headR * 0.2, 0.02, S.headR * 0.6));
      for (let i = 0; i < 4; i++) {
        const tooth = mesh(CONE(0.022, 0.1, 4), bone, (i - 1.5) * 0.055, -S.headR * 0.5, S.headR * 0.8);
        tooth.rotation.x = Math.PI;
        head.add(tooth);
      }
    } else if (k === 'commander') {
      // armoured officer: breastplate, pauldrons, crested helm, tattered cape and command baton.
      const armor = mat(c.armor || '#4c5660', { emissive: '#11151a', emissiveIntensity: 0.4 });
      const breast = mesh(BOX(S.torsoW * 1.12, S.torsoH * 0.68, 0.16), armor, 0, 0.44, S.torsoW * 0.34);
      spine.add(breast);
      const emblem = mesh(BOX(0.14, 0.14, 0.03), glowMat, 0, 0.52, S.torsoW * 0.34 + 0.09);
      emblem.rotation.z = Math.PI / 4;
      spine.add(emblem);
      for (const side of [-1, 1]) {
        const pauldron = mesh(BOX(0.28, 0.17, 0.3), armor, side * (S.shoulderW + 0.04), S.torsoH * 0.84, 0);
        pauldron.rotation.z = side * 0.2;
        spine.add(pauldron);
        const spike = mesh(CONE(0.04, 0.22, 4), bone, side * (S.shoulderW + 0.1), S.torsoH * 0.84 + 0.14, 0);
        spike.rotation.z = -side * 0.3;
        spine.add(spike);
      }
      const helm = mesh(SPH(S.headR * 1.05, 6, 4), armor, 0, 0.1, 0);
      helm.scale.set(0.96, 0.86, 1.0);
      const crest = mesh(CONE(0.06, 0.3, 4), mat(c.glow || '#ffb02e', { emissive: c.glow || '#ffb02e', emissiveIntensity: 1.8 }), 0, S.headR * 1.25, -0.02);
      const visor = mesh(BOX(S.headR * 1.3, 0.07, 0.06), dark, 0, 0.06, S.headR * 0.88);
      head.add(helm, crest, visor);
      const cape = mesh(BOX(S.torsoW * 1.6, S.torsoH * 1.15, 0.05), cloth, 0, 0.1, -S.torsoW * 0.6);
      cape.rotation.x = 0.14;
      spine.add(cape);
      const baton = new THREE.Group();
      baton.position.set(0, -0.1, 0.06);
      const rod = mesh(CYL(0.03, 0.035, 0.72, 5), dark, 0, -0.3, 0);
      const tip = mesh(SPH(0.07, 4, 3), glowMat, 0, -0.68, 0);
      baton.add(rod, tip);
      this.parts.armR.hand.add(baton);
    }

    if (this.def.boss) {
      const ring = mesh(TORUS(0.72, 0.045, 16), glowMat, 0, 0.05, 0);
      ring.rotation.x = Math.PI / 2;
      ring.scale.setScalar(1.0 / (this.def.stats?.scale || 1));
      root.add(ring);
      this.parts.ring = ring;
    }
  }

  onHit() { this.hitT = 1; }

  setAnim(name) {
    if (name === 'roar' && this.kind === 'crawler') name = 'idle';
    this.anim = name;
  }

  update(dt) {
    this._t += dt;
    if (this.glb) { this._updateGLB(dt); return; }
    const k = this.kind;
    const S = this.shape;
    const moving = this.speed > 0.1 && (this.anim === 'walk' || this.anim === 'run');
    const running = this.speed > 2.9;
    this.phase += dt * (moving ? (running ? 7.2 : 3.4 + this.speed * 1.25) : 1.4);
    const p = this.phase;
    const { root, spine, head, jaw, armL, armR, legL, legR } = this.parts;
    this.hitT = Math.max(0, this.hitT - dt * 3.4);

    if (this.anim === 'dead') {
      this.deadT = Math.min(1, this.deadT + dt * 1.9);
      root.rotation.x = -Math.PI / 2 * this.deadT;
      root.position.y = 0.16 * this.deadT;
      spine.rotation.x = S.hunch + 0.3 * this.deadT;
      if (this.parts.ring) this.parts.ring.visible = false;
      return;
    }

    const t = this._t;
    let spineX = S.hunch + Math.sin(t * 1.3) * 0.035;
    let spineZ = 0;
    let headX = 0, headY = Math.sin(t * 0.9 + this.phase) * 0.12 * S.twitch, headZ = 0;
    let jawOpen = 0.15 + Math.sin(t * 2.2) * 0.1;
    let armLx = -1.05 + Math.sin(t * 1.1) * 0.12;
    let armRx = -1.0 + Math.sin(t * 1.3 + 1.4) * 0.12;
    let armLz = 0.18, armRz = -0.18;
    let elbowL = -0.32, elbowR = -0.3;
    let legLx = 0, legRx = 0, kneeL = 0, kneeR = 0;
    let rootY = 0, rootX = 0;

    if (k === 'crawler') {
      // Low crawl: spine almost flat, arms pull the body forward, legs drag.
      rootY = 0.05;
      spineX = 1.32 + Math.sin(t * 1.5) * 0.04;
      headX = -1.0 + Math.sin(t * 1.2) * 0.06;
      headY = Math.sin(t * 1.7) * 0.22;
      armLx = -1.75 + (moving ? Math.sin(p) * 0.5 : Math.sin(t * 0.8) * 0.1);
      armRx = -1.75 - (moving ? Math.sin(p) * 0.5 : Math.sin(t * 0.8 + 1) * 0.1);
      elbowL = -0.35 + (moving ? Math.max(0, Math.sin(p)) * 0.4 : 0);
      elbowR = -0.35 - (moving ? Math.min(0, Math.sin(p)) * 0.4 : 0);
      armLz = 0.35; armRz = -0.35;
      legLx = 0.3 + Math.sin(p * 0.5) * 0.12;
      legRx = 0.22 - Math.sin(p * 0.5) * 0.12;
      kneeL = 0.5; kneeR = 0.35;
      jawOpen = 0.35 + Math.sin(t * 3) * 0.2;
    } else if (this.anim === 'attack') {
      this.attackT = Math.min(1, this.attackT + dt * 4.2);
      const a = Math.sin(this.attackT * Math.PI);
      const lunge = k === 'brute' || k === 'abomination' ? 1.35 : 1;
      spineX = S.hunch + 0.34 * a * lunge;
      headX = -0.2 * a;
      armLx = -1.7 - 0.55 * a;
      armRx = -1.75 - 0.7 * a;
      armLz = 0.3 + 0.35 * a;
      armRz = -0.3 - 0.35 * a;
      elbowL = -0.5 - 0.4 * a;
      elbowR = -0.45 - 0.55 * a;
      jawOpen = 0.55 + 0.4 * a;
      rootX = 0.06 * a * lunge;
      if (this.attackT >= 1) { this.attackT = 0; this.anim = moving ? 'walk' : 'idle'; }
    } else if (this.anim === 'roar') {
      spineX = S.hunch - 0.32;
      headX = -0.45;
      armLx = -2.25; armRx = -2.25;
      armLz = 0.55; armRz = -0.55;
      elbowL = -0.35; elbowR = -0.35;
      jawOpen = 1;
      rootY = Math.abs(Math.sin(t * 26)) * 0.025;
    } else if (moving) {
      const swing = clamp(this.speed / 2.6, 0.35, 1.3);
      const limp = S.limp;
      legLx = -Math.sin(p) * 0.62 * swing;
      legRx = Math.sin(p) * 0.62 * swing * (1 - limp * 0.7);
      kneeL = Math.max(0, -legLx) * 1.15;
      kneeR = Math.max(0, -legRx) * 1.15;
      spineX = S.hunch + (running ? 0.24 : 0.06) + Math.abs(Math.sin(p)) * 0.04;
      spineZ = Math.sin(p) * 0.07 * (0.4 + limp);
      armLx = -1.2 + Math.sin(p + 0.6) * 0.34 * swing;
      armRx = -1.12 - Math.sin(p + 0.6) * 0.34 * swing;
      elbowL = -0.3 - Math.abs(Math.sin(p)) * 0.22;
      elbowR = -0.28 - Math.abs(Math.sin(p + 0.4)) * 0.22;
      rootY = Math.abs(Math.sin(p)) * 0.045;
      if (running) { headX = -0.15; jawOpen = 0.45 + Math.sin(t * 6) * 0.15; }
    } else {
      // Idle: sway, twitch, snap head, snap jaw.
      rootY = Math.sin(t * 1.4) * 0.012;
      spineZ = Math.sin(t * 0.8) * 0.05 * S.twitch;
      headZ = Math.sin(t * 1.9) * 0.14 * S.twitch;
      if (S.twitch > 0.4) headY += Math.sin(t * 7.3) * 0.12 * Math.max(0, Math.sin(t * 1.1));
      armLx += Math.sin(t * 1.6) * 0.06;
      armRx += Math.sin(t * 1.8 + 1) * 0.06;
      rootX = Math.sin(t * 0.6) * 0.015 * S.twitch;
    }

    // Hit reaction overlays every state.
    if (this.hitT > 0) {
      spineX -= 0.42 * this.hitT;
      headX -= 0.28 * this.hitT;
      rootX -= 0.09 * this.hitT;
      armLx += 0.4 * this.hitT;
      armRx += 0.4 * this.hitT;
    }

    const d = damp(11, dt);
    root.position.y = lerp(root.position.y, rootY, d);
    root.position.x = lerp(root.position.x, rootX, d);
    spine.rotation.x = lerp(spine.rotation.x, spineX, d);
    spine.rotation.z = lerp(spine.rotation.z, spineZ, d);
    head.rotation.x = lerp(head.rotation.x, headX, d);
    head.rotation.y = lerp(head.rotation.y, headY, d);
    head.rotation.z = lerp(head.rotation.z, headZ, d);
    armL.shoulder.rotation.x = lerp(armL.shoulder.rotation.x, armLx, d);
    armR.shoulder.rotation.x = lerp(armR.shoulder.rotation.x, armRx, d);
    armL.shoulder.rotation.z = lerp(armL.shoulder.rotation.z, armLz, d);
    armR.shoulder.rotation.z = lerp(armR.shoulder.rotation.z, armRz, d);
    armL.elbow.rotation.x = lerp(armL.elbow.rotation.x, elbowL, d);
    armR.elbow.rotation.x = lerp(armR.elbow.rotation.x, elbowR, d);
    legL.hip.rotation.x = lerp(legL.hip.rotation.x, legLx, d);
    legR.hip.rotation.x = lerp(legR.hip.rotation.x, legRx, d);
    legL.knee.rotation.x = lerp(legL.knee.rotation.x, kneeL, d);
    legR.knee.rotation.x = lerp(legR.knee.rotation.x, kneeR, d);
    jaw.position.y = lerp(jaw.position.y, -S.headR * 0.52 - jawOpen * 0.1, d);
    jaw.rotation.x = lerp(jaw.rotation.x, jawOpen * 0.45, d);
    if (this.parts.extraArms) {
      for (let i = 0; i < this.parts.extraArms.length; i++) {
        const a = this.parts.extraArms[i];
        a.shoulder.rotation.x = lerp(a.shoulder.rotation.x, -0.9 + Math.sin(t * 2.4 + i * 1.7) * 0.4, d);
        a.elbow.rotation.x = lerp(a.elbow.rotation.x, -0.4 - Math.abs(Math.sin(t * 2.4 + i)) * 0.3, d);
      }
    }
    if (this.parts.ring) {
      this.parts.ring.rotation.z += dt * 0.8;
      this.parts.ring.material.emissiveIntensity = 1.8 + Math.sin(t * 4) * 0.6;
    }
  }

  dispose() {
    this._disposed = true;
    this.group.removeFromParent();
  }
}

/** Build a zombie rig for a zombie type or boss definition. */
export function buildZombieRig(def) {
  return new ZombieRig(def);
}

const tintCache = new Map();

function infectedMaterial(src) {
  if (!src || !src.color) return src;
  if (tintCache.has(src)) return tintCache.get(src);
  const m = src.clone();
  m.color = m.color.clone().lerp(new THREE.Color('#5c6b4a'), 0.5);
  if (m.emissive) {
    m.emissive = new THREE.Color('#243318');
    m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 0.24);
  }
  tintCache.set(src, m);
  return m;
}

/**
 * Converted NPC zombie: keeps the fallen survivor's own model, clothing and
 * face, with a sickly infected tint, glowing eyes and blood overlays.
 */
export function buildConvertedZombieRig(survivorDef) {
  const base = buildSurvivor(survivorDef || {}, {});
  base.group.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (Array.isArray(o.material)) o.material = o.material.map(infectedMaterial);
    else o.material = infectedMaterial(o.material);
  });
  let topY = 1.55, frontZ = 0.18;
  try {
    base.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(base.group);
    const sy = base.group.scale.y || 1;
    const sz = base.group.scale.z || 1;
    topY = (box.max.y - base.group.position.y) / sy;
    frontZ = box.max.z / sz;
    if (!Number.isFinite(topY) || topY < 0.8 || topY > 3.4) topY = 1.55;
    if (!Number.isFinite(frontZ) || frontZ < 0.05 || frontZ > 1.2) frontZ = 0.18;
  } catch { /* use defaults */ }
  const overlay = new THREE.Group();
  overlay.name = 'zombieOverlay';
  const eyeMat = mat('#d6ff8f', { emissive: '#d6ff8f', emissiveIntensity: 3.2 });
  const blood = mat('#6b1414', { emissive: '#2a0606', emissiveIntensity: 0.6 });
  const rag = mat('#2e3a26');
  const eyeY = topY - 0.16;
  for (const side of [-1, 1]) {
    overlay.add(mesh(SPH(0.034, 4, 3), eyeMat, side * 0.075, eyeY, frontZ * 0.74));
  }
  const gash = mesh(BOX(0.26, 0.09, 0.04), blood, 0.05, topY * 0.62, frontZ * 0.66);
  gash.rotation.z = -0.35;
  overlay.add(gash);
  const stain = mesh(BOX(0.12, 0.24, 0.04), blood, -0.14, topY * 0.42, frontZ * 0.62);
  stain.rotation.z = 0.22;
  overlay.add(stain);
  const torn = mesh(BOX(0.2, 0.16, 0.05), rag, 0.16, topY * 0.36, -frontZ * 0.5);
  torn.rotation.z = -0.3;
  overlay.add(torn);
  const ring = mesh(TORUS(0.5, 0.035, 12), mat('#8fbf4a', { emissive: '#8fbf4a', emissiveIntensity: 1.8 }), 0, 0.04, 0);
  ring.rotation.x = Math.PI / 2;
  overlay.add(ring);
  base.group.add(overlay);

  const origSetAnim = base.setAnim.bind(base);
  const origUpdate = base.update.bind(base);
  let t = Math.random() * 10;
  base.zombie = true;
  base.isConvertedRig = true;
  base.setAnim = (name) => {
    const map = { roar: 'attack', hit: 'idle', walk: 'walk', run: 'run', attack: 'attack', dead: 'dead', idle: 'idle' };
    origSetAnim(map[name] || name);
  };
  base.update = (dt) => {
    t += dt;
    origUpdate(dt);
    overlay.position.y = Math.sin(t * 1.6) * 0.008;
    if (base.anim === 'dead' || base.deadT > 0.05) {
      overlay.rotation.z = -Math.min(1, base.deadT || 0) * 0.9;
    }
  };
  base.onHit = () => {};
  base.group.userData.kind = 'zombie';
  return base;
}
