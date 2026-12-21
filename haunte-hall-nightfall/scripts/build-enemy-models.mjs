/**
 * Build original low-poly skinned zombie models for Haunte Hall.
 *
 * One GLB per zombie kind (10 variants + 4 horde bosses):
 *   public/assets/models/creatures/zombie_<kind>.glb
 * Each figure has its own mesh, silhouette, clothing, mutations, 23-26 joint
 * rig and six baked clips: idle, walk, run, attack, roar, die.
 * Materials: vertex-coloured PBR body + emissive glow + emissive eyes.
 *
 * Run: node scripts/build-enemy-models.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../public/assets/models/creatures');
const TAU = Math.PI * 2;
const io = new NodeIO();

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg);
const sph = (r, ws = 6, hs = 4) => new THREE.SphereGeometry(r, ws, hs);
const cone = (r, h, seg = 5) => new THREE.ConeGeometry(r, h, seg);
const octa = (r) => new THREE.OctahedronGeometry(r, 0);
const torus = (r, t, seg = 8) => new THREE.TorusGeometry(r, t, 4, seg);

/* Matches the proportions used by the in-game fallback rig. */
const SHAPE = {
  rotter:      { torsoW: 0.34, torsoH: 0.6, headR: 0.21, hunch: 0.44, armLen: 1.0, legLen: 1.0, shoulderW: 0.25, limp: 0.55, twitch: 0.5 },
  orderly:     { torsoW: 0.33, torsoH: 0.62, headR: 0.2, hunch: 0.36, armLen: 1.0, legLen: 1.0, shoulderW: 0.24, limp: 0.35, twitch: 0.3 },
  guard:       { torsoW: 0.4, torsoH: 0.64, headR: 0.2, hunch: 0.22, armLen: 1.0, legLen: 1.0, shoulderW: 0.3, limp: 0.15, twitch: 0.15 },
  crawler:     { torsoW: 0.3, torsoH: 0.56, headR: 0.2, hunch: 1.32, armLen: 1.25, legLen: 0.72, shoulderW: 0.22, limp: 0.1, twitch: 0.8 },
  heavy:       { torsoW: 0.56, torsoH: 0.68, headR: 0.18, hunch: 0.32, armLen: 1.15, legLen: 0.95, shoulderW: 0.42, limp: 0.2, twitch: 0.1 },
  feral:       { torsoW: 0.28, torsoH: 0.6, headR: 0.19, hunch: 0.62, armLen: 1.25, legLen: 1.04, shoulderW: 0.22, limp: 0.05, twitch: 0.7 },
  burned:      { torsoW: 0.33, torsoH: 0.6, headR: 0.2, hunch: 0.4, armLen: 1.0, legLen: 1.0, shoulderW: 0.24, limp: 0.4, twitch: 0.35 },
  toxic:       { torsoW: 0.42, torsoH: 0.62, headR: 0.21, hunch: 0.34, armLen: 1.0, legLen: 0.98, shoulderW: 0.3, limp: 0.3, twitch: 0.5 },
  ancient:     { torsoW: 0.31, torsoH: 0.64, headR: 0.19, hunch: 0.3, armLen: 1.05, legLen: 1.02, shoulderW: 0.24, limp: 0.3, twitch: 0.25 },
  cursed:      { torsoW: 0.32, torsoH: 0.66, headR: 0.2, hunch: 0.2, armLen: 1.08, legLen: 1.06, shoulderW: 0.26, limp: 0.1, twitch: 0.3 },
  brute:       { torsoW: 0.66, torsoH: 0.74, headR: 0.17, hunch: 0.28, armLen: 1.2, legLen: 0.92, shoulderW: 0.52, limp: 0.15, twitch: 0.05 },
  stalker:     { torsoW: 0.27, torsoH: 0.66, headR: 0.18, hunch: 0.46, armLen: 1.35, legLen: 1.12, shoulderW: 0.22, limp: 0.02, twitch: 0.4 },
  abomination: { torsoW: 0.78, torsoH: 0.78, headR: 0.2, hunch: 0.3, armLen: 1.15, legLen: 0.88, shoulderW: 0.6, limp: 0.18, twitch: 0.08 },
  commander:   { torsoW: 0.4, torsoH: 0.68, headR: 0.2, hunch: 0.14, armLen: 1.05, legLen: 1.04, shoulderW: 0.32, limp: 0.02, twitch: 0.06 }
};

class Builder {
  constructor(rig) {
    this.rig = rig;
    this.body = { pos: [], nor: [], col: [], joint: [], idx: [] };
    this.glow = { pos: [], nor: [], joint: [], idx: [] };
    this.eye = { pos: [], nor: [], joint: [], idx: [] };
  }

  _push(target, geometry, joint, colorHex, pos, rot, scale) {
    const jointIndex = this.rig.jointIndex(joint);
    if (jointIndex === undefined) throw new Error(`Unknown joint ${joint}`);
    if (colorHex && typeof colorHex === 'string' && this.rig.jointIndex(colorHex) >= 0) {
      throw new Error(`Color is a joint name (${colorHex}) for joint ${joint}`);
    }
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ'));
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(pos[0], pos[1], pos[2]), q, new THREE.Vector3(scale[0], scale[1], scale[2])
    );
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const v = new THREE.Vector3();
    const vn = new THREE.Vector3();
    const col = colorHex ? new THREE.Color(colorHex) : null;
    const start = target.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      vn.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      target.pos.push(v.x, v.y, v.z);
      target.nor.push(vn.x, vn.y, vn.z);
      target.joint.push(jointIndex);
      if (target === this.body) target.col.push(col.r, col.g, col.b);
    }
    for (let i = 0; i < p.count; i++) target.idx.push(start + i);
    g.dispose?.();
  }

  add(geometry, joint, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    this._push(this.body, geometry, joint, color, pos, rot, scale);
  }

  glowPart(geometry, joint, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    this._push(this.glow, geometry, joint, null, pos, rot, scale);
  }

  eyePart(geometry, joint, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    this._push(this.eye, geometry, joint, null, pos, rot, scale);
  }
}

/* ------------------------------------------------------------------ */
/* Rig helpers                                                         */
/* ------------------------------------------------------------------ */
function createRig(prefix, cfg, extras = []) {
  const defs = [
    ['Hips', null, [0, cfg.hipY, 0]],
    ['Spine', 'Hips', [0, cfg.hipY + cfg.torsoH * 0.28, 0]],
    ['Chest', 'Spine', [0, cfg.hipY + cfg.torsoH * 0.62, 0]],
    ['Neck', 'Chest', [0, cfg.shoulderY + 0.05, 0]],
    ['Head', 'Neck', [0, cfg.headY, 0]],
    ['Jaw', 'Head', [0, cfg.headY - cfg.headR * 0.42, cfg.headR * 0.2]],
    ['ShoulderL', 'Chest', [-cfg.shoulderX * 0.5, cfg.shoulderY + 0.03, 0]],
    ['UpperArmL', 'ShoulderL', [-cfg.shoulderX, cfg.shoulderY, 0]],
    ['ForeArmL', 'UpperArmL', [-cfg.shoulderX, cfg.shoulderY - cfg.upperArm, 0]],
    ['HandL', 'ForeArmL', [-cfg.shoulderX, cfg.shoulderY - cfg.upperArm - cfg.forearm, 0]],
    ['ShoulderR', 'Chest', [cfg.shoulderX * 0.5, cfg.shoulderY + 0.03, 0]],
    ['UpperArmR', 'ShoulderR', [cfg.shoulderX, cfg.shoulderY, 0]],
    ['ForeArmR', 'UpperArmR', [cfg.shoulderX, cfg.shoulderY - cfg.upperArm, 0]],
    ['HandR', 'ForeArmR', [cfg.shoulderX, cfg.shoulderY - cfg.upperArm - cfg.forearm, 0]],
    ['ThighL', 'Hips', [-cfg.hipX, cfg.hipY - 0.02, 0]],
    ['ShinL', 'ThighL', [-cfg.hipX, cfg.hipY - 0.02 - cfg.thighLen, 0]],
    ['FootL', 'ShinL', [-cfg.hipX, cfg.ankleY, 0]],
    ['ThighR', 'Hips', [cfg.hipX, cfg.hipY - 0.02, 0]],
    ['ShinR', 'ThighR', [cfg.hipX, cfg.hipY - 0.02 - cfg.thighLen, 0]],
    ['FootR', 'ShinR', [cfg.hipX, cfg.ankleY, 0]],
    ...extras
  ];
  const world = new Map(defs.map(([name, , pos]) => [name, pos]));
  const nodes = new Map();
  for (const [name] of defs) nodes.set(name, null);
  const rig = {
    prefix, cfg, defs, world, nodes,
    order: defs.map(([name]) => name),
    jointIndex: (name) => rig.order.indexOf(name),
    node: (name) => nodes.get(name)
  };
  return rig;
}

function attachRig(doc, rig) {
  const armature = doc.createNode(`${rig.prefix}_Armature`);
  for (const [name, parent, pos] of rig.defs) {
    const node = doc.createNode(`${rig.prefix}_${name}`);
    rig.nodes.set(name, node);
    if (!parent) {
      armature.addChild(node);
      node.setTranslation(pos);
    } else {
      const pw = rig.world.get(parent);
      rig.node(parent).addChild(node);
      node.setTranslation([pos[0] - pw[0], pos[1] - pw[1], pos[2] - pw[2]]);
    }
  }
  return armature;
}

function makeConfig(kind) {
  const S = SHAPE[kind];
  const torsoR = S.torsoW * 0.5;
  const torsoH = S.torsoH;
  const hipY = 0.9 * S.legLen;
  const shoulderY = hipY + torsoH * 0.92;
  const shoulderX = S.shoulderW + torsoR * 0.25;
  const upperArm = 0.34 * S.armLen;
  const forearm = 0.34 * S.armLen;
  const thighLen = 0.46 * S.legLen;
  const ankleY = 0.08;
  const hipX = torsoR * 0.55 + 0.03;
  const headR = S.headR;
  const headY = shoulderY + 0.08 + headR * 0.92;
  const cfg = {
    torsoR, torsoH, hipY, shoulderY, shoulderX, upperArm, forearm, thighLen, ankleY, hipX, headR, headY,
    armR: torsoR * 0.23 + 0.035, legR: torsoR * 0.36
  };
  const extras = [];
  if (kind === 'cursed' || kind === 'commander') {
    extras.push(
      ['Cloak1', 'Chest', [0, shoulderY + 0.02, -torsoR * 0.95]],
      ['Cloak2', 'Cloak1', [0, shoulderY - 0.32, -torsoR * 1.15]],
      ['Cloak3', 'Cloak2', [0, shoulderY - 0.66, -torsoR * 1.25]]
    );
  }
  if (kind === 'abomination') {
    for (const [sfx, side] of [['L', -1], ['R', 1]]) {
      const x = side * shoulderX * 1.28;
      extras.push(
        [`ExtraArm${sfx}1`, 'Chest', [x, shoulderY - 0.04, 0.02]],
        [`ExtraArm${sfx}2`, `ExtraArm${sfx}1`, [x, shoulderY - 0.34, 0.02]],
        [`ExtraArm${sfx}3`, `ExtraArm${sfx}2`, [x, shoulderY - 0.64, 0.02]]
      );
    }
  }
  return { cfg, extras };
}

/* ------------------------------------------------------------------ */
/* Shared body parts                                                   */
/* ------------------------------------------------------------------ */
function addArm(b, K, side) {
  const { cfg, colors: c, kind: k, opt } = K;
  const sfx = side < 0 ? 'L' : 'R';
  const x = side * cfg.shoulderX;
  const shY = cfg.shoulderY;
  const elY = shY - cfg.upperArm;
  const wrY = elY - cfg.forearm;
  const th = opt.armThick || 1;
  const ar = cfg.armR * th;
  const skin = k === 'burned' ? c.dark : c.body;
  const upperCol = opt.bareArms ? skin : (opt.sleeveColor || c.shirt);
  const foreCol = (opt.bareArms || opt.shortSleeves) ? skin : (opt.sleeveColor || c.shirt);
  b.add(sph(ar * 1.42, 6, 4), 'Shoulder' + sfx, opt.shoulderColor || upperCol, [x, shY, 0], [0, 0, 0], [1, 0.9, 1]);
  b.add(cyl(ar * 0.95, ar * 1.08, cfg.upperArm + 0.05, 6), 'UpperArm' + sfx, upperCol, [x, (shY + elY) / 2, 0]);
  b.add(sph(ar * 0.98, 6, 4), 'ForeArm' + sfx, foreCol, [x, elY, 0]);
  b.add(cyl(ar * 0.78, ar * 0.95, cfg.forearm + 0.02, 6), 'ForeArm' + sfx, foreCol, [x, (elY + wrY) / 2, 0]);
  if (opt.cuffs) b.add(cyl(ar * 0.86, ar * 0.86, 0.07, 6), 'ForeArm' + sfx, opt.cuffs, [x, wrY + 0.05, 0]);
  b.add(box(0.115 * th, 0.15, 0.105 * th), 'Hand' + sfx, opt.handColor || skin, [x, wrY - 0.045, 0.01]);
  b.add(box(0.1 * th, 0.07, 0.06), 'Hand' + sfx, opt.handColor || skin, [x, wrY - 0.135, 0.05]);
}

function addLeg(b, K, side) {
  const { cfg, colors: c, kind: k, opt } = K;
  const sfx = side < 0 ? 'L' : 'R';
  const x = side * cfg.hipX;
  const lr = cfg.legR * (opt.legThick || 1);
  const kneeY = cfg.hipY - 0.03 - cfg.thighLen;
  const skin = k === 'burned' ? c.dark : c.body;
  const pantCol = opt.legBare ? skin : c.pants;
  const thighH = cfg.thighLen + 0.07;
  b.add(cyl(lr * 1.06, lr * 0.9, thighH, 6), 'Thigh' + sfx, pantCol, [x, cfg.hipY + 0.015 - thighH / 2, 0]);
  b.add(sph(lr * 0.95, 6, 4), 'Shin' + sfx, opt.kneeColor || pantCol, [x, kneeY, 0]);
  const shinTop = kneeY + 0.02;
  const shinBot = cfg.ankleY - 0.02;
  b.add(cyl(lr * 0.94, lr * 0.82, shinTop - shinBot, 6), 'Shin' + sfx, pantCol, [x, (shinTop + shinBot) / 2, 0]);
  const boot = opt.bootColor || c.dark;
  b.add(box(0.14 * (opt.footThick || 1), 0.115, 0.27), 'Foot' + sfx, opt.bareFeet ? skin : boot, [x, 0.058, 0.055]);
  if (!opt.bareFeet) b.add(box(0.15, 0.045, 0.08), 'Foot' + sfx, c.dark, [x, 0.02, 0.075]);
}

function baseBody(b, K) {
  const { cfg, colors: c, kind: k, opt } = K;
  const skin = c.body;
  const shirt = c.shirt;
  const pants = c.pants;
  const dark = c.dark;
  const r = cfg.torsoR;
  const th = cfg.torsoH;
  const bare = Boolean(opt.bareTorso);
  const bodyCol = k === 'burned' ? dark : skin;
  b.add(box(r * 1.55, 0.2, r * 1.12), 'Hips', pants, [0, cfg.hipY + 0.01, 0]);
  if (!opt.noBelt) b.add(box(r * 1.62, 0.065, r * 1.18), 'Hips', dark, [0, cfg.hipY + 0.13, 0]);
  b.add(cyl(r * 0.88, r * 1.0, th * 0.42, 7), 'Spine', bare ? bodyCol : shirt, [0, cfg.hipY + th * 0.22, 0], [0, 0, 0], [1, 1, 0.76]);
  const chestC = bare ? bodyCol : shirt;
  b.add(cyl(r * 1.08, r * 0.92, th * 0.5, 7), 'Chest', chestC, [0, cfg.hipY + th * 0.64, 0], [0, 0, 0], [1, 1, 0.76]);
  b.add(box(cfg.shoulderX * 1.9 + 0.06, 0.1, r * 1.2), 'Chest', chestC, [0, cfg.shoulderY - 0.01, 0]);
  if (!bare) {
    b.add(box(r * 1.15, 0.15, 0.05), 'Spine', shirt, [r * 0.42, cfg.hipY + th * 0.1, r * 0.68], [0, 0, 0.28]);
    b.add(box(r * 0.9, 0.12, 0.05), 'Spine', shirt, [-r * 0.5, cfg.hipY + th * 0.07, r * 0.64], [0, 0, -0.22]);
  }
  b.add(cyl(0.052, 0.07, 0.14, 6), 'Neck', bodyCol, [0, cfg.shoulderY + 0.06, 0]);
  const hs = opt.headScale || [0.92, 1.08, 0.96];
  const hr = cfg.headR;
  b.add(sph(hr, 7, 5), 'Head', bodyCol, [0, cfg.headY, 0.01], [0, 0, 0], hs);
  b.add(box(hr * 1.3 * hs[0], 0.045, 0.07), 'Head', opt.browColor || dark, [0, cfg.headY + hr * 0.24, hr * hs[2] * 0.72]);
  b.add(box(hr * 0.7, 0.05, 0.07), 'Head', opt.noseColor || bodyCol, [0, cfg.headY - hr * 0.02, hr * hs[2] * 0.86]);
  b.add(box(hr * 0.98 * hs[0], hr * 0.42, hr * 0.86 * hs[2]), 'Jaw', opt.jawColor || bodyCol, [0, cfg.headY - hr * 0.56, hr * 0.2]);
  b.add(box(hr * 0.7, 0.028, hr * 0.5), 'Jaw', dark, [0, cfg.headY - hr * 0.4, hr * 0.5]);
  for (let i = 0; i < 4; i++) {
    b.add(box(0.026, 0.05, 0.024), 'Jaw', '#d6ccb2', [(i - 1.5) * hr * 0.2, cfg.headY - hr * 0.34, hr * 0.74]);
  }
  for (const side of [-1, 1]) {
    b.eyePart(sph(hr * 0.17, 4, 3), 'Head', [side * hr * 0.36 * hs[0], cfg.headY + hr * 0.08, hr * hs[2] * 0.82]);
  }
  addArm(b, K, -1);
  addArm(b, K, 1);
  addLeg(b, K, -1);
  addLeg(b, K, 1);
}

/* ------------------------------------------------------------------ */
/* Kind definitions (same palettes as src/data/horde.js)               */
/* ------------------------------------------------------------------ */
const KINDS = {
  rotter: {
    shape: SHAPE.rotter,
    colors: { body: '#6e7d58', dark: '#2a2c24', shirt: '#4a5060', pants: '#33343a', blood: '#5e1414', eyes: '#d6ff8f', glow: '#8fbf4a' },
    opt: { armThick: 1.02, cuffs: null }
  },
  orderly: {
    shape: SHAPE.orderly,
    colors: { body: '#a9b6a4', dark: '#2f3a38', shirt: '#bfd2c8', pants: '#5d7d78', blood: '#7a1512', eyes: '#f2ffc4', glow: '#b6e06a' },
    opt: { shortSleeves: true, cuffs: '#dfe7e2', bootColor: '#3d5450' }
  },
  guard: {
    shape: SHAPE.guard,
    colors: { body: '#7b8672', dark: '#181c20', shirt: '#2c333b', pants: '#1d2126', armor: '#3f4952', blood: '#64100f', eyes: '#ffe27a', glow: '#e8a93a' },
    opt: { sleeveColor: '#3f4952', shoulderColor: '#3f4952', cuffs: '#1a1d22', kneeColor: '#3f4952', bootColor: '#1c1f24', handColor: '#23272d', armThick: 1.08 }
  },
  crawler: {
    shape: SHAPE.crawler,
    colors: { body: '#80886a', dark: '#24221c', shirt: '#5b5446', pants: '#2e2c28', blood: '#6b1212', eyes: '#e6ffad', glow: '#9fd65a' },
    opt: { bareTorso: true, noBelt: true, legThick: 0.85, armThick: 1.06, bareFeet: true, jawColor: '#24221c', headScale: [0.95, 1.02, 0.98] }
  },
  heavy: {
    shape: SHAPE.heavy,
    colors: { body: '#77836d', dark: '#312b21', shirt: '#535040', pants: '#3c392d', blood: '#701313', eyes: '#ffd36a', glow: '#d68f3a' },
    opt: { armThick: 1.38, legThick: 1.3, noBelt: true, headScale: [0.9, 1.0, 0.9], sleeveColor: '#535040', shoulderColor: '#77836d', cuffs: '#312b21', bootColor: '#312b21', handColor: '#77836d' }
  },
  feral: {
    shape: SHAPE.feral,
    colors: { body: '#92977a', dark: '#2b2420', shirt: '#6b3a30', pants: '#312a26', blood: '#7d1414', eyes: '#ff8a6a', glow: '#ff4a2f' },
    opt: { armThick: 0.86, legThick: 0.86, shortSleeves: true, bareFeet: true, handColor: '#2b2420', browColor: '#2b2420' }
  },
  burned: {
    shape: SHAPE.burned,
    colors: { body: '#2a2420', dark: '#120d0b', shirt: '#1e1a17', pants: '#151210', blood: '#4a1810', eyes: '#ffb347', glow: '#ff7a1e', ember: '#ff6a2a' },
    opt: { bareTorso: true, bareArms: true, bareFeet: true, noBelt: true, browColor: '#0c0706', jawColor: '#1a1310', noseColor: '#1a1310', bootColor: '#151210' }
  },
  toxic: {
    shape: SHAPE.toxic,
    colors: { body: '#7f9b6a', dark: '#1d2b1a', shirt: '#3f5a3a', pants: '#263322', blood: '#3f6a17', eyes: '#b6ff5a', glow: '#7dff3a', pustule: '#b7ff42' },
    opt: { shortSleeves: true, armThick: 1.08, legThick: 1.05, cuffs: '#8f9a3a', bootColor: '#26301f', sleeveColor: '#3f5a3a' }
  },
  ancient: {
    shape: SHAPE.ancient,
    colors: { body: '#b0a58a', dark: '#2b251c', shirt: '#c2b593', pants: '#7d7259', blood: '#571b14', eyes: '#d8f0ff', glow: '#7fd0ff' },
    opt: { bareFeet: true, noBelt: true, legThick: 0.9, armThick: 0.9, sleeveColor: '#c2b593', cuffs: '#c2b593', handColor: '#c2b593', noseColor: '#b0a58a' }
  },
  cursed: {
    shape: SHAPE.cursed,
    colors: { body: '#8a7f9a', dark: '#16101f', shirt: '#2a1b3a', pants: '#1a1324', blood: '#5c1230', eyes: '#e2a8ff', glow: '#a35cff' },
    opt: { armThick: 0.95, cuffs: '#b08a3a', bootColor: '#120e18', handColor: '#2a2035', shoulderColor: '#2a1b3a', browColor: '#16101f' }
  },
  brute: {
    shape: SHAPE.brute,
    colors: { body: '#65705a', dark: '#1e2118', shirt: '#34382c', pants: '#23261e', blood: '#6e1212', eyes: '#ffcf5a', glow: '#ff8a1e' },
    opt: { armThick: 1.55, legThick: 1.35, noBelt: true, headScale: [0.95, 0.95, 0.92], browColor: '#1e2118', jawColor: '#65705a', bootColor: '#1e2118' }
  },
  stalker: {
    shape: SHAPE.stalker,
    colors: { body: '#747b6c', dark: '#1c1f1b', shirt: '#3d2a2c', pants: '#25201f', blood: '#791313', eyes: '#9dff8a', glow: '#5cff6a' },
    opt: { armThick: 0.84, legThick: 0.86, cuffs: '#1c1f1b', bootColor: '#1c1f1b', handColor: '#1c1f1b', browColor: '#1c1f1b', sleeveColor: '#3d2a2c' }
  },
  abomination: {
    shape: SHAPE.abomination,
    colors: { body: '#5f6d52', dark: '#191d15', shirt: '#3d2a22', pants: '#231d17', blood: '#701010', eyes: '#ff5a3a', glow: '#ff2f1e', pustule: '#c8ff4a' },
    opt: { armThick: 1.35, legThick: 1.3, noBelt: true, bareTorso: true, headScale: [0.95, 1.0, 0.92], jawColor: '#191d15', browColor: '#191d15', bootColor: '#191d15' }
  },
  commander: {
    shape: SHAPE.commander,
    colors: { body: '#78806c', dark: '#15181c', shirt: '#2b3138', pants: '#1c2025', armor: '#4c5660', blood: '#65100f', eyes: '#ffd86a', glow: '#ffb02e' },
    opt: { armThick: 1.05, legThick: 1.05, sleeveColor: '#4c5660', shoulderColor: '#4c5660', cuffs: '#161a1f', kneeColor: '#4c5660', bootColor: '#14181d', handColor: '#1f242a' }
  }
};

/* ------------------------------------------------------------------ */
/* Kind-specific clothing, armour and mutations                        */
/* ------------------------------------------------------------------ */
function addCloakPanels(b, K, color) {
  const { cfg } = K;
  const r = cfg.torsoR;
  const sy = cfg.shoulderY;
  const z = -r * 1.0;
  b.add(box(r * 2.1, 0.38, 0.05), 'Cloak1', color, [0, sy - 0.14, z], [0.06, 0, 0]);
  b.add(box(r * 2.45, 0.42, 0.05), 'Cloak2', color, [0, sy - 0.48, z - r * 0.2], [0.08, 0, 0]);
  b.add(box(r * 2.8, 0.42, 0.05), 'Cloak3', color, [0, sy - 0.86, z - r * 0.3], [0.08, 0, 0]);
  for (const dx of [-0.34, 0, 0.34]) {
    b.add(cone(0.09, 0.24, 4), 'Cloak3', color, [dx * r * 2.6, sy - 1.12, z - r * 0.3], [Math.PI, 0, 0]);
  }
}

function addClaw(b, joint, x, y, z, len, color, rx = Math.PI + 0.25, rz = 0) {
  b.add(cone(0.03, len, 4), joint, color, [x, y, z], [rx, 0, rz]);
}

function addKindExtras(b, K) {
  const { cfg, colors: c, kind: k } = K;
  const r = cfg.torsoR;
  const th = cfg.torsoH;
  const hr = cfg.headR;
  const sx = cfg.shoulderX;
  const sy = cfg.shoulderY;
  const hy = cfg.headY;
  const wrY = sy - cfg.upperArm - cfg.forearm;
  const elY = sy - cfg.upperArm;
  const kneeY = cfg.hipY - 0.03 - cfg.thighLen;
  if (k === 'rotter') {
    // Swollen belly, office tie, staff pass, torn collar, sparse hair, blood stain.
    b.add(sph(r * 1.05, 7, 5), 'Spine', c.body, [0, cfg.hipY + th * 0.3, r * 0.56], [0, 0, 0], [1.0, 0.9, 0.72]);
    b.add(box(0.055, 0.3, 0.03), 'Chest', '#262830', [0.01, cfg.hipY + th * 0.64, r * 0.84]);
    b.add(box(0.085, 0.07, 0.03), 'Chest', '#262830', [0.01, cfg.hipY + th * 0.86, r * 0.8], [0, 0, 0.78]);
    for (const side of [-1, 1]) b.add(box(0.09, 0.06, 0.035), 'Chest', '#c9cdc6', [side * 0.075, cfg.hipY + th * 0.88, r * 0.74], [0, 0, side * -0.35]);
    b.add(box(0.06, 0.075, 0.02), 'Chest', '#d4c48a', [-r * 0.55, cfg.hipY + th * 0.68, r * 0.66]);
    b.add(sph(0.085, 5, 4), 'Chest', c.blood, [r * 0.5, cfg.hipY + th * 0.66, r * 0.58], [0, 0, 0], [1, 1.15, 0.3]);
    b.add(sph(0.06, 5, 4), 'Spine', c.blood, [-r * 0.35, cfg.hipY + th * 0.3, r * 0.74], [0, 0, 0], [1, 1, 0.3]);
    b.add(sph(hr * 1.02, 6, 4), 'Head', c.dark, [0.03, hy + hr * 0.28, -0.02], [0, 0, 0], [0.97, 0.6, 0.97]);
    b.add(box(0.07, 0.05, 0.05), 'Head', c.dark, [-hr * 0.55, hy + hr * 0.12, hr * 0.3]);
  } else if (k === 'orderly') {
    // Blood-soaked scrubs, nurse cap, paper mask, ID badge and gore patches.
    b.add(box(0.11, 0.11, 0.03), 'Chest', c.dark, [0, cfg.hipY + th * 0.82, r * 0.76], [0, 0, Math.PI / 4]);
    b.add(box(hr * 1.36, 0.11, hr * 1.0), 'Head', '#dfe7e2', [0, hy + hr * 0.82, -0.01], [0.08, 0, 0]);
    b.add(box(0.07, 0.035, 0.07), 'Head', c.blood, [-hr * 0.35, hy + hr * 0.9, 0.02]);
    b.add(box(0.14, 0.09, 0.03), 'Jaw', '#e6ece6', [0.01, cfg.headY - hr * 0.5, hr * 0.76]);
    b.add(box(0.05, 0.06, 0.02), 'Chest', '#d8d8c8', [r * 0.55, cfg.hipY + th * 0.62, r * 0.7]);
    b.add(sph(0.1, 5, 4), 'Chest', c.blood, [-r * 0.35, cfg.hipY + th * 0.58, r * 0.56], [0, 0, 0], [1.1, 1.3, 0.32]);
    b.add(sph(0.07, 5, 4), 'Spine', c.blood, [r * 0.25, cfg.hipY + th * 0.24, r * 0.76], [0, 0, 0], [1, 1.2, 0.3]);
    b.add(sph(0.055, 5, 4), 'ForeArmL', c.blood, [-sx, (elY + wrY) / 2, 0.04], [0, 0, 0], [1, 1, 1]);
    b.add(box(0.09, 0.08, 0.03), 'Head', c.blood, [hr * 0.42, hy - hr * 0.1, hr * 0.8], [0, 0, 0.3]);
  } else if (k === 'guard') {
    // Riot armour: breastplate, pauldrons, helmet with visor, knee pads and pouches.
    const armor = c.armor || '#3f4952';
    b.add(box(r * 1.3, th * 0.52, 0.09), 'Chest', armor, [0, cfg.hipY + th * 0.66, r * 0.6]);
    b.add(box(0.06, th * 0.46, 0.03), 'Chest', c.dark, [0, cfg.hipY + th * 0.66, r * 0.85]);
    b.add(box(r * 1.6, 0.09, 0.1), 'Chest', c.dark, [0, cfg.hipY + th * 0.48, r * 0.58]);
    for (const side of [-1, 1]) {
      b.add(box(0.24, 0.15, 0.28), 'Shoulder' + (side < 0 ? 'L' : 'R'), armor, [side * (sx + 0.02), sy + 0.05, 0], [0, 0, side * 0.24]);
      b.add(box(0.2, 0.05, 0.24), 'Shoulder' + (side < 0 ? 'L' : 'R'), c.dark, [side * (sx + 0.06), sy - 0.02, 0], [0, 0, side * 0.24]);
      b.add(box(0.15, 0.14, 0.17), 'Shin' + (side < 0 ? 'L' : 'R'), armor, [side * cfg.hipX, kneeY + 0.01, 0.03]);
      b.add(box(0.145, 0.3, 0.06), 'Shin' + (side < 0 ? 'L' : 'R'), armor, [side * cfg.hipX, kneeY - 0.18, 0.085]);
      b.add(box(0.1, 0.12, 0.1), 'Hips', '#2a3138', [side * r * 0.9, cfg.hipY + 0.02, r * 0.5]);
    }
    b.add(sph(hr * 1.12, 7, 5), 'Head', armor, [0, hy + 0.02, 0], [0, 0, 0], [0.98, 0.86, 1.0]);
    b.add(box(hr * 1.5, 0.085, 0.06), 'Head', c.dark, [0, hy + hr * 0.07, hr * 0.86]);
    b.add(box(hr * 1.72, 0.04, hr * 1.2), 'Head', c.dark, [0, hy + hr * 0.38, hr * 0.42]);
    b.add(box(hr * 0.9, 0.06, 0.07), 'Jaw', armor, [0, cfg.headY - hr * 0.32, hr * 0.62]);
    b.add(box(0.035, 0.24, 0.02), 'Chest', '#8f9aa3', [r * 0.4, cfg.hipY + th * 0.68, r * 0.88], [0, 0, 0.5]);
  } else if (k === 'crawler') {
    // Exposed spine, dragging rag, overgrown claws and matted hair.
    for (let i = 0; i < 5; i++) {
      b.add(sph(0.045, 4, 3), i < 3 ? 'Chest' : 'Spine', '#cfc3a8', [0, cfg.hipY + th * (0.86 - i * 0.15), -r * (0.62 - i * 0.06)]);
    }
    b.add(box(r * 1.3, 0.2, 0.05), 'Hips', c.shirt, [r * 0.5, cfg.hipY - 0.12, r * 0.55], [0, 0, 0.35]);
    b.add(box(r * 0.9, 0.16, 0.05), 'Hips', c.shirt, [-r * 0.55, cfg.hipY - 0.1, -r * 0.5], [0, 0, -0.3]);
    for (const side of [-1, 1]) {
      const sfx = side < 0 ? 'L' : 'R';
      addClaw(b, 'Hand' + sfx, side * sx - 0.035, wrY - 0.2, 0.07, 0.2, '#cfc3a8', Math.PI + 0.4, 0.12);
      addClaw(b, 'Hand' + sfx, side * sx + 0.035, wrY - 0.2, 0.07, 0.22, '#cfc3a8', Math.PI + 0.4, -0.12);
      b.add(box(0.12, 0.035, 0.05), 'Head', c.dark, [side * hr * 0.45, cfg.headY + hr * 0.55, hr * 0.5], [0.3, 0, side * 0.4]);
    }
  } else if (k === 'heavy') {
    // Mountain of muscle: gut, boulder shoulders, chain, harness and knuckle spikes.
    b.add(sph(r * 1.08, 7, 5), 'Spine', c.body, [0, cfg.hipY + th * 0.32, r * 0.52], [0, 0, 0], [1.0, 0.92, 0.7]);
    for (const side of [-1, 1]) {
      const sfx = side < 0 ? 'L' : 'R';
      b.add(sph(0.2, 6, 4), 'Shoulder' + sfx, c.body, [side * (sx + 0.02), sy + 0.05, 0]);
      b.add(box(0.11, 0.42, 0.05), 'Chest', c.dark, [side * r * 0.42, cfg.hipY + th * 0.68, r * 0.6], [0, 0, side * 0.12]);
      for (const dx of [-0.045, 0.045]) b.add(cone(0.028, 0.09, 4), 'Hand' + sfx, '#cfc3a8', [side * sx + dx, wrY - 0.2, 0.03], [Math.PI, 0, 0]);
    }
    for (let i = 0; i < 5; i++) {
      b.add(box(0.07, 0.055, 0.045), 'Chest', '#3a3a36', [(i - 2) * r * 0.3, cfg.hipY + th * (0.74 - Math.abs(i - 2) * 0.07), r * 0.74 - Math.abs(i - 2) * 0.03], [0, 0, (i - 2) * 0.18]);
    }
    b.add(sph(0.085, 5, 4), 'Chest', c.blood, [r * 0.42, cfg.hipY + th * 0.58, r * 0.6], [0, 0, 0], [1, 1.2, 0.32]);
  } else if (k === 'feral') {
    // Wild hair spikes, long claws, torn red jacket and a glowing maw.
    for (let i = 0; i < 5; i++) {
      b.add(cone(0.05, 0.22, 4), 'Head', c.dark, [(i - 2) * hr * 0.34, hy + hr * 0.72, -0.03 - Math.abs(i - 2) * 0.04], [-0.35, 0, (i - 2) * 0.24]);
    }
    for (const side of [-1, 1]) {
      const sfx = side < 0 ? 'L' : 'R';
      addClaw(b, 'Hand' + sfx, side * sx - 0.035, wrY - 0.24, 0.06, 0.2, '#d8ccb0', Math.PI + 0.35, 0.1);
      addClaw(b, 'Hand' + sfx, side * sx + 0.035, wrY - 0.24, 0.06, 0.22, '#d8ccb0', Math.PI + 0.35, -0.1);
      b.add(box(0.16, 0.2, 0.04), 'Shoulder' + sfx, c.shirt, [side * (sx + 0.05), sy - 0.12, 0.04], [0, 0, side * 0.28]);
      b.add(cone(0.035, 0.16, 4), 'Chest', '#d8ccb0', [side * r * 0.7, cfg.hipY + th * 0.9, -r * 0.5], [-0.9, 0, side * 0.3]);
    }
    b.add(sph(0.07, 5, 4), 'Chest', c.blood, [0, cfg.hipY + th * 0.3, r * 0.72], [0, 0, 0], [1.2, 0.8, 0.3]);
    b.glowPart(box(0.05, 0.16, 0.02), 'Chest', [0, cfg.hipY + th * 0.66, r * 0.76], [0, 0, 0.3]);
    b.add(box(0.09, 0.06, 0.03), 'Jaw', '#d8ccb0', [0.04, cfg.headY - hr * 0.3, hr * 0.8], [0, 0, 0.2]);
  } else if (k === 'burned') {
    // Charred hide with glowing ember cracks across chest, arms and skull.
    const ember = (joint, x, y, z, len, rz) => b.glowPart(box(0.028, len, 0.03), joint, [x, y, z], [0, 0, rz || 0]);
    ember('Chest', -r * 0.35, cfg.hipY + th * 0.66, r * 0.62, 0.2, 0.4);
    ember('Chest', r * 0.4, cfg.hipY + th * 0.6, r * 0.58, 0.16, -0.5);
    ember('Spine', 0.02, cfg.hipY + th * 0.26, r * 0.68, 0.2, 0.15);
    ember('Spine', -r * 0.45, cfg.hipY + th * 0.32, r * 0.6, 0.14, -0.6);
    ember('UpperArmL', -sx, sy - cfg.upperArm * 0.5, cfg.armR * 0.85, 0.16, 0.2);
    ember('UpperArmR', sx, sy - cfg.upperArm * 0.45, cfg.armR * 0.85, 0.14, -0.25);
    ember('ForeArmR', sx, elY - cfg.forearm * 0.45, cfg.armR * 0.7, 0.14, 0.3);
    ember('Head', hr * 0.45, hy + hr * 0.35, hr * 0.62, 0.12, -0.5);
    ember('Head', -hr * 0.3, hy - hr * 0.2, hr * 0.86, 0.09, 0.6);
    b.add(box(r * 1.3, 0.045, 0.05), 'Chest', '#0e0a08', [0, cfg.hipY + th * 0.46, r * 0.62]);
    for (const side of [-1, 1]) {
      b.glowPart(sph(0.05, 4, 3), side < 0 ? 'ShoulderL' : 'ShoulderR', [side * (sx + 0.02), sy + 0.09, -r * 0.35]);
    }
    b.glowPart(sph(0.06, 4, 3), 'Spine', [r * 0.3, cfg.hipY + th * 0.2, -r * 0.66]);
  } else if (k === 'toxic') {
    // Bloated gut, glowing pustules, hazard trim and a cracked respirator mask.
    b.add(sph(r * 1.06, 7, 5), 'Spine', c.body, [0, cfg.hipY + th * 0.32, r * 0.54], [0, 0, 0], [1.0, 0.92, 0.72]);
    const pus = (joint, x, y, z, s) => b.glowPart(sph(s, 4, 3), joint, [x, y, z]);
    pus('Chest', -r * 0.62, cfg.hipY + th * 0.74, r * 0.5, 0.075);
    pus('Chest', r * 0.56, cfg.hipY + th * 0.6, r * 0.56, 0.065);
    pus('Chest', 0.02, cfg.hipY + th * 0.82, -r * 0.66, 0.085);
    pus('Spine', -r * 0.48, cfg.hipY + th * 0.24, r * 0.68, 0.08);
    pus('Spine', r * 0.42, cfg.hipY + th * 0.14, -r * 0.62, 0.09);
    pus('Spine', 0.04, cfg.hipY + th * 0.34, r * 0.78, 0.07);
    pus('UpperArmL', -sx, sy - cfg.upperArm * 0.45, cfg.armR * 0.9, 0.06);
    pus('Head', -hr * 0.5, hy + hr * 0.42, -hr * 0.2, 0.06);
    for (const side of [-1, 1]) {
      b.add(box(0.055, th * 0.44, 0.03), 'Chest', '#c8b23a', [side * r * 0.42, cfg.hipY + th * 0.62, r * 0.7], [0, 0, side * 0.1]);
    }
    b.add(box(r * 1.5, 0.06, 0.04), 'Spine', '#c8b23a', [0, cfg.hipY + th * 0.1, r * 0.7]);
    b.add(box(0.16, 0.13, 0.1), 'Jaw', c.dark, [0, cfg.headY - hr * 0.55, hr * 0.62]);
    b.glowPart(sph(0.032, 4, 3), 'Jaw', [-0.045, cfg.headY - hr * 0.55, hr * 0.84]);
    b.glowPart(sph(0.032, 4, 3), 'Jaw', [0.045, cfg.headY - hr * 0.55, hr * 0.84]);
  } else if (k === 'ancient') {
    // Bandage wraps, exposed ribs, ornate collar, kilt strips and a glowing rune.
    const wrap = c.shirt;
    b.add(box(r * 1.7, 0.075, 0.05), 'Chest', wrap, [0.02, cfg.hipY + th * 0.68, r * 0.6], [0, 0, 0.5]);
    b.add(box(r * 1.5, 0.07, 0.05), 'Chest', wrap, [0, cfg.hipY + th * 0.54, r * 0.62], [0, 0, -0.42]);
    b.add(box(r * 1.6, 0.07, 0.05), 'Spine', wrap, [0, cfg.hipY + th * 0.28, r * 0.68], [0, 0, 0.3]);
    b.add(box(r * 1.5, 0.07, 0.05), 'Spine', wrap, [0, cfg.hipY + th * 0.18, r * 0.66], [0, 0, -0.34]);
    b.add(box(hr * 2.0, 0.065, hr * 2.0), 'Head', wrap, [0, hy + hr * 0.34, -0.01], [0.1, 0, 0.24]);
    b.add(box(hr * 1.9, 0.06, hr * 1.9), 'Head', wrap, [0, hy - hr * 0.02, 0], [0, 0, -0.2]);
    b.add(box(hr * 1.5, 0.07, hr * 0.5), 'Jaw', wrap, [0, cfg.headY - hr * 0.5, hr * 0.5], [0, 0, 0.15]);
    for (const side of [-1, 1]) {
      const sfx = side < 0 ? 'L' : 'R';
      b.add(box(cfg.armR * 2.2, 0.065, cfg.armR * 2.2), 'ForeArm' + sfx, wrap, [side * sx, elY - cfg.forearm * 0.42, 0], [0, 0, side * 0.34]);
      b.add(box(cfg.armR * 2.2, 0.06, cfg.armR * 2.2), 'UpperArm' + sfx, wrap, [side * sx, sy - cfg.upperArm * 0.5, 0], [0, 0, -side * 0.28]);
      b.add(box(cfg.legR * 2.2, 0.065, cfg.legR * 2.2), 'Shin' + sfx, wrap, [side * cfg.hipX, kneeY - 0.2, 0], [0, 0, side * 0.3]);
      b.add(box(0.1, 0.36, 0.045), 'Hips', wrap, [side * r * 0.5, cfg.hipY - 0.16, r * 0.58], [0.08, 0, side * 0.1]);
      b.add(box(0.11, 0.32, 0.045), 'Hips', wrap, [side * r * 0.45, cfg.hipY - 0.15, -r * 0.56], [-0.08, 0, side * 0.12]);
    }
    for (let i = 0; i < 3; i++) {
      b.add(box(r * 0.95, 0.04, 0.05), 'Chest', '#d6ccb2', [0, cfg.hipY + th * (0.72 - i * 0.1), r * 0.65]);
    }
    b.add(cyl(r * 0.9, r * 1.08, 0.09, 7), 'Chest', '#b89b4a', [0, cfg.shoulderY + 0.06, 0], [0, 0, 0], [1, 1, 0.9]);
    b.glowPart(octa(0.06), 'Chest', [0, cfg.hipY + th * 0.78, r * 0.7], [0, 0, Math.PI / 4]);
    b.add(box(0.05, 0.1, 0.02), 'Chest', '#b89b4a', [0.12, cfg.hipY + th * 0.66, r * 0.7]);
  } else if (k === 'cursed') {
    // Tattered noble coat, funeral cloak, hood, crown and a violet chest core.
    const gold = '#b08a3a';
    for (const side of [-1, 1]) {
      b.add(box(0.045, th * 0.48, 0.03), 'Chest', gold, [side * r * 0.4, cfg.hipY + th * 0.64, r * 0.72]);
      b.add(box(0.09, 0.06, 0.03), 'Chest', gold, [side * r * 0.4, cfg.hipY + th * 0.88, r * 0.68]);
    }
    b.add(box(r * 1.56, 0.07, 0.04), 'Spine', gold, [0, cfg.hipY + th * 0.14, r * 0.68]);
    b.glowPart(octa(0.075), 'Chest', [0, cfg.hipY + th * 0.66, r * 0.78], [0, 0, Math.PI / 4]);
    b.add(cyl(r * 1.36, r * 1.72, 0.16, 8), 'Chest', c.dark, [0, cfg.shoulderY - 0.02, 0], [0, 0, 0], [1, 1, 0.86]);
    b.add(box(r * 1.5, 0.22, 0.06), 'Chest', c.dark, [0, cfg.shoulderY + 0.13, -r * 0.28], [-0.35, 0, 0]);
    b.add(sph(hr * 1.22, 6, 5), 'Head', c.shirt, [0, hy + hr * 0.26, -hr * 0.34], [0, 0, 0], [1.0, 1.0, 0.85]);
    b.add(box(hr * 0.82, hr * 0.5, 0.04), 'Head', c.dark, [0, hy + hr * 0.04, hr * 0.7]);
    for (const dx of [-0.075, 0, 0.075]) {
      b.add(cone(0.03, dx === 0 ? 0.15 : 0.11, 4), 'Head', '#d8b45c', [dx, hy + hr * (dx === 0 ? 1.22 : 1.14), -0.02], [-0.1, 0, dx * 2]);
    }
    addCloakPanels(b, K, c.shirt);
  } else if (k === 'brute') {
    // Spiked shoulder plate, harness, back spikes, belly plate and tusks.
    for (let i = 0; i < 5; i++) {
      b.add(cone(0.075 - i * 0.008, 0.24, 5), 'Chest', '#cfc3a8', [0, cfg.hipY + th * (0.44 + i * 0.09), -r * 0.72], [-1.05 - i * 0.04, 0, 0]);
    }
    b.add(box(0.36, 0.2, 0.4), 'ShoulderL', c.dark, [-(sx + 0.04), sy + 0.09, 0], [0, 0, 0.2]);
    for (const dx of [-0.1, 0, 0.1]) {
      b.add(cone(0.045, 0.2, 4), 'ShoulderL', '#cfc3a8', [-(sx + 0.04) + dx, sy + 0.24, 0], [0, 0, dx * 2.6]);
    }
    b.add(box(0.16, 0.2, 0.34), 'ShoulderR', c.shirt, [(sx + 0.03), sy + 0.06, 0], [0, 0, -0.18]);
    b.add(box(r * 2.0, 0.13, 0.05), 'Chest', c.dark, [0, cfg.hipY + th * 0.66, r * 0.68], [0, 0, 0.72]);
    b.add(box(r * 1.2, 0.26, 0.09), 'Spine', c.dark, [0, cfg.hipY + th * 0.28, r * 0.62]);
    for (const dx of [-0.22, 0, 0.22]) b.add(sph(0.035, 4, 3), 'Spine', '#cfc3a8', [dx, cfg.hipY + th * 0.28, r * 0.7]);
    for (const side of [-1, 1]) {
      const sfx = side < 0 ? 'L' : 'R';
      b.add(box(0.17, 0.26, 0.11), 'ForeArm' + sfx, c.dark, [side * sx, elY - cfg.forearm * 0.45, 0.03]);
      b.add(cone(0.038, 0.2, 4), 'Jaw', '#d8ccb0', [side * hr * 0.42, cfg.headY - hr * 0.3, hr * 0.8], [0.2, 0, side * 0.25]);
    }
    b.add(sph(0.11, 5, 4), 'Chest', c.blood, [-r * 0.45, cfg.hipY + th * 0.62, r * 0.58], [0, 0, 0], [1, 1.2, 0.3]);
  } else if (k === 'stalker') {
    // Hooded hunter: blade arms, spine ridge, scarf tails and bone fangs.
    b.add(sph(hr * 1.25, 6, 5), 'Head', c.shirt, [0, hy + hr * 0.24, -hr * 0.32], [0, 0, 0], [1.0, 1.05, 0.9]);
    b.add(cone(0.09, 0.24, 5), 'Head', c.shirt, [0, hy + hr * 0.95, -hr * 1.05], [-0.7, 0, 0]);
    b.add(box(hr * 0.82, hr * 0.48, 0.04), 'Head', c.dark, [0, hy + hr * 0.04, hr * 0.72]);
    for (const side of [-1, 1]) {
      const sfx = side < 0 ? 'L' : 'R';
      b.add(cone(0.04, 0.38, 4), 'Hand' + sfx, '#cfc3a8', [side * sx, wrY - 0.24, 0.08], [Math.PI - 0.45, 0, 0]);
      b.add(cone(0.028, 0.18, 4), 'Hand' + sfx, '#cfc3a8', [side * (sx + 0.05), wrY - 0.18, 0.04], [Math.PI - 0.25, 0, side * 0.3]);
      b.add(box(0.14, 0.42, 0.04), 'Chest', c.shirt, [side * r * 0.42, cfg.shoulderY - 0.28, -r * 0.78], [0.2, 0, side * 0.12]);
      b.add(cone(0.03, 0.1, 4), 'Jaw', '#d8ccb0', [side * hr * 0.3, cfg.headY - hr * 0.3, hr * 0.84], [0.15, 0, side * 0.2]);
    }
    for (let i = 0; i < 4; i++) {
      b.add(cone(0.05, 0.2, 4), 'Chest', '#cfc3a8', [0, cfg.hipY + th * (0.44 + i * 0.11), -r * 0.68], [-1.15, 0, 0]);
    }
    b.add(box(r * 1.1, 0.07, 0.03), 'Chest', '#c8a85a', [0, cfg.hipY + th * 0.72, r * 0.64]);
  } else if (k === 'abomination') {
    // Four arms, second head, exposed ribs, glowing growths and bone spikes.
    for (const side of [-1, 1]) {
      const sfx = side < 0 ? 'L' : 'R';
      const x = side * sx * 1.28;
      b.add(sph(0.14, 6, 4), `ExtraArm${sfx}1`, c.body, [x, sy - 0.04, 0.02]);
      b.add(cyl(0.075, 0.09, 0.32, 6), `ExtraArm${sfx}1`, c.body, [x, sy - 0.2, 0.02]);
      b.add(cyl(0.06, 0.075, 0.3, 6), `ExtraArm${sfx}2`, c.body, [x, sy - 0.49, 0.02]);
      b.add(box(0.13, 0.13, 0.11), `ExtraArm${sfx}3`, c.body, [x, sy - 0.78, 0.03]);
      addClaw(b, `ExtraArm${sfx}3`, x - 0.035, sy - 0.86, 0.07, 0.19, '#d8ccb0', Math.PI + 0.3, 0.1);
      addClaw(b, `ExtraArm${sfx}3`, x + 0.035, sy - 0.86, 0.07, 0.19, '#d8ccb0', Math.PI + 0.3, -0.1);
      addClaw(b, 'Hand' + sfx, side * sx - 0.04, wrY - 0.24, 0.07, 0.2, '#d8ccb0', Math.PI + 0.35, 0.1);
      addClaw(b, 'Hand' + sfx, side * sx + 0.04, wrY - 0.24, 0.07, 0.2, '#d8ccb0', Math.PI + 0.35, -0.1);
    }
    b.add(sph(hr * 0.62, 6, 4), 'Chest', c.body, [r * 0.52, sy + 0.1, 0.06]);
    b.eyePart(sph(0.026, 4, 3), 'Chest', [r * 0.52 - 0.05, sy + 0.13, 0.06 + hr * 0.48]);
    b.eyePart(sph(0.026, 4, 3), 'Chest', [r * 0.52 + 0.05, sy + 0.13, 0.06 + hr * 0.48]);
    b.add(box(0.11, 0.05, 0.09), 'Chest', c.dark, [r * 0.52, sy + 0.04, 0.1]);
    b.add(sph(r * 1.1, 7, 5), 'Spine', c.body, [0, cfg.hipY + th * 0.3, r * 0.5], [0, 0, 0], [1.0, 0.94, 0.72]);
    for (let i = 0; i < 3; i++) {
      b.add(box(r * 0.8, 0.04, 0.05), 'Chest', '#d6ccb2', [-r * 0.55, cfg.hipY + th * (0.72 - i * 0.1), r * 0.42], [0, 0.4, 0]);
      b.add(cone(0.06, 0.22, 4), 'Chest', '#cfc3a8', [-r * 0.2 + i * r * 0.2, cfg.hipY + th * (0.56 + i * 0.1), -r * 0.72], [-1.1, 0, 0]);
    }
    const pus = (x, y, z, s) => b.glowPart(sph(s, 4, 3), 'Spine', [x, y, z]);
    pus(-r * 0.6, cfg.hipY + th * 0.4, r * 0.62, 0.09);
    pus(r * 0.55, cfg.hipY + th * 0.24, r * 0.66, 0.1);
    pus(r * 0.2, cfg.hipY + th * 0.5, r * 0.74, 0.075);
    pus(-r * 0.4, cfg.hipY + th * 0.14, -r * 0.64, 0.09);
    pus(r * 0.5, cfg.hipY + th * 0.34, -r * 0.66, 0.08);
    b.glowPart(sph(0.08, 4, 3), 'Chest', [r * 0.9, sy - 0.12, -r * 0.3]);
    b.add(sph(0.1, 5, 4), 'Chest', c.blood, [-r * 0.3, cfg.hipY + th * 0.64, r * 0.54], [0, 0, 0], [1.1, 1.3, 0.3]);
  } else if (k === 'commander') {
    // Armoured officer: plated breastplate, crested helm, cape, greaves and baton.
    const armor = c.armor || '#4c5660';
    const gold = '#c8a85a';
    b.add(box(r * 1.3, th * 0.54, 0.1), 'Chest', armor, [0, cfg.hipY + th * 0.66, r * 0.6]);
    b.add(box(r * 1.16, 0.14, 0.09), 'Spine', armor, [0, cfg.hipY + th * 0.34, r * 0.62]);
    b.add(box(r * 1.5, 0.08, 0.09), 'Hips', gold, [0, cfg.hipY + 0.13, r * 0.5]);
    b.glowPart(octa(0.075), 'Chest', [0, cfg.hipY + th * 0.72, r * 0.7], [0, 0, Math.PI / 4]);
    for (const side of [-1, 1]) {
      const sfx = side < 0 ? 'L' : 'R';
      b.add(box(r * 1.5, 0.09, 0.1), 'Shoulder' + sfx, armor, [side * (sx + 0.03), sy + 0.07, 0], [0, 0, side * 0.22]);
      b.add(box(0.06, 0.16, 0.34), 'Shoulder' + sfx, gold, [side * (sx + 0.15), sy + 0.1, 0], [0, 0, side * 0.22]);
      b.add(cone(0.045, 0.22, 4), 'Shoulder' + sfx, '#cfc3a8', [side * (sx + 0.1), sy + 0.24, 0], [0, 0, -side * 0.3]);
      b.add(box(0.05, th * 0.44, 0.03), 'Chest', gold, [side * r * 0.36, cfg.hipY + th * 0.64, r * 0.7]);
      b.add(box(0.15, 0.3, 0.07), 'Shin' + sfx, armor, [side * cfg.hipX, kneeY - 0.2, 0.085]);
      b.add(sph(0.085, 5, 4), 'Shin' + sfx, gold, [side * cfg.hipX, kneeY, 0.06], [0, 0, 0], [1, 1, 0.6]);
    }
    b.add(cyl(r * 0.95, r * 1.22, 0.1, 8), 'Chest', gold, [0, cfg.shoulderY + 0.04, 0], [0, 0, 0], [1, 1, 0.9]);
    b.add(sph(hr * 1.1, 7, 5), 'Head', armor, [0, hy + 0.03, 0], [0, 0, 0], [0.98, 0.88, 1.0]);
    b.add(box(hr * 1.45, 0.08, 0.06), 'Head', c.dark, [0, hy + hr * 0.07, hr * 0.86]);
    b.add(cone(0.055, 0.28, 4), 'Head', '#ffd27a', [0, hy + hr * 1.24, -0.02], [-0.1, 0, 0]);
    b.add(box(hr * 0.95, 0.09, 0.08), 'Jaw', armor, [0, cfg.headY - hr * 0.36, hr * 0.62]);
    addCloakPanels(b, K, '#20242c');
    const rodY = wrY - 0.34;
    b.add(cyl(0.028, 0.034, 0.72, 5), 'HandR', c.dark, [sx, rodY, 0.08]);
    b.add(box(0.09, 0.06, 0.09), 'HandR', gold, [sx, rodY + 0.3, 0.08]);
    b.glowPart(sph(0.07, 4, 3), 'HandR', [sx, rodY - 0.4, 0.08]);
  } /* MORE_KINDS */
}

/* KINDS_AND_EXTRAS */

/* ------------------------------------------------------------------ */
/* Baked animation clips                                               */
/* ------------------------------------------------------------------ */
const CLIP_NAMES = ['idle', 'walk', 'run', 'attack', 'roar', 'die'];

function clipDur(kind, clip) {
  const slow = kind === 'heavy' || kind === 'brute' || kind === 'abomination';
  const fast = kind === 'feral' || kind === 'stalker';
  if (clip === 'idle') return 2.8;
  if (clip === 'walk') return slow ? 1.3 : fast ? 0.82 : 1.05;
  if (clip === 'run') return slow ? 0.9 : fast ? 0.5 : 0.66;
  if (clip === 'attack') return slow ? 1.0 : 0.78;
  if (clip === 'roar') return slow ? 1.3 : 1.05;
  return 0.95;
}

function poseFor(K, clip, u) {
  const S = K.shape;
  const k = K.kind;
  const cfg = K.cfg;
  const hunch = S.hunch;
  const rot = {};
  const move = {};
  const a = TAU * u;
  const s = Math.sin(a);
  const s2 = Math.sin(a * 2);
  const set = (bone, x, y = 0, z = 0) => { rot[bone] = [x, y, z]; };
  const hips = (dy, dx = 0, dz = 0) => { move.Hips = [dx, dy, dz]; };
  const armRest = ['abomination', 'brute', 'heavy', 'crawler'].includes(k) ? -0.85 : -1.0;
  const reach = ['crawler', 'abomination'].includes(k) ? 0.16 : 0.1;

  if (clip === 'idle') {
    set('Spine', hunch + 0.04 * Math.sin(a), 0, 0.04 * S.twitch * Math.sin(a * 0.5));
    set('Chest', 0.03 * Math.sin(a + 0.6), 0, 0);
    set('Neck', 0.05, 0, 0);
    set('Head', -0.08 + Math.sin(a * 0.7) * 0.08 * S.twitch, Math.sin(a * 0.5) * 0.14 * S.twitch, Math.sin(a * 1.3) * 0.08 * S.twitch);
    set('Jaw', -(0.22 + 0.14 * Math.max(0, s2)), 0, 0);
    set('UpperArmL', armRest + Math.sin(a) * 0.07, 0, reach);
    set('UpperArmR', armRest + Math.sin(a + 1.3) * 0.07, 0, -reach);
    set('ForeArmL', -0.35 + Math.sin(a * 1.2) * 0.05, 0, 0.06);
    set('ForeArmR', -0.32 + Math.sin(a * 1.1 + 0.8) * 0.05, 0, -0.06);
    set('HandL', -0.15, 0, 0); set('HandR', -0.15, 0, 0);
    set('ThighL', 0.02, 0, 0); set('ThighR', 0.02, 0, 0);
    set('ShinL', 0.06, 0, 0); set('ShinR', 0.06, 0, 0);
    hips(0.012 * s2);
  } else if (clip === 'walk') {
    const sw = 0.55 * (0.75 + 0.25 / Math.max(0.6, S.legLen));
    set('ThighL', -sw * s, 0, 0); set('ThighR', sw * s, 0, 0);
    set('ShinL', Math.max(0, sw * s) * 1.1 + 0.08, 0, 0);
    set('ShinR', Math.max(0, -sw * s) * 1.1 + 0.08, 0, 0);
    set('Spine', hunch + 0.08 + 0.03 * Math.abs(s), 0, 0.06 * S.limp * s);
    set('Chest', 0.04, 0, 0.03 * s);
    set('Head', -0.1 + 0.05 * Math.abs(s), 0.12 * S.twitch * s, 0.05 * s);
    set('Jaw', -(0.3 + 0.15 * Math.max(0, s2)), 0, 0);
    set('UpperArmL', armRest - 0.15 + 0.28 * s, 0, reach);
    set('UpperArmR', armRest - 0.15 - 0.28 * s, 0, -reach);
    set('ForeArmL', -0.38 - 0.12 * Math.abs(s), 0, 0);
    set('ForeArmR', -0.36 - 0.12 * Math.abs(s), 0, 0);
    hips(0.045 * Math.abs(s), 0, 0.02 * s * S.limp);
  } else if (clip === 'run') {
    const sw = 0.85;
    set('ThighL', -sw * s, 0, 0); set('ThighR', sw * s, 0, 0);
    set('ShinL', Math.max(0, sw * s) * 1.25 + 0.1, 0, 0);
    set('ShinR', Math.max(0, -sw * s) * 1.25 + 0.1, 0, 0);
    set('Spine', hunch + 0.25 + 0.05 * Math.abs(s), 0, 0.05 * s);
    set('Chest', 0.08, 0, 0.03 * s);
    set('Head', -0.24, 0.06 * s, 0);
    set('Jaw', -(0.45 + 0.15 * Math.max(0, s2)), 0, 0);
    set('UpperArmL', armRest - 0.3 + 0.42 * s, 0, reach + 0.04);
    set('UpperArmR', armRest - 0.3 - 0.42 * s, 0, -reach - 0.04);
    set('ForeArmL', -0.55, 0, 0); set('ForeArmR', -0.55, 0, 0);
    hips(0.075 * Math.abs(s));
  } else if (clip === 'attack') {
    const raise = Math.sin(Math.PI * Math.min(1, u / 0.55));
    const slam = u > 0.35 ? Math.sin(Math.PI * (u - 0.35) / 0.65) : 0;
    set('Spine', hunch + 0.28 * raise + 0.38 * slam, 0, 0);
    set('Chest', 0.12 * raise + 0.14 * slam, 0, 0);
    set('Head', -0.25 * raise + 0.1 * slam, 0, 0);
    set('Jaw', -(0.5 + 0.4 * raise), 0, 0);
    set('UpperArmL', -1.0 - 1.15 * raise + 0.75 * slam, 0, reach + 0.2 * raise);
    set('UpperArmR', -1.0 - 1.15 * raise + 0.75 * slam, 0, -reach - 0.2 * raise);
    set('ForeArmL', -0.3 - 0.45 * raise + 0.35 * slam, 0, 0);
    set('ForeArmR', -0.3 - 0.45 * raise + 0.35 * slam, 0, 0);
    set('ThighL', -0.2 - 0.3 * slam, 0, 0); set('ThighR', 0.2 + 0.3 * slam, 0, 0);
    set('ShinL', 0.25 + 0.25 * slam, 0, 0); set('ShinR', 0.15, 0, 0);
    hips(-0.04 * raise + 0.03 * slam);
  } else if (clip === 'roar') {
    const swell = Math.sin(Math.PI * Math.min(1, u * 1.4));
    set('Spine', hunch - 0.3 * swell, 0, 0);
    set('Chest', -0.16 * swell, 0, 0);
    set('Head', -0.42 * swell, 0, 0.06 * Math.sin(a * 6));
    set('Jaw', -(0.35 + 0.75 * swell), 0, 0);
    set('UpperArmL', -0.85 - 0.25 * swell, 0, 0.35 + 0.45 * swell);
    set('UpperArmR', -0.85 - 0.25 * swell, 0, -0.35 - 0.45 * swell);
    set('ForeArmL', -0.35 - 0.15 * swell, 0, 0.15);
    set('ForeArmR', -0.35 - 0.15 * swell, 0, -0.15);
    set('ThighL', 0.1, 0, 0); set('ThighR', 0.1, 0, 0);
    hips(0.03 * swell, 0.012 * Math.sin(a * 8));
  } else {
    // die: torso pitches forward and drops to the floor.
    const f = u * u;
    set('Hips', 1.42 * f, 0, 0.14 * f);
    set('Spine', hunch + 0.35 * f, 0, 0.1 * f);
    set('Chest', 0.12 * f, 0, 0);
    set('Head', 0.25 * f, 0.25 * f, 0);
    set('Jaw', -(0.5 + 0.3 * f), 0, 0);
    set('UpperArmL', -0.6 + 0.9 * f, 0, 0.35 + 0.4 * f);
    set('ForeArmL', -0.3 + 0.35 * f, 0, 0);
    set('UpperArmR', -0.55, 0, -0.35 - 0.4 * f);
    set('ThighL', 0.25 * f, 0, 0); set('ThighR', -0.2 * f, 0, 0);
    set('ShinL', 0.35 * f, 0, 0); set('ShinR', 0.45 * f, 0, 0);
    hips(-cfg.hipY * 0.52 * f);
  }

  if (k === 'crawler') {
    const low = -(cfg.hipY - 0.28);
    if (clip !== 'die') {
      set('Spine', 1.32 + 0.05 * s2, 0, 0.05 * s);
      set('Chest', 0.06, 0, 0);
      set('Neck', -0.2, 0, 0);
      set('Head', -0.95 + 0.08 * s2, 0.2 * s, 0);
      set('Jaw', -(0.4 + 0.25 * Math.max(0, s2)), 0, 0);
      const pull = clip === 'walk' || clip === 'run' ? 0.5 : 0.12;
      set('ThighL', 0.35, 0, 0); set('ThighR', 0.28, 0, 0);
      set('ShinL', 0.55, 0, 0); set('ShinR', 0.4, 0, 0);
      set('UpperArmL', -1.7 + s * pull, 0, 0.32);
      set('UpperArmR', -1.7 - s * pull, 0, -0.32);
      set('ForeArmL', -0.35 + Math.max(0, s) * 0.35, 0, 0);
      set('ForeArmR', -0.35 + Math.max(0, -s) * 0.35, 0, 0);
      if (clip === 'attack') {
        const slam = Math.sin(Math.PI * u);
        set('UpperArmL', -1.7 - 0.5 * slam, 0, 0.4);
        set('UpperArmR', -1.7 - 0.5 * slam, 0, -0.4);
      }
      if (clip === 'roar') { set('Head', -1.2, 0, 0); set('Jaw', -0.9, 0, 0); }
      hips(low + (clip === 'idle' ? 0 : 0.02 * Math.abs(s)), 0, clip === 'walk' || clip === 'run' ? 0.02 * s : 0);
    } else {
      hips(low - cfg.hipY * 0.18 * u * u);
    }
  }

  if (K.opt.cloak || k === 'cursed' || k === 'commander') {
    const base = clip === 'run' ? 0.35 : clip === 'walk' ? 0.18 : clip === 'roar' ? 0.32 : 0.08;
    const amp = clip === 'idle' ? 0.05 : 0.12;
    set('Cloak1', base + amp * Math.sin(a), 0, amp * 0.6 * Math.sin(a * 0.7));
    set('Cloak2', base * 0.8 + amp * Math.sin(a - 0.6), 0, 0);
    set('Cloak3', base * 0.6 + amp * Math.sin(a - 1.2), 0, 0);
  }
  if (k === 'abomination') {
    for (const side of ['L', 'R']) {
      const ph = side === 'R' ? 1.5 : 0;
      set(`ExtraArm${side}1`, -0.9 + 0.35 * Math.sin(a * 1.6 + ph) - (clip === 'roar' ? 0.25 : 0), 0, side === 'L' ? 0.3 : -0.3);
      set(`ExtraArm${side}2`, -0.45 - 0.25 * Math.abs(Math.sin(a * 1.6)), 0, 0);
      set(`ExtraArm${side}3`, -0.2, 0, 0);
    }
  }
  return { rot, move };
}

function addClips(doc, model, buffer) {
  const { rig, prefix, K } = model;
  for (const clip of CLIP_NAMES) {
    const duration = clipDur(K.kind, clip);
    const anim = doc.createAnimation(clip);
    const steps = clip === 'idle' ? 13 : 15;
    const times = new Float32Array(steps);
    for (let i = 0; i < steps; i++) times[i] = +((duration * i) / (steps - 1)).toFixed(4);
    const input = doc.createAccessor(`${prefix}_${clip}_time`).setType('SCALAR').setArray(times).setBuffer(buffer);
    const samples = [];
    for (let i = 0; i < steps; i++) samples.push(poseFor(K, clip, i / (steps - 1)));
    const rotBones = new Set();
    for (const sample of samples) for (const name of Object.keys(sample.rot)) rotBones.add(name);
    for (const bone of rotBones) {
      const node = rig.node(bone);
      if (!node) throw new Error(`${prefix}: unknown animated bone ${bone}`);
      const out = new Float32Array(steps * 4);
      const e = new THREE.Euler();
      const q = new THREE.Quaternion();
      for (let i = 0; i < steps; i++) {
        const r = samples[i].rot[bone] || [0, 0, 0];
        q.setFromEuler(e.set(r[0], r[1], r[2], 'XYZ'));
        out[i * 4] = q.x; out[i * 4 + 1] = q.y; out[i * 4 + 2] = q.z; out[i * 4 + 3] = q.w;
      }
      const output = doc.createAccessor(`${prefix}_${clip}_${bone}_rot`).setType('VEC4').setArray(out).setBuffer(buffer);
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
      anim.addSampler(sampler);
      anim.addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(sampler));
    }
    const hipsNode = rig.node('Hips');
    const rest = rig.world.get('Hips');
    const out = new Float32Array(steps * 3);
    for (let i = 0; i < steps; i++) {
      const m = samples[i].move.Hips || [0, 0, 0];
      out[i * 3] = rest[0] + m[0];
      out[i * 3 + 1] = rest[1] + m[1];
      out[i * 3 + 2] = rest[2] + m[2];
    }
    const output = doc.createAccessor(`${prefix}_${clip}_Hips_pos`).setType('VEC3').setArray(out).setBuffer(buffer);
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
    anim.addSampler(sampler);
    anim.addChannel(doc.createAnimationChannel().setTargetNode(hipsNode).setTargetPath('translation').setSampler(sampler));
  }
}

/* ------------------------------------------------------------------ */
/* GLB assembly                                                        */
/* ------------------------------------------------------------------ */
function vec3Accessor(doc, buffer, name, data) {
  return doc.createAccessor(name).setType('VEC3').setArray(new Float32Array(data)).setBuffer(buffer);
}

function buildPrimitive(doc, buffer, name, part, material, withColor) {
  const prim = doc.createPrimitive().setMaterial(material);
  prim.setAttribute('POSITION', vec3Accessor(doc, buffer, `${name}_pos`, part.pos));
  prim.setAttribute('NORMAL', vec3Accessor(doc, buffer, `${name}_nor`, part.nor));
  if (withColor) prim.setAttribute('COLOR_0', vec3Accessor(doc, buffer, `${name}_col`, part.col));
  const joints = new Uint16Array(part.joint.length * 4);
  const weights = new Float32Array(part.joint.length * 4);
  for (let i = 0; i < part.joint.length; i++) {
    joints[i * 4] = part.joint[i];
    weights[i * 4] = 1;
  }
  prim.setAttribute('JOINTS_0', doc.createAccessor(`${name}_joints`).setType('VEC4').setArray(joints).setBuffer(buffer));
  prim.setAttribute('WEIGHTS_0', doc.createAccessor(`${name}_weights`).setType('VEC4').setArray(weights).setBuffer(buffer));
  prim.setIndices(doc.createAccessor(`${name}_idx`).setType('SCALAR').setArray(new Uint16Array(part.idx)).setBuffer(buffer));
  return prim;
}

function emissiveMat(doc, name, hex, strength) {
  const c = new THREE.Color(hex);
  return doc.createMaterial(name)
    .setBaseColorFactor([c.r, c.g, c.b, 1])
    .setEmissiveFactor([c.r * strength, c.g * strength, c.b * strength])
    .setMetallicFactor(0)
    .setRoughnessFactor(0.5);
}

async function finishModel(kind) {
  const def = KINDS[kind];
  const K = { kind, shape: def.shape, colors: def.colors, opt: def.opt };
  const { cfg, extras } = makeConfig(kind);
  K.cfg = cfg;
  const prefix = `Zom_${kind}`;
  const rig = createRig(prefix, cfg, extras);
  const builder = new Builder(rig);
  baseBody(builder, K);
  addKindExtras(builder, K);

  const doc = new Document();
  doc.getRoot().getAsset().generator = 'Haunte Hall enemy model builder';
  doc.getRoot().getAsset().copyright = 'CC0 1.0 Universal - original Haunte Hall asset';
  const buffer = doc.createBuffer(`${prefix}_buffer`);
  const armature = attachRig(doc, rig);
  const scene = doc.createScene(`${prefix}_scene`);
  const skin = doc.createSkin(`${prefix}_Rig`);
  const ibms = new Float32Array(rig.order.length * 16);
  rig.order.forEach((name, i) => {
    const [x, y, z] = rig.world.get(name);
    ibms.set(new THREE.Matrix4().makeTranslation(-x, -y, -z).elements, i * 16);
    skin.addJoint(rig.node(name));
  });
  skin.setSkeleton(rig.node('Hips'));
  skin.setInverseBindMatrices(doc.createAccessor(`${prefix}_ibm`).setType('MAT4').setArray(ibms).setBuffer(buffer));
  const bodyMat = doc.createMaterial(`${prefix}_body`)
    .setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0.05).setRoughnessFactor(0.85);
  const prims = [buildPrimitive(doc, buffer, `${prefix}_body`, builder.body, bodyMat, true)];
  if (builder.glow.pos.length) {
    prims.push(buildPrimitive(doc, buffer, `${prefix}_glow`, builder.glow, emissiveMat(doc, `${prefix}_glowmat`, K.colors.glow, 0.9), false));
  }
  if (builder.eye.pos.length) {
    prims.push(buildPrimitive(doc, buffer, `${prefix}_eyes`, builder.eye, emissiveMat(doc, `${prefix}_eyemat`, K.colors.eyes, 0.95), false));
  }
  const mesh = doc.createMesh(`${prefix}_mesh`);
  for (const p of prims) mesh.addPrimitive(p);
  const meshNode = doc.createNode(`${prefix}_mesh`).setMesh(mesh).setSkin(skin);
  scene.addChild(armature);
  scene.addChild(meshNode);
  doc.getRoot().setDefaultScene(scene);
  addClips(doc, { rig, prefix, K }, buffer);

  const outPath = join(OUT_DIR, `zombie_${kind}.glb`);
  const bytes = await io.writeBinary(doc);
  writeFileSync(outPath, bytes);
  const tris = (builder.body.idx.length + builder.glow.idx.length + builder.eye.idx.length) / 3;
  const ys = builder.body.pos.filter((_, i) => i % 3 === 1);
  console.log(`${kind.padEnd(11)} ${((bytes.length) / 1024).toFixed(0).padStart(4)} KB  ${String(tris).padStart(5)} tris  ${rig.order.length} joints  height ${Math.max(...ys).toFixed(2)} m`);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const kind of Object.keys(KINDS)) await finishModel(kind);
console.log('Done:', Object.keys(KINDS).length, 'zombie models in', OUT_DIR);
