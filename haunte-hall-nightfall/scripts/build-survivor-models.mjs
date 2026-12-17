/**
 * Build original low-poly skinned survivor models for Shawn, Tiff, Jess and Wayne.
 *
 * Output: public/assets/models/characters/survivor_<id>.glb
 * Each figure is an original mesh and rig made for Haunte Hall (CC0 1.0):
 * one skinned mesh (vertex colours + optional emissive accent primitive),
 * position/normal/joints/weights, a bespoke joint chain and four clips:
 * idle, walk, run and grasp.
 *
 * Run: node scripts/build-survivor-models.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../public/assets/models/characters');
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

class Builder {
  constructor(rig) {
    this.rig = rig;
    this.body = { pos: [], nor: [], col: [], joint: [], idx: [] };
    this.glow = { pos: [], nor: [], joint: [], idx: [] };
  }

  _push(target, geometry, joint, colorHex, pos, rot, scale) {
    const jointIndex = this.rig.jointIndex(joint);
    if (jointIndex === undefined) throw new Error(`Unknown joint ${joint}`);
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
}

/* ------------------------------------------------------------------ */
/* Rig helpers                                                         */
/* ------------------------------------------------------------------ */
function createRig(prefix, cfg, extras = []) {
  const defs = [
    ['Hips', null, [0, cfg.hipY, 0]],
    ['Spine', 'Hips', [0, cfg.hipY + 0.10, 0]],
    ['Chest', 'Spine', [0, cfg.hipY + 0.28, 0]],
    ['Neck', 'Chest', [0, cfg.shoulderY + 0.08, 0]],
    ['Head', 'Neck', [0, cfg.headY, 0]],
    ['ShoulderL', 'Chest', [-cfg.shoulderX * 0.55, cfg.shoulderY + 0.03, 0]],
    ['UpperArmL', 'ShoulderL', [-cfg.shoulderX, cfg.shoulderY, 0]],
    ['ForeArmL', 'UpperArmL', [-cfg.shoulderX, cfg.shoulderY - cfg.upperArm, 0]],
    ['HandL', 'ForeArmL', [-cfg.shoulderX, cfg.shoulderY - cfg.upperArm - cfg.forearm, 0]],
    ['ShoulderR', 'Chest', [cfg.shoulderX * 0.55, cfg.shoulderY + 0.03, 0]],
    ['UpperArmR', 'ShoulderR', [cfg.shoulderX, cfg.shoulderY, 0]],
    ['ForeArmR', 'UpperArmR', [cfg.shoulderX, cfg.shoulderY - cfg.upperArm, 0]],
    ['HandR', 'ForeArmR', [cfg.shoulderX, cfg.shoulderY - cfg.upperArm - cfg.forearm, 0]],
    ['ThighL', 'Hips', [-cfg.hipX, cfg.hipY - 0.02, 0]],
    ['ShinL', 'ThighL', [-cfg.hipX, cfg.hipY - 0.02 - cfg.thighLen, 0]],
    ['FootL', 'ShinL', [-cfg.hipX, cfg.ankleY, 0]],
    ['ToeL', 'FootL', [-cfg.hipX, cfg.ankleY - 0.05, 0.09]],
    ['ThighR', 'Hips', [cfg.hipX, cfg.hipY - 0.02, 0]],
    ['ShinR', 'ThighR', [cfg.hipX, cfg.hipY - 0.02 - cfg.thighLen, 0]],
    ['FootR', 'ShinR', [cfg.hipX, cfg.ankleY, 0]],
    ['ToeR', 'FootR', [cfg.hipX, cfg.ankleY - 0.05, 0.09]],
    ...extras.map((e) => [e.name, e.parent, e.pos])
  ];
  const world = new Map(defs.map(([name, , pos]) => [name, pos]));
  const nodes = new Map();
  for (const [name] of defs) nodes.set(name, null);
  const rig = {
    prefix,
    cfg,
    defs,
    world,
    nodes,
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

/* ------------------------------------------------------------------ */
/* Shared body parts                                                   */
/* ------------------------------------------------------------------ */
function addLeg(b, cfg, C, side, opts = {}) {
  const sfx = side < 0 ? 'L' : 'R';
  const hipJointY = cfg.hipY - 0.02;
  const kneeY = hipJointY - cfg.thighLen;
  const ts = opts.thighScale || 1;
  const thighH = cfg.thighLen + 0.07;
  const thighY = hipJointY + 0.015 - thighH / 2;
  b.add(cyl(cfg.thighR * 1.04 * ts, cfg.thighR * 0.88 * ts, thighH, 6), 'Thigh' + sfx,
    opts.thighColor || C.pants, [side * cfg.hipX, thighY, 0]);
  b.add(sph(cfg.thighR * 0.94 * ts, 6, 4), 'Shin' + sfx,
    opts.kneeColor || C.pants, [side * cfg.hipX, kneeY, 0]);
  const shinTop = kneeY + 0.02;
  const shinBottom = cfg.ankleY - 0.03;
  const shinH = shinTop - shinBottom;
  b.add(cyl(cfg.shinR * 1.02, cfg.shinR * 0.94, shinH, 6), 'Shin' + sfx,
    opts.shinColor || C.pants, [side * cfg.hipX, (shinTop + shinBottom) / 2, 0]);
  // boot shaft and cuff
  b.add(cyl(cfg.shinR * 1.14, cfg.shinR * 1.2, 0.24, 6), 'Shin' + sfx,
    opts.bootColor || C.boot, [side * cfg.hipX, cfg.ankleY + 0.09, 0]);
  b.add(cyl(cfg.shinR * 1.28, cfg.shinR * 1.28, 0.05, 6), 'Shin' + sfx,
    opts.cuffColor || C.bootDark, [side * cfg.hipX, cfg.ankleY + 0.215, 0]);
  // foot and toe
  b.add(box(0.14, 0.105, 0.26), 'Foot' + sfx, opts.bootColor || C.boot,
    [side * cfg.hipX, 0.0525, 0.055]);
  b.add(box(0.15, 0.09, 0.09), 'Toe' + sfx, opts.toeColor || C.bootDark,
    [side * cfg.hipX, 0.045, 0.16]);
}

function addHeadBase(b, cfg, C, opts = {}) {
  const h = cfg.headR;
  const sx = opts.headScaleX ?? 0.95;
  const sy = opts.headScaleY ?? 1.08;
  b.add(cyl(0.055, opts.neckR ?? 0.07, 0.12, 6), 'Neck', C.skin, [0, cfg.shoulderY + 0.105, 0]);
  b.add(sph(h, 7, 5), 'Head', C.skin, [0, cfg.headY, 0.01], [0, 0, 0], [sx, sy, 0.95]);
  b.add(box(h * 1.12 * sx, h * 0.6, h * 0.9), 'Head', C.skin, [0, cfg.headY - h * 0.54, 0.035]);
  b.add(box(0.045, 0.072, 0.06), 'Head', C.skin, [0, cfg.headY - 0.005, h * 0.94]);
  for (const side of [-1, 1]) {
    b.add(box(0.035, 0.075, 0.05), 'Head', C.skin, [side * h * 0.96, cfg.headY + 0.005, 0.01]);
    b.add(box(0.05, 0.03, 0.022), 'Head', C.cream, [side * 0.055, cfg.headY + 0.03, h * 0.86]);
    b.add(box(0.024, 0.028, 0.022), 'Head', C.dark, [side * 0.05, cfg.headY + 0.03, h * 0.86 + 0.015]);
    b.add(box(0.072, 0.022, 0.03), 'Head', C.hair, [side * 0.058, cfg.headY + 0.078, h * 0.86 + 0.004], [0, 0, side * 0.16]);
  }
  b.add(box(0.09, 0.018, 0.025), 'Head', C.mouth, [0, cfg.headY - h * 0.55, h * 0.88]);
  b.add(sph(h * 1.04, 7, 4), 'Head', C.hair, [0, cfg.headY + 0.045, -0.025], [0, 0, 0], [0.96, 0.78, 0.96]);
  b.add(box(h * 1.45, 0.055, 0.06), 'Head', C.hair, [0, cfg.headY + 0.125, h * 0.62]);
}

function addTorsoCore(b, cfg, C, opts = {}) {
  const r = cfg.torsoR;
  const torsoZ = opts.torsoZ ?? 0.78;
  b.add(box(r * 1.48, 0.17, r * 1.15), 'Hips', opts.pants || C.pants, [0, cfg.hipY + 0.01, 0]);
  b.add(cyl(r * 0.94, r * 1.02, 0.28, 7), 'Spine', opts.shirt || C.shirt,
    [0, cfg.hipY + 0.16, 0], [0, 0, 0], [1, 1, torsoZ]);
  b.add(sph(r * 0.96, 7, 4), 'Spine', opts.shirt || C.shirt,
    [0, cfg.hipY + 0.26, 0], [0, 0, 0], [1, 0.62, torsoZ]);
  const chestBottom = cfg.hipY + 0.26;
  const chestTop = cfg.shoulderY + 0.02;
  const chestH = chestTop - chestBottom;
  b.add(cyl(r * 1.1, r * 0.98, chestH, 7), 'Chest', opts.shirt || C.shirt,
    [0, (chestTop + chestBottom) / 2, 0], [0, 0, 0], [1, 1, torsoZ]);
  b.add(box(cfg.shoulderX * 2 + 0.05, 0.11, r * 1.15), 'Chest', opts.shirt || C.shirt,
    [0, cfg.shoulderY - 0.01, 0]);
}

function addArm(b, cfg, C, side, opts = {}) {
  const sfx = side < 0 ? 'L' : 'R';
  const shoulderY = cfg.shoulderY;
  const elbowY = shoulderY - cfg.upperArm;
  const wristY = elbowY - cfg.forearm;
  const x = side * cfg.shoulderX;
  const armR = cfg.armR * (opts.armScale || 1);
  b.add(sph(armR * 1.5, 6, 4), 'Shoulder' + sfx, opts.shoulderColor || C.shirt, [x, shoulderY, 0]);
  b.add(cyl(armR, armR * 0.88, cfg.upperArm + 0.02, 6), 'UpperArm' + sfx,
    opts.upperColor || C.shirt, [x, shoulderY - cfg.upperArm / 2, 0]);
  b.add(sph(armR * 0.95, 6, 4), 'ForeArm' + sfx, opts.elbowColor || opts.upperColor || C.shirt, [x, elbowY, 0]);
  b.add(cyl(cfg.forearmR * 1.08 * (opts.armScale || 1), cfg.forearmR * 0.88 * (opts.armScale || 1), cfg.forearm + 0.02, 6),
    'ForeArm' + sfx, opts.foreColor || opts.upperColor || C.shirt, [x, elbowY - cfg.forearm / 2, 0]);
  b.add(box(0.085, 0.12, 0.085), 'Hand' + sfx, opts.handColor || C.skin, [x, wristY - 0.055, 0]);
  return { x, shoulderY, elbowY, wristY };
}

/* ------------------------------------------------------------------ */
/* Character geometry                                                  */
/* ------------------------------------------------------------------ */
function buildShawn(doc) {
  const C = {
    skin: '#b98763', hair: '#2e2119', shirt: '#3b4a5c', shirtDark: '#2b3748',
    vest: '#6b5737', pants: '#242a33', boot: '#2b2118', bootDark: '#1d1610',
    leather: '#4a3422', trim: '#f0c96a', cream: '#e4dcc8', dark: '#15141a', mouth: '#4a2a22'
  };
  const cfg = {
    hipY: 0.96, shoulderY: 1.44, headY: 1.66, shoulderX: 0.235, hipX: 0.115,
    upperArm: 0.30, forearm: 0.27, thighLen: 0.405, ankleY: 0.10, torsoR: 0.19,
    headR: 0.155, thighR: 0.082, shinR: 0.064, armR: 0.062, forearmR: 0.052
  };
  const rig = createRig('Shawn', cfg, [
    { name: 'CoatL', parent: 'Hips', pos: [-0.145, cfg.hipY - 0.01, -0.10] },
    { name: 'CoatR', parent: 'Hips', pos: [0.145, cfg.hipY - 0.01, -0.10] },
    { name: 'Satchel', parent: 'Hips', pos: [0.25, cfg.hipY + 0.02, -0.06] }
  ]);
  const b = new Builder(rig);
  const h = cfg.headR;
  const tz = cfg.torsoR * 0.78;

  // Legs: dark trousers and leather boots with gold buckles.
  for (const side of [-1, 1]) {
    addLeg(b, cfg, C, side, { thighColor: C.pants, shinColor: C.pants, bootColor: C.boot, cuffColor: C.leather });
    b.add(box(0.06, 0.035, 0.025), 'Shin' + (side < 0 ? 'L' : 'R'), C.trim,
      [side * cfg.hipX, cfg.ankleY + 0.10, cfg.shinR * 1.15 + 0.015]);
  }

  // Coat body, waistcoat, lapels, belt and cravat.
  addTorsoCore(b, cfg, C);
  b.add(box(0.13, 0.34, 0.03), 'Chest', C.vest, [0, cfg.hipY + 0.37, tz + 0.015]);
  for (const y of [cfg.hipY + 0.46, cfg.hipY + 0.38, cfg.hipY + 0.30]) {
    b.add(box(0.028, 0.028, 0.02), 'Chest', C.trim, [0, y, tz + 0.035]);
  }
  for (const side of [-1, 1]) {
    b.add(box(0.085, 0.40, 0.035), 'Chest', C.shirtDark,
      [side * 0.088, cfg.hipY + 0.38, tz + 0.02], [0, 0, side * 0.20]);
    b.add(box(0.075, 0.13, 0.055), 'Chest', C.shirtDark,
      [side * 0.075, cfg.shoulderY + 0.10, 0.055], [0, 0, side * 0.32]);
  }
  b.add(box(0.26, 0.10, 0.05), 'Chest', C.shirtDark, [0, cfg.shoulderY + 0.10, -0.08]);
  b.add(cyl(cfg.torsoR * 1.02, cfg.torsoR * 1.02, 0.065, 7), 'Spine', C.leather,
    [0, cfg.hipY + 0.10, 0], [0, 0, 0], [1, 1, 0.78]);
  b.glowPart(box(0.085, 0.085, 0.03), 'Spine', [0, cfg.hipY + 0.10, tz + 0.035]);
  b.add(box(0.075, 0.11, 0.055), 'Chest', C.trim, [0, cfg.shoulderY + 0.065, 0.135], [0.1, 0, 0]);
  b.add(sph(0.035, 5, 4), 'Chest', C.trim, [0, cfg.shoulderY + 0.085, 0.155]);

  // Split coat tails, weighted to CoatL / CoatR so they swing while moving.
  for (const side of [-1, 1]) {
    const joint = side < 0 ? 'CoatL' : 'CoatR';
    b.add(box(0.19, 0.64, 0.06), joint, C.shirt,
      [side * 0.145, cfg.hipY - 0.32, -0.14], [0.10, 0, 0]);
    b.add(box(0.195, 0.045, 0.065), joint, C.trim,
      [side * 0.145, cfg.hipY - 0.625, -0.175], [0.10, 0, 0]);
    b.add(box(0.04, 0.60, 0.065), joint, C.shirtDark,
      [side * 0.225, cfg.hipY - 0.32, -0.14], [0.10, 0, 0]);
  }

  // Arms, cuffs and a ledger book in the right hand.
  for (const side of [-1, 1]) {
    const j = addArm(b, cfg, C, side, { shoulderColor: C.shirt, upperColor: C.shirt, foreColor: C.shirt });
    const sfx = side < 0 ? 'L' : 'R';
    b.add(cyl(cfg.forearmR * 1.2, cfg.forearmR * 1.2, 0.04, 6), 'ForeArm' + sfx, C.trim,
      [j.x, j.wristY + 0.035, 0]);
  }
  b.add(box(0.15, 0.04, 0.12), 'HandR', C.leather, [cfg.shoulderX, 0.735, 0.065], [0.55, 0, 0]);
  b.add(box(0.135, 0.03, 0.105), 'HandR', C.cream, [cfg.shoulderX, 0.752, 0.068], [0.55, 0, 0]);
  b.add(box(0.145, 0.015, 0.03), 'HandR', C.trim, [cfg.shoulderX, 0.757, 0.12], [0.55, 0, 0]);

  // Satchel on the right rear hip with strap across the chest.
  b.add(box(0.17, 0.20, 0.11), 'Satchel', C.leather, [0.27, cfg.hipY + 0.01, -0.08], [0, 0.15, -0.05]);
  b.add(box(0.175, 0.08, 0.115), 'Satchel', C.bootDark, [0.27, cfg.hipY + 0.075, -0.08], [0, 0.15, -0.05]);
  b.glowPart(box(0.045, 0.05, 0.025), 'Satchel', [0.275, cfg.hipY + 0.055, -0.015], [0, 0.15, 0]);
  b.add(box(0.048, 0.58, 0.03), 'Chest', C.leather, [0.025, cfg.hipY + 0.38, tz + 0.01], [0, 0, 0.78]);

  // Head, moustache and wide-brim broker hat.
  addHeadBase(b, cfg, C);
  for (const side of [-1, 1]) {
    b.add(box(0.078, 0.03, 0.038), 'Head', C.hair, [side * 0.045, cfg.headY - 0.052, h * 0.91], [0, 0, side * 0.22]);
  }
  b.add(cyl(0.275, 0.295, 0.032, 8), 'Head', C.shirtDark, [0, cfg.headY + 0.135, -0.01]);
  b.add(cyl(0.155, 0.178, 0.15, 7), 'Head', C.shirtDark, [0, cfg.headY + 0.22, -0.01]);
  b.add(cyl(0.181, 0.181, 0.04, 7), 'Head', C.trim, [0, cfg.headY + 0.168, -0.01]);
  b.add(cone(0.034, 0.26, 4), 'Head', C.trim, [0.20, cfg.headY + 0.25, -0.02], [0, 0, -0.55]);
  b.add(box(0.07, 0.065, 0.025), 'Head', C.trim, [0, cfg.headY + 0.14, 0.09]);
  return { doc, rig, builder: b, prefix: 'Shawn', glow: C.trim };
}

function buildTiff(doc) {
  const C = {
    skin: '#d7a98a', skinDark: '#b98a6f', hair: '#5a2e2a', shirt: '#5a2f38',
    shirtDark: '#41222a', accent: '#ff7a5c', wrap: '#d9c7a8', pants: '#26242b',
    boot: '#33251d', bootDark: '#211611', leather: '#2e2219', metal: '#7a7d82',
    cream: '#e4dcc8', dark: '#15141a', mouth: '#4a2a22'
  };
  const cfg = {
    hipY: 0.92, shoulderY: 1.40, headY: 1.60, shoulderX: 0.29, hipX: 0.13,
    upperArm: 0.29, forearm: 0.26, thighLen: 0.385, ankleY: 0.10, torsoR: 0.235,
    headR: 0.155, thighR: 0.098, shinR: 0.078, armR: 0.085, forearmR: 0.072
  };
  const wristY = cfg.shoulderY - cfg.upperArm - cfg.forearm;
  const rig = createRig('Tiff', cfg, [
    { name: 'Ponytail1', parent: 'Head', pos: [0, cfg.headY + 0.08, -0.15] },
    { name: 'Ponytail2', parent: 'Ponytail1', pos: [0, cfg.headY - 0.12, -0.34] },
    { name: 'FistL', parent: 'HandL', pos: [-cfg.shoulderX, wristY - 0.04, 0.02] },
    { name: 'FistR', parent: 'HandR', pos: [cfg.shoulderX, wristY - 0.04, 0.02] }
  ]);
  const b = new Builder(rig);
  const tz = cfg.torsoR * 0.78;

  // Wide stance, thick trousers, wrapped knees and steel-toed boots.
  for (const side of [-1, 1]) {
    const sfx = side < 0 ? 'L' : 'R';
    addLeg(b, cfg, C, side, { thighColor: C.pants, shinColor: C.pants, bootColor: C.boot, cuffColor: C.wrap, toeColor: C.metal });
    b.add(cyl(cfg.thighR * 0.98, cfg.thighR * 0.98, 0.07, 6), 'Thigh' + sfx, C.leather,
      [side * cfg.hipX, cfg.hipY - 0.02 - cfg.thighLen + 0.09, 0]);
    b.add(box(0.11, 0.035, 0.03), 'Shin' + sfx, C.accent, [side * cfg.hipX, cfg.ankleY + 0.10, cfg.shinR * 1.18]);
  }

  // Broad crimson wrap top with crossing bandages and a wide belt.
  addTorsoCore(b, cfg, C, { shirt: C.shirt, pants: C.pants, torsoZ: 0.80 });
  b.add(box(0.075, 0.46, 0.03), 'Chest', C.wrap, [0.01, cfg.hipY + 0.36, tz + 0.02], [0, 0, 0.72]);
  b.add(box(0.075, 0.46, 0.03), 'Chest', C.shirtDark, [-0.01, cfg.hipY + 0.36, tz + 0.03], [0, 0, -0.72]);
  b.add(box(0.09, 0.16, 0.035), 'Chest', C.accent, [0, cfg.hipY + 0.29, tz + 0.05], [0, 0, 0.78]);
  b.add(cyl(cfg.torsoR * 1.02, cfg.torsoR * 1.02, 0.11, 7), 'Spine', C.leather,
    [0, cfg.hipY + 0.10, 0], [0, 0, 0], [1, 1, 0.80]);
  b.add(box(0.14, 0.13, 0.035), 'Spine', C.metal, [0, cfg.hipY + 0.10, tz + 0.04]);
  b.add(box(0.075, 0.07, 0.03), 'Spine', C.accent, [0, cfg.hipY + 0.10, tz + 0.06]);

  // Bare muscular arms, bandage wraps and big knuckle guards.
  for (const side of [-1, 1]) {
    const sfx = side < 0 ? 'L' : 'R';
    const j = addArm(b, cfg, C, side, {
      shoulderColor: C.skin, upperColor: C.skin, foreColor: C.wrap, elbowColor: C.wrap,
      handColor: C.skin, armScale: 1.04
    });
    b.add(cyl(cfg.armR * 1.32, cfg.armR * 1.24, 0.055, 6), 'Shoulder' + sfx, C.shirtDark,
      [j.x, j.shoulderY + 0.01, 0]);
    b.add(cyl(cfg.armR * 1.04, cfg.armR * 1.02, 0.07, 6), 'UpperArm' + sfx, C.wrap,
      [j.x, j.shoulderY - cfg.upperArm * 0.58, 0]);
    for (const f of [0.30, 0.54]) {
      b.add(cyl(cfg.forearmR * 1.16, cfg.forearmR * 1.16, 0.04, 6), 'ForeArm' + sfx, C.leather,
        [j.x, j.elbowY - cfg.forearm * f, 0]);
    }
    b.add(box(0.13, 0.14, 0.125), 'Hand' + sfx, C.skin, [j.x, j.wristY - 0.07, 0.005]);
    b.add(box(0.135, 0.06, 0.075), 'Fist' + sfx, C.metal, [j.x, j.wristY - 0.08, 0.062]);
    b.add(box(0.14, 0.032, 0.085), 'Fist' + sfx, C.accent, [j.x, j.wristY - 0.03, 0.055]);
    b.add(box(0.10, 0.05, 0.035), 'Fist' + sfx, C.leather, [j.x, j.wristY - 0.11, 0.075]);
  }

  // Head, headband and two-bone ponytail.
  addHeadBase(b, cfg, C);
  b.add(cyl(0.17, 0.17, 0.05, 8), 'Head', C.accent, [0, cfg.headY + 0.075, 0.0], [0.06, 0, 0]);
  b.add(box(0.19, 0.11, 0.10), 'Head', C.hair, [0, cfg.headY + 0.02, -0.145]);
  b.add(cyl(0.066, 0.05, 0.34, 6), 'Ponytail1', C.hair,
    [0, cfg.headY - 0.02, -0.26], [0.75, 0, 0]);
  b.add(cyl(0.074, 0.074, 0.04, 6), 'Ponytail1', C.accent,
    [0, cfg.headY + 0.09, -0.17], [0.75, 0, 0]);
  b.add(cyl(0.052, 0.016, 0.30, 6), 'Ponytail2', C.hair,
    [0, cfg.headY - 0.28, -0.43], [0.35, 0, 0]);
  // Small cheek scar and chin mark.
  b.add(box(0.016, 0.075, 0.02), 'Head', C.skinDark, [0.075, cfg.headY - 0.025, cfg.headR * 0.86], [0, 0, 0.3]);
  return { doc, rig, builder: b, prefix: 'Tiff', glow: C.accent };
}

function buildJess(doc) {
  const C = {
    skin: '#c28f6d', hair: '#1f1a18', shirt: '#324b45', shirtDark: '#253a36',
    accent: '#6fd6e8', pants: '#26302e', boot: '#2f2a24', bootDark: '#1d1916',
    leather: '#3b2c20', metal: '#7e8f96', metalDark: '#586870', cream: '#e4dcc8',
    dark: '#15141a', mouth: '#4a2a22'
  };
  const cfg = {
    hipY: 0.93, shoulderY: 1.40, headY: 1.61, shoulderX: 0.245, hipX: 0.12,
    upperArm: 0.29, forearm: 0.26, thighLen: 0.39, ankleY: 0.10, torsoR: 0.20,
    headR: 0.152, thighR: 0.085, shinR: 0.068, armR: 0.066, forearmR: 0.056
  };
  const wristY = cfg.shoulderY - cfg.upperArm - cfg.forearm;
  const rig = createRig('Jess', cfg, [
    { name: 'PauldronL', parent: 'Chest', pos: [-(cfg.shoulderX + 0.02), cfg.shoulderY + 0.06, 0] },
    { name: 'PauldronR', parent: 'Chest', pos: [cfg.shoulderX + 0.02, cfg.shoulderY + 0.06, 0] },
    { name: 'Shield', parent: 'ForeArmL', pos: [-cfg.shoulderX, cfg.shoulderY - cfg.upperArm - cfg.forearm * 0.55, 0.08] }
  ]);
  const b = new Builder(rig);
  const tz = cfg.torsoR * 0.8;

  // Legs: dark trousers, metal greaves and knee cops.
  for (const side of [-1, 1]) {
    const sfx = side < 0 ? 'L' : 'R';
    addLeg(b, cfg, C, side, { thighColor: C.pants, shinColor: C.pants, bootColor: C.boot, cuffColor: C.leather, toeColor: C.metal });
    const kneeY = cfg.hipY - 0.02 - cfg.thighLen;
    b.add(cyl(cfg.shinR * 1.12, cfg.shinR * 1.02, 0.24, 6), 'Shin' + sfx, C.metal,
      [side * cfg.hipX, cfg.ankleY + 0.21, 0.008], [0, 0, 0], [1, 1, 1.12]);
    b.add(box(0.10, 0.085, 0.065), 'Shin' + sfx, C.metalDark, [side * cfg.hipX, kneeY, 0.055]);
    b.add(box(0.07, 0.035, 0.03), 'Shin' + sfx, C.accent, [side * cfg.hipX, cfg.ankleY + 0.245, cfg.shinR * 1.2]);
  }

  // Tunic, cuirass with teal trim, emblem and hanging tassets.
  addTorsoCore(b, cfg, C, { shirt: C.shirt, pants: C.pants, torsoZ: 0.78 });
  b.add(cyl(cfg.torsoR * 1.11, cfg.torsoR * 1.04, 0.25, 7), 'Chest', C.metal,
    [0, cfg.hipY + 0.41, 0], [0, 0, 0], [1, 1, 0.80]);
  b.add(cyl(cfg.torsoR * 1.13, cfg.torsoR * 1.13, 0.035, 7), 'Chest', C.accent,
    [0, cfg.hipY + 0.295, 0], [0, 0, 0], [1, 1, 0.80]);
  b.add(cyl(cfg.torsoR * 1.12, cfg.torsoR * 1.12, 0.035, 7), 'Chest', C.metalDark,
    [0, cfg.hipY + 0.525, 0], [0, 0, 0], [1, 1, 0.80]);
  b.glowPart(octa(0.06), 'Chest', [0, cfg.hipY + 0.41, tz + 0.05], [0, 0, 0], [1, 1.35, 0.35]);
  b.add(cyl(cfg.torsoR * 1.03, cfg.torsoR * 1.03, 0.065, 7), 'Spine', C.leather,
    [0, cfg.hipY + 0.10, 0], [0, 0, 0], [1, 1, 0.78]);
  b.add(box(0.09, 0.09, 0.035), 'Spine', C.metal, [0, cfg.hipY + 0.10, tz + 0.035]);
  // Tassets.
  b.add(box(0.26, 0.24, 0.055), 'Hips', C.metalDark, [0, cfg.hipY - 0.10, 0.13], [-0.12, 0, 0]);
  b.add(box(0.265, 0.035, 0.06), 'Hips', C.accent, [0, cfg.hipY - 0.215, 0.155], [-0.12, 0, 0]);
  for (const side of [-1, 1]) {
    b.add(box(0.075, 0.24, 0.19), 'Hips', C.metalDark, [side * 0.205, cfg.hipY - 0.11, 0], [0, 0, side * 0.16]);
    b.add(box(0.08, 0.035, 0.20), 'Hips', C.accent, [side * 0.225, cfg.hipY - 0.225, 0], [0, 0, side * 0.16]);
  }

  // Arms with bracers, plus layered pauldrons.
  for (const side of [-1, 1]) {
    const sfx = side < 0 ? 'L' : 'R';
    const j = addArm(b, cfg, C, side, { upperColor: C.shirt, foreColor: C.leather, elbowColor: C.metal });
    b.add(cyl(cfg.forearmR * 1.22, cfg.forearmR * 1.05, 0.14, 6), 'ForeArm' + sfx, C.metalDark,
      [j.x, j.elbowY - cfg.forearm * 0.55, 0]);
    b.add(cyl(cfg.forearmR * 1.26, cfg.forearmR * 1.26, 0.035, 6), 'ForeArm' + sfx, C.accent,
      [j.x, j.elbowY - cfg.forearm * 0.30, 0]);
    const pj = side < 0 ? 'PauldronL' : 'PauldronR';
    const px = side * (cfg.shoulderX + 0.02);
    b.add(sph(0.145, 6, 4), pj, C.metal, [px, cfg.shoulderY + 0.075, 0], [0, 0, 0], [1.15, 0.72, 1.05]);
    b.add(box(0.25, 0.03, 0.25), pj, C.accent, [px, cfg.shoulderY + 0.03, 0], [0, 0, side * -0.12]);
    b.add(box(0.22, 0.11, 0.23), pj, C.metalDark, [px + side * 0.02, cfg.shoulderY - 0.015, 0], [0, 0, side * -0.18]);
    b.add(sph(0.035, 5, 4), pj, C.accent, [px + side * 0.01, cfg.shoulderY + 0.135, 0]);
  }

  // Tower shield strapped to the left forearm: metal rim, teal face, glowing emblem.
  const sx = -cfg.shoulderX - 0.16;
  const sy = cfg.shoulderY - cfg.upperArm - 0.11;
  b.add(cyl(0.285, 0.285, 0.055, 10), 'Shield', C.metal, [sx, sy, 0.115], [Math.PI / 2, 0, 0]);
  b.add(cyl(0.24, 0.24, 0.03, 10), 'Shield', C.shirt, [sx, sy, 0.15], [Math.PI / 2, 0, 0]);
  b.add(box(0.05, 0.48, 0.03), 'Shield', C.metalDark, [sx, sy, 0.168]);
  b.add(box(0.40, 0.05, 0.03), 'Shield', C.metalDark, [sx, sy, 0.166]);
  b.glowPart(octa(0.075), 'Shield', [sx, sy, 0.185], [0, 0, 0], [1, 1.3, 0.32]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    b.add(sph(0.026, 5, 3), 'Shield', C.accent, [sx + Math.cos(a) * 0.262, sy + Math.sin(a) * 0.262, 0.15]);
  }
  b.add(cyl(0.05, 0.055, 0.10, 6), 'Shield', C.leather, [sx + 0.12, sy, 0.06]);

  // Head: hair bun, half helm with nose guard, teal band and crest.
  addHeadBase(b, cfg, C);
  b.add(sph(0.09, 6, 4), 'Head', C.hair, [0, cfg.headY + 0.0, -0.165]);
  b.add(sph(0.166, 7, 4), 'Head', C.metal, [0, cfg.headY + 0.072, -0.008], [0, 0, 0], [1.0, 0.72, 1.02]);
  b.add(cyl(0.17, 0.17, 0.036, 8), 'Head', C.accent, [0, cfg.headY + 0.085, -0.008]);
  b.add(box(0.045, 0.125, 0.045), 'Head', C.metal, [0, cfg.headY + 0.015, cfg.headR * 0.9 + 0.025]);
  b.add(box(0.045, 0.055, 0.28), 'Head', C.accent, [0, cfg.headY + 0.185, -0.02]);
  for (const side of [-1, 1]) {
    b.add(box(0.04, 0.13, 0.09), 'Head', C.metalDark, [side * cfg.headR * 0.9, cfg.headY - 0.025, 0.025]);
  }
  return { doc, rig, builder: b, prefix: 'Jess', glow: C.accent };
}

function buildWayne(doc) {
  const C = {
    skin: '#d8c4b0', skinShade: '#b3a08e', hair: '#2a2420', shirt: '#2f3542',
    shirtDark: '#232936', cloak: '#262d3a', cloakDark: '#191e2a', cloakEdge: '#3a4558',
    accent: '#8fe8ff', pants: '#1f222b', boot: '#191c24', bootDark: '#11141b',
    leather: '#2b2c33', metalDark: '#3c4654', cream: '#d6d2c8', dark: '#0b0e14', mouth: '#3a2c2c'
  };
  const cfg = {
    hipY: 1.02, shoulderY: 1.52, headY: 1.74, shoulderX: 0.225, hipX: 0.10,
    upperArm: 0.32, forearm: 0.29, thighLen: 0.43, ankleY: 0.10, torsoR: 0.185,
    headR: 0.15, thighR: 0.072, shinR: 0.056, armR: 0.052, forearmR: 0.044
  };
  const wristY = cfg.shoulderY - cfg.upperArm - cfg.forearm;
  const rig = createRig('Wayne', cfg, [
    { name: 'Cloak1', parent: 'Chest', pos: [0, cfg.shoulderY - 0.04, -0.13] },
    { name: 'Cloak2', parent: 'Cloak1', pos: [0, cfg.hipY - 0.04, -0.20] },
    { name: 'Cloak3', parent: 'Cloak2', pos: [0, cfg.hipY - 0.42, -0.26] },
    { name: 'Hood', parent: 'Head', pos: [0, cfg.headY + 0.16, -0.08] },
    { name: 'Shard', parent: 'Chest', pos: [0, cfg.hipY + 0.33, 0.17] }
  ]);
  const b = new Builder(rig);
  const h = cfg.headR;
  const tz = cfg.torsoR * 0.78;

  // Long gaunt legs, dark boots and cyan shin bands.
  for (const side of [-1, 1]) {
    const sfx = side < 0 ? 'L' : 'R';
    addLeg(b, cfg, C, side, { thighColor: C.pants, shinColor: C.pants, bootColor: C.boot, cuffColor: C.bootDark, toeColor: C.bootDark });
    b.add(cyl(cfg.shinR * 1.24, cfg.shinR * 1.24, 0.028, 6), 'Shin' + sfx, C.accent,
      [side * cfg.hipX, cfg.ankleY + 0.20, 0]);
  }

  // Tunic, ragged hem strips and belt.
  addTorsoCore(b, cfg, C, { shirt: C.shirt, pants: C.pants, torsoZ: 0.76 });
  const hem = [
    [-0.17, 0.20, 0.105], [-0.09, 0.27, 0.02], [0.0, 0.31, 0.145],
    [0.09, 0.25, 0.035], [0.17, 0.19, 0.12]
  ];
  for (const [x, len, z] of hem) {
    b.add(box(0.095, len, 0.04), 'Hips', C.shirtDark, [x, cfg.hipY - 0.07 - len / 2, z], [0.06, 0, x * 0.35]);
  }
  b.add(cyl(cfg.torsoR * 1.02, cfg.torsoR * 1.02, 0.055, 7), 'Spine', C.leather,
    [0, cfg.hipY + 0.11, 0], [0, 0, 0], [1, 1, 0.78]);
  b.glowPart(box(0.06, 0.06, 0.025), 'Spine', [0, cfg.hipY + 0.11, tz + 0.035], [0, 0, 0], [1, 1, 1]);
  // Vertical ragged chest strip and collar.
  b.add(box(0.09, 0.36, 0.03), 'Chest', C.shirtDark, [-0.045, cfg.hipY + 0.36, tz + 0.02], [0, 0, 0.12]);
  b.add(box(0.09, 0.30, 0.03), 'Chest', C.cloakEdge, [0.05, cfg.hipY + 0.34, tz + 0.025], [0, 0, -0.10]);

  // Floating chest shard (own bone, spins in every clip).
  b.glowPart(octa(0.062), 'Shard', [0, cfg.hipY + 0.33, 0.195], [0, 0, 0], [1, 1.65, 1]);
  b.add(octa(0.085), 'Chest', C.metalDark, [0, cfg.hipY + 0.33, 0.16], [0, 0, 0], [1, 1.65, 0.35]);

  // Hooded tattered cloak: mantle, three-bone back cloak and ragged tips.
  b.add(cyl(0.27, 0.34, 0.15, 7), 'Chest', C.cloak, [0, cfg.shoulderY + 0.02, -0.04], [0, 0, 0], [1, 1, 0.86]);
  for (const side of [-1, 1]) {
    b.add(cone(0.06, 0.18, 4), 'Chest', C.cloakDark, [side * 0.275, cfg.shoulderY + 0.08, -0.02], [0, 0, side * -0.55]);
  }
  b.add(box(0.07, 0.07, 0.03), 'Chest', C.metalDark, [0, cfg.shoulderY - 0.005, 0.15]);
  b.add(box(0.38, 0.44, 0.05), 'Cloak1', C.cloak, [0, cfg.hipY + 0.25, -0.17], [0.10, 0, 0]);
  for (const side of [-1, 1]) {
    b.add(box(0.032, 0.44, 0.056), 'Cloak1', C.cloakEdge, [side * 0.19, cfg.hipY + 0.25, -0.17], [0.10, 0, 0]);
  }
  b.add(box(0.35, 0.40, 0.045), 'Cloak2', C.cloakDark, [0, cfg.hipY - 0.17, -0.22], [0.12, 0, 0]);
  for (const side of [-1, 1]) {
    b.add(box(0.03, 0.40, 0.05), 'Cloak2', C.cloakEdge, [side * 0.175, cfg.hipY - 0.17, -0.22], [0.12, 0, 0]);
  }
  b.glowPart(box(0.025, 0.20, 0.02), 'Cloak2', [0, cfg.hipY - 0.12, -0.25], [0.12, 0, 0], [1, 1, 1]);
  const tips = [
    [-0.135, 0.22, -0.275, 'Cloak3'], [-0.045, 0.30, -0.28, 'Cloak3'],
    [0.045, 0.26, -0.28, 'Cloak3'], [0.135, 0.20, -0.275, 'Cloak3']
  ];
  for (const [x, len, z, joint] of tips) {
    b.add(box(0.08, len, 0.04), joint, C.cloakDark, [x, cfg.hipY - 0.36 - len / 2, z], [0.14, 0, x * 0.5]);
    b.add(cone(0.046, 0.14, 4), joint, C.cloakDark, [x, cfg.hipY - 0.36 - len - 0.065, z - 0.02], [Math.PI + 0.14, 0, x * 0.5]);
  }

  // Arms: thin sleeves, ragged cuffs, pale long hands and cyan wrist bands.
  for (const side of [-1, 1]) {
    const sfx = side < 0 ? 'L' : 'R';
    const j = addArm(b, cfg, C, side, {
      shoulderColor: C.cloak, upperColor: C.shirt, foreColor: C.shirtDark,
      elbowColor: C.shirtDark, handColor: C.skin
    });
    b.add(cyl(cfg.armR * 1.7, cfg.armR * 1.55, 0.10, 6), 'Shoulder' + sfx, C.cloak,
      [j.x, j.shoulderY + 0.01, 0]);
    b.add(cone(0.075, 0.13, 5), 'ForeArm' + sfx, C.shirtDark, [j.x, j.wristY + 0.09, 0], [Math.PI, 0, 0]);
    b.add(cyl(cfg.forearmR * 1.22, cfg.forearmR * 1.22, 0.028, 6), 'ForeArm' + sfx, C.accent,
      [j.x, j.wristY + 0.035, 0]);
    b.add(box(0.078, 0.13, 0.07), 'Hand' + sfx, C.skin, [j.x, j.wristY - 0.07, 0.005]);
    for (const fx of [-0.024, 0, 0.024]) {
      b.add(box(0.017, 0.075, 0.025), 'Hand' + sfx, C.skin, [j.x + fx, j.wristY - 0.155, 0.02]);
    }
  }

  // Gaunt pale head, dark sockets, glowing cyan eyes and a brow shard.
  addHeadBase(b, cfg, C, { headScaleX: 0.9, headScaleY: 1.12, neckR: 0.055 });
  for (const side of [-1, 1]) {
    b.add(box(0.062, 0.042, 0.028), 'Head', C.dark, [side * 0.055, cfg.headY + 0.03, h * 0.85 + 0.004]);
  }
  b.glowPart(box(0.03, 0.022, 0.022), 'Head', [-0.055, cfg.headY + 0.03, h * 0.85 + 0.022]);
  b.glowPart(box(0.03, 0.022, 0.022), 'Head', [0.055, cfg.headY + 0.03, h * 0.85 + 0.022]);
  b.glowPart(octa(0.035), 'Head', [0, cfg.headY + 0.115, h * 0.88], [0, 0, 0], [1, 1.7, 0.5]);
  b.add(box(0.02, 0.075, 0.02), 'Head', C.skinShade, [0.062, cfg.headY - 0.035, h * 0.82], [0, 0, 0.25]);
  b.add(box(0.02, 0.075, 0.02), 'Head', C.skinShade, [-0.062, cfg.headY - 0.035, h * 0.82], [0, 0, -0.25]);
  for (const side of [-1, 1]) {
    b.add(box(0.035, 0.16, 0.07), 'Head', C.hair, [side * h * 0.92, cfg.headY - 0.03, 0.015]);
  }

  // Hood shell, peak, brow shadow and side drapes (weighted to Hood bone).
  b.add(sph(0.205, 7, 5), 'Hood', C.cloak, [0, cfg.headY + 0.05, -0.115], [0, 0, 0], [1.02, 1.14, 0.98]);
  b.add(cone(0.12, 0.30, 5), 'Hood', C.cloak, [0, cfg.headY + 0.21, -0.24], [-0.85, 0, 0]);
  b.add(box(0.30, 0.075, 0.12), 'Hood', C.cloakDark, [0, cfg.headY + 0.16, 0.035]);
  for (const side of [-1, 1]) {
    b.add(box(0.055, 0.35, 0.12), 'Hood', C.cloakDark, [side * 0.175, cfg.headY - 0.02, -0.015], [0, side * 0.12, 0]);
    b.add(box(0.022, 0.30, 0.03), 'Hood', C.cloakEdge, [side * 0.148, cfg.headY - 0.01, 0.045], [0, side * 0.12, 0]);
  }
  return { doc, rig, builder: b, prefix: 'Wayne', glow: C.accent };
}

/* ------------------------------------------------------------------ */
/* Animation poses                                                     */
/* ------------------------------------------------------------------ */
function addRot(pose, bone, rx = 0, ry = 0, rz = 0) {
  const r = pose.rot[bone] || [0, 0, 0];
  pose.rot[bone] = [r[0] + rx, r[1] + ry, r[2] + rz];
}

function basePose(clip, u) {
  const w = Math.sin(TAU * u);
  const w2 = Math.sin(TAU * u * 2);
  if (clip === 'idle') {
    return {
      rot: {
        Spine: [0.012 * w, 0, 0],
        Chest: [0.028 * w, 0, 0],
        Head: [0.02 * w2, 0.10 * w, 0],
        UpperArmL: [0.03 * w, 0, 0.03], UpperArmR: [0.03 * w, 0, -0.03],
        ForeArmL: [-0.10 + 0.02 * w, 0, 0], ForeArmR: [-0.10 + 0.02 * w, 0, 0]
      },
      move: { Hips: [0, 0.008 * (0.5 - 0.5 * Math.cos(TAU * u)), 0] }
    };
  }
  if (clip === 'walk' || clip === 'run') {
    const run = clip === 'run';
    const A = run ? 0.85 : 0.50;
    const K = run ? 1.10 : 0.60;
    const arm = run ? 0.80 : 0.42;
    const elbow = run ? 0.95 : 0.28;
    const twist = run ? 0.10 : 0.06;
    const lean = run ? 0.20 : 0.05;
    const bob = 0.5 - 0.5 * Math.cos(TAU * u * 2);
    const thighL = -A * w;
    const thighR = A * w;
    const shinL = K * Math.max(0, -w) + (run ? 0.12 : 0.04);
    const shinR = K * Math.max(0, w) + (run ? 0.12 : 0.04);
    return {
      rot: {
        Hips: [0, twist * w, 0],
        Spine: [lean + (run ? 0.04 * bob : 0.02 * bob), -twist * 0.85 * w, 0],
        Chest: [run ? 0.08 : 0.02, -twist * 0.55 * w, 0],
        Neck: [run ? -0.10 : -0.03, 0, 0],
        Head: [run ? -0.10 : -0.02, twist * 0.6 * w, 0],
        ThighL: [thighL, 0, 0], ThighR: [thighR, 0, 0],
        ShinL: [shinL, 0, 0], ShinR: [shinR, 0, 0],
        FootL: [-(thighL + shinL) * 0.55, 0, 0],
        FootR: [-(thighR + shinR) * 0.55, 0, 0],
        UpperArmL: [arm * w, 0, 0.05], UpperArmR: [-arm * w, 0, -0.05],
        ForeArmL: [-elbow, 0, 0], ForeArmR: [-elbow, 0, 0],
        HandL: [run ? 0.1 : 0, 0, 0], HandR: [run ? 0.1 : 0, 0, 0]
      },
      move: { Hips: [0, (run ? 0.045 : 0.024) * bob, 0] }
    };
  }
  // grasp: both arms reach forward and work.
  return {
    rot: {
      Spine: [0.16 + 0.03 * w, 0, 0],
      Chest: [0.08, 0, 0],
      Neck: [-0.06, 0, 0], Head: [-0.08, 0, 0],
      UpperArmL: [-1.05 + 0.14 * w, 0.12, 0.05], UpperArmR: [-1.05 + 0.14 * w, -0.12, -0.05],
      ForeArmL: [-0.38 + 0.18 * w, 0, 0], ForeArmR: [-0.38 + 0.18 * w, 0, 0],
      HandL: [0.18 * w2, 0, 0], HandR: [0.18 * w2, 0, 0],
      ThighL: [-0.08, 0, 0], ThighR: [0.08, 0, 0],
      ShinL: [0.14, 0, 0], ShinR: [0.14, 0, 0]
    },
    move: { Hips: [0, 0.015 * w - 0.01, 0.02] }
  };
}

function poseFor(profile, clip, u) {
  const pose = basePose(clip, u);
  const w = Math.sin(TAU * u);
  const w2 = Math.sin(TAU * u * 2);

  if (profile === 'shawn') {
    const coat = (phase) => {
      if (clip === 'idle') return [0.03 + 0.04 * Math.sin(TAU * u + phase), 0];
      if (clip === 'walk') return [0.12 + 0.16 * Math.sin(TAU * u * 2 + phase), 0.05 * Math.sin(TAU * u + phase)];
      if (clip === 'run') return [0.26 + 0.24 * Math.sin(TAU * u * 2 + phase), 0.08 * Math.sin(TAU * u + phase)];
      return [0.08 + 0.05 * Math.sin(TAU * u + phase), 0.03 * Math.sin(TAU * u)];
    };
    const cl = coat(0), cr = coat(Math.PI * 0.4);
    addRot(pose, 'CoatL', cl[0], 0, cl[1]);
    addRot(pose, 'CoatR', cr[0], 0, -cr[1]);
    if (clip === 'walk' || clip === 'run') addRot(pose, 'Satchel', 0.06 * w2, 0, 0.03 * w);
  } else if (profile === 'tiff') {
    let p1x = 0.05, p2x = 0.04, pz = 0.05;
    if (clip === 'walk') { p1x = 0.14 + 0.10 * Math.sin(TAU * u * 2 - 0.6); p2x = 0.12 + 0.16 * Math.sin(TAU * u * 2 - 1.1); pz = 0.09; }
    if (clip === 'run') { p1x = 0.28 + 0.16 * Math.sin(TAU * u * 2 - 0.8); p2x = 0.22 + 0.22 * Math.sin(TAU * u * 2 - 1.4); pz = 0.13; }
    if (clip === 'grasp') { p1x = 0.14 + 0.05 * w; p2x = 0.12 + 0.06 * w; pz = 0.04; }
    addRot(pose, 'Ponytail1', p1x + 0.03 * w2, 0, pz * w);
    addRot(pose, 'Ponytail2', p2x, 0, pz * 1.3 * Math.sin(TAU * u - 0.5));
    if (clip === 'grasp') {
      addRot(pose, 'FistL', 0.16 * w2, 0, 0);
      addRot(pose, 'FistR', 0.16 * w2, 0, 0);
    } else {
      addRot(pose, 'FistL', 0, 0, 0.04 * w);
      addRot(pose, 'FistR', 0, 0, -0.04 * w);
    }
  } else if (profile === 'jess') {
    // Left arm holds the tower shield up in a guard position on every clip.
    addRot(pose, 'UpperArmL', -0.24, 0.10, -0.14);
    addRot(pose, 'ForeArmL', -0.52, 0, 0);
    addRot(pose, 'Shield', 0.30 + 0.02 * w, 0, 0.04 * w);
    addRot(pose, 'PauldronL', 0.02 * w, 0, 0);
    addRot(pose, 'PauldronR', -0.02 * w, 0, 0);
  } else if (profile === 'wayne') {
    const cloak = (phase) => {
      if (clip === 'idle') return [0.03 + 0.05 * Math.sin(TAU * u + phase), 0.03 * Math.sin(TAU * u + phase)];
      if (clip === 'walk') return [0.10 + 0.10 * Math.sin(TAU * u * 2 + phase), 0.05 * Math.sin(TAU * u + phase)];
      if (clip === 'run') return [0.24 + 0.18 * Math.sin(TAU * u * 2 + phase), 0.08 * Math.sin(TAU * u + phase)];
      return [0.05 + 0.04 * Math.sin(TAU * u + phase), 0.02 * Math.sin(TAU * u + phase)];
    };
    const c1 = cloak(0), c2 = cloak(-0.6), c3 = cloak(-1.2);
    addRot(pose, 'Cloak1', c1[0], 0, c1[1]);
    addRot(pose, 'Cloak2', c2[0], 0, c2[1]);
    addRot(pose, 'Cloak3', c3[0], 0, c3[1]);
    addRot(pose, 'Hood', 0.02 * w, 0.04 * w, 0);
    addRot(pose, 'Shard', 0, TAU * u * (clip === 'run' ? 2 : 1), 0);
  }
  return pose;
}

function addClips(doc, model, buffer) {
  const { rig, prefix } = model;
  const clips = { idle: 2.4, walk: 1.05, run: 0.68, grasp: 1.2 };
  for (const [clip, duration] of Object.entries(clips)) {
    const anim = doc.createAnimation(clip);
    const steps = clip === 'idle' ? 13 : 17;
    const times = new Float32Array(steps);
    for (let i = 0; i < steps; i++) times[i] = +((duration * i) / (steps - 1)).toFixed(4);
    const input = doc.createAccessor(`${prefix}_${clip}_time`).setType('SCALAR').setArray(times).setBuffer(buffer);
    const samples = [];
    for (let i = 0; i < steps; i++) samples.push(poseFor(prefix.toLowerCase(), clip, i / (steps - 1)));
    const rotBones = new Set();
    for (const s of samples) for (const name of Object.keys(s.rot)) rotBones.add(name);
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
      const output = doc.createAccessor(`${prefix}_${clip}_${bone}_rot`)
        .setType('VEC4').setArray(out).setBuffer(buffer);
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
      anim.addSampler(sampler);
      anim.addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(sampler));
    }
    // Hips translation (bob / reach).
    const hasMove = samples.some((s) => s.move && s.move.Hips);
    if (hasMove) {
      const hips = rig.node('Hips');
      const rest = rig.world.get('Hips');
      const out = new Float32Array(steps * 3);
      for (let i = 0; i < steps; i++) {
        const m = samples[i].move?.Hips || [0, 0, 0];
        out[i * 3] = rest[0] + m[0];
        out[i * 3 + 1] = rest[1] + m[1];
        out[i * 3 + 2] = rest[2] + m[2];
      }
      const output = doc.createAccessor(`${prefix}_${clip}_Hips_pos`).setType('VEC3').setArray(out).setBuffer(buffer);
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
      anim.addSampler(sampler);
      anim.addChannel(doc.createAnimationChannel().setTargetNode(hips).setTargetPath('translation').setSampler(sampler));
    }
  }
}

/* ------------------------------------------------------------------ */
/* GLB assembly                                                        */
/* ------------------------------------------------------------------ */
function vec3Accessor(doc, buffer, name, data) {
  return doc.createAccessor(name).setType('VEC3').setArray(new Float32Array(data)).setBuffer(buffer);
}

function buildPrimitive(doc, buffer, name, part, material, withColor, rig) {
  const prim = doc.createPrimitive().setMaterial(material);
  prim.setAttribute('POSITION', vec3Accessor(doc, buffer, `${name}_pos`, part.pos));
  prim.setAttribute('NORMAL', vec3Accessor(doc, buffer, `${name}_nor`, part.nor));
  if (withColor) {
    prim.setAttribute('COLOR_0', vec3Accessor(doc, buffer, `${name}_col`, part.col));
  }
  const joints = new Uint16Array(part.joint.length * 4);
  const weights = new Float32Array(part.joint.length * 4);
  for (let i = 0; i < part.joint.length; i++) {
    joints[i * 4] = part.joint[i];
    weights[i * 4] = 1;
  }
  prim.setAttribute('JOINTS_0',
    doc.createAccessor(`${name}_joints`).setType('VEC4').setArray(joints).setBuffer(buffer));
  prim.setAttribute('WEIGHTS_0',
    doc.createAccessor(`${name}_weights`).setType('VEC4').setArray(weights).setBuffer(buffer));
  prim.setIndices(doc.createAccessor(`${name}_idx`).setType('SCALAR').setArray(new Uint16Array(part.idx)).setBuffer(buffer));
  return prim;
}

async function finishModel(model) {
  const { rig, builder, prefix, glow } = model;
  const doc = new Document();
  doc.getRoot().getAsset().generator = 'Haunte Hall survivor model builder';
  doc.getRoot().getAsset().copyright = 'CC0 1.0 Universal — original Haunte Hall asset';
  const buffer = doc.createBuffer(`${prefix}_buffer`);

  const armature = attachRig(doc, rig);
  const scene = doc.createScene(`${prefix}_scene`);

  const skin = doc.createSkin(`${prefix}_Rig`);
  const ibms = new Float32Array(rig.order.length * 16);
  rig.order.forEach((name, i) => {
    const [x, y, z] = rig.world.get(name);
    const m = new THREE.Matrix4().makeTranslation(-x, -y, -z);
    ibms.set(m.elements, i * 16);
    skin.addJoint(rig.node(name));
  });
  skin.setSkeleton(rig.node('Hips'));
  skin.setInverseBindMatrices(doc.createAccessor(`${prefix}_ibm`).setType('MAT4').setArray(ibms).setBuffer(buffer));

  const bodyMat = doc.createMaterial(`${prefix}_body`)
    .setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0.05).setRoughnessFactor(0.82);
  const prims = [buildPrimitive(doc, buffer, `${prefix}_body`, builder.body, bodyMat, true, rig)];
  if (builder.glow.pos.length) {
    const gc = new THREE.Color(glow);
    const glowMat = doc.createMaterial(`${prefix}_glow`)
      .setBaseColorFactor([gc.r, gc.g, gc.b, 1])
      .setEmissiveFactor([gc.r * 0.9, gc.g * 0.9, gc.b * 0.9])
      .setMetallicFactor(0).setRoughnessFactor(0.45);
    prims.push(buildPrimitive(doc, buffer, `${prefix}_glow`, builder.glow, glowMat, false, rig));
  }
  const mesh = doc.createMesh(`${prefix}_mesh`);
  for (const p of prims) mesh.addPrimitive(p);
  const meshNode = doc.createNode(`${prefix}_mesh`).setMesh(mesh).setSkin(skin);
  scene.addChild(armature);
  scene.addChild(meshNode);
  doc.getRoot().setDefaultScene(scene);

  addClips(doc, model, buffer);

  const outPath = join(OUT_DIR, `survivor_${prefix.toLowerCase()}.glb`);
  const bytes = await io.writeBinary(doc);
  writeFileSync(outPath, bytes);

  const bodyTris = builder.body.idx.length / 3;
  const glowTris = builder.glow.idx.length / 3;
  const ys = builder.body.pos.filter((_, i) => i % 3 === 1);
  const allX = builder.body.pos.filter((_, i) => i % 3 === 0);
  const allZ = builder.body.pos.filter((_, i) => i % 3 === 2);
  console.log(
    `${prefix}: ${((bytes.length) / 1024).toFixed(1)} KB, ${bodyTris + glowTris} tris, ` +
    `${rig.order.length} joints, height ${Math.max(...ys).toFixed(2)} m, ` +
    `width ${(Math.max(...allX) - Math.min(...allX)).toFixed(2)} m, ` +
    `depth ${(Math.max(...allZ) - Math.min(...allZ)).toFixed(2)} m`
  );
  return bytes;
}

mkdirSync(OUT_DIR, { recursive: true });
const models = [buildShawn(), buildTiff(), buildJess(), buildWayne()];
for (const model of models) await finishModel(model);
